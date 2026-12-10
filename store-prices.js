/* Mi Día 2.0 — Módulo Precios por tienda.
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
   máximo 100000 €; la fecha debe ser válida y no futura. */
function validatePrice(raw){
  var r = raw || {};
  var product = String(r.product || "").trim().slice(0, MAX_TEXT);
  if (!product) return { error: "Escribe el nombre del producto (por ejemplo, Leche entera 1 l)." };
  var store = String(r.store || "").trim().slice(0, MAX_TEXT);
  if (!store) return { error: "Escribe el nombre de la tienda." };
  var price = parseDecimal(r.price);
  if (!Number.isFinite(price) || price <= 0 || price > 100000){
    return { error: "El precio debe ser mayor que 0 € y como máximo 100000 €." };
  }
  price = Math.round(price * 100) / 100;
  var date = String(r.date || "").slice(0, 10);
  if (!parseDay(date)) return { error: "Elige una fecha válida para el precio." };
  if (date > todayIso()) return { error: "La fecha no puede ser futura." };
  var unit = String(r.unit || "").trim().slice(0, MAX_UNIT);
  return { product: product, store: store, price: price, date: date, unit: unit };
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
    "<div class=\"field\"><label for=\"spProduct\">Producto</label><input id=\"spProduct\" type=\"text\" list=\"spProductList\" maxlength=\"" + MAX_TEXT + "\" autocomplete=\"off\" placeholder=\"Ejemplo: Leche entera 1 l\" value=\"" + esc(editing ? editing.product : "") + "\">" + datalistHtml("spProductList", products) + "</div>" +
    "<div class=\"field\"><label for=\"spStore\">Tienda</label><input id=\"spStore\" type=\"text\" list=\"spStoreList\" maxlength=\"" + MAX_TEXT + "\" autocomplete=\"off\" placeholder=\"Ejemplo: Mercadona\" value=\"" + esc(editing ? editing.store : "") + "\">" + datalistHtml("spStoreList", stores) + "</div>" +
    "<div class=\"field\"><label for=\"spPrice\">Precio (€)</label><input id=\"spPrice\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"Ejemplo: 1,23\" value=\"" + esc(editing ? String(editing.price).replace(".", ",") : "") + "\"></div>" +
    "<div class=\"field\"><label for=\"spUnit\">Unidad (opcional)</label><input id=\"spUnit\" type=\"text\" maxlength=\"" + MAX_UNIT + "\" autocomplete=\"off\" placeholder=\"Ejemplo: kg, litro, unidad\" value=\"" + esc(editing ? (editing.unit || "") : "") + "\"></div>" +
    "<div class=\"field\"><label for=\"spDate\">Fecha del precio</label><input id=\"spDate\" type=\"date\" value=\"" + esc(editing ? editing.date : todayIso()) + "\"></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-sp-save>" + (editing ? "Guardar cambios" : "Guardar precio") + "</button>" +
    (editing ? "<button type=\"button\" class=\"btn secondary\" data-sp-cancel-edit>Cancelar edición</button>" : "") + "</div>" +
    "<p class=\"muted\">Todo queda guardado solo en este dispositivo. Nada se envía a ningún servidor.</p></section>";
}

function historyHtml(group){
  var rows = group.entries.map(function(item){
    var isCheapest = group.cheapest && item.id === group.cheapest.id;
    return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(fmtMoney(item.price)) + (item.unit ? " / " + esc(item.unit) : "") + (isCheapest ? " <span class=\"pill\">★ Más barato</span>" : "") + "</b>" +
      "<small>" + esc(item.store) + " · " + esc(fmtDate(item.date)) + "</small></div>" +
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
        ? "<p><span class=\"pill\">★ Más barato: " + esc(cheapest.store) + " · " + esc(fmtMoney(cheapest.price)) + (cheapest.unit ? " / " + esc(cheapest.unit) : "") + "</span> <small class=\"muted\">(" + esc(fmtDate(cheapest.date)) + ")</small></p>"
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
  if (!productEl || !storeEl || !priceEl || !unitEl || !dateEl){
    return { error: "No se ha podido leer el formulario. Cierra y vuelve a abrir el módulo." };
  }
  return validatePrice({
    product: productEl.value,
    store: storeEl.value,
    price: priceEl.value,
    unit: unitEl.value,
    date: dateEl.value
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
        return { id: x.id, product: parsed.product, store: parsed.store, price: parsed.price, date: parsed.date, unit: parsed.unit };
      });
      if (!found){ toast("Ese precio ya no está en la lista."); state.editingId = null; render(); return; }
      state.editingId = null;
    } else {
      next = [{ id: newId(), product: parsed.product, store: parsed.store, price: parsed.price, date: parsed.date, unit: parsed.unit }].concat(state.items);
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

function onClick(e){
  var t = e.target && e.target.closest
    ? e.target.closest("[data-sp-save],[data-sp-edit],[data-sp-delete],[data-sp-clear],[data-sp-cancel-edit],[data-sp-history]")
    : null;
  if (!t) return;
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
  priceHistory: priceHistory
});

})();
