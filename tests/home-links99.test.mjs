/* Pruebas de test.99: partidos y eventos tocables (Inicio ↔ Agenda).
   Leen app.js, sports.js, reminders.js, index.html, styles.css, sw.js y
   preview-release.txt como texto, y ejecutan las funciones puras del bloque
   PURE de app.js en un contexto aislado, como hace
   tests/security-static.test.mjs. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, html, css, sw, sports, reminders, release] = await Promise.all([
  read("app.js"), read("index.html"), read("styles.css"), read("sw.js"),
  read("sports.js"), read("reminders.js"), read("preview-release.txt"),
]);

function pureHelpers() {
  const m = app.match(/\/\* PURE-START \*\/([\s\S]*?)\/\* PURE-END \*\//);
  assert.ok(m, "Falta el bloque de funciones puras");
  const ctx = {};
  vm.runInNewContext(m[1], ctx);
  return ctx;
}

const {
  matchTitle, matchDateKey, matchTimeText, matchVenueText, manualMatch,
  allSportsMatches, findMatchById, linkedEventForMatch, matchesForDate,
  buildMatchEvent,
} = pureHelpers();

/* ---------- Datos ficticios ---------- */
const espnMatch = {
  id: "espn-test-hoy", title: "Equipo Prueba A vs Equipo Prueba D",
  home: "Equipo Prueba A", away: "Equipo Prueba D",
  date: "2026-12-10T20:00:00", status: "Programado", result: "",
  competition: "LaLiga · España", venue: "Estadio de Prueba", city: "Málaga",
  url: "https://www.espn.com/", source: "ESPN (fuente no oficial)",
};
const f1Match = {
  id: "openf1-1", title: "Gran Premio ficticio", home: "", away: "",
  date: "2026-12-10T13:00:00", status: "Programado", result: "",
  competition: "Campeonato del Mundo de Fórmula 1",
  venue: "Circuito ficticio", city: "País ficticio",
  url: "https://www.formula1.com/", source: "OpenF1",
  sessions: [{ name: "Carrera", date: "2026-12-10T13:00:00" }],
};
const cache = {
  "football:featured:0:": { fetchedAt: "2026-12-10T10:00:00Z", events: [espnMatch] },
  "football:esp.1:0:": { fetchedAt: "2026-12-10T10:00:00Z", events: [espnMatch] },
  "f1:featured:0:": { fetchedAt: "2026-12-10T10:00:00Z", events: [f1Match] },
};
const manual = [{
  id: "manual-uuid-1", title: "Partido manual de prueba", sport: "Fútbol",
  competition: "Liga ficticia", homeTeam: "Equipo Prueba A",
  awayTeam: "Equipo Prueba B", date: "2026-12-13", time: "19:00",
  venue: "Campo Municipal", status: "Próximo", result: "",
}];

/* ---------- Título del partido: nunca un « vs » vacío ---------- */
test("matchTitle muestra «Local vs Visitante» con equipos reales", () => {
  assert.equal(matchTitle(espnMatch), "Equipo Prueba A vs Equipo Prueba D");
});

test("matchTitle usa el título de la fuente cuando home/away vienen vacíos (F1)", () => {
  assert.equal(matchTitle(f1Match), "Gran Premio ficticio");
  assert.ok(!matchTitle(f1Match).includes(" vs "), "El detalle de F1 no debe decir « vs »");
});

test("matchTitle no produce « vs » con equipos vacíos ni «Por confirmar»", () => {
  assert.equal(matchTitle({ title: "Evento deportivo", home: "", away: "" }), "Evento deportivo");
  assert.equal(matchTitle({}), "Partido por confirmar");
  assert.equal(
    matchTitle({ title: "Por confirmar vs Por confirmar", home: "Por confirmar", away: "Por confirmar" }),
    "Partido por confirmar",
  );
  assert.equal(matchTitle({ home: "Equipo Prueba A", away: "" }), "Equipo Prueba A");
});

/* ---------- Fecha, hora y estadio ---------- */
test("matchDateKey y matchTimeText leen la fecha y la hora del partido", () => {
  assert.equal(matchDateKey(espnMatch), "2026-12-10");
  assert.equal(matchTimeText(espnMatch), "20:00");
  assert.equal(matchDateKey(f1Match), "2026-12-10");
  assert.equal(matchTimeText(f1Match), "13:00");
  assert.equal(matchVenueText(espnMatch), "Estadio de Prueba · Málaga");
  assert.equal(matchVenueText({ venue: "", city: "" }), "");
});

test("matchDateKey y matchTimeText aceptan fecha suelta + hora (registro manual)", () => {
  const m = manualMatch(manual[0]);
  assert.equal(matchDateKey(m), "2026-12-13");
  assert.equal(matchTimeText(m), "19:00");
  assert.equal(matchTitle(m), "Equipo Prueba A vs Equipo Prueba B");
});

/* ---------- Colección unificada y búsqueda ---------- */
test("allSportsMatches une caché y manuales sin duplicar el mismo id", () => {
  const all = allSportsMatches(cache, manual);
  assert.equal(all.length, 3, "ESPN + F1 + manual, sin duplicar el ESPN de dos cachés");
  assert.equal(all.map((e) => e.id).join(","), "openf1-1,espn-test-hoy,manual-manual-uuid-1");
  assert.equal(allSportsMatches({}, []).length, 0);
});

test("findMatchById encuentra partidos de caché y manuales", () => {
  assert.equal(findMatchById("espn-test-hoy", cache, manual).home, "Equipo Prueba A");
  assert.equal(findMatchById("openf1-1", cache, manual).title, "Gran Premio ficticio");
  assert.equal(findMatchById("manual-manual-uuid-1", cache, manual).home, "Equipo Prueba A");
  assert.equal(findMatchById("inexistente", cache, manual), null);
  assert.equal(findMatchById("", cache, manual), null);
});

/* ---------- Agenda: partidos por día, sin duplicar el vinculado ---------- */
test("matchesForDate devuelve los partidos del día y excluye el ya vinculado", () => {
  const day10 = matchesForDate(cache, manual, "2026-12-10", []);
  assert.equal(day10.length, 2, "ESPN + F1 el día 10");
  const linked = [{ id: "ev-1", title: "Equipo Prueba A vs Equipo Prueba D", date: "2026-12-10", matchId: "espn-test-hoy" }];
  assert.equal(linkedEventForMatch(linked, "espn-test-hoy").id, "ev-1");
  assert.equal(linkedEventForMatch(linked, "openf1-1"), null);
  const afterLink = matchesForDate(cache, manual, "2026-12-10", linked);
  assert.equal(afterLink.map((e) => e.id).join(","), "openf1-1");
  assert.equal(matchesForDate(cache, manual, "2026-12-13", []).length, 1, "El manual del día 13");
  assert.equal(matchesForDate(cache, manual, "2026-12-11", []).length, 0);
});

test("buildMatchEvent prepara el evento de Agenda vinculado al partido", () => {
  const ev = buildMatchEvent(espnMatch);
  assert.equal(ev.title, "Equipo Prueba A vs Equipo Prueba D");
  assert.equal(ev.date, "2026-12-10");
  assert.equal(ev.time, "20:00");
  assert.equal(ev.place, "Estadio de Prueba · Málaga");
  assert.equal(ev.category, "Deportes");
  assert.equal(ev.matchId, "espn-test-hoy");
  assert.match(ev.notes, /LaLiga/);
  assert.equal(buildMatchEvent(null), null);
  const f1 = buildMatchEvent(f1Match);
  assert.equal(f1.title, "Gran Premio ficticio");
});

/* ---------- Versiones de test.99 ---------- */
test("APP_BUILD es test.119, la caché es v189 y los pins son coherentes", () => {
  assert.match(app, /const APP_BUILD="2\.0\.0-test\.119"/);
  assert.match(sw, /mi-dia-2-0-v189/);
  assert.ok(html.includes("styles.css?v=63"));
  assert.ok(html.includes("app.js?v=145"));
  assert.ok(html.includes("sports.js?v=33"));
  assert.ok(html.includes("reminders.js?v=10"));
  assert.match(sw, /"\.\/app\.js\?v=145"/);
  assert.match(sw, /"\.\/styles\.css\?v=63"/);
  assert.match(sw, /"\.\/sports\.js\?v=33"/);
  assert.match(sw, /"\.\/reminders\.js\?v=10"/);
  assert.ok(release.includes("Build: 2.0.0-test.119"));
  assert.match(release, /Partidos y eventos tocables en Inicio/);
});

/* ---------- Inicio: tarjeta de equipos favoritos tocable ---------- */
test("la tarjeta «Tus equipos juegan» es tocable y muestra hora y estadio", () => {
  const start = app.indexOf("function favoriteTeamsCard(){");
  const fn = app.slice(start, app.indexOf("function onThisDayCard(){", start));
  assert.match(fn, /data-match-detail/);
  assert.match(fn, /matchTitle\(e\)/);
  assert.match(fn, /matchTimeText\(e\)/);
  assert.match(fn, /matchVenueText\(e\)/);
  assert.match(fn, /linkedEventForMatch\(records\("events"\),e\.id\)/);
  assert.doesNotMatch(fn, /\(e\.home\|\|""\)\+" vs " \+\(e\.away\|\|""\)/);
});

/* ---------- Filas de eventos: detalle al tocar el título ---------- */
test("itemRow hace tocable el título del evento y marca el partido vinculado", () => {
  const SQ99 = String.fromCharCode(39);
  assert.ok(app.includes('data-event-detail="' + SQ99 + '+esc(x.id)+' + SQ99 + '" class="item-title-link"'));
  assert.match(app, /<span class="pill">⚽ Partido<\/span>/);
  assert.match(app, /is-highlighted/);
  assert.match(app, /data-event-highlight/);
  // Editar y borrar siguen existiendo y no se tocan.
  assert.match(app, /data-edit="'\+k\+':'\+esc\(x\.id\)\+'">Editar · adjuntar/);
  assert.match(app, /data-delete="'\+k\+':'\+esc\(x\.id\)\+'" aria-label="Eliminar /);
});

/* ---------- Diálogos de detalle ---------- */
test("existe el diálogo propio de detalle y las funciones que lo abren", () => {
  assert.ok(html.includes('id="detailDialog"'), "index.html debe tener #detailDialog");
  assert.ok(html.includes('id="detailDialogTitle"'));
  assert.ok(html.includes('id="detailDialogBody"'));
  assert.ok(html.includes('id="detailDialogActions"'));
  for (const fn of ["openDetailDialog", "closeDetailDialog", "openMatchDetail", "openEventDetail", "addMatchToAgenda", "showEventInAgenda", "detailRows", "findMatch"]) {
    assert.match(app, new RegExp("function " + fn + "\\("), "Falta " + fn);
  }
  assert.match(app, /data-match-add-agenda/);
  assert.match(app, /data-match-view-agenda/);
  assert.match(app, /data-match-view-sports/);
  assert.match(app, /data-event-view-agenda/);
  assert.match(app, /data-event-edit/);
  assert.match(app, /data-event-view-match/);
  assert.match(app, /data-detail-close/);
});

test("el detalle del partido muestra equipos, liga, fecha y hora, estadio, estado y fuente", () => {
  const start = app.indexOf("function openMatchDetail(");
  const fn = app.slice(start, app.indexOf("async function addMatchToAgenda", start));
  for (const label of ["Fecha", "Hora", "Competición", "Estadio", "Estado", "Resultado", "Fuente"]) {
    assert.ok(fn.includes('"' + label + '"'), "El detalle debe tener la fila " + label);
  }
  assert.match(fn, /matchTitle\(m\)/);
  assert.match(fn, /matchDateKey\(m\)/);
  assert.match(fn, /matchTimeText\(m\)/);
  assert.match(fn, /matchVenueText\(m\)/);
  assert.match(fn, /linkedEventForMatch\(records\("events"\),m\.id\)/);
});

test("el detalle del evento muestra sus datos y enlaza con la Agenda y con Editar", () => {
  const start = app.indexOf("function openEventDetail(");
  const fn = app.slice(start, app.indexOf("async function removeItem", start));
  for (const label of ["Fecha", "Hora", "Categoría", "Lugar", "Notas", "Partido vinculado"]) {
    assert.ok(fn.includes('"' + label + '"'), "El detalle debe tener la fila " + label);
  }
  assert.match(fn, /data-event-view-agenda/);
  assert.match(fn, /data-event-edit/);
  assert.ok(app.includes('openForm("events",eed.dataset.eventEdit)'), "Editar debe abrir el formulario del evento");
});

test("«Añadir a Agenda» crea el evento vinculado y «Ver en Agenda» lo destaca", () => {
  const start = app.indexOf("async function addMatchToAgenda(");
  const fn = app.slice(start, app.indexOf("function showEventInAgenda", start));
  assert.match(fn, /buildMatchEvent\(m\)/);
  assert.match(fn, /matchId:fields\.matchId/);
  assert.match(fn, /records\("events"\)\.push\(ev\)/);
  assert.match(fn, /Partido añadido a la Agenda/);
  assert.match(fn, /Este partido ya está en tu Agenda/);
  const show = app.slice(app.indexOf("function showEventInAgenda"), app.indexOf("function openEventDetail"));
  assert.match(show, /calendarMode="day"/);
  assert.match(show, /highlightedEventId=ev\.id/);
  assert.match(show, /\[data-event-highlight\]/);
});

test("los detalles no usan confirm() ni prompt() nativos", () => {
  const start = app.indexOf("let detailDialogContext=null;");
  const end = app.indexOf("async function removeItem", start);
  const block = app.slice(start, end);
  assert.ok(block.length > 1000, "Bloque de detalles no encontrado");
  assert.doesNotMatch(block, /confirmDialog\(/);
  assert.doesNotMatch(block, /window\.confirm\(/);
  assert.doesNotMatch(block, /prompt\(/);
});

test("los clics en partidos y eventos se gestionan antes de data-action", () => {
  const start = app.indexOf('const md=e.target.closest("[data-match-detail]")');
  assert.ok(start > 0, "Falta el manejador de data-match-detail");
  const action = app.indexOf('const a=e.target.closest("[data-action]")', start);
  assert.ok(action > start, "El manejador debe ir antes del de data-action");
  const handlers = app.slice(start, action);
  assert.match(handlers, /data-event-detail/);
  assert.match(handlers, /data-match-add-agenda/);
  assert.match(handlers, /data-match-view-agenda/);
  assert.match(handlers, /data-event-view-agenda/);
  assert.match(handlers, /data-event-edit/);
  assert.match(handlers, /data-detail-close/);
  // Tocar un favorito o un enlace dentro de la tarjeta no abre el detalle.
  assert.match(handlers, /a,button,details,summary/);
});

/* ---------- Agenda: partidos en la vista de día y en el mes ---------- */
test("la vista de día de Agenda muestra los partidos con marca propia", () => {
  assert.match(app, /matches=matchesForDate\(\(data\.settings\.sportsHub\|\|\{\}\)\.cache\|\|\{\},records\("sports"\),key,records\("events"\)\)/);
  assert.match(app, /matches-day-card/);
  assert.match(app, /Partidos y deportes/);
  assert.match(app, /plural\(matches\.length,"partido","partidos"\)/);
});

test("las celdas del mes cuentan los partidos y les ponen su punto", () => {
  assert.match(app, /dayMatches=matchesForDate/);
  assert.match(app, /shift-dot-match/);
  assert.match(app, /partidos"/);
  assert.match(css, /\.shift-dot-match/);
});

/* ---------- Deportes: tarjetas y avisos tocables ---------- */
test("la tarjeta de Deportes es tocable sin romper los favoritos", () => {
  assert.ok(sports.includes('data-match-detail="\'+safe(e.id)+\'"'));
  assert.match(sports, /Partido por confirmar/);
  assert.match(sports, /data-fav-team/);
  assert.match(sports, /data-fav-comp/);
  assert.ok(sports.includes('data-match-detail="manual-\'+safe(e.id)+\'"'));
});

test("«Hoy y próximos avisos» enlaza partidos y eventos", () => {
  assert.match(reminders, /data-match-detail/);
  assert.match(reminders, /data-event-detail/);
  assert.match(reminders, /reminder-row--link/);
  assert.match(reminders, /reminders\.js v2/);
});

/* ---------- Estilos del detalle y del resaltado ---------- */
test("los estilos de test.99 existen", () => {
  for (const cls of [".item-title-link", ".item.is-highlighted", ".detail-rows", ".detail-dialog-card", ".match-row[data-match-detail]"]) {
    assert.ok(css.includes(cls), "Falta el estilo " + cls);
  }
});

/* ---------- Notas de la versión ---------- */
test("preview-release.txt describe los enlaces de test.99", () => {
  assert.match(release, /Detalle de evento/);
  assert.match(release, /Los partidos aparecen en la Agenda/);
  assert.match(release, /Hoy y próximos avisos/);
  assert.match(release, /Service Worker actualizado a v171/);
});
