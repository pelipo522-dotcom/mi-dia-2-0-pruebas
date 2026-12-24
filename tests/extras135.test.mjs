/* Extras generales finales de estudio (test.135), pedidos por
   Josemi el 2026-12-24: ahorcado/vocabulario desde sus temas,
   resumen semanal hablado, escuchar cualquier módulo, racha y
   objetivo diario, exportar progreso y desarrollo cronometrado
   con autoevaluación. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = globalThis.window || {};
await import("../quiz.js");
const Quiz = globalThis.window.MiDiaQuiz;
const quizSrc = readFileSync(new URL("../quiz.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const release = readFileSync(
  new URL("../preview-release.txt", import.meta.url), "utf8");

function seededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function fakeStorage(seed) {
  const data = { ...(seed || {}) };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    _data: data
  };
}
const fakeSecurity = {
  encryptLocalJson: async (value, purpose, key) => ({
    fake: true, purpose, key,
    body: Buffer.from(JSON.stringify(value), "utf8").toString("base64")
  }),
  decryptLocalJson: async (envelope, purpose, key) => {
    assert.equal(envelope.purpose, purpose);
    assert.equal(envelope.key, key);
    return JSON.parse(Buffer.from(envelope.body, "base64").toString("utf8"));
  }
};
function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector() { return null; },
    _handlers: handlers,
    click(attrs) {
      const el = { getAttribute: (k) => (k in attrs ? attrs[k] : null) };
      handlers.click({ target: { closest: () => el } });
    },
    change(id, value, checked) {
      handlers.change({ target: { id, value, checked: !!checked } });
    },
    input(id, value) { handlers.input({ target: { id, value } }); }
  };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sinAcentos = (s) => String(s).normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase();

test("ahorcado: vocabulario derivado de los 48 temas, con pista del tema", () => {
  const todos = Quiz.ahorcadoPool(0, "todos");
  const autores = Quiz.ahorcadoPool(0, "autores");
  const obras = Quiz.ahorcadoPool(0, "obras");
  const conceptos = Quiz.ahorcadoPool(0, "conceptos");
  assert.ok(todos.length > 1000, "pool total: " + todos.length);
  assert.ok(autores.length > 400 && obras.length > 300 &&
    conceptos.length > 100,
    "autores/obras/conceptos: " + [autores.length, obras.length,
      conceptos.length].join("/"));
  assert.equal(new Set(todos.map((i) => i.id)).size, todos.length,
    "ids únicos");
  const temasValidos = new Set(
    Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero));
  for (const item of todos) {
    assert.ok(temasValidos.has(item.tema), "tema completo");
    assert.ok(item.pista.includes("tema " + item.tema),
      "la pista declara el tema: " + item.id);
    assert.ok(item.detalle.length > 20, "corrección con detalle");
    /* La pista no regala la palabra exacta. */
    const pista = " " + sinAcentos(item.pista)
      .replace(/[^a-zñ ]/g, " ") + " ";
    assert.ok(!pista.includes(" " + sinAcentos(item.palabra) + " "),
      "sin filtración de la palabra: " + item.id + " " + item.palabra);
  }
  const tema1 = Quiz.ahorcadoPool(1, "todos");
  assert.ok(tema1.length > 10 && tema1.every((i) => i.tema === 1));
  assert.deepEqual(Quiz.ahorcadoPool(3, "todos"), [],
    "tema no recibido: sin palabras inventadas");
  const elegida = Quiz.pickAhorcado(1, "autores", seededRng(7));
  assert.equal(elegida.tema, 1);
  assert.equal(elegida.tipo, "autor");
  const otra = Quiz.pickAhorcado(1, "autores", seededRng(7), elegida.id);
  assert.notEqual(otra.id, elegida.id, "no repite la anterior");
});

test("ahorcado: estado, aciertos con acentos, derrota y registro", () => {
  let estado = Quiz.ahorcadoEstado("Lingüística", ["L", "I"]);
  assert.match(estado.display, /^L I/);
  assert.equal(estado.fallos, 0);
  estado = Quiz.ahorcadoEstado("Niño", ["N", "I", "Ñ", "O"]);
  assert.equal(estado.ganada, true, "la Ñ es letra propia");
  estado = Quiz.ahorcadoEstado("Cervantes", ["X", "Z", "Q", "W", "K", "Y"]);
  assert.equal(estado.fallos, 6);
  assert.equal(estado.perdida, true);
  assert.equal(estado.terminada, true);
  let data = Quiz.recordAhorcado(null, true, "2026-12-24T10:00:00.000Z");
  data = Quiz.recordAhorcado(data, false, "2026-12-24T11:00:00.000Z");
  assert.deepEqual(data.ahorcado,
    { partidas: 2, ganadas: 1, perdidas: 1 });
  assert.equal(data.diario["2026-12-24"].actividad, 2);
});

test("diario, racha y objetivo: compatibles y sin castigos", () => {
  const vacio = Quiz.normalizeStudyData(null);
  assert.deepEqual(Object.keys(vacio).sort(),
    ["comentario", "glosarioSabidas", "ortografia", "simulacros",
     "temas", "v"],
    "sin actividad, la forma guardada es la de test.134");
  let data = vacio;
  data = Quiz.recordStudyAnswer(data, 1, true, "2026-12-22T10:00:00.000Z");
  data = Quiz.recordStudyAnswer(data, 50, false, "2026-12-23T10:00:00.000Z");
  data = Quiz.addStudySeconds(data, 50, 1800, "2026-12-24T10:00:00.000Z");
  let racha = Quiz.rachaEstudio(data, "2026-12-24");
  assert.equal(racha.actual, 3);
  assert.equal(racha.mejor, 3);
  assert.equal(racha.estudiadoHoy, true);
  assert.equal(racha.hoy.segundos, 1800);
  assert.deepEqual(racha.objetivo, { preguntas: 20, minutos: 30 });
  assert.equal(racha.objetivoMinutosCumplido, true);
  /* Hoy sin estudiar: la racha de ayer sigue en curso visible. */
  racha = Quiz.rachaEstudio(data, "2026-12-25");
  assert.equal(racha.actual, 3);
  assert.equal(racha.estudiadoHoy, false);
  racha = Quiz.rachaEstudio(data, "2026-12-27");
  assert.equal(racha.actual, 0, "con un día entero sin estudio se corta");
  assert.equal(racha.mejor, 3, "la mejor racha se conserva");
  data = Quiz.setObjetivo(data, 10, 0);
  assert.deepEqual(Quiz.objetivoDe(data),
    { preguntas: 10, minutos: 0 });
  assert.deepEqual(Quiz.objetivoDe(Quiz.setObjetivo(data, 20, 30)),
    { preguntas: 20, minutos: 30 }, "volver al de serie");
  assert.equal(Quiz.setObjetivo(data, 999, 30).objetivo.preguntas, 10,
    "objetivo inválido no se guarda");
  assert.equal(Quiz.shiftDayKey("2026-12-31", 1), "2027-01-01");
});

test("resumen semanal: declara sin datos y cuenta la semana real", () => {
  const vacio = Quiz.resumenSemanalTexto(null, [], "2026-12-24");
  assert.match(vacio, /Todavía no hay datos/);
  assert.match(vacio, /sin inventar lo estudiado antes/);
  let data = Quiz.normalizeStudyData(null);
  data = Quiz.recordStudyAnswer(data, 1, true, "2026-12-24T10:00:00.000Z");
  data = Quiz.recordStudyAnswer(data, 1, false, "2026-12-24T10:05:00.000Z");
  data = Quiz.addStudySeconds(data, 1, 1800, "2026-12-23T10:00:00.000Z");
  data = Quiz.addSimulacroHistory(data, {
    date: "2026-12-24T12:00:00.000Z", kind: "simulacro",
    label: "Simulacro de examen", correct: 40, total: 50,
    temas: [1], minutes: 60, auto: false
  });
  const r = Quiz.resumenSemanal(data,
    [{ id: "op1p-01", fails: 2 }], "2026-12-24");
  assert.equal(r.semana.preguntas, 2);
  assert.equal(r.semana.aciertos, 1);
  assert.equal(r.semana.segundos, 1800);
  assert.deepEqual(r.semana.temas, [1]);
  assert.equal(r.simulacrosSemana.length, 1);
  assert.equal(r.falladasPendientes, 1);
  const texto = Quiz.resumenSemanalTexto(data,
    [{ id: "op1p-01", fails: 2 }], "2026-12-24");
  for (const fragmento of ["últimos siete días", "2 preguntas",
      "1 acierto (50 por ciento)", "30 min", "40 de 50",
      "1 pregunta fallada pendiente", "objetivo diario es 20 preguntas"]) {
    assert.ok(texto.includes(fragmento), "falta: " + fragmento);
  }
  /* Acumulado antiguo sin diario de esta semana: se declara. */
  const antiguo = Quiz.normalizeStudyData({
    v: 2, temas: { "1": { seen: 10, correct: 8, seconds: 600,
      last: "2026-12-01T10:00:00.000Z" } }, simulacros: []
  });
  const textoAntiguo = Quiz.resumenSemanalTexto(antiguo, [],
    "2026-12-24");
  assert.match(textoAntiguo, /aún no hay actividad registrada/);
  assert.match(textoAntiguo, /10 preguntas vistas/);
});

test("exportar progreso: solo estudio, JSON y texto legibles", () => {
  let data = Quiz.recordStudyAnswer(null, 50, true,
    "2026-12-24T10:00:00.000Z");
  data = Quiz.recordAhorcado(data, true, "2026-12-24T11:00:00.000Z");
  const exp = Quiz.exportProgreso(data,
    [{ id: "op50p-01", fails: 1 }], "2026-12-24T12:00:00.000Z");
  assert.equal(exp.tipo, "mi-todo-progreso-oposiciones");
  assert.equal(exp.temas.length, 48);
  const tema50 = exp.temas.find((t) => t.tema === 50);
  assert.equal(tema50.preguntasVistas, 1);
  assert.equal(tema50.falladasPendientes, 1);
  assert.equal(exp.ahorcado.ganadas, 1);
  assert.ok(!("nombre" in exp) && !JSON.stringify(exp).includes("Josemi"),
    "sin datos personales");
  const json = JSON.parse(JSON.stringify(exp));
  assert.equal(json.temas.length, 48);
  const texto = Quiz.exportProgresoTexto(data, [],
    "2026-12-24T12:00:00.000Z");
  for (const fragmento of ["Mi progreso de oposiciones", "Racha:",
      "Tema 50", "Historial de simulacros", "Sin simulacros todavía"]) {
    assert.ok(texto.includes(fragmento), "falta en texto: " + fragmento);
  }
});

test("desarrollo cronometrado: autoevaluación por puntos clave", () => {
  const tema = Quiz._test.TEMAS_COMPLETOS[0];
  const total = tema.dev[0].points.length;
  let data = Quiz.recordDesarrollo(null, 1, 0, [0, total - 1, 99, 0],
    600, "2026-12-24T12:00:00.000Z");
  const reg = data.desarrollo["1-0"];
  assert.deepEqual(reg.puntos, [0, total - 1]);
  assert.equal(reg.total, total);
  assert.equal(reg.nota, Math.round((2 / total) * 100) / 10);
  assert.equal(data.diario["2026-12-24"].segundos, 600);
  assert.deepEqual(data.diario["2026-12-24"].temas, [1]);
  assert.equal(Quiz.recordDesarrollo(null, 3, 0, [0], 60,
    "2026-12-24T12:00:00.000Z").desarrollo, undefined,
    "tema no completo: no se registra");
  assert.equal(Quiz.recordDesarrollo(null, 1, 99, [0], 60,
    "2026-12-24T12:00:00.000Z").desarrollo, undefined);
});

test("actualización desde test.134: todo intacto y extras cifrados", async () => {
  const test134 = {
    v: 2,
    temas: { "1": { seen: 4, correct: 3, seconds: 600,
      last: "2026-12-24T10:00:00.000Z" } },
    simulacros: [{ date: "2026-12-24T12:00:00.000Z", kind: "simulacro",
      label: "Simulacro de examen", correct: 40, total: 50,
      percent: 80, temas: [1], minutes: 60, auto: false }],
    glosarioSabidas: ["gl1d-0"],
    ortografia: { vistas: 10, aciertos: 7, falladas: ["orto-1"] },
    comentario: { "manrique-copla-iii": { "0": "bien" } }
  };
  const storage = fakeStorage({
    "mi-dia-quiz-review-oposiciones":
      JSON.stringify([{ id: "op1p-01", fails: 2 }]),
    "mi-dia-quiz-best-oposiciones":
      JSON.stringify({ points: 120, correct: 9, date: "2026-12-20" })
  });
  await Quiz.saveStudyAsync(storage, test134, fakeSecurity);
  const loaded = await Quiz.loadStudyAsync(storage, fakeSecurity);
  assert.deepEqual(loaded.data.temas, test134.temas);
  assert.equal(loaded.data.simulacros.length, 1);
  assert.deepEqual(loaded.data.glosarioSabidas, ["gl1d-0"]);
  assert.deepEqual(loaded.data.ortografia, test134.ortografia);
  assert.deepEqual(loaded.data.comentario, test134.comentario);
  assert.equal(loaded.data.diario, undefined,
    "sin diario inventado para lo anterior");
  let data = Quiz.recordStudyAnswer(loaded.data, 1, true,
    "2026-12-24T13:00:00.000Z");
  data = Quiz.setObjetivo(data, 30, 45);
  data = Quiz.recordAhorcado(data, true, "2026-12-24T13:05:00.000Z");
  data = Quiz.recordDesarrollo(data, 1, 0, [0], 300,
    "2026-12-24T13:10:00.000Z");
  assert.equal(await Quiz.saveStudyAsync(storage, data, fakeSecurity),
    true);
  const raw = JSON.parse(storage._data["mi-dia-quiz-estudio-oposiciones"]);
  assert.equal(raw.encrypted, true);
  assert.ok(!JSON.stringify(raw).includes("diario"),
    "los extras no van en claro");
  const reloaded = await Quiz.loadStudyAsync(storage, fakeSecurity);
  assert.deepEqual(reloaded.data, Quiz.normalizeStudyData(data));
  assert.equal(reloaded.data.temas["1"].seen, 5);
  const review = await Quiz.loadReviewAsync(storage, fakeSecurity);
  assert.deepEqual(review.review, [{ id: "op1p-01", fails: 2 }]);
  assert.deepEqual(Quiz.loadBestScore(storage, "oposiciones"),
    { points: 120, correct: 9, date: "2026-12-20" });
});

test("UI: tarjetas nuevas, ahorcado jugable y desarrollo guardado", async () => {
  const storage = fakeStorage({
    "mi-dia-quiz-review-oposiciones":
      JSON.stringify([{ id: "op1p-01", fails: 1 }])
  });
  globalThis.localStorage = storage;
  const toasts = [];
  const root = fakeRoot();
  try {
    Quiz.mount(root, {
      esc, toast: (m) => toasts.push(m),
      confirm: async () => true, security: fakeSecurity
    });
    await tick(); await tick();
    root.click({ "data-quiz-mode": "oposiciones" });
    await tick();
    for (const texto of ["🌱 Racha, objetivo diario y resumen semanal",
        "Sin castigos", "🔊 Escuchar resumen semanal",
        "📤 Exportar tu progreso", "🪢 Ahorcado y vocabulario",
        "⏱️ Desarrollo corto cronometrado",
        "nota es <b>orientativa</b>", "quizSemanaVoice",
        "quizObjetivoPreguntas", "quizAhorcadoTema",
        "quizDesarrolloDraft"]) {
      assert.ok(root.innerHTML.includes(texto), "falta: " + texto);
    }
    assert.ok(root.innerHTML.indexOf("🗺️ Esquema del tema") <
      root.innerHTML.indexOf("🪢 Ahorcado"),
      "el esquema sigue protagonista");
    /* Objetivo configurable y guardado cifrado. */
    root.change("quizObjetivoPreguntas", "10");
    await tick(); await tick();
    let saved = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.equal(Quiz.objetivoDe(saved.data).preguntas, 10);
    /* Resumen hablado sin voz en el entorno: error declarado. */
    root.click({ "data-quiz-action": "semana-play" });
    assert.ok(root.innerHTML.includes("no puede leer en voz alta") ||
      root.innerHTML.includes("queda escrito"),
      "sin voz se declara en pantalla");
    /* Exportar con confirmación: en Node no hay descarga y se declara. */
    root.click({ "data-quiz-action": "export-texto" });
    await tick(); await tick();
    assert.ok(root.innerHTML.includes("No se pudo generar el archivo"),
      "exportación fallida declarada, nunca silenciosa");
    /* Ahorcado: probar letras hasta terminar y registrar partida. */
    root.click({ "data-quiz-action": "ahorcado-start" });
    assert.ok(root.innerHTML.includes("Pista:"));
    assert.ok(root.innerHTML.includes("data-quiz-letra"));
    for (const letra of "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ") {
      if (root.innerHTML.includes("Palabra adivinada") ||
          root.innerHTML.includes("Se acabaron los fallos")) break;
      root.click({ "data-quiz-letra": letra });
    }
    assert.ok(root.innerHTML.includes("Palabra adivinada") ||
      root.innerHTML.includes("Se acabaron los fallos"),
      "la partida termina con corrección");
    await tick(); await tick();
    saved = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.equal(saved.data.ahorcado.partidas, 1);
    /* Desarrollo: borrador, revelar, marcar punto y guardar. */
    root.input("quizDesarrolloDraft", "Borrador ficticio de desarrollo");
    root.click({ "data-quiz-action": "desarrollo-revelar" });
    assert.ok(root.innerHTML.includes("Respuesta modelo"));
    assert.ok(root.innerHTML.includes("Borrador ficticio de desarrollo"),
      "el borrador sobrevive al repintado");
    root.change("quizDesarrolloPunto0", "", true);
    assert.ok(root.innerHTML.includes("Nota orientativa:"));
    root.click({ "data-quiz-action": "desarrollo-guardar" });
    await tick(); await tick();
    saved = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.deepEqual(saved.data.desarrollo["1-0"].puntos, [0]);
    assert.ok(toasts.some((m) => m.includes("Autoevaluación guardada")));
  } finally {
    delete globalThis.localStorage;
  }
});

test("escuchar pantalla: límites declarados y bóveda excluida", () => {
  assert.ok(app.includes("Escuchar esta pantalla"));
  assert.ok(app.includes('if(active==="vault")return "";'),
    "sin barra en la Bóveda");
  assert.ok(app.includes("Por seguridad, la Bóveda no se lee"));
  assert.ok(app.includes(
    '".listen-screen-bar,button,select,input,textarea,script,style,[hidden],[aria-hidden=\'true\']"'),
    "excluye campos, botones y ocultos");
  assert.ok(app.includes("6.000 caracteres"));
  assert.ok(app.includes('id="screenVoiceSelect"'));
  assert.ok(app.includes('case"listen-screen":speakScreen()'));
  assert.ok(app.includes("listenScreenBarHtml()+pageHtml"));
  assert.ok(app.includes("screenVoiceURI"),
    "voz elegida recordada en el dispositivo");
  assert.ok(styles.includes(".listen-screen-bar"));
  assert.ok(styles.includes(".ahorcado-palabra"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos en quiz");
});

test("versión test.148, SW v218 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.148"'));
  assert.ok(app.includes("Ahorcado y vocabulario de tus temas"),
    "novedades de la versión");
  assert.ok(app.includes("Escuchar esta pantalla"));
  assert.match(sw, /mi-dia-2-0-v218/);
  assert.ok(index.includes("quiz.js?v=43"));
  assert.ok(index.includes("app.js?v=174"));
  assert.ok(index.includes("styles.css?v=69"));
  assert.ok(sw.includes('"./quiz.js?v=43"'));
  assert.ok(sw.includes('"./app.js?v=174"'));
  assert.ok(sw.includes('"./styles.css?v=69"'));
  assert.ok(release.includes("Build: 2.0.0-test.148"));
  assert.ok(release.includes("Ahorcado y vocabulario"));
  assert.ok(release.includes("resumen semanal"));
  assert.ok(release.includes("Escuchar esta pantalla"));
  assert.ok(release.includes("Service Worker actualizado a v218"));
  assert.ok(release.includes("actualización desde test.134"));
});
