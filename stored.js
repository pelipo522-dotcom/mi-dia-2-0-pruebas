/* Mi Todo — Módulo «Dónde guardé…».
   Anota dónde guardaste cada cosa (qué es y en qué lugar está) para
   encontrarla después sin rebuscar por toda la casa. Buscador por
   nombre o lugar, ficha con fecha y foto opcional del objeto o del
   lugar, y borrado siempre con el diálogo de confirmación propio
   de la app.
   Privacidad (LOPD): todo se guarda solo en este dispositivo, junto
   al resto de datos de la app (cifrados en IndexedDB, como los demás
   módulos). La foto opcional se guarda reducida dentro del propio
   registro, sin subirla a ningún servidor ni enviarla a nadie. No se
   hace ninguna petición de red. Funciona sin conexión. */
(function () {
"use strict";

var VERSION = 1;
var MAX_PHOTO_PX = 800;      /* Lado mayor máximo de la foto guardada. */
var PHOTO_JPEG_QUALITY = 0.82;
var MAX_PHOTO_FILE_BYTES = 10 * 1024 * 1024; /* 10 MB antes de reducir. */
var MAX_NAME_LEN = 120;
var MAX_PLACE_LEN = 200;

/* ---------- Búsqueda pura (también usada por los tests) ---------- */
function normalize(text) {
  return String(text == null ? "" : text)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim();
}

/* Filtra por nombre o lugar, insensible a mayúsculas y tildes.
   Con la búsqueda vacía devuelve todos los elementos (copia). */
function searchStored(items, query) {
  var list = Array.isArray(items) ? items.slice() : [];
  var q = normalize(query);
  if (!q) return list;
  return list.filter(function (item) {
    if (!item) return false;
    return normalize(item.name).indexOf(q) !== -1 ||
      normalize(item.place).indexOf(q) !== -1;
  });
}

/* ---------- Utilidades ---------- */
function pad(n) { return String(n).padStart(2, "0"); }

function todayISO() {
  var d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function newId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "stored-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  var d = new Date(value + "T12:00:00");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/* Reduce una foto a un máximo de 800 px por el lado mayor y la devuelve
   como data URL JPEG. Si el navegador no puede usar canvas (o la imagen
   no se puede leer), se rechaza con un mensaje concreto: la foto nunca
   se guarda a tamaño completo. */
function shrinkPhoto(file) {
  return new Promise(function (resolve, reject) {
    if (!file || !file.type || file.type.indexOf("image/") !== 0) {
      reject(new Error("El archivo elegido no es una imagen."));
      return;
    }
    if (file.size > MAX_PHOTO_FILE_BYTES) {
      reject(new Error("La foto supera los 10 MB. Elige una foto más pequeña."));
      return;
    }
    if (typeof FileReader === "undefined" || typeof Image === "undefined" ||
        typeof document === "undefined" || !document.createElement) {
      reject(new Error("Este navegador no puede procesar fotos. Puedes guardar el elemento sin foto."));
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () { reject(new Error("No se pudo leer la foto elegida.")); };
    reader.onload = function () {
      var img = new Image();
      img.onerror = function () { reject(new Error("La foto elegida no se puede abrir como imagen.")); };
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error("La foto elegida no tiene un tamaño válido.");
          var scale = Math.min(1, MAX_PHOTO_PX / Math.max(w, h));
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          var ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Este navegador no puede reducir la foto.");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          var dataUrl = canvas.toDataURL("image/jpeg", PHOTO_JPEG_QUALITY);
          if (!dataUrl || dataUrl.indexOf("data:image/jpeg") !== 0) {
            throw new Error("No se pudo reducir la foto.");
          }
          resolve(dataUrl);
        } catch (err) {
          reject(err instanceof Error ? err : new Error("No se pudo reducir la foto."));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ---------- Estado y presentación ---------- */
var api = null;
var rootEl = null;
var state = {
  items: [],
  query: "",
  pendingPhoto: "",   /* Data URL reducida, lista para guardar. */
  photoBusy: false,
  photoError: ""
};

/* Escape completo también sin deps (auditoría 3, E-1/P-6): el
   respaldo anterior devolvía el texto tal cual, así que un id o un
   nombre con comillas de una copia manipulada rompía el atributo
   HTML si el módulo se montaba sin api.esc. */
function esc(v) {
  if (api && api.esc) return api.esc(v);
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
/* La foto guardada solo puede ser la data URL JPEG que produce
   shrinkPhoto. Cualquier otro valor (copia manipulada) no se pinta
   como src: ni URL externa (fuga de IP) ni esquema peligroso. */
function safePhotoSrc(v) {
  return typeof v === "string" && v.indexOf("data:image/jpeg") === 0 ? v : "";
}
function dateFmt(s) { return api && api.dateText ? api.dateText(s) : (s || ""); }
function say(msg) { if (api && api.toast) api.toast(msg); }

function sortedItems() {
  return state.items.slice().sort(function (a, b) {
    var byDate = String(b.date || "").localeCompare(String(a.date || ""));
    if (byDate) return byDate;
    return String(b.id || "").localeCompare(String(a.id || ""));
  });
}

function rowHtml(item) {
  var thumb = safePhotoSrc(item.photo)
    ? "<img src=\"" + esc(safePhotoSrc(item.photo)) + "\" alt=\"Foto de " + esc(item.name) + "\" width=\"64\" height=\"64\" loading=\"lazy\">"
    : "<span aria-hidden=\"true\">📦</span>";
  return "<div class=\"stored-row\"><div class=\"stored-thumb\">" + thumb + "</div>" +
    "<div><b>" + esc(item.name) + "</b><br>" +
    "<span>" + esc(item.place) + "</span><br>" +
    "<small class=\"muted\">Guardado el " + esc(dateFmt(item.date)) + "</small></div>" +
    "<button type=\"button\" class=\"btn secondary stored-del\" data-stored-delete=\"" + esc(item.id) + "\" aria-label=\"Eliminar " + esc(item.name) + "\">×</button></div>";
}

function render() {
  if (!rootEl) return;
  var filtered = searchStored(sortedItems(), state.query);
  var list = filtered.length
    ? filtered.map(rowHtml).join("")
    : "<div class=\"empty\"><b>" + (state.query ? "Nada guardado con ese nombre o lugar" : "Aún no has guardado nada") + "</b>" +
      (state.query ? "Prueba con otra palabra o guarda el objeto con el formulario de arriba." : "Guarda tu primer objeto con el formulario de arriba y aparecerá aquí.") + "</div>";
  var photoPreview = "";
  if (state.photoBusy) {
    photoPreview = "<p class=\"muted\">Reduciendo la foto…</p>";
  } else if (state.pendingPhoto) {
    photoPreview = "<p><img src=\"" + esc(state.pendingPhoto) + "\" alt=\"Vista previa de la foto\" width=\"96\" height=\"96\"> " +
      "<button type=\"button\" class=\"btn secondary\" data-stored-remove-photo>Quitar foto</button></p>";
  } else if (state.photoError) {
    photoPreview = "<p class=\"muted\">" + esc(state.photoError) + "</p>";
  }
  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Dónde guardé…</h2><p>Tus cosas, siempre localizables</p></div>" +
    "<span class=\"pill\">" + state.items.length + (state.items.length === 1 ? " objeto" : " objetos") + "</span></div>" +
    "<section class=\"card\"><div class=\"field\"><label for=\"storedSearch\">¿Dónde guardé…?</label>" +
    "<input id=\"storedSearch\" type=\"search\" autocomplete=\"off\" placeholder=\"Busca por el objeto o el lugar (ej.: luces de Navidad, trastero)\" value=\"" + esc(state.query) + "\">" +
    "<small class=\"muted\">La búsqueda no distingue mayúsculas ni tildes.</small></div></section>" +
    "<section class=\"card\"><h3>Guardar un objeto</h3>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"storedName\">¿Qué es?</label>" +
    "<input id=\"storedName\" type=\"text\" autocomplete=\"off\" maxlength=\"" + MAX_NAME_LEN + "\" placeholder=\"Ejemplo: luces de Navidad\"></div>" +
    "<div class=\"field\"><label for=\"storedPlace\">¿Dónde está?</label>" +
    "<input id=\"storedPlace\" type=\"text\" autocomplete=\"off\" maxlength=\"" + MAX_PLACE_LEN + "\" placeholder=\"Ejemplo: trastero, caja azul\"></div>" +
    "<div class=\"field\"><label for=\"storedDate\">¿Cuándo lo guardaste?</label>" +
    "<input id=\"storedDate\" type=\"date\" value=\"" + esc(todayISO()) + "\"></div>" +
    "</div>" +
    "<div class=\"field\"><label for=\"storedPhoto\">Foto del objeto o del lugar (opcional)</label>" +
    "<input id=\"storedPhoto\" type=\"file\" accept=\"image/*\">" +
    "<small class=\"muted\">La foto se reduce a 800 px como máximo y se guarda solo en este dispositivo.</small></div>" +
    photoPreview +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-stored-add " + (state.photoBusy ? "disabled" : "") + ">Guardar objeto</button></div>" +
    "</section>" +
    "<section class=\"card\"><div class=\"section-head\"><div><h3>Mis cosas guardadas</h3>" +
    "<p>" + (state.query ? filtered.length + " de " + state.items.length + " coinciden con la búsqueda" : "Ordenadas por fecha, las más recientes primero") + "</p></div></div>" +
    list + "</section>" +
    "<section class=\"card\"><h3>Privacidad</h3>" +
    "<p class=\"muted\">Todo lo que guardes aquí se queda solo en este dispositivo, cifrado junto al resto de tus datos. Las fotos se reducen antes de guardarse y no se envían a ningún servidor.</p></section>";
}

/* ---------- Acciones ---------- */
async function persist(nextItems) {
  var previous = state.items;
  state.items = nextItems.slice();
  if (api && typeof api.onItems === "function") {
    try {
      await api.onItems(state.items.slice());
    } catch (err) {
      state.items = previous;
      render();
      say("No se pudo guardar el cambio (" + ((err && err.message) || "error al guardar") + "). Se ha conservado la lista anterior.");
      return false;
    }
  }
  render();
  return true;
}

async function addItem() {
  if (state.photoBusy) { say("Espera a que termine de reducirse la foto."); return; }
  var nameEl = rootEl.querySelector("#storedName");
  var placeEl = rootEl.querySelector("#storedPlace");
  var dateEl = rootEl.querySelector("#storedDate");
  var name = (nameEl ? nameEl.value : "").trim();
  var place = (placeEl ? placeEl.value : "").trim();
  var date = (dateEl ? dateEl.value : "").trim() || todayISO();
  if (!name) { say("Escribe qué es lo que guardaste (por ejemplo, «luces de Navidad»)."); if (nameEl) nameEl.focus(); return; }
  if (!place) { say("Escribe dónde lo guardaste (por ejemplo, «trastero, caja azul»)."); if (placeEl) placeEl.focus(); return; }
  if (!isValidDate(date)) { say("La fecha no es válida. Usa el selector de fecha."); return; }
  var item = {
    id: newId(),
    name: name.slice(0, MAX_NAME_LEN),
    place: place.slice(0, MAX_PLACE_LEN),
    photo: state.pendingPhoto || "",
    date: date
  };
  var ok = await persist([item].concat(state.items));
  if (!ok) return;
  state.pendingPhoto = "";
  state.photoError = "";
  var picker = rootEl.querySelector("#storedPhoto");
  if (picker) picker.value = "";
  render();
  say("«" + item.name + "» guardado en " + item.place + ".");
}

async function deleteItem(id) {
  var item = null;
  for (var i = 0; i < state.items.length; i++) {
    if (state.items[i].id === id) { item = state.items[i]; break; }
  }
  if (!item) { say("Ese objeto ya no está en la lista."); render(); return; }
  var ok = true;
  try {
    ok = api && api.confirm
      ? await api.confirm("¿Eliminar «" + item.name + "» (" + item.place + ")? Ya no aparecerá en «Dónde guardé…».", "Eliminar objeto guardado")
      : true;
  } catch (err) {
    say("No se pudo pedir la confirmación (" + ((err && err.message) || "error") + "). No se ha eliminado nada.");
    return;
  }
  if (!ok) return;
  var next = state.items.filter(function (x) { return x.id !== id; });
  var saved = await persist(next);
  if (saved) say("«" + item.name + "» eliminado.");
}

async function onPhotoPicked(file) {
  if (!file) return;
  state.photoBusy = true;
  state.photoError = "";
  render();
  try {
    state.pendingPhoto = await shrinkPhoto(file);
    state.photoError = "";
    say("Foto lista. Se guardará reducida junto al objeto.");
  } catch (err) {
    state.pendingPhoto = "";
    state.photoError = (err && err.message) || "No se pudo procesar la foto.";
    say(state.photoError + " Puedes guardar el objeto sin foto.");
  } finally {
    state.photoBusy = false;
    render();
  }
}

/* ---------- Eventos ---------- */
function onInput(e) {
  var t = e.target;
  if (!t || !t.matches) return;
  if (t.id === "storedSearch") { state.query = t.value || ""; render(); }
}

function onChange(e) {
  var t = e.target;
  if (!t || !t.matches) return;
  if (t.id === "storedPhoto") {
    var file = t.files && t.files[0];
    t.value = "";
    if (file) onPhotoPicked(file);
  }
}

async function onClick(e) {
  var t = e.target && e.target.closest
    ? e.target.closest("[data-stored-add],[data-stored-delete],[data-stored-remove-photo]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-stored-add")) { await addItem(); return; }
  if (t.hasAttribute("data-stored-delete")) { await deleteItem(t.getAttribute("data-stored-delete")); return; }
  if (t.hasAttribute("data-stored-remove-photo")) {
    state.pendingPhoto = "";
    state.photoError = "";
    var picker = rootEl.querySelector("#storedPhoto");
    if (picker) picker.value = "";
    render();
    say("Foto quitada.");
  }
}

/* ---------- Montaje (lo llama app.js, como con Lotería y Tarot) ---------- */
function mount(root, opts) {
  api = opts || {};
  rootEl = root;
  rootEl.classList.add("stored-root");
  state.items = Array.isArray(api.items) ? api.items.slice() : [];
  state.query = "";
  state.pendingPhoto = "";
  state.photoBusy = false;
  state.photoError = "";
  if (!rootEl._storedBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl._storedBound = true;
  }
  render();
}

window.MiDiaStored = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  searchStored: searchStored
});

})();
