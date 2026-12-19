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
      const full = new Error("El almacenamiento del iPhone o del navegador está lleno. Libera espacio o elimina archivos que ya no necesites y vuelve a intentarlo. No cierres la aplicación mientras se recupera.");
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
    const [attachments, vaultRows] = await Promise.all([
      readAll(SECURE_ATTACHMENTS).catch(() => []),
      readAll(PRIVATE_VAULT).catch(() => [])
    ]);
    const attachmentIds = new Set(attachments.map(row => row.id));
    const vaultIds = new Set(vaultRows.map(row => row.id));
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
    await write(SECURE_ATTACHMENTS, store => store.put({ id, envelope, metadata }));
    return { id, documentId: normalizedDocumentId, createdAt, name, type, size: bytes.byteLength };
  }

  async function getEncryptedAttachment(dataKey, id) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const db = await openDatabase(), tx = db.transaction(SECURE_ATTACHMENTS, "readonly");
    const record = await read(tx.objectStore(SECURE_ATTACHMENTS).get(id));
    if (!record) return null;
    let bytes, meta;
    try {
      [bytes, meta] = await Promise.all([
        MiDiaCrypto.decryptBytes(dataKey, record.envelope, "attachment-bytes", id),
        MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", id)
      ]);
    } catch (error) {
      // B-07: un adjunto concreto dañado se aparta en cuarentena y el
      // error se muestra; el resto de adjuntos no se ve afectado.
      await recordQuarantine([{ kind: "attachment", id, reason: quarantineReason(error) }]);
      throw quarantinedError("attachment", error);
    }
    await clearQuarantine("attachment", [id]);
    return { id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt, blob: new Blob([bytes], { type: meta.type || "application/octet-stream" }) };
  }

  // B-07: los listados apartan en cuarentena los registros que no se
  // pueden descifrar y devuelven el resto; nunca lanzan por un solo
  // registro dañado. La interfaz consulta getQuarantine() para avisar.
  async function listEncryptedAttachments(dataKey, documentId) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const rows = await readAll(SECURE_ATTACHMENTS);
    const items = [], failures = [], healed = [];
    for (const record of rows) {
      try {
        const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
        healed.push(record.id);
        const item = { id: record.id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt };
        if (item.documentId === documentId) items.push(item);
      } catch (error) {
        failures.push({ kind: "attachment", id: record.id, reason: quarantineReason(error) });
      }
    }
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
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
    const db = await openDatabase(), tx = db.transaction(SECURE_ATTACHMENTS, "readonly");
    const record = await read(tx.objectStore(SECURE_ATTACHMENTS).get(id));
    if (!record) throw new Error("No se encuentra el archivo adjunto.");
    let current;
    try {
      current = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", id);
    } catch (error) {
      await recordQuarantine([{ kind: "attachment", id, reason: quarantineReason(error) }]);
      throw quarantinedError("attachment", error);
    }
    const updated = { ...current, ...patch };
    const metadata = await MiDiaCrypto.encryptJson(dataKey, updated, "attachment-meta", id);
    await write(SECURE_ATTACHMENTS, store => store.put({ id, envelope: record.envelope, metadata }));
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
    await write(SECURE_ATTACHMENTS, store => store.delete(id));
    await clearQuarantine("attachment", [id]);
  }

  async function clearEncryptedAttachments() {
    await write(SECURE_ATTACHMENTS, store => store.clear());
    const entries = await readQuarantineEntries().catch(() => []);
    await writeQuarantineEntries(entries.filter(entry => entry.kind !== "attachment")).catch(() => {});
    return true;
  }

  async function deleteEncryptedDocumentAttachments(dataKey, documentId) {
    if (!window.MiDiaCrypto || !dataKey || !documentId) throw new Error("No se pudo identificar el documento.");
    const rows = await readAll(SECURE_ATTACHMENTS);
    const matches = [], failures = [];
    for (const record of rows) {
      try {
        const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
        if ((meta.documentId || record.documentId) === documentId) matches.push(record.id);
      } catch (error) {
        // B-07: sin metadatos legibles no se puede saber a qué documento
        // pertenece; se aparta en cuarentena y NO se borra a ciegas.
        failures.push({ kind: "attachment", id: record.id, reason: quarantineReason(error) });
      }
    }
    await recordQuarantine(failures);
    if (!matches.length) return 0;
    await write(SECURE_ATTACHMENTS, store => { for (const id of matches) store.delete(id); return matches.length; });
    await clearQuarantine("attachment", matches);
    return matches.length;
  }

  async function listAllEncryptedAttachments(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const rows = await readAll(SECURE_ATTACHMENTS);
    const items = [], failures = [], healed = [];
    // Los metadatos también se descifran en serie para evitar ráfagas de trabajo criptográfico.
    // B-07: un registro dañado va a cuarentena y el listado sigue con el resto.
    for (const record of rows) {
      try {
        const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
        healed.push(record.id);
        items.push({ id: record.id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt });
      } catch (error) {
        failures.push({ kind: "attachment", id: record.id, reason: quarantineReason(error) });
      }
    }
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    return items;
  }

  // B-07: la copia de seguridad ya no aborta por un adjunto dañado: se
  // excluye, queda registrado en cuarentena y la interfaz lo declara
  // en la propia copia (ver exportEncryptedBackup en security.js).
  async function getAllEncryptedAttachments(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const rows = await readAll(SECURE_ATTACHMENTS);
    const items = [], failures = [], healed = [];
    // Descifrar secuencialmente reduce los picos de memoria al crear copias grandes en iPhone.
    for (const record of rows) {
      try {
        const [bytes, meta] = await Promise.all([
          MiDiaCrypto.decryptBytes(dataKey, record.envelope, "attachment-bytes", record.id),
          MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id)
        ]);
        healed.push(record.id);
        items.push({ id: record.id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt, blob: new Blob([bytes], { type: meta.type || "application/octet-stream" }) });
      } catch (error) {
        failures.push({ kind: "attachment", id: record.id, reason: quarantineReason(error) });
      }
    }
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    return items;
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
  async function migrateEncryptedAttachmentMetadata(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const rows = await readAll(SECURE_ATTACHMENTS);
    const updates = [], failures = [], healed = [];
    for (const record of rows) {
      try {
        const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
        const documentId = meta.documentId || record.documentId;
        const createdAt = meta.createdAt || record.createdAt || new Date().toISOString();
        if (!documentId) throw new Error("Un archivo cifrado no tiene documento asociado; no se ha modificado.");
        healed.push(record.id);
        if (record.documentId || record.createdAt || !meta.documentId || !meta.createdAt) {
          const metadata = await MiDiaCrypto.encryptJson(dataKey, { ...meta, documentId, createdAt }, "attachment-meta", record.id);
          updates.push({ id: record.id, envelope: record.envelope, metadata });
        }
      } catch (error) {
        failures.push({ kind: "attachment", id: record.id, reason: quarantineReason(error) });
      }
    }
    if (updates.length) {
      await write(SECURE_ATTACHMENTS, store => { for (const record of updates) store.put(record); return updates.length; });
    }
    await recordQuarantine(failures);
    await clearQuarantine("attachment", healed);
    return updates.length;
  }

  async function replaceEncryptedSnapshot(dataKey, value, attachments) {
    if (!window.MiDiaCrypto || !dataKey || !value || typeof value !== "object" || Array.isArray(value) ||
        !Array.isArray(attachments) || attachments.length > 5000) {
      throw new Error("La copia cifrada no es válida.");
    }
    const attachmentIds = new Map();
    for (const item of attachments) {
      if (!item || typeof item.id !== "string" || !item.id || attachmentIds.has(item.id)) {
        throw new Error("La copia contiene identificadores de adjunto inválidos o duplicados.");
      }
      attachmentIds.set(item.id, item.documentId);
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
    const prepared = [];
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
    }
    const db = await openDatabase();
    // B-02 (test.103): la restauración también avanza la versión, para
    // que las demás pestañas no pisen la copia restaurada sin avisar.
    const currentMeta = await getDataMeta();
    const nextVersion = (currentMeta?.version || 0) + 1;
    await new Promise((resolve, reject) => {
      const tx = db.transaction([SECURE_DATA, SECURE_ATTACHMENTS], "readwrite");
      tx.objectStore(SECURE_DATA).put({ id: "root", envelope: dataEnvelope, updatedAt: new Date().toISOString() });
      tx.objectStore(SECURE_DATA).put({ id: "meta", version: nextVersion, updatedAt: new Date().toISOString() });
      const store = tx.objectStore(SECURE_ATTACHMENTS);
      store.clear();
      for (const record of prepared) store.put(record);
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
    // Los adjuntos anteriores ya no existen: sus marcas de cuarentena caducan.
    const quarantineEntries = await readQuarantineEntries().catch(() => []);
    await writeQuarantineEntries(quarantineEntries.filter(entry => entry.kind !== "attachment")).catch(() => {});
    return { attachmentCount: prepared.length, version: nextVersion };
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
     Una instantánea guarda los sobres cifrados tal cual (el registro
     principal y los adjuntos sanos): mismo cifrado AES-GCM y misma
     clave de datos que protege la app, sin duplicar nada en claro y
     sin necesitar la contraseña maestra en cada guardado. Para
     sacarla a Archivos se descifra en memoria y se vuelve a cifrar
     como copia manual con contraseña (security.js,
     exportAutoSnapshotBackup), que la interfaz comparte con la hoja
     de compartir de iOS tras un toque de la persona.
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
  const AUTO_SNAPSHOT_MAX_COUNT = 5;
  const AUTO_SNAPSHOT_MAX_TOTAL_BYTES = 50 * 1024 * 1024;
  const AUTO_SNAPSHOT_REASONS = new Set(["apertura", "guardado", "antes-de-restaurar", "manual"]);

  function envelopeBytes(envelope) {
    return typeof envelope?.ciphertext === "string" ? envelope.ciphertext.length : 0;
  }

  function snapshotSummary(record) {
    return {
      id: record.snapshotId,
      createdAt: record.createdAt,
      reason: record.reason,
      dataVersion: record.dataVersion,
      attachmentCount: Array.isArray(record.attachments) ? record.attachments.length : 0,
      quarantinedCount: Array.isArray(record.quarantined) ? record.quarantined.length : 0,
      approxBytes: record.approxBytes || 0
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

  async function readAutoSnapshotRecords() {
    const rows = await readAll(SECURE_DATA);
    return rows
      .filter(row => typeof row.id === "string" && row.id.startsWith(AUTO_SNAPSHOT_PREFIX) && row.snapshotId)
      .sort(compareSnapshotsDesc);
  }

  async function listAutoSnapshots() {
    return (await readAutoSnapshotRecords()).map(snapshotSummary);
  }

  async function deleteAutoSnapshot(id) {
    if (typeof id !== "string" || !id) throw new Error("Identificador de instantánea no válido.");
    await write(SECURE_DATA, store => store.delete(AUTO_SNAPSHOT_PREFIX + id));
    return true;
  }

  // Huella barata del estado (versión de datos + adjuntos por tamaño
  // de sobre) para no fotografiar dos veces lo mismo sin descifrar.
  function snapshotFingerprint(dataVersion, attachmentRows) {
    const parts = attachmentRows
      .map(row => row.id + ":" + envelopeBytes(row.envelope) + ":" + envelopeBytes(row.metadata))
      .sort();
    return String(dataVersion) + "|" + parts.join(",");
  }

  async function createAutoSnapshot(dataKey, reason, options = {}) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    if (!AUTO_SNAPSHOT_REASONS.has(reason)) throw new Error("Motivo de instantánea no válido.");
    const rows = await readAll(SECURE_DATA);
    const root = rows.find(row => row.id === "root");
    if (!root?.envelope) throw new Error("Aún no hay datos guardados que fotografiar en una instantánea.");
    const meta = rows.find(row => row.id === "meta");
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
    const attachmentRows = await readAll(SECURE_ATTACHMENTS);
    const healthy = [], failures = [];
    for (const record of attachmentRows) {
      try {
        await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
        healthy.push({ id: record.id, envelope: record.envelope, metadata: record.metadata });
      } catch (error) {
        failures.push({ kind: "attachment", id: record.id, reason: quarantineReason(error) });
      }
    }
    await recordQuarantine(failures);
    const fingerprint = snapshotFingerprint(dataVersion, healthy);
    const existing = rows
      .filter(row => typeof row.id === "string" && row.id.startsWith(AUTO_SNAPSHOT_PREFIX) && row.snapshotId)
      .sort(compareSnapshotsDesc);
    if (!options.force && existing[0] && existing[0].fingerprint === fingerprint) {
      return { created: false, skipped: true, reason, snapshot: snapshotSummary(existing[0]), pruned: 0, totalSnapshots: existing.length };
    }
    const snapshotId = makeId();
    const createdAt = new Date().toISOString();
    const approxBytes = envelopeBytes(root.envelope) +
      healthy.reduce((sum, item) => sum + envelopeBytes(item.envelope) + envelopeBytes(item.metadata), 0);
    const record = {
      id: AUTO_SNAPSHOT_PREFIX + snapshotId,
      snapshotId,
      seq: existing.reduce((max, old) => Math.max(max, Number.isSafeInteger(old.seq) ? old.seq : 0), 0) + 1,
      createdAt,
      reason,
      dataVersion,
      fingerprint,
      approxBytes,
      dataEnvelope: root.envelope,
      attachments: healthy,
      quarantined: failures.map(failure => ({ kind: failure.kind, id: failure.id, reason: failure.reason }))
    };
    // Rotación: conservar las más recientes hasta el límite de
    // cantidad y de espacio total; la nueva nunca se poda.
    const maxCount = Number.isSafeInteger(options.maxCount) && options.maxCount >= 1 ? options.maxCount : AUTO_SNAPSHOT_MAX_COUNT;
    const maxTotalBytes = Number.isSafeInteger(options.maxTotalBytes) && options.maxTotalBytes >= 1 ? options.maxTotalBytes : AUTO_SNAPSHOT_MAX_TOTAL_BYTES;
    const kept = [record];
    let keptBytes = approxBytes;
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
      for (const id of pruneIds) store.delete(id);
      return record.snapshotId;
    });
    try {
      await persist(pruned.map(old => old.id));
    } catch (error) {
      const quota = error?.name === "QuotaExceededError" || /almacenamiento .* está lleno|quota/i.test(error?.message || "");
      if (!quota) throw error;
      // Sin espacio: podar también las antiguas que se iban a
      // conservar y reintentar una sola vez antes de avisar.
      const extraPruned = kept.slice(1);
      if (extraPruned.length) {
        try {
          await persist([...pruned, ...extraPruned].map(old => old.id));
          return { created: true, skipped: false, reason, snapshot: snapshotSummary(record), pruned: pruned.length + extraPruned.length, totalSnapshots: 1, quotaPruned: true };
        } catch (retryError) {
          if (!(retryError?.name === "QuotaExceededError" || /almacenamiento .* está lleno|quota/i.test(retryError?.message || ""))) throw retryError;
        }
      }
      const failure = new Error("No se ha podido crear la instantánea automática porque el almacenamiento del iPhone o del navegador está lleno. Libera espacio o elimina archivos que ya no necesites. Tus datos actuales no se han modificado, pero no hay una instantánea nueva de este momento.");
      failure.code = "AUTO_SNAPSHOT_QUOTA";
      throw failure;
    }
    return { created: true, skipped: false, reason, snapshot: snapshotSummary(record), pruned: pruned.length, totalSnapshots: kept.length };
  }

  async function readAutoSnapshotRecord(id) {
    if (typeof id !== "string" || !id) throw new Error("Identificador de instantánea no válido.");
    const db = await openDatabase(), tx = db.transaction(SECURE_DATA, "readonly");
    const record = await read(tx.objectStore(SECURE_DATA).get(AUTO_SNAPSHOT_PREFIX + id));
    if (!record?.dataEnvelope) throw new Error("No se encuentra esa instantánea automática. Puede que se haya eliminado al rotar las copias internas.");
    return record;
  }

  // Descifra una instantánea en memoria con la forma de una copia
  // manual (para compartirla en Archivos vía security.js). Los
  // adjuntos dañados se excluyen declarándolos en "quarantine".
  async function getAutoSnapshotPayload(dataKey, id) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const record = await readAutoSnapshotRecord(id);
    let data;
    try {
      data = await MiDiaCrypto.decryptJson(dataKey, record.dataEnvelope, "main-data", "root");
    } catch (error) {
      throw new Error("La instantánea no se puede descifrar: " + quarantineReason(error) + " No se ha modificado nada.");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("La instantánea no contiene datos válidos. No se ha modificado nada.");
    const attachments = [], quarantined = [...(record.quarantined || [])];
    for (const item of record.attachments || []) {
      try {
        const [bytes, meta] = await Promise.all([
          MiDiaCrypto.decryptBytes(dataKey, item.envelope, "attachment-bytes", item.id),
          MiDiaCrypto.decryptJson(dataKey, item.metadata, "attachment-meta", item.id)
        ]);
        attachments.push({
          id: item.id,
          documentId: meta.documentId,
          name: meta.name || "archivo",
          type: meta.type || "application/octet-stream",
          size: bytes.byteLength,
          createdAt: meta.createdAt || record.createdAt,
          data: MiDiaCrypto.toBase64(bytes)
        });
      } catch (error) {
        quarantined.push({ kind: "attachment", id: item.id, reason: quarantineReason(error) });
      }
    }
    return {
      app: "Mi Todo",
      formatVersion: 3,
      exportedAt: record.createdAt,
      snapshot: snapshotSummary(record),
      data,
      attachments,
      quarantine: quarantined
    };
  }

  // Restaura una instantánea sustituyendo datos y adjuntos en una
  // sola transacción. Antes de tocar nada se verifica que el
  // registro principal descifra; los adjuntos dañados de la
  // instantánea se excluyen declarándolos, nunca en silencio. La
  // versión de datos avanza para que otras pestañas no pisen la
  // restauración (B-02). Quien llama debe crear antes una
  // instantánea "antes-de-restaurar" si la sesión está sana.
  async function restoreAutoSnapshot(dataKey, id) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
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
    const healthy = [], failures = [];
    for (const item of record.attachments || []) {
      try {
        await MiDiaCrypto.decryptBytes(dataKey, item.envelope, "attachment-bytes", item.id);
        await MiDiaCrypto.decryptJson(dataKey, item.metadata, "attachment-meta", item.id);
        healthy.push(item);
      } catch (error) {
        failures.push({ kind: "attachment", id: item.id, reason: quarantineReason(error) });
      }
    }
    const currentMeta = await getDataMeta();
    const nextVersion = (currentMeta?.version || 0) + 1;
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction([SECURE_DATA, SECURE_ATTACHMENTS], "readwrite");
      const now = new Date().toISOString();
      tx.objectStore(SECURE_DATA).put({ id: "root", envelope: record.dataEnvelope, updatedAt: now });
      tx.objectStore(SECURE_DATA).put({ id: "meta", version: nextVersion, updatedAt: now });
      const store = tx.objectStore(SECURE_ATTACHMENTS);
      store.clear();
      for (const item of healthy) store.put({ id: item.id, envelope: item.envelope, metadata: item.metadata });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(storageError(tx.error, "No se pudo restaurar la instantánea. Tus datos actuales se mantienen."));
      tx.onabort = () => reject(storageError(tx.error, "La restauración de la instantánea se canceló sin sustituir los datos."));
    });
    // Las marcas de cuarentena de adjuntos ya no corresponden a los
    // registros restaurados; los excluidos se declaran en el resultado.
    const quarantineEntries = await readQuarantineEntries().catch(() => []);
    await writeQuarantineEntries(quarantineEntries.filter(entry => entry.kind !== "attachment")).catch(() => {});
    return {
      snapshotId: record.snapshotId,
      createdAt: record.createdAt,
      attachmentCount: healthy.length,
      quarantined: failures,
      version: nextVersion
    };
  }

  window.MiDiaStorage = Object.freeze({
    getStorageStatus, requestStoragePersistence,
    saveEncryptedData, getEncryptedData, getDataMeta, saveSecurityConfig, getSecurityConfig, getSecurityLockout, saveSecurityLockout,
    saveEncryptedAttachment, getEncryptedAttachment, listEncryptedAttachments,
    getAllEncryptedAttachments, getAllEncryptedAttachmentsWithReport, listAllEncryptedAttachments, updateEncryptedAttachmentMetadata, deleteEncryptedAttachment, deleteEncryptedDocumentAttachments, clearEncryptedAttachments, migrateEncryptedAttachmentMetadata, replaceEncryptedSnapshot,
    getPrivateVaultConfig, savePrivateVaultConfig, listPrivateVaultEntries, savePrivateVaultEntry, deletePrivateVaultEntry, getPrivateVaultSnapshot, replacePrivateVaultSnapshot,
    getQuarantine,
    createAutoSnapshot, listAutoSnapshots, deleteAutoSnapshot, getAutoSnapshotPayload, restoreAutoSnapshot,
    AUTO_SNAPSHOT_MAX_COUNT, AUTO_SNAPSHOT_MAX_TOTAL_BYTES
  });

  // API temporal y de solo lectura/limpieza, utilizada únicamente al migrar.
  window.MiDiaMigrationStorage = Object.freeze({ getAllAttachments, clearLegacyAttachments });
})();
