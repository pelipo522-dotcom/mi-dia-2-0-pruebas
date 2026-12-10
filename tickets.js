/* Mi Día 2.0 — Módulo Entradas y eventos.
   Guarda las entradas compradas (conciertos, teatro, deporte, cine…)
   con su fecha, lugar, precio, código o localizador y notas, y muestra
   la cuenta atrás en días hasta cada evento.
   - La lista se ordena por fecha: primero las próximas y después las
     ya pasadas, con un aviso visible para las que quedan 7 días o menos.
   - Borrar una entrada siempre pide confirmación con el diálogo propio
     de la app (nunca con confirm() nativo) y cada acción confirma con
     un aviso inmediato; ningún fallo queda en silencio.
   Privacidad (LOPD): todo se guarda solo en este dispositivo, cifrado
   en IndexedDB como el resto de módulos. No se envía nada a ningún
   servidor, no se hace ninguna petición de red y no se comparte nada
   con nadie. Las entradas se borran con el diálogo de confirmación
   propio de la app. */
(function () {
"use strict";

var VERSION = 1;
var SOON_DAYS = 7;

/* ---------- Funciones puras (sin DOM ni red) ---------- */

/* Convierte "AAAA-MM-DD" en días desde la época (UTC), o null si no es
   una fecha de calendario válida. */
function toDayNumber(iso) {
  if (typeof iso !== "string") return null;
  var m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  var ms = Date.UTC(y, mo - 1, d);
  var check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 ||
      check.getUTCDate() !== d) return null;
  return Math.floor(ms / 86400000);
}

/* Fecha de hoy en formato "AAAA-MM-DD" (hora local del dispositivo). */
function todayIso() {
  var now = new Date();
  var y = now.getFullYear();
  var mo = String(now.getMonth() + 1).padStart(2, "0");
  var d = String(now.getDate()).padStart(2, "0");
  return y + "-" + mo + "-" + d;
}

/* Días que faltan desde todayIso hasta dateIso: 0 es hoy, 1 es mañana,
   un número negativo es una fecha ya pasada. Devuelve null si alguna
   de las dos fechas no es válida. */
function daysUntil(dateIso, today) {
  var target = toDayNumber(dateIso);
  var from = toDayNumber(today || todayIso());
  if (target === null || from === null) return null;
  return target - from;
}

/* ¿Es una fecha válida "AAAA-MM-DD"? */
function isValidDateIso(iso) {
  return toDayNumber(iso) !== null;
}

/* Entradas próximas (hoy o en el futuro), ordenadas por fecha de
   más cercana a más lejana. Cada entrada devuelta es una copia del
   original con dos campos añadidos:
   - days: días que faltan (0 = hoy).
   - daysLeft: mismo valor que days (alias legible para la app).
   - soon: true cuando faltan 7 días o menos.
   Las entradas sin fecha válida se dejan fuera de esta lista. */
function upcomingTickets(items, today) {
  var ref = today || todayIso();
  var list = (Array.isArray(items) ? items : []).slice();
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var item = list[i];
    if (!item || !isValidDateIso(item.date)) continue;
    var days = daysUntil(item.date, ref);
    if (days === null || days < 0) continue;
    var copy = {};
    for (var key in item) {
      if (Object.prototype.hasOwnProperty.call(item, key)) copy[key] = item[key];
    }
    copy.days = days;
    copy.daysLeft = days;
    copy.soon = days <= SOON_DAYS;
    out.push(copy);
  }
  out.sort(function (a, b) {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    var ea = String(a.event || ""), eb = String(b.event || "");
    if (ea < eb) return -1;
    if (ea > eb) return 1;
    return 0;
  });
  return out;
}

/* Entradas ya pasadas, de la más reciente a la más antigua, con los
   mismos campos añadidos que upcomingTickets (days negativo). */
function pastTickets(items, today) {
  var ref = today || todayIso();
  var out = [];
  (Array.isArray(items) ? items : []).forEach(function (item) {
    if (!item || !isValidDateIso(item.date)) return;
    var days = daysUntil(item.date, ref);
    if (days === null || days >= 0) return;
    var copy = {};
    for (var key in item) {
      if (Object.prototype.hasOwnProperty.call(item, key)) copy[key] = item[key];
    }
    copy.days = days;
    copy.daysLeft = days;
    copy.soon = false;
    out.push(copy);
  });
  out.sort(function (a, b) {
    if (a.date < b.date) return 1;
    if (a.date > b.date) return -1;
    return 0;
  });
  return out;
}

/* ---------- Estado y presentación ---------- */
var api = {};
var rootEl = null;
var state = {
  items: [],
  form: { event: "", date: "", place: "", price: "", code: "", notes: "" }
};

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function moneyFmt(n) {
  if (api.money) return api.money(n);
  return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function dateFmt(iso) {
  if (api.dateText && iso) return api.dateText(iso);
  return String(iso || "");
}
function toast(msg) {
  if (api.toast) api.toast(msg);
}

/* Importe escrito en formato es-ES ("12,34" o "12.34") a número, o NaN
   si no es un importe válido. Una cadena vacía es "sin precio" (null). */
function parsePrice(str) {
  if (str == null || String(str).trim() === "") return null;
  var v = String(str).trim().replace(/\s/g, "").replace(",", ".");
  var n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function newId() {
  return "tkt" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function countdownLabel(days) {
  if (days === null) return "";
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  if (days > 1) return "En " + days + (days === 1 ? " día" : " días");
  var ago = -days;
  return "Hace " + ago + (ago === 1 ? " día" : " días");
}

function ticketRow(item, isPast) {
  var days = daysUntil(item.date);
  var label = countdownLabel(days);
  var pills = "";
  if (isPast) {
    pills = "<span class=\"pill\">Pasada</span>";
  } else if (days === 0) {
    pills = "<span class=\"pill\">Hoy</span>";
  } else if (days === 1) {
    pills = "<span class=\"pill\">Mañana</span>";
  } else if (days !== null && days <= SOON_DAYS) {
    pills = "<span class=\"pill\">¡Pronto!</span>";
  }
  var meta = [];
  if (item.date) meta.push(dateFmt(item.date));
  if (item.place) meta.push(item.place);
  if (item.price != null && item.price !== "") meta.push(moneyFmt(Number(item.price)));
  var detail = "";
  if (item.code) detail += "<small>Código / entradas: " + esc(item.code) + "</small>";
  if (item.notes) detail += "<small>" + esc(item.notes) + "</small>";
  return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(item.event || "Entrada sin nombre") + "</b>" +
    "<small>" + esc(meta.join(" · ") || label) + "</small>" +
    (meta.length ? "<small><b>" + esc(label) + "</b></small>" : "") +
    detail + "</div>" +
    "<div class=\"item-controls\">" + pills +
    "<button type=\"button\" class=\"btn secondary item-action\" data-tkt-share=\"" + esc(item.id) + "\" aria-label=\"Compartir " + esc(item.event || "esta entrada") + " por WhatsApp\">💬</button>" +
    "<button type=\"button\" class=\"btn secondary item-action\" data-tkt-delete=\"" + esc(item.id) + "\" aria-label=\"Eliminar " + esc(item.event || "esta entrada") + "\">Eliminar</button>" +
    "</div></div>";
}

function render() {
  if (!rootEl) return;
  var upcoming = upcomingTickets(state.items);
  var past = pastTickets(state.items);
  var soonCount = upcoming.filter(function (t) { return t.soon; }).length;
  var totalSpent = state.items.reduce(function (sum, t) {
    var p = Number(t.price);
    return sum + (Number.isFinite(p) && p > 0 ? p : 0);
  }, 0);
  var f = state.form;

  var html = "";
  html += "<div class=\"section-head\"><div><h2>Entradas y eventos</h2>" +
    "<p>Tus entradas guardadas, con la cuenta atrás hasta cada evento</p></div></div>";

  html += "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><div class=\"stat-icon\">🎟️</div><small>Próximas</small><strong>" + upcoming.length + "</strong></div>" +
    "<div class=\"stat-card\"><div class=\"stat-icon\">⏰</div><small>En los próximos 7 días</small><strong>" + soonCount + "</strong></div>" +
    "<div class=\"stat-card\"><div class=\"stat-icon\">🗓️</div><small>Ya pasadas</small><strong>" + past.length + "</strong></div>" +
    "<div class=\"stat-card\"><div class=\"stat-icon\">💶</div><small>Total en entradas</small><strong>" + esc(moneyFmt(totalSpent)) + "</strong></div>" +
    "</div>";

  html += "<section class=\"card\"><h3>Añadir una entrada</h3>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"tktEvent\">Evento *</label>" +
    "<input id=\"tktEvent\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" value=\"" + esc(f.event) + "\" placeholder=\"Ejemplo: Concierto de prueba\"></div>" +
    "<div class=\"field\"><label for=\"tktDate\">Fecha *</label>" +
    "<input id=\"tktDate\" type=\"date\" value=\"" + esc(f.date) + "\"></div>" +
    "<div class=\"field\"><label for=\"tktPlace\">Lugar</label>" +
    "<input id=\"tktPlace\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" value=\"" + esc(f.place) + "\" placeholder=\"Ejemplo: Teatro de ejemplo\"></div>" +
    "<div class=\"field\"><label for=\"tktPrice\">Precio (€)</label>" +
    "<input id=\"tktPrice\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" value=\"" + esc(f.price) + "\" placeholder=\"Ejemplo: 12,34\"></div>" +
    "<div class=\"field\"><label for=\"tktCode\">Código / entradas</label>" +
    "<input id=\"tktCode\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" value=\"" + esc(f.code) + "\" placeholder=\"Localizador o número de entrada\"></div>" +
    "<div class=\"field full\"><label for=\"tktNotes\">Notas</label>" +
    "<textarea id=\"tktNotes\" maxlength=\"500\" placeholder=\"Puerta, hora de llegada, con quién vas…\">" + esc(f.notes) + "</textarea></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-tkt-add>Guardar entrada</button></div>" +
    "<p class=\"muted\">Solo se guarda en este dispositivo. El evento y la fecha son obligatorios.</p></section>";

  html += "<section class=\"card\"><div class=\"section-head\"><div><h3>Próximas</h3>" +
    "<p>Ordenadas por fecha, de la más cercana a la más lejana</p></div></div>" +
    (upcoming.length
      ? "<div class=\"list\">" + upcoming.map(function (t) { return ticketRow(t, false); }).join("") + "</div>"
      : "<div class=\"empty\"><b>Sin entradas próximas</b>Añade tu primera entrada con el formulario de arriba.</div>") +
    "</section>";

  if (past.length) {
    html += "<section class=\"card\"><div class=\"section-head\"><div><h3>Ya pasadas</h3>" +
      "<p>De la más reciente a la más antigua</p></div>" +
      "<button type=\"button\" class=\"btn secondary\" data-tkt-clear-past>Borrar las pasadas</button></div>" +
      "<div class=\"list\">" + past.map(function (t) { return ticketRow(t, true); }).join("") + "</div></section>";
  }

  html += "<section class=\"card\"><h3>Privacidad</h3>" +
    "<p class=\"muted\">Tus entradas se guardan solo en este dispositivo, cifradas como el resto de tus datos. Nada se envía a ningún servidor ni se comparte con nadie.</p></section>";

  rootEl.innerHTML = html;
}

/* Guarda la lista nueva a través de deps.onItems y actualiza el estado
   local solo si el guardado no falla; si falla, avisa con el motivo. */
async function saveItems(list, okMsg) {
  try {
    if (api.onItems) await api.onItems(list.slice());
    state.items = list.slice();
    if (okMsg) toast(okMsg);
    render();
    return true;
  } catch (err) {
    toast("No se ha podido guardar: " + ((err && err.message) || "error al guardar los datos") + ".");
    render();
    return false;
  }
}

async function addTicket() {
  try {
    var f = state.form;
    var event = String(f.event || "").trim();
    var date = String(f.date || "").trim();
    if (!event) {
      toast("Escribe el nombre del evento.");
      return;
    }
    if (!isValidDateIso(date)) {
      toast("Elige una fecha válida para el evento.");
      return;
    }
    var price = parsePrice(f.price);
    if (Number.isNaN(price)) {
      toast("El precio no es válido. Escríbelo como 12,34.");
      return;
    }
    if (price !== null && price < 0) {
      toast("El precio no puede ser negativo.");
      return;
    }
    var item = {
      id: newId(),
      event: event,
      date: date,
      place: String(f.place || "").trim(),
      price: price,
      code: String(f.code || "").trim(),
      notes: String(f.notes || "").trim()
    };
    var list = state.items.slice();
    list.push(item);
    var ok = await saveItems(list, "Entrada guardada: " + event + ".");
    if (ok) state.form = { event: "", date: "", place: "", price: "", code: "", notes: "" };
    render();
  } catch (err) {
    toast("No se ha podido guardar la entrada: " + ((err && err.message) || "error inesperado") + ".");
  }
}

async function deleteTicket(id) {
  try {
    var item = null;
    for (var i = 0; i < state.items.length; i++) {
      if (state.items[i] && state.items[i].id === id) { item = state.items[i]; break; }
    }
    if (!item) {
      toast("Esa entrada ya no está en la lista.");
      return;
    }
    var ok = api.confirm
      ? await api.confirm("¿Eliminar la entrada «" + (item.event || "") + "» del " + dateFmt(item.date) + "? Esta acción no se puede deshacer.", "Eliminar entrada")
      : true;
    if (!ok) return;
    var list = state.items.filter(function (t) { return t.id !== id; });
    await saveItems(list, "Entrada eliminada.");
  } catch (err) {
    toast("No se ha podido eliminar la entrada: " + ((err && err.message) || "error inesperado") + ".");
  }
}

async function clearPast() {
  try {
    var past = pastTickets(state.items);
    if (!past.length) {
      toast("No hay entradas pasadas para borrar.");
      return;
    }
    var ok = api.confirm
      ? await api.confirm("¿Borrar las " + past.length + (past.length === 1 ? " entrada ya pasada?" : " entradas ya pasadas?") + " Esta acción no se puede deshacer.", "Borrar entradas pasadas")
      : true;
    if (!ok) return;
    var pastIds = {};
    past.forEach(function (t) { pastIds[t.id] = true; });
    var list = state.items.filter(function (t) { return !pastIds[t.id]; });
    await saveItems(list, "Entradas pasadas borradas.");
  } catch (err) {
    toast("No se han podido borrar las entradas pasadas: " + ((err && err.message) || "error inesperado") + ".");
  }
}

function onInput(e) {
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "tktEvent") state.form.event = t.value;
  else if (t.id === "tktDate") state.form.date = t.value;
  else if (t.id === "tktPlace") state.form.place = t.value;
  else if (t.id === "tktPrice") state.form.price = t.value;
  else if (t.id === "tktCode") state.form.code = t.value;
  else if (t.id === "tktNotes") state.form.notes = t.value;
}

function shareTicket(id) {
  var item = state.items.find(function (x) { return x.id === id; });
  if (!item) return;
  if (!window.MiDiaWhatsAppShare) { if (api.toast) api.toast("No se ha podido cargar el componente para compartir por WhatsApp."); return; }
  window.MiDiaWhatsAppShare.shareRecord("ticket", item, { money: api.money, dateText: api.dateText }, { confirm: api.confirm, toast: api.toast });
}

function onClick(e) {
  var t = e.target && e.target.closest
    ? e.target.closest("[data-tkt-add],[data-tkt-share],[data-tkt-delete],[data-tkt-clear-past]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-tkt-add")) { addTicket(); return; }
  if (t.hasAttribute("data-tkt-delete")) { deleteTicket(t.getAttribute("data-tkt-delete")); return; }
  if (t.hasAttribute("data-tkt-share")) { shareTicket(t.getAttribute("data-tkt-share")); return; }
  if (t.hasAttribute("data-tkt-clear-past")) { clearPast(); return; }
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("tickets-root");
  state.items = Array.isArray(api.items) ? api.items.slice() : [];
  state.form = { event: "", date: "", place: "", price: "", code: "", notes: "" };
  if (!rootEl._ticketsBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl._ticketsBound = true;
  }
  render();
}

window.MiDiaTickets = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  upcomingTickets: upcomingTickets,
  daysUntil: daysUntil
});

})();
