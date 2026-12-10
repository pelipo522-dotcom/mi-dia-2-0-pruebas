/* Mi Día 2.0 — «A suertes»: decide por mí con herramientas de azar.
   Dados, cara o cruz, número al azar, sí o no, elegir de una lista
   (la tuya, guardada para reutilizarla) y piedra, papel o tijera
   contra la app. Todo ocurre en este dispositivo, sin conexión y sin
   enviar nada a ningún servidor (LOPD): la lista de opciones se guarda
   cifrada con el resto de tus datos, como cualquier otro registro.
   Sin confirm() ni prompt() nativos y sin peticiones de red. */
(function () {
"use strict";
var VERSION = 1;

/* ---------- Datos ---------- */
var DICE_FACES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
var RPS_CHOICES = ["piedra", "papel", "tijera"];
var RPS_LABEL = { piedra: "🪨 Piedra", papel: "📄 Papel", tijera: "✂️ Tijera" };
/* Atajos rápidos: los dos primeros son listas que se eligen al azar;
   los tres últimos lanzan directamente su herramienta. */
var PRESETS = [
  { id: "pizza", label: "🍕 Pizza o tortilla", kind: "pick", options: ["Pizza", "Tortilla"] },
  { id: "fiesta", label: "🎉 Ir de fiesta o quedarse en casa", kind: "pick", options: ["Ir de fiesta", "Quedarse en casa"] },
  { id: "moneda", label: "🪙 Cara o cruz", kind: "coin" },
  { id: "sino", label: "Sí o no", kind: "yesno" },
  { id: "numero", label: "🔢 Número al azar (1–100)", kind: "number", min: 1, max: 100 }
];

/* ---------- Funciones puras ---------- */
function defaultRng() { return Math.random(); }
function rollDice(count, rng) {
  var rand = typeof rng === "function" ? rng : defaultRng;
  var n = count === 2 ? 2 : 1;
  var dice = [];
  for (var i = 0; i < n; i++) dice.push(1 + Math.floor(rand() * 6));
  return { dice: dice, total: dice.reduce(function (a, b) { return a + b; }, 0) };
}
function diceFace(value) { return DICE_FACES[value - 1] || "?"; }
function flipCoin(rng) {
  var rand = typeof rng === "function" ? rng : defaultRng;
  return rand() < 0.5 ? "cara" : "cruz";
}
function randomInt(min, max, rng) {
  if (!Number.isInteger(min) || !Number.isInteger(max)) {
    throw new RangeError("El mínimo y el máximo deben ser números enteros.");
  }
  if (min > max) throw new RangeError("El mínimo no puede ser mayor que el máximo.");
  var rand = typeof rng === "function" ? rng : defaultRng;
  return min + Math.floor(rand() * (max - min + 1));
}
function yesNo(rng) {
  var rand = typeof rng === "function" ? rng : defaultRng;
  return rand() < 0.5 ? "Sí" : "No";
}
/* Una opción por línea; se quitan vacías y repetidas, sin cambiar el orden. */
function parseList(text) {
  var seen = {};
  var out = [];
  String(text == null ? "" : text).split(/\r?\n/).forEach(function (line) {
    var item = String(line).trim();
    if (!item || seen[item]) return;
    seen[item] = true;
    out.push(item);
  });
  return out;
}
function pickFromList(items, rng) {
  if (!Array.isArray(items) || !items.length) return null;
  var rand = typeof rng === "function" ? rng : defaultRng;
  return items[Math.floor(rand() * items.length)];
}
function presetById(id) {
  for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
  return null;
}
/* Resuelve un atajo: devuelve {kind, result, options?} o null si no existe. */
function pickPreset(id, rng) {
  var preset = presetById(id);
  if (!preset) return null;
  if (preset.kind === "pick") return { kind: "pick", preset: preset, result: pickFromList(preset.options, rng) };
  if (preset.kind === "coin") return { kind: "coin", preset: preset, result: flipCoin(rng) };
  if (preset.kind === "yesno") return { kind: "yesno", preset: preset, result: yesNo(rng) };
  if (preset.kind === "number") return { kind: "number", preset: preset, result: randomInt(preset.min, preset.max, rng) };
  return null;
}
function playRps(player, rng) {
  if (RPS_CHOICES.indexOf(player) === -1) throw new RangeError("Jugada no válida: piedra, papel o tijera.");
  var rand = typeof rng === "function" ? rng : defaultRng;
  var computer = RPS_CHOICES[Math.floor(rand() * 3)];
  var outcome = "draw";
  if (player !== computer) {
    var wins = (player === "piedra" && computer === "tijera") ||
      (player === "tijera" && computer === "papel") ||
      (player === "papel" && computer === "piedra");
    outcome = wins ? "win" : "lose";
  }
  return { player: player, computer: computer, outcome: outcome };
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
var savedOptions = [];

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) {
  if (api.toast) { try { api.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ } }
}
function rng() { return typeof api.rng === "function" ? api.rng() : Math.random(); }
function $(id) { return rootEl && rootEl.querySelector ? rootEl.querySelector("#" + id) : null; }
function setResult(id, html) {
  var el = $(id);
  if (el) el.innerHTML = html;
}
/* Animación sencilla: unos valores al azar que van cambiando y luego el
   resultado final. Con animate:false (pruebas) el resultado es inmediato. */
function showAnimated(id, finalHtml, tick) {
  var el = $(id);
  if (!el) return;
  if (api.animate === false || typeof tick !== "function") { el.innerHTML = finalHtml; return; }
  var n = 0;
  var timer = setInterval(function () {
    n++;
    if (el.isConnected === false || !rootEl) { clearInterval(timer); return; }
    if (n >= 6) { clearInterval(timer); el.innerHTML = finalHtml; }
    else { el.innerHTML = tick(n); }
  }, 70);
}
function bigResult(text) {
  return '<p style="font-size:26px;font-weight:700;margin:8px 0 2px">' + text + "</p>";
}
function savedListHtml() {
  if (!savedOptions.length) return '<p class="muted">Aún no has guardado ninguna lista.</p>';
  return '<p class="muted">Tu lista guardada (' + savedOptions.length + ' opciones):</p><p>' +
    savedOptions.map(function (o) { return '<span class="chip">' + esc(o) + "</span>"; }).join(" ") + "</p>";
}
function renderSaved() {
  var el = $("decideSavedList");
  if (el) el.innerHTML = savedListHtml();
}
function render() {
  var presetBtns = PRESETS.map(function (p) {
    return '<button class="btn secondary" data-decide="preset" data-preset="' + esc(p.id) + '">' + esc(p.label) + "</button>";
  }).join("");
  rootEl.innerHTML =
    '<section class="card"><div class="section-head"><div><h3>🎲 A suertes</h3><p>Cuando no sabes qué elegir, deja que el azar decida por ti. Todo ocurre en tu móvil, sin conexión.</p></div></div></section>' +
    '<section class="card"><h3>✍️ Mis opciones</h3><p class="muted">Escribe tus opciones, una por línea, y guárdalas para reutilizarlas cuando quieras.</p>' +
    '<div class="field"><label for="decideListInput">Tus opciones</label><textarea id="decideListInput" rows="4" placeholder="Pizza\nTortilla\nIr de fiesta\nQuedarse en casa">' + esc(savedOptions.join("\n")) + "</textarea></div>" +
    '<div class="toolbar"><button class="btn secondary" data-decide="save-list">💾 Guardar lista</button>' +
    '<button class="btn primary" data-decide="pick-custom">🎲 ¡Elige por mí!</button>' +
    '<button class="btn secondary" data-decide="clear-list">🗑️ Borrar lista</button></div>' +
    '<div id="decideCustomResult" aria-live="polite"></div><div id="decideSavedList">' + savedListHtml() + "</div></section>" +
    '<section class="card"><h3>⚡ Atajos rápidos</h3><p class="muted">Los de siempre, con un toque.</p><div class="toolbar">' + presetBtns + '</div><div id="decidePresetResult" aria-live="polite"></div></section>' +
    '<section class="card"><h3>🎲 Dados</h3><div class="toolbar"><button class="btn secondary" data-decide="dice" data-count="1">🎲 Un dado</button>' +
    '<button class="btn secondary" data-decide="dice" data-count="2">🎲🎲 Dos dados</button></div><div id="decideDiceResult" aria-live="polite"></div></section>' +
    '<section class="card"><h3>🪙 Cara o cruz</h3><div class="toolbar"><button class="btn primary" data-decide="coin">🪙 Tirar la moneda</button></div><div id="decideCoinResult" aria-live="polite"></div></section>' +
    '<section class="card"><h3>🔢 Número al azar</h3><div class="toolbar"><label for="decideMin">De</label><input id="decideMin" type="number" inputmode="numeric" value="1" style="width:90px">' +
    '<label for="decideMax">a</label><input id="decideMax" type="number" inputmode="numeric" value="100" style="width:90px">' +
    '<button class="btn primary" data-decide="number">🔢 Elegir número</button></div><div id="decideNumberResult" aria-live="polite"></div></section>' +
    '<section class="card"><h3>❓ Sí o no</h3><div class="toolbar"><button class="btn primary" data-decide="yesno">❓ ¿Sí o no?</button></div><div id="decideYesNoResult" aria-live="polite"></div></section>' +
    '<section class="card"><h3>✊✋✌️ Piedra, papel o tijera</h3><p class="muted">Elige tu jugada; la app elige la suya al azar.</p><div class="toolbar">' +
    '<button class="btn secondary" data-decide="rps" data-move="piedra">🪨 Piedra</button>' +
    '<button class="btn secondary" data-decide="rps" data-move="papel">📄 Papel</button>' +
    '<button class="btn secondary" data-decide="rps" data-move="tijera">✂️ Tijera</button></div><div id="decideRpsResult" aria-live="polite"></div></section>';
}
function currentList() {
  var input = $("decideListInput");
  var typed = input ? parseList(input.value) : [];
  return typed.length ? typed : savedOptions.slice();
}
async function saveList() {
  var input = $("decideListInput");
  var list = input ? parseList(input.value) : [];
  if (list.length < 2) {
    setResult("decideCustomResult", '<p class="muted">Escribe al menos dos opciones para guardar la lista.</p>');
    return;
  }
  savedOptions = list;
  if (typeof api.onDecideOptions === "function") {
    try { await api.onDecideOptions(list.slice()); } catch (e) {
      toast("La lista se ha guardado solo en esta pantalla: no se pudo guardar en tus datos.");
    }
  }
  renderSaved();
  toast("Lista guardada: " + list.length + " opciones.");
}
function pickCustom() {
  var list = currentList();
  if (list.length < 2) {
    setResult("decideCustomResult", '<p class="muted">Escribe al menos dos opciones (una por línea) para que la suerte elija.</p>');
    return;
  }
  var picked = pickFromList(list, rng);
  var finalHtml = bigResult("🎲 La suerte dice: " + esc(picked)) +
    '<p class="muted">Entre ' + list.length + " opciones.</p>";
  showAnimated("decideCustomResult", finalHtml, function () {
    return bigResult("🎲 " + esc(pickFromList(list, rng)));
  });
}
function runPreset(id) {
  var out = pickPreset(id, rng);
  if (!out) { setResult("decidePresetResult", '<p class="muted">Ese atajo no existe.</p>'); return; }
  var preset = out.preset;
  if (out.kind === "pick") {
    var input = $("decideListInput");
    if (input) input.value = preset.options.join("\n");
    var finalHtml = bigResult("🎲 La suerte dice: " + esc(out.result)) +
      '<p class="muted">' + esc(preset.label) + "</p>";
    showAnimated("decidePresetResult", finalHtml, function () {
      return bigResult("🎲 " + esc(pickFromList(preset.options, rng)));
    });
  } else if (out.kind === "coin") {
    var coinHtml = bigResult(out.result === "cara" ? "🪙 Cara" : "🪙 Cruz");
    showAnimated("decidePresetResult", coinHtml, function (n) {
      return bigResult(n % 2 ? "🪙 Cara" : "🪙 Cruz");
    });
  } else if (out.kind === "yesno") {
    showAnimated("decidePresetResult", bigResult(out.result === "Sí" ? "✅ Sí" : "❌ No"), function (n) {
      return bigResult(n % 2 ? "✅ Sí" : "❌ No");
    });
  } else if (out.kind === "number") {
    showAnimated("decidePresetResult", bigResult("🔢 " + out.result), function () {
      return bigResult("🔢 " + randomInt(preset.min, preset.max, rng));
    });
  }
}
function onClick(e) {
  var btn = e.target && e.target.closest ? e.target.closest("[data-decide]") : null;
  if (!btn || !rootEl || !rootEl.contains || !rootEl.contains(btn)) return;
  var action = btn.getAttribute("data-decide");
  if (action === "save-list") { saveList(); return; }
  if (action === "pick-custom") { pickCustom(); return; }
  if (action === "clear-list") {
    savedOptions = [];
    var input = $("decideListInput");
    if (input) input.value = "";
    if (typeof api.onDecideOptions === "function") {
      Promise.resolve(api.onDecideOptions([])).catch(function () {
        toast("No se pudo borrar la lista guardada.");
      });
    }
    renderSaved();
    setResult("decideCustomResult", '<p class="muted">Lista borrada.</p>');
    return;
  }
  if (action === "preset") { runPreset(btn.getAttribute("data-preset")); return; }
  if (action === "dice") {
    var roll = rollDice(btn.getAttribute("data-count") === "2" ? 2 : 1, rng);
    var faces = roll.dice.map(function (v) { return diceFace(v); }).join(" ");
    var finalHtml = bigResult(faces) + (roll.dice.length > 1 ? '<p class="muted">Total: ' + roll.total + "</p>" : "");
    showAnimated("decideDiceResult", finalHtml, function () {
      var r = rollDice(roll.dice.length, rng);
      return bigResult(r.dice.map(function (v) { return diceFace(v); }).join(" "));
    });
    return;
  }
  if (action === "coin") {
    var coin = flipCoin(rng);
    showAnimated("decideCoinResult", bigResult(coin === "cara" ? "🪙 Cara" : "🪙 Cruz"), function (n) {
      return bigResult(n % 2 ? "🪙 Cara" : "🪙 Cruz");
    });
    return;
  }
  if (action === "number") {
    var minEl = $("decideMin"), maxEl = $("decideMax");
    var min = minEl ? parseInt(minEl.value, 10) : NaN;
    var max = maxEl ? parseInt(maxEl.value, 10) : NaN;
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      setResult("decideNumberResult", '<p class="muted">Escribe un mínimo y un máximo válidos.</p>');
      return;
    }
    if (min > max) {
      setResult("decideNumberResult", '<p class="muted">El mínimo no puede ser mayor que el máximo.</p>');
      return;
    }
    var value = randomInt(min, max, rng);
    showAnimated("decideNumberResult", bigResult("🔢 " + value), function () {
      return bigResult("🔢 " + randomInt(min, max, rng));
    });
    return;
  }
  if (action === "yesno") {
    var answer = yesNo(rng);
    showAnimated("decideYesNoResult", bigResult(answer === "Sí" ? "✅ Sí" : "❌ No"), function (n) {
      return bigResult(n % 2 ? "✅ Sí" : "❌ No");
    });
    return;
  }
  if (action === "rps") {
    var game = playRps(btn.getAttribute("data-move"), rng);
    var outcome = game.outcome === "win" ? "¡Ganas tú! 🎉" : game.outcome === "lose" ? "Gana la app 😅" : "Empate 🤝";
    setResult("decideRpsResult",
      "<p>Tú: <strong>" + esc(RPS_LABEL[game.player]) + "</strong> · La app: <strong>" + esc(RPS_LABEL[game.computer]) + "</strong></p>" +
      bigResult(outcome));
    return;
  }
}
function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  savedOptions = Array.isArray(api.decideOptions) ? api.decideOptions.slice() : [];
  render();
  if (!rootEl._decideBound) {
    rootEl.addEventListener("click", onClick);
    rootEl._decideBound = true;
  }
}

window.MiDiaDecide = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  rollDice: rollDice,
  diceFace: diceFace,
  flipCoin: flipCoin,
  randomInt: randomInt,
  yesNo: yesNo,
  parseList: parseList,
  pickFromList: pickFromList,
  pickPreset: pickPreset,
  playRps: playRps,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { DICE_FACES: DICE_FACES, RPS_CHOICES: RPS_CHOICES, RPS_LABEL: RPS_LABEL, PRESETS: PRESETS, presetById: presetById }
});

})();
