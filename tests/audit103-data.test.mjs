/* Pruebas de la línea B (integridad de datos) de test.103 — B-02, B-06, B-34, B-42.
   Solo datos ficticios. B-02 se prueba de verdad: dos instancias de db.js
   (dos "pestañas") comparten un IndexedDB falso en memoria y se reproduce
   que la pestaña B, con datos viejos, no pisa lo guardado por la pestaña A. */
process.env.TZ = "Europe/Madrid";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, db] = await Promise.all([read("app.js"), read("db.js")]);

/* ---------- IndexedDB falso en memoria, compartido por las "pestañas" ---------- */
function createFakeIndexedDB() {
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
          if (req.onerror) req.onerror({ target: req });
          tx._maybeComplete();
          return;
        }
        tx._pending--;
        if (req.onsuccess) req.onsuccess({ target: req });
        tx._maybeComplete();
      });
      return req;
    }
    return {
      put(record) { return request(() => { map.set(record.id, record); return record.id; }); },
      get(key) { return request(() => map.get(key)); },
      delete(key) { return request(() => { map.delete(key); return undefined; }); },
      clear() { return request(() => { map.clear(); return undefined; }); },
      getAll() { return request(() => [...map.values()]); },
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
        const db = makeDb(entry);
        request.result = db;
        if (isNew || version > entry.version) {
          entry.version = version;
          if (request.onupgradeneeded) request.onupgradeneeded({ target: request });
        }
        if (request.onsuccess) request.onsuccess({ target: request });
      });
      return request;
    },
  };
}

/* Crypto falso: el sobre ES el valor (sin cifrado real; solo para probar
   la lógica de versiones, nunca para datos reales). */
const cryptoStub = {
  encryptJson: async (_key, value) => ({ __plain: value }),
  decryptJson: async (_key, envelope) => envelope.__plain,
  encryptBytes: async (_key, bytes) => ({ __bytes: [...bytes] }),
  decryptBytes: async (_key, envelope) => new Uint8Array(envelope.__bytes),
};

function loadTab(fakeIndexedDB) {
  const sandbox = { console, indexedDB: fakeIndexedDB, MiDiaCrypto: cryptoStub, crypto: globalThis.crypto };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(db, sandbox, { filename: "db.js" });
  return sandbox.MiDiaStorage;
}

const gastoA = { transactions: [{ id: "a1", title: "Gasto A ficticio", amount: 11.11 }] };
const gastoB = { transactions: [{ id: "b1", title: "Gasto B ficticio", amount: 22.22 }] };

/* ---------- B-02: dos pestañas no se pisan ---------- */
test("B-02 getDataMeta es null en una base nueva y la primera escritura crea la versión 1", async () => {
  const tab = loadTab(createFakeIndexedDB());
  assert.equal(await tab.getDataMeta(), null);
  const version = await tab.saveEncryptedData("clave-ficticia", gastoA);
  assert.equal(version, 1);
  const meta = await tab.getDataMeta();
  assert.equal(meta.version, 1);
  assert.ok(Number.isFinite(Date.parse(meta.updatedAt)), "meta lleva marca de tiempo");
});

test("B-02 repro: la pestaña B con versión vieja no pisa el Gasto A de la pestaña A", async () => {
  const fake = createFakeIndexedDB();
  const tabA = loadTab(fake);
  const tabB = loadTab(fake);
  // A guarda «Gasto A» (11,11 €): versión 1.
  assert.equal(await tabA.saveEncryptedData("clave-ficticia", gastoA, 0), 1);
  // B cargó los datos antes y cree que la versión es 0; intenta guardar «Gasto B».
  await assert.rejects(
    tabB.saveEncryptedData("clave-ficticia", gastoB, 0),
    (error) => error.code === "DATA_VERSION_CONFLICT" && /Otra pestaña ha guardado cambios más recientes/.test(error.message)
  );
  // Al recargar, el Gasto A sigue ahí y el Gasto B no se guardó.
  const stored = await tabA.getEncryptedData("clave-ficticia");
  assert.deepEqual(stored, gastoA);
  // B relee la versión (1) y ya sí puede guardar encima, con los datos al día.
  assert.equal((await tabB.getDataMeta()).version, 1);
  assert.equal(await tabB.saveEncryptedData("clave-ficticia", gastoB, 1), 2);
  assert.deepEqual(await tabA.getEncryptedData("clave-ficticia"), gastoB);
});

test("B-02 dos guardados seguidos de la misma pestaña no chocan entre sí", async () => {
  const tab = loadTab(createFakeIndexedDB());
  assert.equal(await tab.saveEncryptedData("clave-ficticia", gastoA, 0), 1);
  assert.equal(await tab.saveEncryptedData("clave-ficticia", gastoB, 1), 2);
  assert.equal((await tab.getDataMeta()).version, 2);
});

test("B-02 guardar sin versión esperada (migración, borrado) sigue funcionando y avanza la versión", async () => {
  const tab = loadTab(createFakeIndexedDB());
  assert.equal(await tab.saveEncryptedData("clave-ficticia", gastoA), 1);
  assert.equal(await tab.saveEncryptedData("clave-ficticia", gastoB), 2);
});

test("B-02 replaceEncryptedSnapshot avanza la versión y la devuelve", async () => {
  const tab = loadTab(createFakeIndexedDB());
  await tab.saveEncryptedData("clave-ficticia", gastoA, 0);
  const result = await tab.replaceEncryptedSnapshot("clave-ficticia", gastoB, []);
  assert.equal(result.attachmentCount, 0);
  assert.equal(result.version, 2);
  assert.equal((await tab.getDataMeta()).version, 2);
  assert.deepEqual(await tab.getEncryptedData("clave-ficticia"), gastoB);
});

test("B-02 el registro meta no guarda datos personales: solo versión y marca de tiempo", async () => {
  const tab = loadTab(createFakeIndexedDB());
  await tab.saveEncryptedData("clave-ficticia", gastoA, 0);
  const meta = await tab.getDataMeta();
  assert.deepEqual(Object.keys(meta).sort(), ["updatedAt", "version"]);
  assert.ok(!JSON.stringify(meta).includes("Gasto A"), "el meta no debe contener el contenido guardado");
});

/* ---------- B-02: cableado en app.js ---------- */
test("B-02 app.js guarda con la versión conocida y avisa de conflicto sin sobrescribir", () => {
  assert.ok(app.includes("knownDataVersion=0"), "falta el estado knownDataVersion");
  assert.ok(app.includes("MiDiaStorage.saveEncryptedData(key,snapshot,knownDataVersion)"), "save() no pasa la versión esperada");
  assert.ok(app.includes('error.code==="DATA_VERSION_CONFLICT"'), "save() no distingue el conflicto de versión");
  assert.ok(app.includes('toast("Otra pestaña ha guardado cambios más recientes; recarga antes de seguir.")'), "falta el aviso de conflicto al guardar");
  assert.ok(app.includes("if(Number.isSafeInteger(version))knownDataVersion=version"), "save() no actualiza la versión conocida tras guardar");
});

test("B-02 app.js lee la versión al iniciar y recarga al volver a primer plano si avanzó", () => {
  assert.ok(app.includes("await MiDiaStorage.getDataMeta()"), "startApp no lee la versión");
  assert.ok(app.includes("function refreshDataIfAdvanced()"), "falta refreshDataIfAdvanced");
  assert.ok(app.includes("refreshDataIfAdvanced()"), "visibilitychange no llama a refreshDataIfAdvanced");
  assert.ok(app.includes('toast("Otra pestaña ha guardado cambios. La vista se ha actualizado con los últimos datos.")'), "falta el aviso de vista actualizada");
  assert.ok(app.includes("function mergeLoadedData(loaded)"), "falta mergeLoadedData para recargar los datos");
});

test("B-02 la restauración actualiza la versión conocida con la devuelta por replaceEncryptedSnapshot", () => {
  assert.ok(app.includes("if(Number.isSafeInteger(result?.version))knownDataVersion=result.version"), "la restauración no actualiza knownDataVersion");
});

/* ---------- B-06: borrado total de la Bóveda ---------- */
test("B-06 existe deletePrivateVaultStore y borra el store entero antes del deleteDatabase", () => {
  assert.ok(app.includes("function deletePrivateVaultStore()"), "falta deletePrivateVaultStore");
  assert.ok(app.includes('tx.objectStore("privateVault").clear()'), "no se vacía el store privateVault");
  assert.ok(app.includes("await deletePrivateVaultStore()"), "wipeAllData no llama a deletePrivateVaultStore");
  const wipe = app.indexOf("async function wipeAllData()");
  const clearCall = app.indexOf("await deletePrivateVaultStore()", wipe);
  const deleteDb = app.indexOf('indexedDB.deleteDatabase("mi-dia-2-0-local")', wipe);
  assert.ok(wipe >= 0 && clearCall > wipe && deleteDb > clearCall, "el borrado de la bóveda debe ir antes del deleteDatabase");
  assert.ok(app.includes('try{await deletePrivateVaultStore()}catch(error){console.warn("Borrado de la bóveda privada:",error);vaultFailed=true}'), "el fallo del borrado de la bóveda debe marcar vaultFailed");
});

/* ---------- B-34: aviso «Leyendo…» sin error colgado ---------- */
test("B-34 los 4 catch vacíos de render() en los escaneos ahora muestran el error", () => {
  assert.ok(!app.includes("try{render()}catch(e){}"), "queda un try{render()}catch(e){} vacío");
  const hits = app.split('toast("No se pudo actualizar la vista; vuelve a intentarlo")').length - 1;
  assert.equal(hits, 4, "deben ser 4 avisos: inicio y final de ticket y de factura, no " + hits);
});

/* ---------- B-42: cancelar la contraseña durante la restauración avisa ---------- */
test("B-42 cancelar el diálogo de contraseña avisa de que nada se ha modificado", () => {
  const hits = app.split('toast("Restauración cancelada. Tus datos no se han modificado.")').length - 1;
  assert.equal(hits, 2, "deben ser 2 avisos (contraseña de la copia y contraseña maestra), no " + hits);
  assert.ok(app.includes('if(backupPassword===null){toast("Restauración cancelada. Tus datos no se han modificado.");return}'), "falta el aviso al cancelar la contraseña de la copia");
  assert.ok(app.includes('if(currentPassword===null){toast("Restauración cancelada. Tus datos no se han modificado.");return}'), "falta el aviso al cancelar la contraseña maestra");
});

/* ---------- Guarda: no se tocó ninguna versión ---------- */
test("Línea B no cambia números de versión", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.148"'), "APP_BUILD debe ser test.111 tras la subida de versión (línea E)");
});

/* ---------- E (cierre): el aviso de conflicto de B-02 no lo tapa el formulario ---------- */
test("E: el formulario de documento muestra el aviso de conflicto, no el mensaje genérico", () => {
  assert.ok(app.includes("lastSaveErrorCode"), "falta el registro del último error de guardado");
  assert.ok(app.includes('lastSaveErrorCode=error?.code||"SAVE_FAILED"'), "save() debe registrar el código del error");
  assert.ok(app.includes('lastSaveErrorCode==="DATA_VERSION_CONFLICT"?"Otra pestaña ha guardado cambios más recientes; recarga antes de seguir.":"No se pudieron guardar los datos. El cambio no se ha aplicado; revisa el formulario y vuelve a guardar."'), "el formulario debe repetir el aviso de conflicto al fallar por otra pestaña");
});
