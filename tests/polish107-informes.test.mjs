/* Polish 107: cada subapartado de Informes enlaza con la lista de
   registros que lo componen (buildDetail en reports.js), con la misma
   definición y periodo que la cifra: ingresos solo ingresos, gastos
   solo gastos (y por categoría), notas/peso/sueño/hábitos con su
   base declarada, comparativas con ambos periodos etiquetados,
   vacío declarado y volver conservando el periodo.
   Solo datos FICTICIOS. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = globalThis.window || {};
globalThis.requestAnimationFrame = globalThis.requestAnimationFrame || (() => 0);
await import("../reports.js");
const Reports = globalThis.window.MiDiaReports;
const T = Reports._test;
const money = (n) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });

const RANGE = { start: "2026-12-01", end: "2026-12-31" };
const state = (dataset, extra = {}) => ({
  dataset, preset: "custom", customStart: RANGE.start, customEnd: RANGE.end,
  compare: true, gradeStudent: "", gradeSubject: "", ...extra,
});
const detail = (api, dataset, key, extra) => T.buildDetail(api, state(dataset, extra), key, money);
const ids = (d) => d.records.map((r) => r.id);

/* Movimientos ficticios con bordes de periodo: dentro (1 y 31 dic),
   fuera (30 nov y 1 ene), periodo anterior (noviembre) y categorías. */
const TX = [
  { id: "g1", title: "Compra ficticia", type: "Gasto", category: "Alimentación", amount: 100, date: "2026-12-01" },
  { id: "g2", title: "Bus inventado", type: "Gasto", category: "Transporte", amount: 50, date: "2026-12-15" },
  { id: "g3", title: "Mercado ejemplo", type: "Gasto", category: "Alimentación", amount: 25.5, date: "2026-12-31" },
  { id: "g4", title: "Fuera antes", type: "Gasto", category: "Alimentación", amount: 999, date: "2026-11-30" },
  { id: "g5", title: "Fuera después", type: "Gasto", category: "Ocio", amount: 888, date: "2027-01-01" },
  { id: "i1", title: "Nómina ficticia", type: "Ingreso", category: "Nómina", amount: 1200, date: "2026-12-01" },
  { id: "i2", title: "Clase inventada", type: "Ingreso", category: "Clases", amount: 80, date: "2026-12-20" },
  { id: "i3", title: "Ingreso fuera", type: "Ingreso", category: "Nómina", amount: 777, date: "2026-11-15" },
  { id: "p1", title: "Gasto anterior", type: "Gasto", category: "Alimentación", amount: 70, date: "2026-11-10" },
];
const apiTx = { transactions: TX };

test("ingresos: solo ingresos del periodo y la lista suma la cifra", () => {
  const vm = T.buildExpensesModel(apiTx, RANGE, true, money);
  const cifra = vm.summary.find((s) => s.k === "Ingresos");
  assert.equal(cifra.detail, "expenses:income");
  assert.equal(cifra.v, money(1280));
  const d = detail(apiTx, "expenses", cifra.detail);
  assert.deepEqual(ids(d), ["i2", "i1"]); // reciente primero, bordes incluidos
  assert.equal(d.sums.count, 2);
  assert.equal(d.sums.total, 1280);
  assert.match(d.totalText, /2 ingresos/);
  assert.ok(d.records.every((r) => r.meta.includes("Ingreso")), "solo ingresos");
  assert.ok(d.records.every((r) => r.edit.startsWith("transactions:")), "cada registro abre su ficha");
  assert.equal(d.range.start, RANGE.start);
  assert.equal(d.range.end, RANGE.end);
});

test("gastos: solo gastos del periodo, bordes respetados y suma cuadrada", () => {
  const vm = T.buildExpensesModel(apiTx, RANGE, true, money);
  const cifra = vm.summary.find((s) => s.k === "Gasto total");
  assert.equal(cifra.v, money(175.5));
  const d = detail(apiTx, "expenses", "expenses:total");
  assert.deepEqual(ids(d), ["g3", "g2", "g1"]); // 1 y 31 dic dentro; 30 nov y 1 ene fuera
  assert.equal(d.sums.total, 175.5);
  assert.ok(d.records.every((r) => r.meta.includes("Gasto") && !r.meta.includes("Ingreso")));
  // La evolución y su leyenda enlazan a esta misma lista / a la anterior.
  assert.equal(vm.line.detail, "expenses:total");
  assert.equal(vm.line.series[0].detail, "expenses:total");
  assert.equal(vm.line.series[1].detail, "expenses:prevlist");
  assert.equal(vm.bar.detail, "expenses:total");
  assert.equal(vm.pie.detail, "expenses:total");
  assert.equal(vm.table.detail, "expenses:total");
});

test("gastos por categoría: barra, porción, fila y categoría principal cuadran", () => {
  const vm = T.buildExpensesModel(apiTx, RANGE, true, money);
  const principal = vm.summary.find((s) => s.k === "Categoría principal");
  assert.equal(principal.v, "Alimentación");
  for (const key of [
    principal.detail,
    vm.bar.items.find((i) => i.label === "Alimentación").detail,
    vm.pie.items.find((i) => i.label === "Alimentación").detail,
    vm.table.rowDetails[vm.table.rows.findIndex((r) => r[0] === "Alimentación")],
  ]) {
    const d = detail(apiTx, "expenses", key);
    assert.deepEqual(ids(d), ["g3", "g1"], key);
    assert.equal(d.sums.total, 125.5, key);
  }
  const transporte = detail(apiTx, "expenses", "expenses:cat:" + encodeURIComponent("Transporte"));
  assert.deepEqual(ids(transporte), ["g2"]);
  assert.equal(transporte.sums.total, 50);
});

test("«Otros» del gráfico redondo: la cola agrupada suma su porción", () => {
  const many = Array.from({ length: 10 }, (_, i) => ({
    id: "c" + i, title: "Gasto " + i, type: "Gasto",
    category: "Cat " + i, amount: 100 - i * 10, date: "2026-12-10",
  }));
  const vm = T.buildExpensesModel({ transactions: many }, RANGE, false, money);
  const slices = T.pieSlices(vm.pie.items);
  const otros = slices.slices.find((s) => s.others);
  assert.ok(otros, "hay porción «Otros»");
  const d = detail({ transactions: many }, "expenses", vm.pie.othersDetail);
  assert.equal(d.sums.total, otros.value);
  assert.deepEqual(ids(d).sort(), ["c7", "c8", "c9"]); // las 3 menores
  assert.match(d.note, /Cat 7/);
});

test("comparativa de gastos: ambos periodos etiquetados y sumas cuadradas", () => {
  const d = detail(apiTx, "expenses", "expenses:prev");
  assert.equal(d.sums.cur, 175.5);
  assert.equal(d.sums.prev, 1069); // g4 (30 nov) + p1, periodo anterior de 31 días
  assert.equal(d.sums.curCount, 3);
  assert.equal(d.sums.prevCount, 2);
  assert.ok(d.records.filter((r) => r.meta.includes("Este periodo")).length === 3);
  assert.ok(d.records.filter((r) => r.meta.includes("Periodo anterior")).length === 2);
  const prev = detail(apiTx, "expenses", "expenses:prevlist");
  assert.deepEqual(ids(prev).sort(), ["g4", "p1"]);
  assert.equal(prev.sums.total, 1069);
});

test("vacío declarado: sin registros, cifra a cero y nota (nunca pantalla muerta)", () => {
  const soloIngresos = { transactions: TX.filter((x) => x.type === "Ingreso") };
  const d = detail(soloIngresos, "expenses", "expenses:total");
  assert.equal(d.records.length, 0);
  assert.equal(d.sums.total, 0);
  assert.equal(d.emptyText, "Sin registros en este periodo.");
  assert.ok(d.note.length > 10);
  const vm = T.buildExpensesModel(soloIngresos, RANGE, true, money);
  assert.equal(vm.empty, true); // sin gastos…
  // …pero la cifra de ingresos sigue enlazada y su lista cuadra.
  const inc = detail(soloIngresos, "expenses", vm.summary.find((s) => s.k === "Ingresos").detail);
  assert.equal(inc.sums.total, 1280);
  const desconocida = detail(apiTx, "expenses", "expenses:no-existe");
  assert.ok(desconocida.records.length > 0); // cae a la lista de gastos, no a vacío muerto
});

const EVALS = [
  { id: "e1", student: "Ana Ficticia", subject: "Lengua", score: 4, maxScore: 10, date: "2026-12-02" },
  { id: "e2", student: "Ana Ficticia", subject: "Lengua", score: 9, maxScore: 10, date: "2026-12-09" },
  { id: "e3", student: "Bruno Inventado", subject: "Inglés", score: 7, maxScore: 10, date: "2026-12-16" },
  { id: "e4", student: "Bruno Inventado", subject: "Inglés", score: 9, maxScore: 10, date: "2026-12-20" },
  { id: "e5", student: "Ana Ficticia", subject: "Lengua", score: 8, maxScore: 10, date: "2026-11-20" },
];
const apiEv = { evaluations: EVALS };

test("notas: media, máxima/mínima, franjas, alumnos y asignaturas cuadran", () => {
  const vm = T.buildGradesModel(apiEv, RANGE, true, money, {});
  const media = vm.summary.find((s) => s.k === "Nota media");
  const d = detail(apiEv, "grades", media.detail);
  assert.deepEqual(ids(d).sort(), ["e1", "e2", "e3", "e4"]);
  assert.equal(d.sums.total, (4 + 9 + 7 + 9) / 4);
  assert.match(d.totalText, /Media: 7,25 \/ 10/);
  assert.ok(d.records.every((r) => r.edit.startsWith("evaluations:")));

  const alta = vm.summary.find((s) => s.k === "Nota más alta");
  assert.deepEqual(ids(detail(apiEv, "grades", alta.detail)).sort(), ["e2", "e4"]);
  assert.deepEqual(ids(detail(apiEv, "grades", alta.subDetail)), ["e1"]);

  const bandas = vm.pie.items.map((i) => detail(apiEv, "grades", i.detail));
  assert.deepEqual(bandas.map((b) => b.records.length), vm.pie.items.map((i) => i.value));
  assert.deepEqual(ids(bandas[0]), ["e1"]); // suspenso
  assert.deepEqual(ids(bandas[3]).sort(), ["e2", "e4"]); // sobresaliente

  const alumnos = detail(apiEv, "grades", "grades:students");
  assert.equal(alumnos.records.length, 2);
  assert.equal(alumnos.sums.total, 4);
  const ana = detail(apiEv, "grades", alumnos.records.find((r) => r.title === "Ana Ficticia").detail);
  assert.deepEqual(ids(ana).sort(), ["e1", "e2"]);
  const barra = vm.bar.items.find((i) => i.label === "Bruno Inventado");
  assert.deepEqual(ids(detail(apiEv, "grades", barra.detail)).sort(), ["e3", "e4"]);
  const fila = detail(apiEv, "grades", vm.table.rowDetails[0]);
  assert.equal(fila.records.length, 1);
});

test("notas con filtro: la lista respeta alumno/asignatura como la cifra", () => {
  const extra = { gradeStudent: "Ana Ficticia" };
  const vm = T.buildGradesModel(apiEv, RANGE, true, money, extra);
  assert.match(vm.summary[0].sub, /2 evaluaciones/);
  const d = detail(apiEv, "grades", "grades:all", extra);
  assert.deepEqual(ids(d).sort(), ["e1", "e2"]);
  assert.match(d.note, /filtro activo/);
  // La comparativa declara que el periodo anterior va sin filtro (como la cifra).
  const prev = detail(apiEv, "grades", "grades:prev", extra);
  assert.equal(prev.sums.prevCount, 1);
  assert.match(prev.note, /no aplica el filtro/);
});

const METRICS = [
  { id: "w1", type: "weight", value: 72, date: "2026-12-01" },
  { id: "w2", type: "weight", value: 71, date: "2026-12-15" },
  { id: "w3", type: "weight", value: 71, date: "2026-12-31" },
  { id: "s1", type: "sleep", value: 6.5, date: "2026-12-02" },
  { id: "s2", type: "sleep", value: 8.2, date: "2026-12-03" },
  { id: "s3", type: "sleep", value: 420, unit: "min", date: "2026-12-04" },
  { id: "s4", type: "sleep", value: 5.5, date: "2026-11-20" },
];
const apiM = { healthMetrics: METRICS };

test("peso y sueño: media, mínimo/máximo, evolución y franjas cuadran", () => {
  const peso = detail(apiM, "weight", "weight:all");
  assert.deepEqual(ids(peso), ["w3", "w2", "w1"]);
  assert.equal(Math.round(peso.sums.total * 10) / 10, 71.3);
  assert.deepEqual(ids(detail(apiM, "weight", "weight:min")).sort(), ["w2", "w3"]);
  assert.deepEqual(ids(detail(apiM, "weight", "weight:max")), ["w1"]);
  const evo = detail(apiM, "weight", "weight:evolution");
  assert.equal(evo.sums.total, -1);
  assert.deepEqual(ids(evo).sort(), ["w1", "w3"]);
  assert.ok(evo.records.every((r) => !r.edit), "peso/sueño no tienen ficha editable: sin botón muerto");

  const vm = T.buildMetricModel(apiM, RANGE, true, "sleep", "Sueño", "h", money);
  const cortas = vm.summary.find((s) => s.k === "Noches de menos de 7 h");
  assert.equal(cortas.v, "1"); // 6,5 h; 420 min = 7 h no cuenta
  assert.deepEqual(ids(detail(apiM, "sleep", cortas.detail)), ["s1"]);
  const bandas = vm.pie.items.map((i) => detail(apiM, "sleep", i.detail));
  assert.deepEqual(bandas.map((b) => b.records.length), vm.pie.items.map((i) => i.value));
  const prev = detail(apiM, "sleep", "sleep:prevlist");
  assert.deepEqual(ids(prev), ["s4"]);
});

const HABITS = {
  habits: [
    { id: "h1", title: "Leer (ficticio)" },
    { id: "h2", title: "Correr (inventado)" },
  ],
  habitChecks: {
    h1: { "2026-12-01": true, "2026-12-02": true, "2026-12-03": true, "2026-11-15": true },
    h2: { "2026-12-01": true },
  },
};

test("hábitos: completados, pendientes, mejor y por hábito cuadran", () => {
  const vm = T.buildHabitsModel(HABITS, RANGE, true);
  const medio = vm.summary.find((s) => s.k === "Cumplimiento medio");
  const d = detail(HABITS, "habits", medio.detail);
  assert.equal(d.records.length, 4);
  assert.equal(d.sums.total, 4);
  assert.match(d.note, /Cumplimiento medio|media del porcentaje/);
  assert.ok(d.records.every((r) => r.edit.startsWith("habits:")));

  const pendientes = detail(HABITS, "habits", vm.pie.items.find((i) => i.label === "Pendientes").detail);
  assert.equal(pendientes.records.length, 2 * 31 - 4);
  const completados = detail(HABITS, "habits", vm.pie.items.find((i) => i.label === "Completados").detail);
  assert.equal(completados.records.length, vm.pie.items[0].value);

  const mejor = vm.summary.find((s) => s.k === "Mejor hábito");
  assert.equal(mejor.v, "Leer (ficticio)");
  const dMejor = detail(HABITS, "habits", mejor.detail);
  assert.equal(dMejor.records.length, 3);
  assert.match(dMejor.note, /3 de 31 días/);

  const lista = detail(HABITS, "habits", "habits:list");
  assert.equal(lista.records.length, 2);
  const correr = detail(HABITS, "habits", lista.records.find((r) => r.title.startsWith("Correr")).detail);
  assert.equal(correr.records.length, 1);
  const barra = vm.bar.items.find((i) => i.label.startsWith("Leer"));
  assert.equal(detail(HABITS, "habits", barra.detail).records.length, 3);
  const prev = detail(HABITS, "habits", "habits:prev");
  assert.equal(prev.sums.cur, 4);
  assert.equal(prev.sums.prev, 1);
});

/* --- Vista: tocar cifra/gráfico/leyenda, volver conservando periodo --- */
function fakeRoot() {
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { this["_" + type] = fn; },
    querySelector() { return null; },
  };
}
function click(root, attrs) {
  const btn = { dataset: {} };
  for (const [k, v] of Object.entries(attrs)) {
    btn.dataset[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
  }
  root._click({ target: { closest: (sel) => (sel in attrs._sel ? btn : null) } });
}
const hoyIso = (() => {
  const n = new Date();
  return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" +
    String(n.getDate()).padStart(2, "0");
})();

test("vista: ingresos tocables → solo ingresos → volver conserva periodo y conjunto", () => {
  const root = fakeRoot();
  Reports.mount(root, {
    transactions: [
      { id: "v1", title: "Nómina ficticia", type: "Ingreso", category: "Nómina", amount: 1000, date: hoyIso },
      { id: "v2", title: "Compra ficticia", type: "Gasto", category: "Alimentación", amount: 40, date: hoyIso },
    ],
    evaluations: [], habits: [], habitChecks: {}, healthMetrics: [],
    money, dateText: (iso) => iso, esc: (s) => String(s), toast: () => {},
  });
  // Cifras, títulos, gráficos (enteros) y leyendas llevan su enlace.
  for (const key of ["expenses:total", "expenses:income", "expenses:prev", "expenses:prevlist",
    "expenses:cat:" + encodeURIComponent("Alimentación")]) {
    assert.ok(root.innerHTML.includes(`data-rep-detail="${key}"`), "tocable: " + key);
  }
  assert.match(root.innerHTML, /<canvas[^>]*data-chart="line"[^>]*data-rep-detail="expenses:total"/);
  assert.match(root.innerHTML, /<canvas[^>]*data-chart="pie"[^>]*data-rep-detail="expenses:total"/);
  assert.match(root.innerHTML, /Toca una cifra, un título, un gráfico o una leyenda/);
  assert.match(root.innerHTML, /data-preset="30d"[^>]*|rep-chip active" data-preset="30d"/);

  // Tocar «Ingresos»: solo ingresos, con suma y acceso a la ficha.
  click(root, { "rep-detail": "expenses:income", _sel: { "[data-rep-detail]": true } });
  assert.match(root.innerHTML, /Ingresos del periodo/);
  assert.match(root.innerHTML, /Nómina ficticia/);
  assert.doesNotMatch(root.innerHTML, /Compra ficticia/);
  assert.match(root.innerHTML, /Total de la lista: 1 ingreso/);
  assert.match(root.innerHTML, /data-edit="transactions:v1"/);
  assert.match(root.innerHTML, /Volver a Informes/);
  assert.match(root.innerHTML, /rep-chip active" data-preset="30d"/, "periodo visible en el detalle");

  // Volver: Informes otra vez, mismo periodo (30 días) y conjunto (Gastos).
  click(root, { _sel: { "[data-rep-back]": true } });
  assert.match(root.innerHTML, /Gasto total/);
  assert.match(root.innerHTML, /rep-chip active" data-preset="30d"/);
  assert.match(root.innerHTML, /rep-chip active" data-dataset="expenses"/);
  assert.doesNotMatch(root.innerHTML, /data-rep-back/);

  // Detalle vacío declarado en la vista (categoría sin gastos no existe:
  // se usa la comparativa anterior sin datos → lista vacía con volver).
  click(root, { "rep-detail": "expenses:prevlist", _sel: { "[data-rep-detail]": true } });
  assert.match(root.innerHTML, /Sin registros en este periodo/);
  assert.match(root.innerHTML, /Volver a Informes/);

  // Cambiar de periodo cierra el detalle y vuelve a Informes.
  click(root, { preset: "7d", _sel: { "[data-preset]": true } });
  assert.match(root.innerHTML, /Gasto total/);
  assert.doesNotMatch(root.innerHTML, /data-rep-back/);
  assert.match(root.innerHTML, /rep-chip active" data-preset="7d"/);
});

test("objetivos táctiles ≥44 px, sin diálogos nativos y PDF intacto", () => {
  const src = readFileSync(new URL("../reports.js", import.meta.url), "utf8");
  for (const sel of [".rep-stat-btn", ".rep-stat-sub", ".rep-title-btn", ".rep-legend-btn",
    ".rep-bar-legend-btn", ".rep-pie-legend-btn", ".rep-cell-btn", ".rep-detail-back",
    ".rep-detail-row", ".rep-detail-edit"]) {
    const linea = src.split("\n").find((l) => l.includes(sel + "{") || l.includes(sel + " {"));
    assert.ok(linea, sel + " tiene estilo");
    assert.match(linea, /min-height:(44|64)px/, sel + " ≥44px");
  }
  assert.doesNotMatch(src, /\bconfirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  // El PDF sigue saliendo del modelo (resumen/gráficos/tabla), sin detalle.
  assert.match(src, /function renderPdfPage\(vm, range, pageIndex, generatedAt\)/);
  assert.doesNotMatch(src, /detailStack\[detailStack\.length - 1\][\s\S]{0,200}exportPdf/);
});
