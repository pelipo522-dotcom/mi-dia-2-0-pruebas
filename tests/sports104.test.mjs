/* Pruebas del punto 20 (test.104): goleadores, asistencias y porterías
   a cero en Deportes. Fixtures ficticios con la forma esperada de la
   respuesta de ESPN (leaders.categories[].leaders[] con
   athlete.displayName, team.displayName y value/displayValue); ningún
   jugador ni cifra es real y no hay red real: fetch siempre es un doble. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

globalThis.window = globalThis.window || {};
await import("../sports.js");
const Sports = globalThis.window.MiDiaSports;
const P = Sports.pure;

function leader(player, team, value) {
  return {
    displayValue: String(value),
    value,
    athlete: { displayName: player },
    team: { displayName: team }
  };
}
function fixtureLeaders() {
  return {
    leaders: {
      categories: [
        { name: "goals", displayName: "Goals", leaders: [
          leader("Delantero Ficticio B", "Equipo Azul", 9),
          leader("Delantero Ficticio A", "Equipo Rojo", 12),
          leader("Delantero Ficticio C", "Equipo Verde", 9),
          leader("Delantero Ficticio A", "Equipo Rojo", 12)
        ] },
        { name: "assists", displayName: "Assists", leaders: [
          leader("Centrocampista Ficticio", "Equipo Azul", 7),
          leader("Extremo Ficticio", "Equipo Rojo", 8)
        ] },
        { name: "cleanSheets", displayName: "Clean Sheets", leaders: [
          leader("Portero Ficticio Uno", "Equipo Rojo", 6),
          leader("Portero Ficticio Dos", "Equipo Azul", 5)
        ] },
        /* Categorías que NO deben colarse en las tres tablas. */
        { name: "goalsAgainst", displayName: "Goals Against", leaders: [leader("Portero Ficticio Uno", "Equipo Rojo", 20)] },
        { name: "ownGoals", displayName: "Own Goals", leaders: [leader("Defensa Ficticio", "Equipo Verde", 2)] },
        { name: "saves", displayName: "Saves", leaders: [leader("Portero Ficticio Dos", "Equipo Azul", 61)] }
      ]
    }
  };
}
function fakeRoot() {
  const elements = new Map();
  const handlers = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { toggle() {} } });
  return {
    innerHTML: "",
    handlers,
    elements,
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector(sel) {
      if (!elements.has(sel)) elements.set(sel, element());
      return elements.get(sel);
    },
    querySelectorAll() { return []; }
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
function freshSettings(extra = {}) {
  const now = new Date().toISOString();
  return {
    cache: { "football:featured:0:": { fetchedAt: now, events: [{ id: "e1", title: "Equipo Azul vs Equipo Rojo", date: now, status: "Programado", competition: "Liga ficticia", source: "ESPN" }] } },
    newsCache: { fetchedAt: now, items: [], errors: [] },
    ...extra
  };
}

test("parseLeaders extrae las tres tablas, ordena por cifra y desempata por nombre", () => {
  const tables = P.parseLeaders(fixtureLeaders());
  assert.deepEqual(tables.goals.map((r) => [r.player, r.team, r.value]), [
    ["Delantero Ficticio A", "Equipo Rojo", 12],
    ["Delantero Ficticio B", "Equipo Azul", 9],
    ["Delantero Ficticio C", "Equipo Verde", 9]
  ], "Orden descendente, empate alfabético y sin duplicados");
  assert.deepEqual(tables.assists.map((r) => r.player), ["Extremo Ficticio", "Centrocampista Ficticio"]);
  assert.deepEqual(tables.cleanSheets.map((r) => [r.player, r.value]), [
    ["Portero Ficticio Uno", 6],
    ["Portero Ficticio Dos", 5]
  ]);
  assert.ok(!JSON.stringify(tables).includes("Defensa Ficticio"), "Los goles en propia puerta no son goleadores");
  assert.ok(!tables.cleanSheets.some((r) => r.value === 61), "Las paradas no son porterías a cero");
  assert.ok(!tables.goals.some((r) => r.value === 20), "Los goles en contra no son goles");
});

test("parseLeaders acepta el contenedor categories y displayValue sin value", () => {
  const tables = P.parseLeaders({ categories: [
    { name: "topScorers", displayName: "Top Scorers", leaders: [
      { displayValue: "4", athlete: { fullName: "Jugador Ficticio" }, team: { name: "Equipo Ficticio" } },
      { displayValue: "sin cifra", athlete: { displayName: "Jugador Sin Dato" }, team: { displayName: "Equipo Ficticio" } },
      { value: 3, team: { displayName: "Equipo Ficticio" } }
    ] }
  ] });
  assert.deepEqual(tables.goals, [{ player: "Jugador Ficticio", team: "Equipo Ficticio", value: 4, display: "4" }]);
  assert.deepEqual(tables.assists, []);
  assert.deepEqual(tables.cleanSheets, []);
});

test("competición sin porterías a cero: se declara, no se inventa", () => {
  const fixture = fixtureLeaders();
  fixture.leaders.categories = fixture.leaders.categories.filter((c) => c.name !== "cleanSheets");
  const tables = P.parseLeaders(fixture);
  assert.equal(tables.cleanSheets.length, 0);
  const html = P.leadersContentHTML({ fetchedAt: new Date().toISOString(), league: "esp.copa_del_rey", tables });
  assert.match(html, /Goleadores/);
  assert.match(html, /Asistencias/);
  assert.match(html, /Porterías a cero/);
  assert.match(html, /La fuente no publica porterías a cero para esta competición\./);
  assert.doesNotMatch(html, /Portero Ficticio Uno/, "Sin categoría no aparece ningún portero inventado");
});

test("respuesta vacía o irreconocible: tablas vacías y mensaje honesto", () => {
  for (const json of [null, {}, { leaders: {} }, { leaders: { categories: [] } }, "texto"]) {
    assert.deepEqual(P.parseLeaders(json), { goals: [], assists: [], cleanSheets: [] });
  }
  const html = P.leadersContentHTML({ fetchedAt: new Date().toISOString(), league: "eng.fa", tables: { goals: [], assists: [], cleanSheets: [] } });
  assert.match(html, /La fuente no ha devuelto goleadores, asistencias ni porterías a cero/);
  assert.match(P.leadersContentHTML(null), /Todavía no hay tablas guardadas/);
});

test("los endpoints son los de ESPN para la liga elegida y la caché dura 45 minutos", () => {
  assert.deepEqual(P.leadersUrls("esp.1"), [
    "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/leaders",
    "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/statistics"
  ]);
  assert.equal(P.LEADERS_CACHE_MS, 45 * 60 * 1000);
  const now = Date.now();
  assert.equal(P.isLeadersCacheFresh({ fetchedAt: new Date(now - 44 * 60000).toISOString() }, now), true);
  assert.equal(P.isLeadersCacheFresh({ fetchedAt: new Date(now - 46 * 60000).toISOString() }, now), false);
  assert.equal(P.isLeadersCacheFresh(null, now), false);
  assert.equal(P.isLeadersCacheFresh({ fetchedAt: "no es fecha" }, now), false);
});

test("el panel ofrece las competiciones ya seguidas y declara fuente y caché", () => {
  const html = Sports.render({}, []);
  assert.match(html, /Goleadores, asistencias y porterías a cero/);
  assert.match(html, /id="sportsLeadersLeague"/);
  assert.match(html, /value="esp\.1" selected>LaLiga · España/);
  assert.match(html, /value="uefa\.champions" >Champions League/);
  assert.match(html, /value="esp\.2" >LaLiga Hypermotion · España/);
  assert.match(html, /data-leaders-refresh/);
  assert.match(html, /caché de 45 minutos/);
  assert.match(html, /Sin descargar/);
});

test("fetchLeaders completa la tabla que falte con el segundo endpoint", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).endsWith("/leaders")) {
      const fixture = fixtureLeaders();
      fixture.leaders.categories = fixture.leaders.categories.filter((c) => c.name !== "cleanSheets");
      return { ok: true, json: async () => fixture };
    }
    return { ok: true, json: async () => ({ categories: [
      { name: "cleanSheets", displayName: "Clean Sheets", leaders: [leader("Portero Ficticio Tres", "Equipo Verde", 4)] }
    ] }) };
  };
  try {
    const tables = await P.fetchLeaders("esp.1");
    assert.equal(calls.length, 2);
    assert.equal(tables.goals[0].player, "Delantero Ficticio A");
    assert.deepEqual(tables.cleanSheets.map((r) => r.player), ["Portero Ficticio Tres"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("error de red: mensaje en español y se conserva la última tabla con su fecha", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Failed to fetch"); };
  try {
    await assert.rejects(() => P.fetchLeaders("esp.1"), /No se pudo conectar con ESPN/);

    const oldFetchedAt = new Date(Date.now() - 2 * 3600000).toISOString();
    const root = fakeRoot();
    let saved = null;
    await Sports.mount(root, freshSettings({
      leadersCache: { "esp.1": { fetchedAt: oldFetchedAt, league: "esp.1", tables: P.parseLeaders(fixtureLeaders()) } }
    }), async (s) => { saved = s; }, []);
    const status = root.querySelector("#sportsLeadersStatus");
    const content = root.querySelector("#sportsLeadersContent");
    await waitFor(() => /Se conservan las últimas tablas guardadas/.test(status.textContent), "El error debe conservar la tabla anterior");
    assert.match(status.textContent, /No se pudo actualizar/);
    assert.match(status.textContent, /reintentarlo/);
    assert.doesNotMatch(status.textContent, /Failed to fetch/, "Sin texto técnico en inglés");
    assert.match(content.innerHTML, /Delantero Ficticio A/, "La última tabla buena sigue visible");
    assert.ok(!saved?.leadersCache?.["esp.1"] || saved.leadersCache["esp.1"].fetchedAt === oldFetchedAt, "La caché buena no se pisa con el error");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("cambiar de competición consulta ESPN, pinta las tres tablas y guarda la caché", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /soccer\/eng\.1\/leaders$/);
    return { ok: true, json: async () => fixtureLeaders() };
  };
  try {
    const root = fakeRoot();
    let saved = null;
    await Sports.mount(root, freshSettings({
      leadersCache: { "esp.1": { fetchedAt: new Date().toISOString(), league: "esp.1", tables: P.parseLeaders(fixtureLeaders()) } }
    }), async (s) => { saved = s; }, []);
    root.handlers.change({ target: { id: "sportsLeadersLeague", value: "eng.1" } });
    const status = root.querySelector("#sportsLeadersStatus");
    const content = root.querySelector("#sportsLeadersContent");
    await waitFor(() => /Tablas actualizadas/.test(status.textContent), "La consulta de la nueva competición debe terminar");
    assert.match(content.innerHTML, /Goleadores/);
    assert.match(content.innerHTML, /Delantero Ficticio A/);
    assert.match(content.innerHTML, /Equipo Rojo/);
    assert.match(content.innerHTML, /Portero Ficticio Uno/);
    assert.equal(saved.leadersCache["eng.1"].tables.goals[0].value, 12);
    assert.ok(saved.leadersCache["eng.1"].fetchedAt, "La fecha de actualización se guarda y se muestra");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("sports.js no usa confirm() ni prompt() nativos", async () => {
  const code = (await read("sports.js")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /confirm\s*\(/);
  assert.doesNotMatch(code, /prompt\s*\(/);
});
