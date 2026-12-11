/* Pruebas de test.100: módulo Cartelera TV.
   Leen tv.js, app.js, index.html, styles.css, sw.js y preview-release.txt
   como texto y ejecutan las funciones puras de tv.js. Todos los datos son
   ficticios: el XMLTV de ejemplo se construye en este archivo con horas
   relativas a "ahora" y nunca se presenta como programación real. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, html, css, sw, release] = await Promise.all([
  read("app.js"), read("index.html"), read("styles.css"), read("sw.js"),
  read("preview-release.txt")
]);

globalThis.window = globalThis.window || {};
await import("../tv.js");
const TV = globalThis.window.MiDiaTv;
const P = TV.pure;

/* ---------- Fixture XMLTV ficticio (horas en UTC, relativas a ahora) ---------- */
function xmltvTime(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + " +0000";
}
function fixtureXmltv(nowMs) {
  const h = 3600000, day = 86400000;
  /* Inicio del día local: los programas "en emisión ahora" no deben caer en
     el día local anterior cuando la suite corre justo después de medianoche
     (p. ej. a las 00:18, "ahora-30 min" es las 23:48 del día anterior y el
     módulo lo filtraría de la lista de hoy, que es lo correcto). */
  const dayStart = new Date(nowMs); dayStart.setHours(0, 0, 0, 0);
  const liveStart = Math.max(nowMs - 30 * 60000, dayStart.getTime());
  const hormigueroStart = Math.max(nowMs - 10 * 60000, dayStart.getTime());
  /* Mañana a las 20:00 UTC, calculada desde la fecha LOCAL de mañana: con
     (ahora+24 h) puesta a las 20:00 UTC, si "ahora" es después de las 20:00 UTC
     el programa caía en el día local de hoy en vez de mañana. */
  const td = new Date(nowMs + day);
  const tomorrow2000 = new Date(Date.UTC(td.getFullYear(), td.getMonth(), td.getDate(), 20, 0, 0));
  return '<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n' +
    '<channel id="La.1.es"><display-name>La 1</display-name></channel>\n' +
    '<channel id="Antena.3.es"><display-name>Antena 3</display-name></channel>\n' +
    '<channel id="Paramount.Network.es"><display-name>Paramount Network</display-name></channel>\n' +
    '<programme start="' + xmltvTime(liveStart) + '" stop="' + xmltvTime(nowMs + 30 * 60000) + '" channel="La.1.es">' +
    '<title>Telediario ficticio</title><desc>Noticias inventadas para la prueba.</desc></programme>\n' +
    '<programme start="' + xmltvTime(nowMs + 30 * 60000) + '" stop="' + xmltvTime(nowMs + 90 * 60000) + '" channel="La.1.es">' +
    '<title>Película ficticia de la noche</title><desc>Una película que no existe.</desc></programme>\n' +
    '<programme start="' + xmltvTime(tomorrow2000.getTime()) + '" stop="' + xmltvTime(tomorrow2000.getTime() + h) + '" channel="La.1.es">' +
    '<title>Telediario ficticio de mañana</title></programme>\n' +
    '<programme start="' + xmltvTime(hormigueroStart) + '" stop="' + xmltvTime(nowMs + 50 * 60000) + '" channel="Antena.3.es">' +
    '<title>[COLOR tomato]El hormiguero ficticio[/COLOR]</title><desc>Entrevista &amp; humor inventados.</desc></programme>\n' +
    '<programme start="' + xmltvTime(nowMs - 3 * day) + '" stop="' + xmltvTime(nowMs - 3 * day + h) + '" channel="La.1.es">' +
    '<title>Programa viejo ficticio</title></programme>\n' +
    '<programme start="' + xmltvTime(nowMs) + '" stop="' + xmltvTime(nowMs + h) + '" channel="Canal.Falso.es">' +
    '<title>Programa de un canal no listado</title></programme>\n' +
    '</tv>\n';
}
function localKey(ms) {
  const d = new Date(ms);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
/* Ancla fija para los tests de separación de días: hoy a las 20:00 locales.
   La fixture construye los programas relativos a "ahora"; con Date.now()
   real, si la suite corre después de las ~23:30 la película de la noche
   (ahora+30 min) cae en el día local siguiente y las expectativas de
   hoy/mañana se rompen. Con las 20:00, los programas de hoy quedan siempre
   en el mismo día local, corra la suite a la hora que corra. La lógica de
   tv.js (asignar por fecha local de inicio) es correcta; la fragilidad era
   solo de la fixture. */
function anchorNow() {
  const d = new Date();
  d.setHours(20, 0, 0, 0);
  return d.getTime();
}
function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    handlers,
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector() { return null; }
  };
}
function clickTarget(map) {
  return {
    closest(sel) {
      if (map[sel]) return map[sel];
      return null;
    }
  };
}

/* ---------- Canales ---------- */
test("los 23 canales están en el orden RTVE → Atresmedia → Mediaset → otras", () => {
  const ids = P.TV_CHANNELS.map((c) => c.id);
  assert.equal(ids.length, 23);
  assert.equal(new Set(ids).size, 23, "Sin duplicados");
  assert.deepEqual(ids.slice(0, 5), ["La.1.es", "La.2.es", "Canal.24.horas.es", "Clan.TVE.es", "Teledeporte.es"]);
  assert.deepEqual(ids.slice(5, 11), ["Antena.3.es", "laSexta.es", "Neox.es", "Nova.es", "Mega.es", "Atreseries.es"]);
  assert.deepEqual(ids.slice(11, 18), ["Telecinco.es", "Cuatro.es", "FDF.Telecinco.es", "Divinity.es", "Energy.es", "Boing.es", "Be.Mad.es"]);
  assert.deepEqual(ids.slice(18), ["DMAX.es", "DKISS.es", "Paramount.Network.es", "TRECE.es", "Real.Madrid.TV.es"]);
  assert.ok(P.TV_CHANNELS.every((c) => c.name && c.group));
});

/* ---------- Fechas XMLTV (UTC → milisegundos) ---------- */
test("parseXmltvDate convierte UTC y +0100 a milisegundos sin inventar horas", () => {
  assert.equal(P.parseXmltvDate("20261210203000 +0000"), Date.UTC(2026, 11, 10, 20, 30, 0));
  assert.equal(P.parseXmltvDate("20261210203000 +0100"), Date.UTC(2026, 11, 10, 19, 30, 0));
  assert.equal(P.parseXmltvDate("20261210203000 -0500"), Date.UTC(2026, 11, 11, 1, 30, 0));
  assert.equal(P.parseXmltvDate("20261210203000"), Date.UTC(2026, 11, 10, 20, 30, 0));
  assert.equal(P.parseXmltvDate("no es una fecha"), null);
  assert.equal(P.parseXmltvDate(""), null);
});

test("cleanText decodifica entidades y limpia el ruido [COLOR] del respaldo", () => {
  assert.equal(P.cleanText("[COLOR tomato]Telediario[/COLOR]"), "Telediario");
  assert.equal(P.cleanText("Entrevista &amp; humor"), "Entrevista & humor");
  assert.equal(P.cleanText("<![CDATA[Un título]]>"), "Un título");
  assert.equal(P.cleanText("  Espacios   de sobra  "), "Espacios de sobra");
});

/* ---------- Parseo XMLTV ---------- */
test("parseXmltv filtra por canal y por día, y ordena por hora de inicio", () => {
  const now = Date.now();
  const days = [localKey(now), localKey(now + 86400000)];
  const parsed = P.parseXmltv(fixtureXmltv(now), days);
  assert.deepEqual(Object.keys(parsed).sort(), ["Antena.3.es", "La.1.es"]);
  assert.equal(parsed["La.1.es"].length, 3, "Dos de hoy y uno de mañana");
  assert.ok(parsed["La.1.es"][0].startMs < parsed["La.1.es"][1].startMs);
  assert.equal(parsed["La.1.es"][0].title, "Telediario ficticio");
  assert.equal(parsed["Antena.3.es"][0].title, "El hormiguero ficticio", "El ruido [COLOR] se limpia");
  assert.equal(parsed["Antena.3.es"][0].desc, "Entrevista & humor inventados.");
  assert.ok(!("Paramount.Network.es" in parsed), "Sin programas no se inventa ninguno");
  assert.ok(!("Canal.Falso.es" in parsed), "Los canales no listados se descartan");
  assert.ok(!parsed["La.1.es"].some((p) => p.title === "Programa viejo ficticio"), "Los programas viejos se filtran por fecha");
});

test("programsForDay separa hoy y mañana", () => {
  const now = anchorNow();
  const days = [localKey(now), localKey(now + 86400000)];
  const parsed = P.parseXmltv(fixtureXmltv(now), days);
  assert.equal(P.programsForDay(parsed, "La.1.es", localKey(now)).length, 2);
  assert.equal(P.programsForDay(parsed, "La.1.es", localKey(now + 86400000)).length, 1);
  assert.equal(P.programsForDay(parsed, "Paramount.Network.es", localKey(now)).length, 0);
  assert.deepEqual(P.availableDays(parsed), days);
});

/* ---------- Ahora / a continuación ---------- */
test("nowAndNext marca el programa en emisión y el siguiente", () => {
  const now = anchorNow();
  const days = [localKey(now), localKey(now + 86400000)];
  const parsed = P.parseXmltv(fixtureXmltv(now), days);
  const today = P.programsForDay(parsed, "La.1.es", localKey(now));
  const marks = P.nowAndNext(today, now);
  assert.equal(marks.now.title, "Telediario ficticio");
  assert.equal(marks.next.title, "Película ficticia de la noche");
  const between = P.nowAndNext([{ startMs: now - 7200000, stopMs: now - 3600000, title: "Pasado" }, { startMs: now + 3600000, stopMs: now + 7200000, title: "Futuro" }], now);
  assert.equal(between.now, null);
  assert.equal(between.next.title, "Futuro");
  assert.deepEqual(P.nowAndNext([], now), { now: null, next: null });
});

/* ---------- Filtro y búsqueda ---------- */
test("filterChannels filtra por canal y busca sin distinguir acentos", () => {
  const now = anchorNow();
  const days = [localKey(now), localKey(now + 86400000)];
  const parsed = P.parseXmltv(fixtureXmltv(now), days);
  const day = localKey(now);
  assert.equal(P.filterChannels(P.TV_CHANNELS, parsed, day, "La.1.es", "").length, 1);
  assert.equal(P.filterChannels(P.TV_CHANNELS, parsed, day, "all", "").length, 23);
  assert.equal(P.filterChannels(P.TV_CHANNELS, parsed, day, "all", "telediario").length, 1);
  assert.equal(P.filterChannels(P.TV_CHANNELS, parsed, day, "all", "pelicula").length, 1, "«pelicula» encuentra «Película»");
  assert.equal(P.filterChannels(P.TV_CHANNELS, parsed, day, "all", "zzz sin coincidencias").length, 0);
  assert.equal(P.filterChannels(P.TV_CHANNELS, parsed, day, "Antena.3.es", "telediario").length, 0);
});

/* ---------- Caché compacta ---------- */
test("compactPrograms y expandPrograms conservan los programas", () => {
  const now = Date.now();
  const days = [localKey(now), localKey(now + 86400000)];
  const parsed = P.parseXmltv(fixtureXmltv(now), days);
  const back = P.expandPrograms(P.compactPrograms(parsed));
  assert.equal(back["La.1.es"].length, 3);
  assert.equal(back["La.1.es"][0].title, "Telediario ficticio");
  assert.equal(back["La.1.es"][0].startMs, parsed["La.1.es"][0].startMs);
});

test("cacheIsFromToday solo acepta la caché descargada hoy", () => {
  const today = localKey(Date.now());
  const yesterday = localKey(Date.now() - 86400000);
  assert.equal(P.cacheIsFromToday({ fetchedDate: today, programs: {} }), true);
  assert.equal(P.cacheIsFromToday({ fetchedDate: yesterday, programs: {} }), false);
  assert.equal(P.cacheIsFromToday({}), false);
  assert.equal(P.cacheIsFromToday(null), false);
});

/* ---------- Integración en la app ---------- */
test("Cartelera TV está registrada como módulo en el grupo Ocio", () => {
  assert.match(app, /\{id:"tv",name:"Cartelera TV",icon:"📺",desc:"Programación de hoy y mañana en la TDT"\}/);
  assert.match(app, /modules:\["sports","media","tv","tickets"/);
  assert.match(app, /function tvPage\(\)\{return '<div id="tvRoot"><\/div>'\}/);
  assert.match(app, /case"tv":return tvPage\(\);/);
  assert.match(app, /MiDiaTv\.mount\(r,data\.settings\.tvHub/);
  assert.match(app, /addToAgenda:addTvProgramToAgenda/);
  assert.match(app, /function addTvProgramToAgenda\(program\)/);
  assert.match(app, /category:"TV"/);
  assert.ok(html.includes("tv.js?v=2"), "index.html debe cargar tv.js");
  assert.match(sw, /"\.\/tv\.js\?v=2"/);
  assert.match(css, /\.tv-program/);
  assert.match(css, /\.tv-pill-now/);
  assert.match(release, /Build: 2\.0\.0-test\.101/);
  assert.match(release, /Cartelera TV/);
  assert.match(release, /23 cadenas de la TDT/);
  assert.match(release, /Paramount Network no trae programas/);
  assert.match(app, /const APP_BUILD="2\.0\.0-test\.101"/);
});

test("el módulo no usa confirm() ni prompt() nativos", async () => {
  const tv = await read("tv.js");
  const code = tv.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /confirm\s*\(/);
  assert.doesNotMatch(code, /prompt\s*\(/);
});

/* ---------- Montaje con caché ficticia ---------- */
test("mount con caché de hoy muestra canales, «Ahora» y «Sin datos» en Paramount Network", async () => {
  const now = Date.now();
  const days = [localKey(now), localKey(now + 86400000)];
  const parsed = P.parseXmltv(fixtureXmltv(now), days);
  const root = fakeRoot();
  let saved = null;
  await TV.mount(root, {
    cache: {
      fetchedAt: new Date(now).toISOString(),
      fetchedDate: localKey(now),
      source: "primary",
      programs: P.compactPrograms(parsed)
    }
  }, async (s) => { saved = s; }, {});
  assert.ok(saved === null, "Con caché de hoy no se descarga nada");
  assert.match(root.innerHTML, /La 1/);
  assert.match(root.innerHTML, /Antena 3/);
  assert.match(root.innerHTML, /Telediario ficticio/);
  assert.match(root.innerHTML, /Ahora/);
  assert.match(root.innerHTML, /Paramount Network/);
  assert.match(root.innerHTML, /Sin datos de programación/);
  assert.match(root.innerHTML, /Datos de /);
  assert.match(root.innerHTML, /Mañana/);
});

test("mount sin caché y sin red muestra el error con nombre y no inventa programas", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("red caída ficticia"); };
  try {
    const root = fakeRoot();
    await TV.mount(root, {}, async () => {}, {});
    assert.match(root.innerHTML, /Programación no disponible temporalmente/);
    /* «Telediario ficticio» es el programa inventado de la fixture; el
       texto «Telediario» solo ya no vale como prueba de invención, porque
       el buscador (que ahora se conserva tras el error, A-31) lo trae
       como ejemplo en su placeholder: «Ej. Telediario, película…». */
    assert.doesNotMatch(root.innerHTML, /Telediario ficticio/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("mount descarga la guía primaria .gz, la descomprime y la muestra", async () => {
  const originalFetch = globalThis.fetch;
  const now = Date.now();
  const gzipped = gzipSync(fixtureXmltv(now));
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => gzipped });
  try {
    const root = fakeRoot();
    let saved = null;
    await TV.mount(root, {}, async (s) => { saved = s; }, { toast: () => {} });
    assert.ok(saved && saved.cache, "La caché debe guardarse tras descargar");
    assert.equal(saved.cache.source, "primary");
    assert.equal(saved.cache.fetchedDate, localKey(now));
    assert.match(root.innerHTML, /Telediario ficticio/);
    assert.match(root.innerHTML, /Ahora/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("tocar un programa muestra su detalle y «Añadir a Agenda» llama al gancho", async () => {
  const now = Date.now();
  const days = [localKey(now), localKey(now + 86400000)];
  const parsed = P.parseXmltv(fixtureXmltv(now), days);
  const root = fakeRoot();
  let added = null;
  await TV.mount(root, {
    cache: { fetchedAt: new Date(now).toISOString(), fetchedDate: localKey(now), source: "primary", programs: P.compactPrograms(parsed) }
  }, async () => {}, { addToAgenda: (p) => { added = p; } });
  const programId = parsed["La.1.es"][0].id;
  root.handlers.click({ target: clickTarget({ "[data-tv-program]": { dataset: { tvProgram: programId } } }) });
  assert.match(root.innerHTML, /Noticias inventadas para la prueba\./);
  assert.match(root.innerHTML, /Añadir a Agenda/);
  root.handlers.click({ target: clickTarget({ "[data-tv-add-agenda]": { dataset: { tvAddAgenda: programId } } }) });
  assert.ok(added, "El gancho debe recibir el programa");
  assert.equal(added.title, "Telediario ficticio");
  assert.equal(added.channelName, "La 1");
  assert.equal(added.dateKey, localKey(now));
  assert.match(added.time, /^\d{2}:\d{2}$/);
});

test("el selector Hoy/Mañana cambia el día mostrado", async () => {
  const now = anchorNow();
  const days = [localKey(now), localKey(now + 86400000)];
  const parsed = P.parseXmltv(fixtureXmltv(now), days);
  const root = fakeRoot();
  await TV.mount(root, {
    cache: { fetchedAt: new Date(now).toISOString(), fetchedDate: localKey(now), source: "primary", programs: P.compactPrograms(parsed) }
  }, async () => {}, {});
  assert.match(root.innerHTML, /Telediario ficticio<\/b>/);
  root.handlers.click({ target: clickTarget({ "[data-tv-day]": { dataset: { tvDay: localKey(now + 86400000) } } }) });
  assert.match(root.innerHTML, /Telediario ficticio de mañana/);
  assert.doesNotMatch(root.innerHTML, /Película ficticia de la noche/);
});
