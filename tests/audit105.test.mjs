/* Pruebas test.105 — punto 4 (aviso de instantánea compartida a
   Archivos, >7 días) y pulido de la segunda auditoría: B-11, B-15,
   B-16, B-21, B-22, B-28, B-38 y B-40. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, styles, db, security, remindersSrc] = await Promise.all([
  read("app.js"), read("styles.css"), read("db.js"), read("security.js"), read("reminders.js"),
]);

globalThis.window = globalThis.window || {};
await import("../backup97.js");
const Backup = globalThis.window.MiDiaBackup97;

const TODAY = "2026-12-19";
const daysAgo = (n) => {
  const d = new Date(TODAY + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

/* ---------- Punto 4: aviso de 7 días ---------- */

test("punto 4: sin datos no avisa; nunca compartida con datos, aviso suave una vez", () => {
  assert.equal(Backup.SNAPSHOT_SHARE_WARNING_DAYS, 7);
  assert.equal(Backup.snapshotShareWarningStatus({ hasData: false, todayIso: TODAY }).show, false);
  const never = Backup.snapshotShareWarningStatus({ hasData: true, todayIso: TODAY });
  assert.equal(never.show, true);
  assert.equal(never.reason, "never");
  const seen = Backup.snapshotShareWarningStatus({ hasData: true, todayIso: TODAY, neverHintSeen: true });
  assert.equal(seen.show, false);
  const html = Backup.snapshotShareWarningCardHtml(never);
  assert.match(html, /más de 7 días/);
  assert.match(html, /dismiss-snapshot-share-warning/);
  assert.match(html, /distinto del recordatorio de copia manual de 30 días/);
});

test("punto 4: avisa solo si pasan MÁS de 7 días y es descartable", () => {
  const at7 = Backup.snapshotShareWarningStatus({ hasData: true, todayIso: TODAY, lastSnapshotSharedAt: daysAgo(7) });
  assert.equal(at7.show, false);
  const at8 = Backup.snapshotShareWarningStatus({ hasData: true, todayIso: TODAY, lastSnapshotSharedAt: daysAgo(8) });
  assert.equal(at8.show, true);
  assert.equal(at8.reason, "overdue");
  assert.equal(at8.daysSinceLastShared, 8);
  const dismissed = Backup.snapshotShareWarningStatus({
    hasData: true, todayIso: TODAY, lastSnapshotSharedAt: daysAgo(20), dismissedUntil: "2026-12-26",
  });
  assert.equal(dismissed.show, false);
  assert.equal(dismissed.reason, "dismissed");
  const html = Backup.snapshotShareWarningCardHtml(at8, { formatDate: (iso) => iso });
  assert.match(html, /Han pasado 8 días/);
  assert.match(html, /más de 7 días/);
});

test("punto 4: no duplica el aviso de copia de 30 días y la copia manual pone a cero el de 7", () => {
  const covered = Backup.snapshotShareWarningStatus({
    hasData: true, todayIso: TODAY, lastSnapshotSharedAt: daysAgo(40), backupWarningShowing: true,
  });
  assert.equal(covered.show, false);
  assert.equal(covered.reason, "covered-by-backup-warning");
  // Copia manual confirmada hace 2 días aunque la instantánea sea vieja.
  const neverCovered = Backup.snapshotShareWarningStatus({
    hasData: true, todayIso: TODAY, backupWarningShowing: true,
  });
  assert.equal(neverCovered.show, false);
  const freshCopy = Backup.snapshotShareWarningStatus({
    hasData: true, todayIso: TODAY, lastSnapshotSharedAt: daysAgo(40), lastBackupAt: daysAgo(2),
  });
  assert.equal(freshCopy.show, false);
  assert.equal(freshCopy.source, "copy");
});

test("punto 4: markSnapshotShared/markBackupConfirmed sellan la fecha en Archivos", () => {
  const settings = { lastSnapshotSharedAt: "", lastFilesCopyAt: "", lastBackupAt: "" };
  Backup.markSnapshotShared(settings);
  assert.ok(settings.lastSnapshotSharedAt);
  assert.equal(settings.lastFilesCopyAt, settings.lastSnapshotSharedAt);
  const s2 = {};
  Backup.markBackupConfirmed(s2);
  assert.ok(s2.lastBackupAt);
  assert.equal(s2.lastFilesCopyAt, s2.lastBackupAt);
  // Cableado en app.js: compartir registra y el aviso se descarta posponiendo.
  assert.match(app, /recordSnapshotShared\(\)/);
  assert.match(app, /dismiss-snapshot-share-warning/);
  assert.match(app, /snapshotShareWarningStatus\(/);
});

/* ---------- B-11: contraste ---------- */

function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

test("B-11: texto atenuado >= 4,5:1 en claro (también sobre surface2) y en oscuro", () => {
  const mutedValues = [...styles.matchAll(/--muted:(#[0-9a-f]{6})/g)].map((m) => m[1]);
  assert.ok(mutedValues.length >= 4, "tokens --muted claro/oscuro base y cálidos");
  // Claro cálido vigente: último --muted claro es el del bloque cálido.
  assert.ok(contrast("#6e5f52", "#fffdf8") >= 4.5);
  assert.ok(contrast("#6e5f52", "#faf6ef") >= 4.5);
  assert.ok(contrast("#6e5f52", "#f7ead6") >= 4.5, "surface2 cálida: " + contrast("#6e5f52", "#f7ead6").toFixed(2));
  assert.ok(styles.includes("--muted:#6e5f52"));
  assert.ok(!styles.includes("--muted:#7a6a5d"), "el apagado anterior (4,37:1 en surface2) ya no se usa");
  assert.ok(!styles.includes("--muted:#7d8980"), "el apagado base (3,64:1) ya no se usa");
  // Oscuro intacto y AA.
  assert.ok(contrast("#b8a99b", "#2e2620") >= 4.5);
  assert.ok(contrast("#b8a99b", "#3d322a") >= 4.5);
});

/* ---------- B-15: colecciones desconocidas al restaurar ---------- */

function extractBlock(src, start) {
  const i = src.indexOf(start);
  assert.ok(i >= 0, "bloque no encontrado: " + start);
  let depth = 0, j = i;
  for (; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}") { depth--; if (depth === 0) { j++; break; } }
  }
  let end = j;
  if (src[end] === ")") end++;
  if (src[end] === ";") end++;
  return src.slice(i, end);
  throw new Error("bloque sin cerrar: " + start);
}

test("B-15: prepareBackup declara las colecciones desconocidas descartadas", () => {
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(
    extractBlock(app, "const defaults=()=>({") + "\n" +
    extractBlock(app, "function prepareBackup(raw){") + "\nthis.__fns={defaults,prepareBackup};",
    ctx,
  );
  const { defaults, prepareBackup } = ctx.__fns;
  const candidate = {
    app: "Mi Todo",
    data: {
      ...defaults(),
      tasks: [{ id: "t1", title: "Tarea ficticia" }],
      coleccionFutura: [{ id: "x1" }, { id: "x2" }],
      otraCosa: "texto ficticio",
      trash: [{ collection: "coleccionFutura", item: { id: "x1" } }],
    },
    attachments: [],
  };
  const out = prepareBackup(candidate);
  assert.equal(out.data.tasks.length, 1);
  assert.equal(out.data.coleccionFutura, undefined);
  const names = out.report.discardedCollections.map((d) => d.name + ":" + d.count);
  assert.ok(names.includes("coleccionFutura:2"), JSON.stringify(names));
  assert.ok(names.includes("otraCosa:null"));
  assert.equal(out.report.discardedTrash, 1);
  // El resultado de la restauración lo declara al usuario.
  assert.match(app, /Resultado de la restauración/);
  assert.match(app, /no conoce y no se han restaurado/);
});

/* ---------- B-16 y B-38: notificaciones ---------- */

const remindersCtx = { console };
remindersCtx.window = remindersCtx;
vm.createContext(remindersCtx);
vm.runInContext(remindersSrc, remindersCtx);
const Reminders = remindersCtx.MiDiaReminders;

test("B-16: los vencidos se agrupan en una sola notificación resumen", () => {
  const items = [1, 2, 3, 4].map((n) => ({
    kind: "reminder", title: "Mi Todo · Recordatorio",
    body: "Tarea ficticia " + n, tag: "midia-" + n, overdue: true,
  }));
  const plan = Reminders.planNotifications(items, { hideContent: false });
  assert.equal(plan.length, 1);
  assert.equal(plan[0].grouped, true);
  assert.equal(plan[0].count, 4);
  assert.match(plan[0].body, /Recordatorios vencidos \(4\)/);
  assert.match(plan[0].body, /y 1 más/);
  // Uno solo vencido: individual, como antes.
  assert.equal(Reminders.planNotifications(items.slice(0, 1), {}).length, 1);
  assert.equal(Reminders.planNotifications(items.slice(0, 1), {})[0].grouped, false);
  // Cableado: aviso visible dentro de la app con el recuento.
  assert.match(app, /recordatorios vencidos\. Revísalos en Inicio/);
});

test("B-38: ocultar contenido por defecto, sin títulos personales", () => {
  assert.equal(Reminders.hideNotificationContent({}), true);
  assert.equal(Reminders.hideNotificationContent({ hideNotificationContent: false }), false);
  const items = [
    { kind: "reminder", title: "Mi Todo · Recordatorio", body: "Cita médica ficticia", tag: "a", overdue: true },
    { kind: "reminder", title: "Mi Todo · Recordatorio", body: "Llamar a persona ficticia", tag: "b", overdue: true },
    { kind: "habit", title: "Mi Todo · Hábito", body: "Recordatorio de hábito: ficticio", tag: "c", overdue: false },
  ];
  const plan = Reminders.planNotifications(items, { hideContent: true });
  const all = JSON.stringify(plan);
  assert.ok(!all.includes("Cita médica ficticia"));
  assert.ok(!all.includes("persona ficticia"));
  assert.match(all, /2 recordatorios vencidos/);
  // Ajuste en la UI, declarado como activado por defecto.
  assert.match(app, /Ocultar el contenido en las notificaciones/);
  assert.match(app, /Activado por defecto/);
});

/* ---------- B-21: disco lleno ---------- */

test("B-21: disco lleno se distingue y no parece guardado", () => {
  assert.match(db, /full\.code = "STORAGE_FULL"/);
  assert.match(app, /error\.code==="STORAGE_FULL"/);
  assert.match(app, /No se ha guardado: el almacenamiento está lleno/);
  assert.match(app, /Sin guardar: almacenamiento lleno/);
});

/* ---------- B-22: actualización con borrador ---------- */

test("B-22: actualizar con formulario cambiado avisa antes de recargar", () => {
  assert.match(app, /function hasUnsavedFormChanges\(\)/);
  assert.match(app, /form\._initialSnapshot=formSnapshot\(form\)/);
  assert.match(app, /Tienes un formulario abierto con cambios sin guardar/);
  assert.match(app, /Actualización pospuesta/);
});

/* ---------- B-28: exportaciones en claro ---------- */

test("B-28: aviso previo descartable en .ics/CSV/PDF y diálogos propios", async () => {
  assert.match(app, /async function confirmPlainExport\(what\)/);
  assert.match(app, /en claro, sin cifrar/);
  assert.match(app, /No volver a mostrar este aviso/);
  assert.match(app, /plainExportWarningDismissed/);
  for (const label of ["archivo .ics de calendario", "archivo CSV de gastos", "PDF del resumen del Asesor", "PDF del recibo de clases"]) {
    assert.ok(app.includes(label), "falta aviso para " + label);
  }
  const reports = await read("reports.js");
  const year = await read("year.js");
  assert.match(reports, /confirmPlainExport\("el PDF del informe"\)/);
  assert.match(year, /confirmPlainExport\("el PDF de tu año"\)/);
  assert.match(remindersSrc, /confirmPlainExport\("el archivo \.ics de calendario"\)/);
  const sinComentarios = app.split("\n").filter((l) => !/nativ|nunca confirm/.test(l)).join("\n");
  assert.ok(!/(?<![\w.])confirm\(|(?<![\w.])prompt\(/.test(sinComentarios), "sin diálogos nativos");
});

/* ---------- B-40: límite de intentos en restaurar/exportar ---------- */

function securitySandbox() {
  const lockouts = new Map();
  const sandbox = {
    console,
    crypto: globalThis.crypto,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    localStorage: { getItem: () => null, removeItem() {} },
    document: { getElementById: () => null },
    MiDiaStorage: {
      async getSecurityConfig() { return { keyEnvelope: { ficticio: true } }; },
      async getSecurityLockout(scope) { return lockouts.get(scope) || null; },
      async saveSecurityLockout(scope, state) { lockouts.set(scope, { ...state }); return true; },
    },
    MiDiaCrypto: {
      iterations: 600000,
      async unwrapDataKey(_envelope, password) {
        if (password !== "contrasena-ficticia-correcta") {
          throw new Error("Contraseña incorrecta o clave dañada.");
        }
        return { ficticia: true };
      },
    },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(security, sandbox, { filename: "security.js" });
  return { api: sandbox.MiDiaSecurity, lockouts };
}

test("B-40: restaurar bloquea tras 5 intentos y el bloqueo persiste", async () => {
  const { api, lockouts } = securitySandbox();
  const raw = {
    app: "Mi Todo · Copia cifrada", formatVersion: 3,
    crypto: { keyEnvelope: { ficticio: true } }, payload: { ficticio: true },
  };
  for (let i = 0; i < 4; i++) {
    await assert.rejects(() => api.decryptEncryptedBackup(raw, "mala-ficticia"), /Contraseña incorrecta/);
  }
  await assert.rejects(() => api.decryptEncryptedBackup(raw, "mala-ficticia"), /Demasiados intentos/);
  assert.ok(lockouts.get("backup").blockedUntil > Date.now(), "bloqueo persistido en lockout-backup");
  // Ni con la contraseña buena se puede durante el bloqueo.
  await assert.rejects(
    () => api.decryptEncryptedBackup(raw, "contrasena-ficticia-correcta"),
    /Demasiados intentos/,
  );
  assert.match(db, /scope !== "backup"/);
});

test("B-40: verificar la maestra para exportar usa el bloqueo del desbloqueo", async () => {
  const { api, lockouts } = securitySandbox();
  assert.equal(typeof api.verifyMasterPassword, "function");
  for (let i = 0; i < 4; i++) {
    await assert.rejects(() => api.verifyMasterPassword("mala-ficticia"), /Contraseña incorrecta/);
  }
  await assert.rejects(() => api.verifyMasterPassword("mala-ficticia"), /Demasiados intentos/);
  assert.ok(lockouts.get("master").blockedUntil > Date.now());
  assert.match(security, /await verifyMasterPassword\(password\);/);
});

test("B1 regresión: el submit de formularios declara key (sin ReferenceError en strict)", async () => {
  const app = await read("app.js");
  assert.match(app, /const key=f\.dataset\.key/);
  assert.doesNotMatch(app, /[;{]key=f\.dataset\.key/);
});
test("B2 regresión: Audiolibro copia la FileList antes de resetear el input", async () => {
  const audio = await read("audiolibro.js");
  assert.match(audio, /Array\.from\(t\.files \|\| \[\]\)/);
});
