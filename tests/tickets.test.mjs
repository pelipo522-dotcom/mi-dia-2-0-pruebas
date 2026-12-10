import test from "node:test";
import assert from "node:assert/strict";

/* tickets.js es un script clásico: se prepara un objeto window global
   antes de importarlo de forma dinámica, como hace la app en el
   navegador. Todos los datos de estas pruebas son ficticios. */
globalThis.window = globalThis.window || {};
await import("../tickets.js");

const { VERSION, mount, upcomingTickets, daysUntil } = window.MiDiaTickets;

/* Fecha de referencia ficticia para todas las pruebas. */
const HOY = "2027-03-10";

function entrada(event, date, extra) {
  return Object.assign(
    { id: "fict-" + event.replace(/\s+/g, "-").toLowerCase(), event, date, place: "Lugar de ejemplo", price: 10, code: "", notes: "" },
    extra || {}
  );
}

test("expone el contrato de integración: VERSION 1, mount y funciones puras", () => {
  assert.equal(VERSION, 1);
  assert.equal(typeof mount, "function");
  assert.equal(typeof upcomingTickets, "function");
  assert.equal(typeof daysUntil, "function");
});

test("daysUntil: hoy es 0, mañana es 1 y ayer es -1", () => {
  assert.equal(daysUntil("2027-03-10", HOY), 0);
  assert.equal(daysUntil("2027-03-11", HOY), 1);
  assert.equal(daysUntil("2027-03-09", HOY), -1);
});

test("daysUntil: cruza cambios de mes y de año", () => {
  assert.equal(daysUntil("2027-04-01", "2027-03-31"), 1);
  assert.equal(daysUntil("2028-01-01", "2027-12-31"), 1);
  assert.equal(daysUntil("2027-03-20", HOY), 10);
  assert.equal(daysUntil("2027-02-28", HOY), -10);
});

test("daysUntil: respeta los años bisiestos", () => {
  assert.equal(daysUntil("2028-02-29", "2028-02-28"), 1);
  assert.equal(daysUntil("2028-03-01", "2028-02-28"), 2);
});

test("daysUntil: devuelve null con fechas no válidas", () => {
  assert.equal(daysUntil("2027-02-30", HOY), null);
  assert.equal(daysUntil("2027-13-01", HOY), null);
  assert.equal(daysUntil("no-es-una-fecha", HOY), null);
  assert.equal(daysUntil("2027-03-10", "tampoco"), null);
  assert.equal(daysUntil("", HOY), null);
  assert.equal(daysUntil(null, HOY), null);
});

test("upcomingTickets: devuelve solo las próximas, ordenadas por fecha", () => {
  const items = [
    entrada("Concierto de ejemplo", "2027-03-20"),
    entrada("Obra de teatro ficticia", "2027-03-12"),
    entrada("Partido de ejemplo", "2027-03-10"),
    entrada("Festival pasado de ejemplo", "2027-03-01"),
  ];
  const out = upcomingTickets(items, HOY);
  assert.deepEqual(out.map((t) => t.event), [
    "Partido de ejemplo",
    "Obra de teatro ficticia",
    "Concierto de ejemplo",
  ]);
  assert.deepEqual(out.map((t) => t.days), [0, 2, 10]);
});

test("upcomingTickets: marca soon cuando faltan 7 días o menos", () => {
  const items = [
    entrada("Evento a 7 días", "2027-03-17"),
    entrada("Evento a 8 días", "2027-03-18"),
    entrada("Evento hoy", "2027-03-10"),
  ];
  const out = upcomingTickets(items, HOY);
  assert.deepEqual(out.map((t) => [t.event, t.days, t.soon]), [
    ["Evento hoy", 0, true],
    ["Evento a 7 días", 7, true],
    ["Evento a 8 días", 8, false],
  ]);
});

test("upcomingTickets: daysLeft coincide con days", () => {
  const out = upcomingTickets([entrada("Concierto de ejemplo", "2027-03-15")], HOY);
  assert.equal(out.length, 1);
  assert.equal(out[0].days, 5);
  assert.equal(out[0].daysLeft, 5);
  assert.equal(out[0].soon, true);
});

test("upcomingTickets: deja fuera las pasadas y las fechas no válidas", () => {
  const items = [
    entrada("Evento pasado", "2027-03-09"),
    entrada("Evento sin fecha válida", "2027-02-30"),
    entrada("Evento futuro", "2027-03-11"),
  ];
  const out = upcomingTickets(items, HOY);
  assert.equal(out.length, 1);
  assert.equal(out[0].event, "Evento futuro");
});

test("upcomingTickets: no modifica la lista original ni sus entradas", () => {
  const items = [
    entrada("Concierto de ejemplo", "2027-03-20"),
    entrada("Obra de teatro ficticia", "2027-03-12"),
  ];
  const before = JSON.stringify(items);
  const out = upcomingTickets(items, HOY);
  assert.equal(JSON.stringify(items), before);
  assert.equal(out[0].event, "Obra de teatro ficticia");
  assert.notEqual(out[0], items[1]);
});

test("upcomingTickets: lista vacía o sin entradas válidas devuelve vacío", () => {
  assert.deepEqual(upcomingTickets([], HOY), []);
  assert.deepEqual(upcomingTickets(null, HOY), []);
  assert.deepEqual(upcomingTickets([entrada("Solo pasado", "2027-01-01")], HOY), []);
});

test("upcomingTickets: conserva todos los campos de la entrada", () => {
  const item = entrada("Concierto de ejemplo", "2027-03-14", {
    place: "Teatro de ejemplo",
    price: 12.34,
    code: "ABC123",
    notes: "Nota ficticia",
  });
  const out = upcomingTickets([item], HOY);
  assert.equal(out[0].place, "Teatro de ejemplo");
  assert.equal(out[0].price, 12.34);
  assert.equal(out[0].code, "ABC123");
  assert.equal(out[0].notes, "Nota ficticia");
  assert.equal(out[0].id, item.id);
});
