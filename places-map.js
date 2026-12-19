/* Mi Todo — Mapa esquemático de lugares visitados.
   Convierte los lugares guardados con latitud y longitud en
   coordenadas relativas y los dibuja en un mapa ESQUEMÁTICO en SVG:
   sin librerías externas, sin teselas de mapa y sin llamar a ningún
   servidor. El mapa funciona sin conexión; los lugares sin
   coordenadas se listan aparte con un aviso claro.
   Punto 15 («que latitud y longitud se calculen solas»): además del
   mapa, este módulo ofrece dos ayudas para el formulario de lugares:
   (a) «Usar mi ubicación»: navigator.geolocation del propio iPhone;
       el permiso lo concede o deniega él en el aviso del sistema.
   (b) «Buscar coordenadas por nombre»: geocodificación con
       OpenStreetMap Nominatim (gratuito, sin clave); solo envía el
       nombre/dirección escrito en el formulario, una petición por
       pulsación (sin autocompletado), respetando la política de uso
       de Nominatim. Necesita conexión; sin conexión o sin
       resultados se dice claramente y no se inventa nada.
   Polish 107 («que se añada el nombre y la ubicación
   automáticamente»): SOLO al abrir el formulario de un lugar NUEVO
   (app.js pasa autoFill:!existing) se pide la ubicación sin pulsar
   ningún botón y se envían las coordenadas —redondeadas a 5
   decimales, ≈1 m— a la geocodificación INVERSA de Nominatim para
   rellenar nombre y dirección. Esto se declara en el propio
   formulario antes de que llegue la respuesta. Al EDITAR un lugar
   no se consulta nada automáticamente. Lo que Josemi ya haya
   tecleado nunca se sobrescribe y todo queda editable: nada se
   guarda hasta que pulsa Guardar.
   Privacidad (LOPD): los lugares se guardan cifrados en IndexedDB,
   como el resto de módulos; lo obtenido solo rellena el formulario
   para que Josemi lo revise antes de guardar. */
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
      "<p class=\"muted\">Estos lugares no se pueden dibujar en el mapa porque no tienen latitud y longitud guardadas. Edítalos y pulsa «Usar mi ubicación» o «Buscar coordenadas por nombre» en el formulario: se rellenan solas.</p>" +
      "<div class=\"list\">" + missing + "</div>";
  }
  out += "</section>";
  return out;
}


/* ---------- Punto 15: coordenadas automáticas ---------- */
/* Redondeo a 6 decimales (≈ 0,1 m): precisión de sobra para un lugar
   visitado y el mismo formato que ya usaba «Guardar ubicación
   actual» en app.js. Devuelve número o null si no es válido. */
function roundCoord(value){
  /* Ojo: Number("") y Number(null) valen 0; sin esta guarda, una
     coordenada ausente se convertiría en un 0,0 inventado. */
  if (value === "" || value == null) return null;
  var n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 1000000) / 1000000;
}
function formatCoord(value){
  var n = roundCoord(value);
  return n === null ? "" : n.toFixed(6);
}

/* Mensaje en español para cada fallo de geolocalización. Nunca se
   deja el error en silencio: quien llama lo muestra en el formulario. */
function geolocationErrorMessage(error){
  var code = error && error.code;
  if (code === 1) return "Has denegado el permiso de ubicación. Puedes activar la ubicación para Mi Todo en los ajustes del dispositivo, buscar las coordenadas por nombre o escribirlas a mano.";
  if (code === 2) return "No se ha podido determinar tu ubicación ahora mismo. Prueba en un sitio con mejor cobertura, busca las coordenadas por nombre o escríbelas a mano.";
  if (code === 3) return "La ubicación ha tardado demasiado en responder. Inténtalo otra vez o busca las coordenadas por nombre.";
  return "No se ha podido obtener tu ubicación. Busca las coordenadas por nombre o escríbelas a mano.";
}

/* requestCurrentPosition({geolocation}): Promise que resuelve
   {latitude, longitude} redondeadas a 6 decimales, o rechaza con un
   Error cuyo message ya está en español y listo para mostrar.
   `geolocation` es inyectable para las pruebas; por defecto usa
   navigator.geolocation. Solo se consulta cuando se llama (al
   pulsar el botón): no hay seguimiento en segundo plano. */
function requestCurrentPosition(options){
  var opts = options || {};
  var geo = opts.geolocation ||
    (typeof navigator !== "undefined" ? navigator.geolocation : null);
  return new Promise(function(resolve, reject){
    if (!geo || typeof geo.getCurrentPosition !== "function"){
      reject(new Error("Este navegador no permite consultar la ubicación. Busca las coordenadas por nombre o escríbelas a mano."));
      return;
    }
    try {
      geo.getCurrentPosition(function(position){
        var coords = (position && position.coords) || {};
        var lat = roundCoord(coords.latitude);
        var lon = roundCoord(coords.longitude);
        if (lat === null || lon === null || !validCoords({ latitude: lat, longitude: lon })){
          reject(new Error("La ubicación recibida no es válida. Inténtalo otra vez o busca las coordenadas por nombre."));
          return;
        }
        resolve({ latitude: lat, longitude: lon });
      }, function(error){
        reject(new Error(geolocationErrorMessage(error)));
      }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
    } catch (e) {
      reject(new Error(geolocationErrorMessage(e)));
    }
  });
}

/* --- Geocodificación por nombre: OpenStreetMap Nominatim ---
   Política de uso (operations.osmfoundation.org/policies/nominatim):
   máximo 1 petición/segundo, nada de autocompletado ni de consultas
   masivas, y atribución a OpenStreetMap. Aquí se hace UNA petición
   por pulsación del botón, con el texto que Josemi haya escrito, y
   la fuente se declara en la propia interfaz. Sin clave ni cuenta. */
var NOMINATIM_ENDPOINT = "https://nominatim.openstreetmap.org/search";
var NOMINATIM_SOURCE_LABEL = "OpenStreetMap Nominatim";
/* Timeout propio (auditoría 4, E-4): sin él, una red colgada —no
   caída, colgada— dejaba «Buscando…» en pantalla hasta que Safari
   resolviera. A los 10 s se aborta y se declara en español con
   reintento; nunca un «consultando…» indefinido. */
var NOMINATIM_TIMEOUT_MS = 10000;

/* fetch con AbortController y carrera de timeout: aunque la
   implementación de fetch ignore la señal, la promesa rechaza a
   tiempo con un error marcado `code: "timeout"` para traducirlo.
   `timeoutMs` es inyectable para las pruebas. */
function fetchNominatim(fetchImpl, url, options){
  var opts = options || {};
  var timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : NOMINATIM_TIMEOUT_MS;
  var controller = null;
  var init = { headers: { "Accept": "application/json" } };
  if (typeof AbortController !== "undefined"){
    controller = new AbortController();
    init.signal = controller.signal;
  }
  var timer = null;
  var timeout = new Promise(function(resolve, reject){
    timer = setTimeout(function(){
      if (controller){ try { controller.abort(); } catch (e) { /* ya abortada */ } }
      var err = new Error("timeout");
      err.code = "timeout";
      err.timeoutMs = timeoutMs;
      reject(err);
    }, timeoutMs);
    /* Sin unref: el timeout debe dispararse sí o sí (en CI con Node 22, unref dejaba la promesa colgada y cancelaba 12 pruebas). */
  });
  return Promise.race([
    Promise.resolve().then(function(){ return fetchImpl(url, init); }),
    timeout
  ]).then(function(response){
    if (timer) clearTimeout(timer);
    return response;
  }, function(err){
    if (timer) clearTimeout(timer);
    throw err;
  });
}
function isTimeoutError(err){
  return !!(err && (err.code === "timeout" || err.name === "AbortError"));
}
function timeoutSecondsText(err){
  var ms = err && Number(err.timeoutMs) > 0 ? Number(err.timeoutMs) : NOMINATIM_TIMEOUT_MS;
  return Math.max(1, Math.round(ms / 1000)) + " segundos";
}

function buildNominatimUrl(query){
  var q = String(query || "").trim();
  return NOMINATIM_ENDPOINT + "?format=jsonv2&limit=5&accept-language=es&q=" +
    encodeURIComponent(q);
}

/* parseNominatimResults(data): de la respuesta JSON de Nominatim a
   [{label, latitude, longitude}] con coordenadas redondeadas y
   validadas. Descarta resultados sin coordenadas válidas: nunca se
   inventa una posición. */
function parseNominatimResults(data){
  if (!Array.isArray(data)) return [];
  var out = [];
  for (var i = 0; i < data.length && out.length < 5; i++){
    var item = data[i] || {};
    var lat = roundCoord(item.lat);
    var lon = roundCoord(item.lon);
    if (lat === null || lon === null) continue;
    if (!validCoords({ latitude: lat, longitude: lon })) continue;
    out.push({
      label: String(item.display_name || "Lugar sin nombre"),
      latitude: lat,
      longitude: lon
    });
  }
  return out;
}

/* geocodePlace(query, {fetchImpl}): Promise<{results}> o
   Promise<{error}> con el mensaje en español. Una sola petición por
   llamada. `fetchImpl` es inyectable para las pruebas. */
function geocodePlace(query, options){
  var opts = options || {};
  var q = String(query || "").trim();
  if (q.length < 3){
    return Promise.resolve({ error: "Escribe primero el nombre o la dirección del lugar (al menos 3 letras) y luego pulsa buscar." });
  }
  var fetchImpl = opts.fetchImpl ||
    (typeof fetch !== "undefined" ? fetch : null);
  if (!fetchImpl){
    return Promise.resolve({ error: "Este navegador no puede consultar " + NOMINATIM_SOURCE_LABEL + ". Escribe las coordenadas a mano o usa tu ubicación." });
  }
  return fetchNominatim(fetchImpl, buildNominatimUrl(q), opts)
    .then(function(response){
      if (!response || !response.ok){
        var status = response && response.status ? " (error " + response.status + ")" : "";
        throw new Error("http" + status);
      }
      return response.json();
    })
    .then(function(data){
      var results = parseNominatimResults(data);
      if (!results.length){
        return { error: "No se ha encontrado «" + q + "» en " + NOMINATIM_SOURCE_LABEL + ". Revisa el nombre o añade la ciudad, o escribe las coordenadas a mano. No se ha rellenado nada." };
      }
      return { results: results };
    })
    .catch(function(err){
      if (isTimeoutError(err)){
        return { error: NOMINATIM_SOURCE_LABEL + " ha tardado más de " + timeoutSecondsText(err) +
          " en responder y la búsqueda se ha cancelado. Comprueba la conexión y pulsa «Buscar coordenadas por nombre» para reintentarlo, o escribe las coordenadas a mano." };
      }
      if (err && /^http/.test(String(err.message || ""))){
        return { error: NOMINATIM_SOURCE_LABEL + " no ha respondido bien" + String(err.message).slice(4) + ". Inténtalo dentro de un momento o escribe las coordenadas a mano." };
      }
      return { error: "No se ha podido consultar " + NOMINATIM_SOURCE_LABEL + ": hace falta conexión a internet. Sin conexión puedes usar «Usar mi ubicación» o escribir las coordenadas a mano." };
    });
}

/* --- Geocodificación inversa: coordenadas -> nombre/dirección ---
   Polish 107. Es la llamada que permite rellenar el nombre al abrir
   un lugar nuevo. Solo viajan las coordenadas redondeadas a 5
   decimales (≈1 m: de sobra para nombrar el sitio y menos precisión
   de la que se guarda, 6 decimales, solo en el dispositivo). Una
   petición por apertura del formulario nuevo o por reintento con
   «Usar mi ubicación»; nunca en segundo plano ni al editar. */
var NOMINATIM_REVERSE_ENDPOINT = "https://nominatim.openstreetmap.org/reverse";

function buildNominatimReverseUrl(latitude, longitude){
  return NOMINATIM_REVERSE_ENDPOINT +
    "?format=jsonv2&zoom=18&addressdetails=1&accept-language=es&lat=" +
    Number(latitude).toFixed(5) + "&lon=" + Number(longitude).toFixed(5);
}

/* parseNominatimReverse(data): de la respuesta de /reverse a
   {name, address} listos para el formulario, o null si Nominatim no
   conoce el punto. El nombre prefiere el sitio concreto (nombre
   propio, local, calle); si solo hay zona/localidad, eso. La
   dirección es el display_name completo. Se recorta a 200
   caracteres, el máximo de los campos del formulario. Nunca se
   inventa un nombre. */
function parseNominatimReverse(data){
  if (!data || typeof data !== "object" || data.error) return null;
  var addr = (data.address && typeof data.address === "object") ? data.address : {};
  function clean(value){
    return String(value == null ? "" : value).trim().slice(0, 200);
  }
  var locality = clean(addr.city || addr.town || addr.village ||
    addr.municipality || addr.county || "");
  var specific = clean(data.name || addr.amenity || addr.tourism ||
    addr.leisure || addr.building || addr.shop || addr.office || "");
  var street = clean(addr.road
    ? String(addr.road) + (addr.house_number ? " " + addr.house_number : "")
    : "");
  var area = clean(addr.neighbourhood || addr.suburb || addr.quarter ||
    addr.city_district || "");
  var display = clean(data.display_name || "");
  var name = specific;
  if (!name){
    var head = street || area;
    name = head && locality && head !== locality
      ? clean(head + ", " + locality)
      : (head || locality || clean(display.split(",")[0] || ""));
  }
  var address = display || clean([street, area, locality, addr.state, addr.country]
    .filter(Boolean).join(", "));
  if (!name && !address) return null;
  return { name: name || address, address: address };
}

/* reverseGeocodePlace(latitude, longitude, {fetchImpl}):
   Promise<{result:{name,address}}> o Promise<{error}> en español.
   Una sola petición por llamada; coordenadas inválidas no salen. */
function reverseGeocodePlace(latitude, longitude, options){
  var opts = options || {};
  var lat = roundCoord(latitude);
  var lon = roundCoord(longitude);
  if (lat === null || lon === null || !validCoords({ latitude: lat, longitude: lon })){
    return Promise.resolve({ error: "Las coordenadas no son válidas, así que no se ha consultado " + NOMINATIM_SOURCE_LABEL + ". Escribe el nombre a mano." });
  }
  var fetchImpl = opts.fetchImpl ||
    (typeof fetch !== "undefined" ? fetch : null);
  if (!fetchImpl){
    return Promise.resolve({ error: "Este navegador no puede consultar " + NOMINATIM_SOURCE_LABEL + " para obtener el nombre. Escribe el nombre a mano." });
  }
  return fetchNominatim(fetchImpl, buildNominatimReverseUrl(lat, lon), opts)
    .then(function(response){
      if (!response || !response.ok){
        var status = response && response.status ? " (error " + response.status + ")" : "";
        throw new Error("http" + status);
      }
      return response.json();
    })
    .then(function(data){
      var result = parseNominatimReverse(data);
      if (!result){
        return { error: NOMINATIM_SOURCE_LABEL + " no ha encontrado un nombre para tu posición. Escribe el nombre a mano; las coordenadas ya están rellenadas." };
      }
      return { result: result };
    })
    .catch(function(err){
      if (isTimeoutError(err)){
        return { error: NOMINATIM_SOURCE_LABEL + " ha tardado más de " + timeoutSecondsText(err) +
          " en responder al buscar el nombre y la consulta se ha cancelado. Escribe el nombre a mano o pulsa «Usar mi ubicación» para reintentarlo; las coordenadas ya están rellenadas." };
      }
      if (err && /^http/.test(String(err.message || ""))){
        return { error: NOMINATIM_SOURCE_LABEL + " no ha respondido bien" + String(err.message).slice(4) + " al buscar el nombre. Escribe el nombre a mano o inténtalo otra vez con «Usar mi ubicación»." };
      }
      return { error: "No se ha podido consultar " + NOMINATIM_SOURCE_LABEL + " para obtener el nombre: hace falta conexión a internet. Escribe el nombre a mano; las coordenadas ya están rellenadas." };
    });
}

/* HTML de las dos ayudas, para insertar en el formulario de lugares
   de app.js (ver attachCoordHelpers). Declara la fuente externa y,
   en un lugar nuevo (autoFill), que la ubicación se pide y las
   coordenadas se envían a Nominatim sin pulsar ningún botón. */
function coordToolsHtml(autoFill){
  var note = autoFill
    ? "Al abrir este formulario nuevo se pide tu ubicación automáticamente y se envían tus coordenadas (redondeadas a unos metros) a " + NOMINATIM_SOURCE_LABEL + " (datos © colaboradores de OpenStreetMap) para rellenar el nombre y la dirección; necesita conexión y tu permiso de ubicación. Puedes corregir todo antes de guardar: nada se guarda hasta que pulses Guardar. «Buscar por nombre» envía únicamente el nombre/dirección escrito."
    : "«Usar mi ubicación» consulta el GPS de tu dispositivo solo al pulsarlo. «Buscar por nombre» envía únicamente el nombre/dirección escrito a " + NOMINATIM_SOURCE_LABEL + " (datos © colaboradores de OpenStreetMap) y necesita conexión. Las coordenadas rellenan el formulario para que las revises antes de guardar.";
  return "<div class=\"places-coord-tools\">" +
    "<p class=\"places-coord-title\"><b>" + (autoFill ? "Nombre y ubicación automáticos" : "Latitud y longitud automáticas") + "</b></p>" +
    "<div class=\"places-coord-actions\">" +
    "<button type=\"button\" class=\"btn secondary places-coord-btn\" data-places-action=\"locate\">📍 Usar mi ubicación</button>" +
    "<button type=\"button\" class=\"btn secondary places-coord-btn\" data-places-action=\"geocode\">🔎 Buscar coordenadas por nombre</button>" +
    "</div>" +
    "<p class=\"muted places-coord-note\">" + note + "</p>" +
    "<p class=\"places-coord-status\" data-places-status role=\"status\" aria-live=\"polite\"></p>" +
    "<div class=\"places-coord-results\" data-places-results></div>" +
    "</div>";
}

var PLACES_CSS = [
  ".places-coord-tools{grid-column:1/-1;border:1px solid var(--line,#e4e9df);border-radius:12px;padding:12px;background:var(--surface2,#eef1e8)}",
  ".places-coord-title{margin:0 0 8px}",
  ".places-coord-actions{display:flex;flex-wrap:wrap;gap:8px}",
  ".places-coord-btn{flex:1 1 160px;min-height:44px;font-size:14px}",
  ".places-coord-note{margin:8px 0 0}",
  ".places-coord-status{margin:8px 0 0;min-height:20px}",
  ".places-coord-status.places-coord-error{color:#b3261e;font-weight:600}",
  ".places-coord-results{display:grid;gap:8px;margin-top:8px}",
  ".places-coord-result{display:block;width:100%;min-height:44px;text-align:left;padding:10px 12px;border:1px solid var(--line,#e4e9df);border-radius:11px;background:var(--surface,#fff);color:var(--text,#27352e);font:inherit;font-size:14px;cursor:pointer}"
].join("\n");

function injectPlacesStyles(doc){
  var d = doc || (typeof document !== "undefined" ? document : null);
  if (!d || !d.head || !d.createElement) return;
  if (d.getElementById && d.getElementById("placesCoordStyles")) return;
  var st = d.createElement("style");
  st.id = "placesCoordStyles";
  st.textContent = PLACES_CSS;
  d.head.appendChild(st);
}

/* attachCoordHelpers(form, {toast, fetchImpl, geolocation, autoFill}):
   integración con el formulario genérico de app.js. Inserta las dos
   ayudas justo después del campo Longitud y rellena los campos del
   formulario (sin guardar nada: Josemi revisa y pulsa Guardar como
   siempre). Con autoFill (solo lugar NUEVO, lo decide app.js) pide
   la ubicación al abrir y rellena también nombre y dirección por
   geocodificación inversa, sin pisar lo ya tecleado y sin bloquear
   el formulario mientras busca. Sin autoFill (editar) no se
   consulta nada hasta pulsar un botón. Devuelve true si se pudo
   insertar; si el formulario no tiene esos campos, false y no toca
   nada. Todos los fallos se muestran en el propio formulario
   (aria-live) y, si hay toast, también ahí: nunca en silencio. */
function attachCoordHelpers(form, options){
  var opts = options || {};
  if (!form || typeof form.querySelector !== "function") return false;
  var latEl = form.querySelector('[name="latitude"]');
  var lonEl = form.querySelector('[name="longitude"]');
  if (!latEl || !lonEl) return false;
  var doc = form.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc || !doc.createElement) return false;
  injectPlacesStyles(doc);
  /* Si openForm regenera los campos no quedará rastro; si se llama
     dos veces sobre el mismo formulario, se sustituye la ayuda. */
  var previous = form.querySelector(".places-coord-tools");
  if (previous && previous.remove) previous.remove();
  var box = doc.createElement("div");
  box.className = "field full places-coord-field";
  box.innerHTML = coordToolsHtml(!!opts.autoFill);
  var lonField = lonEl.parentElement || lonEl;
  if (lonField && typeof lonField.insertAdjacentElement === "function"){
    lonField.insertAdjacentElement("afterend", box);
  } else if (typeof form.appendChild === "function"){
    form.appendChild(box);
  } else {
    return false;
  }
  var statusEl = box.querySelector("[data-places-status]");
  var resultsEl = box.querySelector("[data-places-results]");
  var lastResults = [];
  /* Campos capturados al insertar: si el formulario se regenera
     (otro lugar, otra edición), las respuestas tardías escriben en
     nodos ya fuera del documento y stillCurrent() las descarta. */
  var titleEl = form.querySelector('[name="title"]');
  var addressEl = form.querySelector('[name="address"]');
  /* Lo tecleado por Josemi manda: en cuanto escribe en un campo
     (aunque luego lo borre), el autorrelleno ya no lo toca. */
  var touched = {};
  [["title", titleEl], ["address", addressEl],
   ["latitude", latEl], ["longitude", lonEl]].forEach(function(pair){
    var el = pair[1];
    if (el && typeof el.addEventListener === "function"){
      el.addEventListener("input", function(){ touched[pair[0]] = true; });
    }
  });
  /* Cada búsqueda (automática o manual) invalida la anterior: una
     respuesta tardía nunca pisa una acción posterior de Josemi. */
  var runId = 0;
  function stillCurrent(id){
    return id === runId && box.isConnected !== false;
  }
  function fillIfUntouched(el, name, value){
    if (!el || !value || touched[name]) return false;
    if (String(el.value || "").trim()) return false;
    el.value = value;
    return true;
  }

  function setStatus(message, isError){
    if (statusEl){
      statusEl.textContent = message || "";
      statusEl.className = "places-coord-status" + (isError ? " places-coord-error" : "");
    }
    if (isError && typeof opts.toast === "function"){
      try { opts.toast(message); } catch (e) { /* el mensaje ya está visible en el formulario */ }
    }
  }
  function fillCoords(latitude, longitude, message){
    latEl.value = formatCoord(latitude);
    lonEl.value = formatCoord(longitude);
    if (resultsEl) resultsEl.innerHTML = "";
    lastResults = [];
    setStatus(message, false);
    if (typeof opts.toast === "function"){
      try { opts.toast(message); } catch (e) { /* el mensaje ya está visible en el formulario */ }
    }
  }
  function setBusy(busy){
    var buttons = typeof box.querySelectorAll === "function"
      ? box.querySelectorAll("[data-places-action]") : [];
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = !!busy;
  }

  /* Autorrelleno del lugar nuevo (y su reintento con «Usar mi
     ubicación»): GPS -> coordenadas al momento -> nombre/dirección
     por geocodificación inversa. El formulario queda usable todo el
     rato (no se deshabilita nada) y lo tecleado no se pisa. En el
     reintento manual las coordenadas sí se actualizan, porque
     Josemi lo ha pedido pulsando; nombre y dirección solo se
     rellenan si siguen vacíos y sin tocar. */
  function autoFillPlace(manualRetry){
    var myRun = ++runId;
    setStatus("Buscando tu ubicación…", false);
    return requestCurrentPosition({ geolocation: opts.geolocation })
      .then(function(coords){
        if (!stillCurrent(myRun)) return undefined;
        var coordsFilled = false;
        if (manualRetry){
          latEl.value = formatCoord(coords.latitude);
          lonEl.value = formatCoord(coords.longitude);
          coordsFilled = true;
        } else {
          var latFilled = fillIfUntouched(latEl, "latitude", formatCoord(coords.latitude));
          var lonFilled = fillIfUntouched(lonEl, "longitude", formatCoord(coords.longitude));
          coordsFilled = latFilled || lonFilled;
        }
        /* Si Josemi escribió unas coordenadas válidas distintas, el
           nombre debe corresponder a las suyas, no a las del GPS. */
        var typed = { latitude: latEl.value, longitude: lonEl.value };
        var effective = validCoords(typed)
          ? { latitude: Number(typed.latitude), longitude: Number(typed.longitude) }
          : coords;
        setStatus("Ubicación encontrada. Buscando el nombre en " + NOMINATIM_SOURCE_LABEL + "…", false);
        return reverseGeocodePlace(effective.latitude, effective.longitude,
          { fetchImpl: opts.fetchImpl, timeoutMs: opts.timeoutMs })
          .then(function(outcome){
            if (!stillCurrent(myRun)) return;
            if (outcome.error){
              setStatus(outcome.error + " Puedes corregir todo antes de guardar.", true);
              return;
            }
            var nameFilled = fillIfUntouched(titleEl, "title", outcome.result.name);
            var addressFilled = fillIfUntouched(addressEl, "address", outcome.result.address);
            if (nameFilled || addressFilled || coordsFilled){
              var message = "Nombre y ubicación rellenados desde tu posición; puedes corregirlos antes de guardar.";
              if (!nameFilled && titleEl && String(titleEl.value || "").trim()){
                message += " No he cambiado el nombre que ya habías escrito.";
              }
              setStatus(message, false);
              if (typeof opts.toast === "function"){
                try { opts.toast(message); } catch (e) { /* ya está visible en el formulario */ }
              }
            } else {
              setStatus("No he cambiado lo que ya habías escrito. Revisa el lugar y pulsa Guardar.", false);
            }
          });
      })
      .catch(function(err){
        if (!stillCurrent(myRun)) return;
        setStatus(((err && err.message) || geolocationErrorMessage(err)) +
          " Puedes rellenar el nombre y las coordenadas a mano, o pulsar «Usar mi ubicación» para reintentarlo.", true);
      });
  }

  function onLocate(){
    /* En un lugar nuevo, el botón reintenta el autorrelleno completo
       (coordenadas y nombre); editando, como hasta ahora: solo
       coordenadas y solo al pulsar. */
    if (opts.autoFill) return autoFillPlace(true);
    var myRun = ++runId;
    setBusy(true);
    setStatus("Obteniendo tu ubicación…", false);
    return requestCurrentPosition({ geolocation: opts.geolocation })
      .then(function(coords){
        if (!stillCurrent(myRun)) return;
        fillCoords(coords.latitude, coords.longitude,
          "Ubicación obtenida: " + formatCoord(coords.latitude) + ", " + formatCoord(coords.longitude) + ". Revisa el lugar y pulsa Guardar.");
      })
      .catch(function(err){
        if (!stillCurrent(myRun)) return;
        setStatus((err && err.message) || geolocationErrorMessage(err), true);
      })
      .then(function(){ setBusy(false); });
  }

  function onGeocode(){
    var myRun = ++runId;
    var query = String((addressEl && addressEl.value) || "").trim() ||
      String((titleEl && titleEl.value) || "").trim();
    if (resultsEl) resultsEl.innerHTML = "";
    lastResults = [];
    if (query.length < 3){
      setStatus("Escribe primero el nombre o la dirección del lugar (al menos 3 letras) y luego pulsa buscar.", true);
      return Promise.resolve();
    }
    setBusy(true);
    setStatus("Buscando «" + query + "» en " + NOMINATIM_SOURCE_LABEL + "…", false);
    return geocodePlace(query, { fetchImpl: opts.fetchImpl, timeoutMs: opts.timeoutMs })
      .then(function(outcome){
        if (!stillCurrent(myRun)) return;
        if (outcome.error){
          setStatus(outcome.error, true);
          return;
        }
        lastResults = outcome.results;
        if (lastResults.length === 1){
          var only = lastResults[0];
          fillCoords(only.latitude, only.longitude,
            "Encontrado en " + NOMINATIM_SOURCE_LABEL + ": " + only.label + " (" + formatCoord(only.latitude) + ", " + formatCoord(only.longitude) + "). Revisa y pulsa Guardar.");
          return;
        }
        setStatus("Se han encontrado " + lastResults.length + " sitios parecidos en " + NOMINATIM_SOURCE_LABEL + ". Toca el correcto:", false);
        if (resultsEl){
          resultsEl.innerHTML = lastResults.map(function(result, index){
            return "<button type=\"button\" class=\"places-coord-result\" data-places-result=\"" + index + "\">" +
              esc(result.label) + "<br><small>" + formatCoord(result.latitude) + ", " + formatCoord(result.longitude) + "</small></button>";
          }).join("");
        }
      })
      .then(function(){ setBusy(false); });
  }

  box.addEventListener("click", function(event){
    var target = event && event.target;
    var resultBtn = target && target.closest ? target.closest("[data-places-result]") : null;
    if (resultBtn){
      var chosen = lastResults[Number(resultBtn.getAttribute("data-places-result"))];
      if (chosen){
        runId++;
        if (addressEl && !String(addressEl.value || "").trim()) addressEl.value = chosen.label;
        fillCoords(chosen.latitude, chosen.longitude,
          "Coordenadas de «" + chosen.label + "» rellenadas desde " + NOMINATIM_SOURCE_LABEL + ". Revisa y pulsa Guardar.");
      }
      return undefined;
    }
    var actionBtn = target && target.closest ? target.closest("[data-places-action]") : null;
    if (!actionBtn) return undefined;
    var action = actionBtn.getAttribute("data-places-action");
    if (action === "locate") return onLocate();
    if (action === "geocode") return onGeocode();
    return undefined;
  });
  if (opts.autoFill){
    /* Sin esperar: el formulario se abre ya y se rellena cuando
       lleguen GPS y nombre. La promesa queda en el formulario solo
       para poder observarla en pruebas; la UI vive del estado. */
    form._placesAutoFill = autoFillPlace(false);
  }
  return true;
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
  placesMapHtml: placesMapHtml,
  /* Punto 15: coordenadas automáticas para el formulario. */
  roundCoord: roundCoord,
  formatCoord: formatCoord,
  geolocationErrorMessage: geolocationErrorMessage,
  requestCurrentPosition: requestCurrentPosition,
  buildNominatimUrl: buildNominatimUrl,
  parseNominatimResults: parseNominatimResults,
  geocodePlace: geocodePlace,
  /* Polish 107: nombre automático por geocodificación inversa. */
  buildNominatimReverseUrl: buildNominatimReverseUrl,
  parseNominatimReverse: parseNominatimReverse,
  reverseGeocodePlace: reverseGeocodePlace,
  coordToolsHtml: coordToolsHtml,
  attachCoordHelpers: attachCoordHelpers,
  NOMINATIM_SOURCE_LABEL: NOMINATIM_SOURCE_LABEL,
  NOMINATIM_TIMEOUT_MS: NOMINATIM_TIMEOUT_MS
});

})();
