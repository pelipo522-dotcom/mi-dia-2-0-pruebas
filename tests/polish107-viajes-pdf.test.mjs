import test from "node:test";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// trips96.js es un script clásico (IIFE) que expone window.MiDiaTrips96.
globalThis.window = globalThis.window || {};
await import("../trips96.js");
const { MiDiaTrips96 } = globalThis.window;
MiDiaTrips96.configure({
  esc: (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
  money: (n) => Number(n || 0).toFixed(2) + " €",
  dateText: (iso) => String(iso || "").slice(0, 10),
});

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const tripsSrc = readFileSync(new URL("../trips96.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

// Datos totalmente ficticios: solo metadatos de adjuntos, como los que
// devuelve el índice ligero de db.js (nunca el contenido del archivo).
const TRIP = {
  id: "viaje-ficticio-1",
  title: "Viaje ficticio",
  kind: "Viaje",
  planItems: [
    { id: "etapa-1", type: "stop", title: "Salida ficticia" },
    { id: "gasto-1", type: "expense", title: "Hotel ficticio", amount: 100 },
  ],
};
const META = [
  { id: "pdf-ruta", documentId: "viaje-ficticio-1", name: "ruta-ficticia.pdf", type: "application/pdf", size: 300000, createdAt: "2026-12-19T10:00:00Z" },
  { id: "pdf-hotel", documentId: "gasto-1", name: "reserva-ficticia.pdf", type: "application/pdf", size: 120000, createdAt: "2026-12-18T10:00:00Z" },
  { id: "foto-1", documentId: "viaje-ficticio-1", name: "foto.jpg", type: "image/jpeg", size: 50000, createdAt: "2026-12-19T11:00:00Z" },
  { id: "pdf-otro", documentId: "viaje-ajeno", name: "ajeno.pdf", type: "application/pdf", size: 1000, createdAt: "2026-12-19T09:00:00Z" },
  { id: "pdf-etapa", documentId: "etapa-1", name: "etapa.pdf", type: "", size: 80000, createdAt: "2026-12-17T10:00:00Z" },
];

test("isPdfAttachment: manda el tipo MIME y la extensión solo suple su ausencia", () => {
  assert.equal(MiDiaTrips96.isPdfAttachment({ name: "a.pdf", type: "application/pdf" }), true);
  assert.equal(MiDiaTrips96.isPdfAttachment({ name: "a.PDF", type: "" }), true);
  assert.equal(MiDiaTrips96.isPdfAttachment({ name: "a.pdf", type: "application/octet-stream" }), true);
  assert.equal(MiDiaTrips96.isPdfAttachment({ name: "a.pdf", type: "image/png" }), false);
  assert.equal(MiDiaTrips96.isPdfAttachment({ name: "a.jpg", type: "image/jpeg" }), false);
  assert.equal(MiDiaTrips96.isPdfAttachment(null), false);
});

test("selección: PDF del viaje y de sus etapas/gastos, directos primero, sin tocar los datos", () => {
  const before = JSON.stringify(META);
  const sel = MiDiaTrips96.selectTripPdfPreviews(TRIP, META);
  assert.deepEqual(sel.shown.map((m) => m.id), ["pdf-ruta", "pdf-etapa", "pdf-hotel"]);
  assert.equal(sel.total, 3);
  assert.equal(sel.hiddenCount, 0);
  assert.equal(JSON.stringify(META), before);
  assert.deepEqual(MiDiaTrips96.tripAttachmentOwnerIds(TRIP), ["viaje-ficticio-1", "etapa-1", "gasto-1"]);
  assert.deepEqual(MiDiaTrips96.selectTripPdfPreviews(null, META), { shown: [], total: 0, hiddenCount: 0 });
  assert.deepEqual(MiDiaTrips96.selectTripPdfPreviews(TRIP, null), { shown: [], total: 0, hiddenCount: 0 });
});

test("selección: como máximo 3 miniaturas por tarjeta y el resto se declara", () => {
  const many = Array.from({ length: 5 }, (_, i) => ({
    id: "pdf-" + i, documentId: "viaje-ficticio-1", name: "doc-" + i + ".pdf",
    type: "application/pdf", size: 1000, createdAt: "2026-12-1" + i + "T10:00:00Z",
  }));
  const sel = MiDiaTrips96.selectTripPdfPreviews(TRIP, many);
  assert.equal(MiDiaTrips96.PDF_PREVIEW_LIMIT, 3);
  assert.equal(sel.shown.length, 3);
  assert.equal(sel.total, 5);
  assert.equal(sel.hiddenCount, 2);
  const html = MiDiaTrips96.tripPdfPreviewsHtml(sel, {});
  assert.match(html, /Y 2 PDF más dentro del viaje/);
  assert.match(html, /como máximo 3 vistas previas/);
});

test("estado inicial: cargando, y demasiado grande sin leer el adjunto", () => {
  assert.deepEqual(MiDiaTrips96.pdfPreviewInitialState(META[0]), { status: "loading", message: "Generando vista previa…" });
  const big = MiDiaTrips96.pdfPreviewInitialState({ ...META[0], size: MiDiaTrips96.PDF_PREVIEW_MAX_BYTES + 1 });
  assert.equal(big.status, "too-large");
  assert.match(big.message, /más de 20 MB/);
  assert.match(big.message, /abrir el adjunto entero/);
  assert.equal(MiDiaTrips96.PDF_PREVIEW_MAX_BYTES, 20 * 1024 * 1024);
});

test("errores visibles en español: protegido, dañado, lector ausente y genérico", () => {
  const pw = new Error("No password given"); pw.name = "PasswordException";
  assert.match(MiDiaTrips96.pdfPreviewErrorMessage(pw), /protegido con contraseña/);
  const bad = new Error("Invalid PDF structure"); bad.name = "InvalidPDFException";
  assert.match(MiDiaTrips96.pdfPreviewErrorMessage(bad), /no parece un PDF válido o está dañado/);
  assert.match(MiDiaTrips96.pdfPreviewErrorMessage(new Error("El lector PDF local no está disponible")), /lector PDF local no está disponible/);
  for (const e of [pw, bad, new Error("boom"), null]) {
    assert.match(MiDiaTrips96.pdfPreviewErrorMessage(e), /Toca para abrir el adjunto igualmente/);
  }
});

test("caché en memoria: LRU con límite, poda de adjuntos borrados y vaciado", () => {
  const cache = MiDiaTrips96.createPdfPreviewCache(2);
  cache.set("a", { status: "ready", dataUrl: "data:image/jpeg;base64,AA" });
  cache.set("b", { status: "error", message: "x" });
  assert.equal(cache.get("a").status, "ready"); // a pasa a ser la más reciente
  cache.set("c", { status: "ready", dataUrl: "data:image/jpeg;base64,BB" });
  assert.equal(cache.size(), 2);
  assert.equal(cache.has("b"), false); // expulsada la menos reciente
  assert.equal(cache.has("a"), true);
  cache.prune(new Set(["c"]));
  assert.deepEqual([cache.has("a"), cache.has("c")], [false, true]);
  cache.clear();
  assert.equal(cache.size(), 0);
  // La clave cambia si el adjunto se sustituye: no se sirve la miniatura vieja.
  assert.notEqual(
    MiDiaTrips96.pdfPreviewCacheKey(META[0]),
    MiDiaTrips96.pdfPreviewCacheKey({ ...META[0], size: META[0].size + 1 }),
  );
});

test("escala de miniatura: ancho objetivo con tope de alto y entradas inválidas", () => {
  assert.deepEqual(MiDiaTrips96.pdfThumbnailScale(300, 400), { scale: 1.2, width: 360, height: 480 });
  const tall = MiDiaTrips96.pdfThumbnailScale(200, 2000);
  assert.equal(tall.height, MiDiaTrips96.PDF_PREVIEW_MAX_HEIGHT);
  assert.ok(tall.width <= MiDiaTrips96.PDF_PREVIEW_WIDTH);
  assert.equal(MiDiaTrips96.pdfThumbnailScale(0, 400), null);
  assert.equal(MiDiaTrips96.pdfThumbnailScale("x", 400), null);
});

test("HTML: cargando, lista con alt, error con acceso al adjunto y nombre escapado", () => {
  const sel = MiDiaTrips96.selectTripPdfPreviews(TRIP, [META[0]]);
  const loading = MiDiaTrips96.tripPdfPreviewsHtml(sel, {});
  assert.match(loading, /Generando vista previa…/);
  assert.match(loading, /data-preview-attachment="pdf-ruta"/);
  assert.match(loading, /ruta-ficticia\.pdf/);
  assert.match(loading, /aria-label="Abrir el PDF ruta-ficticia\.pdf entero"/);

  const ready = MiDiaTrips96.tripPdfPreviewsHtml(sel, {
    "pdf-ruta": { status: "ready", dataUrl: "data:image/jpeg;base64,AAAA" },
  });
  assert.match(ready, /<img src="data:image\/jpeg;base64,AAAA" alt="Primera página de ruta-ficticia\.pdf">/);
  assert.match(ready, /Toca para abrirlo entero/);

  const error = MiDiaTrips96.tripPdfPreviewsHtml(sel, {
    "pdf-ruta": { status: "error", message: "No se pudo generar la vista previa: este PDF está protegido con contraseña. Toca para abrir el adjunto igualmente." },
  });
  assert.match(error, /protegido con contraseña/);
  assert.match(error, /data-preview-attachment="pdf-ruta"/); // sigue pudiendo abrirse
  assert.match(error, /is-error/);
  assert.doesNotMatch(error, /<img/);

  // Una dataUrl que no sea imagen no se inyecta como src.
  const evil = MiDiaTrips96.tripPdfPreviewsHtml(sel, {
    "pdf-ruta": { status: "ready", dataUrl: "javascript:alert(1)" },
  });
  assert.doesNotMatch(evil, /javascript:/);

  const xss = MiDiaTrips96.tripPdfPreviewsHtml(
    MiDiaTrips96.selectTripPdfPreviews(TRIP, [{ ...META[0], name: "<script>alert(1)</script>.pdf" }]), {},
  );
  assert.doesNotMatch(xss, /<script>alert/);
  assert.match(xss, /&lt;script&gt;/);

  assert.equal(MiDiaTrips96.tripPdfPreviewsHtml({ shown: [], total: 0, hiddenCount: 0 }, {}), "");
});

// PDF ficticio mínimo de una página, construido en el propio test.
function fakePdfBytes() {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    "<< /Length 44 >>\nstream\nBT /F1 24 Tf 40 340 Td (Ruta ficticia) Tj ET\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}

test("PDF.js empaquetado lee el PDF ficticio y mide su primera página en Node", async (t) => {
  /* vendor/ no vive en el repo (lo descarga el workflow): en CI sin
     vendor se salta declarándolo, no falla. */
  if (!existsSync(new URL("../vendor/pdfjs/pdf.min.js", import.meta.url))) { t.skip("sin vendor/pdfjs en este entorno (CI)"); return; }
  // Límite declarado: en Node no hay canvas/DOMMatrix, así que aquí se
  // verifica el parseo real con el vendor/pdfjs de la app y el cálculo
  // de escala; el pintado en canvas se comprueba en el iPhone.
  await import("../vendor/pdfjs/pdf.min.js");
  const pdfjsLib = globalThis.pdfjsLib;
  assert.equal(typeof pdfjsLib?.getDocument, "function");
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    fileURLToPath(new URL("../vendor/pdfjs/pdf.worker.min.js", import.meta.url));
  const task = pdfjsLib.getDocument({ data: fakePdfBytes(), isEvalSupported: false, useSystemFonts: true });
  const doc = await task.promise;
  try {
    assert.equal(doc.numPages, 1);
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    assert.deepEqual([base.width, base.height], [300, 400]);
    assert.deepEqual(MiDiaTrips96.pdfThumbnailScale(base.width, base.height), { scale: 1.2, width: 360, height: 480 });
    page.cleanup?.();
  } finally {
    await doc.destroy().catch(() => {});
    await task.destroy().catch(() => {});
  }
  // Un archivo corrupto rechaza y el mensaje visible es el de PDF dañado.
  const badTask = pdfjsLib.getDocument({
    data: new Uint8Array(Buffer.from("%PDF-1.4 esto no es un pdf de verdad", "latin1")),
    isEvalSupported: false,
  });
  await assert.rejects(badTask.promise, (error) => {
    assert.match(MiDiaTrips96.pdfPreviewErrorMessage(error), /vista previa/);
    return true;
  });
  await badTask.destroy().catch(() => {});
});

test("app.js: la tarjeta muestra el hueco fuera de los desplegables del viaje", () => {
  const pageStart = app.indexOf("function projectsPage(){");
  const page = app.slice(pageStart, pageStart + 20000);
  const slot = page.indexOf('data-trip-pdf-previews="');
  const details = page.indexOf('<details class="project-details"><summary>Itinerario y etapas</summary>');
  assert.ok(slot > 0, "falta el hueco de vistas previas en la tarjeta");
  assert.ok(details > slot, "la vista previa debe ir antes/fuera de los desplegables");
});

test("app.js: listar usa metadatos ligeros; solo se lee el PDF cuya miniatura se pide", () => {
  const populate = app.slice(app.indexOf("async function populateDocumentAttachments(){"));
  const populateHead = populate.slice(0, populate.indexOf("renderMemoryGallery();"));
  assert.match(populateHead, /listAllEncryptedAttachments\(dataKey\)/);
  assert.match(populateHead, /renderTripPdfPreviews\(all\)/);
  assert.doesNotMatch(populateHead, /getAllEncryptedAttachments/);

  const render = app.slice(app.indexOf("function renderTripPdfPreviews(all){"), app.indexOf("function attachmentLabel(id){"));
  assert.doesNotMatch(render, /getEncryptedAttachment|getAllEncryptedAttachments/);
  assert.match(render, /IntersectionObserver/); // perezoso: solo al entrar en pantalla
  assert.match(render, /rootMargin:"240px"/);
  assert.match(render, /cache\.prune\(/); // adjuntos borrados salen de la caché

  const generate = app.slice(app.indexOf("async function generateTripPdfThumbnail(meta){"), app.indexOf("function requestTripPdfThumbnail(meta,button){"));
  assert.equal((generate.match(/getEncryptedAttachment\(/g) || []).length, 1);
  assert.match(generate, /getEncryptedAttachment\(dataKey,meta\.id\)/);
  assert.match(generate, /pdfPreviewInitialState\(meta\)/); // límite de tamaño antes de leer
  assert.match(generate, /\.\/vendor\/pdfjs\/pdf\.worker\.min\.js/); // PDF.js local empaquetado
  assert.match(generate, /getPage\(1\)/); // solo la primera página
  assert.match(generate, /page\?\.cleanup\?\.\(\)/);
  assert.match(generate, /doc\?\.destroy\?\.\(\)/);
  assert.match(generate, /canvas\.width=0;canvas\.height=0/); // libera el canvas
  assert.doesNotMatch(generate, /fetch\(|XMLHttpRequest/); // nada sale a servidores
});

test("app.js: error visible con acceso al adjunto, caché y vaciado al bloquear", () => {
  const block = app.slice(app.indexOf("/* Vista previa de PDF en la tarjeta del viaje"), app.indexOf("function attachmentLabel(id){"));
  assert.match(block, /tripPdfPreviewsUnavailable\(/);
  assert.match(block, /pdfPreviewErrorMessage\(error\)/);
  assert.match(block, /tripPdfPreviewQueue=tripPdfPreviewQueue|tripPdfPreviewQueue=task\.then/); // de una en una
  assert.match(block, /tripPdfPreviewInFlight/); // sin duplicar generación en curso
  assert.doesNotMatch(block, /\bconfirm\(|\bprompt\(/);
  assert.doesNotMatch(tripsSrc.slice(tripsSrc.indexOf("Vista previa de PDF en la tarjeta")), /\bconfirm\(|\bprompt\(/);

  const populate = app.slice(app.indexOf("async function populateDocumentAttachments(){"));
  assert.match(populate.slice(0, 900), /tripPdfPreviewsUnavailable\("No se pudieron consultar los PDF/);

  const clear = app.slice(app.indexOf("function clearPrivateViews(){"), app.indexOf("function clearPrivateViews(){") + 700);
  assert.match(clear, /clearTripPdfPreviews\(\)/); // la caché no sobrevive al bloqueo

  // Abrir entero reutiliza el mecanismo de adjuntos existente.
  assert.match(app, /data-preview-attachment/);
  assert.match(tripsSrc, /data-preview-attachment=/);
});

test("styles.css: objetivo táctil ≥44px y miniatura contenida sin recortar la página", () => {
  const block = css.slice(css.indexOf("/* Vista previa de PDF en la tarjeta del viaje"));
  assert.match(block, /\.trip-pdf-preview\{[^}]*min-height:44px/);
  assert.match(block, /\.trip-pdf-thumb img\{[^}]*object-fit:contain/);
  assert.match(block, /\.trip-pdf-status-error\{/);
});
