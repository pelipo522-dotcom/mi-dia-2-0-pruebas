/* Mi Día 2.0 — Viajes: presupuesto del viaje y cuenta atrás (test.96).
   Funciones puras sobre los datos que ya guarda la app, sin escribir
   nada y sin enviar nada a ningún servidor (LOPD: todo local y cifrado,
   como el resto de módulos).
   - tripBudgetSummary(project, transactions): gastos del viaje frente
     a su presupuesto. Suma dos fuentes que ya existen: los gastos
     anotados dentro del propio viaje (project.planItems con
     type "expense", los que se añaden desde "Presupuesto y gastos" en
     Viajes y proyectos) y los movimientos de Gastos vinculados a ese
     viaje con el campo tripId (ver nota sobre el vínculo más abajo).
   - nextTrip(projects, todayIso) / tripCountdownCardHtml(trip): el
     próximo viaje y su cuenta atrás en días.
   NOTA SOBRE EL VÍNCULO gasto ↔ viaje (investigado en app.js):
   - projects YA tiene presupuesto: el esquema (app.js:68) incluye
     ["budget","Presupuesto (€)","number"] y ["start","Fecha de inicio",
     "date"], así que NO hace falta ningún campo nuevo en projects.
   - projectsPage YA suma los gastos de planItems y YA muestra
     presupuesto / gastado / disponible con barra; este módulo
     centraliza ese cálculo y le añade los movimientos de Gastos.
   - transactions NO tiene ningún campo de viaje o proyecto (app.js:59:
     Concepto, Tipo, Importe, Fecha, Categoría, Pagado por, Reparto,
     Mi porcentaje, Notas, Gasto fijo, Pegatina). Por eso se propone el
     vínculo mínimo: un campo nuevo opcional `tripId` en transactions
     que guarda el id del viaje (no su título). Se elige el id y no el
     título porque el título se puede repetir entre viajes y cambia al
     editarlo, mientras que el id es estable y no ambiguo; al ser
     opcional, los movimientos antiguos sin tripId simplemente no se
     vinculan a ningún viaje y nada de lo guardado se rompe. Un gasto
     anotado en el viaje (planItems) y un movimiento de Gastos con el
     mismo tripId son dos registros distintos: no registres el mismo
     gasto en los dos sitios o se contará dos veces.
   - El presupuesto es el coste total previsto del viaje, así que los
     importes se suman completos (sin aplicar el reparto de gastos
     compartidos): si un gasto compartido solo te corresponde en parte,
     anota en el viaje solo tu parte, o deja constancia en Notas. */
(function(){
"use strict";

var VERSION = 1;

/* ---------- Dependencias inyectables (con resguardo local) ---------- */
var deps = {};

function esc(s){
  if (deps.esc) return deps.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function moneyFmt(n){
  if (deps.money) return deps.money(n);
  return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function dateFmt(iso){
  if (deps.dateText && iso) return deps.dateText(iso);
  return String(iso || "").slice(0, 10);
}
function todayIso(){
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function round2(n){
  return Math.round(Number(n) * 100) / 100;
}

/* ---------- Fechas ---------- */
/* Día válido "AAAA-MM-DD" como número de días UTC desde 1970-01-01,
   o null si no es válido (misma convención que tickets.js). */
function toDayNumber(iso){
  if (typeof iso !== "string") return null;
  var m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(day);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() !== Number(m[2]) - 1 || check.getUTCDate() !== Number(m[3])) return null;
  return Math.floor(day / 86400000);
}

/* Días que faltan desde todayIso hasta dateIso: 0 es hoy, 1 es mañana,
   un número negativo es una fecha ya pasada. null si alguna fecha no
   es válida. */
function daysUntil(dateIso, today){
  var target = toDayNumber(dateIso);
  var from = toDayNumber(today || todayIso());
  if (target === null || from === null) return null;
  return target - from;
}

/* Importe válido para sumar como gasto: número finito mayor que 0.
   Los importes no numéricos, cero o negativos no cuentan como gasto. */
function validExpenseAmount(value){
  var n = Number(value);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
}

/* ---------- 1. Presupuesto del viaje ---------- */
/* tripBudgetSummary(project, transactions) devuelve:
   { budget, spent, remaining, pct, planExpenses, linkedExpenses,
     totalExpenses }
   - budget: el presupuesto del viaje (project.budget) o 0 si no hay.
   - spent: gastos anotados en el viaje (planItems type "expense") +
     movimientos de Gastos con tripId igual al id del viaje.
   - remaining: budget - spent (negativo si se ha superado).
   - pct: porcentaje gastado del presupuesto con un decimal, o null
     cuando el viaje no tiene presupuesto (no se puede calcular).
   - planExpenses / linkedExpenses / totalExpenses: número de gastos
     contados en cada fuente y en total.
   No modifica los datos recibidos. Un proyecto nulo o sin id devuelve
   todo a cero con pct null. */
function tripBudgetSummary(project, transactions){
  var out = { budget: 0, spent: 0, remaining: 0, pct: null,
    planExpenses: 0, linkedExpenses: 0, totalExpenses: 0 };
  if (!project || typeof project !== "object") return out;
  var budget = Number(project.budget);
  out.budget = Number.isFinite(budget) && budget > 0 ? round2(budget) : 0;
  var spent = 0;
  var planItems = Array.isArray(project.planItems) ? project.planItems : [];
  for (var i = 0; i < planItems.length; i++){
    var entry = planItems[i] || {};
    if (entry.type !== "expense") continue;
    var amount = validExpenseAmount(entry.amount);
    if (amount > 0){
      spent += amount;
      out.planExpenses++;
    }
  }
  var projectId = String(project.id || "");
  if (projectId){
    var list = Array.isArray(transactions) ? transactions : [];
    for (var j = 0; j < list.length; j++){
      var tx = list[j] || {};
      if (tx.type !== "Gasto") continue;
      if (String(tx.tripId || "") !== projectId) continue;
      var linked = validExpenseAmount(tx.amount);
      if (linked > 0){
        spent += linked;
        out.linkedExpenses++;
      }
    }
  }
  out.spent = round2(spent);
  out.remaining = round2(out.budget - out.spent);
  out.pct = out.budget > 0 ? Math.round(out.spent / out.budget * 1000) / 10 : null;
  out.totalExpenses = out.planExpenses + out.linkedExpenses;
  return out;
}

/* ---------- 2. Cuenta atrás del viaje ---------- */
/* nextTrip(projects, todayIso): el próximo viaje. Un viaje cuenta
   cuando kind es "Viaje", tiene una fecha de inicio válida hoy o en
   el futuro y su estado no es "Cancelado" ni "Completado". Devuelve
   el viaje con la fecha de inicio más cercana (a igualdad de fecha,
   el primero por título) o null si no hay ningún viaje futuro. Un
   viaje ya empezado no es "próximo": su cuenta atrás ya pasó.
   No modifica los datos recibidos. */
function nextTrip(projects, today){
  var ref = toDayNumber(today || todayIso());
  if (ref === null) return null;
  var list = Array.isArray(projects) ? projects : [];
  var best = null;
  var bestDay = null;
  for (var i = 0; i < list.length; i++){
    var p = list[i] || {};
    if (p.kind !== "Viaje") continue;
    if (p.status === "Cancelado" || p.status === "Completado") continue;
    var start = toDayNumber(p.start);
    if (start === null || start < ref) continue;
    if (best === null || start < bestDay ||
        (start === bestDay && String(p.title || "") < String(best.title || ""))){
      best = p;
      bestDay = start;
    }
  }
  return best;
}

/* Texto de la cuenta atrás: "¡Hoy empieza …!", "Mañana empieza …"
   o "Faltan X días para …". Devuelve "" si no hay fecha válida o
   la fecha ya pasó. */
function countdownText(trip, today){
  if (!trip || typeof trip !== "object") return "";
  var days = daysUntil(trip.start, today);
  if (days === null || days < 0) return "";
  var title = String(trip.title || "tu viaje").trim() || "tu viaje";
  if (days === 0) return "¡Hoy empieza " + title + "!";
  if (days === 1) return "Mañana empieza " + title;
  return "Faltan " + days + " días para " + title;
}

/* ---------- Presentación ---------- */
/* tripCountdownCardHtml(trip, todayIso): tarjeta con la cuenta atrás
   de un viaje concreto. Devuelve "" si no hay viaje, si su fecha no
   es válida o si ya empezó. El botón lleva a Viajes y proyectos. */
function tripCountdownCardHtml(trip, today){
  if (!trip || typeof trip !== "object") return "";
  var days = daysUntil(trip.start, today);
  if (days === null || days < 0) return "";
  var text = countdownText(trip, today);
  var detail = [];
  if (trip.start) detail.push(dateFmt(trip.start));
  if (trip.end) detail.push("hasta " + dateFmt(trip.end));
  if (trip.place) detail.push(String(trip.place));
  var pill = days === 0 ? "¡Hoy!" : days === 1 ? "Mañana" : "En " + days + (days === 1 ? " día" : " días");
  return '<section class="card trip-countdown-card"><div class="section-head"><div><h3>✈️ ' + esc(text) + '</h3>' +
    '<p>' + esc(detail.join(" · ") || "Tu próximo viaje") + '</p></div>' +
    '<span class="pill">' + esc(pill) + '</span></div>' +
    '<div class="toolbar"><button class="btn secondary" data-go="projects">Ver Viajes y proyectos</button></div></section>';
}

/* tripCountdownHomeCard(projects, todayIso): busca el próximo viaje
   y devuelve su tarjeta, o "" si no hay ningún viaje futuro. Es lo
   que llama home() en app.js (mismo patrón que remindersHomeCard). */
function tripCountdownHomeCard(projects, today){
  var trip;
  try { trip = nextTrip(projects, today); }
  catch (e) { return ""; }
  if (!trip) return "";
  try { return tripCountdownCardHtml(trip, today); }
  catch (e) { return ""; }
}

/* tripBudgetHtml(project, transactions): bloque de presupuesto de un
   viaje con la misma estructura y clases que ya usa projectsPage
   (.project-budget y .project-budget-track, sin estilos nuevos).
   Devuelve "" si el viaje no tiene presupuesto ni gastos anotados.
   Si hay gastos pero no presupuesto, muestra lo gastado y avisa de
   que falta fijar el presupuesto. La barra nunca supera el 100 %. */
function tripBudgetHtml(project, transactions){
  var summary;
  try { summary = tripBudgetSummary(project, transactions); }
  catch (e) { return ""; }
  if (!project || typeof project !== "object") return "";
  if (summary.budget <= 0 && summary.spent <= 0) return "";
  var linkedLine = summary.linkedExpenses > 0
    ? '<p class="muted">' + summary.linkedExpenses + (summary.linkedExpenses === 1 ? " movimiento de Gastos vinculado a este viaje" : " movimientos de Gastos vinculados a este viaje") + ' · ' + summary.planExpenses + (summary.planExpenses === 1 ? " gasto anotado en el viaje" : " gastos anotados en el viaje") + '.</p>'
    : "";
  if (summary.budget <= 0){
    return '<div class="project-budget"><div><small>Presupuesto previsto</small><b>Sin presupuesto</b></div><div><small>Gastos anotados</small><b>' + esc(moneyFmt(summary.spent)) + '</b></div><div><small>Disponible</small><b>' + esc(moneyFmt(summary.remaining)) + '</b></div></div>' +
      '<p class="muted">Añade un presupuesto al editar el viaje para ver cuánto te queda.</p>' + linkedLine;
  }
  var width = Math.min(100, summary.pct === null ? 0 : summary.pct);
  var over = summary.remaining < 0;
  return '<div class="project-budget"><div><small>Presupuesto previsto</small><b>' + esc(moneyFmt(summary.budget)) + '</b></div><div><small>Gastos anotados</small><b>' + esc(moneyFmt(summary.spent)) + '</b></div><div><small>Disponible</small><b class="' + (over ? "negative" : "") + '">' + esc(moneyFmt(summary.remaining)) + '</b></div></div>' +
    '<div class="project-budget-track"><span style="width:' + width + '%"></span></div>' +
    (over ? '<p class="muted">Te has pasado del presupuesto por ' + esc(moneyFmt(-summary.remaining)) + '.</p>' : "") + linkedLine;
}

/* ---------- Configuración (la llama app.js al arrancar) ---------- */
function configure(opts){
  deps = opts || {};
}

window.MiDiaTrips96 = Object.freeze({
  VERSION: VERSION,
  configure: configure,
  tripBudgetSummary: tripBudgetSummary,
  nextTrip: nextTrip,
  daysUntil: daysUntil,
  countdownText: countdownText,
  tripCountdownCardHtml: tripCountdownCardHtml,
  tripCountdownHomeCard: tripCountdownHomeCard,
  tripBudgetHtml: tripBudgetHtml
});

})();
