import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [cryptoSrc, securitySrc, appSrc, dbSrc] = await Promise.all([
  read("crypto.js"), read("security.js"), read("app.js"), read("db.js"),
]);

// Contraseñas ficticias, solo para estos tests. Nunca son datos reales.
const CORRECT_PASSWORD = "Ficticia-Maestra-2026";
const WRONG_PASSWORD = "Ficticia-Equivocada-1";
const SHORT_PASSWORD = "corta123"; // 8 caracteres: corta y además incorrecta.

async function waitFor(condition, label, timeoutMs = 20000) {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error("Tiempo agotado esperando: " + label);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

// Contexto mínimo con el crypto real para crear sobres de clave ficticios.
const mintContext = (() => {
  const sandbox = {
    console,
    crypto: globalThis.crypto,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(cryptoSrc, sandbox, { filename: "crypto.js" });
  return sandbox.MiDiaCrypto;
})();

async function mintEnvelope(iterations) {
  const dataKey = await mintContext.createDataKey();
  return mintContext.wrapDataKey(dataKey, CORRECT_PASSWORD, { iterations });
}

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
      const form = { listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; } };
      byId.set("securityForm", form);
      byId.set("masterPassword", { value: "", focus() {} });
      byId.set("securitySubmit", { disabled: false, textContent: "" });
      byId.set("confirmPassword", { value: "" });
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

// Carga security.js en un contexto vm nuevo (estado en memoria limpio) con un
// MiDiaStorage ficticio. `shared` representa el IndexedDB del dispositivo:
// sobrevive a la "recarga" (nuevo contexto vm) porque se comparte entre
// harnesses, igual que el store security real.
async function createHarness(envelope, shared) {
  const dom = createDom();
  const store = new Map();
  let unwrapCalls = 0;
  let savedData = null;
  const sandbox = {
    console,
    crypto: globalThis.crypto,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    document: { getElementById: (id) => dom.byId.get(id) ?? null },
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
    MiDiaStorage: {
      getSecurityConfig: async () => (shared.config ? { ...shared.config } : null),
      saveSecurityConfig: async (next) => {
        shared.config = { keyEnvelope: next.keyEnvelope, createdAt: next.createdAt || shared.config?.createdAt };
        return true;
      },
      getEncryptedData: async () => savedData ?? { agenda: "ficticia" },
      saveEncryptedData: async (key, value) => { savedData = value; return true; },
      getAllEncryptedAttachments: async () => [],
      clearEncryptedAttachments: async () => true,
      getSecurityLockout: async (scope) => {
        const record = shared.lockout.get(scope);
        return record ? { ...record } : null;
      },
      saveSecurityLockout: async (scope, state) => {
        shared.lockout.set(scope, { ...state });
        return true;
      },
    },
    MiDiaMigrationStorage: {
      getAllAttachments: async () => [],
      clearLegacyAttachments: async () => true,
    },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(cryptoSrc, sandbox, { filename: "crypto.js" });
  const realCrypto = sandbox.MiDiaCrypto;
  const countingCrypto = {};
  for (const key of Object.keys(realCrypto)) countingCrypto[key] = realCrypto[key];
  countingCrypto.unwrapDataKey = async (...args) => {
    unwrapCalls++;
    return realCrypto.unwrapDataKey(...args);
  };
  sandbox.MiDiaCrypto = countingCrypto;
  vm.runInContext(securitySrc, sandbox, { filename: "security.js" });

  const security = sandbox.MiDiaSecurity;
  return {
    dom,
    get unwrapCalls() { return unwrapCalls; },
    async startSession() {
      let resolved = null;
      const done = security.initialize();
      done.then((result) => { resolved = result; });
      await waitFor(() => dom.byId.get("securityForm")?.listeners.submit, "formulario de seguridad");
      return {
        get resolved() { return resolved; },
        async attempt(password, confirmation) {
          await waitFor(() => dom.byId.get("securityForm")?.listeners.submit, "formulario de seguridad");
          const rendersBefore = dom.renders;
          dom.byId.get("masterPassword").value = password;
          if (confirmation !== undefined) dom.byId.get("confirmPassword").value = confirmation;
          dom.byId.get("securityForm").listeners.submit({ preventDefault() {} });
          await waitFor(
            () => resolved !== null || dom.renders > rendersBefore,
            "resultado del intento"
          );
          return {
            error: dom.errorText(),
            password: dom.byId.get("masterPassword")?.value,
            confirmation: dom.byId.get("confirmPassword")?.value,
          };
        },
      };
    },
  };
}

function freshShared(envelope) {
  return {
    config: envelope ? { keyEnvelope: envelope, createdAt: "2026-01-01T00:00:00.000Z" } : null,
    lockout: new Map(),
  };
}

test("B-01: los formularios de contraseña y PIN usan novalidate y validación JS, sin globo nativo", () => {
  // security.js: formulario de la pantalla de seguridad.
  assert.match(securitySrc, /<form id="securityForm" autocomplete="off" novalidate>/);
  assert.doesNotMatch(securitySrc, /minlength="12"/);
  // app.js: bóveda (acceso e importación), diálogo de copia y PIN rápido.
  assert.match(appSrc, /<form id="vaultAccessForm" data-vault-form="access" autocomplete="off" novalidate>/);
  assert.match(appSrc, /<form id="vaultImportForm" data-vault-form="import" autocomplete="off" novalidate>/);
  assert.match(appSrc, /<form id="backupPasswordForm" autocomplete="off" novalidate>/);
  assert.match(appSrc, /<form id="quickPinForm" autocomplete="off" novalidate>/);
  assert.doesNotMatch(appSrc, /minlength="12"/);
  // El PIN ya no tiene pattern nativo: la validación vive en JS
  // (configureQuickPin / verifyQuickPin, /^\d{4,6}$/) y el error se muestra
  // en #quickPinError o con un toast, nunca con el globo del navegador.
  assert.doesNotMatch(appSrc, /pattern="\[0-9\]\{4,6\}"/);
  assert.match(securitySrc, /\/\^\\d\{4,6\}\$\//);
  assert.match(appSrc, /id="quickPinError" class="security-error"/);
});

test("B-01: el diálogo de copia no bloquea la contraseña corta: llega al desbloqueo", () => {
  // Sin minlength y sin comprobación de longitud en el submit: una
  // contraseña corta fluye hasta unwrapDataKey, que la rechaza con el
  // mensaje en español de crypto.js («La contraseña maestra debe tener al
  // menos 12 caracteres.»), visible en un toast; nunca con el globo nativo
  // en inglés ni en silencio.
  assert.doesNotMatch(appSrc, /backupPasswordInput"\)\.value;if\(value\.length<12\)/);
  assert.doesNotMatch(appSrc, /setCustomValidity/);
  assert.doesNotMatch(appSrc, /reportValidity/);
  assert.match(appSrc, /addEventListener\("submit",event=>\{event\.preventDefault\(\);finish\(document\.getElementById\("backupPasswordInput"\)\.value\)\},\{once:true\}\)/);
});

test("B-01: la comprobación de longitud de la pantalla de seguridad ya no es código muerto", () => {
  assert.match(securitySrc, /if \(mode === "setup" && password\.length < 12\) \{\s*show\("Utiliza al menos 12 caracteres\."\);/);
  assert.match(securitySrc, /if \(mode === "setup" && password !== confirmation\) \{\s*show\("Las contraseñas no coinciden\."\);/);
  // El error se muestra sin borrar lo escrito: se restaura tras el re-render.
  assert.match(securitySrc, /const previousPassword = document\.getElementById\("masterPassword"\)\?\.value \|\| "";/);
  assert.match(securitySrc, /if \(passwordInput\) passwordInput\.value = previousPassword;/);
  assert.match(securitySrc, /if \(confirmationInput\) confirmationInput\.value = previousConfirmation;/);
});

test("B-01: una contraseña corta en modo setup muestra el error y conserva lo escrito", async () => {
  const harness = await createHarness(null, freshShared(null));
  const session = await harness.startSession();
  const result = await session.attempt(SHORT_PASSWORD, SHORT_PASSWORD);
  assert.equal(result.error, "Utiliza al menos 12 caracteres.");
  assert.equal(result.password, SHORT_PASSWORD, "La contraseña escrita no debe borrarse al mostrar el error");
  assert.equal(result.confirmation, SHORT_PASSWORD, "La confirmación escrita no debe borrarse al mostrar el error");
  assert.equal(session.resolved, null, "No debe crearse la protección con una contraseña corta");
});

test("B-01: las contraseñas que no coinciden muestran el error y conservan lo escrito", async () => {
  const harness = await createHarness(null, freshShared(null));
  const session = await harness.startSession();
  const result = await session.attempt("Ficticia-Maestra-2026", "Ficticia-Distinta-99");
  assert.equal(result.error, "Las contraseñas no coinciden.");
  assert.equal(result.password, "Ficticia-Maestra-2026");
  assert.equal(result.confirmation, "Ficticia-Distinta-99");
  assert.equal(session.resolved, null);
});

test("B-01: una contraseña corta en modo desbloqueo muestra un error visible en español y no consume intentos", async () => {
  const envelope = await mintEnvelope(600000);
  const harness = await createHarness(envelope, freshShared(envelope));
  const session = await harness.startSession();
  // Sin minlength nativo, el envío llega al desbloqueo: crypto.js rechaza
  // la contraseña corta con su propio mensaje en español (visible en el
  // <p class="security-error"> de la app, nunca con el globo nativo en
  // inglés ni en silencio). No es «Contraseña incorrecta» porque la
  // derivación ni siquiera arranca con menos de 12 caracteres, y ese
  // intento no cuenta para el bloqueo: hacen falta 5 largas incorrectas.
  const result = await session.attempt(SHORT_PASSWORD);
  assert.equal(result.error, "La contraseña maestra debe tener al menos 12 caracteres.");
  assert.equal(result.password, SHORT_PASSWORD, "La contraseña escrita no debe borrarse al mostrar el error");
  for (let i = 0; i < 4; i++) {
    const wrong = await session.attempt(WRONG_PASSWORD);
    assert.equal(wrong.error, "Contraseña incorrecta o clave dañada.");
  }
  const fifth = await session.attempt(WRONG_PASSWORD);
  assert.match(fifth.error, /^Demasiados intentos\. Espera 30 segundos/);
});

test("B-01: una configuración válida con contraseñas largas sigue creando la protección", async () => {
  const harness = await createHarness(null, freshShared(null));
  const session = await harness.startSession();
  await session.attempt(CORRECT_PASSWORD, CORRECT_PASSWORD);
  assert.ok(session.resolved, "La configuración válida debe resolver initialize()");
  assert.equal(session.resolved.migrated, true);
});

test("B-03: db.js persiste el bloqueo en el store security (registro lockout-master / lockout-vault)", () => {
  assert.match(dbSrc, /async function getSecurityLockout\(scope\)/);
  assert.match(dbSrc, /async function saveSecurityLockout\(scope, state\)/);
  assert.match(dbSrc, /objectStore\(SECURITY\)\.get\("lockout-" \+ scope\)/);
  assert.match(dbSrc, /store\.put\(\{ id: "lockout-" \+ scope, attempts, blockedUntil, level \}\)/);
  assert.match(dbSrc, /getSecurityLockout, saveSecurityLockout,/);
  // Solo contadores y marcas de tiempo: nunca contraseñas ni claves.
  assert.doesNotMatch(dbSrc, /getSecurityLockout[\s\S]{0,1200}password/i);
  assert.doesNotMatch(dbSrc, /saveSecurityLockout[\s\S]{0,1200}password/i);
  // El bloqueo no necesita subir la versión de la base: el store security
  // ya existe desde DB_VERSION 3.
  assert.match(dbSrc, /const DB_VERSION = 3;/);
});

test("B-03: security.js lee y escribe el bloqueo persistido y escala a 5 min al reincidir", () => {
  assert.match(securitySrc, /await refreshMasterLockout\(\);/);
  assert.match(securitySrc, /await writeMasterLockout\(\);/);
  assert.match(securitySrc, /masterBlockedUntil = Date\.now\(\) \+ masterLockoutDurationMs\(\);/);
  assert.match(securitySrc, /function masterLockoutDurationMs\(\) \{\s*return masterLockoutLevel > 0 \? 300000 : 30000;\s*\}/);
  assert.match(securitySrc, /MiDiaStorage\.getSecurityLockout\("master"\)/);
  assert.match(securitySrc, /MiDiaStorage\.saveSecurityLockout\("master", \{ attempts: masterAttempts, blockedUntil: masterBlockedUntil, level: masterLockoutLevel \}\)/);
  assert.match(securitySrc, /Espera " \+ Math\.ceil\(seconds \/ 60\) \+ " minutos/);
  // Si el almacenamiento no ofrece estas funciones, el bloqueo sigue
  // funcionando solo en memoria: no debe romperse nada.
  assert.match(securitySrc, /if \(typeof MiDiaStorage\.getSecurityLockout !== "function"\) return null;/);
  assert.match(securitySrc, /if \(typeof MiDiaStorage\.saveSecurityLockout !== "function"\) return;/);
  assert.doesNotMatch(securitySrc, /\b(confirm|prompt|alert)\s*\(/);
});

test("B-03: el bloqueo de la contraseña maestra sobrevive a una recarga de la página", async () => {
  const envelope = await mintEnvelope(600000);
  const shared = freshShared(envelope);
  const before = await createHarness(envelope, shared);
  const session = await before.startSession();
  for (let i = 0; i < 4; i++) {
    const result = await session.attempt(WRONG_PASSWORD);
    assert.equal(result.error, "Contraseña incorrecta o clave dañada.");
  }
  const fifth = await session.attempt(WRONG_PASSWORD);
  assert.match(fifth.error, /^Demasiados intentos\. Espera 30 segundos/);
  const stored = shared.lockout.get("master");
  assert.ok(stored, "El bloqueo debe quedar guardado en el store security");
  assert.ok(stored.blockedUntil > Date.now(), "El bloqueo guardado debe seguir vigente");
  assert.equal(stored.level, 1);
  assert.equal(stored.attempts, 0);

  // "Recarga": contexto vm nuevo, mismo almacén compartido.
  const after = await createHarness(envelope, shared);
  const reloaded = await after.startSession();
  const blocked = await reloaded.attempt(WRONG_PASSWORD);
  assert.match(blocked.error, /^Demasiados intentos\. Espera \d+ segundos/);
  assert.equal(after.unwrapCalls, 0, "El intento bloqueado tras recargar no debe derivar la clave");
  assert.equal(reloaded.resolved, null);
});

test("B-03: tras expirar el bloqueo, reincidir escala a 5 minutos", async () => {
  const envelope = await mintEnvelope(600000);
  const shared = freshShared(envelope);
  const first = await createHarness(envelope, shared);
  const firstSession = await first.startSession();
  for (let i = 0; i < 5; i++) await firstSession.attempt(WRONG_PASSWORD);
  assert.equal(shared.lockout.get("master").level, 1);

  // Simula que pasan los 30 s: el bloqueo guardado ya expiró.
  shared.lockout.get("master").blockedUntil = Date.now() - 1000;
  const second = await createHarness(envelope, shared);
  const secondSession = await second.startSession();
  let fifth;
  for (let i = 0; i < 5; i++) fifth = await secondSession.attempt(WRONG_PASSWORD);
  assert.match(fifth.error, /^Demasiados intentos\. Espera 5 minutos/);
  assert.equal(shared.lockout.get("master").level, 2);
  assert.ok(shared.lockout.get("master").blockedUntil > Date.now() + 4 * 60 * 1000, "El segundo bloqueo debe durar 5 minutos");
});

test("B-03: un desbloqueo correcto borra el bloqueo persistido", async () => {
  const envelope = await mintEnvelope(600000);
  const shared = freshShared(envelope);
  const first = await createHarness(envelope, shared);
  const firstSession = await first.startSession();
  for (let i = 0; i < 5; i++) await firstSession.attempt(WRONG_PASSWORD);
  assert.equal(shared.lockout.get("master").level, 1);

  shared.lockout.get("master").blockedUntil = Date.now() - 1000;
  const second = await createHarness(envelope, shared);
  const secondSession = await second.startSession();
  await secondSession.attempt(CORRECT_PASSWORD);
  assert.ok(secondSession.resolved, "El desbloqueo correcto debe resolver initialize()");
  const cleared = shared.lockout.get("master");
  assert.equal(cleared.attempts, 0);
  assert.equal(cleared.blockedUntil, 0);
  assert.equal(cleared.level, 0);
});

test("B-03: la bóveda persiste su bloqueo y escala igual que la contraseña maestra", () => {
  assert.match(appSrc, /function vaultLockoutDurationMs\(\)\{return vaultLockoutLevel>0\?300000:30000\}/);
  assert.match(appSrc, /MiDiaStorage\.getSecurityLockout\("vault"\)/);
  assert.match(appSrc, /MiDiaStorage\.saveSecurityLockout\("vault",\{attempts:vaultFailedAttempts,blockedUntil:vaultBlockedUntil,level:vaultLockoutLevel\}\)/);
  assert.match(appSrc, /async function submitVaultAccess\(form\)\{[\s\S]*?await refreshVaultLockout\(\);/);
  assert.match(appSrc, /async function submitVaultAccess\(form\)\{[\s\S]*?if\(await noteVaultFailure\(\)\)throw new Error\(vaultBlockMessage\(\)\);/);
  assert.match(appSrc, /async function submitVaultAccess\(form\)\{[\s\S]*?await clearVaultLockout\(\);/);
  assert.match(appSrc, /async function submitVaultImport\(form\)\{[\s\S]*?await refreshVaultLockout\(\);/);
  assert.match(appSrc, /async function submitVaultImport\(form\)\{[\s\S]*?if\(await noteVaultFailure\(\)\)throw new Error\(vaultBlockMessage\(\)\);/);
  assert.match(appSrc, /async function submitVaultImport\(form\)\{[\s\S]*?await clearVaultLockout\(\);/);
  assert.match(appSrc, /Espera "\+Math\.ceil\(seconds\/60\)\+" minutos/);
});
