/* Mi Todo — Módulo Hogar y mantenimiento.
   Inventario de la casa y revisiones de mantenimiento, en un solo lugar.
   - Inventario de casa (test.154): por habitación y subapartado (ropa,
     muebles, zapatillas, utensilios, electrodomésticos, electrónica…),
     con foto cifrada, cantidad, ubicación exacta, valor estimado
     opcional, buscador, selección y PDF de todo o de una parte
     (habitación, subapartado, búsqueda o selección) generado en el
     dispositivo. Los datos antiguos (nombre, habitación, compra,
     tengo/falta, notas) se conservan intactos.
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

var VERSION = 2;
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


/* ---------- Inventario de casa (test.154): lógica pura ---------- */
var INVENTORY_CATEGORIES = ["Ropa", "Muebles", "Zapatillas y calzado", "Utensilios",
  "Electrodomésticos", "Electrónica", "Libros y documentos", "Deporte",
  "Herramientas", "Juguetes", "Decoración", "Otros"];

function inventoryCategory(it) { return normText(it && it.category) || "Sin subapartado"; }
function inventoryRoom(it) { return normText(it && it.room) || "Sin habitación"; }
function inventoryQuantity(it) {
  var q = Math.floor(Number(it && it.quantity));
  return Number.isFinite(q) && q >= 1 ? Math.min(q, 9999) : 1;
}
function inventoryValue(it) {
  if (!it || it.value === "" || it.value == null) return null;
  var v = Number(String(it.value).replace(",", "."));
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
}
/* Valor estimado total de lo que se tiene (cantidad × valor unitario). */
function inventoryTotalValue(items) {
  var total = 0, counted = 0;
  (Array.isArray(items) ? items : []).forEach(function (it) {
    if (!it || !it.has) return;
    var v = inventoryValue(it);
    if (v == null) return;
    total += v * inventoryQuantity(it); counted++;
  });
  return { total: Math.round(total * 100) / 100, counted: counted };
}
function validateInventoryItem(input) {
  var x = input || {}, errors = [];
  var name = normText(x.name).slice(0, 120);
  if (!name) errors.push("Escribe el nombre de la cosa.");
  var purchaseDate = normText(x.purchaseDate);
  if (purchaseDate && !Number.isFinite(parseIso(purchaseDate)))
    errors.push("La fecha de compra no es válida. Revisa el día, el mes y el año.");
  var quantity = x.quantity === "" || x.quantity == null ? 1 : Math.floor(Number(x.quantity));
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 9999)
    errors.push("La cantidad debe ser un número entero entre 1 y 9999.");
  var value = null;
  if (x.value !== "" && x.value != null && normText(x.value) !== "") {
    value = inventoryValue({ value: x.value });
    if (value == null) errors.push("El valor estimado debe ser un importe en euros (ej. 49,99) o dejarse vacío.");
  }
  return { ok: !errors.length, errors: errors, item: {
    name: name, room: normText(x.room).slice(0, 60),
    category: normText(x.category).slice(0, 60),
    quantity: Number.isFinite(quantity) ? quantity : 1,
    location: normText(x.location).slice(0, 120),
    value: value, purchaseDate: purchaseDate,
    has: x.has !== false && x.has !== "missing",
    notes: normText(x.notes).slice(0, 500) } };
}
/* Agrupa por habitación y, dentro, por subapartado; orden alfabético es. */
function inventorySections(items) {
  var byRoom = {};
  (Array.isArray(items) ? items : []).forEach(function (it) {
    if (!it || typeof it !== "object") return;
    var room = inventoryRoom(it), cat = inventoryCategory(it);
    if (!byRoom[room]) byRoom[room] = {};
    if (!byRoom[room][cat]) byRoom[room][cat] = [];
    byRoom[room][cat].push(it);
  });
  return Object.keys(byRoom).sort(function (a, b) { return a.localeCompare(b, "es-ES"); })
    .map(function (room) {
      return { room: room, categories: Object.keys(byRoom[room])
        .sort(function (a, b) { return a.localeCompare(b, "es-ES"); })
        .map(function (cat) {
          var list = byRoom[room][cat].slice().sort(function (a, b) {
            return String(a.name || "").localeCompare(String(b.name || ""), "es-ES"); });
          return { category: cat, items: list,
            value: inventoryTotalValue(list).total };
        }) };
    });
}
function moneyText(v) {
  return Number(v).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function inventoryLine(it) {
  var parts = [String(it.name || "Sin nombre")];
  var q = inventoryQuantity(it);
  if (q > 1) parts[0] += " ×" + q;
  if (normText(it.location)) parts.push("📍 " + normText(it.location));
  var v = inventoryValue(it);
  if (v != null) parts.push(moneyText(v) + (q > 1 ? " c/u · " + moneyText(v * q) : ""));
  if (it.purchaseDate) parts.push("Comprada: " + it.purchaseDate);
  if (!it.has) parts.push("🛒 Falta");
  if (normText(it.notes)) parts.push(normText(it.notes));
  return parts.join(" · ");
}
/* Secciones para el PDF local (downloadTextPdf de app.js). */
function inventoryPdfSections(items) {
  var sections = inventorySections(items).flatMap(function (sec) {
    return sec.categories.map(function (cat) {
      return { heading: sec.room + " · " + cat.category +
          (cat.value > 0 ? " · " + moneyText(cat.value) : ""),
        lines: cat.items.map(inventoryLine) };
    });
  });
  var total = inventoryTotalValue(items);
  if (total.counted) sections.push({ heading: "Valor estimado total (lo que tienes)",
    lines: [moneyText(total.total) + " en " + total.counted +
      (total.counted === 1 ? " cosa valorada" : " cosas valoradas")] });
  return sections;
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
var state = {
  items: [],
  maintenance: [],
  roomFilter: "all",
  categoryFilter: "all",
  hasFilter: "all",
  query: "",
  selected: {},
  editId: null,
  attachments: [],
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

function normSearch(v) {
  return String(v == null ? "" : v).toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function filteredItems() {
  var q = normSearch(state.query).trim();
  return (state.items || []).filter(function (it) {
    if (state.roomFilter !== "all" && inventoryRoom(it) !== state.roomFilter) return false;
    if (state.categoryFilter !== "all" && inventoryCategory(it) !== state.categoryFilter) return false;
    if (state.hasFilter === "have" && !it.has) return false;
    if (state.hasFilter === "missing" && it.has) return false;
    if (q && normSearch([it.name, it.room, it.category, it.location, it.notes].join(" ")).indexOf(q) === -1) return false;
    return true;
  });
}
function categoriesOf(items) {
  var seen = {}, out = [];
  INVENTORY_CATEGORIES.forEach(function (c) { seen[c] = true; out.push(c); });
  (items || []).forEach(function (it) {
    var c = normText(it && it.category);
    if (c && !seen[c]) { seen[c] = true; out.push(c); }
  });
  return out;
}
function selectedItems() {
  return (state.items || []).filter(function (it) { return state.selected[it.id]; });
}
function attachmentsOf(itemId) {
  return (state.attachments || []).filter(function (a) { return a.documentId === itemId; });
}
function inventoryListHtml() {
  var items = filteredItems();
  if (!items.length) {
    return "<div class=\"empty\"><b>" + ((state.items || []).length ? "Nada coincide con la búsqueda o los filtros" : "Inventario vacío") + "</b>" +
      ((state.items || []).length ? "Cambia la búsqueda, la habitación o el subapartado para ver más cosas." : "Añade la primera cosa de casa con el formulario de arriba.") + "</div>";
  }
  return inventorySections(items).map(function (sec) {
    return "<h4 style=\"margin:16px 0 4px\">🏠 " + esc(sec.room) + "</h4>" +
      sec.categories.map(function (cat) {
        return "<h5 style=\"margin:10px 0 2px\" class=\"muted\">" + esc(cat.category) +
          (cat.value > 0 ? " · " + esc(moneyText(cat.value)) : "") + "</h5>" +
          "<div class=\"list\">" + cat.items.map(function (it) {
            var meta = [];
            var q = inventoryQuantity(it);
            if (q > 1) meta.push("×" + q);
            if (normText(it.location)) meta.push("📍 " + esc(it.location));
            var v = inventoryValue(it);
            if (v != null) meta.push(esc(moneyText(v)) + (q > 1 ? " c/u" : ""));
            if (it.purchaseDate) meta.push("Comprada: " + esc(fmtDate(it.purchaseDate)));
            if (normText(it.notes)) meta.push(esc(it.notes));
            var photos = attachmentsOf(it.id);
            return "<div class=\"item\">" +
              "<input class=\"check\" type=\"checkbox\" data-home-select-item=\"" + esc(it.id) + "\"" +
              (state.selected[it.id] ? " checked" : "") +
              " aria-label=\"Seleccionar " + esc(it.name) + " para el PDF\">" +
              "<input class=\"check\" type=\"checkbox\" data-home-toggle-item=\"" + esc(it.id) + "\"" +
              (it.has ? " checked" : "") + " aria-label=\"Marcar " + esc(it.name) + " como " + (it.has ? "que falta" : "que se tiene") + "\">" +
              "<div class=\"item-main\"><b>" + esc(it.name) + "</b>" +
              (meta.length ? "<small>" + meta.join(" · ") + "</small>" : "") +
              (photos.length ? "<small>" + photos.map(function (a) {
                return "📎 " + esc(a.name || "foto") +
                  " <button type=\"button\" class=\"item-action\" data-home-view-photo=\"" + esc(a.id) + "\">Ver foto</button>";
              }).join(" ") + "</small>" : "") +
              "</div>" +
              "<span class=\"pill\">" + (it.has ? "✅ Lo tengo" : "🛒 Falta") + "</span>" +
              "<button type=\"button\" class=\"item-action\" data-home-edit-item=\"" + esc(it.id) + "\">Editar</button>" +
              "<button type=\"button\" class=\"item-action\" data-home-delete-item=\"" + esc(it.id) + "\" aria-label=\"Eliminar " + esc(it.name) + "\">Eliminar</button></div>";
          }).join("") + "</div>";
      }).join("");
  }).join("");
}
function refreshInventoryList() {
  var box = document.getElementById("homeInventoryList");
  if (box) box.innerHTML = inventoryListHtml();
  var sel = document.getElementById("homePdfSelected");
  if (sel) sel.textContent = "📄 PDF de seleccionados (" + selectedItems().length + ")";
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
    "<div class=\"stat-card\"><div class=\"stat-icon\">💶</div><small>Valor estimado</small><strong>" + esc(moneyText(inventoryTotalValue(state.items).total)) + "</strong></div>" +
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

  /* --- Inventario de casa --- */
  var editing = state.editId ? (state.items || []).filter(function (it) { return it.id === state.editId; })[0] : null;
  var ev = editing || {};
  var cats = categoriesOf(state.items);
  html += "<section class=\"card\"><div class=\"section-head\"><div><h3>📦 Inventario de casa</h3>" +
    "<p>Por habitación y subapartado: ropa, muebles, zapatillas, utensilios, electrodomésticos, electrónica…</p></div></div>" +
    (editing ? "<p class=\"muted\" role=\"status\">✏️ Editando «" + esc(editing.name) + "». Cambia lo que quieras y pulsa «Guardar cambios».</p>" : "") +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"homeItemName\">Cosa *</label>" +
    "<input id=\"homeItemName\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" placeholder=\"Ejemplo: Zapatillas de correr\" value=\"" + esc(ev.name || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"homeItemRoom\">Habitación</label>" +
    "<input id=\"homeItemRoom\" type=\"text\" maxlength=\"60\" autocomplete=\"off\" list=\"homeRooms\" placeholder=\"Ejemplo: Dormitorio\" value=\"" + esc(ev.room || "") + "\">" +
    "<datalist id=\"homeRooms\">" + rooms.map(function (r) { return "<option value=\"" + esc(r) + "\">"; }).join("") + "</datalist>" +
    "<small class=\"muted\">Escribe una habitación o elige una de las que ya usas.</small></div>" +
    "<div class=\"field\"><label for=\"homeItemCategory\">Subapartado</label>" +
    "<input id=\"homeItemCategory\" type=\"text\" maxlength=\"60\" autocomplete=\"off\" list=\"homeCategories\" placeholder=\"Ejemplo: Zapatillas y calzado\" value=\"" + esc(ev.category || "") + "\">" +
    "<datalist id=\"homeCategories\">" + cats.map(function (c) { return "<option value=\"" + esc(c) + "\">"; }).join("") + "</datalist>" +
    "<small class=\"muted\">Elige uno de la lista o escribe el tuyo.</small></div>" +
    "<div class=\"field\"><label for=\"homeItemLocation\">Ubicación exacta</label>" +
    "<input id=\"homeItemLocation\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" placeholder=\"Ejemplo: Armario, balda de arriba\" value=\"" + esc(ev.location || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"homeItemQuantity\">Cantidad</label>" +
    "<input id=\"homeItemQuantity\" type=\"number\" inputmode=\"numeric\" min=\"1\" max=\"9999\" step=\"1\" value=\"" + esc(editing ? inventoryQuantity(ev) : 1) + "\"></div>" +
    "<div class=\"field\"><label for=\"homeItemValue\">Valor estimado (€, opcional)</label>" +
    "<input id=\"homeItemValue\" type=\"text\" inputmode=\"decimal\" maxlength=\"20\" autocomplete=\"off\" placeholder=\"Ejemplo: 89,99\" value=\"" + esc(editing && inventoryValue(ev) != null ? String(inventoryValue(ev)).replace(".", ",") : "") + "\">" +
    "<small class=\"muted\">Por unidad; sirve para el total del inventario y del PDF.</small></div>" +
    "<div class=\"field\"><label for=\"homeItemDate\">Fecha de compra</label>" +
    "<input id=\"homeItemDate\" type=\"date\" lang=\"es-ES\" value=\"" + esc(ev.purchaseDate || "") + "\">" +
    "<small class=\"muted\">Opcional: cuándo la compraste.</small></div>" +
    "<div class=\"field\"><label for=\"homeItemHas\">¿La tienes?</label>" +
    "<select id=\"homeItemHas\"><option value=\"have\"" + (!editing || ev.has ? " selected" : "") + ">✅ Sí, la tengo</option><option value=\"missing\"" + (editing && !ev.has ? " selected" : "") + ">🛒 No, me falta</option></select></div>" +
    "</div>" +
    "<div class=\"field\"><label for=\"homeItemNotes\">Notas (opcional)</label>" +
    "<input id=\"homeItemNotes\" type=\"text\" maxlength=\"500\" autocomplete=\"off\" placeholder=\"Ejemplo: Marca, talla, modelo…\" value=\"" + esc(ev.notes || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"homeItemPhoto\">Foto (se cifra en tu iPhone)</label>" +
    "<input id=\"homeItemPhoto\" type=\"file\" accept=\"image/*\" multiple>" +
    "<small class=\"muted\">La foto se guarda cifrada como los adjuntos existentes; no se sube a ningún servidor.</small></div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-home-add-item>" + (editing ? "Guardar cambios" : "Añadir al inventario") + "</button>" +
    (editing ? "<button type=\"button\" class=\"btn secondary\" data-home-cancel-edit>Cancelar edición</button>" : "") + "</div>";

  html += "<div class=\"form-grid\" style=\"margin-top:16px\">" +
    "<div class=\"field\"><label for=\"homeInventorySearch\">Buscar en el inventario</label>" +
    "<input id=\"homeInventorySearch\" class=\"search-input\" type=\"search\" autocomplete=\"off\" placeholder=\"Buscar cosa, ubicación, nota…\" value=\"" + esc(state.query) + "\" style=\"max-width:100%\"></div>" +
    "<div class=\"field\"><label for=\"homeRoomFilter\">Habitación</label>" +
    "<select class=\"filter-select\" id=\"homeRoomFilter\" aria-label=\"Filtrar por habitación\">" +
    "<option value=\"all\">Todas las habitaciones</option>" +
    rooms.map(function (r) {
      return "<option value=\"" + esc(r) + "\"" + (state.roomFilter === r ? " selected" : "") + ">" + esc(r) + "</option>";
    }).join("") + "</select></div>" +
    "<div class=\"field\"><label for=\"homeCategoryFilter\">Subapartado</label>" +
    "<select class=\"filter-select\" id=\"homeCategoryFilter\" aria-label=\"Filtrar por subapartado\">" +
    "<option value=\"all\">Todos los subapartados</option>" +
    cats.concat(["Sin subapartado"]).filter(function (c, i, a) { return a.indexOf(c) === i; }).map(function (c) {
      return "<option value=\"" + esc(c) + "\"" + (state.categoryFilter === c ? " selected" : "") + ">" + esc(c) + "</option>";
    }).join("") + "</select></div>" +
    "<div class=\"field\"><label for=\"homeHasFilter\">Estado</label>" +
    "<select class=\"filter-select\" id=\"homeHasFilter\" aria-label=\"Filtrar por si se tiene\">" +
    "<option value=\"all\"" + (state.hasFilter === "all" ? " selected" : "") + ">Lo tengo y lo que falta</option>" +
    "<option value=\"have\"" + (state.hasFilter === "have" ? " selected" : "") + ">Solo lo que tengo</option>" +
    "<option value=\"missing\"" + (state.hasFilter === "missing" ? " selected" : "") + ">Solo lo que falta</option>" +
    "</select></div></div>" +
    "<div class=\"toolbar\">" +
    "<button type=\"button\" class=\"btn secondary\" data-home-pdf=\"all\">📄 PDF de todo el inventario</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-home-pdf=\"visible\">📄 PDF de lo que se ve</button>" +
    "<button type=\"button\" class=\"btn secondary\" id=\"homePdfSelected\" data-home-pdf=\"selected\">📄 PDF de seleccionados (" + selectedItems().length + ")</button>" +
    "</div>" +
    "<p class=\"muted\">Marca la primera casilla de cada cosa para seleccionarla. «Lo que se ve» respeta la búsqueda, la habitación y el subapartado elegidos. El PDF se genera en tu dispositivo; en iPhone se descarga y puedes guardarlo en Archivos desde la hoja de compartir o desde Descargas, porque una app web no puede guardar directamente en Archivos.</p>" +
    "<div id=\"homeInventoryList\">" + inventoryListHtml() + "</div>";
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
  var previous = state.items;
  state.items = next;
  if (!api.onItems) return Promise.resolve(true);
  return Promise.resolve(api.onItems(next.slice())).then(function (ok) {
    if (ok === false) { state.items = previous; return false; }
    return true;
  }, function (err) { state.items = previous; throw err; });
}
function loadAttachments() {
  if (!api.listAttachments) return Promise.resolve();
  return Promise.resolve(api.listAttachments()).then(function (all) {
    var ids = {};
    (state.items || []).forEach(function (it) { ids[it.id] = true; });
    state.attachments = (Array.isArray(all) ? all : []).filter(function (a) { return ids[a.documentId]; });
  }).catch(function (err) {
    toast("No se pudieron consultar las fotos del inventario: " + ((err && err.message) || "error al leer adjuntos."));
  });
}
function saveMaintenance(next) {
  state.maintenance = next;
  if (api.onMaintenance) return Promise.resolve(api.onMaintenance(next.slice()));
  return Promise.resolve();
}

/* ---------- Acciones ---------- */
function addItem() {
  var val = function (id) { var el = document.getElementById(id); return el ? el.value : ""; };
  var result = validateInventoryItem({
    name: val("homeItemName"), room: val("homeItemRoom"),
    category: val("homeItemCategory"), location: val("homeItemLocation"),
    quantity: val("homeItemQuantity"), value: val("homeItemValue"),
    purchaseDate: val("homeItemDate"), has: val("homeItemHas"),
    notes: val("homeItemNotes") });
  if (!result.ok) {
    toast(result.errors.join(" "));
    var nameEl = document.getElementById("homeItemName");
    if (nameEl && !normText(nameEl.value)) nameEl.focus();
    return;
  }
  var photoEl = document.getElementById("homeItemPhoto");
  var files = photoEl ? Array.from(photoEl.files || []) : [];
  var editingId = state.editId;
  var itemId = editingId || newId("home");
  var next;
  if (editingId) {
    if (!(state.items || []).some(function (it) { return it.id === editingId; })) {
      toast("Esa cosa ya no está en el inventario."); state.editId = null; render(); return;
    }
    next = state.items.map(function (it) {
      return it.id === editingId ? Object.assign({}, it, result.item) : it;
    });
  } else {
    next = (state.items || []).slice();
    next.push(Object.assign({ id: itemId }, result.item));
  }
  saveItems(next).then(async function (ok) {
    if (!ok) { toast("No se pudo guardar «" + result.item.name + "» cifrado. No des por guardado el cambio."); render(); return; }
    var attached = 0, failed = 0;
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (!String(file.type || "").startsWith("image/") || file.size > 40 * 1024 * 1024 || !api.saveAttachment) { failed++; continue; }
      try { await api.saveAttachment(file, itemId); attached++; }
      catch (err) { failed++; }
    }
    state.editId = null;
    await loadAttachments();
    toast("«" + result.item.name + "» " + (editingId ? "actualizado" : "añadido") + " en el inventario." +
      (attached ? " " + attached + (attached === 1 ? " foto cifrada." : " fotos cifradas.") : "") +
      (failed ? " " + failed + (failed === 1 ? " foto no se pudo adjuntar." : " fotos no se pudieron adjuntar.") : ""));
    render();
  }).catch(function (err) {
    toast("No se pudo guardar «" + result.item.name + "»: " + ((err && err.message) || "error al guardar."));
    render();
  });
}

async function inventoryPdf(scope, btn) {
  var items, label;
  if (scope === "selected") { items = selectedItems(); label = "selección"; }
  else if (scope === "visible") { items = filteredItems(); label = "lo que se ve"; }
  else { items = state.items || []; label = "todo"; }
  if (!items.length) {
    toast(scope === "selected"
      ? "Selecciona primero alguna cosa marcando su primera casilla."
      : "No hay nada que incluir en el PDF con esos filtros.");
    return;
  }
  if (!api.downloadPdf) { toast("El generador de PDF no está disponible en esta versión."); return; }
  if (btn) btn.disabled = true;
  try {
    toast("Generando el PDF del inventario (" + label + ")…");
    var title = "Inventario de casa" + (scope === "all" ? "" :
      scope === "selected" ? " · Selección" :
      " · " + [state.roomFilter !== "all" ? state.roomFilter : "",
               state.categoryFilter !== "all" ? state.categoryFilter : "",
               state.query ? "«" + state.query + "»" : ""].filter(Boolean).join(" · ") || " · Filtro");
    await api.downloadPdf(title, inventoryPdfSections(items),
      "mi-todo-inventario" + (scope === "all" ? "" : "-" + scope) + ".pdf",
      "el PDF del inventario de casa");
  } catch (err) {
    toast("No se pudo generar el PDF del inventario: " + ((err && err.message) || "error desconocido."));
  } finally { if (btn) btn.disabled = false; }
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
    return Object.assign({}, it, { has: !it.has });
  });
  var changed = next.filter(function (it) { return it.id === id; })[0];
  if (!changed) { toast("Esa cosa ya no está en el inventario."); return; }
  saveItems(next).then(function (ok) {
    if (!ok) { toast("No se pudo guardar el cambio de «" + changed.name + "»."); render(); return; }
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
      var ok = api.confirm ? await api.confirm("«" + target.name + "» y su foto se moverán a la papelera: podrás recuperarlos durante 30 días. ¿Eliminar?", "Eliminar del inventario") : true;
      if (!ok) return;
      /* Auditoría test.160: papelera de 30 días como el resto. */
      if (api.moveToTrash) {
        var moved = await api.moveToTrash("homeItems", id);
        if (!moved) { toast("No se pudo eliminar «" + target.name + "». Sigue conservado."); render(); return; }
        state.items = (state.items || []).filter(function (it) { return it.id !== id; });
      } else {
        var next = (state.items || []).filter(function (it) { return it.id !== id; });
        var okSave = await saveItems(next);
        if (!okSave) { toast("No se pudo eliminar «" + target.name + "»."); render(); return; }
        if (api.deleteItemAttachments) {
          try { await api.deleteItemAttachments(id); } catch (err) { /* queda cifrada */ }
        }
      }
      delete state.selected[id];
      if (state.editId === id) state.editId = null;
      await loadAttachments();
      toast("«" + target.name + "» movido a la papelera (30 días para recuperarlo).");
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
      var ok = api.confirm ? await api.confirm("La revisión «" + target.title + "» se moverá a la papelera: podrás recuperarla durante 30 días. ¿Eliminar?", "Eliminar revisión") : true;
      if (!ok) return;
      if (api.moveToTrash) {
        var movedM = await api.moveToTrash("homeMaintenance", id);
        if (!movedM) { toast("No se pudo eliminar la revisión. Sigue conservada."); render(); return; }
        state.maintenance = (state.maintenance || []).filter(function (m) { return m.id !== id; });
      } else {
        var next = (state.maintenance || []).filter(function (m) { return m.id !== id; });
        await saveMaintenance(next);
      }
      toast("Revisión «" + target.title + "» movida a la papelera (30 días).");
      render();
    } catch (err) {
      toast("No se pudo eliminar la revisión «" + target.title + "»: " + ((err && err.message) || "error al eliminar."));
    }
  })();
}

/* ---------- Eventos ---------- */
function onClick(e) {
  try {
    var t = e.target && e.target.closest ? e.target.closest("[data-home-add-item],[data-home-add-maint],[data-home-toggle-done],[data-home-delete-item],[data-home-delete-maint],[data-home-edit-item],[data-home-cancel-edit],[data-home-pdf],[data-home-view-photo]") : null;
    if (!t) return;
    if (t.hasAttribute("data-home-add-item")) { addItem(); return; }
    if (t.hasAttribute("data-home-add-maint")) { addMaintenance(); return; }
    if (t.hasAttribute("data-home-toggle-done")) { state.showDone = !state.showDone; render(); return; }
    if (t.hasAttribute("data-home-delete-item")) { deleteItem(t.getAttribute("data-home-delete-item")); return; }
    if (t.hasAttribute("data-home-delete-maint")) { deleteMaintenance(t.getAttribute("data-home-delete-maint")); return; }
    if (t.hasAttribute("data-home-edit-item")) { state.editId = t.getAttribute("data-home-edit-item"); render();
      var nameEl = document.getElementById("homeItemName"); if (nameEl) nameEl.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (t.hasAttribute("data-home-cancel-edit")) { state.editId = null; render(); toast("Edición cancelada."); return; }
    if (t.hasAttribute("data-home-pdf")) { inventoryPdf(t.getAttribute("data-home-pdf"), t); return; }
    if (t.hasAttribute("data-home-view-photo")) {
      if (api.openAttachment) api.openAttachment(t.getAttribute("data-home-view-photo"));
      else toast("La vista previa de fotos no está disponible en esta versión.");
      return; }
  } catch (err) {
    toast("No se pudo completar esa acción: " + ((err && err.message) || "error inesperado."));
  }
}

function onChange(e) {
  try {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var selectId = t.getAttribute("data-home-select-item");
    if (selectId) { if (t.checked) state.selected[selectId] = true; else delete state.selected[selectId];
      var sel = document.getElementById("homePdfSelected");
      if (sel) sel.textContent = "📄 PDF de seleccionados (" + selectedItems().length + ")"; return; }
    var itemId = t.getAttribute("data-home-toggle-item");
    if (itemId) { toggleItem(itemId); return; }
    var maintId = t.getAttribute("data-home-toggle-maint");
    if (maintId) { toggleMaintenance(maintId); return; }
    if (t.id === "homeRoomFilter") { state.roomFilter = t.value; refreshInventoryList(); return; }
    if (t.id === "homeCategoryFilter") { state.categoryFilter = t.value; refreshInventoryList(); return; }
    if (t.id === "homeHasFilter") { state.hasFilter = t.value; refreshInventoryList(); return; }
  } catch (err) {
    toast("No se pudo aplicar ese cambio: " + ((err && err.message) || "error inesperado."));
  }
}

function onInput(e) {
  try {
    if (e.target && e.target.id === "homeInventorySearch") {
      state.query = e.target.value; refreshInventoryList();
    }
  } catch (err) {
    toast("No se pudo aplicar la búsqueda: " + ((err && err.message) || "error inesperado."));
  }
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  state.items = Array.isArray(api.items) ? api.items.slice() : [];
  state.maintenance = Array.isArray(api.maintenance) ? api.maintenance.slice() : [];
  state.roomFilter = "all";
  state.categoryFilter = "all";
  state.hasFilter = "all";
  state.query = "";
  state.selected = {};
  state.editId = null;
  state.attachments = [];
  state.showDone = false;
  if (!rootEl._homeBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("change", onChange);
    rootEl.addEventListener("input", onInput);
    rootEl._homeBound = true;
  }
  render();
  loadAttachments().then(function () { refreshInventoryList(); });
}

if (typeof window !== "undefined") {
  window.MiDiaHome = Object.freeze({
    VERSION: VERSION,
    mount: mount,
    homeStats: homeStats,
    overdueMaintenance: overdueMaintenance,
    INVENTORY_CATEGORIES: INVENTORY_CATEGORIES.slice(),
    validateInventoryItem: validateInventoryItem,
    inventorySections: inventorySections,
    inventoryPdfSections: inventoryPdfSections,
    inventoryTotalValue: inventoryTotalValue
  });
}

})();
