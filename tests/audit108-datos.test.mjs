/* Auditoría 4 (test.111) — datos/copia/instantáneas/quiz/audiolibro:
   E-1 instantánea exportada declara parcialidad dentro del archivo,
   E-2 repaso cifrado desde el arranque, E-7 copia con >5.000
   adjuntos, E-8 favorito/etiquetas sin leer el adjunto entero,
   E-9 primera indexación con progreso e indexado de uno solo, y
   Audiolibro con caché LRU, % declarados y guardado agrupado.
   Solo datos ficticios; db.js con IndexedDB falso instrumentado. */
process.env.TZ = "Europe/Madrid";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [dbSrc, backup97Src, audiolibroSrc, quizSrc, securitySrc] = await Promise.all([
  read("db.js"), read("backup97.js"), read("audiolibro.js"), read("quiz.js"), read("security.js"),
]);

/* ---------- IndexedDB falso instrumentado (como audit106) ---------- */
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
        if (!names.includes(name)) throw new Error("store no incluido: " + name);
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
      return reads.filter(r => r.store === store && r.op !== "keys")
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

function loadModule(src, filename, extra = {}) {
  const sandbox = { console, navigator: {}, ...extra };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename });
  return sandbox;
}
function loadStorage(fake) {
  const sandbox = loadModule(dbSrc, "db.js", {
    indexedDB: fake, MiDiaCrypto: cryptoStub,
    crypto: globalThis.crypto, Blob: globalThis.Blob, File: globalThis.File,
    TextEncoder: globalThis.TextEncoder, TextDecoder: globalThis.TextDecoder,
    IDBKeyRange: { bound: (lower, upper) => ({ lower, upper }) },
  });
  return sandbox.MiDiaStorage;
}
const Backup = loadModule(backup97Src, "backup97.js").MiDiaBackup97;
const Audiolibro = loadModule(audiolibroSrc, "audiolibro.js", {
  document: { addEventListener() {} },
}).MiDiaAudiolibro;
const Quiz = loadModule(quizSrc, "quiz.js").MiDiaQuiz;

const KEY = "clave-ficticia";
const pdfFile = (name, size) => new File([new Uint8Array(size).fill(37)], name, { type: "application/pdf" });

/* ---------- E-7: más de 5.000 adjuntos ---------- */

test("E-7 plan con 6.000 adjuntos: incluye 5.000 y declara el resto, sin lanzar", () => {
  const items = [];
  for (let i = 1; i <= 6000; i++) {
    items.push({ id: "adj-" + i, documentId: "doc-" + i, name: "ficticio-" + i + ".txt",
      size: 10, createdAt: "2026-01-01T00:00:00Z" });
  }
  const plan = Backup.planPartialBackup(items, {});
  assert.equal(plan.partial, true);
  assert.equal(plan.included.length, 5000);
  assert.equal(plan.excluded.length, 1000);
  assert.equal(plan.limitCount, 5000);
  assert.match(plan.excluded[0].reason, /límite de 5000 archivos por copia/);
  const declaration = Backup.partialBackupDeclaration(plan);
  assert.equal(declaration.excludedCount, 1000);
  assert.equal(declaration.excluded.length, 1000);
  assert.match(Backup.partialBackupWarningText(plan), /5000 archivos/);
  assert.match(Backup.partialBackupWarningText(plan), /todos tus datos/);
  // Saneada al restaurar conserva el conteo.
  const clean = Backup.sanitizePartialBackupDeclaration(declaration);
  assert.equal(clean.excludedCount, 1000);
  assert.equal(clean.limitCount, 5000);
});

test("E-7 getEncryptedAttachmentsByIds acota el exceso y lo declara", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await storage.saveEncryptedData(KEY, { tasks: [] }, 0);
  await storage.saveEncryptedAttachment(KEY, "doc-1",
    new File(["ficticio"], "uno.txt", { type: "text/plain" }), { id: "adj-uno" });
  const ids = ["adj-uno"];
  for (let i = 1; i <= 5000; i++) ids.push("ausente-" + i);
  const informe = await storage.getEncryptedAttachmentsByIds(KEY, ids);
  assert.equal(informe.items.length, 1);
  assert.equal(informe.overflowIds.length, 1);
  assert.equal(informe.missingIds.length, 4999);
});

/* ---------- E-1: instantánea exportada declara parcialidad ---------- */

test("E-1 fusión de declaración: ausentes de instantánea dentro de la copia", () => {
  const plan = Backup.planPartialBackup([
    { id: "foto-1", documentId: "d1", name: "foto.jpg", size: 100, createdAt: "2026-01-01" },
    { id: "tema-01", documentId: "libro-1", name: "tema-01.pdf", size: 100, createdAt: "2026-01-02" },
  ], { audiobookAttachmentIds: ["tema-01"], limitBytes: 150 });
  const declaration = Backup.partialBackupDeclaration(plan);
  assert.equal(declaration.excluded.length, 1);
  const merged = Backup.mergePartialBackupDeclaration(declaration, [
    { id: "tema-01", documentId: "libro-1", name: "tema-01.pdf", size: 100,
      isAudiobook: true, reason: "ya no está en este dispositivo (la instantánea no duplica los archivos)" },
    { id: "tema-02", documentId: "libro-2", name: "tema-02.pdf", size: 200,
      isAudiobook: true, reason: "dañado" },
  ], { includedCount: 1, includedBytes: 100 });
  assert.equal(merged.partial, true);
  assert.equal(merged.excludedCount, 2); // sin duplicar tema-01
  const tema1 = merged.excluded.find(x => x.id === "tema-01");
  assert.match(tema1.reason, /ya no está en este dispositivo/); // motivo concreto manda
  assert.equal(merged.includedCount, 1);
  // Sin plan previo, los excluidos solos ya crean declaración.
  const solo = Backup.mergePartialBackupDeclaration(null, [
    { id: "tema-09", name: "tema-09.pdf", size: 10, isAudiobook: true, reason: "dañado" },
  ]);
  assert.equal(solo.excludedCount, 1);
  assert.equal(Backup.mergePartialBackupDeclaration(null, []), null);
  // security.js fusiona al exportar la instantánea.
  assert.match(securitySrc, /excludedAttachments: snapshotPayload\.excludedAttachments/);
  assert.match(securitySrc, /mergePartialBackupDeclaration/);
});

test("E-1 metadatos/payload de instantánea: Audiolibro de la instantánea y ausentes", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await storage.saveEncryptedData(KEY, {
    audiobooks: [{ id: "libro-1", title: "Tema 01 ficticio", attachmentId: "tema-01" }],
    tasks: [],
  }, 0);
  await storage.saveEncryptedAttachment(KEY, "libro-1", pdfFile("tema-01.pdf", 2048), { id: "tema-01" });
  await storage.saveEncryptedAttachment(KEY, "recuerdo-1",
    new File([new Uint8Array(512).fill(9)], "foto.jpg", { type: "image/jpeg" }), { id: "foto-1" });
  await storage.migrateEncryptedAttachmentMetadata(KEY);
  const snap = await storage.createAutoSnapshot(KEY, "manual", { force: true });

  // Después: el PDF se borra y los datos actuales ya no lo listan.
  await storage.deleteEncryptedAttachment("tema-01");
  await storage.saveEncryptedData(KEY, { audiobooks: [], tasks: [] }, 1);

  const meta = await storage.getAutoSnapshotAttachmentMetadata(KEY, snap.snapshot.id);
  assert.deepEqual([...meta.audiobookAttachmentIds], ["tema-01"]);
  assert.equal(meta.missingAttachments.length, 1);
  assert.equal(meta.missingAttachments[0].id, "tema-01");
  assert.equal(meta.missingAttachments[0].name, "tema-01.pdf");
  assert.equal(meta.missingAttachments[0].isAudiobook, true);
  assert.equal(meta.items.find(x => x.id === "tema-01").missing, true);
  assert.equal(meta.items.find(x => x.id === "foto-1").isAudiobook, false);

  const payload = await storage.getAutoSnapshotPayload(KEY, snap.snapshot.id);
  assert.equal(payload.partial, true);
  assert.equal(payload.attachments.length, 1);
  assert.equal(payload.excludedAttachments.length, 1);
  const excluded = payload.excludedAttachments[0];
  assert.equal(excluded.id, "tema-01");
  assert.equal(excluded.name, "tema-01.pdf");
  assert.equal(excluded.documentId, "libro-1");
  assert.equal(excluded.isAudiobook, true);
  assert.match(excluded.reason, /ya no está en este dispositivo/);
  assert.deepEqual([...payload.audiobookAttachmentIds], ["tema-01"]);
});

/* ---------- E-9/E-8: indexación con progreso y metadatos ligeros ---------- */

test("E-9 primera indexación informa del progreso (hechos/total)", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await storage.saveEncryptedData(KEY, { tasks: [] }, 0);
  for (let i = 1; i <= 12; i++) {
    await storage.saveEncryptedAttachment(KEY, "doc-" + i, pdfFile("tema-" + i + ".pdf", 256),
      { id: "tema-" + i });
  }
  const progress = [];
  await storage.migrateEncryptedAttachmentMetadata(KEY, (done, total) => progress.push([done, total]));
  assert.deepEqual(progress[0], [0, 12]);
  assert.deepEqual(progress[progress.length - 1], [12, 12]);
  for (let i = 1; i < progress.length; i++) {
    assert.ok(progress[i][0] >= progress[i - 1][0], "progreso monótono");
    assert.equal(progress[i][1], 12);
  }
  // Segunda vez ya no hay nada que indexar: sin progreso falso.
  const again = [];
  await storage.migrateEncryptedAttachmentMetadata(KEY, { onProgress: (d, t) => again.push([d, t]) });
  assert.deepEqual(again, []);
});

test("E-9 indexEncryptedAttachment indexa solo ese adjunto", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await storage.saveEncryptedData(KEY, { tasks: [] }, 0);
  for (const id of ["uno", "dos", "tres"]) {
    await storage.saveEncryptedAttachment(KEY, "doc-" + id, pdfFile(id + ".pdf", 256), { id });
  }
  fake.resetReads();
  assert.equal(await storage.indexEncryptedAttachment(KEY, "dos"), true);
  assert.deepEqual(fake.getKeysRead("secureAttachments"), ["dos"]);
  const indexKeys = [...fake.storeMap("secureData").keys()]
    .filter(k => k.startsWith("attachment-meta-index:"));
  assert.deepEqual(indexKeys, ["attachment-meta-index:dos"]);
  assert.equal(await storage.indexEncryptedAttachment(KEY, "no-existe"), false);
});

test("E-8 favorito/etiquetas/nota desde el índice sin leer el contenido", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await storage.saveEncryptedData(KEY, { tasks: [] }, 0);
  await storage.saveEncryptedAttachment(KEY, "libro-1", pdfFile("tema-grande.pdf", 64 * 1024),
    { id: "tema-grande" });
  await storage.migrateEncryptedAttachmentMetadata(KEY);

  fake.resetReads();
  const before = await storage.getAttachmentMetadata(KEY, "tema-grande");
  assert.equal(before.name, "tema-grande.pdf");
  assert.equal(before.favorite, undefined);
  const updated = await storage.updateEncryptedAttachmentMetadata(KEY, "tema-grande",
    { favorite: true, tags: "oposiciones, ficticio", caption: "Nota ficticia" });
  assert.equal(updated.favorite, true);
  assert.equal(fake.valueBytesRead("secureAttachments"), 0,
    "ni leer metadatos ni actualizarlos lee el adjunto entero");
  const after = await storage.getAttachmentMetadata(KEY, "tema-grande");
  assert.equal(after.favorite, true);
  assert.equal(after.tags, "oposiciones, ficticio");
  assert.equal(after.caption, "Nota ficticia");
  assert.equal(await storage.getAttachmentMetadata(KEY, "no-existe"), null);
  // Y el listado ligero ve el favorito actualizado.
  const items = await storage.listAllEncryptedAttachments(KEY);
  assert.equal(items.find(x => x.id === "tema-grande").favorite, true);
});

/* ---------- E-2: repaso cifrado desde el arranque ---------- */

function fakeStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    _map: map,
  };
}
const fakeSecurity = {
  encryptLocalJson: async (value) => ({ cipher: structuredClone(value) }),
  decryptLocalJson: async (envelope) => structuredClone(envelope.cipher),
};
const REVIEW_KEY = "mi-dia-quiz-review-oposiciones";

test("E-2 migrateReviewEncryption cifra el formato antiguo y es idempotente", async () => {
  const storage = fakeStorage({
    [REVIEW_KEY]: JSON.stringify([{ id: "op42-1", fails: 2 }]),
  });
  const first = await Quiz.migrateReviewEncryption(storage, fakeSecurity);
  assert.equal(first.migrated, true);
  assert.equal(first.encrypted, true);
  assert.equal(first.warning, "");
  const stored = JSON.parse(storage.getItem(REVIEW_KEY));
  assert.equal(stored.encrypted, true);
  assert.deepEqual(stored.envelope.cipher, [{ id: "op42-1", fails: 2 }]);

  const second = await Quiz.migrateReviewEncryption(storage, fakeSecurity);
  assert.equal(second.migrated, false);
  assert.equal(second.alreadyEncrypted, true);
  assert.equal(storage.getItem(REVIEW_KEY), JSON.stringify(stored));
});

test("E-2 sin clave o con fallo no cae a claro ni borra: avisa", async () => {
  const plain = JSON.stringify([{ id: "op42-1", fails: 1 }]);
  const sinClave = fakeStorage({ [REVIEW_KEY]: plain });
  const r1 = await Quiz.migrateReviewEncryption(sinClave, null);
  assert.equal(r1.migrated, false);
  assert.match(r1.warning, /sin cifrar/);
  assert.equal(sinClave.getItem(REVIEW_KEY), plain);

  const conFallo = fakeStorage({ [REVIEW_KEY]: plain });
  const r2 = await Quiz.migrateReviewEncryption(conFallo, {
    encryptLocalJson: async () => { throw new Error("fallo ficticio"); },
    decryptLocalJson: async () => [],
  });
  assert.equal(r2.migrated, false);
  assert.match(r2.warning, /No se ha podido cifrar/);
  assert.equal(conFallo.getItem(REVIEW_KEY), plain);

  const vacio = fakeStorage({});
  const r3 = await Quiz.migrateReviewEncryption(vacio, fakeSecurity);
  assert.equal(r3.empty, true);
  assert.equal(r3.warning, "");
});

test("E-2 el Quiz declara que repaso/puntuaciones/palabra diaria no van en la copia", () => {
  assert.match(Quiz.REVIEW_BACKUP_NOTE, /no entran en la copia cifrada ni en las instantáneas/);
  assert.match(Quiz.REVIEW_BACKUP_NOTE, /palabra diaria/);
  assert.match(quizSrc, /REVIEW_BACKUP_NOTE/);
});

/* ---------- Audiolibro: LRU, %, guardado agrupado, promesas ---------- */

test("Audiolibro textCache LRU: máximo de libros y de caracteres", () => {
  const cache = Audiolibro.createTextCache(3, 100);
  cache.set("a", ["x".repeat(30)]);
  cache.set("b", ["x".repeat(30)]);
  cache.set("c", ["x".repeat(30)]);
  assert.equal(cache.size(), 3);
  cache.get("a"); // a pasa a reciente; b es el menos usado
  cache.set("d", ["x".repeat(30)]);
  assert.deepEqual([...cache.keys()], ["c", "a", "d"]);
  assert.equal(cache.get("b"), null);
  assert.ok(cache.chars() <= 100);
  // Un libro que solo supera el límite no se cachea.
  assert.equal(cache.set("enorme", ["x".repeat(101)]), false);
  assert.equal(cache.has("enorme"), false);
  // Límites por defecto declarados.
  assert.equal(Audiolibro.TEXT_CACHE_MAX_BOOKS, 3);
  assert.equal(Audiolibro.TEXT_CACHE_MAX_CHARS, 2000000);
});

test("Audiolibro declara la base de cada % y agrupa el guardado", () => {
  assert.match(audiolibroSrc, /% leído \(frases leídas, no páginas\)/);
  assert.match(audiolibroSrc, /vas por la pág\. " \+ \(pos\.page \+ 1\) \+ " de "/);
  assert.doesNotMatch(audiolibroSrc, /vas por la pág\.[^"]*" \(/);
  assert.match(audiolibroSrc, /schedulePositionSave/);
  assert.match(audiolibroSrc, /flushPositionSave/);
  assert.ok(Audiolibro.POSITION_SAVE_INTERVAL_MS >= 5000);
  // Promesas flotantes con catch.
  assert.match(audiolibroSrc, /requestWakeLock\(\)\.then\(renderPlayer\)\.catch/);
  assert.match(audiolibroSrc, /pauseReadingSafely/);
  assert.doesNotMatch(audiolibroSrc, /(?<![\w.])pauseReading\("⏸ Pausado al/);
});
