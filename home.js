/* Mi Todo — Módulo Hogar y mantenimiento.
   Inventario de la casa y revisiones de mantenimiento, en un solo lugar.
   - Inventario: qué se tiene y qué falta, por habitación, con la fecha de
     compra de cada cosa. Sirve como lista de lo que hay en casa y como
     recordatorio de lo que falta por comprar.
   - Mantenimiento y revisiones: revisiones con fecha de vencimiento
     (caldera, extintores, filtros, electrodomésticos…), con aviso visible
     cuando están vencidas o vencen en los próximos 30 días, y la opción
     de marcarlas como hechas.
   Privacidad (LOPD): todo se hace en este dispositivo; los datos se
   guardan cifrados en IndexedDB como el resto de módulos y se borran
   con el diálogo de confirmación propio de la app. No se envía nada a
   ningún servidor ni se hace ninguna petición de red. Funciona sin
   conexión. */
(function () {
"use strict";

var VERSION = 1;
var SOON_DAYS = 30; /* Una revisión "próxima" es la que vence en 30 días o menos. */

/* ---------- Utilidades de fecha (ISO local, sin librerías) ---------- */
function pad2(n) { return String(n).padStart(2, "0"); }

function todayIso() {
  var d = new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

/* Convierte "YYYY-MM-DD" en milisegundos (medianoche local) o NaN si no es válida. */
function parseIso(iso) {
  if (typeof iso !== "string") return NaN;
  var m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return NaN;
  return d.getTime();
}

/* Días completos desde `fromIso` hasta `toIso` (negativo si `toIso` ya pasó). */
function daysBetween(fromIso, toIso) {
  var from = parseIso(fromIso);
  var to = parseIso(toIso);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.round((to - from) / 86400000);
}

function normText(v) { return String(v == null ? "" : v).trim(); }

function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ---------- Funciones puras ---------- */
/* Estadísticas del inventario: cuántos se tienen y cuántos faltan, por
   habitación. Las habitaciones sin nombre van a "Sin habitación". */
function homeStats(items) {
  var list = Array.isArray(items) ? items : [];
  var out = { total: 0, have: 0, missing: 0, byRoom: {} };
  list.forEach(function (it) {
    if (!it || typeof it !== "object") return;
    var room = normText(it.room) || "Sin habitación";
    var bucket = out.byRoom[room];
    if (!bucket) bucket = out.byRoom[room] = { total: 0, have: 0, missing: 0 };
    out.total++;
    bucket.total++;
    if (it.has) { out.have++; bucket.have++; }
    else { out.missing++; bucket.missing++; }
  });
  return out;
}

/* Revisiones vencidas o próximas: las no hechas cuya fecha de vencimiento
   ya pasó (overdue) o vence en los próximos 30 días (upcoming).
   Cada entrada lleva `daysLeft`: negativo si está vencida, 0 si vence hoy.
   Las revisiones sin fecha válida o ya hechas no aparecen. `todayIso` es
   opcional: si no se pasa, se usa la fecha local de hoy. */
function overdueMaintenance(list, today) {
  var items = Array.isArray(list) ? list : [];
  var todayStr = normText(today) || todayIso();
  var out = { overdue: [], upcoming: [] };
  items.forEach(function (it) {
    if (!it || typeof it !== "object" || it.done) return;
    var daysLeft = daysBetween(todayStr, it.dueDate);
    if (daysLeft == null) return;
    var entry = { id: it.id, title: it.title, dueDate: it.dueDate, notes: it.notes || "", daysLeft: daysLeft };
    if (daysLeft < 0) out.overdue.push(entry);
    else if (daysLeft <= SOON_DAYS) out.upcoming.push(entry);
  });
  out.overdue.sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  out.upcoming.sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  return out;
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
var state = {
  items: [],
  maintenance: [],
  roomFilter: "all",
  hasFilter: "all",
  showDone: false
};

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
  });
}
function fmtDate(iso) {
  if (api.dateText && iso) return api.dateText(iso);
  return String(iso || "");
}
function toast(msg) { if (api.toast) api.toast(msg); }

function roomsOf(items) {
  var seen = {}, rooms = [];
  (items || []).forEach(function (it) {
    var room = normText(it && it.room);
    if (room && !seen[room]) { seen[room] = true; rooms.push(room); }
  });
  rooms.sort(function (a, b) { return a.localeCompare(b, "es-ES"); });
  return rooms;
}

function filteredItems() {
  return (state.items || []).filter(function (it) {
    if (state.roomFilter !== "all" && normText(it.room) !== state.roomFilter) return false;
    if (state.hasFilter === "have" && !it.has) return false;
    if (state.hasFilter === "missing" && it.has) return false;
    return true;
  });
}

function dueLabel(m) {
  var daysLeft = daysBetween(todayIso(), m.dueDate);
  if (daysLeft == null) return { text: "Sin fecha" };
  if (daysLeft < 0) return { text: "⚠ Vencida hace " + (-daysLeft) + (daysLeft === -1 ? " día" : " días") };
  if (daysLeft === 0) return { text: "⚠ Vence hoy" };
  if (daysLeft <= SOON_DAYS) return { text: "Vence en " + daysLeft + (daysLeft === 1 ? " día" : " días") };
  return { text: "Vence en " + daysLeft + " días" };
}

function render() {
  if (!rootEl) return;
  var stats = homeStats(state.items);
  var due = overdueMaintenance(state.maintenance);
  var pending = (state.maintenance || []).filter(function (m) { return !m.done; }).length;
  var rooms = roomsOf(state.items);

  var html = "";
  html += "<div class=\"section-head\"><div><h2>🏠 Hogar y mantenimiento</h2>" +
    "<p>Qué tienes en casa, qué te falta y qué revisiones tienes pendientes</p></div></div>";

  html += "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><div class=\"stat-icon\">📦</div><small>En el inventario</small><strong>" + stats.total + "</strong></div>" +
    "<div class=\"stat-card\"><div class=\"stat-icon\">✅</div><small>Lo tienes</small><strong>" + stats.have + "</strong></div>" +
    "<div class=\"stat-card\"><div class=\"stat-icon\">🛒</div><small>Te falta</small><strong>" + stats.missing + "</strong></div>" +
    "<div class=\"stat-card\"><div class=\"stat-icon\">🔧</div><small>Revisiones pendientes</small><strong>" + pending + "</strong></div>" +
    "</div>";

  if (due.overdue.length) {
    html += "<section class=\"card due-alert-card\"><div class=\"section-head\"><div><h3>⚠ Revisiones vencidas</h3>" +
      "<p>Tienes " + due.overdue.length + (due.overdue.length === 1 ? " revisión vencida" : " revisiones vencidas") + "</p></div></div>" +
      due.overdue.map(function (m) {
        return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(m.title) + "</b>" +
          "<small>Venció el " + esc(fmtDate(m.dueDate)) + " · hace " + (-m.daysLeft) + (-m.daysLeft === 1 ? " día" : " días") + "</small></div>" +
          "<span class=\"pill\">Vencida</span></div>";
      }).join("") + "</section>";
  }

  /* --- Inventario --- */
  var items = filteredItems();
  html += "<section class=\"card\"><div class=\"section-head\"><div><h3>Inventario de casa</h3>" +
    "<p>Marca lo que tienes y lo que te falta, por habitación</p></div></div>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"homeItemName\">Cosa</label>" +
    "<input id=\"homeItemName\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" placeholder=\"Ejemplo: Taladro\">" +
    "<small class=\"muted\">Nombre de la cosa que quieres anotar.</small></div>" +
    "<div class=\"field\"><label for=\"homeItemRoom\">Habitación</label>" +
    "<input id=\"homeItemRoom\" type=\"text\" maxlength=\"60\" autocomplete=\"off\" list=\"homeRooms\" placeholder=\"Ejemplo: Cocina\">" +
    "<datalist id=\"homeRooms\">" + rooms.map(function (r) { return "<option value=\"" + esc(r) + "\">"; }).join("") + "</datalist>" +
    "<small class=\"muted\">Escribe una habitación o elige una de las que ya usas.</small></div>" +
    "<div class=\"field\"><label for=\"homeItemDate\">Fecha de compra</label>" +
    "<input id=\"homeItemDate\" type=\"date\">" +
    "<small class=\"muted\">Opcional: cuándo la compraste.</small></div>" +
    "<div class=\"field\"><label for=\"homeItemHas\">¿La tienes?</label>" +
    "<select id=\"homeItemHas\"><option value=\"have\">✅ Sí, la tengo</option><option value=\"missing\">🛒 No, me falta</option></select>" +
    "<small class=\"muted\">Si no la tienes, queda en la lista de cosas que faltan.</small></div>" +
    "</div>" +
    "<div class=\"field\"><label for=\"homeItemNotes\">Notas (opcional)</label>" +
    "<input id=\"homeItemNotes\" type=\"text\" maxlength=\"200\" autocomplete=\"off\" placeholder=\"Ejemplo: Marca y modelo, dónde está guardada…\"></div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-home-add-item>Añadir al inventario</button></div>";

  html += "<div class=\"toolbar\" style=\"margin-top:16px\">" +
    "<select class=\"filter-select\" id=\"homeRoomFilter\" aria-label=\"Filtrar por habitación\">" +
    "<option value=\"all\">Todas las habitaciones</option>" +
    rooms.map(function (r) {
      return "<option value=\"" + esc(r) + "\"" + (state.roomFilter === r ? " selected" : "") + ">" + esc(r) + "</option>";
    }).join("") + "</select>" +
    "<select class=\"filter-select\" id=\"homeHasFilter\" aria-label=\"Filtrar por si se tiene\">" +
    "<option value=\"all\"" + (state.hasFilter === "all" ? " selected" : "") + ">Lo tengo y lo que falta</option>" +
    "<option value=\"have\"" + (state.hasFilter === "have" ? " selected" : "") + ">Solo lo que tengo</option>" +
    "<option value=\"missing\"" + (state.hasFilter === "missing" ? " selected" : "") + ">Solo lo que falta</option>" +
    "</select></div>";

  if (!items.length) {
    html += "<div class=\"empty\"><b>" + ((state.items || []).length ? "Nada coincide con los filtros" : "Inventario vacío") + "</b>" +
      ((state.items || []).length ? "Cambia los filtros para ver más cosas." : "Añade la primera cosa de casa con el formulario de arriba.") + "</div>";
  } else {
    html += "<div class=\"list\">" + items.map(function (it) {
      var meta = [];
      if (normText(it.room)) meta.push(esc(it.room));
      if (it.purchaseDate) meta.push("Comprada: " + esc(fmtDate(it.purchaseDate)));
      if (normText(it.notes)) meta.push(esc(it.notes));
      return "<div class=\"item\"><input class=\"check\" type=\"checkbox\" data-home-toggle-item=\"" + esc(it.id) + "\"" +
        (it.has ? " checked" : "") + " aria-label=\"Marcar " + esc(it.name) + " como " + (it.has ? "que falta" : "que se tiene") + "\">" +
        "<div class=\"item-main\"><b>" + esc(it.name) + "</b>" +
        (meta.length ? "<small>" + meta.join(" · ") + "</small>" : "") + "</div>" +
        "<span class=\"pill\">" + (it.has ? "✅ Lo tengo" : "🛒 Falta") + "</span>" +
        "<button type=\"button\" class=\"item-action\" data-home-delete-item=\"" + esc(it.id) + "\" aria-label=\"Eliminar " + esc(it.name) + "\">Eliminar</button></div>";
    }).join("") + "</div>";
  }
  html += "</section>";

  /* --- Mantenimiento --- */
  var maint = (state.maintenance || []).slice();
  maint.sort(function (a, b) {
    if (!!a.done !== !!b.done) return a.done ? 1 : -1;
    var da = parseIso(a.dueDate), db = parseIso(b.dueDate);
    if (Number.isFinite(da) && Number.isFinite(db)) return da - db;
    if (Number.isFinite(da)) return -1;
    if (Number.isFinite(db)) return 1;
    return 0;
  });
  var shown = state.showDone ? maint : maint.filter(function (m) { return !m.done; });
  var doneCount = (state.maintenance || []).filter(function (m) { return m.done; }).length;

  html += "<section class=\"card\"><div class=\"section-head\"><div><h3>Mantenimiento y revisiones</h3>" +
    "<p>Revisiones con su fecha de vencimiento: caldera, extintores, filtros…</p></div></div>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"homeMaintTitle\">Revisión</label>" +
    "<input id=\"homeMaintTitle\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" placeholder=\"Ejemplo: Revisión de la caldera\">" +
    "<small class=\"muted\">Qué hay que revisar.</small></div>" +
    "<div class=\"field\"><label for=\"homeMaintDate\">Fecha de vencimiento</label>" +
    "<input id=\"homeMaintDate\" type=\"date\">" +
    "<small class=\"muted\">Cuándo toca hacerla o renovarla.</small></div>" +
    "</div>" +
    "<div class=\"field\"><label for=\"homeMaintNotes\">Notas (opcional)</label>" +
    "<input id=\"homeMaintNotes\" type=\"text\" maxlength=\"200\" autocomplete=\"off\" placeholder=\"Ejemplo: Empresa, teléfono, precio…\"></div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-home-add-maint>Añadir revisión</button>" +
    (doneCount ? "<button type=\"button\" class=\"btn secondary\" data-home-toggle-done>" + (state.showDone ? "Ocultar las hechas" : "Ver las hechas (" + doneCount + ")") + "</button>" : "") +
    "</div>";

  if (!shown.length) {
    html += "<div class=\"empty\"><b>" + ((state.maintenance || []).length ? "No hay revisiones pendientes" : "Sin revisiones") + "</b>" +
      ((state.maintenance || []).length ? "Todas las revisiones están hechas. Puedes verlas con el botón de arriba." : "Añade la primera revisión con el formulario de arriba.") + "</div>";
  } else {
    html += "<div class=\"list\">" + shown.map(function (m) {
      var label = dueLabel(m);
      var meta = [];
      if (m.dueDate) meta.push("Vence: " + esc(fmtDate(m.dueDate)));
      if (normText(m.notes)) meta.push(esc(m.notes));
      return "<div class=\"item\"><input class=\"check\" type=\"checkbox\" data-home-toggle-maint=\"" + esc(m.id) + "\"" +
        (m.done ? " checked" : "") + " aria-label=\"Marcar " + esc(m.title) + " como hecha\">" +
        "<div class=\"item-main\"><b>" + esc(m.title) + "</b>" +
        (meta.length ? "<small>" + meta.join(" · ") + "</small>" : "") + "</div>" +
        (m.done ? "<span class=\"pill\">✅ Hecha</span>" : "<span class=\"pill\">" + esc(label.text) + "</span>") +
        "<button type=\"button\" class=\"item-action\" data-home-delete-maint=\"" + esc(m.id) + "\" aria-label=\"Eliminar " + esc(m.title) + "\">Eliminar</button></div>";
    }).join("") + "</div>";
  }
  html += "</section>";

  html += "<section class=\"card\"><h3>Privacidad</h3>" +
    "<p class=\"muted\">Todo lo de este módulo se guarda solo en este dispositivo, cifrado como el resto de tus datos. Nada se envía a ningún servidor y funciona sin conexión.</p></section>";

  rootEl.innerHTML = html;
}

/* ---------- Guardado ---------- */
function saveItems(next) {
  state.items = next;
  if (api.onItems) return Promise.resolve(api.onItems(next.slice()));
  return Promise.resolve();
}
function saveMaintenance(next) {
  state.maintenance = next;
  if (api.onMaintenance) return Promise.resolve(api.onMaintenance(next.slice()));
  return Promise.resolve();
}

/* ---------- Acciones ---------- */
function addItem() {
  var nameEl = document.getElementById("homeItemName");
  var roomEl = document.getElementById("homeItemRoom");
  var dateEl = document.getElementById("homeItemDate");
  var hasEl = document.getElementById("homeItemHas");
  var notesEl = document.getElementById("homeItemNotes");
  var name = nameEl ? normText(nameEl.value) : "";
  if (!name) { toast("Escribe el nombre de la cosa antes de añadirla."); if (nameEl) nameEl.focus(); return; }
  var purchaseDate = dateEl ? dateEl.value : "";
  if (purchaseDate && !Number.isFinite(parseIso(purchaseDate))) { toast("La fecha de compra no es válida. Revisa el día, el mes y el año."); return; }
  var item = {
    id: newId("home"),
    name: name,
    room: roomEl ? normText(roomEl.value) : "",
    purchaseDate: purchaseDate || "",
    has: !hasEl || hasEl.value !== "missing",
    notes: notesEl ? normText(notesEl.value) : ""
  };
  var next = (state.items || []).slice();
  next.push(item);
  saveItems(next).then(function () {
    toast("«" + item.name + "» añadido al inventario.");
    render();
  }).catch(function (err) {
    toast("No se pudo guardar «" + item.name + "»: " + ((err && err.message) || "error al guardar."));
  });
}

function addMaintenance() {
  var titleEl = document.getElementById("homeMaintTitle");
  var dateEl = document.getElementById("homeMaintDate");
  var notesEl = document.getElementById("homeMaintNotes");
  var title = titleEl ? normText(titleEl.value) : "";
  if (!title) { toast("Escribe el nombre de la revisión antes de añadirla."); if (titleEl) titleEl.focus(); return; }
  var dueDate = dateEl ? dateEl.value : "";
  if (!dueDate) { toast("Elige la fecha de vencimiento de la revisión."); if (dateEl) dateEl.focus(); return; }
  if (!Number.isFinite(parseIso(dueDate))) { toast("La fecha de vencimiento no es válida. Revisa el día, el mes y el año."); return; }
  var entry = {
    id: newId("home"),
    title: title,
    dueDate: dueDate,
    done: false,
    notes: notesEl ? normText(notesEl.value) : ""
  };
  var next = (state.maintenance || []).slice();
  next.push(entry);
  saveMaintenance(next).then(function () {
    toast("Revisión «" + entry.title + "» añadida.");
    render();
  }).catch(function (err) {
    toast("No se pudo guardar la revisión «" + entry.title + "»: " + ((err && err.message) || "error al guardar."));
  });
}

function toggleItem(id) {
  var next = (state.items || []).map(function (it) {
    if (it.id !== id) return it;
    var copy = { id: it.id, name: it.name, room: it.room, purchaseDate: it.purchaseDate, has: !it.has, notes: it.notes };
    return copy;
  });
  var changed = next.filter(function (it) { return it.id === id; })[0];
  if (!changed) { toast("Esa cosa ya no está en el inventario."); return; }
  saveItems(next).then(function () {
    toast(changed.has ? "«" + changed.name + "» marcado como que lo tienes." : "«" + changed.name + "» marcado como que falta.");
    render();
  }).catch(function (err) {
    toast("No se pudo guardar el cambio de «" + changed.name + "»: " + ((err && err.message) || "error al guardar."));
    render();
  });
}

function toggleMaintenance(id) {
  var next = (state.maintenance || []).map(function (m) {
    if (m.id !== id) return m;
    return { id: m.id, title: m.title, dueDate: m.dueDate, done: !m.done, notes: m.notes };
  });
  var changed = next.filter(function (m) { return m.id === id; })[0];
  if (!changed) { toast("Esa revisión ya no está en la lista."); return; }
  saveMaintenance(next).then(function () {
    toast(changed.done ? "Revisión «" + changed.title + "» marcada como hecha." : "Revisión «" + changed.title + "» marcada como pendiente.");
    render();
  }).catch(function (err) {
    toast("No se pudo guardar el cambio de «" + changed.title + "»: " + ((err && err.message) || "error al guardar."));
    render();
  });
}

function deleteItem(id) {
  var target = (state.items || []).filter(function (it) { return it.id === id; })[0];
  if (!target) { toast("Esa cosa ya no está en el inventario."); return; }
  (async function () {
    try {
      var ok = api.confirm ? await api.confirm("¿Eliminar «" + target.name + "» del inventario?", "Eliminar del inventario") : true;
      if (!ok) return;
      var next = (state.items || []).filter(function (it) { return it.id !== id; });
      await saveItems(next);
      toast("«" + target.name + "» eliminado del inventario.");
      render();
    } catch (err) {
      toast("No se pudo eliminar «" + target.name + "»: " + ((err && err.message) || "error al eliminar."));
    }
  })();
}

function deleteMaintenance(id) {
  var target = (state.maintenance || []).filter(function (m) { return m.id === id; })[0];
  if (!target) { toast("Esa revisión ya no está en la lista."); return; }
  (async function () {
    try {
      var ok = api.confirm ? await api.confirm("¿Eliminar la revisión «" + target.title + "»?", "Eliminar revisión") : true;
      if (!ok) return;
      var next = (state.maintenance || []).filter(function (m) { return m.id !== id; });
      await saveMaintenance(next);
      toast("Revisión «" + target.title + "» eliminada.");
      render();
    } catch (err) {
      toast("No se pudo eliminar la revisión «" + target.title + "»: " + ((err && err.message) || "error al eliminar."));
    }
  })();
}

/* ---------- Eventos ---------- */
function onClick(e) {
  try {
    var t = e.target && e.target.closest ? e.target.closest("[data-home-add-item],[data-home-add-maint],[data-home-toggle-done],[data-home-delete-item],[data-home-delete-maint]") : null;
    if (!t) return;
    if (t.hasAttribute("data-home-add-item")) { addItem(); return; }
    if (t.hasAttribute("data-home-add-maint")) { addMaintenance(); return; }
    if (t.hasAttribute("data-home-toggle-done")) { state.showDone = !state.showDone; render(); return; }
    if (t.hasAttribute("data-home-delete-item")) { deleteItem(t.getAttribute("data-home-delete-item")); return; }
    if (t.hasAttribute("data-home-delete-maint")) { deleteMaintenance(t.getAttribute("data-home-delete-maint")); return; }
  } catch (err) {
    toast("No se pudo completar esa acción: " + ((err && err.message) || "error inesperado."));
  }
}

function onChange(e) {
  try {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var itemId = t.getAttribute("data-home-toggle-item");
    if (itemId) { toggleItem(itemId); return; }
    var maintId = t.getAttribute("data-home-toggle-maint");
    if (maintId) { toggleMaintenance(maintId); return; }
    if (t.id === "homeRoomFilter") { state.roomFilter = t.value; render(); return; }
    if (t.id === "homeHasFilter") { state.hasFilter = t.value; render(); return; }
  } catch (err) {
    toast("No se pudo aplicar ese cambio: " + ((err && err.message) || "error inesperado."));
  }
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  state.items = Array.isArray(api.items) ? api.items.slice() : [];
  state.maintenance = Array.isArray(api.maintenance) ? api.maintenance.slice() : [];
  state.roomFilter = "all";
  state.hasFilter = "all";
  state.showDone = false;
  if (!rootEl._homeBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("change", onChange);
    rootEl._homeBound = true;
  }
  render();
}

if (typeof window !== "undefined") {
  window.MiDiaHome = Object.freeze({
    VERSION: VERSION,
    mount: mount,
    homeStats: homeStats,
    overdueMaintenance: overdueMaintenance
  });
}

})();
