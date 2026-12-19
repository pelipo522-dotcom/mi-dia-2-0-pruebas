/* Mi Todo — Módulo Lotería.
   Comprueba décimos y apuestas de los sorteos españoles con los resultados
   oficiales de SELAE, servidos por la API pública y gratuita de Loterias API
   (servidor MCP sin clave: https://api.loteriasapi.com/mcp).
   - Lotería Nacional (jueves y sábado): comprobación exacta
     con el cálculo de premios de la lista oficial (mayores, aproximaciones,
     terminaciones, pedrea y reintegro) mediante check_numbers.
   - Lotería de Navidad (22 de diciembre) y Lotería del Niño (6 de enero):
     tipos propios para guardar el décimo ANTES del sorteo (número,
     serie/fracción, compartido o no, dinero jugado y lugar de compra).
     Queda «pendiente de sorteo» y se comprueba solo, por su fecha exacta,
     con la misma fuente y la misma llamada check_numbers de la Nacional
     (al abrir Inicio y al abrir este módulo si ya se celebró). El premio
     que se anuncia es la parte de Josemi: regla de tres sobre el premio
     por décimo completo (20 €) que devuelve la fuente, según los euros
     que juega él. Si la fuente aún no publica ese sorteo, el estado es
     «sin resultados todavía», nunca «sin premio».
   - Primitiva, Bonoloto, Euromillones, El Gordo, EuroDreams y Lototurf:
     la combinación ganadora se descarga del último sorteo y la categoría
     se calcula en el dispositivo (incluye complementario, estrellas,
     clave, sueño y reintegro).
   - Quiniela, Quinigol y Quíntuple Plus: comprobación local contra los
     resultados del último sorteo.
   La fuente gratuita solo publica los 3 últimos sorteos de cada juego y no
   incluye la tabla de importes por categoría (escrutinio), así que en los
   juegos de combinaciones se muestra la categoría y se indica que el importe
   sigue el escrutinio oficial. En Nacional el importe por décimo sí es exacto.
   Privacidad (LOPD): a la fuente solo viaja el juego consultado y,
   en Lotería Nacional, Navidad y El Niño, el número del décimo con la
   fecha del sorteo (check_numbers, siempre como juego «nacional»); el
   resto de juegos se evalúa en el dispositivo contra la combinación
   descargada y sus números no salen. La recomprobación de guardados
   también se dispara sola, una vez por sesión, al abrir Inicio
   (app.js maybeCheckLotteryAlerts), así que un décimo guardado puede
   enviarse sin pulsar nada en este módulo. La serie, la fracción, si
   es compartido, los importes jugados y el lugar de compra nunca se
   envían: la parte del premio se calcula aquí.
   Las consultas se guardan cifradas en este dispositivo
   (IndexedDB, como el resto de módulos) y se borran con el diálogo de
   confirmación propio de la app. El OCR es local (Tesseract en el dispositivo).
   La comprobación es informativa: lo único válido para cobrar es la lista
   oficial de SELAE y el décimo o resguardo físico. */
(function(){
"use strict";

var VERSION = 1;
var MCP_URL = "https://api.loteriasapi.com/mcp";
var SELAE_URL = "https://www.loteriasyapuestas.es/es/resultados";
var LOTERIASAPI_CHECK_URL = "https://loteriasapi.com/comprobar";
var CACHE_MS = 30 * 60 * 1000;
var FETCH_TIMEOUT_MS = 20000;

var GAMES = [
  { slug: "nacional", name: "Lotería Nacional", kind: "nacional", icon: "🎟️",
    desc: "Décimo de 5 cifras. Sorteos de jueves y sábado ya celebrados." },
  { slug: "navidad", name: "Lotería de Navidad", kind: "especial", icon: "🎄",
    desc: "Guarda tu décimo del sorteo del 22 de diciembre y se comprobará solo.",
    month: 12, day: 22, dateLabel: "22 de diciembre" },
  { slug: "nino", name: "Lotería del Niño", kind: "especial", icon: "👑",
    desc: "Guarda tu décimo del sorteo del 6 de enero y se comprobará solo.",
    month: 1, day: 6, dateLabel: "6 de enero" },
  { slug: "primitiva", name: "La Primitiva", kind: "numbers", icon: "🎱",
    desc: "6 números del 1 al 49 + reintegro del 0 al 9.",
    main: 6, min: 1, max: 49, extraLabel: "Reintegro", extraMin: 0, extraMax: 9 },
  { slug: "bonoloto", name: "Bonoloto", kind: "numbers", icon: "🎱",
    desc: "6 números del 1 al 49 + reintegro del 0 al 9.",
    main: 6, min: 1, max: 49, extraLabel: "Reintegro", extraMin: 0, extraMax: 9 },
  { slug: "euromillones", name: "Euromillones", kind: "numbers", icon: "⭐",
    desc: "5 números del 1 al 50 + 2 estrellas del 1 al 12.",
    main: 5, min: 1, max: 50, extraLabel: "Estrellas", extraCount: 2, extraMin: 1, extraMax: 12 },
  { slug: "gordo", name: "El Gordo de la Primitiva", kind: "numbers", icon: "🎯",
    desc: "5 números del 1 al 54 + número clave del 0 al 9.",
    main: 5, min: 1, max: 54, extraLabel: "Número clave", extraMin: 0, extraMax: 9 },
  { slug: "eurodreams", name: "EuroDreams", kind: "numbers", icon: "🌙",
    desc: "6 números del 1 al 40 + número sueño del 1 al 5.",
    main: 6, min: 1, max: 40, extraLabel: "Número sueño", extraMin: 1, extraMax: 5 },
  { slug: "lototurf", name: "Lototurf", kind: "numbers", icon: "🐎",
    desc: "6 números del 1 al 31 + reintegro del 0 al 9. El caballo es una apuesta aparte.",
    main: 6, min: 1, max: 31, extraLabel: "Reintegro", extraMin: 0, extraMax: 9 },
  { slug: "quiniela", name: "La Quiniela", kind: "quiniela", icon: "⚽",
    desc: "14 partidos con 1, X o 2. El pleno al 15 exige el resultado exacto." },
  { slug: "quinigol", name: "El Quinigol", kind: "quinigol", icon: "🥅",
    desc: "6 partidos: goles de cada equipo (0, 1, 2 o M, de 3 o más)." },
  { slug: "quintuple", name: "Quíntuple Plus", kind: "quintuple", icon: "🏇",
    desc: "5 carreras: un caballo por carrera (números del 1 al 6).",
    main: 5, min: 1, max: 6 }
];

function gameBySlug(slug){
  for (var i = 0; i < GAMES.length; i++) if (GAMES[i].slug === slug) return GAMES[i];
  return GAMES[0];
}
function isSpecialGame(game){ return !!game && game.kind === "especial"; }

/* ---------- Texto seguro de datos externos ----------
   La fuente devuelve objetos donde antes se esperaba texto: p. ej.
   primerPremio = { decimo: "12714", literalPremio: { es: "1er Premio" },
   prize: 3000000 } (prize en céntimos por décimo). Pintar el objeto tal
   cual daba «[object Object]». scalarText solo deja pasar texto/números
   y, de un objeto, su campo de número o su literal en español; cualquier
   otra cosa se pinta vacía, nunca como [object Object]. */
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
/* Número premiado de primer/segundo premio: 5 cifras, con ceros a la
   izquierda si la fuente lo diera como número (5444 -> 05444). */
function prizeNumberText(p){
  var t = scalarText(p).trim();
  if (/^\d{1,5}$/.test(t)) return t.padStart(5, "0");
  return t;
}
/* Importe de un premio de la fuente: prize viene en céntimos por décimo
   (3000000 = 30.000,00 €); formattedPrize, si viene, ya es texto. */
function prizeAmountText(p){
  if (p && typeof p === "object") {
    var formatted = scalarText(p.formattedPrize).trim();
    if (formatted) return formatted;
    if (p.prize != null && Number.isFinite(Number(p.prize))) return moneyFmt(Number(p.prize));
    return scalarText(p.prize).trim();
  }
  if (typeof p === "number" && Number.isFinite(p)) return moneyFmt(p);
  return scalarText(p).trim();
}
function nacionalPrizeLine(label, p){
  var num = prizeNumberText(p);
  if (!num) return "";
  var amount = prizeAmountText(p);
  return "<p><b>" + esc(label) + ":</b> " + esc(num) + (amount ? " · " + esc(amount) : "") + "</p>";
}

/* ---------- Navidad y El Niño: fechas, campos y parte del premio ---------- */
var PLACE_TYPES = ["Administración", "Bar", "Trabajo", "En línea", "Otro"];
var MONTHS_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
var WEEKDAYS_ES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function pad2(n){ return String(n).padStart(2, "0"); }
function todayIsoLocal(now){
  var d = now instanceof Date ? now : new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}
function isoDayMs(iso){
  var m = String(iso || "").slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(ms);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() !== Number(m[2]) - 1 || check.getUTCDate() !== Number(m[3])) return null;
  return ms;
}
/* Próxima fecha del sorteo especial: hoy si es el día del sorteo; si ya
   pasó, el año siguiente (Navidad tras el 22-12; El Niño tras el 6-01,
   y en diciembre el Niño es el 6-01 del año siguiente). */
function specialDrawDate(slugOrGame, todayIso){
  var game = typeof slugOrGame === "string" ? gameBySlug(slugOrGame) : slugOrGame;
  if (!isSpecialGame(game)) return "";
  var today = isoDayMs(todayIso) != null ? String(todayIso).slice(0, 10) : todayIsoLocal();
  var year = Number(today.slice(0, 4));
  var candidate = year + "-" + pad2(game.month) + "-" + pad2(game.day);
  if (today > candidate) candidate = (year + 1) + "-" + pad2(game.month) + "-" + pad2(game.day);
  return candidate;
}
function daysUntilIso(fromIso, toIso){
  var a = isoDayMs(fromIso), b = isoDayMs(toIso);
  if (a == null || b == null) return null;
  return Math.round((b - a) / 86400000);
}
function fmtDateEsLong(iso, withWeekday){
  var ms = isoDayMs(iso);
  if (ms == null) return scalarText(iso);
  var d = new Date(ms);
  var text = d.getUTCDate() + " de " + MONTHS_ES[d.getUTCMonth()] + " de " + d.getUTCFullYear();
  return withWeekday ? WEEKDAYS_ES[d.getUTCDay()] + ", " + text : text;
}
function countdownText(days){
  if (days == null) return "";
  if (days < 0) return "sorteo ya celebrado";
  if (days === 0) return "¡es hoy!";
  if (days === 1) return "falta 1 día";
  return "faltan " + days + " días";
}
/* Euros que juega Josemi de un décimo guardado. Registros antiguos sin
   estos campos: el total guardado, o 20 € (décimo completo) si no hay
   nada; compartido sin su parte: el total entre las personas. */
function effectiveMyAmount(entry){
  if (!entry || typeof entry !== "object") return 20;
  var mine = Number(entry.myAmount);
  if (Number.isFinite(mine) && mine > 0) return mine;
  var total = Number(entry.totalAmount);
  if (!Number.isFinite(total) || total <= 0) total = 20;
  var people = Number(entry.sharedWith);
  if (entry.shared && Number.isFinite(people) && people > 1) return total / people;
  return total;
}
/* Su parte del premio: regla de tres sobre el premio por décimo completo
   de 20 € que devuelve la fuente (céntimos por décimo). */
function myPrizeCents(centsPerDecimo, entryOrMyAmount){
  var mine = typeof entryOrMyAmount === "number" ? entryOrMyAmount : effectiveMyAmount(entryOrMyAmount);
  return Math.round(Number(centsPerDecimo || 0) * (mine / 20));
}
function nacionalPrizeText(centsPerDecimo, entry){
  var mine = effectiveMyAmount(entry);
  var base = "Premio por décimo: " + moneyFmt(centsPerDecimo);
  if (mine === 20 && !(entry && entry.shared)) return base;
  return base + " · Tu parte (" + moneyFmt(Math.round(mine * 100)) + " jugados): " +
    moneyFmt(myPrizeCents(centsPerDecimo, mine));
}
function placeLabel(entry){
  if (!entry || typeof entry !== "object") return "";
  var type = scalarText(entry.placeType).trim();
  if (type === "Online") type = "En línea"; /* registros de versiones anteriores */
  var place = scalarText(entry.place).trim();
  if (type && place && type.toLowerCase() !== place.toLowerCase()) return type + " · " + place;
  return place || type;
}
/* Línea de detalle de un décimo guardado (compartido, dinero, lugar).
   Vacía en registros antiguos sin estos campos. */
function ticketDetailText(entry){
  if (!entry || typeof entry !== "object") return "";
  var parts = [];
  var serie = scalarText(entry.serie).trim(), fraccion = scalarText(entry.fraccion).trim();
  if (serie) parts.push("Serie " + serie);
  if (fraccion) parts.push("Fracción " + fraccion);
  if (entry.shared === true) {
    var people = Number(entry.sharedWith);
    parts.push(Number.isFinite(people) && people > 1 ? "Compartido entre " + people + " personas" : "Compartido");
  } else if (entry.shared === false) {
    parts.push("No compartido");
  }
  var mine = Number(entry.myAmount), total = Number(entry.totalAmount);
  if (Number.isFinite(mine) && mine > 0 && Number.isFinite(total) && total > 0 && mine !== total)
    parts.push("Juegas " + moneyFmt(Math.round(mine * 100)) + " de " + moneyFmt(Math.round(total * 100)));
  else if (Number.isFinite(mine) && mine > 0)
    parts.push("Juegas " + moneyFmt(Math.round(mine * 100)));
  else if (Number.isFinite(total) && total > 0)
    parts.push("Juegas " + moneyFmt(Math.round(total * 100)));
  var place = placeLabel(entry);
  if (place) parts.push("Comprado en: " + place);
  return parts.join(" · ");
}
/* Estado honesto de un décimo especial según su fecha y lo último que se
   supo de la fuente. Nunca da por perdido un número sin resultados. */
function ticketStatusText(entry, todayIso){
  if (!entry || typeof entry !== "object") return "";
  var game = gameBySlug(entry.game);
  if (!isSpecialGame(game)) return scalarText(entry.result);
  var drawDate = scalarText(entry.drawDate).slice(0, 10);
  var today = isoDayMs(todayIso) != null ? String(todayIso).slice(0, 10) : todayIsoLocal();
  var days = daysUntilIso(today, drawDate);
  if (entry.status === "con-premio" || entry.status === "sin-premio") return scalarText(entry.result);
  if (days != null && days > 0)
    return "Pendiente de sorteo (" + fmtDateEsLong(drawDate) + " · " + countdownText(days) + ")";
  if (entry.status === "sin-resultados")
    return "Sin resultados todavía en la fuente (sorteo del " + fmtDateEsLong(drawDate) + ")";
  if (days === 0)
    return "Pendiente de sorteo (" + fmtDateEsLong(drawDate) + " · " + countdownText(0) + ")";
  return scalarText(entry.result) || ("Pendiente de comprobar (sorteo del " + fmtDateEsLong(drawDate) + ")");
}
/* Valida el formulario de Navidad/El Niño y construye el registro a
   guardar (sin id ni fecha de creación). { error } si algo no encaja. */
function buildSpecialTicket(game, inp, todayIso){
  if (!isSpecialGame(game)) return { error: "Ese sorteo no es Navidad ni El Niño." };
  inp = inp || {};
  var decimo = String(inp.decimo || "").trim();
  if (!/^\d{5}$/.test(decimo)) return { error: "Escribe el número del décimo: 5 cifras." };
  var serie = String(inp.serie || "").trim();
  if (serie && !/^\d{1,6}$/.test(serie)) return { error: "La serie, si la pones, son solo cifras." };
  var fraccion = String(inp.fraccion || "").trim();
  if (fraccion && !/^\d{1,3}$/.test(fraccion)) return { error: "La fracción, si la pones, son solo cifras." };
  var total = parseAmount(inp.totalAmount);
  if (!Number.isFinite(total) || total <= 0) return { error: "Escribe el dinero jugado en total (un décimo completo son 20 €)." };
  total = Math.round(total * 100) / 100;
  var shared = inp.shared === true || inp.shared === "si" || inp.shared === "sí";
  var sharedWith = null, mine = total;
  if (shared) {
    sharedWith = parseInt(String(inp.sharedWith || "").trim(), 10);
    if (!Number.isFinite(sharedWith) || sharedWith < 2)
      return { error: "Si es compartido, di entre cuántas personas en total (2 o más, contándote a ti)." };
    mine = parseAmount(inp.myAmount);
    if (!Number.isFinite(mine) || mine <= 0)
      return { error: "Escribe cuánto juegas tú de ese décimo (tu parte, en euros)." };
    mine = Math.round(mine * 100) / 100;
    if (mine > total + 0.005)
      return { error: "Tu parte no puede ser más que el dinero jugado en total." };
  }
  var placeType = scalarText(inp.placeType).trim();
  if (placeType === "Online") placeType = "En línea";
  if (placeType && PLACE_TYPES.indexOf(placeType) < 0) placeType = "Otro";
  var place = scalarText(inp.place).trim().slice(0, 80);
  var drawDate = specialDrawDate(game, todayIso);
  return {
    game: game.slug, gameName: game.name, drawDate: drawDate,
    numbersText: "Décimo " + decimo, decimo: decimo,
    serie: serie, fraccion: fraccion,
    shared: shared, sharedWith: sharedWith,
    totalAmount: total, myAmount: mine,
    placeType: placeType, place: place,
    status: "pendiente",
    result: "Pendiente de sorteo (" + fmtDateEsLong(drawDate) + ")",
    winner: false, prizeText: ""
  };
}
/* Respuesta de check_numbers (Nacional/Navidad/El Niño), con la forma
   real de la fuente: additionalData.decimos[].prize en céntimos por
   décimo y additionalData.listStatus final/provisional/unavailable. */
function parseNacionalCheck(res){
  res = res && typeof res === "object" ? res : {};
  var dec = (res.additionalData && Array.isArray(res.additionalData.decimos) && res.additionalData.decimos[0]) || null;
  var cents = dec && Number.isFinite(Number(dec.prize)) ? Number(dec.prize)
    : (res.prize && Number.isFinite(Number(res.prize.prizeAmount)) ? Number(res.prize.prizeAmount) : 0);
  var listStatus = scalarText(res.additionalData && res.additionalData.listStatus).trim().toLowerCase();
  var category = scalarText(res.prize && res.prize.categoryName).trim();
  if (!category || /^premio total/i.test(category)) category = "Premio por décimo";
  return {
    cents: cents,
    isWin: !!(res.isWinner && cents > 0),
    listStatus: listStatus,
    hasResults: res.hasResults !== false && listStatus !== "unavailable",
    provisional: listStatus === "provisional",
    category: category,
    resumen: scalarText(res.resumen).trim()
  };
}

/* ---------- Cliente MCP (Loterias API, público y gratuito, sin clave) ---------- */
function parseMcpText(text){
  var data;
  try { data = JSON.parse(text); }
  catch (e) {
    var m = text.match(/data:\s*(\{.*\})/);
    if (!m) throw new Error("La fuente de resultados devolvió una respuesta no válida.");
    data = JSON.parse(m[1]);
  }
  if (data.error) throw new Error(scalarText(data.error && data.error.message) || "La fuente de resultados devolvió un error.");
  var content = data.result && data.result.content && data.result.content[0];
  if (!content || content.type !== "text") throw new Error("La fuente no devolvió resultados.");
  return typeof content.text === "string" ? JSON.parse(content.text) : content.text;
}

async function mcpCall(tool, args){
  var controller = null, timer = null;
  try {
    if (typeof AbortController !== "undefined") {
      controller = new AbortController();
      timer = setTimeout(function(){ controller.abort(); }, FETCH_TIMEOUT_MS);
    }
    var res = await fetch(MCP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "tools/call",
        params: { name: tool, arguments: args || {} } }),
      signal: controller ? controller.signal : undefined
    });
    if (!res.ok) throw new Error("La fuente de resultados no responde (HTTP " + res.status + "). Prueba de nuevo o consulta la lista oficial de SELAE.");
    return parseMcpText(await res.text());
  } catch (err) {
    if (err && err.name === "AbortError") throw new Error("La fuente de resultados tarda demasiado en responder. Comprueba la conexión e inténtalo de nuevo.");
    if (err && err.name === "TypeError") throw new Error("No se pudo conectar con la fuente de resultados. Comprueba la conexión e inténtalo de nuevo.");
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

var drawCache = {}; /* slug -> { at, draws, next } */
async function getDraws(game){
  var cached = drawCache[game.slug];
  if (cached && Date.now() - cached.at < CACHE_MS && cached.draws && cached.draws.length) return cached;
  var payload = await mcpCall("get_latest_results", { game: game.slug, limit: 3 });
  var draws = (payload && Array.isArray(payload.draws) ? payload.draws : [])
    .filter(function(d){ return d && typeof d === "object"; });
  if (!draws.length) throw new Error("La fuente no tiene resultados publicados para " + game.name + " todavía.");
  var entry = cached || {};
  entry.at = Date.now();
  entry.draws = draws;
  drawCache[game.slug] = entry;
  try {
    var next = await mcpCall("get_next_draw", { game: game.slug });
    entry.next = next;
  } catch (e) { /* el próximo sorteo es informativo; si falla no bloquea la comprobación */ }
  return entry;
}

/* ---------- Evaluación local contra la combinación ganadora ---------- */
function numList(v){ return (Array.isArray(v) ? v : []).map(function(n){ var t = scalarText(n); return t === "" ? NaN : Number(t); }).filter(function(n){ return Number.isFinite(n); }); }
function numField(v){ var t = scalarText(v); return t === "" ? NaN : Number(t); }

function evalNumbers(game, user, draw){
  var win = numList(draw.combination);
  var matched = user.main.filter(function(n){ return win.indexOf(n) >= 0; });
  var m = matched.length;
  var reint = draw.reintegro != null && Number.isFinite(numField(draw.reintegro)) ? numField(draw.reintegro) : null;
  var reintOk = reint != null && user.extra != null && Number(user.extra) === reint;
  var detail = "Has acertado " + m + " de " + win.length + " números (" + matched.join(", ") + ").";
  var noPrize = { win: false, category: "Sin premio", detail: detail + (reintOk ? "" : " Sin reintegro.") };

  if (game.slug === "primitiva" || game.slug === "bonoloto") {
    var comp = numField(draw.complementario);
    var hasComp = user.main.indexOf(comp) >= 0;
    if (m === 6) return { win: true, category: "1ª (6 aciertos)", detail: "Has acertado los 6 números." };
    if (m === 5 && hasComp) return { win: true, category: "2ª (5 aciertos + complementario)", detail: detail + " El complementario (" + comp + ") está entre tus números." };
    if (m === 5) return { win: true, category: "3ª (5 aciertos)", detail: detail };
    if (m === 4) return { win: true, category: "4ª (4 aciertos)", detail: detail };
    if (m === 3) return { win: true, category: "5ª (3 aciertos)", detail: detail };
    if (reintOk) return { win: true, category: "Reintegro", detail: "Has acertado el reintegro (" + reint + ")." };
    return noPrize;
  }
  if (game.slug === "euromillones") {
    var stars = numList(draw.estrellas);
    var userStars = Array.isArray(user.extras) ? user.extras : (user.extra != null ? [user.extra] : []);
    var s = userStars.filter(function(n){ return stars.indexOf(Number(n)) >= 0; }).length;
    var table = [[5,2,"1ª"],[5,1,"2ª"],[5,0,"3ª"],[4,2,"4ª"],[4,1,"5ª"],[3,2,"6ª"],[4,0,"7ª"],[2,2,"8ª"],[3,1,"9ª"],[3,0,"10ª"],[1,2,"11ª"],[2,1,"12ª"],[2,0,"13ª"]];
    for (var i = 0; i < table.length; i++) {
      if (m === table[i][0] && s === table[i][1])
        return { win: true, category: table[i][2] + " categoría (" + m + " números + " + s + (s === 1 ? " estrella)" : " estrellas)"), detail: detail + " Estrellas acertadas: " + s + " de 2." };
    }
    return noPrize;
  }
  if (game.slug === "gordo") {
    var clave = numField(draw.numeroClave);
    var keyOk = user.extra != null && Number(user.extra) === clave;
    var gtable = [[5,true,"1ª"],[5,false,"2ª"],[4,true,"3ª"],[4,false,"4ª"],[3,true,"5ª"],[3,false,"6ª"],[2,true,"7ª"],[2,false,"8ª"],[1,true,"9ª"],[0,true,"10ª (solo clave)"]];
    for (var j = 0; j < gtable.length; j++) {
      if (m === gtable[j][0] && keyOk === gtable[j][1])
        return { win: true, category: gtable[j][2] + " categoría", detail: detail + (keyOk ? " Has acertado el número clave (" + clave + ")." : "") };
    }
    return noPrize;
  }
  if (game.slug === "eurodreams") {
    var sueno = numField(draw.sueno);
    var dreamOk = user.extra != null && Number(user.extra) === sueno;
    var dtable = [[6,true,"1ª"],[6,false,"2ª"],[5,true,"3ª"],[5,false,"4ª"],[4,true,"5ª"],[4,false,"6ª"]];
    for (var k = 0; k < dtable.length; k++) {
      if (m === dtable[k][0] && dreamOk === dtable[k][1])
        return { win: true, category: dtable[k][2] + " categoría", detail: detail + (dreamOk ? " Has acertado el número sueño (" + sueno + ")." : "") };
    }
    return noPrize;
  }
  if (game.slug === "lototurf") {
    if (m === 6 && reintOk) return { win: true, category: "1ª (6 aciertos + reintegro)", detail: detail + " Y reintegro acertado." };
    if (m === 6) return { win: true, category: "2ª (6 aciertos)", detail: detail };
    if (m === 5 && reintOk) return { win: true, category: "3ª (5 aciertos + reintegro)", detail: detail };
    if (m === 5) return { win: true, category: "4ª (5 aciertos)", detail: detail };
    if (m === 4 && reintOk) return { win: true, category: "5ª (4 aciertos + reintegro)", detail: detail };
    if (m === 4) return { win: true, category: "6ª (4 aciertos)", detail: detail };
    if (m === 3 && reintOk) return { win: true, category: "7ª (3 aciertos + reintegro)", detail: detail };
    if (m === 3) return { win: true, category: "8ª (3 aciertos)", detail: detail };
    if (reintOk) return { win: true, category: "Reintegro", detail: "Has acertado el reintegro (" + reint + ")." };
    return noPrize;
  }
  return noPrize;
}

function evalQuiniela(userSigns, draw){
  var partidos = Array.isArray(draw.partidos) ? draw.partidos : [];
  var first14 = partidos.slice(0, 14);
  var hits = 0, rows = [];
  first14.forEach(function(p, i){
    p = p && typeof p === "object" ? p : {};
    var signo = scalarText(p.signo);
    var ok = !!userSigns[i] && !!signo && userSigns[i] === signo;
    if (ok) hits++;
    rows.push({ pos: i + 1, local: scalarText(p.local), visitante: scalarText(p.visitante), signo: signo, mine: userSigns[i] || "", ok: ok, marcador: scalarText(p.marcador) });
  });
  var pleno = partidos[14] || null;
  var cat = null;
  if (hits === 14) cat = "2ª (14 aciertos)";
  else if (hits === 13) cat = "3ª (13 aciertos)";
  else if (hits === 12) cat = "4ª (12 aciertos)";
  else if (hits === 11) cat = "5ª (11 aciertos)";
  else if (hits === 10) cat = "6ª (10 aciertos)";
  var detail = "Has acertado " + hits + " de 14 partidos." +
    (hits === 14 ? " La 1ª categoría exige además el pleno al 15, que requiere el resultado exacto del partido 15." : "") +
    (pleno ? " Partido 15 (" + scalarText(pleno.local) + " - " + scalarText(pleno.visitante) + "): signo oficial " + (scalarText(pleno.signo) || "pendiente") + "; tu pronóstico, " + (userSigns[14] || "sin marcar") + "." : "");
  return { win: !!cat, category: cat || "Sin premio", detail: detail, rows: rows };
}

function evalQuinigol(userPicks, draw){
  var partidos = Array.isArray(draw.partidos) ? draw.partidos : [];
  var hits = 0, rows = [];
  partidos.slice(0, 6).forEach(function(p, i){
    p = p && typeof p === "object" ? p : {};
    var mine = userPicks[i] || null;
    var mineSign = mine ? mine[0] + "-" + mine[1] : "";
    var signo = scalarText(p.signo);
    var ok = !!mine && mineSign === signo;
    if (ok) hits++;
    rows.push({ pos: i + 1, local: scalarText(p.local), visitante: scalarText(p.visitante), signo: signo, mine: mineSign, ok: ok, marcador: scalarText(p.marcador) });
  });
  var cat = hits === 6 ? "1ª (6 aciertos)" : hits === 5 ? "2ª (5 aciertos)" : hits === 4 ? "3ª (4 aciertos)" : hits === 3 ? "4ª (3 aciertos)" : hits === 2 ? "5ª (2 aciertos)" : null;
  return { win: !!cat, category: cat || "Sin premio", detail: "Has acertado " + hits + " de 6 partidos.", rows: rows };
}

function evalQuintuple(userNums, draw){
  var win = numList(draw.combination);
  var hits = userNums.filter(function(n, i){ return win[i] === n; }).length;
  var cat = hits === 5 ? "1ª (5 aciertos)" : hits === 4 ? "2ª (4 aciertos)" : hits === 3 ? "3ª (3 aciertos)" : null;
  return { win: !!cat, category: cat || "Sin premio",
    detail: "Has acertado " + hits + " de 5 carreras. Combinación ganadora: " + win.join(" - ") + "." };
}

/* ---------- Re-comprobación de números guardados (avisos de premio) ----------
   Navidad y El Niño se comprueban contra SU fecha exacta (antes del
   sorteo quedan pendientes sin consultar nada; celebrado pero sin
   publicar en la fuente, «sin resultados todavía»). El resto de juegos
   se re-evalúa contra el ÚLTIMO sorteo publicado de su juego, como
   siempre. Misma fuente gratuita sin clave. Nunca inventa resultados:
   si la fuente falla, el error se recoge, se muestra y se conserva el
   último estado conocido de cada décimo. */
function parseSavedNumbers(entry){
  var game = gameBySlug(entry && entry.game);
  var text = scalarText(entry && entry.numbersText) || scalarText(entry && entry.decimo);
  if (!text) return null;
  if (game.kind === "nacional" || game.kind === "especial") {
    var m = text.match(/(\d{5})/);
    return m ? { game: game.slug, decimo: m[1] } : null;
  }
  if (game.kind === "numbers" || game.kind === "quintuple") {
    var parts = text.split("·");
    var mainPart = (parts[0] || "").replace(/^Números:\s*/, "");
    var main = mainPart.split("-").map(function(v){ return parseInt(v, 10); }).filter(function(n){ return Number.isFinite(n); });
    if (main.length !== game.main) return null;
    var out = { game: game.slug, main: main, extra: null, extras: null };
    for (var i = 1; i < parts.length; i++) {
      var p = parts[i].trim();
      var nums = p.split("-").map(function(v){ return parseInt(v.replace(/[^0-9]/g, ""), 10); }).filter(function(n){ return Number.isFinite(n); });
      if (/^Reintegro:/i.test(p) && nums.length) out.extra = nums[0];
      else if (/^Estrellas:/i.test(p) && nums.length) out.extras = nums;
      else if (/^Número clave:/i.test(p) && nums.length) out.extra = nums[0];
      else if (/^Número sueño:/i.test(p) && nums.length) out.extra = nums[0];
    }
    return out;
  }
  if (game.kind === "quiniela") {
    var signs = text.replace(/^Quiniela:\s*/, "").trim().split(/\s+/);
    if (signs.length < 15) return null;
    return { game: game.slug, signs: signs.slice(0, 15) };
  }
  if (game.kind === "quinigol") {
    var picks = text.replace(/^Quinigol:\s*/, "").trim().split(/\s+/).map(function(t){ var a = t.split("-"); return { l: a[0] || "", v: a[1] || "" }; });
    if (picks.length !== 6) return null;
    return { game: game.slug, picks: picks };
  }
  return null;
}

async function checkSavedNumbers(checks){
  /* Segundo argumento opcional (pruebas / refresco manual): { todayIso, fresh }. */
  var opts = arguments[1] && typeof arguments[1] === "object" ? arguments[1] : {};
  var today = isoDayMs(opts.todayIso) != null ? String(opts.todayIso).slice(0, 10) : todayIsoLocal();
  if (opts.fresh) drawCache = {};
  var list = Array.isArray(checks) ? checks.slice() : [];
  list.sort(function(a, b){ return String((b && b.createdAt) || "").localeCompare(String((a && a.createdAt) || "")); });
  /* Los décimos de Navidad/El Niño son billetes concretos (misma cifra con
     otra serie, otra parte u otro año es otro décimo): no se deduplican
     entre sí y van primero, para que el tope no los deje fuera. El resto
     se deduplica como siempre. */
  var seen = {}, unique = [];
  var ordered = list.filter(function(e){ return isSpecialGame(gameBySlug(e && e.game)); })
    .concat(list.filter(function(e){ return !isSpecialGame(gameBySlug(e && e.game)); }));
  for (var i = 0; i < ordered.length && unique.length < 30; i++) {
    var e0 = ordered[i] || {};
    var key = isSpecialGame(gameBySlug(e0.game))
      ? "especial|" + scalarText(e0.id || (e0.game + "|" + e0.drawDate + "|" + e0.numbersText + "|" + e0.serie + "|" + e0.fraccion))
      : (e0.game || "") + "|" + (e0.numbersText || "");
    if (!seen[key]) { seen[key] = true; unique.push(e0); }
  }
  var wins = [], noPrize = [], pending = [], errors = [], updates = [];
  function baseItem(game, entry, drawDate){
    return { id: scalarText(entry && entry.id), game: game.slug, gameName: game.name,
      numbersText: scalarText(entry && entry.numbersText), drawDate: drawDate,
      detailText: ticketDetailText(entry), category: "", prizeText: "", status: "" };
  }
  function pushUpdate(entry, status, result, winner, prizeText){
    if (!entry || !entry.id) return;
    updates.push({ id: entry.id, status: status, result: result, winner: !!winner,
      prizeText: prizeText || "", checkedAt: new Date().toISOString() });
  }

  /* --- Navidad y El Niño: por su fecha exacta, nunca contra otro sorteo --- */
  var specials = [], others = [];
  unique.forEach(function(e){
    var p = parseSavedNumbers(e);
    if (!p) return;
    var game = gameBySlug(p.game);
    if (isSpecialGame(game)) specials.push({ entry: e, parsed: p, game: game });
    else others.push({ entry: e, parsed: p, game: game });
  });
  var dueSpecials = [];
  specials.forEach(function(it){
    var drawDate = scalarText(it.entry.drawDate).slice(0, 10);
    if (isoDayMs(drawDate) == null) drawDate = specialDrawDate(it.game, today);
    it.drawDate = drawDate;
    var days = daysUntilIso(today, drawDate);
    if (days != null && days > 0) {
      /* Antes del sorteo no se consulta nada: queda pendiente. */
      var itemP = baseItem(it.game, it.entry, drawDate);
      itemP.status = "pendiente";
      itemP.category = "Pendiente de sorteo (" + fmtDateEsLong(drawDate) + " · " + countdownText(days) + ")";
      pending.push(itemP);
      pushUpdate(it.entry, "pendiente", "Pendiente de sorteo (" + fmtDateEsLong(drawDate) + ")", false, "");
    } else {
      dueSpecials.push(it);
    }
  });
  if (dueSpecials.length) {
    var nacionalDraws = null, nacionalError = "";
    try {
      var nacionalEntry = await getDraws(gameBySlug("nacional"));
      nacionalDraws = nacionalEntry.draws || [];
    } catch (err) {
      nacionalError = scalarText(err && err.message) || "sin resultados";
    }
    for (var s = 0; s < dueSpecials.length; s++) {
      var sp = dueSpecials[s];
      if (nacionalError) {
        /* Fuente caída: error visible y se conserva el último estado. */
        errors.push(sp.game.name + " (" + scalarText(sp.entry.numbersText) + "): " + nacionalError);
        continue;
      }
      var found = null;
      for (var d = 0; d < nacionalDraws.length; d++) {
        if (scalarText(nacionalDraws[d] && nacionalDraws[d].drawDate).slice(0, 10) === sp.drawDate) { found = nacionalDraws[d]; break; }
      }
      if (!found) {
        var age = daysUntilIso(sp.drawDate, today);
        var itemS = baseItem(sp.game, sp.entry, sp.drawDate);
        itemS.status = "sin-resultados";
        itemS.category = age != null && age > 21
          ? "Sin resultados en la fuente: ese sorteo ya no está entre los 3 últimos que publica; consúltalo en la lista oficial de SELAE"
          : "Sin resultados todavía en la fuente (sorteo del " + fmtDateEsLong(sp.drawDate) + ")";
        pending.push(itemS);
        pushUpdate(sp.entry, "sin-resultados", itemS.category, false, "");
        continue;
      }
      try {
        var resS = await mcpCall("check_numbers", { game: "nacional",
          numbers: [parseInt(sp.parsed.decimo, 10)], drawDate: sp.drawDate });
        var parsedS = parseNacionalCheck(resS);
        if (!parsedS.hasResults || (parsedS.provisional && !parsedS.isWin)) {
          var itemProv = baseItem(sp.game, sp.entry, sp.drawDate);
          itemProv.status = "sin-resultados";
          itemProv.category = parsedS.provisional
            ? "Lista provisional todavía: aún no se puede dar por cerrado (sorteo del " + fmtDateEsLong(sp.drawDate) + ")"
            : "Sin resultados todavía en la fuente (sorteo del " + fmtDateEsLong(sp.drawDate) + ")";
          pending.push(itemProv);
          pushUpdate(sp.entry, "sin-resultados", itemProv.category, false, "");
          continue;
        }
        var itemW = baseItem(sp.game, sp.entry, sp.drawDate);
        if (parsedS.isWin) {
          itemW.status = "con-premio";
          itemW.category = parsedS.category + (parsedS.provisional ? " (lista provisional)" : "");
          itemW.prizeText = nacionalPrizeText(parsedS.cents, sp.entry);
          wins.push(itemW);
          pushUpdate(sp.entry, "con-premio", itemW.category, true, itemW.prizeText);
        } else {
          itemW.status = "sin-premio";
          itemW.category = "Sin premio";
          noPrize.push(itemW);
          pushUpdate(sp.entry, "sin-premio", "Sin premio", false, "");
        }
      } catch (err2) {
        errors.push(sp.game.name + " (" + scalarText(sp.entry.numbersText) + "): " +
          (scalarText(err2 && err2.message) || "sin resultados"));
      }
    }
  }

  /* --- Resto de juegos: contra el último sorteo publicado, como siempre --- */
  var byGame = {};
  others.forEach(function(it){ (byGame[it.parsed.game] = byGame[it.parsed.game] || []).push(it); });
  var slugs = Object.keys(byGame);
  for (var g = 0; g < slugs.length; g++) {
    var game = gameBySlug(slugs[g]);
    var draw = null;
    try {
      var entry = await getDraws(game);
      draw = (entry.draws || [])[0] || null;
      if (!draw) throw new Error("La fuente no tiene resultados publicados para " + game.name + " todavía.");
    } catch (err3) {
      byGame[slugs[g]].forEach(function(){ errors.push(game.name + ": " + (scalarText(err3 && err3.message) || "sin resultados")); });
      continue;
    }
    for (var j = 0; j < byGame[slugs[g]].length; j++) {
      var it = byGame[slugs[g]][j];
      try {
        if (game.kind === "nacional") {
          var res = await mcpCall("check_numbers", { game: "nacional",
            numbers: [parseInt(it.parsed.decimo, 10)], drawDate: scalarText(draw.drawDate) });
          var parsedN = parseNacionalCheck(res);
          var item = baseItem(game, it.entry, scalarText(draw.drawDate));
          if (!parsedN.hasResults || (parsedN.provisional && !parsedN.isWin)) {
            item.status = "sin-resultados";
            item.category = "Sin resultados todavía en la fuente";
            pending.push(item);
          } else if (parsedN.isWin) {
            item.status = "con-premio";
            item.category = parsedN.category;
            item.prizeText = nacionalPrizeText(parsedN.cents, it.entry);
            wins.push(item);
          } else {
            item.status = "sin-premio";
            item.category = "Sin premio";
            noPrize.push(item);
          }
        } else if (game.kind === "numbers") {
          var ev = evalNumbers(game, { main: it.parsed.main, extra: it.parsed.extra, extras: it.parsed.extras }, draw);
          var itemN = baseItem(game, it.entry, scalarText(draw.drawDate));
          itemN.category = ev.category; itemN.status = ev.win ? "con-premio" : "sin-premio";
          if (ev.win) wins.push(itemN); else noPrize.push(itemN);
        } else if (game.kind === "quiniela") {
          var q = evalQuiniela(it.parsed.signs, draw);
          var itemQ = baseItem(game, it.entry, scalarText(draw.drawDate));
          itemQ.category = q.category; itemQ.status = q.win ? "con-premio" : "sin-premio";
          if (q.win) wins.push(itemQ); else noPrize.push(itemQ);
        } else if (game.kind === "quinigol") {
          var qg = evalQuinigol(it.parsed.picks.map(function(p){ return [p.l, p.v]; }), draw);
          var itemG = baseItem(game, it.entry, scalarText(draw.drawDate));
          itemG.category = qg.category; itemG.status = qg.win ? "con-premio" : "sin-premio";
          if (qg.win) wins.push(itemG); else noPrize.push(itemG);
        } else if (game.kind === "quintuple") {
          var qt = evalQuintuple(it.parsed.main, draw);
          var itemT = baseItem(game, it.entry, scalarText(draw.drawDate));
          itemT.category = qt.category; itemT.status = qt.win ? "con-premio" : "sin-premio";
          if (qt.win) wins.push(itemT); else noPrize.push(itemT);
        }
      } catch (err4) {
        errors.push(game.name + " (" + scalarText(it.entry.numbersText) + "): " +
          (scalarText(err4 && err4.message) || "sin resultados"));
      }
    }
  }
  return { checked: wins.length + noPrize.length, wins: wins, noPrize: noPrize,
    pending: pending, errors: errors, updates: updates };
}

/* Aplica en el historial los estados que devuelve la comprobación
   (pendiente / sin resultados / con premio / sin premio) y lo guarda. */
function applyCheckUpdates(updates){
  if (!Array.isArray(updates) || !updates.length) return false;
  var changed = false;
  var byId = {};
  updates.forEach(function(u){ if (u && u.id) byId[u.id] = u; });
  state.history = (state.history || []).map(function(h){
    var u = h && byId[h.id];
    if (!u) return h;
    if (h.status === u.status && h.result === u.result && h.winner === u.winner && (h.prizeText || "") === (u.prizeText || "")) return h;
    changed = true;
    var copy = {};
    Object.keys(h).forEach(function(k){ copy[k] = h[k]; });
    copy.status = u.status; copy.result = u.result; copy.winner = u.winner;
    copy.prizeText = u.prizeText || ""; copy.checkedAt = u.checkedAt || copy.checkedAt || "";
    return copy;
  });
  if (changed && api && api.onChecks) api.onChecks(state.history.slice());
  return changed;
}

function alertsHtml(){
  var a = state.alerts;
  if (!a) return "";
  var html = "";
  if (a.wins && a.wins.length) {
    html += "<div class=\"lot-result\" role=\"status\"><h3>¡Tienes premio!</h3>" + a.wins.map(function(w){
      return "<p><b>" + esc(w.gameName) + " · " + esc(w.numbersText) + "</b><br>" + esc(w.category) + (w.prizeText ? " · " + esc(w.prizeText) : "") + " · sorteo del " + esc(dateFmt(w.drawDate)) + (w.detailText ? "<br><small class=\"muted\">" + esc(w.detailText) + "</small>" : "") + "</p>";
    }).join("") + "<p class=\"muted\">Lo único válido para cobrar es la lista oficial de SELAE y el décimo o resguardo físico.</p></div>";
  } else if (a.noPrize && a.noPrize.length) {
    html += "<div class=\"lot-result lost\" role=\"status\"><h3>Sin premio esta vez</h3><p>He comprobado " + a.noPrize.length + " " + (a.noPrize.length === 1 ? "número guardado" : "números guardados") + " con los resultados de su sorteo y ninguno tiene premio.</p></div>";
  }
  if (a.pending && a.pending.length) {
    html += "<div class=\"lot-result lost\" role=\"status\"><h3>Pendientes</h3>" + a.pending.map(function(w){
      return "<p><b>" + esc(w.gameName) + " · " + esc(w.numbersText) + "</b><br>" + esc(w.category) + (w.detailText ? "<br><small class=\"muted\">" + esc(w.detailText) + "</small>" : "") + "</p>";
    }).join("") + "<p class=\"muted\">Se comprobarán solos al abrir Inicio o este módulo cuando la fuente publique su sorteo.</p></div>";
  }
  if (a.errors && a.errors.length) {
    html += "<p class=\"muted\">No se pudieron comprobar todos: " + esc(a.errors.slice(0, 3).join("; ")) + (a.errors.length > 3 ? " y " + (a.errors.length - 3) + " más" : "") + ". Se conserva el último estado conocido de cada décimo.</p>";
  }
  if (!a.checked && !(a.pending && a.pending.length) && !(a.errors && a.errors.length)) {
    html += "<p class=\"muted\">No tienes números guardados para comprobar. Guarda un décimo de Navidad o El Niño, o comprueba un número, y aparecerá en «Mis números y consultas».</p>";
  }
  return html;
}

async function runSavedCheck(){
  if (state.checkingSaved) return;
  if (!(state.history || []).length) {
    state.alerts = { checked: 0, wins: [], noPrize: [], pending: [], errors: [], updates: [] };
    render();
    if (api && api.toast) api.toast("No tienes números guardados para comprobar.");
    return;
  }
  state.checkingSaved = true;
  state.alerts = null;
  render();
  if (api && api.toast) api.toast("Comprobando tus números guardados…");
  try {
    state.alerts = await checkSavedNumbers(state.history, { fresh: true });
    applyCheckUpdates(state.alerts.updates);
  } catch (err) {
    state.alerts = { checked: 0, wins: [], noPrize: [], pending: [], updates: [],
      errors: [scalarText(err && err.message) || "No se pudieron comprobar tus números."] };
  } finally {
    state.checkingSaved = false;
    render();
    var a = state.alerts;
    if (a && a.wins.length && api && api.toast) api.toast("¡Tienes premio en " + a.wins.length + (a.wins.length === 1 ? " número!" : " números!"));
    else if (a && a.errors.length && api && api.toast) api.toast("No se pudieron comprobar tus números: " + a.errors[0]);
    else if (a && a.pending.length && !a.checked && api && api.toast) api.toast("Tus décimos están pendientes de sorteo o de resultados.");
    else if (a && a.checked && api && api.toast) api.toast("Tus números no tienen premio en su sorteo.");
  }
}


/* ---------- Estado y presentación ---------- */
var api = null;
var rootEl = null;
var state = {
  game: "nacional",
  drawDate: "",
  draws: null,
  next: null,
  loading: false,
  error: "",
  result: null,
  alerts: null,
  checkingSaved: false,
  ocrCandidates: [],
  ocrBusy: false,
  ocrNote: "",
  inputs: {},
  history: []
};

function blankInputs(game){
  if (game.kind === "nacional") return { decimo: "", amount: "20" };
  if (game.kind === "especial") return { decimo: "", serie: "", fraccion: "",
    shared: "no", sharedWith: "2", totalAmount: "20", myAmount: "20",
    placeType: "", place: "" };
  if (game.kind === "numbers") {
    var main = [];
    for (var i = 0; i < game.main; i++) main.push("");
    return { main: main, extra: "", extras: ["", ""] };
  }
  if (game.kind === "quiniela") {
    var signs = [];
    for (var j = 0; j < 15; j++) signs.push("");
    return { signs: signs };
  }
  if (game.kind === "quinigol") {
    var picks = [];
    for (var k = 0; k < 6; k++) picks.push({ l: "", v: "" });
    return { picks: picks };
  }
  if (game.kind === "quintuple") {
    var q = [];
    for (var m = 0; m < 5; m++) q.push("");
    return { main: q };
  }
  return {};
}
function inputsFor(game){
  if (!state.inputs[game.slug]) state.inputs[game.slug] = blankInputs(game);
  return state.inputs[game.slug];
}

function injectStyles(){
  if (document.getElementById("lotteryStyles")) return;
  var st = document.createElement("style");
  st.id = "lotteryStyles";
  st.textContent = [
    ".lottery-root input,.lottery-root select{font-size:16px;min-height:44px}",
    ".lottery-root .btn{min-height:44px}",
    ".lot-game-pills{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}",
    ".lot-game-pills .btn{flex:1 1 auto}",
    ".lot-num-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}",
    ".lot-num-grid.five{grid-template-columns:repeat(5,minmax(0,1fr))}",
    ".lot-num{width:100%;text-align:center;font-size:16px;min-height:48px}",
    ".lot-num.is-bad{outline:2px solid #b3261e;outline-offset:1px}",
    ".lot-sign-row{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--border,#e5e5e5)}",
    ".lot-sign-row small{display:block}",
    ".lot-sign-btns{display:flex;gap:6px}",
    ".lot-sign-btns .btn{padding:6px 12px;min-width:44px;min-height:44px}",
    ".lot-sign-btns .btn[aria-pressed=\"true\"]{outline:2px solid var(--accent,#2f6b4f);outline-offset:1px}",
    ".lot-result{border-left:5px solid var(--accent,#2f6b4f);background:var(--surface,#fff);padding:14px;border-radius:10px;margin-top:14px}",
    ".lot-result.lost{border-left-color:#999}",
    ".lot-candidate{display:inline-block;margin:4px 6px 0 0}",
    ".lot-history-row{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border,#e5e5e5)}",
    ".lot-history-row:last-child{border-bottom:0}",
    ".lot-del{min-width:44px;min-height:44px;font-size:20px;line-height:1}",
    ".lot-win-ball{display:inline-block;min-width:34px;height:34px;line-height:34px;text-align:center;border-radius:50%;background:var(--accent,#2f6b4f);color:#fff;font-weight:700;margin:2px}",
    ".lot-win-ball.extra{background:transparent;color:var(--text,#222);border:2px solid var(--accent,#2f6b4f)}"
  ].join("\n");
  document.head.appendChild(st);
}

/* Escape completo también sin deps (auditoría 3, E-1/P-6): el
   respaldo anterior devolvía el texto tal cual, así que un id de
   consulta con comillas de una copia manipulada rompía el atributo
   data-lot-delete si el módulo se montaba sin api.esc. */
function esc(v){
  var text = scalarText(v);
  if (api && api.esc) return api.esc(text);
  return text.replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function moneyFmt(cents){
  if (api && api.money) return api.money(cents / 100);
  return (cents / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function dateFmt(s){
  var text = scalarText(s);
  if (api && api.dateText) return api.dateText(text);
  return text;
}
function parseAmount(str){
  if (str == null) return NaN;
  var v = String(str).trim().replace(/\s/g, "").replace(",", ".");
  var n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}
function fmtNum(n){ return String(n).padStart(2, "0"); }

function drawOptions(){
  if (!state.draws || !state.draws.length) return "";
  return state.draws.map(function(d){
    var drawDate = scalarText(d && d.drawDate);
    return "<option value=\"" + esc(drawDate) + "\"" + (drawDate === state.drawDate ? " selected" : "") + ">" +
      esc(dateFmt(drawDate)) + (scalarText(d && d.dayOfWeek) ? " · " + esc(d.dayOfWeek) : "") + "</option>";
  }).join("");
}
function selectedDraw(){
  if (!state.draws) return null;
  for (var i = 0; i < state.draws.length; i++) if (state.draws[i].drawDate === state.drawDate) return state.draws[i];
  return state.draws[0] || null;
}

function gamePills(){
  return "<div class=\"lot-game-pills\" role=\"group\" aria-label=\"Sorteo\">" + GAMES.map(function(g){
    return "<button type=\"button\" class=\"btn " + (g.slug === state.game ? "primary" : "secondary") + "\" data-lot-game=\"" + esc(g.slug) + "\" aria-pressed=\"" + (g.slug === state.game) + "\">" + g.icon + " " + esc(g.name) + "</button>";
  }).join("") + "</div>";
}

function numberInputs(game, inp){
  var cells = "";
  for (var i = 0; i < game.main; i++) {
    cells += "<input class=\"lot-num\" type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"2\" autocomplete=\"off\" " +
      "data-lot-main=\"" + i + "\" value=\"" + esc(inp.main[i] || "") + "\" aria-label=\"Número " + (i + 1) + " del 1 al " + game.max + "\" placeholder=\"–\">";
  }
  var cls = game.main === 5 ? "lot-num-grid five" : "lot-num-grid";
  var html = "<div class=\"" + cls + "\">" + cells + "</div>";
  html += "<small class=\"muted\">" + game.main + " números del " + game.min + " al " + game.max + ", sin repetir.</small>";
  if (game.extraCount) {
    html += "<div class=\"form-grid\" style=\"margin-top:10px\">";
    for (var s = 0; s < game.extraCount; s++) {
      html += "<div class=\"field\"><label>" + esc(game.extraLabel) + " " + (s + 1) + "</label><input type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"2\" autocomplete=\"off\" data-lot-extra=\"" + s + "\" value=\"" + esc(inp.extras[s] || "") + "\" placeholder=\"Del " + game.extraMin + " al " + game.extraMax + "\"></div>";
    }
    html += "</div>";
  } else if (game.extraLabel) {
    html += "<div class=\"field\" style=\"margin-top:10px\"><label>" + esc(game.extraLabel) + "</label><input type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"2\" autocomplete=\"off\" data-lot-extra=\"0\" value=\"" + esc(inp.extra || "") + "\" placeholder=\"Del " + game.extraMin + " al " + game.extraMax + "\"></div>";
  }
  return html;
}

function scanHtml(){
  var scan = "<div class=\"toolbar\" style=\"margin:10px 0\"><button type=\"button\" class=\"btn secondary\" data-lot-scan>" + (state.ocrBusy ? "Leyendo la foto…" : "📷 Escanear el décimo") + "</button></div>" +
    "<input id=\"lotScanFile\" type=\"file\" accept=\"image/*\" capture=\"environment\" hidden>";
  var cands = "";
  if (state.ocrCandidates.length) {
    cands = "<p><b>Números leídos en la foto:</b> toca uno para usarlo.</p><p>" + state.ocrCandidates.map(function(c){
      return "<button type=\"button\" class=\"btn secondary lot-candidate\" data-lot-candidate=\"" + esc(c) + "\">" + esc(c) + "</button>";
    }).join("") + "</p>";
  }
  var note = state.ocrNote ? "<p class=\"muted\">" + esc(state.ocrNote) + "</p>" : "";
  return scan + cands + note;
}

/* Formulario de Navidad / El Niño: guardar el décimo antes del sorteo.
   No necesita red: la fecha es fija (22-12 / 6-01) y el año, el que toca. */
function specialFormHtml(game, inp){
  var today = todayIsoLocal();
  var drawDate = specialDrawDate(game, today);
  var days = daysUntilIso(today, drawDate);
  var shared = inp.shared === "si";
  var total = parseAmount(inp.totalAmount);
  var people = parseInt(String(inp.sharedWith || ""), 10);
  var equalShare = shared && Number.isFinite(total) && total > 0 && Number.isFinite(people) && people > 1
    ? moneyFmt(Math.round((total / people) * 100)) : "";
  var placeOptions = "<option value=\"\">Sin decir</option>" + PLACE_TYPES.map(function(t){
    return "<option value=\"" + esc(t) + "\"" + (inp.placeType === t ? " selected" : "") + ">" + esc(t) + "</option>";
  }).join("");
  var html = "<p><b>Sorteo: " + esc(fmtDateEsLong(drawDate, true)) + "</b> · " + esc(countdownText(days)) + "</p>" +
    "<p class=\"muted\">Guarda tu décimo ahora y se comprobará solo cuando la fuente publique el sorteo (al abrir Inicio o este módulo). Si tu décimo es de un sorteo ya celebrado, compruébalo en «Lotería Nacional».</p>" +
    "<div class=\"field\"><label for=\"lotDecimo\">Número del décimo (5 cifras)</label>" +
    "<input id=\"lotDecimo\" type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"5\" autocomplete=\"off\" value=\"" + esc(inp.decimo || "") + "\" placeholder=\"Ejemplo: 46448\"></div>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"lotSerie\">Serie (si la sabes)</label>" +
    "<input id=\"lotSerie\" type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"6\" autocomplete=\"off\" value=\"" + esc(inp.serie || "") + "\" placeholder=\"Opcional\"></div>" +
    "<div class=\"field\"><label for=\"lotFraccion\">Fracción (si la sabes)</label>" +
    "<input id=\"lotFraccion\" type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"3\" autocomplete=\"off\" value=\"" + esc(inp.fraccion || "") + "\" placeholder=\"Opcional\"></div>" +
    "</div>" +
    "<small class=\"muted\">La serie y la fracción quedan anotadas en tu dispositivo; los premios especiales a la serie o fracción del primer premio se confirman en la lista oficial de SELAE.</small>" +
    "<div class=\"field\" style=\"margin-top:10px\"><label for=\"lotShared\">¿Es compartido?</label>" +
    "<select id=\"lotShared\"><option value=\"no\"" + (!shared ? " selected" : "") + ">No, es solo mío</option>" +
    "<option value=\"si\"" + (shared ? " selected" : "") + ">Sí, compartido</option></select></div>";
  if (shared) {
    html += "<div class=\"form-grid\">" +
      "<div class=\"field\"><label for=\"lotSharedWith\">¿Entre cuántas personas en total?</label>" +
      "<input id=\"lotSharedWith\" type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"2\" autocomplete=\"off\" value=\"" + esc(inp.sharedWith || "") + "\" placeholder=\"2\">" +
      "<small class=\"muted\">Contándote a ti.</small></div>" +
      "<div class=\"field\"><label for=\"lotMyAmount\">¿Cuánto juegas tú? (€)</label>" +
      "<input id=\"lotMyAmount\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" value=\"" + esc(inp.myAmount || "") + "\" placeholder=\"10\">" +
      "<small class=\"muted\">Tu parte del dinero jugado" + (equalShare ? "; a partes iguales serían " + esc(equalShare) : "") + ". Tu premio será proporcional a esta cantidad.</small></div>" +
      "</div>";
  }
  html += "<div class=\"field\"><label for=\"lotTotalAmount\">Dinero jugado en total (€)</label>" +
    "<input id=\"lotTotalAmount\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" value=\"" + esc(inp.totalAmount || "") + "\" placeholder=\"20\">" +
    "<small class=\"muted\">Un décimo completo de " + esc(game.name) + " son 20 €" + (shared ? "; si es una participación, el total de la participación" : "; si es una participación, lo que juegas en ella") + ".</small></div>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"lotPlaceType\">Lugar de compra</label>" +
    "<select id=\"lotPlaceType\">" + placeOptions + "</select></div>" +
    "<div class=\"field\"><label for=\"lotPlace\">Detalle del lugar (opcional)</label>" +
    "<input id=\"lotPlace\" type=\"text\" maxlength=\"80\" autocomplete=\"off\" value=\"" + esc(inp.place || "") + "\" placeholder=\"Ej.: administración de la calle Mayor\"></div>" +
    "</div>" + scanHtml();
  return html;
}

function formHtml(game, inp){
  if (isSpecialGame(game)) return specialFormHtml(game, inp);
  var draw = selectedDraw();
  var head = "<div class=\"field\"><label for=\"lotDrawDate\">Sorteo</label><select id=\"lotDrawDate\">" + drawOptions() + "</select>" +
    "<small class=\"muted\">La fuente gratuita publica los 3 últimos sorteos de cada juego.</small></div>";
  if (game.kind === "nacional") {
    return head + "<div class=\"field\"><label for=\"lotDecimo\">Número del décimo (5 cifras)</label>" +
      "<input id=\"lotDecimo\" type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"5\" autocomplete=\"off\" value=\"" + esc(inp.decimo || "") + "\" placeholder=\"Ejemplo: 46448\">" +
      "<small class=\"muted\">También puedes escribir el número a mano si el escáner no lo lee bien.</small></div>" +
      "<div class=\"field\"><label for=\"lotAmount\">Importe jugado (€)</label>" +
      "<input id=\"lotAmount\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" value=\"" + esc(inp.amount || "") + "\" placeholder=\"20\">" +
      "<small class=\"muted\">Un décimo completo son 20 €. Si juegas una participación, el premio es proporcional.</small></div>" +
      scanHtml();
  }
  if (game.kind === "numbers" || game.kind === "quintuple") return head + numberInputs(game, inp);
  if (game.kind === "quiniela") {
    if (!draw || !Array.isArray(draw.partidos) || !draw.partidos.length)
      return head + "<p class=\"muted\">Los partidos de este sorteo aún no están publicados. Prueba con el sorteo anterior o vuelve a intentarlo más tarde.</p>";
    var rows = draw.partidos.slice(0, 15).map(function(p, i){
      p = p && typeof p === "object" ? p : {};
      var btns = ["1", "X", "2"].map(function(s){
        return "<button type=\"button\" class=\"btn " + (inp.signs[i] === s ? "primary" : "secondary") + "\" data-lot-sign=\"" + i + ":" + s + "\" aria-pressed=\"" + (inp.signs[i] === s) + "\">" + s + "</button>";
      }).join("");
      return "<div class=\"lot-sign-row\"><div><b>" + (i + 1) + ". " + esc(p.local) + " - " + esc(p.visitante) + "</b>" +
        "<small class=\"muted\">" + esc(scalarText(p.marcador) || "Sin jugar") + (i === 14 ? " · Pleno al 15" : "") + "</small></div>" +
        "<div class=\"lot-sign-btns\" role=\"group\" aria-label=\"Pronóstico partido " + (i + 1) + "\">" + btns + "</div></div>";
    }).join("");
    return head + rows + "<p class=\"muted\">El pleno al 15 exige el resultado exacto del partido 15; la fuente solo publica el signo (1, X o 2), así que la 1ª categoría se confirma en la lista oficial de SELAE.</p>";
  }
  if (game.kind === "quinigol") {
    if (!draw || !Array.isArray(draw.partidos) || !draw.partidos.length)
      return head + "<p class=\"muted\">Los partidos de este sorteo aún no están publicados. Prueba con el sorteo anterior o vuelve a intentarlo más tarde.</p>";
    var opts = ["", "0", "1", "2", "M"].map(function(v){
      return "<option value=\"" + v + "\">" + (v === "" ? "–" : v) + "</option>";
    });
    var qrows = draw.partidos.slice(0, 6).map(function(p, i){
      p = p && typeof p === "object" ? p : {};
      var pick = inp.picks[i] || { l: "", v: "" };
      var sel = function(which){
        return "<select data-lot-quinigol=\"" + i + ":" + which + "\" aria-label=\"Goles " + (which === "l" ? "local" : "visitante") + " partido " + (i + 1) + "\">" +
          opts.map(function(o){ return o.replace("value=\"" + (which === "l" ? pick.l : pick.v) + "\"", "value=\"" + (which === "l" ? pick.l : pick.v) + "\" selected"); }).join("") + "</select>";
      };
      return "<div class=\"lot-sign-row\"><div><b>" + (i + 1) + ". " + esc(p.local) + " - " + esc(p.visitante) + "</b>" +
        "<small class=\"muted\">" + esc(scalarText(p.marcador) || "Sin jugar") + " · M = 3 goles o más</small></div>" +
        "<div style=\"display:flex;gap:6px;align-items:center\">" + sel("l") + "<span>–</span>" + sel("v") + "</div></div>";
    }).join("");
    return head + qrows;
  }
  return head;
}

function drawInfoHtml(game){
  if (isSpecialGame(game)) return "";
  var draw = selectedDraw();
  if (!draw) return "";
  var balls = "";
  if (Array.isArray(draw.combination) && draw.combination.length) {
    balls = "<p><b>Combinación ganadora:</b><br>" + draw.combination.map(function(n){ return "<span class=\"lot-win-ball\">" + esc(n) + "</span>"; }).join("") + "</p>";
    var extras = [];
    if (scalarText(draw.complementario)) extras.push("Complementario: <span class=\"lot-win-ball extra\">" + esc(draw.complementario) + "</span>");
    if (scalarText(draw.reintegro)) extras.push("Reintegro: <span class=\"lot-win-ball extra\">" + esc(draw.reintegro) + "</span>");
    if (Array.isArray(draw.estrellas) && draw.estrellas.length) extras.push("Estrellas: " + draw.estrellas.map(function(n){ return "<span class=\"lot-win-ball extra\">" + esc(n) + "</span>"; }).join(""));
    if (scalarText(draw.numeroClave)) extras.push("Número clave: <span class=\"lot-win-ball extra\">" + esc(draw.numeroClave) + "</span>");
    if (scalarText(draw.sueno)) extras.push("Número sueño: <span class=\"lot-win-ball extra\">" + esc(draw.sueno) + "</span>");
    if (scalarText(draw.caballo)) extras.push("Caballo: <span class=\"lot-win-ball extra\">" + esc(draw.caballo) + "</span>");
    if (extras.length) balls += "<p>" + extras.join("<br>") + "</p>";
  }
  /* Nacional (jueves, sábado y extraordinarios): la fuente da objetos
     { decimo: "12714", literalPremio: { es: "1er Premio" }, prize: 3000000 }
     con prize en céntimos por décimo. Se pinta el número y el importe
     formateado, nunca el objeto. */
  if (game.slug === "nacional") {
    balls += nacionalPrizeLine("Primer premio", draw.primerPremio);
    balls += nacionalPrizeLine("Segundo premio", draw.segundoPremio);
    var reintegros = Array.isArray(draw.reintegros) ? draw.reintegros.map(function(r){ return scalarText(r); }).filter(Boolean) : [];
    if (reintegros.length) balls += "<p><b>Reintegros:</b> " + reintegros.map(function(r){ return "<span class=\"lot-win-ball extra\">" + esc(r) + "</span>"; }).join("") + "</p>";
  }
  var next = "";
  var nextDate = state.next ? scalarText(state.next.nextDrawDate || state.next.drawDate) : "";
  if (nextDate) {
    next = "<p class=\"muted\">Próximo sorteo: " + esc(dateFmt(nextDate)) + (scalarText(state.next.jackpotFormatted) ? " · Bote: " + esc(state.next.jackpotFormatted) : "") + "</p>";
  } else if (scalarText(draw.jackpotFormatted)) {
    next = "<p class=\"muted\">Bote: " + esc(draw.jackpotFormatted) + "</p>";
  }
  if (!balls && !next) return "";
  return "<section class=\"card\"><h3>Último sorteo · " + esc(dateFmt(draw.drawDate)) + "</h3>" + balls + next + "</section>";
}

function resultHtml(){
  var r = state.result;
  if (!r) return "";
  var cls = r.win ? "lot-result" : "lot-result lost";
  var title = r.win ? "¡Premio!" : (r.pending ? "Décimo guardado" : "Sin premio");
  var prizeLine = r.prizeText ? "<p><b>" + esc(r.prizeText) + "</b></p>" : "";
  var rows = "";
  if (r.rows && r.rows.length) {
    rows = "<div style=\"margin-top:10px\">" + r.rows.map(function(row){
      return "<div class=\"lot-sign-row\"><div><b>" + row.pos + ". " + esc(row.local) + " - " + esc(row.visitante) + "</b>" +
        "<small class=\"muted\">Tu pronóstico: " + esc(row.mine || "—") + " · Resultado: " + esc(scalarText(row.signo) || "pendiente") + (row.marcador ? " (" + esc(scalarText(row.marcador)) + ")" : "") + "</small></div>" +
        "<span aria-hidden=\"true\">" + (row.ok ? "✅" : "❌") + "</span></div>";
    }).join("") + "</div>";
  }
  return "<div class=\"" + cls + "\" role=\"status\"><h3>" + title + "</h3>" +
    "<p><b>" + esc(r.gameName) + " · " + esc(dateFmt(r.drawDate)) + "</b></p>" +
    "<p>" + esc(r.numbersText) + (r.detailText ? "<br><small class=\"muted\">" + esc(r.detailText) + "</small>" : "") + "</p>" +
    "<p><b>" + esc(r.category) + "</b></p>" + prizeLine +
    (r.detail ? "<p class=\"muted\">" + esc(r.detail) + "</p>" : "") + rows + "</div>";
}

function historyHtml(){
  var today = todayIsoLocal();
  var items = (state.history || []).slice().sort(function(a, b){ return String((b && b.createdAt) || "").localeCompare(String((a && a.createdAt) || "")); });
  var rows = items.map(function(h){
    h = h && typeof h === "object" ? h : {};
    var detail = ticketDetailText(h);
    var status = ticketStatusText(h, today);
    return "<div class=\"lot-history-row\"><div><b>" + esc(h.gameName) + " · " + esc(dateFmt(h.drawDate)) + "</b><br>" +
      "<span>" + esc(h.numbersText) + "</span><br>" +
      (detail ? "<small class=\"muted\">" + esc(detail) + "</small><br>" : "") +
      "<small class=\"" + (h.winner ? "" : "muted") + "\">" + (h.winner ? "¡Premio! " : "") + esc(status) + (scalarText(h.prizeText) ? " · " + esc(h.prizeText) : "") + "</small></div>" +
      "<button type=\"button\" class=\"btn secondary lot-del\" data-lot-delete=\"" + esc(h.id) + "\" aria-label=\"Eliminar este número guardado\">×</button></div>";
  }).join("");
  return "<section class=\"card\"><div class=\"section-head\"><div><h3>Mis números y consultas</h3><p>Guardados solo en este dispositivo</p></div>" +
    (items.length ? "<button type=\"button\" class=\"btn secondary\" data-lot-clear>Borrar historial</button>" : "") + "</div>" +
    (rows || "<div class=\"empty\"><b>Sin números todavía</b>Guarda un décimo de Navidad o El Niño, o comprueba un número, y aparecerá aquí.</div>") + "</section>";
}

function render(){
  if (!rootEl) return;
  var game = gameBySlug(state.game);
  var inp = inputsFor(game);
  var error = state.error ? "<div class=\"card\" role=\"alert\"><h3>" + (isSpecialGame(game) ? "No se ha podido guardar" : "No se ha podido comprobar") + "</h3><p>" + esc(state.error) + "</p>" +
    (isSpecialGame(game) ? "</div>"
      : "<p><button type=\"button\" class=\"btn secondary\" data-lot-retry>Reintentar</button> " +
        "<a class=\"btn secondary\" href=\"" + SELAE_URL + "\" target=\"_blank\" rel=\"noopener noreferrer\">Ver la lista oficial de SELAE ↗</a></p></div>") : "";
  var loading = state.loading ? "<p class=\"muted\">Consultando los resultados oficiales…</p>" : "";
  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Lotería</h2><p>Comprueba décimos y apuestas de todos los sorteos españoles</p></div></div>" +
    gamePills() +
    "<section class=\"card\"><h3>" + game.icon + " " + esc(game.name) + "</h3><p class=\"muted\">" + esc(game.desc) + "</p>" +
    (state.draws || isSpecialGame(game) ? formHtml(game, inp) : "<p class=\"muted\">Cargando los últimos sorteos…</p>") +
    "<div style=\"margin-top:14px\"><button type=\"button\" class=\"btn primary\" data-lot-check " + (state.loading ? "disabled" : "") + ">" + (isSpecialGame(game) ? "Guardar mi décimo" : "Comprobar si tiene premio") + "</button></div>" +
    "<div style=\"margin-top:10px\"><button type=\"button\" class=\"btn secondary\" data-lot-check-saved " + (state.checkingSaved ? "disabled" : "") + ">" + (state.checkingSaved ? "Comprobando tus números…" : "🎉 Comprobar mis números guardados") + "</button></div>" +
    alertsHtml() +
    loading + error + resultHtml() + "</section>" +
    drawInfoHtml(game) + historyHtml() +
    "<section class=\"card\"><h3>Importante</h3><p class=\"muted\">Esta comprobación es <b>informativa</b>. Los resultados proceden de la API pública y gratuita de Loterias API, con datos oficiales de SELAE. Lo único válido para cobrar un premio es la lista oficial de SELAE y el décimo o resguardo físico.</p>" +
    "<p class=\"muted\">Qué sale de tu dispositivo: solo el juego que consultas y, en Lotería Nacional, Navidad y El Niño, el número de tu décimo con la fecha del sorteo, que se envían a Loterias API para calcular el premio; eso incluye la recomprobación automática de tus números guardados al abrir Inicio (una vez por sesión). En el resto de juegos tus números no salen: se comparan aquí con la combinación ganadora descargada. La serie, la fracción, si es compartido, el importe jugado y el lugar de compra nunca se envían. Tus números se guardan cifrados en este dispositivo y puedes borrarlos cuando quieras.</p>" +
    "<p><a href=\"" + SELAE_URL + "\" target=\"_blank\" rel=\"noopener noreferrer\">Lista oficial de SELAE ↗</a> · <a href=\"" + LOTERIASAPI_CHECK_URL + "\" target=\"_blank\" rel=\"noopener noreferrer\">Comprobador de Loterias API ↗</a></p></section>";
}

/* ---------- Validación y comprobación ---------- */
function validateNumbers(game, inp){
  var main = (inp.main || []).map(function(v){ return parseInt(String(v).trim(), 10); });
  if (main.length !== game.main || main.some(function(n){ return !Number.isFinite(n); }))
    return { error: "Escribe los " + game.main + " números." };
  for (var i = 0; i < main.length; i++) {
    if (main[i] < game.min || main[i] > game.max)
      return { error: "Los números van del " + game.min + " al " + game.max + "." };
  }
  if (new Set(main).size !== main.length) return { error: "Los números no se pueden repetir." };
  var extra = null, extras = null;
  if (game.extraCount) {
    extras = (inp.extras || []).map(function(v){ return parseInt(String(v).trim(), 10); });
    if (extras.length !== game.extraCount || extras.some(function(n){ return !Number.isFinite(n) || n < game.extraMin || n > game.extraMax; }))
      return { error: "Escribe " + (game.extraCount === 1 ? "la " : "las ") + game.extraLabel.toLowerCase() + " (del " + game.extraMin + " al " + game.extraMax + ")." };
    if (new Set(extras).size !== extras.length) return { error: "Las " + game.extraLabel.toLowerCase() + " no se pueden repetir." };
  } else if (game.extraLabel) {
    extra = parseInt(String(inp.extra || "").trim(), 10);
    if (!Number.isFinite(extra) || extra < game.extraMin || extra > game.extraMax)
      return { error: "Escribe " + game.extraLabel.toLowerCase() + " (del " + game.extraMin + " al " + game.extraMax + ")." };
  }
  return { main: main, extra: extra, extras: extras };
}

function numbersText(game, inp, parsed){
  if (game.kind === "nacional") return "Décimo " + inp.decimo;
  var t = "Números: " + parsed.main.map(fmtNum).join(" - ");
  if (parsed.extras) t += " · " + game.extraLabel + ": " + parsed.extras.map(fmtNum).join(" - ");
  else if (parsed.extra != null) t += " · " + game.extraLabel + ": " + fmtNum(parsed.extra);
  return t;
}

function saveHistory(entry){
  state.history = [entry].concat(state.history || []).slice(0, 100);
  if (api && api.onChecks) api.onChecks(state.history.slice());
}

/* Guardar un décimo de Navidad / El Niño. Sin red: queda pendiente y la
   comprobación automática lo recoge por su fecha. Si el sorteo es hoy,
   se intenta comprobar en el acto (puede dar «sin resultados todavía»). */
async function saveSpecialTicket(game, inp){
  var today = todayIsoLocal();
  var built = buildSpecialTicket(game, inp, today);
  if (built.error) { state.error = built.error; render(); return; }
  var duplicate = (state.history || []).some(function(h){
    return h && h.game === built.game && scalarText(h.drawDate).slice(0, 10) === built.drawDate &&
      scalarText(h.decimo || h.numbersText).indexOf(built.decimo) >= 0 &&
      scalarText(h.serie) === built.serie && scalarText(h.fraccion) === built.fraccion;
  });
  if (duplicate) {
    state.error = "Ya tienes guardado ese décimo para el sorteo del " + fmtDateEsLong(built.drawDate) + ".";
    render();
    return;
  }
  built.id = "lot" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  built.createdAt = new Date().toISOString();
  saveHistory(built);
  state.result = {
    win: false, pending: true,
    category: "Pendiente de sorteo (" + fmtDateEsLong(built.drawDate) + " · " + countdownText(daysUntilIso(today, built.drawDate)) + ")",
    detail: "Se comprobará solo cuando la fuente publique el sorteo: al abrir Inicio o este módulo verás si tiene premio y cuánto te toca a ti.",
    prizeText: "", detailText: ticketDetailText(built),
    gameName: built.gameName, drawDate: built.drawDate, numbersText: built.numbersText
  };
  /* Listo para guardar otro décimo con los mismos datos de compra. */
  inp.decimo = ""; inp.serie = ""; inp.fraccion = "";
  state.ocrCandidates = []; state.ocrNote = "";
  render();
  if (api && api.toast) api.toast("Décimo de " + game.name + " guardado para el " + fmtDateEsLong(built.drawDate) + ".");
  if (built.drawDate === today) {
    try {
      var res = await checkSavedNumbers([built], { fresh: true });
      applyCheckUpdates(res.updates);
      state.alerts = res;
      if (res.wins.length) state.result = null;
      render();
    } catch (err) { /* el error ya se muestra en los avisos al reintentar */ }
  }
}

async function runCheck(){
  var game = gameBySlug(state.game);
  var inp = inputsFor(game);
  state.error = "";
  state.result = null;
  if (isSpecialGame(game)) { await saveSpecialTicket(game, inp); return; }
  var draw = selectedDraw();
  if (!draw) { state.error = "Primero tienen que cargar los últimos sorteos."; render(); return; }

  var parsed = null, numbersTextValue = "", amountPlayed = null;
  if (game.kind === "nacional") {
    var decimo = String(inp.decimo || "").trim();
    if (!/^\d{5}$/.test(decimo)) { state.error = "Escribe el número del décimo: 5 cifras."; render(); return; }
    amountPlayed = parseAmount(inp.amount);
    if (!Number.isFinite(amountPlayed) || amountPlayed <= 0) { state.error = "Escribe el importe jugado en euros (por ejemplo, 20)."; render(); return; }
    numbersTextValue = "Décimo " + decimo;
  } else if (game.kind === "numbers" || game.kind === "quintuple") {
    parsed = validateNumbers(game, inp);
    if (parsed.error) { state.error = parsed.error; render(); return; }
    numbersTextValue = numbersText(game, inp, parsed);
  } else if (game.kind === "quiniela") {
    if ((inp.signs || []).some(function(s){ return !s; })) { state.error = "Marca el pronóstico (1, X o 2) de los 15 partidos."; render(); return; }
    numbersTextValue = "Quiniela: " + inp.signs.join(" ");
  } else if (game.kind === "quinigol") {
    var bad = (inp.picks || []).some(function(p){ return !p || p.l === "" || p.v === ""; });
    if (bad || (inp.picks || []).length !== 6) { state.error = "Marca los goles de los 6 partidos (0, 1, 2 o M)."; render(); return; }
    numbersTextValue = "Quinigol: " + inp.picks.map(function(p){ return p.l + "-" + p.v; }).join("  ");
  }

  state.loading = true;
  render();
  try {
    var result;
    if (game.kind === "nacional") {
      var decimoNum = parseInt(String(inp.decimo).trim(), 10);
      var res = await mcpCall("check_numbers", { game: "nacional", numbers: [decimoNum], drawDate: scalarText(draw.drawDate) });
      var parsedCheck = parseNacionalCheck(res);
      if (!parsedCheck.hasResults || (parsedCheck.provisional && !parsedCheck.isWin)) {
        result = { win: false, pending: true, category: "Sin resultados todavía en la fuente",
          detail: "La fuente aún no publica la lista completa de ese sorteo, así que no se puede dar por perdido. Vuelve a intentarlo más tarde o consulta la lista oficial de SELAE.",
          prizeText: "", skipHistory: true };
      } else {
        result = {
          win: parsedCheck.isWin,
          category: parsedCheck.isWin ? parsedCheck.category : "Sin premio",
          detail: parsedCheck.isWin
            ? ((parsedCheck.resumen ? parsedCheck.resumen + " " : "") + "La lista oficial de SELAE y el décimo físico son lo único válido para cobrar.")
            : "Este décimo no tiene premio en el sorteo del " + dateFmt(draw.drawDate) + ".",
          prizeText: parsedCheck.isWin
            ? nacionalPrizeText(parsedCheck.cents, { myAmount: amountPlayed, totalAmount: amountPlayed, shared: amountPlayed !== 20 })
            : ""
        };
      }
    } else if (game.kind === "numbers") {
      var ev = evalNumbers(game, { main: parsed.main, extra: parsed.extra, extras: parsed.extras }, draw);
      result = { win: ev.win, category: ev.category, detail: ev.detail + " El importe del premio sigue el escrutinio oficial de SELAE (la fuente gratuita no publica la tabla de importes por categoría).", prizeText: "" };
    } else if (game.kind === "quiniela") {
      var q = evalQuiniela(inp.signs, draw);
      result = { win: q.win, category: q.category, detail: q.detail + " El importe del premio sigue el escrutinio oficial de SELAE.", prizeText: "", rows: q.rows };
    } else if (game.kind === "quinigol") {
      var qg = evalQuinigol(inp.picks.map(function(p){ return [p.l, p.v]; }), draw);
      result = { win: qg.win, category: qg.category, detail: qg.detail + " El importe del premio sigue el escrutinio oficial de SELAE.", prizeText: "", rows: qg.rows };
    } else if (game.kind === "quintuple") {
      var qt = evalQuintuple(parsed.main, draw);
      result = { win: qt.win, category: qt.category, detail: qt.detail + " El importe del premio sigue el escrutinio oficial de SELAE.", prizeText: "" };
    }
    result.gameName = game.name;
    result.drawDate = scalarText(draw.drawDate);
    result.numbersText = numbersTextValue;
    state.result = result;
    if (!result.skipHistory) saveHistory({
      id: "lot" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      game: game.slug, gameName: game.name, drawDate: scalarText(draw.drawDate),
      numbersText: numbersTextValue, result: result.category,
      winner: result.win, prizeText: result.prizeText || "",
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    state.error = scalarText(err && err.message) || "No se ha podido comprobar el número.";
  } finally {
    state.loading = false;
    render();
  }
}

/* ---------- Escaneo del décimo con el OCR de la app ---------- */
async function scanTicket(file){
  if (!file) return;
  if (!window.MiDiaOCR || typeof window.MiDiaOCR.recognize !== "function") {
    state.ocrNote = "El escáner no está disponible en este dispositivo. Escribe el número a mano.";
    render();
    return;
  }
  state.ocrBusy = true;
  state.ocrCandidates = [];
  state.ocrNote = "";
  render();
  try {
    var res = await window.MiDiaOCR.recognize(file, { lang: "spa" });
    var text = scalarText(res && res.text);
    var found = text.match(/\b\d{5}\b/g) || [];
    var unique = [];
    found.forEach(function(n){ if (unique.indexOf(n) < 0) unique.push(n); });
    state.ocrCandidates = unique.slice(0, 5);
    if (unique.length === 1) {
      inputsFor(gameBySlug(isSpecialGame(gameBySlug(state.game)) ? state.game : "nacional")).decimo = unique[0];
      state.ocrNote = "He leído el número " + unique[0] + " en la foto. Revísalo antes de comprobarlo.";
      if (api && api.toast) api.toast("Número leído: " + unique[0]);
    } else if (unique.length > 1) {
      state.ocrNote = "He leído varios números de 5 cifras en la foto. Toca el del décimo para usarlo.";
    } else {
      state.ocrNote = "No he podido leer ningún número de 5 cifras en la foto. Prueba con más luz y el décimo bien encuadrado, o escribe el número a mano.";
    }
  } catch (err) {
    state.ocrNote = "No se ha podido leer la foto (" + (scalarText(err && err.message) || "error del escáner") + "). Escribe el número a mano.";
  } finally {
    state.ocrBusy = false;
    render();
  }
}

/* ---------- Carga del sorteo y eventos ---------- */
async function loadGame(slug, keepResult){
  state.game = slug;
  if (!keepResult) { state.result = null; state.error = ""; }
  state.ocrCandidates = [];
  state.ocrNote = "";
  var game = gameBySlug(slug);
  state.next = null;
  if (isSpecialGame(game)) {
    /* Fecha fija: no hace falta consultar la fuente para guardar. */
    state.draws = [];
    state.drawDate = specialDrawDate(game, todayIsoLocal());
    render();
    return;
  }
  state.draws = null;
  state.drawDate = "";
  render();
  try {
    var entry = await getDraws(game);
    state.draws = entry.draws;
    state.next = entry.next || null;
    if (state.draws.length) state.drawDate = scalarText(state.draws[0] && state.draws[0].drawDate);
  } catch (err) {
    state.error = scalarText(err && err.message) || "No se han podido cargar los últimos sorteos.";
  }
  render();
}

function onInput(e){
  var t = e.target;
  if (!t || !t.matches) return;
  var game = gameBySlug(state.game);
  var inp = inputsFor(game);
  if (t.id === "lotDecimo") { inp.decimo = t.value.replace(/\D/g, "").slice(0, 5); if (t.value !== inp.decimo) t.value = inp.decimo; return; }
  if (t.id === "lotAmount") { inp.amount = t.value; return; }
  if (t.id === "lotSerie") { inp.serie = t.value.replace(/\D/g, "").slice(0, 6); if (t.value !== inp.serie) t.value = inp.serie; return; }
  if (t.id === "lotFraccion") { inp.fraccion = t.value.replace(/\D/g, "").slice(0, 3); if (t.value !== inp.fraccion) t.value = inp.fraccion; return; }
  if (t.id === "lotSharedWith") { inp.sharedWith = t.value.replace(/\D/g, "").slice(0, 2); if (t.value !== inp.sharedWith) t.value = inp.sharedWith; return; }
  if (t.id === "lotMyAmount") { inp.myAmount = t.value; return; }
  if (t.id === "lotTotalAmount") { inp.totalAmount = t.value; return; }
  if (t.id === "lotPlace") { inp.place = t.value.slice(0, 80); return; }
  var mainIdx = t.getAttribute && t.getAttribute("data-lot-main");
  if (mainIdx != null) {
    var v = t.value.replace(/\D/g, "").slice(0, 2);
    if (Number(v) > game.max && v.length === 2) { t.classList.add("is-bad"); }
    else t.classList.remove("is-bad");
    inp.main[Number(mainIdx)] = v;
    if (t.value !== v) t.value = v;
    return;
  }
  var extraIdx = t.getAttribute && t.getAttribute("data-lot-extra");
  if (extraIdx != null) {
    var ev = t.value.replace(/\D/g, "").slice(0, 2);
    if (game.extraCount) inp.extras[Number(extraIdx)] = ev;
    else inp.extra = ev;
    if (t.value !== ev) t.value = ev;
  }
}

function onChange(e){
  var t = e.target;
  if (!t || !t.matches) return;
  if (t.id === "lotDrawDate") {
    state.drawDate = t.value;
    state.result = null;
    state.error = "";
    render();
    return;
  }
  if (t.id === "lotShared" || t.id === "lotPlaceType") {
    var inpS = inputsFor(gameBySlug(state.game));
    if (t.id === "lotPlaceType") { inpS.placeType = t.value; return; }
    inpS.shared = t.value === "si" ? "si" : "no";
    var totalS = parseAmount(inpS.totalAmount);
    var peopleS = parseInt(String(inpS.sharedWith || ""), 10);
    if (inpS.shared === "si" && Number.isFinite(totalS) && totalS > 0 && Number.isFinite(peopleS) && peopleS > 1)
      inpS.myAmount = String(Math.round((totalS / peopleS) * 100) / 100).replace(".", ",");
    if (inpS.shared === "no" && Number.isFinite(totalS) && totalS > 0)
      inpS.myAmount = inpS.totalAmount;
    render();
    return;
  }
  if (t.id === "lotScanFile") {
    var file = t.files && t.files[0];
    t.value = "";
    if (file) scanTicket(file);
    return;
  }
  var qg = t.getAttribute && t.getAttribute("data-lot-quinigol");
  if (qg) {
    var parts = qg.split(":");
    var inp = inputsFor(gameBySlug(state.game));
    if (inp.picks[Number(parts[0])]) inp.picks[Number(parts[0])][parts[1]] = t.value;
  }
}

async function onClick(e){
  var t = e.target && e.target.closest ? e.target.closest("[data-lot-game],[data-lot-sign],[data-lot-check],[data-lot-scan],[data-lot-candidate],[data-lot-delete],[data-lot-clear],[data-lot-retry],[data-lot-refresh],[data-lot-check-saved]") : null;
  if (!t) return;
  if (t.hasAttribute("data-lot-game")) { loadGame(t.getAttribute("data-lot-game")); return; }
  if (t.hasAttribute("data-lot-sign")) {
    var sp = t.getAttribute("data-lot-sign").split(":");
    var inp = inputsFor(gameBySlug(state.game));
    inp.signs[Number(sp[0])] = sp[1];
    render();
    return;
  }
  if (t.hasAttribute("data-lot-check")) { runCheck(); return; }
  if (t.hasAttribute("data-lot-check-saved")) { runSavedCheck(); return; }
  if (t.hasAttribute("data-lot-scan")) {
    var picker = document.getElementById("lotScanFile");
    if (picker) picker.click();
    else if (api && api.toast) api.toast("El escáner no está disponible en este dispositivo.");
    return;
  }
  if (t.hasAttribute("data-lot-candidate")) {
    inputsFor(gameBySlug(isSpecialGame(gameBySlug(state.game)) ? state.game : "nacional")).decimo = t.getAttribute("data-lot-candidate");
    state.ocrCandidates = [];
    state.ocrNote = "Número " + t.getAttribute("data-lot-candidate") + " listo. Revísalo antes de guardarlo o comprobarlo.";
    render();
    return;
  }
  if (t.hasAttribute("data-lot-delete")) {
    var id = t.getAttribute("data-lot-delete");
    var item = (state.history || []).find(function(h){ return h.id === id; });
    var ok = api && api.confirm
      ? await api.confirm("¿Eliminar este número de Lotería (" + (item ? scalarText(item.gameName) + " · " + scalarText(item.numbersText) : "") + ")?", "Eliminar número")
      : true;
    if (!ok) return;
    state.history = (state.history || []).filter(function(h){ return h.id !== id; });
    if (api && api.onChecks) api.onChecks(state.history.slice());
    render();
    return;
  }
  if (t.hasAttribute("data-lot-clear")) {
    var okClear = api && api.confirm
      ? await api.confirm("¿Borrar todos tus números y consultas de Lotería? Esta acción no se puede deshacer.", "Borrar historial")
      : true;
    if (!okClear) return;
    state.history = [];
    if (api && api.onChecks) api.onChecks([]);
    render();
    return;
  }
  if (t.hasAttribute("data-lot-retry") || t.hasAttribute("data-lot-refresh")) {
    var slug = state.game;
    delete drawCache[slug];
    loadGame(slug, true);
  }
}

/* ---------- Montaje (lo llama app.js, como con Deportes) ---------- */
function mount(root, opts){
  api = opts || {};
  rootEl = root;
  rootEl.classList.add("lottery-root");
  state.history = Array.isArray(api.checks) ? api.checks.slice() : [];
  injectStyles();
  if (!rootEl._lotBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl._lotBound = true;
  }
  var loaded = loadGame(state.game);
  var today = todayIsoLocal();
  var due = state.history.some(function(h){
    return h && isSpecialGame(gameBySlug(h.game)) &&
      scalarText(h.drawDate).slice(0, 10) <= today &&
      h.status !== "con-premio" && h.status !== "sin-premio";
  });
  if (due && loaded && typeof loaded.then === "function")
    loaded.then(function(){ runSavedCheck(); });
}

window.MiDiaLottery = Object.freeze({
  mount: mount,
  checkSaved: checkSavedNumbers,
  version: VERSION,
  games: GAMES,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { parseSavedNumbers: parseSavedNumbers, evalNumbers: evalNumbers, evalQuiniela: evalQuiniela,
    evalQuinigol: evalQuinigol, evalQuintuple: evalQuintuple, parseAmount: parseAmount, GAMES: GAMES,
    specialDrawDate: specialDrawDate, daysUntilIso: daysUntilIso, fmtDateEsLong: fmtDateEsLong,
    countdownText: countdownText, buildSpecialTicket: buildSpecialTicket,
    effectiveMyAmount: effectiveMyAmount, myPrizeCents: myPrizeCents,
    nacionalPrizeText: nacionalPrizeText, ticketDetailText: ticketDetailText,
    ticketStatusText: ticketStatusText, parseNacionalCheck: parseNacionalCheck,
    scalarText: scalarText, prizeNumberText: prizeNumberText, prizeAmountText: prizeAmountText,
    nacionalPrizeLine: nacionalPrizeLine, drawInfoHtml: drawInfoHtml, historyHtml: historyHtml,
    specialFormHtml: specialFormHtml, PLACE_TYPES: PLACE_TYPES,
    _setDrawsForTest: function(draws, next){ state.draws = draws; state.next = next || null;
      state.drawDate = draws && draws[0] ? scalarText(draws[0].drawDate) : ""; },
    _clearCache: function(){ drawCache = {}; } }
});

})();
