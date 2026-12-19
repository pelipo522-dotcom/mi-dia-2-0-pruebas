import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Biblioteca de archivos clasificada por apartado y por tipo
// (test.107). Datos totalmente ficticios y solo METADATOS ligeros,
// como los que devuelve listAllEncryptedAttachments (índice de
// db.js): nunca el contenido de ningún archivo.
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const db = readFileSync(new URL("../db.js", import.meta.url), "utf8");

const blockStart = app.indexOf("/* Biblioteca de archivos clasificada");
const blockEnd = app.indexOf("async function populateDocumentAttachments(){", blockStart);
assert.ok(blockStart >= 0 && blockEnd > blockStart, "falta el bloque de la biblioteca clasificada");
const block = app.slice(blockStart, blockEnd);

// Ejecuta el bloque real de app.js con dobles mínimos de DOM/datos.
function loadLibrary({ data, cache, controls }) {
  const library = {
    innerHTML: "",
    insertAdjacentHTML(_pos, html) { this.innerHTML += html; },
  };
  const documentStub = {
    getElementById(id) {
      if (id === "allAttachmentsLibrary") return library;
      return controls[id] ? { value: controls[id] } : null;
    },
  };
  const factory = new Function(
    "esc", "normalizeText", "plural", "attachmentLabel", "attachmentDateValue",
    "data", "attachmentLibraryCache", "document",
    block + "\nreturn {ATTACHMENT_LIBRARY_TYPES,ATTACHMENT_LIBRARY_SECTIONS,attachmentLibraryType,attachmentLibraryAutoSection,attachmentLibraryClassify,attachmentLibraryFilter,attachmentLibraryGroups,attachmentLibraryAssignSection,renderAttachmentLibrary};"
  );
  const api = factory(
    (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    (v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(),
    (n, sing, plur) => (Number(n) === 1 ? sing : plur),
    (id) => "Registro ficticio " + id,
    (item) => Date.parse(item.createdAt || "") || 0,
    data, cache, documentStub
  );
  return { api, library };
}

const DATA = {
  projects: [{ id: "viaje-1", title: "Viaje ficticio", planItems: [{ id: "etapa-1", title: "Etapa ficticia", type: "stop" }] }],
  courses: [{ id: "curso-1", title: "Curso ficticio" }],
  audiobooks: [{ id: "libro-1", title: "Tema ficticio", attachmentId: "att-libro" }],
  lessons: [{ id: "clase-1", title: "Clase ficticia" }],
  documents: [{ id: "doc-1", title: "Documento ficticio" }],
  diary: [{ id: "diario-1", title: "Entrada ficticia" }],
  voiceNotes: [{ id: "voz-1", title: "Nota ficticia", attachmentId: "att-voz" }],
  bills: [{ id: "factura-1", title: "Factura ficticia" }],
  transactions: [{ id: "gasto-1", title: "Gasto ficticio" }],
  goals: [{ id: "meta-1", title: "Meta ficticia" }],
  trash: [{ collection: "lessons", item: { id: "clase-papelera", title: "Clase en papelera" } }],
  settings: {},
};

const META = [
  { id: "att-viaje-pdf", documentId: "viaje-1", name: "reserva-ficticia.pdf", type: "application/pdf", size: 2048, createdAt: "2026-12-19T10:00:00Z" },
  { id: "att-etapa-foto", documentId: "etapa-1", name: "hotel-ficticio.jpg", type: "image/jpeg", size: 1024, createdAt: "2026-12-19T11:00:00Z" },
  { id: "att-curso", documentId: "curso-1", name: "certificado-ficticio.pdf", type: "application/pdf", size: 1024, createdAt: "2026-12-19T09:00:00Z" },
  { id: "att-libro", documentId: "libro-1", name: "tema-ficticio.pdf", type: "application/pdf", size: 4096, createdAt: "2026-12-19T08:00:00Z" },
  { id: "att-clase", documentId: "clase-1", name: "ejercicios-ficticios.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 1024, createdAt: "2026-12-19T07:00:00Z" },
  { id: "att-doc", documentId: "doc-1", name: "contrato-ficticio.pdf", type: "application/pdf", size: 1024, createdAt: "2026-12-19T06:00:00Z" },
  { id: "att-voz", documentId: "voz-1", name: "nota-ficticia.m4a", type: "audio/mp4", size: 1024, createdAt: "2026-12-19T05:00:00Z" },
  { id: "att-galeria", documentId: "__gallery__", name: "foto-ficticia.png", type: "image/png", size: 1024, createdAt: "2026-12-19T04:00:00Z" },
  { id: "att-recibo", documentId: "factura-1", name: "recibo-ficticio.pdf", type: "application/pdf", size: 1024, createdAt: "2026-12-19T03:00:00Z" },
  { id: "att-huerfano", documentId: "registro-borrado", name: "suelto-ficticio.bin", type: "application/octet-stream", size: 512, createdAt: "2026-12-19T02:00:00Z" },
];

const { api } = loadLibrary({ data: DATA, cache: META, controls: {} });
const classified = META.map((meta) => api.attachmentLibraryClassify(meta, DATA, undefined));
const byId = Object.fromEntries(classified.map((entry) => [entry.meta.id, entry]));

test("clasificación por tipo desde MIME y, si falta, desde la extensión", () => {
  const t = api.attachmentLibraryType;
  assert.equal(t({ name: "a.pdf", type: "application/pdf" }), "pdf");
  assert.equal(t({ name: "a.PDF", type: "" }), "pdf");
  assert.equal(t({ name: "foto.HEIC", type: "" }), "image");
  assert.equal(t({ name: "foto.jpg", type: "image/jpeg" }), "image");
  assert.equal(t({ name: "voz.m4a", type: "audio/mp4" }), "audio");
  assert.equal(t({ name: "voz.webm", type: "audio/webm;codecs=opus" }), "audio");
  assert.equal(t({ name: "clip.mov", type: "video/quicktime" }), "video");
  assert.equal(t({ name: "apuntes.docx", type: "" }), "document");
  assert.equal(t({ name: "notas.txt", type: "text/plain" }), "document");
  assert.equal(t({ name: "raro.bin", type: "application/octet-stream" }), "other");
  assert.equal(t({ name: "sin-extension", type: "" }), "other");
  assert.equal(t(null), "other");
});

test("clasificación por apartado desde la colección dueña", () => {
  assert.equal(byId["att-viaje-pdf"].section, "viajes");
  assert.equal(byId["att-etapa-foto"].section, "viajes", "la etapa del viaje también es Viajes");
  assert.equal(byId["att-curso"].section, "formacion");
  assert.equal(byId["att-libro"].section, "audiolibro");
  assert.equal(byId["att-clase"].section, "clases");
  assert.equal(byId["att-doc"].section, "documentos");
  assert.equal(byId["att-voz"].section, "diario");
  assert.equal(byId["att-galeria"].section, "galeria");
  assert.equal(byId["att-recibo"].section, "gastos");
  assert.equal(byId["att-huerfano"].section, "sin-apartado");
  assert.equal(byId["att-huerfano"].sectionLabel, "Sin apartado claro");
  // Audiolibro/nota de voz también por attachmentId, dueño conocido
  // sin apartado propio -> Otros, y papelera conserva su apartado.
  assert.equal(api.attachmentLibraryAutoSection({ id: "att-libro", documentId: "otro" }, DATA), "audiolibro");
  assert.equal(api.attachmentLibraryAutoSection({ id: "x", documentId: "meta-1" }, DATA), "otros");
  assert.equal(api.attachmentLibraryAutoSection({ id: "x", documentId: "clase-papelera" }, DATA), "clases");
  assert.equal(api.attachmentLibraryAutoSection({ id: "x", documentId: "gasto-1" }, DATA), "gastos");
});

test("los contadores por grupo cuadran con el total, por apartado y por tipo", () => {
  for (const mode of ["section", "type"]) {
    const groups = api.attachmentLibraryGroups(classified, mode);
    assert.equal(groups.reduce((sum, g) => sum + g.count, 0), META.length, mode);
    assert.ok(groups.every((g) => g.count === g.items.length && g.count > 0), "sin grupos vacíos");
  }
  const bySection = Object.fromEntries(api.attachmentLibraryGroups(classified, "section").map((g) => [g.key, g.count]));
  assert.equal(bySection.viajes, 2);
  assert.equal(bySection["sin-apartado"], 1);
  const byType = Object.fromEntries(api.attachmentLibraryGroups(classified, "type").map((g) => [g.key, g.count]));
  assert.equal(byType.pdf, 5);
  assert.equal(byType.image, 2);
  assert.equal(byType.audio, 1);
  assert.equal(byType.document, 1);
  assert.equal(byType.other, 1);
});

test("filtro por tipo y por apartado combinables, con búsqueda", () => {
  const f = api.attachmentLibraryFilter;
  assert.equal(f(classified, { type: "pdf", section: "all" }).length, 5);
  assert.equal(f(classified, { type: "all", section: "viajes" }).length, 2);
  assert.deepEqual(
    f(classified, { type: "pdf", section: "viajes" }).map((e) => e.meta.id),
    ["att-viaje-pdf"]
  );
  assert.equal(f(classified, { type: "image", section: "audiolibro" }).length, 0);
  const searched = f(classified, {
    type: "all", section: "all", query: "recibo",
    searchTextOf: (e) => e.meta.name.toLowerCase(),
  });
  assert.deepEqual(searched.map((e) => e.meta.id), ["att-recibo"]);
});

test("sin apartado claro: asignable, corregible y reversible sin tocar el adjunto", () => {
  const orphan = META.find((m) => m.id === "att-huerfano");
  const assigned = api.attachmentLibraryAssignSection(undefined, orphan.id, "viajes");
  const entry = api.attachmentLibraryClassify(orphan, DATA, assigned);
  assert.equal(entry.section, "viajes");
  assert.equal(entry.manual, true);
  assert.equal(entry.autoSection, "sin-apartado");
  // Corregir a otro apartado y volver al automático.
  const corrected = api.attachmentLibraryAssignSection(assigned, orphan.id, "clases");
  assert.equal(api.attachmentLibraryClassify(orphan, DATA, corrected).section, "clases");
  const cleared = api.attachmentLibraryAssignSection(corrected, orphan.id, "");
  assert.equal(api.attachmentLibraryClassify(orphan, DATA, cleared).section, "sin-apartado");
  // Apartado inventado no se guarda; el objeto original no se muta.
  assert.deepEqual(api.attachmentLibraryAssignSection(assigned, orphan.id, "inventado"), {});
  assert.deepEqual(assigned, { "att-huerfano": "viajes" });
  // La asignación vive en los datos cifrados de la app, no en los
  // metadatos del adjunto (db.js solo admite favorite/tags/caption/OCR).
  assert.match(app, /data\.settings\.attachmentSections=attachmentLibraryAssignSection/);
  assert.match(app, /if\(!await save\(\)\)\{data\.settings\.attachmentSections=previous/);
  assert.doesNotMatch(db, /"favorite", "tags", "caption", "section"/);
});

test("vista agrupada por apartado con contadores, plegable y objetivos ≥44px", () => {
  const { api: api2, library } = loadLibrary({
    data: DATA, cache: META,
    controls: { attachmentLibraryGroup: "section", attachmentLibrarySection: "all", attachmentLibraryType: "all", attachmentLibrarySort: "newest", attachmentLibrarySearch: "" },
  });
  api2.renderAttachmentLibrary();
  assert.match(library.innerHTML, /10 archivos agrupados por apartado/);
  assert.match(library.innerHTML, /Viajes · 2 archivos/);
  assert.match(library.innerHTML, /Sin apartado claro · 1 archivo/);
  assert.match(library.innerHTML, /<details open/);
  assert.match(library.innerHTML, /<summary style="min-height:44px/);
  // Selector de apartado solo donde hace falta (sin apartado claro).
  assert.equal((library.innerHTML.match(/data-attachment-section=/g) || []).length, 1);
  assert.match(library.innerHTML, /data-attachment-section="att-huerfano"/);
  assert.match(library.innerHTML, /Automático: Sin apartado claro/);
  assert.match(library.innerHTML, /min-height:44px;font-size:16px/);
  // Abrir/descargar/favorito/etiquetas/nota como hasta ahora.
  for (const attr of ["data-preview-attachment", "data-download-attachment", "data-toggle-attachment-favorite", "data-edit-attachment-tags", "data-edit-attachment-caption"]) {
    assert.ok(library.innerHTML.includes(attr), attr);
  }
});

test("vista por tipo, búsqueda respetada y vacío declarado por filtro", () => {
  const byType = loadLibrary({
    data: DATA, cache: META,
    controls: { attachmentLibraryGroup: "type", attachmentLibrarySection: "all", attachmentLibraryType: "all", attachmentLibrarySort: "name", attachmentLibrarySearch: "" },
  });
  byType.api.renderAttachmentLibrary();
  assert.match(byType.library.innerHTML, /agrupados por tipo/);
  assert.match(byType.library.innerHTML, /PDF · 5 archivos/);
  assert.match(byType.library.innerHTML, /Audio y notas de voz · 1 archivo/);

  const searched = loadLibrary({
    data: DATA, cache: META,
    controls: { attachmentLibraryGroup: "section", attachmentLibrarySection: "all", attachmentLibraryType: "all", attachmentLibrarySort: "newest", attachmentLibrarySearch: "recibo" },
  });
  searched.api.renderAttachmentLibrary();
  assert.match(searched.library.innerHTML, /1 archivo agrupados por apartado|1 archivo/);
  assert.ok(searched.library.innerHTML.includes("recibo-ficticio.pdf"));
  assert.ok(!searched.library.innerHTML.includes("reserva-ficticia.pdf"));

  const empty = loadLibrary({
    data: DATA, cache: META,
    controls: { attachmentLibraryGroup: "section", attachmentLibrarySection: "audiolibro", attachmentLibraryType: "image", attachmentLibrarySort: "newest", attachmentLibrarySearch: "" },
  });
  empty.api.renderAttachmentLibrary();
  assert.match(empty.library.innerHTML, /No hay archivos en «Audiolibro» de tipo «Fotos e imágenes»/);

  const none = loadLibrary({
    data: DATA, cache: [],
    controls: { attachmentLibraryGroup: "section", attachmentLibrarySection: "all", attachmentLibraryType: "all", attachmentLibrarySort: "newest", attachmentLibrarySearch: "" },
  });
  none.api.renderAttachmentLibrary();
  assert.match(none.library.innerHTML, /Aún no has guardado archivos adjuntos/);
});

test("listar/clasificar no lee adjuntos enteros: solo índice ligero", () => {
  assert.doesNotMatch(block, /getEncryptedAttachment|getAllEncryptedAttachments|\.blob|arrayBuffer/);
  assert.match(app, /listAllEncryptedAttachments\(dataKey\)/);
  assert.match(block, /attachmentLibraryCache\.map\(a=>attachmentLibraryClassify/);
});

test("toolbar con agrupar/filtrar por apartado y tipo, y listeners conectados", () => {
  for (const id of ["attachmentLibrarySearch", "attachmentLibraryGroup", "attachmentLibrarySection", "attachmentLibraryType", "attachmentLibrarySort"]) {
    assert.ok(app.includes('id="' + id + '"'), id);
  }
  assert.match(app, /Agrupar por apartado/);
  assert.match(app, /Agrupar por tipo/);
  for (const [key] of api.ATTACHMENT_LIBRARY_SECTIONS) {
    assert.ok(app.includes('<option value="' + key + '">'), "opción de apartado " + key);
  }
  for (const [key] of api.ATTACHMENT_LIBRARY_TYPES) {
    assert.ok(app.includes('<option value="' + key + '">'), "opción de tipo " + key);
  }
  assert.match(app, /\["attachmentLibraryType","attachmentLibrarySort","attachmentLibraryGroup","attachmentLibrarySection"\]/);
  assert.match(app, /closest\?\.\("\[data-attachment-section\]"\)/);
  assert.doesNotMatch(block, /\bconfirm\(|\bprompt\(/);
});
