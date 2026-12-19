/* Mi Todo — Módulo Lotería.
   Comprueba décimos y apuestas de los sorteos españoles con los resultados
   oficiales de SELAE, servidos por la API pública y gratuita de Loterias API
   (servidor MCP sin clave: https://api.loteriasapi.com/mcp).
   - Lotería Nacional (jueves, sábado, Navidad y El Niño): comprobación exacta
     con el cálculo de premios de la lista oficial (mayores, aproximaciones,
     terminaciones, pedrea y reintegro) mediante check_numbers.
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
   en Lotería Nacional, el número del décimo con la fecha del sorteo
   (check_numbers); el resto de juegos se evalúa en el dispositivo
   contra la combinación descargada y sus números no salen. La
   recomprobación de guardados también se dispara sola, una vez por
   sesión, al abrir Inicio (app.js maybeCheckLotteryAlerts), así que
   un décimo guardado puede enviarse sin pulsar nada en este módulo.
   El importe jugado nunca se envía: el premio total se calcula aquí.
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
    desc: "Décimo de 5 cifras. Sorteos de jueves y sábado, Navidad y El Niño." },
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

/* ---------- Cliente MCP (Loterias API, público y gratuito, sin clave) ---------- */
function parseMcpText(text){
  var data;
  try { data = JSON.parse(text); }
  catch (e) {
    var m = text.match(/data:\s*(\{.*\})/);
    if (!m) throw new Error("La fuente de resultados devolvió una respuesta no válida.");
    data = JSON.parse(m[1]);
  }
  if (data.error) throw new Error(data.error.message || "La fuente de resultados devolvió un error.");
  var content = data.result && data.result.content && data.result.content[0];
  if (!content || content.type !== "text") throw new Error("La fuente no devolvió resultados.");
  return JSON.parse(content.text);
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
  var draws = (payload && payload.draws) || [];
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
function numList(v){ return (v || []).map(function(n){ return Number(n); }).filter(function(n){ return Number.isFinite(n); }); }

function evalNumbers(game, user, draw){
  var win = numList(draw.combination);
  var matched = user.main.filter(function(n){ return win.indexOf(n) >= 0; });
  var m = matched.length;
  var reint = draw.reintegro != null ? Number(draw.reintegro) : null;
  var reintOk = reint != null && user.extra != null && Number(user.extra) === reint;
  var detail = "Has acertado " + m + " de " + win.length + " números (" + matched.join(", ") + ").";
  var noPrize = { win: false, category: "Sin premio", detail: detail + (reintOk ? "" : " Sin reintegro.") };

  if (game.slug === "primitiva" || game.slug === "bonoloto") {
    var comp = Number(draw.complementario);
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
    var clave = Number(draw.numeroClave);
    var keyOk = user.extra != null && Number(user.extra) === clave;
    var gtable = [[5,true,"1ª"],[5,false,"2ª"],[4,true,"3ª"],[4,false,"4ª"],[3,true,"5ª"],[3,false,"6ª"],[2,true,"7ª"],[2,false,"8ª"],[1,true,"9ª"],[0,true,"10ª (solo clave)"]];
    for (var j = 0; j < gtable.length; j++) {
      if (m === gtable[j][0] && keyOk === gtable[j][1])
        return { win: true, category: gtable[j][2] + " categoría", detail: detail + (keyOk ? " Has acertado el número clave (" + clave + ")." : "") };
    }
    return noPrize;
  }
  if (game.slug === "eurodreams") {
    var sueno = Number(draw.sueno);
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
  var partidos = draw.partidos || [];
  var first14 = partidos.slice(0, 14);
  var hits = 0, rows = [];
  first14.forEach(function(p, i){
    var ok = userSigns[i] && p.signo && userSigns[i] === p.signo;
    if (ok) hits++;
    rows.push({ pos: i + 1, local: p.local, visitante: p.visitante, signo: p.signo, mine: userSigns[i] || "", ok: ok, marcador: p.marcador || "" });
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
    (pleno ? " Partido 15 (" + pleno.local + " - " + pleno.visitante + "): signo oficial " + (pleno.signo || "pendiente") + "; tu pronóstico, " + (userSigns[14] || "sin marcar") + "." : "");
  return { win: !!cat, category: cat || "Sin premio", detail: detail, rows: rows };
}

function evalQuinigol(userPicks, draw){
  var partidos = draw.partidos || [];
  var hits = 0, rows = [];
  partidos.slice(0, 6).forEach(function(p, i){
    var mine = userPicks[i] || null;
    var mineSign = mine ? mine[0] + "-" + mine[1] : "";
    var ok = !!mine && mineSign === p.signo;
    if (ok) hits++;
    rows.push({ pos: i + 1, local: p.local, visitante: p.visitante, signo: p.signo, mine: mineSign, ok: ok, marcador: p.marcador || "" });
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
   Re-evalúa cada número guardado contra el ÚLTIMO sorteo publicado de su
   juego, con la misma fuente gratuita sin clave del módulo. Nunca inventa
   resultados: si la fuente falla, el error se recoge y se muestra. */
function parseSavedNumbers(entry){
  var game = gameBySlug(entry && entry.game);
  var text = String((entry && entry.numbersText) || "");
  if (!text) return null;
  if (game.kind === "nacional") {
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
  var list = Array.isArray(checks) ? checks.slice() : [];
  var seen = {}, unique = [];
  list.sort(function(a, b){ return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });
  for (var i = 0; i < list.length && unique.length < 20; i++) {
    var key = (list[i].game || "") + "|" + (list[i].numbersText || "");
    if (!seen[key]) { seen[key] = true; unique.push(list[i]); }
  }
  var wins = [], noPrize = [], errors = [];
  var byGame = {};
  unique.forEach(function(e){
    var p = parseSavedNumbers(e);
    if (!p) return;
    (byGame[p.game] = byGame[p.game] || []).push({ entry: e, parsed: p });
  });
  var slugs = Object.keys(byGame);
  for (var g = 0; g < slugs.length; g++) {
    var game = gameBySlug(slugs[g]);
    var draw = null;
    try {
      var entry = await getDraws(game);
      draw = (entry.draws || [])[0] || null;
      if (!draw) throw new Error("La fuente no tiene resultados publicados para " + game.name + " todavía.");
    } catch (err) {
      byGame[slugs[g]].forEach(function(it){ errors.push(game.name + ": " + ((err && err.message) || "sin resultados")); });
      continue;
    }
    for (var j = 0; j < byGame[slugs[g]].length; j++) {
      var it = byGame[slugs[g]][j];
      try {
        if (game.kind === "nacional") {
          var decimoNum = parseInt(it.parsed.decimo, 10);
          var res = await mcpCall("check_numbers", { game: "nacional", numbers: [decimoNum], drawDate: draw.drawDate });
          var dec = (res.additionalData && res.additionalData.decimos && res.additionalData.decimos[0]) || null;
          var cents = dec && Number.isFinite(Number(dec.prize)) ? Number(dec.prize)
            : (res.prize && Number.isFinite(Number(res.prize.prizeAmount)) ? Number(res.prize.prizeAmount) : 0);
          var isWin = !!(res.isWinner && cents > 0);
          var item = { gameName: game.name, numbersText: it.entry.numbersText, drawDate: draw.drawDate,
            category: isWin ? ((res.prize && res.prize.categoryName) || "Premio por décimo") : "Sin premio",
            prizeText: isWin ? ("Premio por décimo: " + moneyFmt(cents)) : "" };
          if (isWin) wins.push(item); else noPrize.push(item);
        } else if (game.kind === "numbers") {
          var ev = evalNumbers(game, { main: it.parsed.main, extra: it.parsed.extra, extras: it.parsed.extras }, draw);
          var itemN = { gameName: game.name, numbersText: it.entry.numbersText, drawDate: draw.drawDate, category: ev.category, prizeText: "" };
          if (ev.win) wins.push(itemN); else noPrize.push(itemN);
        } else if (game.kind === "quiniela") {
          var q = evalQuiniela(it.parsed.signs, draw);
          var itemQ = { gameName: game.name, numbersText: it.entry.numbersText, drawDate: draw.drawDate, category: q.category, prizeText: "" };
          if (q.win) wins.push(itemQ); else noPrize.push(itemQ);
        } else if (game.kind === "quinigol") {
          var qg = evalQuinigol(it.parsed.picks.map(function(p){ return [p.l, p.v]; }), draw);
          var itemG = { gameName: game.name, numbersText: it.entry.numbersText, drawDate: draw.drawDate, category: qg.category, prizeText: "" };
          if (qg.win) wins.push(itemG); else noPrize.push(itemG);
        } else if (game.kind === "quintuple") {
          var qt = evalQuintuple(it.parsed.main, draw);
          var itemT = { gameName: game.name, numbersText: it.entry.numbersText, drawDate: draw.drawDate, category: qt.category, prizeText: "" };
          if (qt.win) wins.push(itemT); else noPrize.push(itemT);
        }
      } catch (err) {
        errors.push(game.name + " (" + it.entry.numbersText + "): " + ((err && err.message) || "sin resultados"));
      }
    }
  }
  return { checked: unique.length, wins: wins, noPrize: noPrize, errors: errors };
}

function alertsHtml(){
  var a = state.alerts;
  if (!a) return "";
  var html = "";
  if (a.wins && a.wins.length) {
    html += "<div class=\"lot-result\" role=\"status\"><h3>¡Tienes premio!</h3>" + a.wins.map(function(w){
      return "<p><b>" + esc(w.gameName) + " · " + esc(w.numbersText) + "</b><br>" + esc(w.category) + (w.prizeText ? " · " + esc(w.prizeText) : "") + " · sorteo del " + esc(dateFmt(w.drawDate)) + "</p>";
    }).join("") + "<p class=\"muted\">Lo único válido para cobrar es la lista oficial de SELAE y el décimo o resguardo físico.</p></div>";
  } else if (a.checked) {
    html += "<div class=\"lot-result lost\" role=\"status\"><h3>Sin premio esta vez</h3><p>He comprobado " + a.checked + " " + (a.checked === 1 ? "número guardado" : "números guardados") + " con los últimos resultados y ninguno tiene premio.</p></div>";
  }
  if (a.errors && a.errors.length) {
    html += "<p class=\"muted\">No se pudieron comprobar todos: " + esc(a.errors.slice(0, 3).join("; ")) + (a.errors.length > 3 ? " y " + (a.errors.length - 3) + " más" : "") + ".</p>";
  }
  if (!a.checked && !(a.errors && a.errors.length)) {
    html += "<p class=\"muted\">No tienes números guardados para comprobar. Comprueba un número y aparecerá en «Mis consultas».</p>";
  }
  return html;
}

async function runSavedCheck(){
  if (state.checkingSaved) return;
  if (!(state.history || []).length) {
    state.alerts = { checked: 0, wins: [], noPrize: [], errors: [] };
    render();
    if (api && api.toast) api.toast("No tienes números guardados para comprobar.");
    return;
  }
  state.checkingSaved = true;
  state.alerts = null;
  render();
  if (api && api.toast) api.toast("Comprobando tus números guardados…");
  try {
    state.alerts = await checkSavedNumbers(state.history);
  } catch (err) {
    state.alerts = { checked: 0, wins: [], noPrize: [], errors: [(err && err.message) || "No se pudieron comprobar tus números."] };
  } finally {
    state.checkingSaved = false;
    render();
    if (state.alerts && state.alerts.wins.length && api && api.toast) api.toast("¡Tienes premio en " + state.alerts.wins.length + (state.alerts.wins.length === 1 ? " número!" : " números!"));
    else if (state.alerts && state.alerts.checked && api && api.toast) api.toast("Tus números no tienen premio en el último sorteo.");
    else if (state.alerts && state.alerts.errors.length && api && api.toast) api.toast("No se pudieron comprobar tus números: " + state.alerts.errors[0]);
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
  if (api && api.esc) return api.esc(v);
  return String(v == null ? "" : v).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function moneyFmt(cents){
  if (api && api.money) return api.money(cents / 100);
  return (cents / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function dateFmt(s){
  if (api && api.dateText) return api.dateText(s);
  return s || "";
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
    return "<option value=\"" + esc(d.drawDate) + "\"" + (d.drawDate === state.drawDate ? " selected" : "") + ">" +
      esc(dateFmt(d.drawDate)) + (d.dayOfWeek ? " · " + esc(d.dayOfWeek) : "") + "</option>";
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

function formHtml(game, inp){
  var draw = selectedDraw();
  var head = "<div class=\"field\"><label for=\"lotDrawDate\">Sorteo</label><select id=\"lotDrawDate\">" + drawOptions() + "</select>" +
    "<small class=\"muted\">La fuente gratuita publica los 3 últimos sorteos de cada juego.</small></div>";
  if (game.kind === "nacional") {
    var scan = "<div class=\"toolbar\" style=\"margin:10px 0\"><button type=\"button\" class=\"btn secondary\" data-lot-scan>" + (state.ocrBusy ? "Leyendo la foto…" : "📷 Escanear el décimo") + "</button></div>" +
      "<input id=\"lotScanFile\" type=\"file\" accept=\"image/*\" capture=\"environment\" hidden>";
    var cands = "";
    if (state.ocrCandidates.length) {
      cands = "<p><b>Números leídos en la foto:</b> toca uno para usarlo.</p><p>" + state.ocrCandidates.map(function(c){
        return "<button type=\"button\" class=\"btn secondary lot-candidate\" data-lot-candidate=\"" + esc(c) + "\">" + esc(c) + "</button>";
      }).join("") + "</p>";
    }
    var note = state.ocrNote ? "<p class=\"muted\">" + esc(state.ocrNote) + "</p>" : "";
    return head + "<div class=\"field\"><label for=\"lotDecimo\">Número del décimo (5 cifras)</label>" +
      "<input id=\"lotDecimo\" type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" maxlength=\"5\" autocomplete=\"off\" value=\"" + esc(inp.decimo || "") + "\" placeholder=\"Ejemplo: 46448\">" +
      "<small class=\"muted\">También puedes escribir el número a mano si el escáner no lo lee bien.</small></div>" +
      "<div class=\"field\"><label for=\"lotAmount\">Importe jugado (€)</label>" +
      "<input id=\"lotAmount\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" value=\"" + esc(inp.amount || "") + "\" placeholder=\"20\">" +
      "<small class=\"muted\">Un décimo completo son 20 €. Si juegas una participación, el premio es proporcional.</small></div>" +
      scan + cands + note;
  }
  if (game.kind === "numbers" || game.kind === "quintuple") return head + numberInputs(game, inp);
  if (game.kind === "quiniela") {
    if (!draw || !(draw.partidos || []).length)
      return head + "<p class=\"muted\">Los partidos de este sorteo aún no están publicados. Prueba con el sorteo anterior o vuelve a intentarlo más tarde.</p>";
    var rows = draw.partidos.slice(0, 15).map(function(p, i){
      var btns = ["1", "X", "2"].map(function(s){
        return "<button type=\"button\" class=\"btn " + (inp.signs[i] === s ? "primary" : "secondary") + "\" data-lot-sign=\"" + i + ":" + s + "\" aria-pressed=\"" + (inp.signs[i] === s) + "\">" + s + "</button>";
      }).join("");
      return "<div class=\"lot-sign-row\"><div><b>" + (i + 1) + ". " + esc(p.local) + " - " + esc(p.visitante) + "</b>" +
        "<small class=\"muted\">" + esc(p.marcador || "Sin jugar") + (i === 14 ? " · Pleno al 15" : "") + "</small></div>" +
        "<div class=\"lot-sign-btns\" role=\"group\" aria-label=\"Pronóstico partido " + (i + 1) + "\">" + btns + "</div></div>";
    }).join("");
    return head + rows + "<p class=\"muted\">El pleno al 15 exige el resultado exacto del partido 15; la fuente solo publica el signo (1, X o 2), así que la 1ª categoría se confirma en la lista oficial de SELAE.</p>";
  }
  if (game.kind === "quinigol") {
    if (!draw || !(draw.partidos || []).length)
      return head + "<p class=\"muted\">Los partidos de este sorteo aún no están publicados. Prueba con el sorteo anterior o vuelve a intentarlo más tarde.</p>";
    var opts = ["", "0", "1", "2", "M"].map(function(v){
      return "<option value=\"" + v + "\">" + (v === "" ? "–" : v) + "</option>";
    });
    var qrows = draw.partidos.slice(0, 6).map(function(p, i){
      var pick = inp.picks[i] || { l: "", v: "" };
      var sel = function(which){
        return "<select data-lot-quinigol=\"" + i + ":" + which + "\" aria-label=\"Goles " + (which === "l" ? "local" : "visitante") + " partido " + (i + 1) + "\">" +
          opts.map(function(o){ return o.replace("value=\"" + (which === "l" ? pick.l : pick.v) + "\"", "value=\"" + (which === "l" ? pick.l : pick.v) + "\" selected"); }).join("") + "</select>";
      };
      return "<div class=\"lot-sign-row\"><div><b>" + (i + 1) + ". " + esc(p.local) + " - " + esc(p.visitante) + "</b>" +
        "<small class=\"muted\">" + esc(p.marcador || "Sin jugar") + " · M = 3 goles o más</small></div>" +
        "<div style=\"display:flex;gap:6px;align-items:center\">" + sel("l") + "<span>–</span>" + sel("v") + "</div></div>";
    }).join("");
    return head + qrows;
  }
  return head;
}

function drawInfoHtml(game){
  var draw = selectedDraw();
  if (!draw) return "";
  var balls = "";
  if (draw.combination && draw.combination.length) {
    balls = "<p><b>Combinación ganadora:</b><br>" + draw.combination.map(function(n){ return "<span class=\"lot-win-ball\">" + esc(n) + "</span>"; }).join("") + "</p>";
    var extras = [];
    if (draw.complementario != null) extras.push("Complementario: <span class=\"lot-win-ball extra\">" + esc(draw.complementario) + "</span>");
    if (draw.reintegro != null) extras.push("Reintegro: <span class=\"lot-win-ball extra\">" + esc(draw.reintegro) + "</span>");
    if (draw.estrellas) extras.push("Estrellas: " + draw.estrellas.map(function(n){ return "<span class=\"lot-win-ball extra\">" + esc(n) + "</span>"; }).join(""));
    if (draw.numeroClave != null) extras.push("Número clave: <span class=\"lot-win-ball extra\">" + esc(draw.numeroClave) + "</span>");
    if (draw.sueno != null) extras.push("Número sueño: <span class=\"lot-win-ball extra\">" + esc(draw.sueno) + "</span>");
    if (draw.caballo != null) extras.push("Caballo: <span class=\"lot-win-ball extra\">" + esc(draw.caballo) + "</span>");
    if (extras.length) balls += "<p>" + extras.join("<br>") + "</p>";
  }
  if (game.slug === "nacional" && draw.primerPremio) {
    balls += "<p><b>Primer premio:</b> " + esc(draw.primerPremio.number || draw.primerPremio) +
      (draw.primerPremio.prize ? " · " + esc(draw.primerPremio.prize) : "") + "</p>";
    if (draw.segundoPremio) balls += "<p><b>Segundo premio:</b> " + esc(draw.segundoPremio.number || draw.segundoPremio) +
      (draw.segundoPremio.prize ? " · " + esc(draw.segundoPremio.prize) : "") + "</p>";
  }
  var next = "";
  if (state.next && (state.next.nextDrawDate || state.next.drawDate)) {
    var nd = state.next.nextDrawDate || state.next.drawDate;
    next = "<p class=\"muted\">Próximo sorteo: " + esc(dateFmt(nd)) + (state.next.jackpotFormatted ? " · Bote: " + esc(state.next.jackpotFormatted) : "") + "</p>";
  } else if (draw.jackpotFormatted) {
    next = "<p class=\"muted\">Bote: " + esc(draw.jackpotFormatted) + "</p>";
  }
  if (!balls && !next) return "";
  return "<section class=\"card\"><h3>Último sorteo · " + esc(dateFmt(draw.drawDate)) + "</h3>" + balls + next + "</section>";
}

function resultHtml(){
  var r = state.result;
  if (!r) return "";
  var cls = r.win ? "lot-result" : "lot-result lost";
  var title = r.win ? "¡Premio!" : "Sin premio";
  var prizeLine = r.prizeText ? "<p><b>" + esc(r.prizeText) + "</b></p>" : "";
  var rows = "";
  if (r.rows && r.rows.length) {
    rows = "<div style=\"margin-top:10px\">" + r.rows.map(function(row){
      return "<div class=\"lot-sign-row\"><div><b>" + row.pos + ". " + esc(row.local) + " - " + esc(row.visitante) + "</b>" +
        "<small class=\"muted\">Tu pronóstico: " + esc(row.mine || "—") + " · Resultado: " + esc(row.signo || "pendiente") + (row.marcador ? " (" + esc(row.marcador) + ")" : "") + "</small></div>" +
        "<span aria-hidden=\"true\">" + (row.ok ? "✅" : "❌") + "</span></div>";
    }).join("") + "</div>";
  }
  return "<div class=\"" + cls + "\" role=\"status\"><h3>" + title + "</h3>" +
    "<p><b>" + esc(r.gameName) + " · " + esc(dateFmt(r.drawDate)) + "</b></p>" +
    "<p>" + esc(r.numbersText) + "</p>" +
    "<p><b>" + esc(r.category) + "</b></p>" + prizeLine +
    (r.detail ? "<p class=\"muted\">" + esc(r.detail) + "</p>" : "") + rows + "</div>";
}

function historyHtml(){
  var items = (state.history || []).slice().sort(function(a, b){ return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });
  var rows = items.map(function(h){
    return "<div class=\"lot-history-row\"><div><b>" + esc(h.gameName) + " · " + esc(dateFmt(h.drawDate)) + "</b><br>" +
      "<span>" + esc(h.numbersText) + "</span><br>" +
      "<small class=\"" + (h.winner ? "" : "muted") + "\">" + (h.winner ? "¡Premio! " : "") + esc(h.result) + (h.prizeText ? " · " + esc(h.prizeText) : "") + "</small></div>" +
      "<button type=\"button\" class=\"btn secondary lot-del\" data-lot-delete=\"" + esc(h.id) + "\" aria-label=\"Eliminar esta consulta\">×</button></div>";
  }).join("");
  return "<section class=\"card\"><div class=\"section-head\"><div><h3>Mis consultas</h3><p>Guardadas solo en este dispositivo</p></div>" +
    (items.length ? "<button type=\"button\" class=\"btn secondary\" data-lot-clear>Borrar historial</button>" : "") + "</div>" +
    (rows || "<div class=\"empty\"><b>Sin consultas todavía</b>Comprueba un número y aparecerá aquí.</div>") + "</section>";
}

function render(){
  if (!rootEl) return;
  var game = gameBySlug(state.game);
  var inp = inputsFor(game);
  var error = state.error ? "<div class=\"card\" role=\"alert\"><h3>No se ha podido comprobar</h3><p>" + esc(state.error) + "</p>" +
    "<p><button type=\"button\" class=\"btn secondary\" data-lot-retry>Reintentar</button> " +
    "<a class=\"btn secondary\" href=\"" + SELAE_URL + "\" target=\"_blank\" rel=\"noopener noreferrer\">Ver la lista oficial de SELAE ↗</a></p></div>" : "";
  var loading = state.loading ? "<p class=\"muted\">Consultando los resultados oficiales…</p>" : "";
  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Lotería</h2><p>Comprueba décimos y apuestas de todos los sorteos españoles</p></div></div>" +
    gamePills() +
    "<section class=\"card\"><h3>" + game.icon + " " + esc(game.name) + "</h3><p class=\"muted\">" + esc(game.desc) + "</p>" +
    (state.draws ? formHtml(game, inp) : "<p class=\"muted\">Cargando los últimos sorteos…</p>") +
    "<div style=\"margin-top:14px\"><button type=\"button\" class=\"btn primary\" data-lot-check " + (state.loading ? "disabled" : "") + ">Comprobar si tiene premio</button></div>" +
    "<div style=\"margin-top:10px\"><button type=\"button\" class=\"btn secondary\" data-lot-check-saved " + (state.checkingSaved ? "disabled" : "") + ">" + (state.checkingSaved ? "Comprobando tus números…" : "🎉 Comprobar mis números guardados") + "</button></div>" +
    alertsHtml() +
    loading + error + resultHtml() + "</section>" +
    drawInfoHtml(game) + historyHtml() +
    "<section class=\"card\"><h3>Importante</h3><p class=\"muted\">Esta comprobación es <b>informativa</b>. Los resultados proceden de la API pública y gratuita de Loterias API, con datos oficiales de SELAE. Lo único válido para cobrar un premio es la lista oficial de SELAE y el décimo o resguardo físico.</p>" +
    "<p class=\"muted\">Qué sale de tu iPhone: solo el juego que consultas y, en Lotería Nacional, el número de tu décimo con la fecha del sorteo, que se envían a Loterias API para calcular el premio; eso incluye la recomprobación automática de tus números guardados al abrir Inicio (una vez por sesión). En el resto de juegos tus números no salen: se comparan aquí con la combinación ganadora descargada, y el importe jugado nunca se envía. Las consultas se guardan cifradas en este dispositivo y puedes borrarlas cuando quieras.</p>" +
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

async function runCheck(){
  var game = gameBySlug(state.game);
  var inp = inputsFor(game);
  state.error = "";
  state.result = null;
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
      var res = await mcpCall("check_numbers", { game: "nacional", numbers: [decimoNum], drawDate: draw.drawDate });
      var dec = (res.additionalData && res.additionalData.decimos && res.additionalData.decimos[0]) || null;
      var centsPerDecimo = dec && Number.isFinite(Number(dec.prize)) ? Number(dec.prize)
        : (res.prize && Number.isFinite(Number(res.prize.prizeAmount)) ? Number(res.prize.prizeAmount) : 0);
      var isWin = !!(res.isWinner && centsPerDecimo > 0);
      var prizeText = "";
      if (isWin) {
        var totalCents = Math.round(centsPerDecimo * (amountPlayed / 20));
        prizeText = amountPlayed === 20
          ? "Premio por décimo: " + moneyFmt(centsPerDecimo)
          : "Premio por décimo: " + moneyFmt(centsPerDecimo) + " · Con tus " + moneyFmt(Math.round(amountPlayed * 100)) + " jugados: " + moneyFmt(totalCents);
      }
      result = {
        win: isWin,
        category: isWin ? ((res.prize && res.prize.categoryName) || "Premio por décimo") : "Sin premio",
        detail: isWin ? ((res.resumen || "") + " La lista oficial de SELAE y el décimo físico son lo único válido para cobrar.") : "Este décimo no tiene premio en el sorteo del " + dateFmt(draw.drawDate) + ".",
        prizeText: prizeText
      };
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
    result.drawDate = draw.drawDate;
    result.numbersText = numbersTextValue;
    state.result = result;
    saveHistory({
      id: "lot" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      game: game.slug, gameName: game.name, drawDate: draw.drawDate,
      numbersText: numbersTextValue, result: result.category,
      winner: result.win, prizeText: result.prizeText || "",
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    state.error = (err && err.message) || "No se ha podido comprobar el número.";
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
    var text = (res && res.text) || "";
    var found = text.match(/\b\d{5}\b/g) || [];
    var unique = [];
    found.forEach(function(n){ if (unique.indexOf(n) < 0) unique.push(n); });
    state.ocrCandidates = unique.slice(0, 5);
    if (unique.length === 1) {
      inputsFor(gameBySlug("nacional")).decimo = unique[0];
      state.ocrNote = "He leído el número " + unique[0] + " en la foto. Revísalo antes de comprobarlo.";
      if (api && api.toast) api.toast("Número leído: " + unique[0]);
    } else if (unique.length > 1) {
      state.ocrNote = "He leído varios números de 5 cifras en la foto. Toca el del décimo para usarlo.";
    } else {
      state.ocrNote = "No he podido leer ningún número de 5 cifras en la foto. Prueba con más luz y el décimo bien encuadrado, o escribe el número a mano.";
    }
  } catch (err) {
    state.ocrNote = "No se ha podido leer la foto (" + ((err && err.message) || "error del escáner") + "). Escribe el número a mano.";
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
  state.draws = null;
  state.next = null;
  state.drawDate = "";
  render();
  try {
    var entry = await getDraws(game);
    state.draws = entry.draws;
    state.next = entry.next || null;
    if (state.draws.length) state.drawDate = state.draws[0].drawDate;
  } catch (err) {
    state.error = (err && err.message) || "No se han podido cargar los últimos sorteos.";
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
    inputsFor(gameBySlug("nacional")).decimo = t.getAttribute("data-lot-candidate");
    state.ocrCandidates = [];
    state.ocrNote = "Número " + t.getAttribute("data-lot-candidate") + " listo para comprobar. Revísalo antes de pulsar «Comprobar».";
    render();
    return;
  }
  if (t.hasAttribute("data-lot-delete")) {
    var id = t.getAttribute("data-lot-delete");
    var item = (state.history || []).find(function(h){ return h.id === id; });
    var ok = api && api.confirm
      ? await api.confirm("¿Eliminar esta consulta de Lotería (" + (item ? item.gameName + " · " + item.numbersText : "") + ")?", "Eliminar consulta")
      : true;
    if (!ok) return;
    state.history = (state.history || []).filter(function(h){ return h.id !== id; });
    if (api && api.onChecks) api.onChecks(state.history.slice());
    render();
    return;
  }
  if (t.hasAttribute("data-lot-clear")) {
    var okClear = api && api.confirm
      ? await api.confirm("¿Borrar todo el historial de consultas de Lotería? Esta acción no se puede deshacer.", "Borrar historial")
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
  loadGame(state.game);
}

window.MiDiaLottery = Object.freeze({
  mount: mount,
  checkSaved: checkSavedNumbers,
  version: VERSION,
  games: GAMES,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { parseSavedNumbers: parseSavedNumbers, evalNumbers: evalNumbers, evalQuiniela: evalQuiniela, evalQuinigol: evalQuinigol, evalQuintuple: evalQuintuple, parseAmount: parseAmount, GAMES: GAMES }
});

})();
