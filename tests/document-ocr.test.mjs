import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { File } from "node:buffer";

const source = await readFile(new URL("../document-ocr.js", import.meta.url), "utf8");

function loadOcr({ detector = false, pages = 2, tesseract = true } = {}) {
  const calls = { recognized: 0, terminated: 0, workerSrc: "", renderCount: 0 };
  const window = {};
  if (detector) {
    window.TextDetector = class {
      async detect(bitmap) {
        assert.equal(bitmap.width, 120);
        return [{ rawValue: "Texto nativo", confidence: 0.9 }];
      }
    };
  }
  if (tesseract) {
    window.Tesseract = {
      createWorker: async (language, oem, options) => {
        calls.workerOptions = { language, oem, options };
        return {
          recognize: async input => {
            calls.recognized++;
            return { data: { text: "Página reconocida " + calls.recognized, confidence: 90, words: [{ text: "Factura", confidence: 95, bbox: { x0: 5, y0: 10, x1: 55, y1: 25 } }] } };
          },
          terminate: async () => { calls.terminated++; }
        };
      }
    };
  }
  const pdfDoc = {
    numPages: pages,
    getPage: async number => ({
      getViewport: ({ scale }) => ({ width: 100 * scale, height: 200 * scale }),
      render: ({ canvasContext }) => {
        calls.renderCount++;
        assert.ok(canvasContext);
        return { promise: Promise.resolve() };
      },
      cleanup() { calls.cleaned = (calls.cleaned || 0) + 1; }
    }),
    destroy: async () => { calls.pdfDestroyed = true; }
  };
  window.pdfjsLib = {
    GlobalWorkerOptions: {},
    getDocument: options => {
      calls.pdfOptions = options;
      return { promise: Promise.resolve(pdfDoc), destroy: async () => { calls.pdfTaskDestroyed = true; } };
    }
  };
  const document = {
    baseURI: "https://local.test/mi-dia/",
    createElement(tag) {
      assert.equal(tag, "canvas");
      return {
        width: 0, height: 0,
        getContext: () => ({ fillStyle: "", fillRect() {} })
      };
    }
  };
  vm.runInNewContext(source, {
    window, document, URL, WebAssembly, Uint8Array, DOMException,
    createImageBitmap: async () => ({ width: 120, height: 160, close() {} })
  });
  return { tool: window.MiDiaOCR, calls, window };
}

test("no afirma que haya OCR disponible si faltan motor y API nativa", () => {
  const { tool } = loadOcr({ tesseract: false });
  assert.equal(tool.availability().available, false);
  assert.match(tool.availability().note, /no ofrece actualmente un motor OCR local compatible/);
});

test("usa TextDetector solo como alternativa local cuando el navegador la ofrece", async () => {
  const { tool } = loadOcr({ detector: true, tesseract: false });
  const result = await tool.recognize(new File(["image"], "foto.png", { type: "image/png" }));
  assert.equal(result.text, "Texto nativo");
  assert.equal(result.engine, "TextDetector del navegador");
  assert.equal(result.language, "spa");
});

test("reconoce un PDF página por página con PDF.js y Tesseract locales", async () => {
  const { tool, calls, window } = loadOcr({ pages: 2 });
  const result = await tool.recognize(new File(["pdf"], "factura.pdf", { type: "application/pdf" }));
  assert.deepEqual(result.text.split("\n"), ["[Página 1]", "Página reconocida 1", "", "[Página 2]", "Página reconocida 2"]);
  assert.equal(result.pages, 2);
  assert.equal(result.confidence, 90);
  assert.equal(result.engine, "Tesseract.js local");
  assert.equal(result.pageLayouts[0].words[0].text, "Factura");
  assert.equal(result.pageLayouts[0].words[0].bbox.x1, 55);
  assert.equal(calls.renderCount, 2);
  assert.equal(calls.recognized, 2);
  assert.equal(calls.terminated, 1);
  assert.equal(calls.cleaned, 2);
  assert.equal(calls.pdfDestroyed, true);
  assert.equal(window.pdfjsLib.GlobalWorkerOptions.workerSrc, "https://local.test/mi-dia/vendor/pdfjs/pdf.worker.min.js");
  assert.equal(calls.pdfOptions.isEvalSupported, false);
});

test("rechaza PDF con más de 30 páginas antes de renderizar", async () => {
  const { tool, calls } = loadOcr({ pages: 31 });
  await assert.rejects(
    tool.recognize(new File(["pdf"], "lote.pdf", { type: "application/pdf" })),
    /límite de OCR por operación es de 30/
  );
  assert.equal(calls.renderCount, 0);
});

test("rechaza PDF cuando el renderizador local no está instalado", async () => {
  const { tool } = loadOcr();
  const noPdf = loadOcr({ tesseract: true });
  noPdf.window.pdfjsLib = null;
  await assert.rejects(
    noPdf.tool.recognize(new File(["pdf"], "archivo.pdf", { type: "application/pdf" })),
    /lector PDF local no está disponible/
  );
});

test("rechaza archivos incompatibles y el adaptador no usa red ni CDN", async () => {
  const { tool } = loadOcr();
  await assert.rejects(tool.recognize(new File(["x"], "nota.txt", { type: "text/plain" })), /Selecciona una fotografía/);
  assert.equal(source.includes("fetch("), false);
  assert.equal(source.includes("XMLHttpRequest"), false);
  assert.equal(source.includes("https://"), false);
  assert.equal(source.includes("http://"), false);
});
