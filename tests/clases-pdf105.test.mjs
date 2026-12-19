/* Pruebas del PDF del informe completo de clases (punto 3).
   Solo datos FICTICIOS. El PDF se genera en el dispositivo dibujando
   páginas A4 en canvas (datos y gráficos rasterizados) y convirtiendo
   con document-pdf.js (window.MiDiaPDF); aquí canvas, gráficos y
   MiDiaPDF se simulan para verificar contenido, estructura, botón y
   dispatcher sin enviar nada a ningún servidor. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../attendance.js");
const A = globalThis.window.MiDiaAttendance;

const STUDENTS = [
  { id: "s1", title: "Ana Ficticia", subject: "Matemáticas", schedule: "Lunes y miércoles 17:00" },
  { id: "s2", title: "Bruno Inventado", subject: "Inglés", schedule: "Jueves 18:00" },
];
const LESSONS = [
  { id: "l1", title: "Ana Ficticia", date: "2026-12-02", time: "17:00", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" },
  { id: "l2", title: "Bruno Inventado", date: "2026-12-03", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Cancelada", paid: "No" },
  { id: "l3", title: "Ana Ficticia", date: "2026-12-05", time: "17:00", duration: "60", subject: "Lengua Castellana", amount: "20", status: "Cancelada", paid: "No" },
  { id: "l4", title: "Ana Ficticia", date: "2026-12-09", time: "17:00", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "No" },
  { id: "l5", title: "Bruno Inventado", date: "2026-12-10", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Asistió", paid: "Sí", prevCancelled: "Sí" },
  { id: "l6", title: "Ana Ficticia", date: "2026-12-12", time: "17:00", duration: "60", subject: "Lengua Castellana", amount: "20", status: "Asistió", paid: "Sí", prevCancelled: "Sí" },
  { id: "l7", title: "Ana Ficticia", date: "2026-12-16", time: "17:00", duration: "90", subject: "Matemáticas", amount: "30", status: "Pendiente de pago", paid: "No", prevCancelled: "Sí" },
  { id: "l8", title: "Bruno Inventado", date: "2026-12-17", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Programada", paid: "No" },
];
const ATTENDANCE = [
  { id: "a1", lessonId: "l1", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: "2026-12-02" },
  { id: "a2", lessonId: "l4", studentId: "s1", studentName: "Ana Ficticia", status: "Ausente", date: "2026-12-09" },
];
const HOY = "2026-12-19";
const GENERADO = "19/12/2026, 03:47";
const modeloMes = () => A.classReport(LESSONS, { period: "mes", today: HOY, students: STUDENTS, attendance: ATTENDANCE });

function planText(plan) {
  const parts = [plan.title, plan.periodLabel, plan.periodStart, plan.periodEnd, plan.generatedAt, plan.fileName];
  for (const page of plan.pages) for (const b of page) {
    if (b.type === "heading") parts.push(b.text);
    else if (b.type === "stats") for (const row of b.rows) for (const s of row.items) parts.push(s.v, s.k, s.sub);
    else if (b.type === "note") parts.push(b.text);
    else if (b.type === "lines") parts.push(b.title, ...b.texts);
    else if (b.type === "table") parts.push(...b.headers, ...b.rows.flat());
    else if (b.type === "chart") parts.push(b.title, b.caption);
  }
  return parts.join("\n");
}
function assertPagesFit(plan) {
  for (const [i, page] of plan.pages.entries()) {
    const h = page.reduce((sum, b) => sum + b.height, 0);
    assert.ok(h <= plan.usableHeight, `página ${i + 1}: ${h} > ${plan.usableHeight}`);
  }
}

/* ---------- Plan del PDF (contenido y estructura) ---------- */

test("expone reportPdfPlan, buildReportPdf y exportReportPdf", () => {
  assert.equal(typeof A.reportPdfPlan, "function");
  assert.equal(typeof A.buildReportPdf, "function");
  assert.equal(typeof A.exportReportPdf, "function");
});

test("plan: periodo, fecha de generación, nombre y los 8 gráficos del informe", () => {
  const plan = A.reportPdfPlan(modeloMes(), { generatedAt: GENERADO, chartsAvailable: true });
  assert.equal(plan.title, "Mi Todo — Informe de clases");
  assert.equal(plan.periodLabel, "Este mes");
  assert.equal(plan.periodStart, "2026-12-01");
  assert.equal(plan.periodEnd, HOY);
  assert.equal(plan.periodDays, 19);
  assert.equal(plan.generatedAt, GENERADO);
  assert.equal(plan.fileName, "informe-clases-mes-2026-12-01--2026-12-19.pdf");
  assert.deepEqual(plan.charts, [
    "medias", "evolucion", "evolucionImporte", "alumnoClases",
    "alumnoImporte", "materiaDonut", "estadoDonut", "cancelaciones",
  ]);
  assert.ok(plan.pageCount > 1);
  assertPagesFit(plan);
});

test("plan: incluye resumen, medias, comparativas, evolución, estado y cancelaciones", () => {
  const text = planText(A.reportPdfPlan(modeloMes(), { generatedAt: GENERADO, chartsAvailable: true }));
  // Resumen del periodo (mismas cifras que la vista de test.104).
  for (const s of ["Resumen del periodo", "Clases impartidas", "Horas impartidas", "Cobrado",
    "Pendiente de cobro", "Asistencia", "55,6 %", "Importe medio por clase"]) assert.match(text, new RegExp(s.replace("%", "\\%")), s);
  assert.match(text, /105/); // importe total
  assert.match(text, /Importe total/);
  // Medias semana -> año, con extrapolación declarada.
  for (const s of ["Medias por periodo", "Por semana", "Por mes", "Por trimestre",
    "Por cuatrimestre", "Por semestre", "Por año", "extrapolación"]) assert.ok(text.includes(s), s);
  // Evolución en cifras además del gráfico.
  for (const s of ["Evolución en cifras (por semana)", "30 nov", "7 dic", "14 dic"]) assert.ok(text.includes(s), s);
  // Comparativa por alumno y características de cada alumno.
  for (const s of ["Comparativa por alumno", "Ana Ficticia", "Bruno Inventado",
    "Características de cada alumno", "Asignatura principal: Matemáticas",
    "Horario habitual: Lunes y miércoles 17:00", "Lista pasada: 50,0 %"]) assert.ok(text.includes(s), s);
  // Comparativa por asignatura y estado.
  for (const s of ["Comparativa por asignatura", "Matemáticas", "Lengua Castellana", "Inglés",
    "Clases registradas por estado", "Pendiente de pago", "Programada", "Cancelada"]) assert.ok(text.includes(s), s);
  // Cancelaciones sin duplicar, con su explicación.
  for (const s of ["Cancelaciones sin duplicar", "Clase anterior cancelada (señalada)",
    "Señaladas pero ya registradas", "no se cuenta dos veces"]) assert.ok(text.includes(s), s);
  // Criterios y privacidad declarados en el propio PDF.
  assert.ok(text.includes("Cómo se calcula"));
  assert.ok(text.includes("nada se envía a ningún servidor"));
  assert.doesNotMatch(text, /undefined|NaN/);
});

test("plan sin gráficos disponibles: lo declara y las tablas siguen completas", () => {
  const plan = A.reportPdfPlan(modeloMes(), { generatedAt: GENERADO, chartsAvailable: false });
  assert.deepEqual(plan.charts, []);
  assert.ok(!plan.pages.flat().some((b) => b.type === "chart"));
  const text = planText(plan);
  assert.ok(text.includes("Los gráficos no se han podido cargar"));
  assert.ok(text.includes("Ana Ficticia"));
  assert.ok(text.includes("Clases registradas por estado"));
  assertPagesFit(plan);
});

test("plan de periodo vacío: una página honesta con periodo y generación", () => {
  const plan = A.reportPdfPlan(A.classReport([], { period: "mes", today: HOY }),
    { generatedAt: GENERADO, chartsAvailable: true });
  assert.equal(plan.empty, true);
  assert.equal(plan.pageCount, 1);
  assert.deepEqual(plan.charts, []);
  const text = planText(plan);
  assert.ok(text.includes("Sin clases en este periodo"));
  assert.ok(text.includes("Todavía no hay clases registradas"));
  assert.ok(text.includes(GENERADO));
});

test("plan sin cancelaciones: sin gráfico de cancelaciones y dicho en el PDF", () => {
  const model = A.classReport([
    { id: "x1", title: "Ana Ficticia", date: "2026-12-02", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" },
  ], { period: "mes", today: HOY, students: STUDENTS });
  const plan = A.reportPdfPlan(model, { generatedAt: GENERADO, chartsAvailable: true });
  assert.ok(!plan.charts.includes("cancelaciones"));
  assert.ok(planText(plan).includes("Sin cancelaciones en este periodo."));
  assertPagesFit(plan);
});

test("plan con muchos alumnos: la tabla se parte y repite cabecera (continuación)", () => {
  const lessons = [];
  for (let i = 1; i <= 60; i++) {
    lessons.push({ id: "m" + i, title: "Alumno Ficticio " + i, date: "2026-12-02", duration: "60",
      subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" });
  }
  const plan = A.reportPdfPlan(A.classReport(lessons, { period: "mes", today: HOY }),
    { generatedAt: GENERADO, chartsAvailable: true });
  assertPagesFit(plan);
  const tables = plan.pages.flat().filter((b) => b.type === "table");
  assert.ok(tables.some((b) => b.continued), "alguna tabla continúa en otra página");
  const alumnoRows = tables.filter((b) => b.headers[0] === "Alumno").flatMap((b) => b.rows);
  assert.equal(alumnoRows.length, 60);
  assert.ok(planText(plan).includes("Alumno Ficticio 60"));
});

/* ---------- Generación (canvas + MiDiaPDF simulados) ---------- */

function fakeCtx(record) {
  return new Proxy({
    measureText: (t) => ({ width: String(t).length * 11 }),
    fillText: (t) => { record.texts.push(String(t)); },
  }, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key === "string") return () => {};
      return undefined;
    },
    set() { return true; },
  });
}
function fakeDocument(record) {
  return {
    createElement(tag) {
      if (tag === "a") {
        record.anchor = { href: "", download: "", clicked: false,
          click() { this.clicked = true; }, remove() {} };
        return record.anchor;
      }
      if (tag === "style") return { id: "", textContent: "" };
      return { width: 0, height: 0, style: {},
        getContext: () => fakeCtx(record),
        toBlob(cb) { cb(new Blob(["jpeg-ficticio"], { type: "image/jpeg" })); } };
    },
    getElementById: () => ({}),
    head: { appendChild() {} },
    body: { appendChild() {} },
  };
}
function fakeCharts(calls, failBar) {
  const rec = (type) => (ctx, w, h, data, opts) => {
    if (failBar && type === "bar") throw new Error("fallo ficticio de barras");
    calls.push({ type, w, h, data, opts });
  };
  return { charts: {
    palette: ["#c96f4a", "#7d9b76", "#d9a441", "#5b8a9e"],
    drawBarChart: rec("bar"), drawLineChart: rec("line"), drawDonutChart: rec("donut"),
  } };
}
function installPdfFakes(record, calls, opts = {}) {
  globalThis.document = fakeDocument(record);
  if (opts.charts === false) delete globalThis.window.MiDiaReports;
  else globalThis.window.MiDiaReports = fakeCharts(calls, opts.failBar);
  record.files = [];
  globalThis.window.MiDiaPDF = {
    build: async (files) => {
      record.files.push(...files);
      return new File(["pdf-ficticio"], "lo-que-sea.pdf", { type: "application/pdf" });
    },
  };
}
function removePdfFakes() {
  delete globalThis.document;
  delete globalThis.window.MiDiaReports;
  delete globalThis.window.MiDiaPDF;
}

test("buildReportPdf: páginas JPEG a MiDiaPDF, gráficos en claro y texto del informe", async () => {
  const record = { texts: [] }, calls = [];
  installPdfFakes(record, calls);
  try {
    const result = await A.buildReportPdf({
      lessons: LESSONS, students: STUDENTS, attendance: ATTENDANCE,
      period: "mes", today: HOY, generatedAt: GENERADO,
    });
    assert.equal(result.name, "informe-clases-mes-2026-12-01--2026-12-19.pdf");
    assert.ok(result.blob instanceof Blob);
    assert.equal(result.pages, result.plan.pageCount);
    assert.equal(result.charts, 8);
    assert.deepEqual(result.failedCharts, []);
    assert.equal(record.files.length, result.pages);
    assert.ok(record.files.every((f) => f.type === "image/jpeg"));
    assert.match(record.files[0].name, /-pag1\.jpg$/);
    // 5 barras + 1 línea + 2 anillos, tema claro y leyenda en anillos.
    assert.deepEqual(calls.map((c) => c.type).sort(),
      ["bar", "bar", "bar", "bar", "bar", "donut", "donut", "line"]);
    assert.ok(calls.every((c) => c.opts.theme === "light" && c.opts.scale > 1));
    assert.ok(calls.filter((c) => c.type === "donut").every((c) => c.opts.legend === true));
    const drawn = record.texts.join("\n");
    for (const s of ["Mi Todo — Informe de clases", "Periodo: Este mes",
      "Generado: " + GENERADO, "Resumen del periodo", "Ana Ficticia",
      "Cancelaciones", "Página 1 de " + result.pages,
      "Generado en el dispositivo con Mi Todo"]) assert.ok(drawn.includes(s), s);
  } finally { removePdfFakes(); }
});

test("buildReportPdf sin MiDiaPDF: error claro en español, nunca silencioso", async () => {
  removePdfFakes();
  await assert.rejects(
    () => A.buildReportPdf({ lessons: LESSONS, students: STUDENTS, period: "mes", today: HOY }),
    /La creación de PDF no está disponible en este dispositivo/);
});

test("buildReportPdf sin API de gráficos: PDF con tablas y aviso dentro", async () => {
  const record = { texts: [] }, calls = [];
  installPdfFakes(record, calls, { charts: false });
  try {
    const result = await A.buildReportPdf({
      lessons: LESSONS, students: STUDENTS, period: "mes", today: HOY, generatedAt: GENERADO,
    });
    assert.equal(result.chartsAvailable, false);
    assert.equal(result.charts, 0);
    assert.ok(record.texts.join("\n").includes("Los gráficos no se han podido cargar"));
  } finally { removePdfFakes(); }
});

test("buildReportPdf con un gráfico que falla: hueco declarado, PDF igualmente", async () => {
  const record = { texts: [] }, calls = [];
  installPdfFakes(record, calls, { failBar: true });
  try {
    const result = await A.buildReportPdf({
      lessons: LESSONS, students: STUDENTS, period: "mes", today: HOY, generatedAt: GENERADO,
    });
    assert.ok(result.failedCharts.length >= 1);
    assert.ok(result.failedCharts.includes("Clases medias según el tamaño del periodo"));
    assert.ok(record.texts.join("\n").includes("Gráfico no disponible: Clases medias"));
    assert.ok(result.blob instanceof Blob);
  } finally { removePdfFakes(); }
});

test("buildReportPdf demasiado largo (>30 páginas): error visible con salida", async () => {
  removePdfFakes();
  const lessons = [];
  for (let i = 1; i <= 400; i++) {
    lessons.push({ id: "m" + i, title: "Alumno Ficticio " + i, date: "2026-12-02", duration: "60",
      subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" });
  }
  await assert.rejects(
    () => A.buildReportPdf({ lessons, period: "mes", today: HOY }),
    /demasiado largo para un PDF.*periodo más corto/);
});

/* ---------- Botón y dispatcher en la vista ---------- */

function fakeRoot(record) {
  record.statusEl = { textContent: "", classList: { error: false,
    toggle(cls, on) { if (cls === "error") this.error = !!on; } } };
  record.buttonEl = { disabled: false, attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; } };
  return {
    innerHTML: "", handlers: {}, classList: { add() {} },
    addEventListener(type, fn) { this.handlers[type] = fn; },
    querySelector(sel) {
      if (sel.includes("status")) return record.statusEl;
      if (sel.includes("data-ci-pdf")) return record.buttonEl;
      return null;
    },
    querySelectorAll() { return []; },
  };
}
function clickAttr(root, attr, value) {
  root.handlers.click({ target: { closest: () => ({
    hasAttribute: (n) => n === attr,
    getAttribute: () => value || null,
  }) } });
}
async function flush() {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 5));
}
function hoyIso() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
    "-" + String(d.getDate()).padStart(2, "0");
}
function lessonsHoy() {
  const hoy = hoyIso();
  return [
    { id: "h1", title: "Ana Ficticia", date: hoy, duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" },
    { id: "h2", title: "Bruno Inventado", date: hoy, duration: "45", subject: "Inglés", amount: "15", status: "Cancelada", paid: "No" },
    { id: "h3", title: "Bruno Inventado", date: hoy, duration: "45", subject: "Inglés", amount: "15", status: "Asistió", paid: "No", prevCancelled: "Sí" },
  ];
}
const NAV_DESCRIPTOR = Object.getOwnPropertyDescriptor(globalThis, "navigator");
function setNavigator(value) {
  Object.defineProperty(globalThis, "navigator", { value, configurable: true });
}
function restoreNavigator() {
  if (NAV_DESCRIPTOR) Object.defineProperty(globalThis, "navigator", NAV_DESCRIPTOR);
  else delete globalThis.navigator;
}

test("botón visible en el informe abierto y también en periodo vacío", () => {
  removePdfFakes();
  const record = { texts: [] };
  const root = fakeRoot(record);
  A.mountReport(root, { lessons: lessonsHoy(), students: STUDENTS, attendance: [], open: true });
  assert.match(root.innerHTML, /data-ci-pdf/);
  assert.match(root.innerHTML, /Descargar\/compartir PDF/);
  assert.match(root.innerHTML, /data-ci-pdf-status/);
  assert.match(root.innerHTML, /Nada se envía a ningún servidor/);
  A.mountReport(root, { lessons: [], students: [], attendance: [], open: true });
  assert.match(root.innerHTML, /Sin clases en este periodo/);
  assert.match(root.innerHTML, /Descargar\/compartir PDF/);
  A.closeReport();
});

test("dispatcher: genera y descarga con estado y toast de éxito", async () => {
  const record = { texts: [] }, calls = [], toasts = [];
  installPdfFakes(record, calls);
  setNavigator({});
  try {
    const root = fakeRoot(record);
    A.mountReport(root, { lessons: lessonsHoy(), students: STUDENTS, attendance: [],
      open: true, toast: (m) => toasts.push(m) });
    clickAttr(root, "data-ci-period", "mes"); // periodo conocido y aviso limpio
    clickAttr(root, "data-ci-pdf");
    await flush();
    assert.ok(record.anchor && record.anchor.clicked, "descarga iniciada");
    assert.match(record.anchor.download, /^informe-clases-mes-\d{4}-\d{2}-\d{2}--\d{4}-\d{2}-\d{2}\.pdf$/);
    assert.match(record.statusEl.textContent, /PDF descargado/);
    assert.equal(record.statusEl.classList.error, false);
    assert.equal(record.buttonEl.disabled, false);
    assert.ok(toasts.some((m) => /Generando el PDF/.test(m)));
    assert.ok(toasts.some((m) => /PDF descargado/.test(m)));
    A.closeReport();
  } finally { restoreNavigator(); removePdfFakes(); }
});

test("dispatcher: si falla, error visible en la vista y toast, botón reactivado", async () => {
  const record = { texts: [] }, toasts = [];
  removePdfFakes();
  globalThis.document = fakeDocument(record); // sin MiDiaPDF a propósito
  try {
    const root = fakeRoot(record);
    A.mountReport(root, { lessons: lessonsHoy(), students: STUDENTS, attendance: [],
      open: true, toast: (m) => toasts.push(m) });
    clickAttr(root, "data-ci-pdf");
    await flush();
    assert.match(record.statusEl.textContent, /No se ha podido generar el PDF: La creación de PDF no está disponible/);
    assert.equal(record.statusEl.classList.error, true);
    assert.equal(record.buttonEl.disabled, false);
    assert.ok(toasts.some((m) => /No se ha podido generar el PDF/.test(m)));
    // El error se conserva al remontar la vista (nunca silencioso).
    A.mountReport(root, { lessons: lessonsHoy(), students: STUDENTS, attendance: [], open: true });
    assert.match(root.innerHTML, /No se ha podido generar el PDF/);
    assert.match(root.innerHTML, /clases-inf-pdf-status error/);
    A.closeReport();
  } finally { removePdfFakes(); }
});

test("dispatcher: compartir con la hoja del sistema cuando está disponible", async () => {
  const record = { texts: [] }, calls = [], toasts = [], shared = [];
  installPdfFakes(record, calls);
  setNavigator({
    canShare: (data) => !!(data && data.files && data.files.length),
    share: async (data) => { shared.push(data); },
  });
  try {
    const root = fakeRoot(record);
    A.mountReport(root, { lessons: lessonsHoy(), students: STUDENTS, attendance: [],
      open: true, toast: (m) => toasts.push(m) });
    clickAttr(root, "data-ci-pdf");
    await flush();
    assert.equal(shared.length, 1);
    assert.equal(shared[0].title, "Informe de clases");
    assert.equal(shared[0].files[0].type, "application/pdf");
    assert.match(shared[0].files[0].name, /^informe-clases-mes-.*\.pdf$/);
    assert.ok(!record.anchor, "sin descarga si se comparte");
    assert.match(record.statusEl.textContent, /PDF listo/);
    A.closeReport();
  } finally { restoreNavigator(); removePdfFakes(); }
});

test("dispatcher: cancelar la hoja de compartir se declara y no descarga", async () => {
  const record = { texts: [] }, calls = [], toasts = [];
  installPdfFakes(record, calls);
  setNavigator({
    canShare: () => true,
    share: async () => { const e = new Error("cancelado"); e.name = "AbortError"; throw e; },
  });
  try {
    const root = fakeRoot(record);
    A.mountReport(root, { lessons: lessonsHoy(), students: STUDENTS, attendance: [],
      open: true, toast: (m) => toasts.push(m) });
    clickAttr(root, "data-ci-pdf");
    await flush();
    assert.match(record.statusEl.textContent, /Compartir cancelado; no se ha guardado nada/);
    assert.ok(!record.anchor);
    assert.equal(record.buttonEl.disabled, false);
    A.closeReport();
  } finally { restoreNavigator(); removePdfFakes(); }
});

test("el PDF no usa red ni diálogos nativos y reutiliza MiDiaPDF", async () => {
  const src = await readFile(new URL("../attendance.js", import.meta.url), "utf8");
  assert.match(src, /data-ci-pdf/);
  assert.match(src, /Descargar\/compartir PDF/);
  assert.match(src, /window\.MiDiaPDF\.build/);
  assert.match(src, /navigator\.share/);
  assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(src, /(?<![\w.])prompt\s*\(/);
  assert.doesNotMatch(src, /(?<![\w.])alert\s*\(/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
});
