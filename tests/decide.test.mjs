/* Pruebas del módulo «A suertes» (decide.js, test.97).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   decide.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../decide.js");
const D = globalThis.window.MiDiaDecide;
const source = await readFile(new URL("../decide.js", import.meta.url), "utf8");
/* Sin comentarios, para que las menciones de «sin confirm() nativo» del
   encabezado no confundan las comprobaciones de código. */
const code = source.replace(/\/\*[\s\S]*?\*\//g, "");

/* ---------- Contrato de integración ---------- */
test("expone window.MiDiaDecide con VERSION 1 y las funciones del módulo", () => {
  assert.equal(typeof D, "object");
  assert.equal(D.VERSION, 1);
  for (const fn of ["mount", "rollDice", "diceFace", "flipCoin", "randomInt", "yesNo", "parseList", "pickFromList", "pickPreset", "playRps"]) {
    assert.equal(typeof D[fn], "function", "Falta " + fn);
  }
  assert.ok(Array.isArray(D._test.PRESETS));
  assert.equal(D._test.PRESETS.length, 5);
});

test("el módulo es local: sin peticiones de red ni diálogos nativos, con nota LOPD", () => {
  assert.doesNotMatch(code, /fetch\s*\(/);
  assert.doesNotMatch(code, /XMLHttpRequest/);
  assert.doesNotMatch(code, /confirm\s*\(/);
  assert.doesNotMatch(code, /prompt\s*\(/);
  assert.doesNotMatch(code, /alert\s*\(/);
  assert.match(source, /LOPD/);
});

/* ---------- Funciones puras ---------- */
test("rollDice: uno o dos dados entre 1 y 6, con total", () => {
  assert.deepEqual(D.rollDice(1, () => 0), { dice: [1], total: 1 });
  assert.deepEqual(D.rollDice(1, () => 0.999), { dice: [6], total: 6 });
  assert.deepEqual(D.rollDice(2, () => 0), { dice: [1, 1], total: 2 });
  assert.deepEqual(D.rollDice(2, () => 0.999), { dice: [6, 6], total: 12 });
  for (let i = 0; i < 50; i++) {
    const r = D.rollDice(2);
    assert.equal(r.dice.length, 2);
    assert.ok(r.dice.every((v) => v >= 1 && v <= 6));
    assert.equal(r.total, r.dice[0] + r.dice[1]);
  }
  assert.equal(D.diceFace(1), "⚀");
  assert.equal(D.diceFace(6), "⚅");
});

test("flipCoin y yesNo son deterministas con semilla", () => {
  assert.equal(D.flipCoin(() => 0), "cara");
  assert.equal(D.flipCoin(() => 0.49), "cara");
  assert.equal(D.flipCoin(() => 0.5), "cruz");
  assert.equal(D.flipCoin(() => 0.99), "cruz");
  assert.equal(D.yesNo(() => 0), "Sí");
  assert.equal(D.yesNo(() => 0.99), "No");
});

test("randomInt respeta el intervalo y rechaza lo no válido", () => {
  assert.equal(D.randomInt(1, 100, () => 0), 1);
  assert.equal(D.randomInt(1, 100, () => 0.999), 100);
  assert.equal(D.randomInt(5, 5, () => 0.5), 5);
  assert.equal(D.randomInt(-3, 3, () => 0), -3);
  assert.throws(() => D.randomInt(10, 5), RangeError);
  assert.throws(() => D.randomInt(1.5, 10), RangeError);
  assert.throws(() => D.randomInt(1, "10"), RangeError);
});

test("parseList limpia líneas, quita vacías y repetidas sin cambiar el orden", () => {
  assert.deepEqual(D.parseList("Pizza\n\nTortilla\r\nPizza\n  \nEnsalada "), ["Pizza", "Tortilla", "Ensalada"]);
  assert.deepEqual(D.parseList(""), []);
  assert.deepEqual(D.parseList("   \n\n  "), []);
  assert.deepEqual(D.parseList("Ir de fiesta"), ["Ir de fiesta"]);
});

test("pickFromList elige dentro de la lista y null si está vacía", () => {
  assert.equal(D.pickFromList(["Pizza", "Tortilla"], () => 0), "Pizza");
  assert.equal(D.pickFromList(["Pizza", "Tortilla"], () => 0.99), "Tortilla");
  assert.equal(D.pickFromList([], () => 0), null);
  assert.equal(D.pickFromList(null, () => 0), null);
});

test("pickPreset resuelve los cinco atajos", () => {
  const pizza = D.pickPreset("pizza", () => 0);
  assert.equal(pizza.kind, "pick");
  assert.equal(pizza.result, "Pizza");
  const fiesta = D.pickPreset("fiesta", () => 0.99);
  assert.equal(fiesta.kind, "pick");
  assert.equal(fiesta.result, "Quedarse en casa");
  assert.equal(D.pickPreset("moneda", () => 0).result, "cara");
  assert.equal(D.pickPreset("sino", () => 0.99).result, "No");
  assert.equal(D.pickPreset("numero", () => 0).result, 1);
  assert.equal(D.pickPreset("numero", () => 0.999).result, 100);
  assert.equal(D.pickPreset("no-existe"), null);
  for (const p of D._test.PRESETS) {
    if (p.kind === "pick") assert.ok(p.options.length >= 2, "El atajo " + p.id + " necesita al menos dos opciones");
  }
});

test("playRps cubre las nueve combinaciones y rechaza jugadas no válidas", () => {
  const cases = [
    ["piedra", "piedra", "draw"], ["piedra", "papel", "lose"], ["piedra", "tijera", "win"],
    ["papel", "piedra", "win"], ["papel", "papel", "draw"], ["papel", "tijera", "lose"],
    ["tijera", "piedra", "lose"], ["tijera", "papel", "win"], ["tijera", "tijera", "draw"]
  ];
  for (const [player, computer, outcome] of cases) {
    const idx = D._test.RPS_CHOICES.indexOf(computer);
    const rng = () => (idx + 0.5) / 3;
    const r = D.playRps(player, rng);
    assert.equal(r.computer, computer, player + " contra " + computer);
    assert.equal(r.outcome, outcome, player + " contra " + computer);
  }
  assert.throws(() => D.playRps("lagarto"), RangeError);
});

/* ---------- Montaje (raíz falsa) ---------- */
function fakeRoot() {
  const els = {};
  function elFor(id) {
    if (!els[id]) {
      els[id] = {
        id, value: "", innerHTML: "", textContent: "", hidden: false,
        classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
        getAttribute() { return null; }, setAttribute() {}, closest() { return null; }
      };
    }
    return els[id];
  }
  const handlers = {};
  return {
    innerHTML: "", _decideBound: false,
    querySelector(sel) { return typeof sel === "string" && sel[0] === "#" ? elFor(sel.slice(1)) : null; },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { handlers[type] = fn; },
    contains() { return true; },
    _handlers: handlers, _els: els
  };
}
function fakeBtn(action, extra) {
  return {
    getAttribute(n) {
      if (n === "data-decide") return action;
      return extra && extra[n] !== undefined ? extra[n] : null;
    },
    closest() { return this; }
  };
}
function click(root, btn) {
  root._handlers.click({ target: { closest: () => btn } });
}

test("mount pinta «A suertes» con todas sus herramientas", () => {
  const root = fakeRoot();
  D.mount(root, { decideOptions: ["Pizza", "Tortilla"], animate: false });
  for (const text of ["A suertes", "Mis opciones", "Atajos rápidos", "Dados", "Cara o cruz", "Número al azar", "Sí o no", "Piedra, papel o tijera"]) {
    assert.match(root.innerHTML, new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "Falta la sección " + text);
  }
  assert.match(root.innerHTML, /Pizza o tortilla/);
  assert.match(root.innerHTML, /Ir de fiesta o quedarse en casa/);
  assert.match(root.innerHTML, /Guardar lista/);
  assert.match(root.innerHTML, /¡Elige por mí!/);
});

test("mount no falla sin deps ni lista guardada", () => {
  const root = fakeRoot();
  assert.doesNotThrow(() => D.mount(root, {}));
  assert.match(root.innerHTML, /Aún no has guardado ninguna lista/);
});

test("«¡Elige por mí!» elige de lo escrito y avisa si hay menos de dos opciones", () => {
  const root = fakeRoot();
  D.mount(root, { decideOptions: [], animate: false, rng: () => 0 });
  root.querySelector("#decideListInput").value = "Pizza\nTortilla";
  click(root, fakeBtn("pick-custom"));
  assert.match(root._els.decideCustomResult.innerHTML, /La suerte dice: Pizza/);
  root.querySelector("#decideListInput").value = "Solo pizza";
  click(root, fakeBtn("pick-custom"));
  assert.match(root._els.decideCustomResult.innerHTML, /al menos dos opciones/);
});

test("«Guardar lista» guarda las opciones limpias para reutilizarlas", async () => {
  const root = fakeRoot();
  let saved = null;
  D.mount(root, { decideOptions: [], animate: false, onDecideOptions: async (list) => { saved = list; } });
  root.querySelector("#decideListInput").value = "Pizza\nTortilla\nPizza\n";
  click(root, fakeBtn("save-list"));
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(saved, ["Pizza", "Tortilla"]);
  assert.match(root._els.decideSavedList.innerHTML, /Pizza/);
  root.querySelector("#decideListInput").value = "Solo una";
  click(root, fakeBtn("save-list"));
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(saved, ["Pizza", "Tortilla"]);
  assert.match(root._els.decideCustomResult.innerHTML, /al menos dos opciones/);
});

test("los atajos rápidos eligen al momento (pizza, moneda, número)", () => {
  const root = fakeRoot();
  D.mount(root, { decideOptions: [], animate: false, rng: () => 0 });
  click(root, fakeBtn("preset", { "data-preset": "pizza" }));
  assert.match(root._els.decidePresetResult.innerHTML, /La suerte dice: Pizza/);
  assert.equal(root._els.decideListInput.value, "Pizza\nTortilla");
  click(root, fakeBtn("preset", { "data-preset": "moneda" }));
  assert.match(root._els.decidePresetResult.innerHTML, /Cara/);
  click(root, fakeBtn("preset", { "data-preset": "sino" }));
  assert.match(root._els.decidePresetResult.innerHTML, /Sí/);
  click(root, fakeBtn("preset", { "data-preset": "numero" }));
  assert.match(root._els.decidePresetResult.innerHTML, /1/);
});

test("el número al azar avisa si el mínimo es mayor que el máximo", () => {
  const root = fakeRoot();
  D.mount(root, { decideOptions: [], animate: false, rng: () => 0 });
  root.querySelector("#decideMin").value = "10";
  root.querySelector("#decideMax").value = "5";
  click(root, fakeBtn("number"));
  assert.match(root._els.decideNumberResult.innerHTML, /El mínimo no puede ser mayor que el máximo/);
  root.querySelector("#decideMin").value = "1";
  root.querySelector("#decideMax").value = "10";
  click(root, fakeBtn("number"));
  assert.match(root._els.decideNumberResult.innerHTML, /🔢 1/);
});

test("piedra, papel o tijera muestra ambas jugadas y el resultado", () => {
  const root = fakeRoot();
  D.mount(root, { decideOptions: [], animate: false, rng: () => 0 });
  click(root, fakeBtn("rps", { "data-move": "piedra" }));
  assert.match(root._els.decideRpsResult.innerHTML, /Piedra/);
  assert.match(root._els.decideRpsResult.innerHTML, /Empate/);
  const root2 = fakeRoot();
  D.mount(root2, { decideOptions: [], animate: false, rng: () => 0.99 });
  click(root2, fakeBtn("rps", { "data-move": "piedra" }));
  assert.match(root2._els.decideRpsResult.innerHTML, /Tijera/);
  assert.match(root2._els.decideRpsResult.innerHTML, /¡Ganas tú!/);
});
