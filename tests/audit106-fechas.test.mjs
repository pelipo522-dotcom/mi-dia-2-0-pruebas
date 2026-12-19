import test from "node:test";
import assert from "node:assert/strict";

// Zona del dispositivo para estos tests: Madrid (CET/CEST). Debe fijarse
// antes de crear fechas para que la conversión UTC -> local sea la real.
process.env.TZ = "Europe/Madrid";

// Datos totalmente ficticios. Módulos clásicos (IIFE) sobre window.
globalThis.window = globalThis.window || {};
await import("../scheduling.js");
await import("../reminders.js");
await import("../news96.js");
await import("../year.js");
await import("../diary96.js");
const S = globalThis.window.MiDiaScheduling;
const R = globalThis.window.MiDiaReminders;
const N = globalThis.window.MiDiaNews96;
const Y = globalThis.window.MiDiaYear;
const D = globalThis.window.MiDiaDiary96;

/* ---------- ER-1 · Hábitos en hora local, no UTC ---------- */
const HABIT_8 = [{ id: "h1", title: "Hábito ficticio", reminderHour: "08:00" }];

test("ER-1 hábito 08:00 en invierno (CET): el ISO UTC de las 07:00Z ya es las 08:00 en Madrid", () => {
  // app.js pasaba new Date().toISOString() (UTC) y se leía como local:
  // el aviso saltaba a las 09:00. Ahora el ISO con Z se convierte.
  assert.equal(S.localDateTimeIso("2026-12-10T07:00:00.000Z"), "2026-12-10T08:00");
  assert.equal(S.habitsDueForReminder(HABIT_8, {}, "2026-12-10T07:00:00.000Z", {}).length, 1);
  assert.equal(S.habitsDueForReminder(HABIT_8, {}, "2026-12-10T06:59:00.000Z", {}).length, 0);
});

test("ER-1 hábito 08:00 en verano (CEST): las 06:00Z ya son las 08:00 en Madrid", () => {
  assert.equal(S.localDateTimeIso("2026-07-10T06:00:00.000Z"), "2026-07-10T08:00");
  assert.equal(S.habitsDueForReminder(HABIT_8, {}, "2026-07-10T06:00:00.000Z", {}).length, 1);
  assert.equal(S.habitsDueForReminder(HABIT_8, {}, "2026-07-10T05:59:00.000Z", {}).length, 0);
});

test("ER-1 de madrugada el día es el local, no el UTC de ayer", () => {
  // 2026-12-10 00:30 en Madrid = 2026-12-09 23:30Z. Hábito de las 00:15
  // marcado ayer (día local 9) pero no hoy (día local 10): debe avisar.
  const habit = [{ id: "h2", title: "Madrugador ficticio", reminderHour: "00:15" }];
  const checks = { h2: { "2026-12-09": true } };
  assert.equal(S.localDateTimeIso("2026-12-09T23:30:00.000Z"), "2026-12-10T00:30");
  assert.equal(S.habitsDueForReminder(habit, checks, "2026-12-09T23:30:00.000Z", {}).length, 1);
  // Y si ya se avisó hoy (día local), no repite aunque en UTC sea ayer.
  assert.equal(
    S.habitsDueForReminder(habit, {}, "2026-12-09T23:30:00.000Z", { h2: "2026-12-10" }).length, 0);
});

test("ER-1 el ISO local sin zona se sigue tomando tal cual (compatibilidad)", () => {
  assert.equal(S.habitsDueForReminder(HABIT_8, {}, "2026-12-10T08:00:00", {}).length, 1);
  assert.equal(S.habitsDueForReminder(HABIT_8, {}, "2026-12-10T07:59:00", {}).length, 0);
});

/* ---------- ER-3 · Festivos calculados por año ---------- */
test("ER-3 diciembre de 2026 tiene sus festivos (antes: «no hay festivos»)", () => {
  const dec = Y.holidayMonthInfo(2026, 11);
  const dates = dec.holidays.map((h) => h.date);
  assert.ok(dates.includes("2026-12-08"), "Inmaculada");
  assert.ok(dates.includes("2026-12-25"), "Navidad");
  // 6 dic 2026 es domingo: se traslada al lunes 7.
  assert.ok(dates.includes("2026-12-07"), "Constitución trasladada al lunes");
  assert.match(dec.holidays.find((h) => h.date === "2026-12-07").name, /Constitución \(trasladado\)/);
  assert.deepEqual(Y.holidaysOn("2026-12-25").map((h) => h.name), ["Navidad"]);
});

test("ER-3 2027 calculado coincide con la lista contrastada que traía la app", () => {
  const list = Y.holidaysForYear(2027);
  assert.deepEqual(list.map((h) => h.date), [
    "2027-01-01", "2027-01-06", "2027-03-01", "2027-03-25", "2027-03-26",
    "2027-05-01", "2027-06-11", "2027-08-16", "2027-10-12", "2027-10-19",
    "2027-11-01", "2027-12-06", "2027-12-08", "2027-12-25",
  ]);
  assert.equal(Y.holidayInfo(2027).verified, true);
  assert.match(list.find((h) => h.date === "2027-08-16").name, /Asunción de la Virgen \(trasladada\)/);
});

test("ER-3 2028 también tiene festivos, con Semana Santa calculada", () => {
  assert.equal(Y.easterSunday(2028), "2028-04-16");
  assert.equal(Y.easterSunday(2026), "2026-04-05");
  const list = Y.holidaysForYear(2028);
  const byDate = Object.fromEntries(list.map((h) => [h.date, h.name]));
  assert.equal(byDate["2028-04-13"], "Jueves Santo");
  assert.equal(byDate["2028-04-14"], "Viernes Santo");
  assert.equal(byDate["2028-02-28"], "Día de Andalucía");
  assert.equal(byDate["2028-12-25"], "Navidad");
  // Sin inventar fiestas locales de Marbella para 2028, y declarado.
  assert.ok(!list.some((h) => h.scope === "Marbella"));
  const info = Y.holidayInfo(2028);
  assert.equal(info.verified, false);
  assert.match(info.note, /calculados para 2028/);
  assert.match(info.note, /solo 2027 está contrastado/);
});

test("ER-3 un mes sin festivos calculados no afirma que no haya festivos", () => {
  const sep = Y.holidayMonthInfo(2028, 8); // septiembre
  assert.equal(sep.holidays.length, 0);
  assert.match(sep.emptyMessage, /No hay festivos calculados en este mes/);
  assert.match(sep.emptyMessage, /fiestas locales de Marbella/);
  assert.doesNotMatch(sep.emptyMessage, /^No hay festivos oficiales en este mes\.$/);
  const bad = Y.holidayInfo("no-es-un-año");
  assert.equal(bad.calculated, false);
  assert.match(bad.note, /eso no significa que no los haya/);
});

/* ---------- ER-4 · Tarea mensual con ancla ---------- */
test("ER-4 mensual 31 ene -> 28 feb -> 31 mar con ancla", () => {
  assert.equal(S.nextRepeatDate("2027-01-31", "Mensual", 31), "2027-02-28");
  assert.equal(S.nextRepeatDate("2027-02-28", "Mensual", 31), "2027-03-31");
  assert.equal(S.nextRepeatDate("2027-03-31", "Mensual", 31), "2027-04-30");
  assert.equal(S.nextRepeatDate("2027-04-30", "Mensual", 31), "2027-05-31");
  // Año bisiesto: 31 ene -> 29 feb -> 31 mar.
  assert.equal(S.nextRepeatDate("2028-01-31", "Mensual", 31), "2028-02-29");
  assert.equal(S.nextRepeatDate("2028-02-29", "Mensual", 31), "2028-03-31");
});

test("ER-4 generateRecurringTasks conserva el ancla en la cadena completa", () => {
  const task = { id: "pago", title: "Pago ficticio", date: "2027-01-31", repeat: "Mensual", done: false };
  const feb = S.generateRecurringTasks([task], "2027-02-28");
  assert.equal(feb.created[0].date, "2027-02-28");
  assert.equal(feb.created[0].repeatAnchorDay, 31);
  assert.equal(feb.tasks[0].repeatAnchorDay, 31);
  // La ocurrencia de febrero, al llegar marzo, vuelve al 31 (no deriva al 28).
  const mar = S.generateRecurringTasks(feb.tasks, "2027-03-31");
  assert.ok(mar.created.some((t) => t.date === "2027-03-31"));
  assert.ok(!mar.created.some((t) => t.date === "2027-03-28"));
});

/* ---------- ER-5 · Evento que cruza medianoche ---------- */
test("ER-5 cena 23:00-01:00 aparece también al día siguiente", () => {
  const cena = { id: "cena", title: "Cena ficticia", date: "2026-12-19", time: "23:00", endTime: "01:00", repeat: "No se repite" };
  assert.equal(R.eventCoversDate(cena, "2026-12-19"), true);
  assert.equal(R.eventCoversDate(cena, "2026-12-20"), true);
  assert.equal(R.eventCoversDate(cena, "2026-12-21"), false);
  const up = R.upcomingItems(
    { tasks: [], events: [cena], shifts: [], lessons: [], sports: [], settings: {} },
    new Date(2026, 11, 20, 0, 30));
  assert.equal(up.today.length, 1);
  assert.match(up.today[0].detail, /continúa de madrugada/);
});

test("ER-5 evento mensual que cruza medianoche conserva ancla y cruce", () => {
  const ev = { id: "ev", title: "Evento ficticio", date: "2027-01-31", time: "23:30", endTime: "00:30", repeat: "Mensual" };
  assert.equal(R.eventCoversDate(ev, "2027-02-28"), true);
  assert.equal(R.eventCoversDate(ev, "2027-03-01"), true, "cruce desde el 28 feb");
  assert.equal(R.eventCoversDate(ev, "2027-03-31"), true, "vuelve al 31");
  assert.equal(R.eventCoversDate(ev, "2027-04-01"), true, "cruce desde el 31 mar");
  assert.equal(R.eventCoversDate(ev, "2027-03-15"), false);
});

/* ---------- ER-2 · 29 de febrero ---------- */
test("ER-2 recuerdo del 29-02 aparece el 28-02 en año no bisiesto, declarado", () => {
  const memories = [{ id: "m1", title: "Recuerdo ficticio", date: "2024-02-29" }];
  const en2027 = D.onThisDayItems([], memories, "2027-02-28");
  assert.equal(en2027.length, 1);
  assert.equal(en2027[0].leapDayObserved, true);
  assert.match(en2027[0].note, /29 de febrero.*28 de febrero/);
  // En bisiesto, el propio 29; y el 28 de un bisiesto no lo adelanta.
  assert.equal(D.onThisDayItems([], memories, "2028-02-29")[0].leapDayObserved, false);
  assert.equal(D.onThisDayItems([], memories, "2028-02-28").length, 0);
  assert.equal(D.onThisDayItems([], memories, "2027-03-01").length, 0);
  // Diario igual, y solo años anteriores.
  const diary = [{ id: "d1", title: "Entrada ficticia", date: "2024-02-29" }];
  assert.equal(D.onThisDayItems(diary, [], "2027-02-28")[0].kind, "diary");
  assert.equal(D.onThisDayItems([], [{ date: "2027-02-28" }], "2027-02-28").length, 0);
});

/* ---------- ER-6 · Reloj atrasado y noticias ---------- */
test("ER-6 robot fechado en el futuro nombra el reloj del dispositivo", () => {
  const now = Date.parse("2026-12-19T10:00:00Z");
  const doc = { version: 1, generatedAt: "2026-12-19T11:00:00Z",
    home: { sections: [{ items: [{ title: "Titular ficticio" }] }] } };
  const st = N.robotNewsStatus(doc, now);
  assert.equal(st.usable, false);
  assert.equal(st.reason, "clock-behind");
  assert.match(st.message, /reloj del dispositivo está atrasado/);
  // Pequeña diferencia (10 min) se tolera como fresco, con aviso.
  const doc2 = { ...doc, generatedAt: "2026-12-19T10:10:00Z" };
  assert.equal(N.robotNewsStatus(doc2, now).usable, true);
  // Viejo de verdad: motivo distinto, sin culpar al reloj.
  const doc3 = { ...doc, generatedAt: "2026-12-19T01:00:00Z" };
  assert.equal(N.robotNewsStatus(doc3, now).reason, "stale");
});

test("ER-6 caché fechada en el futuro no congela el refresco y nombra el reloj", () => {
  const now = Date.parse("2026-12-19T10:00:00Z");
  const st = N.newsCacheStatus(now + 2 * 3600000, now);
  assert.equal(st.refreshDue, true);
  assert.equal(st.clockSuspect, true);
  assert.match(st.message, /reloj del dispositivo está atrasado/);
});

/* ---------- ER-7 · Titulares hablados con fecha real ---------- */
test("ER-7 la voz declara la fecha real si la caché es vieja", () => {
  const cache = { savedAt: new Date(2026, 11, 12, 9, 30).getTime(),
    sections: [{ items: [{ title: "Titular ficticio", source: "Diario ficticio" }] }] };
  const headlines = N.headlinesFromNewsCache(cache);
  const text = N.headlinesToSpeechText(headlines, { now: new Date(2026, 11, 19, 10, 0).getTime() });
  assert.doesNotMatch(text, /titulares de hoy/);
  assert.match(text, /titulares guardados, descargados el/);
  assert.match(text, /12 de diciembre/);
  assert.match(text, /No son de hoy/);
});

test("ER-7 titulares de hoy se dicen de hoy, con su hora; sin fecha no se inventa", () => {
  const savedAt = new Date(2026, 11, 19, 8, 5).getTime();
  const now = new Date(2026, 11, 19, 10, 0).getTime();
  assert.match(N.headlinesIntro(savedAt, now), /^Estos son los titulares de hoy, descargados el/);
  assert.match(N.headlinesIntro(null, now), /No consta cuándo se descargaron/);
  assert.doesNotMatch(N.headlinesToSpeechText([{ title: "Titular ficticio" }]),
    /^Estos son los titulares de hoy\./);
});

/* ---------- Tormenta de reintentos: backoff ---------- */
test("backoff de noticias: espera creciente con tope y fallo visible", () => {
  assert.equal(N.newsRetryDelayMs(1), 30000);
  assert.equal(N.newsRetryDelayMs(2), 120000);
  assert.equal(N.newsRetryDelayMs(3), 300000);
  assert.equal(N.newsRetryDelayMs(99), 3600000);
  const failAt = Date.parse("2026-12-19T10:00:00Z");
  assert.equal(N.newsAttemptAllowed(failAt, 3, failAt + 60000), false);
  assert.equal(N.newsAttemptAllowed(failAt, 3, failAt + 300000), true);
  assert.equal(N.newsAttemptAllowed(0, 0, failAt), true);
  assert.match(N.newsFailureMessage(3, failAt, failAt), /No se han podido actualizar las noticias/);
  assert.match(N.newsFailureMessage(3, failAt, failAt), /próximo intento automático/);
  assert.equal(N.MAX_NEWS_ATTEMPTS_PER_SOURCE, 2);
});

/* ---------- ER-10 · Empieza pronto cruzando medianoche ---------- */
test("ER-10 clase mañana 00:30 avisa hoy a las 23:45 con antelación de 60 min", () => {
  const data = {
    lessons: [{ id: "cl1", title: "Clase ficticia", date: "2026-12-20", time: "00:30", status: "Programada" }],
    shifts: [{ id: "tu1", title: "Turno ficticio", date: "2026-12-20", startTime: "00:45" }],
  };
  const now = new Date(2026, 11, 19, 23, 45).getTime();
  const soon = R.startingSoon(data, now, 60);
  assert.deepEqual(soon.map((x) => x.id), ["cl1", "tu1"]);
  assert.equal(soon[0].date, "2026-12-20");
  // Con antelación corta (15 min) aún no toca.
  assert.equal(R.startingSoon(data, now, 15).length, 0);
  // Y lo de hoy sigue avisando como antes.
  const hoy = { lessons: [{ id: "cl2", title: "Clase de hoy", date: "2026-12-19", time: "23:55", status: "Programada" }], shifts: [] };
  assert.equal(R.startingSoon(hoy, now, 60)[0].date, "2026-12-19");
});

test("ER-10 la poda de notificados conserva los avisos de mañana", () => {
  const notified = {
    "lesson:ayer:2026-12-18": "x",
    "lesson:hoy:2026-12-19": "x",
    "lesson:manana:2026-12-20": "x",
  };
  assert.deepEqual(Object.keys(R.pruneNotified(notified, "2026-12-19")).sort(),
    ["lesson:hoy:2026-12-19", "lesson:manana:2026-12-20"]);
});

/* ---------- ER-8 / ER-9 · Fallos visibles, no solo consola ---------- */
test("ER-8 si falla el borrado del audio, la nota se queda visible y se avisa", () => {
  const note = { id: "v1", title: "Idea ficticia" };
  const fail = D.voiceNoteDeleteOutcome(note, false, new Error("sin espacio"));
  assert.equal(fail.keepNote, true);
  assert.equal(fail.orphanAudio, true);
  assert.match(fail.toast, /No se ha podido borrar el audio/);
  assert.match(fail.toast, /se queda en tu lista/);
  const ok = D.voiceNoteDeleteOutcome(note, true, null);
  assert.equal(ok.keepNote, false);
  assert.equal(ok.toast, "Nota de voz eliminada.");
});

test("ER-9 la migración de envelope fallida tiene aviso visible en español", () => {
  const notice = R.envelopeMigrationNotice(new Error("cuota superada"));
  assert.match(notice.title, /reforzar la protección/);
  assert.match(notice.body, /no se ha perdido nada/);
  assert.match(notice.body, /falte espacio/);
  assert.match(notice.toast, /Se reintentará al desbloquear/);
  assert.match(R.envelopeMigrationCardHtml(new Error("<b>x</b>")), /role="alert"/);
  assert.doesNotMatch(R.envelopeMigrationCardHtml(new Error("<b>x</b>")), /<b>x<\/b>/);
});
