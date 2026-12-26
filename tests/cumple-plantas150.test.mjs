/* test.154: Cumpleaños + Plantas. Datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (n) => readFileSync(new URL("../" + n, import.meta.url), "utf8");
const app = read("app.js"), index = read("index.html"), sw = read("sw.js"), release = read("preview-release.txt");
function extract(a, b) { const i = app.indexOf(a), j = app.indexOf(b); assert.ok(i >= 0 && j > i, a); return app.slice(i, j + b.length); }
const sandbox = { console, TextEncoder }; vm.createContext(sandbox);
vm.runInContext(extract("/* MEDICINAS149-START", "/* MEDICINAS149-END */") + "\n" +
  extract("/* CUMPLE150-START", "/* CUMPLE150-END */") +
  "\n;globalThis.__api={annualNextDate,daysUntilKey,birthdayValidate,birthdayEvents,plantValidate,plantNextWatering,plantEvents,buildCalendarIcs};", sandbox);
const A = sandbox.__api;

test("próximo cumpleaños anual, 29 feb y días que faltan", () => {
  assert.equal(A.annualNextDate("1990-12-30", "2026-12-26"), "2026-12-30");
  assert.equal(A.annualNextDate("1990-01-05", "2026-12-26"), "2027-01-05");
  assert.equal(A.annualNextDate("2000-02-29", "2027-01-01"), "2027-02-28");
  assert.equal(A.annualNextDate("2000-02-29", "2028-01-01"), "2028-02-29");
  assert.equal(A.daysUntilKey("2026-12-26", "2027-01-05"), 10);
});
test("validación cumpleaños y plantas", () => {
  assert.equal(A.birthdayValidate({ title: "Mamá", kind: "Cumpleaños", date: "1960-05-04", remindDays: "7" }).ok, true);
  assert.equal(A.birthdayValidate({ title: "", date: "1960-05-04" }).ok, false);
  assert.equal(A.birthdayValidate({ title: "X", date: "2026-02-30" }).ok, false);
  assert.equal(A.plantValidate({ title: "Ficus", waterEveryDays: "7", lastWatered: "2026-12-20" }).ok, true);
  assert.equal(A.plantValidate({ title: "Ficus", waterEveryDays: "0" }).ok, false);
});
test("ICS cumpleaños anual con antelación y riego con intervalo, UID estables", () => {
  const b = A.buildCalendarIcs(A.birthdayEvents({ id: "b1", title: "Mamá", kind: "Cumpleaños", date: "1960-05-04", remindDays: 7, notes: "" }), "2026-12-26T07:00:00.000Z");
  assert.ok(b.includes("RRULE:FREQ=YEARLY"));
  assert.ok(b.includes("TRIGGER:-P7D"));
  assert.ok(b.includes("UID:cumple-b1@mi-dia"));
  assert.ok(b.includes("DTSTART;VALUE=DATE:19600504"));
  const p = A.buildCalendarIcs(A.plantEvents({ id: "p1", title: "Ficus", waterEveryDays: 7, lastWatered: "2026-12-20" }, "2026-12-26"), "2026-12-26T07:00:00.000Z");
  assert.ok(p.includes("DTSTART;TZID=Europe/Madrid:20261227T090000"));
  assert.ok(p.includes("RRULE:FREQ=DAILY;INTERVAL=7"));
  assert.equal(A.plantNextWatering({ waterEveryDays: 3, lastWatered: "" }, "2026-12-26"), "2026-12-26");
});
test("módulos, rutas, Inicio, buscador y actualización", () => {
  assert.ok(app.includes('{id:"birthdays",name:"Cumpleaños",icon:"🎂"'));
  assert.ok(app.includes('{id:"plants",name:"Plantas",icon:"🪴"'));
  assert.ok(app.includes('"medicines","health","birthdays","plants"'));
  assert.ok(app.includes('case"birthdays":return birthdaysPage()'));
  assert.ok(app.includes("birthdaysHomeCard()"));
  assert.ok(app.includes("birthdays:[],plants:[]"));
  assert.ok(app.includes("Array.isArray(loaded.birthdays)"));
});
test("versión test.154, SW v224 y pins", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.154"'));
  assert.match(sw, /mi-dia-2-0-v224/);
  assert.ok(index.includes("app.js?v=180"));
  assert.ok(sw.includes('"./app.js?v=180"'));
  assert.ok(release.includes("Build: 2.0.0-test.154"));
  assert.ok(release.includes("Service Worker actualizado a v224"));
});
