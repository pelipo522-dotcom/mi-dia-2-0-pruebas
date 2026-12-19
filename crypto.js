"use strict";
/* B-08 (test.104): la app no debe poder incrustarse en un iframe ajeno
   (clickjacking). GitHub Pages no permite cabeceras propias y
   frame-ancestors se ignora en <meta>, así que se comprueba en código:
   si estamos dentro de un marco, se sale de él o se bloquea la vista. */
(() => {
  try {
    if (typeof window !== "undefined" && window.top && window.top !== window.self) {
      try { window.top.location.replace(window.self.location.href); }
      catch (e) {
        document.documentElement.innerHTML = "<body style=\"font-family:system-ui;padding:24px\"><h1>Mi Todo</h1><p>Por seguridad, esta aplicación no se puede abrir dentro de otra página. Ábrela directamente en tu navegador.</p></body>";
        throw new Error("Mi Todo bloqueada dentro de un marco ajeno.");
      }
    }
  } catch (e) { if (e && /marco ajeno/.test(e.message)) throw e; }
})();
(() => {
  const VERSION = 1;
  // OWASP (2023, PBKDF2-HMAC-SHA-256): 600 000 iteraciones. El sobre de clave
  // guarda sus propias iteraciones y unwrapDataKey las respeta, así que los
  // sobres creados con 310 000 siguen desbloqueando y se migran al desbloquear
  // (ver security.js, unlock()).
  const ITERATIONS = 600000;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true });

  function requireCrypto() {
    if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
      throw new Error("Este navegador no ofrece Web Crypto en un contexto seguro.");
    }
    return globalThis.crypto;
  }

  function randomBytes(length) {
    if (!Number.isInteger(length) || length < 1 || length > 65536) {
      throw new Error("Longitud aleatoria no válida.");
    }
    const bytes = new Uint8Array(length);
    requireCrypto().getRandomValues(bytes);
    return bytes;
  }

  function toBase64(bytes) {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function fromBase64(value) {
    if (typeof value !== "string" || value.length % 4 !== 0) {
      throw new Error("Dato Base64 no válido.");
    }
    const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
    const dataLength = value.length - padding;
    for (let i = 0; i < dataLength; i++) {
      const code = value.charCodeAt(i);
      const valid = (code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||
        (code >= 48 && code <= 57) || code === 43 || code === 47;
      if (!valid) throw new Error("Dato Base64 no válido.");
    }
    for (let i = dataLength; i < value.length; i++) {
      if (value.charCodeAt(i) !== 61) throw new Error("Dato Base64 no válido.");
    }
    if ((padding === 2 && dataLength % 4 !== 2) || (padding === 1 && dataLength % 4 !== 3)) {
      throw new Error("Dato Base64 no válido.");
    }
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function derivePasswordKey(password, salt, iterations = ITERATIONS) {
    requireCrypto();
    if (typeof password !== "string" || password.length < 12) {
      throw new Error("La contraseña maestra debe tener al menos 12 caracteres.");
    }
    if (!(salt instanceof Uint8Array) || salt.length !== 16) {
      throw new Error("Salt de contraseña no válida.");
    }
    if (!Number.isInteger(iterations) || iterations < 100000 || iterations > 2000000) {
      throw new Error("Parámetros de derivación no válidos.");
    }
    const material = await crypto.subtle.importKey(
      "raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      ["wrapKey", "unwrapKey", "encrypt", "decrypt"]
    );
  }

  async function createDataKey() {
    requireCrypto();
    return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  }

  async function wrapDataKey(dataKey, password, options = {}) {
    requireCrypto();
    const salt = options.salt || randomBytes(16);
    const iterations = options.iterations || ITERATIONS;
    const wrappingKey = await derivePasswordKey(password, salt, iterations);
    const iv = randomBytes(12);
    const aad = encoder.encode("MiDia2|DEK|v" + VERSION);
    const wrapped = await crypto.subtle.wrapKey("raw", dataKey, wrappingKey, {
      name: "AES-GCM", iv, additionalData: aad, tagLength: 128
    });
    return {
      version: VERSION,
      kdf: "PBKDF2-SHA-256",
      iterations,
      salt: toBase64(salt),
      wrapAlgorithm: "AES-256-GCM",
      iv: toBase64(iv),
      wrappedKey: toBase64(new Uint8Array(wrapped))
    };
  }

  // options.extractable: solo true cuando quien llama necesita re-envolver la
  // clave (migración del sobre, A-23). Por defecto la clave descifrada NO es
  // extraíble, como siempre: no se puede exportar su material en bruto.
  async function unwrapDataKey(envelope, password, options = {}) {
    requireCrypto();
    if (!envelope || envelope.version !== VERSION ||
        envelope.kdf !== "PBKDF2-SHA-256" ||
        envelope.wrapAlgorithm !== "AES-256-GCM") {
      throw new Error("Formato de clave no compatible.");
    }
    const salt = fromBase64(envelope.salt);
    const iv = fromBase64(envelope.iv);
    const wrapped = fromBase64(envelope.wrappedKey);
    if (salt.length !== 16 || iv.length !== 12 || wrapped.length !== 48) {
      throw new Error("Sobre de clave incompleto o dañado.");
    }
    const wrappingKey = await derivePasswordKey(password, salt, envelope.iterations);
    try {
      return await crypto.subtle.unwrapKey(
        "raw", wrapped, wrappingKey,
        { name: "AES-GCM", iv, additionalData: encoder.encode("MiDia2|DEK|v" + VERSION), tagLength: 128 },
        { name: "AES-GCM", length: 256 }, options.extractable === true, ["encrypt", "decrypt"]
      );
    } catch {
      throw new Error("Contraseña incorrecta o clave dañada.");
    }
  }

  async function encryptBytes(dataKey, bytes, purpose, id = "") {
    requireCrypto();
    if (!(bytes instanceof Uint8Array)) throw new Error("El contenido debe ser Uint8Array.");
    if (typeof purpose !== "string" || !purpose || purpose.length > 80) throw new Error("Propósito de cifrado no válido.");
    const iv = randomBytes(12);
    const aad = encoder.encode("MiDia2|data|v" + VERSION + "|" + purpose + "|" + String(id));
    const cipher = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: aad, tagLength: 128 }, dataKey, bytes
    );
    return { version: VERSION, algorithm: "AES-256-GCM", iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(cipher)) };
  }

  async function decryptBytes(dataKey, envelope, purpose, id = "") {
    requireCrypto();
    if (!envelope || envelope.version !== VERSION || envelope.algorithm !== "AES-256-GCM") {
      throw new Error("Formato cifrado no compatible.");
    }
    const iv = fromBase64(envelope.iv);
    const ciphertext = fromBase64(envelope.ciphertext);
    if (iv.length !== 12 || ciphertext.length < 16) throw new Error("Contenido cifrado incompleto.");
    const aad = encoder.encode("MiDia2|data|v" + VERSION + "|" + String(purpose) + "|" + String(id));
    try {
      const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv, additionalData: aad, tagLength: 128 }, dataKey, ciphertext
      );
      return new Uint8Array(plain);
    } catch {
      throw new Error("No se pudo autenticar o descifrar el contenido.");
    }
  }

  async function encryptJson(dataKey, value, purpose = "main-data", id = "root") {
    return encryptBytes(dataKey, encoder.encode(JSON.stringify(value)), purpose, id);
  }

  async function decryptJson(dataKey, envelope, purpose = "main-data", id = "root") {
    const bytes = await decryptBytes(dataKey, envelope, purpose, id);
    try { return JSON.parse(decoder.decode(bytes)); }
    catch { throw new Error("Los datos descifrados no contienen JSON válido."); }
  }

  window.MiDiaCrypto = Object.freeze({
    version: VERSION,
    iterations: ITERATIONS,
    randomBytes,
    toBase64,
    fromBase64,
    createDataKey,
    wrapDataKey,
    unwrapDataKey,
    encryptBytes,
    decryptBytes,
    encryptJson,
    decryptJson
  });
})();
