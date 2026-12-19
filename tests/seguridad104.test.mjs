/* Pruebas de test.104 — B-07 (cuarentena), B-14 (versiones de copia)
   y punto 6 (instantáneas cifradas automáticas internas).
   Solo datos ficticios. db.js se prueba con un IndexedDB falso en
   memoria y un crypto de pega que puede corromper registros;
   security.js se prueba con el crypto real. */
process.env.TZ = "Europe/Madrid";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [dbSrc, securitySrc, cryptoSrc, backup97Src] = await Promise.all([
  read("db.js"), read("security.js"), read("crypto.js"), read("backup97.js")
]);

const PASSWORD = "contrasena-ficticia-104";
// Los valores que salen del contexto vm tienen otro prototipo:
// se comparan por JSON para no depender del realm.
const eqJson = (actual, expected, msg) => assert.equal(JSON.stringify(actual), JSON.stringify(expected), msg);

/* ---------- IndexedDB falso con inyección de cuota ---------- */
function createFakeIndexedDB(options = {}) {
  const databases = new Map();
  function makeStore(entry, name, tx) {
    const map = entry.stores.get(name);
    function request(op) {
      const req = { result: undefined, error: null, onsuccess: null, onerror: null };
      tx._pending++;
      queueMicrotask(() => {
        try {
          req.result = op();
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
        return request(() => {
          if (options.failPutWhen && options.failPutWhen(name, record)) {
            const error = new Error("QuotaExceededError ficticio");
            error.name = "QuotaExceededError";
            throw error;
          }
          map.set(record.id, structuredClone(record));
          return record.id;
        });
      },
      get(key) { return request(() => { const v = map.get(key); return v === undefined ? undefined : structuredClone(v); }); },
      delete(key) { return request(() => { map.delete(key); return undefined; }); },
      clear() { return request(() => { map.clear(); return undefined; }); },
      getAll() { return request(() => [...map.values()].map(v => structuredClone(v))); },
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

/* Crypto de pega: el sobre ES el valor; {__corrupt:true} simula un
   registro dañado que no autentica. Solo para probar la lógica. */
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
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(dbSrc, sandbox, { filename: "db.js" });
  return sandbox.MiDiaStorage;
}

const KEY = "clave-ficticia";
const datosFicticios = { tasks: [{ id: "t1", title: "Tarea ficticia" }], settings: { name: "Persona Ficticia" } };

async function seedAttachments(storage, fake) {
  await storage.saveEncryptedData(KEY, datosFicticios, 0);
  const bueno = await storage.saveEncryptedAttachment(KEY, "doc-1",
    new File(["contenido bueno ficticio"], "bueno.txt", { type: "text/plain" }), { id: "adj-bueno" });
  const malo = await storage.saveEncryptedAttachment(KEY, "doc-1",
    new File(["contenido que se corrompera"], "malo.txt", { type: "text/plain" }), { id: "adj-malo" });
  const map = fake.storeMap("secureAttachments");
  map.set("adj-malo", { id: "adj-malo", envelope: { __corrupt: true }, metadata: { __corrupt: true } });
  return { bueno, malo };
}

/* ---------- B-07: cuarentena de adjuntos ---------- */
test("B-07 un adjunto corrupto no bloquea listados ni arranque (migración) y queda en cuarentena", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedAttachments(storage, fake);

  const migrados = await storage.migrateEncryptedAttachmentMetadata(KEY); // corre al desbloquear: no debe lanzar
  assert.equal(typeof migrados, "number");

  const lista = await storage.listAllEncryptedAttachments(KEY);
  eqJson(Array.from(lista, x => x.id), ["adj-bueno"]);

  const porDocumento = await storage.listEncryptedAttachments(KEY, "doc-1");
  eqJson(Array.from(porDocumento, x => x.id), ["adj-bueno"]);

  const cuarentena = await storage.getQuarantine();
  assert.equal(cuarentena.length, 1);
  assert.equal(cuarentena[0].kind, "attachment");
  assert.equal(cuarentena[0].id, "adj-malo");
  assert.match(cuarentena[0].reason, /dañado o no corresponde a tu clave/);
  assert.ok(Number.isFinite(Date.parse(cuarentena[0].detectedAt)));
  // El registro dañado NO se ha borrado: sigue en su store.
  assert.ok(fake.storeMap("secureAttachments").has("adj-malo"));
});

test("B-07 la copia de seguridad no aborta por un adjunto en cuarentena: lo excluye y lo declara", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedAttachments(storage, fake);

  const informe = await storage.getAllEncryptedAttachmentsWithReport(KEY);
  eqJson(Array.from(informe.items, x => x.id), ["adj-bueno"]);
  assert.equal(informe.quarantined.length, 1);
  assert.equal(informe.quarantined[0].id, "adj-malo");

  const todos = await storage.getAllEncryptedAttachments(KEY);
  assert.equal(todos.length, 1);
  assert.equal(await todos[0].blob.text(), "contenido bueno ficticio");
});

test("B-07 abrir el adjunto dañado avisa en español con código QUARANTINED_RECORD", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedAttachments(storage, fake);
  await assert.rejects(storage.getEncryptedAttachment(KEY, "adj-malo"), (error) => {
    assert.equal(error.code, "QUARANTINED_RECORD");
    assert.match(error.message, /está dañado y se ha apartado en cuarentena/);
    assert.match(error.message, /El resto de tus datos no se ha visto afectado/);
    return true;
  });
  // El bueno sigue abriéndose.
  const bueno = await storage.getEncryptedAttachment(KEY, "adj-bueno");
  assert.equal(await bueno.blob.text(), "contenido bueno ficticio");
});

test("B-07 eliminar el registro en cuarentena limpia su marca; borrar por documento no borra a ciegas", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedAttachments(storage, fake);
  await storage.listAllEncryptedAttachments(KEY);
  assert.equal((await storage.getQuarantine()).length, 1);

  const borrados = await storage.deleteEncryptedDocumentAttachments(KEY, "doc-1");
  assert.equal(borrados, 1, "solo se borra el adjunto legible del documento");
  assert.ok(fake.storeMap("secureAttachments").has("adj-malo"), "el dañado no se borra a ciegas");
  assert.equal((await storage.getQuarantine()).length, 1);

  await storage.deleteEncryptedAttachment("adj-malo");
  eqJson(await storage.getQuarantine(), []);
});

/* ---------- B-07: cuarentena de la Bóveda ---------- */
test("B-07 una entrada corrupta de la Bóveda no impide abrirla con el resto", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await storage.savePrivateVaultConfig({ keyEnvelope: { ficticio: true } });
  const base = { username: "usuario-ficticio", website: "", secret: "secreto-ficticio", notes: "" };
  await storage.savePrivateVaultEntry(KEY, { id: "entrada-buena", title: "Buena ficticia", ...base });
  await storage.savePrivateVaultEntry(KEY, { id: "entrada-mala", title: "Mala ficticia", ...base });
  fake.storeMap("privateVault").set("entrada-mala", { id: "entrada-mala", envelope: { __corrupt: true } });

  const entradas = await storage.listPrivateVaultEntries(KEY);
  eqJson(Array.from(entradas, x => x.id), ["entrada-buena"]);

  const cuarentena = await storage.getQuarantine();
  assert.equal(cuarentena.length, 1);
  assert.equal(cuarentena[0].kind, "vault-entry");
  assert.equal(cuarentena[0].id, "entrada-mala");

  // La exportación conserva el sobre dañado y lo declara.
  const snapshot = await storage.getPrivateVaultSnapshot();
  assert.equal(snapshot.entries.length, 2);
  eqJson(Array.from(snapshot.quarantined, x => x.id), ["entrada-mala"]);
});

/* ---------- Punto 6: instantáneas automáticas ---------- */
test("Punto 6 la instantánea guarda sobres cifrados, deduplica sin cambios y restaura", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await seedAttachments(storage, fake);

  const primera = await storage.createAutoSnapshot(KEY, "apertura");
  assert.equal(primera.created, true);
  assert.equal(primera.snapshot.attachmentCount, 1, "el adjunto dañado queda fuera");
  assert.equal(primera.snapshot.quarantinedCount, 1, "y se declara en la instantánea");

  const repetida = await storage.createAutoSnapshot(KEY, "guardado");
  assert.equal(repetida.created, false);
  assert.equal(repetida.skipped, true);
  assert.equal((await storage.listAutoSnapshots()).length, 1);

  // Cambian los datos: nueva instantánea y restauración de la primera.
  await storage.saveEncryptedData(KEY, { tasks: [{ id: "t2", title: "Otra ficticia" }] }, 1);
  const segunda = await storage.createAutoSnapshot(KEY, "guardado");
  assert.equal(segunda.created, true);
  assert.equal((await storage.listAutoSnapshots()).length, 2);

  const restaurada = await storage.restoreAutoSnapshot(KEY, primera.snapshot.id);
  assert.equal(restaurada.attachmentCount, 1);
  eqJson(await storage.getEncryptedData(KEY), datosFicticios);
  const adjuntos = await storage.getAllEncryptedAttachments(KEY);
  eqJson(Array.from(adjuntos, x => x.id), ["adj-bueno"]);

  const payload = await storage.getAutoSnapshotPayload(KEY, segunda.snapshot.id);
  assert.equal(payload.formatVersion, 3);
  assert.equal(payload.attachments.length, 1);
  assert.equal(Buffer.from(payload.attachments[0].data, "base64").toString(), "contenido bueno ficticio");
  assert.equal(payload.quarantine.length, 1);
});

test("Punto 6 la rotación conserva las últimas N y respeta el límite de espacio total", async () => {
  const fake = createFakeIndexedDB();
  const storage = loadStorage(fake);
  await storage.saveEncryptedData(KEY, { contador: 0 }, 0);
  for (let i = 1; i <= 7; i++) {
    await storage.saveEncryptedData(KEY, { contador: i }, i);
    const r = await storage.createAutoSnapshot(KEY, "guardado", { maxCount: 3 });
    assert.equal(r.created, true);
  }
  const lista = await storage.listAutoSnapshots();
  assert.equal(lista.length, 3);
  assert.equal(lista[0].dataVersion, 8);
  assert.equal(lista[2].dataVersion, 6);

  // Con un límite de bytes ridículo solo cabe la más reciente.
  await storage.saveEncryptedData(KEY, { contador: 8 }, 8);
  await storage.createAutoSnapshot(KEY, "guardado", { maxCount: 5, maxTotalBytes: 1 });
  assert.equal((await storage.listAutoSnapshots()).length, 1);
});

test("Punto 6 cuota llena: poda las antiguas, reintenta y si no cabe avisa en español sin silencio", async () => {
  let bloquear = false;
  const fake = createFakeIndexedDB({
    failPutWhen: (store, record) => bloquear && store === "secureData" && String(record.id).startsWith("snapshot:"),
  });
  const storage = loadStorage(fake);
  await storage.saveEncryptedData(KEY, { contador: 0 }, 0);
  await storage.createAutoSnapshot(KEY, "apertura");
  await storage.saveEncryptedData(KEY, { contador: 1 }, 1);

  bloquear = true;
  await assert.rejects(storage.createAutoSnapshot(KEY, "guardado"), (error) => {
    assert.equal(error.code, "AUTO_SNAPSHOT_QUOTA");
    assert.match(error.message, /almacenamiento .* está lleno/);
    assert.match(error.message, /Tus datos actuales no se han modificado/);
    return true;
  });
  // Los datos principales siguen intactos tras el fallo de cuota.
  eqJson(await storage.getEncryptedData(KEY), { contador: 1 });
});

test("Punto 6 sin datos guardados la instantánea avisa en vez de fallar en silencio", async () => {
  const storage = loadStorage(createFakeIndexedDB());
  await assert.rejects(storage.createAutoSnapshot(KEY, "apertura"), /Aún no hay datos guardados/);
  await assert.rejects(storage.createAutoSnapshot(KEY, "inventado"), /Motivo de instantánea no válido/);
});

/* ---------- backup97: programador y textos ---------- */
function loadBackup97() {
  const sandbox = { console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(backup97Src, sandbox, { filename: "backup97.js" });
  return sandbox.MiDiaBackup97;
}

test("Punto 6 el programador agrupa ráfagas, respeta el intervalo y no traga errores", async () => {
  const backup97 = loadBackup97();
  let ahora = 0;
  const timers = [];
  const creadas = [];
  const errores = [];
  const scheduler = backup97.createAutoSnapshotScheduler({
    create: async (reason) => {
      if (reason === "manual") throw new Error("Fallo ficticio de instantánea");
      creadas.push(reason);
      return { created: true };
    },
    onError: (error) => errores.push(error.message),
    delayMs: 4000,
    minIntervalMs: 60000,
    now: () => ahora,
    setTimeoutFn: (fn, ms) => { const t = { fn, ms, cancelado: false }; timers.push(t); return t; },
    clearTimeoutFn: (t) => { t.cancelado = true; },
  });
  const disparar = async () => {
    const pendientes = timers.filter(t => !t.cancelado);
    timers.length = 0;
    for (const t of pendientes) t.fn();
    await new Promise(r => setTimeout(r, 0));
  };

  scheduler.notify("apertura");
  await disparar();
  assert.deepEqual(creadas, ["apertura"]);

  // Ráfaga de guardados dentro del intervalo mínimo: una sola, al vencer.
  scheduler.notify("guardado");
  scheduler.notify("guardado");
  scheduler.notify("guardado");
  ahora = 60000;
  await disparar();
  await scheduler.flush();
  assert.deepEqual(creadas, ["apertura", "guardado"]);

  scheduler.notify("manual");
  await disparar();
  assert.deepEqual(errores, ["Fallo ficticio de instantánea"]);
  assert.equal(scheduler.lastError().message, "Fallo ficticio de instantánea");
});

test("B-07/Punto 6 textos de cuarentena y límite honesto para la interfaz", () => {
  const backup97 = loadBackup97();
  assert.equal(backup97.quarantineWarningText([]), "");
  const texto = backup97.quarantineWarningText([
    { kind: "attachment", id: "a" }, { kind: "vault-entry", id: "b" },
  ]);
  assert.match(texto, /1 archivo adjunto dañado y 1 entrada de la Bóveda dañada/);
  assert.match(texto, /no se han borrado/);
  assert.match(backup97.quarantineCardHtml([{ kind: "attachment", id: "a" }]), /data-action="quarantine"/);
  const limite = backup97.autoSnapshotLimitText();
  assert.match(limite, /iOS no permite/);
  assert.match(limite, /ninguna copia automática llega sola a Archivos/);
  assert.match(limite, /se pierden con ella/);
  assert.equal(backup97.snapshotReasonLabel("apertura"), "Al abrir Mi Todo");
});

/* ---------- B-14: versiones de copia con crypto real ---------- */
function loadSecurity() {
  const sandbox = {
    console,
    crypto: globalThis.crypto,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    Uint8Array: globalThis.Uint8Array,
    Blob: globalThis.Blob,
    document: { getElementById: () => null },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    MiDiaStorage: { getSecurityConfig: async () => null },
    MiDiaMigrationStorage: { getAllAttachments: async () => [], clearLegacyAttachments: async () => true },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(cryptoSrc, sandbox, { filename: "crypto.js" });
  vm.runInContext(securitySrc, sandbox, { filename: "security.js" });
  return sandbox;
}

async function mintBackup(sandbox, { outerVersion, innerVersion, aadVersion, payloadExtra = {} }) {
  const crypto = sandbox.MiDiaCrypto;
  const backupKey = await crypto.createDataKey();
  const keyEnvelope = await crypto.wrapDataKey(backupKey, PASSWORD, { iterations: 100000 });
  const payload = {
    app: "Mi Día 2.0",
    formatVersion: innerVersion,
    exportedAt: "2026-01-01T00:00:00.000Z",
    data: { tasks: [{ id: "t1", title: "Tarea ficticia antigua" }] },
    attachments: [],
    ...payloadExtra,
  };
  const encrypted = await crypto.encryptJson(backupKey, payload, "backup-payload", "mi-dia-backup-v" + aadVersion);
  return { app: "Mi Día 2.0 · Copia cifrada", formatVersion: outerVersion, crypto: { keyEnvelope }, payload: encrypted };
}

test("B-14 una copia antigua v2 que autentica se migra al formato 3", async () => {
  const sandbox = loadSecurity();
  const pack = await mintBackup(sandbox, { outerVersion: 2, innerVersion: 2, aadVersion: 2 });
  const inspection = sandbox.MiDiaSecurity.inspectEncryptedBackup(pack);
  assert.equal(inspection.ok, true);
  assert.equal(inspection.migratable, true);
  assert.match(inspection.message, /versión 2/);

  const payload = await sandbox.MiDiaSecurity.decryptEncryptedBackup(pack, PASSWORD);
  assert.equal(payload.formatVersion, 3);
  assert.equal(payload.migratedFrom, 2);
  eqJson(payload.data.tasks, [{ id: "t1", title: "Tarea ficticia antigua" }]);
  eqJson(payload.quarantine, []);
});

test("B-14 una copia v1 sin adjuntos ni fecha se normaliza sin inventar datos", async () => {
  const sandbox = loadSecurity();
  const crypto = sandbox.MiDiaCrypto;
  const backupKey = await crypto.createDataKey();
  const keyEnvelope = await crypto.wrapDataKey(backupKey, PASSWORD, { iterations: 100000 });
  const payload = { app: "Mi Día 2.0", formatVersion: 1, data: { diary: [] } };
  const encrypted = await crypto.encryptJson(backupKey, payload, "backup-payload", "mi-dia-backup-v3");
  const pack = { app: "Mi Día 2.0 · Copia cifrada", formatVersion: 1, crypto: { keyEnvelope }, payload: encrypted };

  const result = await sandbox.MiDiaSecurity.decryptEncryptedBackup(pack, PASSWORD);
  assert.equal(result.migratedFrom, 1);
  eqJson(result.attachments, []);
  assert.ok(Number.isFinite(Date.parse(result.exportedAt)));
});

test("B-14 versión futura o no reconocible: error explicado y datos intactos", async () => {
  const sandbox = loadSecurity();
  const futura = await mintBackup(sandbox, { outerVersion: 4, innerVersion: 4, aadVersion: 4 });
  await assert.rejects(sandbox.MiDiaSecurity.decryptEncryptedBackup(futura, PASSWORD), (error) => {
    assert.equal(error.code, "BACKUP_FORMAT_VERSION");
    assert.equal(error.formatVersion, 4);
    assert.match(error.message, /versión 4 del formato/);
    assert.match(error.message, /Actualiza Mi Todo/);
    assert.match(error.message, /tus datos actuales no se han tocado/);
    return true;
  });

  const rara = { app: "Mi Todo · Copia cifrada", formatVersion: "tres", crypto: { keyEnvelope: {} }, payload: {} };
  const inspection = sandbox.MiDiaSecurity.inspectEncryptedBackup(rara);
  assert.equal(inspection.ok, false);
  assert.match(inspection.message, /No se reconoce la versión/);
  await assert.rejects(sandbox.MiDiaSecurity.decryptEncryptedBackup(rara, PASSWORD), /no se han tocado/);

  const ajena = { app: "Otra app", formatVersion: 3 };
  assert.match(sandbox.MiDiaSecurity.inspectEncryptedBackup(ajena).message, /no es una copia cifrada de Mi Todo/);
});

test("B-14 copia antigua con contraseña incorrecta no migra ni restaura nada", async () => {
  const sandbox = loadSecurity();
  const pack = await mintBackup(sandbox, { outerVersion: 2, innerVersion: 2, aadVersion: 2 });
  await assert.rejects(
    sandbox.MiDiaSecurity.decryptEncryptedBackup(pack, "otra-contrasena-ficticia"),
    /Contraseña incorrecta o clave de la copia dañada\. No se ha restaurado nada/
  );
});

/* ---------- Integración: sesión real, cuarentena declarada y recuperación ---------- */
function createDom() {
  const byId = new Map();
  let renders = 0;
  const gate = {
    hidden: true,
    _html: "",
    replaceChildren() {
      for (const key of [...byId.keys()]) if (key !== "securityGate") byId.delete(key);
    },
  };
  Object.defineProperty(gate, "innerHTML", {
    get() { return this._html; },
    set(html) {
      this._html = String(html);
      renders++;
      byId.set("securityForm", { listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; } });
      byId.set("masterPassword", { value: "", focus() {} });
      byId.set("securitySubmit", { disabled: false, textContent: "" });
      byId.set("confirmPassword", { value: "" });
      if (this._html.includes('id="securityRecover"')) {
        byId.set("securityRecover", { disabled: false, textContent: "", listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; } });
      } else {
        byId.delete("securityRecover");
      }
    },
    configurable: true,
  });
  byId.set("securityGate", gate);
  const errorText = () => {
    const match = gate._html.match(/class="security-error"[^>]*>([^<]*)</);
    return match ? match[1] : null;
  };
  return { byId, gate, errorText, get renders() { return renders; } };
}

async function waitFor(condition, label, timeoutMs = 20000) {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error("Tiempo agotado esperando: " + label);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

function loadFullApp(fake) {
  const dom = createDom();
  const sandbox = {
    console,
    indexedDB: fake,
    crypto: globalThis.crypto,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    Uint8Array: globalThis.Uint8Array,
    Blob: globalThis.Blob,
    File: globalThis.File,
    navigator: {},
    document: { getElementById: (id) => dom.byId.get(id) ?? null },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(cryptoSrc, sandbox, { filename: "crypto.js" });
  vm.runInContext(dbSrc, sandbox, { filename: "db.js" });
  vm.runInContext(securitySrc, sandbox, { filename: "security.js" });
  return { sandbox, dom, storage: sandbox.MiDiaStorage, security: sandbox.MiDiaSecurity };
}

async function submitGate(dom, password, confirmation) {
  await waitFor(() => dom.byId.get("securityForm")?.listeners.submit, "formulario de seguridad");
  dom.byId.get("masterPassword").value = password;
  if (confirmation !== undefined) dom.byId.get("confirmPassword").value = confirmation;
  dom.byId.get("securityForm").listeners.submit({ preventDefault() {} });
}

test("Integración: alta, adjunto corrupto declarado en la copia e instantánea exportable", async () => {
  const fake = createFakeIndexedDB();
  const { dom, storage, security } = loadFullApp(fake);

  const sessionPromise = security.initialize();
  await submitGate(dom, PASSWORD, PASSWORD);
  const session = await sessionPromise;
  const dataKey = session.dataKey;

  await storage.saveEncryptedData(dataKey, datosFicticios, 1);
  await storage.saveEncryptedAttachment(dataKey, "doc-1",
    new File(["adjunto bueno ficticio"], "bueno.txt", { type: "text/plain" }), { id: "adj-bueno" });
  await storage.saveEncryptedAttachment(dataKey, "doc-1",
    new File(["adjunto que se corrompera"], "malo.txt", { type: "text/plain" }), { id: "adj-malo" });
  const row = fake.storeMap("secureAttachments").get("adj-malo");
  row.envelope = { ...row.envelope, ciphertext: row.envelope.ciphertext.slice(0, -4) + "AAAA" };
  fake.storeMap("secureAttachments").set("adj-malo", row);

  const informe = await storage.getAllEncryptedAttachmentsWithReport(dataKey);
  eqJson(Array.from(informe.items, x => x.id), ["adj-bueno"]);
  assert.equal(informe.quarantined.length, 1);

  const pack = await security.exportEncryptedBackup(PASSWORD, datosFicticios, informe.items, { quarantine: informe.quarantined });
  const payload = await security.decryptEncryptedBackup(pack, PASSWORD);
  assert.equal(payload.attachments.length, 1);
  assert.equal(payload.quarantine.length, 1);
  assert.equal(payload.quarantine[0].id, "adj-malo");
  assert.equal(payload.migratedFrom, null);

  const snap = await storage.createAutoSnapshot(dataKey, "apertura");
  assert.equal(snap.created, true);
  const snapPayload = await storage.getAutoSnapshotPayload(dataKey, snap.snapshot.id);
  const snapPack = await security.exportAutoSnapshotBackup(PASSWORD, snapPayload);
  const snapDecrypted = await security.decryptEncryptedBackup(snapPack, PASSWORD);
  eqJson(snapDecrypted.data, datosFicticios);
  assert.equal(snapDecrypted.attachments.length, 1);
  assert.equal(snapDecrypted.quarantine.length, 1);
});

test("B-07 registro principal dañado: la puerta ofrece restaurar la instantánea y recupera", async () => {
  const fake = createFakeIndexedDB();
  const first = loadFullApp(fake);
  const sessionPromise = first.security.initialize();
  await submitGate(first.dom, PASSWORD, PASSWORD);
  const session = await sessionPromise;
  await first.storage.saveEncryptedData(session.dataKey, datosFicticios, 1);
  const snap = await first.storage.createAutoSnapshot(session.dataKey, "apertura");
  assert.equal(snap.created, true);
  first.security.lock();

  // Corromper el registro principal sin tocar la instantánea.
  const root = fake.storeMap("secureData").get("root");
  root.envelope = { ...root.envelope, ciphertext: root.envelope.ciphertext.slice(0, -4) + "AAAA" };
  fake.storeMap("secureData").set("root", root);

  const second = loadFullApp(fake);
  const recoveredPromise = second.security.initialize();
  await submitGate(second.dom, PASSWORD);
  await waitFor(() => second.dom.byId.get("securityRecover")?.listeners.click, "botón de recuperación");
  assert.match(second.dom.errorText(), /datos principales están dañados/);
  assert.match(second.dom.errorText(), /instantánea/);

  second.dom.byId.get("masterPassword").value = PASSWORD;
  second.dom.byId.get("securityRecover").listeners.click();
  const recovered = await recoveredPromise;
  eqJson(recovered.data, datosFicticios);
  assert.equal(recovered.recoveredFromSnapshot.snapshotId, snap.snapshot.id);
});

/* ---------- Guardas estáticas ---------- */
test("Guardas: sin confirm/prompt nativos y API nueva exportada", () => {
  for (const [name, src] of [["db.js", dbSrc], ["security.js", securitySrc], ["backup97.js", backup97Src]]) {
    assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(/, name + " no debe usar confirm()");
    assert.doesNotMatch(src, /(?<![\w.])prompt\s*\(/, name + " no debe usar prompt()");
  }
  assert.match(dbSrc, /getQuarantine,/);
  assert.match(dbSrc, /createAutoSnapshot, listAutoSnapshots, deleteAutoSnapshot, getAutoSnapshotPayload, getAutoSnapshotAttachmentMetadata, restoreAutoSnapshot, clearSnapshotAndIndexRecordsForWipe/);
  assert.match(securitySrc, /inspectEncryptedBackup, exportAutoSnapshotBackup/);
  assert.match(backup97Src, /createAutoSnapshotScheduler: createAutoSnapshotScheduler/);
  assert.match(dbSrc, /const DB_VERSION = 3;/, "la cuarentena y las instantáneas no suben la versión de la base de datos");
});
