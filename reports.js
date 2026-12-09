/* Mi Día 2.0 — Módulo Informes y gráficos.
   Representa los datos de la app en gráficos y los exporta a PDF.
   - Gastos por categoría (subgrupos) y evolución; notas de los alumnos;
     peso; sueño; cumplimiento de hábitos.
   - Comparativa por fechas: días, semanas, meses o periodo libre
     (fecha de inicio y fin), con comparación frente al periodo anterior.
   - PDF local: las páginas se dibujan en canvas en el dispositivo y se
     convierten a PDF con el generador propio (document-pdf.js). Nada se
     envía a ningún servidor (LOPD). El PDF incluye título, periodo,
     gráficos o tablas y fecha de generación.
   Los gráficos se dibujan con Canvas 2D, sin librerías externas, para que
   la app siga funcionando sin conexión y quepan en la pantalla del iPhone. */
(function () {
  "use strict";

  var VERSION = 1;

  var DATASETS = [
    { id: "expenses", name: "Gastos", icon: "💶", desc: "Gastos por categoría y evolución" },
    { id: "grades", name: "Notas", icon: "📝", desc: "Calificaciones de tus alumnos" },
    { id: "weight", name: "Peso", icon: "⚖️", desc: "Evolución del peso" },
    { id: "sleep", name: "Sueño", icon: "😴", desc: "Horas de sueño por día" },
    { id: "habits", name: "Hábitos", icon: "✔️", desc: "Cumplimiento de hábitos" }
  ];

  var PRESETS = [
    { id: "7d", name: "7 días", days: 7 },
    { id: "30d", name: "30 días", days: 30 },
    { id: "month", name: "Este mes", kind: "month" },
    { id: "prevmonth", name: "Mes anterior", kind: "prevmonth" },
    { id: "3m", name: "3 meses", days: 90 },
    { id: "12m", name: "12 meses", days: 365 },
    { id: "custom", name: "Periodo libre", kind: "custom" }
  ];

  var PALETTE = ["#5f7f5c", "#7a9cc6", "#cf9a3e", "#b85c50", "#4f9a94", "#8a7bb8", "#c06f9a", "#7a8a99", "#a3b86b", "#d97b4f"];
  var COLOR_PREV = "#9aa3ad";
  var MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

  /* ---------- Fechas (todo en fecha local, formato AAAA-MM-DD) ---------- */
  function pad(n) { return String(n).padStart(2, "0"); }
  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseISO(s) {
    if (!s) return null;
    var p = String(s).slice(0, 10).split("-");
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? null : d;
  }
  function todayISO() { return toISO(new Date()); }
  function addDaysISO(iso, n) { var d = parseISO(iso); if (!d) return iso; d.setDate(d.getDate() + n); return toISO(d); }
  function diffDays(a, b) { var da = parseISO(a), db = parseISO(b); if (!da || !db) return 0; return Math.round((db - da) / 86400000); }
  function shortDayLabel(iso) { var d = parseISO(iso); if (!d) return iso; return d.getDate() + " " + MONTHS_SHORT[d.getMonth()]; }
  function monthLabel(ym) { var p = String(ym).split("-"); if (p.length < 2) return ym; return MONTHS_SHORT[+p[1] - 1] + " " + p[0]; }
  function nextMonth(ym) { var p = String(ym).split("-"); var y = +p[0], m = +p[1]; m++; if (m > 12) { m = 1; y++; } return y + "-" + pad(m); }

  function resolveRange(preset, customStart, customEnd) {
    var end = todayISO(), start;
    if (preset === "custom") {
      return { start: customStart || addDaysISO(end, -29), end: customEnd || end };
    }
    if (preset === "7d") start = addDaysISO(end, -6);
    else if (preset === "30d") start = addDaysISO(end, -29);
    else if (preset === "month") start = end.slice(0, 8) + "01";
    else if (preset === "prevmonth") {
      var d = parseISO(end); d.setDate(1); d.setMonth(d.getMonth() - 1);
      start = toISO(d);
      end = toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    }
    else if (preset === "3m") start = addDaysISO(end, -89);
    else if (preset === "12m") start = addDaysISO(end, -364);
    else start = addDaysISO(end, -29);
    return { start: start, end: end };
  }
  function previousRange(range) {
    var len = diffDays(range.start, range.end);
    return { start: addDaysISO(range.start, -(len + 1)), end: addDaysISO(range.start, -1) };
  }

  /* ---------- Agregación (funciones puras, probables en node --test) ---------- */
  function inRange(dateStr, start, end) {
    var d = String(dateStr || "").slice(0, 10);
    return !!d && d >= start && d <= end;
  }
  function filterRange(items, start, end) {
    return (items || []).filter(function (x) { return inRange(x.date, start, end); });
  }
  function sumBy(items, keyFn, valFn) {
    var out = {};
    (items || []).forEach(function (x) {
      var k = keyFn(x) || "Sin categoría";
      out[k] = (out[k] || 0) + valFn(x);
    });
    return out;
  }
  function sortedEntries(map) {
    return Object.keys(map).map(function (k) { return { label: k, value: map[k] }; })
      .sort(function (a, b) { return b.value - a.value; });
  }
  function bucketize(items, start, end, valFn) {
    var days = diffDays(start, end) + 1, buckets = [], i;
    var gran = days <= 31 ? "day" : days <= 120 ? "week" : "month";
    if (gran === "day") {
      for (i = 0; i < days; i++) {
        var d = addDaysISO(start, i);
        buckets.push({ key: d, end: d, label: shortDayLabel(d), total: 0, count: 0 });
      }
    } else if (gran === "week") {
      var cur = start;
      while (cur <= end) {
        var wEnd = addDaysISO(cur, 6); if (wEnd > end) wEnd = end;
        buckets.push({ key: cur, end: wEnd, label: "Sem. " + shortDayLabel(cur), total: 0, count: 0 });
        cur = addDaysISO(wEnd, 1);
      }
    } else {
      var ym = start.slice(0, 7);
      while (ym <= end.slice(0, 7)) {
        buckets.push({ key: ym + "-01", end: ym + "-28", label: monthLabel(ym), total: 0, count: 0, month: ym });
        ym = nextMonth(ym);
      }
    }
    (items || []).forEach(function (x) {
      var d = String(x.date || "").slice(0, 10);
      var b = null;
      for (var j = 0; j < buckets.length; j++) {
        if (gran === "month") { if (d.slice(0, 7) === buckets[j].month) { b = buckets[j]; break; } }
        else if (d >= buckets[j].key && d <= buckets[j].end) { b = buckets[j]; break; }
      }
      if (b) { b.total += valFn(x); b.count++; }
    });
    return { granularity: gran, buckets: buckets };
  }
  function bucketAvgs(b) { return b.buckets.map(function (x) { return x.count ? x.total / x.count : null; }); }
  function bucketTotals(b) { return b.buckets.map(function (x) { return x.total; }); }
  function bucketLabels(b) { return b.buckets.map(function (x) { return x.label; }); }
  function sumValues(items, valFn) {
    return (items || []).reduce(function (acc, x) { var v = valFn(x); return acc + (isFinite(v) ? v : 0); }, 0);
  }
  function avgValues(items, valFn) {
    var vals = (items || []).map(valFn).filter(function (v) { return isFinite(v); });
    if (!vals.length) return null;
    return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
  }
  function minMax(items, valFn) {
    var vals = (items || []).map(valFn).filter(function (v) { return isFinite(v); });
    if (!vals.length) return { min: null, max: null };
    return { min: Math.min.apply(null, vals), max: Math.max.apply(null, vals) };
  }
  function compareValues(cur, prev) {
    var delta = cur - prev;
    var pct = prev ? (delta / Math.abs(prev)) * 100 : (cur ? 100 : 0);
    return { cur: cur, prev: prev, delta: delta, pct: pct };
  }
  function grade10(x) {
    var max = Number(x.maxScore) || 10;
    var s = Number(x.score);
    if (!isFinite(s) || max <= 0) return null;
    return s / max * 10;
  }
  function amountOf(x) { var v = Number(x.amount); return isFinite(v) ? v : 0; }
  function sleepHours(x) {
    var v = Number(x.value);
    if (!isFinite(v)) return null;
    if (String(x.unit || "").toLowerCase() === "min") return v / 60;
    return v > 24 ? v / 60 : v;
  }
  function weightKg(x) { var v = Number(x.value); return isFinite(v) ? v : null; }

  function fmtMoneyFallback(n) {
    return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
  }
  function fmtNum(n, digits) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return Number(n).toLocaleString("es-ES", { maximumFractionDigits: digits === undefined ? 1 : digits, minimumFractionDigits: 0 });
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return (n > 0 ? "+" : "") + Number(n).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " %";
  }
  function escHtml(s) {
    return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- Gráficos (Canvas 2D, sin librerías) ---------- */
  function niceCeil(v) {
    if (!isFinite(v) || v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var n = v / p;
    var m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return m * p;
  }
  function yTicks(min, max, count) {
    var step = niceCeil((max - min) / (count || 4)) || 1;
    var start = Math.floor(min / step) * step, out = [];
    for (var v = start; v <= max + 0.0001; v += step) out.push(v);
    if (out.length < 2) out.push(start + step);
    return out;
  }
  function drawAxes(ctx, w, h, scale, pad, ticks, fmtY) {
    var fs = 12 * scale;
    ctx.font = fs + "px sans-serif";
    ctx.fillStyle = "#6b7280";
    ctx.strokeStyle = "#e3e6ea";
    ctx.lineWidth = 1 * scale;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ticks.forEach(function (t) {
      var y = pad.t + (h - pad.b - pad.t) * (1 - (t - ticks._min) / (ticks._max - ticks._min));
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(fmtY(t), pad.l - 6 * scale, y);
    });
  }
  function xLabelPositions(labels, maxCount) {
    var step = Math.max(1, Math.ceil(labels.length / maxCount));
    var out = [];
    for (var i = 0; i < labels.length; i += step) out.push(i);
    if (out[out.length - 1] !== labels.length - 1) out.push(labels.length - 1);
    return out;
  }
  function drawLineChart(ctx, w, h, series, opts) {
    opts = opts || {};
    var scale = opts.scale || 1;
    var pad = { l: 52 * scale, r: 12 * scale, t: 14 * scale, b: 28 * scale };
    var labels = opts.labels || [];
    var all = [];
    series.forEach(function (s) { (s.values || []).forEach(function (v) { if (v !== null && v !== undefined && isFinite(v)) all.push(v); }); });
    if (!all.length) { drawEmpty(ctx, w, h, "Sin datos en este periodo"); return; }
    var min = opts.minZero ? 0 : Math.min.apply(null, all);
    var max = Math.max.apply(null, all);
    if (max - min < 0.0001) { max = min + 1; }
    if (!opts.minZero) { var padY = (max - min) * 0.12 || 1; min -= padY; max += padY; }
    var ticks = yTicks(min, max, 4); ticks._min = ticks[0]; ticks._max = ticks[ticks.length - 1];
    if (opts.minZero) { ticks._min = 0; }
    var yOf = function (v) { return pad.t + (h - pad.b - pad.t) * (1 - (v - ticks._min) / (ticks._max - ticks._min)); };
    var xOf = function (i) { return labels.length > 1 ? pad.l + (w - pad.l - pad.r) * i / (labels.length - 1) : (pad.l + w - pad.r) / 2; };
    drawAxes(ctx, w, h, scale, pad, ticks, opts.fmtY || fmtNum);
    ctx.font = (12 * scale) + "px sans-serif";
    ctx.fillStyle = "#6b7280"; ctx.textAlign = "center"; ctx.textBaseline = "top";
    xLabelPositions(labels, 6).forEach(function (i) { ctx.fillText(String(labels[i]).slice(0, 12), xOf(i), h - 22 * scale); });
    series.forEach(function (s) {
      ctx.strokeStyle = s.color || PALETTE[0];
      ctx.lineWidth = 2 * scale;
      ctx.setLineDash(s.dashed ? [5 * scale, 4 * scale] : []);
      ctx.beginPath();
      var started = false;
      (s.values || []).forEach(function (v, i) {
        if (v === null || v === undefined || !isFinite(v)) { started = false; return; }
        if (!started) { ctx.moveTo(xOf(i), yOf(v)); started = true; } else ctx.lineTo(xOf(i), yOf(v));
      });
      ctx.stroke();
      ctx.setLineDash([]);
      if (!s.dashed) {
        ctx.fillStyle = s.color || PALETTE[0];
        (s.values || []).forEach(function (v, i) {
          if (v === null || v === undefined || !isFinite(v)) return;
          ctx.beginPath(); ctx.arc(xOf(i), yOf(v), 3 * scale, 0, Math.PI * 2); ctx.fill();
        });
      }
    });
  }
  function drawBarChart(ctx, w, h, items, opts) {
    opts = opts || {};
    var scale = opts.scale || 1;
    var pad = { l: 52 * scale, r: 12 * scale, t: 22 * scale, b: 28 * scale };
    if (!items.length) { drawEmpty(ctx, w, h, "Sin datos en este periodo"); return; }
    var max = Math.max.apply(null, items.map(function (x) { return x.value; }));
    if (!isFinite(max) || max <= 0) max = 1;
    var ticks = yTicks(0, max, 4); ticks._min = 0; ticks._max = ticks[ticks.length - 1];
    drawAxes(ctx, w, h, scale, pad, ticks, opts.fmtY || fmtNum);
    var slot = (w - pad.l - pad.r) / items.length;
    var barW = Math.min(slot * 0.62, 52 * scale);
    ctx.font = (11 * scale) + "px sans-serif";
    items.forEach(function (item, i) {
      var x = pad.l + slot * i + (slot - barW) / 2;
      var yTop = pad.t + (h - pad.b - pad.t) * (1 - item.value / ticks._max);
      ctx.fillStyle = item.color || PALETTE[i % PALETTE.length];
      ctx.fillRect(x, yTop, barW, (h - pad.b) - yTop);
      ctx.fillStyle = "#374151";
      ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText((opts.fmtY || fmtNum)(item.value), x + barW / 2, yTop - 4 * scale);
      ctx.fillStyle = "#6b7280"; ctx.textBaseline = "top";
      ctx.fillText(String(item.label).slice(0, 12), x + barW / 2, h - 22 * scale);
    });
  }
  function drawEmpty(ctx, w, h, msg) {
    ctx.clearRect(0, 0, w, h);
    ctx.font = "14px sans-serif"; ctx.fillStyle = "#6b7280";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(msg, w / 2, h / 2);
  }
  function fitCanvas(canvas, heightCss) {
    var dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
    var w = (canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || 320);
    var h = heightCss || 220;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.height = h + "px";
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  /* ---------- Estilos propios del módulo (no toca styles.css) ---------- */
  var STYLES_ID = "mi-dia-reports-styles";
  function injectStyles() {
    if (typeof document === "undefined" || document.getElementById(STYLES_ID)) return;
    var style = document.createElement("style");
    style.id = STYLES_ID;
    style.textContent = [
      ".rep-root .rep-chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}",
      ".rep-root .rep-chip{min-height:44px;padding:10px 14px;border:1px solid var(--border,#d8dee6);border-radius:999px;background:var(--surface,#fff);color:var(--text,#1f2937);font-size:16px;cursor:pointer}",
      ".rep-root .rep-chip.active{background:var(--accent,#5f7f5c);color:#fff;border-color:var(--accent,#5f7f5c)}",
      ".rep-root .rep-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0}",
      ".rep-root .rep-field label{display:block;font-size:14px;color:var(--muted,#6b7280);margin-bottom:4px}",
      ".rep-root .rep-field input,.rep-root .rep-field select{width:100%;min-height:44px;font-size:16px;padding:10px 12px;border:1px solid var(--border,#d8dee6);border-radius:10px;background:var(--surface,#fff);color:var(--text,#1f2937);box-sizing:border-box}",
      ".rep-root .rep-check{display:flex;align-items:center;gap:10px;min-height:44px;font-size:16px}",
      ".rep-root .rep-check input{width:22px;height:22px}",
      ".rep-root canvas.rep-chart{width:100%;display:block}",
      ".rep-root .rep-legend{display:flex;flex-wrap:wrap;gap:14px;font-size:14px;color:var(--muted,#6b7280);margin:6px 0 2px}",
      ".rep-root .rep-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}",
      ".rep-root .rep-summary{display:grid;grid-template-columns:1fr 1fr;gap:10px}",
      ".rep-root .rep-stat{background:var(--surface-muted,#f3f4f6);border-radius:12px;padding:12px}",
      ".rep-root .rep-stat b{display:block;font-size:20px}",
      ".rep-root .rep-stat span{font-size:14px;color:var(--muted,#6b7280)}",
      ".rep-root .rep-stat small{display:block;font-size:13px;color:var(--muted,#6b7280)}",
      ".rep-root .rep-table{width:100%;border-collapse:collapse;font-size:15px}",
      ".rep-root .rep-table th,.rep-root .rep-table td{padding:9px 6px;border-bottom:1px solid var(--border,#e5e7eb);text-align:left}",
      ".rep-root .rep-table td:last-child,.rep-root .rep-table th:last-child{text-align:right}",
      ".rep-root .rep-note{font-size:14px;color:var(--muted,#6b7280)}",
      ".rep-root .rep-actions{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}",
      ".rep-root .rep-actions .btn{min-height:44px;font-size:16px}",
      "@media(max-width:650px){.rep-root .rep-grid{grid-template-columns:1fr 1fr}.rep-root .rep-summary{grid-template-columns:1fr 1fr}}"
    ].join("\n");
    document.head.appendChild(style);
  }

  /* ---------- Modelos de vista por conjunto de datos ---------- */
  function buildExpensesModel(api, range, compare, money) {
    var all = (api.transactions || []).filter(function (x) { return x.type === "Gasto"; });
    var income = (api.transactions || []).filter(function (x) { return x.type === "Ingreso"; });
    var items = filterRange(all, range.start, range.end);
    var incItems = filterRange(income, range.start, range.end);
    var total = sumValues(items, amountOf);
    var totalInc = sumValues(incItems, amountOf);
    var days = diffDays(range.start, range.end) + 1;
    var byCat = sortedEntries(sumBy(items, function (x) { return x.category || "Otros"; }, amountOf));
    var buckets = bucketize(items, range.start, range.end, amountOf);
    var prev = null;
    if (compare) {
      var pr = previousRange(range);
      var prevItems = filterRange(all, pr.start, pr.end);
      var prevBuckets = bucketize(prevItems, pr.start, pr.end, amountOf);
      prev = { range: pr, total: sumValues(prevItems, amountOf), buckets: prevBuckets };
    }
    var lineSeries = [{ label: "Este periodo", color: PALETTE[0], values: bucketTotals(buckets) }];
    if (prev) lineSeries.push({ label: "Periodo anterior", color: COLOR_PREV, dashed: true, values: bucketTotals(prev.buckets) });
    var cmp = compare ? compareValues(total, prev.total) : null;
    var summary = [
      { k: "Gasto total", v: money(total), sub: items.length + " gastos · " + money(total / Math.max(1, days)) + " al día" },
      { k: "Ingresos", v: money(totalInc), sub: incItems.length + " ingresos en el periodo" },
      { k: "Categoría principal", v: byCat.length ? byCat[0].label : "—", sub: byCat.length ? money(byCat[0].value) + " · " + fmtPct(total ? byCat[0].value / total * 100 : 0) + " del total" : "Sin gastos" }
    ];
    if (cmp) summary.push({ k: "Frente al periodo anterior", v: fmtPct(cmp.pct), sub: money(cmp.prev) + " → " + money(cmp.cur) + (cmp.delta >= 0 ? " · gastas más" : " · gastas menos") });
    return {
      title: "Gastos", empty: !items.length,
      emptyHint: "No hay gastos registrados en este periodo. Añade gastos en la sección Gastos y vuelve aquí para verlos.",
      summary: summary,
      line: { labels: bucketLabels(buckets), series: lineSeries, fmtY: money, minZero: true },
      bar: { items: byCat.slice(0, 8).map(function (c, i) { return { label: c.label, value: Math.round(c.value * 100) / 100, color: PALETTE[i % PALETTE.length] }; }), fmtY: money },
      table: {
        headers: ["Categoría", "Importe", "%"],
        rows: byCat.map(function (c) { return [c.label, money(c.value), fmtPct(total ? c.value / total * 100 : 0)]; })
      }
    };
  }
  function buildGradesModel(api, range, compare, money, state) {
    var items = filterRange(api.evaluations || [], range.start, range.end);
    if (state && state.gradeStudent) items = items.filter(function (x) { return (x.student || "") === state.gradeStudent; });
    if (state && state.gradeSubject) items = items.filter(function (x) { return (x.subject || "") === state.gradeSubject; });
    var avg = avgValues(items, grade10);
    var mm = minMax(items, grade10);
    var buckets = bucketize(items, range.start, range.end, function (x) { return grade10(x) || 0; });
    var byStudent = sortedEntries(sumBy(items, function (x) { return x.student || "Sin alumno"; }, function (x) { return grade10(x) || 0; }))
      .map(function (e) { var n = items.filter(function (x) { return (x.student || "Sin alumno") === e.label; }).length; return { label: e.label, value: Math.round(e.value / Math.max(1, n) * 10) / 10, count: n }; });
    var bySubject = sortedEntries(sumBy(items, function (x) { return x.subject || "Sin asignatura"; }, function (x) { return grade10(x) || 0; }))
      .map(function (e) { var n = items.filter(function (x) { return (x.subject || "Sin asignatura") === e.label; }).length; return { label: e.label, value: Math.round(e.value / Math.max(1, n) * 10) / 10, count: n }; });
    var lineSeries = [{ label: "Nota media", color: PALETTE[1], values: bucketAvgs(buckets) }];
    var prev = null;
    if (compare) {
      var pr = previousRange(range);
      var prevItems = filterRange(api.evaluations || [], pr.start, pr.end);
      prev = { range: pr, avg: avgValues(prevItems, grade10) };
      lineSeries.push({ label: "Periodo anterior", color: COLOR_PREV, dashed: true, values: bucketAvgs(bucketize(prevItems, pr.start, pr.end, function (x) { return grade10(x) || 0; })) });
    }
    var summary = [
      { k: "Nota media", v: avg === null ? "—" : fmtNum(avg, 2) + " / 10", sub: items.length + " evaluaciones en el periodo" },
      { k: "Nota más alta", v: mm.max === null ? "—" : fmtNum(mm.max, 2) + " / 10", sub: "Nota más baja: " + (mm.min === null ? "—" : fmtNum(mm.min, 2) + " / 10") },
      { k: "Alumnos", v: String(new Set(items.map(function (x) { return x.student || ""; })).size), sub: "Asignaturas: " + new Set(items.map(function (x) { return x.subject || ""; })).size }
    ];
    if (prev) summary.push({ k: "Frente al periodo anterior", v: prev.avg === null || avg === null ? "—" : fmtNum(avg - prev.avg, 2) + " puntos", sub: "Media anterior: " + (prev.avg === null ? "—" : fmtNum(prev.avg, 2) + " / 10") });
    var barItems = (state && state.gradeStudent ? bySubject : byStudent).slice(0, 8).map(function (e, i) {
      return { label: e.label, value: e.value, color: PALETTE[i % PALETTE.length] };
    });
    return {
      title: "Notas", empty: !items.length,
      emptyHint: "No hay evaluaciones en este periodo. Añade notas en Clases particulares y vuelve aquí para verlas.",
      summary: summary,
      line: { labels: bucketLabels(buckets), series: lineSeries, fmtY: function (v) { return fmtNum(v, 1); }, minZero: false },
      bar: { items: barItems, fmtY: function (v) { return fmtNum(v, 1); } },
      table: {
        headers: ["Fecha", "Alumno", "Nota"],
        rows: items.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); }).slice(0, 15).map(function (x) {
          return [x.date || "", (x.student || "") + (x.subject ? " · " + x.subject : ""), (grade10(x) === null ? "—" : fmtNum(grade10(x), 2) + " / 10")];
        })
      }
    };
  }
  function buildMetricModel(api, range, compare, type, title, unitLabel, money) {
    var items = filterRange((api.healthMetrics || []).filter(function (x) { return x.type === type; }), range.start, range.end)
      .slice().sort(function (a, b) { return (a.date || "").localeCompare(b.date || ""); });
    var valFn = type === "sleep" ? sleepHours : weightKg;
    var vals = items.map(valFn).filter(function (v) { return v !== null && isFinite(v); });
    var avg = vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : null;
    var mm = minMax(items, valFn);
    var buckets = bucketize(items, range.start, range.end, function (x) { return valFn(x) || 0; });
    var first = vals.length ? vals[0] : null, last = vals.length ? vals[vals.length - 1] : null;
    var prev = null;
    if (compare) {
      var pr = previousRange(range);
      var prevItems = filterRange((api.healthMetrics || []).filter(function (x) { return x.type === type; }), pr.start, pr.end);
      prev = { range: pr, avg: avgValues(prevItems, valFn) };
    }
    var lineSeries = [{ label: title, color: type === "sleep" ? PALETTE[5] : PALETTE[3], values: bucketAvgs(buckets) }];
    if (prev) {
      var prevBuckets = bucketize(filterRange((api.healthMetrics || []).filter(function (x) { return x.type === type; }), prev.range.start, prev.range.end), prev.range.start, prev.range.end, function (x) { return valFn(x) || 0; });
      lineSeries.push({ label: "Periodo anterior", color: COLOR_PREV, dashed: true, values: bucketAvgs(prevBuckets) });
    }
    var summary = [
      { k: "Media", v: avg === null ? "—" : fmtNum(avg, 1) + " " + unitLabel, sub: items.length + " registros en el periodo" },
      { k: "Mínimo", v: mm.min === null ? "—" : fmtNum(mm.min, 1) + " " + unitLabel, sub: "Máximo: " + (mm.max === null ? "—" : fmtNum(mm.max, 1) + " " + unitLabel) },
      { k: "Evolución", v: (first === null || last === null) ? "—" : fmtNum(last - first, 1) + " " + unitLabel, sub: "De " + (first === null ? "—" : fmtNum(first, 1)) + " a " + (last === null ? "—" : fmtNum(last, 1)) + " " + unitLabel }
    ];
    if (type === "sleep") {
      var shortNights = vals.filter(function (v) { return v < 7; }).length;
      summary.push({ k: "Noches de menos de 7 h", v: String(shortNights), sub: "De " + vals.length + " noches registradas" });
    }
    if (prev) summary.push({ k: "Frente al periodo anterior", v: prev.avg === null || avg === null ? "—" : fmtNum(avg - prev.avg, 1) + " " + unitLabel, sub: "Media anterior: " + (prev.avg === null ? "—" : fmtNum(prev.avg, 1) + " " + unitLabel) });
    return {
      title: title, empty: !items.length,
      emptyHint: "No hay registros de " + title.toLowerCase() + " en este periodo. Añade mediciones en Mi espacio (salud) y vuelve aquí para verlas.",
      summary: summary,
      line: { labels: bucketLabels(buckets), series: lineSeries, fmtY: function (v) { return fmtNum(v, 1); }, minZero: false },
      bar: { items: [], fmtY: function (v) { return fmtNum(v, 1); } },
      table: {
        headers: ["Fecha", title],
        rows: items.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); }).slice(0, 15).map(function (x) {
          return [x.date || "", (valFn(x) === null ? "—" : fmtNum(valFn(x), 1) + " " + unitLabel)];
        })
      }
    };
  }
  function buildHabitsModel(api, range, compare) {
    var habits = api.habits || [];
    var checks = api.habitChecks || {};
    var days = diffDays(range.start, range.end) + 1;
    var perHabit = habits.map(function (h) {
      var done = 0;
      var hc = checks[h.id] || {};
      for (var i = 0; i < days; i++) {
        var d = addDaysISO(range.start, i);
        if (hc[d]) done++;
      }
      return { label: h.title || "Hábito", done: done, days: days, pct: days ? Math.round(done / days * 100) : 0 };
    });
    var totalDone = perHabit.reduce(function (a, x) { return a + x.done; }, 0);
    var dailyItems = [];
    for (var i = 0; i < days; i++) {
      var d = addDaysISO(range.start, i), n = 0;
      habits.forEach(function (h) { if ((checks[h.id] || {})[d]) n++; });
      dailyItems.push({ date: d, amount: n });
    }
    var buckets = bucketize(dailyItems, range.start, range.end, function (x) { return x.amount; });
    var prev = null;
    if (compare) {
      var pr = previousRange(range);
      var prevDays = diffDays(pr.start, pr.end) + 1, prevDone = 0;
      habits.forEach(function (h) {
        var hc = checks[h.id] || {};
        for (var j = 0; j < prevDays; j++) { if (hc[addDaysISO(pr.start, j)]) prevDone++; }
      });
      prev = { range: pr, done: prevDone };
    }
    var avgPct = perHabit.length ? Math.round(perHabit.reduce(function (a, x) { return a + x.pct; }, 0) / perHabit.length) : 0;
    var best = perHabit.slice().sort(function (a, b) { return b.pct - a.pct; })[0];
    var summary = [
      { k: "Cumplimiento medio", v: perHabit.length ? avgPct + " %" : "—", sub: totalDone + " días completados en el periodo" },
      { k: "Mejor hábito", v: best ? best.label : "—", sub: best ? best.done + " de " + best.days + " días (" + best.pct + " %)" : "Sin hábitos" },
      { k: "Hábitos seguidos", v: String(habits.length), sub: days + " días en el periodo" }
    ];
    if (prev) summary.push({ k: "Frente al periodo anterior", v: fmtPct(totalDone && prev.done ? (totalDone - prev.done) / Math.max(1, prev.done) * 100 : (totalDone ? 100 : 0)), sub: prev.done + " días completados en el periodo anterior" });
    return {
      title: "Hábitos", empty: !habits.length,
      emptyHint: "No tienes hábitos creados. Crea hábitos en la sección Hábitos y vuelve aquí para ver su cumplimiento.",
      summary: summary,
      line: { labels: bucketLabels(buckets), series: [{ label: "Hábitos completados", color: PALETTE[4], values: bucketTotals(buckets) }], fmtY: function (v) { return fmtNum(v, 0); }, minZero: true },
      bar: { items: perHabit.slice(0, 8).map(function (x, i) { return { label: x.label, value: x.pct, color: PALETTE[i % PALETTE.length] }; }), fmtY: function (v) { return fmtNum(v, 0) + " %"; } },
      table: {
        headers: ["Hábito", "Días", "%"],
        rows: perHabit.map(function (x) { return [x.label, x.done + " de " + x.days, x.pct + " %"]; })
      }
    };
  }
  function buildModel(api, state, money) {
    var range = resolveRange(state.preset, state.customStart, state.customEnd);
    var ds = state.dataset;
    if (ds === "expenses") return { range: range, vm: buildExpensesModel(api, range, state.compare, money) };
    if (ds === "grades") return { range: range, vm: buildGradesModel(api, range, state.compare, money, state) };
    if (ds === "weight") return { range: range, vm: buildMetricModel(api, range, state.compare, "weight", "Peso", "kg", money) };
    if (ds === "sleep") return { range: range, vm: buildMetricModel(api, range, state.compare, "sleep", "Sueño", "h", money) };
    if (ds === "habits") return { range: range, vm: buildHabitsModel(api, range, state.compare) };
    return { range: range, vm: buildExpensesModel(api, range, state.compare, money) };
  }

  /* ---------- Interfaz ---------- */
  var rootEl = null, api = null;
  var state = { dataset: "expenses", preset: "30d", customStart: "", customEnd: "", compare: true, gradeStudent: "", gradeSubject: "" };
  var currentModel = null;

  function moneyFmt(n) { return api && typeof api.money === "function" ? api.money(n) : fmtMoneyFallback(n); }
  function dateFmt(iso) { return api && typeof api.dateText === "function" ? api.dateText(iso) : iso; }
  function esc(s) { return api && typeof api.esc === "function" ? api.esc(s) : escHtml(s); }
  function say(msg) { if (api && typeof api.toast === "function") api.toast(msg); }

  function datasetName(id) { var d = DATASETS.filter(function (x) { return x.id === id; })[0]; return d ? d.name : id; }
  function rangeLabel(range) { return dateFmt(range.start) + " – " + dateFmt(range.end); }

  function render() {
    if (!rootEl) return;
    var built = buildModel(api, state, moneyFmt);
    currentModel = built;
    var range = built.range, vm = built.vm;
    var ds = DATASETS.map(function (d) {
      return '<button type="button" class="rep-chip' + (state.dataset === d.id ? " active" : "") + '" data-dataset="' + d.id + '">' + d.icon + " " + d.name + "</button>";
    }).join("");
    var presets = PRESETS.map(function (p) {
      return '<button type="button" class="rep-chip' + (state.preset === p.id ? " active" : "") + '" data-preset="' + p.id + '">' + p.name + "</button>";
    }).join("");
    var gradeFilters = "";
    if (state.dataset === "grades") {
      var students = Array.from(new Set((api.evaluations || []).map(function (x) { return x.student || ""; }).filter(Boolean))).sort();
      var subjects = Array.from(new Set((api.evaluations || []).map(function (x) { return x.subject || ""; }).filter(Boolean))).sort();
      gradeFilters = '<div class="rep-grid">' +
        '<div class="rep-field"><label for="repStudent">Alumno</label><select id="repStudent" data-grade-student><option value="">Todos</option>' +
        students.map(function (s) { return '<option value="' + esc(s) + '"' + (state.gradeStudent === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + "</select></div>" +
        '<div class="rep-field"><label for="repSubject">Asignatura</label><select id="repSubject" data-grade-subject><option value="">Todas</option>' +
        subjects.map(function (s) { return '<option value="' + esc(s) + '"' + (state.gradeSubject === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + "</select></div></div>";
    }
    var summary = vm.summary.map(function (s) {
      return '<div class="rep-stat"><b>' + esc(s.v) + "</b><span>" + esc(s.k) + "</span><small>" + esc(s.sub || "") + "</small></div>";
    }).join("");
    var legend = "";
    if (vm.line && vm.line.series.length > 1) {
      legend = '<div class="rep-legend">' + vm.line.series.map(function (s) {
        return '<span><i style="background:' + (s.color || PALETTE[0]) + '"></i>' + esc(s.label) + "</span>";
      }).join("") + "</div>";
    }
    var table = "";
    if (vm.table && vm.table.rows.length) {
      table = '<section class="card"><h2>Detalle</h2><div style="overflow-x:auto"><table class="rep-table"><thead><tr>' +
        vm.table.headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        vm.table.rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") +
        "</tbody></table></div></section>";
    }
    rootEl.innerHTML =
      '<section class="card"><h2>📊 Informes y gráficos</h2>' +
      '<p class="rep-note">Tus datos se representan y se exportan en este dispositivo. Nada se envía a ningún servidor.</p>' +
      '<div class="rep-chips">' + ds + "</div>" +
      '<div class="rep-chips">' + presets + "</div>" +
      (state.preset === "custom" ?
        '<div class="rep-grid"><div class="rep-field"><label for="repFrom">Desde</label><input id="repFrom" type="date" lang="es-ES" data-custom-start value="' + esc(range.start) + '"></div>' +
        '<div class="rep-field"><label for="repTo">Hasta</label><input id="repTo" type="date" lang="es-ES" data-custom-end value="' + esc(range.end) + '"></div></div>' : "") +
      '<label class="rep-check"><input type="checkbox" data-compare' + (state.compare ? " checked" : "") + '> Comparar con el periodo anterior</label>' +
      gradeFilters +
      '<p class="rep-note">Periodo: <b>' + esc(rangeLabel(range)) + "</b></p>" +
      '<div class="rep-actions"><button type="button" class="btn primary" data-action="pdf">⬇ Descargar PDF</button></div>' +
      "</section>" +
      (vm.empty ? '<section class="card"><h2>' + esc(vm.title) + "</h2><p>" + esc(vm.emptyHint) + "</p></section>" :
        '<section class="card"><h2>' + esc(vm.title) + " · " + esc(rangeLabel(range)) + '</h2><div class="rep-summary">' + summary + "</div></section>" +
        '<section class="card"><h2>Evolución</h2>' + legend + '<canvas class="rep-chart" data-chart="line"></canvas></section>' +
        (vm.bar.items.length ? '<section class="card"><h2>Desglose</h2><canvas class="rep-chart" data-chart="bar"></canvas></section>' : "") +
        table);
    requestAnimationFrame(drawCharts);
  }

  function drawCharts() {
    if (!rootEl || !currentModel) return;
    var vm = currentModel.vm;
    var lineCanvas = rootEl.querySelector('[data-chart="line"]');
    if (lineCanvas && vm.line) {
      var fit = fitCanvas(lineCanvas, 220);
      drawLineChart(fit.ctx, fit.w, fit.h, vm.line.series, { labels: vm.line.labels, fmtY: vm.line.fmtY, minZero: vm.line.minZero });
    }
    var barCanvas = rootEl.querySelector('[data-chart="bar"]');
    if (barCanvas && vm.bar && vm.bar.items.length) {
      var fitB = fitCanvas(barCanvas, 220);
      drawBarChart(fitB.ctx, fitB.w, fitB.h, vm.bar.items, { fmtY: vm.bar.fmtY });
    }
  }

  /* ---------- Exportación a PDF (local, con document-pdf.js) ---------- */
  function drawChartToCanvas(kind, vm, w, h) {
    var canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    var scale = w / 620;
    if (kind === "line") drawLineChart(ctx, w, h, vm.line.series, { labels: vm.line.labels, fmtY: vm.line.fmtY, minZero: vm.line.minZero, scale: scale });
    else drawBarChart(ctx, w, h, vm.bar.items, { fmtY: vm.bar.fmtY, scale: scale });
    return canvas;
  }
  function renderPdfPage(vm, range, pageIndex, generatedAt) {
    var W = 1240, H = 1754, M = 70;
    var page = document.createElement("canvas");
    page.width = W; page.height = H;
    var ctx = page.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#1f2937"; ctx.textBaseline = "alphabetic";
    var y = M + 40;
    ctx.font = "bold 44px sans-serif";
    ctx.fillText("Mi Día 2.0 — Informe de " + vm.title, M, y);
    y += 52;
    ctx.font = "28px sans-serif"; ctx.fillStyle = "#6b7280";
    ctx.fillText("Periodo: " + range.start + " a " + range.end + "   ·   Generado: " + generatedAt, M, y);
    y += 30;
    ctx.strokeStyle = "#5f7f5c"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke();
    y += 56;
    ctx.font = "bold 32px sans-serif"; ctx.fillStyle = "#1f2937";
    if (pageIndex === 0) {
      ctx.fillText("Resumen", M, y); y += 54;
      ctx.font = "28px sans-serif";
      vm.summary.forEach(function (s) {
        ctx.fillStyle = "#1f2937";
        ctx.fillText(s.k + ":  " + s.v, M, y);
        y += 42;
        ctx.fillStyle = "#6b7280"; ctx.font = "24px sans-serif";
        ctx.fillText(String(s.sub || "").slice(0, 90), M, y);
        ctx.font = "28px sans-serif";
        y += 52;
      });
      var chart = drawChartToCanvas("line", vm, 1100, 520);
      ctx.drawImage(chart, M, y, 1100, 520);
      y += 560;
      ctx.font = "24px sans-serif"; ctx.fillStyle = "#6b7280";
      ctx.fillText("Evolución en el periodo" + (state.compare ? " (línea discontinua: periodo anterior)" : ""), M, y);
    } else {
      ctx.fillText("Desglose", M, y); y += 54;
      if (vm.bar.items.length) {
        var bar = drawChartToCanvas("bar", vm, 1100, 520);
        ctx.drawImage(bar, M, y, 1100, 520);
        y += 570;
      }
      ctx.font = "bold 32px sans-serif"; ctx.fillStyle = "#1f2937";
      ctx.fillText("Detalle", M, y); y += 50;
      ctx.font = "26px sans-serif";
      var rows = (vm.table ? vm.table.rows : []).slice(0, 26);
      rows.forEach(function (r) {
        var line = r.join("  ·  ");
        ctx.fillStyle = "#1f2937";
        ctx.fillText(line.slice(0, 95), M, y);
        y += 44;
        if (y > H - 120) return;
      });
    }
    ctx.font = "22px sans-serif"; ctx.fillStyle = "#9aa3ad";
    ctx.fillText("Informe generado en el dispositivo con Mi Día 2.0. Datos informativos: consulta la fuente oficial cuando corresponda.", M, H - 60);
    ctx.fillText("Página " + (pageIndex + 1), W - M - 110, H - 60);
    return page;
  }
  function canvasToJpegFile(canvas, name) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) { reject(new Error("No se pudo preparar la página del PDF.")); return; }
        resolve(new File([blob], name, { type: "image/jpeg" }));
      }, "image/jpeg", 0.92);
    });
  }
  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }
  async function exportPdf() {
    if (!currentModel) return;
    var vm = currentModel.vm, range = currentModel.range;
    var generatedAt = new Date().toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    say("Preparando el PDF…");
    try {
      var base = "informe-" + state.dataset + "-" + range.start + "--" + range.end;
      var pages = [renderPdfPage(vm, range, 0, generatedAt)];
      if (vm.bar.items.length || (vm.table && vm.table.rows.length)) pages.push(renderPdfPage(vm, range, 1, generatedAt));
      var files = [];
      for (var i = 0; i < pages.length; i++) {
        files.push(await canvasToJpegFile(pages[i], base + "-pag" + (i + 1) + ".jpg"));
      }
      if (window.MiDiaPDF && typeof window.MiDiaPDF.build === "function") {
        var pdf = await window.MiDiaPDF.build(files);
        downloadBlob(pdf, pdf.name || (base + ".pdf"));
        say("PDF descargado.");
      } else {
        files.forEach(function (f) { downloadBlob(f, f.name); });
        say("PDF no disponible: se descargaron las páginas como imágenes.");
      }
    } catch (error) {
      console.error("Módulo Informes (PDF):", error);
      say(error && error.message ? error.message : "No se pudo crear el PDF.");
    }
  }

  /* ---------- Montaje ---------- */
  function onClick(event) {
    var dsBtn = event.target.closest("[data-dataset]");
    if (dsBtn) { state.dataset = dsBtn.dataset.dataset; state.gradeStudent = ""; state.gradeSubject = ""; render(); return; }
    var prBtn = event.target.closest("[data-preset]");
    if (prBtn) { state.preset = prBtn.dataset.preset; render(); return; }
    var actionBtn = event.target.closest("[data-action]");
    if (actionBtn && actionBtn.dataset.action === "pdf") { exportPdf(); }
  }
  function onChange(event) {
    var t = event.target;
    if (t.matches("[data-compare]")) { state.compare = t.checked; render(); return; }
    if (t.matches("[data-custom-start]")) { state.customStart = t.value; render(); return; }
    if (t.matches("[data-custom-end]")) { state.customEnd = t.value; render(); return; }
    if (t.matches("[data-grade-student]")) { state.gradeStudent = t.value; render(); return; }
    if (t.matches("[data-grade-subject]")) { state.gradeSubject = t.value; render(); return; }
  }
  function onResize() { drawCharts(); }

  function mount(root, opts) {
    api = opts || {};
    rootEl = root;
    rootEl.classList.add("rep-root");
    injectStyles();
    if (!rootEl._repBound) {
      rootEl.addEventListener("click", onClick);
      rootEl.addEventListener("change", onChange);
      rootEl._repBound = true;
    }
    if (!rootEl._repResizeBound && typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("resize", onResize);
      rootEl._repResizeBound = true;
    }
    state.customStart = addDaysISO(todayISO(), -29);
    state.customEnd = todayISO();
    render();
  }

  if (typeof window !== "undefined") {
    window.MiDiaReports = Object.freeze({
      mount: mount,
      version: VERSION,
      datasets: DATASETS,
      /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
      _test: {
        resolveRange: resolveRange, previousRange: previousRange,
        filterRange: filterRange, bucketize: bucketize, bucketAvgs: bucketAvgs,
        bucketTotals: bucketTotals, sumBy: sumBy, sortedEntries: sortedEntries,
        compareValues: compareValues, grade10: grade10, sleepHours: sleepHours,
        weightKg: weightKg, diffDays: diffDays, addDaysISO: addDaysISO,
        buildExpensesModel: buildExpensesModel, buildGradesModel: buildGradesModel,
        buildMetricModel: buildMetricModel, buildHabitsModel: buildHabitsModel,
        DATASETS: DATASETS, PRESETS: PRESETS
      }
    });
  }
})();
