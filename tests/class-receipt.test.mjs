/* Pruebas del generador de recibos en PDF para clases (class-receipt.js).
   Solo datos FICTICIOS: alumnos y clases de ejemplo inventados,
   ningún dato personal real. */
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis.window || {};
await import("../class-receipt.js");
const Receipt = globalThis.window.MiDiaClassReceipt;

/* Clases ficticias de ejemplo (diciembre de 2026). */
const LUCIA_DIC = [
  { title: "Lucía García — Matemáticas", date: "2026-12-03", time: "17:00", duration: 60, subject: "Matemáticas", topic: "Ecuaciones", amount: 25, status: "Asistió", paid: "Sí" },
  { title: "Lucía García — Matemáticas", date: "2026-12-10", time: "17:00", duration: 60, subject: "Matemáticas", topic: "Funciones", amount: 25, status: "Asistió", paid: "Sí" },
  { title: "Lucía García — Física", date: "2026-12-17", time: "18:00", duration: 90, subject: "Física", topic: "Cinemática", amount: 30, status: "Asistió", paid: "No" }
];
const MEZCLA = [
  ...LUCIA_DIC,
  /* Cancelada: no cuenta aunque sea del mismo mes y alumna. */
  { title: "Lucía García — Matemáticas", date: "2026-12-08", time: "17:00", duration: 60, subject: "Matemáticas", topic: "Repaso", amount: 25, status: "Cancelada", paid: "No" },
  /* Programada: tampoco cuenta (aún no se ha dado). */
  { title: "Lucía García — Matemáticas", date: "2026-12-22", time: "17:00", duration: 60, subject: "Matemáticas", topic: "Examen", amount: 25, status: "Programada", paid: "No" },
  /* Pendiente de pago: no es una asistencia, no cuenta. */
  { title: "Lucía García — Física", date: "2026-12-15", time: "18:00", duration: 60, subject: "Física", topic: "Dinámica", amount: 30, status: "Pendiente de pago", paid: "No" },
  /* Otro alumno y otro mes: no cuentan. */
  { title: "Marcos Ruiz — Inglés", date: "2026-12-10", time: "16:00", duration: 60, subject: "Inglés", topic: "Verbos", amount: 20, status: "Asistió", paid: "Sí" },
  { title: "Lucía García — Matemáticas", date: "2026-11-26", time: "17:00", duration: 60, subject: "Matemáticas", topic: "Álgebra", amount: 25, status: "Asistió", paid: "Sí" }
];

test("el módulo expone VERSION, receiptData y buildReceiptPdf", () => {
  assert.equal(Receipt.VERSION, 1);
  assert.equal(typeof Receipt.receiptData, "function");
  assert.equal(typeof Receipt.buildReceiptPdf, "function");
});

test("receiptData: mes con clases (3 asistencias, 80 € en total)", () => {
  const data = Receipt.receiptData("Lucía García", LUCIA_DIC, "2026-12");
  assert.equal(data.student, "Lucía García");
  assert.equal(data.month, "2026-12");
  assert.equal(data.count, 3);
  assert.equal(data.total, 80);
  assert.equal(data.totalPaid, 50);
  assert.equal(data.totalPending, 30);
  assert.deepEqual(data.lines.map((l) => l.date), ["2026-12-03", "2026-12-10", "2026-12-17"]);
  assert.deepEqual(data.lines[0], { date: "2026-12-03", subject: "Matemáticas", duration: 60, amount: 25, paid: true });
  assert.deepEqual(data.lines[2], { date: "2026-12-17", subject: "Física", duration: 90, amount: 30, paid: false });
});

test("receiptData: mes sin clases (totales a cero, sin fallar)", () => {
  const data = Receipt.receiptData("Lucía García", LUCIA_DIC, "2027-01");
  assert.deepEqual(data.lines, []);
  assert.equal(data.count, 0);
  assert.equal(data.total, 0);
  assert.equal(data.totalPaid, 0);
  assert.equal(data.totalPending, 0);
});

test("receiptData: solo cuentan las clases con estado Asistió", () => {
  const data = Receipt.receiptData("Lucía García", MEZCLA, "2026-12");
  assert.equal(data.count, 3);
  assert.equal(data.total, 80);
  assert.deepEqual(data.lines.map((l) => l.date), ["2026-12-03", "2026-12-10", "2026-12-17"]);
});

test("receiptData: mezcla de pagadas y pendientes", () => {
  const lessons = [
    { title: "Marcos Ruiz — Inglés", date: "2026-12-02", duration: 60, subject: "Inglés", amount: 20, status: "Asistió", paid: "Sí" },
    { title: "Marcos Ruiz — Inglés", date: "2026-12-09", duration: 60, subject: "Inglés", amount: 20, status: "Asistió", paid: "No" },
    { title: "Marcos Ruiz — Inglés", date: "2026-12-16", duration: 60, subject: "Inglés", amount: 20, status: "Asistió", paid: "No" }
  ];
  const data = Receipt.receiptData("Marcos Ruiz", lessons, "2026-12");
  assert.equal(data.total, 60);
  assert.equal(data.totalPaid, 20);
  assert.equal(data.totalPending, 40);
});

test("receiptData: no mezcla alumnos ni meses", () => {
  assert.equal(Receipt.receiptData("Marcos Ruiz", MEZCLA, "2026-12").count, 1);
  assert.equal(Receipt.receiptData("Lucía García", MEZCLA, "2026-11").count, 1);
  assert.equal(Receipt.receiptData("Alumno Inexistente", MEZCLA, "2026-12").count, 0);
});

test("receiptData: el nombre no coincide a mitad de otra palabra", () => {
  const lessons = [
    { title: "Luciana Pérez — Piano", date: "2026-12-05", duration: 45, subject: "Piano", amount: 15, status: "Asistió", paid: "Sí" }
  ];
  assert.equal(Receipt.receiptData("Lucía", lessons, "2026-12").count, 0);
  assert.equal(Receipt.receiptData("Luciana Pérez", lessons, "2026-12").count, 1);
});

test("receiptData: errores claros con alumno vacío o mes inválido", () => {
  assert.throws(() => Receipt.receiptData("", LUCIA_DIC, "2026-12"), /nombre del alumno/);
  assert.throws(() => Receipt.receiptData("Lucía García", LUCIA_DIC, "diciembre"), /mes del recibo/);
  assert.throws(() => Receipt.receiptData("Lucía García", LUCIA_DIC, "2026-13"), /mes del recibo/);
});

/* ---------- buildReceiptPdf (con canvas y MiDiaPDF simulados) ---------- */
function fakeCtx() {
  return new Proxy({}, {
    get(_target, key) {
      if (typeof key === "string") return () => {};
      return undefined;
    }
  });
}
function fakeCanvas() {
  return {
    width: 0,
    height: 0,
    getContext: () => fakeCtx(),
    toBlob(cb) { cb(new Blob(["jpeg-ficticio"], { type: "image/jpeg" })); }
  };
}

test("buildReceiptPdf: sin MiDiaPDF lanza un error claro", async () => {
  delete globalThis.window.MiDiaPDF;
  await assert.rejects(
    () => Receipt.buildReceiptPdf({ student: "Lucía García", lessons: LUCIA_DIC, month: "2026-12" }),
    /La creación de PDF no está disponible en este dispositivo/
  );
});

test("buildReceiptPdf: genera el PDF en una página y devuelve blob y nombre", async () => {
  globalThis.document = { createElement: () => fakeCanvas() };
  const seen = [];
  globalThis.window.MiDiaPDF = {
    build: async (files) => {
      seen.push(...files);
      return new File(["pdf-ficticio"], "lo-que-sea.pdf", { type: "application/pdf" });
    }
  };
  const money = (n) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
  const result = await Receipt.buildReceiptPdf({
    student: "Lucía García", lessons: LUCIA_DIC, month: "2026-12", money,
    dateText: (iso) => iso
  });
  assert.equal(result.name, "Recibo-Lucía-García-2026-12.pdf");
  assert.ok(result.blob instanceof Blob);
  assert.equal(result.blob.type, "application/pdf");
  assert.equal(seen.length, 1);
  assert.equal(seen[0].type, "image/jpeg");
  assert.match(seen[0].name, /^recibo-Lucía-García-2026-12-pag1\.jpg$/);
  delete globalThis.document;
  delete globalThis.window.MiDiaPDF;
});

test("buildReceiptPdf: muchas clases reparten el recibo en varias páginas", async () => {
  globalThis.document = { createElement: () => fakeCanvas() };
  const seen = [];
  globalThis.window.MiDiaPDF = {
    build: async (files) => {
      seen.push(...files);
      return new File(["pdf-ficticio"], "lo-que-sea.pdf", { type: "application/pdf" });
    }
  };
  const many = [];
  for (let d = 1; d <= 30; d++) {
    many.push({
      title: "Lucía García — Matemáticas",
      date: "2026-12-" + String(d).padStart(2, "0"),
      duration: 60, subject: "Matemáticas", amount: 25, status: "Asistió", paid: d % 2 ? "Sí" : "No"
    });
  }
  const result = await Receipt.buildReceiptPdf({
    student: "Lucía García", lessons: many, month: "2026-12"
  });
  assert.equal(result.name, "Recibo-Lucía-García-2026-12.pdf");
  assert.ok(seen.length > 1, "esperaba más de una página, hay " + seen.length);
  assert.ok(seen.every((f) => f.type === "image/jpeg"));
  delete globalThis.document;
  delete globalThis.window.MiDiaPDF;
});

test("buildReceiptPdf: mes sin clases también genera un recibo (vacío, no falla)", async () => {
  globalThis.document = { createElement: () => fakeCanvas() };
  const seen = [];
  globalThis.window.MiDiaPDF = {
    build: async (files) => {
      seen.push(...files);
      return new File(["pdf-ficticio"], "lo-que-sea.pdf", { type: "application/pdf" });
    }
  };
  const result = await Receipt.buildReceiptPdf({
    student: "Lucía García", lessons: LUCIA_DIC, month: "2027-01"
  });
  assert.equal(result.name, "Recibo-Lucía-García-2027-01.pdf");
  assert.equal(seen.length, 1);
  delete globalThis.document;
  delete globalThis.window.MiDiaPDF;
});
