/* Tests del módulo «Dónde guardé…» (stored.js).
   Solo datos ficticios. Como stored.js es un script clásico, se carga
   con import dinámico tras preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis.window || {};
await import("../stored.js");
const { MiDiaStored } = globalThis.window;
const { searchStored, mount, VERSION } = MiDiaStored;

/* Datos ficticios de ejemplo. */
const ITEMS = [
  { id: "a1", name: "Luces de Navidad", place: "Trastero, caja azul", photo: "", date: "2026-12-01" },
  { id: "a2", name: "Taladro", place: "Garaje, estantería alta", photo: "", date: "2026-11-15" },
  { id: "a3", name: "Árbol de Navidad", place: "Trastero, caja roja", photo: "", date: "2026-12-01" },
  { id: "a4", name: "Cámara de fotos", place: "Armario del salón", photo: "", date: "2026-10-02" },
];

test("expone VERSION, mount y searchStored", () => {
  assert.equal(VERSION, 1);
  assert.equal(typeof mount, "function");
  assert.equal(typeof searchStored, "function");
});

test("sin búsqueda devuelve todos los elementos (y una copia)", () => {
  assert.deepEqual(searchStored(ITEMS, ""), ITEMS);
  assert.deepEqual(searchStored(ITEMS, "   "), ITEMS);
  assert.deepEqual(searchStored(ITEMS), ITEMS);
  assert.notEqual(searchStored(ITEMS, ""), ITEMS);
});

test("filtra por nombre", () => {
  assert.deepEqual(searchStored(ITEMS, "taladro").map((x) => x.id), ["a2"]);
  assert.deepEqual(searchStored(ITEMS, "cámara").map((x) => x.id), ["a4"]);
});

test("filtra por lugar", () => {
  assert.deepEqual(searchStored(ITEMS, "trastero").map((x) => x.id), ["a1", "a3"]);
  assert.deepEqual(searchStored(ITEMS, "garaje").map((x) => x.id), ["a2"]);
});

test("insensible a mayúsculas y tildes", () => {
  assert.deepEqual(searchStored(ITEMS, "LUCES").map((x) => x.id), ["a1"]);
  assert.deepEqual(searchStored(ITEMS, "arbol").map((x) => x.id), ["a3"]);
  assert.deepEqual(searchStored(ITEMS, "ÁRBOL").map((x) => x.id), ["a3"]);
  assert.deepEqual(searchStored(ITEMS, "CAMARA").map((x) => x.id), ["a4"]);
  assert.deepEqual(searchStored(ITEMS, "TRASTERO").map((x) => x.id), ["a1", "a3"]);
});

test("busca por parte del texto y no encuentra lo que no existe", () => {
  assert.deepEqual(searchStored(ITEMS, "navidad").map((x) => x.id), ["a1", "a3"]);
  assert.deepEqual(searchStored(ITEMS, "caja").map((x) => x.id), ["a1", "a3"]);
  assert.deepEqual(searchStored(ITEMS, "bicicleta"), []);
});

test("tolera entradas vacías o no válidas", () => {
  assert.deepEqual(searchStored(null, "taladro"), []);
  assert.deepEqual(searchStored(undefined, ""), []);
  assert.deepEqual(searchStored([], "taladro"), []);
  assert.deepEqual(searchStored(ITEMS, null), ITEMS);
});

/* Montaje con un root mínimo (sin DOM real): mount solo usa
   classList.add, addEventListener e innerHTML al renderizar. */
function fakeRoot() {
  const handlers = {};
  return {
    _html: "",
    classList: { add() {} },
    addEventListener(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    handlers,
    set innerHTML(v) { this._html = v; },
    get innerHTML() { return this._html; },
  };
}

const esc = (v) => String(v == null ? "" : v)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");
const dateText = (iso) => iso || "";

test("mount renderiza buscador, formulario y lista con los datos", () => {
  const root = fakeRoot();
  const toasts = [];
  mount(root, { items: ITEMS, onItems: () => {}, confirm: async () => true,
    toast: (m) => toasts.push(m), esc, dateText });
  assert.match(root.innerHTML, /¿Dónde guardé…\?/);
  assert.match(root.innerHTML, /Guardar un objeto/);
  assert.match(root.innerHTML, /Luces de Navidad/);
  assert.match(root.innerHTML, /Trastero, caja azul/);
  assert.match(root.innerHTML, /4 objetos/);
  assert.equal(root._storedBound, true); /* mount marca el root para no enlazar dos veces */
  assert.ok(root.handlers.click.length >= 1);
  assert.ok(root.handlers.input.length >= 1);
  assert.ok(root.handlers.change.length >= 1);
});

test("mount con lista vacía muestra el estado vacío", () => {
  const root = fakeRoot();
  mount(root, { items: [], onItems: () => {}, confirm: async () => true,
    toast: () => {}, esc, dateText });
  assert.match(root.innerHTML, /Aún no has guardado nada/);
  assert.match(root.innerHTML, /0 objetos/);
});

test("mount con miniatura muestra la foto y escapa el HTML", () => {
  const root = fakeRoot();
  const evil = { id: "a9", name: "<script>alert(1)</script>", place: "Cajón", photo: "data:image/jpeg;base64,/9j/", date: "2026-12-05" };
  mount(root, { items: [evil], onItems: () => {}, confirm: async () => true,
    toast: () => {}, esc, dateText });
  assert.doesNotMatch(root.innerHTML, /<script>alert/);
  assert.match(root.innerHTML, /&lt;script&gt;/);
  assert.match(root.innerHTML, /src="data:image\/jpeg;base64,\/9j\/"/);
});
