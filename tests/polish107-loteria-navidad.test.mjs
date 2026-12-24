import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/* Navidad y El Niño (polish107) + regresión [object Object] en
   «Último sorteo». Datos ficticios y sin red real: la API se dobla con
   la forma real observada en loteriasapi.com (respuesta de ejemplo del
   sorteo nacional del 17-12-2026 y del comprobador del 28-11-2026):
   - get_latest_results: draws[] con primerPremio/segundoPremio como
     objetos { decimo: "12714", literalPremio: { es: "1er Premio" },
     prize: 3000000 } (prize en céntimos por décimo) y reintegros como
     objetos { decimo: "0", prize: 300 }.
   - check_numbers: { isWinner, hasResults, prize: { categoryName,
     prizeAmount }, additionalData: { listStatus, decimos:
     [{ number, isWinner, prize, formattedPrize, prizePerSerie }] } }
     con prize en céntimos por décimo. */
globalThis.window = globalThis.window || {};
globalThis.document = { getElementById: () => ({}) };
await import("../lottery.js");
await import("../lottery96.js");
const Lottery = globalThis.window.MiDiaLottery;
const Lottery96 = globalThis.window.MiDiaLottery96;
const T = Lottery._test;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function mcpResponse(payload) {
  return {
    ok: true, status: 200,
    text: async () => JSON.stringify({
      jsonrpc: "2.0", id: 1,
      result: { content: [{ type: "text", text: JSON.stringify(payload) }] },
    }),
  };
}
function installFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push({ url, body, tool: body.params.name, args: body.params.arguments });
    return handler(body.params.name, body.params.arguments);
  };
  T._clearCache();
  return calls;
}
const eur = (euros) => euros.toLocaleString("es-ES", { style: "currency", currency: "EUR" });

const NAVIDAD = {
  id: "f-nav-1", game: "navidad", gameName: "Lotería de Navidad",
  drawDate: "2026-12-22", numbersText: "Décimo 01234", decimo: "01234",
  serie: "987", fraccion: "2", shared: true, sharedWith: 2,
  totalAmount: 20, myAmount: 10, placeType: "Administración",
  place: "Calle Mayor 1", status: "pendiente",
  result: "Pendiente de sorteo (22 de diciembre de 2026)",
  winner: false, prizeText: "", createdAt: "2026-12-19T10:00:00Z",
};

/* ---------- Tipos y fechas ---------- */

test("Navidad y El Niño son tipos elegibles propios, junto a la Nacional", () => {
  const slugs = T.GAMES.map((g) => g.slug);
  assert.ok(slugs.includes("nacional") && slugs.includes("navidad") && slugs.includes("nino"));
  const navidad = T.GAMES.find((g) => g.slug === "navidad");
  const nino = T.GAMES.find((g) => g.slug === "nino");
  assert.equal(navidad.name, "Lotería de Navidad");
  assert.equal(nino.name, "Lotería del Niño");
  assert.equal(navidad.kind, "especial");
  assert.equal(nino.kind, "especial");
});

test("fecha del sorteo con el año que corresponde, también en los bordes dic/ene", () => {
  assert.equal(T.specialDrawDate("navidad", "2026-12-19"), "2026-12-22");
  assert.equal(T.specialDrawDate("navidad", "2026-12-22"), "2026-12-22"); // el mismo día
  assert.equal(T.specialDrawDate("navidad", "2026-12-23"), "2027-12-22"); // ya pasó: el próximo
  assert.equal(T.specialDrawDate("navidad", "2027-01-06"), "2027-12-22");
  assert.equal(T.specialDrawDate("nino", "2026-12-19"), "2027-01-06"); // en diciembre, el de enero siguiente
  assert.equal(T.specialDrawDate("nino", "2026-12-31"), "2027-01-06");
  assert.equal(T.specialDrawDate("nino", "2027-01-06"), "2027-01-06"); // el mismo día
  assert.equal(T.specialDrawDate("nino", "2027-01-07"), "2028-01-06"); // ya pasó: el próximo
  assert.equal(T.specialDrawDate("nino", "2026-01-01"), "2026-01-06");
  assert.equal(T.specialDrawDate("primitiva", "2026-12-19"), "");
  assert.equal(T.daysUntilIso("2026-12-19", "2026-12-22"), 3);
  assert.equal(T.countdownText(3), "faltan 3 días");
  assert.equal(T.countdownText(1), "falta 1 día");
  assert.equal(T.countdownText(0), "¡es hoy!");
  // 22-12-2026 es martes y 6-01-2027 miércoles (verificado con `date`).
  assert.equal(T.fmtDateEsLong("2026-12-22", true), "martes, 22 de diciembre de 2026");
  assert.equal(T.fmtDateEsLong("2027-01-06", true), "miércoles, 6 de enero de 2027");
});

/* ---------- Campos al guardar ---------- */

test("buildSpecialTicket guarda compartido, dinero, lugar, serie y fracción", () => {
  const built = T.buildSpecialTicket(T.GAMES.find((g) => g.slug === "navidad"), {
    decimo: "01234", serie: "987", fraccion: "2", shared: "si", sharedWith: "2",
    totalAmount: "20", myAmount: "10", placeType: "Administración", place: " Calle Mayor 1 ",
  }, "2026-12-19");
  assert.equal(built.error, undefined);
  assert.equal(built.game, "navidad");
  assert.equal(built.drawDate, "2026-12-22");
  assert.equal(built.numbersText, "Décimo 01234");
  assert.equal(built.serie, "987");
  assert.equal(built.fraccion, "2");
  assert.equal(built.shared, true);
  assert.equal(built.sharedWith, 2);
  assert.equal(built.totalAmount, 20);
  assert.equal(built.myAmount, 10);
  assert.equal(built.placeType, "Administración");
  assert.equal(built.place, "Calle Mayor 1");
  assert.equal(built.status, "pendiente");
  assert.match(built.result, /Pendiente de sorteo \(22 de diciembre de 2026\)/);
});

test("sin compartir, mi parte es el total; una participación guarda su importe", () => {
  const nino = T.GAMES.find((g) => g.slug === "nino");
  const entero = T.buildSpecialTicket(nino, {
    decimo: "54321", shared: "no", totalAmount: "20", myAmount: "5", placeType: "Online", place: "",
  }, "2026-12-19");
  assert.equal(entero.drawDate, "2027-01-06");
  assert.equal(entero.shared, false);
  assert.equal(entero.sharedWith, null);
  assert.equal(entero.myAmount, 20);
  const participacion = T.buildSpecialTicket(nino, {
    decimo: "54321", shared: "si", sharedWith: "4", totalAmount: "10", myAmount: "2,50",
    placeType: "Trabajo", place: "Peña del trabajo",
  }, "2026-12-19");
  assert.equal(participacion.myAmount, 2.5);
  assert.equal(participacion.totalAmount, 10);
});

test("validaciones en español: número, personas, parte mayor que el total", () => {
  const navidad = T.GAMES.find((g) => g.slug === "navidad");
  const base = { decimo: "01234", shared: "no", totalAmount: "20" };
  assert.match(T.buildSpecialTicket(navidad, { ...base, decimo: "123" }, "2026-12-19").error, /5 cifras/);
  assert.match(T.buildSpecialTicket(navidad, { ...base, totalAmount: "0" }, "2026-12-19").error, /dinero jugado en total/);
  assert.match(T.buildSpecialTicket(navidad, { ...base, shared: "si", sharedWith: "1", myAmount: "20" }, "2026-12-19").error, /cuántas personas/);
  assert.match(T.buildSpecialTicket(navidad, { ...base, shared: "si", sharedWith: "2", myAmount: "25" }, "2026-12-19").error, /no puede ser más que el dinero jugado en total/);
  assert.match(T.buildSpecialTicket(navidad, { ...base, serie: "12A" }, "2026-12-19").error, /serie/);
  const raro = T.buildSpecialTicket(navidad, { ...base, placeType: "Inventado" }, "2026-12-19");
  assert.equal(raro.placeType, "Otro");
});

test("detalle y estado pintados; el registro antiguo no inventa campos", () => {
  const detalle = T.ticketDetailText(NAVIDAD);
  assert.match(detalle, /Serie 987/);
  assert.match(detalle, /Fracción 2/);
  assert.match(detalle, /Compartido entre 2 personas/);
  assert.match(detalle, /Juegas 10,00\s€ de 20,00\s€/);
  assert.match(detalle, /Comprado en: Administración · Calle Mayor 1/);
  assert.match(T.ticketStatusText(NAVIDAD, "2026-12-19"), /Pendiente de sorteo \(22 de diciembre de 2026 · faltan 3 días\)/);
  assert.match(T.ticketStatusText({ ...NAVIDAD, status: "sin-resultados" }, "2026-12-22"), /Sin resultados todavía/);
  const antiguo = { game: "nacional", numbersText: "Décimo 12345", result: "Sin premio", drawDate: "2026-12-17" };
  assert.equal(T.ticketDetailText(antiguo), "");
  assert.equal(T.ticketStatusText(antiguo, "2026-12-19"), "Sin premio");
  assert.equal(T.effectiveMyAmount(antiguo), 20);
  assert.equal(T.effectiveMyAmount({ shared: true, sharedWith: 4, totalAmount: 20 }), 5);
});

/* ---------- Cálculo de su parte ---------- */

test("su parte del premio: regla de tres sobre el premio por décimo de 20 €", () => {
  // Gordo de Navidad: 400.000 € al décimo = 40.000.000 céntimos.
  assert.equal(T.myPrizeCents(40000000, NAVIDAD), 20000000); // juega 10 €: la mitad
  assert.equal(T.myPrizeCents(40000000, { myAmount: 20, shared: false }), 40000000);
  assert.equal(T.myPrizeCents(2000, { myAmount: 5 }), 500); // reintegro de 20 € jugando 5 €
  assert.match(T.nacionalPrizeText(40000, NAVIDAD), /Premio por décimo: 400,00\s€ · Tu parte \(10,00\s€ jugados\): 200,00\s€/);
  assert.match(T.nacionalPrizeText(2000, { myAmount: 20, shared: false }), /^Premio por décimo: 20,00\s€$/);
});

test("parseNacionalCheck lee la forma real y los estados de la lista", () => {
  const final = T.parseNacionalCheck({
    isWinner: true, hasResults: true,
    prize: { category: 0, categoryName: "Premio total (un décimo de cada número)", prizeAmount: "6000600", formattedPrize: "60.006,00 €" },
    additionalData: { listStatus: "final", decimos: [{ number: "20578", isWinner: true, prize: 6000000, formattedPrize: "60.000,00 €", prizePerSerie: 60000000 }] },
  });
  assert.equal(final.cents, 6000000);
  assert.equal(final.isWin, true);
  assert.equal(final.category, "Premio por décimo"); // no el literal genérico de la fuente
  assert.equal(final.hasResults, true);
  const provisional = T.parseNacionalCheck({ isWinner: false, hasResults: true, additionalData: { listStatus: "provisional", decimos: [{ number: "01234", isWinner: false, prize: 0 }] } });
  assert.equal(provisional.provisional, true);
  assert.equal(provisional.isWin, false);
  const sinLista = T.parseNacionalCheck({ isWinner: false, hasResults: false, additionalData: { listStatus: "unavailable", decimos: [] } });
  assert.equal(sinLista.hasResults, false);
});

/* ---------- Regresión [object Object] ---------- */

test("primer/segundo premio objeto se pintan como número e importe, nunca [object Object]", () => {
  const primero = { decimo: "12714", tabla: null, alambre: null, literalPremio: { es: "1er Premio", ca: "1r Premi" }, orden: 1, prize: 3000000, prizeType: "G" };
  const segundo = { decimo: "05444", literalPremio: { es: "2º Premio" }, orden: 2, prize: 600300, prizeType: "Z" };
  assert.equal(T.prizeNumberText(primero), "12714");
  assert.equal(T.prizeNumberText(segundo), "05444"); // ceros a la izquierda
  assert.equal(T.prizeNumberText({ decimo: 5444 }), "05444");
  assert.match(T.prizeAmountText(primero), /30\.000,00\s€/); // céntimos formateados, no 3000000
  const linea = T.nacionalPrizeLine("Primer premio", primero) + T.nacionalPrizeLine("Segundo premio", segundo);
  assert.match(linea, /Primer premio:<\/b> 12714 · 30\.000,00\s€/);
  assert.match(linea, /Segundo premio:<\/b> 05444 · 6003,00\s€/);
  assert.doesNotMatch(linea, /\[object Object\]/);
  assert.equal(T.nacionalPrizeLine("Primer premio", { literalPremio: { es: "1er Premio" } }), "");
  assert.equal(T.scalarText({ cualquier: "cosa" }), "");
  assert.equal(T.scalarText([{ decimo: "1" }]), "");
});

test("«Último sorteo» de Nacional pinta premios y reintegros objeto sin [object Object]", () => {
  T._setDrawsForTest([{
    drawDate: "2026-12-17", dayOfWeek: "jueves", combination: [],
    primerPremio: { decimo: "12714", literalPremio: { es: "1er Premio" }, prize: 3000000 },
    segundoPremio: { decimo: "05444", literalPremio: { es: "2º Premio" }, prize: 600300 },
    reintegros: [{ decimo: "0", prize: 300 }, { decimo: "4", prize: 300 }, { decimo: "9", prize: 300 }],
  }]);
  const html = T.drawInfoHtml(T.GAMES.find((g) => g.slug === "nacional"));
  assert.match(html, /Último sorteo/);
  assert.match(html, /Primer premio:<\/b> 12714/);
  assert.match(html, /Segundo premio:<\/b> 05444/);
  assert.match(html, /Reintegros:<\/b>/);
  assert.doesNotMatch(html, /\[object Object\]/);
});

test("«Último sorteo» de otros juegos tampoco pinta objetos (combinación y extras)", () => {
  T._setDrawsForTest([{
    drawDate: "2026-12-17", combination: [{ decimo: 3 }, 12, 25, 30, 41, 49],
    complementario: { decimo: "7" }, reintegro: { decimo: "0" },
    jackpotFormatted: { es: "1.000.000 €" },
  }], { nextDrawDate: "2026-12-19", jackpotFormatted: { cualquier: "cosa" } });
  const html = T.drawInfoHtml(T.GAMES.find((g) => g.slug === "primitiva"));
  assert.match(html, /Combinación ganadora/);
  assert.doesNotMatch(html, /\[object Object\]/);
  const quiniela = T.evalQuiniela(Array(15).fill("1"), {
    partidos: Array.from({ length: 15 }, (_, i) => ({
      local: { es: "Local " + i }, visitante: "Visitante " + i, signo: { es: "1" }, marcador: { es: "2-0" },
    })),
  });
  assert.doesNotMatch(JSON.stringify(quiniela), /\[object Object\]/);
  assert.equal(quiniela.rows[0].local, "Local 0");
});

/* ---------- Comprobación automática ---------- */

function nacionalDraws(dates) {
  return { draws: dates.map((drawDate) => ({ drawDate, combination: [] })) };
}
function checkPayload({ prize = 0, listStatus = "final", hasResults = true } = {}) {
  return {
    isWinner: prize > 0, hasResults,
    prize: { category: 0, categoryName: "Premio total (un décimo de cada número)", prizeAmount: String(prize) },
    additionalData: { listStatus, decimos: [{ number: "01234", isWinner: prize > 0, prize, prizePerSerie: prize * 10 }] },
  };
}

test("antes del sorteo queda pendiente y no se consulta nada", async () => {
  const calls = installFetch(() => { throw new Error("no debería consultar"); });
  const res = await Lottery.checkSaved([NAVIDAD], { todayIso: "2026-12-19" });
  assert.equal(calls.length, 0);
  assert.equal(res.checked, 0);
  assert.equal(res.wins.length, 0);
  assert.equal(res.noPrize.length, 0);
  assert.equal(res.pending.length, 1);
  assert.equal(res.pending[0].status, "pendiente");
  assert.match(res.pending[0].category, /Pendiente de sorteo \(22 de diciembre de 2026 · faltan 3 días\)/);
  assert.equal(res.updates[0].status, "pendiente");
});

test("celebrado pero sin publicar en la fuente: sin resultados todavía, no sin premio", async () => {
  const calls = installFetch((tool) => {
    assert.equal(tool, "get_latest_results");
    return mcpResponse(nacionalDraws(["2026-12-19", "2026-12-17"]));
  });
  const res = await Lottery.checkSaved([NAVIDAD], { todayIso: "2026-12-22" });
  assert.equal(res.noPrize.length, 0);
  assert.equal(res.pending.length, 1);
  assert.equal(res.pending[0].status, "sin-resultados");
  assert.match(res.pending[0].category, /Sin resultados todavía/);
  assert.ok(!calls.some((c) => c.tool === "check_numbers"));
});

test("con premio compartido: anuncia tu parte y solo viajan número y fecha", async () => {
  const calls = installFetch((tool, args) => {
    if (tool === "get_latest_results") return mcpResponse(nacionalDraws(["2026-12-22", "2026-12-19"]));
    if (tool === "get_next_draw") return mcpResponse({ nextDrawDate: "2026-12-24" });
    assert.equal(tool, "check_numbers");
    return mcpResponse(checkPayload({ prize: 40000 })); // 400 € al décimo
  });
  const res = await Lottery.checkSaved([NAVIDAD], { todayIso: "2026-12-23" });
  assert.equal(res.wins.length, 1);
  assert.equal(res.wins[0].gameName, "Lotería de Navidad");
  assert.match(res.wins[0].prizeText, /Premio por décimo: 400,00\s€ · Tu parte \(10,00\s€ jugados\): 200,00\s€/);
  assert.match(res.wins[0].detailText, /Compartido entre 2 personas/);
  assert.equal(res.updates[0].status, "con-premio");
  const check = calls.find((c) => c.tool === "check_numbers");
  assert.deepEqual(check.args, { game: "nacional", numbers: [1234], drawDate: "2026-12-22" });
  const sent = JSON.stringify(calls.map((c) => c.body));
  assert.doesNotMatch(sent, /Calle Mayor|Administración|"987"|:987[,}]/); // serie/lugar/importes no salen (el id con marca de tiempo puede contener 987)
});

test("sin premio con lista final, y lista provisional nunca da por perdido", async () => {
  installFetch((tool) => tool === "check_numbers"
    ? mcpResponse(checkPayload({ prize: 0 }))
    : mcpResponse(tool === "get_next_draw" ? {} : nacionalDraws(["2026-12-22"])));
  const sinPremio = await Lottery.checkSaved([NAVIDAD], { todayIso: "2026-12-23" });
  assert.equal(sinPremio.noPrize.length, 1);
  assert.equal(sinPremio.updates[0].status, "sin-premio");

  installFetch((tool) => tool === "check_numbers"
    ? mcpResponse(checkPayload({ prize: 0, listStatus: "provisional" }))
    : mcpResponse(tool === "get_next_draw" ? {} : nacionalDraws(["2026-12-22"])));
  const provisional = await Lottery.checkSaved([NAVIDAD], { todayIso: "2026-12-22" });
  assert.equal(provisional.noPrize.length, 0);
  assert.equal(provisional.pending[0].status, "sin-resultados");
  assert.match(provisional.pending[0].category, /provisional/);

  installFetch((tool) => tool === "check_numbers"
    ? mcpResponse(checkPayload({ prize: 0, listStatus: "unavailable", hasResults: false }))
    : mcpResponse(tool === "get_next_draw" ? {} : nacionalDraws(["2026-12-22"])));
  const sinLista = await Lottery.checkSaved([NAVIDAD], { todayIso: "2026-12-22" });
  assert.equal(sinLista.noPrize.length, 0);
  assert.equal(sinLista.pending[0].status, "sin-resultados");
});

test("El Niño se comprueba por su fecha (6 de enero) con su parte entera", async () => {
  const nino = { ...NAVIDAD, id: "f-nino-1", game: "nino", gameName: "Lotería del Niño",
    drawDate: "2027-01-06", shared: false, sharedWith: null, myAmount: 20, serie: "", fraccion: "" };
  const calls = installFetch((tool) => tool === "check_numbers"
    ? mcpResponse(checkPayload({ prize: 2000 })) // reintegro: 20 €
    : mcpResponse(tool === "get_next_draw" ? {} : nacionalDraws(["2027-01-06", "2027-01-02"])));
  const res = await Lottery.checkSaved([nino], { todayIso: "2027-01-06" });
  assert.equal(res.wins.length, 1);
  assert.match(res.wins[0].prizeText, /^Premio por décimo: 20,00\s€$/);
  assert.equal(calls.find((c) => c.tool === "check_numbers").args.drawDate, "2027-01-06");
});

test("fuente caída: error visible en español y se conserva el último estado", async () => {
  installFetch(() => { throw new TypeError("fetch failed"); });
  const res = await Lottery.checkSaved([NAVIDAD], { todayIso: "2026-12-23" });
  assert.equal(res.wins.length, 0);
  assert.equal(res.noPrize.length, 0);
  assert.equal(res.pending.length, 0);
  assert.equal(res.updates.length, 0); // nada sobrescribe el estado guardado
  assert.match(res.errors[0], /Lotería de Navidad/);
  assert.match(res.errors[0], /No se pudo conectar con la fuente de resultados/);
});

test("mismo número con otra serie es otro décimo: se comprueban los dos", async () => {
  const otro = { ...NAVIDAD, id: "f-nav-2", serie: "988", myAmount: 20, shared: false, sharedWith: null };
  const calls = installFetch((tool) => tool === "check_numbers"
    ? mcpResponse(checkPayload({ prize: 2000 }))
    : mcpResponse(tool === "get_next_draw" ? {} : nacionalDraws(["2026-12-22"])));
  const res = await Lottery.checkSaved([NAVIDAD, otro], { todayIso: "2026-12-23" });
  assert.equal(calls.filter((c) => c.tool === "check_numbers").length, 2);
  assert.equal(res.wins.length, 2);
});

test("registro antiguo de Nacional sin campos nuevos sigue comprobándose", async () => {
  const antiguo = { id: "f-old", game: "nacional", gameName: "Lotería Nacional",
    drawDate: "2026-12-17", numbersText: "Décimo 12345", result: "Sin premio",
    winner: false, prizeText: "", createdAt: "2026-12-17T10:00:00Z" };
  installFetch((tool) => tool === "check_numbers"
    ? mcpResponse(checkPayload({ prize: 300 }))
    : mcpResponse(tool === "get_next_draw" ? {} : nacionalDraws(["2026-12-19"])));
  const res = await Lottery.checkSaved([antiguo], { todayIso: "2026-12-19" });
  assert.equal(res.wins.length, 1);
  assert.match(res.wins[0].prizeText, /^Premio por décimo: 3,00\s€$/);
  assert.equal(res.wins[0].detailText, "");
  assert.deepEqual(T.parseSavedNumbers(antiguo), { game: "nacional", decimo: "12345" });
  assert.deepEqual(T.parseSavedNumbers(NAVIDAD), { game: "navidad", decimo: "01234" });
});

/* ---------- Aviso en Inicio (lottery96) ---------- */

test("lottery96 avisa de Navidad/El Niño por la fecha guardada, con detalle", () => {
  const draws = Lottery96.upcomingDraws([NAVIDAD], "2026-12-21");
  assert.equal(draws.length, 1);
  assert.equal(draws[0].slug, "navidad");
  assert.equal(draws[0].drawDate, "2026-12-22");
  assert.equal(draws[0].daysUntil, 1);
  assert.match(draws[0].numbers[0], /Décimo 01234 · compartido entre 2 · juegas 10,00\s€/);
  // A más de 2 días no avisa; ya celebrado, tampoco.
  assert.deepEqual(Lottery96.upcomingDraws([NAVIDAD], "2026-12-19"), []);
  assert.deepEqual(Lottery96.upcomingDraws([NAVIDAD], "2026-12-23"), []);
  const nino = { ...NAVIDAD, game: "nino", gameName: "Lotería del Niño", drawDate: "2027-01-06" };
  assert.equal(Lottery96.upcomingDraws([nino], "2027-01-04")[0].drawDate, "2027-01-06");
  assert.equal(Lottery96.nextDrawDate("navidad", "2026-12-21"), "2026-12-22");
  assert.equal(Lottery96.nextDrawDate("nino", "2027-01-04"), "2027-01-06");
  const html = Lottery96.lotteryDrawReminderCardHtml(draws);
  assert.match(html, /Lotería de Navidad/);
  assert.doesNotMatch(html, /\[object Object\]/);
  const raro = Lottery96.lotteryDrawReminderCardHtml([
    { slug: "navidad", gameName: { es: "Lotería de Navidad" }, drawDate: "2026-12-22", daysUntil: 1, numbers: [{ decimo: "01234" }], count: 1 },
  ]);
  assert.doesNotMatch(raro, /\[object Object\]/);
});

/* ---------- Interfaz: guardar desde el formulario ---------- */

function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "", classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector() { return null; }, _handlers: handlers,
  };
}
function click(root, attrs) {
  const el = { hasAttribute: (k) => k in attrs, getAttribute: (k) => attrs[k] };
  return root._handlers.click({ target: { closest: () => el } });
}
function input(root, id, value) {
  root._handlers.input({ target: { id, value, matches: () => true, getAttribute: () => null, classList: { add() {}, remove() {} } } });
}
function change(root, id, value) {
  root._handlers.change({ target: { id, value, matches: () => true, getAttribute: () => null } });
}

test("formulario de Navidad: campos pintados, guardar sin red y detalle en el historial", async () => {
  const calls = installFetch((tool) => tool === "get_next_draw"
    ? mcpResponse({ nextDrawDate: "2026-12-19" })
    : mcpResponse(nacionalDraws(["2026-12-17"])));
  const root = fakeRoot();
  let saved = null;
  Lottery.mount(root, {
    checks: [], onChecks: async (list) => { saved = list; },
    confirm: async () => true, toast: () => {}, money: eur, dateText: (s) => s,
  });
  await tick(); await tick();
  assert.match(root.innerHTML, /Lotería de Navidad/);
  assert.match(root.innerHTML, /Lotería del Niño/);

  const callsBefore = calls.length;
  await click(root, { "data-lot-game": "navidad" });
  assert.equal(calls.length, callsBefore); // guardar no necesita la fuente
  for (const id of ["lotDecimo", "lotSerie", "lotFraccion", "lotShared", "lotTotalAmount", "lotPlaceType", "lotPlace"])
    assert.match(root.innerHTML, new RegExp('id="' + id + '"'), id);
  assert.match(root.innerHTML, /Sorteo: .*22 de diciembre de \d{4}/);
  assert.match(root.innerHTML, /Guardar mi décimo/);
  assert.match(root.innerHTML, /Administración/);
  assert.match(root.innerHTML, /En línea/);

  input(root, "lotDecimo", "01234");
  input(root, "lotSerie", "987");
  input(root, "lotFraccion", "2");
  change(root, "lotShared", "si");
  assert.match(root.innerHTML, /id="lotSharedWith"/);
  assert.match(root.innerHTML, /id="lotMyAmount"/);
  assert.match(root.innerHTML, /a partes iguales serían 10,00\s€/);
  input(root, "lotSharedWith", "2");
  input(root, "lotMyAmount", "10");
  input(root, "lotTotalAmount", "20");
  change(root, "lotPlaceType", "Administración");
  input(root, "lotPlace", "Calle Mayor 1");
  await click(root, { "data-lot-check": "" });
  await tick(); await tick();

  assert.ok(saved && saved.length === 1);
  const entry = saved[0];
  assert.equal(entry.game, "navidad");
  assert.equal(entry.decimo, "01234");
  assert.equal(entry.serie, "987");
  assert.equal(entry.fraccion, "2");
  assert.equal(entry.shared, true);
  assert.equal(entry.sharedWith, 2);
  assert.equal(entry.myAmount, 10);
  assert.equal(entry.totalAmount, 20);
  assert.equal(entry.placeType, "Administración");
  assert.equal(entry.place, "Calle Mayor 1");
  assert.ok(["pendiente", "sin-resultados"].includes(entry.status), "estado según fecha del sorteo: " + entry.status);
  assert.match(root.innerHTML, /Décimo guardado/);
  assert.match(root.innerHTML, /Compartido entre 2 personas/);
  assert.match(root.innerHTML, /Comprado en: Administración · Calle Mayor 1/);
  assert.match(root.innerHTML, /Pendiente de sorteo|Sin resultados todavía/);
  assert.doesNotMatch(root.innerHTML, /\[object Object\]/);

  // Duplicado exacto: error visible y no se guarda dos veces.
  input(root, "lotDecimo", "01234");
  input(root, "lotSerie", "987");
  input(root, "lotFraccion", "2");
  await click(root, { "data-lot-check": "" });
  await tick();
  assert.equal(saved.length, 1);
  assert.match(root.innerHTML, /Ya tienes guardado ese décimo/);

  // El Niño: su fecha y el mismo formulario.
  await click(root, { "data-lot-game": "nino" });
  assert.match(root.innerHTML, /Sorteo: .*6 de enero de \d{4}/);
  assert.match(root.innerHTML, /Guardar mi décimo/);
});

test("sin confirm()/prompt() nativos en lottery.js ni lottery96.js", async () => {
  for (const file of ["../lottery.js", "../lottery96.js"]) {
    const src = await readFile(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(/, file);
    assert.doesNotMatch(src, /(?<![\w.])prompt\s*\(/, file);
  }
});
