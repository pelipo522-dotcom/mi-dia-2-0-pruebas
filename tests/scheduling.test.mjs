import test from "node:test";
import assert from "node:assert/strict";

// scheduling.js es un script clásico (IIFE) que expone window.MiDiaScheduling.
globalThis.window = globalThis.window || {};
await import("../scheduling.js");
const { MiDiaScheduling } = globalThis.window;

// Datos totalmente ficticios, solo para probar las funciones puras.
const DAILY = { id: "t-diaria", title: "Regar las plantas", date: "2026-12-08", repeat: "Diaria", done: false, priority: "Normal" };
const WEEKLY = { id: "t-semanal", title: "Revisar la compra", date: "2026-12-03", repeat: "Semanal", done: false, priority: "Normal" };
const MONTHLY = { id: "t-mensual", title: "Pagar la comunidad", date: "2026-11-10", repeat: "Mensual", done: false, priority: "Normal" };
const ONCE = { id: "t-unica", title: "Llamar al fontanero", date: "2026-12-01", repeat: "No se repite", done: false };

test("expone VERSION, REPEAT_VALUES y las funciones puras", () => {
  assert.equal(MiDiaScheduling.VERSION, 1);
  assert.deepEqual(MiDiaScheduling.REPEAT_VALUES, ["No se repite", "Diaria", "Semanal", "Mensual"]);
  assert.equal(typeof MiDiaScheduling.nextRepeatDate, "function");
  assert.equal(typeof MiDiaScheduling.generateRecurringTasks, "function");
  assert.equal(typeof MiDiaScheduling.habitsDueForReminder, "function");
  assert.equal(typeof MiDiaScheduling.markHabitsReminded, "function");
  assert.ok(Object.isFrozen(MiDiaScheduling));
});

test("nextRepeatDate avanza un día, una semana y un mes", () => {
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-12-08", "Diaria"), "2026-12-09");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-12-03", "Semanal"), "2026-12-10");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-11-10", "Mensual"), "2026-12-10");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-12-08", "No se repite"), "");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-02-30", "Diaria"), "");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-12-08", "Cada lunes"), "");
});

test("el avance mensual cae al último día del mes destino", () => {
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-01-31", "Mensual"), "2026-02-28");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-12-31", "Mensual"), "2027-01-31");
});

test("la tarea diaria genera la ocurrencia vigente (hoy) y no las intermedias", () => {
  // Origen 8 dic, hoy 10 dic: se salta el 9 y se crea solo el 10.
  const r = MiDiaScheduling.generateRecurringTasks([DAILY], "2026-12-10");
  assert.equal(r.created.length, 1);
  assert.equal(r.created[0].date, "2026-12-10");
  assert.equal(r.created[0].id, "rec-t-diaria-2026-12-10");
  assert.equal(r.created[0].title, "Regar las plantas");
  assert.equal(r.created[0].repeat, "Diaria");
  assert.equal(r.created[0].done, false);
  assert.equal(r.created[0].lastGenerated, "2026-12-10");
  assert.equal(r.tasks.length, 2);
  assert.equal(r.tasks[0].lastGenerated, "2026-12-10");
});

test("la tarea semanal y la mensual generan su ocurrencia cuando toca", () => {
  const r = MiDiaScheduling.generateRecurringTasks([WEEKLY, MONTHLY], "2026-12-10");
  assert.equal(r.created.length, 2);
  assert.deepEqual(r.created.map((x) => x.date), ["2026-12-10", "2026-12-10"]);
  assert.deepEqual(r.created.map((x) => x.id), ["rec-t-semanal-2026-12-10", "rec-t-mensual-2026-12-10"]);
});

test("no genera nada si la siguiente ocurrencia aún no ha llegado", () => {
  const r = MiDiaScheduling.generateRecurringTasks([DAILY], "2026-12-08");
  assert.equal(r.created.length, 0);
  assert.equal(r.tasks.length, 1);
  assert.equal(r.tasks[0].lastGenerated, undefined);
});

test("no genera nada para «No se repite», fechas futuras ni fechas no válidas", () => {
  const future = { id: "t-futura", title: "Tarea futura", date: "2026-12-20", repeat: "Diaria", done: false };
  const invalid = { id: "t-mala", title: "Tarea mala", date: "2026-02-30", repeat: "Diaria", done: false };
  const noDate = { id: "t-sin", title: "Tarea sin fecha", repeat: "Diaria", done: false };
  const r = MiDiaScheduling.generateRecurringTasks([ONCE, future, invalid, noDate], "2026-12-10");
  assert.equal(r.created.length, 0);
  assert.equal(r.tasks.length, 4);
});

test("es idempotente: una segunda llamada no duplica la ocurrencia", () => {
  const first = MiDiaScheduling.generateRecurringTasks([DAILY], "2026-12-10");
  assert.equal(first.created.length, 1);
  const second = MiDiaScheduling.generateRecurringTasks(first.tasks, "2026-12-10");
  assert.equal(second.created.length, 0);
  assert.equal(second.tasks.length, 2);
  const third = MiDiaScheduling.generateRecurringTasks(second.tasks, "2026-12-11");
  assert.equal(third.created.length, 1);
  assert.equal(third.created[0].date, "2026-12-11");
  assert.equal(third.tasks.length, 3);
});

test("no duplica la ocurrencia que ya creó app.js al completar la tarea", () => {
  // Al marcar la tarea hecha, app.js ya crea la del 10 dic. Al abrir
  // la app ese día no debe aparecer una segunda.
  const alreadyThere = { id: "otra-id", title: "Regar las plantas", date: "2026-12-10", repeat: "Diaria", done: false };
  const r = MiDiaScheduling.generateRecurringTasks([DAILY, alreadyThere], "2026-12-10");
  assert.equal(r.created.length, 0);
  assert.equal(r.tasks.length, 2);
  // Pero el marcador sí avanza, para no reintentarlo cada arranque.
  assert.equal(r.tasks[0].lastGenerated, "2026-12-10");
});

test("la ocurrencia hereda los datos, reinicia pasos y desplaza el recordatorio", () => {
  const task = {
    id: "t-rica", title: "Preparar la clase", date: "2026-12-08", repeat: "Diaria",
    done: true, priority: "Alta", category: "Trabajo", notes: "Tema 3",
    reminderAt: "2026-12-08T09:00:00.000Z", remindedAt: "2026-12-08T09:00:05.000Z",
    steps: [{ text: "Repasar apuntes", done: true }, { text: "Imprimir ejercicios", done: false }],
  };
  const r = MiDiaScheduling.generateRecurringTasks([task], "2026-12-10");
  assert.equal(r.created.length, 1);
  const next = r.created[0];
  assert.equal(next.done, false);
  assert.equal(next.priority, "Alta");
  assert.equal(next.category, "Trabajo");
  assert.equal(next.notes, "Tema 3");
  assert.equal(next.reminderAt, "2026-12-10T09:00:00.000Z");
  assert.equal(next.remindedAt, "");
  assert.deepEqual(next.steps, [
    { text: "Repasar apuntes", done: false },
    { text: "Imprimir ejercicios", done: false },
  ]);
});

test("no modifica la lista ni las tareas recibidas", () => {
  const input = [DAILY, WEEKLY];
  const before = JSON.stringify(input);
  MiDiaScheduling.generateRecurringTasks(input, "2026-12-10");
  assert.equal(JSON.stringify(input), before);
  assert.equal(input.length, 2);
});

test("con fecha de hoy con hora también genera", () => {
  const r = MiDiaScheduling.generateRecurringTasks([DAILY], "2026-12-10T08:30:00");
  assert.equal(r.created.length, 1);
  assert.equal(r.created[0].date, "2026-12-10");
});

// ---------- Recordatorios de hábitos ----------

const HABITS = [
  { id: "h-manana", title: "Meditar", frequency: "Diario", reminderHour: "07:30" },
  { id: "h-tarde", title: "Leer 20 minutos", frequency: "Diario", reminderHour: "20:00" },
  { id: "h-sin-hora", title: "Beber agua", frequency: "Diario" },
  { id: "h-mala", title: "Hábito con hora mala", frequency: "Diario", reminderHour: "25:99" },
];
const EMPTY_CHECKS = {};

test("avisa del hábito con hora pasada y pendiente", () => {
  const due = MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T08:00:00");
  assert.deepEqual(due.map((h) => h.id), ["h-manana"]);
});

test("no avisa antes de la hora ni de hábitos sin hora o con hora no válida", () => {
  const due = MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T07:00:00");
  assert.deepEqual(due, []);
});

test("no avisa del hábito ya marcado hoy", () => {
  const checks = { "h-manana": { "2026-12-10": true } };
  const due = MiDiaScheduling.habitsDueForReminder(HABITS, checks, "2026-12-10T08:00:00");
  assert.deepEqual(due, []);
});

test("no avisa dos veces el mismo día si ya se avisó", () => {
  const reminded = { "h-manana": "2026-12-10" };
  const due = MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T08:00:00", reminded);
  assert.deepEqual(due, []);
});

test("al cambiar de día vuelve a avisar (el marcador es por fecha)", () => {
  const remindedYesterday = { "h-manana": "2026-12-09" };
  const due = MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T08:00:00", remindedYesterday);
  assert.deepEqual(due.map((h) => h.id), ["h-manana"]);
  // Y si ayer se marcó, hoy vuelve a estar pendiente.
  const checksYesterday = { "h-manana": { "2026-12-09": true } };
  const due2 = MiDiaScheduling.habitsDueForReminder(HABITS, checksYesterday, "2026-12-10T08:00:00", remindedYesterday);
  assert.deepEqual(due2.map((h) => h.id), ["h-manana"]);
});

test("a la hora exacta ya toca avisar; un minuto antes no", () => {
  const dueExact = MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T07:30:00");
  assert.deepEqual(dueExact.map((h) => h.id), ["h-manana"]);
  const dueBefore = MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T07:29:00");
  assert.deepEqual(dueBefore, []);
});

test("sin el mapa de avisados no filtra por aviso (lo usa la tarjeta de Inicio)", () => {
  const reminded = { "h-manana": "2026-12-10" };
  const due = MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T08:00:00", reminded);
  assert.deepEqual(due, []);
  const forCard = MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T08:00:00");
  assert.deepEqual(forCard.map((h) => h.id), ["h-manana"]);
});

test("markHabitsReminded marca la fecha y no modifica el mapa recibido", () => {
  const before = { "h-manana": "2026-12-09" };
  const snapshot = JSON.stringify(before);
  const next = MiDiaScheduling.markHabitsReminded(before, [{ id: "h-manana" }, { id: "h-tarde" }], "2026-12-10T08:00:00");
  assert.deepEqual(next, { "h-manana": "2026-12-10", "h-tarde": "2026-12-10" });
  assert.equal(JSON.stringify(before), snapshot);
  const byId = MiDiaScheduling.markHabitsReminded({}, ["h-manana"], "2026-12-10");
  assert.deepEqual(byId, { "h-manana": "2026-12-10" });
});

test("las funciones de hábitos no modifican los datos recibidos", () => {
  const habitsBefore = JSON.stringify(HABITS);
  MiDiaScheduling.habitsDueForReminder(HABITS, EMPTY_CHECKS, "2026-12-10T08:00:00");
  assert.equal(JSON.stringify(HABITS), habitsBefore);
});
