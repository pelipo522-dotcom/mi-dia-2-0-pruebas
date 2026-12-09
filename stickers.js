/* Mi Día 2.0 — Módulo Pegatinas.
   Pegatinas (emoji del propio sistema, sin imágenes externas ni descargas)
   para decorar y valorar los registros de la app: cómo fue una clase, cómo
   fue una nota, qué tipo de gasto, el ánimo del día, etc.
   Cada módulo tiene su propio juego de pegatinas, con los iconos que ese
   módulo ya usa, para que cada pegatina tenga sentido donde se pone.
   Privacidad (LOPD): las pegatinas son un campo más del registro, se guardan
   cifradas en este dispositivo (IndexedDB, como el resto de módulos) y se
   borran con el registro mediante el diálogo de confirmación propio de la
   app. No se envían a ningún servidor ni se descarga nada. Funciona sin
   conexión porque los emoji los dibuja el propio sistema. */
(function(){
"use strict";

var VERSION = 1;

/* Juegos de pegatinas por colección. El valor guardado es la cadena
   completa ("🌟 Genial"), así que se ve igual en el formulario, en las
   listas, en la búsqueda y en las copias. */
var SETS = {
  "default": ["⭐ Estrella","🎉 Fiesta","❤️ Cariño","💡 Idea","🔥 En racha","🌈 Alegría","🍀 Suerte","📌 Importante"],
  lessons: ["🤩 ¡Increíble!","🌟 Genial","😊 Bien","🙂 Regular","😕 Mal","🎉 Fiesta","💪 Esfuerzo","📚 Estudio"],
  evaluations: ["🏆 Sobresaliente","🌟 Notable","😊 Bien","🙂 Aprobado","😕 Suspenso","💪 A mejorar","📚 A estudiar"],
  transactions: ["🛒 Compra","🍽️ Comida","🚗 Transporte","🏠 Casa","💡 Servicios","🎬 Ocio","💊 Salud","📚 Educación","💰 Ingreso","⚠️ Gasto grande","🎉 Capricho"],
  entries: ["🤩 ¡Genial!","😄 Muy bien","😊 Bien","🙂 Normal","😐 Regular","😕 Mal","😢 Triste","😴 Cansancio"],
  tasks: ["✅ Hecho","🔥 Urgente","⭐ Importante","📌 Recordatorio","🎯 Objetivo","💪 Esfuerzo"],
  habits: ["🔥 En racha","💪 Esfuerzo","⭐ Estrella","🌱 Constancia","🏆 Logro","😊 Bien"],
  memories: ["❤️ Cariño","🎉 Fiesta","✈️ Viaje","🎂 Celebración","🏖️ Vacaciones","👨‍👩‍👧 Familia","📸 Recuerdo"],
  meals: ["😋 Riquísimo","🥗 Ligero","🍕 Capricho","🎂 Celebración","🥘 Casero","🌱 Saludable"],
  sports: ["⚽ Fútbol","🏀 Baloncesto","🎾 Tenis","🏆 Victoria","💪 Esfuerzo","🎉 Fiesta"],
  shifts: ["🌙 Noche","☀️ Día","😴 Descanso","💪 Esfuerzo","🎉 Fiesta"],
  wellbeing: ["😴 Sueño","🏃 Deporte","🚶 Caminata","💧 Agua","⚖️ Peso","🧘 Calma"],
  projects: ["✈️ Viaje","💼 Trabajo","🎯 Meta","📌 Plan","🎉 Fiesta","❤️ Personal"],
  shopping: ["🛒 Compra","🍎 Fresco","🧹 Limpieza","💊 Salud","🎉 Capricho"],
  students: ["👏 ¡Bravo!","🌟 Genial","📚 Estudio","💪 Esfuerzo","🎉 Fiesta","⭐ Estrella"],
  routines: ["🌅 Mañana","🌙 Noche","💪 Esfuerzo","⭐ Estrella","✅ Hecho"]
};

/* Etiqueta del campo "pegatina" en el formulario de cada colección. */
var LABELS = {
  lessons: "Pegatina: ¿cómo fue la clase?",
  evaluations: "Pegatina según el resultado",
  transactions: "Pegatina del movimiento",
  entries: "Pegatina de ánimo",
  "default": "Pegatina"
};

function optionsFor(collection){
  return (SETS[collection] || SETS["default"]).slice();
}

function labelFor(collection){
  return LABELS[collection] || LABELS["default"];
}

function isValid(collection, value){
  if(!value) return true; /* sin pegatina también vale */
  return optionsFor(collection).indexOf(value) !== -1;
}

/* Icono (primer símbolo) y nombre de una pegatina guardada. */
function split(value){
  var text = String(value || "");
  var i = text.indexOf(" ");
  if(i < 0) return { icon: text, name: text };
  return { icon: text.slice(0, i), name: text.slice(i + 1) };
}

/* Insignia para mostrar la pegatina en las listas. */
function badge(value){
  if(!value) return "";
  var p = split(value);
  return '<span class="sticker-badge" title="' + escapeHtml(value) + '">' + escapeHtml(p.icon) + " " + escapeHtml(p.name) + "</span>";
}

function escapeHtml(s){
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

/* Selector visual de pegatinas para el formulario (botones grandes de 44 px).
   Usa radios con el mismo nombre de campo, así el envío del formulario
   (FormData) lo guarda como cualquier otro campo. Si no hay valor, queda
   marcada "Sin pegatina" para que al editar no se pierda el campo. */
function pickerHtml(name, current, opts){
  var options = (opts && opts.length) ? opts : SETS["default"];
  var sel = options.indexOf(current) !== -1 ? current : "";
  var html = '<div class="sticker-picker" role="radiogroup" aria-label="Pegatina">';
  html += '<label class="sticker-opt sticker-none"><input type="radio" name="' + escapeHtml(name) + '" value=""' + (!sel ? " checked" : "") + '><span>🚫<small>Sin pegatina</small></span></label>';
  for(var i = 0; i < options.length; i++){
    var p = split(options[i]);
    html += '<label class="sticker-opt"><input type="radio" name="' + escapeHtml(name) + '" value="' + escapeHtml(options[i]) + '"' + (sel === options[i] ? " checked" : "") + '><span>' + escapeHtml(p.icon) + "<small>" + escapeHtml(p.name) + "</small></span></label>";
  }
  return html + "</div>";
}

window.MiDiaStickers = {
  version: VERSION,
  sets: SETS,
  labels: LABELS,
  optionsFor: optionsFor,
  labelFor: labelFor,
  isValid: isValid,
  split: split,
  badge: badge,
  pickerHtml: pickerHtml,
  _test: { SETS: SETS, optionsFor: optionsFor, isValid: isValid, split: split, pickerHtml: pickerHtml, badge: badge }
};
})();
