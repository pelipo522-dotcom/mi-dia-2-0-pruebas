function plural(n,sing,plur){return Number(n)===1?sing:plur}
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

  function renderForm(mode, errorText = "", recovery = false) {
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
      (recovery && !setup ? '<button class="btn secondary security-submit" id="securityRecover" type="button">Restaurar la instantánea más reciente</button><small class="security-hint">Sustituirá los datos dañados por la última instantánea automática interna. Los cambios posteriores a esa instantánea no se podrán recuperar.</small>' : '') +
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

  // Cuenta un intento fallido de contraseña maestra y devuelve el
  // error que hay que mostrar (bloqueo incluido). Solo cuentan los
  // fallos de contraseña: un sobre o unos datos dañados no son un
  // intento y no deben activar el bloqueo.
  async function registerMasterFailure(error) {
    if (error?.message !== "Contraseña incorrecta o clave dañada.") return error;
    masterAttempts++;
    if (masterAttempts >= 5) {
      masterAttempts = 0;
      masterBlockedUntil = Date.now() + masterLockoutDurationMs();
      masterLockoutLevel++;
      await writeMasterLockout();
      return new Error(masterBlockMessage());
    }
    await writeMasterLockout();
    return error;
  }


  // B-40 (test.105): límite de intentos también al restaurar una copia
  // (decryptEncryptedBackup) y al exportar (exportEncryptedBackup usa
  // el bloqueo maestro, porque verifica la contraseña maestra).
  // Restaurar usa un contador propio persistente ("lockout-backup" en
  // db.js), porque la contraseña de la copia puede ser otra: 5 fallos
  // -> 30 s, y 5 min si se reincide sin un acierto entre medias, igual
  // que el desbloqueo. Solo cuentan los fallos de contraseña; un
  // archivo dañado o de otra versión no cuenta. Límite honesto: esto
  // frena los intentos dentro de la app; quien tenga el archivo podría
  // intentarlo fuera de ella, por eso la contraseña debe ser larga.
  let backupAttempts = 0;
  let backupBlockedUntil = 0;
  let backupLockoutLevel = 0;

  function backupBlockMessage() {
    const seconds = Math.ceil((backupBlockedUntil - Date.now()) / 1000);
    if (seconds >= 60) return "Demasiados intentos de contraseña de la copia. Espera " + Math.ceil(seconds / 60) + " minutos antes de volver a intentarlo. No se ha restaurado nada.";
    return "Demasiados intentos de contraseña de la copia. Espera " + Math.max(1, seconds) + " segundos antes de volver a intentarlo. No se ha restaurado nada.";
  }

  async function refreshBackupLockout() {
    try {
      if (typeof MiDiaStorage.getSecurityLockout !== "function") return;
      const saved = await MiDiaStorage.getSecurityLockout("backup");
      if (!saved) return;
      backupAttempts = Number.isSafeInteger(saved.attempts) && saved.attempts >= 0 ? Math.min(saved.attempts, 5) : 0;
      backupBlockedUntil = Number.isFinite(saved.blockedUntil) && saved.blockedUntil > 0 ? saved.blockedUntil : 0;
      backupLockoutLevel = Number.isSafeInteger(saved.level) && saved.level >= 0 ? saved.level : 0;
    } catch {}
  }

  async function writeBackupLockout() {
    try {
      if (typeof MiDiaStorage.saveSecurityLockout !== "function") return;
      await MiDiaStorage.saveSecurityLockout("backup", { attempts: backupAttempts, blockedUntil: backupBlockedUntil, level: backupLockoutLevel });
    } catch {}
  }

  async function assertBackupNotBlocked() {
    await refreshBackupLockout();
    if (Date.now() < backupBlockedUntil) {
      const failure = new Error(backupBlockMessage());
      failure.code = "BACKUP_PASSWORD_LOCKOUT";
      throw failure;
    }
  }

  async function registerBackupFailure() {
    backupAttempts++;
    if (backupAttempts >= 5) {
      backupAttempts = 0;
      backupBlockedUntil = Date.now() + (backupLockoutLevel > 0 ? 300000 : 30000);
      backupLockoutLevel++;
      await writeBackupLockout();
      const failure = new Error(backupBlockMessage());
      failure.code = "BACKUP_PASSWORD_LOCKOUT";
      return failure;
    }
    await writeBackupLockout();
    return null;
  }

  async function resetBackupLockout() {
    if (!backupAttempts && !backupBlockedUntil && !backupLockoutLevel) return;
    backupAttempts = 0;
    backupBlockedUntil = 0;
    backupLockoutLevel = 0;
    await writeBackupLockout();
  }

  // Verificación de la contraseña maestra fuera del desbloqueo
  // (exportar copia, borrar todo): con el mismo bloqueo persistente
  // que el desbloqueo, para que no haya una vía sin límite (B-40).
  async function verifyMasterPassword(password) {
    await refreshMasterLockout();
    if (Date.now() < masterBlockedUntil) throw new Error(masterBlockMessage());
    const config = await MiDiaStorage.getSecurityConfig();
    if (!config?.keyEnvelope) throw new Error("No se encuentra la configuración de seguridad.");
    try {
      await MiDiaCrypto.unwrapDataKey(config.keyEnvelope, password);
    } catch (error) {
      throw await registerMasterFailure(error);
    }
    masterAttempts = 0;
    masterBlockedUntil = 0;
    masterLockoutLevel = 0;
    await writeMasterLockout();
    return true;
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
      throw await registerMasterFailure(error);
    }
    assertSessionCurrent(generation);
    let data;
    try {
      data = await MiDiaStorage.getEncryptedData(dataKey);
    } catch (error) {
      // B-07: la contraseña es correcta pero el registro principal
      // está dañado. No cuenta como intento fallido y no se toca
      // nada: si hay instantáneas automáticas internas, la pantalla
      // de desbloqueo ofrece restaurar la más reciente.
      assertSessionCurrent(generation);
      let snapshots = [];
      try {
        if (typeof MiDiaStorage.listAutoSnapshots === "function") snapshots = await MiDiaStorage.listAutoSnapshots();
      } catch {}
      const failure = new Error(snapshots.length
        ? "Tu contraseña es correcta, pero los datos principales están dañados y no se pueden descifrar. No se ha modificado nada. Hay " + snapshots.length+" "+plural(snapshots.length,"instantánea","instantáneas")+""+" "+plural(snapshots.length,"automática","automáticas")+""+" "+plural(snapshots.length,"interna","internas")+"; la más reciente es del " + String(snapshots[0].createdAt).slice(0, 10) + ". Escribe tu contraseña maestra y pulsa «Restaurar la instantánea más reciente» para recuperar ese estado."
        : "Tu contraseña es correcta, pero los datos principales están dañados y no se pueden descifrar. No se ha modificado nada y no hay instantáneas automáticas internas. Si tienes una copia cifrada en Archivos, consérvala: es la vía de recuperación.");
      failure.code = "MAIN_DATA_CORRUPT";
      failure.snapshotCount = snapshots.length;
      failure.latestSnapshotAt = snapshots[0]?.createdAt || null;
      throw failure;
    }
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
    let envelopeMigrationError = null;
    if (needsMigration) {
      try {
        const migratedEnvelope = await MiDiaCrypto.wrapDataKey(dataKey, password);
        await MiDiaStorage.saveSecurityConfig({ keyEnvelope: migratedEnvelope, createdAt: config.createdAt });
      } catch (migrationError) {
        console.warn("No se pudo migrar el sobre de clave a los parámetros actuales. Se reintentará en el próximo desbloqueo.", migrationError);
        envelopeMigrationError = migrationError;
      }
    }
    return { data, dataKey, migrated: false, envelopeMigrationError };
  }

  // B-07: recuperación cuando el registro principal está dañado pero
  // hay instantáneas automáticas internas. Exige la contraseña
  // maestra (con el mismo bloqueo por intentos), restaura la
  // instantánea más reciente y desbloquea con ese estado.
  async function recoverFromLatestSnapshot(password, generation) {
    await refreshMasterLockout();
    assertSessionCurrent(generation);
    if (Date.now() < masterBlockedUntil) throw new Error(masterBlockMessage());
    const config = await MiDiaStorage.getSecurityConfig();
    assertSessionCurrent(generation);
    if (!config?.keyEnvelope) throw new Error("No se encuentra la configuración de seguridad.");
    let dataKey;
    try {
      dataKey = await MiDiaCrypto.unwrapDataKey(config.keyEnvelope, password);
    } catch (error) {
      throw await registerMasterFailure(error);
    }
    assertSessionCurrent(generation);
    const snapshots = await MiDiaStorage.listAutoSnapshots();
    assertSessionCurrent(generation);
    if (!snapshots.length) {
      const failure = new Error("Ya no hay instantáneas automáticas internas que restaurar. No se ha modificado nada.");
      failure.code = "MAIN_DATA_CORRUPT";
      failure.snapshotCount = 0;
      throw failure;
    }
    const restored = await MiDiaStorage.restoreAutoSnapshot(dataKey, snapshots[0].id);
    assertSessionCurrent(generation);
    const result = await unlock(password, generation);
    result.recoveredFromSnapshot = restored;
    return result;
  }

  async function initialize() {
    const generation = ++sessionGeneration;
    const config = await MiDiaStorage.getSecurityConfig();
    assertSessionCurrent(generation);
    await refreshMasterLockout();
    const mode = config?.keyEnvelope ? "unlock" : "setup";
    return new Promise((resolve, reject) => {
      let busy = false;
      const show = (error, recovery = false) => {
        // B-01: el error re-renderiza el formulario, pero lo escrito no se
        // pierde: se restaura en los campos nuevos antes de seguir.
        const previousPassword = document.getElementById("masterPassword")?.value || "";
        const previousConfirmation = document.getElementById("confirmPassword")?.value || "";
        renderForm(mode, error, recovery);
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
            show(error?.message || "No se pudo completar la operación.", error?.code === "MAIN_DATA_CORRUPT" && error.snapshotCount > 0);
          }
        });
        const recoverButton = document.getElementById("securityRecover");
        if (recoverButton) recoverButton.addEventListener("click", async () => {
          if (busy) return;
          const password = document.getElementById("masterPassword").value;
          if (!password) { show("Escribe tu contraseña maestra para restaurar la instantánea.", true); return; }
          busy = true;
          recoverButton.disabled = true;
          recoverButton.textContent = "Restaurando instantánea…";
          try {
            const result = await recoverFromLatestSnapshot(password, generation);
            assertSessionCurrent(generation);
            gate().hidden = true;
            gate().replaceChildren();
            resolve(result);
          } catch (error) {
            if (generation !== sessionGeneration) { reject(error); return; }
            busy = false;
            show(error?.message || "No se pudo restaurar la instantánea.", error?.code === "MAIN_DATA_CORRUPT" && error.snapshotCount > 0);
          }
        });
      };
      show("");
    });
  }

  /* ---------- Voz al bloquear (auditoría 3, E-2) ----------
     La lectura en voz alta (Audiolibro, Asesor, titulares) usa el
     speechSynthesis compartido del navegador: si la app se bloquea
     por dentro (PIN por inactividad, contraseña maestra o pagehide)
     la voz NO se paraba sola y podía seguir leyendo contenido
     privado tras la pantalla de bloqueo.
     Mecanismo: stopAllSpeech() (1) avisa a los lectores registrados
     con registerSpeechStopper (cada uno para su cadena y guarda su
     posición), (2) emite el evento «mi-todo:stop-speech» en window
     para módulos que prefieran escuchar, y (3) cancela siempre
     speechSynthesis como red de seguridad, aunque ningún lector se
     haya registrado. Nunca lanza: bloquear no puede fallar por la
     voz; los errores de un lector se devuelven y se registran en
     consola, pero no impiden parar a los demás ni la cancelación.
     lock() lo llama siempre (cubre contraseña maestra y pagehide);
     el bloqueo por PIN no pasa por lock() (la clave sigue en
     memoria), así que app.js debe llamar a stopAllSpeech() desde
     clearPrivateViews(), el único punto común a los tres bloqueos. */
  const speechStoppers = new Set();

  function registerSpeechStopper(stopper) {
    if (typeof stopper !== "function") {
      throw new Error("El lector de voz debe registrar una función para parar la lectura.");
    }
    speechStoppers.add(stopper);
    return function unregisterSpeechStopper() { speechStoppers.delete(stopper); };
  }

  function stopAllSpeech() {
    const errors = [];
    for (const stopper of [...speechStoppers]) {
      try { stopper(); } catch (error) { errors.push(error); }
    }
    try {
      if (typeof window !== "undefined" && window &&
          typeof window.dispatchEvent === "function" &&
          typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("mi-todo:stop-speech"));
      }
    } catch (error) { errors.push(error); }
    try {
      const synth = typeof window !== "undefined" && window ? window.speechSynthesis : null;
      if (synth && typeof synth.cancel === "function") synth.cancel();
    } catch (error) { errors.push(error); }
    if (errors.length && typeof console !== "undefined" && console.warn) {
      console.warn("No se pudo parar toda la lectura en voz alta al bloquear:", errors);
    }
    return { stopped: speechStoppers.size, errors };
  }

  function lock() {
    sessionGeneration++;
    activeKey = null;
    clearQuickPin();
    stopAllSpeech();
  }

  function getActiveKey() { return activeKey; }

  /* ---------- Cifrado de valores locales pequeños ----------
     Para datos de estudio/juego que hoy vivían en claro en
     localStorage (p. ej. el repaso de oposiciones de quiz.js): se
     cifran con la misma clave de datos de la sesión (AES-256-GCM,
     IV aleatorio y AAD por propósito, vía MiDiaCrypto.encryptJson)
     y solo se puede descifrar con la app desbloqueada. El propósito
     se prefija con «local:» para que un sobre de aquí nunca pueda
     hacerse pasar por el registro principal ni por un adjunto.
     Sin sesión desbloqueada lanza un error en español: quien llama
     debe declararlo y no guardar en claro como alternativa. */
  function localPurpose(purpose) {
    if (typeof purpose !== "string" || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(purpose)) {
      throw new Error("Propósito de cifrado local no válido.");
    }
    return "local:" + purpose;
  }

  async function encryptLocalJson(value, purpose, id = "") {
    if (!activeKey) throw new Error("Desbloquea Mi Todo para guardar este dato cifrado.");
    return MiDiaCrypto.encryptJson(activeKey, value, localPurpose(purpose), String(id));
  }

  async function decryptLocalJson(envelope, purpose, id = "") {
    if (!activeKey) throw new Error("Desbloquea Mi Todo para leer este dato cifrado.");
    return MiDiaCrypto.decryptJson(activeKey, envelope, localPurpose(purpose), String(id));
  }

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

  /* ---------- Copia cifrada manual y versiones de formato (B-14) ----------
     Formato actual: 3. Las copias antiguas con formatVersion 1 o 2 y
     la misma estructura externa (sobre de clave + carga cifrada) se
     intentan migrar: solo se aceptan si el cifrado autentica la
     carga con la contraseña (AES-GCM), así que una migración nunca
     puede producir datos inventados ni una restauración parcial en
     silencio. Si la versión es más nueva que la app, no se reconoce
     o no autentica, el error explica en español qué versión es, qué
     se puede hacer y que los datos actuales no se han tocado. */
  const BACKUP_FORMAT_VERSION = 3;
  const BACKUP_MIGRATABLE_VERSIONS = [1, 2];

  function backupVersionError(formatVersion, detail) {
    const shown = Number.isSafeInteger(formatVersion) ? "la versión " + formatVersion : "una versión no reconocible";
    const failure = new Error("Esta copia cifrada usa " + shown + " del formato y esta versión de Mi Todo usa la versión " + BACKUP_FORMAT_VERSION + ". " + detail + " No se ha restaurado nada y tus datos actuales no se han tocado.");
    failure.code = "BACKUP_FORMAT_VERSION";
    failure.formatVersion = Number.isSafeInteger(formatVersion) ? formatVersion : null;
    return failure;
  }

  // Inspección sin contraseña, para que la interfaz avise antes de
  // pedirla: { ok, formatVersion, migratable, message }.
  function inspectEncryptedBackup(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) ||
        (raw.app !== "Mi Todo · Copia cifrada" && raw.app !== "Mi Día 2.0 · Copia cifrada")) {
      return { ok: false, formatVersion: null, migratable: false, message: "El archivo no es una copia cifrada de Mi Todo. Tus datos actuales no se han tocado." };
    }
    const formatVersion = Number.isSafeInteger(raw.formatVersion) ? raw.formatVersion : null;
    if (!raw.crypto?.keyEnvelope || !raw.payload) {
      return { ok: false, formatVersion, migratable: false, message: "La copia cifrada está incompleta (falta la clave o el contenido cifrado) y no se puede restaurar. Tus datos actuales no se han tocado." };
    }
    if (formatVersion === BACKUP_FORMAT_VERSION) {
      return { ok: true, formatVersion, migratable: false, message: "Copia cifrada en el formato actual (versión " + BACKUP_FORMAT_VERSION + ")." };
    }
    if (BACKUP_MIGRATABLE_VERSIONS.includes(formatVersion)) {
      return { ok: true, formatVersion, migratable: true, message: "Copia cifrada antigua (versión " + formatVersion + " del formato). Se intentará migrar al formato actual al descifrarla; solo se restaurará si la contraseña la autentica por completo." };
    }
    if (formatVersion !== null && formatVersion > BACKUP_FORMAT_VERSION) {
      return { ok: false, formatVersion, migratable: false, message: "Esta copia se creó con una versión más nueva de Mi Todo (formato " + formatVersion + "). Actualiza Mi Todo y vuelve a intentarlo. Tus datos actuales no se han tocado." };
    }
    return { ok: false, formatVersion, migratable: false, message: "No se reconoce la versión del formato de esta copia y no se puede restaurar con seguridad. Tus datos actuales no se han tocado." };
  }

  // Declaración de cuarentena dentro de la copia (B-07): solo tipo,
  // identificador, motivo y fecha; nunca contenido personal.
  function sanitizeQuarantineDeclaration(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter(entry => entry && (entry.kind === "attachment" || entry.kind === "vault-entry") &&
        typeof entry.id === "string" && entry.id && entry.id.length <= 256)
      .slice(0, 200)
      .map(entry => ({
        kind: entry.kind,
        id: entry.id,
        reason: String(entry.reason || "Registro dañado apartado en cuarentena.").slice(0, 300),
        detectedAt: String(entry.detectedAt || "").slice(0, 64)
      }));
  }

  async function exportEncryptedBackup(password, data, attachments, options = {}) {
    if (!activeKey || !data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(attachments)) {
      throw new Error("La sesión no está desbloqueada o los datos de la copia no son válidos.");
    }
    if (attachments.length > 5000) throw new Error("La copia contiene demasiados archivos adjuntos.");
    // B-40: verificar la maestra con el bloqueo por intentos.
    await verifyMasterPassword(password);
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
        throw new Error("La copia supera el límite prudente de 40 MB de adjuntos para evitar picos de memoria en el dispositivo. Reduce los archivos antes de crearla.");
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
      formatVersion: BACKUP_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      data,
      attachments: packed
    };
    // B-07: si algún registro quedó en cuarentena y no entra en la
    // copia, se declara dentro de la propia copia cifrada.
    const quarantine = sanitizeQuarantineDeclaration(options.quarantine);
    if (quarantine.length) payload.quarantine = quarantine;
    // Copia parcial declarada (test.106): qué adjuntos quedan fuera
    // viaja dentro de la propia copia cifrada, saneado. Auditoría 4
    // (seguridad E-1): también los excluidos por ausencia/daño
    // (options.excludedAttachments, p. ej. de una instantánea
    // exportada) se fusionan en esa declaración dentro del archivo,
    // para que al restaurar en otro iPhone se declare qué falta.
    const backup97 = globalThis.MiDiaBackup97;
    let partialBackup = null;
    if (backup97 && typeof backup97.mergePartialBackupDeclaration === "function") {
      partialBackup = backup97.mergePartialBackupDeclaration(
        options.partialBackup, options.excludedAttachments,
        { includedCount: packed.length, includedBytes: totalBytes });
    } else if (backup97 && backup97.sanitizePartialBackupDeclaration) {
      partialBackup = backup97.sanitizePartialBackupDeclaration(options.partialBackup);
      if (!partialBackup && Array.isArray(options.excludedAttachments) &&
          options.excludedAttachments.length) {
        // Sin la fusión de backup97 no se exporta una copia parcial
        // sin declarar: mejor un error visible que un archivo mudo.
        throw new Error("No se ha podido declarar dentro de la copia qué archivos quedan fuera; no se ha creado el archivo. Cierra y vuelve a abrir la app e inténtalo de nuevo.");
      }
    } else if (Array.isArray(options.excludedAttachments) &&
        options.excludedAttachments.length) {
      throw new Error("No se ha podido declarar dentro de la copia qué archivos quedan fuera; no se ha creado el archivo. Cierra y vuelve a abrir la app e inténtalo de nuevo.");
    }
    if (partialBackup) payload.partialBackup = partialBackup;
    const encryptedPayload = await MiDiaCrypto.encryptJson(backupKey, payload, "backup-payload", "mi-dia-backup-v" + BACKUP_FORMAT_VERSION);
    return {
      app: "Mi Todo · Copia cifrada",
      formatVersion: BACKUP_FORMAT_VERSION,
      crypto: { keyEnvelope },
      payload: encryptedPayload
    };
  }

  // Convierte una instantánea interna descifrada (db.js,
  // getAutoSnapshotPayload) en una copia manual cifrada con
  // contraseña, lista para compartir a Archivos con un toque.
  async function exportAutoSnapshotBackup(password, snapshotPayload, options = {}) {
    if (!snapshotPayload || typeof snapshotPayload !== "object" || Array.isArray(snapshotPayload) ||
        !snapshotPayload.data || typeof snapshotPayload.data !== "object" || Array.isArray(snapshotPayload.data) ||
        !Array.isArray(snapshotPayload.attachments)) {
      throw new Error("La instantánea no tiene un formato válido para exportarla como copia.");
    }
    const attachments = snapshotPayload.attachments.map(item => {
      if (!item || typeof item.data !== "string") throw new Error("La instantánea contiene un adjunto no válido y no se ha exportado.");
      return {
        id: item.id,
        documentId: item.documentId,
        name: item.name,
        type: item.type,
        createdAt: item.createdAt,
        blob: new Blob([MiDiaCrypto.fromBase64(item.data)], { type: item.type || "application/octet-stream" })
      };
    });
    /* Los adjuntos de la instantánea que ya no están en el
       dispositivo o están dañados (snapshotPayload.excludedAttachments)
       viajan declarados dentro del archivo, fusionados con la
       parcialidad por tamaño/conteo del plan: al restaurar en otro
       iPhone la copia se declara parcial por ese motivo también. */
    return exportEncryptedBackup(password, snapshotPayload.data, attachments, {
      quarantine: snapshotPayload.quarantine,
      partialBackup: options && options.partialBackup,
      excludedAttachments: snapshotPayload.excludedAttachments
    });
  }

  async function decryptEncryptedBackup(raw, password) {
    const inspection = inspectEncryptedBackup(raw);
    if (!inspection.ok) {
      if (inspection.formatVersion !== null && inspection.formatVersion !== BACKUP_FORMAT_VERSION) {
        throw backupVersionError(inspection.formatVersion, inspection.formatVersion > BACKUP_FORMAT_VERSION
          ? "Actualiza Mi Todo a la versión más reciente y vuelve a intentarlo; esta copia no se puede abrir con una versión anterior de la app."
          : "No se puede migrar con seguridad a esta versión de Mi Todo.");
      }
      const failure = new Error(inspection.message);
      failure.code = "BACKUP_FORMAT_VERSION";
      failure.formatVersion = inspection.formatVersion;
      throw failure;
    }
    const outerVersion = inspection.formatVersion;
    await assertBackupNotBlocked();
    let backupKey;
    try {
      backupKey = await MiDiaCrypto.unwrapDataKey(raw.crypto.keyEnvelope, password);
    } catch (error) {
      if (error?.message === "Contraseña incorrecta o clave dañada.") {
        const lockout = await registerBackupFailure();
        if (lockout) throw lockout;
        throw new Error("Contraseña incorrecta o clave de la copia dañada. No se ha restaurado nada y tus datos actuales no se han tocado.");
      }
      throw error;
    }
    await resetBackupLockout();
    // Migración B-14: en copias antiguas la carga pudo cifrarse con
    // el identificador de su versión o con el actual; se prueban
    // ambos y solo vale el que el cifrado autentique.
    const aadCandidates = [...new Set(["mi-dia-backup-v" + outerVersion, "mi-dia-backup-v" + BACKUP_FORMAT_VERSION])];
    let payload = null, lastError = null;
    for (const aad of aadCandidates) {
      try {
        payload = await MiDiaCrypto.decryptJson(backupKey, raw.payload, "backup-payload", aad);
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!payload) {
      if (outerVersion !== BACKUP_FORMAT_VERSION) {
        throw backupVersionError(outerVersion, "Se ha intentado migrarla, pero su contenido no se ha podido autenticar con esa contraseña: puede que la contraseña no sea la de esta copia o que el archivo esté dañado. Comprueba la contraseña y, si sigue fallando, usa una copia más reciente.");
      }
      throw new Error("El contenido cifrado de la copia no se ha podido autenticar: puede que el archivo esté dañado. No se ha restaurado nada y tus datos actuales no se han tocado.");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
        (payload.app !== "Mi Todo" && payload.app !== "Mi Día 2.0") ||
        !payload.data || typeof payload.data !== "object" || Array.isArray(payload.data)) {
      throw new Error("El contenido de la copia está incompleto o no es válido. No se ha restaurado nada y tus datos actuales no se han tocado.");
    }
    const innerVersion = Number.isSafeInteger(payload.formatVersion) ? payload.formatVersion : outerVersion;
    if (innerVersion > BACKUP_FORMAT_VERSION) {
      throw backupVersionError(innerVersion, "Actualiza Mi Todo a la versión más reciente y vuelve a intentarlo.");
    }
    // Normalización de copias antiguas: adjuntos y fecha pueden no
    // existir en formatos viejos; se completan sin inventar datos.
    if (payload.attachments === undefined && innerVersion < BACKUP_FORMAT_VERSION) payload.attachments = [];
    if (!Number.isFinite(Date.parse(payload.exportedAt || "")) && innerVersion < BACKUP_FORMAT_VERSION) {
      payload.exportedAt = new Date(0).toISOString();
    }
    if (!Array.isArray(payload.attachments) || payload.attachments.length > 5000 ||
        !Number.isFinite(Date.parse(payload.exportedAt || ""))) {
      throw new Error("El contenido de la copia está incompleto o no es válido. No se ha restaurado nada y tus datos actuales no se han tocado.");
    }
    payload.migratedFrom = innerVersion < BACKUP_FORMAT_VERSION || outerVersion < BACKUP_FORMAT_VERSION
      ? Math.min(innerVersion, outerVersion)
      : null;
    payload.formatVersion = BACKUP_FORMAT_VERSION;
    payload.quarantine = sanitizeQuarantineDeclaration(payload.quarantine);
    payload.partialBackup = globalThis.MiDiaBackup97 &&
      typeof globalThis.MiDiaBackup97.sanitizePartialBackupDeclaration === "function"
      ? globalThis.MiDiaBackup97.sanitizePartialBackupDeclaration(payload.partialBackup)
      : (payload.partialBackup && typeof payload.partialBackup === "object" &&
          !Array.isArray(payload.partialBackup) ? payload.partialBackup : null);
    const seen = new Set();
    let totalBytes = 0;
    for (const item of payload.attachments) {
      if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id || item.id.length > 256 ||
          typeof item.documentId !== "string" || !item.documentId || item.documentId.length > 256 ||
          typeof item.data !== "string" || typeof item.name !== "string" || item.name.length > 255 ||
          typeof item.type !== "string" || item.type.length > 128 || !Number.isSafeInteger(item.size) || item.size < 0 ||
          seen.has(item.id)) {
        throw new Error("La copia contiene un archivo adjunto inválido o duplicado. No se ha restaurado nada y tus datos actuales no se han tocado.");
      }
      seen.add(item.id);
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(item.data) || item.data.length % 4 !== 0) {
        throw new Error("El contenido Base64 de un archivo adjunto no es válido. No se ha restaurado nada y tus datos actuales no se han tocado.");
      }
      // Validar el tamaño desde la longitud Base64 evita crear un Uint8Array
      // temporal que prepareBackup volvería a crear al reconstruir el Blob.
      const padding = item.data.endsWith("==") ? 2 : item.data.endsWith("=") ? 1 : 0;
      const decodedSize = item.data.length / 4 * 3 - padding;
      if (decodedSize !== item.size) throw new Error("El tamaño de un archivo adjunto no coincide con su contenido. No se ha restaurado nada y tus datos actuales no se han tocado.");
      totalBytes += decodedSize;
      if (totalBytes > 40 * 1024 * 1024) throw new Error("La copia supera el límite de 40 MB de archivos adjuntos. No se ha restaurado nada y tus datos actuales no se han tocado.");
    }
    return payload;
  }

  window.MiDiaSecurity = Object.freeze({ initialize, lock, getActiveKey, verifyMasterPassword, configureQuickPin, hasQuickPin, clearQuickPin, verifyQuickPin, exportEncryptedBackup, decryptEncryptedBackup, inspectEncryptedBackup, exportAutoSnapshotBackup, BACKUP_FORMAT_VERSION, registerSpeechStopper, stopAllSpeech, encryptLocalJson, decryptLocalJson });
})();
