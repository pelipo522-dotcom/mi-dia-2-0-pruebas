/* Modo tribunal (test.145), aprobado por Josemi el 2026-12-24:
   exposición oral cronometrada de un tema entero como la prueba
   real. Solo datos ficticios en las pruebas. */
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

test("sorteo: siempre un tema de los 48 completos", () => {
  const completos = Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero);
  assert.equal(completos.length, 48);
  assert.equal(Quiz.pickTribunalTema(() => 0), completos[0]);
  assert.equal(Quiz.pickTribunalTema(() => 0.999999),
    completos[completos.length - 1]);
  for (let i = 0; i < 200; i++) {
    const n = Quiz.pickTribunalTema(() => i / 200);
    assert.ok(completos.includes(n), "tema sorteado no completo: " + n);
  }
});

test("guion: apartados del esquema con puntos clave, sin referencias", () => {
  for (const tema of Quiz._test.TEMAS_COMPLETOS) {
    const guion = Quiz.guionTribunal(tema.numero);
    assert.ok(guion, "sin guion el tema " + tema.numero);
    assert.ok(guion.apartados.length >= 3);
    assert.ok(guion.puntosTotal >= guion.apartados.length);
    assert.ok(!guion.apartados.some((a) => /^Referencias/.test(a.titulo)));
    assert.equal(guion.puntosTotal,
      guion.apartados.reduce((n, a) => n + a.puntos.length, 0));
  }
  assert.equal(Quiz.guionTribunal(3), null,
    "un tema no recibido no tiene guion inventado");
});

test("registro: nota recalculada, apartados flojos y tope de intentos", () => {
  let data = Quiz.normalizeStudyData(null);
  assert.ok(!("tribunal" in data), "sin intentos no aparece el campo");
  const guion = Quiz.guionTribunal(1);
  data = Quiz.recordTribunal(data, {
    tema: 1, aleatorio: true, prepMin: 15, expoMin: 30,
    prepSegundos: 800, expoSegundos: 1700, completada: false,
    consultasGuion: 2, puntosMarcados: 999,
    puntosTotal: guion.puntosTotal, nota: 10,
    apartados: guion.apartados.map((a, i) => ({
      titulo: a.titulo, valor: i === 0 ? "repasar" : "bien",
      puntos: a.puntos.length, total: a.puntos.length
    }))
  }, "2026-12-24T18:00:00.000Z");
  const intento = data.tribunal.intentos[0];
  assert.equal(intento.puntosMarcados, guion.puntosTotal,
    "los marcados se recortan al total");
  assert.equal(intento.nota, 10);
  assert.equal(intento.consultasGuion, 2);
  const resumen = Quiz.tribunalResumen(data);
  assert.equal(resumen.hayDatos, true);
  assert.equal(resumen.intentos, 1);
  assert.equal(resumen.apartadosFlojos[0].tema, 1);
  assert.equal(resumen.temasFlojos[0].apartadosRepasar, 1);
  // Tema no completo: no entra y no rompe el resto.
  const intacto = Quiz.recordTribunal(data, { tema: 3 }, "2026-12-24");
  assert.equal(intacto.tribunal.intentos.length, 1);
  // Tope de 50 intentos conservando los últimos.
  let muchos = data;
  for (let i = 0; i < 60; i++) {
    muchos = Quiz.recordTribunal(muchos, {
      tema: 2, prepMin: 5, expoMin: 10, puntosMarcados: 1,
      puntosTotal: 4, apartados: []
    }, "2026-12-24T19:00:00.000Z");
  }
  assert.equal(muchos.tribunal.intentos.length, 50);
  assert.equal(Quiz.tribunalResumen(null).hayDatos, false);
});

test("actualización desde test.144: datos intactos y tribunal opcional",
  async () => {
    const datos144 = {
      v: 2,
      temas: { "1": { seen: 30, correct: 21, seconds: 900,
        last: "2026-12-24T10:00:00.000Z" } },
      simulacros: [{ date: "2026-12-24T11:00:00.000Z",
        kind: "simulacro", label: "Simulacro de examen",
        correct: 35, total: 50, percent: 70, temas: [1, 2],
        minutes: 60, auto: false, penalizacion: 0.25, nota10: 6.5 }],
      glosarioSabidas: ["gl1d-0"],
      ortografia: { vistas: 10, aciertos: 8, falladas: ["orto-1"] },
      comentario: {},
      calendario: { examen: "2027-06-20", inicio: "2026-12-28",
        incluirPendientes: false, ritmo: 0, hechos: [1] },
      penalizacion: 0.25
    };
    const limpio = Quiz.normalizeStudyData(datos144);
    assert.equal(limpio.temas["1"].seen, 30);
    assert.equal(limpio.calendario.examen, "2027-06-20");
    assert.equal(limpio.penalizacion, 0.25);
    assert.ok(!("tribunal" in limpio),
      "los datos de test.144 no ganan tribunal inventado");
    const storage = fakeStorage();
    assert.equal(await Quiz.saveStudyAsync(
      storage, limpio, fakeSecurity), true);
    assert.ok(JSON.parse(
      storage._data[Quiz._test.STUDY_KEY_OPOSICIONES]).encrypted);
    const leido = await Quiz.loadStudyAsync(storage, fakeSecurity);
    const conTribunal = Quiz.recordTribunal(leido.data, {
      tema: 1, prepMin: 15, expoMin: 30, prepSegundos: 900,
      expoSegundos: 1800, completada: true, consultasGuion: 0,
      puntosMarcados: 8, puntosTotal: 10,
      apartados: [{ titulo: "Introducción.", valor: "bien",
        puntos: 2, total: 2 }]
    }, "2026-12-24T20:00:00.000Z");
    assert.equal(await Quiz.saveStudyAsync(
      storage, conTribunal, fakeSecurity), true);
    const releido = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.equal(releido.data.tribunal.intentos[0].nota, 8);
    assert.equal(releido.data.temas["1"].seen, 30,
      "guardar el intento no toca el progreso");
    assert.deepEqual(releido.data.calendario.hechos, [1]);
  });

test("interfaz: preparación, exposición con guion ocultable y guardado",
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
      for (const txt of [
          "🎓 Modo tribunal: exposición oral de un tema entero",
          "Tema aleatorio de los 48 completos",
          "Tiempo de preparación", "Tiempo de exposición",
          "Aún no hay intentos de tribunal guardados"]) {
        assert.ok(root.innerHTML.includes(txt), "falta: " + txt);
      }
      root.change("quizTribunalTema", "1");
      root.change("quizTribunalPrep", "5");
      root.change("quizTribunalExpo", "10");
      root.click({ "data-quiz-action": "tribunal-start" });
      assert.ok(root.innerHTML.includes("Preparación: quedan"));
      assert.ok(root.innerHTML.includes("Guion del tema"));
      assert.ok(root.innerHTML.includes("no se guardan"));
      root.click({ "data-quiz-action": "tribunal-pause" });
      assert.ok(root.innerHTML.includes("en pausa"));
      root.click({ "data-quiz-action": "tribunal-pause" });
      root.click({ "data-quiz-action": "tribunal-exponer" });
      assert.ok(root.innerHTML.includes("Exposición: quedan"));
      assert.ok(root.innerHTML.includes("Guion oculto"),
        "al exponer el guion empieza oculto, como la prueba real");
      root.click({ "data-quiz-action": "tribunal-guion" });
      assert.ok(root.innerHTML.includes("consulta 1 registrada"));
      root.click({ "data-quiz-action": "tribunal-guion" });
      root.click({ "data-quiz-action": "tribunal-terminar" });
      assert.ok(root.innerHTML.includes("¿Cómo te ha salido este apartado?"));
      assert.ok(root.innerHTML.includes("Nota orientativa: 0 sobre 10"));
      root.change("quizTribunalPunto0-0", "", true);
      root.change("quizTribunalValor0", "repasar");
      assert.ok(!root.innerHTML.includes("Nota orientativa: 0 sobre 10"));
      root.click({ "data-quiz-action": "tribunal-guardar" });
      assert.ok(root.innerHTML.includes("Intento guardado cifrado"));
      assert.ok(root.innerHTML.includes("1 apartado a repasar"));
      await tick(); await tick(); await tick();
      const guardado = JSON.parse(
        storage._data[Quiz._test.STUDY_KEY_OPOSICIONES]);
      assert.equal(guardado.tribunal.intentos.length, 1);
      assert.equal(guardado.tribunal.intentos[0].tema, 1);
      assert.equal(guardado.tribunal.intentos[0].consultasGuion, 1);
      assert.equal(guardado.tribunal.intentos[0].apartados[0].valor,
        "repasar");
      root.click({ "data-quiz-action": "tribunal-reset" });
      assert.ok(root.innerHTML.includes("Intentos guardados: <b>1</b>"));
      assert.ok(root.innerHTML.includes("a repasar"));
    } finally {
      delete globalThis.localStorage;
    }
  });

test("privacidad y avisos declarados en el código", () => {
  assert.ok(quizSrc.includes("Modo tribunal (test.145)"));
  assert.ok(quizSrc.includes("Mitad del tiempo de"));
  assert.ok(quizSrc.includes("Quedan 5 minutos de"));
  assert.ok(quizSrc.includes("¡Último minuto de"));
  assert.ok(quizSrc.includes("nunca notas ni audio"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos en quiz");
});

test("versión test.155, SW v225 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.155"'));
  assert.ok(app.includes("Modo tribunal"));
  assert.match(sw, /mi-dia-2-0-v225/);
  assert.ok(index.includes("quiz.js?v=43"));
  assert.ok(index.includes("app.js?v=181"));
  assert.ok(index.includes("styles.css?v=69"));
  assert.ok(sw.includes('"./quiz.js?v=43"'));
  assert.ok(sw.includes('"./app.js?v=181"'));
  assert.ok(sw.includes('"./styles.css?v=69"'));
  assert.ok(release.includes("Build: 2.0.0-test.155"));
  assert.ok(release.includes("Modo tribunal"));
  assert.ok(release.includes("Service Worker actualizado a v225"));
  assert.ok(release.includes("actualización desde test.144"));
});
