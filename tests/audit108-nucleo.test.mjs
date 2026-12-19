/* Auditoría 4 · núcleo (test.110): evento que cruza medianoche, .ics
   válido con RRULE, copia manipulada saneada, insignia por cobrar,
   festivos calculados, hora local de instantáneas, cuota, aviso al
   compartir el día y toast de éxito tras guardado fallido.
   Datos ficticios. */
process.env.TZ = "Europe/Madrid";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const app = await read("app.js");

const block = app.match(/\/\* AUDIT103-DATES-START[\s\S]*?\*\/([\s\S]*?)\/\* AUDIT103-DATES-END \*\//);
assert.ok(block, "Falta el bloque AUDIT103-DATES");
const keyDateSrc = app.match(/function keyDate\(d\)\{[^\n]*\}/);
const ctx = {};
vm.runInNewContext(keyDateSrc[0] + "\n" + block[1], ctx);
const { eventCoversDate } = ctx;

test("evento 23:00–01:00 sin fecha de fin cubre el día siguiente", () => {
  const ev = { date: "2026-12-19", time: "23:00", endTime: "01:00", repeat: "No se repite" };
  assert.equal(eventCoversDate(ev, "2026-12-19"), true);
  assert.equal(eventCoversDate(ev, "2026-12-20"), true);
  assert.equal(eventCoversDate(ev, "2026-12-21"), false);
});

test("evento con endDate anterior (precargada) también cruza medianoche", () => {
  const ev = { date: "2026-12-20", endDate: "2026-12-19", time: "23:00", endTime: "01:00", repeat: "No se repite" };
  assert.equal(eventCoversDate(ev, "2026-12-21"), true);
  assert.equal(eventCoversDate(ev, "2026-12-22"), false);
});

test("el formulario no precarga la fecha de finalización con hoy", () => {
  assert.match(app, /name==="endDate"\?"":today\(\)/);
  assert.match(app, /La fecha de finalización es anterior a la de inicio/);
});

test("exportICS: fin nunca anterior al inicio y repeticiones con RRULE", () => {
  assert.match(app, /const validEnd=x\.endDate&&x\.endDate>=x\.date\?x\.endDate:""/);
  assert.match(app, /"Diaria":"DAILY","Semanal":"WEEKLY","Mensual":"MONTHLY","Anual":"YEARLY"/);
  assert.match(app, /RRULE:FREQ=/);
  assert.match(app, /BYMONTHDAY=/);
});

test("prepareBackup sanea tipos raros y rechaza ids duplicados", () => {
  assert.match(app, /Identificador duplicado en /);
  assert.match(app, /scalarArray/);
  assert.match(app, /typeof v==="object"\?"":v/); // esc() nunca pinta [object Object]
});

test("insignia por cobrar no cuenta la clase sin precio", () => {
  assert.match(app, /x\.status==="Asistió"&&x\.paid!=="Sí"&&Number\(x\.amount\)>0/);
});

test("festivos: oficiales solo 2027, calculados el resto", () => {
  assert.match(app, /holYear===2027\?"oficiales":"calculados"/);
});

test("hora de instantáneas en hora local, no UTC recortado", () => {
  assert.doesNotMatch(app, /snap\.createdAt\|\|""\)\.slice\(11,16\)/);
  assert.match(app, /new Date\(snap\.createdAt\)\.toLocaleString\("es-ES"/);
});

test("cuota 80/95 % avisada en Inicio y Ajustes", () => {
  assert.match(app, /function storageQuotaWarningText/);
  assert.match(app, /id="storageQuotaAlert"/);
  assert.match(app, /checkStorageQuotaAlert\(\)/);
});

test("«Cuéntame mi día» avisa antes de compartir en claro", () => {
  assert.match(app, /case"share-tell-day":\{if\(!\(await confirmPlainExport\("el resumen de tu día"\)\)\)/);
});

test("toast de éxito suprimido tras guardado fallido y formulario revierte", () => {
  assert.match(app, /lastSaveFailedAt=Date\.now\(\)/);
  assert.match(app, /const previousList=records\(col\)\.slice\(\)/);
  assert.match(app, /data\[col\]=previousList/);
});

test("tiempo con timeout y caché futura no fresca", () => {
  assert.match(app, /async function fetchWithTimeout/);
  assert.match(app, /age>=-300000&&age<21600000/);
});

test("declaración gasolineras con orden real y repaso fuera de copia", () => {
  assert.match(app, /primero el Ministerio \(MITERD\) directo; si no responde/);
  assert.match(app, /proxy\.cors\.dev/);
  assert.match(app, /no entran en la copia cifrada ni en las instantáneas/);
});

test("botones × con etiqueta accesible", () => {
  assert.match(app, /aria-label="Eliminar '\+esc\(x\.title\|\|"elemento"\)\+'"/);
  assert.match(app, /aria-label="Eliminar hábito /);
  assert.match(app, /aria-label="Quitar de guardadas: /);
});

test("conexiones finales: informe PDF, copia >5000, instantánea, biblioteca, noticias", () => {
  assert.match(app, /confirmPlainExport:confirmPlainExport,confirm:confirmDialog/);
  assert.doesNotMatch(app, /La copia contiene demasiados archivos adjuntos/);
  assert.match(app, /overflowIds\|\|\[\]\)\.map\(id=>\(\{id,reason:"adjunto fuera del límite de 5000/);
  assert.match(app, /const audiobookIds=meta\.audiobookAttachmentIds\|\|\[\]/);
  assert.match(app, /meta\.items\.filter\(x=>!x\.missing\)/);
  assert.match(app, /getAttachmentMetadata\(dataKey,favId\)/);
  assert.match(app, /await loadNews\(false\)/);
  assert.match(app, /registerNewsFailure\(\)/);
  assert.match(app, /result\.warning\)toast\(result\.warning\)/);
});
