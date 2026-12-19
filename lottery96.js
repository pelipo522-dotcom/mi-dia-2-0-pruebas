/* Mi Todo — Aviso antes del sorteo (test.96, item 9).
   A partir de los números guardados en Lotería (data.lotteryChecks),
   calcula qué sorteos caen hoy o en los próximos 2 días para avisar
   en Inicio con tiempo, y genera la tarjeta de aviso.
   Origen de las fechas (nunca inventadas):
   - Primero, la fecha del próximo sorteo que publica la fuente de
     resultados (Loterias API, herramienta get_next_draw, que lottery.js
     ya consulta en getDraws y guarda en state.next). Si el coordinador
     la pasa en nextDrawByGame, esa fecha manda y no se calcula nada.
   - Si no hay fecha de la fuente, el calendario semanal fijo de SELAE,
     el mismo que describe lottery.js para la Nacional (jueves y sábado)
     y el calendario semanal oficial de cada juego: Primitiva lunes,
     jueves y sábado; Bonoloto de lunes a sábado; Euromillones martes
     y viernes; El Gordo domingo; EuroDreams lunes y jueves; Lototurf
     domingo. Sorteos especiales de fecha fija: Navidad el 22 de
     diciembre y El Niño el 6 de enero (Nacional).
   - Juegos sin día fijo de sorteo (Quiniela, Quinigol y Quíntuple
     Plus, ligados a la jornada deportiva) NO se calculan: se omiten
     y solo aparecen si la fuente da su próximo sorteo.
   - Décimos guardados de Navidad (slug navidad) y El Niño (slug nino):
     manda la fecha exacta guardada con el décimo (drawDate), con su
     detalle de compartido/dinero/lugar si lo tiene; un décimo de un
     sorteo ya celebrado no genera aviso de «sorteo a la vista».
   Privacidad (LOPD): todo se calcula en este dispositivo a partir de
   los números ya guardados y cifrados; no se envía nada a ningún
   servidor ni se guarda nada nuevo. Sin avisos con la app cerrada:
   la tarjeta solo se muestra al abrir Inicio. */
(function(){
"use strict";

var VERSION = 1;
var WINDOW_DAYS = 2;
var DAY_MS = 24 * 60 * 60 * 1000;
var MAX_NUMBERS_IN_CARD = 2;

/* Días de semana del calendario fijo de SELAE (0 = domingo). */
var DRAW_WEEKDAYS = Object.freeze({
  nacional: [4, 6],
  primitiva: [1, 4, 6],
  bonoloto: [1, 2, 3, 4, 5, 6],
  euromillones: [2, 5],
  gordo: [0],
  eurodreams: [1, 4],
  lototurf: [0]
});
var GAME_NAMES = Object.freeze({
  nacional: "Lotería Nacional",
  navidad: "Lotería de Navidad",
  nino: "Lotería del Niño",
  primitiva: "La Primitiva",
  bonoloto: "Bonoloto",
  euromillones: "Euromillones",
  gordo: "El Gordo de la Primitiva",
  eurodreams: "EuroDreams",
  lototurf: "Lototurf"
});
/* Sorteos especiales de fecha fija: [mes, día]. */
var SPECIAL_DRAWS = Object.freeze({
  nacional: Object.freeze([[12, 22], [1, 6]]),
  navidad: Object.freeze([[12, 22]]),
  nino: Object.freeze([[1, 6]])
});
var MONTHS_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function parseDay(iso){
  if (typeof iso !== "string") return null;
  var m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(day);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() !== Number(m[2]) - 1 || check.getUTCDate() !== Number(m[3])) return null;
  return day;
}
function dayToIso(day){
  var d = new Date(day);
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}
/* Texto seguro: un objeto de una fuente externa nunca se pinta como
   [object Object]; de él solo sale su número o su literal, si lo tiene. */
function scalarText(v){
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
  if (v && typeof v === "object" && !Array.isArray(v)) {
    var keys = ["decimo", "number", "numero", "value", "es", "name", "text"];
    for (var i = 0; i < keys.length; i++) {
      var inner = scalarText(v[keys[i]]);
      if (inner) return inner;
    }
  }
  return "";
}
function esc(s){
  return scalarText(s).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtDateEs(iso){
  var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(iso || "");
  return Number(m[3]) + " de " + MONTHS_ES[Number(m[2]) - 1] + " de " + m[1];
}
function whenLabel(daysUntil){
  if (daysUntil === 0) return "Hoy";
  if (daysUntil === 1) return "Mañana";
  return "En " + daysUntil + " días";
}

function moneyText(euros){
  var n = Number(euros);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function ticketDetail(entry){
  var parts = [];
  if (entry.shared === true) {
    var people = Number(entry.sharedWith);
    parts.push(Number.isFinite(people) && people > 1 ? "compartido entre " + people : "compartido");
  }
  var mine = Number(entry.myAmount);
  if (Number.isFinite(mine) && mine > 0) parts.push("juegas " + moneyText(mine));
  var place = scalarText(entry.place).trim() || scalarText(entry.placeType).trim();
  if (place) parts.push(place);
  return parts.join(" · ");
}

/* ---------- Fecha del próximo sorteo de un juego ---------- */
/* nextDrawDate(slug, todayIso, nextDrawByGame, daysAhead) devuelve la
   fecha ISO del próximo sorteo dentro de la ventana (hoy + daysAhead
   días, por defecto 2), o null si no hay sorteo próximo o el juego no
   tiene regla verificada. nextDrawByGame es un mapa opcional
   { slug: "YYYY-MM-DD" } con la fecha que publica la fuente de
   resultados (get_next_draw); cuando es válida y no es pasada, manda
   sobre el calendario semanal. No modifica nada. */
function nextDrawDate(slug, todayIso, nextDrawByGame, daysAhead){
  var ref = parseDay(todayIso);
  if (ref === null || typeof slug !== "string") return null;
  var windowDays = Number(daysAhead);
  if (!Number.isFinite(windowDays) || windowDays < 0 || windowDays > 7) windowDays = WINDOW_DAYS;
  var limit = ref + windowDays * DAY_MS;
  if (nextDrawByGame && typeof nextDrawByGame === "object") {
    var fromSource = parseDay(String(nextDrawByGame[slug] || "").slice(0, 10));
    if (fromSource !== null && fromSource >= ref) {
      return fromSource <= limit ? dayToIso(fromSource) : null;
    }
    /* Fecha de la fuente pasada o no válida: se recurre al calendario. */
  }
  var weekdays = DRAW_WEEKDAYS[slug];
  var candidates = [];
  if (weekdays) {
    for (var off = 0; off <= 7; off++) {
      var day = ref + off * DAY_MS;
      if (weekdays.indexOf(new Date(day).getUTCDay()) >= 0) { candidates.push(day); break; }
    }
  }
  var specials = SPECIAL_DRAWS[slug] || [];
  for (var s = 0; s < specials.length; s++) {
    for (var y = 0; y <= 1; y++) {
      var year = new Date(ref).getUTCFullYear() + y;
      var special = Date.UTC(year, specials[s][0] - 1, specials[s][1]);
      if (special >= ref) candidates.push(special);
    }
  }
  if (!candidates.length) return null;
  candidates.sort(function(a, b){ return a - b; });
  var next = candidates[0];
  return next <= limit ? dayToIso(next) : null;
}

/* ---------- Sorteos próximos de los números guardados ---------- */
/* upcomingDraws(savedChecks, todayIso, nextDrawByGame, daysAhead)
   devuelve, ordenados por fecha y juego:
   [{ slug, gameName, drawDate, daysUntil, numbers: [numbersText…], count }]
   Solo incluye juegos con números guardados y sorteo dentro de la
   ventana (hoy o en los próximos 2 días por defecto). Los juegos sin
   regla verificada (Quiniela, Quinigol, Quíntuple Plus) se omiten
   salvo que la fuente dé su próximo sorteo. No modifica los datos. */
function upcomingDraws(savedChecks, todayIso, nextDrawByGame, daysAhead){
  var ref = parseDay(todayIso);
  if (ref === null) return [];
  var list = Array.isArray(savedChecks) ? savedChecks : [];
  var byGame = {};
  for (var i = 0; i < list.length; i++) {
    var entry = list[i] && typeof list[i] === "object" ? list[i] : {};
    var slug = entry.game;
    if (typeof slug !== "string" || !slug) continue;
    var numbersText = scalarText(entry.numbersText).trim();
    if (!numbersText) continue;
    var isSpecial = slug === "navidad" || slug === "nino";
    var exactDate = isSpecial && parseDay(scalarText(entry.drawDate).slice(0, 10)) !== null
      ? scalarText(entry.drawDate).slice(0, 10) : "";
    var groupKey = isSpecial ? slug + "|" + exactDate : slug;
    if (!byGame[groupKey]) {
      byGame[groupKey] = { slug: slug, exactDate: exactDate,
        gameName: scalarText(entry.gameName).trim() || GAME_NAMES[slug] || slug, numbers: [], seen: {} };
    }
    var label = numbersText;
    if (isSpecial) {
      var detail = ticketDetail(entry);
      if (detail) label += " · " + detail;
    }
    if (!byGame[groupKey].seen[label]) {
      byGame[groupKey].seen[label] = true;
      byGame[groupKey].numbers.push(label);
    }
  }
  var windowDays = Number(daysAhead);
  if (!Number.isFinite(windowDays) || windowDays < 0 || windowDays > 7) windowDays = WINDOW_DAYS;
  var out = [];
  var slugs = Object.keys(byGame);
  for (var g = 0; g < slugs.length; g++) {
    var group = byGame[slugs[g]];
    var drawDate;
    if (group.exactDate) {
      var exactDay = parseDay(group.exactDate);
      drawDate = exactDay >= ref && exactDay <= ref + windowDays * DAY_MS ? group.exactDate : null;
    } else {
      drawDate = nextDrawDate(group.slug, todayIso, nextDrawByGame, daysAhead);
    }
    if (!drawDate) continue;
    var drawDay = parseDay(drawDate);
    out.push({
      slug: group.slug,
      gameName: group.gameName,
      drawDate: drawDate,
      daysUntil: Math.round((drawDay - ref) / DAY_MS),
      numbers: group.numbers.slice(),
      count: group.numbers.length
    });
  }
  out.sort(function(a, b){
    var byDate = String(a.drawDate).localeCompare(String(b.drawDate));
    return byDate || String(a.gameName).localeCompare(String(b.gameName), "es");
  });
  return out;
}

/* ---------- Tarjeta de aviso para Inicio ---------- */
/* lotteryDrawReminderCardHtml(draws) devuelve "" si no hay sorteos
   próximos (no se muestra nada) o la tarjeta con un botón a Lotería.
   Muestra como mucho 2 números por juego y el resto como "y N más".
   Escapa todo el texto del usuario. */
function lotteryDrawReminderCardHtml(draws){
  if (!Array.isArray(draws) || !draws.length) return "";
  var rows = draws.map(function(d){
    d = d && typeof d === "object" ? d : {};
    var shown = (Array.isArray(d.numbers) ? d.numbers : []).slice(0, MAX_NUMBERS_IN_CARD);
    var extra = (Array.isArray(d.numbers) ? d.numbers.length : 0) - shown.length;
    var numbersLine = shown.map(esc).join("; ") + (extra > 0 ? " y " + extra + " más" : "");
    return "<p><b>" + esc(d.gameName) + "</b> · " + esc(whenLabel(d.daysUntil)) + ", " + esc(fmtDateEs(d.drawDate)) +
      "<br><small class=\"muted\">" + d.count + (d.count === 1 ? " número guardado" : " números guardados") +
      (numbersLine ? ": " + numbersLine : "") + "</small></p>";
  }).join("");
  return '<section class="card lottery-draw-reminder-card"><div class="section-head"><div><h3>🎟️ Sorteo a la vista</h3>' +
    "<p>Tienes números guardados para un sorteo próximo</p></div></div>" + rows +
    '<p class="muted">Recuerda comprobar tus números después del sorteo: lo único válido para cobrar es la lista oficial de SELAE y el décimo o resguardo físico.</p>' +
    '<div class="toolbar"><button class="btn primary" data-go="lottery">Ver en Lotería</button></div></section>';
}

window.MiDiaLottery96 = Object.freeze({
  VERSION: VERSION,
  WINDOW_DAYS: WINDOW_DAYS,
  DRAW_WEEKDAYS: DRAW_WEEKDAYS,
  upcomingDraws: upcomingDraws,
  nextDrawDate: nextDrawDate,
  lotteryDrawReminderCardHtml: lotteryDrawReminderCardHtml
});

})();
