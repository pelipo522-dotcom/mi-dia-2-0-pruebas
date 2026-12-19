/* Pruebas de la línea A (núcleo app.js) de test.101 — auditoría A-01..A-33.
   Leen app.js y styles.css como texto y ejecutan las funciones puras del
   bloque PURE de app.js en un contexto aislado, como hace
   tests/security-static.test.mjs. Solo datos ficticios. */
process.env.TZ = "Europe/Madrid";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, css] = await Promise.all([read("app.js"), read("styles.css")]);

/* Código sin comentarios, para buscar llamadas nativas de verdad. */
const code = app
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[\s;{}])\/\/[^\n]*/gm, "$1");

function pureHelpers() {
  const m = app.match(/\/\* PURE-START \*\/([\s\S]*?)\/\* PURE-END \*\//);
  assert.ok(m, "Falta el bloque de funciones puras");
  const ctx = {};
  vm.runInNewContext(m[1], ctx);
  return ctx;
}

const { habitBestStreak, taskStepsProgress, shiftPeriodCounts } = pureHelpers();

/* ---------- A-08: habitBestStreak no se rompe con el cambio de hora ---------- */
test("A-08 la zona horaria del test es Europe/Madrid y el 29-03-2026 dura 23 h", () => {
  const diff = new Date("2026-03-29T12:00:00") - new Date("2026-03-28T12:00:00");
  assert.equal(diff, 82800000, "sin DST la diferencia sería 86400000 y el test no probaría nada");
  const diffOct = new Date("2026-10-25T12:00:00") - new Date("2026-10-24T12:00:00");
  assert.equal(diffOct, 90000000, "el 25-10-2026 dura 25 h");
});

test("A-08 habitBestStreak da 2 con hábito el 28 y el 29-03-2026 (cambio a horario de verano)", () => {
  assert.equal(habitBestStreak({ "2026-03-28": true, "2026-03-29": true }), 2);
});

test("A-08 habitBestStreak da 2 con hábito el 24 y el 25-10-2026 (cambio a horario de invierno)", () => {
  assert.equal(habitBestStreak({ "2026-10-24": true, "2026-10-25": true }), 2);
});

test("A-08 habitBestStreak sigue contando 3 días seguidos y se corta con un hueco", () => {
  assert.equal(habitBestStreak({ "2026-12-01": true, "2026-12-02": true, "2026-12-03": true }), 3);
  assert.equal(habitBestStreak({ "2026-12-01": true, "2026-12-02": true, "2026-12-04": true }), 2);
});

/* ---------- A-03: sin confirm()/prompt()/alert() nativos ---------- */
test("A-03 app.js no tiene confirm(), prompt() ni alert() nativos fuera de comentarios", () => {
  assert.ok(!/\bconfirm\s*\(/.test(code), "queda un confirm() nativo");
  assert.ok(!/\bprompt\s*\(/.test(code), "queda un prompt() nativo");
  assert.ok(!/\balert\s*\(/.test(code), "queda un alert() nativo");
  assert.ok(!/window\.confirm/.test(code), "queda window.confirm");
  assert.ok(!/window\.prompt/.test(code), "queda window.prompt");
});

test("A-03 confirmDialog ya no degrada a window.confirm: avisa y resuelve false", () => {
  assert.ok(!app.includes("window.confirm"), "confirmDialog aún usa window.confirm");
  assert.ok(app.includes('toast("No se pudo mostrar el diálogo de confirmación.")'), "falta el aviso cuando falta #confirmDialog");
});

test("A-03 los 4 confirm() antiguos ahora usan confirmDialog", () => {
  assert.ok(app.includes('await confirmDialog("La bóveda actual se sustituirá'), "importar bóveda sigue con confirm()");
  assert.ok(app.includes('await confirmDialog("La descarga se ha iniciado.'), "confirmar copia sigue con confirm()");
  assert.ok(app.includes('await confirmDialog("Esta es una copia antigua SIN CIFRAR.'), "restaurar copia antigua sigue con confirm()");
  assert.ok(app.includes('await confirmDialog("Se ha preparado y descargado una copia cifrada del estado actual.'), "restaurar con respaldo sigue con confirm()");
});

/* ---------- A-04: diálogo propio de texto para adjuntos ---------- */
test("A-04 existe promptTextDialog con límite y se usa con 200 y 500 caracteres", () => {
  assert.ok(app.includes("function promptTextDialog(title,label,initial,maxLength)"), "falta promptTextDialog");
  assert.ok(app.includes('promptTextDialog("Etiquetas del archivo"'), "etiquetas no usan el diálogo propio");
  assert.ok(app.includes('promptTextDialog("Nota del archivo"'), "nota no usa el diálogo propio");
  assert.ok(app.includes(',item.tags||"",200)'), "el límite de etiquetas debe ser 200");
  assert.ok(app.includes(',item.caption||"",500)'), "el límite de la nota debe ser 500");
  assert.ok(app.includes('maxlength="'), "el diálogo debe aplicar maxlength");
});

/* ---------- A-01: Bóveda, centinela "new" ---------- */
test("A-01 «Nueva entrada» usa el centinela new y dibuja el editor con título Nueva entrada", () => {
  assert.ok(app.includes('vaultEditId="new"'), "el botón «Nueva entrada» no pone vaultEditId=\"new\"");
  assert.ok(app.includes('vaultEditId==="new"?{}'), "vaultPage no dibuja el editor cuando es nueva");
  assert.ok(app.includes('vaultEditId==="new"?"Nueva entrada":"Editar entrada"'), "el título del editor no distingue nueva de edición");
});

test("A-01 submitVaultEntry genera un UUID cuando vaultEditId es new y nunca usa new como id", () => {
  assert.ok(app.includes('(vaultEditId&&vaultEditId!=="new")?vaultEditId:'), "submitVaultEntry puede usar \"new\" como id");
});

/* ---------- A-02 / A-19: dispatcher ---------- */
test("A-02 el avatar de Perfil abre Mi espacio", () => {
  assert.ok(app.includes('case"profile":setActive("space")'), "falta case \"profile\" con setActive(\"space\")");
});

test("A-19 el dispatcher tiene default con toast", () => {
  assert.ok(app.includes('default:toast("Acción no disponible: "+a.dataset.action)'), "falta el default del dispatcher");
});

/* ---------- A-05 / A-12 / A-13 / A-14: borrado total ---------- */
test("A-05 wipeAllData acumula fallos por paso y no recarga si algo falla", () => {
  assert.ok(app.includes("const failures=[]"), "wipeAllData no acumula fallos");
  assert.ok(app.includes('failures.push("archivos adjuntos")'), "falta el paso de adjuntos");
  assert.ok(app.includes('failures.push("bóveda privada")'), "falta el paso de bóveda");
  assert.ok(app.includes('failures.push("datos cifrados")'), "falta el paso de datos cifrados");
  assert.ok(app.includes('if(failures.length){toast("No se pudieron borrar: "'), "falta el toast de error con los pasos");
  assert.ok(!/req\.onblocked=\(\)=>resolve\(\)/.test(app), "onblocked sigue resolviendo en silencio");
});

test("A-12 wipeAllData limpia las claves propias de localStorage", () => {
  for (const key of ["midia20_data", "mi-dia-currency-rates-v1", "mi-dia-memory-best", "mi-dia-quiz-best"]) {
    assert.ok(app.includes(`"${key}"`), `falta la clave ${key} en el borrado`);
  }
  assert.ok(app.includes("for(const key of WIPE_LOCAL_STORAGE_KEYS){try{localStorage.removeItem(key)}"), "falta el bucle de limpieza de localStorage");
});

test("A-13 wipeAllData pide la contraseña maestra y la verifica antes de borrar", () => {
  assert.ok(app.includes('requestBackupPassword("Borrar todos los datos"'), "falta pedir la contraseña maestra");
  // B-40 (test.105): la verificación pasa por verifyMasterPassword,
  // con el bloqueo por intentos del desbloqueo.
  assert.ok(app.includes("MiDiaSecurity.verifyMasterPassword(password)"), "la contraseña no se verifica con bloqueo por intentos");
  assert.ok(app.includes('"La contraseña maestra no es correcta. No se ha borrado nada."'), "falta el aviso de contraseña incorrecta");
});

test("A-14 el borrado borra el registro de seguridad y el bloqueo avisa de cerrar pestañas", () => {
  assert.ok(app.includes("function deleteSecurityRecord()"), "falta deleteSecurityRecord");
  assert.ok(app.includes('tx.objectStore("security").delete("auth")'), "no se borra la clave auth del store security");
  assert.ok(app.includes("Cierra las demás pestañas de Mi Todo y repite el borrado"), "falta el aviso de bloqueo");
});

/* ---------- A-06: panel de acciones rápidas ---------- */
test("A-06 setActive cierra el panel de acciones rápidas y hay cierre al tocar fuera", () => {
  assert.ok(app.includes('const quickAddPanel=document.getElementById("globalQuickAdd");if(quickAddPanel)quickAddPanel.hidden=true;'), "setActive no cierra el panel");
  assert.ok(app.includes('if(e.target.closest("#globalQuickAdd")||e.target.closest(\'[data-action="global-add"]\'))return;panel.hidden=true;'), "falta el cierre al tocar fuera del panel");
});

/* ---------- A-15: tiempo ---------- */
test("A-15 fetchForecast redondea lat/lon a 2 decimales y la tarjeta avisa del envío", () => {
  assert.ok(app.includes("lat=Math.round(Number(lat)*100)/100;lon=Math.round(Number(lon)*100)/100;"), "no se redondean las coordenadas");
  assert.ok(app.includes("Tus coordenadas redondeadas se envían solo a Open-Meteo para darte la previsión y no se guardan; la previsión sí queda guardada cifrada."), "falta la frase visible en la tarjeta del tiempo");
});

/* ---------- A-17: select del Asesor a 16px ---------- */
test("A-17 styles.css sube el select de velocidad del Asesor a 16px en móvil", () => {
  const advisorRule = ".advisor-voice-option select{font-size:16px}";
  const anchorRule = ".module-filter input,.module-filter .search-input{font-size:16px}";
  const ai = css.indexOf(advisorRule);
  const anchor = css.indexOf(anchorRule);
  assert.ok(ai > 0, "falta la regla a 16px");
  assert.ok(anchor > 0 && ai > anchor && ai - anchor < 200, "la regla no está junto a las demás correcciones a 16px");
  const mediaStart = css.lastIndexOf("@media(max-width:650px){", anchor);
  assert.ok(mediaStart >= 0, "no hay @media(max-width:650px) antes de la corrección");
  const between = css.slice(mediaStart, ai);
  assert.ok(!between.split("\n").some((line) => line === "}"), "la regla no está dentro del mismo @media(max-width:650px)");
});

/* ---------- A-18: código muerto ---------- */
test("A-18 blobToBase64 se eliminó; taskStepsProgress y shiftPeriodCounts se conservan porque las usan los tests", () => {
  assert.ok(!code.includes("function blobToBase64"), "blobToBase64 sigue definida");
  assert.ok(!code.includes("blobToBase64("), "queda una llamada a blobToBase64");
  assert.equal(typeof taskStepsProgress, "function", "taskStepsProgress se borró por error");
  assert.equal(typeof shiftPeriodCounts, "function", "shiftPeriodCounts se borró por error");
  assert.deepEqual(JSON.parse(JSON.stringify(taskStepsProgress({ steps: [{ done: true }, { done: false }] }))), { done: 1, total: 2 });
});

/* ---------- A-20 / A-21 / A-25 / A-26 ---------- */
test("A-20 el fallo del registro del SW avisa con toast", () => {
  assert.ok(app.includes('toast("No se pudo activar el modo sin conexión.'), "el catch del registro del SW sigue vacío");
});

test("A-21 tripBudgetBlock avisa con nota visible y console.warn cuando falla el módulo", () => {
  assert.ok(app.includes('console.warn("Presupuesto de viaje:",error)'), "falta console.warn en tripBudgetBlock");
  assert.ok(app.includes("No se pudo cargar el detalle del presupuesto; se muestra el cálculo básico."), "falta la nota visible del fallback");
});

test("A-25 «Actualizar ahora» solo recarga con SW en espera y si no, fuerza update y avisa", () => {
  assert.ok(!app.includes('if(reg&&reg.waiting)reg.waiting.postMessage({type:"SKIP_WAITING"})}catch(e){}location.reload()'), "apply-update sigue recargando siempre");
  assert.ok(app.includes("await reg.update()"), "apply-update no fuerza reg.update()");
  assert.ok(app.includes('toast("Ya tienes la última versión instalada.")'), "falta avisar de que ya está actualizada");
});

test("A-26 el dictado del Asesor avisa de que el audio puede ir a los servidores del navegador", () => {
  assert.ok(app.includes("El dictado usa el reconocimiento de voz del navegador y puede enviar el audio a sus servidores."), "falta la frase del dictado");
  assert.ok(app.includes("(window.SpeechRecognition||window.webkitSpeechRecognition)?"), "la frase debe mostrarse solo cuando el dictado está disponible");
});

/* ---------- A-27 / A-28: texto de privacidad ---------- */
test("A-27/A-28 Ajustes explica los proxies públicos y lo guardado sin cifrar", () => {
  assert.ok(app.includes("proxies públicos proxy.cors.dev y AllOrigins"), "falta la frase de los proxies");
  assert.ok(app.includes("que ven tu IP y la dirección pública del RSS"), "falta qué ven los proxies");
  assert.ok(app.includes("Guardado sin cifrar en este dispositivo:</b> los tipos de cambio, las mejores puntuaciones"), "falta la frase de tipos de cambio y puntuaciones");
  assert.ok(app.includes("número de tu décimo con la fecha del sorteo"), "falta declarar el décimo a la API de loterías");
  assert.ok(app.includes("a Nominatim (OpenStreetMap)"), "falta declarar Nominatim");
});

/* ---------- A-33: «A la compra» en todas las recetas ---------- */
test("A-33 itemRow muestra «A la compra» en todas las recetas, no solo en favoritas", () => {
  assert.ok(app.includes('(k==="recipes"?\'<button class="item-action" data-recipe-shop="\'+esc(x.id)+\'">＋ A la compra</button>\':"")'), "falta el botón en la lista principal de recetas");
  assert.ok(app.includes('data-recipe-shop'), "falta el manejador data-recipe-shop");
});

/* ---------- A-34 (NUEVO, hallado en la verificación de la línea D):
   prepareBackup rechazaba cualquier copia creada por la propia app porque
   sudokuGame y currencyRates (null u objeto en defaults()) no son colecciones
   y la validación exigía un array de objetos. La restauración fallaba siempre
   con «Colección no válida: sudokuGame». Ahora son estado escalar: null u
   objeto se conservan, cualquier otro tipo se rechaza. ---------- */
function extractBlock(src, start) {
  const i = src.indexOf(start);
  assert.ok(i >= 0, "no se encontró: " + start);
  let depth = 0, j = i;
  for (; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}") { depth--; if (depth === 0) { j++; break; } }
  }
  // defaults() termina en "});" y prepareBackup en "}": incluir el cierre.
  let end = j;
  if (src[end] === ")") end++;
  if (src[end] === ";") end++;
  return src.slice(i, end);
}

test("A-34 prepareBackup acepta la copia que crea la propia app (sudokuGame y currencyRates nulos)", () => {
  const ctx = {};
  vm.runInNewContext(
    extractBlock(app, "const defaults=()=>({") + "\n" + extractBlock(app, "function prepareBackup(raw){") + "\nthis.__fns={defaults,prepareBackup};",
    ctx
  );
  const { defaults, prepareBackup } = ctx.__fns;
  const base = defaults();
  const candidate = { app: "Mi Día 2.0", data: { ...base, tasks: [{ id: "t1", title: "Tarea ficticia" }] } };
  const out = prepareBackup(candidate).data;
  assert.equal(out.tasks.length, 1, "la tarea ficticia debe sobrevivir a la restauración");
  assert.equal(out.sudokuGame, null, "sudokuGame nulo debe aceptarse");
  assert.equal(out.currencyRates, null, "currencyRates nulo debe aceptarse");
  const withState = { app: "Mi Día 2.0", data: { ...base, sudokuGame: { grid: [] }, currencyRates: { base: "EUR", rates: {} } } };
  const out2 = prepareBackup(withState).data;
  assert.deepEqual(out2.sudokuGame, { grid: [] }, "una partida guardada debe conservarse");
  assert.deepEqual(out2.currencyRates, { base: "EUR", rates: {} }, "los tipos guardados deben conservarse");
  assert.throws(
    () => prepareBackup({ app: "Mi Día 2.0", data: { ...base, sudokuGame: "roto" } }),
    /Estado no válido: sudokuGame/,
    "un estado escalar roto debe seguir rechazándose"
  );
  assert.throws(
    () => prepareBackup({ app: "Mi Día 2.0", data: { ...base, tasks: "roto" } }),
    /Colección no válida: tasks/,
    "una colección rota debe seguir rechazándose"
  );
});
