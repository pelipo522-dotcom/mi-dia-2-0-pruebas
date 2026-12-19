/* Polish 107: cifras tocables del «Resumen del periodo» del informe
   de clases. Cada cifra abre la lista de registros que la componen
   (reportDetail) con la misma definición que classReport: si la
   cifra dice N, la lista tiene N registros o declara su base
   (medias y porcentajes). Incluye sin precio y cancelaciones, el
   detalle vacío declarado, volver al resumen conservando el periodo
   y la unificación «Lengua y Literatura» = «Lengua y Literatura
   Castellana» al agrupar por asignatura (sin tocar registros).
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

/* Mezcla completa: cobrada, pendiente, sin precio, estado Pendiente
   de pago, programada, cancelada registrada, marca ya registrada,
   marca previa, clase con dos alumnos, sin duración, sin fecha y
   una fuera del periodo. */
const LESSONS = [
  { id: "a1", title: "Ana Ficticia", date: "2026-12-02", time: "17:00", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "Sí" },
  { id: "a2", title: "Ana Ficticia", date: "2026-12-03", time: "17:00", duration: "60", subject: "Matemáticas", amount: 30, status: "Pendiente de pago", paid: "No" },
  { id: "a3", title: "Ana Ficticia", date: "2026-12-04", time: "17:00", duration: "60", subject: "Matemáticas", amount: 0, status: "Asistió", paid: "No" },
  { id: "a4", title: "Bruno Inventado", date: "2026-12-05", time: "18:00", duration: "45", subject: "Inglés", amount: 15, status: "Asistió", paid: "No" },
  { id: "a5", title: "Bruno Inventado", date: "2026-12-06", time: "18:00", duration: "", subject: "Inglés", amount: 10, status: "Asistió", paid: "Sí" },
  { id: "a6", title: "Ana y Bruno", studentIds: ["s1", "s2"], date: "2026-12-07", time: "17:00", duration: "90", subject: "Matemáticas", amount: 40, status: "Asistió", paid: "Sí" },
  { id: "a7", title: "Carla Ejemplo", date: "2026-12-08", time: "16:00", duration: "60", subject: "Lengua y Literatura", amount: 25, status: "Programada", paid: "No" },
  { id: "a8", title: "Carla Ejemplo", date: "2026-12-09", time: "16:00", duration: "60", subject: "Lengua y Literatura Castellana", amount: 25, status: "Cancelada", paid: "No" },
  { id: "a9", title: "Carla Ejemplo", date: "2026-12-10", time: "16:00", duration: "60", subject: "Lengua y Literatura", amount: 25, status: "Asistió", paid: "Sí", prevCancelled: "Sí" },
  { id: "a10", title: "Bruno Inventado", date: "2026-12-11", time: "18:00", duration: "60", subject: "Inglés", amount: 18, status: "Asistió", paid: "No", prevCancelled: "Sí" },
  { id: "a11", title: "Ana Ficticia", date: "", time: "17:00", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "No" },
  { id: "a12", title: "Ana Ficticia", date: "2026-11-20", time: "17:00", duration: "60", subject: "Matemáticas", amount: 99, status: "Asistió", paid: "Sí" },
  { id: "a13", title: "Carla Ejemplo", date: "2026-12-12", time: "16:00", duration: "30", subject: "LENGUA  Y   LITERATURA CASTELLANA", amount: "", status: "Pendiente de pago", paid: "" },
];
const model = A.classReport(LESSONS, OPTS);
const t = model.totals;
const detail = (key, lessons = LESSONS, opts = OPTS) => A.reportDetail(lessons, opts, key);
const ids = (d) => d.records.map((r) => r.lessonId);

test("modelo de partida: cifras conocidas de la mezcla ficticia", () => {
  assert.equal(t.clases, 9);
  assert.equal(t.asistidas, 7);
  assert.equal(t.pendientesPago, 2);
  assert.equal(t.programadas, 1);
  assert.equal(t.horas, 7.75);
  assert.equal(t.duracionMediaMin, 58);
  assert.equal(t.importe, 158);
  assert.equal(t.cobrado, 95);
  assert.equal(t.pendiente, 63);
  assert.equal(t.pendienteClases, 3);
  assert.equal(t.sinPrecioClases, 2);
  assert.equal(t.alumnos, 3);
  assert.equal(t.materias, 3); // Matemáticas, Inglés y Lengua y Literatura Castellana unificada
  assert.equal(t.sinFecha, 1);
  assert.equal(t.sinDuracion, 1);
  assert.deepEqual(
    { ...t.cancelaciones },
    { registradas: 1, marcasPrevias: 2, previas: 1, yaRegistradas: 1, total: 2, tasaPct: 18.2 }
  );
  assert.equal(t.asistenciaPct, 81.8);
});

test("cada cifra de conteo: la lista tiene tantos registros como dice la cifra", () => {
  const casos = [
    ["impartidas", t.clases, ["a1", "a2", "a3", "a4", "a5", "a6", "a9", "a10", "a13"]],
    ["asistidas", t.asistidas, ["a1", "a3", "a4", "a5", "a6", "a9", "a10"]],
    ["estadoPendientePago", t.pendientesPago, ["a2", "a13"]],
    ["programadas", t.programadas, ["a7"]],
    ["sinPrecio", t.sinPrecioClases, ["a3", "a13"]],
    ["cancelaciones", t.cancelaciones.total, ["a8", "a10"]],
    ["canceladasRegistradas", t.cancelaciones.registradas, ["a8"]],
    ["previas", t.cancelaciones.previas, ["a10"]],
    ["yaRegistradas", t.cancelaciones.yaRegistradas, ["a9"]],
    ["alumnos", t.alumnos, null],
    ["materias", t.materias, null],
    ["sinFecha", t.sinFecha, ["a11"]],
    ["sinDuracion", t.sinDuracion, ["a5"]],
  ];
  for (const [key, cifra, expectedIds] of casos) {
    const d = detail(key);
    assert.equal(d.value, cifra, key + ": valor");
    assert.equal(d.records.length, cifra, key + ": nº de registros = cifra");
    assert.equal(d.sums.count, cifra, key + ": sums.count");
    if (expectedIds) assert.deepEqual(ids(d), expectedIds, key + ": registros y orden por fecha");
    assert.ok(d.note.length > 10, key + ": nota que declara la definición");
    assert.equal(d.period.start, model.period.start, key + ": mismo periodo");
    assert.equal(d.period.end, model.period.end, key + ": mismo periodo");
  }
});

test("cada cifra de suma: la lista suma exactamente la cifra", () => {
  const horas = detail("horas");
  assert.equal(horas.value, t.horas);
  assert.equal(horas.sums.horas, t.horas);
  assert.equal(horas.sums.minutos, t.minutos);
  assert.equal(horas.records.length, t.clases); // incluye la sin duración, declarada a 0

  const cobrado = detail("cobrado");
  assert.equal(cobrado.value, t.cobrado);
  assert.equal(cobrado.sums.importe, t.cobrado);
  assert.deepEqual(ids(cobrado), ["a1", "a5", "a6", "a9"]);

  const importe = detail("importeTotal");
  assert.equal(importe.value, t.importe);
  assert.equal(importe.sums.importe, t.importe);
  assert.equal(importe.records.length, t.clases);

  const pendiente = detail("pendienteCobro");
  assert.equal(pendiente.value, t.pendiente);
  assert.equal(pendiente.sums.importe, t.pendiente);
  assert.equal(pendiente.records.length, t.pendienteClases);
  assert.deepEqual(ids(pendiente), ["a2", "a4", "a10"]);
  // Sin precio nunca aparece en pendiente, y viceversa.
  assert.ok(!ids(pendiente).includes("a3") && !ids(pendiente).includes("a13"));
  assert.ok(!ids(detail("sinPrecio")).includes("a2"));
});

test("medias y porcentajes: la lista es su base declarada y cuadra la fórmula", () => {
  const dur = detail("duracionMedia");
  assert.equal(dur.value, t.duracionMediaMin);
  assert.equal(dur.records.length, 8); // impartidas con duración (sin a5)
  assert.equal(Math.round(dur.sums.minutos / dur.records.length), t.duracionMediaMin);

  const medio = detail("importeMedio");
  assert.equal(medio.value, t.importeMedio);
  assert.equal(medio.records.length, t.clases);
  assert.equal(Math.round((medio.sums.importe / medio.records.length) * 100) / 100, t.importeMedio);

  const precio = detail("precioHora");
  assert.equal(precio.value, t.precioHora);
  assert.equal(Math.round((precio.sums.importe / precio.sums.horas) * 100) / 100, t.precioHora);

  const asistencia = detail("asistencia");
  assert.equal(asistencia.value, t.asistenciaPct);
  assert.equal(asistencia.records.length, t.clases + t.cancelaciones.total);
  assert.equal(asistencia.sums.clases, t.clases);
  assert.equal(asistencia.sums.cancelaciones, t.cancelaciones.total);
  assert.match(asistencia.note, /Base del porcentaje/);

  const tasa = detail("tasaCancelacion");
  assert.equal(tasa.value, t.cancelaciones.tasaPct);
  assert.equal(tasa.records.length, t.clases + t.cancelaciones.total);

  for (const [key, media, campo] of [
    ["mediaSemanaClases", model.medias[0], "clases"],
    ["mediaMesClases", model.medias[1], "clases"],
    ["mediaMesImporte", model.medias[1], "importe"],
  ]) {
    const d = detail(key);
    assert.equal(d.value, media[campo], key);
    assert.equal(d.records.length, t.clases, key + ": base = impartidas");
    assert.equal(d.base.unidades, media.unidades, key + ": unidades");
    assert.match(d.note, /Base de la media/);
  }
  // Filas de la tabla de medias: base mixta y totales que cuadran.
  for (const m of model.medias) {
    const d = detail("media:" + m.id);
    assert.equal(d.value, m.clases, "media:" + m.id);
    assert.equal(d.sums.clases, t.clases);
    assert.equal(d.sums.cancelaciones, t.cancelaciones.total);
    assert.equal(d.sums.importe, t.importe);
    assert.equal(d.sums.cobrado, t.cobrado);
    assert.equal(d.sums.horas, t.horas);
  }
});

test("alumnos y materias: agregados cuadran con las comparativas del modelo", () => {
  const alumnos = detail("alumnos");
  assert.deepEqual(
    alumnos.records.map((r) => [r.alumno, r.clases, r.amount]),
    model.porAlumno.map((a) => [a.name, a.clases, a.importe])
  );
  // La clase con dos alumnos cuenta para cada uno: 10 > 9 impartidas, declarado.
  assert.equal(alumnos.sums.clases, 10);
  assert.match(alumnos.note, /cuenta entera para cada uno/);
  assert.ok(alumnos.records.every((r) => r.studentId), "cada alumno enlaza con su ficha");

  const materias = detail("materias");
  assert.deepEqual(
    materias.records.map((r) => [r.materia, r.clases, r.amount]),
    model.porMateria.map((m) => [m.name, m.clases, m.importe])
  );
  assert.equal(materias.sums.clases, t.clases);
  assert.equal(materias.sums.importe, t.importe);
});

test("unificación Lengua y Literatura: suma junta, nombre canónico, registros intactos", () => {
  const antes = JSON.stringify(LESSONS);
  const por = Object.fromEntries(model.porMateria.map((m) => [m.name, m]));
  assert.ok(!("Lengua y Literatura" in por), "la variante corta no aparece como asignatura aparte");
  const lengua = por["Lengua y Literatura Castellana"];
  assert.ok(lengua, "existe la asignatura canónica");
  assert.equal(lengua.clases, 2); // a9 (corta) + a13 (canónica en mayúsculas y espacios)
  assert.equal(lengua.importe, 25);
  assert.equal(lengua.programadas, 1); // a7, variante corta
  assert.equal(lengua.cancelaciones, 1); // a8, canónica
  assert.equal(lengua.sinPrecioClases, 1); // a13
  // Asignatura principal de Carla también unificada.
  const carla = model.porAlumno.find((a) => a.name === "Carla Ejemplo");
  assert.equal(carla.materiaPrincipal, "Lengua y Literatura Castellana");
  // Detalle de materias y filas de clase muestran el nombre canónico.
  assert.ok(detail("materias").records.some((r) => r.materia === "Lengua y Literatura Castellana"));
  assert.ok(detail("impartidas").records
    .filter((r) => ["a9", "a13"].includes(r.lessonId))
    .every((r) => r.materia === "Lengua y Literatura Castellana"));
  // PDF: una sola fila canónica en la comparativa por asignatura.
  const plan = A.reportPdfPlan(model, { generatedAt: "19/12/2026", chartsAvailable: false });
  const filas = plan.pages.flat().filter((b) => b.type === "table").flatMap((b) => b.rows);
  assert.equal(filas.filter((f) => f[0] === "Lengua y Literatura Castellana").length, 1);
  assert.equal(filas.filter((f) => f[0] === "Lengua y Literatura").length, 0);
  // Los registros guardados no se han tocado.
  assert.equal(JSON.stringify(LESSONS), antes);
  assert.equal(LESSONS.find((l) => l.id === "a9").subject, "Lengua y Literatura");

  // Insensible a mayúsculas, acentos y espacios; sin unificar de más.
  assert.equal(A.canonicalSubject("  lengua   y  literatura "), "Lengua y Literatura Castellana");
  assert.equal(A.canonicalSubject("Lengua y Literatura Castellána"), "Lengua y Literatura Castellana");
  assert.equal(A.canonicalSubject("LENGUA Y LITERATURA CASTELLANA"), "Lengua y Literatura Castellana");
  assert.equal(A.canonicalSubject("Lengua"), "Lengua");
  assert.equal(A.canonicalSubject("Literatura"), "Literatura");
  assert.equal(A.canonicalSubject("Lengua Castellana"), "Lengua Castellana");
  assert.equal(A.canonicalSubject("Matemáticas"), "Matemáticas");
});

test("detalle vacío declarado: sin registros, cifra a cero y nota", () => {
  const soloCobrada = [
    { id: "e1", title: "Ana Ficticia", date: "2026-12-02", duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "Sí" },
  ];
  for (const key of ["pendienteCobro", "sinPrecio", "programadas", "cancelaciones", "previas", "yaRegistradas", "sinFecha", "sinDuracion"]) {
    const d = detail(key, soloCobrada);
    assert.equal(d.records.length, 0, key);
    assert.equal(d.value, 0, key);
    assert.ok(d.note.length > 10, key + ": nota presente, nunca pantalla muerta");
  }
  const vacio = detail("impartidas", []);
  assert.equal(vacio.records.length, 0);
  assert.equal(vacio.value, 0);
});

/* --- Vista: tocar cifra, volver conservando periodo, cambio de periodo --- */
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

test("vista: cada tarjeta y subcifra es tocable y abre su lista; volver conserva el periodo", () => {
  const root = fakeRoot();
  A.mountReport(root, {
    lessons: [
      { id: "v1", title: "Ana Ficticia", date: hoyIso, time: "17:00", duration: "60", subject: "Lengua y Literatura", amount: 0, status: "Asistió", paid: "No" },
      { id: "v2", title: "Bruno Inventado", date: hoyIso, time: "18:00", duration: "60", subject: "Lengua y Literatura Castellana", amount: 20, status: "Asistió", paid: "No" },
    ],
    students: STUDENTS, attendance: [], open: true,
  });
  try {
    // Todas las claves del resumen (tarjetas + subcifras + medias) están en la vista.
    for (const key of A.REPORT_DETAIL_KEYS) {
      if (key === "sinFecha" || key === "sinDuracion") continue; // solo con aviso
      assert.ok(root.innerHTML.includes(`data-ci-detail="${key}"`), "tocable: " + key);
    }
    for (const id of ["semana", "mes", "trimestre", "cuatrimestre", "semestre", "ano"])
      assert.ok(root.innerHTML.includes(`data-ci-detail="media:${id}"`), "media tocable: " + id);
    assert.match(root.innerHTML, /Toca una cifra para ver la lista de registros/);
    // Gráfico/tabla por asignatura unificados en la vista.
    assert.match(root.innerHTML, /Lengua y Literatura Castellana/);
    assert.doesNotMatch(root.innerHTML, />Lengua y Literatura</);

    // Tocar «sin precio» abre su lista con la clase y acceso a su ficha.
    click(root, { "data-ci-detail": "sinPrecio" });
    assert.match(root.innerHTML, /Clases sin precio: 1/);
    assert.match(root.innerHTML, /Ana Ficticia/);
    assert.match(root.innerHTML, /Sin precio \(no cuenta como pendiente\)/);
    assert.match(root.innerHTML, /data-edit="lessons:v1"/);
    assert.match(root.innerHTML, /Volver al resumen/);
    assert.match(root.innerHTML, /Total de la lista: 1 registro/);
    // El periodo sigue presente (chips) dentro del detalle.
    assert.match(root.innerHTML, /data-ci-period="mes" aria-pressed="true"/);

    // Volver: resumen otra vez, mismo periodo elegido.
    click(root, { "data-ci-detail-back": "" });
    assert.match(root.innerHTML, /Resumen del periodo/);
    assert.match(root.innerHTML, /data-ci-period="mes" aria-pressed="true"/);
    assert.doesNotMatch(root.innerHTML, /data-ci-detail-back/);

    // Detalle vacío declarado en la vista (no hay cancelaciones).
    click(root, { "data-ci-detail": "cancelaciones" });
    assert.match(root.innerHTML, /Sin registros en este periodo/);
    assert.match(root.innerHTML, /Volver al resumen/);

    // Cambiar de periodo cierra el detalle y vuelve al resumen.
    click(root, { "data-ci-period": "todo" });
    assert.match(root.innerHTML, /Resumen del periodo/);
    assert.doesNotMatch(root.innerHTML, /data-ci-detail-back/);
    assert.match(root.innerHTML, /data-ci-period="todo" aria-pressed="true"/);
    click(root, { "data-ci-period": "mes" }); // restaurar para otros tests
  } finally {
    A.closeReport();
  }
});

test("objetivos táctiles ≥44 px y sin diálogos nativos en el detalle", () => {
  const src = readFileSync(new URL("../attendance.js", import.meta.url), "utf8");
  for (const sel of [".clases-inf-sub-btn", ".clases-inf-detail-back", ".clases-inf-detail-open", ".clases-inf-media-btn"]) {
    const linea = src.split("\n").find((l) => l.includes(sel + "{"));
    assert.ok(linea, sel + " tiene estilo");
    assert.match(linea, /min-height:44px/, sel + " ≥44px");
  }
  const statBtn = src.split("\n").find((l) => l.includes(".clases-inf-stat-btn{"));
  assert.match(statBtn, /min-height:64px/);
  assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(|(?<![\w.])prompt\s*\(/); // deps.confirm es el diálogo propio
});
