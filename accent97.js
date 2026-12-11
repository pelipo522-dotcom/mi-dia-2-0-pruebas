/* Mi Todo — Color de acento a tu gusto (test.97, paleta cálida test.102).
   Ofrece ocho colores de acento para toda la app: los cálidos primero
   (terracota, ámbar, coral, melocotón y rosa) y después los apagados
   (salvia, océano y lavanda), para encajar con el diseño cálido y con
   el degradado del icono (ámbar #FFB03A, coral y violeta). Cada acento
   define sus dos variables (--accent y --accent-dark) en tema claro y
   en tema oscuro, para que el contraste se mantenga en ambos.
   Privacidad (LOPD): el color elegido se guarda en los ajustes de esta
   instalación, cifrado como el resto de los datos, y no sale de este
   dispositivo. El módulo no hace ninguna petición de red, no usa
   diálogos nativos y funciona sin conexión. */
(function () {
"use strict";

var VERSION = 2;
var DEFAULT_ACCENT = "terracotta";

/* Orden cálido primero: los cinco cálidos abren la lista y el acento
   por defecto es terracota — el color de la tesela terracota del icono
   v2, el cálido con mejor contraste de texto blanco sobre botón
   (3,93:1; el ámbar #b57a12 queda en 3,65:1) y con un --accent-dark
   #8d503c de 6,28:1 que es el que usan los textos y botones principales.
   Los valores de los seis acentos anteriores no cambian, para que quien
   ya tiene uno de ellos no note ningún cambio. Coral y melocotón son
   nuevos y siguen la misma regla: en claro, un tono con suficiente
   contraste para texto blanco sobre botón; en oscuro, un tono más claro
   que se lee bien sobre las superficies oscuras (#2e2620) y cuyo
   --accent-dark sirve para texto de acento sobre fondo oscuro. */
var ACCENTS = [
  { id: "terracotta", label: "Terracota", colors: { light: { accent: "#b66e53", accentDark: "#8d503c" }, dark: { accent: "#d28d70", accentDark: "#edb39c" } } },
  { id: "amber", label: "Ámbar", colors: { light: { accent: "#b57a12", accentDark: "#7d5510" }, dark: { accent: "#e0a83c", accentDark: "#f2c56d" } } },
  { id: "coral", label: "Coral", colors: { light: { accent: "#bf3f5c", accentDark: "#a83a50" }, dark: { accent: "#ff8ba0", accentDark: "#ffb3c2" } } },
  { id: "peach", label: "Melocotón", colors: { light: { accent: "#a85c22", accentDark: "#8a4c1d" }, dark: { accent: "#e8a56a", accentDark: "#f6c491" } } },
  { id: "rose", label: "Rosa", colors: { light: { accent: "#c0507a", accentDark: "#8f3a5a" }, dark: { accent: "#e08aa8", accentDark: "#f2b3c8" } } },
  { id: "sage", label: "Verde salvia", colors: { light: { accent: "#718b72", accentDark: "#526d55" }, dark: { accent: "#8ca88b", accentDark: "#b5c9b0" } } },
  { id: "ocean", label: "Azul océano", colors: { light: { accent: "#4d8195", accentDark: "#315f72" }, dark: { accent: "#79b2c7", accentDark: "#a8d1df" } } },
  { id: "lavender", label: "Lavanda", colors: { light: { accent: "#8976a8", accentDark: "#66527f" }, dark: { accent: "#b09bd2", accentDark: "#d1c2eb" } } }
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
   anteriores o un ajuste corrupto) al acento por defecto, terracota. */
function normalizeAccentId(id) {
  return isAccentId(id) ? String(id) : DEFAULT_ACCENT;
}

/* Aplica el acento a toda la app: pone data-accent en <html> y en
   <body> (en <body> porque es donde apuntan las reglas de styles.css
   hoy; en <html> para que el acento también valga antes de que cargue
   el resto de la app). Devuelve el id aplicado; con un id desconocido,
   vacío o no válido aplica el acento por defecto (terracota). */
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

/* Bloque CSS exacto que debe vivir en styles.css (sustituye las ocho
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
