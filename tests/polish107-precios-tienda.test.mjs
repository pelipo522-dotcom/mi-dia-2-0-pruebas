import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// store-prices.js es un script clásico (IIFE) que expone window.MiDiaStorePrices.
globalThis.window = globalThis.window || {};
await import("../store-prices.js");
const SP = globalThis.window.MiDiaStorePrices;
const source = readFileSync(new URL("../store-prices.js", import.meta.url), "utf8");

// Datos totalmente ficticios.
function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    handlers,
    addEventListener(type, fn) { handlers[type] = fn; },
  };
}
function noDupes(list) {
  const keys = list.map((v) => SP.normalizeKey(v));
  return new Set(keys).size === keys.length;
}

test("lista amplia de alimentos/productos, sin duplicados", () => {
  assert.ok(SP.PRODUCT_PRESETS.length >= 100, `solo ${SP.PRODUCT_PRESETS.length}`);
  assert.ok(noDupes(SP.PRODUCT_PRESETS));
  for (const p of ["Leche entera", "Huevos (docena)", "Pan de barra", "Aceite de oliva",
    "Arroz", "Pasta (macarrones)", "Pechuga de pollo", "Filetes de ternera", "Merluza",
    "Manzanas", "Tomates", "Café molido", "Detergente para la ropa", "Papel higiénico"]) {
    assert.ok(SP.PRODUCT_PRESETS.includes(p), `falta ${p}`);
  }
  assert.ok(Object.isFrozen(SP.PRODUCT_PRESETS));
});

test("lista amplia de supermercados, sin duplicados", () => {
  assert.ok(SP.STORE_PRESETS.length >= 40, `solo ${SP.STORE_PRESETS.length}`);
  assert.ok(noDupes(SP.STORE_PRESETS));
  for (const s of ["Mercadona", "Carrefour", "Carrefour Express", "Lidl", "Aldi", "Dia",
    "Eroski", "Alcampo", "Hipercor", "El Corte Inglés", "Consum", "Supermercados MAS",
    "Covirán", "Spar", "BM Supermercados", "Ahorramas", "Bonpreu", "Caprabo", "Froiz",
    "Gadis", "E.Leclerc", "Costco", "Amazon Fresh", "Mercado municipal", "Tienda de barrio"]) {
    assert.ok(SP.STORE_PRESETS.includes(s), `falta ${s}`);
  }
  assert.ok(Object.isFrozen(SP.STORE_PRESETS));
});

test("comboOptions: habituales + ya usados + actual, sin duplicados", () => {
  const opts = SP.comboOptions(["Leche entera", "Pan de barra"],
    ["leche entera", "Producto inventado de prueba"], "Otro inventado");
  assert.deepEqual(opts, ["Leche entera", "Pan de barra", "Producto inventado de prueba", "Otro inventado"]);
});

test("el formulario pintado trae desplegables, «Otro…», sugerencias y observación", () => {
  const root = fakeRoot();
  SP.mount(root, { items: [], onItems() {}, toast() {} });
  const html = root.innerHTML;
  assert.match(html, /<select id="spProduct"/);
  assert.match(html, /<select id="spStore"/);
  assert.equal((html.match(/✏️ Otro… \(escribir\)/g) || []).length, 2);
  for (const v of ["Leche entera", "Papel higiénico", "Mercadona", "Supermercados MAS", "Tienda de barrio"]) {
    assert.ok(html.includes(`value="${v}"`), `falta opción ${v}`);
  }
  assert.match(html, /id="spNote"/);
  assert.match(html, /Observaciones \(opcional\)/);
  for (const s of ["Oferta sábado por la mañana", "Oferta sábado por la tarde",
    "Oferta fin de semana", "2x1", "Segunda unidad al 50 %", "Marca blanca",
    "Precio con tarjeta", "Hasta fin de existencias"]) {
    assert.ok(SP.NOTE_SUGGESTIONS.includes(s), `falta sugerencia ${s}`);
    assert.ok(html.includes(`data-sp-note-suggestion="${s}"`), `falta chip ${s}`);
  }
  assert.ok(noDupes(SP.NOTE_SUGGESTIONS));
  assert.ok(SP.NOTE_SUGGESTIONS.length >= 15);
});

test("los valores ya usados por Josemi aparecen en el desplegable", () => {
  const root = fakeRoot();
  SP.mount(root, {
    items: [{ id: "a", product: "Producto inventado de prueba", store: "Tienda inventada", price: 2, date: "2026-12-10", unit: "" }],
    onItems() {}, toast() {},
  });
  assert.ok(root.innerHTML.includes('value="Producto inventado de prueba"'));
  assert.ok(root.innerHTML.includes('value="Tienda inventada"'));
});

test("validatePrice guarda la observación recortada y sin ella no añade campo", () => {
  const con = SP.validatePrice({
    product: "Leche entera", store: "Mercadona", price: "1,15", date: "2026-12-10",
    unit: "litro", note: "  Oferta sábado por la mañana  ",
  });
  assert.equal(con.note, "Oferta sábado por la mañana");
  const sin = SP.validatePrice({
    product: "Leche entera", store: "Mercadona", price: "1,15", date: "2026-12-10", unit: "litro",
  });
  assert.ok(!("note" in sin), "registro sin observación debe quedar como antes");
  const larga = SP.validatePrice({
    product: "Leche", store: "Dia", price: "1", date: "2026-12-10", note: "x".repeat(500),
  });
  assert.equal(larga.note.length, 160);
});

test("guardar desde el formulario persiste la observación (onItems)", async () => {
  const fields = {
    spProduct: { value: "Leche entera" },
    spStore: { value: "Supermercados MAS" },
    spPrice: { value: "0,95" },
    spUnit: { value: "litro" },
    spDate: { value: "2026-12-10" },
    spNote: { value: "Oferta sábado por la tarde" },
  };
  globalThis.document = { getElementById: (id) => fields[id] || null };
  let saved = null;
  const root = fakeRoot();
  SP.mount(root, { items: [], onItems(list) { saved = list; }, toast() {} });
  const btn = { hasAttribute: (n) => n === "data-sp-save", getAttribute: () => null };
  root.handlers.click({ target: { closest: () => btn } });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(saved && saved.length === 1);
  assert.equal(saved[0].product, "Leche entera");
  assert.equal(saved[0].store, "Supermercados MAS");
  assert.equal(saved[0].note, "Oferta sábado por la tarde");
  // Y queda pintada en la comparativa (más barato) tras guardar.
  assert.ok(root.innerHTML.includes("📝 Oferta sábado por la tarde"));
  delete globalThis.document;
});

test("la observación se pinta en el más barato y en el historial", () => {
  const items = [
    { id: "a", product: "Leche entera", store: "Lidl", price: 0.9, date: "2026-12-10", unit: "litro", note: "2x1" },
    { id: "b", product: "Leche entera", store: "Dia", price: 1.1, date: "2026-12-10", unit: "litro", note: "Marca blanca" },
  ];
  const root = fakeRoot();
  SP.mount(root, { items, onItems() {}, toast() {} });
  assert.ok(root.innerHTML.includes("★ Más barato: Lidl"));
  assert.ok(root.innerHTML.includes("📝 2x1"));
  // Abrir historial: también la del otro registro.
  const key = SP.groupByProduct(items)[0].key;
  const btn = {
    hasAttribute: (n) => n === "data-sp-history",
    getAttribute: () => key,
  };
  root.handlers.click({ target: { closest: () => btn } });
  assert.ok(root.innerHTML.includes("📝 Marca blanca"));
  assert.ok(root.innerHTML.includes("📝 2x1"));
});

test("registro antiguo sin observación no rompe nada", () => {
  const old = [{ id: "viejo", product: "Pan de barra", store: "Tienda de barrio", price: 1.2, date: "2026-12-01", unit: "" }];
  assert.equal(SP.noteOf(old[0]), "");
  assert.equal(SP.noteOf(null), "");
  const groups = SP.groupByProduct(old);
  assert.equal(groups[0].cheapest.store, "Tienda de barrio");
  const root = fakeRoot();
  SP.mount(root, { items: old, onItems() {}, toast() {} });
  assert.ok(root.innerHTML.includes("Pan de barra"));
  assert.ok(!root.innerHTML.includes("📝"), "sin observación no debe pintar 📝 en la lista");
});

test("la comparativa sigue eligiendo el precio más barato", () => {
  const items = [
    { id: "a", product: "Arroz", store: "Aldi", price: 1.3, date: "2026-12-10", note: "Oferta fin de semana" },
    { id: "b", product: "Arroz", store: "Lidl", price: 1.1, date: "2026-12-09" },
  ];
  assert.equal(SP.cheapestStore(items, "arroz").id, "b");
  assert.equal(SP.priceHistory(items, "Arroz").count, 2);
});

test("sin confirm()/prompt() nativos y «Otro…» convierte a texto libre", () => {
  assert.ok(!/\bconfirm\s*\(/.test(source.replace(/deps\.confirm/g, "")));
  assert.ok(!/\bprompt\s*\(/.test(source));
  assert.match(source, /__otro__/);
  assert.match(source, /replaceWith\(input\)/);
});
