import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// attendance.js es un script clásico (IIFE) que expone window.MiDiaAttendance,
// incluido el Informe completo de clases (punto 10).
globalThis.window = globalThis.window || {};
await import("../attendance.js");
const A = globalThis.window.MiDiaAttendance;

// Datos totalmente ficticios, solo para probar el modelo puro.
const STUDENTS = [
  { id: "s1", title: "Ana Ficticia", subject: "Matemáticas", schedule: "Lunes y miércoles 17:00", rate: "20" },
  { id: "s2", title: "Bruno Inventado", subject: "Inglés", schedule: "Jueves 18:00", rate: "15" },
];

// Diciembre de 2026, «hoy» = sábado 2026-12-19.
const LESSONS = [
  { id: "l1", title: "Ana Ficticia", date: "2026-12-02", time: "17:00", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" },
  { id: "l2", title: "Bruno Inventado", date: "2026-12-03", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Cancelada", paid: "No" },
  { id: "l3", title: "Ana Ficticia", date: "2026-12-05", time: "17:00", duration: "60", subject: "Lengua Castellana", amount: "20", status: "Cancelada", paid: "No" },
  { id: "l4", title: "Ana Ficticia", date: "2026-12-09", time: "17:00", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "No" },
  // La clase anterior de Bruno fue cancelada y ya está registrada (l2):
  // la marca no debe duplicar la cancelación.
  { id: "l5", title: "Bruno Inventado", date: "2026-12-10", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Asistió", paid: "Sí", prevCancelled: "Sí" },
  // Ana tuvo una clase impartida (l4) después de la cancelada (l3), así
  // que esta marca se refiere a otra cancelación no registrada.
  { id: "l6", title: "Ana Ficticia", date: "2026-12-12", time: "17:00", duration: "60", subject: "Lengua Castellana", amount: "20", status: "Asistió", paid: "Sí", prevCancelled: "Sí" },
  { id: "l7", title: "Ana Ficticia", date: "2026-12-16", time: "17:00", duration: "90", subject: "Matemáticas", amount: "30", status: "Pendiente de pago", paid: "No", prevCancelled: "Sí" },
  { id: "l8", title: "Bruno Inventado", date: "2026-12-17", time: "18:00", duration: "45", subject: "Inglés", amount: "15", status: "Programada", paid: "No" },
];
const ATTENDANCE = [
  { id: "a1", lessonId: "l1", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: "2026-12-02" },
  { id: "a2", lessonId: "l4", studentId: "s1", studentName: "Ana Ficticia", status: "Ausente", date: "2026-12-09" },
];
const HOY = "2026-12-19";
const informeMes = () => A.classReport(LESSONS, { period: "mes", today: HOY, students: STUDENTS, attendance: ATTENDANCE });

test("expone la API del informe sin romper la de asistencia", () => {
  assert.equal(A.VERSION, 1);
  assert.equal(typeof A.mount, "function");
  assert.equal(typeof A.classReport, "function");
  assert.equal(typeof A.reportRange, "function");
  assert.equal(typeof A.cancellationEvents, "function");
  assert.equal(typeof A.mountReport, "function");
  assert.equal(typeof A.openReport, "function");
  assert.equal(typeof A.closeReport, "function");
  assert.deepEqual(A.REPORT_PERIODS.map((p) => p.id), ["4s", "mes", "trimestre", "cuatrimestre", "semestre", "ano", "todo"]);
});

test("reportRange: últimas 4 semanas y periodos naturales hasta hoy", () => {
  assert.deepEqual(A.reportRange("4s", HOY, LESSONS), { id: "4s", label: "Últimas 4 semanas", start: "2026-11-22", end: HOY, days: 28 });
  assert.equal(A.reportRange("mes", HOY, LESSONS).start, "2026-12-01");
  assert.equal(A.reportRange("mes", HOY, LESSONS).days, 19);
  assert.equal(A.reportRange("trimestre", HOY, LESSONS).start, "2026-10-01");
  assert.equal(A.reportRange("cuatrimestre", HOY, LESSONS).start, "2026-09-01");
  assert.equal(A.reportRange("semestre", HOY, LESSONS).start, "2026-07-01");
  assert.equal(A.reportRange("ano", HOY, LESSONS).start, "2026-01-01");
  const todo = A.reportRange("todo", HOY, LESSONS);
  assert.equal(todo.start, "2026-12-02");
  assert.equal(todo.end, HOY);
  // Cuatrimestre natural en mayo: mayo-agosto.
  assert.equal(A.reportRange("cuatrimestre", "2026-05-10", []).start, "2026-05-01");
  assert.equal(A.reportRange("trimestre", "2026-05-10", []).start, "2026-04-01");
  assert.equal(A.reportRange("semestre", "2026-05-10", []).start, "2026-01-01");
  // Periodo desconocido: cae a «Este mes», nunca a un rango roto.
  assert.equal(A.reportRange("inventado", HOY, LESSONS).id, "mes");
});

test("totales del mes: impartidas, horas, cobrado y pendiente", () => {
  const r = informeMes();
  assert.equal(r.empty, false);
  assert.equal(r.totals.clasesRegistradas, 8);
  assert.equal(r.totals.clases, 5); // Asistió x4 + Pendiente de pago x1
  assert.equal(r.totals.asistidas, 4);
  assert.equal(r.totals.pendientesPago, 1);
  assert.equal(r.totals.programadas, 1);
  assert.equal(r.totals.horas, 5.25);
  assert.equal(r.totals.importe, 105);
  assert.equal(r.totals.cobrado, 55);
  assert.equal(r.totals.pendiente, 50);
  assert.equal(r.totals.pendienteClases, 2);
  assert.equal(r.totals.alumnos, 2);
  assert.equal(r.totals.materias, 3);
  assert.equal(r.totals.asistenciaPct, 55.6); // 5 / (5 + 4 cancelaciones)
  assert.deepEqual(r.porEstado, [
    { label: "Asistió", value: 4 },
    { label: "Pendiente de pago", value: 1 },
    { label: "Programada", value: 1 },
    { label: "Cancelada", value: 2 },
  ]);
});

test("cancelaciones: estado + clase anterior señalada, sin duplicar", () => {
  const r = informeMes();
  assert.deepEqual(r.totals.cancelaciones, {
    registradas: 2,
    marcasPrevias: 3,
    previas: 2,
    yaRegistradas: 1, // la de Bruno ya era la clase l2 «Cancelada»
    total: 4,
    tasaPct: 44.4,
  });
  const canc = A.cancellationEvents(LESSONS, STUDENTS);
  assert.equal(canc.registradas, 2);
  assert.equal(canc.marcasPrevias, 3);
  assert.equal(canc.previas, 2);
  assert.equal(canc.yaRegistradas, 1);
  assert.deepEqual(
    canc.events.map((e) => [e.date, e.alumno, e.origen]),
    [
      ["2026-12-03", "Bruno Inventado", "estado"],
      ["2026-12-05", "Ana Ficticia", "estado"],
      ["2026-12-12", "Ana Ficticia", "previa"],
      ["2026-12-16", "Ana Ficticia", "previa"],
    ],
  );
});

test("cancellationEvents: marca en la primera clase y dos marcas con una sola cancelada", () => {
  const primera = A.cancellationEvents([
    { id: "x1", title: "Ana Ficticia", date: "2026-01-10", subject: "Matemáticas", status: "Asistió", prevCancelled: "Sí" },
  ], STUDENTS);
  assert.equal(primera.previas, 1);
  assert.equal(primera.yaRegistradas, 0);

  const dos = A.cancellationEvents([
    { id: "x1", title: "Ana Ficticia", date: "2026-01-03", subject: "Matemáticas", status: "Cancelada" },
    { id: "x2", title: "Ana Ficticia", date: "2026-01-10", subject: "Matemáticas", status: "Programada", prevCancelled: "Sí" },
    { id: "x3", title: "Ana Ficticia", date: "2026-01-17", subject: "Matemáticas", status: "Asistió", prevCancelled: "Sí" },
  ], STUDENTS);
  // Una marca absorbe la cancelada registrada; la otra suma una previa.
  assert.equal(dos.registradas, 1);
  assert.equal(dos.yaRegistradas, 1);
  assert.equal(dos.previas, 1);
  assert.equal(dos.events.length, 2);

  // prevCancelled «No» o ausente no cuenta nada.
  const no = A.cancellationEvents([
    { id: "x1", title: "Ana Ficticia", date: "2026-01-10", status: "Asistió", prevCancelled: "No" },
    { id: "x2", title: "Ana Ficticia", date: "2026-01-17", status: "Asistió" },
  ], STUDENTS);
  assert.equal(no.events.length, 0);
  assert.equal(no.marcasPrevias, 0);
});

test("medias por semana/mes/trimestre/cuatrimestre/semestre/año", () => {
  const r = informeMes(); // 19 días, 5 clases, 5,25 h, 105 €
  const por = Object.fromEntries(r.medias.map((m) => [m.id, m]));
  assert.deepEqual(r.medias.map((m) => m.id), ["semana", "mes", "trimestre", "cuatrimestre", "semestre", "ano"]);
  assert.equal(por.semana.clases, 1.84); // 5 * 7 / 19
  assert.equal(por.semana.extrapolada, false);
  assert.equal(por.mes.clases, 8.01); // 5 * (365,25/12) / 19
  assert.equal(por.mes.importe, 168.21); // 105 * (365,25/12) / 19
  assert.equal(por.mes.extrapolada, true); // 19 días < un mes medio
  assert.equal(por.trimestre.clases, 24.03);
  assert.equal(por.cuatrimestre.clases, 32.04);
  assert.equal(por.semestre.clases, 48.06); // 5 * (365,25/2) / 19
  assert.equal(por.ano.clases, 96.12);
  assert.equal(por.ano.horas, 100.92); // 5,25 * 365,25 / 19
  assert.equal(por.semana.horas, 1.93);
});

test("comparativa por alumno con sus características", () => {
  const r = informeMes();
  assert.deepEqual(r.porAlumno.map((a) => a.name), ["Ana Ficticia", "Bruno Inventado"]);
  const [ana, bruno] = r.porAlumno;
  assert.equal(ana.clases, 4);
  assert.equal(ana.horas, 4.5);
  assert.equal(ana.importe, 90);
  assert.equal(ana.cobrado, 40);
  assert.equal(ana.pendiente, 50);
  assert.equal(ana.asistenciaPct, 57.1); // 4 / (4 + 3)
  assert.equal(ana.cancelaciones, 3);
  assert.equal(ana.canceladasRegistradas, 1);
  assert.equal(ana.previas, 2);
  assert.equal(ana.clasesSemana, 1.47);
  assert.equal(ana.clasesMes, 6.41);
  assert.equal(ana.materiaPrincipal, "Matemáticas");
  assert.equal(ana.horario, "Lunes y miércoles 17:00");
  assert.equal(ana.duracionMediaMin, 68); // (60+60+60+90)/4 = 67,5
  assert.equal(ana.importeMedio, 22.5);
  assert.equal(ana.primeraClase, "2026-12-02");
  assert.equal(ana.ultimaClase, "2026-12-16");
  assert.equal(ana.listaPct, 50); // 1 presente, 1 ausencia en la lista pasada
  assert.equal(bruno.clases, 1);
  assert.equal(bruno.programadas, 1);
  assert.equal(bruno.asistenciaPct, 50);
  assert.equal(bruno.cancelaciones, 1);
  assert.equal(bruno.previas, 0); // su marca ya estaba registrada
  assert.equal(bruno.listaPct, null); // sin lista pasada
});

test("comparativa por materia", () => {
  const r = informeMes();
  const por = Object.fromEntries(r.porMateria.map((m) => [m.name, m]));
  assert.equal(por["Matemáticas"].clases, 3);
  assert.equal(por["Matemáticas"].importe, 70);
  assert.equal(por["Matemáticas"].horas, 3.5);
  assert.equal(por["Matemáticas"].cancelaciones, 1); // previa de l7
  assert.equal(por["Matemáticas"].asistenciaPct, 75);
  assert.equal(por["Lengua Castellana"].clases, 1);
  assert.equal(por["Lengua Castellana"].cancelaciones, 2); // l3 + previa de l6
  assert.equal(por["Lengua Castellana"].asistenciaPct, 33.3);
  assert.equal(por["Inglés"].clases, 1);
  assert.equal(por["Inglés"].alumnos, 1);
  assert.equal(por["Inglés"].cancelaciones, 1);
  // Ordenada por clases descendente.
  assert.equal(r.porMateria[0].name, "Matemáticas");
});

test("evolución semanal con semanas a cero incluidas", () => {
  const r = informeMes();
  assert.equal(r.evolucion.granularity, "semana");
  assert.deepEqual(r.evolucion.labels, ["30 nov", "7 dic", "14 dic"]); // lunes
  assert.deepEqual(r.evolucion.clases, [1, 3, 1]);
  assert.deepEqual(r.evolucion.cancelaciones, [2, 1, 1]);
  assert.deepEqual(r.evolucion.importe, [20, 55, 30]);
});

test("periodo vacío: ceros honestos y empty, sin inventar datos", () => {
  const noviembre = [
    { id: "n1", title: "Ana Ficticia", date: "2026-11-10", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" },
  ];
  const r = A.classReport(noviembre, { period: "mes", today: HOY, students: STUDENTS });
  assert.equal(r.empty, true);
  assert.equal(r.hasLessons, true);
  assert.equal(r.totals.clases, 0);
  assert.equal(r.totals.importe, 0);
  assert.equal(r.totals.asistenciaPct, null);
  assert.deepEqual(r.porAlumno, []);
  assert.ok(r.medias.every((m) => m.clases === 0 && m.importe === 0));
  assert.ok(r.evolucion.clases.every((v) => v === 0));

  const sinNada = A.classReport([], { period: "todo", today: HOY });
  assert.equal(sinNada.empty, true);
  assert.equal(sinNada.hasLessons, false);
  assert.equal(sinNada.totals.cancelaciones.total, 0);
});

test("todo el historial: evolución por mes y rango desde la primera clase", () => {
  const year = [
    { id: "y1", title: "Ana Ficticia", date: "2026-01-15", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" },
    { id: "y2", title: "Ana Ficticia", date: "2026-03-15", duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" },
  ];
  const r = A.classReport(year, { period: "todo", today: HOY, students: STUDENTS });
  assert.equal(r.period.start, "2026-01-15");
  assert.equal(r.period.end, HOY);
  assert.equal(r.evolucion.granularity, "mes");
  assert.equal(r.evolucion.labels.length, 12);
  assert.equal(r.evolucion.clases[0], 1); // enero
  assert.equal(r.evolucion.clases[1], 0); // febrero a cero, visible
  assert.equal(r.evolucion.clases[2], 1); // marzo
});

test("importes pendientes y criterio de cobrado igual que la página de Clases", () => {
  const r = A.classReport([
    { id: "p1", title: "Ana Ficticia", date: "2026-12-02", duration: "60", subject: "Matemáticas", amount: "20,50", status: "Pendiente de pago", paid: "No" },
    { id: "p2", title: "Ana Ficticia", date: "2026-12-03", duration: "60", subject: "Matemáticas", amount: 10, status: "Asistió", paid: "No" },
    // Estado «Pendiente de pago» pero cobrado «Sí»: la página de Clases
    // no lo cuenta ni como cobrado ni como pendiente; el informe tampoco.
    { id: "p3", title: "Ana Ficticia", date: "2026-12-04", duration: "60", subject: "Matemáticas", amount: "99", status: "Pendiente de pago", paid: "Sí" },
    { id: "p4", title: "Ana Ficticia", date: "2026-12-05", duration: "60", subject: "Matemáticas", amount: "30", status: "Programada", paid: "Sí" },
  ], { period: "mes", today: HOY, students: STUDENTS });
  assert.equal(r.totals.clases, 3);
  assert.equal(r.totals.importe, 129.5); // la programada no suma importe
  assert.equal(r.totals.cobrado, 0);
  assert.equal(r.totals.pendiente, 30.5);
  assert.equal(r.totals.pendienteClases, 2);
});

test("datos imperfectos: sin fecha, sin duración, sin asignatura, importe raro", () => {
  const r = A.classReport([
    { id: "d1", title: "Ana Ficticia", date: "", duration: "60", amount: "20", status: "Asistió", paid: "Sí" },
    { id: "d2", title: "Ana Ficticia", date: "2026-02-31", duration: "60", amount: "20", status: "Asistió", paid: "Sí" },
    { id: "d3", title: "Ana Ficticia", date: "2026-12-02", duration: "", amount: "abc", status: "Asistió", paid: "Sí" },
  ], { period: "mes", today: HOY, students: STUDENTS });
  assert.equal(r.totals.sinFecha, 2);
  assert.equal(r.totals.clases, 1);
  assert.equal(r.totals.sinDuracion, 1);
  assert.equal(r.totals.horas, 0);
  assert.equal(r.totals.importe, 0);
  assert.equal(r.porMateria[0].name, "Sin asignatura");
});

test("clase con varios alumnos cuenta entera para cada uno, sin duplicar totales", () => {
  const r = A.classReport([
    { id: "g1", title: "Clase en grupo", date: "2026-12-02", duration: "60", subject: "Inglés", amount: "30", status: "Asistió", paid: "Sí", studentIds: ["s1", "s2"] },
  ], { period: "mes", today: HOY, students: STUDENTS });
  assert.equal(r.totals.clases, 1);
  assert.equal(r.totals.importe, 30);
  assert.equal(r.porAlumno.length, 2);
  assert.ok(r.porAlumno.every((a) => a.clases === 1 && a.importe === 30));
  assert.equal(r.porMateria[0].alumnos, 2);
});

test("classReport no modifica las clases recibidas", () => {
  const before = JSON.stringify(LESSONS);
  informeMes();
  A.cancellationEvents(LESSONS, STUDENTS);
  assert.equal(JSON.stringify(LESSONS), before);
});

test("mountReport: entrada cerrada, apertura con tablas y vuelta", () => {
  const root = { innerHTML: "", addEventListener() {}, classList: { add() {} } };
  A.mountReport(root, { lessons: LESSONS, students: STUDENTS, attendance: ATTENDANCE });
  assert.match(root.innerHTML, /Informe de clases/);
  assert.match(root.innerHTML, /Ver informe de clases/);
  assert.equal(A.openReport(), true);
  assert.match(root.innerHTML, /Comparativa por alumno/);
  assert.match(root.innerHTML, /Comparativa por asignatura/);
  assert.match(root.innerHTML, /Medias por periodo/);
  assert.match(root.innerHTML, /Cancelaciones sin duplicar/);
  assert.match(root.innerHTML, /Volver a Clases/);
  assert.match(root.innerHTML, /Ana Ficticia/);
  assert.equal(A.closeReport(), true);
  assert.match(root.innerHTML, /Ver informe de clases/);
});

test("mountReport sin clases dice qué falta, nunca pantalla vacía", () => {
  const root = { innerHTML: "", addEventListener() {}, classList: { add() {} } };
  A.mountReport(root, { lessons: [], students: [], attendance: [], open: true });
  assert.match(root.innerHTML, /Sin clases en este periodo/);
  assert.match(root.innerHTML, /Todavía no hay clases registradas/);
  A.closeReport();
});

test("con la API de gráficos de reports.js dibuja barras, línea y anillos", () => {
  const calls = [];
  const record = (name) => () => { calls.push(name); };
  globalThis.window.MiDiaReports = {
    charts: {
      palette: ["#c96f4a", "#7d9b76", "#d9a441"],
      drawBarChart: record("bar"),
      drawLineChart: record("line"),
      drawDonutChart: record("donut"),
      drawPieChart: record("pie"),
    },
  };
  try {
    const root = {
      innerHTML: "",
      addEventListener() {},
      classList: { add() {} },
      querySelectorAll() {
        return [...this.innerHTML.matchAll(/data-ci-chart="(\w+)"/g)].map((m) => ({
          getAttribute: () => m[1],
          clientWidth: 358,
          style: {},
          parentElement: { clientWidth: 358 },
          getContext: () => ({ setTransform() {} }),
        }));
      },
    };
    A.mountReport(root, { lessons: LESSONS, students: STUDENTS, attendance: ATTENDANCE, open: true });
    assert.ok(calls.includes("bar"), "barras: " + calls.join(","));
    assert.ok(calls.includes("line"), "línea: " + calls.join(","));
    assert.ok(calls.includes("donut"), "anillo: " + calls.join(","));
    assert.doesNotMatch(root.innerHTML, /undefined|NaN/);
    A.closeReport();
  } finally {
    delete globalThis.window.MiDiaReports;
  }
});

test("el módulo no usa diálogos nativos ni red", async () => {
  const src = await readFile(new URL("../attendance.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(src, /(?<![\w.])prompt\s*\(/);
  assert.doesNotMatch(src, /(?<![\w.])alert\s*\(/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.match(src, /prevCancelled/);
  assert.match(src, /clases-inf-/);
});
