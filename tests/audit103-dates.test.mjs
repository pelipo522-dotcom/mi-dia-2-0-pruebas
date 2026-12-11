/* Pruebas de la línea C (fechas y repeticiones) de test.103 — B-25, B-30, B-10.
   Solo datos ficticios. B-25 se prueba con scheduling.js; B-30 y B-10
   extraen el bloque AUDIT103-DATES de app.js (como tests/audit101-core
   extrae el bloque PURE) y lo ejecutan en un contexto aislado. */
process.env.TZ = "Europe/Madrid";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const app = await read("app.js");

// scheduling.js es un script clásico (IIFE) que expone window.MiDiaScheduling.
globalThis.window = globalThis.window || {};
await import("../scheduling.js");
const { MiDiaScheduling } = globalThis.window;

/* Funciones puras de app.js: keyDate (línea suelta) + bloque AUDIT103-DATES. */
const block = app.match(/\/\* AUDIT103-DATES-START[\s\S]*?\*\/([\s\S]*?)\/\* AUDIT103-DATES-END \*\//);
assert.ok(block, "Falta el bloque AUDIT103-DATES en app.js");
const keyDateSrc = app.match(/function keyDate\(d\)\{[^\n]*\}/);
assert.ok(keyDateSrc, "Falta keyDate en app.js");
const ctx = {};
vm.runInNewContext(keyDateSrc[0] + "\n" + block[1], ctx);
const { addDaysKey, daysBetweenKeys, monthlyOccurrenceKey, eventCoversDate } = ctx;

/* ¿El proceso ve de verdad el cambio de hora? Si la zona no es Madrid,
   las aserciones exactas de DST se saltan; las de hora local siguen. */
const dstSpring = new Date("2026-03-28T12:00:00").getTimezoneOffset() !==
  new Date("2026-03-29T12:00:00").getTimezoneOffset();
const dstAutumn = new Date("2026-10-24T12:00:00").getTimezoneOffset() !==
  new Date("2026-10-25T12:00:00").getTimezoneOffset();
const localHour = (iso) => new Date(iso).getHours();

test("la zona horaria del test es Europe/Madrid y el 29-03-2026 dura 23 h", () => {
  const diff = new Date("2026-03-29T12:00:00") - new Date("2026-03-28T12:00:00");
  assert.equal(diff, 82800000, "sin DST la diferencia sería 86400000 y el test no probaría nada");
  const diffOct = new Date("2026-10-25T12:00:00") - new Date("2026-10-24T12:00:00");
  assert.equal(diffOct, 90000000, "el 25-10-2026 dura 25 h");
});

/* ---------- B-25: shiftIsoDateTime conserva la hora al cambiar la hora ---------- */

test("B-25 shiftIsoDateTime está exportado y desplaza días normales", () => {
  assert.equal(typeof MiDiaScheduling.shiftIsoDateTime, "function");
  assert.equal(MiDiaScheduling.shiftIsoDateTime("2026-12-08T09:00:00.000Z", 2), "2026-12-10T09:00:00.000Z");
  assert.equal(MiDiaScheduling.shiftIsoDateTime("2026-12-08T09:00:00.000Z", -1), "2026-12-07T09:00:00.000Z");
  assert.equal(MiDiaScheduling.shiftIsoDateTime("2026-12-08T09:00:00.000Z", 0), "2026-12-08T09:00:00.000Z");
  assert.equal(MiDiaScheduling.shiftIsoDateTime("", 1), "");
  assert.equal(MiDiaScheduling.shiftIsoDateTime("no-es-una-fecha", 1), "");
});

test("B-25 el recordatorio del 28-03-2026 09:00Z + 1 día sigue a las 10:00 locales (no 11:00)", () => {
  const shifted = MiDiaScheduling.shiftIsoDateTime("2026-03-28T09:00:00.000Z", 1);
  // La hora local de pared se conserva en cualquier zona horaria.
  assert.equal(localHour(shifted), localHour("2026-03-28T09:00:00.000Z"));
  // Con DST de primavera, eso es 08:00Z (antes del arreglo: 09:00Z = 11:00 locales).
  if (dstSpring) assert.equal(shifted, "2026-03-29T08:00:00.000Z");
});

test("B-25 el recordatorio del 24-10-2026 09:00Z + 1 día conserva su hora local (cambio a invierno)", () => {
  const shifted = MiDiaScheduling.shiftIsoDateTime("2026-10-24T09:00:00.000Z", 1);
  assert.equal(localHour(shifted), localHour("2026-10-24T09:00:00.000Z"));
  if (dstAutumn) assert.equal(shifted, "2026-10-25T10:00:00.000Z");
});

test("B-25 la ocurrencia generada al cruzar el cambio de hora conserva la hora del recordatorio", () => {
  const task = {
    id: "t-yoga", title: "Clase de yoga", date: "2026-03-28", repeat: "Diaria",
    done: false, reminderAt: "2026-03-28T09:00:00.000Z",
  };
  const r = MiDiaScheduling.generateRecurringTasks([task], "2026-03-29");
  assert.equal(r.created.length, 1);
  assert.equal(r.created[0].date, "2026-03-29");
  assert.equal(localHour(r.created[0].reminderAt), localHour("2026-03-28T09:00:00.000Z"));
  if (dstSpring) assert.equal(r.created[0].reminderAt, "2026-03-29T08:00:00.000Z");
});

/* ---------- B-30: ventanas de 7/14 días por calendario local ---------- */

test("B-30 addDaysKey suma días de calendario, también al cruzar el cambio de hora", () => {
  assert.equal(addDaysKey("2026-03-28", 1), "2026-03-29");
  assert.equal(addDaysKey("2026-10-24", 1), "2026-10-25");
  assert.equal(addDaysKey("2026-10-24", 7), "2026-10-31");
  assert.equal(addDaysKey("2026-12-10", 7), "2026-12-17");
  assert.equal(addDaysKey("2026-01-31", 1), "2026-02-01");
  assert.equal(addDaysKey("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysKey("2026-03-29", -14), "2026-03-15");
  assert.equal(addDaysKey("2026-12-10", 0), "2026-12-10");
});

test("B-30 la ventana de 7 días no pierde un día en otoño (regresión)", () => {
  // Desde el 24-10-2026 a las 00:30 locales, sumar 7*86400000 ms cae en
  // el 30-10 (el 25-10 dura 25 h); por calendario el límite es el 31-10.
  if (!dstAutumn) return;
  const base = new Date(2026, 9, 24, 0, 30);
  const oldKey = keyDateForTest(new Date(base.getTime() + 7 * 86400000));
  assert.equal(oldKey, "2026-10-30", "la técnica vieja pierde el último día");
  assert.equal(addDaysKey("2026-10-24", 7), "2026-10-31");
});

test("B-30 daysBetweenKeys cuenta días enteros sin que el cambio de hora lo mueva", () => {
  assert.equal(daysBetweenKeys("2026-03-28", "2026-03-29"), 1);
  assert.equal(daysBetweenKeys("2026-10-24", "2026-10-25"), 1);
  assert.equal(daysBetweenKeys("2026-10-24", "2026-10-31"), 7);
  assert.equal(daysBetweenKeys("2026-12-10", "2026-12-10"), 0);
  assert.equal(daysBetweenKeys("2026-12-10", "2026-12-01"), -9);
});

test("B-30 los cuatro sitios usan addDaysKey y no la ventana en milisegundos", () => {
  assert.ok(app.includes("addDaysKey(today(),7)"), "generateShoppingList sigue con milisegundos");
  assert.ok(app.includes("addDaysKey(todayKey,7)"), "pantrySoon o el Asesor siguen con milisegundos");
  assert.ok(app.includes("addDaysKey(todayKey,-14)"), "el recuento de 14 días sigue con milisegundos");
  assert.ok(!app.includes('filter(d=>Date.now()-new Date(d+"T12:00:00").getTime()<=14*86400000)'),
    "queda la ventana de 14 días en milisegundos");
});

/* ---------- B-10: la repetición de eventos se expande ---------- */

test("B-10 sin repetición el evento cubre su día y su rango endDate, como antes", () => {
  const one = { title: "Cita", date: "2026-03-05", repeat: "No se repite" };
  assert.equal(eventCoversDate(one, "2026-03-05"), true);
  assert.equal(eventCoversDate(one, "2026-03-06"), false);
  assert.equal(eventCoversDate(one, "2026-03-04"), false);
  const trip = { title: "Vacaciones", date: "2026-03-02", endDate: "2026-03-04", repeat: "No se repite" };
  assert.equal(eventCoversDate(trip, "2026-03-03"), true);
  assert.equal(eventCoversDate(trip, "2026-03-04"), true);
  assert.equal(eventCoversDate(trip, "2026-03-05"), false);
  assert.equal(eventCoversDate(null, "2026-03-05"), false);
  assert.equal(eventCoversDate({}, "2026-03-05"), false);
});

test("B-10 repro del informe: «Clase de yoga» semanal aparece cada lunes", () => {
  const yoga = { title: "Clase de yoga", date: "2026-03-02", repeat: "Semanal" };
  assert.equal(eventCoversDate(yoga, "2026-03-02"), true);
  assert.equal(eventCoversDate(yoga, "2026-03-09"), true);
  assert.equal(eventCoversDate(yoga, "2026-03-16"), true);
  assert.equal(eventCoversDate(yoga, "2026-03-10"), false);
  assert.equal(eventCoversDate(yoga, "2026-03-01"), false);
});

test("B-10 la repetición diaria cubre todos los días desde el inicio", () => {
  const daily = { title: "Meditar", date: "2026-03-02", repeat: "Diaria" };
  assert.equal(eventCoversDate(daily, "2026-03-02"), true);
  assert.equal(eventCoversDate(daily, "2026-03-05"), true);
  assert.equal(eventCoversDate(daily, "2026-04-01"), true);
  assert.equal(eventCoversDate(daily, "2026-03-01"), false);
});

test("B-10 la repetición mensual conserva el día ancla (31 ene -> 28 feb -> 31 mar)", () => {
  assert.equal(monthlyOccurrenceKey(31, 2026, 2), "2026-02-28");
  assert.equal(monthlyOccurrenceKey(31, 2026, 3), "2026-03-31");
  assert.equal(monthlyOccurrenceKey(31, 2026, 4), "2026-04-30");
  const monthly = { title: "Pagar la comunidad", date: "2026-01-31", repeat: "Mensual" };
  assert.equal(eventCoversDate(monthly, "2026-01-31"), true);
  assert.equal(eventCoversDate(monthly, "2026-02-28"), true);
  assert.equal(eventCoversDate(monthly, "2026-03-31"), true);
  assert.equal(eventCoversDate(monthly, "2026-04-30"), true);
  assert.equal(eventCoversDate(monthly, "2026-03-28"), false);
  assert.equal(eventCoversDate(monthly, "2026-02-27"), false);
  const mid = { title: "Revisión", date: "2026-01-15", repeat: "Mensual" };
  assert.equal(eventCoversDate(mid, "2026-02-15"), true);
  assert.equal(eventCoversDate(mid, "2026-03-15"), true);
  assert.equal(eventCoversDate(mid, "2026-03-16"), false);
});

test("B-10 con endDate, la ocurrencia repetida cubre sus días de duración", () => {
  const twoDay = { title: "Taller", date: "2026-03-02", endDate: "2026-03-03", repeat: "Semanal" };
  assert.equal(eventCoversDate(twoDay, "2026-03-09"), true);
  assert.equal(eventCoversDate(twoDay, "2026-03-10"), true);
  assert.equal(eventCoversDate(twoDay, "2026-03-11"), false);
  const dailyLong = { title: "Curso", date: "2026-03-02", endDate: "2026-03-03", repeat: "Diaria" };
  assert.equal(eventCoversDate(dailyLong, "2026-03-05"), true);
});

test("B-10 un valor de repetición desconocido se comporta como «No se repite»", () => {
  const odd = { title: "Raro", date: "2026-03-02", endDate: "2026-03-03", repeat: "Cada lunes" };
  assert.equal(eventCoversDate(odd, "2026-03-03"), true);
  assert.equal(eventCoversDate(odd, "2026-03-09"), false);
});

/* keyDate del contexto vm, para la regresión B-30 (no exportada arriba). */
function keyDateForTest(d) {
  return d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0");
}
