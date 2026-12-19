/* Pruebas del campo «Cine» en visitas al cine (test.107, media.js).
   Solo datos ficticios. media.js es un script clásico: se carga con
   import dinámico tras preparar globalThis.window, y el formulario se
   simula con una raíz falsa que captura los manejadores de eventos. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../media.js");
const Media = globalThis.window.MiDiaMedia;
const T = Media._test;

/* Visitas ficticias: dos en el mismo cine (con distinta escritura), una
   en otro cine y una antigua sin campo «cinema» (anterior a test.107). */
const VISITS = [
  { id: "cin-1", date: "2026-12-01", movie: "Película ficticia uno", cinema: "Cines Ficticios del Centro" },
  { id: "cin-2", date: "2026-12-05", movie: "Película ficticia dos", cinema: "cines ficticios del centro" },
  { id: "cin-3", date: "2026-11-20", movie: "Película ficticia tres", cinema: "Multicines Inventados", campoExtra: "se conserva" },
  { id: "cin-vieja", date: "2026-10-03", movie: "Película ficticia antigua" }
];

function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    handlers,
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector() { return null; }
  };
}

function mount(visits) {
  const root = fakeRoot();
  const box = { saved: null, toasts: [] };
  Media.mount(root, {
    mediaItems: [],
    cinemaVisits: visits.map((v) => ({ ...v })),
    onMediaItems() {},
    onCinemaVisits(list) { box.saved = list; },
    confirm: async () => true,
    toast(msg) { box.toasts.push(msg); }
  });
  return { root, box };
}

function fireInput(root, id, value) {
  root.handlers.input({ target: { id, value, getAttribute: () => null } });
}
function fireChange(root, id, value) {
  root.handlers.change({ target: { id, value, getAttribute: () => null } });
}
function click(root, attrs) {
  const btn = { getAttribute: (name) => (name in attrs ? attrs[name] : null) };
  root.handlers.click({ target: { closest: () => btn } });
}
async function settle() {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
}

test("usedCinemas: cines ya usados sin duplicados y en orden alfabético", () => {
  assert.deepEqual(T.usedCinemas(VISITS), ["Cines Ficticios del Centro", "Multicines Inventados"]);
  assert.deepEqual(T.usedCinemas([]), []);
  assert.deepEqual(T.usedCinemas(null), []);
  assert.deepEqual(T.usedCinemas([{ id: "x", cinema: "  " }, null, {}]), []);
});

test("cinemaOptions añade el valor actual al editar sin duplicarlo", () => {
  assert.deepEqual(T.cinemaOptions(VISITS, "Cine Único Ficticio"),
    ["Cine Único Ficticio", "Cines Ficticios del Centro", "Multicines Inventados"]);
  assert.deepEqual(T.cinemaOptions(VISITS, "multicines inventados"),
    ["Cines Ficticios del Centro", "Multicines Inventados"]);
  assert.deepEqual(T.cinemaOptions(VISITS, ""), T.usedCinemas(VISITS));
});

test("el desplegable trae los cines usados, «Sin indicar» y «✏️ Otro… (escribir)»", () => {
  const { root } = mount(VISITS);
  const html = root.innerHTML;
  assert.match(html, /<label for="mediaVisitCinema">Cine \(opcional\)<\/label>/);
  assert.match(html, /<select id="mediaVisitCinema" data-media-cinema-combo="1">/);
  assert.match(html, /<option value="" selected>Sin indicar<\/option>/);
  /* El cine repetido con otra escritura aparece una sola vez como opción. */
  assert.equal((html.match(/>Cines Ficticios del Centro<\/option>/g) || []).length, 1);
  assert.ok(!html.includes(">cines ficticios del centro</option>"));
  assert.ok(html.includes('value="Multicines Inventados"'));
  assert.match(html, /<option value="__otro__">✏️ Otro… \(escribir\)<\/option>/);
});

test("guardar una visita eligiendo un cine ya usado guarda el campo cinema", async () => {
  const { root, box } = mount(VISITS);
  fireInput(root, "mediaVisitDate", "2026-12-18");
  fireInput(root, "mediaVisitMovie", "Película ficticia nueva");
  fireChange(root, "mediaVisitCinema", "Multicines Inventados");
  click(root, { "data-media-action": "add-visit" });
  await settle();
  assert.equal(box.saved.length, VISITS.length + 1);
  const nueva = box.saved[box.saved.length - 1];
  assert.equal(nueva.movie, "Película ficticia nueva");
  assert.equal(nueva.date, "2026-12-18");
  assert.equal(nueva.cinema, "Multicines Inventados");
  assert.ok(box.toasts.some((m) => m.includes("🎬 Multicines Inventados")));
});

test("«Otro…» convierte el desplegable en texto libre y guarda el cine escrito", async () => {
  const { root, box } = mount(VISITS);
  fireChange(root, "mediaVisitCinema", "__otro__");
  assert.match(root.innerHTML, /<input id="mediaVisitCinema" type="text" maxlength="120"/);
  assert.match(root.innerHTML, /Elegir de la lista/);
  fireInput(root, "mediaVisitDate", "2026-12-18");
  fireInput(root, "mediaVisitMovie", "Película ficticia de estreno");
  fireInput(root, "mediaVisitCinema", "  Cine Nuevo Ficticio  ");
  click(root, { "data-media-action": "add-visit" });
  await settle();
  const nueva = box.saved[box.saved.length - 1];
  assert.equal(nueva.cinema, "Cine Nuevo Ficticio");
  /* Tras guardar, el formulario vuelve al desplegable y el cine nuevo
     ya aparece entre los usados. */
  assert.match(root.innerHTML, /<select id="mediaVisitCinema"/);
  assert.ok(root.innerHTML.includes('value="Cine Nuevo Ficticio"'));
});

test("desde el texto libre se puede volver a la lista conservando lo escrito", () => {
  const { root } = mount(VISITS);
  fireChange(root, "mediaVisitCinema", "__otro__");
  fireInput(root, "mediaVisitCinema", "Cine Escrito Ficticio");
  click(root, { "data-media-action": "cinema-list" });
  assert.match(root.innerHTML, /<select id="mediaVisitCinema"/);
  assert.match(root.innerHTML, /<option value="Cine Escrito Ficticio" selected>/);
});

test("el cine es opcional: sin indicarlo la visita se guarda sin campo cinema", async () => {
  const { root, box } = mount([]);
  fireInput(root, "mediaVisitDate", "2026-12-18");
  fireInput(root, "mediaVisitMovie", "Película ficticia sin cine");
  click(root, { "data-media-action": "add-visit" });
  await settle();
  assert.equal(box.saved.length, 1);
  assert.ok(!("cinema" in box.saved[0]));
});

test("la lista pinta «🎬 <cine>» solo en las visitas que lo tienen", () => {
  const { root } = mount(VISITS);
  assert.ok(root.innerHTML.includes("<small>🎬 Cines Ficticios del Centro</small>"));
  assert.ok(root.innerHTML.includes("<small>🎬 Multicines Inventados</small>"));
  /* La visita antigua se pinta sin cine: ni inventado ni «Sin indicar». */
  const antigua = root.innerHTML.split("Película ficticia antigua")[1].split("</div>")[0];
  assert.ok(!antigua.includes("🎬"));
});

test("editar una visita cambia su cine y conserva el resto del registro", async () => {
  const { root, box } = mount(VISITS);
  click(root, { "data-media-visit-edit": "cin-3" });
  /* El formulario se rellena con la visita y su cine elegido. */
  assert.match(root.innerHTML, /Estás editando la visita/);
  assert.match(root.innerHTML, /<option value="Multicines Inventados" selected>/);
  assert.match(root.innerHTML, /Guardar cambios/);
  fireChange(root, "mediaVisitCinema", "Cines Ficticios del Centro");
  click(root, { "data-media-action": "add-visit" });
  await settle();
  assert.equal(box.saved.length, VISITS.length);
  const editada = box.saved.find((v) => v.id === "cin-3");
  assert.equal(editada.cinema, "Cines Ficticios del Centro");
  assert.equal(editada.movie, "Película ficticia tres");
  assert.equal(editada.campoExtra, "se conserva");
  assert.ok(root.innerHTML.includes("<small>🎬 Cines Ficticios del Centro</small>"));
});

test("visita antigua sin cine: no se inventa ninguno y se completa al editar", async () => {
  const vieja = [{ id: "cin-vieja", date: "2026-10-03", movie: "Película ficticia antigua" }];
  const { root, box } = mount(vieja);
  assert.ok(!root.innerHTML.includes("<small>🎬"));
  /* Sin ningún cine usado no hay filtro por cine que pintar. */
  assert.ok(!root.innerHTML.includes('id="mediaFilterCinema"'));
  click(root, { "data-media-visit-edit": "cin-vieja" });
  assert.match(root.innerHTML, /<option value="" selected>Sin indicar<\/option>/);
  fireChange(root, "mediaVisitCinema", "__otro__");
  fireInput(root, "mediaVisitCinema", "Cine de Siempre Ficticio");
  click(root, { "data-media-action": "add-visit" });
  await settle();
  assert.equal(box.saved.length, 1);
  assert.equal(box.saved[0].id, "cin-vieja");
  assert.equal(box.saved[0].cinema, "Cine de Siempre Ficticio");
  assert.ok(root.innerHTML.includes("<small>🎬 Cine de Siempre Ficticio</small>"));
});

test("al editar se puede quitar el cine y el campo desaparece del registro", async () => {
  const { root, box } = mount(VISITS);
  click(root, { "data-media-visit-edit": "cin-1" });
  fireChange(root, "mediaVisitCinema", "");
  click(root, { "data-media-action": "add-visit" });
  await settle();
  const editada = box.saved.find((v) => v.id === "cin-1");
  assert.ok(!("cinema" in editada));
});

test("cancelar la edición no guarda nada y limpia el formulario", async () => {
  const { root, box } = mount(VISITS);
  click(root, { "data-media-visit-edit": "cin-1" });
  fireChange(root, "mediaVisitCinema", "Multicines Inventados");
  click(root, { "data-media-action": "cancel-visit-edit" });
  await settle();
  assert.equal(box.saved, null);
  assert.match(root.innerHTML, /Registrar la visita/);
  assert.match(root.innerHTML, /<option value="" selected>Sin indicar<\/option>/);
});

test("filtro por cine: por cine concreto, sin cine y todos", async () => {
  assert.deepEqual(T.filterVisits(VISITS, "Todos").length, 4);
  assert.deepEqual(T.filterVisits(VISITS, "cines ficticios del centro").map((v) => v.id), ["cin-1", "cin-2"]);
  assert.deepEqual(T.filterVisits(VISITS, "__sin_cine__").map((v) => v.id), ["cin-vieja"]);
  const { root } = mount(VISITS);
  assert.match(root.innerHTML, /<label for="mediaFilterCinema">Filtrar visitas por cine<\/label>/);
  fireChange(root, "mediaFilterCinema", "Multicines Inventados");
  assert.ok(root.innerHTML.includes("Película ficticia tres"));
  assert.ok(!root.innerHTML.includes("Película ficticia antigua"));
  fireChange(root, "mediaFilterCinema", "__sin_cine__");
  assert.ok(root.innerHTML.includes("Película ficticia antigua"));
  assert.ok(!root.innerHTML.includes("Película ficticia tres"));
});

test("makeVisit/updateVisit: recorta, limita y nunca guarda el centinela «__otro__»", () => {
  const v = T.makeVisit({ date: "2026-12-18", movie: "  Ficticia  ", cinema: "  " + "x".repeat(200) }, "cin-x");
  assert.equal(v.movie, "Ficticia");
  assert.equal(v.cinema.length, T.MAX_CINEMA);
  assert.ok(!("cinema" in T.makeVisit({ date: "2026-12-18", movie: "Ficticia", cinema: "__otro__" }, "cin-y")));
  assert.ok(!("cinema" in T.makeVisit({ date: "2026-12-18", movie: "Ficticia", cinema: "   " }, "cin-z")));
  const antigua = { id: "cin-vieja", date: "2026-10-03", movie: "Antigua", otroCampo: 7 };
  const completada = T.updateVisit(antigua, { date: "2026-10-03", movie: "Antigua", cinema: "Cine Ficticio" });
  assert.equal(completada.cinema, "Cine Ficticio");
  assert.equal(completada.otroCampo, 7);
  assert.ok(!("cinema" in antigua), "updateVisit no modifica el registro original");
  assert.equal(T.cinemaOf({ cinema: "  Cine Ficticio " }), "Cine Ficticio");
  assert.equal(T.cinemaOf({}), "");
  assert.equal(T.cinemaOf(null), "");
});

test("sin confirm()/prompt() nativos y controles dentro de .field/.btn (44 px, 16 px)", async () => {
  const src = await readFile(new URL("../media.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  const { root } = mount(VISITS);
  /* El desplegable, el filtro y los botones usan las clases compartidas
     de styles.css (.field select/input: min-height 44px y 16px en
     móvil; .btn: min-height 44px). */
  assert.match(root.innerHTML, /<div class="field"><label for="mediaVisitCinema">/);
  assert.match(root.innerHTML, /<div class="field" style="margin-top:14px;margin-bottom:0"><label for="mediaFilterCinema">/);
  assert.match(root.innerHTML, /class="btn secondary" data-media-visit-edit="cin-1"/);
});
