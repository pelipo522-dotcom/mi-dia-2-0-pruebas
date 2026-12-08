/* Mi Día 2.0 · OCR local para imágenes y PDF
 * Tesseract.js + PDF.js se empaquetan en la publicación y se sirven desde el mismo origen.
 * TextDetector solo se usa como alternativa si el navegador lo implementa.
 * No usa CDN, fetch ni servicios remotos. Nunca envía documentos fuera del dispositivo.
 */
(() => {
  "use strict";
  const OCR_ROOT = "./vendor/ocr/";
  const PDF_WORKER = "./vendor/pdfjs/pdf.worker.min.js";
  const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
  const MAX_PDF_BYTES = 60 * 1024 * 1024;
  const MAX_PDF_PAGES = 30;
  const MAX_RENDER_PIXELS = 5_000_000;
  const SIMD_TEST = Uint8Array.from([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,11]);
  const supportsSimd = () => {
    try { return typeof WebAssembly === "object" && WebAssembly.validate(SIMD_TEST); }
    catch (_) { return false; }
  };
  const absolute = path => new URL(path, document.baseURI).href;
  let activeWorker = null;
  let activeController = null;
  let activePdfTask = null;
  let activePdfDocument = null;

  function isPdf(file) {
    return file?.type === "application/pdf" || /\.pdf$/i.test(file?.name || "");
  }
  function extractWords(result) {
    return (Array.isArray(result?.data?.words) ? result.data.words : []).map(word => ({
      text: String(word?.text || "").trim(),
      bbox: { x0: Number(word?.bbox?.x0), y0: Number(word?.bbox?.y0), x1: Number(word?.bbox?.x1), y1: Number(word?.bbox?.y1) },
      confidence: Number.isFinite(word?.confidence) ? word.confidence : null
    })).filter(word => word.text && Object.values(word.bbox).every(Number.isFinite) && word.bbox.x1 > word.bbox.x0 && word.bbox.y1 > word.bbox.y0 && (word.confidence === null || word.confidence >= 10));
  }

  function availability(file) {
    const pdf = isPdf(file);
    const hasTesseract = !!(window.Tesseract && typeof window.Tesseract.createWorker === "function");
    const hasNative = typeof window.TextDetector === "function" && typeof createImageBitmap === "function";
    if (pdf && (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== "function")) {
      return { available: false, engine: null, note: "El lector PDF local no está disponible en esta instalación. No se realizará ninguna conexión externa." };
    }
    if (hasTesseract) return { available: true, engine: "Tesseract.js local", note: "OCR español local. Los recursos se sirven desde la propia aplicación." };
    if (hasNative && !pdf) return { available: true, engine: "TextDetector del navegador", note: "Se utilizará el reconocedor integrado del navegador, si está disponible." };
    return { available: false, engine: null, note: "Este navegador no ofrece actualmente un motor OCR local compatible. No se realizará ninguna conexión externa." };
  }

  async function createLocalWorker(options) {
    const coreFile = supportsSimd() ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-lstm.wasm.js";
    const langPath = absolute(OCR_ROOT + "lang").replace(/\/$/, "");
    return window.Tesseract.createWorker("spa", 1, {
      workerPath: absolute(OCR_ROOT + "worker.min.js"),
      corePath: absolute(OCR_ROOT + "core/" + coreFile),
      langPath, gzip: true, cacheMethod: "write", workerBlobURL: false,
      logger: message => {
        if (typeof options.onProgress === "function") options.onProgress({
          status: String(message.status || "Reconociendo texto"),
          progress: Number.isFinite(message.progress) ? message.progress : 0
        });
      }
    });
  }

  async function renderPdfPages(file, onPage) {
    if (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== "function") {
      throw new Error("El lector PDF local no está instalado. Actualiza la aplicación cuando tengas conexión.");
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (window.pdfjsLib.GlobalWorkerOptions) window.pdfjsLib.GlobalWorkerOptions.workerSrc = absolute(PDF_WORKER);
    activePdfTask = window.pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true });
    try {
      activePdfDocument = await activePdfTask.promise;
      const total = activePdfDocument.numPages;
      if (!Number.isInteger(total) || total < 1) throw new Error("El PDF no contiene páginas legibles.");
      if (total > MAX_PDF_PAGES) throw new Error("El PDF contiene " + total + " páginas. El límite de OCR por operación es de " + MAX_PDF_PAGES + ".");
      for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
        const page = await activePdfDocument.getPage(pageNumber);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2, 2400 / Math.max(base.width, base.height), Math.sqrt(MAX_RENDER_PIXELS / (base.width * base.height)));
        const viewport = page.getViewport({ scale: Math.max(.5, scale) });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
        if (!context) throw new Error("No se pudo preparar la página " + pageNumber + " del PDF.");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: context, viewport }).promise;
        await onPage(canvas, pageNumber, total);
        page.cleanup?.();
        canvas.width = 0;
        canvas.height = 0;
      }
      return total;
    } catch (error) {
      if (error?.name === "PasswordException") throw new Error("El PDF está protegido con contraseña. Desbloquéalo primero y vuelve a importarlo.");
      throw error;
    } finally {
      try { await activePdfDocument?.destroy?.(); } catch (_) {}
      activePdfDocument = null;
      activePdfTask = null;
    }
  }

  async function recognize(file, options = {}) {
    const signal = options.signal;
    if (signal?.aborted) throw new DOMException("Reconocimiento cancelado.", "AbortError");
    const pdf = isPdf(file);
    if (!file || (!pdf && !String(file.type || "").startsWith("image/"))) {
      throw new Error("Selecciona una fotografía, imagen o documento PDF.");
    }
    if (file.size > (pdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES)) {
      throw new Error(pdf ? "El PDF supera el límite de 60 MB para OCR." : "La imagen supera el límite de 25 MB para OCR.");
    }
    const available = availability(file);
    if (!available.available) throw new Error(available.note);
    let worker = null, aborted = false, bitmap = null;
    const abort = () => {
      aborted = true;
      if (worker) { try { worker.terminate(); } catch (_) {} }
      try { activePdfTask?.destroy?.(); } catch (_) {}
      try { activePdfDocument?.destroy?.(); } catch (_) {}
    };
    activeController = abort;
    signal?.addEventListener("abort", abort, { once: true });
    const checkCancelled = () => {
      if (aborted || signal?.aborted) throw new DOMException("Reconocimiento cancelado.", "AbortError");
    };
    const notify = (status, progress) => {
      if (typeof options.onProgress === "function") options.onProgress({ status, progress });
    };
    try {
      notify("Preparando OCR local", 0);
      if (window.Tesseract && typeof window.Tesseract.createWorker === "function") {
        worker = await createLocalWorker(options);
        activeWorker = worker;
        checkCancelled();
        let text = "", confidenceSum = 0, confidenceCount = 0, pagesDone = 0, totalPages = 1, imageWords = [], pageLayouts = [];
        const processCanvas = async (input, pageNumber, total) => {
          checkCancelled();
          totalPages = total;
          notify(pdf ? "Reconociendo página " + pageNumber + " de " + total : "Reconociendo imagen", (pageNumber - 1) / total);
          const result = await worker.recognize(input);
          checkCancelled();
          const pageText = String(result?.data?.text || "").trim();
          const words = extractWords(result);
          pageLayouts.push({ page: pageNumber, words });
          if (!pdf) imageWords = words;
          if (pageText) text += (text ? "\n\n" : "") + (pdf ? "[Página " + pageNumber + "]\n" : "") + pageText;
          if (Number.isFinite(result?.data?.confidence)) {
            confidenceSum += result.data.confidence;
            confidenceCount++;
          }
          pagesDone++;
          notify(pdf ? "Página " + pagesDone + " de " + totalPages + " reconocida" : "Reconocimiento completado", pagesDone / totalPages);
        };
        if (pdf) {
          await renderPdfPages(file, processCanvas);
        } else {
          const result = await worker.recognize(file);
          checkCancelled();
          text = String(result?.data?.text || "").trim();
          imageWords = extractWords(result);
          if (Number.isFinite(result?.data?.confidence)) { confidenceSum = result.data.confidence; confidenceCount = 1; }
        }
        checkCancelled();
        return {
          text, confidence: confidenceCount ? Math.max(0, Math.min(100, confidenceSum / confidenceCount)) : null,
          language: "spa", engine: "Tesseract.js local", pages: pdf ? pagesDone : 1,
          words: pdf ? [] : imageWords, pageLayouts: pdf ? pageLayouts : []
        };
      }

      if (pdf) throw new Error("Para reconocer PDF se necesita el motor OCR español local, que no está disponible.");
      bitmap = await createImageBitmap(file);
      checkCancelled();
      notify("Reconociendo con el navegador", .15);
      const detections = await new window.TextDetector().detect(bitmap);
      checkCancelled();
      const blocks = Array.isArray(detections) ? detections : [];
      const text = blocks.map(block => String(block.rawValue || "").trim()).filter(Boolean).join("\n");
      const scores = blocks.map(block => Number(block.confidence)).filter(Number.isFinite);
      return {
        text, confidence: scores.length ? Math.max(0, Math.min(100, scores.reduce((sum, score) => sum + score, 0) / scores.length * (scores.every(score => score <= 1) ? 100 : 1))) : null,
        language: "spa", engine: "TextDetector del navegador", pages: 1
      };
    } finally {
      signal?.removeEventListener("abort", abort);
      bitmap?.close?.();
      if (worker) { try { await worker.terminate(); } catch (_) {} }
      if (activeWorker === worker) activeWorker = null;
      if (activeController === abort) activeController = null;
      try { activePdfTask?.destroy?.(); } catch (_) {}
      try { activePdfDocument?.destroy?.(); } catch (_) {}
      activePdfTask = null;
      activePdfDocument = null;
    }
  }

  function cancel() {
    if (activeController) { activeController(); activeController = null; }
    if (activeWorker) { try { activeWorker.terminate(); } catch (_) {} activeWorker = null; }
    return true;
  }
  window.MiDiaOCR = Object.freeze({ recognize, cancel, supportsSimd, availability, maxPdfPages: MAX_PDF_PAGES });
})();