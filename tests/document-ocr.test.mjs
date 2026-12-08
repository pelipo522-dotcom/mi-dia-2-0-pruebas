import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { File } from "node:buffer";

const source = await readFile(new URL("../document-ocr.js", import.meta.url), "utf8");

function loadOcr(withDetector = false) {
  const window = {};
  if (withDetector) {
    window.TextDetector = class {
      async detect(bitmap) {
        assert.equal(bitmap.width, 120);
        return [
          { rawValue: "Documento de prueba", confidence: 0.94 },
          { rawValue: "Número 12345", confidence: 0.86 }
        ];
      }
    };
  }
  const document = { baseURI: "https://local.test/" };
  vm.runInNewContext(source, {
    window, document, URL, WebAssembly, Uint8Array, DOMException,
    createImageBitmap: async () => ({ width: 120, height: 160, close() {} })
  });
  return window.MiDiaOCR;
}

test("no afirma que haya OCR disponible si faltan motor y API nativa", () => {
  const ocr = loadOcr();
  assert.equal(ocr.availability().available, false);
  assert.match(ocr.availability().note, /no ofrece actualmente un motor OCR local compatible/);
});

test("usa TextDetector solo como alternativa local cuando el navegador la ofrece", async () => {
  const ocr = loadOcr(true);
  assert.equal(ocr.availability().available, true);
  const result = await ocr.recognize(new File(["image"], "foto.png", { type: "image/png" }));
  assert.equal(result.text, "Documento de prueba\nNúmero 12345");
  assert.equal(result.language, "spa");
  assert.equal(result.engine, "TextDetector del navegador");
  assert.ok(result.confidence > 80 && result.confidence < 95);
});

test("rechaza PDF hasta que exista un renderizador local de páginas", async () => {
  const ocr = loadOcr(true);
  await assert.rejects(
    ocr.recognize(new File(["pdf"], "archivo.pdf", { type: "application/pdf" })),
    /admite fotografías e imágenes/
  );
});

test("el adaptador no usa red ni CDN", () => {
  assert.equal(source.includes("fetch("), false);
  assert.equal(source.includes("XMLHttpRequest"), false);
  assert.equal(source.includes("https://"), false);
  assert.equal(source.includes("http://"), false);
});


test("prioriza Tesseract.js y los recursos WebAssembly empaquetados en el mismo origen",async()=>{
  let captured=null,terminated=0;
  const window={Tesseract:{createWorker:async(language,oem,options)=>{
    captured={language,oem,options};
    return {recognize:async()=>({data:{text:"Factura 2026",confidence:98}}),terminate:async()=>{terminated++}};
  }}};
  vm.runInNewContext(source,{
    window,document:{baseURI:"https://local.test/mi-dia/"},URL,
    WebAssembly:{validate:()=>true},Uint8Array,DOMException
  });
  const result=await window.MiDiaOCR.recognize(new File(["image"],"factura.jpg",{type:"image/jpeg"}));
  assert.equal(result.text,"Factura 2026");
  assert.equal(result.engine,"Tesseract.js local");
  assert.equal(captured.language,"spa");
  assert.equal(captured.oem,1);
  assert.equal(captured.options.workerPath,"https://local.test/mi-dia/vendor/ocr/worker.min.js");
  assert.equal(captured.options.corePath,"https://local.test/mi-dia/vendor/ocr/core/tesseract-core-simd-lstm.wasm.js");
  assert.equal(captured.options.langPath,"https://local.test/mi-dia/vendor/ocr/lang");
  assert.equal(captured.options.workerBlobURL,false);
  assert.equal(terminated,1);
});
