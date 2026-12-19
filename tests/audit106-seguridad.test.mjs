/* Auditoría 3 · frente seguridad/privacidad/voz (test.106).
   E-1 inyección por id, E-2 voz tras bloqueo, E-3 declaración de
   privacidad, P-3 repaso de oposiciones cifrado, P-5 CSV con
   fórmulas, P-6 esc() de respaldo. Solo datos ficticios.
   Los módulos son scripts clásicos: se cargan con import dinámico
   tras preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const speechCalls = { cancel: 0 };
const dispatched = [];
globalThis.window = {
  speechSynthesis: { cancel() { speechCalls.cancel++; } },
  dispatchEvent(event) { dispatched.push(event.type); return true; },
};
await import("../crypto.js");
/* En el navegador MiDiaCrypto cuelga de window y es global; en Node
   hay que exponerlo igual para que security.js lo encuentre. */
globalThis.MiDiaCrypto = globalThis.window.MiDiaCrypto;
await import("../security.js");
await import("../stored.js");
await import("../lottery.js");
await import("../lottery96.js");
await import("../finance96.js");
await import("../quiz.js");
const Security = globalThis.window.MiDiaSecurity;
const Stored = globalThis.window.MiDiaStored;
const Lottery = globalThis.window.MiDiaLottery;
const Finance = globalThis.window.MiDiaFinance96;
const Quiz = globalThis.window.MiDiaQuiz;

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    _data: data,
  };
}
function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector() { return null; },
    _handlers: handlers,
  };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/* ---------- E-2: la voz se para al bloquear ---------- */

test("stopAllSpeech avisa a los lectores registrados, emite el evento y cancela la síntesis", () => {
  const stopped = [];
  const off1 = Security.registerSpeechStopper(() => stopped.push("audiolibro"));
  const off2 = Security.registerSpeechStopper(() => stopped.push("asesor"));
  const before = speechCalls.cancel;
  const result = Security.stopAllSpeech();
  assert.deepEqual(stopped.sort(), ["asesor", "audiolibro"]);
  assert.equal(result.stopped, 2);
  assert.deepEqual(result.errors, []);
  assert.ok(dispatched.includes("mi-todo:stop-speech"));
  assert.equal(speechCalls.cancel, before + 1);
  off1(); off2();
  Security.stopAllSpeech();
  assert.equal(stopped.length, 2, "tras desregistrar no se vuelve a llamar");
});

test("un lector que lanza no impide parar a los demás ni cancelar la síntesis", () => {
  let reached = false;
  const offBad = Security.registerSpeechStopper(() => { throw new Error("fallo ficticio"); });
  const offGood = Security.registerSpeechStopper(() => { reached = true; });
  const before = speechCalls.cancel;
  const result = Security.stopAllSpeech();
  assert.equal(reached, true);
  assert.equal(result.errors.length, 1);
  assert.equal(speechCalls.cancel, before + 1);
  offBad(); offGood();
  assert.throws(() => Security.registerSpeechStopper("no-función"), /función/);
});

test("lock() para la voz aunque nadie llame a stopAllSpeech (maestra y pagehide)", () => {
  let stopped = false;
  const off = Security.registerSpeechStopper(() => { stopped = true; });
  const before = speechCalls.cancel;
  Security.lock();
  assert.equal(stopped, true);
  assert.equal(speechCalls.cancel, before + 1);
  assert.equal(Security.getActiveKey(), null);
  off();
});

/* ---------- Cifrado local con la clave de la sesión ---------- */

test("encryptLocalJson sin desbloquear lanza en español y no guarda en claro", async () => {
  Security.lock();
  await assert.rejects(
    Security.encryptLocalJson([{ id: "op42-1", fails: 1 }], "quiz-review-oposiciones", "k"),
    /Desbloquea Mi Todo/);
  await assert.rejects(
    Security.decryptLocalJson({}, "quiz-review-oposiciones", "k"),
    /Desbloquea Mi Todo/);
});

/* Alta completa con almacenamiento ficticio en memoria: deja la
   sesión desbloqueada para probar el cifrado local de verdad. */
async function setupUnlockedSession() {
  const elements = {
    securityGate: { hidden: true, innerHTML: "", replaceChildren() {} },
    masterPassword: { value: "frase-ficticia-larga-106", focus() {} },
    confirmPassword: { value: "frase-ficticia-larga-106", focus() {} },
    securitySubmit: { disabled: false, textContent: "" },
    securityRecover: null,
  };
  let submitHandler = null;
  elements.securityForm = { addEventListener(type, fn) { if (type === "submit") submitHandler = fn; } };
  globalThis.document = { getElementById: (id) => elements[id] || null };
  globalThis.localStorage = fakeStorage();
  let savedData = null;
  globalThis.MiDiaMigrationStorage = {
    getAllAttachments: async () => [],
    clearLegacyAttachments: async () => {},
  };
  globalThis.MiDiaStorage = {
    getSecurityConfig: async () => ({}),
    clearEncryptedAttachments: async () => {},
    saveEncryptedData: async (key, data) => { savedData = data; },
    getEncryptedData: async () => savedData,
    getAllEncryptedAttachments: async () => [],
    saveSecurityConfig: async () => {},
  };
  const pending = Security.initialize();
  await tick(); await tick();
  assert.equal(typeof submitHandler, "function");
  await submitHandler({ preventDefault() {} });
  const session = await pending;
  assert.ok(session.dataKey);
  assert.ok(Security.getActiveKey());
  return session;
}

test("con la sesión desbloqueada, el repaso se cifra y se descifra con la clave de datos", async () => {
  await setupUnlockedSession();
  const review = [{ id: "op42-1", fails: 2 }, { id: "op50-3", fails: 1 }];
  const envelope = await Security.encryptLocalJson(
    review, "quiz-review-oposiciones", "mi-dia-quiz-review-oposiciones");
  assert.equal(envelope.algorithm, "AES-256-GCM");
  assert.ok(!JSON.stringify(envelope).includes("op42-1"), "el id no viaja en claro en el sobre");
  const plain = await Security.decryptLocalJson(
    envelope, "quiz-review-oposiciones", "mi-dia-quiz-review-oposiciones");
  assert.deepEqual(plain, review);
  /* Otro propósito no descifra (AAD): un sobre no se puede trasplantar. */
  await assert.rejects(
    Security.decryptLocalJson(envelope, "otro-proposito", "mi-dia-quiz-review-oposiciones"));
  await assert.rejects(
    Security.encryptLocalJson(review, "Propósito Inválido!", "k"), /no válido/);
});

/* ---------- P-3: repaso cifrado con migración compatible ---------- */

const REVIEW_KEY = "mi-dia-quiz-review-oposiciones";

test("migración: el repaso antiguo en claro se lee y se reescribe cifrado sin perderlo", async () => {
  const old = [{ id: "op42-1", fails: 2 }, { id: "op50-3", fails: 1 }];
  const storage = fakeStorage({ [REVIEW_KEY]: JSON.stringify(old) });
  const result = await Quiz.loadReviewAsync(storage, Security);
  assert.deepEqual(result.review, old);
  assert.equal(result.migrated, true);
  const stored = JSON.parse(storage._data[REVIEW_KEY]);
  assert.equal(stored.encrypted, true);
  assert.ok(!storage._data[REVIEW_KEY].includes("op42-1"), "ya no queda el id en claro");
  /* Segunda lectura: formato cifrado, mismo repaso. */
  const again = await Quiz.loadReviewAsync(storage, Security);
  assert.deepEqual(again.review, old);
  assert.equal(again.encrypted, true);
  assert.equal(again.warning, "");
  /* El lector síncrono antiguo no interpreta el formato cifrado. */
  assert.equal(Quiz.loadReview(storage), null);
});

test("guardar con MiDiaSecurity nunca cae a claro si el cifrado falla", async () => {
  const storage = fakeStorage();
  const broken = {
    encryptLocalJson: async () => { throw new Error("bloqueado ficticio"); },
    decryptLocalJson: async () => { throw new Error("bloqueado ficticio"); },
  };
  assert.equal(await Quiz.saveReviewAsync(storage, [{ id: "op42-1", fails: 1 }], broken), false);
  assert.equal(storage._data[REVIEW_KEY], undefined, "no se escribió nada en claro");
  /* Sin MiDiaSecurity se conserva el comportamiento antiguo. */
  assert.equal(await Quiz.saveReviewAsync(storage, [{ id: "op42-1", fails: 1 }], null), true);
  assert.deepEqual(JSON.parse(storage._data[REVIEW_KEY]), [{ id: "op42-1", fails: 1 }]);
});

test("repaso cifrado ilegible: aviso en español y lo guardado no se toca", async () => {
  const raw = JSON.stringify({ v: 1, encrypted: true, envelope: { version: 1, algorithm: "AES-256-GCM", iv: "AAAAAAAAAAAAAAAA", ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==" } });
  const storage = fakeStorage({ [REVIEW_KEY]: raw });
  const result = await Quiz.loadReviewAsync(storage, Security);
  assert.equal(result.review, null);
  assert.match(result.warning, /descifrar|no se ha tocado/);
  assert.equal(storage._data[REVIEW_KEY], raw);
  const noSecurity = await Quiz.loadReviewAsync(storage, null);
  assert.equal(noSecurity.review, null);
  assert.match(noSecurity.warning, /cifrado/);
  assert.equal(storage._data[REVIEW_KEY], raw);
});

test("montaje del quiz: carga el repaso cifrado y lo declara en pantalla", async () => {
  const storage = fakeStorage({
    [REVIEW_KEY]: JSON.stringify([{ id: "op42-1", fails: 1 }]),
  });
  globalThis.localStorage = storage;
  const root = fakeRoot();
  Quiz.mount(root, { toast: () => {}, esc: (s) => String(s), security: Security });
  /* Cambiar a oposiciones para ver la línea de repaso. */
  const click = root._handlers.click;
  click({ target: { closest: () => ({ getAttribute: (k) => (k === "data-quiz-mode" ? "oposiciones" : null) }) } });
  await tick(); await tick(); await tick();
  assert.match(root.innerHTML, /te quedan <b>1 pregunta fallada/);
  assert.equal(JSON.parse(storage._data[REVIEW_KEY]).encrypted, true,
    "al montar, el formato antiguo ya quedó migrado a cifrado");
  delete globalThis.localStorage;
});

/* ---------- P-5: CSV sin fórmulas ejecutables ---------- */

test("csvCell neutraliza =, +, -, @ y prefijos con tabulador/CR/espacios", () => {
  assert.equal(Finance.csvCell("=2+5"), "'=2+5");
  assert.equal(Finance.csvCell("=cmd|' /C calc'!A0"), "'=cmd|' /C calc'!A0");
  assert.equal(Finance.csvCell("+2+5"), "'+2+5");
  assert.equal(Finance.csvCell("-2+5"), "'-2+5");
  assert.equal(Finance.csvCell("@SUM(A1:A9)"), "'@SUM(A1:A9)");
  assert.equal(Finance.csvCell("\t=2+5"), "'=2+5");
  assert.equal(Finance.csvCell("\r=2+5"), "'=2+5");
  assert.equal(Finance.csvCell("   =2+5"), "'=2+5");
  assert.equal(Finance.csvCell("Compra normal"), "Compra normal");
  /* Números puros con signo siguen siendo números (importe). */
  assert.equal(Finance.csvCell("-5,00"), "-5,00");
  assert.equal(Finance.csvCell("+1.234,50"), "+1.234,50");
  assert.equal(Finance.csvCell(Finance.formatAmountEs(-40)), "-40,00");
});

test("el CSV completo neutraliza un concepto malicioso importado", () => {
  const csv = Finance.transactionsToCsv([
    { date: "2026-12-03", title: "=HYPERLINK(\"https://ejemplo.invalid\")", category: "@ficticio", type: "Gasto", amount: 10, split: "Sin reparto", paidBy: "Yo", notes: "+fórmula" },
  ]);
  const line = csv.split("\r\n")[1];
  assert.ok(line.includes("'=HYPERLINK"), line);
  assert.ok(line.includes("'@ficticio"), line);
  assert.ok(line.includes("'+fórmula"), line);
  assert.ok(!/(^|;)=/.test(line), "ninguna celda empieza por = sin neutralizar");
});

/* ---------- E-1/P-6: escape sin deps en stored y lottery ---------- */

const EVIL_ID = 'x" onclick="alert(1)';

test("stored sin api.esc escapa id, nombre y lugar; la foto no-JPEG no se pinta", () => {
  const root = fakeRoot();
  Stored.mount(root, {
    items: [{
      id: EVIL_ID, name: '<img src=x onerror="alert(1)">', place: 'Casa "azul"',
      photo: "https://ejemplo.invalid/pixel.png", date: "2026-12-01",
    }],
    onItems: async () => {}, confirm: async () => true, toast: () => {},
    /* sin esc a propósito: el respaldo debe escapar igual */
  });
  assert.ok(!root.innerHTML.includes('onclick="alert(1)"'), root.innerHTML);
  assert.ok(root.innerHTML.includes("data-stored-delete=\"x&quot; onclick=&quot;alert(1)\""));
  assert.ok(!root.innerHTML.includes("<img src=x onerror"));
  assert.ok(!root.innerHTML.includes("ejemplo.invalid"), "sin src externo: no fuga la IP");
});

test("stored pinta la foto JPEG legítima reducida", () => {
  const root = fakeRoot();
  Stored.mount(root, {
    items: [{ id: "a1", name: "Taladro", place: "Garaje", photo: "data:image/jpeg;base64,/9j/ficticio", date: "2026-12-01" }],
    onItems: async () => {}, confirm: async () => true, toast: () => {},
  });
  assert.ok(root.innerHTML.includes('src="data:image/jpeg;base64,/9j/ficticio"'));
});

test("lottery sin api.esc escapa el id de consulta y declara la salida del décimo", async () => {
  /* Sin red en las pruebas: montar Lotería pide los sorteos; se
     rechaza al instante y el módulo declara el error en pantalla. */
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError("sin red en pruebas"); };
  globalThis.document = { getElementById: () => ({}) };
  const root = fakeRoot();
  Lottery.mount(root, {
    checks: [{
      id: EVIL_ID, game: "nacional", gameName: "Lotería Nacional",
      numbersText: "Décimo 12345", drawDate: "2026-12-19",
      result: "Sin premio", winner: false, prizeText: "", createdAt: "2026-12-19T10:00:00Z",
    }],
    settings: {}, onChecks: async () => {}, onSettings: async () => {},
    confirm: async () => true, toast: () => {}, money: (c) => String(c),
    dateText: (s) => s,
    /* sin esc a propósito */
  });
  assert.ok(!root.innerHTML.includes('onclick="alert(1)"'), root.innerHTML);
  assert.ok(root.innerHTML.includes("data-lot-delete=\"x&quot; onclick=&quot;alert(1)\""));
  /* E-3 en el propio módulo: décimo + recomprobación automática. */
  assert.match(root.innerHTML, /número de tu décimo/);
  assert.match(root.innerHTML, /recomprobación automática de tus números guardados al abrir Inicio/);
  assert.match(root.innerHTML, /En el resto de juegos tus números no salen/);
  await tick(); await tick();
  globalThis.fetch = realFetch;
});

/* ---------- E-3: barrido de salidas declarado en el código ---------- */

test("el barrido de fetch/URLs no encuentra destinos fuera de la declaración", async () => {
  const files = ["app.js", "sports.js", "tv.js", "gas.js", "places-map.js",
    "currency.js", "lottery.js", "whatsapp-share.js", "news96.js", "audiolibro.js"];
  const hosts = new Set();
  for (const file of files) {
    const src = await readFile(new URL("../" + file, import.meta.url), "utf8");
    for (const match of src.matchAll(/https:\/\/([a-z0-9.-]+)/gi)) hosts.add(match[1].toLowerCase());
  }
  const declared = new Set([
    "api.open-meteo.com", "geocoding-api.open-meteo.com", "nominatim.openstreetmap.org",
    "site.api.espn.com", "www.thesportsdb.com", "api.openf1.org",
    "sedeaplicaciones.minetur.gob.es", "energia.serviciosmin.gob.es", "preciosgasolina.es", "api.allorigins.win", "proxy.cors.dev",
    "raw.githubusercontent.com", "api.loteriasapi.com", "loteriasapi.com",
    "www.loteriasyapuestas.es", "api.exchangerate-api.com", "api.frankfurter.app",
    "open.er-api.com", "epgshare01.online", "wa.me", "www.google.com", "maps.apple.com",
    /* Enlaces que solo se abren al pulsar (noticias, dónde verlo, oficiales): */
    "www.espn.com", "www.formula1.com", "www.rtve.es", "www.dazn.com",
    "www.movistarplus.es", "www.uefa.tv", "www.marca.com", "as.com", "feeds.as.com",
    "www.mundodeportivo.com", "www.relevo.com", "elpais.com", "www.diariosur.es",
    "www.malagahoy.es", "news.google.com", "www.europapress.es", "feeds.elpais.com",
    "www.eldiario.es", "www.juntadeandalucia.es", "www.conferenciaepiscopal.es",
  ]);
  const undeclared = [...hosts].filter((host) => !declared.has(host));
  assert.deepEqual(undeclared, [],
    "hosts nuevos sin declarar en la privacidad de Ajustes: " + undeclared.join(", "));
});
