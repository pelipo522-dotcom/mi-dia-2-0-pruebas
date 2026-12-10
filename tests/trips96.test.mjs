import test from "node:test";
import assert from "node:assert/strict";

// trips96.js es un script clásico (IIFE) que expone window.MiDiaTrips96.
globalThis.window = globalThis.window || {};
await import("../trips96.js");
const { MiDiaTrips96 } = globalThis.window;

// Dinero determinista en los tests (el formato por defecto depende
// de la ICU del sistema; aquí se fija para poder afirmar exacto).
MiDiaTrips96.configure({
  esc: (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
  money: (n) => Number(n || 0).toFixed(2) + " €",
  dateText: (iso) => String(iso || "").slice(0, 10),
});

// Datos totalmente ficticios, solo para probar las funciones puras.
const TRIP = {
  id: "viaje-ficticio-1",
  title: "Viaje ficticio a la costa",
  kind: "Viaje",
  status: "Planificación",
  start: "2026-12-20",
  end: "2026-12-27",
  place: "Costa ficticia",
  budget: 1000,
  planItems: [
    { id: "g1", type: "expense", title: "Hotel ficticio", amount: 400, date: "2026-12-20", status: "Pagado" },
    { id: "e1", type: "stop", title: "Llegada", date: "2026-12-20" },
    { id: "g2", type: "expense", title: "Gasolina ficticia", amount: 100, date: "2026-12-21", status: "Pendiente" },
  ],
};

const TX = [
  { id: "t1", title: "Cena ficticia", type: "Gasto", amount: 50, date: "2026-12-20", tripId: "viaje-ficticio-1" },
  { id: "t2", title: "Sueldo ficticio", type: "Ingreso", amount: 2000, date: "2026-12-01", tripId: "viaje-ficticio-1" },
  { id: "t3", title: "Compra ficticia", type: "Gasto", amount: 30, date: "2026-12-05" },
  { id: "t4", title: "Otro viaje ficticio", type: "Gasto", amount: 999, date: "2026-12-20", tripId: "viaje-ficticio-2" },
];

test("expone VERSION y las funciones puras, y el objeto está congelado", () => {
  assert.equal(MiDiaTrips96.VERSION, 1);
  for (const fn of ["tripBudgetSummary", "nextTrip", "daysUntil", "countdownText", "tripCountdownCardHtml", "tripCountdownHomeCard", "tripBudgetHtml", "configure"]) {
    assert.equal(typeof MiDiaTrips96[fn], "function");
  }
  assert.ok(Object.isFrozen(MiDiaTrips96));
});

test("presupuesto gastado a medias: planItems + movimientos vinculados", () => {
  // PlanItems: 400 + 100 = 500. Vinculados: 50. Ingreso, sin tripId
  // y de otro viaje no cuentan. Gastado 550 de 1000.
  const s = MiDiaTrips96.tripBudgetSummary(TRIP, TX);
  assert.equal(s.budget, 1000);
  assert.equal(s.spent, 550);
  assert.equal(s.remaining, 450);
  assert.equal(s.pct, 55);
  assert.equal(s.planExpenses, 2);
  assert.equal(s.linkedExpenses, 1);
  assert.equal(s.totalExpenses, 3);
});

test("presupuesto superado: restante negativo y porcentaje mayor de 100", () => {
  const trip = { ...TRIP, budget: 500, planItems: [{ id: "g1", type: "expense", title: "Hotel ficticio", amount: 600 }] };
  const s = MiDiaTrips96.tripBudgetSummary(trip, []);
  assert.equal(s.spent, 600);
  assert.equal(s.remaining, -100);
  assert.equal(s.pct, 120);
});

test("presupuesto exacto y sin gastos", () => {
  const exact = MiDiaTrips96.tripBudgetSummary({ ...TRIP, budget: 500, planItems: [{ id: "g1", type: "expense", title: "Hotel ficticio", amount: 500 }] }, []);
  assert.deepEqual([exact.spent, exact.remaining, exact.pct], [500, 0, 100]);
  const empty = MiDiaTrips96.tripBudgetSummary({ ...TRIP, budget: 800, planItems: [] }, []);
  assert.deepEqual([empty.spent, empty.remaining, empty.pct], [0, 800, 0]);
});

test("sin presupuesto: pct es null y el restante es el gastado en negativo", () => {
  const s = MiDiaTrips96.tripBudgetSummary({ id: "v2", kind: "Viaje", planItems: [{ id: "g1", type: "expense", title: "Hotel ficticio", amount: 120 }] }, []);
  assert.equal(s.budget, 0);
  assert.equal(s.spent, 120);
  assert.equal(s.remaining, -120);
  assert.equal(s.pct, null);
});

test("ignora importes no válidos, etapas y proyectos sin id", () => {
  const trip = {
    id: "v3", kind: "Viaje", budget: 100,
    planItems: [
      { id: "g1", type: "expense", title: "Válido", amount: 40 },
      { id: "g2", type: "expense", title: "Texto", amount: "mucho" },
      { id: "g3", type: "expense", title: "Negativo", amount: -20 },
      { id: "g4", type: "expense", title: "Cero", amount: 0 },
      { id: "s1", type: "stop", title: "Etapa", amount: 500 },
    ],
  };
  const s = MiDiaTrips96.tripBudgetSummary(trip, [{ id: "t1", type: "Gasto", amount: 10, tripId: "v3" }]);
  assert.equal(s.spent, 50);
  assert.equal(s.planExpenses, 1);
  assert.equal(s.linkedExpenses, 1);
  assert.deepEqual(MiDiaTrips96.tripBudgetSummary(null, TX), {
    budget: 0, spent: 0, remaining: 0, pct: null, planExpenses: 0, linkedExpenses: 0, totalExpenses: 0,
  });
});

test("no modifica los datos recibidos", () => {
  const before = JSON.stringify([TRIP, TX]);
  MiDiaTrips96.tripBudgetSummary(TRIP, TX);
  assert.equal(JSON.stringify([TRIP, TX]), before);
});

const PROJECTS = [
  { id: "p1", title: "Viaje lejano", kind: "Viaje", status: "Idea", start: "2027-01-15" },
  { id: "p2", title: "Viaje cercano", kind: "Viaje", status: "Planificación", start: "2026-12-20" },
  { id: "p3", title: "Viaje de hoy", kind: "Viaje", status: "Planificación", start: "2026-12-10" },
  { id: "p4", title: "Viaje cancelado", kind: "Viaje", status: "Cancelado", start: "2026-12-11" },
  { id: "p5", title: "Viaje pasado", kind: "Viaje", status: "Completado", start: "2026-12-01" },
  { id: "p6", title: "Proyecto de trabajo", kind: "Proyecto de trabajo", status: "En curso", start: "2026-12-11" },
  { id: "p7", title: "Viaje sin fecha", kind: "Viaje", status: "Idea" },
  { id: "p8", title: "Viaje con fecha imposible", kind: "Viaje", status: "Idea", start: "2026-02-30" },
];

test("nextTrip devuelve el viaje futuro más cercano, incluido hoy", () => {
  const next = MiDiaTrips96.nextTrip(PROJECTS, "2026-12-10");
  assert.equal(next.id, "p3"); // hoy, 2026-12-10
  const next2 = MiDiaTrips96.nextTrip(PROJECTS, "2026-12-11");
  assert.equal(next2.id, "p2"); // el de hoy ya pasó; el siguiente es el del 20
});

test("nextTrip devuelve null sin viajes futuros", () => {
  assert.equal(MiDiaTrips96.nextTrip([], "2026-12-10"), null);
  assert.equal(MiDiaTrips96.nextTrip([{ id: "x", kind: "Viaje", start: "2026-01-01" }], "2026-12-10"), null);
  assert.equal(MiDiaTrips96.nextTrip([{ id: "x", kind: "Viaje", status: "Cancelado", start: "2026-12-20" }], "2026-12-10"), null);
  assert.equal(MiDiaTrips96.nextTrip(null, "2026-12-10"), null);
});

test("daysUntil: hoy es 0, mañana es 1, y acepta fecha con hora", () => {
  assert.equal(MiDiaTrips96.daysUntil("2026-12-10", "2026-12-10"), 0);
  assert.equal(MiDiaTrips96.daysUntil("2026-12-11", "2026-12-10"), 1);
  assert.equal(MiDiaTrips96.daysUntil("2026-12-20", "2026-12-10"), 10);
  assert.equal(MiDiaTrips96.daysUntil("2026-12-09", "2026-12-10"), -1);
  assert.equal(MiDiaTrips96.daysUntil("2026-12-20T08:30:00", "2026-12-10"), 10);
  assert.equal(MiDiaTrips96.daysUntil("no-es-una-fecha", "2026-12-10"), null);
  assert.equal(MiDiaTrips96.daysUntil("2026-02-30", "2026-12-10"), null);
});

test("countdownText: hoy, mañana y X días", () => {
  assert.equal(MiDiaTrips96.countdownText({ title: "Viaje ficticio", start: "2026-12-10" }, "2026-12-10"), "¡Hoy empieza Viaje ficticio!");
  assert.equal(MiDiaTrips96.countdownText({ title: "Viaje ficticio", start: "2026-12-11" }, "2026-12-10"), "Mañana empieza Viaje ficticio");
  assert.equal(MiDiaTrips96.countdownText({ title: "Viaje ficticio", start: "2026-12-20" }, "2026-12-10"), "Faltan 10 días para Viaje ficticio");
  assert.equal(MiDiaTrips96.countdownText({ title: "Viaje ficticio", start: "2026-12-09" }, "2026-12-10"), "");
  assert.equal(MiDiaTrips96.countdownText(null, "2026-12-10"), "");
});

test("tripCountdownCardHtml: en 10 días, mañana, hoy y nada sin viaje", () => {
  const card = MiDiaTrips96.tripCountdownCardHtml({ id: "p2", title: "Viaje cercano", kind: "Viaje", start: "2026-12-20", end: "2026-12-27", place: "Costa ficticia" }, "2026-12-10");
  assert.match(card, /Faltan 10 días para Viaje cercano/);
  assert.match(card, /Costa ficticia/);
  assert.match(card, /data-go="projects"/);
  assert.match(MiDiaTrips96.tripCountdownCardHtml({ title: "Viaje ficticio", start: "2026-12-11" }, "2026-12-10"), /Mañana empieza Viaje ficticio/);
  assert.match(MiDiaTrips96.tripCountdownCardHtml({ title: "Viaje ficticio", start: "2026-12-10" }, "2026-12-10"), /¡Hoy empieza Viaje ficticio!/);
  assert.equal(MiDiaTrips96.tripCountdownCardHtml(null, "2026-12-10"), "");
  assert.equal(MiDiaTrips96.tripCountdownCardHtml({ title: "Viaje pasado", start: "2026-12-01" }, "2026-12-10"), "");
});

test("tripCountdownHomeCard usa nextTrip y devuelve vacío sin viajes", () => {
  assert.match(MiDiaTrips96.tripCountdownHomeCard(PROJECTS, "2026-12-10"), /¡Hoy empieza Viaje de hoy!/);
  assert.equal(MiDiaTrips96.tripCountdownHomeCard([], "2026-12-10"), "");
});

test("la tarjeta escapa el título para no inyectar HTML", () => {
  const card = MiDiaTrips96.tripCountdownCardHtml({ title: "<script>alert(1)</script>", start: "2026-12-20" }, "2026-12-10");
  assert.doesNotMatch(card, /<script>alert/);
  assert.match(card, /&lt;script&gt;/);
});

test("tripBudgetHtml muestra presupuesto, gastado y disponible, con barra", () => {
  const html = MiDiaTrips96.tripBudgetHtml(TRIP, TX);
  assert.match(html, /1000\.00 €/);
  assert.match(html, /550\.00 €/);
  assert.match(html, /450\.00 €/);
  assert.match(html, /width:55%/);
  assert.match(html, /1 movimiento de Gastos vinculado/);
  // Superado: barra limitada al 100 % y aviso visible.
  const over = MiDiaTrips96.tripBudgetHtml({ ...TRIP, budget: 500, planItems: [{ id: "g1", type: "expense", title: "Hotel ficticio", amount: 600 }] }, []);
  assert.match(over, /width:100%/);
  assert.match(over, /Te has pasado del presupuesto/);
  assert.match(over, /negative/);
  // Sin presupuesto ni gastos: nada.
  assert.equal(MiDiaTrips96.tripBudgetHtml({ id: "v9", kind: "Viaje", planItems: [] }, []), "");
  // Con gastos pero sin presupuesto: lo muestra y pide fijar presupuesto.
  assert.match(MiDiaTrips96.tripBudgetHtml({ id: "v9", kind: "Viaje", planItems: [{ id: "g1", type: "expense", title: "Hotel ficticio", amount: 120 }] }, []), /Sin presupuesto/);
});
