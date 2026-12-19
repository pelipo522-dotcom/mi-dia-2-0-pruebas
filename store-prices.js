/* Mi Todo — Módulo Precios por tienda.
   Registra cuánto cuesta un producto en cada tienda, destaca la
   tienda más barata por producto y guarda el historial de precios
   por producto y por tienda, para decidir dónde comprar.
   Privacidad (LOPD): todo se hace en este dispositivo; los precios
   se guardan cifrados en IndexedDB, como el resto de módulos, y se
   borran con el diálogo de confirmación propio de la app. No se
   envía ningún dato a ningún servidor. Funciona sin conexión. */
(function(){
"use strict";

var VERSION = 1;

var MAX_ITEMS = 1000;
var MAX_TEXT = 80;
var MAX_UNIT = 20;
var MAX_NOTE = 160;

/* Desplegables amplios (test.107, petición de Josemi): alimentos y
   productos habituales de la compra semanal en España y supermercados
   y tiendas donde se compra. Son solo sugerencias: el formulario añade
   los valores ya usados por Josemi y siempre «✏️ Otro… (escribir)»
   para escribir libre (mismo patrón combinado de test.104). */
var PRODUCT_PRESETS = Object.freeze([
  /* Lácteos y huevos */
  "Leche entera", "Leche semidesnatada", "Leche desnatada", "Leche sin lactosa",
  "Bebida de avena", "Bebida de soja", "Yogur natural", "Yogur griego", "Kéfir",
  "Queso curado", "Queso semicurado", "Queso fresco", "Queso en lonchas",
  "Queso rallado", "Mantequilla", "Nata para cocinar",
  "Huevos (docena)", "Huevos camperos (docena)",
  /* Pan y desayuno */
  "Pan de barra", "Pan integral", "Pan de molde", "Croissants", "Galletas María",
  "Cereales de desayuno", "Avena", "Mermelada", "Miel", "Café molido",
  "Café en cápsulas", "Café soluble", "Té", "Cacao soluble", "Zumo de naranja",
  /* Carne y pescado */
  "Pollo entero", "Pechuga de pollo", "Muslos de pollo", "Ternera para guisar",
  "Filetes de ternera", "Carne picada", "Cerdo (lomo)", "Chuletas de cerdo",
  "Jamón cocido", "Jamón serrano", "Chorizo", "Salchichas",
  "Merluza", "Salmón", "Atún en lata", "Sardinas en lata", "Gambas", "Mejillones",
  /* Fruta y verdura */
  "Manzanas", "Plátanos", "Naranjas", "Limones", "Peras", "Fresas", "Uvas",
  "Melón", "Sandía", "Tomates", "Patatas", "Cebollas", "Ajos", "Zanahorias",
  "Pimientos", "Calabacín", "Lechuga", "Espinacas", "Brócoli", "Champiñones", "Aguacate",
  /* Despensa */
  "Aceite de oliva virgen extra", "Aceite de oliva", "Aceite de girasol",
  "Arroz", "Pasta (macarrones)", "Pasta (espaguetis)", "Lentejas", "Garbanzos",
  "Alubias", "Harina", "Azúcar", "Sal", "Vinagre", "Tomate frito",
  "Caldo de pollo", "Mayonesa", "Kétchup", "Chocolate", "Frutos secos", "Aceitunas",
  /* Congelados y bebidas */
  "Pizza congelada", "Verdura congelada", "Helado", "Agua mineral",
  "Refresco de cola", "Cerveza", "Vino tinto", "Vino blanco",
  /* Hogar, higiene y mascotas */
  "Papel higiénico", "Papel de cocina", "Detergente para la ropa", "Suavizante",
  "Lavavajillas", "Lejía", "Limpiador multiusos", "Bolsas de basura",
  "Champú", "Gel de ducha", "Pasta de dientes", "Desodorante",
  "Compresas", "Pañales", "Comida para perro", "Comida para gato"
]);

var STORE_PRESETS = Object.freeze([
  "Mercadona", "Carrefour", "Carrefour Express", "Carrefour Market",
  "Lidl", "Aldi", "Dia", "Eroski", "Alcampo", "Hipercor", "El Corte Inglés",
  "Supercor", "Consum", "Supermercados MAS", "Covirán", "Spar",
  "BM Supermercados", "Ahorramas", "Bonpreu", "Caprabo", "Froiz", "Gadis",
  "E.Leclerc", "Costco", "Makro", "Family Cash", "Cash Fresh", "Supeco",
  "Primaprix", "Amazon Fresh", "Amazon", "Glovo",
  "Mercado municipal", "Tienda de barrio", "Panadería", "Carnicería",
  "Pescadería", "Frutería", "Herbolario", "Farmacia", "Parafarmacia",
  "Droguería", "Bazar"
]);

/* Sugerencias rápidas de observación (tocables en el formulario y
   también en su desplegable): ofertas y condiciones habituales. */
var NOTE_SUGGESTIONS = Object.freeze([
  "Oferta sábado por la mañana", "Oferta sábado por la tarde",
  "Oferta domingo por la mañana", "Oferta fin de semana",
  "Oferta entre semana", "2x1", "Segunda unidad al 50 %",
  "Segunda unidad gratis", "3x2", "Marca blanca", "Precio con tarjeta",
  "Precio con cupón", "Hasta fin de existencias", "Últimas unidades",
  "Solo hoy", "Solo esta semana", "Envase familiar", "Formato ahorro",
  "Producto a punto de caducar (descuento)", "Solo en tienda física",
  "Solo online"
]);

/* ---------- Estado y dependencias ---------- */
var deps = {};
var rootEl = null;
var state = { items: [], editingId: null, openHistory: "" };

function esc(s){
  if (deps.esc) return deps.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtDate(iso){
  if (deps.dateText && iso) return deps.dateText(iso);
  return String(iso || "").slice(0, 10);
}
function fmtMoney(n){
  if (deps.money) return deps.money(n);
  try { return Number(n).toLocaleString("es-ES", { style: "currency", currency: "EUR" }).replace(/[\u00a0\u202f]/g, " "); }
  catch (e) { return Number(n).toFixed(2) + " €"; }
}
function toast(msg){
  try { if (deps.toast) deps.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ }
}
function todayIso(){
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/* ---------- Funciones puras ---------- */
/* normalizeKey(s): compara productos y tiendas sin distinguir
   mayúsculas, minúsculas ni tildes ("Leche", "leche" y "LECHE" son
   el mismo producto). No modifica los datos recibidos. */
function normalizeKey(s){
  return String(s == null ? "" : s).trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
function parseDay(iso){
  if (typeof iso !== "string") return null;
  var m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(day);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() !== Number(m[2]) - 1 || check.getUTCDate() !== Number(m[3])) return null;
  return day;
}
function parseDecimal(str){
  if (str == null) return NaN;
  var v = String(str).trim().replace(/\s/g, "").replace(",", ".");
  var n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

/* validatePrice(raw) valida un precio sin guardarlo. Devuelve el
   registro normalizado { product, store, price, date, unit } o
   { error: "motivo" }. El precio debe ser mayor que 0 y como
   máximo 100000 €; la fecha debe ser válida y no futura.
   Observación opcional (test.107): raw.note (o raw.notes) se recorta
   a MAX_NOTE y solo se incluye en el registro si no está vacía, para
   que los registros antiguos sin observación sigan siendo idénticos. */
function validatePrice(raw){
  var r = raw || {};
  var product = String(r.product || "").trim().slice(0, MAX_TEXT);
  if (!product) return { error: "Elige un producto de la lista o escribe su nombre (por ejemplo, Leche entera 1 l)." };
  var store = String(r.store || "").trim().slice(0, MAX_TEXT);
  if (!store) return { error: "Elige una tienda de la lista o escribe su nombre." };
  var price = parseDecimal(r.price);
  if (!Number.isFinite(price) || price <= 0 || price > 100000){
    return { error: "El precio debe ser mayor que 0 € y como máximo 100000 €." };
  }
  price = Math.round(price * 100) / 100;
  var date = String(r.date || "").slice(0, 10);
  if (!parseDay(date)) return { error: "Elige una fecha válida para el precio." };
  if (date > todayIso()) return { error: "La fecha no puede ser futura." };
  var unit = String(r.unit || "").trim().slice(0, MAX_UNIT);
  var note = String(r.note != null ? r.note : (r.notes || "")).trim().slice(0, MAX_NOTE);
  var out = { product: product, store: store, price: price, date: date, unit: unit };
  if (note) out.note = note;
  return out;
}

/* noteOf(item): observación de un registro ("" si no tiene, como los
   registros antiguos anteriores a test.107). No modifica los datos. */
function noteOf(item){
  if (!item) return "";
  return String(item.note != null ? item.note : (item.notes || "")).trim();
}

/* comboOptions(presets, usedValues, current): opciones del desplegable
   combinado, mismo patrón que app.js (test.104): primero las opciones
   habituales, después los valores ya usados por Josemi y el valor
   actual al editar, sin duplicados sin distinguir tildes/mayúsculas.
   La opción «✏️ Otro… (escribir)» la añade el formulario al final. */
function comboOptions(presets, usedValues, current){
  var seen = {};
  var out = [];
  function push(v){
    var t = String(v == null ? "" : v).trim();
    if (!t || seen[normalizeKey(t)]) return;
    seen[normalizeKey(t)] = true;
    out.push(t);
  }
  (Array.isArray(presets) ? presets : []).forEach(push);
  (Array.isArray(usedValues) ? usedValues : []).forEach(push);
  push(current);
  return out;
}

/* cheapestStore(items, product): el registro más barato de ese
   producto (comparación sin tildes ni mayúsculas). En caso de
   empate en precio gana el registro más reciente; si también
   empata la fecha, el último guardado. Devuelve null si no hay
   ningún precio de ese producto. No modifica los datos. */
function cheapestStore(items, product){
  var key = normalizeKey(product);
  if (!key) return null;
  var list = Array.isArray(items) ? items : [];
  var best = null;
  for (var i = 0; i < list.length; i++){
    var item = list[i] || {};
    if (normalizeKey(item.product) !== key) continue;
    var price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) continue;
    if (!best) { best = item; continue; }
    var bestPrice = Number(best.price);
    var dateCmp = String(item.date || "").localeCompare(String(best.date || ""));
    if (price < bestPrice || (price === bestPrice && dateCmp >= 0)) best = item;
  }
  return best;
}

/* groupByProduct(items): agrupa los precios por producto y devuelve
   un grupo por producto, ordenado por nombre:
   { key, product, entries (fecha descendente), cheapest,
     storeCount (tiendas distintas), priceCount, minPrice, maxPrice }
   "product" es el nombre del registro más reciente, para mostrar
   la forma en que el usuario lo escribe habitualmente. Los
   registros con precio no válido se ignoran. No modifica los datos. */
function groupByProduct(items){
  var list = Array.isArray(items) ? items : [];
  var byKey = {};
  for (var i = 0; i < list.length; i++){
    var item = list[i] || {};
    var price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) continue;
    var key = normalizeKey(item.product);
    if (!key) continue;
    if (!byKey[key]) byKey[key] = [];
    byKey[key].push(item);
  }
  var groups = Object.keys(byKey).map(function(key){
    var entries = byKey[key].slice().sort(function(a, b){
      var byDate = String(b.date || "").localeCompare(String(a.date || ""));
      return byDate || String(b.id || "").localeCompare(String(a.id || ""));
    });
    var stores = {};
    var minPrice = Infinity, maxPrice = -Infinity;
    for (var j = 0; j < entries.length; j++){
      stores[normalizeKey(entries[j].store)] = true;
      minPrice = Math.min(minPrice, Number(entries[j].price));
      maxPrice = Math.max(maxPrice, Number(entries[j].price));
    }
    return {
      key: key,
      product: entries[0].product,
      entries: entries,
      cheapest: cheapestStore(entries, entries[0].product),
      storeCount: Object.keys(stores).length,
      priceCount: entries.length,
      minPrice: minPrice,
      maxPrice: maxPrice
    };
  });
  groups.sort(function(a, b){ return normalizeKey(a.product).localeCompare(normalizeKey(b.product), "es"); });
  return groups;
}

/* priceHistory(items, product, store): historial de precios de un
   producto, ordenado de más reciente a más antiguo; si se indica
   "store", solo los de esa tienda. Devuelve
   { entries, count, minPrice, maxPrice, latestPrice } (latestPrice
   es el precio del registro más reciente, o null si no hay).
   No modifica los datos recibidos. */
function priceHistory(items, product, store){
  var key = normalizeKey(product);
  var storeKey = store == null ? "" : normalizeKey(store);
  var list = Array.isArray(items) ? items : [];
  var entries = [];
  for (var i = 0; i < list.length; i++){
    var item = list[i] || {};
    if (normalizeKey(item.product) !== key) continue;
    if (storeKey && normalizeKey(item.store) !== storeKey) continue;
    var price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) continue;
    entries.push(item);
  }
  entries.sort(function(a, b){
    var byDate = String(b.date || "").localeCompare(String(a.date || ""));
    return byDate || String(b.id || "").localeCompare(String(a.id || ""));
  });
  var minPrice = null, maxPrice = null;
  for (var j = 0; j < entries.length; j++){
    var p = Number(entries[j].price);
    minPrice = minPrice === null ? p : Math.min(minPrice, p);
    maxPrice = maxPrice === null ? p : Math.max(maxPrice, p);
  }
  return {
    entries: entries,
    count: entries.length,
    minPrice: minPrice,
    maxPrice: maxPrice,
    latestPrice: entries.length ? Number(entries[0].price) : null
  };
}

/* ---------- Presentación ---------- */
function datalistHtml(id, values){
  var seen = {};
  var opts = [];
  for (var i = 0; i < values.length; i++){
    var v = String(values[i] || "").trim();
    if (!v || seen[normalizeKey(v)]) continue;
    seen[normalizeKey(v)] = true;
    opts.push("<option value=\"" + esc(v) + "\">");
  }
  return "<datalist id=\"" + id + "\">" + opts.join("") + "</datalist>";
}

/* Desplegable combinado: opciones habituales + ya usadas + «Otro…».
   Al elegir «Otro…» el select se sustituye por un campo de texto con
   el mismo id (ver onChange), igual que en los formularios de app.js. */
function comboFieldHtml(id, label, presets, usedValues, current){
  var options = comboOptions(presets, usedValues, current);
  var cur = String(current || "").trim();
  var opts = options.map(function(v){
    return "<option value=\"" + esc(v) + "\"" + (normalizeKey(v) === normalizeKey(cur) && cur ? " selected" : "") + ">" + esc(v) + "</option>";
  }).join("");
  return "<div class=\"field\"><label for=\"" + id + "\">" + esc(label) + "</label>" +
    "<select id=\"" + id + "\" data-sp-combo=\"" + id + "\"><option value=\"\">— Elige —</option>" +
    opts + "<option value=\"__otro__\">✏️ Otro… (escribir)</option></select></div>";
}

function noteFieldHtml(current){
  var chips = NOTE_SUGGESTIONS.map(function(s){
    return "<button type=\"button\" class=\"item-action\" data-sp-note-suggestion=\"" + esc(s) + "\" aria-label=\"Añadir a observaciones: " + esc(s) + "\">" + esc(s) + "</button>";
  }).join("");
  return "<div class=\"field full\"><label for=\"spNote\">Observaciones (opcional)</label>" +
    "<input id=\"spNote\" type=\"text\" list=\"spNoteList\" maxlength=\"" + MAX_NOTE + "\" autocomplete=\"off\" " +
    "placeholder=\"Ejemplo: Oferta sábado por la mañana\" value=\"" + esc(current || "") + "\">" +
    datalistHtml("spNoteList", NOTE_SUGGESTIONS) +
    "<small class=\"muted\">Toca una sugerencia para añadirla, o escribe la tuya:</small>" +
    "<div class=\"assistant-suggestions\">" + chips + "</div></div>";
}

function formHtml(){
  var editing = null;
  if (state.editingId){
    for (var i = 0; i < state.items.length; i++){
      if (state.items[i].id === state.editingId){ editing = state.items[i]; break; }
    }
  }
  var products = state.items.map(function(x){ return x.product; });
  var stores = state.items.map(function(x){ return x.store; });
  return "<section class=\"card\"><h3>" + (editing ? "Editar precio" : "Registrar un precio") + "</h3>" +
    "<div class=\"form-grid\">" +
    comboFieldHtml("spProduct", "Producto", PRODUCT_PRESETS, products, editing ? editing.product : "") +
    comboFieldHtml("spStore", "Tienda / supermercado", STORE_PRESETS, stores, editing ? editing.store : "") +
    "<div class=\"field\"><label for=\"spPrice\">Precio (€)</label><input id=\"spPrice\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"Ejemplo: 1,23\" value=\"" + esc(editing ? String(editing.price).replace(".", ",") : "") + "\"></div>" +
    "<div class=\"field\"><label for=\"spUnit\">Unidad (opcional)</label><input id=\"spUnit\" type=\"text\" maxlength=\"" + MAX_UNIT + "\" autocomplete=\"off\" placeholder=\"Ejemplo: kg, litro, unidad\" value=\"" + esc(editing ? (editing.unit || "") : "") + "\"></div>" +
    "<div class=\"field\"><label for=\"spDate\">Fecha del precio</label><input id=\"spDate\" type=\"date\" value=\"" + esc(editing ? editing.date : todayIso()) + "\"></div>" +
    noteFieldHtml(editing ? noteOf(editing) : "") +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-sp-save>" + (editing ? "Guardar cambios" : "Guardar precio") + "</button>" +
    (editing ? "<button type=\"button\" class=\"btn secondary\" data-sp-cancel-edit>Cancelar edición</button>" : "") + "</div>" +
    "<p class=\"muted\">Todo queda guardado solo en este dispositivo. Nada se envía a ningún servidor.</p></section>";
}

function historyHtml(group){
  var rows = group.entries.map(function(item){
    var isCheapest = group.cheapest && item.id === group.cheapest.id;
    return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(fmtMoney(item.price)) + (item.unit ? " / " + esc(item.unit) : "") + (isCheapest ? " <span class=\"pill\">★ Más barato</span>" : "") + "</b>" +
      "<small>" + esc(item.store) + " · " + esc(fmtDate(item.date)) + "</small>" +
      (noteOf(item) ? "<small>📝 " + esc(noteOf(item)) + "</small>" : "") + "</div>" +
      "<div class=\"item-controls\"><button type=\"button\" class=\"item-action\" data-sp-edit=\"" + esc(item.id) + "\">Editar</button><button type=\"button\" class=\"item-action\" data-sp-delete=\"" + esc(item.id) + "\" aria-label=\"Eliminar este precio\">×</button></div></div>";
  }).join("");
  var range = group.minPrice === group.maxPrice
    ? "Precio registrado: " + esc(fmtMoney(group.minPrice))
    : "Entre " + esc(fmtMoney(group.minPrice)) + " y " + esc(fmtMoney(group.maxPrice));
  return "<div class=\"list\">" + rows + "</div><p class=\"muted\">" + range + " · " + group.priceCount + (group.priceCount === 1 ? " precio registrado" : " precios registrados") + ".</p>";
}

function listHtml(groups){
  if (!groups.length){
    return "<section class=\"card\"><h3>Precios por producto</h3><div class=\"empty\"><b>Sin precios todavía</b>Registra el primero con el formulario de arriba y compara tiendas.</div></section>";
  }
  var cards = groups.map(function(group){
    var cheapest = group.cheapest;
    var open = state.openHistory === group.key;
    return "<section class=\"card\"><div class=\"section-head\"><div><h3>" + esc(group.product) + "</h3>" +
      "<p>" + group.storeCount + (group.storeCount === 1 ? " tienda" : " tiendas") + " · " + group.priceCount + (group.priceCount === 1 ? " precio registrado" : " precios registrados") + "</p></div></div>" +
      (cheapest
        ? "<p><span class=\"pill\">★ Más barato: " + esc(cheapest.store) + " · " + esc(fmtMoney(cheapest.price)) + (cheapest.unit ? " / " + esc(cheapest.unit) : "") + "</span> <small class=\"muted\">(" + esc(fmtDate(cheapest.date)) + ")</small></p>" +
          (noteOf(cheapest) ? "<p class=\"muted\">📝 " + esc(noteOf(cheapest)) + "</p>" : "")
        : "") +
      "<div class=\"toolbar\"><button type=\"button\" class=\"btn secondary\" data-sp-history=\"" + esc(group.key) + "\">" + (open ? "Ocultar historial" : "Ver historial") + "</button></div>" +
      (open ? historyHtml(group) : "") + "</section>";
  }).join("");
  return cards;
}

function render(){
  if (!rootEl) return;
  var groups;
  try { groups = groupByProduct(state.items); }
  catch (e) {
    rootEl.innerHTML = "<section class=\"card\"><h3>Precios por tienda</h3><p>No se han podido mostrar los precios (" + esc((e && e.message) || "error desconocido") + "). Tus precios guardados no se han tocado.</p></section>";
    return;
  }
  var storeSet = {};
  state.items.forEach(function(x){ storeSet[normalizeKey(x.store)] = true; });
  var storeCount = Object.keys(storeSet).filter(Boolean).length;
  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Precios por tienda</h2><p>Compara cuánto cuesta cada producto según la tienda</p></div>" +
    (state.items.length ? "<button type=\"button\" class=\"btn secondary\" data-sp-clear>Borrar todos</button>" : "") + "</div>" +
    "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><small>Productos con precio</small><strong>" + groups.length + "</strong></div>" +
    "<div class=\"stat-card\"><small>Tiendas comparadas</small><strong>" + storeCount + "</strong></div>" +
    "<div class=\"stat-card\"><small>Precios guardados</small><strong>" + state.items.length + "</strong></div>" +
    "</div>" +
    formHtml() +
    listHtml(groups);
}

/* ---------- Acciones ---------- */
function newId(){
  if (window.crypto && crypto.randomUUID) return "sp-" + crypto.randomUUID();
  return "sp" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function readForm(){
  var productEl = document.getElementById("spProduct");
  var storeEl = document.getElementById("spStore");
  var priceEl = document.getElementById("spPrice");
  var unitEl = document.getElementById("spUnit");
  var dateEl = document.getElementById("spDate");
  var noteEl = document.getElementById("spNote");
  if (!productEl || !storeEl || !priceEl || !unitEl || !dateEl){
    return { error: "No se ha podido leer el formulario. Cierra y vuelve a abrir el módulo." };
  }
  return validatePrice({
    product: productEl.value === "__otro__" ? "" : productEl.value,
    store: storeEl.value === "__otro__" ? "" : storeEl.value,
    price: priceEl.value,
    unit: unitEl.value,
    date: dateEl.value,
    note: noteEl ? noteEl.value : ""
  });
}

function saveItems(next){
  state.items = next.slice(0, MAX_ITEMS);
  if (typeof deps.onItems === "function") return deps.onItems(state.items.slice());
  return undefined;
}

async function onSave(){
  var parsed;
  try { parsed = readForm(); }
  catch (e) {
    toast("No se ha podido leer el formulario: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (parsed.error){ toast(parsed.error); return; }
  try {
    var next;
    if (state.editingId){
      var found = false;
      next = state.items.map(function(x){
        if (x.id !== state.editingId) return x;
        found = true;
        var rec = { id: x.id, product: parsed.product, store: parsed.store, price: parsed.price, date: parsed.date, unit: parsed.unit };
        if (parsed.note) rec.note = parsed.note;
        return rec;
      });
      if (!found){ toast("Ese precio ya no está en la lista."); state.editingId = null; render(); return; }
      state.editingId = null;
    } else {
      var nuevo = { id: newId(), product: parsed.product, store: parsed.store, price: parsed.price, date: parsed.date, unit: parsed.unit };
      if (parsed.note) nuevo.note = parsed.note;
      next = [nuevo].concat(state.items);
    }
    var saved = saveItems(next);
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Precio guardado: " + parsed.product + " en " + parsed.store + " · " + fmtMoney(parsed.price) + ".");
  } catch (e) {
    toast("No se ha podido guardar el precio: " + ((e && e.message) || "error desconocido"));
  }
}

function onEdit(id){
  var item = null;
  for (var i = 0; i < state.items.length; i++){
    if (state.items[i].id === id){ item = state.items[i]; break; }
  }
  if (!item){ toast("Ese precio ya no está en la lista."); return; }
  state.editingId = id;
  render();
  var el = document.getElementById("spProduct");
  if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" });
  if (el) el.focus();
}

async function onDelete(id){
  var item = null;
  for (var i = 0; i < state.items.length; i++){
    if (state.items[i].id === id){ item = state.items[i]; break; }
  }
  if (!item){ toast("Ese precio ya no está en la lista."); return; }
  var ok;
  try {
    ok = deps.confirm
      ? await deps.confirm("¿Eliminar el precio de " + item.product + " en " + item.store + " (" + fmtMoney(item.price) + ", " + fmtDate(item.date) + ")? Esta acción no se puede deshacer.", "Eliminar precio")
      : true;
  } catch (e) {
    toast("No se ha podido pedir la confirmación: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (!ok) return;
  try {
    var next = state.items.filter(function(x){ return x.id !== id; });
    if (state.editingId === id) state.editingId = null;
    var saved = saveItems(next);
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Precio eliminado.");
  } catch (e) {
    toast("No se ha podido eliminar el precio: " + ((e && e.message) || "error desconocido"));
  }
}

async function onClearAll(){
  if (!state.items.length){ toast("No hay precios para borrar."); return; }
  var ok;
  try {
    ok = deps.confirm
      ? await deps.confirm("¿Borrar todos los precios guardados (" + state.items.length + ")? Esta acción no se puede deshacer.", "Borrar todos los precios")
      : true;
  } catch (e) {
    toast("No se ha podido pedir la confirmación: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (!ok) return;
  try {
    state.editingId = null;
    state.openHistory = "";
    var saved = saveItems([]);
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Se han borrado todos los precios.");
  } catch (e) {
    toast("No se han podido borrar los precios: " + ((e && e.message) || "error desconocido"));
  }
}

/* «Otro…»: el desplegable se convierte en campo de texto libre con el
   mismo id, para poder escribir cualquier producto o tienda. */
function onChange(e){
  var sel = e.target && e.target.closest ? e.target.closest("[data-sp-combo]") : null;
  if (!sel || sel.value !== "__otro__") return;
  var input = document.createElement("input");
  input.id = sel.id;
  input.type = "text";
  input.maxLength = MAX_TEXT;
  input.autocomplete = "off";
  input.placeholder = sel.id === "spStore" ? "Escribe la tienda…" : "Escribe el producto…";
  input.setAttribute("aria-label", sel.id === "spStore" ? "Tienda" : "Producto");
  sel.replaceWith(input);
  input.focus();
}

function onClick(e){
  var t = e.target && e.target.closest
    ? e.target.closest("[data-sp-save],[data-sp-edit],[data-sp-delete],[data-sp-clear],[data-sp-cancel-edit],[data-sp-history],[data-sp-note-suggestion]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-sp-note-suggestion")){
    var suggestion = t.getAttribute("data-sp-note-suggestion") || "";
    var noteEl = document.getElementById("spNote");
    if (noteEl && suggestion){
      var current = String(noteEl.value || "").trim();
      if (!current) noteEl.value = suggestion;
      else if (normalizeKey(current).indexOf(normalizeKey(suggestion)) === -1){
        noteEl.value = (current + " · " + suggestion).slice(0, MAX_NOTE);
      }
      /* Sin focus(): en el iPhone abriría el teclado con cada chip. */
    }
    return;
  }
  if (t.hasAttribute("data-sp-save")){ onSave(); return; }
  if (t.hasAttribute("data-sp-cancel-edit")){ state.editingId = null; render(); return; }
  if (t.hasAttribute("data-sp-clear")){ onClearAll(); return; }
  if (t.hasAttribute("data-sp-edit")){ onEdit(t.getAttribute("data-sp-edit")); return; }
  if (t.hasAttribute("data-sp-delete")){ onDelete(t.getAttribute("data-sp-delete")); return; }
  if (t.hasAttribute("data-sp-history")){
    var key = t.getAttribute("data-sp-history");
    state.openHistory = state.openHistory === key ? "" : key;
    render();
  }
}

/* ---------- Montaje (lo llama app.js, como con Mis entrenamientos) ---------- */
function mount(root, opts){
  deps = opts || {};
  rootEl = root;
  state.items = Array.isArray(deps.items) ? deps.items.slice() : [];
  state.editingId = null;
  state.openHistory = "";
  if (!rootEl._spBound){
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("change", onChange);
    rootEl._spBound = true;
  }
  try { render(); }
  catch (e) {
    try {
      rootEl.innerHTML = "<section class=\"card\"><h3>Precios por tienda</h3><p>No se ha podido mostrar el módulo (" + esc((e && e.message) || "error desconocido") + "). Tus precios guardados no se han tocado.</p></section>";
    } catch (e2) { /* sin DOM utilizable no hay nada que mostrar */ }
    toast("No se ha podido mostrar Precios por tienda: " + ((e && e.message) || "error desconocido"));
  }
}

window.MiDiaStorePrices = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  normalizeKey: normalizeKey,
  validatePrice: validatePrice,
  cheapestStore: cheapestStore,
  groupByProduct: groupByProduct,
  priceHistory: priceHistory,
  comboOptions: comboOptions,
  noteOf: noteOf,
  PRODUCT_PRESETS: PRODUCT_PRESETS,
  STORE_PRESETS: STORE_PRESETS,
  NOTE_SUGGESTIONS: NOTE_SUGGESTIONS
});

})();
