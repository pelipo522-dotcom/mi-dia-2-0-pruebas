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
      return new Error("El almacenamiento del iPhone o del navegador está lleno. Libera espacio o elimina archivos que ya no necesites y vuelve a intentarlo. No cierres la aplicación mientras se recupera.");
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
  // store security (registro "lockout-master" o "lockout-vault") para que
  // recargar la página no los anule. No contienen contraseñas, claves ni
  // datos personales: solo contadores y marcas de tiempo.
  async function getSecurityLockout(scope) {
    if (scope !== "master" && scope !== "vault") throw new Error("Ámbito de bloqueo no válido.");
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
    if (scope !== "master" && scope !== "vault") throw new Error("Ámbito de bloqueo no válido.");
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
    const [bytes, meta] = await Promise.all([
      MiDiaCrypto.decryptBytes(dataKey, record.envelope, "attachment-bytes", id),
      MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", id)
    ]);
    return { id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt, blob: new Blob([bytes], { type: meta.type || "application/octet-stream" }) };
  }

  async function listEncryptedAttachments(dataKey, documentId) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const db = await openDatabase(), tx = db.transaction(SECURE_ATTACHMENTS, "readonly");
    const rows = await read(tx.objectStore(SECURE_ATTACHMENTS).getAll());
    const items = [];
    for (const record of rows) {
      const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
      const item = { id: record.id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt };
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
    const db = await openDatabase(), tx = db.transaction(SECURE_ATTACHMENTS, "readonly");
    const record = await read(tx.objectStore(SECURE_ATTACHMENTS).get(id));
    if (!record) throw new Error("No se encuentra el archivo adjunto.");
    const current = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", id);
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

  async function deleteEncryptedAttachment(id) { await write(SECURE_ATTACHMENTS, store => store.delete(id)); }

  async function clearEncryptedAttachments() { await write(SECURE_ATTACHMENTS, store => store.clear()); return true; }

  async function deleteEncryptedDocumentAttachments(dataKey, documentId) {
    if (!window.MiDiaCrypto || !dataKey || !documentId) throw new Error("No se pudo identificar el documento.");
    const db = await openDatabase(), tx = db.transaction(SECURE_ATTACHMENTS, "readonly");
    const rows = await read(tx.objectStore(SECURE_ATTACHMENTS).getAll());
    const matches = [];
    for (const record of rows) {
      const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
      if ((meta.documentId || record.documentId) === documentId) matches.push(record.id);
    }
    if (!matches.length) return 0;
    await write(SECURE_ATTACHMENTS, store => { for (const id of matches) store.delete(id); return matches.length; });
    return matches.length;
  }

  async function listAllEncryptedAttachments(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const db = await openDatabase(), tx = db.transaction(SECURE_ATTACHMENTS, "readonly");
    const rows = await read(tx.objectStore(SECURE_ATTACHMENTS).getAll());
    const items = [];
    // Los metadatos también se descifran en serie para evitar ráfagas de trabajo criptográfico.
    for (const record of rows) {
      const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
      items.push({ id: record.id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt });
    }
    return items;
  }

  async function getAllEncryptedAttachments(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const db = await openDatabase(), tx = db.transaction(SECURE_ATTACHMENTS, "readonly");
    const rows = await read(tx.objectStore(SECURE_ATTACHMENTS).getAll());
    const items = [];
    // Descifrar secuencialmente reduce los picos de memoria al crear copias grandes en iPhone.
    for (const record of rows) {
      const [bytes, meta] = await Promise.all([
        MiDiaCrypto.decryptBytes(dataKey, record.envelope, "attachment-bytes", record.id),
        MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id)
      ]);
      items.push({ id: record.id, ...meta, documentId: meta.documentId || record.documentId, createdAt: meta.createdAt || record.createdAt, blob: new Blob([bytes], { type: meta.type || "application/octet-stream" }) });
    }
    return items;
  }

  async function migrateEncryptedAttachmentMetadata(dataKey) {
    if (!window.MiDiaCrypto || !dataKey) throw new Error("El sistema criptográfico no está disponible.");
    const db = await openDatabase(), tx = db.transaction(SECURE_ATTACHMENTS, "readonly");
    const rows = await read(tx.objectStore(SECURE_ATTACHMENTS).getAll());
    const updates = [];
    for (const record of rows) {
      const meta = await MiDiaCrypto.decryptJson(dataKey, record.metadata, "attachment-meta", record.id);
      const documentId = meta.documentId || record.documentId;
      const createdAt = meta.createdAt || record.createdAt || new Date().toISOString();
      if (!documentId) throw new Error("Un archivo cifrado no tiene documento asociado; no se ha modificado.");
      if (record.documentId || record.createdAt || !meta.documentId || !meta.createdAt) {
        const metadata = await MiDiaCrypto.encryptJson(dataKey, { ...meta, documentId, createdAt }, "attachment-meta", record.id);
        updates.push({ id: record.id, envelope: record.envelope, metadata });
      }
    }
    if (updates.length) {
      await write(SECURE_ATTACHMENTS, store => { for (const record of updates) store.put(record); return updates.length; });
    }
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

  async function listPrivateVaultEntries(vaultKey) {
    if (!window.MiDiaCrypto || !vaultKey) throw new Error("Desbloquea la bóveda para consultar sus entradas.");
    const db = await openDatabase(), tx = db.transaction(PRIVATE_VAULT, "readonly");
    const rows = await read(tx.objectStore(PRIVATE_VAULT).getAll());
    const entries = [];
    for (const row of rows) {
      if (row.id === "config") continue;
      const entry = await MiDiaCrypto.decryptJson(vaultKey, row.envelope, "private-vault-entry", row.id);
      if (!entry || typeof entry !== "object" || Array.isArray(entry) || entry.id !== row.id || typeof entry.title !== "string") {
        throw new Error("Una entrada de la bóveda está dañada o no es válida.");
      }
      entries.push(entry);
    }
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
    return true;
  }

  async function getPrivateVaultSnapshot() {
    const db = await openDatabase(), tx = db.transaction(PRIVATE_VAULT, "readonly");
    const rows = await read(tx.objectStore(PRIVATE_VAULT).getAll());
    const config = rows.find(row => row.id === "config");
    if (!config?.keyEnvelope) throw new Error("No existe una bóveda configurada para exportar.");
    return { config: { version: config.version, keyEnvelope: config.keyEnvelope }, entries: rows.filter(row => row.id !== "config").map(row => ({ id: row.id, envelope: row.envelope })) };
  }

  async function replacePrivateVaultSnapshot(vaultKey, config, entries) {
    if (!window.MiDiaCrypto || !vaultKey || !config || typeof config !== "object" || !config.keyEnvelope || !Array.isArray(entries) || entries.length > 1000) throw new Error("La copia privada no tiene una estructura válida.");
    const seen = new Set();
    for (const row of entries) {
      if (!row || typeof row.id !== "string" || !row.id || row.id === "config" || row.id.length > 128 || seen.has(row.id) || !row.envelope || row.envelope.version !== 1 || row.envelope.algorithm !== "AES-256-GCM" || typeof row.envelope.iv !== "string" || typeof row.envelope.ciphertext !== "string") throw new Error("La copia privada contiene una entrada inválida o duplicada.");
      seen.add(row.id);
      const entry = await MiDiaCrypto.decryptJson(vaultKey, row.envelope, "private-vault-entry", row.id);
      if (!entry || typeof entry !== "object" || Array.isArray(entry) || entry.id !== row.id ||
          typeof entry.title !== "string" || !entry.title.trim() || entry.title.length > 120 ||
          typeof entry.username !== "string" || entry.username.length > 256 ||
          typeof entry.website !== "string" || entry.website.length > 512 ||
          typeof entry.secret !== "string" || entry.secret.length > 4096 ||
          typeof entry.notes !== "string" || entry.notes.length > 4000) {
        throw new Error("La copia privada contiene una entrada que no ha superado la verificación.");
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
    return { entryCount: entries.length };
  }

  window.MiDiaStorage = Object.freeze({
    getStorageStatus, requestStoragePersistence,
    saveEncryptedData, getEncryptedData, getDataMeta, saveSecurityConfig, getSecurityConfig, getSecurityLockout, saveSecurityLockout,
    saveEncryptedAttachment, getEncryptedAttachment, listEncryptedAttachments,
    getAllEncryptedAttachments, listAllEncryptedAttachments, updateEncryptedAttachmentMetadata, deleteEncryptedAttachment, deleteEncryptedDocumentAttachments, clearEncryptedAttachments, migrateEncryptedAttachmentMetadata, replaceEncryptedSnapshot,
    getPrivateVaultConfig, savePrivateVaultConfig, listPrivateVaultEntries, savePrivateVaultEntry, deletePrivateVaultEntry, getPrivateVaultSnapshot, replacePrivateVaultSnapshot
  });

  // API temporal y de solo lectura/limpieza, utilizada únicamente al migrar.
  window.MiDiaMigrationStorage = Object.freeze({ getAllAttachments, clearLegacyAttachments });
})();
