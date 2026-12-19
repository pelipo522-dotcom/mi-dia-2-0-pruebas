/* Pruebas del punto 12 (test.104): números en los ejes de los informes y
   gráficos redondo / de anillas en reports.js.
   - Pasos bonitos y ticks que cubren siempre el rango de datos.
   - Formato es-ES con unidad (€, %, kg, h) en el eje Y.
   - Etiquetas del eje X muestreadas o rotadas, sin solapar en el iPhone.
   - Porcentajes pie/donut que suman 100,0 y casos borde (todo cero, un
     solo valor, negativos).
   - Dibujo con un ctx falso que registra textos y colores: eje Y visible,
     leyenda dentro del canvas para el PDF y tema oscuro.
   Todos los datos son ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../reports.js");
const Reports = globalThis.window.MiDiaReports;
const T = Reports._test;
const money = (n) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });

/* Ctx 2D falso: registra cada texto con su posición y color. */
function fakeCtx() {
  const texts = [];
  return {
    texts, font: "", fillStyle: "", strokeStyle: "", lineWidth: 1,
    textAlign: "", textBaseline: "", lineJoin: "", lineCap: "",
    measureText: (t) => ({ width: String(t).length * 6.5 }),
    fillText(t, x, y) { texts.push({ text: String(t), x, y, fill: this.fillStyle, align: this.textAlign }); },
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {},
    arc() {}, closePath() {}, fillRect() {}, clearRect() {}, setLineDash() {},
    save() {}, restore() {}, translate() {}, rotate() {}
  };
}
const textsOf = (ctx) => ctx.texts.map((t) => t.text);

/* ---------- Pasos bonitos y ticks ---------- */
test("niceStep elige 1, 2, 2,5, 5 o 10 por potencia de diez", () => {
  assert.equal(T.niceStep(0.9), 1);
  assert.equal(T.niceStep(1.8), 2);
  assert.equal(T.niceStep(3), 2.5);
  assert.equal(T.niceStep(6), 5);
  assert.equal(T.niceStep(9), 10);
  assert.equal(T.niceStep(116), 100);
  assert.equal(T.niceStep(308), 250);
  assert.equal(T.niceStep(0), 1);
  assert.equal(T.niceStep(NaN), 1);
});

test("axisTicks cubre siempre el rango: ningún punto queda fuera de la rejilla", () => {
  for (const [min, max] of [[0, 1234], [5.8, 8.7], [69.5, 72.3], [4, 10], [0, 97], [0.2, 0.9]]) {
    const axis = T.axisTicks(min, max, {});
    assert.ok(axis.min <= min, `min ${axis.min} <= ${min}`);
    assert.ok(axis.max >= max, `max ${axis.max} >= ${max}`);
    assert.ok(axis.ticks.length >= 3 && axis.ticks.length <= 9);
    for (let i = 1; i < axis.ticks.length; i++) {
      assert.ok(Math.abs(axis.ticks[i] - axis.ticks[i - 1] - axis.step) < 1e-9, "paso constante");
    }
  }
});

test("axisTicks con minZero empieza en 0 (gastos, barras)", () => {
  const axis = T.axisTicks(0, 1234, { minZero: true });
  assert.equal(axis.min, 0);
  assert.deepEqual(axis.ticks, [0, 250, 500, 750, 1000, 1250]);
});

test("axisTicks admite negativos y el cero queda dentro", () => {
  const axis = T.axisTicks(-45, 420, { minZero: true });
  assert.ok(axis.min <= -45 && axis.max >= 420);
  assert.ok(axis.ticks.includes(0));
});

test("axisTicks casos borde: todo cero, un solo valor, rango invertido", () => {
  assert.deepEqual(T.axisTicks(0, 0, { minZero: true }).ticks, [0, 0.25, 0.5, 0.75, 1]);
  const single = T.axisTicks(72, 72, {});
  assert.ok(single.min < 72 && single.max > 72);
  const inverted = T.axisTicks(10, 2, {});
  assert.ok(inverted.min <= 2 && inverted.max >= 10);
  assert.ok(T.axisTicks(NaN, NaN, {}).ticks.length >= 2);
});

test("decimalsForStep según el paso", () => {
  assert.equal(T.decimalsForStep(250), 0);
  assert.equal(T.decimalsForStep(2.5), 1);
  assert.equal(T.decimalsForStep(0.5), 1);
  assert.equal(T.decimalsForStep(0.25), 2);
  assert.equal(T.decimalsForStep(0.1), 1);
});

/* ---------- Formato es-ES del eje Y ---------- */
test("fmtAxisValue: euros, porcentaje y unidades con formato es-ES", () => {
  assert.equal(T.fmtAxisValue(250, { unit: "eur", step: 250 }), "250 €");
  assert.equal(T.fmtAxisValue(12500, { unit: "eur", step: 2500 }), "12.500 €");
  assert.equal(T.fmtAxisValue(75, { unit: "pct", step: 25 }), "75 %");
  assert.equal(T.fmtAxisValue(7.5, { unit: "h", step: 0.5 }), "7,5 h");
  assert.equal(T.fmtAxisValue(72, { unit: "kg", step: 1 }), "72 kg");
  assert.equal(T.fmtAxisValue(2.5, { step: 2.5 }), "2,5");
  assert.equal(T.fmtAxisValue(-45, { unit: "eur", step: 100 }), "-45 €");
  assert.equal(T.fmtAxisValue(null, { unit: "eur" }), "—");
});

test("fmtAxisValue abrevia importes muy grandes para que quepan en el lateral", () => {
  const s = T.fmtAxisValue(1250000, { unit: "eur", step: 250000 });
  assert.match(s, /€$/);
  assert.ok(s.length <= 8, s);
});

/* ---------- Etiquetas del eje X ---------- */
test("planXLabels muestrea las fechas sin rotar en 320 px de gráfico", () => {
  const labels = Array.from({ length: 30 }, (_, i) => (i + 1) + " nov");
  const plan = T.planXLabels(labels, 300, 12);
  assert.equal(plan.rotate, false);
  assert.ok(plan.indices.length >= 4 && plan.indices.length <= 8);
  assert.equal(plan.indices[0], 0);
  assert.equal(plan.indices[plan.indices.length - 1], 29);
  assert.ok(plan.maxChars >= 6, "«29 nov» no se trunca");
});

test("planXLabels rota las categorías largas de barras y no las cortas", () => {
  const long = T.planXLabels(
    ["Alimentación", "Transporte", "Ocio y cultura", "Salud", "Hogar", "Ropa", "Viajes", "Otros gastos"],
    300, 12, { all: true });
  assert.equal(long.rotate, true);
  assert.equal(long.indices.length, 8);
  const short = T.planXLabels(["Ene", "Feb", "Mar", "Abr"], 300, 12, { all: true });
  assert.equal(short.rotate, false);
  assert.deepEqual(T.planXLabels([], 300, 12), { indices: [], rotate: false, maxChars: 0 });
  assert.deepEqual(T.xLabelPositions(["solo"], 6), [0]);
  assert.deepEqual(T.xLabelPositions([], 6), []);
});

/* ---------- Porcentajes y porciones redondas ---------- */
test("largestRemainderPcts suma exactamente 100,0", () => {
  for (const values of [[1, 1, 1], [420, 130, 90], [7, 13, 29, 51], [1], [3, 3, 3, 3, 3, 3, 3]]) {
    const pcts = T.largestRemainderPcts(values, 1);
    assert.equal(Math.round(pcts.reduce((a, b) => a + b, 0) * 10), 1000, values.join(","));
  }
  assert.deepEqual(T.largestRemainderPcts([0, 0], 1), [0, 0]);
});

test("pieSlices ordena, reparte ángulos y porcentajes que suman 100", () => {
  const { slices, total } = T.pieSlices([
    { label: "Ocio", value: 90 }, { label: "Alimentación", value: 420 }, { label: "Transporte", value: 130 }
  ]);
  assert.equal(total, 640);
  assert.deepEqual(slices.map((s) => s.label), ["Alimentación", "Transporte", "Ocio"]);
  assert.equal(Math.round(slices.reduce((a, s) => a + s.pct, 0) * 10), 1000);
  assert.equal(slices[0].startAngle, -Math.PI / 2);
  const sweep = slices.reduce((a, s) => a + (s.endAngle - s.startAngle), 0);
  assert.ok(Math.abs(sweep - Math.PI * 2) < 1e-9);
  assert.ok(slices.every((s) => /^#[0-9a-f]{6}$/i.test(s.color)));
});

test("pieSlices casos borde: todo cero, un solo valor, negativos y ceros fuera", () => {
  assert.deepEqual(T.pieSlices([{ label: "A", value: 0 }, { label: "B", value: 0 }]), { slices: [], total: 0 });
  assert.deepEqual(T.pieSlices([]), { slices: [], total: 0 });
  const single = T.pieSlices([{ label: "Único", value: 5 }]);
  assert.equal(single.slices.length, 1);
  assert.equal(single.slices[0].pct, 100);
  const mixed = T.pieSlices([
    { label: "Positivo", value: 10 }, { label: "Negativo", value: -4 }, { label: "Cero", value: 0 }
  ]);
  assert.deepEqual(mixed.slices.map((s) => s.label), ["Positivo"]);
});

test("pieSlices agrupa la cola en «Otros» y respeta colores dados", () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ label: "Cat " + (i + 1), value: 120 - i * 10 }));
  const { slices } = T.pieSlices(items, { maxSlices: 8 });
  assert.equal(slices.length, 8);
  assert.equal(slices[7].label, "Otros");
  assert.equal(slices[7].others, 5);
  assert.equal(Math.round(slices.reduce((a, s) => a + s.pct, 0) * 10), 1000);
  const colored = T.pieSlices([{ label: "A", value: 3, color: "#123456" }, { label: "B", value: 1 }]);
  assert.equal(colored.slices[0].color, "#123456");
});

test("fmtPctSlice y textOnColor", () => {
  assert.equal(T.fmtPctSlice(33.3), "33,3 %");
  assert.equal(T.fmtPctSlice(50), "50 %");
  assert.equal(T.textOnColor("#e8a87c"), "#3a2e26"); /* melocotón: texto oscuro */
  assert.equal(T.textOnColor("#c96f4a"), "#ffffff"); /* terracota: texto blanco */
});

/* ---------- Dibujo (ctx falso) ---------- */
test("líneas: el eje Y pinta los números con € y el X las fechas, sin recorte lateral", () => {
  const ctx = fakeCtx();
  Reports.charts.drawLineChart(ctx, 358, 230,
    [{ label: "Gastos", color: "#c96f4a", values: [120, 0, 340, 85, 1250, 60, 210] }],
    { labels: ["1 dic", "2 dic", "3 dic", "4 dic", "5 dic", "6 dic", "7 dic"], unit: "eur", minZero: true });
  const texts = textsOf(ctx);
  for (const expected of ["0 €", "250 €", "500 €", "750 €", "1000 €", "1250 €"]) assert.ok(texts.includes(expected), expected);
  assert.ok(texts.includes("1 dic") && texts.includes("7 dic"));
  /* Ninguna etiqueta del eje Y se sale por la izquierda del canvas. */
  for (const t of ctx.texts.filter((x) => x.align === "right")) {
    assert.ok(t.x - t.text.length * 6.5 >= -2, `«${t.text}» recortada`);
  }
});

test("barras: valores sobre cada barra, negativos bajo el cero y eje en %", () => {
  const ctx = fakeCtx();
  Reports.charts.drawBarChart(ctx, 358, 240, [
    { label: "Leer", value: 80 }, { label: "Correr", value: 45 }, { label: "Meditar", value: 100 }
  ], { unit: "pct" });
  const texts = textsOf(ctx);
  assert.ok(texts.includes("100 %") && texts.includes("80 %") && texts.includes("Leer"));

  const ctxNeg = fakeCtx();
  Reports.charts.drawBarChart(ctxNeg, 358, 240, [
    { label: "Alimentación", value: 420 }, { label: "Devolución", value: -45 }
  ], { unit: "eur" });
  assert.ok(textsOf(ctxNeg).includes("-45 €"));
  assert.ok(textsOf(ctxNeg).includes("0 €"));
});

test("donut con leyenda en canvas (ruta PDF): valores, porcentajes y centro", () => {
  const ctx = fakeCtx();
  const data = Reports.charts.drawDonutChart(ctx, 1100, 440, [
    { label: "Alimentación", value: 420 }, { label: "Transporte", value: 130 }, { label: "Ocio", value: 90 }
  ], {
    legend: true, scale: 1100 / 620, theme: "light",
    centerValue: "640 €", centerLabel: "Gasto total", fmtValue: (v) => v + " €"
  });
  assert.equal(data.total, 640);
  const texts = textsOf(ctx);
  assert.ok(texts.includes("Alimentación — 420 € (65,6 %)"));
  assert.ok(texts.includes("Transporte — 130 € (20,3 %)"));
  assert.ok(texts.includes("640 €") && texts.includes("Gasto total"));
  assert.ok(texts.includes("65,6 %"), "porcentaje dentro de la porción grande");
});

test("pie sin datos y tema oscuro: mensaje visible y colores del tema", () => {
  const ctxEmpty = fakeCtx();
  const data = Reports.charts.drawPieChart(ctxEmpty, 320, 260, [{ label: "A", value: 0 }], {});
  assert.equal(data.slices.length, 0);
  assert.match(textsOf(ctxEmpty).join(" "), /Sin datos para repartir/);

  const ctxDark = fakeCtx();
  Reports.charts.drawLineChart(ctxDark, 358, 230,
    [{ label: "Peso", values: [72, 71.5, 71] }],
    { labels: ["1 dic", "2 dic", "3 dic"], unit: "kg", theme: "dark" });
  const yLabels = ctxDark.texts.filter((t) => t.align === "right");
  assert.ok(yLabels.length >= 3);
  assert.ok(yLabels.every((t) => t.fill === "#a4b0a5"), "números en el muted del tema oscuro");
  assert.ok(textsOf(ctxDark).some((t) => /kg$/.test(t)));
});

/* ---------- Modelos de vista ---------- */
test("modelo de gastos: unidad € en ejes y anillas por categoría", () => {
  const vm = T.buildExpensesModel({
    transactions: [
      { type: "Gasto", category: "Alimentación", amount: 100, date: "2026-12-01" },
      { type: "Gasto", category: "Ocio", amount: 50, date: "2026-12-02" },
      { type: "Ingreso", category: "Nómina", amount: 900, date: "2026-12-01" }
    ]
  }, { start: "2026-12-01", end: "2026-12-31" }, false, money);
  assert.equal(vm.line.unit, "eur");
  assert.equal(vm.bar.unit, "eur");
  assert.equal(vm.pie.title, "Reparto por categoría");
  assert.equal(vm.pie.donut, true);
  assert.deepEqual(vm.pie.items.map((i) => i.label), ["Alimentación", "Ocio"]);
});

test("modelos de notas, sueño, peso y hábitos: redondo donde tiene sentido", () => {
  const grades = T.buildGradesModel({
    evaluations: [
      { student: "Alumno ficticio", subject: "Lengua", score: 4, maxScore: 10, date: "2026-12-01" },
      { student: "Alumno ficticio", subject: "Lengua", score: 9, maxScore: 10, date: "2026-12-02" }
    ]
  }, { start: "2026-12-01", end: "2026-12-31" }, false, money, {});
  assert.equal(grades.pie.title, "Notas por franja");
  assert.equal(grades.pie.items.reduce((a, i) => a + i.value, 0), 2);

  const sleep = T.buildMetricModel({
    healthMetrics: [
      { type: "sleep", value: 6.5, date: "2026-12-01" },
      { type: "sleep", value: 8.2, date: "2026-12-02" }
    ]
  }, { start: "2026-12-01", end: "2026-12-31" }, false, "sleep", "Sueño", "h", money);
  assert.equal(sleep.line.unit, "h");
  assert.equal(sleep.pie.title, "Noches por duración");
  assert.equal(sleep.pie.items.reduce((a, i) => a + i.value, 0), 2);

  const weight = T.buildMetricModel({
    healthMetrics: [{ type: "weight", value: 72, date: "2026-12-01" }]
  }, { start: "2026-12-01", end: "2026-12-31" }, false, "weight", "Peso", "kg", money);
  assert.equal(weight.line.unit, "kg");
  assert.equal(weight.pie, null, "el peso no es un reparto: sin gráfico redondo");

  const habits = T.buildHabitsModel({
    habits: [{ id: "h1", title: "Leer" }],
    habitChecks: { h1: { "2026-12-01": true, "2026-12-02": true } }
  }, { start: "2026-12-01", end: "2026-12-04" }, false);
  assert.equal(habits.bar.unit, "pct");
  assert.equal(habits.pie.centerValue, "50 %");
  assert.deepEqual(habits.pie.items.map((i) => i.value), [2, 2]);
});

/* ---------- API pública y estilo ---------- */
test("API pública de gráficos y sin confirm()/prompt() nativos", async () => {
  assert.equal(Reports.version, 2);
  for (const fn of ["drawLineChart", "drawBarChart", "drawPieChart", "drawDonutChart", "axisTicks", "pieSlices", "fmtAxisValue", "planXLabels"]) {
    assert.equal(typeof Reports.charts[fn], "function", fn);
  }
  assert.equal(Reports.charts.palette[0], "#c96f4a", "terracota primero en la paleta cálida");
  const src = await readFile(new URL("../reports.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bconfirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  assert.match(src, /rep-pie-legend/);
});
