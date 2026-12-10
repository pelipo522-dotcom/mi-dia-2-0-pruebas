import test from "node:test";
import assert from "node:assert/strict";

// store-prices.js es un script clásico (IIFE) que expone window.MiDiaStorePrices.
globalThis.window = globalThis.window || {};
await import("../store-prices.js");
const { MiDiaStorePrices } = globalThis.window;

// Datos totalmente ficticios, solo para probar las funciones puras.
const PRICES = [
  { id: "p1", product: "Leche entera 1 l", store: "Mercadona", price: 1.15, date: "2026-12-09", unit: "litro" },
  { id: "p2", product: "Leche entera 1 l", store: "Carrefour", price: 0.99, date: "2026-12-10", unit: "litro" },
  { id: "p3", product: "Leche entera 1 l", store: "Lidl", price: 1.05, date: "2026-12-08", unit: "litro" },
  { id: "p4", product: "Leche entera 1 l", store: "Mercadona", price: 1.10, date: "2026-12-05", unit: "litro" },
  { id: "p5", product: "Aceite de oliva 1 l", store: "Mercadona", price: 8.50, date: "2026-12-10", unit: "litro" },
  { id: "p6", product: "Aceite de oliva 1 l", store: "Carrefour", price: 8.50, date: "2026-12-09", unit: "litro" },
  { id: "p7", product: "Aceite de oliva 1 l", store: "Carrefour", price: 8.50, date: "2026-12-10", unit: "litro" },
  { id: "p8", product: "Pan de molde", store: "Día", price: 1.80, date: "2026-12-10", unit: "" },
];

test("expone VERSION, mount y las funciones puras", () => {
  assert.equal(MiDiaStorePrices.VERSION, 1);
  assert.equal(typeof MiDiaStorePrices.mount, "function");
  assert.equal(typeof MiDiaStorePrices.validatePrice, "function");
  assert.equal(typeof MiDiaStorePrices.cheapestStore, "function");
  assert.equal(typeof MiDiaStorePrices.groupByProduct, "function");
  assert.equal(typeof MiDiaStorePrices.priceHistory, "function");
  assert.ok(Object.isFrozen(MiDiaStorePrices));
});

test("la tienda más barata entre varias es la de menor precio", () => {
  const cheapest = MiDiaStorePrices.cheapestStore(PRICES, "Leche entera 1 l");
  assert.equal(cheapest.store, "Carrefour");
  assert.equal(cheapest.price, 0.99);
});

test("en empate de precio gana el registro más reciente", () => {
  // Aceite: 8,50 € en Mercadona (10 dic) y en Carrefour (9 y 10 dic).
  // El más reciente es Carrefour del 10 dic (p7).
  const cheapest = MiDiaStorePrices.cheapestStore(PRICES, "Aceite de oliva 1 l");
  assert.equal(cheapest.id, "p7");
  assert.equal(cheapest.store, "Carrefour");
});

test("la comparación no distingue mayúsculas ni tildes", () => {
  const cheapest = MiDiaStorePrices.cheapestStore(PRICES, "LECHE ENTERA 1 L");
  assert.equal(cheapest.store, "Carrefour");
  assert.equal(MiDiaStorePrices.cheapestStore(PRICES, "producto que no existe"), null);
  assert.equal(MiDiaStorePrices.cheapestStore([], "Leche entera 1 l"), null);
});

test("agrupa por producto con la tienda más barata y el número de tiendas", () => {
  const groups = MiDiaStorePrices.groupByProduct(PRICES);
  assert.equal(groups.length, 3);
  // Ordenados por nombre de producto.
  assert.equal(groups[0].product, "Aceite de oliva 1 l");
  assert.equal(groups[1].product, "Leche entera 1 l");
  assert.equal(groups[2].product, "Pan de molde");
  const milk = groups[1];
  assert.equal(milk.storeCount, 3);
  assert.equal(milk.priceCount, 4);
  assert.equal(milk.minPrice, 0.99);
  assert.equal(milk.maxPrice, 1.15);
  assert.equal(milk.cheapest.store, "Carrefour");
  // Entradas de más reciente a más antigua.
  assert.deepEqual(milk.entries.map((e) => e.id), ["p2", "p1", "p3", "p4"]);
  // "Leche", "leche" y "LECHE" son el mismo producto.
  const mixed = MiDiaStorePrices.groupByProduct([
    { id: "a", product: "Leche", store: "A", price: 1, date: "2026-12-10" },
    { id: "b", product: "leche", store: "B", price: 2, date: "2026-12-10" },
    { id: "c", product: "LECHE", store: "C", price: 3, date: "2026-12-10" },
  ]);
  assert.equal(mixed.length, 1);
  assert.equal(mixed[0].storeCount, 3);
});

test("el historial está ordenado de más reciente a más antiguo", () => {
  const history = MiDiaStorePrices.priceHistory(PRICES, "Leche entera 1 l");
  assert.equal(history.count, 4);
  assert.deepEqual(history.entries.map((e) => e.id), ["p2", "p1", "p3", "p4"]);
  assert.equal(history.minPrice, 0.99);
  assert.equal(history.maxPrice, 1.15);
  assert.equal(history.latestPrice, 0.99);
  // Historial filtrado por tienda.
  const mercadona = MiDiaStorePrices.priceHistory(PRICES, "Leche entera 1 l", "Mercadona");
  assert.equal(mercadona.count, 2);
  assert.deepEqual(mercadona.entries.map((e) => e.id), ["p1", "p4"]);
  assert.equal(mercadona.latestPrice, 1.15);
  // Sin precios de ese producto.
  const empty = MiDiaStorePrices.priceHistory(PRICES, "Chocolate");
  assert.deepEqual(empty, { entries: [], count: 0, minPrice: null, maxPrice: null, latestPrice: null });
});

test("valida y normaliza un precio correcto (coma decimal, espacios)", () => {
  const ok = MiDiaStorePrices.validatePrice({
    product: "  Leche entera 1 l  ", store: "Mercadona", price: " 1,15 ", date: "2026-12-10", unit: " litro ",
  });
  assert.deepEqual(ok, { product: "Leche entera 1 l", store: "Mercadona", price: 1.15, date: "2026-12-10", unit: "litro" });
});

test("rechaza precios no válidos con un motivo claro", () => {
  assert.match(MiDiaStorePrices.validatePrice({ product: "", store: "A", price: "1", date: "2026-12-10" }).error, /producto/i);
  assert.match(MiDiaStorePrices.validatePrice({ product: "Leche", store: "", price: "1", date: "2026-12-10" }).error, /tienda/i);
  assert.match(MiDiaStorePrices.validatePrice({ product: "Leche", store: "A", price: "0", date: "2026-12-10" }).error, /precio/i);
  assert.match(MiDiaStorePrices.validatePrice({ product: "Leche", store: "A", price: "-2", date: "2026-12-10" }).error, /precio/i);
  assert.match(MiDiaStorePrices.validatePrice({ product: "Leche", store: "A", price: "mucho", date: "2026-12-10" }).error, /precio/i);
  assert.match(MiDiaStorePrices.validatePrice({ product: "Leche", store: "A", price: "100001", date: "2026-12-10" }).error, /precio/i);
  assert.match(MiDiaStorePrices.validatePrice({ product: "Leche", store: "A", price: "1", date: "no-es-una-fecha" }).error, /fecha/i);
  assert.match(MiDiaStorePrices.validatePrice({ product: "Leche", store: "A", price: "1", date: "2026-02-30" }).error, /fecha/i);
  assert.match(MiDiaStorePrices.validatePrice({ product: "Leche", store: "A", price: "1", date: "2999-01-01" }).error, /futura/i);
});

test("con una lista vacía no hay grupos ni tienda más barata", () => {
  assert.deepEqual(MiDiaStorePrices.groupByProduct([]), []);
  assert.equal(MiDiaStorePrices.cheapestStore([], "Leche"), null);
});

test("ignora registros con precio no válido y no modifica los datos", () => {
  const items = [
    { id: "x1", product: "Leche", store: "A", price: 0, date: "2026-12-10" },
    { id: "x2", product: "Leche", store: "A", price: "mucho", date: "2026-12-10" },
    { id: "x3", product: "", store: "A", price: 1, date: "2026-12-10" },
    { id: "x4", product: "Leche", store: "B", price: 1.5, date: "2026-12-10" },
  ];
  const before = JSON.stringify(items);
  const groups = MiDiaStorePrices.groupByProduct(items);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].priceCount, 1);
  assert.equal(groups[0].cheapest.id, "x4");
  assert.equal(JSON.stringify(items), before);
});
