/* Mi Todo — Mejoras de Gastos (test.96, items 1, 4 y 12).
   1. Exportar gastos a CSV compatible con Excel en español
      (separador ";", coma decimal, BOM UTF-8).
   4. Foto del ticket con el gasto: el escaneo OCR ya existe en app.js
      (scanReceiptFile / openReceiptForm / parseReceiptText), pero la foto
      escaneada se PERDÍA: scanReceiptFile nunca guardaba el File y
      openForm("transactions") reinicia form._pendingScanFiles = [].
      Este módulo aporta la validación y el enganche mínimo para que la
      foto quede como adjunto pendiente del formulario y se cifre y
      guarde con el gasto al pulsar Guardar (el submit de #itemForm ya
      guarda form._pendingScanFiles con MiDiaStorage).
   12. Liquidación de gastos compartidos dentro de Gastos: quién debe
      a quién y cuánto, con el mismo cálculo de balance neto que ya hace
      financePage en app.js (reparto 50 / 50, Yo 100 %, Otra persona
      100 % o Personalizado con splitPercent).
   Privacidad (LOPD): todo se hace en este dispositivo; el CSV se
   genera en local y solo se descarga si el usuario lo pide, la foto
   del ticket se guarda cifrada como el resto de adjuntos y nada se
   envía a ningún servidor. No se usa confirm()/prompt() nativo.
   Los formularios se rellenan para revisarlos, nunca se guardan solos. */
(function(){
"use strict";

var VERSION = 1;

var MAX_RECEIPT_PHOTO_BYTES = 40 * 1024 * 1024; /* mismo límite que el submit de #itemForm en app.js */
var CSV_HEADER = "fecha;concepto;categoría;tipo;importe;reparto;pagado por;notas";

/* ---------- Estado y dependencias ---------- */
var deps = {};
var rootEl = null;
var state = { transactions: [], month: "" };

function esc(s){
  if (deps.esc) return deps.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtMoney(n){
  if (deps.money) return deps.money(n);
  return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" }).replace(/[\u00a0\u202f]/g, " ");
}
function toast(msg){
  try { if (deps.toast) { deps.toast(msg); return; } } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ }
  /* Sin deps (llamada directa desde app.js sin mount): usa el toast
     global de la app si existe; en node no existe y no pasa nada. */
  try {
    var g = (typeof globalThis !== "undefined" && typeof globalThis.toast === "function") ? globalThis.toast : null;
    if (g) g(msg);
  } catch (e2) { /* el aviso es informativo; nunca bloquea la acción */ }
}

/* ---------- Utilidades puras ---------- */
/* formatAmountEs(amount): importe con 2 decimales, coma decimal y punto
   de miles, como en Excel en español: 1234.5 -> "1.234,50".
   Formato manual (no depende de la ICU del dispositivo). */
function formatAmountEs(amount){
  var n = Number(amount);
  if (!Number.isFinite(n)) n = 0;
  var negative = n < 0;
  var cents = Math.round(Math.abs(n) * 100);
  var whole = Math.floor(cents / 100);
  var frac = cents % 100;
  var wholeText = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (negative ? "-" : "") + wholeText + "," + String(frac).padStart(2, "0");
}

/* csvCell(value): escapa un valor para CSV con ";" como separador.
   Entrecomilla si contiene ";" o comillas; las comillas internas se
   duplican y los saltos de línea se convierten en espacios.
   Neutralización de fórmulas (auditoría 3, P-5): una celda que al
   abrirse en Excel/Numbers empezaría por "=", "+", "-" o "@" —tras
   quitar espacios, tabuladores o CR iniciales, que el recorte ya
   elimina— se prefija con un apóstrofo para que se lea como texto y
   no se ejecute como fórmula (p. ej. un concepto importado
   «=cmd|...»). Excepción: un número puro con signo («-5,00»,
   «+1.234,50») no puede ser fórmula (sin operadores ni referencias)
   y se conserva como número para que la columna de importe siga
   sumando en la hoja de cálculo. */
function csvCell(value){
  var s = String(value == null ? "" : value).replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " ").trim();
  var pureNumber = /^[+-]?\d{1,3}(?:\.\d{3})*(?:,\d+)?$/.test(s) || /^[+-]?\d+(?:[.,]\d+)?$/.test(s);
  if (!pureNumber && /^[=+\-@]/.test(s)) s = "'" + s;
  if (/[;"]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

/* splitLabel(tx): texto del reparto tal como se muestra en el CSV. */
function splitLabel(tx){
  var split = String((tx && tx.split) || "").trim();
  if (!split || split === "Sin reparto") return "Sin reparto";
  if (split === "Personalizado"){
    var pct = Number(tx.splitPercent);
    if (Number.isFinite(pct)) return "Personalizado (Mi porcentaje: " + String(Math.max(0, Math.min(100, pct))).replace(".", ",") + " %)";
    return "Personalizado";
  }
  return split;
}

/* myShareRatio(tx): parte del importe que corresponde a esta
   instalación, con la misma regla que financePage en app.js:
   "50 / 50" -> 0,5; "Yo 100 %" -> 1; "Otra persona 100 %" -> 0;
   "Personalizado" -> splitPercent (50 % si no es válido) / 100;
   cualquier otro valor (incluido "Sin reparto") -> 0. */
function myShareRatio(tx){
  var split = String((tx && tx.split) || "").trim();
  if (split === "50 / 50") return 0.5;
  if (split === "Yo 100 %") return 1;
  if (split === "Otra persona 100 %") return 0;
  if (split === "Personalizado"){
    var pct = Number(tx.splitPercent);
    if (!Number.isFinite(pct)) pct = 50;
    return Math.max(0, Math.min(100, pct)) / 100;
  }
  return 0;
}

function amountCents(tx){
  var n = Number(tx && tx.amount);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}
function centsToEuros(cents){
  return Math.round(cents) / 100;
}

/* ---------- 1. Exportar gastos a CSV ---------- */
/* transactionsToCsv(transactions) devuelve el CSV completo de los
   movimientos recibidos (el llamador pasa ya los del mes, como hace
   financePage): cabecera + una fila por movimiento, ordenados por
   fecha y concepto, sin modificar la lista recibida.
   Columnas: fecha, concepto, categoría, tipo, importe, reparto,
   pagado por, notas. Separador ";" y coma decimal; empieza con BOM
   UTF-8 para que Excel en español lo abra con los acentos correctos.
   El importe se escribe en positivo y el tipo (Gasto/Ingreso) dice
   el sentido del movimiento. */
function transactionsToCsv(transactions){
  var list = Array.isArray(transactions) ? transactions.slice() : [];
  list.sort(function(a, b){
    var byDate = String((a && a.date) || "").localeCompare(String((b && b.date) || ""));
    if (byDate) return byDate;
    return String((a && a.title) || "").localeCompare(String((b && b.title) || ""));
  });
  var lines = [CSV_HEADER];
  for (var i = 0; i < list.length; i++){
    var tx = list[i] || {};
    lines.push([
      csvCell(String(tx.date || "").slice(0, 10)),
      csvCell(tx.title || ""),
      csvCell(tx.category || "Otros"),
      csvCell(tx.type || ""),
      csvCell(formatAmountEs(Number(tx.amount))),
      csvCell(splitLabel(tx)),
      csvCell(tx.paidBy || ""),
      csvCell(tx.notes || "")
    ].join(";"));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/* defaultCsvFilename(month): "mi-todo-gastos-2026-12.csv" (mes "YYYY-MM";
   sin mes válido, usa el mes actual). */
function defaultCsvFilename(month){
  var m = String(month || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(m)){
    var d = new Date();
    m = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }
  return "mi-todo-gastos-" + m + ".csv";
}

/* downloadCsv(filename, csv): descarga el CSV en el dispositivo
   (Blob + clic en un enlace, como exportICS en app.js).
   Devuelve true si se inició la descarga y false si no se pudo
   (entonces avisa con toast). No lanza excepciones. */
function downloadCsv(filename, csv){
  try {
    if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function"){
      toast("No se pudo descargar el CSV en este dispositivo.");
      return false;
    }
    var name = String(filename || "").trim() || defaultCsvFilename("");
    var blob = new Blob([csv == null ? "" : csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    var revokeTimer = setTimeout(function(){ try { URL.revokeObjectURL(url); } catch (e) { /* la descarga ya se inició */ } }, 60000);
    if (revokeTimer && typeof revokeTimer.unref === "function") revokeTimer.unref(); /* en node no retiene el proceso; en el navegador no existe unref */
    toast("CSV descargado: " + name + ".");
    return true;
  } catch (e) {
    toast("No se pudo descargar el CSV: " + ((e && e.message) || "error desconocido") + ".");
    return false;
  }
}

/* ---------- 12. Liquidación de gastos compartidos ---------- */
/* settlementSummary(transactions) calcula, solo sobre los gastos
   (type "Gasto") con reparto distinto de "Sin reparto", quién debe
   a quién y cuánto. Es el mismo balance neto de financePage:
   por cada gasto, mi parte = importe x ratio del reparto y lo que
   yo pagué = importe si paidBy es "Yo" (cualquier otro valor de
   paidBy — "Otra persona" u "Otro" — cuenta como pagado por la
   otra persona, igual que en financePage).
   Devuelve { sharedCount, totalShared, myShare, iPaid, otherPaid,
   balance, status, amount } con importes en euros (2 decimales):
   - balance > 0: mi parte supera lo que pagué -> status "i-owe",
     amount = lo que debo yo.
   - balance < 0: pagué más que mi parte -> status "owed-to-me",
     amount = lo que me deben.
   - balance = 0: status "balanced", amount 0.
   Los importes se suman en céntimos enteros para no arrastrar
   errores de coma flotante. No modifica los datos recibidos. */
function settlementSummary(transactions){
  var list = Array.isArray(transactions) ? transactions : [];
  var out = { sharedCount: 0, totalShared: 0, myShare: 0, iPaid: 0, otherPaid: 0,
    balance: 0, status: "balanced", amount: 0 };
  var totalCents = 0, myShareCents = 0, iPaidCents = 0;
  for (var i = 0; i < list.length; i++){
    var tx = list[i] || {};
    if (tx.type !== "Gasto") continue;
    var split = String(tx.split || "").trim();
    if (!split || split === "Sin reparto") continue;
    var cents = amountCents(tx);
    if (cents <= 0) continue;
    out.sharedCount++;
    totalCents += cents;
    myShareCents += Math.round(cents * myShareRatio(tx));
    if (tx.paidBy === "Yo") iPaidCents += cents;
  }
  out.totalShared = centsToEuros(totalCents);
  out.myShare = centsToEuros(myShareCents);
  out.iPaid = centsToEuros(iPaidCents);
  out.otherPaid = centsToEuros(totalCents - iPaidCents);
  var balanceCents = myShareCents - iPaidCents;
  out.balance = centsToEuros(balanceCents);
  if (balanceCents > 0){ out.status = "i-owe"; out.amount = centsToEuros(balanceCents); }
  else if (balanceCents < 0){ out.status = "owed-to-me"; out.amount = centsToEuros(-balanceCents); }
  else { out.status = "balanced"; out.amount = 0; }
  return out;
}

/* settlementText(summary): la frase del resultado, en claro. */
function settlementText(summary){
  var s = summary || {};
  if (s.status === "i-owe") return "Tú debes " + fmtMoney(s.amount) + " a la otra persona.";
  if (s.status === "owed-to-me") return "Te deben " + fmtMoney(s.amount) + ".";
  return "Estáis equilibrados.";
}

/* settlementCardHtml(summary): tarjeta con el resultado de la
   liquidación, para mostrar dentro de financePage (amplía la
   tarjeta actual "Reparto de gastos compartidos"). Reutiliza las
   clases .card, .muted y .finance-balance que ya usa la app, así
   que no necesita estilos nuevos. */
function settlementCardHtml(summary){
  var s = summary || settlementSummary([]);
  var headline = settlementText(s);
  var detail;
  if (!s.sharedCount){
    detail = "Todavía no hay gastos con reparto. Marca el reparto (50 / 50, Yo 100 %, Otra persona 100 % o Personalizado) al añadir un gasto para que aparezca aquí.";
  } else {
    detail = s.sharedCount + (s.sharedCount === 1 ? " gasto compartido" : " gastos compartidos") +
      " · Total: " + esc(fmtMoney(s.totalShared)) +
      " · Tu parte: " + esc(fmtMoney(s.myShare)) +
      " · Pagado por ti: " + esc(fmtMoney(s.iPaid)) +
      " · Pagado por la otra persona: " + esc(fmtMoney(s.otherPaid)) +
      ". Personalizado utiliza el campo «Mi porcentaje».";
  }
  return '<section class="card" style="margin-top:16px"><h3>Reparto de gastos compartidos</h3>' +
    '<p class="muted">Calculado según quién pagó y el porcentaje que corresponde a esta instalación.</p>' +
    '<strong class="finance-balance">' + esc(headline) + '</strong>' +
    '<p class="muted">' + esc(detail) + '</p></section>';
}

/* ---------- 4. Foto del ticket con el gasto ---------- */
/* validateReceiptPhoto(file): comprueba que el archivo escaneado se
   puede guardar como adjunto (misma regla que el submit de #itemForm
   en app.js: imagen y 40 MB como máximo). Devuelve { ok, reason } con
   el motivo en español cuando no se puede guardar. Es pura. */
function validateReceiptPhoto(file){
  if (!file) return { ok: false, reason: "No hay ninguna foto del ticket." };
  if (typeof file.type !== "string" || file.type.indexOf("image/") !== 0){
    return { ok: false, reason: "La foto del ticket no es una imagen." };
  }
  if (typeof file.size === "number" && file.size > MAX_RECEIPT_PHOTO_BYTES){
    return { ok: false, reason: "La foto del ticket supera los 40 MB." };
  }
  return { ok: true, reason: "" };
}

/* attachReceiptPhoto(form, file): añade la foto escaneada como
   adjunto pendiente del formulario abierto (form._pendingScanFiles,
   la lista que el submit de #itemForm cifra y guarda con
   MiDiaStorage.saveEncryptedAttachment al pulsar Guardar).
   DEBE llamarse DESPUÉS de openReceiptForm, porque openForm
   reinicia form._pendingScanFiles = []. Si está disponible la
   función global renderPendingAttachmentSummary de app.js, actualiza
   el resumen de adjuntos pendientes para que la foto se vea antes
   de guardar. Devuelve { ok, reason }. No guarda nada por sí sola:
   la foto solo se cifra y se guarda cuando el usuario revisa el
   formulario y pulsa Guardar. */
function attachReceiptPhoto(form, file){
  var check = validateReceiptPhoto(file);
  if (!check.ok) return check;
  if (!form) return { ok: false, reason: "El formulario del gasto no está abierto." };
  try {
    form._pendingScanFiles = Array.isArray(form._pendingScanFiles) ? form._pendingScanFiles : [];
    if (form._pendingScanFiles.indexOf(file) < 0) form._pendingScanFiles.push(file);
    if (typeof renderPendingAttachmentSummary === "function"){
      renderPendingAttachmentSummary(form);
    }
    return { ok: true, reason: "" };
  } catch (e) {
    return { ok: false, reason: "No se pudo adjuntar la foto del ticket: " + ((e && e.message) || "error desconocido") + "." };
  }
}

/* ---------- Presentación ---------- */
function render(){
  if (!rootEl) return;
  var summary;
  try { summary = settlementSummary(state.transactions); }
  catch (e) {
    rootEl.innerHTML = '<section class="card"><h3>Reparto de gastos compartidos</h3><p>No se ha podido calcular la liquidación (' + esc((e && e.message) || "error desconocido") + '). Tus gastos no se han tocado.</p></section>';
    return;
  }
  rootEl.innerHTML = settlementCardHtml(summary);
  /* El botón de exportar vive en la barra de financePage
     (data-action="export-csv", caso del switch en app.js); aquí solo
     se muestra la liquidación. */
}

/* ---------- Montaje (lo llama app.js desde financePage, como con Mis entrenamientos) ---------- */
function mount(root, opts){
  deps = opts || {};
  rootEl = root;
  state.transactions = Array.isArray(deps.transactions) ? deps.transactions.slice() : [];
  state.month = String(deps.month || "").slice(0, 7);
  try { render(); }
  catch (e) {
    try {
      rootEl.innerHTML = '<section class="card"><h3>Reparto de gastos compartidos</h3><p>No se ha podido mostrar la liquidación (' + esc((e && e.message) || "error desconocido") + '). Tus gastos no se han tocado.</p></section>';
    } catch (e2) { /* sin DOM utilizable no hay nada que mostrar */ }
    toast("No se ha podido mostrar la liquidación: " + ((e && e.message) || "error desconocido"));
  }
}

window.MiDiaFinance96 = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  transactionsToCsv: transactionsToCsv,
  downloadCsv: downloadCsv,
  defaultCsvFilename: defaultCsvFilename,
  formatAmountEs: formatAmountEs,
  csvCell: csvCell,
  splitLabel: splitLabel,
  settlementSummary: settlementSummary,
  settlementText: settlementText,
  settlementCardHtml: settlementCardHtml,
  validateReceiptPhoto: validateReceiptPhoto,
  attachReceiptPhoto: attachReceiptPhoto
});

})();
