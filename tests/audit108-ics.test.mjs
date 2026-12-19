/* Auditoría 4 · test.109: .ics válido y repeticiones.
   - DTEND siempre posterior a DTSTART, también con la endDate
     precargada en el pasado al crear un evento futuro (hallazgo 1
     de navegador-nucleo.md) y cruzando medianoche.
   - La repetición viaja como RRULE (diaria/semanal/mensual/anual,
     UNTIL si existe); la mensual de día 31 es BYMONTHDAY=-1 (exacta)
     y la de 29/30 se exporta como ocurrencias acotadas de un año
     declaradas en DESCRIPTION, porque RRULE no puede expresar el
     recorte «30 ene -> 28 feb -> 30 mar» de la app.
   Datos ficticios, sin red. */
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis.window || {};
await import("../reminders.js");
const R = globalThis.window.MiDiaReminders;

const item = (extra = {}) => ({
  uid: "event-ficticio@mi-dia", kind: "event", title: "Evento ficticio",
  date: "2026-12-20", endDate: "", startTime: "10:30", endTime: "11:30",
  place: "", notes: "", reminderAt: "", repeat: "", repeatUntil: "",
  repeatAnchorDay: "", utcStart: "", durationMinutes: 0, ...extra
});
const lines = (ics) => ics.replace(/\r\n /g, "").split("\r\n");
const prop = (ics, name) => lines(ics).find((l) => l.startsWith(name));
const unfolded = (ics) => ics.replace(/\r\n /g, "");

test("evento futuro con endDate precargada = hoy: DTEND ya no es anterior a DTSTART", () => {
  const ics = R.buildIcs([item({ endDate: "2026-12-19" })], { alarmMinutes: 60 });
  assert.equal(prop(ics, "DTSTART"), "DTSTART;TZID=Europe/Madrid:20261220T103000");
  assert.equal(prop(ics, "DTEND"), "DTEND;TZID=Europe/Madrid:20261220T113000");
});

test("DTEND siempre posterior: barrido de combinaciones fecha/hora/fin", () => {
  const combos = [
    { endDate: "2026-12-19" },                       // fin precargado en el pasado
    { endDate: "2026-12-20", endTime: "10:30" },     // fin = inicio el mismo día
    { endDate: "2026-12-20", endTime: "09:00" },     // fin antes que inicio, mismo día
    { endDate: "", endTime: "01:00", startTime: "23:00" }, // cruza medianoche
    { endDate: "", endTime: "" },                    // sin hora de fin
    { endDate: "", endTime: "", durationMinutes: 45 },
    { endDate: "2026-12-23", endTime: "09:00" },     // varios días
    { endDate: "no-es-fecha", endTime: "25:99" },    // datos corruptos
    { startTime: "", endTime: "", endDate: "2026-12-19" }, // todo el día, fin pasado
    { startTime: "", endTime: "", endDate: "2026-12-22" }  // todo el día, varios días
  ];
  for (const extra of combos) {
    const ics = R.buildIcs([item(extra)], {});
    const start = prop(ics, "DTSTART").split(":").at(-1);
    const end = prop(ics, "DTEND").split(":").at(-1);
    assert.ok(end > start, JSON.stringify(extra) + " -> " + start + " / " + end);
  }
});

test("cruce de medianoche y sin hora de fin tienen la duración esperada", () => {
  const night = R.buildIcs([item({ startTime: "23:00", endTime: "01:00" })], {});
  assert.equal(prop(night, "DTEND"), "DTEND;TZID=Europe/Madrid:20261221T010000");
  const noEnd = R.buildIcs([item({ endTime: "" })], {});
  assert.equal(prop(noEnd, "DTEND"), "DTEND;TZID=Europe/Madrid:20261220T113000", "Una hora por defecto");
  const lesson = R.buildIcs([item({ kind: "lesson", endTime: "", durationMinutes: 90 })], {});
  assert.equal(prop(lesson, "DTEND"), "DTEND;TZID=Europe/Madrid:20261220T120000");
  const allDay = R.buildIcs([item({ startTime: "", endTime: "", endDate: "2026-12-19" })], {});
  assert.equal(prop(allDay, "DTSTART"), "DTSTART;VALUE=DATE:20261220");
  assert.equal(prop(allDay, "DTEND"), "DTEND;VALUE=DATE:20261221", "DTEND exclusivo, día siguiente");
});

test("RRULE diaria/semanal/anual y UNTIL en UTC cuando DTSTART lleva TZID", () => {
  assert.equal(prop(R.buildIcs([item({ repeat: "Diaria" })], {}), "RRULE"), "RRULE:FREQ=DAILY");
  assert.equal(prop(R.buildIcs([item({ repeat: "Semanal" })], {}), "RRULE"), "RRULE:FREQ=WEEKLY");
  assert.equal(prop(R.buildIcs([item({ repeat: "Anual" })], {}), "RRULE"), "RRULE:FREQ=YEARLY");
  const until = R.buildIcs([item({ repeat: "Semanal", repeatUntil: "2027-02-28" })], {});
  /* Fin del 28-02-2027 en Madrid (UTC+1) expresado en UTC. */
  assert.equal(prop(until, "RRULE"), "RRULE:FREQ=WEEKLY;UNTIL=20270228T225959Z");
  assert.match(unfolded(until), /Se repite cada semana hasta el/);
  const allDay = R.buildIcs([item({ startTime: "", endTime: "", repeat: "Diaria", repeatUntil: "2027-01-31" })], {});
  assert.equal(prop(allDay, "RRULE"), "RRULE:FREQ=DAILY;UNTIL=20270131");
});

test("mensual: ancla ≤28 BYMONTHDAY, ancla 31 último día (equivalencia exacta)", () => {
  const d15 = R.buildIcs([item({ date: "2027-01-15", repeat: "Mensual" })], {});
  assert.equal(prop(d15, "RRULE"), "RRULE:FREQ=MONTHLY;BYMONTHDAY=15");
  const d31 = R.buildIcs([item({ date: "2027-01-31", repeat: "Mensual" })], {});
  assert.equal(prop(d31, "RRULE"), "RRULE:FREQ=MONTHLY;BYMONTHDAY=-1");
  assert.match(unfolded(d31), /Se repite cada mes el último día/);
  /* Origen recortado (28 feb) con ancla guardada 31: sigue último día. */
  const clamped = R.buildIcs([item({ date: "2027-02-28", repeat: "Mensual", repeatAnchorDay: 31 })], {});
  assert.equal(prop(clamped, "RRULE"), "RRULE:FREQ=MONTHLY;BYMONTHDAY=-1");
});

test("mensual 29/30: ocurrencias acotadas con recorte, declaradas, sin RRULE engañoso", () => {
  const ics = R.buildIcs([item({ date: "2027-01-30", startTime: "09:00", endTime: "10:00", repeat: "Mensual" })], {});
  assert.equal(prop(ics, "RRULE"), undefined);
  assert.equal(prop(ics, "DTSTART"), "DTSTART;TZID=Europe/Madrid:20270130T090000");
  const rdate = prop(ics, "RDATE");
  assert.match(rdate, /^RDATE;TZID=Europe\/Madrid:/);
  assert.match(rdate, /20270228T090000/, "Febrero recorta al 28");
  assert.match(rdate, /20270330T090000/, "Marzo vuelve al 30 (ancla)");
  assert.match(rdate, /20270430T090000/);
  assert.doesNotMatch(rdate, /20270531/, "Mayo es el 30, no el último día");
  assert.match(unfolded(ics), /Apple Calendar no puede expresar ese recorte/);
  assert.match(unfolded(ics), /vuelve a exportar desde Mi Todo para extenderlas/);
  const dates = R._test.boundedMonthlyDates(item({ date: "2027-01-30", repeat: "Mensual" }));
  assert.ok(dates.length >= 12 && dates.length <= 14, "Un año de ocurrencias: " + dates.length);
  assert.equal(dates[0], "2027-01-30");
  /* Con repeatUntil, las ocurrencias se acotan a esa fecha. */
  const bounded = R._test.boundedMonthlyDates(item({ date: "2027-01-30", repeat: "Mensual", repeatUntil: "2027-04-15" }));
  assert.deepEqual(bounded, ["2027-01-30", "2027-02-28", "2027-03-30"]);
});

test("repetición desconocida o ya terminada: una ocurrencia y declaración, nada silencioso", () => {
  const unknown = R.buildIcs([item({ repeat: "Cada luna llena" })], {});
  assert.equal(prop(unknown, "RRULE"), undefined);
  assert.match(unfolded(unknown), /Repetición «Cada luna llena» no exportable/);
  const ended = R.buildIcs([item({ repeat: "Semanal", repeatUntil: "2026-12-01" })], {});
  assert.equal(prop(ended, "RRULE"), undefined);
  assert.match(unfolded(ended), /terminaba el/);
  const none = R.buildIcs([item({ repeat: "No se repite" })], {});
  assert.equal(prop(none, "RRULE"), undefined);
  assert.doesNotMatch(unfolded(none), /Se repite/);
});

test("collectItems: la repetición empezada antes del periodo no desaparece", () => {
  const data = { events: [
    { id: "sem", title: "Semanal ficticio", date: "2026-12-01", time: "18:00", endTime: "19:00", repeat: "Semanal" },
    { id: "fin", title: "Terminada ficticia", date: "2026-11-01", time: "18:00", repeat: "Semanal", repeatUntil: "2026-12-10" },
    { id: "viejo", title: "Viejo ficticio", date: "2026-12-01", time: "18:00" }
  ] };
  const items = R.collectItems(data, { from: "2026-12-19", to: "2027-01-18" });
  assert.deepEqual(items.map((i) => i.title), ["Semanal ficticio"]);
  const ics = R.buildIcs(items, {});
  assert.equal(prop(ics, "RRULE"), "RRULE:FREQ=WEEKLY");
});

test("collectItems: tarea repetida origen + ocurrencia generada no duplica la serie", () => {
  const data = { tasks: [
    { id: "t1", title: "Regar ficticio", date: "2026-12-17", repeat: "Diaria" },
    { id: "rec-t1-2026-12-19", title: "Regar ficticio", date: "2026-12-19", repeat: "Diaria" },
    { id: "t2", title: "Otra ficticia", date: "2026-12-20" }
  ] };
  const items = R.collectItems(data, { from: "2026-12-19", to: "2027-01-18" });
  assert.deepEqual(items.map((i) => i.uid), ["task-rec-t1-2026-12-19@mi-dia", "task-t2@mi-dia"]);
  assert.equal(prop(R.buildIcs(items, {}), "RRULE"), "RRULE:FREQ=DAILY");
});
