/* Secciones por tema, lote B (test.137), pedidas por Josemi el
   2026-12-24: las diez secciones de estudio para los temas
   15, 16, 17, 18, 19, 20, 30, 32, 33 y 34, que se suman al
   lote A (20 temas disponibles). Solo datos ficticios. */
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
const LOTE_A = [15, 16, 17, 18, 19, 20, 30, 32, 33, 34];
const DISPONIBLES = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, ...LOTE_A];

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
/* Compatibilidad entre estados (arreglo 2026-12-24): quiz.js se
   publica solo primero por tamaño y el resto después, así que el
   commit intermedio lleva quiz nuevo con los tests anteriores.
   Estos tests aceptan un superconjunto de temas con secciones
   (lote futuro) y eligen dinámicamente el tema en preparación,
   para que ese intermedio no ponga la validación en rojo ni
   mande a Josemi un correo de fallo por un estado transitorio.
   La lista exacta de cada lote la fija preview-release.txt. */
const COMPLETOS = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 72];
function temaEnPreparacion() {
  const disponibles = Quiz.seccionesTemasDisponibles();
  return COMPLETOS.find((n) => !disponibles.includes(n));
}

test("lote B: 15-20, 30, 32-34 con secciones; 20 disponibles", () => {
  const disponibles = Quiz.seccionesTemasDisponibles();
  for (const n of DISPONIBLES) assert.ok(disponibles.includes(n),
    "tema " + n + " disponible a fondo (20 en test.137)");
  for (const n of LOTE_A) {
    assert.equal(Quiz.temaConSecciones(n), true, "tema " + n);
    const s = Quiz.seccionesTema(n);
    assert.ok(s, "secciones del tema " + n);
    for (const clave of ["esquema", "lineaTiempo", "mapa", "preguntas",
        "errores", "citas", "relaciones", "aula", "repaso", "tarjetas"]) {
      assert.ok(s[clave], "tema " + n + " con " + clave);
    }
  }
  /* Tema completo aún no incluido y tema no recibido: sin secciones
     inventadas; la interfaz los declara en preparación. */
  const enPreparacion = temaEnPreparacion();
  if (enPreparacion) {
    assert.equal(Quiz.temaConSecciones(enPreparacion), false);
    assert.equal(Quiz.seccionesTema(enPreparacion), null);
  }
  assert.equal(Quiz.seccionesTema(3), null);
  /* Estructura preparada para lotes: registro + extra por tema. */
  assert.deepEqual(Quiz._test.SECCIONES_TEMAS, disponibles);
  for (const n of DISPONIBLES) assert.ok(
    Quiz._test.SECCIONES_TEMAS.includes(n));
  for (const n of LOTE_A) {
    assert.ok(Quiz._test.SECCIONES_EXTRA[String(n)],
      "extra de relaciones/aula del tema " + n);
  }
});

test("línea de tiempo: solo años que constan en el resumen, en orden", () => {
  for (const n of LOTE_A) {
    const tema = Quiz._test.temaCompleto(n);
    const resumen = tema.resumenAudio.join(" ");
    const linea = Quiz.lineaTiempoTema(n);
    assert.ok(linea.length >= (n === 33 ? 0 : 5),
      "tema " + n + " con fechas: " + linea.length);
    assert.ok(linea.length <= 16, "selección acotada");
    let anterior = 0;
    for (const entry of linea) {
      assert.ok(entry.ano >= anterior, "orden cronológico en tema " + n);
      anterior = entry.ano;
      assert.ok(entry.texto.includes(String(entry.ano)),
        "el año consta en la frase: " + entry.texto.slice(0, 60));
      /* La frase sale del resumen del tema, no se inventa. */
      const base = entry.texto.replace(/^…/, "").replace(/…$/, "").slice(0, 50);
      assert.ok(resumen.includes(base),
        "frase derivada del resumen del tema " + n + ": " + base);
    }
  }
  /* Tema 33: sin años en el resumen fuera de las referencias;
     la sección se declara vacía en la app, no se inventa. */
  assert.equal(Quiz.lineaTiempoTema(33).length, 0);
  assert.equal(Quiz.lineaTiempoTema(30).length, 5,
    "el tema 30 trae cinco fechas que constan");
});

test("mapa, preguntas probables y tarjetas salen del tema", () => {
  for (const n of LOTE_A) {
    const tema = Quiz._test.temaCompleto(n);
    const mapa = Quiz.mapaConceptosTema(n);
    assert.ok(mapa.length >= 3, "nodos del tema " + n + ": " + mapa.length);
    for (let i = 0; i + 1 < mapa.length; i++) {
      assert.equal(mapa[i].enlace, mapa[i + 1].titulo,
        "enlace de estudio al nodo siguiente");
    }
    assert.equal(mapa[mapa.length - 1].enlace, "");
    const preguntas = Quiz.preguntasProbablesTema(n);
    assert.equal(preguntas.length, 10, "diez orientativas en tema " + n);
    for (const p of preguntas) {
      assert.ok(tema.dev.some((d) => d.q === p.q),
        "pregunta de desarrollo real del tema " + n);
      assert.ok(p.points.length >= 3, "puntos que tocar");
    }
    const tarjetas = Quiz.tarjetasTema(n);
    assert.equal(tarjetas.length, 12, "doce tarjetas en tema " + n);
    for (const tarjeta of tarjetas) {
      assert.ok(tarjeta.frente.length > 10 && tarjeta.reverso.length > 3);
      const deDesarrollo = tema.dev.some((d) => d.q === tarjeta.frente);
      const deTest = tema.test.some((q) => q.q === tarjeta.frente &&
        q.options[q.answer] === tarjeta.reverso);
      assert.ok(deDesarrollo || deTest,
        "tarjeta derivada del tema " + n + ": " + tarjeta.frente.slice(0, 50));
    }
  }
});

test("errores típicos: distractor real frente a la correcta", () => {
  for (const n of LOTE_A) {
    const tema = Quiz._test.temaCompleto(n);
    const errores = Quiz.erroresTema(n);
    assert.ok(errores.length >= 7 && errores.length <= 8,
      "errores en tema " + n + ": " + errores.length);
    for (const error of errores) {
      const item = tema.test.find((q) => q.q === error.pregunta);
      assert.ok(item, "ítem real del tema " + n);
      assert.equal(error.correcta, item.options[item.answer]);
      assert.ok(item.options.includes(error.distractor),
        "el distractor es una opción real del ítem");
      assert.notEqual(error.distractor, error.correcta);
      assert.equal(error.explicacion, item.explanation,
        "cómo evitarlo es la explicación del propio tema");
    }
  }
});

test("citas: entrecomilladas tal como constan; el resto, referencia", () => {
  for (const n of LOTE_A) {
    const tema = Quiz._test.temaCompleto(n);
    const resumen = tema.resumenAudio.join(" ");
    const citas = Quiz.citasTema(n);
    assert.ok(citas.length >= 4 && citas.length <= 6,
      "citas del tema " + n + ": " + citas.length);
    for (const cita of citas) {
      if (cita.tipo === "cita") {
        assert.ok(resumen.includes("«" + cita.cita + "»"),
          "cita literal en el resumen del tema " + n + ": " + cita.cita);
        assert.ok(cita.contexto.includes(cita.cita),
          "contexto con atribución");
      } else {
        assert.equal(cita.tipo, "referencia");
        assert.ok(Quiz.referenciasTema(n).biblio.includes(cita.cita),
          "referencia tal como consta en el tema " + n);
      }
    }
    const chunks = Quiz._test.audioChunksFor("citas-tema", n);
    assert.ok(chunks.length >= 4, "citas escuchables del tema " + n);
    assert.match(chunks.join(" "), /Citas imprescindibles/);
  }
});

test("relaciones defendibles, aula como propuestas y repaso de 5 minutos", () => {
  for (const n of LOTE_A) {
    const relaciones = Quiz.relacionesTema(n);
    assert.ok(relaciones.length >= 3, "relaciones del tema " + n);
    for (const rel of relaciones) {
      assert.ok(rel.tema >= 1 && rel.tema <= 72 && rel.tema !== n);
      assert.ok(rel.titulo.length > 5 && rel.texto.length > 40);
    }
    const aula = Quiz.aulaTema(n);
    assert.equal(aula.length, 3, "tres propuestas en tema " + n);
    for (const propuesta of aula) assert.ok(propuesta.length > 60);
    const repaso = Quiz.repasoExpresTema(n);
    assert.ok(repaso.palabras >= 600 && repaso.palabras <= 820,
      "guion de unos cinco minutos en tema " + n + ": " + repaso.palabras);
    assert.ok(repaso.minutos >= 4 && repaso.minutos <= 6,
      "minutos estimados del tema " + n + ": " + repaso.minutos);
    assert.match(repaso.paras[0], new RegExp("^Tema " + n + "\\."));
    const chunks = Quiz._test.audioChunksFor("repaso-expres", n);
    assert.ok(chunks.length > 15, "repaso escuchable del tema " + n);
  }
});

test("UI: tarjeta destacada, diez secciones y tema en preparación", async () => {
  const storage = fakeStorage();
  globalThis.localStorage = storage;
  try {
    const root = fakeRoot();
    const toasts = [];
    Quiz.mount(root, { toast: (m) => toasts.push(m) });
    root.click({ "data-quiz-mode": "oposiciones" });
    await tick(); await tick();
    for (const texto of ["🎓 Estudiar el tema a fondo",
        "quizSeccionesTema", "quizSeccionesVoice",
        "Ya disponibles: temas 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34",
        "1. Esquema visual",
        "2. Línea de tiempo de autores, obras y fechas clave",
        "3. Mapa de conceptos clave enlazados",
        "4. Preguntas frecuentes y probables de examen",
        "no son una predicción",
        "5. Errores típicos al responder y cómo evitarlos",
        "Error típico:",
        "6. Citas imprescindibles para memorizar",
        "▶ Escuchar citas",
        "7. Relación con otros temas",
        "8. Aplicación al aula",
        "Propuestas didácticas genéricas",
        "9. Repaso exprés de 5 minutos",
        "▶ Escuchar repaso exprés",
        "10. Tarjetas relámpago del tema",
        "Tarjeta 1 de 12",
        "Ver el esquema visual completo del tema 1",
        "🗺️ Esquema del tema 1"]) {
      assert.ok(root.innerHTML.includes(texto), "falta: " + texto);
    }
    assert.ok(root.innerHTML.indexOf("🎓 Estudiar el tema a fondo") <
      root.innerHTML.indexOf("🗺️ Esquema del tema"),
      "la tarjeta nueva va destacada, antes del esquema");
    assert.ok(root.innerHTML.indexOf("🗺️ Esquema del tema") <
      root.innerHTML.indexOf("Simulacro de examen"),
      "el esquema sigue antes que el simulacro");
    /* Tarjetas relámpago: voltear y avanzar. */
    const frente = Quiz.tarjetasTema(1)[0].frente;
    assert.ok(root.innerHTML.includes(frente.slice(0, 40)));
    root.click({ "data-quiz-action": "secciones-tarjeta-flip" });
    assert.ok(root.innerHTML.includes("Toca para volver a la pregunta"));
    root.click({ "data-quiz-action": "secciones-tarjeta-next" });
    assert.ok(root.innerHTML.includes("Tarjeta 2 de 12"));
    root.click({ "data-quiz-action": "secciones-tarjeta-prev" });
    assert.ok(root.innerHTML.includes("Tarjeta 1 de 12"));
    /* Escucha sin voz en el entorno: error declarado, no silencioso. */
    root.click({ "data-quiz-action": "audio-repaso-expres" });
    assert.ok(root.innerHTML.includes("no puede leer en voz alta"),
      "sin voz se declara en pantalla");
    /* Tema completo aún no incluido: en preparación, con disponibles. */
    const enPreparacion = temaEnPreparacion();
    if (enPreparacion) {
      root.change("quizSeccionesTema", String(enPreparacion));
      assert.ok(root.innerHTML.includes("en preparación, llegará en la"));
      assert.ok(root.innerHTML.includes("siguiente tanda"));
      assert.ok(root.innerHTML.includes(
        "Temas ya disponibles a fondo: <b>1, 2, 4, 5, 6, 7, 8, 9, 10, 11"));
      assert.ok(!root.innerHTML.includes("1. Esquema visual"),
        "sin secciones inventadas para el tema en preparación");
    }
    /* Tema 33 del lote B: diez secciones y línea vacía declarada. */
    root.change("quizSeccionesTema", "33");
    assert.ok(root.innerHTML.includes("Tema 33 · El discurso literario"));
    assert.ok(root.innerHTML.includes("2. Línea de tiempo"));
    assert.ok(root.innerHTML.includes(
      "no consta material suficiente para una línea de tiempo con fechas"),
      "línea del 33 declarada vacía, sin inventar fechas");
    assert.ok(root.innerHTML.includes("10. Tarjetas relámpago del tema"));
    /* Tema 15 del lote B con sus secciones. */
    root.change("quizSeccionesTema", "15");
    assert.ok(root.innerHTML.includes("Tema 15 · El sintagma verbal"));
    assert.ok(root.innerHTML.includes("1. Esquema visual"));
    /* Volver a un tema del lote A restaura sus secciones. */
    root.change("quizSeccionesTema", "11");
    assert.ok(root.innerHTML.includes("Tema 11 · Fonética y fonología"));
    assert.ok(root.innerHTML.includes("10. Tarjetas relámpago del tema"));
    /* Botón al esquema: mueve el tema completo y avisa. */
    root.click({ "data-quiz-action": "secciones-esquema" });
    assert.ok(root.innerHTML.includes("🗺️ Esquema del tema 11"));
    assert.ok(toasts.some((m) => m.includes("Esquema visual del tema 11")));
  } finally {
    delete globalThis.localStorage;
  }
});

test("actualización desde test.136: datos ficticios intactos", async () => {
  /* Guardado de estudio tal como lo dejaba test.136, con diario,
     objetivo, ahorcado y desarrollo: normalizar no pierde nada y
     no se añade ningún campo nuevo por las secciones. */
  const guardado136 = {
    v: 2,
    temas: { "1": { seen: 40, correct: 31, seconds: 3600,
      last: "2026-12-24T10:00:00.000Z" } },
    simulacros: [{ date: "2026-12-24T11:00:00.000Z", kind: "simulacro",
      label: "Simulacro de examen", correct: 35, total: 50, percent: 70,
      temas: [1, 2, 4], minutes: 60, auto: false }],
    glosarioSabidas: ["gl1d-0", "gl1r-2"],
    ortografia: { vistas: 20, aciertos: 17, falladas: ["orto-3"] },
    comentario: { "manrique-copla-iii": { "0": "bien" } },
    diario: { "2026-12-24": { preguntas: 40, aciertos: 31,
      segundos: 3600, actividad: 3, temas: [1] } },
    objetivo: { preguntas: 10, minutos: 15 },
    ahorcado: { partidas: 4, ganadas: 3, perdidas: 1 },
    desarrollo: { "1-0": { puntos: [0, 2], total: 4, nota: 5,
      date: "2026-12-24T12:00:00.000Z", segundos: 420 } }
  };
  const normalizado = Quiz.normalizeStudyData(
    JSON.parse(JSON.stringify(guardado136)));
  assert.deepEqual(normalizado.temas, guardado136.temas);
  assert.deepEqual(normalizado.simulacros, guardado136.simulacros);
  assert.deepEqual(normalizado.glosarioSabidas, guardado136.glosarioSabidas);
  assert.deepEqual(normalizado.ortografia, guardado136.ortografia);
  assert.deepEqual(normalizado.comentario, guardado136.comentario);
  assert.deepEqual(normalizado.diario, guardado136.diario);
  assert.deepEqual(normalizado.objetivo, guardado136.objetivo);
  assert.deepEqual(normalizado.ahorcado, guardado136.ahorcado);
  assert.equal(normalizado.desarrollo["1-0"].puntos.join(","), "0,2");
  for (const clave of ["ahorcado", "comentario", "desarrollo", "diario",
      "glosarioSabidas", "objetivo", "ortografia", "simulacros",
      "temas", "v"]) {
    assert.ok(clave in normalizado, "clave conservada: " + clave);
  }
  /* Ida y vuelta cifrada con el formato de test.136. */
  const storage = fakeStorage();
  assert.equal(await Quiz.saveStudyAsync(storage, guardado136, fakeSecurity),
    true);
  const leido = await Quiz.loadStudyAsync(storage, fakeSecurity);
  assert.deepEqual(leido.data.temas, guardado136.temas);
  assert.deepEqual(leido.data.diario, guardado136.diario);
  /* Posición de escucha antigua (resumen) y nueva (repaso) conviven. */
  const audioStorage = fakeStorage({
    "mi-dia-quiz-audio-tema1": JSON.stringify(
      { tema: 1, kind: "resumen", index: 3, rate: 1, voiceURI: "" })
  });
  globalThis.localStorage = audioStorage;
  try {
    const root = fakeRoot();
    Quiz.mount(root, {});
    root.click({ "data-quiz-mode": "oposiciones" });
    await tick(); await tick();
    assert.ok(root.innerHTML.includes("Posición guardada en el resumen"),
      "la posición de test.136 se sigue leyendo");
  } finally {
    delete globalThis.localStorage;
  }
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos en quiz");
  assert.ok(styles.includes(".estudio-tema-card"));
  assert.ok(styles.includes(".seccion-tema"));
  assert.ok(styles.includes(".linea-tiempo"));
});

test("versión test.137, SW v207 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.137"'));
  assert.ok(app.includes("Estudiar el tema a fondo"),
    "novedades de la versión");
  assert.ok(app.includes("en preparación y llegarán en la siguiente tanda"));
  assert.match(sw, /mi-dia-2-0-v207/);
  assert.ok(index.includes("quiz.js?v=32"));
  assert.ok(index.includes("app.js?v=163"));
  assert.ok(index.includes("styles.css?v=68"));
  assert.ok(sw.includes('"./quiz.js?v=32"'));
  assert.ok(sw.includes('"./app.js?v=163"'));
  assert.ok(sw.includes('"./styles.css?v=68"'));
  assert.ok(release.includes("Build: 2.0.0-test.137"));
  assert.ok(release.includes("Estudiar el tema a fondo"));
  assert.ok(release.includes("temas 15, 16, 17, 18, 19, 20, 30, 32, 33 y 34"));
  assert.ok(release.includes("en preparación y llegarán en la siguiente tanda"));
  assert.ok(release.includes("Service Worker actualizado a v207"));
  assert.ok(release.includes("actualización desde test.136"));
});
