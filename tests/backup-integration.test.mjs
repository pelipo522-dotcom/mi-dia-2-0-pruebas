import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

function makeRequest(run) {
  const request = { result: undefined, error: null, onsuccess: null, onerror: null };
  queueMicrotask(() => {
    try { request.result = run(); request.onsuccess?.({ target: request }); }
    catch (error) { request.error = error; request.onerror?.({ target: request }); }
  });
  return request;
}
class FakeStore {
  constructor(rows) { this.rows = rows; }
  createIndex() {}
  put(value) { return makeRequest(() => { this.rows.set(value.id, structuredClone(value)); return value.id; }); }
  get(id) { return makeRequest(() => { const value = this.rows.get(id); return value === undefined ? undefined : structuredClone(value); }); }
  getAll() { return makeRequest(() => [...this.rows.values()].map(value => structuredClone(value))); }
  delete(id) { return makeRequest(() => this.rows.delete(id)); }
  clear() { return makeRequest(() => this.rows.clear()); }
}
class FakeDatabase {
  constructor() {
    this.stores = new Map();
    this.objectStoreNames = { contains: name => this.stores.has(name) };
    this.onversionchange = null;
    this.writeTransactionCount = 0;
    this.failOnWriteTransaction = 0;
  }
  createObjectStore(name) { const rows = new Map(); this.stores.set(name, rows); return new FakeStore(rows); }
  transaction(names, mode = "readonly") {
    const db = this;
    let fail = false;
    const snapshots = new Map();
    if (mode === "readwrite") {
      db.writeTransactionCount++;
      fail = db.writeTransactionCount === db.failOnWriteTransaction;
      for (const name of (Array.isArray(names) ? names : [names])) {
        const rows = db.stores.get(name);
        if (rows) snapshots.set(name, new Map([...rows].map(([key, value]) => [key, structuredClone(value)])));
      }
    }
    const tx = { oncomplete: null, onerror: null, onabort: null, error: null,
      objectStore(name) { if (!db.stores.has(name)) throw new Error("Missing store " + name); return new FakeStore(db.stores.get(name)); }
    };
    setTimeout(() => {
      if (fail) {
        for (const [name, rows] of snapshots) db.stores.set(name, rows);
        tx.error = db.failOnWriteTransactionError || new Error("Interrupción simulada durante transacción");
        db.failOnWriteTransactionError = null;
        tx.onabort?.({ target: tx });
      } else tx.oncomplete?.({ target: tx });
    }, 0);
    return tx;
  }
  close() {}
}
class FakeIndexedDB {
  constructor() { this.db = new FakeDatabase(); }
  open() {
    const request = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
    setTimeout(() => { request.result = this.db; request.onupgradeneeded?.({ target: request }); request.onsuccess?.({ target: request }); }, 0);
    return request;
  }
}
class FakeFile extends Blob {
  constructor(parts, name, options = {}) { super(parts, options); this.name = name; this.lastModified = options.lastModified || Date.now(); }
}
async function runtime(options = {}) {
  const [cryptoSource, dbSource, securitySource] = await Promise.all([
    readFile(new URL("../crypto.js", import.meta.url), "utf8"),
    readFile(new URL("../db.js", import.meta.url), "utf8"),
    readFile(new URL("../security.js", import.meta.url), "utf8")
  ]);
  const indexedDB = new FakeIndexedDB(), nodes = new Map();
  const document = { getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, { id, hidden: false, innerHTML: "", value: "", disabled: false, textContent: "", handlers: {},
      focus() {}, replaceChildren() { this.innerHTML = ""; }, addEventListener(type, fn) { this.handlers[type] = fn; } });
    return nodes.get(id);
  }};
  const localValues = new Map();
  if (options.legacyData) localValues.set("midia20_data", JSON.stringify(options.legacyData));
  const localStorage = { getItem(key) { return localValues.has(key) ? localValues.get(key) : null; }, removeItem(key) { localValues.delete(key); }, setItem(key, value) { localValues.set(key, String(value)); } };
  const window = { indexedDB, crypto: webcrypto };
  const context = { window, indexedDB, crypto: webcrypto, document, localStorage, Blob, File: FakeFile,
    TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, structuredClone, setTimeout, queueMicrotask, console,
    btoa: value => Buffer.from(value, "binary").toString("base64"),
    atob: value => Buffer.from(value, "base64").toString("binary")
  };
  context.globalThis = context;
  vm.runInNewContext(cryptoSource, context, { filename: "crypto.js" });
  context.MiDiaCrypto = window.MiDiaCrypto;
  vm.runInNewContext(dbSource, context, { filename: "db.js" });
  context.MiDiaStorage = window.MiDiaStorage;
  context.MiDiaMigrationStorage = window.MiDiaMigrationStorage;
  vm.runInNewContext(securitySource, context, { filename: "security.js" });
  return { C: window.MiDiaCrypto, S: window.MiDiaStorage, Migration: window.MiDiaMigrationStorage, Security: window.MiDiaSecurity, nodes, document, localStorage, db: indexedDB.db };
}

async function unlock(runtime, password, data) {
  const { C, S, Security, nodes } = runtime;
  const key = await C.createDataKey(), envelope = await C.wrapDataKey(key, password);
  await S.saveSecurityConfig({ keyEnvelope: envelope });
  await S.saveEncryptedData(key, data);
  const initializing = Security.initialize();
  await new Promise(resolve => setTimeout(resolve, 0));
  runtime.document.getElementById("masterPassword").value = password;
  await runtime.document.getElementById("securityForm").handlers.submit({ preventDefault() {} });
  const result = await initializing;
  assert.deepEqual(JSON.parse(JSON.stringify(result.data)), data);
  return result.dataKey;
}

test("la copia general cifra datos y adjuntos, y restaura el contenido íntegro con la contraseña correcta", async () => {
  const rt = await runtime(), password = "frase maestra de respaldo para pruebas 2026";
  const data = { tasks: [{ id: "task-1", title: "Comprar leche" }], voiceNotes: [{ id: "voice-1", title: "Nota privada", attachmentId: "attachment-voice" }] };
  const key = await unlock(rt, password, data);
  await rt.S.saveEncryptedAttachment(key, "voice-1", new FakeFile(["audio privado de prueba"], "nota.m4a", { type: "audio/mp4" }), { id: "attachment-voice" });
  const attachments = await rt.S.getAllEncryptedAttachments(key);
  const pack = await rt.Security.exportEncryptedBackup(password, data, attachments);
  assert.equal(pack.formatVersion, 3);
  assert.equal(JSON.stringify(pack).includes("Comprar leche"), false);
  assert.equal(JSON.stringify(pack).includes("nota.m4a"), false);
  const payload = await rt.Security.decryptEncryptedBackup(pack, password);
  assert.deepEqual(JSON.parse(JSON.stringify(payload.data)), data);
  assert.equal(payload.attachments.length, 1);
  assert.equal(payload.attachments[0].documentId, "voice-1");
  assert.equal(Buffer.from(rt.C.fromBase64(payload.attachments[0].data)).toString("utf8"), "audio privado de prueba");
  const restoredKey = await rt.C.createDataKey();
  const restoredFiles = payload.attachments.map(item => ({ ...item, blob: new Blob([rt.C.fromBase64(item.data)], { type: item.type }) }));
  const restoreResult = await rt.S.replaceEncryptedSnapshot(restoredKey, payload.data, restoredFiles);
  assert.equal(restoreResult.attachmentCount, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(await rt.S.getEncryptedData(restoredKey))), data);
  const filesAfterRestore = await rt.S.getAllEncryptedAttachments(restoredKey);
  assert.equal(filesAfterRestore.length, 1);
  assert.equal(await filesAfterRestore[0].blob.text(), "audio privado de prueba");
  rt.db.failOnWriteTransaction = rt.db.writeTransactionCount + 1;
  await assert.rejects(() => rt.S.replaceEncryptedSnapshot(restoredKey,
    { tasks: [{ id: "replacement", title: "No debe sustituir" }] },
    [{ id: "replacement-file", documentId: "replacement", blob: new Blob(["nuevo adjunto"]) }]),
    /Interrupción simulada durante transacción/);
  assert.deepEqual(JSON.parse(JSON.stringify(await rt.S.getEncryptedData(restoredKey))), data);
  const filesAfterAbort = await rt.S.getAllEncryptedAttachments(restoredKey);
  assert.equal(filesAfterAbort.length, 1);
  assert.equal(await filesAfterAbort[0].blob.text(), "audio privado de prueba");
  rt.db.failOnWriteTransaction = rt.db.writeTransactionCount + 1;
  const quotaError = new Error("Storage quota exceeded"); quotaError.name = "QuotaExceededError";
  rt.db.failOnWriteTransactionError = quotaError;
  await assert.rejects(() => rt.S.replaceEncryptedSnapshot(restoredKey,
    { tasks: [{ id: "quota-replacement", title: "No debe sustituir" }] }, []),
    /No hay espacio suficiente en el almacenamiento del navegador/);
  assert.deepEqual(JSON.parse(JSON.stringify(await rt.S.getEncryptedData(restoredKey))), data);
  const filesAfterQuota = await rt.S.getAllEncryptedAttachments(restoredKey);
  assert.equal(filesAfterQuota.length, 1);
  assert.equal(await filesAfterQuota[0].blob.text(), "audio privado de prueba");
  rt.db.failOnWriteTransaction = 0;
  await assert.rejects(() => rt.S.replaceEncryptedSnapshot(restoredKey,
    { voiceNotes: [{ id: "voice-note-missing", attachmentId: "absent-file" }] }, []),
    /notas de voz sin un archivo asociado válido/);
  await assert.rejects(() => rt.S.replaceEncryptedSnapshot(restoredKey,
    { voiceNotes: [{ id: "voice-note-wrong", attachmentId: payload.attachments[0].id }] },
    [{ ...restoredFiles[0], documentId: "another-document" }]),
    /notas de voz sin un archivo asociado válido/);
  assert.deepEqual(JSON.parse(JSON.stringify(await rt.S.getEncryptedData(restoredKey))), data);
});

test("la copia general rechaza contraseña errónea, ciphertext manipulado y formatos incompatibles", async () => {
  const rt = await runtime(), password = "otra frase maestra segura para prueba 2026";
  const data = { tasks: [{ id: "task-2", title: "Privado" }] };
  const key = await unlock(rt, password, data);
  const pack = await rt.Security.exportEncryptedBackup(password, data, []);
  await assert.rejects(() => rt.Security.decryptEncryptedBackup(pack, "contraseña completamente incorrecta"), /contraseña|descifrar|cifrado/i);
  const tampered = structuredClone(pack);
  tampered.payload.ciphertext = (tampered.payload.ciphertext[0] === "A" ? "B" : "A") + tampered.payload.ciphertext.slice(1);
  await assert.rejects(() => rt.Security.decryptEncryptedBackup(tampered, password));
  /* B-14 (test.104): una copia etiquetada como versión 2 cuyo contenido
     autentica con la contraseña se migra al formato actual; una versión
     futura o irreconocible se rechaza explicándolo sin tocar los datos. */
  const migrated = await rt.Security.decryptEncryptedBackup({ ...pack, formatVersion: 2 }, password);
  assert.equal(migrated.migratedFrom, 2);
  await assert.rejects(() => rt.Security.decryptEncryptedBackup({ ...pack, formatVersion: 99 }, password), /versión|compatible/i);
  assert.deepEqual(JSON.parse(JSON.stringify(await rt.S.getEncryptedData(key))), data);
});

test("la exportación general bloquea adjuntos duplicados y copias que superan 40 MB antes de leer el archivo", async () => {
  const rt = await runtime(), password = "frase para validar límites de copia 2026";
  const data = { tasks: [] };
  const key = await unlock(rt, password, data);
  const attachment = { id: "duplicate", documentId: "doc-1", name: "x.txt", type: "text/plain", blob: new Blob(["x"]) };
  await assert.rejects(() => rt.Security.exportEncryptedBackup(password, data, [attachment, attachment]), /duplicados/);
  const oversized = { id: "huge", documentId: "doc-2", blob: { size: 41 * 1024 * 1024 } };
  await assert.rejects(() => rt.Security.exportEncryptedBackup(password, data, [oversized]), /40 MB/);
  const restoreDuplicate = { id: "restore-duplicate", documentId: "doc-3", blob: new Blob(["x"]) };
  await assert.rejects(() => rt.S.replaceEncryptedSnapshot(key, data, [restoreDuplicate, restoreDuplicate]), /duplicados/);
  assert.deepEqual(JSON.parse(JSON.stringify(await rt.S.getEncryptedData(key))), data);
});


test("una migración interrumpida conserva el origen sin cifrar y permite reintentar sin perder adjuntos", async () => {
  const legacyData = { tasks: [{ id: "legacy-task", title: "Dato antiguo" }] };
  const rt = await runtime({ legacyData }), { S, Migration, Security, nodes, localStorage } = rt;
  await Migration.getAllAttachments(); // Inicializa IndexedDB antes de sembrar el estado antiguo.
  // Simula los registros preexistentes sin exponer una API de escritura en claro.
  rt.db.stores.get("attachments").set("legacy-a", {
    id: "legacy-a", documentId: "legacy-doc-a", name: "primero.txt", type: "text/plain",
    size: 14, blob: new FakeFile(["primer adjunto"], "primero.txt", { type: "text/plain" }), createdAt: "2026-01-01T00:00:00.000Z"
  });
  rt.db.stores.get("attachments").set("legacy-b", {
    id: "legacy-b", documentId: "legacy-doc-b", name: "segundo.txt", type: "text/plain",
    size: 15, blob: new FakeFile(["segundo adjunto"], "segundo.txt", { type: "text/plain" }), createdAt: "2026-01-02T00:00:00.000Z"
  });
  rt.db.failOnWriteTransaction = rt.db.writeTransactionCount + 4;
  const initializing = Security.initialize(), password = "frase de migración segura para prueba 2026";
  await new Promise(resolve => setTimeout(resolve, 0));
  rt.document.getElementById("masterPassword").value = password;
  rt.document.getElementById("confirmPassword").value = password;
  await rt.document.getElementById("securityForm").handlers.submit({ preventDefault() {} });
  assert.equal(localStorage.getItem("midia20_data"), JSON.stringify(legacyData));
  assert.equal((await S.getSecurityConfig()) ?? null, null);
  assert.equal((await Migration.getAllAttachments()).length, 2);

  rt.db.failOnWriteTransaction = 0;
  rt.document.getElementById("masterPassword").value = password;
  rt.document.getElementById("confirmPassword").value = password;
  await rt.document.getElementById("securityForm").handlers.submit({ preventDefault() {} });
  const result = await initializing;
  assert.equal(localStorage.getItem("midia20_data"), null);
  assert.equal((await Migration.getAllAttachments()).length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(await S.getEncryptedData(result.dataKey))), legacyData);
  const restored = await S.getAllEncryptedAttachments(result.dataKey);
  assert.equal(restored.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.map(x => x.name).sort())), ["primero.txt", "segundo.txt"]);
  assert.deepEqual(JSON.parse(JSON.stringify((await Promise.all(restored.map(x => x.blob.text()))).sort())), ["primer adjunto", "segundo adjunto"]);
});


test("la API normal no expone operaciones de escritura o lectura de adjuntos sin cifrar", async () => {
  const rt = await runtime();
  for (const method of ["saveAttachment", "getAttachment", "listAttachments", "replaceAllAttachments", "deleteAttachment", "deleteDocumentAttachments", "getAllAttachments", "clearLegacyAttachments"]) {
    assert.equal(rt.S[method], undefined, "La API cifrada no debe exponer " + method);
  }
  assert.equal(typeof rt.Migration.getAllAttachments, "function");
  assert.equal(typeof rt.Migration.clearLegacyAttachments, "function");
});


test("el PIN rápido solo vive en memoria, aplica cinco intentos y se invalida al bloquear", async () => {
  const rt = await runtime(), password = "frase de sesión segura para prueba 2026";
  const key = await unlock(rt, password, { tasks: [{ id: "session-task", title: "Privado" }] });
  assert.equal(rt.Security.hasQuickPin(), false);

  await assert.rejects(() => rt.Security.configureQuickPin("123"), /4 y 6 cifras/);
  await assert.rejects(() => rt.Security.configureQuickPin("1234567"), /4 y 6 cifras/);
  await rt.Security.configureQuickPin("4826");
  assert.equal(rt.Security.hasQuickPin(), true);
  const accepted = await rt.Security.verifyQuickPin("4826");
  assert.equal(accepted.ok, true);
  assert.equal(accepted.retryAfter, 0);

  const failed = [];
  for (let i = 0; i < 5; i++) failed.push(await rt.Security.verifyQuickPin("0000"));
  assert.equal(failed[4].ok, false);
  assert.equal(failed[4].retryAfter, 30);
  const blocked = await rt.Security.verifyQuickPin("4826");
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfter > 0);

  const stores = [...rt.db.stores.values()];
  assert.equal(JSON.stringify(stores.map(rows => [...rows.values()])).includes("4826"), false);
  rt.Security.lock();
  assert.equal(rt.Security.getActiveKey(), null);
  assert.equal(rt.Security.hasQuickPin(), false);
  await assert.rejects(() => rt.Security.verifyQuickPin("4826"), /PIN rápido no está disponible/);
  assert.ok(key);
});

test("configurar un PIN en curso no puede reactivar una sesión bloqueada", async () => {
  const rt = await runtime(), password = "otra frase segura para prueba de sesión 2026";
  await unlock(rt, password, { tasks: [] });
  const pending = rt.Security.configureQuickPin("5931");
  rt.Security.lock();
  await assert.rejects(() => pending, /sesión se ha bloqueado/);
  assert.equal(rt.Security.hasQuickPin(), false);
  assert.equal(rt.Security.getActiveKey(), null);
});


test("un fallo de cuota al guardar un adjunto se comunica y no deja un archivo parcial", async () => {
  const rt = await runtime();
  const key = await unlock(rt, "contraseña de cuota de prueba 2026", { tasks: [] });
  rt.db.failOnWriteTransaction = rt.db.writeTransactionCount + 1;
  const quotaError = new Error("Quota exceeded");
  quotaError.name = "QuotaExceededError";
  rt.db.failOnWriteTransactionError = quotaError;
  await assert.rejects(
    () => rt.S.saveEncryptedAttachment(key, "documento-cuota", new FakeFile(["contenido"], "prueba.txt", { type: "text/plain" }), { id: "adjunto-cuota" }),
    /almacenamiento.*lleno/i
  );
  assert.equal((await rt.S.getAllEncryptedAttachments(key)).length, 0);
});

test("los adjuntos grandes se cifran, recuperan íntegros y se pueden borrar sin dejar residuos", async () => {
  const rt = await runtime();
  const key = await unlock(rt, "contraseña segura para archivo grande 2026", { tasks: [] });
  const bytes = new Uint8Array(12 * 1024 * 1024);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + (i >>> 8)) & 255;
  const file = new FakeFile([bytes], "video-prueba.mp4", { type: "video/mp4" });
  const saved = await rt.S.saveEncryptedAttachment(key, "gallery-large", file, { id: "gallery-large-12mb" });
  assert.equal(saved.size, bytes.byteLength);
  const stored = rt.db.stores.get("secureAttachments").get("gallery-large-12mb");
  assert.ok(stored?.envelope);
  assert.equal(Object.hasOwn(stored, "blob"), false);
  const recovered = await rt.S.getEncryptedAttachment(key, "gallery-large-12mb");
  assert.equal(recovered.blob.size, bytes.byteLength);
  const recoveredBytes = new Uint8Array(await recovered.blob.arrayBuffer());
  assert.deepEqual(recoveredBytes, bytes);
  await rt.S.deleteEncryptedAttachment("gallery-large-12mb");
  assert.equal(await rt.S.getEncryptedAttachment(key, "gallery-large-12mb"), null);
});
