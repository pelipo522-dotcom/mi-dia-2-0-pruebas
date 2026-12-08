import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { Blob, File } from "node:buffer";
import { TextEncoder } from "node:util";

const source = await readFile(new URL("../document-pdf.js", import.meta.url), "utf8");

function loadPdfTool() {
  const document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      return {
        width: 0,
        height: 0,
        getContext() {
          return { fillRect() {}, drawImage() {}, set fillStyle(value) {} };
        },
        toBlob(callback) {
          callback(new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" }));
        }
      };
    }
  };
  const window = { MiDiaOCR: { recognize: async () => ({ words: [{ text: "Factura", bbox: { x0: 10, y0: 20, x1: 100, y1: 50 }, confidence: 96 }] }) } };
  vm.runInNewContext(source, {
    window, document, TextEncoder, Uint8Array, Blob, File,
    createImageBitmap: async () => ({ width: 1200, height: 1600, close() {} }),
    URL, console
  });
  return window.MiDiaPDF;
}

test("crea un PDF A4 multipágina íntegramente en local", async () => {
  const tool = loadPdfTool();
  const files = [
    new File(["page-one"], "pagina-uno.png", { type: "image/png" }),
    new File(["page-two"], "pagina-dos.jpeg", { type: "image/jpeg" })
  ];
  const pdf = await tool.build(files);
  assert.equal(pdf.type, "application/pdf");
  assert.match(pdf.name, /multipagina\.pdf$/);
  const bytes = new Uint8Array(await pdf.arrayBuffer());
  const text = new TextDecoder("latin1").decode(bytes);
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.match(text, /\/Type \/Pages \/Count 2/);
  assert.equal((text.match(/\/Type \/Page\b/g) || []).length, 2);
  assert.match(text, /startxref\n\d+\n%%EOF$/);
});

test("rechaza tipos de archivo que no sean imágenes y limita las páginas", async () => {
  const tool = loadPdfTool();
  await assert.rejects(
    tool.build([new File(["not-image"], "nota.txt", { type: "text/plain" })]),
    /no es una imagen compatible/
  );
  const tooMany = Array.from({ length: 31 }, (_, i) =>
    new File(["x"], "pagina-" + i + ".jpg", { type: "image/jpeg" })
  );
  await assert.rejects(tool.build(tooMany), /hasta 30 páginas/);
});

test("el generador no inicia peticiones ni depende de servicios externos", () => {
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|https?:\/\//);
});

test("añade una capa de texto OCR invisible y buscable cuando se solicita", async () => {
  const tool = loadPdfTool();
  const file = new File(["page"], "factura.png", { type: "image/png" });
  const pdf = await tool.build([file], null, { searchable: true });
  const bytes = new Uint8Array(await pdf.arrayBuffer());
  const text = new TextDecoder("latin1").decode(bytes);
  assert.match(text, /\/Font << \/F1 3 0 R >>/);
  assert.match(text, /3 Tr/);
  assert.match(text, /<46616374757261> Tj/);
});

test("el generador limita las imágenes al máximo que puede guardar el almacenamiento cifrado", async () => {
  const tool = loadPdfTool();
  const oversized = { name: "imagen-grande.png", type: "image/png", size: 40 * 1024 * 1024 + 1 };
  await assert.rejects(tool.build([oversized]), /límite conjunto de 40 MB/);
  assert.match(source, /MAX_OUTPUT_BYTES = 40 \* 1024 \* 1024/);
  assert.match(source, /blob\.size > MAX_OUTPUT_BYTES/);
});
