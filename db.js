"use strict";
(() => {
  const DB_NAME = "mi-dia-2-0-local";
  const DB_VERSION = 3;
  const STORE = "attachments";
  const SECURE_DATA = "secureData";
  const SECURE_ATTACHMENTS = "secureAttachments";
  const SECURITY = "security";
  const PRIVATE_VAULT = "privateVault";
  let opening = null;
  const metadataQueues = new Map();

  function storageError(error, fallback = "No se pudo completar la operación de almacenamiento.") {
    if (error?.name === "QuotaExceededError" || /quota|storage full|disk full/i.test(error?.message || "")) {
      // B-21 (test.105): código propio para que la interfaz distinga
      // «disco lleno» de otros fallos y no parezca que se guardó.
      const full = new Error("El almacenamiento del dispositivo o del navegador está lleno. Libera espacio o elimina archivos que ya no necesites y vuelve a intentarlo. No cierres la aplicación mientras se recupera.");
      full.code = "STORAGE_FULL";
      return full;
    }
    return error instanceof Error ? error : new Error(fallback);
  }

  async function getStorageStatus() {
    const storage = navigator.storage;
    if (!storage || typeof storage.estimate !== "function") return { supported: false, persisted: null, quota: null, usage: null, available: null };
    let estimate = null, persisted = null;
    try { estimate = await storage.estimate(); } catch {}
    try { if (typeof storage.persisted === "function") persisted = await storage.persisted(); } catch {}
    const quota = Number(estimate?.quota), usage = Number(estimate?.usage);
    const valid = Number.isFinite(quota) && quota > 0 && Number.isFinite(usage) && usage >= 0;
    return { supported: true, persisted, quota: valid ? quota : null, usage: valid ? usage : null, available: valid ? Math.max(0, quota - usage) : null };
  }

  async function requestStoragePersistence() {
    if (!navigator.storage || typeof navigator.storage.persist !== "function") return false;
    try { return await navigator.storage.persist(); } catch { return false; }
  }

  function openDatabase() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("Este navegador no admite IndexedDB."));
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("documentId", "documentId", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(SECURE_DATA)) db.createObjectStore(SECURE_DATA, { keyPath: "id" });
        if (!db.objectStoreNames.contains(SECURE_ATTACHMENTS)) {
          const store = db.createObjectStore(SECURE_ATTACHMENTS, { keyPath: "id" });
          store.createIndex("documentId", "documentId", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(SECURITY)) db.createObjectStore(SECURITY, { keyPath: "id" });
        if (!db.objectStoreNames.contains(PRIVATE_VAULT)) db.createObjectStore(PRIVATE_VAULT, { keyPath: "id" });
      };
      let wasBlocked = false;
      request.onsuccess = () => {
        const db = request.result;
        if (wasBlocked) { db.close(); return; }
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
      request.onerror = () => { opening = null; reject(request.error || new Error("No se pudo abrir el almacenamiento local.")); };
      request.onblocked = () => { wasBlocked = true; opening = null; reject(new Error("Cierra otras pestañas de Mi Todo y vuelve a intentarlo. El navegador ha bloqueado la actualización del almacenamiento.")); };
    });
    return opening;
  }

  function write(storeName, action) {
    return openDatabase().then(db => new Promise((resolve, reject) => {
      let tx, request, settled = false;
      const fail = error => {
        if (settled) return;
        settled = true;
        reject(storageError(error));
      };
      try {
        tx = db.transaction(storeName, "readwrite");
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          resolve(request && request.result);
        };
        tx.onerror = () => fail(tx.error);
        tx.onabort = () => fail(tx.error || new Error("La operación fue cancelada."));
        request = action(tx.objectStore(storeName));
      } catch (error) {
        try { tx?.abort(); } catch {}
        fail(error);
      }
    }));
  }

  function read(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("No se pudo leer el almacenamiento local."));
    });
  }

  function makeId() {
    if (!window.crypto?.randomUUID) throw new Error("Este navegador no permite generar identificadores seguros.");
    return crypto.randomUUID();
  }

  async function readAll(storeName) {
    const db = await openDatabase(), tx = db.transaction(storeName, "readonly");
    return read(tx.objectStore(storeName).getAll());
  }

  /* Escritura en varios stores en una sola transacción (adjunto +
     índice ligero, instantánea + su resumen…): o entra todo o no
     entra nada, igual que write() pero con más de un store. */
  function writeStores(storeNames, action) {
    return openDatabase().then(db => new Promise((resolve, reject) => {
      let tx, request, settled = false;
      const fail = error => {
        if (settled) return;
        settled = true;
        try { tx?.abort(); } catch {}
        reject(storageError(error));
      };
      try {
        tx = db.transaction(storeNames, "readwrite");
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          resolve(request && request.result);
        };
        tx.onerror = () => fail(tx.error);
        tx.onabort = () => fail(tx.error || new Error("La operación fue cancelada."));
        request = action(tx);
      } catch (error) {
        fail(error);
      }
    }));
  }

  async function readRecord(storeName, id) {
    const db = await openDatabase(), tx = db.transaction(storeName, "readonly");
    return read(tx.objectStore(storeName).get(id));
  }

  /* Solo las claves de un store, sin cargar los valores: con 72 PDF
     cifrados esto es ligero, mientras que getAll() traería a memoria
     todos los sobres base64 (~96 MB) solo para saber qué existe.
     Los IndexedDB falsos de las pruebas antiguas no tienen
     getAllKeys; ahí se cae a getAll() (datos ficticios pequeños). */
  async function readKeys(storeName) {
    const db = await openDatabase(), tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    if (typeof store.getAllKeys === "function") {
      const keys = await read(store.getAllKeys());
      return (Array.isArray(keys) ? keys : []).filter(key => typeof key === "string");
    }
    const rows = await read(store.getAll());
    return rows.map(row => row && row.id).filter(id => typeof id === "string");
  }

  /* Registros cuyo id empieza por un prefijo (índice ligero de
     adjuntos, resúmenes de instantáneas), leídos con cursor por
     rango de claves para no cargar el resto del store (registro
     principal, instantáneas…). Sin cursor/IDBKeyRange (pruebas
     antiguas) se cae a getAll() + filtro. */
  async function readRecordsByPrefix(storeName, prefix) {
    const db = await openDatabase(), tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    if (typeof store.openCursor === "function" && typeof IDBKeyRange !== "undefined") {
      return new Promise((resolve, reject) => {
        const rows = [];
        let request;
        try {
          request = store.openCursor(IDBKeyRange.bound(prefix, prefix + "\uffff"));
        } catch (error) { reject(error); return; }
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) { resolve(rows); return; }
          rows.push(cursor.value);
          cursor.continue();
        };
        request.onerror = () => reject(request.error || new Error("No se pudo leer el almacenamiento local."));
      });
    }
    const rows = await read(store.getAll());
    return rows.filter(row => row && typeof row.id === "string" && row.id.startsWith(prefix));
  }

  function envelopeBytes(envelope) {
    return typeof envelope?.ciphertext === "string" ? envelope.ciphertext.length : 0;
  }

  /* Huella del sobre cifrado (SHA-256 del ciphertext en base64) para
     detectar sin leer el adjunto si su contenido cambió desde una
     instantánea. No revela contenido: solo igualdad entre sobres.
     Sin crypto.subtle se usa una huella débil tamaño+muestra, que
     basta para detectar cambios accidentales, no ataques. */
  async function envelopeDigest(envelope) {
    const ciphertext = typeof envelope?.ciphertext === "string" ? envelope.ciphertext : "";
    if (!ciphertext) return "";
    try {
      const subtle = (window.crypto || globalThis.crypto)?.subtle;
      if (subtle && typeof subtle.digest === "function") {
        const hash = await subtle.digest("SHA-256", new TextEncoder().encode(ciphertext));
        return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, "0")).join("");
      }
    } catch {}
    let hash = 2166136261;
    const sample = ciphertext.slice(0, 4096) + ciphertext.slice(-4096);
    for (let i = 0; i < sample.length; i++) { hash ^= sample.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return "fnv:" + ciphertext.length + ":" + (hash >>> 0).toString(16);
  }

  /* ---------- Cuarentena (B-07, test.104) ----------
     Un solo registro cifrado dañado (un adjunto o una entrada de la
     Bóveda) ya no bloquea el arranque, los listados ni la copia de
     seguridad: al cargar, el registro que no se puede descifrar o
     validar se aparta en cuarentena y el resto sigue funcionando.
     El registro dañado NO se borra ni se sobrescribe: queda en su
     store, marcado en el registro "quarantine" de secureData, para
     que la interfaz avise en español y la persona decida si lo
     elimina. El registro de cuarentena solo guarda el tipo, el
     identificador, el motivo y las fechas de detección: ningún dato
     personal (de un registro dañado ni siquiera se podría leer).
     Si un registro en cuarentena vuelve a descifrarse bien, sale de
     la cuarentena automáticamente. */
  const QUARANTINE_ID = "quarantine";
  const QUARANTINE_MAX = 200;

  function quarantineReason(error) {
    const message = String(error?.message || "");
    if (/autenticar o descifrar/i.test(message)) return "El contenido cifrado está dañado o no corresponde a tu clave.";
    if (/formato cifrado no compatible/i.test(message)) return "El formato cifrado del registro no es compatible con esta versión.";
    if (/JSON válido/i.test(message)) return "El contenido descifrado no tiene un formato válido.";
    if (/Base64/i.test(message)) return "El contenido cifrado está incompleto o truncado.";
    if (/documento asociado/i.test(message)) return "El archivo no tiene documento asociado.";
    if (/entrada de la bóveda está dañada/i.test(message)) return "La entrada descifrada no tiene un formato válido.";
    return "El registro no se ha podido descifrar ni validar.";
  }

  function quarantinedError(kind, error) {
    const what = kind === "vault-entry" ? "Esta entrada de la bóveda" : "Este archivo adjunto";
    const failure = new Error(what + " está dañado y se ha apartado en cuarentena. El resto de tus datos no se ha visto afectado. Motivo: " + quarantineReason(error));
    failure.code = "QUARANTINED_RECORD";
    return failure;
  }

  async function readQuarantineEntries() {
    const db = await openDatabase(), tx = db.transaction(SECURE_DATA, "readonly");
    const record = await read(tx.objectStore(SECURE_DATA).get(QUARANTINE_ID));
    if (!record || !Array.isArray(record.entries)) return [];
    return record.entries.filter(entry => entry && (entry.kind === "attachment" || entry.kind === "vault-entry") &&
      typeof entry.id === "string" && entry.id);
  }

  async function writeQuarantineEntries(entries) {
    const clean = entries.slice(0, QUARANTINE_MAX).map(entry => ({
      kind: entry.kind,
      id: String(entry.id).slice(0, 256),
      reason: String(entry.reason || "El registro no se ha podido descifrar ni validar.").slice(0, 300),
      detectedAt: String(entry.detectedAt || new Date().toISOString()).slice(0, 64),
      lastSeenAt: String(entry.lastSeenAt || entry.detectedAt || new Date().toISOString()).slice(0, 64)
    }));
    await write(SECURE_DATA, store => store.put({ id: QUARANTINE_ID, entries: clean }));
    return clean;
  }

  // Registra (o actualiza) fallos de descifrado. Nunca lanza hacia
  // quien carga datos: si ni siquiera se puede anotar la cuarentena,
  // se devuelve la lista en memoria para que la interfaz avise igual.
  async function recordQuarantine(failures) {
    if (!failures.length) return readQuarantineEntries().catch(() => []);
    const now = new Date().toISOString();
    let entries = [];
    try { entries = await readQuarantineEntries(); } catch { entries = []; }
    for (const failure of failures) {
      const existing = entries.find(entry => entry.kind === failure.kind && entry.id === failure.id);
      if (existing) {
        existing.reason = failure.reason;
        existing.lastSeenAt = now;
      } else {
        entries.push({ kind: failure.kind, id: failure.id, reason: failure.reason, detectedAt: now, lastSeenAt: now });
      }
    }
    try { return await writeQuarantineEntries(entries); }
    catch (error) {
      console.error("No se pudo guardar el registro de cuarentena:", error);
      return entries;
    }
  }

  async function clearQuarantine(kind, ids) {
    if (!ids.length) return;
    try {
      const entries = await readQuarantineEntries();
      const kept = entries.filter(entry => !(entry.kind === kind && ids.includes(entry.id)));
      if (kept.length !== entries.length) await writeQuarantineEntries(kept);
    } catch (error) {
      console.error("No se pudo actualizar el registro de cuarentena:", error);
    }
  }

  // Lista consultable para la interfaz: solo entradas cuyo registro
  // sigue existiendo (si se eliminó por otra vía, la marca caduca).
  async function getQuarantine() {
    const entries = await readQuarantineEntries();
    if (!entries.length) return [];
    /* Solo claves: comprobar qué registros siguen existiendo no debe
       cargar todos los adjuntos cifrados en memoria. */
    const [attachmentKeys, vaultKeys] = await Promise.all([
      readKeys(SECURE_ATTACHMENTS).catch(() => []),
      readKeys(PRIVATE_VAULT).catch(() => [])
    ]);
    const attachmentIds = new Set(attachmentKeys);
    const vaultIds = new Set(vaultKeys);
    const alive = entries.filter(entry => entry.kind === "attachment" ? attachmentIds.has(entry.id) : vaultIds.has(entry.id));
    if (alive.length !== entries.length) {
      try { await writeQuarantineEntries(alive); } catch {}
    }
    return alive.sort((a, b) => String(a.detectedAt).localeCompare(String(b.detectedAt)));
  }

  // Lectura y limpieza de datos antiguos: interfaz exclusiva de migración.
  // No se exponen métodos para crear o modificar datos sin cifrar.
  async function getAllAttachments() {
    const db = await openDatabase(), tx = db.transaction(STORE, "readonly");
    return read(tx.objectStore(STORE).getAll());
  }

  async function clearLegacyAttachments() {
    await write(STORE, store => store.clear());
    return true;
  }

  // Nuevo almacenamiento cifrado. Requiere una CryptoKey AES-GCM activa
  // proporcionada por crypto.js; nunca recibe ni persiste la contraseña.
  // B-02 (test.103): cada guardado del registro "root" lleva un contador
  // de versión en un registro "meta" SIN CIFRAR del mismo store. Solo
  // guarda el contador y la marca de tiempo: no es dato personal.
  // saveEncryptedData rechaza escribir si la versión almacenada avanzó
  // desde la versión que conoce esta pestaña (otra pestaña guardó antes),
  // para no pisar sus cambios en silencio.
  async function getDataMeta() {
    const db = await openDatabase(), tx = db.transaction(SECURE_DATA, "readonly");
    const record = await read(tx.objectStore(SECURE_DATA).get("meta"));
    if (!record || !Number.isSafeInteger(record.version) || record.version < 0) return null;
    return { version: record.version, updatedAt: record.updatedAt || null };
  }

  async function saveEncryptedData(dataKey, value, expectedVersion) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const envelope = await MiDiaCrypto.encryptJson(dataKey, value, "main-data", "root");
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      let settled = false, nextVersion = 0, tx = null;
      const fail = error => {
        if (settled) return;
        settled = true;
        try { tx?.abort(); } catch {}
        reject(storageError(error));
      };
      try { tx = db.transaction(SECURE_DATA, "readwrite"); } catch (error) { fail(error); return; }
      tx.oncomplete = () => { if (!settled) { settled = true; resolve(nextVersion); } };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error("El guardado fue cancelado."));
      const getReq = tx.objectStore(SECURE_DATA).get("meta");
      getReq.onsuccess = () => {
        const current = getReq.result;
        const currentVersion = Number.isSafeInteger(current?.version) && current.version >= 0 ? current.version : 0;
        if (Number.isSafeInteger(expectedVersion) && expectedVersion !== currentVersion) {
          const error = new Error("Otra pestaña ha guardado cambios más recientes; recarga antes de seguir.");
          error.code = "DATA_VERSION_CONFLICT";
          fail(error);
          return;
        }
        nextVersion = currentVersion + 1;
        const now = new Date().toISOString();
        tx.objectStore(SECURE_DATA).put({ id: "root", envelope, updatedAt: now });
        tx.objectStore(SECURE_DATA).put({ id: "meta", version: nextVersion, updatedAt: now });
      };
      getReq.onerror = () => fail(getReq.error || new Error("No se pudo leer la versión de los datos."));
    });
  }

  async function getEncryptedData(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const db = await openDatabase(), tx = db.transaction(SECURE_DATA, "readonly");
    const record = await read(tx.objectStore(SECURE_DATA).get("root"));
    return record ? MiDiaCrypto.decryptJson(dataKey, record.envelope, "main-data", "root") : null;
  }

  async function saveSecurityConfig(config) {
    if (!config || typeof config !== "object" || !config.keyEnvelope) throw new Error("Configuración de seguridad no válida.");
    await write(SECURITY, store => store.put({ id: "auth", version: 1, keyEnvelope: config.keyEnvelope, createdAt: config.createdAt || new Date().toISOString() }));
    return true;
  }

  async function getSecurityConfig() {
    const db = await openDatabase(), tx = db.transaction(SECURITY, "readonly");
    return read(tx.objectStore(SECURITY).get("auth"));
  }

  // Bloqueos por intentos fallidos (B-03, test.103): el contador, el
  // instante de fin de bloqueo y el nivel de reincidencia se guardan en el
  // store security (registro "lockout-master", "lockout-vault" o "lockout-backup", B-40) para que
  // recargar la página no los anule. No contienen contraseñas, claves ni
  // datos personales: solo contadores y marcas de tiempo.
  async function getSecurityLockout(scope) {
    if (scope !== "master" && scope !== "vault" && scope !== "backup") throw new Error("Ámbito de bloqueo no válido.");
    const db = await openDatabase(), tx = db.transaction(SECURITY, "readonly");
    const record = await read(tx.objectStore(SECURITY).get("lockout-" + scope));
    if (!record) return null;
    return {
      attempts: Number.isSafeInteger(record.attempts) && record.attempts >= 0 ? Math.min(record.attempts, 5) : 0,
      blockedUntil: Number.isFinite(record.blockedUntil) && record.blockedUntil > 0 ? record.blockedUntil : 0,
      level: Number.isSafeInteger(record.level) && record.level >= 0 ? record.level : 0
    };
  }

  async function saveSecurityLockout(scope, state) {
    if (scope !== "master" && scope !== "vault" && scope !== "backup") throw new Error("Ámbito de bloqueo no válido.");
    if (!state || typeof state !== "object") throw new Error("Estado de bloqueo no válido.");
    const attempts = Number.isSafeInteger(state.attempts) && state.attempts >= 0 ? Math.min(state.attempts, 5) : 0;
    const blockedUntil = Number.isFinite(state.blockedUntil) && state.blockedUntil > 0 ? state.blockedUntil : 0;
    const level = Number.isSafeInteger(state.level) && state.level >= 0 ? state.level : 0;
    await write(SECURITY, store => store.put({ id: "lockout-" + scope, attempts, blockedUntil, level }));
    return true;
  }

  /* ---------- Índice ligero de metadatos de adjuntos (test.106) ----------
     Antes, cada render leía TODOS los adjuntos completos (sobre
     base64 incluido) solo para descifrar sus metadatos: con los 72
     temas de Audiolibro a 1 MB serían ~96 MB leídos por navegación.
     Ahora los metadatos cifrados viven también en un registro ligero
     por adjunto dentro de secureData ("attachment-meta-index:<id>":
     sobre de metadatos cifrado tal cual, tamaño y huella del sobre
     de contenido, sin ningún dato en claro nuevo salvo tamaño/huella,
     como ya hacía la huella de instantáneas). Los listados leen solo
     esos registros pequeños; el PDF solo se lee al abrirlo,
     escucharlo o copiarlo.
     El índice se rellena de forma perezosa: saveEncryptedAttachment
     NO lo escribe (borra la entrada anterior si el id se reutiliza) y
     ensureAttachmentMetaIndex indexa los adjuntos que falten leyéndolos
     de uno en uno (pico de memoria: un archivo) la primera vez que se
     listan, se migra al desbloquear o se crea una instantánea. Así,
     un adjunto dañado antes de indexarse se detecta y va a
     cuarentena igual que antes (B-07), y los datos de test.105 se
     indexan una sola vez sin subir la versión de la base de datos.
     Una vez indexado, el índice manda para los metadatos; si el
     contenido se daña después, se detecta al abrirlo/exportarlo, se
     aparta en cuarentena y su entrada se marca "damaged" para que
     los listados lo excluyan declarándolo. */
  const ATTACHMENT_INDEX_PREFIX = "attachment-meta-index:";
  let attachmentIndexEnsuring = null;

  /* Progreso de la primera indexación heredada (auditoría 4, E-9):
     ensureAttachmentMetaIndex / migrateEncryptedAttachmentMetadata
     aceptan un callback de progreso (hechos, total) o un objeto
     {onProgress, yieldEvery}. Se llama al empezar (0,total), cada
     yieldEvery archivos y al terminar (total,total); entre tandas
     se cede el hilo (setTimeout 0) para que la cortina de arranque
     pueda pintar el progreso en vez de quedarse congelada. Un
     callback que lance no bloquea la indexación: se registra. */
  function indexProgressOptions(options) {
    if (typeof options === "function") return { onProgress: options, yieldEvery: 5 };
    const opts = options && typeof options === "object" ? options : {};
    return {
      onProgress: typeof opts.onProgress === "function" ? opts.onProgress : null,
      yieldEvery: Number.isSafeInteger(opts.yieldEvery) && opts.yieldEvery > 0
        ? opts.yieldEvery : 5
    };
  }
  function reportIndexProgress(callbacks, done, total) {
    for (const callback of callbacks) {
      try { callback(done, total); }
      catch (error) { console.error("Progreso de indexación de adjuntos:", error); }
    }
  }
  function yieldToUi() {
    return new Promise(resolve => {
      if (typeof setTimeout === "function") setTimeout(resolve, 0);
      else resolve();
    });
  }

  function attachmentIndexId(attachmentId) {
    return ATTACHMENT_INDEX_PREFIX + attachmentId;
  }

  async function makeAttachmentIndexRecord(attachmentId, metadata, envelope, extra = {}) {
    return {
      id: attachmentIndexId(attachmentId),
      attachmentId,
      metadata,
      envelopeBytes: envelopeBytes(envelope),
      envelopeDigest: await envelopeDigest(envelope),
      updatedAt: new Date().toISOString(),
      ...extra
    };
  }

  async function readAttachmentIndexRecords() {
    const rows = await readRecordsByPrefix(SECURE_DATA, ATTACHMENT_INDEX_PREFIX);
    return rows.filter(row => row && typeof row.attachmentId === "string" && row.attachmentId &&
      row.id === attachmentIndexId(row.attachmentId) && row.metadata &&
      Number.isSafeInteger(row.envelopeBytes) && row.envelopeBytes >= 0);
  }

  async function performEnsureAttachmentMetaIndex(dataKey, progress) {
    const [attachmentIds, indexRecords] = await Promise.all([
      readKeys(SECURE_ATTACHMENTS),
      readAttachmentIndexRecords()
    ]);
    const attachmentIdSet = new Set(attachmentIds);
    const indexById = new Map(indexRecords.map(record => [record.attachmentId, record]));
    const missing = attachmentIds.filter(id => !indexById.has(id));
    const orphans = indexRecords.filter(record => !attachmentIdSet.has(record.attachmentId));
    if (!missing.length && !orphans.length) {
      return { migrated: 0, indexed: 0, orphansRemoved: 0, indexRecords, indexById };
    }
    const indexWrites = [], attachmentWrites = [], failures = [], healed = [];
    let migrated = 0;
    const callbacks = progress?.callbacks || new Set();
    const yieldEvery = progress?.yieldEvery || 5;
    let done = 0;
    if (progress) progress.last = { done: 0, total: missing.length };
    reportIndexProgress(callbacks, 0, missing.length);
    // De uno en uno: indexar la biblioteca entera tras actualizar no
    // debe cargar los 72 sobres a la vez, solo el que se indexa.
    for (const id of missing) {
      const record = await readRecord(SECURE_ATTACHMENTS, id);
      if (!record) {
        done++;
        if (progress) progress.last = { done, total: missing.length };
        if (done % yieldEvery === 0 || done === missing.length) {
          reportIndexProgress(callbacks, done, missing.length);
          if (done < missing.length) await yieldToUi();
        }
        continue;
      }
      try {
        const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", id);
        const documentId = meta.documentId || record.documentId;
        const createdAt = meta.createdAt || record.createdAt || new Date().toISOString();
        if (!documentId) throw new Error("Un archivo cifrado no tiene documento asociado; no se ha modificado.");
        healed.push(id);
        let metadata = record.metadata;
        if (record.documentId || record.createdAt || !meta.documentId || !meta.createdAt) {
          // Migración de metadatos antiguos (documento/fecha fuera del
          // sobre): se re-cifra dentro y se limpia el registro.
          metadata = await MiDiaCrypto.encryptJson(dataKey, { ...meta, documentId, createdAt }, "attachment-meta", id);
          attachmentWrites.push({ id, envelope: record.envelope, metadata });
          migrated++;
        }
        const indexRecord = await makeAttachmentIndexRecord(id, metadata, record.envelope);
        indexWrites.push(indexRecord);
        indexById.set(id, indexRecord);
      } catch (error) {
        failures.push({ kind: "attachment", id, reason: quarantineReason(error) });
        // Se indexa igualmente con su sobre de metadatos tal cual:
        // el listado lo intentará descifrar, fallará y lo declarará
        // en cuarentena sin tener que leer el adjunto entero.
        const indexRecord = await makeAttachmentIndexRecord(id, record.metadata, record.envelope);
        indexWrites.push(indexRecord);
        indexById.set(id, indexRecord);
      }
      done++;
      if (progress) progress.last = { done, total: missing.length };
      if (done % yieldEvery === 0 || done === missing.length) {
        reportIndexProgress(callbacks, done, missing.length);
        if (done < missing.length) await yieldToUi();
      }
    }
    await writeStores([SECURE_DATA, SECURE_ATTACHMENTS], tx => {
      const dataStore = tx.objectStore(SECURE_DATA);
      for (const record of indexWrites) dataStore.put(record);
      for (const record of orphans) {
        dataStore.delete(record.id);
        indexById.delete(record.attachmentId);
      }
      const attachmentStore = tx.objectStore(SECURE_ATTACHMENTS);
      for (const record of attachmentWrites) attachmentStore.put(record);
      return indexWrites.length;
    });
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    return {
      migrated,
      indexed: indexWrites.length,
      orphansRemoved: orphans.length,
      indexRecords: [...indexById.values()],
      indexById
    };
  }

  function ensureAttachmentMetaIndex(dataKey, options) {
    if (!window.MiDiaCrypto || !dataKey) return Promise.reject(new Error("El sistema criptográfico no está disponible."));
    const { onProgress, yieldEvery } = indexProgressOptions(options);
    if (attachmentIndexEnsuring && attachmentIndexEnsuring.key === dataKey) {
      // Ya hay una indexación en curso: el nuevo oyente recibe el
      // último progreso conocido y los siguientes, sin duplicar trabajo.
      if (onProgress) {
        attachmentIndexEnsuring.callbacks.add(onProgress);
        if (attachmentIndexEnsuring.last) {
          reportIndexProgress([onProgress],
            attachmentIndexEnsuring.last.done, attachmentIndexEnsuring.last.total);
        }
      }
      return attachmentIndexEnsuring.promise;
    }
    const progress = {
      callbacks: new Set(onProgress ? [onProgress] : []),
      yieldEvery,
      last: null
    };
    const promise = performEnsureAttachmentMetaIndex(dataKey, progress)
      .finally(() => { if (attachmentIndexEnsuring?.promise === promise) attachmentIndexEnsuring = null; });
    attachmentIndexEnsuring = { key: dataKey, promise, callbacks: progress.callbacks,
      get last() { return progress.last; } };
    return promise;
  }

  /* Indexa SOLO un adjunto concreto (p. ej. justo después de añadir
     un PDF a Audiolibro, para que el primer listado tras un lote de
     72 no tenga que indexarlos todos de golpe). Auditoría 4 (E-9):
     antes indexaba todos los que faltaran; ahora lee únicamente ese
     adjunto (una vez) y no toca los demás ni los huérfanos. Si ya
     hay una indexación completa en curso con la misma clave, espera
     a que termine en vez de competir con ella. Devuelve true si el
     adjunto existe y queda indexado, false si ya no existe. */
  async function indexEncryptedAttachment(dataKey, id) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    if (typeof id !== "string" || !id) throw new Error("Identificador de archivo no válido.");
    if (attachmentIndexEnsuring && attachmentIndexEnsuring.key === dataKey) {
      const { indexById } = await attachmentIndexEnsuring.promise;
      return indexById.has(id);
    }
    const existing = await readRecord(SECURE_DATA, attachmentIndexId(id)).catch(() => null);
    if (existing && existing.attachmentId === id && existing.metadata) return true;
    const record = await readRecord(SECURE_ATTACHMENTS, id);
    if (!record) return false;
    let metadata = record.metadata, attachmentWrite = null, failure = null;
    try {
      const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", id);
      const documentId = meta.documentId || record.documentId;
      const createdAt = meta.createdAt || record.createdAt || new Date().toISOString();
      if (!documentId) throw new Error("Un archivo cifrado no tiene documento asociado; no se ha modificado.");
      if (record.documentId || record.createdAt || !meta.documentId || !meta.createdAt) {
        metadata = await MiDiaCrypto.encryptJson(dataKey, { ...meta, documentId, createdAt }, "attachment-meta", id);
        attachmentWrite = { id, envelope: record.envelope, metadata };
      }
    } catch (error) {
      // Dañado: se indexa con su sobre tal cual y va a cuarentena,
      // igual que en la indexación completa; el listado lo declara.
      failure = { kind: "attachment", id, reason: quarantineReason(error) };
    }
    const indexRecord = await makeAttachmentIndexRecord(id, metadata, record.envelope);
    await writeStores([SECURE_DATA, SECURE_ATTACHMENTS], tx => {
      tx.objectStore(SECURE_DATA).put(indexRecord);
      if (attachmentWrite) tx.objectStore(SECURE_ATTACHMENTS).put(attachmentWrite);
      return id;
    });
    if (failure) await recordQuarantine([failure]);
    else await clearQuarantine("attachment", [id]);
    return true;
  }

  /* Metadatos de UN adjunto desde el índice ligero, sin leer ni
     descifrar su contenido (auditoría 4, E-8): para favorito,
     etiquetas y nota de la Biblioteca, que antes leían el PDF/vídeo
     entero solo para conocer el valor actual. Si aún no está
     indexado, indexa solo ese adjunto. Devuelve null si no existe;
     si está dañado, lo aparta en cuarentena y lanza el error
     declarado, igual que al abrirlo. */
  async function getAttachmentMetadata(dataKey, id) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    if (typeof id !== "string" || !id) throw new Error("Identificador de archivo no válido.");
    let indexRecord = await readRecord(SECURE_DATA, attachmentIndexId(id)).catch(() => null);
    if (!indexRecord || indexRecord.attachmentId !== id || !indexRecord.metadata) {
      const indexed = await indexEncryptedAttachment(dataKey, id);
      if (!indexed) return null;
      indexRecord = await readRecord(SECURE_DATA, attachmentIndexId(id)).catch(() => null);
      if (!indexRecord?.metadata) return null;
    }
    if (indexRecord.damaged) {
      const reason = indexRecord.damagedReason ||
        "El contenido cifrado está dañado o no corresponde a tu clave.";
      await recordQuarantine([{ kind: "attachment", id, reason }]);
      throw quarantinedError("attachment", new Error(reason));
    }
    try {
      const meta = await MiDiaCrypto.decryptJson(dataKey, indexRecord.metadata, "attachment-meta", id);
      await clearQuarantine("attachment", [id]);
      return { id, ...meta };
    } catch (error) {
      await recordQuarantine([{ kind: "attachment", id, reason: quarantineReason(error) }]);
      throw quarantinedError("attachment", error);
    }
  }

  // Marca/desmarca en el índice un adjunto cuyo contenido no se pudo
  // descifrar al abrirlo o exportarlo. Es mantenimiento secundario:
  // si falla, el registro de cuarentena ya avisa en la interfaz.
  async function setAttachmentIndexDamaged(id, damaged, reason) {
    try {
      const record = await readRecord(SECURE_DATA, attachmentIndexId(id));
      if (!record || !!record.damaged === !!damaged) return;
      const updated = { ...record, updatedAt: new Date().toISOString() };
      if (damaged) { updated.damaged = true; updated.damagedReason = String(reason || "").slice(0, 300); }
      else { delete updated.damaged; delete updated.damagedReason; }
      await write(SECURE_DATA, store => store.put(updated));
    } catch (error) {
      console.error("No se pudo actualizar el índice de metadatos del adjunto:", error);
    }
  }

  /* Metadatos de todos los adjuntos desde el índice ligero, sin leer
     ningún sobre de contenido. Devuelve también fallos (cuarentena)
     y recuperados para que quien llama actualice la cuarentena. */
  async function collectAttachmentMetadata(dataKey) {
    const { indexRecords, indexById } = await ensureAttachmentMetaIndex(dataKey);
    const items = [], failures = [], healed = [];
    for (const record of indexRecords) {
      if (record.damaged) {
        failures.push({
          kind: "attachment",
          id: record.attachmentId,
          reason: record.damagedReason || "El contenido cifrado está dañado o no corresponde a tu clave."
        });
        continue;
      }
      try {
        const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.attachmentId);
        healed.push(record.attachmentId);
        items.push({ id: record.attachmentId, ...meta });
      } catch (error) {
        failures.push({ kind: "attachment", id: record.attachmentId, reason: quarantineReason(error) });
      }
    }
    return { items, failures, healed, indexRecords, indexById };
  }

  async function saveEncryptedAttachment(dataKey, documentId, file, options = {}) {
    if (!window.MiDiaCrypto || !dataKey || !documentId || !file) throw new Error("Falta la clave, el documento o el archivo.");
    const id = options.id || makeId();
    const normalizedDocumentId = String(documentId);
    if (typeof id !== "string" || !id || id.length > 256 || normalizedDocumentId.length > 256) throw new Error("Identificador de archivo o documento no válido.");
    if (typeof file.arrayBuffer !== "function" || !Number.isSafeInteger(file.size) || file.size < 0 || file.size > 40 * 1024 * 1024) {
      throw new Error("El archivo supera el límite de 40 MB o no se puede leer en este navegador.");
    }
    const createdAt = String(options.createdAt || new Date().toISOString());
    const name = String(file.name || "archivo"), type = String(file.type || "application/octet-stream");
    if (createdAt.length > 64 || name.length > 255 || type.length > 128) throw new Error("Los metadatos del archivo superan los límites permitidos.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const envelope = await MiDiaCrypto.encryptBytes(dataKey, bytes, "attachment-bytes", id);
    const metadata = await MiDiaCrypto.encryptJson(dataKey, {
      documentId: normalizedDocumentId, createdAt, name, type, size: bytes.byteLength
    }, "attachment-meta", id);
    /* No se escribe el índice ligero aquí: se rellena al indexar
       (ensureAttachmentMetaIndex), validando el registro guardado.
       Si el id se reutiliza, la entrada anterior queda obsoleta y se
       borra en la misma transacción para reindexar el nuevo. */
    await writeStores([SECURE_ATTACHMENTS, SECURE_DATA], tx => {
      tx.objectStore(SECURE_ATTACHMENTS).put({ id, envelope, metadata });
      tx.objectStore(SECURE_DATA).delete(attachmentIndexId(id));
      return id;
    });
    return { id, documentId: normalizedDocumentId, createdAt, name, type, size: bytes.byteLength };
  }

  /* Abrir un adjunto concreto es el momento perezoso: solo entonces
     se lee y descifra su sobre de contenido. Los metadatos salen del
     índice ligero si existe (manda sobre la copia del registro, que
     puede quedar antigua tras restaurar una instantánea por
     referencia); sin índice se usa la copia del propio registro. */
  async function getEncryptedAttachment(dataKey, id) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const [record, indexRecord] = await Promise.all([
      readRecord(SECURE_ATTACHMENTS, id),
      readRecord(SECURE_DATA, attachmentIndexId(id)).catch(() => null)
    ]);
    if (!record) return null;
    const metadataEnvelope = indexRecord?.attachmentId === id && indexRecord.metadata
      ? indexRecord.metadata
      : record.metadata;
    let bytes, meta;
    try {
      [bytes, meta] = await Promise.all([
        MiDiaCrypto.decryptBytes(dataKey, record.envelope, "attachment-bytes", id),
        MiDiaCrypto.decryptJson(dataKey, metadataEnvelope, "attachment-meta", id)
      ]);
    } catch (error) {
      // B-07: un adjunto concreto dañado se aparta en cuarentena y el
      // error se muestra; el resto de adjuntos no se ve afectado. La
      // marca en el índice hace que los listados lo excluyan después
      // sin tener que leer su contenido en cada pantalla.
      await recordQuarantine([{ kind: "attachment", id, reason: quarantineReason(error) }]);
      await setAttachmentIndexDamaged(id, true, quarantineReason(error));
      throw quarantinedError("attachment", error);
    }
    await clearQuarantine("attachment", [id]);
    await setAttachmentIndexDamaged(id, false);
    return { id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt, blob: new Blob([bytes], { type: meta.type || "application/octet-stream" }) };
  }

  // B-07: los listados apartan en cuarentena los registros que no se
  // pueden descifrar y devuelven el resto; nunca lanzan por un solo
  // registro dañado. La interfaz consulta getQuarantine() para avisar.
  async function listEncryptedAttachments(dataKey, documentId) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const { items: rows, failures, healed } = await collectAttachmentMetadata(dataKey);
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    const items = [];
    for (const record of rows) {
      const item = record;
      if (item.documentId === documentId) items.push(item);
    }
    return items;
  }

  async function performEncryptedAttachmentMetadataUpdate(dataKey, id, patch) {
    if (!window.MiDiaCrypto || !dataKey || typeof id !== "string" || !id ||
        !patch || typeof patch !== "object" || Array.isArray(patch)) {
      throw new Error("Los metadatos del archivo no son válidos.");
    }
    const allowed = new Set(["favorite", "tags", "caption", "ocrText", "ocrConfidence", "ocrLanguage", "ocrUpdatedAt"]);
    for (const key of Object.keys(patch)) if (!allowed.has(key)) throw new Error("Campo de metadatos no permitido: " + key);
    if (Object.hasOwn(patch, "favorite") && typeof patch.favorite !== "boolean") throw new Error("El favorito debe ser verdadero o falso.");
    if (Object.hasOwn(patch, "tags") && (typeof patch.tags !== "string" || patch.tags.length > 200)) throw new Error("Las etiquetas no pueden superar 200 caracteres.");
    if (Object.hasOwn(patch, "caption") && (typeof patch.caption !== "string" || patch.caption.length > 500)) throw new Error("El comentario no puede superar 500 caracteres.");
    if (Object.hasOwn(patch, "ocrText") && (typeof patch.ocrText !== "string" || patch.ocrText.length > 100000)) throw new Error("El texto OCR no puede superar 100.000 caracteres.");
    if (Object.hasOwn(patch, "ocrConfidence") && patch.ocrConfidence !== null &&
        (typeof patch.ocrConfidence !== "number" || !Number.isFinite(patch.ocrConfidence) || patch.ocrConfidence < 0 || patch.ocrConfidence > 100)) {
      throw new Error("El nivel de confianza OCR no es válido.");
    }
    if (Object.hasOwn(patch, "ocrLanguage") && (typeof patch.ocrLanguage !== "string" || !["spa", "eng"].includes(patch.ocrLanguage))) {
      throw new Error("El idioma OCR no es válido.");
    }
    if (Object.hasOwn(patch, "ocrUpdatedAt") && (typeof patch.ocrUpdatedAt !== "string" || patch.ocrUpdatedAt.length > 64)) {
      throw new Error("La fecha OCR no es válida.");
    }
    /* Desde el índice ligero, sin leer el sobre de contenido
       (auditoría 4, E-8): favorito/etiquetas/nota de un PDF de
       40 MB ya no lo leen entero. El índice es la fuente autoritativa
       de metadatos en listados, apertura, copia e instantáneas; la
       copia de metadatos dentro del registro del adjunto puede
       quedar antigua, como ya ocurría al restaurar una instantánea
       por referencia. Si aún no hay índice, se indexa solo este
       adjunto (una lectura) y después se actualiza el índice. */
    let indexRecord = await readRecord(SECURE_DATA, attachmentIndexId(id)).catch(() => null);
    if (!indexRecord || indexRecord.attachmentId !== id || !indexRecord.metadata) {
      const indexed = await indexEncryptedAttachment(dataKey, id);
      if (!indexed) throw new Error("No se encuentra el archivo adjunto.");
      indexRecord = await readRecord(SECURE_DATA, attachmentIndexId(id)).catch(() => null);
      if (!indexRecord?.metadata) throw new Error("No se encuentra el archivo adjunto.");
    }
    let current;
    try {
      current = await MiDiaCrypto.decryptJson(dataKey, indexRecord.metadata, "attachment-meta", id);
    } catch (error) {
      await recordQuarantine([{ kind: "attachment", id, reason: quarantineReason(error) }]);
      throw quarantinedError("attachment", error);
    }
    const updated = { ...current, ...patch };
    const metadata = await MiDiaCrypto.encryptJson(dataKey, updated, "attachment-meta", id);
    const indexWrite = {
      ...indexRecord,
      metadata,
      updatedAt: new Date().toISOString()
    };
    await write(SECURE_DATA, store => store.put(indexWrite));
    return updated;
  }

  function updateEncryptedAttachmentMetadata(dataKey, id, patch) {
    if (typeof id !== "string" || !id) return Promise.reject(new Error("Identificador de archivo no válido."));
    const previous = metadataQueues.get(id) || Promise.resolve();
    const task = previous.then(() => performEncryptedAttachmentMetadataUpdate(dataKey, id, patch));
    const queue = task.then(() => undefined, () => undefined);
    metadataQueues.set(id, queue);
    queue.then(() => { if (metadataQueues.get(id) === queue) metadataQueues.delete(id); });
    return task;
  }

  async function deleteEncryptedAttachment(id) {
    await writeStores([SECURE_ATTACHMENTS, SECURE_DATA], tx => {
      tx.objectStore(SECURE_ATTACHMENTS).delete(id);
      tx.objectStore(SECURE_DATA).delete(attachmentIndexId(id));
      return id;
    });
    await clearQuarantine("attachment", [id]);
  }

  async function clearEncryptedAttachments() {
    const indexKeys = (await readKeys(SECURE_DATA))
      .filter(key => key.startsWith(ATTACHMENT_INDEX_PREFIX));
    await writeStores([SECURE_ATTACHMENTS, SECURE_DATA], tx => {
      tx.objectStore(SECURE_ATTACHMENTS).clear();
      const dataStore = tx.objectStore(SECURE_DATA);
      for (const key of indexKeys) dataStore.delete(key);
      return true;
    });
    const entries = await readQuarantineEntries().catch(() => []);
    await writeQuarantineEntries(entries.filter(entry => entry.kind !== "attachment")).catch(() => {});
    return true;
  }

  async function deleteEncryptedDocumentAttachments(dataKey, documentId) {
    if (!window.MiDiaCrypto || !dataKey || !documentId) throw new Error("No se pudo identificar el documento.");
    // Desde el índice ligero: sin leer ningún sobre de contenido.
    const { items, failures } = await collectAttachmentMetadata(dataKey);
    // B-07: sin metadatos legibles no se puede saber a qué documento
    // pertenece; se aparta en cuarentena y NO se borra a ciegas.
    await recordQuarantine(failures);
    const matches = items.filter(item => item.documentId === documentId).map(item => item.id);
    if (!matches.length) return 0;
    await writeStores([SECURE_ATTACHMENTS, SECURE_DATA], tx => {
      const attachmentStore = tx.objectStore(SECURE_ATTACHMENTS);
      const dataStore = tx.objectStore(SECURE_DATA);
      for (const id of matches) {
        attachmentStore.delete(id);
        dataStore.delete(attachmentIndexId(id));
      }
      return matches.length;
    });
    await clearQuarantine("attachment", matches);
    return matches.length;
  }

  /* Metadatos de todos los adjuntos para cualquier pantalla, desde
     el índice ligero: no se lee ningún PDF/foto/voz entero. Los
     metadatos se descifran en serie para evitar ráfagas de trabajo
     criptográfico. B-07: un registro dañado va a cuarentena y el
     listado sigue con el resto. */
  async function listAllEncryptedAttachments(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const { items, failures, healed } = await collectAttachmentMetadata(dataKey);
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    return items;
  }

  // B-07: la copia de seguridad ya no aborta por un adjunto dañado: se
  // excluye, queda registrado en cuarentena y la interfaz lo declara
  // en la propia copia (ver exportEncryptedBackup en security.js).
  async function getAllEncryptedAttachments(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const { indexById } = await ensureAttachmentMetaIndex(dataKey);
    const rows = await readAll(SECURE_ATTACHMENTS);
    const items = [], failures = [], healed = [];
    // Descifrar secuencialmente reduce los picos de memoria al crear copias grandes en iPhone.
    // Solo se usa para la copia completa; la copia parcial usa
    // getEncryptedAttachmentsByIds y no lee los excluidos.
    for (const record of rows) {
      try {
        const metadataEnvelope = indexById.get(record.id)?.metadata || record.metadata;
        const [bytes, meta] = await Promise.all([
          MiDiaCrypto.decryptBytes(dataKey, record.envelope, "attachment-bytes", record.id),
          MiDiaCrypto.decryptJson(dataKey, metadataEnvelope, "attachment-meta", record.id)
        ]);
        healed.push(record.id);
        items.push({ id: record.id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt, blob: new Blob([bytes], { type: meta.type || "application/octet-stream" }) });
      } catch (error) {
        failures.push({ kind: "attachment", id: record.id, reason: quarantineReason(error) });
      }
    }
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    for (const failure of failures) await setAttachmentIndexDamaged(failure.id, true, failure.reason);
    for (const id of healed) await setAttachmentIndexDamaged(id, false);
    return items;
  }

  /* Lee y descifra solo los adjuntos pedidos, de uno en uno: es la
     vía de la copia parcial declarada (backup97 planPartialBackup),
     donde los PDF que no caben ni siquiera se leen. Devuelve
     {items, quarantined, missingIds}: nada se excluye en silencio. */
  async function getEncryptedAttachmentsByIds(dataKey, ids) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    if (!Array.isArray(ids) || ids.some(id => typeof id !== "string" || !id)) {
      throw new Error("La lista de archivos para la copia no es válida.");
    }
    /* Auditoría 4 (E-7): pedir más de 5.000 ya no lanza ni impide
       la copia de datos; se leen los primeros 5.000 (el plan de
       backup97 ya prioriza) y el resto se devuelve en
       overflowIds para declararlo como parcial. */
    const uniqueIds = [...new Set(ids)];
    const overflowIds = uniqueIds.slice(5000);
    const { indexById } = await ensureAttachmentMetaIndex(dataKey);
    const items = [], failures = [], healed = [], missingIds = [];
    for (const id of uniqueIds.slice(0, 5000)) {
      const record = await readRecord(SECURE_ATTACHMENTS, id);
      if (!record) { missingIds.push(id); continue; }
      try {
        const metadataEnvelope = indexById.get(id)?.metadata || record.metadata;
        const [bytes, meta] = await Promise.all([
          MiDiaCrypto.decryptBytes(dataKey, record.envelope, "attachment-bytes", id),
          MiDiaCrypto.decryptJson(dataKey, metadataEnvelope, "attachment-meta", id)
        ]);
        healed.push(id);
        items.push({ id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt, blob: new Blob([bytes], { type: meta.type || "application/octet-stream" }) });
      } catch (error) {
        failures.push({ kind: "attachment", id, reason: quarantineReason(error) });
      }
    }
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    for (const failure of failures) await setAttachmentIndexDamaged(failure.id, true, failure.reason);
    for (const id of healed) await setAttachmentIndexDamaged(id, false);
    return { items, quarantined: failures, missingIds, overflowIds };
  }

  // Igual que getAllEncryptedAttachments, pero devuelve también la
  // lista de excluidos por cuarentena para declararla en la copia.
  async function getAllEncryptedAttachmentsWithReport(dataKey) {
    const items = await getAllEncryptedAttachments(dataKey);
    const quarantined = (await getQuarantine()).filter(entry => entry.kind === "attachment");
    return { items, quarantined };
  }

  // B-07: esta migración corre al desbloquear; un adjunto dañado ya
  // no impide que Mi Todo arranque: va a cuarentena y se migra el resto.
  // Desde test.106 ya no lee todos los adjuntos enteros en cada
  // desbloqueo: indexa solo los que falten en el índice ligero (una
  // vez, de uno en uno; incluye la migración de metadatos antiguos)
  // y valida los metadatos desde el índice.
  async function migrateEncryptedAttachmentMetadata(dataKey, options) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const { migrated } = await ensureAttachmentMetaIndex(dataKey, options);
    const { failures, healed } = await collectAttachmentMetadata(dataKey);
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    return migrated;
  }

  /* Restaura una copia cifrada. Sin opciones es la restauración
     completa de siempre: los adjuntos actuales se sustituyen por los
     de la copia. Con {keepExistingAttachments:true} es la
     restauración de una copia PARCIAL declarada (test.106: los datos
     y los adjuntos que cabían en 40 MB, con el resto declarado
     fuera): los adjuntos que ya están en este dispositivo y no vienen
     en la copia se CONSERVAN, para no perder por ejemplo los PDF de
     Audiolibro que la copia no pudo incluir. Lo declarado fuera que
     tampoco esté en el dispositivo se devuelve en
     missingDeclaredAttachments para que la interfaz lo declare.
     options.excludedAttachmentIds: ids declarados fuera de la copia. */
  async function replaceEncryptedSnapshot(dataKey, value, attachments, options = {}) {
    if (!window.MiDiaCrypto || !dataKey || !value || typeof value !== "object" || Array.isArray(value) ||
        !Array.isArray(attachments) || attachments.length > 5000) {
      throw new Error("La copia cifrada no es válida.");
    }
    const keepExisting = options?.keepExistingAttachments === true || options?.partial === true;
    const excludedIds = Array.isArray(options?.excludedAttachmentIds)
      ? options.excludedAttachmentIds.filter(id => typeof id === "string" && id)
      : [];
    const attachmentIds = new Map();
    for (const item of attachments) {
      if (!item || typeof item.id !== "string" || !item.id || attachmentIds.has(item.id)) {
        throw new Error("La copia contiene identificadores de adjunto inválidos o duplicados.");
      }
      attachmentIds.set(item.id, item.documentId);
    }
    if (keepExisting) {
      // Una nota de voz cuyo audio quedó fuera de la copia parcial es
      // válida si ese audio sigue en este dispositivo (se conserva).
      const { items: existingItems } = await collectAttachmentMetadata(dataKey);
      for (const item of existingItems) {
        if (!attachmentIds.has(item.id)) attachmentIds.set(item.id, item.documentId);
      }
    }
    if (value.voiceNotes !== undefined && (!Array.isArray(value.voiceNotes) || value.voiceNotes.some(note =>
      !note || typeof note !== "object" || Array.isArray(note) ||
      typeof note.id !== "string" || !note.id ||
      typeof note.attachmentId !== "string" || !note.attachmentId ||
      attachmentIds.get(note.attachmentId) !== note.id
    ))) {
      throw new Error("La copia contiene notas de voz sin un archivo asociado válido.");
    }
    const dataEnvelope = await MiDiaCrypto.encryptJson(dataKey, value, "main-data", "root");
    const verifiedData = await MiDiaCrypto.decryptJson(dataKey, dataEnvelope, "main-data", "root");
    if (JSON.stringify(verifiedData) !== JSON.stringify(value)) throw new Error("No se pudo verificar el registro principal de la copia.");
    const prepared = [], preparedIndex = [];
    const seen = new Set();
    let totalBytes = 0;
    for (const item of attachments) {
      if (!item || typeof item.id !== "string" || !item.id || item.id.length > 256 ||
          typeof item.documentId !== "string" || !item.documentId || item.documentId.length > 256 ||
          !(item.blob instanceof Blob)) {
        throw new Error("Hay un archivo adjunto no válido en la copia.");
      }
      if (seen.has(item.id)) throw new Error("La copia contiene identificadores de archivo duplicados.");
      seen.add(item.id);
      totalBytes += item.blob.size;
      if (!Number.isSafeInteger(totalBytes) || totalBytes > 40 * 1024 * 1024) throw new Error("La copia supera el límite de 40 MB.");
      const name = String(item.name || "archivo"), type = String(item.type || "application/octet-stream");
      const createdAt = String(item.createdAt || new Date().toISOString());
      if (name.length > 255 || type.length > 128 || createdAt.length > 64) throw new Error("Los metadatos de un archivo adjunto no son válidos.");
      const bytes = new Uint8Array(await item.blob.arrayBuffer());
      const metadata = await MiDiaCrypto.encryptJson(dataKey, {
        documentId: item.documentId,
        createdAt,
        name,
        type,
        size: bytes.byteLength
      }, "attachment-meta", item.id);
      const envelope = await MiDiaCrypto.encryptBytes(dataKey, bytes, "attachment-bytes", item.id);
      const [verifiedBytes, verifiedMeta] = await Promise.all([
        MiDiaCrypto.decryptBytes(dataKey, envelope, "attachment-bytes", item.id),
        MiDiaCrypto.decryptJson(dataKey, metadata, "attachment-meta", item.id)
      ]);
      if (verifiedBytes.byteLength !== bytes.byteLength || verifiedMeta.size !== bytes.byteLength) {
        throw new Error("No se pudo verificar un archivo de la copia.");
      }
      prepared.push({ id: item.id, envelope, metadata });
      preparedIndex.push(await makeAttachmentIndexRecord(item.id, metadata, envelope));
    }
    const existingIds = keepExisting ? await readKeys(SECURE_ATTACHMENTS) : [];
    const keptIds = existingIds.filter(id => !seen.has(id));
    const indexKeysToClear = keepExisting ? [] : (await readKeys(SECURE_DATA))
      .filter(key => key.startsWith(ATTACHMENT_INDEX_PREFIX));
    const db = await openDatabase();
    // B-02 (test.103): la restauración también avanza la versión, para
    // que las demás pestañas no pisen la copia restaurada sin avisar.
    const currentMeta = await getDataMeta();
    const nextVersion = (currentMeta?.version || 0) + 1;
    await new Promise((resolve, reject) => {
      const tx = db.transaction([SECURE_DATA, SECURE_ATTACHMENTS], "readwrite");
      const dataStore = tx.objectStore(SECURE_DATA);
      dataStore.put({ id: "root", envelope: dataEnvelope, updatedAt: new Date().toISOString() });
      dataStore.put({ id: "meta", version: nextVersion, updatedAt: new Date().toISOString() });
      const store = tx.objectStore(SECURE_ATTACHMENTS);
      if (!keepExisting) {
        store.clear();
        for (const key of indexKeysToClear) dataStore.delete(key);
      }
      for (const record of prepared) store.put(record);
      for (const indexRecord of preparedIndex) dataStore.put(indexRecord);
      tx.oncomplete = resolve;
      const restoreFailure = fallback => {
        const error = tx.error;
        if (error?.name === "QuotaExceededError" || /quota/i.test(error?.message || "")) {
          return new Error("No hay espacio suficiente en el almacenamiento del navegador para completar la restauración. Libera espacio y vuelve a intentarlo. Los datos anteriores se mantienen.");
        }
        return error || new Error(fallback);
      };
      tx.onerror = () => reject(restoreFailure("No se pudo restaurar la copia cifrada."));
      tx.onabort = () => reject(restoreFailure("La restauración se canceló sin sustituir los datos."));
    });
    if (keepExisting) {
      // Solo caducan las marcas de los adjuntos restaurados; las de
      // los conservados en el dispositivo siguen siendo válidas.
      const quarantineEntries = await readQuarantineEntries().catch(() => []);
      await writeQuarantineEntries(quarantineEntries.filter(entry =>
        !(entry.kind === "attachment" && seen.has(entry.id)))).catch(() => {});
    } else {
      // Los adjuntos anteriores ya no existen: sus marcas de cuarentena caducan.
      const quarantineEntries = await readQuarantineEntries().catch(() => []);
      await writeQuarantineEntries(quarantineEntries.filter(entry => entry.kind !== "attachment")).catch(() => {});
    }
    const presentAfter = new Set([...seen, ...keptIds]);
    return {
      attachmentCount: prepared.length,
      version: nextVersion,
      partial: keepExisting,
      keptAttachmentCount: keptIds.length,
      keptAttachmentIds: keptIds,
      missingDeclaredAttachments: excludedIds.filter(id => !presentAfter.has(id))
    };
  }


  // Bóveda privada independiente: registros y metadatos sensibles cifrados
  // en un object store separado, fuera de las copias generales de Mi Todo.
  async function getPrivateVaultConfig() {
    const db = await openDatabase(), tx = db.transaction(PRIVATE_VAULT, "readonly");
    return read(tx.objectStore(PRIVATE_VAULT).get("config"));
  }

  async function savePrivateVaultConfig(config) {
    if (!config || typeof config !== "object" || !config.keyEnvelope) throw new Error("Configuración de bóveda no válida.");
    await write(PRIVATE_VAULT, store => store.put({ id: "config", version: 1, keyEnvelope: config.keyEnvelope }));
    return true;
  }

  // B-07: una entrada dañada va a cuarentena y la Bóveda abre con el
  // resto; antes un solo registro corrupto impedía desbloquearla.
  async function listPrivateVaultEntries(vaultKey) {
    if (!window.MiDiaCrypto || !vaultKey) throw new Error("Desbloquea la bóveda para consultar sus entradas.");
    const rows = await readAll(PRIVATE_VAULT);
    const entries = [], failures = [], healed = [];
    for (const row of rows) {
      if (row.id === "config") continue;
      try {
        const entry = await MiDiaCrypto.decryptJson(vaultKey, row.envelope, "private-vault-entry", row.id);
        if (!entry || typeof entry !== "object" || Array.isArray(entry) || entry.id !== row.id || typeof entry.title !== "string") {
          throw new Error("Una entrada de la bóveda está dañada o no es válida.");
        }
        healed.push(row.id);
        entries.push(entry);
      } catch (error) {
        failures.push({ kind: "vault-entry", id: row.id, reason: quarantineReason(error) });
      }
    }
    await recordQuarantine(failures);
    await clearQuarantine("vault-entry", healed);
    return entries.sort((a,b) => String(a.title).localeCompare(String(b.title), "es"));
  }

  async function savePrivateVaultEntry(vaultKey, entry) {
    if (!window.MiDiaCrypto || !vaultKey || !entry || typeof entry !== "object" || Array.isArray(entry) ||
        typeof entry.id !== "string" || !entry.id || entry.id.length > 128 ||
        typeof entry.title !== "string" || !entry.title.trim() || entry.title.length > 120 ||
        typeof entry.username !== "string" || entry.username.length > 256 ||
        typeof entry.website !== "string" || entry.website.length > 512 ||
        typeof entry.secret !== "string" || entry.secret.length > 4096 ||
        typeof entry.notes !== "string" || entry.notes.length > 4000) {
      throw new Error("Revisa los campos de la entrada de la bóveda.");
    }
    const envelope = await MiDiaCrypto.encryptJson(vaultKey, entry, "private-vault-entry", entry.id);
    await write(PRIVATE_VAULT, store => store.put({ id: entry.id, envelope }));
    return true;
  }

  async function deletePrivateVaultEntry(id) {
    if (typeof id !== "string" || !id || id === "config") throw new Error("Identificador de entrada no válido.");
    await write(PRIVATE_VAULT, store => store.delete(id));
    await clearQuarantine("vault-entry", [id]);
    return true;
  }

  async function getPrivateVaultSnapshot() {
    const rows = await readAll(PRIVATE_VAULT);
    const config = rows.find(row => row.id === "config");
    if (!config?.keyEnvelope) throw new Error("No existe una bóveda configurada para exportar.");
    // B-07: la exportación conserva también los sobres en cuarentena
    // (sin descifrarlos) y los declara en "quarantined", para que la
    // copia no pierda en silencio una entrada dañada pero recuperable.
    const quarantined = (await getQuarantine().catch(() => []))
      .filter(entry => entry.kind === "vault-entry")
      .map(entry => ({ id: entry.id, reason: entry.reason, detectedAt: entry.detectedAt }));
    return { config: { version: config.version, keyEnvelope: config.keyEnvelope }, entries: rows.filter(row => row.id !== "config").map(row => ({ id: row.id, envelope: row.envelope })), quarantined };
  }

  async function replacePrivateVaultSnapshot(vaultKey, config, entries) {
    if (!window.MiDiaCrypto || !vaultKey || !config || typeof config !== "object" || !config.keyEnvelope || !Array.isArray(entries) || entries.length > 1000) throw new Error("La copia privada no tiene una estructura válida.");
    const seen = new Set();
    for (const row of entries) {
      if (!row || typeof row.id !== "string" || !row.id || row.id === "config" || row.id.length > 128 || seen.has(row.id) || !row.envelope || row.envelope.version !== 1 || row.envelope.algorithm !== "AES-256-GCM" || typeof row.envelope.iv !== "string" || typeof row.envelope.ciphertext !== "string") throw new Error("La copia privada contiene una entrada inválida o duplicada.");
      seen.add(row.id);
      // Restaurar sigue siendo todo o nada (nunca parcial en silencio),
      // pero el error nombra la entrada dañada y deja claro que la
      // bóveda actual no se ha tocado.
      let entry;
      try {
        entry = await MiDiaCrypto.decryptJson(vaultKey, row.envelope, "private-vault-entry", row.id);
      } catch (error) {
        throw new Error("La copia privada contiene una entrada dañada (identificador " + row.id + "): " + quarantineReason(error) + " No se ha restaurado nada y tu bóveda actual no se ha tocado.");
      }
      if (!entry || typeof entry !== "object" || Array.isArray(entry) || entry.id !== row.id ||
          typeof entry.title !== "string" || !entry.title.trim() || entry.title.length > 120 ||
          typeof entry.username !== "string" || entry.username.length > 256 ||
          typeof entry.website !== "string" || entry.website.length > 512 ||
          typeof entry.secret !== "string" || entry.secret.length > 4096 ||
          typeof entry.notes !== "string" || entry.notes.length > 4000) {
        throw new Error("La copia privada contiene una entrada que no ha superado la verificación (identificador " + row.id + "). No se ha restaurado nada y tu bóveda actual no se ha tocado.");
      }
    }
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(PRIVATE_VAULT, "readwrite"), store = tx.objectStore(PRIVATE_VAULT);
      store.clear();
      store.put({ id: "config", version: 1, keyEnvelope: config.keyEnvelope });
      for (const row of entries) store.put({ id: row.id, envelope: row.envelope });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("No se pudo restaurar la bóveda privada."));
      tx.onabort = () => reject(tx.error || new Error("La restauración de la bóveda se canceló."));
    });
    const quarantineEntries = await readQuarantineEntries().catch(() => []);
    await writeQuarantineEntries(quarantineEntries.filter(entry => entry.kind !== "vault-entry")).catch(() => {});
    return { entryCount: entries.length };
  }

  /* ---------- Instantáneas cifradas automáticas internas (punto 6) ----------
     iOS no permite que una PWA escriba en silencio en Archivos, así
     que la copia automática honesta es interna: instantáneas dentro
     de IndexedDB, en el mismo store secureData (registros
     "snapshot:<id>"), sin subir la versión de la base de datos.
     Desde test.106 una instantánea NO duplica la biblioteca: guarda
     el sobre cifrado del registro principal y REFERENCIAS a los
     adjuntos (id, sobre de metadatos cifrado, tamaño y huella del
     sobre de contenido, desde el índice ligero), no sus bytes. Así
     las últimas 5 siguen siendo 5 aunque haya 72 temas: cada
     instantánea pesa lo que pesen los datos, no la biblioteca.
     Consecuencia honesta que la interfaz debe declarar: restaurar
     recupera los datos y los metadatos de los adjuntos que sigan en
     el dispositivo; un PDF borrado después de la instantánea no se
     puede resucitar desde ella (para eso está la copia en Archivos),
     y los adjuntos añadidos después se conservan, declarándolo.
     Las instantáneas antiguas (test.105, con los sobres de adjuntos
     dentro) se convierten una sola vez: lo que sigue en el
     dispositivo con la misma huella pasa a referencia y deja de
     duplicar; lo que ya no está se conserva dentro de la
     instantánea (embeddedAttachments), porque es su única copia.
     Los resúmenes viven en registros ligeros "snapshot-meta:<id>"
     para listar/crear sin cargar instantáneas enteras.
     Rotación: se conservan las últimas AUTO_SNAPSHOT_MAX_COUNT y un
     máximo de AUTO_SNAPSHOT_MAX_TOTAL_BYTES entre todas; al superar
     cualquiera de los dos límites se eliminan las más antiguas
     (nunca la recién creada). Si el estado no ha cambiado desde la
     última instantánea, no se crea otra. Si IndexedDB se queda sin
     espacio, se intenta una vez podando las antiguas y, si aun así
     no cabe, se lanza un error visible: nunca un fallo silencioso.
     Límite que la interfaz debe comunicar: estas instantáneas viven
     dentro de la app en este iPhone; si se borra la app o se pierde
     el móvil, se pierden con ella. No sustituyen a la copia cifrada
     manual guardada en Archivos. */
  const AUTO_SNAPSHOT_PREFIX = "snapshot:";
  const AUTO_SNAPSHOT_INDEX_PREFIX = "snapshot-meta:";
  const AUTO_SNAPSHOT_MAX_COUNT = 5;
  const AUTO_SNAPSHOT_MAX_TOTAL_BYTES = 50 * 1024 * 1024;
  const AUTO_SNAPSHOT_REASONS = new Set(["apertura", "guardado", "antes-de-restaurar", "manual"]);

  function snapshotRefs(record) {
    return Array.isArray(record?.attachmentRefs) ? record.attachmentRefs : [];
  }

  function snapshotEmbedded(record) {
    if (Array.isArray(record?.embeddedAttachments)) return record.embeddedAttachments;
    // Formato antiguo (test.105): sobres de adjuntos dentro.
    return Array.isArray(record?.attachments) ? record.attachments : [];
  }

  function snapshotApproxBytes(record) {
    return envelopeBytes(record.dataEnvelope) +
      snapshotRefs(record).reduce((sum, ref) => sum + envelopeBytes(ref.metadata), 0) +
      snapshotEmbedded(record).reduce((sum, item) => sum + envelopeBytes(item.envelope) + envelopeBytes(item.metadata), 0);
  }

  function snapshotSummary(record) {
    const referencedCount = snapshotRefs(record).length;
    const embeddedCount = snapshotEmbedded(record).length;
    return {
      id: record.snapshotId,
      createdAt: record.createdAt,
      reason: record.reason,
      dataVersion: record.dataVersion,
      attachmentCount: referencedCount + embeddedCount,
      referencedCount,
      embeddedCount,
      includesAttachmentBytes: embeddedCount > 0,
      quarantinedCount: Array.isArray(record.quarantined) ? record.quarantined.length : 0,
      approxBytes: record.approxBytes || 0
    };
  }

  function snapshotIndexRecord(record) {
    const summary = snapshotSummary(record);
    return {
      id: AUTO_SNAPSHOT_INDEX_PREFIX + record.snapshotId,
      snapshotId: record.snapshotId,
      seq: record.seq,
      createdAt: record.createdAt,
      reason: record.reason,
      dataVersion: record.dataVersion,
      fingerprint: record.fingerprint,
      approxBytes: record.approxBytes || 0,
      attachmentCount: summary.attachmentCount,
      referencedCount: summary.referencedCount,
      embeddedCount: summary.embeddedCount,
      quarantinedCount: summary.quarantinedCount
    };
  }

  function snapshotSummaryFromIndex(indexRecord) {
    return {
      id: indexRecord.snapshotId,
      createdAt: indexRecord.createdAt,
      reason: indexRecord.reason,
      dataVersion: indexRecord.dataVersion,
      attachmentCount: indexRecord.attachmentCount || 0,
      referencedCount: indexRecord.referencedCount || 0,
      embeddedCount: indexRecord.embeddedCount || 0,
      includesAttachmentBytes: (indexRecord.embeddedCount || 0) > 0,
      quarantinedCount: indexRecord.quarantinedCount || 0,
      approxBytes: indexRecord.approxBytes || 0
    };
  }

  // Orden de más reciente a más antigua. La secuencia monótona manda:
  // dos instantáneas pueden caer en el mismo milisegundo y la fecha
  // sola no bastaría para saber cuál es la última.
  function compareSnapshotsDesc(a, b) {
    const seq = (Number.isSafeInteger(b.seq) ? b.seq : 0) - (Number.isSafeInteger(a.seq) ? a.seq : 0);
    if (seq) return seq;
    const byDate = String(b.createdAt).localeCompare(String(a.createdAt));
    if (byDate) return byDate;
    return (b.dataVersion || 0) - (a.dataVersion || 0);
  }

  /* Convierte una instantánea con sobres dentro a referencias +
     incrustados imprescindibles. Solo pasa a referencia lo que sigue
     en el dispositivo con la misma huella de sobre (verificado con
     el índice ligero); el resto se conserva dentro. */
  async function convertSnapshotToReferences(record, attachmentIndexById) {
    const refs = [...snapshotRefs(record)];
    const embedded = [];
    for (const item of snapshotEmbedded(record)) {
      const indexRecord = attachmentIndexById?.get(item.id);
      const digest = await envelopeDigest(item.envelope);
      if (indexRecord && digest && indexRecord.envelopeDigest === digest) {
        refs.push({
          id: item.id,
          metadata: item.metadata,
          envelopeBytes: envelopeBytes(item.envelope),
          envelopeDigest: digest
        });
      } else {
        embedded.push({ id: item.id, envelope: item.envelope, metadata: item.metadata });
      }
    }
    const converted = { ...record, attachmentRefs: refs, embeddedAttachments: embedded };
    delete converted.attachments;
    converted.approxBytes = snapshotApproxBytes(converted);
    return converted;
  }

  /* Garantiza resúmenes ligeros para todas las instantáneas y, si hay
     clave, convierte las antiguas que duplican la biblioteca. Listar
     sin clave solo lee registros ligeros salvo la primera vez tras
     actualizar (instantáneas test.105 sin resumen: se leen una vez
     para resumirlas; sin clave no se puede verificar la huella
     contra el índice si este aún no existe, y entonces lo dudoso se
     conserva incrustado hasta la próxima creación con clave). */
  async function ensureSnapshotIndex(dataKey) {
    const keys = await readKeys(SECURE_DATA);
    const snapshotIds = keys
      .filter(key => key.startsWith(AUTO_SNAPSHOT_PREFIX))
      .map(key => key.slice(AUTO_SNAPSHOT_PREFIX.length));
    const indexRecords = (await readRecordsByPrefix(SECURE_DATA, AUTO_SNAPSHOT_INDEX_PREFIX))
      .filter(record => record && typeof record.snapshotId === "string" && record.snapshotId &&
        record.id === AUTO_SNAPSHOT_INDEX_PREFIX + record.snapshotId);
    const indexById = new Map(indexRecords.map(record => [record.snapshotId, record]));
    const snapshotIdSet = new Set(snapshotIds);
    const orphans = indexRecords.filter(record => !snapshotIdSet.has(record.snapshotId));
    const missing = snapshotIds.filter(id => !indexById.has(id));
    const embeddedToConvert = dataKey
      ? indexRecords.filter(record => (record.embeddedCount || 0) > 0).map(record => record.snapshotId)
      : [];
    if (!missing.length && !orphans.length && !embeddedToConvert.length) {
      return [...indexById.values()].sort(compareSnapshotsDesc);
    }
    let attachmentIndexById = null;
    if (dataKey) {
      attachmentIndexById = (await ensureAttachmentMetaIndex(dataKey)).indexById;
    } else {
      const records = await readAttachmentIndexRecords().catch(() => []);
      attachmentIndexById = new Map(records.map(record => [record.attachmentId, record]));
    }
    const recordWrites = [], indexWrites = [];
    for (const id of [...new Set([...missing, ...embeddedToConvert])]) {
      const record = await readRecord(SECURE_DATA, AUTO_SNAPSHOT_PREFIX + id);
      if (!record?.snapshotId) continue;
      const converted = await convertSnapshotToReferences(record, attachmentIndexById);
      if (JSON.stringify(converted) !== JSON.stringify(record)) recordWrites.push(converted);
      const indexRecord = snapshotIndexRecord(converted);
      indexWrites.push(indexRecord);
      indexById.set(id, indexRecord);
    }
    await write(SECURE_DATA, store => {
      for (const record of recordWrites) store.put(record);
      for (const record of indexWrites) store.put(record);
      for (const record of orphans) {
        store.delete(record.id);
        indexById.delete(record.snapshotId);
      }
      return indexWrites.length;
    });
    return [...indexById.values()].sort(compareSnapshotsDesc);
  }

  async function listAutoSnapshots() {
    return (await ensureSnapshotIndex(null)).map(snapshotSummaryFromIndex);
  }

  async function deleteAutoSnapshot(id) {
    if (typeof id !== "string" || !id) throw new Error("Identificador de instantánea no válido.");
    await write(SECURE_DATA, store => {
      store.delete(AUTO_SNAPSHOT_PREFIX + id);
      store.delete(AUTO_SNAPSHOT_INDEX_PREFIX + id);
      return id;
    });
    return true;
  }

  /* Borrado total (test.106): elimina en una sola transacción todas
     las instantáneas, sus resúmenes, el índice ligero de adjuntos y
     el registro de cuarentena. La interfaz debe llamarla ANTES de
     borrar el registro de seguridad ("auth"): si otra pestaña
     bloquea después el deleteDatabase, ya no quedan instantáneas
     indescifrables con los datos antiguos. Si esta llamada falla,
     el borrado total debe abortarse sin tocar la contraseña
     maestra y avisar en español. */
  async function clearSnapshotAndIndexRecordsForWipe() {
    const keys = await readKeys(SECURE_DATA);
    const doomed = keys.filter(key =>
      key.startsWith(AUTO_SNAPSHOT_PREFIX) ||
      key.startsWith(AUTO_SNAPSHOT_INDEX_PREFIX) ||
      key.startsWith(ATTACHMENT_INDEX_PREFIX) ||
      key === QUARANTINE_ID);
    await write(SECURE_DATA, store => {
      for (const key of doomed) store.delete(key);
      return doomed.length;
    });
    return {
      deletedSnapshots: doomed.filter(key => key.startsWith(AUTO_SNAPSHOT_PREFIX)).length,
      deletedRecords: doomed.length
    };
  }

  // Huella barata del estado (versión de datos + referencias por
  // tamaño/huella de sobre) para no fotografiar dos veces lo mismo
  // sin descifrar ni leer adjuntos.
  function snapshotFingerprint(dataVersion, refs) {
    const parts = refs
      .map(ref => ref.id + ":" + (ref.envelopeBytes || 0) + ":" + (ref.envelopeDigest || "") + ":" + envelopeBytes(ref.metadata))
      .sort();
    return String(dataVersion) + "|" + parts.join(",");
  }

  async function createAutoSnapshot(dataKey, reason, options = {}) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    if (!AUTO_SNAPSHOT_REASONS.has(reason)) throw new Error("Motivo de instantánea no válido.");
    const [root, meta, existing] = await Promise.all([
      readRecord(SECURE_DATA, "root"),
      readRecord(SECURE_DATA, "meta"),
      ensureSnapshotIndex(dataKey)
    ]);
    if (!root?.envelope) throw new Error("Aún no hay datos guardados que fotografiar en una instantánea.");
    const dataVersion = Number.isSafeInteger(meta?.version) && meta.version >= 0 ? meta.version : 0;
    // Comprobar que el registro principal descifra con esta clave:
    // una instantánea de un registro dañado no serviría para recuperar.
    try {
      const data = await MiDiaCrypto.decryptJson(dataKey, root.envelope, "main-data", "root");
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Los datos descifrados no tienen un formato válido.");
    } catch (error) {
      const failure = new Error("No se ha creado la instantánea automática porque los datos principales no se pueden descifrar: " + quarantineReason(error));
      failure.code = "AUTO_SNAPSHOT_DATA_CORRUPT";
      throw failure;
    }
    // Referencias desde el índice ligero: ningún sobre de contenido
    // se lee para crear la instantánea, haya 2 o 72 PDF.
    const { items, failures, indexById } = await collectAttachmentMetadata(dataKey);
    await recordQuarantine(failures);
    const refs = items.map(item => {
      const indexRecord = indexById.get(item.id);
      return {
        id: item.id,
        metadata: indexRecord.metadata,
        envelopeBytes: indexRecord.envelopeBytes,
        envelopeDigest: indexRecord.envelopeDigest || ""
      };
    });
    const fingerprint = snapshotFingerprint(dataVersion, refs);
    if (!options.force && existing[0] && existing[0].fingerprint === fingerprint) {
      return { created: false, skipped: true, reason, snapshot: snapshotSummaryFromIndex(existing[0]), pruned: 0, totalSnapshots: existing.length };
    }
    const snapshotId = makeId();
    const createdAt = new Date().toISOString();
    const record = {
      id: AUTO_SNAPSHOT_PREFIX + snapshotId,
      snapshotId,
      seq: existing.reduce((max, old) => Math.max(max, Number.isSafeInteger(old.seq) ? old.seq : 0), 0) + 1,
      createdAt,
      reason,
      dataVersion,
      fingerprint,
      approxBytes: 0,
      dataEnvelope: root.envelope,
      attachmentRefs: refs,
      embeddedAttachments: [],
      quarantined: failures.map(failure => ({ kind: failure.kind, id: failure.id, reason: failure.reason }))
    };
    record.approxBytes = snapshotApproxBytes(record);
    // Rotación: conservar las más recientes hasta el límite de
    // cantidad y de espacio total; la nueva nunca se poda. Sin
    // duplicar la biblioteca, el límite que manda es la cantidad.
    const maxCount = Number.isSafeInteger(options.maxCount) && options.maxCount >= 1 ? options.maxCount : AUTO_SNAPSHOT_MAX_COUNT;
    const maxTotalBytes = Number.isSafeInteger(options.maxTotalBytes) && options.maxTotalBytes >= 1 ? options.maxTotalBytes : AUTO_SNAPSHOT_MAX_TOTAL_BYTES;
    const kept = [record];
    let keptBytes = record.approxBytes;
    const pruned = [];
    for (const old of existing) {
      if (kept.length < maxCount && keptBytes + (old.approxBytes || 0) <= maxTotalBytes) {
        kept.push(old);
        keptBytes += old.approxBytes || 0;
      } else {
        pruned.push(old);
      }
    }
    const persist = pruneIds => write(SECURE_DATA, store => {
      store.put(record);
      store.put(snapshotIndexRecord(record));
      for (const id of pruneIds) {
        store.delete(AUTO_SNAPSHOT_PREFIX + id);
        store.delete(AUTO_SNAPSHOT_INDEX_PREFIX + id);
      }
      return record.snapshotId;
    });
    try {
      await persist(pruned.map(old => old.snapshotId));
    } catch (error) {
      const quota = error?.name === "QuotaExceededError" || /almacenamiento .* está lleno|quota/i.test(error?.message || "");
      if (!quota) throw error;
      // Sin espacio: podar también las antiguas que se iban a
      // conservar y reintentar una sola vez antes de avisar.
      const extraPruned = kept.slice(1);
      if (extraPruned.length) {
        try {
          await persist([...pruned, ...extraPruned].map(old => old.snapshotId));
          return { created: true, skipped: false, reason, snapshot: snapshotSummary(record), pruned: pruned.length + extraPruned.length, totalSnapshots: 1, quotaPruned: true };
        } catch (retryError) {
          if (!(retryError?.name === "QuotaExceededError" || /almacenamiento .* está lleno|quota/i.test(retryError?.message || ""))) throw retryError;
        }
      }
      const failure = new Error("No se ha podido crear la instantánea automática porque el almacenamiento del dispositivo o del navegador está lleno. Libera espacio o elimina archivos que ya no necesites. Tus datos actuales no se han modificado, pero no hay una instantánea nueva de este momento.");
      failure.code = "AUTO_SNAPSHOT_QUOTA";
      throw failure;
    }
    return { created: true, skipped: false, reason, snapshot: snapshotSummary(record), pruned: pruned.length, totalSnapshots: kept.length };
  }

  async function readAutoSnapshotRecord(id) {
    if (typeof id !== "string" || !id) throw new Error("Identificador de instantánea no válido.");
    const record = await readRecord(SECURE_DATA, AUTO_SNAPSHOT_PREFIX + id);
    if (!record?.dataEnvelope) throw new Error("No se encuentra esa instantánea automática. Puede que se haya eliminado al rotar las copias internas.");
    return record;
  }

  // Descifra una instantánea en memoria con la forma de una copia
  // manual (para compartirla en Archivos vía security.js). Las
  // referencias se leen del dispositivo de una en una; las que ya no
  // estén o estén dañadas se excluyen declarándolas en
  // "excludedAttachments" y "quarantine", nunca en silencio. La
  // exportación a Archivos debe aplicar además el plan de copia
  // parcial declarada si el total supera 40 MB (backup97).
  /* Ids de PDF de Audiolibro según los datos DE LA INSTANTÁNEA (no
     los actuales): el plan parcial al exportarla debe clasificar
     con lo que la instantánea contiene (auditoría 4, seguridad E-1). */
  function snapshotAudiobookIds(data) {
    return (Array.isArray(data?.audiobooks) ? data.audiobooks : [])
      .map(book => book && book.attachmentId)
      .filter(id => typeof id === "string" && id);
  }

  /* Metadatos de los adjuntos de una instantánea (referencias +
     incrustados) sin leer ningún contenido: sirve para planificar
     la copia parcial declarada antes de compartirla a Archivos.
     Devuelve también audiobookAttachmentIds (de la instantánea) y
     missingAttachments (referenciados que ya no están en el
     dispositivo, detectados solo con las claves) para poder
     declararlos antes de generar el archivo. */
  async function getAutoSnapshotAttachmentMetadata(dataKey, id) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    await ensureSnapshotIndex(dataKey);
    const record = await readAutoSnapshotRecord(id);
    let data;
    try {
      data = await MiDiaCrypto.decryptJson(dataKey, record.dataEnvelope, "main-data", "root");
    } catch (error) {
      throw new Error("La instantánea no se puede descifrar: " + quarantineReason(error) + " No se ha modificado nada.");
    }
    const audiobookAttachmentIds = snapshotAudiobookIds(data);
    const audiobookSet = new Set(audiobookAttachmentIds);
    const liveIds = new Set(await readKeys(SECURE_ATTACHMENTS));
    const items = [], failures = [], missingAttachments = [];
    for (const item of snapshotEmbedded(record)) {
      try {
        const meta = await MiDiaCrypto.decryptJson(dataKey, item.metadata, "attachment-meta", item.id);
        items.push({ id: item.id, ...meta, isAudiobook: audiobookSet.has(item.id), missing: false });
      } catch (error) {
        failures.push({ kind: "attachment", id: item.id, reason: quarantineReason(error) });
      }
    }
    for (const ref of snapshotRefs(record)) {
      const missing = !liveIds.has(ref.id);
      try {
        const meta = await MiDiaCrypto.decryptJson(dataKey, ref.metadata, "attachment-meta", ref.id);
        const entry = { id: ref.id, ...meta, isAudiobook: audiobookSet.has(ref.id), missing };
        items.push(entry);
        if (missing) missingAttachments.push({
          id: ref.id, documentId: meta.documentId || "", name: meta.name || "archivo",
          size: Number.isSafeInteger(meta.size) && meta.size >= 0 ? meta.size : 0,
          isAudiobook: audiobookSet.has(ref.id),
          reason: "ya no está en este dispositivo (la instantánea no duplica los archivos)"
        });
      } catch (error) {
        failures.push({ kind: "attachment", id: ref.id, reason: quarantineReason(error) });
        if (missing) missingAttachments.push({
          id: ref.id, documentId: "", name: "archivo", size: 0,
          isAudiobook: audiobookSet.has(ref.id),
          reason: "ya no está en este dispositivo (la instantánea no duplica los archivos)"
        });
      }
    }
    return { items, quarantined: failures, missingAttachments,
      audiobookAttachmentIds, snapshot: snapshotSummary(record) };
  }

  async function getAutoSnapshotPayload(dataKey, id, options = {}) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    await ensureSnapshotIndex(dataKey);
    const record = await readAutoSnapshotRecord(id);
    let data;
    try {
      data = await MiDiaCrypto.decryptJson(dataKey, record.dataEnvelope, "main-data", "root");
    } catch (error) {
      throw new Error("La instantánea no se puede descifrar: " + quarantineReason(error) + " No se ha modificado nada.");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("La instantánea no contiene datos válidos. No se ha modificado nada.");
    const audiobookAttachmentIds = snapshotAudiobookIds(data);
    const audiobookSet = new Set(audiobookAttachmentIds);
    const attachments = [], quarantined = [...(record.quarantined || [])], excludedAttachments = [];
    /* Copia parcial declarada al compartir: si quien llama planificó
       con getAutoSnapshotAttachmentMetadata + planPartialBackup,
       solo se leen/descifran los incluidos; el resto se declara con
       nombre/tamaño/documento para que la declaración dentro del
       archivo exportado sea completa. Sin plan, se acota igualmente
       a 5.000 adjuntos declarando el exceso (E-7). */
    const includedIds = Array.isArray(options?.includedAttachmentIds)
      ? new Set(options.includedAttachmentIds)
      : null;
    const maxAttachments = Number.isSafeInteger(options?.maxAttachments) &&
      options.maxAttachments > 0 ? options.maxAttachments : 5000;
    const plannedOut = itemId => includedIds && !includedIds.has(itemId);
    const overCount = () => attachments.length >= maxAttachments;
    const describeExcluded = async (itemId, metadataEnvelope, reason) => {
      let meta = null;
      try {
        meta = await MiDiaCrypto.decryptJson(dataKey, metadataEnvelope, "attachment-meta", itemId);
      } catch {}
      return {
        id: itemId,
        documentId: meta?.documentId || "",
        name: meta?.name || "archivo",
        size: Number.isSafeInteger(meta?.size) && meta.size >= 0 ? meta.size : 0,
        isAudiobook: audiobookSet.has(itemId),
        reason
      };
    };
    const pushDecrypted = async (itemId, envelope, metadataEnvelope) => {
      const [bytes, meta] = await Promise.all([
        MiDiaCrypto.decryptBytes(dataKey, envelope, "attachment-bytes", itemId),
        MiDiaCrypto.decryptJson(dataKey, metadataEnvelope, "attachment-meta", itemId)
      ]);
      attachments.push({
        id: itemId,
        documentId: meta.documentId,
        name: meta.name || "archivo",
        type: meta.type || "application/octet-stream",
        size: bytes.byteLength,
        createdAt: meta.createdAt || record.createdAt,
        data: MiDiaCrypto.toBase64(bytes)
      });
    };
    for (const item of snapshotEmbedded(record)) {
      if (plannedOut(item.id) || overCount()) {
        excludedAttachments.push(await describeExcluded(item.id, item.metadata,
          plannedOut(item.id) ? "fuera de la copia parcial declarada"
            : "adjunto fuera del límite de " + maxAttachments + " archivos por copia"));
        continue;
      }
      try {
        await pushDecrypted(item.id, item.envelope, item.metadata);
      } catch (error) {
        quarantined.push({ kind: "attachment", id: item.id, reason: quarantineReason(error) });
        excludedAttachments.push(await describeExcluded(item.id, item.metadata, "dañado"));
      }
    }
    for (const ref of snapshotRefs(record)) {
      if (plannedOut(ref.id) || overCount()) {
        excludedAttachments.push(await describeExcluded(ref.id, ref.metadata,
          plannedOut(ref.id) ? "fuera de la copia parcial declarada"
            : "adjunto fuera del límite de " + maxAttachments + " archivos por copia"));
        continue;
      }
      const live = await readRecord(SECURE_ATTACHMENTS, ref.id);
      if (!live) {
        excludedAttachments.push(await describeExcluded(ref.id, ref.metadata,
          "ya no está en este dispositivo (la instantánea no duplica los archivos)"));
        continue;
      }
      try {
        await pushDecrypted(ref.id, live.envelope, ref.metadata);
      } catch (error) {
        quarantined.push({ kind: "attachment", id: ref.id, reason: quarantineReason(error) });
        excludedAttachments.push(await describeExcluded(ref.id, ref.metadata, "dañado"));
        await setAttachmentIndexDamaged(ref.id, true, quarantineReason(error));
      }
    }
    return {
      app: "Mi Todo",
      formatVersion: 3,
      exportedAt: record.createdAt,
      snapshot: snapshotSummary(record),
      data,
      attachments,
      quarantine: quarantined,
      excludedAttachments,
      audiobookAttachmentIds,
      partial: excludedAttachments.length > 0
    };
  }

  // Restaura una instantánea en una sola transacción: datos de la
  // instantánea, metadatos de los adjuntos referenciados que sigan
  // en el dispositivo (su contenido no se toca: la instantánea no lo
  // duplicaba) y sobres incrustados de instantáneas antiguas cuyo
  // adjunto ya no estaba. Los adjuntos añadidos después de la
  // instantánea se conservan y se declaran en keptAttachmentCount;
  // los referenciados que ya no estén se declaran en
  // missingAttachments; si el contenido de un referenciado cambió
  // desde la instantánea (huella distinta), se conserva el actual y
  // se declara en changedAttachments. Antes de tocar nada se
  // verifica que el registro principal descifra. La versión de
  // datos avanza para que otras pestañas no pisen la restauración
  // (B-02). Quien llama debe crear antes una instantánea
  // "antes-de-restaurar" si la sesión está sana.
  async function restoreAutoSnapshot(dataKey, id) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    await ensureSnapshotIndex(dataKey);
    const record = await readAutoSnapshotRecord(id);
    let data;
    try {
      data = await MiDiaCrypto.decryptJson(dataKey, record.dataEnvelope, "main-data", "root");
    } catch (error) {
      throw new Error("La instantánea no se puede descifrar: " + quarantineReason(error) + " No se ha restaurado nada y tus datos actuales no se han tocado.");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("La instantánea no contiene datos válidos. No se ha restaurado nada y tus datos actuales no se han tocado.");
    }
    const { indexById } = await ensureAttachmentMetaIndex(dataKey);
    const liveIds = new Set(await readKeys(SECURE_ATTACHMENTS));
    const failures = [], missingAttachments = [], changedAttachments = [];
    const indexWrites = [], embeddedWrites = [];
    let presentRefs = 0;
    for (const ref of snapshotRefs(record)) {
      if (!liveIds.has(ref.id)) {
        missingAttachments.push(ref.id);
        continue;
      }
      const currentIndex = indexById.get(ref.id);
      if (ref.envelopeDigest && currentIndex?.envelopeDigest &&
          ref.envelopeDigest !== currentIndex.envelopeDigest) {
        changedAttachments.push(ref.id);
        presentRefs++;
        continue;
      }
      try {
        await MiDiaCrypto.decryptJson(dataKey, ref.metadata, "attachment-meta", ref.id);
      } catch (error) {
        failures.push({ kind: "attachment", id: ref.id, reason: quarantineReason(error) });
        continue;
      }
      presentRefs++;
      indexWrites.push({
        id: attachmentIndexId(ref.id),
        attachmentId: ref.id,
        metadata: ref.metadata,
        envelopeBytes: currentIndex?.envelopeBytes ?? ref.envelopeBytes ?? 0,
        envelopeDigest: currentIndex?.envelopeDigest || ref.envelopeDigest || "",
        updatedAt: new Date().toISOString()
      });
    }
    for (const item of snapshotEmbedded(record)) {
      try {
        // Validación secuencial: un sobre cada vez, sin acumular bytes.
        await MiDiaCrypto.decryptBytes(dataKey, item.envelope, "attachment-bytes", item.id);
        await MiDiaCrypto.decryptJson(dataKey, item.metadata, "attachment-meta", item.id);
        embeddedWrites.push({
          record: { id: item.id, envelope: item.envelope, metadata: item.metadata },
          indexRecord: await makeAttachmentIndexRecord(item.id, item.metadata, item.envelope)
        });
      } catch (error) {
        failures.push({ kind: "attachment", id: item.id, reason: quarantineReason(error) });
      }
    }
    const restoredIds = new Set([
      ...snapshotRefs(record).map(ref => ref.id),
      ...embeddedWrites.map(item => item.record.id)
    ]);
    const keptIds = [...liveIds].filter(liveId => !restoredIds.has(liveId));
    const currentMeta = await getDataMeta();
    const nextVersion = (currentMeta?.version || 0) + 1;
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction([SECURE_DATA, SECURE_ATTACHMENTS], "readwrite");
      const now = new Date().toISOString();
      const dataStore = tx.objectStore(SECURE_DATA);
      dataStore.put({ id: "root", envelope: record.dataEnvelope, updatedAt: now });
      dataStore.put({ id: "meta", version: nextVersion, updatedAt: now });
      for (const indexRecord of indexWrites) dataStore.put(indexRecord);
      const store = tx.objectStore(SECURE_ATTACHMENTS);
      for (const item of embeddedWrites) {
        store.put(item.record);
        dataStore.put(item.indexRecord);
      }
      tx.oncomplete = resolve;
      tx.onerror = () => reject(storageError(tx.error, "No se pudo restaurar la instantánea. Tus datos actuales se mantienen."));
      tx.onabort = () => reject(storageError(tx.error, "La restauración de la instantánea se canceló sin sustituir los datos."));
    });
    await recordQuarantine(failures);
    return {
      snapshotId: record.snapshotId,
      createdAt: record.createdAt,
      attachmentCount: presentRefs + embeddedWrites.length,
      embeddedRestoredCount: embeddedWrites.length,
      keptAttachmentCount: keptIds.length,
      keptAttachmentIds: keptIds,
      missingAttachments,
      changedAttachments,
      quarantined: failures,
      version: nextVersion
    };
  }

  window.MiDiaStorage = Object.freeze({
    getStorageStatus, requestStoragePersistence,
    saveEncryptedData, getEncryptedData, getDataMeta, saveSecurityConfig, getSecurityConfig, getSecurityLockout, saveSecurityLockout,
    saveEncryptedAttachment, getEncryptedAttachment, listEncryptedAttachments,
    getAllEncryptedAttachments, getAllEncryptedAttachmentsWithReport, getEncryptedAttachmentsByIds, listAllEncryptedAttachments, updateEncryptedAttachmentMetadata, getAttachmentMetadata, ensureAttachmentMetaIndex, deleteEncryptedAttachment, deleteEncryptedDocumentAttachments, clearEncryptedAttachments, migrateEncryptedAttachmentMetadata, replaceEncryptedSnapshot, indexEncryptedAttachment,
    getPrivateVaultConfig, savePrivateVaultConfig, listPrivateVaultEntries, savePrivateVaultEntry, deletePrivateVaultEntry, getPrivateVaultSnapshot, replacePrivateVaultSnapshot,
    getQuarantine,
    createAutoSnapshot, listAutoSnapshots, deleteAutoSnapshot, getAutoSnapshotPayload, getAutoSnapshotAttachmentMetadata, restoreAutoSnapshot, clearSnapshotAndIndexRecordsForWipe,
    AUTO_SNAPSHOT_MAX_COUNT, AUTO_SNAPSHOT_MAX_TOTAL_BYTES
  });

  // API temporal y de solo lectura/limpieza, utilizada únicamente al migrar.
  window.MiDiaMigrationStorage = Object.freeze({ getAllAttachments, clearLegacyAttachments });
})();
