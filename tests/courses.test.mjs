import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/* courses.js es un script clásico, no un módulo ES: se carga en un
   window global y se lee su exportación window.MiDiaCourses. */
globalThis.window = globalThis.window || {};
await import("../courses.js");
const { MiDiaCourses } = globalThis.window;

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

/* Datos ficticios de ejemplo, sin datos personales reales. */
const TODAY = "2026-12-10";
const cursoFuturo = {
  id: "crs-ejemplo-1", title: "Curso ficticio de inglés B2", provider: "Academia Ejemplo",
  startDate: "2027-01-12", endDate: "2027-06-15", examDate: "2027-06-20",
  certificate: true, status: ""
};
const cursoEnCurso = {
  id: "crs-ejemplo-2", title: "Curso ficticio de cocina", provider: "Escuela Ejemplo",
  startDate: "2026-11-03", endDate: "2027-02-27", examDate: "2027-02-20",
  certificate: false, status: ""
};
const cursoTerminado = {
  id: "crs-ejemplo-3", title: "Curso ficticio de fotografía", provider: "Taller Ejemplo",
  startDate: "2026-01-13", endDate: "2026-05-29", examDate: "2026-05-30",
  certificate: true, status: ""
};

test("expone el contrato de integración: VERSION 1, mount, courseStatus y daysUntilExam", () => {
  assert.equal(MiDiaCourses.VERSION, 1);
  assert.equal(typeof MiDiaCourses.mount, "function");
  assert.equal(typeof MiDiaCourses.courseStatus, "function");
  assert.equal(typeof MiDiaCourses.daysUntilExam, "function");
});

test("courseStatus respeta el estado puesto a mano aunque no coincida con las fechas", () => {
  assert.equal(MiDiaCourses.courseStatus({ ...cursoFuturo, status: "Terminado" }, TODAY), "Terminado");
  assert.equal(MiDiaCourses.courseStatus({ ...cursoTerminado, status: "En curso" }, TODAY), "En curso");
  assert.equal(MiDiaCourses.courseStatus({ ...cursoEnCurso, status: "Pendiente" }, TODAY), "Pendiente");
});

test("courseStatus deriva Pendiente antes del inicio", () => {
  assert.equal(MiDiaCourses.courseStatus(cursoFuturo, TODAY), "Pendiente");
  assert.equal(MiDiaCourses.courseStatus({ title: "Sin fechas", status: "" }, TODAY), "Pendiente");
  assert.equal(MiDiaCourses.courseStatus({ title: "Solo inicio futuro", startDate: "2027-03-01", status: "" }, TODAY), "Pendiente");
});

test("courseStatus deriva En curso entre el inicio y el fin", () => {
  assert.equal(MiDiaCourses.courseStatus(cursoEnCurso, TODAY), "En curso");
  assert.equal(MiDiaCourses.courseStatus({ title: "Solo inicio pasado", startDate: "2026-12-01", status: "" }, TODAY), "En curso");
  assert.equal(MiDiaCourses.courseStatus({ title: "Solo fin futuro", endDate: "2027-01-31", status: "" }, TODAY), "En curso");
  assert.equal(MiDiaCourses.courseStatus({ ...cursoEnCurso, startDate: "2026-12-10", endDate: "2026-12-10" }, TODAY), "En curso");
});

test("courseStatus deriva Terminado cuando ya pasó la fecha de fin", () => {
  assert.equal(MiDiaCourses.courseStatus(cursoTerminado, TODAY), "Terminado");
  assert.equal(MiDiaCourses.courseStatus({ title: "Solo fin pasado", endDate: "2026-11-30", status: "" }, TODAY), "Terminado");
});

test("courseStatus ignora un estado no válido y deriva por fechas", () => {
  assert.equal(MiDiaCourses.courseStatus({ ...cursoFuturo, status: "Empezado" }, TODAY), "Pendiente");
  assert.equal(MiDiaCourses.courseStatus(null, TODAY), "Pendiente");
});

test("daysUntilExam cuenta los días que faltan, 0 si es hoy y negativo si ya pasó", () => {
  assert.equal(MiDiaCourses.daysUntilExam(cursoFuturo, TODAY), 192);
  assert.equal(MiDiaCourses.daysUntilExam(cursoEnCurso, TODAY), 72);
  assert.equal(MiDiaCourses.daysUntilExam(cursoTerminado, TODAY), -194);
  assert.equal(MiDiaCourses.daysUntilExam({ examDate: "2026-12-10" }, TODAY), 0);
  assert.equal(MiDiaCourses.daysUntilExam({ examDate: "2026-12-11" }, TODAY), 1);
  assert.equal(MiDiaCourses.daysUntilExam({ examDate: "2026-12-09" }, TODAY), -1);
});

test("daysUntilExam devuelve null sin fecha de examen o con fecha no válida", () => {
  assert.equal(MiDiaCourses.daysUntilExam({ title: "Sin examen" }, TODAY), null);
  assert.equal(MiDiaCourses.daysUntilExam({ examDate: "" }, TODAY), null);
  assert.equal(MiDiaCourses.daysUntilExam({ examDate: "no-es-una-fecha" }, TODAY), null);
  assert.equal(MiDiaCourses.daysUntilExam({ examDate: "2026-13-40" }, TODAY), null);
  assert.equal(MiDiaCourses.daysUntilExam(null, TODAY), null);
});

test("el módulo no usa confirm() nativo ni hace fetch a ningún servidor", async () => {
  const src = await read("courses.js");
  assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(src, /window\.confirm/);
  assert.doesNotMatch(src, /fetch\s*\(/);
  assert.doesNotMatch(src, /XMLHttpRequest/);
});

test("el módulo declara que todo es local (LOPD) y usa la confirmación propia de la app", async () => {
  const src = await read("courses.js");
  assert.match(src, /LOPD/);
  assert.match(src, /api\.confirm/);
  assert.match(src, /api\.toast/);
  assert.match(src, /"use strict"/);
});
