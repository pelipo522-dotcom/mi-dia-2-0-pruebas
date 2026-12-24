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

test("cacheIsFromToday solo acepta la caché de hoy sana y completa (punto 14)", () => {
  const now = Date.now();
  const today = localKey(now);
  const yesterday = localKey(now - 86400000);
  const parsed = P.parseXmltv(fixtureXmltv(now), [today, localKey(now + 86400000)]);
  const programs = P.compactPrograms(parsed);
  assert.equal(P.cacheIsFromToday({ fetchedDate: today, complete: true, programs }), true);
  assert.equal(P.cacheIsFromToday({ fetchedDate: today, programs }), true, "Cachés viejas sin marca complete cuentan como completas");
  /* El fallo de Josemi: una caché con fecha de hoy pero vacía/corrupta/
     incompleta bloqueaba la descarga y el botón «no iba». Ya no. */
  assert.equal(P.cacheIsFromToday({ fetchedDate: today, programs: {} }), false, "Vacía no bloquea");
  assert.equal(P.cacheIsFromToday({ fetchedDate: today, programs: "corrupto" }), false, "Corrupta no bloquea");
  assert.equal(P.cacheIsFromToday({ fetchedDate: today, complete: false, programs }), false, "Incompleta no bloquea");
  assert.equal(P.cacheIsFromToday({ fetchedDate: yesterday, complete: true, programs }), false);
  assert.equal(P.cacheIsFromToday({}), false);
  assert.equal(P.cacheIsFromToday(null), false);
  assert.equal(P.cacheIsFromToday("corrupto"), false);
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
  assert.ok(html.includes("tv.js?v=4"), "index.html debe cargar tv.js");
  assert.match(sw, /"\.\/tv\.js\?v=4"/);
  assert.match(css, /\.tv-program/);
  assert.match(css, /\.tv-pill-now/);
  assert.match(release, /Build: 2\.0\.0-test\.146/);
  assert.match(release, /Cartelera TV/);
  assert.match(release, /23 cadenas de la TDT/);
  assert.match(release, /Paramount Network no trae programas/);
  assert.match(app, /const APP_BUILD="2\.0\.0-test\.146"/);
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

/* ---------- Punto 14 de Josemi: «no se ven los programas, el botón no va» ----------
   Fixtures ficticias: guías inventadas con 9 canales (suficientes para
   contar como guía completa) y horas de hoy a mediodía local, para que
   no dependan de la hora a la que corra la suite. */
function noonToday(nowMs) {
  const d = new Date(nowMs);
  d.setHours(12, 0, 0, 0);
  return d.getTime();
}
function manyChannelsXmltv(nowMs, titlePrefix) {
  const start = noonToday(nowMs);
  const ids = P.TV_CHANNELS.slice(0, 9).map((c) => c.id);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n' + ids.map((id, i) =>
    '<programme start="' + xmltvTime(start + i * 60000) + '" stop="' + xmltvTime(start + i * 60000 + 3600000) +
    '" channel="' + id + '"><title>' + titlePrefix + " " + id + "</title></programme>"
  ).join("\n") + "\n</tv>\n";
}
/* La guía de respaldo usa nombres («La 1 HD», «Factoría de Ficción»…),
   no los ids «La.1.es»: sin alias parseaba siempre a cero programas. */
function backupAliasXmltv(nowMs) {
  const start = noonToday(nowMs);
  const names = ["La 1 HD", "Antena 3 HD", "La Sexta HD", "Cuatro HD", "Telecinco HD", "Clan", "Boing", "Neox", "Factoría de Ficción"];
  return '<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n' + names.map((name, i) =>
    '<programme start="' + xmltvTime(start + i * 60000) + '" stop="' + xmltvTime(start + i * 60000 + 3600000) +
    '" channel="' + name + '"><title>Respaldo ficticio ' + name + "</title></programme>"
  ).join("\n") + "\n</tv>\n";
}
function gzResponse(xml) {
  const gzipped = gzipSync(xml);
  return { ok: true, arrayBuffer: async () => gzipped, text: async () => xml };
}
async function flushUntil(condition) {
  for (let i = 0; i < 200 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.ok(condition(), "La condición debería cumplirse al terminar la descarga ficticia");
}
function cacheTodayComplete(nowMs, titlePrefix) {
  const days = [localKey(nowMs), localKey(nowMs + 86400000)];
  const parsed = P.parseXmltv(manyChannelsXmltv(nowMs, titlePrefix), days);
  return {
    fetchedAt: new Date(nowMs).toISOString(),
    fetchedDate: localKey(nowMs),
    source: "primary",
    complete: true,
    programs: P.compactPrograms(parsed)
  };
}

test("punto 14: proxy.cors.dev va primero y el respaldo se pide directo en .gz", () => {
  assert.equal(P.PROXIES[0].name, "proxy.cors.dev", "AllOrigins corta archivos grandes: no puede ir primero");
  assert.equal(P.PROXIES[1].name, "AllOrigins");
  assert.ok(P.BACKUP_GZ_URL.endsWith("EPG_dobleM.xml.gz"));
  assert.equal(P.resolveChannelId("La 1 HD"), "La.1.es");
  assert.equal(P.resolveChannelId("Factoría de Ficción"), "FDF.Telecinco.es");
  assert.equal(P.resolveChannelId("La.1.es"), "La.1.es");
  assert.equal(P.resolveChannelId("Canal Inventado"), null);
});

test("punto 14: parseXmltv entiende los nombres de canal de la guía de respaldo", () => {
  const now = Date.now();
  const parsed = P.parseXmltv(backupAliasXmltv(now), [localKey(now), localKey(now + 86400000)]);
  assert.equal(P.guideCompleteness(parsed).channels, 9);
  assert.equal(P.guideCompleteness(parsed).complete, true);
  assert.equal(parsed["La.1.es"][0].title, "Respaldo ficticio La 1 HD");
  assert.equal(parsed["FDF.Telecinco.es"][0].title, "Respaldo ficticio Factoría de Ficción");
  assert.equal(parsed["laSexta.es"][0].title, "Respaldo ficticio La Sexta HD");
  assert.ok(!("Paramount.Network.es" in parsed), "Paramount Network sigue sin inventarse");
});

test("punto 14: expandPrograms descarta la caché corrupta o de formato viejo sin lanzar", () => {
  const now = noonToday(Date.now());
  assert.deepEqual(P.expandPrograms(null), {});
  assert.deepEqual(P.expandPrograms("corrupto"), {});
  assert.deepEqual(P.expandPrograms([]), {});
  assert.deepEqual(P.expandPrograms({ "La.1.es": "no es una lista" }), {});
  const expanded = P.expandPrograms({
    "La.1.es": [
      [now, now + 3600000, "Válido ficticio", "desc"],
      [now, now + 3600000, "Válido ficticio", "duplicado"],
      ["no-es-fecha", now, "Fecha mala", ""],
      [now + 7200000, now, "Sin título válido abajo", ""],
      [now + 7200000, now + 10800000, "", ""],
      "fila corrupta"
    ],
    "Canal.Falso.es": [[now, now + 3600000, "Canal desconocido", ""]]
  });
  assert.deepEqual(Object.keys(expanded), ["La.1.es"]);
  assert.equal(expanded["La.1.es"].length, 2, "Duplicados, fechas malas y títulos vacíos fuera");
  assert.equal(expanded["La.1.es"][1].stopMs, expanded["La.1.es"][1].startMs + 3600000, "stop inválido se corrige a +1 h");
});

test("punto 14: el botón Actualizar está enlazado y fuerza la descarga aunque la caché sea de hoy", async () => {
  const tv = await read("tv.js");
  assert.match(tv, /closest\("\[data-tv-refresh\]"\)/, "El clic se busca por data-tv-refresh en tv.js");
  assert.match(tv, /refresh\(true\)/, "El botón llama a refresh forzando");
  assert.doesNotMatch(tv, /ya está descargada/, "El botón ya no se limita a avisar de que ya está descargada");
  assert.match(app, /MiDiaTv\.mount\(r,data\.settings\.tvHub/, "app.js monta el módulo (sin data-action: el enlace es interno)");

  const now = Date.now();
  const originalFetch = globalThis.fetch;
  const urls = [];
  let resolveFetch;
  globalThis.fetch = (url) => {
    urls.push(String(url));
    return new Promise((resolve) => { resolveFetch = resolve; });
  };
  try {
    const root = fakeRoot();
    let saved = null;
    await TV.mount(root, { cache: cacheTodayComplete(now, "Guardado ficticio") },
      async (s) => { saved = s; }, { toast: () => {} });
    assert.equal(urls.length, 0, "Al abrir con caché sana de hoy no se descarga");
    assert.match(root.innerHTML, /Guardado ficticio La\.1\.es/);
    root.handlers.click({ target: clickTarget({ "[data-tv-refresh]": { dataset: {} } }) });
    assert.equal(urls.length, 1, "Actualizar descarga siempre, saltándose la caché diaria");
    assert.match(urls[0], /proxy\.cors\.dev/, "La primera vía es proxy.cors.dev");
    assert.match(root.innerHTML, /Actualizando…/, "Estado visible mientras descarga");
    assert.match(root.innerHTML, /data-tv-refresh disabled/, "El botón queda deshabilitado mientras descarga");
    resolveFetch(gzResponse(manyChannelsXmltv(now, "Nuevo ficticio")));
    await flushUntil(() => root.innerHTML.includes("Nuevo ficticio La.1.es"));
    assert.ok(saved && saved.cache.complete === true);
    assert.doesNotMatch(root.innerHTML, /Actualizando…/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("punto 14: si la primera vía entrega el .gz cortado, se prueba la segunda", async () => {
  const now = Date.now();
  const originalFetch = globalThis.fetch;
  const urls = [];
  const truncated = gzipSync(manyChannelsXmltv(now, "Cortado ficticio")).subarray(0, 24);
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    if (urls.length === 1) return { ok: true, arrayBuffer: async () => truncated };
    return gzResponse(manyChannelsXmltv(now, "Segunda vía ficticia"));
  };
  try {
    const root = fakeRoot();
    await TV.mount(root, {}, async () => {}, { toast: () => {} });
    assert.equal(urls.length, 2);
    assert.match(urls[0], /proxy\.cors\.dev/);
    assert.match(urls[1], /allorigins/);
    assert.match(root.innerHTML, /Segunda vía ficticia La\.1\.es/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("punto 14: si la primaria falla, el respaldo con alias de canal sí da programas", async () => {
  const now = Date.now();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("epgshare01")) throw new Error("Failed to fetch");
    if (String(url).includes("EPG_dobleM.xml.gz")) return gzResponse(backupAliasXmltv(now));
    throw new Error("URL inesperada en la prueba: " + url);
  };
  try {
    const root = fakeRoot();
    let saved = null;
    await TV.mount(root, {}, async (s) => { saved = s; }, { toast: () => {} });
    assert.ok(saved && saved.cache, "La caché del respaldo se guarda");
    assert.equal(saved.cache.source, "backup");
    assert.equal(saved.cache.complete, true);
    assert.match(root.innerHTML, /Respaldo ficticio La 1 HD/);
    assert.match(root.innerHTML, /Respaldo ficticio Factoría de Ficción/);
    assert.match(root.innerHTML, /EPG dobleM/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("punto 14: fallo de fuentes con caché antigua la muestra marcada como antigua", async () => {
  const now = Date.now();
  const yesterdayNoon = noonToday(now - 86400000);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Failed to fetch"); };
  try {
    const root = fakeRoot();
    let persistCalls = 0;
    await TV.mount(root, {
      cache: {
        fetchedAt: new Date(yesterdayNoon).toISOString(),
        fetchedDate: localKey(now - 86400000),
        source: "primary",
        complete: true,
        programs: { "La.1.es": [[yesterdayNoon, yesterdayNoon + 3600000, "Programa guardado ficticio", ""]] }
      }
    }, async () => { persistCalls++; }, { toast: () => {} });
    assert.match(root.innerHTML, /Programación no disponible temporalmente/);
    assert.match(root.innerHTML, /Programa guardado ficticio/, "La caché antigua se ve, no una pantalla vacía");
    assert.match(root.innerHTML, /caché antigua/);
    assert.match(root.innerHTML, /Reintentar/);
    assert.equal(persistCalls, 0, "Un fallo nunca sobrescribe la caché guardada");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("punto 14: fallo sin caché deja error claro en español y botón Reintentar", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Failed to fetch"); };
  try {
    const root = fakeRoot();
    await TV.mount(root, {}, async () => {}, { toast: () => {} });
    assert.match(root.innerHTML, /Programación no disponible temporalmente/);
    assert.match(root.innerHTML, /No se pudo conectar con las guías de programación/);
    assert.doesNotMatch(root.innerHTML, /Failed to fetch/);
    assert.match(root.innerHTML, /Reintentar/);
    assert.match(root.innerHTML, /Sin datos de programación/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("punto 14: caché corrupta con fecha de hoy no bloquea: se descarga de nuevo", async () => {
  const now = Date.now();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => { fetchCalls++; return gzResponse(manyChannelsXmltv(now, "Recuperado ficticio")); };
  try {
    const root = fakeRoot();
    let saved = null;
    await TV.mount(root, {
      cache: { fetchedAt: new Date(now).toISOString(), fetchedDate: localKey(now), source: "primary", programs: "corrupto" }
    }, async (s) => { saved = s; }, { toast: () => {} });
    assert.ok(fetchCalls >= 1, "La caché corrupta no se da por buena aunque sea de hoy");
    assert.match(root.innerHTML, /Recuperado ficticio La\.1\.es/);
    assert.ok(saved && saved.cache.complete === true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("punto 14: caché corrupta y sin red avisa de la copia dañada sin romperse", async () => {
  const now = Date.now();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Failed to fetch"); };
  try {
    const root = fakeRoot();
    await TV.mount(root, {
      cache: { fetchedAt: new Date(now).toISOString(), fetchedDate: localKey(now), source: "primary", programs: { "La.1.es": "formato viejo" } }
    }, async () => {}, { toast: () => {} });
    assert.match(root.innerHTML, /Programación no disponible temporalmente/);
    assert.match(root.innerHTML, /dañada o vacía/);
    assert.match(root.innerHTML, /Reintentar/);
    assert.match(root.innerHTML, /Paramount Network/, "La lista de canales se conserva");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("punto 14: una guía incompleta se muestra pero no se marca como de hoy", async () => {
  const now = Date.now();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => gzResponse(fixtureXmltv(now));
  try {
    const root = fakeRoot();
    let saved = null;
    await TV.mount(root, {}, async (s) => { saved = s; }, { toast: () => {} });
    assert.match(root.innerHTML, /Telediario ficticio/, "Lo que llegó se muestra");
    assert.match(root.innerHTML, /incompleta/);
    assert.match(root.innerHTML, /Reintentar/);
    assert.ok(saved && saved.cache.complete === false, "No se marca completa");
    assert.equal(P.cacheIsFromToday(saved.cache), false, "El próximo intento volverá a descargar");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("punto 14: si guardar falla, los programas descargados se muestran con aviso", async () => {
  const now = Date.now();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => gzResponse(manyChannelsXmltv(now, "Sin guardar ficticio"));
  try {
    const root = fakeRoot();
    await TV.mount(root, {}, async () => { throw new Error("cuota ficticia"); }, { toast: () => {} });
    assert.match(root.innerHTML, /Sin guardar ficticio La\.1\.es/);
    assert.match(root.innerHTML, /no se pudo guardar en el dispositivo/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
