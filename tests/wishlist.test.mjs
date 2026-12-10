/* Pruebas del módulo Lista de deseos (wishlist.js).
   Solo datos ficticios. wishlist.js es un script clásico, así que se
   carga con un import dinámico tras preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../wishlist.js");

const W = globalThis.window.MiDiaWishlist;
const source = await readFile(new URL("../wishlist.js", import.meta.url), "utf8");

/* Deseos ficticios de ejemplo, sin datos personales reales. */
function fakeItems(){
  return [
    { id: "a1", name: "Auriculares inalámbricos", price: 59.99, priority: "Alta", forWhom: "Para mí", occasion: "Cumpleaños", bought: false },
    { id: "a2", name: "Libro de cocina", price: 24.5, priority: "Normal", forWhom: "Para Ana", occasion: "Navidad", bought: false },
    { id: "a3", name: "Mochila de viaje", price: 89, priority: "Alta", forWhom: "Para mí", occasion: "", bought: true },
    { id: "a4", name: "Planta de interior", price: 12.34, priority: "Baja", forWhom: "Para casa", occasion: "", bought: false },
    { id: "a5", name: "Juego de mesa", price: null, priority: "Normal", forWhom: "", occasion: "Cumpleaños", bought: false }
  ];
}

test("expone window.MiDiaWishlist con VERSION 1 y las funciones del contrato", () => {
  assert.ok(W, "window.MiDiaWishlist debe existir");
  assert.equal(W.VERSION, 1);
  assert.equal(typeof W.mount, "function");
  assert.equal(typeof W.wishlistTotal, "function");
  assert.equal(typeof W.sortWishlist, "function");
});

test("wishlistTotal: el total pendiente excluye lo comprado y suma lo comprado aparte", () => {
  const t = W.wishlistTotal(fakeItems());
  assert.equal(t.pending, 96.83); /* 59,99 + 24,50 + 12,34 (sin precio no suma) */
  assert.equal(t.bought, 89);
  assert.equal(t.pendingCount, 4);
  assert.equal(t.boughtCount, 1);
  assert.equal(t.total, 185.83);
});

test("wishlistTotal: lista vacía y lista sin precios dan cero", () => {
  assert.deepEqual(W.wishlistTotal([]), { pending: 0, bought: 0, pendingCount: 0, boughtCount: 0, total: 0 });
  assert.deepEqual(W.wishlistTotal(null), { pending: 0, bought: 0, pendingCount: 0, boughtCount: 0, total: 0 });
  const t = W.wishlistTotal([{ id: "x", name: "Regalo sorpresa", price: null, priority: "Alta", bought: false }]);
  assert.equal(t.pending, 0);
  assert.equal(t.pendingCount, 1);
});

test("wishlistTotal: ignora precios no numéricos o negativos", () => {
  const t = W.wishlistTotal([
    { id: "x", name: "A", price: "no es un precio", priority: "Alta", bought: false },
    { id: "y", name: "B", price: -5, priority: "Alta", bought: false }
  ]);
  assert.equal(t.pending, 0);
  assert.equal(t.pendingCount, 2);
});

test("sortWishlist: ordena por prioridad y luego por precio", () => {
  const sorted = W.sortWishlist(fakeItems());
  assert.deepEqual(sorted.map((it) => it.id), ["a1", "a3", "a2", "a5", "a4"]);
  /* a1 (Alta, 59,99) antes que a3 (Alta, 89, comprado: el orden no depende
     de si está comprado); a2 (Normal, 24,50) antes que a5 (Normal, sin
     precio); a4 (Baja) al final. */
});

test("sortWishlist: no modifica la lista original y desempata por nombre", () => {
  const items = fakeItems();
  const before = items.map((it) => it.id);
  const sorted = W.sortWishlist(items);
  assert.deepEqual(items.map((it) => it.id), before);
  assert.notEqual(sorted, items);
  const tied = W.sortWishlist([
    { id: "t2", name: "Zapatillas", price: 40, priority: "Normal", bought: false },
    { id: "t1", name: "Camiseta", price: 40, priority: "Normal", bought: false }
  ]);
  assert.deepEqual(tied.map((it) => it.id), ["t1", "t2"]);
});

test("sortWishlist: una prioridad desconocida va al final", () => {
  const sorted = W.sortWishlist([
    { id: "u1", name: "Sin prioridad clara", price: 1, priority: "Urgente", bought: false },
    { id: "u2", name: "Normal", price: 999, priority: "Normal", bought: false }
  ]);
  assert.deepEqual(sorted.map((it) => it.id), ["u2", "u1"]);
});

test("mount: pinta el formulario, los totales y la lista ordenada", () => {
  const root = {
    innerHTML: "",
    classList: { add() {} },
    addEventListener() {}
  };
  const deps = {
    items: fakeItems(),
    onItems: async () => {},
    confirm: async () => true,
    toast: () => {},
    esc: (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
    money: (n) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" }),
    dateText: (s) => s || ""
  };
  W.mount(root, deps);
  assert.match(root.innerHTML, /Lista de deseos/);
  assert.match(root.innerHTML, /Auriculares inalámbricos/);
  assert.match(root.innerHTML, /Por comprar/);
  assert.match(root.innerHTML, /96,83/); /* total pendiente en formato es-ES */
  assert.match(root.innerHTML, /89,00/); /* total ya comprado */
  /* El primer deseo de la lista es el de prioridad Alta y menor precio. */
  assert.ok(root.innerHTML.indexOf("Auriculares inalámbricos") < root.innerHTML.indexOf("Mochila de viaje"));
  /* Lo comprado se tacha con la clase is-done que ya existe en styles.css. */
  assert.match(root.innerHTML, /class="item is-done"/);
  /* Sin deseos, muestra el estado vacío. */
  const emptyRoot = { innerHTML: "", classList: { add() {} }, addEventListener() {} };
  W.mount(emptyRoot, { ...deps, items: [] });
  assert.match(emptyRoot.innerHTML, /lista está vacía/);
});

test("el módulo no usa confirm() nativo ni hace peticiones de red", () => {
  assert.doesNotMatch(source, /window\.confirm\s*\(/);
  assert.doesNotMatch(source, /(?<![\w$.])confirm\s*\(/);
  assert.doesNotMatch(source, /\bfetch\s*\(/);
  assert.doesNotMatch(source, /XMLHttpRequest/);
  assert.match(source, /LOPD/);
});
