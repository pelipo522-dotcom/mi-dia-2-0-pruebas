/* Pruebas de la línea C de test.101 (auditoría, hallazgos A-09, A-10, A-11,
   A-16, A-18, A-30, A-31 y A-32): fechas locales y DST, duck-type de Date
   de otro reino V8, partidos manuales en los avisos, código muerto, error
   de TV en español y lista de canales conservada tras fallar la EPG, y
   botón × para borrar eventos manuales de Deportes.
   Todos los datos son ficticios. Las pruebas de fechas usan la zona
   horaria de España (Europe/Madrid), donde se producen los cambios de
   hora; la suite corre en UTC, así que se fija aquí (cada archivo de
   tests corre en su propio proceso). */
process.env.TZ = "Europe/Madrid";

import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

globalThis.window = globalThis.window || {};
await import("../courses.js");
await import("../tv.js");
await import("../reminders.js");
await import("../scheduling.js");
await import("../year.js");
await import("../sports.js");
await import("../finance96.js");
await import("../reports.js");
await import("../sudoku.js");
const { MiDiaCourses } = globalThis.window;
const TV = globalThis.window.MiDiaTv;
const P = TV.pure;
const Reminders = globalThis.window.MiDiaReminders;
const { MiDiaScheduling } = globalThis.window;
const Y = globalThis.window.MiDiaYear;
const Sports = globalThis.window.MiDiaSports;

/* ---------- A-09 · courses.js usa la fecha local, no UTC ---------- */
test("A-09 localTodayIso devuelve la fecha local a las 00:30, no la de UTC", () => {
  // 9 dic 2026, 00:30 en Madrid (UTC+1): en UTC aún es 8 dic 23:30.
  assert.equal(MiDiaCourses.localTodayIso(new Date(2026, 11, 9, 0, 30)), "2026-12-09");
  // 1 jul 2026, 00:30 en Madrid (UTC+2): en UTC aún es 30 jun 22:30.
  assert.equal(MiDiaCourses.localTodayIso(new Date(2026, 6, 1, 0, 30)), "2026-07-01");
  // Mediodía: coincide con UTC, no hay ambigüedad.
  assert.equal(MiDiaCourses.localTodayIso(new Date(2026, 11, 9, 12, 0)), "2026-12-09");
});

test("A-09 courses.js ya no calcula «hoy» con toISOString()", async () => {
  const src = await read("courses.js");
  assert.doesNotMatch(src, /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/);
});

/* ---------- A-10 · tv.js tomorrowKey por calendario local ---------- */
test("A-10 tomorrowKey la noche del cambio a horario de invierno devuelve mañana", () => {
  // Domingo 25-10-2026, 00:30 (aún horario de verano, UTC+2): el día dura
  // 25 h, así que «ahora + 86400000 ms» caería aún en el 25.
  assert.equal(P.tomorrowKey(new Date(2026, 9, 25, 0, 30).getTime()), "2026-10-26");
  assert.equal(P.tomorrowKey(new Date(2026, 9, 25, 1, 0).getTime()), "2026-10-26");
  assert.equal(P.tomorrowKey(new Date(2026, 9, 24, 12, 0).getTime()), "2026-10-25");
});

test("A-10 tomorrowKey la noche del cambio a horario de verano no se salta un día", () => {
  // Sábado 28-03-2026, 23:30 (UTC+1): el día siguiente dura 23 h, así que
  // «ahora + 86400000 ms» caería ya en el 30.
  assert.equal(P.tomorrowKey(new Date(2026, 2, 28, 23, 30).getTime()), "2026-03-29");
});

test("A-10 tomorrowKey en un día normal y sin argumento", () => {
  assert.equal(P.tomorrowKey(new Date(2026, 11, 10, 23, 30).getTime()), "2026-12-11");
  assert.equal(P.tomorrowKey(new Date(2026, 11, 31, 10, 0).getTime()), "2027-01-01");
  assert.match(P.tomorrowKey(), /^\d{4}-\d{2}-\d{2}$/);
});

test("A-10 tv.js ya no suma 86400000 ms para calcular mañana", async () => {
  const src = await read("tv.js");
  assert.doesNotMatch(src, /Date\.now\(\) \+ 86400000/);
});

/* ---------- A-11 · duck-type de Date en reminders, scheduling y year ---------- */
test("A-11 upcomingItems acepta un Date de otro reino V8 como «ahora»", () => {
  const otherRealmNow = vm.runInNewContext("new Date(2027, 2, 15, 9, 0, 0)");
  assert.equal(otherRealmNow instanceof Date, false, "Debe ser un Date de otro reino");
  const up = Reminders._test.upcomingItems({
    tasks: [{ id: "t1", title: "Tarea ficticia", date: "2027-03-15", done: false }],
    events: [], shifts: [], lessons: [], sports: [], settings: {}
  }, otherRealmNow);
  assert.equal(up.today.length, 1);
  assert.equal(up.today[0].title, "Tarea ficticia");
  assert.equal(up.today[0].date, "2027-03-15");
});

test("A-11 upcomingItems sin fecha válida sigue usando la hora real sin romperse", () => {
  const up = Reminders._test.upcomingItems({ tasks: [], events: [], shifts: [], lessons: [], sports: [], settings: {} }, "no-es-una-fecha");
  assert.deepEqual(Object.keys(up).sort(), ["next", "overdue", "today"]);
  const up2 = Reminders._test.upcomingItems({ tasks: [], events: [], shifts: [], lessons: [], sports: [], settings: {} });
  assert.ok(Array.isArray(up2.today));
});

test("A-11 habitsDueForReminder acepta un Date de otro reino V8", () => {
  const otherRealmNow = vm.runInNewContext("new Date(2027, 2, 15, 9, 0, 0)");
  assert.equal(otherRealmNow instanceof Date, false, "Debe ser un Date de otro reino");
  const habit = { id: "h1", title: "Hábito ficticio", reminderHour: "08:00" };
  const due = MiDiaScheduling.habitsDueForReminder([habit], {}, otherRealmNow, {});
  assert.deepEqual(due, [habit]);
});

test("A-11 habitsDueForReminder con texto ISO o inválido mantiene su comportamiento", () => {
  const habit = { id: "h1", title: "Hábito ficticio", reminderHour: "08:00" };
  assert.deepEqual(MiDiaScheduling.habitsDueForReminder([habit], {}, "2027-03-15T09:00", {}), [habit]);
  assert.deepEqual(MiDiaScheduling.habitsDueForReminder([habit], {}, "2027-03-15T07:00", {}), [], "A las 07:00 aún no toca avisar");
  assert.deepEqual(MiDiaScheduling.habitsDueForReminder([habit], {}, "no-es-una-fecha", {}), []);
  assert.deepEqual(MiDiaScheduling.habitsDueForReminder([habit], {}, null, {}), []);
});

test("A-11 yearStats cuenta registros fechados con un Date de otro reino V8", () => {
  const otherRealmDate = vm.runInNewContext("new Date(2026, 5, 15, 10, 0, 0)");
  assert.equal(otherRealmDate instanceof Date, false, "Debe ser un Date de otro reino");
  const stats = Y.yearStats({
    tasks: [{ id: "k1", title: "Tarea ficticia", done: true, date: otherRealmDate }],
    transactions: [], habits: [], habitChecks: {}
  }, 2026);
  assert.equal(stats.tasksTotal, 1);
  assert.equal(stats.tasksCompleted, 1);
});

test("A-11 yearStats cuenta registros con un objeto fecha válido (duck-type)", () => {
  const dateLike = { getTime: () => Date.UTC(2026, 5, 15), getFullYear: () => 2026 };
  const stats = Y.yearStats({
    tasks: [{ id: "k1", title: "Tarea ficticia", done: true, date: dateLike }],
    transactions: [], habits: [], habitChecks: {}
  }, 2026);
  assert.equal(stats.tasksTotal, 1);
});

/* ---------- A-16 · partidos manuales en «Hoy y próximos avisos» ---------- */
test("A-16 upcomingItems incluye los partidos manuales de Deportes de hoy y de los 2 días siguientes", () => {
  const otherRealmNow = vm.runInNewContext("new Date(2027, 2, 15, 9, 0, 0)");
  const data = {
    tasks: [], events: [
      { id: "ev-linked", title: "Partido en Agenda", date: "2027-03-15", time: "21:00", matchId: "manual-m-linked" }
    ],
    shifts: [], lessons: [],
    sports: [
      { id: "m-hoy", title: "", sport: "Fútbol", competition: "Liga ficticia", homeTeam: "Equipo Prueba A", awayTeam: "Equipo Prueba B", date: "2027-03-15", time: "19:00", venue: "Campo Municipal", status: "Próximo" },
      { id: "m-manana", title: "Partido de mañana ficticio", sport: "Baloncesto", competition: "Liga ficticia", homeTeam: "Equipo C", awayTeam: "Equipo D", date: "2027-03-16", time: "20:30", venue: "Pabellón ficticio", status: "Próximo" },
      { id: "m-fin", title: "Partido terminado ficticio", sport: "Fútbol", competition: "Liga ficticia", homeTeam: "Equipo E", awayTeam: "Equipo F", date: "2027-03-15", time: "18:00", venue: "", status: "Finalizado" },
      { id: "m-cancelado", title: "Partido cancelado ficticio", sport: "Fútbol", competition: "Liga ficticia", homeTeam: "Equipo G", awayTeam: "Equipo H", date: "2027-03-15", time: "18:00", venue: "", status: "Cancelado" },
      { id: "m-linked", title: "Partido ya en Agenda", sport: "Fútbol", competition: "Liga ficticia", homeTeam: "Equipo I", awayTeam: "Equipo J", date: "2027-03-15", time: "21:00", venue: "", status: "Próximo" }
    ],
    settings: {
      sportsHub: {
        cache: {
          "football:featured:0:": {
            fetchedAt: "2027-03-15T08:00:00Z",
            events: [{ id: "espn-1", title: "Equipo X vs Equipo Y", date: "2027-03-15T18:00:00", status: "Programado", competition: "LaLiga · España" }]
          }
        }
      }
    }
  };
  const up = Reminders._test.upcomingItems(data, otherRealmNow);
  const todayTitles = up.today.map((r) => r.title);
  assert.ok(todayTitles.includes("Equipo Prueba A vs Equipo Prueba B"), "El partido manual de hoy debe avisar");
  assert.ok(todayTitles.includes("Equipo X vs Equipo Y"), "El partido de la caché sigue avisando");
  assert.ok(!todayTitles.includes("Partido terminado ficticio"), "El finalizado no avisa");
  assert.ok(!todayTitles.includes("Partido cancelado ficticio"), "El cancelado no avisa");
  assert.ok(!todayTitles.includes("Partido ya en Agenda"), "El ya añadido a la Agenda no se duplica");
  const manual = up.today.find((r) => r.title === "Equipo Prueba A vs Equipo Prueba B");
  assert.equal(manual.kind, "sport");
  assert.equal(manual.id, "manual-m-hoy", "El id enlaza con el detalle del partido manual");
  assert.equal(manual.time, "19:00");
  assert.match(manual.detail, /Liga ficticia/);
  assert.match(manual.detail, /Campo Municipal/);
  assert.equal(up.next.length, 1);
  assert.equal(up.next[0].date, "2027-03-16");
  assert.equal(up.next[0].items.length, 1);
  assert.equal(up.next[0].items[0].title, "Partido de mañana ficticio");
  assert.equal(up.next[0].items[0].time, "20:30");
});

/* ---------- A-18 · código muerto eliminado (parte de módulos) ---------- */
test("A-18 fmtDate de finance96.js, datasetName de reports.js y cloneGrid de sudoku.js ya no existen", async () => {
  const [finance96, reports, sudoku] = await Promise.all([read("finance96.js"), read("reports.js"), read("sudoku.js")]);
  assert.doesNotMatch(finance96, /function fmtDate\s*\(/);
  assert.doesNotMatch(reports, /function datasetName\s*\(/);
  assert.doesNotMatch(sudoku, /function cloneGrid\s*\(/);
});

test("A-18 los tres módulos siguen exponiendo su contrato tras la limpieza", () => {
  assert.equal(typeof globalThis.window.MiDiaFinance96.transactionsToCsv, "function");
  assert.equal(typeof globalThis.window.MiDiaReports.mount, "function");
  assert.equal(typeof globalThis.window.MiDiaSudoku.solveSudoku, "function");
});

/* ---------- A-30 · error de TV en español ---------- */
test("A-30 describeTvFailure traduce «Failed to fetch» a español y no duplica el fallo", () => {
  const msg = P.describeTvFailure(new Error("Failed to fetch"), new Error("Failed to fetch"));
  assert.doesNotMatch(msg, /Failed to fetch/);
  assert.doesNotMatch(msg, /Respaldo:/);
  assert.match(msg, /conexión a Internet/);
  assert.equal(msg, P.describeTvFailure(new Error("Failed to fetch"), new Error("Load failed")), "Dos fallos de red iguales se muestran una sola vez");
});

test("A-30 describeTvFailure conserva los mensajes propios en español y traduce los HTTP", () => {
  const msg = P.describeTvFailure(new Error("La guía primaria no trae programas."), new Error("Failed to fetch"));
  assert.match(msg, /La guía primaria no trae programas\./);
  assert.doesNotMatch(msg, /Failed to fetch/);
  assert.equal(P.describeTvFailure(new Error("HTTP 503"), new Error("HTTP 503")), "La guía respondió con un error (HTTP 503). Inténtalo más tarde.");
  assert.match(P.describeTvFailure(null, null), /No se pudo descargar la guía/);
});

/* ---------- A-31 · la lista de canales se conserva tras fallar la EPG ---------- */
function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    handlers,
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector() { return null; }
  };
}

test("A-31 tras fallar la EPG se conservan los 23 canales, Hoy/Mañana, el filtro y Reintentar", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Failed to fetch"); };
  try {
    const root = fakeRoot();
    await TV.mount(root, {}, async () => {}, {});
    assert.match(root.innerHTML, /Programación no disponible temporalmente/);
    assert.doesNotMatch(root.innerHTML, /Failed to fetch/);
    assert.doesNotMatch(root.innerHTML, /Respaldo:/);
    assert.match(root.innerHTML, /La 1/);
    assert.match(root.innerHTML, /Antena 3/);
    assert.match(root.innerHTML, /Paramount Network/);
    assert.match(root.innerHTML, /Sin datos de programación/);
    assert.match(root.innerHTML, /data-tv-day/);
    assert.match(root.innerHTML, /Mañana/);
    assert.match(root.innerHTML, /id="tvChannel"/, "El filtro por canal sigue visible");
    assert.match(root.innerHTML, /id="tvSearch"/, "La búsqueda sigue visible");
    assert.match(root.innerHTML, /Reintentar/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

/* ---------- A-32 · botón × en cada evento manual de Deportes ---------- */
test("A-32 cada fila de evento manual muestra un botón × que usa el borrado genérico", () => {
  const html = Sports.render({}, [{
    id: "m1", title: "Partido ficticio", sport: "Fútbol", competition: "Liga ficticia",
    homeTeam: "Equipo A", awayTeam: "Equipo B", date: "2026-12-13", time: "19:00",
    venue: "Campo Municipal", status: "Próximo"
  }]);
  assert.match(html, /<button[^>]*data-delete="sports:m1"[^>]*>×<\/button>/);
  assert.match(html, /aria-label="Eliminar Partido ficticio"/);
  assert.match(html, /data-match-detail="manual-m1"/, "La fila sigue abriendo el detalle");
});

test("A-32 el borrado genérico de app.js cubre la colección sports con confirmación propia", async () => {
  const app = await read("app.js");
  assert.match(app, /sports:"sports"/, "La colección sports existe en app.js");
  assert.match(app, /const del=e\.target\.closest\("\[data-delete\]"\)/, "El clic en data-delete llega al borrado genérico");
  assert.match(app, /await removeItem\(k,id\)/, "El borrado genérico guarda y usa confirmDialog");
});
