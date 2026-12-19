/* Pruebas Mi-TV → Mi Todo (test.105): Hoy en TV deportes, dónde verlo
   conservador, ayer/última jornada, clasificaciones ampliadas, .ics,
   WhatsApp, cuenta atrás y noticias Málaga CF. Datos ficticios, sin red. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../sports.js");
const P = globalThis.window.MiDiaSports.pure;

function at(offsetDays, hour = 21, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}
function match(id, title, competition, leagueCode, offset, hour, extra = {}) {
  const [home, away] = title.split(" vs ");
  return { id, title, home, away, competition, leagueCode, date: at(offset, hour), status: "Programado", result: "", venue: "Estadio Ficticio", city: "Ciudad Ficticia", source: "ESPN (fuente no oficial)", ...extra };
}
const laliga = match("m1", "Equipo Azul vs Equipo Rojo", "LaLiga · España", "esp.1", 0, 21);
const champions = match("m2", "Equipo Verde vs Equipo Azul", "Champions League", "uefa.champions", 0, 18);
const copa = match("m3", "Equipo Rojo vs Equipo Verde", "Copa del Rey · España", "esp.copa_del_rey", 0, 19);
const gratis = match("m4", "Equipo Blanco vs Equipo Negro", "Liga Ficticia", "xx.1", 0, 17, { freeConfirmed: true, freeDetail: "Confirmado gratis en la ficción del test." });
const manana = match("m5", "Equipo Azul vs Equipo Verde", "LaLiga · España", "esp.1", 1, 21);

test("dónde verlo es conservador: DAZN en abierto = comprobar, Champions = pago", () => {
  const liga = P.watchInfo(laliga);
  assert.equal(liga.access, "comprobar");
  assert.match(liga.detail, /no está confirmado que sea este/);
  assert.match(liga.detail, /resto es de pago/);
  const ucl = P.watchInfo(champions);
  assert.equal(ucl.access, "pago");
  assert.match(ucl.detail, /Movistar Plus\+/);
  assert.match(ucl.detail, /UEFA\.tv solo resúmenes/);
  assert.equal(P.watchInfo(copa).access, "comprobar");
  assert.match(P.watchInfo(copa).detail, /RTVE/);
  const unknown = P.watchInfo(match("mx", "A vs B", "Liga Inventada", "zz.9", 0, 20));
  assert.equal(unknown.access, "sin-datos");
  assert.equal(unknown.known, false);
  assert.equal(P.watchInfo(gratis).access, "gratis");
  assert.equal(P.WATCH_VERIFIED, "2026-12-19");
  for (const rule of P.WATCH_RULES) {
    for (const link of rule.links || []) {
      assert.match(link.url, /^https:\/\/(www\.)?(rtve\.es|dazn\.com|movistarplus\.es|uefa\.tv)\//, "Solo enlaces oficiales: " + link.url);
    }
  }
});

test("Hoy ordena por hora y el filtro gratis estricto excluye «comprobar»", () => {
  const events = [laliga, manana, champions, copa, gratis];
  assert.deepEqual(P.todayMatches(events, new Date(), "todos").map((e) => e.id), ["m4", "m2", "m3", "m1"]);
  assert.deepEqual(P.todayMatches(events, new Date(), "gratis").map((e) => e.id), ["m4"], "LaLiga/Copa por comprobar no cuentan como gratis confirmado");
  assert.deepEqual(P.todayMatches(events, new Date(), "gratis-o-comprobar").map((e) => e.id), ["m4", "m3", "m1"]);
});

test("ayer muestra resultados y, si no hubo, la última jornada con resultados", () => {
  const ayer = match("a1", "Equipo Azul vs Equipo Rojo", "LaLiga · España", "esp.1", -1, 21, { status: "Final", result: "2 - 1" });
  const r = P.yesterdayResults([ayer, laliga], new Date());
  assert.equal(r.isYesterday, true);
  assert.deepEqual(r.rows.map((e) => e.id), ["a1"]);
  const haceTres = match("a2", "Equipo Verde vs Equipo Azul", "Champions League", "uefa.champions", -3, 21, { status: "Final", result: "0 - 0" });
  const r2 = P.yesterdayResults([haceTres, laliga], new Date());
  assert.equal(r2.isYesterday, false);
  assert.deepEqual(r2.rows.map((e) => e.id), ["a2"]);
  assert.deepEqual(P.yesterdayResults([laliga], new Date()).rows, []);
  assert.deepEqual(P.groupByCompetition([ayer, champions]).map((g) => g.competition), ["LaLiga · España", "Champions League"]);
});

test("cuenta atrás de favoritos: texto y selección", () => {
  const now = new Date("2026-12-19T12:00:00");
  assert.equal(P.countdownText("2026-12-19T12:45:00", now), "Empieza en 45 min");
  assert.equal(P.countdownText("2026-12-19T21:30:00", now), "Empieza en 9 h 30 min");
  assert.equal(P.countdownText("2026-12-21T21:00:00", now), "Empieza en 2 días y 9 h");
  assert.equal(P.countdownText("2026-12-19T11:00:00", now), "En directo o recién empezado");
  const settings = { favoriteTeams: ["Equipo Azul"], favoriteCompetitions: [] };
  const next = P.nextFavoriteMatches([laliga, copa, manana], settings, new Date(), 5);
  assert.deepEqual(next.map((e) => e.id), ["m1", "m5"]);
  assert.deepEqual(P.nextFavoriteMatches([laliga], {}, new Date()), []);
});

test(".ics por partido: UTC, 2 h estimadas, alarma y dónde verlo", () => {
  const event = { ...laliga, date: "2026-12-20T20:00:00.000Z", title: "Equipo Azul, S.A. vs Equipo Rojo; filial" };
  const ics = P.buildMatchIcs(event, new Date("2026-12-19T12:00:00.000Z"));
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART:20261220T200000Z/);
  assert.match(ics, /DTEND:20261220T220000Z/);
  assert.match(ics, /SUMMARY:Equipo Azul\\, S\.A\. vs Equipo Rojo\\; filial/);
  assert.match(ics, /TRIGGER:-PT30M/);
  assert.match(ics, /Dónde verlo en España: Gratis por comprobar/);
  assert.equal(P.buildMatchIcs({ title: "Sin fecha" }), "");
});

test("texto de WhatsApp lleva hora y dónde verlo conservador", () => {
  const text = P.matchWhatsAppText({ ...champions, date: "2026-12-19T20:00:00" });
  assert.match(text, /Equipo Verde vs Equipo Azul/);
  assert.match(text, /Champions League/);
  assert.match(text, /20:00/);
  assert.match(text, /Dónde verlo en España: De pago/);
  assert.doesNotMatch(text, /gratis confirmado/i);
});

test("clasificaciones ampliadas: 20 competiciones y parser ESPN con grupos", () => {
  assert.equal(P.STANDING_LEAGUES.length, 20);
  assert.ok(P.STANDING_LEAGUES.some((l) => l.id === "esp.2"));
  assert.ok(P.STANDING_LEAGUES.some((l) => l.id === "uefa.champions"));
  assert.equal(P.STANDING_LEAGUES.filter((l) => l.tsdb).length, 5, "Las 5 originales conservan respaldo TheSportsDB");
  const stat = (name, displayValue) => ({ name, displayValue: String(displayValue) });
  const entry = (team, rank, points) => ({
    team: { displayName: team, logos: [{ href: "https://example.invalid/escudo.png" }] },
    stats: [stat("rank", rank), stat("gamesPlayed", 10), stat("wins", 6), stat("ties", 2), stat("losses", 2), stat("pointDifferential", "+8"), stat("points", points)]
  });
  const parsed = P.parseEspnStandings({
    season: { displayName: "Temporada ficticia" },
    children: [
      { name: "Grupo Ficticio A", standings: { entries: [entry("Equipo Rojo", 2, 18), entry("Equipo Azul", 1, 20)] } },
      { name: "Grupo Ficticio B", standings: { entries: [entry("Equipo Verde", 1, 15)] } }
    ]
  });
  assert.equal(parsed.groups.length, 2);
  assert.deepEqual(parsed.groups[0].table.map((r) => [r.strTeam, r.intPoints]), [["Equipo Azul", "20"], ["Equipo Rojo", "18"]]);
  assert.equal(parsed.groups[0].table[0].intDraw, "2");
  const html = P.standingsTableHTML({ fetchedAt: new Date().toISOString(), season: parsed.season, groups: parsed.groups, table: [], source: "ESPN (fuente no oficial)" });
  assert.match(html, /Grupo Ficticio A/);
  assert.match(html, /Equipo Azul/);
  assert.match(html, /ESPN \(fuente no oficial\)/);
  assert.deepEqual(P.parseEspnStandings({ children: [] }).groups, [], "Sin tabla no se inventa nada");
  const panel = P.standingsPanel({});
  assert.match(panel, /20 competiciones/);
  assert.match(panel, /LaLiga Hypermotion/);
});

test("panel Hoy: filtros, cuenta atrás, ayer y aviso .ics/PWA", () => {
  const ayer = match("a1", "Equipo Azul vs Equipo Rojo", "LaLiga · España", "esp.1", -1, 21, { status: "Final", result: "2 - 1" });
  const settings = {
    favoriteTeams: ["Equipo Azul"],
    todayCache: { fetchedAt: new Date().toISOString(), events: [laliga, champions, ayer], errors: [] },
    cache: {}
  };
  const html = P.todayPanel(settings, []);
  assert.match(html, /Hoy en TV deportes/);
  assert.match(html, /Solo gratis confirmado/);
  assert.match(html, /Cuenta atrás de tus favoritos/);
  assert.match(html, /Resultados de ayer/);
  assert.match(html, /2 - 1/);
  assert.match(html, /Dónde verlo en España/);
  assert.match(html, /data-match-ics="m1"/);
  assert.match(html, /data-match-whatsapp="m1"/);
  assert.match(html, /no puede escribir directamente en Apple Calendar/);
  assert.match(html, /verificado el 2026-12-19/);
});

test("noticias: filtro y destacado Málaga CF sin fuentes nuevas", () => {
  const items = [
    { title: "El Málaga CF prepara el partido ficticio", summary: "", sport: "Fútbol" },
    { title: "Otro equipo ficticio gana", summary: "sin mención", sport: "Fútbol" },
    { title: "Tenis ficticio", summary: "desde Malaga", sport: "Tenis" }
  ];
  assert.equal(P.isMalagaNews(items[0]), true);
  assert.equal(P.isMalagaNews(items[1]), false);
  // newsFiltered usa el filtro actual interno; por defecto es «Todos».
  assert.equal(P.newsFiltered(items).length, 3);
});

test("sports.js sigue sin confirm()/prompt() nativos ni enlaces piratas", async () => {
  const source = await readFile(new URL("../sports.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(source, /(?<![\w.])prompt\s*\(/);
  assert.doesNotMatch(source, /ak47|iptv|acestream/i);
});
