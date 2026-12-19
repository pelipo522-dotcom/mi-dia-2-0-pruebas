import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// courses.js, trips96.js y backup97.js son scripts clásicos (IIFE) que
// exponen window.MiDiaCourses / MiDiaTrips96 / MiDiaBackup97.
globalThis.window = globalThis.window || {};
await import("../trips96.js");
await import("../backup97.js");
await import("../courses.js");
const { MiDiaCourses, MiDiaBackup97 } = globalThis.window;

const coursesSrc = readFileSync(new URL("../courses.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

// Datos totalmente ficticios: cursos sin campo de adjuntos (como los
// antiguos) y solo METADATOS de adjuntos, como los que devuelve el
// índice ligero de db.js (nunca el contenido del archivo).
const CURSO = {
  id: "crs-ficticio-1", title: "Curso ficticio de inglés B2", provider: "Academia Ejemplo",
  startDate: "2026-11-03", endDate: "2027-02-27", examDate: "2027-02-20",
  certificate: true, status: "",
};
const CURSO_ANTIGUO = {
  id: "crs-ficticio-antiguo", title: "Curso ficticio antiguo", provider: "",
  startDate: "", endDate: "", examDate: "", certificate: false, status: "",
};
const META = [
  { id: "att-pdf", documentId: "crs-ficticio-1", name: "certificado-ficticio.pdf", type: "application/pdf", size: 300000, createdAt: "2026-12-19T10:00:00Z" },
  { id: "att-foto", documentId: "crs-ficticio-1", name: "matricula-ficticia.jpg", type: "image/jpeg", size: 50000, createdAt: "2026-12-19T11:00:00Z" },
  { id: "att-otro-curso", documentId: "crs-ajeno", name: "ajeno.pdf", type: "application/pdf", size: 1000, createdAt: "2026-12-19T09:00:00Z" },
  { id: "att-viaje", documentId: "viaje-ficticio", name: "ruta.pdf", type: "application/pdf", size: 2000, createdAt: "2026-12-19T08:00:00Z" },
];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
async function flush(times = 6) { for (let i = 0; i < times; i++) await tick(); }

// Raíz DOM mínima: guarda el HTML, captura los listeners delegados y
// fabrica las miniaturas/tarjetas que el módulo busca tras pintar.
function fakeRoot() {
  const root = {
    _html: "",
    handlers: {},
    isConnected: true,
    classList: { add() {} },
    lastCards: [],
    addEventListener(type, fn) { root.handlers[type] = fn; },
    querySelectorAll(selector) {
      if (selector === "[data-course-preview]") {
        return [...root._html.matchAll(/data-course-preview="([^"]+)" data-preview-kind="([^"]+)"/g)]
          .map((m) => ({ dataset: { coursePreview: m[1], previewKind: m[2] } }));
      }
      if (selector === "[data-course-attachment]") {
        root.lastCards = [...root._html.matchAll(/data-course-attachment="([^"]+)"/g)].map((m) => {
          const thumb = { innerHTML: "" };
          const meta = { textContent: "" };
          return {
            dataset: { courseAttachment: m[1] },
            classList: { toggle() {} },
            querySelector(sel) { return sel === ".trip-pdf-thumb" ? thumb : meta; },
            thumb, meta,
          };
        });
        return root.lastCards;
      }
      return [];
    },
  };
  Object.defineProperty(root, "innerHTML", {
    get() { return root._html; },
    set(v) { root._html = String(v); },
  });
  return root;
}

// Dependencias como las que pasa app.js, con contadores para probar
// que listar no lee ningún adjunto entero.
function fakeDeps(overrides = {}) {
  const calls = {
    list: 0, save: [], get: [], delete: [], deleteCourse: [], index: [],
    open: [], download: [], thumbnail: [], plainExport: [], confirm: [], toast: [], onItems: [],
  };
  const deps = {
    items: [CURSO],
    onItems: async (list) => { calls.onItems.push(list); },
    listAttachments: async () => { calls.list++; return META.map((m) => ({ ...m })); },
    saveAttachment: async (file, courseId) => {
      calls.save.push([file.name, courseId]);
      return { id: "att-nuevo-" + calls.save.length, documentId: courseId, name: file.name, type: file.type, size: file.size, createdAt: "2026-12-19T12:00:00Z" };
    },
    getAttachment: async (id) => {
      calls.get.push(id);
      const meta = META.find((m) => m.id === id) || { name: "archivo", type: "image/jpeg" };
      return { id, name: meta.name, type: meta.type, size: meta.size, blob: new Blob(["ficticio"], { type: meta.type }) };
    },
    deleteAttachment: async (id) => { calls.delete.push(id); },
    deleteCourseAttachments: async (courseId) => { calls.deleteCourse.push(courseId); return 2; },
    indexAttachment: async (id) => { calls.index.push(id); return true; },
    openAttachment: async (id) => { calls.open.push(id); },
    downloadAttachment: async (id) => { calls.download.push(id); },
    pdfThumbnail: async (meta) => {
      calls.thumbnail.push(meta.id);
      return { status: "ready", dataUrl: "data:image/jpeg;base64,AAAA" };
    },
    confirmPlainExport: async (what) => { calls.plainExport.push(what); return true; },
    confirm: async (message, title) => { calls.confirm.push([message, title]); return true; },
    toast: (msg) => { calls.toast.push(msg); },
    esc: (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    dateText: (iso) => String(iso || "").slice(0, 10),
    ...overrides,
  };
  return { deps, calls };
}

function clickEvent(attrs) {
  const button = {
    hasAttribute: (name) => name in attrs,
    getAttribute: (name) => attrs[name] ?? null,
  };
  return { target: { closest: () => button } };
}

test("attachmentKind: manda el MIME y la extensión solo suple su ausencia", () => {
  assert.equal(MiDiaCourses.attachmentKind({ name: "a.pdf", type: "application/pdf" }), "pdf");
  assert.equal(MiDiaCourses.attachmentKind({ name: "a.PDF", type: "" }), "pdf");
  assert.equal(MiDiaCourses.attachmentKind({ name: "foto.HEIC", type: "" }), "image");
  assert.equal(MiDiaCourses.attachmentKind({ name: "a.pdf", type: "image/png" }), "image");
  assert.equal(MiDiaCourses.attachmentKind({ name: "a.mp4", type: "video/mp4" }), null);
  assert.equal(MiDiaCourses.attachmentKind({ name: "a.txt", type: "" }), null);
  assert.equal(MiDiaCourses.attachmentKind(null), null);
});

test("validateCourseAttachment: límites declarados y errores visibles en español", () => {
  assert.equal(MiDiaCourses.MAX_ATTACHMENT_BYTES, 40 * 1024 * 1024);
  assert.equal(MiDiaCourses.validateCourseAttachment({ name: "certificado.pdf", type: "application/pdf", size: 1000 }), "");
  assert.equal(MiDiaCourses.validateCourseAttachment({ name: "foto.jpg", type: "image/jpeg", size: 1000 }), "");
  assert.match(MiDiaCourses.validateCourseAttachment({ name: "video.mp4", type: "video/mp4", size: 1000 }), /no es un PDF ni una foto/);
  assert.match(MiDiaCourses.validateCourseAttachment({ name: "vacio.pdf", type: "application/pdf", size: 0 }), /está vacío/);
  assert.match(
    MiDiaCourses.validateCourseAttachment({ name: "grande.pdf", type: "application/pdf", size: MiDiaCourses.MAX_ATTACHMENT_BYTES + 1 }),
    /más de 40 MB, el límite por archivo adjunto/);
  assert.equal(MiDiaCourses.isPdfHeader(new Uint8Array(Buffer.from("%PDF-1.4", "latin1"))), true);
  assert.equal(MiDiaCourses.isPdfHeader(new Uint8Array(Buffer.from("no es pdf", "latin1"))), false);
  assert.equal(MiDiaCourses.formatAttachmentSize(300000), "293 KB");
  assert.equal(MiDiaCourses.formatAttachmentSize(2 * 1024 * 1024), "2,0 MB");
});

test("courseAttachments: asociación por documentId, orden y curso antiguo sin adjuntos", () => {
  const before = JSON.stringify(META);
  assert.deepEqual(MiDiaCourses.courseAttachments(CURSO.id, META).map((m) => m.id), ["att-pdf", "att-foto"]);
  assert.deepEqual(MiDiaCourses.courseAttachments(CURSO_ANTIGUO.id, META), []);
  assert.deepEqual(MiDiaCourses.courseAttachments(CURSO.id, null), []);
  assert.equal(JSON.stringify(META), before); // no toca los metadatos
});

test("listar usa solo metadatos: nombre/tamaño visibles sin leer adjuntos enteros", async () => {
  MiDiaCourses.clearAttachmentPreviews();
  const root = fakeRoot();
  const { deps, calls } = fakeDeps();
  MiDiaCourses.mount(root, deps);
  await flush();
  assert.equal(calls.list, 1);
  // La foto sí se descifra para su miniatura al entrar en pantalla;
  // el PDF usa el generador de Viajes. Listar, en sí, no lee nada:
  // el único getAttachment es el de la vista previa de la foto.
  assert.deepEqual(calls.get, ["att-foto"]);
  assert.deepEqual(calls.thumbnail, ["att-pdf"]);
  assert.match(root.innerHTML, /Archivos del curso \(2\)/);
  assert.match(root.innerHTML, /certificado-ficticio\.pdf/);
  assert.match(root.innerHTML, /PDF · 293 KB/);
  assert.match(root.innerHTML, /matricula-ficticia\.jpg/);
  assert.match(root.innerHTML, /Foto · 49 KB/);
  assert.doesNotMatch(root.innerHTML, /ajeno\.pdf|ruta\.pdf/);
  assert.match(root.innerHTML, /＋ Añadir PDF o foto/);
  assert.match(root.innerHTML, /accept="application\/pdf,image\/\*,\.pdf"[^>]*multiple|multiple[^>]*accept="application\/pdf,image\/\*,\.pdf"/);
  assert.match(root.innerHTML, /hasta 40 MB cada uno\. Se guardan cifrados/);
  // Vista previa lista: primera página del PDF y foto como miniatura.
  assert.equal(MiDiaCourses.attachmentPreviewState(META[0]).status, "ready");
  assert.match(MiDiaCourses.attachmentPreviewState(META[0]).dataUrl, /^data:image\/jpeg/);
  assert.equal(MiDiaCourses.attachmentPreviewState(META[1]).status, "ready");
  assert.match(MiDiaCourses.attachmentPreviewState(META[1]).objectUrl, /^blob:/);
});

test("curso antiguo sin adjuntos: igual que antes, con la opción de adjuntar", async () => {
  MiDiaCourses.clearAttachmentPreviews();
  const root = fakeRoot();
  const { deps, calls } = fakeDeps({ items: [CURSO_ANTIGUO], listAttachments: async () => [] });
  MiDiaCourses.mount(root, deps);
  await flush();
  assert.match(root.innerHTML, /Curso ficticio antiguo/);
  assert.match(root.innerHTML, /Sin PDF ni fotos todavía\. Puedes adjuntar el certificado, el temario o la matrícula\./);
  assert.match(root.innerHTML, /＋ Añadir PDF o foto/);
  assert.deepEqual(calls.get, []);
  assert.deepEqual(calls.thumbnail, []);
});

test("añadir: varios PDF/fotos cifrados asociados al curso, con errores declarados", async () => {
  MiDiaCourses.clearAttachmentPreviews();
  const root = fakeRoot();
  const { deps, calls } = fakeDeps();
  MiDiaCourses.mount(root, deps);
  await flush();
  const pdf = new File(["%PDF-1.4 ficticio"], "temario-ficticio.pdf", { type: "application/pdf" });
  const foto = new File(["ficticio"], "foto-ficticia.png", { type: "image/png" });
  const falso = new File(["esto no es un pdf"], "falso.pdf", { type: "application/pdf" });
  const video = new File(["ficticio"], "video.mp4", { type: "video/mp4" });
  const duplicado = { name: "certificado-ficticio.pdf", type: "application/pdf", size: 300000 };
  root.handlers.change({
    target: { dataset: { courseFile: CURSO.id }, files: [pdf, foto, falso, video, duplicado], value: "x" },
  });
  await flush(10);
  assert.deepEqual(calls.save, [["temario-ficticio.pdf", CURSO.id], ["foto-ficticia.png", CURSO.id]]);
  assert.equal(calls.index.length, 2); // indexado incremental, como Audiolibro
  assert.match(root.innerHTML, /Archivos del curso \(4\)/);
  assert.match(root.innerHTML, /temario-ficticio\.pdf/);
  assert.match(root.innerHTML, /2 archivos adjuntados a «Curso ficticio de inglés B2», cifrados/);
  assert.match(root.innerHTML, /«falso\.pdf» no parece un PDF válido o está dañado y no se ha adjuntado\./);
  assert.match(root.innerHTML, /«video\.mp4» no es un PDF ni una foto\./);
  assert.match(root.innerHTML, /ya está adjunto a este curso con el mismo tamaño; no se ha duplicado\./);
});

test("previsualización: PDF protegido y foto demasiado grande se declaran y se puede abrir", async () => {
  MiDiaCourses.clearAttachmentPreviews();
  const root = fakeRoot();
  const protegido = { id: "att-protegido", documentId: CURSO.id, name: "protegido.pdf", type: "application/pdf", size: 1000, createdAt: "2026-12-19T10:00:00Z" };
  const fotoGrande = { id: "att-foto-grande", documentId: CURSO.id, name: "grande.jpg", type: "image/jpeg", size: 21 * 1024 * 1024, createdAt: "2026-12-19T11:00:00Z" };
  const { deps, calls } = fakeDeps({
    listAttachments: async () => [protegido, fotoGrande],
    pdfThumbnail: async () => { const e = new Error("No password given"); e.name = "PasswordException"; throw e; },
  });
  MiDiaCourses.mount(root, deps);
  await flush(10);
  const estadoPdf = MiDiaCourses.attachmentPreviewState(protegido);
  assert.equal(estadoPdf.status, "error");
  assert.match(estadoPdf.message, /protegido con contraseña\. Toca para abrir el adjunto igualmente\./);
  const estadoFoto = MiDiaCourses.attachmentPreviewState(fotoGrande);
  assert.equal(estadoFoto.status, "too-large");
  assert.match(estadoFoto.message, /más de 20 MB/);
  assert.deepEqual(calls.get, []); // la foto grande ni se lee para previsualizar
  // La tarjeta en error sigue ofreciendo abrir/descargar/compartir/borrar.
  const html = MiDiaCourses.courseAttachmentHtml(CURSO.id, protegido);
  assert.match(html, /protegido con contraseña/);
  assert.match(html, /data-course-attachment-open="att-protegido"/);
  assert.match(html, /data-course-attachment-download="att-protegido"/);
  assert.match(html, /data-course-attachment-share="att-protegido"/);
  assert.match(html, /data-course-attachment-delete="att-protegido"/);
  assert.doesNotMatch(html, /<img/);
});

test("abrir y descargar reutilizan el mecanismo de app.js; compartir avisa antes en claro", async () => {
  MiDiaCourses.clearAttachmentPreviews();
  const root = fakeRoot();
  const { deps, calls } = fakeDeps();
  MiDiaCourses.mount(root, deps);
  await flush();
  root.handlers.click(clickEvent({ "data-course-attachment-open": "att-pdf", "data-course-owner": CURSO.id }));
  await flush();
  assert.deepEqual(calls.open, ["att-pdf"]);
  root.handlers.click(clickEvent({ "data-course-attachment-download": "att-foto", "data-course-owner": CURSO.id }));
  await flush();
  assert.deepEqual(calls.download, ["att-foto"]); // dentro va el aviso en claro de app.js

  // Compartir: aviso previo de exportación en claro y hoja del sistema.
  const shared = [];
  const originalShare = navigator.share;
  const originalCanShare = navigator.canShare;
  navigator.share = async (data) => { shared.push(data); };
  navigator.canShare = () => true;
  try {
    root.handlers.click(clickEvent({ "data-course-attachment-share": "att-pdf", "data-course-owner": CURSO.id }));
    await flush(10);
  } finally {
    if (originalShare === undefined) delete navigator.share; else navigator.share = originalShare;
    if (originalCanShare === undefined) delete navigator.canShare; else navigator.canShare = originalCanShare;
  }
  assert.deepEqual(calls.plainExport, ["este archivo adjunto"]);
  assert.equal(shared.length, 1);
  assert.equal(shared[0].files[0].name, "certificado-ficticio.pdf");
});

test("borrar adjunto: confirmación propia, y si se cancela no se toca", async () => {
  MiDiaCourses.clearAttachmentPreviews();
  const root = fakeRoot();
  const { deps, calls } = fakeDeps();
  MiDiaCourses.mount(root, deps);
  await flush();
  root.handlers.click(clickEvent({ "data-course-attachment-delete": "att-foto", "data-course-owner": CURSO.id }));
  await flush(10);
  assert.equal(calls.confirm.length, 1);
  assert.match(calls.confirm[0][0], /¿Eliminar «matricula-ficticia\.jpg» de este curso\?/);
  assert.equal(calls.confirm[0][1], "Eliminar archivo adjunto");
  assert.deepEqual(calls.delete, ["att-foto"]);
  assert.match(root.innerHTML, /Archivos del curso \(1\)/);
  assert.doesNotMatch(root.innerHTML, /data-course-attachment="att-foto"/);
  assert.match(root.innerHTML, /«matricula-ficticia\.jpg» eliminado de este curso\./);

  // Cancelando la confirmación, el adjunto se queda.
  MiDiaCourses.clearAttachmentPreviews();
  const root2 = fakeRoot();
  const cancel = fakeDeps({ confirm: async () => false });
  MiDiaCourses.mount(root2, cancel.deps);
  await flush();
  root2.handlers.click(clickEvent({ "data-course-attachment-delete": "att-pdf", "data-course-owner": CURSO.id }));
  await flush(10);
  assert.deepEqual(cancel.calls.delete, []);
  assert.match(root2.innerHTML, /certificado-ficticio\.pdf/);
});

test("borrar el curso no deja adjuntos huérfanos y la confirmación lo declara", async () => {
  MiDiaCourses.clearAttachmentPreviews();
  const root = fakeRoot();
  const { deps, calls } = fakeDeps();
  MiDiaCourses.mount(root, deps);
  await flush();
  root.handlers.click(clickEvent({ "data-course-delete": CURSO.id }));
  await flush(10);
  assert.equal(calls.confirm.length, 1);
  assert.match(calls.confirm[0][0], /Se eliminarán también sus 2 archivos adjuntos cifrados\./);
  assert.deepEqual(calls.onItems, [[]]); // primero se guarda la lista sin el curso
  assert.deepEqual(calls.deleteCourse, [CURSO.id]); // después se limpian sus adjuntos
  assert.doesNotMatch(root.innerHTML, /Curso ficticio de inglés B2/);

  // Si la limpieza falla, se declara en pantalla: nada queda en silencio.
  MiDiaCourses.clearAttachmentPreviews();
  const root2 = fakeRoot();
  const failing = fakeDeps({
    deleteCourseAttachments: async () => { throw new Error("almacenamiento no disponible"); },
  });
  MiDiaCourses.mount(root2, failing.deps);
  await flush();
  root2.handlers.click(clickEvent({ "data-course-delete": CURSO.id }));
  await flush(10);
  assert.match(root2.innerHTML, /no se pudieron limpiar todos sus archivos adjuntos cifrados \(almacenamiento no disponible\)/);
});

test("error al consultar adjuntos: visible con reintento, nunca hueco muerto", async () => {
  MiDiaCourses.clearAttachmentPreviews();
  const root = fakeRoot();
  let attempts = 0;
  const { deps } = fakeDeps({
    listAttachments: async () => {
      attempts++;
      if (attempts === 1) throw new Error("IndexedDB no disponible");
      return [];
    },
  });
  MiDiaCourses.mount(root, deps);
  await flush();
  assert.match(root.innerHTML, /No se pudieron consultar los archivos de tus cursos: IndexedDB no disponible\./);
  assert.match(root.innerHTML, /data-course-attachments-retry/);
  root.handlers.click(clickEvent({ "data-course-attachments-retry": "" }));
  await flush(10);
  assert.match(root.innerHTML, /Sin PDF ni fotos todavía/);
});

test("copia parcial declarada: los adjuntos de cursos cuentan como el resto", () => {
  const metas = [
    { id: "att-curso", documentId: CURSO.id, name: "certificado.pdf", type: "application/pdf", size: 600, createdAt: "2026-12-19T10:00:00Z" },
    { id: "att-audiolibro", documentId: "libro-1", name: "tema.pdf", type: "application/pdf", size: 600, createdAt: "2026-12-18T10:00:00Z" },
    { id: "att-curso-2", documentId: CURSO.id, name: "foto.jpg", type: "image/jpeg", size: 600, createdAt: "2026-12-19T11:00:00Z" },
  ];
  const totals = MiDiaBackup97.attachmentTotals(metas, ["att-audiolibro"]);
  assert.equal(totals.count, 3);
  assert.equal(totals.otherCount, 2); // los del curso, como cualquier adjunto
  const plan = MiDiaBackup97.planPartialBackup(metas, { limitBytes: 1200, audiobookAttachmentIds: ["att-audiolibro"] });
  assert.equal(plan.partial, true);
  assert.deepEqual(plan.includedIds.sort(), ["att-curso", "att-curso-2"]); // prioridad frente a Audiolibro
  assert.deepEqual(plan.excludedIds, ["att-audiolibro"]);
});

test("app.js: cableado con el almacén cifrado existente y vaciado al bloquear", () => {
  const mountStart = app.indexOf("window.MiDiaCourses.mount(");
  assert.ok(mountStart > 0, "falta el mount de Formación y cursos");
  const mount = app.slice(mountStart, mountStart + 1400);
  assert.match(mount, /saveAttachment:\(file,courseId\)=>MiDiaStorage\.saveEncryptedAttachment\(dataKey,courseId,file\)/);
  assert.match(mount, /listAttachments:\(\)=>MiDiaStorage\.listAllEncryptedAttachments\(dataKey\)/); // índice ligero
  assert.doesNotMatch(mount, /getAllEncryptedAttachments/); // listar no lee enteros
  assert.match(mount, /deleteCourseAttachments:courseId=>MiDiaStorage\.deleteEncryptedDocumentAttachments\(dataKey,courseId\)/);
  assert.match(mount, /openAttachment:previewAttachment/); // visor existente
  assert.match(mount, /downloadAttachment:downloadAttachment/); // con aviso en claro
  assert.match(mount, /pdfThumbnail:generateTripPdfThumbnail/); // miniatura de Viajes
  assert.match(mount, /confirmPlainExport:confirmPlainExport/);
  assert.match(app, /courses:"Formación y cursos"/); // etiqueta en biblioteca/buscador
  const clear = app.slice(app.indexOf("function clearPrivateViews(){"), app.indexOf("function clearPrivateViews(){") + 800);
  assert.match(clear, /MiDiaCourses\?\.clearAttachmentPreviews\?\.\(\)/);
});

test("courses.js: sin almacén paralelo, sin confirm/prompt nativos ni red", () => {
  assert.doesNotMatch(coursesSrc, /MiDiaStorage|dataKey|indexedDB/);
  assert.doesNotMatch(coursesSrc, /getAllEncryptedAttachments/);
  assert.doesNotMatch(coursesSrc, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(coursesSrc, /(?<![\w.])prompt\s*\(/);
  assert.doesNotMatch(coursesSrc, /fetch\s*\(|XMLHttpRequest/);
  assert.match(coursesSrc, /api\.listAttachments/);
  assert.match(coursesSrc, /api\.saveAttachment\(file, courseId\)/);
  assert.match(coursesSrc, /IntersectionObserver/); // vista previa perezosa
  assert.match(coursesSrc, /rootMargin: "240px"/); // como Galería y Viajes
  assert.match(coursesSrc, /LOPD/);
});
