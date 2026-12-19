/* Pruebas polish107 · Inicio: bloques enlazados a su apartado y botón
   «Finalizar» en las tareas de Inicio.
   - Render real de «Hoy y próximos avisos» (reminders.js) con datos
     ficticios: cada aviso enlaza a su módulo y solo la tarea lleva botón
     de finalizar, fuera del enlace para no navegar al pulsarlo.
   - app.js / styles.css como texto, como hacen home-links99 y reorg98:
     destinos de stats, títulos de tarea/diario, hábitos, noticias
     guardadas, resumen semanal y el manejador data-finish-task.
   Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, css, reminders] = await Promise.all([
  read("app.js"), read("styles.css"), read("reminders.js"),
]);

globalThis.window = globalThis.window || {};
await import("../reminders.js");
const Reminders = globalThis.window.MiDiaReminders;

const iso = (d) =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const TODAY = iso(new Date());

function fictitiousData(overrides = {}) {
  return {
    tasks: [{ id: "tarea-1", title: "Tarea ficticia de hoy", date: TODAY, done: false }],
    events: [{ id: "evento-1", title: "Evento ficticio", date: TODAY, time: "10:00", place: "Sitio ficticio" }],
    shifts: [{ id: "turno-1", title: "Turno ficticio", date: TODAY, kind: "Mañana", startTime: "07:00" }],
    lessons: [{ id: "clase-1", title: "Clase ficticia", date: TODAY, time: "17:00", subject: "Lengua" }],
    sports: [{
      id: "partido-1", title: "Partido ficticio", date: TODAY, time: "20:00",
      homeTeam: "Equipo A", awayTeam: "Equipo B", competition: "Liga ficticia", status: "Próximo",
    }],
    settings: {},
    ...overrides,
  };
}

/* ---------- «Hoy y próximos avisos»: cada aviso a su sitio ---------- */
test("avisos: tarea→Agenda, turno→Turnos, clase→Clases, evento y partido a su detalle", () => {
  const html = Reminders.homeCard(fictitiousData());
  assert.ok(html.includes("Hoy y próximos avisos"));
  assert.match(html, /class="reminder-text home-link" data-go="calendar"[^>]*><b>Tarea ficticia de hoy<\/b>/);
  assert.match(html, /class="reminder-text home-link" data-go="shifts"[^>]*><b>Turno ficticio<\/b>/);
  assert.match(html, /class="reminder-text home-link" data-go="classes"[^>]*><b>Clase ficticia<\/b>/);
  assert.match(html, /data-event-detail="evento-1"/);
  assert.match(html, /data-match-detail="manual-partido-1"/);
  assert.match(html, /data-go="calendar">Ir a la agenda</);
});

test("avisos: solo la tarea lleva «Finalizar» y el botón va fuera del enlace", () => {
  const html = Reminders.homeCard(fictitiousData());
  const buttons = html.match(/data-finish-task=/g) || [];
  assert.equal(buttons.length, 1, "Un solo botón de finalizar: el de la tarea");
  assert.match(html, /<button type="button" class="btn secondary reminder-finish" data-finish-task="tarea-1"[^>]*>✓ Finalizar<\/button>/);
  // Hermano del texto enlazado (</div><button), nunca dentro de un data-go:
  // pulsarlo no puede disparar la navegación a la Agenda.
  assert.match(html, /<\/div><button type="button" class="btn secondary reminder-finish" data-finish-task="tarea-1"/);
  assert.doesNotMatch(html, /<div class="reminder-row[^"]*" data-go=/, "La fila entera no es el enlace");
  // Ni evento, ni turno, ni clase, ni partido se pueden «finalizar».
  for (const id of ["evento-1", "turno-1", "clase-1", "partido-1"]) {
    assert.ok(!html.includes('data-finish-task="' + id + '"'), id + " no debe llevar Finalizar");
  }
});

test("avisos: una tarea finalizada deja de aparecer en el bloque", () => {
  const data = fictitiousData({
    tasks: [{ id: "tarea-1", title: "Tarea ficticia de hoy", date: TODAY, done: true }],
  });
  const html = Reminders.homeCard(data);
  assert.ok(!html.includes("Tarea ficticia de hoy"));
  assert.ok(!html.includes("data-finish-task"));
});

test("avisos: el código mapea cada kind a su módulo existente", () => {
  assert.match(reminders, /\{ task: "calendar", shift: "shifts", lesson: "classes" \}/);
});

/* ---------- Inicio en app.js: stats, títulos, hábitos, noticias ---------- */
test("las 4 tarjetas de resumen de Inicio enlazan a su apartado", () => {
  assert.match(app, /stat\("Tareas pendientes",pending,"✓","calendar"\)/);
  assert.match(app, /stat\("Próximos eventos",upcoming,"▦","calendar"\)/);
  assert.match(app, /stat\("Hábitos activos",habits,"◉","habits"\)/);
  assert.match(app, /stat\("Balance",money\(inc-out\),"€","finance"\)/);
  // Con destino, stat() pinta un <button data-go>; sin destino, el div de siempre.
  assert.match(app, /function stat\(l,v,i,go\)\{[^}]*'<button type="button" class="stat-card stat-card--link" data-go="'/);
  assert.match(app, /:'<div class="stat-card">'\+inner\+'<\/div>'/);
});

test("el título de la tarea enlaza a la Agenda y el de diario/recuerdo al Diario", () => {
  assert.match(app, /const goTarget=\{tasks:"calendar",diary:"diary",memories:"diary"\}\[k\]/);
  assert.match(app, /goTarget\?' data-go="'\+goTarget\+'" class="item-title-link"/);
  // El evento conserva su detalle (test.99), sin cambios.
  assert.ok(app.includes('data-event-detail="\'+esc(x.id)+\'" class="item-title-link"'));
  // El enlace es solo el título: la fila no lleva data-go, así que la
  // casilla de completar, Editar y × no navegan (data-go se resuelve
  // antes que data-edit/data-toggle en el dispatcher).
  const rowStart = app.indexOf("function itemRow(x,k){");
  const row = app.slice(rowStart, app.indexOf("function list(k,limit", rowStart));
  assert.doesNotMatch(row, /<article class="item[^>]*data-go=/);
  assert.match(row, /data-toggle="'\+k\+':'\+esc\(x\.id\)/);
  assert.match(row, /data-edit="'\+k\+':'\+esc\(x\.id\)/);
  assert.match(row, /data-delete="'\+k\+':'\+esc\(x\.id\)/);
});

test("«Para atender hoy», «Próximas tareas» y «Próximos eventos» enlazan a la Agenda", () => {
  assert.match(app, /<h3 class="home-link" data-go="calendar"[^>]*>Para atender hoy<\/h3>/);
  assert.match(app, /<h3 class="home-link" data-go="calendar"[^>]*>Próximas tareas<\/h3>/);
  assert.match(app, /<h3 class="home-link" data-go="calendar"[^>]*>Próximos eventos<\/h3>/);
  assert.match(app, /class="muted home-link" data-go="calendar"[^>]*>Y '/);
});

test("recordatorio de hábito: el título enlaza a Hábitos y «Marcar hoy» no navega", () => {
  assert.match(app, /<span class="home-link" data-go="habits"[^>]*>'\+esc\(h\.title\|\|"Hábito"\)\+'<\/span><button class="btn secondary" data-habit="/);
});

test("noticia guardada: el título es el enlace y la × queda fuera", () => {
  assert.match(app, /<b><a class="home-news-link" href="'\+safeHttpUrl\(n\.url\)\+'" target="_blank" rel="noopener noreferrer">'\+esc\(n\.title\)\+'<\/a><\/b>/);
  assert.match(app, /data-unsave-news="/);
});

test("resumen semanal: cada fila enlaza a su módulo", () => {
  assert.match(app, /weekly-summary-row--link" data-go="'\+\(\{Gastos:"finance","Tareas y agenda":"calendar","Hábitos":"habits",Turnos:"shifts"\}\[r\.label\]\|\|"advisor"\)/);
});

test("todos los destinos data-go usados en Inicio son módulos que existen", () => {
  for (const id of ["calendar", "habits", "finance", "classes", "shifts", "diary", "advisor"]) {
    assert.ok(app.includes('{id:"' + id + '"'), "Falta el módulo " + id);
  }
  // Y el dispatcher de data-go sigue llevando a setActive.
  assert.match(app, /const go=e\.target\.closest\("\[data-go\]"\);if\(go\)\{setActive\(go\.dataset\.go\);return\}/);
});

/* ---------- Finalizar tarea desde Inicio ---------- */
test("la fila de tarea no finalizada lleva botón «Finalizar» (y solo ella)", () => {
  const rowStart = app.indexOf("function itemRow(x,k){");
  const row = app.slice(rowStart, app.indexOf("function list(k,limit", rowStart));
  assert.match(row, /k==="tasks"&&!done\?'<button type="button" class="item-action item-finish" data-finish-task="'\+esc\(x\.id\)/);
  assert.match(row, />✓ Finalizar<\/button>/);
});

test("el manejador finaliza, guarda de verdad y confirma con toast", () => {
  const start = app.indexOf('e.target.closest("[data-finish-task]")');
  assert.ok(start > 0, "Falta el manejador data-finish-task");
  const handler = app.slice(start, app.indexOf("function goalsCard()", start));
  assert.match(handler, /records\("tasks"\)\.find\(z=>z\.id===btn\.dataset\.finishTask\)/);
  assert.match(handler, /x\.done=true/);
  // Misma repetición que el checkbox de la Agenda.
  assert.match(handler, /MiDiaScheduling\?\.nextRepeatDate/);
  assert.match(handler, /id:"rec-"\+x\.id\+"-"\+nextDate/);
  // Mismo guardado cifrado que completar en Agenda.
  assert.match(handler, /if\(!await save\(\)\)/);
  assert.match(handler, /toast\("✓ Tarea finalizada: «"\+x\.title\+"»\."\+\(created\?" La siguiente repetición ya está en tu agenda\.":" Ya no aparecerá en Inicio\."\)\)/);
  assert.match(handler, /render\(\)/);
});

test("si el guardado falla, se revierte y la tarea no desaparece", () => {
  const start = app.indexOf('e.target.closest("[data-finish-task]")');
  const handler = app.slice(start, app.indexOf("function goalsCard()", start));
  assert.match(handler, /const prev=\{done:x\.done,lastGenerated:x\.lastGenerated,repeatAnchorDay:x\.repeatAnchorDay\}/);
  assert.match(handler, /x\.done=prev\.done;x\.lastGenerated=prev\.lastGenerated;x\.repeatAnchorDay=prev\.repeatAnchorDay/);
  assert.match(handler, /if\(created\)data\.tasks=data\.tasks\.filter\(t=>t\.id!==created\.id\)/);
  assert.match(handler, /toast\("No se pudo guardar: «"\+x\.title\+"» sigue pendiente\./);
});

test("finalizar no usa confirm()/prompt() nativos", () => {
  const start = app.indexOf("/* Finalizar una tarea desde Inicio");
  const handler = app.slice(start, app.indexOf("function goalsCard()", start));
  assert.ok(handler.length > 500);
  assert.doesNotMatch(handler, /window\.confirm\(|[^a-zA-Z]confirm\(|prompt\(/);
});

/* ---------- Objetivos táctiles ≥44px ---------- */
test("los enlaces y botones nuevos tienen objetivo táctil de al menos 44px", () => {
  for (const cls of [
    ".home-link{cursor:pointer;min-height:44px",
    ".reminder-finish,.item-finish{min-height:44px",
    "button.stat-card--link{",
    ".item-title-link{display:flex;align-items:center;min-height:44px}",
    ".home-news-link{",
    ".weekly-summary-row--link{align-items:center}",
  ]) {
    assert.ok(css.includes(cls), "Falta el estilo " + cls);
  }
  assert.match(css, /button\.stat-card--link\{[^}]*min-height:44px/);
  assert.match(css, /\.home-news-link\{[^}]*min-height:44px/);
  assert.match(css, /\.reminder-row--link,\.weekly-summary-row--link\{cursor:pointer;min-height:44px\}/);
});
