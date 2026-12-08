/* Mi Día 2.0 · OCR local
 * Prioriza un motor Tesseract.js empaquetado en la PWA cuando esté disponible.
 * Como alternativa, utiliza TextDetector solo si el navegador lo implementa.
 * No usa CDN, fetch ni servicios remotos. Nunca envía imágenes fuera del dispositivo.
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
  let activeController = null;

  function availability() {
    if (window.Tesseract && typeof window.Tesseract.createWorker === "function") {
      return { available: true, engine: "Tesseract.js local", note: "Motor OCR empaquetado en esta instalación." };
    }
    if (typeof window.TextDetector === "function" && typeof createImageBitmap === "function") {
      return { available: true, engine: "TextDetector del navegador", note: "Se utilizará el reconocedor integrado del navegador, si está disponible." };
    }
    return { available: false, engine: null, note: "Este navegador no ofrece actualmente un motor OCR local compatible. No se realizará ninguna conexión externa." };
  }

  async function recognize(file, options = {}) {
    const signal = options.signal;
    if (signal?.aborted) throw new DOMException("Reconocimiento cancelado.", "AbortError");
    if (!file || !String(file.type || "").startsWith("image/")) {
      throw new Error("El OCR actual admite fotografías e imágenes. El reconocimiento de PDF se incorporará cuando se integre un renderizador local.");
    }
    if (file.size > 25 * 1024 * 1024) throw new Error("La imagen supera el límite de 25 MB para OCR.");
    const available = availability();
    if (!available.available) throw new Error(available.note);
    let worker = null, aborted = false, bitmap = null;
    const abort = () => {
      aborted = true;
      if (worker) { try { worker.terminate(); } catch (_) {} }
    };
    activeController = abort;
    signal?.addEventListener("abort", abort, { once: true });
    try {
      if (typeof options.onProgress === "function") options.onProgress({ status: "Preparando OCR local", progress: 0 });
      if (window.Tesseract && typeof window.Tesseract.createWorker === "function") {
        const coreFile = supportsSimd() ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-lstm.wasm.js";
        const langPath = absolute(ROOT + "lang").replace(/\/$/, "");
        worker = await window.Tesseract.createWorker("spa", 1, {
          workerPath: absolute(ROOT + "worker.min.js"),
          corePath: absolute(ROOT + "core/" + coreFile),
          langPath, gzip: true, cacheMethod: "write", workerBlobURL: false,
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
        return {
          text: String(result?.data?.text || "").trim(),
          confidence: Number.isFinite(result?.data?.confidence) ? Math.max(0, Math.min(100, result.data.confidence)) : null,
          language: "spa", engine: "Tesseract.js local"
        };
      }
      bitmap = await createImageBitmap(file);
      if (aborted || signal?.aborted) throw new DOMException("Reconocimiento cancelado.", "AbortError");
      if (typeof options.onProgress === "function") options.onProgress({ status: "Reconociendo con el navegador", progress: 0.15 });
      const detections = await new window.TextDetector().detect(bitmap);
      if (aborted || signal?.aborted) throw new DOMException("Reconocimiento cancelado.", "AbortError");
      const blocks = Array.isArray(detections) ? detections : [];
      const text = blocks.map(block => String(block.rawValue || "").trim()).filter(Boolean).join("\n");
      const scores = blocks.map(block => Number(block.confidence)).filter(Number.isFinite);
      return {
        text, confidence: scores.length ? Math.max(0, Math.min(100, scores.reduce((sum, score) => sum + score, 0) / scores.length * (scores.every(score => score <= 1) ? 100 : 1))) : null,
        language: "spa", engine: "TextDetector del navegador"
      };
    } finally {
      signal?.removeEventListener("abort", abort);
      bitmap?.close?.();
      if (worker) { try { await worker.terminate(); } catch (_) {} }
      if (activeWorker === worker) activeWorker = null;
      if (activeController === abort) activeController = null;
    }
  }

  function cancel() {
    if (activeController) { activeController(); activeController = null; }
    if (activeWorker) { try { activeWorker.terminate(); } catch (_) {} activeWorker = null; }
    return true;
  }
  window.MiDiaOCR = Object.freeze({ recognize, cancel, supportsSimd, availability });
})();