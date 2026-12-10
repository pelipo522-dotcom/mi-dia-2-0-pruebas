/* Pruebas del módulo Cine, series y libros (media.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   media.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../media.js");
const Media = globalThis.window.MiDiaMedia;

/* Datos ficticios de ejemplo. */
const ITEMS = [
  { id: "med-a", title: "El padrino", kind: "Película", status: "Visto", rating: 5, notes: "Una obra maestra ficticia de ejemplo." },
  { id: "med-b", title: "La casa de papel", kind: "Serie", status: "Viendo", rating: 4, notes: "" },
  { id: "med-c", title: "Cien años de soledad", kind: "Libro", status: "Leído", rating: 5, notes: "" },
  { id: "med-d", title: "Dune", kind: "Película", status: "Quiero ver", rating: "", notes: "" },
  { id: "med-e", title: "El nombre del viento", kind: "Libro", status: "Quiero ver", rating: "", notes: "" },
  { id: "med-f", title: "Juego de tronos", kind: "Serie", status: "Visto", rating: 3, notes: "" }
];

test("expone el contrato de integración", () => {
  assert.equal(Media.VERSION, 1);
  assert.equal(typeof Media.mount, "function");
  assert.equal(typeof Media.mediaStats, "function");
  assert.equal(typeof Media.filterMedia, "function");
});

test("mediaStats cuenta por tipo y por estado", () => {
  const s = Media.mediaStats(ITEMS);
  assert.equal(s.total, 6);
  assert.deepEqual(s.byKind, { "Película": 2, "Serie": 2, "Libro": 2 });
  assert.deepEqual(s.byStatus, { "Quiero ver": 2, "Viendo": 1, "Visto": 2, "Leído": 1 });
});

test("mediaStats calcula la valoración media solo con los valorados", () => {
  const s = Media.mediaStats(ITEMS);
  assert.equal(s.ratedCount, 4);
  assert.equal(s.avgRating, 4.3); /* (5 + 4 + 5 + 3) / 4 = 4,25 → 4,3 */
});

test("mediaStats con lista vacía no rompe y la media es null", () => {
  const s = Media.mediaStats([]);
  assert.equal(s.total, 0);
  assert.equal(s.ratedCount, 0);
  assert.equal(s.avgRating, null);
  assert.deepEqual(s.byKind, { "Película": 0, "Serie": 0, "Libro": 0 });
});

test("mediaStats ignora valoraciones fuera de 1-5 y entradas nulas", () => {
  const s = Media.mediaStats([
    { id: "x1", title: "Ficticia uno", kind: "Película", status: "Visto", rating: 9, notes: "" },
    { id: "x2", title: "Ficticia dos", kind: "Serie", status: "Visto", rating: 0, notes: "" },
    null,
    { id: "x3", title: "Ficticia tres", kind: "Libro", status: "Leído", rating: 2, notes: "" }
  ]);
  assert.equal(s.total, 4);
  assert.equal(s.ratedCount, 1);
  assert.equal(s.avgRating, 2);
});

test("mediaStats acepta entradas no válidas sin lanzar errores", () => {
  assert.equal(Media.mediaStats(null).total, 0);
  assert.equal(Media.mediaStats(undefined).avgRating, null);
  assert.equal(Media.mediaStats("no es una lista").total, 0);
});

test("filterMedia filtra por tipo", () => {
  const out = Media.filterMedia(ITEMS, { kind: "Libro" });
  assert.deepEqual(out.map((i) => i.id), ["med-c", "med-e"]);
});

test("filterMedia filtra por estado", () => {
  const out = Media.filterMedia(ITEMS, { status: "Quiero ver" });
  assert.deepEqual(out.map((i) => i.id), ["med-d", "med-e"]);
});

test("filterMedia combina tipo y estado", () => {
  const out = Media.filterMedia(ITEMS, { kind: "Película", status: "Visto" });
  assert.deepEqual(out.map((i) => i.id), ["med-a"]);
});

test("filterMedia con 'Todos' o sin criterios devuelve toda la lista", () => {
  assert.equal(Media.filterMedia(ITEMS, { kind: "Todos", status: "Todos" }).length, 6);
  assert.equal(Media.filterMedia(ITEMS, {}).length, 6);
  assert.equal(Media.filterMedia(ITEMS).length, 6);
});

test("filterMedia no modifica la lista original", () => {
  const before = ITEMS.map((i) => i.id);
  Media.filterMedia(ITEMS, { kind: "Serie" });
  assert.deepEqual(ITEMS.map((i) => i.id), before);
});

test("filterMedia con lista no válida devuelve una lista vacía", () => {
  assert.deepEqual(Media.filterMedia(null, { kind: "Libro" }), []);
  assert.deepEqual(Media.filterMedia(undefined, {}), []);
});

test("statusesFor: 'Leído' solo vale para libros y 'Visto' para cine y series", () => {
  assert.deepEqual(Media._test.statusesFor("Libro"), ["Quiero ver", "Viendo", "Leído"]);
  assert.deepEqual(Media._test.statusesFor("Película"), ["Quiero ver", "Viendo", "Visto"]);
  assert.deepEqual(Media._test.statusesFor("Serie"), ["Quiero ver", "Viendo", "Visto"]);
});

test("mediaDates sella createdAt al crear y finishedDate al terminar", () => {
  const today = "2026-12-10";
  const created = Media._test.mediaDates({}, "Quiero ver", today);
  assert.equal(created.createdAt, today);
  assert.equal(created.finishedDate, "");
  const finished = Media._test.mediaDates({ createdAt: "2026-01-05" }, "Visto", today);
  assert.equal(finished.createdAt, "2026-01-05");
  assert.equal(finished.finishedDate, today);
  const kept = Media._test.mediaDates({ createdAt: "2026-01-05", finishedDate: "2026-03-02" }, "Visto", today);
  assert.equal(kept.finishedDate, "2026-03-02");
  const reopened = Media._test.mediaDates({ createdAt: "2026-01-05", finishedDate: "2026-03-02" }, "Viendo", today);
  assert.equal(reopened.createdAt, "2026-01-05");
  assert.equal(reopened.finishedDate, "");
  assert.equal(Media._test.isFinishedStatus("Visto"), true);
  assert.equal(Media._test.isFinishedStatus("Leído"), true);
  assert.equal(Media._test.isFinishedStatus("Viendo"), false);
  assert.equal(Media._test.isFinishedStatus("Quiero ver"), false);
});

test("al crear y al cambiar el estado se sellan createdAt y finishedDate", async () => {
  const src = await readFile(new URL("../media.js", import.meta.url), "utf8");
  assert.match(src, /mediaDates\(\{\}, status, todayIso\(\)\)/);
  assert.match(src, /mediaDates\(it, status, todayIso\(\)\)/);
  assert.match(src, /finishedDate: it\.finishedDate/);
});

test("starsText muestra las estrellas y 'Sin valorar' sin valoración", () => {
  assert.equal(Media._test.starsText(5), "★★★★★ (5/5)");
  assert.equal(Media._test.starsText(3), "★★★☆☆ (3/5)");
  assert.equal(Media._test.starsText(""), "Sin valorar");
  assert.equal(Media._test.starsText(0), "Sin valorar");
});

test("el módulo es local: no usa fetch ni confirm() nativo", async () => {
  const src = await readFile(new URL("../media.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.match(src, /LOPD/);
  assert.match(src, /deps\.confirm|api\.confirm/);
});
