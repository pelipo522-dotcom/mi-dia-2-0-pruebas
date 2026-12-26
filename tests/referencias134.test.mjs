/* Referencias bibliográficas y webgráficas exhaustivas desde el
   temario (test.135), pedidas por Josemi el 2026-12-24.
   Solo datos ficticios; ninguna referencia se inventa en la prueba:
   se comprueban contadores, deduplicación, búsqueda y declaraciones. */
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
  const bodies = {
    "#quizGlosarioBody": { innerHTML: "" },
    "#quizRefBuscarBody": { innerHTML: "" }
  };
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector(sel) { return bodies[sel] || null; },
    _handlers: handlers,
    _bodies: bodies,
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

test("extracción presente en los 48 temas, con contadores honestos", () => {
  const totales = Quiz.referenciasTotales();
  assert.deepEqual(totales,
    { temas: 48, biblio: 781, web: 7, total: 788 });
  let sumaBiblio = 0, sumaWeb = 0;
  for (const tema of Quiz._test.TEMAS_COMPLETOS) {
    const r = Quiz.referenciasTema(tema.numero);
    assert.ok(r, "tema " + tema.numero);
    assert.ok(r.biblio.length >= 8,
      "tema " + tema.numero + " con bibliografía: " + r.biblio.length);
    assert.equal(r.total, r.biblio.length + r.web.length);
    sumaBiblio += r.biblio.length;
    sumaWeb += r.web.length;
    for (const entrada of r.biblio.concat(r.web)) {
      assert.ok(entrada.length >= 15, "entrada completa: " + entrada);
      assert.ok(!/OPOSICIONES EDUCACIÓN SECUNDARIA/.test(entrada),
        "sin cabeceras del temario en las referencias");
    }
  }
  assert.equal(sumaBiblio, 781);
  assert.equal(sumaWeb, 7);
  assert.equal(Quiz.referenciasTema(3), null,
    "tema no recibido: sin referencias inventadas");
  /* Apartado de bibliografía del tema 10, tal como consta. */
  const t10 = Quiz.referenciasTema(10);
  for (const autor of ["Coseriu", "Fishman", "Fourquet", "García Marcos",
    "López Morales", "Villena"]) {
    assert.ok(t10.biblio.some((e) => e.includes(autor)),
      "bibliografía del tema 10: " + autor);
  }
  /* Citas completas del cuerpo que no estaban en los resúmenes. */
  assert.ok(Quiz.referenciasTema(34).biblio.some(
    (e) => e.includes("Miralles") && e.includes("pp. 16-18")));
  assert.ok(Quiz.referenciasTema(34).biblio.some(
    (e) => e.includes("Selden") && e.includes("Teorías marxistas")));
  assert.ok(Quiz.referenciasTema(51).biblio.some(
    (e) => e.includes("Cancionero antequerano")));
  /* Incompletas declaradas, sin inventar edición. */
  assert.ok(Quiz.referenciasTema(30).biblio.some(
    (e) => e.includes("no recoge título ni edición")));
});

test("webgrafía separada: solo temas 1, 40 y 52, enlaces tal cual", () => {
  const conWeb = Quiz._test.TEMAS_COMPLETOS
    .map((t) => t.numero)
    .filter((n) => Quiz.referenciasTema(n).web.length > 0);
  assert.deepEqual(conWeb, [1, 40, 52]);
  const t1 = Quiz.referenciasTema(1).web.join(" ");
  for (const url of ["http://www.google.com", "http://www.altavista.com",
    "http://www.excite.com", "http://www.lycos.com",
    "news://es.humanidades.literatura"]) {
    assert.ok(t1.includes(url), "URL tal como consta: " + url);
  }
  assert.match(t1, /antiguo/);
  assert.match(t1, /sin https/);
  assert.ok(Quiz.referenciasTema(40).web[0]
    .includes("Biblioteca Virtual Miguel de Cervantes"));
  assert.ok(Quiz.referenciasTema(40).web[0].includes("no consta la URL"));
  assert.equal(Quiz.referenciasTema(2).web.length, 0,
    "sin webgrafía se declara, no se rellena");
});

test("bibliografía general por bloques, deduplicada con sus temas", () => {
  const esperado = {
    lengua: [16, 261, 224],
    texto: [9, 168, 152],
    "medieval-oro": [8, 120, 118],
    moderna: [15, 232, 218]
  };
  for (const [id, [temas, sinDedup, dedup]] of Object.entries(esperado)) {
    const bloque = Quiz.referenciasBloque(id);
    assert.ok(bloque, id);
    assert.equal(bloque.temas.length, temas, id + " temas completos");
    assert.equal(bloque.totalSinDedup, sinDedup, id + " citas");
    assert.equal(bloque.entries.length, dedup, id + " sin repetir");
    for (const entry of bloque.entries) {
      assert.ok(entry.temas.length >= 1);
      for (const n of entry.temas) {
        assert.ok(bloque.temas.includes(n),
          "tema indicado dentro del bloque");
      }
    }
  }
  const lengua = Quiz.referenciasBloque("lengua");
  const alonso = lengua.entries.find(
    (e) => e.texto.includes("Alonso Cortés") &&
      e.texto.includes("Lingüística"));
  assert.deepEqual(alonso.temas, [1, 4],
    "la misma obra en dos temas aparece una vez con ambos");
  const jakobson = lengua.entries.find(
    (e) => e.texto.includes("Jakobson") &&
      e.texto.includes("Fundamentos del lenguaje"));
  assert.deepEqual(jakobson.temas, [2, 4, 11]);
  /* Capítulos distintos no se fusionan. */
  const texto = Quiz.referenciasBloque("texto");
  const selden = texto.entries.filter((e) => e.texto.startsWith("Selden"));
  assert.ok(selden.length >= 5,
    "capítulos de Selden separados: " + selden.length);
  assert.equal(Quiz.referenciasBloque("no-existe"), null);
});

test("búsqueda por autor u obra, sin acentos", () => {
  assert.ok(Quiz.referenciasBuscar("alarcos").length >= 10);
  assert.ok(Quiz.referenciasBuscar("Saussure").length >= 3);
  assert.ok(Quiz.referenciasBuscar("linguistica cartesiana").length >= 2,
    "sin acentos también encuentra");
  const google = Quiz.referenciasBuscar("google");
  assert.equal(google.length, 1);
  assert.equal(google[0].tipo, "webgrafía");
  assert.equal(google[0].tema, 1);
  assert.deepEqual(Quiz.referenciasBuscar(""), []);
  assert.deepEqual(Quiz.referenciasBuscar("zzz-no-existe"), []);
  for (const r of Quiz.referenciasBuscar("gredos")) {
    assert.ok(Quiz._test.TEMAS_COMPLETOS.some((t) => t.numero === r.tema));
  }
});

test("escuchable por tema con el motor de audio existente", () => {
  for (const tema of Quiz._test.TEMAS_COMPLETOS) {
    const chunks = Quiz._test.audioChunksFor("referencias", tema.numero);
    assert.ok(chunks.length > 5, "tema " + tema.numero + " escuchable");
    assert.match(chunks[0],
      new RegExp("^Tema " + tema.numero + "\\. Referencias"));
  }
  const t2 = Quiz._test.audioChunksFor("referencias", 2).join(" ");
  assert.match(t2, /no consta ninguna referencia web/);
});

test("actualización desde test.133: datos ficticios intactos", async () => {
  const data = Quiz.normalizeStudyData({
    v: 2,
    temas: { 1: { seen: 10, correct: 7, seconds: 600, last: "2026-12-23" } },
    simulacros: [{ date: "2026-12-23", total: 50, correct: 40, temas: [1] }],
    glosarioSabidas: ["gl1d-0"],
    ortografia: { vistas: 10, aciertos: 8, falladas: ["or-1"] },
    comentario: { "manrique-copla-iii": { 0: "bien" } }
  });
  const storage = fakeStorage({
    "mi-dia-quiz-best-oposiciones":
      JSON.stringify({ points: 120, correct: 9, date: "2026-12-23" })
  });
  await Quiz.saveStudyAsync(storage, data, fakeSecurity);
  const raw = storage._data["mi-dia-quiz-estudio-oposiciones"];
  assert.ok(raw && !JSON.stringify(raw).includes("gl1d-0"),
    "el guardado sigue cifrado");
  const reloaded = await Quiz.loadStudyAsync(storage, fakeSecurity);
  assert.deepEqual(reloaded.data, data);
  assert.deepEqual(Quiz.loadBestScore(storage, "oposiciones"),
    { points: 120, correct: 9, date: "2026-12-23" });
});

test("UI: tarjeta por tema, por bloque, buscador y declaración", async () => {
  const storage = fakeStorage({});
  globalThis.localStorage = storage;
  const root = fakeRoot();
  try {
    Quiz.mount(root, {
      esc, toast: () => {}, confirm: async () => true,
      security: fakeSecurity
    });
    await tick(); await tick();
    root.click({ "data-quiz-mode": "oposiciones" });
    await tick();
    for (const texto of [
      "📚 Referencias bibliográficas y webgráficas",
      "781 bibliográficas y 7 webgráficas",
      "Solo el tema 10 trae apartado de bibliografía",
      "Bibliografía · Tema 1 (21)",
      "Webgrafía · Tema 1 (5)",
      "http://www.google.com",
      "Bibliografía general · Lengua y gramática (temas 1-22) " +
        "(224 obras sin repetir, de 261 citas",
      "Escuchar referencias del tema",
      "quizRefBuscar", "quizRefTema", "quizRefBloque"
    ]) {
      assert.ok(root.innerHTML.includes(texto), "falta: " + texto);
    }
    assert.ok(root.innerHTML.indexOf("🃏 Glosario") <
      root.innerHTML.indexOf("📚 Referencias"),
      "las referencias van tras el glosario");
    /* Tema sin webgrafía: se declara en pantalla. */
    root.change("quizRefTema", "2");
    assert.ok(root.innerHTML.includes("Bibliografía · Tema 2 (20)"));
    assert.ok(root.innerHTML.includes(
      "En tu temario de este tema no consta webgrafía"));
    /* Bloque moderno. */
    root.change("quizRefBloque", "moderna");
    assert.ok(root.innerHTML.includes(
      "Del siglo XVIII a hoy (temas 55-72) (218 obras sin repetir"));
    /* Buscador sin repintar toda la pantalla. */
    root.input("quizRefBuscar", "saussure");
    assert.ok(root._bodies["#quizRefBuscarBody"].innerHTML
      .includes("Resultados para «saussure»"));
    assert.ok(root._bodies["#quizRefBuscarBody"].innerHTML
      .includes("Curso de"));
    root.input("quizRefBuscar", "zzz-no-existe");
    assert.ok(root._bodies["#quizRefBuscarBody"].innerHTML
      .includes("Sin resultados"));
  } finally {
    delete globalThis.localStorage;
  }
});

test("versión test.156, SW v226 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.156"'));
  assert.ok(app.includes("Referencias bibliográficas y webgráficas"),
    "novedades de la versión");
  assert.match(sw, /mi-dia-2-0-v226/);
  assert.ok(index.includes("quiz.js?v=43"));
  assert.ok(index.includes("app.js?v=182"));
  assert.ok(index.includes("styles.css?v=70"));
  assert.ok(sw.includes('"./quiz.js?v=43"'));
  assert.ok(sw.includes('"./app.js?v=182"'));
  assert.ok(sw.includes('"./styles.css?v=70"'));
  assert.ok(release.includes("Build: 2.0.0-test.156"));
  assert.ok(release.includes("781 referencias bibliográficas"));
  assert.ok(release.includes("Service Worker actualizado a v226"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos: solo el diálogo propio de la app");
  for (const id of ["quizRefBuscar", "quizRefTema", "quizRefBloque",
    "quizRefVoice", "audio-referencias"]) {
    assert.ok(quizSrc.includes(id), id);
  }
  assert.ok(styles.includes(".ref-lista"));
  assert.ok(styles.includes(".ref-item"));
  /* Controles >=44px e inputs 16px en la tarjeta. */
  assert.ok(quizSrc.includes(
    'id=\\"quizRefBuscar\\" type=\\"search\\"'));
  assert.ok((quizSrc.match(/quizRef/g) || []).length >= 10);
});
