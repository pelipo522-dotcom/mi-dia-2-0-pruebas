/* test.154: Inventario de casa. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../home.js");
const Home = globalThis.window.MiDiaHome;
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const home = await readFile(new URL("../home.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");

const ITEMS = [
  { id: "i1", name: "Zapatillas ficticias", room: "Dormitorio", category: "Zapatillas y calzado", quantity: 2, location: "Armario", value: 60, has: true, notes: "" },
  { id: "i2", name: "Camiseta ficticia", room: "Dormitorio", category: "Ropa", quantity: 3, location: "Cajón", value: 10, has: true, notes: "" },
  { id: "i3", name: "Sofá ficticio", room: "Salón", category: "Muebles", quantity: 1, location: "", value: 500, has: true, notes: "" },
  { id: "i4", name: "Taladro antiguo", room: "Garaje", purchaseDate: "2024-01-01", has: false, notes: "Sin subapartado" }
];

test("154 subapartados pedidos y validación", () => {
  for (const c of ["Ropa","Muebles","Zapatillas y calzado","Utensilios","Electrodomésticos","Electrónica"])
    assert.ok(Home.INVENTORY_CATEGORIES.includes(c), c);
  const ok = Home.validateInventoryItem({ name: "Cosa ficticia", room: "Cocina", category: "Utensilios", quantity: "2", value: "12,50", location: "Cajón", has: "have" });
  assert.equal(ok.ok, true);
  assert.equal(ok.item.quantity, 2);
  assert.equal(ok.item.value, 12.5);
  assert.equal(Home.validateInventoryItem({ name: "" }).ok, false);
  assert.equal(Home.validateInventoryItem({ name: "X", quantity: "0" }).ok, false);
  assert.equal(Home.validateInventoryItem({ name: "X", value: "abc" }).ok, false);
  assert.equal(Home.validateInventoryItem({ name: "X", purchaseDate: "01/01/2027" }).ok, false);
  assert.equal(Home.validateInventoryItem({ name: "X", category: "Mi subapartado" }).item.category, "Mi subapartado");
});

test("154 agrupación habitación → subapartado y valor total", () => {
  const secs = Home.inventorySections(ITEMS);
  assert.deepEqual(secs.map(s => s.room), ["Dormitorio", "Garaje", "Salón"]);
  assert.deepEqual(secs[0].categories.map(c => c.category), ["Ropa", "Zapatillas y calzado"]);
  assert.equal(secs[1].categories[0].category, "Sin subapartado");
  const total = Home.inventoryTotalValue(ITEMS);
  assert.equal(total.total, 2 * 60 + 3 * 10 + 500);
  assert.equal(total.counted, 3);
});

test("154 PDF por partes: secciones de una selección", () => {
  const secs = Home.inventoryPdfSections(ITEMS.slice(0, 2));
  assert.ok(secs.some(s => s.heading.startsWith("Dormitorio · Ropa")));
  assert.ok(secs.some(s => s.lines.join(" ").includes("Zapatillas ficticias ×2")));
  assert.ok(secs.at(-1).heading.includes("Valor estimado total"));
  assert.deepEqual(Home.inventoryPdfSections([]), []);
});

test("154 rutas, foto, PDF, buscador y pins", () => {
  assert.ok(home.includes("data-home-pdf") && home.includes("homeInventorySearch"));
  assert.ok(home.includes("homeItemPhoto") && home.includes("data-home-select-item"));
  assert.ok(home.includes("no puede guardar directamente en Archivos"));
  assert.ok(!/(^|[^.\w])confirm\(/.test(home));
  assert.ok(app.includes("downloadPdf:downloadTextPdf"));
  assert.ok(app.includes('simpleSearchHits("homeItems","house","Inventario de casa"'));
  assert.ok(app.includes('APP_BUILD="2.0.0-test.154"'));
  assert.ok(index.includes("app.js?v=180") && index.includes("home.js?v=4"));
  assert.ok(sw.includes('"mi-dia-2-0-v224"') && sw.includes('"./home.js?v=4"'));
  assert.ok(preview.includes("Build: 2.0.0-test.154"));
});
