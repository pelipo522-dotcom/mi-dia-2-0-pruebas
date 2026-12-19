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
    this.failNextTransaction = false;
  }
  createObjectStore(name) {
    const rows = new Map(); this.stores.set(name, rows); return new FakeStore(rows);
  }
  transaction(names, mode = "readonly") {
    const db = this, storeNames = Array.isArray(names) ? names : [names];
    const fail = mode === "readwrite" && db.failNextTransaction;
    if (fail) db.failNextTransaction = false;
    const working = new Map();
    for (const name of storeNames) {
      if (!db.stores.has(name)) throw new Error("Missing store " + name);
      const original = db.stores.get(name);
      working.set(name, fail ? new Map([...original].map(([key, value]) => [key, structuredClone(value)])) : original);
    }
    const tx = { oncomplete: null, onerror: null, onabort: null, error: null,
      objectStore(name) { if (!working.has(name)) throw new Error("Missing transaction store " + name); return new FakeStore(working.get(name)); }
    };
    setTimeout(() => {
      if (fail) { tx.error = new Error("QuotaExceededError simulado"); tx.onabort?.({ target: tx }); }
      else tx.oncomplete?.({ target: tx });
    }, 0);
    return tx;
  }
  close() {}
}

class FakeIndexedDB {
  constructor() { this.db = new FakeDatabase(); }
  open() {
    const request = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
    setTimeout(() => {
      request.result = this.db;
      request.onupgradeneeded?.({ target: request });
      request.onsuccess?.({ target: request });
    }, 0);
    return request;
  }
}

async function makeRuntime() {
  const cryptoSource = await readFile(new URL("../crypto.js", import.meta.url), "utf8");
  const dbSource = await readFile(new URL("../db.js", import.meta.url), "utf8");
  const indexedDB = new FakeIndexedDB();
  const window = { indexedDB, crypto: webcrypto };
  const context = { window, indexedDB, crypto: webcrypto, Blob, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer,
    structuredClone, setTimeout, queueMicrotask,
    btoa: value => Buffer.from(value, "binary").toString("base64"),
    atob: value => Buffer.from(value, "base64").toString("binary")
  };
  context.globalThis = context;
  vm.runInNewContext(cryptoSource, context, { filename: "crypto.js" });
  context.MiDiaCrypto = window.MiDiaCrypto;
  vm.runInNewContext(dbSource, context, { filename: "db.js" });
  return { C: window.MiDiaCrypto, S: window.MiDiaStorage, db: indexedDB.db };
}

test("IndexedDB privada cifra, lista, exporta y restaura la bóveda sin mezclarla con datos generales", async () => {
  const { C, S, db } = await makeRuntime();
  const password = "frase de acceso privada para pruebas 2026";
  const key = await C.createDataKey();
  const keyEnvelope = await C.wrapDataKey(key, password);
  await S.savePrivateVaultConfig({ keyEnvelope });
  const first = { id: "vault-a", title: "Correo", username: "cuenta@example.test", website: "https://example.test", secret: "clave secreta", notes: "nota privada", updatedAt: "2026-12-08T12:00:00.000Z" };
  await S.savePrivateVaultEntry(key, first);
  const listed = await S.listPrivateVaultEntries(key);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].secret, first.secret);
  const snapshot = await S.getPrivateVaultSnapshot();
  assert.equal(snapshot.entries.length, 1);
  assert.equal(JSON.stringify(snapshot.entries).includes(first.secret), false);
  assert.equal(JSON.stringify(snapshot.entries).includes(first.title), false);
  assert.equal(db.stores.has("secureData"), true);
  assert.equal(db.stores.has("privateVault"), true);
  assert.equal(db.stores.get("privateVault").size, 2);

  /* B-07 (test.104): con una clave que no descifra, la entrada queda en
     cuarentena y la Bóveda abre con el resto (aquí, vacía) en vez de
     bloquearse; con la clave correcta vuelve a verse y sale de cuarentena. */
  const wrongKey = await C.createDataKey();
  assert.equal((await S.listPrivateVaultEntries(wrongKey)).length, 0);
  const quarantine = await S.getQuarantine();
  assert.equal(quarantine.length, 1);
  assert.equal(quarantine[0].kind, "vault-entry");
  assert.equal((await S.listPrivateVaultEntries(key)).length, 1);
  assert.equal((await S.getQuarantine()).length, 0);

  const nextKey = await C.createDataKey();
  const nextEnvelope = await C.wrapDataKey(nextKey, "otra frase de acceso privada de prueba 2026");
  const nextEntry = { id: "vault-b", title: "Servidor", username: "admin", website: "https://server.example.test", secret: "otro secreto", notes: "", updatedAt: "2026-12-08T13:00:00.000Z" };
  const nextRows = [{ id: nextEntry.id, envelope: await C.encryptJson(nextKey, nextEntry, "private-vault-entry", nextEntry.id) }];
  await assert.rejects(() => S.replacePrivateVaultSnapshot(nextKey, { keyEnvelope: nextEnvelope }, [...nextRows, ...nextRows]));
  const corruptRows = [{ id: nextEntry.id, envelope: { ...nextRows[0].envelope, ciphertext: nextRows[0].envelope.ciphertext.slice(0, -4) + "AAAA" } }];
  await assert.rejects(() => S.replacePrivateVaultSnapshot(nextKey, { keyEnvelope: nextEnvelope }, corruptRows));
  assert.equal((await S.listPrivateVaultEntries(key)).length, 1);
  db.failNextTransaction = true;
  await assert.rejects(() => S.replacePrivateVaultSnapshot(nextKey, { keyEnvelope: nextEnvelope }, nextRows), /QuotaExceededError simulado/);
  assert.equal((await S.listPrivateVaultEntries(key)).length, 1);
  await S.replacePrivateVaultSnapshot(nextKey, { keyEnvelope: nextEnvelope }, nextRows);
  const restoredConfig = await S.getPrivateVaultConfig();
  const restoredKey = await C.unwrapDataKey(restoredConfig.keyEnvelope, "otra frase de acceso privada de prueba 2026");
  const restored = await S.listPrivateVaultEntries(restoredKey);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].title, "Servidor");
  assert.equal(restored[0].secret, "otro secreto");
});


test("el almacenamiento cifrado restaura datos y adjuntos asociados sin mezclar registros anteriores", async () => {
  const { C, S, db } = await makeRuntime();
  const key = await C.createDataKey();
  await S.saveEncryptedData(key, { tasks: [{ id: "old", title: "Antigua" }] });
  await S.saveEncryptedAttachment(key, "doc-old", new Blob(["archivo antiguo"], { type: "text/plain" }), { id: "attachment-old" });
  const oldAttachments = await S.getAllEncryptedAttachments(key);
  assert.equal(oldAttachments.length, 1);
  assert.equal(oldAttachments[0].documentId, "doc-old");
  assert.equal(await oldAttachments[0].blob.text(), "archivo antiguo");

  const nextData = { tasks: [{ id: "new", title: "Nueva" }] };
  const nextAttachments = [{ id: "attachment-new", documentId: "doc-new", name: "nuevo.txt", type: "text/plain", blob: new Blob(["archivo nuevo"], { type: "text/plain" }) }];
  const result = await S.replaceEncryptedSnapshot(key, nextData, nextAttachments);
  assert.equal(result.attachmentCount, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(await S.getEncryptedData(key))), nextData);
  const restored = await S.getAllEncryptedAttachments(key);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].id, "attachment-new");
  assert.equal(restored[0].documentId, "doc-new");
  assert.equal(await restored[0].blob.text(), "archivo nuevo");
  await assert.rejects(() => S.replaceEncryptedSnapshot(key, { tasks: [] }, [nextAttachments[0], nextAttachments[0]]));
  assert.deepEqual(JSON.parse(JSON.stringify(await S.getEncryptedData(key))), nextData);
  assert.equal((await S.getAllEncryptedAttachments(key)).length, 1);
});


test("una transacción IndexedDB abortada durante la restauración conserva intactos los datos y adjuntos anteriores", async () => {
  const { C, S, db } = await makeRuntime();
  const key = await C.createDataKey();
  const original = { tasks: [{ id: "original", title: "Conservar" }] };
  await S.saveEncryptedData(key, original);
  await S.saveEncryptedAttachment(key, "original", new Blob(["archivo original"], { type: "text/plain" }), { id: "attachment-original" });
  db.failNextTransaction = true;
  const incoming = { tasks: [{ id: "incoming", title: "No sustituir" }] };
  const incomingFiles = [{ id: "attachment-incoming", documentId: "incoming", name: "nuevo.txt", type: "text/plain", blob: new Blob(["nuevo"], { type: "text/plain" }) }];
  await assert.rejects(() => S.replaceEncryptedSnapshot(key, incoming, incomingFiles), /No hay espacio suficiente en el almacenamiento del navegador/);
  assert.deepEqual(JSON.parse(JSON.stringify(await S.getEncryptedData(key))), original);
  const attachments = await S.getAllEncryptedAttachments(key);
  assert.equal(attachments.length, 1);
  assert.equal(attachments[0].id, "attachment-original");
  assert.equal(await attachments[0].blob.text(), "archivo original");
});
