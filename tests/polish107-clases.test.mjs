/* Polish 107: coherencia del pendiente de cobro en el informe de clases.
   Una clase impartida sin precio y sin cobrar NO es pendiente de cobro:
   se declara aparte como «sin precio» (sinPrecioClases). Y el resumen
   de impartidas dice «con estado Pendiente de pago» (el estado de la
   clase), que no es lo mismo que el pendiente de cobro.
   Solo datos FICTICIOS. */
import test from "node:test";
import assert from "node:assert/strict";

// attendance.js es un script clásico (IIFE) que expone window.MiDiaAttendance.
globalThis.window = globalThis.window || {};
await import("../attendance.js");
const A = globalThis.window.MiDiaAttendance;

const STUDENTS = [
  { id: "s1", title: "Ana Ficticia", subject: "Matemáticas", schedule: "Lunes 17:00" },
  { id: "s2", title: "Bruno Inventado", subject: "Inglés", schedule: "Jueves 18:00" },
];
const HOY = "2026-12-19";
const informe = (lessons) =>
  A.classReport(lessons, { period: "mes", today: HOY, students: STUDENTS });

function planText(plan) {
  const parts = [plan.title, plan.periodLabel];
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
const pdfText = (model) =>
  planText(A.reportPdfPlan(model, { generatedAt: "19/12/2026, 05:34", chartsAvailable: false }));

test("caso exacto: Asistió sin precio y sin cobrar no es pendiente de cobro", () => {
  const r = informe([
    { id: "x1", title: "Ana Ficticia", date: "2026-12-10", time: "17:00", duration: "60", subject: "Matemáticas", amount: 0, status: "Asistió", paid: "No" },
  ]);
  assert.equal(r.totals.clases, 1);
  assert.equal(r.totals.asistidas, 1);
  assert.equal(r.totals.pendientesPago, 0); // ninguna con estado «Pendiente de pago»
  assert.equal(r.totals.pendiente, 0);
  assert.equal(r.totals.pendienteClases, 0);
  assert.equal(r.totals.sinPrecioClases, 1);
  // Por alumno y por materia dicen lo mismo que el total.
  assert.equal(r.porAlumno[0].pendiente, 0);
  assert.equal(r.porAlumno[0].pendienteClases, 0);
  assert.equal(r.porAlumno[0].sinPrecioClases, 1);
  assert.equal(r.porMateria[0].pendienteClases, 0);
  assert.equal(r.porMateria[0].sinPrecioClases, 1);

  // Textos del PDF (tarjetas y avisos compartidos con la vista):
  // nunca «1 clase por cobrar · 0,00 €» ni «pendientes de pago» a secas.
  const text = pdfText(r);
  assert.match(text, /Pendiente de cobro/);
  assert.match(text, /0 clases por cobrar · 1 clase sin precio \(no cuenta como pendiente\)/);
  assert.match(text, /1 asistidas · 0 con estado «Pendiente de pago» · 0 programadas/);
  assert.match(text, /Hay 1 clase sin precio impartida y sin cobrar: no cuenta como pendiente de cobro/);
  assert.match(text, /\(1 clase sin precio, no cuenta como pendiente de cobro\)/); // detalle por alumno
  assert.match(text, /Sin precio/); // columna en las tablas por alumno/materia
  assert.doesNotMatch(text, /1 clase por cobrar/);
  assert.doesNotMatch(text, /\d+ pendientes de pago/);
  assert.doesNotMatch(text, /undefined|NaN/);
});

test("caso exacto en la vista: tarjeta, aviso y detalle coherentes", () => {
  const now = new Date();
  const hoyIso = now.getFullYear() + "-" +
    String(now.getMonth() + 1).padStart(2, "0") + "-" +
    String(now.getDate()).padStart(2, "0");
  const root = { innerHTML: "", addEventListener() {}, classList: { add() {} } };
  A.mountReport(root, {
    lessons: [
      { id: "v1", title: "Ana Ficticia", date: hoyIso, time: "17:00", duration: "60", subject: "Matemáticas", amount: 0, status: "Asistió", paid: "No" },
    ],
    students: STUDENTS, attendance: [], open: true,
  });
  try {
    assert.match(root.innerHTML, /0 clases por cobrar · 1 clase sin precio \(no cuenta como pendiente\)/);
    assert.match(root.innerHTML, /1 asistidas · 0 con estado «Pendiente de pago»/);
    assert.match(root.innerHTML, /Hay 1 clase sin precio impartida y sin cobrar/);
    assert.match(root.innerHTML, /\(1 clase sin precio, no cuenta como pendiente de cobro\)/);
    assert.match(root.innerHTML, /Sin precio/); // columna de las tablas
    assert.doesNotMatch(root.innerHTML, /1 clase por cobrar/);
    assert.doesNotMatch(root.innerHTML, /\d+ pendientes de pago/);
    assert.doesNotMatch(root.innerHTML, /undefined|NaN/);
  } finally {
    A.closeReport();
  }
});

test("con precio y sin cobrar sí cuenta como pendiente (Asistió y estado Pendiente de pago)", () => {
  const r = informe([
    { id: "p1", title: "Ana Ficticia", date: "2026-12-02", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "No" },
    { id: "p2", title: "Ana Ficticia", date: "2026-12-03", duration: "60", subject: "Matemáticas", amount: 30, status: "Pendiente de pago", paid: "No" },
  ]);
  assert.equal(r.totals.pendiente, 50);
  assert.equal(r.totals.pendienteClases, 2);
  assert.equal(r.totals.sinPrecioClases, 0);
  assert.equal(r.totals.pendientesPago, 1); // solo la guardada con ese estado
  const text = pdfText(r);
  assert.match(text, /2 clases por cobrar/);
  assert.doesNotMatch(text, /sin precio \(no cuenta/);
});

test("cobrada no cuenta: ni pendiente ni sin precio, tenga precio o no", () => {
  const r = informe([
    { id: "c1", title: "Ana Ficticia", date: "2026-12-02", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "Sí" },
    { id: "c2", title: "Ana Ficticia", date: "2026-12-03", duration: "60", subject: "Matemáticas", amount: 0, status: "Asistió", paid: "Sí" },
    // Estado «Pendiente de pago» pero Cobrado «Sí»: tampoco es pendiente ni sin precio.
    { id: "c3", title: "Ana Ficticia", date: "2026-12-04", duration: "60", subject: "Matemáticas", amount: 0, status: "Pendiente de pago", paid: "Sí" },
  ]);
  assert.equal(r.totals.cobrado, 20);
  assert.equal(r.totals.pendiente, 0);
  assert.equal(r.totals.pendienteClases, 0);
  assert.equal(r.totals.sinPrecioClases, 0);
  assert.equal(r.totals.pendientesPago, 1); // el estado sigue contándose como estado
});

test("sin precio: importe ausente o no válido también es «sin precio», no pendiente", () => {
  const r = informe([
    { id: "s1x", title: "Ana Ficticia", date: "2026-12-02", duration: "60", subject: "Matemáticas", status: "Asistió", paid: "No" },
    { id: "s2x", title: "Ana Ficticia", date: "2026-12-03", duration: "60", subject: "Matemáticas", amount: "abc", status: "Pendiente de pago", paid: "" },
    // Programada y Cancelada sin precio no entran en ningún contador de cobro.
    { id: "s3x", title: "Ana Ficticia", date: "2026-12-04", duration: "60", subject: "Matemáticas", amount: 0, status: "Programada", paid: "No" },
    { id: "s4x", title: "Ana Ficticia", date: "2026-12-05", duration: "60", subject: "Matemáticas", amount: 0, status: "Cancelada", paid: "No" },
  ]);
  assert.equal(r.totals.clases, 2);
  assert.equal(r.totals.pendiente, 0);
  assert.equal(r.totals.pendienteClases, 0);
  assert.equal(r.totals.sinPrecioClases, 2);
  assert.equal(r.totals.pendientesPago, 1);
});

test("mezcla: pendiente, sin precio, cobrada y estados conviven sin contradecirse", () => {
  const r = informe([
    { id: "m1", title: "Ana Ficticia", date: "2026-12-02", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "No" },
    { id: "m2", title: "Ana Ficticia", date: "2026-12-03", duration: "60", subject: "Matemáticas", amount: 30, status: "Pendiente de pago", paid: "No" },
    { id: "m3", title: "Ana Ficticia", date: "2026-12-04", duration: "60", subject: "Matemáticas", amount: 0, status: "Asistió", paid: "No" },
    { id: "m4", title: "Ana Ficticia", date: "2026-12-05", duration: "60", subject: "Matemáticas", status: "Asistió", paid: "No" },
    { id: "m5", title: "Ana Ficticia", date: "2026-12-06", duration: "60", subject: "Matemáticas", amount: 15, status: "Asistió", paid: "Sí" },
    { id: "m6", title: "Ana Ficticia", date: "2026-12-07", duration: "60", subject: "Matemáticas", amount: 0, status: "Pendiente de pago", paid: "No" },
    { id: "m7", title: "Bruno Inventado", date: "2026-12-08", duration: "45", subject: "Inglés", amount: 0, status: "Asistió", paid: "No" },
  ]);
  assert.equal(r.totals.clases, 7);
  assert.equal(r.totals.asistidas, 5);
  assert.equal(r.totals.pendientesPago, 2); // m2 y m6, por estado
  assert.equal(r.totals.cobrado, 15);
  assert.equal(r.totals.pendiente, 50); // m1 + m2
  assert.equal(r.totals.pendienteClases, 2);
  assert.equal(r.totals.sinPrecioClases, 4); // m3, m4, m6, m7

  const por = Object.fromEntries(r.porAlumno.map((a) => [a.name, a]));
  assert.equal(por["Ana Ficticia"].pendienteClases, 2);
  assert.equal(por["Ana Ficticia"].sinPrecioClases, 3);
  assert.equal(por["Bruno Inventado"].pendiente, 0);
  assert.equal(por["Bruno Inventado"].pendienteClases, 0);
  assert.equal(por["Bruno Inventado"].sinPrecioClases, 1);
  const mat = Object.fromEntries(r.porMateria.map((m) => [m.name, m]));
  assert.equal(mat["Matemáticas"].sinPrecioClases, 3);
  assert.equal(mat["Inglés"].sinPrecioClases, 1);
  assert.equal(mat["Inglés"].pendienteClases, 0);

  const text = pdfText(r);
  assert.match(text, /2 clases por cobrar · 4 clases sin precio \(no cuentan como pendiente\)/);
  assert.match(text, /5 asistidas · 2 con estado «Pendiente de pago»/);
  assert.match(text, /Hay 4 clases sin precio impartidas y sin cobrar: no cuentan como pendiente de cobro/);
  // Detalle de Ana: pendiente y sin precio, cada uno con su nombre.
  assert.match(text, /\(2 clases por cobrar\); 3 clases sin precio, no cuentan como pendiente de cobro/);
  // Detalle de Bruno: solo sin precio, nada por cobrar.
  assert.match(text, /\(1 clase sin precio, no cuenta como pendiente de cobro\)/);
  assert.doesNotMatch(text, /\d+ pendientes de pago/);
  assert.doesNotMatch(text, /undefined|NaN/);
});

test("compatibilidad: classReport conserva los campos de siempre y añade sinPrecioClases", () => {
  const r = informe([
    { id: "k1", title: "Ana Ficticia", date: "2026-12-10", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "No" },
  ]);
  for (const k of ["clases", "asistidas", "pendientesPago", "programadas", "importe",
    "cobrado", "pendiente", "pendienteClases", "sinPrecioClases"]) {
    assert.ok(k in r.totals, "totals." + k);
    assert.ok(k in r.porAlumno[0], "porAlumno." + k);
    assert.ok(k in r.porMateria[0], "porMateria." + k);
  }
});
