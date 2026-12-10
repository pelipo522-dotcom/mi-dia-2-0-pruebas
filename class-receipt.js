/* Mi Día 2.0 — Recibo en PDF para clases particulares.
   Genera el recibo mensual de un alumno: todas sus clases con estado
   "Asistió" en ese mes, con fecha, asignatura, duración e importe, el
   total del mes y cuánto está cobrado o pendiente de cobro.
   - Las páginas se dibujan en canvas A4 en el dispositivo y se convierten
     a PDF con el generador propio (document-pdf.js, window.MiDiaPDF).
   - Nada se envía a ningún servidor: todo el proceso es local (LOPD).
     El recibo solo contiene los datos de las clases que ya están
     guardados en el dispositivo; no se descarga ni se comparte nada
     sin que el usuario lo decida.
   - No usa confirm() nativo ni fetch a ningún servidor.
   Uso (lo llama el coordinador desde Clases particulares):
     window.MiDiaClassReceipt.buildReceiptPdf({
       student: "Nombre del alumno", lessons: [...], month: "2026-12",
       money: money, dateText: dateText
     })  →  Promise<{ blob, name }> con name "Recibo-<alumno>-<mes>.pdf".
   Nota sobre receiptData: en cada línea, "paid" es un booleano
   (true = cobrada, false = pendiente de cobro). */
(function () {
  "use strict";

  var VERSION = 1;

  var MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var PAGE_W = 1240, PAGE_H = 1754, MARGIN = 70;
  var ROW_H = 48;

  /* ---------- Utilidades ---------- */
  function fmtMoneyFallback(n) {
    return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
  }
  function fmtDateFallback(iso) {
    var p = String(iso || "").slice(0, 10).split("-");
    if (p.length !== 3) return String(iso || "");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function monthLabel(ym) {
    var p = String(ym || "").split("-");
    if (p.length !== 2) return String(ym || "");
    var m = Number(p[1]);
    if (!m || m < 1 || m > 12) return String(ym || "");
    return MONTHS_LONG[m - 1] + " de " + p[0];
  }
  function isValidMonthIso(monthIso) {
    if (typeof monthIso !== "string") return false;
    var m = /^(\d{4})-(\d{2})$/.exec(monthIso);
    if (!m) return false;
    var month = Number(m[2]);
    return month >= 1 && month <= 12;
  }
  function safeFilePart(s) {
    return String(s == null ? "" : s).trim()
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "alumno";
  }
  function amountOf(x) { var v = Number(x.amount); return isFinite(v) ? v : 0; }
  function durationOf(x) { var v = Number(x.duration); return isFinite(v) && v > 0 ? Math.round(v) : 0; }

  /* ¿Esta lesson es de este alumno? Las lessons guardan el alumno en
     "title" (campo "Alumno / clase"); si existe un campo "student" se
     respeta también. La comparación ignora mayúsculas y espacios. */
  function lessonBelongsTo(lesson, studentName) {
    var wanted = String(studentName).trim().toLowerCase();
    if (!wanted) return false;
    var fromStudent = String(lesson.student || "").trim().toLowerCase();
    if (fromStudent && fromStudent === wanted) return true;
    var title = String(lesson.title || "").trim().toLowerCase();
    if (!title) return false;
    if (title === wanted) return true;
    if (title.indexOf(wanted) === 0) {
      var next = title.charAt(wanted.length);
      /* El nombre debe terminar en un separador ("Lucía García — …",
         "Lucía García: …") y no a mitad de otra palabra ("Lucía" no es
         "Luciana"). */
      return next === "" || /[\s\-–—:·,(\[]/.test(next);
    }
    return false;
  }

  /* ---------- Función pura: datos del recibo ---------- */
  function receiptData(studentName, lessons, monthIso) {
    if (!studentName || !String(studentName).trim()) {
      throw new Error("Falta el nombre del alumno para generar el recibo.");
    }
    if (!isValidMonthIso(monthIso)) {
      throw new Error("El mes del recibo no es válido. Usa el formato AAAA-MM, por ejemplo 2026-12.");
    }
    var student = String(studentName).trim();
    var lines = (lessons || []).filter(function (lesson) {
      if (!lesson || typeof lesson !== "object") return false;
      if (lesson.status !== "Asistió") return false;
      if (String(lesson.date || "").slice(0, 7) !== monthIso) return false;
      return lessonBelongsTo(lesson, student);
    }).map(function (lesson) {
      return {
        date: String(lesson.date || "").slice(0, 10),
        subject: String(lesson.subject || "").trim(),
        duration: durationOf(lesson),
        amount: Math.round(amountOf(lesson) * 100) / 100,
        paid: lesson.paid === "Sí"
      };
    }).sort(function (a, b) {
      var byDate = (a.date || "").localeCompare(b.date || "");
      return byDate;
    });
    var total = 0, totalPaid = 0;
    lines.forEach(function (line) {
      total += line.amount;
      if (line.paid) totalPaid += line.amount;
    });
    total = Math.round(total * 100) / 100;
    totalPaid = Math.round(totalPaid * 100) / 100;
    return {
      student: student,
      month: monthIso,
      lines: lines,
      total: total,
      totalPaid: totalPaid,
      totalPending: Math.round((total - totalPaid) * 100) / 100,
      count: lines.length
    };
  }

  /* ---------- Dibujo del recibo en canvas A4 (técnica de reports.js) ---------- */
  function drawReceiptPage(data, pageLines, pageIndex, pageCount, generatedAt, money, dateText) {
    var page = document.createElement("canvas");
    page.width = PAGE_W; page.height = PAGE_H;
    var ctx = page.getContext("2d");
    if (!ctx) throw new Error("No se pudo preparar la página del recibo en este dispositivo.");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.textBaseline = "alphabetic";
    var y = MARGIN + 40;

    ctx.fillStyle = "#1f2937";
    ctx.font = "bold 44px sans-serif";
    ctx.fillText("Recibo de clases particulares", MARGIN, y);
    y += 52;
    ctx.font = "28px sans-serif"; ctx.fillStyle = "#6b7280";
    ctx.fillText("Alumno: " + data.student, MARGIN, y);
    y += 46;
    ctx.fillText("Mes: " + monthLabel(data.month), MARGIN, y);
    y += 46;
    ctx.fillText("Generado: " + generatedAt, MARGIN, y);
    y += 30;
    ctx.strokeStyle = "#5f7f5c"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(MARGIN, y); ctx.lineTo(PAGE_W - MARGIN, y); ctx.stroke();
    y += 56;

    /* Cabecera de la tabla. */
    var colDate = MARGIN, colSubject = 300, colDuration = 770, colAmount = 920, colPaid = 1060;
    var tableRight = PAGE_W - MARGIN;
    ctx.font = "bold 26px sans-serif"; ctx.fillStyle = "#1f2937";
    ctx.fillText("Fecha", colDate, y);
    ctx.fillText("Asignatura", colSubject, y);
    ctx.fillText("Duración", colDuration, y);
    ctx.textAlign = "right";
    ctx.fillText("Importe", colAmount + 110, y);
    ctx.fillText("Estado", tableRight, y);
    ctx.textAlign = "left";
    y += 14;
    ctx.strokeStyle = "#d8dee6"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(MARGIN, y); ctx.lineTo(tableRight, y); ctx.stroke();
    y += 44;

    ctx.font = "26px sans-serif";
    if (!pageLines.length && pageIndex === 0) {
      ctx.fillStyle = "#6b7280";
      ctx.fillText("Sin clases con asistencia en este mes.", MARGIN, y);
      y += ROW_H;
    }
    pageLines.forEach(function (line) {
      ctx.fillStyle = "#1f2937";
      ctx.fillText(dateText(line.date), colDate, y);
      ctx.fillText(String(line.subject || "—").slice(0, 28), colSubject, y);
      ctx.fillText(line.duration ? line.duration + " min" : "—", colDuration, y);
      ctx.textAlign = "right";
      ctx.fillText(money(line.amount), colAmount + 110, y);
      ctx.fillStyle = line.paid ? "#5f7f5c" : "#b85c50";
      ctx.fillText(line.paid ? "Cobrado" : "Pendiente", tableRight, y);
      ctx.textAlign = "left";
      y += ROW_H;
    });

    /* Totales solo en la última página. */
    if (pageIndex === pageCount - 1) {
      y += 12;
      ctx.strokeStyle = "#5f7f5c"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(MARGIN, y); ctx.lineTo(tableRight, y); ctx.stroke();
      y += 52;
      ctx.font = "bold 30px sans-serif"; ctx.fillStyle = "#1f2937";
      ctx.fillText("Total del mes (" + data.count + (data.count === 1 ? " clase)" : " clases)"), MARGIN, y);
      ctx.textAlign = "right";
      ctx.fillText(money(data.total), tableRight, y);
      ctx.textAlign = "left";
      y += 48;
      ctx.font = "28px sans-serif";
      ctx.fillStyle = "#5f7f5c";
      ctx.fillText("Cobrado", MARGIN, y);
      ctx.textAlign = "right";
      ctx.fillText(money(data.totalPaid), tableRight, y);
      ctx.textAlign = "left";
      y += 46;
      ctx.fillStyle = "#b85c50";
      ctx.fillText("Pendiente de cobro", MARGIN, y);
      ctx.textAlign = "right";
      ctx.fillText(money(data.totalPending), tableRight, y);
      ctx.textAlign = "left";
    }

    ctx.font = "22px sans-serif"; ctx.fillStyle = "#9aa3ad";
    ctx.fillText("Documento generado en el dispositivo con Mi Día 2.0.", MARGIN, PAGE_H - 60);
    ctx.fillText("Página " + (pageIndex + 1) + " de " + pageCount, PAGE_W - MARGIN - 170, PAGE_H - 60);
    return page;
  }

  /* Misma técnica que reports.js: canvas → JPEG → File. */
  function canvasToJpegFile(canvas, name) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) { reject(new Error("No se pudo preparar la página del recibo.")); return; }
        resolve(new File([blob], name, { type: "image/jpeg" }));
      }, "image/jpeg", 0.92);
    });
  }

  /* ---------- Generación del PDF ---------- */
  async function buildReceiptPdf(opts) {
    opts = opts || {};
    var student = opts.student;
    var lessons = opts.lessons;
    var month = opts.month;
    if (!student || !String(student).trim()) {
      throw new Error("Falta el nombre del alumno para generar el recibo.");
    }
    if (!isValidMonthIso(month)) {
      throw new Error("El mes del recibo no es válido. Usa el formato AAAA-MM, por ejemplo 2026-12.");
    }
    if (!Array.isArray(lessons)) {
      throw new Error("No se han podido leer las clases del alumno para generar el recibo.");
    }
    if (typeof window === "undefined" || !window.MiDiaPDF || typeof window.MiDiaPDF.build !== "function") {
      throw new Error("La creación de PDF no está disponible en este dispositivo.");
    }
    if (typeof document === "undefined" || typeof document.createElement !== "function") {
      throw new Error("El recibo no se puede dibujar en este dispositivo.");
    }
    var money = typeof opts.money === "function" ? opts.money : fmtMoneyFallback;
    var dateText = typeof opts.dateText === "function" ? opts.dateText : fmtDateFallback;

    var data;
    try {
      data = receiptData(student, lessons, month);
    } catch (error) {
      throw new Error(error && error.message ? error.message : "No se pudo calcular el recibo.");
    }
    var generatedAt;
    try {
      generatedAt = new Date().toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (error) {
      generatedAt = "";
    }

    var name = "Recibo-" + safeFilePart(data.student) + "-" + data.month + ".pdf";
    var base = "recibo-" + safeFilePart(data.student) + "-" + data.month;
    try {
      /* Filas por página: cabecera ~488 px, pie reservado desde H-140 y
         bloque de totales (~170 px) solo en la última página. */
      var headerEnd = MARGIN + 40 + 52 + 46 + 46 + 46 + 30 + 56 + 44 + 14 + 44;
      var rowsPerPage = Math.max(1, Math.floor((PAGE_H - 140 - 170 - headerEnd) / ROW_H));
      var chunks = [];
      if (!data.lines.length) {
        chunks.push([]);
      } else {
        for (var i = 0; i < data.lines.length; i += rowsPerPage) {
          chunks.push(data.lines.slice(i, i + rowsPerPage));
        }
      }
      var files = [];
      for (var p = 0; p < chunks.length; p++) {
        var page = drawReceiptPage(data, chunks[p], p, chunks.length, generatedAt, money, dateText);
        files.push(await canvasToJpegFile(page, base + "-pag" + (p + 1) + ".jpg"));
      }
      var pdf;
      try {
        pdf = await window.MiDiaPDF.build(files);
      } catch (error) {
        throw new Error(error && error.message ? error.message : "No se pudo crear el PDF del recibo.");
      }
      if (!pdf) throw new Error("No se pudo crear el PDF del recibo.");
      return { blob: pdf, name: name };
    } catch (error) {
      if (error && error.message) throw error;
      throw new Error("No se pudo crear el PDF del recibo.");
    }
  }

  if (typeof window !== "undefined") {
    window.MiDiaClassReceipt = Object.freeze({
      VERSION: VERSION,
      receiptData: receiptData,
      buildReceiptPdf: buildReceiptPdf
    });
  }
})();
