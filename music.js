/* Mi Todo — Módulo Mi música.
   Lleva la cuenta de tus discos, artistas y listas favoritas: los que
   quieres escuchar, los que estás escuchando y los que ya has escuchado,
   con una valoración de 1 a 5 estrellas, notas personales y pegatinas.
   Nada se guarda solo: el formulario se rellena y se confirma con el
   botón "Guardar"; la edición carga el elemento en el mismo formulario.
   Privacidad (LOPD): todo se guarda cifrado en este dispositivo (IndexedDB,
   como el resto de módulos) y se borra con el diálogo de confirmación
   propio de la app. No se envía ningún dato a ningún servidor: el módulo
   no hace ninguna petición de red, no se conecta con Spotify ni con ningún
   servicio y no reproduce música; es solo registro local. */
(function () {
"use strict";

var VERSION = 1;

var KINDS = ["Disco", "Artista", "Lista"];
var STATUSES = ["Quiero escuchar", "Escuchando", "Escuchado"];
var KIND_ICONS = { "Disco": "💿", "Artista": "🎤", "Lista": "🎶" };
var STICKERS = ["🎵 Favorita", "🔥 En bucle", "⭐ Imprescindible", "🌙 Para dormir", "💃 Para bailar", "🎧 Con auriculares", "🚗 Para el coche", "🏋️ Para entrenar"];

/* Los tres estados valen para los tres tipos: un disco, un artista o una
   lista pueden estar pendientes, en escucha o ya escuchados. */
function statusesFor(kind) {
  if (KINDS.indexOf(kind) < 0) return STATUSES.slice();
  return STATUSES.slice();
}

/* "Escuchado" es el estado terminado: a partir de ahí el elemento cuenta
   en "Tu año en Mi Todo". */
function isFinishedStatus(status) {
  return status === "Escuchado";
}

/* Fechas que acompañan a un elemento de Mi música:
   createdAt se sella al crear; finishedDate se sella cuando el estado
   pasa a terminado y se borra si vuelve a un estado pendiente, para que
   "Tu año en Mi Todo" cuente el elemento en el año en que se terminó y
   no en el año en que se apuntó. */
function musicDates(item, status, today) {
  var created = (item && item.createdAt) || today;
  var finished = isFinishedStatus(status) ? ((item && item.finishedDate) || today) : "";
  return { createdAt: created, finishedDate: finished };
}

function isKind(v) { return KINDS.indexOf(v) >= 0; }
function isStatus(v) { return STATUSES.indexOf(v) >= 0; }

/* ---------- Funciones puras ---------- */

/* Estadísticas de la lista: totales por tipo y por estado, cuántos tienen
   valoración y la valoración media (null si no hay ninguna valorada). */
function musicStats(items) {
  var list = Array.isArray(items) ? items : [];
  var byKind = { "Disco": 0, "Artista": 0, "Lista": 0 };
  var byStatus = { "Quiero escuchar": 0, "Escuchando": 0, "Escuchado": 0 };
  var ratedCount = 0, ratedSum = 0;
  list.forEach(function (it) {
    if (!it) return;
    if (isKind(it.kind)) byKind[it.kind]++;
    if (isStatus(it.status)) byStatus[it.status]++;
    var r = Number(it.rating);
    if (Number.isFinite(r) && r >= 1 && r <= 5) { ratedCount++; ratedSum += r; }
  });
  return {
    total: list.length,
    byKind: byKind,
    byStatus: byStatus,
    ratedCount: ratedCount,
    avgRating: ratedCount ? Math.round((ratedSum / ratedCount) * 10) / 10 : null
  };
}

/* Filtra la lista por tipo y/o estado. Pasar "Todos" (o nada) en un
   criterio significa no filtrar por ese criterio. No modifica la lista. */
function filterMusic(items, criteria) {
  var list = Array.isArray(items) ? items : [];
  var c = criteria || {};
  var kind = c.kind || "Todos";
  var status = c.status || "Todos";
  return list.filter(function (it) {
    if (!it) return false;
    if (kind !== "Todos" && it.kind !== kind) return false;
    if (status !== "Todos" && it.status !== status) return false;
    return true;
  });
}

function starsText(rating) {
  var r = Number(rating);
  if (!Number.isFinite(r) || r < 1 || r > 5) return "Sin valorar";
  var out = "";
  for (var i = 1; i <= 5; i++) out += i <= r ? "★" : "☆";
  return out + " (" + r + "/5)";
}

/* La pegatina es un texto libre de la lista STICKERS ("🎵 Favorita",
   "🔥 En bucle"...). isSticker comprueba que el valor pertenece a la
   lista; un valor ajeno se trata como "sin pegatina". */
function isSticker(v) { return STICKERS.indexOf(v) >= 0; }

function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayIso() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
var state = {
  items: [],
  filterKind: "Todos",
  filterStatus: "Todos",
  editingId: "",
  draft: { title: "", artist: "", kind: "Disco", status: "Quiero escuchar", rating: "", sticker: "", notes: "" }
};

function emptyDraft() {
  return { title: "", artist: "", kind: "Disco", status: "Quiero escuchar", rating: "", sticker: "", notes: "" };
}

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) {
  if (api.toast) { try { api.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ } }
}

function saveItems(list) {
  state.items = list;
  if (api.onMusicItems) return Promise.resolve().then(function () { return api.onMusicItems(list.slice()); });
  return Promise.resolve();
}

function statsHtml() {
  var s = musicStats(state.items);
  var avg = s.avgRating == null ? "—" : String(s.avgRating).replace(".", ",") + " ★";
  return "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">🎵</span><small>En tu música</small><strong>" + s.total + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">💿</span><small>Discos</small><strong>" + s.byKind["Disco"] + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">🎤</span><small>Artistas</small><strong>" + s.byKind["Artista"] + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">★</span><small>Valoración media</small><strong>" + esc(avg) + "</strong></div>" +
    "</div>";
}

function kindOptions(selected) {
  return ["Todos"].concat(KINDS).map(function (k) {
    return "<option value=\"" + esc(k) + "\"" + (k === selected ? " selected" : "") + ">" + esc(k === "Todos" ? "Todos los tipos" : k) + "</option>";
  }).join("");
}
function statusOptions(selected) {
  return ["Todos"].concat(STATUSES).map(function (s) {
    return "<option value=\"" + esc(s) + "\"" + (s === selected ? " selected" : "") + ">" + esc(s === "Todos" ? "Todos los estados" : s) + "</option>";
  }).join("");
}

function starButtons(current, id) {
  var html = "";
  for (var i = 1; i <= 5; i++) {
    html += "<button type=\"button\" class=\"btn star-btn " + (Number(current) === i ? "primary" : "secondary") +
      "\" data-music-star=\"" + esc(id) + ":" + i + "\" aria-pressed=\"" + (Number(current) === i) + "\" aria-label=\"Valorar con " + i + " de 5 estrellas\">" +
      (i <= Number(current || 0) ? "★" : "☆") + "</button>";
  }
  html += "<button type=\"button\" class=\"btn secondary\" data-music-star=\"" + esc(id) + ":0\" aria-label=\"Quitar la valoración\">Sin valorar</button>";
  return html;
}

function stickerFieldHtml() {
  var current = state.draft.sticker || "";
  if (api.stickerFieldHtml) {
    try { return api.stickerFieldHtml("musicSticker", current, STICKERS); } catch (e) { /* cae al selector simple */ }
  }
  return "<select id=\"musicSticker\"><option value=\"\">Sin pegatina</option>" + STICKERS.map(function (s) {
    return "<option value=\"" + esc(s) + "\"" + (s === current ? " selected" : "") + ">" + esc(s) + "</option>";
  }).join("") + "</select>";
}

function stickerBadge(sticker) {
  if (!isSticker(sticker)) return "";
  return " <span class=\"sticker-badge\">" + esc(sticker) + "</span>";
}

function musicItemHtml(it) {
  var icon = KIND_ICONS[it.kind] || "🎵";
  var artist = it.artist ? "<small>🎤 " + esc(it.artist) + "</small>" : "";
  var notes = it.notes ? "<small>" + esc(it.notes) + "</small>" : "";
  var statusSelect = "<select class=\"filter-select\" data-music-status=\"" + esc(it.id) + "\" aria-label=\"Estado de " + esc(it.title) + "\">" +
    statusesFor(it.kind).map(function (s) {
      return "<option value=\"" + esc(s) + "\"" + (s === it.status ? " selected" : "") + ">" + esc(s) + "</option>";
    }).join("") + "</select>";
  return "<div class=\"item\"><div class=\"item-main\">" +
    "<b>" + esc(icon) + " " + esc(it.title) + "</b>" + stickerBadge(it.sticker) +
    artist +
    "<small><span class=\"pill\">" + esc(it.kind) + "</span> " + esc(starsText(it.rating)) + "</small>" +
    notes +
    "<div class=\"toolbar\" style=\"margin-top:8px\">" + statusSelect + "</div>" +
    "<div class=\"toolbar star-row\" style=\"margin-top:8px\" role=\"group\" aria-label=\"Valoración de " + esc(it.title) + "\">" + starButtons(it.rating, it.id) + "</div>" +
    "</div><div class=\"toolbar\" style=\"flex-direction:column;align-items:stretch\">" +
    "<button type=\"button\" class=\"btn secondary\" data-music-edit=\"" + esc(it.id) + "\" aria-label=\"Editar " + esc(it.title) + "\">Editar</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-music-delete=\"" + esc(it.id) + "\" aria-label=\"Eliminar " + esc(it.title) + "\">Eliminar</button>" +
    "</div></div>";
}

function render() {
  if (!rootEl) return;
  var d = state.draft;
  var editing = !!state.editingId;
  var filtered = filterMusic(state.items, { kind: state.filterKind, status: state.filterStatus });
  var sorted = filtered.slice().reverse();

  var html = "";
  html += "<div class=\"section-head\"><div><h2>Mi música</h2><p>Tus discos, artistas y listas favoritas</p></div></div>";
  html += statsHtml();

  html += "<section class=\"card\"><h3>🎵 Discos, artistas y listas</h3>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"musicTitle\">Título</label>" +
    "<input id=\"musicTitle\" type=\"text\" maxlength=\"200\" autocomplete=\"off\" value=\"" + esc(d.title) + "\" placeholder=\"Ejemplo: Abbey Road\"></div>" +
    "<div class=\"field\"><label for=\"musicArtist\">Artista (opcional)</label>" +
    "<input id=\"musicArtist\" type=\"text\" maxlength=\"200\" autocomplete=\"off\" value=\"" + esc(d.artist) + "\" placeholder=\"Ejemplo: The Beatles\"></div>" +
    "<div class=\"field\"><label for=\"musicKind\">Tipo</label>" +
    "<select id=\"musicKind\">" + KINDS.map(function (k) {
      return "<option value=\"" + esc(k) + "\"" + (k === d.kind ? " selected" : "") + ">" + esc(k) + "</option>";
    }).join("") + "</select></div>" +
    "<div class=\"field\"><label for=\"musicStatus\">Estado</label>" +
    "<select id=\"musicStatus\">" + statusesFor(d.kind).map(function (s) {
      return "<option value=\"" + esc(s) + "\"" + (s === d.status ? " selected" : "") + ">" + esc(s) + "</option>";
    }).join("") + "</select></div>" +
    "<div class=\"field\"><label>Valoración</label><div class=\"toolbar star-row\" role=\"group\" aria-label=\"Valoración inicial\">" +
    starButtons(d.rating, "new") + "</div></div>" +
    "<div class=\"field\"><label>Pegatina</label>" + stickerFieldHtml() + "</div>" +
    "<div class=\"field full\"><label for=\"musicNotes\">Notas (opcional)</label>" +
    "<textarea id=\"musicNotes\" maxlength=\"500\" placeholder=\"Qué te gusta, dónde lo escuchaste, con quién…\">" + esc(d.notes) + "</textarea></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-music-action=\"save\">" + (editing ? "Guardar cambios" : "Añadir a mi música") + "</button>" +
    (editing ? "<button type=\"button\" class=\"btn secondary\" data-music-action=\"cancel-edit\">Cancelar edición</button>" : "") + "</div>" +
    "<p class=\"muted\">Nada se guarda solo: rellena el formulario y pulsa «" + (editing ? "Guardar cambios" : "Añadir a mi música") + "». La valoración y la pegatina son opcionales.</p>" +
    "<div class=\"toolbar\" style=\"margin-top:14px\">" +
    "<select class=\"filter-select\" id=\"musicFilterKind\" aria-label=\"Filtrar por tipo\">" + kindOptions(state.filterKind) + "</select>" +
    "<select class=\"filter-select\" id=\"musicFilterStatus\" aria-label=\"Filtrar por estado\">" + statusOptions(state.filterStatus) + "</select>" +
    "</div>" +
    (sorted.length
      ? "<div class=\"list\" style=\"margin-top:12px\">" + sorted.map(musicItemHtml).join("") + "</div>"
      : "<div class=\"empty\" style=\"margin-top:12px\"><b>Sin nada en tu música todavía</b>" +
        (state.items.length ? "Ningún título coincide con ese filtro. Prueba con otro filtro." : "Añade tu primer disco, artista o lista con el formulario de arriba.") + "</div>") +
    "</section>";

  html += "<section class=\"card\"><h3>Privacidad</h3>" +
    "<p class=\"muted\">Todo lo que anotes aquí se guarda solo en este dispositivo, cifrado como el resto de tus datos. Nada se envía a ningún servidor: este módulo no se conecta con Spotify ni con ningún servicio y no reproduce música.</p></section>";

  rootEl.innerHTML = html;
}

/* ---------- Acciones ---------- */

/* Guardar el formulario: añade un elemento nuevo o actualiza el que se
   está editando. Nada se guarda hasta pulsar el botón. */
function saveDraft() {
  var title = String(state.draft.title || "").trim();
  if (!title) { toast("Escribe el título antes de guardarlo."); return; }
  if (!isKind(state.draft.kind)) { toast("Elige si es un disco, un artista o una lista."); return; }
  var validStatuses = statusesFor(state.draft.kind);
  var status = validStatuses.indexOf(state.draft.status) >= 0 ? state.draft.status : validStatuses[0];
  var rating = state.draft.rating === "" ? "" : Number(state.draft.rating);
  if (state.draft.rating !== "" && (!Number.isFinite(rating) || rating < 1 || rating > 5)) {
    toast("La valoración tiene que ser de 1 a 5 estrellas.");
    return;
  }
  var sticker = isSticker(state.draft.sticker) ? state.draft.sticker : "";
  var artist = String(state.draft.artist || "").trim().slice(0, 200);
  var notes = String(state.draft.notes || "").trim().slice(0, 500);
  var editingId = state.editingId;
  var existing = null;
  if (editingId) {
    (state.items || []).forEach(function (it) { if (it.id === editingId) existing = it; });
    if (!existing) { toast("Ese elemento ya no está en tu música."); state.editingId = ""; state.draft = emptyDraft(); render(); return; }
  }
  var dates = musicDates(existing || {}, status, todayIso());
  var item = {
    id: editingId || newId("mus"),
    title: title.slice(0, 200),
    artist: artist,
    kind: state.draft.kind,
    status: status,
    rating: rating === "" ? "" : rating,
    sticker: sticker,
    notes: notes,
    createdAt: dates.createdAt,
    finishedDate: dates.finishedDate
  };
  var list = editingId
    ? (state.items || []).map(function (it) { return it.id === editingId ? item : it; })
    : (state.items || []).slice().concat([item]);
  saveItems(list).then(function () {
    state.editingId = "";
    state.draft = emptyDraft();
    toast(editingId ? "«" + item.title + "» actualizado en tu música." : "«" + item.title + "» añadido a tu música.");
    render();
  }).catch(function (err) {
    toast("No se ha podido guardar «" + item.title + "»: " + ((err && err.message) || "error al guardar."));
  });
}

function startEdit(id) {
  var found = null;
  (state.items || []).forEach(function (it) { if (it.id === id) found = it; });
  if (!found) { toast("Ese elemento ya no está en tu música."); return; }
  state.editingId = id;
  state.draft = {
    title: found.title || "",
    artist: found.artist || "",
    kind: isKind(found.kind) ? found.kind : "Disco",
    status: isStatus(found.status) ? found.status : "Quiero escuchar",
    rating: found.rating == null ? "" : found.rating,
    sticker: isSticker(found.sticker) ? found.sticker : "",
    notes: found.notes || ""
  };
  render();
  var titleInput = rootEl && rootEl.querySelector ? rootEl.querySelector("#musicTitle") : null;
  if (titleInput && titleInput.focus) { try { titleInput.focus(); } catch (e) { /* el foco es un detalle; nunca bloquea la edición */ } }
}

function cancelEdit() {
  state.editingId = "";
  state.draft = emptyDraft();
  render();
}

function deleteItem(id) {
  var item = null;
  (state.items || []).forEach(function (it) { if (it.id === id) item = it; });
  if (!item) { toast("Ese elemento ya no está en tu música."); return; }
  (async function () {
    var ok = api.confirm ? await api.confirm("¿Eliminar «" + item.title + "» de tu música?", "Eliminar de Mi música") : true;
    if (!ok) return;
    try {
      await saveItems((state.items || []).filter(function (it) { return it.id !== id; }));
      if (state.editingId === id) { state.editingId = ""; state.draft = emptyDraft(); }
      toast("«" + item.title + "» eliminado de tu música.");
      render();
    } catch (err) {
      toast("No se ha podido eliminar «" + item.title + "»: " + ((err && err.message) || "error al guardar."));
    }
  })();
}

function setRating(id, value) {
  var rating = Number(value);
  if (value !== 0 && (!Number.isFinite(rating) || rating < 1 || rating > 5)) {
    toast("La valoración tiene que ser de 1 a 5 estrellas.");
    return;
  }
  if (id === "new") {
    state.draft.rating = value === 0 ? "" : rating;
    render();
    return;
  }
  var found = null;
  (state.items || []).forEach(function (it) { if (it.id === id) found = it; });
  if (!found) { toast("Ese elemento ya no está en tu música."); return; }
  var list = (state.items || []).map(function (it) {
    return it.id === id ? { id: it.id, title: it.title, artist: it.artist || "", kind: it.kind, status: it.status, rating: value === 0 ? "" : rating,
      sticker: it.sticker || "", notes: it.notes || "", createdAt: it.createdAt || "", finishedDate: it.finishedDate || "" } : it;
  });
  saveItems(list).then(function () {
    toast(value === 0 ? "Valoración quitada de «" + found.title + "»." : "«" + found.title + "» valorado con " + rating + " de 5 estrellas.");
    render();
  }).catch(function (err) {
    toast("No se ha podido guardar la valoración: " + ((err && err.message) || "error al guardar."));
  });
}

function setStatus(id, status) {
  var found = null;
  (state.items || []).forEach(function (it) { if (it.id === id) found = it; });
  if (!found) { toast("Ese elemento ya no está en tu música."); return; }
  if (statusesFor(found.kind).indexOf(status) < 0) {
    toast("Ese estado no vale para ese tipo.");
    render();
    return;
  }
  var list = (state.items || []).map(function (it) {
    if (it.id !== id) return it;
    var dates = musicDates(it, status, todayIso());
    return { id: it.id, title: it.title, artist: it.artist || "", kind: it.kind, status: status, rating: it.rating, sticker: it.sticker || "",
      notes: it.notes || "", createdAt: dates.createdAt, finishedDate: dates.finishedDate };
  });
  saveItems(list).then(function () {
    toast("«" + found.title + "» ahora está como «" + status + "».");
    render();
  }).catch(function (err) {
    toast("No se ha podido guardar el estado: " + ((err && err.message) || "error al guardar."));
  });
}

/* ---------- Eventos ---------- */
function onInput(e) {
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "musicTitle") state.draft.title = t.value;
  else if (t.id === "musicArtist") state.draft.artist = t.value;
  else if (t.id === "musicNotes") state.draft.notes = t.value;
}

function onChange(e) {
  var t = e.target;
  if (!t) return;
  if (t.id === "musicKind") {
    state.draft.kind = t.value;
    var valid = statusesFor(t.value);
    if (valid.indexOf(state.draft.status) < 0) state.draft.status = valid[0];
    render();
    return;
  }
  if (t.id === "musicStatus") { state.draft.status = t.value; return; }
  if (t.id === "musicSticker") { state.draft.sticker = t.value; return; }
  if (t.name === "musicSticker") { state.draft.sticker = t.value; return; }
  if (t.id === "musicFilterKind") { state.filterKind = t.value; render(); return; }
  if (t.id === "musicFilterStatus") { state.filterStatus = t.value; render(); return; }
  var statusId = t.getAttribute && t.getAttribute("data-music-status");
  if (statusId) setStatus(statusId, t.value);
}

function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-music-action],[data-music-star],[data-music-delete],[data-music-edit]") : null;
  if (!t) return;
  var action = t.getAttribute("data-music-action");
  if (action === "save") { saveDraft(); return; }
  if (action === "cancel-edit") { cancelEdit(); return; }
  var star = t.getAttribute("data-music-star");
  if (star) {
    var parts = star.split(":");
    setRating(parts[0], Number(parts[1]));
    return;
  }
  var editId = t.getAttribute("data-music-edit");
  if (editId) { startEdit(editId); return; }
  var delId = t.getAttribute("data-music-delete");
  if (delId) deleteItem(delId);
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("music-root");
  state.items = Array.isArray(api.musicItems) ? api.musicItems.slice() : [];
  state.filterKind = "Todos";
  state.filterStatus = "Todos";
  state.editingId = "";
  state.draft = emptyDraft();
  if (!rootEl._musicBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl._musicBound = true;
  }
  render();
}

window.MiDiaMusic = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  musicStats: musicStats,
  filterMusic: filterMusic,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { KINDS: KINDS, STATUSES: STATUSES, STICKERS: STICKERS, statusesFor: statusesFor, starsText: starsText, isFinishedStatus: isFinishedStatus, musicDates: musicDates, isSticker: isSticker }
});

})();
