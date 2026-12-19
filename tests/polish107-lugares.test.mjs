/* Polish 107 · Lugares visitados, petición de Josemi: «En lugares
   visitados, que se añada el nombre y la ubicación automáticamente».
   Al abrir el formulario de un lugar NUEVO se pide la ubicación sin
   pulsar botones y se rellenan coordenadas, nombre y dirección por
   geocodificación inversa de OpenStreetMap Nominatim (declarada en
   el propio formulario). Lo tecleado no se pisa, editar no
   autorrellena y cualquier fallo se dice en español dejando el
   formulario manual usable. Todo ficticio: dobles de geolocalización
   y de fetch, sin red y sin datos de nadie. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../places-map.js");
const P = globalThis.window.MiDiaPlacesMap;
const placesSource = await readFile(new URL("../places-map.js", import.meta.url), "utf8");
const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");
const stylesSource = await readFile(new URL("../styles.css", import.meta.url), "utf8");

/* Respuesta ficticia de Nominatim /reverse con el formato real. */
const REVERSE_OK = {
  place_id: 123456,
  licence: "Data © OpenStreetMap contributors, ODbL 1.0",
  lat: "36.7181234",
  lon: "-4.4075678",
  name: "Playa Ficticia del Ejemplo",
  display_name: "Playa Ficticia del Ejemplo, Calle Inventada, Barrio de Prueba, Ciudad Ficticia, Provincia Ficticia, España",
  address: {
    tourism: "Playa Ficticia del Ejemplo",
    road: "Calle Inventada",
    neighbourhood: "Barrio de Prueba",
    city: "Ciudad Ficticia",
    state: "Provincia Ficticia",
    country: "España",
  },
};
const GPS_OK = { coords: { latitude: 36.7181234, longitude: -4.4075678 } };

/* Formulario falso mínimo: campos con eventos «input» (para simular
   lo tecleado), caja de ayudas y clics delegados, como el real. */
function fakePlaceForm(values = {}) {
  const fields = {};
  for (const name of ["title", "address", "latitude", "longitude"]) {
    const listeners = {};
    fields[name] = {
      value: values[name] || "",
      parentElement: null,
      addEventListener(type, fn) { listeners[type] = fn; },
      type(text) {
        this.value = text;
        if (listeners.input) listeners.input();
      },
    };
  }
  let inserted = null;
  fields.longitude.parentElement = {
    insertAdjacentElement(position, el) { inserted = { position, el }; },
  };
  const statusEl = { textContent: "", className: "" };
  const resultsEl = { innerHTML: "" };
  const box = {
    className: "", innerHTML: "", isConnected: true, _click: null,
    querySelector(sel) {
      if (sel === "[data-places-status]") return statusEl;
      if (sel === "[data-places-results]") return resultsEl;
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { if (type === "click") box._click = fn; },
  };
  const form = {
    ownerDocument: {
      head: { appendChild() {} },
      getElementById() { return {}; },
      createElement() { return box; },
    },
    querySelector(sel) {
      const m = sel.match(/\[name="(\w+)"\]/);
      if (m) return fields[m[1]] || null;
      return null;
    },
    appendChild() {},
  };
  const click = (attrs) => box._click({
    target: {
      closest(sel) {
        if (sel === "[data-places-result]" && attrs.result !== undefined) {
          return { getAttribute: () => String(attrs.result) };
        }
        if (sel === "[data-places-action]" && attrs.action) {
          return { getAttribute: () => attrs.action };
        }
        return null;
      },
    },
  });
  return { form, fields, statusEl, resultsEl, box, click, inserted: () => inserted };
}

/* GPS que no responde hasta que la prueba lo ordena: permite teclear
   «antes de que llegue la respuesta», como haría Josemi. */
function deferredGeo() {
  let ok = null, fail = null, calls = 0;
  return {
    geolocation: {
      getCurrentPosition(done, error) { calls++; ok = done; fail = error; },
    },
    calls: () => calls,
    resolve(position = GPS_OK) { ok(position); },
    reject(code) { fail({ code }); },
  };
}

function reverseFetch(response = REVERSE_OK) {
  const urls = [];
  return {
    urls,
    fetchImpl: async (url) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => response };
    },
  };
}

test("alta nueva: al abrir pide la ubicación y rellena nombre, dirección y coordenadas", async () => {
  const fake = fakePlaceForm();
  const geo = deferredGeo();
  const net = reverseFetch();
  const toasts = [];
  const ok = P.attachCoordHelpers(fake.form, {
    toast: (m) => toasts.push(m),
    geolocation: geo.geolocation,
    fetchImpl: net.fetchImpl,
    autoFill: true,
  });
  assert.equal(ok, true);
  // Sin pulsar nada: ya se ha pedido el GPS y el estado lo dice.
  assert.equal(geo.calls(), 1);
  assert.match(fake.statusEl.textContent, /Buscando tu ubicación…/);
  // La declaración de privacidad está en el formulario desde el inicio.
  assert.match(fake.box.innerHTML, /se pide tu ubicación automáticamente/);
  assert.match(fake.box.innerHTML, /se envían tus coordenadas/);
  assert.match(fake.box.innerHTML, /OpenStreetMap Nominatim/);

  geo.resolve();
  await fake.form._placesAutoFill;

  assert.equal(fake.fields.latitude.value, "36.718123");
  assert.equal(fake.fields.longitude.value, "-4.407568");
  assert.equal(fake.fields.title.value, "Playa Ficticia del Ejemplo");
  assert.match(fake.fields.address.value, /Calle Inventada/);
  assert.match(fake.statusEl.textContent,
    /Nombre y ubicación rellenados desde tu posición; puedes corregirlos/);
  assert.ok(toasts.some((m) => /rellenados desde tu posición/.test(m)));
  // Una sola petición inversa, con coordenadas a 5 decimales (≈1 m).
  assert.equal(net.urls.length, 1);
  assert.match(net.urls[0], /^https:\/\/nominatim\.openstreetmap\.org\/reverse\?/);
  assert.match(net.urls[0], /lat=36\.71812/);
  assert.match(net.urls[0], /lon=-4\.40757/);
  assert.match(net.urls[0], /accept-language=es/);
});

test("no pisa lo tecleado antes de que llegue la respuesta", async () => {
  const fake = fakePlaceForm();
  const geo = deferredGeo();
  const net = reverseFetch();
  P.attachCoordHelpers(fake.form, {
    toast: () => {},
    geolocation: geo.geolocation,
    fetchImpl: net.fetchImpl,
    autoFill: true,
  });
  // Josemi escribe mientras el GPS aún busca.
  fake.fields.title.type("Mi sitio de siempre");
  fake.fields.latitude.type("40.416800");
  fake.fields.longitude.type("-3.703800");
  geo.resolve();
  await fake.form._placesAutoFill;
  assert.equal(fake.fields.title.value, "Mi sitio de siempre");
  assert.equal(fake.fields.latitude.value, "40.416800");
  assert.equal(fake.fields.longitude.value, "-3.703800");
  // La dirección, que no tocó, sí se rellena; y el nombre buscado
  // corresponde a SUS coordenadas, no a las del GPS.
  assert.match(fake.fields.address.value, /Calle Inventada/);
  assert.match(net.urls[0], /lat=40\.41680/);
  assert.match(fake.statusEl.textContent, /No he cambiado el nombre que ya habías escrito/);
});

test("lo tecleado y luego borrado tampoco se rellena encima", async () => {
  const fake = fakePlaceForm();
  const geo = deferredGeo();
  const net = reverseFetch();
  P.attachCoordHelpers(fake.form, {
    toast: () => {},
    geolocation: geo.geolocation,
    fetchImpl: net.fetchImpl,
    autoFill: true,
  });
  fake.fields.title.type("Algo");
  fake.fields.title.type("");
  geo.resolve();
  await fake.form._placesAutoFill;
  assert.equal(fake.fields.title.value, "");
  assert.equal(fake.fields.latitude.value, "36.718123"); // el resto sí
});

test("editar un lugar no autorrellena: ni GPS ni red hasta pulsar un botón", async () => {
  const fake = fakePlaceForm({
    title: "Sitio guardado", address: "Calle Vieja",
    latitude: "36.700000", longitude: "-4.400000",
  });
  let geoCalls = 0, fetchCalls = 0;
  P.attachCoordHelpers(fake.form, {
    toast: () => {},
    geolocation: { getCurrentPosition() { geoCalls++; } },
    fetchImpl: async () => { fetchCalls++; throw new Error("sin red en la prueba"); },
    autoFill: false,
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(geoCalls, 0);
  assert.equal(fetchCalls, 0);
  assert.equal(fake.fields.title.value, "Sitio guardado");
  assert.match(fake.box.innerHTML, /solo al pulsarlo/);
  // app.js solo activa el autorrelleno en alta nueva.
  assert.match(appSource, /attachCoordHelpers\(form,\{toast:toast,autoFill:!existing\}\)/);
});

test("permiso denegado: aviso claro, formulario manual y reintento con el botón", async () => {
  const fake = fakePlaceForm();
  let attempt = 0;
  const net = reverseFetch();
  const toasts = [];
  P.attachCoordHelpers(fake.form, {
    toast: (m) => toasts.push(m),
    geolocation: {
      getCurrentPosition(done, fail) {
        attempt++;
        if (attempt === 1) fail({ code: 1 });
        else done(GPS_OK);
      },
    },
    fetchImpl: net.fetchImpl,
    autoFill: true,
  });
  await fake.form._placesAutoFill;
  assert.match(fake.statusEl.textContent, /denegado el permiso de ubicación/);
  assert.match(fake.statusEl.textContent, /a mano/);
  assert.match(fake.statusEl.className, /places-coord-error/);
  assert.ok(toasts.some((m) => /denegado el permiso/.test(m)));
  // Nada rellenado, nada bloqueado: puede escribir a mano.
  assert.equal(fake.fields.title.value, "");
  assert.equal(fake.fields.latitude.value, "");
  assert.equal(net.urls.length, 0); // sin GPS no sale nada a Nominatim
  fake.fields.title.type("Escrito a mano");
  // Y el botón existente reintenta el autorrelleno completo sin
  // pisar el nombre ya escrito.
  await fake.click({ action: "locate" });
  assert.equal(fake.fields.title.value, "Escrito a mano");
  assert.equal(fake.fields.latitude.value, "36.718123");
  assert.match(fake.fields.address.value, /Calle Inventada/);
});

test("timeout del GPS: aviso en español y campos manuales", async () => {
  const fake = fakePlaceForm();
  const net = reverseFetch();
  P.attachCoordHelpers(fake.form, {
    toast: () => {},
    geolocation: { getCurrentPosition(done, fail) { fail({ code: 3 }); } },
    fetchImpl: net.fetchImpl,
    autoFill: true,
  });
  await fake.form._placesAutoFill;
  assert.match(fake.statusEl.textContent, /tardado demasiado/);
  assert.match(fake.statusEl.className, /places-coord-error/);
  assert.equal(fake.fields.title.value, "");
  assert.equal(net.urls.length, 0);
});

test("sin conexión para el nombre: coordenadas rellenadas y aviso, sin inventar nombre", async () => {
  const fake = fakePlaceForm();
  P.attachCoordHelpers(fake.form, {
    toast: () => {},
    geolocation: { getCurrentPosition(done) { done(GPS_OK); } },
    fetchImpl: async () => { throw new TypeError("Failed to fetch"); },
    autoFill: true,
  });
  await fake.form._placesAutoFill;
  assert.equal(fake.fields.latitude.value, "36.718123");
  assert.equal(fake.fields.longitude.value, "-4.407568");
  assert.equal(fake.fields.title.value, "");
  assert.match(fake.statusEl.textContent, /hace falta conexión/);
  assert.match(fake.statusEl.textContent, /Escribe el nombre a mano/);
});

test("Nominatim sin nombre para el punto: se dice y no se inventa nada", async () => {
  const fake = fakePlaceForm();
  const net = reverseFetch({ error: "Unable to geocode" });
  P.attachCoordHelpers(fake.form, {
    toast: () => {},
    geolocation: { getCurrentPosition(done) { done(GPS_OK); } },
    fetchImpl: net.fetchImpl,
    autoFill: true,
  });
  await fake.form._placesAutoFill;
  assert.equal(fake.fields.title.value, "");
  assert.equal(fake.fields.latitude.value, "36.718123");
  assert.match(fake.statusEl.textContent, /no ha encontrado un nombre para tu posición/);
});

test("parseNominatimReverse: sitio, calle+localidad, basura y recorte a 200", () => {
  assert.deepEqual(P.parseNominatimReverse(REVERSE_OK), {
    name: "Playa Ficticia del Ejemplo",
    address: REVERSE_OK.display_name,
  });
  const street = P.parseNominatimReverse({
    display_name: "Calle Inventada 3, Ciudad Ficticia, España",
    address: { road: "Calle Inventada", house_number: "3", city: "Ciudad Ficticia", country: "España" },
  });
  assert.equal(street.name, "Calle Inventada 3, Ciudad Ficticia");
  const town = P.parseNominatimReverse({
    display_name: "Pueblo Ficticio, España",
    address: { village: "Pueblo Ficticio", country: "España" },
  });
  assert.equal(town.name, "Pueblo Ficticio");
  assert.equal(P.parseNominatimReverse({ error: "Unable to geocode" }), null);
  assert.equal(P.parseNominatimReverse(null), null);
  assert.equal(P.parseNominatimReverse({}), null);
  const long = P.parseNominatimReverse({
    name: "X".repeat(300),
    display_name: "Y".repeat(300),
    address: {},
  });
  assert.equal(long.name.length, 200);
  assert.equal(long.address.length, 200);
});

test("reverseGeocodePlace: coordenadas inválidas no salen a la red", async () => {
  let calls = 0;
  const outcome = await P.reverseGeocodePlace(200, 0, {
    fetchImpl: async () => { calls++; return { ok: true, json: async () => REVERSE_OK }; },
  });
  assert.equal(calls, 0);
  assert.match(outcome.error, /no son válidas/);
  const http = await P.reverseGeocodePlace(36.718123, -4.407568, {
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }),
  });
  assert.match(http.error, /no ha respondido bien \(error 503\)/);
});

test("fuente declarada en la UI y objetivos táctiles e inputs legibles", () => {
  const auto = P.coordToolsHtml(true);
  assert.match(auto, /Nombre y ubicación automáticos/);
  assert.match(auto, /se envían tus coordenadas/);
  assert.match(auto, /OpenStreetMap Nominatim/);
  assert.match(auto, /nada se guarda hasta que pulses Guardar/);
  assert.match(auto, /aria-live="polite"/);
  const manual = P.coordToolsHtml(false);
  assert.match(manual, /solo al pulsarlo/);
  assert.doesNotMatch(manual, /automáticamente/);
  // Botones de las ayudas ≥44 px y resultado tocable ≥44 px.
  assert.match(placesSource, /\.places-coord-btn\{[^}]*min-height:44px/);
  assert.match(placesSource, /\.places-coord-result\{[^}]*min-height:44px/);
  // Inputs del formulario a 16 px en móvil (sin zoom de iOS).
  assert.match(stylesSource, /\.field input,\.field select,\.field textarea\{font-size:16px\}/);
  // Sin diálogos nativos en el módulo.
  assert.doesNotMatch(placesSource, /\bconfirm\s*\(|\bprompt\s*\(/);
});
