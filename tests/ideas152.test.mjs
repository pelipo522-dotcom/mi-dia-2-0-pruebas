import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");
const medStart = app.indexOf("/* MEDICINAS149-START"), medEnd = app.indexOf("/* MEDICINAS149-END */");
const iStart = app.indexOf("/* IDEAS152-START"), iEnd = app.indexOf("/* IDEAS152-END */");
assert.ok(iStart > medStart && iEnd > iStart);
const ctx = {};
vm.runInNewContext(app.slice(medStart, medEnd) + "\n" + app.slice(iStart, iEnd) +
  "\n;globalThis.ideaValidate=ideaValidate;", ctx);

test("152 Ideas: estado, prioridad y siguiente paso", () => {
  const ok = ctx.ideaValidate({title:"Huerto ficticio", status:"En marcha", priority:"Alta", nextStep:"Medir", targetDate:"2027-03-01"});
  assert.equal(ok.ok, true);
  assert.equal(ok.item.status, "En marcha");
  assert.equal(ctx.ideaValidate({title:""}).ok, false);
  assert.equal(ctx.ideaValidate({title:"X", targetDate:"01/03/2027"}).ok, false);
  const def = ctx.ideaValidate({title:"X", status:"Inventado"});
  assert.equal(def.item.status, "Idea");
});

test("152 rutas, diferencia con Viajes, datos y pins", () => {
  assert.ok(app.includes('{id:"ideas",name:"Ideas y proyectos"'));
  assert.ok(app.includes('case"ideas":return ideasPage();'));
  assert.ok(app.includes("ideas:[]") && app.includes("loaded.ideas"));
  assert.ok(app.includes("Viajes y proyectos</b>; esto es tu cuaderno rápido"));
  assert.ok(app.includes('filterField:"status"'));
  assert.ok(app.includes('APP_BUILD="2.0.0-test.157"'));
  assert.ok(index.includes("app.js?v=183"));
  assert.ok(sw.includes('"mi-dia-2-0-v227"'));
  assert.ok(preview.includes("Build: 2.0.0-test.157"));
});
