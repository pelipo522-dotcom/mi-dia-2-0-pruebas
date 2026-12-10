import test from "node:test";
import assert from "node:assert/strict";

// lottery96.js es un script clásico (IIFE) que expone window.MiDiaLottery96.
globalThis.window = globalThis.window || {};
await import("../lottery96.js");
const { MiDiaLottery96 } = globalThis.window;

// Datos totalmente ficticios, solo para probar las funciones puras.
// Fechas verificadas con `date`: 2026-12-10 es jueves, 11 viernes,
// 12 sábado, 13 domingo, 21 lunes, 22 martes; 2027-01-04 es lunes
// y 2027-01-06 (El Niño) miércoles.
const CHECKS = [
  { id: "f1", game: "primitiva", gameName: "La Primitiva", numbersText: "Números: 03 - 12 - 25 - 30 - 41 - 49 · Reintegro: 7", createdAt: "2026-12-09T10:00:00Z" },
  { id: "f2", game: "primitiva", gameName: "La Primitiva", numbersText: "Números: 01 - 02 - 03 - 04 - 05 - 06 · Reintegro: 0", createdAt: "2026-12-08T10:00:00Z" },
  { id: "f3", game: "euromillones", gameName: "Euromillones", numbersText: "Números: 05 - 11 - 23 - 34 - 48 · Estrellas: 02 - 09", createdAt: "2026-12-09T10:00:00Z" },
  { id: "f4", game: "gordo", gameName: "El Gordo de la Primitiva", numbersText: "Números: 07 - 14 - 21 - 28 - 35 · Número clave: 3", createdAt: "2026-12-09T10:00:00Z" },
  { id: "f5", game: "nacional", gameName: "Lotería Nacional", numbersText: "Décimo 12345", createdAt: "2026-12-09T10:00:00Z" },
  { id: "f6", game: "bonoloto", gameName: "Bonoloto", numbersText: "Números: 08 - 16 - 24 - 32 - 40 - 48 · Reintegro: 5", createdAt: "2026-12-09T10:00:00Z" },
];

test("expone VERSION, funciones y reglas, y está congelado", () => {
  assert.equal(MiDiaLottery96.VERSION, 1);
  assert.equal(MiDiaLottery96.WINDOW_DAYS, 2);
  assert.equal(typeof MiDiaLottery96.upcomingDraws, "function");
  assert.equal(typeof MiDiaLottery96.nextDrawDate, "function");
  assert.equal(typeof MiDiaLottery96.lotteryDrawReminderCardHtml, "function");
  assert.deepEqual(MiDiaLottery96.DRAW_WEEKDAYS.primitiva, [1, 4, 6]);
  assert.deepEqual(MiDiaLottery96.DRAW_WEEKDAYS.euromillones, [2, 5]);
  assert.ok(Object.isFrozen(MiDiaLottery96));
});

test("jueves 2026-12-10: primitiva, nacional y bonoloto son hoy; euromillones mañana", () => {
  const draws = MiDiaLottery96.upcomingDraws(CHECKS, "2026-12-10");
  // El Gordo es domingo 13 (3 días): fuera de la ventana de 2 días.
  // Orden: por fecha y, a igual fecha, por nombre (Bonoloto, La Primitiva, Lotería Nacional).
  assert.deepEqual(draws.map((d) => d.slug), ["bonoloto", "primitiva", "nacional", "euromillones"]);
  const bySlug = Object.fromEntries(draws.map((d) => [d.slug, d]));
  assert.equal(bySlug.primitiva.drawDate, "2026-12-10");
  assert.equal(bySlug.primitiva.daysUntil, 0);
  assert.equal(bySlug.primitiva.count, 2);
  assert.equal(bySlug.nacional.drawDate, "2026-12-10");
  assert.equal(bySlug.euromillones.drawDate, "2026-12-11");
  assert.equal(bySlug.euromillones.daysUntil, 1);
  assert.equal(bySlug.bonoloto.drawDate, "2026-12-10");
});

test("sin números guardados, con lista vacía o con fecha no válida no hay avisos", () => {
  assert.deepEqual(MiDiaLottery96.upcomingDraws([], "2026-12-10"), []);
  assert.deepEqual(MiDiaLottery96.upcomingDraws(null, "2026-12-10"), []);
  assert.deepEqual(MiDiaLottery96.upcomingDraws(CHECKS, "no-es-una-fecha"), []);
  assert.deepEqual(MiDiaLottery96.upcomingDraws(CHECKS, "2026-02-30"), []);
});

test("un sorteo a más de 2 días no avisa (El Gordo, domingo, desde el jueves)", () => {
  const onlyGordo = CHECKS.filter((c) => c.game === "gordo");
  assert.deepEqual(MiDiaLottery96.upcomingDraws(onlyGordo, "2026-12-10"), []);
  // Con una ventana de 3 días sí aparece.
  const wide = MiDiaLottery96.upcomingDraws(onlyGordo, "2026-12-10", null, 3);
  assert.equal(wide.length, 1);
  assert.equal(wide[0].drawDate, "2026-12-13");
  assert.equal(wide[0].daysUntil, 3);
});

test("la Quiniela, el Quinigol y el Quíntuple Plus se omiten (sin día fijo de sorteo)", () => {
  const checks = [
    { id: "q1", game: "quiniela", gameName: "La Quiniela", numbersText: "Quiniela: 1 X 2 1 X 2 1 X 2 1 X 2 1 X 2", createdAt: "2026-12-09T10:00:00Z" },
    { id: "q2", game: "quinigol", gameName: "El Quinigol", numbersText: "Quinigol: 1-0 2-1 0-0 1-1 2-0 0-1", createdAt: "2026-12-09T10:00:00Z" },
    { id: "q3", game: "quintuple", gameName: "Quíntuple Plus", numbersText: "Números: 01 - 02 - 03 - 04 - 05", createdAt: "2026-12-09T10:00:00Z" },
  ];
  assert.deepEqual(MiDiaLottery96.upcomingDraws(checks, "2026-12-10"), []);
});

test("la fecha del próximo sorteo de la fuente manda sobre el calendario semanal", () => {
  // La fuente dice que la Nacional es el sábado 12, no el jueves 10.
  const draws = MiDiaLottery96.upcomingDraws(
    CHECKS.filter((c) => c.game === "nacional"),
    "2026-12-10",
    { nacional: "2026-12-12" },
  );
  assert.equal(draws.length, 1);
  assert.equal(draws[0].drawDate, "2026-12-12");
  assert.equal(draws[0].daysUntil, 2);
  // Si la fuente da una fecha fuera de la ventana, no hay aviso.
  assert.deepEqual(
    MiDiaLottery96.upcomingDraws(CHECKS.filter((c) => c.game === "nacional"), "2026-12-10", { nacional: "2026-12-17" }),
    [],
  );
  // Si la fecha de la fuente es pasada, se recurre al calendario (jueves 10).
  const stale = MiDiaLottery96.upcomingDraws(
    CHECKS.filter((c) => c.game === "nacional"),
    "2026-12-10",
    { nacional: "2026-12-09" },
  );
  assert.equal(stale[0].drawDate, "2026-12-10");
});

test("la fecha de la fuente también cubre juegos sin día fijo (Quiniela)", () => {
  const checks = [
    { id: "q1", game: "quiniela", gameName: "La Quiniela", numbersText: "Quiniela: 1 X 2 1 X 2 1 X 2 1 X 2 1 X 2", createdAt: "2026-12-09T10:00:00Z" },
  ];
  const draws = MiDiaLottery96.upcomingDraws(checks, "2026-12-10", { quiniela: "2026-12-12" });
  assert.equal(draws.length, 1);
  assert.equal(draws[0].drawDate, "2026-12-12");
  assert.equal(draws[0].daysUntil, 2);
});

test("Navidad (22 de diciembre) y El Niño (6 de enero) son sorteos de fecha fija", () => {
  // Lunes 21 de diciembre: el siguiente jueves es el 24 (3 días, fuera),
  // pero Navidad cae el martes 22 (1 día) y sí avisa.
  const nacional = CHECKS.filter((c) => c.game === "nacional");
  const navidad = MiDiaLottery96.upcomingDraws(nacional, "2026-12-21");
  assert.equal(navidad.length, 1);
  assert.equal(navidad[0].drawDate, "2026-12-22");
  assert.equal(navidad[0].daysUntil, 1);
  // Lunes 4 de enero de 2027: El Niño es el miércoles 6 (2 días).
  const nino = MiDiaLottery96.upcomingDraws(nacional, "2027-01-04");
  assert.equal(nino.length, 1);
  assert.equal(nino[0].drawDate, "2027-01-06");
  assert.equal(nino[0].daysUntil, 2);
});

test("nextDrawDate devuelve null sin regla verificada y acepta fecha con hora", () => {
  assert.equal(MiDiaLottery96.nextDrawDate("quiniela", "2026-12-10"), null);
  assert.equal(MiDiaLottery96.nextDrawDate("primitiva", "2026-12-10T08:30:00"), "2026-12-10");
  assert.equal(MiDiaLottery96.nextDrawDate("euromillones", "2026-12-10"), "2026-12-11");
});

test("la tarjeta está vacía sin sorteos próximos y no modifica los datos", () => {
  assert.equal(MiDiaLottery96.lotteryDrawReminderCardHtml([]), "");
  assert.equal(MiDiaLottery96.lotteryDrawReminderCardHtml(null), "");
  const before = JSON.stringify(CHECKS);
  const draws = MiDiaLottery96.upcomingDraws(CHECKS, "2026-12-10");
  assert.equal(JSON.stringify(CHECKS), before);
  const html = MiDiaLottery96.lotteryDrawReminderCardHtml(draws);
  assert.match(html, /Sorteo a la vista/);
  assert.match(html, /La Primitiva/);
  assert.match(html, /Hoy, 10 de diciembre de 2026/);
  assert.match(html, /Mañana, 11 de diciembre de 2026/);
  assert.match(html, /data-go="lottery"/);
  assert.match(html, /2 números guardados/);
});

test("la tarjeta escapa el texto del usuario y resume cuando hay muchos números", () => {
  const draws = [{
    slug: "primitiva", gameName: "La Primitiva", drawDate: "2026-12-10", daysUntil: 0,
    numbers: ["Números: 01 - 02 - 03 - 04 - 05 - 06", "<script>alert(1)</script>", "Números: 07 - 08 - 09 - 10 - 11 - 12"],
    count: 3,
  }];
  const html = MiDiaLottery96.lotteryDrawReminderCardHtml(draws);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /y 1 más/);
  assert.match(html, /3 números guardados/);
});
