/* Pruebas estáticas de la reorganización (test.98).
   Leen app.js, index.html, sw.js y preview-release.txt como texto, como
   hace tests/security-static.test.mjs. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, html, sw, release] = await Promise.all([
  read("app.js"), read("index.html"), read("sw.js"), read("preview-release.txt")
]);

const EXPECTED_GROUPS = [
  { id: "oposiciones", name: "Oposiciones", emoji: "🎓", className: "group-oposiciones", modules: ["oposiciones"] },
  { id: "salud", name: "Salud", emoji: "🩺", className: "group-salud", modules: ["medicines", "health", "habits", "workouts"] },
  { id: "casa", name: "Casa", emoji: "🏠", className: "group-casa", modules: ["house", "plants", "shopping", "stored", "warranties", "storePrices"] },
  { id: "dinero", name: "Dinero", emoji: "💶", className: "group-dinero", modules: ["finance", "classes", "shifts", "attendance", "shiftSwaps", "lottery", "reports"] },
  { id: "ocio", name: "Ocio", emoji: "🎉", className: "group-ocio", modules: ["sports", "media", "tv", "tickets", "tarot", "projects", "gallery", "music", "audiolibro", "games", "places", "saints", "gas"] },
  { id: "things", name: "Mis cosas", emoji: "🎒", className: "group-things", modules: ["calendar", "birthdays", "diary", "recuerdos", "conversaciones", "cajaFuturo", "favores", "mapaVida", "hoyHace", "files", "idDocuments", "ideas", "wishlist", "courses", "packing", "advisor", "space", "year"] }
];

function parseGroups(source) {
  const found = [...source.matchAll(/\{id:"(\w+)",name:"([^"]+)",emoji:"([^"]+)",className:"(group-\w+)",modules:\[([^\]]*)\]\}/g)];
  return found.map(m => ({
    id: m[1], name: m[2], emoji: m[3], className: m[4],
    modules: [...m[5].matchAll(/"(\w+)"/g)].map(x => x[1])
  }));
}

test("los 6 grupos del directorio existen con nombre, emoji y clase exactos", () => {
  const groups = parseGroups(app);
  assert.equal(groups.length, 6, "Deben existir exactamente 6 grupos");
  for (const expected of EXPECTED_GROUPS) {
    const got = groups.find(g => g.id === expected.id);
    assert.ok(got, "Falta el grupo " + expected.id);
    assert.equal(got.name, expected.name);
    assert.equal(got.emoji, expected.emoji);
    assert.equal(got.className, expected.className);
    assert.deepEqual(got.modules, expected.modules, "Módulos del grupo " + expected.id);
  }
});

test("cada uno de los 49 módulos del directorio está en exactamente un grupo", () => {
  const moduleIds = [...app.matchAll(/\{id:"(\w+)",name:"[^"]+",icon:"[^"]+",desc:"[^"]+"\}/g)].map(m => m[1]);
  assert.ok(moduleIds.includes("home"), "Debe existir el módulo Inicio");
  assert.equal(moduleIds.length, 50, "Deben existir 50 módulos en total");
  const directory = moduleIds.filter(id => id !== "home");
  assert.equal(directory.length, 49, "El directorio debe tener 49 módulos (todos menos Inicio)");
  const groups = parseGroups(app);
  const assigned = groups.flatMap(g => g.modules);
  assert.equal(assigned.length, 49, "Los grupos deben asignar 49 módulos");
  assert.equal(new Set(assigned).size, 49, "Ningún módulo puede estar en dos grupos");
  for (const id of directory) {
    assert.ok(assigned.includes(id), "El módulo " + id + " no está en ningún grupo");
  }
});

test("la barra inferior por defecto es Inicio, Agenda, Asesor y Gastos, y «Módulos» es fijo", () => {
  assert.ok(app.includes('DEFAULT_BOTTOM_NAV=["home","calendar","advisor","finance"]'));
  assert.match(app, /function getBottomNav\(\)/);
  assert.ok(app.includes('data-action="all-modules"'));
  assert.ok(app.includes('<small>Módulos</small>'));
  const navStart = app.indexOf("function nav(){");
  const navEnd = app.indexOf("function setActive", navStart);
  const navFn = app.slice(navStart, navEnd);
  assert.ok(navFn.includes('getElementById("mobileNav")'));
  const mobileNavLine = navFn.split("\n").find(l => l.includes('getElementById("mobileNav")'));
  assert.ok(mobileNavLine && !mobileNavLine.includes('data-action="settings"'), "La barra móvil no debe tener botón de Ajustes");
  assert.ok(app.includes('case"all-modules":setActive("modules")'), "«Módulos» debe abrir el directorio");
});

test("la barra inferior refleja la selección guardada aunque tenga menos de 4 accesos", () => {
  assert.ok(app.includes("if(valid.length>=1)return valid.map"), "getBottomNav debe usar la selección guardada de 1 a 4 accesos");
  assert.ok(app.includes("Elige hasta 4 accesos"), "El panel debe decir que se eligen hasta 4 accesos");
  assert.ok(app.includes('toast("Elige al menos un acceso.")'), "No se puede dejar la barra sin accesos");
});

test("no existe ninguna función para ocultar módulos", () => {
  for (const token of ["hideModule", "hiddenModules", "hideModules", "ocultarModulo", "modulosOcultos", "isModuleHidden", "toggleModuleVisibility"]) {
    assert.ok(!app.includes(token), "No debe existir " + token);
  }
});

test("los iconos de los módulos cambiados son emoji", () => {
  const expected = {
    home: "✨", calendar: "📅", habits: "✅", finance: "💶", diary: "📓",
    shopping: "🛒", classes: "📚", projects: "✈️", space: "🌿", files: "📁",
    gallery: "🖼️", shifts: "⏰", saints: "🙏", advisor: "🧭", year: "🗓️"
  };
  for (const [id, icon] of Object.entries(expected)) {
    assert.ok(app.includes('{id:"' + id + '",name:'), "Falta el módulo " + id);
    const line = app.split("\n").find(l => l.includes('{id:"' + id + '",name:'));
    assert.ok(line && line.includes('icon:"' + icon + '"'), "El icono de " + id + " debe ser " + icon);
  }
  for (const old of ['icon:"⌂"', 'icon:"▦"', 'icon:"◉"', 'icon:"€"', 'icon:"♡"', 'icon:"⌑"', 'icon:"✎"', 'icon:"⌁"', 'icon:"✿"', 'icon:"▤"', 'icon:"▧"', 'icon:"◷"', 'icon:"✝"', 'icon:"✦"']) {
    assert.ok(!app.includes(old), "Queda un icono plano antiguo: " + old);
  }
});

test("el directorio incluye filtro rápido y fila de Recientes", () => {
  assert.ok(app.includes('id="moduleFilter"'), "Falta el campo de filtro");
  assert.ok(app.includes('class="search-input module-filter"'));
  assert.ok(app.includes('placeholder="Buscar módulo…"'));
  assert.ok(app.includes('class="module-recent"'), "Falta la sección de Recientes");
  assert.ok(app.includes('class="recent-chip"'), "Faltan los chips de Recientes");
  assert.ok(app.includes("recentModules"), "Falta el registro de módulos recientes");
  assert.ok(app.includes('data.settings.recentModules'), "Los recientes se guardan en data.settings.recentModules");
  assert.ok(app.includes('class="module-group '), "Faltan las secciones de grupo");
  assert.ok(app.includes('class="module-group-head"'), "Falta la cabecera de grupo");
  assert.ok(app.includes('class="module-count"'), "Faltan los contadores en vivo");
  assert.ok(app.includes("function moduleCount(id)"), "Falta moduleCount");
  for (const id of ["calendar", "habits", "finance", "diary", "shopping", "classes", "projects", "space", "files", "lottery", "shifts", "places", "tarot", "media", "house", "workouts", "wishlist", "courses", "tickets", "stored", "packing", "shiftSwaps", "storePrices", "music", "gas"]) {
    assert.ok(app.includes('case"' + id + '"'), "moduleCount no contempla " + id);
  }
});

test("Ajustes incluye el selector de accesos y el tamaño de texto", () => {
  assert.ok(app.includes('class="card bottom-nav-picker"'), "Falta el panel de accesos");
  assert.ok(app.includes("Accesos de la barra inferior"));
  assert.ok(app.includes("data-bottom-nav="), "Faltan las casillas de accesos");
  assert.ok(app.includes('id="bottomNavCount"'), "Falta el contador de accesos");
  assert.ok(app.includes("de 4 elegidos"));
  assert.ok(app.includes("Elige solo 4 accesos"));
  assert.ok(app.includes('data-action="reset-bottom-nav"'), "Falta restablecer accesos");
  assert.ok(app.includes("Tamaño del texto"), "Falta el ajuste de tamaño de texto");
  assert.ok(app.includes('id="textSizeSelect"'), "Falta el selector de tamaño de texto");
  assert.ok(app.includes("function applyTextSize()"), "Falta applyTextSize");
  assert.ok(app.includes('document.documentElement.dataset.textSize'), "applyTextSize debe poner dataset.textSize");
  assert.ok(app.includes("Tamaño de texto actualizado."));
  assert.ok(!app.includes("se mantienen fijos"), "El texto del panel de orden ya no debe decir que los accesos se mantienen fijos");
});

test("index.html carga quotes.js antes de app.js y app.js lleva ?v=133", () => {
  assert.ok(html.includes('<script src="./quotes.js?v=2" defer></script>'), "Falta quotes.js?v=2 en index.html");
  assert.ok(html.includes('<script src="./app.js?v=186" defer></script>'), "app.js debe llevar ?v=133");
  assert.ok(html.indexOf("quotes.js?v=2") < html.indexOf("app.js?v=186"), "quotes.js debe cargarse antes de app.js");
  assert.ok(html.includes("styles.css?v=74"), "styles.css debe llevar ?v=57");
  assert.ok(sw.includes('"./quotes.js?v=2"'), "sw.js debe incluir quotes.js en la caché opcional");
});

test("las frases usan quotes.js con reserva y sin el array de 30", () => {
  assert.ok(!app.includes("motivationQuotes"), "Debe eliminarse el array de 30 frases");
  assert.ok(!app.includes("motivationalQuote"), "Debe eliminarse motivationalQuote()");
  assert.ok(app.includes("function pickSessionQuote()"), "Falta pickSessionQuote");
  assert.ok(app.includes("window.MiDiaQuotes"), "Falta la integración con window.MiDiaQuotes");
  assert.ok(app.includes("nextQuote"), "Falta la llamada a nextQuote");
  assert.ok(app.includes("data.settings.quoteState"), "El estado de frases se guarda en data.settings.quoteState");
  assert.ok(app.includes("FALLBACK_QUOTES"), "Faltan las frases de reserva");
  assert.ok(app.includes("sessionQuote"), "Falta sessionQuote");
});

test("compartir «Cuéntame mi día» y tono del encabezado según la hora", () => {
  assert.ok(app.includes('data-action="share-tell-day"'), "Falta el botón Compartir mi día");
  assert.ok(app.includes('case"share-tell-day"'), "Falta el caso share-tell-day");
  assert.ok(app.includes("navigator.share({title:\"Mi día\",text"), "Debe usar navigator.share con el texto de advisorTellMyDay");
  assert.ok(app.includes("Copiado al portapapeles."), "Sin compartir debe copiar al portapapeles");
  assert.ok(app.includes("AbortError"), "Cancelar el diálogo no debe hacer nada");
  assert.ok(app.includes("function setWelcomeTone()"), "Falta setWelcomeTone");
  for (const tone of ["tone-morning", "tone-afternoon", "tone-evening", "tone-night"]) {
    assert.ok(app.includes(tone), "Falta el tono " + tone);
  }
  assert.ok(app.includes('class="welcome-strip"') || html.includes('class="welcome-strip"'), "Falta el elemento .welcome-strip");
});

test("APP_BUILD es test.158, la caché es v230 y las notas son coherentes", () => {
  assert.match(app, /const APP_BUILD="2\.0\.0-test\.160"/);
  assert.match(sw, /mi-dia-2-0-v230/);
  assert.ok(release.includes("Build: 2.0.0-test.160"), "preview-release.txt debe decir test.131");
  assert.ok(release.includes("48 preguntas"), "La nota del Quiz debe decir 48 preguntas");
  assert.ok(!release.includes("49 preguntas"), "No debe quedar «49 preguntas» en las notas");
  assert.ok(release.includes("Reorganización del directorio"), "Las notas de test.99 deben seguir mencionando la reorganización");
});
