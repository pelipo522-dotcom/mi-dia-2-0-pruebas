/* Polish107 · Audiolibro: ¿truncado real o apariencia?
   Reproducción con PDF ficticios generados en /tmp y extraídos con
   el PDF.js empaquetado (vendor/pdfjs, v3.11.174) en Node:
   - Caso (a) una sola línea Tj larga a 12 pt desde x=50 en página
     de 612 pt: el texto se sale del área visible de la página y
     PDF.js entrega el item ya recortado a media palabra (105 de
     114 caracteres, «…sin dato»). Con el mismo texto cabiendo en
     la página (8 pt, x=0 o MediaBox ancho) la extracción es
     completa. Es decir: el recorte era del PDF de prueba (texto
     fuera de la página, invisible en cualquier lector), no de
     pageTextFromItems, chunkText ni de la vista (sin line-clamp).
   - «frase 1 de 1» era correcto para el texto extraído (105
     caracteres < CHUNK_MAX=220, un solo chunk) y el 100 % salía
     de calcular el progreso por página (1 de 1) antes de leer.
   Estos tests fijan que extracción+troceo no pierden texto en los
   casos a-d cuando el texto está dentro de la página, que el
   progreso es por frases leídas y que la vista declara que la
   cita es solo la frase actual. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../audiolibro.js");
const A = globalThis.window.MiDiaAudiolibro;
const src = await readFile(new URL("../audiolibro.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../styles.css", import.meta.url), "utf8");

const norm = (s) => String(s).replace(/\s+/g, " ").trim();
/* Unión de chunks de una página a partir de items tipo PDF.js. */
function unionFromItems(items) {
  return norm(A.chunkText(A.pageTextFromItems(items)).join(" "));
}

const CASO_A =
  "Tema de prueba ficticio. La literatura espanola del Siglo de Oro. " +
  "Esto es un documento de prueba sin datos reales.";

test("(a) línea larga que cabe en la página: 1 frase, sin pérdida", () => {
  /* Así entrega PDF.js el caso (a) cuando el texto cabe en la
     página: un item con las tres frases (114 caracteres). */
  const items = [{ str: CASO_A, hasEOL: false }];
  assert.equal(A.pageTextFromItems(items), CASO_A);
  const chunks = A.chunkText(A.pageTextFromItems(items));
  assert.equal(chunks.length, 1); /* «frase 1 de 1» correcto */
  assert.equal(chunks[0], CASO_A);
  assert.equal(unionFromItems(items), CASO_A);
});

test("(a) si PDF.js ya entrega el item recortado, no se recorta más", () => {
  /* Texto fuera del área visible: PDF.js lo entrega así (105
     caracteres, a media palabra). pageTextFromItems/chunkText lo
     conservan entero; el recorte no es de esta capa. La vista lo
     declara («área visible de cada página», test de abajo). */
  const clipped =
    "Tema de prueba ficticio. La literatura espanola del Siglo de Oro. " +
    "Esto es un documento de prueba sin dato";
  const items = [{ str: clipped, hasEOL: false }];
  assert.equal(A.pageTextFromItems(items), clipped);
  assert.deepEqual(A.chunkText(A.pageTextFromItems(items)), [clipped]);
});

test("(b) varias frases y párrafos: la unión contiene todo el texto", () => {
  /* Items tal como los entregó PDF.js en la reproducción: una
     línea visual por item, hasEOL al final de línea. */
  const items = [
    { str: "Primera frase del tema ficticio. Segunda frase del mismo párrafo.", hasEOL: true },
    { str: "Tercera frase que cierra el primer párrafo de prueba.", hasEOL: true },
    { str: "Nuevo párrafo con otra idea distinta. Y una última frase de cierre.", hasEOL: true },
    { str: "Párrafo final breve.", hasEOL: false }
  ];
  const expected = items.map((i) => i.str).join(" ");
  assert.equal(unionFromItems(items), expected);
  const chunks = A.chunkText(A.pageTextFromItems(items));
  assert.ok(chunks.length >= 4);
  assert.ok(chunks.every((c) => c.length <= 220));
  /* Y con párrafos explícitos en el texto, tampoco se pierde nada. */
  const page = "Primer párrafo ficticio. Con dos frases.\n\nSegundo párrafo ficticio. También con dos frases.";
  assert.equal(norm(A.chunkText(page).join(" ")), norm(page));
  /* Palabra partida con guion a final de línea se recompone. */
  assert.equal(
    A.pageTextFromItems([
      { str: "La litera-", hasEOL: true },
      { str: "tura castellana es el tema.", hasEOL: false }
    ]),
    "La literatura castellana es el tema.");
});

test("(c) varias páginas: cada página íntegra y frases del documento", () => {
  const pagesItems = [
    [{ str: "Página uno del documento ficticio. Contiene dos frases de prueba.", hasEOL: false }],
    [{ str: "Página dos del documento ficticio. También contiene dos frases.", hasEOL: false }],
    [{ str: "Página tres y última del documento ficticio. Cierre del documento de prueba.", hasEOL: false }]
  ];
  const pagesText = pagesItems.map((items) => A.pageTextFromItems(items));
  pagesItems.forEach((items, i) => {
    assert.equal(unionFromItems(items), pagesItems[i][0].str);
  });
  assert.deepEqual(A.chunkStats(pagesText), { total: 3, before: [0, 1, 2] });
  assert.equal(norm(pagesText.flatMap((p) => A.chunkText(p)).join(" ")),
    pagesItems.map((items) => items[0].str).join(" "));
});

const FRASE_LARGA =
  "En este tema ficticio de prueba se estudia con detalle la literatura castellana, " +
  "desde sus orígenes medievales hasta las manifestaciones contemporáneas, pasando por el Renacimiento, " +
  "el Barroco, la Ilustración, el Romanticismo, el Realismo y las vanguardias del siglo veinte, " +
  "con atención a los autores, las obras, los géneros, los movimientos y el contexto histórico de cada etapa, " +
  "sin olvidar nunca el análisis de los textos ni el comentario guiado de los fragmentos seleccionados para el examen.";

test("(d) frase larguísima (>220): se parte sin perder texto", () => {
  assert.ok(FRASE_LARGA.length > 220);
  /* Como texto corrido: trozos <= CHUNK_MAX y unión exacta. */
  const chunks = A.chunkText(FRASE_LARGA);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((c) => c.length <= 220));
  assert.equal(chunks.join(" "), FRASE_LARGA);
  /* Como líneas visuales dentro de la página (items con hasEOL):
     la unión también contiene la frase entera. */
  const lines = [
    "En este tema ficticio de prueba se estudia con detalle la",
    "literatura castellana, desde sus orígenes medievales hasta las",
    "manifestaciones contemporáneas, pasando por el Renacimiento,",
    "el Barroco, la Ilustración, el Romanticismo, el Realismo y las",
    "vanguardias del siglo veinte, con atención a los autores, las",
    "obras, los géneros, los movimientos y el contexto histórico de",
    "cada etapa, sin olvidar nunca el análisis de los textos ni el",
    "comentario guiado de los fragmentos seleccionados para el examen."
  ];
  const items = lines.map((str, i) => ({ str, hasEOL: i < lines.length - 1 }));
  assert.equal(unionFromItems(items), FRASE_LARGA);
});

test("progreso por frases leídas: 1 página no marca 100 % al empezar", () => {
  /* El caso de la comprobación: 1 página, 1 frase, sin leer. */
  assert.equal(A.readingProgress([CASO_A], 0, 0, false), 0);
  assert.equal(A.readingProgress([CASO_A], 0, 0, true), 100);
  const pages = ["Frase uno.", "Frase dos.", "Frase tres."];
  assert.equal(A.readingProgress(pages, 0, 0, false), 0);
  assert.equal(A.readingProgress(pages, 1, 0, false), 33);
  assert.equal(A.readingProgress(pages, 2, 0, false), 67);
  assert.equal(A.readingProgress(pages, 2, 0, true), 100);
  assert.equal(A.readingProgress([], 0, 0, false), 0);
  assert.equal(A.readingProgress([""], 0, 0, false), 0);
});

test("la vista declara extracto, alcance de la frase y área visible", () => {
  assert.match(src, /Frase actual \(extracto de la página; se lee frase a frase\)/);
  assert.match(src, /en esta página/);
  assert.match(src, /en el documento/);
  assert.match(src, /% leído/);
  assert.match(src, /área visible de cada página/);
  /* Ya no se calcula el % del reproductor por página. */
  assert.doesNotMatch(src, /Math\.round\(\(\(state\.page \+ 1\) \/ book\.pages\) \* 100\)/);
  assert.match(src, /progressFromStats\(stats, state\.page, state\.chunk, state\.finished\)/);
});

test("CSS de la frase actual no trunca (sin line-clamp ni ellipsis)", () => {
  const rule = styles.match(/\.audiobook-current\{[^}]*\}/);
  assert.ok(rule, "falta la regla .audiobook-current");
  assert.doesNotMatch(rule[0], /line-clamp|max-height|text-overflow|overflow\s*:\s*hidden|white-space\s*:\s*nowrap/);
});
