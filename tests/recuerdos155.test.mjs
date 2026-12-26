/* test.158: Recuerdos y tiempo. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");
const medStart = app.indexOf("/* MEDICINAS149-START"), medEnd = app.indexOf("/* MEDICINAS149-END */");
const start = app.indexOf("/* RECUERDOS155-START"), end = app.indexOf("/* RECUERDOS155-END */");
assert.ok(start > medStart && end > start);
const ctx = {};
const dStart = app.indexOf("/* AUDIT103-DATES-START"), dEnd = app.indexOf("/* AUDIT103-DATES-END */");
const cStart = app.indexOf("/* CUMPLE150-START"), cEnd = app.indexOf("/* CUMPLE150-END */");
vm.runInNewContext("function keyDate(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}\n" + app.slice(dStart, dEnd) + "\n" + app.slice(medStart, medEnd) + "\n" + app.slice(cStart, cEnd) + "\n" + app.slice(start, end) +
  "\n;globalThis.f={dayMemoryValidate,memoryMilestones,capsuleValidate,capsuleState,countdownValidate,countdownLabel,dailyMemoryPick,albumSections,addMonthsKey};", ctx);
const f = ctx.f;

test("155 recuerdo del día: validación", () => {
  assert.equal(f.dayMemoryValidate({date:"2026-12-26",note:"Día ficticio"},"2026-12-26").ok, true);
  assert.equal(f.dayMemoryValidate({date:"2027-01-01",note:"Futuro"},"2026-12-26").ok, false);
  assert.equal(f.dayMemoryValidate({date:"2026-12-26",note:""},"2026-12-26").ok, false);
});

test("155 avisos semana, mes, 6 meses y año", () => {
  const mems = [
    {id:"a",date:"2026-12-19",note:"Semana"},
    {id:"b",date:"2026-11-26",note:"Mes"},
    {id:"c",date:"2026-06-26",note:"Seis meses"},
    {id:"d",date:"2025-12-26",note:"Año"},
    {id:"e",date:"2026-12-25",note:"Ayer"}
  ];
  const miles = f.memoryMilestones(mems, "2026-12-26");
  assert.equal(JSON.stringify(miles.map(m=>m.label)), JSON.stringify(
    ["Hace un año","Hace 6 meses","Hace un mes","Hace una semana"]));
  assert.equal(f.addMonthsKey("2026-01-31",1), "2026-02-28");
});

test("155 cápsula sellada hasta su fecha", () => {
  const ok = f.capsuleValidate({title:"Para mí",body:"Hola futuro",openDate:"2027-12-26"},"2026-12-26");
  assert.equal(ok.ok, true);
  assert.equal(f.capsuleValidate({title:"X",body:"Y",openDate:"2026-12-26"},"2026-12-26").ok, false);
  const cap = {...ok.item, id:"c1"};
  assert.equal(f.capsuleState(cap,"2027-12-25").sealed, true);
  assert.equal(f.capsuleState(cap,"2027-12-26").ready, true);
  assert.equal(f.capsuleState({...cap,openedAt:"2027-12-26T10:00:00Z"},"2027-12-27").opened, true);
});

test("155 contador, frase del día y álbum", () => {
  assert.equal(f.countdownLabel({date:"2026-12-31"},"2026-12-26"), "Faltan 5 días");
  assert.equal(f.countdownLabel({date:"2026-12-26"},"2026-12-26"), "¡Es hoy!");
  assert.equal(f.countdownValidate({title:"",date:"2027-01-01"}).ok, false);
  const pick = f.dailyMemoryPick([{date:"2026-12-20",note:"Uno"},{date:"2026-12-21",note:"Dos"}],"2026-12-26");
  assert.ok(["Uno","Dos"].includes(pick.note));
  const secs = f.albumSections(
    [{date:"2026-03-05",note:"Recuerdo ficticio"}],
    [{date:"2026-03-09",title:"Especial ficticio",body:"Texto"}],
    [{date:"2025-03-01",title:"Otro año",body:"No"}],
    2026);
  assert.equal(secs.length, 1);
  assert.equal(secs[0].heading, "Marzo 2026");
  assert.equal(secs[0].lines.length, 2);
});

test("155 rutas, Inicio, voz, datos y pins", () => {
  assert.ok(app.includes('{id:"recuerdos",name:"Recuerdos y tiempo"'));
  assert.ok(app.includes('case"recuerdos":return recuerdosPage();'));
  assert.ok(app.includes('"diary","recuerdos","conversaciones"'));
  assert.ok(app.includes("dayMemories:[],timeCapsules:[],countdowns:[]"));
  assert.ok(app.includes("loaded.dayMemories") && app.includes("loaded.timeCapsules"));
  assert.ok(app.includes("recuerdosHomeCards()") && app.includes("speakWeeklySummary"));
  assert.ok(app.includes("el sello es de la app, no un servidor"));
  assert.ok(app.includes('APP_BUILD="2.0.0-test.160"'));
  assert.ok(index.includes("app.js?v=186"));
  assert.ok(sw.includes('"mi-dia-2-0-v230"'));
  assert.ok(preview.includes("Build: 2.0.0-test.160"));
});
