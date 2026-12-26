/* Auditoría completa test.160 (desde test.147): regresiones de los
   hallazgos arreglados. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const home = await readFile(new URL("../home.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");

globalThis.window = globalThis.window || {};
await import("../backup97.js");
const Backup = globalThis.window.MiDiaBackup97;

const start = app.indexOf("/* MEJORAS158-START"), end = app.indexOf("/* MEJORAS158-END */");
const ctx = {};
vm.runInNewContext(app.slice(start, end) +
  "\n;globalThis.f={PDF_SECTIONS158,pdfSectionLines158,parseVoiceCommand158};", ctx);
const f = ctx.f;

test("160 papelera: los módulos 149-155 e inventario ya no borran definitivo", () => {
  assert.ok(app.includes("async function moveToTrash(col,id,extra)"));
  for (const col of ["cfg.dataKey", '"healthEntries"', '"medicines"', '"dayMemories"', '"timeCapsules"', '"countdowns"']) {
    assert.ok(app.includes("moveToTrash(" + col), col + " va a la papelera");
  }
  assert.ok(home.includes('api.moveToTrash("homeItems", id)'), "inventario a la papelera");
  assert.ok(home.includes('api.moveToTrash("homeMaintenance", id)'), "mantenimiento a la papelera");
  assert.ok(app.includes("moveToTrash:(collection,id)=>moveToTrash(collection,id)"), "app pasa moveToTrash a Hogar");
  assert.ok(!app.includes('deleteEncryptedDocumentAttachments(dataKey,id)}catch(error){console.warn("Adjuntos al borrar"'),
    "el motor sencillo ya no destruye adjuntos al borrar");
  for (const name of ["medicines:", "healthEntries:", "birthdays:", "plants:", "warranties:", "idDocuments:", "ideas:", "dayMemories:", "countdowns:", "homeItems:", "homeMaintenance:"]) {
    assert.ok(app.includes(name), "nombre en papelera: " + name);
  }
  assert.ok(app.includes("medicineChecks:JSON.parse"), "el historial de tomas viaja a la papelera");
  assert.ok(app.includes("No se pudo recuperar: sigue en la papelera"), "restaurar revierte si guardar falla");
});

test("160 copias: hasUserData cuenta los módulos 149-152 y no hay tarjeta duplicada", () => {
  for (const col of ["medicines", "healthEntries", "birthdays", "plants", "warranties", "idDocuments", "ideas"]) {
    assert.equal(Backup.hasUserData({ settings: {}, [col]: [{ id: "x1" }] }), true, col);
  }
  assert.equal(Backup.hasUserData({ settings: {}, medicines: [] }), false);
  assert.ok(!app.includes("weeklyBackupCard158()+monthSummaryCard158()"), "sin doble aviso de copia en Inicio");
  assert.ok(app.includes("backupWarningCardHtml(backupStatus"), "queda la tarjeta de copia con botón");
});

test("160 Bóveda: editar una wifi conserva tipo, SSID y QR", () => {
  assert.ok(app.includes("const previousEntry=") && app.includes("{...(previousEntry||{}),id,"),
    "la edición conserva kind/ssid/security/hidden");
});

test("160 PDF por apartados: Salud sí, series y documentos no", () => {
  const keys = f.PDF_SECTIONS158.map((x) => x[0]);
  assert.ok(keys.includes("healthEntries") && keys.includes("countdowns"));
  assert.ok(!keys.includes("idDocuments") && !keys.includes("timeCapsules"), "ni documentos ni cápsulas selladas");
  const lines = f.pdfSectionLines158([
    { id: "x1", title: "Lavadora ficticia", serialLast: "998877", iban: "ES00", dni: "00000000X" },
  ]);
  assert.ok(!JSON.stringify(lines).includes("998877"));
  assert.ok(!JSON.stringify(lines).includes("ES00"));
});

test("160 voz: la tarea dictada conserva las tildes", () => {
  const cmd = f.parseVoiceCommand158("añade tarea comprar jamón y café", []);
  assert.equal(cmd.type, "add-task");
  assert.equal(cmd.title, "comprar jamón y café");
});

test("160 documentos/garantías: número completo con separadores y serie larga rechazados", () => {
  const s2 = app.indexOf("/* DOCS151-START"), e2 = app.indexOf("/* DOCS151-END */");
  const c2 = { medIsDateKey: (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")), medPad: (n) => String(n).padStart(2, "0") };
  vm.runInNewContext(app.slice(s2, e2) + "\n;globalThis.g={docExpiryValidate,warrantyValidate};", c2);
  assert.equal(c2.g.docExpiryValidate({ kind: "DNI", expiryDate: "2031-05-01", notes: "12345678-Z" }).ok, false);
  assert.equal(c2.g.docExpiryValidate({ kind: "DNI", expiryDate: "2031-05-01", notes: "renovar en comisaría" }).ok, true);
  assert.equal(c2.g.warrantyValidate({ title: "Tele ficticia", purchaseDate: "2026-01-01", months: 36, serialLast: "123456789012345" }).ok, false);
  assert.equal(c2.g.warrantyValidate({ title: "Tele ficticia", purchaseDate: "2026-01-01", months: 36, serialLast: "…3456" }).ok, true);
});

test("160 cumpleaños 29-feb en Apple Calendar y planta con riego futuro", () => {
  assert.ok(app.includes('BYMONTH=2;BYMONTHDAY=-1'), "29 feb -> 28 en no bisiestos");
  const s3 = app.indexOf("/* CUMPLE150-START"), e3 = app.indexOf("/* CUMPLE150-END */");
  const c3 = { medIsDateKey: (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")), medAddDays: (k) => k };
  vm.runInNewContext(app.slice(s3, e3) + "\n;globalThis.h={plantValidate,birthdayEvents};", c3);
  assert.equal(c3.h.plantValidate({ title: "Ficus", waterEveryDays: 7, lastWatered: "2027-01-01" }, "2026-12-26").ok, false);
  assert.equal(c3.h.plantValidate({ title: "Ficus", waterEveryDays: 7, lastWatered: "2026-12-20" }, "2026-12-26").ok, true);
  assert.match(c3.h.birthdayEvents({ id: "b1", title: "Ficticia", kind: "Cumpleaños", date: "2024-02-29", remindDays: 7 })[0].rrule, /BYMONTHDAY=-1/);
});

test("160 novedades 159, contraste marca oscura y versión/pins", () => {
  for (const k of ["Memoria de conversaciones", "Caja para mi yo futuro", "Favores y préstamos", "Mapa de tu vida", "Hoy hace X", "Auditoría completa (test.160)"]) {
    assert.ok(app.includes(k), k);
  }
  assert.ok(css.includes("body.dark .brand-mark{color:#14201a}"));
  assert.ok(app.includes('APP_BUILD="2.0.0-test.160"'));
  assert.ok(sw.includes('"mi-dia-2-0-v230"'));
  for (const pin of ["app.js?v=186", "styles.css?v=74", "home.js?v=5", "backup97.js?v=10"]) {
    assert.ok(index.includes(pin), "index " + pin);
    assert.ok(sw.includes('"./' + pin + '"'), "sw " + pin);
  }
  assert.ok(preview.includes("Build: 2.0.0-test.160"));
  assert.ok(preview.includes("Service Worker actualizado a v230"));
});
