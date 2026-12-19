/* Mi Todo — Módulo Informes y gráficos.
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
   la app siga funcionando sin conexión y quepan en la pantalla del iPhone.
   Ejes con números en es-ES y su unidad (€, %, kg, h), rejilla suave,
   etiquetas sin solapar y colores según el tema claro/oscuro; además del
   gráfico de líneas y de barras hay gráfico redondo y de anillas con
   leyenda de valores y porcentajes (reparto por categoría, notas y sueño
   por franjas, cumplimiento de hábitos). Todo ello también en el PDF.
   Cada subapartado es tocable (cifra, título, gráfico entero y leyenda:
   el canvas no se toca por zonas) y abre dentro de Informes la lista
   filtrada de registros que lo componen, con volver atrás conservando
   el periodo; tocar un registro abre su ficha si existe formulario. */
(function () {
  "use strict";

  var VERSION = 2;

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

  /* Paleta cálida de la app: terracota, salvia, ámbar, océano, coral,
     lavanda, melocotón, rosa empolvado, oliva y topo. */
  var PALETTE = ["#c96f4a", "#7d9b76", "#d9a441", "#5b8a9e", "#d96c5f", "#9a8ab8", "#e8a87c", "#c98a9a", "#a3a35c", "#8a7a68"];
  var COLOR_PREV = "#a89f96";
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

/* ---------- Gráficos (Canvas 2D, sin librerías) ----------
     Ejes con números: pasos «bonitos» (1, 2, 2,5, 5, 10 × 10^k), etiquetas
     en formato es-ES con su unidad (€, %, kg, h), rejilla suave y etiquetas
     del eje X muestreadas o rotadas para que no se solapen en el iPhone.
     Colores del texto y la rejilla leídos de las variables CSS de la app
     (--text, --muted, --line, --surface), así se leen en tema claro y
     oscuro; el PDF fuerza el tema claro sobre fondo blanco.
     Tipos: líneas, barras (también con valores negativos), redondo (pie)
     y anillas (donut) con leyenda de valores y porcentajes. */
  var THEME_LIGHT = { text: "#374151", muted: "#6b7280", grid: "#e3e6ea", axis: "#c9ced6", surface: "#ffffff" };
  var THEME_DARK = { text: "#edf1e9", muted: "#a4b0a5", grid: "#3a493e", axis: "#5b6f60", surface: "#29352e" };
  function readThemeColors() {
    try {
      if (typeof document !== "undefined" && typeof getComputedStyle === "function") {
        var cs = getComputedStyle(rootEl || document.body);
        var get = function (name) { var v = cs.getPropertyValue(name); return v ? String(v).trim() : ""; };
        var text = get("--text"), muted = get("--muted"), line = get("--line"), surface = get("--surface");
        if (text || muted) {
          return {
            text: text || THEME_LIGHT.text, muted: muted || THEME_LIGHT.muted,
            grid: line || THEME_LIGHT.grid, axis: line || THEME_LIGHT.axis,
            surface: surface || THEME_LIGHT.surface
          };
        }
      }
    } catch (e) { /* Sin DOM (pruebas en node): tema claro por defecto. */ }
    return THEME_LIGHT;
  }
  function chartTheme(opts) {
    if (opts && opts.theme === "dark") return THEME_DARK;
    if (opts && opts.theme === "light") return THEME_LIGHT;
    if (opts && opts.theme && typeof opts.theme === "object") {
      var out = {}, k;
      for (k in THEME_LIGHT) out[k] = opts.theme[k] || THEME_LIGHT[k];
      return out;
    }
    return readThemeColors();
  }

  /* ----- Cálculo de ejes (funciones puras, probables en node --test) ----- */
  /* Paso bonito más cercano (en escala logarítmica) a raw: 1, 2, 2,5, 5
     o 10 por una potencia de diez. */
  function niceStep(raw) {
    if (!isFinite(raw) || raw <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(raw)));
    var n = raw / p;
    var m = n <= 1.41 ? 1 : n <= 2.24 ? 2 : n <= 3.54 ? 2.5 : n <= 7.07 ? 5 : 10;
    return m * p;
  }
  function decimalsForStep(step) {
    for (var d = 0; d <= 4; d++) {
      var v = step * Math.pow(10, d);
      if (Math.abs(v - Math.round(v)) < 1e-9) return d;
    }
    return 4;
  }
  function roundToStepDecimals(v, step) {
    var f = Math.pow(10, decimalsForStep(step));
    return Math.round(v * f) / f;
  }
  /* Ticks que cubren siempre [min, max]: el primer tick es <= min y el
     último >= max, para que ningún punto quede por encima de la rejilla.
     Con minZero el cero entra en el rango (barras y evoluciones de gasto).
     Devuelve { ticks, min, max, step } con min/max = extremos de la rejilla. */
  function axisTicks(min, max, opts) {
    opts = opts || {};
    var count = Math.max(1, opts.count || 4);
    if (!isFinite(min)) min = 0;
    if (!isFinite(max)) max = min;
    if (max < min) { var t = min; min = max; max = t; }
    if (opts.minZero) { min = Math.min(min, 0); max = Math.max(max, 0); }
    if (max - min < 1e-9) {
      if (opts.minZero && max === 0) { max = 1; }
      else if (opts.minZero && min === 0) { min = -1; }
      else { var pad0 = Math.max(0.5, Math.abs(max) * 0.02); min -= pad0; max += pad0; }
    }
    var step = niceStep((max - min) / count);
    var lo = Math.floor(min / step) * step;
    var hi = Math.ceil(max / step) * step;
    if (hi - lo < step) hi = lo + step;
    var ticks = [];
    for (var v = lo; v <= hi + step * 1e-6; v += step) ticks.push(roundToStepDecimals(v, step));
    return { ticks: ticks, min: ticks[0], max: ticks[ticks.length - 1], step: step };
  }
  /* Valor de eje en es-ES: decimales según el paso (2,5 → un decimal) y
     unidad pegada («250 €», «75 %», «7,5 h»). Importes muy grandes se
     abrevian («1,3 M €») para que la etiqueta quepa en el lateral. */
  function fmtAxisValue(v, opts) {
    opts = opts || {};
    if (v === null || v === undefined || !isFinite(v)) return "—";
    var s;
    if (Math.abs(v) >= 100000) {
      s = Number(v).toLocaleString("es-ES", { notation: "compact", maximumFractionDigits: 1 });
    } else {
      var decimals = opts.decimals !== undefined ? opts.decimals
        : opts.step ? decimalsForStep(opts.step)
        : Math.abs(v) >= 100 ? 0 : 1;
      s = Number(v).toLocaleString("es-ES", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }
    if (opts.unit === "eur") return s + " €";
    if (opts.unit === "pct") return s + " %";
    if (opts.unit) return s + " " + opts.unit;
    return s;
  }
  function axisFormatter(opts, axis) {
    if (opts && typeof opts.fmtY === "function") return opts.fmtY;
    var unit = opts ? opts.unit : null;
    var step = axis ? axis.step : null;
    return function (v) { return fmtAxisValue(v, { unit: unit, step: step }); };
  }
  function xLabelPositions(labels, maxCount) {
    var n = (labels || []).length;
    if (!n) return [];
    if (n === 1) return [0];
    var step = Math.max(1, Math.ceil(n / Math.max(1, maxCount)));
    var out = [];
    for (var i = 0; i < n; i += step) out.push(i);
    if (out[out.length - 1] !== n - 1) out.push(n - 1);
    return out;
  }
  function truncateLabel(s, maxChars) {
    s = String(s === undefined || s === null ? "" : s);
    if (!maxChars || s.length <= maxChars) return s;
    return s.slice(0, Math.max(1, maxChars - 1)) + "…";
  }
  /* Plan de etiquetas del eje X: cuántas se pintan y si van rotadas.
     Sin opts.all muestrea (fechas de una evolución); con opts.all pinta
     todas (categorías de barras) y rota si no caben en su hueco. */
  function planXLabels(labels, plotWidth, fontPx, opts) {
    opts = opts || {};
    labels = labels || [];
    var n = labels.length;
    if (!n) return { indices: [], rotate: false, maxChars: 0 };
    var charW = (fontPx || 12) * 0.52;
    var longest = 0;
    labels.forEach(function (l) { longest = Math.max(longest, String(l).length); });
    var labelW = longest * charW + 6;
    var indices, slot;
    if (opts.all) {
      indices = labels.map(function (_, i) { return i; });
      slot = plotWidth / n;
    } else {
      var fit = Math.max(2, Math.floor(plotWidth / labelW));
      indices = xLabelPositions(labels, Math.min(n, fit));
      slot = plotWidth / Math.max(1, indices.length);
    }
    var rotate = labelW > slot * 1.15 && longest > 7;
    return {
      indices: indices, rotate: rotate,
      /* Sin rotar caben enteras (el muestreo ya dejó hueco); rotadas se
         recortan a 18 caracteres para no invadir el gráfico. */
      maxChars: rotate ? 18 : longest
    };
  }

  /* ----- Reparto redondo / anillas (funciones puras) ----- */
  /* Porcentajes con un decimal que suman exactamente 100,0 (resto mayor). */
  function largestRemainderPcts(values, decimals) {
    var total = values.reduce(function (a, b) { return a + b; }, 0);
    if (!total) return values.map(function () { return 0; });
    var factor = Math.pow(10, decimals === undefined ? 1 : decimals);
    var raw = values.map(function (v) { return v / total * 100 * factor; });
    var base = raw.map(function (v) { return Math.floor(v); });
    var rest = Math.round(100 * factor) - base.reduce(function (a, b) { return a + b; }, 0);
    var order = raw.map(function (v, i) { return { i: i, frac: v - Math.floor(v) }; })
      .sort(function (a, b) { return b.frac - a.frac; });
    for (var k = 0; k < rest && k < order.length; k++) base[order[k].i] += 1;
    return base.map(function (v) { return v / factor; });
  }
  function fmtPctSlice(pct) {
    if (!isFinite(pct)) return "—";
    return Number(pct).toLocaleString("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 1 }) + " %";
  }
  /* Porciones del gráfico redondo: solo valores positivos (un reparto no
     admite negativos ni ceros), ordenadas de mayor a menor, con la cola
     agrupada en «Otros» si hay más de maxSlices. Ángulos desde arriba
     (-90°) en sentido horario; pct suma 100,0. */
  function pieSlices(items, opts) {
    opts = opts || {};
    var maxSlices = Math.max(2, opts.maxSlices || 8);
    var clean = (items || [])
      .filter(function (x) { return x && isFinite(x.value) && x.value > 0; })
      .map(function (x) { return { label: String(x.label || "Sin categoría"), value: Number(x.value), color: x.color || null }; })
      .sort(function (a, b) { return b.value - a.value; });
    if (!clean.length) return { slices: [], total: 0 };
    if (clean.length > maxSlices) {
      var head = clean.slice(0, maxSlices - 1), tail = clean.slice(maxSlices - 1);
      head.push({
        label: opts.othersLabel || "Otros",
        value: tail.reduce(function (a, x) { return a + x.value; }, 0),
        color: "#b8ab9c", others: tail.length
      });
      clean = head;
    }
    var total = clean.reduce(function (a, x) { return a + x.value; }, 0);
    var pcts = largestRemainderPcts(clean.map(function (x) { return x.value; }), 1);
    var angle = -Math.PI / 2;
    var slices = clean.map(function (x, i) {
      var sweep = x.value / total * Math.PI * 2;
      var slice = {
        label: x.label, value: x.value, pct: pcts[i],
        color: x.color || PALETTE[i % PALETTE.length],
        startAngle: angle, endAngle: angle + sweep
      };
      if (x.others) slice.others = x.others;
      angle += sweep;
      return slice;
    });
    return { slices: slices, total: total };
  }
  /* Texto legible sobre un color de porción (blanco o marrón oscuro). */
  function textOnColor(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
    if (!m) return "#ffffff";
    var n = parseInt(m[1], 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62 ? "#3a2e26" : "#ffffff";
  }

  /* ----- Dibujo ----- */
  function drawEmpty(ctx, w, h, msg, theme) {
    ctx.clearRect(0, 0, w, h);
    ctx.font = "14px sans-serif"; ctx.fillStyle = (theme || THEME_LIGHT).muted;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(msg, w / 2, h / 2);
  }
  /* Margen izquierdo según la etiqueta más ancha del eje Y, para que los
     números («1.250 €») no se recorten en el lateral. */
  function measurePadLeft(ctx, axis, fmtY, scale, w) {
    ctx.font = (12 * scale) + "px sans-serif";
    var maxW = 0;
    axis.ticks.forEach(function (t) { maxW = Math.max(maxW, ctx.measureText(fmtY(t)).width); });
    return Math.min(Math.max(maxW + 14 * scale, 38 * scale), w * 0.42);
  }
  function drawAxes(ctx, w, h, scale, pad, axis, fmtY, theme) {
    var plotH = h - pad.t - pad.b;
    var yOf = function (v) { return pad.t + plotH * (1 - (v - axis.min) / (axis.max - axis.min)); };
    ctx.font = (12 * scale) + "px sans-serif";
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    axis.ticks.forEach(function (t) {
      var y = yOf(t);
      ctx.strokeStyle = theme.grid; ctx.lineWidth = 1 * scale;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = theme.muted;
      ctx.fillText(fmtY(t), pad.l - 7 * scale, y);
    });
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1.2 * scale;
    ctx.beginPath(); ctx.moveTo(pad.l, h - pad.b); ctx.lineTo(w - pad.r, h - pad.b); ctx.stroke();
    if (axis.min < 0 && axis.max > 0) {
      var y0 = yOf(0);
      ctx.beginPath(); ctx.moveTo(pad.l, y0); ctx.lineTo(w - pad.r, y0); ctx.stroke();
    }
    return yOf;
  }
  function drawXLabels(ctx, labels, plan, xOf, y, w, scale, theme) {
    ctx.font = (12 * scale) + "px sans-serif";
    ctx.fillStyle = theme.muted;
    plan.indices.forEach(function (i) {
      var text = truncateLabel(labels[i], plan.maxChars);
      var x = xOf(i);
      if (plan.rotate) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-Math.PI / 5);
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(text, 0, 0);
        ctx.restore();
      } else {
        var half = ctx.measureText(text).width / 2;
        var cx = Math.max(half + 1, Math.min(w - half - 1, x));
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText(text, cx, y);
      }
    });
  }
  function drawLineChart(ctx, w, h, series, opts) {
    opts = opts || {};
    var scale = opts.scale || 1;
    var theme = chartTheme(opts);
    var labels = opts.labels || [];
    var all = [];
    (series || []).forEach(function (s) {
      (s.values || []).forEach(function (v) { if (v !== null && v !== undefined && isFinite(v)) all.push(v); });
    });
    if (!all.length) { drawEmpty(ctx, w, h, "Sin datos en este periodo", theme); return; }
    var dataMin = Math.min.apply(null, all), dataMax = Math.max.apply(null, all);
    if (!opts.minZero && dataMax > dataMin) {
      var padY = (dataMax - dataMin) * 0.08;
      dataMin -= padY; dataMax += padY;
    }
    var axis = axisTicks(dataMin, dataMax, { count: 4, minZero: !!opts.minZero });
    var fmtY = axisFormatter(opts, axis);
    var pad = { l: measurePadLeft(ctx, axis, fmtY, scale, w), r: 12 * scale, t: 14 * scale, b: 30 * scale };
    var plan = planXLabels(labels, w - pad.l - pad.r, 12 * scale);
    if (plan.rotate) pad.b = 62 * scale;
    var yOf = drawAxes(ctx, w, h, scale, pad, axis, fmtY, theme);
    var xOf = function (i) {
      return labels.length > 1 ? pad.l + (w - pad.l - pad.r) * i / (labels.length - 1) : (pad.l + w - pad.r) / 2;
    };
    drawXLabels(ctx, labels, plan, xOf, h - pad.b + 7 * scale, w, scale, theme);
    (series || []).forEach(function (s) {
      ctx.strokeStyle = s.color || PALETTE[0];
      ctx.lineWidth = 2.2 * scale;
      ctx.lineJoin = "round"; ctx.lineCap = "round";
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
    var theme = chartTheme(opts);
    items = (items || []).filter(function (x) { return x && isFinite(x.value); });
    if (!items.length) { drawEmpty(ctx, w, h, "Sin datos en este periodo", theme); return; }
    var dataMin = Math.min.apply(null, items.map(function (x) { return x.value; }));
    var dataMax = Math.max.apply(null, items.map(function (x) { return x.value; }));
    var axis = axisTicks(dataMin, dataMax, { count: 4, minZero: true });
    var fmtY = axisFormatter(opts, axis);
    var fmtValue = typeof opts.fmtValue === "function" ? opts.fmtValue : fmtY;
    var pad = { l: measurePadLeft(ctx, axis, fmtY, scale, w), r: 12 * scale, t: 24 * scale, b: 30 * scale };
    var labels = items.map(function (x) { return x.label; });
    var plan = planXLabels(labels, w - pad.l - pad.r, 12 * scale, { all: true });
    if (plan.rotate) pad.b = 66 * scale;
    else if (dataMin < 0) pad.b = 44 * scale;
    var yOf = drawAxes(ctx, w, h, scale, pad, axis, fmtY, theme);
    var slot = (w - pad.l - pad.r) / items.length;
    var barW = Math.min(slot * 0.62, 52 * scale);
    var yZero = yOf(0);
    ctx.font = (12 * scale) + "px sans-serif";
    items.forEach(function (item, i) {
      var x = pad.l + slot * i + (slot - barW) / 2;
      var yVal = yOf(item.value);
      ctx.fillStyle = item.color || PALETTE[i % PALETTE.length];
      ctx.fillRect(x, Math.min(yVal, yZero), barW, Math.max(1.5 * scale, Math.abs(yZero - yVal)));
      ctx.fillStyle = theme.text;
      ctx.textAlign = "center";
      if (item.value >= 0) { ctx.textBaseline = "bottom"; ctx.fillText(fmtValue(item.value), x + barW / 2, yVal - 4 * scale); }
      else { ctx.textBaseline = "top"; ctx.fillText(fmtValue(item.value), x + barW / 2, yVal + 4 * scale); }
    });
    drawXLabels(ctx, labels, plan, function (i) { return pad.l + slot * i + slot / 2; },
      h - pad.b + 7 * scale, w, scale, theme);
  }
  /* Gráfico redondo (pie) y de anillas (donut si opts.donut o innerRatio).
     Leyenda: en la app va en HTML bajo el canvas (accesible y adaptable);
     con opts.legend se dibuja dentro del canvas (PDF). Devuelve
     { slices, total } con valores y porcentajes ya calculados. */
  function drawPieChart(ctx, w, h, items, opts) {
    opts = opts || {};
    var scale = opts.scale || 1;
    var theme = chartTheme(opts);
    var data = pieSlices(items, opts);
    if (!data.slices.length) {
      drawEmpty(ctx, w, h, "Sin datos para repartir en este periodo", theme);
      return data;
    }
    var fmtValue = typeof opts.fmtValue === "function" ? opts.fmtValue : function (v) { return fmtNum(v, 0); };
    var innerRatio = opts.innerRatio !== undefined ? opts.innerRatio : (opts.donut ? 0.58 : 0);
    innerRatio = Math.max(0, Math.min(0.85, innerRatio));
    var legendSide = !!opts.legend && w >= 480 * scale;
    var legendBottom = !!opts.legend && !legendSide;
    var rowH = 24 * scale;
    var legendH = legendBottom ? data.slices.length * rowH + 8 * scale : 0;
    var cx, cy, r;
    if (legendSide) {
      cx = w * 0.30; cy = h / 2;
      r = Math.min(w * 0.27, h / 2 - 10 * scale);
    } else {
      cx = w / 2; cy = (h - legendH) / 2;
      r = Math.min(w, h - legendH) / 2 - 8 * scale;
    }
    r = Math.max(10 * scale, r);
    var innerR = r * innerRatio;
    data.slices.forEach(function (s) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, s.startAngle, s.endAngle);
      if (innerR > 0) ctx.arc(cx, cy, innerR, s.endAngle, s.startAngle, true);
      else ctx.lineTo(cx, cy);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.strokeStyle = theme.surface;
      ctx.lineWidth = 2 * scale;
      ctx.stroke();
    });
    /* Porcentaje dentro de las porciones con sitio (≥ 7 %). */
    ctx.font = "bold " + (13 * scale) + "px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    data.slices.forEach(function (s) {
      if (s.pct < 7 || data.slices.length === 1) return;
      var mid = (s.startAngle + s.endAngle) / 2;
      var lr = innerR > 0 ? (r + innerR) / 2 : r * 0.68;
      ctx.fillStyle = textOnColor(s.color);
      ctx.fillText(fmtPctSlice(s.pct), cx + Math.cos(mid) * lr, cy + Math.sin(mid) * lr);
    });
    if (innerR > 0 && (opts.centerValue || opts.centerLabel)) {
      if (opts.centerValue) {
        ctx.fillStyle = theme.text;
        ctx.font = "bold " + (20 * scale) + "px sans-serif";
        ctx.fillText(String(opts.centerValue), cx, cy - (opts.centerLabel ? 11 * scale : 0));
      }
      if (opts.centerLabel) {
        ctx.fillStyle = theme.muted;
        ctx.font = (12 * scale) + "px sans-serif";
        ctx.fillText(String(opts.centerLabel), cx, cy + (opts.centerValue ? 15 * scale : 0));
      }
    }
    if (opts.legend) {
      var lx = legendSide ? w * 0.60 : 14 * scale;
      var ly = legendSide
        ? Math.max(16 * scale, cy - (data.slices.length * rowH) / 2 + rowH / 2)
        : h - legendH + rowH / 2 + 4 * scale;
      var maxTextW = (legendSide ? w - lx - 10 * scale : w - lx - 34 * scale);
      ctx.font = (13 * scale) + "px sans-serif";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      data.slices.forEach(function (s, i) {
        var y = ly + i * rowH;
        ctx.fillStyle = s.color;
        ctx.fillRect(lx, y - 6 * scale, 12 * scale, 12 * scale);
        ctx.fillStyle = theme.text;
        var text = s.label + " — " + fmtValue(s.value) + " (" + fmtPctSlice(s.pct) + ")";
        while (text.length > 4 && ctx.measureText(text).width > maxTextW) text = text.slice(0, -2);
        if (text !== s.label + " — " + fmtValue(s.value) + " (" + fmtPctSlice(s.pct) + ")") text += "…";
        ctx.fillText(text, lx + 20 * scale, y);
      });
    }
    return data;
  }
  function drawDonutChart(ctx, w, h, items, opts) {
    var o = {}, k;
    opts = opts || {};
    for (k in opts) o[k] = opts[k];
    o.donut = true;
    return drawPieChart(ctx, w, h, items, o);
  }
  function fitCanvas(canvas, heightCss) {
    /* DPR máximo 2: bitmaps de gráfico acotados en memoria sin
       pérdida visible en barras/líneas/anillos. */
    var dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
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
      ".rep-root .rep-chip{min-height:44px;padding:10px 14px;border:1px solid var(--line,#d8dee6);border-radius:999px;background:var(--surface,#fff);color:var(--text,#1f2937);font-size:16px;cursor:pointer}",
      ".rep-root .rep-chip.active{background:var(--accent,#718b72);color:#fff;border-color:var(--accent,#718b72)}",
      ".rep-root .rep-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0}",
      ".rep-root .rep-field label{display:block;font-size:14px;color:var(--muted,#6b7280);margin-bottom:4px}",
      ".rep-root .rep-field input,.rep-root .rep-field select{width:100%;min-height:44px;font-size:16px;padding:10px 12px;border:1px solid var(--line,#d8dee6);border-radius:10px;background:var(--surface,#fff);color:var(--text,#1f2937);box-sizing:border-box}",
      ".rep-root .rep-check{display:flex;align-items:center;gap:10px;min-height:44px;font-size:16px}",
      ".rep-root .rep-check input{width:22px;height:22px}",
      ".rep-root canvas.rep-chart{width:100%;display:block}",
      ".rep-root .rep-legend{display:flex;flex-wrap:wrap;gap:6px;font-size:14px;color:var(--muted,#6b7280);margin:6px 0 2px}",
      ".rep-root .rep-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}",
      ".rep-root .rep-legend-btn{min-height:44px;padding:10px 12px;border:1px solid var(--line,#d8dee6);border-radius:999px;background:var(--surface,#fff);color:var(--text,#1f2937);font-size:14px;cursor:pointer}",
      ".rep-root .rep-title-btn{min-height:44px;padding:6px 2px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}",
      ".rep-root canvas[data-rep-detail]{cursor:pointer}",
      ".rep-root .rep-bar-legend{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 2px}",
      ".rep-root .rep-bar-legend-btn{min-height:44px;padding:10px 12px;border:1px solid var(--line,#d8dee6);border-radius:999px;background:var(--surface,#fff);color:var(--text,#1f2937);font-size:14px;cursor:pointer}",
      ".rep-root .rep-bar-legend-btn i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}",
      ".rep-root .rep-cell-btn{min-height:44px;width:100%;padding:6px 2px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}",
      ".rep-root .rep-detail-back{min-height:44px;padding:10px 14px;border:1px solid var(--line,#d8dee6);border-radius:999px;background:var(--surface,#fff);color:var(--text,#1f2937);font-size:16px;cursor:pointer;margin-bottom:10px}",
      ".rep-root .rep-detail-total{font-size:16px}",
      ".rep-root .rep-detail-list{display:grid;gap:8px;margin-top:10px}",
      ".rep-root .rep-detail-row{display:flex;align-items:center;gap:10px;min-height:44px;width:100%;padding:10px 12px;border:1px solid var(--line,#e5e7eb);border-radius:12px;background:var(--surface,#fff);color:var(--text,#1f2937);font-size:15px;text-align:left;box-sizing:border-box}",
      "button.rep-detail-row{cursor:pointer}",
      ".rep-root .rep-detail-main{flex:1;min-width:0}",
      ".rep-root .rep-detail-main b{display:block;overflow-wrap:anywhere}",
      ".rep-root .rep-detail-main small{display:block;color:var(--muted,#6b7280);font-size:13px}",
      ".rep-root .rep-detail-value{font-variant-numeric:tabular-nums;white-space:nowrap;font-weight:600}",
      ".rep-root .rep-detail-edit{min-height:44px;padding:10px 12px;border:1px solid var(--line,#d8dee6);border-radius:999px;background:var(--surface2,#f3f4f6);color:var(--text,#1f2937);font-size:14px;cursor:pointer;white-space:nowrap}",
      ".rep-root .rep-empty{font-size:16px;padding:8px 0}",
      ".rep-root .rep-summary{display:grid;grid-template-columns:1fr 1fr;gap:10px}",
      ".rep-root .rep-stat{background:var(--surface2,#f3f4f6);border-radius:12px;padding:0;overflow:hidden}",
      ".rep-root .rep-stat-btn{display:block;width:100%;min-height:64px;padding:12px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}",
      ".rep-root .rep-stat-sub{display:block;width:100%;min-height:44px;padding:8px 12px;border:0;border-top:1px solid var(--line,#e5e7eb);background:none;color:var(--muted,#6b7280);font-size:13px;text-align:left;cursor:pointer}",
      ".rep-root .rep-stat-plain{padding:12px}",
      ".rep-root .rep-stat b{display:block;font-size:20px}",
      ".rep-root .rep-stat span{font-size:14px;color:var(--muted,#6b7280)}",
      ".rep-root .rep-stat small{display:block;font-size:13px;color:var(--muted,#6b7280)}",
      ".rep-root .rep-table{width:100%;border-collapse:collapse;font-size:15px}",
      ".rep-root .rep-table th,.rep-root .rep-table td{padding:9px 6px;border-bottom:1px solid var(--line,#e5e7eb);text-align:left}",
      ".rep-root .rep-table td:last-child,.rep-root .rep-table th:last-child{text-align:right}",
      ".rep-root .rep-note{font-size:14px;color:var(--muted,#6b7280)}",
      ".rep-root .rep-actions{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}",
      ".rep-root .rep-actions .btn{min-height:44px;font-size:16px}",
      ".rep-root canvas.rep-pie{max-width:340px;margin:0 auto}",
      ".rep-root .rep-pie-legend{list-style:none;margin:10px 0 2px;padding:0;display:grid;gap:2px}",
      ".rep-root .rep-pie-legend li{display:flex;align-items:center;gap:9px;min-height:44px;font-size:15px}",
      ".rep-root .rep-pie-legend-btn{display:flex;align-items:center;gap:9px;width:100%;min-height:44px;padding:8px 6px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}",
      ".rep-root .rep-pie-legend i{width:14px;height:14px;border-radius:4px;flex:0 0 auto}",
      ".rep-root .rep-pie-label{flex:1;min-width:0;overflow-wrap:anywhere}",
      ".rep-root .rep-pie-legend b{font-variant-numeric:tabular-nums;white-space:nowrap}",
      ".rep-root .rep-pie-pct{color:var(--muted,#6b7280);min-width:56px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}",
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
    var lineSeries = [{ label: "Este periodo", color: PALETTE[0], values: bucketTotals(buckets), detail: "expenses:total" }];
    if (prev) lineSeries.push({ label: "Periodo anterior", color: COLOR_PREV, dashed: true, values: bucketTotals(prev.buckets), detail: "expenses:prevlist" });
    var cmp = compare ? compareValues(total, prev.total) : null;
    var summary = [
      { k: "Gasto total", v: money(total), sub: items.length + " gastos · " + money(total / Math.max(1, days)) + " al día", detail: "expenses:total" },
      { k: "Ingresos", v: money(totalInc), sub: incItems.length + " ingresos en el periodo", detail: "expenses:income" },
      { k: "Categoría principal", v: byCat.length ? byCat[0].label : "—", sub: byCat.length ? money(byCat[0].value) + " · " + fmtPct(total ? byCat[0].value / total * 100 : 0) + " del total" : "Sin gastos", detail: byCat.length ? "expenses:cat:" + encodeURIComponent(byCat[0].label) : "expenses:total" }
    ];
    if (cmp) summary.push({ k: "Frente al periodo anterior", v: fmtPct(cmp.pct), sub: money(cmp.prev) + " → " + money(cmp.cur) + (cmp.delta >= 0 ? " · gastas más" : " · gastas menos"), detail: "expenses:prev" });
    return {
      title: "Gastos", empty: !items.length,
      emptyHint: "No hay gastos registrados en este periodo. Añade gastos en la sección Gastos y vuelve aquí para verlos.",
      summary: summary,
      line: { labels: bucketLabels(buckets), series: lineSeries, unit: "eur", minZero: true, detail: "expenses:total" },
      bar: { detail: "expenses:total", items: byCat.slice(0, 8).map(function (c, i) { return { label: c.label, value: Math.round(c.value * 100) / 100, color: PALETTE[i % PALETTE.length], detail: "expenses:cat:" + encodeURIComponent(c.label) }; }), unit: "eur" },
      pie: {
        title: "Reparto por categoría", donut: true, fmtValue: money, detail: "expenses:total", othersDetail: "expenses:others",
        centerLabel: "Gasto total", centerValue: money(total),
        items: byCat.map(function (c, i) { return { label: c.label, value: Math.round(c.value * 100) / 100, color: PALETTE[i % PALETTE.length], detail: "expenses:cat:" + encodeURIComponent(c.label) }; })
      },
      table: {
        headers: ["Categoría", "Importe", "%"], detail: "expenses:total",
        rows: byCat.map(function (c) { return [c.label, money(c.value), fmtPct(total ? c.value / total * 100 : 0)]; }),
        rowDetails: byCat.map(function (c) { return "expenses:cat:" + encodeURIComponent(c.label); })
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
    var lineSeries = [{ label: "Nota media", color: PALETTE[1], values: bucketAvgs(buckets), detail: "grades:all" }];
    var prev = null;
    if (compare) {
      var pr = previousRange(range);
      var prevItems = filterRange(api.evaluations || [], pr.start, pr.end);
      prev = { range: pr, avg: avgValues(prevItems, grade10) };
      lineSeries.push({ label: "Periodo anterior", color: COLOR_PREV, dashed: true, detail: "grades:prevlist", values: bucketAvgs(bucketize(prevItems, pr.start, pr.end, function (x) { return grade10(x) || 0; })) });
    }
    var summary = [
      { k: "Nota media", v: avg === null ? "—" : fmtNum(avg, 2) + " / 10", sub: items.length + " evaluaciones en el periodo", detail: "grades:all" },
      { k: "Nota más alta", v: mm.max === null ? "—" : fmtNum(mm.max, 2) + " / 10", sub: "Nota más baja: " + (mm.min === null ? "—" : fmtNum(mm.min, 2) + " / 10"), detail: "grades:max", subDetail: "grades:min" },
      { k: "Alumnos", v: String(new Set(items.map(function (x) { return x.student || ""; })).size), sub: "Asignaturas: " + new Set(items.map(function (x) { return x.subject || ""; })).size, detail: "grades:students", subDetail: "grades:subjects" }
    ];
    if (prev) summary.push({ k: "Frente al periodo anterior", v: prev.avg === null || avg === null ? "—" : fmtNum(avg - prev.avg, 2) + " puntos", sub: "Media anterior: " + (prev.avg === null ? "—" : fmtNum(prev.avg, 2) + " / 10"), detail: "grades:prev" });
    var barBySubject = !!(state && state.gradeStudent);
    var barItems = (barBySubject ? bySubject : byStudent).slice(0, 8).map(function (e, i) {
      return { label: e.label, value: e.value, color: PALETTE[i % PALETTE.length],
        detail: "grades:" + (barBySubject ? "subject:" : "student:") + encodeURIComponent(e.label) };
    });
    var bands = [
      { label: "Suspenso (menos de 5)", value: 0, color: "#d96c5f" },
      { label: "Aprobado (5 a 6,9)", value: 0, color: "#d9a441" },
      { label: "Notable (7 a 8,9)", value: 0, color: "#7d9b76" },
      { label: "Sobresaliente (9 a 10)", value: 0, color: "#5b8a9e" }
    ];
    items.forEach(function (x) {
      var g = grade10(x);
      if (g === null) return;
      if (g < 5) bands[0].value++; else if (g < 7) bands[1].value++;
      else if (g < 9) bands[2].value++; else bands[3].value++;
    });
    return {
      title: "Notas", empty: !items.length,
      emptyHint: "No hay evaluaciones en este periodo. Añade notas en Clases particulares y vuelve aquí para verlas.",
      summary: summary,
      line: { labels: bucketLabels(buckets), series: lineSeries, minZero: false, detail: "grades:all" },
      bar: { items: barItems, detail: "grades:all" },
      pie: {
        title: "Notas por franja", donut: true, detail: "grades:all",
        fmtValue: function (v) { return fmtNum(v, 0); },
        centerLabel: "Evaluaciones", centerValue: String(items.length),
        items: bands.map(function (b, i) { return { label: b.label, value: b.value, color: b.color, detail: "grades:band:" + i }; })
      },
      table: {
        headers: ["Fecha", "Alumno", "Nota"], detail: "grades:all",
        rows: items.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); }).slice(0, 15).map(function (x) {
          return [x.date || "", (x.student || "") + (x.subject ? " · " + x.subject : ""), (grade10(x) === null ? "—" : fmtNum(grade10(x), 2) + " / 10")];
        }),
        rowDetails: items.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); }).slice(0, 15).map(function (x) {
          return "grades:one:" + encodeURIComponent(x.id || "");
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
    var lineSeries = [{ label: title, color: type === "sleep" ? PALETTE[5] : PALETTE[3], values: bucketAvgs(buckets), detail: type + ":all" }];
    if (prev) {
      var prevBuckets = bucketize(filterRange((api.healthMetrics || []).filter(function (x) { return x.type === type; }), prev.range.start, prev.range.end), prev.range.start, prev.range.end, function (x) { return valFn(x) || 0; });
      lineSeries.push({ label: "Periodo anterior", color: COLOR_PREV, dashed: true, detail: type + ":prevlist", values: bucketAvgs(prevBuckets) });
    }
    var summary = [
      { k: "Media", v: avg === null ? "—" : fmtNum(avg, 1) + " " + unitLabel, sub: items.length + " registros en el periodo", detail: type + ":all" },
      { k: "Mínimo", v: mm.min === null ? "—" : fmtNum(mm.min, 1) + " " + unitLabel, sub: "Máximo: " + (mm.max === null ? "—" : fmtNum(mm.max, 1) + " " + unitLabel), detail: type + ":min", subDetail: type + ":max" },
      { k: "Evolución", v: (first === null || last === null) ? "—" : fmtNum(last - first, 1) + " " + unitLabel, sub: "De " + (first === null ? "—" : fmtNum(first, 1)) + " a " + (last === null ? "—" : fmtNum(last, 1)) + " " + unitLabel, detail: type + ":evolution" }
    ];
    if (type === "sleep") {
      var shortNights = vals.filter(function (v) { return v < 7; }).length;
      summary.push({ k: "Noches de menos de 7 h", v: String(shortNights), sub: "De " + vals.length + " noches registradas", detail: "sleep:short" });
    }
    if (prev) summary.push({ k: "Frente al periodo anterior", v: prev.avg === null || avg === null ? "—" : fmtNum(avg - prev.avg, 1) + " " + unitLabel, sub: "Media anterior: " + (prev.avg === null ? "—" : fmtNum(prev.avg, 1) + " " + unitLabel), detail: type + ":prev" });
    return {
      title: title, empty: !items.length,
      emptyHint: "No hay registros de " + title.toLowerCase() + " en este periodo. Añade mediciones en Mi espacio (salud) y vuelve aquí para verlas.",
      summary: summary,
      line: { labels: bucketLabels(buckets), series: lineSeries, unit: unitLabel, minZero: false, detail: type + ":all" },
      bar: { items: [] },
      pie: type === "sleep" ? {
        title: "Noches por duración", donut: false, detail: "sleep:all",
        fmtValue: function (v) { return fmtNum(v, 0); },
        items: [
          { label: "Menos de 6 h", value: vals.filter(function (v) { return v < 6; }).length, color: "#d96c5f", detail: "sleep:band:0" },
          { label: "De 6 a 7 h", value: vals.filter(function (v) { return v >= 6 && v < 7; }).length, color: "#d9a441", detail: "sleep:band:1" },
          { label: "De 7 a 8 h", value: vals.filter(function (v) { return v >= 7 && v < 8; }).length, color: "#7d9b76", detail: "sleep:band:2" },
          { label: "8 h o más", value: vals.filter(function (v) { return v >= 8; }).length, color: "#5b8a9e", detail: "sleep:band:3" }
        ]
      } : null,
      table: {
        headers: ["Fecha", title], detail: type + ":all",
        rows: items.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); }).slice(0, 15).map(function (x) {
          return [x.date || "", (valFn(x) === null ? "—" : fmtNum(valFn(x), 1) + " " + unitLabel)];
        }),
        rowDetails: items.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); }).slice(0, 15).map(function (x) {
          return type + ":one:" + encodeURIComponent(x.id || "");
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
      return { id: h.id || "", label: h.title || "Hábito", done: done, days: days, pct: days ? Math.round(done / days * 100) : 0 };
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
      { k: "Cumplimiento medio", v: perHabit.length ? avgPct + " %" : "—", sub: totalDone + " días completados en el periodo", detail: "habits:completed" },
      { k: "Mejor hábito", v: best ? best.label : "—", sub: best ? best.done + " de " + best.days + " días (" + best.pct + " %)" : "Sin hábitos", detail: best ? "habits:habit:" + encodeURIComponent(best.id) : "habits:list" },
      { k: "Hábitos seguidos", v: String(habits.length), sub: days + " días en el periodo", detail: "habits:list" }
    ];
    if (prev) summary.push({ k: "Frente al periodo anterior", v: fmtPct(totalDone && prev.done ? (totalDone - prev.done) / Math.max(1, prev.done) * 100 : (totalDone ? 100 : 0)), sub: prev.done + " días completados en el periodo anterior", detail: "habits:prev" });
    return {
      title: "Hábitos", empty: !habits.length,
      emptyHint: "No tienes hábitos creados. Crea hábitos en la sección Hábitos y vuelve aquí para ver su cumplimiento.",
      summary: summary,
      line: { labels: bucketLabels(buckets), series: [{ label: "Hábitos completados", color: PALETTE[1], values: bucketTotals(buckets), detail: "habits:completed" }], minZero: true, detail: "habits:completed" },
      bar: { detail: "habits:list", items: perHabit.slice(0, 8).map(function (x, i) { return { label: x.label, value: x.pct, color: PALETTE[i % PALETTE.length], detail: "habits:habit:" + encodeURIComponent(x.id) }; }), unit: "pct" },
      pie: {
        title: "Cumplimiento global", donut: true, detail: "habits:completed",
        fmtValue: function (v) { return fmtNum(v, 0) + " días"; },
        centerLabel: "Cumplimiento",
        centerValue: (habits.length && days ? Math.round(totalDone / (habits.length * days) * 100) : 0) + " %",
        items: [
          { label: "Completados", value: totalDone, color: "#7d9b76", detail: "habits:completed" },
          { label: "Pendientes", value: Math.max(0, habits.length * days - totalDone), color: "#d8cfc2", detail: "habits:pending" }
        ]
      },
      table: {
        headers: ["Hábito", "Días", "%"], detail: "habits:list",
        rows: perHabit.map(function (x) { return [x.label, x.done + " de " + x.days, x.pct + " %"]; }),
        rowDetails: perHabit.map(function (x) { return "habits:habit:" + encodeURIComponent(x.id); })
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


  /* ---------- Detalle enlazado: la lista que compone cada cifra ----------
     Cada subapartado de Informes (cifra, título, gráfico entero y
     leyenda) lleva una clave «conjunto:tipo:parámetro» y buildDetail
     devuelve exactamente los registros que componen esa cifra, con la
     misma definición y el mismo periodo que usa el cálculo: si la
     cifra dice N o suma X, la lista tiene N registros o suma X, y las
     medias/porcentajes declaran su base en la nota. Función pura
     (probable en node --test); la vista solo la pinta. */
  function sortDescDate(records) {
    return records.sort(function (a, b) {
      return String(b.date || "").localeCompare(String(a.date || "")) ||
        String(a.title || "").localeCompare(String(b.title || ""));
    });
  }
  function buildDetail(api, state, key, money) {
    api = api || {}; state = state || {};
    money = typeof money === "function" ? money : fmtMoneyFallback;
    var range = resolveRange(state.preset, state.customStart, state.customEnd);
    var prevR = previousRange(range);
    var parts = String(key || "").split(":");
    var ds = parts[0] || "", kind = parts[1] || "", param = parts.slice(2).join(":");
    try { param = decodeURIComponent(param); } catch (e) { /* parámetro tal cual */ }
    var out = {
      key: String(key || ""), dataset: ds, range: range, prevRange: prevR,
      title: "Detalle", note: "", records: [], sums: { count: 0, total: null },
      totalText: "", emptyText: "Sin registros en este periodo."
    };
    function finish(totalText) {
      out.sums.count = out.records.length;
      out.totalText = totalText || (out.records.length + (out.records.length === 1 ? " registro" : " registros"));
      return out;
    }
    function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

    if (ds === "expenses") {
      var tx = api.transactions || [];
      var gastos = filterRange(tx.filter(function (x) { return x.type === "Gasto"; }), range.start, range.end);
      var ingresos = filterRange(tx.filter(function (x) { return x.type === "Ingreso"; }), range.start, range.end);
      var gastosPrev = filterRange(tx.filter(function (x) { return x.type === "Gasto"; }), prevR.start, prevR.end);
      var txRec = function (x, tag) {
        return {
          id: x.id || "", date: String(x.date || "").slice(0, 10),
          title: x.title || x.category || x.type || "Movimiento",
          meta: [String(x.date || "").slice(0, 10), x.category || "Otros", x.type, tag].filter(Boolean).join(" · "),
          valueText: money(amountOf(x)), amount: amountOf(x),
          edit: x.id ? "transactions:" + x.id : ""
        };
      };
      var txList = function (items, tag) { return sortDescDate(items.map(function (x) { return txRec(x, tag); })); };
      var txTotal = function (items) { return sumValues(items, amountOf); };
      if (kind === "income") {
        out.title = "Ingresos del periodo";
        out.note = "Solo movimientos de tipo Ingreso con fecha en el periodo, los mismos que suma la cifra «Ingresos».";
        out.records = txList(ingresos);
        out.sums.total = txTotal(ingresos);
        return finish(plural(out.records.length, "ingreso", "ingresos") + " · Suma: " + money(out.sums.total));
      }
      if (kind === "cat") {
        var enCat = gastos.filter(function (x) { return (x.category || "Otros") === param; });
        out.title = "Gastos · " + param;
        out.note = "Solo gastos de la categoría «" + param + "» en el periodo, los mismos que suman su barra, su porción y su fila de la tabla.";
        out.records = txList(enCat);
        out.sums.total = txTotal(enCat);
        return finish(plural(out.records.length, "gasto", "gastos") + " · Suma: " + money(out.sums.total));
      }
      if (kind === "others") {
        /* Misma agrupación que pieSlices: categorías con suma positiva,
           las 7 mayores con nombre y el resto en «Otros». */
        var positivas = sortedEntries(sumBy(gastos, function (x) { return x.category || "Otros"; }, amountOf))
          .filter(function (c) { return c.value > 0; });
        var cola = positivas.slice(7).map(function (c) { return c.label; });
        var enCola = gastos.filter(function (x) { return cola.indexOf(x.category || "Otros") >= 0; });
        out.title = "Gastos · Otras categorías";
        out.note = cola.length
          ? "Categorías agrupadas en «Otros» en el gráfico redondo (" + cola.join(", ") + "): sus gastos del periodo suman la porción «Otros»."
          : "No hay categorías agrupadas en «Otros» en este periodo.";
        out.records = txList(enCola);
        out.sums.total = txTotal(enCola);
        out.sums.categorias = cola;
        return finish(plural(out.records.length, "gasto", "gastos") + " · Suma: " + money(out.sums.total));
      }
      if (kind === "prev" || kind === "prevlist") {
        var totalCur = txTotal(gastos), totalPrev = txTotal(gastosPrev);
        out.sums.cur = totalCur; out.sums.prev = totalPrev;
        out.sums.curCount = gastos.length; out.sums.prevCount = gastosPrev.length;
        if (kind === "prevlist") {
          out.title = "Gastos del periodo anterior";
          out.note = "Solo gastos del periodo anterior (" + prevR.start + " – " + prevR.end + "), la línea discontinua de la evolución.";
          out.records = txList(gastosPrev);
          out.sums.total = totalPrev;
          return finish(plural(out.records.length, "gasto", "gastos") + " · Suma: " + money(totalPrev));
        }
        out.title = "Comparativa de gastos";
        out.note = "Base del porcentaje: gastos de este periodo y del anterior (" + prevR.start + " – " + prevR.end + "), cada uno con su etiqueta.";
        out.records = sortDescDate(txList(gastos, "Este periodo").concat(txList(gastosPrev, "Periodo anterior")));
        out.sums.total = totalCur;
        return finish("Este periodo: " + money(totalCur) + " (" + plural(gastos.length, "gasto", "gastos") +
          ") · Periodo anterior: " + money(totalPrev) + " (" + plural(gastosPrev.length, "gasto", "gastos") + ")");
      }
      out.title = "Gastos del periodo";
      out.note = "Solo movimientos de tipo Gasto con fecha en el periodo, los mismos que suma la cifra «Gasto total» y dibujan la evolución.";
      out.records = txList(gastos);
      out.sums.total = txTotal(gastos);
      return finish(plural(out.records.length, "gasto", "gastos") + " · Suma: " + money(out.sums.total));
    }

    if (ds === "grades") {
      var todas = filterRange(api.evaluations || [], range.start, range.end);
      var items = todas;
      if (state.gradeStudent) items = items.filter(function (x) { return (x.student || "") === state.gradeStudent; });
      if (state.gradeSubject) items = items.filter(function (x) { return (x.subject || "") === state.gradeSubject; });
      var prevItems = filterRange(api.evaluations || [], prevR.start, prevR.end);
      var filtroTxt = (state.gradeStudent || state.gradeSubject)
        ? " Con el filtro activo (" + [state.gradeStudent, state.gradeSubject].filter(Boolean).join(" · ") + ")." : "";
      var evRec = function (x, tag) {
        var g = grade10(x);
        return {
          id: x.id || "", date: String(x.date || "").slice(0, 10),
          title: x.student || "Sin alumno",
          meta: [String(x.date || "").slice(0, 10), x.subject || "Sin asignatura",
            (x.score !== undefined && x.score !== "" ? x.score + "/" + (x.maxScore || 10) : ""), tag].filter(Boolean).join(" · "),
          valueText: g === null ? "—" : fmtNum(g, 2) + " / 10",
          edit: x.id ? "evaluations:" + x.id : ""
        };
      };
      var evList = function (list, tag) { return sortDescDate(list.map(function (x) { return evRec(x, tag); })); };
      var evFinish = function (list, nota) {
        var avg = avgValues(list, grade10);
        var sinNota = list.filter(function (x) { return grade10(x) === null; }).length;
        out.note = nota + (sinNota ? " " + plural(sinNota, "evaluación sin nota válida no cuenta", "evaluaciones sin nota válida no cuentan") + " en la media." : "");
        out.sums.total = avg;
        out.sums.sinNota = sinNota;
        return finish(plural(list.length, "evaluación", "evaluaciones") +
          (avg === null ? "" : " · Media: " + fmtNum(avg, 2) + " / 10"));
      };
      if (kind === "one") {
        var una = (api.evaluations || []).filter(function (x) { return String(x.id || "") === param; });
        out.title = "Evaluación";
        out.records = evList(una);
        return evFinish(una, "La evaluación de la fila tocada en la tabla de detalle.");
      }
      if (kind === "max" || kind === "min") {
        var mm = minMax(items, grade10);
        var extremo = kind === "max" ? mm.max : mm.min;
        var enExtremo = extremo === null ? [] : items.filter(function (x) {
          var g = grade10(x); return g !== null && Math.abs(g - extremo) < 1e-9;
        });
        out.title = kind === "max" ? "Nota más alta" : "Nota más baja";
        out.records = evList(enExtremo);
        out.sums.total = extremo;
        out.note = "Evaluaciones del periodo que alcanzan la nota " + (kind === "max" ? "más alta" : "más baja") +
          (extremo === null ? "" : " (" + fmtNum(extremo, 2) + " / 10)") + "." + filtroTxt;
        return finish(plural(out.records.length, "evaluación", "evaluaciones") +
          (extremo === null ? "" : " · " + fmtNum(extremo, 2) + " / 10"));
      }
      if (kind === "students" || kind === "subjects") {
        var porAlumno = kind === "students";
        var grupos = {};
        items.forEach(function (x) {
          var nombre = porAlumno ? (x.student || "Sin alumno") : (x.subject || "Sin asignatura");
          (grupos[nombre] = grupos[nombre] || []).push(x);
        });
        out.title = porAlumno ? "Alumnos del periodo" : "Asignaturas del periodo";
        out.note = (porAlumno ? "Alumnos" : "Asignaturas") + " con evaluaciones en el periodo; toca uno para ver solo sus evaluaciones." + filtroTxt;
        out.records = Object.keys(grupos).sort().map(function (nombre) {
          var list = grupos[nombre], avg = avgValues(list, grade10);
          return {
            id: "", date: "", title: nombre,
            meta: plural(list.length, "evaluación", "evaluaciones"),
            valueText: avg === null ? "—" : "Media " + fmtNum(avg, 2) + " / 10",
            detail: "grades:" + (porAlumno ? "student:" : "subject:") + encodeURIComponent(nombre)
          };
        });
        out.sums.total = items.length;
        return finish(plural(out.records.length, porAlumno ? "alumno" : "asignatura", porAlumno ? "alumnos" : "asignaturas") +
          " · " + plural(items.length, "evaluación", "evaluaciones"));
      }
      if (kind === "student" || kind === "subject") {
        var deUno = items.filter(function (x) {
          return kind === "student" ? (x.student || "Sin alumno") === param : (x.subject || "Sin asignatura") === param;
        });
        out.title = (kind === "student" ? "Notas · " : "Asignatura · ") + param;
        out.records = evList(deUno);
        return evFinish(deUno, "Solo evaluaciones de «" + param + "» en el periodo, las mismas de su barra en el desglose." + filtroTxt);
      }
      if (kind === "band") {
        var bandas = [
          { label: "Suspenso (menos de 5)", test: function (g) { return g < 5; } },
          { label: "Aprobado (5 a 6,9)", test: function (g) { return g >= 5 && g < 7; } },
          { label: "Notable (7 a 8,9)", test: function (g) { return g >= 7 && g < 9; } },
          { label: "Sobresaliente (9 a 10)", test: function (g) { return g >= 9; } }
        ];
        var banda = bandas[Number(param)] || bandas[0];
        var enBanda = items.filter(function (x) { var g = grade10(x); return g !== null && banda.test(g); });
        out.title = "Notas · " + banda.label;
        out.records = evList(enBanda);
        return evFinish(enBanda, "Evaluaciones del periodo en la franja «" + banda.label + "», las mismas que cuenta su porción del gráfico." + filtroTxt);
      }
      if (kind === "prev" || kind === "prevlist") {
        var avgCur = avgValues(items, grade10), avgPrev = avgValues(prevItems, grade10);
        out.sums.cur = avgCur; out.sums.prev = avgPrev;
        out.sums.curCount = items.length; out.sums.prevCount = prevItems.length;
        if (kind === "prevlist") {
          out.title = "Notas del periodo anterior";
          out.records = evList(prevItems);
          return evFinish(prevItems, "Evaluaciones del periodo anterior (" + prevR.start + " – " + prevR.end +
            "), la línea discontinua. Como en la cifra, el periodo anterior no aplica el filtro de alumno/asignatura.");
        }
        out.title = "Comparativa de notas";
        out.records = sortDescDate(evList(items, "Este periodo").concat(evList(prevItems, "Periodo anterior")));
        out.sums.total = avgCur;
        out.note = "Base de la comparativa: evaluaciones de este periodo y del anterior (" + prevR.start + " – " + prevR.end +
          "), cada una con su etiqueta. Como en la cifra, el periodo anterior no aplica el filtro de alumno/asignatura." + filtroTxt;
        return finish("Este periodo: " + (avgCur === null ? "—" : fmtNum(avgCur, 2) + " / 10") +
          " (" + plural(items.length, "evaluación", "evaluaciones") + ") · Periodo anterior: " +
          (avgPrev === null ? "—" : fmtNum(avgPrev, 2) + " / 10") +
          " (" + plural(prevItems.length, "evaluación", "evaluaciones") + ")");
      }
      out.title = "Notas del periodo";
      out.records = evList(items);
      return evFinish(items, "Evaluaciones del periodo, la base de la nota media y de la evolución." + filtroTxt);
    }

    if (ds === "weight" || ds === "sleep") {
      var type = ds, title = ds === "sleep" ? "Sueño" : "Peso", unit = ds === "sleep" ? "h" : "kg";
      var valFn = ds === "sleep" ? sleepHours : weightKg;
      var metricas = filterRange((api.healthMetrics || []).filter(function (x) { return x.type === type; }), range.start, range.end)
        .slice().sort(function (a, b) { return String(a.date || "").localeCompare(String(b.date || "")); });
      var metricasPrev = filterRange((api.healthMetrics || []).filter(function (x) { return x.type === type; }), prevR.start, prevR.end);
      var mRec = function (x, tag) {
        var v = valFn(x);
        return {
          id: x.id || "", date: String(x.date || "").slice(0, 10), title: title,
          meta: [String(x.date || "").slice(0, 10), tag].filter(Boolean).join(" · "),
          valueText: v === null || !isFinite(v) ? "—" : fmtNum(v, 1) + " " + unit
        };
      };
      var mList = function (list, tag) { return sortDescDate(list.map(function (x) { return mRec(x, tag); })); };
      var mFinish = function (list, nota) {
        var avg = avgValues(list, valFn);
        var sinValor = list.filter(function (x) { var v = valFn(x); return v === null || !isFinite(v); }).length;
        out.note = nota + (sinValor ? " " + plural(sinValor, "registro sin valor válido no cuenta", "registros sin valor válido no cuentan") + " en la media." : "");
        out.sums.total = avg;
        out.sums.sinValor = sinValor;
        return finish(plural(list.length, "registro", "registros") +
          (avg === null ? "" : " · Media: " + fmtNum(avg, 1) + " " + unit));
      };
      if (kind === "one") {
        var uno = (api.healthMetrics || []).filter(function (x) { return String(x.id || "") === param; });
        out.title = "Registro de " + title.toLowerCase();
        out.records = mList(uno);
        return mFinish(uno, "El registro de la fila tocada en la tabla de detalle.");
      }
      if (kind === "min" || kind === "max") {
        var mm2 = minMax(metricas, valFn);
        var extremo2 = kind === "max" ? mm2.max : mm2.min;
        var enExtremo2 = extremo2 === null ? [] : metricas.filter(function (x) {
          var v = valFn(x); return v !== null && isFinite(v) && Math.abs(v - extremo2) < 1e-9;
        });
        out.title = title + " · " + (kind === "max" ? "Máximo" : "Mínimo");
        out.records = mList(enExtremo2);
        out.sums.total = extremo2;
        out.note = "Registros del periodo que alcanzan el " + (kind === "max" ? "máximo" : "mínimo") +
          (extremo2 === null ? "" : " (" + fmtNum(extremo2, 1) + " " + unit + ")") + ".";
        return finish(plural(out.records.length, "registro", "registros") +
          (extremo2 === null ? "" : " · " + fmtNum(extremo2, 1) + " " + unit));
      }
      if (kind === "evolution") {
        var validas = metricas.filter(function (x) { var v = valFn(x); return v !== null && isFinite(v); });
        var primero = validas[0], ultimo = validas[validas.length - 1];
        out.title = title + " · Evolución";
        if (!validas.length) {
          out.records = [];
          out.note = "Sin registros válidos en el periodo: no hay evolución que mostrar.";
          return finish("0 registros");
        }
        out.records = primero === ultimo
          ? [mRec(primero, "Único registro válido")]
          : sortDescDate([mRec(primero, "Primero del periodo"), mRec(ultimo, "Último del periodo")]);
        out.sums.total = valFn(ultimo) - valFn(primero);
        out.note = "Primer y último registro válido del periodo: la evolución es el último menos el primero (" +
          fmtNum(valFn(primero), 1) + " → " + fmtNum(valFn(ultimo), 1) + " " + unit + ").";
        return finish("Evolución: " + fmtNum(out.sums.total, 1) + " " + unit);
      }
      if (kind === "short" || kind === "band") {
        var bandasSueno = [
          { label: "Menos de 6 h", test: function (v) { return v < 6; } },
          { label: "De 6 a 7 h", test: function (v) { return v >= 6 && v < 7; } },
          { label: "De 7 a 8 h", test: function (v) { return v >= 7 && v < 8; } },
          { label: "8 h o más", test: function (v) { return v >= 8; } }
        ];
        var bandaS = kind === "short"
          ? { label: "Menos de 7 h", test: function (v) { return v < 7; } }
          : (bandasSueno[Number(param)] || bandasSueno[0]);
        var enBandaS = metricas.filter(function (x) { var v = valFn(x); return v !== null && isFinite(v) && bandaS.test(v); });
        out.title = "Sueño · " + bandaS.label;
        out.records = mList(enBandaS);
        return mFinish(enBandaS, "Noches del periodo en «" + bandaS.label + "», las mismas que cuenta " +
          (kind === "short" ? "la cifra «Noches de menos de 7 h»." : "su porción del gráfico."));
      }
      if (kind === "prev" || kind === "prevlist") {
        var avgCur2 = avgValues(metricas, valFn), avgPrev2 = avgValues(metricasPrev, valFn);
        out.sums.cur = avgCur2; out.sums.prev = avgPrev2;
        out.sums.curCount = metricas.length; out.sums.prevCount = metricasPrev.length;
        if (kind === "prevlist") {
          out.title = title + " del periodo anterior";
          out.records = mList(metricasPrev);
          return mFinish(metricasPrev, "Registros del periodo anterior (" + prevR.start + " – " + prevR.end + "), la línea discontinua.");
        }
        out.title = "Comparativa de " + title.toLowerCase();
        out.records = sortDescDate(mList(metricas, "Este periodo").concat(mList(metricasPrev, "Periodo anterior")));
        out.sums.total = avgCur2;
        out.note = "Base de la comparativa: registros de este periodo y del anterior (" + prevR.start + " – " + prevR.end + "), cada uno con su etiqueta.";
        return finish("Este periodo: " + (avgCur2 === null ? "—" : fmtNum(avgCur2, 1) + " " + unit) +
          " (" + plural(metricas.length, "registro", "registros") + ") · Periodo anterior: " +
          (avgPrev2 === null ? "—" : fmtNum(avgPrev2, 1) + " " + unit) +
          " (" + plural(metricasPrev.length, "registro", "registros") + ")");
      }
      out.title = "Registros de " + title.toLowerCase() + " del periodo";
      out.records = mList(metricas);
      return mFinish(metricas, "Registros del periodo, la base de la media y de la evolución.");
    }

    if (ds === "habits") {
      var habits = api.habits || [], checks = api.habitChecks || {};
      var diasDe = function (r) {
        var list = [], n = diffDays(r.start, r.end) + 1;
        for (var i = 0; i < n; i++) list.push(addDaysISO(r.start, i));
        return list;
      };
      var dias = diasDe(range), diasPrev = diasDe(prevR);
      var diaRec = function (h, d, hecho, tag) {
        return {
          id: h.id || "", date: d, title: h.title || "Hábito",
          meta: [d, hecho ? "Completado" : "Pendiente", tag].filter(Boolean).join(" · "),
          valueText: hecho ? "✔" : "—",
          edit: h.id ? "habits:" + h.id : ""
        };
      };
      var diasLista = function (r, hecho, tag, soloHabito) {
        var list = [];
        habits.forEach(function (h) {
          if (soloHabito && String(h.id || "") !== soloHabito) return;
          diasDe(r).forEach(function (d) {
            if (!!(checks[h.id] || {})[d] === hecho) list.push(diaRec(h, d, hecho, tag));
          });
        });
        return sortDescDate(list);
      };
      var porHabito = habits.map(function (h) {
        var done = dias.filter(function (d) { return (checks[h.id] || {})[d]; }).length;
        return { id: h.id || "", label: h.title || "Hábito", done: done, days: dias.length,
          pct: dias.length ? Math.round(done / dias.length * 100) : 0 };
      });
      var totalDone = porHabito.reduce(function (a, x) { return a + x.done; }, 0);
      if (kind === "pending") {
        out.title = "Días pendientes";
        out.note = "Días del periodo sin completar de cada hábito: hábitos × días menos completados, como la porción «Pendientes».";
        out.records = diasLista(range, false);
        out.sums.total = out.records.length;
        return finish(plural(out.records.length, "día pendiente", "días pendientes"));
      }
      if (kind === "list") {
        out.title = "Hábitos seguidos";
        out.note = "Hábitos seguidos en el periodo; toca uno para ver sus días completados.";
        out.records = porHabito.map(function (x) {
          return {
            id: x.id, date: "", title: x.label,
            meta: x.done + " de " + x.days + " días",
            valueText: x.pct + " %",
            detail: "habits:habit:" + encodeURIComponent(x.id)
          };
        });
        out.sums.total = totalDone;
        return finish(plural(out.records.length, "hábito", "hábitos") + " · " +
          plural(totalDone, "día completado", "días completados"));
      }
      if (kind === "habit" || kind === "best") {
        var elegido = kind === "best"
          ? porHabito.slice().sort(function (a, b) { return b.pct - a.pct; })[0]
          : porHabito.filter(function (x) { return String(x.id) === param; })[0];
        if (!elegido) {
          out.title = "Hábito";
          out.note = "Ese hábito ya no existe o no hay hábitos en este periodo.";
          out.records = [];
          return finish("0 registros");
        }
        out.title = "Hábito · " + elegido.label;
        out.note = "Días completados de «" + elegido.label + "» en el periodo: " + elegido.done + " de " +
          elegido.days + " días (" + elegido.pct + " %); los " + (elegido.days - elegido.done) +
          " pendientes no se listan aquí.";
        out.records = diasLista(range, true, "", String(elegido.id));
        out.sums.total = elegido.done;
        out.sums.pct = elegido.pct;
        return finish(plural(out.records.length, "día completado", "días completados") +
          " de " + elegido.days + " (" + elegido.pct + " %)");
      }
      if (kind === "prev" || kind === "prevlist") {
        var prevDone = diasLista(prevR, true).length;
        out.sums.cur = totalDone; out.sums.prev = prevDone;
        out.sums.curCount = totalDone; out.sums.prevCount = prevDone;
        if (kind === "prevlist") {
          out.title = "Hábitos completados en el periodo anterior";
          out.note = "Días completados del periodo anterior (" + prevR.start + " – " + prevR.end + ").";
          out.records = diasLista(prevR, true);
          out.sums.total = prevDone;
          return finish(plural(out.records.length, "día completado", "días completados"));
        }
        out.title = "Comparativa de hábitos";
        out.note = "Base de la comparativa: días completados de este periodo y del anterior (" +
          prevR.start + " – " + prevR.end + "), cada uno con su etiqueta.";
        out.records = sortDescDate(diasLista(range, true, "Este periodo").concat(diasLista(prevR, true, "Periodo anterior")));
        out.sums.total = totalDone;
        return finish("Este periodo: " + plural(totalDone, "día completado", "días completados") +
          " · Periodo anterior: " + plural(prevDone, "día completado", "días completados"));
      }
      var avgPct = porHabito.length
        ? Math.round(porHabito.reduce(function (a, x) { return a + x.pct; }, 0) / porHabito.length) : 0;
      out.title = "Días completados del periodo";
      out.note = "Días completados de todos los hábitos en el periodo. El cumplimiento medio (" + avgPct +
        " %) es la media del porcentaje de cada hábito sobre los " + dias.length + " días del periodo.";
      out.records = diasLista(range, true);
      out.sums.total = totalDone;
      out.sums.avgPct = avgPct;
      return finish(plural(out.records.length, "día completado", "días completados") +
        " · Cumplimiento medio: " + avgPct + " %");
    }

    out.note = "Este apartado no tiene lista de registros asociada.";
    return finish("0 registros");
  }

  /* ---------- Interfaz ---------- */
  var rootEl = null, api = null;
  var state = { dataset: "expenses", preset: "30d", customStart: "", customEnd: "", compare: true, gradeStudent: "", gradeSubject: "" };
  var currentModel = null;

  function moneyFmt(n) { return api && typeof api.money === "function" ? api.money(n) : fmtMoneyFallback(n); }
  function dateFmt(iso) { return api && typeof api.dateText === "function" ? api.dateText(iso) : iso; }
  function esc(s) { return api && typeof api.esc === "function" ? api.esc(s) : escHtml(s); }
  function say(msg) { if (api && typeof api.toast === "function") api.toast(msg); }

  function rangeLabel(range) { return dateFmt(range.start) + " – " + dateFmt(range.end); }

  /* Pila de detalle: tocar una cifra/gráfico/leyenda abre su lista;
     «Volver» desapila y el estado (conjunto, periodo, filtros) no se
     toca, así que se regresa a Informes con el mismo periodo. */
  var detailStack = [];

  function titleBtn(text, detail) {
    if (!detail) return "<h2>" + esc(text) + "</h2>";
    return '<h2><button type="button" class="rep-title-btn" data-rep-detail="' + esc(detail) +
      '" aria-label="' + esc(text) + ': ver la lista de registros">' + esc(text) + " ›</button></h2>";
  }
  function detailSectionHtml(range) {
    var detail = buildDetail(api, state, detailStack[detailStack.length - 1], moneyFmt);
    var rows = detail.records.map(function (r) {
      var main = '<span class="rep-detail-main"><b>' + esc(r.title) + "</b>" +
        (r.meta ? "<small>" + esc(r.meta) + "</small>" : "") + "</span>" +
        (r.valueText ? '<span class="rep-detail-value">' + esc(r.valueText) + "</span>" : "");
      if (r.detail) {
        return '<button type="button" class="rep-detail-row" data-rep-detail="' + esc(r.detail) + '">' + main + "<span>›</span></button>";
      }
      return '<div class="rep-detail-row">' + main +
        (r.edit ? '<button type="button" class="rep-detail-edit" data-edit="' + esc(r.edit) + '">Editar ›</button>' : "") + "</div>";
    }).join("");
    return '<section class="card">' +
      '<button type="button" class="rep-detail-back" data-rep-back>' +
      (detailStack.length > 1 ? "‹ Volver" : "‹ Volver a Informes") + "</button>" +
      "<h2>" + esc(detail.title) + "</h2>" +
      '<p class="rep-note">Periodo: <b>' + esc(rangeLabel(range)) + "</b></p>" +
      (detail.note ? '<p class="rep-note">' + esc(detail.note) + "</p>" : "") +
      '<p class="rep-detail-total"><b>Total de la lista: ' + esc(detail.totalText) + "</b></p>" +
      (detail.records.length
        ? '<div class="rep-detail-list">' + rows + "</div>"
        : '<p class="rep-empty">' + esc(detail.emptyText) + "</p>") +
      "</section>";
  }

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
    var header =
      '<section class="card"><h2>📊 Informes y gráficos</h2>' +
      '<p class="rep-note">Tus datos se representan y se exportan en este dispositivo. Nada se envía a ningún servidor.</p>' +
      '<p class="rep-note">Toca una cifra, un título, un gráfico o una leyenda para ver la lista de registros que lo componen.</p>' +
      '<div class="rep-chips">' + ds + "</div>" +
      '<div class="rep-chips">' + presets + "</div>" +
      (state.preset === "custom" ?
        '<div class="rep-grid"><div class="rep-field"><label for="repFrom">Desde</label><input id="repFrom" type="date" lang="es-ES" data-custom-start value="' + esc(range.start) + '"></div>' +
        '<div class="rep-field"><label for="repTo">Hasta</label><input id="repTo" type="date" lang="es-ES" data-custom-end value="' + esc(range.end) + '"></div></div>' : "") +
      '<label class="rep-check"><input type="checkbox" data-compare' + (state.compare ? " checked" : "") + '> Comparar con el periodo anterior</label>' +
      gradeFilters +
      '<p class="rep-note">Periodo: <b>' + esc(rangeLabel(range)) + "</b></p>" +
      '<div class="rep-actions"><button type="button" class="btn primary" data-action="pdf">⬇ Descargar PDF</button></div>' +
      "</section>";
    if (detailStack.length) {
      rootEl.innerHTML = header + detailSectionHtml(range);
      return;
    }
    var summary = vm.summary.map(function (s) {
      var main = "<b>" + esc(s.v) + "</b><span>" + esc(s.k) + " ›</span>";
      var sub = s.subDetail
        ? '<button type="button" class="rep-stat-sub" data-rep-detail="' + esc(s.subDetail) + '">' + esc(s.sub || "") + " ›</button>"
        : "<small>" + esc(s.sub || "") + "</small>";
      if (!s.detail) return '<div class="rep-stat"><div class="rep-stat-plain">' + main + sub + "</div></div>";
      return '<div class="rep-stat"><button type="button" class="rep-stat-btn" data-rep-detail="' + esc(s.detail) +
        '" aria-label="' + esc(s.k) + ": " + esc(s.v) + '. Ver la lista de registros">' + main +
        (s.subDetail ? "" : sub) + "</button>" + (s.subDetail ? sub : "") + "</div>";
    }).join("");
    var legend = "";
    if (vm.line && vm.line.series.length > 1) {
      legend = '<div class="rep-legend">' + vm.line.series.map(function (s) {
        var inner = '<i style="background:' + (s.color || PALETTE[0]) + '"></i>' + esc(s.label);
        return s.detail
          ? '<button type="button" class="rep-legend-btn" data-rep-detail="' + esc(s.detail) + '">' + inner + " ›</button>"
          : "<span>" + inner + "</span>";
      }).join("") + "</div>";
    }
    var barLegend = "";
    if (vm.bar && vm.bar.items.length) {
      var fmtBar = vm.bar.unit === "eur" ? moneyFmt
        : vm.bar.unit === "pct" ? function (v) { return fmtNum(v, 0) + " %"; }
        : function (v) { return fmtNum(v, 1); };
      barLegend = '<div class="rep-bar-legend">' + vm.bar.items.map(function (item) {
        var inner = '<i style="background:' + (item.color || PALETTE[0]) + '"></i>' + esc(item.label) +
          " · " + esc(fmtBar(item.value));
        return item.detail
          ? '<button type="button" class="rep-bar-legend-btn" data-rep-detail="' + esc(item.detail) + '">' + inner + " ›</button>"
          : '<span class="rep-bar-legend-btn">' + inner + "</span>";
      }).join("") + "</div>";
    }
    var pieSection = "";
    if (vm.pie && vm.pie.items && vm.pie.items.length) {
      var pieData = pieSlices(vm.pie.items, { maxSlices: vm.pie.maxSlices });
      if (pieData.slices.length) {
        var fmtV = typeof vm.pie.fmtValue === "function" ? vm.pie.fmtValue : fmtNum;
        var pieAria = vm.pie.title + ": " + pieData.slices.map(function (s) {
          return s.label + " " + fmtV(s.value) + " (" + fmtPctSlice(s.pct) + ")";
        }).join(", ") + ". Toca el gráfico o una leyenda para ver la lista de registros.";
        var pieKeyByLabel = {};
        vm.pie.items.forEach(function (item) { if (item.detail) pieKeyByLabel[item.label] = item.detail; });
        pieSection = '<section class="card">' + titleBtn(vm.pie.title, vm.pie.detail) +
          '<canvas class="rep-chart rep-pie" data-chart="pie" role="img"' +
          (vm.pie.detail ? ' data-rep-detail="' + esc(vm.pie.detail) + '"' : "") +
          ' aria-label="' + esc(pieAria) + '"></canvas>' +
          '<ul class="rep-pie-legend">' + pieData.slices.map(function (s) {
            var inner = '<i style="background:' + s.color + '"></i><span class="rep-pie-label">' + esc(s.label) +
              "</span><b>" + esc(fmtV(s.value)) + '</b><span class="rep-pie-pct">' + esc(fmtPctSlice(s.pct)) + "</span>";
            var key = s.others ? vm.pie.othersDetail : pieKeyByLabel[s.label];
            return key
              ? '<li><button type="button" class="rep-pie-legend-btn" data-rep-detail="' + esc(key) + '">' + inner + "<span>›</span></button></li>"
              : "<li>" + inner + "</li>";
          }).join("") + "</ul></section>";
      }
    }
    var table = "";
    if (vm.table && vm.table.rows.length) {
      table = '<section class="card">' + titleBtn("Detalle", vm.table.detail) +
        '<div style="overflow-x:auto"><table class="rep-table"><thead><tr>' +
        vm.table.headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        vm.table.rows.map(function (r, i) {
          var rowDetail = vm.table.rowDetails && vm.table.rowDetails[i];
          return "<tr>" + r.map(function (c, j) {
            return "<td>" + (j === 0 && rowDetail
              ? '<button type="button" class="rep-cell-btn" data-rep-detail="' + esc(rowDetail) + '">' + esc(c) + " ›</button>"
              : esc(c)) + "</td>";
          }).join("") + "</tr>";
        }).join("") +
        "</tbody></table></div></section>";
    }
    rootEl.innerHTML = header +
      '<section class="card"><h2>' + esc(vm.title) + " · " + esc(rangeLabel(range)) + '</h2><div class="rep-summary">' + summary + "</div></section>" +
      (vm.empty
        ? '<section class="card"><p>' + esc(vm.emptyHint) + "</p></section>"
        : '<section class="card">' + titleBtn("Evolución", vm.line && vm.line.detail) + legend +
          '<canvas class="rep-chart" data-chart="line" role="img"' +
          (vm.line && vm.line.detail ? ' data-rep-detail="' + esc(vm.line.detail) + '"' : "") +
          ' aria-label="Gráfico de evolución de ' + esc(vm.title) + ' con los valores en el eje vertical. Toca el gráfico para ver la lista de registros."></canvas></section>' +
          (vm.bar.items.length
            ? '<section class="card">' + titleBtn("Desglose", vm.bar.detail) +
              '<canvas class="rep-chart" data-chart="bar" role="img"' +
              (vm.bar.detail ? ' data-rep-detail="' + esc(vm.bar.detail) + '"' : "") +
              ' aria-label="Gráfico de barras de ' + esc(vm.title) + ' con los valores en el eje vertical. Toca el gráfico o una leyenda para ver la lista de registros."></canvas>' +
              barLegend + "</section>"
            : "") +
          pieSection +
          table);
    requestAnimationFrame(drawCharts);
  }
  function drawCharts() {
    if (!rootEl || !currentModel) return;
    try { drawChartsInner(); } catch (error) {
      if (typeof console !== "undefined" && console.error) console.error("Módulo Informes (gráficos):", error);
      say("No se han podido dibujar los gráficos: " + ((error && error.message) || "error desconocido") + ". Las cifras de las tablas siguen siendo correctas.");
    }
  }
  function drawChartsInner() {
    var vm = currentModel.vm;
    var lineCanvas = rootEl.querySelector('[data-chart="line"]');
    if (lineCanvas && vm.line) {
      var fit = fitCanvas(lineCanvas, 230);
      drawLineChart(fit.ctx, fit.w, fit.h, vm.line.series, { labels: vm.line.labels, unit: vm.line.unit, fmtY: vm.line.fmtY, minZero: vm.line.minZero });
    }
    var barCanvas = rootEl.querySelector('[data-chart="bar"]');
    if (barCanvas && vm.bar && vm.bar.items.length) {
      var fitB = fitCanvas(barCanvas, 240);
      drawBarChart(fitB.ctx, fitB.w, fitB.h, vm.bar.items, { unit: vm.bar.unit, fmtY: vm.bar.fmtY, fmtValue: vm.bar.fmtValue });
    }
    var pieCanvas = rootEl.querySelector('[data-chart="pie"]');
    if (pieCanvas && vm.pie && vm.pie.items && vm.pie.items.length) {
      var fitP = fitCanvas(pieCanvas, 260);
      drawPieChart(fitP.ctx, fitP.w, fitP.h, vm.pie.items, {
        donut: !!vm.pie.donut, fmtValue: vm.pie.fmtValue, maxSlices: vm.pie.maxSlices,
        centerLabel: vm.pie.centerLabel, centerValue: vm.pie.centerValue
      });
    }
  }

  /* ---------- Exportación a PDF (local, con document-pdf.js) ---------- */
  function drawChartToCanvas(kind, vm, w, h) {
    var canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    var scale = w / 620;
    /* El PDF va sobre fondo blanco: tema claro forzado y leyenda dentro
       del canvas en el gráfico redondo (no hay HTML en la página). */
    if (kind === "line") drawLineChart(ctx, w, h, vm.line.series, { labels: vm.line.labels, unit: vm.line.unit, fmtY: vm.line.fmtY, minZero: vm.line.minZero, scale: scale, theme: "light" });
    else if (kind === "pie") drawPieChart(ctx, w, h, vm.pie.items, {
      donut: !!vm.pie.donut, fmtValue: vm.pie.fmtValue, maxSlices: vm.pie.maxSlices,
      centerLabel: vm.pie.centerLabel, centerValue: vm.pie.centerValue,
      legend: true, scale: scale, theme: "light"
    });
    else drawBarChart(ctx, w, h, vm.bar.items, { unit: vm.bar.unit, fmtY: vm.bar.fmtY, fmtValue: vm.bar.fmtValue, scale: scale, theme: "light" });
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
    ctx.fillText("Mi Todo — Informe de " + vm.title, M, y);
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
      var hasPie = !!(vm.pie && vm.pie.items && vm.pie.items.length && pieSlices(vm.pie.items).slices.length);
      ctx.fillText("Desglose", M, y); y += 54;
      if (vm.bar.items.length) {
        var barH = hasPie ? 430 : 520;
        var bar = drawChartToCanvas("bar", vm, 1100, barH);
        ctx.drawImage(bar, M, y, 1100, barH);
        y += barH + 46;
      }
      if (hasPie) {
        ctx.font = "bold 32px sans-serif"; ctx.fillStyle = "#1f2937";
        ctx.fillText(vm.pie.title, M, y); y += 30;
        var pie = drawChartToCanvas("pie", vm, 1100, 440);
        ctx.drawImage(pie, M, y, 1100, 440);
        y += 486;
      }
      ctx.font = "bold 32px sans-serif"; ctx.fillStyle = "#1f2937";
      ctx.fillText("Detalle", M, y); y += 50;
      ctx.font = "26px sans-serif";
      var maxRows = Math.max(0, Math.floor((H - 150 - y) / 44));
      var rows = (vm.table ? vm.table.rows : []).slice(0, Math.min(26, maxRows));
      rows.forEach(function (r) {
        var line = r.join("  ·  ");
        ctx.fillStyle = "#1f2937";
        ctx.fillText(line.slice(0, 95), M, y);
        y += 44;
        if (y > H - 120) return;
      });
    }
    ctx.font = "22px sans-serif"; ctx.fillStyle = "#9aa3ad";
    ctx.fillText("Informe generado en el dispositivo con Mi Todo. Datos informativos: consulta la fuente oficial cuando corresponda.", M, H - 60);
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
    // B-28: el PDF va en claro; aviso previo con diálogo propio.
    try {
      if (api && typeof api.confirmPlainExport === "function" &&
          !(await api.confirmPlainExport("el PDF del informe"))) {
        say("Exportación cancelada. No se ha generado ningún PDF.");
        return;
      }
    } catch (error) {
      say("No se ha podido pedir la confirmación para generar el PDF: " +
        ((error && error.message) || "error desconocido") + ". No se ha generado ningún PDF.");
      return;
    }
    var vm = currentModel.vm, range = currentModel.range;
    var generatedAt = new Date().toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    say("Preparando el PDF…");
    try {
      var base = "informe-" + state.dataset + "-" + range.start + "--" + range.end;
      var pages = [renderPdfPage(vm, range, 0, generatedAt)];
      if (vm.bar.items.length || (vm.pie && vm.pie.items && vm.pie.items.length) || (vm.table && vm.table.rows.length)) pages.push(renderPdfPage(vm, range, 1, generatedAt));
      var files = [];
      for (var i = 0; i < pages.length; i++) {
        files.push(await canvasToJpegFile(pages[i], base + "-pag" + (i + 1) + ".jpg"));
        pages[i].width = 0; pages[i].height = 0;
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
    var backBtn = event.target.closest("[data-rep-back]");
    if (backBtn) { detailStack.pop(); render(); return; }
    var detailBtn = event.target.closest("[data-rep-detail]");
    if (detailBtn) { detailStack.push(detailBtn.dataset.repDetail); render(); return; }
    var dsBtn = event.target.closest("[data-dataset]");
    if (dsBtn) { detailStack = []; state.dataset = dsBtn.dataset.dataset; state.gradeStudent = ""; state.gradeSubject = ""; render(); return; }
    var prBtn = event.target.closest("[data-preset]");
    if (prBtn) { detailStack = []; state.preset = prBtn.dataset.preset; render(); return; }
    var actionBtn = event.target.closest("[data-action]");
    if (actionBtn && actionBtn.dataset.action === "pdf") {
      exportPdf().catch(function (error) {
        say("No se ha podido generar el PDF: " + ((error && error.message) || "error desconocido"));
      });
    }
  }
  function onChange(event) {
    var t = event.target;
    detailStack = [];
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
    /* Al cambiar el tema claro/oscuro (clase en body) los canvas se
       redibujan con los colores nuevos; sin esto los números quedarían
       con el contraste del tema anterior. */
    if (!rootEl._repThemeBound && typeof MutationObserver !== "undefined" &&
        typeof document !== "undefined" && document.body) {
      var themeObserver = new MutationObserver(function () {
        if (rootEl && rootEl.clientWidth) drawCharts();
      });
      themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      rootEl._repThemeBound = true;
    }
    detailStack = [];
    state.customStart = addDaysISO(todayISO(), -29);
    state.customEnd = todayISO();
    render();
  }

  if (typeof window !== "undefined") {
    window.MiDiaReports = Object.freeze({
      mount: mount,
      version: VERSION,
      datasets: DATASETS,
      /* API de gráficos reutilizable por otros módulos. Todos dibujan en
         un ctx 2D ya escalado (w/h en píxeles CSS) y leen el tema de las
         variables CSS salvo que opts.theme sea "light", "dark" u objeto.
         - drawLineChart(ctx, w, h, [{label,color,dashed,values}], {labels, unit, fmtY, minZero, scale, theme})
         - drawBarChart(ctx, w, h, [{label,value,color}], {unit, fmtY, fmtValue, scale, theme})
         - drawPieChart / drawDonutChart(ctx, w, h, [{label,value,color}],
             {donut, innerRatio, fmtValue, centerLabel, centerValue, legend, maxSlices, scale, theme})
           → devuelve { slices: [{label,value,pct,color,startAngle,endAngle}], total }
         unit: "eur" | "pct" | texto libre ("kg", "h") para el eje Y. */
      charts: Object.freeze({
        drawLineChart: drawLineChart,
        drawBarChart: drawBarChart,
        drawPieChart: drawPieChart,
        drawDonutChart: drawDonutChart,
        axisTicks: axisTicks,
        pieSlices: pieSlices,
        fmtAxisValue: fmtAxisValue,
        planXLabels: planXLabels,
        palette: PALETTE.slice()
      }),
      /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
      _test: {
        resolveRange: resolveRange, previousRange: previousRange,
        filterRange: filterRange, bucketize: bucketize, bucketAvgs: bucketAvgs,
        bucketTotals: bucketTotals, sumBy: sumBy, sortedEntries: sortedEntries,
        compareValues: compareValues, grade10: grade10, sleepHours: sleepHours,
        weightKg: weightKg, diffDays: diffDays, addDaysISO: addDaysISO,
        buildDetail: buildDetail, buildModel: buildModel,
        buildExpensesModel: buildExpensesModel, buildGradesModel: buildGradesModel,
        buildMetricModel: buildMetricModel, buildHabitsModel: buildHabitsModel,
        niceStep: niceStep, decimalsForStep: decimalsForStep, axisTicks: axisTicks,
        fmtAxisValue: fmtAxisValue, fmtPctSlice: fmtPctSlice,
        xLabelPositions: xLabelPositions, planXLabels: planXLabels,
        truncateLabel: truncateLabel, largestRemainderPcts: largestRemainderPcts,
        pieSlices: pieSlices, textOnColor: textOnColor,
        drawLineChart: drawLineChart, drawBarChart: drawBarChart,
        drawPieChart: drawPieChart, drawDonutChart: drawDonutChart,
        DATASETS: DATASETS, PRESETS: PRESETS, PALETTE: PALETTE
      }
    });
  }
})();
