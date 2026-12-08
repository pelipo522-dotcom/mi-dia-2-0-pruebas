"use strict";
(() => {
  const DB_NAME = "mi-dia-2-0-local";
  const DB_VERSION = 1;
  const STORE = "attachments";
  let opening = null;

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
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => { opening = null; reject(request.error || new Error("No se pudo abrir el almacenamiento local.")); };
      request.onblocked = () => { opening = null; reject(new Error("Cierra otras pestañas de Mi Día y vuelve a intentarlo.")); };
    });
    return opening;
  }

  function write(action) {
    return openDatabase().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      let request;
      try { request = action(tx.objectStore(STORE)); }
      catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(request && request.result);
      tx.onerror = () => reject(tx.error || new Error("No se pudo completar la operación."));
      tx.onabort = () => reject(tx.error || new Error("La operación fue cancelada."));
    }));
  }

  function read(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("No se pudo leer el almacenamiento local."));
    });
  }

  async function saveAttachment(documentId, file) {
    if (!documentId || !file) throw new Error("Falta el documento o el archivo.");
    const id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "file-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    const record = {
      id, documentId, name: String(file.name || "archivo"),
      type: String(file.type || "application/octet-stream"),
      size: Number(file.size || 0), blob: file,
      createdAt: new Date().toISOString()
    };
    await write(store => store.put(record));
    return { id, documentId, name: record.name, type: record.type, size: record.size, createdAt: record.createdAt };
  }

  async function getAttachment(id) {
    const db = await openDatabase();
    const tx = db.transaction(STORE, "readonly");
    return read(tx.objectStore(STORE).get(id));
  }

  async function listAttachments(documentId) {
    const db = await openDatabase();
    const tx = db.transaction(STORE, "readonly");
    const rows = await read(tx.objectStore(STORE).index("documentId").getAll(documentId));
    return rows.map(({ blob, ...meta }) => meta);
  }

  async function deleteAttachment(id) {
    await write(store => store.delete(id));
  }

  async function deleteDocumentAttachments(documentId) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const request = tx.objectStore(STORE).index("documentId").openCursor(IDBKeyRange.only(documentId));
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) { cursor.delete(); cursor.continue(); }
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("No se pudieron eliminar los archivos."));
      tx.onabort = () => reject(tx.error || new Error("La operación fue cancelada."));
    });
  }

  async function getAllAttachments(){const db=await openDatabase(),tx=db.transaction(STORE,"readonly");return read(tx.objectStore(STORE).getAll())}
  async function replaceAllAttachments(items){if(!Array.isArray(items))throw new Error("Lista de adjuntos no válida.");const db=await openDatabase();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite"),store=tx.objectStore(STORE);store.clear();for(const item of items){if(!item||!item.id||!item.documentId||!item.blob)throw new Error("Adjunto no válido.");store.put(item)}tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("No se pudieron restaurar los adjuntos."));tx.onabort=()=>reject(tx.error||new Error("La restauración de adjuntos se canceló."))})}
  window.MiDiaStorage = Object.freeze({ saveAttachment, getAttachment, listAttachments, getAllAttachments, replaceAllAttachments, deleteAttachment, deleteDocumentAttachments });
})();