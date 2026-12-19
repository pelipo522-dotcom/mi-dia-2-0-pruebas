/* Mi Todo — Módulo Cine, series y libros.
   Lleva la cuenta de las películas, series y libros que quieres ver o leer,
   los que estás viendo o leyendo y los que ya has visto o leído, con una
   valoración de 1 a 5 estrellas y notas personales. También registra las
   visitas al cine: la fecha en que fuiste y la película que viste.
   Privacidad (LOPD): todo se guarda cifrado en este dispositivo (IndexedDB,
   como el resto de módulos) y se borra con el diálogo de confirmación
   propio de la app. No se envía ningún dato a ningún servidor: el módulo
   no hace ninguna petición de red y funciona sin conexión. */
(function () {
"use strict";

var VERSION = 1;

var KINDS = ["Película", "Serie", "Libro"];
var STATUSES = ["Quiero ver", "Viendo", "Visto", "Leído"];
var KIND_ICONS = { "Película": "🎬", "Serie": "📺", "Libro": "📖" };

/* Estados válidos según el tipo: "Leído" es para libros y "Visto" para
   películas y series; "Quiero ver" y "Viendo" valen para los tres. */
function statusesFor(kind) {
  if (kind === "Libro") return ["Quiero ver", "Viendo", "Leído"];
  return ["Quiero ver", "Viendo", "Visto"];
}

/* "Visto" (películas y series) y "Leído" (libros) son los estados
   terminados: a partir de ahí el elemento cuenta en "Tu año en Mi Todo". */
function isFinishedStatus(status) {
  return status === "Visto" || status === "Leído";
}

/* Fechas que acompañan a un elemento de Cine, series y libros:
   createdAt se sella al crear; finishedDate se sella cuando el estado
   pasa a terminado y se borra si vuelve a un estado pendiente, para que
   "Tu año en Mi Todo" cuente el elemento en el año en que se terminó y
   no en el año en que se apuntó. */
function mediaDates(item, status, today) {
  var created = (item && item.createdAt) || today;
  var finished = isFinishedStatus(status) ? ((item && item.finishedDate) || today) : "";
  return { createdAt: created, finishedDate: finished };
}

function isKind(v) { return KINDS.indexOf(v) >= 0; }
function isStatus(v) { return STATUSES.indexOf(v) >= 0; }

/* ---------- Funciones puras ---------- */

/* Estadísticas de la lista: totales por tipo y por estado, cuántos tienen
   valoración y la valoración media (null si no hay ninguna valorada). */
function mediaStats(items) {
  var list = Array.isArray(items) ? items : [];
  var byKind = { "Película": 0, "Serie": 0, "Libro": 0 };
  var byStatus = { "Quiero ver": 0, "Viendo": 0, "Visto": 0, "Leído": 0 };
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
function filterMedia(items, criteria) {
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
  visits: [],
  filterKind: "Todos",
  filterStatus: "Todos",
  draft: { title: "", kind: "Película", status: "Quiero ver", rating: "", notes: "" },
  visitDraft: { date: "", movie: "" }
};

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtDate(iso) {
  if (api.dateText && iso) return api.dateText(iso);
  return String(iso || "").slice(0, 10);
}
function toast(msg) {
  if (api.toast) { try { api.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ } }
}

function saveItems(list) {
  state.items = list;
  if (api.onMediaItems) return Promise.resolve().then(function () { return api.onMediaItems(list.slice()); });
  return Promise.resolve();
}
function saveVisits(list) {
  state.visits = list;
  if (api.onCinemaVisits) return Promise.resolve().then(function () { return api.onCinemaVisits(list.slice()); });
  return Promise.resolve();
}

function statsHtml() {
  var s = mediaStats(state.items);
  var avg = s.avgRating == null ? "—" : String(s.avgRating).replace(".", ",") + " ★";
  return "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">🎬</span><small>En tu lista</small><strong>" + s.total + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">📺</span><small>Series</small><strong>" + s.byKind["Serie"] + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">📖</span><small>Libros</small><strong>" + s.byKind["Libro"] + "</strong></div>" +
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
    html += "<button type=\"button\" class=\"btn " + (Number(current) === i ? "primary" : "secondary") +
      "\" data-media-star=\"" + esc(id) + ":" + i + "\" aria-pressed=\"" + (Number(current) === i) + "\" aria-label=\"Valorar con " + i + " de 5 estrellas\">" +
      (i <= Number(current || 0) ? "★" : "☆") + "</button>";
  }
  html += "<button type=\"button\" class=\"btn secondary\" data-media-star=\"" + esc(id) + ":0\" aria-label=\"Quitar la valoración\">Sin valorar</button>";
  return html;
}

function mediaItemHtml(it) {
  var icon = KIND_ICONS[it.kind] || "🎬";
  var notes = it.notes ? "<small>" + esc(it.notes) + "</small>" : "";
  var statusSelect = "<select data-media-status=\"" + esc(it.id) + "\" aria-label=\"Estado de " + esc(it.title) + "\">" +
    statusesFor(it.kind).map(function (s) {
      return "<option value=\"" + esc(s) + "\"" + (s === it.status ? " selected" : "") + ">" + esc(s) + "</option>";
    }).join("") + "</select>";
  return "<div class=\"item\"><div class=\"item-main\">" +
    "<b>" + esc(icon) + " " + esc(it.title) + "</b>" +
    "<small><span class=\"pill\">" + esc(it.kind) + "</span> " + esc(starsText(it.rating)) + "</small>" +
    notes +
    "<div class=\"toolbar\" style=\"margin-top:8px\">" + statusSelect + "</div>" +
    "<div class=\"toolbar\" style=\"margin-top:8px\" role=\"group\" aria-label=\"Valoración de " + esc(it.title) + "\">" + starButtons(it.rating, it.id) + "</div>" +
    "</div><button type=\"button\" class=\"btn secondary\" data-media-delete=\"" + esc(it.id) + "\" aria-label=\"Eliminar " + esc(it.title) + "\">Eliminar</button></div>";
}

function visitHtml(v) {
  return "<div class=\"item\"><div class=\"item-main\">" +
    "<b>🎟️ Fui al cine el " + esc(fmtDate(v.date)) + " y vi «" + esc(v.movie) + "»</b>" +
    "<small>" + esc(fmtDate(v.date)) + "</small>" +
    "</div><button type=\"button\" class=\"btn secondary\" data-media-visit-delete=\"" + esc(v.id) + "\" aria-label=\"Eliminar esta visita al cine\">Eliminar</button></div>";
}

function render() {
  if (!rootEl) return;
  var d = state.draft;
  var v = state.visitDraft;
  var filtered = filterMedia(state.items, { kind: state.filterKind, status: state.filterStatus });
  var sorted = filtered.slice().reverse();
  var visits = (state.visits || []).slice().sort(function (a, b) {
    return String(b.date || "").localeCompare(String(a.date || ""));
  });

  var html = "";
  html += "<div class=\"section-head\"><div><h2>Cine, series y libros</h2><p>Tus películas, series y libros, y tus visitas al cine</p></div></div>";
  html += statsHtml();

  html += "<section class=\"card\"><h3>🎬 Películas, series y libros</h3>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"mediaTitle\">Título</label>" +
    "<input id=\"mediaTitle\" type=\"text\" maxlength=\"200\" autocomplete=\"off\" value=\"" + esc(d.title) + "\" placeholder=\"Ejemplo: El padrino\"></div>" +
    "<div class=\"field\"><label for=\"mediaKind\">Tipo</label>" +
    "<select id=\"mediaKind\">" + KINDS.map(function (k) {
      return "<option value=\"" + esc(k) + "\"" + (k === d.kind ? " selected" : "") + ">" + esc(k) + "</option>";
    }).join("") + "</select></div>" +
    "<div class=\"field\"><label for=\"mediaStatus\">Estado</label>" +
    "<select id=\"mediaStatus\">" + statusesFor(d.kind).map(function (s) {
      return "<option value=\"" + esc(s) + "\"" + (s === d.status ? " selected" : "") + ">" + esc(s) + "</option>";
    }).join("") + "</select></div>" +
    "<div class=\"field\"><label>Valoración</label><div class=\"toolbar\" role=\"group\" aria-label=\"Valoración inicial\">" +
    starButtons(d.rating, "new") + "</div></div>" +
    "<div class=\"field full\"><label for=\"mediaNotes\">Notas (opcional)</label>" +
    "<textarea id=\"mediaNotes\" maxlength=\"500\" placeholder=\"Qué te pareció, dónde la viste, con quién…\">" + esc(d.notes) + "</textarea></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-media-action=\"add\">Añadir a mi lista</button></div>" +
    "<p class=\"muted\">La valoración es opcional: puedes añadir algo sin valorar y ponerle estrellas después, desde la lista.</p>" +
    "<div class=\"toolbar\" style=\"margin-top:14px\">" +
    "<select id=\"mediaFilterKind\" aria-label=\"Filtrar por tipo\">" + kindOptions(state.filterKind) + "</select>" +
    "<select id=\"mediaFilterStatus\" aria-label=\"Filtrar por estado\">" + statusOptions(state.filterStatus) + "</select>" +
    "</div>" +
    (sorted.length
      ? "<div class=\"list\" style=\"margin-top:12px\">" + sorted.map(mediaItemHtml).join("") + "</div>"
      : "<div class=\"empty\" style=\"margin-top:12px\"><b>Sin nada en la lista todavía</b>" +
        (state.items.length ? "Ningún título coincide con ese filtro. Prueba con otro filtro." : "Añade tu primera película, serie o libro con el formulario de arriba.") + "</div>") +
    "</section>";

  html += "<section class=\"card\"><h3>🎟️ Visitas al cine</h3>" +
    "<p class=\"muted\">Registra cada vez que vas al cine: la fecha y la película que viste.</p>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"mediaVisitDate\">Fecha de la visita</label>" +
    "<input id=\"mediaVisitDate\" type=\"date\" value=\"" + esc(v.date || todayIso()) + "\"></div>" +
    "<div class=\"field\"><label for=\"mediaVisitMovie\">Película que viste</label>" +
    "<input id=\"mediaVisitMovie\" type=\"text\" maxlength=\"200\" autocomplete=\"off\" value=\"" + esc(v.movie) + "\" placeholder=\"Ejemplo: Avatar: Fuego y ceniza\"></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-media-action=\"add-visit\">Registrar la visita</button></div>" +
    (visits.length
      ? "<div class=\"list\" style=\"margin-top:12px\">" + visits.map(visitHtml).join("") + "</div>"
      : "<div class=\"empty\" style=\"margin-top:12px\"><b>Sin visitas al cine registradas</b>Cuando vayas al cine, anota aquí la fecha y la película.</div>") +
    "</section>";

  html += "<section class=\"card\"><h3>Privacidad</h3>" +
    "<p class=\"muted\">Todo lo que anotes aquí se guarda solo en este dispositivo, cifrado como el resto de tus datos. Nada se envía a ningún servidor.</p></section>";

  rootEl.innerHTML = html;
}

/* ---------- Acciones ---------- */
function addItem() {
  var title = String(state.draft.title || "").trim();
  if (!title) { toast("Escribe el título antes de añadirlo."); return; }
  if (!isKind(state.draft.kind)) { toast("Elige si es una película, una serie o un libro."); return; }
  var validStatuses = statusesFor(state.draft.kind);
  var status = validStatuses.indexOf(state.draft.status) >= 0 ? state.draft.status : validStatuses[0];
  var rating = state.draft.rating === "" ? "" : Number(state.draft.rating);
  if (state.draft.rating !== "" && (!Number.isFinite(rating) || rating < 1 || rating > 5)) {
    toast("La valoración tiene que ser de 1 a 5 estrellas.");
    return;
  }
  var dates = mediaDates({}, status, todayIso());
  var item = {
    id: newId("med"),
    title: title.slice(0, 200),
    kind: state.draft.kind,
    status: status,
    rating: rating === "" ? "" : rating,
    notes: String(state.draft.notes || "").trim().slice(0, 500),
    createdAt: dates.createdAt,
    finishedDate: dates.finishedDate
  };
  var list = (state.items || []).slice();
  list.push(item);
  saveItems(list).then(function () {
    state.draft = { title: "", kind: "Película", status: "Quiero ver", rating: "", notes: "" };
    toast("«" + item.title + "» añadido a tu lista.");
    render();
  }).catch(function (err) {
    toast("No se ha podido guardar «" + item.title + "»: " + ((err && err.message) || "error al guardar."));
  });
}

function addVisit() {
  var date = String(state.visitDraft.date || todayIso()).slice(0, 10);
  var movie = String(state.visitDraft.movie || "").trim();
  if (!movie) { toast("Escribe la película que viste en el cine."); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast("La fecha de la visita no es válida."); return; }
  var visit = { id: newId("cin"), date: date, movie: movie.slice(0, 200) };
  var list = (state.visits || []).slice();
  list.push(visit);
  saveVisits(list).then(function () {
    state.visitDraft = { date: "", movie: "" };
    toast("Visita al cine registrada: " + fmtDate(date) + " · «" + visit.movie + "».");
    render();
  }).catch(function (err) {
    toast("No se ha podido guardar la visita al cine: " + ((err && err.message) || "error al guardar."));
  });
}

function deleteItem(id) {
  var item = null;
  (state.items || []).forEach(function (it) { if (it.id === id) item = it; });
  if (!item) { toast("Ese título ya no está en la lista."); return; }
  (async function () {
    var ok = api.confirm ? await api.confirm("¿Eliminar «" + item.title + "» de tu lista?", "Eliminar de Cine, series y libros") : true;
    if (!ok) return;
    try {
      await saveItems((state.items || []).filter(function (it) { return it.id !== id; }));
      toast("«" + item.title + "» eliminado de tu lista.");
      render();
    } catch (err) {
      toast("No se ha podido eliminar «" + item.title + "»: " + ((err && err.message) || "error al guardar."));
    }
  })();
}

function deleteVisit(id) {
  var visit = null;
  (state.visits || []).forEach(function (v) { if (v.id === id) visit = v; });
  if (!visit) { toast("Esa visita al cine ya no está registrada."); return; }
  (async function () {
    var ok = api.confirm ? await api.confirm("¿Eliminar la visita al cine del " + fmtDate(visit.date) + " («" + visit.movie + "»)?", "Eliminar visita al cine") : true;
    if (!ok) return;
    try {
      await saveVisits((state.visits || []).filter(function (v) { return v.id !== id; }));
      toast("Visita al cine eliminada.");
      render();
    } catch (err) {
      toast("No se ha podido eliminar la visita al cine: " + ((err && err.message) || "error al guardar."));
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
  if (!found) { toast("Ese título ya no está en la lista."); return; }
  var list = (state.items || []).map(function (it) {
    return it.id === id ? { id: it.id, title: it.title, kind: it.kind, status: it.status, rating: value === 0 ? "" : rating, notes: it.notes,
      createdAt: it.createdAt || "", finishedDate: it.finishedDate || "" } : it;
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
  if (!found) { toast("Ese título ya no está en la lista."); return; }
  if (statusesFor(found.kind).indexOf(status) < 0) {
    toast("Ese estado no vale para " + (found.kind === "Libro" ? "un libro" : found.kind === "Serie" ? "una serie" : "una película") + ".");
    render();
    return;
  }
  var list = (state.items || []).map(function (it) {
    if (it.id !== id) return it;
    var dates = mediaDates(it, status, todayIso());
    return { id: it.id, title: it.title, kind: it.kind, status: status, rating: it.rating, notes: it.notes,
      createdAt: dates.createdAt, finishedDate: dates.finishedDate };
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
  if (t.id === "mediaTitle") state.draft.title = t.value;
  else if (t.id === "mediaNotes") state.draft.notes = t.value;
  else if (t.id === "mediaVisitMovie") state.visitDraft.movie = t.value;
  else if (t.id === "mediaVisitDate") state.visitDraft.date = t.value;
}

function onChange(e) {
  var t = e.target;
  if (!t) return;
  if (t.id === "mediaKind") {
    state.draft.kind = t.value;
    var valid = statusesFor(t.value);
    if (valid.indexOf(state.draft.status) < 0) state.draft.status = valid[0];
    render();
    return;
  }
  if (t.id === "mediaStatus") { state.draft.status = t.value; return; }
  if (t.id === "mediaFilterKind") { state.filterKind = t.value; render(); return; }
  if (t.id === "mediaFilterStatus") { state.filterStatus = t.value; render(); return; }
  var statusId = t.getAttribute && t.getAttribute("data-media-status");
  if (statusId) setStatus(statusId, t.value);
}

function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-media-action],[data-media-star],[data-media-delete],[data-media-visit-delete]") : null;
  if (!t) return;
  var action = t.getAttribute("data-media-action");
  if (action === "add") { addItem(); return; }
  if (action === "add-visit") { addVisit(); return; }
  var star = t.getAttribute("data-media-star");
  if (star) {
    var parts = star.split(":");
    setRating(parts[0], Number(parts[1]));
    return;
  }
  var delId = t.getAttribute("data-media-delete");
  if (delId) { deleteItem(delId); return; }
  var visitDelId = t.getAttribute("data-media-visit-delete");
  if (visitDelId) deleteVisit(visitDelId);
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("media-root");
  state.items = Array.isArray(api.mediaItems) ? api.mediaItems.slice() : [];
  state.visits = Array.isArray(api.cinemaVisits) ? api.cinemaVisits.slice() : [];
  state.filterKind = "Todos";
  state.filterStatus = "Todos";
  state.draft = { title: "", kind: "Película", status: "Quiero ver", rating: "", notes: "" };
  state.visitDraft = { date: "", movie: "" };
  if (!rootEl._mediaBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl._mediaBound = true;
  }
  render();
}

window.MiDiaMedia = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  mediaStats: mediaStats,
  filterMedia: filterMedia,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { KINDS: KINDS, STATUSES: STATUSES, statusesFor: statusesFor, starsText: starsText, isFinishedStatus: isFinishedStatus, mediaDates: mediaDates }
});

})();
