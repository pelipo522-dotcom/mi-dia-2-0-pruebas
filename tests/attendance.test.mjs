import test from "node:test";
import assert from "node:assert/strict";

// attendance.js es un script clásico (IIFE) que expone window.MiDiaAttendance.
globalThis.window = globalThis.window || {};
await import("../attendance.js");
const { MiDiaAttendance } = globalThis.window;

// Datos totalmente ficticios, solo para probar las funciones puras.
const STUDENTS = [
  { id: "s1", title: "Ana Ficticia" },
  { id: "s2", title: "Bruno Inventado" },
  { id: "s3", title: "Carla Imaginaria" },
];

const LESSON_ANA = { id: "l1", title: "Ana Ficticia", date: "2026-12-10", time: "17:00", subject: "Matemáticas", status: "Programada" };
const LESSON_MULTI = { id: "l2", title: "Clase en grupo", date: "2026-12-09", time: "18:00", subject: "Inglés", status: "Programada", studentIds: ["s1", "s2"] };
const LESSON_FREE = { id: "l3", title: "Alumno sin ficha · Física", date: "2026-12-08", status: "Programada" };

const RECORDS = [
  { id: "a1", lessonId: "l1", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: "2026-12-10" },
  { id: "a2", lessonId: "l2", studentId: "s1", studentName: "Ana Ficticia", status: "Presente", date: "2026-12-09" },
  { id: "a3", lessonId: "l2", studentId: "s2", studentName: "Bruno Inventado", status: "Ausente", date: "2026-12-09" },
  { id: "a4", lessonId: "l3", studentId: "", studentName: "Alumno sin ficha · Física", status: "Presente", date: "2026-12-08" },
];

test("expone VERSION, mount y las funciones puras", () => {
  assert.equal(MiDiaAttendance.VERSION, 1);
  assert.equal(typeof MiDiaAttendance.mount, "function");
  assert.equal(typeof MiDiaAttendance.lessonStudents, "function");
  assert.equal(typeof MiDiaAttendance.upsertAttendance, "function");
  assert.equal(typeof MiDiaAttendance.removeAttendance, "function");
  assert.equal(typeof MiDiaAttendance.sortAttendance, "function");
  assert.equal(typeof MiDiaAttendance.attendanceSummary, "function");
  assert.ok(Object.isFrozen(MiDiaAttendance));
});

test("lessonStudents: una clase con el nombre del alumno devuelve ese alumno", () => {
  assert.deepEqual(MiDiaAttendance.lessonStudents(LESSON_ANA, STUDENTS), [{ id: "s1", name: "Ana Ficticia" }]);
});

test("lessonStudents: con studentIds devuelve varios alumnos", () => {
  assert.deepEqual(MiDiaAttendance.lessonStudents(LESSON_MULTI, STUDENTS), [
    { id: "s1", name: "Ana Ficticia" },
    { id: "s2", name: "Bruno Inventado" },
  ]);
});

test("lessonStudents: sin coincidencia usa el título de la clase como alumno", () => {
  assert.deepEqual(MiDiaAttendance.lessonStudents(LESSON_FREE, STUDENTS), [{ id: "", name: "Alumno sin ficha · Física" }]);
  assert.deepEqual(MiDiaAttendance.lessonStudents({}, STUDENTS), [{ id: "", name: "Clase sin nombre" }]);
  assert.deepEqual(MiDiaAttendance.lessonStudents(LESSON_ANA, []), [{ id: "", name: "Ana Ficticia" }]);
});

test("upsertAttendance: crear un registro nuevo y editar el mismo alumno en la misma clase", () => {
  const before = JSON.stringify(RECORDS);
  const created = MiDiaAttendance.upsertAttendance(RECORDS, {
    id: "a5", lessonId: "l1", studentId: "s2", studentName: "Bruno Inventado", status: "Ausente", date: "2026-12-10",
  });
  assert.equal(created.length, 5);
  assert.equal(created.find((r) => r.id === "a5").status, "Ausente");
  // Marcar a Ana como ausente en la misma clase sustituye su registro (a1), sin duplicar.
  const edited = MiDiaAttendance.upsertAttendance(created, {
    id: "a9", lessonId: "l1", studentId: "s1", studentName: "Ana Ficticia", status: "Ausente", date: "2026-12-10",
  });
  assert.equal(edited.length, 5);
  assert.equal(edited.filter((r) => r.lessonId === "l1" && r.studentId === "s1").length, 1);
  assert.equal(edited.find((r) => r.lessonId === "l1" && r.studentId === "s1").status, "Ausente");
  assert.equal(JSON.stringify(RECORDS), before);
});

test("upsertAttendance: rechaza registros sin id, clase, alumno o fecha", () => {
  assert.equal(MiDiaAttendance.upsertAttendance(RECORDS, { id: "", lessonId: "l1", studentId: "s1", studentName: "Ana", status: "Presente", date: "2026-12-10" }).length, 4);
  assert.equal(MiDiaAttendance.upsertAttendance(RECORDS, { id: "x", lessonId: "", studentId: "s1", studentName: "Ana", status: "Presente", date: "2026-12-10" }).length, 4);
  assert.equal(MiDiaAttendance.upsertAttendance(RECORDS, { id: "x", lessonId: "l1", studentId: "s1", studentName: "", status: "Presente", date: "2026-12-10" }).length, 4);
  assert.equal(MiDiaAttendance.upsertAttendance(RECORDS, { id: "x", lessonId: "l1", studentId: "s1", studentName: "Ana", status: "Presente", date: "" }).length, 4);
});

test("removeAttendance: borra solo el registro indicado y no modifica la lista", () => {
  const before = JSON.stringify(RECORDS);
  const next = MiDiaAttendance.removeAttendance(RECORDS, "a3");
  assert.equal(next.length, 3);
  assert.equal(next.find((r) => r.id === "a3"), undefined);
  assert.equal(MiDiaAttendance.removeAttendance(RECORDS, "no-existe").length, 4);
  assert.equal(JSON.stringify(RECORDS), before);
});

test("sortAttendance: por fecha descendente y luego por alumno", () => {
  const sorted = MiDiaAttendance.sortAttendance([RECORDS[3], RECORDS[1], RECORDS[0], RECORDS[2]]);
  assert.deepEqual(sorted.map((r) => r.id), ["a1", "a2", "a3", "a4"]);
});

test("attendanceSummary: presentes, ausencias y porcentaje por alumno", () => {
  const summary = MiDiaAttendance.attendanceSummary(RECORDS);
  assert.deepEqual(summary, [
    { studentId: "", studentName: "Alumno sin ficha · Física", present: 1, absent: 0, total: 1, percent: 100 },
    { studentId: "s1", studentName: "Ana Ficticia", present: 2, absent: 0, total: 2, percent: 100 },
    { studentId: "s2", studentName: "Bruno Inventado", present: 0, absent: 1, total: 1, percent: 0 },
  ]);
});

test("attendanceSummary: mezcla presentes y ausentes y ordena por nombre", () => {
  const summary = MiDiaAttendance.attendanceSummary([
    { id: "m1", lessonId: "l1", studentId: "s2", studentName: "Bruno Inventado", status: "Presente", date: "2026-12-10" },
    { id: "m2", lessonId: "l2", studentId: "s2", studentName: "Bruno Inventado", status: "Ausente", date: "2026-12-09" },
    { id: "m3", lessonId: "l3", studentId: "s2", studentName: "Bruno Inventado", status: "Presente", date: "2026-12-08" },
    { id: "m4", lessonId: "l1", studentId: "s1", studentName: "Ana Ficticia", status: "Sin pasar lista", date: "2026-12-10" },
  ]);
  assert.deepEqual(summary, [
    { studentId: "s2", studentName: "Bruno Inventado", present: 2, absent: 1, total: 3, percent: 67 },
  ]);
  assert.deepEqual(MiDiaAttendance.attendanceSummary([]), []);
});
