import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/* year.js es un script clásico: se carga con window global y luego se
   usa window.MiDiaYear. Todos los datos de estos tests son ficticios. */
globalThis.window = globalThis.window || {};
await import("../year.js");

const Y = globalThis.window.MiDiaYear;
const source = await readFile(new URL("../year.js", import.meta.url), "utf8");

/* ---------- Datos ficticios ---------- */
function fixture2026() {
  return {
    transactions: [
      { id: "t1", title: "Compra semanal ficticia", type: "Gasto", amount: 120.5, date: "2026-01-10", category: "Alimentación" },
      { id: "t2", title: "Cine ficticio", type: "Gasto", amount: 40, date: "2026-02-14", category: "Ocio" },
      { id: "t3", title: "Panadería ficticia", type: "Gasto", amount: 30, date: "2026-03-02", category: "Alimentación" },
      { id: "t4", title: "Nómina ficticia", type: "Ingreso", amount: 1000, date: "2026-01-05", category: "Trabajo" },
      { id: "t5", title: "Gasto del año pasado", type: "Gasto", amount: 999, date: "2025-06-01", category: "Ocio" },
      { id: "t6", title: "Ingreso del año pasado", type: "Ingreso", amount: 500, date: "2025-06-01", category: "Trabajo" }
    ],
    tasks: [
      { id: "k1", title: "Tarea ficticia 1", done: true, date: "2026-03-01" },
      { id: "k2", title: "Tarea ficticia 2", done: true, date: "2026-04-10" },
      { id: "k3", title: "Tarea ficticia 3", done: false, date: "2026-05-01" },
      { id: "k4", title: "Tarea ficticia 4", done: true, date: "2025-12-20", completedAt: "2026-01-05" },
      { id: "k5", title: "Tarea del año pasado", done: true, date: "2025-11-11" }
    ],
    habits: [
      { id: "h1", title: "Correr (ficticio)" },
      { id: "h2", title: "Leer (ficticio)" },
      { id: "h3", title: "Hábito sin registros" }
    ],
    habitChecks: {
      h1: { "2026-01-05": true, "2026-01-06": true, "2025-12-31": true },
      h2: { "2026-02-01": true }
    },
    projects: [
      { id: "p1", title: "Viaje ficticio a la playa", kind: "Viaje", status: "Completado", start: "2026-07-10", end: "2026-07-17", place: "Costa ficticia" },
      { id: "p2", title: "Proyecto ficticio de huerto", kind: "Proyecto personal", status: "Completado", start: "2026-03-01" },
      { id: "p3", title: "Proyecto ficticio en curso", kind: "Proyecto de trabajo", status: "En curso", start: "2026-09-01" },
      { id: "p4", title: "Viaje del año pasado", kind: "Viaje", status: "Completado", start: "2025-08-01", place: "Montaña ficticia" }
    ],
    trips: [
      { id: "tr1", title: "Escapada ficticia", start: "2026-10-03", end: "2026-10-05", place: "Pueblo ficticio" }
    ],
    cinemaVisits: [
      { id: "c1", movie: "Película ficticia A", date: "2026-01-20" },
      { id: "c2", movie: "Película ficticia B", date: "2026-06-15" },
      { id: "c3", movie: "Película del año pasado", date: "2025-12-20" }
    ],
    mediaItems: [
      { id: "m1", title: "Película ficticia C", type: "película", status: "Visto", createdAt: "2026-03-08" },
      { id: "m2", title: "Película pendiente ficticia", type: "película", status: "Quiero ver", createdAt: "2026-04-01" },
      { id: "m3", title: "Libro ficticio A", type: "libro", status: "Leído", createdAt: "2026-01-20", finishedDate: "2026-02-11" },
      { id: "m4", title: "Libro a medias ficticio", type: "libro", status: "Leyendo", createdAt: "2026-05-01" }
    ],
    books: [
      { id: "b1", title: "Libro ficticio B", status: "Terminado", finishedDate: "2026-11-02" }
    ],
    workouts: [
      { id: "w1", title: "Entrenamiento ficticio 1", date: "2026-01-12", durationMin: 30 },
      { id: "w2", title: "Entrenamiento ficticio 2", date: "2026-02-12", durationMin: 45 }
    ],
    wellbeing: [
      { id: "wb1", title: "Deporte ficticio", kind: "Deporte", date: "2026-03-12", duration: 20 },
      { id: "wb2", title: "Sueño ficticio", kind: "Sueño", date: "2026-03-12", duration: 480 }
    ],
    lessons: [
      { id: "l1", title: "Clase ficticia 1", date: "2026-01-15", status: "Asistió", duration: 60, amount: 30, paid: "Sí" },
      { id: "l2", title: "Clase ficticia 2", date: "2026-02-15", status: "Asistió", duration: 45, amount: 25, paid: "No" },
      { id: "l3", title: "Clase programada ficticia", date: "2026-03-15", status: "Programada", duration: 60, amount: 30, paid: "No" },
      { id: "l4", title: "Clase cancelada ficticia", date: "2026-03-16", status: "Cancelada", duration: 60, amount: 30, paid: "No" }
    ],
    shifts: [
      { id: "s1", title: "Turno ficticio noche", date: "2026-01-10", kind: "Noche", startTime: "22:00", endTime: "06:00" },
      { id: "s2", title: "Turno ficticio mañana", date: "2026-01-11", kind: "Mañana", startTime: "08:00", endTime: "14:00" },
      { id: "s3", title: "Descanso ficticio", date: "2026-01-12", kind: "Descanso" },
      { id: "s4", title: "Vacaciones ficticias", date: "2026-08-01", kind: "Vacaciones" },
      { id: "s5", title: "Festivo ficticio", date: "2026-12-25", kind: "Festivo" }
    ],
    diary: [
      { id: "d1", title: "Entrada ficticia 1", date: "2026-01-02", mood: "Bien" },
      { id: "d2", title: "Entrada ficticia 2", date: "2026-04-02", mood: "Bien" },
      { id: "d3", title: "Entrada ficticia 3", date: "2026-07-02", mood: "Normal" },
      { id: "d4", title: "Entrada del año pasado", date: "2025-01-02", mood: "Bien" }
    ],
    memories: [
      { id: "me1", title: "Recuerdo ficticio 1", date: "2026-05-20" },
      { id: "me2", title: "Recuerdo ficticio 2", date: "2026-12-01" },
      { id: "me3", title: "Recuerdo del año pasado", date: "2025-05-20" }
    ],
    events: [
      { id: "e1", title: "Evento ficticio 1", date: "2026-06-06" },
      { id: "e2", title: "Evento ficticio 2", date: "2026-09-09" }
    ],
    places: [
      { id: "pl1", title: "Lugar ficticio", date: "2026-06-06" }
    ]
  };
}

function fakeDeps(data, year) {
  return {
    data: data,
    year: year,
    onYear: function () {},
    toast: function () {},
    esc: function (v) { return String(v === undefined || v === null ? "" : v); },
    money: function (n) { return "EUR " + Number(n || 0).toFixed(2); },
    dateText: function (iso) { return String(iso || ""); }
  };
}
function fakeRoot() {
  return { innerHTML: "", _yearBound: false, addEventListener: function () {} };
}

/* ---------- Contrato de integración ---------- */
test("expone window.MiDiaYear con VERSION 1, mount y yearStats", () => {
  assert.equal(typeof Y, "object");
  assert.equal(Y.VERSION, 1);
  assert.equal(typeof Y.mount, "function");
  assert.equal(typeof Y.yearStats, "function");
});

test("el módulo es local: sin peticiones de red ni diálogos nativos, con nota LOPD", () => {
  assert.doesNotMatch(source, /fetch\s*\(/);
  assert.doesNotMatch(source, /confirm\s*\(/);
  assert.doesNotMatch(source, /XMLHttpRequest/);
  assert.match(source, /LOPD/);
  assert.match(source, /Sin datos este año/);
  assert.match(source, /MiDiaPDF/);
});

/* ---------- Robustez ante datos ausentes ---------- */
test("yearStats no falla con datos vacíos, nulos o sin colecciones", () => {
  for (const bad of [{}, null, undefined, { transactions: null, habits: "no-es-una-lista" }]) {
    const s = Y.yearStats(bad, 2026);
    assert.equal(s.year, 2026);
    assert.equal(s.hasData, false);
    assert.equal(s.expensesTotal, 0);
    assert.equal(s.incomeTotal, 0);
    assert.equal(s.tasksCompleted, 0);
    assert.deepEqual(s.topCategories, []);
    assert.deepEqual(s.topHabits, []);
    assert.equal(s.trips.count, 0);
    assert.equal(s.movies.count, 0);
    assert.equal(s.books.count, 0);
    assert.equal(s.workouts.count, 0);
    assert.equal(s.lessons.given, 0);
    assert.equal(s.shifts.worked, 0);
    assert.equal(s.diary.count, 0);
  }
});

test("un año sin datos no inventa ceros como datos: hasData es falso", () => {
  const s = Y.yearStats(fixture2026(), 2024);
  assert.equal(s.hasData, false);
  assert.equal(s.expensesTotal, 0);
  assert.equal(s.tasksTotal, 0);
  assert.equal(s.movies.count, 0);
  assert.equal(s.diary.count, 0);
});

/* ---------- Dinero ---------- */
test("gastos, ingresos, balance, top 3 por categoría y meses (solo el año pedido)", () => {
  const s = Y.yearStats(fixture2026(), 2026);
  assert.equal(s.hasData, true);
  assert.equal(s.expensesTotal, 190.5);
  assert.equal(s.expensesCount, 3);
  assert.equal(s.incomeTotal, 1000);
  assert.equal(s.incomeCount, 1);
  assert.equal(s.balance, 809.5);
  assert.equal(s.topCategories.length, 2);
  assert.equal(s.topCategories[0].label, "Alimentación");
  assert.equal(s.topCategories[0].value, 150.5);
  assert.equal(s.topCategories[0].count, 2);
  assert.equal(s.topCategories[0].pct, 79);
  assert.equal(s.topCategories[1].label, "Ocio");
  assert.equal(s.expensesByMonth[0], 120.5);
  assert.equal(s.expensesByMonth[1], 40);
  assert.equal(s.expensesByMonth[2], 30);
  assert.equal(s.expensesByMonth[5], 0);
  assert.equal(s.incomeByMonth[0], 1000);
});

/* ---------- Tareas y hábitos ---------- */
test("tareas completadas del año (con fecha de finalización preferente) y hábitos más constantes", () => {
  const s = Y.yearStats(fixture2026(), 2026);
  assert.equal(s.tasksTotal, 4);
  assert.equal(s.tasksCompleted, 3);
  assert.equal(s.tasksPending, 1);
  assert.equal(s.habitsTracked, 2);
  assert.equal(s.topHabits.length, 2);
  assert.equal(s.topHabits[0].title, "Correr (ficticio)");
  assert.equal(s.topHabits[0].done, 2);
  assert.equal(s.topHabits[0].days, 365);
  assert.equal(s.topHabits[1].title, "Leer (ficticio)");
  assert.equal(s.topHabits[1].done, 1);
});

/* ---------- Viajes y proyectos ---------- */
test("viajes (proyectos Viaje + colección trips) separados de los demás proyectos", () => {
  const s = Y.yearStats(fixture2026(), 2026);
  assert.equal(s.trips.count, 2);
  assert.equal(s.trips.list[0].title, "Viaje ficticio a la playa");
  assert.equal(s.trips.list[1].title, "Escapada ficticia");
  assert.equal(s.projects.count, 2);
  assert.equal(s.projects.completed, 1);
});

/* ---------- Cine y lectura ---------- */
test("películas vistas y libros leídos: solo terminados, nunca pendientes", () => {
  const s = Y.yearStats(fixture2026(), 2026);
  assert.equal(s.movies.count, 3);
  assert.ok(s.movies.list.every((m) => !/pendiente/i.test(m.title)));
  assert.equal(s.books.count, 2);
  assert.ok(s.books.list.every((b) => !/medias/i.test(b.title)));
});

/* ---------- Formas reales de los datos (regresión test.95) ----------
   Antes estos tests usaban fixtures con campos que los módulos reales no
   producen (minutes/duration en vez de durationMin; date en películas;
   title en visitas al cine), así que los 3 errores del año pasaban
   desapercibidos. Ahora usan las formas reales. */
test("los entrenamientos guardan durationMin (forma real de workouts.js)", () => {
  const s = Y.yearStats({ workouts: [{ id: "w9", date: "2026-05-05", durationMin: 30 }] }, 2026);
  assert.equal(s.workouts.count, 1);
  assert.equal(s.workouts.minutes, 30);
});

test("una película Vista sin fecha, solo con createdAt, cuenta en su año", () => {
  const s = Y.yearStats({ mediaItems: [{ id: "m9", title: "Película ficticia sin fecha", type: "película", status: "Visto", createdAt: "2026-07-07" }] }, 2026);
  assert.equal(s.movies.count, 1);
  assert.equal(s.movies.list[0].title, "Película ficticia sin fecha");
});

test("una película terminada en 2026 pero apuntada en 2025 cuenta en 2026 por su finishedDate", () => {
  const data = { mediaItems: [{ id: "m10", title: "Película ficticia terminada tarde", type: "película", status: "Visto", createdAt: "2025-11-01", finishedDate: "2026-02-10" }] };
  assert.equal(Y.yearStats(data, 2026).movies.count, 1);
  assert.equal(Y.yearStats(data, 2025).movies.count, 0);
});

test("las visitas al cine guardan el título en movie (forma real de media.js)", () => {
  const s = Y.yearStats({ cinemaVisits: [{ id: "c9", movie: "Película ficticia del cine", date: "2026-08-20" }] }, 2026);
  assert.equal(s.movies.count, 1);
  assert.equal(s.movies.list[0].title, "Película ficticia del cine");
});

/* ---------- Deporte, clases y turnos ---------- */
test("entrenamientos: sesiones y minutos de workouts y de bienestar Deporte", () => {
  const s = Y.yearStats(fixture2026(), 2026);
  assert.equal(s.workouts.count, 3);
  assert.equal(s.workouts.minutes, 95);
});

test("clases: solo las asistidas, con minutos, ingresos y cobros", () => {
  const s = Y.yearStats(fixture2026(), 2026);
  assert.equal(s.lessons.given, 2);
  assert.equal(s.lessons.minutes, 105);
  assert.equal(s.lessons.income, 55);
  assert.equal(s.lessons.paid, 30);
});

test("turnos: trabajo, descansos y vacaciones, con horas (la noche cruza la medianoche)", () => {
  const s = Y.yearStats(fixture2026(), 2026);
  assert.equal(s.shifts.worked, 2);
  assert.equal(s.shifts.rest, 1);
  assert.equal(s.shifts.vacation, 1);
  assert.equal(s.shifts.hours, 14);
});

/* ---------- Diario, recuerdos, eventos y lugares ---------- */
test("diario, recuerdos, eventos y lugares del año, con el ánimo más frecuente", () => {
  const s = Y.yearStats(fixture2026(), 2026);
  assert.equal(s.diary.count, 3);
  assert.equal(s.diary.topMood, "Bien");
  assert.equal(s.memories.count, 2);
  assert.equal(s.events.count, 2);
  assert.equal(s.places.count, 1);
});

test("el diario también se lee desde su alias entries cuando diary está vacío", () => {
  const data = { entries: [{ id: "x1", title: "Entrada ficticia por alias", date: "2026-03-03", mood: "Bien" }] };
  const s = Y.yearStats(data, 2026);
  assert.equal(s.diary.count, 1);
  assert.equal(s.hasData, true);
});

/* ---------- Montaje (con raíz falsa, sin DOM real) ---------- */
test("mount pinta el resumen del año con datos ficticios", () => {
  const root = fakeRoot();
  Y.mount(root, fakeDeps(fixture2026(), 2026));
  assert.match(root.innerHTML, /Tu año en Mi Todo/);
  assert.match(root.innerHTML, /2026/);
  assert.match(root.innerHTML, /EUR 190\.50/);
  assert.match(root.innerHTML, /Película ficticia A/);
  assert.doesNotMatch(root.innerHTML, /Sin datos este año/);
});

test("mount con un año sin datos dice «Sin datos este año» en vez de inventar ceros", () => {
  const root = fakeRoot();
  Y.mount(root, fakeDeps(fixture2026(), 2024));
  assert.match(root.innerHTML, /Sin datos este año/);
  assert.match(root.innerHTML, /2024/);
});

test("mount no falla sin deps ni datos", () => {
  const root = fakeRoot();
  assert.doesNotThrow(() => Y.mount(root, {}));
  assert.match(root.innerHTML, /Tu año en Mi Todo/);
});
