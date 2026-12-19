/* Mi Todo — Programación: tareas repetidas y recordatorios de hábitos.
   Funciones puras, sin interfaz propia: la integración vive en app.js
   (startApp y checkReminders) y el aviso visible reutiliza la tarjeta
   «Hoy y próximos avisos» de reminders.js y el mecanismo de avisos con
   la app abierta que ya existe (toast o notificación del sistema).
   Privacidad (LOPD): todo se calcula en este dispositivo a partir de
   los datos ya guardados cifrados; no se envía nada a ningún servidor
   y no hay avisos con la app cerrada (sin servidor no existen).
   Sin confirm()/prompt() nativos: este módulo no pide confirmaciones;
   las acciones que las necesiten usan el confirmDialog propio de la
   app, en app.js. Nada se guarda solo: las funciones devuelven los
   datos nuevos y es app.js quien decide guardarlos con save(). */
(function(){
"use strict";

var VERSION = 1;

/* Valores exactos de repetición. Son los mismos que ya usan las
   colecciones tasks y events (app.js, esquema de campos): no se añade
   ningún valor nuevo («Cada lunes», «Cada día 1», etc.) para no romper
   ni el formulario ni el generador que ya existe al completar una
   tarea. Si algún día se añaden, hay que añadirlos también en el
   esquema de app.js y en advanceRepeat(). */
var REPEAT_VALUES = ["No se repite", "Diaria", "Semanal", "Mensual"];

/* Límite de seguridad: cuántos pasos de repetición se avanzan como
   máximo al buscar la ocurrencia vigente de una tarea. Evita un bucle
   enorme si una tarea diaria lleva años sin abrirse la app. Con el
   límite, lastGenerated avanza hasta ahí y la siguiente apertura
   sigue avanzando; nunca se crean más de una ocurrencia por tarea
   y arranque. */
var MAX_ADVANCE_STEPS = 400;

function isDateKey(v){
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
}

/* Día en milisegundos UTC, o null si la fecha no es un día real
   (rechaza «2026-02-30» igual que workouts.js). */
function parseDay(iso){
  if (typeof iso !== "string") return null;
  var m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(day);
  if (check.getUTCFullYear() !== Number(m[1]) ||
      check.getUTCMonth() !== Number(m[2]) - 1 ||
      check.getUTCDate() !== Number(m[3])) return null;
  return day;
}

function dayKey(ms){
  var d = new Date(ms);
  return d.getUTCFullYear() + "-" +
    String(d.getUTCMonth() + 1).padStart(2, "0") + "-" +
    String(d.getUTCDate()).padStart(2, "0");
}

function pad2(n){
  return String(n).padStart(2, "0");
}

/* ---------- Repetición de tareas ---------- */

/* Día ancla de una repetición mensual: el día original (29-31) que hay
   que conservar aunque un mes corto lo recorte. Se guarda en el campo
   opcional repeatAnchorDay de la tarea (compatible con datos antiguos:
   si falta, se deduce del día de su fecha). Sin ancla, 31 ene -> 28 feb
   -> 28 mar para siempre; con ancla, 31 ene -> 28 feb -> 31 mar. */
function monthlyAnchorDay(taskOrDay){
  var raw = (taskOrDay && typeof taskOrDay === "object")
    ? (taskOrDay.repeatAnchorDay != null ? taskOrDay.repeatAnchorDay
       : String(taskOrDay.date || "").slice(8, 10))
    : taskOrDay;
  var n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : 0;
}

/* nextRepeatDate(dateKey, repeat, anchorDay) devuelve la fecha
   AAAA-MM-DD de la siguiente ocurrencia, o "" si no se repite o los
   datos no son válidos. Mensual con día 31 cae al último día del mes
   destino (31 ene -> 28 feb) y, si se pasa el día ancla original,
   vuelve a él en cuanto el mes lo permite (28 feb -> 31 mar con
   ancla 31). Sin ancla se usa el día de dateKey, como antes. */
function nextRepeatDate(dateKey, repeat, anchorDay){
  var day = parseDay(dateKey);
  if (day === null) return "";
  if (repeat === "Diaria") return dayKey(day + 24 * 60 * 60 * 1000);
  if (repeat === "Semanal") return dayKey(day + 7 * 24 * 60 * 60 * 1000);
  if (repeat === "Mensual"){
    var d = new Date(day);
    var year = d.getUTCFullYear();
    var month = d.getUTCMonth() + 1;
    if (month > 11){ month = 0; year += 1; }
    var lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    var anchor = monthlyAnchorDay(anchorDay) || d.getUTCDate();
    var date = Math.min(anchor, lastDay);
    return year + "-" + pad2(month + 1) + "-" + pad2(date);
  }
  return "";
}

/* Desplaza un instante ISO (reminderAt) tantos días como indique
   deltaDays, conservando la hora local (de pared). Devuelve "" si no
   es válido. Por calendario local (setDate), no sumando milisegundos:
   el día del cambio de hora dura 23 h (29-03-2026) o 25 h (25-10-2026)
   y sumar 86400000 ms movería la hora una hora (28-03 09:00 + 1 día =
   29-03 10:00). setDate conserva la hora de pared y toISOString() la
   vuelve a expresar en UTC. */
function shiftIsoDateTime(value, deltaDays){
  if (!value || !deltaDays) return value ? String(value) : "";
  var ms = Date.parse(String(value));
  if (!Number.isFinite(ms)) return "";
  var d = new Date(ms);
  d.setDate(d.getDate() + deltaDays);
  return d.toISOString();
}

/* generateRecurringTasks(tasks, todayIso) genera la siguiente
   ocurrencia de cada tarea repetida cuya fecha ya ha llegado.
   - Entrada: lista de tareas (con id, title, date, repeat y, si ya
     se generó alguna vez, lastGenerated con la fecha de la última
     ocurrencia generada) y la fecha de hoy («AAAA-MM-DD», admite
     «AAAA-MM-DDTHH:MM:SS»).
   - Regla: para cada tarea con repeat Diaria/Semanal/Mensual se
     avanza desde lastGenerated (o desde date si aún no hay ninguna)
     hasta la última ocurrencia con fecha <= hoy. Esa es la
     ocurrencia vigente: las intermedias que quedaron atrás se
     saltan a propósito, para no llenar la lista de tareas vencidas
     si la app lleva días sin abrirse.
   - IDEMPOTENCIA (doble seguro): 1) el marcador lastGenerated de
     la tarea origen avanza hasta la ocurrencia vigente, así que la
     siguiente llamada parte de ahí; 2) antes de crear se comprueba
     que no exista ya una tarea con mismo título, misma fecha y
     misma repetición (esto cubre también la ocurrencia que ya crea
     el propio app.js al marcar la tarea como hecha). El id de la
     ocurrencia es determinista («rec-<id origen>-<fecha>»), así
     que ni siquiera dos llamadas simultáneas duplican.
   - La ocurrencia nueva hereda título, prioridad, categoría,
     responsable, duración, notas, pegatina y repetición; nace sin
     completar y con sus pasos sin marcar; su reminderAt se desplaza
     los mismos días que su fecha, y su remindedAt queda vacío para
     que su aviso pueda sonar de nuevo.
   - No modifica la lista recibida: devuelve { tasks, created } con
     una lista nueva (solo se copian las tareas que cambian) y las
     ocurrencias creadas. Si no toca generar nada, tasks es una
     copia con los mismos elementos y created es []. */
function generateRecurringTasks(tasks, todayIso){
  var list = Array.isArray(tasks) ? tasks : [];
  var today = parseDay(todayIso);
  if (today === null) return { tasks: list.slice(), created: [] };
  var todayKey = dayKey(today);

  var existing = {};
  for (var i = 0; i < list.length; i++){
    var t = list[i] || {};
    if (isDateKey(t.date)){
      existing[String(t.title || "") + "|" + t.date + "|" + String(t.repeat || "")] = true;
    }
  }

  var created = [];
  var next = list.slice();
  var changed = {};

  for (var j = 0; j < list.length; j++){
    var task = list[j] || {};
    var repeat = String(task.repeat || "");
    if (repeat === "No se repite" || REPEAT_VALUES.indexOf(repeat) === -1) continue;
    if (!isDateKey(task.date)) continue;
    var base = isDateKey(task.lastGenerated) ? String(task.lastGenerated) : String(task.date);
    if (parseDay(base) === null) continue;
    /* Ancla mensual: repeatAnchorDay guardado o, en tareas antiguas sin
       ese campo, el día de la fecha original de la tarea. Ojo: si la
       tarea antigua ya derivó (nació un 28 feb de un 31 ene sin ancla),
       ya no se puede saber que el ancla era 31; se conserva el 28. */
    var anchorDay = repeat === "Mensual" ? monthlyAnchorDay(task) : 0;

    /* Avanza hasta la última ocurrencia con fecha <= hoy. */
    var due = "";
    var cursor = base;
    var steps = 0;
    while (steps < MAX_ADVANCE_STEPS){
      var candidate = nextRepeatDate(cursor, repeat, anchorDay);
      if (!candidate || candidate > todayKey) break;
      due = candidate;
      cursor = candidate;
      steps++;
    }
    if (!due) continue;

    /* El marcador avanza siempre, se cree la ocurrencia o no. Y el ancla
       mensual queda guardada en la tarea origen para que la cadena no
       derive en aperturas siguientes. */
    if (task.lastGenerated !== due || (anchorDay && task.repeatAnchorDay !== anchorDay)){
      var updated = {};
      for (var k in task) updated[k] = task[k];
      updated.lastGenerated = due;
      if (anchorDay) updated.repeatAnchorDay = anchorDay;
      next[j] = updated;
      changed[j] = true;
    }

    var key = String(task.title || "") + "|" + due + "|" + repeat;
    if (existing[key]) continue;

    var sourceDate = parseDay(task.date);
    var dueMs = parseDay(due);
    var deltaDays = (sourceDate !== null && dueMs !== null)
      ? Math.round((dueMs - sourceDate) / (24 * 60 * 60 * 1000))
      : 0;
    var occurrence = {};
    for (var f in task) occurrence[f] = task[f];
    occurrence.id = "rec-" + String(task.id || "sin-id") + "-" + due;
    occurrence.createdAt = new Date().toISOString();
    occurrence.date = due;
    occurrence.done = false;
    occurrence.lastGenerated = due;
    if (anchorDay) occurrence.repeatAnchorDay = anchorDay;
    occurrence.remindedAt = "";
    occurrence.reminderAt = shiftIsoDateTime(task.reminderAt, deltaDays);
    if (Array.isArray(task.steps)){
      occurrence.steps = task.steps.map(function(s){
        return { text: (s && s.text) || "", done: false };
      });
    }
    next.push(occurrence);
    created.push(occurrence);
    existing[key] = true;
  }

  return { tasks: next, created: created };
}

/* ---------- Recordatorio de hábitos a una hora ---------- */

/* ¿Es una hora válida «HH:MM» (00:00-23:59)? El formulario la
   escribe con <input type="time">, así que en la práctica siempre
   lo es; lo inválido se ignora sin romper nada. */
function isHour(value){
  var m = String(value || "").match(/^(\d{2}):(\d{2})$/);
  if (!m) return false;
  var hh = Number(m[1]), mm = Number(m[2]);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function hourMinutes(value){
  return Number(String(value).slice(0, 2)) * 60 + Number(String(value).slice(3, 5));
}

/* localDateTimeIso(value) expresa un instante (Date, milisegundos o
   ISO con zona) en hora LOCAL del dispositivo: «AAAA-MM-DDTHH:MM».
   Es lo que hay que pasar a habitsDueForReminder; pasar
   new Date().toISOString() (UTC) hacía que en Madrid el aviso de las
   08:00 saltara a las 09:00 en invierno y a las 10:00 en verano, y
   de madrugada se mirara el día anterior. Devuelve "" si no es válido. */
function localDateTimeIso(value){
  var d = null;
  if (value && typeof value.getTime === "function") d = new Date(value.getTime());
  else if (typeof value === "number" && Number.isFinite(value)) d = new Date(value);
  else if (typeof value === "string" && /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value.trim())) {
    var ms = Date.parse(value);
    if (Number.isFinite(ms)) d = new Date(ms);
  }
  if (!d || !Number.isFinite(d.getTime())) return "";
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) +
    "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
}

/* habitsDueForReminder(habits, habitChecks, nowIso, habitReminders)
   devuelve los hábitos a los que toca avisar ahora mismo:
   - tienen reminderHour («HH:MM») y esa hora ya ha pasado hoy;
   - aún no se han marcado hoy (habitChecks[id][hoy] es falso);
   - aún no se ha avisado de ellos hoy.
   nowIso admite: Date, milisegundos, ISO local («AAAA-MM-DDTHH:MM»,
   se toma tal cual) o ISO con zona («…Z», p. ej. toISOString()): en
   ese caso se convierte primero a la hora local del dispositivo, que
   es la hora a la que está puesto el recordatorio del hábito. Así el
   aviso salta a su hora aunque quien llama pase UTC.
   habitReminders es el mapa { <id hábito>: «AAAA-MM-DD» } con la
   última fecha en la que se avisó de cada hábito (ver
   markHabitsReminded); es opcional: sin él, no se filtra por
   «avisado hoy». Sin él es justo lo que necesita la tarjeta de
   Inicio, que debe seguir mostrando el hábito hasta que se marque,
   mientras que checkReminders lo pasa para que el aviso sonoro (el
   toast o la notificación) suene una sola vez al día.
   No modifica nada: devuelve los mismos objetos hábito recibidos. */
function habitsDueForReminder(habits, habitChecks, nowIso, habitReminders){
  var list = Array.isArray(habits) ? habits : [];
  var checks = habitChecks && typeof habitChecks === "object" ? habitChecks : {};
  var reminded = habitReminders && typeof habitReminders === "object" ? habitReminders : {};
  var nowText = "";
  /* Duck-type en vez de `instanceof Date`: un Date de otro reino V8 no es
     `instanceof Date` aquí y caería a String(nowIso) («Fri Dec 11…», no
     ISO), con lo que las comparaciones de hora fallarían en silencio. */
  if (nowIso && typeof nowIso.getTime === "function") {
    nowText = localDateTimeIso(nowIso);
  } else if (typeof nowIso === "number" ||
             (typeof nowIso === "string" && /(?:Z|[+-]\d{2}:?\d{2})$/i.test(nowIso.trim()))) {
    /* Instante con zona (UTC de toISOString()): a hora local. */
    nowText = localDateTimeIso(nowIso);
  } else {
    nowText = String(nowIso || "");
  }
  var today = nowText.slice(0, 10);
  var timePart = nowText.slice(11, 16);
  if (!isDateKey(today) || !isHour(timePart)) return [];
  var nowMin = hourMinutes(timePart);
  var out = [];
  for (var i = 0; i < list.length; i++){
    var habit = list[i] || {};
    if (!habit.id) continue;
    if (!isHour(habit.reminderHour)) continue;
    if (hourMinutes(habit.reminderHour) > nowMin) continue;
    var dayChecks = checks[habit.id] || {};
    if (dayChecks[today]) continue;
    if (reminded[habit.id] === today) continue;
    out.push(habit);
  }
  return out;
}

/* markHabitsReminded(habitReminders, habitsOrIds, todayIso) devuelve
   un mapa nuevo con los hábitos indicados marcados como avisados en
   la fecha de todayIso («AAAA-MM-DD», admite ISO con hora). No
   modifica el mapa recibido. Es lo que app.js guarda en
   data.habitReminders y persiste con save(). */
function markHabitsReminded(habitReminders, habitsOrIds, todayIso){
  var base = habitReminders && typeof habitReminders === "object" ? habitReminders : {};
  var today = String(todayIso || "").slice(0, 10);
  if (!isDateKey(today)) return Object.assign({}, base);
  var next = Object.assign({}, base);
  var items = Array.isArray(habitsOrIds) ? habitsOrIds : [];
  for (var i = 0; i < items.length; i++){
    var id = typeof items[i] === "string" ? items[i] : (items[i] && items[i].id);
    if (id) next[String(id)] = today;
  }
  return next;
}

window.MiDiaScheduling = Object.freeze({
  VERSION: VERSION,
  REPEAT_VALUES: REPEAT_VALUES,
  nextRepeatDate: nextRepeatDate,
  monthlyAnchorDay: monthlyAnchorDay,
  localDateTimeIso: localDateTimeIso,
  shiftIsoDateTime: shiftIsoDateTime,
  generateRecurringTasks: generateRecurringTasks,
  habitsDueForReminder: habitsDueForReminder,
  markHabitsReminded: markHabitsReminded
});

})();
