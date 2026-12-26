import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");
const medStart = app.indexOf("/* MEDICINAS149-START"), medEnd = app.indexOf("/* MEDICINAS149-END */");
const dStart = app.indexOf("/* DOCS151-START"), dEnd = app.indexOf("/* DOCS151-END */");
assert.ok(medStart >= 0 && dStart > medStart && dEnd > dStart, "Bloques puros presentes");
const ctx = {};
vm.runInNewContext(app.slice(medStart, medEnd) + "\n" + app.slice(dStart, dEnd) +
  "\n;globalThis.docExpiryValidate=docExpiryValidate;globalThis.docExpiryEvents=docExpiryEvents;" +
  "globalThis.warrantyValidate=warrantyValidate;globalThis.warrantyEnd=warrantyEnd;globalThis.warrantyEvents=warrantyEvents;", ctx);

test("151 Documentos: caducidad sin número completo y aviso", () => {
  const ok = ctx.docExpiryValidate({kind:"DNI", title:"DNI", expiryDate:"2031-05-01", lastDigits:"1234", remindDays:"90"});
  assert.equal(ok.ok, true);
  assert.equal(ok.item.remindDays, 90);
  assert.equal(ctx.docExpiryValidate({kind:"DNI", expiryDate:"2031-05-01", lastDigits:"12345678"}).ok, false);
  assert.equal(ctx.docExpiryValidate({kind:"DNI", expiryDate:"2031-05-01", notes:"Mi número 12345678Z"}).ok, false);
  assert.equal(ctx.docExpiryValidate({kind:"Pasaporte", expiryDate:""}).ok, false);
  const ev = ctx.docExpiryEvents({...ok.item, id:"d1"});
  assert.equal(ev[0].alarmTrigger, "-P90D");
  assert.ok(!ev[0].notes.includes("1234"), "El evento no lleva dígitos del documento");
});

test("151 Garantías: fin por meses o fecha, coherencia y evento", () => {
  const w = ctx.warrantyValidate({title:"Lavadora ficticia", shop:"Tienda", purchaseDate:"2026-01-31", months:"36", price:"499,99"});
  assert.equal(w.ok, true);
  assert.equal(ctx.warrantyEnd(w.item), "2029-01-31");
  assert.equal(ctx.warrantyEnd({purchaseDate:"2024-02-29", months:12}), "2025-02-28");
  assert.equal(ctx.warrantyValidate({title:"X", purchaseDate:"2026-01-01"}).ok, false);
  assert.equal(ctx.warrantyValidate({title:"X", purchaseDate:"2026-01-01", months:"12", endDate:"2027-06-01"}).ok, false);
  const ev = ctx.warrantyEvents({...w.item, id:"w1"});
  assert.equal(ev[0].date, "2029-01-31");
  assert.equal(ev[0].alarmTrigger, "-P30D");
});

test("151 rutas, datos cifrados, adjuntos y pins", () => {
  assert.ok(app.includes('{id:"idDocuments",name:"Documentos importantes"'));
  assert.ok(app.includes('{id:"warranties",name:"Garantías"'));
  assert.ok(app.includes('case"idDocuments":return idDocumentsPage();'));
  assert.ok(app.includes('case"warranties":return warrantiesPage();'));
  assert.ok(app.includes("idDocuments:[],warranties:[],") || (app.includes("idDocuments:[]") && app.includes("warranties:[]")));
  assert.ok(app.includes("loaded.idDocuments") && app.includes("loaded.warranties"));
  assert.ok(app.includes("docsHomeCard()"), "Caducidades en Inicio");
  assert.ok(app.includes("attachments:true"), "Foto del ticket como adjunto cifrado");
  assert.ok(app.includes('APP_BUILD="2.0.0-test.155"'));
  assert.ok(index.includes("app.js?v=181"));
  assert.ok(sw.includes('"mi-dia-2-0-v225"'));
  assert.ok(preview.includes("Build: 2.0.0-test.155"));
});
