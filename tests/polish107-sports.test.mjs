/* Pulido 107 · Deportes: (1) la pill de Clasificación debe reflejar el
   estado real tras descargar, al fallar conservando la tabla anterior y
   al cambiar de liga (antes se quedaba «Sin descargar»); (2) las celdas
   de goleadores/asistencias/porterías a cero no deben mostrar el texto
   compuesto en inglés de ESPN («Matches: 16, Goals: 22»), tampoco en
   cachés ya guardadas con ese texto. Datos ficticios, sin red real:
   fetch siempre es un doble. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../sports.js");
const Sports = globalThis.window.MiDiaSports;
const P = Sports.pure;

const FETCHED_AT = "2026-12-19T10:30:00.000Z";
const fetchedLabel = new Date(FETCHED_AT).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const row = (team, rank = 1, points = "20") => ({ intRank: rank, strTeam: team, intPlayed: "10", intWin: "6", intDraw: "2", intLoss: "2", intGoalDifference: "+8", intPoints: points });
const standingsEntry = (extra = {}) => ({ fetchedAt: FETCHED_AT, season: "2025-2026", table: [row("Equipo Azul Ficticio")], source: "ESPN (fuente no oficial)", ...extra });

test("standingsPillText: «Sin descargar» solo si de verdad no hay datos", () => {
  assert.equal(typeof P.standingsPillText, "function");
  for (const entry of [null, undefined, {}, { table: [] }, { groups: [] }, { groups: [{ name: "Grupo", table: [] }] }, { table: [{ intRank: 1 }] }, { fetchedAt: FETCHED_AT, season: "2025-2026", table: [] }]) {
    assert.equal(P.standingsPillText(entry), "Sin descargar", JSON.stringify(entry));
  }
});

test("standingsPillText: con datos, temporada y fecha/hora es-ES de actualización", () => {
  assert.equal(P.standingsPillText(standingsEntry()), "Temporada 2025-2026 · actualizado " + fetchedLabel);
  assert.equal(
    P.standingsPillText({ fetchedAt: FETCHED_AT, season: "Temporada 2025-2026", groups: [{ name: "Grupo Ficticio", table: [row("Equipo Rojo Ficticio")] }] }),
    "Temporada 2025-2026 · actualizado " + fetchedLabel,
    "No se duplica la palabra Temporada"
  );
  assert.equal(P.standingsPillText(standingsEntry({ season: "" })), "Temporada actual · actualizado " + fetchedLabel);
  assert.equal(P.standingsPillText(standingsEntry({ fetchedAt: "no es fecha" })), "Temporada 2025-2026", "Sin fecha válida no se inventa ninguna");
  assert.equal(P.standingsPillText(standingsEntry({ fetchedAt: undefined })), "Temporada 2025-2026");
});

test("render inicial del panel: pill con caché y sin caché (o caché vacía)", () => {
  const sinCache = P.standingsPanel({});
  assert.match(sinCache, /id="sportsStandingsPill"[^>]*>Sin descargar</);
  /* Caché para todas las ligas: el panel usa la liga seleccionada interna. */
  const cacheForAll = (entry) => Object.fromEntries(P.STANDING_LEAGUES.map((l) => [l.id, entry]));
  const conCache = P.standingsPanel({ standingsCache: cacheForAll(standingsEntry()) });
  assert.match(conCache, new RegExp('id="sportsStandingsPill"[^>]*>Temporada 2025-2026 · actualizado ' + fetchedLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "<"));
  assert.doesNotMatch(conCache, /Sin descargar/);
  const cacheVacia = P.standingsPanel({ standingsCache: cacheForAll({ fetchedAt: FETCHED_AT, season: "2025-2026", table: [] }) });
  assert.match(cacheVacia, /id="sportsStandingsPill"[^>]*>Sin descargar</, "Una entrada guardada sin filas no es una tabla descargada");
  assert.doesNotMatch(cacheVacia, /Mostrando la última clasificación guardada/);
});

test("translateLeaderDisplay traduce las claves compuestas de ESPN al español", () => {
  assert.equal(typeof P.translateLeaderDisplay, "function");
  const cases = [
    ["Matches: 16, Goals: 22", "Partidos: 16, Goles: 22"],
    ["Matches: 16, Assists: 9", "Partidos: 16, Asistencias: 9"],
    ["Matches: 16, Clean Sheets: 7", "Partidos: 16, Porterías a cero: 7"],
    ["Matches: 16, Shutouts: 7", "Partidos: 16, Porterías a cero: 7"],
    ["Appearances: 16, Starts: 15, Minutes: 1,350", "Participaciones: 16, Titularidades: 15, Minutos: 1,350"],
    ["Games Played: 16, Minutes Played: 1350, Goals: 22", "Partidos jugados: 16, Minutos jugados: 1350, Goles: 22"],
    ["Saves: 61, Save Percentage: 78.5%", "Paradas: 61, % de paradas: 78.5%"],
    ["Shots: 80, Shots on Target: 40", "Tiros: 80, Tiros a puerta: 40"],
    ["Yellow Cards: 5, Red Cards: 1", "Tarjetas amarillas: 5, Tarjetas rojas: 1"],
    ["Fouls: 20, Fouls Committed: 12, Fouls Suffered: 8", "Faltas: 20, Faltas cometidas: 12, Faltas recibidas: 8"],
    ["Goals Against: 10, Own Goals: 1", "Goles encajados: 10, Goles en propia puerta: 1"],
    ["Offsides: 11, Corners: 30, Corner Kicks: 30", "Fueras de juego: 11, Córneres: 30, Saques de esquina: 30"],
    ["Wins: 10, Draws: 3, Losses: 3, Points: 33", "Victorias: 10, Empates: 3, Derrotas: 3, Puntos: 33"],
    ["Passes: 900, Key Passes: 40, Tackles: 25, Interceptions: 18, Clearances: 60",
      "Pases: 900, Pases clave: 40, Entradas: 25, Intercepciones: 18, Despejes: 60"],
    ["Penalties Scored: 4, Penalties Saved: 2", "Penaltis marcados: 4, Penaltis parados: 2"],
    ["matches: 16, GOALS: 22", "Partidos: 16, Goles: 22"],
    ["Goals:22", "Goles:22"]
  ];
  for (const [input, expected] of cases) assert.equal(P.translateLeaderDisplay(input), expected, input);
});

test("translateLeaderDisplay no rompe cifras sueltas, decimales ni texto ya en español", () => {
  assert.equal(P.translateLeaderDisplay("22"), "22");
  assert.equal(P.translateLeaderDisplay("1.38"), "1.38", "El decimal con punto se conserva tal cual");
  assert.equal(P.translateLeaderDisplay("Matches: 16, Goals Per Game: 1.38"), "Partidos: 16, Goles por partido: 1.38");
  assert.equal(P.translateLeaderDisplay("Minutes: 1,980, Goals: 22"), "Minutos: 1,980, Goles: 22", "El separador de miles no se toca");
  assert.equal(P.translateLeaderDisplay("Partidos: 16, Goles: 22"), "Partidos: 16, Goles: 22");
  const once = P.translateLeaderDisplay("Matches: 16, Clean Sheets: 7");
  assert.equal(P.translateLeaderDisplay(once), once, "Idempotente: aplicar dos veces no cambia nada");
  assert.equal(P.translateLeaderDisplay("Etiqueta Desconocida: 3"), "Etiqueta Desconocida: 3", "Lo desconocido se deja como viene");
  assert.equal(P.translateLeaderDisplay(22), "22");
  assert.equal(P.translateLeaderDisplay(null), "");
  assert.equal(P.translateLeaderDisplay(undefined), "");
});

test("parseLeaders guarda el display ya en español (y rescata la cifra del compuesto)", () => {
  const tables = P.parseLeaders({ leaders: { categories: [
    { name: "goals", displayName: "Goals", leaders: [
      { displayValue: "Matches: 16, Goals: 22", value: 22, athlete: { displayName: "Delantero Ficticio" }, team: { displayName: "Equipo Azul Ficticio" } },
      { displayValue: "Matches: 10, Goals: 5", athlete: { displayName: "Segundo Ficticio" }, team: { displayName: "Equipo Rojo Ficticio" } }
    ] },
    { name: "assists", displayName: "Assists", leaders: [
      { displayValue: "Matches: 16, Assists: 9", value: 9, athlete: { displayName: "Centrocampista Ficticio" }, team: { displayName: "Equipo Azul Ficticio" } }
    ] },
    { name: "cleanSheets", displayName: "Clean Sheets", leaders: [
      { displayValue: "Matches: 16, Shutouts: 7", value: 7, athlete: { displayName: "Portero Ficticio" }, team: { displayName: "Equipo Verde Ficticio" } }
    ] }
  ] } });
  assert.deepEqual(tables.goals.map((r) => [r.value, r.display]), [[22, "Partidos: 16, Goles: 22"], [5, "Partidos: 10, Goles: 5"]]);
  assert.equal(tables.assists[0].display, "Partidos: 16, Asistencias: 9");
  assert.equal(tables.cleanSheets[0].display, "Partidos: 16, Porterías a cero: 7");
});

test("caché antigua con display en inglés se pinta en español sin esperar a que caduque", () => {
  const oldCache = {
    fetchedAt: FETCHED_AT,
    league: "esp.1",
    tables: {
      goals: [{ player: "Delantero Ficticio", team: "Equipo Azul Ficticio", value: 22, display: "Matches: 16, Goals: 22" }],
      assists: [{ player: "Centrocampista Ficticio", team: "Equipo Azul Ficticio", value: 9, display: "Matches: 16, Assists: 9" }],
      cleanSheets: [
        { player: "Portero Ficticio", team: "Equipo Verde Ficticio", value: 7, display: "Matches: 16, Clean Sheets: 7" },
        { player: "Segundo Portero Ficticio", team: "Equipo Rojo Ficticio", value: 4 }
      ]
    }
  };
  const html = P.leadersContentHTML(oldCache);
  assert.match(html, /Partidos: 16, Goles: 22/);
  assert.match(html, /Partidos: 16, Asistencias: 9/);
  assert.match(html, /Partidos: 16, Porterías a cero: 7/);
  assert.doesNotMatch(html, /Matches:|Goals:|Assists:|Clean Sheets:|Shutouts:/);
  assert.match(html, /<b>4<\/b>/, "Sin display guardado se pinta la cifra");
});

test("refreshStandings y el cambio de liga actualizan la pill (aserción sobre el código)", async () => {
  const code = await readFile(new URL("../sports.js", import.meta.url), "utf8");
  const refresh = code.slice(code.indexOf("async function refreshStandings"), code.indexOf("/* ---------- Goleadores"));
  assert.match(refresh, /updateStandingsPill\(root,entry\)/, "Tras descargar, la pill muestra temporada/actualizado");
  assert.match(refresh, /updateStandingsPill\(root,existing\)/, "Tras fallar (o con caché vigente), la pill refleja la tabla conservada");
  const handler = code.slice(code.indexOf('e.target.id==="sportsStandingsLeague"'), code.indexOf('e.target.id==="sportsLeadersLeague"'));
  assert.match(handler, /updateStandingsPill\(root,chosen\)/, "Al cambiar de liga, la pill es la de la liga elegida");
});

/* --- Integración con DOM falso, como en sports104.test.mjs --- */
function fakeRoot() {
  const elements = new Map();
  const handlers = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, classList: { toggle() {} } });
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
function espnStandings(team) {
  const stat = (name, displayValue) => ({ name, displayValue: String(displayValue) });
  const entry = (name, rank, points) => ({
    team: { displayName: name },
    stats: [stat("rank", rank), stat("gamesPlayed", 10), stat("wins", 6), stat("ties", 2), stat("losses", 2), stat("pointDifferential", "+8"), stat("points", points)]
  });
  return {
    season: { displayName: "2025-2026" },
    children: [{ name: "", standings: { entries: [entry(team, 1, 20), entry("Equipo Gris Ficticio", 2, 18)] } }]
  };
}

test("pill de clasificación: descarga, cambio de liga, fallo conservando tabla y carrera al cambiar", async () => {
  const originalFetch = globalThis.fetch;
  const now = new Date().toISOString();
  const root = fakeRoot();
  let saved = null;
  try {
    globalThis.fetch = async () => { throw new Error("Sin red en el test"); };
    await Sports.mount(root, {
      cache: { "football:featured:0:Baseball": { fetchedAt: now, events: [{ id: "e1", title: "Equipo Azul Ficticio vs Equipo Rojo Ficticio", date: now, status: "Programado", competition: "Liga ficticia", source: "ESPN" }] } },
      newsCache: { fetchedAt: now, items: [], errors: [] },
      leadersCache: { "esp.1": { fetchedAt: now, league: "esp.1", tables: { goals: [], assists: [], cleanSheets: [] } } },
      todayCache: { fetchedAt: now, events: [], errors: [] },
      standingsCache: {}
    }, async (s) => { saved = s; }, []);
    assert.match(root.innerHTML, /id="sportsStandingsPill"[^>]*>Sin descargar</, "Sin caché, la pill inicial dice Sin descargar");
    const pill = root.querySelector("#sportsStandingsPill");
    const content = root.querySelector("#sportsStandingsContent");
    const status = root.querySelector("#sportsStandingsStatus");
    pill.textContent = "Sin descargar"; /* el DOM falso no parsea el HTML inicial */
    const clickRefresh = () => root.handlers.click({ target: { closest: (sel) => (sel === "[data-standings-refresh]" ? {} : null) } });
    const changeLeague = (value) => root.handlers.change({ target: { id: "sportsStandingsLeague", value } });

    /* 1) Descarga con éxito: la pill deja de decir «Sin descargar». */
    const urls = [];
    globalThis.fetch = async (url) => { urls.push(String(url)); return { ok: true, json: async () => espnStandings("Equipo Azul Ficticio") }; };
    await clickRefresh();
    await waitFor(() => /Clasificación actualizada/.test(status.textContent), "La descarga debe terminar");
    assert.match(urls[0], /soccer\/esp\.1\/standings$/);
    assert.match(pill.textContent, /^Temporada 2025-2026 · actualizado /, "Tras descargar, temporada y hora, no «Sin descargar»");
    assert.match(content.innerHTML, /Equipo Azul Ficticio/);
    assert.ok(saved.standingsCache["esp.1"].table.length, "La tabla se guarda en caché");

    /* 2) Cambio a una liga sin descargar y vuelta a la descargada. */
    changeLeague("eng.1");
    assert.equal(pill.textContent, "Sin descargar");
    assert.match(content.innerHTML, /Todavía no hay clasificación guardada/);
    assert.match(status.textContent, /Pulsa «Consultar clasificación»/);
    changeLeague("esp.1");
    assert.match(pill.textContent, /^Temporada 2025-2026 · actualizado /);
    assert.match(content.innerHTML, /Equipo Azul Ficticio/);

    /* 3) Fallo conservando la tabla anterior: la pill sigue con su fecha. */
    globalThis.fetch = async () => { throw new Error("Failed to fetch"); };
    pill.textContent = "Sin descargar"; /* pill obsoleta a propósito: el fallo debe corregirla */
    await clickRefresh();
    await waitFor(() => /Se conserva la última tabla guardada/.test(status.textContent), "El fallo debe conservar la tabla");
    assert.match(pill.textContent, /^Temporada 2025-2026 · actualizado /, "Con tabla conservada, la pill no vuelve a «Sin descargar»");
    assert.match(content.innerHTML, /Equipo Azul Ficticio/);

    /* 4) Fallo sin datos previos (liga sin respaldo): pill «Sin descargar». */
    changeLeague("ned.1");
    pill.textContent = "Temporada vieja · actualizado ayer"; /* obsoleta a propósito */
    await clickRefresh();
    await waitFor(() => /No se pudo consultar esta clasificación/.test(status.textContent), "El fallo sin datos debe declararse");
    assert.equal(pill.textContent, "Sin descargar");

    /* 5) Carrera: descargar una liga y cambiar a otra antes de que responda
       no debe pintar la pill ni la tabla de la primera sobre la segunda. */
    changeLeague("ita.1");
    let resolveFetch = null;
    globalThis.fetch = () => new Promise((resolve) => { resolveFetch = () => resolve({ ok: true, json: async () => espnStandings("Equipo Verde Ficticio") }); });
    await clickRefresh();
    await waitFor(() => resolveFetch, "La consulta debe estar en curso");
    changeLeague("fra.1");
    assert.equal(pill.textContent, "Sin descargar");
    resolveFetch();
    await waitFor(() => saved?.standingsCache?.["ita.1"]?.table?.length, "La tabla descargada se guarda aunque se haya cambiado de liga");
    assert.equal(pill.textContent, "Sin descargar", "La pill sigue siendo la de la liga visible (fra.1, sin descargar)");
    assert.doesNotMatch(content.innerHTML, /Equipo Verde Ficticio/);
    changeLeague("ita.1");
    assert.match(pill.textContent, /^Temporada 2025-2026 · actualizado /);
    assert.match(content.innerHTML, /Equipo Verde Ficticio/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
