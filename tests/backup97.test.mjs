/* Pruebas del aviso de copia de seguridad (backup97.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   backup97.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../backup97.js");
const Backup = globalThis.window.MiDiaBackup97;

/* Hoy ficticio para todas las pruebas de fechas. */
const TODAY = "2026-12-10";
const isoDaysAgo = (n) => {
  const d = new Date(TODAY + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

/* Datos ficticios: instalación con datos y copia de hace 5 días. */
const DATA_WITH_DATA = {
  settings: { name: "Josemi ficticio", lastBackupAt: isoDaysAgo(5) },
  tasks: [{ id: "t1", title: "Tarea ficticia" }],
  transactions: [],
  habitChecks: {}
};
const DATA_EMPTY = {
  settings: { name: "", lastBackupAt: "" },
  tasks: [], transactions: [], habits: [], diary: [], meals: [],
  shopping: [], habitChecks: {}, habitReminders: {}, routineChecks: {},
  favoriteQuotes: []
};

test("expone el contrato de integración", () => {
  assert.equal(Backup.VERSION, 1);
  assert.equal(Backup.BACKUP_WARNING_DAYS, 30);
  assert.equal(typeof Backup.backupWarningStatus, "function");
  assert.equal(typeof Backup.hasUserData, "function");
  assert.equal(typeof Backup.backupWarningText, "function");
  assert.equal(typeof Backup.backupWarningCardHtml, "function");
  assert.equal(typeof Backup.advisorBackupWarning, "function");
  assert.equal(typeof Backup.advisorBackupWarningText, "function");
  assert.equal(typeof Backup.backupConfirmedAt, "function");
  assert.equal(typeof Backup.markBackupConfirmed, "function");
});

test("backupWarningStatus no avisa en una instalación nueva sin datos", () => {
  const s = Backup.backupWarningStatus({ lastBackupAt: "", hasData: false, todayIso: TODAY });
  assert.equal(s.show, false);
  assert.equal(s.reason, "no-data");
  /* Ni siquiera con una copia antiquísima guardada: sin datos no hay
     nada que perder y el aviso solo molestaría. */
  const s2 = Backup.backupWarningStatus({ lastBackupAt: "2020-01-01", hasData: false, todayIso: TODAY });
  assert.equal(s2.show, false);
  assert.equal(s2.reason, "no-data");
});

test("backupWarningStatus avisa si hay datos y nunca hubo copia", () => {
  const s = Backup.backupWarningStatus({ lastBackupAt: "", hasData: true, todayIso: TODAY });
  assert.equal(s.show, true);
  assert.equal(s.reason, "never");
  assert.equal(s.daysSinceLastBackup, null);
  const s2 = Backup.backupWarningStatus({ lastBackupAt: null, hasData: true, todayIso: TODAY });
  assert.equal(s2.show, true);
  assert.equal(s2.reason, "never");
  /* Una fecha no válida se trata como "nunca": mejor avisar que callar. */
  const s3 = Backup.backupWarningStatus({ lastBackupAt: "fecha-rota", hasData: true, todayIso: TODAY });
  assert.equal(s3.show, true);
  assert.equal(s3.reason, "never");
});

test("backupWarningStatus avisa a los 30 días o más y no antes", () => {
  const overdue = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(31), hasData: true, todayIso: TODAY });
  assert.equal(overdue.show, true);
  assert.equal(overdue.reason, "overdue");
  assert.equal(overdue.daysSinceLastBackup, 31);
  const limit = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(30), hasData: true, todayIso: TODAY });
  assert.equal(limit.show, true);
  assert.equal(limit.reason, "overdue");
  assert.equal(limit.daysSinceLastBackup, 30);
  const recent = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(29), hasData: true, todayIso: TODAY });
  assert.equal(recent.show, false);
  assert.equal(recent.reason, "ok");
  assert.equal(recent.daysSinceLastBackup, 29);
  const fresh = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(5), hasData: true, todayIso: TODAY });
  assert.equal(fresh.show, false);
  assert.equal(fresh.reason, "ok");
  assert.equal(fresh.daysSinceLastBackup, 5);
});

test("backupWarningStatus acepta la fecha con hora (ISO completa)", () => {
  const s = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(45) + "T08:15:00.000Z", hasData: true, todayIso: TODAY });
  assert.equal(s.show, true);
  assert.equal(s.reason, "overdue");
  assert.equal(s.daysSinceLastBackup, 45);
});

test("backupWarningStatus no avisa si la última copia es futura", () => {
  const s = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(-3), hasData: true, todayIso: TODAY });
  assert.equal(s.show, false);
  assert.equal(s.reason, "ok");
  assert.equal(s.daysSinceLastBackup, 0);
});

test("backupWarningStatus respeta el intervalo elegido (0 lo desactiva)", () => {
  const disabled = Backup.backupWarningStatus({ lastBackupAt: "", hasData: true, todayIso: TODAY, reminderDays: 0 });
  assert.equal(disabled.show, false);
  assert.equal(disabled.reason, "disabled");
  const weekly = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(8), hasData: true, todayIso: TODAY, reminderDays: 7 });
  assert.equal(weekly.show, true);
  assert.equal(weekly.reason, "overdue");
  const long = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(45), hasData: true, todayIso: TODAY, reminderDays: 60 });
  assert.equal(long.show, false);
  assert.equal(long.reason, "ok");
});

test("hasUserData detecta datos en cualquier colección", () => {
  assert.equal(Backup.hasUserData(DATA_EMPTY), false);
  assert.equal(Backup.hasUserData(null), false);
  assert.equal(Backup.hasUserData({}), false);
  assert.equal(Backup.hasUserData(DATA_WITH_DATA), true);
  assert.equal(Backup.hasUserData({ settings: { name: "Alguien ficticio" }, tasks: [] }), true);
  assert.equal(Backup.hasUserData({ settings: {}, transactions: [{ id: "x1", amount: 5 }] }), true);
  assert.equal(Backup.hasUserData({ settings: {}, mediaItems: [{ id: "m1" }] }), true);
  assert.equal(Backup.hasUserData({ settings: {}, habitChecks: { h1: { "2026-12-09": true } } }), true);
  assert.equal(Backup.hasUserData({ settings: {}, trash: [{ id: "tr1" }] }), true);
  assert.equal(Backup.hasUserData({ settings: {}, favoriteQuotes: ["Frase ficticia"] }), true);
  /* La fecha de la última copia por sí sola no es un dato que proteger. */
  assert.equal(Backup.hasUserData({ settings: { lastBackupAt: "2026-11-01T00:00:00.000Z" }, tasks: [] }), false);
});

test("backupWarningCardHtml devuelve vacío si no hay que avisar", () => {
  const ok = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(2), hasData: true, todayIso: TODAY });
  assert.equal(Backup.backupWarningCardHtml(ok), "");
  const noData = Backup.backupWarningStatus({ lastBackupAt: "", hasData: false, todayIso: TODAY });
  assert.equal(Backup.backupWarningCardHtml(noData), "");
  assert.equal(Backup.backupWarningCardHtml(null), "");
});

test("backupWarningCardHtml muestra la tarjeta con el botón de copia", () => {
  const never = Backup.backupWarningStatus({ lastBackupAt: "", hasData: true, todayIso: TODAY });
  const htmlNever = Backup.backupWarningCardHtml(never);
  assert.match(htmlNever, /backup-reminder-card/);
  assert.match(htmlNever, /Es hora de guardar una copia/);
  assert.match(htmlNever, /Aún no has confirmado ninguna copia cifrada/);
  assert.match(htmlNever, /data-action="backup"/);
  assert.match(htmlNever, /Crear copia cifrada/);
  assert.match(htmlNever, /instantáneas automáticas internas viven dentro de la app y no sustituyen a esta copia en Archivos/);

  const overdue = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(45), hasData: true, todayIso: TODAY });
  const htmlOverdue = Backup.backupWarningCardHtml(overdue, { lastBackupAt: isoDaysAgo(45), formatDate: (iso) => "9 de noviembre de 2026" });
  assert.match(htmlOverdue, /Han pasado 45 días desde la última copia confirmada/);
  assert.match(htmlOverdue, /Última copia: 9 de noviembre de 2026/);
});

test("backupWarningCardHtml escapa el texto de la fecha formateada", () => {
  const overdue = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(40), hasData: true, todayIso: TODAY });
  const html = Backup.backupWarningCardHtml(overdue, { lastBackupAt: isoDaysAgo(40), formatDate: () => "<script>alert(1)</script>" });
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);
});

test("advisorBackupWarning devuelve el aviso con la forma del Asesor", () => {
  const ok = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(2), hasData: true, todayIso: TODAY });
  assert.equal(Backup.advisorBackupWarning(ok), null);
  assert.equal(Backup.advisorBackupWarningText(ok), "");
  const never = Backup.backupWarningStatus({ lastBackupAt: "", hasData: true, todayIso: TODAY });
  const issue = Backup.advisorBackupWarning(never);
  assert.equal(issue.key, "backup");
  assert.equal(issue.title, "La copia de seguridad está desactualizada");
  assert.match(issue.text, /ninguna copia cifrada/);
  assert.equal(issue.action, "backup");
  assert.equal(issue.actionLabel, "Crear copia cifrada");
  assert.match(Backup.advisorBackupWarningText(never), /La copia de seguridad está desactualizada/);
  const overdue = Backup.backupWarningStatus({ lastBackupAt: isoDaysAgo(60), hasData: true, todayIso: TODAY });
  assert.match(Backup.advisorBackupWarning(overdue).text, /Han pasado 60 días/);
});

test("backupWarningText es el mismo texto en la tarjeta y en el Asesor", () => {
  const never = Backup.backupWarningStatus({ lastBackupAt: "", hasData: true, todayIso: TODAY });
  const text = Backup.backupWarningText(never);
  assert.match(text, /ninguna copia cifrada/);
  assert.match(Backup.advisorBackupWarning(never).text, new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(Backup.backupWarningText({ show: false, reason: "ok" }), "");
});

test("markBackupConfirmed sella la fecha ISO y devuelve la anterior", () => {
  const settings = { lastBackupAt: "2026-11-01T10:00:00.000Z" };
  const previous = Backup.markBackupConfirmed(settings);
  assert.equal(previous, "2026-11-01T10:00:00.000Z");
  assert.match(settings.lastBackupAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(new Date(settings.lastBackupAt).getTime() <= Date.now());
  const settings2 = {};
  assert.equal(Backup.markBackupConfirmed(settings2), "");
  assert.match(settings2.lastBackupAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(Backup.backupConfirmedAt(), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
});

test("daysSince cuenta días completos en UTC sin depender de la zona horaria", () => {
  assert.equal(Backup._test.daysSince("2026-12-10", "2026-12-10"), 0);
  assert.equal(Backup._test.daysSince("2026-12-09", "2026-12-10"), 1);
  assert.equal(Backup._test.daysSince("2026-11-10", "2026-12-10"), 30);
  assert.equal(Backup._test.daysSince("2026-02-28", "2026-03-01"), 1);
  assert.equal(Backup._test.daysSince("2024-02-28", "2024-03-01"), 2); /* 2024 es bisiesto */
  assert.equal(Backup._test.daysSince("2026-13-40", "2026-12-10"), null);
  assert.equal(Backup._test.daysSince("", "2026-12-10"), null);
  assert.equal(Backup._test.daysSince(null, "2026-12-10"), null);
});

test("el módulo es local: no usa fetch ni confirm()/prompt()/alert() nativos", async () => {
  const src = await readFile(new URL("../backup97.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /(^|[^\w.])confirm\s*\(/);
  assert.doesNotMatch(src, /(^|[^\w.])prompt\s*\(/);
  assert.doesNotMatch(src, /(^|[^\w.])alert\s*\(/);
  assert.match(src, /LOPD/);
  assert.match(src, /BACKUP_WARNING_DAYS = 30/);
});
