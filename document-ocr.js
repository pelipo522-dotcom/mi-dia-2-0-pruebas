/* Mi Día 2.0 · OCR local basado en Tesseract.js + WebAssembly.
 * Solo usa recursos empaquetados en el mismo origen. Nunca envía imágenes a una API.
 */
(() => {
  "use strict";
  const ROOT = "./vendor/ocr/";
  const SIMD_TEST = Uint8Array.from([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,11]);
  const supportsSimd = () => {
    try { return typeof WebAssembly === "object" && WebAssembly.validate(SIMD_TEST); }
    catch (_) { return false; }
  };
  const absolute = path => new URL(path, document.baseURI).href;
  let activeWorker = null;

  async function recognize(file, options = {}) {
    const signal = options.signal;
    if (signal?.aborted) throw new DOMException("Reconocimiento cancelado.", "AbortError");
    if (!file || !String(file.type || "").startsWith("image/")) {
      throw new Error("El OCR local admite fotografías e imágenes. Para PDF se incorporará el renderizado local de páginas.");
    }
    if (file.size > 25 * 1024 * 1024) throw new Error("La imagen supera el límite de 25 MB para OCR.");
    if (!window.Tesseract || typeof window.Tesseract.createWorker !== "function") {
      throw new Error("El motor OCR local no está disponible. Comprueba que la PWA haya terminado de actualizarse y vuelve a intentarlo.");
    }
    const coreFile = supportsSimd() ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-lstm.wasm.js";
    const langPath = absolute(ROOT + "lang").replace(/\/$/, "");
    let worker = null, aborted = false;
    const abort = () => {
      aborted = true;
      if (worker) { try { worker.terminate(); } catch (_) {} }
    };
    signal?.addEventListener("abort", abort, { once: true });
    try {
      if (typeof options.onProgress === "function") options.onProgress({ status: "Preparando motor OCR local", progress: 0 });
      worker = await window.Tesseract.createWorker("spa", 1, {
        workerPath: absolute(ROOT + "worker.min.js"),
        corePath: absolute(ROOT + "core/" + coreFile),
        langPath,
        gzip: true,
        cacheMethod: "write",
        workerBlobURL: false,
        logger: message => {
          if (typeof options.onProgress === "function") options.onProgress({
            status: String(message.status || "Reconociendo texto"),
            progress: Number.isFinite(message.progress) ? message.progress : 0
          });
        }
      });
      activeWorker = worker;
      if (aborted || signal?.aborted) throw new DOMException("Reconocimiento cancelado.", "AbortError");
      const result = await worker.recognize(file);
      if (aborted || signal?.aborted) throw new DOMException("Reconocimiento cancelado.", "AbortError");
      const text = String(result?.data?.text || "").trim();
      return {
        text,
        confidence: Number.isFinite(result?.data?.confidence) ? Math.max(0, Math.min(100, result.data.confidence)) : null,
        language: "spa",
        engine: "Tesseract.js 7 · WebAssembly local"
      };
    } finally {
      signal?.removeEventListener("abort", abort);
      if (worker) {
        try { await worker.terminate(); } catch (_) {}
      }
      if (activeWorker === worker) activeWorker = null;
    }
  }

  function cancel() {
    if (!activeWorker) return false;
    try { activeWorker.terminate(); } catch (_) {}
    activeWorker = null;
    return true;
  }

  window.MiDiaOCR = Object.freeze({ recognize, cancel, supportsSimd });
})();