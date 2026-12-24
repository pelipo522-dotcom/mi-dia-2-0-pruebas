/* Esquema de cada tema, comentario de texto guiado, ortografía y
   glosario (test.134), pedidos por Josemi el 2026-12-24.
   Solo datos ficticios. */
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
const release = readFileSync(new URL("../preview-release.txt", import.meta.url), "utf8");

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
  const body = { innerHTML: "" };
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector(sel) { return sel === "#quizGlosarioBody" ? body : null; },
    _handlers: handlers,
    _body: body,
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

test("esquema: los 48 temas con introducción, apartados y conclusión", () => {
  assert.equal(Quiz._test.TEMAS_COMPLETOS.length, 48);
  for (const tema of Quiz._test.TEMAS_COMPLETOS) {
    const esquema = Quiz.esquemaTema(tema.numero);
    assert.ok(esquema, "tema " + tema.numero);
    assert.ok(esquema.secciones.length >= 5,
      "tema " + tema.numero + " con apartados");
    assert.match(esquema.secciones[0].titulo, /Introducción/,
      "tema " + tema.numero + " empieza por la introducción");
    assert.match(esquema.secciones[esquema.secciones.length - 1].titulo,
      /Conclus/, "tema " + tema.numero + " cierra con la conclusión");
    for (const seccion of esquema.secciones) {
      assert.ok(!/^Referencias/.test(seccion.titulo),
        "sin referencias en el esquema del tema " + tema.numero);
      assert.ok(seccion.ideas.length <= 2, "ideas clave breves");
      for (const idea of seccion.ideas) {
        assert.ok(idea.length <= 265, "idea breve: " + idea.slice(0, 60));
        /* La idea sale del resumen del tema, no se inventa. */
        const base = idea.replace(/…$/, "").slice(0, 60);
        assert.ok(tema.resumenAudio.join(" ").includes(base),
          "idea derivada del resumen del tema " + tema.numero);
      }
    }
    const chunks = Quiz._test.audioChunksFor("esquema", tema.numero);
    assert.ok(chunks.length > 5, "esquema escuchable del tema " + tema.numero);
    assert.match(chunks[0], new RegExp("^Tema " + tema.numero + "\\. Esquema"));
  }
  assert.equal(Quiz.esquemaTema(3), null, "tema no recibido: sin esquema");
  const e50 = Quiz.esquemaTema(50);
  assert.ok(e50.secciones.some((s) => /Publicación y acogida/.test(s.titulo)));
});

test("glosario: tarjetas derivadas, años tapados y sin inventar fechas", () => {
  const todas = Quiz.glosarioCards(0, "todos");
  const conceptos = Quiz.glosarioCards(0, "conceptos");
  const autores = Quiz.glosarioCards(0, "autores");
  assert.equal(conceptos.length, 48 * 20);
  assert.ok(autores.length > 700, "autores/obras/fechas: " + autores.length);
  assert.equal(todas.length, conceptos.length + autores.length);
  assert.equal(new Set(todas.map((c) => c.id)).size, todas.length,
    "ids únicos");
  for (const card of autores) {
    assert.match(card.id, /^gl\d+r-\d+$/);
    if (/____/.test(card.frente)) {
      assert.ok(!/\b(1[0-9]{3}|20[0-2][0-9])\b/.test(
        card.frente.split("\n").slice(1).join("\n")),
        "años tapados en el frente: " + card.id);
      assert.match(card.reverso, /\b(1[0-9]{3}|20[0-2][0-9])\b/,
        "el reverso conserva el año que consta: " + card.id);
    } else {
      assert.match(card.frente, /no consta año/,
        "sin año se declara: " + card.id);
    }
    assert.match(card.detalle, /no se ha añadido ninguna|tal como consta/);
  }
  const quijote = Quiz.glosarioCards(50, "autores")
    .find((c) => c.reverso.includes("Juan de la Cuesta, 1605"));
  assert.ok(quijote, "la referencia del Quijote consta en el tema 50");
  assert.ok(quijote.frente.includes("____"));
  assert.ok(quijote.reverso.includes("1615"));
  const concepto = Quiz.glosarioCards(1, "conceptos")[0];
  assert.equal(concepto.frente, Quiz._test.TEMAS_COMPLETOS[0].dev[0].q);
  assert.ok(concepto.reverso.includes(
    Quiz._test.TEMAS_COMPLETOS[0].dev[0].points[0]));
  /* Búsqueda sin acentos y filtro de pendientes. */
  const encontradas = Quiz.glosarioFiltrar(
    Quiz.glosarioCards(50, "autores"), "cervantes", [], false);
  assert.ok(encontradas.length >= 1);
  const pendientes = Quiz.glosarioFiltrar(todas, "",
    [todas[0].id], true);
  assert.equal(pendientes.length, todas.length - 1);
  let data = Quiz.toggleGlosarioSabida(null, todas[0].id);
  assert.deepEqual(data.glosarioSabidas, [todas[0].id]);
  data = Quiz.toggleGlosarioSabida(data, todas[0].id);
  assert.deepEqual(data.glosarioSabidas, []);
  assert.deepEqual(Quiz.toggleGlosarioSabida(null, "id-inventado")
    .glosarioSabidas, []);
});

test("ortografía: banco correcto por categorías y repaso de falladas", () => {
  const banco = Quiz._test.ORTOGRAFIA;
  assert.equal(banco.length, 84);
  for (const cat of Quiz._test.ORTOGRAFIA_CATS) {
    assert.equal(banco.filter((i) => i.cat === cat.id).length, 12, cat.id);
    const picked = Quiz.pickOrtografia(10, cat.id, seededRng(5));
    assert.equal(picked.length, 10);
    for (const item of picked) assert.equal(item.cat, cat.id);
  }
  assert.equal(new Set(banco.map((i) => i.id)).size, banco.length);
  for (const item of banco) {
    assert.ok(item.options.length >= 2 && item.options.length <= 4);
    assert.ok(item.answer >= 0 && item.answer < item.options.length);
    assert.equal(new Set(item.options).size, item.options.length,
      "opciones distintas en " + item.id);
    assert.ok(item.explicacion.length > 25, "explicación en " + item.id);
  }
  const todas = Quiz.pickOrtografia(10, "todas", seededRng(9));
  assert.equal(new Set(todas.map((i) => i.id)).size, 10, "sin repetidas");
  let data = Quiz.recordOrtografia(null, banco[0].id, false);
  assert.deepEqual(data.ortografia,
    { vistas: 1, aciertos: 0, falladas: [banco[0].id] });
  data = Quiz.recordOrtografia(data, banco[0].id, true);
  assert.deepEqual(data.ortografia,
    { vistas: 2, aciertos: 1, falladas: [] },
    "al acertarla sale de falladas");
  assert.equal(Quiz.recordOrtografia(null, "orto-9999", false)
    .ortografia.vistas, 0);
});

test("comentario guiado: textos atribuidos, generado declarado y autoevaluación", () => {
  const textos = Quiz._test.COMENTARIO_TEXTOS;
  assert.equal(textos.length, 6);
  assert.deepEqual(Quiz._test.COMENTARIO_PASOS,
    ["Localización", "Tema y estructura", "Análisis formal",
     "Contenido e interpretación", "Conclusión y valoración"]);
  for (const texto of textos) {
    assert.equal(texto.pasos.length, 5, texto.id);
    assert.ok(texto.texto.join(" ").length > 80, texto.id);
    for (const paso of texto.pasos) {
      assert.ok(paso.guia.length >= 2, texto.id);
      assert.ok(paso.modelo.length > 120, texto.id);
    }
  }
  const clasicos = textos.filter((t) => /dominio público/.test(t.localizacion));
  assert.equal(clasicos.length, 5);
  for (const autor of ["Jorge Manrique", "Garcilaso de la Vega",
    "Francisco de Quevedo", "Gustavo Adolfo Bécquer", "Miguel de Cervantes"]) {
    assert.ok(textos.some((t) => t.autor === autor), autor);
  }
  const generado = textos.find((t) => /generado/.test(t.id));
  assert.match(generado.autor, /generado para practicar/);
  assert.match(generado.localizacion, /declarado como tal/);
  let data = Quiz.recordComentarioAuto(null, textos[0].id, 0, "bien");
  assert.deepEqual(data.comentario, { [textos[0].id]: { "0": "bien" } });
  assert.deepEqual(Quiz.recordComentarioAuto(null, "no-existe", 0, "bien")
    .comentario, {});
  assert.deepEqual(Quiz.recordComentarioAuto(null, textos[0].id, 9, "bien")
    .comentario, {});
  assert.deepEqual(Quiz.recordComentarioAuto(null, textos[0].id, 0, "regular")
    .comentario, {});
});

test("actualización desde test.132: plan v1, repaso y puntuaciones intactos", async () => {
  const v1 = {
    v: 1,
    temas: { "1": { seen: 4, correct: 3, seconds: 600, last: "2026-12-24" } },
    simulacros: [{ date: "2026-12-24T12:00:00.000Z", kind: "simulacro",
      label: "Simulacro de examen", correct: 40, total: 50, percent: 80,
      temas: [1, 50], minutes: 60, auto: false }]
  };
  const storage = fakeStorage({
    "mi-dia-quiz-review-oposiciones":
      JSON.stringify([{ id: "op1p-01", fails: 2 }]),
    "mi-dia-quiz-best-oposiciones":
      JSON.stringify({ points: 120, correct: 9, date: "2026-12-20" })
  });
  await Quiz.saveStudyAsync(storage, v1, fakeSecurity);
  const loaded = await Quiz.loadStudyAsync(storage, fakeSecurity);
  assert.equal(loaded.data.v, 2);
  assert.deepEqual(loaded.data.temas, v1.temas, "progreso intacto");
  assert.equal(loaded.data.simulacros.length, 1, "historial intacto");
  assert.deepEqual(loaded.data.glosarioSabidas, []);
  assert.deepEqual(loaded.data.ortografia,
    { vistas: 0, aciertos: 0, falladas: [] });
  assert.deepEqual(loaded.data.comentario, {});
  /* Guardar lo nuevo cifrado no toca repaso ni puntuaciones. */
  let data = Quiz.toggleGlosarioSabida(loaded.data, "gl50r-4");
  data = Quiz.recordOrtografia(data, "orto-1", false);
  data = Quiz.recordComentarioAuto(data, "manrique-copla-iii", 0, "media");
  assert.equal(await Quiz.saveStudyAsync(storage, data, fakeSecurity), true);
  const raw = JSON.parse(storage._data["mi-dia-quiz-estudio-oposiciones"]);
  assert.equal(raw.encrypted, true);
  assert.ok(!JSON.stringify(raw).includes("gl50r-4"),
    "el glosario no va en claro");
  const reloaded = await Quiz.loadStudyAsync(storage, fakeSecurity);
  assert.deepEqual(reloaded.data, Quiz.normalizeStudyData(data));
  const review = await Quiz.loadReviewAsync(storage, fakeSecurity);
  assert.deepEqual(review.review, [{ id: "op1p-01", fails: 2 }]);
  assert.deepEqual(Quiz.loadBestScore(storage, "oposiciones"),
    { points: 120, correct: 9, date: "2026-12-20" });
});

test("UI: esquema protagonista, comentario, ortografía y glosario", async () => {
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
    for (const texto of ["🗺️ Esquema del tema 1", "Escuchar esquema",
      "Introducción.", "Conclusión.", "✍️ Comentario de texto guiado",
      "Jorge Manrique", "🔤 Ortografía y acentuación", "84 ejercicios",
      "🃏 Glosario: autores, obras, fechas y conceptos", "Ya me lo sé",
      "Simulacro de examen"]) {
      assert.ok(root.innerHTML.includes(texto), "falta en pantalla: " + texto);
    }
    assert.ok(root.innerHTML.indexOf("🗺️ Esquema del tema") <
      root.innerHTML.indexOf("Simulacro de examen"),
      "el esquema va protagonista, antes que el simulacro");
    /* Cambiar el tema desde el selector del esquema. */
    root.change("quizEsquemaTema", "50");
    assert.ok(root.innerHTML.includes("🗺️ Esquema del tema 50"));
    assert.ok(root.innerHTML.includes("Publicación y acogida de la obra"));
    /* Comentario: paso, modelo, borrador y autoevaluación. */
    root.click({ "data-quiz-action": "comentario-paso", "data-quiz-paso": "1" });
    assert.ok(root.innerHTML.includes("Paso 2 de 5: Tema y estructura"));
    root.input("quizComentarioDraft", "Borrador ficticio del paso 2");
    root.click({ "data-quiz-action": "comentario-modelo" });
    assert.ok(root.innerHTML.includes("Respuesta modelo"));
    assert.ok(root.innerHTML.includes("Borrador ficticio del paso 2"),
      "el borrador sobrevive al repintado");
    root.click({ "data-quiz-auto": "bien" });
    await tick(); await tick();
    let saved = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.equal(saved.data.comentario["manrique-copla-iii"]["1"], "bien");
    /* Ortografía: tanda completa con corrección y explicación. */
    root.click({ "data-quiz-action": "orto-start" });
    assert.ok(root.innerHTML.includes("Ejercicio 1 de 10"));
    for (let i = 0; i < 10; i++) {
      root.click({ "data-quiz-orto-option": "0" });
      assert.ok(root.innerHTML.includes("Correcto") ||
        root.innerHTML.includes("respuesta correcta era"),
        "corrección inmediata en el ejercicio " + (i + 1));
      root.click({ "data-quiz-action": "orto-next" });
    }
    assert.match(root.innerHTML, /Resultado: \d+ de 10 \(\d+ %\)/);
    for (let i = 0; i < 60; i++) {
      saved = await Quiz.loadStudyAsync(storage, fakeSecurity);
      if (saved.data.ortografia.vistas === 10) break;
      await tick();
    }
    assert.equal(saved.data.ortografia.vistas, 10);
    /* Glosario: voltear, marcar sabida, buscar y filtrar. */
    root.change("quizGlosarioTema", "50");
    root.change("quizGlosarioTipo", "autores");
    root.input("quizGlosarioBuscar", "cervantes");
    assert.ok(root._body.innerHTML.includes("Cervantes") ||
      root._body.innerHTML.includes("____"),
      "la búsqueda encuentra la tarjeta de Cervantes");
    root.click({ "data-quiz-action": "glosario-flip" });
    assert.ok(root.innerHTML.includes("tal como consta"),
      "el reverso declara la referencia tal como consta");
    root.click({ "data-quiz-action": "glosario-sabida" });
    for (let i = 0; i < 60; i++) {
      saved = await Quiz.loadStudyAsync(storage, fakeSecurity);
      if (saved.data.glosarioSabidas.length === 1) break;
      await tick();
    }
    assert.equal(saved.data.glosarioSabidas.length, 1);
    assert.ok(toasts.some((m) => m.includes("ya me lo sé")));
    root.change("quizGlosarioSolo", "", true);
    assert.ok(root.innerHTML.includes("Solo las que me quedan por aprender"));
  } finally {
    delete globalThis.localStorage;
  }
});

test("versión test.134, SW v204 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.134"'));
  assert.ok(app.includes("Esquema del tema"), "novedades de la versión");
  assert.match(sw, /mi-dia-2-0-v204/);
  assert.ok(index.includes("quiz.js?v=29"));
  assert.ok(index.includes("app.js?v=160"));
  assert.ok(index.includes("styles.css?v=66"));
  assert.ok(sw.includes('"./quiz.js?v=29"'));
  assert.ok(sw.includes('"./app.js?v=160"'));
  assert.ok(sw.includes('"./styles.css?v=66"'));
  assert.ok(release.includes("Build: 2.0.0-test.134"));
  assert.ok(release.includes("Esquema del tema"));
  assert.ok(release.includes("Comentario de texto guiado"));
  assert.ok(release.includes("Service Worker actualizado a v204"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos: solo el diálogo propio de la app");
  for (const id of ["quizEsquemaTema", "quizEsquemaVoice",
    "quizComentarioTexto", "quizComentarioDraft", "quizOrtoCat",
    "quizGlosarioTema", "quizGlosarioBuscar"]) {
    assert.ok(quizSrc.includes(id), id);
  }
  assert.ok(styles.includes(".esquema-card"));
  assert.ok(styles.includes("body.dark .esquema-card"));
  assert.ok(styles.includes(".glosario-tarjeta"));
  assert.ok(quizSrc.includes("audio-esquema"));
});
