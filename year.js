/* Mi Todo — Módulo Tu año en Mi Todo (#20).
   Resumen anual automático de todo lo vivido y registrado en la app:
   dinero, tareas, hábitos, viajes y proyectos, cine y lectura, deporte,
   clases, turnos, diario y recuerdos, eventos y lugares.
   Todo se calcula en este dispositivo a partir de los datos guardados en
   la app; nada se inventa: si de algo no hay datos en el año elegido, el
   módulo dice "Sin datos este año" en vez de poner ceros inventados.
   Privacidad (LOPD): el resumen se calcula solo con los datos del
   dispositivo. No se envía nada a ningún servidor, no se hace ninguna
   petición de red y el PDF se genera en local (misma técnica que el
   módulo Informes: páginas dibujadas en canvas en el dispositivo y
   convertidas a PDF con el generador propio, document-pdf.js). No hay
   acciones destructivas en este módulo, así que no pide confirmaciones.
   Las colecciones que aún no existen en la app (visitas al cine,
   entrenamientos, libros y películas, viajes sueltos) se leen si están
   presentes y se ignoran sin fallar si faltan: cualquier colección
   ausente o vacía se trata como vacía. */
(function () {
"use strict";

var VERSION = 1;
var NO_DATA = "Sin datos este año";
var MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/* ---------- Utilidades puras ---------- */
function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
function daysInYear(y) { return isLeap(y) ? 366 : 365; }
function normYear(y) {
  var n = Number(y);
  if (!Number.isFinite(n)) return new Date().getFullYear();
  return Math.trunc(n);
}
function arr(data, key) {
  if (!data || typeof data !== "object") return [];
  var v = data[key];
  return Array.isArray(v) ? v : [];
}
function num(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    var n = Number(v.trim().replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}
function text(v) { return v === undefined || v === null ? "" : String(v); }
function norm(s) {
  return text(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function dateYearOf(value) {
  /* Duck-type en vez de `instanceof Date`: un Date de otro reino V8 no es
     `instanceof Date` aquí y el registro se excluiría del resumen anual.
     Si no es una fecha válida (getTime NaN), se devuelve null como antes. */
  if (value && typeof value.getTime === "function") return Number.isNaN(value.getTime()) ? null : value.getFullYear();
  if (typeof value === "number" && Number.isFinite(value)) {
    var d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.getFullYear();
  }
  var s = text(value).trim();
  if (!s) return null;
  var m = s.match(/^(\d{4})-\d{2}-\d{2}/) || s.match(/^(\d{4})\//);
  if (m) return Number(m[1]);
  var parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getFullYear();
}
/* Fecha representativa de un registro: para las tareas se prefiere la
   fecha de finalización cuando existe (la app guarda la fecha límite en
   "date"); para el resto, la fecha o el inicio del registro. */
function itemDate(x) {
  if (!x || typeof x !== "object") return "";
  return x.completedAt || x.doneAt || x.completedDate || x.finishedDate ||
    x.date || x.start || x.startDate || x.watchedDate || x.dateWatched ||
    x.createdAt || "";
}
function inYear(x, year) { return dateYearOf(itemDate(x)) === year; }
function inYearDate(dateStr, year) { return dateYearOf(dateStr) === year; }
function minutesOf(x) {
  if (!x || typeof x !== "object") return 0;
  var v = x.durationMinutes !== undefined ? x.durationMinutes
    : x.durationMin !== undefined ? x.durationMin
    : x.duration !== undefined ? x.duration
    : x.minutes !== undefined ? x.minutes : 0;
  var n = num(v);
  return n > 0 ? n : 0;
}
function parseClock(s) {
  var m = /^(\d{1,2}):(\d{2})/.exec(text(s).trim());
  if (!m) return null;
  var h = Number(m[1]), min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}
/* Horas de un turno a partir de entrada y salida (admite turno de noche:
   si la salida es anterior o igual a la entrada, pasa a la madrugada). */
function shiftHours(x) {
  if (!x || typeof x !== "object") return null;
  if (x.hours !== undefined && x.hours !== null && x.hours !== "") {
    var h = num(x.hours);
    if (h > 0 && h <= 24) return h;
  }
  var start = parseClock(x.startTime), end = parseClock(x.endTime);
  if (start === null || end === null) return null;
  var diff = end - start;
  if (diff <= 0) diff += 24 * 60;
  if (diff <= 0 || diff > 24 * 60) return null;
  return diff / 60;
}
function isWorkShiftKind(kind) {
  var k = norm(kind);
  if (!k) return true;
  return !/descanso|vacacion|festivo/.test(k);
}
function isAttendedLesson(x) { return /asisti/.test(norm(x && x.status)); }
function plural(n, one, many) { return n === 1 ? one : many; }
function round1(n) { return Math.round(n * 10) / 10; }
function dedupeBy(list, keyFn) {
  var seen = {}, out = [];
  list.forEach(function (x) {
    var k = keyFn(x);
    if (!seen[k]) { seen[k] = true; out.push(x); }
  });
  return out;
}
function topByCount(items, labelFn, limit) {
  var map = {};
  items.forEach(function (x) {
    var label = labelFn(x) || "Sin título";
    if (!map[label]) map[label] = { label: label, count: 0 };
    map[label].count++;
  });
  return Object.keys(map).map(function (k) { return map[k]; })
    .sort(function (a, b) { return b.count - a.count || a.label.localeCompare(b.label, "es"); })
    .slice(0, limit || 3);
}

/* ---------- Resumen anual (función pura) ----------
   Lee todas las colecciones que la app guarda hoy y las que los módulos
   futuros (#6 cine y libros, #9 entrenamientos) añadirán, con nombres de
   campo tolerantes. Una colección ausente, vacía o con registros sin
   fecha válida simplemente no aporta nada: nunca se inventan datos. */
function yearStats(data, year) {
  var y = normYear(year);
  var d = (data && typeof data === "object") ? data : {};
  var stats = {
    year: y, daysInYear: daysInYear(y), hasData: false,
    expensesTotal: 0, expensesCount: 0, incomeTotal: 0, incomeCount: 0, balance: 0,
    expensesByMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    incomeByMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    topCategories: [],
    tasksTotal: 0, tasksCompleted: 0, tasksPending: 0,
    habitsTracked: 0, topHabits: [],
    trips: { count: 0, list: [] },
    projects: { count: 0, completed: 0, list: [] },
    movies: { count: 0, list: [] },
    books: { count: 0, list: [] },
    workouts: { count: 0, minutes: 0 },
    lessons: { given: 0, minutes: 0, income: 0, paid: 0 },
    shifts: { worked: 0, rest: 0, vacation: 0, hours: 0, byKind: [] },
    diary: { count: 0, topMood: "" },
    memories: { count: 0 },
    events: { count: 0 },
    places: { count: 0 }
  };

  /* --- Dinero: transactions (type Gasto/Ingreso, amount, date, category) --- */
  var txYear = arr(d, "transactions").filter(function (x) { return inYear(x, y); });
  var expenses = txYear.filter(function (x) { return text(x.type) === "Gasto"; });
  var income = txYear.filter(function (x) { return text(x.type) === "Ingreso"; });
  stats.expensesCount = expenses.length;
  stats.incomeCount = income.length;
  expenses.forEach(function (x) {
    var a = num(x.amount);
    stats.expensesTotal += a;
    var m = dateYearOf(itemDate(x)) === y ? Number(String(itemDate(x)).slice(5, 7)) : 0;
    if (m >= 1 && m <= 12) stats.expensesByMonth[m - 1] += a;
  });
  income.forEach(function (x) {
    var a = num(x.amount);
    stats.incomeTotal += a;
    var m = Number(String(itemDate(x)).slice(5, 7));
    if (m >= 1 && m <= 12) stats.incomeByMonth[m - 1] += a;
  });
  stats.expensesTotal = round1(stats.expensesTotal * 100) / 100;
  stats.incomeTotal = round1(stats.incomeTotal * 100) / 100;
  stats.balance = round1((stats.incomeTotal - stats.expensesTotal) * 100) / 100;
  var byCat = {};
  expenses.forEach(function (x) {
    var c = text(x.category).trim() || "Otros";
    if (!byCat[c]) byCat[c] = { label: c, value: 0, count: 0, pct: 0 };
    byCat[c].value += num(x.amount);
    byCat[c].count++;
  });
  stats.topCategories = Object.keys(byCat).map(function (k) { return byCat[k]; })
    .sort(function (a, b) { return b.value - a.value; })
    .slice(0, 3)
    .map(function (c) {
      return { label: c.label, value: round1(c.value * 100) / 100, count: c.count,
        pct: stats.expensesTotal > 0 ? round1(c.value / stats.expensesTotal * 100) : 0 };
    });

  /* --- Tareas: done=true con fecha (o fecha de finalización) en el año --- */
  var tasksYear = arr(d, "tasks").filter(function (x) { return inYear(x, y); });
  stats.tasksTotal = tasksYear.length;
  stats.tasksCompleted = tasksYear.filter(function (x) { return x.done === true || /completad|hecha/.test(norm(x.status)); }).length;
  stats.tasksPending = stats.tasksTotal - stats.tasksCompleted;

  /* --- Hábitos: habitChecks es { habitId: { "AAAA-MM-DD": true } } (o una
         lista de { habitId, date, done }). Se cuentan solo los días del año. --- */
  var habits = arr(d, "habits");
  var checks = d.habitChecks;
  var perHabit = habits.map(function (h) {
    var done = 0;
    if (checks && typeof checks === "object" && !Array.isArray(checks)) {
      var hc = checks[h.id] || {};
      if (Array.isArray(hc)) {
        hc.forEach(function (v) { if (inYearDate(v, y)) done++; });
      } else if (hc && typeof hc === "object") {
        Object.keys(hc).forEach(function (day) { if (hc[day] && inYearDate(day, y)) done++; });
      }
    } else if (Array.isArray(checks)) {
      checks.forEach(function (c) {
        if (c && (c.habitId === h.id || c.id === h.id) && c.done !== false && inYear(c, y)) done++;
      });
    }
    return { id: h.id || "", title: text(h.title).trim() || "Hábito sin nombre",
      done: done, days: stats.daysInYear,
      pct: stats.daysInYear ? Math.round(done / stats.daysInYear * 100) : 0 };
  });
  var withChecks = perHabit.filter(function (h) { return h.done > 0; });
  stats.habitsTracked = withChecks.length;
  stats.topHabits = withChecks.slice()
    .sort(function (a, b) { return b.pct - a.pct || b.done - a.done || a.title.localeCompare(b.title, "es"); })
    .slice(0, 3);

  /* --- Viajes y proyectos: projects (kind Viaje / resto) + colección trips --- */
  var tripItems = [];
  arr(d, "projects").filter(function (x) { return inYear(x, y); }).forEach(function (x) {
    var item = { title: text(x.title).trim() || "Sin título", place: text(x.place || x.destination || "").trim(),
      start: text(itemDate(x)).slice(0, 10), end: text(x.end || "").slice(0, 10),
      status: text(x.status || "").trim(), kind: text(x.kind || "").trim() };
    if (/viaje|trip/.test(norm(item.kind))) tripItems.push(item);
    else stats.projects.list.push({ title: item.title, kind: item.kind || "Proyecto", status: item.status, start: item.start });
  });
  arr(d, "trips").filter(function (x) { return inYear(x, y); }).forEach(function (x) {
    tripItems.push({ title: text(x.title || x.name || "").trim() || "Viaje sin nombre",
      place: text(x.place || x.destination || "").trim(),
      start: text(itemDate(x)).slice(0, 10), end: text(x.end || x.endDate || "").slice(0, 10),
      status: text(x.status || "").trim(), kind: "Viaje" });
  });
  stats.trips.list = dedupeBy(tripItems, function (t) { return norm(t.title) + "|" + t.start; })
    .sort(function (a, b) { return (a.start || "").localeCompare(b.start || ""); });
  stats.trips.count = stats.trips.list.length;
  stats.projects.list.sort(function (a, b) { return (a.start || "").localeCompare(b.start || ""); });
  stats.projects.count = stats.projects.list.length;
  stats.projects.completed = stats.projects.list.filter(function (p) { return /completado/.test(norm(p.status)); }).length;

  /* --- Cine y lectura: cinemaVisits + mediaItems (+ colección books) ---
     En mediaItems solo cuentan los terminados: estado de lectura o
     visionado terminado, fecha de finalización, o sin campo de estado
     (entonces la fecha es la de la visita o lectura). Los pendientes
     ("Pendiente", "Quiero ver", "Leyendo"…) no cuentan. --- */
  function isFinishedMedia(x) {
    if (x.finishedDate || x.dateWatched || x.watchedDate) return true;
    var s = norm(x.status || x.state || "");
    if (!s) return true;
    return /leido|leida|terminado|terminada|completado|completada|finished|read|visto|vista|watched/.test(s);
  }
  function mediaKind(x) {
    var k = norm(x.type || x.kind || x.mediaType || x.category || "");
    if (/pel|cine|movie|film|serie/.test(k)) return "movie";
    if (/libr|book/.test(k)) return "book";
    return "";
  }
  var movies = [], books = [];
  arr(d, "cinemaVisits").filter(function (x) { return inYear(x, y); }).forEach(function (x) {
    movies.push({ title: text(x.title || x.movie || x.movieTitle || x.film || x.name || "").trim() || "Película sin título",
      date: text(itemDate(x)).slice(0, 10) });
  });
  arr(d, "mediaItems").filter(function (x) { return inYear(x, y) && isFinishedMedia(x); }).forEach(function (x) {
    var entry = { title: text(x.title || x.name || "").trim() || "Sin título", date: text(itemDate(x)).slice(0, 10) };
    var kind = mediaKind(x);
    if (kind === "movie") movies.push(entry);
    else if (kind === "book") books.push(entry);
  });
  arr(d, "books").filter(function (x) { return inYear(x, y) && isFinishedMedia(x); }).forEach(function (x) {
    books.push({ title: text(x.title || x.name || "").trim() || "Libro sin título",
      date: text(itemDate(x)).slice(0, 10) });
  });
  stats.movies.list = dedupeBy(movies, function (m) { return norm(m.title) + "|" + m.date; })
    .sort(function (a, b) { return (a.date || "").localeCompare(b.date || ""); });
  stats.movies.count = stats.movies.list.length;
  stats.books.list = dedupeBy(books, function (b) { return norm(b.title) + "|" + b.date; })
    .sort(function (a, b) { return (a.date || "").localeCompare(b.date || ""); });
  stats.books.count = stats.books.list.length;

  /* --- Deporte: colección workouts + registros de bienestar de tipo Deporte --- */
  var workoutCount = 0, workoutMinutes = 0;
  arr(d, "workouts").filter(function (x) { return inYear(x, y); }).forEach(function (x) {
    workoutCount++;
    workoutMinutes += minutesOf(x);
  });
  arr(d, "wellbeing").filter(function (x) { return inYear(x, y) && /deporte/.test(norm(x.kind)); }).forEach(function (x) {
    workoutCount++;
    var mins = minutesOf(x);
    if (!mins && x.startTime && x.endTime) {
      var s = parseClock(x.startTime), e = parseClock(x.endTime);
      if (s !== null && e !== null) { var diff = e - s; if (diff <= 0) diff += 24 * 60; mins = diff; }
    }
    workoutMinutes += mins;
  });
  stats.workouts.count = workoutCount;
  stats.workouts.minutes = Math.round(workoutMinutes);

  /* --- Clases: lessons con estado "Asistió" en el año --- */
  arr(d, "lessons").filter(function (x) { return inYear(x, y) && isAttendedLesson(x); }).forEach(function (x) {
    stats.lessons.given++;
    stats.lessons.minutes += minutesOf(x);
    stats.lessons.income += num(x.amount);
    if (/^s[ií]/.test(norm(x.paid))) stats.lessons.paid += num(x.amount);
  });
  stats.lessons.minutes = Math.round(stats.lessons.minutes);
  stats.lessons.income = round1(stats.lessons.income * 100) / 100;
  stats.lessons.paid = round1(stats.lessons.paid * 100) / 100;

  /* --- Turnos: shifts; trabajo = todo lo que no es Descanso, Vacaciones o Festivo --- */
  var kindCounts = {};
  arr(d, "shifts").filter(function (x) { return inYear(x, y); }).forEach(function (x) {
    var kind = text(x.kind).trim() || "Otro";
    kindCounts[kind] = (kindCounts[kind] || 0) + 1;
    if (/descanso/.test(norm(kind))) { stats.shifts.rest++; return; }
    if (/vacacion/.test(norm(kind))) { stats.shifts.vacation++; return; }
    if (/festivo/.test(norm(kind))) return;
    stats.shifts.worked++;
    var h = shiftHours(x);
    if (h !== null) stats.shifts.hours += h;
  });
  stats.shifts.hours = round1(stats.shifts.hours);
  stats.shifts.byKind = Object.keys(kindCounts).map(function (k) { return { kind: k, count: kindCounts[k] }; })
    .sort(function (a, b) { return b.count - a.count; });

  /* --- Diario y recuerdos: diary (o su alias entries) y memories --- */
  var diaryItems = arr(d, "diary");
  if (!diaryItems.length) diaryItems = arr(d, "entries");
  else if (arr(d, "entries").length) {
    diaryItems = dedupeBy(diaryItems.concat(arr(d, "entries")), function (x) {
      return text(x.id || "") || (norm(x.title) + "|" + text(itemDate(x)).slice(0, 10));
    });
  }
  var diaryYear = diaryItems.filter(function (x) { return inYear(x, y); });
  stats.diary.count = diaryYear.length;
  var moodTop = topByCount(diaryYear.filter(function (x) { return text(x.mood).trim(); }), function (x) { return text(x.mood).trim(); }, 1);
  stats.diary.topMood = moodTop.length ? moodTop[0].label : "";
  stats.memories.count = arr(d, "memories").filter(function (x) { return inYear(x, y); }).length;

  /* --- Eventos y lugares visitados --- */
  stats.events.count = arr(d, "events").filter(function (x) { return inYear(x, y); }).length;
  stats.places.count = arr(d, "places").filter(function (x) { return inYear(x, y); }).length;

  stats.hasData = stats.expensesCount > 0 || stats.incomeCount > 0 ||
    stats.tasksTotal > 0 || stats.habitsTracked > 0 ||
    stats.trips.count > 0 || stats.projects.count > 0 ||
    stats.movies.count > 0 || stats.books.count > 0 ||
    stats.workouts.count > 0 || stats.lessons.given > 0 ||
    stats.shifts.worked > 0 || stats.shifts.rest > 0 || stats.shifts.vacation > 0 ||
    stats.diary.count > 0 || stats.memories.count > 0 ||
    stats.events.count > 0 || stats.places.count > 0;
  return stats;
}

/* Años con datos en alguna colección con fecha, más el año actual. */
function availableYears(data) {
  var years = {};
  var d = (data && typeof data === "object") ? data : {};
  ["transactions", "tasks", "lessons", "shifts", "projects", "diary", "entries",
   "memories", "events", "places", "cinemaVisits", "workouts", "mediaItems",
   "books", "trips", "wellbeing", "evaluations"].forEach(function (key) {
    arr(d, key).forEach(function (x) {
      var yy = dateYearOf(itemDate(x));
      if (yy !== null && yy >= 2000 && yy <= 2100) years[yy] = true;
    });
  });
  var hc = d.habitChecks;
  if (hc && typeof hc === "object" && !Array.isArray(hc)) {
    Object.keys(hc).forEach(function (id) {
      var per = hc[id] || {};
      if (per && typeof per === "object") Object.keys(per).forEach(function (day) {
        var yy = dateYearOf(day);
        if (yy !== null) years[yy] = true;
      });
    });
  }
  years[new Date().getFullYear()] = true;
  return Object.keys(years).map(function (k) { return Number(k); }).sort(function (a, b) { return b - a; });
}

/* ---------- Festivos por año (nacionales + Andalucía) ----------
   Antes la app solo traía la lista de 2027 y en diciembre de 2026 o
   en 2028 en adelante afirmaba «No hay festivos oficiales en este
   mes», que es falso. Ahora los festivos se CALCULAN para cualquier
   año: fijos nacionales, Día de Andalucía (28 feb), Epifanía y Jueves
   Santo (autonómicos andaluces, como en la lista de 2027) y Viernes
   Santo desde el Domingo de Pascua calculado (algoritmo de Butcher).
   Si un festivo fijo cae en domingo se traslada al lunes, como hizo
   Andalucía en 2027 (28 feb -> 1 mar, 15 ago -> 16 ago).
   HONESTIDAD: solo 2027 está contrastado con el BOJA en la app; para
   otros años es un cálculo habitual, no la lista oficial publicada:
   los traslados concretos y las fiestas locales de Marbella (en 2027,
   11 jun y 19 oct) los fija cada año el BOJA/ayuntamiento y pueden
   variar. Por eso holidayInfo() lo declara y ningún texto debe decir
   «no hay festivos» a secas cuando no hay datos. */
var HOLIDAY_FIXED = [
  { month: 1, day: 1, name: "Año Nuevo", scope: "Nacional" },
  { month: 1, day: 6, name: "Epifanía del Señor", scope: "Andalucía" },
  { month: 2, day: 28, name: "Día de Andalucía", scope: "Andalucía" },
  { month: 5, day: 1, name: "Fiesta del Trabajo", scope: "Nacional" },
  { month: 8, day: 15, name: "Asunción de la Virgen", scope: "Andalucía" },
  { month: 10, day: 12, name: "Fiesta Nacional de España", scope: "Nacional" },
  { month: 11, day: 1, name: "Todos los Santos", scope: "Nacional" },
  { month: 12, day: 6, name: "Día de la Constitución", scope: "Nacional" },
  { month: 12, day: 8, name: "Inmaculada Concepción", scope: "Nacional" },
  { month: 12, day: 25, name: "Navidad", scope: "Nacional" }
];
/* Fiestas locales conocidas y contrastadas, por año. No se inventan
   para años sin dato: holidayInfo() avisa de que faltan. */
var HOLIDAY_LOCAL_KNOWN = {
  2027: [
    { date: "2027-06-11", name: "Fiesta local de Marbella", scope: "Marbella" },
    { date: "2027-10-19", name: "Fiesta local de Marbella", scope: "Marbella" }
  ]
};
var HOLIDAY_VERIFIED_YEAR = 2027;

function pad2(n) { return String(n).padStart(2, "0"); }
function holidayKey(y, m, d) { return y + "-" + pad2(m) + "-" + pad2(d); }

/* Domingo de Pascua (calendario gregoriano, algoritmo de Butcher). */
function easterSunday(year) {
  var y = Math.trunc(Number(year));
  if (!Number.isFinite(y)) return "";
  var a = y % 19, b = Math.floor(y / 100), c = y % 100;
  var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  var g = Math.floor((b - f + 1) / 3);
  var h = (19 * a + b - d - g + 15) % 30;
  var i = Math.floor(c / 4), k = c % 4;
  var l = (32 + 2 * e + 2 * i - h - k) % 7;
  var m = Math.floor((a + 11 * h + 22 * l) / 451);
  var month = Math.floor((h + l - 7 * m + 114) / 31);
  var day = ((h + l - 7 * m + 114) % 31) + 1;
  return holidayKey(y, month, day);
}
function shiftHolidayKey(key, days) {
  var p = String(key).split("-").map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
  return holidayKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}
function weekdayOfKey(key) {
  var p = String(key).split("-").map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
}

/* holidaysForYear(year): [{date, name, scope}] ordenados por fecha.
   Año no válido o fuera de 1900-2200: [] (y holidayInfo lo declara;
   [] nunca significa «ese año no hay festivos»). */
function holidaysForYear(year) {
  var y = Math.trunc(Number(year));
  if (!Number.isFinite(y) || y < 1900 || y > 2200) return [];
  var out = HOLIDAY_FIXED.map(function (h) {
    var date = holidayKey(y, h.month, h.day);
    var name = h.name;
    if (weekdayOfKey(date) === 0) { /* domingo -> lunes */
      date = shiftHolidayKey(date, 1);
      name = h.name + (/^(Epifanía|Asunción|Fiesta)/.test(h.name) ? " (trasladada)" : " (trasladado)");
    }
    return { date: date, name: name, scope: h.scope };
  });
  var easter = easterSunday(y);
  out.push({ date: shiftHolidayKey(easter, -3), name: "Jueves Santo", scope: "Andalucía" });
  out.push({ date: shiftHolidayKey(easter, -2), name: "Viernes Santo", scope: "Nacional" });
  (HOLIDAY_LOCAL_KNOWN[y] || []).forEach(function (h) {
    out.push({ date: h.date, name: h.name, scope: h.scope });
  });
  out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name, "es"); });
  return out;
}
function holidaysOn(dateKey) {
  var key = String(dateKey || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return [];
  return holidaysForYear(Number(key.slice(0, 4))).filter(function (h) { return h.date === key; });
}
/* holidayInfo(year): lista + declaración honesta de su fiabilidad. */
function holidayInfo(year) {
  var y = Math.trunc(Number(year));
  var holidays = holidaysForYear(y);
  if (!holidays.length) {
    return { year: y, holidays: [], calculated: false, verified: false,
      note: "No hay datos de festivos para ese año en la app; eso no significa que no los haya. Consulta el calendario laboral oficial en el BOJA." };
  }
  var verified = y === HOLIDAY_VERIFIED_YEAR;
  return { year: y, holidays: holidays, calculated: true, verified: verified,
    note: verified
      ? "Calendario laboral de Andalucía y fiestas locales de Marbella de 2027, contrastado en la app."
      : "Festivos calculados para " + y + " (nacionales, Andalucía y Semana Santa). Los traslados concretos y las fiestas locales de Marbella los publica cada año el BOJA y pueden variar; solo 2027 está contrastado en la app." };
}
/* holidayMonthInfo(year, month0): festivos de ese mes (month0 = 0-11)
   y el texto honesto para cuando no hay ninguno en el mes. */
function holidayMonthInfo(year, month0) {
  var info = holidayInfo(year);
  var m = Math.trunc(Number(month0));
  var list = info.holidays.filter(function (h) { return Number(h.date.slice(5, 7)) === m + 1; });
  return { year: info.year, month: m, holidays: list, calculated: info.calculated,
    verified: info.verified, note: info.note,
    emptyMessage: info.calculated
      ? "No hay festivos calculados en este mes según el calendario nacional y andaluz calculado. Las fiestas locales de Marbella de este año pueden no estar incluidas; consúltalas en el BOJA."
      : info.note };
}

/* ---------- Presentación ---------- */
var api = null;
var rootEl = null;
var state = { year: new Date().getFullYear(), stats: null, exporting: false };

function esc(s) {
  if (api && typeof api.esc === "function") return api.esc(s);
  return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function moneyFmt(n) {
  if (api && typeof api.money === "function") return api.money(n);
  return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function dateFmt(iso) {
  if (api && typeof api.dateText === "function") return api.dateText(iso);
  var s = text(iso).slice(0, 10);
  if (!s) return "";
  var p = s.split("-");
  if (p.length !== 3) return s;
  return p[2] + "/" + p[1] + "/" + p[0];
}
function say(msg) { if (api && typeof api.toast === "function") api.toast(msg); }
function fmtInt(n) { return Number(n || 0).toLocaleString("es-ES"); }
function emptyBlock(hint) {
  return "<div class=\"empty\"><b>" + NO_DATA + "</b><p>" + esc(hint) + "</p></div>";
}
function statCard(label, value, icon) {
  return "<div class=\"stat-card\"><span class=\"stat-icon\">" + icon + "</span><small>" +
    esc(label) + "</small><strong>" + esc(value) + "</strong></div>";
}
function topList(items, lineFn) {
  if (!items.length) return "";
  return "<div class=\"list\">" + items.map(function (it) {
    return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(lineFn(it).title) + "</b>" +
      (lineFn(it).sub ? "<small>" + esc(lineFn(it).sub) + "</small>" : "") + "</div></div>";
  }).join("") + "</div>";
}

function render() {
  if (!rootEl) return;
  try {
    state.stats = yearStats(api && api.data ? api.data : {}, state.year);
  } catch (err) {
    rootEl.innerHTML = "<section class=\"card\" role=\"alert\"><h2>Tu año en Mi Todo</h2>" +
      "<p>No se ha podido calcular el resumen de " + esc(String(state.year)) + ": " +
      esc((err && err.message) || "error desconocido") + ". Tus datos no se han modificado.</p></section>";
    say("No se ha podido calcular el resumen de " + state.year + ".");
    return;
  }
  var s = state.stats;
  var years = availableYears(api && api.data ? api.data : {});
  if (years.indexOf(state.year) < 0) years.unshift(state.year);
  var options = years.map(function (yy) {
    return "<option value=\"" + yy + "\"" + (yy === state.year ? " selected" : "") + ">" + yy + "</option>";
  }).join("");

  var moneyCard = (s.expensesCount || s.incomeCount)
    ? "<p><b>Gastos:</b> " + esc(moneyFmt(s.expensesTotal)) + " en " + fmtInt(s.expensesCount) + " " + plural(s.expensesCount, "gasto", "gastos") +
      "<br><b>Ingresos:</b> " + esc(moneyFmt(s.incomeTotal)) + " en " + fmtInt(s.incomeCount) + " " + plural(s.incomeCount, "ingreso", "ingresos") +
      "<br><b>Balance:</b> " + esc(moneyFmt(s.balance)) + "</p>" +
      (s.topCategories.length
        ? "<h3>Donde más gastaste</h3>" + topList(s.topCategories, function (c) {
            return { title: c.label + " · " + moneyFmt(c.value), sub: fmtInt(c.count) + " " + plural(c.count, "gasto", "gastos") + " · " + c.pct + " % del gasto total" };
          })
        : "")
    : emptyBlock("No registraste gastos ni ingresos en " + s.year + ".");

  var tasksCard = (s.tasksTotal || s.habitsTracked)
    ? "<p><b>Tareas completadas:</b> " + fmtInt(s.tasksCompleted) + " de " + fmtInt(s.tasksTotal) + "</p>" +
      (s.topHabits.length
        ? "<h3>Hábitos más constantes</h3>" + topList(s.topHabits, function (h) {
            return { title: h.title, sub: fmtInt(h.done) + " " + plural(h.done, "día", "días") + " de " + fmtInt(h.days) + " · " + h.pct + " %" };
          })
        : "<p class=\"muted\">Sin hábitos con registros en " + s.year + ".</p>")
    : emptyBlock("No hay tareas ni hábitos con registros en " + s.year + ".");

  var tripsCard = (s.trips.count || s.projects.count)
    ? (s.trips.count
        ? "<h3>Viajes (" + fmtInt(s.trips.count) + ")</h3>" + topList(s.trips.list.slice(0, 5), function (t) {
            return { title: t.title, sub: (t.place ? t.place + " · " : "") + (t.start ? dateFmt(t.start) : "") + (t.end && t.end !== t.start ? " – " + dateFmt(t.end) : "") };
          })
        : "<p class=\"muted\">Sin viajes en " + s.year + ".</p>") +
      (s.projects.count
        ? "<h3>Proyectos (" + fmtInt(s.projects.count) + ", " + fmtInt(s.projects.completed) + " completados)</h3>" +
          topList(s.projects.list.slice(0, 5), function (p) {
            return { title: p.title, sub: (p.kind ? p.kind + " · " : "") + (p.status || "Sin estado") + (p.start ? " · " + dateFmt(p.start) : "") };
          })
        : "")
    : emptyBlock("No hay viajes ni proyectos con fecha en " + s.year + ".");

  var cultureCard = (s.movies.count || s.books.count)
    ? (s.movies.count
        ? "<h3>Películas vistas (" + fmtInt(s.movies.count) + ")</h3>" + topList(s.movies.list.slice(0, 5), function (m) {
            return { title: m.title, sub: m.date ? dateFmt(m.date) : "" };
          })
        : "<p class=\"muted\">Sin películas registradas en " + s.year + ".</p>") +
      (s.books.count
        ? "<h3>Libros leídos (" + fmtInt(s.books.count) + ")</h3>" + topList(s.books.list.slice(0, 5), function (b) {
            return { title: b.title, sub: b.date ? dateFmt(b.date) : "" };
          })
        : "<p class=\"muted\">Sin libros terminados en " + s.year + ".</p>")
    : emptyBlock("Aún no hay visitas al cine ni libros terminados en " + s.year + ".");

  var sportCard = s.workouts.count
    ? "<p><b>Entrenamientos:</b> " + fmtInt(s.workouts.count) +
      "<br><b>Tiempo total:</b> " + fmtInt(s.workouts.minutes) + " minutos" +
      (s.workouts.count ? " · unos " + fmtInt(Math.round(s.workouts.minutes / s.workouts.count)) + " minutos por sesión" : "") + "</p>"
    : emptyBlock("No hay entrenamientos registrados en " + s.year + ".");

  var workCard = (s.lessons.given || s.shifts.worked || s.shifts.rest || s.shifts.vacation)
    ? "<p>" +
      (s.lessons.given
        ? "<b>Clases dadas:</b> " + fmtInt(s.lessons.given) + " · " + fmtInt(s.lessons.minutes) + " minutos · " +
          esc(moneyFmt(s.lessons.income)) + " (" + esc(moneyFmt(s.lessons.paid)) + " cobrados)<br>"
        : "") +
      (s.shifts.worked || s.shifts.rest || s.shifts.vacation
        ? "<b>Turnos trabajados:</b> " + fmtInt(s.shifts.worked) +
          (s.shifts.hours ? " · " + s.shifts.hours.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " horas" : "") +
          "<br><b>Descansos:</b> " + fmtInt(s.shifts.rest) + " · <b>Vacaciones:</b> " + fmtInt(s.shifts.vacation)
        : "") + "</p>"
    : emptyBlock("No hay clases ni turnos con fecha en " + s.year + ".");

  var diaryCard = (s.diary.count || s.memories.count || s.events.count || s.places.count)
    ? "<p>" +
      (s.diary.count ? "<b>Entradas de diario:</b> " + fmtInt(s.diary.count) + (s.diary.topMood ? " · ánimo más frecuente: " + esc(s.diary.topMood) : "") + "<br>" : "") +
      (s.memories.count ? "<b>Recuerdos:</b> " + fmtInt(s.memories.count) + "<br>" : "") +
      (s.events.count ? "<b>Eventos:</b> " + fmtInt(s.events.count) + "<br>" : "") +
      (s.places.count ? "<b>Lugares visitados:</b> " + fmtInt(s.places.count) : "") + "</p>"
    : emptyBlock("No hay entradas de diario, recuerdos, eventos ni lugares en " + s.year + ".");

  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Tu año en Mi Todo</h2><p>Tu resumen anual, calculado solo con tus datos de este dispositivo</p></div></div>" +
    "<section class=\"card\"><div class=\"field\"><label for=\"yearSelect\">Año</label>" +
    "<select id=\"yearSelect\" data-year-select>" + options + "</select>" +
    "<small class=\"muted\">Se muestran los años con datos registrados. Cambia de año para ver su resumen.</small></div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-year-pdf" + (state.exporting ? " disabled" : "") + ">" +
    (state.exporting ? "Preparando el PDF…" : "⬇ Descargar en PDF") + "</button></div>" +
    (s.hasData ? "" : "<p class=\"muted\">" + NO_DATA + " en " + s.year + " todavía.</p>") + "</section>" +
    "<div class=\"stats-grid\">" +
    statCard("Gastos", moneyFmt(s.expensesTotal), "€") +
    statCard("Ingresos", moneyFmt(s.incomeTotal), "↗") +
    statCard("Tareas completadas", fmtInt(s.tasksCompleted) + " / " + fmtInt(s.tasksTotal), "✓") +
    statCard("Clases dadas", fmtInt(s.lessons.given), "✎") +
    statCard("Turnos trabajados", fmtInt(s.shifts.worked), "◷") +
    statCard("Entrenamientos", fmtInt(s.workouts.count), "🏃") +
    "</div>" +
    "<section class=\"card\"><h3>💶 Dinero</h3>" + moneyCard + "</section>" +
    "<section class=\"card\"><h3>✓ Tareas y hábitos</h3>" + tasksCard + "</section>" +
    "<section class=\"card\"><h3>✈️ Viajes y proyectos</h3>" + tripsCard + "</section>" +
    "<section class=\"card\"><h3>🎬 Cine y lectura</h3>" + cultureCard + "</section>" +
    "<section class=\"card\"><h3>🏃 Deporte</h3>" + sportCard + "</section>" +
    "<section class=\"card\"><h3>💼 Trabajo</h3>" + workCard + "</section>" +
    "<section class=\"card\"><h3>♡ Diario y recuerdos</h3>" + diaryCard + "</section>" +
    "<section class=\"card\"><h3>Privacidad</h3><p class=\"muted\">Este resumen se calcula en este dispositivo a partir de tus datos guardados en Mi Todo. Nada se envía a ningún servidor ni se comparte con nadie. El PDF también se genera en local.</p></section>";
}

/* ---------- Exportación a PDF (local, misma técnica que Informes) ----------
   Las páginas se dibujan en canvas en el dispositivo, se convierten a
   JPEG y se unen en un PDF con el generador propio (window.MiDiaPDF,
   document-pdf.js). Si el generador no está disponible, se descargan las
   páginas como imágenes; si ni siquiera hay canvas, se usa la impresión
   del navegador. Nunca se envía nada a ningún servidor. */
function pdfLines(stats) {
  var s = stats;
  var lines = [
    "Gastos: " + moneyFmt(s.expensesTotal) + " en " + s.expensesCount + " gastos",
    "Ingresos: " + moneyFmt(s.incomeTotal) + " en " + s.incomeCount + " ingresos",
    "Balance: " + moneyFmt(s.balance),
    "Tareas completadas: " + s.tasksCompleted + " de " + s.tasksTotal,
    "Viajes: " + s.trips.count + " · Proyectos: " + s.projects.count + " (" + s.projects.completed + " completados)",
    "Películas vistas: " + s.movies.count + " · Libros leídos: " + s.books.count,
    "Entrenamientos: " + s.workouts.count + " · " + s.workouts.minutes + " minutos",
    "Clases dadas: " + s.lessons.given + " · " + s.lessons.minutes + " minutos · " + moneyFmt(s.lessons.income),
    "Turnos trabajados: " + s.shifts.worked + " · " + s.shifts.hours + " horas · Descansos: " + s.shifts.rest + " · Vacaciones: " + s.shifts.vacation,
    "Entradas de diario: " + s.diary.count + " · Recuerdos: " + s.memories.count,
    "Eventos: " + s.events.count + " · Lugares visitados: " + s.places.count
  ];
  return lines;
}
function pdfDetailLines(stats) {
  var s = stats;
  var lines = [];
  if (s.topCategories.length) {
    lines.push("Donde más gastaste:");
    s.topCategories.forEach(function (c) { lines.push("  · " + c.label + ": " + moneyFmt(c.value) + " (" + c.pct + " %, " + c.count + " gastos)"); });
  }
  if (s.topHabits.length) {
    lines.push("Hábitos más constantes:");
    s.topHabits.forEach(function (h) { lines.push("  · " + h.title + ": " + h.done + " días de " + h.days + " (" + h.pct + " %)"); });
  }
  if (s.trips.list.length) {
    lines.push("Viajes:");
    s.trips.list.forEach(function (t) { lines.push("  · " + t.title + (t.place ? " (" + t.place + ")" : "") + (t.start ? " · " + t.start : "")); });
  }
  if (s.movies.list.length) {
    lines.push("Películas vistas:");
    s.movies.list.forEach(function (m) { lines.push("  · " + m.title + (m.date ? " · " + m.date : "")); });
  }
  if (s.books.list.length) {
    lines.push("Libros leídos:");
    s.books.list.forEach(function (b) { lines.push("  · " + b.title + (b.date ? " · " + b.date : "")); });
  }
  if (!lines.length) lines.push(NO_DATA + ": no hay detalle que incluir en esta página.");
  return lines;
}
function wrapLine(ctx, line, maxWidth) {
  var words = String(line).split(" ");
  var lines = [], cur = "";
  words.forEach(function (w) {
    var next = cur ? cur + " " + w : w;
    if (ctx.measureText(next).width > maxWidth && cur) { lines.push(cur); cur = w; }
    else cur = next;
  });
  if (cur) lines.push(cur);
  return lines;
}
function drawYearPdfPage(stats, pageIndex, generatedAt) {
  var W = 1240, H = 1754, M = 70;
  var page = document.createElement("canvas");
  page.width = W; page.height = H;
  var ctx = page.getContext("2d");
  if (!ctx) throw new Error("No se pudo preparar la página del PDF.");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#1f2937"; ctx.textBaseline = "alphabetic";
  var y = M + 40;
  ctx.font = "bold 44px sans-serif";
  ctx.fillText("Mi Todo — Tu año en Mi Todo · " + stats.year, M, y);
  y += 52;
  ctx.font = "28px sans-serif"; ctx.fillStyle = "#6b7280";
  ctx.fillText("Generado: " + generatedAt, M, y);
  y += 30;
  ctx.strokeStyle = "#5f7f5c"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke();
  y += 56;
  ctx.font = "bold 32px sans-serif"; ctx.fillStyle = "#1f2937";
  var lines = pageIndex === 0 ? pdfLines(stats) : pdfDetailLines(stats);
  ctx.fillText(pageIndex === 0 ? "Resumen de " + stats.year : "Detalle de " + stats.year, M, y);
  y += 54;
  ctx.font = "28px sans-serif";
  lines.forEach(function (line) {
    var wrapped = wrapLine(ctx, line, W - 2 * M);
    wrapped.forEach(function (wline) {
      if (y > H - 120) return;
      ctx.fillStyle = "#1f2937";
      ctx.fillText(wline, M, y);
      y += 44;
    });
  });
  if (!stats.hasData) {
    ctx.fillStyle = "#6b7280";
    ctx.fillText(NO_DATA + " en " + stats.year + ".", M, y);
  }
  ctx.font = "22px sans-serif"; ctx.fillStyle = "#9aa3ad";
  ctx.fillText("Resumen generado en el dispositivo con Mi Todo. Tus datos no salen de este dispositivo.", M, H - 60);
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
  if (state.exporting) return;
  // B-28: el PDF va en claro; aviso previo con diálogo propio.
  if (api && typeof api.confirmPlainExport === "function" &&
      !(await api.confirmPlainExport("el PDF de tu año"))) {
    say("Exportación cancelada. No se ha generado ningún PDF.");
    return;
  }
  if (typeof document === "undefined" || typeof document.createElement !== "function") {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
      say("Usa la impresión del navegador para guardar tu resumen como PDF.");
    } else {
      say("No se puede generar el PDF en este dispositivo.");
    }
    return;
  }
  state.exporting = true;
  render();
  say("Preparando el PDF de tu año…");
  try {
    var stats = state.stats || yearStats(api && api.data ? api.data : {}, state.year);
    var generatedAt = new Date().toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    var base = "mi-todo-tu-ano-" + stats.year;
    var pages = [drawYearPdfPage(stats, 0, generatedAt)];
    if (stats.hasData) pages.push(drawYearPdfPage(stats, 1, generatedAt));
    var files = [];
    for (var i = 0; i < pages.length; i++) {
      files.push(await canvasToJpegFile(pages[i], base + "-pag" + (i + 1) + ".jpg"));
    }
    if (typeof window !== "undefined" && window.MiDiaPDF && typeof window.MiDiaPDF.build === "function") {
      var pdf = await window.MiDiaPDF.build(files);
      downloadBlob(pdf, pdf.name || (base + ".pdf"));
      say("PDF de tu año " + stats.year + " descargado.");
    } else {
      files.forEach(function (f) { downloadBlob(f, f.name); });
      say("El generador PDF no está disponible: se descargaron las páginas como imágenes.");
    }
  } catch (err) {
    say((err && err.message) || "No se pudo crear el PDF de tu año.");
  } finally {
    state.exporting = false;
    render();
  }
}

/* ---------- Eventos y montaje ---------- */
function onChange(e) {
  var t = e.target;
  if (!t || !t.matches || !t.matches("[data-year-select]")) return;
  var y = normYear(t.value);
  if (y === state.year) return;
  state.year = y;
  try {
    if (api && typeof api.onYear === "function") api.onYear(y);
  } catch (err) {
    say("No se pudo avisar del cambio de año, pero el resumen de " + y + " está listo.");
  }
  render();
  say("Mostrando tu año " + y + ".");
}
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-year-pdf]") : null;
  if (!t) return;
  exportPdf();
}
function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  if (!rootEl) return;
  state.year = normYear(api.year !== undefined && api.year !== null ? api.year : new Date().getFullYear());
  state.exporting = false;
  if (!rootEl._yearBound) {
    if (typeof rootEl.addEventListener === "function") {
      rootEl.addEventListener("click", onClick);
      rootEl.addEventListener("change", onChange);
    }
    rootEl._yearBound = true;
  }
  render();
}

if (typeof window !== "undefined") {
  window.MiDiaYear = Object.freeze({
    VERSION: VERSION,
    mount: mount,
    yearStats: yearStats,
    easterSunday: easterSunday,
    holidaysForYear: holidaysForYear,
    holidaysOn: holidaysOn,
    holidayInfo: holidayInfo,
    holidayMonthInfo: holidayMonthInfo
  });
}

})();
