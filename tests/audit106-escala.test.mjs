/* Pruebas test.106 — bloqueantes de escala Audiolibro/copia/instantáneas
   (auditoría 3, BQ-1..BQ-3). Solo datos ficticios.
   db.js se prueba con un IndexedDB falso instrumentado que mide
   cuántos bytes de valores se leen de cada store: así se aserta que
   listar metadatos, crear instantáneas y listarlas NO leen los
   adjuntos enteros, y que la copia parcial no lee los excluidos. */
process.env.TZ = "Europe/Madrid";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [dbSrc, backup97Src, audiolibroSrc] = await Promise.all([
  read("db.js"), read("backup97.js"), read("audiolibro.js")
]);
const eqJson = (actual, expected, msg) => assert.equal(JSON.stringify(actual), JSON.stringify(expected), msg);
const MB = 1024 * 1024;

/* ---------- IndexedDB falso instrumentado ---------- */
function createFakeIndexedDB() {
  const databases = new Map();
  const reads = [];
  const valueBytes = (value) => {
    try { return JSON.stringify(value)?.length || 0; } catch { return 0; }
  };
  function makeStore(entry, name, tx) {
    const map = entry.stores.get(name);
    function request(op, track) {
      const req = { result: undefined, error: null, onsuccess: null, onerror: null };
      tx._pending++;
      queueMicrotask(() => {
        try {
          req.result = op();
          if (track) reads.push({ store: name, ...track(req.result) });
        } catch (error) {
          req.error = error;
          tx._pending--;
          tx.error = error;
          if (req.onerror) req.onerror({ target: req });
          if (!tx._completed) {
            tx._completed = true;
            queueMicrotask(() => { if (tx.onerror) tx.onerror({ target: tx }); });
          }
          return;
        }
        tx._pending--;
        if (req.onsuccess) req.onsuccess({ target: req });
        tx._maybeComplete();
      });
      return req;
    }
    return {
      put(record) {
        return request(() => { map.set(record.id, structuredClone(record)); return record.id; });
      },
      get(key) {
        return request(
          () => { const v = map.get(key); return v === undefined ? undefined : structuredClone(v); },
          (result) => ({ op: "get", key, bytes: valueBytes(result) })
        );
      },
      delete(key) { return request(() => { map.delete(key); return undefined; }); },
      clear() { return request(() => { map.clear(); return undefined; }); },
      getAll() {
        return request(
          () => [...map.values()].map(v => structuredClone(v)),
          (result) => ({ op: "getAll", bytes: result.reduce((sum, v) => sum + valueBytes(v), 0) })
        );
      },
      getAllKeys() {
        return request(
          () => [...map.keys()],
          (result) => ({ op: "keys", bytes: result.reduce((sum, k) => sum + String(k).length, 0) })
        );
      },
      openCursor(range) {
        const keys = [...map.keys()].sort().filter(key =>
          !range || (key >= range.lower && key <= range.upper));
        const req = { result: null, error: null, onsuccess: null, onerror: null };
        tx._pending++;
        let index = 0;
        const step = () => {
          queueMicrotask(() => {
            if (index >= keys.length) {
              req.result = null;
              tx._pending--;
              if (req.onsuccess) req.onsuccess({ target: req });
              tx._maybeComplete();
              return;
            }
            const key = keys[index++];
            const value = structuredClone(map.get(key));
            reads.push({ store: name, op: "cursor", key, bytes: valueBytes(value) });
            req.result = { key, value, continue: step };
            if (req.onsuccess) req.onsuccess({ target: req });
          });
        };
        step();
        return req;
      },
    };
  }
  function makeTx(entry, storeNames) {
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    const tx = {
      error: null, oncomplete: null, onerror: null, onabort: null,
      _pending: 0, _completed: false,
      objectStore(name) {
        if (!names.includes(name)) throw new Error("store no incluido en la transacción: " + name);
        if (!entry.stores.has(name)) throw new Error("store inexistente: " + name);
        return makeStore(entry, name, tx);
      },
      abort() {
        if (tx._completed) return;
        tx._completed = true;
        if (tx.onabort) queueMicrotask(() => tx.onabort({ target: tx }));
      },
      _maybeComplete() {
        if (tx._pending === 0 && !tx._completed) {
          tx._completed = true;
          if (tx.oncomplete) queueMicrotask(() => tx.oncomplete({ target: tx }));
        }
      },
    };
    return tx;
  }
  function makeDb(entry) {
    return {
      objectStoreNames: { contains(name) { return entry.stores.has(name); } },
      createObjectStore(name) {
        if (!entry.stores.has(name)) entry.stores.set(name, new Map());
        return { createIndex() {} };
      },
      transaction(storeNames) { return makeTx(entry, storeNames); },
      close() {},
    };
  }
  return {
    reads,
    resetReads() { reads.length = 0; },
    valueBytesRead(store) {
      return reads
        .filter(r => r.store === store && r.op !== "keys")
        .reduce((sum, r) => sum + r.bytes, 0);
    },
    getKeysRead(store) {
      return reads.filter(r => r.store === store && r.op === "get").map(r => r.key);
    },
    open(name, version) {
      const request = { result: null, error: null, onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
      queueMicrotask(() => {
        let entry = databases.get(name);
        const isNew = !entry;
        if (isNew) { entry = { version, stores: new Map() }; databases.set(name, entry); }
        request.result = makeDb(entry);
        if (isNew || version > entry.version) {
          entry.version = version;
          if (request.onupgradeneeded) request.onupgradeneeded({ target: request });
        }
        if (request.onsuccess) request.onsuccess({ target: request });
      });
      return request;
    },
    storeMap(name) {
      return databases.get("mi-dia-2-0-local").stores.get(name);
    },
  };
}

/* Crypto de pega: el sobre ES el valor; el ciphertext crece con el
   contenido para que las mediciones de bytes sean representativas. */
const cryptoStub = {
  encryptJson: async (_key, value) => ({ __plain: structuredClone(value), ciphertext: "x".repeat(JSON.stringify(value).length) }),
  decryptJson: async (_key, envelope) => {
    if (!envelope || envelope.__corrupt) throw new Error("No se pudo autenticar o descifrar el contenido.");
    return structuredClone(envelope.__plain);
  },
  encryptBytes: async (_key, bytes) => ({ __bytes: [...bytes], ciphertext: "y".repeat(bytes.length) }),
  decryptBytes: async (_key, envelope) => {
    if (!envelope || envelope.__corrupt) throw new Error("No se pudo autenticar o descifrar el contenido.");
    return new Uint8Array(envelope.__bytes);
  },
  toBase64: (bytes) => Buffer.from(bytes).toString("base64"),
  fromBase64: (value) => new Uint8Array(Buffer.from(value, "base64")),
};

function loadStorage(fake) {
  const sandbox = {
    console, indexedDB: fake, MiDiaCrypto: cryptoStub,
    crypto: globalThis.crypto, navigator: {},
    Blob: globalThis.Blob, File: globalThis.File,
    TextEncoder: globalThis.TextEncoder, TextDecoder: globalThis.TextDecoder,
    IDBKeyRange: { bound: (lower, upper) => ({ lower, upper }) },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(dbSrc, sandbox, { filename: "db.js" });
  return sandbox.MiDiaStorage;
}

function loadBackup97() {
  const sandbox = { console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(backup97Src, sandbox, { filename: "backup97.js" });
  return sandbox.MiDiaBackup97;
}

function loadAudiolibro() {
  const sandbox = { console, navigator: {}, document: { addEventListener() {} } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(audiolibroSrc, sandbox, { filename: "audiolibro.js" });
  return sandbox.MiDiaAudiolibro;
}

const KEY = "clave-ficticia";
const pdfFile = (name, size) => new File([new Uint8Array(size).fill(37)], name, { type: "application/pdf" });

/* Biblioteca grande simulada: 72 temas + una foto, indexada una vez. */
async function seedLibrary(storage, { temas = 72, size = 16 * 1024 } = {}) {
  await storage.saveEncryptedData(KEY, { audiobooks: [], tasks: [{ id: "t1", title: "Ficticia" }] }, 0);
  const ids = [];
  for (let i = 1; i <= temas; i++) {
    const id = "tema-" + String(i).padStart(2, "0");
    ids.push(id);
    await storage.saveEncryptedAttachment(KEY, "libro-" + i, pdfFile(id + ".pdf", size), { id });
  }
  await storage.saveEncryptedAttachment(KEY, "recuerdo-1",
    new File([new Uint8Array(size).fill(9)], "foto.jpg", { type: "image/jpeg" }), { id: "foto-1" });
  await storage.migrateEncryptedAttachmentMetadata(KEY);
  return ids;
}

/* ---------- BQ-1: metadatos sin leer adjuntos enteros ---------- */

test("BQ-1 navegar/listar metadatos con 72 temas no lee ningún adjunto entero", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  const ids = await seedLibrary(storage);

  fake.resetReads();
  const unaVez = await storage.listAllEncryptedAttachments(KEY);
  assert.equal(unaVez.length, 73);
  assert.equal(unaVez.find(x => x.id === "tema-72").size, 16 * 1024);
  assert.equal(fake.valueBytesRead("secureAttachments"), 0,
    "listar metadatos no debe leer valores de secureAttachments, solo claves");
  assert.ok(fake.valueBytesRead("secureData") < (73 * 16 * 1024) / 8,
    "el índice ligero leído en una pantalla es pequeño frente a la biblioteca");

  fake.resetReads();
  for (let navegacion = 0; navegacion < 3; navegacion++) {
    const items = await storage.listAllEncryptedAttachments(KEY);
    assert.equal(items.length, 73);
  }
  const porDocumento = await storage.listEncryptedAttachments(KEY, "libro-12");
  eqJson(Array.from(porDocumento, x => x.id), ["tema-12"]);
  assert.equal(fake.valueBytesRead("secureAttachments"), 0,
    "navegar entre pantallas sigue sin leer adjuntos enteros");

  /* Abrir un tema sí lee ese adjunto, y solo ese (lectura perezosa). */
  fake.resetReads();
  const abierto = await storage.getEncryptedAttachment(KEY, "tema-12");
  assert.equal(abierto.blob.size, 16 * 1024);
  eqJson(fake.getKeysRead("secureAttachments"), ["tema-12"]);
  assert.equal(ids.length, 72);
});

test("BQ-1 el desbloqueo ya no relee la biblioteca: migrar con índice completo es ligero", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedLibrary(storage);
  fake.resetReads();
  const migrados = await storage.migrateEncryptedAttachmentMetadata(KEY);
  assert.equal(migrados, 0);
  assert.equal(fake.valueBytesRead("secureAttachments"), 0);
});

test("BQ-1 un adjunto dañado tras indexarse se detecta al abrirlo y sale de los listados", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedLibrary(storage, { temas: 3, size: 1024 });
  const map = fake.storeMap("secureAttachments");
  const record = map.get("tema-02");
  map.set("tema-02", { ...record, envelope: { __corrupt: true } });

  await assert.rejects(storage.getEncryptedAttachment(KEY, "tema-02"),
    (error) => error.code === "QUARANTINED_RECORD");
  const items = await storage.listAllEncryptedAttachments(KEY);
  assert.equal(items.some(x => x.id === "tema-02"), false);
  assert.equal((await storage.getQuarantine()).length, 1);
});

/* ---------- BQ-3: instantáneas sin duplicar la biblioteca ---------- */

test("BQ-3 las últimas 5 instantáneas siguen siendo 5 con biblioteca grande y no la duplican", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedLibrary(storage);
  const libraryBytes = 73 * 16 * 1024;

  let version = 1;
  for (let i = 0; i < 7; i++) {
    await storage.saveEncryptedData(KEY, { contador: i, audiobooks: [] }, version++);
    fake.resetReads();
    const result = await storage.createAutoSnapshot(KEY, "guardado");
    assert.equal(result.created, true);
    assert.equal(fake.valueBytesRead("secureAttachments"), 0,
      "crear la instantánea no lee adjuntos enteros");
    assert.equal(result.snapshot.attachmentCount, 73);
    assert.equal(result.snapshot.referencedCount, 73);
    assert.equal(result.snapshot.embeddedCount, 0);
    assert.equal(result.snapshot.includesAttachmentBytes, false);
    assert.ok(result.snapshot.approxBytes < libraryBytes / 10,
      "la instantánea pesa datos+referencias, no la biblioteca");
  }
  fake.resetReads();
  const list = await storage.listAutoSnapshots();
  assert.equal(list.length, 5, "las últimas 5, también con biblioteca grande");
  assert.equal(fake.valueBytesRead("secureAttachments"), 0);
  assert.ok(fake.valueBytesRead("secureData") < 64 * 1024,
    "listar instantáneas lee solo resúmenes ligeros");
  const totalSnapshotBytes = list.reduce((sum, snap) => sum + snap.approxBytes, 0);
  assert.ok(totalSnapshotBytes < libraryBytes / 2);

  /* Compartir a Archivos con plan parcial: metadatos ligeros para
     planificar y payload solo con los incluidos, resto declarado. */
  fake.resetReads();
  const metaSnap = await storage.getAutoSnapshotAttachmentMetadata(KEY, list[0].id);
  assert.equal(metaSnap.items.length, 73);
  assert.equal(fake.valueBytesRead("secureAttachments"), 0);
  fake.resetReads();
  const payload = await storage.getAutoSnapshotPayload(KEY, list[0].id,
    { includedAttachmentIds: ["tema-01", "foto-1"] });
  assert.equal(payload.attachments.length, 2);
  assert.equal(payload.partial, true);
  assert.equal(payload.excludedAttachments.length, 71);
  eqJson(fake.getKeysRead("secureAttachments").sort(), ["foto-1", "tema-01"]);
});

test("BQ-3 restaurar declara ausentes/conservados y revierte metadatos sin tocar contenido", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedLibrary(storage, { temas: 3, size: 1024 });
  const snap = await storage.createAutoSnapshot(KEY, "manual", { force: true });

  /* Después de la instantánea: favorito en tema-01, borro tema-02,
     añado un adjunto nuevo y cambio los datos. */
  await storage.updateEncryptedAttachmentMetadata(KEY, "tema-01", { favorite: true });
  await storage.deleteEncryptedAttachment("tema-02");
  await storage.saveEncryptedAttachment(KEY, "doc-nuevo",
    new File(["nuevo ficticio"], "nuevo.txt", { type: "text/plain" }), { id: "adj-nuevo" });
  await storage.saveEncryptedData(KEY, { contador: 99 }, 1);

  const restored = await storage.restoreAutoSnapshot(KEY, snap.snapshot.id);
  eqJson(Array.from(restored.missingAttachments), ["tema-02"]);
  assert.equal(restored.keptAttachmentCount, 1, "el adjunto añadido después se conserva");
  assert.equal(restored.attachmentCount, 3, "tema-01, tema-03 y la foto siguen presentes");
  eqJson(await storage.getEncryptedData(KEY), { audiobooks: [], tasks: [{ id: "t1", title: "Ficticia" }] });
  const items = await storage.listAllEncryptedAttachments(KEY);
  assert.equal(items.find(x => x.id === "tema-01").favorite, undefined,
    "los metadatos vuelven al estado de la instantánea");
  assert.ok(items.some(x => x.id === "adj-nuevo"));
  assert.equal(items.some(x => x.id === "tema-02"), false);
});

test("BQ-3 si el contenido cambió desde la instantánea se conserva el actual y se declara", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedLibrary(storage, { temas: 2, size: 1024 });
  const snap = await storage.createAutoSnapshot(KEY, "manual", { force: true });
  await storage.saveEncryptedAttachment(KEY, "libro-1", pdfFile("tema-01.pdf", 2048), { id: "tema-01" });
  const restored = await storage.restoreAutoSnapshot(KEY, snap.snapshot.id);
  eqJson(Array.from(restored.changedAttachments), ["tema-01"]);
  const current = await storage.getEncryptedAttachment(KEY, "tema-01");
  assert.equal(current.blob.size, 2048, "no se pisa el contenido actual");
});

test("BQ-3 instantánea antigua test.105 se convierte a referencias y deja de duplicar", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedLibrary(storage, { temas: 3, size: 4096 });
  /* Instantánea en formato antiguo: sobres de adjuntos dentro. */
  const attachments = fake.storeMap("secureAttachments");
  const root = fake.storeMap("secureData").get("root");
  const legacy = {
    id: "snapshot:legacy-1", snapshotId: "legacy-1", seq: 1,
    createdAt: "2026-12-19T00:00:00.000Z", reason: "guardado", dataVersion: 1,
    fingerprint: "legacy", approxBytes: 999999,
    dataEnvelope: root.envelope,
    attachments: ["tema-01", "tema-02"].map(id => {
      const record = attachments.get(id);
      return { id, envelope: record.envelope, metadata: record.metadata };
    }),
    quarantined: []
  };
  fake.storeMap("secureData").set(legacy.id, structuredClone(legacy));

  const list = await storage.listAutoSnapshots();
  assert.equal(list.length, 1);
  const converted = fake.storeMap("secureData").get("snapshot:legacy-1");
  assert.equal(converted.attachments, undefined, "ya no guarda sobres dentro");
  assert.equal(converted.attachmentRefs.length, 2);
  assert.equal(converted.embeddedAttachments.length, 0);
  assert.ok(converted.approxBytes < 8192);
  const payload = await storage.getAutoSnapshotPayload(KEY, "legacy-1");
  assert.equal(payload.attachments.length, 2);
  assert.equal(payload.partial, false);
});

test("BQ-3 lo incrustado que ya no está en el dispositivo se conserva y se resucita al restaurar", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedLibrary(storage, { temas: 2, size: 1024 });
  const record = fake.storeMap("secureAttachments").get("tema-02");
  const root = fake.storeMap("secureData").get("root");
  fake.storeMap("secureData").set("snapshot:legacy-2", structuredClone({
    id: "snapshot:legacy-2", snapshotId: "legacy-2", seq: 1,
    createdAt: "2026-12-19T00:00:00.000Z", reason: "guardado", dataVersion: 1,
    fingerprint: "legacy2", approxBytes: 9999, dataEnvelope: root.envelope,
    attachments: [{ id: "tema-02", envelope: record.envelope, metadata: record.metadata }],
    quarantined: []
  }));
  await storage.deleteEncryptedAttachment("tema-02");
  const restored = await storage.restoreAutoSnapshot(KEY, "legacy-2");
  assert.equal(restored.embeddedRestoredCount, 1);
  const items = await storage.listAllEncryptedAttachments(KEY);
  assert.ok(items.some(x => x.id === "tema-02"), "el único sobre conservado resucita el adjunto");
});

/* ---------- BQ-2: copia parcial declarada ---------- */

test("BQ-2 el plan de copia parcial prioriza no-Audiolibro y declara los PDF excluidos", () => {
  const backup97 = loadBackup97();
  const items = [];
  for (let i = 1; i <= 72; i++) {
    items.push({
      id: "tema-" + i, documentId: "libro-" + i, name: "tema-" + i + ".pdf",
      size: MB, createdAt: "2026-01-" + String((i % 28) + 1).padStart(2, "0") + "T00:00:00Z"
    });
  }
  items.push({ id: "foto-1", documentId: "recuerdo-1", name: "foto.jpg", size: 20 * MB, createdAt: "2026-02-01T00:00:00Z" });
  items.push({ id: "voz-1", documentId: "nota-1", name: "nota.m4a", size: MB, createdAt: "2026-02-02T00:00:00Z" });
  const audiobookIds = items.filter(x => x.id.startsWith("tema-")).map(x => x.id);

  const totals = backup97.attachmentTotals(items, audiobookIds);
  assert.equal(totals.totalBytes, 93 * MB);
  assert.equal(totals.audiobookBytes, 72 * MB);
  assert.equal(totals.otherBytes, 21 * MB, "el aviso cuenta fotos/voz, no solo la biblioteca");
  assert.equal(totals.overLimit, true);

  const plan = backup97.planPartialBackup(items, { audiobookAttachmentIds: audiobookIds });
  assert.equal(plan.partial, true);
  assert.ok(plan.includedBytes <= 40 * MB, "lo incluido cabe en el límite de la copia");
  assert.ok(plan.includedIds.includes("foto-1") && plan.includedIds.includes("voz-1"),
    "fotos y voz entran antes que los PDF");
  assert.ok(plan.excludedAudiobookCount > 0);
  assert.equal(plan.excludedOtherCount, 0);
  assert.ok(plan.excluded.every(x => x.reason.includes("Audiolibro")));

  const declaration = backup97.partialBackupDeclaration(plan);
  assert.equal(declaration.partial, true);
  assert.equal(declaration.excludedCount, plan.excluded.length);
  const saneada = backup97.sanitizePartialBackupDeclaration(JSON.parse(JSON.stringify(declaration)));
  assert.equal(saneada.excludedCount, declaration.excludedCount);
  assert.equal(backup97.sanitizePartialBackupDeclaration({ partial: false }), null);

  const aviso = backup97.partialBackupWarningText(plan);
  assert.match(aviso, /quedarán fuera \d+ PDF de Audiolibro/);
  assert.match(aviso, /declarado dentro de la propia copia/);
  assert.match(aviso, /se conservan/);
  assert.equal(backup97.partialBackupWarningText(
    backup97.planPartialBackup(items.slice(0, 2), { audiobookAttachmentIds: audiobookIds })), "");

  /* Solo Audiolibro ya cuenta como datos que proteger (avisos 7/30 días). */
  assert.equal(backup97.hasUserData({ settings: {}, audiobooks: [{ id: "libro-1" }] }), true);
  assert.equal(backup97.hasUserData({ settings: {}, music: [{ id: "m1" }] }), true);
  assert.equal(backup97.hasUserData({ settings: {}, audiobooks: [] }), false);
});

test("BQ-2 el aviso de Audiolibro cuenta todos los adjuntos, no solo la biblioteca", () => {
  const audiolibro = loadAudiolibro();
  const warning = audiolibro.attachmentBackupWarning(25 * MB, 72, {
    totalBytes: 45 * MB, audiobookBytes: 25 * MB, otherBytes: 20 * MB
  });
  assert.equal(warning.level, "partial");
  assert.match(warning.text, /todos tus adjuntos/);
  assert.match(warning.text, /no son de Audiolibro/);
  assert.match(warning.text, /nunca se quedan sin copia por la biblioteca/);
  const ok = audiolibro.attachmentBackupWarning(5 * MB, 10, {
    totalBytes: 8 * MB, audiobookBytes: 5 * MB, otherBytes: 3 * MB
  });
  assert.equal(ok.level, "ok");
  const sinTotales = audiolibro.attachmentBackupWarning(5 * MB, 10, null);
  assert.match(sinTotales.text, /aún no se ha podido contar el resto/);
});

test("BQ-2 copia parcial: solo se leen los incluidos y al restaurar se conserva lo del dispositivo", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  const backup97 = loadBackup97();
  await storage.saveEncryptedData(KEY, {
    tasks: [{ id: "t1", title: "Ficticia" }],
    audiobooks: [{ id: "libro-1", attachmentId: "tema-01" }, { id: "libro-2", attachmentId: "tema-02" }],
    voiceNotes: [{ id: "nota-1", attachmentId: "voz-1" }]
  }, 0);
  await storage.saveEncryptedAttachment(KEY, "libro-1", pdfFile("tema-01.pdf", 2000), { id: "tema-01" });
  await storage.saveEncryptedAttachment(KEY, "libro-2", pdfFile("tema-02.pdf", 2000), { id: "tema-02" });
  await storage.saveEncryptedAttachment(KEY, "nota-1",
    new File([new Uint8Array(1000).fill(3)], "nota.m4a", { type: "audio/mp4" }), { id: "voz-1" });

  const metadata = await storage.listAllEncryptedAttachments(KEY);
  const plan = backup97.planPartialBackup(metadata, {
    audiobookAttachmentIds: ["tema-01", "tema-02"],
    limitBytes: 3000
  });
  assert.equal(plan.partial, true);
  assert.ok(plan.includedIds.includes("voz-1"));
  assert.equal(plan.excluded.length, 1);

  fake.resetReads();
  const informe = await storage.getEncryptedAttachmentsByIds(KEY, plan.includedIds);
  assert.equal(informe.items.length, plan.includedIds.length);
  eqJson(fake.getKeysRead("secureAttachments").sort(), [...plan.includedIds].sort(),
    "los excluidos ni siquiera se leen para crear la copia");

  /* Restaurar la parcial en este dispositivo: el PDF excluido se conserva. */
  const data = await storage.getEncryptedData(KEY);
  const result = await storage.replaceEncryptedSnapshot(KEY, data, informe.items, {
    keepExistingAttachments: true,
    excludedAttachmentIds: plan.excludedIds
  });
  assert.equal(result.partial, true);
  assert.equal(result.keptAttachmentCount, 1);
  eqJson(Array.from(result.missingDeclaredAttachments), []);
  const items = await storage.listAllEncryptedAttachments(KEY);
  assert.equal(items.length, 3, "ningún archivo se pierde al restaurar la copia parcial aquí");
  assert.match(backup97.partialRestoreResultText(
    backup97.partialBackupDeclaration(plan), result), /se han conservado/);
});

test("BQ-2 restaurar la parcial en un dispositivo sin los excluidos los declara como faltantes", async () => {
  const backup97 = loadBackup97();
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await storage.saveEncryptedData(KEY, { tasks: [] }, 0);
  const result = await storage.replaceEncryptedSnapshot(KEY,
    { tasks: [{ id: "t1", title: "Restaurada ficticia" }], audiobooks: [{ id: "libro-9", attachmentId: "tema-09" }] },
    [{ id: "foto-1", documentId: "recuerdo-1", name: "foto.jpg", type: "image/jpeg", blob: new Blob(["foto ficticia"]) }],
    { keepExistingAttachments: true, excludedAttachmentIds: ["tema-09"] });
  eqJson(Array.from(result.missingDeclaredAttachments), ["tema-09"]);
  eqJson(await storage.getEncryptedData(KEY),
    { tasks: [{ id: "t1", title: "Restaurada ficticia" }], audiobooks: [{ id: "libro-9", attachmentId: "tema-09" }] });
  const texto = backup97.partialRestoreResultText(
    { partial: true, excludedCount: 1, excludedBytes: MB }, result);
  assert.match(texto, /Faltan 1 de los excluidos/);
  assert.match(texto, /vuelve a añadirlos/);
});

/* ---------- Borrado total: orden seguro ---------- */

test("borrado total: clearSnapshotAndIndexRecordsForWipe deja sin instantáneas ni índices", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedLibrary(storage, { temas: 3, size: 1024 });
  await storage.createAutoSnapshot(KEY, "manual", { force: true });
  assert.equal((await storage.listAutoSnapshots()).length, 1);

  const result = await storage.clearSnapshotAndIndexRecordsForWipe();
  assert.equal(result.deletedSnapshots, 1);
  eqJson(await storage.listAutoSnapshots(), []);
  const keys = [...fake.storeMap("secureData").keys()];
  assert.equal(keys.some(k => k.startsWith("snapshot:")), false);
  assert.equal(keys.some(k => k.startsWith("snapshot-meta:")), false);
  assert.equal(keys.some(k => k.startsWith("attachment-meta-index:")), false);
  assert.ok(keys.includes("root"), "el registro principal lo gestiona el resto del borrado");
  /* Si el borrado se abortara aquí, la app sigue funcionando:
     el índice se reconstruye al listar. */
  const items = await storage.listAllEncryptedAttachments(KEY);
  assert.equal(items.length, 4);
});
