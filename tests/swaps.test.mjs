import test from "node:test";
import assert from "node:assert/strict";

// swaps.js es un script clásico (IIFE) que expone window.MiDiaShiftSwaps.
globalThis.window = globalThis.window || {};
await import("../swaps.js");
const { MiDiaShiftSwaps } = globalThis.window;

// Datos totalmente ficticios, solo para probar las funciones puras.
const SWAPS = [
  { id: "w1", date: "2026-12-15", withWhom: "Lucía Ficticia", myShift: "Noche 22:00–08:00", theirShift: "Mañana 08:00–15:00", notes: "" },
  { id: "w2", date: "2026-12-12", withWhom: "Marco Inventado", myShift: "Tarde 15:00–22:00", theirShift: "Noche 22:00–08:00", notes: "Me lo devuelve la semana que viene" },
  { id: "w3", date: "2026-12-20", withWhom: "Sara Imaginaria", myShift: "Mañana 08:00–15:00", theirShift: "Tarde 15:00–22:00", notes: "" },
];

test("expone VERSION, mount y las funciones puras", () => {
  assert.equal(MiDiaShiftSwaps.VERSION, 1);
  assert.equal(typeof MiDiaShiftSwaps.mount, "function");
  assert.equal(typeof MiDiaShiftSwaps.sortSwaps, "function");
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
    { id: "bad", date: "sin-fecha", withWhom: "X", myShift: "A", theirShift: "B", notes: "" },
    ...SWAPS,
  ]);
  assert.deepEqual(sorted.map((s) => s.id), ["w2", "w1", "w3", "bad"]);
  assert.equal(JSON.stringify(SWAPS), before);
});

test("validateSwap: acepta un intercambio completo y limpia los espacios", () => {
  const ok = MiDiaShiftSwaps.validateSwap({
    date: "2026-12-15", withWhom: "  Lucía Ficticia ", myShift: "Noche 22:00–08:00", theirShift: "Mañana 08:00–15:00", notes: "  Gracias  ",
  });
  assert.deepEqual(ok, {
    date: "2026-12-15", withWhom: "Lucía Ficticia", myShift: "Noche 22:00–08:00", theirShift: "Mañana 08:00–15:00", notes: "Gracias",
  });
  // Las notas son opcionales.
  assert.equal(MiDiaShiftSwaps.validateSwap({ date: "2026-12-15", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana" }).notes, "");
});

test("validateSwap: rechaza fecha no válida, persona o turnos vacíos", () => {
  assert.equal(MiDiaShiftSwaps.validateSwap({ date: "", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana" }).error, "Elige una fecha válida para el intercambio.");
  assert.equal(MiDiaShiftSwaps.validateSwap({ date: "2026-02-30", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana" }).error, "Elige una fecha válida para el intercambio.");
  assert.equal(MiDiaShiftSwaps.validateSwap({ date: "2026-12-15", withWhom: "   ", myShift: "Noche", theirShift: "Mañana" }).error, "Escribe con quién haces el intercambio.");
  assert.equal(MiDiaShiftSwaps.validateSwap({ date: "2026-12-15", withWhom: "Lucía", myShift: "", theirShift: "Mañana" }).error, "Escribe tu turno (por ejemplo, Noche 22:00–08:00).");
  assert.equal(MiDiaShiftSwaps.validateSwap({ date: "2026-12-15", withWhom: "Lucía", myShift: "Noche", theirShift: "" }).error, "Escribe el turno de la otra persona.");
  assert.match(MiDiaShiftSwaps.validateSwap({ date: "2026-12-15", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana", notes: "x".repeat(501) }).error, /500 caracteres/);
});

test("upsertSwap: crear un intercambio nuevo", () => {
  const before = JSON.stringify(SWAPS);
  const next = MiDiaShiftSwaps.upsertSwap(SWAPS, {
    id: "w4", date: "2026-12-18", withWhom: "Pedro Ficticio", myShift: "Noche", theirShift: "Tarde", notes: "",
  });
  assert.equal(next.length, 4);
  assert.equal(next.find((s) => s.id === "w4").withWhom, "Pedro Ficticio");
  assert.equal(JSON.stringify(SWAPS), before);
});

test("upsertSwap: editar sustituye el mismo id sin duplicar", () => {
  const next = MiDiaShiftSwaps.upsertSwap(SWAPS, {
    id: "w2", date: "2026-12-13", withWhom: "Marco Inventado", myShift: "Tarde 15:00–22:00", theirShift: "Noche 22:00–08:00", notes: "Cambiada la fecha",
  });
  assert.equal(next.length, 3);
  assert.equal(next.find((s) => s.id === "w2").date, "2026-12-13");
  assert.equal(next.find((s) => s.id === "w2").notes, "Cambiada la fecha");
  // La lista ordenada refleja el cambio de fecha.
  assert.deepEqual(MiDiaShiftSwaps.sortSwaps(next).map((s) => s.id), ["w2", "w1", "w3"]);
});

test("upsertSwap: rechaza intercambios sin id, fecha válida, persona o turnos", () => {
  const base = { date: "2026-12-15", withWhom: "Lucía", myShift: "Noche", theirShift: "Mañana", notes: "" };
  assert.equal(MiDiaShiftSwaps.upsertSwap(SWAPS, { ...base, id: "" }).length, 3);
  assert.equal(MiDiaShiftSwaps.upsertSwap(SWAPS, { ...base, id: "x", date: "no-es-fecha" }).length, 3);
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
