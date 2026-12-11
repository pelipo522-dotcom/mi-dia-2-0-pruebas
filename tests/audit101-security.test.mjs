import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [cryptoSrc, securitySrc] = await Promise.all([read("crypto.js"), read("security.js")]);

// Contraseñas ficticias, solo para estos tests. Nunca son datos reales.
const CORRECT_PASSWORD = "Ficticia-Maestra-2026";
const WRONG_PASSWORD = "Ficticia-Equivocada-1";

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
// MiDiaStorage ficticio en memoria y el crypto real. Devuelve el harness para
// conducir la pantalla de desbloqueo como lo haría un usuario.
async function createHarness(envelope) {
  const dom = createDom();
  const store = new Map();
  let config = { keyEnvelope: envelope, createdAt: "2026-01-01T00:00:00.000Z" };
  let saveConfigCalls = 0;
  let unwrapCalls = 0;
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
      getSecurityConfig: async () => ({ ...config }),
      saveSecurityConfig: async (next) => {
        saveConfigCalls++;
        config = { keyEnvelope: next.keyEnvelope, createdAt: next.createdAt || config.createdAt };
        return true;
      },
      getEncryptedData: async () => ({ agenda: "ficticia" }),
      saveEncryptedData: async () => true,
      clearEncryptedAttachments: async () => true,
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
    get saveConfigCalls() { return saveConfigCalls; },
    getConfig: () => ({ ...config }),
    async startUnlock() {
      let resolved = null;
      const done = security.initialize();
      done.then((result) => { resolved = result; });
      await waitFor(() => dom.byId.get("securityForm")?.listeners.submit, "formulario de desbloqueo");
      return {
        get resolved() { return resolved; },
        async attempt(password) {
          await waitFor(() => dom.byId.get("securityForm")?.listeners.submit, "formulario de desbloqueo");
          const rendersBefore = dom.renders;
          dom.byId.get("masterPassword").value = password;
          dom.byId.get("securityForm").listeners.submit({ preventDefault() {} });
          await waitFor(
            () => resolved !== null || dom.renders > rendersBefore,
            "resultado del intento de desbloqueo"
          );
          return dom.errorText();
        },
      };
    },
  };
}

test("A-07: cinco intentos fallidos con la contraseña maestra bloquean el sexto durante 30 s", async () => {
  const envelope = await mintEnvelope(600000);
  const harness = await createHarness(envelope);
  const session = await harness.startUnlock();
  for (let i = 0; i < 4; i++) {
    const error = await session.attempt(WRONG_PASSWORD);
    assert.equal(error, "Contraseña incorrecta o clave dañada.");
  }
  const fifth = await session.attempt(WRONG_PASSWORD);
  assert.match(fifth, /^Demasiados intentos\. Espera 30 segundos/);
  const callsBefore = harness.unwrapCalls;
  const sixth = await session.attempt(WRONG_PASSWORD);
  assert.match(sixth, /^Demasiados intentos\. Espera \d+ segundos/);
  assert.equal(harness.unwrapCalls, callsBefore, "El intento bloqueado no debe derivar la clave");
  assert.equal(harness.unwrapCalls, 5);
});

test("A-07: un desbloqueo correcto resetea el contador de intentos fallidos", async () => {
  const envelope = await mintEnvelope(600000);
  const harness = await createHarness(envelope);
  const session = await harness.startUnlock();
  for (let i = 0; i < 4; i++) await session.attempt(WRONG_PASSWORD);
  await session.attempt(CORRECT_PASSWORD);
  assert.ok(session.resolved, "El desbloqueo correcto debe resolver initialize()");
  // Nueva pantalla de desbloqueo en la misma sesión: el contador debe estar a cero.
  const again = await harness.startUnlock();
  const error = await again.attempt(WRONG_PASSWORD);
  assert.equal(error, "Contraseña incorrecta o clave dañada.", "Tras el éxito, un fallo aislado no debe bloquear");
});

test("A-07: un sobre con formato incompatible no cuenta como intento fallido", async () => {
  const bad = {
    version: 99,
    kdf: "PBKDF2-SHA-256",
    iterations: 600000,
    salt: "AAAAAAAAAAAAAAAAAAAAAA==",
    iv: "AAAAAAAAAAAAAAAA",
    wrappedKey: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  };
  const harness = await createHarness(bad);
  const session = await harness.startUnlock();
  for (let i = 0; i < 6; i++) {
    const error = await session.attempt(WRONG_PASSWORD);
    assert.equal(error, "Formato de clave no compatible.");
  }
  // El rechazo de formato es anterior a cualquier derivación (crypto.js
  // comprueba version/kdf/algoritmo antes de derivePasswordKey), así que
  // estos 6 intentos nunca activan el bloqueo aunque unwrapDataKey se invoque.
});

test("A-23: un sobre antiguo (310 000) sigue desbloqueando y queda migrado a 600 000", async () => {
  const envelope = await mintEnvelope(310000);
  assert.equal(envelope.iterations, 310000);
  const harness = await createHarness(envelope);
  const session = await harness.startUnlock();
  await session.attempt(CORRECT_PASSWORD);
  assert.ok(session.resolved, "El sobre antiguo debe desbloquear");
  assert.equal(harness.saveConfigCalls, 1, "El desbloqueo debe guardar el sobre migrado una vez");
  const migrated = harness.getConfig().keyEnvelope;
  assert.equal(migrated.iterations, 600000);
  assert.equal(migrated.version, 1);
  assert.equal(migrated.kdf, "PBKDF2-SHA-256");
  assert.equal(harness.getConfig().createdAt, "2026-01-01T00:00:00.000Z", "La migración conserva la fecha de creación");
  // El sobre migrado desbloquea y una contraseña incorrecta sigue fallando.
  const again = await harness.startUnlock();
  const wrong = await again.attempt(WRONG_PASSWORD);
  assert.equal(wrong, "Contraseña incorrecta o clave dañada.");
  await again.attempt(CORRECT_PASSWORD);
  assert.ok(again.resolved, "El sobre migrado debe desbloquear");
  assert.equal(harness.saveConfigCalls, 1, "El sobre ya migrado no debe re-escribirse");
});

test("A-23: un sobre ya creado con 600 000 iteraciones no se re-escribe al desbloquear", async () => {
  const envelope = await mintEnvelope(600000);
  const harness = await createHarness(envelope);
  const session = await harness.startUnlock();
  await session.attempt(CORRECT_PASSWORD);
  assert.ok(session.resolved);
  assert.equal(harness.saveConfigCalls, 0);
  assert.equal(harness.getConfig().keyEnvelope.iterations, 600000);
});

test("A-07/B-03: el desbloqueo maestro usa 5 intentos / 30 s la primera vez y 5 min al reincidir, con el bloqueo persistido", () => {
  assert.match(securitySrc, /let masterAttempts = 0;/);
  assert.match(securitySrc, /let masterBlockedUntil = 0;/);
  assert.match(securitySrc, /let masterLockoutLevel = 0;/);
  assert.match(securitySrc, /masterAttempts >= 5/);
  assert.match(securitySrc, /masterBlockedUntil = Date\.now\(\) \+ masterLockoutDurationMs\(\);/);
  assert.match(securitySrc, /function masterLockoutDurationMs\(\) \{\s*return masterLockoutLevel > 0 \? 300000 : 30000;\s*\}/);
  assert.match(securitySrc, /masterAttempts = 0;\s*masterBlockedUntil = 0;/);
  assert.match(securitySrc, /Demasiados intentos\. Espera/);
  assert.doesNotMatch(securitySrc, /\b(confirm|prompt|alert)\s*\(/);
});

test("A-23: PBKDF2-HMAC-SHA-256 usa 600 000 iteraciones y el sobre guarda las suyas", () => {
  assert.match(cryptoSrc, /const ITERATIONS = 600000;/);
  assert.match(cryptoSrc, /kdf: "PBKDF2-SHA-256",\n\s*iterations,/);
  assert.match(cryptoSrc, /derivePasswordKey\(password, salt, envelope\.iterations\)/);
  assert.match(cryptoSrc, /iterations: ITERATIONS,/);
  assert.doesNotMatch(cryptoSrc, /\b(confirm|prompt|alert)\s*\(/);
});

test("A-23: al desbloquear con éxito con un sobre antiguo se re-envuelve con los parámetros actuales", () => {
  assert.match(securitySrc, /const needsMigration = Number\(config\.keyEnvelope\.iterations\) !== MiDiaCrypto\.iterations;/);
  assert.match(securitySrc, /unwrapDataKey\(config\.keyEnvelope, password, \{ extractable: needsMigration \}\)/);
  assert.match(securitySrc, /await MiDiaCrypto\.wrapDataKey\(dataKey, password\)/);
  assert.match(securitySrc, /saveSecurityConfig\(\{ keyEnvelope: migratedEnvelope, createdAt: config\.createdAt \}\)/);
  // La clave solo se desenvuelve extraíble cuando toca migrar; por defecto
  // sigue siendo no extraíble.
  assert.match(cryptoSrc, /options\.extractable === true/);
});

test("A-24: hay Content-Security-Policy sin 'unsafe-inline' en scripts y no quedan manejadores inline", async () => {
  const [html, app, sports] = await Promise.all([read("index.html"), read("app.js"), read("sports.js")]);
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(csp, "falta la meta CSP en index.html");
  const policy = csp[1];
  assert.match(policy, /script-src 'self'/);
  assert.doesNotMatch(policy, /script-src[^;]*'unsafe-inline'/);
  assert.doesNotMatch(policy, /'unsafe-eval'/);
  assert.match(policy, /style-src 'self' 'unsafe-inline'/);
  assert.match(policy, /img-src 'self' data: blob: https:/);
  assert.match(policy, /connect-src 'self' https:/);
  assert.match(policy, /object-src 'none'/);
  // frame-ancestors NO va en la meta: el navegador lo ignora cuando la CSP
  // llega por <meta> (solo vale como cabecera, y GitHub Pages no envía
  // cabeceras propias), así que no se incluye para no generar un error de consola.
  assert.doesNotMatch(policy, /frame-ancestors/);
  // Ningún manejador inline en el HTML generado: los dos onerror que había
  // (imagen de noticias en app.js y tarjeta de noticias en sports.js) ahora
  // son listeners delegados en fase de captura.
  assert.doesNotMatch(app, /onerror="/);
  assert.doesNotMatch(sports, /onerror="/);
  assert.doesNotMatch(app + sports, /on(click|load|submit|change|input|focus)="[^"]*"/);
  assert.match(app, /img\.classList\.contains\("news-image"\)/);
  assert.match(sports, /img\.classList\.contains\("sports-news-img"\)/);
});

test("A-29: scripts/fetch-news.mjs solo emite titulares públicos, sin claves de datos personales", async () => {
  const src = await read("scripts/fetch-news.mjs");
  // Las claves que el robot escribe en cada titular de news.json.
  const allowed = new Set(["title", "url", "date", "source", "image", "description", "id", "publisher", "sport", "summary"]);
  const emitted = new Set();
  for (const m of src.matchAll(/items\.push\(\{\s*([\s\S]*?)\}\);/g)) {
    for (const k of m[1].matchAll(/^\s*([A-Za-z_$][\w$]*)\s*:/gm)) emitted.add(k[1]);
  }
  assert.ok(emitted.size >= 6, "no se detectaron las claves emitidas por el robot");
  for (const key of emitted) assert.ok(allowed.has(key), "el robot emite una clave no prevista: " + key);
  // Ninguna clave de datos personales aparece en el script del robot.
  for (const word of ["email", "password", "token", "phone", "teléfono", "address", "latitude", "longitude", "latitud", "longitud", "userId", "nombre", "apellido", "dni", "location", "domicilio", "nacimiento"]) {
    assert.ok(!src.toLowerCase().includes(word), "fetch-news.mjs menciona datos personales: " + word);
  }
});
