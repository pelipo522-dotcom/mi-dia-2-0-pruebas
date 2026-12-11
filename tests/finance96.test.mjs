import test from "node:test";
import assert from "node:assert/strict";

// finance96.js es un script clásico (IIFE) que expone window.MiDiaFinance96.
globalThis.window = globalThis.window || {};
await import("../finance96.js");
const { MiDiaFinance96 } = globalThis.window;

// Datos totalmente ficticios, solo para probar las funciones puras.
const TX = [
  { id: "f1", date: "2026-12-03", title: "Supermercado La Plaza", category: "Alimentación", type: "Gasto", amount: 84.2, split: "50 / 50", splitPercent: "", paidBy: "Yo", notes: "Compra semanal" },
  { id: "f2", date: "2026-12-05", title: "Cena en El Rincón", category: "Ocio", type: "Gasto", amount: 62.5, split: "50 / 50", splitPercent: "", paidBy: "Otra persona", notes: "" },
  { id: "f3", date: "2026-12-08", title: "Nómina diciembre", category: "Trabajo", type: "Ingreso", amount: 1850, split: "Sin reparto", splitPercent: "", paidBy: "", notes: "Ingreso mensual" },
  { id: "f4", date: "2026-12-10", title: "Gasolina", category: "Transporte", type: "Gasto", amount: 40, split: "Personalizado", splitPercent: 30, paidBy: "Yo", notes: 'Viaje a "Málaga"; peaje incluido' },
  { id: "f5", date: "2026-12-10", title: "Regalo cumpleaños", category: "Compras", type: "Gasto", amount: 25.99, split: "Yo 100 %", splitPercent: "", paidBy: "Yo", notes: "" },
  { id: "f6", date: "2026-12-11", title: "Entradas cine", category: "Ocio", type: "Gasto", amount: 18, split: "Otra persona 100 %", splitPercent: "", paidBy: "Otra persona", notes: "" },
];

test("expone VERSION, mount y las funciones puras", () => {
  assert.equal(MiDiaFinance96.VERSION, 1);
  assert.equal(typeof MiDiaFinance96.mount, "function");
  assert.equal(typeof MiDiaFinance96.transactionsToCsv, "function");
  assert.equal(typeof MiDiaFinance96.downloadCsv, "function");
  assert.equal(typeof MiDiaFinance96.settlementSummary, "function");
  assert.equal(typeof MiDiaFinance96.settlementCardHtml, "function");
  assert.equal(typeof MiDiaFinance96.validateReceiptPhoto, "function");
  assert.equal(typeof MiDiaFinance96.attachReceiptPhoto, "function");
  assert.ok(Object.isFrozen(MiDiaFinance96));
});

test("formatAmountEs usa coma decimal y punto de miles", () => {
  assert.equal(MiDiaFinance96.formatAmountEs(12.34), "12,34");
  assert.equal(MiDiaFinance96.formatAmountEs(1234.5), "1.234,50");
  assert.equal(MiDiaFinance96.formatAmountEs(0), "0,00");
  assert.equal(MiDiaFinance96.formatAmountEs(1000000), "1.000.000,00");
  assert.equal(MiDiaFinance96.formatAmountEs("no-numérico"), "0,00");
});

test("el CSV usa ; como separador, coma decimal y BOM para Excel", () => {
  const csv = MiDiaFinance96.transactionsToCsv(TX);
  assert.ok(csv.startsWith("\uFEFF"));
  const lines = csv.split("\r\n");
  assert.equal(lines[0], "\uFEFFfecha;concepto;categoría;tipo;importe;reparto;pagado por;notas");
  // Ordenado por fecha y concepto; importe es-ES con coma decimal.
  assert.equal(lines[1], "2026-12-03;Supermercado La Plaza;Alimentación;Gasto;84,20;50 / 50;Yo;Compra semanal");
  assert.equal(lines[2], "2026-12-05;Cena en El Rincón;Ocio;Gasto;62,50;50 / 50;Otra persona;");
  assert.equal(lines[3], "2026-12-08;Nómina diciembre;Trabajo;Ingreso;1.850,00;Sin reparto;;Ingreso mensual");
  // Personalizado indica el porcentaje; las comillas y el ; se escapan.
  assert.equal(lines[4], '2026-12-10;Gasolina;Transporte;Gasto;40,00;Personalizado (Mi porcentaje: 30 %);Yo;"Viaje a ""Málaga""; peaje incluido"');
  assert.equal(lines[5], "2026-12-10;Regalo cumpleaños;Compras;Gasto;25,99;Yo 100 %;Yo;");
  assert.equal(lines[6], "2026-12-11;Entradas cine;Ocio;Gasto;18,00;Otra persona 100 %;Otra persona;");
});

test("el CSV no modifica la lista recibida y con lista vacía solo trae la cabecera", () => {
  const before = JSON.stringify(TX);
  const csv = MiDiaFinance96.transactionsToCsv(TX);
  assert.equal(JSON.stringify(TX), before);
  assert.ok(csv.includes("Supermercado La Plaza"));
  const empty = MiDiaFinance96.transactionsToCsv([]);
  assert.equal(empty, "\uFEFFfecha;concepto;categoría;tipo;importe;reparto;pagado por;notas\r\n");
  assert.equal(MiDiaFinance96.transactionsToCsv(null).split("\r\n")[0], "\uFEFFfecha;concepto;categoría;tipo;importe;reparto;pagado por;notas");
});

test("defaultCsvFilename usa el mes dado o el mes actual", () => {
  assert.equal(MiDiaFinance96.defaultCsvFilename("2026-12"), "mi-todo-gastos-2026-12.csv");
  assert.match(MiDiaFinance96.defaultCsvFilename(""), /^mi-todo-gastos-\d{4}-\d{2}\.csv$/);
  assert.match(MiDiaFinance96.defaultCsvFilename("no-es-un-mes"), /^mi-todo-gastos-\d{4}-\d{2}\.csv$/);
});

test("la liquidación replica el balance neto de financePage", () => {
  // f1: mi parte 42,10, pagué 84,20. f2: mi parte 31,25, pagué 0.
  // f4: mi parte 12,00 (30 % de 40), pagué 40. f5: mi parte 25,99, pagué 25,99.
  // f6: mi parte 0, pagué 0. Ingreso f3 no cuenta (no es gasto compartido).
  // Mi parte total: 111,34. Pagado por mí: 150,19. Balance: -38,85 -> me deben 38,85.
  const s = MiDiaFinance96.settlementSummary(TX);
  assert.equal(s.sharedCount, 5);
  assert.equal(s.totalShared, 230.69);
  assert.equal(s.myShare, 111.34);
  assert.equal(s.iPaid, 150.19);
  assert.equal(s.otherPaid, 80.5);
  assert.equal(s.balance, -38.85);
  assert.equal(s.status, "owed-to-me");
  assert.equal(s.amount, 38.85);
  assert.equal(MiDiaFinance96.settlementText(s), "Te deben 38,85 €.");
});

test("la liquidación dice 'Tú debes' cuando mi parte supera lo pagado", () => {
  const tx = [
    { date: "2026-12-02", title: "Alquiler piso compartido", category: "Vivienda", type: "Gasto", amount: 100, split: "50 / 50", paidBy: "Otra persona" },
  ];
  const s = MiDiaFinance96.settlementSummary(tx);
  assert.deepEqual(
    { sharedCount: s.sharedCount, totalShared: s.totalShared, myShare: s.myShare, iPaid: s.iPaid, otherPaid: s.otherPaid, balance: s.balance, status: s.status, amount: s.amount },
    { sharedCount: 1, totalShared: 100, myShare: 50, iPaid: 0, otherPaid: 100, balance: 50, status: "i-owe", amount: 50 }
  );
  assert.equal(MiDiaFinance96.settlementText(s), "Tú debes 50,00 € a la otra persona.");
});

test("la liquidación es 'equilibrados' sin gastos compartidos o con balance cero", () => {
  assert.equal(MiDiaFinance96.settlementSummary([]).status, "balanced");
  assert.equal(MiDiaFinance96.settlementText(MiDiaFinance96.settlementSummary([])), "Estáis equilibrados.");
  const tx = [
    { date: "2026-12-02", title: "Compra", category: "Alimentación", type: "Gasto", amount: 20, split: "50 / 50", paidBy: "Yo" },
    { date: "2026-12-03", title: "Cena", category: "Ocio", type: "Gasto", amount: 20, split: "50 / 50", paidBy: "Otra persona" },
  ];
  const s = MiDiaFinance96.settlementSummary(tx);
  assert.equal(s.status, "balanced");
  assert.equal(s.amount, 0);
  assert.equal(s.balance, 0);
});

test("Personalizado sin porcentaje usa 50 % y los importes no válidos no cuentan", () => {
  const tx = [
    { date: "2026-12-02", title: "Sin porcentaje", category: "Otros", type: "Gasto", amount: 10, split: "Personalizado", paidBy: "Otra persona" },
    { date: "2026-12-02", title: "Sin importe", category: "Otros", type: "Gasto", amount: "", split: "50 / 50", paidBy: "Yo" },
    { date: "2026-12-02", title: "Ingreso con reparto", category: "Otros", type: "Ingreso", amount: 100, split: "50 / 50", paidBy: "Yo" },
    { date: "2026-12-02", title: "Sin reparto", category: "Otros", type: "Gasto", amount: 100, split: "Sin reparto", paidBy: "Yo" },
  ];
  const s = MiDiaFinance96.settlementSummary(tx);
  assert.equal(s.sharedCount, 1);
  assert.equal(s.myShare, 5);
  assert.equal(s.status, "i-owe");
  assert.equal(s.amount, 5);
});

test("settlementCardHtml muestra el resultado y los totales sin tocar los datos", () => {
  const s = MiDiaFinance96.settlementSummary(TX);
  const html = MiDiaFinance96.settlementCardHtml(s);
  assert.match(html, /Te deben 38,85/);
  assert.match(html, /5 gastos compartidos/);
  assert.match(html, /Total: 230,69/);
  assert.match(html, /Reparto de gastos compartidos/);
  const emptyHtml = MiDiaFinance96.settlementCardHtml(MiDiaFinance96.settlementSummary([]));
  assert.match(emptyHtml, /Estáis equilibrados/);
  assert.match(emptyHtml, /Todavía no hay gastos con reparto/);
});

test("validateReceiptPhoto solo acepta imágenes de hasta 40 MB", () => {
  assert.deepEqual(MiDiaFinance96.validateReceiptPhoto(null), { ok: false, reason: "No hay ninguna foto del ticket." });
  assert.deepEqual(MiDiaFinance96.validateReceiptPhoto({ type: "application/pdf", size: 100 }), { ok: false, reason: "La foto del ticket no es una imagen." });
  assert.deepEqual(MiDiaFinance96.validateReceiptPhoto({ type: "image/jpeg", size: 41 * 1024 * 1024 }), { ok: false, reason: "La foto del ticket supera los 40 MB." });
  assert.deepEqual(MiDiaFinance96.validateReceiptPhoto({ type: "image/jpeg", size: 1024 }), { ok: true, reason: "" });
});

test("attachReceiptPhoto añade la foto a _pendingScanFiles sin duplicarla ni guardar nada", () => {
  const form = { _pendingScanFiles: [] };
  const file = { type: "image/jpeg", size: 1024, name: "ticket.jpg" };
  assert.deepEqual(MiDiaFinance96.attachReceiptPhoto(form, file), { ok: true, reason: "" });
  assert.equal(form._pendingScanFiles.length, 1);
  assert.equal(form._pendingScanFiles[0], file);
  // Segunda vez con el mismo archivo: no se duplica.
  assert.deepEqual(MiDiaFinance96.attachReceiptPhoto(form, file), { ok: true, reason: "" });
  assert.equal(form._pendingScanFiles.length, 1);
  // Archivo no válido: no se añade.
  assert.equal(MiDiaFinance96.attachReceiptPhoto(form, { type: "application/pdf", size: 10 }).ok, false);
  assert.equal(form._pendingScanFiles.length, 1);
  // Sin formulario abierto: error visible, no excepción.
  assert.equal(MiDiaFinance96.attachReceiptPhoto(null, file).ok, false);
});

test("downloadCsv sin DOM devuelve false sin lanzar excepciones", () => {
  assert.equal(MiDiaFinance96.downloadCsv("gastos.csv", "a;b\r\n"), false);
});

test("downloadCsv con DOM descarga el CSV con el nombre dado", () => {
  const clicked = [];
  const anchor = { click() { clicked.push(this.download); } };
  globalThis.document = {
    createElement: () => anchor,
    body: { appendChild() {}, removeChild() {} },
  };
  // El módulo usa a.remove(); el ancla de prueba la simula.
  anchor.remove = function () { clicked.push("removed"); };
  try {
    assert.equal(MiDiaFinance96.downloadCsv("mi-todo-gastos-2026-12.csv", "fecha;concepto\r\n"), true);
    assert.ok(clicked.includes("mi-todo-gastos-2026-12.csv"));
    assert.ok(anchor.href.startsWith("blob:"));
  } finally {
    delete globalThis.document;
  }
});
