/* Polish 107: la información por alumno conectada con la lista de
   clases del alumno (petición de Josemi: «En asistencia a clases,
   que la información por alumno esté conectado con la lista de
   clases del alumno»), en los tres sitios donde vive esa
   información: comparativa por alumno y características de cada
   alumno del informe (periodo del informe), detalle de «Alumnos» y
   resumen por alumno de Asistencia en clases (sin periodo: todas
   sus clases, declarado). La lista cuadra con la fila tocada
   (studentClasses comparte definiciones con classReport: impartida,
   cobrado, pendiente solo con importe > 0, sin precio aparte,
   cancelaciones sin duplicar, asignatura canónica), volver atrás
   conserva periodo/vista y tocar una clase abre su ficha
   (data-edit="lessons:id").
   Añadido de Josemi: una vez marcada presente o ausente, las
   opciones Presente/Ausente ya no se quedan junto a Editar/Eliminar:
   queda el estado como etiqueta y Editar/Eliminar; cambiar el
   estado se hace desde Editar.
   Solo datos FICTICIOS. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = globalThis.window || {};
await import("../attendance.js");
const A = globalThis.window.MiDiaAttendance;

const STUDENTS = [
  { id: "s1", title: "Ana Ficticia", subject: "Matemáticas", schedule: "Lunes 17:00" },
  { id: "s2", title: "Bruno Inventado", subject: "Inglés", schedule: "Jueves 18:00" },
  { id: "s3", title: "Carla Ejemplo", subject: "Lengua y Literatura", schedule: "Viernes 16:00" },
];
const HOY = "2026-12-19";
const OPTS = { period: "mes", today: HOY, students: STUDENTS };

/* Mezcla completa para Ana: cobrada, estado Pendiente de pago,
   compartida con Bruno, sin precio, programada, cancelada, una de
   noviembre (fuera del mes) y una sin fecha. Bruno: la compartida y
   una suya. Carla: solo en noviembre. */
const LESSONS = [
  { id: "a1", title: "Ana Ficticia", date: "2026-12-02", time: "17:00", duration: "60", subject: "Lengua y Literatura", amount: 20, status: "Asistió", paid: "Sí" },
  { id: "a2", title: "Ana Ficticia", date: "2026-12-03", time: "17:00", duration: "60", subject: "Matemáticas", amount: 30, status: "Pendiente de pago", paid: "No" },
  { id: "a3", title: "Ana y Bruno", studentIds: ["s1", "s2"], date: "2026-12-04", time: "18:00", duration: "90", subject: "Matemáticas", amount: 40, status: "Asistió", paid: "Sí" },
  { id: "a4", title: "Ana Ficticia", date: "2026-12-05", time: "17:00", duration: "60", subject: "Matemáticas", amount: 0, status: "Asistió", paid: "No" },
  { id: "a5", title: "Ana Ficticia", date: "2026-12-06", time: "17:00", duration: "60", subject: "Matemáticas", amount: 25, status: "Programada", paid: "No" },
  { id: "a6", title: "Ana Ficticia", date: "2026-12-07", time: "17:00", duration: "60", subject: "Matemáticas", amount: 25, status: "Cancelada", paid: "No" },
  { id: "a7", title: "Bruno Inventado", date: "2026-12-08", time: "18:00", duration: "45", subject: "Inglés", amount: 15, status: "Asistió", paid: "No" },
  { id: "a8", title: "Ana Ficticia", date: "2026-11-20", time: "17:00", duration: "60", subject: "Matemáticas", amount: 99, status: "Asistió", paid: "Sí" },
  { id: "a9", title: "Ana Ficticia", date: "", time: "17:00", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "No" },
  { id: "a10", title: "Carla Ejemplo", date: "2026-11-21", time: "16:00", duration: "60", subject: "Lengua y Literatura", amount: 25, status: "Asistió", paid: "Sí" },
];
const ATTENDANCE = [
  { id: "r1", lessonId: "a1", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: "2026-12-02" },
  { id: "r2", lessonId: "a3", studentId: "s1", studentName: "Ana Ficticia", status: "Ausente", date: "2026-12-04" },
  { id: "r3", lessonId: "a3", studentId: "s2", studentName: "Bruno Inventado", status: "Presente", date: "2026-12-04" },
  { id: "r4", lessonId: "a8", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: "2026-11-20" },
];
const model = A.classReport(LESSONS, { ...OPTS, attendance: ATTENDANCE });
const anaRow = model.porAlumno.find((a) => a.name === "Ana Ficticia");
const ana = A.studentClasses(LESSONS, { ...OPTS, attendance: ATTENDANCE, student: "id:s1" });

test("lista por alumno: solo sus clases del periodo, en orden cronológico y con todos los estados", () => {
  assert.equal(anaRow.key, "id:s1");
  assert.equal(anaRow.studentId, "s1");
  assert.deepEqual(ana.records.map((r) => r.lessonId), ["a1", "a2", "a3", "a4", "a5", "a6"]);
  assert.deepEqual(ana.records.map((r) => r.status),
    ["Asistió", "Pendiente de pago", "Asistió", "Asistió", "Programada", "Cancelada"]);
  // Fecha, hora, asignatura canónica, duración, pagado y precio en cada fila.
  const [a1, a2, a3, a4] = ana.records;
  assert.equal(a1.date, "2026-12-02");
  assert.equal(a1.time, "17:00");
  assert.equal(a1.materia, "Lengua y Literatura Castellana"); // canónica, sin tocar el registro
  assert.equal(LESSONS[0].subject, "Lengua y Literatura");
  assert.equal(a1.minutes, 60);
  assert.equal(a1.paid, "Sí");
  assert.equal(a1.amount, 20);
  assert.equal(a1.asistenciaLista, "Presente");
  assert.equal(a2.pendiente, 30); // pendiente de cobro con importe > 0
  assert.equal(a4.sinPrecio, true); // sin precio: no cuenta como pendiente
  assert.equal(a4.pendiente, 0);
  assert.equal(a3.compartida, true);
  assert.equal(a3.asistenciaLista, "Ausente");
  assert.equal(ana.period.start, model.period.start);
  assert.equal(ana.period.end, model.period.end);
  assert.equal(ana.summary.sinFecha, 1); // a9 declarada, fuera del periodo
});

test("la lista cuadra con la información por alumno que se tocó", () => {
  for (const k of ["clases", "asistidas", "pendientesPago", "programadas",
    "canceladasRegistradas", "previas", "cancelaciones", "horas", "minutos",
    "importe", "cobrado", "pendiente", "pendienteClases", "sinPrecioClases",
    "asistenciaPct", "materiaPrincipal", "horario", "primeraClase", "ultimaClase",
    "listaPresentes", "listaAusentes", "listaTotal", "listaPct"]) {
    assert.equal(ana.summary[k], anaRow[k], "cuadra: " + k);
  }
  assert.equal(ana.summary.clases, 4);
  assert.equal(ana.summary.asistidas, 3);
  assert.equal(ana.summary.horas, 4.5);
  assert.equal(ana.summary.cobrado, 60);
  assert.equal(ana.summary.pendiente, 30);
  assert.equal(ana.summary.sinPrecioClases, 1);
  // Y las filas suman lo mismo que el resumen del pie.
  const impartidas = ana.records.filter((r) => r.impartida);
  assert.equal(impartidas.length, ana.summary.clases);
  assert.equal(impartidas.reduce((s, r) => s + r.minutes, 0), ana.summary.minutos);
  assert.equal(impartidas.reduce((s, r) => s + r.amount, 0), ana.summary.importe);
  assert.equal(ana.records.reduce((s, r) => s + r.cobrado, 0), ana.summary.cobrado);
  assert.equal(ana.records.reduce((s, r) => s + r.pendiente, 0), ana.summary.pendiente);
});

test("clase compartida: aparece entera para cada alumno y solo para ellos", () => {
  const bruno = A.studentClasses(LESSONS, { ...OPTS, attendance: ATTENDANCE, student: "id:s2" });
  assert.deepEqual(bruno.records.map((r) => r.lessonId), ["a3", "a7"]);
  assert.equal(bruno.records[0].compartida, true);
  assert.equal(bruno.records[0].asistenciaLista, "Presente"); // su lista, no la de Ana
  const brunoRow = model.porAlumno.find((a) => a.name === "Bruno Inventado");
  assert.equal(bruno.summary.clases, brunoRow.clases);
  assert.equal(bruno.summary.importe, brunoRow.importe);
  assert.equal(bruno.summary.cobrado, brunoRow.cobrado);
  // La clase de Bruno a secas no está en la lista de Ana y viceversa.
  assert.ok(!ana.records.some((r) => r.lessonId === "a7"));
  assert.ok(!bruno.records.some((r) => r.lessonId === "a1"));
});

test("periodo respetado y vacío declarado", () => {
  // Carla solo tiene clase en noviembre: en diciembre, lista vacía declarada.
  const carlaMes = A.studentClasses(LESSONS, { ...OPTS, student: "id:s3" });
  assert.equal(carlaMes.empty, true);
  assert.deepEqual(carlaMes.records, []);
  assert.equal(carlaMes.summary.clases, 0);
  assert.equal(carlaMes.student.name, "Carla Ejemplo");
  // En «Todo» sí aparece, y la de noviembre de Ana también.
  const carlaTodo = A.studentClasses(LESSONS, { period: "todo", today: HOY, students: STUDENTS, student: "id:s3" });
  assert.deepEqual(carlaTodo.records.map((r) => r.lessonId), ["a10"]);
  const anaTodo = A.studentClasses(LESSONS, { period: "todo", today: HOY, students: STUDENTS, student: "id:s1" });
  assert.ok(anaTodo.records.some((r) => r.lessonId === "a8"));
  assert.ok(!anaTodo.records.some((r) => r.lessonId === "a9")); // sin fecha: fuera de todo periodo
  assert.equal(anaTodo.summary.sinFecha, 1);
  // Alumno desconocido: vacío declarado, nunca sustituido por todos.
  const nadie = A.studentClasses(LESSONS, { ...OPTS, student: "Alumno Inexistente" });
  assert.equal(nadie.empty, true);
  assert.equal(nadie.records.length, 0);
});

test("sin periodo (asistencia): todas sus clases, sin fecha al final y fuera de totales", () => {
  const todas = A.studentClasses(LESSONS, {
    all: true, students: STUDENTS, attendance: ATTENDANCE,
    student: { id: "s1", name: "Ana Ficticia" },
  });
  assert.equal(todas.period, null);
  assert.deepEqual(todas.records.map((r) => r.lessonId),
    ["a8", "a1", "a2", "a3", "a4", "a5", "a6", "a9"]);
  assert.equal(todas.summary.clases, 5); // a9 sin fecha no entra en totales
  assert.equal(todas.summary.sinFecha, 1);
  // Lista pasada cuadra con el resumen por alumno de asistencia.
  const resumen = A.attendanceSummary(ATTENDANCE).find((s) => s.studentId === "s1");
  assert.equal(todas.summary.listaPresentes, resumen.present);
  assert.equal(todas.summary.listaAusentes, resumen.absent);
  assert.equal(todas.summary.listaTotal, resumen.total);
  // El % del informe va con un decimal y el de la tarjeta entero.
  assert.equal(Math.round(todas.summary.listaPct), resumen.percent);
});

/* --- Vistas con raíz falsa --- */
function fakeRoot() {
  return {
    innerHTML: "",
    classList: { add() {} },
    scrollIntoView() {},
    addEventListener(type, fn) { this._click = fn; },
  };
}
function click(root, attrs) {
  const btn = {
    hasAttribute: (n) => n in attrs,
    getAttribute: (n) => attrs[n] ?? null,
  };
  root._click({ target: { closest: () => btn } });
}
const hoyIso = (() => {
  const n = new Date();
  return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" +
    String(n.getDate()).padStart(2, "0");
})();

test("informe: tocar el alumno en comparativa/características abre sus clases; volver conserva periodo", () => {
  const root = fakeRoot();
  A.mountReport(root, {
    lessons: [
      { id: "v1", title: "Ana Ficticia", date: hoyIso, time: "17:00", duration: "60", subject: "Lengua y Literatura", amount: 20, status: "Asistió", paid: "Sí" },
      { id: "v2", title: "Ana Ficticia", date: hoyIso, time: "18:00", duration: "60", subject: "Matemáticas", amount: 30, status: "Pendiente de pago", paid: "No" },
      { id: "v3", title: "Bruno Inventado", date: hoyIso, time: "19:00", duration: "45", subject: "Inglés", amount: 15, status: "Programada", paid: "No" },
    ],
    students: STUDENTS,
    attendance: [{ id: "vr1", lessonId: "v1", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: hoyIso }],
    open: true,
  });
  try {
    // Comparativa: nombre tocable; características: botón «Ver clases».
    assert.match(root.innerHTML, /Comparativa por alumno/);
    assert.ok(root.innerHTML.includes('data-ci-student="id:s1"'), "alumno tocable en la comparativa");
    assert.match(root.innerHTML, /Ver clases de Ana Ficticia en el periodo/);
    assert.match(root.innerHTML, /Toca el nombre de un alumno para ver la lista de sus clases/);

    click(root, { "data-ci-student": "id:s1" });
    assert.match(root.innerHTML, /Clases de Ana Ficticia/);
    assert.match(root.innerHTML, /Lengua y Literatura Castellana/);
    assert.match(root.innerHTML, /Pendiente de pago/);
    assert.match(root.innerHTML, /Lista pasada: ✓ Presente/);
    // Solo sus clases (Bruno solo puede salir en el selector del PDF
    // listado de la cabecera, no como fila de la lista).
    assert.doesNotMatch(root.innerHTML, /data-edit="lessons:v3"/);
    assert.doesNotMatch(root.innerHTML, /Inglés/);
    assert.match(root.innerHTML, /data-edit="lessons:v1"/); // tocar la clase abre su ficha
    assert.match(root.innerHTML, /data-edit="lessons:v2"/);
    assert.match(root.innerHTML, /data-edit="students:s1"/); // Abrir alumno, hermano
    assert.match(root.innerHTML, /Resumen de la lista: 2 clases impartidas \(1 asistidas y 1 con estado «Pendiente de pago»\)/);
    assert.match(root.innerHTML, /Volver al informe por alumno/);
    assert.match(root.innerHTML, /data-ci-period="mes" aria-pressed="true"/);

    // Volver: informe otra vez, mismo periodo.
    click(root, { "data-ci-student-back": "" });
    assert.match(root.innerHTML, /Comparativa por alumno/);
    assert.match(root.innerHTML, /data-ci-period="mes" aria-pressed="true"/);
    assert.doesNotMatch(root.innerHTML, /data-ci-student-back/);

    // Desde el detalle de «Alumnos»: el nombre abre sus clases y
    // volver regresa a la lista de alumnos, con Abrir alumno intacto.
    click(root, { "data-ci-detail": "alumnos" });
    assert.match(root.innerHTML, /Alumnos: 2/);
    assert.ok(root.innerHTML.includes('data-ci-student="id:s1"'));
    assert.match(root.innerHTML, /Abrir alumno/);
    click(root, { "data-ci-student": "id:s2" });
    assert.match(root.innerHTML, /Clases de Bruno Inventado/);
    assert.match(root.innerHTML, /Programada/);
    assert.match(root.innerHTML, /Volver a la lista de alumnos/);
    click(root, { "data-ci-student-back": "" });
    assert.match(root.innerHTML, /Alumnos: 2/);
    assert.match(root.innerHTML, /data-ci-period="mes" aria-pressed="true"/);
    click(root, { "data-ci-detail-back": "" });
    assert.match(root.innerHTML, /Resumen del periodo/);

    // Alumno sin clases en el periodo: vacío declarado, con volver.
    click(root, { "data-ci-student": "id:s3" });
    assert.match(root.innerHTML, /Sin clases de Carla Ejemplo en este periodo/);
    assert.match(root.innerHTML, /Resumen de la lista: 0 clases impartidas/);
    click(root, { "data-ci-student-back": "" });
    assert.match(root.innerHTML, /Comparativa por alumno/);

    // Cambiar de periodo desde la lista del alumno vuelve al resumen
    // del nuevo periodo (mismo patrón que el detalle de cifras).
    click(root, { "data-ci-student": "id:s1" });
    assert.match(root.innerHTML, /Clases de Ana Ficticia/);
    click(root, { "data-ci-period": "todo" });
    assert.match(root.innerHTML, /Resumen del periodo/);
    assert.match(root.innerHTML, /data-ci-period="todo" aria-pressed="true"/);
    assert.doesNotMatch(root.innerHTML, /data-ci-student-back/);
    click(root, { "data-ci-period": "mes" }); // restaurar para otros tests
  } finally {
    A.closeReport();
  }
});

test("asistencia: resumen por alumno tocable abre todas sus clases y volver regresa al resumen", () => {
  const root = fakeRoot();
  A.mount(root, {
    items: [
      { id: "r1", lessonId: "v1", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: hoyIso },
    ],
    lessons: [
      { id: "v1", title: "Ana Ficticia", date: hoyIso, time: "17:00", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "Sí" },
      { id: "v0", title: "Ana Ficticia", date: "2020-01-15", time: "17:00", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "Sí" },
      { id: "v3", title: "Bruno Inventado", date: hoyIso, time: "19:00", duration: "45", subject: "Inglés", amount: 15, status: "Programada", paid: "No" },
    ],
    students: STUDENTS,
  });
  assert.match(root.innerHTML, /Resumen por alumno/);
  assert.ok(root.innerHTML.includes("data-at-student-classes"), "alumno tocable en el resumen");
  assert.ok(root.innerHTML.includes('data-at-student-id="s1"'));
  assert.match(root.innerHTML, /Ver clases ›/);
  assert.match(root.innerHTML, /esta vista no tiene periodo/);

  click(root, { "data-at-student-classes": "", "data-at-student-id": "s1", "data-at-student-name": "Ana Ficticia" });
  assert.match(root.innerHTML, /Clases de Ana Ficticia/);
  assert.match(root.innerHTML, /Todas sus clases registradas/);
  assert.ok(root.innerHTML.includes('data-edit="lessons:v0"'), "también las antiguas: sin periodo");
  assert.ok(root.innerHTML.includes('data-edit="lessons:v1"'));
  assert.doesNotMatch(root.innerHTML, /Bruno Inventado/);
  assert.match(root.innerHTML, /Lista pasada: ✓ Presente/);
  assert.match(root.innerHTML, /Resumen de la lista: 2 clases impartidas/);
  assert.match(root.innerHTML, /Volver al resumen por alumno/);

  click(root, { "data-at-student-back": "" });
  assert.match(root.innerHTML, /Resumen por alumno/);
  assert.doesNotMatch(root.innerHTML, /data-at-student-back/);
});

test("marcada presente/ausente: sin botones Presente/Ausente, estado + Editar/Eliminar; Editar despliega el cambio", async () => {
  const root = fakeRoot();
  const lesson = { id: "m1", title: "Ana Ficticia", date: hoyIso, time: "17:00", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "Sí" };
  const tick = () => new Promise((r) => setTimeout(r, 0));

  // Sin marcar: ofrece ambas opciones, sin Editar/Eliminar.
  A.mount(root, { items: [], lessons: [lesson], students: STUDENTS });
  assert.match(root.innerHTML, /Sin pasar lista/);
  assert.match(root.innerHTML, /data-at-status="Presente">Presente<\/button>/);
  assert.match(root.innerHTML, /data-at-status="Ausente">Ausente<\/button>/);
  assert.doesNotMatch(root.innerHTML, /data-at-edit-attendance/);
  assert.doesNotMatch(root.innerHTML, /data-at-delete/);

  // Marcada presente: estado como etiqueta, Editar/Eliminar y
  // ningún botón Presente/Ausente.
  A.mount(root, {
    items: [{ id: "mr1", lessonId: "m1", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: hoyIso }],
    lessons: [lesson], students: STUDENTS,
  });
  assert.match(root.innerHTML, /✓ Presente/);
  assert.doesNotMatch(root.innerHTML, />Presente<\/button>/);
  assert.doesNotMatch(root.innerHTML, />Ausente<\/button>/);
  assert.doesNotMatch(root.innerHTML, /data-at-mark/);
  assert.match(root.innerHTML, /data-at-edit-attendance="m1"[^>]*>Editar<\/button>/);
  assert.match(root.innerHTML, /data-at-delete="mr1"[^>]*>Eliminar<\/button>/);
  // Añadir otro alumno va plegado: tampoco deja Presente/Ausente a la vista.
  assert.match(root.innerHTML, /data-at-add-open="m1"[^>]*>＋ Añadir alumno a esta clase<\/button>/);
  click(root, { "data-at-add-open": "m1" });
  assert.match(root.innerHTML, /data-at-add-select="m1"/);
  assert.match(root.innerHTML, /data-at-add="m1" data-at-status="Presente">Presente<\/button>/);
  click(root, { "data-at-add-cancel": "" });
  assert.doesNotMatch(root.innerHTML, />Presente<\/button>/);
  assert.doesNotMatch(root.innerHTML, /data-at-add-select/);

  // Editar despliega Presente/Ausente (+ Cancelar) solo para cambiar.
  click(root, { "data-at-edit-attendance": "m1", "data-at-student": "s1", "data-at-name": "Ana Ficticia" });
  assert.match(root.innerHTML, /data-at-status="Presente">Presente<\/button>/);
  assert.match(root.innerHTML, /data-at-status="Ausente">Ausente<\/button>/);
  assert.match(root.innerHTML, /data-at-cancel-edit[^>]*>Cancelar<\/button>/);
  // Cancelar vuelve a estado + Editar/Eliminar.
  click(root, { "data-at-cancel-edit": "" });
  assert.doesNotMatch(root.innerHTML, /data-at-mark/);
  assert.match(root.innerHTML, />Editar<\/button>/);

  // Cambiar a ausente desde Editar: marcada ausente, otra vez limpio.
  click(root, { "data-at-edit-attendance": "m1", "data-at-student": "s1", "data-at-name": "Ana Ficticia" });
  click(root, { "data-at-mark": "m1", "data-at-student": "s1", "data-at-name": "Ana Ficticia", "data-at-status": "Ausente" });
  await tick();
  assert.match(root.innerHTML, /✕ Ausente/);
  assert.doesNotMatch(root.innerHTML, />Presente<\/button>/);
  assert.doesNotMatch(root.innerHTML, />Ausente<\/button>/);
  assert.doesNotMatch(root.innerHTML, /data-at-mark/);
  assert.match(root.innerHTML, />Editar<\/button>/);
  assert.match(root.innerHTML, />Eliminar<\/button>/);

  // Marcada ausente desde el principio: igual de limpio.
  A.mount(root, {
    items: [{ id: "mr2", lessonId: "m1", studentId: "s1", studentName: "Ana Ficticia", status: "Ausente", date: hoyIso }],
    lessons: [lesson], students: STUDENTS,
  });
  assert.match(root.innerHTML, /✕ Ausente/);
  assert.doesNotMatch(root.innerHTML, /data-at-mark/);
  assert.match(root.innerHTML, />Editar<\/button>/);
  assert.match(root.innerHTML, />Eliminar<\/button>/);
});

test("objetivos táctiles ≥44 px y sin diálogos nativos", () => {
  const src = readFileSync(new URL("../attendance.js", import.meta.url), "utf8");
  for (const sel of [".clases-inf-student-btn", ".clases-inf-student-open-btn", ".clases-inf-student-row-btn"]) {
    const linea = src.split("\n").find((l) => l.includes(sel + "{"));
    assert.ok(linea, sel + " tiene estilo");
    assert.match(linea, /min-height:44px/, sel + " ≥44px");
  }
  // Tarjeta del resumen por alumno: button.stat-card--link (styles.css).
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(css, /button\.stat-card--link\{[^}]*min-height:44px/);
  // Botones de asistencia (Presente/Ausente/Editar/Eliminar/volver):
  // min-height en línea en el propio attendance.js.
  for (const attr of ["data-at-mark", "data-at-edit-attendance", "data-at-delete", "data-at-student-back"]) {
    const linea = src.split("\n").find((l) => l.includes(attr) && l.includes("<button"));
    assert.ok(linea && linea.includes("min-height:44px"), attr + " ≥44px");
  }
  assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(|(?<![\w.])prompt\s*\(/); // deps.confirm es el diálogo propio
});
