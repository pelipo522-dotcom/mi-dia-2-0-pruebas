/* Tanda final para oposiciones (test.144), aprobada por Josemi
   el 2026-12-24: 7 calendario de estudio hasta el examen,
   9 estadísticas de fallos por apartado/tema/bloque,
   10 esquemas y resúmenes en PDF para imprimir, más extras:
   cuaderno de errores exportable y penalización configurable
   del simulacro. Solo datos ficticios en las pruebas. */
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
const HOY = "2026-12-24";

test("calendario: reparte los 48 completos y reserva repaso", () => {
  const cal = Quiz.calendarioEstudio(
    { examen: "2027-06-20", inicio: "2026-12-28", ritmo: 0 },
    HOY);
  assert.equal(cal.ok, true);
  assert.equal(cal.totalTemas, 48);
  assert.equal(cal.completosCount, 48);
  assert.equal(cal.pendientesCount, 24);
  const repartidos = cal.semanas.flatMap((s) => s.temas.map((t) => t.numero));
  assert.deepEqual(repartidos,
    Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero),
    "los 48 completos, en orden, sin repetir ni perder ninguno");
  assert.equal(cal.semanas.at(-1).tipo, "repaso",
    "la última semana queda de repaso general");
  assert.ok(cal.aviso.includes("repaso general"));
  const porSemana = cal.semanas.filter((s) => s.tipo === "temas")
    .map((s) => s.temas.length);
  assert.ok(Math.max(...porSemana) - Math.min(...porSemana) <= 1,
    "reparto parejo en ritmo automático");
  assert.ok(cal.diasRestantes > 0);
});

test("calendario: hueco declarado para los 24 no recibidos", () => {
  assert.deepEqual(Quiz.temasPendientesNumeros(),
    [3, 12, 13, 14, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 38,
     42, 43, 44, 45, 46, 47, 65, 70, 71]);
  const cal = Quiz.calendarioEstudio(
    { examen: "2027-06-20", inicio: "2026-12-28",
      incluirPendientes: true, ritmo: 0, hechos: [1, 3] }, HOY);
  assert.equal(cal.totalTemas, 72);
  const todos = cal.semanas.flatMap((s) => s.temas);
  assert.deepEqual(todos.map((t) => t.numero),
    Array.from({ length: 72 }, (_, i) => i + 1));
  const huecos = todos.filter((t) => !t.completo);
  assert.equal(huecos.length, 24);
  assert.ok(huecos.every((t) => t.titulo.length > 3),
    "cada hueco lleva el título corto oficial del tema");
  assert.equal(cal.hechosCount, 2);
  assert.equal(cal.progresoPct, 3);
});

test("calendario: ritmo fijo, temas fuera y errores declarados", () => {
  const corto = Quiz.calendarioEstudio(
    { examen: "2027-01-20", inicio: "2026-12-28", ritmo: 2 }, HOY);
  assert.equal(corto.ok, true);
  assert.ok(corto.temasFuera.length > 0,
    "con ritmo insuficiente se declara qué queda fuera");
  assert.ok(corto.aviso.includes("no caben todos los temas"));
  const sobrado = Quiz.calendarioEstudio(
    { examen: "2027-12-20", inicio: "2026-12-28", ritmo: 2 }, HOY);
  assert.equal(sobrado.temasFuera.length, 0);
  assert.ok(sobrado.semanas.filter((s) => s.tipo === "repaso").length > 1,
    "si sobran semanas quedan de repaso");
  const sinFecha = Quiz.calendarioEstudio(null, HOY);
  assert.equal(sinFecha.ok, false);
  assert.ok(sinFecha.error.includes("Aún no has fijado"));
  const invertido = Quiz.calendarioEstudio(
    { examen: "2026-12-20", inicio: "2026-12-28" }, HOY);
  assert.equal(invertido.ok, false);
  assert.ok(invertido.error.includes("posterior"));
  const imposible = Quiz.calendarioEstudio(
    { examen: "2027-02-30", inicio: "2026-12-28" }, HOY);
  assert.equal(imposible.ok, false, "30 de febrero no es fecha válida");
});

test("calendario y penalización: campos opcionales que se conservan", () => {
  const base = { v: 2, temas: { 1: { seen: 10, correct: 7,
    seconds: 600, last: "2026-12-24T10:00:00" } }, simulacros: [],
    glosarioSabidas: [], ortografia: { vistas: 0, aciertos: 0,
    falladas: [] }, comentario: {} };
  const sinNada = Quiz.normalizeStudyData(base);
  assert.ok(!("calendario" in sinNada),
    "sin fijar fecha no se añade calendario a datos de test.143");
  assert.ok(!("penalizacion" in sinNada));
  let conCal = Quiz.setCalendario(base,
    { examen: "2027-06-20", inicio: "2026-12-28",
      incluirPendientes: true, ritmo: 3 });
  assert.equal(conCal.calendario.ritmo, 3);
  conCal = Quiz.toggleTemaHecho(conCal, 1);
  conCal = Quiz.toggleTemaHecho(conCal, 3);
  assert.deepEqual(conCal.calendario.hechos, [1, 3]);
  const reajustado = Quiz.setCalendario(conCal,
    { examen: "2027-07-20", inicio: "2026-12-28", ritmo: 0 });
  assert.deepEqual(reajustado.calendario.hechos, [1, 3],
    "reajustar fechas conserva los temas hechos");
  const desmarcado = Quiz.toggleTemaHecho(reajustado, 1);
  assert.deepEqual(desmarcado.calendario.hechos, [3]);
  assert.equal(desmarcado.temas["1"].seen, 10,
    "el progreso anterior queda intacto");
  const borrado = Quiz.setCalendario(desmarcado, null);
  assert.ok(!("calendario" in borrado));
  let conPen = Quiz.setPenalizacion(base, 0.25);
  assert.equal(Quiz.penalizacionDe(conPen), 0.25);
  conPen = Quiz.setPenalizacion(conPen, 0);
  assert.ok(!("penalizacion" in conPen),
    "sin penalización no se guarda campo");
  assert.equal(Quiz.penalizacionDe(
    Quiz.setPenalizacion(base, 0.4)), 0,
    "penalización no ofrecida se descarta, no se inventa");
});

test("penalización: nota recalculada y blancas sin penalizar", () => {
  const qs = [0, 1, 2, 3].map((i) => ({ id: "q" + i, topic: 1,
    topicTitle: "T", apartado: "A", q: "¿?", options: ["a", "b"],
    answer: 0, explanation: "porque sí" }));
  const sinPen = Quiz.gradeExam(qs, [0, 0, 1, -1]);
  assert.equal(sinPen.correct, 2);
  assert.equal(sinPen.wrong, 1);
  assert.equal(sinPen.blank, 1);
  assert.equal(sinPen.nota10, 5);
  const conPen = Quiz.gradeExam(qs, [0, 0, 1, -1], 0.25);
  assert.equal(conPen.puntosNetos, 1.75);
  assert.equal(conPen.nota10, 4.38);
  const suelo = Quiz.gradeExam(qs, [1, 1, 1, 1], 1);
  assert.equal(suelo.nota10, 0, "la nota no baja de cero");
  const soloBlancas = Quiz.gradeExam(qs, [-1, -1, -1, -1], 0.5);
  assert.equal(soloBlancas.wrong, 0);
  assert.equal(soloBlancas.nota10, 0);
});

test("estadísticas: sin datos no inventa cifras", () => {
  const stats = Quiz.estadisticasFallos(null, [], HOY);
  assert.equal(stats.hayDatos, false);
  assert.equal(stats.totalSeen, 0);
  assert.deepEqual(stats.temasFlojos, []);
  assert.deepEqual(stats.apartadosFlojos, []);
  assert.equal(stats.tendencia, null);
  assert.ok(stats.bloques.every((b) => b.pctAcierto === null));
});

test("estadísticas: temas, apartados, bloques y evolución", () => {
  const study = {
    temas: {
      1: { seen: 20, correct: 10, seconds: 600, last: "2026-12-24" },
      2: { seen: 20, correct: 18, seconds: 300, last: "2026-12-23" },
      72: { seen: 4, correct: 1, seconds: 0, last: "2026-12-22" }
    },
    simulacros: [{ date: "2026-12-24T10:00:00", kind: "simulacro",
      label: "Simulacro de examen", correct: 30, total: 50,
      percent: 60, temas: [1, 2], minutes: 60, auto: false,
      penalizacion: 0.25, nota10: 5.5 }],
    diario: {
      "2026-12-24": { preguntas: 20, aciertos: 10, segundos: 0,
        actividad: 0, temas: [1] },
      "2026-12-17": { preguntas: 20, aciertos: 16, segundos: 0,
        actividad: 0, temas: [1] }
    }
  };
  const review = [{ id: "op1p-01", fails: 3 },
    { id: "op1p-02", fails: 2 }, { id: "op2p-01", fails: 1 }];
  const stats = Quiz.estadisticasFallos(study, review, HOY);
  assert.equal(stats.hayDatos, true);
  assert.equal(stats.temasFlojos[0].tema, 1,
    "el tema más flojo con datos fiables va primero");
  assert.equal(stats.temasFlojos[0].pctAcierto, 50);
  assert.ok(!stats.temasFlojos.some((t) => t.tema === 72),
    "con menos de 5 vistas no entra en el ranking fiable");
  assert.equal(stats.totalPendientes, 3);
  assert.ok(stats.apartadosFlojos.length >= 1);
  assert.equal(stats.apartadosFlojos[0].tema, 1);
  assert.ok(stats.apartadosFlojos[0].fallos >= 3);
  const lengua = stats.bloques.find((b) => b.id === "lengua");
  assert.equal(lengua.seen, 40);
  assert.equal(lengua.pctAcierto, 70);
  assert.equal(stats.evolucion.length, 4);
  assert.equal(stats.evolucion[3].preguntas, 20);
  assert.equal(stats.tendencia, -30,
    "tendencia frente a la semana anterior con datos suficientes");
  assert.equal(stats.simulacros[0].nota10, 5.5,
    "el historial conserva penalización y nota");
  const filtroTema = Quiz.pickFalladasFiltro(review, { tema: 1 }, 80);
  assert.equal(filtroTema.length, 2);
  const apartado = stats.apartadosFlojos[0].apartado;
  const filtroApartado = Quiz.pickFalladasFiltro(review,
    { tema: 1, apartado }, 80);
  assert.ok(filtroApartado.length >= 1);
  assert.ok(filtroApartado.every((q) => q.topic === 1));
  const filtroBloque = Quiz.pickFalladasFiltro(review,
    { bloque: "lengua" }, 80);
  assert.equal(filtroBloque.length, 3);
});

test("cuaderno de errores: orden, contenido y texto exportable", () => {
  const review = [{ id: "op1p-01", fails: 1 },
    { id: "op1p-02", fails: 4 }];
  const errores = Quiz.cuadernoErrores(review);
  assert.equal(errores.length, 2);
  assert.equal(errores[0].id, "op1p-02",
    "primero la más fallada");
  assert.ok(errores[0].correcta.length > 3);
  assert.ok(errores[0].explanation.includes("Tema 1"));
  const texto = Quiz.cuadernoErroresTexto(review,
    "2026-12-24T10:00:00");
  assert.ok(texto.includes("Cuaderno de errores"));
  assert.ok(texto.includes("Respuesta correcta:"));
  assert.ok(texto.includes("No se guarda qué opción marcaste"));
  assert.deepEqual(Quiz.cuadernoErrores([]), []);
});

test("PDF: esquemas y resúmenes por tema, bloque y todos", () => {
  const bloquesTema = Quiz.pdfBloquesSeleccion([1], "ambos",
    "2026-12-24T10:00:00");
  assert.ok(bloquesTema.some((b) => b.texto &&
    b.texto.startsWith("Tema 1.")));
  assert.ok(bloquesTema.some((b) => b.texto === "Esquema del tema"));
  assert.ok(bloquesTema.some((b) => b.texto === "Resumen del tema"));
  const pdf = Quiz.buildPdfTexto(bloquesTema);
  const cabecera = Buffer.from(pdf.bytes.slice(0, 8)).toString("latin1");
  assert.equal(cabecera, "%PDF-1.4");
  assert.ok(pdf.paginas >= 4, "tema completo en varias páginas A4");
  const cuerpo = Buffer.from(pdf.bytes).toString("latin1");
  assert.ok(cuerpo.includes("/MediaBox [0 0 595.28 841.89]"));
  assert.ok(cuerpo.includes("%%EOF"));
  assert.ok(cuerpo.includes("startxref"));
  const soloEsquema = Quiz.buildPdfTexto(
    Quiz.pdfBloquesSeleccion([1], "esquema", "2026-12-24"));
  assert.ok(soloEsquema.paginas < pdf.paginas,
    "solo esquema ocupa menos que esquema y resumen");
  const bloque = Quiz.pdfBloquesSeleccion(
    Quiz.temasCompletosEnBloque("lengua"), "esquema", "2026-12-24");
  assert.ok(bloque[2].texto.includes("Temas incluidos"));
  const todos = Quiz.buildPdfTexto(Quiz.pdfBloquesSeleccion(
    Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero),
    "esquema", "2026-12-24"));
  assert.ok(todos.paginas > 48,
    "los 48 esquemas generan un PDF multipágina real");
  const cuaderno = Quiz.buildPdfTexto(Quiz.pdfBloquesCuaderno(
    [{ id: "op1p-01", fails: 2 }], "2026-12-24T10:00:00"));
  assert.ok(cuaderno.paginas >= 1);
  assert.ok(Buffer.from(cuaderno.bytes).toString("latin1")
    .includes("Cuaderno de errores"));
});

test("actualización desde test.143 con datos ficticios intactos",
  async () => {
    const datos143 = {
      v: 2,
      temas: { 1: { seen: 30, correct: 21, seconds: 1800,
        last: "2026-12-24T09:00:00" } },
      simulacros: [{ date: "2026-12-23T10:00:00",
        kind: "simulacro", label: "Simulacro de examen",
        correct: 35, total: 50, percent: 70, temas: [1, 2],
        minutes: 60, auto: false }],
      glosarioSabidas: ["gl1d-0"],
      ortografia: { vistas: 10, aciertos: 8, falladas: ["orto-1"] },
      comentario: {},
      diario: { "2026-12-24": { preguntas: 10, aciertos: 7,
        segundos: 300, actividad: 1, temas: [1] } },
      objetivo: { preguntas: 30, minutos: 45 },
      ahorcado: { partidas: 3, ganadas: 2, perdidas: 1 },
      desarrollo: { "1-0": { puntos: [0, 1], total: 4, nota: 5,
        date: "2026-12-24", segundos: 240 } },
      voz: { oral: { "1-0": { puntos: [0], total: 4, nota: 2.5,
          date: "2026-12-24" } },
        dictado: { vistas: 5, aciertos: 4, falladas: [] },
        coche: { sesiones: 1, preguntas: 10 } },
      lengua: { sintaxis: { completadas: 2, pasos: 10,
          aciertos: 8, falladas: [] },
        morfologia: { vistas: 10, aciertos: 7, falladas: [] } },
      literatura: { comparaciones: { vistas: 4, aciertos: 3,
          falladas: [] }, relacion: {}, textos: {} }
    };
    const limpio = Quiz.normalizeStudyData(datos143);
    assert.equal(limpio.temas["1"].seen, 30);
    assert.equal(limpio.simulacros[0].correct, 35);
    assert.ok(!("penalizacion" in limpio.simulacros[0]),
      "el historial de test.143 no gana penalización inventada");
    assert.deepEqual(limpio.glosarioSabidas, ["gl1d-0"]);
    assert.equal(limpio.diario["2026-12-24"].preguntas, 10);
    assert.equal(limpio.voz.coche.sesiones, 1);
    assert.equal(limpio.lengua.sintaxis.completadas, 2);
    assert.equal(limpio.literatura.comparaciones.vistas, 4);
    assert.ok(!("calendario" in limpio));
    assert.ok(!("penalizacion" in limpio));
    const storage = fakeStorage();
    assert.equal(await Quiz.saveStudyAsync(
      storage, limpio, fakeSecurity), true);
    const raw = storage._data[Quiz._test.STUDY_KEY_OPOSICIONES];
    assert.ok(JSON.parse(raw).encrypted,
      "el plan se guarda cifrado, nunca en claro con clave");
    const leido = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.equal(leido.data.temas["1"].correct, 21);
    const conFinal = Quiz.setPenalizacion(
      Quiz.setCalendario(leido.data,
        { examen: "2027-06-20", inicio: "2026-12-28", ritmo: 0 }),
      0.25);
    assert.equal(await Quiz.saveStudyAsync(
      storage, conFinal, fakeSecurity), true);
    const releido = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.equal(releido.data.calendario.examen, "2027-06-20");
    assert.equal(releido.data.penalizacion, 0.25);
    assert.equal(releido.data.temas["1"].seen, 30,
      "añadir calendario y penalización no toca el progreso");
  });

test("interfaz: calendario, estadísticas, cuaderno, PDF y penalización",
  async () => {
    const storage = fakeStorage();
    globalThis.localStorage = storage;
    try {
      const root = fakeRoot();
      const toasts = [];
      Quiz.mount(root, { toast: (m) => toasts.push(m),
        confirm: async () => true });
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      for (const txt of ["📅 Calendario de estudio hasta el examen",
          "📊 Estadísticas de fallos por apartado, tema y bloque",
          "📓 Cuaderno de errores",
          "🖨️ Esquemas y resúmenes en PDF para imprimir",
          "Penalización por fallo",
          "Sin datos aún",
          "Aún no has fijado la fecha de examen",
          "Guardar en Archivos"]) {
        assert.ok(root.innerHTML.includes(txt), "falta: " + txt);
      }
      root.click({ "data-quiz-action": "cal-guardar" });
      assert.ok(root.innerHTML.includes(
        "Elige primero la fecha de examen"),
        "sin fecha declara el error, sin fallo silencioso");
      root.change("quizCalExamen", "2027-06-20");
      root.change("quizCalInicio", "2026-12-28");
      root.change("quizCalPendientes", "", true);
      root.click({ "data-quiz-action": "cal-guardar" });
      assert.ok(root.innerHTML.includes("72 temas en el plan"));
      assert.ok(root.innerHTML.includes(
        "Hueco: tema aún no recibido"));
      root.change("quizHecho1", "", true);
      assert.ok(root.innerHTML.includes("1 de 72 temas hechos"));
      root.change("quizPenalizacion", "0.25");
      assert.ok(root.innerHTML.includes("-0,25 por fallo"));
      await tick(); await tick(); await tick();
      const guardado = JSON.parse(
        storage._data[Quiz._test.STUDY_KEY_OPOSICIONES]);
      assert.equal(guardado.calendario.examen, "2027-06-20");
      assert.deepEqual(guardado.calendario.hechos, [1]);
      assert.equal(guardado.penalizacion, 0.25);
      root.click({ "data-quiz-action": "start-simulacro" });
      assert.ok(root.innerHTML.includes("Simulacro de examen"));
      root.click({ "data-quiz-exam-option": "0" });
      root.click({ "data-quiz-action": "exam-deliver" });
      await tick(); await tick();
      assert.ok(root.innerHTML.includes("Nota recalculada"),
        "la nota se recalcula según penalización al entregar");
      assert.ok(root.innerHTML.includes("sobre 10 con -0,25"));
      assert.ok(root.innerHTML.includes(
        "Las dejadas en blanco no penalizan"));
      root.click({ "data-quiz-action": "exam-close" });
      assert.ok(root.innerHTML.includes("📓 Cuaderno de errores"));
      assert.ok(root.innerHTML.includes("falladas pendientes"),
        "las falladas del simulacro entran en el cuaderno");
    } finally {
      delete globalThis.localStorage;
    }
  });

test("privacidad y límites declarados en el código", () => {
  assert.ok(quizSrc.includes("Tanda final (test.144)"));
  assert.ok(quizSrc.includes("no puede guardar directamente en Archivos"));
  assert.ok(quizSrc.includes("el histórico guardado no registra"));
  assert.ok(quizSrc.includes("sin inventar"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos en quiz");
});

test("versión test.153, SW v223 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.153"'));
  assert.ok(app.includes("Calendario de estudio hasta el examen"));
  assert.ok(app.includes("Estadísticas de fallos"));
  assert.ok(app.includes("Cuaderno de errores"));
  assert.match(sw, /mi-dia-2-0-v223/);
  assert.ok(index.includes("quiz.js?v=43"));
  assert.ok(index.includes("app.js?v=179"));
  assert.ok(index.includes("styles.css?v=69"));
  assert.ok(sw.includes('"./quiz.js?v=43"'));
  assert.ok(sw.includes('"./app.js?v=179"'));
  assert.ok(sw.includes('"./styles.css?v=69"'));
  assert.ok(release.includes("Build: 2.0.0-test.153"));
  assert.ok(release.includes("Calendario de estudio hasta el examen"));
  assert.ok(release.includes("Estadísticas de fallos por apartado"));
  assert.ok(release.includes("Cuaderno de errores"));
  assert.ok(release.includes("Service Worker actualizado a v223"));
  assert.ok(release.includes("actualización desde test.143"));
});
