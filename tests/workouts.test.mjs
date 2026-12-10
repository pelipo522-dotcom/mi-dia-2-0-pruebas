import test from "node:test";
import assert from "node:assert/strict";

// workouts.js es un script clásico (IIFE) que expone window.MiDiaWorkouts.
globalThis.window = globalThis.window || {};
await import("../workouts.js");
const { MiDiaWorkouts } = globalThis.window;

// Datos totalmente ficticios, solo para probar la función pura.
const ITEMS = [
  { id: "f1", date: "2026-12-10", type: "Fuerza", durationMin: 45, exercises: "Sentadilla 4x8", weight: 78.5 },
  { id: "f2", date: "2026-12-09", type: "Correr", durationMin: 30, exercises: "", weight: null },
  { id: "f3", date: "2026-12-04", type: "Fuerza", durationMin: 60, exercises: "Press banca 3x10", weight: 78 },
  { id: "f4", date: "2026-11-20", type: "Yoga", durationMin: 40, exercises: "", weight: null },
  { id: "f5", date: "2026-11-01", type: "Natación", durationMin: 50, exercises: "", weight: null },
];

test("expone VERSION, mount y workoutStats", () => {
  assert.equal(MiDiaWorkouts.VERSION, 1);
  assert.equal(typeof MiDiaWorkouts.mount, "function");
  assert.equal(typeof MiDiaWorkouts.workoutStats, "function");
  assert.ok(Object.isFrozen(MiDiaWorkouts));
});

test("cuenta sesiones y minutos de los últimos 7 y 30 días", () => {
  // Referencia: 2026-12-10. Semana: 04-10 dic (f1, f2, f3).
  // Mes: 11 nov-10 dic (f1, f2, f3, f4). f5 (1 nov) queda fuera.
  const s = MiDiaWorkouts.workoutStats(ITEMS, "2026-12-10");
  assert.deepEqual(s.week, { sessions: 3, minutes: 135 });
  assert.deepEqual(s.month, { sessions: 4, minutes: 175 });
  assert.equal(s.totalSessions, 5);
  assert.equal(s.totalMinutes, 225);
});

test("reparte los minutos por tipo solo en los últimos 30 días", () => {
  const s = MiDiaWorkouts.workoutStats(ITEMS, "2026-12-10");
  assert.deepEqual(s.byType, { Fuerza: 105, Correr: 30, Yoga: 40 });
});

test("con una lista vacía todo es cero", () => {
  assert.deepEqual(MiDiaWorkouts.workoutStats([], "2026-12-10"), {
    week: { sessions: 0, minutes: 0 },
    month: { sessions: 0, minutes: 0 },
    byType: {},
    totalSessions: 0,
    totalMinutes: 0,
  });
});

test("ignora fechas no válidas, futuras y duraciones no válidas", () => {
  const items = [
    { id: "x1", date: "2026-12-11", type: "Fuerza", durationMin: 60 }, // futura
    { id: "x2", date: "no-es-una-fecha", type: "Fuerza", durationMin: 60 },
    { id: "x3", date: "2026-02-30", type: "Fuerza", durationMin: 60 }, // día imposible
    { id: "x4", date: "2026-12-10", type: "Fuerza", durationMin: 0 },
    { id: "x5", date: "2026-12-10", type: "Fuerza", durationMin: -10 },
    { id: "x6", date: "2026-12-10", type: "Fuerza", durationMin: "mucho" },
    { id: "x7", date: "2026-12-10", type: "Cardio", durationMin: 20 },
  ];
  const s = MiDiaWorkouts.workoutStats(items, "2026-12-10");
  assert.deepEqual(s.week, { sessions: 1, minutes: 20 });
  assert.deepEqual(s.month, { sessions: 1, minutes: 20 });
  assert.deepEqual(s.byType, { Cardio: 20 });
  assert.equal(s.totalSessions, 1);
});

test("acepta una fecha de referencia con hora y no modifica los datos", () => {
  const before = JSON.stringify(ITEMS);
  const s = MiDiaWorkouts.workoutStats(ITEMS, "2026-12-10T08:30:00");
  assert.deepEqual(s.week, { sessions: 3, minutes: 135 });
  assert.equal(JSON.stringify(ITEMS), before);
});

test("los límites de 7 y 30 días son inclusivos", () => {
  const items = [
    { id: "b1", date: "2026-12-04", type: "Fuerza", durationMin: 10 }, // hace 6 días: dentro de la semana
    { id: "b2", date: "2026-12-03", type: "Fuerza", durationMin: 10 }, // hace 7 días: fuera de la semana, dentro del mes
    { id: "b3", date: "2026-11-11", type: "Fuerza", durationMin: 10 }, // hace 29 días: dentro del mes
    { id: "b4", date: "2026-11-10", type: "Fuerza", durationMin: 10 }, // hace 30 días: fuera del mes
  ];
  const s = MiDiaWorkouts.workoutStats(items, "2026-12-10");
  assert.deepEqual(s.week, { sessions: 1, minutes: 10 });
  assert.deepEqual(s.month, { sessions: 3, minutes: 30 });
  assert.equal(s.totalSessions, 4);
});

test("agrupa por tipo tal como viene escrito y admite tipos libres", () => {
  const items = [
    { id: "c1", date: "2026-12-10", type: "Otro", durationMin: 15 },
    { id: "c2", date: "2026-12-10", type: "Ciclismo", durationMin: 25 },
    { id: "c3", date: "2026-12-10", type: "", durationMin: 5 },
  ];
  const s = MiDiaWorkouts.workoutStats(items, "2026-12-10");
  assert.deepEqual(s.byType, { Otro: 20, Ciclismo: 25 });
});
