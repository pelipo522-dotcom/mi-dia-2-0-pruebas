/* test.158: Mejoras generales C — funciones. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");

const start = app.indexOf("/* MEJORAS158-START"), end = app.indexOf("/* MEJORAS158-END */");
assert.ok(start > 0 && end > start);
const ctx = {};
vm.runInNewContext(app.slice(start, end) +
  "\n;globalThis.f={BACKUP_WEEKLY_DAYS,effectiveBackupReminderDays,weeklyBackupDue,PDF_SECTIONS158,pdfSectionLines158,parseVoiceCommand158,searchHistoryNormalize158,searchHistoryAdd158,TRASH_RETENTION_DAYS,trashDaysLeft158,trashExpiredIndexes158,monthSummary158,tripViewData158,focusTimerLabel158,faceIdSupport158};", ctx);
const f = ctx.f;
const J = (v) => JSON.stringify(v);

test("158 copia semanal: >7 días avisa, 7 no, sin datos no molesta, opt-out se respeta", () => {
  assert.equal(f.BACKUP_WEEKLY_DAYS, 7);
  assert.equal(f.effectiveBackupReminderDays(30), 7, "el antiguo 30 queda en semanal");
  assert.equal(f.effectiveBackupReminderDays(14), 7);
  assert.equal(f.effectiveBackupReminderDays(0), 0, "no mostrar se respeta");
  assert.equal(f.effectiveBackupReminderDays(undefined), 7);
  assert.equal(f.weeklyBackupDue("2026-12-18", "2026-12-26", true, 30).show, true, "8 días");
  assert.equal(f.weeklyBackupDue("2026-12-19", "2026-12-26", true, 30).show, false, "7 días aún no");
  assert.equal(f.weeklyBackupDue("", "2026-12-26", true, 7).reason, "never");
  assert.equal(f.weeklyBackupDue("", "2026-12-26", false, 7).show, false, "sin datos no molesta");
  assert.equal(f.weeklyBackupDue("2026-12-01", "2026-12-26", true, 0).show, false, "opt-out");
  assert.ok(!app.includes("weeklyBackupCard158()+monthSummaryCard158()"), "sin doble aviso de copia en Inicio (auditoría 160)");
  assert.ok(app.includes("backupWarningCardHtml(backupStatus"), "aviso de copia en Inicio");
  assert.ok(app.includes("Copia de seguridad semanal"));
  assert.ok(app.includes("backupReminderDays:7"), "defecto semanal");
  assert.ok(app.includes("lastBackupAt=new Date().toISOString()"), "la fecha se registra al confirmar la copia");
});

test("158 PDF por apartados: nunca Bóveda/contraseñas/documentos importantes", () => {
  const keys = f.PDF_SECTIONS158.map((x) => x[0]);
  for (const banned of ["vault", "idDocuments", "passwords", "boveda"]) assert.ok(!keys.includes(banned), banned);
  assert.ok(keys.includes("tasks") && keys.includes("transactions") && keys.includes("medicines"));
  const lines = f.pdfSectionLines158([
    { id: "x1", title: "Comprar pan", password: "secreto-ficticio", secret: "otro", photo: "data:image/png;base64,AAAA", date: "2026-12-26" },
    { id: "x2", title: "Llamar", lastDigits: "1234", token: "abc" },
  ]);
  assert.equal(lines.length, 2);
  assert.ok(!J(lines).includes("secreto-ficticio") && !J(lines).includes("base64") && !J(lines).includes("1234"));
  assert.ok(app.includes("exportSectionPdf158") && app.includes("downloadTextPdf"));
  assert.ok(app.includes("sin cifrar") && app.includes("iOS pide tu confirmación"), "aviso en claro + límite iOS");
  assert.ok(app.includes("no se genera un PDF vacío"), "error visible si no hay registros");
});

test("158 estudio sin distracciones: temporizador, pantalla limpia y salida clara", () => {
  assert.equal(f.focusTimerLabel158(1500), "25:00");
  assert.equal(f.focusTimerLabel158(61), "01:01");
  assert.equal(f.focusTimerLabel158(-5), "00:00");
  assert.ok(app.includes("openFocusStudy158") && app.includes("focus158-overlay"));
  assert.ok(app.includes("sin avisos ni bloques de Inicio hasta que salgas"));
  assert.ok(app.includes("Salir del modo sin distracciones"));
  assert.ok(app.includes("focusLog158"), "sesión registrada cifrada");
  assert.ok(css.includes(".focus158-overlay") && css.includes("font-size:16px"));
});

test("158 atajos de voz: comandos básicos, privacidad y alternativa sin voz", () => {
  const mods = [{ id: "medicines", name: "Medicinas" }, { id: "finance", name: "Gastos y presupuestos" }, { id: "calendar", name: "Calendario y tareas" }];
  assert.equal(J(f.parseVoiceCommand158("añade tarea comprar pan", mods)), J({ type: "add-task", title: "comprar pan" }));
  assert.equal(J(f.parseVoiceCommand158("Abre medicinas", mods)), J({ type: "open", id: "medicines" }));
  assert.equal(J(f.parseVoiceCommand158("busca cumpleaños", mods)), J({ type: "search", term: "cumpleanos" }));
  assert.equal(f.parseVoiceCommand158("modo viaje", mods).id, "viaje158");
  assert.equal(f.parseVoiceCommand158("resumen del mes", mods).id, "resumen158");
  assert.equal(f.parseVoiceCommand158("estudiar", mods).action, "focus-study");
  assert.equal(f.parseVoiceCommand158("papelera", mods).id, "trash");
  assert.equal(f.parseVoiceCommand158("copia de seguridad", mods).id, "settings");
  assert.equal(f.parseVoiceCommand158("algo raro sin sentido", mods).type, "unknown");
  assert.ok(app.includes("el audio podría procesarse fuera de la app"), "aviso de privacidad previo");
  assert.ok(app.includes("alternativa sin voz") && app.includes("no está disponible y no se finge"));
  assert.ok(app.includes("SpeechRecognition||window.webkitSpeechRecognition"));
});

test("158 historial de búsqueda cifrado y borrable, recientes", () => {
  assert.equal(J(f.searchHistoryAdd158(["pan"], "Leche")), J(["Leche", "pan"]));
  assert.equal(J(f.searchHistoryAdd158(["Leche", "pan"], "leche")), J(["leche", "pan"]), "sin duplicados");
  assert.equal(J(f.searchHistoryNormalize158("basura")), J([]));
  assert.equal(f.searchHistoryNormalize158(Array.from({ length: 30 }, (_, i) => "t" + i)).length, 20);
  assert.ok(app.includes("searchHistory:[]") && app.includes("clear-search-history"));
  assert.ok(app.includes("Historial y recientes") && app.includes("data-search-term"));
});

test("158 papelera 30 días: caducidad, restauración y borrado total intacto", () => {
  assert.equal(f.TRASH_RETENTION_DAYS, 30);
  assert.equal(f.trashDaysLeft158("2026-12-26", "2026-12-26"), 30);
  assert.equal(f.trashDaysLeft158("2026-11-26", "2026-12-26"), 0, "día 30 aún recuperable");
  assert.equal(f.trashDaysLeft158("2026-11-25", "2026-12-26"), -1);
  assert.equal(f.trashDaysLeft158("basura", "2026-12-26"), null, "fecha inválida no se purga");
  const trash = [{ deletedAt: "2026-11-01" }, { deletedAt: "2026-12-20" }, { deletedAt: "" }];
  assert.equal(J(f.trashExpiredIndexes158(trash, "2026-12-26")), J([0]));
  assert.ok(app.includes("purgeExpiredTrash158") && app.includes("quedan "));
  assert.ok(app.includes("Podrás recuperarlo durante 30 días"));
  assert.ok(app.includes("data-restore-trash") && app.includes("data-purge-trash"), "restaurar y borrar definitivo");
  assert.ok(app.includes("registros, papelera, archivos adjuntos"), "borrar todo incluye papelera");
});

test("158 Face ID honesto: WebAuthn si existe, maestra siempre", () => {
  assert.equal(f.faceIdSupport158({ isSecureContext: true, hasPublicKeyCredential: true, hasCredentials: true }).ok, true);
  assert.equal(f.faceIdSupport158({ isSecureContext: true, hasPublicKeyCredential: false, hasCredentials: false }).ok, false);
  assert.equal(f.faceIdSupport158({ isSecureContext: false, hasPublicKeyCredential: true, hasCredentials: true }).ok, false);
  assert.ok(app.includes("navigator.credentials.create") && app.includes("navigator.credentials.get"));
  assert.ok(app.includes("isUserVerifyingPlatformAuthenticatorAvailable"));
  assert.ok(app.includes("la contraseña maestra siempre funciona"));
  assert.ok(app.includes("no puede descifrar tus datos sin servidor"), "límite declarado");
  assert.ok(app.includes("faceIdUnlock158") && app.includes("master-unlock"), "alternativa en el bloqueo");
  assert.ok(!app.includes("faceIdCredentialId:\"\",faceIdUserHandle:\"\",searchHistory"), "orden de ajustes saneado");
});

test("158 modo viaje junta agenda, maleta, documentos y gastos", () => {
  const data = {
    projects: [{ id: "p1", title: "Viaje ficticio", kind: "Viaje", start: "2026-12-27", end: "2026-12-30" }],
    events: [{ title: "Tren ficticio", date: "2026-12-27", place: "Estación" }, { title: "Fuera", date: "2027-01-05" }],
    tasks: [{ title: "Reservar ficticio", date: "2026-12-28" }],
    packingLists: [{ title: "Maleta ficticia", items: [{ checked: true }, { checked: false }] }],
    documents: [{ title: "Billete ficticio", expiryDate: "2026-12-30" }],
    idDocuments: [{ title: "DNI ficticio", expiryDate: "2030-01-01", lastDigits: "9999" }],
    transactions: [
      { title: "Hotel ficticio", type: "Gasto", amount: 100, date: "2026-12-28", category: "Viajes" },
      { title: "Otro", type: "Gasto", amount: 5, date: "2026-12-01", category: "Ocio" },
    ],
  };
  const v = f.tripViewData158(data, "2026-12-26");
  assert.equal(v.trip.title, "Viaje ficticio");
  assert.equal(v.agenda.length, 2);
  assert.equal(J(v.packing), J([{ title: "Maleta ficticia", done: 1, total: 2 }]));
  assert.equal(v.documents.length, 2);
  assert.ok(!J(v.documents).includes("9999"), "nunca dígitos del documento");
  assert.equal(v.expenseTotal, 100);
  assert.equal(f.tripViewData158({}, "2026-12-26").trip, null);
  assert.ok(app.includes("viajePage158") && app.includes("Modo viaje"));
});

test("158 resumen del mes solo con datos locales reales", () => {
  const data = {
    transactions: [
      { type: "Gasto", amount: 40, date: "2026-12-03" },
      { type: "Ingreso", amount: 100, date: "2026-12-01" },
      { type: "Gasto", amount: 9, date: "2026-11-03" },
    ],
    habits: [{ id: "h1" }],
    habitChecks: { h1: { "2026-12-02": true, "2026-12-03": true, "2026-11-02": true } },
    dayMemories: [{ date: "2026-12-05" }],
    memories: [{ date: "2026-12-06" }, { date: "2025-12-06" }],
    settings: { focusLog158: [{ date: "2026-12-04", minutes: 25 }, { date: "2026-11-04", minutes: 50 }] },
  };
  const s = f.monthSummary158(data, "2026-12");
  assert.equal(s.expense, 40); assert.equal(s.income, 100);
  assert.equal(s.habitChecks, 2); assert.equal(s.focusMinutes, 25);
  assert.equal(s.memories, 2); assert.equal(s.hasData, true);
  const emptySummary = f.monthSummary158({}, "2026-12");
  assert.equal(emptySummary.hasData, false);
  assert.ok(app.includes("Sin datos este mes todavía"));
  assert.ok(app.includes("monthSummaryCard158") && app.includes("resumenMesPage158"));
});

test("158 versión, SW v230, pins y rutas exactas", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.160"'));
  assert.ok(sw.includes('"mi-dia-2-0-v230"'));
  assert.ok(index.includes("app.js?v=186") && index.includes("styles.css?v=74"));
  assert.ok(sw.includes("./app.js?v=186") && sw.includes("./styles.css?v=74"));
  assert.ok(preview.startsWith("Mi Todo — preview-release\nFecha: 2026-12-26\nBuild: 2.0.0-test.160\nRama: mi-dia-2-0"));
  assert.ok(preview.includes("Service Worker actualizado a v230"));
  for (const route of ['data-action="focus-study"', 'data-action="voice-shortcuts"', 'data-go="viaje158"', 'data-go="resumen158"', "🧰 Funciones nuevas"])
    assert.ok(app.includes(route), route);
  assert.ok(!app.slice(start, end).includes("confirm("), "sin confirm nativo en el bloque nuevo");
});

test("158 actualización desde test.157: datos ficticios intactos, ajustes nuevos por defecto", () => {
  const dStart = app.indexOf("const defaults=()=>({");
  const dEnd = app.indexOf("});", dStart) + 3;
  const mStart = app.indexOf("function mergeLoadedData(loaded)");
  const mEnd = app.indexOf("\n", mStart);
  assert.ok(dStart > 0 && mStart > dStart);
  const c = {};
  vm.runInNewContext(app.slice(dStart, dEnd) + "\n" + app.slice(mStart, mEnd) +
    "\n;globalThis.merge=mergeLoadedData;", c);
  const old157 = {
    tasks: [{ id: "t-ficticia", title: "Tarea ficticia", done: false }],
    trash: [{ collection: "tasks", item: { id: "t-borrada", title: "Borrada ficticia" }, deletedAt: "2026-12-20T10:00:00.000Z" }],
    settings: { name: "Nombre ficticio", backupReminderDays: 30, lastBackupAt: "2026-12-10T10:00:00.000Z", colorTheme: "papel" },
  };
  const merged = c.merge(JSON.parse(JSON.stringify(old157)));
  assert.equal(merged.tasks[0].id, "t-ficticia", "identificador intacto");
  assert.equal(merged.trash.length, 1, "papelera conservada");
  assert.equal(merged.settings.name, "Nombre ficticio");
  assert.equal(merged.settings.colorTheme, "papel");
  assert.equal(J(merged.settings.searchHistory), J([]));
  assert.equal(J(merged.settings.focusLog158), J([]));
  assert.equal(merged.settings.faceIdCredentialId, "");
  assert.equal(f.effectiveBackupReminderDays(merged.settings.backupReminderDays), 7,
    "el antiguo 30 pasa a recordatorio semanal sin tocar el dato guardado");
});
