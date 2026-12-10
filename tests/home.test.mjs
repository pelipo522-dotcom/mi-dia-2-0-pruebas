/* Pruebas del módulo Hogar y mantenimiento (home.js).
   Solo datos ficticios. home.js es un script clásico, así que se carga
   con una importación dinámica después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis.window || {};
await import("../home.js");

const Home = globalThis.window.MiDiaHome;

/* Datos ficticios de ejemplo. */
const ITEMS = [
  { id: "a1", name: "Taladro", room: "Garaje", purchaseDate: "2024-03-10", has: true, notes: "" },
  { id: "a2", name: "Escalera", room: "Garaje", purchaseDate: "", has: false, notes: "" },
  { id: "a3", name: "Cafetera", room: "Cocina", purchaseDate: "2025-01-05", has: true, notes: "De goteo" },
  { id: "a4", name: "Batidora", room: "Cocina", purchaseDate: "", has: false, notes: "" },
  { id: "a5", name: "Lámpara de pie", room: "Salón", purchaseDate: "2023-11-20", has: true, notes: "" }
];

const MAINTENANCE = [
  { id: "m1", title: "Revisión de la caldera", dueDate: "2026-11-30", done: false, notes: "" },
  { id: "m2", title: "Cambio de filtro del aire", dueDate: "2026-12-10", done: false, notes: "" },
  { id: "m3", title: "Revisión del extintor", dueDate: "2026-12-25", done: false, notes: "" },
  { id: "m4", title: "Limpieza de canalones", dueDate: "2027-01-20", done: false, notes: "" },
  { id: "m5", title: "Revisión del calentador", dueDate: "2026-11-15", done: true, notes: "" },
  { id: "m6", title: "Cambio de pilas del detector", dueDate: "2027-06-01", done: false, notes: "" }
];

const TODAY = "2026-12-10";

test("el módulo expone la interfaz del contrato", () => {
  assert.equal(Home.VERSION, 1);
  assert.equal(typeof Home.mount, "function");
  assert.equal(typeof Home.homeStats, "function");
  assert.equal(typeof Home.overdueMaintenance, "function");
});

test("homeStats cuenta lo que se tiene y lo que falta, en total y por habitación", () => {
  const s = Home.homeStats(ITEMS);
  assert.equal(s.total, 5);
  assert.equal(s.have, 3);
  assert.equal(s.missing, 2);
  assert.deepEqual(s.byRoom.Garaje, { total: 2, have: 1, missing: 1 });
  assert.deepEqual(s.byRoom.Cocina, { total: 2, have: 1, missing: 1 });
  assert.deepEqual(s.byRoom["Salón"], { total: 1, have: 1, missing: 0 });
});

test("homeStats agrupa sin habitación en «Sin habitación» y tolera entradas vacías", () => {
  const s = Home.homeStats([
    { id: "x1", name: "Martillo", room: "", has: true },
    { id: "x2", name: "Sierra", has: false },
    null,
    { id: "x3", name: "Llave inglesa", room: "Garaje", has: true }
  ]);
  assert.equal(s.total, 3);
  assert.equal(s.have, 2);
  assert.equal(s.missing, 1);
  assert.deepEqual(s.byRoom["Sin habitación"], { total: 2, have: 1, missing: 1 });
  assert.deepEqual(s.byRoom.Garaje, { total: 1, have: 1, missing: 0 });
});

test("homeStats con inventario vacío devuelve ceros", () => {
  assert.deepEqual(Home.homeStats([]), { total: 0, have: 0, missing: 0, byRoom: {} });
  assert.deepEqual(Home.homeStats(null), { total: 0, have: 0, missing: 0, byRoom: {} });
  assert.deepEqual(Home.homeStats(undefined), { total: 0, have: 0, missing: 0, byRoom: {} });
});

test("overdueMaintenance separa vencidas y próximas en 30 días", () => {
  const out = Home.overdueMaintenance(MAINTENANCE, TODAY);
  assert.deepEqual(out.overdue.map((m) => m.id), ["m1"]);
  assert.equal(out.overdue[0].daysLeft, -10);
  assert.deepEqual(out.upcoming.map((m) => m.id), ["m2", "m3"]);
  assert.equal(out.upcoming[0].daysLeft, 0);
  assert.equal(out.upcoming[1].daysLeft, 15);
});

test("overdueMaintenance excluye las hechas, las lejanas y las sin fecha válida", () => {
  const out = Home.overdueMaintenance(MAINTENANCE, TODAY);
  const ids = out.overdue.concat(out.upcoming).map((m) => m.id);
  assert.ok(!ids.includes("m5"), "la revisión hecha (m5) no debe aparecer");
  assert.ok(!ids.includes("m4"), "a 41 días (m4) no debe aparecer");
  assert.ok(!ids.includes("m6"), "a más de 30 días (m6) no debe aparecer");
  const noDate = Home.overdueMaintenance([
    { id: "z1", title: "Sin fecha", dueDate: "", done: false },
    { id: "z2", title: "Fecha rota", dueDate: "no-es-una-fecha", done: false },
    { id: "z3", title: "Fecha imposible", dueDate: "2026-02-30", done: false }
  ], TODAY);
  assert.deepEqual(noDate, { overdue: [], upcoming: [] });
});

test("overdueMaintenance incluye el límite exacto de 30 días y excluye 31", () => {
  const out = Home.overdueMaintenance([
    { id: "d30", title: "A 30 días", dueDate: "2027-01-09", done: false },
    { id: "d31", title: "A 31 días", dueDate: "2027-01-10", done: false }
  ], TODAY);
  assert.deepEqual(out.upcoming.map((m) => m.id), ["d30"]);
  assert.equal(out.upcoming[0].daysLeft, 30);
  assert.deepEqual(out.overdue, []);
});

test("overdueMaintenance ordena las vencidas de más antigua a más reciente", () => {
  const out = Home.overdueMaintenance([
    { id: "v1", title: "Vencida hace 2 días", dueDate: "2026-12-08", done: false },
    { id: "v2", title: "Vencida hace 40 días", dueDate: "2026-10-31", done: false },
    { id: "v3", title: "Vencida ayer", dueDate: "2026-12-09", done: false }
  ], TODAY);
  assert.deepEqual(out.overdue.map((m) => m.id), ["v2", "v1", "v3"]);
});

test("overdueMaintenance con lista vacía devuelve listas vacías", () => {
  assert.deepEqual(Home.overdueMaintenance([], TODAY), { overdue: [], upcoming: [] });
  assert.deepEqual(Home.overdueMaintenance(null, TODAY), { overdue: [], upcoming: [] });
});

test("el script no usa confirm() nativo ni hace peticiones de red", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = await readFile(new URL("../home.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /[^a-zA-Z.]confirm\s*\(/, "no debe usar confirm() nativo");
  assert.doesNotMatch(src, /\bfetch\s*\(/, "no debe hacer fetch a ningún servidor");
  assert.doesNotMatch(src, /XMLHttpRequest/, "no debe usar XMLHttpRequest");
});
