#!/usr/bin/env node
// Mi Día 2.0 · Robot de noticias (2026-12-10)
// Descarga los RSS en el servidor (GitHub Actions, sin problemas de CORS)
// y escribe news.json en la raíz del repo para que la app lo lea directamente.
// Sin dependencias externas. Solo titulares públicos de periódicos; no toca
// datos personales ni ningún otro archivo. Si una fuente falla, se registra
// y se sigue con las demás; nunca se inventan titulares.
// Uso: node scripts/fetch-news.mjs   (sale con código 1 si ninguna fuente
// de Inicio devuelve titulares, y en ese caso no sobrescribe news.json).
import { writeFile, rename } from "node:fs/promises";
import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUT_PATH = join(REPO_ROOT, "news.json");
const USER_AGENT = "Mozilla/5.0 (compatible; MiDiaNewsRobot/1.0; GitHub Actions) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

// Misma lista de fuentes que usa la app (app.js · loadNews).
export const HOME_FEEDS = [
  { key: "malaga", title: "Málaga y provincia", sources: [
    { url: "https://www.diariosur.es/rss/2.0/?section=ultima-hora", name: "Diario SUR" },
    { url: "https://www.malagahoy.es/rss/malaga/", name: "Málaga Hoy" },
    { url: "https://news.google.com/rss/search?q=" + encodeURIComponent("Málaga Marbella provincia noticias") + "&hl=es&gl=ES&ceid=ES:es", name: "Google Noticias" }
  ]},
  { key: "andalucia", title: "Andalucía", sources: [
    { url: "https://www.europapress.es/rss/rss.aspx?ch=00066", name: "Europa Press" },
    { url: "https://news.google.com/rss/search?q=" + encodeURIComponent("Andalucía noticias") + "&hl=es&gl=ES&ceid=ES:es", name: "Google Noticias" }
  ]},
  { key: "espana", title: "España", sources: [
    { url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/espana/portada", name: "El País" },
    { url: "https://www.eldiario.es/rss/", name: "elDiario.es" },
    { url: "https://www.europapress.es/rss/rss.aspx", name: "Europa Press" }
  ]}
];

// Misma lista que usa el módulo Deportes (sports.js · NEWS_FEEDS).
export const SPORTS_FEEDS = [
  { name: "MARCA", sport: "General", url: "https://www.marca.com/rss/googlenews/portada.xml", home: "https://www.marca.com/" },
  { name: "AS · Fútbol", sport: "Fútbol", url: "https://feeds.as.com/mrss-s/pages/as/site/as.com/section/futbol/portada/", home: "https://as.com/" },
  { name: "AS · Motor", sport: "Motor", url: "https://feeds.as.com/mrss-s/pages/as/site/as.com/section/motor/portada/", home: "https://as.com/" },
  { name: "AS · Baloncesto", sport: "Baloncesto", url: "https://feeds.as.com/mrss-s/pages/as/site/as.com/section/baloncesto/portada/", home: "https://as.com/" },
  { name: "AS · Tenis", sport: "Tenis", url: "https://feeds.as.com/mrss-s/pages/as/site/as.com/section/tenis/portada/", home: "https://as.com/" },
  { name: "Mundo Deportivo", sport: "General", url: "https://www.mundodeportivo.com/feed/rss/home/", home: "https://www.mundodeportivo.com/" },
  { name: "Relevo", sport: "General", url: "https://www.relevo.com/rss/", home: "https://www.relevo.com/" }
];

export function decodeEntities(value) {
  return String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#0?39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ""; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch (e) { return ""; } })
    .replace(/&amp;/g, "&");
}

export function stripHtml(value) {
  // Primero se desenvuelve el CDATA: si se quitan las etiquetas antes, el
  // patrón <[^>]*> se come el contenido hasta el primer ">" del "]]>" y el
  // titular se pierde (casi todos los RSS envuelven los títulos en CDATA).
  return decodeEntities(String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function tagText(block, names) {
  for (const name of names) {
    const m = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + "\\s*>", "i"));
    if (m) return stripHtml(m[1]);
  }
  return "";
}

function tagAttr(block, tag, attr) {
  const m = block.match(new RegExp("<" + tag + "[^>]*\\b" + attr + "\\s*=\\s*\"([^\"]+)\"", "i"));
  return m ? m[1].trim() : "";
}

function itemImage(block, descriptionHtml) {
  for (const tag of ["media:content", "media:thumbnail"]) {
    const url = tagAttr(block, tag, "url");
    if (/^https?:\/\//i.test(url)) return url;
  }
  const enc = block.match(/<enclosure[^>]*>/i);
  if (enc) {
    const url = tagAttr(enc[0], "enclosure", "url");
    const type = tagAttr(enc[0], "enclosure", "type");
    if (/^https?:\/\//i.test(url) && (/^image\//i.test(type) || /\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(url))) return url;
  }
  const img = String(descriptionHtml || "").match(/<img[^>]+(?:src|data-src)\s*=\s*"([^"]+)"/i);
  if (img && /^https?:\/\//i.test(img[1])) return img[1];
  return "";
}

// Parsea un RSS/Atom y devuelve [{title, url, date, source, image, description}].
export function parseRssFeed(xmlText) {
  const xml = String(xmlText || "");
  if (/<parsererror/i.test(xml)) throw new Error("El RSS no tiene un formato válido.");
  const blocks = [
    ...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi),
    ...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry\s*>/gi)
  ].map(m => m[1]);
  const items = [];
  for (const block of blocks) {
    const title = tagText(block, ["title"]);
    let url = tagAttr(block, "link", "href") || tagText(block, ["link"]);
    if (!url) {
      const guid = tagText(block, ["guid"]);
      if (/^https?:\/\//i.test(guid)) url = guid;
    }
    if (!title || !/^https?:\/\//i.test(url || "")) continue;
    const descriptionRaw = block.match(/<(?:description|summary|content:encoded|content)(?:\s[^>]*)?>([\s\S]*?)<\/(?:description|summary|content:encoded|content)\s*>/i)?.[1] || "";
    const description = stripHtml(descriptionRaw).slice(0, 260);
    items.push({
      title,
      url: url.trim(),
      date: tagText(block, ["pubDate", "published", "updated", "dc:date"]),
      source: tagText(block, ["dc:creator", "creator", "author", "source"]),
      image: itemImage(block, descriptionRaw),
      description
    });
  }
  return items;
}

export function normalizeTitle(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function inferNewsSport(feedSport, title, summary) {
  if (feedSport !== "General") return feedSport;
  const t = (String(title || "") + " " + String(summary || "")).toLowerCase();
  if (/tenis|wimbledon|roland garros|us open|atp|wta|alcaraz|sinner/.test(t)) return "Tenis";
  if (/baloncesto|basket|nba|wnba|euroliga|acb|liga endesa/.test(t)) return "Baloncesto";
  if (/fórmula 1|formula 1|f1|motogp|rally|rallies|motor|gran premio/.test(t)) return "Motor";
  if (/ciclismo|vuelta a españa|tour de francia|giro de italia|ciclista/.test(t)) return "Ciclismo";
  if (/fútbol|futbol|laliga|premier league|champions|europa league|copa del rey|mundial|selección|liga mx/.test(t)) return "Fútbol";
  return "Otros";
}

// sectionsInput: [{key, title, sources:[{name}], settled:[{status, value}|{status, reason}]}]
// con value = items parseados de esa fuente. Igual que la caché de app.js.
export function buildHomeRecord(sectionsInput, nowMs) {
  const seenTitles = new Set();
  const sections = (sectionsInput || []).map(section => {
    const seen = new Set();
    const items = [];
    (section.settled || []).forEach((result, index) => {
      if (result.status !== "fulfilled") return;
      for (const item of result.value || []) {
        if (!item.url || seen.has(item.url)) continue;
        seen.add(item.url);
        items.push({ ...item, source: item.source || section.sources[index]?.name || "Medio de comunicación" });
      }
    });
    items.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
    const sourceErrors = (section.settled || []).map((r, i) => r.status === "rejected" ? section.sources[i]?.name : null).filter(Boolean);
    return {
      key: section.key,
      title: section.title,
      items: items.slice(0, 3),
      sourcesOk: (section.settled || []).filter(r => r.status === "fulfilled").length,
      sourcesTotal: section.sources.length,
      sourceErrors
    };
  });
  for (const section of sections) {
    section.items = (section.items || []).filter(item => {
      const key = normalizeTitle(item.title || item.url);
      if (!key || seenTitles.has(key)) return false;
      seenTitles.add(key);
      return true;
    });
  }
  return { sections, partial: sections.some(s => s.items.length < 3), savedAt: nowMs };
}

// feedResults: [{feed:{name, sport, home}, status, value}] con value = items parseados.
export function buildSportsRecord(feedResults, nowMs) {
  const items = [];
  const errors = [];
  for (const entry of feedResults || []) {
    if (entry.status !== "fulfilled") { errors.push(entry.feed.name); continue; }
    for (const item of entry.value || []) {
      const summary = item.description || "";
      items.push({
        id: entry.feed.name + "-" + (item.url || item.title),
        publisher: entry.feed.name,
        sport: inferNewsSport(entry.feed.sport, item.title, summary),
        title: item.title,
        summary,
        date: item.date || "",
        image: item.image || "",
        url: item.url || entry.feed.home
      });
    }
  }
  const unique = [...new Map(
    items.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).map(i => [i.url, i])
  ).values()].slice(0, 100);
  return { fetchedAt: new Date(nowMs).toISOString(), items: unique, errors, total: (feedResults || []).length };
}

// La app solo acepta el archivo si es reciente (el robot corre cada hora;
// más de 6 h significa que el robot no está funcionando) y trae titulares.
export function isFreshRobotNews(doc, nowMs = Date.now()) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return false;
  if (doc.version !== 1) return false;
  const generatedAt = Date.parse(doc.generatedAt || "");
  if (!Number.isFinite(generatedAt)) return false;
  const age = nowMs - generatedAt;
  if (age < 0 || age >= 6 * 3600000) return false;
  const sections = doc.home?.sections;
  if (!Array.isArray(sections)) return false;
  return sections.some(s => Array.isArray(s.items) && s.items.length > 0);
}

async function fetchText(url, timeoutMs = 15000) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise(r => setTimeout(r, 1200));
    }
  }
  throw lastError || new Error("Sin respuesta");
}

// Decisión de publicación: si ninguna fuente de Inicio devuelve titulares,
// NO se publica nada nuevo y la ejecución termina SIN fallo. Las fuentes
// pueden estar caídas ese rato; se conserva el news.json anterior y la app
// usa los proxies como respaldo. Solo un error propio del robot (excepción)
// marca la ejecución como fallida, para que Josemi sea avisado.
export function homePublishDecision(totalHome) {
  return totalHome > 0;
}

async function main() {
  const nowMs = Date.now();
  const homeInput = await Promise.all(HOME_FEEDS.map(async section => ({
    ...section,
    settled: await Promise.allSettled(section.sources.map(async source => {
      const xml = await fetchText(source.url);
      return parseRssFeed(xml);
    }))
  })));
  const home = buildHomeRecord(homeInput, nowMs);
  const sportsInput = await Promise.allSettled(SPORTS_FEEDS.map(async feed => {
    const xml = await fetchText(feed.url);
    return parseRssFeed(xml);
  }));
  const sports = buildSportsRecord(SPORTS_FEEDS.map((feed, i) => ({ feed, ...sportsInput[i] })), nowMs);
  const totalHome = home.sections.reduce((s, x) => s + x.items.length, 0);
  for (const section of home.sections) {
    console.log(`Inicio · ${section.title}: ${section.items.length} titulares, ${section.sourcesOk}/${section.sourcesTotal} fuentes${section.sourceErrors.length ? " · sin respuesta: " + section.sourceErrors.join(", ") : ""}`);
  }
  console.log(`Deportes: ${sports.items.length} titulares, ${sports.total - sports.errors.length}/${sports.total} fuentes${sports.errors.length ? " · sin respuesta: " + sports.errors.join(", ") : ""}`);
  if (!homePublishDecision(totalHome)) {
    console.warn("Robot de noticias: ninguna fuente de Inicio ha devuelto titulares. Se conserva el news.json anterior y la app seguirá usando los proxies como respaldo. La ejecución termina sin fallo.");
    return;
  }
  const doc = { version: 1, generatedAt: new Date(nowMs).toISOString(), home, sports };
  const tmpPath = OUT_PATH + ".tmp";
  await writeFile(tmpPath, JSON.stringify(doc, null, 1), "utf8");
  await rename(tmpPath, OUT_PATH);
  console.log(`news.json actualizado: ${totalHome} titulares de Inicio, ${sports.items.length} de deportes.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error("Robot de noticias:", error?.message || error); process.exitCode = 1; });
}
