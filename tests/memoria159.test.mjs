/* test.159: Memoria y vida. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const backup = await readFile(new URL("../backup97.js", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");

const dStart = app.indexOf("/* AUDIT103-DATES-START"), dEnd = app.indexOf("/* AUDIT103-DATES-END */");
const medStart = app.indexOf("/* MEDICINAS149-START"), medEnd = app.indexOf("/* MEDICINAS149-END */");
const cStart = app.indexOf("/* CUMPLE150-START"), cEnd = app.indexOf("/* CUMPLE150-END */");
const recStart = app.indexOf("/* RECUERDOS155-START"), recEnd = app.indexOf("/* RECUERDOS155-END */");
const start = app.indexOf("/* MEMORIA159-START"), end = app.indexOf("/* MEMORIA159-END */");
assert.ok(start > recStart && end > start);
const ctx = {};
vm.runInNewContext(
  "function keyDate(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}\n" +
  app.slice(dStart, dEnd) + "\n" + app.slice(medStart, medEnd) + "\n" + app.slice(cStart, cEnd) + "\n" +
  app.slice(recStart, recEnd) + "\n" + app.slice(start, end) +
  "\n;globalThis.f={conversationValidate159,conversationSearch159,conversationPeople159,favorValidate159,favorSearch159,favorTotals159,lifePlaceValidate159,hoyHace159,hoyHaceLabel159,capsuleValidate,capsuleState};",
  ctx);
const f = ctx.f;
const J = (v) => JSON.stringify(v);

test("159 conversaciones: validación, etiquetas y búsqueda por persona/texto/fecha/contexto", () => {
  const ok = f.conversationValidate159(
    { person: "Persona ficticia", said: "El domingo comemos en casa", date: "2026-12-20",
      context: "Por teléfono", tags: "familia, domingo, Familia" }, "2026-12-26");
  assert.equal(ok.ok, true);
  assert.equal(J(ok.item.tags), J(["familia", "domingo"]));
  assert.equal(f.conversationValidate159({ person: "", said: "x", date: "2026-12-20" }, "2026-12-26").ok, false);
  assert.equal(f.conversationValidate159({ person: "X", said: "x", date: "2027-01-01" }, "2026-12-26").ok, false, "sin futuro");
  const list = [
    { id: "c1", ...ok.item },
    { id: "c2", person: "Otra ficticia", said: "Trae el taladro", date: "2026-11-01", context: "En el taller", tags: ["casa"] },
  ];
  assert.equal(f.conversationSearch159(list, "persona domingo").length, 1);
  assert.equal(f.conversationSearch159(list, "2026-11-01")[0].id, "c2");
  assert.equal(f.conversationSearch159(list, "telefono").length, 1, "sin acentos también");
  assert.equal(J(f.conversationPeople159(list)), J(["Otra ficticia", "Persona ficticia"]));
  assert.ok(app.includes('["conversationNotes","conversaciones","Memoria de conversaciones"'), "buscador global");
});

test("159 caja futuro: mismas cápsulas, sellada hasta su fecha, honestidad declarada", () => {
  const ok = f.capsuleValidate({ title: "Para mí", body: "Hola futuro ficticio", openDate: "2027-12-26" }, "2026-12-26");
  assert.equal(ok.ok, true);
  assert.equal(f.capsuleState({ ...ok.item, id: "b1" }, "2027-12-25").sealed, true);
  assert.equal(f.capsuleState({ ...ok.item, id: "b1" }, "2027-12-26").ready, true);
  assert.ok(app.includes("no es una imposibilidad absoluta de acceso para quien tenga tu propia contraseña"));
  assert.ok(app.includes("misma caja que la cápsula del tiempo de Recuerdos y tiempo: una sola lista, sin duplicar"));
  assert.ok(app.includes('data-go="cajaFuturo">Abrirla'), "aviso en Inicio lleva a la caja");
  const searchBlock = app.slice(app.indexOf("function searchResults()"), app.indexOf("function searchPage()"));
  assert.ok(searchBlock.includes("normalizeText(c.title)"), "solo título de la caja");
  assert.ok(!searchBlock.includes("c.body"), "el interior sellado no se busca");
});

test("159 favores: dinero/objeto, totales solo pendientes, búsqueda y estado", () => {
  const money = f.favorValidate159(
    { person: "Luis ficticio", direction: "Me debe", kind: "Dinero", amount: "20,50",
      concept: "La cena", date: "2026-12-20", dueDate: "2026-12-30", status: "Pendiente" }, "2026-12-26");
  assert.equal(money.ok, true);
  assert.equal(money.item.amount, 20.5);
  assert.equal(f.favorValidate159({ person: "X", kind: "Dinero", amount: 0, concept: "y", date: "2026-12-20" }, "2026-12-26").ok, false);
  const obj = f.favorValidate159(
    { person: "Ana ficticia", direction: "Le debo", kind: "Objeto", concept: "El taladro",
      date: "2026-12-21", status: "Pendiente" }, "2026-12-26");
  assert.equal(obj.ok, true);
  assert.equal(obj.item.amount, null);
  const list = [
    { id: "f1", ...money.item },
    { id: "f2", ...obj.item },
    { id: "f3", person: "Luis ficticio", direction: "Le debo", kind: "Dinero", amount: 5,
      concept: "Café", date: "2026-12-01", status: "Devuelto", returnedDate: "2026-12-02" },
  ];
  const t = f.favorTotals159(list);
  assert.equal(t.pending, 2); assert.equal(t.returned, 1);
  assert.equal(t.owedToMe, 20.5); assert.equal(t.iOwe, 0);
  assert.equal(t.objectsPending, 1); assert.equal(t.net, 20.5);
  assert.equal(f.favorSearch159(list, "luis pendiente").length, 1);
  assert.equal(f.favorSearch159(list, "taladro")[0].id, "f2");
  assert.ok(app.includes("Sin malos rollos") && app.includes("toggle-favor"));
});

test("159 mapa de tu vida: misma colección places, coordenadas solo si las pone él", () => {
  const ok = f.lifePlaceValidate159(
    { title: "Faro ficticio", date: "2026-08-15", address: "Pueblo ficticio",
      latitude: "", longitude: "", notes: "Atardecer" }, "2026-12-26");
  assert.equal(ok.ok, true);
  assert.equal(ok.item.latitude, "");
  assert.equal(f.lifePlaceValidate159(
    { title: "X", date: "2026-08-15", latitude: "36.5", longitude: "" }, "2026-12-26").ok, false,
    "coordenadas en pareja o ninguna");
  assert.equal(f.lifePlaceValidate159(
    { title: "X", date: "2026-08-15", latitude: "999", longitude: "0" }, "2026-12-26").ok, false);
  assert.equal(f.lifePlaceValidate159(
    { title: "X", date: "2027-01-01" }, "2026-12-26").ok, false, "visitado, no futuro");
  assert.ok(app.includes("placesMapHtml(records(\"places\"))"), "mapa local existente");
  assert.ok(app.includes("no envía tu ubicación a ningún servidor"));
  assert.ok(app.includes("misma lista que Lugares visitados"));
  const page = app.slice(app.indexOf("function mapaVidaPage159()"), app.indexOf("function hoyHaceRowsHtml159"));
  assert.ok(!page.includes("maps.apple.com") && !page.includes("nominatim"), "sin servidores de mapas aquí");
  assert.ok(page.includes('accept="image/*"'), "foto cifrada");
});

test("159 Hoy hace X: aniversarios de todo, sin duplicar avisos de Recuerdos", () => {
  const data = {
    dayMemories: [
      { id: "d1", date: "2025-12-26", note: "Hace un año: aviso de Recuerdos" },
      { id: "d2", date: "2024-12-26", note: "Hace dos años" },
    ],
    memories: [{ id: "m1", date: "2023-12-26", title: "Recuerdo ficticio", body: "Texto" }],
    diary: [{ id: "j1", date: "2025-12-26", title: "Diario ficticio", body: "Texto" }],
    places: [{ id: "p1", date: "2022-12-26", title: "Lugar ficticio", address: "Pueblo" }],
    conversationNotes: [{ id: "c1", date: "2025-12-26", person: "Persona ficticia", said: "Hola" }],
    favorsLoans: [{ id: "f1", date: "2025-12-26", title: "Favor ficticio", status: "Pendiente" }],
    birthdays: [{ id: "b1", date: "1990-12-26", title: "Cumple ficticio" }],
    countdowns: [{ id: "k1", date: "2025-12-26", title: "Fecha ficticia" }],
    events: [
      { id: "e1", date: "2025-12-26", title: "Evento ficticio", repeat: "No se repite" },
      { id: "e2", date: "2025-12-26", title: "Repetido", repeat: "Semanal" },
    ],
  };
  const items = f.hoyHace159(data, "2026-12-26");
  const ids = items.map((x) => x.id);
  assert.ok(!ids.includes("d1"), "el año de Recuerdos no se duplica");
  assert.ok(ids.includes("d2"), "desde el segundo aniversario sí");
  for (const id of ["m1", "j1", "p1", "c1", "f1", "b1", "k1", "e1"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("e2"), "eventos repetidos fuera");
  assert.equal(f.hoyHaceLabel159(1), "Hoy hace un año");
  assert.equal(f.hoyHaceLabel159(4), "Hoy hace 4 años");
  const leap = f.hoyHace159({ diary: [{ id: "l1", date: "2024-02-29", title: "Bisiesto" }] }, "2026-02-28");
  assert.equal(leap.length, 1);
  assert.equal(leap[0].leap, true);
  assert.ok(app.includes("recuerdosHomeCards()+hoyHaceCard159()"), "tarjeta en Inicio");
  assert.ok(app.includes("Sin duplicar avisos"));
});

test("159 rutas Mis cosas, papelera, copia y accesibilidad", () => {
  for (const id of ["conversaciones", "cajaFuturo", "favores", "mapaVida", "hoyHace"])
    assert.ok(app.includes('{id:"' + id + '"'), id);
  assert.ok(app.includes('"recuerdos","conversaciones","cajaFuturo","favores","mapaVida","hoyHace"'),
    "grupo Mis cosas");
  for (const route of ['case"conversaciones":return conversacionesPage159();',
    'case"cajaFuturo":return cajaFuturoPage159();', 'case"favores":return favoresPage159();',
    'case"mapaVida":return mapaVidaPage159();', 'case"hoyHace":return hoyHacePage159();'])
    assert.ok(app.includes(route), route);
  assert.ok(app.includes('removeItem("conversationNotes",id)') &&
    app.includes('removeItem("favorsLoans",id)') &&
    app.includes('removeItem("timeCapsules",id)'), "papelera 30 días");
  assert.ok(backup.includes('"conversationNotes", "favorsLoans"'), "cuentan para aviso de copia");
  assert.ok(css.includes("[data-mem159-action]{min-height:44px;min-width:44px}"));
  assert.ok(css.includes("[data-mem159-search]{font-size:16px"));
  assert.ok(!app.slice(start, end).includes("confirm("), "sin confirm nativo en el bloque nuevo");
});

test("159 actualización desde test.158: datos ficticios e identificadores intactos", () => {
  const dStart = app.indexOf("const defaults=()=>({");
  const dEnd = app.indexOf("});", dStart) + 3;
  const mStart = app.indexOf("function mergeLoadedData(loaded)");
  const mEnd = app.indexOf("\n", mStart);
  const c = {};
  vm.runInNewContext(app.slice(dStart, dEnd) + "\n" + app.slice(mStart, mEnd) +
    "\n;globalThis.merge=mergeLoadedData;", c);
  const old158 = {
    tasks: [{ id: "t-ficticia", title: "Tarea ficticia" }],
    places: [{ id: "p-ficticio", title: "Lugar ficticio", date: "2026-08-15", latitude: 36.5, longitude: -4.88 }],
    timeCapsules: [{ id: "cap-ficticia", title: "Cápsula ficticia", body: "Secreto ficticio",
      createdDate: "2026-12-01", openDate: "2027-12-01", openedAt: "" }],
    dayMemories: [{ id: "d-ficticio", date: "2026-12-20", note: "Recuerdo ficticio" }],
    trash: [{ collection: "tasks", item: { id: "t-borrada", title: "Borrada ficticia" },
      deletedAt: "2026-12-20T10:00:00.000Z" }],
    settings: { name: "Nombre ficticio", favoriteModules: ["recuerdos", "places"] },
  };
  const merged = c.merge(JSON.parse(JSON.stringify(old158)));
  assert.equal(merged.tasks[0].id, "t-ficticia");
  assert.equal(merged.places[0].id, "p-ficticio", "lugares intactos para el mapa");
  assert.equal(merged.timeCapsules[0].id, "cap-ficticia", "cápsulas intactas para la caja");
  assert.equal(merged.dayMemories[0].id, "d-ficticio");
  assert.equal(merged.trash.length, 1);
  assert.equal(J(merged.conversationNotes), J([]));
  assert.equal(J(merged.favorsLoans), J([]));
  assert.equal(J(merged.settings.favoriteModules), J(["recuerdos", "places"]));
});

test("159 versión, SW v230 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.160"'));
  assert.ok(sw.includes('"mi-dia-2-0-v230"'));
  assert.ok(index.includes("app.js?v=186") && index.includes("styles.css?v=74") &&
    index.includes("backup97.js?v=10"));
  assert.ok(sw.includes("./app.js?v=186") && sw.includes("./styles.css?v=74") &&
    sw.includes("./backup97.js?v=10"));
  assert.ok(preview.startsWith("Mi Todo — preview-release\nFecha: 2026-12-26\nBuild: 2.0.0-test.160\nRama: mi-dia-2-0"));
  assert.ok(preview.includes("Service Worker actualizado a v230"));
  assert.ok(preview.includes("Memoria y vida"));
});
