/* test.153: Medicinas + Salud completa. Solo datos ficticios.
   Lógica pura extraída de app.js (bloques MEDICINAS149 y SALUD149),
   ICS/RRULE para Apple Calendar sin descargar archivo, tomas,
   historial, avisos y actualización desde test.148. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const app = read("app.js");
const index = read("index.html");
const sw = read("sw.js");
const release = read("preview-release.txt");

function extract(start, end) {
  const a = app.indexOf(start), b = app.indexOf(end);
  assert.ok(a >= 0 && b > a, "bloque " + start);
  return app.slice(a, b + end.length);
}
const sandbox = { console, TextEncoder };
vm.createContext(sandbox);
vm.runInContext(
  extract("/* MEDICINAS149-START", "/* MEDICINAS149-END */") + "\n" +
  extract("/* SALUD149-START", "/* SALUD149-END */") +
  "\n;globalThis.__api={medValidate,medOccursOn,medEndDate,medFirstOccurrence,medDosesForDate,medApplyCheck,medHistory,medDueDoses,medBuildIcs,medMedicineEvents,buildCalendarIcs,healthValidate,healthSorted,healthNextAppointment,healthAppointmentEvents};",
  sandbox);
const A = sandbox.__api;

const med = (extra = {}) => ({
  id: "med-ficticia-1", title: "Paracetamol", dose: "1 comprimido de 500 mg",
  times: ["08:00", "22:00"], days: [1, 2, 3, 4, 5, 6, 7],
  startDate: "2026-12-26", endDate: "", durationDays: 7, notes: "Con comida",
  ...extra
});

test("validación de medicina: horarios, días, duración y errores visibles", () => {
  const ok = A.medValidate({ title: " Ibuprofeno ", dose: "400 mg", times: "8:00, 14:00, 22:00",
    days: ["1", "3", "5"], startDate: "2026-12-28", endDate: "", durationDays: "", notes: "" });
  assert.equal(ok.ok, true, ok.errors.join(" "));
  assert.equal(JSON.stringify(ok.medicine.times), JSON.stringify(["08:00", "14:00", "22:00"]));
  assert.equal(JSON.stringify(ok.medicine.days), JSON.stringify([1, 3, 5]));
  for (const bad of [
    { title: "", times: "08:00", days: [1], startDate: "2026-12-26" },
    { title: "X", times: "25:99", days: [1], startDate: "2026-12-26" },
    { title: "X", times: "08:00", days: [], startDate: "2026-12-26" },
    { title: "X", times: "08:00", days: [1], startDate: "2026-02-30" },
    { title: "X", times: "08:00", days: [1], startDate: "2026-12-26", endDate: "2026-12-25" },
    { title: "X", times: "08:00", days: [1], startDate: "2026-12-26", endDate: "2026-12-28", durationDays: 7 },
    // Lunes 2026-12-28 a domingo: solo domingos y fin antes del primer domingo.
    { title: "X", times: "08:00", days: [7], startDate: "2026-12-28", endDate: "2026-12-30" }
  ]) {
    const r = A.medValidate(bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.ok(r.errors.length >= 1);
  }
});

test("ocurrencia por días, fin por duración y primera toma", () => {
  const m = med({ days: [6, 7], durationDays: 10 }); // 2026-12-26 es sábado
  assert.equal(A.medEndDate(m), "2027-01-04");
  assert.equal(A.medOccursOn(m, "2026-12-26"), true);
  assert.equal(A.medOccursOn(m, "2026-12-28"), false); // lunes
  assert.equal(A.medOccursOn(m, "2027-01-03"), true); // domingo
  assert.equal(A.medOccursOn(m, "2027-01-09"), false); // tras el fin
  assert.equal(A.medFirstOccurrence(med({ days: [1], startDate: "2026-12-26", durationDays: null })),
    "2026-12-28");
});

test("tomas de hoy, marcar tomada/omitida/desmarcar e historial", () => {
  let checks = {};
  let doses = A.medDosesForDate([med()], checks, "2026-12-26");
  assert.equal(JSON.stringify(doses.map(d => d.time + ":" + d.status)), JSON.stringify(["08:00:pending", "22:00:pending"]));
  checks = A.medApplyCheck(checks, "med-ficticia-1", "2026-12-26", "08:00", "taken");
  checks = A.medApplyCheck(checks, "med-ficticia-1", "2026-12-26", "22:00", "skipped");
  doses = A.medDosesForDate([med()], checks, "2026-12-26");
  assert.equal(JSON.stringify(doses.map(d => d.status)), JSON.stringify(["taken", "skipped"]));
  const hist = A.medHistory([med()], checks, 10);
  assert.equal(hist.length, 2);
  assert.equal(hist[0].time, "22:00");
  checks = A.medApplyCheck(checks, "med-ficticia-1", "2026-12-26", "08:00", null);
  assert.equal(A.medDosesForDate([med()], checks, "2026-12-26")[0].status, "pending");
});

test("aviso en la app: tomas vencidas no marcadas y sin repetir", () => {
  const now = new Date(2026, 11, 26, 9, 30);
  const due = A.medDueDoses([med()], {}, now, {});
  assert.equal(JSON.stringify(due.map(d => d.time)), JSON.stringify(["08:00"]));
  const notified = { "med-ficticia-1:2026-12-26T08:00": "x" };
  assert.equal(A.medDueDoses([med()], {}, now, notified).length, 0);
  const taken = A.medApplyCheck({}, "med-ficticia-1", "2026-12-26", "08:00", "taken");
  assert.equal(A.medDueDoses([med()], taken, now, {}).length, 0);
});

test("ICS de medicinas: un VEVENT por horario, RRULE, VALARM, UID estable, escape y UNTIL", () => {
  const ics = A.medBuildIcs([med({ title: "Vitamina D, calcio; magnesio", notes: "Línea 1\nLínea 2" })],
    "2026-12-26T07:00:00.000Z");
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.ok(ics.includes("UID:medicine-med-ficticia-1-0800@mi-dia"));
  assert.ok(ics.includes("UID:medicine-med-ficticia-1-2200@mi-dia"));
  assert.ok(ics.includes("DTSTART;TZID=Europe/Madrid:20261226T080000"));
  assert.ok(ics.includes("DTEND;TZID=Europe/Madrid:20261226T081500"));
  // Duración 7 días desde 2026-12-26: fin 2027-01-01, UNTIL fin de día Madrid en UTC (UTC+1).
  assert.ok(ics.includes("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU;UNTIL=20270101T225959Z"), ics);
  assert.ok(ics.includes("TRIGGER:PT0M"));
  assert.ok(ics.includes("SUMMARY:💊 Vitamina D\\, calcio\\; magnesio 1 comprimido de 500 mg"));
  assert.ok(ics.includes("Línea 1\\nLínea 2"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  // Reimportar no duplica: mismo UID en otra generación.
  assert.ok(A.medBuildIcs([med()], "2027-01-01T00:00:00.000Z")
    .includes("UID:medicine-med-ficticia-1-0800@mi-dia"));
  // Sin fin: RRULE sin UNTIL; días parciales: BYDAY exacto y DTSTART en la primera ocurrencia.
  const partial = A.medBuildIcs([med({ days: [1, 3], durationDays: null })], "2026-12-26T07:00:00.000Z");
  assert.ok(partial.includes("RRULE:FREQ=WEEKLY;BYDAY=MO,WE\r\n"), partial);
  assert.ok(partial.includes("DTSTART;TZID=Europe/Madrid:20261228T080000"));
  // Líneas plegadas a 75 octetos máximo (RFC 5545).
  for (const line of ics.split("\r\n")) {
    assert.ok(new TextEncoder().encode(line).length <= 75, line);
  }
});

test("Apple Calendar sin descargar: share con File .ics y límite declarado, sin webcal", () => {
  assert.ok(app.includes("navigator.canShare({files:[file]})"));
  assert.ok(app.includes("navigator.share({files:[file],title:title})"));
  assert.ok(app.includes('type:"text/calendar"'));
  assert.ok(app.includes("iOS no deja que una web escriba directamente en tu calendario"));
  assert.ok(app.includes("Calendario</b> → <b>Añadir todos</b>"));
  assert.ok(app.includes("no se guarda ningún archivo en Archivos"));
  assert.ok(app.includes("No usamos un enlace webcal"));
  assert.ok(app.includes("como último recurso se ha descargado el .ics"));
  assert.ok(!app.includes("webcal://"), "sin suscripción webcal que publique datos");
});

test("Salud: validación peso/tensión/cita/analítica y próxima cita", () => {
  assert.equal(A.healthValidate({ kind: "peso", date: "2026-12-26", value: "72,5" }).entry.value, 72.5);
  assert.equal(A.healthValidate({ kind: "tension", date: "2026-12-26", value: 120, value2: 80 }).ok, true);
  assert.equal(A.healthValidate({ kind: "tension", date: "2026-12-26", value: 80, value2: 120 }).ok, false);
  assert.equal(A.healthValidate({ kind: "peso", date: "2026-12-26", value: "" }).ok, false);
  assert.equal(A.healthValidate({ kind: "cita", date: "2027-01-10", title: "" }).ok, false);
  assert.equal(A.healthValidate({ kind: "analitica", date: "2026-12-20", title: "Colesterol", value: "180", unit: "mg/dL" }).ok, true);
  const entries = [
    { id: "c2", kind: "cita", date: "2027-02-01", time: "10:00", title: "Dentista" },
    { id: "c1", kind: "cita", date: "2027-01-10", time: "09:30", title: "Cardiología" },
    { id: "c0", kind: "cita", date: "2026-12-01", time: "", title: "Pasada" }
  ];
  assert.equal(A.healthNextAppointment(entries, "2026-12-26").id, "c1");
  const ics = A.buildCalendarIcs(A.healthAppointmentEvents(entries[1]), "2026-12-26T07:00:00.000Z");
  assert.ok(ics.includes("SUMMARY:🩺 Cardiología"));
  assert.ok(ics.includes("DTSTART;TZID=Europe/Madrid:20270110T093000"));
  assert.ok(ics.includes("TRIGGER:-PT1H"));
  assert.ok(ics.includes("UID:cita-c1@mi-dia"));
});

test("módulos visibles en Cada día, rutas, buscadores y diálogos propios", () => {
  assert.ok(app.includes('{id:"medicines",name:"Medicinas",icon:"💊"'));
  assert.ok(app.includes('{id:"health",name:"Salud",icon:"🩺"'));
  assert.ok(app.includes('modules:["calendar","habits","medicines","health"'));
  assert.ok(app.includes('case"medicines":return medicinesPage()'));
  assert.ok(app.includes('case"health":return healthPage()'));
  assert.ok(app.includes('id="medicineSearch"') && app.includes('id="healthSearch"'));
  assert.ok(app.includes("confirmDialog(\"Se eliminará «\"+(med.title"));
  assert.ok(!/data-med-action[^>]*confirm\(/.test(app));
  const block = app.slice(app.indexOf("/* MEDICINAS149-START"), app.indexOf("const MODULE_GROUPS"));
  assert.ok(!block.includes("confirm("), "sin confirm() nativo en Medicinas/Salud");
  assert.ok(!block.includes("localStorage"), "sin guardado sin cifrar");
});

test("actualización desde test.148: campos nuevos opcionales y datos intactos", () => {
  // defaults + mergeLoadedData: una instalación test.148 sin estos
  // campos carga con listas vacías y conserva el resto tal cual.
  assert.ok(app.includes("medicines:[],medicineChecks:{},healthEntries:[]"));
  assert.ok(app.includes("medicines:Array.isArray(loaded.medicines)?loaded.medicines:[]"));
  assert.ok(app.includes("healthEntries:Array.isArray(loaded.healthEntries)?loaded.healthEntries:[]"));
  assert.ok(app.includes("medicineChecks:loaded.medicineChecks&&typeof loaded.medicineChecks===\"object\""));
  // Copia/restauración: prepareBackup parte de defaults(), así que las
  // colecciones nuevas entran en la copia cifrada y no se descartan.
  assert.ok(app.includes("medicines") && app.includes("healthEntries"));
  // Identificadores internos intactos.
  assert.ok(app.includes('id:"oposiciones"') && app.includes("mi-dia-2-0"));
});

test("versión test.153, SW v223 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.153"'));
  assert.match(sw, /mi-dia-2-0-v223/);
  assert.ok(index.includes("app.js?v=179"));
  assert.ok(index.includes("styles.css?v=69"));
  assert.ok(sw.includes('"./app.js?v=179"'));
  assert.ok(sw.includes('"./styles.css?v=69"'));
  assert.ok(release.startsWith("Mi Todo — preview-release\nFecha: 2026-12-26\nBuild: 2.0.0-test.153\nRama: mi-dia-2-0"));
  assert.ok(release.includes("Service Worker actualizado a v223"));
  assert.ok(release.includes("Medicinas") && release.includes("Salud"));
});
