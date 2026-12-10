/* Pruebas del módulo Checklist de maleta (packing.js).
   Solo datos FICTICIOS: listas y viajes de ejemplo inventados,
   ningún dato personal real. */
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis.window || {};
await import("../packing.js");
const Packing = globalThis.window.MiDiaPacking;

/* Listas ficticias de ejemplo. */
const LISTA_VACIA = { id: "pack-a", title: "Maleta de fin de semana", tripId: null, items: [] };
const LISTA_PARCIAL = {
  id: "pack-b", title: "Maleta de playa", tripId: "viaje-1",
  items: [
    { name: "Bañador", checked: true },
    { name: "Toalla", checked: true },
    { name: "Crema solar", checked: false },
    { name: "Gafas de sol", checked: false }
  ]
};
const LISTA_COMPLETA = {
  id: "pack-c", title: "Maleta de montaña", tripId: "viaje-2",
  items: [
    { name: "Botas", checked: true },
    { name: "Chubasquero", checked: true }
  ]
};

test("el módulo expone mount, packingProgress y VERSION", () => {
  assert.equal(typeof Packing.mount, "function");
  assert.equal(typeof Packing.packingProgress, "function");
  assert.equal(Packing.VERSION, 1);
});

test("packingProgress: lista vacía", () => {
  assert.deepEqual(Packing.packingProgress(LISTA_VACIA), { done: 0, total: 0 });
});

test("packingProgress: lista parcial (2 de 4 metidos)", () => {
  assert.deepEqual(Packing.packingProgress(LISTA_PARCIAL), { done: 2, total: 4 });
});

test("packingProgress: lista completa (2 de 2 metidos)", () => {
  assert.deepEqual(Packing.packingProgress(LISTA_COMPLETA), { done: 2, total: 2 });
});

test("packingProgress: lista sin items y lista nula no fallan", () => {
  assert.deepEqual(Packing.packingProgress({ id: "x", title: "Sin cosas" }), { done: 0, total: 0 });
  assert.deepEqual(Packing.packingProgress(null), { done: 0, total: 0 });
  assert.deepEqual(Packing.packingProgress(undefined), { done: 0, total: 0 });
});

test("packingProgress: ignora cosas sin marcar y cuenta solo las marcadas", () => {
  const list = {
    id: "pack-d", title: "Maleta de prueba", tripId: null,
    items: [
      { name: "Camiseta", checked: false },
      { name: "Pantalón", checked: false },
      { name: "Zapatillas", checked: true }
    ]
  };
  assert.deepEqual(Packing.packingProgress(list), { done: 1, total: 3 });
});

test("mount renderiza las listas con su progreso y su viaje (raíz simulada)", () => {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
  const root = {
    innerHTML: "",
    classList: { add() {} },
    addEventListener() {}
  };
  const toasts = [];
  Packing.mount(root, {
    lists: [LISTA_VACIA, LISTA_PARCIAL],
    trips: [
      { id: "viaje-1", title: "Playa ficticia", start: "2026-08-01", end: "2026-08-07", kind: "Viaje" },
      { id: "viaje-2", title: "Proyecto ficticio", start: "2026-09-01", end: "2026-09-02", kind: "Proyecto" }
    ],
    onLists() {},
    confirm: async () => true,
    toast: (msg) => toasts.push(msg),
    esc,
    dateText: (iso) => String(iso || "").slice(0, 10)
  });
  assert.match(root.innerHTML, /Checklist de maleta/);
  assert.match(root.innerHTML, /Maleta de fin de semana/);
  assert.match(root.innerHTML, /Maleta de playa/);
  assert.match(root.innerHTML, /2 de 4 metidos en la maleta/);
  assert.match(root.innerHTML, /Playa ficticia/);
  assert.match(root.innerHTML, /Sin viaje asociado/);
  /* El selector de viaje solo ofrece viajes (kind "Viaje"), no proyectos. */
  assert.doesNotMatch(root.innerHTML, /Proyecto ficticio/);
});
