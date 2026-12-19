/* Pruebas polish107 · Botón «← Volver» e historial interno.
   Petición de Josemi: al entrar en una sección de la barra inferior
   (Agenda, Asesor, Gastos, Módulos y cualquier módulo) debe haber
   opción visible de volver a Inicio o dar marcha atrás.
   - Lógica pura extraída de app.js (navHistoryPush / navHistoryBack /
     navHistoryClear / backBarHtml) ejecutada con datos ficticios.
   - app.js / styles.css como texto, como hacen reorg98 y home-links99:
     un solo botón (sin duplicar en Galería ni Papelera), ausente en
     Inicio, ≥44 px, camino protegido de borradores y limpieza del
     historial al bloquear.
   Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, css] = await Promise.all([read("app.js"), read("styles.css")]);

/* Extrae el bloque puro del historial y lo ejecuta tal cual está en
   app.js (sin DOM: esas funciones no lo tocan). */
const pureStart = app.indexOf("const NAV_HISTORY_MAX=30;");
const pureEnd = app.indexOf("async function goBack(){", pureStart);
assert.ok(pureStart > 0 && pureEnd > pureStart, "Bloque puro del historial no encontrado");
const pure = new Function(
  app.slice(pureStart, pureEnd) +
    "\nreturn {navHistoryPush, navHistoryBack, navHistoryClear, backBarHtml, modulesDirSave, modulesDirShouldRestore};"
)();
const { navHistoryPush, navHistoryBack, navHistoryClear, backBarHtml, modulesDirSave, modulesDirShouldRestore } = pure;

const setActiveFn = app.slice(
  app.indexOf("async function setActive(id){"),
  app.indexOf("function heading(", app.indexOf("async function setActive(id){"))
);
const goBackFn = app.slice(app.indexOf("async function goBack(){"), app.indexOf("async function setActive(id){"));
const clearFn = app.slice(
  app.indexOf("function clearPrivateViews(){"),
  app.indexOf("function requireMasterUnlock()", app.indexOf("function clearPrivateViews(){"))
);

/* ---------- Historial: registrar pantallas ---------- */

test("push registra la pantalla que se deja al cambiar por la barra inferior", () => {
  let h = [];
  h = navHistoryPush(h, "home", "calendar");      // Inicio → Agenda
  h = navHistoryPush(h, "calendar", "advisor");   // Agenda → Asesor (barra)
  h = navHistoryPush(h, "advisor", "finance");    // Asesor → Gastos (barra)
  assert.deepEqual(h, ["home", "calendar", "advisor"]);
});

test("push no duplica consecutivos ni registra quedarse en la misma pantalla", () => {
  assert.deepEqual(navHistoryPush(["home"], "home", "calendar"), ["home"]);
  assert.deepEqual(navHistoryPush(["home"], "calendar", "calendar"), ["home"]);
  assert.deepEqual(navHistoryPush([], "", "calendar"), []);
  assert.deepEqual(navHistoryPush([], "calendar", ""), []);
});

test("push no registra la Bóveda ni la entrada a la Bóveda (pantalla privada)", () => {
  assert.deepEqual(navHistoryPush(["home"], "vault", "space"), ["home"]);
  assert.deepEqual(navHistoryPush(["home"], "modules", "vault"), ["home"]);
});

test("push tiene tope de 30 y no muta la pila recibida", () => {
  const original = Array.from({ length: 30 }, (_, i) => "pantalla-" + i);
  const next = navHistoryPush(original, "calendar", "advisor");
  assert.equal(next.length, 30);
  assert.equal(next[next.length - 1], "calendar");
  assert.equal(original.length, 30);
  assert.equal(original[original.length - 1], "pantalla-29");
});

/* ---------- Historial: volver ---------- */

test("volver va a la pantalla anterior, también tras usar la barra inferior", () => {
  // Inicio → Agenda → Asesor: Volver lleva a Agenda y luego a Inicio.
  let h = navHistoryPush([], "home", "calendar");
  h = navHistoryPush(h, "calendar", "advisor");
  let step = navHistoryBack(h, "advisor");
  assert.equal(step.target, "calendar");
  step = navHistoryBack(step.history, "calendar");
  assert.equal(step.target, "home");
  assert.deepEqual(step.history, []);
  // Módulos → Galería: Volver lleva a Módulos, no a Inicio.
  const g = navHistoryBack(navHistoryPush(["home"], "modules", "gallery"), "gallery");
  assert.equal(g.target, "modules");
});

test("sin anterior (entrada directa) volver va a Inicio", () => {
  assert.deepEqual(navHistoryBack([], "finance"), { target: "home", history: [] });
  assert.deepEqual(navHistoryBack(undefined, "calendar"), { target: "home", history: [] });
});

test("volver salta duplicados de la pantalla actual y entradas de la Bóveda", () => {
  const step = navHistoryBack(["home", "vault", "calendar", "calendar"], "calendar");
  assert.equal(step.target, "home");
  assert.deepEqual(step.history, []);
});

test("volver no muta la pila recibida (si se cancela, el paso atrás se conserva)", () => {
  const h = ["home", "calendar"];
  const step = navHistoryBack(h, "advisor");
  assert.equal(step.target, "calendar");
  assert.deepEqual(h, ["home", "calendar"]);
});

test("limpieza al bloquear: tras limpiar, volver va a Inicio", () => {
  assert.deepEqual(navHistoryClear(), []);
  const step = navHistoryBack(navHistoryClear(), "diary");
  assert.equal(step.target, "home");
});

/* ---------- Botón: presente fuera de Inicio, ausente en Inicio ---------- */

test("el botón «← Volver» aparece en secciones y módulos, una sola vez", () => {
  for (const id of ["calendar", "advisor", "finance", "modules", "gallery", "settings", "search", "trash", "diary", "sports", "gas", "tv", "audiolibro", "space"]) {
    const html = backBarHtml(id);
    assert.ok(html.includes('data-action="go-back">← Volver</button>'), "Falta Volver en " + id);
    assert.equal(html.match(/data-action="go-back"/g).length, 1, "Volver duplicado en " + id);
    assert.ok(html.includes('class="btn secondary back-btn"'), "Aspecto coherente en " + id);
  }
});

test("en Inicio no hay botón Volver; en la Bóveda manda su propio Volver/Bloquear", () => {
  assert.equal(backBarHtml("home"), "");
  assert.equal(backBarHtml(""), "");
  assert.equal(backBarHtml("vault"), "");
  // La Bóveda conserva sus salidas propias.
  assert.ok(app.includes('data-vault-action="back">Volver</button>'));
  assert.ok(app.includes('data-vault-action="lock">Bloquear bóveda</button>'));
});

test("render antepone la barra de volver y heading() no la duplica", () => {
  assert.ok(app.includes("view.innerHTML=backBarHtml(active)+"), "render() debe anteponer backBarHtml(active)");
  const headingFn = app.slice(app.indexOf("function heading(t,s"), app.indexOf("function empty(", app.indexOf("function heading(t,s")));
  assert.ok(!headingFn.includes("go-back"), "heading() se repite en Inicio: no debe llevar el botón");
});

test("sin duplicar: Galería y Papelera ya no traen su propio botón de volver", () => {
  const galleryFn = app.slice(app.indexOf("function galleryPage(){"), app.indexOf("function ", app.indexOf("function galleryPage(){") + 10));
  assert.ok(!galleryFn.includes("go-back"), "Galería no debe duplicar el Volver general");
  assert.ok(galleryFn.includes('data-action="add-gallery-media"'), "Galería conserva «Añadir desde Fotos»");
  assert.ok(!app.includes("Volver a ajustes"), "Papelera no debe duplicar el Volver general");
  // Un único botón go-back en todo app.js: el de backBarHtml.
  assert.equal(app.match(/data-action="go-back"/g).length, 1);
  assert.ok(app.includes('case"go-back":await goBack();break;'));
});

test("styles.css: objetivo táctil ≥44 px y barra en el flujo (no tapa contenido)", () => {
  const block = css.slice(css.indexOf("/* Botón «← Volver» (polish107)"));
  assert.match(block, /\.back-btn\{[^}]*min-height:44px/);
  assert.match(block, /\.back-btn\{[^}]*min-width:44px/);
  assert.match(block, /\.back-bar\{[^}]*display:flex/);
  assert.doesNotMatch(block, /position:(fixed|absolute)/);
});

/* ---------- Formularios a medias: mismo camino protegido ---------- */

test("volver y la barra inferior pasan por setActive, que protege el borrador", () => {
  // La barra inferior (data-go) y «Módulos» ya iban a setActive…
  assert.ok(app.includes('const go=e.target.closest("[data-go]");if(go){setActive(go.dataset.go);return}'));
  assert.ok(app.includes('case"all-modules":setActive("modules")'));
  // …y ahora también Ajustes, Buscar y Papelera (antes saltaban el camino).
  assert.ok(app.includes('case"settings":await setActive("settings");break;'));
  assert.ok(app.includes('case"search":await setActive("search");'));
  assert.ok(app.includes('case"trash":await setActive("trash");break;'));
  assert.ok(!app.includes('active="settings";nav();render()'));
  assert.ok(!app.includes('active="search";nav();render()'));
  assert.ok(!app.includes('active="trash";nav();render()'));
  // «Volver» no navega por su cuenta: usa setActive.
  assert.ok(goBackFn.includes("await setActive(step.target)"));
});

test("setActive avisa si hay formulario con cambios antes de salir y de registrar historial", () => {
  assert.ok(setActiveFn.includes("hasUnsavedFormChanges()"), "Debe reutilizar el patrón B-22");
  assert.ok(setActiveFn.includes("confirmDialog("), "Debe avisar con el diálogo propio");
  assert.ok(setActiveFn.includes("closeModal()"), "Al descartar, el formulario no debe resucitar");
  assert.ok(
    setActiveFn.indexOf("hasUnsavedFormChanges()") < setActiveFn.indexOf("navHistoryPush("),
    "La guarda va antes de registrar el historial"
  );
  assert.ok(setActiveFn.includes("return false"), "Cancelar la salida debe abortar la navegación");
  // La grabación de voz del Diario sigue protegida en el mismo camino.
  assert.ok(setActiveFn.includes("voiceRecorder"));
  // Sin confirm()/prompt() nativos en el bloque nuevo.
  const block = app.slice(pureStart, app.indexOf("function heading(", pureStart));
  assert.doesNotMatch(block, /\bconfirm\(|\bprompt\(/);
});

test("si la salida se cancela, goBack conserva el historial y limpia navFromBack", () => {
  assert.ok(goBackFn.includes("if(moved)navHistory=step.history;else navFromBack=false;"));
  assert.ok(setActiveFn.includes("if(!fromBack)navHistory=navHistoryPush(navHistory,active,id);"),
    "Volver no debe registrar la pantalla que abandona (sin bucles)");
});

/* ---------- Bloqueo: historial limpio con las vistas privadas ---------- */

test("clearPrivateViews limpia el historial y todos los bloqueos pasan por ahí", () => {
  assert.ok(clearFn.includes("navHistory=navHistoryClear();"));
  const lockFn = app.slice(app.indexOf("function showSessionLock(){"), app.indexOf("async function enableReminders()"));
  assert.ok(lockFn.includes("clearPrivateViews();"), "Bloqueo por PIN/inactividad limpia el historial");
  const masterFn = app.slice(app.indexOf("function requireMasterUnlock(){"), app.indexOf("function showSessionLock(){"));
  assert.ok(masterFn.includes("clearPrivateViews();"), "Vuelta a la portada limpia el historial");
  assert.ok(app.includes("clearPrivateViews();document.getElementById(\"view\")?.replaceChildren()"),
    "pagehide limpia el historial");
});

/* ---------- Precisión: Módulos → módulo → Volver → Módulos ---------- */

test("desde Módulos, Volver devuelve al directorio (no a Inicio) y luego a Inicio", () => {
  // Inicio → Módulos → Gasolina (tarjeta o chip de Recientes: ambos data-go).
  let h = navHistoryPush([], "home", "modules");
  const saved = modulesDirSave("gasolina", 640); // filtro y scroll al salir del directorio
  h = navHistoryPush(h, "modules", "gas");
  assert.deepEqual(h, ["home", "modules"]);
  const step = navHistoryBack(h, "gas");
  assert.equal(step.target, "modules", "Volver debe aparecer de nuevo en Módulos");
  assert.equal(modulesDirShouldRestore(true, "gas", step.target), true);
  assert.deepEqual(saved, { filter: "gasolina", scrollY: 640 });
  // Y desde el directorio, otro Volver sigue la cadena hasta Inicio.
  const step2 = navHistoryBack(step.history, "modules");
  assert.equal(step2.target, "home");
  assert.equal(modulesDirShouldRestore(true, "modules", step2.target), false);
});

test("desde Inicio, Volver devuelve a Inicio (el origen real manda)", () => {
  const h = navHistoryPush([], "home", "gas");
  const step = navHistoryBack(h, "gas");
  assert.equal(step.target, "home");
  assert.equal(modulesDirShouldRestore(true, "gas", step.target), false);
  // Barra inferior / data-go: el origen es la pantalla que se deja.
  let h2 = navHistoryPush([], "home", "calendar");
  h2 = navHistoryPush(h2, "calendar", "finance");
  assert.equal(navHistoryBack(h2, "finance").target, "calendar");
  // Ajustes desde la tarjeta del directorio también vuelve a Módulos.
  const h3 = navHistoryPush(["home"], "modules", "settings");
  assert.equal(navHistoryBack(h3, "settings").target, "modules");
});

test("tarjetas, Recientes y barra inferior entran por setActive (origen registrado)", () => {
  assert.ok(app.includes('class="recent-chip" data-go="'), "Recientes usa data-go");
  assert.ok(app.includes('class="module-card" data-go="'), "Las tarjetas usan data-go");
  assert.ok(app.includes('const go=e.target.closest("[data-go]");if(go){setActive(go.dataset.go);return}'));
  assert.ok(app.includes('case"all-modules":setActive("modules")'), "«Módulos» de la barra inferior");
});

/* ---------- Directorio: filtro y scroll restaurados al volver ---------- */

test("modulesDirSave sanea filtro y scroll guardados en memoria de sesión", () => {
  assert.deepEqual(modulesDirSave("  gasolina ", 639.6), { filter: "  gasolina ", scrollY: 640 });
  assert.deepEqual(modulesDirSave("", 0), { filter: "", scrollY: 0 });
  assert.deepEqual(modulesDirSave(null, -50), { filter: "", scrollY: 0 });
  assert.deepEqual(modulesDirSave(42, Number.NaN), { filter: "", scrollY: 0 });
  assert.equal(modulesDirSave("x".repeat(200), 10).filter.length, 80);
});

test("solo se restaura el directorio al volver, no en una entrada fresca", () => {
  assert.equal(modulesDirShouldRestore(true, "gas", "modules"), true, "Volver al directorio");
  assert.equal(modulesDirShouldRestore(false, "home", "modules"), false, "Barra inferior: entrada fresca");
  assert.equal(modulesDirShouldRestore(false, "gas", "modules"), false, "«Módulos» desde un módulo: fresca");
  assert.equal(modulesDirShouldRestore(false, "modules", "modules"), true, "Retocar «Módulos» estando en él");
  assert.equal(modulesDirShouldRestore(true, "modules", "home"), false);
});

test("setActive captura filtro/scroll tras las guardas y restaura al volver a Módulos", () => {
  assert.ok(setActiveFn.includes('if(active==="modules")captureModulesDir();'));
  assert.ok(
    setActiveFn.indexOf("hasUnsavedFormChanges()") < setActiveFn.indexOf("captureModulesDir()") &&
      setActiveFn.indexOf("captureModulesDir()") < setActiveFn.indexOf("navHistoryPush("),
    "Capturar solo si la salida no se cancela, antes de registrar historial"
  );
  assert.ok(setActiveFn.includes("const restoreModules=modulesDirShouldRestore(fromBack,active,id);"));
  assert.ok(setActiveFn.includes("if(restoreModules)restoreModulesDir();else document.getElementById(\"main\").scrollIntoView"),
    "Al volver al directorio manda el scroll guardado, no el salto arriba");
  assert.ok(setActiveFn.includes('if(id==="modules"&&!restoreModules){modulesDirFilter="";modulesDirScrollY=0}'),
    "Entrada fresca al directorio: sin filtro heredado");
  // Restauración: texto en el campo, filtrado reaplicado y scroll repuesto.
  const restoreFn = app.slice(app.indexOf("function restoreModulesDir(){"), app.indexOf("/* setActive es el único camino"));
  assert.ok(restoreFn.includes("restoreModulesDirFilter();"));
  assert.ok(restoreFn.includes("window.scrollTo(0,modulesDirScrollY);"));
  const applyFn = app.slice(app.indexOf("function applyModulesDirFilter(){"), app.indexOf("function restoreModulesDirFilter(){"));
  assert.ok(applyFn.includes("normalizeText(input.value)"), "Mismo filtrado sin acentos de siempre");
  assert.ok(applyFn.includes('document.querySelectorAll("[data-module-group]")'));
  assert.ok(app.includes('document.addEventListener("input",e=>{if(e.target?.id==="moduleFilter")applyModulesDirFilter()});'),
    "El campo de búsqueda reutiliza el filtrado y guarda el texto en sesión");
});

test("el filtro sobrevive a un re-render del directorio y no se guarda en disco", () => {
  const modulesFn = app.slice(app.indexOf("function modulesPage(){"), app.indexOf("function modulePage(id){"));
  assert.ok(modulesFn.includes('value="\' + esc(modulesDirFilter) + \'"') || modulesFn.includes("esc(modulesDirFilter)"),
    "El campo repone el texto guardado, escapado");
  assert.ok(app.includes('if(active==="modules"&&modulesDirFilter)restoreModulesDirFilter();'),
    "render() reaplica el filtrado si el directorio se redibuja sin navegar");
  const block = app.slice(pureStart, app.indexOf("function heading(", pureStart));
  assert.doesNotMatch(block, /localStorage|sessionStorage/, "Filtro/scroll solo en memoria de sesión");
  assert.doesNotMatch(block, /\bconfirm\(|\bprompt\(/);
});

test("al bloquear se limpian filtro, scroll y origen de la Bóveda", () => {
  assert.ok(clearFn.includes('modulesDirFilter="";modulesDirScrollY=0;vaultReturnTo="";'));
  // Tras desbloquear, Volver desde un módulo va a Inicio, no al directorio anterior.
  assert.equal(navHistoryBack(navHistoryClear(), "gas").target, "home");
});

/* ---------- Bóveda desde Módulos: su Volver también vuelve al directorio ---------- */

test("la Bóveda recuerda si se entró desde Módulos sin entrar en el historial", () => {
  assert.ok(setActiveFn.includes('if(id==="vault"&&active!=="vault")vaultReturnTo=active;'),
    "Tarjeta Bóveda del directorio (data-go) registra el origen");
  assert.ok(app.includes('if(active!=="vault")vaultReturnTo=active;active="vault";'),
    "Abrir desde Mi espacio registra ese origen");
  assert.ok(app.includes('if(action==="back"){lockPrivateVault();navFromBack=true;await setActive(vaultReturnTo==="modules"?"modules":"space")}'));
  assert.ok(app.includes('if(action==="lock"){lockPrivateVault();navFromBack=true;await setActive(vaultReturnTo==="modules"?"modules":"space");toast("Bóveda bloqueada.")}'));
  // La Bóveda sigue fuera de la pila: tras volver al directorio, Volver va a Inicio.
  const h = navHistoryPush(["home"], "modules", "vault");
  assert.deepEqual(h, ["home"]);
  assert.equal(navHistoryBack(h, "modules").target, "home");
});
