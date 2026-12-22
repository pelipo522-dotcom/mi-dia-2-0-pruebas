/* Temas completos de oposiciones (registro TEMAS_COMPLETOS): temas
   1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69 y 72 con 80 test + 20 desarrollo, selector, práctica,
   examen, repaso por tema, audio por tema y resumen legible con
   apartados en negrita y citas en color. Solo datos ficticios de
   repaso; el contenido es el generado para la app. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const quiz = fs.readFileSync(new URL("../quiz.js", import.meta.url), "utf8");
globalThis.window = globalThis;
eval(quiz);
const Quiz = globalThis.MiDiaQuiz;
const TEMAS = Quiz._test.TEMAS_COMPLETOS;

function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    isConnected: true,
    click(attrs) {
      const el = { getAttribute: (k) => (k in attrs ? attrs[k] : null) };
      handlers.click({ target: { closest: () => el } });
    },
    change(id, value) { handlers.change({ target: { id, value } }); }
  };
}
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

test("registro de temas completos: 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69 y 72 con 80 test + 20 desarrollo", () => {
  assert.deepEqual(TEMAS.map((t) => t.numero), [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 72]);
  const titulos = {
    2: "Tendencias actuales en la lingüística",
    4: "Lenguaje verbal y lenguajes no verbales en la comunicación humana. Relaciones",
    5: "Los medios de comunicación hoy: información, opinión, persuasión. La publicidad",
    6: "El proceso de comunicación. La situación comunicativa",
    7: "Las lenguas de España. Formación y evolución. Sus variedades dialectales",
    8: "Bilingüismo y diglosia. Lenguas en contacto. La normalización lingüística",
    9: "El español de América. El español en el mundo: situación y perspectivas de difusión",
    10: "La lengua como sistema. La norma lingüística. Las variedades sociales y funcionales de la lengua",
    11: "Fonética y fonología. El sistema fonológico del español y sus variantes más significativas",
    15: "El sintagma verbal",
    16: "Relaciones sintácticas: sujeto y predicado",
    17: "La oración: constituyentes, estructura y modalidades. La proposición",
    18: "Elementos lingüísticos para la expresión de la cantidad, la cualidad y el grado",
    19: "Elementos lingüísticos para la expresión del tiempo, el espacio y el modo",
    20: "Expresión de la aserción, la objeción, la opinión, el deseo y la exhortación",
    30: "El texto argumentativo. Estructuras y técnicas",
    32: "La comprensión y expresión de textos escritos. Bases lingüísticas, psicológicas y pedagógicas",
    33: "El discurso literario como producto lingüístico, estético y social. Los recursos expresivos de la literatura. Estilística y Retórica",
    34: "Análisis y crítica literaria. Métodos, instrumentos y técnicas",
    35: "Didáctica de la literatura. La educación literaria",
    36: "El género literario. Teoría de los géneros",
    37: "Los géneros narrativos",
    39: "El teatro: texto dramático y espectáculo",
    40: "El ensayo. El periodismo y su irrupción en la literatura",
    41: "Las fuentes y los orígenes de la literatura occidental. La Biblia. Los clásicos grecolatinos",
    48: "La lírica renacentista en Fray Luis de León, San Juan de la Cruz y Santa Teresa de Jesús",
    49: "La novela en los Siglos de Oro. La picaresca. El Lazarillo de Tormes",
    50: "El Quijote",
    51: "La lírica en el Barroco. Góngora, Quevedo y Lope de Vega",
    52: "La creación del teatro nacional. Lope de Vega",
    53: "Evolución del teatro barroco: Calderón de la Barca y Tirso de Molina",
    54: "Los teatros nacionales de Inglaterra y Francia en el Barroco. Relaciones y diferencias con el teatro español",
    55: "La literatura en el siglo XVIII",
    56: "Formas originarias del ensayo literario. Evolución en los siglos XVIII y XIX. El ensayo en el siglo XX",
    57: "El movimiento romántico y sus repercusiones en España",
    58: "Realismo y Naturalismo en la novela del siglo XIX",
    59: "El realismo en la novela de Benito Pérez Galdós",
    60: "Modernismo y 98 como fenómeno histórico, social y estético",
    61: "La renovación de la lírica española: final de siglo XIX y principios del XX",
    62: "Las vanguardias literarias europeas y españolas. Relaciones",
    63: "La lírica en el grupo poético del 27",
    64: "La novela española en la primera mitad del siglo XX",
    66: "Nuevos modelos narrativos en España a partir de 1940",
    67: "La narrativa hispanoamericana en el siglo XX",
    68: "La poesía española a partir de 1940",
    69: "La poesía hispanoamericana en el siglo XX",
    72: "La literatura catalana, gallega y vasca. Obras más importantes y situación actual"
  };
  for (const tema of TEMAS) {
    if (titulos[tema.numero]) assert.equal(tema.titulo, titulos[tema.numero]);
    assert.equal(tema.test.length, 80, "tema " + tema.numero);
    assert.equal(tema.dev.length, 20, "tema " + tema.numero);
    const ids = new Set();
    tema.test.forEach((q, i) => {
      assert.equal(q.id, "op" + tema.numero + "p-" + String(i + 1).padStart(2, "0"));
      assert.ok(!ids.has(q.id)); ids.add(q.id);
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4);
      assert.ok(q.answer >= 0 && q.answer < 4);
      assert.ok(q.explanation.trim().length >= 30, q.id);
      assert.ok(q.apartado, q.id);
    });
    tema.dev.forEach((d, i) => {
      assert.equal(d.id, "op" + tema.numero + "d-" + String(i + 1).padStart(2, "0"));
      assert.ok(d.model.length > 50, d.id);
      assert.ok(d.points.length >= 3, d.id);
    });
    assert.ok(tema.resumenAudio.length >= 10, "resumen tema " + tema.numero);
    assert.ok(tema.resumenAudio.some((p) => /^([A-H]\.\s+|\d+\.\s+)?Introducción/.test(p)), "introducción tema " + tema.numero);
    assert.ok(tema.resumenAudio.some((p) => /^(\d+\.\s+)?Conclusi/.test(p)), "conclusión tema " + tema.numero);
    assert.ok(tema.resumenAudio.some((p) => p.startsWith("Referencias bibliográficas")), "referencias tema " + tema.numero);
  }
});

test("banco: 4128 = 288 genéricas + 80 por tema completo, con tema y título correctos", () => {
  const OPOS = Quiz._test.OPOS_QUESTIONS;
  assert.equal(OPOS.length, 4128);
  for (const tema of TEMAS) {
    const delTema = OPOS.filter((q) => q.id.startsWith("op" + tema.numero + "p-"));
    assert.equal(delTema.length, 80, "tema " + tema.numero);
    for (const q of delTema) {
      assert.equal(q.topic, tema.numero, q.id);
      assert.equal(q.topicTitle, Quiz._test.TOPICS[tema.numero - 1], q.id);
      assert.ok(q.explanation.startsWith("Tema " + tema.numero + " ("), q.id);
    }
  }
  /* Los ids genéricos y los del tema 1 se conservan intactos. */
  const ids = new Set(OPOS.map((q) => q.id));
  for (let tema = 1; tema <= 72; tema++) {
    for (const n of [1, 2, 3, 4]) assert.ok(ids.has("op" + tema + "-" + n));
  }
  assert.ok(ids.has("op1p-01") && ids.has("op1p-80"));
});

test("pickTemaCompleto: examen de 80 sin repetir y repaso solo de falladas de ese tema", () => {
  for (const numero of [2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64]) {
    const exam = Quiz.pickTemaCompleto(numero, 80, () => 0.42, [], false);
    assert.equal(exam.length, 80);
    assert.equal(new Set(exam.map((q) => q.id)).size, 80);
    assert.ok(exam.every((q) => q.id.startsWith("op" + numero + "p-")));
    const practica = Quiz.pickTemaCompleto(numero, 10, () => 0.42, [], false);
    assert.equal(practica.length, 10);
  }
  const review = Quiz.pickTemaCompleto(4, 80, () => 0.42, [
    { id: "op4p-07", fails: 2 }, { id: "op2p-07", fails: 1 },
    { id: "op1p-07", fails: 1 }, { id: "op4p-80", fails: 1 }
  ], true);
  assert.deepEqual(review.map((q) => q.id), ["op4p-07", "op4p-80"]);
  assert.deepEqual(Quiz.pickTemaCompleto(3, 10, () => 0.42, [], false), []);
  /* Compatibilidad con el tema 1. */
  assert.equal(Quiz.pickTema1(80, () => 0.42, [], false).length, 80);
});

test("audio por tema: resumen, preguntas y respuestas troceados; clave del tema 1 intacta", () => {
  assert.equal(Quiz._test.audioKeyFor(1), "mi-dia-quiz-audio-tema1");
  assert.equal(Quiz._test.audioKeyFor(2), "mi-dia-quiz-audio-tema2");
  assert.equal(Quiz._test.audioKeyFor(5), "mi-dia-quiz-audio-tema5");
  assert.equal(Quiz._test.audioKeyFor(6), "mi-dia-quiz-audio-tema6");
  assert.equal(Quiz._test.audioKeyFor(7), "mi-dia-quiz-audio-tema7");
  assert.equal(Quiz._test.audioKeyFor(8), "mi-dia-quiz-audio-tema8");
  assert.equal(Quiz._test.audioKeyFor(9), "mi-dia-quiz-audio-tema9");
  assert.equal(Quiz._test.audioKeyFor(10), "mi-dia-quiz-audio-tema10");
  assert.equal(Quiz._test.audioKeyFor(11), "mi-dia-quiz-audio-tema11");
  assert.equal(Quiz._test.audioKeyFor(15), "mi-dia-quiz-audio-tema15");
  assert.equal(Quiz._test.audioKeyFor(16), "mi-dia-quiz-audio-tema16");
  assert.equal(Quiz._test.audioKeyFor(17), "mi-dia-quiz-audio-tema17");
  assert.equal(Quiz._test.audioKeyFor(18), "mi-dia-quiz-audio-tema18");
  assert.equal(Quiz._test.audioKeyFor(19), "mi-dia-quiz-audio-tema19");
  assert.equal(Quiz._test.audioKeyFor(20), "mi-dia-quiz-audio-tema20");
  assert.equal(Quiz._test.audioKeyFor(30), "mi-dia-quiz-audio-tema30");
  assert.equal(Quiz._test.audioKeyFor(32), "mi-dia-quiz-audio-tema32");
  assert.equal(Quiz._test.audioKeyFor(33), "mi-dia-quiz-audio-tema33");
  assert.equal(Quiz._test.audioKeyFor(34), "mi-dia-quiz-audio-tema34");
  assert.equal(Quiz._test.audioKeyFor(35), "mi-dia-quiz-audio-tema35");
  assert.equal(Quiz._test.audioKeyFor(36), "mi-dia-quiz-audio-tema36");
  assert.equal(Quiz._test.audioKeyFor(37), "mi-dia-quiz-audio-tema37");
  assert.equal(Quiz._test.audioKeyFor(39), "mi-dia-quiz-audio-tema39");
  assert.equal(Quiz._test.audioKeyFor(40), "mi-dia-quiz-audio-tema40");
  assert.equal(Quiz._test.audioKeyFor(41), "mi-dia-quiz-audio-tema41");
  assert.equal(Quiz._test.audioKeyFor(48), "mi-dia-quiz-audio-tema48");
  assert.equal(Quiz._test.audioKeyFor(49), "mi-dia-quiz-audio-tema49");
  assert.equal(Quiz._test.audioKeyFor(50), "mi-dia-quiz-audio-tema50");
  assert.equal(Quiz._test.audioKeyFor(51), "mi-dia-quiz-audio-tema51");
  assert.equal(Quiz._test.audioKeyFor(52), "mi-dia-quiz-audio-tema52");
  assert.equal(Quiz._test.audioKeyFor(53), "mi-dia-quiz-audio-tema53");
  assert.equal(Quiz._test.audioKeyFor(54), "mi-dia-quiz-audio-tema54");
  assert.equal(Quiz._test.audioKeyFor(55), "mi-dia-quiz-audio-tema55");
  assert.equal(Quiz._test.audioKeyFor(56), "mi-dia-quiz-audio-tema56");
  assert.equal(Quiz._test.audioKeyFor(57), "mi-dia-quiz-audio-tema57");
  assert.equal(Quiz._test.audioKeyFor(58), "mi-dia-quiz-audio-tema58");
  assert.equal(Quiz._test.audioKeyFor(62), "mi-dia-quiz-audio-tema62");
  assert.equal(Quiz._test.audioKeyFor(63), "mi-dia-quiz-audio-tema63");
  assert.equal(Quiz._test.audioKeyFor(64), "mi-dia-quiz-audio-tema64");
  assert.equal(Quiz._test.audioKeyFor(66), "mi-dia-quiz-audio-tema66");
  assert.equal(Quiz._test.audioKeyFor(67), "mi-dia-quiz-audio-tema67");
  assert.equal(Quiz._test.audioKeyFor(68), "mi-dia-quiz-audio-tema68");
  for (const tema of TEMAS) {
    for (const kind of ["resumen", "preguntas", "respuestas"]) {
      const chunks = Quiz._test.audioChunksFor(kind, tema.numero);
      assert.ok(chunks.length > 20, tema.numero + " " + kind);
      assert.ok(chunks.every((c) => c.length <= 320), tema.numero + " " + kind);
      assert.ok(chunks[0].includes("Tema " + tema.numero), tema.numero + " " + kind);
    }
  }
  assert.deepEqual(Quiz._test.audioChunksFor("resumen", 3), []);
});

test("resumen legible: apartados en negrita y citas de autores y obras en color", () => {
  const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(css, /\.resumen-apartado\{[^}]*font-weight:800/);
  assert.match(css, /\.ref-cita\{color:#b34724/);
  assert.match(css, /body\.dark \.ref-cita\{color:#f2a56b\}/);
  assert.match(css, /body\.dark \.resumen-apartado/);
  for (const tema of TEMAS) {
    const html = Quiz._test.resumenHtml(tema);
    assert.ok((html.match(/resumen-apartado/g) || []).length >= (tema.numero === 30 ? 8 : tema.numero === 55 || tema.numero === 57 || tema.numero === 59 ? 9 : 10), "apartados tema " + tema.numero);
    assert.ok((html.match(/ref-cita/g) || []).length >= 25, "citas tema " + tema.numero);
    assert.match(html, /Introducción\./);
    assert.match(html, /Referencias bibliográficas\./);
  }
  /* Citas concretas conocidas de cada tema nuevo. */
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(2)), /ref-cita">Saussure</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(4)), /ref-cita">Coseriu</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(5)), /ref-cita">Van Dijk</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(6)), /ref-cita">L\. Bloomfield</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(7)), /ref-cita">Rafael Lapesa</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(8)), /ref-cita">Michelena</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(9)), /ref-cita">Henríquez Ureña</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(10)), /ref-cita">Saussure</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(11)), /ref-cita">Navarro Tomás</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(15)), /ref-cita">Marcos Marín</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(15)), /ref-cita">Lamíquiz</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(16)), /ref-cita">Emilio Alarcos</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(17)), /ref-cita">Fernández Soriano</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(18)), /ref-cita">E\. Alarcos</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(18)), /ref-cita">Gili Gaya</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(19)), /ref-cita">Klaus Heger</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(20)), /ref-cita">H\. Haverkate</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(20)), /ref-cita">I\. Bosque</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(30)), /ref-cita">Anscombre</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(30)), /ref-cita">V\. Lo Cascio</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(32)), /ref-cita">I\. Solé</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(32)), /ref-cita">Flower</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(33)), /ref-cita">Sol Saporta</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(33)), /ref-cita">Raman Selden</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(34)), /ref-cita">José María Pozuelo Yvancos|ref-cita">María Pozuelo Yvancos|ref-cita">Pozuelo Yvancos</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(34)), /resumen-apartado">El formalismo ruso\.</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(35)), /ref-cita">Gloria Garcia Rivera</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(35)), /ref-cita">Díez Borque</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(36)), /ref-cita">Rafael Lapesa|ref-cita">Lapesa</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(36)), /ref-cita">Aristóteles</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(41)), /ref-cita">Homero</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(41)), /ref-cita">Virgilio</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(48)), /ref-cita">Dámaso Alonso</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(48)), /ref-cita">Cristóbal Cuevas</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(49)), /ref-cita">Lázaro Carreter</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(49)), /ref-cita">Chandler</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(50)), /ref-cita">Leo Spitzer</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(50)), /ref-cita">Cervantes</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(51)), /ref-cita">Góngora</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(51)), /ref-cita">Dámaso Alonso</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(52)), /ref-cita">Lope de Vega</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(52)), /ref-cita">Torres Naharro</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(53)), /ref-cita">Tirso de Molina</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(53)), /ref-cita">Pedro Calderón</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(54)), /ref-cita">William Shakespeare</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(54)), /ref-cita">Molière</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(55)), /ref-cita">Feijoo</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(55)), /ref-cita">Moratín</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(56)), /ref-cita">Montaigne</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(56)), /ref-cita">Larra</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(57)), /ref-cita">Bécquer</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(57)), /ref-cita">Espronceda</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(58)), /ref-cita">Galdós</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(58)), /ref-cita">Pardo Bazán</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(62)), /ref-cita">Marinetti</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(62)), /ref-cita">Ramón Gómez de la Serna</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(63)), /ref-cita">Salinas</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(63)), /ref-cita">Lorca</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(64)), /ref-cita">Unamuno</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(64)), /ref-cita">Baroja</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(66)), /ref-cita">Rafael Conte</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(66)), /ref-cita">Gonzalo Sobejano</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(67)), /ref-cita">Carlos Fuentes</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(67)), /ref-cita">García Márquez</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(68)), /ref-cita">Gabriel Celaya</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(68)), /ref-cita">Gerardo Manrique de Lara</);
  /* Apartados numerados del tema 10 y compuestos del 9 y el 11 en negrita. */
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(10)), /resumen-apartado">4\.1\. Variedades geográficas\.</);
  assert.match(Quiz._test.resumenHtml(Quiz._test.temaCompleto(9)), /resumen-apartado">B\.1\. Fonética\. Variables atlánticas\.</);
  /* Tema 9: los datos demográficos se declaran de 1997/1999, no actuales. */
  const tema9 = Quiz._test.temaCompleto(9);
  assert.ok(tema9.resumenAudio.some((para) => para.includes("a finales de 1997 había 332.610.000")));
  assert.ok(tema9.test.some((q) => q.explanation.includes("Son datos de finales de 1997, no actuales")));
});

test("selector de tema completo: práctica, examen, repaso, audio y desarrollo del tema elegido", () => {
  const root = fakeRoot();
  Quiz.mount(root, {
    toast: () => {}, esc,
    reviewOposiciones: [{ id: "op2p-03", fails: 1 }, { id: "op1p-07", fails: 2 }]
  });
  root.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root.innerHTML, /id="quizTemaCompleto"/);
  assert.match(root.innerHTML, /Tema 2 · Tendencias actuales en la lingüística/);
  assert.match(root.innerHTML, /Tema 4 · Lenguaje verbal y lenguajes no verbales/);
  assert.match(root.innerHTML, /Tema 5 · Los medios de comunicación hoy/);
  assert.match(root.innerHTML, /Examen tema 1 · 80 preguntas/);
  assert.match(root.innerHTML, /Repasar falladas del tema 1 \(1\)/);
  assert.match(root.innerHTML, /🎧 Escuchar el tema 1/);
  assert.match(root.innerHTML, /📖 Leer el resumen del tema 1/);
  assert.match(root.innerHTML, /Desarrollo corto · Tema 1 \(20 preguntas\)/);

  root.change("quizTemaCompleto", "2");
  assert.match(root.innerHTML, /Tema 2 completo · 80 test \+ 20 desarrollo/);
  assert.match(root.innerHTML, /Practicar tema 2 · 10 preguntas/);
  assert.match(root.innerHTML, /Examen tema 2 · 80 preguntas/);
  assert.match(root.innerHTML, /Repasar falladas del tema 2 \(1\)/);
  assert.match(root.innerHTML, /🎧 Escuchar el tema 2/);
  assert.match(root.innerHTML, /📖 Leer el resumen del tema 2/);
  assert.match(root.innerHTML, /Desarrollo corto · Tema 2 \(20 preguntas\)/);
  assert.match(root.innerHTML, /data-go="audiolibro"/);

  /* Repaso del tema 2: solo su fallada, con corrección inmediata. */
  root.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root.innerHTML, /Pregunta 1 de 1 · Tema 2 ·/);
  root.click({ "data-quiz-option": "0" });
  assert.match(root.innerHTML, /quiz-explanation/);
  assert.match(root.innerHTML, /Tema 2 · Teorías lingüísticas actuales/);

  /* Tema no completo: el selector lo ignora sin romper la pantalla. */
  const root2 = fakeRoot();
  Quiz.mount(root2, { toast: () => {}, esc, reviewOposiciones: [] });
  root2.click({ "data-quiz-mode": "oposiciones" });
  root2.change("quizTemaCompleto", "3");
  assert.match(root2.innerHTML, /Examen tema 1 · 80 preguntas/);
  root2.change("quizTemaCompleto", "5");
  assert.match(root2.innerHTML, /Examen tema 5 · 80 preguntas/);
  assert.match(root2.innerHTML, /Repasar falladas del tema 5 \(0\)/);
  root2.click({ "data-quiz-action": "start-tema-80" });
  assert.match(root2.innerHTML, /Pregunta 1 de 80 · Tema 5 ·/);

  /* Temas 6, 7 y 8 en el selector, con sus tarjetas completas. */
  const root3 = fakeRoot();
  Quiz.mount(root3, { toast: () => {}, esc, reviewOposiciones: [{ id: "op7p-80", fails: 1 }] });
  root3.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root3.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root3.innerHTML, /Tema 6 · El proceso de comunicación\. La situación comunicativa/);
  assert.match(root3.innerHTML, /Tema 7 · Las lenguas de España\. Formación y evolución\. Sus variedades dialectales/);
  assert.match(root3.innerHTML, /Tema 8 · Bilingüismo y diglosia\. Lenguas en contacto\. La normalización lingüística/);
  for (const numero of [6, 7, 8]) {
    root3.change("quizTemaCompleto", String(numero));
    assert.match(root3.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root3.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root3.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root3.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root3.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root3.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root3.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 7: solo su fallada (la última, del aragonés). */
  root3.change("quizTemaCompleto", "7");
  assert.match(root3.innerHTML, /Repasar falladas del tema 7 \(1\)/);
  root3.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root3.innerHTML, /Pregunta 1 de 1 · Tema 7 ·/);

  /* Temas 9, 10 y 11 en el selector, con sus tarjetas completas. */
  const root4 = fakeRoot();
  Quiz.mount(root4, { toast: () => {}, esc, reviewOposiciones: [{ id: "op11p-80", fails: 1 }] });
  root4.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root4.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root4.innerHTML, /Tema 9 · El español de América\. El español en el mundo: situación y perspectivas de difusión/);
  assert.match(root4.innerHTML, /Tema 10 · La lengua como sistema\. La norma lingüística\. Las variedades sociales y funcionales de la lengua/);
  assert.match(root4.innerHTML, /Tema 11 · Fonética y fonología\. El sistema fonológico del español y sus variantes más significativas/);
  for (const numero of [9, 10, 11]) {
    root4.change("quizTemaCompleto", String(numero));
    assert.match(root4.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root4.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root4.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root4.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root4.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root4.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root4.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 11: solo su fallada. */
  root4.change("quizTemaCompleto", "11");
  assert.match(root4.innerHTML, /Repasar falladas del tema 11 \(1\)/);
  root4.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root4.innerHTML, /Pregunta 1 de 1 · Tema 11 ·/);

  /* Temas 15, 16 y 17 en el selector, con sus tarjetas completas. */
  const root5 = fakeRoot();
  Quiz.mount(root5, { toast: () => {}, esc, reviewOposiciones: [{ id: "op17p-80", fails: 1 }] });
  root5.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root5.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root5.innerHTML, /Tema 15 · El sintagma verbal/);
  assert.match(root5.innerHTML, /Tema 16 · Relaciones sintácticas: sujeto y predicado/);
  assert.match(root5.innerHTML, /Tema 17 · La oración: constituyentes, estructura y modalidades\. La proposición/);
  for (const numero of [15, 16, 17]) {
    root5.change("quizTemaCompleto", String(numero));
    assert.match(root5.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root5.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root5.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root5.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root5.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root5.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root5.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 17: solo su fallada. */
  root5.change("quizTemaCompleto", "17");
  assert.match(root5.innerHTML, /Repasar falladas del tema 17 \(1\)/);
  root5.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root5.innerHTML, /Pregunta 1 de 1 · Tema 17 ·/);

  /* Temas 18, 19 y 20 en el selector, con sus tarjetas completas. */
  const root6 = fakeRoot();
  Quiz.mount(root6, { toast: () => {}, esc, reviewOposiciones: [{ id: "op20p-80", fails: 1 }] });
  root6.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root6.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root6.innerHTML, /Tema 18 · Elementos lingüísticos para la expresión de la cantidad, la cualidad y el grado/);
  assert.match(root6.innerHTML, /Tema 19 · Elementos lingüísticos para la expresión del tiempo, el espacio y el modo/);
  assert.match(root6.innerHTML, /Tema 20 · Expresión de la aserción, la objeción, la opinión, el deseo y la exhortación/);
  for (const numero of [18, 19, 20]) {
    root6.change("quizTemaCompleto", String(numero));
    assert.match(root6.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root6.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root6.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root6.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root6.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root6.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root6.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 20: solo su fallada. */
  root6.change("quizTemaCompleto", "20");
  assert.match(root6.innerHTML, /Repasar falladas del tema 20 \(1\)/);
  root6.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root6.innerHTML, /Pregunta 1 de 1 · Tema 20 ·/);

  /* Temas 30, 32 y 33 en el selector, con sus tarjetas completas. */
  const root7 = fakeRoot();
  Quiz.mount(root7, { toast: () => {}, esc, reviewOposiciones: [{ id: "op33p-80", fails: 1 }] });
  root7.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root7.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root7.innerHTML, /Tema 30 · El texto argumentativo\. Estructuras y técnicas/);
  assert.match(root7.innerHTML, /Tema 32 · La comprensión y expresión de textos escritos/);
  assert.match(root7.innerHTML, /Tema 33 · El discurso literario como producto lingüístico/);
  for (const numero of [30, 32, 33]) {
    root7.change("quizTemaCompleto", String(numero));
    assert.match(root7.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root7.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root7.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root7.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root7.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root7.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root7.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 33: solo su fallada. */
  root7.change("quizTemaCompleto", "33");
  assert.match(root7.innerHTML, /Repasar falladas del tema 33 \(1\)/);
  root7.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root7.innerHTML, /Pregunta 1 de 1 · Tema 33 ·/);

  /* Temas 34, 35 y 36 en el selector, con sus tarjetas completas. */
  const root8 = fakeRoot();
  Quiz.mount(root8, { toast: () => {}, esc, reviewOposiciones: [{ id: "op36p-80", fails: 1 }] });
  root8.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root8.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root8.innerHTML, /Tema 34 · Análisis y crítica literaria\. Métodos, instrumentos y técnicas/);
  assert.match(root8.innerHTML, /Tema 35 · Didáctica de la literatura\. La educación literaria/);
  assert.match(root8.innerHTML, /Tema 36 · El género literario\. Teoría de los géneros/);
  for (const numero of [34, 35, 36]) {
    root8.change("quizTemaCompleto", String(numero));
    assert.match(root8.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root8.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root8.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root8.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root8.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root8.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root8.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 36: solo su fallada. */
  root8.change("quizTemaCompleto", "36");
  assert.match(root8.innerHTML, /Repasar falladas del tema 36 \(1\)/);
  root8.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root8.innerHTML, /Pregunta 1 de 1 · Tema 36 ·/);

  /* Temas 37, 39 y 40 en el selector, con sus tarjetas completas. */
  const root9 = fakeRoot();
  Quiz.mount(root9, { toast: () => {}, esc, reviewOposiciones: [{ id: "op40p-80", fails: 1 }] });
  root9.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root9.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root9.innerHTML, /Tema 37 · Los géneros narrativos/);
  assert.match(root9.innerHTML, /Tema 39 · El teatro: texto dramático y espectáculo/);
  assert.match(root9.innerHTML, /Tema 40 · El ensayo\. El periodismo y su irrupción en la literatura/);
  for (const numero of [37, 39, 40]) {
    root9.change("quizTemaCompleto", String(numero));
    assert.match(root9.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root9.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root9.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root9.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root9.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root9.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root9.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 40: solo su fallada. */
  root9.change("quizTemaCompleto", "40");
  assert.match(root9.innerHTML, /Repasar falladas del tema 40 \(1\)/);
  root9.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root9.innerHTML, /Pregunta 1 de 1 · Tema 40 ·/);

  /* Temas 41, 48, 49, 50, 51 y 52 en el selector, con sus tarjetas completas. */
  const root10 = fakeRoot();
  Quiz.mount(root10, { toast: () => {}, esc, reviewOposiciones: [{ id: "op49p-80", fails: 1 }] });
  root10.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root10.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root10.innerHTML, /Tema 41 · Las fuentes y los orígenes de la literatura occidental\. La Biblia\. Los clásicos grecolatinos/);
  assert.match(root10.innerHTML, /Tema 48 · La lírica renacentista en Fray Luis de León, San Juan de la Cruz y Santa Teresa de Jesús/);
  assert.match(root10.innerHTML, /Tema 49 · La novela en los Siglos de Oro\. La picaresca\. El Lazarillo de Tormes/);
  for (const numero of [41, 48, 49, 50, 51, 52]) {
    root10.change("quizTemaCompleto", String(numero));
    assert.match(root10.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root10.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root10.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root10.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root10.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root10.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root10.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 49: solo su fallada. */
  root10.change("quizTemaCompleto", "49");
  assert.match(root10.innerHTML, /Repasar falladas del tema 49 \(1\)/);
  root10.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root10.innerHTML, /Pregunta 1 de 1 · Tema 49 ·/);

  /* Temas 50, 51 y 52 en el selector, con sus tarjetas completas. */
  const root11 = fakeRoot();
  Quiz.mount(root11, { toast: () => {}, esc, reviewOposiciones: [{ id: "op52p-80", fails: 1 }] });
  root11.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root11.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root11.innerHTML, /Tema 50 · El Quijote/);
  assert.match(root11.innerHTML, /Tema 51 · La lírica en el Barroco\. Góngora, Quevedo y Lope de Vega/);
  assert.match(root11.innerHTML, /Tema 52 · La creación del teatro nacional\. Lope de Vega/);
  for (const numero of [50, 51, 52]) {
    root11.change("quizTemaCompleto", String(numero));
    assert.match(root11.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root11.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root11.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root11.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root11.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root11.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root11.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 52: solo su fallada. */
  root11.change("quizTemaCompleto", "52");
  assert.match(root11.innerHTML, /Repasar falladas del tema 52 \(1\)/);
  root11.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root11.innerHTML, /Pregunta 1 de 1 · Tema 52 ·/);

  /* Temas 53, 54 y 55 en el selector, con sus tarjetas completas. */
  const root12 = fakeRoot();
  Quiz.mount(root12, { toast: () => {}, esc, reviewOposiciones: [{ id: "op55p-80", fails: 1 }] });
  root12.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root12.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root12.innerHTML, /Tema 53 · Evolución del teatro barroco: Calderón de la Barca y Tirso de Molina/);
  assert.match(root12.innerHTML, /Tema 54 · Los teatros nacionales de Inglaterra y Francia en el Barroco\. Relaciones y diferencias con el teatro español/);
  assert.match(root12.innerHTML, /Tema 55 · La literatura en el siglo XVIII/);
  for (const numero of [53, 54, 55]) {
    root12.change("quizTemaCompleto", String(numero));
    assert.match(root12.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root12.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root12.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root12.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root12.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root12.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root12.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 55: solo su fallada. */
  root12.change("quizTemaCompleto", "55");
  assert.match(root12.innerHTML, /Repasar falladas del tema 55 \(1\)/);
  root12.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root12.innerHTML, /Pregunta 1 de 1 · Tema 55 ·/);

  /* Temas 56, 57, 58, 59, 60 y 61 en el selector, con sus tarjetas completas. */
  const root13 = fakeRoot();
  Quiz.mount(root13, { toast: () => {}, esc, reviewOposiciones: [{ id: "op58p-80", fails: 1 }] });
  root13.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root13.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root13.innerHTML, /Tema 56 · Formas originarias del ensayo literario\. Evolución en los siglos XVIII y XIX\. El ensayo en el siglo XX/);
  assert.match(root13.innerHTML, /Tema 57 · El movimiento romántico y sus repercusiones en España/);
  assert.match(root13.innerHTML, /Tema 58 · Realismo y Naturalismo en la novela del siglo XIX/);
  for (const numero of [56, 57, 58, 59, 60, 61, 62, 63, 64]) {
    root13.change("quizTemaCompleto", String(numero));
    assert.match(root13.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root13.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root13.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root13.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root13.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root13.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root13.innerHTML, /data-go="audiolibro"/);
  }
  /* Repaso del tema 58: solo su fallada. */
  root13.change("quizTemaCompleto", "58");
  assert.match(root13.innerHTML, /Repasar falladas del tema 58 \(1\)/);
  root13.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root13.innerHTML, /Pregunta 1 de 1 · Tema 58 ·/);

  /* Temas 59, 60 y 61 en el selector, con sus tarjetas completas. */
  const root14 = fakeRoot();
  Quiz.mount(root14, { toast: () => {}, esc, reviewOposiciones: [{ id: "op61p-80", fails: 1 }] });
  root14.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root14.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root14.innerHTML, /Tema 59 · El realismo en la novela de Benito Pérez Galdós/);
  assert.match(root14.innerHTML, /Tema 60 · Modernismo y 98 como fenómeno histórico, social y estético/);
  assert.match(root14.innerHTML, /Tema 61 · La renovación de la lírica española: final de siglo XIX y principios del XX/);
  for (const numero of [59, 60, 61, 62, 63, 64]) {
    root14.change("quizTemaCompleto", String(numero));
    assert.match(root14.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root14.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root14.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root14.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root14.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root14.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root14.innerHTML, /data-go="audiolibro"/);
    assert.match(root14.innerHTML, /resumen-apartado/);
    assert.match(root14.innerHTML, /ref-cita/);
  }
  /* Repaso del tema 61: solo su fallada. */
  root14.change("quizTemaCompleto", "61");
  assert.match(root14.innerHTML, /Repasar falladas del tema 61 \(1\)/);
  root14.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root14.innerHTML, /Pregunta 1 de 1 · Tema 61 ·/);

  /* Temas 62, 63 y 64 en el selector, con sus tarjetas completas. */
  const root15 = fakeRoot();
  Quiz.mount(root15, { toast: () => {}, esc, reviewOposiciones: [{ id: "op64p-80", fails: 1 }] });
  root15.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root15.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root15.innerHTML, /Tema 62 · Las vanguardias literarias europeas y españolas\. Relaciones/);
  assert.match(root15.innerHTML, /Tema 63 · La lírica en el grupo poético del 27/);
  assert.match(root15.innerHTML, /Tema 64 · La novela española en la primera mitad del siglo XX/);
  for (const numero of [62, 63, 64]) {
    root15.change("quizTemaCompleto", String(numero));
    assert.match(root15.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root15.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root15.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root15.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root15.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root15.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root15.innerHTML, /data-go="audiolibro"/);
    assert.match(root15.innerHTML, /resumen-apartado/);
    assert.match(root15.innerHTML, /ref-cita/);
  }
  /* Repaso del tema 64: solo su fallada. */
  root15.change("quizTemaCompleto", "64");
  assert.match(root15.innerHTML, /Repasar falladas del tema 64 \(1\)/);
  root15.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root15.innerHTML, /Pregunta 1 de 1 · Tema 64 ·/);

  /* Temas 66, 67 y 68 en el selector, con sus tarjetas completas. */
  const root16 = fakeRoot();
  Quiz.mount(root16, { toast: () => {}, esc, reviewOposiciones: [{ id: "op68p-80", fails: 1 }] });
  root16.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root16.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root16.innerHTML, /Tema 66 · Nuevos modelos narrativos en España a partir de 1940/);
  assert.match(root16.innerHTML, /Tema 67 · La narrativa hispanoamericana en el siglo XX/);
  assert.match(root16.innerHTML, /Tema 68 · La poesía española a partir de 1940/);
  for (const numero of [66, 67, 68]) {
    root16.change("quizTemaCompleto", String(numero));
    assert.match(root16.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root16.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root16.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root16.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root16.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root16.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root16.innerHTML, /data-go="audiolibro"/);
    assert.match(root16.innerHTML, /resumen-apartado/);
    assert.match(root16.innerHTML, /ref-cita/);
  }
  /* Repaso del tema 68: solo su fallada. */
  root16.change("quizTemaCompleto", "68");
  assert.match(root16.innerHTML, /Repasar falladas del tema 68 \(1\)/);
  root16.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root16.innerHTML, /Pregunta 1 de 1 · Tema 68 ·/);

  /* Temas 69 y 72 en el selector, con sus tarjetas completas
     (última tanda de los 48 recibidos). */
  const root17 = fakeRoot();
  Quiz.mount(root17, { toast: () => {}, esc, reviewOposiciones: [{ id: "op72p-80", fails: 1 }] });
  root17.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root17.innerHTML, /4128 preguntas \(288 genéricas/);
  assert.match(root17.innerHTML, /Tema 69 · La poesía hispanoamericana en el siglo XX/);
  assert.match(root17.innerHTML, /Tema 72 · La literatura catalana, gallega y vasca\. Obras más importantes y situación actual/);
  for (const numero of [69, 72]) {
    root17.change("quizTemaCompleto", String(numero));
    assert.match(root17.innerHTML, new RegExp("Tema " + numero + " completo · 80 test \\+ 20 desarrollo"));
    assert.match(root17.innerHTML, new RegExp("Practicar tema " + numero + " · 10 preguntas"));
    assert.match(root17.innerHTML, new RegExp("Examen tema " + numero + " · 80 preguntas"));
    assert.match(root17.innerHTML, new RegExp("🎧 Escuchar el tema " + numero));
    assert.match(root17.innerHTML, new RegExp("📖 Leer el resumen del tema " + numero));
    assert.match(root17.innerHTML, new RegExp("Desarrollo corto · Tema " + numero + " \\(20 preguntas\\)"));
    assert.match(root17.innerHTML, /data-go="audiolibro"/);
    assert.match(root17.innerHTML, /resumen-apartado/);
    assert.match(root17.innerHTML, /ref-cita/);
  }
  /* Repaso del tema 72: solo su fallada. */
  root17.change("quizTemaCompleto", "72");
  assert.match(root17.innerHTML, /Repasar falladas del tema 72 \(1\)/);
  root17.click({ "data-quiz-action": "start-tema-repaso" });
  assert.match(root17.innerHTML, /Pregunta 1 de 1 · Tema 72 ·/);
});
