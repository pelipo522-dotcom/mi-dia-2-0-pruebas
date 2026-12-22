/* Pruebas polish107 · Ingredientes de una dieta a la compra.
   Petición de Josemi: «En el apartado de compras y menús, que desde el
   apartado dietas, tras subir foto o PDF con dieta e ingredientes, los
   añada directamente a un carrito de la compra.»
   - Parser puro parseDietIngredients ejecutado tal cual está en app.js
     (bloque PURE) con una dieta ficticia: cantidades, viñetas, sección
     «Ingredientes», instrucciones/días/cabeceras fuera, agrupación y
     duplicados contra lista existente y despensa.
   - Extracción real de texto de un PDF ficticio generado en memoria
     con el PDF.js empaquetado (vendor/pdfjs) en Node, y PDF corrupto.
   - Flujo en app.js/styles.css como texto: botón en la dieta, diálogo
     con progreso/cancelación, vista previa editable (casilla, nombre,
     cantidad), alta manual, confirmación con resumen, aviso sin
     ingredientes, error con la dieta intacta y sin confirm() nativo.
   El OCR real (foto/PDF escaneado) no se puede verificar aquí: se
   comprueba que se reutiliza MiDiaOCR local con progreso y cancelación.
   Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, css] = await Promise.all([read("app.js"), read("styles.css")]);

const pureMatch = app.match(/\/\* PURE-START \*\/([\s\S]*?)\/\* PURE-END \*\//);
assert.ok(pureMatch, "Falta el bloque de funciones puras");
const pureCtx = {};
vm.runInNewContext(pureMatch[1], pureCtx);
const { parseDietIngredients, parseShoppingIngredient } = pureCtx;
assert.equal(typeof parseDietIngredients, "function");

function sliceBetween(startMarker, endMarker) {
  const start = app.indexOf(startMarker);
  assert.ok(start >= 0, "No encontrado: " + startMarker);
  const end = app.indexOf(endMarker, start);
  assert.ok(end > start, "No encontrado el fin tras: " + startMarker);
  return app.slice(start, end);
}
const dietBlock = sliceBetween(
  "/* --- Ingredientes de una dieta a la compra (polish107) ---",
  "/* --- Resumen semanal automático"
);
const extractAttachment = sliceBetween(
  "async function extractDietAttachmentText(",
  "function openDietShopOverlay("
);
const confirmFn = sliceBetween(
  "async function confirmDietShop(",
  "async function addDietToShopping("
);
const addFn = sliceBetween(
  "async function addDietToShopping(",
  "/* --- Resumen semanal automático"
);

const DIETA_FICTICIA = [
  "Dieta ficticia de prueba",
  "Paciente: Nombre Inventado",
  "Fecha: 01/01/2027",
  "Lunes",
  "Desayuno: café con leche y una tostada con tomate",
  "Comida: 200 g de pollo con arroz y ensalada variada",
  "Ingredientes:",
  "- 200 g de pechuga de pollo",
  "- 500 gramos de arroz integral",
  "• 2 huevos",
  "• Leche desnatada",
  "- 1 cucharada de aceite de oliva",
  "- un yogur natural",
  "Queso fresco: 100 g",
  "Merluza 300 g",
  "200 g de arroz integral",
  "Preparación:",
  "Cocer el arroz durante 20 minutos y mezclar con el pollo a la plancha.",
  "Añadir 200 g de queso y hornear hasta que se dore por encima.",
  "- Mezclar todo y servir caliente",
  "Alimentos a evitar:",
  "- Refrescos azucarados",
  "- 200 g de embutido",
  "Recomendaciones:",
  "Beber 2 litros de agua al día y evitar los refrescos azucarados.",
  "Total: 1800 kcal",
  "Martes",
  "- 3 manzanas",
  "1/2 kg de patatas",
].join("\n");

/* ---------- Parser: lo que sí entra ---------- */

test("detecta cantidades, viñetas y sección Ingredientes, y agrupa sumando", () => {
  const r = parseDietIngredients(DIETA_FICTICIA, [], []);
  const byTitle = Object.fromEntries(r.items.map((i) => [i.title, i]));
  assert.equal(byTitle["Pechuga de pollo"].qtyText, "200 g");
  // 500 gramos + 200 g no se suman entre unidades distintas (como menús):
  const arroz = r.items.filter((i) => i.title === "Arroz integral");
  assert.equal(arroz.length, 2);
  assert.ok(arroz.some((i) => i.qtyText === "500 gramos"));
  assert.ok(arroz.some((i) => i.qtyText === "200 g"));
  assert.equal(byTitle["Huevos"].qty, 2);
  assert.equal(byTitle["Leche desnatada"].qtyText, ""); // viñeta sin cantidad
  assert.equal(byTitle["Aceite de oliva"].qtyText, "1 cucharada");
  assert.equal(byTitle["Yogur natural"].qty, 1); // «un yogur» en lista
  assert.equal(byTitle["Queso fresco"].qtyText, "100 g"); // cantidad al final
  assert.equal(byTitle["Merluza"].qtyText, "300 g");
  assert.equal(byTitle["Manzanas"].qty, 3); // viñeta tras un día
  assert.equal(byTitle["Patatas"].qtyText, "0,5 kg"); // fracción
});

test("misma unidad repetida se suma como en la compra desde menús", () => {
  const r = parseDietIngredients("- 200 g de arroz\n- 300 g de arroz\n- arroz", [], []);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].qtyText, "500 g");
});

test("lista tras «Ingredientes:» separada por comas", () => {
  const r = parseDietIngredients("Ingredientes: arroz, pollo, 2 huevos", [], []);
  assert.deepEqual(
    [...r.items.map((i) => i.title)],
    ["Arroz", "Pollo", "Huevos"]
  );
  assert.equal(r.items[2].qty, 2);
});

test("unidades nuevas también en parseShoppingIngredient (gramos, litro)", () => {
  assert.deepEqual(
    { ...parseShoppingIngredient("200 gramos de arroz") },
    { qty: 200, unit: "gramos", name: "arroz" }
  );
  assert.deepEqual(
    { ...parseShoppingIngredient("1 litro de leche") },
    { qty: 1, unit: "litro", name: "leche" }
  );
  // Lo de antes no cambia:
  assert.deepEqual(
    { ...parseShoppingIngredient("500 g de arroz") },
    { qty: 500, unit: "g", name: "arroz" }
  );
});

/* ---------- Parser: lo que no debe entrar ---------- */

test("fuera instrucciones, días, comidas, cabeceras, nutrición y «a evitar»", () => {
  const r = parseDietIngredients(DIETA_FICTICIA, [], []);
  const titles = r.items.map((i) => i.title.toLowerCase()).join(" | ");
  for (const forbidden of [
    "lunes", "martes", "desayuno", "comida", "paciente", "fecha",
    "cocer", "mezclar", "hornear", "refrescos", "embutido", "kcal",
    "tostada", "ensalada",
  ]) {
    assert.ok(!titles.includes(forbidden), "no debe entrar: " + forbidden + " en " + titles);
  }
});

test("un menú semanal en prosa no se trocea: cero ingredientes, sin inventar", () => {
  const menu = [
    "Menú semanal ficticio",
    "Lunes",
    "Desayuno: café con leche y tostada con tomate",
    "Comida: lentejas con verduras y una pieza de fruta",
    "Cena: tortilla francesa con ensalada",
    "Martes",
    "Desayuno: yogur con avena y plátano",
  ].join("\n");
  const r = parseDietIngredients(menu, [], []);
  assert.equal(r.items.length, 0);
  assert.equal(r.detected, 0);
});

test("«una dieta equilibrada…» en prosa no entra como ingrediente", () => {
  const r = parseDietIngredients(
    "Una dieta equilibrada debe ser variada y suficiente para cada persona.",
    [], []
  );
  assert.equal(r.items.length, 0);
  assert.equal(parseDietIngredients("", [], []).items.length, 0);
  assert.equal(parseDietIngredients(null, [], []).detected, 0);
});

/* ---------- Parser: duplicados declarados, no reañadidos ---------- */

test("lo que ya está en la compra o en la despensa se declara y no se reañade", () => {
  const r = parseDietIngredients(DIETA_FICTICIA, ["Leche desnatada"], ["huevos"]);
  assert.deepEqual([...r.already], ["Leche desnatada"]);
  assert.deepEqual([...r.inPantry], ["Huevos"]);
  assert.ok(!r.items.some((i) => i.title === "Leche desnatada"));
  assert.ok(!r.items.some((i) => i.title === "Huevos"));
  assert.equal(r.detected, r.items.length + 2);
});

/* ---------- PDF ficticio con el PDF.js empaquetado ---------- */

function fakeDietPdfBytes(lines) {
  const esc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  let content = "BT /F1 14 Tf 50 800 Td ";
  lines.forEach((line, i) => {
    content += (i ? "0 -22 Td " : "") + "(" + esc(line) + ") Tj ";
  });
  content += "ET";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  });
  const xref = pdf.length;
  pdf += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
  offsets.forEach((o) => { pdf += String(o).padStart(10, "0") + " 00000 n \n"; });
  pdf += "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}

test("PDF ficticio con texto: PDF.js empaquetado extrae y el parser detecta", async (t) => {
  /* vendor/ no vive en el repo (lo descarga el workflow de despliegue):
     en CI sin vendor esta prueba se salta declarándolo, no falla. */
  if (!existsSync(new URL("../vendor/pdfjs/pdf.min.js", import.meta.url))) { t.skip("sin vendor/pdfjs en este entorno (CI)"); return; }
  await import("../vendor/pdfjs/pdf.min.js");
  const pdfjsLib = globalThis.pdfjsLib;
  assert.equal(typeof pdfjsLib?.getDocument, "function");
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    fileURLToPath(new URL("../vendor/pdfjs/pdf.worker.min.js", import.meta.url));
  const data = fakeDietPdfBytes([
    "Dieta ficticia",
    "Ingredientes:",
    "- 200 g de pollo",
    "- 2 huevos",
    "- Leche desnatada",
    "Lunes",
    "Desayuno: cafe con leche",
    "Preparacion: cocer todo durante 20 minutos",
  ]);
  const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise;
  try {
    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    // Mismo cosido str+hasEOL que pageTextFromItems de Audiolibro:
    const text = content.items
      .map((item) => item.str + (item.hasEOL ? "\n" : " "))
      .join("");
    const r = parseDietIngredients(text, ["Leche desnatada"], []);
    assert.deepEqual([...r.items.map((i) => i.title)], ["Pollo", "Huevos"]);
    assert.equal(r.items[0].qtyText, "200 g");
    assert.deepEqual([...r.already], ["Leche desnatada"]);
  } finally {
    await doc.destroy();
  }
});

test("PDF corrupto: PDF.js lo rechaza (la app lo convierte en aviso, dieta intacta)", async (t) => {
  /* vendor/ no vive en el repo (lo descarga el workflow de despliegue):
     en CI sin vendor esta prueba se salta declarándolo, no falla. */
  if (!existsSync(new URL("../vendor/pdfjs/pdf.min.js", import.meta.url))) { t.skip("sin vendor/pdfjs en este entorno (CI)"); return; }
  await import("../vendor/pdfjs/pdf.min.js");
  const pdfjsLib = globalThis.pdfjsLib;
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    fileURLToPath(new URL("../vendor/pdfjs/pdf.worker.min.js", import.meta.url));
  await assert.rejects(
    pdfjsLib.getDocument({
      data: new Uint8Array(Buffer.from("%PDF-1.4 basura no valida")),
      isEvalSupported: false,
    }).promise,
    (error) => error?.name === "InvalidPDFException"
  );
  assert.match(dietBlock, /protegido con contraseña/);
  assert.match(dietBlock, /Tu dieta queda intacta/);
});

/* ---------- Flujo en la app ---------- */

test("botón claro en cada dieta y manejador que abre el flujo", () => {
  assert.match(app, /k==="dietPlans"\?'<button class="item-action" data-diet-shop="'\+esc\(x\.id\)\+'">🛒 Ingredientes a la compra<\/button>'/);
  assert.match(app, /\[data-diet-shop\][\s\S]{0,120}addDietToShopping\(ds\.dataset\.dietShop\)/);
  assert.match(app, /Dietas y pautas alimentarias/);
  assert.match(app, /Al guardar la dieta con su foto o PDF, toca «Ingredientes a la compra»/);
  // Al subir un PDF ya no se le dice «selecciona una fotografía»:
  assert.match(app, /PDF adjunto a la dieta\. Al guardarla, toca «Ingredientes a la compra»/);
});

test("extracción local: PDF con texto primero, foto/PDF escaneado con OCR local", () => {
  // Texto OCR ya guardado junto al adjunto, si existe:
  assert.match(extractAttachment, /meta\.ocrText/);
  // PDF: primero texto con PDF.js; solo si no hay texto legible, OCR:
  const pdfTextAt = extractAttachment.indexOf("extractDietPdfText(item.blob");
  const readableAt = extractAttachment.indexOf("dietTextIsReadable(extracted.text)");
  const ocrAt = extractAttachment.indexOf("window.MiDiaOCR.recognize(item.blob");
  assert.ok(pdfTextAt >= 0 && readableAt > pdfTextAt && ocrAt > readableAt,
    "orden: texto PDF -> ¿legible? -> OCR local");
  assert.match(extractAttachment, /parece escaneado.*OCR local, que puede tardar/);
  assert.match(dietBlock, /vendor\/pdfjs\/pdf\.worker\.min\.js/); // PDF.js local empaquetado
  assert.match(dietBlock, /pageTextFromItems/); // reutiliza Audiolibro
  assert.match(dietBlock, /pdfErrorMessage/);
  // Nada sale del dispositivo en este flujo:
  assert.doesNotMatch(dietBlock, /fetch\(|XMLHttpRequest|https?:\/\//);
});

test("progreso y cancelación durante la lectura lenta", () => {
  assert.match(dietBlock, /new AbortController\(\)/);
  assert.match(dietBlock, /onProgress:progress=>/);
  assert.match(dietBlock, /data-diet-shop-progress/);
  assert.match(dietBlock, /aria-live="polite"/);
  assert.match(sliceBetween("function closeDietShopOverlay(", "function dietShopRowHtml("),
    /MiDiaOCR\.cancel\(\)/);
  assert.match(addFn, /Lectura de la dieta cancelada\. No se ha añadido nada\./);
});

test("vista previa editable: casilla, nombre y cantidad, con duplicados declarados", () => {
  assert.match(dietBlock, /type="checkbox" data-diet-shop-check checked/);
  assert.match(dietBlock, /data-diet-shop-title/);
  assert.match(dietBlock, /data-diet-shop-qty/);
  assert.match(dietBlock, /Revisa nombres y cantidades \(la lectura puede equivocarse\)/);
  assert.match(dietBlock, /Ya estaban en tu lista de la compra y no se vuelven a añadir: /);
  assert.match(dietBlock, /Ya los tienes en la despensa y no se añaden: /);
  assert.match(dietBlock, /Añadir seleccionados a la compra/);
});

test("sin ingredientes o con error: aviso en español y alta a mano, nunca silencio", () => {
  assert.match(dietBlock, /No he detectado ningún ingrediente en esta dieta\. No se ha añadido nada\./);
  assert.match(dietBlock, /un menú semanal escrito en prosa no se trocea/);
  assert.match(dietBlock, /data-diet-shop-manual-title/);
  assert.match(dietBlock, /data-diet-shop-manual-add/);
  assert.match(dietBlock, /Abrir el alta normal de producto/);
  assert.match(dietBlock, /openForm\("shopping"\)/);
  assert.match(addFn, /todavía no tiene foto, PDF ni texto con ingredientes/);
  assert.match(addFn, /renderDietShopError\(overlay/);
});

test("confirmar guarda en la misma colección shopping, sin duplicar y con resumen", () => {
  assert.match(confirmFn, /records\("shopping"\)\.push\(\{/);
  assert.match(confirmFn, /quantity:item\.qtyText/);
  assert.match(confirmFn, /Desde la dieta «/);
  // Deduplicación también al confirmar (nombres editados a mano):
  assert.match(confirmFn, /ya están en tu lista de la compra/);
  assert.match(confirmFn, /no se han duplicado: /);
  // Si el guardado falla, se revierte y se avisa (nada a medias):
  assert.match(confirmFn, /records\("shopping"\)\.splice\(before\)/);
  assert.match(confirmFn, /No se pudo guardar la lista de la compra/);
  // Confirmación visible: resumen en pantalla + toast, y render de Compras:
  assert.match(confirmFn, /dietShopNotice=summary/);
  assert.match(confirmFn, /toast\(summary\)/);
  assert.match(confirmFn, /render\(\)/);
  assert.match(app, /shoppingPreviewCard\(\)\+dietShopNoticeCard\(\)/);
  assert.match(app, /case"diet-shop-notice-dismiss"/);
});

test("la dieta no se modifica y al bloquear se cierra el diálogo", () => {
  assert.doesNotMatch(dietBlock, /records\("dietPlans"\)\.(push|splice)/);
  assert.doesNotMatch(dietBlock, /diet\.(dietText|title)\s*=/);
  const clearFn = sliceBetween("function clearPrivateViews(){", "function requireMasterUnlock()");
  assert.match(clearFn, /closeDietShopOverlay\(\)/);
});

test("sin confirm()/prompt()/alert() nativos en el flujo y versión intacta", () => {
  assert.doesNotMatch(dietBlock, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(dietBlock, /(?<![\w.])prompt\s*\(/);
  assert.doesNotMatch(dietBlock, /(?<![\w.])alert\s*\(/);
  assert.match(app, /const APP_BUILD="2\.0\.0-test\.117";/);
});

test("estilos del diálogo con objetivos táctiles de 44 px", () => {
  assert.match(css, /\.diet-shop-panel\{/);
  assert.match(css, /\.diet-shop-row\{/);
  assert.match(css, /\.diet-shop-check\{[^}]*min-height:44px/);
  assert.match(css, /\.diet-shop-notice\{/);
});
