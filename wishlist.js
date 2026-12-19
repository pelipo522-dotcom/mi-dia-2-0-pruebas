/* Mi Todo — Módulo Lista de deseos.
   Guarda las cosas que quieres comprar o regalar, con su precio, su
   prioridad, para quién es y en qué ocasión, para ver de un vistazo
   cuánto costaría todo lo pendiente y marcar lo que ya está comprado.
   - El total pendiente suma solo lo que aún no está comprado; lo
     comprado se tacha y pasa a su propio total, para no mezclarlo.
   - La lista se ordena sola: primero por prioridad (Alta, Normal,
     Baja) y dentro de cada prioridad por precio, de menor a mayor.
   - Borrar un deseo pide confirmación con el diálogo propio de la
     app; nada se borra sin preguntar y nada falla en silencio.
   Privacidad (LOPD): todo se guarda cifrado en este dispositivo
   (IndexedDB, como el resto de módulos) y no se envía a ningún
   servidor. Este módulo no hace ninguna petición de red: no hay
   fetch, no hay servicios externos y no sale ningún dato del
   dispositivo. Los deseos se borran con el diálogo de confirmación
   propio de la app. */
(function(){
"use strict";

var VERSION = 1;

var PRIORITIES = ["Alta", "Normal", "Baja"];
var PRIORITY_ORDER = { "Alta": 0, "Normal": 1, "Baja": 2 };

/* ---------- Estado y dependencias (las pasa app.js al montar) ---------- */
var api = null;
var rootEl = null;
var state = {
  items: [],
  form: { name: "", price: "", priority: "Normal", forWhom: "", occasion: "" }
};

function esc(v){ return api && api.esc ? api.esc(v) : String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function moneyFmt(n){
  if (api && api.money) return api.money(n);
  return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function dateFmt(s){
  if (api && api.dateText) return api.dateText(s);
  return s || "";
}
function toast(msg){ if (api && api.toast) api.toast(msg); }

/* Precio en formato es-ES ("12,34" o "12.34") a número. */
function parsePrice(text){
  if (text == null) return NaN;
  var v = String(text).trim().replace(/\s/g, "").replace(",", ".");
  var n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

function newId(){
  if (typeof window !== "undefined" && window.crypto && window.crypto.randomUUID) {
    try { return window.crypto.randomUUID(); } catch (e) { /* cae al id local */ }
  }
  return "wish" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function cloneItems(list){
  return (Array.isArray(list) ? list : []).map(function(it){
    return {
      id: it.id,
      name: it.name,
      price: it.price,
      priority: it.priority,
      forWhom: it.forWhom,
      occasion: it.occasion,
      bought: !!it.bought,
      createdAt: it.createdAt
    };
  });
}

async function persist(list){
  if (api && api.onItems) await api.onItems(list.slice());
}

/* ---------- Funciones puras ---------- */
/* Total pendiente (sin lo comprado) y total ya comprado, en euros. */
function wishlistTotal(items){
  var list = Array.isArray(items) ? items : [];
  var pending = 0, bought = 0, pendingCount = 0, boughtCount = 0;
  list.forEach(function(it){
    var price = Number(it && it.price);
    if (!Number.isFinite(price) || price < 0) price = 0;
    if (it && it.bought) { bought += price; boughtCount++; }
    else { pending += price; pendingCount++; }
  });
  pending = Math.round(pending * 100) / 100;
  bought = Math.round(bought * 100) / 100;
  return {
    pending: pending,
    bought: bought,
    pendingCount: pendingCount,
    boughtCount: boughtCount,
    total: Math.round((pending + bought) * 100) / 100
  };
}

/* Orden: prioridad (Alta, Normal, Baja; sin prioridad, al final) y
   luego precio de menor a mayor (sin precio, al final); desempate por
   nombre y por id. Devuelve una copia nueva, no toca la lista original. */
function sortWishlist(items){
  var list = Array.isArray(items) ? items.slice() : [];
  function priceOf(it){
    var raw = it && it.price;
    if (raw == null || raw === "") return Infinity;
    var p = Number(raw);
    return Number.isFinite(p) && p >= 0 ? p : Infinity;
  }
  list.sort(function(a, b){
    var pa = PRIORITY_ORDER[a && a.priority];
    var pb = PRIORITY_ORDER[b && b.priority];
    pa = pa == null ? PRIORITY_ORDER.Baja + 1 : pa;
    pb = pb == null ? PRIORITY_ORDER.Baja + 1 : pb;
    if (pa !== pb) return pa - pb;
    var priceA = priceOf(a), priceB = priceOf(b);
    if (priceA !== priceB) return priceA - priceB;
    var nameA = String((a && a.name) || ""), nameB = String((b && b.name) || "");
    var byName = nameA.localeCompare(nameB, "es-ES");
    if (byName !== 0) return byName;
    return String((a && a.id) || "").localeCompare(String((b && b.id) || ""));
  });
  return list;
}

/* ---------- Presentación ---------- */
function priorityPill(priority){
  return "<span class=\"pill\">" + esc(priority || "Normal") + "</span>";
}

function itemMeta(it){
  var parts = [];
  if (Number.isFinite(Number(it.price)) && Number(it.price) > 0) parts.push(moneyFmt(Number(it.price)));
  else parts.push("Sin precio");
  if (it.forWhom) parts.push("Para " + it.forWhom);
  if (it.occasion) parts.push(it.occasion);
  if (it.createdAt) parts.push("Añadido: " + dateFmt(String(it.createdAt).slice(0, 10)));
  return parts.join(" · ");
}

function itemHtml(it){
  var bought = !!it.bought;
  return "<article class=\"item" + (bought ? " is-done" : "") + "\">" +
    "<div class=\"item-main\"><b>" + esc(it.name) + "</b>" +
    "<small>" + esc(itemMeta(it)) + "</small>" +
    "<div class=\"item-meta\">" + priorityPill(it.priority) + (bought ? " <span class=\"pill\">✓ Comprado</span>" : "") + "</div></div>" +
    "<div class=\"item-controls\">" +
    "<button type=\"button\" class=\"btn " + (bought ? "secondary" : "primary") + "\" data-wish-toggle=\"" + esc(it.id) + "\" aria-pressed=\"" + bought + "\">" + (bought ? "✓ Comprado" : "Marcar comprado") + "</button>" +
    "<button type=\"button\" class=\"item-action\" data-wish-share=\"" + esc(it.id) + "\" aria-label=\"Compartir " + esc(it.name) + " por WhatsApp\">💬</button>" +
    "<button type=\"button\" class=\"item-action\" data-wish-delete=\"" + esc(it.id) + "\" aria-label=\"Eliminar " + esc(it.name) + "\">×</button>" +
    "</div></article>";
}

function render(){
  if (!rootEl) return;
  var totals = wishlistTotal(state.items);
  var sorted = sortWishlist(state.items);
  var f = state.form;
  var formHtml =
    "<section class=\"card\"><h3>Añadir un deseo</h3>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"wishName\">Qué quieres</label>" +
    "<input id=\"wishName\" type=\"text\" maxlength=\"120\" autocomplete=\"off\" value=\"" + esc(f.name) + "\" placeholder=\"Ejemplo: Auriculares inalámbricos\"></div>" +
    "<div class=\"field\"><label for=\"wishPrice\">Precio (€)</label>" +
    "<input id=\"wishPrice\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" value=\"" + esc(f.price) + "\" placeholder=\"Ejemplo: 59,99\"></div>" +
    "<div class=\"field\"><label for=\"wishPriority\">Prioridad</label>" +
    "<select id=\"wishPriority\">" + PRIORITIES.map(function(p){
      return "<option value=\"" + p + "\"" + (f.priority === p ? " selected" : "") + ">" + p + "</option>";
    }).join("") + "</select></div>" +
    "<div class=\"field\"><label for=\"wishForWhom\">Para quién</label>" +
    "<input id=\"wishForWhom\" type=\"text\" maxlength=\"80\" autocomplete=\"off\" value=\"" + esc(f.forWhom) + "\" placeholder=\"Ejemplo: Para mí, Para Ana\"></div>" +
    "<div class=\"field\"><label for=\"wishOccasion\">Ocasión</label>" +
    "<input id=\"wishOccasion\" type=\"text\" maxlength=\"80\" autocomplete=\"off\" value=\"" + esc(f.occasion) + "\" placeholder=\"Ejemplo: Cumpleaños, Navidad\"></div>" +
    "</div>" +
    "<div class=\"toolbar\" style=\"margin-top:12px\"><button type=\"button\" class=\"btn primary\" data-wish-add>Añadir a la lista</button></div>" +
    "<p class=\"muted\">El precio es orientativo: escríbelo como lo ves en la tienda, con coma o con punto.</p></section>";

  var statsHtml =
    "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">€</span><small>Por comprar</small><strong>" + esc(moneyFmt(totals.pending)) + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">✓</span><small>Ya comprado</small><strong>" + esc(moneyFmt(totals.bought)) + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">🎁</span><small>Deseos pendientes</small><strong>" + totals.pendingCount + "</strong></div>" +
    "</div>";

  var listHtml = sorted.length
    ? "<div class=\"list\">" + sorted.map(itemHtml).join("") + "</div>"
    : "<div class=\"empty\"><b>Tu lista está vacía</b>Añade tu primer deseo con el formulario de arriba.</div>";

  var clearBought = totals.boughtCount
    ? "<button type=\"button\" class=\"btn secondary\" data-wish-clear-bought>Borrar lo comprado (" + totals.boughtCount + ")</button>"
    : "";

  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Lista de deseos</h2><p>Lo que quieres comprar o regalar, ordenado por prioridad y precio</p></div></div>" +
    formHtml + statsHtml +
    "<section class=\"card\"><div class=\"section-head\"><div><h3>Tus deseos</h3><p>Ordenados por prioridad y luego por precio</p></div>" + clearBought + "</div>" +
    listHtml + "</section>" +
    "<section class=\"card\"><h3>Sobre tu lista</h3><p class=\"muted\">Tus deseos se guardan cifrados solo en este dispositivo y no se envían a ningún servidor. El total «Por comprar» suma únicamente lo que aún no está comprado; al marcar algo como comprado deja de contar ahí y pasa al total «Ya comprado».</p></section>";
}

/* ---------- Acciones ---------- */
function findItem(id){
  for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
  return null;
}

async function addWish(){
  try {
    var f = state.form;
    var name = String(f.name || "").trim();
    if (!name) { toast("Escribe qué quieres añadir a la lista."); return; }
    var price = parsePrice(f.price);
    if (f.price && String(f.price).trim() !== "" && !Number.isFinite(price)) {
      toast("El precio no se entiende. Escríbelo como «12,34» o «12.34».");
      return;
    }
    if (Number.isFinite(price) && price < 0) { toast("El precio no puede ser negativo."); return; }
    var item = {
      id: newId(),
      name: name,
      price: Number.isFinite(price) ? price : null,
      priority: PRIORITY_ORDER[f.priority] != null ? f.priority : "Normal",
      forWhom: String(f.forWhom || "").trim(),
      occasion: String(f.occasion || "").trim(),
      bought: false,
      createdAt: new Date().toISOString()
    };
    state.items = state.items.concat([item]);
    state.form = { name: "", price: "", priority: "Normal", forWhom: "", occasion: "" };
    await persist(state.items);
    render();
    toast("«" + name + "» añadido a tu lista de deseos.");
  } catch (err) {
    toast("No se pudo añadir el deseo: " + ((err && err.message) || "error al guardar."));
  }
}

async function toggleBought(id){
  try {
    var item = findItem(id);
    if (!item) { toast("Ese deseo ya no está en la lista."); return; }
    item.bought = !item.bought;
    await persist(state.items);
    render();
    toast(item.bought ? "«" + item.name + "» marcado como comprado." : "«" + item.name + "» vuelve a estar pendiente.");
  } catch (err) {
    toast("No se pudo actualizar el deseo: " + ((err && err.message) || "error al guardar."));
  }
}

async function deleteWish(id){
  try {
    var item = findItem(id);
    if (!item) { toast("Ese deseo ya no está en la lista."); return; }
    var ok = api && api.confirm
      ? await api.confirm("¿Eliminar «" + item.name + "» de tu lista de deseos? Esta acción no se puede deshacer.", "Eliminar deseo")
      : true;
    if (!ok) return;
    state.items = state.items.filter(function(it){ return it.id !== id; });
    await persist(state.items);
    render();
    toast("«" + item.name + "» eliminado de la lista.");
  } catch (err) {
    toast("No se pudo eliminar el deseo: " + ((err && err.message) || "error al guardar."));
  }
}

async function clearBought(){
  try {
    var count = state.items.filter(function(it){ return it.bought; }).length;
    if (!count) { toast("No tienes nada marcado como comprado."); return; }
    var ok = api && api.confirm
      ? await api.confirm("¿Borrar los " + count + " " + (count === 1 ? "deseo comprado" : "deseos comprados") + " de la lista? Esta acción no se puede deshacer.", "Borrar lo comprado")
      : true;
    if (!ok) return;
    state.items = state.items.filter(function(it){ return !it.bought; });
    await persist(state.items);
    render();
    toast(count === 1 ? "Deseo comprado borrado." : count + " deseos comprados borrados.");
  } catch (err) {
    toast("No se pudieron borrar los deseos comprados: " + ((err && err.message) || "error al guardar."));
  }
}

/* ---------- Eventos ---------- */
function onInput(e){
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "wishName") state.form.name = t.value;
  else if (t.id === "wishPrice") state.form.price = t.value;
  else if (t.id === "wishForWhom") state.form.forWhom = t.value;
  else if (t.id === "wishOccasion") state.form.occasion = t.value;
}

function onChange(e){
  var t = e.target;
  if (t && t.id === "wishPriority") state.form.priority = t.value;
}

async function shareWish(id){
  var it = state.items.find(function (x) { return x.id === id; });
  if (!it) return;
  if (!window.MiDiaWhatsAppShare) { if (api.toast) api.toast("No se ha podido cargar el componente para compartir por WhatsApp."); return; }
  await window.MiDiaWhatsAppShare.shareRecord("wishlist", it, { money: api.money, dateText: api.dateText }, { confirm: api.confirm, toast: api.toast });
}

async function onClick(e){
  var t = e.target && e.target.closest
    ? e.target.closest("[data-wish-add],[data-wish-toggle],[data-wish-share],[data-wish-delete],[data-wish-clear-bought]")
    : null;
  if (!t) return;
  try {
    if (t.hasAttribute("data-wish-add")) { await addWish(); return; }
    if (t.hasAttribute("data-wish-toggle")) { await toggleBought(t.getAttribute("data-wish-toggle")); return; }
    if (t.hasAttribute("data-wish-share")) { await shareWish(t.getAttribute("data-wish-share")); return; }
    if (t.hasAttribute("data-wish-delete")) { await deleteWish(t.getAttribute("data-wish-delete")); return; }
    if (t.hasAttribute("data-wish-clear-bought")) { await clearBought(); return; }
  } catch (err) {
    toast("No se pudo completar la acción: " + ((err && err.message) || "error inesperado."));
  }
}

/* ---------- Montaje (lo llama app.js, como con Lotería y Tarot) ---------- */
function mount(root, deps){
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("wishlist-root");
  state.items = cloneItems(api.items);
  state.form = { name: "", price: "", priority: "Normal", forWhom: "", occasion: "" };
  if (!rootEl._wishBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl._wishBound = true;
  }
  render();
}

window.MiDiaWishlist = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  wishlistTotal: wishlistTotal,
  sortWishlist: sortWishlist
});

})();
