/* Pruebas del módulo Mi música (music.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   music.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../music.js");
const Music = globalThis.window.MiDiaMusic;

/* Datos ficticios de ejemplo. */
const ITEMS = [
  { id: "mus-a", title: "Abbey Road", artist: "The Beatles", kind: "Disco", status: "Escuchado", rating: 5, sticker: "🎵 Favorita", notes: "Un clásico ficticio de ejemplo." },
  { id: "mus-b", title: "Rosalía", artist: "Rosalía", kind: "Artista", status: "Escuchando", rating: 4, sticker: "", notes: "" },
  { id: "mus-c", title: "Para correr", artist: "", kind: "Lista", status: "Escuchando", rating: 3, sticker: "🏋️ Para entrenar", notes: "" },
  { id: "mus-d", title: "Kind of Blue", artist: "Miles Davis", kind: "Disco", status: "Quiero escuchar", rating: "", sticker: "", notes: "" },
  { id: "mus-e", title: "Vetusta Morla", artist: "Vetusta Morla", kind: "Artista", status: "Quiero escuchar", rating: "", sticker: "", notes: "" },
  { id: "mus-f", title: "Noche tranquila", artist: "", kind: "Lista", status: "Escuchado", rating: 5, sticker: "🌙 Para dormir", notes: "" }
];

test("expone el contrato de integración", () => {
  assert.equal(Music.VERSION, 1);
  assert.equal(typeof Music.mount, "function");
  assert.equal(typeof Music.musicStats, "function");
  assert.equal(typeof Music.filterMusic, "function");
});

test("musicStats cuenta por tipo y por estado", () => {
  const s = Music.musicStats(ITEMS);
  assert.equal(s.total, 6);
  assert.deepEqual(s.byKind, { "Disco": 2, "Artista": 2, "Lista": 2 });
  assert.deepEqual(s.byStatus, { "Quiero escuchar": 2, "Escuchando": 2, "Escuchado": 2 });
});

test("musicStats calcula la valoración media solo con los valorados", () => {
  const s = Music.musicStats(ITEMS);
  assert.equal(s.ratedCount, 4);
  assert.equal(s.avgRating, 4.3); /* (5 + 4 + 3 + 5) / 4 = 4,25 → 4,3 */
});

test("musicStats con lista vacía no rompe y la media es null", () => {
  const s = Music.musicStats([]);
  assert.equal(s.total, 0);
  assert.equal(s.ratedCount, 0);
  assert.equal(s.avgRating, null);
  assert.deepEqual(s.byKind, { "Disco": 0, "Artista": 0, "Lista": 0 });
});

test("musicStats ignora valoraciones fuera de 1-5 y entradas nulas", () => {
  const s = Music.musicStats([
    { id: "x1", title: "Ficticio uno", artist: "", kind: "Disco", status: "Escuchado", rating: 9, sticker: "", notes: "" },
    { id: "x2", title: "Ficticio dos", artist: "", kind: "Artista", status: "Escuchado", rating: 0, sticker: "", notes: "" },
    null,
    { id: "x3", title: "Ficticio tres", artist: "", kind: "Lista", status: "Escuchado", rating: 2, sticker: "", notes: "" }
  ]);
  assert.equal(s.total, 4);
  assert.equal(s.ratedCount, 1);
  assert.equal(s.avgRating, 2);
});

test("musicStats acepta entradas no válidas sin lanzar errores", () => {
  assert.equal(Music.musicStats(null).total, 0);
  assert.equal(Music.musicStats(undefined).avgRating, null);
  assert.equal(Music.musicStats("no es una lista").total, 0);
});

test("filterMusic filtra por tipo", () => {
  const out = Music.filterMusic(ITEMS, { kind: "Artista" });
  assert.deepEqual(out.map((i) => i.id), ["mus-b", "mus-e"]);
});

test("filterMusic filtra por estado", () => {
  const out = Music.filterMusic(ITEMS, { status: "Quiero escuchar" });
  assert.deepEqual(out.map((i) => i.id), ["mus-d", "mus-e"]);
});

test("filterMusic combina tipo y estado", () => {
  const out = Music.filterMusic(ITEMS, { kind: "Disco", status: "Escuchado" });
  assert.deepEqual(out.map((i) => i.id), ["mus-a"]);
});

test("filterMusic con 'Todos' o sin criterios devuelve toda la lista", () => {
  assert.equal(Music.filterMusic(ITEMS, { kind: "Todos", status: "Todos" }).length, 6);
  assert.equal(Music.filterMusic(ITEMS, {}).length, 6);
  assert.equal(Music.filterMusic(ITEMS).length, 6);
});

test("filterMusic no modifica la lista original", () => {
  const before = ITEMS.map((i) => i.id);
  Music.filterMusic(ITEMS, { kind: "Lista" });
  assert.deepEqual(ITEMS.map((i) => i.id), before);
});

test("filterMusic con lista no válida devuelve una lista vacía", () => {
  assert.deepEqual(Music.filterMusic(null, { kind: "Disco" }), []);
  assert.deepEqual(Music.filterMusic(undefined, {}), []);
});

test("statusesFor: los tres estados valen para disco, artista y lista", () => {
  assert.deepEqual(Music._test.statusesFor("Disco"), ["Quiero escuchar", "Escuchando", "Escuchado"]);
  assert.deepEqual(Music._test.statusesFor("Artista"), ["Quiero escuchar", "Escuchando", "Escuchado"]);
  assert.deepEqual(Music._test.statusesFor("Lista"), ["Quiero escuchar", "Escuchando", "Escuchado"]);
});

test("isFinishedStatus: solo 'Escuchado' es terminado", () => {
  assert.equal(Music._test.isFinishedStatus("Escuchado"), true);
  assert.equal(Music._test.isFinishedStatus("Escuchando"), false);
  assert.equal(Music._test.isFinishedStatus("Quiero escuchar"), false);
});

test("musicDates sella createdAt al crear y finishedDate al terminar", () => {
  const today = "2026-12-10";
  const created = Music._test.musicDates({}, "Quiero escuchar", today);
  assert.equal(created.createdAt, today);
  assert.equal(created.finishedDate, "");
  const finished = Music._test.musicDates({ createdAt: "2026-01-05" }, "Escuchado", today);
  assert.equal(finished.createdAt, "2026-01-05");
  assert.equal(finished.finishedDate, today);
  const kept = Music._test.musicDates({ createdAt: "2026-01-05", finishedDate: "2026-03-02" }, "Escuchado", today);
  assert.equal(kept.finishedDate, "2026-03-02");
  const reopened = Music._test.musicDates({ createdAt: "2026-01-05", finishedDate: "2026-03-02" }, "Escuchando", today);
  assert.equal(reopened.createdAt, "2026-01-05");
  assert.equal(reopened.finishedDate, "");
});

test("al crear y al cambiar el estado se sellan createdAt y finishedDate", async () => {
  const src = await readFile(new URL("../music.js", import.meta.url), "utf8");
  assert.match(src, /musicDates\(existing \|\| \{\}, status, todayIso\(\)\)/);
  assert.match(src, /musicDates\(it, status, todayIso\(\)\)/);
  assert.match(src, /finishedDate: dates\.finishedDate/);
});

test("starsText muestra las estrellas y 'Sin valorar' sin valoración", () => {
  assert.equal(Music._test.starsText(5), "★★★★★ (5/5)");
  assert.equal(Music._test.starsText(3), "★★★☆☆ (3/5)");
  assert.equal(Music._test.starsText(""), "Sin valorar");
  assert.equal(Music._test.starsText(0), "Sin valorar");
});

test("isSticker solo acepta pegatinas de la lista del módulo", () => {
  assert.equal(Music._test.isSticker("🎵 Favorita"), true);
  assert.equal(Music._test.isSticker("🔥 En bucle"), true);
  assert.equal(Music._test.isSticker("🎧 Con auriculares"), true);
  assert.equal(Music._test.isSticker(""), false);
  assert.equal(Music._test.isSticker("Pegatina inventada"), false);
  assert.equal(Music._test.STICKERS.length, 8);
});

test("la colección tiene título, artista, tipo, estado, valoración, pegatina y fechas", async () => {
  const src = await readFile(new URL("../music.js", import.meta.url), "utf8");
  for (const field of ["title: title", "artist: artist", "kind: state.draft.kind", "status: status", "rating: rating", "sticker: sticker", "notes: notes", "createdAt: dates.createdAt", "finishedDate: dates.finishedDate"]) {
    assert.ok(src.includes(field), "Falta el campo " + field + " al guardar el elemento");
  }
});

test("el módulo es local: no usa fetch ni confirm() nativo ni menciona Spotify", async () => {
  const src = await readFile(new URL("../music.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /[^.a-zA-Z]confirm\s*\(/);
  assert.match(src, /LOPD/);
  assert.match(src, /api\.confirm/);
  assert.match(src, /no se conecta con Spotify/);
  assert.match(src, /data-music-action=\\"save\\"/);
  assert.match(src, /data-music-edit=/);
  assert.match(src, /data-music-delete=/);
});
