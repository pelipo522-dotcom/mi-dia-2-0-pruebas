import test from "node:test";
import assert from "node:assert/strict";

// swaps.js es un script clásico (IIFE) que expone window.MiDiaShiftSwaps.
globalThis.window = globalThis.window || {};
await import("../swaps.js");
const { MiDiaShiftSwaps } = globalThis.window;

// Datos totalmente ficticios, solo para probar las funciones puras.
// Registros con las dos fechas (punto 13): myDate = mi turno nuevo,
// theirDate = turno del compañero/a; date = alias de myDate.
const SWAPS = [
  { id: "w1", date: "2026-12-15", myDate: "2026-12-15", theirDate: "2026-12-18", withWhom: "Lucía Ficticia", myShift: "Noche 22:00–08:00", theirShift: "Mañana 08:00–15:00", notes: "" },
  { id: "w2", date: "2026-12-12", myDate: "2026-12-12", theirDate: "2026-12-12", withWhom: "Marco Inventado", myShift: "Tarde 15:00–22:00", theirShift: "Noche 22:00–08:00", notes: "Me lo devuelve la semana que viene" },
  { id: "w3", date: "2026-12-20", myDate: "2026-12-20", theirDate: "2026-12-22", withWhom: "Sara Imaginaria", myShift: "Mañana 08:00–15:00", theirShift: "Tarde 15:00–22:00", notes: "" },
];
// Registro antiguo, de antes del punto 13: una sola fecha.
const LEGACY = { id: "old1", date: "2026-12-10", withWhom: "Ana Antigua", myShift: "Noche", theirShift: "Mañana", notes: "De antes" };

test("expone VERSION, mount y las funciones puras", () => {
  assert.equal(MiDiaShiftSwaps.VERSION, 1);
  assert.equal(typeof MiDiaShiftSwaps.mount, "function");
  assert.equal(typeof MiDiaShiftSwaps.sortSwaps, "function");
  assert.equal(typeof MiDiaShiftSwaps.normalizeSwap, "function");
  assert.equal(typeof MiDiaShiftSwaps.validateSwap, "function");
  assert.equal(typeof MiDiaShiftSwaps.upsertSwap, "function");
  assert.equal(typeof MiDiaShiftSwaps.removeSwap, "function");
  assert.ok(Object.isFrozen(MiDiaShiftSwaps));
});

test("sortSwaps: por fecha ascendente, el próximo intercambio primero", () => {
  const sorted = MiDiaShiftSwaps.sortSwaps([SWAPS[0], SWAPS[2], SWAPS[1]]);
  assert.deepEqual(sorted.map((s) => s.id), ["w2", "w1", "w3"]);
});

test("sortSwaps: sin fecha válida, al final; no modifica la lista", () => {
  const before = JSON.stringify(SWAPS);
  const sorted = MiDiaShiftSwaps.sortSwaps([
    { id: "bad", date: "sin-fecha", myDate: "sin-fecha", theirDate: "sin-fecha", withWhom: "X", myShift: "A", theirShift: "B", notes: "" },
    ...SWAPS,
  ]);
  assert.deepEqual(sorted.map((s) => s.id), ["w2", "w1", "w3", "bad"]);
  assert.equal(JSON.stringify(SWAPS), before);
});

test("validateSwap: acepta un intercambio completo y limpia los espacios", () => {
  const ok = MiDiaShiftSwaps.validateSwap({
    myDate: "2026-12-15", theirDate: "2026-12-18", withWhom: "  Lucía Ficticia ", myShift: "Noche 22:00–08:00", theirShift: "Mañana 08:00–15:00", notes: "  Gracias  ",
  });
  assert.deepEqual(ok, {
    date: "2026-12-15", myDate: "2026-12-15", theirDate: "2026-12-18", withWhom: "Lucía Ficticia", myShift: "Noche 22:00–08:00", theirShift: "Mañana 08:00–15:00", notes: "Gracias",
  });
  // Las notas son opcionales y las dos fechas pueden coincidir.
  assert.equal(MiDiaShiftSwaps.validateSwap({ myDate: "2026-12-15", theirDate: "2026-12-15", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana" }).notes, "");
});

test("validateSwap: exige las dos fechas, con error visible si falta alguna", () => {
  const base = { myDate: "2026-12-15", theirDate: "2026-12-18", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana" };
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...base, myDate: "" }).error, "Elige la fecha de tu turno nuevo.");
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...base, myDate: "2026-02-30" }).error, "Elige la fecha de tu turno nuevo.");
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...base, theirDate: "" }).error, "Elige la fecha del turno de tu compañero/a.");
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...base, theirDate: "no-es-fecha" }).error, "Elige la fecha del turno de tu compañero/a.");
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...base, withWhom: "   " }).error, "Escribe con quién haces el intercambio.");
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...base, myShift: "" }).error, "Escribe tu turno (por ejemplo, Noche 22:00–08:00).");
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...base, theirShift: "" }).error, "Escribe el turno de la otra persona.");
  assert.match(MiDiaShiftSwaps.validateSwap({ ...base, notes: "x".repeat(501) }).error, /500 caracteres/);
});

test("validateSwap: una entrada antigua con solo `date` vale para los dos turnos", () => {
  const ok = MiDiaShiftSwaps.validateSwap({ date: "2026-12-15", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana" });
  assert.equal(ok.myDate, "2026-12-15");
  assert.equal(ok.theirDate, "2026-12-15");
  assert.equal(ok.date, "2026-12-15");
});

test("normalizeSwap: migra un registro antiguo sin perder datos", () => {
  const before = JSON.stringify(LEGACY);
  const migrated = MiDiaShiftSwaps.normalizeSwap(LEGACY);
  assert.equal(migrated.myDate, "2026-12-10");
  assert.equal(migrated.theirDate, "2026-12-10");
  assert.equal(migrated.date, "2026-12-10");
  assert.equal(migrated.withWhom, "Ana Antigua");
  assert.equal(migrated.notes, "De antes");
  assert.equal(JSON.stringify(LEGACY), before); // no modifica el original
  // Si solo falta una fecha, se completa con la conocida.
  assert.equal(MiDiaShiftSwaps.normalizeSwap({ id: "x", myDate: "2026-12-01" }).theirDate, "2026-12-01");
  assert.equal(MiDiaShiftSwaps.normalizeSwap({ id: "x", theirDate: "2026-12-02" }).myDate, "2026-12-02");
  // Sin ninguna fecha válida no se inventa ninguna.
  const none = MiDiaShiftSwaps.normalizeSwap({ id: "x", date: "sin-fecha" });
  assert.equal(none.myDate, "");
  assert.equal(none.theirDate, "");
});

test("upsertSwap: crear un intercambio nuevo", () => {
  const before = JSON.stringify(SWAPS);
  const next = MiDiaShiftSwaps.upsertSwap(SWAPS, {
    id: "w4", myDate: "2026-12-18", theirDate: "2026-12-21", withWhom: "Pedro Ficticio", myShift: "Noche", theirShift: "Tarde", notes: "",
  });
  assert.equal(next.length, 4);
  const created = next.find((s) => s.id === "w4");
  assert.equal(created.withWhom, "Pedro Ficticio");
  assert.equal(created.myDate, "2026-12-18");
  assert.equal(created.theirDate, "2026-12-21");
  assert.equal(created.date, "2026-12-18"); // alias de compatibilidad
  assert.equal(JSON.stringify(SWAPS), before);
});

test("upsertSwap: editar sustituye el mismo id sin duplicar", () => {
  const next = MiDiaShiftSwaps.upsertSwap(SWAPS, {
    id: "w2", myDate: "2026-12-13", theirDate: "2026-12-19", withWhom: "Marco Inventado", myShift: "Tarde 15:00–22:00", theirShift: "Noche 22:00–08:00", notes: "Cambiadas las fechas",
  });
  assert.equal(next.length, 3);
  assert.equal(next.find((s) => s.id === "w2").myDate, "2026-12-13");
  assert.equal(next.find((s) => s.id === "w2").theirDate, "2026-12-19");
  assert.equal(next.find((s) => s.id === "w2").date, "2026-12-13");
  assert.equal(next.find((s) => s.id === "w2").notes, "Cambiadas las fechas");
  // La lista ordenada refleja el cambio de fecha.
  assert.deepEqual(MiDiaShiftSwaps.sortSwaps(next).map((s) => s.id), ["w2", "w1", "w3"]);
});

test("upsertSwap: rechaza intercambios sin id, fecha válida, persona o turnos", () => {
  const base = { myDate: "2026-12-15", theirDate: "2026-12-18", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana", notes: "" };
  assert.equal(MiDiaShiftSwaps.upsertSwap(SWAPS, { ...base, id: "" }).length, 3);
  assert.equal(MiDiaShiftSwaps.upsertSwap(SWAPS, { ...base, id: "x", myDate: "no-es-fecha", theirDate: "no-es-fecha" }).length, 3);
  assert.equal(MiDiaShiftSwaps.upsertSwap(SWAPS, { ...base, id: "x", withWhom: "" }).length, 3);
  assert.equal(MiDiaShiftSwaps.upsertSwap(SWAPS, { ...base, id: "x", myShift: "" }).length, 3);
  assert.equal(MiDiaShiftSwaps.upsertSwap(SWAPS, { ...base, id: "x", theirShift: "" }).length, 3);
});

test("removeSwap: borra solo el intercambio indicado y no modifica la lista", () => {
  const before = JSON.stringify(SWAPS);
  const next = MiDiaShiftSwaps.removeSwap(SWAPS, "w1");
  assert.equal(next.length, 2);
  assert.equal(next.find((s) => s.id === "w1"), undefined);
  assert.equal(MiDiaShiftSwaps.removeSwap(SWAPS, "no-existe").length, 3);
  assert.equal(JSON.stringify(SWAPS), before);
});

test("upsertSwap: editar un registro antiguo lo deja ya con las dos fechas", () => {
  const next = MiDiaShiftSwaps.upsertSwap([LEGACY], {
    ...LEGACY, myDate: "2026-12-10", theirDate: "2026-12-14",
  });
  assert.equal(next.length, 1);
  assert.equal(next[0].myDate, "2026-12-10");
  assert.equal(next[0].theirDate, "2026-12-14");
  assert.equal(next[0].date, "2026-12-10");
  // Y guardar cualquier cosa migra de paso el resto de la lista.
  const withNew = MiDiaShiftSwaps.upsertSwap([LEGACY], {
    id: "w9", myDate: "2026-12-16", theirDate: "2026-12-17", withWhom: "Luis Nuevo", myShift: "Tarde", theirShift: "Noche", notes: "",
  });
  assert.equal(withNew.find((x) => x.id === "old1").theirDate, "2026-12-10");
});

test("sortSwaps: ordena por mi fecha y mezcla registros antiguos sin perderlos", () => {
  const sorted = MiDiaShiftSwaps.sortSwaps([...SWAPS, LEGACY]);
  assert.deepEqual(sorted.map((x) => x.id), ["old1", "w2", "w1", "w3"]);
  assert.equal(sorted[0].myDate, "2026-12-10");
  assert.equal(sorted[0].theirDate, "2026-12-10");
});

test("mount: el formulario pide las dos fechas y la lista muestra ambas", () => {
  const root = { innerHTML: "", classList: { add() {} }, addEventListener() {} };
  MiDiaShiftSwaps.mount(root, { items: [SWAPS[0], LEGACY], toast: () => {}, confirm: async () => true });
  assert.match(root.innerHTML, /Fecha de mi turno nuevo/);
  assert.match(root.innerHTML, /id="swMyDate" type="date"/);
  assert.match(root.innerHTML, /Fecha del turno de mi compañero\/a/);
  assert.match(root.innerHTML, /id="swTheirDate" type="date"/);
  assert.doesNotMatch(root.innerHTML, /id="swDate"/);
  // Ambas fechas visibles en la lista (formato ISO: sin dateText inyectado).
  assert.match(root.innerHTML, /Mi turno nuevo: 2026-12-15/);
  assert.match(root.innerHTML, /Turno de Lucía Ficticia: 2026-12-18/);
  // El registro antiguo se muestra con su fecha en los dos turnos.
  assert.match(root.innerHTML, /Mi turno nuevo: 2026-12-10/);
  assert.match(root.innerHTML, /Turno de Ana Antigua: 2026-12-10/);
});
