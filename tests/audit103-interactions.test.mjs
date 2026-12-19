/* Pruebas de la línea D1 (interacciones, voz y dispatcher) de test.103 —
   segunda auditoría: B-04 (tarea mensual 29-31), B-05 (grabación de voz
   en curso) y B-12 (dispatcher data-action sin rama default).
   Solo datos ficticios. Las funciones puras de scheduling.js se prueban
   directamente; el resto se verifica sobre el código de app.js como
   texto (mismo patrón que tests/audit101-core.test.mjs) y con la
   invariante real de no-duplicado de generateRecurringTasks. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const app = await read("app.js");
const html = await read("index.html");
const schedulingSrc = await read("scheduling.js");

/* Código sin comentarios, para buscar llamadas de verdad. */
const code = app
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[\s;{}])\/\/[^\n]*/gm, "$1");

globalThis.window = globalThis.window || {};
await import("../scheduling.js");
const { MiDiaScheduling } = globalThis.window;

/* Región del manejador [data-toggle] dentro del listener de clic. */
const toggleStart = app.indexOf('closest("[data-toggle]")');
assert.ok(toggleStart > 0, "falta el manejador [data-toggle]");
const toggleRegion = app.slice(toggleStart, toggleStart + 2200);

/* Región del switch(a.dataset.action) del listener de clic. */
const switchStart = app.indexOf("switch(a.dataset.action)");
assert.ok(switchStart > 0, "falta el switch(a.dataset.action)");
const switchRegion = app.slice(switchStart, switchStart + 60000);

/* ---------- B-04 · tarea mensual del día 29-31 ---------- */

test("B-04 nextRepeatDate clampa el mes destino (31 ene -> 28 feb, 31 mar -> 30 abr)", () => {
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-01-31", "Mensual"), "2026-02-28");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-03-31", "Mensual"), "2026-04-30");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-01-30", "Mensual"), "2026-02-28");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-12-31", "Mensual"), "2027-01-31");
  // La cadena sigue desde el día clampado, igual que el generador.
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-02-28", "Mensual"), "2026-03-28");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-01-31", "Diaria"), "2026-02-01");
  assert.equal(MiDiaScheduling.nextRepeatDate("2026-01-31", "Semanal"), "2026-02-07");
});

test("B-04 el manejador [data-toggle] reutiliza nextRepeatDate y ya no usa setMonth", () => {
  assert.match(toggleRegion, /nextRepeatDate\(x\.date\|\|today\(\),x\.repeat,anchorDay\)/);
  assert.doesNotMatch(toggleRegion, /setMonth/);
});

test("B-04 el manejador actualiza lastGenerated y la ocurrencia desplaza el aviso y vacía remindedAt", () => {
  assert.match(toggleRegion, /x\.lastGenerated=nextDate/);
  assert.match(toggleRegion, /lastGenerated:nextDate/);
  assert.match(toggleRegion, /remindedAt:""/);
  // El aviso se desplaza los mismos días que la fecha (misma aritmética
  // que shiftIsoDateTime en scheduling.js).
  assert.match(toggleRegion, /shiftIsoDateTime\(x\.reminderAt,deltaDays\)/);
  // Id determinista como el del generador, para que ni dos clics dupliquen.
  assert.match(toggleRegion, /id:"rec-"\+x\.id\+"-"\+nextDate/);
});

test("B-04 la ocurrencia del 31-01 cae el 28-02 con el aviso desplazado 28 días", () => {
  const origin = {
    id: "t-mensual-ficticia", title: "Pagar la comunidad (ficticia)",
    date: "2026-01-31", repeat: "Mensual", done: false,
    reminderAt: "2026-01-31T09:00:00.000Z", remindedAt: "2026-01-31T09:00:00.000Z",
  };
  const nextDate = MiDiaScheduling.nextRepeatDate(origin.date, origin.repeat);
  assert.equal(nextDate, "2026-02-28");
  const deltaDays = Math.round(
    (Date.parse(nextDate + "T00:00:00Z") - Date.parse(origin.date + "T00:00:00Z")) / 86400000);
  assert.equal(deltaDays, 28);
  const shifted = new Date(Date.parse(origin.reminderAt) + deltaDays * 86400000).toISOString();
  assert.equal(shifted, "2026-02-28T09:00:00.000Z");
});

test("B-04 tras marcarla hecha no se duplica al reiniciar el generador", () => {
  // Estado que deja el manejador: origen con lastGenerated al 28-02 y la
  // ocurrencia ya creada con mismo título, fecha y repetición.
  const tasks = [
    { id: "t-mensual-ficticia", title: "Pagar la comunidad (ficticia)", date: "2026-01-31",
      repeat: "Mensual", done: true, lastGenerated: "2026-02-28",
      reminderAt: "2026-01-31T09:00:00.000Z", remindedAt: "2026-01-31T09:00:00.000Z" },
    { id: "rec-t-mensual-ficticia-2026-02-28", title: "Pagar la comunidad (ficticia)",
      date: "2026-02-28", repeat: "Mensual", done: false, lastGenerated: "2026-02-28",
      reminderAt: "2026-02-28T09:00:00.000Z", remindedAt: "" },
  ];
  const gen = MiDiaScheduling.generateRecurringTasks(tasks, "2026-02-28");
  assert.equal(gen.created.length, 0, "el generador no debe crear la del 28-02 otra vez");
  assert.equal(gen.tasks.length, 2);
  // Y la ocurrencia nueva sí puede avisar: remindedAt vacío.
  assert.equal(gen.tasks[1].remindedAt, "");
  assert.equal(gen.tasks[1].reminderAt, "2026-02-28T09:00:00.000Z");
});

/* ---------- B-05 · grabación de voz en curso ---------- */

test("B-05 (1) no hay bloqueo automático mientras se graba", () => {
  assert.match(code, /function checkInactivity\(\)\{if\(appLocked\|\|!dataKey\|\|voiceRecorder\|\|document\.visibilityState==="hidden"\)return;/);
  const visStart = app.indexOf('addEventListener("visibilitychange"');
  const visRegion = app.slice(visStart, visStart + 1200);
  assert.match(visRegion, /elapsed>=minutes\*60000&&!voiceRecorder/);
});

test("B-05 (1) grabar cuenta como actividad al arrancar y al terminar", () => {
  assert.match(code, /recorder\.start\(\);registerActivity\(\);render\(\);toast\("Grabación iniciada/);
  const onstopStart = app.indexOf("recorder.onstop");
  const onstopRegion = app.slice(onstopStart, onstopStart + 400);
  assert.match(onstopRegion, /registerActivity\(\);/);
});

test("B-05 (2) salir del Diario o pulsar otra acción pide confirmación con el diálogo propio", () => {
  assert.match(code, /async function setActive\(id\)/);
  assert.match(code, /if\(active==="diary"&&id!=="diary"&&voiceRecorder\)\{if\(!\(await confirmDialog\("Hay una grabación de voz en curso\. Si sales del Diario/);
  assert.match(code, /if\(active==="diary"&&a\.dataset\.action!=="toggle-voice-recording"&&voiceRecorder\)\{if\(!\(await confirmDialog\("Hay una grabación de voz en curso\. Si continúas,/);
  // El botón de grabar/detener sigue exento: detener no pide confirmación.
  assert.match(code, /a\.dataset\.action!=="toggle-voice-recording"/);
  // Nunca confirm()/prompt()/alert() nativos en app.js.
  assert.doesNotMatch(code, /[^a-zA-Z]confirm\s*\(/);
  assert.doesNotMatch(code, /[^a-zA-Z]prompt\s*\(/);
  assert.doesNotMatch(code, /[^a-zA-Z]alert\s*\(/);
});

test("B-05 (3) el bloqueo guarda el audio parcial en vez de descartarlo", () => {
  assert.match(code, /function stopVoiceRecordingForLock\(\)\{/);
  assert.match(code, /function clearPrivateViews\(\)\{try\{if\(typeof window!=="undefined"&&window\.MiDiaSecurity&&MiDiaSecurity\.stopAllSpeech\)MiDiaSecurity\.stopAllSpeech\(\)\}catch\(e\)\{\}stopVoiceRecordingForLock\(\);/);
  // clearPrivateViews ya no descarta la grabación.
  assert.doesNotMatch(code, /function clearPrivateViews\(\)\{discardVoiceRecording\(\);/);
  // onstop solo descarta si el descarte fue explícito o se perdió la sesión:
  // salir del Diario o estar bloqueado ya no tira el audio.
  const onstopStart = app.indexOf("recorder.onstop");
  const onstopRegion = app.slice(onstopStart, onstopStart + 400);
  assert.match(onstopRegion, /if\(state\.discard\|\|dataKey!==sessionKey\)/);
  assert.doesNotMatch(onstopRegion, /active!=="diary"/);
  assert.doesNotMatch(onstopRegion, /appLocked/);
  // El descarte explícito sigue existiendo para los casos confirmados.
  assert.match(code, /function discardVoiceRecording\(\)\{const state=voiceRecorder;if\(!state\)return;state\.discard=true;/);
});

/* ---------- B-12 · dispatcher data-action con rama default ---------- */

test("B-12 el switch tiene rama default con toast nombrando la acción", () => {
  assert.match(switchRegion, /default:toast\("Acción no disponible: "\+a\.dataset\.action\);break/);
});

test("B-12 toda data-action del HTML/JS tiene su case en el dispatcher", async () => {
  const jsFiles = (await readdir(new URL("..", import.meta.url)))
    .filter((f) => f.endsWith(".js"));
  const sources = [html, app];
  for (const f of jsFiles) {
    if (f === "app.js") continue;
    sources.push(await read(f));
  }
  const actions = new Set();
  for (const src of sources) {
    // data-action="x" en HTML y data-action=\"x\" en cadenas JS.
    for (const m of src.matchAll(/data-action=(?:\\?"|")([a-z0-9-]+)(?:\\?"|")/g)) {
      actions.add(m[1]);
    }
  }
  // Acciones dinámicas del Asesor (data-action="'+i.action+'") no son
  // literales: se excluyen por el filtro [a-z0-9-]+ de arriba.
  assert.ok(actions.size >= 60, "se esperaban decenas de acciones, hay " + actions.size);
  const cases = new Set([...switchRegion.matchAll(/case"([a-z0-9-]+)":/g)].map((m) => m[1]));
  const missing = [...actions].filter((a) => !cases.has(a));
  assert.deepEqual(missing, [], "acciones sin case en el dispatcher: " + missing.join(", "));
  // La acción desconocida cae en default (ya comprobado arriba): ninguna
  // acción válida queda sin rama.
  assert.ok(cases.has("profile"), "el case profile existe");
  assert.ok(cases.has("toggle-voice-recording"), "el case de voz existe");
});

test("B-12 nextRepeatDate existe (con día ancla desde test.106)", () => {
  assert.match(schedulingSrc, /function nextRepeatDate\(dateKey, repeat, anchorDay\)\{/);
});
