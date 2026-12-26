import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { parseRssFeed, buildHomeRecord, buildSportsRecord, isFreshRobotNews, homePublishDecision } from "../scripts/fetch-news.mjs";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [security, app, html, css, sw, db, sports, scanner, lottery, script, wa, backup97] = await Promise.all([
  read("security.js"), read("app.js"), read("index.html"),
  read("styles.css"), read("sw.js"), read("db.js"), read("sports.js"), read("document-scanner.js"), read("lottery.js"),
  read("scripts/fetch-news.mjs"), read("whatsapp-share.js"), read("backup97.js")
]);

test("el PIN solo acepta entre cuatro y seis cifras", () => {
  assert.match(security, /\/\^\\d\{4,6\}\$\//);
});

test("el verificador efímero usa PBKDF2-HMAC-SHA-256", () => {
  assert.match(security, /name: "PBKDF2", hash: "SHA-256", salt, iterations: 120000/);
  assert.match(security, /let quickPinVerifier = null;/);
  assert.match(security, /let quickPinSalt = null;/);
  assert.doesNotMatch(security, /saveSecurityConfig\([^)]*quickPin/i);
});

test("el bloqueo invalida operaciones de autenticación que siguen pendientes", () => {
  assert.match(security, /let sessionGeneration = 0;/);
  assert.match(security, /function assertSessionCurrent\(generation\)/);
  assert.match(security, /function lock\(\)\s*\{\s*sessionGeneration\+\+;\s*activeKey = null;\s*clearQuickPin\(\);/);
  assert.match(security, /assertSessionCurrent\(generation\)/);
  assert.match(security, /saveSecurityConfig\([\s\S]*?assertSessionCurrent\(generation\);[\s\S]*?activeKey = dataKey/);
  assert.match(security, /clearLegacyAttachments\(\)[\s\S]*?assertSessionCurrent\(generation\);[\s\S]*?activeKey = dataKey/);
  assert.match(security, /await MiDiaMigrationStorage\.clearLegacyAttachments\(\);\s*assertSessionCurrent\(generation\)/);
  assert.match(security, /await MiDiaStorage\.saveSecurityConfig\([\s\S]{0,130}assertSessionCurrent\(generation\)/);
});

test("la verificación y configuración del PIN no pueden reactivar una sesión bloqueada", () => {
  assert.match(security, /let quickPinGeneration = 0;/);
  assert.match(security, /activeKey !== sessionKey \|\| generation !== quickPinGeneration/);
  assert.match(security, /verifier !== quickPinVerifier \|\| salt !== quickPinSalt/);
  assert.match(security, /quickPinGeneration\+\+/);
});

test("cinco intentos fallidos activan una espera temporal", () => {
  assert.match(security, /quickPinAttempts >= 5/);
  assert.match(security, /Date\.now\(\) \+ 30000/);
});

test("la interfaz permite configurar y quitar PIN", () => {
  assert.match(app, /data-action="save-pin"/);
  assert.match(app, /data-action="clear-pin"/);
  assert.match(app, /id="quickPinEntry"/);
  assert.match(html, /id="sessionLockGate"/);
});

test("el bloqueo automático ofrece los intervalos previstos", () => {
  for (const minutes of [0, 1, 5, 10, 15]) {
    assert.ok(app.includes('value="' + minutes + '"'), "Falta el intervalo " + minutes);
  }
  assert.match(app, /setInterval\(checkInactivity,10000\)/);
});

test("el inicio de aplicación descarta resultados de una sesión anterior", () => {
  assert.match(app, /let data=.*appLifecycle=0/);
  assert.match(app, /const lifecycle=\+\+appLifecycle/);
  assert.match(app, /if\(lifecycle!==appLifecycle\)\{return\}/);
  assert.doesNotMatch(app, /if\(lifecycle!==appLifecycle\)\{MiDiaSecurity\.lock\(\)/);
  assert.match(app, /appLifecycle\+\+;needsReauth=true/);
});

test("al perder la página se destruye la sesión y al volver se autentica", () => {
  assert.match(app, /addEventListener\("pagehide",\(\)=>\{appLifecycle\+\+;needsReauth=true;MiDiaSecurity\.lock\(\);dataKey=null/);
  assert.match(app, /addEventListener\("pageshow",\(\)=>\{if\(needsReauth\)/);
  assert.match(app, /if\(needsReauth\)\{needsReauth=false;startApp\(\);return\}/);
});

test("la pantalla de bloqueo tiene estilos y no tapa controles con una capa oculta", () => {
  assert.match(css, /#sessionLockGate\{z-index:2100\}/);
  assert.match(html, /id="securityGate"/);
  assert.match(html, /id="backupPasswordGate"/);
});

test("los datos y adjuntos cifrados siguen usando IndexedDB", () => {
  assert.match(db, /secureData/);
  assert.match(db, /secureAttachments/);
  assert.match(app, /MiDiaStorage\.saveEncryptedData\(key,snapshot,knownDataVersion\)/);
  assert.match(app, /MiDiaStorage\.saveEncryptedAttachment|MiDiaStorage\.saveEncryptedAttachment/);
});

test("la caché del service worker corresponde a la versión enlazada", () => {
  assert.match(sw, /mi-dia-2-0-v225/);
  assert.ok(html.includes("styles.css?v=69"));
  assert.ok(html.includes("app.js?v=181"));
});


test("la aplicación incluye los doce módulos acordados", () => {
  for (const id of ["home","calendar","habits","finance","diary","shopping","classes","projects","space","files","sports","shifts"]) {
    assert.ok(app.includes('id:"' + id + '"') || app.includes('case"' + id + '"'), "Falta el módulo " + id);
  }
  assert.ok(app.includes("function sportsPage()"));
  assert.ok(app.includes("function shiftsPage()"));
});

test("los ciclos de turnos validan patrón T/D y limitan la generación a 366 días", () => {
  assert.ok(app.includes('pattern.some(x=>x!=="T"&&x!=="D")'));
  assert.ok(app.includes("days>366"));
  assert.ok(app.includes("data.settings.shiftCycle"));
  assert.ok(app.includes('kind:isWork?"Trabajo":"Descanso"'));
});

test("Deportes y Turnos forman parte de colecciones locales exportables", () => {
  assert.ok(app.includes("sports:[],shifts:[]"));
  assert.ok(app.includes('sports:"sports",shifts:"shifts"'));
});


test("la exportación de calendario incluye eventos y turnos, también nocturnos", () => {
  assert.ok(app.includes('records("shifts").forEach(x=>add(x,"shift"))'));
  assert.ok(app.includes('if(endDate===x.date&&endTime<=startTime)'));
  assert.ok(app.includes("DTSTART;VALUE=DATE:"));
  assert.ok(app.includes("escapeIcs"));
});

test("los resúmenes muestran los datos específicos de deportes y turnos", () => {
  assert.ok(app.includes('x.homeTeam+" vs "+x.awayTeam'));
  assert.ok(app.includes('formatTime24(x.startTime)+"–"+formatTime24(x.endTime)'));
});


test("Hábitos incorpora registros manuales de bienestar y los guarda en una colección local", () => {
  assert.ok(app.includes('wellbeing:[["title"'));
  assert.ok(app.includes('wellbeing:"wellbeing"'));
  assert.ok(app.includes("function wellbeingPage()"));
  assert.ok(app.includes('if(active==="habits")view.innerHTML+=routinePage()+wellbeingPage()'));
  assert.ok(app.includes("wellbeing:[]"));
});


test("los registros de bienestar muestran cantidad, unidad y duración", () => {
  assert.ok(app.includes('String(x.value)+(x.unit?" "+x.unit:"")'));
  assert.ok(app.includes('x.duration+" min"'));
});


test("las rutinas de mañana y noche se guardan en la colección local cifrada", () => {
  assert.ok(app.includes('routines:[["title","Nombre de la rutina"'));
  assert.ok(app.includes('routines:"routines"'));
  assert.ok(app.includes("routines:[]"));
  assert.ok(app.includes("routineChecks:{}"));
  assert.ok(app.includes('data-routine="'));
  assert.ok(app.includes('section("Mañana")+section("Noche")'));
});

test("el seguimiento de hábitos muestra rachas y cumplimiento semanal", () => {
  assert.ok(app.includes("function habitStreak(id)"));
  assert.ok(app.includes("Cumplimientos · 7 días"));
  assert.ok(app.includes("Racha: '+streak+' '+plural(streak,\"día\",\"días\")"));
});

test("bienestar resume sueño y actividad y documenta el límite de Apple Salud en PWA", () => {
  assert.ok(app.includes("function wellbeingDuration(x)"));
  assert.ok(app.includes("Sueño medio"));
  assert.ok(app.includes("Apple Salud y Apple Watch"));
  assert.ok(app.includes("Mi Todo no accede directamente a HealthKit"));
  assert.match(css, /\.routine-row/);
});

test("la versión de prueba y la caché se incrementan al ampliar hábitos", () => {
  assert.match(sw, /mi-dia-2-0-v225/);
  assert.ok(html.includes("app.js?v=181"));
});


test("las copias cifradas conservan las comprobaciones diarias de las rutinas", () => {
  assert.ok(app.includes('key==="settings"||key==="habitChecks"||key==="habitReminders"||key==="routineChecks"'));
  assert.ok(app.includes("clean.routineChecks=candidate.routineChecks"));
  assert.ok(app.includes("routineChecks:loaded.routineChecks||{}"));
  assert.ok(app.includes("clean.habitReminders=candidate.habitReminders"));
  assert.ok(app.includes("habitReminders:loaded.habitReminders||{}"));
});

test("el módulo Deportes integra fuentes públicas y caché en la configuración local", () => {
  assert.match(html, /sports\.js\?v=33/);
  assert.match(app, /MiDiaSports\.mount\(sportsRoot/);
  assert.match(app, /function sportsPage\(\)\{return '<div id="sportsHubRoot"><\/div>'\}/);
  assert.match(sw, /mi-dia-2-0-v225/);
  assert.match(sw, /"\.\/sports\.js"/);
  assert.match(sports, /NEWS_FEEDS/);
  assert.match(sports, /proxy\.cors\.dev/);
  assert.match(sports, /STANDING_LEAGUES/);
  assert.match(sports, /lookuptable\.php/);
  assert.match(sports, /data-status-filter/);
  assert.match(sports, /teamStats/);
  assert.match(sports, /Estadísticas del partido/);
  assert.match(sports, /MARCA/);
  assert.match(sports, /Mundo Deportivo/);
  assert.match(sports, /Relevo/);
  assert.match(sports, /Noticias deportivas/);
  assert.match(sports, /site\.api\.espn\.com/);
  assert.match(sports, /api\.openf1\.org\/v1\/meetings/);
  assert.match(sports, /thesportsdb\.com\/api\/v1\/json\/123\/eventsday/);
  assert.match(sports, /favoriteTeams/);
  assert.match(sports, /favoriteCompetitions/);
  assert.match(sports, /await persistSettings\(mountedSettings\)/);
});
test("el centro deportivo conserva los datos manuales y no promete actualizaciones en segundo plano", () => {
  assert.match(sports, /Mis eventos guardados/);
  assert.match(sports, /no hay actualización en segundo plano/);
  assert.match(sports, /Mostrando la última descarga/);
  assert.match(sports, /rel="noopener noreferrer"/);
});


test("los calendarios deportivos consultan una ventana de 30 días y todas las ligas disponibles", () => {
  assert.match(sports, /localDate\(offset\+29\)/);
  assert.match(sports, /Array\.from\(\{length:30\}/);
  assert.match(sports, /const leagueNames=new Map\(\(sport\.leagues\|\|\[\]\)\.map/);
  assert.match(sports, /years=\[\.\.\.new Set\(\[start\.getFullYear\(\),end\.getFullYear\(\)\]\)\]/);
  assert.match(sports, /Mis eventos guardados/);
});


test("la creación rápida global permite abrir formularios desde cualquier módulo",()=>{assert.match(html,/data-action="global-add"/);assert.match(html,/id="globalQuickAdd"/);assert.match(app,/case"global-add"/);assert.match(app,/case"global-add-close"/)});
test("los registros admiten etiquetas y favoritos de forma transversal",()=>{assert.match(app,/name="tags"/);assert.match(app,/name="favorite"/);assert.match(app,/x.favorite/)});
test("las tareas recurrentes generan su siguiente ocurrencia al completarse",()=>{assert.match(app,/x.repeat&&x.repeat!=="No se repite"/);assert.ok(app.includes("MiDiaScheduling.nextRepeatDate(x.date||today(),x.repeat,anchorDay)"),"la siguiente ocurrencia debe calcularla nextRepeatDate con día ancla (test.106)");assert.ok(app.includes("!records(\"tasks\").some(t=>t.title===x.title&&t.date===nextDate&&!t.done)"),"no debe duplicar la siguiente ocurrencia");assert.doesNotMatch(app,/next.setMonth\(next.getMonth\(\)\+1\)/)});
test("el inicio muestra tareas vencidas o con fecha de hoy",()=>{assert.ok(app.includes('dueTasks=records("tasks")'));assert.match(app,/due-alert-card/)});
test("se amplían los campos de alumnos, clases, finanzas, recetas, viajes y documentos",()=>{for(const k of ["guardianPhone","topic","paidBy","expiryDate","reservation","prepMinutes"])assert.ok(app.includes(k),k)});

test("el calendario ofrece vistas mensual, semanal y diaria con tareas, eventos y turnos",()=>{assert.match(app,/data-calendar-mode="month"/);assert.match(app,/data-calendar-mode="week"/);assert.match(app,/data-calendar-mode="day"/);assert.match(app,/calendar-week-list/);assert.match(app,/records\("shifts"\)\.filter\(x=>x\.date===key\)/)});

test("la meteorología utiliza Open-Meteo y guarda la última consulta en datos locales",()=>{assert.match(app,/geocoding-api\.open-meteo\.com/);assert.match(app,/api\.open-meteo\.com\/v1\/forecast/);assert.match(app,/weatherCache/);assert.match(app,/renderWeather/)});
test("las noticias se agrupan por Málaga, Andalucía y España y guardan caché local",()=>{assert.match(app,/Málaga y provincia/);assert.match(app,/Andalucía/);assert.match(app,/España/);assert.match(app,/news.google.com\/rss\/search/);assert.match(app,/newsCache/);assert.match(app,/renderNews/);assert.match(app,/id="dailyNews"/)});

test("el calendario permite importar y exportar archivos iCalendar",()=>{assert.match(html,/id="icsPicker"/);assert.match(app,/function importICSFile\(/);assert.match(app,/data-action="import-ics"/);assert.match(app,/function exportICS\(/);assert.match(app,/DTSTART;VALUE=DATE:/)});
test("los informes pueden imprimirse o guardarse como PDF desde el navegador",()=>{assert.match(app,/data-action="print-report"/);assert.match(app,/case"print-report":\{if\(!\(await confirmPlainExport\("el PDF o la impresión de esta vista"\)\)\)\{toast\("Impresión cancelada\."\);break\}window\.print\(\)/);assert.match(css,/@media print/)});

test("Compras incluye despensa, caducidades y generación de lista desde recetas",()=>{assert.match(app,/pantry:\[\]/);assert.match(app,/function generateShoppingList\(/);assert.match(app,/data-action="generate-shopping-list"/);assert.match(app,/expiryDate/);assert.match(app,/recipeName/)});
test("Clases particulares incluye evaluaciones y cálculo de evolución",()=>{assert.match(app,/evaluations:\[\]/);assert.match(app,/function classesPage\(/);assert.match(app,/Nota media normalizada/);assert.ok(app.includes('addBtn("evaluations"'))});

test("Finanzas calcula presupuestos del mes y compensación de gastos compartidos",()=>{assert.match(app,/function financePage\(/);assert.match(app,/splitPercent/);assert.match(app,/Saldo compartido|Reparto de gastos compartidos/);assert.match(app,/const shared=expenses/);assert.match(app,/b\.month===month/)});

test("la navegación mensual evita saltos por desbordamiento en meses de 28, 30 o 31 días",()=>{assert.match(app,/calendarDate\.setDate\(1\);calendarDate\.setMonth\(calendarDate\.getMonth\(\)-1\)/);assert.match(app,/calendarDate\.setDate\(1\);calendarDate\.setMonth\(calendarDate\.getMonth\(\)\+1\)/)});

test("las plantillas de WhatsApp requieren revisar y confirmar antes de abrir la aplicación",()=>{assert.match(app,/async function createWhatsAppTemplate\(/);assert.match(app,/buildClassReminderText\(next,/);assert.match(app,/openWhatsAppShare\(text,\{confirm:confirmDialog,toast:toast\}\)/);assert.doesNotMatch(app,/window\.prompt\("Revisa o modifica el mensaje/);assert.doesNotMatch(app,/if\(!confirm\("¿Abrir WhatsApp/);});

test("el calendario incluye festivos oficiales de Andalucía y Marbella 2027 y permite registrar vacaciones por periodo",()=>{assert.match(app,/officialHolidays2027/);assert.match(app,/holidaysForYear\(2027\)/);assert.match(app,/eventCoversDate\(x,key\)/);assert.match(app,/data-action="new-vacation"/);assert.match(app,/function openVacationForm\(/);assert.match(app,/juntadeandalucia\.es\/boja\/2026\/210\/25\.html/)});

test("las tareas y eventos permiten recordatorios y documentan el límite de notificaciones en segundo plano de una PWA",()=>{assert.match(app,/reminderAt/);assert.match(app,/function enableReminders\(/);assert.match(app,/function checkReminders\(/);assert.match(app,/setInterval\(\(\)=>\{checkReminders\(\);checkMedicineReminders\(\)\},30000\)/);assert.match(app,/no puede garantizar avisos programados cuando está cerrada o suspendida/);assert.match(app,/registration\.showNotification/)});

test("Diario, recuerdos y Galería admiten vídeo y filtros de biblioteca multimedia",()=>{
  assert.match(app,/name="attachments"/);
  assert.match(app,/type\?\.startsWith\("video\/"\)/);
  assert.match(app,/video\.controls=true/);
  assert.match(app,/attachmentLibraryCache\.filter/);
  assert.match(app,/function renderMemoryGallery\(/);
  assert.match(app,/galleryType/);
  assert.match(app,/video-placeholder/);
});

test("Viajes y proyectos incluyen etapas fechadas, registro de gastos y control del presupuesto local",()=>{assert.match(app,/function projectsPage\(/);assert.match(app,/data-project-entry-form="stop"/);assert.match(app,/data-project-entry-form="expense"/);assert.match(app,/project\.planItems\.push\(entry\)/);assert.match(app,/function tripBudgetBlock\(p,expenses\)/);assert.match(app,/tripBudgetBlock\(p, expenses\)/);assert.match(app,/const spent=\(expenses\|\|\[\]\)\.reduce/);assert.match(app,/data-project-entry-delete/);assert.match(css,/\.project-budget-track/)});

test("editar los datos generales de un viaje conserva las etapas y gastos que ya tenía asociados",()=>{assert.match(app,/key==="projects"&&existing\?\.planItems\?\{planItems:existing\.planItems\}:\{\}/)});

test("la bóveda de documentos muestra vencimientos, permite buscar y explica el cifrado local y las copias",()=>{assert.match(app,/function filesPage\(/);assert.match(app,/const expired=docs\.filter/);assert.match(app,/soon=docs\.filter/);assert.match(app,/id="documentSearch"/);assert.match(app,/data-doc-search/);assert.match(app,/Bóveda local y privada/);assert.match(app,/No se envían a un servidor/)});


test("el asistente local responde consultas con datos guardados en el dispositivo",()=>{assert.match(app,/function askAssistant\(question\)/);assert.match(app,/records\("tasks"\)\.filter/);assert.match(app,/records\("documents"\)/);assert.match(app,/records\("transactions"\)/);assert.match(app,/records\("shifts"\)/);assert.match(app,/aria-live="polite"/);assert.match(app,/data-assistant-prompt/);assert.match(app,/no env[ií]o tus datos a servicios externos/)});


test("el cálculo de turnos contempla jornadas nocturnas y valida las horas",()=>{assert.match(app,/function shiftDuration\(item\)/);assert.match(app,/if\(to<from\)to\+=1440/);assert.match(app,/return \(to-from\)\/60/)});


test("las copias cifradas validan contraseña, integridad, tamaños e identificadores antes de restaurar",()=>{assert.match(security,/attachments\.length > 5000/);assert.match(security,/const decodedSize = item\.data\.length \/ 4 \* 3 - padding/);assert.match(security,/contenido Base64 de un archivo adjunto no es válido/);assert.doesNotMatch(security.slice(security.indexOf("async function decryptEncryptedBackup")),/MiDiaCrypto\.fromBase64\(item\.data\)/);assert.match(security,/seen\.has\(item\.id\)/);assert.ok(security.includes("totalBytes > 40 * 1024 * 1024"))});
test("la restauración valida los datos y todos los adjuntos antes de iniciar la transacción IndexedDB",()=>{assert.match(db,/Array\.isArray\(value\)/);assert.match(db,/let totalBytes = 0/);assert.match(db,/store\.clear\(\)/);assert.match(db,/tx\.onabort/)});
test("la restauración genera una copia cifrada previa y pide comprobar que se guardó",()=>{assert.match(app,/currentSnapshot=JSON\.parse\(JSON\.stringify\(data\)\)/);assert.match(app,/mi-todo-respaldo-previo-/);assert.match(app,/¿Has comprobado que la copia está guardada/);assert.match(app,/const snapshot=JSON\.parse\(JSON\.stringify\(data\)\)/)});
test("el service worker almacena en caché las rutas versionadas de seguridad para uso sin conexión",()=>{assert.match(html,/db\.js\?v=29/);assert.match(html,/security\.js\?v=18/);assert.match(sw,/\.\/crypto\.js\?v=4/);assert.match(sw,/\.\/db\.js\?v=29/);assert.match(sw,/\.\/security\.js\?v=18/);assert.match(sw,/app.js\?v=181/)});


test("los metadatos de adjuntos (documento, fecha, nombre y tipo) se cifran y migran al desbloquear",()=>{assert.match(db,/documentId: normalizedDocumentId, createdAt, name, type, size/);assert.match(db,/async function migrateEncryptedAttachmentMetadata\(dataKey, options\)/);assert.match(db,/MiDiaCrypto\.encryptJson\(dataKey, \{ \.\.\.meta, documentId, createdAt \}/);assert.match(app,/await MiDiaStorage\.migrateEncryptedAttachmentMetadata\(dataKey,\{onProgress:/);assert.match(app,/MiDiaSecurity\.lock\(\);dataKey=null;data=defaults\(\);appLocked=true/)});
test("las operaciones de listado y borrado de adjuntos consultan metadatos descifrados",()=>{assert.match(db,/async function listEncryptedAttachments\(dataKey, documentId\)/);assert.match(db,/if \(item\.documentId === documentId\) items\.push\(item\)/);assert.match(db,/async function deleteEncryptedDocumentAttachments\(dataKey, documentId\)/);assert.match(app,/deleteEncryptedDocumentAttachments\(dataKey,entry\.item\.id\)/)});
test("las nuevas restauraciones almacenan los metadatos de adjuntos dentro del sobre cifrado",()=>{assert.match(db,/documentId: item\.documentId,[\s\S]{0,100}createdAt/);assert.match(db,/prepared\.push\(\{ id: item\.id, envelope, metadata \}\)/)});


test("la aplicación no continúa si no puede eliminar copias antiguas sin cifrar",()=>{assert.match(security,/no se pudo borrar una copia antigua sin cifrar/i);assert.match(security,/throw new Error\("No se pudo borrar una copia antigua sin cifrar/);assert.match(app,/MiDiaSecurity\.lock\(\);dataKey=null;data=defaults\(\);appLocked=true/)});


test("las copias manuales tienen un recordatorio configurable y solo se marcan tras confirmar el archivo",()=>{assert.match(app,/backupReminderDays:30/);assert.match(app,/lastBackupAt:""/);assert.match(app,/data-action="save-backup-reminder"/);assert.match(app,/No mostrar recordatorio/);assert.match(app,/¿Has comprobado que está guardado\?/);assert.match(app,/data\.settings\.lastBackupAt=new Date\(\)\.toISOString\(\)/)});

test("el inicio avisa cuando toca crear una copia manual y ofrece el acceso directo",()=>{assert.match(backup97,/Es hora de guardar una copia/);assert.match(backup97,/data-action="backup"/);assert.match(backup97,/instantáneas automáticas internas viven dentro de la app y no sustituyen a esta copia en Archivos/);assert.ok(app.includes("MiDiaBackup97.backupWarningCardHtml"));assert.ok(app.includes("MiDiaBackup97.backupWarningStatus"));});

test("la restauración permite importar copias antiguas solo tras advertir que no están cifradas",()=>{assert.match(app,/raw\.app==="Mi Día 2\.0 · Copia cifrada"/);assert.match(app,/raw\.app==="Mi Todo · Copia cifrada"/);assert.match(app,/Esta es una copia antigua SIN CIFRAR/);assert.match(app,/next=prepareBackup\(raw\)/);assert.match(app,/¿Quieres continuar\?/)});

test("la fecha del recordatorio solo se actualiza si se guarda correctamente",()=>{assert.match(app,/const previousBackupAt=data\.settings\.lastBackupAt\|\|""/);assert.match(app,/if\(await save\(\)\)\{toast\("Copia confirmada/);assert.match(app,/data\.settings\.lastBackupAt=previousBackupAt/);assert.match(app,/if\(!await save\(\)\)\{data\.settings\.backupReminderDays=previousDays/)});

test("la bóveda privada usa un object store independiente fuera del snapshot general",()=>{assert.match(db,/const DB_VERSION = 3/);assert.match(db,/const PRIVATE_VAULT = "privateVault"/);assert.match(db,/createObjectStore\(PRIVATE_VAULT/);assert.match(db,/getPrivateVaultConfig/);assert.match(db,/savePrivateVaultEntry/);assert.match(db,/listPrivateVaultEntries/);assert.match(db,/deletePrivateVaultEntry/);assert.doesNotMatch(db,/PRIVATE_VAULT[\s\S]{0,200}replaceEncryptedSnapshot/)});
test("las entradas y metadatos de la bóveda se cifran con una clave separada",()=>{assert.match(db,/private-vault-entry/);assert.match(app,/MiDiaCrypto\.createDataKey\(\)/);assert.match(app,/MiDiaCrypto\.wrapDataKey\(key,password\)/);assert.match(app,/MiDiaCrypto\.unwrapDataKey\(config\.keyEnvelope,password\)/);assert.match(app,/vaultKey=null/)});
test("la bóveda queda fuera de búsquedas, informes y copias generales y se bloquea al cerrar sesión",()=>{assert.match(app,/data-action="open-private-vault"/);assert.match(app,/active==="vault"\?vaultPage\(\)/);assert.match(app,/function clearPrivateViews\(\)\{try\{if\(typeof window!=="undefined"&&window\.MiDiaSecurity&&MiDiaSecurity\.stopAllSpeech\)MiDiaSecurity\.stopAllSpeech\(\)\}catch\(e\)\{\}stopVoiceRecordingForLock\(\);clearVoiceAudio\(\);lockPrivateVault\(\)/);assert.match(css,/\.private-vault-page,\.private-vault-launch\{display:none!important\}/);assert.match(app,/No incluida en copias generales/)});
test("la interfaz de bóveda exige contraseña exclusiva y no muestra secretos por defecto",()=>{assert.match(app,/Crear tu bóveda privada/);assert.match(app,/Desbloquear tu bóveda/);assert.match(app,/maxlength="4096"/);assert.match(app,/Contenido secreto oculto/);assert.match(app,/Mostrar secreto/);assert.match(app,/vaultFailedAttempts>=5/)});

test("la configuración de bóveda no revela fecha ni metadatos de alta",()=>{assert.match(db,/store\.put\(\{ id: "config", version: 1, keyEnvelope: config\.keyEnvelope \}\)/);assert.doesNotMatch(db,/PRIVATE_VAULT[\s\S]{0,800}createdAt: config/)});
test("IndexedDB se puede volver a abrir después de un cambio de versión en otra pestaña",()=>{assert.match(db,/db\.onversionchange = \(\) => \{ db\.close\(\); opening = null; \}/)});
test("los intentos fallidos no se reinician al salir y volver a abrir la bóveda en la misma sesión",()=>{assert.match(app,/function lockPrivateVault\(\)\{vaultKey=null;vaultEntries=\[\];vaultEditId=null;vaultRevealed\.clear\(\);pendingVaultImport=null;vaultGenPassword="";vaultQrId=null\}/);assert.match(app,/vaultFailedAttempts\+\+/);assert.match(app,/vaultBlockedUntil=Date\.now\(\)\+vaultLockoutDurationMs\(\)/);assert.match(app,/await refreshVaultLockout\(\)/);assert.match(app,/await persistVaultLockout\(\)/)});

test("la bóveda dispone de exportación y restauración cifrada en su almacén independiente",()=>{assert.match(db,/getPrivateVaultSnapshot/);assert.match(db,/replacePrivateVaultSnapshot/);assert.match(db,/transaction\(PRIVATE_VAULT, "readwrite"\)/);assert.match(app,/Mi Día 2\.0 · Bóveda privada cifrada/);assert.match(app,/Mi Todo · Bóveda privada cifrada/);assert.match(app,/getPrivateVaultSnapshot\(\)/);assert.match(app,/replacePrivateVaultSnapshot\(key,pack\.config,pack\.entries\)/);assert.match(app,/data-vault-action="export"/);assert.match(app,/data-vault-action="import"/)});
test("la restauración privada comprueba contraseña e integridad antes de sustituir y se puede importar sin bóveda previa",()=>{assert.match(app,/MiDiaCrypto\.unwrapDataKey\(pack\.config\.keyEnvelope,password\)/);assert.match(app,/decryptJson\(key,row\.envelope,"private-vault-entry",row\.id\)/);assert.match(app,/vaultConfigured&&!\(await confirmDialog\("La bóveda actual se sustituirá/);assert.doesNotMatch(app,/vaultConfigured&&!confirm\("/);assert.match(app,/vaultRestorePicker/);assert.match(app,/pendingVaultImport=null/)});

test("la bóveda se bloquea al navegar a otro módulo o acción general",()=>{assert.match(app,/function setActive\(id\)\{const toastEl=document\.getElementById\("toast"\);if\(toastEl\)\{toastEl\.classList\.remove\("show"\);clearTimeout\(toast\.t\)\}highlightedEventId=null;if\(active==="vault"&&id!=="vault"\)lockPrivateVault\(\)/);assert.match(app,/if\(active==="vault"\)\{lockPrivateVault\(\);active="space";nav\(\);render\(\)\}/)});
test("la importación privada limita intentos de contraseña y limpia el enfriamiento tras éxito",()=>{assert.match(app,/async function submitVaultImport/);assert.match(app,/vaultFailedAttempts\+\+/);assert.match(app,/vaultBlockedUntil=Date\.now\(\)\+vaultLockoutDurationMs\(\)/);assert.match(app,/await noteVaultFailure\(\)/);assert.match(app,/await clearVaultLockout\(\);vaultRevealed\.clear\(\)/)});

test("las acciones generales abandonan la bóveda y limpian el secreto visible del DOM",()=>{assert.match(app,/if\(active==="vault"\)\{lockPrivateVault\(\);active="space";nav\(\);render\(\)\}/)});

test("meteorología y noticias consultan fuentes externas y conservan caché local",()=>{assert.match(app,/function loadWeather\(/);assert.match(app,/function loadNews\(/);assert.match(app,/weatherCache/);assert.match(app,/newsCache/);assert.match(app,/No se ha podido conectar con los periódicos/)});

test("la personalización permite elegir y conservar una paleta de color local",()=>{assert.match(app,/accentColor:"terracotta"/);assert.match(app,/function applyAccent\(\)/);assert.match(app,/id="profileAccent"/);assert.match(app,/data\.settings\.accentColor=document\.getElementById\("profileAccent"\)/);assert.match(css,/body\[data-accent="ocean"\]/);assert.match(css,/body\[data-accent="lavender"\]/);assert.match(css,/body\[data-accent="terracotta"\]/);assert.match(css,/body\.dark\[data-accent="sage"\]/);assert.match(css,/body\[data-accent="coral"\]/);assert.match(css,/body\[data-accent="peach"\]/);assert.match(css,/body\.dark\[data-accent="terracotta"\]/)});

test("el panel explica que la previsión meteorológica requiere conexión y conserva caché local",()=>{assert.match(app,/Necesitas conexión para actualizarla; se conserva la última consulta en este dispositivo/)});

test("Apple Salud se integra como importación local y queda en los recursos offline",()=>{assert.match(html,/health-import\.js\?v=2/);assert.match(sw,/health-import\.js\?v=2/);assert.match(app,/MiDiaHealthImport\.parseAppleHealthExport/);assert.match(app,/healthMetrics/);assert.match(app,/import-apple-health/);assert.match(app,/clear-apple-health/);assert.match(app,/archivo original no se conserva/)});

test("Apple Salud queda integrado en Bienestar con importación local y persistencia cifrada",()=>{assert.match(html,/health-import\.js\?v=2/);assert.match(sw,/health-import\.js\?v=2/);assert.match(app,/data-action="import-apple-health"/);assert.match(app,/id="healthExportPicker"/);assert.match(app,/if\(e\.target\?\.id!=="healthExportPicker"\)return/);assert.match(app,/MiDiaHealthImport\.parseAppleHealthExport\(file\)/);assert.match(app,/data\.healthMetrics=result\.metrics/);assert.match(app,/Se guardarán resúmenes diarios cifrados/)});

test("Lugares visitados solo solicita geolocalización tras acción expresa y permite alta manual",()=>{assert.match(app,/function placesPage\(\)/);assert.match(app,/data-action="capture-place"/);assert.match(app,/navigator\.geolocation\.getCurrentPosition/);assert.doesNotMatch(app,/navigator\.geolocation\.watchPosition/);assert.match(app,/places:\[\]/);assert.match(app,/places:"places"/);assert.match(app,/href="https:\/\/maps\.apple\.com\/\?ll=/);assert.match(app,/No hay seguimiento en segundo plano/)});

test("las notas de voz se graban con permiso explícito y se guardan como adjuntos cifrados",()=>{assert.match(app,/const defaults=\(\)=>\(\{[^\n]*voiceNotes:\[\]/);assert.match(app,/navigator\.mediaDevices\?\.getUserMedia/);assert.match(app,/dataKey!==sessionKey/);assert.match(app,/active!=="diary"\|\|!sessionKey/);assert.match(app,/new Recorder\(stream/);assert.match(app,/MiDiaStorage\.saveEncryptedAttachment\(dataKey,id,file/);assert.match(app,/data\.voiceNotes\.unshift\(note\)/);assert.match(app,/data-action="toggle-voice-recording"/);assert.match(app,/case"toggle-voice-recording":await toggleVoiceRecording\(\)/);assert.match(app,/blob\.size>25\*1024\*1024/)});
test("las notas de voz se bloquean al salir, se reproducen localmente y admiten eliminación",()=>{assert.match(app,/function discardVoiceRecording\(\)/);assert.match(app,/function clearPrivateViews\(\)\{try\{if\(typeof window!=="undefined"&&window\.MiDiaSecurity&&MiDiaSecurity\.stopAllSpeech\)MiDiaSecurity\.stopAllSpeech\(\)\}catch\(e\)\{\}stopVoiceRecordingForLock\(\);clearVoiceAudio\(\)/);assert.match(app,/function playVoiceNote\(id\)/);assert.match(app,/function deleteVoiceNote\(id\)/);assert.match(app,/item\.type\?\.startsWith\("audio\/"\)/);assert.match(app,/audio\/\*,application\/pdf/)});

test("Inicio permite personalizar widgets locales y evita cargar fuentes ocultas",()=>{assert.match(app,/homeWidgets:\{quote:true,photo:true,weather:true,saint:true,news:true\}/);assert.match(app,/data-home-widget="quote"/);assert.match(app,/data-home-widget="news"/);assert.match(app,/widgets\.quote===false/);assert.match(app,/widgets\.photo===false/);assert.match(app,/widgets\.weather===false/);assert.match(app,/widgets\.saint===false/);assert.match(app,/widgets\.news===false/);assert.match(app,/if\(active==="home"\)\{if\(data\.settings\.homeWidgets\?\.weather!==false\)loadWeather\(\);if\(data\.settings\.homeWidgets\?\.news!==false\)loadNews\(\);maybeCheckLotteryAlerts\(\)\}/)});

test("el santoral es un módulo local consultable por fecha y nombre",()=>{assert.match(app,/id:"saints",name:"Santoral"/);assert.match(app,/const saintsCalendar=\[/);assert.match(app,/function saintsPage\(\)/);assert.match(app,/function saintResults\(\)/);assert.match(app,/case"saints":return saintsPage\(\)/);assert.match(app,/id="saintDate"/);assert.match(app,/id="saintSearch"/);assert.match(app,/normalizeText\(x\.names\)\.includes\(query\)/);assert.match(app,/Calendario local de referencia/)});
test("el santoral filtra al cambiar fecha o escribir un nombre sin enviar consultas externas",()=>{assert.match(app,/e\.target\?\.id==="saintSearch"/);assert.match(app,/e\.target\?\.id==="saintDate"/);assert.doesNotMatch(app,/fetch\([^)]*saint|fetch\([^)]*santoral/i)});

test("el santoral del panel Inicio utiliza el calendario local y mantiene visible su alcance limitado",()=>{assert.match(app,/function saint\(\)/);assert.match(app,/saintsCalendar\.find\(x=>x\.date===key\)/);assert.match(app,/entry\.names\.split/);assert.match(app,/Celebraciones destacadas; consulta por fecha o nombre en el módulo Santoral/);assert.match(app,/[Nn]o sustituye al calendario litúrgico oficial ni al Martirologio Romano/)});

test("los widgets del Inicio admiten orden configurable y conservan un orden válido",()=>{assert.match(app,/function getHomeWidgetOrder\(\)/);assert.match(app,/function renderHomeWidgets\(quote,photo,info,news\)/);assert.match(app,/getHomeWidgetOrder\(\)\.map\(key=>content\[key\]\|\|""\)/);assert.match(app,/data\.settings\.homeWidgetOrder/)});
test("Mi espacio muestra controles accesibles para subir y bajar cada bloque del Inicio",()=>{assert.match(app,/function homeWidgetOrderSettings\(\)/);assert.match(app,/data-home-widget-move=/);assert.match(app,/aria-label="Mover /);assert.match(app,/homeWidgetOrderSettings\(\)/);assert.match(css,/home-widget-order-row/)});
test("el cambio de orden se guarda localmente y vuelve a renderizar el panel",()=>{assert.match(app,/const move=e\.target\.closest\("\[data-home-widget-move\]"\)/);assert.match(app,/data\.settings\.homeWidgetOrder=order/);assert.match(app,/await save\(\)/);assert.match(app,/render\(\);toast\("Orden del Inicio actualizado\."/)});

test("el orden de los bloques del Inicio se puede reorganizar y se conserva localmente",()=>{assert.match(app,/function getHomeWidgetOrder\(\)/);assert.match(app,/function renderHomeWidgets\(quote,photo,info,news\)/);assert.match(app,/function homeWidgetOrderSettings\(\)/);assert.match(app,/data-home-widget-move/);assert.match(app,/data\.settings\.homeWidgetOrder=order/);assert.match(app,/Orden de los bloques del Inicio/);assert.match(app,/renderHomeWidgets\(quoteWidget,photoWidget,infoWidgets,newsWidget\)/)});

test("los lugares visitados registran fecha y hora y muestran resumen",()=>{assert.match(app,/places:\[\["title","Nombre del lugar","text",1\],\["date","Fecha de visita","date",1\],\["time","Hora de visita","time"\]/);assert.match(app,/Visitas este mes/);assert.match(app,/Categorías/)});
test("los lugares visitados permiten abrir mapa e indicaciones sin seguimiento en segundo plano",()=>{assert.match(app,/maps\.apple\.com\/\?ll=/);assert.match(app,/maps\.apple\.com\/\?daddr=/);assert.match(app,/getCurrentPosition\(/);assert.match(app,/No hay seguimiento en segundo plano/)});
test("la captura puntual rellena fecha y hora de visita",()=>{assert.match(app,/form\.elements\.date\.value=today\(\)/);assert.match(app,/form\.elements\.time\.value=new Date\(\)\.toTimeString\(\)\.slice\(0,5\)/)});

test("Bienestar muestra tendencias locales de Apple Salud por indicador y últimos registros",()=>{assert.match(app,/function healthTrendChart\(type\)/);assert.match(app,/function healthTrendPanel\(\)/);assert.match(app,/id="healthTrendType"/);assert.match(app,/healthTrendChart\(selected\)/);assert.match(app,/healthTrendChart\(e\.target\.value\)/);assert.match(app,/slice\(-14\)/);assert.match(css,/\.health-trend-plot/)});

test("las funciones principales de Clases particulares y adjuntos no están duplicadas",()=>{assert.equal((app.match(/function classesPage\(/g)||[]).length,1);assert.equal((app.match(/async function downloadAttachment\(/g)||[]).length,1);assert.match(app,/function classesPage\(\)[\s\S]{0,2100}Evaluaciones y evolución/ /* ventana ampliada en test.111: la tarjeta de pendiente declara también las clases sin precio */);assert.match(app,/addBtn\("evaluations","Evaluación"\)/)});

test("dietas y pautas se guardan como registros locales con fecha, origen y transcripción",()=>{assert.match(app,/dietPlans:\[\["title","Nombre de la dieta o pauta","text",1\],\["date","Fecha","date",1\]/);assert.match(app,/dietPlans:"dietPlans"/);assert.match(app,/dietPlans:\[\]/);assert.match(app,/Dietas y pautas alimentarias/);assert.match(app,/list\("dietPlans"\)/)});
test("las fotografías de dietas se guardan como adjuntos cifrados y se pueden previsualizar",()=>{assert.match(app,/data-diet-photo="true"/);assert.match(app,/saveEncryptedAttachment\(dataKey,item\.id,file\)/);assert.match(app,/data-attachment-list/);assert.match(app,/window\.TextDetector/)});
test("el OCR de dietas solo se intenta con API local disponible y ofrece transcripción manual",()=>{assert.match(app,/window\.TextDetector/);assert.match(app,/createImageBitmap\(file\)/);assert.match(app,/new window\.TextDetector\(\)\.detect\(bitmap\)/);assert.match(app,/no ofrece OCR local compatible; puedes transcribir la pauta manualmente/);assert.match(app,/Texto reconocido localmente\. Revísalo y corrige cantidades antes de guardar/)});
test("las dietas se incluyen en búsqueda y papelera locales",()=>{assert.match(app,/dietPlans:"Dietas y pautas"/);assert.match(app,/dietPlans:"Dieta o pauta"/);assert.match(app,/x\.dietText/)});

test("los módulos se ordenan con una lista validada y recuperan los apartados omitidos",()=>{assert.ok(app.includes("function getModuleOrder()"));assert.ok(app.includes("saved.filter((id,index)=>defaults.includes(id)&&saved.indexOf(id)===index)"));assert.ok(app.includes("defaults.filter(id=>!valid.includes(id))"))});
test("el orden personalizado se aplica al menú lateral y a la cuadrícula de inicio",()=>{assert.ok(app.includes("const ordered=[modules[0],...getModuleOrder()]"));assert.ok(app.includes("function moduleGrid(){return")&&app.includes("getModuleOrder().map(m=>"))});
test("la configuración permite mover y restablecer módulos y elegir los accesos inferiores",()=>{assert.match(app,/data-module-move/);assert.match(app,/case"reset-module-order"/);assert.match(app,/Elige hasta 4 accesos/);assert.match(app,/data-bottom-nav=/);assert.match(app,/case"reset-bottom-nav"/);assert.match(app,/data\.settings\.bottomNav=checked/);assert.match(app,/data\.settings\.moduleOrder=order/)});


test("la API pública no expone operaciones de adjuntos sin cifrar", () => {
  assert.match(db, /window\.MiDiaMigrationStorage = Object\.freeze\(\{ getAllAttachments, clearLegacyAttachments \}\)/);
  assert.doesNotMatch(db, /window\.MiDiaStorage = Object\.freeze\(\{[\s\S]{0,300}saveAttachment/);
  assert.match(security, /MiDiaMigrationStorage\.getAllAttachments\(\)/);
  assert.match(security, /MiDiaMigrationStorage\.clearLegacyAttachments\(\)/);
  assert.doesNotMatch(app, /MiDiaStorage\.(?:saveAttachment|getAttachment|listAttachments|replaceAllAttachments|getAllAttachments|clearLegacyAttachments)\b/);
});


test("Deportes conserva datos anteriores cuando falla una fuente externa", () => {
  assert.match(sports, /failures=fetched\.filter\(e=>e\.error\)/);
  assert.match(sports, /if\(failures\.length&&existing\?\.events\?\.length&&!fresh\.length\)/);
  assert.match(sports, /const retained=\(existing\?\.events\|\|\[\]\)\.filter/);
  assert.match(sports, /se conservan sus últimos datos disponibles/);
  assert.match(sports, /failures=flat\.filter\(e=>e\.error\)/);
});


test("la restauración valida el tamaño real y los límites de los adjuntos antes de guardarlos", () => {
  assert.match(app, /rawFiles\.length>5000/);
  assert.match(app, /function isValidBase64\(value\)/);
  assert.match(app, /!isValidBase64\(x\.data\)/);
  assert.match(app, /x\.size!==blob\.size/);
  assert.match(app, /totalBytes>40\*1024\*1024/);
  assert.match(app, /totalEncoded>55\*1024\*1024/);
  assert.match(db, /name\.length > 255 \|\| type\.length > 128/);
  assert.ok(db.includes("totalBytes > 40 * 1024 * 1024"));
});

test("la restauración comprueba que las notas de voz conservan su adjunto y documento", () => {
  assert.match(db, /attachmentIds\.get\(note\.attachmentId\) !== note\.id/);
  assert.match(db, /notas de voz sin un archivo asociado válido/);
});

test("la restauración comprueba el espacio disponible cuando el navegador ofrece Storage Estimate", () => {
  assert.match(app, /async function checkRestoreStorageCapacity\(next\)/);
  assert.match(app, /navigator\.storage/);
  assert.match(app, /storage\.estimate\(\)/);
  assert.match(app, /available<required/);
  assert.match(app, /attachmentBytes\*2\.5\+dataBytes\*2\+5\*1024\*1024/);
  assert.match(app, /file\.size>80\*1024\*1024/);
  assert.ok(app.indexOf("await checkRestoreStorageCapacity(next)") < app.indexOf("Proteger el estado actual"));
  assert.match(app, /Los datos actuales no se han modificado/);
});

test("la restauración traduce errores de cuota y conserva los datos anteriores", () => {
  assert.match(db, /error\?\.name === "QuotaExceededError"/);
  assert.match(db, /No hay espacio suficiente en el almacenamiento del navegador/);
  assert.match(db, /tx\.onabort = \(\) => reject\(restoreFailure/);
});

test("Deportes descarta respuestas obsoletas y evita duplicados ESPN", () => {
  assert.ok(sports.includes("const generation=++refreshGeneration"));
  assert.match(sports, /generation!==refreshGeneration\|\|root!==mountedRoot/);
  assert.match(sports, /new Map\(rows\.map\(event=>\[event\.id,event\]\)\)/);
});

test("Deportes valida respuestas de API y reintenta calendarios con fallos parciales", () => {
  assert.ok(sports.includes("!Array.isArray(json.events)"));
  assert.ok(sports.includes("json.events===null||Array.isArray(json.events)"));
  assert.ok(sports.includes("const hasFailedEntries=(cache?.events||[]).some(event=>event.error)"));
  assert.ok(sports.includes("hasFailedEntries||!isCacheFresh(cache.fetchedAt,15*60*1000)"));
  assert.ok(sports.includes("(e.strTime||\"12:00:00\")")); 
  assert.doesNotMatch(sports, /strTime\|\|\"12:00:00\"\)\+\"Z\"/);
});

test("Deportes limita el calendario a los 30 días seleccionados y reconoce estados de eventos", () => {
  assert.match(sports, /function filterCalendarWindow\(events,offset\)/);
  assert.match(sports, /localDay>=first&&localDay<=last/);
  assert.match(sports, /filterCalendarWindow\(await fetchEvents\(\),current\.dateOffset\)/);
  assert.match(sports, /abandon\|interrupted/);
  assert.match(sports, /full time\|after extra time\|after penalties/);
});

test("ESPN consulta calendarios por mes para evitar rangos no admitidos y agrupa fallos por liga", () => {
  assert.match(sports, /function monthsInWindow\(offset\)/);
  assert.match(sports, /scoreboard\?dates=\"\+task\.month\+\"&limit=1000/);
  assert.match(sports, /codes\.flatMap\(id=>months\.map/);
  assert.match(sports, /length:4/);
  assert.match(sports, /Calendario incompleto:/);
  assert.match(sports, /failedMonths/);
});


test("Deportes amplía ligas ESPN sin aumentar las consultas del selector principal", () => {
  for (const id of ["esp.2","esp.super_cup","esp.w.1","eng.2","eng.3","eng.4","ger.2","ita.2","ita.coppa_italia","fra.2","sco.1","bel.1","tur.1","ksa.1","jpn.1","aus.1","uefa.wchampions","uefa.euro","conmebol.america","bra.2","arg.copa"]) {
    assert.ok(sports.includes('["'+id+'"'), "Falta la competición "+id);
  }
  assert.match(sports, /const FEATURED_FOOTBALL=\["esp\.1","eng\.1"/);
  assert.match(sports, /sport\.id==="football"\?FEATURED_FOOTBALL/);
  assert.match(sports, /const leagueNames=new Map\(\(sport\.leagues\|\|\[\]\)\.map/);
});
test("Baloncesto amplía ligas ESPN y limita Principales competiciones a una selección equilibrada", () => {
  for (const id of ["nba","wnba","mens-college-basketball","womens-college-basketball","euroleague","nba-development","fiba","mens-olympics-basketball","nbl"]) {
    assert.ok(sports.includes('["'+id+'"'), "Falta la competición "+id);
  }
  assert.match(sports, /const FEATURED_BASKETBALL=/);
  assert.match(sports, /sport\.id==="football"\?FEATURED_FOOTBALL:FEATURED_BASKETBALL/);
  assert.match(sports, /function monthsInWindow\(offset\)/);
  assert.match(sports, /scoreboard\?dates=\"\+task\.month\+\"&limit=1000/);
  assert.match(sports, /current\.sport==="basketball"\)\?"featured"/);
});

test("Tenis y MotoGP ofrecen ligas verificadas de TheSportsDB y filtran por id de liga",()=>{
  for(const [id,name] of [["4464","ATP Tour"],["4517","WTA Tour"],["4407","MotoGP"],["4436","Moto2"],["4437","Moto3"],["4454","WorldSBK"]]){
    assert.ok(sports.includes('["'+id+'","'+name+'"'),"Falta la liga "+name);
  }
  assert.match(sports,/TSDB_COMPETITIONS=\{/);
  assert.match(sports,/selectedLeague="featured"/);
  assert.match(sports,/leagueFilter\?"&l="\+encodeURIComponent\(leagueFilter\)/);
  assert.match(sports,/fetchTheSportsDB\(sport,current\.dateOffset,[\s\S]*current\.league\)/);
  assert.match(sports,/TSDB_COMPETITIONS\[sport\.id\]\?'<div class="field sports-filter"/);
});


test("Otros deportes incluyen competiciones principales verificadas y filtros por liga",()=>{
  for(const [id,name] of [["4391","NFL"],["4424","MLB"],["4460","Indian Premier League"],["4425","PGA Tour"],["4380","NHL"],["4430","French Top 14"],["5616","CEV Champions League"]]){
    assert.ok(sports.includes('["'+id+'","'+name+'"'),"Falta la competición "+name);
  }
  assert.match(sports,/TSDB_OTHER_COMPETITIONS=\{/);
  assert.match(sports,/TSDB_OTHER_COMPETITIONS\[apiSport\]/);
  assert.match(sports,/TSDB_OTHER_COMPETITIONS\[current\.otherSport\]/);
  assert.match(sports,/leagueFilter\?"&l="\+encodeURIComponent\(leagueFilter\)/);
});


test("TheSportsDB muestra límites de cobertura y cambia correctamente la competición al cambiar de disciplina",()=>{
  assert.match(sports,/length:2\},async\(\)=>\{/);
  assert.match(sports,/Cobertura parcial: la modalidad gratuita de TheSportsDB limita los eventos devueltos por consulta diaria/);
  assert.match(sports,/if\(e\.target\.id==="sportsOther"\)\{current\.otherSport=e\.target\.value;current\.league="featured";redraw\(\);refresh\(true\)\}/);
  assert.ok(!sports.includes('"Volleyball","Motorsport"'),"Motorsport no debe aparecer como disciplina genérica sin selector propio");
});


test("MLB evita presentar estados CANC conocidos como cancelaciones confirmadas",()=>{
  assert.match(sports,/e\?\.competition==="MLB"\|\|e\?\.sport==="Baseball"\)\&\&s==="canc"\)return "Estado por verificar"/);
  assert.match(sports,/Aviso MLB: hay incidencias comunicadas en estados y marcadores/);
});


test("Los estados deportivos normalizan abreviaturas y evitan falsos ceros en clasificaciones",()=>{
  assert.ok(sports.includes("1h|2h|ht|halftime|live|in progress|q[1-4]|[1-4]q|ot|overtime"));
  assert.match(sports,/function displayStandingValue\(value\)\{return value===null\|\|value===undefined\|\|value===""\?"—":String\(value\)\}/);
  assert.match(sports,/seenTeams\.has\(name\)/);
  assert.match(sports,/no ha devuelto una clasificación válida/);
});
test("MLB muestra advertencia junto al marcador cuando la fuente ha comunicado incidencias",()=>{
  assert.match(sports,/Marcador de TheSportsDB: contrástalo con la fuente oficial/);
  assert.match(sports,/e\?\.competition==="MLB"\|\|e\?\.sport==="Baseball"/);
});
test("OpenF1 valida respuestas, limita la concurrencia y conserva reuniones si fallan las sesiones",()=>{
  assert.match(sports,/for\(const year of years\)/);
  assert.match(sports,/if\(!Array\.isArray\(meetingRows\)\)/);
  assert.match(sports,/Sesiones no disponibles para /);
  assert.match(sports,/m\.is_cancelled===true/);
});
test("Calendarios vacíos no se presentan como una actualización con eventos",()=>{
  assert.match(sports,/La fuente respondió, pero no comunicó eventos en esta ventana de 30 días/);
});


test("ESPN reduce la carga predeterminada de fútbol y respeta estados estructurados",()=>{
  assert.match(sports,/const FEATURED_FOOTBALL=\["esp\.1","eng\.1","ita\.1","ger\.1","fra\.1","uefa\.champions","uefa\.europa","uefa\.europa\.conf"\]/);
  assert.match(sports,/length:4\},async\(\)=>\{/);
  assert.match(sports,/comp\.status\?\.type\?\.state/);
  assert.match(sports,/Principales competiciones \(8\)/);
  for(const id of ["esp.2","eng.2","bra.1","arg.1","mex.1","usa.1"])assert.ok(sports.includes('"'+id+'"'),"La competición individual debe seguir disponible: "+id);
});


test("la galería permite importar fotos y vídeos desde la fototeca y los cifra localmente",()=>{assert.match(app,/id="galleryMediaPicker"/);assert.match(app,/data-action="add-gallery-media"/);assert.match(app,/saveEncryptedAttachment\(dataKey,"__gallery__",file\)/);assert.match(app,/function importGalleryMedia\(/);assert.match(app,/populateDocumentAttachments\(\)/);assert.match(app,/Array\.from\(e\.target\.files\|\|\[\]\);e\.target\.value="";await importGalleryMedia\(files\)/)});
test("las noticias muestran imágenes disponibles y conservan enlaces originales por ámbito",()=>{assert.match(app,/proxy\.cors\.dev/);assert.match(app,/DOMParser/);assert.match(app,/parseFeed/);assert.match(app,/function renderNews\(/);assert.match(app,/news-image/);assert.match(app,/Málaga y provincia/);assert.match(app,/Andalucía/);assert.match(app,/España/);assert.match(app,/newsCache/)});


test("la galería es un módulo visible y su selector de iPhone se encuentra realmente en el DOM",()=>{assert.match(app,/id:"gallery",name:"Galería"/);assert.match(app,/case"gallery":return galleryPage\(\)/);assert.match(app,/id="galleryMediaPicker"/);assert.match(app,/data-action="add-gallery-media"/);assert.match(app,/saveEncryptedAttachment\(dataKey,"__gallery__",file\)/);assert.match(app,/populateDocumentAttachments\(\)/)});
test("las noticias toleran fallos parciales de proveedores RSS y muestran artículos con imágenes cuando existen",()=>{assert.match(app,/Promise\.allSettled\(feed\.sources/);assert.match(app,/diariosur\.es\/rss/);assert.match(app,/malagahoy\.es\/rss\/malaga\//);assert.match(app,/feeds\.elpais\.com/);assert.match(app,/www\.eldiario\.es\/rss/);assert.match(app,/function renderNews\(/);assert.match(app,/news-image/)});


test("los recuerdos y entradas del diario pueden vincular fotos ya guardadas en Galería",()=>{assert.match(app,/data-open-gallery-picker=/);assert.match(app,/function openGalleryPhotoPicker\(recordId\)/);assert.match(app,/function linkGalleryPhotoToRecord\(attachmentId,recordId\)/);assert.match(app,/getEncryptedAttachment\(dataKey,attachmentId\)/);assert.match(app,/saveEncryptedAttachment\(dataKey,recordId,file\)/);assert.match(app,/data-link-gallery-photo=/)});


test("Inicio muestra recuerdos sin descifrar masivamente todos los adjuntos y carga su foto de forma individual",()=>{assert.match(app,/const memoryIds=new Set\(\[\.\.\.\(data\.diary\|\|\[\]\),\.\.\.\(data\.memories\|\|\[\]\),\.\.\.\(data\.dayMemories\|\|\[\]\)\]\.map\(item=>item\.id\)\)/);assert.match(app,/memoryPhotos=all\.filter\(a=>a\.type\?\.startsWith\("image\/"\)&&memoryIds\.has\(a\.documentId\)\)/);assert.match(app,/const full=await MiDiaStorage\.getEncryptedAttachment\(dataKey,photo\.id\)/);assert.match(app,/listAllEncryptedAttachments\(dataKey\)/);assert.match(app,/data-lazy-attachment=/);assert.match(app,/hydrateLazyAttachmentImages\(gallery\)/);assert.match(app,/Cuando añadas fotografías a tus recuerdos o entradas del Diario, aparecerán aquí/)});


test("Agenda representa visualmente turnos, descansos, festivos y vacaciones con colores", () => {
  for (const token of ["function shiftKindClass(kind)", "shift-dot-work", "shift-dot-rest", "shift-dot-holiday", "shift-dot-vacation", "data-date-shift", 'data-go="shifts"']) assert.ok(app.includes(token), token);
  for (const token of ["Mañana","Tarde","Noche","Turno partido","isWorkShiftKind"]) assert.ok(app.includes(token), token);
  for (const token of [".calendar-day.shift-work", ".calendar-day.shift-rest", ".calendar-day.shift-vacation", ".calendar-day.shift-holiday", ".shift-kind-work", ".shift-kind-rest"]) assert.ok(css.includes(token), token);
});

test("todos los formularios permiten adjuntar archivos e imágenes y capturar documentos con la cámara",()=>{assert.match(app,/universal-attachments/);assert.match(app,/name="attachments"/);assert.match(app,/name="scanCapture"/);assert.match(app,/capture="environment"/);assert.match(app,/saveEncryptedAttachment\(dataKey,item\.id,file\)/);assert.match(app,/_pendingScanFiles/);assert.match(app,/documentScanCapture/);assert.match(app,/data-attachment-list=/);assert.match(css,/\.universal-attachments/)});

test("el escáner documental corrige perspectiva localmente sin servicios externos",()=>{assert.match(html,/document-scanner\.js/);assert.match(sw,/document-scanner\.js/);assert.match(app,/MiDiaScanner\.open\(file\)/);assert.match(app,/_pendingScanFiles/);assert.match(scanner,/function homography\(/);assert.match(scanner,/function warp\(/);assert.match(scanner,/getImageData/);assert.match(scanner,/Corregir y guardar/);assert.match(scanner,/Blanco y negro/);assert.match(scanner,/Mejorar contraste/);assert.doesNotMatch(scanner,/fetch\(|XMLHttpRequest/);});


test("el escáner dispone de fallback local para Safari si createImageBitmap falla o no existe",()=>{assert.match(scanner,/if\(typeof createImageBitmap==="function"\)/);assert.match(scanner,/new Image\(\)/);assert.match(scanner,/URL\.createObjectURL\(file\)/);assert.match(scanner,/URL\.revokeObjectURL\(imageUrl\)/);assert.match(scanner,/No se pudo abrir la fotografía/);});
test("el escáner valida cuadriláteros degenerados y tolera una matriz SVG no disponible",()=>{assert.match(scanner,/area<width\*height\*\.01/);assert.match(scanner,/if\(!matrix\)return/);assert.match(scanner,/sin cruzarse y con una superficie suficiente/);});


test("las etapas y gastos de proyectos permiten adjuntar archivos y escaneos cifrados vinculados a cada elemento",()=>{assert.match(app,/data-attachment-list=.*esc\(x\.id\)/);assert.match(app,/data-scan-capture=\"true\"/);assert.match(app,/data-project-entry-form=\"stop\"/);assert.match(app,/data-project-entry-form=\"expense\"/);assert.match(app,/saveEncryptedAttachment\(dataKey,entry\.id,file\)/);assert.match(app,/input\.closest\(\"form\"\)/);});


test("las etapas y gastos eliminan sus adjuntos cifrados y el vaciado de papelera limpia los adjuntos anidados",()=>{assert.match(app,/deleteEncryptedDocumentAttachments\(dataKey,entryId\)/);assert.match(app,/async function deleteTrashEntryAttachments\(entry\)[\s\S]*entry\?\.collection==="projects"\)for\(const child of entry\.item\?\.planItems\|\|\[\]\)/);assert.match(app,/async function purgeAllTrash\(\)[\s\S]*await deleteTrashEntryAttachments\(entry\)/);});
test("el filtro MIME de adjuntos secundarios admite archivos de texto",()=>{assert.match(app,/text\\\\?\//);});


test("ESPN consulta calendarios por mes y no usa rangos de fechas que devuelven error",()=>{
 assert.match(sports,/function monthsInWindow\(offset\)/);
 assert.match(sports,/scoreboard\?dates=\"\+task\.month\+\"&limit=1000/);
 assert.doesNotMatch(sports,/scoreboard\?dates=\"\+dateKey\(start\)\+\"-\"\+dateKey\(localDate\(offset\+29\)\)/);
 assert.match(sports,/codes\.flatMap\(id=>months\.map/);
 assert.match(sports,/Array\.from\(\{length:4\}/);
});
test("Deportes ofrece calendarios y previas de periódicos gratuitos según la disciplina",()=>{
 assert.match(sports,/AS · Calendario de LaLiga/);
 assert.match(sports,/EL PAÍS · Resultados de fútbol/);
 assert.match(sports,/EL PAÍS · Agenda de fútbol y baloncesto/);
 assert.match(sports,/Mundo Deportivo · Calendario ACB/);
 assert.match(sports,/pressCalendarsPanel\(current\.sport\)/);
 assert.match(sports,/target=\"_blank\" rel=\"noopener noreferrer\"/);
});


test("el generador PDF local está cargado y cacheado sin dependencias externas",async()=>{
  const pdf=await read("document-pdf.js");
  assert.ok(html.includes("document-pdf.js?v=4"));
  assert.ok(sw.includes("document-pdf.js?v=4"));
  assert.ok(app.includes("MiDiaPDF.open(files)"));
  assert.ok(app.includes("documentPdfCapture"));
  assert.ok(!pdf.includes("fetch("));
  assert.ok(!pdf.includes("XMLHttpRequest"));
  assert.ok(!pdf.includes("https://"));
  assert.ok(pdf.includes("MAX_PAGES = 30"));
  assert.ok(pdf.includes("function makePdf(pages)"));
  assert.ok(pdf.includes("function makeTextLayer(page"));
  assert.ok(pdf.includes("3 Tr"));
  assert.ok(pdf.includes("MiDiaOCR.recognize"));
});


test("OCR usa Tesseract empaquetado localmente y conserva el resultado cifrado",async()=>{
  const deploy=await read(".github/workflows/deploy-preview.yml");
  const ocr=await read("document-ocr.js");
  assert.ok(html.includes("vendor/ocr/tesseract.min.js?v=7"));
  assert.ok(html.includes("vendor/pdfjs/pdf.min.js?v=3"));
  assert.ok(sw.includes("vendor/pdfjs/pdf.worker.min.js"));
  assert.ok(deploy.includes("npm pack pdfjs-dist@3.11.174"));
  assert.ok(ocr.includes("renderPdfPages"));
  assert.ok(app.includes('item.type==="application/pdf"'));
  assert.ok(html.includes("vendor/ocr/tesseract.min.js?v=7"));
  assert.ok(html.includes("document-ocr.js?v=3"));
  assert.ok(sw.includes("document-ocr.js?v=3"));
  assert.ok(sw.includes("spa.traineddata.gz"));
  assert.ok(sw.includes("tesseract-core-simd-lstm.wasm"));
  assert.ok(deploy.includes("npm pack tesseract.js@7.0.0"));
  assert.ok(deploy.includes("npm pack tesseract.js-core@7.0.0"));
  assert.ok(deploy.includes("spa.traineddata.gz"));
  assert.ok(app.includes("MiDiaOCR.recognize"));
  assert.ok(app.includes("updateEncryptedAttachmentMetadata"));
  assert.ok(db.includes("function updateEncryptedAttachmentMetadata(dataKey, id, patch)"));
  assert.ok(db.includes("ocrText"));
  assert.ok(!ocr.includes("fetch("));
});


test("la biblioteca de adjuntos permite filtrar, ordenar, etiquetar y marcar favoritos sin sacar metadatos del cifrado",()=>{
  assert.ok(app.includes("renderMemoryGallery"));
  assert.ok(app.includes("renderAttachmentLibrary"));
  assert.ok(app.includes("gallerySearch"));
  assert.ok(app.includes("attachmentLibrarySearch"));
  assert.ok(app.includes("data-toggle-attachment-favorite"));
  assert.ok(app.includes("data-edit-attachment-tags"));
  assert.ok(app.includes("data-edit-attachment-caption"));
  assert.ok(db.includes("updateEncryptedAttachmentMetadata"));
  assert.ok(db.includes('"favorite", "tags", "caption"'));
});


test("el buscador global encuentra texto OCR cifrado de los adjuntos",()=>{
  assert.match(app,/item\.ocrText/);
  assert.match(app,/Texto OCR disponible/);
  assert.match(app,/data-preview-attachment/);
});


test("las noticias muestran la cobertura real de las tres zonas y detallan los fallos parciales",()=>{assert.match(app,/items:items\.slice\(0,3\)/);assert.match(app,/sourcesTotal:feed\.sources\.length/);assert.match(app,/sourceErrors/);assert.match(app,/partial:sections\.some\(section=>section\.items\.length<3\)/);assert.match(app,/Cobertura parcial: faltan titulares en alguna zona/);assert.match(app,/section\.items\.slice\(0,3\)/)});
test("el santoral declara su cobertura local y enlaza el calendario oficial de la CEE",()=>{assert.match(app,/saintsCalendar\.length/);assert.match(app,/conferenciaepiscopal\.es\/calendario-liturgico-pastoral-2026-2027/);assert.match(app,/[Nn]o sustituye al calendario litúrgico oficial ni al Martirologio Romano/i)});

 
test("el Santoral permite recorrer todas las fechas locales y conserva la búsqueda por nombre", () => {
  assert.ok(app.includes('id="saintView"'));
  assert.ok(app.includes('value="all"'));
  assert.ok(app.includes('saintView==="all"||x.date===date'));
  assert.ok(app.includes('function saintResults(){'));
  assert.ok(app.includes('Calendario Litúrgico-Pastoral oficial de la CEE 2026–2027'));
  assert.ok(app.includes('no un calendario exhaustivo ni oficial'));
});

 
test("el selector de vista y la fecha del Santoral actualizan también el resumen de resultados", () => {
  assert.ok(app.includes('if(e.target?.id==="saintView"){saintView=e.target.value==="all"?"all":"date";if(active==="saints")render();return}'));
  assert.ok(app.includes('if(e.target?.id==="saintDate"){saintDate=e.target.value||today();saintView="date";saintQuery="";if(active==="saints")render();return}'));
});


test("IndexedDB informa de cuota y permite solicitar persistencia local", () => {
  assert.match(db, /async function getStorageStatus\(\)/);
  assert.match(db, /storage\.estimate\(\)/);
  assert.match(db, /storage\.persisted\(\)/);
  assert.match(db, /async function requestStoragePersistence\(\)/);
  assert.match(db, /storage\.persist\(\)/);
  assert.match(db, /getStorageStatus, requestStoragePersistence/);
  assert.match(app, /data-action="refresh-storage"/);
  assert.match(app, /data-action="request-storage-persistence"/);
  assert.match(app, /navegador no ofrece información de cuota/);
});

test("IndexedDB convierte errores de cuota en mensajes recuperables y aborta escrituras fallidas", () => {
  assert.match(db, /function storageError\(error/);
  assert.match(db, /QuotaExceededError/);
  assert.match(db, /tx\?\.abort\(\)/);
  assert.match(db, /No cierres la aplicación mientras se recupera/);
});

test("los adjuntos tienen límites defensivos en la capa de almacenamiento", () => {
  assert.ok(db.includes("file.size > 40 * 1024 * 1024"));
  assert.match(db, /normalizedDocumentId\.length > 256/);
  assert.match(db, /name\.length > 255 \|\| type\.length > 128/);
});

test("las actualizaciones concurrentes de metadatos de un mismo adjunto se serializan", () => {
  assert.match(db, /const metadataQueues = new Map\(\)/);
  assert.match(db, /function updateEncryptedAttachmentMetadata\(dataKey, id, patch\)/);
  assert.match(db, /const previous = metadataQueues\.get\(id\) \|\| Promise\.resolve\(\)/);
  assert.match(db, /performEncryptedAttachmentMetadataUpdate\(dataKey, id, patch\)/);
});


test("la galería usa metadatos cifrados sin descifrar todos los binarios en cada render", () => {
  assert.match(db, /async function listAllEncryptedAttachments\(dataKey\)/);
  assert.match(db, /listAllEncryptedAttachments, updateEncryptedAttachmentMetadata/);
  assert.match(app, /MiDiaStorage\.listAllEncryptedAttachments\(dataKey\)/);
  assert.match(app, /function hydrateLazyAttachmentImages\(root/);
  assert.match(app, /new IntersectionObserver/);
  assert.match(app, /data-lazy-attachment/);
  assert.match(app, /MiDiaStorage\.getEncryptedAttachment\(dataKey,id\)/);
  assert.match(app, /async function loadBackupAttachmentsForExport\(key\)/);
  assert.match(app, /MiDiaStorage\.listAllEncryptedAttachments\(key\)/);
  assert.match(app, /MiDiaStorage\.getAllEncryptedAttachmentsWithReport\(key\)/);
  assert.match(app, /totalBytes>40\*1024\*1024/);
  assert.match(app, /const informe=await loadBackupAttachmentsForExport\(dataKey\)/);
});


test("la eliminación definitiva de un proyecto desde la papelera limpia también los adjuntos de sus etapas y gastos",()=>{
  assert.match(app,/entry\?\.collection==="projects"\)for\(const child of entry\.item\?\.planItems\|\|\[\]\)if\(child\?\.id\)await MiDiaStorage\.deleteEncryptedDocumentAttachments\(dataKey,child\.id\)/);
});


test("la galería pagina los resultados para limitar el DOM y la carga inicial en iPhone", () => {
  assert.match(app, /let galleryVisibleCount=60/);
  assert.match(app, /media=media\.slice\(0,galleryVisibleCount\)/);
  assert.match(app, /data-action="gallery-more"/);
  assert.match(app, /galleryVisibleCount\+=60/);
  assert.match(app, /galleryVisibleCount=60;renderMemoryGallery\(\)/);
});


test("la cola de guardado captura la clave activa antes de que iOS suspenda la página", () => {
  assert.match(app, /function save\(\)\{if\(!dataKey\)return Promise\.resolve\(false\);const key=dataKey,snapshot=JSON\.parse\(JSON\.stringify\(data\)\);saveQueue=saveQueue\.then\(\(\)=>MiDiaStorage\.saveEncryptedData\(key,snapshot,knownDataVersion\)/);
  assert.match(app, /window\.addEventListener\("pagehide",\(\)=>\{appLifecycle\+\+;needsReauth=true;MiDiaSecurity\.lock\(\);dataKey=null/);
});


test("la aplicación ya no lee ni mantiene una ruta paralela de datos en localStorage", () => {
  // A-12 (test.101): el borrado total sí limpia localStorage con removeItem,
  // pero la app nunca lee ni escribe datos ahí: no hay getItem ni setItem.
  assert.doesNotMatch(app, /localStorage\.getItem\(/);
  assert.doesNotMatch(app, /localStorage\.setItem\(/);
  assert.match(app, /localStorage\.removeItem\(/);
  assert.match(app, /WIPE_LOCAL_STORAGE_KEYS/);
  assert.doesNotMatch(app, /function load\(\)/);
  assert.match(security, /const LEGACY_KEY = "midia20_data"/);
  assert.match(security, /localStorage\.removeItem\(LEGACY_KEY\)/);
});


test("las copias descifran adjuntos de forma secuencial para reducir picos de memoria", () => {
  assert.match(db, /const items = \[\][^;]*;[\s\S]*for \(const record of rows\)[\s\S]*items\.push\(/);
  assert.match(db, /Descifrar secuencialmente reduce los picos de memoria/);
  assert.match(db, /return items;/);
});


test("la biblioteca de adjuntos descifra sus metadatos de forma secuencial", () => {
  assert.match(db, /async function listAllEncryptedAttachments\(dataKey\)[\s\S]*for \(const record of rows\)[\s\S]*return items;/);
  assert.match(db, /async function listEncryptedAttachments\(dataKey, documentId\)[\s\S]*for \(const record of rows\)[\s\S]*if \(item\.documentId === documentId\) items\.push\(item\)/);
});


test("la biblioteca general pagina adjuntos y reinicia el límite al buscar o filtrar",()=>{
  assert.match(app,/let attachmentLibraryVisibleCount=60/);
  assert.match(app,/const visible=items\.slice\(0,attachmentLibraryVisibleCount\)/);
  assert.match(app,/data-action="attachment-library-more"/);
  assert.match(app,/case"attachment-library-more":attachmentLibraryVisibleCount\+=60;renderAttachmentLibrary\(\);break/);
  assert.match(app,/attachmentLibraryVisibleCount=60;renderAttachmentLibrary\(\)/);
});


test("la validación de copias comprueba tamaño Base64 sin crear una segunda copia binaria",()=>{
  const start=security.indexOf("async function decryptEncryptedBackup");
  const end=security.indexOf("window.MiDiaSecurity",start);
  const restore=security.slice(start,end);
  assert.match(restore,/const decodedSize = item\.data\.length \/ 4 \* 3 - padding/);
  assert.match(restore,/contenido Base64 de un archivo adjunto no es válido/);
  assert.doesNotMatch(restore,/MiDiaCrypto\.fromBase64\(item\.data\)/);
});


test("las copias consultan metadatos y aplican límites antes de descifrar adjuntos binarios",()=>{
  const start=app.indexOf("async function loadBackupAttachmentsForExport");
  const end=app.indexOf("function downloadBackupPack",start);
  const preflight=app.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.match(preflight,/listAllEncryptedAttachments\(key\)/);
  assert.match(preflight,/planPartialBackup/);
  assert.match(preflight,/getEncryptedAttachmentsByIds\(key,plan\.includedIds\)/);
  assert.equal((app.match(/loadBackupAttachmentsForExport\(dataKey\)/g)||[]).length,2);
});


test("la PWA oculta la vista al pasar a segundo plano y la recupera al volver", () => {
  assert.match(html, /id="privacyCurtain"/);
  assert.match(css, /\.privacy-curtain\[hidden\]\{display:none\}/);
  assert.match(app, /if\(document\.visibilityState==="hidden"\)\{hiddenAt=Date\.now\(\);if\(curtain\)curtain\.hidden=false/);
  assert.match(app, /if\(curtain\)curtain\.hidden=true;registerActivity\(\)/);
});


test("el límite de cada adjunto no supera el límite total de una copia cifrada", () => {
  assert.ok(db.includes("file.size > 40 * 1024 * 1024"));
  assert.ok(db.includes("El archivo supera el límite de 40 MB"));
  assert.ok(app.includes("file.size<=40*1024*1024"));
  assert.ok(app.includes("fotos o vídeos de hasta 40 MB"));
  assert.ok(security.includes("totalBytes > 40 * 1024 * 1024"));
});

test("los formularios y proyectos respetan el límite de 40 MB y las copias grandes validan Base64 sin regex masivas", () => {
  assert.equal((app.match(/file\.size>40\*1024\*1024/g) || []).length, 4); /* + motor genérico y foto de recuerdo del día (test.155) */
  assert.equal(app.includes("file.size>50*1024*1024"), false);
  assert.match(app, /function isValidBase64\(value\)/);
  assert.match(app, /const padding=value\.endsWith\("=="\)\?2:value\.endsWith\("="\)\?1:0/);
  assert.match(app, /!isValidBase64\(x\.data\)/);
  assert.equal(app.includes("A-Za-z0-9+\\/]{4}"), false);
});


test("la papelera solo purga adjuntos después de guardar la eliminación y revierte si falla el guardado", () => {
  const helperStart=app.indexOf("async function deleteTrashEntryAttachments");
  const singleStart=app.indexOf("async function purgeTrashEntry",helperStart);
  const allStart=app.indexOf("async function purgeAllTrash",singleStart);
  const helperEnd=app.indexOf("function requestBackupPassword",allStart);
  assert.ok(helperStart>=0&&singleStart>helperStart&&allStart>singleStart&&helperEnd>allStart);
  const single=app.slice(singleStart,allStart);
  const all=app.slice(allStart,helperEnd);
  assert.ok(single.indexOf("await save()")<single.indexOf("await deleteTrashEntryAttachments(entry)"));
  assert.match(single,/if\(!await save\(\)\)\{data\.trash=previous;/);
  assert.ok(all.indexOf("await save()")<all.indexOf("await deleteTrashEntryAttachments(entry)"));
  assert.match(all,/if\(!await save\(\)\)\{data\.trash=previous;/);
  assert.match(app,/await purgeTrashEntry\(i\)/);
  assert.match(app,/const result=await purgeAllTrash\(\)/);
});

test("la eliminación de etapas y gastos restaura el elemento si no se puede guardar", () => {
  assert.match(app,/const previousItems=project\.planItems\|\|\[\];project\.planItems=previousItems\.filter\(x=>x\.id!==entryId\);if\(!await save\(\)\)\{project\.planItems=previousItems;/);
});


test("la biblioteca de adjuntos identifica correctamente el módulo de origen y los elementos en papelera", () => {
  const start=app.indexOf("function attachmentLabel(id)");
  const end=app.indexOf("function attachmentDateValue",start);
  const label=app.slice(start,end);
  assert.ok(start>=0&&end>start);
  for(const key of ["tasks","events","habits","transactions","budgets","diary","memories","shopping","meals","recipes","students","lessons","projects","documents","sports","shifts","wellbeing","routines","pantry","evaluations","places","dietPlans"]) assert.ok(label.includes(key+":"));
  assert.match(label,/row\.collection==="projects"[\s\S]*row\.item\?\.planItems/);
  assert.match(label,/return "Archivo adjunto"/);
});


test("mover un registro a la papelera revierte el cambio si falla el guardado cifrado", () => {
  const start=app.indexOf("async function removeItem(k,id)");
  const end=app.indexOf("async function deleteTrashEntryAttachments",start);
  const fn=app.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.match(fn,/const previousTrash=data\.trash\.slice\(\)/);
  assert.ok(fn.indexOf("if(!await save())")<fn.indexOf("render()"));
  assert.match(fn,/data\[col\]=a;data\.trash=previousTrash/);
  assert.match(fn,/El elemento y sus adjuntos siguen conservados/);
});


test("la navegación marca la sección activa en escritorio y móvil con semántica accesible", () => {
  const start=app.indexOf("function nav()");
  const end=app.indexOf("function setActive",start);
  const fn=app.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.match(fn,/aria-current="page"/);
  assert.match(fn,/moreActive=active==="modules"\|\|\(!primaryIds\.includes\(active\)&&active!=="settings"\)/);
  assert.match(fn,/active==="settings"/);
  assert.match(fn,/aria-label="Mostrar todos los módulos"/);
  assert.match(fn,/type="button"/);
});

test("la navegación mantiene objetivos táctiles mínimos y estados visibles de foco", () => {
  assert.match(css,/\.nav-link\{min-height:44px\}/);
  assert.match(css,/\.top-actions \.icon-btn,\.top-actions \.avatar\{min-width:44px;min-height:44px\}/);
  assert.match(css,/\.mobile-nav \.nav-link\{min-height:48px\}/);
  assert.match(css,/\.nav-link:focus-visible/);
});


test("el acceso Módulos de la barra inferior abre un directorio funcional y mantiene el estado activo", () => {
  assert.match(app,/case"all-modules":setActive\("modules"\);break/);
  assert.match(app,/active==="modules"\?modulesPage\(\)/);
  assert.match(app,/function modulesPage\(\)[\s\S]*MODULE_GROUPS\.map\(moduleGroupHtml\)/);
  assert.match(app,/function moduleGroupHtml\(g\)/);
  assert.match(app,/class="module-group /);
  assert.match(app,/id="moduleFilter"/);
  assert.match(app,/recentModulesHtml\(\)/);
  assert.match(app,/data-go=.*m\.id/);
  assert.match(app,/moreActive=active==="modules"\|\|\(!primaryIds\.includes\(active\)&&active!=="settings"\)/);
});

test("el directorio de módulos y los controles comparten estilos adaptables", () => {
  assert.match(css,/--control-height:44px/);
  assert.match(css,/\.module-directory \.module-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/);
  assert.match(css,/@media\(max-width:650px\)[\s\S]*\.module-directory \.module-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/button:focus-visible,a:focus-visible,input:focus-visible/);
});


test("seleccionar un día del calendario abre su agenda sin confundirlo con crear un evento", () => {
  assert.match(app,/data-date-event=/);
  assert.match(app,/const dateEvent=e\.target\.closest\("\[data-date-event\]"\)/);
  assert.match(app,/const dt=e\.target\.closest\("\[data-date\]"\);if\(dt\)\{highlightedEventId=null;calendarDate=new Date\(dt\.dataset\.date\+"T12:00:00"\);calendarMode="day";render\(\);return\}/);
  assert.match(app,/aria-pressed=.*key===keyDate\(calendarDate\)/);
  assert.match(css,/\.calendar-day\.selected/);
  assert.match(css,/\.calendar-modes \.btn/);
});


test("la cabecera del calendario identifica el intervalo de mes, semana o día", () => {
  assert.match(app,/const periodLabel=calendarMode==="day"\?/);
  assert.match(app,/calendarMode==="week"\?\(\(\)=>\{/);
  assert.match(app,/role="group" aria-label="Navegar por el calendario"/);
  assert.match(app,/aria-label="Periodo anterior"/);
  assert.match(app,/aria-label="Periodo siguiente"/);
  assert.match(app,/aria-live="polite"/);
  assert.match(app,/aria-pressed=/);
});

test("la agenda semanal y diaria resume tareas, eventos y turnos con diseño adaptable", () => {
  assert.match(app,/pending\+' pendientes · '\+completed\+' completadas/);
  assert.match(app,/calendar-week-list/);
  assert.match(css,/\.calendar-day-summary/);
  assert.match(css,/\.calendar-week-list\{display:grid;gap:12px\}/);
  assert.match(css,/@media\(max-width:650px\)[\s\S]*\.calendar-agenda-day \.content-grid\{grid-template-columns:1fr\}/);
  assert.match(css,/\.calendar-toolbar\{display:flex/);
});


test("los registros de todos los módulos pueden vincular fotografías desde la Galería privada", () => {
  const start=app.indexOf("async function linkGalleryPhotoToRecord");
  const end=app.indexOf("async function downloadAttachment",start);
  const fn=app.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.match(fn,/new Set\(Object\.values\(collections\)\)/);
  assert.match(fn,/MiDiaStorage\.saveEncryptedAttachment\(dataKey,recordId,file\)/);
  assert.match(app,/attachment-gallery-trigger" data-open-gallery-picker=/);
  assert.match(app,/data-open-gallery-picker=.*target\.dataset\.attachmentList/);
});

test("los formularios muestran los archivos seleccionados antes de guardarlos", () => {
  assert.match(app,/function renderPendingAttachmentSummary\(form\)/);
  assert.match(app,/data-pending-attachments aria-live="polite"/);
  assert.match(app,/renderPendingAttachmentSummary\(e\.target\.closest\("form"\)\)/);
  assert.match(app,/renderPendingAttachmentSummary\(form\)/);
  assert.match(css,/\.pending-attachment-chips/);
  assert.match(css,/\.universal-attachments \.attachment-input-actions/);
});


test("los formularios móviles mantienen accesibles las acciones y respetan las áreas seguras del iPhone", () => {
  assert.match(css,/\.modal\{overscroll-behavior:contain;-webkit-overflow-scrolling:touch/);
  assert.match(css,/@media\(max-width:650px\)[\s\S]*\.modal-foot\{position:sticky;bottom:calc\(-14px - var\(--app-safe-bottom,0px\)\)/);
  assert.match(css,/\.modal-head\{position:sticky;top:-16px/);
  assert.match(css,/\.field input,\.field select\{min-height:44px\}/);
  assert.match(css,/\.item-controls \.item-action\{min-height:40px\}/);
  assert.match(css,/--app-safe-bottom/);
});

/* --- Novedades, lotería, tickets y compra · 2026-12-10 (versión 2.0.0-test.92) --- */

test("la tarjeta de novedades aparece al cambiar de versión y se puede descartar", () => {
  assert.match(app, /Novedades de la versión/);
  assert.match(app, /function releaseNotesCard\(\)/);
  assert.match(app, /data-action="dismiss-release-notes"/);
  assert.match(app, /data-action="show-release-notes"/);
  assert.match(app, /data\.settings\.seenBuild/);
  assert.match(app, /const RELEASE_NOTES=\[/);
  assert.match(css, /\.release-notes-card/);
});

test("los avisos de lotería re-comprueban los números guardados con la misma fuente", () => {
  assert.match(lottery, /function checkSavedNumbers\(checks\)/);
  assert.match(lottery, /function parseSavedNumbers\(entry\)/);
  assert.match(lottery, /checkSaved: checkSavedNumbers/);
  assert.match(lottery, /Comprobar mis números guardados/);
  assert.match(lottery, /data-lot-check-saved/);
  assert.match(app, /maybeCheckLotteryAlerts\(\)/);
  assert.match(app, /lottery-win-card/);
  assert.match(app, /¡Tienes un premio de lotería!/);
  assert.match(css, /\.lottery-win-card/);
});

test("parseSavedNumbers entiende los números guardados de cada juego", () => {
  const ctx = { window: {}, console };
  vm.runInNewContext(lottery, ctx);
  const parse = ctx.window.MiDiaLottery._test.parseSavedNumbers;
  const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
  same(parse({ game: "nacional", numbersText: "Décimo 46448" }), { game: "nacional", decimo: "46448" });
  same(parse({ game: "primitiva", numbersText: "Números: 03 - 12 - 25 - 31 - 40 - 44 · Reintegro: 07" }), { game: "primitiva", main: [3, 12, 25, 31, 40, 44], extra: 7, extras: null });
  same(parse({ game: "euromillones", numbersText: "Números: 05 - 11 - 23 - 34 - 49 · Estrellas: 02 - 09" }), { game: "euromillones", main: [5, 11, 23, 34, 49], extra: null, extras: [2, 9] });
  same(parse({ game: "quiniela", numbersText: "Quiniela: 1 X 2 1 X 2 1 X 2 1 X 2 1 X 2" }).signs, ["1", "X", "2", "1", "X", "2", "1", "X", "2", "1", "X", "2", "1", "X", "2"]);
  same(parse({ game: "quinigol", numbersText: "Quinigol: 1-0  2-1  0-0  1-1  2-0  0-2" }).picks, [{ l: "1", v: "0" }, { l: "2", v: "1" }, { l: "0", v: "0" }, { l: "1", v: "1" }, { l: "2", v: "0" }, { l: "0", v: "2" }]);
  assert.equal(parse({ game: "nacional", numbersText: "" }), null);
});

test("el ticket escaneado rellena el gasto sin guardarlo solo", () => {
  assert.match(app, /data-action="scan-receipt"/);
  assert.match(app, /id="receiptScanFile"/);
  assert.match(app, /function scanReceiptFile\(file\)/);
  assert.match(app, /function openReceiptForm\(p,text\)/);
  assert.match(app, /MiDiaOCR\.recognize\(file,\{lang:"spa"\}\)/);
  const start = app.indexOf("function openReceiptForm(p,text){");
  const end = app.indexOf("async function scanReceiptFile", start);
  const fn = app.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(fn, /openForm\("transactions"\)/);
  assert.doesNotMatch(fn, /\.push\(/);
  assert.doesNotMatch(fn, /await save\(\)/);
});

function pureHelpers() {
  const m = app.match(/\/\* PURE-START \*\/([\s\S]*?)\/\* PURE-END \*\//);
  assert.ok(m, "Falta el bloque de funciones puras");
  const ctx = {};
  vm.runInNewContext(m[1], ctx);
  return ctx;
}

test("parseReceiptText lee el total y el comercio de un ticket", () => {
  const { parseReceiptText } = pureHelpers();
  const ticket = "MERCADONA S.A.\n09/12/2026 10:15\nPan 1,20\nLeche 2,50\nTOTAL 12,34 €\nIVA incluido\n";
  const r = parseReceiptText(ticket);
  assert.equal(r.merchant, "MERCADONA S.A.");
  assert.equal(r.total, 12.34);
  const sinTotal = "SUPER FICTICIO\nArroz 3,20\nAceite 5,10\n";
  const r2 = parseReceiptText(sinTotal);
  assert.equal(r2.merchant, "SUPER FICTICIO");
  assert.equal(r2.total, 5.10);
  const conFecha = "TIENDA FICTICIA\n09/12/2026\nCafé 4,50\n";
  assert.equal(parseReceiptText(conFecha).total, 4.50);
  assert.equal(parseReceiptText("").total, null);
});

test("la lista de la compra agrupa cantidades y enseña vista previa antes de añadir", () => {
  assert.match(app, /function buildShoppingPreview\(/);
  assert.match(app, /function shoppingPreviewCard\(\)/);
  assert.match(app, /data-action="shopping-preview-add"/);
  assert.match(app, /data-action="shopping-preview-cancel"/);
  const gStart = app.indexOf('case"generate-shopping-list"');
  const gEnd = app.indexOf('case"shopping-preview-add"', gStart);
  const gFn = app.slice(gStart, gEnd);
  assert.ok(gStart >= 0 && gEnd > gStart);
  assert.doesNotMatch(gFn, /records\("shopping"\)\.push/);
  assert.match(gFn, /shoppingPreview=items/);
  assert.match(css, /\.shopping-preview-card/);
});

test("parseShoppingIngredient y buildShoppingPreview agrupan y suman", () => {
  const { parseShoppingIngredient, buildShoppingPreview } = pureHelpers();
  const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
  same(parseShoppingIngredient("500 g de arroz"), { qty: 500, unit: "g", name: "arroz" });
  same(parseShoppingIngredient("2 huevos"), { qty: 2, unit: "", name: "huevos" });
  same(parseShoppingIngredient("arroz"), { qty: 1, unit: "", name: "arroz" });
  const preview = buildShoppingPreview(
    ["500 g de arroz", "500 g de arroz", "2 huevos", "1 kg de arroz"],
    ["Leche"], ["Aceite"]
  );
  const arrozG = preview.find((x) => x.title === "arroz" && x.unit === "g");
  assert.equal(arrozG.qty, 1000);
  assert.equal(arrozG.qtyText, "1000 g");
  assert.ok(preview.find((x) => x.title === "huevos" && x.qty === 2));
  assert.ok(preview.find((x) => x.title === "arroz" && x.unit === "kg"));
  const sinDuplicados = buildShoppingPreview(["Leche", "Arroz"], ["leche"], []);
  assert.equal(sinDuplicados.length, 1);
  assert.equal(sinDuplicados[0].title, "Arroz");
  const enDespensa = buildShoppingPreview(["Aceite", "Arroz"], [], ["aceite"]);
  assert.equal(enDespensa.length, 1);
});

test("los gastos fijos mensuales avisan en el Asesor si faltan este mes", () => {
  assert.match(app, /\["fixed","Gasto fijo mensual","select",0,\["No","Sí"\]\]/);
  assert.match(app, /missingFixed/);
  assert.match(app, /Faltan gastos fijos de este mes/);
  assert.match(app, /go:"finance",goLabel:"Revisar en Gastos"/);
});

test("Inicio tiene acciones rápidas, incluido escanear ticket", () => {
  assert.match(app, /function quickActionsCard\(\)/);
  assert.match(app, /Acciones rápidas/);
  assert.match(app, /data-new="transactions">＋ Gasto/);
  assert.match(app, /quickActionsCard\(\)\+weeklySummaryCard\(\)\+favoriteTeamsCard\(\)\+tripCountdownCard\(\)\+recuerdosHomeCards\(\)\+onThisDayCard\(\)\+savedNewsCard\(\)\+remindersHomeCard\(\)\+habitRemindersHomeCard\(\)/);
  assert.match(css, /\.quick-actions-card/);
});

/* --- Noticias por robot y auto-actualización · 2026-12-10 (versión 2.0.0-test.93) --- */

test("parseRssFeed entiende RSS 2.0 con CDATA, medios y entidades", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel><title>Prueba</title>
<item><title><![CDATA[Gol del Málaga &amp; victoria]]></title><link>https://ejemplo.test/noticia-1</link><pubDate>Wed, 10 Dec 2026 08:00:00 GMT</pubDate><description><![CDATA[El Málaga gana <img src="https://ejemplo.test/foto.jpg"> en casa.]]></description><dc:creator>Diario Prueba</dc:creator><media:content url="https://ejemplo.test/media.jpg" type="image/jpeg" /></item>
<item><title>Sin enlace</title><description>Sin URL válida</description></item>
<item><title>Repetida</title><link>https://ejemplo.test/noticia-2</link><pubDate>Wed, 10 Dec 2026 09:00:00 GMT</pubDate><description>Duplicada por URL</description></item>
</channel></rss>`;
  const items = parseRssFeed(xml);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "Gol del Málaga & victoria");
  assert.equal(items[0].url, "https://ejemplo.test/noticia-1");
  assert.equal(items[0].source, "Diario Prueba");
  assert.equal(items[0].image, "https://ejemplo.test/media.jpg");
  assert.equal(items[1].title, "Repetida");
});

test("parseRssFeed entiende Atom con enlace href", () => {
  const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Entrada Atom</title><link href="https://ejemplo.test/atom-1" /><updated>2026-12-10T07:00:00Z</updated><summary>Resumen atom</summary></entry></feed>`;
  const items = parseRssFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].url, "https://ejemplo.test/atom-1");
  assert.equal(items[0].date, "2026-12-10T07:00:00Z");
  assert.throws(() => parseRssFeed("<rss><parsererror>mal</parsererror></rss>"), /formato válido/);
});

test("buildHomeRecord agrupa por sección, dedupica y corta a 3 titulares", () => {
  const now = Date.now();
  const item = (title, url, date) => ({ title, url, date, source: "", image: "", description: "" });
  const rec = buildHomeRecord([
    { key: "malaga", title: "Málaga y provincia", sources: [{ name: "A" }, { name: "B" }], settled: [
      { status: "fulfilled", value: [item("T1", "https://x.test/1", "2026-12-10T08:00:00Z"), item("T2", "https://x.test/2", "2026-12-10T09:00:00Z"), item("T3", "https://x.test/3", "2026-12-10T07:00:00Z"), item("T4", "https://x.test/4", "2026-12-10T06:00:00Z")] },
      { status: "rejected", reason: new Error("caída") }
    ]},
    { key: "espana", title: "España", sources: [{ name: "C" }], settled: [
      { status: "fulfilled", value: [item("T2", "https://x.test/9", "2026-12-10T10:00:00Z")] }
    ]}
  ], now);
  assert.equal(rec.sections[0].items.length, 3);
  assert.equal(rec.sections[0].items[0].title, "T2");
  assert.equal(rec.sections[0].sourcesOk, 1);
  assert.equal(rec.sections[0].sourcesTotal, 2);
  assert.deepEqual(rec.sections[0].sourceErrors, ["B"]);
  assert.equal(rec.sections[1].items.length, 0);
  assert.equal(rec.partial, true);
  assert.equal(rec.savedAt, now);
});

test("buildSportsRecord deduce el deporte y dedupica por URL", () => {
  const now = Date.now();
  const rec = buildSportsRecord([
    { feed: { name: "MARCA", sport: "General", home: "https://marca.test/" }, status: "fulfilled", value: [
      { title: "Alcaraz gana el torneo de tenis", url: "https://x.test/a", date: "2026-12-10T08:00:00Z", source: "", image: "", description: "" },
      { title: "Alcaraz gana el torneo de tenis", url: "https://x.test/a", date: "2026-12-10T08:00:00Z", source: "", image: "", description: "" }
    ]},
    { feed: { name: "AS · Fútbol", sport: "Fútbol", home: "https://as.test/" }, status: "rejected", reason: new Error("x") }
  ], now);
  assert.equal(rec.items.length, 1);
  assert.equal(rec.items[0].sport, "Tenis");
  assert.equal(rec.items[0].publisher, "MARCA");
  assert.deepEqual(rec.errors, ["AS · Fútbol"]);
  assert.equal(rec.total, 2);
  assert.equal(rec.fetchedAt, new Date(now).toISOString());
});

test("isFreshRobotNews acepta un archivo reciente y rechaza viejo, vacío o sin versión", () => {
  const now = Date.now();
  const fresh = { version: 1, generatedAt: new Date(now).toISOString(), home: { sections: [{ items: [{ title: "x" }] }] } };
  assert.equal(isFreshRobotNews(fresh, now), true);
  assert.equal(isFreshRobotNews({ ...fresh, generatedAt: new Date(now - 7 * 3600000).toISOString() }, now), false);
  assert.equal(isFreshRobotNews({ ...fresh, generatedAt: new Date(now + 3600000).toISOString() }, now), false);
  assert.equal(isFreshRobotNews({ ...fresh, version: 2 }, now), false);
  assert.equal(isFreshRobotNews({ ...fresh, home: { sections: [{ items: [] }] } }, now), false);
  assert.equal(isFreshRobotNews({ ...fresh, home: {} }, now), false);
  assert.equal(isFreshRobotNews(null, now), false);
});

test("homePublishDecision no publica sin titulares de Inicio y sí publica con ellos", () => {
  assert.equal(homePublishDecision(0), false);
  assert.equal(homePublishDecision(1), true);
  assert.equal(homePublishDecision(15), true);
  assert.match(script, /if \(!homePublishDecision\(totalHome\)\) \{/);
  assert.match(script, /Se conserva el news\.json anterior/);
  assert.match(script, /La ejecución termina sin fallo/);
});

test("la app lee news.json del robot antes que los proxies y conserva el respaldo", () => {
  assert.match(app, /raw\.githubusercontent\.com\/pelipo522-dotcom\/mi-dia-2-0-pruebas\/mi-dia-2-0\/news\.json/);
  assert.match(app, /const NEWS_ROBOT_URL=/);
  assert.match(app, /function fetchRobotNews\(\)/);
  assert.match(app, /isUsableRobotNews\(doc,Date\.now\(\)\)/);
  assert.match(app, /await fetchRobotNews\(\)/);
  assert.match(app, /viaRobot:true/);
  assert.match(app, /Actualizado por el robot/);
  assert.match(app, /function fetchNewsRSS\(source\)/);
  assert.match(app, /proxy\.cors\.dev/);
  const robotUrl = (src) => src.match(/raw\.githubusercontent\.com\/pelipo522-dotcom\/mi-dia-2-0-pruebas\/mi-dia-2-0\/news\.json/)[0];
  assert.equal(robotUrl(app), robotUrl(sports));
  assert.match(sports, /function fetchRobotSportsNews\(\)/);
  assert.match(sports, /await fetchRobotSportsNews\(\)/);
});

test("newsAutoRefreshDue solo pide actualizar si han pasado 60 minutos o no hay caché", () => {
  const { newsAutoRefreshDue, isUsableRobotNews } = pureHelpers();
  const now = Date.now();
  assert.equal(newsAutoRefreshDue(now - 59 * 60 * 1000, now), false);
  assert.equal(newsAutoRefreshDue(now - 60 * 60 * 1000, now), true);
  assert.equal(newsAutoRefreshDue(now - 5 * 3600000, now), true);
  assert.equal(newsAutoRefreshDue(null, now), true);
  assert.equal(newsAutoRefreshDue(undefined, now), true);
  assert.equal(newsAutoRefreshDue(now - 1000, now), false);
  const fresh = { version: 1, generatedAt: new Date(now).toISOString(), home: { sections: [{ items: [{ title: "x" }] }] } };
  assert.equal(isUsableRobotNews(fresh, now), true);
  assert.equal(isUsableRobotNews({ ...fresh, generatedAt: new Date(now - 7 * 3600000).toISOString() }, now), false);
  assert.equal(isUsableRobotNews({ ...fresh, version: 0 }, now), false);
  assert.equal(isUsableRobotNews({ ...fresh, home: { sections: [] } }, now), false);
});

test("la auto-actualización corre al arrancar y al volver, y Deportes al abrirse", () => {
  assert.match(app, /function maybeAutoRefreshNews\(\)/);
  assert.match(app, /autoNewsRunning/);
  assert.match(app, /autoNewsLastAt/);
  assert.match(app, /checkAppUpdate\(\);maybeAutoRefreshNews\(\);/);
  assert.match(app, /if\(!document\.hidden\)\{checkAppUpdate\(\);maybeAutoRefreshNews\(\)\}/);
  assert.match(app, /Actualizado por el robot/);
  assert.match(sports, /cacheAgeMs/);
  assert.match(sports, /refreshNews\(false\)\.catch/);
  assert.match(sports, /robot de GitHub/);
});

/* --- Asesor con memoria, órdenes nuevas y «Cuéntame mi día» · 2026-12-10 (versión 2.0.0-test.94) --- */

test("parseEsAmount entiende importes en formato es-ES", () => {
  const { parseEsAmount } = pureHelpers();
  assert.equal(parseEsAmount("20"), 20);
  assert.equal(parseEsAmount("20,50"), 20.5);
  assert.equal(parseEsAmount("20 €"), 20);
  assert.equal(parseEsAmount("20,50 €"), 20.5);
  assert.equal(parseEsAmount("1.234,56"), 1234.56);
  assert.equal(parseEsAmount("12.34"), 12.34);
  assert.equal(parseEsAmount("3,5"), 3.5);
  assert.equal(parseEsAmount(""), null);
  assert.equal(parseEsAmount("abc"), null);
});

test("parseAdvisorExpense lee importe y categoría de la frase", () => {
  const { parseAdvisorExpense } = pureHelpers();
  assert.equal(JSON.stringify(parseAdvisorExpense("Apunta un gasto de 20 € en comida")), JSON.stringify({ amount: 20, category: "Alimentación", title: "Gasto en comida" }));
  const t = parseAdvisorExpense("Apunta un gasto de 20,50 en transporte");
  assert.equal(t.amount, 20.5);
  assert.equal(t.category, "Transporte");
  const o = parseAdvisorExpense("Apunta un gasto de 3,5 en ocio");
  assert.equal(o.amount, 3.5);
  assert.equal(o.category, "Ocio");
  assert.equal(parseAdvisorExpense("Apunta un gasto en comida"), null);
  assert.equal(parseAdvisorExpense("Apunta un gasto de 0 € en comida"), null);
});

test("advisorDetectFollowUp distingue seguimientos de preguntas nuevas", () => {
  const { advisorDetectFollowUp } = pureHelpers();
  assert.equal(JSON.stringify(advisorDetectFollowUp("¿y eso cuánto era en total?")), JSON.stringify({ kind: "total", period: null }));
  assert.equal(JSON.stringify(advisorDetectFollowUp("¿y la semana pasada?")), JSON.stringify({ kind: "prev-period", period: "last-week" }));
  assert.equal(JSON.stringify(advisorDetectFollowUp("¿y el mes pasado?")), JSON.stringify({ kind: "prev-period", period: "last-month" }));
  assert.equal(JSON.stringify(advisorDetectFollowUp("¿y eso?")), JSON.stringify({ kind: "detail", period: null }));
  assert.equal(advisorDetectFollowUp("¿cuánto he gastado esta semana?"), null);
  assert.equal(advisorDetectFollowUp("¿qué tareas tengo hoy?"), null);
  assert.equal(advisorDetectFollowUp("¿cómo puedo ahorrar este mes?"), null);
});

test("advisorParseDateTime extrae fecha, hora y texto de la frase", () => {
  const { advisorParseDateTime } = pureHelpers();
  const now = new Date("2026-12-10T12:00:00");
  const r = advisorParseDateTime("Añade una tarea para mañana a las 10:30", now);
  assert.equal(r.date, "2026-12-11");
  assert.equal(r.hh, "10");
  assert.equal(r.mm, "30");
  assert.equal(r.label, "mañana");
  assert.equal(r.text, "");
  const r2 = advisorParseDateTime("Añade una tarea: llamar al médico mañana a las 10:30", now);
  assert.equal(r2.date, "2026-12-11");
  assert.equal(r2.text, "llamar al médico");
  const r3 = advisorParseDateTime("Ponme un recordatorio para llamar al médico el lunes a las 9", now);
  assert.equal(r3.date, "2026-12-14");
  assert.equal(r3.hh, "09");
  assert.equal(r3.text, "llamar al médico");
});

test("el Asesor muestra la conversación en burbujas y permite borrarla", () => {
  assert.match(app, /let advisorChat=\[\],advisorContext=null/);
  assert.match(app, /function advisorChatHtml\(\)/);
  assert.match(app, /function advisorRenderChat\(\)/);
  assert.match(app, /function advisorPushMessage\(role,text\)/);
  assert.match(app, /id="advisorChat" class="advisor-chat-log"/);
  assert.match(app, /advisor-bubble-user/);
  assert.match(app, /advisor-bubble-advisor/);
  assert.match(app, /data-action="advisor-clear-chat"/);
  assert.match(app, /Borrar conversación/);
  assert.match(app, /case"advisor-clear-chat"/);
  assert.match(app, /advisorChat=\[\];advisorContext=null/);
  assert.doesNotMatch(app, /id="advisorAnswer"/);
});

test("el Asesor sigue el hilo con gastos, tareas, turnos y clases", () => {
  assert.match(app, /function advisorDetectFollowUp\(q\)/);
  assert.match(app, /function advisorFollowUpAnswer\(follow,ctx\)/);
  assert.match(app, /function advisorRemember\(question,answer,kind\)/);
  assert.match(app, /const follow=advisorDetectFollowUp\(q\)/);
  assert.match(app, /No puedo seguir ese hilo/);
  assert.match(app, /Aún no hemos hablado de eso en esta conversación/);
  assert.match(app, /ctx\.topic==="expenses"/);
  assert.match(app, /ctx\.topic==="tasks"/);
  assert.match(app, /ctx\.topic==="shifts"/);
  assert.match(app, /ctx\.topic==="lessons"/);
});

test("las órdenes nuevas de gasto y diario rellenan el formulario sin guardar solas", () => {
  assert.match(app, /"expense-add"/);
  assert.match(app, /"task-add"/);
  assert.match(app, /"diary-add"/);
  assert.match(app, /"weather-tomorrow"/);
  assert.match(app, /"tell-day"/);
  const eStart = app.indexOf('kind==="expense-add"');
  const eEnd = app.indexOf('kind==="task-add"', eStart);
  const eFn = app.slice(eStart, eEnd);
  assert.ok(eStart >= 0 && eEnd > eStart);
  assert.match(eFn, /openForm\("transactions"\)/);
  assert.match(eFn, /parseAdvisorExpense\(q\)/);
  assert.match(eFn, /No he guardado nada todavía/);
  assert.doesNotMatch(eFn, /records\("transactions"\)\.push/);
  assert.doesNotMatch(eFn, /await save\(\)/);
  const dStart = app.indexOf('kind==="diary-add"');
  const dEnd = app.indexOf('kind==="weather-tomorrow"', dStart);
  const dFn = app.slice(dStart, dEnd);
  assert.ok(dStart >= 0 && dEnd > dStart);
  assert.match(dFn, /openForm\("entries"\)/);
  assert.match(dFn, /No he guardado nada todavía/);
  assert.doesNotMatch(dFn, /records\("diary"\)\.push/);
  assert.doesNotMatch(dFn, /await save\(\)/);
});

test("la orden de tarea crea la tarea con fecha y hora y confirma", () => {
  const tStart = app.indexOf('kind==="task-add"');
  const tEnd = app.indexOf('kind==="diary-add"', tStart);
  const tFn = app.slice(tStart, tEnd);
  assert.ok(tStart >= 0 && tEnd > tStart);
  assert.match(tFn, /advisorParseDateTime\(q,new Date\(\)\)/);
  assert.match(tFn, /records\("tasks"\)\.push/);
  assert.match(tFn, /he añadido la tarea/);
  assert.match(tFn, /openForm\("tasks"\)/);
});

test("«Cuéntame mi día» resume el día y se lee en voz alta", () => {
  assert.match(app, /function advisorTellMyDay\(\)/);
  assert.match(app, /data-advisor-prompt="Cuéntame mi día"/);
  assert.match(app, /kind==="tell-day"/);
  assert.match(app, /No tienes tareas con fecha de hoy/);
  assert.match(app, /Hoy tienes turno/);
  assert.match(app, /Clases de hoy/);
  assert.match(app, /El tiempo de hoy en/);
  assert.match(app, /Titulares de hoy/);
  assert.match(app, /tarea vencida/);
  assert.match(app, /advisorSpeak\(result\)/);
});

test("la previsión de mañana usa la caché del tiempo o la consulta con ubicación", () => {
  assert.match(app, /function advisorWeatherTomorrow\(\)/);
  assert.match(app, /kind==="weather-tomorrow"/);
  assert.match(app, /Mañana, /);
  assert.match(app, /getCurrentPositionOnce\(\)/);
  assert.match(app, /fetchForecast\(coords\.latitude,coords\.longitude\)/);
  assert.match(app, /No tengo la previsión de mañana guardada/);
});

test("el tema puede seguir al sistema y fijarse a mano en Mi espacio", () => {
  assert.match(app, /theme:"auto"/);
  assert.match(app, /function themeIsDark\(\)/);
  assert.match(app, /function applyTheme\(\)/);
  assert.match(app, /prefers-color-scheme: dark/);
  assert.match(app, /id="profileTheme"/);
  assert.match(app, /Según el sistema/);
  assert.match(app, /data\.settings\.theme=themeChoice/);
});

test("Inicio muestra conexión y último guardado, y el resumen semanal", () => {
  assert.match(app, /function updateLocalStatus\(\)/);
  assert.match(app, /getElementById\("localStatusText"\)/);
  assert.match(app, /getElementById\("localStatusLine"\)/);
  assert.match(app, /getElementById\("localStatusDot"\)/);
  assert.match(app, /addEventListener\("online"/);
  assert.match(app, /addEventListener\("offline"/);
  assert.match(app, /Sin conexión · Los cambios se guardan en este dispositivo/);
  assert.match(app, /function weeklySummaryCard\(\)/);
  assert.match(app, /advisorSummaryData\("week"\)/);
  assert.match(app, /Tu semana, en resumen/);
  assert.match(app, /quickActionsCard\(\)\+weeklySummaryCard\(\)\+favoriteTeamsCard\(\)\+tripCountdownCard\(\)\+recuerdosHomeCards\(\)\+onThisDayCard\(\)\+savedNewsCard\(\)\+remindersHomeCard\(\)\+habitRemindersHomeCard\(\)/);
  assert.match(html, /id="localStatusText"/);
  assert.match(html, /id="localStatusLine"/);
  assert.match(css, /\.weekly-summary-card/);
  assert.match(css, /\.advisor-chat-log/);
  assert.match(css, /\.advisor-bubble-user/);
  assert.match(css, /\.status-dot\.offline/);
});

test("la versión 2.0.0-test.155 y la caché v225 son coherentes", () => {
  assert.match(app, /const APP_BUILD="2\.0\.0-test\.155"/);
  assert.match(sw, /mi-dia-2-0-v225/);
  assert.ok(html.includes("app.js?v=181"));
  assert.ok(html.includes("styles.css?v=69"));
  assert.match(sw, /"\.\/app.js\?v=181"/);
  assert.match(sw, /"\.\/styles\.css\?v=69"/);
});

test("test.95: pasos de tareas (añadir, marcar, quitar) y progreso", () => {
  const { addTaskStep, toggleTaskStep, removeTaskStep, taskStepsProgress } = pureHelpers();
  const t = { steps: [{ text: "Comprar pan", done: true }, { text: "Hacer la maleta", done: false }] };
  assert.deepEqual(JSON.parse(JSON.stringify(taskStepsProgress(t))), { done: 1, total: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(taskStepsProgress({}))), { done: 0, total: 0 });
  const added = addTaskStep(t, "  Reservar hotel  ");
  assert.equal(added.length, 3);
  assert.equal(added[2].text, "Reservar hotel");
  assert.equal(added[2].done, false);
  assert.equal(addTaskStep(t, "   ").length, 2);
  const toggled = toggleTaskStep(t, 1);
  assert.equal(toggled[1].done, true);
  assert.equal(t.steps[1].done, false);
  assert.deepEqual(removeTaskStep(t, 0).map(s => s.text), ["Hacer la maleta"]);
  assert.equal(removeTaskStep(t, 9).length, 2);
});

test("test.95: rachas de hábitos (actual, mejor y aviso de ruptura)", () => {
  const { habitCurrentStreak, habitBestStreak, habitStreakAtRisk } = pureHelpers();
  const checks = { "2026-12-08": true, "2026-12-09": true, "2026-12-10": true, "2026-12-05": true, "2026-12-06": true };
  assert.equal(habitCurrentStreak(checks, "2026-12-10"), 3);
  assert.equal(habitCurrentStreak(checks, "2026-12-11"), 3);
  assert.equal(habitBestStreak(checks), 3);
  assert.equal(habitBestStreak({ "2026-12-01": true, "2026-12-02": true, "2026-12-04": true, "2026-12-05": true, "2026-12-06": true, "2026-12-07": true }), 4);
  assert.equal(habitStreakAtRisk(checks, "2026-12-11"), true);
  assert.equal(habitStreakAtRisk(checks, "2026-12-10"), false);
  assert.equal(habitStreakAtRisk({}, "2026-12-10"), false);
});

test("test.95: vacaciones y recuento de turnos por periodo", () => {
  const { vacationDaysBetween, vacationBalance, shiftPeriodCounts, shiftHours } = pureHelpers();
  assert.equal(vacationDaysBetween("2026-07-01", "2026-07-10"), 10);
  assert.equal(vacationDaysBetween("2026-07-05", "2026-07-05"), 1);
  assert.equal(vacationDaysBetween("2026-07-10", "2026-07-01"), 0);
  assert.deepEqual(JSON.parse(JSON.stringify(vacationBalance(30, [{ startDate: "2026-07-01", endDate: "2026-07-10", status: "Disfrutado" }, { startDate: "2026-08-03", endDate: "2026-08-07", status: "Pedido" }]))), { perYear: 30, used: 10, pending: 5, remaining: 15 });
  assert.equal(shiftHours("22:00", "06:00"), 8);
  assert.equal(shiftHours("08:00", "16:30"), 8.5);
  assert.equal(shiftHours("08:00", "08:00"), 0);
  const shifts = [{ date: "2026-12-01", kind: "Mañana", startTime: "08:00", endTime: "16:00" }, { date: "2026-12-02", kind: "Descanso" }, { date: "2026-12-03", kind: "Noche", startTime: "22:00", endTime: "06:00" }, { date: "2026-11-30", kind: "Mañana", startTime: "08:00", endTime: "16:00" }];
  assert.deepEqual(JSON.parse(JSON.stringify(shiftPeriodCounts(shifts, "2026-12"))), { workDays: 2, restDays: 1, hours: 16, days: 3 });
});

test("test.95: metas, facturas, equipos favoritos, tal día como hoy y noticias guardadas", () => {
  const { goalProgress, billsSummary, favoriteMatchesNext, onThisDayItems, savedNewsAdd, savedNewsRemove, favoriteRecipes } = pureHelpers();
  assert.equal(goalProgress({ target: 10, current: 4 }), 40);
  assert.equal(goalProgress({ target: 0, current: 5 }), 0);
  assert.equal(goalProgress({ target: 10, current: 12 }), 100);
  assert.deepEqual(JSON.parse(JSON.stringify(billsSummary([{ amount: 50, dueDate: "2026-12-05", paid: "No" }, { amount: 20, dueDate: "2026-12-20", paid: "No" }, { amount: 30, paid: "Sí" }], "2026-12-10"))), { total: 3, unpaid: 2, overdue: 1, totalPending: 70 });
  const cache = { k1: { fetchedAt: 1, events: [{ home: "Real Betis", away: "Sevilla", date: "2026-12-12T20:00:00Z", competition: "LaLiga" }, { home: "Madrid", away: "Barça", date: "2026-12-13T20:00:00Z", competition: "LaLiga" }, { home: "Real Betis", away: "Getafe", date: "2026-12-01T20:00:00Z", competition: "LaLiga" }] } };
  const next = favoriteMatchesNext(cache, ["Real Betis"], "2026-12-10", 5);
  assert.equal(next.length, 1);
  assert.equal(next[0].away, "Sevilla");
  assert.equal(favoriteMatchesNext(cache, [], "2026-12-10").length, 0);
  const items = onThisDayItems([{ date: "2025-12-10", title: "Hace un año" }, { date: "2026-12-10", title: "Hoy" }], [{ date: "2024-12-10", title: "Recuerdo" }], "2026-12-10");
  assert.equal(items.length, 2);
  assert.equal(items[0].kind, "diary");
  const saved = savedNewsAdd([], { title: "Titular", url: "https://ejemplo.es/a", source: "Medio", date: "2026-12-10" });
  assert.equal(saved.length, 1);
  assert.equal(savedNewsAdd(saved, { title: "Titular", url: "https://ejemplo.es/a" }).length, 1);
  assert.equal(savedNewsRemove(saved, "https://ejemplo.es/a").length, 0);
  assert.equal(favoriteRecipes([{ title: "A", favorite: "Sí" }, { title: "B", favorite: "No" }]).length, 1);
});

test("test.95: el Asesor resume las metas y retos con su progreso", () => {
  assert.match(app, /add\("Metas y retos",goals\.map\(g=>/);
  assert.match(app, /goalProgress\(g\)/);
});

test("test.95: los nueve módulos nuevos están en el menú, con página y montaje", () => {
  for (const [id, name, root, global] of [
    ["media", "Cine, series y libros", "mediaRoot", "MiDiaMedia"],
    ["house", "Hogar y mantenimiento", "houseRoot", "MiDiaHome"],
    ["workouts", "Mis entrenamientos", "workoutsRoot", "MiDiaWorkouts"],
    ["wishlist", "Lista de deseos", "wishlistRoot", "MiDiaWishlist"],
    ["courses", "Formación y cursos", "coursesRoot", "MiDiaCourses"],
    ["tickets", "Entradas y eventos", "ticketsRoot", "MiDiaTickets"],
    ["year", "Tu año en Mi Todo", "yearRoot", "MiDiaYear"],
    ["stored", "Dónde guardé…", "storedRoot", "MiDiaStored"],
    ["packing", "Checklist de maleta", "packingRoot", "MiDiaPacking"],
    ["attendance", "Asistencia en clases", "attendanceRoot", "MiDiaAttendance"],
    ["shiftSwaps", "Intercambio de turnos", "shiftSwapsRoot", "MiDiaShiftSwaps"],
    ["storePrices", "Precios por tienda", "storePricesRoot", "MiDiaStorePrices"],
    ["music", "Mi música", "musicRoot", "MiDiaMusic"],
    ["games", "Juegos", "gamesRoot", "MiDiaGames"],
    ["gas", "Gasolineras", "gasRoot", "MiDiaGas"],
  ]) {
    assert.ok(app.includes(`{id:"${id}",name:"${name}"`), "Falta el módulo " + name + " en el menú");
    assert.ok(app.includes(`case"${id}":`), "Falta el caso de módulo " + id);
    assert.ok(app.includes(`id="${root}"`), "Falta la raíz " + root);
    assert.ok(app.includes(`window.${global}`) || app.includes(`globalThis.${global}`), "Falta el montaje de " + global);
    const file = { house: "home", shiftSwaps: "swaps", storePrices: "store-prices" }[id] || id;
    const v = { house: 4, media: 5, wishlist: 3, courses: 6, year: 6, gas: 7, games: 6, attendance: 7, shiftSwaps: 4, music: 4, stored: 3, storePrices: 4 }[id] || 2;
    assert.ok(html.includes(`./${file}.js?v=${v}`), "Falta el script de " + id + " en index.html");
  }
  assert.ok(html.includes("./class-receipt.js?v=2"));
  assert.match(sw, /"\.\/media\.js\?v=5"/);
  assert.match(sw, /"\.\/class-receipt\.js\?v=2"/);
  for (const f of ["finance96.js", "scheduling.js", "attendance.js", "swaps.js", "trips96.js", "diary96.js", "lottery96.js", "news96.js", "store-prices.js", "places-map.js", "whatsapp-share.js", "backup97.js", "weather7.js", "currency.js", "accent97.js", "music.js", "sudoku.js", "memory.js", "quiz.js", "games.js", "decide.js", "gas.js"]) {
    const v = { "finance96.js": 5, "scheduling.js": 5, "sudoku.js": 4, "gas.js": 7, "attendance.js": 7, "swaps.js": 4, "places-map.js": 7, "backup97.js": 8, "quiz.js": 43, "games.js": 6, "diary96.js": 3, "news96.js": 5, "trips96.js": 3, "store-prices.js": 4, "lottery96.js": 3, "whatsapp-share.js": 3, "music.js": 4 }[f] || 2;
    assert.ok(html.includes("./" + f + "?v=" + v), "Falta el script " + f + " en index.html");
    assert.match(sw, new RegExp('"\\./' + f.replace(".", "\\.") + '\\?v=' + v + '"'), "Falta " + f + " en el Service Worker");
  }
});

test("test.95: metas, facturas y vacaciones tienen colección, esquema y formulario", () => {
  for (const col of ["goals", "bills", "vacationRequests", "mediaItems", "cinemaVisits", "homeItems", "homeMaintenance", "workouts", "wishlist", "courses", "tickets", "storedItems", "packingLists", "savedNews", "attendance", "shiftSwaps", "storePrices", "music", "decideOptions", "gasFavorites"]) {
    assert.ok(app.includes(col + ":[]"), "Falta la colección " + col + " en defaults()");
  }
  assert.match(app, /goals:\[\["title","Meta"/);
  assert.match(app, /bills:\[\["title","Concepto"/);
  assert.match(app, /vacationRequests:\[\["title","Vacaciones"/);
  assert.match(app, /cookMinutes/);
  assert.match(app, /vacationDaysPerYear:30/);
  assert.match(app, /function goalsCard\(\)/);
  assert.match(app, /function vacationCard\(\)/);
  assert.match(app, /function favoriteTeamsCard\(\)/);
  assert.match(app, /function onThisDayCard\(\)/);
  assert.match(app, /function savedNewsCard\(\)/);
  assert.match(app, /data-action="scan-bill"/);
  assert.match(app, /function scanBillFile\(/);
  assert.match(app, /function openBillForm\(/);
  assert.match(app, /data-action="class-receipt"/);
  assert.match(app, /buildReceiptPdf\(\{student:student\.title,lessons:records\("lessons"\),month:month/);
  assert.match(app, /data-task-step/);
  assert.match(app, /data-save-news/);
  assert.match(app, /data-unsave-news/);
  assert.match(app, /data-recipe-shop/);
  assert.match(css, /\.task-steps/);
  assert.match(css, /\.recipe-favorite-row/);
  assert.match(css, /\.stored-row/);
});

test("test.96: CSV, tareas repetidas, recordatorio de hábitos y foto del ticket", () => {
  assert.match(app, /data-action="export-csv"/);
  assert.match(app, /case"export-csv"/);
  assert.match(app, /transactionsToCsv\(/);
  assert.match(app, /downloadCsv\(/);
  assert.match(app, /defaultCsvFilename\(/);
  assert.match(app, /generateRecurringTasks\(records\("tasks"\),today\(\)\)/);
  assert.match(app, /checkReminders\(\);/);
  assert.match(app, /habitReminders:\{\}/);
  assert.match(app, /habitReminders:loaded\.habitReminders\|\|\{\}/);
  assert.match(app, /\["reminderHour","Hora del recordatorio","time"\]/);
  assert.match(app, /habitsDueForReminder\(/);
  assert.match(app, /markHabitsReminded\(/);
  assert.match(app, /function habitRemindersHomeCard\(\)/);
  assert.match(app, /attachReceiptPhoto\(form,file\)/);
  assert.match(app, /He guardado la foto con el gasto/);
  assert.ok(!/window\.prompt\(/.test(app.slice(app.indexOf("function scanReceiptFile"))), "el escaneo no usa prompt nativo");
});

test("test.96: viajes (presupuesto, cuenta atrás, tripId) y pregunta del día", () => {
  assert.match(app, /\["tripId","Viaje \(opcional\)","trips",0\]/);
  assert.match(app, /name==="longitude"\?'min="-180" max="180" step="any"\'/);
  assert.match(app, /name==="latitude"\?'min="-90" max="90" step="any"\'/);
  assert.match(app, /type==="trips"\?/);
  assert.match(app, /function tripBudgetBlock\(p,expenses\)/);
  assert.match(app, /tripBudgetBlock\(p, expenses\)/);
  assert.match(app, /function tripCountdownCard\(\)/);
  assert.match(app, /tripCountdownHomeCard\(records\("projects"\),today\(\)\)/);
  assert.match(app, /function dailyQuestionCard\(\)/);
  assert.match(app, /dailyQuestionCard\(\)\+'<div class="content-grid">/);
  assert.match(app, /questionOfDay\(today\(\)\)/);
});

test("test.96: lotería (aviso de sorteo), noticias por voz y mapa de lugares", () => {
  assert.match(app, /function lotteryDrawReminderCard\(\)/);
  assert.match(app, /upcomingDraws\(data\.lotteryChecks\|\|\[\],today\(\),\{\}\)/);
  assert.match(app, /lotteryDrawReminderCardHtml\(draws\)/);
  assert.match(app, /listenButtonsHtml\(\)/);
  assert.match(app, /case"news-listen"/);
  assert.match(app, /case"news-stop-speech"/);
  assert.match(app, /headlinesFromNewsCache\(data\.settings\.newsCache\|\|null\)/);
  assert.match(app, /speakHeadlines\(headlines,\{rate:advisorRate\(\),toast:toast\}\)/);
  assert.match(app, /placesMapHtml\(records\("places"\)\)/);
  assert.match(app, /MiDiaPlacesMap/);
});

test("test.96: WhatsApp en casi todos los módulos, con enlace real", () => {
  assert.match(app, /async function createWhatsAppTemplate\(\)/);
  assert.match(app, /case"whatsapp-template":await createWhatsAppTemplate\(\);/);
  assert.match(app, /case"whatsapp-share"/);
  assert.match(app, /case"whatsapp-share-finance"/);
  assert.match(app, /shareRecord\(kind,rec,/);
  assert.match(app, /buildMonthSummaryText\(/);
  assert.match(app, /function whatsappKindFor\(k\)/);
  assert.match(app, /function confirmDialog\(message,title,okLabel\)/);
  assert.match(app, /okBtn\.textContent=okLabel\|\|"Eliminar"/);
  assert.match(app, /data-action="whatsapp-share" data-kind="/);
  assert.match(app, /whatsapp-share-finance/);
  assert.ok(html.includes('id="whatsappShareDialog"'), "Falta el diálogo de WhatsApp en index.html");
  assert.ok(html.includes('id="whatsappShareOpen"'), "Falta el enlace de abrir WhatsApp en index.html");
  assert.ok(html.includes('href="https://wa.me/?text="'), "El enlace de WhatsApp debe apuntar a wa.me");
  assert.ok(!/window\.prompt\(/.test(app.slice(app.indexOf("function createWhatsAppTemplate"), app.indexOf("function createWhatsAppTemplate") + 1200)), "la plantilla de clases no usa prompt nativo");
  assert.ok(!wa.includes("window.open"), "whatsapp-share.js no debe usar window.open");
});

test("test.96: asistencia, intercambios y precios por tienda montan y guardan", () => {
  assert.match(app, /window\.MiDiaAttendance\.mount\(r,\{items:data\.attendance/);
  assert.match(app, /window\.MiDiaShiftSwaps\.mount\(r,\{items:data\.shiftSwaps/);
  assert.match(app, /window\.MiDiaStorePrices\.mount\(r,\{items:data\.storePrices/);
  assert.match(app, /lessons:records\("lessons"\),students:records\("students"\)/);
  assert.match(app, /data\.attendance=list;await save\(\)/);
  assert.match(app, /data\.shiftSwaps=list;await save\(\)/);
  assert.match(app, /data\.storePrices=list;await save\(\)/);
  assert.match(app, /id="attendanceRoot"/);
  assert.match(app, /id="shiftSwapsRoot"/);
  assert.match(app, /id="storePricesRoot"/);
  assert.match(app, /id="finance96Root"/);
  assert.match(app, /MiDiaFinance96\.mount\(r,\{transactions:/);
  assert.match(app, /habitReminders/);
  assert.match(app, /Recordatorios de hábitos no válidos/);
});

test("test.102: se conservan el aviso de copia, el tiempo a 7 días, el conversor, el acento, la música, los juegos y «A suertes»", () => {
  assert.match(app, /2\.0\.0-test\.155/);
  assert.match(sw, /mi-dia-2-0-v225/);
  assert.ok(html.includes("app.js?v=181"));
  assert.ok(html.includes("styles.css?v=69"));
  /* 53 · Aviso de copia de seguridad */
  assert.ok(app.includes("MiDiaBackup97.backupWarningStatus"));
  assert.ok(app.includes("MiDiaBackup97.hasUserData"));
  assert.ok(app.includes("MiDiaBackup97.backupWarningCardHtml"));
  assert.ok(app.includes("MiDiaBackup97.markBackupConfirmed"));
  assert.ok(app.includes("MiDiaBackup97.advisorBackupWarning"));
  assert.match(app, /hasData:globalThis\.MiDiaBackup97\?globalThis\.MiDiaBackup97\.hasUserData\(data\)/);
  /* 54 · El tiempo a 7 días */
  assert.ok(app.includes("forecast_days=7"));
  assert.ok(app.includes("MiDiaWeather7.parseDailyForecast"));
  assert.ok(app.includes("MiDiaWeather7.forecastStripHtml"));
  /* 56 · Conversor de moneda en Viajes */
  assert.ok(app.includes('id="currencyRoot"'));
  assert.ok(app.includes("window.MiDiaCurrency.mount"));
  assert.ok(app.includes("currencyRates:null"));
  /* 57 · Color de acento */
  assert.ok(app.includes("MiDiaAccent97.applyAccent"));
  assert.ok(app.includes("MiDiaAccent97.accentOptionsHtml"));
  assert.ok(css.includes('body[data-accent="amber"]'));
  assert.ok(css.includes('body[data-accent="rose"]'));
  /* 58 · Mi música y 59 · Juegos */
  assert.ok(app.includes('{id:"music",name:"Mi música"'));
  assert.ok(app.includes('{id:"games",name:"Juegos"'));
  assert.ok(app.includes('case"music":'));
  assert.ok(app.includes('case"games":'));
  assert.ok(app.includes('id="musicRoot"'));
  assert.ok(app.includes('id="gamesRoot"'));
  assert.ok(app.includes("window.MiDiaMusic.mount"));
  assert.ok(app.includes("window.MiDiaGames.mount"));
  assert.ok(app.includes("sudokuGame:null"));
  /* 60 · «A suertes» dentro de Juegos */
  assert.ok(app.includes("decideOptions:[]"));
  assert.ok(app.includes("onDecideOptions")); /* MiDiaDecide se monta desde el hub games.js (ver tests/games.test.mjs) */
  /* 61 · Gasolineras */
  assert.ok(app.includes('{id:"gas",name:"Gasolineras"'));
  assert.ok(app.includes('case"gas":'));
  assert.ok(app.includes('id="gasRoot"'));
  assert.ok(app.includes("window.MiDiaGas.mount"));
  assert.ok(app.includes("gasFavorites:[]"));
  for (const f of ["backup97.js", "weather7.js", "currency.js", "accent97.js", "music.js", "sudoku.js", "memory.js", "quiz.js", "games.js", "decide.js", "gas.js"]) {
    const v = { "sudoku.js": 4, "gas.js": 7, "backup97.js": 8, "quiz.js": 43, "games.js": 6, "music.js": 4 }[f] || 2;
    assert.ok(html.includes("./" + f + "?v=" + v), "Falta el script " + f + " en index.html");
    assert.ok(sw.includes('"./' + f + '?v=' + v + '"'), "Falta " + f + " en el Service Worker");
  }
});
