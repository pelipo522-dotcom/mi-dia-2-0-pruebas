/* Mi Día 2.0 · Generador local de PDF multipágina
 * Convierte imágenes en páginas A4 y construye el PDF sin dependencias ni red.
 * Puede añadir una capa OCR invisible para que el PDF sea buscable y seleccionable.
 * Los datos permanecen en memoria hasta que la aplicación los cifra en IndexedDB.
 */
(() => {
  "use strict";
  const MAX_PAGES = 30, MAX_TOTAL_BYTES = 40 * 1024 * 1024, MAX_OUTPUT_BYTES = 40 * 1024 * 1024, MAX_PIXELS = 18_000_000;
  const MAX_WIDTH = 2200, MAX_HEIGHT = 3100, A4_WIDTH = 595.28, A4_HEIGHT = 841.89;
  const encoder = new TextEncoder(), ascii = value => encoder.encode(value);
  const concat = parts => {
    const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) { output.set(part, offset); offset += part.length; }
    return output;
  };
  const safeName = value => String(value || "documento").replace(/\.[^.]+$/, "")
    .replace(/[\\/:*?"<>|]/g, "-").trim().slice(0, 70) || "documento";
  const CP1252 = new Map([[0x20ac,0x80],[0x201a,0x82],[0x0192,0x83],[0x201e,0x84],[0x2026,0x85],[0x2020,0x86],[0x2021,0x87],[0x02c6,0x88],[0x2030,0x89],[0x0160,0x8a],[0x2039,0x8b],[0x0152,0x8c],[0x017d,0x8e],[0x2018,0x91],[0x2019,0x92],[0x201c,0x93],[0x201d,0x94],[0x2022,0x95],[0x2013,0x96],[0x2014,0x97],[0x02dc,0x98],[0x2122,0x99],[0x0161,0x9a],[0x203a,0x9b],[0x0153,0x9c],[0x017e,0x9e],[0x0178,0x9f]]);
  function pdfHex(value) {
    let result = "";
    for (const char of String(value || "")) {
      const code = char.codePointAt(0);
      const byte = code >= 32 && code <= 126 || code >= 160 && code <= 255 ? code : CP1252.get(code) ?? 63;
      result += byte.toString(16).padStart(2, "0");
    }
    return "<" + result.toUpperCase() + ">";
  }
  async function decodeImage(file) {
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(file);
        return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close?.() };
      } catch (_) { /* Safari puede necesitar el fallback HTMLImageElement. */ }
    }
    if (typeof Image !== "function" || !URL?.createObjectURL) throw new Error("Este navegador no puede abrir una de las imágenes seleccionadas.");
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("No se pudo abrir " + file.name + "."));
        element.src = url;
      });
      return { source: image, width: image.naturalWidth || image.width, height: image.naturalHeight || image.height, close: () => URL.revokeObjectURL(url) };
    } catch (error) { URL.revokeObjectURL(url); throw error; }
  }
  async function imageAsJpeg(file) {
    const decoded = await decodeImage(file);
    try {
      const { width, height } = decoded;
      if (!width || !height || width * height > MAX_PIXELS) throw new Error("La imagen " + file.name + " tiene una resolución excesiva. Redúcela e inténtalo de nuevo.");
      const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("No se pudo preparar una página del PDF.");
      context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve, reject) => canvas.toBlob(
        value => value ? resolve(value) : reject(new Error("No se pudo convertir " + file.name + " a una página PDF.")),
        "image/jpeg", 0.88
      ));
      return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
    } finally { decoded.close(); }
  }
  function makeTextLayer(page, x, y, width, height) {
    const words = Array.isArray(page.words) ? page.words : [];
    if (!words.length) return "";
    const scale = Math.min(A4_WIDTH / page.width, A4_HEIGHT / page.height);
    const imageWidth = page.width * scale, imageHeight = page.height * scale;
    const left = (A4_WIDTH - imageWidth) / 2, bottom = (A4_HEIGHT - imageHeight) / 2;
    const commands = ["BT", "/F1 8 Tf", "3 Tr"];
    for (const word of words) {
      const text = String(word?.text || "").trim(), box = word?.bbox;
      if (!text || !box || ![box.x0,box.y0,box.x1,box.y1].every(Number.isFinite)) continue;
      const x0 = left + Math.max(0, box.x0 / page.width) * imageWidth;
      const y0 = A4_HEIGHT - bottom - Math.min(page.height, box.y1) / page.height * imageHeight;
      const fontSize = Math.max(3, Math.min(36, (box.y1 - box.y0) / page.height * imageHeight * .88));
      commands.push("/F1 " + fontSize.toFixed(2) + " Tf");
      commands.push("1 0 0 1 " + x0.toFixed(2) + " " + y0.toFixed(2) + " Tm " + pdfHex(text) + " Tj");
    }
    commands.push("ET");
    return commands.join("\n") + "\n";
  }
  function makePdf(pages) {
    if (!Array.isArray(pages) || !pages.length || pages.length > MAX_PAGES) throw new Error("El PDF debe contener entre 1 y " + MAX_PAGES + " páginas.");
    const objects = [], add = value => { objects.push(typeof value === "string" ? ascii(value) : value); return objects.length; };
    add("<< /Type /Catalog /Pages 2 0 R >>");
    add("<< /Type /Pages /Count " + pages.length + " /Kids [" + pages.map((_, i) => (4 + i * 3) + " 0 R").join(" ") + "] >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    pages.forEach(page => {
      const pageNumber = 4 + (objects.length - 3), imageNumber = pageNumber + 1, contentNumber = pageNumber + 2;
      const scale = Math.min(A4_WIDTH / page.width, A4_HEIGHT / page.height), width = page.width * scale, height = page.height * scale;
      const x = (A4_WIDTH - width) / 2, y = (A4_HEIGHT - height) / 2;
      const imageCommands = "q\n" + width.toFixed(3) + " 0 0 " + height.toFixed(3) + " " + x.toFixed(3) + " " + y.toFixed(3) + " cm\n/Im0 Do\nQ\n";
      const stream = ascii(imageCommands + makeTextLayer(page, x, y, width, height));
      add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + A4_WIDTH + " " + A4_HEIGHT + "] /Resources << /XObject << /Im0 " + imageNumber + " 0 R >> /Font << /F1 3 0 R >> >> /Contents " + contentNumber + " 0 R >>");
      add(concat([ascii("<< /Type /XObject /Subtype /Image /Width " + page.width + " /Height " + page.height +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + page.bytes.length + " >>\nstream\n"), page.bytes, ascii("\nendstream")]));
      add(concat([ascii("<< /Length " + stream.length + " >>\nstream\n"), stream, ascii("endstream")]));
    });
    const chunks = [ascii("%PDF-1.4\n% MiDia20\n")], offsets = [0];
    let position = chunks[0].length;
    objects.forEach((body, index) => {
      offsets.push(position);
      const wrapped = concat([ascii((index + 1) + " 0 obj\n"), body, ascii("\nendobj\n")]);
      chunks.push(wrapped); position += wrapped.length;
    });
    const xrefOffset = position;
    let xref = "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
    for (let i = 1; i < offsets.length; i++) xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
    xref += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF";
    chunks.push(ascii(xref));
    return new Blob(chunks, { type: "application/pdf" });
  }
  async function build(files, onProgress, options = {}) {
    const selected = Array.from(files || []);
    if (!selected.length) throw new Error("Selecciona al menos una imagen.");
    if (selected.length > MAX_PAGES) throw new Error("Puedes crear un PDF de hasta " + MAX_PAGES + " páginas cada vez.");
    if (selected.reduce((sum, file) => sum + Number(file.size || 0), 0) > MAX_TOTAL_BYTES) throw new Error("Las imágenes superan el límite conjunto de 40 MB para preparar un PDF que pueda guardarse de forma segura.");
    const pages = [], searchable = options.searchable === true;
    if (searchable && (!window.MiDiaOCR || typeof window.MiDiaOCR.recognize !== "function")) throw new Error("El OCR local no está disponible. Desmarca la opción de PDF buscable o actualiza la aplicación.");
    for (let index = 0; index < selected.length; index++) {
      const file = selected[index];
      if (!file.type?.startsWith("image/")) throw new Error(file.name + " no es una imagen compatible.");
      if (typeof onProgress === "function") onProgress(index + 1, selected.length, file.name, searchable ? "Preparando imagen y OCR local" : "Preparando imagen");
      const page = await imageAsJpeg(file);
      if (searchable) {
        if (typeof onProgress === "function") onProgress(index + 1, selected.length, file.name, "Reconociendo texto local · página " + (index + 1));
        const result = await window.MiDiaOCR.recognize(new Blob([page.bytes], { type: "image/jpeg" }));
        page.words = Array.isArray(result.words) ? result.words : [];
      }
      pages.push(page);
    }
    const blob = makePdf(pages);
    if (blob.size > MAX_OUTPUT_BYTES) throw new Error("El PDF resultante supera el límite de 40 MB para archivos adjuntos. Reduce la resolución o el número de imágenes.");
    return new File([blob], safeName(selected[0].name) + (selected.length > 1 ? "-multipagina" : "") + ".pdf", { type: "application/pdf", lastModified: Date.now() });
  }
  function open(files) {
    const selected = Array.from(files || []);
    if (!selected.length) return Promise.resolve(null);
    if (selected.length > MAX_PAGES) return Promise.reject(new Error("Puedes seleccionar hasta " + MAX_PAGES + " páginas."));
    return new Promise(resolve => {
      let settled = false;
      const finish = value => { if (settled) return; settled = true; overlay.remove(); resolve(value); };
      const overlay = document.createElement("div");
      overlay.className = "md-pdf-overlay";
      overlay.innerHTML = '<section class="md-pdf-panel" role="dialog" aria-modal="true" aria-labelledby="mdPdfTitle"><header><div><b id="mdPdfTitle">Crear PDF multipágina</b><small>Ordena las imágenes antes de generar el documento</small></div><button type="button" class="icon-btn" data-pdf-cancel aria-label="Cerrar">×</button></header><ol class="md-pdf-pages"></ol><label class="md-pdf-searchable"><input type="checkbox" data-pdf-searchable checked><span><b>Incluir texto OCR invisible</b><small>El PDF permitirá buscar y seleccionar texto. El reconocimiento se hará en este dispositivo y puede tardar más.</small></span></label><p class="md-pdf-status" aria-live="polite">Cada imagen se convertirá en una página A4. Todo el proceso es local.</p><footer><button type="button" class="btn secondary" data-pdf-cancel>Cancelar</button><button type="button" class="btn primary" data-pdf-build>Crear PDF</button></footer></section>';
      const list = overlay.querySelector(".md-pdf-pages"), status = overlay.querySelector(".md-pdf-status");
      const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
      const render = () => {
        list.innerHTML = selected.map((file, index) => '<li><span class="md-pdf-page-number">' + (index + 1) + '</span><span class="md-pdf-file-name">' +
          escapeHtml(file.name || "Imagen") + '</span><span class="md-pdf-page-actions"><button type="button" data-pdf-up="' + index + '" aria-label="Subir página" ' + (index === 0 ? "disabled" : "") + '>↑</button><button type="button" data-pdf-down="' + index + '" aria-label="Bajar página" ' + (index === selected.length - 1 ? "disabled" : "") + '>↓</button><button type="button" data-pdf-remove="' + index + '" aria-label="Quitar página">×</button></span></li>').join("");
        overlay.querySelector("[data-pdf-build]").disabled = !selected.length;
      };
      overlay.addEventListener("click", async event => {
        const button = event.target.closest("button"); if (!button) return;
        if (button.hasAttribute("data-pdf-cancel")) { finish(null); return; }
        const up = button.dataset.pdfUp, down = button.dataset.pdfDown, remove = button.dataset.pdfRemove;
        if (up !== undefined) { const i = Number(up); if (i > 0) [selected[i - 1], selected[i]] = [selected[i], selected[i - 1]]; render(); return; }
        if (down !== undefined) { const i = Number(down); if (i < selected.length - 1) [selected[i + 1], selected[i]] = [selected[i], selected[i + 1]]; render(); return; }
        if (remove !== undefined) { selected.splice(Number(remove), 1); render(); return; }
        if (button.hasAttribute("data-pdf-build")) {
          button.disabled = true; overlay.querySelectorAll("button").forEach(item => { if (item !== button) item.disabled = true; });
          const searchable = overlay.querySelector("[data-pdf-searchable]").checked;
          try {
            const pdf = await build(selected, (current, total, name, message) => { status.textContent = message + " · " + current + " de " + total + ": " + name; }, { searchable });
            finish(pdf);
          } catch (error) { status.textContent = error?.message || "No se pudo crear el PDF."; overlay.querySelectorAll("button").forEach(item => { item.disabled = false; }); render(); }
        }
      });
      document.body.appendChild(overlay); render(); overlay.querySelector("[data-pdf-cancel]").focus();
    });
  }
  window.MiDiaPDF = Object.freeze({ build, open, maxPages: MAX_PAGES });
})();