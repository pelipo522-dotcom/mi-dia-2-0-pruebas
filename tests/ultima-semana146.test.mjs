/* Repaso de última semana (test.146), aprobado por Josemi el
   2026-12-24: plan intensivo de 7 días con lo más flojo según
   sus datos locales. Solo datos ficticios en las pruebas. */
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
const release = readFileSync(
  new URL("../preview-release.txt", import.meta.url), "utf8");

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
    }
  };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function falladasTema(numero, cuantas, fails) {
  return Quiz._test.OPOS_QUESTIONS
    .filter((q) => q.id.startsWith("op" + numero + "p-"))
    .slice(0, cuantas)
    .map((q) => ({ id: q.id, fails: fails || 2 }));
}
function datosFicticios() {
  let data = {
    v: 2,
    temas: {
      "1": { seen: 40, correct: 16, seconds: 3600,
        last: "2026-11-01T10:00:00.000Z" },
      "2": { seen: 30, correct: 27, seconds: 3600,
        last: "2026-12-23T10:00:00.000Z" }
    },
    simulacros: [], glosarioSabidas: [],
    ortografia: { vistas: 0, aciertos: 0, falladas: [] },
    comentario: {},
    calendario: { examen: "2027-01-10", inicio: "2026-12-01",
      incluirPendientes: true, ritmo: 3, hechos: [2] },
    penalizacion: 0.25
  };
  data = Quiz.recordTribunal(data, {
    tema: 1, prepMin: 15, expoMin: 30, puntosMarcados: 3,
    puntosTotal: 10,
    apartados: [{ titulo: "A. Introducción.", valor: "repasar",
      puntos: 0, total: 2 }]
  }, "2026-12-20T10:00:00.000Z");
  return data;
}

test("sin datos: plan genérico declarado de 7 días, sin inventar flojos", () => {
  const plan = Quiz.planUltimaSemana(null, [], "2026-12-24");
  assert.equal(plan.generico, true);
  assert.equal(plan.suficiente, false);
  assert.equal(plan.estado, "sin-fecha");
  assert.equal(plan.dias.length, 7);
  assert.equal(plan.inicio, "2026-12-24");
  assert.equal(plan.fin, "2026-12-30");
  assert.ok(plan.aviso.includes("GENÉRICO"));
  assert.ok(plan.aviso.includes("Datos insuficientes"));
  assert.deepEqual(plan.resumen.temasFlojos, []);
  const tipos = new Set(plan.dias.flatMap((d) =>
    d.sesiones.map((s) => s.tipo)));
  for (const tipo of ["expres", "tarjetas", "simulacro",
      "tribunal", "dictado", "oral"]) {
    assert.ok(tipos.has(tipo), "falta sesión " + tipo);
  }
  const completos = new Set(
    Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero));
  for (const dia of plan.dias) {
    assert.ok(dia.sesiones.length >= 3);
    assert.equal(dia.totalMinutos,
      dia.sesiones.reduce((n, s) => n + s.minutos, 0));
    for (const s of dia.sesiones) {
      if (s.tema) assert.ok(completos.has(s.tema),
        "sesión con tema no completo: " + s.tema);
    }
  }
});

test("personalizado: lo más flojo manda y la ventana es la última semana", () => {
  const plan = Quiz.planUltimaSemana(datosFicticios(),
    falladasTema(1, 8), "2026-12-24");
  assert.equal(plan.generico, false);
  assert.equal(plan.estado, "previa");
  assert.equal(plan.examen, "2027-01-10");
  assert.equal(plan.diasRestantes, 17);
  assert.equal(plan.inicio, "2027-01-03");
  assert.equal(plan.fin, "2027-01-09");
  assert.equal(plan.dias.length, 7);
  const flojo = plan.resumen.temasFlojos[0];
  assert.equal(flojo.tema, 1, "el tema 1 es lo más flojo");
  const motivos = flojo.motivos.join(" · ");
  assert.ok(motivos.includes("8 falladas pendientes"));
  assert.ok(motivos.includes("40 % de acierto"));
  assert.ok(motivos.includes("sin repasar desde hace 53 días"));
  assert.ok(motivos.includes("apartado de tribunal a repasar"));
  assert.ok(plan.resumen.apartadosFlojos.length >= 1);
  assert.equal(plan.resumen.apartadosFlojos[0].tema, 1);
  assert.ok(plan.resumen.sinTocarCount > 40);
  assert.ok(plan.resumen.olvidados.some((o) => o.tema === 1));
  assert.equal(plan.resumen.tribunalIntentos, 1);
  // Día 1 ataca el tema 1 con exprés y sus falladas.
  assert.equal(plan.dias[0].sesiones[0].tipo, "expres");
  assert.equal(plan.dias[0].sesiones[0].tema, 1);
  assert.equal(plan.dias[0].sesiones[1].tipo, "falladas");
  assert.equal(plan.dias[0].sesiones[1].tema, 1);
  assert.ok(plan.dias[0].sesiones[1].apartado);
  const tipos = new Set(plan.dias.flatMap((d) =>
    d.sesiones.map((s) => s.tipo)));
  for (const tipo of ["expres", "falladas", "tarjetas",
      "simulacro", "tribunal", "dictado", "oral"]) {
    assert.ok(tipos.has(tipo), "falta sesión " + tipo);
  }
  const tribunal = plan.dias.flatMap((d) => d.sesiones)
    .find((s) => s.tipo === "tribunal");
  assert.equal(tribunal.tema, 1,
    "el tribunal va al tema con apartados a repasar");
  // Víspera ligera: sin simulacro ni tribunal.
  const vispera = plan.dias[6];
  assert.equal(vispera.esVispera, true);
  assert.ok(!vispera.sesiones.some((s) =>
    s.tipo === "simulacro" || s.tipo === "tribunal"));
});

test("se recalcula con el progreso: acertar falladas cambia el plan", () => {
  const data = datosFicticios();
  const antes = Quiz.planUltimaSemana(data, falladasTema(1, 8),
    "2026-12-24");
  const despues = Quiz.planUltimaSemana(data, [], "2026-12-24");
  assert.equal(antes.resumen.totalPendientes, 8);
  assert.equal(despues.resumen.totalPendientes, 0);
  assert.equal(antes.dias[0].sesiones[1].tipo, "falladas");
  assert.notEqual(despues.dias[0].sesiones[1].tipo, "falladas");
  assert.ok(despues.resumen.temasFlojos[0].score <
    antes.resumen.temasFlojos[0].score);
  // El plan no muta los datos de partida.
  const copia = JSON.stringify(data);
  Quiz.planUltimaSemana(data, falladasTema(1, 8), "2026-12-24");
  assert.equal(JSON.stringify(data), copia);
});

test("fecha: sin fijar provisional, en curso, hoy y pasada declaradas", () => {
  const data = datosFicticios();
  const sinFecha = Quiz.planUltimaSemana(
    { ...data, calendario: undefined }, falladasTema(1, 8),
    "2026-12-24");
  assert.equal(sinFecha.estado, "sin-fecha");
  assert.equal(sinFecha.dias.length, 7);
  assert.ok(sinFecha.aviso.includes("provisional"));
  const dentro = Quiz.planUltimaSemana(
    Quiz.fijarFechaExamen(data, "2026-12-27", "2026-12-24"),
    falladasTema(1, 8), "2026-12-24");
  assert.equal(dentro.estado, "en-curso");
  assert.equal(dentro.dias.length, 7);
  assert.equal(dentro.inicio, "2026-12-20");
  assert.equal(dentro.fin, "2026-12-26");
  assert.equal(dentro.dias.filter((d) => d.pasado).length, 4);
  assert.equal(dentro.dias.filter((d) => d.esHoy).length, 1);
  assert.equal(dentro.dias[6].esVispera, true);
  const hoy = Quiz.planUltimaSemana(
    Quiz.fijarFechaExamen(data, "2026-12-24", "2026-12-24"),
    [], "2026-12-24");
  assert.equal(hoy.estado, "examen-hoy");
  assert.equal(hoy.dias.length, 0);
  const pasada = Quiz.planUltimaSemana(
    Quiz.fijarFechaExamen(data, "2026-12-20", "2026-12-24"),
    [], "2026-12-24");
  assert.equal(pasada.estado, "examen-pasado");
  assert.equal(pasada.dias.length, 0);
  const enCurso = Quiz.planUltimaSemana(data, falladasTema(1, 8),
    "2027-01-05");
  assert.equal(enCurso.estado, "en-curso");
  assert.equal(enCurso.dias.filter((d) => d.esHoy).length, 1);
  assert.equal(enCurso.dias.filter((d) => d.pasado).length, 2);
});

test("fijar la fecha conserva el calendario y no toca el resto", () => {
  const data = datosFicticios();
  const cambiado = Quiz.fijarFechaExamen(data, "2027-02-01",
    "2026-12-24");
  assert.equal(cambiado.calendario.examen, "2027-02-01");
  assert.equal(cambiado.calendario.inicio, "2026-12-01");
  assert.equal(cambiado.calendario.ritmo, 3);
  assert.equal(cambiado.calendario.incluirPendientes, true);
  assert.deepEqual(cambiado.calendario.hechos, [2]);
  assert.equal(cambiado.temas["1"].seen, 40);
  assert.equal(cambiado.tribunal.intentos.length, 1);
  // Fecha inválida: no cambia nada.
  const intacto = Quiz.fijarFechaExamen(data, "2027-02-30",
    "2026-12-24");
  assert.equal(intacto.calendario.examen, "2027-01-10");
  // Sin calendario previo: se crea solo con la fecha.
  const nuevo = Quiz.fijarFechaExamen(null, "2027-03-01",
    "2026-12-24");
  assert.equal(nuevo.calendario.examen, "2027-03-01");
  assert.deepEqual(nuevo.calendario.hechos, []);
});

test("actualización desde test.145: datos intactos, sin campo nuevo",
  async () => {
    const datos145 = datosFicticios();
    const limpio = Quiz.normalizeStudyData(datos145);
    assert.equal(limpio.temas["1"].seen, 40);
    assert.equal(limpio.calendario.examen, "2027-01-10");
    assert.equal(limpio.tribunal.intentos.length, 1);
    assert.ok(!("ultimaSemana" in limpio),
      "el plan no añade ningún campo guardado");
    const storage = fakeStorage();
    assert.equal(await Quiz.saveStudyAsync(
      storage, limpio, fakeSecurity), true);
    assert.ok(JSON.parse(
      storage._data[Quiz._test.STUDY_KEY_OPOSICIONES]).encrypted);
    const leido = await Quiz.loadStudyAsync(storage, fakeSecurity);
    const plan = Quiz.planUltimaSemana(leido.data,
      falladasTema(1, 8), "2026-12-24");
    assert.equal(plan.resumen.temasFlojos[0].tema, 1);
    // Generar el plan no escribe nada en el almacenamiento.
    const antes = JSON.stringify(storage._data);
    Quiz.planUltimaSemana(leido.data, falladasTema(1, 8),
      "2026-12-24");
    assert.equal(JSON.stringify(storage._data), antes);
  });

test("interfaz: tarjeta, fijar fecha y sesiones enlazadas", async () => {
  const storage = fakeStorage();
  globalThis.localStorage = storage;
  try {
    const root = fakeRoot();
    const toasts = [];
    Quiz.mount(root, { toast: (m) => toasts.push(m),
      confirm: async () => true });
    root.click({ "data-quiz-mode": "oposiciones" });
    await tick(); await tick();
    for (const txt of [
        "🏁 Repaso de última semana: plan intensivo de 7 días",
        "Plan genérico declarado",
        "Fijar fecha de examen",
        "Día 1", "Día 7"]) {
      assert.ok(root.innerHTML.includes(txt), "falta: " + txt);
    }
    // Sin fecha elegida: error visible, nada guardado.
    root.click({ "data-quiz-action": "ultima-guardar-fecha" });
    assert.ok(root.innerHTML.includes("Elige primero la fecha"));
    // Fecha futura relativa a hoy: se guarda cifrada en el calendario.
    const futura = new Date(Date.now() + 30 * 86400000)
      .toISOString().slice(0, 10);
    root.change("quizUltimaExamen", futura);
    root.click({ "data-quiz-action": "ultima-guardar-fecha" });
    assert.ok(root.innerHTML.includes(
      "Fecha de examen guardada cifrada"));
    await tick(); await tick(); await tick();
    const guardado = JSON.parse(
      storage._data[Quiz._test.STUDY_KEY_OPOSICIONES]);
    assert.equal(guardado.calendario.examen, futura);
    assert.ok(!("ultimaSemana" in guardado));
    // Sesión de repaso exprés: abre la sección 9 del tema.
    root.click({ "data-quiz-action": "ultima-sesion",
      "data-quiz-tipo": "expres", "data-quiz-tema": "1" });
    assert.ok(root.innerHTML.includes('id="quizEstudioTemaCard"'));
    assert.ok(root.innerHTML.includes(
      '<details class="seccion-tema" open>'));
    assert.ok(root.innerHTML.includes("9. Repaso exprés"));
    // Tarjetas: abre la sección 10.
    root.click({ "data-quiz-action": "ultima-sesion",
      "data-quiz-tipo": "tarjetas", "data-quiz-tema": "2" });
    assert.ok(root.innerHTML.includes("10. Tarjetas relámpago"));
    // Tribunal: queda preparado con el tema de la sesión.
    root.click({ "data-quiz-action": "ultima-sesion",
      "data-quiz-tipo": "tribunal", "data-quiz-tema": "4" });
    assert.ok(toasts.some((m) =>
      m.includes("Tribunal preparado con el tema 4")));
    assert.ok(root.innerHTML.includes('id="quizTribunalCard"'));
    // Falladas sin pendientes: se declara, sin fallo silencioso.
    root.click({ "data-quiz-action": "ultima-sesion",
      "data-quiz-tipo": "falladas", "data-quiz-tema": "1" });
    assert.ok(toasts.some((m) =>
      m.includes("No tienes preguntas falladas pendientes")));
    // Oral sin voz en el entorno de pruebas: error declarado.
    root.click({ "data-quiz-action": "ultima-sesion",
      "data-quiz-tipo": "oral", "data-quiz-tema": "1" });
    assert.ok(root.innerHTML.includes('id="quizOralCard"'));
    assert.ok(root.innerHTML.includes("responde en voz alta"));
    // Simulacro: arranca el examen de 50.
    root.click({ "data-quiz-action": "ultima-sesion",
      "data-quiz-tipo": "simulacro", "data-quiz-tema": "0" });
    assert.ok(root.innerHTML.includes("de 50") ||
      root.innerHTML.includes("Simulacro"));
    // Cerrar el examen para parar su temporizador.
    root.click({ "data-quiz-action": "exam-close" });
  } finally {
    delete globalThis.localStorage;
  }
});

test("privacidad y avisos declarados en el código", () => {
  assert.ok(quizSrc.includes("Repaso de última semana (test.146)"));
  assert.ok(quizSrc.includes("plan GENÉRICO") ||
    quizSrc.includes("GENÉRICO, entre bloques"));
  assert.ok(quizSrc.includes("Se recalcula solo"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos en quiz");
});

test("versión test.154, SW v224 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.154"'));
  assert.ok(app.includes("Repaso de última semana"));
  assert.match(sw, /mi-dia-2-0-v224/);
  assert.ok(index.includes("quiz.js?v=43"));
  assert.ok(index.includes("app.js?v=180"));
  assert.ok(index.includes("styles.css?v=69"));
  assert.ok(sw.includes('"./quiz.js?v=43"'));
  assert.ok(sw.includes('"./app.js?v=180"'));
  assert.ok(sw.includes('"./styles.css?v=69"'));
  assert.ok(release.includes("Build: 2.0.0-test.154"));
  assert.ok(release.includes("Repaso de última semana"));
  assert.ok(release.includes("Service Worker actualizado a v224"));
  assert.ok(release.includes("actualización desde test.145"));
});
