import test from "node:test";
import assert from "node:assert/strict";

// polish107: «¿Quién propuso el cambio?» en Intercambio de turnos.
// Campo proposedBy: "me" (yo) / "them" (mi compañero/a) / "" (sin
// especificar). Datos totalmente ficticios.
globalThis.window = globalThis.window || {};
await import("../swaps.js");
const { MiDiaShiftSwaps } = globalThis.window;

const BASE = {
  myDate: "2026-12-15", theirDate: "2026-12-18",
  withWhom: "Lucía Ficticia", myShift: "Noche 22:00–08:00",
  theirShift: "Mañana 08:00–15:00", notes: "",
};
// Registro antiguo: sin proposedBy (y con una sola fecha).
const LEGACY = {
  id: "old1", date: "2026-12-10", withWhom: "Ana Antigua",
  myShift: "Noche", theirShift: "Mañana", notes: "De antes",
};

function mountWith(items) {
  const handlers = {};
  const root = {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
  };
  const saved = [];
  MiDiaShiftSwaps.mount(root, {
    items, toast: () => {}, confirm: async () => true,
    onItems: (list) => { saved.push(list); },
  });
  return { root, handlers, saved };
}

function clickButton(handlers, attr, value = "") {
  const btn = {
    hasAttribute: (name) => name === attr,
    getAttribute: (name) => (name === attr ? value : null),
  };
  handlers.click({ target: { closest: () => btn } });
}

// Stub mínimo de document para leer el formulario al guardar/editar.
function stubDocument(fields) {
  const previous = globalThis.document;
  globalThis.document = {
    head: null,
    getElementById: (id) => fields[id] || null,
  };
  return () => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("validateSwap: guarda proponente yo / compañero / sin especificar", () => {
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...BASE, proposedBy: "me" }).proposedBy, "me");
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...BASE, proposedBy: "them" }).proposedBy, "them");
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...BASE, proposedBy: "" }).proposedBy, "");
  // Un valor desconocido no inventa proponente: queda sin especificar.
  assert.equal(MiDiaShiftSwaps.validateSwap({ ...BASE, proposedBy: "jefe" }).proposedBy, "");
  // Entrada antigua sin el campo: la forma del resultado no cambia.
  assert.equal("proposedBy" in MiDiaShiftSwaps.validateSwap(BASE), false);
});

test("upsertSwap: el proponente se guarda y viaja en el registro", () => {
  for (const who of ["me", "them", ""]) {
    const next = MiDiaShiftSwaps.upsertSwap([], { id: "w1", ...BASE, proposedBy: who });
    assert.equal(next[0].proposedBy, who);
    // Ida y vuelta por JSON (como copia/restauración): el campo sigue.
    assert.equal(JSON.parse(JSON.stringify(next))[0].proposedBy, who);
  }
});

test("lista: «Propuesto por mí» / «Propuesto por <nombre>» / sin línea", () => {
  const { root } = mountWith([
    { id: "a", ...BASE, proposedBy: "me" },
    { id: "b", ...BASE, myDate: "2026-12-16", date: "2026-12-16", withWhom: "Marco Inventado", proposedBy: "them" },
    { id: "c", ...BASE, myDate: "2026-12-17", date: "2026-12-17", withWhom: "Sara Imaginaria", proposedBy: "" },
  ]);
  assert.match(root.innerHTML, /Propuesto por mí/);
  assert.match(root.innerHTML, /Propuesto por Marco Inventado/);
  assert.doesNotMatch(root.innerHTML, /Propuesto por Sara Imaginaria/);
  assert.doesNotMatch(root.innerHTML, /Sin especificar<\/small>/);
  // Las dos fechas y la ordenación no se rompen.
  assert.match(root.innerHTML, /Mi turno nuevo: 2026-12-15/);
  assert.match(root.innerHTML, /Turno de Lucía Ficticia: 2026-12-18/);
  assert.ok(root.innerHTML.indexOf("Con Lucía Ficticia") < root.innerHTML.indexOf("Con Marco Inventado"));
  assert.ok(root.innerHTML.indexOf("Con Marco Inventado") < root.innerHTML.indexOf("Con Sara Imaginaria"));
});

test("proposerText: sigue al nombre actual de withWhom", () => {
  assert.equal(MiDiaShiftSwaps.proposerText({ proposedBy: "me", withWhom: "Lucía" }), "Propuesto por mí");
  assert.equal(MiDiaShiftSwaps.proposerText({ proposedBy: "them", withWhom: "Lucía" }), "Propuesto por Lucía");
  assert.equal(MiDiaShiftSwaps.proposerText({ proposedBy: "them", withWhom: "Lucía Nueva" }), "Propuesto por Lucía Nueva");
  assert.equal(MiDiaShiftSwaps.proposerText({ proposedBy: "", withWhom: "Lucía" }), "");
  assert.equal(MiDiaShiftSwaps.proposerText({ withWhom: "Lucía" }), "");
});

test("formulario: desplegable con Yo / Mi compañero/a / Sin especificar", () => {
  const { root } = mountWith([]);
  assert.match(root.innerHTML, /¿Quién propuso el cambio\?/);
  assert.match(root.innerHTML, /<select id="swProposedBy">/);
  assert.match(root.innerHTML, /<option value="" selected>Sin especificar<\/option>/);
  assert.match(root.innerHTML, /<option value="me">Yo<\/option>/);
  assert.match(root.innerHTML, /<option id="swProposedByThem" value="them">Mi compañero\/a<\/option>/);
});

test("guardar desde el formulario: yo, compañero y sin especificar", async () => {
  for (const who of ["me", "them", ""]) {
    const { handlers, saved } = mountWith([]);
    const restore = stubDocument({
      swMyDate: { value: BASE.myDate }, swTheirDate: { value: BASE.theirDate },
      swWith: { value: BASE.withWhom }, swMine: { value: BASE.myShift },
      swTheirs: { value: BASE.theirShift }, swProposedBy: { value: who },
      swNotes: { value: "" },
    });
    try {
      clickButton(handlers, "data-sw-save");
      await tick();
    } finally { restore(); }
    assert.equal(saved.length, 1);
    assert.equal(saved[0][0].proposedBy, who);
    assert.equal(saved[0][0].myDate, "2026-12-15");
    assert.equal(saved[0][0].theirDate, "2026-12-18");
  }
});

test("editar: se ve el proponente actual y se puede cambiar (y el nombre)", async () => {
  const item = { id: "w1", date: BASE.myDate, ...BASE, proposedBy: "them" };
  const { root, handlers, saved } = mountWith([item]);
  let restore = stubDocument({});
  try {
    clickButton(handlers, "data-sw-edit", "w1");
  } finally { restore(); }
  // Al editar, la opción lleva el nombre y viene seleccionada.
  assert.match(root.innerHTML, /Editar intercambio/);
  assert.match(root.innerHTML, /<option id="swProposedByThem" value="them" selected>Lo propuso Lucía Ficticia<\/option>/);
  // Cambiar proponente a «yo» y renombrar a la compañera.
  restore = stubDocument({
    swMyDate: { value: BASE.myDate }, swTheirDate: { value: BASE.theirDate },
    swWith: { value: "Lucía Renombrada" }, swMine: { value: BASE.myShift },
    swTheirs: { value: BASE.theirShift }, swProposedBy: { value: "me" },
    swNotes: { value: "" },
  });
  try {
    clickButton(handlers, "data-sw-save");
    await tick();
  } finally { restore(); }
  assert.equal(saved[0].length, 1);
  assert.equal(saved[0][0].id, "w1");
  assert.equal(saved[0][0].proposedBy, "me");
  assert.match(root.innerHTML, /Propuesto por mí/);
  // Si vuelve a ser «them», el texto usa el nombre nuevo.
  const renamed = MiDiaShiftSwaps.upsertSwap(saved[0], { ...saved[0][0], proposedBy: "them" });
  const again = mountWith(renamed);
  assert.match(again.root.innerHTML, /Propuesto por Lucía Renombrada/);
  assert.doesNotMatch(again.root.innerHTML, /Propuesto por Lucía Ficticia/);
});

test("registro antiguo sin campo: no inventa y se completa al editar", async () => {
  const normalized = MiDiaShiftSwaps.normalizeSwap(LEGACY);
  assert.equal(normalized.proposedBy, "");
  assert.equal(normalized.myDate, "2026-12-10");
  assert.equal(normalized.theirDate, "2026-12-10");

  const { root, handlers, saved } = mountWith([LEGACY]);
  // En la lista no aparece línea de proponente.
  assert.doesNotMatch(root.innerHTML, /Propuesto por/);
  // Al editarlo, el desplegable viene en «Sin especificar» con su nombre.
  let restore = stubDocument({});
  try {
    clickButton(handlers, "data-sw-edit", "old1");
  } finally { restore(); }
  assert.match(root.innerHTML, /<option value="" selected>Sin especificar<\/option>/);
  assert.match(root.innerHTML, /Lo propuso Ana Antigua/);
  // Y se puede completar: guardarlo como propuesto por ella.
  restore = stubDocument({
    swMyDate: { value: "2026-12-10" }, swTheirDate: { value: "2026-12-10" },
    swWith: { value: "Ana Antigua" }, swMine: { value: "Noche" },
    swTheirs: { value: "Mañana" }, swProposedBy: { value: "them" },
    swNotes: { value: "De antes" },
  });
  try {
    clickButton(handlers, "data-sw-save");
    await tick();
  } finally { restore(); }
  assert.equal(saved[0][0].proposedBy, "them");
  assert.match(root.innerHTML, /Propuesto por Ana Antigua/);
});

test("al escribir el nombre, la opción «Lo propuso <nombre>» se actualiza", () => {
  const { handlers } = mountWith([]);
  const option = { textContent: "Mi compañero/a" };
  const restore = stubDocument({ swProposedByThem: option });
  try {
    handlers.input({ target: { id: "swWith", value: "  Pedro Ficticio " } });
    assert.equal(option.textContent, "Lo propuso Pedro Ficticio");
    handlers.input({ target: { id: "swWith", value: "" } });
    assert.equal(option.textContent, "Mi compañero/a");
    // Otros campos no tocan la etiqueta.
    handlers.input({ target: { id: "swMine", value: "Noche" } });
    assert.equal(option.textContent, "Mi compañero/a");
  } finally { restore(); }
});
