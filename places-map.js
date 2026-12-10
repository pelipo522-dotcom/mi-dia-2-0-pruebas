/* Mi Día 2.0 — Mapa esquemático de lugares visitados.
   Convierte los lugares guardados con latitud y longitud en
   coordenadas relativas y los dibuja en un mapa ESQUEMÁTICO en SVG:
   sin librerías externas, sin teselas de mapa y sin llamar a ningún
   servidor. Funciona sin conexión y no envía nada fuera; las
   coordenadas nunca salen de este dispositivo. Los lugares sin
   coordenadas se listan aparte con un aviso claro.
   Privacidad (LOPD): todo se hace en este dispositivo; el mapa es
   solo una representación local de tus lugares ya guardados
   (cifrados en IndexedDB, como el resto de módulos). */
(function(){
"use strict";

var VERSION = 1;

/* Margen (en % del lienzo 0-100) para que ningún punto toque el borde. */
var PAD = 8;

function esc(s){
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtDate(iso){
  if (typeof iso !== "string" || !iso) return "";
  var d = new Date(iso.slice(0, 10) + "T12:00:00");
  if (isNaN(d)) return String(iso).slice(0, 10);
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
}

/* ---------- Funciones puras ---------- */
/* validCoords(place): true solo si latitud y longitud son números
   finitos dentro de su rango real (-90..90 y -180..180). Acepta
   números y cadenas numéricas; cualquier otra cosa no vale. */
function validCoords(place){
  var p = place || {};
  var lat = Number(p.latitude);
  var lon = Number(p.longitude);
  if (p.latitude === "" || p.latitude == null) return false;
  if (p.longitude === "" || p.longitude == null) return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  return lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

/* placesMapModel(places) convierte los lugares con coordenadas en
   puntos relativos x/y dentro de un lienzo 0-100 (norte arriba,
   x crece hacia el este). Devuelve:
   { plotted: [{ id, title, date, address, category, latitude,
                 longitude, x, y, number }],
     unlocated: [lugares sin coordenadas válidas, tal cual],
     bounds: { minLat, maxLat, minLon, maxLon } | null,
     total, plottedCount, unlocatedCount }
   Si todos los puntos coinciden (o solo hay uno), el punto queda
   centrado (50, 50). No modifica los datos recibidos. */
function placesMapModel(places){
  var list = Array.isArray(places) ? places : [];
  var plotted = [];
  var unlocated = [];
  for (var i = 0; i < list.length; i++){
    var p = list[i] || {};
    if (validCoords(p)) plotted.push(p);
    else unlocated.push(p);
  }
  if (!plotted.length){
    return { plotted: [], unlocated: unlocated.slice(), bounds: null,
      total: list.length, plottedCount: 0, unlocatedCount: unlocated.length };
  }
  var minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (var j = 0; j < plotted.length; j++){
    var lat = Number(plotted[j].latitude);
    var lon = Number(plotted[j].longitude);
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  var spanLat = maxLat - minLat;
  var spanLon = maxLon - minLon;
  var span = 100 - 2 * PAD;
  var points = plotted.map(function(p, idx){
    var la = Number(p.latitude);
    var lo = Number(p.longitude);
    var x = spanLon > 0 ? PAD + ((lo - minLon) / spanLon) * span : 50;
    var y = spanLat > 0 ? PAD + ((maxLat - la) / spanLat) * span : 50;
    return {
      id: p.id,
      title: p.title || "",
      date: p.date || "",
      address: p.address || "",
      category: p.category || "",
      latitude: la,
      longitude: lo,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      number: idx + 1
    };
  });
  return {
    plotted: points,
    unlocated: unlocated.slice(),
    bounds: { minLat: minLat, maxLat: maxLat, minLon: minLon, maxLon: maxLon },
    total: list.length,
    plottedCount: points.length,
    unlocatedCount: unlocated.length
  };
}

/* placesMapHtml(places): pinta el mapa esquemático en SVG (sin
   librerías, sin teselas, sin llamadas a ningún servidor) con los
   lugares numerados y una leyenda con su nombre, fecha y dirección.
   Los lugares sin coordenadas se listan debajo con un aviso claro.
   El HTML resultante no contiene ninguna URL externa. Devuelve
   siempre un fragmento HTML, incluso sin lugares. */
function placesMapHtml(places){
  var model = placesMapModel(places);
  var out = "<section class=\"card\"><h3>Mapa de lugares visitados</h3>";
  out += "<p class=\"muted\">Mapa esquemático dibujado solo con tus lugares guardados: las posiciones son relativas entre sí, no es un mapa real. No descarga teselas ni envía nada a ningún servidor.</p>";
  if (!model.total){
    out += "<div class=\"empty\"><b>Sin lugares todavía</b>Guarda tu primer lugar y aparecerá aquí en el mapa.</div></section>";
    return out;
  }
  if (!model.plottedCount){
    out += "<p><b>Sin lugares con coordenadas.</b> Ninguno de tus " + model.total + (model.total === 1 ? " lugar guardado tiene" : " lugares guardados tienen") + " latitud y longitud, así que no se puede dibujar el mapa todavía.</p>";
  } else {
    var grid = "";
    var steps = [25, 50, 75];
    for (var g = 0; g < steps.length; g++){
      grid += "<line x1=\"" + steps[g] + "\" y1=\"0\" x2=\"" + steps[g] + "\" y2=\"100\" stroke=\"#9aa5b1\" stroke-width=\"0.3\" stroke-dasharray=\"2 2\" opacity=\"0.5\"/>" +
        "<line x1=\"0\" y1=\"" + steps[g] + "\" x2=\"100\" y2=\"" + steps[g] + "\" stroke=\"#9aa5b1\" stroke-width=\"0.3\" stroke-dasharray=\"2 2\" opacity=\"0.5\"/>";
    }
    var dots = model.plotted.map(function(pt){
      var label = esc(pt.title || ("Lugar " + pt.number));
      return "<g><circle cx=\"" + pt.x + "\" cy=\"" + pt.y + "\" r=\"3.2\" fill=\"#4d8195\" stroke=\"#ffffff\" stroke-width=\"1\"/>" +
        "<text x=\"" + pt.x + "\" y=\"" + (pt.y + 1.1) + "\" text-anchor=\"middle\" font-size=\"2.6\" fill=\"#ffffff\" font-weight=\"bold\">" + pt.number + "</text>" +
        "<title>" + label + (pt.date ? " · " + esc(fmtDate(pt.date)) : "") + (pt.address ? " · " + esc(pt.address) : "") + "</title></g>";
    }).join("");
    out += "<svg viewBox=\"0 0 100 100\" width=\"100%\" role=\"img\" aria-label=\"Mapa esquemático con " + model.plottedCount + (model.plottedCount === 1 ? " lugar visitado" : " lugares visitados") + "\" style=\"display:block;max-width:640px;margin:0 auto;background:#eef3f5;border:1px solid #c8d3d8;border-radius:12px\">" +
      "<rect x=\"0\" y=\"0\" width=\"100\" height=\"100\" fill=\"#eef3f5\"/>" + grid +
      "<text x=\"96\" y=\"7\" text-anchor=\"end\" font-size=\"4\" fill=\"#5b6b76\">N ↑</text>" +
      dots + "</svg>";
    var legend = model.plotted.map(function(pt){
      return "<div class=\"item\"><div class=\"item-main\"><b>" + pt.number + ". " + esc(pt.title || ("Lugar " + pt.number)) + "</b>" +
        "<small>" + esc([pt.date ? fmtDate(pt.date) : "", pt.category || "", pt.address || ""].filter(Boolean).join(" · ")) + "</small></div></div>";
    }).join("");
    out += "<div class=\"list\" style=\"margin-top:12px\">" + legend + "</div>";
  }
  if (model.unlocatedCount){
    var missing = model.unlocated.map(function(p){
      return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(p.title || "Lugar sin nombre") + "</b>" +
        "<small>" + esc([p.date ? fmtDate(p.date) : "", p.category || "", p.address || ""].filter(Boolean).join(" · ")) + "</small></div></div>";
    }).join("");
    out += "<h4 style=\"margin-top:16px\">Sin coordenadas (" + model.unlocatedCount + ")</h4>" +
      "<p class=\"muted\">Estos lugares no se pueden dibujar en el mapa porque no tienen latitud y longitud guardadas. Edítalos y añade sus coordenadas, o vuelve a guardarlos con «Guardar ubicación actual».</p>" +
      "<div class=\"list\">" + missing + "</div>";
  }
  out += "</section>";
  return out;
}

/* ---------- Montaje (lo llama app.js desde la página de Lugares) ---------- */
var deps = {};
var rootEl = null;

function mount(root, opts){
  deps = opts || {};
  rootEl = root;
  var places = Array.isArray(deps.places) ? deps.places
    : (Array.isArray(deps.items) ? deps.items : []);
  try {
    rootEl.innerHTML = placesMapHtml(places);
  } catch (e) {
    try {
      rootEl.innerHTML = "<section class=\"card\"><h3>Mapa de lugares visitados</h3><p>No se ha podido dibujar el mapa (" + esc((e && e.message) || "error desconocido") + "). Tus lugares guardados no se han tocado.</p></section>";
    } catch (e2) { /* sin DOM utilizable no hay nada que mostrar */ }
    try { if (deps.toast) deps.toast("No se ha podido dibujar el mapa de lugares: " + ((e && e.message) || "error desconocido")); } catch (e3) { /* el aviso es informativo */ }
  }
}

window.MiDiaPlacesMap = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  validCoords: validCoords,
  placesMapModel: placesMapModel,
  placesMapHtml: placesMapHtml
});

})();
