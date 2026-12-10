/* Mi Día 2.0 — Módulo Checklist de maleta.
   Listas de equipaje para cada viaje: crea una lista (con un viaje
   opcional elegido entre tus viajes, o sin viaje, por ejemplo
   "Maleta de fin de semana"), añade cosas, marca lo que ya está
   metido en la maleta y ve el progreso de cada lista.
   Una lista se puede duplicar para reutilizarla en otro viaje
   (la copia empieza con todo sin marcar) y se puede borrar con el
   diálogo de confirmación propio de la app.
   Privacidad (LOPD): todo se hace en este dispositivo; las listas
   se guardan cifradas en IndexedDB como el resto de módulos y se
   borran con el diálogo de confirmación propio de la app. No se
   envía ningún dato a ningún servidor. Funciona sin conexión. */
(function () {
"use strict";

var VERSION = 1;

/* ---------- Estado ---------- */
var api = {};
var rootEl = null;
var state = { lists: [] };

/* ---------- Utilidades ---------- */
function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtDate(iso) {
  if (api.dateText && iso) return api.dateText(iso);
  return String(iso || "").slice(0, 10);
}
function newId() {
  return "pack" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function tripById(id) {
  var trips = Array.isArray(api.trips) ? api.trips : [];
  for (var i = 0; i < trips.length; i++) if (trips[i] && trips[i].id === id) return trips[i];
  return null;
}
function listById(id) {
  for (var i = 0; i < state.lists.length; i++) if (state.lists[i] && state.lists[i].id === id) return state.lists[i];
  return null;
}
function tripOptions(selectedId) {
  var trips = (Array.isArray(api.trips) ? api.trips : []).filter(function (t) {
    return t && t.kind === "Viaje";
  });
  var html = "<option value=\"\">Sin viaje</option>";
  trips.forEach(function (t) {
    var label = t.title || "Viaje sin nombre";
    if (t.start) label += " · " + fmtDate(t.start);
    html += "<option value=\"" + esc(t.id) + "\"" + (t.id === selectedId ? " selected" : "") + ">" + esc(label) + "</option>";
  });
  return html;
}

/* ---------- Progreso (función pura) ---------- */
function packingProgress(list) {
  var items = (list && Array.isArray(list.items)) ? list.items : [];
  var done = 0;
  items.forEach(function (it) { if (it && it.checked) done++; });
  return { done: done, total: items.length };
}
function progressText(list) {
  var p = packingProgress(list);
  if (p.total === 0) return "Lista vacía: añade cosas para meter en la maleta.";
  var word = p.done === 1 ? "metido" : "metidos";
  return p.done + " de " + p.total + " " + word + " en la maleta";
}

/* ---------- Guardado ---------- */
function saveLists() {
  if (api.onLists) api.onLists(state.lists.slice());
}
function failToast(msg) {
  if (api.toast) api.toast(msg);
}

/* ---------- Presentación ---------- */
function injectStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById("packingStyles")) return;
  var st = document.createElement("style");
  st.id = "packingStyles";
  st.textContent = [
    ".packing-root input,.packing-root select{font-size:16px;min-height:44px}",
    ".packing-root .btn{min-height:44px}",
    ".pack-item{display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--hatch-widget-border,#e3e6de)}",
    ".pack-item:last-child{border-bottom:0}",
    ".pack-item input[type=\"checkbox\"]{width:22px;height:22px;min-height:22px;flex:0 0 auto}",
    ".pack-item .pack-name{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}",
    ".pack-item.is-done .pack-name{text-decoration:line-through;opacity:.6}",
    ".pack-del{min-width:44px;min-height:44px;font-size:20px;line-height:1}"
  ].join("\n");
  document.head.appendChild(st);
}

function listCard(list) {
  var p = packingProgress(list);
  var trip = list.tripId ? tripById(list.tripId) : null;
  var pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  var itemsHtml;
  if (!list.items || !list.items.length) {
    itemsHtml = "<p class=\"muted\">Esta lista aún no tiene cosas. Añade la primera abajo.</p>";
  } else {
    itemsHtml = list.items.map(function (it, i) {
      return "<div class=\"pack-item" + (it.checked ? " is-done" : "") + "\">" +
        "<input type=\"checkbox\" data-pack-toggle=\"" + esc(list.id) + ":" + i + "\"" + (it.checked ? " checked" : "") +
        " aria-label=\"Meter en la maleta: " + esc(it.name) + "\">" +
        "<span class=\"pack-name\">" + esc(it.name) + "</span>" +
        "<button type=\"button\" class=\"btn secondary pack-del\" data-pack-del-item=\"" + esc(list.id) + ":" + i + "\" aria-label=\"Quitar " + esc(it.name) + " de la lista\">×</button></div>";
    }).join("");
  }
  return "<section class=\"card\"><div class=\"section-head\"><div><h3>🧳 " + esc(list.title) + "</h3>" +
    "<p>" + (trip ? "Viaje: " + esc(trip.title) + (trip.start ? " · " + esc(fmtDate(trip.start)) : "") : "Sin viaje asociado") + "</p></div>" +
    "<span class=\"pill\">" + p.done + "/" + p.total + " · " + pct + "%</span></div>" +
    "<p><b>" + esc(progressText(list)) + "</b></p>" +
    "<div class=\"field\"><label for=\"packTrip-" + esc(list.id) + "\">Viaje de esta lista</label>" +
    "<select id=\"packTrip-" + esc(list.id) + "\" data-pack-trip=\"" + esc(list.id) + "\">" + tripOptions(list.tripId || "") + "</select></div>" +
    itemsHtml +
    "<div class=\"form-grid\" style=\"margin-top:12px\"><div class=\"field\"><label for=\"packAdd-" + esc(list.id) + "\">Añadir algo a la maleta</label>" +
    "<input id=\"packAdd-" + esc(list.id) + "\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" placeholder=\"Ejemplo: Cargador del móvil\"></div></div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-pack-add=\"" + esc(list.id) + "\">Añadir a la lista</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-pack-duplicate=\"" + esc(list.id) + "\">Duplicar lista</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-pack-delete=\"" + esc(list.id) + "\">Borrar lista</button></div></section>";
}

function render() {
  if (!rootEl) return;
  var lists = state.lists || [];
  var html = "<div class=\"section-head\"><div><h2>Checklist de maleta</h2><p>Prepara el equipaje de cada viaje y marca lo que ya está dentro</p></div></div>" +
    "<section class=\"card\"><h3>Nueva lista</h3>" +
    "<div class=\"form-grid\"><div class=\"field\"><label for=\"packNewTitle\">Nombre de la lista</label>" +
    "<input id=\"packNewTitle\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" placeholder=\"Ejemplo: Maleta de fin de semana\"></div>" +
    "<div class=\"field\"><label for=\"packNewTrip\">Viaje (opcional)</label>" +
    "<select id=\"packNewTrip\">" + tripOptions("") + "</select></div></div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-pack-create>Crear lista</button></div></section>";
  if (!lists.length) {
    html += "<div class=\"empty\"><b>Sin listas de equipaje todavía</b>Crea tu primera lista arriba: ponle un nombre y, si quieres, elige el viaje al que pertenece.</div>";
  } else {
    html += lists.map(listCard).join("");
  }
  html += "<section class=\"card\"><h3>Sobre estas listas</h3>" +
    "<p class=\"muted\">Tus listas de equipaje se guardan solo en este dispositivo, como el resto de tus datos, y no se envían a ningún servidor. Duplicar una lista crea una copia nueva con todo sin marcar, lista para otro viaje.</p></section>";
  rootEl.innerHTML = html;
}

/* ---------- Acciones ---------- */
function createList() {
  try {
    var titleEl = (typeof document !== "undefined") ? document.getElementById("packNewTitle") : null;
    var tripEl = (typeof document !== "undefined") ? document.getElementById("packNewTrip") : null;
    var title = titleEl ? titleEl.value.trim().slice(0, 120) : "";
    if (!title) {
      failToast("Escribe un nombre para la lista (por ejemplo, «Maleta de fin de semana»).");
      return;
    }
    var tripId = tripEl ? tripEl.value : "";
    if (tripId && !tripById(tripId)) {
      failToast("Ese viaje ya no existe. Elige otro o crea la lista sin viaje.");
      return;
    }
    state.lists = (state.lists || []).slice();
    state.lists.push({ id: newId(), title: title, tripId: tripId || null, items: [] });
    saveLists();
    if (api.toast) api.toast("Lista «" + title + "» creada.");
    render();
  } catch (err) {
    failToast("No se ha podido crear la lista: " + ((err && err.message) || "error desconocido") + ".");
  }
}

function addItem(listId) {
  try {
    var list = listById(listId);
    if (!list) { failToast("Esa lista ya no existe."); return; }
    var input = (typeof document !== "undefined") ? document.getElementById("packAdd-" + listId) : null;
    var name = input ? input.value.trim().slice(0, 120) : "";
    if (!name) {
      failToast("Escribe qué quieres meter en la maleta.");
      return;
    }
    list.items = Array.isArray(list.items) ? list.items : [];
    list.items.push({ name: name, checked: false });
    saveLists();
    if (api.toast) api.toast("«" + name + "» añadido a «" + list.title + "».");
    render();
  } catch (err) {
    failToast("No se ha podido añadir: " + ((err && err.message) || "error desconocido") + ".");
  }
}

function toggleItem(listId, index) {
  try {
    var list = listById(listId);
    if (!list || !Array.isArray(list.items) || !list.items[index]) {
      failToast("Esa cosa ya no está en la lista.");
      return;
    }
    list.items[index].checked = !list.items[index].checked;
    saveLists();
    var p = packingProgress(list);
    if (api.toast) {
      if (p.total && p.done === p.total) api.toast("¡Maleta lista! Todo lo de «" + list.title + "» está metido.");
      else api.toast(list.items[index].checked ? "«" + list.items[index].name + "» metido en la maleta." : "«" + list.items[index].name + "» sacado de la maleta.");
    }
    render();
  } catch (err) {
    failToast("No se ha podido marcar: " + ((err && err.message) || "error desconocido") + ".");
  }
}

function duplicateList(listId) {
  try {
    var list = listById(listId);
    if (!list) { failToast("Esa lista ya no existe."); return; }
    var copy = {
      id: newId(),
      title: list.title + " (copia)",
      tripId: null,
      items: (Array.isArray(list.items) ? list.items : []).map(function (it) {
        return { name: it.name, checked: false };
      })
    };
    state.lists = (state.lists || []).slice();
    state.lists.push(copy);
    saveLists();
    if (api.toast) api.toast("Lista duplicada como «" + copy.title + "» con todo sin marcar. Elige su viaje en el selector de la tarjeta de la copia.");
    render();
  } catch (err) {
    failToast("No se ha podido duplicar la lista: " + ((err && err.message) || "error desconocido") + ".");
  }
}

async function deleteList(listId) {
  try {
    var list = listById(listId);
    if (!list) { failToast("Esa lista ya no existe."); return; }
    var ok = api.confirm
      ? await api.confirm("¿Borrar la lista «" + list.title + "» con todo lo que tiene dentro? Esta acción no se puede deshacer.", "Borrar lista de equipaje")
      : true;
    if (!ok) return;
    state.lists = (state.lists || []).filter(function (l) { return l.id !== listId; });
    saveLists();
    if (api.toast) api.toast("Lista «" + list.title + "» borrada.");
    render();
  } catch (err) {
    failToast("No se ha podido borrar la lista: " + ((err && err.message) || "error desconocido") + ".");
  }
}

async function deleteItem(listId, index) {
  try {
    var list = listById(listId);
    if (!list || !Array.isArray(list.items) || !list.items[index]) {
      failToast("Esa cosa ya no está en la lista.");
      return;
    }
    var name = list.items[index].name;
    var ok = api.confirm
      ? await api.confirm("¿Quitar «" + name + "» de la lista «" + list.title + "»?", "Quitar de la lista")
      : true;
    if (!ok) return;
    list.items.splice(index, 1);
    saveLists();
    if (api.toast) api.toast("«" + name + "» quitado de «" + list.title + "».");
    render();
  } catch (err) {
    failToast("No se ha podido quitar: " + ((err && err.message) || "error desconocido") + ".");
  }
}

/* ---------- Eventos ---------- */
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-pack-create],[data-pack-add],[data-pack-duplicate],[data-pack-delete],[data-pack-del-item]") : null;
  if (!t) return;
  if (t.hasAttribute("data-pack-create")) { createList(); return; }
  if (t.hasAttribute("data-pack-add")) { addItem(t.getAttribute("data-pack-add")); return; }
  if (t.hasAttribute("data-pack-duplicate")) { duplicateList(t.getAttribute("data-pack-duplicate")); return; }
  if (t.hasAttribute("data-pack-delete")) { deleteList(t.getAttribute("data-pack-delete")); return; }
  if (t.hasAttribute("data-pack-del-item")) {
    var parts = t.getAttribute("data-pack-del-item").split(":");
    deleteItem(parts[0], Number(parts[1]));
  }
}
function onChange(e) {
  var t = e.target;
  if (!t || !t.getAttribute) return;
  var tripSpec = t.getAttribute("data-pack-trip");
  if (tripSpec) {
    try {
      var list = listById(tripSpec);
      if (!list) { failToast("Esa lista ya no existe."); return; }
      var tripId = t.value || null;
      if (tripId && !tripById(tripId)) { failToast("Ese viaje ya no existe."); render(); return; }
      list.tripId = tripId;
      saveLists();
      if (api.toast) api.toast(tripId ? "Lista «" + list.title + "» asociada al viaje elegido." : "Lista «" + list.title + "» ya sin viaje asociado.");
      render();
    } catch (err) {
      failToast("No se ha podido cambiar el viaje: " + ((err && err.message) || "error desconocido") + ".");
    }
    return;
  }
  var spec = t.getAttribute("data-pack-toggle");
  if (!spec) return;
  var parts = spec.split(":");
  toggleItem(parts[0], Number(parts[1]));
}
function onKeydown(e) {
  if (e.key !== "Enter") return;
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "packNewTitle") { e.preventDefault(); createList(); return; }
  if (t.id.indexOf("packAdd-") === 0) { e.preventDefault(); addItem(t.id.slice("packAdd-".length)); }
}

/* ---------- Montaje (lo llama app.js, como con Lotería y Tarot) ---------- */
function mount(root, opts) {
  api = opts || {};
  rootEl = root;
  rootEl.classList.add("packing-root");
  state.lists = Array.isArray(api.lists) ? api.lists.slice() : [];
  injectStyles();
  if (!rootEl._packBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("change", onChange);
    rootEl.addEventListener("keydown", onKeydown);
    rootEl._packBound = true;
  }
  render();
}

window.MiDiaPacking = Object.freeze({
  mount: mount,
  packingProgress: packingProgress,
  VERSION: VERSION,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { packingProgress: packingProgress, progressText: progressText, tripOptions: tripOptions }
});

})();
