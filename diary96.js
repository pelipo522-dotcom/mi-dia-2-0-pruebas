/* Mi Todo — Diario: pregunta del día (test.96).
   Una pregunta distinta cada día para escribir en el diario, elegida
   de forma determinista a partir de la fecha: la misma fecha siempre
   da la misma pregunta, y las preguntas rotan sin repetirse dentro
   del ciclo. Las preguntas son originales, escritas para esta app en
   español; no se ha copiado ninguna de ninguna colección.
   La elección usa el número de días desde 1970-01-01 (UTC) módulo el
   número de preguntas: así no se repite en 90 días seguidos y la
   misma fecha del calendario no cae siempre en la misma pregunta
   cada año (como pasaría con el día del año).
   Privacidad (LOPD): todo es local; la pregunta se calcula en este
   dispositivo y nada se envía a ningún servidor. La tarjeta solo
   abre el formulario de nueva entrada del diario: nada se guarda
   solo, la entrada se guarda únicamente cuando se revisa y se
   confirma en el formulario. */
(function(){
"use strict";

var VERSION = 1;

/* 90 preguntas originales en español, una por línea de la lista. */
var DAILY_QUESTIONS = [
  "¿Qué momento de hoy te gustaría guardar tal cual fue?",
  "¿Qué pequeño detalle te ha hecho sonreír hoy?",
  "¿Qué has aprendido hoy, aunque sea algo mínimo?",
  "¿De qué te sientes orgulloso hoy?",
  "¿Qué te gustaría soltar antes de dormir?",
  "¿A quién le darías las gracias hoy, y por qué?",
  "¿Qué harías mañana si no tuvieras miedo?",
  "¿Qué lugar te gustaría volver a visitar, y con quién?",
  "¿Qué canción describe cómo te sientes hoy?",
  "¿Qué has hecho hoy por ti, solo por ti?",
  "¿Qué conversación de hoy te gustaría recordar dentro de un año?",
  "¿Qué te ha costado hoy más de lo que esperabas?",
  "¿Qué tres cosas buenas han pasado hoy, por pequeñas que sean?",
  "¿Qué sueño tienes aparcado desde hace tiempo?",
  "¿Qué olor te transporta a un buen recuerdo?",
  "¿Cómo te gustaría que fuera tu mañana ideal?",
  "¿Qué te dirías a ti mismo hace un año?",
  "¿Qué hábito te gustaría empezar esta semana?",
  "¿Qué persona te ha enseñado algo importante sin darse cuenta?",
  "¿Qué harías con una tarde completamente libre?",
  "¿Qué te ha sorprendido hoy?",
  "¿Qué parte de tu día cambiarías si pudieras repetirlo?",
  "¿Qué quieres recordar de esta semana cuando pase el tiempo?",
  "¿Qué te da energía cuando estás cansado?",
  "¿Qué miedo te gustaría mirar de frente este mes?",
  "¿Cuál ha sido tu comida favorita de hoy, y por qué te ha gustado?",
  "¿Qué rincón de tu casa es más tuyo, y qué haces allí?",
  "¿Qué te gustaría aprender antes de que acabe el año?",
  "¿Qué momento del día de hoy ha pasado demasiado rápido?",
  "¿A quién echas de menos hoy?",
  "¿Qué has hecho hoy que no habías hecho nunca?",
  "¿Qué te gustaría decirle a alguien y aún no le has dicho?",
  "¿Cómo te sientes ahora mismo, en una sola palabra, y por qué esa?",
  "¿Qué pequeño lujo te has permitido hoy?",
  "¿Qué paisaje tienes grabado en la memoria?",
  "¿Qué te gustaría celebrar, aunque nadie más lo celebre?",
  "¿Qué parte de tu rutina te hace sentir en casa?",
  "¿Qué libro, serie o película te acompaña estos días, y qué te está dejando?",
  "¿Qué harías distinto mañana con lo que sabes hoy?",
  "¿Qué sonido te calma?",
  "¿Qué meta te gustaría tachar de tu lista este año?",
  "¿Qué recuerdo de tu infancia vuelve a menudo?",
  "¿Qué has pospuesto demasiado tiempo?",
  "¿Qué persona te hace reír como nadie?",
  "¿Qué lugar nuevo te gustaría descubrir?",
  "¿Qué te gustaría que recordaran de ti quienes te quieren?",
  "¿Qué decisión de hoy te ha costado tomar?",
  "¿Qué te hace sentir orgulloso de tu día a día?",
  "¿Qué harías si hoy fuera el primer día de unas vacaciones?",
  "¿Qué has comido hoy que te ha sentado especialmente bien?",
  "¿Qué te gustaría escribir en una carta a tu yo del futuro?",
  "¿Qué momento del día te ha dado más paz?",
  "¿Qué canción te gustaría escuchar ahora mismo?",
  "¿Qué te gustaría cambiar de tu semana que viene?",
  "¿Qué has descubierto de ti últimamente?",
  "¿Qué viaje te gustaría planear, aunque sea solo en tu cabeza?",
  "¿Qué persona te gustaría ver más a menudo?",
  "¿Qué te ha hecho sentir agradecido hoy?",
  "¿Qué reto te gustaría aceptar este mes?",
  "¿Qué detalle de hoy no quieres olvidar?",
  "¿Qué te gustaría hacer más despacio a partir de ahora?",
  "¿Qué recuerdo guardas de un verano especial?",
  "¿Qué te dice tu cuerpo hoy?",
  "¿Qué has hecho hoy por otra persona?",
  "¿Qué te gustaría aprender de alguien que admiras?",
  "¿Qué lugar te hace sentir libre?",
  "¿Qué frase te repetirías cada mañana si pudieras?",
  "¿Qué has dejado a medias y te gustaría retomar?",
  "¿Qué momento del día de hoy ha sido solo tuyo?",
  "¿Qué te gustaría regalarte cuando consigas tu próxima meta?",
  "¿Qué has visto hoy que te ha parecido bonito?",
  "¿Qué te gustaría recordar de cómo eres ahora?",
  "¿Qué conversación pendiente tienes, y cómo te gustaría empezarla?",
  "¿Qué te gustaría hacer este fin de semana?",
  "¿Qué te hace sentir en casa, estés donde estés?",
  "¿Qué pequeño cambio mejoraría mucho tus días?",
  "¿Qué has aprendido de un error reciente?",
  "¿Qué te gustaría enseñar a alguien?",
  "¿Qué momento te gustaría revivir tal cual?",
  "¿Qué te apetece hacer ahora mismo, sin pensar en obligaciones?",
  "¿Qué te gustaría que pasara esta semana?",
  "¿Qué recuerdo te arranca siempre una sonrisa?",
  "¿Qué te ha dado hoy motivos para seguir adelante?",
  "¿Qué harías con una hora extra cada día?",
  "¿Qué persona ha marcado tu camino, y cómo?",
  "¿Qué te gustaría soltar para sentirte más ligero?",
  "¿Qué sueño de pequeño sigue vivo en ti?",
  "¿Qué te gustaría probar por primera vez?",
  "¿Qué ha sido lo mejor de hoy, y qué lo ha hecho tan bueno?",
  "¿Qué te gustaría escribir en la primera página de un diario nuevo?"
];

/* ---------- Dependencias inyectables (con resguardo local) ---------- */
var deps = {};

function esc(s){
  if (deps.esc) return deps.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function todayIso(){
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/* Día válido "AAAA-MM-DD" como número de días UTC desde 1970-01-01,
   o null si no es válido (misma convención que tickets.js). */
function toDayNumber(iso){
  if (typeof iso !== "string") return null;
  var m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(day);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() !== Number(m[2]) - 1 || check.getUTCDate() !== Number(m[3])) return null;
  return Math.floor(day / 86400000);
}

/* ---------- Pregunta del día ---------- */
/* questionOfDay(dateIso): la pregunta de esa fecha. Determinista: la
   misma fecha siempre devuelve la misma pregunta. Rota sin repetir
   dentro del ciclo de 90 días. Si la fecha no es válida o no se pasa
   ninguna, usa la fecha de hoy (la tarjeta nunca queda vacía por un
   fallo silencioso: siempre hay una pregunta que mostrar). */
function questionOfDay(dateIso){
  var day = toDayNumber(dateIso);
  if (day === null) day = toDayNumber(todayIso());
  var index = ((day % DAILY_QUESTIONS.length) + DAILY_QUESTIONS.length) % DAILY_QUESTIONS.length;
  return DAILY_QUESTIONS[index];
}

/* ---------- «Tal día como hoy» y aniversarios (29 de febrero) ----------
   Un recuerdo o entrada del 29-02 solo existe en años bisiestos. En
   años normales se observa el 28-02 (no desaparece 3 de cada 4 años)
   y se DECLARA: cada resultado lleva leapDayObserved y una nota para
   mostrar («del 29 de febrero; este año se muestra el 28»). En año
   bisiesto aparece el propio 29-02, sin nota. La misma regla sirve
   para cumpleaños con fecha 29-02 si algún día se guardan. */
function isLeapYear(y){ return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

/* anniversaryMatch(dateIso, todayIso): null si no toca hoy; si toca,
   { observed: "AAAA-MM-DD", leapDayObserved: bool, note: string }. */
function anniversaryMatch(dateIso, todayIso){
  var date = String(dateIso || "").slice(0, 10);
  var today = String(todayIso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  if (date.slice(5) === today.slice(5)) {
    return { observed: today, leapDayObserved: false, note: "" };
  }
  var year = Number(today.slice(0, 4));
  if (date.slice(5) === "02-29" && today.slice(5) === "02-28" && !isLeapYear(year)) {
    return { observed: today, leapDayObserved: true,
      note: "Del 29 de febrero: este año, que no es bisiesto, se muestra el 28 de febrero." };
  }
  return null;
}

/* onThisDayItems(entries, memories, todayIso): como la función de
   app.js (solo años anteriores, más reciente primero) pero con la
   regla del 29-02. Cada elemento: { kind, item, leapDayObserved,
   note }. No modifica los datos recibidos. */
function onThisDayItems(entries, memories, todayIso){
  var today = String(todayIso || "").slice(0, 10);
  var year = Number(today.slice(0, 4));
  var out = [];
  function collect(list, kind){
    (Array.isArray(list) ? list : []).forEach(function(x){
      if (!x || Number(String(x.date || "").slice(0, 4)) >= year) return;
      var match = anniversaryMatch(x.date, today);
      if (match) out.push({ kind: kind, item: x,
        leapDayObserved: match.leapDayObserved, note: match.note });
    });
  }
  collect(entries, "diary");
  collect(memories, "memory");
  out.sort(function(a, b){
    return String(b.item.date || "").localeCompare(String(a.item.date || ""));
  });
  return out;
}

/* ---------- Nota de voz: borrado del audio sin huérfanos ----------
   Si se quita la nota de la lista y luego falla el borrado del audio
   cifrado, el audio queda huérfano e invisible: ocupa espacio, entra
   en instantáneas y en la copia, y nadie lo ve. Regla: si el audio
   no se ha podido borrar, la nota NO se da por eliminada: se queda
   visible en la lista (gestionable, se puede reintentar) y se avisa
   en español nombrando el problema. Esta función pura decide el
   resultado; app.js la aplica en deleteVoiceNote. */
function voiceNoteDeleteOutcome(note, audioDeleted, error){
  var title = (note && note.title) ? String(note.title) : "Nota de voz";
  if (audioDeleted) {
    return { keepNote: false, orphanAudio: false,
      toast: "Nota de voz eliminada." };
  }
  return { keepNote: true, orphanAudio: true,
    toast: "No se ha podido borrar el audio de «" + title + "»" +
      (error && error.message ? " (" + error.message + ")" : "") +
      ". La nota se queda en tu lista para que puedas reintentarlo; " +
      "si la diéramos por eliminada, el audio quedaría ocupando espacio sin verse." };
}

/* ---------- Presentación ---------- */
/* dailyQuestionCardHtml(question, dateIso): tarjeta con la pregunta
   del día para la página del Diario. Si no se pasa pregunta (o viene
   vacía), calcula la de hoy o la de la fecha indicada. El botón abre
   el formulario de nueva entrada del diario (data-new="entries", el
   mismo mecanismo que el botón "Nueva entrada"): la entrada solo se
   guarda cuando se revisa y se confirma en ese formulario. */
function dailyQuestionCardHtml(question, dateIso){
  var q = typeof question === "string" && question.trim() ? question.trim() : questionOfDay(dateIso);
  return '<section class="card daily-question-card"><div class="section-head"><div><h3>✍️ Pregunta del día</h3>' +
    '<p>Una pregunta distinta cada día para escribir en tu diario</p></div></div>' +
    '<p class="daily-question"><b>' + esc(q) + '</b></p>' +
    '<p class="muted">Escribe lo que te apetezca, sin reglas: unas líneas bastan.</p>' +
    '<div class="toolbar"><button class="btn primary" data-new="entries">Escribir en el diario</button></div></section>';
}

/* dailyQuestionHomeCard(dateIso): la misma tarjeta, calculando la
   pregunta de la fecha indicada (o de hoy). Solo para usarla en
   Inicio si el coordinador decide mostrarla también allí. */
function dailyQuestionHomeCard(dateIso){
  try { return dailyQuestionCardHtml(questionOfDay(dateIso)); }
  catch (e) { return ""; }
}

/* ---------- Configuración (la llama app.js al arrancar) ---------- */
function configure(opts){
  deps = opts || {};
}

window.MiDiaDiary96 = Object.freeze({
  VERSION: VERSION,
  questions: Object.freeze(DAILY_QUESTIONS.slice()),
  configure: configure,
  questionOfDay: questionOfDay,
  anniversaryMatch: anniversaryMatch,
  onThisDayItems: onThisDayItems,
  voiceNoteDeleteOutcome: voiceNoteDeleteOutcome,
  dailyQuestionCardHtml: dailyQuestionCardHtml,
  dailyQuestionHomeCard: dailyQuestionHomeCard
});

})();
