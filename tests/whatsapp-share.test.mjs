/* Pruebas de whatsapp-share.js (plantillas de WhatsApp, test.96 item 15).
   Solo datos ficticios. whatsapp-share.js es un script clásico, así que se
   carga con un import dinámico tras preparar globalThis.window.
   No se toca el DOM real: el flujo de revisión se prueba con dependencias
   inyectadas (editor, confirmación, toast y apertura). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../whatsapp-share.js");

const W = globalThis.window.MiDiaWhatsAppShare;
const source = await readFile(new URL("../whatsapp-share.js", import.meta.url), "utf8");

/* Ayudas es-ES como las de app.js (money/dateText), para probar que el
   módulo las usa cuando se le pasan. */
const helpers = {
  money: (n) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" }).replace(/[\u00a0\u202f]/g, " "),
  dateText: (s) => {
    if (!s) return "";
    const d = new Date(s + "T12:00:00");
    return isNaN(d) ? "" : d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
  },
  formatTime: (v) => String(v || "")
};

/* Dependencias falsas para el flujo de revisión (apertura por enlace
   real: el editor resuelve true si se pulsa «Abrir WhatsApp», null si
   se cancela; no hay window.open). */
function fakeDeps(overrides) {
  const calls = { toasts: [], confirms: [], edited: [] };
  const deps = {
    editor: async (text) => { calls.edited.push(text); return true; },
    confirm: async (message) => { calls.confirms.push(message); return true; },
    toast: (message) => { calls.toasts.push(message); },
    calls
  };
  return Object.assign(deps, overrides || {});
}

test("expone window.MiDiaWhatsAppShare congelado, con VERSION 1 y el contrato", () => {
  assert.ok(W, "window.MiDiaWhatsAppShare debe existir");
  assert.equal(W.VERSION, 1);
  assert.ok(Object.isFrozen(W), "el namespace debe estar congelado");
  for (const fn of ["buildShareText", "buildClassReminderText", "buildMonthSummaryText", "buildWhatsAppUrl", "openShareEditor", "openWhatsAppShare", "shareRecord"]) {
    assert.equal(typeof W[fn], "function", fn + " debe ser función");
  }
  assert.equal(W.KINDS.transaction, "transactions");
  assert.equal(W.KINDS.bill, "bills");
  assert.equal(W.KINDS.wishlist, "wishlist");
  assert.equal(W.KINDS.ticket, "tickets");
  assert.equal(W.KINDS.course, "courses");
});

test("nunca usa diálogos nativos del navegador ni window.open", () => {
  assert.ok(!/window\.prompt\s*\(/.test(source), "no debe usar window.prompt");
  assert.ok(!/window\.confirm\s*\(/.test(source), "no debe usar window.confirm");
  assert.ok(!/\bprompt\s*\(/.test(source), "no debe usar prompt");
  assert.ok(!/\balert\s*\(/.test(source), "no debe usar alert");
  assert.ok(!source.includes("window.open"), "no debe usar window.open: la apertura es un enlace real");
  assert.ok(source.includes("confirmDialog"), "debe apoyarse en confirmDialog");
  assert.ok(source.includes("buildWhatsAppUrl"), "el enlace debe construirse con buildWhatsAppUrl");
});

test("gasto: título, importe es-ES, fecha y categoría; sin notas no inventa nada", () => {
  const text = W.buildShareText("transaction", { title: "Compra ficticia", type: "Gasto", amount: 12.34, date: "2026-12-10", category: "Alimentación" }, helpers);
  assert.match(text, /Gasto: Compra ficticia/);
  assert.match(text, /12,34 €/);
  assert.match(text, /10 dic 2026/);
  assert.match(text, /Categoría: Alimentación/);
  assert.ok(!text.includes("Notas:"), "sin notas no debe aparecer la línea de notas");
  assert.ok(!text.includes("Reparto:"), "sin reparto no debe aparecer la línea de reparto");
});

test("gasto compartido: muestra el reparto y quién pagó", () => {
  const text = W.buildShareText("transaction", { title: "Cena ficticia", type: "Gasto", amount: 40, date: "2026-12-09", split: "50 / 50", paidBy: "Yo" }, helpers);
  assert.match(text, /Reparto: 50 \/ 50/);
  assert.match(text, /Pagado por: Yo/);
});

test("ingreso: usa el tipo del registro, no asume gasto", () => {
  const text = W.buildShareText("transaction", { title: "Clase ficticia", type: "Ingreso", amount: 25, date: "2026-12-10" }, helpers);
  assert.match(text, /^Ingreso: Clase ficticia/);
});

test("factura: importe, vencimiento y estado pendiente/pagada", () => {
  const pending = W.buildShareText("bill", { title: "Luz ficticia", amount: 45.6, dueDate: "2026-12-20", paid: "No" }, helpers);
  assert.match(pending, /Factura: Luz ficticia/);
  assert.match(pending, /45,60 €/);
  assert.match(pending, /Vence: 20 dic 2026/);
  assert.match(pending, /Estado: Pendiente/);
  const paid = W.buildShareText("bill", { title: "Agua ficticia", amount: 30, dueDate: "2026-12-01", paid: "Sí" }, helpers);
  assert.match(paid, /Estado: Pagada/);
});

test("tarea: fecha límite, prioridad y responsable solo si existen", () => {
  const text = W.buildShareText("task", { title: "Preparar examen ficticio", date: "2026-12-15", priority: "Alta", assignedTo: "Ana Ficticia" }, helpers);
  assert.match(text, /Tarea: Preparar examen ficticio/);
  assert.match(text, /Fecha límite: 15 dic 2026/);
  assert.match(text, /Prioridad: Alta/);
  assert.match(text, /Responsable: Ana Ficticia/);
  const minimal = W.buildShareText("task", { title: "Tarea simple" }, helpers);
  assert.equal(minimal, "Tarea: Tarea simple");
});

test("viaje: fechas, destino, presupuesto y estado", () => {
  const text = W.buildShareText("project", { title: "Viaje ficticio a Roma", kind: "Viaje", start: "2027-04-02", end: "2027-04-05", place: "Roma", budget: 800, status: "Planificación" }, helpers);
  assert.match(text, /Viaje: Viaje ficticio a Roma/);
  assert.match(text, /Del 2 abr 2027 al 5 abr 2027/);
  assert.match(text, /Destino: Roma/);
  assert.match(text, /Presupuesto: 800,00 €/);
  assert.match(text, /Estado: Planificación/);
});

test("clase: alumno, fecha y hora, asignatura e importe", () => {
  const text = W.buildShareText("lesson", { title: "Lucía Ficticia", date: "2026-12-11", time: "17:30", subject: "Matemáticas", topic: "Fracciones", amount: 20, status: "Programada" }, helpers);
  assert.match(text, /Clase con Lucía Ficticia/);
  assert.match(text, /11 dic 2026 a las 17:30/);
  assert.match(text, /Asignatura: Matemáticas/);
  assert.match(text, /Contenido: Fracciones/);
  assert.match(text, /Importe: 20,00 €/);
});

test("turno: tipo, fecha, horas y lugar", () => {
  const text = W.buildShareText("shift", { title: "Turno ficticio", date: "2026-12-12", kind: "Noche", startTime: "22:00", endTime: "08:00", place: "Hospital Ficticio" }, helpers);
  assert.match(text, /Turno: Turno ficticio/);
  assert.match(text, /Noche · 12 dic 2026/);
  assert.match(text, /De 22:00 a 08:00/);
  assert.match(text, /Lugar: Hospital Ficticio/);
});

test("evento: fecha, hora y lugar", () => {
  const text = W.buildShareText("event", { title: "Cumpleaños ficticio", date: "2026-12-18", time: "19:00", place: "Casa de Ana" }, helpers);
  assert.match(text, /Evento: Cumpleaños ficticio/);
  assert.match(text, /18 dic 2026 a las 19:00/);
  assert.match(text, /Lugar: Casa de Ana/);
});

test("receta: raciones, tiempos, ingredientes y preparación recortada", () => {
  const text = W.buildShareText("recipe", { title: "Tortilla ficticia", servings: 4, prepMinutes: 10, cookMinutes: 15, ingredients: "Huevos\nPatatas\nCebolla\nSal\nAceite", body: "Batir los huevos y mezclar con las patatas fritas." }, helpers);
  assert.match(text, /Receta: Tortilla ficticia/);
  assert.match(text, /4 raciones · Preparación: 10 min · Cocción: 15 min/);
  assert.match(text, /· Huevos/);
  assert.match(text, /· Aceite/);
  assert.match(text, /Preparación: Batir los huevos/);
  const many = W.buildShareText("recipe", { title: "Receta larga", ingredients: Array.from({ length: 12 }, (_, i) => "Ingrediente " + (i + 1)).join("\n") }, helpers);
  assert.match(many, /· …/);
});

test("entrada: usa el campo event, fecha, lugar, precio y código", () => {
  const text = W.buildShareText("ticket", { event: "Concierto ficticio", date: "2027-01-15", place: "Auditorio Ficticio", price: 35, code: "ABC123" }, helpers);
  assert.match(text, /Entrada: Concierto ficticio/);
  assert.match(text, /15 ene 2027/);
  assert.match(text, /Lugar: Auditorio Ficticio/);
  assert.match(text, /Precio: 35,00 €/);
  assert.match(text, /Código \/ entradas: ABC123/);
});

test("curso: proveedor, fechas, examen y certificado", () => {
  const text = W.buildShareText("course", { title: "Curso ficticio de cocina", provider: "Escuela Ficticia", startDate: "2027-01-10", endDate: "2027-03-10", examDate: "2027-03-15", status: "En curso", certificate: true }, helpers);
  assert.match(text, /Curso: Curso ficticio de cocina/);
  assert.match(text, /Impartido por: Escuela Ficticia/);
  assert.match(text, /Del 10 ene 2027 al 10 mar 2027/);
  assert.match(text, /Examen: 15 mar 2027/);
  assert.match(text, /Con certificado/);
});

test("meta: avance con unidad, fecha límite y estado", () => {
  const text = W.buildShareText("goal", { title: "Ahorrar ficticio", target: 1000, current: 250, unit: "€", deadline: "2027-06-30", status: "En curso" }, helpers);
  assert.match(text, /Meta: Ahorrar ficticio/);
  assert.match(text, /Avance: 250 \/ 1000 €/);
  assert.match(text, /Fecha límite: 30 jun 2027/);
  assert.match(text, /Estado: En curso/);
});

test("deseo: usa el campo name, precio, prioridad, para quién y ocasión", () => {
  const text = W.buildShareText("wishlist", { name: "Auriculares ficticios", price: 59.99, priority: "Alta", forWhom: "Para mí", occasion: "Cumpleaños", bought: false }, helpers);
  assert.match(text, /Deseo: Auriculares ficticios/);
  assert.match(text, /Precio: 59,99 €/);
  assert.match(text, /Prioridad: Alta/);
  assert.match(text, /Para: Para mí/);
  assert.match(text, /Ocasión: Cumpleaños/);
  assert.ok(!text.includes("Ya comprado"), "sin comprar no debe decir que está comprado");
  const bought = W.buildShareText("wishlist", { name: "Libro ficticio", price: 10, bought: true }, helpers);
  assert.match(bought, /Ya comprado/);
});

test("genérico: tipo desconocido no falla y no inventa campos", () => {
  const text = W.buildShareText("cosa-rara", { title: "Elemento ficticio", date: "2026-12-10" }, helpers);
  assert.match(text, /Elemento ficticio/);
  assert.match(text, /10 dic 2026/);
  assert.equal(W.buildShareText("cosa-rara", {}, helpers), "Elemento de Mi Todo");
  assert.equal(W.buildShareText(null, null, helpers), "Elemento de Mi Todo");
});

test("sin ayudas externas también formatea en es-ES", () => {
  const text = W.buildShareText("transaction", { title: "Compra ficticia", type: "Gasto", amount: 12.34, date: "2026-12-10" });
  assert.match(text, /12,34 €/);
  assert.match(text, /10 dic 2026/);
});

test("plantilla de clases: mismo texto inicial con próxima clase, y genérico sin ella", () => {
  const withNext = W.buildClassReminderText({ title: "Lucía Ficticia", date: "2026-12-11", time: "17:30" }, helpers);
  assert.equal(withNext, "Hola Lucía Ficticia, te recuerdo nuestra próxima clase: 11 dic 2026 a las 17:30. Si necesitas cambiar algo, avísame. ¡Gracias!");
  const withoutNext = W.buildClassReminderText(null, helpers);
  assert.equal(withoutNext, "Hola, quería recordarte nuestra próxima clase. Si necesitas cambiar algo, avísame. ¡Gracias!");
});

test("resumen del mes: ingresos, gastos, balance y facturas pendientes", () => {
  const text = W.buildMonthSummaryText({ month: "2026-12", income: 1200, expenses: 845.5, pendingBills: 2, pendingAmount: 90 }, helpers);
  assert.match(text, /Resumen de gastos de diciembre de 2026/);
  assert.match(text, /Ingresos: 1[.]?200,00 €/); /* Node sin ICU completa no agrupa miles; en el iPhone es "1.200,00 €" */
  assert.match(text, /Gastos: 845,50 €/);
  assert.match(text, /Balance: 354,50 €/);
  assert.match(text, /Facturas pendientes: 2 \(90,00 €\)/);
  const empty = W.buildMonthSummaryText({ month: "2026-12" }, helpers);
  assert.equal(empty, "Resumen de gastos de diciembre de 2026");
});

test("buildWhatsAppUrl codifica el texto para wa.me", () => {
  const url = W.buildWhatsAppUrl("Hola, ¿qué tal?");
  assert.equal(url, "https://wa.me/?text=" + encodeURIComponent("Hola, ¿qué tal?"));
});

test("flujo completo: confirmación antes del editor y enlace pulsado", async () => {
  const deps = fakeDeps();
  const order = [];
  deps.confirm = async (message, title, okLabel) => { order.push("confirm"); deps.calls.confirms.push(message); deps.calls.confirmLabel = okLabel; return true; };
  deps.editor = async (text) => { order.push("editor"); deps.calls.edited.push(text); return true; };
  const ok = await W.openWhatsAppShare("Texto preparado ficticio", deps);
  assert.equal(ok, true);
  assert.deepEqual(order, ["confirm", "editor"]);
  assert.deepEqual(deps.calls.edited, ["Texto preparado ficticio"]);
  assert.equal(deps.calls.confirms.length, 1);
  assert.match(deps.calls.confirms[0], /¿Compartir este texto por WhatsApp\?/);
  assert.equal(deps.calls.confirmLabel, "Compartir", "el botón de confirmación debe decir Compartir, no Eliminar");
  assert.ok(deps.calls.toasts.some((t) => /Abriendo WhatsApp/.test(t)));
});

test("texto vacío: avisa y no abre WhatsApp", async () => {
  const deps = fakeDeps();
  assert.equal(await W.openWhatsAppShare("   ", deps), false);
  assert.equal(await W.openWhatsAppShare("", deps), false);
  assert.equal(deps.calls.edited.length, 0);
  assert.equal(deps.calls.confirms.length, 0);
  assert.ok(deps.calls.toasts.some((t) => /vacío/.test(t)));
});

test("cancelar en el editor: avisa y no abre WhatsApp", async () => {
  const deps = fakeDeps({ editor: async () => null });
  assert.equal(await W.openWhatsAppShare("Texto ficticio", deps), false);
  assert.equal(deps.calls.confirms.length, 1, "la confirmación va antes del editor");
  assert.ok(deps.calls.toasts.some((t) => /cancelado/.test(t)));
});

test("cancelar en la confirmación: avisa y no abre el editor", async () => {
  const deps = fakeDeps({ confirm: async () => false });
  assert.equal(await W.openWhatsAppShare("Texto ficticio", deps), false);
  assert.equal(deps.calls.edited.length, 0, "sin confirmar no debe abrirse el editor");
  assert.ok(deps.calls.toasts.some((t) => /cancelado/.test(t)));
});

test("sin confirmación disponible: el editor sigue abriéndose", async () => {
  const deps = fakeDeps();
  delete deps.confirm;
  assert.equal(await W.openWhatsAppShare("Texto ficticio", deps), true);
  assert.equal(deps.calls.edited.length, 1);
});

test("si el editor falla: avisa y devuelve false", async () => {
  const deps = fakeDeps({ editor: async () => { throw new Error("sin editor"); } });
  assert.equal(await W.openWhatsAppShare("Texto ficticio", deps), false);
  assert.ok(deps.calls.toasts.some((t) => /No se pudo abrir el editor/.test(t)));
});

test("shareRecord: construye el texto del registro y abre el flujo", async () => {
  const deps = fakeDeps();
  const ok = await W.shareRecord("bill", { title: "Luz ficticia", amount: 45.6, dueDate: "2026-12-20", paid: "No" }, helpers, deps);
  assert.equal(ok, true);
  assert.equal(deps.calls.edited.length, 1);
  assert.match(deps.calls.edited[0], /Factura: Luz ficticia/);
  assert.match(deps.calls.edited[0], /45,60 €/);
});
