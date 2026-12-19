/* Pruebas de las mejoras test.104 en el núcleo (app.js, index.html,
   crypto.js, styles.css): puntos 1+3, 4, 5, 7, 8, 9, 11 y arreglos
   B-08, B-09, B-20, B-23. Solo lectura de texto y datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, html, css, crypto] = await Promise.all([
  read("app.js"), read("index.html"), read("styles.css"), read("crypto.js")
]);

/* ---------- 1+3: la cortina ya no tapa la portada ---------- */

test("1+3: al volver a primer plano la cortina se oculta antes de reautenticar", () => {
  const i = app.indexOf('if(curtain)curtain.hidden=true;if(needsReauth)');
  assert.ok(i > 0, "la cortina debe ocultarse antes de la rama needsReauth");
});

test("1+3: startApp oculta la cortina antes de pedir la clave maestra", () => {
  const start = app.indexOf("async function startApp()");
  const hide = app.indexOf("startCurtain.hidden=true", start);
  const init = app.indexOf("MiDiaSecurity.initialize()", start);
  assert.ok(hide > start && hide < init, "ocultar cortina antes de initialize()");
});

test("1+3: la cortina tiene botón «Volver a la portada» con handler", () => {
  assert.ok(html.includes('data-action="curtain-home"'));
  assert.ok(html.includes("Volver a la portada"));
  assert.ok(app.includes('case"curtain-home"'));
  assert.ok(!html.includes('id="privacyCurtain" class="privacy-curtain" aria-hidden="true"'),
    "la cortina ya no debe ocultar su botón a la accesibilidad");
});

test("1+3: pageshow recupera la app si vuelve sin visibilitychange", () => {
  assert.ok(app.includes('window.addEventListener("pageshow"'));
});

test("1+3: el bloqueo por PIN ofrece volver a la portada con clave maestra", () => {
  assert.ok(app.includes("Volver a la portada · clave maestra"));
});

/* ---------- 4: dinero y pagos pendientes en Clases ---------- */

test("4: Clases muestra cobrado, cobrado este mes y pendiente de cobro", () => {
  assert.ok(app.includes('stat("Pendiente de cobro"'));
  assert.ok(app.includes('stat("Cobrado este mes"'));
  assert.ok(app.includes("pendingPay"));
});

/* ---------- 5+7: desplegables combo ---------- */

test("5+7: existe el tipo combo con valores existentes y opción Otro", () => {
  assert.ok(app.includes("function comboOptions("));
  assert.ok(app.includes('data-combo="'));
  assert.ok(app.includes("__otro__"));
  assert.ok(app.includes("✏️ Otro… (escribir)"));
});

test("5: la clase elige alumno, duración 60/75/90 e importe desde desplegable", () => {
  assert.ok(app.includes('lessons:[["title","Alumno / clase","combo",1'));
  assert.ok(app.includes('presets:["30","45","60","75","90","120"]'));
  assert.ok(app.includes('["amount","Importe (€)","combo"'));
  assert.ok(app.includes('fromCol:"students"'));
});

test("7: categoría y responsable de tareas son desplegables", () => {
  assert.ok(app.includes('["category","Categoría","combo",0,{presets:["Personal","Trabajo"'));
  assert.ok(app.includes('["assignedTo","Responsable","combo"'));
});

test("5+7: combo requerido avisa con mensaje propio, sin validación nativa muda", () => {
  assert.ok(app.includes('data-required="1"'));
  assert.ok(app.includes("Elige un valor de la lista"));
});

/* ---------- 8: botón atrás en Galería ---------- */

test("8: Galería tiene botón Volver y hay historial de navegación", () => {
  assert.ok(app.includes('data-action="go-back">← Volver</button>'));
  assert.ok(app.includes("navHistory"));
  assert.ok(app.includes('case"go-back"'));
});

/* ---------- 9: sugerencias del asesor clicables ---------- */

test("9: la sugerencia y los avisos del asesor en Inicio son clicables", () => {
  assert.ok(app.includes('data-advisor-go="suggestions"'));
  assert.ok(app.includes('data-advisor-go="alerts"'));
  assert.ok(app.includes('id="advisorSuggestions"'));
  assert.ok(app.includes('id="advisorAlerts"'));
  assert.ok(css.includes(".advisor-clickable"));
});

/* ---------- 11: Apple Calendar desde la tarea ---------- */

test("11: el formulario de tareas ofrece añadir a Apple Calendar vía .ics", () => {
  assert.ok(app.includes('data-action="form-ics"'));
  assert.ok(app.includes("Añadir a Apple Calendar"));
  assert.ok(app.includes("function buildSingleIcs("));
  assert.ok(app.includes("BEGIN:VALARM"));
  assert.ok(app.includes("no puede escribir directamente en Apple Calendar"),
    "debe declarar el límite honesto");
});

/* ---------- B-08 / B-09 ---------- */

test("B-08: frame-buster al inicio del primer script", () => {
  assert.ok(crypto.includes("window.top !== window.self"));
  assert.ok(crypto.includes("marco ajeno"));
});

test("B-09: CSP connect-src con lista de hosts, sin comodín https:", () => {
  assert.ok(!html.includes("connect-src 'self' https:;"));
  for (const host of ["api.open-meteo.com", "site.api.espn.com", "api.allorigins.win",
    "proxy.cors.dev", "raw.githubusercontent.com", "sedeaplicaciones.minetur.gob.es",
    "nominatim.openstreetmap.org"]) {
    assert.ok(html.includes("https://" + host), "falta " + host + " en la CSP");
  }
});

/* ---------- B-20 / B-23 ---------- */

test("B-20: las listas largas se paginan con «Mostrar más»", () => {
  assert.ok(app.includes("data-list-more="));
  assert.ok(app.includes("Mostrar más · quedan"));
  assert.ok(app.includes("listVisibleCounts"));
});

test("B-20: los campos de texto tienen límite de longitud", () => {
  assert.ok(app.includes('maxlength="5000"'));
  assert.ok(app.includes('maxlength="200"'));
});

test("B-23: Ajustes incluye la lista para cambiar de iPhone", () => {
  assert.ok(app.includes("Lista para cambiar de iPhone"));
  assert.ok(app.includes("data-iphone-check="));
  assert.ok(app.includes("la Bóveda NO va dentro de la copia general"));
});
