/* Auditoría 4 (test.110) — informe de clases a escala (E-2):
   detalle, lista del alumno, tabla de alumnos y características
   paginados con «Mostrar más» y contador, y PDF acotado a 30
   páginas declarado antes de generar y dentro del propio PDF.
   Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = globalThis.window || {};
await import("../attendance.js");
const A = globalThis.window.MiDiaAttendance;
const src = readFileSync(new URL("../attendance.js", import.meta.url), "utf8");

const hoyIso = (() => {
  const n = new Date();
  return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" +
    String(n.getDate()).padStart(2, "0");
})();

function fakeRoot() {
  return {
    innerHTML: "",
    classList: { add() {} },
    scrollIntoView() {},
    addEventListener(type, fn) { this._click = fn; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}
function click(root, attrs) {
  const btn = {
    hasAttribute: (n) => n in attrs,
    getAttribute: (n) => attrs[n] ?? null,
  };
  root._click({ target: { closest: () => btn } });
}
const count = (html, needle) => html.split(needle).length - 1;

/* 150 alumnos ficticios con una clase cada uno este mes y una
   alumna con 120 clases: detalle/tabla/características grandes. */
function bigData() {
  const students = [];
  const lessons = [];
  for (let i = 1; i <= 150; i++) {
    students.push({ id: "s" + i, title: "Alumno Ficticio " + i, subject: "Matemáticas" });
    lessons.push({ id: "l" + i, title: "Alumno Ficticio " + i, date: hoyIso, time: "17:00",
      duration: "60", subject: "Matemáticas", amount: 20, status: "Asistió", paid: "Sí" });
  }
  students.push({ id: "sana", title: "Ana Intensiva Ficticia", subject: "Lengua" });
  for (let i = 1; i <= 120; i++) {
    lessons.push({ id: "a" + i, title: "Ana Intensiva Ficticia", date: hoyIso, time: "18:00",
      duration: "60", subject: "Lengua y Literatura", amount: 25, status: "Asistió", paid: "Sí" });
  }
  return { students, lessons };
}

test("tabla de alumnos y características paginan con contador y «Mostrar más»", () => {
  const { students, lessons } = bigData();
  const root = fakeRoot();
  A.mountReport(root, { lessons, students, attendance: [], open: true });
  // Comparativa: 100 de 151 alumnos; características: 50 de 151.
  assert.match(root.innerHTML, /Mostrando 100 de 151 alumnos/);
  assert.match(root.innerHTML, /data-ci-more="alumno-table"/);
  assert.match(root.innerHTML, /Mostrando 50 de 151 alumnos/);
  assert.match(root.innerHTML, /data-ci-more="alumno-cards"/);
  assert.equal(count(root.innerHTML, "clases-inf-alumno\""), 50);
  // Los totales del resumen son del total, no de la tanda visible.
  assert.match(root.innerHTML, /270/); // 150 + 120 clases impartidas

  click(root, { "data-ci-more": "alumno-table" });
  assert.match(root.innerHTML, /Mostrando 151 de 151 alumnos/);
  assert.doesNotMatch(root.innerHTML, /data-ci-more="alumno-table"/);

  click(root, { "data-ci-more": "alumno-cards" });
  assert.match(root.innerHTML, /Mostrando 100 de 151 alumnos/);
  assert.equal(count(root.innerHTML, "clases-inf-alumno\""), 100);
});

test("detalle de una cifra pagina de 50 en 50 y el pie suma el total", () => {
  const { students, lessons } = bigData();
  const root = fakeRoot();
  A.mountReport(root, { lessons, students, attendance: [], open: true });
  click(root, { "data-ci-detail": "impartidas" });
  assert.equal(count(root.innerHTML, "clases-inf-detail-row"), 50);
  assert.match(root.innerHTML, /Mostrando 50 de 270 registros/);
  assert.match(root.innerHTML, /Mostrar más \(220 restantes\)/);

  click(root, { "data-ci-more": "detail" });
  assert.equal(count(root.innerHTML, "clases-inf-detail-row"), 100);
  assert.match(root.innerHTML, /Mostrando 100 de 270 registros/);
  // El total de la lista no depende de la tanda visible.
  assert.match(root.innerHTML, /Total de la lista: 270 registros/);
});

test("lista de clases de un alumno pagina y conserva el resumen completo", () => {
  const { students, lessons } = bigData();
  const root = fakeRoot();
  A.mountReport(root, { lessons, students, attendance: [], open: true });
  click(root, { "data-ci-student": "id:sana" });
  assert.match(root.innerHTML, /Clases de Ana Intensiva Ficticia/);
  assert.equal(count(root.innerHTML, "clases-inf-detail-row"), 50);
  assert.match(root.innerHTML, /Mostrando 50 de 120 clases/);
  assert.match(root.innerHTML, /120 clases impartidas/);

  click(root, { "data-ci-more": "student" });
  click(root, { "data-ci-more": "student" });
  assert.equal(count(root.innerHTML, "clases-inf-detail-row"), 120);
  assert.match(root.innerHTML, /Mostrando 120 de 120 clases/);
  assert.doesNotMatch(root.innerHTML, /data-ci-more="student"/);
});

test("reportPdfPlan acota a 30 páginas y lo declara en la primera", () => {
  const lessons = [];
  for (let i = 1; i <= 400; i++) {
    lessons.push({ id: "m" + i, title: "Alumno Ficticio " + i, date: hoyIso,
      duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" });
  }
  const model = A.classReport(lessons, { period: "mes", today: hoyIso });
  const full = A.reportPdfPlan(model, { generatedAt: "hoy", chartsAvailable: false });
  assert.ok(full.pageCount > 30, "el plan completo supera 30: " + full.pageCount);
  assert.equal(full.truncated, false);

  const capped = A.reportPdfPlan(model, {
    generatedAt: "hoy", chartsAvailable: false, maxPages: A.REPORT_PDF_MAX_PAGES,
  });
  assert.equal(capped.pageCount, 30);
  assert.equal(capped.truncated, true);
  assert.ok(capped.fullPageCount > 30);
  const firstPageText = JSON.stringify(capped.pages[0]);
  assert.match(firstPageText, /Informe acotado a 30 páginas/);
  assert.match(firstPageText, /solo las primeras 30 páginas/);
  assert.match(firstPageText, /periodo más corto/);
  assert.match(capped.truncationNote, /resumen son las del periodo completo/);
});

test("buildReportPdf sin allowTruncated sigue lanzando error visible con salida", async () => {
  const lessons = [];
  for (let i = 1; i <= 400; i++) {
    lessons.push({ id: "m" + i, title: "Alumno Ficticio " + i, date: hoyIso,
      duration: "60", subject: "Matemáticas", amount: "20", status: "Asistió", paid: "Sí" });
  }
  await assert.rejects(
    () => A.buildReportPdf({ lessons, period: "mes", today: hoyIso }),
    /demasiado largo para un PDF \(\d+ páginas; el máximo es 30\).*periodo más corto/s);
});

test("exportReportPdf declara el tamaño antes de generar y ofrece acotar", () => {
  // Sin confirmación conectada no genera nada y lo declara; con
  // confirm se ofrece «Generar primeras 30 páginas».
  assert.match(src, /dar[íi]a un PDF de/);
  assert.match(src, /Generar primeras/);
  assert.match(src, /reportDeps\.confirm/);
  assert.match(src, /máximo de 30 páginas/);
  assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(src, /(?<![\w.])prompt\s*\(/);
});
