/* Mi Todo — Módulo Cine, series y libros.
   Lleva la cuenta de las películas, series y libros que quieres ver o leer,
   los que estás viendo o leyendo y los que ya has visto o leído, con una
   valoración de 1 a 5 estrellas y notas personales. También registra las
   visitas al cine: la fecha en que fuiste, la película que viste y,
   opcionalmente, en qué cine la viste (campo «Cine», test.107).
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

/* ---------- Visitas al cine: campo «Cine» (test.107) ---------- */

/* Longitud máxima del nombre del cine, igual en el desplegable libre
   (maxlength) y al guardar. */
var MAX_CINEMA = 120;

/* Clave de comparación sin tildes ni mayúsculas, para no duplicar el
   mismo cine en el desplegable («Cines Ficticios» / «cines ficticios»). */
function cinemaKey(v) {
  return String(v == null ? "" : v).trim().replace(/\s+/g, " ")
    .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/* El cine de una visita ("" si no tiene). Las visitas antiguas, de antes
   de existir el campo, no traen «cinema»: se muestran sin cine, sin
   inventar ninguno, y se les puede añadir al editarlas. */
function cinemaOf(visit) {
  if (!visit) return "";
  var v = visit.cinema;
  if (typeof v !== "string" && typeof v !== "number") return "";
  var t = String(v).trim();
  return t === "__otro__" ? "" : t;
}

/* Cines ya usados en visitas anteriores, sin duplicados (sin distinguir
   tildes ni mayúsculas; se conserva la primera forma escrita) y en
   orden alfabético, para el desplegable combinado del formulario. */
function usedCinemas(visits) {
  var seen = {};
  var out = [];
  (Array.isArray(visits) ? visits : []).forEach(function (v) {
    var name = cinemaOf(v);
    if (!name || seen[cinemaKey(name)]) return;
    seen[cinemaKey(name)] = true;
    out.push(name);
  });
  out.sort(function (a, b) { return a.localeCompare(b, "es"); });
  return out;
}

/* Opciones del desplegable «Cine»: los ya usados más el valor actual al
   editar (aunque ya no esté en ninguna visita), sin duplicados. La
   opción «✏️ Otro… (escribir)» la añade el formulario al final, igual
   que en los desplegables combinados de test.104. */
function cinemaOptions(visits, current) {
  var out = usedCinemas(visits);
  var cur = String(current == null ? "" : current).trim();
  if (cur && cur !== "__otro__" &&
      !out.some(function (n) { return cinemaKey(n) === cinemaKey(cur); })) {
    out.push(cur);
    out.sort(function (a, b) { return a.localeCompare(b, "es"); });
  }
  return out;
}

/* Filtra las visitas por cine: "Todos" (o nada) no filtra;
   "__sin_cine__" deja solo las que no tienen cine indicado (las
   antiguas, por ejemplo); cualquier otro valor compara sin tildes ni
   mayúsculas. No modifica la lista. */
function filterVisits(visits, cinemaFilter) {
  var list = Array.isArray(visits) ? visits : [];
  var f = String(cinemaFilter == null ? "" : cinemaFilter).trim();
  if (!f || f === "Todos") return list.slice();
  if (f === "__sin_cine__") return list.filter(function (v) { return !cinemaOf(v); });
  return list.filter(function (v) { return cinemaKey(cinemaOf(v)) === cinemaKey(f); });
}

/* Registro de visita listo para guardar desde el borrador del
   formulario. El cine es opcional: si queda vacío no se añade el campo
   «cinema», así las visitas sin cine quedan como las antiguas. */
function makeVisit(draft, id) {
  var d = draft || {};
  var visit = {
    id: id,
    date: String(d.date || "").slice(0, 10),
    movie: String(d.movie || "").trim().slice(0, 200)
  };
  var cinema = String(d.cinema == null ? "" : d.cinema).trim().slice(0, MAX_CINEMA);
  if (cinema && cinema !== "__otro__") visit.cinema = cinema;
  return visit;
}

/* Aplica la edición a una visita existente conservando cualquier otro
   campo que ya trajera el registro (compatibilidad con copias y
   versiones anteriores). Si el cine queda vacío, el campo se retira. */
function updateVisit(visit, draft) {
  var out = {};
  Object.keys(visit || {}).forEach(function (k) { out[k] = visit[k]; });
  var fields = makeVisit(draft, out.id);
  out.date = fields.date;
  out.movie = fields.movie;
  if (fields.cinema) out.cinema = fields.cinema;
  else delete out.cinema;
  return out;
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
  /* visitDraft.cinema: cine elegido o escrito (opcional, puede ser "");
     cinemaCustom: true cuando se eligió «✏️ Otro…» y el desplegable se
     sustituyó por el campo de texto libre. editingVisitId: visita que
     se está editando en el formulario ("" = visita nueva). */
  visitDraft: { date: "", movie: "", cinema: "", cinemaCustom: false },
  editingVisitId: "",
  filterCinema: "Todos"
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
    html += "<button type=\"button\" class=\"btn star-btn " + (Number(current) === i ? "primary" : "secondary") +
      "\" data-media-star=\"" + esc(id) + ":" + i + "\" aria-pressed=\"" + (Number(current) === i) + "\" aria-label=\"Valorar con " + i + " de 5 estrellas\">" +
      (i <= Number(current || 0) ? "★" : "☆") + "</button>";
  }
  html += "<button type=\"button\" class=\"btn secondary\" data-media-star=\"" + esc(id) + ":0\" aria-label=\"Quitar la valoración\">Sin valorar</button>";
  return html;
}

function mediaItemHtml(it) {
  var icon = KIND_ICONS[it.kind] || "🎬";
  var notes = it.notes ? "<small>" + esc(it.notes) + "</small>" : "";
  var statusSelect = "<select class=\"filter-select\" data-media-status=\"" + esc(it.id) + "\" aria-label=\"Estado de " + esc(it.title) + "\">" +
    statusesFor(it.kind).map(function (s) {
      return "<option value=\"" + esc(s) + "\"" + (s === it.status ? " selected" : "") + ">" + esc(s) + "</option>";
    }).join("") + "</select>";
  return "<div class=\"item\"><div class=\"item-main\">" +
    "<b>" + esc(icon) + " " + esc(it.title) + "</b>" +
    "<small><span class=\"pill\">" + esc(it.kind) + "</span> " + esc(starsText(it.rating)) + "</small>" +
    notes +
    "<div class=\"toolbar\" style=\"margin-top:8px\">" + statusSelect + "</div>" +
    "<div class=\"toolbar star-row\" style=\"margin-top:8px\" role=\"group\" aria-label=\"Valoración de " + esc(it.title) + "\">" + starButtons(it.rating, it.id) + "</div>" +
    "</div><button type=\"button\" class=\"btn secondary\" data-media-delete=\"" + esc(it.id) + "\" aria-label=\"Eliminar " + esc(it.title) + "\">Eliminar</button></div>";
}

/* Campo «Cine (opcional)» del formulario de visita: desplegable
   combinado con los cines ya usados en visitas anteriores más
   «✏️ Otro… (escribir)», patrón de test.104 adaptado a este módulo.
   Al elegir «Otro…» el desplegable se sustituye por un campo de texto
   libre con el mismo id (ver onChange) y un botón para volver a la
   lista. Todo dentro de .field, así que hereda los objetivos de 44 px
   y la letra de 16 px en el iPhone de styles.css. */
function cinemaFieldHtml() {
  var d = state.visitDraft;
  if (d.cinemaCustom) {
    return "<div class=\"field\"><label for=\"mediaVisitCinema\">Cine (opcional)</label>" +
      "<input id=\"mediaVisitCinema\" type=\"text\" maxlength=\"" + MAX_CINEMA + "\" autocomplete=\"off\" value=\"" + esc(d.cinema) + "\" placeholder=\"Ejemplo: Cines Ficticios del Centro\">" +
      "<button type=\"button\" class=\"btn secondary\" data-media-action=\"cinema-list\">Elegir de la lista</button></div>";
  }
  var cur = String(d.cinema || "").trim();
  var opts = cinemaOptions(state.visits, cur).map(function (name) {
    return "<option value=\"" + esc(name) + "\"" +
      (cur && cinemaKey(name) === cinemaKey(cur) ? " selected" : "") + ">" + esc(name) + "</option>";
  }).join("");
  return "<div class=\"field\"><label for=\"mediaVisitCinema\">Cine (opcional)</label>" +
    "<select id=\"mediaVisitCinema\" data-media-cinema-combo=\"1\">" +
    "<option value=\"\"" + (cur ? "" : " selected") + ">Sin indicar</option>" +
    opts +
    "<option value=\"__otro__\">✏️ Otro… (escribir)</option></select></div>";
}

function visitHtml(v) {
  var cinema = cinemaOf(v);
  return "<div class=\"item\"><div class=\"item-main\">" +
    "<b>🎟️ Fui al cine el " + esc(fmtDate(v.date)) + " y vi «" + esc(v.movie) + "»</b>" +
    "<small>" + esc(fmtDate(v.date)) + "</small>" +
    (cinema ? "<small>🎬 " + esc(cinema) + "</small>" : "") +
    "</div><div style=\"display:grid;gap:8px;flex-shrink:0\">" +
    "<button type=\"button\" class=\"btn secondary\" data-media-visit-edit=\"" + esc(v.id) + "\" aria-label=\"Editar esta visita al cine\">Editar</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-media-visit-delete=\"" + esc(v.id) + "\" aria-label=\"Eliminar esta visita al cine\">Eliminar</button>" +
    "</div></div>";
}

function render() {
  if (!rootEl) return;
  var d = state.draft;
  var v = state.visitDraft;
  var filtered = filterMedia(state.items, { kind: state.filterKind, status: state.filterStatus });
  var sorted = filtered.slice().reverse();
  var cinemas = usedCinemas(state.visits);
  /* Si el cine del filtro ya no existe (se editó o se borró la última
     visita de ese cine), el filtro vuelve a «Todos los cines». */
  var cinemaFilter = state.filterCinema;
  if (cinemaFilter !== "Todos" && cinemaFilter !== "__sin_cine__" &&
      !cinemas.some(function (n) { return cinemaKey(n) === cinemaKey(cinemaFilter); })) {
    cinemaFilter = "Todos";
    state.filterCinema = "Todos";
  }
  var visits = filterVisits(state.visits, cinemaFilter).sort(function (a, b) {
    return String(b.date || "").localeCompare(String(a.date || ""));
  });
  var editingVisit = null;
  if (state.editingVisitId) {
    (state.visits || []).forEach(function (x) { if (x.id === state.editingVisitId) editingVisit = x; });
  }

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
    "<div class=\"field\"><label>Valoración</label><div class=\"toolbar star-row\" role=\"group\" aria-label=\"Valoración inicial\">" +
    starButtons(d.rating, "new") + "</div></div>" +
    "<div class=\"field full\"><label for=\"mediaNotes\">Notas (opcional)</label>" +
    "<textarea id=\"mediaNotes\" maxlength=\"500\" placeholder=\"Qué te pareció, dónde la viste, con quién…\">" + esc(d.notes) + "</textarea></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-media-action=\"add\">Añadir a mi lista</button></div>" +
    "<p class=\"muted\">La valoración es opcional: puedes añadir algo sin valorar y ponerle estrellas después, desde la lista.</p>" +
    "<div class=\"toolbar\" style=\"margin-top:14px\">" +
    "<select class=\"filter-select\" id=\"mediaFilterKind\" aria-label=\"Filtrar por tipo\">" + kindOptions(state.filterKind) + "</select>" +
    "<select class=\"filter-select\" id=\"mediaFilterStatus\" aria-label=\"Filtrar por estado\">" + statusOptions(state.filterStatus) + "</select>" +
    "</div>" +
    (sorted.length
      ? "<div class=\"list\" style=\"margin-top:12px\">" + sorted.map(mediaItemHtml).join("") + "</div>"
      : "<div class=\"empty\" style=\"margin-top:12px\"><b>Sin nada en la lista todavía</b>" +
        (state.items.length ? "Ningún título coincide con ese filtro. Prueba con otro filtro." : "Añade tu primera película, serie o libro con el formulario de arriba.") + "</div>") +
    "</section>";

  html += "<section class=\"card\"><h3>🎟️ Visitas al cine</h3>" +
    "<p class=\"muted\">Registra cada vez que vas al cine: la fecha, la película que viste y, si quieres, en qué cine la viste.</p>" +
    (editingVisit
      ? "<p class=\"muted\" style=\"margin-top:8px\">Estás editando la visita del " + esc(fmtDate(editingVisit.date)) +
        " («" + esc(editingVisit.movie) + "»). Cambia lo que quieras y pulsa «Guardar cambios».</p>"
      : "") +
    "<div class=\"form-grid\" style=\"margin-top:12px\">" +
    "<div class=\"field\"><label for=\"mediaVisitDate\">Fecha de la visita</label>" +
    "<input id=\"mediaVisitDate\" type=\"date\" value=\"" + esc(v.date || todayIso()) + "\"></div>" +
    "<div class=\"field\"><label for=\"mediaVisitMovie\">Película que viste</label>" +
    "<input id=\"mediaVisitMovie\" type=\"text\" maxlength=\"200\" autocomplete=\"off\" value=\"" + esc(v.movie) + "\" placeholder=\"Ejemplo: Avatar: Fuego y ceniza\"></div>" +
    cinemaFieldHtml() +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-media-action=\"add-visit\">" +
    (editingVisit ? "Guardar cambios" : "Registrar la visita") + "</button>" +
    (editingVisit
      ? "<button type=\"button\" class=\"btn secondary\" data-media-action=\"cancel-visit-edit\">Cancelar edición</button>"
      : "") +
    "</div>" +
    (cinemas.length
      ? "<div class=\"field\" style=\"margin-top:14px;margin-bottom:0\">" +
        "<label for=\"mediaFilterCinema\">Filtrar visitas por cine</label>" +
        "<select id=\"mediaFilterCinema\">" +
        "<option value=\"Todos\"" + (cinemaFilter === "Todos" ? " selected" : "") + ">Todos los cines</option>" +
        cinemas.map(function (name) {
          return "<option value=\"" + esc(name) + "\"" +
            (cinemaKey(name) === cinemaKey(cinemaFilter) ? " selected" : "") + ">🎬 " + esc(name) + "</option>";
        }).join("") +
        "<option value=\"__sin_cine__\"" + (cinemaFilter === "__sin_cine__" ? " selected" : "") + ">Sin cine indicado</option>" +
        "</select></div>"
      : "") +
    (visits.length
      ? "<div class=\"list\" style=\"margin-top:12px\">" + visits.map(visitHtml).join("") + "</div>"
      : (state.visits || []).length
        ? "<div class=\"empty\" style=\"margin-top:12px\"><b>Ninguna visita con ese filtro</b>Prueba con «Todos los cines» para verlas todas.</div>"
        : "<div class=\"empty\" style=\"margin-top:12px\"><b>Sin visitas al cine registradas</b>Cuando vayas al cine, anota aquí la fecha, la película y el cine.</div>") +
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

function resetVisitDraft() {
  state.visitDraft = { date: "", movie: "", cinema: "", cinemaCustom: false };
  state.editingVisitId = "";
}

/* Guarda una visita nueva o los cambios de la que se está editando.
   El cine es opcional: vacío = sin campo «cinema» (ver makeVisit). */
function addVisit() {
  var date = String(state.visitDraft.date || todayIso()).slice(0, 10);
  var movie = String(state.visitDraft.movie || "").trim();
  if (!movie) { toast("Escribe la película que viste en el cine."); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast("La fecha de la visita no es válida."); return; }
  var draft = { date: date, movie: movie, cinema: state.visitDraft.cinema };
  var editing = null;
  if (state.editingVisitId) {
    (state.visits || []).forEach(function (x) { if (x.id === state.editingVisitId) editing = x; });
    if (!editing) {
      toast("Esa visita al cine ya no está registrada; se guardará como visita nueva.");
      state.editingVisitId = "";
    }
  }
  var visit = editing ? updateVisit(editing, draft) : makeVisit(draft, newId("cin"));
  var list = editing
    ? (state.visits || []).map(function (x) { return x.id === editing.id ? visit : x; })
    : (state.visits || []).concat([visit]);
  saveVisits(list).then(function () {
    var cinemaText = visit.cinema ? " · 🎬 " + visit.cinema : "";
    resetVisitDraft();
    toast(editing
      ? "Visita al cine actualizada: " + fmtDate(date) + " · «" + visit.movie + "»" + cinemaText + "."
      : "Visita al cine registrada: " + fmtDate(date) + " · «" + visit.movie + "»" + cinemaText + ".");
    render();
  }).catch(function (err) {
    toast("No se ha podido guardar la visita al cine: " + ((err && err.message) || "error al guardar."));
  });
}

/* Carga una visita en el formulario para editarla (también sirve para
   añadir el cine a una visita antigua que no lo tenía). */
function editVisit(id) {
  var visit = null;
  (state.visits || []).forEach(function (v) { if (v.id === id) visit = v; });
  if (!visit) { toast("Esa visita al cine ya no está registrada."); return; }
  state.editingVisitId = visit.id;
  state.visitDraft = {
    date: String(visit.date || "").slice(0, 10),
    movie: String(visit.movie || ""),
    cinema: cinemaOf(visit),
    cinemaCustom: false
  };
  render();
  var movieEl = rootEl && rootEl.querySelector ? rootEl.querySelector("#mediaVisitMovie") : null;
  if (movieEl && movieEl.scrollIntoView) {
    try { movieEl.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) { /* solo es un desplazamiento de ayuda */ }
  }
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
      if (state.editingVisitId === id) resetVisitDraft();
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
  /* Campo de texto libre del cine (tras elegir «Otro…»). El desplegable
     se atiende en onChange; su valor «__otro__» nunca es un cine. */
  else if (t.id === "mediaVisitCinema" && t.value !== "__otro__") state.visitDraft.cinema = t.value;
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
  if (t.id === "mediaFilterCinema") { state.filterCinema = t.value; render(); return; }
  if (t.id === "mediaVisitCinema") {
    if (t.value === "__otro__") {
      /* «✏️ Otro… (escribir)»: el desplegable se convierte en campo de
         texto libre con el mismo id, como en test.104. */
      state.visitDraft.cinemaCustom = true;
      state.visitDraft.cinema = "";
      render();
      var input = rootEl && rootEl.querySelector ? rootEl.querySelector("#mediaVisitCinema") : null;
      if (input && input.focus) { try { input.focus(); } catch (e) { /* el foco es solo una ayuda */ } }
    } else {
      state.visitDraft.cinemaCustom = false;
      state.visitDraft.cinema = t.value || "";
    }
    return;
  }
  var statusId = t.getAttribute && t.getAttribute("data-media-status");
  if (statusId) setStatus(statusId, t.value);
}

function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-media-action],[data-media-star],[data-media-delete],[data-media-visit-delete],[data-media-visit-edit]") : null;
  if (!t) return;
  var action = t.getAttribute("data-media-action");
  if (action === "add") { addItem(); return; }
  if (action === "add-visit") { addVisit(); return; }
  if (action === "cancel-visit-edit") { resetVisitDraft(); render(); return; }
  if (action === "cinema-list") {
    /* Vuelve al desplegable conservando lo escrito: si es un cine nuevo
       aparece como opción elegida (ver cinemaOptions). */
    state.visitDraft.cinemaCustom = false;
    render();
    return;
  }
  var visitEditId = t.getAttribute("data-media-visit-edit");
  if (visitEditId) { editVisit(visitEditId); return; }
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
  resetVisitDraft();
  state.filterCinema = "Todos";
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
  _test: { KINDS: KINDS, STATUSES: STATUSES, statusesFor: statusesFor, starsText: starsText, isFinishedStatus: isFinishedStatus, mediaDates: mediaDates,
    cinemaOf: cinemaOf, usedCinemas: usedCinemas, cinemaOptions: cinemaOptions, filterVisits: filterVisits,
    makeVisit: makeVisit, updateVisit: updateVisit, MAX_CINEMA: MAX_CINEMA }
});

})();
