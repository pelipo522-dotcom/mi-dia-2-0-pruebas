"use strict";
(() => {
  const LEGACY_KEY = "midia20_data";
  let activeKey = null;
  let sessionGeneration = 0;

  function assertSessionCurrent(generation) {
    if (generation !== sessionGeneration) throw new Error("La operación se interrumpió al bloquear la sesión. Vuelve a desbloquear Mi Todo.");
  }

  function gate() {
    const node = document.getElementById("securityGate");
    if (!node) throw new Error("No se encuentra la pantalla de seguridad.");
    return node;
  }

  function renderForm(mode, errorText = "") {
    const setup = mode === "setup";
    gate().hidden = false;
    gate().innerHTML = '<section class="security-panel" role="dialog" aria-modal="true" aria-labelledby="securityTitle">' +
      '<div class="security-mark">m</div><p class="eyebrow">MI TODO · ESPACIO PRIVADO</p>' +
      '<h1 id="securityTitle">' + (setup ? "Crea tu contraseña maestra" : "Desbloquea Mi Todo") + '</h1>' +
      '<p class="security-copy">' + (setup
        ? "Esta contraseña protegerá los datos de esta instalación. Elige una frase larga que puedas recordar."
        : "Introduce tu contraseña maestra para descifrar tus datos en este dispositivo.") + '</p>' +
      (errorText ? '<p class="security-error" role="alert">' + escapeHtml(errorText) + '</p>' : '') +
      '<form id="securityForm" autocomplete="off" novalidate>' +
      '<label class="security-field"><span>Contraseña maestra</span><input id="masterPassword" type="password" maxlength="256" required autocomplete="' + (setup ? "new-password" : "current-password") + '" autocapitalize="off" spellcheck="false"></label>' +
      (setup ? '<label class="security-field"><span>Repite la contraseña</span><input id="confirmPassword" type="password" maxlength="256" required autocomplete="new-password" autocapitalize="off" spellcheck="false"></label><small class="security-hint">Mínimo 12 caracteres. No se guarda la contraseña.</small>' : '') +
      '<button class="btn primary security-submit" id="securitySubmit" type="submit">' + (setup ? "Crear protección y migrar datos" : "Desbloquear") + '</button>' +
      '</form><p class="security-foot">Los datos se guardan en este dispositivo. Si olvidas la contraseña, no podremos recuperar los datos cifrados.</p></section>';
    const input = document.getElementById("masterPassword");
    input?.focus();
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function readLegacyData() {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (raw === null) return {};
    let value;
    try { value = JSON.parse(raw); }
    catch { throw new Error("Los datos antiguos no se pueden leer. No se ha modificado ni eliminado nada."); }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("El formato de los datos antiguos no es válido. No se ha modificado nada.");
    }
    return value;
  }

  async function migrateAndCreate(password, generation) {
    const oldData = readLegacyData();
    const oldAttachments = await MiDiaMigrationStorage.getAllAttachments();
    assertSessionCurrent(generation);
    const dataKey = await MiDiaCrypto.createDataKey();

    // Los datos de origen se conservan hasta verificar todo el contenido cifrado.
    await MiDiaStorage.clearEncryptedAttachments();
    assertSessionCurrent(generation);
    await MiDiaStorage.saveEncryptedData(dataKey, oldData);
    assertSessionCurrent(generation);
    for (const item of oldAttachments) {
      if (!item || !item.id || !item.documentId || !item.blob) {
        throw new Error("Se ha encontrado un archivo antiguo incompleto. Se conservan los datos originales.");
      }
      const file = new File([item.blob], item.name || "archivo", {
        type: item.type || "application/octet-stream",
        lastModified: Date.parse(item.createdAt || "") || Date.now()
      });
      await MiDiaStorage.saveEncryptedAttachment(dataKey, item.documentId, file, { id: item.id, createdAt: item.createdAt });
      assertSessionCurrent(generation);
      // Se conserva el identificador original para que las referencias existentes sigan siendo válidas.
    }

    const checkData = await MiDiaStorage.getEncryptedData(dataKey);
    assertSessionCurrent(generation);
    if (JSON.stringify(checkData) !== JSON.stringify(oldData)) {
      throw new Error("La verificación de los datos no coincide. Se conservan los datos originales.");
    }
    const checkFiles = await MiDiaStorage.getAllEncryptedAttachments(dataKey);
    assertSessionCurrent(generation);
    if (checkFiles.length !== oldAttachments.length) {
      throw new Error("La cantidad de archivos cifrados no coincide. Se conservan los archivos originales.");
    }
    const signature = item => [item.id, item.documentId, item.name, item.type, String(item.blob.size)].join("|");
    const expectedSignatures = oldAttachments.map(signature).sort();
    const actualSignatures = checkFiles.map(signature).sort();
    if (JSON.stringify(expectedSignatures) !== JSON.stringify(actualSignatures)) {
      throw new Error("La verificación de los archivos no coincide. Se conservan los archivos originales.");
    }

    const keyEnvelope = await MiDiaCrypto.wrapDataKey(dataKey, password);
    assertSessionCurrent(generation);
    await MiDiaStorage.saveSecurityConfig({ keyEnvelope, createdAt: new Date().toISOString() });
    assertSessionCurrent(generation);

    // Limpieza del origen solo después de comprobar datos y adjuntos cifrados.
    try {
      localStorage.removeItem(LEGACY_KEY);
      await MiDiaMigrationStorage.clearLegacyAttachments();
      assertSessionCurrent(generation);
    } catch (cleanupError) {
      console.error("No se pudo borrar el almacenamiento antiguo sin cifrar.", cleanupError);
      throw new Error("Los datos cifrados se han verificado, pero no se pudo borrar una copia antigua sin cifrar. Cierra otras pestañas de Mi Todo y vuelve a intentarlo antes de continuar.");
    }
    assertSessionCurrent(generation);
    activeKey = dataKey;
    return { data: checkData, dataKey, migrated: true };
  }

  // Intentos fallidos de la contraseña maestra. El bloqueo PERSISTE en el
  // store security de IndexedDB (registro "lockout-master", vía
  // MiDiaStorage.getSecurityLockout/saveSecurityLockout) para que recargar
  // la página no lo anule (B-03). Mismo esquema que el PIN rápido
  // (verifyQuickPin) y la bóveda (submitVaultAccess): 5 intentos fallidos
  // -> bloqueo de 30 s la primera vez y de 5 min si se reincide sin un
  // desbloqueo correcto entre medias. El contador se resetea al
  // desbloquear con éxito. La persistencia es de mejor esfuerzo: si el
  // almacenamiento no ofrece estas funciones, el bloqueo sigue
  // funcionando solo en memoria de sesión.
  let masterAttempts = 0;
  let masterBlockedUntil = 0;
  let masterLockoutLevel = 0;

  function masterLockoutDurationMs() {
    return masterLockoutLevel > 0 ? 300000 : 30000;
  }

  function masterBlockMessage() {
    const seconds = Math.ceil((masterBlockedUntil - Date.now()) / 1000);
    if (seconds >= 60) return "Demasiados intentos. Espera " + Math.ceil(seconds / 60) + " minutos antes de volver a intentarlo.";
    return "Demasiados intentos. Espera " + Math.max(1, seconds) + " segundos antes de volver a intentarlo.";
  }

  async function readMasterLockout() {
    try {
      if (typeof MiDiaStorage.getSecurityLockout !== "function") return null;
      return await MiDiaStorage.getSecurityLockout("master");
    } catch { return null; }
  }

  async function writeMasterLockout() {
    try {
      if (typeof MiDiaStorage.saveSecurityLockout !== "function") return;
      await MiDiaStorage.saveSecurityLockout("master", { attempts: masterAttempts, blockedUntil: masterBlockedUntil, level: masterLockoutLevel });
    } catch {}
  }

  async function refreshMasterLockout() {
    const saved = await readMasterLockout();
    if (!saved) return;
    masterAttempts = Number.isSafeInteger(saved.attempts) && saved.attempts >= 0 ? Math.min(saved.attempts, 5) : 0;
    masterBlockedUntil = Number.isFinite(saved.blockedUntil) && saved.blockedUntil > 0 ? saved.blockedUntil : 0;
    masterLockoutLevel = Number.isSafeInteger(saved.level) && saved.level >= 0 ? saved.level : 0;
  }

  async function unlock(password, generation) {
    await refreshMasterLockout();
    assertSessionCurrent(generation);
    const now = Date.now();
    if (now < masterBlockedUntil) throw new Error(masterBlockMessage());
    const config = await MiDiaStorage.getSecurityConfig();
    assertSessionCurrent(generation);
    if (!config?.keyEnvelope) throw new Error("No se encuentra la configuración de seguridad.");
    // La migración del sobre (A-23) necesita re-envolver la clave de datos, y
    // eso solo es posible si la clave descifrada es extraíble. Solo se pide
    // extraíble cuando el sobre trae iteraciones distintas de las actuales;
    // en el caso normal la clave sigue siendo no extraíble, como siempre.
    const needsMigration = Number(config.keyEnvelope.iterations) !== MiDiaCrypto.iterations;
    let dataKey;
    try {
      dataKey = await MiDiaCrypto.unwrapDataKey(config.keyEnvelope, password, { extractable: needsMigration });
    } catch (error) {
      // Solo cuentan los fallos de contraseña: un sobre dañado o con formato
      // incompatible no es un intento y no debe activar el bloqueo.
      if (error?.message === "Contraseña incorrecta o clave dañada.") {
        masterAttempts++;
        if (masterAttempts >= 5) {
          masterAttempts = 0;
          masterBlockedUntil = Date.now() + masterLockoutDurationMs();
          masterLockoutLevel++;
          await writeMasterLockout();
          throw new Error(masterBlockMessage());
        }
        await writeMasterLockout();
      }
      throw error;
    }
    assertSessionCurrent(generation);
    const data = await MiDiaStorage.getEncryptedData(dataKey);
    assertSessionCurrent(generation);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("No se han podido recuperar los datos cifrados. No se ha cambiado el almacenamiento.");
    }
    // Si una interrupción impidió limpiar los datos antiguos después de una migración verificada,
    // completar ahora la limpieza tras autenticar correctamente.
    try {
      localStorage.removeItem(LEGACY_KEY);
      await MiDiaMigrationStorage.clearLegacyAttachments();
      assertSessionCurrent(generation);
    } catch (cleanupError) {
      console.error("No se pudo borrar el almacenamiento antiguo sin cifrar.", cleanupError);
      throw new Error("No se pudo borrar una copia antigua sin cifrar. Los datos cifrados no se han modificado; cierra otras pestañas de Mi Todo y vuelve a intentarlo.");
    }
    assertSessionCurrent(generation);
    activeKey = dataKey;
    masterAttempts = 0;
    masterBlockedUntil = 0;
    masterLockoutLevel = 0;
    await writeMasterLockout();
    // Migración del sobre de clave (A-23): si el sobre se creó con menos
    // iteraciones que las actuales (p. ej. 310 000 frente a 600 000), se
    // re-envuelve la misma clave de datos con los parámetros actuales y se
    // guarda el sobre nuevo. El desbloqueo ya ha tenido éxito, así que un
    // fallo aquí no lo invalida: se reintentará en el próximo desbloqueo.
    if (needsMigration) {
      try {
        const migratedEnvelope = await MiDiaCrypto.wrapDataKey(dataKey, password);
        await MiDiaStorage.saveSecurityConfig({ keyEnvelope: migratedEnvelope, createdAt: config.createdAt });
      } catch (migrationError) {
        console.warn("No se pudo migrar el sobre de clave a los parámetros actuales. Se reintentará en el próximo desbloqueo.", migrationError);
      }
    }
    return { data, dataKey, migrated: false };
  }

  async function initialize() {
    const generation = ++sessionGeneration;
    const config = await MiDiaStorage.getSecurityConfig();
    assertSessionCurrent(generation);
    await refreshMasterLockout();
    const mode = config?.keyEnvelope ? "unlock" : "setup";
    return new Promise((resolve, reject) => {
      let busy = false;
      const show = error => {
        // B-01: el error re-renderiza el formulario, pero lo escrito no se
        // pierde: se restaura en los campos nuevos antes de seguir.
        const previousPassword = document.getElementById("masterPassword")?.value || "";
        const previousConfirmation = document.getElementById("confirmPassword")?.value || "";
        renderForm(mode, error);
        const passwordInput = document.getElementById("masterPassword");
        if (passwordInput) passwordInput.value = previousPassword;
        const confirmationInput = document.getElementById("confirmPassword");
        if (confirmationInput) confirmationInput.value = previousConfirmation;
        const form = document.getElementById("securityForm");
        form.addEventListener("submit", async event => {
          event.preventDefault();
          if (busy) return;
          const password = document.getElementById("masterPassword").value;
          const confirmation = document.getElementById("confirmPassword")?.value;
          if (!password) {
            show("Escribe tu contraseña maestra.");
            return;
          }
          if (mode === "setup" && password !== confirmation) {
            show("Las contraseñas no coinciden.");
            return;
          }
          if (mode === "setup" && password.length < 12) {
            show("Utiliza al menos 12 caracteres.");
            return;
          }
          busy = true;
          const button = document.getElementById("securitySubmit");
          button.disabled = true;
          button.textContent = mode === "setup" ? "Protegiendo y verificando…" : "Descifrando…";
          try {
            const result = mode === "setup" ? await migrateAndCreate(password, generation) : await unlock(password, generation);
            assertSessionCurrent(generation);
            gate().hidden = true;
            gate().replaceChildren();
            resolve(result);
          } catch (error) {
            if (generation !== sessionGeneration) { reject(error); return; }
            busy = false;
            show(error?.message || "No se pudo completar la operación.");
          }
        });
      };
      show("");
    });
  }

  function lock() {
    sessionGeneration++;
    activeKey = null;
    clearQuickPin();
  }

  function getActiveKey() { return activeKey; }

  // El verificador del PIN existe únicamente en memoria. Nunca se persiste.
  let quickPinVerifier = null;
  let quickPinSalt = null;
  let quickPinAttempts = 0;
  let quickPinBlockedUntil = 0;
  let quickPinGeneration = 0;

  async function deriveEphemeralPinVerifier(pin, salt) {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: 120000 }, material, 256
    );
    return new Uint8Array(bits);
  }

  async function configureQuickPin(pin) {
    if (!activeKey) throw new Error("Desbloquea primero la aplicación con tu contraseña maestra.");
    if (!/^\d{4,6}$/.test(String(pin))) throw new Error("El PIN debe tener entre 4 y 6 cifras.");
    const sessionKey = activeKey;
    const generation = ++quickPinGeneration;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const verifier = await deriveEphemeralPinVerifier(String(pin), salt);
    if (activeKey !== sessionKey || generation !== quickPinGeneration) throw new Error("La sesión se ha bloqueado. Desbloquea Mi Todo antes de configurar el PIN.");
    quickPinVerifier = verifier;
    quickPinSalt = salt;
    quickPinAttempts = 0;
    quickPinBlockedUntil = 0;
    return true;
  }

  function hasQuickPin() { return !!(activeKey && quickPinVerifier && quickPinSalt); }

  function clearQuickPin() {
    quickPinGeneration++;
    quickPinVerifier = null;
    quickPinSalt = null;
    quickPinAttempts = 0;
    quickPinBlockedUntil = 0;
  }

  async function verifyQuickPin(pin) {
    if (!activeKey || !hasQuickPin()) throw new Error("El PIN rápido no está disponible en esta sesión.");
    const now = Date.now();
    if (now < quickPinBlockedUntil) return { ok: false, retryAfter: Math.ceil((quickPinBlockedUntil - now) / 1000) };
    if (!/^\d{4,6}$/.test(String(pin))) return { ok: false, retryAfter: 0 };
    const sessionKey = activeKey, verifier = quickPinVerifier, salt = quickPinSalt, generation = quickPinGeneration;
    const candidate = await deriveEphemeralPinVerifier(String(pin), salt);
    if (activeKey !== sessionKey || generation !== quickPinGeneration || verifier !== quickPinVerifier || salt !== quickPinSalt) return { ok: false, retryAfter: 0 };
    let diff = candidate.length ^ verifier.length;
    for (let i = 0; i < Math.min(candidate.length, verifier.length); i++) diff |= candidate[i] ^ verifier[i];
    if (diff === 0) {
      quickPinAttempts = 0;
      quickPinBlockedUntil = 0;
      return { ok: true, retryAfter: 0 };
    }
    quickPinAttempts++;
    if (quickPinAttempts >= 5) {
      quickPinAttempts = 0;
      quickPinBlockedUntil = Date.now() + 30000;
      return { ok: false, retryAfter: 30 };
    }
    return { ok: false, retryAfter: 0 };
  }

  async function exportEncryptedBackup(password, data, attachments) {
    if (!activeKey || !data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(attachments)) {
      throw new Error("La sesión no está desbloqueada o los datos de la copia no son válidos.");
    }
    if (attachments.length > 5000) throw new Error("La copia contiene demasiados archivos adjuntos.");
    const config = await MiDiaStorage.getSecurityConfig();
    if (!config?.keyEnvelope) throw new Error("No se encuentra la configuración de seguridad.");
    await MiDiaCrypto.unwrapDataKey(config.keyEnvelope, password);
    const packed = [], seen = new Set();
    let totalBytes = 0;
    for (const item of attachments) {
      if (!item?.blob || typeof item.id !== "string" || !item.id || item.id.length > 256 ||
          typeof item.documentId !== "string" || !item.documentId || item.documentId.length > 256) {
        throw new Error("Hay un adjunto incompleto; no se ha creado la copia.");
      }
      if (seen.has(item.id)) throw new Error("La copia contiene identificadores de archivo duplicados.");
      seen.add(item.id);
      totalBytes += item.blob.size;
      if (totalBytes > 40 * 1024 * 1024) {
        throw new Error("La copia supera el límite prudente de 40 MB de adjuntos para evitar picos de memoria en iPhone. Reduce los archivos antes de crearla.");
      }
      const name = String(item.name || "archivo"), type = String(item.type || "application/octet-stream");
      if (name.length > 255 || type.length > 128) throw new Error("Los metadatos de un archivo superan el tamaño permitido.");
      packed.push({
        id: item.id, documentId: item.documentId, name, type, size: item.blob.size,
        createdAt: item.createdAt || new Date().toISOString(),
        data: MiDiaCrypto.toBase64(new Uint8Array(await item.blob.arrayBuffer()))
      });
    }
    const backupKey = await MiDiaCrypto.createDataKey();
    const keyEnvelope = await MiDiaCrypto.wrapDataKey(backupKey, password);
    const payload = {
      app: "Mi Todo",
      formatVersion: 3,
      exportedAt: new Date().toISOString(),
      data,
      attachments: packed
    };
    const encryptedPayload = await MiDiaCrypto.encryptJson(backupKey, payload, "backup-payload", "mi-dia-backup-v3");
    return {
      app: "Mi Todo · Copia cifrada",
      formatVersion: 3,
      crypto: { keyEnvelope },
      payload: encryptedPayload
    };
  }

  async function decryptEncryptedBackup(raw, password) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || (raw.app !== "Mi Todo · Copia cifrada" && raw.app !== "Mi Día 2.0 · Copia cifrada") ||
        raw.formatVersion !== 3 || !raw.crypto?.keyEnvelope || !raw.payload) {
      throw new Error("El archivo no es una copia cifrada compatible de Mi Todo.");
    }
    const backupKey = await MiDiaCrypto.unwrapDataKey(raw.crypto.keyEnvelope, password);
    const payload = await MiDiaCrypto.decryptJson(backupKey, raw.payload, "backup-payload", "mi-dia-backup-v3");
    if (!payload || (payload.app !== "Mi Todo" && payload.app !== "Mi Día 2.0") || payload.formatVersion !== 3 ||
        !payload.data || typeof payload.data !== "object" || Array.isArray(payload.data) ||
        !Array.isArray(payload.attachments) || payload.attachments.length > 5000 ||
        !Number.isFinite(Date.parse(payload.exportedAt || ""))) {
      throw new Error("El contenido de la copia está incompleto o no es válido.");
    }
    const seen = new Set();
    let totalBytes = 0;
    for (const item of payload.attachments) {
      if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id || item.id.length > 256 ||
          typeof item.documentId !== "string" || !item.documentId || item.documentId.length > 256 ||
          typeof item.data !== "string" || typeof item.name !== "string" || item.name.length > 255 ||
          typeof item.type !== "string" || item.type.length > 128 || !Number.isSafeInteger(item.size) || item.size < 0 ||
          seen.has(item.id)) {
        throw new Error("La copia contiene un archivo adjunto inválido o duplicado.");
      }
      seen.add(item.id);
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(item.data) || item.data.length % 4 !== 0) {
        throw new Error("El contenido Base64 de un archivo adjunto no es válido.");
      }
      // Validar el tamaño desde la longitud Base64 evita crear un Uint8Array
      // temporal que prepareBackup volvería a crear al reconstruir el Blob.
      const padding = item.data.endsWith("==") ? 2 : item.data.endsWith("=") ? 1 : 0;
      const decodedSize = item.data.length / 4 * 3 - padding;
      if (decodedSize !== item.size) throw new Error("El tamaño de un archivo adjunto no coincide con su contenido.");
      totalBytes += decodedSize;
      if (totalBytes > 40 * 1024 * 1024) throw new Error("La copia supera el límite de 40 MB de archivos adjuntos.");
    }
    return payload;
  }

  window.MiDiaSecurity = Object.freeze({ initialize, lock, getActiveKey, configureQuickPin, hasQuickPin, clearQuickPin, verifyQuickPin, exportEncryptedBackup, decryptEncryptedBackup });
})();
