/* Auditoría 4 · test.111: fuentes externas.
   - Goleadores: respuesta ESPN 200 con tablas vacías no sobrescribe
     la última buena (E-3); tablas parciales conservadas y declaradas.
   - Cachés con fecha futura no son frescas (E-6) en Deportes y
     Gasolineras, con tolerancia de 5 minutos.
   - Nominatim con timeout de 10 s y error en español con reintento (E-4).
   - Noticias sin red: cortocircuito persistente con backoff, un
     ciclo en marcha y un intento por proxy; manual nunca bloqueado.
   - Insignias/pastillas del mapa de gasolineras ≥44 px reales y
     precio ≥11 px reales a 360/390 (accesibilidad P1).
   - Enlace «Fuente ↗» solo http(s) y estado de partido en español.
   Datos ficticios; fetch siempre es un doble, sin red real. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../news96.js");
await import("../sports.js");
await import("../gas.js");
await import("../places-map.js");
const N = globalThis.window.MiDiaNews96;
const Sports = globalThis.window.MiDiaSports;
const P = Sports.pure;
const G = globalThis.window.MiDiaGas;
const Places = globalThis.window.MiDiaPlacesMap;

const NOW = Date.parse("2026-12-19T10:00:00Z");
const iso = (ms) => new Date(ms).toISOString();
const leaderRow = (player, value) => ({ player, team: "Equipo Ficticio", value, display: String(value) });
const goodTables = () => ({
  goals: [leaderRow("Delantero Ficticio", 10)],
  assists: [leaderRow("Centrocampista Ficticio", 7)],
  cleanSheets: [leaderRow("Portero Ficticio", 5)]
});
const emptyTables = () => ({ goals: [], assists: [], cleanSheets: [] });

/* ---------- Goleadores (E-3) ---------- */

test("goleadores: respuesta vacía conserva la última tabla buena con su fecha", () => {
  const existing = { fetchedAt: iso(NOW - 3600000), league: "esp.1", tables: goodTables() };
  const decision = P.leadersEntryDecision(existing, emptyTables(), "esp.1", iso(NOW));
  assert.equal(decision.keepExisting, true);
  assert.equal(decision.entry, existing, "No se sobrescribe ni se renueva la fecha");
  assert.equal(decision.emptyResponse, true);
});

test("goleadores: tabla parcial conserva las que faltan y lo declara", () => {
  const existing = { fetchedAt: iso(NOW - 3600000), league: "esp.1", tables: goodTables() };
  const partial = { goals: [leaderRow("Nuevo Ficticio", 11)], assists: [], cleanSheets: [] };
  const decision = P.leadersEntryDecision(existing, partial, "esp.1", iso(NOW));
  assert.equal(decision.keepExisting, false);
  assert.equal(decision.entry.tables.goals[0].player, "Nuevo Ficticio");
  assert.equal(decision.entry.tables.assists[0].player, "Centrocampista Ficticio", "Asistencias conservadas");
  assert.deepEqual(decision.entry.conservedTables, ["assists", "cleanSheets"]);
  assert.equal(decision.entry.conservedAt, existing.fetchedAt);
  const html = P.leadersContentHTML(decision.entry);
  assert.match(html, /La fuente no ha devuelto Asistencias, Porterías a cero en esta consulta: se conserva la tabla anterior del/);
});

test("goleadores: sin tabla anterior, la vacía se guarda declarada (sin inventar)", () => {
  const decision = P.leadersEntryDecision(null, emptyTables(), "esp.1", iso(NOW));
  assert.equal(decision.keepExisting, false);
  assert.equal(decision.emptyResponse, true);
  assert.match(P.leadersContentHTML(decision.entry), /Sin tablas en esta consulta/);
});

/* ---------- Cachés futuras (E-6) ---------- */

test("Deportes: fecha futura no es fresca; tolerancia de 5 minutos", () => {
  assert.equal(P.isCacheFresh(iso(NOW - 10 * 60000), 30 * 60000, NOW), true);
  assert.equal(P.isCacheFresh(iso(NOW + 4 * 60000), 30 * 60000, NOW), true, "Desfase normal");
  assert.equal(P.isCacheFresh(iso(NOW + 6 * 60000), 30 * 60000, NOW), false, "Edad negativa no es frescura");
  assert.equal(P.isCacheFresh(iso(NOW + 2 * 3600000), 6 * 3600000, NOW), false);
  assert.equal(P.isCacheFresh("no es fecha", 30 * 60000, NOW), false);
  assert.equal(P.clockSuspectCache(iso(NOW + 3600000), NOW), true);
  assert.match(P.clockSuspectNote(iso(NOW + 3600000), NOW), /reloj puede estar atrasado/);
  assert.equal(P.isLeadersCacheFresh({ fetchedAt: iso(NOW + 3600000) }, NOW), false);
  assert.equal(P.isLeadersCacheFresh({ fetchedAt: iso(NOW - 10 * 60000) }, NOW), true);
});

test("Gasolineras: refreshDue/isStale con marca futura refrescan y avisan", () => {
  assert.equal(G.refreshDue(NOW + 3600000, NOW, true), true, "Marca futura: toca refrescar");
  assert.equal(G.refreshDue(NOW + 4 * 60000, NOW, true), false, "Dentro de la tolerancia");
  assert.equal(G.refreshDue(NOW - 31 * 60000, NOW, true), true);
  assert.equal(G.refreshDue(NOW + 3600000, NOW, false), false, "Oculto: sin trabajo en segundo plano");
  assert.equal(G.nextRefreshInMs(NOW + 3600000, NOW), 0);
  assert.equal(G.isStale(new Date(NOW + 3600000), NOW), true, "Fecha futura no se presenta como actual");
  assert.equal(G.isStale(new Date(NOW - 3600000), NOW), false);
  assert.equal(G.isFreshMs(NOW + 3600000, 30 * 60000, NOW), false);
});

/* ---------- Nominatim con timeout (E-4) ---------- */

test("Nominatim búsqueda colgada: timeout, abort y error en español con reintento", async () => {
  let seenSignal = null;
  const hanging = (url, init) => { seenSignal = init.signal; return new Promise(() => {}); };
  const started = Date.now();
  const outcome = await Places.geocodePlace("Lugar Ficticio", { fetchImpl: hanging, timeoutMs: 30 });
  assert.ok(Date.now() - started < 2000, "No se queda «buscando…» indefinido");
  assert.match(outcome.error, /ha tardado más de .* en responder y la búsqueda se ha cancelado/);
  assert.match(outcome.error, /pulsa «Buscar coordenadas por nombre» para reintentarlo/);
  assert.equal(seenSignal.aborted, true, "La petición se aborta de verdad");
  assert.equal(Places.NOMINATIM_TIMEOUT_MS, 10000);
});

test("Nominatim inversa colgada: timeout declarado y coordenadas conservadas", async () => {
  const hanging = () => new Promise(() => {});
  const outcome = await Places.reverseGeocodePlace(36.51, -4.88, { fetchImpl: hanging, timeoutMs: 30 });
  assert.match(outcome.error, /ha tardado más de .* al buscar el nombre/);
  assert.match(outcome.error, /«Usar mi ubicación» para reintentarlo; las coordenadas ya están rellenadas/);
  const ok = await Places.geocodePlace("Lugar Ficticio", {
    fetchImpl: async () => ({ ok: true, json: async () => [{ display_name: "Lugar Ficticio", lat: "36.51", lon: "-4.88" }] })
  });
  assert.equal(ok.results[0].label, "Lugar Ficticio", "La vía normal sigue funcionando");
});

/* ---------- Noticias sin red: cortocircuito ---------- */

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    map
  };
}

test("cortocircuito: un ciclo en marcha; los renders concurrentes no duplican", () => {
  N._test.resetNewsCircuit(fakeStorage());
  assert.equal(N.newsAttemptAllowed(0, 0, NOW), true, "Primer ciclo automático");
  assert.equal(N.newsAttemptAllowed(0, 0, NOW + 1000), false, "Concurrente: bloqueado");
  assert.equal(N.newsAttemptAllowed(0, 0, NOW + N.NEWS_CYCLE_LEASE_MS + 1000), true, "Tras la reserva, otro ciclo");
});

test("cortocircuito: tras fallo total manda el backoff aunque se reabra la app", () => {
  const storage = fakeStorage();
  N._test.resetNewsCircuit(storage);
  assert.equal(N.registerNewsAttempt(NOW).allowed, true);
  N.registerNewsFailure(NOW + 5000);
  assert.equal(N.newsAttemptAllowed(0, 0, NOW + 10000), false, "Backoff de 30 s sin cumplir");
  /* Reapertura: estado nuevo en memoria, mismo almacenamiento. */
  N._test.resetNewsCircuit(storage);
  const snapshot = N.newsCircuitSnapshot(NOW + 10000);
  assert.equal(snapshot.failures, 1);
  assert.equal(snapshot.blocked, true);
  assert.equal(N.newsAttemptAllowed(0, 0, NOW + 10000), false, "Reabrir Inicio no relanza proxies");
  assert.equal(N.newsAttemptAllowed(0, 0, NOW + 5000 + 30000), true, "Cumplido el backoff, sí");
  /* Solo contadores y marcas: ningún dato personal persistido. */
  const persisted = JSON.parse([...storage.map.values()][0]);
  assert.deepEqual(Object.keys(persisted).sort(),
    ["failures", "lastAttemptAt", "lastFailureAt", "lastSuccessAt"]);
});

test("cortocircuito: manual nunca bloqueado y el éxito lo limpia", () => {
  N._test.resetNewsCircuit(fakeStorage());
  N.registerNewsFailure(NOW);
  N.registerNewsFailure(NOW + 1000);
  assert.equal(N.registerNewsAttempt(NOW + 2000).allowed, false);
  assert.equal(N.registerNewsAttempt(NOW + 2000, { manual: true }).allowed, true, "Refresco manual explícito");
  N.registerNewsSuccess(NOW + 3000);
  assert.equal(N.newsCircuitSnapshot(NOW + 3000).failures, 0);
  assert.equal(N.newsAttemptAllowed(0, 0, NOW + 3000 + N.NEWS_CYCLE_LEASE_MS), true);
});

test("cortocircuito: newsFailureMessage registra el fallo de Inicio (puente app.js)", () => {
  const storage = fakeStorage();
  N._test.resetNewsCircuit(storage);
  const msg = N.newsFailureMessage(2, NOW, NOW);
  assert.match(msg, /próximo intento automático/);
  N._test.resetNewsCircuit(storage);
  assert.equal(N.newsCircuitSnapshot(NOW + 1000).failures, 2, "Persistido tras reabrir");
  assert.equal(N.newsAttemptAllowed(0, 0, NOW + 1000), false);
});

test("Deportes noticias: un intento por proxy y ciclo compartido entre llamadas", async () => {
  N._test.resetNewsCircuit(fakeStorage());
  const originalFetch = globalThis.fetch;
  const urls = [];
  try {
    globalThis.fetch = async (url) => { urls.push(String(url)); throw new Error("Failed to fetch"); };
    const [a, b] = await Promise.all([P.fetchSportsNews(), P.fetchSportsNews()]);
    assert.equal(a, b, "Dos llamadas concurrentes comparten ciclo");
    assert.equal(a.items.length, 0);
    assert.equal(a.errors.length, 7);
    const proxyCalls = urls.filter((u) => u.includes("proxy.cors.dev") || u.includes("allorigins"));
    assert.equal(proxyCalls.length, 14, "7 fuentes × 2 proxies × 1 intento, sin reintento inmediato");
    assert.equal(urls.filter((u) => u.includes("raw.githubusercontent")).length, 1, "Robot una vez");
    assert.equal(N.newsCircuitSnapshot().failures, 1, "Fallo total registrado en el cortocircuito");
  } finally {
    globalThis.fetch = originalFetch;
    N._test.resetNewsCircuit(fakeStorage());
  }
});

/* ---------- Fuente y estado (estático 1 y 2) ---------- */

test("enlace «Fuente ↗»: solo http(s), javascript:/data:/disfrazados quedan en #", () => {
  const card = (url) => P.eventCard(
    { id: "e1", title: "Equipo A vs Equipo B", home: "Equipo A", away: "Equipo B",
      date: "2026-12-20T20:00:00Z", status: "Programado", competition: "Liga ficticia",
      source: "ESPN", url }, {});
  assert.match(card("https://www.espn.com/partido"), /href="https:\/\/www\.espn\.com\/partido"/);
  for (const bad of ["javascript:alert(1)", "data:text/html,<b>x</b>", " java\tscript:alert(1)",
                     "//evil.example/x", "ftp://example.com", "", null, 42]) {
    assert.match(card(bad), /href="#"[^>]*>Fuente ↗/, String(bad));
    assert.equal(P.isHttpUrl(bad), false, String(bad));
  }
});

test("estado de partido: traducciones y genérico en español, status no-string no lanza", () => {
  const label = (status, extra = {}) => P.statusLabel({ status, competition: "Liga ficticia", ...extra });
  assert.equal(label("ET"), "Prórroga");
  assert.equal(label("Extra Time"), "Prórroga");
  assert.equal(label("Break Time"), "Descanso");
  assert.equal(label("Awaiting Updates"), "Por confirmar");
  assert.equal(label("In Progress"), "En directo");
  assert.equal(label("Full Time"), "Finalizado");
  assert.equal(label("After Extra Time"), "Finalizado", "No se confunde con prórroga en curso");
  assert.equal(label("Próximo"), "Próximo");
  assert.equal(label("Estado Inventado En Inglés"), "Por confirmar");
  assert.equal(label("Estado Inventado", { result: "1 - 0" }), "En juego");
  for (const bad of [42, null, undefined, {}, ["ET"]]) {
    assert.equal(label(bad), "Por confirmar", String(bad));
  }
});

/* ---------- Mapa de gasolineras: objetivo táctil ---------- */

function fakeGasRoot() {
  const els = {};
  const elFor = (id) => els[id] || (els[id] = {
    id, value: "", innerHTML: "", textContent: "",
    getAttribute: () => null, setAttribute() {}, closest: () => null
  });
  return {
    innerHTML: "", _gasBound: false,
    querySelector: (sel) => (typeof sel === "string" && sel[0] === "#" ? elFor(sel.slice(1)) : null),
    querySelectorAll: () => [],
    addEventListener() {},
    contains: () => true
  };
}

test("mapa gasolineras: toque ≥44 px reales y precio ≥11 px a 360 y 390", async () => {
  const fixture = {
    Fecha: "19/12/2026 05:20:06",
    ListaEESSPrecio: [9001, 9002, 9003].map((id, i) => ({
      IDEESS: String(id), "Dirección": "Calle Ficticia " + id, Horario: "L-D: 24H",
      Latitud: "36,51" + i + "0", Localidad: "Marbella", "Longitud (WGS84)": "-4,88" + i + "0",
      Municipio: "Marbella", Provincia: "Málaga", "Rótulo": "FICTICIA " + id,
      "Precio Gasolina 95 E5": "1,4" + i + "9", "Precio Gasoleo A": "1,389"
    }))
  };
  const root = fakeGasRoot();
  G._test.clearSessionCache();
  G.mount(root, {
    coords: { lat: 36.51, lon: -4.88 }, favorites: [],
    fetch: async () => ({ ok: true, status: 200, json: async () => fixture })
  });
  await new Promise((r) => setTimeout(r, 30));
  G.unmount();
  const html = root.innerHTML;
  assert.match(html, /gas-map-point/);
  /* Escalas medidas en la auditoría: tarjeta 308 px a 360 y 332 a 390
     sobre viewBox 360. */
  for (const scale of [308 / 360, 332 / 390]) {
    const touch = [...html.matchAll(/<circle[^>]* r="(\d+)" fill="transparent"\/>/g)]
      .map((m) => Number(m[1]) * 2 * scale);
    assert.ok(touch.length >= 3, "Círculos de toque presentes");
    assert.ok(Math.min(...touch) >= 44, "Toque real mínimo " + Math.min(...touch).toFixed(1) + " px");
    const priceFonts = [...html.matchAll(/font-size="(\d+)" font-weight="700" fill="#fff">1,4/g)]
      .map((m) => Number(m[1]) * scale);
    assert.ok(priceFonts.length >= 3);
    assert.ok(Math.min(...priceFonts) >= 11, "Precio real mínimo " + Math.min(...priceFonts).toFixed(1) + " px");
  }
  assert.match(html, /r="11" fill="var\(--accent\)"/, "Insignia de puesto mayor");
  assert.match(html, /aria-label="La más barata del radio/, "aria-label intacto");
});

/* ---------- Integración Deportes: goleadores vacíos + noticias ---------- */

function fakeSportsRoot() {
  const elements = new Map();
  const handlers = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, classList: { toggle() {} } });
  return {
    innerHTML: "", handlers, elements,
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector(sel) {
      if (!elements.has(sel)) elements.set(sel, element());
      return elements.get(sel);
    },
    querySelectorAll: () => []
  };
}
async function waitFor(check, message) {
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.fail(message);
}

test("integración: ESPN 200 vacío no pisa goleadores ni su fecha; se declara", async () => {
  N._test.resetNewsCircuit(fakeStorage());
  const originalFetch = globalThis.fetch;
  const nowIso = new Date().toISOString();
  const root = fakeSportsRoot();
  let saved = null;
  const existing = { fetchedAt: iso(Date.now() - 3600000), league: "esp.1", tables: goodTables() };
  try {
    globalThis.fetch = async () => { throw new Error("Sin red en el test"); };
    await Sports.mount(root, {
      cache: { "football:featured:0:Baseball": { fetchedAt: nowIso, events: [{ id: "e1", title: "Equipo A vs Equipo B", date: nowIso, status: "Programado", competition: "Liga ficticia", source: "ESPN" }] } },
      newsCache: { fetchedAt: nowIso, items: [], errors: [] },
      leadersCache: { "esp.1": existing },
      todayCache: { fetchedAt: nowIso, events: [], errors: [] },
      standingsCache: {}
    }, async (s) => { saved = s; }, []);
    const status = root.querySelector("#sportsLeadersStatus");
    const content = root.querySelector("#sportsLeadersContent");
    /* ESPN responde 200 pero sin categorías en /leaders ni /statistics. */
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ leaders: { categories: [] } }) });
    await root.handlers.click({ target: { closest: (sel) => (sel === "[data-leaders-refresh]" ? {} : null) } });
    await waitFor(() => /ha respondido sin datos/.test(status.textContent), "Debe declararse la respuesta vacía");
    assert.match(status.textContent, /Se conservan las últimas tablas guardadas/);
    assert.match(content.innerHTML, /Delantero Ficticio/, "La tabla buena sigue en pantalla");
    assert.ok(!saved || saved.leadersCache?.["esp.1"]?.fetchedAt === existing.fetchedAt,
      "No se guarda una tabla vacía con fecha nueva");
  } finally {
    globalThis.fetch = originalFetch;
    N._test.resetNewsCircuit(fakeStorage());
  }
});

test("código: mount automático de noticias pasa por el cortocircuito (no force)", async () => {
  const code = await readFile(new URL("../sports.js", import.meta.url), "utf8");
  assert.match(code, /refreshNews\(false\)\.catch/, "Al abrir Deportes, automático con puerta");
  assert.doesNotMatch(code, /newsAge>60\*60\*1000\)refreshNews\(true\)/);
  const rss = code.slice(code.indexOf("async function fetchRSSWithFallback"), code.indexOf("function newsCircuit"));
  assert.doesNotMatch(rss, /attempt<2/, "Sin segundo intento inmediato por proxy");
});
