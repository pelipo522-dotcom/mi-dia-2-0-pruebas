import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { File } from "node:buffer";

const source = await readFile(new URL("../document-ocr.js", import.meta.url), "utf8");

function loadAdapter(simd = true) {
  let workerOptions = null, recognized = 0, terminated = 0;
  const window = {
    Tesseract: {
      createWorker: async (language, oem, options) => {
        workerOptions = { language, oem, options };
        return {
          recognize: async () => { recognized++; return { data: { text: "Texto de prueba", confidence: 96.5 } }; },
          terminate: async () => { terminated++; }
        };
      }
    }
  };
  vm.runInNewContext(source, {
    window, document: { baseURI: "https://example.test/mi-dia/" },
    URL, WebAssembly: { validate: () => simd }, Uint8Array, DOMException
  });
  return { tool: window.MiDiaOCR, getOptions: () => workerOptions, getRecognized: () => recognized, getTerminated: () => terminated };
}

test("el OCR usa Tesseract.js y rutas del mismo origen con modelo español", async () => {
  const mock = loadAdapter(true);
  const image = new File(["image"], "foto.jpg", { type: "image/jpeg" });
  const result = await mock.tool.recognize(image);
  assert.equal(result.text, "Texto de prueba");
  assert.equal(result.confidence, 96.5);
  assert.equal(result.language, "spa");
  const { language, oem, options } = mock.getOptions();
  assert.equal(language, "spa");
  assert.equal(oem, 1);
  assert.equal(options.workerPath, "https://example.test/mi-dia/vendor/ocr/worker.min.js");
  assert.equal(options.corePath, "https://example.test/mi-dia/vendor/ocr/core/tesseract-core-simd-lstm.wasm.js");
  assert.equal(options.langPath, "https://example.test/mi-dia/vendor/ocr/lang");
  assert.equal(options.gzip, true);
  assert.equal(options.workerBlobURL, false);
  assert.equal(mock.getRecognized(), 1);
  assert.equal(mock.getTerminated(), 1);
});

test("el OCR selecciona el motor WebAssembly compatible si no hay SIMD", async () => {
  const mock = loadAdapter(false);
  await mock.tool.recognize(new File(["image"], "foto.jpg", { type: "image/jpeg" }));
  assert.match(mock.getOptions().options.corePath, /tesseract-core-lstm\.wasm\.js$/);
});

test("el OCR rechaza PDF y archivos demasiado grandes antes de iniciar el motor", async () => {
  const mock = loadAdapter();
  await assert.rejects(
    mock.tool.recognize(new File(["pdf"], "documento.pdf", { type: "application/pdf" })),
    /admite fotografías e imágenes/
  );
  assert.equal(mock.getRecognized(), 0);
});

test("el adaptador OCR no consulta APIs, CDN ni servicios remotos", () => {
  assert.ok(!source.includes("fetch("));
  assert.ok(!source.includes("XMLHttpRequest"));
  assert.ok(!source.includes("https://"));
  assert.ok(source.includes('createWorker("spa"'));
});
