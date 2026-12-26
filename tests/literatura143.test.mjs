/* Tanda de literatura para oposiciones (test.143), aprobada por
   Josemi el 2026-12-24: 5 literatura comparada entre temas y
   6 banco de textos comentados de autores del temario (dominio
   público o descripción sin reproducir). Solo datos ficticios y
   voz simulada en las pruebas. */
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
    },
    input(id, value) { handlers.input({ target: { id, value } }); }
  };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const spoken = [];
class FakeUtterance {
  constructor(text) { this.text = text; }
}
function installFakeVoice() {
  spoken.length = 0;
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  globalThis.window.speechSynthesis = {
    getVoices: () => [{ name: "Mónica", lang: "es-ES",
      voiceURI: "monica-ficticia" }],
    speak(utter) {
      spoken.push(utter.text);
      if (utter.onend) utter.onend();
    },
    cancel() {}, pause() {}, resume() {},
    addEventListener() {}
  };
}
function uninstallFakeVoice() {
  delete globalThis.window.speechSynthesis;
  delete globalThis.SpeechSynthesisUtterance;
}

test("comparada: 26 comparaciones, 52 preguntas y 26 desarrollos",
  () => {
    const C = Quiz._test.COMPARACIONES;
    assert.equal(C.length, 26);
    assert.equal(C.reduce((n, c) => n + c.preguntas.length, 0), 52);
    const completos = new Set(
      Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero));
    assert.equal(completos.size, 48);
    const ids = new Set();
    const temasCubiertos = new Set();
    for (const cmp of C) {
      assert.match(cmp.id, /^cmp-\d{2}$/);
      assert.ok(!ids.has(cmp.id), "id repetido " + cmp.id);
      ids.add(cmp.id);
      assert.ok(cmp.titulo.length > 10);
      assert.ok(cmp.eje.length > 30);
      assert.ok(cmp.temas.length >= 1);
      for (const n of cmp.temas) {
        assert.ok(completos.has(n),
          "tema citado no completo: " + n + " en " + cmp.id);
        temasCubiertos.add(n);
      }
      assert.equal(cmp.semejanzas.length, 3, cmp.id);
      assert.equal(cmp.diferencias.length, 3, cmp.id);
      for (const texto of [...cmp.semejanzas, ...cmp.diferencias]) {
        assert.ok(texto.length > 30, cmp.id);
      }
      assert.equal(cmp.preguntas.length, 2, cmp.id);
      for (const p of cmp.preguntas) {
        assert.match(p.id, /^cmp-\d{2}-q[12]$/);
        assert.ok(p.q.length > 15);
        assert.equal(p.options.length, 4);
        assert.equal(new Set(p.options).size, 4,
          "opciones distintas en " + p.id);
        assert.ok(Number.isInteger(p.answer) &&
          p.answer >= 0 && p.answer < 4);
        assert.ok(p.explicacion.length > 30,
          "cada pregunta explica la relación: " + p.id);
      }
      assert.ok(cmp.relacion.q.length > 20);
      assert.equal(cmp.relacion.puntos.length, 4, cmp.id);
      for (const punto of cmp.relacion.puntos) {
        assert.ok(punto.length > 15);
      }
      assert.equal(Quiz.comparacionLit(cmp.id), cmp);
    }
    assert.equal(Quiz.comparacionLit("cmp-99"), null);
    for (const n of [33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50,
        51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64,
        66, 67, 68, 69, 72]) {
      assert.ok(temasCubiertos.has(n),
        "tema de literatura sin comparación: " + n);
    }
    const titulos = C.map((c) => c.titulo).join(" ");
    for (const nombre of ["Góngora", "Quevedo", "Lope", "Calderón",
        "Galdós", "Modernismo", "Vanguardias", "Borges",
        "Neruda", "Rosalía"]) {
      assert.ok(titulos.includes(nombre) ||
        C.map((c) => c.eje + c.semejanzas.join(" ") +
          c.diferencias.join(" ")).join(" ").includes(nombre),
        "cubre " + nombre);
    }
  });

test("banco: 24 textos comentados con derechos declarados", () => {
  const T = Quiz._test.TEXTOS_BANCO;
  assert.equal(T.length, 24);
  const completos = new Set(
    Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero));
  const ids = new Set();
  let dominioPublico = 0;
  let sinReproducir = 0;
  for (const texto of T) {
    assert.match(texto.id, /^txt-[a-z-]+$/);
    assert.ok(!ids.has(texto.id), "id repetido " + texto.id);
    ids.add(texto.id);
    assert.ok(texto.titulo.length > 5);
    assert.ok(texto.autor.length > 3);
    assert.ok(texto.localizacion.length > 20);
    assert.ok(texto.derechos.length > 10,
      "derechos declarados en " + texto.id);
    for (const n of texto.temas) {
      assert.ok(completos.has(n),
        "tema citado no completo: " + n + " en " + texto.id);
    }
    assert.ok(texto.texto.length >= 1);
    const reproducido = texto.texto.join(" ");
    if (texto.derechos.includes("no dominio público")) {
      sinReproducir++;
      assert.ok(texto.derechos.includes("no se reproduce"),
        "declara que no se reproduce: " + texto.id);
      assert.ok(reproducido.startsWith("Descripción:"),
        "solo descripción, sin cita: " + texto.id);
    } else {
      dominioPublico++;
      assert.ok(texto.derechos.includes("Dominio público"),
        texto.id);
      assert.ok(reproducido.length <= 1400,
        "fragmento breve, no obra extensa: " + texto.id);
    }
    for (const apartado of ["localizacion", "tema", "estructura",
        "recursos", "relacion"]) {
      assert.ok(texto.comentario[apartado].length > 40,
        "comentario " + apartado + " en " + texto.id);
    }
    assert.equal(texto.puntos.length, 4, texto.id);
    assert.equal(Quiz.textoBanco(texto.id), texto);
  }
  assert.equal(dominioPublico, 22);
  assert.equal(sinReproducir, 2);
  assert.equal(Quiz.textoBanco("txt-inventado"), null);
  const autores = T.map((t) => t.autor);
  for (const autor of ["Fray Luis de León", "San Juan de la Cruz",
      "Luis de Góngora", "Francisco de Quevedo", "Lope de Vega",
      "Calderón de la Barca", "Gustavo Adolfo Bécquer",
      "Rosalía de Castro", "Benito Pérez Galdós", "Rubén Darío",
      "Antonio Machado", "Federico García Lorca", "César Vallejo",
      "William Shakespeare", "Camilo José Cela",
      "Gabriel García Márquez"]) {
    assert.ok(autores.includes(autor), "autor en el banco: " + autor);
  }
});

test("actualización desde test.142: datos intactos, literatura opcional",
  async () => {
    const guardado142 = {
      v: 2,
      temas: { "48": { seen: 12, correct: 9, seconds: 600,
        last: "2026-12-24" } },
      simulacros: [],
      glosarioSabidas: ["gl48d-0"],
      ortografia: { vistas: 5, aciertos: 4, falladas: ["orto-1"] },
      comentario: { "manrique-copla-iii": { "0": "bien" } },
      desarrollo: { "48-0": { puntos: [0, 1], total: 4, nota: 5,
        date: "2026-12-24", segundos: 90 } },
      voz: { oral: { "48-0": { puntos: [0, 1], total: 4, nota: 5,
              date: "2026-12-24" } },
        dictado: { vistas: 3, aciertos: 2, falladas: ["dic-p-orto-1"] },
        coche: { sesiones: 1, preguntas: 10 } },
      lengua: { sintaxis: { completadas: 2, pasos: 9, aciertos: 8,
                  falladas: ["sin-01"] },
        morfologia: { vistas: 4, aciertos: 3, falladas: ["mor-a01"] } },
      diario: { "2026-12-24": { preguntas: 12, aciertos: 9,
        segundos: 600, actividad: 4, temas: [48] } }
    };
    const normalizado = Quiz.normalizeStudyData(guardado142);
    assert.ok(!("literatura" in normalizado),
      "sin actividad de literatura no se añade el campo");
    assert.deepEqual(normalizado.temas, guardado142.temas);
    assert.deepEqual(normalizado.lengua, guardado142.lengua);
    assert.deepEqual(normalizado.voz.coche, guardado142.voz.coche);
    assert.deepEqual(normalizado.comentario, guardado142.comentario);

    let data = Quiz.recordComparacion(guardado142, "cmp-03-q1",
      false, "2026-12-24T16:00:00.000Z");
    assert.deepEqual(data.literatura.comparaciones,
      { vistas: 1, aciertos: 0, falladas: ["cmp-03-q1"] });
    data = Quiz.recordComparacion(data, "cmp-03-q1", true,
      "2026-12-24T16:05:00.000Z");
    assert.deepEqual(data.literatura.comparaciones,
      { vistas: 2, aciertos: 1, falladas: [] },
      "acertarla la saca de pendientes");
    data = Quiz.recordRelacion(data, "cmp-03", [0, 2, 2, 99],
      "2026-12-24T16:06:00.000Z");
    assert.deepEqual(data.literatura.relacion["cmp-03"].puntos, [0, 2]);
    assert.equal(data.literatura.relacion["cmp-03"].nota, 5);
    data = Quiz.recordTextoBanco(data, "txt-gongora", [0, 1, 2, 3],
      "2026-12-24T16:07:00.000Z");
    assert.equal(data.literatura.textos["txt-gongora"].nota, 10);
    assert.deepEqual(data.temas, guardado142.temas,
      "lo anterior sigue intacto tras registrar literatura");
    assert.deepEqual(data.lengua, guardado142.lengua,
      "el registro de lengua de test.142 no se toca");
    assert.deepEqual(data.voz.dictado, guardado142.voz.dictado,
      "el registro de voz de test.141 no se toca");
    assert.equal(Quiz.recordComparacion(data, "cmp-99-q1", true,
      "2026-12-24T16:08:00.000Z").literatura.comparaciones.vistas, 2,
      "una pregunta desconocida no se registra");
    assert.equal(Quiz.recordTextoBanco(data, "basura", [0],
      "2026-12-24T16:08:00.000Z").literatura.textos.basura,
      undefined);

    const sucio = Quiz.normalizeStudyData({ v: 2, temas: {},
      literatura: {
        comparaciones: { vistas: 3, aciertos: 99,
          falladas: ["cmp-01-q1", "basura", "cmp-01-q1"] },
        relacion: { "cmp-01": { puntos: [0, 9], total: 99,
            nota: 99, date: "2026-12-24" },
          "cmp-99": { puntos: [0] } },
        textos: { "txt-lorca": { puntos: [1, 1, 7] },
          "txt-inventado": { puntos: [0] } }
      } });
    assert.equal(sucio.literatura.comparaciones.aciertos, 3);
    assert.deepEqual(sucio.literatura.comparaciones.falladas,
      ["cmp-01-q1"]);
    assert.deepEqual(sucio.literatura.relacion["cmp-01"].puntos, [0]);
    assert.equal(sucio.literatura.relacion["cmp-01"].total, 4);
    assert.equal(sucio.literatura.relacion["cmp-99"], undefined);
    assert.deepEqual(sucio.literatura.textos["txt-lorca"].puntos, [1]);
    assert.equal(sucio.literatura.textos["txt-inventado"], undefined);

    const storage = fakeStorage();
    assert.equal(await Quiz.saveStudyAsync(storage, data, fakeSecurity),
      true);
    const leido = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.deepEqual(leido.data.literatura, data.literatura);
    assert.deepEqual(leido.data.lengua, guardado142.lengua);
  });

test("interfaz: comparada corregida, escuchable y autoevaluada",
  async () => {
    installFakeVoice();
    globalThis.localStorage = fakeStorage();
    try {
      const root = fakeRoot();
      Quiz.mount(root, {});
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      assert.ok(root.innerHTML.includes(
        "🔀 Literatura comparada entre temas"));
      assert.ok(root.innerHTML.includes("📖 Banco de textos comentados"));
      assert.ok(root.innerHTML.includes("26 comparaciones guiadas"));
      assert.ok(root.innerHTML.includes("<b>Semejanzas</b>"));
      assert.ok(root.innerHTML.includes("<b>Diferencias</b>"));
      root.change("quizComparacion", "cmp-03");
      assert.ok(root.innerHTML.includes(
        "Góngora y Quevedo: culteranismo y conceptismo"));
      assert.ok(root.innerHTML.includes("Tema 51"));
      root.click({ "data-quiz-action": "cmp-escuchar-correcciones" });
      assert.ok(root.innerHTML.includes(
        "Responde primero las dos preguntas de relación"),
        "sin fallos silenciosos: declara por qué no lee correcciones");
      root.click({ "data-quiz-action": "cmp-escuchar" });
      assert.ok(spoken.join(" ").includes("Semejanzas."),
        "la comparación se lee con la voz elegida");
      assert.ok(spoken.join(" ").includes("Diferencias."));
      const cmp = Quiz.comparacionLit("cmp-03");
      root.click({ "data-quiz-cmp-option":
        "0:" + cmp.preguntas[0].answer });
      assert.ok(root.innerHTML.includes("¡Correcto!"),
        "corrección inmediata de la pregunta de relación");
      root.click({ "data-quiz-cmp-option": "1:0" });
      assert.ok(root.innerHTML.includes("¡Correcto!") ||
        root.innerHTML.includes("La respuesta correcta era"));
      assert.ok(root.innerHTML.includes(
        "Respuesta corregida y registrada cifrada"));
      spoken.length = 0;
      root.click({ "data-quiz-action": "cmp-escuchar-correcciones" });
      assert.ok(spoken.join(" ").includes("Respuesta correcta:"),
        "preguntas y correcciones escuchables tras responder");
      root.input("quizCmpBorrador", "borrador ficticio de prueba");
      root.click({ "data-quiz-action": "cmp-revelar" });
      assert.ok(root.innerHTML.includes(
        "Puntos clave: marca los que has incluido"));
      root.change("quizCmpPunto0", "", true);
      root.change("quizCmpPunto1", "", true);
      root.click({ "data-quiz-action": "cmp-guardar" });
      assert.ok(root.innerHTML.includes(
        "Autoevaluación guardada cifrada: 2 de 4 puntos clave"));
    } finally {
      uninstallFakeVoice();
      delete globalThis.localStorage;
    }
  });

test("interfaz: banco de textos con comentario y derechos",
  async () => {
    installFakeVoice();
    globalThis.localStorage = fakeStorage();
    try {
      const root = fakeRoot();
      Quiz.mount(root, {});
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      root.change("quizTextoBanco", "txt-garcia-marquez");
      assert.ok(root.innerHTML.includes("Gabriel García Márquez"));
      assert.ok(root.innerHTML.includes(
        "Autor no dominio público: no se reproduce el texto"),
        "derechos declarados en pantalla");
      assert.ok(root.innerHTML.includes("Descripción: la novela cuenta"));
      root.click({ "data-quiz-action": "txt-escuchar" });
      assert.ok(spoken.join(" ").includes("Cien años de soledad"),
        "el texto se lee con la voz elegida");
      root.click({ "data-quiz-action": "txt-revelar" });
      for (const apartado of ["Localización.", "Tema.", "Estructura.",
          "Recursos.", "Relación con el tema de oposiciones."]) {
        assert.ok(root.innerHTML.includes("<b>" + apartado + "</b>"),
          "apartado en negrita: " + apartado);
      }
      spoken.length = 0;
      root.click({ "data-quiz-action": "txt-escuchar-comentario" });
      assert.ok(spoken.join(" ").includes("Comentario modelo."),
        "texto y comentario escuchables");
      assert.ok(spoken.join(" ").includes(
        "Puntos clave de autoevaluación."));
      root.change("quizTxtPunto0", "", true);
      root.click({ "data-quiz-action": "txt-guardar" });
      assert.ok(root.innerHTML.includes(
        "Autoevaluación guardada cifrada: 1 de 4 puntos clave"));
      root.change("quizTextoBanco", "txt-gongora");
      assert.ok(root.innerHTML.includes("Dominio público"));
      assert.ok(root.innerHTML.includes(
        "en tierra, en humo, en polvo, en sombra, en nada"));
    } finally {
      uninstallFakeVoice();
      delete globalThis.localStorage;
    }
  });

test("privacidad y límites declarados en el código", () => {
  assert.ok(quizSrc.includes("ningún\n   texto con derechos se reproduce") ||
    quizSrc.includes("ningún texto con derechos se reproduce") ||
    quizSrc.includes("no se reproduce el texto, solo se describe"));
  assert.ok(quizSrc.includes("registro de literatura"));
  assert.ok(quizSrc.includes("nunca tus borradores"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos en quiz");
});

test("versión test.152, SW v222 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.152"'));
  assert.ok(app.includes("Literatura comparada entre temas"));
  assert.ok(app.includes("Banco de textos comentados"));
  assert.match(sw, /mi-dia-2-0-v222/);
  assert.ok(index.includes("quiz.js?v=43"));
  assert.ok(index.includes("app.js?v=178"));
  assert.ok(index.includes("styles.css?v=69"));
  assert.ok(sw.includes('"./quiz.js?v=43"'));
  assert.ok(sw.includes('"./app.js?v=178"'));
  assert.ok(sw.includes('"./styles.css?v=69"'));
  assert.ok(release.includes("Build: 2.0.0-test.152"));
  assert.ok(release.includes("Literatura comparada entre temas"));
  assert.ok(release.includes("Banco de textos comentados"));
  assert.ok(release.includes("Service Worker actualizado a v222"));
  assert.ok(release.includes("actualización desde test.142"));
});
