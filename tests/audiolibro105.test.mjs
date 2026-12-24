/* Pruebas del módulo Audiolibro (test.105). Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../audiolibro.js");
const A = globalThis.window.MiDiaAudiolibro;
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const src = await readFile(new URL("../audiolibro.js", import.meta.url), "utf8");

const BOOKS = [
  { id: "b10", title: "tema-10", fileName: "tema-10.pdf", size: 3000, pages: 20, position: { page: 0, chunk: 0 }, addedAt: "2026-01-03T00:00:00Z" },
  { id: "b2", title: "tema-2", fileName: "tema-2.pdf", size: 9000, pages: 10, position: { page: 4, chunk: 1 }, addedAt: "2026-01-01T00:00:00Z" },
  { id: "b1", title: "tema-01", fileName: "tema-01.pdf", size: 1000, pages: 12, position: { page: 11, chunk: 0 }, addedAt: "2026-01-02T00:00:00Z" },
  { id: "bx", title: "Resumen Lengua", fileName: "resumen.pdf", size: 2000, pages: 3, position: { page: 0, chunk: 0 }, addedAt: "2026-01-04T00:00:00Z" }
];

test("expone el contrato de integración", () => {
  assert.equal(A.VERSION, 1);
  assert.equal(typeof A.mount, "function");
  assert.equal(typeof A.chunkText, "function");
});

test("chunkText trocea por frases y párrafos, nunca páginas enteras", () => {
  const page = "Primera frase del tema ficticio. Segunda frase, algo más larga, que sigue aquí. " +
    "Tercera frase para cerrar el párrafo.\n\nNuevo párrafo con otra idea. Y una última frase.";
  const chunks = A.chunkText(page, 90);
  assert.ok(chunks.length >= 3);
  assert.ok(chunks.every((c) => c.length <= 95));
  assert.match(chunks.join(" "), /Primera frase/);
  assert.match(chunks.join(" "), /última frase/);
  assert.deepEqual(A.chunkText(""), []);
  assert.deepEqual(A.chunkText("   \n  "), []);
});

test("chunkText parte una frase larguísima por comas o palabras", () => {
  const long = "palabra ".repeat(80).trim() + ".";
  const chunks = A.chunkText(long, 100);
  assert.ok(chunks.length > 3);
  assert.ok(chunks.every((c) => c.length <= 105));
});

test("orden natural: tema-01, tema-2, tema-10 (pensado para 72 temas)", () => {
  assert.deepEqual(A.sortBooks(BOOKS, "natural").map((b) => b.title),
    ["Resumen Lengua", "tema-01", "tema-2", "tema-10"]);
  assert.deepEqual(A.sortBooks(BOOKS, "size").map((b) => b.id), ["b2", "b10", "bx", "b1"]);
  assert.deepEqual(A.sortBooks(BOOKS, "recent").map((b) => b.id), ["bx", "b10", "b1", "b2"]);
  assert.equal(A.sortBooks(BOOKS, "progress")[0].id, "b1");
  /* No muta la lista original. */
  assert.equal(BOOKS[0].id, "b10");
});

test("búsqueda por nombre sin acentos ni mayúsculas", () => {
  assert.deepEqual(A.filterBooks(BOOKS, "TEMA").map((b) => b.id).sort(), ["b1", "b10", "b2"]);
  assert.deepEqual(A.filterBooks(BOOKS, "tema 10").map((b) => b.id), ["b10"]);
  assert.deepEqual(A.filterBooks(BOOKS, "lengua").map((b) => b.id), ["bx"]);
  assert.equal(A.filterBooks(BOOKS, "").length, 4);
  assert.equal(A.filterBooks(BOOKS, "no-existe").length, 0);
});

test("posición guardada se restaura y se acota al texto actual", () => {
  const pages = ["Frase uno. Frase dos.", "", "Página tres con texto suficiente para leer."];
  assert.deepEqual(A.restorePosition({ position: { page: 0, chunk: 1 } }, pages), { page: 0, chunk: 0 });
  assert.deepEqual(A.restorePosition({ position: { page: 99, chunk: 99 } }, pages), { page: 2, chunk: 0 });
  /* Página guardada sin texto: avanza a la siguiente con texto. */
  assert.deepEqual(A.restorePosition({ position: { page: 1, chunk: 0 } }, pages), { page: 2, chunk: 0 });
  assert.deepEqual(A.restorePosition({}, pages), { page: 0, chunk: 0 });
  assert.deepEqual(A.restorePosition({ position: { page: 3, chunk: 2 } }, []), { page: 0, chunk: 0 });
  assert.equal(A.bookProgress(BOOKS[1]), 50);
});

test("selección de voz: solo es-*, preferida guardada, es-ES por defecto", () => {
  const voices = [
    { name: "Samantha", lang: "en-US", voiceURI: "en1" },
    { name: "Paulina", lang: "es-MX", voiceURI: "mx1" },
    { name: "Mónica", lang: "es-ES", voiceURI: "es1" },
    { name: "Thomas", lang: "fr-FR", voiceURI: "fr1" }
  ];
  assert.deepEqual(A.spanishVoices(voices).map((v) => v.voiceURI), ["mx1", "es1"]);
  assert.equal(A.pickVoice(voices, "").voiceURI, "es1");
  assert.equal(A.pickVoice(voices, "mx1").voiceURI, "mx1");
  /* Voz guardada desaparecida: cae a es-ES, no a otro idioma. */
  assert.equal(A.pickVoice(voices, "ya-no-existe").voiceURI, "es1");
  assert.equal(A.pickVoice([{ name: "Samantha", lang: "en-US" }], ""), null);
  assert.equal(A.pickVoice([], ""), null);
  assert.equal(A.clampRate(1.25), 1.25);
  assert.equal(A.clampRate(7), 1);
});

test("errores declarados en español: PDF protegido, dañado y voz", () => {
  assert.match(A.pdfErrorMessage({ name: "PasswordException" }), /protegido con contraseña/);
  assert.match(A.pdfErrorMessage({ name: "InvalidPDFException" }), /no parece un PDF válido o está dañado/);
  assert.match(A.speechErrorMessage("language-unavailable"), /No hay una voz en español/);
  assert.match(A.speechErrorMessage("lo-que-sea"), /posición está guardada/);
  assert.match(A.validatePdfMeta({ name: "foto.png", type: "image/png", size: 10 }), /no es un PDF/);
  assert.match(A.validatePdfMeta({ name: "tema.pdf", type: "application/pdf", size: 41 * 1024 * 1024 }), /40 MB/);
  assert.equal(A.validatePdfMeta({ name: "tema-01.pdf", type: "application/pdf", size: 1000 }), "");
  assert.equal(A.titleFromFileName("tema-01.pdf"), "tema-01");
});

test("texto de página desde items de PDF.js y detección de escaneado", () => {
  const text = A.pageTextFromItems([
    { str: "La lengua", hasEOL: false }, { str: "castellana", hasEOL: true },
    { str: "es el tema.", hasEOL: true }
  ]);
  assert.equal(text, "La lengua castellana\nes el tema.");
  assert.equal(A.hasReadableText([text.repeat(3)]), true);
  assert.equal(A.hasReadableText(["", "  ", "12"]), false);
});

test("OCR: parseo de páginas y aviso de almacenamiento", () => {
  assert.deepEqual(
    A.parseOcrPages("[Página 1]\nTexto uno\n\n[Página 3]\nTexto tres", 3),
    ["Texto uno", "", "Texto tres"]);
  assert.equal(A.storageWarning({ usage: 500_000_000, quota: 1_000_000_000 }).level, "ok");
  assert.equal(A.storageWarning({ usage: 850_000_000, quota: 1_000_000_000 }).level, "warn");
  assert.equal(A.storageWarning({ usage: 970_000_000, quota: 1_000_000_000 }).level, "critical");
  const unknown = A.storageWarning(null);
  assert.equal(unknown.level, "unknown");
  assert.match(unknown.text, /no informa del espacio/);
  assert.equal(A.formatBytes(1536), "2 KB");
  assert.match(A.formatBytes(2.5 * 1024 * 1024), /2,5 MB/);
});

test("tarjeta en el directorio Ocio y contador 37", () => {
  assert.match(app, /\{id:"audiolibro",name:"Audiolibro",icon:"🎧"/);
  assert.match(app, /id:"leisure"[^\]]*"music","audiolibro","games"/);
  assert.match(app, /35 módulos de los grupos \+ Bóveda y Ajustes = 37 tarjetas/);
  assert.match(app, /case"audiolibro":\{const n=records\("audiobooks"\)/);
  assert.match(app, /audiobooks:\[\]/);
  assert.match(app, /MiDiaAudiolibro\.mount/);
  assert.match(app, /saveEncryptedAttachment\(dataKey,docId,file\)/);
  assert.match(index, /audiolibro\.js\?v=7/);
});

test("privacidad y límites declarados en la UI, sin confirm/prompt nativos ni red", () => {
  assert.match(src, /El PDF no sale de tu dispositivo/);
  assert.match(src, /la voz es la del sistema/);
  assert.match(src, /iOS puede pausar la voz/);
  assert.match(src, /Wake Lock/);
  assert.match(src, /navigator\.storage\.estimate|storage\.estimate/);
  assert.match(src, /＋ Añadir PDF/);
  assert.doesNotMatch(src, /(?<![\w.])confirm\s*\(|(?<![\w.])prompt\s*\(|(?<![\w.])fetch\s*\(|XMLHttpRequest/);
});
