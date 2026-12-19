/* Pruebas del PDF listado de clases: todas las clases del periodo
   (dadas y canceladas) en orden cronológico, con apartado de alumno
   («Todos los alumnos» por defecto o un alumno concreto) y periodos
   semana / dos semanas / un mes / tres, cuatro y seis meses / curso
   escolar (septiembre–junio). Solo datos FICTICIOS. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../attendance.js");
const A = globalThis.window.MiDiaAttendance;

const STUDENTS = [
  { id: "s1", title: "Ana Ficticia" },
  { id: "s2", title: "Bruno Inventado" },
];
const HOY = "2026-12-19"; // sábado
/* Desordenadas a propósito: el listado debe salir cronológico. */
const LESSONS = [
  { id: "l7", title: "Ana Ficticia", date: "2026-12-16", time: "17:00", duration: "90", subject: "Matemáticas", amount: "30", status: "Pendiente de pago", paid: "No" },
  { id: "l1", title: "Ana Ficticia", date: "2026-12-02", time: "17:00", duration: "60", subject: "Lengua y Literatura", amount: "20", status: "Asistió", paid: "Sí" },
  { id: "l2", title: "Bruno Inventado", date: "2026-12-03", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Cancelada", paid: "No" },
  { id: "l8", title: "Bruno Inventado", date: "2026-12-28", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Programada", paid: "No" },
  { id: "l4", title: "Ana Ficticia", date: "2026-12-09", time: "17:00", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "No" },
  { id: "l9", title: "Ana y Bruno", studentIds: ["s1", "s2"], date: "2026-12-10", time: "17:00", duration: "60", subject: "Matemáticas", amount: "40", status: "Asistió", paid: "Sí" },
  { id: "l10", title: "Bruno Inventado", date: "2026-12-11", time: "18:00", duration: "30", subject: "Inglés", amount: "0", status: "Asistió", paid: "" },
  { id: "l11", title: "Ana Ficticia", date: "", time: "17:00", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "No" },
  { id: "l12", title: "Bruno Inventado", date: "2026-02-30", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Cancelada", paid: "No" },
];
const modelo = (opts = {}) =>
  A.classListReport(LESSONS, { period: "mes", today: HOY, students: STUDENTS, ...opts });

function planText(plan) {
  const parts = [plan.title, plan.periodLabel, plan.periodStart, plan.periodEnd, plan.generatedAt, plan.fileName];
  for (const page of plan.pages) for (const b of page) {
    if (b.type === "heading") parts.push(b.text);
    else if (b.type === "note") parts.push(b.text);
    else if (b.type === "lines") parts.push(b.title, ...b.texts);
    else if (b.type === "table") parts.push(...b.headers, ...b.rows.flat());
    else if (b.type === "stats") for (const row of b.rows) for (const s of row.items) parts.push(s.v, s.k, s.sub);
  }
  return parts.join("\n");
}
function assertPagesFit(plan) {
  for (const [i, page] of plan.pages.entries()) {
    const h = page.reduce((sum, b) => sum + b.height, 0);
    assert.ok(h <= plan.usableHeight, `página ${i + 1}: ${h} > ${plan.usableHeight}`);
  }
}

/* ---------- Periodos: fechas exactas y bordes ---------- */

test("periodos: rangos naturales exactos declarados para hoy 2026-12-19", () => {
  const esperado = {
    semana: ["2026-12-14", "2026-12-20"],
    "2semanas": ["2026-12-07", "2026-12-20"],
    mes: ["2026-12-01", "2026-12-31"],
    "3meses": ["2026-10-01", "2026-12-31"],
    "4meses": ["2026-09-01", "2026-12-31"],
    "6meses": ["2026-07-01", "2026-12-31"],
    curso: ["2026-09-01", "2027-06-30"],
  };
  assert.deepEqual(A.CLASS_LIST_PERIODS.map((p) => p.id), Object.keys(esperado));
  assert.deepEqual(A.CLASS_LIST_PERIODS.map((p) => p.label),
    ["Semana", "Dos semanas", "Un mes", "Tres meses", "Cuatro meses", "Seis meses",
     "Curso escolar (septiembre–junio)"]);
  for (const [id, [start, end]] of Object.entries(esperado)) {
    const r = A.classListRange(id, HOY);
    assert.equal(r.start, start, id);
    assert.equal(r.end, end, id);
    assert.ok(r.description.length > 10, id + " declara su definición");
  }
  // Periodo desconocido: cae a un mes, nunca a un rango vacío mudo.
  assert.equal(A.classListRange("lo-que-sea", HOY).id, "mes");
});

test("cada periodo incluye sus dos bordes y excluye el día anterior y el siguiente", () => {
  for (const p of A.CLASS_LIST_PERIODS) {
    const r = A.classListRange(p.id, HOY);
    const dia = (iso, delta) => {
      const d = new Date(iso + "T12:00:00");
      d.setDate(d.getDate() + delta);
      return d.toISOString().slice(0, 10);
    };
    const lessons = [
      { id: "antes", title: "Ana Ficticia", date: dia(r.start, -1), status: "Asistió", paid: "Sí", amount: "10", duration: "60" },
      { id: "inicio", title: "Ana Ficticia", date: r.start, status: "Cancelada", paid: "No", amount: "10", duration: "60" },
      { id: "fin", title: "Ana Ficticia", date: r.end, status: "Programada", paid: "No", amount: "10", duration: "60" },
      { id: "despues", title: "Ana Ficticia", date: dia(r.end, 1), status: "Asistió", paid: "Sí", amount: "10", duration: "60" },
    ];
    const m = A.classListReport(lessons, { period: p.id, today: HOY, students: STUDENTS });
    assert.deepEqual(m.rows.map((x) => x.id), ["inicio", "fin"], p.id);
  }
});

test("curso escolar: septiembre–junio, con julio/agosto = último curso completo", () => {
  assert.deepEqual(
    (({ start, end }) => [start, end])(A.classListRange("curso", "2026-09-01")),
    ["2026-09-01", "2027-06-30"]);
  assert.deepEqual(
    (({ start, end }) => [start, end])(A.classListRange("curso", "2027-06-30")),
    ["2026-09-01", "2027-06-30"]);
  for (const hoy of ["2027-07-01", "2027-08-31"]) {
    const r = A.classListRange("curso", hoy);
    assert.deepEqual([r.start, r.end], ["2026-09-01", "2027-06-30"], hoy);
    assert.match(r.description, /último curso escolar completo/);
  }
  // En julio, las clases de julio quedan fuera y las de junio dentro.
  const m = A.classListReport([
    { id: "jun", title: "Ana Ficticia", date: "2027-06-30", status: "Asistió", paid: "Sí", amount: "10", duration: "60" },
    { id: "jul", title: "Ana Ficticia", date: "2027-07-01", status: "Asistió", paid: "Sí", amount: "10", duration: "60" },
  ], { period: "curso", today: "2027-07-15", students: STUDENTS });
  assert.deepEqual(m.rows.map((x) => x.id), ["jun"]);
});

/* ---------- Modelo: orden, canceladas, pagado, totales ---------- */

test("todos juntos: orden cronológico, canceladas y programadas incluidas, columnas completas", () => {
  const m = modelo();
  assert.equal(m.student.mode, "todos");
  assert.equal(m.student.label, "Todos los alumnos");
  assert.deepEqual(m.rows.map((r) => r.id), ["l1", "l2", "l4", "l9", "l10", "l7", "l8"]);
  const l1 = m.rows[0];
  assert.equal(l1.date, "2026-12-02");
  assert.equal(l1.time, "17:00");
  assert.equal(l1.alumno, "Ana Ficticia");
  assert.equal(l1.subject, "Lengua y Literatura Castellana"); // canónica
  assert.equal(l1.minutes, 60);
  assert.equal(l1.status, "Asistió");
  assert.equal(l1.paid, "Sí");
  assert.equal(l1.amount, 20);
  const cancelada = m.rows[1];
  assert.equal(cancelada.cancelada, true);
  assert.equal(cancelada.status, "Cancelada");
  assert.equal(cancelada.paid, "No");
  // Pagado en blanco consta como No (y el crudo se conserva).
  assert.equal(m.rows.find((r) => r.id === "l10").paid, "No");
  assert.equal(m.rows.find((r) => r.id === "l10").paidRaw, "");
  // Clase compartida: ambos alumnos en la fila.
  assert.deepEqual(m.rows.find((r) => r.id === "l9").alumnos, ["Ana Ficticia", "Bruno Inventado"]);
});

test("totales cuadran con el listado (pendiente solo importe>0, sin precio aparte)", () => {
  const t = modelo().totals;
  assert.deepEqual(
    [t.total, t.dadas, t.asistidas, t.pendientesPagoEstado, t.canceladas, t.programadas],
    [7, 5, 4, 1, 1, 1]);
  assert.equal(t.minutosDadas, 300);
  assert.equal(t.horasDadas, 5);
  assert.equal(t.cobrado, 60);          // l1 20 + compartida 40
  assert.equal(t.pendiente, 50);        // l4 20 + l7 30
  assert.equal(t.pendienteClases, 2);
  assert.equal(t.sinPrecioClases, 1);   // l10, no infla el pendiente
  assert.equal(t.importeDadas, 110);
  assert.equal(t.sumaPrecios, 140);     // + cancelada 15 + programada 15
  assert.equal(t.compartidas, 1);
});

test("sin fecha válida: declaradas aparte, fuera de filas y totales", () => {
  const m = modelo();
  assert.deepEqual(m.sinFecha.map((r) => r.id), ["l11", "l12"]);
  assert.ok(!m.rows.some((r) => r.id === "l11" || r.id === "l12"));
  const plan = A.classListPdfPlan(m, { generatedAt: "19/12/2026, 06:00" });
  const text = planText(plan);
  assert.ok(text.includes("Clases sin fecha válida (fuera del periodo)"));
  assert.ok(text.includes("no entran en el periodo"));
  assertPagesFit(plan);
});

test("periodo vacío: modelo vacío declarado y plan con «Sin clases en este periodo»", () => {
  const m = A.classListReport(LESSONS, { period: "semana", today: "2027-03-10", students: STUDENTS });
  assert.equal(m.empty, true);
  assert.equal(m.totals.total, 0);
  const plan = A.classListPdfPlan(m, { generatedAt: "10/03/2027, 09:00" });
  assert.equal(plan.empty, true);
  assert.ok(plan.pageCount >= 1);
  const text = planText(plan);
  assert.ok(text.includes("Sin clases en este periodo"));
  assert.ok(text.includes("Recuento total"));
  assertPagesFit(plan);
});

/* ---------- Apartado de alumno: uno a uno vs todos juntos ---------- */

test("alumno concreto vs todos juntos en el mismo periodo", () => {
  const ana = modelo({ student: "id:s1" });
  assert.equal(ana.student.mode, "alumno");
  assert.equal(ana.student.label, "Ana Ficticia");
  assert.deepEqual(ana.rows.map((r) => r.id), ["l1", "l4", "l9", "l7"]);
  assert.deepEqual(ana.sinFecha.map((r) => r.id), ["l11"]); // la sin fecha de Bruno no sale
  assert.deepEqual(
    [ana.totals.total, ana.totals.dadas, ana.totals.canceladas, ana.totals.programadas],
    [4, 4, 0, 0]);
  assert.equal(ana.totals.horasDadas, 4.5);
  assert.equal(ana.totals.cobrado, 60);
  assert.equal(ana.totals.pendiente, 50);
  assert.equal(ana.totals.importeDadas, 110);
  assert.deepEqual(ana.porAlumno, []); // sin subtotales: ya es un solo alumno

  // La selección acepta id a secas (selector de recibo de app.js),
  // nombre, clave y «__todos__»/«todos» para todos juntos.
  assert.equal(modelo({ student: "s1" }).student.label, "Ana Ficticia");
  assert.equal(modelo({ student: "bruno inventado" }).student.label, "Bruno Inventado");
  assert.equal(modelo({ student: "__todos__" }).student.mode, "todos");
  assert.equal(modelo({ student: "todos" }).student.mode, "todos");
  assert.equal(modelo({}).student.mode, "todos"); // por defecto
  // Alumno inexistente: listado vacío declarado, no «todos» en silencio.
  const fantasma = modelo({ student: "Alumno Borrado" });
  assert.equal(fantasma.student.mode, "alumno");
  assert.equal(fantasma.empty, true);
});

test("subtotales por alumno cuadran con el general salvo la clase compartida declarada", () => {
  const m = modelo();
  assert.deepEqual(m.porAlumno.map((a) => a.name), ["Ana Ficticia", "Bruno Inventado"]);
  const [ana, bruno] = m.porAlumno;
  assert.deepEqual([ana.totals.dadas, ana.totals.canceladas, ana.totals.horasDadas,
    ana.totals.cobrado, ana.totals.pendiente, ana.totals.importeDadas],
    [4, 0, 4.5, 60, 50, 110]);
  assert.deepEqual([bruno.totals.dadas, bruno.totals.canceladas, bruno.totals.programadas,
    bruno.totals.horasDadas, bruno.totals.cobrado, bruno.totals.pendiente,
    bruno.totals.sinPrecioClases, bruno.totals.importeDadas],
    [2, 1, 1, 1.5, 40, 0, 1, 40]);
  // La compartida (l9) cuenta para cada uno y una vez en el general.
  assert.equal(ana.totals.dadas + bruno.totals.dadas, m.totals.dadas + m.totals.compartidas);
  assert.equal(ana.totals.importeDadas + bruno.totals.importeDadas,
    m.totals.importeDadas + 40);
  const text = planText(A.classListPdfPlan(m, { generatedAt: "19/12/2026, 06:00" }));
  assert.ok(text.includes("Subtotales por alumno"));
  assert.match(text, /clase compartida.*cuenta entera para cada uno/);
});

/* ---------- Plan del PDF ---------- */

test("plan: cabecera con periodo, fechas y alumno; columnas y recuento; rasterizado declarado", () => {
  const plan = A.classListPdfPlan(modelo(), { generatedAt: "19/12/2026, 06:00" });
  assert.equal(plan.title, "Mi Todo — Listado de clases");
  assert.equal(plan.periodLabel, "Un mes · Todos los alumnos");
  assert.deepEqual([plan.periodStart, plan.periodEnd], ["2026-12-01", "2026-12-31"]);
  assert.equal(plan.fileName, "listado-clases-mes-todos-los-alumnos-2026-12-01--2026-12-31.pdf");
  const tabla = plan.pages.flat().find((b) => b.type === "table" && b.headers[0] === "Fecha");
  assert.deepEqual(tabla.headers,
    ["Fecha", "Hora", "Alumno", "Asignatura", "Duración", "Estado", "Pagado", "Precio"]);
  assert.equal(tabla.widths.reduce((s, w) => s + w, 0), 1100);
  assert.deepEqual(tabla.rows[0].slice(0, 7),
    ["02/12/26", "17:00", "Ana Ficticia", "Lengua y Literatura Castellana", "60 min", "Asistió", "Sí"]);
  assert.match(tabla.rows[0][7], /20/);
  // Cancelada distinguible: ✕ en la celda y fila marcada para sombrear.
  assert.equal(tabla.rows[1][5], "✕ Cancelada");
  assert.deepEqual(tabla.rowFlags, [false, true, false, false, false, false, false]);
  const text = planText(plan);
  for (const s of ["Recuento total", "Clases en el listado: 7", "Dadas: 5",
    "Canceladas: 1", "Programadas: 1", "Horas de clases dadas: 5 h",
    "Pendiente de cobro:", "sin precio", "Suma de precios de todo el listado",
    "rasterizados como imagen", "nada se envía a ningún servidor",
    "Todos los alumnos"]) assert.ok(text.includes(s), s);
  assert.doesNotMatch(text, /undefined|NaN/);
  assertPagesFit(plan);

  const planAna = A.classListPdfPlan(modelo({ student: "s1" }), { generatedAt: "19/12/2026, 06:00" });
  assert.equal(planAna.periodLabel, "Un mes · Ana Ficticia");
  assert.match(planAna.fileName, /^listado-clases-mes-ana-ficticia-/);
  assert.ok(planText(planAna).includes("solo de este alumno"));
  // Solo salen clases de Ana; Bruno aparece únicamente como compañero
  // en la fila de la clase compartida, nunca en una fila propia.
  const filasAna = planAna.pages.flat()
    .filter((b) => b.type === "table" && b.headers[0] === "Fecha")
    .flatMap((b) => b.rows);
  assert.ok(filasAna.every((r) => r[2].includes("Ana Ficticia")));
  assert.ok(filasAna.some((r) => r[2] === "Ana Ficticia, Bruno Inventado"));
});

test("plan con muchas clases: la tabla se parte, repite cabecera y no pierde filas", () => {
  const lessons = [];
  for (let i = 0; i < 200; i++) {
    const d = new Date(2026, 8, 1 + i); // desde el 1-sep-2026, dentro del curso
    const iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
      "-" + String(d.getDate()).padStart(2, "0");
    lessons.push({ id: "m" + i, title: "Ana Ficticia", date: iso, time: "17:00",
      duration: "60", subject: "Matemáticas", amount: "20",
      status: i % 10 === 0 ? "Cancelada" : "Asistió", paid: "Sí" });
  }
  const plan = A.classListPdfPlan(
    A.classListReport(lessons, { period: "curso", today: HOY, students: STUDENTS }),
    { generatedAt: "19/12/2026, 06:00" });
  assertPagesFit(plan);
  assert.ok(plan.pageCount > 1 && plan.pageCount <= plan.maxPages);
  const tablas = plan.pages.flat().filter((b) => b.type === "table" && b.headers[0] === "Fecha");
  assert.ok(tablas.some((b) => b.continued), "alguna tabla continúa en otra página");
  assert.equal(tablas.flatMap((b) => b.rows).length, 200);
  assert.equal(tablas.flatMap((b) => b.rowFlags).filter(Boolean).length, 20);
});

test("listado enorme: error claro con el límite de páginas y la salida", async () => {
  const lessons = [];
  for (let i = 0; i < 900; i++) {
    lessons.push({ id: "x" + i, title: "Ana Ficticia", date: "2026-12-02", time: "17:00",
      duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" });
  }
  await assert.rejects(
    () => A.buildClassListPdf({ lessons, students: STUDENTS, period: "mes", today: HOY }),
    /demasiado largo para un PDF \(más de 30 páginas.*periodo más corto o un solo alumno/);
});

/* ---------- Generación y entrega (canvas + MiDiaPDF simulados) ---------- */

function installFakes(record) {
  globalThis.document = {
    createElement(tag) {
      if (tag === "a") {
        record.anchor = { href: "", download: "", clicked: false,
          click() { this.clicked = true; }, remove() {} };
        return record.anchor;
      }
      if (tag === "style") return { id: "", textContent: "" };
      return { width: 0, height: 0, style: {},
        getContext: () => new Proxy({
          measureText: (t) => ({ width: String(t).length * 11 }),
          fillText: (t) => { record.texts.push(String(t)); },
        }, {
          get(target, key) {
            if (key in target) return target[key];
            if (typeof key === "string") return () => {};
            return undefined;
          },
          set() { return true; },
        }),
        toBlob(cb) { cb(new Blob(["jpeg-ficticio"], { type: "image/jpeg" })); } };
    },
    getElementById: () => ({}),
    head: { appendChild() {} },
    body: { appendChild() {} },
  };
  record.files = [];
  globalThis.window.MiDiaPDF = {
    build: async (files) => {
      record.files.push(...files);
      return new File(["pdf-ficticio"], "lo-que-sea.pdf", { type: "application/pdf" });
    },
  };
}
function removeFakes() {
  delete globalThis.document;
  delete globalThis.window.MiDiaPDF;
}

test("buildClassListPdf: páginas JPEG a MiDiaPDF con cabecera, paginación y cancelada", async () => {
  const record = { texts: [] };
  installFakes(record);
  try {
    const result = await A.buildClassListPdf({
      lessons: LESSONS, students: STUDENTS, period: "mes", student: "todos",
      today: HOY, generatedAt: "19/12/2026, 06:00",
    });
    assert.equal(result.name, "listado-clases-mes-todos-los-alumnos-2026-12-01--2026-12-31.pdf");
    assert.ok(result.blob instanceof Blob);
    assert.equal(record.files.length, result.pages);
    const drawn = record.texts.join("\n");
    for (const s of ["Mi Todo — Listado de clases", "Periodo: Un mes · Todos los alumnos",
      "✕ Cancelada", "Recuento total", "Página 1 de " + result.pages,
      "Generado en el dispositivo con Mi Todo"]) assert.ok(drawn.includes(s), s);
  } finally { removeFakes(); }
});

/* ---------- Vista: apartado de alumno + periodo junto al informe ---------- */

function fakeRoot(record) {
  record.statusEls = {};
  return {
    innerHTML: "", handlers: {}, classList: { add() {} },
    addEventListener(type, fn) { this.handlers[type] = fn; },
    querySelector(sel) {
      if (!record.statusEls[sel]) {
        record.statusEls[sel] = { textContent: "", disabled: false, attrs: {},
          classList: { error: false, toggle(cls, on) { if (cls === "error") this.error = !!on; } },
          setAttribute(k, v) { this.attrs[k] = v; } };
      }
      return record.statusEls[sel];
    },
    querySelectorAll() { return []; },
  };
}
async function flush() {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 5));
}

test("vista: «Todos los alumnos» por defecto, cada alumno, periodos con fechas y aviso B-28", async () => {
  removeFakes();
  const record = { texts: [] };
  const root = fakeRoot(record);
  const confirmaciones = [], toasts = [];
  A.mountReport(root, { lessons: LESSONS, students: STUDENTS, attendance: [],
    toast: (m) => toasts.push(m),
    confirmPlainExport: async (what) => { confirmaciones.push(what); return false; } });
  // Junto al informe existente, sin sustituirlo (tarjeta cerrada).
  assert.match(root.innerHTML, /Ver informe de clases/);
  assert.match(root.innerHTML, /PDF listado de clases/);
  assert.match(root.innerHTML, /<option value="todos" selected>Todos los alumnos<\/option>/);
  assert.match(root.innerHTML, /<option value="id:s1">Ana Ficticia<\/option>/);
  assert.match(root.innerHTML, /<option value="id:s2">Bruno Inventado<\/option>/);
  for (const label of ["Semana", "Dos semanas", "Un mes", "Tres meses",
    "Cuatro meses", "Seis meses", "Curso escolar (septiembre–junio)"])
    assert.ok(root.innerHTML.includes(label), label);
  assert.match(root.innerHTML, /data-ci-list-pdf/);
  assert.match(root.innerHTML, /data-ci-list-pdf-status/);
  assert.match(root.innerHTML, /Nada se envía a ningún servidor/);

  // Cambiar el apartado de alumno y el periodo actualiza la vista.
  root.onchange({ target: {
    hasAttribute: (n) => n === "data-ci-list-student", value: "id:s1" } });
  assert.match(root.innerHTML, /Alumno: Ana Ficticia/);
  assert.match(root.innerHTML, /<option value="id:s1" selected>/);
  root.onchange({ target: {
    hasAttribute: (n) => n === "data-ci-list-period", value: "curso" } });
  assert.match(root.innerHTML, /Curso escolar \(septiembre–junio\): curso escolar/);
  // Volver a todos juntos.
  root.onchange({ target: {
    hasAttribute: (n) => n === "data-ci-list-student", value: "todos" } });
  assert.match(root.innerHTML, /Alumno: Todos los alumnos/);

  // Pulsar el botón pide la confirmación en claro (B-28) y, si se
  // cancela, no se genera nada y queda dicho.
  root.handlers.click({ target: { closest: () => ({
    hasAttribute: (n) => n === "data-ci-list-pdf", getAttribute: () => null }) } });
  await flush();
  assert.deepEqual(confirmaciones, ["el PDF del listado de clases"]);
  assert.match(record.statusEls["[data-ci-list-pdf-status]"].textContent,
    /Exportación cancelada\. No se ha generado ningún PDF\./);
  assert.ok(toasts.some((m) => /Exportación cancelada/.test(m)));
  A.closeReport();
});

test("campo pagado: crear/editar clase ya permite marcar Cobrado Sí/No en app.js", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.ok(app.includes('["paid","Cobrado","select",0,["No","Sí"]]'),
    "el formulario de clase tiene el desplegable Cobrado No/Sí");
  const src = await readFile(new URL("../attendance.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(|(?<![\w.])prompt\s*\(/);
});
