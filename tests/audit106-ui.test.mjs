/* Auditoría 3 (ER-11 y frentes UI/Deportes/clases): objetivos táctiles
   de 44 px, texto honesto de fuentes en Deportes, evento manual con
   .ics/WhatsApp, promesas con aviso visible y rendimiento del informe
   de clases con datos ficticios abundantes. Sin red. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../sports.js");
await import("../attendance.js");
await import("../whatsapp-share.js");
const P = globalThis.window.MiDiaSports.pure;
const A = globalThis.window.MiDiaAttendance;
const WA = globalThis.window.MiDiaWhatsAppShare;

const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const sportsSrc = await readFile(new URL("../sports.js", import.meta.url), "utf8");
const attendanceSrc = await readFile(new URL("../attendance.js", import.meta.url), "utf8");
const reportsSrc = await readFile(new URL("../reports.js", import.meta.url), "utf8");

/* Última regla de cada selector (la que gana por cascada). */
function lastRule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = [...css.matchAll(new RegExp("(?:^|[}\\n])\\s*" + escaped + "\\{([^}]*)\\}", "g"))];
  return matches.length ? matches[matches.length - 1][1] : "";
}

test("ER-11: objetivos táctiles medidos llegan a 44 px", () => {
  const minHeight44 = [
    ".sports-tab", ".sports-status-filter", ".sports-match-actions .btn",
    ".item-controls .item-action", ".recent-chip", ".attachment-gallery-trigger",
    ".calendar-agenda-date .toolbar .btn", ".task-step", ".brand", ".sports-event-side a",
  ];
  for (const sel of minHeight44) {
    assert.match(lastRule(sel), /min-height:44px/, sel + " debe tener min-height:44px");
  }
  assert.match(lastRule(".sports-fav"), /min-width:44px/);
  assert.match(lastRule(".sports-fav"), /min-height:44px/);
  assert.match(lastRule(".quote-favorite"), /width:44px;height:44px/);
  assert.match(lastRule(".home-widget-order-row button"), /min-width:44px;min-height:44px/);
  assert.match(lastRule(".md-pdf-page-actions button"), /width:44px;height:44px/);
  /* La regla móvil que pisaba el 44 de la cabecera ya no manda. */
  const topActions = [...css.matchAll(/\.top-actions \.icon-btn,\.top-actions \.avatar\{([^}]*)\}/g)];
  assert.match(topActions[topActions.length - 1][1], /width:44px;height:44px/);
});

test("ER-11: casilla tarea/compra toca 44×44 con cuadro visible de 20×20", () => {
  assert.match(lastRule(".check"), /width:44px;height:44px/);
  assert.match(lastRule(".check::before"), /width:20px;height:20px/);
  assert.match(css, /\.check:checked::after\{opacity:1\}/);
});

test("ER-11: selects e inputs pequeños suben a 44 px y 16 px de fuente", () => {
  assert.match(lastRule(".attachment-library-toolbar select"), /min-height:44px;font-size:16px/);
  assert.match(lastRule(".task-step-add input"), /min-height:44px;font-size:16px/);
  assert.match(css, /input\[type="month"\]\{min-height:44px;font-size:16px\}/);
  assert.match(lastRule(".sports-standings-controls select"), /min-height:44px;font-size:16px/);
});

test("Deportes: el disclaimer ya no dice «cinco intentos diarios» de la vía principal", () => {
  const html = P.render({}, []);
  assert.doesNotMatch(html, /se limitan a cinco intentos diarios/);
  assert.match(html, /clasificaciones se consultan bajo demanda en ESPN \(sin límite diario propio en la app; se guardan en caché 6 horas\)/);
  assert.match(html, /respaldo gratuito de TheSportsDB en las 5 ligas originales, con un límite prudente de 5 consultas diarias a ese respaldo/);
});

test("Deportes: evento manual con fecha ofrece .ics y WhatsApp como los de la guía", () => {
  const html = P.render({}, [{
    id: "x1", title: "Equipo Ficticio vs Rival Ficticio", date: "2026-12-26",
    time: "21:00", sport: "Fútbol", competition: "Liga Ficticia", status: "Guardado",
  }]);
  assert.match(html, /data-match-ics="manual-x1"/);
  assert.match(html, /data-match-whatsapp="manual-x1"/);
  assert.match(html, /id="sportsManualStatus"/);
  /* Y el evento manual se resuelve para compartir (mismo camino que la guía). */
  const ev = P.manualAsEvent({ id: "x1", title: "Equipo Ficticio vs Rival Ficticio", date: "2026-12-26", time: "21:00" });
  assert.equal(ev.id, "manual-x1");
  assert.match(P.buildMatchIcs(ev), /BEGIN:VEVENT/);
  assert.match(P.matchWhatsAppText(ev), /Equipo Ficticio vs Rival Ficticio/);
});

test("Deportes: evento manual sin fecha declara por qué no hay .ics y sí WhatsApp", () => {
  const html = P.render({}, [{ id: "x2", title: "Evento Sin Fecha", status: "Guardado" }]);
  assert.doesNotMatch(html, /data-match-ics="manual-x2"/);
  assert.match(html, /Sin fecha: no se puede crear el archivo \.ics hasta que le pongas fecha/);
  assert.match(html, /data-match-whatsapp="manual-x2"/);
});

test("promesas sin red: acciones async de Deportes/clases/informes avisan en español", () => {
  /* Deportes: guardián visible y confirmación/compartir dentro de try. */
  assert.match(sportsSrc, /function guardSportsAction\(/);
  assert.doesNotMatch(sportsSrc, /shareMatchIcs\(match\);/);
  assert.doesNotMatch(sportsSrc, /shareMatchWhatsApp\(match\);/);
  assert.match(sportsSrc, /No se ha podido generar el archivo \.ics: /);
  assert.match(sportsSrc, /No se ha podido abrir WhatsApp: /);
  assert.match(sportsSrc, /No se pudo guardar el equipo favorito: /);
  assert.doesNotMatch(sportsSrc, /\.catch\(error=>console\.warn\("Noticias deportivas:"/);
  /* Clases: la confirmación del PDF ya no queda fuera del try. */
  assert.match(attendanceSrc, /No se ha podido pedir la confirmación para generar el PDF: /);
  assert.match(attendanceSrc, /exportReportPdf\(\)\.catch\(/);
  /* Informes: igual, y los gráficos que fallan avisan. */
  assert.match(reportsSrc, /No se ha podido pedir la confirmación para generar el PDF: /);
  assert.match(reportsSrc, /exportPdf\(\)\.catch\(/);
  assert.match(reportsSrc, /No se han podido dibujar los gráficos: /);
});

test("WhatsApp: si preparar el texto falla, avisa y no rechaza en silencio", async () => {
  const avisos = [];
  const record = {};
  Object.defineProperty(record, "title", { get() { throw new Error("boom ficticio"); } });
  const ok = await WA.shareRecord("task", record, {}, { toast: (m) => avisos.push(m) });
  assert.equal(ok, false);
  assert.ok(avisos.some((m) => /No se ha podido preparar el texto para WhatsApp/.test(m)), avisos.join(" | "));
});

/* Datos ficticios abundantes: 300 alumnos, 20.000 clases en 10 años y
   20.000 registros de asistencia. El informe debe calcularse en un
   tiempo razonable y sin disparar la memoria del proceso. */
function datosAbundantes() {
  const students = Array.from({ length: 300 }, (_, i) => ({
    id: "s" + i, title: "Alumno Ficticio " + i, schedule: "Lunes 17:00",
  }));
  const lessons = [], attendance = [];
  for (let i = 0; i < 20000; i++) {
    const date = (2017 + (i % 10)) + "-" + String(1 + (i % 12)).padStart(2, "0") +
      "-" + String(1 + (i % 28)).padStart(2, "0");
    lessons.push({
      id: "l" + i, title: "Alumno Ficticio " + (i % 300), date, time: "17:00",
      duration: "60", subject: "Materia " + (i % 12), amount: "20",
      status: i % 17 ? "Asistió" : "Cancelada", paid: i % 3 ? "Sí" : "No",
      prevCancelled: i % 23 ? "No" : "Sí",
    });
    attendance.push({
      id: "a" + i, lessonId: "l" + i, studentId: "s" + (i % 300),
      studentName: "Alumno Ficticio " + (i % 300),
      status: i % 9 ? "Presente" : "Ausente", date,
    });
  }
  return { students, lessons, attendance };
}

test("informe de clases: rendimiento con 300 alumnos y 20.000 clases ficticias", () => {
  const { students, lessons, attendance } = datosAbundantes();
  for (const period of ["mes", "todo"]) {
    const heapAntes = process.memoryUsage().heapUsed;
    const t0 = performance.now();
    const model = A.classReport(lessons, { period, today: "2026-12-19", students, attendance });
    const ms = performance.now() - t0;
    const heapMB = (process.memoryUsage().heapUsed - heapAntes) / 1048576;
    console.log(`classReport ${period}: ${Math.round(ms)} ms, heap Δ ${heapMB.toFixed(1)} MB, ` +
      `clases ${model.totals.clases}, alumnos ${model.porAlumno.length}, cubetas ${model.evolucion.labels.length}`);
    assert.ok(model.totals.clases > 0);
    assert.ok(ms < 4000, `classReport(${period}) tardó ${Math.round(ms)} ms con datos abundantes`);
    assert.ok(heapMB < 150, `classReport(${period}) disparó el heap ${heapMB.toFixed(1)} MB`);
  }
  const todo = A.classReport(lessons, { period: "todo", today: "2026-12-19", students, attendance });
  assert.equal(todo.porAlumno.length, 300);
  assert.equal(todo.evolucion.labels.length, 120, "10 años por meses");
});

test("informe de clases: rango extremo se agrupa por años, no miles de meses", () => {
  const model = A.classReport([
    { id: "a", title: "Ana Ficticia", date: "1026-01-10", duration: "60", amount: "20", status: "Asistió", paid: "Sí" },
    { id: "b", title: "Ana Ficticia", date: "2026-12-10", duration: "60", amount: "20", status: "Asistió", paid: "Sí" },
  ], { period: "todo", today: "2026-12-19", students: [], attendance: [] });
  assert.equal(model.evolucion.granularity, "ano");
  assert.ok(model.evolucion.labels.length <= 1001, "cubetas por año acotadas");
  assert.equal(model.totals.clases, 2);
});

test("informe de clases: canvas con DPR acotado a 2 (memoria de bitmaps)", () => {
  assert.match(attendanceSrc, /Math\.min\(2, \(typeof window !== "undefined" && window\.devicePixelRatio\)/);
  assert.match(reportsSrc, /Math\.min\(2, \(typeof window !== "undefined" && window\.devicePixelRatio\)/);
});
