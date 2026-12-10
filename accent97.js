/* Mi Día 2.0 — Color de acento a tu gusto (test.97).
   Ofrece seis colores de acento para toda la app: los cuatro colores
   propios de Mi Día (salvia, océano, lavanda y terracota) más ámbar y
   rosa, elegidos para encajar con el diseño y con el degradado del
   icono (ámbar #FFB03A, coral y violeta). Cada acento define sus dos
   variables (--accent y --accent-dark) en tema claro y en tema oscuro,
   para que el contraste se mantenga en ambos.
   Privacidad (LOPD): el color elegido se guarda en los ajustes de esta
   instalación, cifrado como el resto de los datos, y no sale de este
   dispositivo. El módulo no hace ninguna petición de red, no usa
   diálogos nativos y funciona sin conexión. */
(function () {
"use strict";

var VERSION = 1;
var DEFAULT_ACCENT = "sage";

/* Los cuatro primeros son los colores de la app; sus valores en claro y
   oscuro son los que ya usa styles.css hoy, para que nada cambie para
   quien ya tiene uno de ellos. Ámbar y rosa son nuevos y siguen la
   misma regla: en claro, un tono con suficiente contraste para texto
   blanco sobre botón; en oscuro, un tono más claro que se lee bien
   sobre las superficies oscuras (#29352e) y cuyo --accent-dark sirve
   para texto de acento sobre fondo oscuro. */
var ACCENTS = [
  { id: "sage", label: "Verde salvia", colors: { light: { accent: "#718b72", accentDark: "#526d55" }, dark: { accent: "#8ca88b", accentDark: "#b5c9b0" } } },
  { id: "ocean", label: "Azul océano", colors: { light: { accent: "#4d8195", accentDark: "#315f72" }, dark: { accent: "#79b2c7", accentDark: "#a8d1df" } } },
  { id: "lavender", label: "Lavanda", colors: { light: { accent: "#8976a8", accentDark: "#66527f" }, dark: { accent: "#b09bd2", accentDark: "#d1c2eb" } } },
  { id: "terracotta", label: "Terracota", colors: { light: { accent: "#b66e53", accentDark: "#8d503c" }, dark: { accent: "#d28d70", accentDark: "#edb39c" } } },
  { id: "amber", label: "Ámbar", colors: { light: { accent: "#b57a12", accentDark: "#7d5510" }, dark: { accent: "#e0a83c", accentDark: "#f2c56d" } } },
  { id: "rose", label: "Rosa", colors: { light: { accent: "#c0507a", accentDark: "#8f3a5a" }, dark: { accent: "#e08aa8", accentDark: "#f2b3c8" } } }
];

function findAccent(id) {
  var found = null;
  ACCENTS.forEach(function (a) { if (a.id === id) found = a; });
  return found;
}

function isAccentId(id) {
  return !!findAccent(id);
}

/* Normaliza cualquier valor (incluidos los guardados por versiones
   anteriores o un ajuste corrupto) al acento por defecto, salvia. */
function normalizeAccentId(id) {
  return isAccentId(id) ? String(id) : DEFAULT_ACCENT;
}

/* Aplica el acento a toda la app: pone data-accent en <html> y en
   <body> (en <body> porque es donde apuntan las reglas de styles.css
   hoy; en <html> para que el acento también valga antes de que cargue
   el resto de la app). Devuelve el id aplicado; con un id desconocido,
   vacío o no válido aplica el acento por defecto (salvia). */
function applyAccent(accentId) {
  var id = normalizeAccentId(accentId);
  if (typeof document !== "undefined" && document) {
    if (document.documentElement && document.documentElement.setAttribute) {
      document.documentElement.setAttribute("data-accent", id);
    }
    if (document.body && document.body.setAttribute) {
      document.body.setAttribute("data-accent", id);
    }
  }
  return id;
}

/* Bloque CSS exacto que debe vivir en styles.css (sustituye las cuatro
   reglas body[data-accent] actuales). Cada acento tiene una regla en
   claro y otra en oscuro; los selectores cubren el atributo tanto en
   <body> como en <html>. La especificidad (body[data-accent] y
   body.dark[data-accent]) supera a :root y a .dark, así que el acento
   elegido gana al tema base en ambos modos sin importar el orden. */
function accentCssBlock() {
  return ACCENTS.map(function (a) {
    var light = a.colors.light;
    var dark = a.colors.dark;
    return "body[data-accent=\"" + a.id + "\"], html[data-accent=\"" + a.id + "\"]{--accent:" + light.accent + ";--accent-dark:" + light.accentDark + "}\n" +
      "body.dark[data-accent=\"" + a.id + "\"], html[data-accent=\"" + a.id + "\"] body.dark{--accent:" + dark.accent + ";--accent-dark:" + dark.accentDark + "}";
  }).join("\n");
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

/* Opciones <option> del selector de color, con el acento actual
   marcado. Se usa en Mi espacio (#profileAccent) y vale igual en
   Ajustes si el coordinador decide moverlo allí. */
function accentOptionsHtml(selectedId) {
  var selected = normalizeAccentId(selectedId);
  return ACCENTS.map(function (a) {
    return "<option value=\"" + esc(a.id) + "\"" + (a.id === selected ? " selected" : "") + ">" + esc(a.label) + "</option>";
  }).join("");
}

window.MiDiaAccent97 = Object.freeze({
  VERSION: VERSION,
  DEFAULT_ACCENT: DEFAULT_ACCENT,
  ACCENTS: ACCENTS,
  applyAccent: applyAccent,
  accentCssBlock: accentCssBlock,
  accentOptionsHtml: accentOptionsHtml,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { findAccent: findAccent, isAccentId: isAccentId, normalizeAccentId: normalizeAccentId }
});

})();
