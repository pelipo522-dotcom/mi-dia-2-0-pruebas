/* Visor de PDF dentro de la app (test.131), pedido por Josemi el
   2026-12-23: «Ver PDF» en Audiolibro (Mi biblioteca) y en
   Documentos y archivos, con el mismo visor (páginas, ir a página,
   zoom, volver sin perder la posición de escucha). Solo datos
   ficticios; ningún PDF real. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = globalThis.window || {};
await import("../audiolibro.js");
const A = globalThis.window.MiDiaAudiolibro;
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const audio = readFileSync(new URL("../audiolibro.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const db = readFileSync(new URL("../db.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");

/* Bloque real del visor en app.js, para probar sus funciones puras. */
const viewerStart = app.indexOf("/* --- Visor de PDF dentro de la app (test.131) ---");
const viewerEnd = app.indexOf("async function previewAttachment(id){", viewerStart);
assert.ok(viewerStart >= 0 && viewerEnd > viewerStart, "falta el bloque del visor de PDF");
const viewerBlock = app.slice(viewerStart, viewerEnd);
const pure = new Function(
  viewerBlock.slice(0, viewerBlock.indexOf("let activePdfViewer")) +
  "\nreturn {PDF_VIEWER_ZOOMS,pdfViewerClampPage,pdfViewerZoomStep,isPdfAttachment};"
)();

test("página inicial del visor: posición de escucha guardada o página actual si está abierto", () => {
  const book = { id: "libro-ficticio", title: "Tema ficticio", position: { page: 4, chunk: 2 } };
  assert.equal(A.viewPdfInitialPage(book, null, 0), 5);
  assert.equal(A.viewPdfInitialPage(book, "otro-libro", 9), 5);
  assert.equal(A.viewPdfInitialPage(book, "libro-ficticio", 7), 8);
  assert.equal(A.viewPdfInitialPage({ id: "x" }, null, 0), 1);
  assert.equal(A.viewPdfInitialPage(null, null, 0), 1);
});

test("clamp de página e ir a página: nunca fuera de 1..total", () => {
  assert.equal(pure.pdfViewerClampPage(1, 20), 1);
  assert.equal(pure.pdfViewerClampPage(20, 20), 20);
  assert.equal(pure.pdfViewerClampPage(99, 20), 20);
  assert.equal(pure.pdfViewerClampPage(0, 20), 1);
  assert.equal(pure.pdfViewerClampPage(-3, 20), 1);
  assert.equal(pure.pdfViewerClampPage("no-numero", 20), 1);
  assert.equal(pure.pdfViewerClampPage(3, 0), 1);
});

test("zoom por pasos con topes y vuelta a Ajustar (100 %)", () => {
  assert.deepEqual(pure.PDF_VIEWER_ZOOMS, [0.75, 1, 1.25, 1.5, 2, 2.5, 3]);
  assert.equal(pure.pdfViewerZoomStep(1, 1), 1.25);
  assert.equal(pure.pdfViewerZoomStep(1, -1), 0.75);
  assert.equal(pure.pdfViewerZoomStep(3, 1), 3);
  assert.equal(pure.pdfViewerZoomStep(0.75, -1), 0.75);
  assert.equal(pure.pdfViewerZoomStep(999, 1), 1.25);
});

test("solo los PDF van al visor; otros formatos mantienen su comportamiento", () => {
  assert.equal(pure.isPdfAttachment({ type: "application/pdf", name: "tema.pdf" }), true);
  assert.equal(pure.isPdfAttachment({ type: "", name: "Tema Ficticio.PDF" }), true);
  assert.equal(pure.isPdfAttachment({ type: "image/jpeg", name: "foto.jpg" }), false);
  assert.equal(pure.isPdfAttachment({ type: "text/plain", name: "nota.txt" }), false);
  assert.equal(pure.isPdfAttachment(null), false);
  // La vista previa existente deriva el PDF al visor y conserva
  // imagen/vídeo/audio/texto y la nota de formato no admitido.
  assert.match(app, /if\(isPdfAttachment\(item\)\)\{await openPdfViewer\(\{blob:item\.blob,title:item\.name,attachmentId:item\.id\}\);return\}/);
  assert.doesNotMatch(app, /createElement\("iframe"\)/);
  assert.match(app, /Este formato no admite vista previa integrada/);
});

test("Audiolibro: «Ver PDF» por documento en Mi biblioteca, sin pausar ni tocar la posición", () => {
  assert.match(audio, /data-audiobook-view-pdf="' \+ esc\(book\.id\)/);
  assert.match(audio, /👁 Ver PDF/);
  assert.match(audio, /data-audiobook-open\],\[data-audiobook-view-pdf\]/);
  assert.match(audio, /hasAttribute\("data-audiobook-view-pdf"\)\) \{ await viewBookPdf/);
  const fn = audio.slice(audio.indexOf("async function viewBookPdf(id)"), audio.indexOf("async function deleteBook(id)"));
  assert.match(fn, /api\.viewPdf\(\{\s*attachmentId: book\.attachmentId/);
  assert.match(fn, /initialPage: viewPdfInitialPage\(book, state\.selectedId, state\.page\)/);
  // Ni pausa la voz ni guarda/mueve la posición al abrir el visor.
  assert.doesNotMatch(fn, /stopSpeech|pauseReading|savePosition|state\.page =|state\.chunk =/);
  // Error visible si el visor no está disponible o falla.
  assert.match(fn, /El visor de PDF no está disponible/);
  assert.match(fn, /Tu posición de escucha no se ha tocado/);
  // app.js le pasa el visor compartido al montar Audiolibro.
  assert.match(app, /viewPdf:opts=>openPdfAttachmentViewer\(opts\?\.attachmentId,opts\)/);
});

test("Documentos y archivos: «Ver PDF» en Mis documentos y en la Biblioteca de archivos", () => {
  // Biblioteca de archivos clasificada: PDF -> Ver PDF, resto -> Vista previa.
  assert.match(app, /const viewButton=entry\.type==="pdf"\?'<button class="item-action" data-view-pdf-attachment="/);
  assert.match(app, />Ver PDF<\/button> ':'<button class="item-action" data-preview-attachment="/);
  // Adjuntos de cada registro (Mis documentos): igual por tipo.
  assert.match(app, /attachmentLibraryType\(a\)==="pdf"\?'<button type="button" class="item-action" data-view-pdf-attachment="/);
  // Manejador global que abre el mismo visor.
  assert.ok(app.includes('closest("[data-view-pdf-attachment]");if(viewPdfFile){await openPdfAttachmentViewer(viewPdfFile.dataset.viewPdfAttachment);return}'));
  // Declarado en la interfaz qué se puede ver y qué no cambia.
  assert.match(app, /Los PDF guardados se abren con «Ver PDF» en el visor de la app/);
  assert.match(app, /el resto de formatos mantiene su vista previa o descarga de siempre/);
});

test("visor: páginas, indicador, ir a página, zoom, volver y errores visibles", () => {
  for (const hook of ["data-pdf-prev", "data-pdf-next", "data-pdf-indicator", "data-pdf-gopage-input",
    "data-pdf-gopage", "data-pdf-zoom-in", "data-pdf-zoom-out", "data-pdf-zoom-fit", "data-pdf-close",
    "data-pdf-canvas", "data-pdf-error"]) {
    assert.ok(viewerBlock.includes(hook), hook);
  }
  assert.match(viewerBlock, /"Página "\+viewer\.page\+" de "\+viewer\.total/);
  assert.match(viewerBlock, /← Volver/);
  assert.match(viewerBlock, /role="dialog" aria-modal="true" aria-label="Visor de PDF: /);
  // PDF.js empaquetado y binario ya guardado: nada se sube.
  assert.match(viewerBlock, /window\.pdfjsLib\.getDocument\(\{data:bytes,isEvalSupported:false,useSystemFonts:true\}\)/);
  assert.match(viewerBlock, /vendor\/pdfjs\/pdf\.worker\.min\.js/);
  assert.match(viewerBlock, /getEncryptedAttachment\(dataKey,id\)/);
  assert.doesNotMatch(viewerBlock, /fetch\(|XMLHttpRequest|sendBeacon/);
  // Sin confirm/prompt nativos y con error visible dentro del visor.
  assert.doesNotMatch(viewerBlock, /\bconfirm\(|\bprompt\(|\balert\(/);
  assert.match(viewerBlock, /role="alert"/);
  assert.match(viewerBlock, /No se encuentra el PDF guardado/);
  assert.match(viewerBlock, /protegido con contraseña|pdfViewerErrorMessage/);
  // Al bloquear la app, el visor se cierra con las vistas privadas.
  assert.match(app, /function closeAttachmentViewer\(\)\{closePdfViewer\(\);/);
  // Confirmación por encima de los visores (Descargar desde el visor).
  assert.match(css, /\.confirm-dialog\{position:fixed;inset:0;z-index:1100;/);
});

test("controles táctiles >=44px e input de página >=16px", () => {
  assert.match(css, /\.pdf-viewer-toolbar \.btn\{min-height:44px;min-width:44px\}/);
  assert.match(css, /\.pdf-viewer-gopage input\{[^}]*min-height:44px;font-size:16px/);
  assert.match(css, /\.pdf-viewer-back\{min-height:44px/);
  assert.match(css, /\.pdf-viewer-panel footer \.btn\{min-height:44px\}/);
  assert.match(css, /\.pdf-viewer-canvas\[hidden\][^}]*\{display:none\}/);
});

test("actualización desde test.130 con datos ficticios: datos e identificadores intactos", () => {
  const defaultsStart = app.indexOf("const defaults=");
  const defaultsEnd = app.indexOf("let lastSaveFailedAt", defaultsStart);
  const mergeLine = app.split("\n").find((l) => l.startsWith("function mergeLoadedData(loaded)"));
  assert.ok(defaultsStart >= 0 && defaultsEnd > defaultsStart && mergeLine);
  const { mergeLoadedData } = new Function(
    app.slice(defaultsStart, defaultsEnd) + "\n" + mergeLine + "\nreturn {mergeLoadedData};"
  )();
  const datos130 = {
    audiobooks: [{ id: "libro-ficticio-1", title: "Tema ficticio", fileName: "tema-ficticio.pdf",
      attachmentId: "adj-ficticio-1", size: 123456, pages: 20, position: { page: 4, chunk: 2 },
      rate: 1.25, voiceURI: "voz-ficticia", addedAt: "2026-12-20T10:00:00.000Z" }],
    documents: [{ id: "doc-ficticio-1", title: "Documento ficticio", category: "Estudios" }],
    tasks: [{ id: "tarea-ficticia-1", title: "Tarea ficticia", done: false }],
    settings: { seenBuild: "2.0.0-test.130", attachmentSections: { "adj-ficticio-1": "audiolibro" } },
    trash: [], favoriteQuotes: [],
  };
  const merged = mergeLoadedData(JSON.parse(JSON.stringify(datos130)));
  assert.deepEqual(merged.audiobooks, datos130.audiobooks);
  assert.deepEqual(merged.documents, datos130.documents);
  assert.deepEqual(merged.tasks, datos130.tasks);
  assert.deepEqual(merged.settings.attachmentSections, { "adj-ficticio-1": "audiolibro" });
  // Identificadores internos sin tocar.
  assert.match(db, /mi-dia-2-0-local/);
  assert.match(sw, /mi-dia-2-0-v222/);
});

test("versión test.152 y pins coherentes (app, estilos, audiolibro, SW)", () => {
  assert.match(app, /APP_BUILD="2\.0\.0-test\.152"/);
  assert.ok(index.includes("app.js?v=178"));
  assert.ok(index.includes("styles.css?v=69"));
  assert.ok(index.includes("audiolibro.js?v=7"));
  assert.ok(sw.includes('"./app.js?v=178"'));
  assert.ok(sw.includes('"./styles.css?v=69"'));
  assert.ok(sw.includes('"./audiolibro.js?v=7"'));
  assert.ok(sw.includes('"./quiz.js?v=43"')); // quiz.js sube a v32 en test.137 (esquema, comentario, ortografía y glosario)
});
