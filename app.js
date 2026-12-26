"use strict";
(() => {
const APP_BUILD="2.0.0-test.160";
let updateAvailableBuild=null,updateDismissed=false;
/* Festivos calculados por año (test.106): year.js reproduce la lista oficial 2027 y calcula otros años declarándolo. */
const officialHolidays2027=globalThis.MiDiaYear?globalThis.MiDiaYear.holidaysForYear(2027):[];
function holidaysOn(date){return globalThis.MiDiaYear?globalThis.MiDiaYear.holidaysOn(date):[]}
/* AUDIT103-DATES-START: fechas por calendario local (B-10, B-30).
   Funciones puras; se prueban en tests/audit103-dates.test.mjs
   extrayendo este bloque. Nada suma milisegundos: el día del cambio
   de hora dura 23 h o 25 h. */
/* addDaysKey(dateKey, days) devuelve la clave AAAA-MM-DD de `days` días
   después (o antes, si es negativo) por calendario local. */
function addDaysKey(dateKey,days){var p=String(dateKey||"").split("-");var d=new Date(Number(p[0]),Number(p[1])-1,Number(p[2])+Number(days||0));return keyDate(d)}
/* daysBetweenKeys(a, b) devuelve los días enteros de `a` a `b` (negativo
   si `b` es anterior). Se calcula en UTC sobre claves de fecha, así que
   el cambio de hora no lo mueve. */
function daysBetweenKeys(a,b){var pa=String(a||"").split("-"),pb=String(b||"").split("-");return Math.round((Date.UTC(Number(pb[0]),Number(pb[1])-1,Number(pb[2]))-Date.UTC(Number(pa[0]),Number(pa[1])-1,Number(pa[2])))/86400000)}
/* monthlyOccurrenceKey(anchorDay, y, m) devuelve la clave de la
   ocurrencia mensual de ese mes: el día ancla, o el último día del mes
   si es más corto (31 ene -> 28 feb; en meses largos vuelve al 31). */
function monthlyOccurrenceKey(anchorDay,y,m){var last=new Date(Date.UTC(y,m,0)).getUTCDate();return keyDate(new Date(y,m-1,Math.min(Number(anchorDay)||1,last)))}
/* eventCoversDate(event, date) dice si el evento cubre la fecha `date`
   (clave AAAA-MM-DD), con su repetición (B-10) y su duración:
   - Sin repetición: como antes, el día inicial o dentro de
     [date, endDate].
   - Diaria: cualquier día desde el inicio (cada día hay ocurrencia).
   - Semanal: el día cae a (gap % 7) días de la última ocurrencia.
   - Mensual: la ocurrencia es el día ancla de ese mes (o el último día
     si el mes es más corto); el día ancla se conserva mes a mes, así que
     31 ene -> 28 feb -> 31 mar (distinto de la cadena de tareas, que
     deriva 28 mar desde el 28 feb).
   Con endDate, la ocurrencia cubre `span` días desde su inicio. */
function eventCoversDate(event,date){
  if(!event||!event.date||!date) return false;
  if(event.date===date) return true;
  if(event.date>date) return false;
  var span=event.endDate&&event.endDate>event.date?daysBetweenKeys(event.date,event.endDate):0;
  if((!event.endDate||event.endDate<=event.date)&&event.time&&event.endTime&&event.endTime<=event.time)span=Math.max(span,1);
  var repeat=String(event.repeat||"No se repite");
  if(repeat==="No se repite") return span>0&&daysBetweenKeys(event.date,date)<=span;
  if(repeat==="Diaria") return true;
  if(repeat==="Semanal") return daysBetweenKeys(event.date,date)%7<=span;
  if(repeat==="Mensual"){
    var p=String(date).split("-"),y=Number(p[0]),m=Number(p[1]);
    var anchor=Number(String(event.date).split("-")[2]);
    var occ=monthlyOccurrenceKey(anchor,y,m);
    if(occ>date){var prev=new Date(y,m-2,1);occ=monthlyOccurrenceKey(anchor,prev.getFullYear(),prev.getMonth()+1)}
    var guard=0;
    while(daysBetweenKeys(occ,date)>span&&occ>event.date&&guard++<120){var pp=new Date(Number(occ.slice(0,4)),Number(occ.slice(5,7))-2,1);occ=monthlyOccurrenceKey(anchor,pp.getFullYear(),pp.getMonth()+1)}
    return daysBetweenKeys(occ,date)<=span;
  }
  return !!event.endDate&&event.date<date&&event.endDate>=date;
}
/* AUDIT103-DATES-END */
function openVacationForm(){openForm("events");const title=document.querySelector('[name="title"]'),category=document.querySelector('[name="category"]'),endDate=document.querySelector('[name="endDate"]');if(title)title.value="Vacaciones";if(category)category.value="Vacaciones";if(endDate)endDate.value=document.querySelector('[name="date"]')?.value||today()}

const modules=[
{id:"home",name:"Inicio",icon:"✨",desc:"Resumen y accesos"},
{id:"calendar",name:"Calendario y tareas",icon:"📅",desc:"Agenda, eventos y pendientes"},
{id:"habits",name:"Hábitos y rutinas",icon:"✅",desc:"Seguimiento y constancia"},
{id:"medicines",name:"Medicinas",icon:"💊",desc:"Tomas, horarios, historial y aviso en Apple Calendar"},
{id:"health",name:"Salud",icon:"🩺",desc:"Peso, tensión, citas médicas y analíticas"},
{id:"birthdays",name:"Cumpleaños",icon:"🎂",desc:"Cumpleaños, aniversarios y fechas señaladas con aviso"},
{id:"plants",name:"Plantas",icon:"🪴",desc:"Riegos y cuidados de tus plantas"},
{id:"warranties",name:"Garantías",icon:"🧾",desc:"Garantías con foto del ticket y aviso de fin"},
{id:"ideas",name:"Ideas y proyectos",icon:"💡",desc:"Notas rápidas con estado y siguiente paso"},
{id:"idDocuments",name:"Documentos importantes",icon:"🪪",desc:"DNI, carnet, pasaporte y caducidades con aviso"},
{id:"finance",name:"Gastos y presupuestos",icon:"💶",desc:"Ingresos, gastos y límites"},
{id:"diary",name:"Diario y recuerdos",icon:"📓",desc:"Notas y momentos especiales"},
{id:"recuerdos",name:"Recuerdos y tiempo",icon:"📸",desc:"Recuerdo del día, cápsula del tiempo, álbum y cuenta atrás"},
{id:"conversaciones",name:"Memoria de conversaciones",icon:"💬",desc:"Qué te dijo cada persona y cuándo, buscable y cifrado"},
{id:"cajaFuturo",name:"Caja para mi yo futuro",icon:"📦",desc:"Notas selladas que se abren en la fecha que elijas"},
{id:"favores",name:"Favores y préstamos",icon:"🤝",desc:"Quién te debe qué y a quién debes, sin malos rollos"},
{id:"mapaVida",name:"Mapa de tu vida",icon:"🗺️",desc:"Lugares visitados con foto y fecha, diario geográfico local"},
{id:"hoyHace",name:"Hoy hace X",icon:"🕰️",desc:"Aniversarios de todo lo que has apuntado"},
{id:"shopping",name:"Compras y menús",icon:"🛒",desc:"Listas, comidas y recetas"},
{id:"classes",name:"Clases particulares",icon:"📚",desc:"Alumnos y seguimiento"},
{id:"projects",name:"Viajes y proyectos",icon:"✈️",desc:"Planes, etapas e itinerarios"},
{id:"space",name:"Mi espacio",icon:"🌿",desc:"Perfil y herramientas"},
{id:"files",name:"Documentos y archivos",icon:"📁",desc:"Documentos organizados"},
{id:"gallery",name:"Galería",icon:"🖼️",desc:"Fotos y vídeos de tu dispositivo"},
{id:"sports",name:"Deportes",icon:"⚽",desc:"Partidos y competiciones"},
{id:"lottery",name:"Lotería",icon:"🎟️",desc:"Décimos y apuestas con premio"},
{id:"shifts",name:"Turnos",icon:"⏰",desc:"Jornadas, ciclos y descansos"},
{id:"places",name:"Lugares visitados",icon:"📍",desc:"Tus sitios guardados en privado"},
{id:"saints",name:"Santoral",icon:"🙏",desc:"Santos y onomásticas por fecha"},
{id:"advisor",name:"Asesor",icon:"🧭",desc:"Consejos sobre tus datos"},
{id:"reports",name:"Informes y gráficos",icon:"📊",desc:"Gráficos, comparativas y PDF"},
{id:"tarot",name:"Tarot",icon:"🔮",desc:"Tiradas y lecturas"},
{id:"media",name:"Cine, series y libros",icon:"🎬",desc:"Películas, series, libros y visitas al cine"},
{id:"tv",name:"Cartelera TV",icon:"📺",desc:"Programación de hoy y mañana en la TDT"},
{id:"house",name:"Hogar y mantenimiento",icon:"🏠",desc:"Inventario de casa por habitación y subapartado, con foto y PDF"},
{id:"workouts",name:"Mis entrenamientos",icon:"🏋️",desc:"Ejercicio, series y peso"},
{id:"wishlist",name:"Lista de deseos",icon:"🎁",desc:"Cosas que quieres comprar o que te regalen"},
{id:"courses",name:"Formación y cursos",icon:"🎓",desc:"Cursos, exámenes y certificados"},
{id:"tickets",name:"Entradas y eventos",icon:"🎫",desc:"Tus entradas y su cuenta atrás"},
{id:"year",name:"Tu año en Mi Todo",icon:"🗓️",desc:"Resumen anual de todo lo vivido"},
{id:"stored",name:"Dónde guardé…",icon:"📦",desc:"Localizador de cosas guardadas"},
{id:"packing",name:"Checklist de maleta",icon:"🧳",desc:"Listas de equipaje por viaje"},
{id:"attendance",name:"Asistencia en clases",icon:"📋",desc:"Pasar lista por alumno y ver el resumen"},
{id:"shiftSwaps",name:"Intercambio de turnos",icon:"🔄",desc:"Cambia turnos con un compañero"},
{id:"storePrices",name:"Precios por tienda",icon:"🏷️",desc:"Compara precios de productos por tienda"},{id:"music",name:"Mi música",icon:"🎵",desc:"Tus discos, artistas y listas favoritas"},{id:"audiolibro",name:"Audiolibro",icon:"🎧",desc:"Tus PDF leídos en voz alta en español, sin salir del dispositivo"},{id:"games",name:"Juegos",icon:"🎮",desc:"Minijuegos y 46 juegos más: ajedrez, solitario, bloques, snake y mucho más"},{id:"oposiciones",name:"Oposiciones",icon:"🎓",desc:"Temas, resúmenes de 4 páginas, práctica y 30 juegos de Lengua y Literatura"},{id:"gas",name:"Gasolineras",icon:"⛽",desc:"La gasolina 95 más barata cerca de ti, con los precios oficiales del Ministerio"},
];
const schemas={
tasks:[["title","Tarea","text",1],["date","Fecha límite","date"],["reminderAt","Recordatorio (fecha y hora)","datetime-local"],["priority","Prioridad","select",0,["Baja","Normal","Alta","Urgente"]],["category","Categoría","combo",0,{presets:["Personal","Trabajo","Casa","Salud","Estudios","Recados","Familia","Urgente"]}],["assignedTo","Responsable","combo",0,{presets:["Yo"]}],["estimatedMinutes","Duración estimada (minutos)","number"],["repeat","Repetición","select",0,["No se repite","Diaria","Semanal","Mensual"]],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["✅ Hecho", "🔥 Urgente", "⭐ Importante", "📌 Recordatorio", "🎯 Objetivo", "💪 Esfuerzo"]]],
events:[["title","Nombre del evento","text",1],["date","Fecha","date",1],["reminderAt","Recordatorio (fecha y hora)","datetime-local"],["endDate","Fecha de finalización","date"],["time","Hora","time"],["endTime","Hora de finalización","time"],["place","Lugar","combo",0,{}],["category","Categoría","combo",0,{presets:["Personal","Trabajo","Familia","Salud","Ocio","Viaje","Celebración"]}],["repeat","Repetición","select",0,["No se repite","Diaria","Semanal","Mensual"]],["notes","Descripción","textarea"],["sticker","Pegatina","sticker",0,["⭐ Estrella", "🎉 Fiesta", "❤️ Cariño", "💡 Idea", "🔥 En racha", "🌈 Alegría", "🍀 Suerte", "📌 Importante"]]],
habits:[["title","Nombre del hábito","text",1],["frequency","Frecuencia","select",0,["Diario","Días laborables","Semanal","Personalizada"]],["reminderHour","Hora del recordatorio","time"],["goal","Objetivo","text"],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["🔥 En racha", "💪 Esfuerzo", "⭐ Estrella", "🌱 Constancia", "🏆 Logro", "😊 Bien"]]],
transactions:[["title","Concepto","text",1],["type","Tipo","select",1,["Gasto","Ingreso"]],["amount","Importe (€)","number",1],["date","Fecha","date",1],["category","Categoría","select",0,["Alimentación","Vivienda","Transporte","Salud","Ocio","Compras","Educación","Servicios","Trabajo","Otros"]],["tripId","Viaje (opcional)","trips",0],["paidBy","Pagado por","select",0,["Yo","Otra persona","Otro"]],["split","Reparto","select",0,["Sin reparto","50 / 50","Yo 100 %","Otra persona 100 %","Personalizado"]],["splitPercent","Mi porcentaje (%)","number"],["notes","Notas","textarea"],["fixed","Gasto fijo mensual","select",0,["No","Sí"]],["sticker","Pegatina del movimiento","sticker",0,["🛒 Compra", "🍽️ Comida", "🚗 Transporte", "🏠 Casa", "💡 Servicios", "🎬 Ocio", "💊 Salud", "📚 Educación", "💰 Ingreso", "⚠️ Gasto grande", "🎉 Capricho"]]],
budgets:[["title","Categoría","combo",1,{presets:["Alimentación","Vivienda","Transporte","Salud","Ocio","Compras","Educación","Servicios","Trabajo","Otros"]}],["amount","Límite mensual (€)","number",1],["month","Mes (AAAA-MM)","month"],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["⭐ Estrella", "🎉 Fiesta", "❤️ Cariño", "💡 Idea", "🔥 En racha", "🌈 Alegría", "🍀 Suerte", "📌 Importante"]]],
entries:[["title","Título de la entrada","text",1],["date","Fecha","date",1],["mood","Estado de ánimo","select",0,["Muy bien","Bien","Normal","Regular","Mal"]],["body","Tu diario","textarea",1],["sticker","Pegatina de ánimo","sticker",0,["🤩 ¡Genial!", "😄 Muy bien", "😊 Bien", "🙂 Normal", "😐 Regular", "😕 Mal", "😢 Triste", "😴 Cansancio"]]],
memories:[["title","Título del recuerdo","text",1],["date","Fecha","date"],["place","Lugar","text"],["body","Descripción","textarea"],["sticker","Pegatina","sticker",0,["❤️ Cariño", "🎉 Fiesta", "✈️ Viaje", "🎂 Celebración", "🏖️ Vacaciones", "👨‍👩‍👧 Familia", "📸 Recuerdo"]]],
shopping:[["title","Producto","text",1],["quantity","Cantidad","text"],["category","Categoría","select",0,["Fruta y verdura","Carne y pescado","Lácteos","Despensa","Limpieza","Higiene","Congelados","Otros"]],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["🛒 Compra", "🍎 Fresco", "🧹 Limpieza", "💊 Salud", "🎉 Capricho"]]],
meals:[["title","Comida o plato","text",1],["date","Fecha","date"],["kind","Momento","select",0,["Desayuno","Comida","Cena","Merienda"]],["recipeName","Receta vinculada","combo",0,{fromCol:"recipes",fromField:"title"}],["notes","Ingredientes o notas","textarea"],["sticker","Pegatina","sticker",0,["😋 Riquísimo", "🥗 Ligero", "🍕 Capricho", "🎂 Celebración", "🥘 Casero", "🌱 Saludable"]]],
recipes:[["title","Nombre de la receta","text",1],["ingredients","Ingredientes","textarea",1],["body","Preparación","textarea"],["servings","Raciones","number"],["prepMinutes","Preparación (minutos)","number"],["cookMinutes","Cocción (minutos)","number"],["category","Categoría","combo",0,{presets:["Entrante","Plato principal","Postre","Desayuno","Merienda","Bebida","Salsa"]}],["sticker","Pegatina","sticker",0,["⭐ Estrella", "🎉 Fiesta", "❤️ Cariño", "💡 Idea", "🔥 En racha", "🌈 Alegría", "🍀 Suerte", "📌 Importante"]]],
goals:[["title","Meta","text",1],["target","Cantidad objetivo","number",1],["current","Avance actual","number"],["unit","Unidad","text"],["deadline","Fecha límite","date"],["status","Estado","select",0,["En curso","Conseguida","Pausada"]]],bills:[["title","Concepto","text",1],["amount","Importe (€)","number",1],["dueDate","Vencimiento","date"],["paid","Pagada","select",0,["No","Sí"]],["notes","Notas","textarea"]],vacationRequests:[["title","Vacaciones","text",1],["startDate","Desde","date",1],["endDate","Hasta","date",1],["days","Días","number"],["status","Estado","select",0,["Pedido","Disfrutado"]]],students:[["title","Nombre del alumno","text",1],["subject","Asignatura","combo",0,{presets:["Lengua y Literatura Castellana","Lengua Castellana","Literatura","Matemáticas","Inglés","Ciencias Naturales","Historia","Geografía","Física y Química","Biología y Geología","Francés","Economía","Filosofía"]}],["contact","Contacto","text"],["phone","Teléfono del alumno","tel"],["guardian","Padre / madre / tutor","text"],["guardianPhone","Teléfono del tutor","tel"],["email","Correo electrónico","email"],["schedule","Horario habitual","text"],["rate","Precio por clase (€)","combo",0,{inputType:"number",suffix:" €"}],["notes","Observaciones","textarea"],["sticker","Pegatina","sticker",0,["👏 ¡Bravo!", "🌟 Genial", "📚 Estudio", "💪 Esfuerzo", "🎉 Fiesta", "⭐ Estrella"]]],
lessons:[["title","Alumno / clase","combo",1,{fromCol:"students",fromField:"title",alsoCol:"lessons",alsoField:"title"}],["date","Fecha","date",1],["time","Hora","time"],["duration","Duración (minutos)","combo",0,{inputType:"number",presets:["30","45","60","75","90","120"],default:"60",suffix:" min"}],["subject","Asignatura","combo",0,{presets:["Lengua y Literatura Castellana","Lengua Castellana","Literatura","Matemáticas","Inglés","Ciencias Naturales","Historia","Geografía","Física y Química","Biología y Geología","Francés","Economía","Filosofía"]}],["topic","Contenido trabajado","combo",0,{}],["grade","Evaluación / nota","text"],["amount","Importe (€)","combo",0,{inputType:"number",suffix:" €"}],["status","Estado","select",0,["Programada","Asistió","Cancelada","Pendiente de pago"]],["paid","Cobrado","select",0,["No","Sí"]],["prevCancelled","¿La clase anterior de este alumno fue cancelada?","select",0,["No","Sí"]],["homework","Deberes","textarea"],["nextTask","Próxima tarea / examen","text"],["notes","Apuntes de la clase","textarea"],["sticker","Pegatina: ¿cómo fue la clase?","sticker",0,["🤩 ¡Increíble!", "🌟 Genial", "😊 Bien", "🙂 Regular", "😕 Mal", "🎉 Fiesta", "💪 Esfuerzo", "📚 Estudio"]]],
projects:[["title","Nombre del viaje o proyecto","text",1],["kind","Tipo","select",0,["Viaje","Proyecto personal","Proyecto de trabajo","Otro"]],["start","Fecha de inicio","date"],["end","Fecha de fin","date"],["status","Estado","select",0,["Idea","Planificación","En curso","Completado","Cancelado"]],["budget","Presupuesto (€)","number"],["place","Destino / lugar","text"],["transport","Transporte / vuelos","textarea"],["accommodation","Alojamiento","textarea"],["reservation","Reservas y localizadores","textarea"],["stages","Etapas y tareas","textarea"],["itinerary","Itinerario / plan","textarea"],["notes","Notas y reservas","textarea"],["sticker","Pegatina","sticker",0,["✈️ Viaje", "💼 Trabajo", "🎯 Meta", "📌 Plan", "🎉 Fiesta", "❤️ Personal"]]],
documents:[["title","Nombre del documento","text",1],["category","Carpeta / categoría","combo",0,{presets:["Identidad","Trabajo","Salud","Banco","Seguros","Estudios","Casa","Viajes"]}],["date","Fecha del documento","date"],["expiryDate","Vencimiento / renovación","date"],["reminderDays","Avisar (días antes)","number"],["notes","Descripción","textarea"],["sticker","Pegatina","sticker",0,["⭐ Estrella", "🎉 Fiesta", "❤️ Cariño", "💡 Idea", "🔥 En racha", "🌈 Alegría", "🍀 Suerte", "📌 Importante"]]],wellbeing:[["title","Descripción del registro","text",1],["kind","Tipo de registro","select",1,["Sueño","Deporte","Caminata","Agua","Peso","Otro"]],["date","Fecha","date",1],["value","Cantidad / valor","number"],["unit","Unidad (kg, vasos, horas…)","combo",0,{presets:["kg","vasos","horas","minutos","pasos","km","litros"]}],["duration","Duración (minutos)","number"],["startTime","Hora de inicio / acostarse","time"],["endTime","Hora de fin / levantarse","time"],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["😴 Sueño", "🏃 Deporte", "🚶 Caminata", "💧 Agua", "⚖️ Peso", "🧘 Calma"]]],
routines:[["title","Nombre de la rutina","text",1],["period","Momento","select",1,["Mañana","Noche"]],["time","Hora orientativa","time"],["days","Días","text"],["steps","Pasos de la rutina","textarea",1],["status","Estado","select",1,["Activa","Pausada"]],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["🌅 Mañana", "🌙 Noche", "💪 Esfuerzo", "⭐ Estrella", "✅ Hecho"]]],
sports:[["title","Partido o evento","text",1],["sport","Deporte","select",1,["Fútbol","Baloncesto","Tenis","Fórmula 1","Motociclismo","Otro"]],["competition","Competición","combo",0,{presets:["LaLiga","Champions League","Copa del Rey","Premier League","NBA","Fórmula 1"]}],["homeTeam","Equipo / participante","combo",1,{}],["awayTeam","Rival","combo",0,{fromField:"homeTeam",alsoCol:"sports",alsoField:"awayTeam"}],["date","Fecha","date",1],["time","Hora","time"],["venue","Lugar","combo",0,{}],["status","Estado","select",0,["Próximo","En directo","Finalizado","Aplazado","Cancelado"]],["result","Resultado","text"],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["⚽ Fútbol", "🏀 Baloncesto", "🎾 Tenis", "🏆 Victoria", "💪 Esfuerzo", "🎉 Fiesta"]]],
pantry:[["title","Producto de la despensa","text",1],["quantity","Cantidad disponible","text"],["category","Categoría","combo",0,{presets:["Fruta y verdura","Carne y pescado","Lácteos","Despensa","Limpieza","Higiene","Congelados","Otros"]}],["expiryDate","Fecha de caducidad","date"],["location","Ubicación","text"],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["⭐ Estrella", "🎉 Fiesta", "❤️ Cariño", "💡 Idea", "🔥 En racha", "🌈 Alegría", "🍀 Suerte", "📌 Importante"]]],
evaluations:[["student","Alumno","combo",1,{fromCol:"students",fromField:"title",alsoCol:"evaluations",alsoField:"student"}],["title","Evaluación / prueba","text",1],["date","Fecha","date",1],["subject","Asignatura","combo",0,{presets:["Lengua y Literatura Castellana","Lengua Castellana","Literatura","Matemáticas","Inglés","Ciencias Naturales","Historia","Geografía","Física y Química","Biología y Geología","Francés","Economía","Filosofía"]}],["score","Nota obtenida","number",1],["maxScore","Nota máxima","number"],["period","Periodo / evaluación","text"],["notes","Observaciones","textarea"],["sticker","Pegatina según el resultado","sticker",0,["🏆 Sobresaliente", "🌟 Notable", "😊 Bien", "🙂 Aprobado", "😕 Suspenso", "💪 A mejorar", "📚 A estudiar"]]],dietPlans:[["title","Nombre de la dieta o pauta","text",1],["date","Fecha","date",1],["source","Origen / profesional","text"],["dietText","Alimentos, cantidades y pauta","textarea",1],["notes","Observaciones","textarea"],["sticker","Pegatina","sticker",0,["⭐ Estrella", "🎉 Fiesta", "❤️ Cariño", "💡 Idea", "🔥 En racha", "🌈 Alegría", "🍀 Suerte", "📌 Importante"]]],
places:[["title","Nombre del lugar","text",1],["date","Fecha de visita","date",1],["time","Hora de visita","time"],["category","Tipo de lugar","combo",0,{presets:["Ciudad","Pueblo","Playa","Montaña","Restaurante","Museo","Parque","Monumento","Alojamiento"]}],["address","Dirección, ciudad o país","text"],["latitude","Latitud","number"],["longitude","Longitud","number"],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["⭐ Estrella", "🎉 Fiesta", "❤️ Cariño", "💡 Idea", "🔥 En racha", "🌈 Alegría", "🍀 Suerte", "📌 Importante"]]],
shifts:[["title","Nombre del turno","text",1],["date","Fecha","date",1],["kind","Tipo","select",1,["Mañana","Tarde","Noche","Turno partido","Trabajo","Descanso","Vacaciones","Festivo","Otro"]],["startTime","Hora de entrada","time"],["endTime","Hora de salida","time"],["place","Centro / lugar","text"],["notes","Notas","textarea"],["sticker","Pegatina","sticker",0,["🌙 Noche", "☀️ Día", "😴 Descanso", "💪 Esfuerzo", "🎉 Fiesta"]]]
};
const collections={tasks:"tasks",events:"events",habits:"habits",transactions:"transactions",budgets:"budgets",entries:"diary",memories:"memories",shopping:"shopping",meals:"meals",recipes:"recipes",students:"students",lessons:"lessons",projects:"projects",documents:"documents",sports:"sports",shifts:"shifts",wellbeing:"wellbeing",routines:"routines",pantry:"pantry",evaluations:"evaluations",places:"places",dietPlans:"dietPlans",goals:"goals",bills:"bills",vacationRequests:"vacationRequests"};
const defaults=()=>({tasks:[],events:[],habits:[],transactions:[],budgets:[],diary:[],memories:[],shopping:[],meals:[],recipes:[],students:[],lessons:[],projects:[],documents:[],sports:[],shifts:[],lotteryChecks:[],tarotReadings:[],wellbeing:[],routines:[],pantry:[],evaluations:[],places:[],dietPlans:[],healthMetrics:[],voiceNotes:[],goals:[],bills:[],vacationRequests:[],savedNews:[],mediaItems:[],cinemaVisits:[],homeItems:[],homeMaintenance:[],workouts:[],wishlist:[],courses:[],tickets:[],storedItems:[],packingLists:[],attendance:[],shiftSwaps:[],storePrices:[],music:[],audiobooks:[],sudokuGame:null,gamesRecords:null,currencyRates:null,decideOptions:[],gasFavorites:[],medicines:[],medicineChecks:{},healthEntries:[],birthdays:[],plants:[],warranties:[],idDocuments:[],ideas:[],dayMemories:[],timeCapsules:[],countdowns:[],conversationNotes:[],favorsLoans:[],settings:{name:"",location:"",weatherMode:"auto",weatherPlace:"",theme:"auto",accentColor:"terracotta",homeWidgets:{quote:true,photo:true,weather:true,saint:true,news:true},lockTimeoutMinutes:5,backupReminderDays:7,vacationDaysPerYear:30,lastBackupAt:"",lastSnapshotSharedAt:"",lastFilesCopyAt:"",snapshotShareHintSeenAt:"",snapshotShareWarningDismissedUntil:"",hideNotificationContent:true,plainExportWarningDismissed:false,shiftCycle:{pattern:"T,T,D,D",days:28,startTime:"22:00",endTime:"08:00"},advisorVoice:true,advisorRate:1,screenVoiceURI:"",bottomNav:["home","calendar","advisor","finance"],textSize:"normal",textScale:null,colorTheme:"clasico",nightStart:"22:00",nightEnd:"07:00",moduleIcons:{},animationsEnabled:true,soundsEnabled:false,vibrationEnabled:true,gesturesEnabled:true,recentModules:[],favoriteModules:null,homeBlockOrder:null,homeBlocksHidden:[],quoteState:null,calendarSync:{tasks:true,events:true,shifts:true,lessons:true,sports:true,alarmMinutes:60,days:30,notified:{}},medicineNotified:{},searchHistory:[],focusLog158:[],focusNote158:"",faceIdCredentialId:"",faceIdUserHandle:""},habitChecks:{},habitReminders:{},routineChecks:{},trash:[],favoriteQuotes:[]});
let lastSaveFailedAt=0;let data=defaults(),active="home",navHistory=[],navFromBack=false,listVisibleCounts={},calendarDate=new Date(),calendarMode="month",searchTerm="",saintDate=today(),saintQuery="",saintView="date",dataKey=null,saveQueue=Promise.resolve(),knownDataVersion=0,lastSaveErrorCode=null,appLocked=false,lastActivity=Date.now(),hiddenAt=0,needsReauth=false,appLifecycle=0,vaultKey=null,vaultEntries=[],vaultConfigured=false,vaultEditId=null,vaultRevealed=new Set(),vaultFailedAttempts=0,vaultBlockedUntil=0,vaultLockoutLevel=0,pendingVaultImport=null,voiceRecorder=null,voiceAudio=null,voiceAudioUrl=null,highlightedEventId=null;
/* B-02 (test.103): la versión de los datos que conoce esta pestaña
   (contador "meta" de db.js). save() la pasa como versión esperada y solo
   escribe si coincide con la almacenada; si otra pestaña avanzó, no
   sobrescribe y avisa. La versión se lee DENTRO del paso en cola, no al
   llamar a save(), para que dos guardados en cola no choquen entre sí. */
function save(){if(!dataKey)return Promise.resolve(false);const key=dataKey,snapshot=JSON.parse(JSON.stringify(data));saveQueue=saveQueue.then(()=>MiDiaStorage.saveEncryptedData(key,snapshot,knownDataVersion)).then(version=>{if(Number.isSafeInteger(version))knownDataVersion=version;lastSaveErrorCode=null;lastSavedAt=Date.now();updateLocalStatus();if(autoSnapshotScheduler)autoSnapshotScheduler.notify("guardado");return true}).catch(error=>{console.error("Guardado cifrado:",error);lastSaveErrorCode=error?.code||"SAVE_FAILED";lastSaveFailedAt=Date.now();if(error&&error.code==="DATA_VERSION_CONFLICT")toast("Otra pestaña ha guardado cambios más recientes; recarga antes de seguir.");else if(error&&error.code==="STORAGE_FULL")toast("No se ha guardado: el almacenamiento está lleno. Libera espacio y vuelve a guardar; no cierres la app.");else toast("No se pudieron guardar los cambios cifrados. No des por guardado el último cambio.");updateLocalStatus();return false});return saveQueue}
/* Mezcla los datos cargados del almacenamiento con los valores por
   defecto. Se usa al iniciar y al recargar por cambios de otra pestaña. */
function mergeLoadedData(loaded){return {...defaults(),...loaded,settings:{...defaults().settings,...(loaded.settings||{}),homeWidgets:{...defaults().settings.homeWidgets,...(loaded.settings?.homeWidgets||{})}},habitChecks:loaded.habitChecks||{},habitReminders:loaded.habitReminders||{},routineChecks:loaded.routineChecks||{},medicines:Array.isArray(loaded.medicines)?loaded.medicines:[],medicineChecks:loaded.medicineChecks&&typeof loaded.medicineChecks==="object"&&!Array.isArray(loaded.medicineChecks)?loaded.medicineChecks:{},healthEntries:Array.isArray(loaded.healthEntries)?loaded.healthEntries:[],birthdays:Array.isArray(loaded.birthdays)?loaded.birthdays:[],plants:Array.isArray(loaded.plants)?loaded.plants:[],warranties:Array.isArray(loaded.warranties)?loaded.warranties:[],idDocuments:Array.isArray(loaded.idDocuments)?loaded.idDocuments:[],ideas:Array.isArray(loaded.ideas)?loaded.ideas:[],dayMemories:Array.isArray(loaded.dayMemories)?loaded.dayMemories:[],timeCapsules:Array.isArray(loaded.timeCapsules)?loaded.timeCapsules:[],countdowns:Array.isArray(loaded.countdowns)?loaded.countdowns:[],conversationNotes:Array.isArray(loaded.conversationNotes)?loaded.conversationNotes:[],favorsLoans:Array.isArray(loaded.favorsLoans)?loaded.favorsLoans:[],trash:loaded.trash||[],favoriteQuotes:Array.isArray(loaded.favoriteQuotes)?loaded.favoriteQuotes:[]}}
/* B-02 (test.103): al volver a primer plano, si otra pestaña guardó
   mientras esta estaba oculta, se recargan los datos y se avisa. Si hay
   un diálogo o un formulario abierto, solo se avisa para no perder lo
   que se está escribiendo. */
async function refreshDataIfAdvanced(){
 if(!dataKey||appLocked)return;
 let meta;try{meta=await MiDiaStorage.getDataMeta()}catch(error){console.warn("Versión de datos:",error);return}
 if(!meta||meta.version<=knownDataVersion)return;
 const modalOpen=(()=>{const modal=document.getElementById("modal");if(modal&&!modal.hidden)return true;for(const id of ["confirmDialog","detailDialog","backupPasswordGate"]){const node=document.getElementById(id);if(node&&!node.hidden)return true}return false})();
 if(modalOpen){toast("Otra pestaña ha guardado cambios más recientes; recarga antes de seguir.");return}
 try{
  const fresh=await MiDiaStorage.getEncryptedData(dataKey);
  if(!fresh)return;
  data=mergeLoadedData(fresh);
  knownDataVersion=meta.version;
  render();
  toast("Otra pestaña ha guardado cambios. La vista se ha actualizado con los últimos datos.");
 }catch(error){console.warn("Actualización de datos:",error);toast("Otra pestaña ha guardado cambios más recientes; recarga antes de seguir.")}
}
function esc(v){return String(v===null||v===undefined||typeof v==="object"?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function safeHttpUrl(v){const u=String(v??"").trim();return /^https?:\/\//i.test(u)?esc(u):"#"}
function normalizeText(v){return String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}
function applyAccent(){if(window.MiDiaAccent97){window.MiDiaAccent97.applyAccent(data.settings.accentColor);return}const allowed=["terracotta","amber","coral","peach","rose","sage","ocean","lavender"];document.body.dataset.accent=allowed.includes(data.settings.accentColor)?data.settings.accentColor:"terracotta"}
/* --- Tema según el sistema · 2026-12-10 (versión 2.0.0-test.94) ---
   "auto" sigue el modo claro/oscuro del iPhone; "light" y "dark" lo fijan
   a mano. Los valores antiguos ("light"/"dark") siguen funcionando. */
/* ESTILO157-START · Mejoras generales B: estilo y accesibilidad
   (test.157). Funciones puras probables sin DOM: temas de colores,
   modo noche por hora, escala de letra fina, iconos por apartado,
   animaciones, vibración y gestos. Todo se guarda en los ajustes
   cifrados de siempre; sin red, sin archivos externos y sin
   diálogos nativos. */
const COLOR_THEMES=[["clasico","Clásico cálido (el de siempre)"],["oscuro-total","Oscuro total"],["papel","Papel"],["bosque","Bosque"],["atardecer","Atardecer"]];
const MODULE_ICON_SET=["✨","📅","✅","💊","🩺","🎂","🪴","🧾","💡","🪪","💶","📓","📸","🛒","📚","✈️","🌿","📁","🖼️","⚽","🎟️","⏰","📍","🙏","🧭","📊","🔮","🎬","📺","🏠","🏋️","🎁","🎓","🎫","🗓️","📦","🧳","📋","🔄","🏷️","🎵","🎧","🎮","⛽","⭐","❤️","🔥","🌙","☀️","🍀","🎨","🚗","🐾","💼","🔐","⚙️"];
const TEXT_SCALES=[100,110,120,130,140];
function normalizeColorTheme(v){return COLOR_THEMES.some(t=>t[0]===v)?v:"clasico"}
function parseTimeToMinutes(v,fallback){const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(v||""));return m?Number(m[1])*60+Number(m[2]):fallback}
function isNightAt(minutes,start,end){const s=parseTimeToMinutes(start,22*60),e=parseTimeToMinutes(end,7*60),m=((Number(minutes)%1440)+1440)%1440;if(s===e)return false;return s<e?(m>=s&&m<e):(m>=s||m<e)}
function textScaleNormalize(scale,legacy){const n=Number(scale);if(TEXT_SCALES.includes(n))return n;return legacy==="large"?120:100}
function moduleIconsNormalize(saved,validIds){const out={};if(!saved||typeof saved!=="object"||Array.isArray(saved))return out;const valid=Array.isArray(validIds)?validIds:null;for(const id of Object.keys(saved)){if(valid&&!valid.includes(id))continue;if(MODULE_ICON_SET.includes(saved[id]))out[id]=saved[id]}return out}
function iconForModule(mod,icons){const chosen=icons&&typeof icons==="object"?icons[mod&&mod.id]:null;return MODULE_ICON_SET.includes(chosen)?chosen:(mod&&mod.icon)||"✨"}
function animationsAllowed(enabled,reducedMotion){return enabled!==false&&!reducedMotion}
function vibrationSupported(nav){return !!(nav&&typeof nav.vibrate==="function")}
function swipeBackDecision(g){if(!g||g.enabled===false||g.modalOpen||g.active==="home"||g.active==="vault")return false;return g.startX<=28&&(g.endX-g.startX)>=70&&Math.abs(g.endY-g.startY)<=60&&g.durationMs<=700}
function doubleTapDecision(g){if(!g||g.enabled===false||g.modalOpen||g.interactive)return false;return g.gapMs>=0&&g.gapMs<=350&&g.distance<=40}
/* ESTILO157-END */
/* MEJORAS158-START · Mejoras generales C: funciones (test.158).
   Copia semanal, PDF por apartados, estudio sin distracciones, atajos
   de voz, historial de búsqueda, papelera 30 días, Face ID (WebAuthn),
   modo viaje y resumen del mes. Todo local y cifrado (LOPD): ningún
   dato sale del dispositivo salvo el PDF que la persona comparta y el
   audio de voz si usa el reconocimiento del sistema (avisado antes).
   La Bóveda y las contraseñas nunca entran en PDF ni en resúmenes. */
const BACKUP_WEEKLY_DAYS=7;
function effectiveBackupReminderDays(saved){
 const n=Number(saved);
 if(saved===0||n===0)return 0; /* «No mostrar recordatorio» se respeta */
 if(!Number.isFinite(n)||n<1)return BACKUP_WEEKLY_DAYS;
 return Math.min(Math.floor(n),BACKUP_WEEKLY_DAYS); /* semanal como máximo */
}
function daysBetweenKeys158(fromKey,toKey){
 const a=String(fromKey||"").slice(0,10),b=String(toKey||"").slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(a)||!/^\d{4}-\d{2}-\d{2}$/.test(b))return null;
 const pa=a.split("-").map(Number),pb=b.split("-").map(Number);
 const ms=Date.UTC(pb[0],pb[1]-1,pb[2])-Date.UTC(pa[0],pa[1]-1,pa[2]);
 if(!Number.isFinite(ms))return null;
 return Math.max(0,Math.round(ms/86400000));
}
function weeklyBackupDue(lastBackupAt,todayKey,hasData,savedReminderDays){
 if(effectiveBackupReminderDays(savedReminderDays)===0)return{show:false,reason:"off",days:null};
 if(!hasData)return{show:false,reason:"no-data",days:null};
 const days=daysBetweenKeys158(lastBackupAt,todayKey);
 if(days===null)return{show:true,reason:"never",days:null};
 return{show:days>BACKUP_WEEKLY_DAYS,reason:days>BACKUP_WEEKLY_DAYS?"overdue":"ok",days:days};
}
const PDF_SECTIONS158=[
 ["tasks","Tareas","tasks"],["events","Agenda y eventos","events"],
 ["habits","Hábitos","habits"],["transactions","Gastos e ingresos","transactions"],
 ["diary","Diario","diary"],["memories","Recuerdos","memories"],
 ["shopping","Compras","shopping"],["students","Alumnos de clases","students"],
 ["lessons","Clases particulares","lessons"],["projects","Viajes y proyectos","projects"],
 ["documents","Documentos (sin adjuntos)","documents"],["shifts","Turnos","shifts"],
 ["medicines","Medicinas","medicines"],["healthEntries","Salud","healthEntries"],["countdowns","Cuentas atrás","countdowns"],["birthdays","Cumpleaños","birthdays"],
 ["plants","Plantas","plants"],["warranties","Garantías","warranties"],
 ["ideas","Ideas y proyectos","ideas"],["dayMemories","Recuerdos del día","dayMemories"],
 ["packingLists","Checklist de maleta","packingLists"],["homeItems","Inventario de casa","homeItems"],
 ["conversationNotes","Memoria de conversaciones","conversationNotes"],["favorsLoans","Favores y préstamos","favorsLoans"],["places","Mapa de tu vida (lugares)","places"]
];
const PDF_FORBIDDEN_KEY158=/pass|clave|secret|token|pin|credential|photo|foto|image|adjunt|attach|dataurl|base64|lastdigits|documentnumber|numero|serial|imei|dni|nie|iban|cuenta|tarjeta|passport|pasaporte|ssn|seguridadsocial/i;
function pdfSectionLines158(items){
 const list=Array.isArray(items)?items:[];
 const lines=[];
 list.slice(0,500).forEach(item=>{
  if(!item||typeof item!=="object")return;
  const parts=[];
  Object.keys(item).forEach(k=>{
   if(k==="id"||k==="createdAt"||PDF_FORBIDDEN_KEY158.test(k))return;
   const v=item[k];
   if(typeof v==="string"&&v.trim())parts.push(v.trim().slice(0,300));
   else if(typeof v==="number"&&Number.isFinite(v))parts.push(String(v));
   else if(typeof v==="boolean")parts.push(v?"Sí":"No");
  });
  if(parts.length)lines.push(parts.join(" · "));
 });
 return lines;
}
function normalizeVoice158(text){
 return String(text||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .replace(/[¿?¡!.,;:]/g," ").replace(/\s+/g," ").trim();
}
function parseVoiceCommand158(text,moduleList){
 const raw=String(text||"").trim();
 const t=normalizeVoice158(raw);
 if(!t)return{type:"unknown",text:raw};
 let m=t.match(/^(?:anade|agrega|apunta|crea|nueva|nuevo)\s+(?:una\s+|un\s+)?tarea\s*:?\s*(.*)$/);
 if(m){const rawTitle=raw.replace(/^\S+\s+(?:una\s+|un\s+)?tarea\s*:?\s*/i,"").trim();
  return m[1]?{type:"add-task",title:rawTitle||m[1]}:{type:"open-form",form:"tasks"}}
 m=t.match(/^(?:busca|buscar)\s+(.+)$/);
 if(m)return{type:"search",term:m[1]};
 if(/^(modo\s+)?viaje$/.test(t)||t==="abre modo viaje")return{type:"open",id:"viaje158"};
 if(t==="resumen del mes"||t==="abre resumen del mes")return{type:"open",id:"resumen158"};
 if(t==="estudiar"||t==="modo estudio"||t==="sin distracciones")return{type:"action",action:"focus-study"};
 if(t==="copia de seguridad"||t==="haz una copia")return{type:"open",id:"settings"};
 if(t==="papelera"||t==="abre la papelera")return{type:"open",id:"trash"};
 m=t.match(/^(?:abre|abrir|ir a|ve a|muestra)\s+(?:el\s+|la\s+|los\s+|las\s+)?(.+)$/);
 const wanted=m?m[1]:t;
 const mods=Array.isArray(moduleList)?moduleList:[];
 const hit=mods.find(mod=>{
  const name=normalizeVoice158(mod.name);
  return wanted===name||wanted===normalizeVoice158(mod.id)||name.startsWith(wanted)&&wanted.length>=4;
 });
 if(hit)return{type:"open",id:hit.id};
 if(m)return{type:"unknown",text:raw};
 return{type:"unknown",text:raw};
}
function searchHistoryNormalize158(list){
 if(!Array.isArray(list))return[];
 const seen=new Set(),out=[];
 list.forEach(x=>{
  const term=String(x||"").trim().slice(0,80);
  const key=term.toLowerCase();
  if(term.length>=2&&!seen.has(key)){seen.add(key);out.push(term)}
 });
 return out.slice(0,20);
}
function searchHistoryAdd158(list,term){
 const clean=String(term||"").trim().slice(0,80);
 if(clean.length<2)return searchHistoryNormalize158(list);
 return searchHistoryNormalize158([clean,...searchHistoryNormalize158(list)]);
}
const TRASH_RETENTION_DAYS=30;
function trashDaysLeft158(deletedAt,todayKey){
 const days=daysBetweenKeys158(deletedAt,todayKey);
 if(days===null)return null;
 return TRASH_RETENTION_DAYS-days;
}
function trashExpiredIndexes158(trash,todayKey){
 const list=Array.isArray(trash)?trash:[],out=[];
 list.forEach((entry,i)=>{
  const left=trashDaysLeft158(entry&&entry.deletedAt,todayKey);
  if(left!==null&&left<0)out.push(i);
 });
 return out;
}
function monthSummary158(data,monthKey){
 const d=data&&typeof data==="object"?data:{};
 const month=/^\d{4}-\d{2}$/.test(String(monthKey||""))?monthKey:"";
 const inMonth=v=>month&&String(v||"").slice(0,7)===month;
 const tx=(Array.isArray(d.transactions)?d.transactions:[]).filter(x=>inMonth(x.date));
 const expense=tx.filter(x=>x.type==="Gasto").reduce((s,x)=>s+Number(x.amount||0),0);
 const income=tx.filter(x=>x.type==="Ingreso").reduce((s,x)=>s+Number(x.amount||0),0);
 let habitChecks=0;
 const checks=d.habitChecks&&typeof d.habitChecks==="object"?d.habitChecks:{};
 Object.values(checks).forEach(map=>{
  if(map&&typeof map==="object")Object.keys(map).forEach(day=>{if(map[day]&&inMonth(day))habitChecks++});
 });
 const focus=(d.settings&&Array.isArray(d.settings.focusLog158)?d.settings.focusLog158:[])
  .filter(x=>inMonth(x.date));
 const focusMinutes=focus.reduce((s,x)=>s+Math.max(0,Number(x.minutes||0)),0);
 const memories=(Array.isArray(d.dayMemories)?d.dayMemories:[]).filter(x=>inMonth(x.date)).length
  +(Array.isArray(d.memories)?d.memories:[]).filter(x=>inMonth(x.date)).length;
 const hasData=tx.length>0||habitChecks>0||focus.length>0||memories>0;
 return{month:month,expense:expense,income:income,transactions:tx.length,
  habitChecks:habitChecks,habitsTotal:Array.isArray(d.habits)?d.habits.length:0,
  focusMinutes:focusMinutes,focusSessions:focus.length,memories:memories,hasData:hasData};
}
function tripViewData158(data,todayKey){
 const d=data&&typeof data==="object"?data:{};
 const projects=(Array.isArray(d.projects)?d.projects:[])
  .filter(p=>/viaje/i.test(String(p.kind||""))||p.start||p.end)
  .slice().sort((a,b)=>String(a.start||"9999").localeCompare(String(b.start||"9999")));
 const trip=projects.find(p=>(!p.end||p.end>=todayKey)&&(!p.start||p.start<=todayKey))
  ||projects.find(p=>p.start&&p.start>=todayKey)||projects[projects.length-1]||null;
 if(!trip)return{trip:null,agenda:[],packing:[],documents:[],expenses:[],expenseTotal:0};
 const from=trip.start||"",to=trip.end||trip.start||"";
 const inRange=day=>{const k=String(day||"").slice(0,10);return k&&(!from||k>=from)&&(!to||k<=to)};
 const agenda=[...(Array.isArray(d.events)?d.events:[]).filter(x=>inRange(x.date)).map(x=>({kind:"Evento",title:x.title||"Evento",date:x.date,place:x.place||""})),
  ...(Array.isArray(d.tasks)?d.tasks:[]).filter(x=>inRange(x.date)).map(x=>({kind:"Tarea",title:x.title||"Tarea",date:x.date,place:""}))]
  .sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const packing=(Array.isArray(d.packingLists)?d.packingLists:[]).map(list=>{
  const items=Array.isArray(list.items)?list.items:[];
  return{title:list.title||"Maleta",done:items.filter(x=>x&&x.checked).length,total:items.length};
 });
 const documents=[...(Array.isArray(d.documents)?d.documents:[]).map(x=>({title:x.title||"Documento",expiry:x.expiryDate||""})),
  ...(Array.isArray(d.idDocuments)?d.idDocuments:[]).map(x=>({title:x.title||x.kind||"Documento importante",expiry:x.expiryDate||x.expiry||""}))];
 const expenses=(Array.isArray(d.transactions)?d.transactions:[])
  .filter(x=>x.type==="Gasto"&&(inRange(x.date)||/viaje/i.test(String(x.category||""))));
 return{trip:trip,agenda:agenda,packing:packing,documents:documents,expenses:expenses,
  expenseTotal:expenses.reduce((s,x)=>s+Number(x.amount||0),0)};
}
function focusTimerLabel158(totalSeconds){
 const s=Math.max(0,Math.floor(Number(totalSeconds)||0));
 const mm=String(Math.floor(s/60)).padStart(2,"0"),ss=String(s%60).padStart(2,"0");
 return mm+":"+ss;
}
function faceIdSupport158(env){
 const e=env&&typeof env==="object"?env:{};
 if(!e.isSecureContext)return{ok:false,reason:"contexto no seguro"};
 if(!e.hasPublicKeyCredential||!e.hasCredentials)return{ok:false,reason:"WebAuthn no disponible en este navegador"};
 return{ok:true,reason:""};
}
/* MEJORAS158-END */

function weeklyBackupCard158(){
 const hasData=globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.hasUserData(data):true;
 const st=weeklyBackupDue(data.settings.lastBackupAt,today(),hasData,data.settings.backupReminderDays);
 if(!st.show)return"";
 const text=st.reason==="never"
  ?"Todavía no has confirmado ninguna copia cifrada. Haz una y guárdala en Archivos: no se sube a ningún sitio."
  :"Han pasado "+st.days+" días desde tu última copia cifrada confirmada (recordatorio semanal). Haz una nueva y guárdala en Archivos: no se sube a ningún sitio.";
 return '<section class="card expiry-alert"><div class="section-head"><div><h3>💾 Copia de seguridad semanal</h3><p>'+esc(text)+'</p></div></div><div class="toolbar"><button type="button" class="btn primary" data-go="settings">Crear copia cifrada</button></div></section>';
}
function monthSummaryCard158(){
 const s=monthSummary158(data,today().slice(0,7));
 const body=s.hasData
  ?'<div class="stats-grid">'+stat("Gastos del mes",money(s.expense),"💶")+stat("Hábitos marcados",String(s.habitChecks),"✅")+stat("Estudio sin distracciones",s.focusMinutes+" min","🎯")+stat("Recuerdos",String(s.memories),"📸")+'</div>'
  :'<p class="muted">Sin datos este mes todavía: cuando registres gastos, hábitos, estudio o recuerdos, aquí verás tu resumen. No se inventa ningún cero.</p>';
 return '<section class="card"><div class="section-head"><div><h3>📅 Resumen del mes</h3><p>Solo tus datos locales reales de este mes</p></div><button type="button" class="btn secondary" data-go="resumen158">Ver resumen</button></div>'+body+'</section>';
}
function resumenMesPage158(){
 const s=monthSummary158(data,today().slice(0,7));
 const rows=s.hasData
  ?'<div class="stats-grid">'+stat("Gastos",money(s.expense),"💶")+stat("Ingresos",money(s.income),"💰")+stat("Movimientos",String(s.transactions),"🧾")+stat("Hábitos marcados",s.habitChecks+" ("+s.habitsTotal+" hábitos)","✅")+stat("Estudio concentrado",s.focusMinutes+" min en "+s.focusSessions+" sesiones","🎯")+stat("Recuerdos del mes",String(s.memories),"📸")+'</div><p class="muted">El estudio cuenta las sesiones del modo sin distracciones registradas en este dispositivo. Todo se calcula en tu iPhone con tus datos locales cifrados.</p>'
  :empty("Sin datos este mes todavía. Registra gastos, hábitos, una sesión de estudio sin distracciones o un recuerdo y vuelve aquí.");
 return heading("Resumen del mes","Gastos, hábitos, estudio y recuerdos de este mes, solo con tus datos locales")+ '<section class="card">'+rows+'</section>';
}
function viajePage158(){
 const v=tripViewData158(data,today());
 if(!v.trip)return heading("Modo viaje","Tu viaje en una sola vista: agenda, maleta, documentos y gastos")
  +'<section class="card">'+empty("Todavía no tienes ningún viaje creado. Crea uno en Viajes y proyectos y aquí lo verás todo junto.")
  +'<div class="toolbar"><button type="button" class="btn primary" data-go="projects">Crear un viaje</button></div></section>';
 const t=v.trip;
 const agenda=v.agenda.length?v.agenda.map(x=>'<article class="item"><div class="item-main"><b>'+esc(x.title)+'</b><small>'+esc(x.kind)+" · "+esc(dateText(x.date))+(x.place?" · "+esc(x.place):"")+'</small></div></article>').join(""):empty("Sin eventos ni tareas en las fechas del viaje.");
 const packing=v.packing.length?v.packing.map(p=>'<article class="item"><div class="item-main"><b>🧳 '+esc(p.title)+'</b><small>'+p.done+" de "+p.total+" en la maleta"+'</small></div><div class="item-controls"><button type="button" class="item-action" data-go="packing">Abrir</button></div></article>').join(""):empty("Sin checklist de maleta todavía.");
 const docs=v.documents.length?v.documents.map(x=>'<article class="item"><div class="item-main"><b>🪪 '+esc(x.title)+'</b><small>'+(x.expiry?"Caduca: "+esc(dateText(x.expiry)):"Sin caducidad registrada")+'</small></div></article>').join(""):empty("Sin documentos registrados. Los números completos nunca se guardan ni se enseñan aquí.");
 const gastos=v.expenses.length?'<p class="pin-status"><b>Total gastos del viaje: '+esc(money(v.expenseTotal))+'</b></p>'+v.expenses.slice(0,30).map(x=>'<article class="item"><div class="item-main"><b>'+esc(x.title||"Gasto")+'</b><small>'+esc(dateText(x.date))+" · "+esc(money(Number(x.amount||0)))+'</small></div></article>').join(""):empty("Sin gastos del viaje registrados todavía.");
 return heading("✈️ Modo viaje",esc(t.title||"Tu viaje")+" · "+esc(dateText(t.start))+" — "+esc(dateText(t.end)))
  +'<section class="card"><h3>📅 Agenda del viaje</h3><div class="list">'+agenda+'</div></section>'
  +'<section class="card" style="margin-top:16px"><h3>🧳 Maleta</h3><div class="list">'+packing+'</div></section>'
  +'<section class="card" style="margin-top:16px"><h3>🪪 Documentos</h3><div class="list">'+docs+'</div><p class="muted">Solo nombres y caducidades; nunca números completos.</p></section>'
  +'<section class="card" style="margin-top:16px"><h3>💶 Gastos del viaje</h3>'+gastos+'</section>';
}
async function exportSectionPdf158(key){
 const def=PDF_SECTIONS158.find(x=>x[0]===key);
 if(!def){toast("Ese apartado no se puede exportar en PDF. La Bóveda y las contraseñas nunca se exportan.");return}
 const items=records(def[2]);
 if(!items.length){toast("«"+def[1]+"» no tiene registros: no se genera un PDF vacío.");return}
 const lines=pdfSectionLines158(items);
 if(!lines.length){toast("No hay datos exportables en «"+def[1]+"».");return}
 try{
  const ok=await downloadTextPdf("Mi Todo · "+def[1],
   [{heading:def[1]+" ("+lines.length+" registros)",lines:lines},
    {heading:"Aviso",lines:["PDF generado en tu dispositivo, sin cifrar. Guárdalo en Archivos y compártelo solo con quien tú decidas. En iPhone, Mi Todo no puede guardar archivos en Archivos sin que tú lo confirmes en la hoja de compartir. La Bóveda y las contraseñas nunca se incluyen."]}],
   "mi-todo-"+def[0]+".pdf","el PDF de "+def[1]);
  if(ok)toast("PDF de «"+def[1]+"» generado en tu dispositivo.");
 }catch(error){toast("No se pudo generar el PDF: "+(error&&error.message||"error desconocido")+".")}
}
let focus158=null;
function closeFocusStudy158(logSession){
 if(!focus158)return;
 const elapsed=Math.floor(focus158.activeSeconds||0);
 const note=document.getElementById("focusNote158");
 const tema=document.getElementById("focusTema158");
 if(note)data.settings.focusNote158=note.value.slice(0,4000);
 if(logSession&&elapsed>=60){
  const log=Array.isArray(data.settings.focusLog158)?data.settings.focusLog158:[];
  log.push({date:today(),minutes:Math.round(elapsed/60),tema:tema?tema.value.slice(0,80):""});
  data.settings.focusLog158=log.slice(-365);
 }
 clearInterval(focus158.timer);
 focus158.overlay.remove();
 focus158=null;
 save().then(ok=>{if(!ok)toast("La sesión terminó, pero no se pudo guardar la nota de estudio.")});
 render();
 toast(logSession&&elapsed>=60?"Sesión registrada. Buen trabajo.":"Modo sin distracciones cerrado.");
}
function openFocusStudy158(){
 if(focus158)return;
 const overlay=document.createElement("div");
 overlay.className="focus158-overlay";
 overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");
 overlay.setAttribute("aria-label","Modo sin distracciones para estudiar");
 overlay.innerHTML='<div class="focus158-card"><p class="eyebrow">🎯 SIN DISTRACCIONES</p>'
  +'<h2>Estudiar en calma</h2><p class="muted">Pantalla limpia: sin avisos ni bloques de Inicio hasta que salgas. La nota se guarda cifrada en este dispositivo.</p>'
  +'<div class="focus158-timer" id="focusTimer158" aria-live="off">25:00</div>'
  +'<div class="toolbar focus158-tools"><button type="button" class="btn secondary" data-focus-min="25">25 min</button><button type="button" class="btn secondary" data-focus-min="50">50 min</button><button type="button" class="btn primary" id="focusToggle158">Empezar</button></div>'
  +'<label class="field"><span>Tema que estudias</span><input id="focusTema158" type="text" maxlength="80" placeholder="Ej.: Tema 12" autocomplete="off"></label>'
  +'<label class="field"><span>Preguntas y notas de la sesión</span><textarea id="focusNote158" rows="6" maxlength="4000" placeholder="Escribe tus preguntas de repaso…">'+esc(data.settings.focusNote158||"")+'</textarea></label>'
  +'<div class="toolbar"><button type="button" class="btn secondary" id="focusQuiz158">Ir a preguntas de Oposiciones</button><button type="button" class="btn primary" id="focusExit158">Salir del modo sin distracciones</button></div></div>';
 document.body.appendChild(overlay);
 let remaining=25*60,running=false;
 const label=overlay.querySelector("#focusTimer158");
 const toggle=overlay.querySelector("#focusToggle158");
 const tick=()=>{label.textContent=focusTimerLabel158(remaining)};
 focus158={overlay:overlay,startedAt:Date.now(),activeSeconds:0,timer:setInterval(()=>{
  if(!running)return;
  focus158.activeSeconds=(focus158.activeSeconds||0)+1;
  remaining=Math.max(0,remaining-1);tick();
  if(remaining===0){running=false;toggle.textContent="Empezar de nuevo";toast("⏰ Tiempo cumplido. Descansa un poco.");if(data.settings.vibrationEnabled&&navigator.vibrate)navigator.vibrate(200)}
 },1000)};
 overlay.querySelectorAll("[data-focus-min]").forEach(btn=>btn.addEventListener("click",()=>{
  remaining=Number(btn.dataset.focusMin)*60;running=false;toggle.textContent="Empezar";tick();
 }));
 toggle.addEventListener("click",()=>{
  if(remaining===0)remaining=25*60;
  running=!running;toggle.textContent=running?"Pausar":"Seguir";tick();
 });
 overlay.querySelector("#focusExit158").addEventListener("click",()=>closeFocusStudy158(true));
 overlay.querySelector("#focusQuiz158").addEventListener("click",async()=>{
  closeFocusStudy158(true);await setActive("oposiciones");
 });
 tick();
}
async function runVoiceCommand158(text){
 const cmd=parseVoiceCommand158(text,modules);
 if(cmd.type==="add-task"){
  const title=cmd.title.charAt(0).toUpperCase()+cmd.title.slice(1);
  records("tasks").push({id:(crypto.randomUUID?crypto.randomUUID():String(Date.now())),createdAt:new Date().toISOString(),title:title,date:"",priority:"Normal",category:"Personal",done:false});
  if(!await save()){toast("No se pudo guardar la tarea.");return}
  render();toast("Tarea añadida: "+title);return;
 }
 if(cmd.type==="open-form"){openForm(cmd.form);return}
 if(cmd.type==="search"){searchTerm=cmd.term;await setActive("search");recordSearchTerm158(cmd.term);return}
 if(cmd.type==="action"&&cmd.action==="focus-study"){openFocusStudy158();return}
 if(cmd.type==="open"){await setActive(cmd.id);return}
 toast("No he entendido «"+String(text||"").slice(0,60)+"». Prueba: «añade tarea comprar pan», «abre medicinas» o «busca cumpleaños».");
}
function openVoiceShortcuts158(){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 const overlay=document.createElement("div");
 overlay.className="confirm-dialog";
 overlay.innerHTML='<section class="confirm-dialog-card" role="dialog" aria-modal="true" aria-labelledby="voice158Title">'
  +'<h2 id="voice158Title">🎤 Atajos de voz</h2>'
  +'<p>Comandos: «añade tarea …», «abre medicinas», «busca …», «modo viaje», «resumen del mes», «estudiar», «copia de seguridad», «papelera».</p>'
  +'<p class="muted">⚠️ Privacidad: si usas el micrófono, el reconocimiento de voz lo hace el sistema/navegador y el audio podría procesarse fuera de la app. Mi Todo no guarda el audio. Sin voz, escribe el comando aquí abajo: hace lo mismo.</p>'
  +(SR?'':'<p class="muted">En este navegador (Safari de iPhone) el reconocimiento de voz no está disponible y no se finge: usa el cuadro de texto.</p>')
  +'<label class="field"><span>Comando escrito (alternativa sin voz)</span><input id="voiceText158" type="text" maxlength="120" placeholder="Ej.: abre medicinas" autocomplete="off"></label>'
  +'<div class="confirm-dialog-actions">'
  +(SR?'<button type="button" class="btn secondary" id="voiceMic158">🎤 Hablar</button>':"")
  +'<button type="button" class="btn secondary" id="voiceCancel158">Cancelar</button>'
  +'<button type="button" class="btn primary" id="voiceRun158">Ejecutar</button></div></section>';
 document.body.appendChild(overlay);
 const close=()=>overlay.remove();
 overlay.querySelector("#voiceCancel158").addEventListener("click",close);
 overlay.querySelector("#voiceRun158").addEventListener("click",async()=>{
  const value=overlay.querySelector("#voiceText158").value;close();await runVoiceCommand158(value);
 });
 const mic=overlay.querySelector("#voiceMic158");
 if(mic)mic.addEventListener("click",()=>{
  try{
   const rec=new SR();rec.lang="es-ES";rec.interimResults=false;rec.maxAlternatives=1;
   mic.textContent="● Escuchando…";mic.disabled=true;
   rec.onresult=async event=>{
    const said=event.results&&event.results[0]&&event.results[0][0]?event.results[0][0].transcript:"";
    close();await runVoiceCommand158(said);
   };
   rec.onerror=()=>{mic.disabled=false;mic.textContent="🎤 Hablar";toast("No se pudo escuchar. Comprueba el permiso de micrófono o escribe el comando.")};
   rec.onend=()=>{if(mic.isConnected){mic.disabled=false;mic.textContent="🎤 Hablar"}};
   rec.start();
  }catch(error){toast("No se pudo iniciar el reconocimiento de voz. Escribe el comando.")}
 });
 overlay.querySelector("#voiceText158").focus();
}
let searchHistoryTimer158=null;let globalSearchTimer160=null;
function recordSearchTerm158(term){
 const clean=String(term||"").trim();
 if(clean.length<2)return;
 clearTimeout(searchHistoryTimer158);
 searchHistoryTimer158=setTimeout(async()=>{
  const before=searchHistoryNormalize158(data.settings.searchHistory);
  const after=searchHistoryAdd158(before,clean);
  if(JSON.stringify(before)===JSON.stringify(after))return;
  data.settings.searchHistory=after;
  if(!await save())toast("No se pudo guardar el historial de búsqueda.");
 },900);
}
function searchHistoryHtml158(){
 const history=searchHistoryNormalize158(data.settings.searchHistory);
 const recent=(Array.isArray(data.settings.recentModules)?data.settings.recentModules:[])
  .map(id=>modules.find(m=>m.id===id)).filter(Boolean).slice(0,6);
 if(!history.length&&!recent.length)return"";
 return '<section class="card"><div class="section-head"><div><h3>🕘 Historial y recientes</h3><p>Guardado cifrado en este dispositivo; bórralo cuando quieras</p></div>'
  +(history.length?'<button type="button" class="btn secondary" data-action="clear-search-history">Borrar historial</button>':"")
  +'</div>'
  +(history.length?'<div class="recent-row">'+history.map(term=>'<button type="button" class="recent-chip" data-search-term="'+esc(term)+'">🔎 '+esc(term)+'</button>').join("")+'</div>':"")
  +(recent.length?'<p class="muted" style="margin-top:10px">Apartados recientes:</p><div class="recent-row">'+recent.map(m=>'<button type="button" class="recent-chip" data-go="'+m.id+'"><span aria-hidden="true">'+moduleIcon(m)+'</span>'+esc(BOTTOM_NAV_LABELS[m.id]||m.name)+'</button>').join("")+'</div>':"")
  +'</section>';
}
async function purgeExpiredTrash158(){
 const indexes=trashExpiredIndexes158(data.trash,today());
 if(!indexes.length)return 0;
 let removed=0,failed=0;
 for(const index of indexes.slice().sort((a,b)=>b-a)){
  try{await purgeTrashEntry(index);removed++}catch(error){failed++;console.warn("Papelera caducada:",error)}
 }
 if(removed)toast("🗑️ Papelera: "+removed+" "+plural(removed,"elemento caducado eliminado","elementos caducados eliminados")+" definitivamente (más de 30 días).");
 if(failed)toast("No se pudieron eliminar "+failed+" elementos caducados de la papelera; siguen ahí para que lo veas.");
 return removed;
}
function b64u158(buffer){
 const bytes=new Uint8Array(buffer);let s="";
 bytes.forEach(b=>{s+=String.fromCharCode(b)});
 return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function unb64u158(text){
 const s=String(text||"").replace(/-/g,"+").replace(/_/g,"/");
 const bin=atob(s+"=".repeat((4-s.length%4)%4));
 return Uint8Array.from(bin,c=>c.charCodeAt(0));
}
function faceIdEnv158(){
 return{isSecureContext:!!window.isSecureContext,
  hasPublicKeyCredential:typeof window.PublicKeyCredential!=="undefined",
  hasCredentials:!!(navigator.credentials&&navigator.credentials.create&&navigator.credentials.get)};
}
async function registerFaceId158(){
 const support=faceIdSupport158(faceIdEnv158());
 if(!support.ok){toast("Face ID no está disponible aquí: "+support.reason+". Tu contraseña maestra sigue funcionando como siempre.");return}
 try{
  if(window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable){
   const available=await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
   if(!available){toast("Este dispositivo no ofrece autenticador biométrico para la web (Face ID/Touch ID). No se finge: usa PIN o contraseña maestra.");return}
  }
  const userId=crypto.getRandomValues(new Uint8Array(16));
  const credential=await navigator.credentials.create({publicKey:{
   challenge:crypto.getRandomValues(new Uint8Array(32)),
   rp:{name:"Mi Todo",id:location.hostname},
   user:{id:userId,name:"mi-todo",displayName:"Mi Todo"},
   pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
   authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required",residentKey:"preferred"},
   timeout:60000,attestation:"none"
  }});
  if(!credential||!credential.rawId)throw new Error("el sistema no devolvió ninguna credencial");
  const prevId=data.settings.faceIdCredentialId,prevUser=data.settings.faceIdUserHandle;
  data.settings.faceIdCredentialId=b64u158(credential.rawId);
  data.settings.faceIdUserHandle=b64u158(userId.buffer);
  if(!await save()){
   data.settings.faceIdCredentialId=prevId;data.settings.faceIdUserHandle=prevUser;
   toast("Face ID se creó en el sistema pero no se pudo guardar en la app; no queda activado.");return;
  }
  render();toast("Face ID activado para desbloquear la sesión. La contraseña maestra sigue siendo tu llave principal.");
 }catch(error){
  toast("No se pudo activar Face ID: "+(error&&error.name==="NotAllowedError"?"cancelado o no permitido en este contexto (la PWA de iOS puede limitarlo)":(error&&error.message||"error desconocido"))+". No pasa nada: PIN y contraseña maestra siguen disponibles.");
 }
}
async function unlockWithFaceId158(){
 const support=faceIdSupport158(faceIdEnv158());
 if(!support.ok||!data.settings.faceIdCredentialId)throw new Error("Face ID no está disponible en este contexto.");
 const assertion=await navigator.credentials.get({publicKey:{
  challenge:crypto.getRandomValues(new Uint8Array(32)),
  rpId:location.hostname,
  allowCredentials:[{type:"public-key",id:unb64u158(data.settings.faceIdCredentialId)}],
  userVerification:"required",timeout:60000
 }});
 if(!assertion)throw new Error("el sistema no confirmó tu identidad");
 const handle=assertion.response&&assertion.response.userHandle;
 if(handle&&data.settings.faceIdUserHandle&&b64u158(handle)!==data.settings.faceIdUserHandle)throw new Error("la credencial no es la de esta app");
 return true;
}
function funciones158Panel(){
 const support=faceIdSupport158(faceIdEnv158());
 const faceOn=!!data.settings.faceIdCredentialId;
 const trashCount=records("trash").length;
 const hasData=globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.hasUserData(data):true;
 const backup=weeklyBackupDue(data.settings.lastBackupAt,today(),hasData,data.settings.backupReminderDays);
 return '<section class="card"><h3>🧰 Funciones nuevas</h3>'
  +'<p class="muted">💾 Copia semanal: '+(backup.show?"toca hacer una copia cifrada (más de 7 días o ninguna confirmada).":"al día; te avisaré en Inicio si pasan más de 7 días sin copia confirmada.")+' La fecha se registra al confirmar la copia y nada se sube a ningún sitio.</p>'
  +'<div class="field"><label for="pdfSection158">📄 Exportar un apartado en PDF (en claro, generado en tu dispositivo)</label>'
  +'<select id="pdfSection158">'+PDF_SECTIONS158.map(x=>'<option value="'+x[0]+'">'+esc(x[1])+"</option>").join("")+'</select></div>'
  +'<p class="muted">El PDF sale sin cifrar: guárdalo en Archivos desde la hoja de compartir (iOS pide tu confirmación; la app no puede guardarlo sola). La Bóveda, las contraseñas y los documentos importantes nunca se exportan.</p>'
  +'<div class="toolbar"><button type="button" class="btn primary" data-action="export-section-pdf">Generar PDF del apartado</button></div>'
  +'<div class="toolbar" style="margin-top:12px">'
  +'<button type="button" class="btn secondary" data-action="focus-study">🎯 Estudiar sin distracciones</button>'
  +'<button type="button" class="btn secondary" data-action="voice-shortcuts">🎤 Atajos de voz</button>'
  +'<button type="button" class="btn secondary" data-go="viaje158">✈️ Modo viaje</button>'
  +'<button type="button" class="btn secondary" data-go="resumen158">📅 Resumen del mes</button>'
  +'<button type="button" class="btn secondary" data-action="trash">🗑️ Papelera ('+trashCount+') · 30 días</button></div>'
  +'<h3 style="margin-top:18px">😀 Face ID</h3>'
  +'<p class="muted">'+(faceOn
    ?"Activado para desbloquear la sesión tras el bloqueo por inactividad. Al abrir la app desde cero sigue haciendo falta tu contraseña maestra: Face ID en la web no puede descifrar tus datos sin servidor, y no se finge lo contrario. Nunca te quedarás fuera: la contraseña maestra siempre funciona."
    :support.ok
     ?"Puedes activar Face ID (WebAuthn del sistema) para desbloquear la sesión tras el bloqueo por inactividad. Al abrir la app desde cero seguirá haciendo falta tu contraseña maestra, que siempre funcionará como alternativa."
     :"En este contexto no está disponible ("+esc(support.reason)+"), así que no se finge: usa PIN rápido o tu contraseña maestra, que siempre funciona.")
  +'</p><div class="toolbar">'
  +(faceOn?'<button type="button" class="btn secondary" data-action="faceid-remove">Desactivar Face ID</button>'
          :'<button type="button" class="btn primary" data-action="faceid-register">Activar Face ID</button>')
  +'</div></section>';
}

function moduleIcon(m){return iconForModule(m,moduleIconsNormalize(data.settings.moduleIcons,null))}
function themeIsDark(){if(normalizeColorTheme(data.settings.colorTheme)==="oscuro-total")return true;const t=data.settings.theme||"auto";if(t==="dark")return true;if(t==="light")return false;if(t==="noche-auto"){const now=new Date();return isNightAt(now.getHours()*60+now.getMinutes(),data.settings.nightStart,data.settings.nightEnd)}return !!(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches)}
function applyTheme(){const theme=normalizeColorTheme(data.settings.colorTheme);document.body.dataset.colorTheme=theme;document.documentElement.dataset.colorTheme=theme;document.body.classList.toggle("dark",themeIsDark());const meta=document.querySelector('meta[name="theme-color"]');if(meta&&window.getComputedStyle){const bg=getComputedStyle(document.body).getPropertyValue("--bg").trim();if(bg)meta.setAttribute("content",bg)}}
function applyAnimations(){const reduced=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);document.documentElement.dataset.animations=animationsAllowed(data.settings.animationsEnabled,reduced)?"on":"off"}
function applyStyleSettings(){applyTheme();applyAnimations();applyTextSize()}
let completeSoundCtx=null;
function playCompleteSound(){if(data.settings.soundsEnabled!==true)return false;try{const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return false;completeSoundCtx=completeSoundCtx||new Ctx();if(completeSoundCtx.state==="suspended")completeSoundCtx.resume();const t0=completeSoundCtx.currentTime;[660,880].forEach((freq,i)=>{const osc=completeSoundCtx.createOscillator(),gain=completeSoundCtx.createGain();osc.type="sine";osc.frequency.value=freq;gain.gain.setValueAtTime(0.0001,t0+i*0.09);gain.gain.exponentialRampToValueAtTime(0.045,t0+i*0.09+0.02);gain.gain.exponentialRampToValueAtTime(0.0001,t0+i*0.09+0.22);osc.connect(gain).connect(completeSoundCtx.destination);osc.start(t0+i*0.09);osc.stop(t0+i*0.09+0.25)});return true}catch(error){console.warn("Sonido de tarea completada no disponible:",error);return false}}
let lastVibrationAt=0;
function vibrateCorrect(){if(data.settings.vibrationEnabled===false||!vibrationSupported(navigator))return false;const now=Date.now();if(now-lastVibrationAt<900)return false;lastVibrationAt=now;try{return navigator.vibrate(35)}catch(error){return false}}
let iconPickerModuleId="calendar";
function styleSettingsPanel(){
 const scale=textScaleNormalize(data.settings.textScale,data.settings.textSize);
 const colorTheme=normalizeColorTheme(data.settings.colorTheme);
 const themeMode=["auto","light","dark","noche-auto"].includes(data.settings.theme)?data.settings.theme:"auto";
 const icons=moduleIconsNormalize(data.settings.moduleIcons,modules.map(m=>m.id));
 const pickerMod=modules.find(m=>m.id===iconPickerModuleId)||modules[1];
 const vibOk=vibrationSupported(navigator);
 const toggle=(key,label,desc,checked)=>'<label class="home-block-toggle style-toggle"><input type="checkbox" data-style-toggle="'+key+'" '+(checked?"checked":"")+'><span><b>'+label+'</b><small class="muted" style="display:block">'+desc+'</small></span></label>';
 return '<section class="card style-settings-card"><h3>🎨 Estilo y accesibilidad</h3><p class="muted">Temas, letra, iconos, animaciones, sonidos, vibración y gestos. Todo se guarda cifrado en este dispositivo.</p>'
 +'<div class="form-grid"><div class="field"><label for="colorThemeSelect">Tema de colores</label><select id="colorThemeSelect">'+COLOR_THEMES.map(t=>'<option value="'+t[0]+'" '+(colorTheme===t[0]?"selected":"")+'>'+t[1]+'</option>').join("")+'</select><small class="muted">«Oscuro total» es siempre oscuro. Los demás combinan con claro/oscuro y con tu color principal.</small></div>'
 +'<div class="field"><label for="themeModeSelect">Claro / oscuro</label><select id="themeModeSelect"><option value="auto" '+(themeMode==="auto"?"selected":"")+'>Según el sistema (como el iPhone)</option><option value="light" '+(themeMode==="light"?"selected":"")+'>Claro (manual)</option><option value="dark" '+(themeMode==="dark"?"selected":"")+'>Oscuro (manual)</option><option value="noche-auto" '+(themeMode==="noche-auto"?"selected":"")+'>🌙 Noche automática según la hora</option></select><small class="muted">El manual siempre manda: elige Claro u Oscuro cuando quieras.</small></div>'
 +'<div class="field"><label for="nightStartInput">La noche empieza a las</label><input id="nightStartInput" type="time" value="'+esc(parseTimeToMinutes(data.settings.nightStart,1320)>=0&&/^([01]\d|2[0-3]):[0-5]\d$/.test(data.settings.nightStart||"")?data.settings.nightStart:"22:00")+'"></div>'
 +'<div class="field"><label for="nightEndInput">La noche termina a las</label><input id="nightEndInput" type="time" value="'+esc(/^([01]\d|2[0-3]):[0-5]\d$/.test(data.settings.nightEnd||"")?data.settings.nightEnd:"07:00")+'"></div></div>'
 +'<div class="field"><label for="textSizeSelect">Tamaño del texto (letra fina)</label><select id="textSizeSelect">'+TEXT_SCALES.map(v=>'<option value="'+v+'" '+(scale===v?"selected":"")+'>'+v+' %'+(v===100?" · Normal":v===120?" · Grande":"")+'</option>').join("")+'</select><small class="muted">Nunca baja del 100 %, así ningún texto queda por debajo de 11 px; los campos de escritura se mantienen a 16 px o más para que Safari no haga zoom. En Inicio tienes «🔠 Letra grande» de un toque.</small></div>'
 +'<div class="style-toggles">'
 +toggle("animationsEnabled","Animaciones suaves","Al cambiar de pantalla. Si tu iPhone pide reducir movimiento, se respetará siempre.",data.settings.animationsEnabled!==false)
 +toggle("soundsEnabled","Sonidos suaves al completar","Un tono breve generado en el dispositivo al completar tareas y hábitos, sin archivos externos. Vienen apagados.",data.settings.soundsEnabled===true)
 +toggle("vibrationEnabled","Vibración al acertar","En juegos y quiz, si el dispositivo lo permite. "+(vibOk?"Este dispositivo anuncia vibración.":"⚠️ En iPhone con Safari la vibración web no está disponible (navigator.vibrate no existe): el ajuste queda guardado, pero no vibrará; no se finge."),data.settings.vibrationEnabled!==false)
 +toggle("gesturesEnabled","Gestos","Deslizar desde el borde izquierdo para volver y tocar dos veces en una zona libre para añadir. Siempre hay botón alternativo (← Volver y ＋).",data.settings.gesturesEnabled!==false)
 +'</div>'
 +'<h4>Iconos de apartados</h4><p class="muted">Elige un apartado y toca un icono. Se ve en Módulos, Inicio, favoritos y la barra inferior.</p>'
 +'<div class="field"><label for="iconModuleSelect">Apartado</label><select id="iconModuleSelect">'+modules.map(m=>'<option value="'+m.id+'" '+(pickerMod.id===m.id?"selected":"")+'>'+esc(moduleIcon(m)+" "+m.name)+'</option>').join("")+'</select></div>'
 +'<p class="muted">Icono actual de «'+esc(pickerMod.name)+'»: <b>'+esc(moduleIcon(pickerMod))+'</b>'+(icons[pickerMod.id]?" (elegido por ti)":" (el de siempre)")+'</p>'
 +'<div class="icon-picker-grid" role="group" aria-label="Elegir icono para '+esc(pickerMod.name)+'">'+MODULE_ICON_SET.map(icon=>'<button type="button" class="icon-picker-btn" data-icon-choice="'+icon+'" aria-pressed="'+(moduleIcon(pickerMod)===icon)+'" aria-label="Usar '+icon+' en '+esc(pickerMod.name)+'">'+icon+'</button>').join("")+'</div>'
 +'<div class="toolbar" style="margin-top:12px"><button type="button" class="btn secondary" data-action="reset-module-icon">Restablecer este icono</button><button type="button" class="btn secondary" data-action="reset-all-module-icons">Restablecer todos los iconos</button></div>'
 +'</section>';
}
async function saveStyleChange(previous,apply,successMsg,failMsg){apply();if(!await save()){previous();applyStyleSettings();render();toast(failMsg);return false}if(successMsg)toast(successMsg);return true}
let style157SetupDone=false;
function setupStyle157(){
 if(style157SetupDone)return;style157SetupDone=true;
 setInterval(()=>{if(data.settings.theme==="noche-auto"||normalizeColorTheme(data.settings.colorTheme)==="oscuro-total")applyTheme()},60000);
 const view=document.getElementById("view");
 if(view&&window.MutationObserver){
  const observer=new MutationObserver(mutations=>{
   if(data.settings.vibrationEnabled===false||!vibrationSupported(navigator))return;
   for(const mu of mutations){
    for(const node of mu.addedNodes||[]){
     const text=node.textContent||"";
     const cls=node.classList&&(node.classList.contains("rosco-acierto")||node.classList.contains("memoria-hecha"));
     if(cls||text.includes("¡Correcto")||text.includes("¡Bien!")){vibrateCorrect();return}
    }
   }
  });
  observer.observe(view,{childList:true,subtree:true});
 }
 let touchStart=null,lastTap=null;
 const modalOpen=()=>{const modal=document.getElementById("modal");return !!(modal&&!modal.hidden)||!dataKey};
 const interactive=target=>!!(target&&target.closest&&target.closest("button,a,input,select,textarea,label,summary,[data-go],[data-action],[contenteditable]"));
 document.addEventListener("touchstart",e=>{const t=e.changedTouches&&e.changedTouches[0];if(t)touchStart={x:t.clientX,y:t.clientY,at:Date.now(),target:e.target}},{passive:true});
 document.addEventListener("touchend",e=>{
  const t=e.changedTouches&&e.changedTouches[0];if(!t||!touchStart)return;
  const start=touchStart;touchStart=null;
  if(data.settings.gesturesEnabled===false)return;
  if(swipeBackDecision({enabled:true,modalOpen:modalOpen(),active,startX:start.x,startY:start.y,endX:t.clientX,endY:t.clientY,durationMs:Date.now()-start.at})){lastTap=null;goBack();return}
  const moved=Math.hypot(t.clientX-start.x,t.clientY-start.y);
  if(moved>12||Date.now()-start.at>400)return;
  const now=Date.now(),isInteractive=interactive(start.target);
  if(lastTap&&doubleTapDecision({enabled:true,modalOpen:modalOpen(),interactive:isInteractive,gapMs:now-lastTap.at,distance:Math.hypot(t.clientX-lastTap.x,t.clientY-lastTap.y)})){
   lastTap=null;
   const panel=document.getElementById("globalQuickAdd");if(panel){panel.hidden=false;toast("Crear rápidamente: elige qué añadir. También está el botón ＋ de arriba.")}
   return;
  }
  lastTap={at:now,x:t.clientX,y:t.clientY};
 },{passive:true});
 document.addEventListener("dblclick",e=>{
  if(data.settings.gesturesEnabled===false||modalOpen()||interactive(e.target))return;
  const panel=document.getElementById("globalQuickAdd");if(panel){panel.hidden=false;toast("Crear rápidamente: elige qué añadir. También está el botón ＋ de arriba.")}
 });
 document.addEventListener("change",async e=>{
  if(e.target?.id==="colorThemeSelect"){const prev=data.settings.colorTheme,next=normalizeColorTheme(e.target.value);data.settings.colorTheme=next;await saveStyleChange(()=>{data.settings.colorTheme=prev},applyTheme,"Tema de colores actualizado.","No se pudo guardar el tema de colores.");return}
  if(e.target?.id==="themeModeSelect"){const prev=data.settings.theme,next=["auto","light","dark","noche-auto"].includes(e.target.value)?e.target.value:"auto";data.settings.theme=next;await saveStyleChange(()=>{data.settings.theme=prev},applyTheme,next==="noche-auto"?"Modo noche automática activado según tus horas.":"Modo claro/oscuro actualizado.","No se pudo guardar el modo claro/oscuro.");return}
  if(e.target?.id==="nightStartInput"||e.target?.id==="nightEndInput"){
   const key=e.target.id==="nightStartInput"?"nightStart":"nightEnd",prev=data.settings[key];
   if(parseTimeToMinutes(e.target.value,null)===null){toast("Hora no válida: usa el formato HH:MM.");render();return}
   data.settings[key]=e.target.value;
   await saveStyleChange(()=>{data.settings[key]=prev},applyTheme,"Horario de noche actualizado.","No se pudo guardar el horario de noche.");return;
  }
  if(e.target?.id==="iconModuleSelect"){iconPickerModuleId=e.target.value;render();return}
  const toggleEl=e.target?.closest?e.target.closest("[data-style-toggle]"):null;
  if(toggleEl){
   const key=toggleEl.dataset.styleToggle,prev=data.settings[key];data.settings[key]=toggleEl.checked;
   const ok=await saveStyleChange(()=>{data.settings[key]=prev;toggleEl.checked=prev!==false},applyStyleSettings,"Ajuste guardado.","No se pudo guardar el ajuste.");
   if(ok&&key==="soundsEnabled"&&toggleEl.checked&&!playCompleteSound())toast("Sonidos activados, pero este dispositivo no permitió reproducir el tono de prueba.");
   if(ok&&key==="vibrationEnabled"&&toggleEl.checked&&!vibrationSupported(navigator))toast("Vibración guardada, pero en iPhone/Safari no está disponible: no vibrará.");
   return;
  }
 });
 document.addEventListener("click",async e=>{
  const choice=e.target?.closest?e.target.closest("[data-icon-choice]"):null;
  if(!choice)return;
  const mod=modules.find(m=>m.id===iconPickerModuleId);if(!mod||!MODULE_ICON_SET.includes(choice.dataset.iconChoice))return;
  const prev={...(data.settings.moduleIcons||{})};
  data.settings.moduleIcons={...moduleIconsNormalize(prev,modules.map(m=>m.id)),[mod.id]:choice.dataset.iconChoice};
  if(await saveStyleChange(()=>{data.settings.moduleIcons=prev},()=>{nav()},null,"No se pudo guardar el icono.")){render();toast("Icono de «"+mod.name+"» actualizado a "+choice.dataset.iconChoice+".")}
 });
}
function today(){const d=new Date();return keyDate(d)}
function keyDate(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function dateText(s){if(!s)return "";const d=new Date(s+"T12:00:00");return isNaN(d)?"":d.toLocaleDateString("es-ES",{day:"numeric",month:"short",year:"numeric"})}
function money(n){return Number(n||0).toLocaleString("es-ES",{style:"currency",currency:"EUR"}).replace(/[\u00a0\u202f]/g," ")}
function plural(n,sing,plur){return Number(n)===1?sing:plur}
function formatTime24(v){if(v===undefined||v===null||v==="")return "";const m=String(v).match(/^(\d{1,2}):(\d{2})/);if(!m)return String(v);return String(m[1]).padStart(2,"0")+":"+m[2]}
let confirmDialogResolve=null;
function confirmDialog(message,title,okLabel){
 const node=document.getElementById("confirmDialog");
 if(!node){toast("No se pudo mostrar el diálogo de confirmación.");return Promise.resolve(false)}
 const titleEl=document.getElementById("confirmDialogTitle"),msgEl=document.getElementById("confirmDialogMessage"),okBtn=document.getElementById("confirmDialogOk"),cancelBtn=document.getElementById("confirmDialogCancel");
 if(!titleEl||!msgEl||!okBtn||!cancelBtn){toast("No se pudo mostrar el diálogo de confirmación.");return Promise.resolve(false)}
 titleEl.textContent=title||"Confirmar";msgEl.textContent=message;okBtn.textContent=okLabel||"Eliminar";
 node.hidden=false;
 return new Promise(resolve=>{
  confirmDialogResolve=resolve;
  const done=value=>{node.hidden=true;okBtn.onclick=null;cancelBtn.onclick=null;node.onclick=null;okBtn.textContent="Eliminar";confirmDialogResolve=null;resolve(value)};
  okBtn.onclick=()=>done(true);
  cancelBtn.onclick=()=>done(false);
  node.onclick=e=>{if(e.target===node)done(false)};
  okBtn.focus();
 });
}
/* --- Diálogo propio de texto (test.101, A-04) ---
   Sustituye a prompt() nativo, que en la PWA de iOS puede no mostrarse.
   Crea el diálogo en el DOM (no requiere cambios en index.html) y reusa
   las clases .confirm-dialog del diálogo de confirmación. Devuelve el
   texto introducido o null si se cancela. El límite se aplica con
   maxlength en el propio campo. */
function promptTextDialog(title,label,initial,maxLength){
 return new Promise(resolve=>{
  const overlay=document.createElement("div");overlay.className="confirm-dialog";
  overlay.innerHTML='<section class="confirm-dialog-card" role="dialog" aria-modal="true"><h2>'+esc(title)+'</h2><p>'+esc(label)+'</p><div class="field"><label for="textDialogInput">'+esc(label)+'</label><input id="textDialogInput" class="search-input" style="max-width:100%" maxlength="'+Number(maxLength||200)+'" value="'+esc(initial||"")+'"></div><div class="confirm-dialog-actions"><button type="button" class="btn secondary" data-text-dialog-cancel>Cancelar</button><button type="button" class="btn primary" data-text-dialog-ok>Guardar</button></div></section>';
  document.body.appendChild(overlay);
  const input=overlay.querySelector("#textDialogInput");
  let done=false;
  const finish=value=>{if(done)return;done=true;overlay.remove();resolve(value)};
  overlay.querySelector("[data-text-dialog-ok]").addEventListener("click",()=>finish(input.value));
  overlay.querySelector("[data-text-dialog-cancel]").addEventListener("click",()=>finish(null));
  overlay.addEventListener("click",e=>{if(e.target===overlay)finish(null)});
  input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();finish(input.value)}if(e.key==="Escape")finish(null)});
  input.focus();input.setSelectionRange(input.value.length,input.value.length);
 });
}
/* --- Exportaciones en claro (B-28, test.105) ---
   .ics, CSV y PDF salen SIN cifrar (a diferencia de la copia cifrada):
   quien tenga el archivo podrá leerlo. Antes de generarlos se avisa
   con este diálogo propio (nunca confirm() nativo). Es descartable:
   «No volver a mostrar» guarda la preferencia en los ajustes cifrados
   y se puede reactivar en Ajustes → Recordatorios. */
function plainExportWarningText(what){
 return "Vas a generar "+(what||"un archivo")+" en claro, sin cifrar. Cualquiera que tenga el archivo podrá leer su contenido (títulos, notas, importes o datos del informe). Guárdalo y compártelo solo donde te convenga. La copia de seguridad cifrada es otra cosa: esa sí va protegida con tu contraseña.";
}
async function confirmPlainExport(what){
 if(data.settings.plainExportWarningDismissed)return true;
 return new Promise(resolve=>{
  const overlay=document.createElement("div");overlay.className="confirm-dialog";
  overlay.innerHTML='<section class="confirm-dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="plainExportTitle"><h2 id="plainExportTitle">Archivo sin cifrar</h2><p>'+esc(plainExportWarningText(what))+'</p><label class="home-widget-option" style="margin-bottom:16px"><input type="checkbox" data-plain-export-dismiss><span>No volver a mostrar este aviso</span></label><div class="confirm-dialog-actions"><button type="button" class="btn secondary" data-plain-export-cancel>Cancelar</button><button type="button" class="btn primary" data-plain-export-ok>Generar igualmente</button></div></section>';
  document.body.appendChild(overlay);
  let done=false;
  const finish=async value=>{
   if(done)return;done=true;
   const dismiss=overlay.querySelector("[data-plain-export-dismiss]")?.checked;
   overlay.remove();
   if(value&&dismiss){
    const previous=data.settings.plainExportWarningDismissed;
    data.settings.plainExportWarningDismissed=true;
    if(!await save()){data.settings.plainExportWarningDismissed=previous;toast("No se pudo guardar la preferencia; el aviso se mostrará otra vez.")}
   }
   resolve(value);
  };
  overlay.querySelector("[data-plain-export-ok]").addEventListener("click",()=>finish(true));
  overlay.querySelector("[data-plain-export-cancel]").addEventListener("click",()=>finish(false));
  overlay.addEventListener("click",e=>{if(e.target===overlay)finish(false)});
  overlay.querySelector("[data-plain-export-ok]").focus();
 });
}
/* --- Indicador de conexión y de guardado · 2026-12-10 (test.94) ---
   Se muestra en el lateral (escritorio) y bajo la fecha (Inicio, iPhone).
   No envía nada: solo refleja navigator.onLine y la última vez que el
   guardado cifrado terminó bien. */
let lastSavedAt=0;
function updateLocalStatus(){
 const online=navigator.onLine!==false;
 const text=lastSaveErrorCode==="STORAGE_FULL"?"⚠ Sin guardar: almacenamiento lleno. Libera espacio.":lastSaveErrorCode?"⚠ Sin guardar: el último cambio no se pudo guardar.":online?(lastSavedAt?"En línea · Guardado "+new Date(lastSavedAt).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}):"En línea · Datos guardados en este dispositivo"):"Sin conexión · Los cambios se guardan en este dispositivo";
 const side=document.getElementById("localStatusText");if(side)side.textContent=text;
 const line=document.getElementById("localStatusLine");if(line)line.textContent=text;
 const dot=document.getElementById("localStatusDot");if(dot)dot.classList.toggle("offline",!online);
}
function toast(s){const el=document.getElementById("toast");if(!el)return;if(Date.now()-lastSaveFailedAt<2500&&/guardad|actualizad|activad|finalizad|recuperado|añadid/i.test(String(s))&&!/no se|no ha|error|fall/i.test(String(s)))return;el.textContent=s;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),2200)}
function getModuleOrder(){const defaults=modules.slice(1).map(m=>m.id),saved=Array.isArray(data.settings.moduleOrder)?data.settings.moduleOrder:[],valid=saved.filter((id,index)=>defaults.includes(id)&&saved.indexOf(id)===index);return [...valid,...defaults.filter(id=>!valid.includes(id))].map(id=>modules.find(m=>m.id===id)).filter(Boolean)}
/* --- Reorganización test.98: barra inferior configurable, grupos del
   directorio, recientes, contadores en vivo, tamaño de texto y tono del
   encabezado según la hora. No hay función para ocultar módulos. --- */
const DEFAULT_BOTTOM_NAV=["home","calendar","advisor","finance"];
const BOTTOM_NAV_LABELS={home:"Inicio",calendar:"Agenda",advisor:"Asesor",finance:"Gastos",habits:"Hábitos",medicines:"Medicinas",health:"Salud",birthdays:"Cumpleaños",plants:"Plantas",warranties:"Garantías",idDocuments:"Documentos",ideas:"Ideas",diary:"Diario",recuerdos:"Recuerdos",conversaciones:"Conversaciones",cajaFuturo:"Mi yo futuro",favores:"Favores",mapaVida:"Mapa vida",hoyHace:"Hoy hace X",shopping:"Compras",classes:"Clases",projects:"Viajes",space:"Mi espacio",files:"Documentos",gallery:"Galería",sports:"Deportes",lottery:"Lotería",shifts:"Turnos",places:"Lugares",saints:"Santoral",reports:"Informes",tarot:"Tarot",media:"Cine",house:"Hogar",workouts:"Entrenar",wishlist:"Deseos",courses:"Cursos",tickets:"Entradas",year:"Mi año",stored:"Guardado",packing:"Maleta",attendance:"Asistencia",shiftSwaps:"Cambios",storePrices:"Precios",music:"Música",audiolibro:"Audiolibro",games:"Juegos",oposiciones:"Oposiciones",gas:"Gasolina",tv:"TV"};
function getBottomNav(){
 const saved=Array.isArray(data.settings.bottomNav)?data.settings.bottomNav:[];
 const valid=saved.filter((id,index)=>modules.some(m=>m.id===id)&&saved.indexOf(id)===index).slice(0,4);
 if(valid.length>=1)return valid.map(id=>modules.find(m=>m.id===id));
 return DEFAULT_BOTTOM_NAV.map(id=>modules.find(m=>m.id===id));
}
function applyTextSize(){const scale=textScaleNormalize(data.settings.textScale,data.settings.textSize);document.documentElement.dataset.textScale=String(scale);document.documentElement.dataset.textSize=scale>=120?"large":"normal"}
function setWelcomeTone(){
 const strip=document.querySelector(".welcome-strip");
 if(!strip)return;
 const h=new Date().getHours();
 const tone=h>=5&&h<12?"tone-morning":h>=12&&h<20?"tone-afternoon":h>=20?"tone-evening":"tone-night";
 strip.classList.remove("tone-morning","tone-afternoon","tone-evening","tone-night");
 strip.classList.add(tone);
}
function nav(){
 const ordered=[modules[0],...getModuleOrder()];
 const html=ordered.map(m=>'<button type="button" class="nav-link '+(active===m.id?"active":"")+'" data-go="'+m.id+'"'+(active===m.id?' aria-current="page"':'')+'><span aria-hidden="true">'+moduleIcon(m)+'</span>'+m.name+'</button>').join("");
 document.getElementById("navigation").innerHTML=html;
 const primary=getBottomNav(),primaryIds=primary.map(m=>m.id),moreActive=active==="modules"||(!primaryIds.includes(active)&&active!=="settings");
 document.getElementById("mobileNav").innerHTML=primary.map(m=>'<button type="button" class="nav-link '+(active===m.id?"active":"")+'" data-go="'+m.id+'"'+(active===m.id?' aria-current="page"':'')+'><span aria-hidden="true">'+moduleIcon(m)+'</span><small>'+esc(BOTTOM_NAV_LABELS[m.id]||m.name)+'</small></button>').join("")+'<button type="button" class="nav-link mobile-more '+(moreActive?"active":"")+'" data-action="all-modules"'+(moreActive?' aria-current="page"':'')+' aria-label="Mostrar todos los módulos"><span aria-hidden="true">▦</span><small>Módulos</small></button>';
 const settingsButton=document.querySelector('.side-bottom [data-action="settings"]');
 if(settingsButton){settingsButton.classList.toggle("active",active==="settings");if(active==="settings")settingsButton.setAttribute("aria-current","page");else settingsButton.removeAttribute("aria-current")}
}
/* --- Volver (polish107): historial interno de pantallas ---
   Pila de pantallas visitadas (ids de `active`), sin persistir: vive
   solo en memoria y se limpia al bloquear (clearPrivateViews).
   - navHistoryPush: registra la pantalla que se deja; sin duplicados
     consecutivos, sin registrar la Bóveda (pantalla privada con su
     propio «Volver»/«Bloquear») ni la entrada a la Bóveda, tope 30.
   - navHistoryBack: destino de «← Volver»: la anterior distinta de la
     actual y distinta de la Bóveda; si no hay anterior (entrada
     directa o tras desbloquear), Inicio. No muta la pila recibida:
     goBack solo la sustituye si la navegación no se cancela (p. ej.
     al proteger un borrador), para no perder el paso atrás.
   - backBarHtml: botón coherente en la cabecera de toda sección o
     módulo. Se antepone en render() y no en heading(), porque
     heading() se repite dentro de Inicio y de cada página y
     duplicaría el botón. En Inicio no se muestra; en la Bóveda
     tampoco, porque ya tiene su «Volver»/«Bloquear bóveda». */
const NAV_HISTORY_MAX=30;
function navHistoryPush(history,from,to){
 if(!from||!to||from===to||from==="vault"||to==="vault")return history;
 if(history[history.length-1]===from)return history;
 const next=[...history,from];
 return next.length>NAV_HISTORY_MAX?next.slice(next.length-NAV_HISTORY_MAX):next;
}
function navHistoryBack(history,current){
 const next=Array.isArray(history)?history.slice():[];
 let prev=next.pop();
 while(prev&&(prev===current||prev==="vault"))prev=next.pop();
 return {target:prev||"home",history:next};
}
function navHistoryClear(){return []}
function backBarHtml(current){
 if(!current||current==="home"||current==="vault")return "";
 return '<div class="back-bar"><button type="button" class="btn secondary back-btn" data-action="go-back">← Volver</button></div>';
}
/* Directorio Módulos (precisión polish107): al entrar en un módulo
   desde Módulos —tarjeta, Recientes o con filtro activo— «← Volver»
   devuelve al directorio (el historial ya guardaba ese origen), y
   además se restauran el texto del filtro y la posición de scroll
   que tenía el directorio al salir. Ese estado vive solo en memoria
   de sesión (nunca en disco) y se limpia al bloquear. Solo se
   restaura al volver con «← Volver» (o al retocar «Módulos» estando
   ya en el directorio): entrar de nuevo desde la barra inferior es
   una entrada fresca, sin filtro y arriba. modulesDirSave sanea lo
   guardado; modulesDirShouldRestore decide si toca restaurar. */
function modulesDirSave(filter,scrollY){
 return {filter:typeof filter==="string"?filter.slice(0,80):"",scrollY:Number.isFinite(scrollY)&&scrollY>0?Math.round(scrollY):0};
}
function modulesDirShouldRestore(fromBack,from,target){
 return target==="modules"&&(!!fromBack||from==="modules");
}
let modulesDirFilter="",modulesDirScrollY=0,vaultReturnTo="";
async function goBack(){
 const step=navHistoryBack(navHistory,active);
 navFromBack=true;
 const moved=await setActive(step.target);
 if(moved)navHistory=step.history;else navFromBack=false;
 return moved;
}
/* Captura/restauración del directorio Módulos: captureModulesDir se
   llama al salir del directorio (tras las guardas de setActive, para
   no guardar nada si la salida se cancela); applyModulesDirFilter
   es el filtrado de tarjetas de siempre, ahora reutilizado por el
   campo de búsqueda y por la restauración; restoreModulesDirFilter
   repone texto+filtrado tras un re-render, y restoreModulesDir
   añade el scroll guardado al volver con «← Volver». */
function captureModulesDir(){
 if(active!=="modules")return;
 const input=document.getElementById("moduleFilter");
 const saved=modulesDirSave(input?input.value:modulesDirFilter,window.scrollY);
 modulesDirFilter=saved.filter;modulesDirScrollY=saved.scrollY;
}
function applyModulesDirFilter(){
 const input=document.getElementById("moduleFilter");if(!input)return;
 modulesDirFilter=modulesDirSave(input.value,modulesDirScrollY).filter;
 const q=normalizeText(input.value);
 const recent=document.querySelector(".module-recent");if(recent)recent.hidden=!!q;
 document.querySelectorAll("[data-module-group]").forEach(group=>{let visible=0;group.querySelectorAll(".module-card").forEach(card=>{const hit=!q||(card.dataset.search||"").includes(q);card.hidden=!hit;if(hit)visible++});group.hidden=visible===0});
}
function restoreModulesDirFilter(){
 const input=document.getElementById("moduleFilter");
 if(input){input.value=modulesDirFilter;applyModulesDirFilter()}
}
function restoreModulesDir(){
 restoreModulesDirFilter();
 window.scrollTo(0,modulesDirScrollY);
}
/* setActive es el único camino de navegación entre pantallas (barra
   inferior, data-go, «Módulos», Ajustes, Buscar, Papelera y «Volver»):
   antes de salir protege el borrador del formulario abierto
   (hasUnsavedFormChanges, patrón B-22) y la grabación de voz del
   Diario, y solo registra el historial si la salida no se cancela.
   Devuelve true si se ha cambiado de pantalla. */
async function setActive(id){const toastEl=document.getElementById("toast");if(toastEl){toastEl.classList.remove("show");clearTimeout(toast.t)}highlightedEventId=null;if(active==="vault"&&id!=="vault")lockPrivateVault();const fromBack=navFromBack;navFromBack=false;const quickAddPanel=document.getElementById("globalQuickAdd");if(quickAddPanel)quickAddPanel.hidden=true;if(id!==active&&hasUnsavedFormChanges()){if(!(await confirmDialog("Tienes un formulario abierto con cambios sin guardar. Si sales ahora, perderás ese borrador. ¿Salir y descartarlo?","Cambios sin guardar","Sí, descartar"))){if(active==="vault")render();return false}closeModal()}if(active==="diary"&&id!=="diary"&&voiceRecorder){if(!(await confirmDialog("Hay una grabación de voz en curso. Si sales del Diario, la grabación se descartará. ¿Quieres descartarla?","Grabación de voz en curso","Sí, descartar")))return false;discardVoiceRecording();}if(active==="modules")captureModulesDir();if(id==="vault"&&active!=="vault")vaultReturnTo=active;if(!fromBack)navHistory=navHistoryPush(navHistory,active,id);if(id!=="home"&&modules.some(m=>m.id===id)){const recent=Array.isArray(data.settings.recentModules)?data.settings.recentModules.slice():[];if(recent[0]!==id){data.settings.recentModules=[id,...recent.filter(x=>x!==id)].slice(0,6);save()}}const restoreModules=modulesDirShouldRestore(fromBack,active,id);if(id==="modules"&&!restoreModules){modulesDirFilter="";modulesDirScrollY=0}active=id;stopScreenSpeech(true);searchTerm="";listVisibleCounts={};nav();render();if(restoreModules)restoreModulesDir();else document.getElementById("main").scrollIntoView({behavior:"smooth",block:"start"});return true}
function heading(t,s,b=""){return '<div class="section-head"><div><h2>'+esc(t)+'</h2><p>'+esc(s)+'</p></div>'+b+'</div>'}
function empty(msg){return '<div class="empty"><b>Todo despejado</b>'+esc(msg)+'</div>'}
function stat(l,v,i,go){const inner='<span class="stat-icon">'+i+'</span><small>'+esc(l)+'</small><strong>'+esc(v)+'</strong>';return go?'<button type="button" class="stat-card stat-card--link" data-go="'+esc(go)+'" aria-label="Abrir '+esc(l)+'">'+inner+'</button>':'<div class="stat-card">'+inner+'</div>'}
function addBtn(key,label="Añadir"){return '<button class="btn primary" data-new="'+key+'">＋ '+label+'</button>'}
function records(k){return data[k]||[]}
function taskStepsHtml(x){const steps=Array.isArray(x.steps)?x.steps:[];const done=steps.filter(s=>s&&s.done).length;return '<div class="task-steps"><div class="task-steps-head"><small>'+done+' de '+steps.length+' pasos</small></div>'+steps.map((s,i)=>'<label class="task-step"><input class="check" type="checkbox" data-task-step="'+esc(x.id)+':'+i+'" '+(s.done?"checked":"")+'><span class="'+(s.done?"task-step-done":"")+'">'+esc(s.text||"")+'</span><button type="button" class="item-action" data-task-step-del="'+esc(x.id)+':'+i+'" aria-label="Quitar paso">×</button></label>').join("")+'<form class="task-step-add" data-task-step-add="'+esc(x.id)+'"><input name="step" placeholder="Añadir paso…" maxlength="120" required><button class="btn secondary" type="submit">＋ Paso</button></form></div>'}
function whatsappKindFor(k){return {transactions:"transaction",bills:"bill",tasks:"task",projects:"project",lessons:"lesson",shifts:"shift",events:"event",recipes:"recipe",goals:"goal"}[k]||""}
function itemRow(x,k){const done=!!x.done;let meta=[x.date?dateText(x.date):"",formatTime24(x.time),x.startTime&&x.endTime?formatTime24(x.startTime)+"–"+formatTime24(x.endTime):formatTime24(x.startTime||x.endTime),x.category||x.subject||"",x.kind||"",x.value!==undefined&&x.value!==""?String(x.value)+(x.unit?" "+x.unit:""):"",x.duration?x.duration+" min":"",x.prepMinutes?x.prepMinutes+" min de preparación":"",x.cookMinutes?x.cookMinutes+" min de cocción":"",x.servings?x.servings+" raciones":"",x.sport||"",x.competition||"",x.homeTeam&&x.awayTeam?x.homeTeam+" vs "+x.awayTeam:x.homeTeam||x.awayTeam||"",x.venue||x.place||"",x.result||"",x.priority?"Prioridad "+x.priority:"",x.reminderAt?"Aviso "+new Date(x.reminderAt).toLocaleString("es-ES",{dateStyle:"short",timeStyle:"short"}):"",x.status||"",x.expiryDate?"Caduca "+dateText(x.expiryDate):"",x.score!==undefined&&x.score!==""?"Nota "+x.score+(x.maxScore?"/"+x.maxScore:""):"",x.amount!==undefined&&x.amount!==""?money(x.amount):""].filter(Boolean).join(" · ");let detail=x.notes||x.body||x.ingredients||x.dietText||x.stages||x.homework||x.contact||x.quantity||"";const metadata=(x.matchId?'<span class="pill">⚽ Partido</span>':"")+(x.favorite?'<span class="pill">♥ Favorito</span>':"")+(x.tags?'<span class="pill"># '+esc(x.tags)+'</span>':"");const goTarget={tasks:"calendar",diary:"diary",memories:"diary"}[k];return '<article class="item '+(done?"is-done":"")+(x.id===highlightedEventId?" is-highlighted":"")+'"'+(x.id===highlightedEventId?' data-event-highlight="'+esc(x.id)+'"':"")+'>'+(k==="tasks"||k==="shopping"?'<input class="check" type="checkbox" data-toggle="'+k+':'+esc(x.id)+'" '+(done?"checked":"")+' aria-label="Marcar como completado">':"")+'<div class="item-main"><b'+(k==="events"?' data-event-detail="'+esc(x.id)+'" class="item-title-link"':goTarget?' data-go="'+goTarget+'" class="item-title-link" title="Toca para verlo en su apartado"':"")+'>'+esc(x.title)+(x.sticker?' <span class="sticker-badge">'+esc(x.sticker)+'</span>':"")+'</b><small>'+esc(meta)+'</small>'+(metadata?'<div class="item-meta">'+metadata+'</div>':"")+(detail?'<p class="item-detail">'+esc(detail)+'</p>':"")+(k==="tasks"?taskStepsHtml(x):"")+'<div class="attachment-list" data-attachment-list="'+esc(x.id)+'"><small>Consultando archivos adjuntos…</small></div>'+'</div><div class="item-controls">'+(k==="tasks"&&!done?'<button type="button" class="item-action item-finish" data-finish-task="'+esc(x.id)+'" aria-label="Finalizar tarea '+esc(x.title)+'">✓ Finalizar</button>':"")+'<button class="item-action" data-edit="'+k+':'+esc(x.id)+'">Editar · adjuntar</button>'+(k==="recipes"?'<button class="item-action" data-recipe-shop="'+esc(x.id)+'">＋ A la compra</button>':"")+(k==="dietPlans"?'<button class="item-action" data-diet-shop="'+esc(x.id)+'">🛒 Ingredientes a la compra</button>':"")+(whatsappKindFor(k)?'<button class="item-action" data-action="whatsapp-share" data-kind="'+whatsappKindFor(k)+'" data-id="'+esc(x.id)+'" aria-label="Compartir por WhatsApp">💬</button>':"")+'<button class="item-action" data-delete="'+k+':'+esc(x.id)+'" aria-label="Eliminar '+esc(x.title||"elemento")+'">×</button></div></article>'}
function list(k,limit,excludeIds){let a=records(k).slice();if(k==="tasks")a=a.filter(x=>!x.done);if(Array.isArray(excludeIds)&&excludeIds.length)a=a.filter(x=>!excludeIds.includes(x.id));if(k==="shopping")a=a.filter(x=>!x.done);if(searchTerm)a=a.filter(x=>JSON.stringify(x).toLowerCase().includes(searchTerm.toLowerCase()));a.sort((x,y)=>(x.date||x.start||"").localeCompare(y.date||y.start||""));if(limit)return a.length?'<div class="list">'+a.slice(0,limit).map(x=>itemRow(x,k)).join("")+'</div>':empty("Aquí aparecerán tus elementos cuando añadas el primero.");const PAGE=50,shown=Math.min(a.length,listVisibleCounts[k]||PAGE);return a.length?'<div class="list">'+a.slice(0,shown).map(x=>itemRow(x,k)).join("")+'</div>'+(a.length>shown?'<div class="toolbar"><button class="btn secondary" data-list-more="'+k+'">Mostrar más · quedan '+(a.length-shown)+' de '+a.length+'</button></div>':""):empty("Aquí aparecerán tus elementos cuando añadas el primero.")}
function moduleCount(id){
 const month=today().slice(0,7),tk=today();
 try{
  switch(id){
   case"calendar":{const n=records("tasks").filter(x=>!x.done&&x.date&&x.date<=tk).length;return n?n+" "+plural(n,"pendiente","pendientes"):"Al día"}
   case"habits":{const hs=records("habits");if(!hs.length)return "";const done=hs.filter(h=>data.habitChecks&&data.habitChecks[h.id]&&data.habitChecks[h.id][tk]).length;return done+" de "+hs.length+" hoy"}
   case"medicines":{const ds=medDosesForDate(data.medicines||[],data.medicineChecks||{},tk);if(!ds.length)return (data.medicines||[]).length?(data.medicines||[]).length+" "+plural((data.medicines||[]).length,"medicina","medicinas"):"";const pend=ds.filter(d=>d.status==="pending").length;return pend?pend+" "+plural(pend,"toma pendiente","tomas pendientes"):"Tomas de hoy ✓"}
   case"health":{const nx=healthNextAppointment(data.healthEntries||[],tk);return nx?"Cita "+dateText(nx.date):((data.healthEntries||[]).length?(data.healthEntries||[]).length+" registros":"")}
   case"birthdays":{const list=data.birthdays||[];if(!list.length)return "";const next=list.map(b=>annualNextDate(b.date,tk)).sort()[0];const d=daysUntilKey(tk,next);return d===0?"¡Hoy!":d===1?"Mañana":"En "+d+" días"}
   case"plants":{const list=data.plants||[];if(!list.length)return "";const due=list.filter(x=>plantNextWatering(x,tk)<=tk).length;return due?due+" por regar":list.length+" "+plural(list.length,"planta","plantas")}
   case"idDocuments":{const list=data.idDocuments||[];if(!list.length)return "";const soon=list.filter(d=>daysUntilKey(today(),d.expiryDate)<=90).length;return soon?soon+" por caducar":list.length+" documentos"}
   case"warranties":{const list=data.warranties||[];if(!list.length)return "";const vig=list.filter(w=>warrantyEnd(w)>=today()).length;return vig+" vigentes"}
   case"ideas":{const list=data.ideas||[];if(!list.length)return "";const m=list.filter(i=>i.status==="En marcha").length;return m?m+" en marcha":list.length+" ideas"}
   case"finance":{const tx=records("transactions").filter(x=>x.type==="Gasto"&&(x.date||"").startsWith(month));if(!tx.length)return "";return tx.length+" "+plural(tx.length,"gasto","gastos")+" · "+money(tx.reduce((s,x)=>s+Number(x.amount||0),0))}
   case"diary":{const n=records("diary").filter(x=>(x.date||"").startsWith(month)).length;return n?n+" este mes":""}
   case"recuerdos":{const miles=memoryMilestones(data.dayMemories||[],tk).length;if(miles)return miles+" "+plural(miles,"aviso hoy","avisos hoy");const n=(data.dayMemories||[]).length;return n?n+" "+plural(n,"recuerdo","recuerdos"):""}
   case"conversaciones":{const n=(data.conversationNotes||[]).length;return n?n+" "+plural(n,"conversación","conversaciones"):""}
   case"cajaFuturo":{const ready=(data.timeCapsules||[]).filter(c=>capsuleState(c,tk).ready).length;if(ready)return ready+" para abrir hoy";const n=(data.timeCapsules||[]).filter(c=>capsuleState(c,tk).sealed).length;return n?n+" sellada"+(n===1?"":"s"):""}
   case"favores":{const n=(data.favorsLoans||[]).filter(x=>x.status!=="Devuelto").length;return n?n+" pendiente"+(n===1?"":"s"):""}
   case"mapaVida":{const n=records("places").length;return n?n+" "+plural(n,"lugar","lugares"):""}
   case"hoyHace":{const n=hoyHace159(data,tk).length;return n?n+" aniversario"+(n===1?"":"s")+" hoy":""}
   case"shopping":{const n=records("shopping").filter(x=>!x.done).length;return n?n+" "+plural(n,"pendiente","pendientes"):""}
   case"classes":{const n=records("lessons").filter(x=>x.status==="Asistió"&&x.paid!=="Sí"&&Number(x.amount)>0).length;return n?n+" por cobrar":""}
   case"projects":{const future=records("projects").filter(x=>x.kind==="Viaje"&&x.start&&x.start>=tk).sort((a,b)=>(a.start||"").localeCompare(b.start||""));if(future.length){const days=Math.round((new Date(future[0].start+"T12:00:00")-new Date(tk+"T12:00:00"))/86400000);return "Faltan "+days+" "+plural(days,"día","días")}const n=records("projects").length;return n?n+" "+plural(n,"viaje","viajes"):""}
   case"space":{const gs=records("goals");if(!gs.length)return "";const n=gs.filter(g=>g.status==="En curso").length;return n+" "+plural(n,"meta","metas")}
   case"files":{const n=records("documents").length;return n?n+" "+plural(n,"documento","documentos"):""}
   case"lottery":{const n=(data.lotteryChecks||[]).length;return n?n+" "+plural(n,"guardado","guardados"):""}
   case"shifts":{const n=records("shifts").filter(x=>(x.date||"").startsWith(month)).length;return n?n+" este mes":""}
   case"places":{const n=records("places").length;return n?n+" "+plural(n,"lugar","lugares"):""}
   case"tarot":{const n=(data.tarotReadings||[]).length;return n?n+" "+plural(n,"lectura","lecturas"):""}
   case"media":{const n=records("mediaItems").filter(x=>x.status==="Viendo"||x.status==="Leyendo").length;return n?n+" en curso":""}
   case"house":{const n=(data.homeMaintenance||[]).filter(m=>{if(!m.dueDate)return false;const diff=Math.round((new Date(m.dueDate+"T12:00:00")-new Date(tk+"T12:00:00"))/86400000);return diff<=30}).length;return n?n+" "+plural(n,"revisión","revisiones"):""}
   case"workouts":{const n=records("workouts").filter(x=>(x.date||"").startsWith(month)).length;return n?n+" este mes":""}
   case"wishlist":{const n=records("wishlist").length;return n?n+" "+plural(n,"deseo","deseos"):""}
   case"courses":{const n=records("courses").filter(c=>{if(c.status==="En curso")return true;if(c.status&&c.status!=="")return false;const s=c.startDate||"",e=c.endDate||"";return !!s&&s<=tk&&(!e||e>=tk)}).length;return n?n+" en curso":""}
   case"tickets":{const n=records("tickets").filter(x=>x.date&&x.date>=tk).length;return n?n+" "+plural(n,"próximo","próximos"):""}
   case"stored":{const n=records("storedItems").length;return n?n+" "+plural(n,"guardado","guardados"):""}
   case"packing":{const n=records("packingLists").length;return n?n+" "+plural(n,"lista","listas"):""}
   case"shiftSwaps":{const n=records("shiftSwaps").filter(x=>(x.date||"").startsWith(month)).length;return n?n+" este mes":""}
   case"storePrices":{const n=new Set(records("storePrices").filter(x=>Number(x.price)>0).map(x=>String(x.product||"").trim()).filter(Boolean)).size;return n?n+" "+plural(n,"producto","productos"):""}
   case"music":{const n=records("music").length;return n?n+" en tu colección":""}
    case"audiolibro":{const n=records("audiobooks").length;return n?n+" "+plural(n,"PDF","PDF"):""}
   case"gas":{const n=(data.gasFavorites||[]).length;return n?n+" "+plural(n,"favorita","favoritas"):""}
   case"tv":{const cache=data.settings&&data.settings.tvHub&&data.settings.tvHub.cache;if(!cache||!cache.programs)return "";const now=Date.now();let n=0;for(const id of Object.keys(cache.programs)){const list=cache.programs[id]||[];if(list.some(p=>Array.isArray(p)&&p[0]<=now&&now<(p[1]||p[0]+3600000)))n++}return n?n+" en emisión":"23 canales"}
   default:return "";
  }
 }catch(error){return ""}
}
function moduleCardHtml(m){
 const c=moduleCount(m.id);
 return '<button type="button" class="module-card" data-go="'+m.id+'" data-search="'+esc(normalizeText(m.name+" "+m.desc))+'" aria-label="Abrir '+esc(m.name)+'"><span class="module-icon" aria-hidden="true">'+moduleIcon(m)+'</span><b>'+esc(m.name)+'</b><small>'+esc(m.desc)+'</small>'+(c?'<span class="module-count">'+esc(c)+'</span>':"")+'</button>';
}
function moduleGrid(){return '<div class="module-grid" id="allModules">'+getModuleOrder().map(m=>{const c=moduleCount(m.id);return '<button class="module-card" data-go="'+m.id+'"><span class="module-icon">'+moduleIcon(m)+'</span><b>'+m.name+'</b><small>'+m.desc+'</small>'+(c?'<span class="module-count">'+esc(c)+'</span>':"")+'</button>'}).join("")+'</div>'}
/* --- Frases del día (test.98): quotes.js trae 1000 frases originales y
   nextQuote(state) devuelve una distinta en cada entrada, sin repetir
   hasta agotarlas. Si quotes.js no carga, se usa una de reserva. --- */
let sessionQuote="";
const FALLBACK_QUOTES=["Hoy basta con dar un paso pequeño, pero darlo de verdad.","La calma también es avanzar: respira y sigue a tu ritmo.","Lo que haces hoy, aunque sea poco, ya cuenta.","Empieza por lo más sencillo y deja que el día se ordene solo.","Cuida lo importante primero; lo demás puede esperar un poco."];
function pickSessionQuote(){
 try{
  if(window.MiDiaQuotes&&Array.isArray(window.MiDiaQuotes.quotes)&&typeof window.MiDiaQuotes.nextQuote==="function"){
   const res=window.MiDiaQuotes.nextQuote(data.settings.quoteState||null);
   if(res&&typeof res.quote==="string"&&res.quote){sessionQuote=res.quote;data.settings.quoteState=res.state||null;save();return}
  }
 }catch(error){console.warn("Frase del día:",error)}
 sessionQuote=FALLBACK_QUOTES[Math.floor(Math.random()*FALLBACK_QUOTES.length)];
}function habitRemindersHomeCard(){if(!globalThis.MiDiaScheduling||!Array.isArray(data.habits))return "";try{const due=globalThis.MiDiaScheduling.habitsDueForReminder(data.habits,data.habitChecks||{},new Date().toISOString());if(!due.length)return "";return '<section class="card reminders-card"><h3>⏰ Recordatorios de hábitos</h3>'+due.map(h=>'<div class="reminder-row"><span class="reminder-time">'+esc(h.reminderHour||"")+'</span><span class="home-link" data-go="habits" title="Toca para verlo en Hábitos">'+esc(h.title||"Hábito")+'</span><button class="btn secondary" data-habit="'+esc(h.id)+'">Marcar hoy</button></div>').join("")+'</section>'}catch(error){return ""}}
function remindersHomeCard(){try{if(globalThis.MiDiaReminders&&globalThis.MiDiaReminders.homeCard)return globalThis.MiDiaReminders.homeCard(data)}catch(error){console.error("Calendario y recordatorios:",error)}return ""}
/* Finalizar una tarea desde Inicio («Hoy y próximos avisos», «Para atender
   hoy» y «Próximas tareas»): mismo camino que el checkbox de la Agenda
   (done=true, siguiente repetición si la hay y save() cifrado), con toast
   de confirmación. Si el guardado falla se revierte el cambio en memoria
   y la tarea sigue visible: nada desaparece sin haberse guardado. El botón
   nunca va dentro de un enlace data-go, así que finalizar no navega. No hay
   «deshacer» en el toast (es texto plano en toda la app); la tarea finalizada
   se puede desmarcar en la Agenda, en su día, con su casilla. */
document.addEventListener("click",async e=>{const btn=e.target.closest?e.target.closest("[data-finish-task]"):null;if(!btn)return;const x=records("tasks").find(z=>z.id===btn.dataset.finishTask);if(!x){toast("Esa tarea ya no está en tu Agenda.");return}if(x.done){toast("Esa tarea ya estaba finalizada.");render();return}const prev={done:x.done,lastGenerated:x.lastGenerated,repeatAnchorDay:x.repeatAnchorDay};let created=null;x.done=true;if(x.repeat&&x.repeat!=="No se repite"){const anchorDay=globalThis.MiDiaScheduling?.monthlyAnchorDay?globalThis.MiDiaScheduling.monthlyAnchorDay(x):undefined;const nextDate=globalThis.MiDiaScheduling?.nextRepeatDate?globalThis.MiDiaScheduling.nextRepeatDate(x.date||today(),x.repeat,anchorDay):"";if(anchorDay)x.repeatAnchorDay=anchorDay;if(nextDate){const deltaDays=Math.round((Date.parse(nextDate+"T00:00:00Z")-Date.parse((x.date||today())+"T00:00:00Z"))/86400000);x.lastGenerated=nextDate;if(!records("tasks").some(t=>t.title===x.title&&t.date===nextDate&&!t.done)){created={...x,id:"rec-"+x.id+"-"+nextDate,createdAt:new Date().toISOString(),date:nextDate,done:false,lastGenerated:nextDate,repeatAnchorDay:anchorDay,reminderAt:x.reminderAt&&globalThis.MiDiaScheduling?.shiftIsoDateTime?globalThis.MiDiaScheduling.shiftIsoDateTime(x.reminderAt,deltaDays):(x.reminderAt||""),remindedAt:"",steps:(x.steps||[]).map(s=>({text:s.text,done:false}))};records("tasks").push(created)}}}if(!await save()){x.done=prev.done;x.lastGenerated=prev.lastGenerated;x.repeatAnchorDay=prev.repeatAnchorDay;if(created)data.tasks=data.tasks.filter(t=>t.id!==created.id);render();toast("No se pudo guardar: «"+x.title+"» sigue pendiente. Vuelve a intentarlo.");return}render();playCompleteSound();toast("✓ Tarea finalizada: «"+x.title+"»."+(created?" La siguiente repetición ya está en tu agenda.":" Ya no aparecerá en Inicio."))});
function goalsCard(){const goals=records("goals");const bars=goals.map(g=>{const pct=goalProgress(g);return '<div class="budget-line"><div><b>'+esc(g.title)+'</b><span>'+esc(String(g.current??0))+' / '+esc(String(g.target??0))+' '+esc(g.unit||"")+(g.deadline?" · hasta "+dateText(g.deadline):"")+' · '+pct+'%</span></div><div class="progress"><span style="width:'+pct+'%"></span></div></div>'}).join("");return '<section class="card" style="margin-top:16px"><div class="section-head"><div><h3>🎯 Metas y retos</h3><p>Objetivos personales con su progreso</p></div>'+addBtn("goals","Nueva meta")+'</div>'+(bars||empty("Todavía no tienes metas. Añade la primera y sigue su progreso."))+list("goals")+'</section>'}
function tripCountdownCard(){if(!window.MiDiaTrips96)return "";try{return window.MiDiaTrips96.tripCountdownHomeCard(records("projects"),today())}catch(error){return ""}}
function favoriteTeamsCard(){const hub=data.settings.sportsHub||{};const favs=Array.isArray(hub.favoriteTeams)?hub.favoriteTeams:[];if(!favs.length)return "";const next=favoriteMatchesNext(hub.cache||{},favs,today(),5);return '<section class="card favorite-teams-card"><div class="section-head"><div><h3>⚽ Tus equipos juegan</h3><p>'+esc(favs.join(", "))+'</p></div><button class="btn secondary" data-go="sports">Ver Deportes</button></div>'+(next.length?'<div class="list">'+next.map(e=>{const linked=linkedEventForMatch(records("events"),e.id);const small=[matchDateKey(e)?dateText(matchDateKey(e)):"",matchTimeText(e),e.competition||"",matchVenueText(e),e.result||"",linked?"En Agenda":""].filter(Boolean).join(" · ");return '<article class="item match-row" data-match-detail="'+esc(e.id)+'" title="Toca para ver el detalle del partido"><div class="item-main"><b>'+esc(matchTitle(e))+'</b><small>'+esc(small)+'</small></div>'+(linked?'<span class="pill">⚽ En Agenda</span>':"")+'</article>'}).join("")+'</div>':'<p class="muted">Sin partidos próximos en la caché. Abre Deportes para actualizar los partidos.</p>')+'</section>'}
function onThisDayCard(){const items=onThisDayItems(records("diary"),records("memories"),today());const day=(data.dayMemories||[]).filter(m=>m.date&&Number(m.date.slice(0,4))<Number(today().slice(0,4))&&m.date.slice(5)===today().slice(5));if(!items.length&&!day.length)return "";return '<section class="card on-this-day-card"><div class="section-head"><div><h3>🕰️ Tal día como hoy</h3><p>Recuerdos de años anteriores</p></div></div><div class="list">'+day.slice(0,5).map(m=>'<article class="item"><div class="item-main"><b class="item-title-link" data-go="recuerdos">📸 '+esc(dateText(m.date))+'</b><p class="item-detail">'+esc(m.note)+'</p></div></article>').join("")+items.slice(0,5).map(({kind,item,note,leapDayObserved})=>itemRow(item,kind==="diary"?"diary":"memories")+(leapDayObserved&&note?'<p class="muted">'+esc(note)+'</p>':"")).join("")+'</div></section>'}
function savedNewsCard(){const saved=Array.isArray(data.savedNews)?data.savedNews:[];if(!saved.length)return "";return '<section class="card saved-news-card"><div class="section-head"><div><h3>💾 Noticias guardadas</h3><p>Para leer cuando quieras</p></div></div><div class="list">'+saved.map(n=>'<article class="item"><div class="item-main"><b><a class="home-news-link" href="'+safeHttpUrl(n.url)+'" target="_blank" rel="noopener noreferrer">'+esc(n.title)+'</a></b><small>'+esc([n.source||"",n.date?dateText(String(n.date).slice(0,10)):""].filter(Boolean).join(" · "))+'</small><a href="'+safeHttpUrl(n.url)+'" target="_blank" rel="noopener noreferrer">Leer noticia ↗</a></div><div class="item-controls"><button class="item-action" data-unsave-news="'+esc(n.url)+'" aria-label="Quitar de guardadas: '+esc(n.title||"noticia")+'">×</button></div></article>').join("")+'</div></section>'}
function recipeFavoritesHtml(){const favs=favoriteRecipes(records("recipes"));if(!favs.length)return "";return '<div class="recipe-favorites">'+favs.map(r=>'<div class="recipe-favorite-row"><b>'+esc(r.title)+'</b><small>'+esc([r.prepMinutes?r.prepMinutes+" min de preparación":"",r.cookMinutes?r.cookMinutes+" min de cocción":"",r.servings?r.servings+" raciones":""].filter(Boolean).join(" · "))+'</small><button class="btn secondary" data-recipe-shop="'+esc(r.id)+'">＋ A la compra</button></div>').join("")+'</div>'}
async function addRecipeToShopping(id){const recipe=records("recipes").find(r=>r.id===id);if(!recipe){toast("No se encontró la receta.");return}const lines=String(recipe.ingredients||"").split(/\r?\n/).map(v=>v.trim()).filter(Boolean);if(!lines.length){toast("La receta no tiene ingredientes para añadir.");return}try{const items=buildShoppingPreview(lines,records("shopping").map(x=>x.title),records("pantry").map(x=>x.title));if(!items.length){toast("Los ingredientes ya están en la lista o en la despensa.");return}shoppingPreview=items;render();toast(items.length+" ingredientes listos para añadir. Revísalos y confirma.")}catch(error){console.warn("Receta a la compra:",error);toast("No se pudo preparar la lista: "+(error&&error.message||"error desconocido")+".")}}
/* REORG156-START · Mejoras generales A: grupos, favoritos, bloques de
   Inicio, saludo y buscador global. Funciones puras (sin DOM ni datos):
   reciben valores y devuelven valores saneados. Ocultar BLOQUES de
   Inicio sí; ocultar módulos NO (Josemi lo rechazó): todos los módulos
   siguen siempre en el directorio. */
const HOME_BLOCK_DEFS=[["favorites","⭐ Favoritos"],["quote","✦ Frase del día"],["alerts","🔔 Avisos y tarjetas del día"],["stats","📊 Resumen en cifras"],["agenda","📅 Tu agenda"],["tools","🧰 Tus herramientas (módulos)"],["photo","🖼️ Recuerdo en imágenes"],["info","☀ Tiempo y santoral"],["news","📰 Noticias"]];
function greetingForHour(h){return h>=5&&h<12?"Buenos días":h>=12&&h<21?"Buenas tardes":"Buenas noches"}
function homeBlockOrderNormalize(saved,legacy){
 const allowed=HOME_BLOCK_DEFS.map(x=>x[0]);
 if(Array.isArray(saved)&&saved.length)return [...new Set(saved.filter(x=>allowed.includes(x))),...allowed.filter(x=>!saved.includes(x))];
 const old=Array.isArray(legacy)?[...new Set(legacy.filter(x=>["photo","info","news"].includes(x)))]:[];
 return ["favorites","quote","alerts","stats","agenda","tools",...old,...["photo","info","news"].filter(x=>!old.includes(x))];
}
function homeBlocksHiddenNormalize(saved){
 const allowed=HOME_BLOCK_DEFS.map(x=>x[0]);
 return Array.isArray(saved)?[...new Set(saved.filter(x=>allowed.includes(x)))]:[];
}
function favoriteModulesNormalize(saved,recent,validIds){
 const valid=Array.isArray(validIds)?validIds:[];
 const clean=list=>Array.isArray(list)?[...new Set(list.filter(id=>valid.includes(id)&&id!=="home"))].slice(0,8):[];
 if(Array.isArray(saved))return clean(saved);
 const fromRecent=clean(recent);
 return fromRecent.length?fromRecent:clean(["calendar","oposiciones","medicines","finance"]);
}
/* REORG156-END */
function getHomeBlockOrder(){return homeBlockOrderNormalize(data.settings.homeBlockOrder,data.settings.homeWidgetOrder)}
function getHomeBlocksHidden(){return homeBlocksHiddenNormalize(data.settings.homeBlocksHidden)}
function getFavoriteModules(){return favoriteModulesNormalize(data.settings.favoriteModules,data.settings.recentModules,modules.map(m=>m.id)).map(id=>modules.find(m=>m.id===id)).filter(Boolean)}
function favoriteModulesCard(){
 const favs=getFavoriteModules();
 const body=favs.length?'<div class="favorite-modules-grid">'+favs.map(m=>'<button type="button" class="favorite-module" data-go="'+m.id+'" aria-label="Abrir '+esc(m.name)+'"><span aria-hidden="true">'+moduleIcon(m)+'</span><b>'+esc(BOTTOM_NAV_LABELS[m.id]||m.name)+'</b>'+(moduleCount(m.id)?'<small>'+esc(moduleCount(m.id))+'</small>':"")+'</button>').join("")+'</div>':'<p class="muted">Todavía no has elegido favoritos. Elige hasta 8 apartados para tenerlos aquí arriba.</p>';
 return '<section class="card favorite-modules-card"><div class="section-head"><div><h3>⭐ Tus favoritos</h3><p>Tus apartados más usados, a un toque</p></div><button type="button" class="btn secondary" data-go="space">Editar</button></div>'+body+'</section>';
}
function favoriteModulesPickerHtml(){
 const chosen=new Set(getFavoriteModules().map(m=>m.id));
 return '<section class="card favorite-picker-card" style="margin-top:16px"><h3>⭐ Favoritos de Inicio</h3><p class="muted">Elige hasta 8 apartados para verlos arriba en Inicio. Si no eliges ninguno, se muestran tus más recientes. Ningún módulo se oculta: todos siguen en «Módulos».</p><p class="pin-status"><b>'+chosen.size+' de 8 elegidos</b></p><div class="bottom-nav-options">'+modules.slice(1).map(m=>'<label class="bottom-nav-option"><input type="checkbox" data-favorite-module="'+m.id+'" '+(chosen.has(m.id)?"checked":"")+'><span aria-hidden="true">'+moduleIcon(m)+'</span><span>'+esc(m.name)+'</span></label>').join("")+'</div></section>';
}
function home(){
 setWelcomeTone();
 const pending=records("tasks").filter(x=>!x.done).length,upcoming=records("events").filter(x=>{for(let i=0;i<30;i++)if(eventCoversDate(x,addDaysKey(today(),i)))return true;return false}).length,habits=count("habits"),inc=records("transactions").filter(x=>x.type==="Ingreso").reduce((s,x)=>s+Number(x.amount||0),0),out=records("transactions").filter(x=>x.type==="Gasto").reduce((s,x)=>s+Number(x.amount||0),0);
 const backupStatus=globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.backupWarningStatus({lastBackupAt:data.settings.lastBackupAt,hasData:globalThis.MiDiaBackup97.hasUserData(data),todayIso:today(),reminderDays:effectiveBackupReminderDays(data.settings.backupReminderDays)}):{show:false,reason:"no-data",daysSinceLastBackup:null};
 /* Punto 4 (test.105): aviso de instantánea compartida a Archivos
    (>7 días), integrado con el de copia de 30 días: si este último ya
    se muestra, el de 7 días se calla para no duplicar. */
 const snapshotShareStatus=globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.snapshotShareWarningStatus?globalThis.MiDiaBackup97.snapshotShareWarningStatus({lastSnapshotSharedAt:data.settings.lastSnapshotSharedAt,lastBackupAt:data.settings.lastBackupAt,lastFilesCopyAt:data.settings.lastFilesCopyAt,hasData:globalThis.MiDiaBackup97.hasUserData(data),todayIso:today(),dismissedUntil:data.settings.snapshotShareWarningDismissedUntil,neverHintSeen:!!data.settings.snapshotShareHintSeenAt,backupWarningShowing:!!backupStatus.show}):{show:false};
 const now=new Date(),quote=sessionQuote||FALLBACK_QUOTES[0],quoteSaved=(data.favoriteQuotes||[]).includes(quote),dueTasks=records("tasks").filter(x=>!x.done&&x.date&&x.date<=today()).sort((a,b)=>(a.date||"").localeCompare(b.date||"")),widgets=data.settings.homeWidgets||{};
 document.getElementById("greeting").textContent=greetingForHour(now.getHours())+(data.settings.name?", "+data.settings.name:"");
 document.getElementById("dateLabel").textContent=now.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
 const quoteWidget=widgets.quote===false?"":'<section class="card motivation-card"><div><span class="motivation-kicker">✦ UN PENSAMIENTO PARA HOY</span><p class="motivation-quote motivation-quote--big">“'+esc(quote)+'”</p></div><button class="quote-favorite '+(quoteSaved?"is-favorite":"")+'" data-favorite-quote="'+esc(quote)+'" aria-label="'+(quoteSaved?"Quitar de":"Guardar en")+' favoritos">'+(quoteSaved?"♥":"♡")+'</button></section>';
 const photoWidget=widgets.photo===false?"":'<section class="card daily-photo-card"><div class="section-head"><div><h3>Un recuerdo en imágenes</h3><p>Una fotografía diferente cada día</p></div></div><div id="dailyPhotoOfDay" class="daily-photo-content"><small class="muted">Cargando fotografía…</small></div></section>';
 const weatherWidget=widgets.weather===false?"":'<section class="card"><h3>☀ Tiempo</h3><div id="weather" class="feature-card"><p>Consulta la previsión de donde estés en cada momento. Necesitas conexión para actualizarla; se conserva la última consulta en este dispositivo.</p><button class="btn secondary" data-action="weather">Actualizar</button></div></section>';
 const saintWidget=widgets.saint===false?"":'<section class="card"><h3>✦ Santoral</h3><div class="feature-card"><b>'+esc(saint())+'</b><p class="muted">Celebraciones destacadas; consulta por fecha o nombre en el módulo Santoral. No sustituye al calendario litúrgico oficial ni al Martirologio Romano.</p></div></section>';
 const infoWidgets=weatherWidget||saintWidget?heading("Información del día","Consulta el tiempo y la festividad de hoy")+'<div class="content-grid">'+weatherWidget+saintWidget+'</div>':"";
 const newsWidget=widgets.news===false?"":'<section class="card news-card"><h3>Noticias de hoy</h3><p class="muted">Tres noticias de Málaga y provincia, Andalucía y España. La consulta requiere conexión y conserva la última descarga.</p><div id="dailyNews"><p class="muted">Cargando titulares…</p></div></section>';
 const homeBlocks={favorites:favoriteModulesCard(),quote:quoteWidget,alerts:'<div id="storageQuotaAlert"></div>'+(globalThis.MiDiaBackup97&&quarantineEntries.length?globalThis.MiDiaBackup97.quarantineCardHtml(quarantineEntries):"")+(globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.backupWarningCardHtml(backupStatus,{lastBackupAt:data.settings.lastBackupAt,formatDate:function(iso){return dateText(iso)}}):"")+(globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.snapshotShareWarningCardHtml?globalThis.MiDiaBackup97.snapshotShareWarningCardHtml(snapshotShareStatus,{formatDate:function(iso){return dateText(iso)}}):"")+monthSummaryCard158()+advisorAlertsCard("home")+advisorTipCard()+releaseNotesCard()+lotteryWinCard()+lotteryDrawReminderCard()+quickActionsCard()+weeklySummaryCard()+favoriteTeamsCard()+tripCountdownCard()+recuerdosHomeCards()+hoyHaceCard159()+savedNewsCard()+remindersHomeCard()+habitRemindersHomeCard()+medicinesHomeCard()+birthdaysHomeCard()+docsHomeCard()+(dueTasks.length?'<section class="card due-alert-card"><div class="section-head"><div><h3 class="home-link" data-go="calendar" title="Toca para verlo en la Agenda">Para atender hoy</h3><p>Vencidas y con fecha de hoy</p></div><span class="pill">'+dueTasks.length+' pendientes</span></div>'+dueTasks.slice(0,5).map(x=>itemRow(x,"tasks")).join("")+(dueTasks.length>5?'<small class="muted home-link" data-go="calendar" title="Toca para verlas en la Agenda">Y '+(dueTasks.length-5)+' más en tu agenda ›</small>':"")+'</section>':""),stats:'<div class="stats-grid">'+stat("Tareas pendientes",pending,"✓","calendar")+stat("Próximos eventos",upcoming,"▦","calendar")+stat("Hábitos activos",habits,"◉","habits")+stat("Balance",money(inc-out),"€","finance")+'</div>',agenda:heading("Tu agenda","Un vistazo a lo que tienes por delante",addBtn("tasks","Nueva tarea"))+'<div class="content-grid"><section class="card"><h3 class="home-link" data-go="calendar" title="Toca para verlas en la Agenda">Próximas tareas</h3>'+list("tasks",5,dueTasks.map(x=>x.id))+'</section><section class="card"><h3 class="home-link" data-go="calendar" title="Toca para verlos en la Agenda">Próximos eventos</h3>'+list("events",5)+'</section></div>',tools:heading("Tus herramientas","Entra en cualquiera de tus espacios")+moduleGrid(),photo:photoWidget,info:infoWidgets,news:newsWidget};
 const hiddenBlocks=new Set(getHomeBlocksHidden());
 const largeOn=textScaleNormalize(data.settings.textScale,data.settings.textSize)>=120;return '<div class="home-access-bar home-access-bar--158"><button type="button" class="btn secondary" data-action="focus-study">🎯 Estudiar</button><button type="button" class="btn secondary" data-action="voice-shortcuts">🎤 Voz</button><button type="button" class="btn secondary" data-go="viaje158">✈️ Viaje</button><button type="button" class="btn secondary" data-go="resumen158">📅 Mi mes</button><button type="button" class="btn secondary" data-action="toggle-large-text" aria-pressed="'+largeOn+'">🔠 Letra grande: '+(largeOn?"activada":"desactivada")+'</button><span class="muted">Un toque para agrandar la letra de toda la app; el ajuste fino está en Ajustes → 🎨 Estilo y accesibilidad.</span></div>'+getHomeBlockOrder().filter(key=>!hiddenBlocks.has(key)).map(key=>homeBlocks[key]||"").join("");
}
function getHomeWidgetOrder(){const allowed=["quote","photo","info","news"],saved=data.settings.homeWidgetOrder;return Array.isArray(saved)?[...new Set(saved.filter(x=>allowed.includes(x))),...allowed.filter(x=>!saved.includes(x))]:allowed}
function homeWidgetOrderSettings(){
 const labels=Object.fromEntries(HOME_BLOCK_DEFS),order=getHomeBlockOrder(),hidden=new Set(getHomeBlocksHidden());
 return '<section class="card home-widget-order-card"><h3>Bloques de Inicio: mostrar, ocultar y ordenar</h3><p class="muted">Marca qué bloques se ven en Inicio y muévelos con ↑ ↓. Ocultar un bloque de Inicio no oculta ningún módulo: todos siguen en «Módulos».</p><div class="home-widget-order-list">'+order.map((key,index)=>'<div class="home-widget-order-row"><label class="home-block-toggle"><input type="checkbox" data-home-block-toggle="'+key+'" '+(hidden.has(key)?"":"checked")+'><span>'+esc(labels[key])+'</span></label><div><button class="item-action" data-home-block-move="'+key+':up" '+(index===0?"disabled":"")+' aria-label="Mover '+esc(labels[key])+' arriba">↑</button><button class="item-action" data-home-block-move="'+key+':down" '+(index===order.length-1?"disabled":"")+' aria-label="Mover '+esc(labels[key])+' abajo">↓</button></div></div>').join("")+'</div><div class="toolbar" style="margin-top:12px"><button class="btn secondary" data-action="reset-home-blocks">Restablecer Inicio</button></div></section>';
}
function count(k){return records(k).length}
function saint(){const now=arguments[0] instanceof Date?arguments[0]:new Date(),key=String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0"),entry=saintsCalendar.find(x=>x.date===key);if(entry)return entry.names.split(";").slice(0,3).join("; ");return "Consulta el santoral por fecha o nombre"}
function calendarPage(){
 const monthLabel=calendarDate.toLocaleDateString("es-ES",{month:"long",year:"numeric"});
 const periodLabel=calendarMode==="day"?calendarDate.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long",year:"numeric"}):calendarMode==="week"?(()=>{const start=new Date(calendarDate);start.setDate(start.getDate()-(start.getDay()+6)%7);const end=new Date(start);end.setDate(start.getDate()+6);return start.toLocaleDateString("es-ES",{day:"numeric",month:"short"})+" – "+end.toLocaleDateString("es-ES",{day:"numeric",month:"short",year:"numeric"})})():monthLabel;
 const modeButtons='<div class="toolbar calendar-modes" role="group" aria-label="Vista del calendario"><button type="button" class="btn '+(calendarMode==="month"?"primary":"secondary")+'" data-calendar-mode="month" aria-pressed="'+(calendarMode==="month")+'">Mes</button><button type="button" class="btn '+(calendarMode==="week"?"primary":"secondary")+'" data-calendar-mode="week" aria-pressed="'+(calendarMode==="week")+'">Semana</button><button type="button" class="btn '+(calendarMode==="day"?"primary":"secondary")+'" data-calendar-mode="day" aria-pressed="'+(calendarMode==="day")+'">Día</button></div>';
 const dayContent=(date)=>{const key=keyDate(date),tasks=records("tasks").filter(x=>x.date===key),events=records("events").filter(x=>eventCoversDate(x,key)),holidays=holidaysOn(key),shifts=records("shifts").filter(x=>x.date===key),matches=matchesForDate((data.settings.sportsHub||{}).cache||{},records("sports"),key,records("events")),pending=tasks.filter(x=>!x.done).length,completed=tasks.length-pending;return '<section class="calendar-agenda-day" data-calendar-date="'+key+'"><div class="calendar-agenda-date"><div><b>'+date.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"})+'</b><small class="calendar-day-summary">'+pending+' pendientes · '+completed+' completadas · '+events.length+' eventos · '+shifts.length+' turnos · '+matches.length+' '+plural(matches.length,"partido","partidos")+'</small></div><div class="toolbar"><button class="btn secondary" data-date-shift="'+key+'">＋ Turno</button><button class="btn secondary" data-date-event="'+key+'">＋ Evento</button></div></div>'+(holidays.length?'<div class="calendar-holiday">🎉 '+holidays.map(x=>esc(x.name)+' · '+esc(x.scope)).join(" / ")+'</div>':"")+'<div class="content-grid"><section class="card"><h3>Tareas <span class="pill">'+pending+' pendientes</span></h3>'+(tasks.length?'<div class="list">'+tasks.map(x=>itemRow(x,"tasks")).join("")+'</div>':empty("Sin tareas para este día."))+'</section><section class="card"><h3>Eventos y vacaciones</h3>'+(events.length?'<div class="list">'+events.map(x=>itemRow(x,"events")).join("")+'</div>':empty("Sin eventos para este día."))+'</section></div>'+(shifts.length?'<section class="card"><h3>Turnos y descansos</h3><div class="list">'+shifts.map(x=>'<div class="shift-agenda-row shift-kind-'+shiftKindClass(x.kind)+'">'+itemRow(x,"shifts")+'</div>').join("")+'</div></section>':"")+(matches.length?'\'<section class="card matches-day-card"><h3>Partidos y deportes <span class="pill">'+matches.length+'</span></h3><div class="list">'+matches.map(m=>'\'<article class="item match-row" data-match-detail="'+esc(m.id)+'" title="Toca para ver el detalle del partido"><div class="item-main"><b>'+esc(matchTitle(m))+'</b><small>'+esc([matchTimeText(m),m.competition||"",matchVenueText(m),m.result||""].filter(Boolean).join(" · "))+'</small></div><span class="pill">⚽ Partido</span></article>').join("")+'</div></section>':"")+'</section>'};
 let content="";
 if(calendarMode==="month"){
  const y=calendarDate.getFullYear(),m=calendarDate.getMonth(),first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate(),offset=(first+6)%7;
  let cells=["L","M","X","J","V","S","D"].map(x=>'<div class="weekday">'+x+'</div>').join("");
  for(let i=0;i<offset;i++)cells+='<div class="calendar-blank"></div>';
  for(let n=1;n<=days;n++){const date=new Date(y,m,n),key=keyDate(date),ev=records("events").filter(x=>eventCoversDate(x,key)).length,holiday=holidaysOn(key),tk=records("tasks").filter(x=>x.date===key&&!x.done).length,dayShifts=records("shifts").filter(x=>x.date===key),dayMatches=matchesForDate((data.settings.sportsHub||{}).cache||{},records("sports"),key,records("events")),kinds=[...new Set(dayShifts.map(x=>shiftKindClass(x.kind)))],vacation=records("events").some(x=>eventCoversDate(x,key)&&/vacacion|permiso/.test(normalizeText((x.category||"")+" "+(x.title||""))));const labels={morning:"Mañana",afternoon:"Tarde",night:"Noche",split:"Turno partido",work:"Trabajo",rest:"Descanso",vacation:"Vacaciones",holiday:"Festivo",other:"Otro"},dots=(holiday.length?'<span class="shift-dot shift-dot-holiday" title="Festivo" aria-label="Festivo"></span>':"")+(vacation?'<span class="shift-dot shift-dot-vacation" title="Vacaciones o permiso" aria-label="Vacaciones o permiso"></span>':"")+kinds.map(k=>'<span class="shift-dot shift-dot-'+k+'" title="'+labels[k]+'" aria-label="'+labels[k]+'"></span>').join("")+(dayMatches.length?'<span class="shift-dot shift-dot-match" title="Partido" aria-label="Partido"></span>':""),dayClass=kinds.length>1?"shift-mixed":kinds.length?"shift-"+kinds[0]:"";cells+='<button type="button" class="calendar-day '+(key===today()?"today ":"")+(key===keyDate(calendarDate)?"selected ":"")+(holiday.length?"has-holiday ":"")+(vacation?"has-vacation ":"")+dayClass+'" data-date="'+key+'" aria-pressed="'+(key===keyDate(calendarDate)?"true":"false")+'" aria-label="'+date.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"})+': '+ev+' eventos, '+tk+' tareas pendientes, '+dayShifts.length+' turnos, '+dayMatches.length+' partidos" title="'+date.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"})+'"><b>'+n+'</b>'+(dots?'<span class="shift-day-markers">'+dots+'</span>':"")+(holiday.length?'<small class="holiday-day-label">'+esc(holiday[0].name)+'</small>':"")+(ev||tk||dayShifts.length||dayMatches.length?'<small>'+ev+' eventos · '+tk+' tareas · '+dayShifts.length+' turnos'+(dayMatches.length?' · '+dayMatches.length+' '+plural(dayMatches.length,"partido","partidos"):"")+'</small>':"")+'</button>'}
  content='<div class="calendar-grid">'+cells+'</div>';
 }else if(calendarMode==="week"){
  const monday=new Date(calendarDate);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
  content='<div class="calendar-week-list">'+Array.from({length:7},(_,i)=>{const d=new Date(monday);d.setDate(monday.getDate()+i);return dayContent(d)}).join("")+'</div>';
 }else{content=dayContent(calendarDate)}
 const holYear=calendarDate.getFullYear(),holMonth=calendarDate.getMonth(),holInfo=globalThis.MiDiaYear?globalThis.MiDiaYear.holidayMonthInfo(holYear,holMonth):null,holList=holInfo?holInfo.holidays:[];
  const holidayPanel='<section class="card holiday-card"><div class="section-head"><div><h3>Festivos '+(holYear===2027?"oficiales":"calculados")+' de '+holYear+' · Andalucía y Marbella</h3><p>'+esc(holInfo?holInfo.note:"No hay datos de festivos en la app; eso no significa que no los haya.")+'</p></div></div>'+(holList.length?'<div class="holiday-list">'+holList.map(x=>'<div class="holiday-row"><b>'+dateText(x.date)+'</b><span>'+esc(x.name)+'</span><small>'+esc(x.scope)+'</small></div>').join("")+'</div>':'<p class="muted">'+esc(holInfo?holInfo.emptyMessage:"No hay datos de festivos para este mes en la app; eso no significa que no los haya.")+'</p>')+'<small class="muted">Añade tus vacaciones como evento con fecha de inicio y fin.</small><p><a href="https://www.juntadeandalucia.es/boja/2026/210/25.html" target="_blank" rel="noopener noreferrer">Resolución oficial de fiestas locales ↗</a> · <a href="https://www.juntadeandalucia.es/boja/2026/84/1" target="_blank" rel="noopener noreferrer">Calendario autonómico BOJA ↗</a></p></section>';
 return heading("Calendario y tareas","Consulta mensual, semanal o diaria; visualiza trabajo, descansos, vacaciones y festivos por colores",'<div class="toolbar">'+addBtn("tasks","Nueva tarea")+addBtn("events","Nuevo evento")+addBtn("shifts","Añadir turno")+'<button class="btn secondary" data-action="new-vacation">Añadir vacaciones</button><button class="btn secondary" data-go="shifts">Configurar ciclos</button></div>')+'<div class="card calendar-card"><div class="calendar-toolbar" role="group" aria-label="Navegar por el calendario"><button type="button" class="btn secondary" data-action="prev-month" aria-label="Periodo anterior">‹</button><b aria-live="polite">'+periodLabel+'</b><button type="button" class="btn secondary" data-action="next-month" aria-label="Periodo siguiente">›</button><button type="button" class="btn secondary" data-action="today-month">Hoy</button></div>'+modeButtons+'<div class="shift-calendar-legend" aria-label="Leyenda de colores"><span><i class="shift-dot shift-dot-morning"></i>Mañana</span><span><i class="shift-dot shift-dot-afternoon"></i>Tarde</span><span><i class="shift-dot shift-dot-night"></i>Noche</span><span><i class="shift-dot shift-dot-split"></i>Partido</span><span><i class="shift-dot shift-dot-work"></i>Trabajo</span><span><i class="shift-dot shift-dot-rest"></i>Descanso</span><span><i class="shift-dot shift-dot-holiday"></i>Festivo</span><span><i class="shift-dot shift-dot-vacation"></i>Vacaciones / permisos</span></div>'+content+'<div class="toolbar" style="margin-top:14px"><button class="btn secondary" data-action="import-ics">Importar .ics</button><button class="btn secondary" data-action="export">Exportar a Apple Calendar (.ics)</button></div><div id="calendarSyncRoot"></div></div>'+holidayPanel;
}
function habitStreak(id){const checks=data.habitChecks[id]||{};let cursor=new Date();if(!checks[keyDate(cursor)])cursor.setDate(cursor.getDate()-1);let streak=0;for(let i=0;i<366;i++){if(!checks[keyDate(cursor)])break;streak++;cursor.setDate(cursor.getDate()-1)}return streak}
function habitsPage(){const todayKey=today(),habitRows=records("habits").map(h=>{const checks=data.habitChecks[h.id]||{},done=!!checks[todayKey],days=Object.keys(checks).filter(d=>checks[d]).length,streak=habitCurrentStreak(checks,todayKey),best=habitBestStreak(checks),atRisk=habitStreakAtRisk(checks,todayKey);return '<article class="habit-row"><div><b>'+esc(h.title)+(h.sticker?' <span class="sticker-badge">'+esc(h.sticker)+'</span>':"")+'</b><small>'+esc(h.frequency||"Diario")+' · '+days+' '+plural(days,"día completado","días completados")+' · Racha: '+streak+' '+plural(streak,"día","días")+' · Mejor racha: '+best+' '+plural(best,"día","días")+'</small>'+(atRisk?'<small class="pill">⚠ Racha en peligro: marca hoy para no perderla</small>':"")+(h.goal?'<small>Objetivo: '+esc(h.goal)+'</small>':"")+'</div><button class="btn '+(done?"secondary":"primary")+'" data-habit="'+esc(h.id)+'">'+(done?"✓ Hecho hoy":"Marcar hoy")+'</button><button class="item-action" data-edit="habits:'+esc(h.id)+'">Editar</button><button class="item-action" data-delete="habits:'+esc(h.id)+'" aria-label="Eliminar hábito '+esc(h.title||"")+'">×</button></article>'}).join("");const total=records("habits").length,completed=records("habits").filter(h=>(data.habitChecks[h.id]||{})[todayKey]).length,weekCount=records("habits").reduce((sum,h)=>sum+Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-i);return !!(data.habitChecks[h.id]||{})[keyDate(d)]}).filter(Boolean).length,0);return heading("Hábitos y rutinas","Construye constancia y revisa tu evolución",addBtn("habits","Nuevo hábito"))+'<div class="stats-grid">'+stat("Hábitos",total,"◉")+stat("Completados hoy",completed,"✓")+stat("Pendientes hoy",total-completed,"○")+stat("Cumplimientos · 7 días",weekCount,"↗")+'</div><section class="card"><h3>Mi seguimiento de hoy</h3>'+(habitRows?'<div class="habit-list">'+habitRows+'</div>':empty("Añade tu primer hábito para comenzar a registrar tu constancia."))+'</section>'}
function financePage(){const month=today().slice(0,7),bs=billsSummary(records("bills"),today()),tx=records("transactions").filter(x=>(x.date||"").startsWith(month)),income=tx.filter(x=>x.type==="Ingreso").reduce((s,x)=>s+Number(x.amount||0),0),expenses=tx.filter(x=>x.type==="Gasto"),expense=expenses.reduce((s,x)=>s+Number(x.amount||0),0),cats=[...new Set(expenses.map(x=>x.category||"Otros"))];let bars=cats.map(c=>{const v=expenses.filter(x=>(x.category||"Otros")===c).reduce((s,x)=>s+Number(x.amount||0),0),pct=expense?Math.round(v/expense*100):0;return '<div class="budget-line"><div><b>'+esc(c)+'</b><span>'+money(v)+' · '+pct+'%</span></div><div class="progress"><span style="width:'+pct+'%"></span></div></div>'}).join("");const budgets=records("budgets").filter(b=>!b.month||b.month===month).map(b=>{const spent=expenses.filter(x=>(x.category||"")===b.title).reduce((s,x)=>s+Number(x.amount||0),0),pct=Number(b.amount)?Math.min(100,spent/Number(b.amount)*100):0;return '<div class="budget-line"><div><b>'+esc(b.title)+'</b><span>'+money(spent)+' / '+money(b.amount)+'</span></div><div class="progress"><span style="width:'+pct+'%"></span></div></div>'}).join("");const shared=expenses.filter(x=>x.split&&x.split!=="Sin reparto"),net=shared.reduce((sum,x)=>{const amount=Number(x.amount||0),ratio=x.split==="50 / 50"?.5:x.split==="Yo 100 %"?1:x.split==="Otra persona 100 %"?0:x.split==="Personalizado"?Math.max(0,Math.min(100,Number(x.splitPercent||50)))/100:0;return sum+amount*ratio-(x.paidBy==="Yo"?amount:0)},0);const balanceText=shared.length===0?"Sin gastos compartidos este mes":Math.abs(net)<.01?"Estáis equilibrados":net>0?"Te corresponde aportar "+money(net):"Te deben "+money(Math.abs(net));return heading("Gastos y presupuestos","Control mensual de ingresos, gastos, límites y reparto",'<div class="toolbar">'+addBtn("transactions","Movimiento")+'<button class="btn secondary" data-new="budgets">＋ Presupuesto</button><button class="btn secondary" data-action="scan-receipt" '+(receiptScanBusy?"disabled":"")+'>🧾 Escanear ticket</button><button class="btn secondary" data-action="scan-bill" '+(billScanBusy?"disabled":"")+'>🧾 Escanear factura</button><button class="btn secondary" data-action="export-csv">⬇ Exportar CSV</button><button class="btn secondary" data-action="whatsapp-share-finance">💬 Compartir resumen del mes</button></div>'+'<input id="receiptScanFile" type="file" accept="image/*" capture="environment" hidden><input id="billScanFile" type="file" accept="image/*" capture="environment" hidden>')+'<div class="stats-grid">'+stat("Ingresos del mes",money(income),"↗")+stat("Gastos del mes",money(expense),"↘")+stat("Balance",money(income-expense),"€")+stat("Movimientos",tx.length,"▤")+'</div><div class="content-grid"><section class="card"><h3>Movimientos de este mes</h3>'+list("transactions")+'</section><section class="card"><h3>Gastos por categoría</h3>'+(bars||empty("Registra gastos para ver el desglose."))+'</section></div><div id="finance96Root"></div><section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Presupuestos</h3><p>Límites del mes seleccionado</p></div><button class="btn secondary" data-new="budgets">＋ Añadir</button></div>'+(budgets||empty("Todavía no has creado presupuestos para este mes."))+'</section><section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Facturas y recibos</h3><p>'+(bs.unpaid?bs.unpaid+' sin pagar · '+money(bs.totalPending)+' pendientes'+(bs.overdue?' · '+bs.overdue+' vencidas':""):'Sin facturas pendientes')+'</p></div>'+addBtn("bills","Nueva factura")+'</div>'+list("bills")+'</section>'}function dailyQuestionCard(){if(!globalThis.MiDiaDiary96)return "";try{return globalThis.MiDiaDiary96.dailyQuestionCardHtml(globalThis.MiDiaDiary96.questionOfDay(today()),today())}catch(error){return ""}}
function diaryPage(){const anniversary=records("memories").filter(x=>x.date&&(globalThis.MiDiaDiary96?globalThis.MiDiaDiary96.anniversaryMatch(x.date,today()):x.date.slice(5)===today().slice(5)));const memories=anniversary.length?'<div class="list">'+anniversary.map(x=>itemRow(x,"memories")).join("")+'</div>':empty("Cuando guardes recuerdos con fecha, aparecerán aquí en su aniversario.");const notes=Array.isArray(data.voiceNotes)?data.voiceNotes:[];const voiceRows=notes.length?'<div class="voice-note-list">'+notes.slice().sort((a,b)=>(b.createdAt||"").localeCompare(a.createdAt||"")).map(note=>'<article class="voice-note-row"><div><b>'+esc(note.title)+'</b><small>'+dateText((note.createdAt||"").slice(0,10))+' · '+Math.floor(Number(note.duration||0)/60)+' min '+(Number(note.duration||0)%60)+' s</small></div><div class="toolbar"><button class="btn secondary" data-play-voice-note="'+esc(note.id)+'">▶ Reproducir</button><button class="item-action" data-delete-voice-note="'+esc(note.id)+'">Eliminar</button></div></article>').join("")+'</div>':empty("Todavía no has grabado notas de voz.");return heading("Diario y recuerdos","Tus pensamientos, experiencias y momentos importantes",'<div class="toolbar">'+addBtn("entries","Nueva entrada")+'<button class="btn secondary" data-new="memories">＋ Recuerdo</button></div>')+dailyQuestionCard()+'<div class="content-grid"><section class="card"><h3>Diario personal</h3>'+list("diary")+'</section><section class="card"><h3>Recuerdos especiales</h3>'+list("memories")+'</section></div><section class="card voice-notes-card"><div class="section-head"><div><h3>Notas de voz</h3><p>Grabaciones de audio cifradas y guardadas en este dispositivo</p></div><span class="pill">Privado</span></div><div class="field"><label for="voiceNoteTitle">Título de la grabación</label><input id="voiceNoteTitle" maxlength="120" placeholder="Ej. Idea para el viaje, recuerdo…"></div><div class="toolbar"><button class="btn primary" data-action="toggle-voice-recording">'+(voiceRecorder?'■ Detener y guardar':'● Grabar nota de voz')+'</button><small class="muted">'+(voiceRecorder?'Grabando… pulsa detener para guardar.':'Necesita permiso de micrófono. La grabación no sale del dispositivo.')+'</small></div>'+voiceRows+'</section><section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Galería de fotos y vídeos</h3><p class="muted">Tus fotografías y vídeos privados, guardados cifrados en este dispositivo.</p></div><button class="btn primary" data-action="add-gallery-media">＋ Añadir fotos</button></div><input id="galleryMediaPicker" type="file" accept="image/*,video/*" multiple hidden><div id="memoryGallery" class="photo-gallery"><small class="muted">Cargando fotografías…</small></div></section><section class="card" style="margin-top:16px"><h3>Un día como hoy</h3>'+memories+'</section>'}
function shoppingPage(){const _now=new Date(),limitKey=keyDate(new Date(_now.getFullYear(),_now.getMonth(),_now.getDate()+7)),open=records("shopping").filter(x=>!x.done).length,done=records("shopping").filter(x=>x.done).length,soon=records("pantry").filter(x=>x.expiryDate&&x.expiryDate<=limitKey).length;return heading("Compras y menús","Prepara la compra, organiza comidas y controla tu despensa",'<div class="toolbar">'+addBtn("shopping","Añadir producto")+'<button class="btn secondary" data-action="generate-shopping-list">Generar compra desde recetas</button>'+addBtn("pantry","Añadir a despensa")+'</div>')+'<div class="stats-grid">'+stat("Por comprar",open,"□")+stat("Comprados",done,"✓")+stat("Comidas planificadas",count("meals"),"◷")+stat("En despensa",count("pantry"),"▤")+'</div>'+shoppingPreviewCard()+dietShopNoticeCard()+'<div class="content-grid"><section class="card"><h3>Lista de la compra</h3>'+list("shopping")+'</section><section class="card"><div class="section-head"><div><h3>Plan de comidas</h3></div>'+addBtn("meals","Nueva comida")+'</div>'+list("meals")+'</section></div><section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Mi recetario</h3><p>Guarda ingredientes y preparación</p></div>'+addBtn("recipes","Nueva receta")+'</div>'+recipeFavoritesHtml()+list("recipes")+'</section><section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Dietas y pautas alimentarias</h3><p>Guarda la foto o el PDF original y, con «Ingredientes a la compra», pasa sus ingredientes a tu lista tras revisarlos</p></div>'+addBtn("dietPlans","Añadir dieta")+'</div>'+list("dietPlans")+'</section><section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Despensa y caducidades</h3><p>'+(soon?soon+" productos caducan o vencen en los próximos siete días":"Controla existencias y fechas de caducidad")+'</p></div></div>'+list("pantry")+'</section>'}
async function createWhatsAppTemplate(){const next=records("lessons").filter(x=>x.status==="Programada"&&x.date>=today()).sort((a,b)=>(a.date||"").localeCompare(b.date||""))[0];if(!window.MiDiaWhatsAppShare){toast("No se ha podido cargar el componente para compartir por WhatsApp.");return}const text=window.MiDiaWhatsAppShare.buildClassReminderText(next,{money:money,dateText:dateText,formatTime:formatTime24});await window.MiDiaWhatsAppShare.openWhatsAppShare(text,{confirm:confirmDialog,toast:toast});}
/* === Funciones puras (probadas con node --test) === */
/* PURE-START */
function parseReceiptText(text){
 const lines=String(text||"").split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 function amountsOf(line){
   const re=/(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2}|\d+)/g;
   const out=[];let m;
   while((m=re.exec(line))!==null){
     const raw=m[1].replace(/\s/g,"");
     let v,dec=false;
     if(/,\d{2}$/.test(raw)){v=Number(raw.replace(/\./g,"").replace(",","."));dec=true}
     else if(/\.\d{2}$/.test(raw)){v=Number(raw);dec=true}
     else v=Number(raw);
     if(Number.isFinite(v)&&v>0)out.push({v:v,dec:dec});
   }
   return out;
 }
 let merchant="";
 for(const line of lines){
   if(/\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/.test(line))continue;
   if(!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(line))continue;
   merchant=line.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .&'\-]/g,"").trim().slice(0,60);
   if(merchant)break;
 }
 let total=null;
 for(const line of lines){
   if(/total/i.test(line)){
     const am=amountsOf(line);
     if(am.length){total=am[am.length-1].v;break}
   }
 }
 if(total==null){
   let best=0;
   for(const line of lines){
     if(/\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/.test(line))continue;
     if(/iva|impuesto|cambio|efectivo|tarjeta|subtotal|descuento/i.test(line))continue;
     for(const a of amountsOf(line))if(a.dec&&a.v>best&&a.v<=100000)best=a.v;
   }
   if(best>0)total=best;
 }
 return {merchant:merchant||"",total:total,category:"Compras"};
}
function cleanIngredientName(s){
 return String(s||"").trim().replace(/^de\s+/i,"").replace(/\s+/g," ").trim();
}
function parseShoppingIngredient(line){
 const s=String(line||"").trim();
 const m=s.match(/^(\d+(?:[.,]\d+)?)\s*(kg|gramos?|g|mg|litros?|l|mililitros?|ml|cl|dl|unidades?|uds?\.?|piezas?|filetes?|rodajas?|rebanadas?|lonchas?|hojas?|dientes?|cucharadas?|cucharaditas?|tazas?|pizcas?|manojos?|latas?|botes?|paquetes?|bolsas?)?\s*(?:de\s+)?(.+)$/i);
 if(!m)return {qty:1,unit:"",name:cleanIngredientName(s)};
 const qty=Number(m[1].replace(",","."));
 const unit=(m[2]||"").toLowerCase().replace(/\.$/,"");
 const name=cleanIngredientName(m[3]||"");
 return {qty:Number.isFinite(qty)&&qty>0?qty:1,unit:unit,name:name};
}
function buildShoppingPreview(ingredientLines,existingTitles,pantryTitles){
 const norm=function(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()};
 const existing=new Set((existingTitles||[]).map(norm));
 const pantry=new Set((pantryTitles||[]).map(norm));
 const grouped={},order=[];
 for(const raw of ingredientLines||[]){
   const text=typeof raw==="string"?raw:raw.text;
   const note=typeof raw==="string"?"":(raw.note||"");
   const p=parseShoppingIngredient(text);
   if(!p.name)continue;
   const key=norm(p.name);
   if(!key||existing.has(key)||pantry.has(key))continue;
   const gkey=key+"|"+p.unit;
   if(!grouped[gkey]){grouped[gkey]={title:p.name,qty:0,unit:p.unit,category:"Receta",notes:[]};order.push(gkey)}
   grouped[gkey].qty+=p.qty;
   if(note&&grouped[gkey].notes.indexOf(note)<0)grouped[gkey].notes.push(note);
 }
 return order.map(function(k){
   const it=grouped[k];
   const qtyText=(it.qty%1===0?String(it.qty):String(it.qty).replace(".",","))+(it.unit?" "+it.unit:"");
   return {title:it.title,qty:it.qty,unit:it.unit,qtyText:qtyText,category:it.category,notes:it.notes.join("; ")};
 });
}
/* --- Ingredientes desde una dieta (polish107) ---
   Parser puro y conservador del texto extraído en local de la foto o el
   PDF de una dieta. Solo acepta líneas que parecen ingredientes:
   cantidad/unidad al principio o al final, viñetas cortas o líneas de
   una sección «Ingredientes». Fuera: días, comidas, cabeceras,
   instrucciones largas o con verbos de cocina, datos nutricionales y
   fechas. No trocea menús semanales en prosa («Desayuno: café con
   leche y tostada»): eso se declara en la vista previa y se puede
   añadir a mano. Agrupa y suma igual que buildShoppingPreview y, como
   ese patrón, no reañade lo que ya está en la lista ni en la despensa;
   a diferencia de él, lo declara en already/inPantry para enseñarlo. */
function parseDietIngredients(text,existingTitles,pantryTitles){
 const norm=function(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim()};
 const titleSet=function(titles){const s=new Set();for(const t of titles||[]){const n=norm(t);if(n)s.add(n);const p=norm(parseShoppingIngredient(String(t||"")).name);if(p)s.add(p)}return s};
 const existing=titleSet(existingTitles),pantry=titleSet(pantryTitles);
 const DAYS=/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(\s+(desayuno|comida|cena|merienda|almuerzo))?$/;
 const MEALS=/^(desayuno|media manana|almuerzo|comida|merienda|cena|recena|antes de dormir)$/;
 const HEADERS=/^(dieta|pauta( alimentaria)?|menu( semanal)?|plan( alimentario| de comidas)?|semana( \d+)?|dia \d+|fecha|paciente|nombre|profesional|nutricionista|clinica|centro|telefono|email|correo|pagina \d+|objetivo|peso|altura|edad|kcal|calorias( totales)?|total|importante|recuerda|nota|notas|observaciones|recomendaciones|consejos|advertencias|preparacion|elaboracion|instrucciones|modo de empleo|alimentos (a evitar|prohibidos|permitidos)|evitar|prohibido|permitido)\b/;
 const VERBS=/\b(cocer|cocinar|hervir|mezclar|anadir|agregar|calentar|freir|hornear|batir|cortar|pelar|servir|preparar|evitar|consumir|beber|tomar|dejar|reposar|escurrir|saltear|asar|guisar|triturar|remover|incorporar|verter|disolver|macerar|condimentar|sazonar|repartir|alternar|sustituir|limitar|reducir|aumentar|mantener|realizar|hacer|poner|echar|llenar|vaciar|comprar|guardar|conservar|congelar|descongelar)\b/;
 const NUTRITION=/\b(kcal|calorias|proteinas|hidratos|carbohidratos|grasas|fibra|azucares|colesterol|sodio|indice glucemico)\b/;
 const UNITS="kg|gramos?|g|mg|litros?|l|mililitros?|ml|cl|dl|unidades?|uds?\\.?|piezas?|filetes?|rodajas?|rebanadas?|lonchas?|hojas?|dientes?|cucharadas?|cucharaditas?|tazas?|pizcas?|manojos?|latas?|botes?|paquetes?|bolsas?";
 const QTY_WORDS={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,media:0.5,medio:0.5,cuarto:0.25};
 function cleanName(s){
  let name=String(s||"").replace(/\([^)]*\)/g," ").replace(/\s+/g," ").trim();
  name=name.replace(/^(de|del|la|el|los|las)\s+/i,"").replace(/[.,;:]+$/,"").trim();
  name=name.replace(/\s+al gusto$/i,"").trim();
  if(name)name=name.charAt(0).toUpperCase()+name.slice(1);
  return name;
 }
 function validName(name){
  const n=norm(name);
  if(!n||n.length<2||n.length>60)return false;
  const words=n.split(" ");
  if(words.length>7)return false;
  if(!/[a-z]/.test(n))return false;
  if(DAYS.test(n)||MEALS.test(n)||HEADERS.test(n))return false;
  if(/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo|desayuno|almuerzo|comida|merienda|cena|recena)\b/.test(n))return false;
  if(VERBS.test(n)||NUTRITION.test(n))return false;
  if(/^(minutos?|horas?|segundos?|dias?|semanas?|meses|anos?|veces|raciones?|personas?)\b/.test(n))return false;
  if(/\d{1,2}[\/-]\d{1,2}/.test(n)||/@|https?:|www\./.test(n))return false;
  if((n.match(/\d/g)||[]).length>n.length/3)return false;
  return true;
 }
 function qtyTextOf(qty,unit){
  if(qty==null)return "";
  const q=qty%1===0?String(qty):String(qty).replace(".",",");
  return q+(unit?" "+unit:"");
 }
 /* Un segmento -> {title,qty,unit} o null. context: {bullet,section,list} */
 function parseSegment(raw,context){
  let s=String(raw||"").replace(/\s+/g," ").trim().replace(/^[☐☑✓✔]\s*/,"").trim();
  if(!s||s.length>90)return null;
  const n=norm(s).replace(/[:.\-]+$/,"").trim();
  if(!n||DAYS.test(n)||MEALS.test(n)||HEADERS.test(n))return null;
  if(/^\[pagina \d+\]$/.test(n)||/^\d+$/.test(n))return null;
  if(s.split(" ").length>12)return null;
  let qty=null,unit="",name="";
  const frac=s.match(/^(\d+)\s*\/\s*(\d+)\s*(?:de\s+)?(.+)$/);
  const wordQty=s.match(new RegExp("^(un|una|uno|dos|tres|cuatro|cinco|seis|media|medio|cuarto)\\s+("+UNITS+")?\\s*(?:de\\s+)?(.+)$","i"));
  const numQty=s.match(/^\d+(?:[.,]\d+)?\s*(?:kg|gramos?|g|mg|litros?|l|mililitros?|ml|cl|dl|unidades?|uds?\.?|piezas?|filetes?|rodajas?|rebanadas?|lonchas?|hojas?|dientes?|cucharadas?|cucharaditas?|tazas?|pizcas?|manojos?|latas?|botes?|paquetes?|bolsas?)?\s+(?:de\s+)?.+$/i)||s.match(/^\d+(?:[.,]\d+)?\s*(?:kg|gramos?|g|mg|litros?|l|ml|cl|dl)\s*(?:de\s+)?.+$/i);
  if(frac&&Number(frac[2])>0){
   const rest=parseShoppingIngredient("1 "+frac[3]);
   qty=Number(frac[1])/Number(frac[2]);unit=rest.unit;name=cleanName(rest.name);
  }else if(wordQty&&(wordQty[2]||context.bullet||context.section||context.list)){
   /* «un yogur» solo cuenta como ingrediente en lista/sección: en
      prosa («una dieta equilibrada…») no debe entrar. Con unidad
      («una cucharada de aceite») cuenta siempre. */
   qty=QTY_WORDS[norm(wordQty[1])];unit=(wordQty[2]||"").toLowerCase().replace(/\.$/,"");name=cleanName(wordQty[3]);
  }else if(numQty){
   const p=parseShoppingIngredient(s);
   qty=p.qty;unit=p.unit;name=cleanName(p.name);
  }else{
   const tail=s.match(new RegExp("^(.+?)\\s*[:\\-–—(]\\s*(\\d+(?:[.,]\\d+)?)\\s*("+UNITS+")?\\s*\\)?$","i"))||s.match(new RegExp("^(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s+("+UNITS+")$","i"));
   if(tail){
    qty=Number(tail[2].replace(",","."));unit=(tail[3]||"").toLowerCase().replace(/\.$/,"");name=cleanName(tail[1]);
   }else if(context.bullet||context.section||context.list){
    if(s.split(" ").length>7)return null;
    name=cleanName(s);
   }else return null;
  }
  if(!validName(name))return null;
  if(qty!=null&&(!Number.isFinite(qty)||qty<=0||qty>100000))return null;
  return {title:name,qty:qty,unit:unit};
 }
 const grouped={},order=[],already=[],inPantry=[];
 function addParsed(p){
  if(!p)return;
  const key=norm(p.title);
  if(existing.has(key)){if(!already.some(t=>norm(t)===key))already.push(p.title);return}
  if(pantry.has(key)){if(!inPantry.some(t=>norm(t)===key))inPantry.push(p.title);return}
  const gkey=key+"|"+p.unit;
  if(!grouped[gkey]){
   /* «- arroz» tras «200 g de arroz» es el mismo producto: no se crea
      una segunda fila sin cantidad. Y al revés, la cantidad adopta la
      fila sin cantidad ya creada. Con cantidades en unidades distintas
      (500 gramos y 200 g) se mantienen filas separadas, como en menús. */
   const sameName=order.map(k=>grouped[k]).find(g=>norm(g.title)===key);
   if(sameName&&p.qty==null)return;
   if(sameName&&sameName.qty==null){sameName.unit=p.unit;sameName.qty=p.qty;return}
   grouped[gkey]={title:p.title,qty:null,unit:p.unit};order.push(gkey);
  }
  const g=grouped[gkey];
  if(p.qty!=null)g.qty=(g.qty==null?0:g.qty)+p.qty;
 }
 function addLine(line,context){
  const segments=String(line||"").split(";");
  for(const seg of segments){
   const parts=seg.split(",");
   const commaList=context.list||parts.length>=3||parts.some(part=>/^\s*\d/.test(part));
   if(parts.length>1&&commaList&&(context.section||context.list||context.bullet||parts.some(part=>/^\s*\d/.test(part)))){
    for(const part of parts)addParsed(parseSegment(part,context));
   }else addParsed(parseSegment(seg,context));
  }
 }
 let inSection=false,skipSection=false;
 const lines=String(text||"").split(/\r?\n/).slice(0,2000);
 for(const rawLine of lines){
  const line=String(rawLine||"").replace(/\s+/g," ").trim();
  if(!line)continue;
  const n=norm(line);
  if(/^\[pagina \d+\]$/.test(n))continue;
  const sectionHead=line.match(/^(ingredientes|lista de la compra|alimentos necesarios|compra)\b\s*[:.\-]?\s*(.*)$/i);
  if(sectionHead){
   inSection=true;skipSection=false;
   if(sectionHead[2])addLine(sectionHead[2],{bullet:false,section:true,list:true});
   continue;
  }
  if(DAYS.test(n.replace(/[:.\-]+$/,""))||MEALS.test(n.replace(/[:.\-]+$/,""))){inSection=false;skipSection=false;continue}
  if(HEADERS.test(n.replace(/[:.\-]+$/,""))&&line.length<=60){
   inSection=false;
   /* «Alimentos a evitar», preparación o recomendaciones: sus viñetas
      NO son compra. Se salta la sección hasta el siguiente día,
      comida o sección de ingredientes. */
   if(/^(preparacion|elaboracion|instrucciones|recomendaciones|observaciones|consejos|advertencias|notas?|alimentos (a evitar|prohibidos)|evitar|prohibido|modo de empleo)\b/.test(n))skipSection=true;
   continue;
  }
  if(skipSection)continue;
  const bulletMatch=line.match(/^[•·▪◦*\-–—]\s+(.+)$/)||line.match(/^\d{1,2}[.)]\s+(.+)$/);
  if(bulletMatch){addLine(bulletMatch[1],{bullet:true,section:inSection,list:false});continue}
  addLine(line,{bullet:false,section:inSection,list:false});
 }
 const items=order.slice(0,200).map(function(k){
  const g=grouped[k];
  return {title:g.title,qty:g.qty,unit:g.unit,qtyText:qtyTextOf(g.qty,g.unit),category:"Otros",notes:""};
 });
 return {items:items,already:already,inPantry:inPantry,detected:items.length+already.length+inPantry.length};
}
const NEWS_AUTO_REFRESH_MS=60*60*1000;
const NEWS_ROBOT_MAX_AGE_MS=6*3600000;
function newsAutoRefreshDue(savedAtMs, nowMs){
 if(globalThis.MiDiaNews96&&globalThis.MiDiaNews96.newsCacheStatus)return globalThis.MiDiaNews96.newsCacheStatus(savedAtMs,nowMs,NEWS_AUTO_REFRESH_MS).refreshDue;
 const age=(savedAtMs==null||savedAtMs===undefined||savedAtMs==="")?Infinity:nowMs-Number(savedAtMs);
 return age>=NEWS_AUTO_REFRESH_MS;
}
function isUsableRobotNews(doc, nowMs){
 if(globalThis.MiDiaNews96&&globalThis.MiDiaNews96.robotNewsStatus)return globalThis.MiDiaNews96.robotNewsStatus(doc,nowMs,NEWS_ROBOT_MAX_AGE_MS).usable;
 if(!doc||doc.version!==1)return false;
 const generated=Date.parse(doc.generatedAt||"");
 if(!Number.isFinite(generated))return false;
 const age=nowMs-generated;
 if(age<0||age>NEWS_ROBOT_MAX_AGE_MS)return false;
 const sections=doc.home&&Array.isArray(doc.home.sections)?doc.home.sections:[];
 return sections.some(section=>Array.isArray(section.items)&&section.items.length>0);
}

/* --- Funciones puras del Asesor · 2026-12-10 (versión 2.0.0-test.94) ---
   Se prueban en node sin DOM: importes en formato es-ES, categoría de un
   gasto por palabra clave, detección de preguntas de seguimiento y
   extracción de fecha y hora de una frase. */
function parseEsAmount(text){
 const s=String(text||"").replace(/[€\s ]/g,"").trim();
 if(!s)return null;
 const m=s.match(/^(\d{1,3}(?:\.\d{3})*,\d{1,2}|\d+,\d{1,2}|\d+\.\d{2}|\d+)$/);
 if(!m)return null;
 const raw=m[1];
 let v;
 if(/,\d{1,2}$/.test(raw))v=Number(raw.replace(/\./g,"").replace(",","."));
 else v=Number(raw);
 return Number.isFinite(v)?v:null;
}
const ADVISOR_EXPENSE_CATEGORIES=[
 ["comida","Alimentación"],["alimentacion","Alimentación"],["supermercado","Alimentación"],["mercado","Alimentación"],["restaurante","Alimentación"],["cena","Alimentación"],["desayuno","Alimentación"],["almuerzo","Alimentación"],
 ["transporte","Transporte"],["gasolina","Transporte"],["autobus","Transporte"],["tren","Transporte"],["taxi","Transporte"],["parking","Transporte"],["aparcamiento","Transporte"],
 ["ocio","Ocio"],["cine","Ocio"],["teatro","Ocio"],["concierto","Ocio"],
 ["casa","Vivienda"],["alquiler","Vivienda"],["hipoteca","Vivienda"],
 ["luz","Servicios"],["agua","Servicios"],["internet","Servicios"],["telefono","Servicios"],["movil","Servicios"],
 ["salud","Salud"],["farmacia","Salud"],["medico","Salud"],["dentista","Salud"],
 ["ropa","Compras"],["compras","Compras"],["regalo","Compras"],
 ["educacion","Educación"],["libro","Educación"],["curso","Educación"],
 ["trabajo","Trabajo"]
];
function advisorExpenseCategory(q){
 const n=String(q||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 for(const pair of ADVISOR_EXPENSE_CATEGORIES){if(new RegExp("\\b"+pair[0]+"\\b").test(n))return pair[1]}
 return "Otros";
}
function parseAdvisorExpense(q){
 const raw=String(q||"").trim();
 const amountMatch=raw.match(/(\d{1,3}(?:[.\s]\d{3})*,\d{1,2}|\d+,\d{1,2}|\d+\.\d{2}|\d+)\s*(?:€|euros?)?/);
 const amount=amountMatch?parseEsAmount(amountMatch[1]):null;
 if(amount==null||amount<=0)return null;
 const category=advisorExpenseCategory(raw);
 const catWord=(ADVISOR_EXPENSE_CATEGORIES.find(pair=>new RegExp("\\b"+pair[0]+"\\b").test(String(raw||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()))||[])[0];
 let title=raw.replace(/^(apunta|anota|registra|crea|añade|anade)\s+(un\s+)?(gasto\s+)?(de\s+)?/i,"");
 if(amountMatch)title=title.replace(amountMatch[0],"");
 title=title.trim();
 if(catWord)title=title.replace(new RegExp("^(en|de)\\s+"+catWord+"\\b","i"),"").trim();
 title=title.replace(/^\s*(en|de|para)\s+/i,"").replace(/^[.:;,\-–—]\s*/,"").replace(/\s+/g," ").trim();
 if(!title)title="Gasto en "+(catWord||category.toLowerCase());
 return {amount:amount,category:category,title:title.charAt(0).toUpperCase()+title.slice(1)};
}
function advisorDetectFollowUp(q){
 const n=String(q||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[¿?¡!.,]/g," ").replace(/\s+/g," ").trim();
 const isFollow=/^(y|eso|esto|entonces)\b/.test(n)||/\beso\b/.test(n);
 if(!isFollow)return null;
 if(/\b(semana pasada|semana anterior)\b/.test(n))return {kind:"prev-period",period:"last-week"};
 if(/\b(mes pasado|mes anterior)\b/.test(n))return {kind:"prev-period",period:"last-month"};
 if(/\bayer\b/.test(n))return {kind:"prev-period",period:"yesterday"};
 if(/\b(cuanto|cuanta|cuantos|cuantas)\b/.test(n)||/\ben total\b/.test(n))return {kind:"total",period:null};
 if(/\b(detalle|desglose|desglosame|detallame|cuales|que mas|que hay)\b/.test(n)||/^(y )?(eso|esto)$/.test(n))return {kind:"detail",period:null};
 if(/^y /.test(n))return {kind:"detail",period:null};
 return null;
}
function advisorParseDateTime(q,now){
 const d=now&&typeof now.getTime==="function"?new Date(now):new Date();
 const keyDateLocal=x=>x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0");
 const n=String(q||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const timeMatch=n.match(/a las (\d{1,2})(?::(\d{2}))?/);
 const hh=timeMatch?String(Number(timeMatch[1])).padStart(2,"0"):"09";
 const mm=timeMatch?String(Number(timeMatch[2]||0)).padStart(2,"0"):"00";
 let date=null,label="";
 const addDays=k=>{const x=new Date(d);x.setDate(x.getDate()+k);return keyDateLocal(x)};
 if(/pasado manana/.test(n)){date=addDays(2);label="pasado mañana"}
 else if(/manana/.test(n)){date=addDays(1);label="mañana"}
 else if(/\bhoy\b/.test(n)){date=keyDateLocal(d);label="hoy"}
 else{const days=["domingo","lunes","martes","miercoles","jueves","viernes","sabado"];const m=n.match(new RegExp("\\b("+days.join("|")+")\\b"));if(m){const target=days.indexOf(m[1]),x=new Date(d);let diff=(target-x.getDay()+7)%7;if(diff===0)diff=7;x.setDate(x.getDate()+diff);date=keyDateLocal(x);label="el "+m[1]}}
 let text=String(q||"").trim();
 text=text.replace(/^(ponme|pon|crea|hazme|anade|añade|apunta|registra|recuerdame|avisame)?\s*(un\s+|una\s+)?(recordatorio|tarea)( para| de)?\s*/i,"").replace(/^recu[eé]rdame( que)?\s*/i,"").replace(/^av[ií]same( de| para| cuando)?\s*/i,"").replace(/a las \d{1,2}(?::\d{2})?/i,"").replace(/\b(pasado ma[ñn]ana|ma[ñn]ana|hoy)\b/i,"").replace(/\b(el\s+)?(domingo|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado)\b/i,"").replace(/^[:\-–—]\s*/,"").replace(/^para\s+/i,"").replace(/\s+/g," ").trim();
 return {date:date,label:label,hh:hh,mm:mm,text:text};
}

/* --- Funciones puras test.95: pasos de tareas, rachas de hábitos, vacaciones, turnos, facturas, metas, equipos favoritos, tal día como hoy, noticias guardadas, recetas favoritas --- */
function taskStepsProgress(task){const steps=Array.isArray(task&&task.steps)?task.steps:[];return {done:steps.filter(s=>s&&s.done).length,total:steps.length}}
function addTaskStep(task,text){const steps=Array.isArray(task&&task.steps)?task.steps.slice():[];const t=String(text==null?"":text).trim();if(!t)return steps;steps.push({text:t.slice(0,120),done:false});return steps}
function toggleTaskStep(task,index){const steps=Array.isArray(task&&task.steps)?task.steps.slice():[];if(index<0||index>=steps.length)return steps;steps[index]=Object.assign({},steps[index],{done:!steps[index].done});return steps}
function removeTaskStep(task,index){const steps=Array.isArray(task&&task.steps)?task.steps.slice():[];if(index<0||index>=steps.length)return steps;steps.splice(index,1);return steps}
function habitCurrentStreak(checks,todayIso){const c=checks||{};const cursor=new Date(String(todayIso||"").slice(0,10)+"T12:00:00");if(!c[String(todayIso||"").slice(0,10)])cursor.setDate(cursor.getDate()-1);let streak=0;for(let i=0;i<366;i++){const k=cursor.getFullYear()+"-"+String(cursor.getMonth()+1).padStart(2,"0")+"-"+String(cursor.getDate()).padStart(2,"0");if(!c[k])break;streak++;cursor.setDate(cursor.getDate()-1)}return streak}
function habitBestStreak(checks){const days=Object.keys(checks||{}).filter(d=>checks[d]).sort();let best=0,run=0,prev=null;for(const d of days){const cur=new Date(d+"T12:00:00");if(prev&&Math.round((cur-prev)/86400000)===1)run++;else run=1;if(run>best)best=run;prev=cur}return best}
function habitStreakAtRisk(checks,todayIso){const t=String(todayIso||"").slice(0,10);return !checks[t]&&habitCurrentStreak(checks,t)>0}
function vacationDaysBetween(startIso,endIso){if(!startIso||!endIso)return 0;const a=new Date(startIso+"T12:00:00"),b=new Date(endIso+"T12:00:00");if(isNaN(a)||isNaN(b)||b<a)return 0;return Math.round((b-a)/86400000)+1}
function vacationBalance(perYear,requests){const list=Array.isArray(requests)?requests:[];const days=r=>(Number(r.days)||vacationDaysBetween(r.startDate,r.endDate))||0;const used=list.filter(r=>r.status==="Disfrutado").reduce((s,r)=>s+days(r),0);const pending=list.filter(r=>r.status!=="Disfrutado").reduce((s,r)=>s+days(r),0);const per=Number(perYear)||0;return {perYear:per,used:used,pending:pending,remaining:per-used-pending}}
function shiftHours(startTime,endTime){if(!startTime||!endTime||startTime===endTime)return 0;const p=s=>{const a=String(s).split(":").map(Number);return a.length===2&&a.every(Number.isFinite)?a[0]*60+a[1]:NaN};const a=p(startTime),b=p(endTime);if(!Number.isFinite(a)||!Number.isFinite(b))return 0;let d=b-a;if(d<0)d+=1440;return Math.round(d/60*10)/10}
function shiftPeriodCounts(shifts,period){const list=(Array.isArray(shifts)?shifts:[]).filter(x=>(x.date||"").startsWith(period));const work=list.filter(x=>["Mañana","Tarde","Noche","Turno partido","Trabajo"].includes(x.kind));const rest=list.filter(x=>x.kind==="Descanso");return {workDays:work.length,restDays:rest.length,hours:work.reduce((s,x)=>s+shiftHours(x.startTime,x.endTime),0),days:list.length}}
function goalProgress(goal){const t=Number(goal&&goal.target)||0;if(t<=0)return 0;return Math.max(0,Math.min(100,Math.round(Number(goal&&goal.current||0)/t*100)))}
function billsSummary(bills,todayIso){const list=Array.isArray(bills)?bills:[];const unpaid=list.filter(b=>b.paid!=="Sí");const overdue=unpaid.filter(b=>b.dueDate&&b.dueDate<String(todayIso||"").slice(0,10));return {total:list.length,unpaid:unpaid.length,overdue:overdue.length,totalPending:unpaid.reduce((s,b)=>s+Number(b.amount||0),0)}}
function favoriteMatchesNext(cache,favoriteTeams,todayIso,limit){const favs=Array.isArray(favoriteTeams)?favoriteTeams:[];if(!favs.length)return [];const events=[];const obj=(cache&&typeof cache==="object")?cache:{};for(const key of Object.keys(obj)){const entry=obj[key];const list=Array.isArray(entry)?entry:(entry&&Array.isArray(entry.events)?entry.events:[]);for(const e of list){if(!e||e.error)continue;const d=String(e.date||"");if(!d||d.slice(0,10)<String(todayIso||"").slice(0,10))continue;if(favs.includes(e.home)||favs.includes(e.away))events.push(e)}}events.sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")));return events.slice(0,limit||5)}
function onThisDayItems(entries,memories,todayIso){if(globalThis.MiDiaDiary96)return globalThis.MiDiaDiary96.onThisDayItems(entries,memories,todayIso);const today=String(todayIso||"").slice(0,10),year=Number(today.slice(0,4)),out=[];const collect=(list,kind)=>{(Array.isArray(list)?list:[]).forEach(x=>{if(x&&Number(String(x.date||"").slice(0,4))<year&&String(x.date||"").slice(5,10)===today.slice(5))out.push({kind,item:x,leapDayObserved:false,note:""})})};collect(entries,"diary");collect(memories,"memory");out.sort((a,b)=>String(b.item.date||"").localeCompare(String(a.item.date||"")));return out}
function savedNewsAdd(saved,item){const list=Array.isArray(saved)?saved.slice():[];const url=item&&item.url||"";if(!url||list.some(x=>x.url===url))return list;list.unshift({title:item.title||"",url:url,source:item.source||"",date:item.date||"",savedAt:new Date().toISOString()});return list.slice(0,50)}
function savedNewsRemove(saved,url){return (Array.isArray(saved)?saved:[]).filter(x=>x.url!==url)}
function favoriteRecipes(recipes){return (Array.isArray(recipes)?recipes:[]).filter(r=>r.favorite==="Sí")}

/* --- Enlaces Inicio ↔ Agenda (test.99): partidos y eventos tocables ---
   Funciones puras: trabajan solo con los datos que se les pasan. El título
   de un partido usa home/away cuando existen y el title de la fuente cuando
   vienen vacíos (p. ej. F1: home y away vacíos, title con el Gran Premio);
   nunca se renderiza un literal « vs » sin equipos. */
function matchTitle(e){const h=String((e&&e.home)||"").trim(),a=String((e&&e.away)||"").trim();const missing=v=>!v||v==="Por confirmar";if(!missing(h)&&!missing(a))return h+" vs "+a;const t=String((e&&e.title)||"").trim();if(t&&t!==" vs "&&!/^Por confirmar vs Por confirmar$/.test(t))return t;if(!missing(h))return h;if(!missing(a))return a;return "Partido por confirmar"}
function matchDateKey(e){if(!e)return "";const raw=String(e.date||"");if(!raw)return "";let d=null;if(raw.includes("T"))d=new Date(raw);else if(e.time)d=new Date(raw+"T"+String(e.time).slice(0,5)+":00");else d=new Date(raw+"T12:00:00");if(!d||Number.isNaN(d.getTime()))return raw.slice(0,10);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function matchTimeText(e){if(!e)return "";const raw=String(e.date||"");if(raw.includes("T")){const d=new Date(raw);if(Number.isNaN(d.getTime()))return "";return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")}const t=String(e.time||"").match(/^(\d{1,2}):(\d{2})/);return t?String(t[1]).padStart(2,"0")+":"+t[2]:""}
function matchVenueText(e){return [e&&e.venue,e&&e.city].filter(x=>String(x||"").trim()).join(" · ")}
function manualMatch(x){if(!x)return null;const home=String(x.homeTeam||"").trim(),away=String(x.awayTeam||"").trim();return {id:"manual-"+x.id,manualId:x.id,title:String(x.title||"").trim()||(home&&away?home+" vs "+away:home||away||"Evento deportivo"),home:home,away:away,date:String(x.date||"")+(x.time?"T"+String(x.time).slice(0,5)+":00":""),time:x.time||"",status:x.status||"Próximo",result:x.result||"",competition:x.competition||x.sport||"",venue:x.venue||"",city:"",url:"",source:"Guardado a mano en Deportes",sport:x.sport||"",manual:true}}
function allSportsMatches(cache,manualRecords){const seen=new Set(),out=[];const obj=(cache&&typeof cache==="object")?cache:{};for(const key of Object.keys(obj)){const entry=obj[key];const list=Array.isArray(entry)?entry:(entry&&Array.isArray(entry.events)?entry.events:[]);for(const e of list){if(!e||e.error||!e.id||seen.has(e.id))continue;seen.add(e.id);out.push(e)}}for(const x of Array.isArray(manualRecords)?manualRecords:[]){const m=manualMatch(x);if(m&&!seen.has(m.id)){seen.add(m.id);out.push(m)}}out.sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")));return out}
function findMatchById(id,cache,manualRecords){if(!id)return null;return allSportsMatches(cache,manualRecords).find(e=>e.id===id)||null}
function linkedEventForMatch(events,matchId){if(!matchId)return null;return (Array.isArray(events)?events:[]).find(x=>x&&x.matchId===matchId)||null}
function matchesForDate(cache,manualRecords,dateKey,events){const linked=new Set((Array.isArray(events)?events:[]).filter(x=>x&&x.matchId).map(x=>x.matchId));return allSportsMatches(cache,manualRecords).filter(e=>matchDateKey(e)===dateKey&&!linked.has(e.id))}
function buildMatchEvent(match){if(!match)return null;return {title:matchTitle(match),date:matchDateKey(match),time:matchTimeText(match),place:matchVenueText(match),category:"Deportes",notes:[match.competition||"",match.source?("Fuente: "+match.source):"",match.result?("Resultado: "+match.result):""].filter(Boolean).join(" · "),matchId:match.id}}
/* PURE-END */
/* --- Escanear ticket de compra · 2026-12-10 ---
   El OCR es local. El gasto NUNCA se guarda solo: se rellena el formulario
   para revisarlo y confirmarlo. */
let receiptScanBusy=false;
function openReceiptForm(p,text){
 openForm("transactions");
 const form=document.getElementById("itemForm");if(!form)return;
 const set=function(name,value){const el=form.querySelector('[name="'+name+'"]');if(el&&value!=null&&value!=="")el.value=value};
 set("type","Gasto");
 set("title",p.merchant||"Ticket escaneado");
 if(p.total!=null)set("amount",String(Number(p.total).toFixed(2)));
 set("date",today());
 set("category",p.category||"Compras");
 const notesEl=form.querySelector('[name="notes"]');
 if(notesEl){const excerpt=String(text||"").replace(/[ \t]+/g," ").split("\n").map(s=>s.trim()).filter(Boolean).join(" | ").slice(0,500);notesEl.value="Ticket escaneado"+(p.merchant?" de "+p.merchant:"")+(excerpt?" · Texto leído: "+excerpt:"");}
}
async function scanReceiptFile(file){
 if(receiptScanBusy){toast("Ya estoy leyendo un ticket. Espera un momento.");return}
 if(!file)return;
 if(!window.MiDiaOCR||typeof window.MiDiaOCR.recognize!=="function"){toast("El escáner no está disponible en este dispositivo. Añade el gasto a mano.");return}
 receiptScanBusy=true;toast("Leyendo el ticket…");try{render()}catch(e){toast("No se pudo actualizar la vista; vuelve a intentarlo")}
 try{
  const res=await window.MiDiaOCR.recognize(file,{lang:"spa"});
  const text=(res&&res.text)||"";
  const parsed=parseReceiptText(text);
  if(!parsed.merchant&&parsed.total==null){openReceiptForm(parsed,text);if(window.MiDiaFinance96){const form=document.getElementById("itemForm");if(form){const attached=window.MiDiaFinance96.attachReceiptPhoto(form,file);if(!attached.ok)toast(attached.reason);else renderPendingAttachmentSummary(form)}}toast("No he podido leer ningún texto en la foto. He guardado la foto con el gasto: escribe el importe a mano.");return}
  openReceiptForm(parsed,text);
  if(window.MiDiaFinance96){const form=document.getElementById("itemForm");if(form){const attached=window.MiDiaFinance96.attachReceiptPhoto(form,file);if(!attached.ok)toast(attached.reason);else renderPendingAttachmentSummary(form)}}
  toast(parsed.total!=null?"Ticket leído: "+money(parsed.total)+". Revísalo y guarda el gasto. La foto del ticket quedará adjunta.":"He leído el ticket pero no veo el total. Escribe el importe tú. La foto del ticket quedará adjunta.");
 }catch(err){toast("No se pudo leer el ticket ("+((err&&err.message)||"error del escáner")+"). Añade el gasto a mano.");}
 finally{receiptScanBusy=false;try{render()}catch(e){toast("No se pudo actualizar la vista; vuelve a intentarlo")}}
}
let billScanBusy=false;
function openBillForm(p,text){
 openForm("bills");
 const form=document.getElementById("itemForm");if(!form)return;
 const set=function(name,value){const el=form.querySelector('[name="'+name+'"]');if(el&&value!=null&&value!=="")el.value=value};
 set("title",p.merchant||"Factura escaneada");
 if(p.total!=null)set("amount",String(Number(p.total).toFixed(2)));
 const notesEl=form.querySelector('[name="notes"]');
 if(notesEl){const excerpt=String(text||"").replace(/[ \t]+/g," ").split("\n").map(s=>s.trim()).filter(Boolean).join(" | ").slice(0,500);notesEl.value="Factura escaneada"+(p.merchant?" de "+p.merchant:"")+(excerpt?" · Texto leído: "+excerpt:"");}
}
async function scanBillFile(file){
 if(billScanBusy){toast("Ya estoy leyendo una factura. Espera un momento.");return}
 if(!file)return;
 if(!window.MiDiaOCR||typeof window.MiDiaOCR.recognize!=="function"){toast("El escáner no está disponible en este dispositivo. Añade la factura a mano.");return}
 billScanBusy=true;toast("Leyendo la factura…");try{render()}catch(e){toast("No se pudo actualizar la vista; vuelve a intentarlo")}
 try{
  const res=await window.MiDiaOCR.recognize(file,{lang:"spa"});
  const text=(res&&res.text)||"";
  const parsed=parseReceiptText(text);
  if(!parsed.merchant&&parsed.total==null){toast("No he podido leer ningún texto en la foto. Prueba con más luz y la factura bien encuadrada.");return}
  openBillForm(parsed,text);
  toast(parsed.total!=null?"Factura leída: "+money(parsed.total)+". Revísala y guarda la factura.":"He leído la factura pero no veo el importe. Escríbelo tú.");
 }catch(err){toast("No se pudo leer la factura ("+((err&&err.message)||"error del escáner")+"). Añade la factura a mano.");}
 finally{billScanBusy=false;try{render()}catch(e){toast("No se pudo actualizar la vista; vuelve a intentarlo")}}
}
function generateShoppingList(){
 const meals=records("meals").filter(m=>!m.date||(m.date>=today()&&m.date<=addDaysKey(today(),7)));
 const lines=[];
 for(const meal of meals){
  const name=normalizeText(meal.recipeName||meal.title),recipe=records("recipes").find(r=>normalizeText(r.title)===name);
  if(!recipe)continue;
  const ingredients=String(recipe.ingredients||"").split(/[\n,;]+/).map(x=>x.replace(/^[-•*\s]+/,"").trim()).filter(Boolean);
  for(const ingredient of ingredients)lines.push({text:ingredient,note:"Para: "+meal.title+" · "+(meal.date||"Menú semanal")});
 }
 const shoppingTitles=records("shopping").filter(x=>!x.done).map(x=>x.title);
 const pantryTitles=records("pantry").map(x=>x.title);
 const extraSkip=shoppingTitles.concat(pantryTitles).map(t=>parseShoppingIngredient(t).name);
 return buildShoppingPreview(lines,shoppingTitles.concat(extraSkip),pantryTitles.concat(extraSkip));
}
function classesStickerStrip(){const c={};records("lessons").forEach(x=>{if(x.sticker)c[x.sticker]=(c[x.sticker]||0)+1});const s=Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([k,n])=>'<span class="pill">'+esc(k)+' × '+n+'</span>').join(" ");const last=records("lessons").filter(x=>x.sticker).sort((a,b)=>(b.date||"").localeCompare(a.date||""))[0];return (s||last)?'<div class="sticker-summary"><span class="muted">Pegatinas de las clases:</span> '+s+(last?' <span class="muted">Última: '+esc(last.sticker)+' · '+esc(last.title)+' · '+dateText(last.date)+'</span>':"")+'</div>':""}
function classesPage(){const paid=records("lessons").filter(x=>x.status==="Asistió"&&x.paid==="Sí").reduce((s,x)=>s+Number(x.amount||0),0),pendingAll=records("lessons").filter(x=>(x.status==="Asistió"||x.status==="Pendiente de pago")&&x.paid!=="Sí"),pendingPay=pendingAll.filter(x=>x.amount>0),noPrice=pendingAll.length-pendingPay.length,pendingAmount=pendingPay.reduce((s,x)=>s+Number(x.amount||0),0),monthPaid=records("lessons").filter(x=>x.status==="Asistió"&&x.paid==="Sí"&&(x.date||"").startsWith(today().slice(0,7))).reduce((s,x)=>s+Number(x.amount||0),0),attended=records("lessons").filter(x=>x.status==="Asistió").length,evaluations=records("evaluations"),average=evaluations.length?evaluations.reduce((s,x)=>s+(Number(x.maxScore)>0?Number(x.score)/Number(x.maxScore)*10:Number(x.score)),0)/evaluations.length:0;return heading("Clases particulares","Alumnos, sesiones, asistencia, pagos y evolución académica",'<div class="toolbar">'+addBtn("students","Nuevo alumno")+'<button class="btn secondary" data-new="lessons">＋ Registrar clase</button>'+addBtn("evaluations","Evaluación")+'<button class="btn secondary" data-action="whatsapp-template">Plantilla WhatsApp</button>'+'</div>')+'<div class="stats-grid">'+stat("Alumnos",count("students"),"♙")+stat("Clases",count("lessons"),"✎")+stat("Asistencias",attended,"✓")+stat("Cobrado",money(paid),"€")+stat("Cobrado este mes",money(monthPaid),"€")+stat("Pendiente de cobro",money(pendingAmount)+" · "+pendingPay.length+" "+plural(pendingPay.length,"clase","clases")+(noPrice?" · "+noPrice+" sin precio":""),"⏳")+'</div>'+classesStickerStrip()+'<div id="classesReportRoot"></div><div class="content-grid"><section class="card"><h3>Fichas de alumnos</h3>'+list("students")+'</section><section class="card"><h3>Historial de clases</h3>'+list("lessons")+'</section></div><section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Evaluaciones y evolución</h3><p>'+(evaluations.length?"Nota media normalizada: "+average.toFixed(1)+"/10":"Registra pruebas y evaluaciones para seguir el progreso")+'</p></div></div>'+list("evaluations")+'</section><section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Recibo en PDF</h3><p>Genera el recibo del mes por alumno, en PDF, en este dispositivo</p></div></div><div class="form-grid"><div class="field"><label for="receiptStudent">Alumno</label><select id="receiptStudent"><option value="__todos__">Todos los alumnos</option>'+records("students").map(s=>'<option value="'+esc(s.id)+'">'+esc(s.title)+'</option>').join("")+'</select></div><div class="field"><label for="receiptMonth">Mes</label><input id="receiptMonth" type="month" value="'+today().slice(0,7)+'"></div></div><div class="field"><label for="classListPeriod">Periodo del listado de clases</label><select id="classListPeriod"><option value="semana">Semana</option><option value="2semanas">Dos semanas</option><option value="mes" selected>Un mes</option><option value="3meses">Tres meses</option><option value="4meses">Cuatro meses</option><option value="6meses">Seis meses</option><option value="curso">Curso escolar (septiembre–junio)</option></select></div><div class="toolbar"><button class="btn primary" data-action="class-receipt">Generar recibo en PDF</button><button class="btn secondary" data-action="class-list-pdf">PDF listado de clases</button></div><p class="muted">El recibo es por alumno y mes. El listado incluye todas las clases del periodo, dadas y canceladas, del alumno elegido o de todos juntos.</p></section><p class="muted">Las sesiones permiten registrar contenidos, deberes, evaluaciones, pagos y próximas tareas.</p>'}function tripBudgetBlock(p,expenses){let tripBudgetFallback=false;if(window.MiDiaTrips96){try{window.MiDiaTrips96.configure({esc:esc,money:money,dateText:dateText});return window.MiDiaTrips96.tripBudgetHtml(p,records("transactions"))}catch(error){console.warn("Presupuesto de viaje:",error);tripBudgetFallback=true}}const spent=(expenses||[]).reduce((sum,x)=>sum+Number(x.amount||0),0),budget=Number(p.budget||0),remaining=budget-spent;return (tripBudgetFallback&&p.budget?'<p class="muted">No se pudo cargar el detalle del presupuesto; se muestra el cálculo básico.</p>':"")+(p.budget?'<div class="project-budget"><div><small>Presupuesto previsto</small><b>'+money(budget)+'</b></div><div><small>Gastos anotados</small><b>'+money(spent)+'</b></div><div><small>Disponible</small><b class="'+(remaining<0?"negative":"")+'">'+money(remaining)+'</b></div></div><div class="project-budget-track"><span style="width:'+Math.min(100,budget>0?spent/budget*100:0)+'%"></span></div>':"")}
function projectsPage(){
 const projects=records("projects").slice().sort((x,y)=>(x.start||"").localeCompare(y.start||""));
 const cards=projects.map(p=>{
  const items=Array.isArray(p.planItems)?p.planItems.slice().sort((x,y)=>(x.date||"").localeCompare(y.date||"")):[];
  const stops=items.filter(x=>x.type==="stop"),expenses=items.filter(x=>x.type==="expense");
  const rows=items.length?'<div class="project-plan-list">'+items.map(x=>'<article class="project-plan-row"><div><span class="pill">'+(x.type==="expense"?"Gasto":"Etapa")+'</span><b>'+esc(x.title)+'</b><small>'+esc([x.date?dateText(x.date):"",x.time||"",x.place||x.category||"",x.status||""].filter(Boolean).join(" · "))+'</small>'+(x.notes?'<p class="muted">'+esc(x.notes)+'</p>':"")+(x.type==="expense"?'<strong>'+money(x.amount||0)+'</strong>':"")+'<div class="attachment-list" data-attachment-list="'+esc(x.id)+'"><small>Consultando archivos adjuntos…</small></div>'+'</div><button class="item-action" data-project-entry-delete="'+esc(p.id)+':'+esc(x.id)+'" aria-label="Eliminar elemento">×</button></article>').join("")+'</div>':empty("Todavía no has añadido etapas ni gastos a este proyecto.");
  return '<article class="card project-card"><div class="project-top"><span class="pill">'+esc(p.kind||"Proyecto")+'</span><span class="pill">'+esc(p.status||"Idea")+'</span></div><h3>'+esc(p.title)+'</h3><p class="muted">'+esc(p.place||"Sin destino")+'</p><p class="muted">'+(p.start?dateText(p.start):"Sin fecha de inicio")+(p.end?" — "+dateText(p.end):"")+'</p>'+tripBudgetBlock(p, expenses)+'<div class="project-quick-stats"><span>📍 '+stops.length+' etapas</span><span>🧾 '+expenses.length+' gastos</span></div><div class="trip-pdf-previews" data-trip-pdf-previews="'+esc(p.id)+'"></div><details class="project-details"><summary>Itinerario y etapas</summary>'+rows+'<form class="project-entry-form" data-project-entry-form="stop"><input type="hidden" name="projectId" value="'+esc(p.id)+'"><div class="form-grid"><div class="field"><label>Nombre de la etapa</label><input name="title" required maxlength="120" placeholder="Ej. Llegada al hotel"></div><div class="field"><label>Fecha</label><input name="date" type="date"></div><div class="field"><label>Hora</label><input name="time" type="time"></div><div class="field"><label>Lugar / dirección</label><input name="place" maxlength="180" placeholder="Lugar de visita"></div><div class="field full"><label>Notas</label><input name="notes" maxlength="500" placeholder="Reserva, actividad o indicaciones"></div><div class="field full universal-attachments"><label>Fotos y documentos de apoyo</label><div class="attachment-input-actions"><label class="btn secondary attachment-pick" for="projectFilesStop-'+esc(p.id)+'">＋ Añadir desde Fotos / Archivos</label><label class="btn secondary attachment-pick" for="projectScanStop-'+esc(p.id)+'">▣ Escanear con cámara</label></div><input id="projectFilesStop-'+esc(p.id)+'" name="attachments" type="file" accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt" multiple hidden><input id="projectScanStop-'+esc(p.id)+'" data-scan-capture="true" type="file" accept="image/*" capture="environment" hidden><small class="muted">Los archivos se vincularán a esta etapa y se cifrarán en el dispositivo.</small><small class="md-scan-pending" data-scan-status aria-live="polite"></small></div></div><button class="btn secondary" type="submit">＋ Añadir etapa</button></form></details><details class="project-details"><summary>Presupuesto y gastos</summary><form class="project-entry-form" data-project-entry-form="expense"><input type="hidden" name="projectId" value="'+esc(p.id)+'"><div class="form-grid"><div class="field"><label>Concepto</label><input name="title" required maxlength="120" placeholder="Ej. Hotel, gasolina, entradas"></div><div class="field"><label>Importe (€)</label><input name="amount" type="number" min="0.01" step="0.01" required></div><div class="field"><label>Fecha</label><input name="date" type="date" value="'+today()+'"></div><div class="field"><label>Categoría</label><input name="category" maxlength="80" placeholder="Transporte, alojamiento…"></div><div class="field"><label>Estado</label><select name="status"><option>Pendiente</option><option>Pagado</option></select></div><div class="field full"><label>Notas</label><input name="notes" maxlength="300"></div><div class="field full universal-attachments"><label>Fotos y documentos de apoyo</label><div class="attachment-input-actions"><label class="btn secondary attachment-pick" for="projectFilesExpense-'+esc(p.id)+'">＋ Añadir desde Fotos / Archivos</label><label class="btn secondary attachment-pick" for="projectScanExpense-'+esc(p.id)+'">▣ Escanear con cámara</label></div><input id="projectFilesExpense-'+esc(p.id)+'" name="attachments" type="file" accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt" multiple hidden><input id="projectScanExpense-'+esc(p.id)+'" data-scan-capture="true" type="file" accept="image/*" capture="environment" hidden><small class="muted">Los archivos se vincularán a este gasto y se cifrarán en el dispositivo.</small><small class="md-scan-pending" data-scan-status aria-live="polite"></small></div></div><button class="btn secondary" type="submit">＋ Registrar gasto</button></form></details><details class="project-details"><summary>Reservas, transporte y documentación</summary><div class="project-info-block"><b>Transporte</b><p>'+esc(p.transport||"Sin información")+'</p><b>Alojamiento</b><p>'+esc(p.accommodation||"Sin información")+'</p><b>Reservas y localizadores</b><p>'+esc(p.reservation||"Sin información")+'</p><b>Plan general</b><p>'+esc(p.itinerary||p.stages||"Sin itinerario general")+'</p></div><div class="attachment-list" data-attachment-list="'+esc(p.id)+'"><small>Consultando archivos adjuntos…</small></div></details><div class="item-controls"><button class="item-action" data-edit="projects:'+esc(p.id)+'">Editar datos generales</button><button class="item-action" data-delete="projects:'+esc(p.id)+'">Eliminar proyecto</button></div></article>'
 }).join("");
 return heading("Viajes y proyectos","Planifica itinerarios por etapas, reservas y presupuesto",addBtn("projects","Nuevo viaje / proyecto"))+'<section class="project-intro card"><p>Guarda la información del viaje en este dispositivo. Puedes añadir paradas con fecha y hora, registrar gastos y adjuntar reservas o documentos al editar cada proyecto.</p></section><div id="currencyRoot"></div><div class="project-grid">'+(cards||empty("Crea tu primer viaje o proyecto para organizar etapas, reservas y gastos."))+'</div>';
}
function spacePage(){const favorites=data.favoriteQuotes||[];const themeVal=["auto","light","dark","noche-auto"].includes(data.settings.theme)?data.settings.theme:"auto";return heading("Mi espacio","Tu perfil y preferencias de la aplicación")+(favorites.length?'<section class="card favorite-quotes-card"><h3>Frases favoritas</h3><div class="favorite-quotes-list">'+favorites.map(q=>'<div class="favorite-quote-row"><p>“'+esc(q)+'”</p><button class="quote-favorite is-favorite" data-favorite-quote="'+esc(q)+'" aria-label="Quitar de favoritos">♥</button></div>').join("")+'</div></section>':'')+'<section class="card"><h3>Perfil de esta instalación</h3><div class="form-grid"><div class="field"><label>Cómo quieres que te llamemos</label><input id="profileName" value="'+esc(data.settings.name)+'" placeholder="Tu nombre"></div><div class="field"><label>Localidad para el tiempo (solo si no usas tu ubicación actual)</label><input id="profileLocation" value="'+esc(data.settings.weatherPlace||"")+'" placeholder="Ej. Marbella"></div><div class="field"><label for="profileAccent">Color principal</label><select id="profileAccent">'+(window.MiDiaAccent97?window.MiDiaAccent97.accentOptionsHtml(data.settings.accentColor):'<option value="terracotta" '+(data.settings.accentColor==="terracotta"?"selected":"") +'>Terracota</option><option value="amber" '+(data.settings.accentColor==="amber"?"selected":"") +'>Ámbar</option><option value="coral" '+(data.settings.accentColor==="coral"?"selected":"") +'>Coral</option><option value="peach" '+(data.settings.accentColor==="peach"?"selected":"") +'>Melocotón</option><option value="rose" '+(data.settings.accentColor==="rose"?"selected":"") +'>Rosa</option><option value="sage" '+(data.settings.accentColor==="sage"?"selected":"") +'>Verde salvia</option><option value="ocean" '+(data.settings.accentColor==="ocean"?"selected":"") +'>Azul océano</option><option value="lavender" '+(data.settings.accentColor==="lavender"?"selected":"") +'>Lavanda</option>')+'</select></div></div><div class="form-grid"><div class="field"><label for="profileTheme">Tema de la app</label><select id="profileTheme"><option value="auto" '+(themeVal==="auto"?"selected":"")+'>Según el sistema (claro u oscuro como el iPhone)</option><option value="light" '+(themeVal==="light"?"selected":"")+'>Claro</option><option value="dark" '+(themeVal==="dark"?"selected":"")+'>Oscuro</option><option value="noche-auto" '+(themeVal==="noche-auto"?"selected":"")+'>🌙 Noche automática según la hora</option></select><small class="muted">Temas de colores (oscuro total, papel, bosque, atardecer), letra fina, iconos y gestos: en Ajustes → 🎨 Estilo y accesibilidad.</small></div></div><div class="toolbar"><button class="btn primary" data-action="save-profile">Guardar perfil</button></div></section>'+goalsCard()+favoriteModulesPickerHtml()+'<section class="card home-widget-settings" style="margin-top:16px"><h3>Personalizar Inicio</h3><p class="muted">Elige qué bloques quieres ver en tu panel diario. Los cambios se guardan en este dispositivo.</p><div class="home-widget-options"><label class="home-widget-option"><input type="checkbox" data-home-widget="quote" '+(data.settings.homeWidgets?.quote===false?'':'checked')+'><span>Pensamiento del día</span></label><label class="home-widget-option"><input type="checkbox" data-home-widget="photo" '+(data.settings.homeWidgets?.photo===false?'':'checked')+'><span>Recuerdo en imágenes</span></label><label class="home-widget-option"><input type="checkbox" data-home-widget="weather" '+(data.settings.homeWidgets?.weather===false?'':'checked')+'><span>Tiempo</span></label><label class="home-widget-option"><input type="checkbox" data-home-widget="saint" '+(data.settings.homeWidgets?.saint===false?'':'checked')+'><span>Santoral</span></label><label class="home-widget-option"><input type="checkbox" data-home-widget="news" '+(data.settings.homeWidgets?.news===false?'':'checked')+'><span>Noticias</span></label></div></section>'+homeWidgetOrderSettings()+'<section class="card" style="margin-top:16px"><h3>Asistente de organización local</h3><p class="muted">Ayuda básica basada en reglas; no es un modelo generativo como ChatGPT y no envía tus datos fuera del dispositivo.</p><form id="assistantForm" class="toolbar"><input class="search-input" id="assistantInput" placeholder="Ej. ¿Qué tareas tengo hoy?"><button class="btn primary">Preguntar</button></form><div class="assistant-suggestions"><button class="item-action" type="button" data-assistant-prompt="¿Qué tareas tengo hoy?">Tareas de hoy</button><button class="item-action" type="button" data-assistant-prompt="¿Qué eventos próximos tengo?">Próximos eventos</button><button class="item-action" type="button" data-assistant-prompt="¿Qué documentos vencen?">Vencimientos</button><button class="item-action" type="button" data-assistant-prompt="¿Cuánto he gastado este mes?">Gastos del mes</button><button class="item-action" type="button" data-assistant-prompt="¿Cuál es mi próximo turno?">Próximo turno</button></div><p id="assistantAnswer" class="assistant-answer" aria-live="polite"></p><div class="toolbar"><button class="btn secondary" data-go="advisor">Abrir el Asesor: informe, consejos y voz</button></div></section><section class="card private-vault-launch" style="margin-top:16px"><div class="section-head"><div><h3>🔐 Bóveda privada</h3><p>Contraseñas, accesos y secretos en un almacén cifrado independiente.</p></div><span class="pill">Separada de las copias generales</span></div><p class="muted">Usa una contraseña propia, distinta de la contraseña maestra. El contenido no aparece en búsquedas, informes ni exportaciones generales.</p><button class="btn primary" data-action="open-private-vault">Abrir bóveda privada</button></section><section class="card" style="margin-top:16px"><h3>Preferencias</h3><p class="muted">La apariencia y los datos de esta instalación son independientes de los de otros móviles.</p><span class="pill">Almacenamiento local del navegador</span><div class="toolbar" style="margin-top:12px"><button class="btn secondary" data-action="settings">Ajustes y copias</button></div></section>'}
function filesPage(){
 const docs=records("documents").slice().sort((x,y)=>(x.expiryDate||"9999").localeCompare(y.expiryDate||"9999"));
 const dayGap=date=>Math.round((new Date(date+"T12:00:00")-new Date(today()+"T12:00:00"))/86400000);
 const expired=docs.filter(d=>d.expiryDate&&dayGap(d.expiryDate)<0),soon=docs.filter(d=>d.expiryDate&&dayGap(d.expiryDate)>=0&&dayGap(d.expiryDate)<=Math.max(30,Number(d.reminderDays)||0));
 const expiryRows=items=>'<div class="list">'+items.map(d=>'<article class="item expiry-document-row"><div class="item-main"><b>'+esc(d.title)+'</b><small>'+esc(d.category||"Sin categoría")+' · Vence '+dateText(d.expiryDate)+'</small></div><span class="pill">'+(dayGap(d.expiryDate)<0?"Vencido":dayGap(d.expiryDate)===0?"Hoy":"En "+dayGap(d.expiryDate)+" días")+'</span><button class="item-action" data-edit="documents:'+esc(d.id)+'">Abrir</button></article>').join("")+'</div>';
 const docRows=docs.length?'<div class="list">'+docs.map(d=>'<article class="item document-item" data-doc-row data-doc-search="'+esc(normalizeText([d.title,d.category,d.notes,d.date,d.expiryDate].join(" ")))+'"><div class="item-main"><b>'+esc(d.title)+'</b><small>'+esc([d.category||"Sin categoría",d.date?dateText(d.date):"",d.expiryDate?"Vence "+dateText(d.expiryDate):""].filter(Boolean).join(" · "))+'</small><div class="attachment-list" data-attachment-list="'+esc(d.id)+'"><small>Consultando archivos adjuntos…</small></div></div><div class="item-controls"><button class="item-action" data-edit="documents:'+esc(d.id)+'">Editar</button><button class="item-action" data-delete="documents:'+esc(d.id)+'" aria-label="Eliminar documento '+esc(d.title||"")+'">×</button></div></article>').join("")+'</div>':empty("Añade un documento y adjunta PDF, fotografías u otros archivos.");
 const categories=[...new Set(docs.map(d=>(d.category||"Sin categoría").trim()))].filter(Boolean);
 return heading("Documentos y archivos","Tu bóveda privada para documentos, archivos y fechas de renovación",addBtn("documents","Nuevo documento"))+'<div class="stats-grid">'+stat("Documentos",docs.length,"▤")+stat("Categorías",categories.length,"▦")+stat("Vencidos",expired.length,"⚠")+stat("Próximos 30 días",soon.length,"◷")+'</div>'+(expired.length?'<section class="card expiry-alert expired-alert"><h3>Documentos vencidos</h3>'+expiryRows(expired)+'</section>':"")+(soon.length?'<section class="card expiry-alert"><h3>Próximos vencimientos</h3><p class="muted">Incluye el plazo de aviso configurado en cada documento y un horizonte mínimo de 30 días.</p>'+expiryRows(soon)+'</section>':"")+'<section class="card"><div class="section-head"><div><h3>Mis documentos</h3><p>'+categories.length+' '+plural(categories.length,"categoría","categorías")+' · Datos privados de esta instalación</p></div></div><input id="documentSearch" class="search-input" type="search" placeholder="Buscar por nombre, categoría o nota" autocomplete="off" aria-label="Buscar documentos"><div id="documentList">'+docRows+'</div></section><section class="card" style="margin-top:16px"><h3>Biblioteca de archivos</h3><p class="muted">Todos los archivos adjuntos de esta instalación, clasificados por el apartado al que pertenecen y por tipo de contenido. Si un archivo no tiene apartado claro, puedes asignárselo tú en su fila. Los PDF guardados se abren con «Ver PDF» en el visor de la app (páginas y zoom, sin salir de Mi Todo); el resto de formatos mantiene su vista previa o descarga de siempre.</p><div class="attachment-library-toolbar"><input id="attachmentLibrarySearch" class="search-input" type="search" placeholder="Buscar archivo, etiqueta o registro" aria-label="Buscar en la biblioteca"><select id="attachmentLibraryGroup" aria-label="Agrupar archivos"><option value="section">Agrupar por apartado</option><option value="type">Agrupar por tipo</option><option value="none">Sin agrupar</option></select><select id="attachmentLibrarySection" aria-label="Filtrar por apartado"><option value="all">Todos los apartados</option><option value="viajes">Viajes</option><option value="formacion">Formación y cursos</option><option value="audiolibro">Audiolibro</option><option value="clases">Clases</option><option value="documentos">Documentos</option><option value="diario">Diario y recuerdos</option><option value="galeria">Galería</option><option value="gastos">Gastos y recibos</option><option value="agenda">Agenda y turnos</option><option value="compras">Compras y cocina</option><option value="lugares">Lugares</option><option value="salud">Salud y bienestar</option><option value="deportes">Deportes</option><option value="otros">Otros apartados</option><option value="sin-apartado">Sin apartado claro</option></select><select id="attachmentLibraryType" aria-label="Filtrar por tipo de archivo"><option value="all">Todos los tipos</option><option value="pdf">PDF</option><option value="image">Fotos e imágenes</option><option value="audio">Audio y notas de voz</option><option value="video">Vídeos</option><option value="document">Documentos</option><option value="other">Otros archivos</option></select><select id="attachmentLibrarySort" aria-label="Ordenar archivos"><option value="newest">Más recientes</option><option value="oldest">Más antiguos</option><option value="name">Nombre</option><option value="favorites">Favoritos primero</option></select></div><div id="allAttachmentsLibrary" class="attachment-library"><small class="muted">Cargando archivos…</small></div></section><section class="card vault-security-note" style="margin-top:16px"><h3>Bóveda local y privada</h3><p>Los datos de los documentos se guardan cifrados en el almacenamiento local de esta instalación. Los archivos adjuntos se cifran en IndexedDB y las copias completas también se cifran con la contraseña que elijas. No se envían a un servidor.</p><p class="muted">Recuerda crear copias de seguridad cifradas y conservar la contraseña en un lugar seguro: si pierdes el acceso y no tienes una copia válida, no podremos recuperar los archivos.</p></section>';
}
function sportsPage(){return '<div id="sportsHubRoot"></div>'}
function tvPage(){return '<div id="tvRoot"></div>'}
function lotteryPage(){return '<div id="lotteryRoot"></div>'} function reportsPage(){return '<div id="reportsRoot"></div>'} function tarotPage(){return '<div id="tarotRoot"></div>'}
let yearViewYear=new Date().getFullYear();
function mediaPage(){return '<div id="mediaRoot"></div>'} function musicPage(){return '<div id="musicRoot"></div>'} function audiolibroPage(){return '<div id="audiolibroRoot"></div>'} function gamesPage(){return '<div id="gamesRoot"></div>'} function oposicionesPage(){return '<div id="oposicionesRoot"></div>'} function gasPage(){return '<div id="gasRoot"></div>'} function housePage(){return '<div id="houseRoot"></div>'} function workoutsPage(){return '<div id="workoutsRoot"></div>'} function wishlistPage(){return '<div id="wishlistRoot"></div>'} function coursesPage(){return '<div id="coursesRoot"></div>'} function ticketsPage(){return '<div id="ticketsRoot"></div>'} function yearPage(){return '<div id="yearRoot"></div>'} function storedPage(){return '<div id="storedRoot"></div>'} function packingPage(){return '<div id="packingRoot"></div>'}
function attendancePage(){return '<div id="attendanceRoot"></div>'} function shiftSwapsPage(){return '<div id="shiftSwapsRoot"></div>'} function storePricesPage(){return '<div id="storePricesRoot"></div>'}
function shiftKindClass(kind){return ({Mañana:"morning",Tarde:"afternoon",Noche:"night","Turno partido":"split",Trabajo:"work",Descanso:"rest",Vacaciones:"vacation",Festivo:"holiday"})[kind]||"other"}
 function isWorkShiftKind(kind){return ["Mañana","Tarde","Noche","Turno partido","Trabajo"].includes(kind)}
 function shiftDuration(item){if(!item?.startTime||!item?.endTime||item.startTime===item.endTime)return 0;const start=item.startTime.split(":").map(Number),end=item.endTime.split(":").map(Number);if(start.length!==2||end.length!==2||![...start,...end].every(Number.isFinite)||start[0]<0||start[0]>23||end[0]<0||end[0]>23||start[1]<0||start[1]>59||end[1]<0||end[1]>59)return 0;const from=start[0]*60+start[1];let to=end[0]*60+end[1];if(to<from)to+=1440;return (to-from)/60}
function placesPage(){const items=records("places").slice().sort((a,b)=>((b.date||"")+" "+(b.time||"")).localeCompare((a.date||"")+" "+(a.time||"")));const month=today().slice(0,7),monthCount=items.filter(x=>(x.date||"").startsWith(month)).length,categories=new Set(items.map(x=>(x.category||"").trim()).filter(Boolean)).size;const rows=items.map(p=>{const hasCoords=Number.isFinite(Number(p.latitude))&&p.latitude!==""&&Number.isFinite(Number(p.longitude))&&p.longitude!=="";const coords=hasCoords?encodeURIComponent(p.latitude+","+p.longitude):"";return '<article class="item"><div class="item-main"><b>'+esc(p.title)+'</b><small>'+esc(dateText(p.date))+(p.time?' · '+esc(p.time):'')+(p.category?' · '+esc(p.category):'')+(p.address?' · '+esc(p.address):'')+'</small>'+(p.notes?'<small>'+esc(p.notes)+'</small>':'')+'</div>'+(hasCoords?'<a class="item-action" href="https://maps.apple.com/?ll='+coords+'" target="_blank" rel="noopener noreferrer">Ver mapa</a><a class="item-action" href="https://maps.apple.com/?daddr='+coords+'" target="_blank" rel="noopener noreferrer">Cómo llegar</a>':'')+'<button class="item-action" data-edit="places:'+esc(p.id)+'">Editar</button><button class="item-action" data-delete="places:'+esc(p.id)+'" aria-label="Eliminar '+esc(p.title)+'">×</button></article>'}).join("");return heading("Lugares visitados","Añade un lugar y se rellenan solos el nombre y la ubicación",'<div class="toolbar"><button class="btn primary" data-action="capture-place">📍 Guardar ubicación actual</button>'+addBtn("places","Añadir lugar")+'</div>')+'<div class="stats-grid">'+stat("Lugares guardados",items.length,"⌖")+stat("Visitas este mes",monthCount,"▦")+stat("Categorías",categories,"◇")+'</div>'+(window.MiDiaPlacesMap?window.MiDiaPlacesMap.placesMapHtml(records("places")):"")+'<section class="card"><p class="muted">Al añadir un lugar nuevo se pide tu ubicación y se envían tus coordenadas a OpenStreetMap Nominatim para rellenar el nombre (declarado en el formulario). No hay seguimiento en segundo plano. Las coordenadas se guardan cifradas en esta instalación; al abrir un mapa externo, la ubicación se comparte con ese servicio.</p><div class="list">'+(rows||empty("Todavía no has guardado lugares visitados."))+'</div></section>'}
let shiftsPeriod=today().slice(0,7);
function vacationCard(){const vacPerYear=Number(data.settings.vacationDaysPerYear??30);const vacBal=vacationBalance(vacPerYear,records("vacationRequests"));return '<section class="card" style="margin-top:16px"><div class="section-head"><div><h3>🏖️ Mis vacaciones</h3><p>'+vacBal.remaining+' días libres de '+vacBal.perYear+' al año · '+vacBal.used+' disfrutados · '+vacBal.pending+' pedidos</p></div>'+addBtn("vacationRequests","Pedir vacaciones")+'</div><div class="form-grid"><div class="field"><label for="vacationDaysPerYear">Días de vacaciones al año</label><input id="vacationDaysPerYear" type="number" min="0" max="60" value="'+vacPerYear+'"></div></div><div class="toolbar"><button class="btn primary" data-action="save-vacation-days">Guardar días al año</button></div>'+list("vacationRequests")+'</section>'}
function shiftsPage(){const month=shiftsPeriod,items=records("shifts").filter(x=>(x.date||"").startsWith(month)),work=items.filter(x=>isWorkShiftKind(x.kind)),rest=items.filter(x=>x.kind==="Descanso"),hours=work.reduce((sum,x)=>sum+shiftDuration(x),0),cycle=data.settings.shiftCycle||{pattern:"T,T,D,D",days:28,startTime:"22:00",endTime:"08:00"};return heading("Turnos","Planifica jornadas, noches, rotaciones y descansos",addBtn("shifts","Añadir turno"))+'<div class="stats-grid">'+stat("Turnos de trabajo",work.length,"◷")+stat("Descansos",rest.length,"☼")+stat("Horas del mes",hours.toLocaleString("es-ES",{maximumFractionDigits:1}),"⌚")+stat("Días registrados",items.length,"▦")+'</div><div class="toolbar" style="margin:12px 0"><label>Periodo <input id="shiftsPeriod" type="month" value="'+month+'"></label><button class="btn secondary" data-action="shifts-period">Ver periodo</button></div><section class="card"><h3>Generar un ciclo de turnos</h3><p class="muted">Usa T para trabajo y D para descanso. Por ejemplo, T,T,D,D crea dos jornadas seguidas y dos días libres. Puedes editar o borrar los días generados después.</p><div class="form-grid"><div class="field"><label for="cycleStartDate">Primer día del ciclo</label><input id="cycleStartDate" type="date" value="'+today()+'"></div><div class="field"><label for="cycleDays">Número de días</label><input id="cycleDays" type="number" min="1" max="366" value="'+Number(cycle.days||28)+'"></div><div class="field"><label for="cyclePattern">Patrón del ciclo</label><input id="cyclePattern" value="'+esc(cycle.pattern||"T,T,D,D")+'" placeholder="T,T,D,D"></div><div class="field"><label for="cycleStartTime">Entrada</label><input id="cycleStartTime" type="time" value="'+esc(cycle.startTime||"22:00")+'"></div><div class="field"><label for="cycleEndTime">Salida</label><input id="cycleEndTime" type="time" value="'+esc(cycle.endTime||"08:00")+'"></div></div><button class="btn primary" data-action="generate-shift-cycle">Generar calendario</button></section>'+vacationCard()+'<section class="card" style="margin-top:16px"><div class="section-head"><div><h3>Mis turnos y descansos</h3><p>Consulta, edita o elimina cada jornada</p></div></div>'+list("shifts")+'</section>'}
function routinePage(){const active=records("routines").filter(x=>x.status!=="Pausada"),paused=records("routines").length-active.length;const section=period=>{const rows=active.filter(x=>x.period===period).map(x=>{const done=!!((data.routineChecks||{})[x.id]||{})[today()],steps=String(x.steps||"").split(/\r?\n/).map(v=>v.trim()).filter(Boolean);return '<article class="routine-row '+(done?"is-complete":"")+'"><div class="routine-main"><div class="routine-title"><b>'+esc(x.title)+'</b>'+(x.time?'<span class="pill">'+esc(x.time)+'</span>':"")+'</div>'+(x.days?'<small class="muted">Días: '+esc(x.days)+'</small>':"")+(steps.length?'<ol class="routine-steps">'+steps.map(v=>'<li>'+esc(v)+'</li>').join("")+'</ol>':"")+(x.notes?'<p class="item-detail">'+esc(x.notes)+'</p>':"")+'</div><div class="item-controls"><button class="btn '+(done?"secondary":"primary")+'" data-routine="'+esc(x.id)+'">'+(done?"✓ Hecha hoy":"Completar")+'</button><button class="item-action" data-edit="routines:'+esc(x.id)+'">Editar</button><button class="item-action" data-delete="routines:'+esc(x.id)+'" aria-label="Eliminar rutina '+esc(x.title||"")+'">×</button></div></article>'}).join("");return '<section class="card routine-card"><h3>'+period+'</h3>'+(rows?'<div class="routine-list">'+rows+'</div>':empty("Todavía no tienes rutinas para este momento del día."))+'</section>'};return heading("Rutinas","Prepara tus mañanas y cierra el día con hábitos sencillos",addBtn("routines","Nueva rutina"))+'<div class="routine-intro muted">Marca cada rutina cuando la completes. El seguimiento se guarda por fecha en este dispositivo.</div>'+section("Mañana")+section("Noche")+(paused?'<p class="muted">'+paused+' '+plural(paused,"rutina","rutinas")+''+" "+plural(paused,"pausada","pausadas")+'. Puedes reactivarlas al editarlas.</p>':"")}
function wellbeingDuration(x){if(Number(x.duration)>0)return Number(x.duration);if(x.startTime&&x.endTime){const a=x.startTime.split(":").map(Number),b=x.endTime.split(":").map(Number);if(a.length===2&&b.length===2&&a.every(Number.isFinite)&&b.every(Number.isFinite)){let mins=b[0]*60+b[1]-(a[0]*60+a[1]);if(mins<=0)mins+=1440;return mins}}return 0}
function healthTrendChart(type){const rows=(Array.isArray(data.healthMetrics)?data.healthMetrics:[]).filter(x=>x.type===type&&Number.isFinite(Number(x.value))).slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(-14);if(!rows.length)return empty("No hay suficientes registros para este indicador.");const values=rows.map(x=>Number(x.value)),min=Math.min(...values),max=Math.max(...values),span=max-min||1,points=rows.map((x,i)=>{const px=rows.length===1?280:20+i*560/(rows.length-1),py=140-((Number(x.value)-min)/span)*100;return {x:px,y:py,row:x}}),line=points.map(p=>p.x.toFixed(1)+","+p.y.toFixed(1)).join(" "),dots=points.map(p=>'<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="4" fill="var(--accent)"><title>'+esc(dateText(p.row.date))+': '+esc(Number(p.row.value).toLocaleString("es-ES",{maximumFractionDigits:1}))+' '+esc(p.row.unit||"")+'</title></circle>').join(""),labels=points.map(p=>'<div class="health-trend-value"><b>'+esc(Number(p.row.value).toLocaleString("es-ES",{maximumFractionDigits:1}))+'</b><small>'+esc((p.row.date||"").slice(5))+'</small></div>').join("");return '<div class="health-trend-plot"><svg viewBox="0 0 600 160" role="img" aria-label="Evolución de los últimos registros"><polyline points="'+line+'" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+dots+'</svg></div><div class="health-trend-values">'+labels+'</div>'}
function healthTrendPanel(){const metrics=Array.isArray(data.healthMetrics)?data.healthMetrics:[],definitions=[["steps","Pasos"],["distance","Distancia"],["heartRate","Frecuencia cardiaca"],["restingHeartRate","Pulso en reposo"],["activeEnergy","Energía activa"],["exercise","Tiempo de ejercicio"],["flights","Pisos subidos"],["weight","Peso"],["oxygen","Saturación de oxígeno"],["respiratory","Frecuencia respiratoria"],["sleep","Sueño"]],available=definitions.filter(([key])=>metrics.some(x=>x.type===key));if(!available.length)return "";const selected=available[0][0];return '<section class="card health-trend-card"><h3>Evolución de tus métricas</h3><p class="muted">Tendencia de los últimos 14 registros importados. Los valores se calculan y muestran solo en este dispositivo.</p><div class="field"><label for="healthTrendType">Indicador</label><select id="healthTrendType">'+available.map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join("")+'</select></div><div id="healthTrendChart">'+healthTrendChart(selected)+'</div></section>'}
function wellbeingPage(){
 const since=new Date();since.setDate(since.getDate()-6);
 const recent=records("wellbeing").filter(x=>x.date&&x.date>=keyDate(since)&&x.date<=today()),sleep=recent.filter(x=>x.kind==="Sueño"),sleepValues=sleep.map(wellbeingDuration).filter(v=>v>0),avgSleep=sleepValues.length?Math.round(sleepValues.reduce((a,b)=>a+b,0)/sleepValues.length):0,activity=recent.filter(x=>x.kind==="Deporte"||x.kind==="Caminata").reduce((sum,x)=>sum+wellbeingDuration(x),0),water=recent.filter(x=>x.kind==="Agua").length,weights=records("wellbeing").filter(x=>x.kind==="Peso"&&x.value!=="").sort((a,b)=>(b.date||"").localeCompare(a.date||"")),latestWeight=weights[0];
 const sleepLabel=avgSleep?Math.floor(avgSleep/60)+" h "+(avgSleep%60?avgSleep%60+" min":""):"Sin datos",activityLabel=activity?activity+" min":"0 min",weightLabel=latestWeight?String(latestWeight.value)+(latestWeight.unit?" "+latestWeight.unit:""):"Sin datos";
 const metrics=Array.isArray(data.healthMetrics)?data.healthMetrics:[],healthRows=metrics.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,12).map(x=>'<div class="health-metric-row"><b>'+esc(x.title)+'</b><span>'+esc(Number(x.value).toLocaleString("es-ES",{maximumFractionDigits:1}))+' '+esc(x.unit||"")+'</span><small>'+dateText(x.date)+' · '+Number(x.samples||0)+' muestras</small></div>').join("");
 const importLabel=data.settings.healthImportAt?"Última importación: "+dateText(data.settings.healthImportAt.slice(0,10)):"Todavía no has importado datos";
 return healthTrendPanel()+'<section class="card wellbeing-card" style="margin-top:16px"><div class="section-head"><div><h3>Registros de bienestar</h3><p>Resumen de los últimos 7 días y seguimiento personal</p></div>'+addBtn("wellbeing","Añadir registro")+'</div><div class="stats-grid wellbeing-stats">'+stat("Sueño medio",sleepLabel,"☾")+stat("Actividad",activityLabel,"↗")+stat("Registros de agua",water,"💧")+stat("Último peso",weightLabel,"⚖")+'</div><p class="muted wellbeing-note">Los resúmenes se calculan solo con los registros que añadas. Para obtener una media de sueño, indica la duración o las horas de acostarte y levantarte.</p>'+list("wellbeing",30)+'</section><section class="card health-import-card"><div class="section-head"><div><h3>Apple Salud y Apple Watch</h3><p>Importación local de un archivo export.xml</p></div><span class="pill">Solo en este dispositivo</span></div><p class="muted">Mi Todo no accede directamente a HealthKit. Exporta tus datos desde Salud y selecciona aquí el archivo XML. Se guardarán resúmenes diarios cifrados; el archivo original no se conserva ni se envía a servidores.</p><p class="muted">'+esc(importLabel)+' · '+metrics.length+' valores diarios importados</p><div class="toolbar"><button class="btn primary" data-action="import-apple-health">Importar archivo XML</button>'+(metrics.length?'<button class="btn secondary" data-action="clear-apple-health">Eliminar datos importados</button>':'')+'</div><input id="healthExportPicker" type="file" accept=".xml,application/xml,text/xml" hidden>'+(healthRows?'<div class="health-metric-list">'+healthRows+'</div>':'<div class="empty"><b>Sin datos importados</b>Los pasos, la distancia, el pulso, el sueño y otras métricas aparecerán aquí tras importar un archivo compatible.</div>')+'<small class="muted">Métricas compatibles: pasos, distancia, frecuencia cardiaca, frecuencia cardiaca en reposo, energía activa, ejercicio, pisos, peso, saturación de oxígeno, frecuencia respiratoria y sueño. Límite del archivo: 200 MB.</small></section>';
}
const saintsCalendar=[
["01-01","Santa María, Madre de Dios; San Manuel; San Basilio"],
["01-02","San Basilio Magno; San Gregorio Nacianceno"],
["01-03","Santísimo Nombre de Jesús; Santa Genoveva"],
["01-04","Santa Isabel Ana Seton; San Rigoberto"],
["01-05","San Juan Nepomuceno Neumann; San Simeón Estilita"],
["01-06","Epifanía del Señor; Santos Reyes Magos"],
["01-07","San Raimundo de Peñafort"],
["01-08","San Severino de Nórico"],
["01-09","Santos Julián y Basilisa; San Eulogio de Córdoba; San Adrián de Canterbury"],
["01-10","San Gregorio de Nisa"],
["01-11","San Higinio"],
["01-12","San Arcadio"],
["01-13","San Hilario de Poitiers"],
["01-14","San Félix de Nola"],
["01-15","San Mauro Abad"],
["01-16","San Marcelo I"],
["01-17","San Antonio Abad"],
["01-18","Santa Prisca"],
["01-19","San Mario; Santa Marta; San Canuto"],
["01-20","San Sebastián; San Fabián"],
["01-21","Santa Inés"],
["01-22","San Vicente; San Anastasio"],
["01-23","San Ildefonso"],
["01-24","San Francisco de Sales"],
["01-25","Conversión de San Pablo"],
["01-26","Santos Timoteo y Tito"],
["01-27","Santa Ángela de Mérici"],
["01-28","Santo Tomás de Aquino"],
["01-29","San Valero de Zaragoza"],
["01-30","Santa Martina; Santa Jacinta Mariscotti"],
["01-31","San Juan Bosco"],
["02-01","Santa Brígida de Irlanda; San Cecilio de Granada"],
["02-02","Presentación del Señor (Nuestra Señora de la Candelaria)"],
["02-03","San Blas; San Óscar"],
["02-04","San Andrés Corsini; San Juan de Brito"],
["02-05","Santa Águeda"],
["02-06","San Pablo Miki y compañeros mártires"],
["02-07","San Ricardo, rey de Inglaterra; San Lorenzo de Spoleto"],
["02-08","San Jerónimo Emiliani; Santa Josefina Bakhita"],
["02-09","Santa Apolonia; San Miguel Febres Cordero"],
["02-10","Santa Escolástica"],
["02-11","Nuestra Señora de Lourdes"],
["02-12","Santa Eulalia de Barcelona; San Benito de Aniano"],
["02-13","Santa Catalina de Ricci"],
["02-14","San Valentín; Santos Cirilo y Metodio"],
["02-15","Santos Faustino y Jovita; San Claudio de la Colombière"],
["02-16","Santa Juliana de Nicomedia; San Onésimo"],
["02-17","Siete Santos Fundadores"],
["02-18","San Eladio de Toledo; San Simeón de Jerusalén"],
["02-19","San Conrado de Piacenza; San Álvaro de Córdoba"],
["02-20","Santos Francisco y Jacinta Marto; San Eleuterio de Tournai"],
["02-21","San Pedro Damián"],
["02-22","Cátedra de San Pedro"],
["02-23","San Policarpo"],
["02-24","San Modesto; San Etelberto de Kent"],
["02-25","San Néstor; San Tarasio de Constantinopla"],
["02-26","San Alejandro de Alejandría; Santa Paula Montal"],
["02-27","San Gabriel de la Dolorosa; San Gregorio de Narek"],
["02-28","San Román de Condat; San Hilario, papa"],
["02-29","San Osvaldo de Worcester; San Juan Casiano; San Augusto Chapdelaine"],
["03-01","San Rosendo; San Albino de Angers; San David de Gales"],
["03-02","Santa Ángela de la Cruz; San Simplicio, papa"],
["03-03","Santos Emeterio y Celedonio; Santa Catalina Drexel"],
["03-04","San Casimiro"],
["03-05","San Juan José de la Cruz"],
["03-06","San Olegario de Barcelona; Santa Coleta de Corbie"],
["03-07","Santas Perpetua y Felicidad"],
["03-08","San Juan de Dios"],
["03-09","Santa Francisca Romana"],
["03-10","Santos Cuarenta Mártires de Sebaste; San Juan Ogilvie"],
["03-11","San Sofronio de Jerusalén; San Constantino de Escocia"],
["03-12","San Inocencio I, papa; San Luis Orione"],
["03-13","San Leandro de Sevilla; Santa Eufrasia"],
["03-14","Santa Matilde; Santa Florentina"],
["03-15","Santa Luisa de Marillac"],
["03-16","San Heriberto de Colonia"],
["03-17","San Patricio"],
["03-18","San Cirilo de Jerusalén"],
["03-19","San José"],
["03-20","San Martín de Braga; San Wulfram de Sens"],
["03-21","San Nicolás de Flüe"],
["03-22","Santa Lea de Roma"],
["03-23","Santo Toribio de Mogrovejo"],
["03-24","San Óscar Romero; Santa Catalina de Suecia"],
["03-25","Anunciación del Señor"],
["03-26","San Braulio de Zaragoza; San Ludgero de Münster"],
["03-27","San Ruperto de Salzburgo"],
["03-28","San Sixto III, papa; San Esteban Harding"],
["03-29","San Segundo de Ávila; San Eustasio de Luxeuil"],
["03-30","San Juan Clímaco"],
["03-31","San Benjamín, diácono y mártir; Santa Balbina"],
["04-01","San Hugo de Grenoble; San Celso de Armagh"],
["04-02","San Francisco de Paula"],
["04-03","San Ricardo de Chichester"],
["04-04","San Isidoro de Sevilla"],
["04-05","San Vicente Ferrer"],
["04-06","San Prudencio de Armentia; San Celestino I, papa"],
["04-07","San Juan Bautista de la Salle"],
["04-08","San Dionisio de Corinto; San Alberto de Jerusalén"],
["04-09","Santa Casilda de Toledo; San Demetrio de Tesalónica"],
["04-10","Santa Magdalena de Canossa; San Fulberto de Chartres"],
["04-11","San Estanislao"],
["04-12","San Julio I, papa; San Zenón de Verona"],
["04-13","San Hermenegildo; San Martín I, papa"],
["04-14","San Telmo; Santos Tiburcio, Valeriano y Máximo"],
["04-15","Santas Basilisa y Anastasia"],
["04-16","Santa Bernardita Soubirous; San Benito José Labre"],
["04-17","San Aniceto, papa"],
["04-18","San Perfecto de Córdoba; San Apolonio el Apologista"],
["04-19","San Expedito; San León IX, papa"],
["04-20","Santa Inés de Montepulciano; San Teodoro de Sikeon"],
["04-21","San Anselmo de Canterbury; San Conrado de Parzham"],
["04-22","Santos Sotero y Cayo, papas"],
["04-23","San Jorge; San Adalberto"],
["04-24","San Fidel de Sigmaringa; San Benito Menni"],
["04-25","San Marcos Evangelista"],
["04-26","Nuestra Señora del Buen Consejo; Santos Cleto y Marcelino, papas"],
["04-27","Nuestra Señora de Montserrat"],
["04-28","San Pedro Chanel; San Luis María Grignion de Montfort; Santa Gianna Beretta Molla"],
["04-29","Santa Catalina de Siena"],
["04-30","San Pío V, papa"],
["05-01","San José Obrero"],
["05-02","San Atanasio"],
["05-03","Santos Felipe y Santiago"],
["05-04","San Florián; Santos mártires de Inglaterra y Gales"],
["05-05","San Ángel de Jerusalén; San Hilario de Arlés"],
["05-06","Santo Domingo Savio; San Juan ante Portam Latinam"],
["05-07","Santa Rosa Venerini; Santa Flavia Domitila"],
["05-08","San Víctor el Moro; Nuestra Señora de Luján"],
["05-09","San Gregorio Ostiense; San Pacomio"],
["05-10","San Juan de Ávila"],
["05-11","San Ignacio de Láconi; San Mamerto de Vienne"],
["05-12","San Pancracio; Santos Nereo y Aquileo; Santo Domingo de la Calzada"],
["05-13","Nuestra Señora de Fátima"],
["05-14","San Matías Apóstol"],
["05-15","San Isidro Labrador"],
["05-16","San Juan Nepomuceno; San Simón Stock; San Ubaldo"],
["05-17","San Pascual Bailón"],
["05-18","San Juan I, papa; San Leonardo Murialdo"],
["05-19","San Pedro Celestino, papa; San Ivo de Kermartin"],
["05-20","San Bernardino de Siena"],
["05-21","San Cristóbal Magallanes y compañeros mártires"],
["05-22","Santa Rita de Casia"],
["05-23","San Juan Bautista de Rossi; San Desiderio de Vienne"],
["05-24","María Auxiliadora; San Vicente de Lérins"],
["05-25","San Beda el Venerable; San Gregorio VII, papa; Santa María Magdalena de Pazzi"],
["05-26","San Felipe Neri"],
["05-27","San Agustín de Canterbury; Santa Restituta"],
["05-28","San Germán de París; San Emilio de Cerdeña"],
["05-29","San Pablo VI, papa; San Maximino de Tréveris"],
["05-30","San Fernando"],
["05-31","Visitación de la Virgen María"],
["06-01","San Justino, mártir"],
["06-02","Santos Marcelino y Pedro, mártires; San Erasmo"],
["06-03","San Carlos Lwanga y compañeros"],
["06-04","Santa Clotilde; San Francisco Caracciolo"],
["06-05","San Bonifacio"],
["06-06","San Norberto"],
["06-07","San Roberto de Newminster; San Antonio María Gianelli"],
["06-08","San Medardo; San Salustiano"],
["06-09","San Efrén de Siria"],
["06-10","San Landerico de París; Santa Olivia de Palermo"],
["06-11","San Bernabé"],
["06-12","San Juan de Sahagún; San Onofre"],
["06-13","San Antonio de Padua"],
["06-14","San Eliseo, profeta; San Metodio de Constantinopla"],
["06-15","Santa María Micaela del Santísimo Sacramento; Santa Germana Cousin; San Vito"],
["06-16","San Juan Francisco Regis; Santa Lutgarda"],
["06-17","San Rainiero de Pisa; Santos Manuel, Sabel e Ismael"],
["06-18","San Gregorio Barbarigo; Santos Marcos y Marceliano"],
["06-19","San Romualdo; Santos Gervasio y Protasio"],
["06-20","San Silverio, papa; San Adalberto de Magdeburgo"],
["06-21","San Luis Gonzaga"],
["06-22","Santos Juan Fisher y Tomás Moro; San Paulino de Nola"],
["06-23","San José Cafasso; Santa Agripina"],
["06-24","Natividad de San Juan Bautista"],
["06-25","Santa Orosia; San Guillermo de Vercelli"],
["06-26","San Josemaría Escrivá; San Pelayo"],
["06-27","San Cirilo de Alejandría; Nuestra Señora del Perpetuo Socorro"],
["06-28","San Ireneo de Lyon"],
["06-29","Santos Pedro y Pablo"],
["06-30","Santos Protomártires de la Iglesia de Roma; San Marcial de Limoges"],
["07-01","San Junípero Serra; San Aarón"],
["07-02","San Bernardino Realino; Santos Proceso y Martiniano"],
["07-03","Santo Tomás Apóstol"],
["07-04","Santa Isabel de Portugal; San Ulrico de Augsburgo"],
["07-05","San Antonio María Zaccaria"],
["07-06","Santa María Goretti; Santa Dominica"],
["07-07","San Fermín; San Willibaldo de Eichstätt"],
["07-08","Santos Aquila y Priscila; San Adriano III, papa"],
["07-09","San Agustín Zhao Rong y compañeros mártires; Santa Verónica Giuliani"],
["07-10","Santa Amalia; Santos siete hermanos mártires"],
["07-11","San Benito"],
["07-12","San Juan Gualberto; Santos Nabor y Félix"],
["07-13","San Enrique"],
["07-14","San Camilo de Lelis; San Francisco Solano; Santa Kateri Tekakwitha"],
["07-15","San Buenaventura"],
["07-16","Nuestra Señora del Carmen"],
["07-17","Santos mártires de Scilli; Beatas mártires de Compiègne"],
["07-18","Santa Marina de Aguas Santas; San Federico de Utrecht"],
["07-19","Santas Justa y Rufina; Santa Macrina la Joven; San Arsenio el Grande"],
["07-20","Santa Margarita de Antioquía; San Apolinar de Rávena; San Elías, profeta"],
["07-21","San Lorenzo de Brindisi; Santa Práxedes"],
["07-22","Santa María Magdalena"],
["07-23","Santa Brígida"],
["07-24","Santa Cristina de Bolsena; San Charbel Makhlouf"],
["07-25","Santiago Apóstol; San Cristóbal"],
["07-26","San Joaquín y Santa Ana"],
["07-27","San Pantaleón; Santa Natalia de Córdoba"],
["07-28","Santos Nazario y Celso"],
["07-29","Santa Marta, Santa María y San Lázaro"],
["07-30","San Pedro Crisólogo; Santa María de Jesús Sacramentado Venegas"],
["07-31","San Ignacio de Loyola"],
["08-01","San Alfonso María de Ligorio; Santos Macabeos"],
["08-02","Nuestra Señora de los Ángeles; San Eusebio de Vercelli; San Pedro Julián Eymard"],
["08-03","Santa Lidia; San Nicodemo"],
["08-04","San Juan María Vianney"],
["08-05","Nuestra Señora de las Nieves"],
["08-06","Transfiguración del Señor"],
["08-07","San Cayetano de Thiene; San Sixto II, papa"],
["08-08","Santo Domingo de Guzmán"],
["08-09","Santa Teresa Benedicta de la Cruz (Edith Stein)"],
["08-10","San Lorenzo"],
["08-11","Santa Clara"],
["08-12","Santa Juana Francisca de Chantal; Santa Hilaria"],
["08-13","Santos Ponciano e Hipólito; Santa Radegunda"],
["08-14","San Maximiliano Kolbe"],
["08-15","Asunción de la Virgen María"],
["08-16","San Roque; San Esteban de Hungría"],
["08-17","San Jacinto de Polonia; Santa Clara de Montefalco"],
["08-18","Santa Elena; San Alberto Hurtado"],
["08-19","San Juan Eudes; San Magín de Tarragona"],
["08-20","San Bernardo"],
["08-21","San Pío X"],
["08-22","Santa María Reina"],
["08-23","Santa Rosa de Lima; San Felipe Benicio"],
["08-24","San Bartolomé Apóstol"],
["08-25","San José de Calasanz; San Luis IX de Francia"],
["08-26","Santa Teresa de Jesús Jornet e Ibars; Nuestra Señora de Czestochowa"],
["08-27","Santa Mónica"],
["08-28","San Agustín"],
["08-29","Martirio de San Juan Bautista"],
["08-30","Santos Félix y Adaucto; San Fiacrio"],
["08-31","San Ramón Nonato; San José de Arimatea"],
["09-01","San Gil Abad; San Josué"],
["09-02","San Antolín de Pamiers"],
["09-03","San Gregorio Magno"],
["09-04","Santa Rosalía de Palermo; Santa Rosa de Viterbo; San Moisés, profeta"],
["09-05","Santa Teresa de Calcuta; San Lorenzo Justiniano"],
["09-06","San Zacarías, profeta; San Eleuterio, abad"],
["09-07","Santa Regina; San Melchor Grodziecki"],
["09-08","Natividad de la Virgen María"],
["09-09","San Pedro Claver; Santa María de la Cabeza"],
["09-10","San Nicolás de Tolentino"],
["09-11","Santos Proto y Jacinto; San Juan Gabriel Perboyre"],
["09-12","Santísimo Nombre de María; San Guido de Anderlecht"],
["09-13","San Juan Crisóstomo"],
["09-14","Exaltación de la Santa Cruz"],
["09-15","Nuestra Señora de los Dolores"],
["09-16","San Cornelio y San Cipriano"],
["09-17","San Roberto Belarmino; Santa Hildegarda de Bingen; San Pedro de Arbués"],
["09-18","San José de Cupertino"],
["09-19","San Jenaro; Santa María de Cervellón"],
["09-20","San Andrés Kim Taegon, San Pablo Chong Hasang y compañeros mártires"],
["09-21","San Mateo Apóstol"],
["09-22","San Mauricio y compañeros mártires"],
["09-23","San Pío de Pietrelcina"],
["09-24","Nuestra Señora de la Merced"],
["09-25","San Cleofás; Santa Aurelia"],
["09-26","San Cosme y San Damián"],
["09-27","San Vicente de Paúl"],
["09-28","San Wenceslao; San Lorenzo Ruiz y compañeros mártires"],
["09-29","Santos Arcángeles Miguel, Gabriel y Rafael"],
["09-30","San Jerónimo"],
["10-01","Santa Teresa del Niño Jesús"],
["10-02","Santos Ángeles Custodios"],
["10-03","San Francisco de Borja"],
["10-04","San Francisco de Asís"],
["10-05","Santa Faustina Kowalska; San Plácido y compañeros mártires"],
["10-06","San Bruno; Santa María Francisca de las Cinco Llagas"],
["10-07","Nuestra Señora del Rosario"],
["10-08","Santa Pelagia; Santa Reparada"],
["10-09","San Dionisio y compañeros mártires; San Juan Leonardi"],
["10-10","Santo Tomás de Villanueva; San Daniel y compañeros mártires"],
["10-11","San Juan XXIII, papa; Santa Soledad Torres Acosta"],
["10-12","Nuestra Señora del Pilar"],
["10-13","San Eduardo el Confesor; San Fausto de Córdoba"],
["10-14","San Calixto I, papa; San Gaudencio de Rímini"],
["10-15","Santa Teresa de Jesús"],
["10-16","Santa Margarita María Alacoque; Santa Eduvigis; San Gerardo Majella"],
["10-17","San Ignacio de Antioquía"],
["10-18","San Lucas Evangelista"],
["10-19","San Pedro de Alcántara"],
["10-20","San Pablo de la Cruz; Santa Irene de Tomar"],
["10-21","Santa Úrsula y compañeras; San Hilarión"],
["10-22","San Juan Pablo II, papa; Santa Salomé"],
["10-23","San Juan de Capistrano"],
["10-24","San Antonio María Claret; San Rafael Arcángel"],
["10-25","Santos Crispín y Crispiniano; Santos Crisanto y Daría"],
["10-26","San Evaristo, papa; San Demetrio de Tesalónica"],
["10-27","Santos Vicente, Sabina y Cristeta; San Frumencio"],
["10-28","Santos Simón y Judas"],
["10-29","San Narciso de Gerona; San Narciso de Jerusalén"],
["10-30","San Marcelo de Tánger; San Claudio y compañeros mártires"],
["10-31","San Alonso Rodríguez; San Quintín"],
["11-01","Todos los Santos"],
["11-02","Conmemoración de los Fieles Difuntos"],
["11-03","San Martín de Porres"],
["11-04","San Carlos Borromeo"],
["11-05","Santos Zacarías e Isabel, padres de Juan Bautista"],
["11-06","San Leonardo de Noblac; San Severo de Barcelona"],
["11-07","San Ernesto de Zwiefalten; San Florencio de Estrasburgo"],
["11-08","San Godofredo de Amiens; Santos cuatro coronados"],
["11-09","Dedicación de la Basílica de Letrán"],
["11-10","San León Magno"],
["11-11","San Martín de Tours"],
["11-12","San Josafat"],
["11-13","San Diego de Alcalá; San Estanislao de Kostka"],
["11-14","San José Pignatelli; San Lorenzo O'Toole"],
["11-15","San Alberto Magno"],
["11-16","Santa Margarita de Escocia; Santa Gertrudis de Helfta; Santa Inés de Asís"],
["11-17","Santa Isabel de Hungría"],
["11-18","Dedicación de las basílicas de San Pedro y San Pablo; Santa Rosa Filipina Duchesne"],
["11-19","Santa Matilde de Hackeborn; San Abdías, profeta"],
["11-20","San Edmundo de Anglia Oriental; San Félix de Valois"],
["11-21","Presentación de la Virgen María"],
["11-22","Santa Cecilia"],
["11-23","San Clemente I"],
["11-24","San Andrés Dung-Lac y compañeros"],
["11-25","Santa Catalina de Alejandría"],
["11-26","San Leonardo de Puerto Mauricio; San Juan Berchmans"],
["11-27","Nuestra Señora de la Medalla Milagrosa; San Virgilio de Salzburgo"],
["11-28","Santa Catalina Labouré; San Santiago de la Marca"],
["11-29","San Saturnino de Tolosa"],
["11-30","San Andrés Apóstol"],
["12-01","San Eloy de Noyon; San Carlos de Foucauld"],
["12-02","Santa Bibiana; San Rafael Kalinowski"],
["12-03","San Francisco Javier"],
["12-04","Santa Bárbara; San Juan Damasceno"],
["12-05","San Sabas; Santa Crispina"],
["12-06","San Nicolás"],
["12-07","San Ambrosio"],
["12-08","Inmaculada Concepción"],
["12-09","San Juan Diego; Santa Leocadia"],
["12-10","Nuestra Señora de Loreto"],
["12-11","San Dámaso I"],
["12-12","Nuestra Señora de Guadalupe"],
["12-13","Santa Lucía"],
["12-14","San Juan de la Cruz"],
["12-15","Santa María Crucificada di Rosa; Santa Virginia Centurione Bracelli"],
["12-16","Santa Adelaida de Borgoña; Santa Albina"],
["12-17","San Lázaro de Betania; San Juan de Mata"],
["12-18","Nuestra Señora de la Esperanza (la O); San Malaquías, profeta"],
["12-19","San Anastasio I, papa; Beato Urbano V"],
["12-20","Santo Domingo de Silos; San Filogonio de Antioquía"],
["12-21","San Pedro Canisio"],
["12-22","Santa Francisca Javier Cabrini; San Zenón, soldado mártir"],
["12-23","San Juan de Kety; Santa Victoria"],
["12-24","San Gregorio de Spoleto; Santos Adán y Eva"],
["12-25","Natividad del Señor"],
["12-26","San Esteban, primer mártir"],
["12-27","San Juan Apóstol y Evangelista"],
["12-28","Santos Inocentes"],
["12-29","Santo Tomás Becket"],
["12-30","San Félix I, papa; San Sabino de Spoleto"],
["12-31","San Silvestre I"]
].map(([date,names])=>({date,names}));
function saintResults(){const query=normalizeText(saintQuery),date=String(saintDate||today()).slice(5);const rows=saintsCalendar.filter(x=>query?normalizeText(x.names).includes(query):saintView==="all"||x.date===date);return rows.length?'<div class="list">'+rows.map(x=>'<article class="item"><div class="item-main"><b>'+esc(x.names)+'</b><small>'+esc(x.date.split('-').reverse().join('/'))+' · Calendario tradicional de santos y celebraciones</small></div></article>').join('')+'</div>':'<div class="empty">No hay coincidencias en esta selección. Prueba otro nombre o fecha.</div>'}
function saintsPage(){const selected=saintsCalendar.find(x=>x.date===String(saintDate||today()).slice(5));const visibleCount=saintQuery?saintsCalendar.filter(x=>normalizeText(x.names).includes(normalizeText(saintQuery))).length:saintView==="all"?saintsCalendar.length:selected?1:0;return heading("Santoral","Consulta por fecha, recorre el año completo o busca una onomástica")+'<section class="card"><div class="form-grid"><div class="field"><label for="saintDate">Consultar fecha</label><input id="saintDate" type="date" value="'+esc(saintDate||today())+'"></div><div class="field"><label for="saintView">Mostrar</label><select id="saintView"><option value="date" '+(saintView==="date"?"selected":"") +'>Fecha seleccionada</option><option value="all" '+(saintView==="all"?"selected":"") +'>Todo el año</option></select></div><div class="field"><label for="saintSearch">Buscar por nombre</label><input id="saintSearch" type="search" value="'+esc(saintQuery)+'" placeholder="Ej. María, José, Antonio"></div></div><p class="muted">'+(saintQuery?"Coincidencias para la búsqueda.":saintView==="all"?"Mostrando las "+saintsCalendar.length+" fechas del calendario local.":selected?"Celebraciones destacadas de la fecha seleccionada.":"No hay una entrada para esta fecha.")+' · '+visibleCount+' '+plural(visibleCount,"resultado","resultados")+'.</p><div id="saintResults">'+saintResults()+'</div><small class="muted">Calendario local de referencia con '+saintsCalendar.length+' fechas, una por cada día del año (incluido el 29 de febrero). Santoral católico habitual en España; cuando hay varios, se muestra primero el principal. Es una selección orientativa, no un calendario exhaustivo ni oficial; no sustituye al calendario litúrgico oficial ni al Martirologio Romano. Las celebraciones pueden variar según diócesis, país y calendario propio.</small><p class="muted"><a href="https://www.conferenciaepiscopal.es/calendario-liturgico-pastoral-2026-2027/" target="_blank" rel="noopener noreferrer">Consultar el Calendario Litúrgico-Pastoral oficial de la CEE 2026–2027 ↗</a></p></section>'}
function galleryPage(){return heading("Galería","Tus fotos y vídeos guardados de forma privada en este dispositivo",'<div class="toolbar"><button class="btn primary" data-action="add-gallery-media">＋ Añadir desde Fotos</button></div>')+'<section class="card"><p class="muted">Selecciona imágenes o vídeos de la fototeca de tu iPhone. Se cifran antes de guardarse localmente; no se suben a ningún servidor.</p><input id="galleryMediaPicker" type="file" accept="image/*,video/*" multiple hidden><div class="attachment-library-toolbar"><input id="gallerySearch" class="search-input" type="search" placeholder="Buscar foto, vídeo o recuerdo" aria-label="Buscar en la galería"><select id="galleryType" aria-label="Filtrar tipo"><option value="all">Fotos y vídeos</option><option value="image">Solo fotografías</option><option value="video">Solo vídeos</option><option value="favorites">Solo favoritos</option></select><select id="gallerySort" aria-label="Ordenar galería"><option value="newest">Más recientes</option><option value="oldest">Más antiguos</option><option value="name">Nombre</option><option value="favorites">Favoritos primero</option></select></div><div id="memoryGallery" class="photo-gallery"><p class="muted">Cargando tu galería…</p></div></section>'}
/* MEDICINAS149-START: lógica pura de Medicinas y calendario (test.149).
   Se prueba en tests/medicinas149.test.mjs extrayendo este bloque.
   Días ISO: 1=lunes … 7=domingo. Todo local; nada sale del dispositivo
   salvo el evento que la persona comparte a Apple Calendar con su toque. */
function medPad(n){return String(n).padStart(2,"0")}
function medIsDateKey(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(v||"")))return false;var p=String(v).split("-").map(Number);var d=new Date(Date.UTC(p[0],p[1]-1,p[2]));return d.getUTCFullYear()===p[0]&&d.getUTCMonth()===p[1]-1&&d.getUTCDate()===p[2]}
function medAddDays(key,days){var p=String(key).split("-").map(Number);var d=new Date(Date.UTC(p[0],p[1]-1,p[2]+Number(days||0)));return d.getUTCFullYear()+"-"+medPad(d.getUTCMonth()+1)+"-"+medPad(d.getUTCDate())}
function medIsoDay(key){var p=String(key).split("-").map(Number);var js=new Date(Date.UTC(p[0],p[1]-1,p[2])).getUTCDay();return js===0?7:js}
function medNormalizeTimes(v){
 var raw=Array.isArray(v)?v:String(v||"").split(/[\s,;]+/);
 var out=[];
 raw.forEach(function(t){var m=/^(\d{1,2}):(\d{2})$/.exec(String(t||"").trim());if(!m)return;var h=Number(m[1]),mm=Number(m[2]);if(h>23||mm>59)return;var s=medPad(h)+":"+medPad(mm);if(!out.includes(s))out.push(s)});
 return out.sort();
}
function medNormalizeDays(v){
 var out=[];
 (Array.isArray(v)?v:[]).forEach(function(d){var n=Number(d);if(Number.isInteger(n)&&n>=1&&n<=7&&!out.includes(n))out.push(n)});
 return out.sort(function(a,b){return a-b});
}
function medEndDate(med){
 if(!med)return "";
 if(medIsDateKey(med.endDate))return med.endDate;
 var dur=Number(med.durationDays);
 if(medIsDateKey(med.startDate)&&Number.isInteger(dur)&&dur>=1)return medAddDays(med.startDate,dur-1);
 return "";
}
function medOccursOn(med,dateKey){
 if(!med||!medIsDateKey(med.startDate)||!medIsDateKey(dateKey))return false;
 if(dateKey<med.startDate)return false;
 var end=medEndDate(med);
 if(end&&dateKey>end)return false;
 return medNormalizeDays(med.days).includes(medIsoDay(dateKey));
}
function medFirstOccurrence(med,fromKey){
 if(!med||!medIsDateKey(med.startDate))return "";
 var start=medIsDateKey(fromKey)&&fromKey>med.startDate?fromKey:med.startDate;
 var end=medEndDate(med);
 for(var i=0;i<370;i++){var day=medAddDays(start,i);if(end&&day>end)return "";if(medOccursOn(med,day))return day}
 return "";
}
function medValidate(input){
 var x=input||{},errors=[];
 var title=String(x.title||"").trim().slice(0,120);
 var dose=String(x.dose||"").trim().slice(0,80);
 var times=medNormalizeTimes(x.times);
 var rawTimes=Array.isArray(x.times)?x.times:String(x.times||"").split(/[\s,;]+/).filter(Boolean);
 var days=medNormalizeDays(x.days);
 var startDate=String(x.startDate||"").trim();
 var endDate=String(x.endDate||"").trim();
 var durationDays=x.durationDays===""||x.durationDays==null?null:Number(x.durationDays);
 if(!title)errors.push("Escribe el nombre de la medicina.");
 if(!times.length)errors.push("Pon al menos una hora de toma, por ejemplo 08:00.");
 if(rawTimes.length&&times.length!==new Set(rawTimes.map(function(t){var m=/^(\d{1,2}):(\d{2})$/.exec(String(t).trim());return m?medPad(Number(m[1]))+":"+m[2]:String(t)})).size)errors.push("Revisa las horas: usa el formato HH:MM, por ejemplo 08:00, 14:00, 22:00.");
 if(times.length>8)errors.push("Como máximo 8 tomas al día por medicina.");
 if(!days.length)errors.push("Elige al menos un día de la semana.");
 if(!medIsDateKey(startDate))errors.push("Pon una fecha de inicio válida.");
 if(endDate&&!medIsDateKey(endDate))errors.push("La fecha de fin no es válida; corrígela o déjala vacía.");
 if(endDate&&medIsDateKey(startDate)&&endDate<startDate)errors.push("La fecha de fin es anterior a la de inicio.");
 if(durationDays!==null&&(!Number.isInteger(durationDays)||durationDays<1||durationDays>3650))errors.push("La duración debe ser un número de días entre 1 y 3650, o déjala vacía.");
 var med={title:title,dose:dose,times:times,days:days,startDate:startDate,endDate:endDate||"",durationDays:durationDays,notes:String(x.notes||"").trim().slice(0,1000)};
 if(!errors.length&&endDate&&durationDays!==null&&medAddDays(startDate,durationDays-1)!==endDate)errors.push("La fecha de fin y la duración no coinciden: deja solo una de las dos.");
 if(!errors.length&&!medFirstOccurrence(med))errors.push("Con esos días y fechas no hay ninguna toma: revisa el inicio, el fin y los días elegidos.");
 return {ok:!errors.length,errors:errors,medicine:med};
}
function medDosesForDate(medicines,checks,dateKey){
 var out=[];
 (Array.isArray(medicines)?medicines:[]).forEach(function(med){
  if(!med||!med.id||!medOccursOn(med,dateKey))return;
  medNormalizeTimes(med.times).forEach(function(time){
   var status=checks&&checks[med.id]?checks[med.id][dateKey+"T"+time]:"";
   out.push({medicineId:med.id,title:med.title||"Medicina",dose:med.dose||"",date:dateKey,time:time,status:status==="taken"||status==="skipped"?status:"pending"});
  });
 });
 return out.sort(function(a,b){return a.time.localeCompare(b.time)||a.title.localeCompare(b.title,"es")});
}
function medApplyCheck(checks,medicineId,dateKey,time,status){
 var next=JSON.parse(JSON.stringify(checks&&typeof checks==="object"&&!Array.isArray(checks)?checks:{}));
 if(!medicineId||!medIsDateKey(dateKey)||!/^\d{2}:\d{2}$/.test(String(time||"")))return next;
 next[medicineId]=next[medicineId]&&typeof next[medicineId]==="object"?next[medicineId]:{};
 var key=dateKey+"T"+time;
 if(status==="taken"||status==="skipped")next[medicineId][key]=status;
 else delete next[medicineId][key];
 if(!Object.keys(next[medicineId]).length)delete next[medicineId];
 return next;
}
function medHistory(medicines,checks,limit){
 var byId={};(Array.isArray(medicines)?medicines:[]).forEach(function(m){if(m&&m.id)byId[m.id]=m});
 var out=[];
 Object.keys(checks&&typeof checks==="object"?checks:{}).forEach(function(id){
  Object.keys(checks[id]||{}).forEach(function(key){
   var m=/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(key);if(!m)return;
   var status=checks[id][key];if(status!=="taken"&&status!=="skipped")return;
   out.push({medicineId:id,title:byId[id]?byId[id].title:"Medicina eliminada",dose:byId[id]?byId[id].dose||"":"",date:m[1],time:m[2],status:status});
  });
 });
 out.sort(function(a,b){return (b.date+b.time).localeCompare(a.date+a.time)});
 return out.slice(0,Number(limit)>0?Number(limit):50);
}
function medDueDoses(medicines,checks,now,notified){
 var ref=now&&typeof now.getTime==="function"?now:new Date();
 var dateKey=ref.getFullYear()+"-"+medPad(ref.getMonth()+1)+"-"+medPad(ref.getDate());
 var hhmm=medPad(ref.getHours())+":"+medPad(ref.getMinutes());
 return medDosesForDate(medicines,checks,dateKey).filter(function(d){
  return d.status==="pending"&&d.time<=hhmm&&!(notified&&notified[d.medicineId+":"+d.date+"T"+d.time]);
 });
}
function medEscapeIcs(v){return String(v==null?"":v).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n")}
function medFoldIcs(line){
 var bytes=function(s){return typeof TextEncoder!=="undefined"?new TextEncoder().encode(s).length:s.length};
 if(bytes(line)<=75)return line;
 var out="",cur="";
 for(var i=0;i<line.length;i++){var ch=line[i];if(bytes(cur+ch)>75){out+=cur+"\r\n ";cur=ch}else cur+=ch}
 return out+cur;
}
/* Desfase Europe/Madrid (horas) para una fecha: CEST (UTC+2) desde el
   último domingo de marzo hasta el último domingo de octubre. */
function medMadridOffsetHours(dateKey){
 var p=String(dateKey).split("-").map(Number),y=p[0];
 var lastSunday=function(month){var d=new Date(Date.UTC(y,month,0));return d.getUTCDate()-d.getUTCDay()};
 var start=y+"-03-"+medPad(lastSunday(3)),end=y+"-10-"+medPad(lastSunday(10));
 return dateKey>=start&&dateKey<end?2:1;
}
function medUntilUtc(endDateKey){
 var p=String(endDateKey).split("-").map(Number);
 var utcMs=Date.UTC(p[0],p[1]-1,p[2],23,59,59)-medMadridOffsetHours(endDateKey)*3600000;
 var d=new Date(utcMs);
 return d.getUTCFullYear()+medPad(d.getUTCMonth()+1)+medPad(d.getUTCDate())+"T"+medPad(d.getUTCHours())+medPad(d.getUTCMinutes())+medPad(d.getUTCSeconds())+"Z";
}
var MED_BYDAY=["MO","TU","WE","TH","FR","SA","SU"];
/* Eventos genéricos para Apple Calendar: {uid,title,date,time,endTime,
   notes,place,rrule,alarm} con hora Europe/Madrid o todo el día. */
function buildCalendarIcs(events,stampIso){
 var stamp=String(stampIso||new Date().toISOString()).replace(/[-:]/g,"").replace(/\.\d{3}/,"").replace(/Z?$/,"Z");
 var lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Mi Todo//ES","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:Mi Todo"];
 var count=0;
 (Array.isArray(events)?events:[]).forEach(function(ev){
  if(!ev||!medIsDateKey(ev.date)||!String(ev.title||"").trim())return;
  count++;
  lines.push("BEGIN:VEVENT");
  lines.push("UID:"+medEscapeIcs(ev.uid||("evento-"+count+"@mi-dia")));
  lines.push("DTSTAMP:"+stamp);
  var time=/^\d{2}:\d{2}$/.test(String(ev.time||""))?ev.time:"";
  if(time){
   var endTime=/^\d{2}:\d{2}$/.test(String(ev.endTime||""))?ev.endTime:"";
   var endDate=ev.date;
   if(!endTime){var total=Number(time.slice(0,2))*60+Number(time.slice(3,5))+15;endTime=medPad(Math.floor(total/60)%24)+":"+medPad(total%60);if(total>=1440)endDate=medAddDays(ev.date,1)}
   else if(endTime<=time)endDate=medAddDays(ev.date,1);
   lines.push("DTSTART;TZID=Europe/Madrid:"+ev.date.replace(/-/g,"")+"T"+time.replace(":","")+"00");
   lines.push("DTEND;TZID=Europe/Madrid:"+endDate.replace(/-/g,"")+"T"+endTime.replace(":","")+"00");
  }else{
   lines.push("DTSTART;VALUE=DATE:"+ev.date.replace(/-/g,""));
   lines.push("DTEND;VALUE=DATE:"+medAddDays(ev.date,1).replace(/-/g,""));
  }
  if(ev.rrule)lines.push("RRULE:"+ev.rrule);
  lines.push("SUMMARY:"+medEscapeIcs(ev.title));
  if(ev.notes)lines.push("DESCRIPTION:"+medEscapeIcs(ev.notes));
  if(ev.place)lines.push("LOCATION:"+medEscapeIcs(ev.place));
  lines.push("CATEGORIES:Mi Todo");
  if(ev.alarm!==false){
   lines.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+medEscapeIcs(ev.title),"TRIGGER:"+(ev.alarmTrigger||"PT0M"),"END:VALARM");
  }
  lines.push("END:VEVENT");
 });
 lines.push("END:VCALENDAR");
 return count?lines.map(medFoldIcs).join("\r\n")+"\r\n":"";
}
function medMedicineEvents(med){
 if(!med||!med.id)return [];
 var first=medFirstOccurrence(med);
 if(!first)return [];
 var end=medEndDate(med);
 var byday=medNormalizeDays(med.days).map(function(d){return MED_BYDAY[d-1]}).join(",");
 var rrule="FREQ=WEEKLY;BYDAY="+byday+(end?";UNTIL="+medUntilUtc(end):"");
 var title="💊 "+String(med.title||"Medicina").trim()+(med.dose?" "+String(med.dose).trim():"");
 var notes=["Toma de medicina creada en Mi Todo.",med.notes||""].filter(Boolean).join("\n");
 return medNormalizeTimes(med.times).map(function(time){
  return {uid:"medicine-"+String(med.id).replace(/[^A-Za-z0-9._-]/g,"-")+"-"+time.replace(":","")+"@mi-dia",
   title:title,date:first,time:time,notes:notes,rrule:rrule,alarmTrigger:"PT0M"};
 });
}
function medBuildIcs(medicines,stampIso){
 var list=Array.isArray(medicines)?medicines:[medicines];
 var events=[];list.forEach(function(m){events=events.concat(medMedicineEvents(m))});
 return buildCalendarIcs(events,stampIso);
}
/* MEDICINAS149-END */

let medicineEditId=null,medicineQuery="",medicineFormError="";
const MED_DAY_LABELS=["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];
function medDaysText(days){const d=medNormalizeDays(days);return d.length===7?"Todos los días":d.map(x=>MED_DAY_LABELS[x-1]).join(", ")}
function medScheduleText(med){
 const end=medEndDate(med);
 return medNormalizeTimes(med.times).join(", ")+" · "+medDaysText(med.days)+" · desde "+dateText(med.startDate)+(end?" hasta "+dateText(end):" · sin fecha de fin");
}
function medicinesHomeCard(){
 try{
  const doses=medDosesForDate(data.medicines||[],data.medicineChecks||{},today());
  const pending=doses.filter(d=>d.status==="pending");
  if(!doses.length)return "";
  return '<section class="card reminders-card"><div class="section-head"><div><h3 class="home-link" data-go="medicines" title="Toca para abrir Medicinas">💊 Medicinas de hoy</h3><p>'+(pending.length?pending.length+" "+plural(pending.length,"toma pendiente","tomas pendientes"):"Todas las tomas de hoy están marcadas")+'</p></div><button class="btn secondary" data-go="medicines">Abrir</button></div>'+doses.slice(0,5).map(d=>'<div class="reminder-row"><span class="reminder-time">'+esc(d.time)+'</span><span>'+esc(d.title)+(d.dose?" · "+esc(d.dose):"")+'</span><span class="pill">'+(d.status==="taken"?"✓ Tomada":d.status==="skipped"?"Omitida":"Pendiente")+'</span></div>').join("")+'</section>';
 }catch(error){console.warn("Medicinas en Inicio:",error);return ""}
}
async function checkMedicineReminders(){
 if(!dataKey||appLocked)return;
 try{
  data.settings.medicineNotified=data.settings.medicineNotified&&typeof data.settings.medicineNotified==="object"?data.settings.medicineNotified:{};
  const due=medDueDoses(data.medicines||[],data.medicineChecks||{},new Date(),data.settings.medicineNotified);
  if(!due.length)return;
  const cutoff=medAddDays(today(),-7);
  Object.keys(data.settings.medicineNotified).forEach(k=>{const m=/:(\d{4}-\d{2}-\d{2})T/.exec(k);if(m&&m[1]<cutoff)delete data.settings.medicineNotified[k]});
  due.forEach(d=>{data.settings.medicineNotified[d.medicineId+":"+d.date+"T"+d.time]=new Date().toISOString()});
  await save();
  const hide=data.settings.hideNotificationContent!==false;
  const body=due.length===1?("💊 "+due[0].time+" · "+due[0].title+(due[0].dose?" "+due[0].dose:"")):("💊 Tienes "+due.length+" tomas de medicinas pendientes de hoy. Ábrelas en Módulos → Medicinas.");
  toast(body);
  if("Notification" in window&&Notification.permission==="granted"){
   try{
    const title=hide?"Mi Todo · Recordatorio":"Mi Todo · Medicinas";
    const noteBody=hide?"Tienes un aviso pendiente. Abre Mi Todo para verlo.":body;
    if("serviceWorker" in navigator){const reg=await navigator.serviceWorker.ready;await reg.showNotification(title,{body:noteBody,tag:"midia-medicines-"+today()})}
    else new Notification(title,{body:noteBody});
   }catch(error){console.warn("Notificación de medicinas:",error)}
  }
  if(active==="medicines"||active==="home")render();
 }catch(error){console.warn("Avisos de medicinas:",error)}
}
async function shareIcsToAppleCalendar(ics,filename,title,what){
 if(!ics){toast("No hay ningún evento válido para añadir a Apple Calendar. Revisa las fechas.");return false}
 if(!(await confirmPlainExport(what))){toast("Cancelado. No se ha compartido ni generado nada.");return false}
 const blob=new Blob([ics],{type:"text/calendar;charset=utf-8"});
 try{
  const file=new File([blob],filename,{type:"text/calendar"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
   await navigator.share({files:[file],title:title});
   toast("Si elegiste Calendario, toca «Añadir todos» y elige el calendario. No se ha guardado ningún archivo en Archivos.");
   return true;
  }
 }catch(error){
  if(error&&error.name==="AbortError"){toast("Cancelado: no se ha añadido nada a Apple Calendar.");return false}
  console.warn("Compartir a Apple Calendar:",error);
 }
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
 toast("Este navegador no permite compartir directo a Calendario: como último recurso se ha descargado el .ics; ábrelo desde Archivos → Descargas y toca «Añadir todos».");
 return true;
}
function appleCalendarHelpHtml(extra){
 return '<section class="card"><h3>📅 Añadir a Apple Calendar sin descargar archivos</h3>'+
 '<p class="muted">iOS no deja que una web escriba directamente en tu calendario; con el botón «Añadir a Apple Calendar» se abre la hoja de compartir y tocas <b>Calendario</b> → <b>Añadir todos</b> → elige el calendario. Así el aviso suena en Apple Calendar aunque Mi Todo esté cerrada, y <b>no se guarda ningún archivo en Archivos</b>.</p>'+
 '<p class="muted">No usamos un enlace webcal de suscripción porque exigiría publicar tus datos en un servidor, y Mi Todo es local y privado (LOPD). Si cambias horarios o fechas, vuelve a pulsar el botón: cada evento conserva su identificador y Apple Calendar actualiza el existente sin duplicarlo. Solo si tu navegador no permite compartir, la app descargará el .ics como último recurso y te lo dirá en pantalla.</p>'+
 (extra||"")+'</section>';
}
function medicineFormHtml(){
 const editing=medicineEditId==="new"?null:(medicineEditId?(data.medicines||[]).find(m=>m.id===medicineEditId):null);
 if(!medicineEditId)return "";
 const m=editing||{title:"",dose:"",times:["08:00"],days:[1,2,3,4,5,6,7],startDate:today(),endDate:"",durationDays:"",notes:""};
 return '<section class="card"><h3>'+(editing?"Editar medicina":"Nueva medicina")+'</h3>'+
 (medicineFormError?'<p class="muted" role="alert">⚠ '+esc(medicineFormError)+'</p>':"")+
 '<form id="medicineForm" novalidate><div class="form-grid">'+
 '<div class="field"><label for="medTitle">Nombre *</label><input id="medTitle" name="title" maxlength="120" required value="'+esc(m.title||"")+'" placeholder="Ej. Paracetamol"></div>'+
 '<div class="field"><label for="medDose">Dosis</label><input id="medDose" name="dose" maxlength="80" value="'+esc(m.dose||"")+'" placeholder="Ej. 1 comprimido de 500 mg"></div>'+
 '<div class="field full"><label for="medTimes">Horarios de toma * (separados por comas)</label><input id="medTimes" name="times" inputmode="numeric" maxlength="80" required value="'+esc(medNormalizeTimes(m.times).join(", "))+'" placeholder="08:00, 14:00, 22:00"><small class="muted">Varias tomas al día: escribe cada hora en formato HH:MM.</small></div>'+
 '<div class="field full"><label>Días de la semana *</label><div class="toolbar" role="group" aria-label="Días de la semana">'+MED_DAY_LABELS.map((label,i)=>'<label class="pill" style="display:inline-flex;align-items:center;gap:6px;min-height:44px"><input type="checkbox" name="days" value="'+(i+1)+'" '+(medNormalizeDays(m.days).includes(i+1)?"checked":"")+' style="width:20px;height:20px">'+label+'</label>').join("")+'</div></div>'+
 '<div class="field"><label for="medStart">Fecha de inicio *</label><input id="medStart" name="startDate" type="date" lang="es-ES" required value="'+esc(m.startDate||today())+'"></div>'+
 '<div class="field"><label for="medEnd">Fecha de fin (opcional)</label><input id="medEnd" name="endDate" type="date" lang="es-ES" value="'+esc(m.endDate||"")+'"></div>'+
 '<div class="field"><label for="medDuration">o duración en días (opcional)</label><input id="medDuration" name="durationDays" type="number" min="1" max="3650" inputmode="numeric" value="'+esc(m.durationDays==null?"":m.durationDays)+'" placeholder="Ej. 7"><small class="muted">Deja fin y duración vacíos si es un tratamiento continuo.</small></div>'+
 '<div class="field full"><label for="medNotes">Notas</label><textarea id="medNotes" name="notes" maxlength="1000" placeholder="Ej. Con comida. No tomar en ayunas.">'+esc(m.notes||"")+'</textarea></div>'+
 '</div><div class="toolbar"><button class="btn primary" type="submit">'+(editing?"Guardar cambios":"Añadir medicina")+'</button><button class="btn secondary" type="button" data-med-action="cancel">Cancelar</button></div></form></section>';
}
function medicinesListHtml(){
 const q=normalizeText(medicineQuery);
 const list=(data.medicines||[]).filter(m=>!q||normalizeText([m.title,m.dose,m.notes,medScheduleText(m)].join(" ")).includes(q))
  .slice().sort((a,b)=>String(a.title||"").localeCompare(String(b.title||""),"es"));
 if(!(data.medicines||[]).length)return empty("Añade tu primera medicina con «＋ Nueva medicina»: nombre, dosis, horarios y días.");
 if(!list.length)return empty("Ninguna medicina coincide con la búsqueda.");
 return '<div class="list">'+list.map(m=>{
  const end=medEndDate(m),finished=end&&end<today();
  return '<article class="item"><div class="item-main"><b>💊 '+esc(m.title)+(m.dose?" · "+esc(m.dose):"")+(finished?' <span class="pill">Tratamiento terminado</span>':"")+'</b><small>'+esc(medScheduleText(m))+'</small>'+(m.notes?'<p class="item-detail">'+esc(m.notes)+'</p>':"")+'</div>'+
  '<div class="item-controls"><button class="item-action" data-med-action="calendar" data-id="'+esc(m.id)+'">📅 Añadir a Apple Calendar</button>'+
  '<button class="item-action" data-med-action="edit" data-id="'+esc(m.id)+'">Editar</button>'+
  '<button class="item-action" data-med-action="delete" data-id="'+esc(m.id)+'" aria-label="Eliminar '+esc(m.title||"medicina")+'">×</button></div></article>';
 }).join("")+'</div>';
}
function medicinesPage(){
 const meds=data.medicines||[],doses=medDosesForDate(meds,data.medicineChecks||{},today());
 const taken=doses.filter(d=>d.status==="taken").length,pending=doses.filter(d=>d.status==="pending").length;
 const history=medHistory(meds,data.medicineChecks||{},30);
 const todayHtml=doses.length?'<div class="list">'+doses.map(d=>'<article class="item"><div class="item-main"><b>'+esc(d.time)+' · '+esc(d.title)+(d.dose?" · "+esc(d.dose):"")+'</b><small>'+(d.status==="taken"?"✓ Tomada":d.status==="skipped"?"Omitida":"Pendiente")+'</small></div><div class="item-controls">'+
  (d.status!=="taken"?'<button class="btn primary" data-med-action="taken" data-id="'+esc(d.medicineId)+'" data-time="'+esc(d.time)+'">✓ Tomada</button>':"")+
  (d.status!=="skipped"?'<button class="btn secondary" data-med-action="skipped" data-id="'+esc(d.medicineId)+'" data-time="'+esc(d.time)+'">Omitida</button>':"")+
  (d.status!=="pending"?'<button class="item-action" data-med-action="pending" data-id="'+esc(d.medicineId)+'" data-time="'+esc(d.time)+'">Desmarcar</button>':"")+
  '</div></article>').join("")+'</div>':empty("Hoy no toca ninguna toma con los horarios y días guardados.");
 return heading("💊 Medicinas","Tomas, horarios e historial, guardados cifrados en tu iPhone",
   '<div class="toolbar"><button class="btn primary" data-med-action="new">＋ Nueva medicina</button>'+
   (meds.length?'<button class="btn secondary" data-med-action="calendar-all">📅 Añadir todas a Apple Calendar</button>':"")+'</div>')+
 '<div class="stats-grid">'+stat("Medicinas",meds.length,"💊")+stat("Tomas hoy",doses.length,"🕐")+stat("Tomadas hoy",taken,"✓")+stat("Pendientes hoy",pending,"○")+'</div>'+
 medicineFormHtml()+
 '<section class="card"><h3>Tomas de hoy · '+esc(dateText(today()))+'</h3>'+todayHtml+
 '<p class="muted">Mientras Mi Todo está abierta te avisa en la app a la hora de cada toma'+("Notification" in window&&Notification.permission==="granted"?" y con notificación del sistema (permiso concedido).":"; si activas las notificaciones, también con aviso del sistema.")+' Una PWA sin servidor no puede garantizar avisos con la app cerrada: para eso añade las tomas a Apple Calendar.</p>'+
 '<div class="toolbar"><button class="btn secondary" data-action="enable-reminders">Activar / revisar avisos</button></div></section>'+
 '<section class="card"><h3>Mis medicinas</h3><div class="field"><label for="medicineSearch">Buscar medicina</label><input id="medicineSearch" class="search-input" type="search" value="'+esc(medicineQuery)+'" placeholder="Nombre, dosis o nota…" autocomplete="off" style="max-width:100%"></div><div id="medicinesList">'+medicinesListHtml()+'</div>'+
 '<p class="muted">Todo se guarda cifrado en este dispositivo, entra en tu copia de seguridad cifrada y se elimina con «Borrar todos los datos». Nada se envía a ningún servidor; solo sale el evento que tú compartas a Apple Calendar, con aviso previo.</p></section>'+
 '<section class="card"><h3>Historial de tomas</h3>'+(history.length?'<div class="list">'+history.map(h=>'<article class="item"><div class="item-main"><b>'+(h.status==="taken"?"✓":"○")+' '+esc(h.title)+(h.dose?" · "+esc(h.dose):"")+'</b><small>'+esc(dateText(h.date))+' · '+esc(h.time)+' · '+(h.status==="taken"?"Tomada":"Omitida")+'</small></div></article>').join("")+'</div>':empty("Cuando marques tomas como tomadas u omitidas, aparecerán aquí."))+'</section>'+
 appleCalendarHelpHtml();
}
async function submitMedicineForm(form){
 const fd=new FormData(form);
 const result=medValidate({title:fd.get("title"),dose:fd.get("dose"),times:fd.get("times"),
  days:fd.getAll("days"),startDate:fd.get("startDate"),endDate:fd.get("endDate"),
  durationDays:fd.get("durationDays"),notes:fd.get("notes")});
 if(!result.ok){medicineFormError=result.errors.join(" ");render();toast(medicineFormError);return}
 medicineFormError="";
 const previous=JSON.parse(JSON.stringify(data.medicines||[]));
 const nowIso=new Date().toISOString();
 if(medicineEditId&&medicineEditId!=="new"){
  const existing=(data.medicines||[]).find(m=>m.id===medicineEditId);
  if(!existing){toast("No se encuentra esa medicina; puede que se haya borrado en otra pestaña.");medicineEditId=null;render();return}
  data.medicines=data.medicines.map(m=>m.id===medicineEditId?{...m,...result.medicine,updatedAt:nowIso}:m);
 }else{
  data.medicines=[...(data.medicines||[]),{id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),createdAt:nowIso,updatedAt:nowIso,...result.medicine}];
 }
 if(!await save()){data.medicines=previous;toast("No se pudo guardar la medicina cifrada. No des por guardado el cambio.");render();return}
 medicineEditId=null;render();
 toast("Medicina guardada cifrada en este dispositivo. Pulsa «📅 Añadir a Apple Calendar» para que te avise aunque Mi Todo esté cerrada.");
 checkMedicineReminders();
}
async function handleMedicineAction(action,id,time){
 if(action==="new"){medicineEditId="new";medicineFormError="";render();document.getElementById("medTitle")?.focus();return}
 if(action==="cancel"){medicineEditId=null;medicineFormError="";render();return}
 if(action==="edit"){medicineEditId=id;medicineFormError="";render();document.getElementById("medTitle")?.focus();return}
 if(action==="taken"||action==="skipped"||action==="pending"){
  const previous=JSON.parse(JSON.stringify(data.medicineChecks||{}));
  data.medicineChecks=medApplyCheck(data.medicineChecks||{},id,today(),time,action==="pending"?null:action);
  if(!await save()){data.medicineChecks=previous;toast("No se pudo guardar la marca de la toma.");render();return}
  render();toast(action==="taken"?"Toma marcada como tomada. ✓":action==="skipped"?"Toma marcada como omitida.":"Marca retirada; la toma vuelve a estar pendiente.");
  return;
 }
 if(action==="delete"){
  const med=(data.medicines||[]).find(m=>m.id===id);
  if(!med){toast("No se encuentra esa medicina.");return}
  if(!(await confirmDialog("«"+(med.title||"Esta medicina")+"» y su historial de tomas se moverán a la papelera (30 días para recuperarlos). Si la añadiste a Apple Calendar, borra allí también el evento repetido. ¿Eliminar?","Eliminar medicina","Eliminar")))return;
  const checks=(data.medicineChecks||{})[id];
  if(!await moveToTrash("medicines",id,checks?{medicineChecks:JSON.parse(JSON.stringify(checks))}:null)){toast("No se pudo eliminar la medicina.");render();return}
  const prevChecks=data.medicineChecks;
  data.medicineChecks=JSON.parse(JSON.stringify(data.medicineChecks||{}));delete data.medicineChecks[id];
  if(!await save()){data.medicineChecks=prevChecks}
  if(medicineEditId===id)medicineEditId=null;
  render();toast("Medicina e historial movidos a la papelera (30 días para recuperarlos).");
  return;
 }
 if(action==="calendar"||action==="calendar-all"){
  const meds=action==="calendar-all"?(data.medicines||[]):(data.medicines||[]).filter(m=>m.id===id);
  if(!meds.length){toast("No se encuentra esa medicina.");return}
  const slug=action==="calendar-all"?"medicinas":String(meds[0].title||"medicina").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40)||"medicina";
  await shareIcsToAppleCalendar(medBuildIcs(meds),"mi-todo-"+slug+".ics",
   action==="calendar-all"?"Medicinas de Mi Todo":"💊 "+meds[0].title,
   "el evento de medicinas para Apple Calendar");
 }
}

/* SALUD149-START: lógica pura de Salud (test.149). Peso, tensión,
   citas médicas y analíticas en data.healthEntries (cifrado). */
function healthValidate(input){
 var x=input||{},errors=[];
 var kinds=["peso","tension","cita","analitica"];
 var kind=kinds.includes(x.kind)?x.kind:"";
 var date=String(x.date||"").trim();
 var time=/^\d{2}:\d{2}$/.test(String(x.time||"").trim())?String(x.time).trim():"";
 if(x.time&&!time)errors.push("La hora no es válida; usa HH:MM o déjala vacía.");
 var num=function(v){if(v===""||v==null)return null;var n=Number(String(v).replace(",","."));return Number.isFinite(n)?n:NaN};
 var value=num(x.value),value2=num(x.value2);
 if(!kind)errors.push("Elige el tipo de registro.");
 if(!medIsDateKey(date))errors.push("Pon una fecha válida.");
 if(kind==="peso"&&(value===null||Number.isNaN(value)||value<=0||value>500))errors.push("Pon tu peso en kg, por ejemplo 72,5.");
 if(kind==="tension"&&(value===null||value2===null||Number.isNaN(value)||Number.isNaN(value2)||value<40||value>300||value2<20||value2>200))errors.push("Pon la tensión como sistólica/diastólica, por ejemplo 120 y 80.");
 if(kind==="tension"&&value!==null&&value2!==null&&value<=value2)errors.push("La sistólica (primer número) debe ser mayor que la diastólica.");
 if(kind==="cita"&&!String(x.title||"").trim())errors.push("Escribe con quién o para qué es la cita.");
 if(kind==="analitica"&&!String(x.title||"").trim())errors.push("Escribe qué mide la analítica, por ejemplo Colesterol total.");
 if(kind==="analitica"&&value!==null&&Number.isNaN(value))errors.push("El resultado debe ser un número, o déjalo vacío y escríbelo en notas.");
 var entry={kind:kind,date:date,time:time,title:String(x.title||"").trim().slice(0,120),
  value:value,value2:kind==="tension"?value2:null,unit:String(x.unit||"").trim().slice(0,20),
  place:String(x.place||"").trim().slice(0,120),notes:String(x.notes||"").trim().slice(0,1000)};
 if(kind==="peso"&&!entry.unit)entry.unit="kg";
 if(kind==="tension"&&!entry.unit)entry.unit="mmHg";
 return {ok:!errors.length,errors:errors,entry:entry};
}
function healthSorted(entries,kind){
 return (Array.isArray(entries)?entries:[]).filter(function(e){return e&&(!kind||e.kind===kind)})
  .slice().sort(function(a,b){return String(b.date+"T"+(b.time||"00:00")).localeCompare(String(a.date+"T"+(a.time||"00:00")))});
}
function healthNextAppointment(entries,todayKey){
 return healthSorted(entries,"cita").filter(function(e){return e.date>=todayKey})
  .sort(function(a,b){return String(a.date+"T"+(a.time||"23:59")).localeCompare(String(b.date+"T"+(b.time||"23:59")))})[0]||null;
}
function healthAppointmentEvents(entry){
 if(!entry||entry.kind!=="cita"||!entry.id)return [];
 return [{uid:"cita-"+String(entry.id).replace(/[^A-Za-z0-9._-]/g,"-")+"@mi-dia",
  title:"🩺 "+String(entry.title||"Cita médica").trim(),date:entry.date,time:entry.time||"",
  endTime:"",place:entry.place||"",notes:["Cita médica creada en Mi Todo.",entry.notes||""].filter(Boolean).join("\n"),
  alarmTrigger:entry.time?"-PT1H":"-P1D"}];
}
/* SALUD149-END */

let healthEditId=null,healthQuery="",healthFormError="",healthKindFilter="all";
const HEALTH_KINDS={peso:{label:"Peso",icon:"⚖️"},tension:{label:"Tensión",icon:"🫀"},cita:{label:"Cita médica",icon:"🩺"},analitica:{label:"Analítica",icon:"🧪"}};
function healthEntryTitle(e){
 if(e.kind==="peso")return "⚖️ Peso · "+String(e.value).replace(".",",")+" "+(e.unit||"kg");
 if(e.kind==="tension")return "🫀 Tensión · "+e.value+"/"+e.value2+" "+(e.unit||"mmHg");
 if(e.kind==="cita")return "🩺 "+(e.title||"Cita médica");
 return "🧪 "+(e.title||"Analítica")+(e.value!==null&&e.value!==undefined?" · "+String(e.value).replace(".",",")+(e.unit?" "+e.unit:""):"");
}
function healthFormHtml(){
 if(!healthEditId)return "";
 const editing=healthEditId==="new"?null:(data.healthEntries||[]).find(e=>e.id===healthEditId);
 const e=editing||{kind:"peso",date:today(),time:"",title:"",value:"",value2:"",unit:"",place:"",notes:""};
 return '<section class="card"><h3>'+(editing?"Editar registro de salud":"Nuevo registro de salud")+'</h3>'+
 (healthFormError?'<p class="muted" role="alert">⚠ '+esc(healthFormError)+'</p>':"")+
 '<form id="healthForm" novalidate><div class="form-grid">'+
 '<div class="field"><label for="healthKind">Tipo *</label><select id="healthKind" name="kind">'+Object.keys(HEALTH_KINDS).map(k=>'<option value="'+k+'" '+(e.kind===k?"selected":"")+'>'+HEALTH_KINDS[k].icon+" "+HEALTH_KINDS[k].label+'</option>').join("")+'</select></div>'+
 '<div class="field"><label for="healthDate">Fecha *</label><input id="healthDate" name="date" type="date" lang="es-ES" required value="'+esc(e.date||today())+'"></div>'+
 '<div class="field"><label for="healthTime">Hora (citas y tensión)</label><input id="healthTime" name="time" type="time" lang="es-ES" value="'+esc(e.time||"")+'"></div>'+
 '<div class="field"><label for="healthTitle">Nombre (cita o analítica)</label><input id="healthTitle" name="title" maxlength="120" value="'+esc(e.title||"")+'" placeholder="Ej. Revisión cardiología / Colesterol total"></div>'+
 '<div class="field"><label for="healthValue">Valor (peso kg · sistólica · resultado)</label><input id="healthValue" name="value" inputmode="decimal" maxlength="20" value="'+esc(e.value==null?"":e.value)+'" placeholder="Ej. 72,5"></div>'+
 '<div class="field"><label for="healthValue2">Diastólica (solo tensión)</label><input id="healthValue2" name="value2" inputmode="decimal" maxlength="20" value="'+esc(e.value2==null?"":e.value2)+'" placeholder="Ej. 80"></div>'+
 '<div class="field"><label for="healthUnit">Unidad</label><input id="healthUnit" name="unit" maxlength="20" value="'+esc(e.unit||"")+'" placeholder="kg, mmHg, mg/dL…"></div>'+
 '<div class="field"><label for="healthPlace">Lugar (citas)</label><input id="healthPlace" name="place" maxlength="120" value="'+esc(e.place||"")+'" placeholder="Ej. Centro de salud"></div>'+
 '<div class="field full"><label for="healthNotes">Notas</label><textarea id="healthNotes" name="notes" maxlength="1000" placeholder="Ej. En ayunas. Llevar la tarjeta sanitaria y la última analítica.">'+esc(e.notes||"")+'</textarea></div>'+
 '</div><div class="toolbar"><button class="btn primary" type="submit">'+(editing?"Guardar cambios":"Añadir registro")+'</button><button class="btn secondary" type="button" data-health-action="cancel">Cancelar</button></div></form></section>';
}
function healthListHtml(){
 const q=normalizeText(healthQuery);
 const list=healthSorted(data.healthEntries||[],healthKindFilter==="all"?"":healthKindFilter)
  .filter(e=>!q||normalizeText([healthEntryTitle(e),e.place,e.notes,e.date].join(" ")).includes(q));
 if(!(data.healthEntries||[]).length)return empty("Añade tu primer registro: un peso, una tensión, una cita médica o una analítica.");
 if(!list.length)return empty("Ningún registro coincide con el filtro o la búsqueda.");
 return '<div class="list">'+list.slice(0,100).map(e=>'<article class="item"><div class="item-main"><b>'+esc(healthEntryTitle(e))+'</b><small>'+esc(dateText(e.date))+(e.time?" · "+esc(e.time):"")+(e.place?" · "+esc(e.place):"")+'</small>'+(e.notes?'<p class="item-detail">'+esc(e.notes)+'</p>':"")+'</div>'+
  '<div class="item-controls">'+(e.kind==="cita"?'<button class="item-action" data-health-action="calendar" data-id="'+esc(e.id)+'">📅 Añadir a Apple Calendar</button>':"")+
  '<button class="item-action" data-health-action="edit" data-id="'+esc(e.id)+'">Editar</button>'+
  '<button class="item-action" data-health-action="delete" data-id="'+esc(e.id)+'" aria-label="Eliminar registro">×</button></div></article>').join("")+'</div>'+
  (list.length>100?'<p class="muted">Mostrando los 100 registros más recientes de '+list.length+'; usa el filtro o el buscador para acotar.</p>':"");
}
function healthPage(){
 const entries=data.healthEntries||[];
 const lastWeight=healthSorted(entries,"peso")[0],prevWeight=healthSorted(entries,"peso")[1];
 const lastBp=healthSorted(entries,"tension")[0],next=healthNextAppointment(entries,today());
 const weightDelta=lastWeight&&prevWeight?Math.round((Number(lastWeight.value)-Number(prevWeight.value))*10)/10:null;
 return heading("🩺 Salud","Peso, tensión, citas médicas y analíticas, cifrados en tu iPhone",
   '<div class="toolbar"><button class="btn primary" data-health-action="new">＋ Nuevo registro</button><button class="btn secondary" data-go="medicines">💊 Medicinas</button></div>')+
 '<div class="stats-grid">'+
 stat("Último peso",lastWeight?String(lastWeight.value).replace(".",",")+" kg":"—","⚖️")+
 stat("Última tensión",lastBp?lastBp.value+"/"+lastBp.value2:"—","🫀")+
 stat("Próxima cita",next?dateText(next.date):"—","🩺")+
 stat("Registros",entries.length,"🧪")+'</div>'+
 (lastWeight?'<section class="card"><h3>⚖️ Peso</h3><p class="muted">Último: <b>'+esc(String(lastWeight.value).replace(".",","))+' kg</b> el '+esc(dateText(lastWeight.date))+(weightDelta!==null?". Cambio respecto al anterior: "+(weightDelta>0?"+":"")+String(weightDelta).replace(".",",")+" kg.":".")+'</p></section>':"")+
 (next?'<section class="card"><h3>🩺 Próxima cita médica</h3><p class="muted"><b>'+esc(next.title||"Cita médica")+'</b> · '+esc(dateText(next.date))+(next.time?" a las "+esc(next.time):"")+(next.place?" · "+esc(next.place):"")+'</p><div class="toolbar"><button class="btn primary" data-health-action="calendar" data-id="'+esc(next.id)+'">📅 Añadir a Apple Calendar</button></div><p class="muted">El aviso de Apple Calendar suena 1 hora antes (o el día anterior si la cita no tiene hora), aunque Mi Todo esté cerrada.</p></section>':"")+
 healthFormHtml()+
 '<section class="card"><h3>Mis registros de salud</h3><div class="form-grid"><div class="field"><label for="healthKindFilter">Mostrar</label><select id="healthKindFilter"><option value="all" '+(healthKindFilter==="all"?"selected":"")+'>Todo</option>'+Object.keys(HEALTH_KINDS).map(k=>'<option value="'+k+'" '+(healthKindFilter===k?"selected":"")+'>'+HEALTH_KINDS[k].icon+" "+HEALTH_KINDS[k].label+'</option>').join("")+'</select></div>'+
 '<div class="field"><label for="healthSearch">Buscar</label><input id="healthSearch" class="search-input" type="search" value="'+esc(healthQuery)+'" placeholder="Cita, analítica, lugar…" autocomplete="off" style="max-width:100%"></div></div>'+
 '<div id="healthList">'+healthListHtml()+'</div>'+
 '<p class="muted">Todo se guarda cifrado en este dispositivo, entra en tu copia de seguridad cifrada y se elimina con «Borrar todos los datos». Mi Todo no interpreta tus valores ni sustituye el consejo de tu profesional sanitario.</p></section>'+
 appleCalendarHelpHtml('<p class="muted">En Salud, el botón aparece en cada cita médica.</p>');
}
async function submitHealthForm(form){
 const fd=new FormData(form);
 const result=healthValidate({kind:fd.get("kind"),date:fd.get("date"),time:fd.get("time"),title:fd.get("title"),
  value:fd.get("value"),value2:fd.get("value2"),unit:fd.get("unit"),place:fd.get("place"),notes:fd.get("notes")});
 if(!result.ok){healthFormError=result.errors.join(" ");render();toast(healthFormError);return}
 healthFormError="";
 const previous=JSON.parse(JSON.stringify(data.healthEntries||[])),nowIso=new Date().toISOString();
 if(healthEditId&&healthEditId!=="new"){
  if(!(data.healthEntries||[]).some(e=>e.id===healthEditId)){toast("No se encuentra ese registro.");healthEditId=null;render();return}
  data.healthEntries=data.healthEntries.map(e=>e.id===healthEditId?{...e,...result.entry,updatedAt:nowIso}:e);
 }else{
  data.healthEntries=[...(data.healthEntries||[]),{id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),createdAt:nowIso,updatedAt:nowIso,...result.entry}];
 }
 if(!await save()){data.healthEntries=previous;toast("No se pudo guardar el registro de salud cifrado.");render();return}
 healthEditId=null;render();toast("Registro de salud guardado cifrado en este dispositivo.");
}
async function handleHealthAction(action,id){
 if(action==="new"){healthEditId="new";healthFormError="";render();document.getElementById("healthKind")?.focus();return}
 if(action==="cancel"){healthEditId=null;healthFormError="";render();return}
 if(action==="edit"){healthEditId=id;healthFormError="";render();return}
 if(action==="delete"){
  const e=(data.healthEntries||[]).find(x=>x.id===id);
  if(!e){toast("No se encuentra ese registro.");return}
  if(!(await confirmDialog("«"+healthEntryTitle(e)+"» se moverá a la papelera: podrás recuperarlo durante 30 días. ¿Eliminar?","Eliminar registro de salud","Eliminar")))return;
  if(!await moveToTrash("healthEntries",id)){toast("No se pudo eliminar el registro.");render();return}
  if(healthEditId===id)healthEditId=null;
  render();toast("Registro de salud movido a la papelera (30 días).");
  return;
 }
 if(action==="calendar"){
  const e=(data.healthEntries||[]).find(x=>x.id===id);
  if(!e){toast("No se encuentra esa cita.");return}
  await shareIcsToAppleCalendar(buildCalendarIcs(healthAppointmentEvents(e)),"mi-todo-cita-medica.ics",
   "🩺 "+(e.title||"Cita médica"),"el evento de la cita médica para Apple Calendar");
 }
}

/* Motor genérico de módulos sencillos (desde test.150): CRUD local
   cifrado en el almacén existente, buscador, editar/borrar con diálogo
   propio, adjuntos cifrados opcionales y Apple Calendar opcional.
   Cada módulo declara campos, validación y textos; nada sale del
   dispositivo salvo lo que la persona comparte con su toque. */
const simpleState={};
function simpleSt(id){return simpleState[id]||(simpleState[id]={editId:null,query:"",error:"",filter:"all"})}
function simpleFieldHtml(cfg,f,item){
 const [name,label,type,opts]=f;const val=item&&item[name]!=null?item[name]:(opts&&opts.default!=null?opts.default:"");
 const id="sf-"+cfg.id+"-"+name;
 let input="";
 if(type==="select")input='<select id="'+id+'" name="'+name+'">'+(opts.options||[]).map(o=>'<option value="'+esc(o)+'" '+(String(val)===String(o)?"selected":"")+'>'+esc(o)+'</option>').join("")+'</select>';
 else if(type==="textarea")input='<textarea id="'+id+'" name="'+name+'" maxlength="'+(opts.maxlength||1000)+'" placeholder="'+esc(opts.placeholder||"")+'">'+esc(val)+'</textarea>';
 else input='<input id="'+id+'" name="'+name+'" type="'+type+'" '+(["date","time","month"].includes(type)?'lang="es-ES" ':"")+(type==="number"?'inputmode="decimal" step="any" ':"")+'maxlength="'+(opts.maxlength||200)+'" value="'+esc(val)+'" placeholder="'+esc(opts.placeholder||"")+'">';
 return '<div class="field '+(type==="textarea"?"full":"")+'"><label for="'+id+'">'+esc(label)+(opts.required?" *":"")+'</label>'+input+(opts.hint?'<small class="muted">'+esc(opts.hint)+'</small>':"")+'</div>';
}
function simpleFormHtml(cfg){
 const st=simpleSt(cfg.id);if(!st.editId)return "";
 const editing=st.editId==="new"?null:(data[cfg.dataKey]||[]).find(x=>x.id===st.editId);
 const item=editing||{};
 return '<section class="card"><h3>'+(editing?"Editar":"Nuevo")+" · "+esc(cfg.singular)+'</h3>'+
 (st.error?'<p class="muted" role="alert">⚠ '+esc(st.error)+'</p>':"")+
 '<form id="simpleForm-'+cfg.id+'" data-simple-form="'+cfg.id+'" novalidate><div class="form-grid">'+
 cfg.fields.map(f=>simpleFieldHtml(cfg,f,item)).join("")+
 (cfg.attachments?'<div class="field full"><label for="sf-'+cfg.id+'-files">Foto / archivo (se cifra en tu iPhone)</label><input id="sf-'+cfg.id+'-files" name="attachments" type="file" accept="image/*,application/pdf" multiple><small class="muted">La foto se guarda cifrada como los adjuntos existentes; no se sube a ningún servidor.</small></div>':"")+
 '</div><div class="toolbar"><button class="btn primary" type="submit">'+(editing?"Guardar cambios":"Añadir")+'</button><button class="btn secondary" type="button" data-simple-action="cancel" data-module="'+cfg.id+'">Cancelar</button></div></form></section>';
}
function simpleFiltered(cfg){
 const st=simpleSt(cfg.id),q=normalizeText(st.query);
 let list=(data[cfg.dataKey]||[]).slice();
 if(cfg.filterField&&st.filter!=="all")list=list.filter(x=>String(x[cfg.filterField]||"")===st.filter);
 if(q)list=list.filter(x=>normalizeText(JSON.stringify(x)).includes(q));
 if(cfg.sort)list.sort(cfg.sort);
 return list;
}
function simpleListHtml(cfg){
 const all=data[cfg.dataKey]||[],list=simpleFiltered(cfg);
 if(!all.length)return empty(cfg.empty);
 if(!list.length)return empty("Ningún elemento coincide con el filtro o la búsqueda.");
 return '<div class="list">'+list.slice(0,150).map(x=>'<article class="item"><div class="item-main"><b>'+esc(cfg.title(x))+'</b><small>'+esc(cfg.meta(x))+'</small>'+
  (cfg.detail&&cfg.detail(x)?'<p class="item-detail">'+esc(cfg.detail(x))+'</p>':"")+
  (cfg.attachments?'<div class="attachment-list" data-attachment-list="'+esc(x.id)+'"><small>Consultando archivos adjuntos…</small></div>':"")+
  '</div><div class="item-controls">'+
  (cfg.extraButtons?cfg.extraButtons(x):"")+
  (cfg.calendarEvents?'<button class="item-action" data-simple-action="calendar" data-module="'+cfg.id+'" data-id="'+esc(x.id)+'">📅 Añadir a Apple Calendar</button>':"")+
  '<button class="item-action" data-simple-action="edit" data-module="'+cfg.id+'" data-id="'+esc(x.id)+'">Editar</button>'+
  '<button class="item-action" data-simple-action="delete" data-module="'+cfg.id+'" data-id="'+esc(x.id)+'" aria-label="Eliminar">×</button></div></article>').join("")+'</div>'+
  (list.length>150?'<p class="muted">Mostrando 150 de '+list.length+'; usa el buscador para acotar.</p>':"");
}
function simplePage(cfg){
 const st=simpleSt(cfg.id),all=data[cfg.dataKey]||[];
 const filterHtml=cfg.filterField?'<div class="field"><label for="simpleFilter-'+cfg.id+'">Mostrar</label><select id="simpleFilter-'+cfg.id+'" data-simple-filter="'+cfg.id+'"><option value="all" '+(st.filter==="all"?"selected":"")+'>Todo</option>'+cfg.filterOptions().map(o=>'<option value="'+esc(o)+'" '+(st.filter===o?"selected":"")+'>'+esc(o)+'</option>').join("")+'</select></div>':"";
 return heading(cfg.icon+" "+cfg.heading,cfg.desc,
  '<div class="toolbar"><button class="btn primary" data-simple-action="new" data-module="'+cfg.id+'">＋ '+esc(cfg.newLabel)+'</button>'+
  (cfg.calendarEvents&&all.length?'<button class="btn secondary" data-simple-action="calendar-all" data-module="'+cfg.id+'">📅 Añadir todo a Apple Calendar</button>':"")+
  (cfg.topButtons?cfg.topButtons():"")+'</div>')+(cfg.intro||"")+
 (cfg.stats?'<div class="stats-grid">'+cfg.stats()+'</div>':"")+
 (cfg.topHtml?cfg.topHtml():"")+
 simpleFormHtml(cfg)+
 '<section class="card"><h3>'+esc(cfg.listTitle)+'</h3><div class="form-grid">'+filterHtml+
 '<div class="field"><label for="simpleSearch-'+cfg.id+'">Buscar</label><input id="simpleSearch-'+cfg.id+'" data-simple-search="'+cfg.id+'" class="search-input" type="search" value="'+esc(st.query)+'" placeholder="Buscar…" autocomplete="off" style="max-width:100%"></div></div>'+
 '<div id="simpleList-'+cfg.id+'">'+simpleListHtml(cfg)+'</div>'+
 '<p class="muted">Todo se guarda cifrado en este dispositivo, entra en tu copia de seguridad cifrada y se elimina con «Borrar todos los datos».</p></section>'+
 (cfg.calendarEvents?appleCalendarHelpHtml(cfg.calendarHelp||""):"")+
 (cfg.bottomHtml?cfg.bottomHtml():"");
}
async function submitSimpleForm(cfg,form){
 const st=simpleSt(cfg.id),fd=new FormData(form),input={};
 cfg.fields.forEach(f=>{input[f[0]]=fd.get(f[0])});
 const result=cfg.validate(input,today());
 if(!result.ok){st.error=result.errors.join(" ");render();toast(st.error);return}
 st.error="";
 const previous=JSON.parse(JSON.stringify(data[cfg.dataKey]||[])),nowIso=new Date().toISOString();
 let itemId;
 if(st.editId&&st.editId!=="new"){
  if(!(data[cfg.dataKey]||[]).some(x=>x.id===st.editId)){toast("No se encuentra ese elemento.");st.editId=null;render();return}
  itemId=st.editId;
  data[cfg.dataKey]=data[cfg.dataKey].map(x=>x.id===itemId?{...x,...result.item,updatedAt:nowIso}:x);
 }else{
  itemId=crypto.randomUUID?crypto.randomUUID():String(Date.now());
  data[cfg.dataKey]=[...(data[cfg.dataKey]||[]),{id:itemId,createdAt:nowIso,updatedAt:nowIso,...result.item}];
 }
 if(!await save()){data[cfg.dataKey]=previous;toast("No se pudo guardar cifrado. No des por guardado el cambio.");render();return}
 let attached=0,failed=0;
 if(cfg.attachments){
  const files=Array.from(form.querySelectorAll('[name="attachments"]')).flatMap(i=>Array.from(i.files||[]));
  for(const file of files){
   if(file.size>40*1024*1024){failed++;continue}
   try{await MiDiaStorage.saveEncryptedAttachment(dataKey,itemId,file);attached++}
   catch(error){console.error("Adjunto:",error);failed++}
  }
 }
 st.editId=null;render();
 toast(cfg.singular+" guardado cifrado en este dispositivo."+(attached?" "+attached+" "+plural(attached,"archivo adjunto cifrado","archivos adjuntos cifrados")+".":"")+(failed?" "+failed+" no se pudieron adjuntar.":""));
 if(cfg.afterSave)cfg.afterSave();
}
async function handleSimpleAction(cfg,action,id,btn){
 const st=simpleSt(cfg.id);
 if(action==="new"){st.editId="new";st.error="";render();return}
 if(action==="cancel"){st.editId=null;st.error="";render();return}
 if(action==="edit"){st.editId=id;st.error="";render();return}
 if(action==="delete"){
  const item=(data[cfg.dataKey]||[]).find(x=>x.id===id);
  if(!item){toast("No se encuentra ese elemento.");return}
  if(!(await confirmDialog("«"+cfg.title(item)+"» se moverá a la papelera"+(cfg.attachments?" con sus archivos adjuntos":"")+": podrás recuperarlo durante 30 días. ¿Eliminar?","Eliminar "+cfg.singular,"Eliminar")))return;
  if(!await moveToTrash(cfg.dataKey,id)){toast("No se pudo eliminar. Sigue conservado.");render();return}
  if(st.editId===id)st.editId=null;
  render();toast(cfg.singular+" movido a la papelera (30 días para recuperarlo).");
  return;
 }
 if(action==="calendar"||action==="calendar-all"){
  const items=action==="calendar-all"?(data[cfg.dataKey]||[]):(data[cfg.dataKey]||[]).filter(x=>x.id===id);
  const events=[];items.forEach(x=>{events.push(...cfg.calendarEvents(x))});
  await shareIcsToAppleCalendar(buildCalendarIcs(events),"mi-todo-"+cfg.id+".ics",
   cfg.heading,"el evento de "+cfg.heading+" para Apple Calendar");
  return;
 }
 if(cfg.onAction)await cfg.onAction(action,id,btn);
}
/* PDF de texto local reutilizable (canvas + MiDiaPDF existente). */
async function downloadTextPdf(title,sections,filename,what){
 if(!(await confirmPlainExport(what||"el PDF"))){toast("Exportación cancelada. No se ha generado ningún PDF.");return false}
 if(!window.MiDiaPDF)throw new Error("El generador PDF no está disponible en esta versión.");
 const W=1240,H=1754,M=90,pages=[];
 let canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
 let ctx=canvas.getContext("2d");
 if(!ctx)throw new Error("Este navegador no puede dibujar el PDF.");
 const newPage=()=>{ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);return M};
 let y=newPage();
 const wrap=(text,font)=>{ctx.font=font;const words=String(text).split(/\s+/);const out=[];let line="";words.forEach(w=>{const t=line?line+" "+w:w;if(ctx.measureText(t).width>W-2*M&&line){out.push(line);line=w}else line=t});if(line)out.push(line);return out};
 const draw=(text,font,color,after)=>{wrap(text,font).forEach(l=>{if(y+30>H-M){pages.push(canvas);canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;ctx=canvas.getContext("2d");y=newPage()}ctx.font=font;ctx.fillStyle=color;ctx.fillText(l,M,y);y+=30});y+=after};
 draw(title,"bold 34px Georgia, serif","#27352e",10);
 draw("Generado en tu dispositivo el "+new Date().toLocaleDateString("es-ES",{day:"numeric",month:"long",year:"numeric"})+" · Mi Todo","20px Inter, sans-serif","#7d8980",18);
 (sections||[]).forEach(sec=>{
  if(sec.heading)draw(sec.heading,"bold 24px Georgia, serif","#526d55",8);
  (sec.lines||[]).forEach(l=>draw("•  "+l,"20px Inter, sans-serif","#27352e",4));
  y+=10;
 });
 pages.push(canvas);
 const files=[];
 for(const c of pages){const blob=await new Promise(res=>c.toBlob(res,"image/png"));if(!blob)throw new Error("No se pudo dibujar una página del PDF.");files.push(new File([blob],"pagina.png",{type:"image/png"}))}
 let pdf;
 try{pdf=await window.MiDiaPDF.build(files,null,{searchable:true})}catch(e){pdf=await window.MiDiaPDF.build(files)}
 const url=URL.createObjectURL(pdf),a=document.createElement("a");
 a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),5000);
 toast("PDF generado en tu dispositivo: "+filename+". En iPhone, guárdalo en Archivos si te lo pide.");
 return true;
}
function simpleSearchHits(dataKey,moduleId,label,titleFn,metaFn,q){
 return (data[dataKey]||[]).filter(item=>normalizeText(JSON.stringify(item)).includes(normalizeText(q))).slice(0,20)
  .map(item=>"<article class='card search-result'><div><span class='pill'>"+esc(label)+"</span><b>"+esc(titleFn(item))+"</b><small>"+esc(metaFn(item))+"</small></div><button class='btn secondary' data-go='"+moduleId+"'>Abrir</button></article>").join("");
}

/* CUMPLE150-START: lógica pura cumpleaños y plantas (test.150). */
function annualNextDate(dateKey,todayKey){
 if(!medIsDateKey(dateKey)||!medIsDateKey(todayKey))return "";
 var md=dateKey.slice(5),year=Number(todayKey.slice(0,4));
 var candidate=year+"-"+md;
 if(!medIsDateKey(candidate))candidate=year+"-02-28"; /* 29 feb en año no bisiesto: 28 feb, declarado */
 if(candidate<todayKey){
  candidate=(year+1)+"-"+md;
  if(!medIsDateKey(candidate))candidate=(year+1)+"-02-28";
 }
 return candidate;
}
function daysUntilKey(fromKey,toKey){
 var a=String(fromKey).split("-").map(Number),b=String(toKey).split("-").map(Number);
 return Math.round((Date.UTC(b[0],b[1]-1,b[2])-Date.UTC(a[0],a[1]-1,a[2]))/86400000);
}
function birthdayValidate(input){
 var x=input||{},errors=[];
 var title=String(x.title||"").trim().slice(0,120);
 var kind=["Cumpleaños","Aniversario","Fecha señalada"].includes(x.kind)?x.kind:"Cumpleaños";
 var date=String(x.date||"").trim();
 var remindDays=x.remindDays===""||x.remindDays==null?7:Number(x.remindDays);
 if(!title)errors.push("Escribe de quién es o qué se celebra.");
 if(!medIsDateKey(date))errors.push("Pon la fecha original (nacimiento o aniversario).");
 if(![0,1,3,7,14,30].includes(remindDays))errors.push("Elige cuándo avisar: el mismo día, 1, 3, 7, 14 o 30 días antes.");
 return {ok:!errors.length,errors:errors,item:{title:title,kind:kind,date:date,remindDays:remindDays,
  relation:String(x.relation||"").trim().slice(0,80),notes:String(x.notes||"").trim().slice(0,1000)}};
}
function birthdayEvents(item){
 if(!item||!item.id||!medIsDateKey(item.date))return [];
 var remind=Number(item.remindDays)||0;
 return [{uid:"cumple-"+String(item.id).replace(/[^A-Za-z0-9._-]/g,"-")+"@mi-dia",
  title:(item.kind==="Cumpleaños"?"🎂 ":"🎉 ")+item.title+(item.kind!=="Cumpleaños"?" · "+item.kind:""),
  date:item.date,time:"",notes:["Fecha señalada creada en Mi Todo.",item.notes||""].filter(Boolean).join("\n"),
  rrule:item.date.slice(5)==="02-29"?"FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1":"FREQ=YEARLY",alarmTrigger:remind>0?"-P"+remind+"D":"PT0M"}];
}
function plantValidate(input,todayKey){
 var x=input||{},errors=[];
 var title=String(x.title||"").trim().slice(0,120);
 var every=x.waterEveryDays===""||x.waterEveryDays==null?null:Number(x.waterEveryDays);
 var lastWatered=String(x.lastWatered||"").trim();
 if(!title)errors.push("Escribe el nombre de la planta.");
 if(every===null||!Number.isInteger(every)||every<1||every>365)errors.push("Pon cada cuántos días se riega (1 a 365).");
 if(lastWatered&&!medIsDateKey(lastWatered))errors.push("La fecha del último riego no es válida.");
 if(lastWatered&&todayKey&&medIsDateKey(lastWatered)&&lastWatered>todayKey)errors.push("El último riego no puede ser una fecha futura.");
 return {ok:!errors.length,errors:errors,item:{title:title,place:String(x.place||"").trim().slice(0,80),
  waterEveryDays:every,lastWatered:lastWatered,
  care:String(x.care||"").trim().slice(0,1000),notes:String(x.notes||"").trim().slice(0,1000)}};
}
function plantNextWatering(item,todayKey){
 if(!item||!Number(item.waterEveryDays))return "";
 if(!medIsDateKey(item.lastWatered))return todayKey;
 return medAddDays(item.lastWatered,Number(item.waterEveryDays));
}
function plantEvents(item,todayKey){
 if(!item||!item.id)return [];
 var next=plantNextWatering(item,todayKey);
 if(!next)return [];
 return [{uid:"riego-"+String(item.id).replace(/[^A-Za-z0-9._-]/g,"-")+"@mi-dia",
  title:"🪴 Regar "+item.title,date:next,time:"09:00",
  notes:["Riego creado en Mi Todo cada "+item.waterEveryDays+" días.",item.care||"",item.notes||""].filter(Boolean).join("\n"),
  rrule:"FREQ=DAILY;INTERVAL="+Number(item.waterEveryDays),alarmTrigger:"PT0M"}];
}
/* CUMPLE150-END */

function birthdaysHomeCard(){
 try{
  const soon=(data.birthdays||[]).map(b=>({b,next:annualNextDate(b.date,today())}))
   .filter(x=>x.next&&daysUntilKey(today(),x.next)<=Math.max(7,Number(x.b.remindDays)||0))
   .sort((a,b)=>a.next.localeCompare(b.next));
  if(!soon.length)return "";
  return '<section class="card reminders-card"><div class="section-head"><div><h3 class="home-link" data-go="birthdays">🎂 Fechas señaladas próximas</h3><p>Para que no se te pase ninguna</p></div><button class="btn secondary" data-go="birthdays">Abrir</button></div>'+
   soon.slice(0,5).map(x=>{const d=daysUntilKey(today(),x.next);return '<div class="reminder-row"><span class="reminder-time">'+esc(dateText(x.next))+'</span><span>'+esc(x.b.title)+' · '+esc(x.b.kind||"Cumpleaños")+'</span><span class="pill">'+(d===0?"¡Hoy!":d===1?"Mañana":"En "+d+" días")+'</span></div>'}).join("")+'</section>';
 }catch(error){console.warn("Cumpleaños en Inicio:",error);return ""}
}
const BIRTHDAYS_CFG={
 id:"birthdays",dataKey:"birthdays",icon:"🎂",heading:"Cumpleaños y fechas señaladas",
 desc:"Cumpleaños, aniversarios y fechas que no quieres olvidar",singular:"Fecha señalada",
 newLabel:"Nueva fecha",listTitle:"Mis fechas señaladas",
 empty:"Añade el primer cumpleaños o aniversario: te avisaré en Inicio y podrás llevarlo a Apple Calendar.",
 fields:[["title","¿De quién es o qué se celebra?","text",{required:true,placeholder:"Ej. Mamá"}],
  ["kind","Tipo","select",{options:["Cumpleaños","Aniversario","Fecha señalada"]}],
  ["date","Fecha original","date",{required:true,hint:"Nacimiento o fecha del aniversario; se repite cada año. El 29 de febrero se celebra el 28 en años no bisiestos."}],
  ["remindDays","Avisar antes","select",{options:["0","1","3","7","14","30"],default:"7",hint:"Días de antelación del aviso en Apple Calendar y en Inicio."}],
  ["relation","Relación / detalle","text",{placeholder:"Ej. Madre, amiga, boda"}],
  ["notes","Notas (idea de regalo, etc.)","textarea",{}]],
 validate:birthdayValidate,
 title:x=>(x.kind==="Cumpleaños"?"🎂 ":"🎉 ")+x.title,
 meta:x=>{const next=annualNextDate(x.date,today()),d=daysUntilKey(today(),next);
  const years=x.kind==="Cumpleaños"&&x.date?Number(next.slice(0,4))-Number(x.date.slice(0,4)):0;
  return (x.kind||"Cumpleaños")+" · "+dateText(x.date)+" · Próximo: "+dateText(next)+(d===0?" (¡hoy!)":d===1?" (mañana)":" (en "+d+" días)")+(years>0?" · Cumple "+years:"")+(x.relation?" · "+x.relation:"")},
 detail:x=>x.notes||"",
 sort:(a,b)=>annualNextDate(a.date,today()).localeCompare(annualNextDate(b.date,today())),
 calendarEvents:birthdayEvents,
 calendarHelp:'<p class="muted">Cada fecha viaja como evento anual repetido, con aviso los días antes que elegiste.</p>',
 stats:()=>{const list=data.birthdays||[];const next=list.map(b=>annualNextDate(b.date,today())).sort()[0];
  return stat("Fechas guardadas",list.length,"🎂")+stat("Próxima",next?dateText(next):"—","🎉")+stat("Cumpleaños",list.filter(b=>b.kind==="Cumpleaños").length,"🎂")+stat("Este mes",list.filter(b=>annualNextDate(b.date,today()).slice(0,7)===today().slice(0,7)).length,"🗓️")}
};
const PLANTS_CFG={
 id:"plants",dataKey:"plants",icon:"🪴",heading:"Plantas",
 desc:"Riegos y cuidados de tus plantas, sin que se te seque ninguna",singular:"Planta",
 newLabel:"Nueva planta",listTitle:"Mis plantas",
 empty:"Añade tu primera planta: cada cuántos días se riega y cuándo fue el último riego.",
 fields:[["title","Nombre de la planta","text",{required:true,placeholder:"Ej. Ficus del salón"}],
  ["place","Dónde está","text",{placeholder:"Ej. Salón, terraza, cocina"}],
  ["waterEveryDays","Regar cada (días)","number",{required:true,placeholder:"Ej. 7"}],
  ["lastWatered","Último riego","date",{hint:"Si lo dejas vacío, el próximo riego cuenta desde hoy."}],
  ["care","Cuidados","textarea",{placeholder:"Ej. Luz indirecta, poca agua en invierno, abono en primavera."}],
  ["notes","Notas","textarea",{}]],
 validate:plantValidate,
 title:x=>"🪴 "+x.title,
 meta:x=>{const next=plantNextWatering(x,today()),d=daysUntilKey(today(),next);
  return (x.place?x.place+" · ":"")+"Riego cada "+x.waterEveryDays+" "+plural(x.waterEveryDays,"día","días")+" · Próximo: "+dateText(next)+(d<0?" (atrasado "+(-d)+" "+plural(-d,"día","días")+")":d===0?" (¡hoy!)":d===1?" (mañana)":" (en "+d+" días)")},
 detail:x=>[x.care,x.notes].filter(Boolean).join(" · "),
 sort:(a,b)=>plantNextWatering(a,today()).localeCompare(plantNextWatering(b,today())),
 calendarEvents:x=>plantEvents(x,today()),
 calendarHelp:'<p class="muted">Cada planta viaja como riego repetido a las 09:00 según su frecuencia, desde el próximo riego calculado.</p>',
 extraButtons:x=>'<button class="item-action" data-simple-action="watered" data-module="plants" data-id="'+esc(x.id)+'">💧 Regada hoy</button>',
 onAction:async(action,id)=>{
  if(action!=="watered")return;
  const previous=JSON.parse(JSON.stringify(data.plants||[]));
  data.plants=(data.plants||[]).map(p=>p.id===id?{...p,lastWatered:today(),updatedAt:new Date().toISOString()}:p);
  if(!await save()){data.plants=previous;toast("No se pudo guardar el riego.");render();return}
  render();toast("💧 Riego registrado hoy. El próximo se calcula desde hoy; si lo llevaste a Apple Calendar, vuelve a añadirlo para actualizar la serie.");
 },
 stats:()=>{const list=data.plants||[];const due=list.filter(p=>plantNextWatering(p,today())<=today()).length;
  return stat("Plantas",list.length,"🪴")+stat("Regar hoy o atrasadas",due,"💧")+stat("Lugares",new Set(list.map(p=>p.place).filter(Boolean)).size,"📍")+stat("Próximo riego",list.length?dateText(list.map(p=>plantNextWatering(p,today())).sort()[0]):"—","🗓️")}
};
function birthdaysPage(){return simplePage(BIRTHDAYS_CFG)}
function plantsPage(){return simplePage(PLANTS_CFG)}
const SIMPLE_CFGS={birthdays:BIRTHDAYS_CFG,plants:PLANTS_CFG};

/* DOCS151-START: lógica pura documentos importantes y garantías. */
function docExpiryValidate(input){
 var x=input||{},errors=[];
 var kind=["DNI","Carnet de conducir","Pasaporte","Tarjeta sanitaria","Otro documento"].includes(x.kind)?x.kind:"Otro documento";
 var title=String(x.title||"").trim().slice(0,120)||kind;
 var expiry=String(x.expiryDate||"").trim(),issue=String(x.issueDate||"").trim();
 var lastDigits=String(x.lastDigits||"").trim().toUpperCase().slice(0,8);
 var remindDays=x.remindDays===""||x.remindDays==null?30:Number(x.remindDays);
 if(!medIsDateKey(expiry))errors.push("Pon la fecha de caducidad.");
 if(issue&&!medIsDateKey(issue))errors.push("La fecha de expedición no es válida.");
 if(issue&&medIsDateKey(expiry)&&issue>expiry)errors.push("La expedición es posterior a la caducidad.");
 if(![7,30,60,90,180].includes(remindDays))errors.push("Elige aviso 7, 30, 60, 90 o 180 días antes.");
 if(/\d{5,}/.test(lastDigits))errors.push("Por seguridad guarda solo los últimos dígitos (máximo 4 cifras seguidas), nunca el número completo.");
 if(/(?<!\d)\d{8}[A-Z](?![A-Z0-9])/i.test(String(x.notes||"").replace(/[\s.\-]/g,"")))errors.push("En notas no guardes el número completo del documento; deja solo los últimos dígitos.");
 return {ok:!errors.length,errors:errors,item:{kind:kind,title:title,expiryDate:expiry,issueDate:issue,
  lastDigits:lastDigits,remindDays:remindDays,place:String(x.place||"").trim().slice(0,80),
  notes:String(x.notes||"").trim().slice(0,1000)}};
}
function docExpiryEvents(item){
 if(!item||!item.id||!medIsDateKey(item.expiryDate))return [];
 return [{uid:"doc-"+String(item.id).replace(/[^A-Za-z0-9._-]/g,"-")+"@mi-dia",
  title:"🪪 Caduca "+item.title,date:item.expiryDate,time:"09:00",
  notes:["Documento importante creado en Mi Todo. Renueva con tiempo.",item.notes||""].filter(Boolean).join("\n"),
  alarmTrigger:"-P"+(Number(item.remindDays)||30)+"D"}];
}
function warrantyEnd(item){
 if(!item)return "";
 if(medIsDateKey(item.endDate))return item.endDate;
 var months=Number(item.months);
 if(medIsDateKey(item.purchaseDate)&&Number.isInteger(months)&&months>=1){
  var p=item.purchaseDate.split("-").map(Number);
  var total=(p[0]*12+(p[1]-1))+months;
  var y=Math.floor(total/12),m=(total%12)+1;
  var last=new Date(Date.UTC(y,m,0)).getUTCDate();
  return y+"-"+medPad(m)+"-"+medPad(Math.min(p[2],last));
 }
 return "";
}
function warrantyValidate(input){
 var x=input||{},errors=[];
 var title=String(x.title||"").trim().slice(0,120);
 var purchase=String(x.purchaseDate||"").trim(),end=String(x.endDate||"").trim();
 var months=x.months===""||x.months==null?null:Number(x.months);
 var price=x.price===""||x.price==null?null:Number(String(x.price).replace(",","."));
 if(!title)errors.push("Escribe qué producto es.");
 if(!medIsDateKey(purchase))errors.push("Pon la fecha de compra.");
 if(end&&!medIsDateKey(end))errors.push("La fecha de fin de garantía no es válida.");
 if(months!==null&&(!Number.isInteger(months)||months<1||months>240))errors.push("Los meses de garantía deben ser de 1 a 240, o déjalo vacío.");
 if(!end&&months===null)errors.push("Pon los meses de garantía o la fecha de fin.");
 if(price!==null&&(!Number.isFinite(price)||price<0))errors.push("El precio no es válido.");
 if(String(x.serialLast||"").trim().length>12)errors.push("Del número de serie guarda solo los últimos dígitos (máximo 12 caracteres), nunca el completo.");
 var item={title:title,shop:String(x.shop||"").trim().slice(0,80),purchaseDate:purchase,endDate:end,
  months:months,price:price,serialLast:String(x.serialLast||"").trim().slice(0,12),
  notes:String(x.notes||"").trim().slice(0,1000)};
 if(!errors.length&&end&&months!==null&&warrantyEnd({purchaseDate:purchase,months:months})!==end)
  errors.push("La fecha de fin y los meses no coinciden: deja solo uno.");
 return {ok:!errors.length,errors:errors,item:item};
}
function warrantyEvents(item){
 if(!item||!item.id)return [];
 var end=warrantyEnd(item);if(!end)return [];
 return [{uid:"garantia-"+String(item.id).replace(/[^A-Za-z0-9._-]/g,"-")+"@mi-dia",
  title:"🧾 Fin de garantía: "+item.title,date:end,time:"09:00",
  notes:["Garantía creada en Mi Todo.",item.shop?"Tienda: "+item.shop:"",item.notes||""].filter(Boolean).join("\n"),
  alarmTrigger:"-P30D"}];
}
/* DOCS151-END */

function docsHomeCard(){
 try{
  const soon=[...(data.idDocuments||[]).map(d=>({title:d.title,date:d.expiryDate,icon:"🪪",go:"idDocuments"})),
   ...(data.warranties||[]).map(w=>({title:"Garantía: "+w.title,date:warrantyEnd(w),icon:"🧾",go:"warranties"}))]
   .filter(x=>x.date&&daysUntilKey(today(),x.date)<=90)
   .sort((a,b)=>a.date.localeCompare(b.date));
  if(!soon.length)return "";
  return '<section class="card reminders-card"><div class="section-head"><div><h3>🪪 Caducidades próximas</h3><p>Documentos y garantías en los próximos 90 días (o ya vencidos)</p></div></div>'+
   soon.slice(0,5).map(x=>{const d=daysUntilKey(today(),x.date);return '<div class="reminder-row"><span class="reminder-time">'+esc(dateText(x.date))+'</span><span class="home-link" data-go="'+x.go+'">'+x.icon+" "+esc(x.title)+'</span><span class="pill">'+(d<0?"Vencido hace "+(-d)+" días":d===0?"¡Hoy!":"En "+d+" días")+'</span></div>'}).join("")+'</section>';
 }catch(error){console.warn("Caducidades en Inicio:",error);return ""}
}
const IDDOCS_CFG={
 id:"idDocuments",dataKey:"idDocuments",icon:"🪪",heading:"Documentos importantes",
 desc:"DNI, carnet, pasaporte y caducidades, sin guardar números completos",singular:"Documento",
 newLabel:"Nuevo documento",listTitle:"Mis documentos importantes",
 empty:"Añade tu DNI, carnet o pasaporte solo con su caducidad y, si quieres, los últimos dígitos.",
 fields:[["kind","Tipo","select",{options:["DNI","Carnet de conducir","Pasaporte","Tarjeta sanitaria","Otro documento"]}],
  ["title","Nombre","text",{placeholder:"Ej. DNI, Pasaporte"}],
  ["expiryDate","Fecha de caducidad","date",{required:true}],
  ["issueDate","Fecha de expedición (opcional)","date",{}],
  ["lastDigits","Últimos dígitos (opcional)","text",{placeholder:"Ej. …1234",hint:"Por seguridad no guardes el número completo: solo los últimos dígitos si te ayuda a identificarlo."}],
  ["remindDays","Avisar antes","select",{options:["7","30","60","90","180"],default:"30",hint:"Días de antelación en Apple Calendar; en Inicio aparece desde 90 días antes."}],
  ["place","Dónde lo guardas","text",{placeholder:"Ej. Cartera, cajón del despacho"}],
  ["notes","Notas","textarea",{hint:"Sin el número completo del documento."}]],
 validate:docExpiryValidate,
 title:x=>"🪪 "+x.title+(x.lastDigits?" · …"+x.lastDigits:""),
 meta:x=>{const d=daysUntilKey(today(),x.expiryDate);return x.kind+" · Caduca "+dateText(x.expiryDate)+(d<0?" (vencido hace "+(-d)+" días)":d===0?" (¡hoy!)":" (en "+d+" días)")+(x.place?" · "+x.place:"")},
 detail:x=>x.notes||"",
 sort:(a,b)=>String(a.expiryDate).localeCompare(String(b.expiryDate)),
 calendarEvents:docExpiryEvents,
 calendarHelp:'<p class="muted">Cada caducidad viaja a Apple Calendar con aviso los días antes que elegiste. El evento no lleva el número del documento.</p>',
 stats:()=>{const list=data.idDocuments||[];return stat("Documentos",list.length,"🪪")+stat("Vencidos",list.filter(d=>d.expiryDate<today()).length,"⚠️")+stat("Caducan en 90 días",list.filter(d=>{const n=daysUntilKey(today(),d.expiryDate);return n>=0&&n<=90}).length,"🗓️")+stat("Próxima caducidad",list.length?dateText(list.map(d=>d.expiryDate).sort()[0]):"—","⏰")}
};
const WARRANTIES_CFG={
 id:"warranties",dataKey:"warranties",icon:"🧾",heading:"Garantías",
 desc:"Garantías con foto del ticket cifrada y aviso de fin",singular:"Garantía",
 newLabel:"Nueva garantía",listTitle:"Mis garantías",attachments:true,
 empty:"Añade tu primera garantía con la foto del ticket: se cifra en tu iPhone.",
 fields:[["title","Producto","text",{required:true,placeholder:"Ej. Lavadora, móvil, tele"}],
  ["shop","Tienda","text",{placeholder:"Ej. Tienda de electrodomésticos"}],
  ["purchaseDate","Fecha de compra","date",{required:true}],
  ["months","Meses de garantía","number",{placeholder:"Ej. 36",hint:"O pon la fecha de fin; deja solo uno de los dos."}],
  ["endDate","o fecha de fin de garantía","date",{}],
  ["price","Precio (€)","number",{placeholder:"Ej. 499"}],
  ["serialLast","Últimos dígitos de serie (opcional)","text",{}],
  ["notes","Notas","textarea",{placeholder:"Ej. Garantía extendida, dónde está la caja…"}]],
 validate:warrantyValidate,
 title:x=>"🧾 "+x.title,
 meta:x=>{const end=warrantyEnd(x),d=daysUntilKey(today(),end);
  return (x.shop?x.shop+" · ":"")+"Comprado "+dateText(x.purchaseDate)+" · Garantía hasta "+dateText(end)+(d<0?" (terminada)":d===0?" (termina hoy)":" (quedan "+d+" días)")+(x.price!=null?" · "+money(x.price):"")},
 detail:x=>x.notes||"",
 sort:(a,b)=>warrantyEnd(a).localeCompare(warrantyEnd(b)),
 calendarEvents:warrantyEvents,
 calendarHelp:'<p class="muted">El fin de cada garantía viaja a Apple Calendar con aviso 30 días antes.</p>',
 stats:()=>{const list=data.warranties||[];return stat("Garantías",list.length,"🧾")+stat("Vigentes",list.filter(w=>warrantyEnd(w)>=today()).length,"✓")+stat("Terminan en 90 días",list.filter(w=>{const n=daysUntilKey(today(),warrantyEnd(w));return n>=0&&n<=90}).length,"🗓️")+stat("Valor cubierto",money(list.filter(w=>warrantyEnd(w)>=today()).reduce((s,w)=>s+Number(w.price||0),0)),"€")}
};
function idDocumentsPage(){return simplePage(IDDOCS_CFG)}
function warrantiesPage(){return simplePage(WARRANTIES_CFG)}
SIMPLE_CFGS.idDocuments=IDDOCS_CFG;SIMPLE_CFGS.warranties=WARRANTIES_CFG;

/* IDEAS152-START: lógica pura ideas y proyectos. */
function ideaValidate(input){
 var x=input||{},errors=[];
 var title=String(x.title||"").trim().slice(0,140);
 var status=["Idea","En marcha","En pausa","Hecho"].includes(x.status)?x.status:"Idea";
 var priority=["Alta","Media","Baja"].includes(x.priority)?x.priority:"Media";
 var target=String(x.targetDate||"").trim();
 if(!title)errors.push("Escribe la idea o el proyecto.");
 if(target&&!medIsDateKey(target))errors.push("La fecha objetivo no es válida.");
 return {ok:!errors.length,errors:errors,item:{title:title,status:status,priority:priority,
  nextStep:String(x.nextStep||"").trim().slice(0,200),targetDate:target,
  notes:String(x.notes||"").trim().slice(0,3000)}};
}
/* IDEAS152-END */

const IDEAS_CFG={
 id:"ideas",dataKey:"ideas",icon:"💡",heading:"Ideas y proyectos",
 desc:"Notas rápidas con estado, prioridad y siguiente paso",singular:"Idea",
 newLabel:"Nueva idea",listTitle:"Mis ideas y proyectos",attachments:true,
 filterField:"status",filterOptions:()=>["Idea","En marcha","En pausa","Hecho"],
 intro:'<section class="card"><p>💡 Aquí van ideas y proyectos personales con su estado. Para viajes con etapas, reservas y presupuesto sigue usando <b>Viajes y proyectos</b>; esto es tu cuaderno rápido de ideas.</p></section>',
 empty:"Apunta tu primera idea: título, estado y siguiente paso.",
 fields:[["title","Idea o proyecto","text",{required:true,placeholder:"Ej. Montar un huerto en la terraza"}],
  ["status","Estado","select",{options:["Idea","En marcha","En pausa","Hecho"],default:"Idea"}],
  ["priority","Prioridad","select",{options:["Alta","Media","Baja"],default:"Media"}],
  ["nextStep","Siguiente paso","text",{placeholder:"Ej. Medir la terraza y mirar maceteros"}],
  ["targetDate","Fecha objetivo (opcional)","date",{}],
  ["notes","Notas rápidas","textarea",{placeholder:"Todo lo que se te ocurra, sin orden."}]],
 validate:ideaValidate,
 title:x=>"💡 "+x.title,
 meta:x=>x.status+" · Prioridad "+x.priority+(x.targetDate?" · Objetivo "+dateText(x.targetDate):"")+(x.nextStep?" · Siguiente: "+x.nextStep:""),
 detail:x=>x.notes||"",
 sort:(a,b)=>{const order={"En marcha":0,"Idea":1,"En pausa":2,"Hecho":3};
  const p={"Alta":0,"Media":1,"Baja":2};
  return (order[a.status]-order[b.status])||(p[a.priority]-p[b.priority])||String(a.title).localeCompare(String(b.title))},
 stats:()=>{const list=data.ideas||[];return stat("Ideas",list.length,"💡")+stat("En marcha",list.filter(i=>i.status==="En marcha").length,"🚀")+stat("Ideas por empezar",list.filter(i=>i.status==="Idea").length,"🌱")+stat("Hechas",list.filter(i=>i.status==="Hecho").length,"✓")}
};
function ideasPage(){return simplePage(IDEAS_CFG)}
SIMPLE_CFGS.ideas=IDEAS_CFG;

/* RECUERDOS155-START: lógica pura recuerdos y tiempo (test.155).
   Recuerdos del día, avisos semana/mes/6 meses/año, cápsula del
   tiempo, álbum del año, contador de días y frase del día. */
function addMonthsKey(dateKey,months){
 if(!medIsDateKey(dateKey))return "";
 var p=dateKey.split("-").map(Number);
 var total=(p[0]*12+(p[1]-1))+Number(months||0);
 var y=Math.floor(total/12),m=(total%12)+1;
 var last=new Date(Date.UTC(y,m,0)).getUTCDate();
 var d=Math.min(p[2],last);
 return y+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0");
}
function dayMemoryValidate(input,todayKey){
 var x=input||{},errors=[];
 var date=String(x.date||"").trim()||todayKey;
 var note=String(x.note||"").trim().slice(0,2000);
 if(!medIsDateKey(date))errors.push("Pon la fecha del recuerdo.");
 if(date>todayKey)errors.push("Un recuerdo del día no puede ser de una fecha futura.");
 if(!note)errors.push("Escribe la nota del día (una frase basta).");
 return {ok:!errors.length,errors:errors,item:{date:date,note:note,
  place:String(x.place||"").trim().slice(0,120)}};
}
/* Avisos que caen HOY: hace una semana, un mes, 6 meses o un año. */
function memoryMilestones(dayMemories,todayKey){
 var out=[];
 (Array.isArray(dayMemories)?dayMemories:[]).forEach(function(m){
  if(!m||!medIsDateKey(m.date))return;
  var marks=[["Hace una semana",addDaysKey(m.date,7)],
   ["Hace un mes",addMonthsKey(m.date,1)],
   ["Hace 6 meses",addMonthsKey(m.date,6)],
   ["Hace un año",addMonthsKey(m.date,12)]];
  marks.forEach(function(pair){if(pair[1]===todayKey)out.push({item:m,label:pair[0],date:m.date})});
 });
 return out.sort(function(a,b){return a.date.localeCompare(b.date)});
}
function capsuleValidate(input,todayKey){
 var x=input||{},errors=[];
 var title=String(x.title||"").trim().slice(0,120);
 var body=String(x.body||"").trim().slice(0,5000);
 var openDate=String(x.openDate||"").trim();
 if(!title)errors.push("Pon un título a la cápsula.");
 if(!body)errors.push("Escribe el mensaje para tu yo futuro.");
 if(!medIsDateKey(openDate))errors.push("Elige la fecha en la que se podrá abrir.");
 else if(openDate<=todayKey)errors.push("La fecha de apertura debe ser futura (mañana o más adelante).");
 return {ok:!errors.length,errors:errors,item:{title:title,body:body,
  createdDate:todayKey,openDate:openDate,openedAt:""}};
}
function capsuleState(item,todayKey){
 if(!item||!medIsDateKey(item.openDate))return {sealed:true,daysLeft:null};
 var days=daysUntilKey(todayKey,item.openDate);
 return {sealed:days>0&&!item.openedAt,daysLeft:Math.max(0,days),
  ready:days<=0&&!item.openedAt,opened:!!item.openedAt};
}
function countdownValidate(input){
 var x=input||{},errors=[];
 var title=String(x.title||"").trim().slice(0,120);
 var date=String(x.date||"").trim();
 if(!title)errors.push("Escribe qué fecha cuentas (ej. Vacaciones).");
 if(!medIsDateKey(date))errors.push("Pon la fecha importante.");
 return {ok:!errors.length,errors:errors,item:{title:title,date:date,
  notes:String(x.notes||"").trim().slice(0,500)}};
}
function countdownLabel(item,todayKey){
 var d=daysUntilKey(todayKey,item&&item.date);
 if(!Number.isFinite(d))return "";
 if(d===0)return "¡Es hoy!";
 if(d===1)return "Mañana";
 if(d>1)return "Faltan "+d+" días";
 if(d===-1)return "Fue ayer";
 return "Hace "+(-d)+" días";
}
/* Frase del día desde sus recuerdos: rotación determinista por fecha. */
function dailyMemoryPick(dayMemories,todayKey){
 var list=(Array.isArray(dayMemories)?dayMemories:[])
  .filter(function(m){return m&&String(m.note||"").trim()})
  .slice().sort(function(a,b){return String(a.date).localeCompare(String(b.date))});
 if(!list.length)return null;
 var seed=Number(String(todayKey).replace(/-/g,""))||0;
 return list[seed%list.length];
}
/* Álbum del año: secciones por mes para el PDF local. */
function albumSections(dayMemories,memories,diary,year){
 var months=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio",
  "Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
 var byMonth={};
 var add=function(date,line){
  if(!medIsDateKey(date)||Number(date.slice(0,4))!==Number(year))return;
  var m=Number(date.slice(5,7));
  (byMonth[m]=byMonth[m]||[]).push({date:date,line:line});
 };
 (dayMemories||[]).forEach(function(m){add(m.date,"📸 "+m.date+" · "+(m.note||"")+(m.place?" ("+m.place+")":""))});
 (memories||[]).forEach(function(m){add(m.date,"❤️ "+m.date+" · "+(m.title||"Recuerdo")+(m.body?": "+m.body:"")+(m.place?" ("+m.place+")":""))});
 (diary||[]).forEach(function(e){add(e.date,"📓 "+e.date+" · "+(e.title||"Diario")+(e.body?": "+String(e.body).slice(0,300):""))});
 return Object.keys(byMonth).map(Number).sort(function(a,b){return a-b})
  .map(function(m){return {heading:months[m-1]+" "+year,
   lines:byMonth[m].sort(function(a,b){return a.date.localeCompare(b.date)})
    .map(function(x){return x.line})}});
}
/* RECUERDOS155-END */

let recEditId=null,recError="",albumYear=null;
function recuerdosHomeCards(){
 let html="";
 try{
  const tk=today(),miles=memoryMilestones(data.dayMemories||[],tk);
  const capsulesReady=(data.timeCapsules||[]).filter(c=>capsuleState(c,tk).ready);
  if(miles.length||capsulesReady.length){
   html+='<section class="card reminders-card"><div class="section-head"><div><h3 class="home-link" data-go="recuerdos">📸 Recuerdos que vuelven hoy</h3><p>Tu yo de antes te saluda</p></div><button class="btn secondary" data-go="recuerdos">Abrir</button></div>'+
    miles.slice(0,5).map(x=>'<div class="reminder-row"><span class="reminder-time">'+esc(x.label)+'</span><span>'+esc(x.item.note)+'</span><span class="pill">'+esc(dateText(x.date))+'</span></div>').join("")+
    capsulesReady.map(c=>'<div class="reminder-row"><span class="reminder-time">⏳ Cápsula lista</span><span>'+esc(c.title)+'</span><button class="item-action" data-go="cajaFuturo">Abrirla</button></div>').join("")+
    '</section>';
  }
  const pick=dailyMemoryPick(data.dayMemories||[],tk);
  if(pick&&pick.date!==tk){
   html+='<section class="card"><div class="section-head"><div><h3 class="home-link" data-go="recuerdos">✨ Frase de tus recuerdos</h3><p>Una nota tuya, distinta cada día</p></div></div><p style="font-size:16px">«'+esc(pick.note)+'»</p><small class="muted">'+esc(dateText(pick.date))+(pick.place?" · "+esc(pick.place):"")+'</small></section>';
  }
  const counts=(data.countdowns||[]).slice()
   .sort((a,b)=>String(a.date).localeCompare(String(b.date)))
   .filter(c=>daysUntilKey(tk,c.date)>=-7);
  if(counts.length){
   html+='<section class="card reminders-card"><div class="section-head"><div><h3 class="home-link" data-go="recuerdos">⏳ Cuenta atrás</h3><p>Tus fechas importantes</p></div><button class="btn secondary" data-go="recuerdos">Abrir</button></div>'+
    counts.slice(0,5).map(c=>'<div class="reminder-row"><span class="reminder-time">'+esc(dateText(c.date))+'</span><span>'+esc(c.title)+'</span><span class="pill">'+esc(countdownLabel(c,tk))+'</span></div>').join("")+
    '</section>';
  }
 }catch(error){console.warn("Recuerdos en Inicio:",error)}
 return html;
}
function recuerdosPage(){
 const tk=today();
 const list=(data.dayMemories||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 const editing=recEditId?(data.dayMemories||[]).find(x=>x.id===recEditId):null;
 const miles=memoryMilestones(data.dayMemories||[],tk);
 const capsules=(data.timeCapsules||[]).slice().sort((a,b)=>String(a.openDate).localeCompare(String(b.openDate)));
 const counts=(data.countdowns||[]).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const yearNow=Number(tk.slice(0,4));
 const years=[...new Set([yearNow,...list.map(m=>Number(String(m.date).slice(0,4))),
  ...records("memories").map(m=>Number(String(m.date||"").slice(0,4))),
  ...records("diary").map(m=>Number(String(m.date||"").slice(0,4)))].filter(y=>y>1900))].sort((a,b)=>b-a);
 const selYear=albumYear&&years.includes(albumYear)?albumYear:yearNow;
 const albumCount=albumSections(data.dayMemories||[],records("memories"),records("diary"),selYear)
  .reduce((n,s)=>n+s.lines.length,0);
 return heading("📸 Recuerdos y tiempo","Recuerdo del día, cápsula del tiempo, álbum del año y cuenta atrás")+
 (recError?'<section class="card"><p class="muted" role="alert">⚠ '+esc(recError)+'</p></section>':"")+
 '<div class="stats-grid">'+stat("Recuerdos del día",list.length,"📸")+stat("Cápsulas selladas",capsules.filter(c=>capsuleState(c,tk).sealed).length,"⏳")+stat("Cuentas atrás",counts.length,"🗓️")+stat("Avisos de hoy",miles.length,"✨")+'</div>'+
 (miles.length?'<section class="card"><h3>✨ Hoy vuelven estos recuerdos</h3>'+miles.map(x=>'<div class="reminder-row"><span class="reminder-time">'+esc(x.label)+'</span><span>'+esc(x.item.note)+'</span><span class="pill">'+esc(dateText(x.date))+'</span></div>').join("")+'<p class="muted">Te aviso aquí y en Inicio cuando un recuerdo cumple una semana, un mes, 6 meses y un año; y en «Tal día como hoy» cada aniversario.</p></section>':"")+
 '<section class="card"><h3>'+(editing?"✏️ Editar recuerdo":"📸 Recuerdo de hoy")+'</h3><p class="muted">Una foto y una nota al día. Dentro de una semana, un mes, 6 meses y un año te lo recordaré en Inicio.</p>'+
 '<form id="dayMemoryForm" novalidate><div class="form-grid">'+
 '<div class="field"><label for="recDate">Fecha *</label><input id="recDate" name="date" type="date" lang="es-ES" value="'+esc(editing?editing.date:tk)+'"></div>'+
 '<div class="field"><label for="recPlace">Lugar (opcional)</label><input id="recPlace" name="place" maxlength="120" value="'+esc(editing?editing.place||"":"")+'" placeholder="Ej. Paseo marítimo"></div>'+
 '<div class="field full"><label for="recNote">Nota del día *</label><textarea id="recNote" name="note" maxlength="2000" placeholder="Ej. Café con mamá y paseo al atardecer.">'+esc(editing?editing.note:"")+'</textarea></div>'+
 '<div class="field full"><label for="recPhoto">Foto (se cifra en tu iPhone)</label><input id="recPhoto" name="attachments" type="file" accept="image/*" multiple><small class="muted">La foto se guarda cifrada como los adjuntos existentes y puede salir como foto del día en Inicio.</small></div>'+
 '</div><div class="toolbar"><button class="btn primary" type="submit">'+(editing?"Guardar cambios":"Guardar recuerdo de hoy")+'</button>'+
 (editing?'<button class="btn secondary" type="button" data-rec-action="cancel-edit">Cancelar edición</button>':"")+'</div></form>'+
 (list.length?'<div class="list" style="margin-top:14px">'+list.slice(0,60).map(m=>'<article class="item"><div class="item-main"><b>'+esc(dateText(m.date))+(m.place?" · "+esc(m.place):"")+'</b><p class="item-detail">'+esc(m.note)+'</p><div class="attachment-list" data-attachment-list="'+esc(m.id)+'"><small>Consultando archivos adjuntos…</small></div></div><div class="item-controls"><button class="item-action" data-rec-action="edit" data-id="'+esc(m.id)+'">Editar</button><button class="item-action" data-rec-action="delete" data-id="'+esc(m.id)+'" aria-label="Eliminar recuerdo">×</button></div></article>').join("")+'</div>'+(list.length>60?'<p class="muted">Mostrando 60 de '+list.length+' recuerdos.</p>':""):empty("Guarda tu primer recuerdo del día: foto y una frase bastan."))+
 '</section>'+
 '<section class="card"><h3>⏳ Cápsula del tiempo</h3><p class="muted">Escribe hoy un mensaje y elige cuándo podrá abrirse. Hasta esa fecha la app no lo muestra ni lo lee en voz alta. Declaración honesta: la cápsula vive cifrada en tu iPhone como el resto de tus datos; el sello es de la app, no un servidor, así que con acceso total al dispositivo y a tus copias alguien técnico podría llegar al contenido. Para ti, funciona como una carta sellada.</p>'+
 '<form id="capsuleForm" novalidate><div class="form-grid">'+
 '<div class="field"><label for="capTitle">Título *</label><input id="capTitle" name="title" maxlength="120" placeholder="Ej. Para mi yo de dentro de un año"></div>'+
 '<div class="field"><label for="capOpen">Se podrá abrir el *</label><input id="capOpen" name="openDate" type="date" lang="es-ES" min="'+esc(addDaysKey(tk,1))+'"></div>'+
 '<div class="field full"><label for="capBody">Mensaje *</label><textarea id="capBody" name="body" maxlength="5000" placeholder="Querido yo futuro…"></textarea></div>'+
 '</div><div class="toolbar"><button class="btn primary" type="submit">Sellar cápsula</button></div></form>'+
 (capsules.length?'<div class="list" style="margin-top:14px">'+capsules.map(c=>{const st=capsuleState(c,tk);return '<article class="item"><div class="item-main"><b>'+(st.opened?"📬 ":st.ready?"⏳ ":"🔒 ")+esc(c.title)+'</b><small>Escrita el '+esc(dateText(c.createdDate))+' · Apertura: '+esc(dateText(c.openDate))+(st.sealed?" · Faltan "+st.daysLeft+" "+plural(st.daysLeft,"día","días"):st.ready?" · ¡Ya puedes abrirla!":" · Abierta")+'</small>'+(st.opened?'<p class="item-detail">'+esc(c.body)+'</p>':"")+'</div><div class="item-controls">'+(st.ready?'<button class="item-action" data-rec-action="open-capsule" data-id="'+esc(c.id)+'">Abrir cápsula</button>':"")+'<button class="item-action" data-rec-action="delete-capsule" data-id="'+esc(c.id)+'" aria-label="Eliminar cápsula">×</button></div></article>'}).join("")+'</div>':empty("Todavía no has sellado ninguna cápsula."))+
 '</section>'+
 '<section class="card"><h3>📖 Álbum del año</h3><p class="muted">Tus recuerdos del día, recuerdos especiales y diario del año elegido, en un PDF generado en tu dispositivo. En iPhone lo guardas en Archivos desde la hoja de compartir o Descargas.</p>'+
 '<div class="form-grid"><div class="field"><label for="albumYear">Año</label><select id="albumYear">'+years.map(y=>'<option value="'+y+'"'+(y===selYear?" selected":"")+'>'+y+'</option>').join("")+'</select></div></div>'+
 '<div class="toolbar"><button class="btn primary" data-rec-action="album-pdf">📄 Descargar álbum '+selYear+' en PDF ('+albumCount+' recuerdos)</button></div></section>'+
 '<section class="card"><h3>🗓️ Contador de días</h3><p class="muted">Fechas importantes con su cuenta atrás también en Inicio.</p>'+
 '<form id="countdownForm" novalidate><div class="form-grid">'+
 '<div class="field"><label for="cdTitle">¿Qué fecha es? *</label><input id="cdTitle" name="title" maxlength="120" placeholder="Ej. Vacaciones en Escalona"></div>'+
 '<div class="field"><label for="cdDate">Fecha *</label><input id="cdDate" name="date" type="date" lang="es-ES"></div>'+
 '<div class="field full"><label for="cdNotes">Notas (opcional)</label><input id="cdNotes" name="notes" maxlength="500"></div>'+
 '</div><div class="toolbar"><button class="btn primary" type="submit">Añadir cuenta atrás</button></div></form>'+
 (counts.length?'<div class="list" style="margin-top:14px">'+counts.map(c=>'<article class="item"><div class="item-main"><b>'+esc(c.title)+'</b><small>'+esc(dateText(c.date))+(c.notes?" · "+esc(c.notes):"")+'</small></div><span class="pill">'+esc(countdownLabel(c,tk))+'</span><div class="item-controls"><button class="item-action" data-rec-action="delete-countdown" data-id="'+esc(c.id)+'" aria-label="Eliminar cuenta atrás">×</button></div></article>').join("")+'</div>':empty("Añade tu primera fecha importante."))+
 '</section>'+
 '<section class="card"><h3>🔊 Resumen semanal hablado</h3><p class="muted">Escucha cómo va tu semana con la voz en español elegida arriba («Escuchar esta pantalla»): gastos, tareas, hábitos y turnos comparados con la semana anterior, solo con tus datos locales.</p>'+
 '<div class="toolbar"><button class="btn primary" data-rec-action="speak-weekly">🔊 Escuchar mi semana</button><button class="btn secondary" data-rec-action="stop-weekly">■ Detener</button></div></section>'+
 '<section class="card"><h3>Privacidad</h3><p class="muted">Todo se guarda cifrado en este dispositivo, entra en tu copia cifrada y se elimina con «Borrar todos los datos». Nada sale de tu iPhone salvo el PDF que tú compartas.</p></section>';
}
async function submitRecForm(form){
 const fd=new FormData(form);
 if(form.id==="dayMemoryForm"){
  const result=dayMemoryValidate({date:fd.get("date"),note:fd.get("note"),place:fd.get("place")},today());
  if(!result.ok){recError=result.errors.join(" ");render();toast(recError);return}
  recError="";
  const previous=JSON.parse(JSON.stringify(data.dayMemories||[]));
  let itemId=recEditId;
  if(recEditId){
   if(!(data.dayMemories||[]).some(x=>x.id===recEditId)){toast("Ese recuerdo ya no está.");recEditId=null;render();return}
   data.dayMemories=data.dayMemories.map(x=>x.id===recEditId?{...x,...result.item,updatedAt:new Date().toISOString()}:x);
  }else{
   itemId=crypto.randomUUID?crypto.randomUUID():String(Date.now());
   data.dayMemories=[...(data.dayMemories||[]),{id:itemId,createdAt:new Date().toISOString(),...result.item}];
  }
  if(!await save()){data.dayMemories=previous;toast("No se pudo guardar el recuerdo cifrado.");render();return}
  let attached=0,failed=0;
  for(const file of Array.from(form.querySelectorAll('[name="attachments"]')).flatMap(i=>Array.from(i.files||[]))){
   if(!String(file.type||"").startsWith("image/")||file.size>40*1024*1024){failed++;continue}
   try{await MiDiaStorage.saveEncryptedAttachment(dataKey,itemId,file);attached++}catch(error){failed++}
  }
  recEditId=null;render();
  toast("📸 Recuerdo guardado cifrado."+(attached?" "+attached+" "+plural(attached,"foto cifrada","fotos cifradas")+".":"")+(failed?" "+failed+" no se pudieron adjuntar.":""));
  return;
 }
 if(form.id==="capsuleForm"){
  const result=capsuleValidate({title:fd.get("title"),body:fd.get("body"),openDate:fd.get("openDate")},today());
  if(!result.ok){recError=result.errors.join(" ");render();toast(recError);return}
  recError="";
  const previous=data.timeCapsules;
  data.timeCapsules=[...(data.timeCapsules||[]),{id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),...result.item}];
  if(!await save()){data.timeCapsules=previous;toast("No se pudo sellar la cápsula.");render();return}
  render();toast("⏳ Cápsula sellada hasta el "+dateText(result.item.openDate)+".");
  return;
 }
 if(form.id==="countdownForm"){
  const result=countdownValidate({title:fd.get("title"),date:fd.get("date"),notes:fd.get("notes")});
  if(!result.ok){recError=result.errors.join(" ");render();toast(recError);return}
  recError="";
  const previous=data.countdowns;
  data.countdowns=[...(data.countdowns||[]),{id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),...result.item}];
  if(!await save()){data.countdowns=previous;toast("No se pudo guardar la cuenta atrás.");render();return}
  render();toast("🗓️ Cuenta atrás añadida: "+countdownLabel(result.item,today())+".");
 }
}
async function handleRecAction(action,id,btn){
 if(action==="cancel-edit"){recEditId=null;recError="";render();return}
 if(action==="edit"){recEditId=id;recError="";render();document.getElementById("recNote")?.scrollIntoView({behavior:"smooth",block:"center"});return}
 if(action==="delete"){
  const item=(data.dayMemories||[]).find(x=>x.id===id);
  if(!item){toast("Ese recuerdo ya no está.");return}
  if(!(await confirmDialog("El recuerdo del "+dateText(item.date)+" y sus fotos se moverán a la papelera: podrás recuperarlos durante 30 días. ¿Eliminar?","Eliminar recuerdo","Eliminar")))return;
  if(!await moveToTrash("dayMemories",id)){toast("No se pudo eliminar.");render();return}
  if(recEditId===id)recEditId=null;
  render();toast("Recuerdo movido a la papelera (30 días).");return;
 }
 if(action==="open-capsule"){
  const c=(data.timeCapsules||[]).find(x=>x.id===id);
  if(!c){toast("Esa cápsula ya no está.");return}
  if(capsuleState(c,today()).sealed){toast("🔒 Todavía sellada: se podrá abrir el "+dateText(c.openDate)+".");return}
  const previous=data.timeCapsules;
  data.timeCapsules=data.timeCapsules.map(x=>x.id===id?{...x,openedAt:new Date().toISOString()}:x);
  if(!await save()){data.timeCapsules=previous;toast("No se pudo abrir la cápsula.");render();return}
  render();toast("📬 Cápsula abierta. Tu yo de antes te escribió esto.");return;
 }
 if(action==="delete-capsule"){
  const c=(data.timeCapsules||[]).find(x=>x.id===id);
  if(!c){toast("Esa cápsula ya no está.");return}
  if(!(await confirmDialog("La cápsula «"+c.title+"» se moverá a la papelera sin abrirla: podrás recuperarla durante 30 días. ¿Eliminar?","Eliminar cápsula","Eliminar")))return;
  if(!await moveToTrash("timeCapsules",id)){toast("No se pudo eliminar.");render();return}
  render();toast("Cápsula movida a la papelera (30 días).");return;
 }
 if(action==="delete-countdown"){
  if(!(await confirmDialog("La cuenta atrás se moverá a la papelera: podrás recuperarla durante 30 días. ¿Eliminar?","Eliminar cuenta atrás","Eliminar")))return;
  if(!await moveToTrash("countdowns",id)){toast("No se pudo eliminar.");render();return}
  render();toast("Cuenta atrás movida a la papelera (30 días).");return;
 }
 if(action==="album-pdf"){
  const year=Number(document.getElementById("albumYear")?.value)||Number(today().slice(0,4));
  const sections=albumSections(data.dayMemories||[],records("memories"),records("diary"),year);
  if(!sections.length){toast("No hay recuerdos de "+year+" para el álbum.");return}
  if(btn)btn.disabled=true;
  try{await downloadTextPdf("Álbum de recuerdos "+year,sections,"mi-todo-album-"+year+".pdf","el PDF del álbum del año")}
  catch(error){toast("No se pudo generar el álbum: "+(error?.message||"error desconocido")+".")}
  finally{if(btn)btn.disabled=false}
  return;
 }
 if(action==="speak-weekly"){speakWeeklySummary();return}
 if(action==="stop-weekly"){stopScreenSpeech();return}
}
function speakSpanishText(text){
 if(!("speechSynthesis" in window)||typeof SpeechSynthesisUtterance!=="function"){toast("Este navegador no puede leer en voz alta.");return false}
 const found=screenSpanishVoices();
 if(found.all.length&&!found.es.length){toast("No hay una voz en español en este dispositivo. Añádela en Ajustes de iOS, Accesibilidad, Contenido leído, Voces, Español.");return false}
 const synth=window.speechSynthesis;synth.cancel();
 const chosenURI=screenVoiceURI();
 const voice=found.es.find(v=>(v.voiceURI||v.name)===chosenURI)||found.es.find(v=>/^es[-_]ES$/i.test(v.lang||""))||found.es[0]||null;
 const chunks=String(text).match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g)||[String(text)];
 screenSpeech.playing=true;let index=0;
 const next=()=>{if(!screenSpeech.playing)return;if(index>=chunks.length){screenSpeech.playing=false;toast("Resumen semanal terminado.");return}const utter=new SpeechSynthesisUtterance(chunks[index].trim());utter.lang="es-ES";if(voice)utter.voice=voice;utter.rate=advisorRate();utter.onend=()=>{index++;next()};utter.onerror=ev=>{if(ev&&(ev.error==="canceled"||ev.error==="interrupted"))return;screenSpeech.playing=false;toast("La voz se ha interrumpido.")};synth.speak(utter)};
 next();return true;
}
function speakWeeklySummary(){
 try{
  const s=advisorSummaryData("week");
  if(!s.groups.length){toast("Todavía no hay datos de esta semana para resumir.");return}
  const parts=["Tu semana, en resumen. "+s.label+"."];
  s.groups.forEach(g=>{const rows=(g.rows||[]).map(r=>r.label+": "+r.value).join(". ");if(rows)parts.push(g.title+". "+rows+".")});
  const miles=memoryMilestones(data.dayMemories||[],today());
  if(miles.length)parts.push("Y hoy vuelven "+miles.length+" "+plural(miles.length,"recuerdo","recuerdos")+": "+miles.map(x=>x.label.toLowerCase()+", "+x.item.note).join(". ")+".");
  if(speakSpanishText(parts.join(" ")))toast("🔊 Leyendo tu resumen semanal con la voz elegida.");
 }catch(error){console.warn("Resumen semanal hablado:",error);toast("No se pudo preparar el resumen semanal.")}
}

/* MEMORIA159-START: memoria y vida (test.159). Lógica pura:
   conversaciones, favores/préstamos, lugares del mapa de tu vida
   (misma colección places de Lugares visitados, sin duplicar),
   caja para mi yo futuro (mismas timeCapsules de Recuerdos, sin
   duplicar) y «Hoy hace X» coordinado con los avisos de Recuerdos
   (semana/mes/6 meses/año) para no repetir el mismo aviso. */
function mem159Norm(v){return String(v==null?"":v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}
function mem159Tags(v){
 var raw=Array.isArray(v)?v.join(","):String(v||"");
 var seen={},out=[];
 raw.split(/[,;#]/).forEach(function(t){var c=t.trim().slice(0,40);var k=mem159Norm(c);
  if(c&&!seen[k]){seen[k]=1;out.push(c)}});
 return out.slice(0,12);
}
function conversationValidate159(input,todayKey){
 var x=input||{},errors=[];
 var person=String(x.person||"").trim().slice(0,120);
 var said=String(x.said||"").trim().slice(0,4000);
 var date=String(x.date||"").trim()||todayKey;
 if(!person)errors.push("Escribe quién te lo dijo.");
 if(!said)errors.push("Apunta qué te dijo (una frase basta).");
 if(!medIsDateKey(date))errors.push("Pon la fecha de la conversación.");
 else if(date>todayKey)errors.push("Una conversación apuntada no puede ser de una fecha futura.");
 var tags=mem159Tags(x.tags);
 return {ok:!errors.length,errors:errors,item:{title:person+": "+said.slice(0,80),
  person:person,said:said,date:date,context:String(x.context||"").trim().slice(0,300),
  tags:tags,notes:String(x.notes||"").trim().slice(0,2000)}};
}
function conversationSearch159(list,query){
 var items=(Array.isArray(list)?list:[]).slice()
  .sort(function(a,b){return String(b.date||"").localeCompare(String(a.date||""))});
 var q=mem159Norm(query).trim();
 if(!q)return items;
 var tokens=q.split(/\s+/).filter(Boolean);
 return items.filter(function(x){
  var hay=mem159Norm([x.title,x.person,x.said,x.context,(x.tags||[]).join(" "),x.notes,x.date].join(" "));
  return tokens.every(function(t){return hay.includes(t)});
 });
}
function conversationPeople159(list){
 var seen={},out=[];
 (Array.isArray(list)?list:[]).forEach(function(x){var p=String(x&&x.person||"").trim();
  var k=mem159Norm(p);if(p&&!seen[k]){seen[k]=1;out.push(p)}});
 return out.sort(function(a,b){return a.localeCompare(b,"es")});
}
function favorValidate159(input,todayKey){
 var x=input||{},errors=[];
 var person=String(x.person||"").trim().slice(0,120);
 var direction=["Me debe","Le debo"].includes(x.direction)?x.direction:"Me debe";
 var kind=["Dinero","Objeto","Favor"].includes(x.kind)?x.kind:"Dinero";
 var concept=String(x.concept||"").trim().slice(0,300);
 var date=String(x.date||"").trim()||todayKey;
 var dueDate=String(x.dueDate||"").trim();
 var status=["Pendiente","Devuelto"].includes(x.status)?x.status:"Pendiente";
 var amount=null;
 if(kind==="Dinero"){
  amount=Number(String(x.amount==null?"":x.amount).replace(",","."));
  if(!Number.isFinite(amount)||amount<=0)errors.push("Pon la cantidad en euros (mayor que cero).");
  else amount=Math.round(amount*100)/100;
 }
 if(!person)errors.push("Escribe con quién es el favor o préstamo.");
 if(!concept)errors.push(kind==="Dinero"?"Apunta para qué es (ej. la cena).":"Apunta qué objeto o favor es.");
 if(!medIsDateKey(date))errors.push("Pon la fecha.");
 if(dueDate&&!medIsDateKey(dueDate))errors.push("La fecha prevista de devolución no es válida.");
 if(dueDate&&medIsDateKey(date)&&dueDate<date)errors.push("La devolución prevista no puede ser antes que la fecha del favor.");
 var title=(direction==="Me debe"?person+" me debe ":"Le debo a "+person+" ")
  +(kind==="Dinero"?(amount||0)+" €":concept);
 return {ok:!errors.length,errors:errors,item:{title:title.slice(0,160),person:person,
  direction:direction,kind:kind,concept:concept,amount:amount,date:date,dueDate:dueDate,
  status:status,returnedDate:status==="Devuelto"?(medIsDateKey(x.returnedDate)?x.returnedDate:todayKey):"",
  notes:String(x.notes||"").trim().slice(0,2000)}};
}
function favorSearch159(list,query){
 var items=(Array.isArray(list)?list:[]).slice().sort(function(a,b){
  var pa=a.status==="Devuelto"?1:0,pb=b.status==="Devuelto"?1:0;
  return pa-pb||String(b.date||"").localeCompare(String(a.date||""))});
 var q=mem159Norm(query).trim();
 if(!q)return items;
 var tokens=q.split(/\s+/).filter(Boolean);
 return items.filter(function(x){
  var hay=mem159Norm([x.title,x.person,x.direction,x.kind,x.concept,x.amount,x.date,x.dueDate,x.status,x.notes].join(" "));
  return tokens.every(function(t){return hay.includes(t)});
 });
}
function favorTotals159(list){
 var t={pending:0,returned:0,owedToMe:0,iOwe:0,objectsPending:0,net:0};
 (Array.isArray(list)?list:[]).forEach(function(x){
  if(!x)return;
  if(x.status==="Devuelto"){t.returned++;return}
  t.pending++;
  if(x.kind==="Dinero"&&Number.isFinite(Number(x.amount))){
   if(x.direction==="Le debo")t.iOwe+=Number(x.amount);else t.owedToMe+=Number(x.amount);
  }else t.objectsPending++;
 });
 t.owedToMe=Math.round(t.owedToMe*100)/100;
 t.iOwe=Math.round(t.iOwe*100)/100;
 t.net=Math.round((t.owedToMe-t.iOwe)*100)/100;
 return t;
}
function lifePlaceValidate159(input,todayKey){
 var x=input||{},errors=[];
 var title=String(x.title||"").trim().slice(0,160);
 var date=String(x.date||"").trim()||todayKey;
 var latRaw=String(x.latitude==null?"":x.latitude).trim().replace(",",".");
 var lonRaw=String(x.longitude==null?"":x.longitude).trim().replace(",",".");
 var latitude="",longitude="";
 if(!title)errors.push("Escribe el nombre del lugar.");
 if(!medIsDateKey(date))errors.push("Pon la fecha de la visita.");
 else if(date>todayKey)errors.push("Un lugar visitado no puede ser de una fecha futura.");
 if((latRaw==="")!==(lonRaw===""))errors.push("Las coordenadas van en pareja: latitud y longitud, o ninguna.");
 if(latRaw!==""&&lonRaw!==""){
  latitude=Number(latRaw);longitude=Number(lonRaw);
  if(!Number.isFinite(latitude)||latitude<-90||latitude>90)errors.push("La latitud debe estar entre -90 y 90.");
  if(!Number.isFinite(longitude)||longitude<-180||longitude>180)errors.push("La longitud debe estar entre -180 y 180.");
 }
 return {ok:!errors.length,errors:errors,item:{title:title,date:date,
  time:String(x.time||"").trim().slice(0,5),
  category:String(x.category||"").trim().slice(0,80),
  address:String(x.address||"").trim().slice(0,240),
  latitude:latitude,longitude:longitude,
  notes:String(x.notes||"").trim().slice(0,3000)}};
}
function hoyHaceEsAniversario159(dateKey,todayKey){
 if(!medIsDateKey(dateKey)||!medIsDateKey(todayKey))return null;
 var years=Number(todayKey.slice(0,4))-Number(dateKey.slice(0,4));
 if(years<1)return null;
 if(dateKey.slice(5)===todayKey.slice(5))return {years:years,leap:false};
 /* 29 de febrero: en año no bisiesto se recuerda el 28. */
 if(dateKey.slice(5)==="02-29"&&todayKey.slice(5)==="02-28"){
  var y=Number(todayKey.slice(0,4));
  var leap=(y%4===0&&y%100!==0)||y%400===0;
  if(!leap)return {years:years,leap:true};
 }
 return null;
}
function hoyHace159(data,todayKey){
 var d=data&&typeof data==="object"?data:{};
 var out=[],seen={};
 /* Coordinación: los recuerdos del día con aviso hoy (semana, mes,
    6 meses o un año) ya salen en la tarjeta de Recuerdos; aquí no
    se repiten. Su aniversario de 2+ años sí entra. */
 var milestoneIds={};
 try{memoryMilestones(d.dayMemories||[],todayKey).forEach(function(m){
  if(m.item&&m.item.id)milestoneIds[m.item.id]=1})}catch(e){}
 function add(kind,label,go,item,date,title,detail){
  var ann=hoyHaceEsAniversario159(String(date||"").slice(0,10),todayKey);
  if(!ann||!item)return;
  var key=kind+"|"+(item.id||title)+"|"+date;
  if(seen[key])return;seen[key]=1;
  out.push({kind:kind,label:label,go:go,id:item.id||"",date:String(date).slice(0,10),
   years:ann.years,leap:ann.leap,
   title:String(title||label).slice(0,180),detail:String(detail||"").slice(0,300)});
 }
 (Array.isArray(d.dayMemories)?d.dayMemories:[]).forEach(function(m){
  if(m&&m.id&&milestoneIds[m.id])return;
  add("dayMemory","Recuerdo del día","recuerdos",m,m&&m.date,
   "📸 "+(m&&m.note||"Recuerdo"),m&&m.place||"")});
 (Array.isArray(d.memories)?d.memories:[]).forEach(function(m){
  add("memory","Recuerdo","diary",m,m&&m.date,"❤️ "+(m&&m.title||"Recuerdo"),m&&m.body||"")});
 (Array.isArray(d.diary)?d.diary:[]).forEach(function(m){
  add("diary","Diario","diary",m,m&&m.date,"📓 "+(m&&m.title||"Diario"),m&&m.body||"")});
 (Array.isArray(d.places)?d.places:[]).forEach(function(m){
  add("place","Lugar visitado","mapaVida",m,m&&m.date,"🗺️ "+(m&&m.title||"Lugar"),
   [m&&m.address,m&&m.notes].filter(Boolean).join(" · "))});
 (Array.isArray(d.conversationNotes)?d.conversationNotes:[]).forEach(function(m){
  add("conversation","Conversación","conversaciones",m,m&&m.date,
   "💬 "+(m&&m.person||"Alguien")+": "+(m&&m.said||""),m&&m.context||"")});
 (Array.isArray(d.favorsLoans)?d.favorsLoans:[]).forEach(function(m){
  add("favor","Favor o préstamo","favores",m,m&&m.date,
   "🤝 "+(m&&m.title||"Favor"),m&&m.status||"")});
 (Array.isArray(d.birthdays)?d.birthdays:[]).forEach(function(m){
  add("birthday","Fecha señalada","birthdays",m,m&&m.date,
   "🎂 "+(m&&m.title||m&&m.name||"Fecha señalada"),m&&m.notes||"")});
 (Array.isArray(d.countdowns)?d.countdowns:[]).forEach(function(m){
  add("countdown","Fecha importante","recuerdos",m,m&&m.date,
   "🗓️ "+(m&&m.title||"Fecha"),m&&m.notes||"")});
 (Array.isArray(d.events)?d.events:[]).forEach(function(m){
  if(m&&m.repeat&&m.repeat!=="No se repite")return;
  add("event","Evento","calendar",m,m&&m.date,"📅 "+(m&&m.title||"Evento"),m&&m.place||"")});
 return out.sort(function(a,b){return a.years-b.years||b.date.localeCompare(a.date)});
}
function hoyHaceLabel159(years){
 return years===1?"Hoy hace un año":"Hoy hace "+years+" años";
}
/* MEMORIA159-END */

let mem159ConvQuery="",mem159FavorQuery="",mem159ConvEditId=null,
 mem159FavorEditId=null,mem159PlaceEditId=null,mem159Error="";
function mem159ErrorHtml(){
 return mem159Error?'<section class="card"><p class="muted" role="alert">⚠ '+esc(mem159Error)+'</p></section>':"";
}
function mem159PrivacyHtml(extra){
 return '<section class="card"><h3>Privacidad</h3><p class="muted">'+esc(extra||"Todo se guarda cifrado en este dispositivo, entra en tu copia cifrada, va a la papelera al borrarlo (30 días para recuperarlo) y se elimina con «Borrar todos los datos». Nada sale de tu iPhone.")+'</p></section>';
}
function convListHtml159(){
 const items=conversationSearch159(data.conversationNotes||[],mem159ConvQuery);
 if(!items.length)return empty(mem159ConvQuery?"Ninguna conversación coincide con «"+mem159ConvQuery+"». Prueba con una persona, una palabra, una fecha (2026-12-26) o una etiqueta.":"Apunta tu primera conversación: quién te lo dijo, qué te dijo y cuándo.");
 return '<div class="list">'+items.slice(0,80).map(x=>'<article class="item"><div class="item-main"><b>💬 '+esc(x.person)+'</b><small>'+esc(dateText(x.date))+(x.context?" · "+esc(x.context):"")+'</small><p class="item-detail">«'+esc(x.said)+'»</p>'+((x.tags||[]).length?'<div class="item-meta">'+x.tags.map(t=>'<span class="pill"># '+esc(t)+'</span>').join("")+'</div>':"")+(x.notes?'<small>'+esc(x.notes)+'</small>':"")+'</div><div class="item-controls"><button type="button" class="item-action" data-mem159-action="edit-conv" data-id="'+esc(x.id)+'">Editar</button><button type="button" class="item-action" data-mem159-action="delete-conv" data-id="'+esc(x.id)+'" aria-label="Eliminar conversación de '+esc(x.person)+'">×</button></div></article>').join("")+'</div>'+(items.length>80?'<p class="muted">Mostrando 80 de '+items.length+' conversaciones. Busca para acotar.</p>':"");
}
function conversacionesPage159(){
 const list=data.conversationNotes||[];
 const editing=mem159ConvEditId?list.find(x=>x.id===mem159ConvEditId):null;
 const people=conversationPeople159(list);
 return heading("💬 Memoria de conversaciones","Qué te dijo cada persona y cuándo: buscable por persona, texto, fecha, contexto o etiqueta. Todo local y cifrado.")
 +mem159ErrorHtml()
 +'<div class="stats-grid">'+stat("Conversaciones",list.length,"💬")+stat("Personas",people.length,"👥")+stat("Este mes",list.filter(x=>String(x.date||"").startsWith(today().slice(0,7))).length,"🗓️")+'</div>'
 +'<section class="card"><h3>'+(editing?"✏️ Editar conversación":"💬 Apuntar una conversación")+'</h3>'
 +'<form id="conversationForm159" novalidate><div class="form-grid">'
 +'<div class="field"><label for="convPerson159">¿Quién te lo dijo? *</label><input id="convPerson159" name="person" maxlength="120" list="convPeople159" value="'+esc(editing?editing.person:"")+'" placeholder="Ej. Mamá"><datalist id="convPeople159">'+people.map(p=>'<option value="'+esc(p)+'"></option>').join("")+'</datalist></div>'
 +'<div class="field"><label for="convDate159">Fecha *</label><input id="convDate159" name="date" type="date" lang="es-ES" value="'+esc(editing?editing.date:today())+'"></div>'
 +'<div class="field full"><label for="convSaid159">¿Qué te dijo? *</label><textarea id="convSaid159" name="said" maxlength="4000" placeholder="Ej. Que el domingo comemos en su casa a las dos.">'+esc(editing?editing.said:"")+'</textarea></div>'
 +'<div class="field"><label for="convContext159">Contexto (opcional)</label><input id="convContext159" name="context" maxlength="300" value="'+esc(editing?editing.context||"":"")+'" placeholder="Ej. Por teléfono, en la comida…"></div>'
 +'<div class="field"><label for="convTags159">Etiquetas (opcional, separadas por comas)</label><input id="convTags159" name="tags" maxlength="300" value="'+esc(editing?(editing.tags||[]).join(", "):"")+'" placeholder="Ej. familia, comida, domingo"></div>'
 +'<div class="field full"><label for="convNotes159">Notas (opcional)</label><input id="convNotes159" name="notes" maxlength="2000" value="'+esc(editing?editing.notes||"":"")+'"></div>'
 +'</div><div class="toolbar"><button class="btn primary" type="submit">'+(editing?"Guardar cambios":"Guardar conversación")+'</button>'
 +(editing?'<button class="btn secondary" type="button" data-mem159-action="cancel-conv">Cancelar edición</button>':"")+'</div></form></section>'
 +'<section class="card"><h3>🔎 Buscar en tus conversaciones</h3><div class="field"><label for="convSearch159">Persona, palabra, fecha, contexto o etiqueta</label><input id="convSearch159" class="search-input" type="search" data-mem159-search="conv" value="'+esc(mem159ConvQuery)+'" placeholder="Ej. mamá domingo" autocomplete="off"></div><div id="convList159" style="margin-top:14px">'+convListHtml159()+'</div><p class="muted">También aparecen en el buscador global de Mi Todo. La búsqueda se hace en tu iPhone: nada sale del dispositivo.</p></section>'
 +mem159PrivacyHtml();
}
function cajaFuturoPage159(){
 const tk=today();
 const capsules=(data.timeCapsules||[]).slice().sort((a,b)=>String(a.openDate).localeCompare(String(b.openDate)));
 const sealed=capsules.filter(c=>capsuleState(c,tk).sealed).length;
 const ready=capsules.filter(c=>capsuleState(c,tk).ready).length;
 return heading("📦 Caja para mi yo futuro","Notas que se abren solas en la fecha que elijas: selladas en la app hasta entonces, con aviso en Inicio al llegar el día.")
 +mem159ErrorHtml()
 +'<div class="stats-grid">'+stat("Selladas",sealed,"🔒")+stat("Para abrir",ready,"📬")+stat("Abiertas",capsules.filter(c=>capsuleState(c,tk).opened).length,"💌")+'</div>'
 +'<section class="card"><h3>📦 Guardar una nota para mi yo futuro</h3><p class="muted">Escribe hoy y elige cuándo podrá abrirse. Hasta esa fecha la app no muestra el contenido, no lo busca y no lo lee en voz alta. Declaración honesta: la nota vive con el cifrado local existente de Mi Todo, como el resto de tus datos; el sello es de la app, no un servidor, así que no es una imposibilidad absoluta de acceso para quien tenga tu propia contraseña y acceso total al dispositivo o a tus copias. Para ti, funciona como una carta sellada.</p>'
 +'<form id="futureBoxForm159" novalidate><div class="form-grid">'
 +'<div class="field"><label for="boxTitle159">Título *</label><input id="boxTitle159" name="title" maxlength="120" placeholder="Ej. Para mi yo de dentro de un año"></div>'
 +'<div class="field"><label for="boxOpen159">Se podrá abrir el *</label><input id="boxOpen159" name="openDate" type="date" lang="es-ES" min="'+esc(addDaysKey(tk,1))+'"></div>'
 +'<div class="field full"><label for="boxBody159">Nota para tu yo futuro *</label><textarea id="boxBody159" name="body" maxlength="5000" placeholder="Querido yo futuro…"></textarea></div>'
 +'</div><div class="toolbar"><button class="btn primary" type="submit">Sellar en la caja</button></div></form>'
 +(capsules.length?'<div class="list" style="margin-top:14px">'+capsules.map(c=>{const st=capsuleState(c,tk);return '<article class="item"><div class="item-main"><b>'+(st.opened?"📬 ":st.ready?"⏳ ":"🔒 ")+esc(c.title)+'</b><small>Escrita el '+esc(dateText(c.createdDate))+' · Apertura: '+esc(dateText(c.openDate))+(st.sealed?" · Faltan "+st.daysLeft+" "+plural(st.daysLeft,"día","días"):st.ready?" · ¡Ya puedes abrirla!":" · Abierta")+'</small>'+(st.opened?'<p class="item-detail">'+esc(c.body)+'</p>':"")+'</div><div class="item-controls">'+(st.ready?'<button type="button" class="item-action" data-mem159-action="open-box" data-id="'+esc(c.id)+'">Abrir nota</button>':"")+'<button type="button" class="item-action" data-mem159-action="delete-box" data-id="'+esc(c.id)+'" aria-label="Eliminar nota sellada '+esc(c.title)+'">×</button></div></article>'}).join("")+'</div>':empty("Todavía no has guardado ninguna nota para tu yo futuro."))
 +'<p class="muted">Es la misma caja que la cápsula del tiempo de Recuerdos y tiempo: una sola lista, sin duplicar notas. Al llegar la fecha, el aviso sale en Inicio.</p></section>'
 +mem159PrivacyHtml("Todo se guarda cifrado en este dispositivo, entra en tu copia cifrada, va a la papelera al borrarlo (30 días para recuperarlo) y se elimina con «Borrar todos los datos». El interior sellado no entra en el buscador global ni en exportaciones PDF.");
}
function favorListHtml159(){
 const items=favorSearch159(data.favorsLoans||[],mem159FavorQuery);
 if(!items.length)return empty(mem159FavorQuery?"Ningún favor coincide con «"+mem159FavorQuery+"». Prueba con una persona, un objeto o «pendiente».":"Apunta tu primer favor o préstamo: quién, qué y cuándo. Sin malos rollos.");
 return '<div class="list">'+items.slice(0,80).map(x=>{
  const what=x.kind==="Dinero"?money(x.amount||0)+(x.concept?" · "+x.concept:""):x.concept;
  const who=x.direction==="Le debo"?"Le debo a "+x.person:x.person+" me debe";
  return '<article class="item '+(x.status==="Devuelto"?"is-done":"")+'"><div class="item-main"><b>🤝 '+esc(who)+': '+esc(what)+'</b><small>'+esc(x.kind)+" · "+esc(dateText(x.date))+(x.dueDate?" · Devolución prevista: "+esc(dateText(x.dueDate)):"")+" · "+esc(x.status)+(x.returnedDate?" el "+esc(dateText(x.returnedDate)):"")+'</small>'+(x.notes?'<p class="item-detail">'+esc(x.notes)+'</p>':"")+'</div><div class="item-controls"><button type="button" class="item-action" data-mem159-action="toggle-favor" data-id="'+esc(x.id)+'">'+(x.status==="Devuelto"?"Volver a pendiente":"Marcar devuelto")+'</button><button type="button" class="item-action" data-mem159-action="edit-favor" data-id="'+esc(x.id)+'">Editar</button><button type="button" class="item-action" data-mem159-action="delete-favor" data-id="'+esc(x.id)+'" aria-label="Eliminar favor con '+esc(x.person)+'">×</button></div></article>'}).join("")+'</div>'+(items.length>80?'<p class="muted">Mostrando 80 de '+items.length+'. Busca para acotar.</p>':"");
}
function favoresPage159(){
 const list=data.favorsLoans||[];
 const t=favorTotals159(list);
 const editing=mem159FavorEditId?list.find(x=>x.id===mem159FavorEditId):null;
 const sel=(name,val)=>editing&&editing[name]===val?" selected":"";
 return heading("🤝 Favores y préstamos","Quién te debe qué y a quién debes: cantidades u objetos, fechas y estado. Para llevarlo claro, sin malos rollos.")
 +mem159ErrorHtml()
 +'<div class="stats-grid">'+stat("Pendientes",t.pending,"🤝")+stat("Te deben",money(t.owedToMe),"💶")+stat("Debes",money(t.iOwe),"🧾")+stat("Objetos/favores",t.objectsPending,"🎁")+stat("Devueltos",t.returned,"✓")+stat("Balance",money(t.net),"⚖️")+'</div>'
 +'<section class="card"><h3>'+(editing?"✏️ Editar favor o préstamo":"🤝 Apuntar un favor o préstamo")+'</h3>'
 +'<form id="favorForm159" novalidate><div class="form-grid">'
 +'<div class="field"><label for="favorPerson159">Persona *</label><input id="favorPerson159" name="person" maxlength="120" value="'+esc(editing?editing.person:"")+'" placeholder="Ej. Luis"></div>'
 +'<div class="field"><label for="favorDirection159">¿Quién debe a quién? *</label><select id="favorDirection159" name="direction"><option'+sel("direction","Me debe")+'>Me debe</option><option'+sel("direction","Le debo")+'>Le debo</option></select></div>'
 +'<div class="field"><label for="favorKind159">Tipo *</label><select id="favorKind159" name="kind"><option'+sel("kind","Dinero")+'>Dinero</option><option'+sel("kind","Objeto")+'>Objeto</option><option'+sel("kind","Favor")+'>Favor</option></select></div>'
 +'<div class="field"><label for="favorAmount159">Cantidad (€, solo si es dinero)</label><input id="favorAmount159" name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" value="'+esc(editing&&editing.amount!=null?editing.amount:"")+'" placeholder="Ej. 20"></div>'
 +'<div class="field full"><label for="favorConcept159">¿Qué es? *</label><input id="favorConcept159" name="concept" maxlength="300" value="'+esc(editing?editing.concept:"")+'" placeholder="Ej. La cena del viernes / el taladro / llevarme al aeropuerto"></div>'
 +'<div class="field"><label for="favorDate159">Fecha *</label><input id="favorDate159" name="date" type="date" lang="es-ES" value="'+esc(editing?editing.date:today())+'"></div>'
 +'<div class="field"><label for="favorDue159">Devolución prevista (opcional)</label><input id="favorDue159" name="dueDate" type="date" lang="es-ES" value="'+esc(editing?editing.dueDate||"":"")+'"></div>'
 +'<div class="field"><label for="favorStatus159">Estado *</label><select id="favorStatus159" name="status"><option'+sel("status","Pendiente")+'>Pendiente</option><option'+sel("status","Devuelto")+'>Devuelto</option></select></div>'
 +'<div class="field full"><label for="favorNotes159">Notas (opcional)</label><input id="favorNotes159" name="notes" maxlength="2000" value="'+esc(editing?editing.notes||"":"")+'"></div>'
 +'</div><div class="toolbar"><button class="btn primary" type="submit">'+(editing?"Guardar cambios":"Guardar favor")+'</button>'
 +(editing?'<button class="btn secondary" type="button" data-mem159-action="cancel-favor">Cancelar edición</button>':"")+'</div></form></section>'
 +'<section class="card"><h3>🔎 Buscar favores</h3><div class="field"><label for="favorSearch159">Persona, objeto, cantidad o estado</label><input id="favorSearch159" class="search-input" type="search" data-mem159-search="favor" value="'+esc(mem159FavorQuery)+'" placeholder="Ej. Luis pendiente" autocomplete="off"></div><div id="favorList159" style="margin-top:14px">'+favorListHtml159()+'</div><p class="muted">También aparecen en el buscador global. Los totales cuentan solo lo pendiente; el balance es lo que te deben menos lo que debes.</p></section>'
 +mem159PrivacyHtml();
}
function mapaVidaPage159(){
 const items=records("places").slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
 const editing=mem159PlaceEditId?items.find(x=>x.id===mem159PlaceEditId):null;
 const years=new Set(items.map(x=>String(x.date||"").slice(0,4)).filter(y=>/^\d{4}$/.test(y)));
 const withCoords=items.filter(x=>x.latitude!==""&&x.latitude!=null&&x.longitude!==""&&x.longitude!=null).length;
 return heading("🗺️ Mapa de tu vida","Lugares visitados con foto y fecha: tu diario geográfico. Es la misma lista que Lugares visitados, sin duplicar ni perder datos.")
 +mem159ErrorHtml()
 +'<div class="stats-grid">'+stat("Lugares",items.length,"🗺️")+stat("Años",years.size,"🗓️")+stat("Con coordenadas",withCoords,"📍")+stat("Este año",items.filter(x=>String(x.date||"").startsWith(today().slice(0,4))).length,"✨")+'</div>'
 +(window.MiDiaPlacesMap?window.MiDiaPlacesMap.placesMapHtml(records("places")):'<section class="card"><p class="muted">El mapa local no está disponible ahora mismo; tu lista de lugares sigue aquí abajo.</p></section>')
 +'<section class="card"><h3>'+(editing?"✏️ Editar lugar":"🗺️ Añadir un lugar a tu mapa")+'</h3><p class="muted">El mapa es local y esquemático: no envía tu ubicación a ningún servidor. Las coordenadas solo se guardan si tú las escribes aquí (en pareja, o ninguna). La foto se cifra en tu iPhone.</p>'
 +'<form id="lifeMapForm159" novalidate><div class="form-grid">'
 +'<div class="field"><label for="placeTitle159">Nombre del lugar *</label><input id="placeTitle159" name="title" maxlength="160" value="'+esc(editing?editing.title:"")+'" placeholder="Ej. Faro de Trafalgar"></div>'
 +'<div class="field"><label for="placeDate159">Fecha de visita *</label><input id="placeDate159" name="date" type="date" lang="es-ES" value="'+esc(editing?editing.date:today())+'"></div>'
 +'<div class="field"><label for="placeCategory159">Tipo (opcional)</label><input id="placeCategory159" name="category" maxlength="80" value="'+esc(editing?editing.category||"":"")+'" placeholder="Ej. Playa, ciudad, museo…"></div>'
 +'<div class="field"><label for="placeAddress159">Dirección, ciudad o país (opcional)</label><input id="placeAddress159" name="address" maxlength="240" value="'+esc(editing?editing.address||"":"")+'"></div>'
 +'<div class="field"><label for="placeLat159">Latitud (opcional, solo si la pones tú)</label><input id="placeLat159" name="latitude" type="number" step="any" min="-90" max="90" inputmode="decimal" value="'+esc(editing&&editing.latitude!=null?editing.latitude:"")+'" placeholder="Ej. 36.5101"></div>'
 +'<div class="field"><label for="placeLon159">Longitud (opcional, solo si la pones tú)</label><input id="placeLon159" name="longitude" type="number" step="any" min="-180" max="180" inputmode="decimal" value="'+esc(editing&&editing.longitude!=null?editing.longitude:"")+'" placeholder="Ej. -4.8825"></div>'
 +'<div class="field full"><label for="placeNotes159">Qué viviste allí (opcional)</label><textarea id="placeNotes159" name="notes" maxlength="3000" placeholder="Ej. Atardecer con…">'+esc(editing?editing.notes||"":"")+'</textarea></div>'
 +'<div class="field full"><label for="placePhoto159">Foto (se cifra en tu iPhone)</label><input id="placePhoto159" name="attachments" type="file" accept="image/*" multiple></div>'
 +'</div><div class="toolbar"><button class="btn primary" type="submit">'+(editing?"Guardar cambios":"Añadir al mapa de tu vida")+'</button>'
 +(editing?'<button class="btn secondary" type="button" data-mem159-action="cancel-place">Cancelar edición</button>':"")+'</div></form>'
 +(items.length?'<div class="list" style="margin-top:14px">'+items.slice(0,80).map(x=>'<article class="item"><div class="item-main"><b>🗺️ '+esc(x.title)+'</b><small>'+esc(dateText(x.date))+(x.category?" · "+esc(x.category):"")+(x.address?" · "+esc(x.address):"")+'</small>'+(x.notes?'<p class="item-detail">'+esc(x.notes)+'</p>':"")+'<div class="attachment-list" data-attachment-list="'+esc(x.id)+'"><small>Consultando archivos adjuntos…</small></div></div><div class="item-controls"><button type="button" class="item-action" data-mem159-action="edit-place" data-id="'+esc(x.id)+'">Editar</button><button type="button" class="item-action" data-mem159-action="delete-place" data-id="'+esc(x.id)+'" aria-label="Eliminar lugar '+esc(x.title)+'">×</button></div></article>').join("")+'</div>'+(items.length>80?'<p class="muted">Mostrando 80 de '+items.length+' lugares.</p>':""):empty("Añade tu primer lugar: nombre, fecha y, si quieres, una foto."))
 +'<p class="muted">Los lugares que ya tenías en Lugares visitados aparecen aquí tal cual, y los que añadas aquí se ven también allí: es una sola lista cifrada.</p><div class="toolbar"><button type="button" class="btn secondary" data-go="places">Abrir Lugares visitados</button></div></section>'
 +mem159PrivacyHtml("Todo se guarda cifrado en este dispositivo, entra en tu copia cifrada, va a la papelera al borrarlo (30 días para recuperarlo) y se elimina con «Borrar todos los datos». Este mapa no envía tu ubicación a ningún servidor; las coordenadas solo existen si tú las escribes.");
}
function hoyHaceRowsHtml159(items,limit){
 return items.slice(0,limit).map(x=>'<article class="item"><div class="item-main"><b class="item-title-link" data-go="'+esc(x.go)+'">'+esc(x.title)+'</b><small>'+esc(hoyHaceLabel159(x.years))+" · "+esc(x.label)+" · "+esc(dateText(x.date))+(x.leap?" · 29 de febrero, recordado el 28":"")+'</small>'+(x.detail?'<p class="item-detail">'+esc(x.detail)+'</p>':"")+'</div><div class="item-controls"><button type="button" class="item-action" data-go="'+esc(x.go)+'">Abrir</button></div></article>').join("");
}
function hoyHaceCard159(){
 try{
  const items=hoyHace159(data,today());
  if(!items.length)return "";
  return '<section class="card on-this-day-card"><div class="section-head"><div><h3 class="home-link" data-go="hoyHace">🕰️ Hoy hace X</h3><p>Aniversarios de todo lo que has apuntado</p></div><button type="button" class="btn secondary" data-go="hoyHace">Ver todos</button></div><div class="list">'+hoyHaceRowsHtml159(items,5)+'</div>'+(items.length>5?'<p class="muted">Y '+(items.length-5)+' más hoy.</p>':"")+'</section>';
 }catch(error){console.warn("Hoy hace X en Inicio:",error);return ""}
}
function hoyHacePage159(){
 const items=hoyHace159(data,today());
 return heading("🕰️ Hoy hace X","Aniversarios automáticos de recuerdos, diario, lugares, conversaciones, favores y fechas señaladas. También sale en Inicio.")
 +'<div class="stats-grid">'+stat("Aniversarios hoy",items.length,"🕰️")+stat("Recuerdos y diario",items.filter(x=>["dayMemory","memory","diary"].includes(x.kind)).length,"📸")+stat("Lugares y conversaciones",items.filter(x=>["place","conversation"].includes(x.kind)).length,"🗺️")+stat("Favores y fechas",items.filter(x=>["favor","birthday","countdown","event"].includes(x.kind)).length,"🎂")+'</div>'
 +'<section class="card"><h3>🕰️ Tal día como hoy</h3>'
 +(items.length?'<div class="list">'+hoyHaceRowsHtml159(items,80)+'</div>'+(items.length>80?'<p class="muted">Mostrando 80 de '+items.length+' aniversarios.</p>':""):empty("Hoy no cumple años nada de lo apuntado. Cuando un recuerdo, lugar, conversación, favor o fecha cumpla un año (o más), aparecerá aquí y en Inicio."))
 +'<p class="muted">Sin duplicar avisos: los recuerdos del día que cumplen una semana, un mes, 6 meses o un año salen en su tarjeta de Recuerdos; aquí entran desde su segundo aniversario. El 29 de febrero se recuerda el 28 en años no bisiestos. Todo se calcula en tu iPhone con tus datos locales cifrados.</p></section>'
 +mem159PrivacyHtml();
}
async function mem159Persist(collection,previous,okMsg){
 if(!await save()){data[collection]=previous;mem159Error="No se pudo guardar cifrado. Tus datos anteriores siguen intactos.";render();toast(mem159Error);return false}
 mem159Error="";render();toast(okMsg);return true;
}
async function submitMem159Form(form){
 const fd=new FormData(form);
 if(form.id==="conversationForm159"){
  const r=conversationValidate159({person:fd.get("person"),said:fd.get("said"),date:fd.get("date"),context:fd.get("context"),tags:fd.get("tags"),notes:fd.get("notes")},today());
  if(!r.ok){mem159Error=r.errors.join(" ");render();toast(mem159Error);return}
  const previous=data.conversationNotes;
  if(mem159ConvEditId){
   if(!(data.conversationNotes||[]).some(x=>x.id===mem159ConvEditId)){toast("Esa conversación ya no está.");mem159ConvEditId=null;render();return}
   data.conversationNotes=data.conversationNotes.map(x=>x.id===mem159ConvEditId?{...x,...r.item,updatedAt:new Date().toISOString()}:x);
  }else data.conversationNotes=[...(data.conversationNotes||[]),{id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),createdAt:new Date().toISOString(),...r.item}];
  const wasEdit=!!mem159ConvEditId;mem159ConvEditId=null;
  await mem159Persist("conversationNotes",previous,wasEdit?"💬 Conversación actualizada y cifrada.":"💬 Conversación guardada cifrada.");
  return;
 }
 if(form.id==="favorForm159"){
  const r=favorValidate159({person:fd.get("person"),direction:fd.get("direction"),kind:fd.get("kind"),amount:fd.get("amount"),concept:fd.get("concept"),date:fd.get("date"),dueDate:fd.get("dueDate"),status:fd.get("status"),notes:fd.get("notes")},today());
  if(!r.ok){mem159Error=r.errors.join(" ");render();toast(mem159Error);return}
  const previous=data.favorsLoans;
  if(mem159FavorEditId){
   const old=(data.favorsLoans||[]).find(x=>x.id===mem159FavorEditId);
   if(!old){toast("Ese favor ya no está.");mem159FavorEditId=null;render();return}
   const item={...r.item,returnedDate:r.item.status==="Devuelto"?(old.returnedDate||r.item.returnedDate):""};
   data.favorsLoans=data.favorsLoans.map(x=>x.id===mem159FavorEditId?{...x,...item,updatedAt:new Date().toISOString()}:x);
  }else data.favorsLoans=[...(data.favorsLoans||[]),{id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),createdAt:new Date().toISOString(),...r.item}];
  const wasEdit=!!mem159FavorEditId;mem159FavorEditId=null;
  await mem159Persist("favorsLoans",previous,wasEdit?"🤝 Favor actualizado y cifrado.":"🤝 Favor guardado cifrado. Sin malos rollos.");
  return;
 }
 if(form.id==="futureBoxForm159"){
  const r=capsuleValidate({title:fd.get("title"),body:fd.get("body"),openDate:fd.get("openDate")},today());
  if(!r.ok){mem159Error=r.errors.join(" ");render();toast(mem159Error);return}
  const previous=data.timeCapsules;
  data.timeCapsules=[...(data.timeCapsules||[]),{id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),...r.item}];
  await mem159Persist("timeCapsules",previous,"📦 Nota sellada hasta el "+dateText(r.item.openDate)+". Te avisaré en Inicio.");
  return;
 }
 if(form.id==="lifeMapForm159"){
  const r=lifePlaceValidate159({title:fd.get("title"),date:fd.get("date"),category:fd.get("category"),address:fd.get("address"),latitude:fd.get("latitude"),longitude:fd.get("longitude"),notes:fd.get("notes")},today());
  if(!r.ok){mem159Error=r.errors.join(" ");render();toast(mem159Error);return}
  const previous=data.places;
  let itemId=mem159PlaceEditId;
  if(mem159PlaceEditId){
   if(!records("places").some(x=>x.id===mem159PlaceEditId)){toast("Ese lugar ya no está.");mem159PlaceEditId=null;render();return}
   data.places=data.places.map(x=>x.id===mem159PlaceEditId?{...x,...r.item,updatedAt:new Date().toISOString()}:x);
  }else{
   itemId=crypto.randomUUID?crypto.randomUUID():String(Date.now());
   data.places=[...records("places"),{id:itemId,createdAt:new Date().toISOString(),...r.item}];
  }
  if(!await save()){data.places=previous;mem159Error="No se pudo guardar el lugar cifrado. Tus lugares anteriores siguen intactos.";render();toast(mem159Error);return}
  mem159Error="";
  let attached=0,failed=0;
  for(const file of Array.from(form.querySelectorAll('[name="attachments"]')).flatMap(i=>Array.from(i.files||[]))){
   if(!String(file.type||"").startsWith("image/")||file.size>40*1024*1024){failed++;continue}
   try{await MiDiaStorage.saveEncryptedAttachment(dataKey,itemId,file);attached++}catch(error){failed++}
  }
  const wasEdit=!!mem159PlaceEditId;mem159PlaceEditId=null;render();
  toast((wasEdit?"🗺️ Lugar actualizado y cifrado.":"🗺️ Lugar añadido a tu mapa, cifrado.")+(attached?" "+attached+" "+plural(attached,"foto cifrada","fotos cifradas")+".":"")+(failed?" "+failed+" no se pudieron adjuntar.":""));
 }
}
async function handleMem159Action(action,id){
 if(action==="cancel-conv"){mem159ConvEditId=null;mem159Error="";render();return}
 if(action==="cancel-favor"){mem159FavorEditId=null;mem159Error="";render();return}
 if(action==="cancel-place"){mem159PlaceEditId=null;mem159Error="";render();return}
 if(action==="edit-conv"){mem159ConvEditId=id;mem159Error="";render();document.getElementById("convSaid159")?.scrollIntoView({behavior:"smooth",block:"center"});return}
 if(action==="edit-favor"){mem159FavorEditId=id;mem159Error="";render();document.getElementById("favorConcept159")?.scrollIntoView({behavior:"smooth",block:"center"});return}
 if(action==="edit-place"){mem159PlaceEditId=id;mem159Error="";render();document.getElementById("placeTitle159")?.scrollIntoView({behavior:"smooth",block:"center"});return}
 if(action==="delete-conv"){if(await removeItem("conversationNotes",id)&&mem159ConvEditId===id)mem159ConvEditId=null;return}
 if(action==="delete-favor"){if(await removeItem("favorsLoans",id)&&mem159FavorEditId===id)mem159FavorEditId=null;return}
 if(action==="delete-place"){if(await removeItem("places",id)&&mem159PlaceEditId===id)mem159PlaceEditId=null;return}
 if(action==="delete-box"){await removeItem("timeCapsules",id);return}
 if(action==="open-box"){await handleRecAction("open-capsule",id);return}
 if(action==="toggle-favor"){
  const item=(data.favorsLoans||[]).find(x=>x.id===id);
  if(!item){toast("Ese favor ya no está.");return}
  const previous=data.favorsLoans;
  const done=item.status!=="Devuelto";
  data.favorsLoans=data.favorsLoans.map(x=>x.id===id?{...x,status:done?"Devuelto":"Pendiente",returnedDate:done?today():"",updatedAt:new Date().toISOString()}:x);
  await mem159Persist("favorsLoans",previous,done?"✓ Marcado como devuelto.":"↩️ Vuelve a estar pendiente.");
 }
}

/* BOVEDA153-START: generador de contraseñas, payload Wifi y QR local (sin librerías). */
function generatePassword(opts,randomBytes){
 var o=opts||{};
 var length=Math.min(64,Math.max(8,Number(o.length)||16));
 var sets=["abcdefghijkmnpqrstuvwxyz","ABCDEFGHJKLMNPQRSTUVWXYZ","23456789"];
 if(o.symbols!==false)sets.push("!@#$%&*+-_=?.");
 if(o.ambiguous)sets=["abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ","0123456789",o.symbols===false?"":"!@#$%&*+-_=?.:;"].filter(Boolean);
 var all=sets.join("");
 var rand=randomBytes||function(n){var a=new Uint8Array(n);crypto.getRandomValues(a);return a};
 function pick(str){var limit=256-(256%str.length);var b;do{b=rand(1)[0]}while(b>=limit);return str[b%str.length]}
 var chars=sets.map(pick);
 while(chars.length<length)chars.push(pick(all));
 for(var i=chars.length-1;i>0;i--){var limit2=256-(256%(i+1));var b2;do{b2=rand(1)[0]}while(b2>=limit2);
  var j=b2%(i+1);var t=chars[i];chars[i]=chars[j];chars[j]=t}
 return chars.join("");
}
function wifiEscape(value){return String(value||"").replace(/([\\;,":])/g,"\\$1")}
function wifiPayload(ssid,password,security,hidden){
 var sec=["WPA","WEP","nopass"].includes(security)?security:"WPA";
 var out="WIFI:T:"+sec+";S:"+wifiEscape(ssid)+";";
 if(sec!=="nopass")out+="P:"+wifiEscape(password)+";";
 if(hidden)out+="H:true;";
 return out+";";
}
var QR_M_TABLE=[null,
 {ec:10,blocks:[[1,16]]},{ec:16,blocks:[[1,28]]},{ec:26,blocks:[[1,44]]},
 {ec:18,blocks:[[2,32]]},{ec:24,blocks:[[2,43]]},{ec:16,blocks:[[4,27]]},
 {ec:18,blocks:[[4,31]]},{ec:22,blocks:[[2,38],[2,39]]},
 {ec:22,blocks:[[3,36],[2,37]]},{ec:26,blocks:[[4,43],[1,44]]}];
var QR_ALIGN=[null,[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
var QR_GF_EXP=[],QR_GF_LOG=[];
(function(){var x=1;for(var i=0;i<255;i++){QR_GF_EXP[i]=x;QR_GF_LOG[x]=i;x<<=1;if(x&0x100)x^=0x11d}
 for(var j=255;j<512;j++)QR_GF_EXP[j]=QR_GF_EXP[j-255]})();
function qrGfMul(a,b){return a&&b?QR_GF_EXP[QR_GF_LOG[a]+QR_GF_LOG[b]]:0}
function qrRsDivisor(degree){
 var result=[];for(var i=0;i<degree-1;i++)result.push(0);result.push(1);
 var root=1;
 for(var j=0;j<degree;j++){
  for(var k=0;k<result.length;k++){
   result[k]=qrGfMul(result[k],root);
   if(k+1<result.length)result[k]^=result[k+1];
  }
  root=qrGfMul(root,2);
 }
 return result;
}
function qrRsRemainder(data,divisor){
 var result=divisor.map(function(){return 0});
 data.forEach(function(b){
  var factor=b^result.shift();result.push(0);
  divisor.forEach(function(coef,i){result[i]^=qrGfMul(coef,factor)});
 });
 return result;
}
function qrEncode(text){
 var bytes=typeof TextEncoder!=="undefined"?Array.from(new TextEncoder().encode(String(text))):Array.from(unescape(encodeURIComponent(String(text))),function(c){return c.charCodeAt(0)});
 var version=0,dataCw=0;
 for(var v=1;v<=10;v++){
  var total=QR_M_TABLE[v].blocks.reduce(function(s,g){return s+g[0]*g[1]},0);
  var headerBits=4+(v>=10?16:8);
  if(headerBits+bytes.length*8<=total*8){version=v;dataCw=total;break}
 }
 if(!version)throw new Error("El texto es demasiado largo para un QR generado en el dispositivo (máximo unas 200 letras).");
 var bits=[];
 function pushBits(val,len){for(var i=len-1;i>=0;i--)bits.push((val>>>i)&1)}
 pushBits(4,4);pushBits(bytes.length,version>=10?16:8);
 bytes.forEach(function(b){pushBits(b,8)});
 var capacity=dataCw*8;
 pushBits(0,Math.min(4,capacity-bits.length));
 while(bits.length%8)bits.push(0);
 for(var pad=0;bits.length<capacity;pad++)pushBits(pad%2?0x11:0xec,8);
 var dataBytes=[];
 for(var i=0;i<bits.length;i+=8){var byte=0;for(var k=0;k<8;k++)byte=(byte<<1)|bits[i+k];dataBytes.push(byte)}
 var blocks=[],offset=0;
 QR_M_TABLE[version].blocks.forEach(function(g){
  for(var n=0;n<g[0];n++){
   var block=dataBytes.slice(offset,offset+g[1]);offset+=g[1];
   blocks.push({data:block,ec:qrRsRemainder(block,qrRsDivisor(QR_M_TABLE[version].ec))});
  }
 });
 var finalBytes=[];
 var maxData=Math.max.apply(null,blocks.map(function(b){return b.data.length}));
 for(var d=0;d<maxData;d++)blocks.forEach(function(b){if(d<b.data.length)finalBytes.push(b.data[d])});
 for(var e=0;e<QR_M_TABLE[version].ec;e++)blocks.forEach(function(b){finalBytes.push(b.ec[e])});
 var size=version*4+17;
 var modules=[],isFunction=[];
 for(var y=0;y<size;y++){modules.push(new Array(size).fill(false));isFunction.push(new Array(size).fill(false))}
 function set(x,y,dark){if(x>=0&&x<size&&y>=0&&y<size){modules[y][x]=!!dark;isFunction[y][x]=true}}
 for(var i2=0;i2<size;i2++){set(6,i2,i2%2===0);set(i2,6,i2%2===0)}
 function finder(cx,cy){
  for(var dy=-4;dy<=4;dy++)for(var dx=-4;dx<=4;dx++){
   var dist=Math.max(Math.abs(dx),Math.abs(dy));
   set(cx+dx,cy+dy,dist!==2&&dist!==4);
  }
 }
 finder(3,3);finder(size-4,3);finder(3,size-4);
 var aligns=QR_ALIGN[version];
 aligns.forEach(function(cy){aligns.forEach(function(cx){
  var corner=(cx===aligns[0]&&cy===aligns[0])||(cx===aligns[0]&&cy===aligns[aligns.length-1])||(cx===aligns[aligns.length-1]&&cy===aligns[0]);
  if(corner&&aligns.length>1)return;
  for(var dy=-2;dy<=2;dy++)for(var dx=-2;dx<=2;dx++)
   set(cx+dx,cy+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 })});
 for(var f=0;f<9;f++){set(8,f,false);set(f,8,false)}
 for(var f2=0;f2<8;f2++){set(size-1-f2,8,false);set(8,size-1-f2,false)}
 set(8,size-8,true);set(6,8,true);set(8,6,true);
 if(version>=7){
  var rem=version;
  for(var vi=0;vi<12;vi++)rem=(rem<<1)^(((rem>>>11)&1)?0x1f25:0);
  var vbits=(version<<12)|rem;
  for(var vb=0;vb<18;vb++){
   var dark=((vbits>>>vb)&1)===1;
   set(size-11+vb%3,Math.floor(vb/3),dark);
   set(Math.floor(vb/3),size-11+vb%3,dark);
  }
 }
 var dataBits=[];
 finalBytes.forEach(function(b){for(var i3=7;i3>=0;i3--)dataBits.push((b>>>i3)&1)});
 var bitIndex=0;
 for(var right=size-1;right>=1;right-=2){
  if(right===6)right=5;
  for(var vert=0;vert<size;vert++){
   for(var j2=0;j2<2;j2++){
    var x=right-j2;
    var upward=((right+1)&2)===0;
    var y2=upward?size-1-vert:vert;
    if(!isFunction[y2][x]){
     var bit=bitIndex<dataBits.length?dataBits[bitIndex++]:0;
     var mask=((x+y2)%2)===0;
     modules[y2][x]=!!bit!==mask;
    }
   }
  }
 }
 var formatData=(0<<3)|0;
 var frem=formatData;
 for(var fi=0;fi<10;fi++)frem=(frem<<1)^(((frem>>>9)&1)?0x537:0);
 var formatBits=((formatData<<10)|frem)^0x5412;
 function formatBit(i){return ((formatBits>>>i)&1)===1}
 for(var a=0;a<=5;a++)set(8,a,formatBit(a));
 set(8,7,formatBit(6));set(8,8,formatBit(7));set(7,8,formatBit(8));
 for(var b2=9;b2<15;b2++)set(14-b2,8,formatBit(b2));
 for(var c=0;c<8;c++)set(size-1-c,8,formatBit(c));
 for(var d2=8;d2<15;d2++)set(8,size-15+d2,formatBit(d2));
 set(8,size-8,true);
 return {version:version,size:size,modules:modules};
}
function qrSvg(text,scale){
 var qr=qrEncode(text),s=scale||8,quiet=4,dim=(qr.size+quiet*2)*s;
 var path="";
 for(var y=0;y<qr.size;y++)for(var x=0;x<qr.size;x++)
  if(qr.modules[y][x])path+="M"+((x+quiet)*s)+" "+((y+quiet)*s)+"h"+s+"v"+s+"h-"+s+"z";
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+dim+'" height="'+dim+'" viewBox="0 0 '+dim+" "+dim+'" role="img" aria-label="Código QR"><rect width="'+dim+'" height="'+dim+'" fill="#ffffff"/><path d="'+path+'" fill="#000000"/></svg>';
}
/* BOVEDA153-END */


let vaultGenPassword="",vaultQrId=null;
function wifiQrHtml(entry){
 try{
  return '<div class="vault-qr" style="text-align:center;margin:12px 0">'+qrSvg(wifiPayload(entry.ssid||entry.title,entry.secret,entry.security,entry.hidden),7)+
  '<p class="muted">📶 Apunta la cámara del otro móvil a este QR y se conectará a «'+esc(entry.ssid||entry.title)+'». Ojo: quien escanea el QR puede ver la clave wifi, enséñalo solo a quien quieras dar acceso.</p></div>';
 }catch(error){return '<p class="muted">No se pudo generar el QR: '+esc(error.message||"")+'</p>'}
}
function vaultExtrasHtml(){
 return '<section class="card vault-generator"><h3>🎲 Generador de contraseñas</h3>'+
 '<p class="muted">Se genera en tu iPhone con aleatoriedad segura (crypto.getRandomValues); nada sale del dispositivo. Elige longitud y símbolos, genera, cópiala o guárdala aquí indicando de dónde es o para qué es.</p>'+
 '<form data-vault-form="generator-save" autocomplete="off"><div class="form-grid">'+
 '<div class="field"><label for="vaultGenLength">Longitud</label><select id="vaultGenLength"><option>12</option><option selected>16</option><option>20</option><option>24</option><option>32</option></select></div>'+
 '<div class="field"><label for="vaultGenSymbols">Símbolos</label><select id="vaultGenSymbols"><option value="yes" selected>Con símbolos (!@#$…)</option><option value="no">Sin símbolos</option></select></div>'+
 '<div class="field full"><label for="vaultGenOutput">Contraseña generada</label><input id="vaultGenOutput" readonly value="'+esc(vaultGenPassword)+'" placeholder="Pulsa «Generar»" autocomplete="off"></div>'+
 '<div class="field"><label for="vaultGenTitle">¿De dónde es o para qué es? *</label><input id="vaultGenTitle" name="title" maxlength="120" placeholder="Ej. Correo, banco, foro…"></div>'+
 '<div class="field"><label for="vaultGenUsername">Usuario (opcional)</label><input id="vaultGenUsername" name="username" maxlength="256" autocomplete="off"></div>'+
 '<div class="field full"><label for="vaultGenNotes">Notas (opcional)</label><textarea id="vaultGenNotes" name="notes" maxlength="4000"></textarea></div></div>'+
 '<div class="toolbar"><button class="btn secondary" type="button" data-vault-action="gen-generate">🎲 Generar</button>'+
 '<button class="btn secondary" type="button" data-vault-action="gen-copy">Copiar</button>'+
 '<button class="btn primary" type="submit">Guardar cifrada en la bóveda</button></div></form></section>'+
 '<section class="card vault-wifi"><h3>📶 Contraseñas wifi con QR</h3>'+
 '<p class="muted">Guarda tu wifi cifrada en la bóveda y enseña su QR a las visitas: escanean con la cámara y se conectan sin teclear la clave. El QR se genera en tu iPhone, sin librerías externas ni conexión. Quien escanea puede ver la clave, así que enséñalo solo a quien quieras dar acceso.</p>'+
 '<form data-vault-form="wifi" autocomplete="off"><div class="form-grid">'+
 '<div class="field"><label for="vaultWifiSsid">Nombre de la red (SSID) *</label><input id="vaultWifiSsid" name="ssid" maxlength="64" required autocomplete="off"></div>'+
 '<div class="field"><label for="vaultWifiPassword">Clave wifi</label><input id="vaultWifiPassword" name="password" type="password" maxlength="128" autocomplete="off"></div>'+
 '<div class="field"><label for="vaultWifiSecurity">Seguridad</label><select id="vaultWifiSecurity" name="security"><option value="WPA" selected>WPA / WPA2 / WPA3</option><option value="WEP">WEP (antigua)</option><option value="nopass">Sin clave (abierta)</option></select></div>'+
 '<div class="field"><label for="vaultWifiHidden">Red oculta</label><select id="vaultWifiHidden" name="hidden"><option value="" selected>No</option><option value="1">Sí, oculta</option></select></div>'+
 '<div class="field full"><label for="vaultWifiNotes">Notas (opcional)</label><textarea id="vaultWifiNotes" name="notes" maxlength="4000" placeholder="Ej. Wifi de casa, wifi de invitados…"></textarea></div></div>'+
 '<div class="toolbar"><button class="btn primary" type="submit">Guardar wifi cifrada</button></div></form></section>';
}
async function saveVaultExtraEntry(entry){
 if(!vaultKey)throw new Error("La bóveda está bloqueada.");
 entry.id=crypto.randomUUID?crypto.randomUUID():MiDiaCrypto.toBase64(MiDiaCrypto.randomBytes(16));
 entry.updatedAt=new Date().toISOString();
 await MiDiaStorage.savePrivateVaultEntry(vaultKey,entry);
 vaultEntries=await MiDiaStorage.listPrivateVaultEntries(vaultKey);
 render();
}
async function submitVaultGeneratorSave(form){
 if(!vaultGenPassword){toast("Primero pulsa «Generar» para crear la contraseña.");return}
 const fd=new FormData(form),title=String(fd.get("title")||"").trim();
 if(!title){toast("Indica de dónde es o para qué es la contraseña.");return}
 await saveVaultExtraEntry({kind:"password",title,username:String(fd.get("username")||""),
  website:"",secret:vaultGenPassword,notes:String(fd.get("notes")||"")});
 vaultGenPassword="";render();
 toast("Contraseña guardada cifrada en la bóveda.");
}
async function submitVaultWifi(form){
 const fd=new FormData(form),ssid=String(fd.get("ssid")||"").trim(),
  security=String(fd.get("security")||"WPA"),password=String(fd.get("password")||"");
 if(!ssid){toast("Escribe el nombre de la red wifi.");return}
 if(security!=="nopass"&&!password){toast("Escribe la clave wifi o elige «Sin clave».");return}
 await saveVaultExtraEntry({kind:"wifi",title:"📶 "+ssid,ssid,security,
  hidden:fd.get("hidden")==="1",username:"",website:"",secret:password,
  notes:String(fd.get("notes")||"")});
 toast("Wifi guardada cifrada. Pulsa «QR wifi» en su entrada para enseñarla.");
}

const MODULE_GROUPS=[
 {id:"oposiciones",name:"Oposiciones",emoji:"🎓",className:"group-oposiciones",modules:["oposiciones"]},
 {id:"salud",name:"Salud",emoji:"🩺",className:"group-salud",modules:["medicines","health","habits","workouts"]},
 {id:"casa",name:"Casa",emoji:"🏠",className:"group-casa",modules:["house","plants","shopping","stored","warranties","storePrices"]},
 {id:"dinero",name:"Dinero",emoji:"💶",className:"group-dinero",modules:["finance","classes","shifts","attendance","shiftSwaps","lottery","reports"]},
 {id:"ocio",name:"Ocio",emoji:"🎉",className:"group-ocio",modules:["sports","media","tv","tickets","tarot","projects","gallery","music","audiolibro","games","places","saints","gas"]},
 {id:"things",name:"Mis cosas",emoji:"🎒",className:"group-things",modules:["calendar","birthdays","diary","recuerdos","conversaciones","cajaFuturo","favores","mapaVida","hoyHace","files","idDocuments","ideas","wishlist","courses","packing","advisor","space","year"]}
];
function recentModulesHtml(){
 const ids=Array.isArray(data.settings.recentModules)?data.settings.recentModules:[];
 const items=ids.map(id=>modules.find(m=>m.id===id)).filter(Boolean);
 if(!items.length)return "";
 return '<section class="module-recent" aria-label="Módulos recientes"><h3>Recientes</h3><div class="recent-row">'+items.map(m=>'<button type="button" class="recent-chip" data-go="'+m.id+'"><span aria-hidden="true">'+moduleIcon(m)+'</span>'+esc(BOTTOM_NAV_LABELS[m.id]||m.name)+'</button>').join("")+'</div></section>';
}
function moduleGroupHtml(g){
 const ordered=getModuleOrder(),byId={};
 ordered.forEach(m=>{byId[m.id]=m});
 let cards=g.modules.map(id=>byId[id]).filter(Boolean).map(moduleCardHtml);
 let total=cards.length;
 if(g.id==="things"){
  cards.push('<button type="button" class="module-card" data-go="vault" data-search="'+esc(normalizeText("Bóveda Contraseñas y secretos cifrados"))+'" aria-label="Abrir Bóveda"><span class="module-icon" aria-hidden="true">🔐</span><b>Bóveda</b><small>Contraseñas y secretos cifrados</small></button>');
  cards.push('<button type="button" class="module-card" data-action="settings" data-search="'+esc(normalizeText("Ajustes Copias, orden y versión"))+'" aria-label="Abrir Ajustes"><span class="module-icon" aria-hidden="true">⚙️</span><b>Ajustes</b><small>Copias, orden y versión</small></button>');
  total+=2;
 }
 return '<section class="module-group '+g.className+'" data-module-group="'+g.id+'"><div class="module-group-head"><span class="module-group-emoji" aria-hidden="true">'+g.emoji+'</span><h3>'+esc(g.name)+'</h3><span class="pill">'+total+' módulos</span></div><div class="module-grid">'+cards.join("")+'</div></section>';
}
function modulesPage(){
 const totalCards=MODULE_GROUPS.reduce((n,g)=>n+g.modules.length,0)+2;/* 49 módulos de los grupos + Bóveda y Ajustes = 51 tarjetas dibujadas */
 return heading("Todos los módulos","Accede a cada espacio de Mi Todo desde un único lugar")+'<section class="module-directory" aria-label="Todos los módulos"><div class="module-directory-tools"><input id="moduleFilter" class="search-input module-filter" type="search" value="'+esc(modulesDirFilter)+'" placeholder="Buscar módulo…" aria-label="Buscar módulo" autocomplete="off"><span class="pill">'+totalCards+' módulos disponibles</span><span class="muted">Selecciona uno para abrirlo</span></div>'+recentModulesHtml()+'<div id="moduleGroups">'+MODULE_GROUPS.map(moduleGroupHtml).join("")+'</div></section>';
}
function modulePage(id){switch(id){case"calendar":return calendarPage();case"habits":return habitsPage();case"medicines":return medicinesPage();case"health":return healthPage();case"birthdays":return birthdaysPage();case"plants":return plantsPage();case"warranties":return warrantiesPage();case"ideas":return ideasPage();case"idDocuments":return idDocumentsPage();case"finance":return financePage();case"diary":return diaryPage();case"recuerdos":return recuerdosPage();case"conversaciones":return conversacionesPage159();case"cajaFuturo":return cajaFuturoPage159();case"favores":return favoresPage159();case"mapaVida":return mapaVidaPage159();case"hoyHace":return hoyHacePage159();case"shopping":return shoppingPage();case"classes":return classesPage();case"projects":return projectsPage();case"space":return spacePage();case"files":return filesPage();case"gallery":return galleryPage();case"sports":return sportsPage();case"lottery":return lotteryPage();case"shifts":return shiftsPage();case"places":return placesPage();case"saints":return saintsPage();case"advisor":return advisorPage();case"reports":return reportsPage();case"tarot":return tarotPage();case"media":return mediaPage();case"house":return housePage();case"workouts":return workoutsPage();case"wishlist":return wishlistPage();case"courses":return coursesPage();case"tickets":return ticketsPage();case"year":return yearPage();case"stored":return storedPage();case"packing":return packingPage();case"attendance":return attendancePage();case"shiftSwaps":return shiftSwapsPage();case"storePrices":return storePricesPage();case"music":return musicPage();case"audiolibro":return audiolibroPage();case"games":return gamesPage();case"oposiciones":return oposicionesPage();case"gas":return gasPage();case"tv":return tvPage();case"viaje158":return viajePage158();case"resumen158":return resumenMesPage158();default:return home()}}
function searchResults(){
 const q=searchTerm.trim().toLowerCase();
 if(!q)return "<div class='empty'><b>Busca en toda tu información</b>Escribe un nombre, palabra, fecha, categoría o nota para encontrar coincidencias.</div>";
 const names={tasks:"Tareas",events:"Eventos",habits:"Hábitos",transactions:"Movimientos",budgets:"Presupuestos",diary:"Diario",memories:"Recuerdos",shopping:"Compras",meals:"Comidas",recipes:"Recetas",students:"Alumnos",lessons:"Clases",projects:"Viajes y proyectos",documents:"Documentos",sports:"Deportes",shifts:"Turnos",wellbeing:"Bienestar",routines:"Rutinas",pantry:"Despensa",evaluations:"Evaluaciones",places:"Lugares visitados",dietPlans:"Dietas y pautas",courses:"Formación y cursos"};
 const qAlt=normalizeText(q).replace(/(\d),(\d)/g,"$1.$2");
 const groupNameOf=id=>{const g=MODULE_GROUPS.find(x=>x.modules.includes(id));return g?g.emoji+" "+g.name:""};
 const moduleHits=modules.filter(m=>m.id!=="home"&&normalizeText(m.name+" "+m.desc+" "+groupNameOf(m.id)).includes(normalizeText(q)));
 const moduleHtml=moduleHits.map(m=>"<article class='card search-result'><div><span class='pill'>Apartado · "+esc(groupNameOf(m.id))+"</span><b>"+moduleIcon(m)+" "+esc(m.name)+"</b><small>"+esc(m.desc)+"</small></div><button class='btn secondary' data-go='"+m.id+"'>Abrir</button></article>").join("");
 const extraCols=[["courses","courses","Formación y cursos",x=>x.title||"Curso"],["mediaItems","media","Cine, series y libros",x=>x.title||"Sin título"],["tickets","tickets","Entradas y eventos",x=>x.title||"Entrada"],["wishlist","wishlist","Lista de deseos",x=>x.title||"Deseo"],["workouts","workouts","Entrenamientos",x=>x.title||x.kind||"Entrenamiento"],["music","music","Mi música",x=>x.title||"Música"],["audiobooks","audiolibro","Audiolibro",x=>x.title||x.name||"PDF"],["attendance","attendance","Asistencia en clases",x=>x.title||x.student||"Asistencia"],["shiftSwaps","shiftSwaps","Intercambio de turnos",x=>x.title||"Cambio de turno"],["storePrices","storePrices","Precios por tienda",x=>x.product||x.title||"Producto"],["storedItems","stored","Dónde guardé…",x=>x.title||x.name||"Cosa guardada"],["packingLists","packing","Checklist de maleta",x=>x.title||"Maleta"],["homeMaintenance","house","Hogar y mantenimiento",x=>x.title||"Mantenimiento"],["conversationNotes","conversaciones","Memoria de conversaciones",x=>x.title||x.person||"Conversación"],["favorsLoans","favores","Favores y préstamos",x=>x.title||x.person||"Favor"]];
 const extraHtml=extraCols.map(([col,go,label,titleFn])=>(data[col]||[]).filter(item=>normalizeText(JSON.stringify(item)).includes(normalizeText(q))).slice(0,20).map(item=>"<article class='card search-result'><div><span class='pill'>"+esc(label)+"</span><b>"+esc(titleFn(item))+"</b><small>"+esc([item.date?dateText(item.date):"",item.category||"",item.status||""].filter(Boolean).join(" · "))+"</small></div><button class='btn secondary' data-go='"+go+"'>Abrir</button></article>").join("")).join("");
 const found=[];
 Object.entries(collections).forEach(([key,col])=>records(col).forEach(item=>{
  const hay=normalizeText(JSON.stringify(item)+(item.amount!=null?" "+money(item.amount):""));
  if(hay.includes(normalizeText(q))||hay.includes(qAlt))found.push({col,item});
 }));
 found.sort((a,b)=>(b.item.date||b.item.start||"").localeCompare(a.item.date||a.item.start||""));
 const lotteryHits=[];
 (data.lotteryChecks||[]).forEach(item=>{
  const hay=normalizeText(JSON.stringify(item));
  if(hay.includes(normalizeText(q))||hay.includes(qAlt))lotteryHits.push(item);
 });
 const tarotHits=[];
 (data.tarotReadings||[]).forEach(item=>{
  const hay=normalizeText(JSON.stringify(item));
  if(hay.includes(normalizeText(q))||hay.includes(qAlt))tarotHits.push(item);
 });
 const tarotHtml=tarotHits.slice(0,20).map(item=>"<article class='card search-result'><div><span class='pill'>Tarot</span><b>"+esc(item.spreadName||"Tarot")+"</b><small>"+esc([(item.createdAt||"").slice(0,10),item.question||"",item.cards.map(c=>c.name).join(", ")].filter(Boolean).join(" · "))+"</small></div><button class='btn secondary' data-go='tarot'>Abrir</button></article>").join("");
 const attachmentHits=(attachmentLibraryCache||[]).filter(item=>normalizeText([item.name,item.tags,item.caption,item.ocrText,attachmentLabel(item.documentId)].join(" ")).includes(normalizeText(q))).slice(0,40);
 const recordHtml=found.slice(0,60).map(r=>"<article class='card search-result'><div><span class='pill'>"+esc(names[r.col]||r.col)+"</span><b>"+esc(r.item.title||"Sin título")+"</b><small>"+esc([r.item.date?dateText(r.item.date):"",r.item.category||r.item.subject||"",r.item.frequency||"",r.item.amount!=null?money(r.item.amount):"",r.item.status||""].filter(Boolean).join(" · "))+"</small></div><button class='btn secondary' data-edit='"+esc(r.col)+":"+esc(r.item.id)+"'>Abrir</button></article>").join("");
 const attachmentHtml=attachmentHits.map(item=>"<article class='card search-result'><div><span class='pill'>Archivo adjunto</span><b>"+esc(item.name)+"</b><small>"+esc([attachmentLabel(item.documentId),item.tags||"",item.ocrText?"Texto OCR disponible":""].filter(Boolean).join(" · "))+"</small></div><button class='btn secondary' data-preview-attachment='"+esc(item.id)+"'>Abrir</button></article>").join("");
 const lotteryHtml=lotteryHits.slice(0,20).map(item=>"<article class='card search-result'><div><span class='pill'>Lotería</span><b>"+esc(item.gameName||"Lotería")+"</b><small>"+esc([item.drawDate?dateText(item.drawDate):"",item.numbersText||"",item.result||"",item.prizeText||""].filter(Boolean).join(" · "))+"</small></div><button class='btn secondary' data-go='lottery'>Abrir</button></article>").join("");
 const medHits=(data.medicines||[]).filter(item=>normalizeText(JSON.stringify(item)).includes(normalizeText(q))).slice(0,20);
 const medHtml=medHits.map(item=>"<article class='card search-result'><div><span class='pill'>Medicinas</span><b>💊 "+esc(item.title||"Medicina")+"</b><small>"+esc(medScheduleText(item))+"</small></div><button class='btn secondary' data-go='medicines'>Abrir</button></article>").join("");
 const birthdayHtml=simpleSearchHits("birthdays","birthdays","Cumpleaños",x=>BIRTHDAYS_CFG.title(x),x=>BIRTHDAYS_CFG.meta(x),q);
 const plantHtml=simpleSearchHits("plants","plants","Plantas",x=>PLANTS_CFG.title(x),x=>PLANTS_CFG.meta(x),q);
 const idDocumentsHtml=simpleSearchHits("idDocuments","idDocuments","Documentos importantes",x=>IDDOCS_CFG.title(x),x=>IDDOCS_CFG.meta(x),q);
 const warrantiesHtml=simpleSearchHits("warranties","warranties","Garantías",x=>WARRANTIES_CFG.title(x),x=>WARRANTIES_CFG.meta(x),q);
 const ideasHtml=simpleSearchHits("ideas","ideas","Ideas y proyectos",x=>IDEAS_CFG.title(x),x=>IDEAS_CFG.meta(x),q);
 const inventoryHtml=simpleSearchHits("homeItems","house","Inventario de casa",x=>"📦 "+(x.name||"Cosa"),x=>[x.room,x.category,x.location,x.has?"Lo tengo":"Falta"].filter(Boolean).join(" · "),q);
 const recHtml=simpleSearchHits("dayMemories","recuerdos","Recuerdo del día",x=>"📸 "+dateText(x.date),x=>x.note,q)
  +simpleSearchHits("countdowns","recuerdos","Cuenta atrás",x=>"🗓️ "+x.title,x=>dateText(x.date)+" · "+countdownLabel(x,today()),q)
  +(data.timeCapsules||[]).filter(c=>normalizeText(c.title).includes(normalizeText(q))).slice(0,20).map(c=>"<article class='card search-result'><div><span class='pill'>Cápsula del tiempo</span><b>⏳ "+esc(c.title)+"</b><small>Apertura: "+esc(dateText(c.openDate))+"</small></div><button class='btn secondary' data-go='recuerdos'>Abrir</button></article>").join("");
 const healthHits=(data.healthEntries||[]).filter(item=>normalizeText(JSON.stringify(item)).includes(normalizeText(q))).slice(0,20);
 const healthHtml=healthHits.map(item=>"<article class='card search-result'><div><span class='pill'>Salud</span><b>"+esc(healthEntryTitle(item))+"</b><small>"+esc([item.date?dateText(item.date):"",item.place||""].filter(Boolean).join(" · "))+"</small></div><button class='btn secondary' data-go='health'>Abrir</button></article>").join("");
 return moduleHtml||extraHtml||found.length||attachmentHits.length||lotteryHits.length||tarotHits.length||medHits.length||healthHits.length||birthdayHtml||plantHtml||idDocumentsHtml||warrantiesHtml||ideasHtml||inventoryHtml||recHtml?"<div class='search-results'>"+moduleHtml+recordHtml+extraHtml+medHtml+healthHtml+birthdayHtml+plantHtml+idDocumentsHtml+warrantiesHtml+ideasHtml+inventoryHtml+recHtml+attachmentHtml+lotteryHtml+tarotHtml+"</div>":empty("No hay coincidencias. Prueba con otra palabra.");
}
function searchPage(){return heading("Buscar en Mi Todo","Busca en cualquier apartado y en tus registros: todo se busca en este iPhone, nada sale del dispositivo. La bóveda y el interior de las cápsulas selladas no se buscan.") +searchHistoryHtml158()+"<section class='card'><label class='field'><span>Buscar en todos tus módulos</span><input class='search-input global-search' id='globalSearch' type='search' value='"+esc(searchTerm)+"' placeholder='¿Qué necesitas encontrar?' autocomplete='off'></label><div id='searchResults'>"+searchResults()+"</div></section>"}
function trashPage(){const names={tasks:"Tarea",events:"Evento",habits:"Hábito",transactions:"Movimiento",budgets:"Presupuesto",diary:"Entrada del diario",memories:"Recuerdo",shopping:"Producto",meals:"Comida",recipes:"Receta",students:"Alumno",lessons:"Clase",projects:"Proyecto",documents:"Documento",sports:"Evento deportivo",shifts:"Turno",wellbeing:"Registro de bienestar",routines:"Rutina",pantry:"Producto de despensa",evaluations:"Evaluación",dietPlans:"Dieta o pauta",conversationNotes:"Conversación apuntada",favorsLoans:"Favor o préstamo",places:"Lugar del mapa de tu vida",timeCapsules:"Nota para mi yo futuro",medicines:"Medicina",healthEntries:"Registro de salud",birthdays:"Fecha señalada",plants:"Planta",warranties:"Garantía",idDocuments:"Documento importante",ideas:"Idea o proyecto",dayMemories:"Recuerdo del día",countdowns:"Cuenta atrás",homeItems:"Cosa del inventario",homeMaintenance:"Revisión de casa"};const rows=records("trash");return heading("Papelera","Elementos eliminados de este dispositivo") +"<section class='card'><p class='muted'>Los elementos se guardan 30 días: recupéralos antes de que caduquen. Pasados 30 días se eliminan definitivamente de forma automática al abrir la app (con sus adjuntos), y el aviso se ve en pantalla. «Borrar todos los datos» también borra la papelera entera.</p>"+(rows.length?"<div class='list'>"+rows.map((r,i)=>"<article class='item'><div class='item-main'><b>"+esc(r.item?.title||"Elemento sin título")+"</b><small>"+esc(names[r.collection]||r.collection)+" · Eliminado "+esc(new Date(r.deletedAt).toLocaleDateString("es-ES"))+(trashDaysLeft158(r.deletedAt,today())===null?"":" · quedan "+Math.max(0,trashDaysLeft158(r.deletedAt,today()))+" días")+"</small></div><div class='item-controls'><button class='item-action' data-restore-trash='"+i+"'>Recuperar</button><button class='item-action' data-purge-trash='"+i+"'>Eliminar</button></div></article>").join("")+"</div><button class='btn secondary' data-action='empty-trash' style='margin-top:14px'>Vaciar papelera</button>":empty("La papelera está vacía."))+"</section>"}

function lockPrivateVault(){vaultKey=null;vaultEntries=[];vaultEditId=null;vaultRevealed.clear();pendingVaultImport=null;vaultGenPassword="";vaultQrId=null}
async function openPrivateVault(){try{const config=await MiDiaStorage.getPrivateVaultConfig();vaultConfigured=!!config?.keyEnvelope;lockPrivateVault();if(active==="modules")captureModulesDir();if(active!=="vault")vaultReturnTo=active;active="vault";nav();render()}catch(error){toast(error?.message||"No se pudo abrir la bóveda privada.")}}
function vaultPage(){
 if(pendingVaultImport){return '<section class="card private-vault-page"><div class="section-head"><div><h2>Restaurar bóveda privada</h2><p>Verificación previa de la copia cifrada</p></div><button class="btn secondary" data-vault-action="cancel-import">Cancelar</button></div><p class="muted">Introduce la contraseña de la bóveda que se utilizó para crear este archivo. Se comprobarán todas las entradas antes de sustituir el almacén actual.</p><form id="vaultImportForm" data-vault-form="import" autocomplete="off" novalidate><div class="field"><label for="vaultImportPassword">Contraseña de la bóveda</label><input id="vaultImportPassword" name="password" type="password" maxlength="256" required autocomplete="current-password"></div><div class="toolbar"><button class="btn primary" type="submit">Verificar y restaurar</button><button class="btn secondary" type="button" data-vault-action="cancel-import">Cancelar</button></div></form></section>'}
 if(!vaultKey){const setup=!vaultConfigured;return '<section class="card private-vault-page"><div class="section-head"><div><h2>🔐 Bóveda privada</h2><p>Almacenamiento separado y cifrado en este dispositivo</p></div><button class="btn secondary" data-vault-action="back">Volver</button></div><div class="vault-access"><h3>'+(setup?'Crear tu bóveda privada':'Desbloquear tu bóveda')+'</h3><p class="muted">'+(setup?'Elige una contraseña exclusiva para tus secretos. No se guarda ni puede recuperarse si la olvidas.':'Introduce la contraseña de la bóveda. No es la contraseña maestra de Mi Todo.')+'</p><form id="vaultAccessForm" data-vault-form="access" autocomplete="off" novalidate><div class="field"><label for="vaultPassword">Contraseña de la bóveda</label><input id="vaultPassword" type="password" maxlength="256" required autocomplete="'+(setup?'new-password':'current-password')+'" autocapitalize="off" spellcheck="false"></div>'+(setup?'<div class="field"><label for="vaultPasswordConfirm">Repite la contraseña</label><input id="vaultPasswordConfirm" type="password" maxlength="256" required autocomplete="new-password" autocapitalize="off" spellcheck="false"></div>':'')+'<p class="muted">Mínimo 12 caracteres. Recomendación: una frase larga y exclusiva.</p><button class="btn primary" type="submit">'+(setup?'Crear bóveda':'Desbloquear bóveda')+'</button></form><div class="toolbar"><button class="btn secondary" type="button" data-vault-action="import">Importar copia privada</button></div></div><p class="security-foot">Si olvidas esta contraseña no podremos recuperar las entradas. La bóveda no se incluye en las copias generales de Mi Todo.</p></section>'}
 const editing=vaultEditId==="new"?{}:(vaultEditId?vaultEntries.find(x=>x.id===vaultEditId):null);
 const rows=vaultEntries.length?'<div class="vault-entry-list">'+vaultEntries.map(entry=>'<article class="card vault-entry"><div class="section-head"><div><h3>'+esc(entry.title)+'</h3><p>'+esc([entry.username,entry.website].filter(Boolean).join(" · ")||"Sin usuario ni dirección")+'</p></div></div>'+(vaultRevealed.has(entry.id)?'<div class="vault-secret"><label>Secreto</label><pre>'+esc(entry.secret)+'</pre>'+(entry.notes?'<p>'+esc(entry.notes)+'</p>':'')+'</div>':'<p class="muted">Contenido secreto oculto</p>')+(vaultQrId===entry.id&&entry.kind==="wifi"?wifiQrHtml(entry):"")+'<div class="toolbar"><button class="btn secondary" data-vault-action="reveal" data-id="'+esc(entry.id)+'">'+(vaultRevealed.has(entry.id)?'Ocultar':'Mostrar secreto')+'</button><button class="btn secondary" data-vault-action="copy" data-id="'+esc(entry.id)+'">Copiar secreto</button>'+(entry.kind==="wifi"?'<button class="btn secondary" data-vault-action="wifi-qr" data-id="'+esc(entry.id)+'">📶 QR wifi</button>':"")+'<button class="btn secondary" data-vault-action="edit" data-id="'+esc(entry.id)+'">Editar</button><button class="btn secondary" data-vault-action="delete" data-id="'+esc(entry.id)+'">Eliminar</button></div></article>').join("")+'</div>':'<div class="empty"><b>Tu bóveda está vacía</b>Añade tu primer acceso o secreto. Solo se guardará cifrado.</div>';
 return '<section class="card private-vault-page"><div class="section-head"><div><h2>🔐 Bóveda privada</h2><p>'+vaultEntries.length+' '+plural(vaultEntries.length,"entrada","entradas")+' '+plural(vaultEntries.length,"cifrada","cifradas")+' · solo en este dispositivo</p></div><button class="btn secondary" data-vault-action="lock">Bloquear bóveda</button></div><div class="vault-toolbar"><button class="btn primary" data-vault-action="new">＋ Nueva entrada</button><button class="btn secondary" data-vault-action="export">Exportar copia privada</button><button class="btn secondary" data-vault-action="import">Importar copia privada</button><span class="pill">No incluida en copias generales</span></div>'+vaultExtrasHtml()+(editing?'<section class="card vault-editor"><h3>'+(vaultEditId==="new"?"Nueva entrada":"Editar entrada")+'</h3><form id="vaultEntryForm" data-vault-form="entry" autocomplete="off"><div class="form-grid"><div class="field"><label for="vaultTitle">Nombre o servicio *</label><input id="vaultTitle" name="title" maxlength="120" required value="'+esc(editing?.title||"")+'"></div><div class="field"><label for="vaultUsername">Usuario / correo</label><input id="vaultUsername" name="username" maxlength="256" autocomplete="off" value="'+esc(editing?.username||"")+'"></div><div class="field full"><label for="vaultWebsite">Web o dirección</label><input id="vaultWebsite" name="website" maxlength="512" autocomplete="off" value="'+esc(editing?.website||"")+'"></div><div class="field full"><label for="vaultSecret">Contraseña o secreto *</label><input id="vaultSecret" name="secret" type="password" maxlength="4096" required autocomplete="new-password" value="'+esc(editing?.secret||"")+'"><button class="item-action" type="button" data-vault-action="toggle-entry-secret">Mostrar / ocultar</button></div><div class="field full"><label for="vaultNotes">Notas privadas</label><textarea id="vaultNotes" name="notes" maxlength="4000">'+esc(editing?.notes||"")+'</textarea></div></div><div class="toolbar"><button class="btn primary" type="submit">Guardar cifrado</button><button class="btn secondary" type="button" data-vault-action="cancel-edit">Cancelar</button></div></form></section>':'')+rows+'<p class="security-foot">La bóveda se bloquea al bloquear o cerrar Mi Todo. La contraseña de la bóveda no se puede restablecer desde la contraseña maestra.</p></section>';
}
/* Bloqueo de la bóveda (B-03, test.103): igual que la contraseña maestra,
   el contador y el fin del bloqueo PERSISTEN en el store security de
   IndexedDB (registro "lockout-vault") para que recargar la página no los
   anule. 5 intentos fallidos -> 30 s la primera vez, 5 min al reincidir sin
   un desbloqueo correcto entre medias. La persistencia es de mejor
   esfuerzo: si el almacenamiento no ofrece estas funciones, el bloqueo
   sigue funcionando solo en memoria de sesión. */
function vaultLockoutDurationMs(){return vaultLockoutLevel>0?300000:30000}
function vaultBlockMessage(){const seconds=Math.ceil((vaultBlockedUntil-Date.now())/1000);if(seconds>=60)return "Demasiados intentos. Espera "+Math.ceil(seconds/60)+" minutos antes de volver a intentarlo.";return "Demasiados intentos. Espera "+Math.max(1,seconds)+" segundos."}
async function refreshVaultLockout(){try{if(typeof MiDiaStorage.getSecurityLockout!=="function")return;const saved=await MiDiaStorage.getSecurityLockout("vault");if(!saved)return;vaultFailedAttempts=Number.isSafeInteger(saved.attempts)&&saved.attempts>=0?Math.min(saved.attempts,5):0;vaultBlockedUntil=Number.isFinite(saved.blockedUntil)&&saved.blockedUntil>0?saved.blockedUntil:0;vaultLockoutLevel=Number.isSafeInteger(saved.level)&&saved.level>=0?saved.level:0}catch{}}
async function persistVaultLockout(){try{if(typeof MiDiaStorage.saveSecurityLockout!=="function")return;await MiDiaStorage.saveSecurityLockout("vault",{attempts:vaultFailedAttempts,blockedUntil:vaultBlockedUntil,level:vaultLockoutLevel})}catch{}}
async function noteVaultFailure(){vaultFailedAttempts++;let blocked=false;if(vaultFailedAttempts>=5){vaultFailedAttempts=0;vaultBlockedUntil=Date.now()+vaultLockoutDurationMs();vaultLockoutLevel++;blocked=true}await persistVaultLockout();return blocked}
async function clearVaultLockout(){vaultFailedAttempts=0;vaultBlockedUntil=0;vaultLockoutLevel=0;await persistVaultLockout()}
async function submitVaultAccess(form){const password=form.elements.vaultPassword.value,confirmation=form.elements.vaultPasswordConfirm?.value;await refreshVaultLockout();if(Date.now()<vaultBlockedUntil){toast(vaultBlockMessage());return}if(password.length<12){toast("Utiliza al menos 12 caracteres.");return}try{let key;if(!vaultConfigured){if(password!==confirmation){toast("Las contraseñas no coinciden.");return}key=await MiDiaCrypto.createDataKey();const keyEnvelope=await MiDiaCrypto.wrapDataKey(key,password);await MiDiaStorage.savePrivateVaultConfig({keyEnvelope,createdAt:new Date().toISOString()});vaultConfigured=true}else{const config=await MiDiaStorage.getPrivateVaultConfig();try{key=await MiDiaCrypto.unwrapDataKey(config.keyEnvelope,password)}catch(error){if(await noteVaultFailure())throw new Error(vaultBlockMessage());throw error}}const entries=await MiDiaStorage.listPrivateVaultEntries(key);vaultKey=key;vaultEntries=entries;await clearVaultLockout();vaultEditId=null;render();toast(vaultConfigured&&entries.length===0?"Bóveda desbloqueada. Añade tu primera entrada.":"Bóveda desbloqueada.")}catch(error){toast(error?.message||"No se pudo desbloquear la bóveda.")}}
async function submitVaultImport(form){const pack=pendingVaultImport,password=form.elements.password.value;if(!pack)throw new Error("No hay una copia privada seleccionada.");if(password.length<12)throw new Error("La contraseña debe tener al menos 12 caracteres.");if(pack.app!=="Mi Todo · Bóveda privada cifrada"&&pack.app!=="Mi Día 2.0 · Bóveda privada cifrada"||pack.formatVersion!==1||!pack.config?.keyEnvelope||!Array.isArray(pack.entries)||pack.entries.length>1000)throw new Error("El archivo no es una copia privada compatible.");await refreshVaultLockout();let key;try{if(Date.now()<vaultBlockedUntil)throw new Error(vaultBlockMessage());key=await MiDiaCrypto.unwrapDataKey(pack.config.keyEnvelope,password)}catch(error){if(String(error?.message||"").startsWith("Demasiados intentos"))throw error;if(await noteVaultFailure())throw new Error(vaultBlockMessage());throw error}const seen=new Set(),entries=[];for(const row of pack.entries){if(!row||typeof row.id!=="string"||!row.id||row.id==="config"||seen.has(row.id))throw new Error("La copia contiene identificadores no válidos o duplicados.");seen.add(row.id);const entry=await MiDiaCrypto.decryptJson(key,row.envelope,"private-vault-entry",row.id);if(!entry||typeof entry!=="object"||Array.isArray(entry)||entry.id!==row.id||typeof entry.title!=="string"||!entry.title.trim()||entry.title.length>120||typeof entry.username!=="string"||entry.username.length>256||typeof entry.website!=="string"||entry.website.length>512||typeof entry.secret!=="string"||entry.secret.length>4096||typeof entry.notes!=="string"||entry.notes.length>4000)throw new Error("Una entrada de la copia privada no ha superado la verificación.");entries.push(entry)}if(vaultConfigured&&!(await confirmDialog("La bóveda actual se sustituirá por la copia seleccionada. Esta operación no se puede deshacer. ¿Has guardado una copia de la bóveda actual si la necesitas?","Sustituir la bóveda actual","Sí, sustituir")))return;await MiDiaStorage.replacePrivateVaultSnapshot(key,pack.config,pack.entries);vaultConfigured=true;vaultKey=key;vaultEntries=entries.sort((x,y)=>x.title.localeCompare(y.title,"es"));await clearVaultLockout();vaultRevealed.clear();pendingVaultImport=null;vaultEditId=null;render();toast("Bóveda privada restaurada y verificada.")}
async function exportPrivateVault(){if(!vaultKey)throw new Error("Desbloquea primero la bóveda.");const snapshot=await MiDiaStorage.getPrivateVaultSnapshot();const pack={app:"Mi Todo · Bóveda privada cifrada",formatVersion:1,exportedAt:new Date().toISOString(),config:snapshot.config,entries:snapshot.entries};downloadBackupPack(pack,"mi-todo-boveda-privada-"+today()+".json");toast("Copia privada cifrada preparada. Guárdala en Archivos; necesitarás la contraseña de la bóveda para restaurarla.")}
async function submitVaultEntry(form){if(!vaultKey)throw new Error("La bóveda está bloqueada.");const fd=new FormData(form),id=(vaultEditId&&vaultEditId!=="new")?vaultEditId:(crypto.randomUUID?crypto.randomUUID():MiDiaCrypto.toBase64(MiDiaCrypto.randomBytes(16)));const previousEntry=(vaultEditId&&vaultEditId!=="new")?vaultEntries.find(x=>x.id===vaultEditId):null;const entry={...(previousEntry||{}),id,title:String(fd.get("title")||"").trim(),username:String(fd.get("username")||""),website:String(fd.get("website")||""),secret:String(fd.get("secret")||""),notes:String(fd.get("notes")||""),updatedAt:new Date().toISOString()};if(!entry.title||!entry.secret){toast("El nombre y el secreto son obligatorios.");return}await MiDiaStorage.savePrivateVaultEntry(vaultKey,entry);vaultEntries=await MiDiaStorage.listPrivateVaultEntries(vaultKey);vaultEditId=null;vaultRevealed.delete(id);render();toast("Entrada guardada cifrada en la bóveda.")}

function clearVoiceAudio(){try{voiceAudio?.pause()}catch{}voiceAudio=null;if(voiceAudioUrl){URL.revokeObjectURL(voiceAudioUrl);voiceAudioUrl=null}}
function discardVoiceRecording(){const state=voiceRecorder;if(!state)return;state.discard=true;try{state.recorder.stop()}catch{}state.stream?.getTracks?.().forEach(track=>track.stop());voiceRecorder=null;registerActivity()}
/* Detiene la grabación sin marcarla como descartada: onstop guardará el
   audio parcial como nota de voz cifrada. Se usa al bloquear la sesión
   (clearPrivateViews), donde el descarte silencioso perdía la nota. */
function stopVoiceRecordingForLock(){const state=voiceRecorder;if(!state)return;try{state.recorder.stop()}catch{}state.stream?.getTracks?.().forEach(track=>track.stop());voiceRecorder=null;registerActivity()}
async function toggleVoiceRecording(){
 if(voiceRecorder){try{voiceRecorder.recorder.stop()}catch(error){discardVoiceRecording();toast("No se pudo detener la grabación.")}return}
 const Recorder=window.MediaRecorder;if(!navigator.mediaDevices?.getUserMedia||!Recorder){toast("Este navegador no permite grabar audio desde la aplicación. Puedes adjuntar un audio ya grabado.");return}
 const sessionKey=dataKey,recordingTitle=(document.getElementById("voiceNoteTitle")?.value||"").trim();let stream;
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true});
  if(active!=="diary"||!sessionKey||dataKey!==sessionKey){stream.getTracks().forEach(track=>track.stop());return}
  const candidates=["audio/mp4","audio/webm;codecs=opus","audio/webm","audio/ogg;codecs=opus"],mimeType=candidates.find(type=>Recorder.isTypeSupported?.(type))||"",recorder=new Recorder(stream,mimeType?{mimeType}:undefined);
  const state={recorder,stream,chunks:[],startedAt:Date.now(),title:recordingTitle,discard:false};voiceRecorder=state;
  recorder.ondataavailable=event=>{if(event.data?.size)state.chunks.push(event.data)};
  recorder.onerror=()=>{state.discard=true;try{recorder.stop()}catch{}stream.getTracks().forEach(track=>track.stop());voiceRecorder=null;toast("Se ha producido un error durante la grabación.")};
  recorder.onstop=async()=>{
   stream.getTracks().forEach(track=>track.stop());
   registerActivity();
   if(state.discard||dataKey!==sessionKey){if(voiceRecorder===state)voiceRecorder=null;return}
   const blob=new Blob(state.chunks,{type:recorder.mimeType||"audio/mp4"});
   if(blob.size>25*1024*1024){voiceRecorder=null;render();toast("La nota supera el límite de 25 MB. Graba un fragmento más corto.");return}
   if(!blob.size){voiceRecorder=null;render();toast("La grabación está vacía.");return}
   const id=crypto.randomUUID?crypto.randomUUID():MiDiaCrypto.toBase64(MiDiaCrypto.randomBytes(16)),attachmentId=crypto.randomUUID?crypto.randomUUID():MiDiaCrypto.toBase64(MiDiaCrypto.randomBytes(16)),ext=blob.type.includes("mp4")?"m4a":blob.type.includes("ogg")?"ogg":"webm",title=state.title||"Nota de voz "+dateText(today()),file=new File([blob],title.replace(/[\\/:*?"<>|]/g,"_")+"."+ext,{type:blob.type}),note={id,title,attachmentId,createdAt:new Date().toISOString(),duration:Math.max(1,Math.round((Date.now()-state.startedAt)/1000)),type:blob.type};
   try{await MiDiaStorage.saveEncryptedAttachment(dataKey,id,file,{id:attachmentId});data.voiceNotes.unshift(note);if(!await save()){data.voiceNotes=data.voiceNotes.filter(x=>x.id!==id);await MiDiaStorage.deleteEncryptedAttachment(attachmentId);throw new Error("No se pudo guardar la nota cifrada.")}if(voiceRecorder===state)voiceRecorder=null;render();toast("Nota de voz guardada cifrada.")}catch(error){if(voiceRecorder===state)voiceRecorder=null;render();toast(error?.message||"No se pudo guardar la nota de voz.")}
  };
  recorder.start();registerActivity();render();toast("Grabación iniciada. Pulsa detener cuando termines.")
 }catch(error){stream?.getTracks?.().forEach(track=>track.stop());voiceRecorder=null;toast(error?.message||"No se pudo acceder al micrófono.")}
}
async function playVoiceNote(id){try{clearVoiceAudio();const note=(data.voiceNotes||[]).find(x=>x.id===id);if(!note)throw new Error("No se encuentra la nota de voz.");const item=await MiDiaStorage.getEncryptedAttachment(dataKey,note.attachmentId);if(!item?.blob)throw new Error("No se encuentra el audio cifrado.");voiceAudioUrl=URL.createObjectURL(item.blob);voiceAudio=new Audio(voiceAudioUrl);voiceAudio.onended=clearVoiceAudio;voiceAudio.onerror=()=>{clearVoiceAudio();toast("No se pudo reproducir el audio.")};await voiceAudio.play()}catch(error){clearVoiceAudio();toast(error?.message||"No se pudo reproducir la nota.")}}
async function deleteVoiceNote(id){const note=(data.voiceNotes||[]).find(x=>x.id===id);if(!note)return;if(!(await confirmDialog("¿Eliminar definitivamente esta nota de voz?","Eliminar nota de voz")))return;const previous=data.voiceNotes;data.voiceNotes=previous.filter(x=>x.id!==id);if(!await save()){data.voiceNotes=previous;toast("No se pudo eliminar la nota.");return}let outcome;try{await MiDiaStorage.deleteEncryptedAttachment(note.attachmentId);outcome=globalThis.MiDiaDiary96?globalThis.MiDiaDiary96.voiceNoteDeleteOutcome(note,true):{keepNote:false,toast:"Nota de voz eliminada."}}catch(error){console.error("Limpieza de audio:",error);outcome=globalThis.MiDiaDiary96?globalThis.MiDiaDiary96.voiceNoteDeleteOutcome(note,false,error):{keepNote:true,toast:"No se pudo borrar el audio; la nota se conserva para que puedas reintentarlo."}}if(outcome.keepNote){data.voiceNotes=previous;await save()}clearVoiceAudio();render();toast(outcome.toast)}
function formatStorageBytes(value){
 if(!Number.isFinite(value)||value<0)return "No disponible";
 const units=["B","KB","MB","GB","TB"];let size=value,index=0;
 while(size>=1024&&index<units.length-1){size/=1024;index++}
 return size.toLocaleString("es-ES",{maximumFractionDigits:index?1:0})+" "+units[index];
}
function storageQuotaWarningText(status){if(!status||!status.supported)return"";const usage=Number(status.usage),quota=Number(status.quota),available=Number(status.available);const pct=quota>0&&Number.isFinite(usage)?usage/quota*100:null;if((pct!==null&&pct>=95)||(Number.isFinite(available)&&available<50*1024*1024))return" ⚠ Almacenamiento casi lleno: libera espacio o guarda una copia en Archivos cuanto antes; si se llena, los cambios no se podrán guardar.";if((pct!==null&&pct>=80)||(Number.isFinite(available)&&available<200*1024*1024))return" ⚠ El almacenamiento se está llenando: conviene guardar una copia en Archivos y revisar adjuntos grandes.";return""}
let storageQuotaChecked=false;
async function checkStorageQuotaAlert(){if(storageQuotaChecked)return;storageQuotaChecked=true;try{const status=await MiDiaStorage.getStorageStatus();const text=storageQuotaWarningText(status);const node=document.getElementById("storageQuotaAlert");if(node&&text)node.innerHTML='<section class="card expiry-alert"><h3>⚠ Almacenamiento</h3><p>'+esc(text.trim())+'</p><div class="toolbar"><button class="btn secondary" data-go="settings">Ver en Ajustes</button></div></section>'}catch(_){}}
async function updateStorageStatus(){
 const node=document.getElementById("storageStatus");if(!node)return;
 node.textContent="Consultando el almacenamiento de este navegador…";
 try{
  const status=await MiDiaStorage.getStorageStatus();
  if(!node.isConnected)return;
  if(!status.supported){node.textContent="Este navegador no ofrece información de cuota. Tus datos siguen guardándose en IndexedDB cifrada.";return}
  const usage=status.usage===null?"Uso no disponible":formatStorageBytes(status.usage);
  const quota=status.quota===null?"Cuota no disponible":formatStorageBytes(status.quota);
  const available=status.available===null?"Espacio libre no disponible":formatStorageBytes(status.available);
  const persistence=status.persisted===true?"Almacenamiento persistente concedido":status.persisted===false?"Almacenamiento persistente no concedido":"Persistencia no informada por el navegador";
  node.textContent=usage+" utilizados · "+quota+" de cuota estimada · "+available+" disponibles. "+persistence+"."+storageQuotaWarningText(status);
 }catch(error){node.textContent="No se pudo consultar la cuota del navegador. La aplicación seguirá usando el almacenamiento local disponible."}
}
function iphoneChecklistCard(){const done=data.settings.iphoneChecklist||{};const items=[["backup","Copia cifrada creada y guardada en Archivos (fuera de la app)"],["restore-test","He comprobado que la copia se puede restaurar (o sé la contraseña de la copia)"],["vault","Bóveda exportada aparte: la Bóveda NO va dentro de la copia general"],["master","Recuerdo mi contraseña maestra (sin ella no hay recuperación)"],["new-phone","En el iPhone nuevo: abrir la app, crear la protección y restaurar la copia"],["vault-import","Importar la Bóveda en el iPhone nuevo y reconfigurar el PIN rápido"]];const pending=items.filter(([k])=>!done[k]).length;return '<section class="card"><h3>📱 Lista para cambiar de iPhone</h3><p class="muted">Marca cada paso cuando lo tengas hecho. '+(pending?("Te quedan "+pending+" "+plural(pending,"paso","pasos")+"."):"Todo listo para el cambio.")+'</p><div class="iphone-checklist">'+items.map(([k,label])=>'<label class="iphone-check-item"><input type="checkbox" data-iphone-check="'+k+'" '+(done[k]?"checked":"")+'><span>'+esc(label)+'</span></label>').join("")+'</div></section>'}
function settingsPage(){
 const moduleOrder=getModuleOrder();
 const moduleOrderPanel='<section class="card"><h3>Ordenar módulos y accesos</h3><p class="muted">Personaliza el orden de los apartados en el menú lateral y en la cuadrícula de Inicio. Los accesos de la barra inferior se eligen en el panel «Accesos de la barra inferior» de esta misma página.</p><div class="home-widget-order-list">'+moduleOrder.map((m,index)=>'<div class="home-widget-order-row"><span>'+esc(m.name)+'</span><div><button class="item-action" data-module-move="'+m.id+':up" '+(index===0?"disabled":"")+' aria-label="Mover '+esc(m.name)+' arriba">↑</button><button class="item-action" data-module-move="'+m.id+':down" '+(index===moduleOrder.length-1?"disabled":"")+' aria-label="Mover '+esc(m.name)+' abajo">↓</button></div></div>').join("")+'</div><button class="btn secondary" data-action="reset-module-order">Restablecer orden original</button></section>';
 const storedNav=Array.isArray(data.settings.bottomNav)?data.settings.bottomNav.filter((id,index)=>modules.some(m=>m.id===id)&&data.settings.bottomNav.indexOf(id)===index):[];
 const checkedNav=storedNav.length?storedNav:DEFAULT_BOTTOM_NAV;
 const bottomNavPanel='<section class="card bottom-nav-picker"><h3>Accesos de la barra inferior</h3><p class="muted">Elige hasta 4 accesos para la barra inferior. «Módulos» siempre está fijo y no se puede elegir.</p><p class="pin-status"><b id="bottomNavCount">'+checkedNav.length+' de 4 elegidos</b></p><div class="bottom-nav-options">'+modules.map(m=>'<label class="bottom-nav-option"><input type="checkbox" data-bottom-nav="'+m.id+'" '+(checkedNav.includes(m.id)?"checked":"")+'><span aria-hidden="true">'+moduleIcon(m)+'</span><span>'+esc(m.name)+'</span></label>').join("")+'</div><div class="toolbar"><button class="btn secondary" data-action="reset-bottom-nav">Restablecer accesos</button></div></section>';
 const textSizePanel=styleSettingsPanel();
 const pinReady=MiDiaSecurity.hasQuickPin(),timeout=Number(data.settings.lockTimeoutMinutes??5),backupDays=effectiveBackupReminderDays(data.settings.backupReminderDays),lastBackup=data.settings.lastBackupAt?new Date(data.settings.lastBackupAt):null,elapsed=lastBackup&&!Number.isNaN(lastBackup.getTime())?Math.max(0,Math.floor((Date.now()-lastBackup.getTime())/86400000)):null,backupDue=backupDays>0&&(elapsed===null||elapsed>=backupDays),backupStatus=elapsed===null?"Todavía no has confirmado ninguna copia.":("Última copia confirmada: "+dateText(data.settings.lastBackupAt.slice(0,10))+" · hace "+elapsed+" "+plural(elapsed,"día","días")+".");
 return heading("Ajustes y copias","Protege y recupera la información de esta instalación")+moduleOrderPanel+bottomNavPanel+textSizePanel+funciones158Panel()+'<section class="card"><h3>Versión de la app</h3><p class="muted">Versión instalada en este dispositivo: '+esc(APP_BUILD)+'. Si hay una más reciente, la app te avisará al abrirla.</p><div class="toolbar"><button class="btn secondary" data-action="check-update">Comprobar actualización</button><button class="btn secondary" data-action="show-release-notes">Ver novedades de esta versión</button></div></section>'+
 '<div class="content-grid">'+
 '<section class="card"><h3>Copias de seguridad cifradas</h3><p class="muted">La copia incluye tus datos y archivos adjuntos. Se cifra con una contraseña que tendrás que recordar para restaurarla. No se envía a ningún servidor.</p><div class="toolbar"><button class="btn primary" data-action="backup">Crear copia cifrada</button><button class="btn secondary" data-action="restore">Restaurar copia</button><button class="btn secondary" data-action="print-report">Imprimir / Guardar PDF</button></div><small class="muted">Cada copia admite hasta 40 MB de archivos adjuntos para proteger la memoria del iPhone. Si tu biblioteca de Audiolibro supera ese tamaño, la copia se crea igualmente con todos tus datos y los adjuntos que quepan, declarando dentro del archivo qué PDF quedan fuera; nunca muere por la biblioteca. La restauración comprueba el espacio disponible antes de sustituir datos.</small></section>'+
 iphoneChecklistCard()+'<div id="autoSnapshotsRoot"></div><section class="card"><h3>Recordatorio de copias manuales</h3><p class="muted">Mi Todo guarda instantáneas cifradas automáticas dentro de la propia app (abajo puedes verlas y compartirlas a Archivos con un toque). La copia cifrada manual sigue siendo la que te protege si pierdes el móvil: te avisará dentro de la aplicación cuando toque crearla y guardarla.</p><p class="pin-status"><b>'+(backupDue?'Conviene crear una copia ahora':backupStatus)+'</b></p><div class="field"><label for="backupReminderDays">Recordarme cada</label><select id="backupReminderDays"><option value="0" '+(backupDays===0?'selected':'')+'>No mostrar recordatorio</option><option value="7" '+(backupDays===7?'selected':'')+'>7 días</option><option value="14" '+(backupDays===14?'selected':'')+'>14 días</option><option value="30" '+(backupDays===30?'selected':'')+'>30 días</option><option value="60" '+(backupDays===60?'selected':'')+'>60 días</option><option value="90" '+(backupDays===90?'selected':'')+'>90 días</option></select></div><div class="toolbar"><button class="btn secondary" data-action="save-backup-reminder">Guardar recordatorio</button></div><small class="muted">La fecha solo se actualiza cuando confirmas que has comprobado que el archivo descargado está guardado en Archivos.</small><p class="muted">Aparte, Inicio avisa si pasan más de 7 días sin compartir una instantánea a Archivos (aviso descartable, distinto de este recordatorio de copia manual). '+(data.settings.lastSnapshotSharedAt?'Última instantánea compartida: '+esc(dateText(String(data.settings.lastSnapshotSharedAt).slice(0,10)))+'.':'Todavía no consta ninguna instantánea compartida a Archivos.')+' iOS no permite saber si en la hoja de compartir elegiste Archivos: se registra la compartición completada.</p></section>'+
 '<section class="card"><h3>PIN rápido y bloqueo automático</h3><p class="muted">El PIN permite volver a la app tras un bloqueo por inactividad mientras la clave de esta sesión siga en memoria. No sustituye a la contraseña maestra.</p><p class="pin-status"><b>'+(pinReady?"PIN configurado en esta sesión":"PIN no configurado en esta sesión")+'</b></p>'+
 '<div class="form-grid"><div class="field"><label for="quickPinNew">Nuevo PIN (4–6 cifras)</label><input id="quickPinNew" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••"></div><div class="field"><label for="quickPinConfirm">Repite el PIN</label><input id="quickPinConfirm" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••"></div></div>'+
 '<div class="toolbar"><button class="btn primary" data-action="save-pin">Guardar PIN</button><button class="btn secondary" data-action="clear-pin" '+(pinReady?"":"disabled")+'>Quitar PIN</button></div>'+
 '<div class="field" style="margin-top:16px"><label for="lockTimeout">Bloqueo por inactividad</label><select id="lockTimeout"><option value="0" '+(timeout===0?"selected":"")+'>Desactivado</option><option value="1" '+(timeout===1?"selected":"")+'>1 minuto</option><option value="5" '+(timeout===5?"selected":"")+'>5 minutos</option><option value="10" '+(timeout===10?"selected":"")+'>10 minutos</option><option value="15" '+(timeout===15?"selected":"")+'>15 minutos</option></select></div>'+
 '<div class="toolbar"><button class="btn secondary" data-action="save-lock-timeout">Guardar tiempo</button><small class="muted">El cambio se aplica al pulsar «Guardar tiempo».</small><button class="btn secondary" data-action="lock-now">Bloquear ahora</button></div>'+
 '<small class="muted">El PIN y su verificador solo viven en memoria: tendrás que configurarlo de nuevo después de cerrar o recargar la app. Si la sesión se pierde, se exige la contraseña maestra.</small></section>'+
 '<section class="card"><h3>Almacenamiento de este dispositivo</h3><p class="muted">Consulta la cuota que comunica Safari y solicita almacenamiento persistente cuando el navegador lo permita. Esto reduce el riesgo de que el sistema elimine datos locales por presión de espacio, pero no sustituye a las copias cifradas.</p><p id="storageStatus" class="pin-status" aria-live="polite">Pulsa «Comprobar almacenamiento» para consultar el espacio disponible.</p><div class="toolbar"><button class="btn secondary" data-action="refresh-storage">Comprobar almacenamiento</button><button class="btn secondary" data-action="request-storage-persistence">Solicitar persistencia</button></div></section><section class="card"><h3>Privacidad y seguridad</h3><p class="muted">Tus datos principales, adjuntos, Bóveda y Audiolibro se guardan cifrados en este dispositivo. Mi Todo no tiene cuentas, analítica, publicidad ni rastreo, y nunca envía tu agenda, gastos, diario, clases, salud, medicinas, bóveda, adjuntos ni documentos a ningún servidor. El PIN rápido no cifra datos: solo bloquea la pantalla de esta sesión.</p><p class="muted">Como en cualquier página web, cada servicio consultado ve tu dirección IP y datos técnicos de tu navegador, y puede guardarlos según su propia política, que Mi Todo no controla. La app se descarga de GitHub Pages, que también sirve la comprobación de versión nueva.</p><p class="muted"><b>Consultas automáticas.</b> Al abrir Inicio, si el widget del tiempo está activo y la previsión guardada tiene más de 6 horas, se piden tus coordenadas redondeadas a 2 decimales (aprox. 1 km) a Open-Meteo, tras el permiso de ubicación; si elegiste localidad manual, se envía ese nombre a su buscador de localidades. Las noticias se descargan de un archivo público en GitHub (raw.githubusercontent.com); si no sirve, se piden los RSS de los periódicos a través de los proxies públicos proxy.cors.dev y AllOrigins, que ven tu IP y la dirección pública del RSS (con consultas fijas de Málaga, Andalucía y España), sin datos tuyos. Una vez por sesión, al abrir Inicio, se recomprueban solos tus números de lotería guardados (ver Lotería). Las imágenes de titulares se cargan desde los servidores de cada medio, que ven tu IP al servirlas.</p><p class="muted"><b>Lotería.</b> A Loterias API (api.loteriasapi.com) solo viaja el juego consultado y, en Lotería Nacional, Navidad y El Niño, el número de tu décimo con la fecha del sorteo, para calcular el premio; eso incluye la recomprobación automática al abrir Inicio. En el resto de juegos tus números no salen: se comparan en tu dispositivo con la combinación ganadora descargada. La serie, la fracción, si es compartido, el importe jugado y el lugar de compra nunca se envían.</p><p class="muted"><b>Deportes, TV, gasolineras y moneda (al abrir esos módulos).</b> Deportes consulta a ESPN la competición y el mes, clasificaciones y goleadores; a TheSportsDB la fecha, deporte y liga; y a OpenF1 el año; tus favoritos y búsquedas no se envían. Las noticias deportivas usan el mismo archivo de GitHub y, si falla, los proxies con los RSS de los medios. Los escudos e imágenes se cargan de sus servidores, que ven tu IP. La cartelera de TV descarga la guía pública de EPGshare a través de los proxies y, de respaldo, de GitHub. Gasolineras descarga el listado completo de precios en este orden: primero el Ministerio (MITERD) directo; si no responde, el mismo listado oficial republicado dos veces al día por preciosgasolina.es (Gasolina hoy, CC BY 4.0, declarado en pantalla con su fecha), directo o a través del proxy proxy.cors.dev; después los proxies al Ministerio y, como último recurso, el dominio antiguo del Ministerio. Filtra por cercanía en tu dispositivo: tu ubicación no se envía a ninguna fuente ni a ningún proxy. La última tabla de precios y tu última ubicación se conservan solo en memoria mientras la app está abierta; al cerrarla se olvidan; al abrir el módulo se te pide permiso de ubicación, y si buscas por localidad, ese nombre se envía al buscador de Open-Meteo. Se refresca cada 30 minutos con el módulo abierto. El conversor pide los tipos desde el euro a exchangerate-api.com y, de respaldo, a frankfurter.app y open.er-api.com; el importe y las monedas que eliges no se envían, la conversión es local.</p><p class="muted"><b>Lugares.</b> Al abrir el formulario de un lugar nuevo, Mi Todo pide tu ubicación y envía tus coordenadas redondeadas a 5 decimales (aprox. 1 m) a Nominatim (OpenStreetMap) para rellenar el nombre y la dirección; también al pulsar «Usar mi ubicación» en ese formulario para reintentarlo. Al pulsar «Buscar coordenadas por nombre» se envía el nombre o dirección que escribas. Editando un lugar no se consulta tu GPS automáticamente. Las coordenadas guardadas quedan cifradas en este dispositivo y nada se guarda hasta que pulsas Guardar.</p><p class="muted"><b>Enlaces que abres tú.</b> Nada de esto ocurre sin tu pulsación: WhatsApp se abre con el texto que revisas en el enlace wa.me; «Cómo llegar» de gasolineras abre Google Maps con las coordenadas de la gasolinera destino (no las tuyas en el enlace); los mapas de lugares abren Apple Maps con las coordenadas del lugar guardado; y los enlaces a noticias, dónde ver un partido, SELAE, BOJA o la CEE abren esos sitios, que verán tu IP.</p><p class="muted"><b>Voz.</b> El dictado del Asesor usa el reconocimiento de voz del navegador, que puede enviar el audio a sus servidores. La lectura en voz alta (Asesor, titulares, Audiolibro) usa la voz del sistema: en el iPhone normalmente es local, pero depende del navegador y de la voz elegida, porque algunos ofrecen voces de red. Al bloquear Mi Todo, la lectura se detiene.</p><p class="muted"><b>Guardado sin cifrar en este dispositivo:</b> los tipos de cambio, las mejores puntuaciones, la partida de la palabra diaria, la posición de escucha de cada tema de oposiciones (tema, apartado, fragmento, velocidad y voz elegida) y los contadores técnicos de reintento de noticias (solo marcas de tiempo y número de fallos). Tu repaso de oposiciones se guarda cifrado con tu clave. El repaso, las mejores puntuaciones y la palabra diaria viven solo en este dispositivo y no entran en la copia cifrada ni en las instantáneas: al cambiar de iPhone empezarán de cero. Sin cifrar quedan solo metadatos técnicos sin contenido (tamaños y huellas de archivos, fechas y contadores de bloqueo). Compartir o exportar en claro (.ics, CSV, PDF, adjuntos, resumen del día) solo ocurre cuando lo pides y la app te avisa antes; las copias de seguridad van cifradas.</p><span class="pill">Almacenamiento cifrado local</span></section><section class="card"><h3>Borrar todos los datos</h3><p class="muted">Derecho de supresión: elimina de este dispositivo todos tus registros, la papelera, los archivos adjuntos, las notas de voz, los datos de salud importados y la bóveda privada. También se elimina la contraseña maestra: al recargar, la app pedirá crear una nueva. Esta acción no se puede deshacer. Haz antes una copia cifrada si quieres conservar algo.</p><div class="toolbar"><button class="btn secondary" data-action="backup">Crear copia cifrada antes</button><button class="btn secondary" data-action="trash">Ver papelera</button><button class="btn primary" data-action="wipe-all-data">Borrar todos los datos</button></div></section><section class="card"><h3>Recordatorios en este dispositivo</h3><p class="muted">Añade fecha y hora de aviso al crear una tarea o evento. Si das permiso, Mi Todo mostrará notificaciones mientras la aplicación esté activa. En iPhone, una PWA sin servidor no puede garantizar avisos programados cuando está cerrada o suspendida.</p><span class="pill">Permiso de notificaciones</span><div class="toolbar"><button class="btn primary" data-action="enable-reminders">Activar / revisar permiso</button><button class="btn secondary" data-go="calendar">Llevar a Apple Calendar</button></div><label class="home-widget-option" style="margin-top:12px"><input type="checkbox" id="hideNotificationContent" '+(data.settings.hideNotificationContent===false?'':'checked')+'><span><b>Ocultar el contenido en las notificaciones</b><br><small class="muted">Activado por defecto: en la pantalla bloqueada solo se verá un aviso genérico, sin títulos personales. Desactívalo solo si quieres ver el título del recordatorio fuera de la app.</small></span></label><label class="home-widget-option" style="margin-top:12px"><input type="checkbox" id="plainExportWarning" '+(data.settings.plainExportWarningDismissed?'':'checked')+'><span><b>Avisar antes de exportar en claro (.ics, CSV, PDF)</b><br><small class="muted">Esos archivos no van cifrados: quien los tenga podrá leerlos. Puedes desactivar el aviso aquí o en el propio diálogo.</small></span></label></section></div>';
}
let attachmentObjectUrls=[];
let attachmentLibraryCache=[];
let lazyAttachmentObserver=null;
const lazyAttachmentStores=new WeakMap();
let attachmentLoadGeneration=0;
let galleryVisibleCount=60;
function clearAttachmentObjectUrls(){
 if(lazyAttachmentObserver){lazyAttachmentObserver.disconnect();lazyAttachmentObserver=null}
 attachmentObjectUrls.forEach(url=>URL.revokeObjectURL(url));attachmentObjectUrls=[];
}
async function loadLazyAttachmentImage(img,urlStore=attachmentObjectUrls){
 if(!img?.isConnected||img.dataset.loaded==="true")return;
 const id=img.dataset.lazyAttachment;
 try{
  const item=await MiDiaStorage.getEncryptedAttachment(dataKey,id);
  if(!img.isConnected||!item?.blob||!item.type?.startsWith("image/"))return;
  const url=URL.createObjectURL(item.blob);urlStore.push(url);
  img.src=url;img.dataset.loaded="true";lazyAttachmentStores.delete(img);
 }catch(error){if(img.isConnected){img.alt="No se pudo cargar la fotografía";img.dataset.loaded="error"}}
}
function hydrateLazyAttachmentImages(root,urlStore=attachmentObjectUrls){
 const images=[...(root?.querySelectorAll?.("img[data-lazy-attachment]")||[])];
 if(!images.length)return;
 if("IntersectionObserver" in window){
  if(!lazyAttachmentObserver)lazyAttachmentObserver=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){lazyAttachmentObserver.unobserve(entry.target);loadLazyAttachmentImage(entry.target,lazyAttachmentStores.get(entry.target)||attachmentObjectUrls)}
  },{root:null,rootMargin:"240px"});
  images.forEach(img=>{lazyAttachmentStores.set(img,urlStore);lazyAttachmentObserver.observe(img)});
 }else images.forEach(img=>loadLazyAttachmentImage(img,urlStore));
}
/* Vista previa de PDF en la tarjeta del viaje (fuera del viaje en sí).
   Rendimiento y privacidad: la lista solo usa los metadatos ligeros que
   ya devuelve listAllEncryptedAttachments (índice de db.js, sin leer
   ningún adjunto entero). La miniatura de un PDF se genera perezosamente
   solo cuando su tarjeta entra en pantalla (IntersectionObserver, como
   las fotos de la galería), de una en una (cola serial) y leyendo solo
   ese adjunto concreto; el resultado (o su error) queda en una caché en
   memoria con límite para no regenerarlo en cada render. Nada se guarda
   en disco ni se envía a servidores: se pinta la primera página con el
   PDF.js empaquetado (vendor/pdfjs, el mismo de Audiolibro). Al bloquear
   la app la caché se vacía y lo que estuviera generándose se descarta. */
let tripPdfPreviewCache=null;
let tripPdfPreviewInFlight=new Map();
let tripPdfPreviewObserver=null;
let tripPdfPreviewQueue=Promise.resolve();
let tripPdfPreviewGeneration=0;
function tripPdfCache(){
 if(!tripPdfPreviewCache&&window.MiDiaTrips96?.createPdfPreviewCache)tripPdfPreviewCache=window.MiDiaTrips96.createPdfPreviewCache();
 return tripPdfPreviewCache;
}
function clearTripPdfPreviews(){
 tripPdfPreviewGeneration++;
 if(tripPdfPreviewObserver){tripPdfPreviewObserver.disconnect();tripPdfPreviewObserver=null}
 tripPdfPreviewInFlight.clear();
 if(tripPdfPreviewCache)tripPdfPreviewCache.clear();
}
function tripPdfPreviewsUnavailable(message){
 for(const slot of document.querySelectorAll("[data-trip-pdf-previews]")){
  slot.innerHTML='<p class="muted trip-pdf-error-note" role="status">'+esc(message)+'</p>';
 }
}
function updateTripPdfPreviewButton(button,meta,state){
 if(!button?.isConnected||!state)return;
 button.dataset.tripPdfState=state.status;
 button.classList.toggle("is-error",state.status==="error"||state.status==="too-large");
 const thumb=button.querySelector(".trip-pdf-thumb");
 if(thumb){
  if(state.status==="ready"&&typeof state.dataUrl==="string"&&state.dataUrl.startsWith("data:image/")){
   const img=document.createElement("img");
   img.src=state.dataUrl;
   img.alt="Primera página de "+(meta.name||"documento.pdf");
   thumb.replaceChildren(img);
  }else{
   const span=document.createElement("span");
   span.className="trip-pdf-status"+(state.status==="loading"?"":" trip-pdf-status-error");
   span.setAttribute("role","status");
   span.textContent=state.message||"Generando vista previa…";
   thumb.replaceChildren(span);
  }
 }
 const metaEl=button.querySelector(".trip-pdf-meta");
 if(metaEl&&state.status==="ready")metaEl.textContent=metaEl.textContent.replace("Toca para abrir el adjunto","Toca para abrirlo entero");
}
async function generateTripPdfThumbnail(meta){
 const trips=window.MiDiaTrips96;
 const initial=trips.pdfPreviewInitialState(meta);
 if(initial.status!=="loading")return initial;
 if(!window.pdfjsLib||typeof window.pdfjsLib.getDocument!=="function")throw new Error("El lector PDF local no está disponible en esta instalación.");
 const item=await MiDiaStorage.getEncryptedAttachment(dataKey,meta.id);
 if(!item?.blob)throw new Error("No se encontró el archivo adjunto de este PDF.");
 if(item.blob.size>trips.PDF_PREVIEW_MAX_BYTES)return trips.pdfPreviewInitialState({...meta,size:item.blob.size});
 const bytes=new Uint8Array(await item.blob.arrayBuffer());
 const head=String.fromCharCode(...bytes.slice(0,5));
 if(head!=="%PDF-"){const invalid=new Error("invalid pdf");invalid.name="InvalidPDFException";throw invalid}
 if(window.pdfjsLib.GlobalWorkerOptions)window.pdfjsLib.GlobalWorkerOptions.workerSrc=new URL("./vendor/pdfjs/pdf.worker.min.js",document.baseURI).href;
 const task=window.pdfjsLib.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true});
 let doc=null,page=null,canvas=null;
 try{
  doc=await task.promise;
  if(!Number.isInteger(doc.numPages)||doc.numPages<1)throw new Error("El PDF no contiene páginas legibles.");
  page=await doc.getPage(1);
  const base=page.getViewport({scale:1});
  const dims=trips.pdfThumbnailScale(base.width,base.height);
  if(!dims)throw new Error("No se pudo medir la primera página de este PDF.");
  const viewport=page.getViewport({scale:dims.scale});
  canvas=document.createElement("canvas");
  canvas.width=dims.width;canvas.height=dims.height;
  const context=canvas.getContext("2d");
  if(!context)throw new Error("No se pudo preparar la vista previa en este navegador.");
  context.fillStyle="#ffffff";
  context.fillRect(0,0,dims.width,dims.height);
  await page.render({canvasContext:context,viewport}).promise;
  const dataUrl=canvas.toDataURL("image/jpeg",0.82);
  if(!dataUrl.startsWith("data:image/jpeg"))throw new Error("No se pudo convertir la vista previa en imagen.");
  return {status:"ready",dataUrl};
 }finally{
  try{page?.cleanup?.()}catch(_){}
  try{await doc?.destroy?.()}catch(_){}
  try{await task.destroy?.()}catch(_){}
  if(canvas){canvas.width=0;canvas.height=0}
 }
}
function requestTripPdfThumbnail(meta,button){
 const trips=window.MiDiaTrips96;
 if(!trips)return;
 const key=trips.pdfPreviewCacheKey(meta);
 const cache=tripPdfCache();
 const cached=cache?.get(key);
 if(cached){updateTripPdfPreviewButton(button,meta,cached);return}
 if(tripPdfPreviewInFlight.has(key)){
  tripPdfPreviewInFlight.get(key).then(state=>{if(state)updateTripPdfPreviewButton(button,meta,state)});
  return;
 }
 const generation=tripPdfPreviewGeneration;
 const task=tripPdfPreviewQueue.then(async()=>{
  if(generation!==tripPdfPreviewGeneration)return null;
  let state;
  try{state=await generateTripPdfThumbnail(meta)}
  catch(error){console.warn("Vista previa de PDF del viaje:",error);state={status:"error",message:trips.pdfPreviewErrorMessage(error)}}
  if(generation===tripPdfPreviewGeneration)cache?.set(key,state);
  return state;
 });
 tripPdfPreviewQueue=task.then(()=>undefined,()=>undefined);
 tripPdfPreviewInFlight.set(key,task);
 task.then(state=>{
  if(tripPdfPreviewInFlight.get(key)===task)tripPdfPreviewInFlight.delete(key);
  if(!state||generation!==tripPdfPreviewGeneration)return;
  for(const candidate of document.querySelectorAll("[data-trip-pdf-preview]")){
   if(candidate.dataset.tripPdfPreview===String(meta.id))updateTripPdfPreviewButton(candidate,meta,state);
  }
 });
}
function renderTripPdfPreviews(all){
 const slots=[...document.querySelectorAll("[data-trip-pdf-previews]")];
 if(tripPdfPreviewObserver){tripPdfPreviewObserver.disconnect();tripPdfPreviewObserver=null}
 if(!slots.length)return;
 const trips=window.MiDiaTrips96;
 if(!trips?.selectTripPdfPreviews||!trips?.tripPdfPreviewsHtml){
  tripPdfPreviewsUnavailable("No se pudo cargar el componente de viajes para mostrar la vista previa de los PDF. Los adjuntos siguen dentro de cada viaje, en «Reservas, transporte y documentación».");
  return;
 }
 try{trips.configure({esc:esc,money:money,dateText:dateText})}catch(_){}
 const cache=tripPdfCache();
 if(cache)cache.prune(new Set((all||[]).map(meta=>trips.pdfPreviewCacheKey(meta))));
 const pending=[];
 for(const slot of slots){
  if(!slot.isConnected)continue;
  const project=(data.projects||[]).find(p=>String(p.id)===slot.dataset.tripPdfPreviews);
  if(!project){slot.innerHTML="";continue}
  const selection=trips.selectTripPdfPreviews(project,all||[]);
  const states={};
  for(const meta of selection.shown){
   states[meta.id]=(cache&&cache.get(trips.pdfPreviewCacheKey(meta)))||trips.pdfPreviewInitialState(meta);
  }
  slot.innerHTML=trips.tripPdfPreviewsHtml(selection,states);
  for(const meta of selection.shown){
   if(states[meta.id].status!=="loading")continue;
   const button=[...slot.querySelectorAll("[data-trip-pdf-preview]")].find(b=>b.dataset.tripPdfPreview===String(meta.id));
   if(button)pending.push([meta,button]);
  }
 }
 if(!pending.length)return;
 if("IntersectionObserver" in window){
  tripPdfPreviewObserver=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){
    tripPdfPreviewObserver?.unobserve(entry.target);
    const found=pending.find(([,button])=>button===entry.target);
    if(found)requestTripPdfThumbnail(found[0],found[1]);
   }
  },{root:null,rootMargin:"240px"});
  pending.forEach(([,button])=>tripPdfPreviewObserver.observe(button));
 }else pending.forEach(([meta,button])=>requestTripPdfThumbnail(meta,button));
}
function attachmentLabel(id){
 if(id==="__gallery__")return "Galería personal";
 const labels={diary:"Diario",memories:"Recuerdos",tasks:"Tareas",events:"Calendario",habits:"Hábitos",transactions:"Gastos",budgets:"Presupuestos",shopping:"Compras",meals:"Comidas",recipes:"Recetas",students:"Alumnos",lessons:"Clases",projects:"Viajes y proyectos",documents:"Documentos",sports:"Deportes",shifts:"Turnos",wellbeing:"Bienestar",routines:"Rutinas",pantry:"Despensa",evaluations:"Evaluaciones",places:"Lugares",dietPlans:"Dietas y pautas",courses:"Formación y cursos"};
 for(const [collection,label] of Object.entries(labels)){const item=(data[collection]||[]).find(x=>x.id===id);if(item)return (item.title||label)+" · "+label}
 for(const project of data.projects||[]){const child=(project.planItems||[]).find(x=>x.id===id);if(child)return child.title+" · "+(child.type==="expense"?"Gasto de ":"Etapa de ")+(project.title||"Proyecto")}
 for(const row of data.trash||[]){
  if(row.item?.id===id)return (row.item.title||labels[row.collection]||"Elemento")+" · Papelera";
  if(row.collection==="projects"){const child=(row.item?.planItems||[]).find(x=>x.id===id);if(child)return child.title+" · "+(child.type==="expense"?"Gasto de ":"Etapa de ")+(row.item.title||"Proyecto")+" · Papelera"}
 }
 return "Archivo adjunto";
}
function attachmentDateValue(item){const date=new Date(item.createdAt||item.date||"");return Number.isFinite(date.getTime())?date.getTime():0}
function renderMemoryGallery(){
 const gallery=document.getElementById("memoryGallery");if(!gallery)return;
 const q=normalizeText(document.getElementById("gallerySearch")?.value||"");
 const type=document.getElementById("galleryType")?.value||"all",sort=document.getElementById("gallerySort")?.value||"newest";
 let media=attachmentLibraryCache.filter(a=>(a.type?.startsWith("image/")||a.type?.startsWith("video/"))&&!(data.trash||[]).some(row=>row.item?.id===a.documentId));
 if(type==="image")media=media.filter(a=>a.type?.startsWith("image/"));
 if(type==="video")media=media.filter(a=>a.type?.startsWith("video/"));
 if(type==="favorites")media=media.filter(a=>a.favorite);
 if(q)media=media.filter(a=>normalizeText([a.name,attachmentLabel(a.documentId),a.tags,a.caption].join(" ")).includes(q));
 media.sort((a,b)=>sort==="name"?(a.name||"").localeCompare(b.name||"","es"):(sort==="oldest"?attachmentDateValue(a)-attachmentDateValue(b):sort==="favorites"?Number(!!b.favorite)-Number(!!a.favorite)||attachmentDateValue(b)-attachmentDateValue(a):attachmentDateValue(b)-attachmentDateValue(a)));
 const total=media.length;media=media.slice(0,galleryVisibleCount);
 gallery.innerHTML=media.length?'<div class="photo-gallery-grid">'+media.map(a=>{const fav=a.favorite?'<span class="attachment-favorite-mark" aria-label="Favorito">★</span>':"";if(a.type?.startsWith("video/"))return '<button class="photo-card video-card" data-preview-attachment="'+esc(a.id)+'"><span class="video-placeholder">▶ Vídeo</span><span>'+fav+esc(a.name)+' · '+esc(attachmentLabel(a.documentId))+'</span></button>';return '<button class="photo-card" data-preview-attachment="'+esc(a.id)+'"><span class="photo-card-image"><img data-lazy-attachment="'+esc(a.id)+'" loading="lazy" alt="'+esc(a.name)+'">'+fav+'</span><span>'+esc(a.name)+' · '+esc(attachmentLabel(a.documentId))+(a.tags?' · '+esc(a.tags):"")+'</span></button>'}).join("")+'</div>':'<div class="empty">'+(q||type!=="all"?"No hay archivos que coincidan con esos filtros.":"Todavía no hay fotos ni vídeos. Añade archivos desde un diario, recuerdo, viaje, clase o documento.")+'</div>';
 if(total>media.length)gallery.insertAdjacentHTML("beforeend",'<button class="btn secondary" data-action="gallery-more" style="width:100%;margin-top:12px">Mostrar más · '+(total-media.length)+' restantes</button>');
 hydrateLazyAttachmentImages(gallery);
}
/* Biblioteca de archivos clasificada (test.107): cada archivo se
   clasifica solo con los metadatos ligeros del índice (nombre, tipo
   MIME, documentId) y con la colección dueña en los datos ya
   descifrados en memoria; nunca se lee el adjunto entero para
   listar, agrupar o filtrar. El apartado asignado a mano se guarda
   en data.settings.attachmentSections (datos cifrados de la app,
   viajan en la copia de seguridad): los metadatos del adjunto en
   db.js solo admiten favorite/tags/caption/OCR, y así no se toca ni
   se reescribe el contenido cifrado del archivo. */
const ATTACHMENT_LIBRARY_TYPES=[["pdf","PDF"],["image","Fotos e imágenes"],["audio","Audio y notas de voz"],["video","Vídeos"],["document","Documentos"],["other","Otros archivos"]];
const ATTACHMENT_LIBRARY_SECTIONS=[["viajes","Viajes"],["formacion","Formación y cursos"],["audiolibro","Audiolibro"],["clases","Clases"],["documentos","Documentos"],["diario","Diario y recuerdos"],["galeria","Galería"],["gastos","Gastos y recibos"],["agenda","Agenda y turnos"],["compras","Compras y cocina"],["lugares","Lugares"],["salud","Salud y bienestar"],["deportes","Deportes"],["otros","Otros apartados"],["sin-apartado","Sin apartado claro"]];
const ATTACHMENT_LIBRARY_OWNER_SECTIONS={projects:"viajes",packingLists:"viajes",courses:"formacion",lessons:"clases",students:"clases",evaluations:"clases",attendance:"clases",documents:"documentos",diary:"diario",memories:"diario",transactions:"gastos",budgets:"gastos",bills:"gastos",tasks:"agenda",events:"agenda",habits:"agenda",routines:"agenda",shifts:"agenda",vacationRequests:"agenda",shopping:"compras",meals:"compras",recipes:"compras",pantry:"compras",storePrices:"compras",places:"lugares",wellbeing:"salud",dietPlans:"salud",workouts:"salud",sports:"deportes"};
function attachmentLibraryLabel(list,key){const found=list.find(([k])=>k===key);return found?found[1]:key}
function attachmentLibraryType(meta){
 const mime=String(meta?.type||"").toLowerCase().split(";")[0].trim();
 const ext=String(meta?.name||"").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]||"";
 if(mime==="application/pdf"||ext==="pdf")return "pdf";
 if(mime.startsWith("image/")||["jpg","jpeg","png","gif","webp","heic","heif","avif","bmp","svg"].includes(ext))return "image";
 if(mime.startsWith("audio/")||["mp3","m4a","wav","ogg","opus","aac","flac"].includes(ext))return "audio";
 if(mime.startsWith("video/")||["mp4","mov","webm","mkv","m4v"].includes(ext))return "video";
 if(mime.startsWith("text/")||/msword|officedocument|ms-excel|ms-powerpoint|opendocument|rtf|epub/.test(mime)||["doc","docx","xls","xlsx","ppt","pptx","txt","md","rtf","odt","ods","odp","csv","epub"].includes(ext))return "document";
 return "other";
}
function attachmentLibraryAutoSection(meta,appData){
 const d=appData||{},id=meta?.documentId;
 if(id==="__gallery__")return "galeria";
 if((d.audiobooks||[]).some(b=>b.id===id||(meta?.id&&b.attachmentId===meta.id)))return "audiolibro";
 if((d.voiceNotes||[]).some(n=>n.id===id||(meta?.id&&n.attachmentId===meta.id)))return "diario";
 for(const [collection,section] of Object.entries(ATTACHMENT_LIBRARY_OWNER_SECTIONS)){if((d[collection]||[]).some(x=>x.id===id))return section}
 for(const project of d.projects||[]){if((project.planItems||[]).some(x=>x.id===id))return "viajes"}
 for(const row of d.trash||[]){
  if(row.item?.id===id)return ATTACHMENT_LIBRARY_OWNER_SECTIONS[row.collection]||"otros";
  if(row.collection==="projects"&&(row.item?.planItems||[]).some(x=>x.id===id))return "viajes";
 }
 for(const rows of Object.values(d)){if(Array.isArray(rows)&&rows.some(x=>x&&typeof x==="object"&&x.id===id))return "otros"}
 return "sin-apartado";
}
function attachmentLibraryClassify(meta,appData,overrides){
 const type=attachmentLibraryType(meta),autoSection=attachmentLibraryAutoSection(meta,appData);
 const assigned=overrides&&typeof overrides==="object"?overrides[meta?.id]:"";
 const manual=ATTACHMENT_LIBRARY_SECTIONS.some(([k])=>k===assigned);
 const section=manual?assigned:autoSection;
 return {meta,type,typeLabel:attachmentLibraryLabel(ATTACHMENT_LIBRARY_TYPES,type),section,sectionLabel:attachmentLibraryLabel(ATTACHMENT_LIBRARY_SECTIONS,section),autoSection,manual};
}
function attachmentLibraryFilter(classified,filters){
 const {type="all",section="all",query="",searchTextOf=null}=filters||{};
 return (classified||[]).filter(entry=>(type==="all"||entry.type===type)&&(section==="all"||entry.section===section)&&(!query||String(searchTextOf?searchTextOf(entry):"").includes(query)));
}
function attachmentLibraryGroups(classified,mode){
 const order=mode==="type"?ATTACHMENT_LIBRARY_TYPES:ATTACHMENT_LIBRARY_SECTIONS;
 const groups=[];
 for(const [key,label] of order){const items=(classified||[]).filter(entry=>(mode==="type"?entry.type:entry.section)===key);if(items.length)groups.push({key,label,items,count:items.length})}
 return groups;
}
function attachmentLibraryAssignSection(overrides,id,section){
 const next={...(overrides&&typeof overrides==="object"?overrides:{})};
 if(section&&ATTACHMENT_LIBRARY_SECTIONS.some(([k])=>k===section))next[id]=section;else delete next[id];
 return next;
}
function attachmentLibraryRow(entry){
 const a=entry.meta;
 const assign=(entry.section==="sin-apartado"||entry.manual)?'<label style="display:grid;gap:4px;margin-top:6px;font-size:12px">Apartado de este archivo<select data-attachment-section="'+esc(a.id)+'" aria-label="Asignar apartado a '+esc(a.name)+'" style="min-height:44px;font-size:16px;padding:8px 10px;border:1px solid var(--line);border-radius:11px;background:var(--surface);color:var(--text);width:100%"><option value=""'+(entry.manual?"":" selected")+'>Automático: '+esc(attachmentLibraryLabel(ATTACHMENT_LIBRARY_SECTIONS,entry.autoSection))+'</option>'+ATTACHMENT_LIBRARY_SECTIONS.filter(([k])=>k!=="sin-apartado").map(([k,label])=>'<option value="'+k+'"'+(entry.manual&&entry.section===k?" selected":"")+'>'+esc(label)+'</option>').join("")+'</select></label>':"";
 const viewButton=entry.type==="pdf"?'<button class="item-action" data-view-pdf-attachment="'+esc(a.id)+'">Ver PDF</button> ':'<button class="item-action" data-preview-attachment="'+esc(a.id)+'">Vista previa</button> ';
  return '<div class="attachment-library-row"><div><b>'+(a.favorite?'★ ':'')+esc(a.name)+'</b><small>'+esc(entry.sectionLabel)+(entry.manual?" (asignado por ti)":"")+' · '+esc(entry.typeLabel)+' · '+esc(attachmentLabel(a.documentId))+' · '+esc((a.size/1024).toFixed(0))+' KB'+(a.tags?' · '+esc(a.tags):"")+(a.caption?' · '+esc(a.caption):"")+'</small>'+assign+'</div><div>'+viewButton+'<button class="item-action" data-download-attachment="'+esc(a.id)+'">Descargar</button> <button class="item-action" data-toggle-attachment-favorite="'+esc(a.id)+'" aria-label="'+(a.favorite?'Quitar de favoritos':'Añadir a favoritos')+'">'+(a.favorite?'★':'☆')+'</button> <button class="item-action" data-edit-attachment-tags="'+esc(a.id)+'">Etiquetas</button> <button class="item-action" data-edit-attachment-caption="'+esc(a.id)+'">Nota</button></div></div>';
}
let attachmentLibraryVisibleCount=60;
function renderAttachmentLibrary(){
 const library=document.getElementById("allAttachmentsLibrary");if(!library)return;
 const rawQuery=document.getElementById("attachmentLibrarySearch")?.value||"";
 const q=normalizeText(rawQuery);
 const type=document.getElementById("attachmentLibraryType")?.value||"all",sort=document.getElementById("attachmentLibrarySort")?.value||"newest";
 const groupMode=document.getElementById("attachmentLibraryGroup")?.value||"section";
 const sectionFilter=document.getElementById("attachmentLibrarySection")?.value||"all";
 const classified=attachmentLibraryCache.map(a=>attachmentLibraryClassify(a,data,data.settings.attachmentSections));
 const items=attachmentLibraryFilter(classified,{type,section:sectionFilter,query:q,searchTextOf:entry=>normalizeText([entry.meta.name,entry.meta.type,entry.typeLabel,entry.sectionLabel,attachmentLabel(entry.meta.documentId),entry.meta.tags,entry.meta.caption].join(" "))});
 items.sort((x,y)=>{const a=x.meta,b=y.meta;return sort==="name"?(a.name||"").localeCompare(b.name||"","es"):(sort==="oldest"?attachmentDateValue(a)-attachmentDateValue(b):sort==="favorites"?Number(!!b.favorite)-Number(!!a.favorite)||attachmentDateValue(b)-attachmentDateValue(a):attachmentDateValue(b)-attachmentDateValue(a))});
 const visible=items.slice(0,attachmentLibraryVisibleCount);
 if(!items.length){
  const filtered=q||type!=="all"||sectionFilter!=="all";
  library.innerHTML='<div class="empty">'+(filtered?"No hay archivos"+(sectionFilter!=="all"?" en «"+esc(attachmentLibraryLabel(ATTACHMENT_LIBRARY_SECTIONS,sectionFilter))+"»":"")+(type!=="all"?" de tipo «"+esc(attachmentLibraryLabel(ATTACHMENT_LIBRARY_TYPES,type))+"»":"")+(q?" que coincidan con «"+esc(rawQuery.trim())+"»":"")+". Prueba con otro apartado, tipo o búsqueda.":"Aún no has guardado archivos adjuntos.")+'</div>';
  return;
 }
 const summary='<p class="muted" role="status" style="margin:0 0 10px">'+items.length+' '+plural(items.length,"archivo","archivos")+(groupMode==="section"?" agrupados por apartado":groupMode==="type"?" agrupados por tipo":"")+(items.length>visible.length?" · mostrando "+visible.length:"")+'</p>';
 if(groupMode==="none"){
  library.innerHTML=summary+'<div class="attachment-library-list">'+visible.map(attachmentLibraryRow).join("")+'</div>';
 }else{
  const totals=new Map(attachmentLibraryGroups(items,groupMode).map(g=>[g.key,g.count]));
  library.innerHTML=summary+attachmentLibraryGroups(visible,groupMode).map(g=>'<details open style="border-top:1px solid var(--line);padding:4px 0"><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:700;font-size:14px">'+esc(g.label)+' · '+totals.get(g.key)+' '+plural(totals.get(g.key),"archivo","archivos")+(g.count<totals.get(g.key)?' <span class="muted" style="font-weight:400">&nbsp;(mostrando '+g.count+')</span>':"")+'</summary><div class="attachment-library-list">'+g.items.map(attachmentLibraryRow).join("")+'</div></details>').join("");
 }
 if(items.length>visible.length)library.insertAdjacentHTML("beforeend",'<button class="btn secondary" data-action="attachment-library-more" style="width:100%;margin-top:12px">Mostrar más · '+(items.length-visible.length)+' restantes</button>');
}
async function populateDocumentAttachments(){
 if(!window.MiDiaStorage){tripPdfPreviewsUnavailable("El almacenamiento local no está disponible en esta instalación, así que no se puede mostrar la vista previa de los PDF del viaje.");return}
 const generation=++attachmentLoadGeneration;clearAttachmentObjectUrls();
 let all=[];
 try{all=await MiDiaStorage.listAllEncryptedAttachments(dataKey)}catch(error){console.error("Lectura de archivos:",error);if(generation===attachmentLoadGeneration)tripPdfPreviewsUnavailable("No se pudieron consultar los PDF de este viaje para mostrar su vista previa. Vuelve a entrar en Viajes para reintentarlo.");return}
 if(generation!==attachmentLoadGeneration)return;
 attachmentLibraryCache=all;
 renderTripPdfPreviews(all);
 for(const target of [...document.querySelectorAll("[data-attachment-list]")]){
  if(!target.isConnected)continue;
  const rows=all.filter(a=>a.documentId===target.dataset.attachmentList);
   target.innerHTML='<button type="button" class="item-action attachment-gallery-trigger" data-open-gallery-picker="'+esc(target.dataset.attachmentList)+'">＋ Añadir desde Galería</button>'+(rows.length?rows.map(a=>'<div class="attachment-row"><span class="attachment-name">📎 '+esc(a.name)+' · '+esc((a.size/1024).toFixed(0))+' KB'+(a.favorite?' · ★':"")+'</span><span>'+(attachmentLibraryType(a)==="pdf"?'<button type="button" class="item-action" data-view-pdf-attachment="'+esc(a.id)+'">Ver PDF</button>':'<button type="button" class="item-action" data-preview-attachment="'+esc(a.id)+'">Vista previa</button>')+' <button type="button" class="item-action" data-download-attachment="'+esc(a.id)+'">Descargar</button> <button type="button" class="item-action" data-delete-attachment="'+esc(a.id)+'" aria-label="Eliminar archivo">×</button></span></div>').join(''):'<small class="muted">Sin archivos adjuntos</small>');
 }
 renderMemoryGallery();
 const daily=document.getElementById("dailyPhotoOfDay");
 if(daily){
  const memoryIds=new Set([...(data.diary||[]),...(data.memories||[]),...(data.dayMemories||[])].map(item=>item.id));
  const memoryPhotos=all.filter(a=>a.type?.startsWith("image/")&&memoryIds.has(a.documentId));
  if(memoryPhotos.length){
   const seed=Number(today().replace(/-/g,"")),photo=memoryPhotos[seed%memoryPhotos.length];
   daily.innerHTML='<small class="muted">Cargando recuerdo en imágenes…</small>';
   try{
    const full=await MiDiaStorage.getEncryptedAttachment(dataKey,photo.id);
    if(generation!==attachmentLoadGeneration||!daily.isConnected)return;
    if(full?.blob){const url=URL.createObjectURL(full.blob);attachmentObjectUrls.push(url);daily.innerHTML='<button class="daily-photo-button" data-preview-attachment="'+esc(photo.id)+'"><img src="'+url+'" alt="'+esc(photo.name)+'"><span>'+esc(attachmentLabel(photo.documentId))+"</span></button>"}
    else daily.textContent="No se ha podido cargar el recuerdo seleccionado.";
   }catch{if(generation===attachmentLoadGeneration&&daily.isConnected)daily.textContent="No se ha podido cargar el recuerdo seleccionado."}
  }else daily.innerHTML='<small class="muted">Cuando añadas fotografías a tus recuerdos o entradas del Diario, aparecerán aquí.</small>';
 }
 renderAttachmentLibrary();
}
let galleryPickerUrls=[];
function closeGalleryPhotoPicker(){document.getElementById("galleryPhotoPicker")?.remove();galleryPickerUrls.forEach(url=>URL.revokeObjectURL(url));galleryPickerUrls=[]}
async function openGalleryPhotoPicker(recordId){
 try{
  closeGalleryPhotoPicker();
  const all=await MiDiaStorage.listAllEncryptedAttachments(dataKey);
  const photos=all.filter(a=>a.documentId==="__gallery__"&&a.type?.startsWith("image/"));
  if(!photos.length){toast("Todavía no hay fotografías en Galería. Añade alguna primero.");return}
  const overlay=document.createElement("div");overlay.id="galleryPhotoPicker";overlay.className="attachment-viewer";
  overlay.innerHTML='<section class="attachment-viewer-panel gallery-picker-panel" role="dialog" aria-modal="true" aria-label="Elegir una foto de Galería"><header><div><b>Añadir una foto al registro</b><small>Elige una fotografía de tu galería privada</div><button class="icon-btn" data-close-gallery-picker aria-label="Cerrar">×</button></header><div class="attachment-viewer-content"><div class="photo-gallery-grid">'+photos.map(photo=>{return '<button class="photo-card" data-link-gallery-photo="'+esc(photo.id)+'"><img data-lazy-attachment="'+esc(photo.id)+'" loading="lazy" alt="'+esc(photo.name)+'"><span>'+esc(photo.name)+'</span></button>'}).join("")+'</div></div><footer><button class="btn secondary" data-close-gallery-picker>Cerrar</button></footer></section>';
  overlay.dataset.recordId=recordId;document.body.appendChild(overlay);hydrateLazyAttachmentImages(overlay,galleryPickerUrls);
 }catch(error){console.error("Selector de galería:",error);toast("No se pudieron cargar las fotografías de la galería.")}
}
async function linkGalleryPhotoToRecord(attachmentId,recordId){
 try{
  const record=[...new Set(Object.values(collections))].flatMap(collection=>data[collection]||[]).find(x=>x.id===recordId);
  if(!record)throw new Error("No se encuentra el recuerdo o la entrada.");
  const source=await MiDiaStorage.getEncryptedAttachment(dataKey,attachmentId);
  if(!source?.blob||!source.type?.startsWith("image/"))throw new Error("No se ha podido abrir esa fotografía.");
  const duplicate=await MiDiaStorage.listEncryptedAttachments(dataKey,recordId);
  if(duplicate.some(item=>item.name===source.name&&item.size===source.size)){closeGalleryPhotoPicker();toast("Esa fotografía ya está vinculada a este recuerdo.");return}
  const file=new File([source.blob],source.name||"fotografia.jpg",{type:source.type});
  await MiDiaStorage.saveEncryptedAttachment(dataKey,recordId,file);
  closeGalleryPhotoPicker();await populateDocumentAttachments();toast("Fotografía añadida al recuerdo.");
 }catch(error){console.error("Vincular foto:",error);toast(error?.message||"No se pudo añadir la fotografía.")}
}
async function downloadAttachment(id){if(!(await confirmPlainExport("este archivo adjunto"))){toast("Descarga cancelada.");return}try{const item=await MiDiaStorage.getEncryptedAttachment(dataKey,id);if(!item?.blob)throw new Error("Archivo no encontrado");const url=URL.createObjectURL(item.blob),a=document.createElement("a");a.href=url;a.download=item.name||"archivo";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}catch(error){toast(error.message||"No se pudo descargar el archivo.")}}
let activePreviewUrl=null;
let activeOcrController=null;
async function openOcrAttachment(id){
 closeOcrViewer();
 try{
  const item=await MiDiaStorage.getEncryptedAttachment(dataKey,id);
  if(!item?.blob||(!item.type?.startsWith("image/")&&item.type!=="application/pdf"))throw new Error("Selecciona una imagen o un PDF para reconocer su texto.");
  const overlay=document.createElement("div");overlay.id="ocrViewer";overlay.className="attachment-viewer";
  overlay.innerHTML='<section class="attachment-viewer-panel ocr-viewer-panel" role="dialog" aria-modal="true" aria-label="Reconocimiento de texto local"><header><div><b>Reconocer texto · OCR local</b><small>'+esc(item.name)+'</small></div><button class="icon-btn" type="button" data-ocr-close aria-label="Cerrar">×</button></header><p class="muted ocr-privacy-note">El reconocimiento, cuando el navegador dispone de un motor local compatible, se realiza en este dispositivo. El archivo original no se envía a ningún servicio.</p><div class="ocr-progress" data-ocr-status aria-live="polite">'+(item.ocrText?'Hay texto reconocido guardado. Puedes corregirlo o volver a reconocerlo.':'Preparado para reconocer el texto de este archivo.')+'</div><textarea class="ocr-text-result" data-ocr-text rows="12" maxlength="100000" placeholder="Aquí aparecerá el texto reconocido. Puedes corregirlo antes de guardarlo.">'+esc(item.ocrText||"")+'</textarea><footer><button class="btn secondary" type="button" data-ocr-copy>Copiar texto</button><button class="btn secondary" type="button" data-ocr-run>Reconocer de nuevo</button><button class="btn primary" type="button" data-ocr-save '+(item.ocrText?'':'disabled')+'>Guardar texto cifrado</button></footer></section>';
  document.body.appendChild(overlay);
  const status=overlay.querySelector("[data-ocr-status]"),field=overlay.querySelector("[data-ocr-text]"),runButton=overlay.querySelector("[data-ocr-run]"),saveButton=overlay.querySelector("[data-ocr-save]");
  overlay.addEventListener("click",async event=>{
   if(event.target.closest("[data-ocr-close]")){closeOcrViewer();return}
   if(event.target.closest("[data-ocr-run]")){
    if(!window.MiDiaOCR){status.textContent="El módulo OCR local no está disponible en esta instalación. No se enviará la imagen a ningún servicio.";return}
    if(activeOcrController)activeOcrController.abort();
    const controller=new AbortController();activeOcrController=controller;runButton.disabled=true;saveButton.disabled=true;status.textContent=window.MiDiaOCR.availability?.(item).note||"Preparando OCR local…";
    try{
     const result=await MiDiaOCR.recognize(item.blob,{signal:controller.signal,onProgress:progress=>{if(overlay.isConnected)status.textContent=progress.status+" · "+Math.round((progress.progress||0)*100)+"%" }});
     if(!overlay.isConnected||controller.signal.aborted)return;
     field.value=result.text;overlay.dataset.ocrConfidence=result.confidence===null?"":String(result.confidence);saveButton.disabled=!result.text;status.textContent=result.text?"Reconocimiento terminado · Confianza estimada "+(result.confidence===null?"no disponible":Math.round(result.confidence)+"%")+". Revisa nombres, cifras y acentos.":"No se ha detectado texto. Prueba con una imagen más nítida.";
    }catch(error){if(overlay.isConnected)status.textContent=error?.name==="AbortError"?"Reconocimiento cancelado.":(error?.message||"No se pudo reconocer el texto.") }
    finally{if(activeOcrController===controller)activeOcrController=null;if(overlay.isConnected)runButton.disabled=false}
    return;
   }
   if(event.target.closest("[data-ocr-save]")){
    const textValue=field.value.trim();if(!textValue){status.textContent="No hay texto que guardar.";return}
    saveButton.disabled=true;
    try{
     const confidence=overlay.dataset.ocrConfidence===""||!overlay.dataset.ocrConfidence?item.ocrConfidence??null:Number(overlay.dataset.ocrConfidence);
     await MiDiaStorage.updateEncryptedAttachmentMetadata(dataKey,id,{ocrText:textValue,ocrConfidence:confidence,ocrLanguage:"spa",ocrUpdatedAt:new Date().toISOString()});
     status.textContent="Texto guardado cifrado junto al archivo original.";toast("Texto OCR guardado de forma cifrada.");
    }catch(error){status.textContent=error?.message||"No se pudo guardar el texto OCR.";saveButton.disabled=false}
    return;
   }
   if(event.target.closest("[data-ocr-copy]")){
    if(!field.value.trim()){status.textContent="No hay texto para copiar.";return}
    try{await navigator.clipboard.writeText(field.value);status.textContent="Texto copiado al portapapeles."}
    catch(error){status.textContent="El navegador no ha permitido copiar. Puedes seleccionar el texto manualmente."}
   }
  });
 }catch(error){closeOcrViewer();toast(error?.message||"No se pudo abrir el reconocimiento OCR.")}
}
function closeOcrViewer(){
 if(activeOcrController){activeOcrController.abort();activeOcrController=null}
 window.MiDiaOCR?.cancel?.();
 document.getElementById("ocrViewer")?.remove();
}
/* --- Visor de PDF dentro de la app (test.131) ---
   Pedido por Josemi: ver el PDF original desde Audiolibro (Mi
   biblioteca) y desde Documentos y archivos, sin salir de Mi Todo.
   Reutiliza el PDF.js empaquetado (vendor/pdfjs, el mismo que
   extrae el texto en Audiolibro) y el binario original ya guardado
   cifrado como adjunto en IndexedDB: no se vuelve a subir nada, no
   se toca ningún dato ni identificador y nada sale del dispositivo.
   Antes la «Vista previa» de un PDF era un iframe con el blob, que
   en iOS muestra solo la primera página o nada; ahora la página se
   dibuja en un canvas con anterior/siguiente, ir a página y zoom.
   El visor es una capa por encima: abrirlo y volver no toca el
   estado de Audiolibro (posición de escucha, voz, página), porque
   no se desmonta el módulo ni se pausa la lectura. Al bloquear la
   app se cierra con el resto de vistas privadas (clearPrivateViews
   -> closeAttachmentViewer -> closePdfViewer). Errores siempre
   visibles dentro del visor, nunca silenciosos. */
const PDF_VIEWER_ZOOMS=[0.75,1,1.25,1.5,2,2.5,3];
function pdfViewerClampPage(page,total){
 const last=Math.max(1,Math.floor(Number(total)||1));
 const wanted=Math.floor(Number(page));
 if(!Number.isFinite(wanted))return 1;
 return Math.max(1,Math.min(last,wanted));
}
function pdfViewerZoomStep(current,dir){
 const zooms=PDF_VIEWER_ZOOMS;
 let index=zooms.indexOf(Number(current));
 if(index<0)index=zooms.indexOf(1);
 const next=Math.max(0,Math.min(zooms.length-1,index+(dir>0?1:-1)));
 return zooms[next];
}
function isPdfAttachment(meta){
 const mime=String(meta?.type||"").toLowerCase().split(";")[0].trim();
 return mime==="application/pdf"||/\.pdf$/i.test(String(meta?.name||""));
}
function pdfViewerErrorMessage(error){
 if(window.MiDiaAudiolibro&&typeof window.MiDiaAudiolibro.pdfErrorMessage==="function"){
  return window.MiDiaAudiolibro.pdfErrorMessage(error)
   .replace("Desbloquéalo primero y vuelve a añadirlo.","No se puede ver sin la contraseña.")
   .replace(" No se ha guardado.","");
 }
 const name=String(error?.name||""),msg=String(error?.message||"");
 if(name==="PasswordException"||/password/i.test(msg))return "Este PDF está protegido con contraseña. No se puede ver sin la contraseña.";
 if(name==="InvalidPDFException"||/invalid pdf|no pdf header/i.test(msg))return "Este archivo no parece un PDF válido o está dañado.";
 return msg||"No se ha podido abrir este PDF.";
}
let activePdfViewer=null;
function closePdfViewer(){
 const viewer=activePdfViewer;
 if(!viewer)return;
 activePdfViewer=null;
 if(viewer.renderTask&&viewer.renderTask.cancel){try{viewer.renderTask.cancel()}catch(_){}}
 if(viewer.doc&&viewer.doc.destroy)viewer.doc.destroy().catch(()=>{});
 if(viewer.task&&viewer.task.destroy)viewer.task.destroy().catch(()=>{});
 viewer.overlay.remove();
 if(viewer.returnFocus&&viewer.returnFocus.isConnected&&viewer.returnFocus.focus)viewer.returnFocus.focus();
}
async function openPdfViewer(options){
 const opts=options||{};
 closeAttachmentViewer();
 const title=String(opts.title||"Documento PDF");
 const overlay=document.createElement("div");
 overlay.id="pdfViewer";overlay.className="attachment-viewer pdf-viewer";
 overlay.innerHTML='<section class="attachment-viewer-panel pdf-viewer-panel" role="dialog" aria-modal="true" aria-label="Visor de PDF: '+esc(title)+'">'+
  '<header><div><b>'+esc(title)+'</b><small data-pdf-page-label aria-live="polite">Abriendo el PDF en tu dispositivo…</small></div>'+
  '<button type="button" class="btn secondary pdf-viewer-back" data-pdf-close>← Volver</button></header>'+
  '<div class="pdf-viewer-toolbar">'+
  '<button type="button" class="btn secondary" data-pdf-prev aria-label="Página anterior">‹ Anterior</button>'+
  '<span class="pdf-viewer-indicator" data-pdf-indicator>Página – de –</span>'+
  '<button type="button" class="btn secondary" data-pdf-next aria-label="Página siguiente">Siguiente ›</button>'+
  '<span class="pdf-viewer-gopage"><input type="number" inputmode="numeric" min="1" data-pdf-gopage-input aria-label="Ir a la página" placeholder="Página">'+
  '<button type="button" class="btn secondary" data-pdf-gopage>Ir</button></span>'+
  '<span class="pdf-viewer-zoom"><button type="button" class="btn secondary" data-pdf-zoom-out aria-label="Alejar">−</button>'+
  '<span data-pdf-zoom-label aria-live="polite">100 %</span>'+
  '<button type="button" class="btn secondary" data-pdf-zoom-in aria-label="Acercar">＋</button>'+
  '<button type="button" class="btn secondary" data-pdf-zoom-fit>Ajustar</button></span></div>'+
  '<div class="pdf-viewer-content" data-pdf-content>'+
  '<p class="pdf-viewer-status" data-pdf-status aria-live="polite">Abriendo el PDF guardado en este dispositivo…</p>'+
  '<p class="pdf-viewer-error" data-pdf-error role="alert" hidden></p>'+
  '<canvas class="pdf-viewer-canvas" data-pdf-canvas hidden></canvas></div>'+
  '<footer>'+(opts.attachmentId?'<button type="button" class="btn secondary" data-ocr-attachment="'+esc(opts.attachmentId)+'">Reconocer texto (OCR local)</button>'+
  '<button type="button" class="btn secondary" data-download-attachment="'+esc(opts.attachmentId)+'">Descargar archivo</button>':"")+
  '<button type="button" class="btn primary" data-pdf-close>Volver</button></footer></section>';
 document.body.appendChild(overlay);
 const viewer={overlay,doc:null,task:null,renderTask:null,page:1,total:0,zoom:1,
  returnFocus:document.activeElement&&document.activeElement!==document.body?document.activeElement:null};
 activePdfViewer=viewer;
 const status=overlay.querySelector("[data-pdf-status]");
 const errorNode=overlay.querySelector("[data-pdf-error]");
 const canvas=overlay.querySelector("[data-pdf-canvas]");
 const content=overlay.querySelector("[data-pdf-content]");
 const showError=message=>{
  status.hidden=true;canvas.hidden=true;
  errorNode.hidden=false;
  errorNode.textContent="⚠️ "+message+" Pulsa «Volver» para regresar donde estabas; tus datos y tu posición de escucha no se han tocado.";
  overlay.querySelector("[data-pdf-page-label]").textContent="No se ha podido abrir el PDF";
 };
 const updateControls=()=>{
  const label=viewer.total?("Página "+viewer.page+" de "+viewer.total):"Abriendo el PDF en tu dispositivo…";
  overlay.querySelector("[data-pdf-page-label]").textContent=label;
  overlay.querySelector("[data-pdf-indicator]").textContent=viewer.total?("Página "+viewer.page+" de "+viewer.total):"Página – de –";
  overlay.querySelector("[data-pdf-prev]").disabled=!viewer.total||viewer.page<=1;
  overlay.querySelector("[data-pdf-next]").disabled=!viewer.total||viewer.page>=viewer.total;
  overlay.querySelector("[data-pdf-zoom-label]").textContent=Math.round(viewer.zoom*100)+" %";
  const input=overlay.querySelector("[data-pdf-gopage-input]");
  if(viewer.total)input.max=String(viewer.total);
 };
 const renderPage=async()=>{
  if(!viewer.doc||activePdfViewer!==viewer)return;
  if(viewer.renderTask&&viewer.renderTask.cancel){try{viewer.renderTask.cancel()}catch(_){}}
  status.hidden=false;status.textContent="Dibujando la página "+viewer.page+" de "+viewer.total+"…";
  errorNode.hidden=true;
  try{
   const page=await viewer.doc.getPage(viewer.page);
   if(activePdfViewer!==viewer)return;
   const base=page.getViewport({scale:1});
   const available=Math.max(240,(content.clientWidth||360)-24);
   const fitScale=available/base.width;
   const dpr=Math.min(2,window.devicePixelRatio||1);
   const viewport=page.getViewport({scale:fitScale*viewer.zoom*dpr});
   canvas.width=Math.floor(viewport.width);canvas.height=Math.floor(viewport.height);
   canvas.style.width=Math.floor(viewport.width/dpr)+"px";
   canvas.style.height=Math.floor(viewport.height/dpr)+"px";
   canvas.setAttribute("aria-label","Página "+viewer.page+" de "+viewer.total+" de "+title);
   const context=canvas.getContext("2d");
   viewer.renderTask=page.render({canvasContext:context,viewport});
   await viewer.renderTask.promise;
   if(activePdfViewer!==viewer)return;
   viewer.renderTask=null;
   status.hidden=true;canvas.hidden=false;
   content.scrollTop=0;content.scrollLeft=0;
   updateControls();
  }catch(error){
   if(activePdfViewer!==viewer)return;
   if(error&&error.name==="RenderingCancelledException")return;
   console.error("Visor de PDF:",error);
   showError("No se ha podido dibujar la página "+viewer.page+": "+pdfViewerErrorMessage(error));
  }
 };
 const goToPage=target=>{
  if(!viewer.total)return;
  const next=pdfViewerClampPage(target,viewer.total);
  if(next===viewer.page){updateControls();return}
  viewer.page=next;updateControls();renderPage();
 };
 overlay.addEventListener("click",event=>{
  if(event.target===overlay||event.target.closest("[data-pdf-close]")){closePdfViewer();return}
  if(event.target.closest("[data-pdf-prev]")){goToPage(viewer.page-1);return}
  if(event.target.closest("[data-pdf-next]")){goToPage(viewer.page+1);return}
  if(event.target.closest("[data-pdf-zoom-in]")){viewer.zoom=pdfViewerZoomStep(viewer.zoom,1);updateControls();renderPage();return}
  if(event.target.closest("[data-pdf-zoom-out]")){viewer.zoom=pdfViewerZoomStep(viewer.zoom,-1);updateControls();renderPage();return}
  if(event.target.closest("[data-pdf-zoom-fit]")){viewer.zoom=1;updateControls();renderPage();return}
  if(event.target.closest("[data-pdf-gopage]")){
   const input=overlay.querySelector("[data-pdf-gopage-input]");
   const target=Math.floor(Number(input.value));
   if(!viewer.total||!Number.isFinite(target)||target<1||target>viewer.total){
    errorNode.hidden=false;
    errorNode.textContent="⚠️ Escribe una página entre 1 y "+(viewer.total||1)+".";
    return;
   }
   errorNode.hidden=true;goToPage(target);
  }
 });
 overlay.querySelector("[data-pdf-gopage-input]").addEventListener("keydown",event=>{
  if(event.key==="Enter"){event.preventDefault();overlay.querySelector("[data-pdf-gopage]").click()}
 });
 updateControls();
 try{
  if(!opts.blob)throw new Error("No se encuentra el PDF guardado de «"+title+"». Puede que una restauración no lo incluyera; vuelve a añadirlo.");
  if(!window.pdfjsLib||typeof window.pdfjsLib.getDocument!=="function"){
   throw new Error("El lector PDF local no está disponible en esta instalación. Actualiza la aplicación cuando tengas conexión y vuelve a intentarlo.");
  }
  const bytes=new Uint8Array(await opts.blob.arrayBuffer());
  if(activePdfViewer!==viewer)return;
  const head=String.fromCharCode.apply(null,Array.from(bytes.slice(0,5)));
  if(head.indexOf("%PDF-")!==0){const invalid=new Error("invalid pdf");invalid.name="InvalidPDFException";throw invalid}
  if(window.pdfjsLib.GlobalWorkerOptions){
   window.pdfjsLib.GlobalWorkerOptions.workerSrc=new URL("./vendor/pdfjs/pdf.worker.min.js",document.baseURI).href;
  }
  viewer.task=window.pdfjsLib.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true});
  viewer.doc=await viewer.task.promise;
  if(activePdfViewer!==viewer){viewer.doc.destroy().catch(()=>{});return}
  viewer.total=viewer.doc.numPages;
  if(!Number.isInteger(viewer.total)||viewer.total<1)throw new Error("El PDF no contiene páginas legibles.");
  viewer.page=pdfViewerClampPage(opts.initialPage,viewer.total);
  updateControls();
  await renderPage();
 }catch(error){
  if(activePdfViewer!==viewer)return;
  console.error("Visor de PDF:",error);
  showError(pdfViewerErrorMessage(error));
 }
}
async function openPdfAttachmentViewer(id,options){
 const opts=options||{};
 try{
  if(!id)throw new Error("No se encuentra el PDF guardado. Puede que una restauración no lo incluyera; vuelve a añadirlo.");
  const item=await MiDiaStorage.getEncryptedAttachment(dataKey,id);
  if(!item||!item.blob)throw new Error("No se encuentra el PDF guardado de «"+(opts.title||"este documento")+"». Puede que una restauración no lo incluyera; vuelve a añadirlo.");
  if(!isPdfAttachment(item))throw new Error("«"+(item.name||opts.title||"Este archivo")+"» no es un PDF, así que no se puede abrir en el visor de PDF.");
  await openPdfViewer({blob:item.blob,title:opts.title||item.name,attachmentId:item.id,initialPage:opts.initialPage});
 }catch(error){
  console.error("Visor de PDF:",error);
  toast(pdfViewerErrorMessage(error));
 }
}
async function previewAttachment(id){try{closeAttachmentViewer();const item=await MiDiaStorage.getEncryptedAttachment(dataKey,id);if(!item?.blob)throw new Error("Archivo no encontrado");if(isPdfAttachment(item)){await openPdfViewer({blob:item.blob,title:item.name,attachmentId:item.id});return}activePreviewUrl=URL.createObjectURL(item.blob);const viewer=document.createElement("div");viewer.id="attachmentViewer";viewer.className="attachment-viewer";viewer.innerHTML='<div class="attachment-viewer-panel" role="dialog" aria-modal="true" aria-label="Vista previa del archivo"><header><div><b>'+esc(item.name)+'</b><small>'+esc((item.size/1024).toFixed(0))+' KB</small></div><button class="icon-btn" data-close-preview aria-label="Cerrar">×</button></header><div class="attachment-viewer-content" id="attachmentViewerContent"></div><footer><button class="btn secondary" data-download-attachment="'+esc(item.id)+'">Descargar archivo</button><button class="btn primary" data-close-preview>Cerrar</button></footer></div>';if(item.type?.startsWith("image/")||item.type==="application/pdf"){const ocrButton=document.createElement("button");ocrButton.type="button";ocrButton.className="btn secondary";ocrButton.dataset.ocrAttachment=item.id;ocrButton.textContent="Reconocer texto (OCR local)";viewer.querySelector("footer").insertBefore(ocrButton,viewer.querySelector("footer").firstChild)}document.body.appendChild(viewer);const content=viewer.querySelector("#attachmentViewerContent");if(item.type?.startsWith("image/")){const img=document.createElement("img");img.src=activePreviewUrl;img.alt=item.name;content.appendChild(img)}else if(item.type?.startsWith("video/")){const video=document.createElement("video");video.src=activePreviewUrl;video.controls=true;video.playsInline=true;video.preload="metadata";content.appendChild(video)}else if(item.type?.startsWith("audio/")){const audio=document.createElement("audio");audio.src=activePreviewUrl;audio.controls=true;audio.preload="metadata";content.appendChild(audio)}else if(item.type?.startsWith("text/")&&item.size<=1048576){const pre=document.createElement("pre");pre.textContent=await item.blob.text();content.appendChild(pre)}else{const note=document.createElement("p");note.className="muted";note.textContent="Este formato no admite vista previa integrada en el navegador. Puedes descargar el archivo para abrirlo con una aplicación compatible.";content.appendChild(note)}}catch(error){closeAttachmentViewer();toast(error.message||"No se pudo mostrar la vista previa.")}}
function closeAttachmentViewer(){closePdfViewer();const viewer=document.getElementById("attachmentViewer");if(viewer)viewer.remove();if(activePreviewUrl){URL.revokeObjectURL(activePreviewUrl);activePreviewUrl=null}}

function clearPrivateViews(){try{if(typeof window!=="undefined"&&window.MiDiaSecurity&&MiDiaSecurity.stopAllSpeech)MiDiaSecurity.stopAllSpeech()}catch(e){}stopVoiceRecordingForLock();clearVoiceAudio();lockPrivateVault();closeAttachmentViewer();closeOcrViewer();closeDietShopOverlay();dietShopNotice="";clearAttachmentObjectUrls();clearTripPdfPreviews();try{window.MiDiaCourses?.clearAttachmentPreviews?.()}catch(_){}document.getElementById("modal").hidden=true;const lockNode=document.getElementById("sessionLockGate");if(lockNode){lockNode.hidden=true;lockNode.replaceChildren()}navHistory=navHistoryClear();modulesDirFilter="";modulesDirScrollY=0;vaultReturnTo="";medicineEditId=null;medicineQuery="";medicineFormError="";healthEditId=null;healthQuery="";healthFormError="";Object.keys(simpleState).forEach(k=>delete simpleState[k]);}
function requireMasterUnlock(){if(appLocked&&document.getElementById("securityGate")?.hidden===false)return;appLocked=true;if(autoSnapshotScheduler)autoSnapshotScheduler.cancel();clearPrivateViews();MiDiaSecurity.lock();dataKey=null;data=defaults();const view=document.getElementById("view");if(view)view.replaceChildren();appLocked=false;startApp()}
function showSessionLock(){
 if(appLocked||!dataKey)return;
 if(!MiDiaSecurity.hasQuickPin()&&!data.settings.faceIdCredentialId){requireMasterUnlock();return}
 appLocked=true;if(autoSnapshotScheduler)autoSnapshotScheduler.cancel();clearPrivateViews();
 const node=document.getElementById("sessionLockGate");node.hidden=false;
 node.innerHTML='<section class="security-panel" role="dialog" aria-modal="true" aria-labelledby="sessionLockTitle"><div class="security-mark">m</div><p class="eyebrow">MI TODO · SESIÓN BLOQUEADA</p><h1 id="sessionLockTitle">Vuelve a tu espacio</h1><p class="security-copy">Desbloquea con Face ID o tu PIN. La contraseña maestra siempre funciona como alternativa y será necesaria si se pierde esta sesión.</p><form id="quickPinForm" autocomplete="off" novalidate><label class="security-field"><span>PIN rápido</span><input id="quickPinEntry" type="password" inputmode="numeric" maxlength="6" required autocomplete="off"></label><p id="quickPinError" class="security-error" hidden></p><button class="btn primary security-submit" type="submit">Desbloquear</button></form>'+(data.settings.faceIdCredentialId?'<button class="btn primary" type="button" id="faceIdUnlock158" style="width:100%;margin-top:10px">😀 Desbloquear con Face ID</button><p id="faceIdError158" class="security-error" hidden></p>':"")+'<button class="btn secondary" type="button" data-action="master-unlock" style="width:100%;margin-top:10px">Volver a la portada · clave maestra</button></section>';
 document.getElementById("quickPinForm").addEventListener("submit",async event=>{
  event.preventDefault();const input=document.getElementById("quickPinEntry"),error=document.getElementById("quickPinError"),button=event.currentTarget.querySelector("button[type=submit]");button.disabled=true;
  try{const result=await MiDiaSecurity.verifyQuickPin(input.value);if(result.ok){node.hidden=true;node.replaceChildren();appLocked=false;lastActivity=Date.now();render();return}error.hidden=false;error.textContent=result.retryAfter?"Demasiados intentos. Espera "+result.retryAfter+" segundos.":"PIN incorrecto. Comprueba las cifras e inténtalo de nuevo.";input.value="";input.focus()}
  catch(err){error.hidden=false;error.textContent=err.message||"No se pudo comprobar el PIN."}
  finally{button.disabled=false}
 });
 const faceBtn=document.getElementById("faceIdUnlock158");if(faceBtn)faceBtn.addEventListener("click",async()=>{faceBtn.disabled=true;const err=document.getElementById("faceIdError158");try{await unlockWithFaceId158();node.hidden=true;node.replaceChildren();appLocked=false;lastActivity=Date.now();render()}catch(error){if(err){err.hidden=false;err.textContent="Face ID no ha desbloqueado: "+(error&&error.name==="NotAllowedError"?"cancelado o no permitido en este contexto":(error&&error.message||"error desconocido"))+". Usa tu PIN o la contraseña maestra."}faceBtn.disabled=false}});document.getElementById("quickPinEntry")?.focus();
}

async function enableReminders(){
 if(!("Notification" in window)){toast("Este navegador no permite notificaciones. Los avisos seguirán visibles dentro de Mi Todo mientras esté abierta.");data.settings.remindersEnabled=false;await save();return}
 try{const permission=await Notification.requestPermission();data.settings.remindersEnabled=permission==="granted";await save();toast(permission==="granted"?"Avisos activados en este dispositivo. Recuerda que la PWA no puede garantizar avisos programados cuando está cerrada.":"No se concedió permiso. Los avisos aparecerán dentro de Mi Todo mientras esté abierta.");render()}
 catch(error){toast("No se pudo activar el permiso de avisos.")}
}
async function checkReminders(){
 if(!dataKey||appLocked||!data.settings.remindersEnabled)return;
 /* B-16/B-38 (test.105): primero se recogen TODOS los avisos que
    tocan (hábitos, recordatorios vencidos y «empieza pronto») y luego
    se despachan con el plan de reminders.js: los vencidos se agrupan
    en una sola notificación resumen en vez de disparar todos a la vez
    al reabrir, y con «ocultar contenido» (por defecto) ninguna
    notificación lleva títulos personales a la pantalla bloqueada.
    Además hay aviso visible dentro de la app (toast) con el recuento. */
 const pending=[];
 if(globalThis.MiDiaScheduling){try{const dueHabits=globalThis.MiDiaScheduling.habitsDueForReminder(data.habits||[],data.habitChecks||{},new Date().toISOString(),data.habitReminders||{});for(const h of dueHabits)pending.push({kind:"habit",title:"Mi Todo · Hábito",body:"Recordatorio de hábito: "+(h.title||"Hábito"),tag:"midia-habit-"+h.id,overdue:false});if(dueHabits.length)data.habitReminders=globalThis.MiDiaScheduling.markHabitsReminded(data.habitReminders||{},dueHabits,today())}catch(error){console.warn("Recordatorio de hábitos:",error)}}
 const now=Date.now(),due=[...records("tasks"),...records("events")].filter(x=>x.reminderAt&&!x.remindedAt&&Number.isFinite(Date.parse(x.reminderAt))&&Date.parse(x.reminderAt)<=now);
 for(const item of due){
  item.remindedAt=new Date(now).toISOString();
  /* Vencido = su hora ya pasó hace más de 15 minutos (típico al
     reabrir la app); si acaba de llegar, es un aviso normal. */
  pending.push({kind:"reminder",title:"Mi Todo · Recordatorio",body:(item.title||"Tienes un elemento pendiente")+(item.date?" · "+dateText(item.date):""),tag:"midia-"+item.id,overdue:Date.parse(item.reminderAt)<now-15*60000});
 }
 if(globalThis.MiDiaReminders&&globalThis.MiDiaReminders.startingSoon){
  const sync=data.settings.calendarSync||{};
  const lead=Number(sync.alarmMinutes)||60;
  const soon=globalThis.MiDiaReminders.startingSoon(data,now,lead);
  sync.notified=sync.notified&&typeof sync.notified==="object"?sync.notified:{};
  for(const item of soon){
   const key=item.kind+":"+item.id+":"+item.date;
   if(sync.notified[key])continue;
   sync.notified[key]=new Date(now).toISOString();
   pending.push({kind:"soon",title:"Mi Todo · Empieza pronto",body:item.title+(item.time?" · "+item.time:""),tag:"midia-soon-"+item.id,overdue:false});
  }
  const todayKey=today();
  sync.notified=globalThis.MiDiaReminders&&globalThis.MiDiaReminders.pruneNotified?globalThis.MiDiaReminders.pruneNotified(sync.notified,todayKey):sync.notified;
  data.settings.calendarSync=sync;
 }
 if(!pending.length)return;
 const hideContent=globalThis.MiDiaReminders&&globalThis.MiDiaReminders.hideNotificationContent?globalThis.MiDiaReminders.hideNotificationContent(data.settings):data.settings.hideNotificationContent!==false;
 const plan=globalThis.MiDiaReminders&&globalThis.MiDiaReminders.planNotifications?globalThis.MiDiaReminders.planNotifications(pending,{hideContent}):pending.map(x=>({title:x.title,body:hideContent?"Tienes un aviso pendiente. Abre Mi Todo para verlo.":x.body,tag:x.tag,grouped:false,count:1}));
 const overdueCount=pending.filter(x=>x.overdue).length;
 for(const note of plan){
  try{
   if("Notification" in window&&Notification.permission==="granted"){
    if("serviceWorker" in navigator){const registration=await navigator.serviceWorker.ready;await registration.showNotification(note.title,{body:note.body,tag:note.tag})}
    else new Notification(note.title,{body:note.body});
   }else toast(note.body);
  }catch(error){toast(note.body)}
 }
 if(overdueCount>=2)toast("Tienes "+overdueCount+" recordatorios vencidos. Revísalos en Inicio o en la Agenda.");
 await save();
}
function registerActivity(){if(!appLocked)lastActivity=Date.now()}
function checkInactivity(){if(appLocked||!dataKey||voiceRecorder||document.visibilityState==="hidden")return;const minutes=Number(data.settings.lockTimeoutMinutes??5);if(minutes>0&&Date.now()-lastActivity>=minutes*60000)showSessionLock()}
let lastRenderedActive=null;function render(){const view=document.getElementById("view");if(!view)return;const screenChanged=lastRenderedActive!==null&&lastRenderedActive!==active;lastRenderedActive=active;const pageHtml=active==="home"?home():active==="modules"?modulesPage():active==="settings"?settingsPage():active==="search"?searchPage():active==="trash"?trashPage():active==="vault"?vaultPage():modulePage(active);view.innerHTML=backBarHtml(active)+((updateAvailableBuild&&!updateDismissed)?updateBannerHtml():"")+listenScreenBarHtml()+pageHtml;if(screenChanged&&document.documentElement.dataset.animations!=="off"){view.classList.remove("view-enter");void view.offsetWidth;view.classList.add("view-enter")}if(active==="home")checkStorageQuotaAlert();if(active==="habits")view.innerHTML+=routinePage()+wellbeingPage();if(active==="sports"){const sportsRoot=view.querySelector("#sportsHubRoot");if(!window.MiDiaSports){sportsRoot.innerHTML='<section class="card"><h2>No se ha podido cargar Deportes</h2><p>El navegador no ha cargado el componente deportivo. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{Promise.resolve(window.MiDiaSports.mount(sportsRoot,data.settings.sportsHub||{},async settings=>{data.settings.sportsHub=settings;await save()},records("sports"),{confirmPlainExport:confirmPlainExport})).catch(error=>{console.error("Módulo Deportes:",error);sportsRoot.innerHTML='<section class="card"><h2>Deportes no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'})}catch(error){console.error("Módulo Deportes:",error);sportsRoot.innerHTML='<section class="card"><h2>Deportes no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="calendar"){const syncRoot=view.querySelector("#calendarSyncRoot");if(syncRoot&&globalThis.MiDiaReminders){try{globalThis.MiDiaReminders.mount(syncRoot,{getData:()=>data,save:save,toast:toast,esc:esc,dateText:dateText,keyDate:keyDate,today:today,confirmPlainExport:confirmPlainExport})}catch(error){console.error("Calendario y recordatorios:",error);syncRoot.innerHTML='<section class="card"><h2>Calendario y recordatorios no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="lottery"){const lotteryRoot=view.querySelector("#lotteryRoot");if(!window.MiDiaLottery){lotteryRoot.innerHTML='<section class="card"><h2>No se ha podido cargar Lotería</h2><p>El navegador no ha cargado el componente de lotería. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaLottery.mount(lotteryRoot,{checks:data.lotteryChecks||[],settings:data.settings.lottery||{},onChecks:async list=>{data.lotteryChecks=list;await save()},onSettings:async s=>{data.settings.lottery=s;await save()},confirm:confirmDialog,toast:toast,money:money,dateText:dateText,esc:esc})}catch(error){console.error("Módulo Lotería:",error);lotteryRoot.innerHTML='<section class="card"><h2>Lotería no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="reports"){const reportsRoot=view.querySelector("#reportsRoot");if(!window.MiDiaReports){reportsRoot.innerHTML='<section class="card"><h2>No se ha podido cargar Informes</h2><p>El navegador no ha cargado el componente de informes. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaReports.mount(reportsRoot,{confirmPlainExport:confirmPlainExport,transactions:data.transactions||[],evaluations:data.evaluations||[],habits:data.habits||[],habitChecks:data.habitChecks||{},healthMetrics:data.healthMetrics||[],money:money,dateText:dateText,esc:esc,toast:toast})}catch(error){console.error("Módulo Informes:",error);reportsRoot.innerHTML='<section class="card"><h2>Informes no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="tarot"){const tarotRoot=view.querySelector("#tarotRoot");if(!window.MiDiaTarot){tarotRoot.innerHTML='<section class="card"><h2>No se ha podido cargar Tarot</h2><p>El navegador no ha cargado el componente de tarot. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{const now=new Date(),ym=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0");const monthShifts=(data.shifts||[]).filter(x=>(x.date||"").slice(0,7)===ym);const nightShifts=monthShifts.filter(x=>/noche/i.test(x.kind||"")||(x.startTime||"")>="20:00").length;const monthExp=(data.transactions||[]).filter(x=>x.type==="Gasto"&&(x.date||"").slice(0,7)===ym).reduce((s,x)=>s+Number(x.amount||0),0);const overdue=(data.tasks||[]).filter(x=>!x.done&&x.date&&x.date<today()).length;const pendingLessons=(data.lessons||[]).filter(x=>x.status==="Asistió"&&x.paid!=="Sí").length;window.MiDiaTarot.mount(tarotRoot,{readings:data.tarotReadings||[],onReadings:async list=>{data.tarotReadings=list;await save()},context:{nightShifts:nightShifts,expensesMonth:monthExp,expensesMonthText:money(monthExp),overdueTasks:overdue,pendingLessons:pendingLessons},confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText})}catch(error){console.error("Módulo Tarot:",error);tarotRoot.innerHTML='<section class="card"><h2>Tarot no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="media"){const r=view.querySelector("#mediaRoot");if(!window.MiDiaMedia){r.innerHTML='<section class="card"><h2>No se ha podido cargar Cine, series y libros</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaMedia.mount(r,{mediaItems:data.mediaItems||[],cinemaVisits:data.cinemaVisits||[],onMediaItems:async list=>{data.mediaItems=list;await save()},onCinemaVisits:async list=>{data.cinemaVisits=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText})}catch(error){console.error("Módulo Cine, series y libros:",error);r.innerHTML='<section class="card"><h2>Cine, series y libros no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="music"){const r=view.querySelector("#musicRoot");if(!window.MiDiaMusic){r.innerHTML='<section class="card"><h2>No se ha podido cargar Mi música</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaMusic.mount(r,{musicItems:data.music||[],onMusicItems:async list=>{data.music=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText,stickerFieldHtml:stickerFieldHtml})}catch(error){console.error("Módulo Mi música:",error);r.innerHTML='<section class="card"><h2>Mi música no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="projects"){const r=view.querySelector("#currencyRoot");if(!window.MiDiaCurrency){r.innerHTML='<section class="card"><h2>No se ha podido cargar el conversor de moneda</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaCurrency.mount(r,{savedRates:data.currencyRates||null,onRates:async bundle=>{data.currencyRates=bundle;await save()},esc:esc,toast:toast})}catch(error){console.error("Conversor de moneda:",error);r.innerHTML='<section class="card"><h2>El conversor de moneda no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="games"){const r=view.querySelector("#gamesRoot");if(!window.MiDiaGames){r.innerHTML='<section class="card"><h2>No se han podido cargar los juegos</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaGames.mount(r,{game:data.sudokuGame||null,onGame:async game=>{data.sudokuGame=game;await save()},decideOptions:data.decideOptions||[],onDecideOptions:async list=>{data.decideOptions=list;await save()},gamesRecords:data.gamesRecords||null,onGamesRecords:async records=>{data.gamesRecords=records;await save()},confirm:confirmDialog,toast:toast,esc:esc})}catch(error){console.error("Módulo Juegos:",error);r.innerHTML='<section class="card"><h2>Los juegos no han podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}if(active==="oposiciones"){const r=view.querySelector("#oposicionesRoot");if(!window.MiDiaQuiz){r.innerHTML='<section class="card"><h2>No se ha podido cargar Oposiciones</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaQuiz.mount(r,{confirm:confirmDialog,toast:toast,esc:esc,modoInicial:"oposiciones",soloOposiciones:true})}catch(error){console.error("Módulo Oposiciones:",error);r.innerHTML='<section class="card"><h2>Oposiciones no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="gas"){const r=view.querySelector("#gasRoot");if(!window.MiDiaGas){r.innerHTML='<section class="card"><h2>No se ha podido cargar Gasolineras</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaGas.mount(r,{favorites:data.gasFavorites||[],onFavorites:async list=>{data.gasFavorites=list;await save()},confirm:confirmDialog,toast:toast,esc:esc})}catch(error){console.error("Módulo Gasolineras:",error);r.innerHTML='<section class="card"><h2>Gasolineras no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="tv"){const r=view.querySelector("#tvRoot");if(!window.MiDiaTv){r.innerHTML='<section class="card"><h2>No se ha podido cargar Cartelera TV</h2><p>El navegador no ha cargado el componente de televisión. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{Promise.resolve(window.MiDiaTv.mount(r,data.settings.tvHub||{},async settings=>{data.settings.tvHub=settings;await save()},{addToAgenda:addTvProgramToAgenda,toast:toast})).catch(error=>{console.error("Módulo Cartelera TV:",error);r.innerHTML='<section class="card"><h2>Cartelera TV no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'})}catch(error){console.error("Módulo Cartelera TV:",error);r.innerHTML='<section class="card"><h2>Cartelera TV no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="house"){const r=view.querySelector("#houseRoot");if(!window.MiDiaHome){r.innerHTML='<section class="card"><h2>No se ha podido cargar Hogar y mantenimiento</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaHome.mount(r,{items:data.homeItems||[],maintenance:data.homeMaintenance||[],onItems:async list=>{const prev=data.homeItems;data.homeItems=list;const ok=await save();if(!ok)data.homeItems=prev;return ok},onMaintenance:async list=>{const prev=data.homeMaintenance;data.homeMaintenance=list;const ok=await save();if(!ok)data.homeMaintenance=prev;return ok},saveAttachment:(file,itemId)=>MiDiaStorage.saveEncryptedAttachment(dataKey,itemId,file),listAttachments:()=>MiDiaStorage.listAllEncryptedAttachments(dataKey),openAttachment:previewAttachment,deleteItemAttachments:itemId=>MiDiaStorage.deleteEncryptedDocumentAttachments(dataKey,itemId),downloadPdf:downloadTextPdf,confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText,moveToTrash:(collection,id)=>moveToTrash(collection,id)})}catch(error){console.error("Módulo Hogar:",error);r.innerHTML='<section class="card"><h2>Hogar y mantenimiento no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="workouts"){const r=view.querySelector("#workoutsRoot");if(!window.MiDiaWorkouts){r.innerHTML='<section class="card"><h2>No se ha podido cargar Mis entrenamientos</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaWorkouts.mount(r,{items:data.workouts||[],healthMetrics:data.healthMetrics||[],onItems:async list=>{data.workouts=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText})}catch(error){console.error("Módulo Entrenamientos:",error);r.innerHTML='<section class="card"><h2>Mis entrenamientos no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="wishlist"){const r=view.querySelector("#wishlistRoot");if(!window.MiDiaWishlist){r.innerHTML='<section class="card"><h2>No se ha podido cargar Lista de deseos</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaWishlist.mount(r,{items:data.wishlist||[],onItems:async list=>{data.wishlist=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,money:money,dateText:dateText})}catch(error){console.error("Módulo Lista de deseos:",error);r.innerHTML='<section class="card"><h2>Lista de deseos no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="courses"){const r=view.querySelector("#coursesRoot");if(!window.MiDiaCourses){r.innerHTML='<section class="card"><h2>No se ha podido cargar Formación y cursos</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaCourses.mount(r,{items:data.courses||[],onItems:async list=>{data.courses=list;return save()},saveAttachment:(file,courseId)=>MiDiaStorage.saveEncryptedAttachment(dataKey,courseId,file),listAttachments:()=>MiDiaStorage.listAllEncryptedAttachments(dataKey),getAttachment:id=>MiDiaStorage.getEncryptedAttachment(dataKey,id),deleteAttachment:id=>MiDiaStorage.deleteEncryptedAttachment(id),deleteCourseAttachments:courseId=>MiDiaStorage.deleteEncryptedDocumentAttachments(dataKey,courseId),indexAttachment:id=>MiDiaStorage.indexEncryptedAttachment(dataKey,id),openAttachment:previewAttachment,downloadAttachment:downloadAttachment,pdfThumbnail:generateTripPdfThumbnail,confirmPlainExport:confirmPlainExport,confirm:confirmDialog,toast:toast,esc:esc,money:money,dateText:dateText})}catch(error){console.error("Módulo Formación y cursos:",error);r.innerHTML='<section class="card"><h2>Formación y cursos no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="tickets"){const r=view.querySelector("#ticketsRoot");if(!window.MiDiaTickets){r.innerHTML='<section class="card"><h2>No se ha podido cargar Entradas y eventos</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaTickets.mount(r,{items:data.tickets||[],onItems:async list=>{data.tickets=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,money:money,dateText:dateText})}catch(error){console.error("Módulo Entradas y eventos:",error);r.innerHTML='<section class="card"><h2>Entradas y eventos no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="year"){const r=view.querySelector("#yearRoot");if(!globalThis.MiDiaYear){r.innerHTML='<section class="card"><h2>No se ha podido cargar Tu año en Mi Todo</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{globalThis.MiDiaYear.mount(r,{data:data,year:yearViewYear,confirmPlainExport:confirmPlainExport,toast:toast,onYear:async y=>{yearViewYear=y;render()},confirm:confirmDialog,toast:toast,esc:esc,money:money,dateText:dateText})}catch(error){console.error("Módulo Tu año en Mi Todo:",error);r.innerHTML='<section class="card"><h2>Tu año en Mi Todo no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="stored"){const r=view.querySelector("#storedRoot");if(!window.MiDiaStored){r.innerHTML='<section class="card"><h2>No se ha podido cargar Dónde guardé…</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaStored.mount(r,{items:data.storedItems||[],onItems:async list=>{data.storedItems=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText})}catch(error){console.error("Módulo Dónde guardé:",error);r.innerHTML='<section class="card"><h2>Dónde guardé… no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="packing"){const r=view.querySelector("#packingRoot");if(!window.MiDiaPacking){r.innerHTML='<section class="card"><h2>No se ha podido cargar Checklist de maleta</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaPacking.mount(r,{lists:data.packingLists||[],trips:records("projects"),onLists:async list=>{data.packingLists=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText})}catch(error){console.error("Módulo Checklist de maleta:",error);r.innerHTML='<section class="card"><h2>Checklist de maleta no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="settings"){renderAutoSnapshots(view.querySelector("#autoSnapshotsRoot"))}
if(active==="classes"){const r=view.querySelector("#classesReportRoot");if(r){if(!window.MiDiaAttendance||!window.MiDiaAttendance.mountReport){r.innerHTML='<section class="card"><h3>Informe de clases</h3><p>No se ha podido cargar el informe. Cierra esta pestaña, vuelve a abrir la app y, si continúa, avísame.</p></section>'}else{try{window.MiDiaAttendance.mountReport(r,{lessons:records("lessons"),students:records("students"),attendance:data.attendance||[],esc:esc,money:money,dateText:dateText,toast:toast,confirmPlainExport:confirmPlainExport,confirm:confirmDialog})}catch(error){console.error("Informe de clases:",error);r.innerHTML='<section class="card"><h3>Informe de clases no ha podido iniciarse</h3><p>'+esc(error?.message||"Error al iniciar el informe")+'</p></section>'}}}}
if(active==="attendance"){const r=view.querySelector("#attendanceRoot");if(!window.MiDiaAttendance){r.innerHTML='<section class="card"><h2>No se ha podido cargar Asistencia en clases</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaAttendance.mount(r,{items:data.attendance||[],lessons:records("lessons"),students:records("students"),onItems:async list=>{data.attendance=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText})}catch(error){console.error("Módulo Asistencia en clases:",error);r.innerHTML='<section class="card"><h2>Asistencia en clases no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="shiftSwaps"){const r=view.querySelector("#shiftSwapsRoot");if(!window.MiDiaShiftSwaps){r.innerHTML='<section class="card"><h2>No se ha podido cargar Intercambio de turnos</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaShiftSwaps.mount(r,{items:data.shiftSwaps||[],onItems:async list=>{data.shiftSwaps=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,dateText:dateText})}catch(error){console.error("Módulo Intercambio de turnos:",error);r.innerHTML='<section class="card"><h2>Intercambio de turnos no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="storePrices"){const r=view.querySelector("#storePricesRoot");if(!window.MiDiaStorePrices){r.innerHTML='<section class="card"><h2>No se ha podido cargar Precios por tienda</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaStorePrices.mount(r,{items:data.storePrices||[],onItems:async list=>{data.storePrices=list;await save()},confirm:confirmDialog,toast:toast,esc:esc,money:money,dateText:dateText})}catch(error){console.error("Módulo Precios por tienda:",error);r.innerHTML='<section class="card"><h2>Precios por tienda no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="audiolibro"){const r=view.querySelector("#audiolibroRoot");if(!window.MiDiaAudiolibro){r.innerHTML='<section class="card"><h2>No se ha podido cargar Audiolibro</h2><p>El navegador no ha cargado el componente. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaAudiolibro.mount(r,{items:data.audiobooks||[],onItems:async list=>{data.audiobooks=list;return save()},saveAttachment:(file,docId)=>MiDiaStorage.saveEncryptedAttachment(dataKey,docId,file),getAttachment:id=>MiDiaStorage.getEncryptedAttachment(dataKey,id),deleteAttachment:id=>MiDiaStorage.deleteEncryptedAttachment(id),attachmentTotals:async()=>globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.attachmentTotals(await MiDiaStorage.listAllEncryptedAttachments(dataKey),records("audiobooks").map(b=>b.attachmentId).filter(Boolean)):null,indexAttachment:id=>MiDiaStorage.indexEncryptedAttachment(dataKey,id),viewPdf:opts=>openPdfAttachmentViewer(opts?.attachmentId,opts),confirm:confirmDialog,toast:toast,esc:esc})}catch(error){console.error("Módulo Audiolibro:",error);r.innerHTML='<section class="card"><h2>Audiolibro no ha podido iniciarse</h2><p>'+esc(error?.message||"Error al iniciar el módulo")+'</p></section>'}}}
if(active==="finance"){const r=document.getElementById("finance96Root");if(r){if(!window.MiDiaFinance96){r.innerHTML='<section class="card"><h3>Reparto de gastos compartidos</h3><p>No se ha podido cargar la liquidación. Cierra esta pestaña, vuelve a abrir la vista previa y, si continúa, avísame.</p></section>'}else{try{window.MiDiaFinance96.mount(r,{transactions:records("transactions").filter(x=>(x.date||"").startsWith(today().slice(0,7))),month:today().slice(0,7),esc:esc,money:money,dateText:dateText,toast:toast})}catch(error){console.error("Liquidación de gastos:",error);r.innerHTML='<section class="card"><h3>Reparto de gastos compartidos</h3><p>No se ha podido mostrar la liquidación ('+esc(error?.message||"error desconocido")+'). Tus gastos no se han tocado.</p></section>'}}}}
if(active==="home"){if(data.settings.homeWidgets?.weather!==false)loadWeather();if(data.settings.homeWidgets?.news!==false)loadNews();maybeCheckLotteryAlerts()}if(active==="modules"&&modulesDirFilter)restoreModulesDirFilter();populateDocumentAttachments()}
function renderPendingAttachmentSummary(form){
 const target=form?.querySelector("[data-pending-attachments]");if(!target)return;
 const files=[...form.querySelectorAll('[name="attachments"]')].flatMap(input=>Array.from(input.files||[])).concat(Array.isArray(form._pendingScanFiles)?form._pendingScanFiles:[]);
 target.innerHTML=files.length?'<div class="pending-attachment-chips">'+files.map(file=>'<span class="pending-attachment-chip">📎 '+esc(file.name)+' · '+esc((file.size/1024).toFixed(0))+' KB</span>').join("")+'</div><small class="muted">'+files.length+' '+plural(files.length,"archivo","archivos")+' preparados. Se cifrarán al guardar el registro.</small>':'<small class="muted">Todavía no has seleccionado archivos para este registro.</small>';
}
function stickerFieldHtml(name,val,opts){const options=(opts&&opts.length?opts:(window.MiDiaStickers?MiDiaStickers.optionsFor("default"):[]));if(!options.length)return '<select name="'+name+'"><option value=""></option></select>';const current=options.includes(val)?val:"";const optHtml=options.map(o=>{const p=window.MiDiaStickers?MiDiaStickers.split(o):{icon:o.split(" ")[0],name:o};return '<label class="sticker-opt"><input type="radio" name="'+name+'" value="'+esc(o)+'" '+(current===o?"checked":"")+'><span>'+esc(p.icon)+'<small>'+esc(p.name)+'</small></span></label>'}).join("");return '<div class="sticker-picker" role="radiogroup" aria-label="Pegatina"><label class="sticker-opt sticker-none"><input type="radio" name="'+name+'" value="" '+(!current?"checked":"")+'><span>🚫<small>Sin pegatina</small></span></label>'+optHtml+"</div>"}
function comboOptions(key,name,opts,val){const o=opts||{},seen=new Set(),out=[];const canon=v=>name==="subject"&&window.MiDiaAttendance&&MiDiaAttendance.canonicalSubject?MiDiaAttendance.canonicalSubject(v):v;const push=v=>{const t=String(canon(v)??"").trim();if(t&&!seen.has(t.toLowerCase())){seen.add(t.toLowerCase());out.push(t)}};(o.presets||[]).forEach(push);const fromCol=o.fromCol||collections[key],fromField=o.fromField||name;records(fromCol).forEach(x=>push(x[fromField]));if(o.alsoCol)records(o.alsoCol).forEach(x=>push(x[o.alsoField||name]));push(val);return out}
/* B-22 (test.105): borrador sin guardar. Al abrir el formulario se
   guarda una foto de sus valores; si al aplicar una actualización
   (que recarga la app) el formulario abierto ha cambiado o tiene
   archivos pendientes, se avisa antes y se puede cancelar para no
   perder el borrador. */
function formSnapshot(form){
 if(!form)return "";
 const parts=[];
 form.querySelectorAll("input,textarea,select").forEach(el=>{
  if(!el.name&&!el.id)return;
  if(el.type==="file"){parts.push((el.name||el.id)+":files="+(el.files?el.files.length:0));return}
  if(el.type==="checkbox"||el.type==="radio"){if(el.checked)parts.push((el.name||el.id)+"="+el.value);return}
  parts.push((el.name||el.id)+"="+el.value);
 });
 if(Array.isArray(form._pendingScanFiles)&&form._pendingScanFiles.length)parts.push("pendingScan="+form._pendingScanFiles.length);
 return parts.join("\n");
}
function hasUnsavedFormChanges(){
 const modal=document.getElementById("modal"),form=document.getElementById("itemForm");
 if(modal&&!modal.hidden&&form){
  if(Array.isArray(form._pendingScanFiles)&&form._pendingScanFiles.length)return true;
  if(typeof form._initialSnapshot==="string"&&formSnapshot(form)!==form._initialSnapshot)return true;
 }
 return false;
}
function openForm(key,id=null){const fields=schemas[key];if(!fields){toast("Formulario no disponible.");return}const col=collections[key],existing=id?records(col).find(x=>x.id===id):null;document.getElementById("modalTitle").textContent=(existing?"Editar ":"Añadir ")+({tasks:"tarea",events:"evento",habits:"hábito",transactions:"movimiento",budgets:"presupuesto",entries:"entrada",memories:"recuerdo",shopping:"producto",meals:"comida",recipes:"receta",students:"alumno",lessons:"clase",projects:"proyecto",documents:"documento",sports:"evento deportivo",shifts:"turno",wellbeing:"registro de bienestar",routines:"rutina",pantry:"producto de despensa",evaluations:"evaluación",dietPlans:"dieta o pauta",goals:"meta",bills:"factura",vacationRequests:"vacaciones"}[key]||"elemento");const form=document.getElementById("itemForm");form._pendingScanFiles=[];form.dataset.key=key;form.dataset.id=id||"";document.getElementById("formFields").innerHTML=fields.map(f=>{const [name,label,type,required,opts]=f,val=existing?.[name]??(type==="date"?(name==="endDate"?"":today()):type==="month"?today().slice(0,7):"");let input=type==="textarea"?'<textarea name="'+name+'" aria-label="'+esc(label)+'" maxlength="5000" '+(required?"required":"")+' >'+esc(val)+'</textarea>':type==="sticker"?stickerFieldHtml(name,val,opts):type==="trips"?'<select name="'+name+'" aria-label="'+esc(label)+'"><option value="">Sin viaje (gasto general)</option>'+records("projects").filter(p=>p.kind==="Viaje").map(p=>'<option value="'+esc(p.id)+'" '+(val===p.id?"selected":"")+' >'+esc(p.title)+'</option>').join("")+'</select>':type==="combo"?(()=>{const o=opts||{},options=comboOptions(key,name,o,val),current=String(val??"")||String(o.default??"");return '<select name="'+name+'" aria-label="'+esc(label)+'" data-combo="'+name+'" data-combo-type="'+(o.inputType||"text")+'"'+(required?' data-required="1"':"")+'><option value="">— Elige —</option>'+options.map(v=>'<option value="'+esc(v)+'" '+(current===v?"selected":"")+'>'+esc(v)+(o.suffix||"")+'</option>').join("")+'<option value="__otro__">✏️ Otro… (escribir)</option></select>'})():type==="select"?'<select name="'+name+'" aria-label="'+esc(label)+'">'+(opts||[]).map(o=>'<option '+(val===o?"selected":"")+' >'+esc(o)+'</option>').join("")+'</select>':'<input name="'+name+'" aria-label="'+esc(label)+'" type="'+type+'" value="'+esc(val)+'" '+(type==="text"||type==="tel"||type==="email"?'maxlength="200" ':"")+(required?"required":"")+' '+(["date","time","datetime-local","month"].includes(type)?'lang="es-ES" ':"")+(type==="number"?(name==="latitude"?'min="-90" max="90" step="any"':name==="longitude"?'min="-180" max="180" step="any"':'min="0" step="0.01"'):"")+' >';return '<div class="field '+(type==="textarea"||type==="sticker"?"full":"")+'"><label>'+esc(label)+(required?" *":"")+'</label>'+input+'</div>'}).join("")+'<div class="field"><label>Etiquetas</label><input name="tags" aria-label="Etiquetas" maxlength="200" value="'+esc(existing?.tags||"")+'" placeholder="Ej. personal, urgente, verano"></div><div class="field"><label>Favorito</label><select name="favorite" aria-label="Favorito"><option value="" '+(!existing?.favorite?"selected":"")+ '>No</option><option value="Sí" '+(existing?.favorite?"selected":"")+ '>Sí</option></select></div>'+'<section class="field full universal-attachments"><label>Fotografías y documentos de apoyo</label><div class="attachment-input-actions"><label class="btn secondary attachment-pick" for="documentAttachments">＋ Añadir desde Fotos / Archivos</label><label class="btn secondary attachment-pick" for="documentScanCapture">▣ Escanear con cámara</label><label class="btn secondary attachment-pick" for="documentPdfCapture">▤ Crear PDF multipágina</label></div><input id="documentPdfCapture" type="file" accept="image/*" multiple hidden><input id="documentAttachments" name="attachments" type="file" accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt" multiple hidden '+(key==="dietPlans"?'data-diet-photo="true"':'')+'><input id="documentScanCapture" name="scanCapture" type="file" accept="image/*" capture="environment" hidden><small class="muted">Adjunta varias imágenes o archivos, o captura un documento con la cámara trasera. Después podrás ajustar las esquinas y corregir la perspectiva.</small><div class="pending-attachments" data-pending-attachments aria-live="polite"><small class="muted">Todavía no has seleccionado archivos para este registro.</small></div><small class="md-scan-pending" data-scan-status aria-live="polite"></small></section>';if(key==="dietPlans"){document.getElementById("formFields").insertAdjacentHTML("beforeend",'<div class="field full"><small class="muted">🛒 Al guardar la dieta con su foto o PDF, toca «Ingredientes a la compra» en su tarjeta: leeré los ingredientes en este dispositivo y te enseñaré una vista previa editable antes de añadirlos a la lista de la compra.</small></div>')}if(key==="tasks"||key==="events"){document.getElementById("formFields").insertAdjacentHTML("beforeend",'<div class="field full"><button type="button" class="btn secondary" data-action="form-ics">📅 Añadir a Apple Calendar</button><small class="muted">Genera el archivo .ics de esta '+(key==="tasks"?"tarea":"cita")+'; ábrelo para añadirlo a Calendario. Una app web no puede escribir directamente en Apple Calendar.</small></div>')}if(key==="places"&&window.MiDiaPlacesMap&&window.MiDiaPlacesMap.attachCoordHelpers){try{window.MiDiaPlacesMap.attachCoordHelpers(form,{toast:toast,autoFill:!existing})}catch(e){console.warn(e)}}document.getElementById("modal").hidden=false;form._initialSnapshot=formSnapshot(form);if(window.matchMedia&&matchMedia("(pointer:fine)").matches){const first=form.querySelector("input:not([type=hidden]),select,textarea");if(first)first.focus({preventScroll:true})}}
function closeModal(){document.getElementById("modal").hidden=true}
/* --- Detalles de partido y de evento (test.99) ---
   Diálogo propio de la app (#detailDialog en index.html), nunca confirm()
   ni prompt() nativos. El diálogo vive fuera de #view, así que render()
   no lo cierra al guardar. */
let detailDialogContext=null;
function openDetailDialog(title,bodyHtml,actionsHtml){const node=document.getElementById("detailDialog");if(!node){toast("No se pudo abrir el detalle.");return false}document.getElementById("detailDialogTitle").textContent=title;document.getElementById("detailDialogBody").innerHTML=bodyHtml;document.getElementById("detailDialogActions").innerHTML=actionsHtml;node.hidden=false;node.onclick=e=>{if(e.target===node)closeDetailDialog()};return true}
function closeDetailDialog(){const node=document.getElementById("detailDialog");if(node)node.hidden=true;detailDialogContext=null}
function detailRows(rows){return '<dl class="detail-rows">'+rows.filter(r=>r&&String(r[1]||"").trim()!=="").map(r=>'<div><dt>'+esc(r[0])+'</dt><dd>'+r[1]+'</dd></div>').join("")+'</dl>'}
function findMatch(id){return findMatchById(id,(data.settings.sportsHub||{}).cache||{},records("sports"))}
function openMatchDetail(matchId){const m=findMatch(matchId);if(!m){toast("No se encontró el partido. Abre Deportes para volver a consultar el calendario.");return}const linked=linkedEventForMatch(records("events"),m.id);const dateKey=matchDateKey(m),time=matchTimeText(m);const rows=[["Fecha",esc(dateKey?dateText(dateKey):"Fecha por confirmar")],["Hora",esc(time||"Hora por confirmar")],["Competición",esc(m.competition||"Competición sin indicar")],["Estadio",esc(matchVenueText(m)||"Estadio por confirmar")],["Estado",esc(m.status||"Estado por confirmar")],["Resultado",esc(m.result||"")],["Fuente",m.url?'<a href="'+safeHttpUrl(m.url)+'" target="_blank" rel="noopener noreferrer">'+esc(m.source||"Fuente")+' ↗</a>':esc(m.source||"")]];let body=detailRows(rows);if(Array.isArray(m.sessions)&&m.sessions.length)body+='<h3 class="detail-sub">Sesiones</h3><ul class="detail-list">'+m.sessions.map(s=>'<li>'+esc(s.name||"Sesión")+' · '+esc(s.date?new Date(s.date).toLocaleString("es-ES",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"")+'</li>').join("")+'</ul>';detailDialogContext={kind:"match",id:m.id};const actions=(linked?'<button type="button" class="btn primary" data-match-view-agenda="'+esc(m.id)+'">Ver en Agenda</button>':'<button type="button" class="btn primary" data-match-add-agenda="'+esc(m.id)+'">＋ Añadir a Agenda</button>')+'<button type="button" class="btn secondary" data-match-view-sports="'+esc(m.id)+'">Ver en Deportes</button><button type="button" class="btn secondary" data-detail-close>Cerrar</button>';openDetailDialog(matchTitle(m),body,actions)}
async function addTvProgramToAgenda(program){if(!program||!program.title||!program.dateKey){toast("No se pudo añadir el programa: faltan los datos.");return}const existing=records("events").find(e=>e.title===program.title&&e.date===program.dateKey&&e.time===(program.time||""));if(existing){toast("Este programa ya está en tu Agenda.");return}const ev={id:(crypto.randomUUID?crypto.randomUUID():"tv-"+Date.now()),createdAt:new Date().toISOString(),title:program.title,date:program.dateKey,time:program.time||"",endTime:program.endTime||"",place:program.channelName||"",category:"TV",notes:[program.desc||"",program.channelName?("Canal: "+program.channelName):"","Cartelera TV"].filter(Boolean).join(" · ")};records("events").push(ev);if(!await save()){data.events=records("events").filter(x=>x.id!==ev.id);toast("No se pudo guardar el programa en la Agenda.");return}toast("Programa añadido a la Agenda.")}
async function addMatchToAgenda(matchId){const m=findMatch(matchId);if(!m){toast("No se encontró el partido.");return}const existing=linkedEventForMatch(records("events"),m.id);if(existing){toast("Este partido ya está en tu Agenda.");openMatchDetail(matchId);return}const fields=buildMatchEvent(m);if(!fields||!fields.date){toast("No se pudo añadir el partido: falta la fecha.");return}const ev={id:(crypto.randomUUID?crypto.randomUUID():"match-"+Date.now()),createdAt:new Date().toISOString(),title:fields.title,date:fields.date,time:fields.time||"",place:fields.place||"",category:fields.category,notes:fields.notes||"",matchId:fields.matchId};records("events").push(ev);if(!await save()){data.events=records("events").filter(x=>x.id!==ev.id);toast("No se pudo guardar el partido en la Agenda.");return}render();openMatchDetail(matchId);toast("Partido añadido a la Agenda.")}
function showEventInAgenda(ev){if(!ev){toast("No se encontró el evento.");return}closeDetailDialog();calendarDate=new Date(ev.date+"T12:00:00");calendarMode="day";setActive("calendar").then(moved=>{if(!moved||active!=="calendar")return;highlightedEventId=ev.id;render();const el=document.querySelector("[data-event-highlight]");if(el)el.scrollIntoView({block:"center",behavior:"smooth"})})}
function openEventDetail(eventId){const x=records("events").find(e=>e.id===eventId);if(!x){toast("No se encontró el evento.");return}const linked=x.matchId?findMatch(x.matchId):null;const rows=[["Fecha",esc(x.date?dateText(x.date):"Fecha por confirmar")],["Hora",esc([formatTime24(x.time),formatTime24(x.endTime)].filter(Boolean).join(" – ")||"Sin hora")],["Categoría",esc(x.category||"")],["Lugar",esc(x.place||"")],["Notas",esc(x.notes||"")],["Partido vinculado",linked?esc(matchTitle(linked)):(x.matchId?"Partido guardado en Deportes":"")]];detailDialogContext={kind:"event",id:x.id};const actions='<button type="button" class="btn primary" data-event-view-agenda="'+esc(x.id)+'">Ver en Agenda</button>'+(linked?'<button type="button" class="btn secondary" data-event-view-match="'+esc(x.matchId)+'">Ver partido</button>':"")+'<button type="button" class="btn secondary" data-event-edit="'+esc(x.id)+'">Editar</button><button type="button" class="btn secondary" data-detail-close>Cerrar</button>';openDetailDialog(x.title,detailRows(rows),actions)}

/* Auditoría test.160: TODO borrado de registros pasa por la papelera
   de 30 días (antes los módulos 149-155 e inventario borraban
   definitivo, contra lo que promete la propia papelera). Los adjuntos
   se conservan hasta el vaciado/caducidad, que sí los elimina. */
async function moveToTrash(col,id,extra){
 const a=records(col),x=a.find(z=>z.id===id);
 if(!x)return false;
 const previousTrash=data.trash.slice(),previousCol=data[col];
 data.trash.push({collection:col,item:x,deletedAt:new Date().toISOString(),...(extra||{})});
 data[col]=a.filter(z=>z.id!==id);
 if(!await save()){data[col]=previousCol;data.trash=previousTrash;return false}
 return true;
}
async function removeItem(k,id){const col=collections[k]||k;const a=records(col),x=a.find(z=>z.id===id);if(!x){toast("No se encontró el elemento. Es posible que ya se hubiera eliminado.");return false}const ok=await confirmDialog("¿Mover este elemento a la papelera? Podrás recuperarlo durante 30 días; después se eliminará definitivamente de forma automática.","Eliminar elemento");if(!ok)return false;if(!await moveToTrash(col,id)){toast("No se pudo guardar el cambio. El elemento y sus adjuntos siguen conservados.");return false}render();toast("Movido a la papelera: puedes recuperarlo durante 30 días.");return true}
/* Claves propias en localStorage (test.101, A-12): la copia antigua sin
   cifrar (midia20_data), los tipos de cambio (mi-dia-currency-rates-v1)
   y las mejores puntuaciones de los juegos (mi-dia-memory-best,
   mi-dia-quiz-best). El borrado es total, así que van todas fuera. */
const WIPE_LOCAL_STORAGE_KEYS=["midia20_data","mi-dia-currency-rates-v1","mi-dia-memory-best","mi-dia-quiz-best","mi-dia-quiz-best-oposiciones","mi-dia-quiz-review-oposiciones","mi-dia-quiz-estudio-oposiciones","mi-dia-palabra-diaria-v1","mi-dia-palabra-literaria-v1","mi-dia-games-best-v1","mi-todo-news-circuit-v1"];
/* Borra el registro de seguridad (keyEnvelope, clave "auth" del store
   "security") antes del deleteDatabase, para que la contraseña maestra
   no sobreviva si el borrado de la base queda bloqueado (test.101, A-14).
   db.js no expone esta operación, así que se abre la base directamente:
   una transacción de escritura funciona aunque otra pestaña la tenga
   abierta; solo deleteDatabase se bloquea. */
function deleteSecurityRecord(){
 return new Promise((resolve,reject)=>{
  let req;try{req=indexedDB.open("mi-dia-2-0-local")}catch(error){reject(error);return}
  req.onerror=()=>reject(req.error||new Error("No se pudo abrir la base local."));
  req.onblocked=()=>reject(new Error("La base local está bloqueada por otra pestaña."));
  req.onsuccess=()=>{const db=req.result;try{if(!db.objectStoreNames.contains("security")){db.close();resolve(true);return}const tx=db.transaction("security","readwrite");tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{db.close();reject(tx.error||new Error("No se pudo borrar el registro de seguridad."))};tx.onabort=()=>{db.close();reject(tx.error||new Error("No se pudo borrar el registro de seguridad."))};tx.objectStore("security").delete("auth")}catch(error){try{db.close()}catch{}reject(error)}};
 });
}
/* B-06 (test.103): borra TODO el store "privateVault" (config y entradas)
   con una transacción de escritura directa antes del deleteDatabase, igual
   que deleteSecurityRecord. Así la bóveda se borra aunque no se haya
   desbloqueado en esta sesión y vaultEntries esté vacío. */
function deletePrivateVaultStore(){
 return new Promise((resolve,reject)=>{
  let req;try{req=indexedDB.open("mi-dia-2-0-local")}catch(error){reject(error);return}
  req.onerror=()=>reject(req.error||new Error("No se pudo abrir la base local."));
  req.onblocked=()=>reject(new Error("La base local está bloqueada por otra pestaña."));
  req.onsuccess=()=>{const db=req.result;try{if(!db.objectStoreNames.contains("privateVault")){db.close();resolve(true);return}const tx=db.transaction("privateVault","readwrite");tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{db.close();reject(tx.error||new Error("No se pudo borrar la bóveda privada."))};tx.onabort=()=>{db.close();reject(tx.error||new Error("No se pudo borrar la bóveda privada."))};tx.objectStore("privateVault").clear()}catch(error){try{db.close()}catch{}reject(error)}};
 });
}
async function wipeAllData(){
 const first=await confirmDialog("Vas a borrar TODOS los datos de esta instalación: registros, papelera, archivos adjuntos, notas de voz, datos de salud importados y bóveda privada. También se eliminará la contraseña maestra. ¿Quieres continuar?","Borrar todos los datos");
 if(!first)return false;
 const second=await confirmDialog("Última confirmación: esta acción no se puede deshacer. Si no tienes una copia cifrada, perderás los datos para siempre. ¿Borrar todo ahora?","Confirmación final");
 if(!second)return false;
 const password=await requestBackupPassword("Borrar todos los datos","Introduce tu contraseña maestra para confirmar el borrado total. Esta acción no se puede deshacer.","Borrar todos los datos");
 if(password===null){toast("Borrado cancelado. No se ha eliminado nada.");return false}
 try{if(typeof MiDiaSecurity.verifyMasterPassword==="function")await MiDiaSecurity.verifyMasterPassword(password);else{const config=await MiDiaStorage.getSecurityConfig();if(config?.keyEnvelope)await MiDiaCrypto.unwrapDataKey(config.keyEnvelope,password)}}catch(error){toast(error?.message&&/Demasiados intentos/.test(error.message)?error.message:"La contraseña maestra no es correcta. No se ha borrado nada.");return false}
 const failures=[];
 try{await MiDiaStorage.clearSnapshotAndIndexRecordsForWipe()}catch(error){console.warn("Borrado de instantáneas:",error);toast("No se han podido borrar las instantáneas internas, así que no se ha borrado nada más. Cierra las demás pestañas de Mi Todo y repite el borrado.");return false}
 try{await MiDiaStorage.clearEncryptedAttachments()}catch(error){console.warn("Borrado de adjuntos:",error);failures.push("archivos adjuntos")}
 let vaultFailed=false;
 for(const entry of vaultEntries||[]){try{await MiDiaStorage.deletePrivateVaultEntry(entry.id)}catch(error){console.warn("Borrado de entrada de bóveda:",error);vaultFailed=true}}
 vaultEntries=[];if(vaultRevealed)vaultRevealed.clear();
 try{await deletePrivateVaultStore()}catch(error){console.warn("Borrado de la bóveda privada:",error);vaultFailed=true}
 if(vaultFailed)failures.push("bóveda privada");
 for(const key of WIPE_LOCAL_STORAGE_KEYS){try{localStorage.removeItem(key)}catch(error){console.warn("Borrado de datos locales:",error);if(!failures.includes("datos locales sin cifrar"))failures.push("datos locales sin cifrar")}}
 /* Auditoría test.147: las posiciones de escucha de oposiciones viven
    en claves por tema (mi-dia-quiz-audio-temaN) y el borrado total no
    las alcanzaba; se barren por prefijo recogiendo primero las claves. */
 try{const audioKeys=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith("mi-dia-quiz-audio-tema"))audioKeys.push(k)}for(const k of audioKeys)localStorage.removeItem(k)}catch(error){console.warn("Borrado de posiciones de escucha:",error);if(!failures.includes("datos locales sin cifrar"))failures.push("datos locales sin cifrar")}
 try{await deleteSecurityRecord()}catch(error){console.warn("Borrado del registro de seguridad:",error);failures.push("registro de seguridad")}
 data=defaults();
 try{await MiDiaStorage.saveEncryptedData(dataKey,JSON.parse(JSON.stringify(data)))}catch(error){console.warn("Borrado de datos:",error);failures.push("datos cifrados")}
 let dbBlocked=false;
 try{await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase("mi-dia-2-0-local");req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error||new Error("No se pudo borrar la base local."));req.onblocked=()=>{dbBlocked=true;reject(new Error("La base local está bloqueada por otra pestaña."))}})}catch(error){console.warn("Borrado de base local:",error);failures.push(dbBlocked?"base local (otra pestaña abierta)":"base local")}
 if(failures.length){toast("No se pudieron borrar: "+failures.join(", ")+". Cierra las demás pestañas de Mi Todo y repite el borrado.");return false}
 toast("Todos los datos han sido borrados de este dispositivo.");
 setTimeout(()=>location.reload(),600);
 return true;
}
async function deleteTrashEntryAttachments(entry){
 if(entry?.item?.id)await MiDiaStorage.deleteEncryptedDocumentAttachments(dataKey,entry.item.id);
 if(entry?.collection==="projects")for(const child of entry.item?.planItems||[])if(child?.id)await MiDiaStorage.deleteEncryptedDocumentAttachments(dataKey,child.id);
}
async function purgeTrashEntry(index){
 const entry=data.trash[index];if(!entry)return false;
 const previous=data.trash.slice();data.trash.splice(index,1);
 if(!await save()){data.trash=previous;throw new Error("No se pudo guardar la eliminación. Los archivos adjuntos se han conservado.");}
 await deleteTrashEntryAttachments(entry);return true;
}
async function purgeAllTrash(){
 const previous=data.trash.slice();data.trash=[];
 if(!await save()){data.trash=previous;throw new Error("No se pudo guardar el vaciado. Se han conservado los archivos adjuntos.");}
 let failed=0;
 for(const entry of previous){try{await deleteTrashEntryAttachments(entry)}catch(error){failed++;console.warn("Limpieza de adjuntos de papelera:",error)}}
 return {removed:previous.length,failed};
}
function requestBackupPassword(title,description,submitLabel){
  const node=document.getElementById("backupPasswordGate");
  if(!node)return Promise.reject(new Error("No se encuentra el diálogo de contraseña."));
  return new Promise(resolve=>{
    node.hidden=false;
    node.innerHTML='<section class="security-panel" role="dialog" aria-modal="true" aria-labelledby="backupPasswordTitle"><div class="security-mark">⌑</div><p class="eyebrow">COPIA DE SEGURIDAD CIFRADA</p><h1 id="backupPasswordTitle">'+esc(title)+'</h1><p class="security-copy">'+esc(description)+'</p><form id="backupPasswordForm" autocomplete="off" novalidate><label class="security-field"><span>Contraseña maestra</span><input id="backupPasswordInput" type="password" maxlength="256" required autocomplete="current-password" autocapitalize="off" spellcheck="false"></label><small class="security-hint">Mínimo 12 caracteres. No se guarda.</small><div class="toolbar"><button class="btn secondary" type="button" id="backupPasswordCancel">Cancelar</button><button class="btn primary" type="submit">'+esc(submitLabel)+'</button></div></form></section>';
    const finish=value=>{node.hidden=true;node.replaceChildren();resolve(value)};
    document.getElementById("backupPasswordCancel").addEventListener("click",()=>finish(null),{once:true});
    document.getElementById("backupPasswordForm").addEventListener("submit",event=>{event.preventDefault();finish(document.getElementById("backupPasswordInput").value)},{once:true});
    document.getElementById("backupPasswordInput").focus();
  });
}
async function checkRestoreStorageCapacity(next){
  const storage=navigator.storage;
  if(!storage||typeof storage.estimate!=="function")return {checked:false};
  let estimate;
  try{estimate=await storage.estimate()}catch{return {checked:false}}
  const quota=Number(estimate?.quota),usage=Number(estimate?.usage);
  if(!Number.isFinite(quota)||!Number.isFinite(usage)||quota<=0||usage<0||usage>quota)return {checked:false};
  const attachmentBytes=next.attachments.reduce((sum,item)=>sum+item.blob.size,0);
  const dataBytes=new Blob([JSON.stringify(next.data)]).size;
  const required=Math.ceil(attachmentBytes*2.5+dataBytes*2+5*1024*1024);
  const available=quota-usage;
  if(available<required){
    const mb=value=>(value/1024/1024).toFixed(1).replace(".",",");
    throw new Error("No hay espacio local suficiente para restaurar con margen de seguridad. La copia necesita aproximadamente "+mb(required)+" MB y el navegador indica "+mb(available)+" MB libres. Libera espacio y vuelve a intentarlo. Los datos actuales no se han modificado.");
  }
  return {checked:true,requiredBytes:required,availableBytes:available};
}
async function loadBackupAttachmentsForExport(key){
  const metadata=await MiDiaStorage.listAllEncryptedAttachments(key);
  const audiobookIds=(data.audiobooks||[]).map(b=>b.attachmentId).filter(Boolean);
  const plan=globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.planPartialBackup?globalThis.MiDiaBackup97.planPartialBackup(metadata,{audiobookAttachmentIds:audiobookIds}):null;
  if(!plan){const informe=await MiDiaStorage.getAllEncryptedAttachmentsWithReport(key);return {...informe,plan:null}}
  const informe=await MiDiaStorage.getEncryptedAttachmentsByIds(key,plan.includedIds);
  return {...informe,plan};
}
async function confirmPartialBackupPlan(plan,title,action){
  if(!plan||!plan.partial)return true;
  const ok=await confirmDialog(globalThis.MiDiaBackup97.partialBackupWarningText(plan),title||"Copia parcial declarada",action||"Crear copia igualmente");
  if(!ok)toast("Copia cancelada. No se ha creado ningún archivo.");
  return ok;
}
function downloadBackupPack(pack,filename){const blob=new Blob([JSON.stringify(pack)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
function isValidBase64(value){
 if(typeof value!=="string"||value.length%4!==0)return false;
 const padding=value.endsWith("==")?2:value.endsWith("=")?1:0,dataLength=value.length-padding;
 for(let i=0;i<dataLength;i++){const code=value.charCodeAt(i);if(!((code>=65&&code<=90)||(code>=97&&code<=122)||(code>=48&&code<=57)||code===43||code===47))return false}
 for(let i=dataLength;i<value.length;i++)if(value.charCodeAt(i)!==61)return false;
 return !((padding===2&&dataLength%4!==2)||(padding===1&&dataLength%4!==3));
}
function base64ToBlob(value,type){const binary=atob(value),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return new Blob([bytes],{type:type||"application/octet-stream"})}
async function backup(){
  try{
    if(await saveQueue===false)throw new Error("Hay cambios que no se han podido guardar. No se creará una copia incompleta.");
    const password=await requestBackupPassword("Crear una copia cifrada","Confirma tu contraseña maestra para proteger el archivo de copia.","Crear copia");
    if(password===null)return;
    const snapshot=JSON.parse(JSON.stringify(data));
    const informe=await loadBackupAttachmentsForExport(dataKey);
    if(!(await confirmPartialBackupPlan(informe.plan)))return;
    const pack=await MiDiaSecurity.exportEncryptedBackup(password,snapshot,informe.items,{quarantine:informe.quarantined,partialBackup:informe.plan&&globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.partialBackupDeclaration(informe.plan):null,excludedAttachments:[...(informe.missingIds||[]).map(id=>({id,reason:"ya no está en este dispositivo"})),...(informe.overflowIds||[]).map(id=>({id,reason:"adjunto fuera del límite de 5000 archivos por copia"}))]});
    if(informe.quarantined.length)toast("La copia excluye "+informe.quarantined.length+" "+plural(informe.quarantined.length,"registro","registros")+""+" "+plural(informe.quarantined.length,"dañado","dañados")+" en cuarentena,"+" "+plural(informe.quarantined.length,"declarado","declarados")+" dentro de la propia copia.");
    downloadBackupPack(pack,"mi-todo-copia-cifrada-"+today()+".json");
    if(await confirmDialog("La descarga se ha iniciado. Comprueba que el archivo «mi-todo-copia-cifrada-"+today()+".json» aparece en Archivos y que puedes conservarlo. ¿Has comprobado que está guardado?","Confirmar copia guardada","Sí, está guardada")){const previousBackupAt=data.settings.lastBackupAt||"",previousFilesCopyAt=data.settings.lastFilesCopyAt||"";globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.markBackupConfirmed(data.settings):(data.settings.lastBackupAt=new Date().toISOString(),data.settings.lastFilesCopyAt=data.settings.lastBackupAt);if(await save()){toast("Copia confirmada. Se ha actualizado el recordatorio.");}else{data.settings.lastBackupAt=previousBackupAt;data.settings.lastFilesCopyAt=previousFilesCopyAt;toast("La copia se ha descargado, pero no se pudo guardar la fecha del recordatorio.");}}else{toast("No se ha actualizado el recordatorio. Comprueba y guarda la copia cuando puedas.");}
  }catch(error){
    console.error("Copia cifrada:",error);
    toast(error?.message||"No se pudo crear la copia cifrada.");
  }
}
function prepareBackup(raw){if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Formato incorrecto");const candidate=raw.app==="Mi Todo"||raw.app==="Mi Día 2.0"?raw.data:raw;if(!candidate||typeof candidate!=="object"||Array.isArray(candidate))throw Error("No contiene datos");const base=defaults(),clean=defaults();for(const key of Object.keys(base)){if(key==="settings"||key==="habitChecks"||key==="habitReminders"||key==="routineChecks"||key==="medicineChecks")continue;if(candidate[key]!==undefined){if(key==="favoriteQuotes"){if(!Array.isArray(candidate[key])||candidate[key].some(x=>typeof x!=="string"))throw Error("Favoritos no válidos");clean.favoriteQuotes=[...new Set(candidate[key])];continue}if(key==="sudokuGame"||key==="currencyRates"||key==="gamesRecords"){if(candidate[key]!==null&&(!candidate[key]||typeof candidate[key]!=="object"||Array.isArray(candidate[key])))throw Error("Estado no válido: "+key);clean[key]=candidate[key];continue}if(!Array.isArray(candidate[key])||candidate[key].some(x=>!x||typeof x!=="object"||Array.isArray(x)))throw Error("Colección no válida: "+key);const seenIds=new Set();clean[key]=candidate[key].map(x=>{if(x.id!==undefined&&(typeof x.id!=="string"||!x.id||x.id.length>256||/[\u0000-\u001f]/.test(x.id)))throw Error("Identificador no válido en "+key);if(x.id!==undefined){if(seenIds.has(x.id))throw Error("Identificador duplicado en "+key);seenIds.add(x.id)}const item={...x};for(const[fk,fv]of Object.entries(item)){if(fv&&typeof fv==="object"){const scalarArray=Array.isArray(fv)&&fv.every(v=>v===null||typeof v!=="object");if(!scalarArray&&!["steps","ocrPages","stages","items","planItems","attachments"].includes(fk))item[fk]=Array.isArray(fv)?[]:""}}return item})}}
if(candidate.settings!==undefined){if(!candidate.settings||typeof candidate.settings!=="object"||Array.isArray(candidate.settings))throw Error("Ajustes no válidos");clean.settings={...base.settings,...candidate.settings}}
if(candidate.habitChecks!==undefined){if(!candidate.habitChecks||typeof candidate.habitChecks!=="object"||Array.isArray(candidate.habitChecks))throw Error("Hábitos no válidos");clean.habitChecks=candidate.habitChecks}if(candidate.habitReminders!==undefined){if(!candidate.habitReminders||typeof candidate.habitReminders!=="object"||Array.isArray(candidate.habitReminders))throw Error("Recordatorios de hábitos no válidos");clean.habitReminders=candidate.habitReminders}if(candidate.routineChecks!==undefined){if(!candidate.routineChecks||typeof candidate.routineChecks!=="object"||Array.isArray(candidate.routineChecks))throw Error("Seguimiento de rutinas no válido");clean.routineChecks=candidate.routineChecks}if(candidate.medicineChecks!==undefined){if(!candidate.medicineChecks||typeof candidate.medicineChecks!=="object"||Array.isArray(candidate.medicineChecks))throw Error("Historial de medicinas no válido");clean.medicineChecks=candidate.medicineChecks}
const trashBefore=clean.trash.length;clean.trash=clean.trash.filter(x=>x&&typeof x==="object"&&x.item&&typeof x.item==="object"&&!Array.isArray(x.item)&&typeof x.collection==="string"&&Array.isArray(clean[x.collection]));const discardedTrash=trashBefore-clean.trash.length;/* B-15 (test.105): las colecciones que esta versión no conoce no se descartan en silencio: se cuentan y se declaran en el resultado de la restauración. Solo se guarda el nombre de la colección (recortado) y cuántos elementos traía, nunca su contenido. */const discardedCollections=Object.keys(candidate).filter(key=>!(key in base)).slice(0,50).map(key=>({name:String(key).slice(0,60),count:Array.isArray(candidate[key])?candidate[key].length:null}));
const rawFiles=raw.app==="Mi Todo"||raw.app==="Mi Día 2.0"?(raw.attachments||[]):[];if(!Array.isArray(rawFiles)||rawFiles.length>5000)throw Error("La lista de archivos adjuntos no es válida o supera 5.000 archivos");const seen=new Set();let totalBytes=0,totalEncoded=0;const attachments=rawFiles.map(x=>{if(!x||typeof x!=="object"||typeof x.id!=="string"||!x.id||x.id.length>256||typeof x.documentId!=="string"||!x.documentId||x.documentId.length>256||typeof x.data!=="string"||seen.has(x.id))throw Error("Hay un archivo adjunto inválido o duplicado");const name=String(x.name||"archivo"),type=String(x.type||"application/octet-stream"),createdAt=String(x.createdAt||new Date().toISOString());if(name.length>255||type.length>128||createdAt.length>64||x.data.length>70*1024*1024||!isValidBase64(x.data))throw Error("Los metadatos o el contenido de un adjunto no son válidos");seen.add(x.id);totalEncoded+=x.data.length;if(totalEncoded>55*1024*1024)throw Error("El tamaño codificado de los adjuntos supera el límite de 55 MB");const blob=base64ToBlob(x.data,type);if(x.size!==undefined&&(!Number.isSafeInteger(x.size)||x.size<0||x.size!==blob.size))throw Error("El tamaño declarado de un adjunto no coincide con su contenido");totalBytes+=blob.size;if(!Number.isSafeInteger(totalBytes)||totalBytes>40*1024*1024)throw Error("La copia supera el límite de 40 MB de archivos adjuntos");return {id:x.id,documentId:x.documentId,name,type,size:blob.size,createdAt,blob}});const partialBackup=globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.sanitizePartialBackupDeclaration?globalThis.MiDiaBackup97.sanitizePartialBackupDeclaration(raw.partialBackup):null;return {data:clean,attachments,partialBackup,report:{discardedCollections,discardedTrash}}}

function buildSingleIcs(item){const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");const escIcs=v=>String(v??"").replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Mi Todo//ES","CALSCALE:GREGORIAN","METHOD:PUBLISH","BEGIN:VEVENT","UID:"+escIcs(item.id||Date.now())+"@mi-dia","DTSTAMP:"+stamp];const reminder=String(item.reminderAt||"");if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(reminder)){const start=reminder.replace(/[-:]/g,"").slice(0,13)+"00";lines.push("DTSTART;TZID=Europe/Madrid:"+start);const end=new Date(reminder);end.setHours(end.getHours()+1);lines.push("DTEND;TZID=Europe/Madrid:"+keyDate(end).replace(/-/g,"")+"T"+String(end.getHours()).padStart(2,"0")+String(end.getMinutes()).padStart(2,"0")+"00");lines.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+escIcs(item.title||"Recordatorio"),"TRIGGER:PT0M","END:VALARM")}else if(item.date){const next=new Date(item.date+"T12:00:00");next.setDate(next.getDate()+1);lines.push("DTSTART;VALUE=DATE:"+item.date.replace(/-/g,""),"DTEND;VALUE=DATE:"+keyDate(next).replace(/-/g,""))}lines.push("SUMMARY:"+escIcs(item.title||"Tarea"));if(item.notes)lines.push("DESCRIPTION:"+escIcs(item.notes));lines.push("END:VEVENT","END:VCALENDAR");return lines.join("\r\n")}
async function shareFormIcs(){const f=document.getElementById("itemForm");if(!f)return;if(!(await confirmPlainExport("el archivo .ics de esta tarea o cita"))){toast("Exportación cancelada. No se ha generado ningún archivo.");return}const fd=new FormData(f),item={id:f.dataset.id||("tarea-"+Date.now()),title:String(fd.get("title")||"").trim(),date:String(fd.get("date")||""),reminderAt:String(fd.get("reminderAt")||""),notes:String(fd.get("notes")||"")};if(!item.title){toast("Escribe primero el título para crear el evento de Calendario.");return}if(!item.date&&!item.reminderAt){toast("Pon una fecha o un recordatorio para crear el evento de Calendario.");return}const blob=new Blob([buildSingleIcs(item)],{type:"text/calendar;charset=utf-8"}),filename="mi-todo-"+item.title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40)+".ics";try{const file=new File([blob],filename,{type:"text/calendar"});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:item.title});toast("Elige Calendario en la hoja de compartir para añadirlo.");return}}catch(error){if(error&&error.name==="AbortError")return}const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);toast("Archivo .ics generado: ábrelo desde Archivos para añadirlo a Apple Calendar.")}
async function exportICS(){if(!(await confirmPlainExport("el archivo .ics de calendario"))){toast("Exportación cancelada. No se ha generado ningún archivo.");return}
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Mi Todo//ES","CALSCALE:GREGORIAN","METHOD:PUBLISH"];
 const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
 const escapeIcs=value=>String(value??"").replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");
 const add=(x,kind)=>{if(!x.date)return;const start=x.date.replace(/-/g,""),startTime=x.startTime||x.time||"",endTime=x.endTime||"",timed=!!(startTime&&endTime);lines.push("BEGIN:VEVENT","UID:"+escapeIcs(x.sourceUid||x.id+"@mi-dia"),"DTSTAMP:"+stamp);const validEnd=x.endDate&&x.endDate>=x.date?x.endDate:"";if(timed){let endDate=validEnd||x.date;if(endDate===x.date&&endTime<=startTime){const next=new Date(x.date+"T12:00:00");next.setDate(next.getDate()+1);endDate=keyDate(next)}lines.push("DTSTART;TZID=Europe/Madrid:"+start+"T"+startTime.replace(":","")+"00","DTEND;TZID=Europe/Madrid:"+endDate.replace(/-/g,"")+"T"+endTime.replace(":","")+"00")}else{lines.push("DTSTART;VALUE=DATE:"+start);const inclusive=validEnd||x.date,next=new Date(inclusive+"T12:00:00");next.setDate(next.getDate()+1);lines.push("DTEND;VALUE=DATE:"+keyDate(next).replace(/-/g,""))}const freq={"Diaria":"DAILY","Semanal":"WEEKLY","Mensual":"MONTHLY","Anual":"YEARLY"}[x.repeat];if(freq){let rrule="RRULE:FREQ="+freq;if(x.repeat==="Mensual")rrule+=";BYMONTHDAY="+Number(x.repeatAnchorDay||x.date.slice(8,10));if(x.repeatUntil&&/^\d{4}-\d{2}-\d{2}$/.test(x.repeatUntil))rrule+=";UNTIL="+x.repeatUntil.replace(/-/g,"")+(timed?"T235959":"");lines.push(rrule)}lines.push("SUMMARY:"+escapeIcs(x.title||(kind==="shift"?"Turno":"Evento")));if(x.notes)lines.push("DESCRIPTION:"+escapeIcs(x.notes));if(x.place||x.venue)lines.push("LOCATION:"+escapeIcs(x.place||x.venue));lines.push("END:VEVENT")};
 records("events").forEach(x=>add(x,"event"));records("shifts").forEach(x=>add(x,"shift"));lines.push("END:VCALENDAR");
 const blob=new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="mi-todo-calendario.ics";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);toast("Calendario exportado. Puedes abrirlo con Apple Calendar.");
}
function decodeIcsText(value){return String(value||"").replace(/\\n/gi,"\n").replace(/\\,/g,",").replace(/\\;/g,";").replace(/\\\\/g,"\\")}
function parseIcsDate(value){
 const raw=String(value||"").trim(),m=raw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);if(!m)return null;
 if(!m[4])return {date:m[1]+"-"+m[2]+"-"+m[3],time:""};
 if(m[7]){const d=new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6]||0)));return {date:keyDate(d),time:String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")}}
 return {date:m[1]+"-"+m[2]+"-"+m[3],time:m[4]+":"+m[5]};
}
function importICSFile(file){
 return new Promise((resolve,reject)=>{if(!file)return resolve(0);if(file.size>5*1024*1024)return reject(Error("El archivo .ics supera los 5 MB."));const reader=new FileReader();reader.onerror=()=>reject(Error("No se pudo leer el archivo .ics."));reader.onload=async()=>{try{const unfolded=String(reader.result||"").replace(/\r?\n[ \t]/g,""),blocks=unfolded.split(/BEGIN:VEVENT/i).slice(1);let added=0;for(const block of blocks){const raw=block.split(/END:VEVENT/i)[0],props={};for(const line of raw.split(/\r?\n/)){const p=line.indexOf(":");if(p<0)continue;const left=line.slice(0,p),value=line.slice(p+1),name=left.split(";")[0].toUpperCase();if(["UID","SUMMARY","DESCRIPTION","LOCATION","DTSTART","DTEND"].includes(name))props[name]=value}const start=parseIcsDate(props.DTSTART?.split(":").at(-1)||props.DTSTART);if(!start)continue;const finish=parseIcsDate(props.DTEND?.split(":").at(-1)||props.DTEND);const uid=decodeIcsText(props.UID||"");if(uid&&records("events").some(x=>x.sourceUid===uid))continue;const item={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()+added),createdAt:new Date().toISOString(),sourceUid:uid,date:start.date,title:decodeIcsText(props.SUMMARY||"Evento importado"),place:decodeIcsText(props.LOCATION||""),notes:decodeIcsText(props.DESCRIPTION||""),category:"Importado"};if(start.time)item.time=start.time;if(finish){if(finish.time){item.endTime=finish.time;if(finish.date!==start.date)item.endDate=finish.date}else{const end=new Date(finish.date+"T12:00:00");end.setDate(end.getDate()-1);const inclusive=keyDate(end);if(inclusive!==start.date)item.endDate=inclusive}}if(!records("events").some(x=>x.title===item.title&&x.date===item.date&&x.time===item.time))records("events").push(item),added++}if(added&&!await save())throw Error("No se pudieron guardar los eventos importados.");resolve(added)}catch(error){reject(error)}};reader.readAsText(file)})}

const weatherLabels={0:"Despejado",1:"Mayormente despejado",2:"Parcialmente nuboso",3:"Nublado",45:"Niebla",48:"Niebla con escarcha",51:"Llovizna ligera",53:"Llovizna",55:"Llovizna intensa",61:"Lluvia débil",63:"Lluvia",65:"Lluvia fuerte",71:"Nieve débil",73:"Nieve",75:"Nieve intensa",80:"Chubascos débiles",81:"Chubascos",82:"Chubascos fuertes",95:"Tormenta",96:"Tormenta con granizo",99:"Tormenta intensa"};
let weatherGeoCache=null; // Coordenadas solo de esta sesión; no se guardan en el dispositivo.
function getCurrentPositionOnce(){return new Promise((resolve,reject)=>{if(!navigator.geolocation){reject(new Error("no-geolocation"));return}if(weatherGeoCache&&Date.now()-weatherGeoCache.at<600000){resolve(weatherGeoCache);return}navigator.geolocation.getCurrentPosition(p=>{weatherGeoCache={latitude:p.coords.latitude,longitude:p.coords.longitude,at:Date.now()};resolve(weatherGeoCache)},e=>reject(e),{enableHighAccuracy:false,timeout:10000,maximumAge:600000})})}
async function fetchWithTimeout(url,options={},ms=10000){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),ms);try{return await fetch(url,{...options,signal:controller.signal})}catch(error){if(error&&error.name==="AbortError")throw Error("La consulta ha tardado demasiado. Comprueba la conexión y vuelve a intentarlo.");throw error}finally{clearTimeout(timer)}}
async function fetchForecast(lat,lon){lat=Math.round(Number(lat)*100)/100;lon=Math.round(Number(lon)*100)/100;const url="https://api.open-meteo.com/v1/forecast?latitude="+encodeURIComponent(lat)+"&longitude="+encodeURIComponent(lon)+"&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7";const response=await fetchWithTimeout(url,{headers:{Accept:"application/json"}},10000);if(!response.ok)throw Error("No se pudo obtener la previsión.");return await response.json()}
async function loadWeather(force=false){const el=document.getElementById("weather");if(!el)return;const cache=data.settings.weatherCache,age=Date.now()-Number(cache?.savedAt||0),valid=cache&&age>=-300000&&age<21600000;if(valid&&!force){renderWeather(el,cache);return}el.innerHTML='<p class="muted">Consultando meteorología…</p>';try{let record;if((data.settings.weatherMode||"auto")==="manual"&&(data.settings.weatherPlace||"").trim()){const place=data.settings.weatherPlace.trim();const geo=await fetchWithTimeout("https://geocoding-api.open-meteo.com/v1/search?name="+encodeURIComponent(place)+"&count=1&language=es&format=json",{headers:{Accept:"application/json"}},10000);if(!geo.ok)throw Error("No se pudo localizar la localidad.");const found=(await geo.json()).results?.[0];if(!found)throw Error("No se encontraron coordenadas para "+place+".");const forecast=await fetchForecast(found.latitude,found.longitude);record={place:found.name+(found.admin1?", "+found.admin1:""),source:"manual",current:forecast.current,daily:forecast.daily,savedAt:Date.now()}}else{let coords;try{coords=await getCurrentPositionOnce()}catch(err){showWeatherPlaceForm(el,err&&err.code===1?"Has denegado el permiso de ubicación. Elige una localidad, o actívalo en los ajustes de Safari.":"No se pudo obtener tu ubicación. Elige una localidad o vuelve a intentarlo.");return}const forecast=await fetchForecast(coords.latitude,coords.longitude);record={place:"Tu ubicación actual",source:"auto",current:forecast.current,daily:forecast.daily,savedAt:Date.now()}}data.settings.weatherCache=record;await save();renderWeather(el,record)}catch(error){console.warn("Meteorología:",error);if(cache)renderWeather(el,cache,true);else el.innerHTML='<p class="muted">No se ha podido actualizar el tiempo. Comprueba la conexión o elige una localidad.</p><div class="toolbar"><button class="btn secondary" data-action="weather">Reintentar</button><button class="btn secondary" data-action="weather-manual">Elegir localidad</button></div>'}}
function showWeatherPlaceForm(el,msg){el.innerHTML='<p class="muted">'+esc(msg||"Elige una localidad para el tiempo.")+'</p><div class="toolbar"><input class="search-input" id="weatherPlaceInput" placeholder="Ej. Marbella" value="'+esc(data.settings.weatherPlace||"")+'"><button class="btn primary" data-action="weather-save-place">Guardar localidad</button><button class="btn secondary" data-action="weather-locate">Usar mi ubicación</button></div><small class="muted">Tus coordenadas redondeadas se envían solo a Open-Meteo para darte la previsión y no se guardan; la previsión sí queda guardada cifrada.</small>'}
function renderWeather(el,record,stale=false){const c=record.current||{},d=record.daily||{},days=(window.MiDiaWeather7?window.MiDiaWeather7.forecastStripHtml(window.MiDiaWeather7.parseDailyForecast(d,weatherLabels),{esc:esc,labels:weatherLabels}):(d.time||[]).map((date,i)=>'<div class="weather-day"><b>'+new Date(date+"T12:00:00").toLocaleDateString("es-ES",{weekday:"short"})+'</b><span>'+esc(weatherLabels[d.weather_code?.[i]]||"Tiempo variable")+'</span><strong>'+Math.round(d.temperature_2m_max?.[i]??0)+'° / '+Math.round(d.temperature_2m_min?.[i]??0)+'°</strong></div>').join(""));el.innerHTML='<div class="weather-current"><div><span class="weather-place">'+esc(record.place||"Tu ubicación")+'</span><h2>'+Math.round(c.temperature_2m??0)+'°</h2><b>'+esc(weatherLabels[c.weather_code]||"Tiempo variable")+'</b><p class="muted">Sensación '+Math.round(c.apparent_temperature??c.temperature_2m??0)+'° · Humedad '+Math.round(c.relative_humidity_2m??0)+'% · Viento '+Math.round(c.wind_speed_10m??0)+' km/h</p></div><span class="weather-symbol">'+(c.is_day?"☀":"☾")+'</span></div><div class="weather-forecast">'+days+'</div><small class="muted">'+(stale?"Última consulta guardada · ":"Actualizado · ")+new Date(record.savedAt).toLocaleString("es-ES")+'</small><small class="muted">Tus coordenadas redondeadas se envían solo a Open-Meteo para darte la previsión y no se guardan; la previsión sí queda guardada cifrada.</small><div class="toolbar"><button class="btn secondary" data-action="weather">Actualizar</button><button class="btn secondary" data-action="weather-locate">Mi ubicación</button><button class="btn secondary" data-action="weather-manual">Cambiar localidad</button></div>'}
const NEWS_PROXIES=[
 {name:"proxy.cors.dev",prefix:"https://proxy.cors.dev/"},
 {name:"AllOrigins",prefix:"https://api.allorigins.win/raw?url="}
];
/* --- Noticias por robot (news.json) · 2026-12-10 ---
   Cada hora, un trabajo de GitHub Actions descarga los RSS en el servidor
   y guarda news.json en el repo. La app lee ese archivo directamente
   (raw.githubusercontent.com permite leerlo desde el navegador) y solo usa
   los proxies si el archivo no existe, está viejo o no se puede leer. */
const NEWS_ROBOT_URL="https://raw.githubusercontent.com/pelipo522-dotcom/mi-dia-2-0-pruebas/mi-dia-2-0/news.json";
async function fetchRobotNews(){
 const response=await fetch(NEWS_ROBOT_URL,{cache:"no-store",headers:{Accept:"application/json"},signal:timeoutSignal(15000)});
 if(!response.ok)throw new Error("Robot de noticias HTTP "+response.status);
 const doc=await response.json();
 const robotStatus=globalThis.MiDiaNews96&&globalThis.MiDiaNews96.robotNewsStatus?globalThis.MiDiaNews96.robotNewsStatus(doc,Date.now(),NEWS_ROBOT_MAX_AGE_MS):null;
 if(robotStatus?!robotStatus.usable:!isUsableRobotNews(doc,Date.now()))throw new Error(robotStatus&&robotStatus.message?robotStatus.message:"El archivo de noticias del robot está viejo o vacío.");
 return doc;
}
function timeoutSignal(ms){if(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function")return AbortSignal.timeout(ms);const c=new AbortController();setTimeout(()=>{try{c.abort()}catch(e){}},ms);return c.signal}
async function fetchNewsRSS(source){
 let lastError=null;
 for(const proxy of NEWS_PROXIES){
   try{
    const endpoint=proxy.prefix.endsWith("=")?proxy.prefix+encodeURIComponent(source.url):proxy.prefix+source.url;
    const response=await fetch(endpoint,{credentials:"omit",headers:{Accept:"application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8"},signal:timeoutSignal(15000)});
    if(!response.ok)throw Error(proxy.name+" HTTP "+response.status);
    return await response.text();
   }catch(error){lastError=error}
 }
 throw lastError||Error("Sin respuesta de los proxies");
}
let newsFailures=0,newsLastFailureAt=0;
async function loadNews(force=false){
  try{
  const root=document.getElementById("dailyNews");
  const newsSummary=c=>({totalItems:(c?.sections||[]).reduce((s,x)=>s+(x.items?.length||0),0),sourcesOk:(c?.sections||[]).reduce((s,x)=>s+(x.sourcesOk||0),0),sourcesTotal:(c?.sections||[]).reduce((s,x)=>s+(x.sourcesTotal||0),0),errors:[...new Set((c?.sections||[]).flatMap(x=>x.sourceErrors||[]))],failed:false,error:""});
  const cache=data.settings.newsCache,valid=cache&&Date.now()-Number(cache.savedAt||0)<(cache.partial?1800000:14400000);
  if(valid&&!force){if(root)renderNews(root,cache);return newsSummary(cache)}
  if(!force&&globalThis.MiDiaNews96&&globalThis.MiDiaNews96.newsAttemptAllowed&&!globalThis.MiDiaNews96.newsAttemptAllowed(newsLastFailureAt,newsFailures,Date.now())){if(root&&cache?.sections?.length)renderNews(root,cache,true);return {...newsSummary(cache),failed:true,error:globalThis.MiDiaNews96.newsFailureMessage(newsFailures,newsLastFailureAt,Date.now())}}
  if(root)root.innerHTML='<p class="muted">Consultando periódicos y agencias…</p>';
  try{
   const robot=await fetchRobotNews();
   const record={...robot.home,savedAt:Date.parse(robot.generatedAt)||Date.now(),viaRobot:true};newsFailures=0;newsLastFailureAt=0;
   if(!(record.sections||[]).some(s=>(s.items||[]).length))throw new Error("El archivo de noticias del robot no trae titulares.");
   data.settings.newsCache=record;await save();if(globalThis.MiDiaNews96&&globalThis.MiDiaNews96.registerNewsSuccess)globalThis.MiDiaNews96.registerNewsSuccess();if(root)renderNews(root,record);return newsSummary(record);
  }catch(robotError){console.warn("Noticias robot:",robotError);if(robotError&&/reloj/i.test(robotError.message||""))toast(robotError.message)}
  const feeds=[
   {key:"malaga",title:"Málaga y provincia",sources:[
    {url:"https://www.diariosur.es/rss/2.0/?section=ultima-hora",name:"Diario SUR"},
    {url:"https://www.malagahoy.es/rss/malaga/",name:"Málaga Hoy"},
    {url:"https://news.google.com/rss/search?q="+encodeURIComponent("Málaga Marbella provincia noticias")+"&hl=es&gl=ES&ceid=ES:es",name:"Google Noticias"}
   ]},
   {key:"andalucia",title:"Andalucía",sources:[
    {url:"https://www.europapress.es/rss/rss.aspx?ch=00066",name:"Europa Press"},
    {url:"https://news.google.com/rss/search?q="+encodeURIComponent("Andalucía noticias")+"&hl=es&gl=ES&ceid=ES:es",name:"Google Noticias"}
   ]},
   {key:"espana",title:"España",sources:[
    {url:"https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/espana/portada",name:"El País"},
    {url:"https://www.eldiario.es/rss/",name:"elDiario.es"},
    {url:"https://www.europapress.es/rss/rss.aspx",name:"Europa Press"}
   ]}
  ];
  const parseFeed=xmlText=>{
   const xml=new DOMParser().parseFromString(xmlText,"application/xml");
   if(xml.getElementsByTagName("parsererror").length)throw Error("El periódico ha devuelto un RSS no válido.");
   const entries=[...xml.getElementsByTagName("item"),...xml.getElementsByTagName("entry")];
   return entries.map(entry=>{
    const nodes=[...entry.getElementsByTagName("*")],local=node=>(node.localName||node.nodeName.split(":").pop()).toLowerCase();
    const field=(...names)=>nodes.find(node=>names.includes(local(node)))?.textContent?.trim()||"";
    const linkNode=nodes.find(node=>local(node)==="link");
    const url=linkNode?.getAttribute("href")||linkNode?.textContent?.trim()||"";
    const imageNode=nodes.find(node=>{
     const name=local(node),candidate=node.getAttribute("url")||node.getAttribute("href")||"",type=node.getAttribute("type")||"",medium=node.getAttribute("medium")||"";
     return ["thumbnail","content","enclosure"].includes(name)&&/^https?:\/\//i.test(candidate)&&(name==="thumbnail"||medium==="image"||/^image\//i.test(type)||/\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(candidate));
    });
    let image=imageNode?.getAttribute("url")||imageNode?.getAttribute("href")||"";
    if(!image){
     const markup=field("encoded","description","summary","content");
     if(markup){const html=new DOMParser().parseFromString(markup,"text/html"),candidate=html.querySelector("img")?.getAttribute("src")||"";if(/^https?:\/\//i.test(candidate))image=candidate}
    }
    return {title:field("title")||"Noticia",url,date:field("pubdate","published","updated","date"),source:field("creator","author","source"),image};
   }).filter(item=>/^https?:\/\//i.test(item.url));
  };
  try{
   const sections=await Promise.all(feeds.map(async feed=>{
    const results=await Promise.allSettled(feed.sources.map(async source=>{
     const xml=await fetchNewsRSS(source);
     return parseFeed(xml).map(item=>({...item,source:item.source||source.name}));
    }));
    const seen=new Set(),items=[];
    for(const result of results)if(result.status==="fulfilled")for(const item of result.value)if(!seen.has(item.url)){seen.add(item.url);items.push(item)}
    items.sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
    const sourceErrors=results.map((result,index)=>result.status==="rejected"?feed.sources[index].name:null).filter(Boolean);
    return {key:feed.key,title:feed.title,items:items.slice(0,3),sourcesOk:results.filter(x=>x.status==="fulfilled").length,sourcesTotal:feed.sources.length,sourceErrors};
   }));
   const seenNewsTitles=new Set();for(const section of sections){section.items=(section.items||[]).filter(item=>{const key=normalizeText(item.title||item.url);if(!key||seenNewsTitles.has(key))return false;seenNewsTitles.add(key);return true})}
   if(!sections.some(section=>section.items.length))throw Error("Ninguna de las fuentes RSS ha devuelto noticias.");
   const record={sections,partial:sections.some(section=>section.items.length<3),savedAt:Date.now()};data.settings.newsCache=record;await save();newsFailures=0;newsLastFailureAt=0;if(root)renderNews(root,record);return newsSummary(record);
  }catch(error){
   console.warn("Noticias:",error);newsFailures++;newsLastFailureAt=Date.now();if(globalThis.MiDiaNews96&&globalThis.MiDiaNews96.registerNewsFailure)globalThis.MiDiaNews96.registerNewsFailure();
   if(root){if(cache?.sections?.length)renderNews(root,cache,true);
   else root.innerHTML='<p class="muted">No se ha podido conectar con los periódicos. Comprueba la conexión y vuelve a intentarlo.</p><button class="btn secondary" data-action="news">Reintentar</button>';}
   return {...newsSummary(cache),failed:true,error:error?.message||"Sin conexión"};
  }
  }catch(error){
   console.warn("Noticias:",error);
   return {totalItems:0,sourcesOk:0,sourcesTotal:0,errors:[],failed:true,error:error?.message||"Sin conexión"};
  }
 }
function renderNews(root,record,stale=false){
  root.innerHTML=(record.sections||[]).map((section,si)=>'<section class="news-section"><div class="section-head"><div><h3>'+esc(section.title)+'</h3><p>'+(section.items?.length||0)+'/3 titulares disponibles · '+(section.sourcesOk??0)+'/'+(section.sourcesTotal??section.sourcesOk??0)+' fuentes consultadas</p></div></div>'+(section.items?.length?'<div class="news-list">'+section.items.slice(0,3).map((item,ii)=>'<article class="news-item">'+(item.image?'<a class="news-image-link" href="'+safeHttpUrl(item.url)+'" target="_blank" rel="noopener noreferrer"><img class="news-image" src="'+safeHttpUrl(item.image)+'" alt="" loading="lazy" referrerpolicy="no-referrer"></a>':'')+'<div><b>'+esc(item.title)+'</b><small>'+esc(item.source||"Medio de comunicación")+' · '+esc(item.date?new Date(item.date).toLocaleString("es-ES"): "Fecha no indicada")+'</small><a href="'+safeHttpUrl(item.url)+'" target="_blank" rel="noopener noreferrer">Leer noticia ↗</a><button class="btn secondary" data-save-news="'+si+':'+ii+'">💾 Guardar para después</button></div></article>').join("")+'</div>':'<p class="muted">No hay titulares disponibles en esta consulta.</p>')+(section.sourceErrors?.length?'<p class="muted">Fuentes sin respuesta: '+esc(section.sourceErrors.join(", "))+'</p>':"")+'</section>').join("")+'<small class="muted">'+(stale?"Última descarga guardada · ":(record.viaRobot?"Actualizado por el robot · ":"Actualizado · "))+(record.partial?"Cobertura parcial: faltan titulares en alguna zona · ":"Tres titulares por zona disponibles · ")+new Date(record.savedAt).toLocaleString("es-ES")+'</small><div class="toolbar"><button class="btn secondary" data-action="news">Actualizar noticias</button>'+(globalThis.MiDiaNews96?globalThis.MiDiaNews96.listenButtonsHtml():"")+'</div>';
 }
/* --- Auto-actualizar noticias al abrir · 2026-12-10 ---
   Si las noticias guardadas tienen más de 60 minutos, la app las actualiza
   sola en segundo plano al arrancar y al volver a primer plano. Discreto:
   sin toasts; el widget muestra "Consultando periódicos…" mientras tanto y
   conserva la última descarga si algo falla. Como mucho un intento por
   apertura y nunca en bucle. */
let autoNewsRunning=false,autoNewsLastAt=0;
async function maybeAutoRefreshNews(){
 if(autoNewsRunning)return;
 if(Date.now()-autoNewsLastAt<NEWS_AUTO_REFRESH_MS)return;
 const homeDue=newsAutoRefreshDue(data.settings.newsCache?.savedAt,Date.now());
 const sportsFetchedAt=data.settings.sportsHub?.newsCache?.fetchedAt?new Date(data.settings.sportsHub.newsCache.fetchedAt).getTime():null;
 const sportsDue=newsAutoRefreshDue(sportsFetchedAt,Date.now());
 if(!homeDue&&!sportsDue)return;
 autoNewsRunning=true;autoNewsLastAt=Date.now();
 try{
  if(homeDue){try{await loadNews(false)}catch(error){console.warn("Auto-actualizar noticias:",error)}}
  if(sportsDue&&window.MiDiaSports&&typeof window.MiDiaSports.refreshNewsCache==="function"){
   try{
    const cache=await window.MiDiaSports.refreshNewsCache();
    const prev=data.settings.sportsHub||{};
    data.settings.sportsHub={...prev,newsCache:cache};
    await save();
    if(active==="sports")render();
   }catch(error){console.warn("Auto-actualizar noticias deportivas:",error)}
  }
 }finally{autoNewsRunning=false}
}
async function importGalleryMedia(files){
 const selected=Array.from(files||[]);if(!selected.length)return;
 const valid=selected.filter(file=>(file.type.startsWith("image/")||file.type.startsWith("video/"))&&file.size<=40*1024*1024);
 if(!valid.length){toast("Selecciona fotos o vídeos de hasta 40 MB.");return}
 let saved=0;
 for(const file of valid){try{await MiDiaStorage.saveEncryptedAttachment(dataKey,"__gallery__",file);saved++}catch(error){console.warn("Galería:",error)}}
 await populateDocumentAttachments();if(saved)toast(saved+" "+plural(saved,"archivo","archivos")+" añadidos a tu galería privada.");if(saved<valid.length)toast("Algunos archivos no se pudieron guardar. Comprueba el espacio disponible.");
}
/* --- Asesor local · 2026-12-09 ---
   Consejos calculados solo con los datos guardados en este dispositivo.
   No se envía nada a ningún servidor: no hay llamadas externas de IA.
   Los consejos son orientativos y no sustituyen a un profesional titulado. */
let advisorListening=false,advisorRecognition=null,advisorTipDismissed=false,advisorAlertsDismissed=false;
/* --- Conversación del Asesor · 2026-12-10 (versión 2.0.0-test.94) ---
   El historial y el contexto viven solo en esta sesión: no se guardan
   en los datos cifrados y se pierden al cerrar o recargar la app. */
let advisorChat=[],advisorContext=null;
function advisorVoiceEnabled(){return data.settings.advisorVoice!==false}
function advisorRate(){const r=Number(data.settings.advisorRate);return [0.8,1,1.2].includes(r)?r:1}
function advisorStopSpeech(){if("speechSynthesis" in window)window.speechSynthesis.cancel()}
if(typeof window!=="undefined"&&window.MiDiaSecurity&&MiDiaSecurity.registerSpeechStopper)MiDiaSecurity.registerSpeechStopper(()=>{try{advisorRecognition?.stop()}catch(e){}advisorListening=false;advisorRecognition=null});
function advisorSpeak(text){
 if(!advisorVoiceEnabled()||!text)return;
 if(!("speechSynthesis" in window)){toast("Este navegador no puede leer en voz alta.");return}
 const clean=String(text).replace(/\s+/g," ").trim();
 if(!clean)return;
 const synth=window.speechSynthesis;synth.cancel();
 const utter=new SpeechSynthesisUtterance(clean);utter.lang="es-ES";utter.rate=advisorRate();
 const esVoice=(synth.getVoices()||[]).find(v=>/^es([-_]|$)/i.test(v.lang||""));
 if(esVoice)utter.voice=esVoice;
 synth.speak(utter);
}
/* --- Escuchar esta pantalla (test.135) ---
   Lee el texto visible principal del módulo actual con una voz en
   español elegible. Límites declarados: no aparece en la Bóveda
   (datos sensibles) y nunca lee valores de campos de formulario
   ni contraseñas; solo títulos, párrafos, listas y tablas ya
   visibles. Todo local con la voz del dispositivo. */
let screenSpeech={playing:false};
function screenVoiceURI(){return typeof data.settings.screenVoiceURI==="string"?data.settings.screenVoiceURI:""}
function screenSpanishVoices(){if(!("speechSynthesis" in window))return{all:[],es:[]};let voices=[];try{voices=window.speechSynthesis.getVoices()||[]}catch(e){voices=[]}return{all:voices,es:voices.filter(v=>/^es([-_]|$)/i.test(v.lang||""))}}
function screenVoiceOptionsHtml(){const found=screenSpanishVoices(),chosen=screenVoiceURI();return '<option value=""'+(!chosen?" selected":"")+'>Automática (voz en español del sistema)</option>'+found.es.map(v=>{const value=v.voiceURI||v.name;return '<option value="'+esc(value)+'"'+(chosen===value?" selected":"")+'>'+esc(v.name+" · "+(v.lang||"es"))+"</option>"}).join("")}
function listenScreenBarHtml(){
 if(active==="vault")return "";
 const found=screenSpanishVoices();
 return '<section class="card listen-screen-bar" aria-label="Escuchar esta pantalla"><div class="toolbar" style="flex-wrap:wrap;gap:8px;align-items:end"><button type="button" class="btn secondary" data-action="listen-screen" style="min-height:44px">🔊 Escuchar esta pantalla</button><button type="button" class="btn secondary" data-action="listen-screen-stop" style="min-height:44px">■ Detener</button><div class="field" style="flex:1;min-width:200px"><label for="screenVoiceSelect">Voz en español</label><select id="screenVoiceSelect" style="font-size:16px;min-height:44px;width:100%">'+screenVoiceOptionsHtml()+'</select></div></div><p class="muted" style="margin:8px 0 0">Lee el texto visible principal de este módulo con la voz de tu dispositivo. No lee la Bóveda ni valores de campos o contraseñas; si la pantalla es muy larga, lee los primeros 6.000 caracteres y lo declara. Úsalo donde no te importe que se oiga lo que se ve.'+(found.all.length&&!found.es.length?' ⚠️ No hay voz en español en este dispositivo: añádela en Ajustes de iOS → Accesibilidad → Contenido leído → Voces → Español.':"")+"</p></section>";
}
function screenVisibleText(){
 const view=document.getElementById("view");if(!view)return{text:"",truncated:false};
 const clone=view.cloneNode(true);
 clone.querySelectorAll(".listen-screen-bar,button,select,input,textarea,script,style,[hidden],[aria-hidden='true']").forEach(el=>el.remove());
 clone.querySelectorAll("details:not([open])").forEach(d=>{[...d.children].forEach(child=>{if(child.tagName!=="SUMMARY")child.remove()})});
 const raw=String(clone.innerText||clone.textContent||"");
 const lines=[];raw.split(/\n+/).map(line=>line.replace(/\s+/g," ").trim()).filter(Boolean).forEach(line=>{if(lines[lines.length-1]!==line)lines.push(line)});
 let text=lines.join(". ");let truncated=false;
 if(text.length>6000){text=text.slice(0,6000);const cut=text.lastIndexOf(". ");if(cut>4000)text=text.slice(0,cut+1);truncated=true}
 return{text:text,truncated:truncated};
}
function stopScreenSpeech(silent){const was=screenSpeech.playing;screenSpeech.playing=false;if(was&&"speechSynthesis" in window)window.speechSynthesis.cancel();if(was&&!silent)toast("Lectura de la pantalla detenida.")}
function speakScreen(){
 if(active==="vault"){toast("Por seguridad, la Bóveda no se lee en voz alta.");return}
 if(!("speechSynthesis" in window)||typeof SpeechSynthesisUtterance!=="function"){toast("Este navegador no puede leer en voz alta.");return}
 const found=screenSpanishVoices();
 if(found.all.length&&!found.es.length){toast("No hay una voz en español en este dispositivo. Añádela en Ajustes de iOS, Accesibilidad, Contenido leído, Voces, Español.");return}
 const result=screenVisibleText();
 if(!result.text){toast("No hay texto visible que leer en esta pantalla.");return}
 try{window.dispatchEvent(new Event("mi-todo:stop-speech"))}catch(e){}
 const synth=window.speechSynthesis;synth.cancel();
 const chosenURI=screenVoiceURI();
 const voice=found.es.find(v=>(v.voiceURI||v.name)===chosenURI)||found.es.find(v=>/^es[-_]ES$/i.test(v.lang||""))||found.es[0]||null;
 const full=result.text+(result.truncated?" Hasta aquí la lectura: la pantalla continúa y se han leído los primeros 6.000 caracteres.":"");
 const chunks=full.match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g)||[full];
 screenSpeech.playing=true;let index=0;
 toast("Leyendo esta pantalla con la voz elegida. Pulsa Detener cuando quieras.");
 const next=()=>{if(!screenSpeech.playing)return;if(index>=chunks.length){screenSpeech.playing=false;toast("Lectura de la pantalla terminada.");return}const utter=new SpeechSynthesisUtterance(chunks[index].trim());utter.lang="es-ES";if(voice)utter.voice=voice;utter.rate=advisorRate();utter.onend=()=>{index++;next()};utter.onerror=ev=>{if(ev&&(ev.error==="canceled"||ev.error==="interrupted"))return;screenSpeech.playing=false;toast("La voz se ha interrumpido. Pulsa «Escuchar esta pantalla» para reintentarlo.")};synth.speak(utter)};
 next();
}
if(typeof window!=="undefined"&&"speechSynthesis" in window&&window.speechSynthesis.addEventListener&&!window._screenVoiceBound){window._screenVoiceBound=true;window.speechSynthesis.addEventListener("voiceschanged",()=>{const sel=document.getElementById("screenVoiceSelect");if(sel)sel.innerHTML=screenVoiceOptionsHtml()})}

function advisorListen(){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){toast("El dictado por voz no está disponible en este navegador: Safari no lo admite. Escribe la pregunta.");return}
 if(advisorListening&&advisorRecognition){try{advisorRecognition.stop()}catch(e){}return}
 const rec=new SR();advisorRecognition=rec;rec.lang="es-ES";rec.interimResults=false;rec.maxAlternatives=1;
 const micBtn=()=>document.getElementById("advisorMic");
 const micReset=()=>{const b=micBtn();if(b){b.classList.remove("is-listening");b.textContent="🎙 Dictar"}};
 rec.onresult=e=>{const text=e.results&&e.results[0]&&e.results[0][0]?e.results[0][0].transcript:"";const input=document.getElementById("advisorInput");if(input&&String(text).trim()){input.value=String(text).trim();answerAdvisor(String(text).trim())}};
 rec.onerror=()=>{advisorListening=false;advisorRecognition=null;micReset();toast("No se pudo escuchar. Comprueba el permiso de micrófono y vuelve a intentarlo.")};
 rec.onend=()=>{advisorListening=false;advisorRecognition=null;micReset()};
 try{rec.start();advisorListening=true;const b=micBtn();if(b){b.classList.add("is-listening");b.textContent="● Escuchando…"}}catch(error){toast("No se pudo iniciar el dictado por voz.")}
}
/* --- Órdenes al Asesor y actualización de noticias · 2026-12-09 ---
   El Asesor entiende órdenes además de preguntas. Las ejecuta en este
   dispositivo (sin enviar nada fuera) y confirma lo que ha hecho.
   Las acciones destructivas piden confirmación con el diálogo propio.
   La actualización de noticias funciona desde cualquier sección: antes,
   loadNews no hacía nada fuera de Inicio porque necesitaba #dailyNews. */
function advisorChatHtml(){if(!advisorChat.length)return '<p class="muted advisor-chat-empty">Todavía no hay mensajes. Pregúntame algo o toca un ejemplo: el Asesor recuerda esta conversación y puedes seguir el hilo («¿y eso cuánto era en total?», «¿y la semana pasada?»).</p>';return advisorChat.map(m=>'<div class="advisor-bubble '+(m.role==="user"?"advisor-bubble-user":"advisor-bubble-advisor")+'"><p>'+esc(m.text)+'</p></div>').join("")}
function advisorRenderChat(){const el=document.getElementById("advisorChat");if(!el)return;el.innerHTML=advisorChatHtml();el.scrollTop=el.scrollHeight}
function advisorPushMessage(role,text){advisorChat.push({role:role,text:String(text||""),at:Date.now()});if(advisorChat.length>60)advisorChat.splice(0,advisorChat.length-60);advisorRenderChat();return advisorChat.length-1}
function advisorReplaceMessage(index,text){if(advisorChat[index]){advisorChat[index].text=String(text||"");advisorRenderChat()}return text}
function advisorShowMessage(text,opts){advisorPushMessage("advisor",text);if(text&&advisorVoiceEnabled()&&(!opts||opts.speak!==false))advisorSpeak(text);return text}
async function advisorRefreshNews(){
 const inicio=await loadNews(true);
 let sportsPart="";
 if(window.MiDiaSports&&typeof window.MiDiaSports.refreshNewsCache==="function"){
  try{
   const cache=await window.MiDiaSports.refreshNewsCache();
   const prev=data.settings.sportsHub||{};
   data.settings.sportsHub={...prev,newsCache:cache};
   await save();
   sportsPart=" Noticias deportivas: "+cache.items.length+" titulares de "+(cache.total-cache.errors.length)+" de "+cache.total+" fuentes."+(cache.errors.length?" Sin respuesta: "+cache.errors.join(", ")+".":" Todas las fuentes respondieron.");
  }catch(error){sportsPart=" Las noticias deportivas no se pudieron actualizar ("+(error?.message||"sin conexión")+").";}
 }
 const inicioPart=inicio.failed
  ?"No se pudieron actualizar las noticias de Inicio ("+(inicio.error||"sin conexión")+"). Se mantienen las últimas guardadas."
  :"Noticias de Inicio actualizadas: "+inicio.totalItems+" titulares de "+inicio.sourcesOk+" de "+inicio.sourcesTotal+" fuentes."+(inicio.errors.length?" Sin respuesta: "+inicio.errors.join(", ")+".":" Todas las fuentes respondieron.");
 return {message:inicioPart+sportsPart,ok:!inicio.failed};
}
function advisorMatchCommand(q){
 const t=normalizeText(q);
 if(/actualiz/.test(t)&&/noticia/.test(t))return "news";
 if(/copia( de)? seguridad|haz (una )?copia|guarda(r)? (una )?copia/.test(t))return "backup";
 if(/gastos? (de )?(esta )?semana|cuanto he gastado (esta )?semana/.test(t))return "week-expenses";
 if(/borra(r)? (las )?tareas completadas|elimina(r)? (las )?tareas (hechas|completadas|terminadas)/.test(t))return "delete-done-tasks";
 if(/vacia(r)? (la )?papelera/.test(t))return "empty-trash";
 if(/descarga(r)? (el )?resumen( en)? pdf|resumen en pdf/.test(t))return "summary-pdf";
 if(/cuentame mi dia|cuenta(me)? (el |mi )?dia|resumen (de )?mi dia|que tengo hoy/.test(t))return "tell-day";
 if(/apunta(r)? (un )?gasto|anota(r)? (un )?gasto|registra(r)? (un )?gasto/.test(t))return "expense-add";
 if(/anade (una )?tarea|crea(r)? (una )?tarea|apunta(r)? (una )?tarea/.test(t))return "task-add";
 if(/anota(r)? en (el )?diario|escribe en (el )?diario|apunta(r)? en (el )?diario/.test(t))return "diary-add";
 if(/tiempo (hara|hará|hace|va a hacer) manana|que tiempo (hara|hará) manana|prevision (de )?manana|tiempo de manana/.test(t))return "weather-tomorrow";
 if(/recordatorio|recuerdame|avisame|ponme un aviso/.test(t))return "reminder";
 if(/^abre /.test(t))return "open-module";
 return null;
}
async function advisorRunCommand(kind,q){
 const t=normalizeText(q);
 if(kind==="news"){
  const r=await advisorRefreshNews();render();
  return r.message;
 }
 if(kind==="backup"){
  await backup();
  return "He iniciado la creación de la copia cifrada. Confirma tu contraseña maestra en el diálogo y comprueba después que el archivo «mi-todo-copia-cifrada-"+today()+".json» está guardado en Archivos.";
 }
 if(kind==="week-expenses"){
  const now=new Date(),monday=new Date(now);monday.setDate(now.getDate()-((now.getDay()+6)%7));
  const start=keyDate(monday),end=today();
  const list=records("transactions").filter(x=>x.type==="Gasto"&&x.date>=start&&x.date<=end);
  const total=list.reduce((s,x)=>s+Number(x.amount||0),0);
  if(!list.length)return "Esta semana (del "+dateText(start)+" al "+dateText(end)+") no tienes gastos registrados.";
  const byCat={};list.forEach(x=>{const c=x.category||"Sin categoría";byCat[c]=(byCat[c]||0)+Number(x.amount||0)});
  const top=Object.entries(byCat).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([c,v])=>c+": "+money(v)).join(", ");
  return "Esta semana (del "+dateText(start)+" al "+dateText(end)+") has gastado "+money(total)+" en "+list.length+" "+plural(list.length,"movimiento","movimientos")+". Por categorías: "+top+". El detalle, con gráfico y comparativa, está en «Informes y gráficos».";
 }
 if(kind==="delete-done-tasks"){
  const done=records("tasks").filter(x=>x.done);
  if(!done.length)return "No tienes tareas completadas pendientes de borrar.";
  if(!(await confirmDialog("Se moverán "+done.length+" "+plural(done.length,"tarea completada","tareas completadas")+" a la papelera. Podrás recuperarlas desde allí.","Borrar tareas completadas")))return "De acuerdo, no he borrado nada.";
  done.forEach(x=>{data.trash.push({collection:"tasks",item:x,deletedAt:new Date().toISOString()})});
  data.tasks=data.tasks.filter(x=>!x.done);
  if(!await save())return "No se pudo guardar el borrado. No he eliminado nada.";
  render();
  return "He borrado "+done.length+" "+plural(done.length,"tarea completada","tareas completadas")+" y las he movido a la papelera.";
 }
 if(kind==="empty-trash"){
  if(!(data.trash||[]).length)return "La papelera ya está vacía.";
  if(!(await confirmDialog("¿Eliminar definitivamente todos los elementos y sus archivos adjuntos de la papelera?","Vaciar la papelera")))return "De acuerdo, la papelera se queda como está.";
  try{const result=await purgeAllTrash();render();return result.failed?"Papelera vaciada; "+result.failed+" "+plural(result.failed,"elemento","elementos")+" "+(result.failed===1?"conserva":"conservan")+" adjuntos que no se pudieron limpiar.":"Papelera vaciada: todos los elementos y sus archivos adjuntos eliminados."}catch(error){return "No se pudo vaciar la papelera: "+(error?.message||"error al guardar")+".";}
 }
 if(kind==="summary-pdf"){
  try{await advisorDownloadSummaryPdf();return "He generado el resumen del Asesor en PDF. En iPhone, guárdalo en Archivos cuando se descargue."}catch(error){return "No se pudo generar el PDF: "+(error?.message||"error desconocido")+"."}
 }
 if(kind==="tell-day")return advisorTellMyDay();
 if(kind==="expense-add"){
  const parsed=parseAdvisorExpense(q);
  if(!parsed){openForm("transactions");return "No veo el importe en tu frase. Te he abierto el formulario del gasto: escribe el importe y la categoría y pulsa Guardar. Por ejemplo: «Apunta un gasto de 20 € en comida».";}
  openForm("transactions");
  const form=document.getElementById("itemForm");
  if(form){
   const set=(name,value)=>{const el=form.querySelector('[name="'+name+'"]');if(el&&value!=null&&value!=="")el.value=value};
   set("type","Gasto");set("title",parsed.title);set("amount",parsed.amount.toFixed(2));set("date",today());set("category",parsed.category);
  }
  return "Te he rellenado el gasto: "+money(parsed.amount)+" en "+parsed.category+" («"+parsed.title+"»). Revísalo y pulsa Guardar cuando esté bien. No he guardado nada todavía.";
 }
 if(kind==="task-add"){
  const dt=advisorParseDateTime(q,new Date());
  const title=dt.text?dt.text.charAt(0).toUpperCase()+dt.text.slice(1):"";
  if(!title){
   openForm("tasks");
   const form=document.getElementById("itemForm");
   if(form&&dt.date){const df=form.querySelector('[name="date"]');if(df)df.value=dt.date;const rf=form.querySelector('[name="reminderAt"]');if(rf)rf.value=dt.date+"T"+dt.hh+":"+dt.mm}
   return "Te he abierto el formulario de la tarea"+(dt.date?" con la fecha "+(dt.label||dateText(dt.date))+" a las "+dt.hh+":"+dt.mm:"")+". Escribe el título y pulsa Guardar.";
  }
  const date=dt.date||today();
  const id=crypto.randomUUID?crypto.randomUUID():String(Date.now());
  records("tasks").push({id:id,createdAt:new Date().toISOString(),title:title,date:date,reminderAt:dt.date?date+"T"+dt.hh+":"+dt.mm:"",done:false,priority:"Normal"});
  if(!await save()){data.tasks=data.tasks.filter(x=>x.id!==id);return "No se pudo guardar la tarea.";}
  render();
  return "Listo: he añadido la tarea «"+title+"» para "+(dt.date?dateText(date)+(dt.label?" ("+dt.label+")":"")+" a las "+dt.hh+":"+dt.mm:"hoy")+". La verás en tu agenda.";
 }
 if(kind==="diary-add"){
  const m=String(q||"").match(/diario\s*:?\s*(.+)$/i);
  const text=m?m[1].trim():"";
  if(!text)return "¿Qué quieres que anote en el diario? Por ejemplo: «Anota en el diario: hoy ha sido un buen día».";
  openForm("entries");
  const form=document.getElementById("itemForm");
  if(form){const set=(name,value)=>{const el=form.querySelector('[name="'+name+'"]');if(el&&value!=null&&value!=="")el.value=value};set("title","Entrada del día");set("date",today());const body=form.querySelector('[name="body"]');if(body)body.value=text;}
  return "Te he preparado la entrada del diario con tu texto. Revísala y pulsa Guardar cuando esté bien. No he guardado nada todavía.";
 }
 if(kind==="weather-tomorrow")return advisorWeatherTomorrow();
 if(kind==="reminder")return advisorCreateReminder(q);
 if(kind==="open-module"){
  const targets=[["gastos","finance","Gastos y presupuestos"],["calendario","calendar","Calendario y tareas"],["deportes","sports","Deportes"],["loteria","lottery","Lotería"],["tarot","tarot","Tarot"],["informes","reports","Informes y gráficos"],["clases","classes","Clases particulares"],["habitos","habits","Hábitos y rutinas"],["diario","diary","Diario y recuerdos"],["compras","shopping","Compras y menús"],["turnos","shifts","Turnos"],["ajustes","settings","Ajustes"],["inicio","home","Inicio"],["santoral","saints","Santoral"],["viajes","projects","Viajes y proyectos"],["documentos","files","Documentos y archivos"],["galeria","gallery","Galería"]];
  const hit=targets.find(([word])=>new RegExp("\\b"+word+"\\b").test(t));
  if(!hit)return "¿Qué módulo quieres que abra? Por ejemplo: «abre los gastos», «abre el calendario» o «abre deportes».";
  setActive(hit[1]);
  return "Te he llevado a «"+hit[2]+"».";
 }
 return null;
}
async function advisorCreateReminder(q){
 const parsed=advisorParseDateTime(q,new Date());
 const date=parsed.date,hh=parsed.hh,mm=parsed.mm,label=parsed.label,text=parsed.text;
 if(!date||!text){openForm("tasks");return "Te he abierto el formulario de tarea. Escribe el título y pon la fecha y la hora en «Recordatorio (fecha y hora)» para que la app te avise.";}
 const title=text.charAt(0).toUpperCase()+text.slice(1);
 const id=crypto.randomUUID?crypto.randomUUID():String(Date.now());
 records("tasks").push({id:id,createdAt:new Date().toISOString(),title:title,date:date,reminderAt:date+"T"+hh+":"+mm,done:false,priority:"Normal"});
 if(!await save()){data.tasks=data.tasks.filter(x=>x.id!==id);return "No se pudo guardar el recordatorio.";}
 render();
 return "Listo: te avisaré de «"+title+"» "+label+" ("+dateText(date)+") a las "+hh+":"+mm+". El aviso aparece en «Hoy y próximos avisos» de Inicio y, con la app abierta, como notificación. Recuerda exportar el calendario a Apple Calendar si quieres que suene con la app cerrada.";
}
async function answerAdvisor(question){
 const q=String(question||"").trim();
 if(!q){toast("Escribe una pregunta o una orden, o elige una sugerencia.");return "Escribe una pregunta o una orden, o elige una sugerencia."}
 advisorPushMessage("user",q);
 const input=document.getElementById("advisorInput");if(input)input.value="";
 const kind=advisorMatchCommand(q);
 if(kind){
  const pending=advisorPushMessage("advisor","Haciendo eso…");
  try{
   const result=await advisorRunCommand(kind,q);
   advisorReplaceMessage(pending,result);
   advisorRemember(q,result,kind);
   if(result&&advisorVoiceEnabled())advisorSpeak(result);
   return result;
  }catch(error){
   const msg="No pude completar esa orden: "+(error?.message||"error desconocido")+".";
   advisorReplaceMessage(pending,msg);
   if(advisorVoiceEnabled())advisorSpeak(msg);
   return msg;
  }
 }
 const follow=advisorDetectFollowUp(q);
 if(follow){
  if(!advisorContext)return advisorShowMessage("Aún no hemos hablado de eso en esta conversación. Pregúntame primero algo concreto, por ejemplo: «¿Cuánto he gastado esta semana?» o «¿Qué tareas tengo hoy?».");
  const resolved=advisorFollowUpAnswer(follow,advisorContext);
  if(resolved==null)return advisorShowMessage("No puedo seguir ese hilo: con «"+advisorContext.label+"» no sé calcular eso. Pregúntame de otra forma o elige una sugerencia.");
  advisorRemember(q,resolved,null);
  return advisorShowMessage(resolved);
 }
 const answer=askAdvisor(q);
 advisorRemember(q,answer,null);
 return advisorShowMessage(answer);
}
/* --- Seguimiento del hilo y «Cuéntame mi día» · 2026-12-10 (test.94) --- */
function advisorRemember(question,answer,kind){
 const q=normalizeText(question||"");
 let topic=null;
 if(kind==="week-expenses"||/gasto|dinero|ahorr|presupuesto/.test(q))topic="expenses";
 else if(kind==="tell-day")topic="day";
 else if(kind==="expense-add")topic="expenses";
 else if(kind==="task-add")topic="tasks";
 else if(/tarea/.test(q))topic="tasks";
 else if(/turno|trabaj/.test(q))topic="shifts";
 else if(/clase|alumno|cobro/.test(q))topic="lessons";
 else if(/noticia/.test(q))topic="news";
 else if(/resumen|como voy|como estoy/.test(q))topic="summary";
 else if(/tiempo|clima/.test(q))topic="weather";
 else if(/diario/.test(q))topic="diary";
 if(!topic)return;
 let period=topic==="tasks"?"today":"month";
 if(/semana pasada/.test(q))period="last-week";
 else if(/mes pasado/.test(q))period="last-month";
 else if(/esta semana|semana/.test(q))period="week";
 else if(/este mes/.test(q))period="month";
 else if(/ayer/.test(q))period="yesterday";
 else if(/hoy/.test(q))period="today";
 if(kind==="week-expenses")period="week";
 advisorContext={topic:topic,period:period,label:({expenses:"gastos",tasks:"tareas",shifts:"turnos",lessons:"clases",news:"noticias",summary:"resumen",weather:"tiempo",diary:"diario",day:"tu día"})[topic]||"ese tema",question:question,answer:answer};
}
function advisorFollowUpAnswer(follow,ctx){
 const rangeFor=period=>{
  if(period==="last-week")return advisorPeriodRange("week",-1);
  if(period==="last-month")return advisorPeriodRange("month",-1);
  if(period==="yesterday")return advisorPeriodRange("day",-1);
  if(period==="week")return advisorPeriodRange("week",0);
  if(period==="today")return advisorPeriodRange("day",0);
  return advisorPeriodRange("month",0);
 };
 const labelFor=period=>({week:"esta semana","last-week":"la semana pasada",month:"este mes","last-month":"el mes pasado",today:"hoy",yesterday:"ayer"})[period]||"este periodo";
 const period=follow.kind==="prev-period"
  ?(follow.period||(ctx.period==="week"?"last-week":ctx.period==="month"?"last-month":ctx.period==="today"?"yesterday":ctx.period))
  :ctx.period||"month";
 const range=rangeFor(period);
 const inRange=arr=>arr.filter(x=>(x.date||"")>=range.start&&(x.date||"")<=range.end);
 if(ctx.topic==="expenses"){
  const list=inRange(records("transactions")).filter(x=>x.type==="Gasto");
  const total=list.reduce((s,x)=>s+Number(x.amount||0),0);
  if(follow.kind==="detail"){
   if(!list.length)return "No tienes gastos registrados "+labelFor(period)+".";
   const byCat={};list.forEach(x=>{const c=x.category||"Sin categoría";byCat[c]=(byCat[c]||0)+Number(x.amount||0)});
   const top=Object.entries(byCat).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([c,v])=>c+": "+money(v)).join(", ");
   return "Desglose de "+labelFor(period)+": "+money(total)+" en total ("+list.length+" "+plural(list.length,"gasto","gastos")+"). Por categorías: "+top+".";
  }
  if(!list.length)return "No tienes gastos registrados "+labelFor(period)+", así que el total es 0 €.";
  return "En total, "+labelFor(period)+" has gastado "+money(total)+" en "+list.length+" "+plural(list.length,"gasto","gastos")+".";
 }
 if(ctx.topic==="tasks"){
  const list=inRange(records("tasks"));
  const pending=list.filter(x=>!x.done);
  if(follow.kind==="detail"){
   if(!list.length)return "No tienes tareas con fecha "+labelFor(period)+".";
   return "Tareas "+labelFor(period)+" ("+list.length+"): "+list.slice(0,5).map(x=>(x.done?"✓ ":"• ")+x.title+" ("+dateText(x.date)+")").join("; ")+(list.length>5?" y "+(list.length-5)+" más":"")+".";
  }
  if(!list.length)return "No tienes tareas con fecha "+labelFor(period)+".";
  return "Tienes "+list.length+" "+plural(list.length,"tarea","tareas")+" con fecha "+labelFor(period)+", de las que "+pending.length+" "+(pending.length===1?"sigue pendiente":"siguen pendientes")+".";
 }
 if(ctx.topic==="shifts"){
  const list=inRange(records("shifts"));
  const work=list.filter(x=>isWorkShiftKind(x.kind));
  const hours=work.reduce((s,x)=>s+shiftDuration(x),0);
  if(follow.kind==="detail"){
   if(!list.length)return "No tienes turnos registrados "+labelFor(period)+".";
   return "Turnos "+labelFor(period)+": "+list.slice(0,5).map(x=>x.title+" · "+dateText(x.date)+(x.startTime?" "+formatTime24(x.startTime)+"–"+formatTime24(x.endTime||""):"")).join("; ")+(list.length>5?" y "+(list.length-5)+" más":"")+".";
  }
  if(!list.length)return "No tienes turnos registrados "+labelFor(period)+".";
  return "Son "+hours.toLocaleString("es-ES",{maximumFractionDigits:1})+" horas de trabajo "+labelFor(period)+" en "+work.length+" "+plural(work.length,"turno","turnos")+".";
 }
 if(ctx.topic==="lessons"){
  const list=inRange(records("lessons"));
  const unpaid=list.filter(x=>x.paid==="No"&&Number(x.amount||0)>0);
  const total=unpaid.reduce((s,x)=>s+Number(x.amount||0),0);
  if(follow.kind==="detail"){
   if(!unpaid.length)return "No tienes clases pendientes de cobro "+labelFor(period)+".";
   return "Clases pendientes de cobro "+labelFor(period)+": "+unpaid.slice(0,5).map(x=>x.title+" · "+dateText(x.date)+" · "+money(x.amount)).join("; ")+(unpaid.length>5?" y "+(unpaid.length-5)+" más":"")+".";
  }
  if(!list.length)return "No tienes clases registradas "+labelFor(period)+".";
  return "De las clases "+labelFor(period)+", tienes "+unpaid.length+" pendientes de cobro por un total de "+money(total)+".";
 }
 return null;
}
function advisorTellMyDay(){
 const now=new Date(),tk=today();
 const greeting=now.getHours()<12?"Buenos días":now.getHours()<20?"Buenas tardes":"Buenas noches";
 const name=data.settings.name?(", "+data.settings.name):"";
 const tasksToday=records("tasks").filter(x=>x.date===tk);
 const pending=tasksToday.filter(x=>!x.done),done=tasksToday.filter(x=>x.done);
 const eventsToday=records("events").filter(x=>eventCoversDate(x,tk));
 const shiftToday=records("shifts").filter(x=>x.date===tk)[0];
 const lessonsToday=records("lessons").filter(x=>x.date===tk);
 const parts=[greeting+name+". Hoy es "+now.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"})+"."];
 if(tasksToday.length)parts.push("Tienes "+tasksToday.length+" "+plural(tasksToday.length,"tarea","tareas")+" para hoy"+(pending.length?": "+pending.slice(0,4).map(x=>x.title).join(", ")+(pending.length>4?" y "+(pending.length-4)+" más":""):"")+(done.length?". Ya has completado "+done.length+".":"."));
 else parts.push("No tienes tareas con fecha de hoy.");
 if(eventsToday.length)parts.push("Eventos de hoy: "+eventsToday.slice(0,3).map(x=>x.title+(x.time?" a las "+formatTime24(x.time):"")).join(", ")+".");
 if(shiftToday)parts.push("Hoy tienes turno: "+shiftToday.title+" ("+shiftToday.kind+")"+(shiftToday.startTime?" de "+formatTime24(shiftToday.startTime)+" a "+formatTime24(shiftToday.endTime||""):"")+".");
 if(lessonsToday.length)parts.push("Clases de hoy: "+lessonsToday.slice(0,3).map(x=>x.title+(x.time?" a las "+formatTime24(x.time):"")).join(", ")+".");
 const wc=data.settings.weatherCache;
 if(wc&&wc.daily&&Array.isArray(wc.daily.time)){
  const i=wc.daily.time.indexOf(tk);
  if(i>=0)parts.push("El tiempo de hoy en "+(wc.place||"tu ubicación")+": "+(weatherLabels[wc.daily.weather_code&&wc.daily.weather_code[i]]||"tiempo variable")+", máxima de "+Math.round(wc.daily.temperature_2m_max?wc.daily.temperature_2m_max[i]||0:0)+"° y mínima de "+Math.round(wc.daily.temperature_2m_min?wc.daily.temperature_2m_min[i]||0:0)+"°."+(wc.current?" Ahora mismo hace "+Math.round(wc.current.temperature_2m||0)+"°.":""));
  else parts.push("No tengo guardada la previsión de hoy. Puedes consultarla en Inicio.");
 }else parts.push("No tengo guardada la previsión de hoy. Puedes consultarla en Inicio.");
 const news=data.settings.newsCache;
 const headlines=(news&&news.sections?news.sections:[]).flatMap(s=>s.items||[]).slice(0,3);
 if(headlines.length)parts.push("Titulares de hoy: "+headlines.map(h=>h.title).join(". ")+".");
 else parts.push("No tengo titulares guardados de hoy.");
 const overdue=records("tasks").filter(x=>!x.done&&x.date&&x.date<tk).length;
 const unpaid=records("lessons").filter(x=>x.paid==="No"&&Number(x.amount||0)>0);
 if(overdue)parts.push("Tienes "+overdue+" "+plural(overdue,"tarea vencida","tareas vencidas")+" pendientes de días anteriores.");
 if(unpaid.length)parts.push("Y "+unpaid.length+" "+plural(unpaid.length,"clase pendiente","clases pendientes")+" de cobro por "+money(unpaid.reduce((s,x)=>s+Number(x.amount||0),0))+".");
 return parts.join(" ");
}
async function advisorWeatherTomorrow(){
 const d=new Date();d.setDate(d.getDate()+1);
 const tk=keyDate(d);
 const label=d.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"});
 const fromCache=cache=>{
  if(!cache||!cache.daily||!Array.isArray(cache.daily.time))return null;
  const i=cache.daily.time.indexOf(tk);
  if(i<0)return null;
  return "Mañana, "+label+", en "+(cache.place||"tu ubicación")+": "+(weatherLabels[cache.daily.weather_code&&cache.daily.weather_code[i]]||"tiempo variable")+", con una máxima de "+Math.round(cache.daily.temperature_2m_max?cache.daily.temperature_2m_max[i]||0:0)+"° y una mínima de "+Math.round(cache.daily.temperature_2m_min?cache.daily.temperature_2m_min[i]||0:0)+"°.";
 };
 const cached=fromCache(data.settings.weatherCache);
 if(cached)return cached;
 try{
  let record=null;
  if((data.settings.weatherMode||"auto")==="manual"&&(data.settings.weatherPlace||"").trim()){
   const place=data.settings.weatherPlace.trim();
   const geo=await fetchWithTimeout("https://geocoding-api.open-meteo.com/v1/search?name="+encodeURIComponent(place)+"&count=1&language=es&format=json",{headers:{Accept:"application/json"}},10000);
   if(!geo.ok)throw new Error("No se pudo localizar la localidad.");
   const found=(await geo.json()).results?.[0];
   if(!found)throw new Error("No se encontraron coordenadas para "+place+".");
   const forecast=await fetchForecast(found.latitude,found.longitude);
   record={place:found.name+(found.admin1?", "+found.admin1:""),source:"manual",current:forecast.current,daily:forecast.daily,savedAt:Date.now()};
  }else{
   const coords=await getCurrentPositionOnce();
   const forecast=await fetchForecast(coords.latitude,coords.longitude);
   record={place:"Tu ubicación actual",source:"auto",current:forecast.current,daily:forecast.daily,savedAt:Date.now()};
  }
  data.settings.weatherCache=record;await save();
  return fromCache(record)||"He consultado la previsión, pero no trae el día de mañana. Inténtalo de nuevo en Inicio.";
 }catch(error){
  return "No tengo la previsión de mañana guardada y no pude consultarla ahora ("+(error&&error.code===1?"has denegado el permiso de ubicación":(error&&error.message||"sin conexión"))+"). Puedes verla en Inicio, en el bloque del tiempo.";
 }
}
function advisorMealGroup(title){
 const t=normalizeText(title||"");
 if(/verdura|ensalada|espinaca|brocoli|coliflor|zanahoria|calabacin|berenjena|pimiento|tomate|cebolla|judia verde|acelga|puerro/.test(t))return "verdura";
 if(/lenteja|garbanzo|alubia|frijol|fabada/.test(t))return "legumbre";
 if(/pescado|merluza|salmon|atun|bacalao|lubina|dorada|sardina|rape|gamba/.test(t))return "pescado";
 if(/pollo|pavo|ternera|cerdo|cordero|carne|conejo|solomillo/.test(t))return "carne";
 if(/huevo|tortilla/.test(t))return "huevo";
 if(/pasta|macarron|espagueti|arroz|pizza|hamburguesa|frito|fritas|kebab|nugget/.test(t))return "rapida";
 if(/fruta|yogur|manzana|platano|naranja|pera|kiwi/.test(t))return "ligero";
 return "otro";
}
function advisorReport(){
 const month=today().slice(0,7);
 const prevMonth=(()=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")})();
 const todayKey=today();
 const weekDays=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-i);return keyDate(d)});
 const txMonth=records("transactions").filter(x=>(x.date||"").startsWith(month));
 const txPrev=records("transactions").filter(x=>(x.date||"").startsWith(prevMonth));
 const expenses=txMonth.filter(x=>x.type==="Gasto");
 const income=txMonth.filter(x=>x.type==="Ingreso").reduce((s,x)=>s+Number(x.amount||0),0);
 const expenseTotal=expenses.reduce((s,x)=>s+Number(x.amount||0),0);
 const prevTotal=txPrev.filter(x=>x.type==="Gasto").reduce((s,x)=>s+Number(x.amount||0),0);
 const byCat={};expenses.forEach(x=>{const c=x.category||"Otros";byCat[c]=(byCat[c]||0)+Number(x.amount||0)});
 const topCat=Object.entries(byCat).sort((a,b)=>b[1]-a[1])[0];
 const budgets=records("budgets").filter(b=>!b.month||b.month===month);
 const overBudgets=budgets.map(b=>({b,spent:(byCat[b.title]||0)})).filter(o=>Number(o.b.amount)>0&&o.spent>Number(o.b.amount));
 const biggest=expenses.slice().sort((a,b)=>Number(b.amount||0)-Number(a.amount||0))[0];
 const habits=records("habits");
 const habitStats=habits.map(h=>{const checks=data.habitChecks[h.id]||{};const weekDone=weekDays.filter(d=>checks[d]).length;const recent=Object.keys(checks).filter(d=>d>=addDaysKey(todayKey,-14)).length;return {h,streak:habitStreak(h.id),weekDone,recent,doneToday:!!checks[todayKey]}});
 const bestStreak=habitStats.slice().sort((a,b)=>b.streak-a.streak)[0];
 const weakest=habitStats.filter(s=>s.weekDone<=2&&s.recent>0).sort((a,b)=>a.weekDone-b.weekDone)[0];
 const weekMeals=records("meals").filter(x=>x.date&&weekDays.includes(x.date));
 const mealKinds=["Desayuno","Comida","Cena","Merienda"];
 const kindsCount=mealKinds.map(k=>({k,n:weekMeals.filter(x=>x.kind===k).length}));
 const dishes=[...new Set(weekMeals.map(x=>(x.title||"").trim()).filter(Boolean))];
 const mealGroups={};weekMeals.forEach(m=>{const g=advisorMealGroup(m.title);mealGroups[g]=(mealGroups[g]||0)+1});
 const dietPlans=records("dietPlans");
 const pantrySoon=records("pantry").filter(x=>x.expiryDate&&x.expiryDate>=todayKey&&x.expiryDate<=addDaysKey(todayKey,7));
 const shifts=records("shifts").filter(x=>(x.date||"").startsWith(month));
 const workShifts=shifts.filter(x=>isWorkShiftKind(x.kind));
 const nightShifts=shifts.filter(x=>x.kind==="Noche");
 const restDays=shifts.filter(x=>x.kind==="Descanso");
 const workHours=workShifts.reduce((s,x)=>s+shiftDuration(x),0);
 const unpaidLessons=records("lessons").filter(x=>x.paid==="No"&&Number(x.amount||0)>0);
 const unpaidTotal=unpaidLessons.reduce((s,x)=>s+Number(x.amount||0),0);
 const wb=records("wellbeing").filter(x=>x.date&&weekDays.includes(x.date));
 const sleep=wb.filter(x=>x.kind==="Sueño"&&Number.isFinite(Number(x.value)));
 const sleepAvg=sleep.length?sleep.reduce((s,x)=>s+Number(x.value),0)/sleep.length:0;
 const water=wb.filter(x=>x.kind==="Agua"&&Number.isFinite(Number(x.value)));
 const waterAvg=water.length?water.reduce((s,x)=>s+Number(x.value),0)/7:0;
 const sportMin=wb.filter(x=>(x.kind==="Deporte"||x.kind==="Caminata")&&Number.isFinite(Number(x.duration))).reduce((s,x)=>s+Number(x.duration),0);
 const overdue=records("tasks").filter(x=>!x.done&&x.date&&x.date<todayKey).length;
 const dupMap={};records("tasks").forEach(x=>{const k=normalizeText(x.title||"")+"|"+(x.date||"");if(k==="|")return;(dupMap[k]=dupMap[k]||[]).push(x)});
 const duplicates=Object.values(dupMap).filter(g=>g.length>1);
 const habitIds=new Set(habits.map(h=>h.id)),routineIds=new Set(records("routines").map(h=>h.id));
 const orphanHabits=Object.keys(data.habitChecks||{}).filter(id=>!habitIds.has(id));
 const orphanRoutines=Object.keys(data.routineChecks||{}).filter(id=>!routineIds.has(id));
 const badDates=[];records("tasks").forEach(x=>{if(!String(x.title||"").trim())badDates.push(x);else if(x.date&&Number.isNaN(new Date(x.date+"T12:00:00").getTime()))badDates.push(x)});
 const badAmounts=records("transactions").filter(x=>!Number.isFinite(Number(x.amount))||Number(x.amount)<0);
 const newsErrors=[...new Set([...(data.settings.newsCache?.sections||[]).flatMap(s=>s.sourceErrors||[]),...((data.settings.sportsHub?.newsCache?.errors)||[])])];
 const newsStale=data.settings.newsCache?.savedAt?Date.now()-Number(data.settings.newsCache.savedAt)>7*86400000:false;
 const backupDays=Number(data.settings.backupReminderDays??30),lastBackup=data.settings.lastBackupAt?new Date(data.settings.lastBackupAt):null,backupElapsed=lastBackup&&!Number.isNaN(lastBackup.getTime())?Math.max(0,Math.floor((Date.now()-lastBackup.getTime())/86400000)):null,backupDue=backupDays>0&&(backupElapsed===null||backupElapsed>=backupDays);
 const fixedTitles=[...new Set(records("transactions").filter(x=>x.fixed==="Sí"&&(x.type||"Gasto")==="Gasto").map(x=>normalizeText(x.title||"")).filter(Boolean))];
 const missingFixed=fixedTitles.filter(t=>!txMonth.some(x=>x.type==="Gasto"&&normalizeText(x.title||"")===t)).map(t=>{const prev=records("transactions").filter(x=>x.fixed==="Sí"&&normalizeText(x.title||"")===t).sort((a,b)=>(b.date||"").localeCompare(a.date||""))[0];return prev?prev.title:t});
 return {month,expenseTotal,prevTotal,income,expenses,topCat,overBudgets,biggest,budgets,habits,habitStats,bestStreak,weakest,weekMeals,kindsCount,dishes,mealGroups,dietPlans,pantrySoon,workShifts,nightShifts,restDays,workHours,unpaidLessons,unpaidTotal,sleepAvg,sleepCount:sleep.length,waterAvg,waterCount:water.length,sportMin,overdue,duplicates,orphanHabits,orphanRoutines,badDates,badAmounts,newsErrors,newsStale,backupDue,backupElapsed,hasData:globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.hasUserData(data):true,trashCount:(data.trash||[]).length,missingFixed};
}
function advisorFinanceAdvice(r){
 const out=[];
 if(!r.expenses.length)return [{priority:"baja",title:"Empieza por registrar tus gastos",body:"Aún no hay movimientos este mes. Registra cada gasto en «Gastos y presupuestos» durante una semana y te diré en qué se va el dinero, con cifras.",follow:"Revisión: dentro de 7 días, con al menos 10 movimientos registrados."}];
 const top=r.topCat;
 if(top){
  const share=r.expenseTotal?Math.round(top[1]/r.expenseTotal*100):0;
  const save10=Math.round(top[1]*0.1);
  out.push({priority:share>=40?"alta":"media",title:"Tu mayor partida es «"+top[0]+"»: "+money(top[1])+" ("+share+" % de tus gastos)",body:"Este mes llevas "+money(r.expenseTotal)+" de gasto y «"+top[0]+"» se lleva "+money(top[1])+". Revisa los 3 gastos más grandes de esta partida: quita o aplaza uno no esencial y baja la partida un 10 %, unos "+money(save10)+".",follow:"Mide el gasto de «"+top[0]+"» el día 30 y compáralo con los "+money(top[1])+" de ahora."});
 }
 if(r.prevTotal>0){
  const diff=r.expenseTotal-r.prevTotal,pct=Math.round(Math.abs(diff)/r.prevTotal*100);
  if(diff>50&&pct>=25)out.push({priority:"alta",title:"Gastas "+money(diff)+" más que el mes pasado (+"+pct+" %)",body:"El mes pasado gastaste "+money(r.prevTotal)+" y este mes llevas "+money(r.expenseTotal)+". La subida está en «"+(top?top[0]:"tus gastos")+"». Esta semana, anota cada gasto de esa partida antes de hacerlo; si a mitad de mes sigues por encima, congela los gastos no esenciales de esa partida.",follow:"Revisión: el día 15 y el día 30 de este mes."});
  else if(diff<-50)out.push({priority:"baja",title:"Gastas "+money(Math.abs(diff))+" menos que el mes pasado (−"+pct+" %)",body:"El mes pasado gastaste "+money(r.prevTotal)+" y este mes llevas "+money(r.expenseTotal)+". Si mantienes este ritmo, ahorrarás unos "+money(Math.abs(diff))+" al mes. Mantén el hábito que lo ha hecho posible.",follow:"Revisión: a final de mes."});
 }
 r.overBudgets.forEach(o=>{const over=o.spent-Number(o.b.amount);out.push({priority:"alta",title:"Presupuesto superado en «"+o.b.title+"»: "+money(o.spent)+" de "+money(Number(o.b.amount)),body:"Te has pasado "+money(over)+" del límite. No subas el límite si el gasto no era necesario: traslada "+money(over)+" de otra partida o no gastes más en «"+o.b.title+"» hasta el mes que viene.",follow:"Revisión: el día 1 del mes que viene, al crear los presupuestos."})});
 if(r.biggest)out.push({priority:"media",title:"Tu mayor gasto puntual: «"+r.biggest.title+"» ("+money(Number(r.biggest.amount))+")",body:"Costó "+money(Number(r.biggest.amount))+(r.biggest.date?" el "+dateText(r.biggest.date):"")+". Si un gasto así se repite cada mes, conviértelo en un presupuesto mensual para esa partida y no te pillará por sorpresa.",follow:"Revisión: cuando vuelva a aparecer un gasto parecido."});
 const balance=r.income-r.expenseTotal;
 if(r.income>0&&balance<0)out.push({priority:"alta",title:"Este mes gastas más de lo que ingresas",body:"Ingresos: "+money(r.income)+". Gastos: "+money(r.expenseTotal)+". Te faltan "+money(Math.abs(balance))+" para equilibrar. Recorta esa cantidad de «"+(top?top[0]:"tu mayor partida")+"» antes de fin de mes.",follow:"Revisión: el día 30."});
 else if(r.income>0&&balance>0)out.push({priority:"baja",title:"Ahorras "+money(balance)+" este mes",body:"Ingresos: "+money(r.income)+". Gastos: "+money(r.expenseTotal)+". Si quieres, aparta ese ahorro al empezar el mes que viene, no al final: lo que queda al final suele gastarse.",follow:"Revisión: el día 1 del mes que viene."});
 return out;
}
function advisorNutritionAdvice(r){
 const out=[];
 const g=r.mealGroups||{};
 if(!r.weekMeals.length)return [{priority:"baja",title:"Registra tus comidas de la semana",body:"No hay comidas registradas en los últimos 7 días. Anota cada comida en «Compras y menús» y te diré si el menú está equilibrado, con qué falta y qué cambiar.",follow:"Revisión: dentro de 7 días, con al menos 10 comidas registradas."}];
 const total=r.weekMeals.length;
 if((g.verdura||0)===0&&total>=4)out.push({priority:"alta",title:"Ninguna de tus "+total+" comidas registradas incluye verdura o ensalada",body:"En 7 días no hay ni una comida con verdura, ensalada o legumbre verde. Añade una ración de verdura o ensalada en 3 comidas por semana: por ejemplo, ensalada en la comida y verdura en la cena.",follow:"Cuenta las comidas con verdura cada domingo. Objetivo en 2 semanas: al menos 6 comidas con verdura."});
 else if((g.verdura||0)>0&&(g.verdura||0)<3&&total>=7)out.push({priority:"media",title:"Poca verdura: solo "+g.verdura+" de "+total+" comidas",body:"Lo habitual es verdura o ensalada en la mayoría de comidas y cenas. Suma una ración más en 2 comidas por semana.",follow:"Cuenta las comidas con verdura cada domingo. Objetivo: al menos la mitad de las comidas."});
 if((g.legumbre||0)===0&&total>=7)out.push({priority:"media",title:"No hay legumbres esta semana",body:"Ni lentejas, ni garbanzos, ni alubias en "+total+" comidas. Las legumbres aportan fibra y proteína con poco gasto: mete 2 platos de legumbre por semana.",follow:"Revisión: dentro de 2 semanas."});
 if((g.pescado||0)===0&&total>=7)out.push({priority:"media",title:"No hay pescado esta semana",body:"En "+total+" comidas no aparece el pescado. Añade 2 raciones de pescado por semana, una de ellas azul si te gusta (salmón, atún, sardina).",follow:"Revisión: dentro de 2 semanas."});
 const rapida=g.rapida||0;
 if(total>=7&&rapida>=Math.ceil(total*0.4))out.push({priority:"media",title:rapida+" de "+total+" comidas son de pasta, arroz, pizza o fritos",body:"Casi la mitad de tus comidas son de este grupo. Cambia 2 de esas comidas por semana por verdura + proteína (pollo, pescado o legumbre) y notarás el cambio sin pasar hambre.",follow:"Cuenta las comidas de este grupo cada domingo. Objetivo: menos de 1 de cada 3."});
 if(r.dishes.length>=4&&r.dishes.length<6&&total>=10)out.push({priority:"baja",title:"Poca variedad: solo "+r.dishes.length+" platos distintos en "+total+" comidas",body:"Repites mucho los mismos platos. Añade 2 platos nuevos esta semana, uno con legumbre y otro con pescado, y la variedad sube sin esfuerzo.",follow:"Cuenta los platos distintos cada domingo."});
 const missing=r.kindsCount.filter(k=>k.n===0).map(k=>k.k);
 if(total>=4&&missing.length)out.push({priority:"baja",title:"No has registrado "+missing.join(" ni ")+" esta semana",body:"De "+total+" comidas registradas, ninguna es "+missing.join(" ni ")+". No es que no hayas comido: es que no quedó registrado. Si registras todas las comidas, el análisis de equilibrio será mucho más fiable.",follow:"Registra cada comida al hacerla, no al final del día."});
 if(r.pantrySoon.length){const first=r.pantrySoon.slice().sort((a,b)=>(a.expiryDate||"").localeCompare(b.expiryDate||""))[0];const daysLeft=Math.max(0,Math.round((new Date(first.expiryDate+"T12:00:00")-new Date(today()+"T12:00:00"))/86400000));out.push({priority:"media",title:r.pantrySoon.length+" "+plural(r.pantrySoon.length,"producto caduca","productos caducan")+" en 7 días",body:"En la despensa: "+r.pantrySoon.slice(0,3).map(x=>x.title).join(", ")+(r.pantrySoon.length>3?" y "+(r.pantrySoon.length-3)+" más":"")+". El primero caduca el "+dateText(first.expiryDate)+" (dentro de "+daysLeft+" "+plural(daysLeft,"día","días")+"). Úsalos esta semana para no tirarlos.",follow:"Revisa la despensa cada domingo."})}
 if(r.dietPlans.length)out.push({priority:"baja",title:"Tienes una pauta guardada («"+r.dietPlans[0].title+"»)",body:"Guardada el "+dateText(r.dietPlans[0].date||"")+". Esta pauta manda sobre estos consejos generales. Si lo que te digo aquí choca con tu pauta, sigue la pauta y pregunta a quien te la dio.",follow:"Revisión: cuando te toque revisar la pauta."});
 return out;
}
function advisorHabitsAdvice(r){
 const out=[];
 if(!r.habits.length)return [{priority:"baja",title:"Crea tu primer hábito",body:"Aún no tienes hábitos. Elige una cosa pequeña que quieras hacer a diario (por ejemplo, caminar 20 minutos) y créala en «Hábitos y rutinas». El Asesor seguirá tu racha.",follow:"Revisión: dentro de 7 días."}];
 const doneToday=r.habitStats.filter(s=>s.doneToday).length;
 const missing=r.habitStats.filter(s=>!s.doneToday);
 if(missing.length)out.push({priority:doneToday===0?"media":"baja",title:"Hoy llevas "+doneToday+" de "+r.habits.length+" "+plural(r.habits.length,"hábito","hábitos"),body:"Te "+(missing.length===1?"falta":"faltan")+": "+missing.map(s=>s.h.title).join(", ")+". Haz primero el más corto: cumplir uno hoy mantiene la racha.",follow:"Revisión: esta noche, antes de dormir."});
 else out.push({priority:"baja",title:"Hoy llevas todos los hábitos hechos",body:"Has completado los "+r.habits.length+" "+plural(r.habits.length,"hábito","hábitos")+" de hoy. Mantener un día completo es justo lo que construye la racha.",follow:"Revisión: mañana a la misma hora."});
 if(r.weakest){
  const w=r.weakest;
  out.push({priority:"alta",title:"«"+w.h.title+"» solo lo has cumplido "+w.weekDone+" de 7 días",body:"Este es el hábito que más te está costando. Hazlo más pequeño durante 2 semanas: en vez de la versión completa, la versión mínima (5 minutos o el primer paso), siempre a la misma hora y junto a algo que ya haces cada día. Si fallas un día, retómalo al día siguiente sin intentar compensar.",follow:"Objetivo en 2 semanas: pasar de "+w.weekDone+" a 4 días por semana. Revisa la racha cada domingo."});
 }
 if(r.bestStreak&&r.bestStreak.streak>=7)out.push({priority:"baja",title:"Tu mejor racha es «"+r.bestStreak.h.title+"»: "+r.bestStreak.streak+" días",body:"Llevas "+r.bestStreak.streak+" días seguidos. Una racha así se protege con una regla: nunca fallar dos días seguidos.",follow:"Revisión: cada domingo."});
 return out;
}
function advisorTimeAdvice(r){
 const out=[];
 if(r.workShifts.length)out.push({priority:r.workHours>160?"alta":"baja",title:"Este mes llevas "+r.workHours.toLocaleString("es-ES",{maximumFractionDigits:1})+" horas de trabajo en "+r.workShifts.length+" turnos",body:(r.workHours>160?"Es una carga alta para un mes. ":"")+"Tienes "+r.restDays.length+" "+plural(r.restDays.length,"día de descanso","días de descanso")+" registrados."+(r.workHours>160?" Si puedes, reserva 2 días de descanso antes de fin de mes y no encadenes más de 2 noches seguidas.":""),follow:"Cuenta las horas el día 1 del mes que viene."});
 if(r.nightShifts.length>=3)out.push({priority:"alta",title:r.nightShifts.length+" turnos de noche este mes",body:"Después de cada noche, acuéstate a la misma hora, duerme en una habitación oscura y evita las pantallas 30 minutos antes. El cuerpo tarda días en recuperar una noche.",follow:"Anota tus horas de sueño en Bienestar y revisa la media cada domingo."});
 if(r.sleepCount>=3){
  const avg=r.sleepAvg;
  if(avg<7)out.push({priority:"alta",title:"Duermes de media "+avg.toLocaleString("es-ES",{maximumFractionDigits:1})+" horas ("+r.sleepCount+" registros)",body:"Lo habitual para un adulto es 7–9 horas. Adelanta 30 minutos la hora de acostarte durante una semana y anota cómo te levantas: si te despiertas descansado, esa es tu hora.",follow:"Objetivo: acercarte a 7,5 horas de media. Revisa la media cada domingo."});
  else if(avg>9)out.push({priority:"baja",title:"Duermes de media "+avg.toLocaleString("es-ES",{maximumFractionDigits:1})+" horas",body:"Es más de lo habitual (7–9 h). Si te levantas cansado aun durmiendo mucho, coméntalo con tu médico.",follow:"Revisa la media cada domingo."});
  else out.push({priority:"baja",title:"Duermes de media "+avg.toLocaleString("es-ES",{maximumFractionDigits:1})+" horas",body:"Estás dentro de lo habitual (7–9 h). Mantén la misma hora de acostarte y de levantarte, también el fin de semana.",follow:"Revisa la media cada domingo."});
 }
 if(r.waterCount>0&&r.waterAvg<6)out.push({priority:"baja",title:"Bebes de media "+r.waterAvg.toLocaleString("es-ES",{maximumFractionDigits:1})+" vasos de agua al día",body:"Según tus registros, estás por debajo de lo habitual (6–8 vasos). Ten una botella a mano durante el trabajo y bebe un vaso con cada comida.",follow:"Anota el agua cada día y revisa la media cada domingo."});
 if(r.sportMin>0){
  if(r.sportMin<150)out.push({priority:"media",title:"Has hecho "+r.sportMin+" minutos de deporte o caminata en 7 días",body:"La recomendación general es 150 minutos semanales de actividad moderada. Añade 3 caminatas de 20 minutos esta semana: 60 minutos más.",follow:"Objetivo: llegar a 150 minutos. Cuenta los minutos cada domingo."});
  else out.push({priority:"baja",title:"Has hecho "+r.sportMin+" minutos de deporte o caminata en 7 días",body:"Estás por encima de los 150 minutos semanales recomendados. Mantén este ritmo.",follow:"Cuenta los minutos cada domingo."});
 }
 if(r.unpaidLessons.length)out.push({priority:"media",title:r.unpaidLessons.length+" "+plural(r.unpaidLessons.length,"clase pendiente","clases pendientes")+" de cobro por "+money(r.unpaidTotal),body:"Son clases ya dadas sin cobrar. Pásales el importe esta semana y anota el cobro en cada clase para no perder la cuenta.",follow:"Revisión: el domingo."});
 if(r.overdue>0)out.push({priority:"media",title:"Tienes "+r.overdue+" "+plural(r.overdue,"tarea vencida","tareas vencidas")+" sin completar",body:"Hoy, cierra o reprograma las 2 más antiguas: una tarea vencida que se arrastra quita más energía que hacerla.",follow:"Revisión: cada noche, 2 minutos."});
 if(!out.length)return [{priority:"baja",title:"Registra tus turnos y tu descanso",body:"Aún no hay turnos ni registros de sueño este mes. Anota tus turnos en «Turnos» y tus horas de sueño en «Hábitos y rutinas» y el Asesor revisará tu carga de trabajo.",follow:"Revisión: dentro de 7 días."}];
 return out;
}
function advisorSummaryText(r){
 const pick=items=>items.filter(a=>a.priority==="alta")[0]||items[0];
 const parts=[];
 const f=pick(advisorFinanceAdvice(r));if(f)parts.push("Finanzas: "+f.title+". "+f.body);
 const n=pick(advisorNutritionAdvice(r));if(n)parts.push("Nutrición: "+n.title+". "+n.body);
 const h=pick(advisorHabitsAdvice(r));if(h)parts.push("Hábitos: "+h.title+". "+h.body);
 const t=pick(advisorTimeAdvice(r));if(t)parts.push("Tiempo y descanso: "+t.title+". "+t.body);
 if(!parts.length)return "Aún hay pocos datos para hacerte un resumen. Registra gastos, comidas y hábitos durante una semana y vuelve a preguntarme.";
 return "Resumen de cómo vas:\n\n"+parts.join("\n\n")+"\n\nSi quieres el detalle de un área, pregúntame por gastos, dieta, hábitos o descanso.";
}
function askAdvisor(question){
 const q=normalizeText(question),r=advisorReport();
 const format=(area,items)=>items.length?items.map(a=>"Prioridad "+a.priority+" · "+area+"\n"+a.title+"\n"+a.body+(a.follow?"\nSeguimiento: "+a.follow:"")).join("\n\n"):"";
 if(/gasto|dinero|ahorr|presupuesto|compr/.test(q)){const items=advisorFinanceAdvice(r);return items.length?format("Finanzas",items):"Aún no hay gastos registrados este mes. Registra tus movimientos en «Gastos y presupuestos» y te diré en qué se va el dinero."}
 if(/dieta|comida|menu|aliment|comer|cena|desayuno|verdura|nutric/.test(q)){const items=advisorNutritionAdvice(r);return items.length?format("Nutrición",items):"Aún no hay comidas registradas esta semana. Anota tus comidas en «Compras y menús» y te diré si el menú está equilibrado."}
 if(/habito|constancia|rutina|racha/.test(q)){const items=advisorHabitsAdvice(r);return items.length?format("Hábitos",items):"Aún no tienes hábitos creados. Crea uno en «Hábitos y rutinas» y márcalo cada día."}
 if(/turno|trabaj|tiempo|descanso|sueño|dorm|duerm|horario|carga/.test(q)){const items=advisorTimeAdvice(r);return items.length?format("Tiempo y descanso",items):"Aún no hay turnos registrados este mes."}
 if(/clase|alumno|ingreso|cobro/.test(q)){
  if(!r.unpaidLessons.length&&!records("students").length)return "No tienes alumnos ni clases registradas. Añádelos en «Clases particulares».";
  return "Tienes "+records("students").length+" "+plural(records("students").length,"alumno guardado","alumnos guardados")+". "+(r.unpaidLessons.length?r.unpaidLessons.length+" "+plural(r.unpaidLessons.length,"clase pendiente","clases pendientes")+" de cobro por un total de "+money(r.unpaidTotal)+". Pásales el importe esta semana y anota el cobro en cada clase.":"No tienes clases pendientes de cobro.");
 }
 if(/bienestar|salud|deporte|agua|peso|caminar/.test(q)){const items=advisorTimeAdvice(r);return items.length?format("Tiempo y descanso",items):"Aún no hay registros de bienestar esta semana. Anota sueño, deporte y agua en «Hábitos y rutinas»."}
 if(/informe|resumen|consejo|mejorar|como voy|que tal|como estoy/.test(q))return advisorSummaryText(r);
 return askAssistant(question);
}
function advisorNextTip(){
 const r=advisorReport();
 if(r.overBudgets.length){const o=r.overBudgets[0];return {title:"Presupuesto superado en «"+o.b.title+"»",text:"Has gastado "+money(o.spent)+" de un límite de "+money(Number(o.b.amount))+". No gastes más en esa partida hasta el mes que viene o traslada el exceso de otra partida.",go:"advisor"}}
 if(r.prevTotal>0&&r.expenseTotal-r.prevTotal>50&&r.expenseTotal>r.prevTotal*1.25)return {title:"Tus gastos suben este mes",text:"Llevas "+money(r.expenseTotal)+" frente a "+money(r.prevTotal)+" del mes pasado. Revisa «"+(r.topCat?r.topCat[0]:"tu mayor partida")+"», que es donde más se va.",go:"advisor"};
 if(r.weakest)return {title:"«"+r.weakest.h.title+"» se te está escapando",text:"Solo lo has cumplido "+r.weakest.weekDone+" de 7 días. Haz la versión mínima hoy (5 minutos) para no romper la racha.",go:"advisor"};
 if(r.weekMeals.length>=4&&(r.mealGroups.verdura||0)===0)return {title:"Esta semana no hay verdura en tus comidas",text:"De "+r.weekMeals.length+" comidas registradas, ninguna incluye verdura o ensalada. Añade una ración en la próxima comida.",go:"advisor"};
 if(r.nightShifts.length>=3)return {title:r.nightShifts.length+" turnos de noche este mes",text:"Después de cada noche, acuéstate a la misma hora y evita las pantallas 30 minutos antes.",go:"advisor"};
 if(r.unpaidLessons.length)return {title:r.unpaidLessons.length+" "+plural(r.unpaidLessons.length,"clase sin cobrar","clases sin cobrar"),text:"Son "+money(r.unpaidTotal)+" pendientes. Pásales el importe esta semana.",go:"advisor"};
 if(r.pantrySoon.length)return {title:r.pantrySoon.length+" "+plural(r.pantrySoon.length,"producto caduca pronto","productos caducan pronto"),text:r.pantrySoon.slice(0,3).map(x=>x.title).join(", ")+" caducan en 7 días. Úsalos esta semana.",go:"advisor"};
 if(r.sleepCount>=3&&r.sleepAvg<7)return {title:"Duermes de media "+r.sleepAvg.toLocaleString("es-ES",{maximumFractionDigits:1})+" horas",text:"Lo habitual es 7–9 horas. Adelanta 30 minutos la hora de acostarte esta semana.",go:"advisor"};
 if(!r.expenses.length&&!r.habits.length&&!r.weekMeals.length)return {title:"Empieza por registrar tus datos",text:"El Asesor aconseja con tus cifras reales. Registra un gasto, un hábito y una comida, y en unos días tendrás tu primer informe.",go:"advisor"};
 return null;
}
/* --- Novedades de la versión · 2026-12-10 ---
   Cuando la app se actualiza, Inicio muestra una tarjeta con los cambios
   reales de la versión nueva. Se guarda la última versión vista en local. */
let releaseNotesOpen=false;
const RELEASE_NOTES=[
 "🔎 Auditoría completa (test.160): al borrar en Medicinas, Salud, Cumpleaños, Plantas, Documentos, Garantías, Ideas, Recuerdos, cápsula, cuentas atrás e inventario, todo va ahora a la papelera de 30 días como el resto (antes se borraba definitivo); editar una wifi de la Bóveda ya no le quita el QR; el aviso de copia ya no sale duplicado en Inicio y cuenta también tus medicinas, salud, cumpleaños, plantas, documentos, garantías e ideas; los PDF por apartados incluyen Salud y nunca números de serie; las tareas dictadas conservan las tildes; y el cumpleaños del 29 de febrero se celebra el 28 en Apple Calendar los años no bisiestos. Tus datos no se tocan.",
 "💬 Memoria de conversaciones (Módulos → Mis cosas): apunta quién te dijo qué y cuándo, con contexto y etiquetas, buscable por persona, texto, fecha o etiqueta. Todo local y cifrado.",
 "📦 Caja para mi yo futuro: notas selladas que se abren en la fecha que elijas (la misma caja que la cápsula del tiempo, sin duplicar).",
 "🤝 Favores y préstamos: quién te debe qué y a quién debes, cantidades u objetos, con totales y estado.",
 "🗺️ Mapa de tu vida: lugares visitados con foto y fecha en un mapa local (la misma lista que Lugares visitados).",
 "🕰️ Hoy hace X: aniversarios automáticos de recuerdos, diario, lugares, conversaciones, favores y fechas señaladas, también en Inicio y sin duplicar los avisos de Recuerdos.",
 "💾 Recordatorio semanal de copia cifrada: si pasan más de 7 días sin copia confirmada, Inicio y Ajustes te avisan; la fecha se registra al hacerla y nada se sube a ningún sitio.",
 "📄 Exportar en PDF por apartados desde Ajustes → 🧰 Funciones nuevas: generado en tu dispositivo, con aviso de exportación en claro y guardado en Archivos con tu confirmación (límite de iOS). La Bóveda y las contraseñas nunca se exportan.",
 "🎯 Modo sin distracciones para estudiar (Inicio → 🎯 Estudiar): pantalla limpia con temporizador, tema y preguntas, sin avisos hasta salir; la sesión queda registrada para tu resumen del mes.",
 "🎤 Atajos de voz (Inicio → 🎤 Voz): «añade tarea…», «abre medicinas», «busca…», con aviso de privacidad previo y alternativa escrita; si Safari no ofrece reconocimiento, se declara sin fingir.",
 "🕘 Historial de búsqueda y recientes en el buscador, guardados cifrados en tu iPhone y borrables con un toque.",
 "🗑️ Papelera con recuperación durante 30 días: cada elemento enseña los días que le quedan y al caducar se elimina definitivamente al abrir la app, con aviso visible. «Borrar todos los datos» sigue borrando todo, papelera incluida.",
 "😀 Face ID en Ajustes → 🧰 Funciones nuevas: desbloquea la sesión tras el bloqueo por inactividad si iOS lo permite en la PWA; al abrir desde cero sigue la contraseña maestra, que siempre funciona. Si no está disponible, se declara.",
 "✈️ Modo viaje (Inicio → ✈️ Viaje): agenda, maleta, documentos y gastos de tu viaje en una sola vista.",
 "📅 Resumen del mes en Inicio y en 📅 Mi mes: gastos, hábitos, estudio y recuerdos solo con tus datos locales reales; sin datos, se dice.",
 "🎨 Nuevos temas de colores en Ajustes → 🎨 Estilo y accesibilidad: oscuro total, papel, bosque y atardecer, además del clásico cálido; combinan con claro/oscuro y con tu color principal, con referencias de oposiciones legibles en todos.",
 "🌙 Modo noche automático según la hora (configurable, por defecto 22:00–07:00), con claro/oscuro manual siempre disponible.",
 "🔠 Letra fina a elegir (100–140 %) y botón «Letra grande» de un toque en Inicio; ningún texto baja de 11 px y los campos se quedan a 16 px o más.",
 "🖼️ Iconos a elegir por apartado, con restablecer uno o todos; se ven en Módulos, Inicio, favoritos y barra inferior.",
 "✨ Animaciones suaves al cambiar de pantalla (desactivables y respetan «reducir movimiento»), sonidos suaves al completar tareas (apagados por defecto, generados en el dispositivo) y vibración al acertar en juegos y quiz si el dispositivo lo permite (en iPhone/Safari no está disponible y se declara en Ajustes).",
 "👆 Gestos: desliza desde el borde izquierdo para volver y toca dos veces en una zona libre para añadir; siempre con botón alternativo y desactivables en Ajustes.",
 "🔒 Todo local y cifrado; tus datos, progreso e identificadores no se tocan.",
"🧭 Módulos reorganizados en 6 grupos: 🎓 Oposiciones (primero, bien visible), 🩺 Salud (Medicinas, Salud, Hábitos, Entrenamientos), 🏠 Casa (Hogar e inventario, Plantas, Compras, Dónde guardé, Garantías, Precios), 💶 Dinero (Gastos, Clases, Turnos, Asistencia, Cambios, Lotería, Informes), 🎉 Ocio y 🎒 Mis cosas (Agenda, Cumpleaños, Diario, Recuerdos, Documentos, Bóveda y Ajustes). Ningún módulo se oculta y tus datos y progreso no se tocan.",
"⭐ Favoritos en Inicio: tus apartados más usados arriba (al principio, tus recientes); elígelos tú en Mi espacio → ⭐ Favoritos de Inicio, hasta 8.",
"🔎 Buscador global completo (⌕ arriba): encuentra apartados por su nombre y grupo y registros de cualquier módulo (salud, medicinas, cumpleaños, plantas, documentos, garantías, ideas, inventario, recuerdos, cursos, entradas, deseos, entrenamientos, música, audiolibros, asistencia, turnos, precios y más), todo buscado en tu iPhone sin enviar nada. La bóveda y el interior de las cápsulas selladas no se buscan.",
"🏠 Inicio a tu manera en Mi espacio → Personalizar Inicio: muestra, oculta y reordena los bloques de Inicio (favoritos, frase, avisos, cifras, agenda, herramientas, foto, tiempo y santoral, noticias) con ↑ ↓ y botón para restablecer. Ocultar un bloque no oculta módulos.",
"🌅 Inicio con saludo según la hora (buenos días, buenas tardes o buenas noches) y la frase del día grande arriba. La barra inferior sigue a tu elección en Ajustes → Accesos de la barra inferior, con «Módulos» siempre fijo.",
"📸 Recuerdos y tiempo, nuevo apartado en Módulos → Mis cosas: recuerdo del día con foto cifrada y nota, aviso en Inicio cuando cumple una semana, un mes, 6 meses y un año (y en «Tal día como hoy» cada aniversario), frase y foto del día desde tus recuerdos, cápsula del tiempo sellada hasta la fecha que elijas (con declaración honesta de que el sello es local), álbum del año en PDF, contador de días para fechas importantes en Inicio y resumen semanal hablado con tu voz en español elegida. Todo local y cifrado.",
"📦 Inventario de casa completo en Módulos → Casa → Hogar y mantenimiento: por habitación y subapartado (ropa, muebles, zapatillas, utensilios, electrodomésticos, electrónica y los tuyos), con foto cifrada, cantidad, ubicación exacta, valor estimado opcional, buscador, editar y valor total. Descarga el PDF de todo el inventario, de lo que se ve (habitación, subapartado o búsqueda) o de lo que selecciones marcando casillas; el PDF se genera en tu iPhone y en iOS lo guardas en Archivos desde la hoja de compartir o Descargas. Tus cosas ya anotadas se conservan tal cual.",
"🎲 Generador de contraseñas en la Bóveda: longitud y símbolos a elegir, generado en tu iPhone, con subapartado para guardarla indicando de dónde es o para qué es, usuario y notas, todo cifrado.",
"📶 Wifi con QR en la Bóveda: guarda tu wifi cifrada y enseña el QR a las visitas para que se conecten escaneando; el QR se genera en el dispositivo sin librerías externas.",
"💡 Ideas y proyectos en Módulos → Mis cosas: notas rápidas con estado (Idea, En marcha, En pausa, Hecho), prioridad, siguiente paso, fecha objetivo y adjuntos cifrados. Para viajes con etapas sigue Viajes y proyectos.",
"🪪 Documentos importantes en Módulos → Mis cosas: DNI, carnet, pasaporte y tarjeta sanitaria solo con caducidad y últimos dígitos si quieres (nunca el número completo), aviso en Inicio desde 90 días antes y botón para llevar la caducidad a Apple Calendar sin descargar archivos.",
"🧾 Garantías en Módulos → Casa: producto, tienda, compra, meses o fecha de fin, precio y foto del ticket cifrada en tu iPhone, con aviso de fin en Inicio y en Apple Calendar. Todo local y cifrado.",
"🎂 Cumpleaños y fechas señaladas en Módulos → Mis cosas → Cumpleaños: cumpleaños, aniversarios y fechas señaladas con aviso en Inicio y botón para añadirlas a Apple Calendar como evento anual con la antelación que elijas, sin descargar archivos.",
"🪴 Plantas en Módulos → Casa → Plantas: riegos cada X días, botón «Regada hoy», cuidados, aviso de riegos atrasados y botón para llevar los riegos a Apple Calendar. Todo local y cifrado; tus datos no se tocan.",
"💊 Medicinas, nuevo apartado en Módulos → Salud → Medicinas: nombre, dosis, varias tomas al día, días de la semana, fecha de inicio y fin o duración, notas, tomas de hoy para marcar tomada/omitida, historial, buscador y aviso en la app mientras está abierta. Con «📅 Añadir a Apple Calendar» se abre la hoja de compartir y tocas Calendario → Añadir todos, sin descargar ni guardar ningún archivo en Archivos; iOS no deja que una web escriba directamente en tu calendario, y la app lo declara en pantalla con los pasos exactos.",
"🩺 Salud completa en Módulos → Salud → Salud: peso con su cambio respecto al anterior, tensión, citas médicas (con botón para añadirlas a Apple Calendar con aviso 1 hora antes) y analíticas, con filtro, buscador, editar y borrar. Todo local y cifrado, dentro de tu copia cifrada y del borrado total; tus datos existentes no se tocan.",
"🎓 Apartado propio «Oposiciones»: en Módulos tienes ahora «🎓 Oposiciones» como primer grupo, con todo lo de tus oposiciones reunido y ordenado por bloques (Estudiar, Practicar, Juegos y Progreso): temas completos y preguntas, resúmenes de 4 páginas, esquemas, mapas conceptuales, referencias, simulacro, plan de estudio, modo tribunal, repaso de última semana, examen oral, dictado, sintaxis, morfología, literatura comparada, textos comentados, calendario de estudio, estadísticas y todos los juegos de oposiciones. La ruta antigua Juegos → Quiz → Oposiciones sigue funcionando con los mismos datos y progreso, y tu configuración de botones principales no se toca.",
"🔤 Rosco de palabras, estilo Pasapalabra con nombre propio: en Oposiciones → Juegos. Rosco con las 27 letras, definiciones de tus temas (empieza por o contiene la, declarado), botón Pasapalabra para saltar y volver a las pendientes, tiempo a elegir, corrección por palabra y al terminar con explicación, escucha de la definición con tu voz y marcador e historial guardados cifrados.",
"🎮 30 juegos de repaso de oposiciones en Oposiciones → Juegos: adivina el autor, de qué obra es, ordena la cronología, verdadero o falso contrarreloj, completa el verso o la cita, crucigrama literario, sopa de letras, quién soy, duelo de temas, palabra intrusa, memoria autor-obra, ahorcado de autores y obras, palabra literaria del día, qué siglo es, corrige la frase, sinónimos y antónimos contrarreloj, figuras retóricas, métrica, mapa literario, trivial del temario con quesitos, completa la cita, autor o impostor, ordena los versos, género literario, movimiento literario por pistas, etimología, prefijos y sufijos contrarreloj, categorías gramaticales, tildes contrarreloj y escalera de temas. Contenido de tu temario y, donde es lengua general, declarado; corrección con explicación y marcador cifrado.",
"🎲 46 juegos generales nuevos en Juegos → Más juegos: 2048, buscaminas, solitario, ajedrez contra la app con niveles, damas, parchís simplificado, la oca, serpientes y escaleras, bloques que caen, snake, pinball sencillo, rompecabezas deslizable, colorear por números, laberinto diario, reflejos, conecta 4, hundir la flota, dominó, bingo, ruleta de frases, escalera de premios con comodines, piedra papel o tijera, Yatzy de dados, póker de dados, blackjack solo con puntos, memoria visual de colores, atrapa la fruta, carrera esquivando, pájaro entre tuberías, rompe ladrillos, sopa de letras general, crucigrama diario, kakuro, nonogramas, tangram, cubos de colores, defensa de torres, caza globos, piano guiado y dibujo libre, más seis extras: torre de Hanói, luces fuera, caza números, busca el tesoro, cadena de palabras y busca la diferencia. Sin dinero real ni apuestas, con pausa, reiniciar y récords guardados cifrados en tu dispositivo.",
"📄 Resúmenes de 4 páginas, ahora inconfundibles: en Módulos → 🎓 Oposiciones tienes un apartado propio «📄 Resúmenes de 4 páginas» justo antes de «Estudiar el tema a fondo», con los 48 temas recibidos. Toca el número del tema o elígelo en el selector para leerlo (apartados en negrita y referencias en color), escucharlo con tu voz o descargarlo y compartirlo en PDF. El acceso de siempre por tema se mantiene.",
"⬇ PDF por apartado y tema completo: dentro de «Estudiar el tema a fondo», cada apartado (esquema visual, línea de tiempo, mapa de conceptos, preguntas probables, errores típicos, citas imprescindibles, relación con otros temas, aplicación al aula, repaso exprés, tarjetas relámpago, mapa conceptual nuevo, esquema conceptual nuevo, resumen de 4 páginas y referencias) trae sus botones «Descargar PDF» y «Compartir PDF», y arriba tienes «Descargar tema completo en PDF» con todos los apartados en un solo archivo. El PDF se genera en tu dispositivo, con los apartados en negrita y las referencias internas en color; en iPhone, «Compartir PDF» permite guardarlo en Archivos o imprimirlo, porque la app no puede guardar directamente en Archivos.",
"🧠 Mapas conceptuales y esquemas conceptuales nuevos en los 48 temas: en «Estudiar el tema a fondo», el apartado 11 es el mapa conceptual nuevo (el tema en el centro, sus ramas en el orden del temario, los subconceptos con su idea clave y las conexiones con otros temas) y el 12 el esquema conceptual nuevo para exponer (árbol numerado por niveles con idea principal y detalle de cada nodo). Derivados de tu esquema y tu resumen, sin inventar hechos, y descargables en PDF como el resto de apartados.",
"🏁 Repaso de última semana: en Quiz → Oposiciones, plan intensivo automático de los 7 días anteriores a tu examen con lo más flojo según tus datos locales reales (falladas pendientes y sus apartados, temas con peor acierto, temas sin tocar o sin repasar hace tiempo e intentos de tribunal a repasar). Usa la fecha de examen de tu calendario de estudio o te deja fijarla ahí mismo; cada día trae sesiones concretas enlazadas a repaso exprés, falladas, simulacro, tribunal, tarjetas, dictado y examen oral, y el plan se recalcula solo con tu progreso. Si aún no hay datos suficientes lo declara y el plan se marca como genérico. Todo local y cifrado: el plan no guarda nada nuevo salvo la fecha si la fijas.",
"🎓 Modo tribunal: en Quiz → Oposiciones, exposición oral cronometrada de un tema entero como la prueba real. Eliges un tema de los 48 completos o se sortea, te preparas con el guion del esquema a la vista (5 a 60 minutos, o directo a exponer) y expones en voz alta (10 a 60 minutos) con el guion oculto —puedes mostrarlo, y las consultas quedan registradas—, con avisos a mitad de tiempo, a 5 minutos y en el último minuto. Al terminar te autoevalúas por apartados y puntos clave y el intento se guarda cifrado solo en tu dispositivo; tus notas de preparación no se guardan.",
"📅 Calendario de estudio hasta el examen: en Quiz → Oposiciones fijas tu fecha de examen y el inicio del plan, y la app reparte los 48 temas completos por semana (ritmo automático parejo o fijo de 1 a 6 temas por semana), con la última semana de repaso general si cabe. Si quieres, deja hueco declarado para los 24 temas aún no recibidos. Marca cada tema como hecho y sigue tu progreso; todo queda guardado cifrado solo en tu dispositivo.",
"📊 Estadísticas de fallos por apartado, tema y bloque: qué temas y apartados fallas más, cómo va cada bloque, tu evolución de las últimas 4 semanas y tus últimos simulacros, solo con tus datos locales ya guardados. Si aún no hay datos suficientes lo declara sin inventar cifras, y cada lista trae un botón para repasar directamente lo más flojo.",
"🖨️ Esquemas y resúmenes en PDF para imprimir: en Quiz → Oposiciones genera un PDF A4 con texto seleccionable de un tema, un bloque o los 48 temas completos, solo esquemas, solo resúmenes o ambos, sin conexión. En iPhone usa «Compartir PDF» para guardarlo en Archivos o imprimirlo, porque la app no puede guardar directamente en Archivos.",
"📓 Cuaderno de errores: tus preguntas falladas pendientes con la respuesta correcta y su explicación, ordenadas por veces fallada y exportables en PDF o texto para imprimirlas. Al acertarlas en el repaso salen del cuaderno.",
"📝 Penalización configurable en el simulacro: elige sin penalización o -0,10, -0,25, -0,33, -0,50 o -1 por fallo respondido (también en el examen por bloques; las dejadas en blanco no penalizan) y tu nota sobre 10 se recalcula al entregar, con comparativa y registro en tu historial cifrado.",
"🔀 Literatura comparada entre temas: en Quiz → Oposiciones, 26 comparaciones guiadas entre autores, obras, movimientos y temas de tus 48 temas completos (Fray Luis, San Juan y Santa Teresa; Lazarillo y Quijote; Góngora y Quevedo; Lope, Tirso y Calderón; teatros de España, Inglaterra y Francia; Ilustración y Larra; Romanticismo y Realismo; Galdós, Clarín y Pardo Bazán; Modernismo y 98; Machado y Juan Ramón; vanguardias y 27; novela y poesía de posguerra e hispanoamericanas; géneros, crítica y didáctica; fuentes clásicas; ensayo y periodismo; y literaturas catalana, gallega y vasca), cada una con semejanzas y diferencias, 2 preguntas de relación corregidas al momento (52 en total) y una pregunta de desarrollo corto con puntos clave de autoevaluación. Todo se escucha con tu voz en español elegida y tu registro queda guardado cifrado.",
"📖 Banco de textos comentados: 24 textos de autores de tu temario (Fray Luis, San Juan, Santa Teresa, Lazarillo, Góngora, Quevedo, Lope, Calderón, Tirso, Feijoo, Espronceda, Bécquer, Rosalía, Clarín, Galdós, Darío, Machado, Unamuno, Valle-Inclán, Lorca, Vallejo y Shakespeare, de dominio público; y Cela y García Márquez descritos sin reproducirlos, porque no son dominio público), cada uno con comentario modelo por apartados —localización, tema, estructura, recursos y relación con el tema de oposiciones—, puntos clave de autoevaluación y escucha del texto y del comentario con tu voz. Cada texto declara su situación de derechos en pantalla.",
"🧩 Análisis sintáctico guiado paso a paso: en Quiz → Oposiciones, 18 oraciones de práctica generadas para esta herramienta (no salen de tu temario), graduadas en tres niveles —simples, complementos y construcciones especiales, y subordinadas/coordinadas— con 84 pasos en total. La guía te lleva en orden (verbo, sujeto, predicado y complementos, y subordinadas si las hay): respondes cada paso eligiendo una opción, puedes pedir una pista sin ver la solución y la corrección te explica la norma al momento, paso a paso, sin darte el análisis entero de golpe; al terminar ves y puedes escuchar el análisis completo con tu voz. Tu registro queda guardado cifrado.",
"🔠 Morfología y conjugaciones: tandas de 10 ejercicios de práctica generados (36 en el banco), corregidos al momento con la explicación de la norma académica: análisis morfológico de palabras, identificación de tiempos, modos y personas con su nombre académico, y formas correctas de verbos irregulares frecuentes. Puedes filtrar por categoría, escuchar cada ejercicio con tu voz y repasar solo las falladas, que quedan guardadas cifradas.",
"🎙️ Examen oral: en Quiz → Oposiciones, la app te pregunta en voz alta una pregunta de desarrollo de tus temas completos (del tema que elijas o al azar entre los 48), respondes hablando y después ves y escuchas la respuesta modelo y sus puntos clave para autoevaluarte. Si tu navegador ofrece reconocimiento de voz, puedes ver tu respuesta transcrita solo en pantalla —la app te avisa antes de que ese reconocimiento es del sistema y podría procesar el audio fuera de la app— o responder sin transcripción; si no lo ofrece, te lo declara y la autoevaluación funciona igual. Nunca se graba ni se guarda tu audio ni la transcripción.",
"✍️ Dictado corregido al momento: la app te dicta frases tal cual de los resúmenes de tus temas (439, sin cifras ambiguas) o palabras del banco de ortografía (63), escribes y te corrige al momento marcando cada diferencia de tilde, palabra o puntuación con su explicación. Puedes repetir el dictado, también despacio.",
"🚗 Repaso en el coche: todo por voz sin tocar la pantalla. Lee la pregunta con sus opciones, espera tu pausa (10-30 segundos) para que respondas en voz alta y lee la respuesta correcta con su justificación, siguiendo solo con la siguiente. Comandos de voz opcionales en la pausa («respuesta», «siguiente», «repite», «para») si tu navegador ofrece reconocimiento. Prepara el repaso antes de arrancar, deja la pantalla desbloqueada y no la toques conduciendo: si bloqueas la pantalla, iOS puede pausar la voz.",
"🎓 Estudiar el tema a fondo, lote E final: las diez secciones de estudio por tema llegan a los temas 62, 63, 64, 66, 67, 68, 69 y 72, que se suman a los de los lotes A, B, C y D. Ya están los 48 temas recibidos completos a fondo en Quiz → Oposiciones: esquema visual, línea de tiempo con las fechas que constan en tu resumen, mapa de conceptos enlazados, preguntas probables orientativas, errores típicos con cómo evitarlos, citas imprescindibles tal como constan, relación con otros temas, aplicación al aula como propuestas, repaso exprés de cinco minutos escuchable y tarjetas relámpago.",
"✅ Ningún tema completo queda en preparación: los 48 recibidos tienen sus diez secciones. Los 24 temas aún no recibidos (3, 12, 13, 14, 21-29, 31, 38, 42-47, 65, 70 y 71) entrarán cuando los pases, con el mismo patrón y sin inventarlos. Si un tema no da para una sección sin inventarla, la propia app lo declara: en los temas 64, 67 y 72 las citas se completan con referencias tal como constan, declaradas como referencias y no como citas literales, y en los temas 64 y 67 los errores típicos son los que constan en sus explicaciones (5 y 7), sin rellenar.",
"🪢 Ahorcado y vocabulario de tus temas: en Quiz → Oposiciones, palabras derivadas solo de tus temas completos (autores y obras de tus referencias y conceptos de tu desarrollo), con pista del tema, 6 fallos y corrección con la referencia o los puntos clave tal como constan.",
"🌱 Racha y objetivo diario sin castigos, resumen semanal hablado con tu voz (temas, aciertos, falladas, tiempo y simulacros de los últimos siete días; si no hay datos lo declara) y exportación local de tu progreso en JSON o texto para descargar o compartir, sin datos personales ajenos.",
"⏱️ Desarrollo corto cronometrado: elige tema y pregunta de las 20 de desarrollo, escribe con tiempo y autoevalúate marcando los puntos clave de la respuesta modelo, con nota orientativa guardada cifrada.",
"🔊 Escuchar esta pantalla: en cada módulo, botón para leer el texto visible principal con una voz en español elegible. No lee la Bóveda ni valores de campos o contraseñas, y declara si la pantalla es demasiado larga.",
"📚 Referencias bibliográficas y webgráficas: en Quiz → Oposiciones, todas las referencias extraídas de tu temario (781 bibliográficas y 7 webgráficas entre los 48 temas completos), primero por tema con bibliografía y webgrafía separadas y después por bloques sin repetir obras, buscables por autor u obra y escuchables por tema. Las incompletas constan tal cual y los enlaces antiguos se declaran.",
"🗺️ Esquema del tema: en Quiz → Oposiciones, arriba del todo, el mapa completo de cada tema completo (introducción, apartados en negrita con sus ideas clave y conclusión, referencias en color), con selector de tema y escucha con tu voz.",
"✍️ Comentario de texto guiado: Manrique, Garcilaso, Quevedo, Bécquer, Cervantes y un texto argumentativo generado, paso a paso con preguntas guía, borrador, respuesta modelo, autoevaluación guardada cifrada y temporizador opcional.",
"🔤 Ortografía y acentuación: tandas de 10 ejercicios corregidos al momento con explicación (acentuación, b/v, g/j, h, ll/y, puntuación y forma correcta), con repaso de solo falladas guardado cifrado.",
"🃏 Glosario de tarjetas volteables: autores, obras y fechas tal como constan en tus resúmenes (sin inventar fechas) y conceptos de tus temas, buscable, filtrable por tema y tipo, con «ya me lo sé» guardado cifrado.",
"Oposiciones: temas 9, 10 y 11 completos desde tu temario (80 test + 20 desarrollo cada uno): el 9 «El español de América. El español en el mundo: situación y perspectivas de difusión», el 10 «La lengua como sistema. La norma lingüística. Las variedades sociales y funcionales de la lengua» y el 11 «Fonética y fonología. El sistema fonológico del español y sus variantes más significativas». En Quiz → Oposiciones eliges el tema completo y puedes practicar 10, hacer el examen de 80 con nota, repasar sus falladas, estudiar el desarrollo corto y escuchar resumen, preguntas y respuestas con tu voz y posición guardada por tema. Banco: 1088 preguntas. Ojo: los datos demográficos del tema 9 son de 1997/1999 y se declaran fechados, no actuales.",
"Oposiciones: temas 6, 7 y 8 completos desde tu temario (80 test + 20 desarrollo cada uno): el 6 «El proceso de comunicación. La situación comunicativa», el 7 «Las lenguas de España. Formación y evolución. Sus variedades dialectales» y el 8 «Bilingüismo y diglosia. Lenguas en contacto. La normalización lingüística». En Quiz → Oposiciones eliges el tema completo y puedes practicar 10, hacer el examen de 80 con nota, repasar sus falladas, estudiar el desarrollo corto y escuchar resumen, preguntas y respuestas con tu voz y posición guardada por tema. El banco pasa a 848 preguntas. Ojo: tu temario del tema 7 llega truncado en el aragonés, así que el contenido se limita a lo que trae, sin inventar el resto.",
"Oposiciones: temas 2, 4 y 5 completos desde tu temario (80 test + 20 desarrollo cada uno). En Quiz → Oposiciones eliges el tema completo y puedes practicar 10, hacer el examen de 80 con nota, repasar sus falladas, estudiar el desarrollo corto y escuchar resumen, preguntas y respuestas con tu voz y posición guardada por tema. Banco: 608 preguntas.",
"Resúmenes con formato: apartados en negrita y citas de autores y obras en color, al leer el resumen de cada tema completo en la app y en los PDF de 4 páginas. La escucha no cambia.",
"Oposiciones, Tema 1: el resumen pasa a 4 páginas, con introducción, desarrollo con citas, conclusión y referencias bibliográficas al final. La escucha del resumen incluye todo eso. Queda como patrón para los demás temas.",
"Gasolineras arreglado: el Ministerio cambió la dirección oficial de precios y la app seguía pidiendo la antigua. Ahora pide la nueva, tu ubicación se ve siempre (o el motivo si no), y Actualizar nunca se queda muerto. Si la fuente cae, se conserva la última tabla con su fecha.",
"Botón «← Volver» en todas las secciones y módulos: marcha atrás a la pantalla anterior o a Inicio, sin perder formularios a medias sin avisar.",
"Inicio enlazado: toca tareas, próximos eventos, avisos, hábitos o tarjetas y vas a su sitio. Y en próximos eventos puedes finalizar una tarea desde ahí: desaparece del bloque y queda finalizada en la Agenda.",
"Viajes: la primera página de los PDF del viaje se ve como miniatura en su tarjeta, sin entrar en el viaje; tócala para abrir el PDF entero.",
"Deportes: goleadores y asistencias en español («Partidos: 16, Goles: 22») y la etiqueta de Clasificación dice la temporada y cuándo se actualizó, ya no «Sin descargar» tras descargar.",
"Clases: una clase sin precio ya no cuenta como pendiente de cobro; se declara aparte como «sin precio» en la tarjeta y en el informe.",
"Audiolibro: la frase actual se declara como extracto de la página y el porcentaje es de frases leídas (0 % al empezar, también con una sola página).",
"Textos neutros: donde decía «este iPhone» ahora dice «este dispositivo», porque la app también se abre en otros navegadores.",
"Dietas: desde Compras y menús → Dietas, «🛒 Ingredientes a la compra» lee la foto o el PDF de la dieta en tu dispositivo y te deja revisar los ingredientes antes de añadirlos a la lista, sin duplicar.",
"Santoral completo: santo para los 366 días del año, incluido el 29 de febrero.",
"Precios por tienda: desplegables amplios de alimentos y supermercados, y observaciones por precio («Oferta sábado por la mañana»…) visibles en la comparativa.",
"Clases: toca cualquier cifra del resumen del periodo y ves la lista que la compone; «Lengua y Literatura» y «Lengua y Literatura Castellana» cuentan como la misma asignatura sin tocar tus registros.",
"Clases: nuevo PDF listado de clases (dadas y canceladas, en orden, con pagado sí/no y recuento), por alumno o todos juntos, de una semana a un curso escolar. El selector de alumno al final de Clases, encima del mes, incluye «Todos los alumnos».",
"Lotería de Navidad y del Niño: guarda tu décimo con serie, fracción, compartido, dinero jugado y lugar de compra; se comprueba solo y tu parte se calcula según lo jugado. Y el último sorteo ya muestra primer y segundo premio con número e importe, sin «[object Object]».",
"Informes enlazados: toca ingresos, gastos, notas, peso, sueño o hábitos y ves solo los registros que componen esa cifra.",
"Asistencia: toca un alumno y ves su lista de clases; al marcar presente o ausente, esas opciones se retiran y quedan Editar y Eliminar.",
"Intercambio de turnos: puedes especificar quién propuso el cambio, visible en la tarjeta.",
"Formación y cursos: añade PDF o fotos a cada curso, cifrados en local, con miniatura y abrir/descargar/compartir.",
"Deportes: los grupos de partidos se pliegan y despliegan tocando su cabecera, con el número de partidos siempre visible.",
"Visitas al cine: campo «Cine» en cada visita, con desplegable de los cines ya usados y filtro por cine.",
"Gasolineras: el mapa destaca las tres más baratas con insignias 1/2/3 y la fecha de datos en la cabecera; si el Ministerio no responde, se usa el mismo listado oficial republicado por preciosgasolina.es, declarado con su fecha.",
"Lugares visitados: al añadir un lugar nuevo, el nombre y la ubicación se rellenan solos desde tu posición, editables antes de guardar.",
"Biblioteca de archivos: tus archivos clasificados por apartado y por tipo, con contadores por grupo.",
"Volver desde un módulo abierto desde Módulos te devuelve al directorio Módulos, con tu filtro y posición.",
"Service Worker actualizado a v209 (caché renovada, con activación bajo demanda).",
];
function isExistingInstall(){
 return !!((data.settings&&data.settings.name)||(data.settings&&data.settings.lastBackupAt)||["tasks","transactions","habits","diary","meals","shopping"].some(k=>(data[k]||[]).length));
}
function releaseNotesCard(){
 if(!releaseNotesOpen&&data.settings.seenBuild===APP_BUILD)return "";
 if(!releaseNotesOpen&&!data.settings.seenBuild&&!isExistingInstall())return "";
 return '<section class="card release-notes-card"><div class="section-head"><div><h3>✦ Novedades de la versión '+esc(APP_BUILD)+'</h3><p>Lo que ha cambiado desde tu última versión</p></div></div><ul class="release-notes-list">'+RELEASE_NOTES.map(n=>'<li>'+esc(n)+'</li>').join("")+'</ul><div class="toolbar"><button class="btn primary" data-action="dismiss-release-notes">Entendido</button></div></section>';
}
/* --- Avisos de lotería en Inicio · 2026-12-10 ---
   Al abrir la app se re-comprueban una vez por sesión los números guardados
   con los últimos resultados oficiales. Solo hay tarjeta si hay premio. */
let lotteryAlert=null,lotteryAlertChecked=false;
function lotteryDrawReminderCard(){if(!window.MiDiaLottery96)return "";try{const draws=window.MiDiaLottery96.upcomingDraws(data.lotteryChecks||[],today(),{});return window.MiDiaLottery96.lotteryDrawReminderCardHtml(draws)}catch(error){return ""}}
function lotteryWinCard(){
 if(!lotteryAlert||!lotteryAlert.wins||!lotteryAlert.wins.length)return "";
 return '<section class="card lottery-win-card"><div class="section-head"><div><h3>🎉 ¡Tienes un premio de lotería!</h3><p>Revisado con los últimos resultados oficiales</p></div></div>'+lotteryAlert.wins.map(w=>'<p><b>'+esc(w.gameName)+' · '+esc(w.numbersText)+'</b><br>'+esc(w.category)+(w.prizeText?' · '+esc(w.prizeText):"")+' · sorteo del '+esc(dateText(w.drawDate))+'</p>').join("")+'<p class="muted">Recuerda: lo único válido para cobrar es la lista oficial de SELAE y el décimo o resguardo físico.</p><div class="toolbar"><button class="btn primary" data-go="lottery">Ver en Lotería</button></div></section>';
}
async function maybeCheckLotteryAlerts(){
 if(lotteryAlertChecked)return;
 lotteryAlertChecked=true;
 const checks=data.lotteryChecks||[];
 if(!checks.length||!window.MiDiaLottery||typeof window.MiDiaLottery.checkSaved!=="function")return;
 try{
  const res=await window.MiDiaLottery.checkSaved(checks);
  lotteryAlert=res;
  if(res&&res.wins&&res.wins.length&&active==="home")render();
 }catch(e){console.warn("Avisos de lotería:",e)}
}
/* --- Acciones rápidas en Inicio · 2026-12-10 --- */
function quickActionsCard(){
 return '<section class="card quick-actions-card"><div class="section-head"><div><h3>Acciones rápidas</h3><p>Sin entrar en cada módulo</p></div></div><div class="toolbar quick-actions"><button class="btn secondary" data-new="tasks">＋ Tarea</button><button class="btn secondary" data-new="transactions">＋ Gasto</button><button class="btn secondary" data-new="entries">＋ Entrada de diario</button><button class="btn secondary" data-action="scan-receipt">🧾 Escanear ticket</button></div></section>';
}
/* --- Lista de la compra desde los menús · 2026-12-10 ---
   Vista previa con cantidades agrupadas: nada se añade sin confirmar. */
let shoppingPreview=null;
function shoppingPreviewCard(){
 if(!shoppingPreview||!shoppingPreview.length)return "";
 return '<section class="card shopping-preview-card"><div class="section-head"><div><h3>Vista previa de la compra</h3><p>'+shoppingPreview.length+' '+(shoppingPreview.length===1?"producto listo":"productos listos")+' para añadir · revisa antes de confirmar</p></div></div><ul class="shopping-preview-list">'+shoppingPreview.map(it=>'<li><b>'+esc(it.title)+'</b> · '+esc(it.qtyText)+(it.notes?'<br><small class="muted">'+esc(it.notes)+'</small>':"")+'</li>').join("")+'</ul><div class="toolbar"><button class="btn primary" data-action="shopping-preview-add">Añadir '+shoppingPreview.length+' productos</button><button class="btn secondary" data-action="shopping-preview-cancel">Descartar</button></div></section>';
}
/* --- Ingredientes de una dieta a la compra (polish107) ---
   Petición de Josemi: en Compras y menús → Dietas, tras subir foto o
   PDF con la dieta, añadir sus ingredientes a la lista de la compra.
   Todo en local y reutilizando lo que ya hay: PDF con texto con el
   PDF.js empaquetado (mismo patrón que Audiolibro, con sus
   pageTextFromItems/pdfErrorMessage/hasReadableText si están), foto o
   PDF escaneado con el OCR local de document-ocr.js (MiDiaOCR, con
   progreso y cancelación), texto OCR ya guardado junto al adjunto si
   existe, y el patrón de vista previa agrupada sin duplicados de
   menús/recetas (parseDietIngredients, arriba). Nada se añade sin
   revisar: la vista previa es editable (casilla, nombre y cantidad)
   porque el OCR se equivoca. La dieta nunca se modifica en este flujo;
   si un adjunto está protegido o dañado se avisa y queda intacta. */
let dietShopNotice="",dietShopController=null,dietShopBusy=false;
function dietShopNoticeCard(){
 if(!dietShopNotice)return "";
 return '<section class="card diet-shop-notice" role="status"><div class="section-head"><div><h3>🛒 Compra desde la dieta</h3><p>'+esc(dietShopNotice)+'</p></div><button class="btn secondary" data-action="diet-shop-notice-dismiss">Entendido</button></div></section>';
}
function closeDietShopOverlay(){
 if(dietShopController){try{dietShopController.abort()}catch(_){}dietShopController=null}
 if(window.MiDiaOCR&&typeof window.MiDiaOCR.cancel==="function"){try{window.MiDiaOCR.cancel()}catch(_){}}
 document.getElementById("dietShopOverlay")?.remove();
}
function dietShopRowHtml(item){
 return '<li class="diet-shop-row"><label class="diet-shop-check"><input class="check" type="checkbox" data-diet-shop-check checked aria-label="Añadir '+esc(item.title)+' a la compra"></label>'
  +'<input class="diet-shop-title" type="text" maxlength="200" value="'+esc(item.title)+'" aria-label="Ingrediente" data-diet-shop-title>'
  +'<input class="diet-shop-qty" type="text" maxlength="40" value="'+esc(item.qtyText||"")+'" placeholder="Cantidad" aria-label="Cantidad de '+esc(item.title)+'" data-diet-shop-qty></li>';
}
function dietShopManualHtml(){
 return '<div class="diet-shop-manual"><p class="muted">¿Falta alguno o quieres añadirlo a mano?</p><div class="diet-shop-manual-row">'
  +'<input type="text" maxlength="200" placeholder="Ingrediente (ej. Tomates)" aria-label="Ingrediente a mano" data-diet-shop-manual-title>'
  +'<input type="text" maxlength="40" placeholder="Cantidad" aria-label="Cantidad a mano" data-diet-shop-manual-qty>'
  +'<button class="btn secondary" type="button" data-diet-shop-manual-add>＋ Añadir a la lista</button></div>'
  +'<button class="btn secondary" type="button" data-diet-shop-open-form>Abrir el alta normal de producto</button></div>';
}
function renderDietShopBody(overlay,html){
 const body=overlay.querySelector("[data-diet-shop-body]");
 if(body)body.innerHTML=html;
}
function dietShopStatus(overlay,message,progress){
 const status=overlay.querySelector("[data-diet-shop-status]");
 if(status)status.textContent=message;
 const bar=overlay.querySelector("[data-diet-shop-progress]");
 if(bar&&Number.isFinite(progress))bar.style.width=Math.max(0,Math.min(100,Math.round(progress*100)))+"%";
}
function dietPdfErrorMessage(error){
 if(window.MiDiaAudiolibro&&typeof window.MiDiaAudiolibro.pdfErrorMessage==="function"){
  return window.MiDiaAudiolibro.pdfErrorMessage(error).replace("No se ha guardado.","Tu dieta queda intacta.");
 }
 const name=String(error?.name||""),msg=String(error?.message||"");
 if(name==="PasswordException"||/password/i.test(msg))return "Este PDF está protegido con contraseña. Desbloquéalo primero y vuelve a adjuntarlo. Tu dieta queda intacta.";
 if(name==="InvalidPDFException"||/invalid pdf|no pdf header/i.test(msg))return "Este archivo no parece un PDF válido o está dañado. Tu dieta queda intacta.";
 return msg||"No se pudo leer este PDF. Tu dieta queda intacta.";
}
/* Texto de un PDF con el PDF.js empaquetado, como Audiolibro. Tope de
   60 páginas leídas; si hay más se declara en la vista previa. */
async function extractDietPdfText(blob,onProgress,signal){
 if(!window.pdfjsLib||typeof window.pdfjsLib.getDocument!=="function")throw new Error("El lector PDF local no está disponible en esta instalación. Actualiza la aplicación cuando tengas conexión.");
 const bytes=new Uint8Array(await blob.arrayBuffer());
 const head=String.fromCharCode(...bytes.slice(0,5));
 if(head!=="%PDF-"){const invalid=new Error("invalid pdf");invalid.name="InvalidPDFException";throw invalid}
 if(window.pdfjsLib.GlobalWorkerOptions)window.pdfjsLib.GlobalWorkerOptions.workerSrc=new URL("./vendor/pdfjs/pdf.worker.min.js",document.baseURI).href;
 const task=window.pdfjsLib.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true});
 let doc=null;
 try{
  doc=await task.promise;
  const total=doc.numPages;
  if(!Number.isInteger(total)||total<1)throw new Error("El PDF no contiene páginas legibles. Tu dieta queda intacta.");
  const limit=Math.min(total,60),pages=[];
  for(let n=1;n<=limit;n++){
   if(signal?.aborted)throw new DOMException("Extracción cancelada.","AbortError");
   const page=await doc.getPage(n);
   const content=await page.getTextContent();
   if(window.MiDiaAudiolibro&&typeof window.MiDiaAudiolibro.pageTextFromItems==="function")pages.push(window.MiDiaAudiolibro.pageTextFromItems(content?.items));
   else pages.push((content?.items||[]).map(item=>String(item?.str||"")+(item?.hasEOL?"\n":" ")).join("").trim());
   page.cleanup?.();
   if(typeof onProgress==="function")onProgress("Leyendo el texto del PDF · página "+n+" de "+total,limit?n/limit:0);
  }
  return {text:pages.join("\n\n"),pages:limit,totalPages:total,truncated:total>limit};
 }catch(error){
  if(error?.name==="AbortError")throw error;
  throw new Error(dietPdfErrorMessage(error));
 }finally{
  try{await doc?.destroy?.()}catch(_){}
  try{await task.destroy?.()}catch(_){}
 }
}
function dietTextIsReadable(text){
 if(window.MiDiaAudiolibro&&typeof window.MiDiaAudiolibro.hasReadableText==="function")return window.MiDiaAudiolibro.hasReadableText([text]);
 return (String(text||"").match(/[a-záéíóúñü]/gi)||[]).length>=30;
}
async function extractDietAttachmentText(meta,onProgress,signal){
 if(meta.ocrText&&String(meta.ocrText).trim()){
  onProgress("Usando el texto ya reconocido y guardado de «"+(meta.name||"adjunto")+"»…",1);
  return {text:String(meta.ocrText),source:"texto OCR ya guardado de «"+(meta.name||"adjunto")+"»",warnings:[]};
 }
 const item=await MiDiaStorage.getEncryptedAttachment(dataKey,meta.id);
 if(!item?.blob)throw new Error("No se encontró el archivo «"+(meta.name||"adjunto")+"». Tu dieta queda intacta.");
 const type=String(item.type||meta.type||""),name=String(item.name||meta.name||"adjunto");
 const isPdf=type==="application/pdf"||/\.pdf$/i.test(name);
 if(!isPdf&&!type.startsWith("image/"))throw new Error("«"+name+"» no es una foto ni un PDF, así que no puedo buscar ingredientes en él.");
 if(isPdf){
  const extracted=await extractDietPdfText(item.blob,onProgress,signal);
  if(dietTextIsReadable(extracted.text)){
   const warnings=extracted.truncated?["El PDF tiene "+extracted.totalPages+" páginas y solo he leído las primeras "+extracted.pages+"."]:[] ;
   return {text:extracted.text,source:"texto del PDF «"+name+"»",warnings:warnings};
  }
  onProgress("El PDF «"+name+"» no trae texto (parece escaneado): paso al OCR local, que puede tardar. Puedes cancelar.",0);
 }
 if(!window.MiDiaOCR||typeof window.MiDiaOCR.recognize!=="function")throw new Error("El OCR local no está disponible en este dispositivo. No se enviará la imagen a ningún servicio; puedes escribir los ingredientes a mano.");
 const result=await window.MiDiaOCR.recognize(item.blob,{signal:signal,onProgress:progress=>{
  onProgress((progress.status||"Reconociendo texto")+" · OCR local en este dispositivo, puede tardar",Number.isFinite(progress.progress)?progress.progress:0);
 }});
 return {text:String(result?.text||""),source:(isPdf?"OCR local del PDF escaneado «":"OCR local de la foto «")+name+"»",warnings:[]};
}
function openDietShopOverlay(diet){
 closeDietShopOverlay();
 const overlay=document.createElement("div");
 overlay.id="dietShopOverlay";overlay.className="attachment-viewer";
 overlay.innerHTML='<section class="attachment-viewer-panel diet-shop-panel" role="dialog" aria-modal="true" aria-label="Añadir ingredientes de la dieta a la compra">'
  +'<header><div><b>🛒 Ingredientes a la compra</b><small>'+esc(diet.title||"Dieta")+' · todo se lee en este dispositivo, sin enviar nada fuera</small></div>'
  +'<button class="icon-btn" type="button" data-diet-shop-close aria-label="Cerrar">×</button></header>'
  +'<div class="diet-shop-content"><div class="ocr-progress" data-diet-shop-status aria-live="polite">Preparando…</div>'
  +'<div class="progress diet-shop-progressbar" aria-hidden="true"><span data-diet-shop-progress style="width:0%"></span></div>'
  +'<div data-diet-shop-body></div></div>'
  +'<footer><button class="btn secondary" type="button" data-diet-shop-cancel>Cancelar</button>'
  +'<button class="btn primary" type="button" data-diet-shop-confirm disabled>Añadir seleccionados a la compra</button></footer></section>';
 document.body.appendChild(overlay);
 overlay.addEventListener("click",async event=>{
  if(event.target.closest("[data-diet-shop-close]")||event.target.closest("[data-diet-shop-cancel]")){closeDietShopOverlay();toast("No se ha añadido nada a la compra.");return}
  if(event.target.closest("[data-diet-shop-open-form]")){closeDietShopOverlay();openForm("shopping");return}
  if(event.target.closest("[data-diet-shop-manual-add]")){
   const titleEl=overlay.querySelector("[data-diet-shop-manual-title]"),qtyEl=overlay.querySelector("[data-diet-shop-manual-qty]");
   const title=String(titleEl?.value||"").trim();
   if(!title){dietShopStatus(overlay,"Escribe primero el ingrediente que quieres añadir a mano.");titleEl?.focus();return}
   let list=overlay.querySelector("[data-diet-shop-list]");
   if(!list){
    overlay.querySelector(".diet-shop-manual")?.insertAdjacentHTML("beforebegin",'<ul class="diet-shop-list" data-diet-shop-list></ul>');
    list=overlay.querySelector("[data-diet-shop-list]");
   }
   list.insertAdjacentHTML("beforeend",dietShopRowHtml({title:title,qtyText:String(qtyEl?.value||"").trim()}));
   const confirm=overlay.querySelector("[data-diet-shop-confirm]");if(confirm)confirm.disabled=false;
   dietShopStatus(overlay,"«"+title+"» añadido a la vista previa. Revisa la lista y confirma para guardarlo en la compra.");
   const nextTitle=overlay.querySelector("[data-diet-shop-manual-title]");if(nextTitle){nextTitle.value="";nextTitle.focus()}
   const nextQty=overlay.querySelector("[data-diet-shop-manual-qty]");if(nextQty)nextQty.value="";
   return;
  }
  if(event.target.closest("[data-diet-shop-confirm]"))await confirmDietShop(overlay,diet);
 });
 return overlay;
}
function renderDietShopPreview(overlay,result,sourceLabel,warnings){
 const confirm=overlay.querySelector("[data-diet-shop-confirm]");
 const notes=[];
 if(sourceLabel)notes.push("Fuente: "+sourceLabel+".");
 for(const warning of warnings||[])notes.push(warning);
 if(result.already.length)notes.push("Ya estaban en tu lista de la compra y no se vuelven a añadir: "+result.already.join(", ")+".");
 if(result.inPantry.length)notes.push("Ya los tienes en la despensa y no se añaden: "+result.inPantry.join(", ")+".");
 if(result.items.length){
  dietShopStatus(overlay,result.items.length+" "+plural(result.items.length,"ingrediente listo","ingredientes listos")+" para añadir. Revisa nombres y cantidades (la lectura puede equivocarse), desmarca lo que no quieras y confirma.",1);
  renderDietShopBody(overlay,(notes.length?'<p class="muted diet-shop-notes">'+esc(notes.join(" "))+'</p>':"")
   +'<ul class="diet-shop-list" data-diet-shop-list>'+result.items.map(dietShopRowHtml).join("")+'</ul>'+dietShopManualHtml());
  if(confirm)confirm.disabled=false;
 }else{
  dietShopStatus(overlay,"No he detectado ningún ingrediente en esta dieta. No se ha añadido nada.",1);
  renderDietShopBody(overlay,'<p class="muted diet-shop-notes">'+esc((notes.length?notes.join(" ")+" ":"")
   +"Solo detecto listas de ingredientes, viñetas y líneas con cantidades; un menú semanal escrito en prosa no se trocea. Puedes añadir los productos a mano aquí mismo o abrir el alta normal.")+'</p>'+dietShopManualHtml());
  if(confirm)confirm.disabled=true;
 }
}
function renderDietShopError(overlay,message){
 const confirm=overlay.querySelector("[data-diet-shop-confirm]");
 dietShopStatus(overlay,message,1);
 renderDietShopBody(overlay,'<p class="muted diet-shop-notes">Tu dieta queda intacta y no se ha añadido nada a la compra. Puedes añadir los productos a mano aquí mismo o abrir el alta normal.</p>'+dietShopManualHtml());
 if(confirm)confirm.disabled=true;
}
async function confirmDietShop(overlay,diet){
 const rows=[...overlay.querySelectorAll(".diet-shop-row")];
 const selected=rows.filter(row=>row.querySelector("[data-diet-shop-check]")?.checked).map(row=>({
  title:String(row.querySelector("[data-diet-shop-title]")?.value||"").trim().slice(0,200),
  qtyText:String(row.querySelector("[data-diet-shop-qty]")?.value||"").trim().slice(0,40)
 })).filter(item=>item.title);
 if(!selected.length){dietShopStatus(overlay,"No hay ningún ingrediente seleccionado. Marca al menos uno o añade uno a mano.");return}
 const pending=new Set(records("shopping").filter(x=>!x.done).flatMap(x=>[normalizeText(x.title),normalizeText(parseShoppingIngredient(x.title).name)]));
 const toAdd=[],skipped=[];
 for(const item of selected){
  const key=normalizeText(item.title);
  if(pending.has(key)){skipped.push(item.title);continue}
  pending.add(key);toAdd.push(item);
 }
 if(!toAdd.length){
  dietShopStatus(overlay,"Esos ingredientes ya están en tu lista de la compra ("+skipped.join(", ")+"), así que no he añadido nada nuevo. Puedes corregir un nombre o cerrar.");
  return;
 }
 const confirm=overlay.querySelector("[data-diet-shop-confirm]");
 if(confirm)confirm.disabled=true;
 const before=records("shopping").length;
 for(const item of toAdd){
  records("shopping").push({
   id:crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random()),
   createdAt:new Date().toISOString(),title:item.title,quantity:item.qtyText,category:"Otros",
   notes:(item.qtyText?"Cantidad: "+item.qtyText+" · ":"")+"Desde la dieta «"+(diet.title||"sin título")+"»"
  });
 }
 if(!await save()){
  records("shopping").splice(before);
  if(confirm)confirm.disabled=false;
  dietShopStatus(overlay,"No se pudo guardar la lista de la compra, así que no he añadido nada. Comprueba el almacenamiento y vuelve a confirmar.");
  toast("No se pudo guardar la lista de la compra.");
  return;
 }
 const summary=toAdd.length+" "+plural(toAdd.length,"producto añadido","productos añadidos")+" a la lista de la compra desde la dieta «"+(diet.title||"sin título")+"»"
  +(skipped.length?". Ya estaban y no se han duplicado: "+skipped.join(", ")+".":".");
 dietShopNotice=summary;
 closeDietShopOverlay();
 render();
 toast(summary);
}
async function addDietToShopping(id){
 const diet=records("dietPlans").find(x=>x.id===id);
 if(!diet){toast("No se encontró esa dieta.");return}
 if(dietShopBusy){toast("Ya estoy leyendo una dieta. Espera un momento o cancela la lectura.");return}
 dietShopBusy=true;
 const overlay=openDietShopOverlay(diet);
 const controller=new AbortController();dietShopController=controller;
 const onProgress=(message,progress)=>{if(overlay.isConnected)dietShopStatus(overlay,message,progress)};
 try{
  onProgress("Buscando la foto o el PDF de esta dieta…",0);
  let attachments=[];
  try{attachments=await MiDiaStorage.listEncryptedAttachments(dataKey,diet.id)}
  catch(error){console.warn("Adjuntos de la dieta:",error);throw new Error("No se pudieron consultar los adjuntos de esta dieta. Tu dieta queda intacta.")}
  const readable=(attachments||[]).filter(a=>String(a.type||"").startsWith("image/")||a.type==="application/pdf"||/\.pdf$/i.test(a.name||""));
  const existingTitles=records("shopping").filter(x=>!x.done).map(x=>x.title);
  const pantryTitles=records("pantry").map(x=>x.title);
  if(readable.length){
   const texts=[],sources=[],warnings=[];
   for(const meta of readable){
    if(controller.signal.aborted)throw new DOMException("Extracción cancelada.","AbortError");
    try{
     const extracted=await extractDietAttachmentText(meta,onProgress,controller.signal);
     if(extracted.text.trim()){texts.push(extracted.text);sources.push(extracted.source)}
     warnings.push(...(extracted.warnings||[]));
    }catch(error){
     if(error?.name==="AbortError")throw error;
     console.warn("Adjunto de dieta no legible:",error);
     warnings.push(error?.message||"Un adjunto no se pudo leer. Tu dieta queda intacta.");
    }
   }
   if(texts.length){
    const result=parseDietIngredients(texts.join("\n\n"),existingTitles,pantryTitles);
    if(result.detected||!String(diet.dietText||"").trim()){
     if(overlay.isConnected)renderDietShopPreview(overlay,result,sources.join(" + "),warnings);
     return;
    }
    warnings.push("En el adjunto no he detectado ingredientes; he mirado también el texto guardado de la dieta.");
    const fromText=parseDietIngredients(diet.dietText,existingTitles,pantryTitles);
    if(overlay.isConnected)renderDietShopPreview(overlay,fromText,"texto guardado de la dieta (Alimentos, cantidades y pauta)",warnings);
    return;
   }
   if(String(diet.dietText||"").trim()){
    warnings.push("No he podido leer el adjunto; he mirado el texto guardado de la dieta.");
    const fromText=parseDietIngredients(diet.dietText,existingTitles,pantryTitles);
    if(overlay.isConnected)renderDietShopPreview(overlay,fromText,"texto guardado de la dieta (Alimentos, cantidades y pauta)",warnings);
    return;
   }
   if(overlay.isConnected)renderDietShopError(overlay,warnings.join(" ")||"No se pudo leer la foto o el PDF de esta dieta.");
   return;
  }
  if(String(diet.dietText||"").trim()){
   onProgress("Esta dieta no tiene foto ni PDF adjunto: busco ingredientes en su texto guardado…",1);
   const result=parseDietIngredients(diet.dietText,existingTitles,pantryTitles);
   if(overlay.isConnected)renderDietShopPreview(overlay,result,"texto guardado de la dieta (Alimentos, cantidades y pauta)",[]);
   return;
  }
  if(overlay.isConnected)renderDietShopError(overlay,"Esta dieta todavía no tiene foto, PDF ni texto con ingredientes. Adjunta la foto o el PDF con «Editar · adjuntar» y vuelve a tocar «Ingredientes a la compra».");
 }catch(error){
  if(error?.name==="AbortError"||controller.signal.aborted){
   if(overlay.isConnected){closeDietShopOverlay();toast("Lectura de la dieta cancelada. No se ha añadido nada.")}
   return;
  }
  console.warn("Ingredientes de la dieta:",error);
  if(overlay.isConnected)renderDietShopError(overlay,error?.message||"No se pudo leer esta dieta.");
 }finally{
  if(dietShopController===controller)dietShopController=null;
  dietShopBusy=false;
 }
}
/* --- Resumen semanal automático en Inicio · 2026-12-10 (test.94) ---
   Reutiliza advisorSummaryData("week"): solo aparece si hay datos de
   esta semana en algún módulo. */
function weeklySummaryCard(){
 const s=advisorSummaryData("week");
 if(!s.groups.length)return "";
 const wanted=["Gastos","Tareas y agenda","Hábitos","Turnos"];
 const rows=[];
 wanted.forEach(title=>{const g=s.groups.find(x=>x.title===title);if(g&&g.rows&&g.rows[0])rows.push({label:title,value:g.rows[0].value})});
 if(!rows.length)return "";
 return '<section class="card weekly-summary-card"><div class="section-head"><div><h3>Tu semana, en resumen</h3><p>'+esc(s.label)+'</p></div><button class="btn secondary" data-go="advisor">Ver informe</button></div><div class="weekly-summary-rows">'+rows.map(r=>'<div class="weekly-summary-row weekly-summary-row--link" data-go="'+({Gastos:"finance","Tareas y agenda":"calendar","Hábitos":"habits",Turnos:"shifts"}[r.label]||"advisor")+'" title="Toca para verlo en su apartado"><b>'+esc(r.label)+'</b><span>'+esc(r.value)+'</span></div>').join("")+'</div><small class="muted">Comparado con la semana anterior. El informe completo, con gráficos y PDF, está en el Asesor.</small></section>';
}
function advisorTipCard(){
 if(advisorTipDismissed)return "";
 const tip=advisorNextTip();
 if(!tip)return "";
 return '<section class="card advisor-tip-card advisor-clickable" data-advisor-go="suggestions" title="Toca para verlo en el Asesor"><div class="section-head"><div><h3>✦ Sugerencia del asesor</h3><p>'+esc(tip.title)+'</p></div></div><p class="advisor-tip-text">'+esc(tip.text)+'</p><div class="toolbar"><button class="btn primary" data-go="advisor">Ver en el Asesor</button><button class="btn secondary" data-action="advisor-dismiss-tip">Descartar</button></div></section>';
}
function advisorSelfChecks(r){
 const issues=[];
 if(globalThis.MiDiaBackup97){var _bs=globalThis.MiDiaBackup97.backupWarningStatus({lastBackupAt:data.settings.lastBackupAt,hasData:globalThis.MiDiaBackup97.hasUserData(data),todayIso:today(),reminderDays:effectiveBackupReminderDays(data.settings.backupReminderDays)});var _bi=globalThis.MiDiaBackup97.advisorBackupWarning(_bs);if(_bi)issues.push(_bi);}else if(r.backupDue)issues.push({key:"backup",title:"La copia de seguridad está desactualizada",text:r.backupElapsed===null?"Aún no has confirmado ninguna copia cifrada de tus datos. Si pierdes el móvil o se borra la app, no podrías recuperarlos.":"Han pasado "+r.backupElapsed+" días desde tu última copia cifrada. Haz una copia nueva para no perder tus datos.",action:"backup",actionLabel:"Crear copia cifrada"});
 if(r.duplicates.length){const n=r.duplicates.reduce((s,g)=>s+g.length-1,0);issues.push({key:"duplicates",title:"Hay tareas repetidas",text:"Tienes "+n+" "+plural(n,"tarea repetida","tareas repetidas")+" con el mismo nombre y la misma fecha. Puede que se hayan creado dos veces sin querer.",fix:"duplicates",fixLabel:"Mover duplicados a la papelera",go:"calendar",goLabel:"Revisar en Calendario"})}
 const orphans=r.orphanHabits.length+r.orphanRoutines.length;
 if(orphans)issues.push({key:"orphans",title:"Hay marcas de hábitos que ya no existen",text:orphans+" "+plural(orphans,"marca guardada","marcas guardadas")+" pertenecen a hábitos o rutinas que se borraron. No afectan a tus datos actuales, pero conviene limpiarlas.",fix:"orphans",fixLabel:"Limpiar marcas"});
 if(r.badAmounts.length)issues.push({key:"amounts",title:"Hay movimientos con importes raros",text:r.badAmounts.length+" "+plural(r.badAmounts.length,"movimiento tiene","movimientos tienen")+" un importe vacío, negativo o no válido. Revísalos en Gastos: el total del mes puede estar mal.",go:"finance",goLabel:"Revisar en Gastos"});
 if(r.badDates.length)issues.push({key:"dates",title:"Hay tareas con datos incompletos",text:r.badDates.length+" "+plural(r.badDates.length,"tarea tiene","tareas tienen")+" el título vacío o una fecha no válida. Revísalas en Calendario.",go:"calendar",goLabel:"Revisar en Calendario"});
 if(r.newsErrors.length)issues.push({key:"news",title:"Algunas fuentes de noticias no responden",text:"La última vez, no devolvieron noticias: "+r.newsErrors.slice(0,3).join(", ")+(r.newsErrors.length>3?" y "+(r.newsErrors.length-3)+" más":"")+". No es un fallo de tus datos: es la fuente. Pulsa «Actualizar noticias» para intentarlo de nuevo.",action:"news",actionLabel:"Actualizar noticias"});
 if(r.newsStale)issues.push({key:"news-stale",title:"Las noticias que ves tienen más de una semana",text:"La última descarga de noticias es de hace más de 7 días. Pulsa «Actualizar noticias» para traer las de hoy.",action:"news",actionLabel:"Actualizar noticias"});
 if(r.missingFixed&&r.missingFixed.length)issues.push({key:"fixed",title:"Faltan gastos fijos de este mes",text:"Estos gastos fijos de meses anteriores aún no están registrados este mes: "+r.missingFixed.slice(0,3).join(", ")+(r.missingFixed.length>3?" y "+(r.missingFixed.length-3)+" más":"")+". Regístralos para que el balance del mes sea real.",go:"finance",goLabel:"Revisar en Gastos"});
 if(r.trashCount>50)issues.push({key:"trash",title:"La papelera tiene "+r.trashCount+" elementos",text:"Los elementos eliminados siguen guardados en la papelera. Si ya no los necesitas, vacíala para liberar espacio.",action:"empty-trash",actionLabel:"Vaciar la papelera"});
 return issues;
}
function advisorAlertsCard(scope){
 if(advisorAlertsDismissed&&scope==="home")return "";
 const issues=advisorSelfChecks(advisorReport());
 const shown=scope==="home"?issues.filter(i=>i.key!=="backup"):issues;
 if(!shown.length)return scope==="advisor"?'<section class="card advisor-ok-card"><h3>✓ Autocomprobación: todo en orden</h3><p class="muted">He revisado tus datos, las fuentes de noticias y las copias: no he visto nada raro. Si algo cambia, te avisaré aquí mismo y en Inicio.</p></section>':"";
 return '<section class="card expiry-alert advisor-alert-card"'+(scope==="advisor"?' id="advisorAlerts"':'')+'><div class="section-head"><div><h3>⚠ El Asesor ha detectado algo</h3><p>Son avisos, no órdenes: revísalos cuando puedas</p></div>'+(scope==="home"?'<button class="item-action" data-action="advisor-dismiss-alerts">Ocultar por ahora</button>':"")+'</div><ul class="advisor-alert-list">'+shown.map(i=>'<li class="advisor-clickable" data-advisor-go="alerts" title="Toca para verlo en el Asesor"><b>'+esc(i.title)+'</b><p>'+esc(i.text)+'</p><div class="toolbar">'+(i.fix?'<button class="btn secondary" data-action="advisor-fix" data-fix="'+i.fix+'">'+esc(i.fixLabel||"Corregir")+'</button>':"")+(i.go?'<button class="btn secondary" data-go="'+i.go+'">'+esc(i.goLabel||"Ir a verlo")+'</button>':"")+(i.action?'<button class="btn secondary" data-action="'+i.action+'">'+esc(i.actionLabel||"Intentarlo de nuevo")+'</button>':"")+'</div></li>').join("")+'</ul></section>';
}
function advisorAppSuggestions(r){
 const out=[];
 const emptyModules=[["projects","Viajes y proyectos"],["students","Clases particulares"],["dietPlans","Dietas y pautas"],["places","Lugares visitados"],["pantry","Despensa"]];
 emptyModules.forEach(([col,name])=>{if(!records(col).length)out.push("«"+name+"» está vacío. Si lo vas a usar, empieza añadiendo un elemento; si no, puedes ignorarlo, no molesta.")});
 if(r.expenses.length&&!records("budgets").length)out.push("No tienes ningún presupuesto mensual. Crea uno para «"+(r.topCat?r.topCat[0]:"tu mayor gasto")+"» con el límite de lo que gastaste este mes y el Asesor te avisará si te pasas.");
 if(records("tasks").length&&!r.habits.length)out.push("Tienes tareas pero ningún hábito. Si hay algo que quieres hacer a diario, créalo como hábito y el Asesor seguirá tu racha.");
 return out.slice(0,4);
}
async function advisorApplyFix(kind){
 const r=advisorReport();
 if(kind==="duplicates"){
  const ids=r.duplicates.flatMap(g=>g.slice(1).map(x=>x.id));
  if(!ids.length){toast("Ya no hay tareas duplicadas.");return}
  if(!(await confirmDialog("Se moverán "+ids.length+" "+plural(ids.length,"tarea duplicada","tareas duplicadas")+" a la papelera. Podrás recuperarlas desde allí.","Corregir tareas duplicadas")))return;
  ids.forEach(id=>{const x=records("tasks").find(z=>z.id===id);if(x){data.trash.push({collection:"tasks",item:x,deletedAt:new Date().toISOString()});data.tasks=data.tasks.filter(z=>z.id!==id)}});
  if(!await save()){toast("No se pudo guardar la corrección.");return}
  render();toast("Tareas duplicadas movidas a la papelera.");
 }else if(kind==="orphans"){
  const n=r.orphanHabits.length+r.orphanRoutines.length;
  if(!n){toast("Ya no hay marcas huérfanas.");return}
  if(!(await confirmDialog("Se eliminarán "+n+" "+plural(n,"marca huérfana","marcas huérfanas")+" de hábitos o rutinas que ya no existen. Tus hábitos actuales no se tocan.","Limpiar marcas huérfanas")))return;
  r.orphanHabits.forEach(id=>delete data.habitChecks[id]);
  r.orphanRoutines.forEach(id=>delete data.routineChecks[id]);
  if(!await save()){toast("No se pudo guardar la corrección.");return}
  render();toast("Marcas huérfanas eliminadas.");
 }
}
function advisorPage(){
 const r=advisorReport();
 const finance=advisorFinanceAdvice(r),nutrition=advisorNutritionAdvice(r),habits=advisorHabitsAdvice(r),time=advisorTimeAdvice(r);
 const priorityLabel={alta:"Prioridad alta",media:"Prioridad media",baja:"Prioridad baja"};
 const itemHtml=a=>'<div class="advisor-item"><span class="pill advisor-priority-'+a.priority+'">'+priorityLabel[a.priority]+'</span><b>'+esc(a.title)+'</b><p>'+esc(a.body)+'</p>'+(a.follow?'<small>Seguimiento: '+esc(a.follow)+'</small>':"")+'</div>';
 const card=(icon,title,items,emptyText)=>'<section class="card"><h3>'+icon+' '+esc(title)+'</h3>'+(items.length?items.map(itemHtml).join(""):'<p class="muted">'+esc(emptyText)+'</p>')+'</section>';
 const suggestions=advisorAppSuggestions(r);
 return heading("Asesor","Consejos profesionales sobre tus datos, calculados en este dispositivo",'<div class="toolbar"><button class="btn secondary" data-action="advisor-refresh-news">📰 Actualizar noticias</button><button class="btn secondary" data-action="advisor-refresh">Actualizar informe</button></div>')
 +advisorAlertsCard("advisor")
 +'<div class="stats-grid">'+stat("Gastos del mes",money(r.expenseTotal),"€")+stat("Mejor racha",r.bestStreak?r.bestStreak.streak+" "+plural(r.bestStreak.streak,"día","días"):"—","◉")+stat("Horas de trabajo",r.workHours.toLocaleString("es-ES",{maximumFractionDigits:1}),"◷")+stat("Comidas · 7 días",String(r.weekMeals.length),"⌑")+'</div>'
 +'<section class="card advisor-privacy"><h3>Privado y orientativo</h3><p class="muted">El Asesor lee solo los datos guardados en este dispositivo y no envía nada a ningún servidor. Sus consejos se basan en tus cifras reales y son orientativos: no sustituyen a un profesional titulado. Si el tema es salud, consulta a un médico o a un dietista-nutricionista; si es dinero, a un asesor financiero.</p></section>'
 +'<div class="content-grid">'+card("💶","Finanzas personales",finance,"Registra gastos durante unos días y te diré en qué se va el dinero.")+card("🥗","Nutrición y menús",nutrition,"Registra tus comidas de la semana y te diré si el menú está equilibrado.")+'</div>'
 +'<div class="content-grid" style="margin-top:16px">'+card("◉","Hábitos y constancia",habits,"Crea un hábito y márcalo cada día para que el Asesor siga tu racha.")+card("◷","Tiempo, descanso y trabajo",time,"Registra tus turnos y tus horas de sueño para que el Asesor revise tu carga.")+'</div>'
 +'<section class="card" id="advisorSuggestions" style="margin-top:16px"><h3>Mejoras que te propongo para la app</h3><p class="muted">Son sugerencias, no órdenes: tú decides si hacerlas.</p>'+(suggestions.length?'<ul class="advisor-list">'+suggestions.map(s=>'<li>'+esc(s)+'</li>').join("")+'</ul>':'<p class="muted">No veo nada que cambiar por ahora: usas los módulos con datos y todo está en orden.</p>')+'</section>'
 +'<section class="card advisor-summaries" style="margin-top:16px"><div class="section-head"><div><h3>Resúmenes periódicos</h3><p>Diario, semanal, mensual y anual: todos los módulos con datos y su evolución</p></div></div>'
 +'<div class="toolbar advisor-summary-tabs" role="group" aria-label="Periodo del resumen">'
 +["day","week","month","year"].map(k=>'<button type="button" class="btn '+(advisorSummaryPeriod===k?"primary":"secondary")+'" data-action="advisor-summary-period" data-period="'+k+'">'+({day:"Día",week:"Semana",month:"Mes",year:"Año"})[k]+'</button>').join("")
 +'</div>'
 +advisorSummaryHtml(advisorSummaryPeriod)
 +'<div class="toolbar" style="margin-top:12px"><button class="btn primary" data-action="advisor-summary-pdf">⬇ Descargar resumen en PDF</button><small class="muted">El PDF se genera en este dispositivo con el generador local de la app. En iPhone, guárdalo en Archivos.</small></div></section>'
 +'<section class="card advisor-chat" style="margin-top:16px"><div class="section-head"><div><h3>Pregunta al Asesor</h3><p>Por escrito o por voz, con respuesta escrita y leída en voz alta</p></div><button class="btn secondary" data-action="advisor-clear-chat">Borrar conversación</button></div>'
 +'<form id="advisorForm" class="advisor-form"><input class="search-input advisor-input" id="advisorInput" placeholder="Ej. ¿Cómo puedo ahorrar este mes?" autocomplete="off"><button type="button" class="btn secondary advisor-mic" id="advisorMic" data-action="advisor-mic" aria-label="Dictar pregunta">🎙 Dictar</button><button class="btn primary" type="submit">Preguntar</button></form>'
 +((window.SpeechRecognition||window.webkitSpeechRecognition)?'<p class="muted">El dictado usa el reconocimiento de voz del navegador y puede enviar el audio a sus servidores.</p>':"")
 +'<div class="toolbar advisor-voice-controls"><label class="advisor-voice-option"><input type="checkbox" id="advisorVoiceToggle" '+(advisorVoiceEnabled()?"checked":"")+'><span>Leer la respuesta en voz alta</span></label><label class="advisor-voice-option">Velocidad <select id="advisorRate"><option value="0.8" '+(advisorRate()===0.8?"selected":"")+'>Lenta</option><option value="1" '+(advisorRate()===1?"selected":"")+'>Normal</option><option value="1.2" '+(advisorRate()===1.2?"selected":"")+'>Rápida</option></select></label><button type="button" class="btn secondary" data-action="advisor-stop-speech">■ Detener voz</button></div>'
 +'<div class="assistant-suggestions"><button class="item-action" type="button" data-advisor-prompt="¿Cómo puedo ahorrar este mes?">Ahorrar este mes</button><button class="item-action" type="button" data-advisor-prompt="¿Cómo va mi dieta esta semana?">Mi dieta esta semana</button><button class="item-action" type="button" data-advisor-prompt="¿Qué hábito me está costando?">Mis hábitos</button><button class="item-action" type="button" data-advisor-prompt="¿Duermo lo suficiente?">Mi descanso</button><button class="item-action" type="button" data-advisor-prompt="¿Cuánto trabajo este mes?">Mi carga de trabajo</button><button class="item-action" type="button" data-advisor-prompt="Dame un resumen de cómo voy">Resumen de cómo voy</button></div>'
 +'<div class="advisor-commands"><h4>Órdenes que entiende el Asesor</h4><p class="muted">También puedes pedirle que haga cosas, no solo preguntar. Toca un ejemplo:</p><div class="assistant-suggestions"><button class="item-action" type="button" data-advisor-prompt="Cuéntame mi día">Cuéntame mi día</button><button class="item-action" type="button" data-advisor-prompt="Actualiza las noticias">Actualizar las noticias</button><button class="item-action" type="button" data-advisor-prompt="Haz una copia de seguridad">Hacer una copia de seguridad</button><button class="item-action" type="button" data-advisor-prompt="Enséñame mis gastos de esta semana">Gastos de esta semana</button><button class="item-action" type="button" data-advisor-prompt="Borra las tareas completadas">Borrar tareas completadas</button><button class="item-action" type="button" data-advisor-prompt="Ponme un recordatorio">Poner un recordatorio</button><button class="item-action" type="button" data-advisor-prompt="Vacía la papelera">Vaciar la papelera</button><button class="item-action" type="button" data-advisor-prompt="Descarga el resumen en PDF">Resumen en PDF</button><button class="item-action" type="button" data-advisor-prompt="Abre los gastos">Abrir los gastos</button><button class="item-action" type="button" data-advisor-prompt="Apunta un gasto de 20 € en comida">Apunta un gasto de 20 € en comida</button><button class="item-action" type="button" data-advisor-prompt="Añade una tarea para mañana a las 10:30">Añade una tarea para mañana a las 10:30</button><button class="item-action" type="button" data-advisor-prompt="Anota en el diario: hoy ha sido un buen día">Anota en el diario: hoy ha sido un buen día</button><button class="item-action" type="button" data-advisor-prompt="¿Qué tiempo hará mañana?">¿Qué tiempo hará mañana?</button></div></div>'
 +'<div id="advisorChat" class="advisor-chat-log" aria-live="polite">'+advisorChatHtml()+'</div>'
 +'<div class="toolbar"><button class="btn primary" data-advisor-prompt="Cuéntame mi día">✦ Cuéntame mi día</button><button class="btn secondary" data-action="share-tell-day">Compartir mi día</button></div>'
 +'<small class="muted">El dictado por voz depende del navegador: en Safari de iPhone no está disponible y la pregunta debe escribirse. La lectura en voz alta sí funciona en Safari.</small><br><small class="muted">Versión de la app en este dispositivo: '+APP_BUILD+'</small></section>';
}
let advisorSummaryPeriod="month";
function advisorPeriodRange(kind,offset){
 const now=new Date();
 if(kind==="day"){const d=new Date(now);d.setDate(d.getDate()+offset);return {start:keyDate(d),end:keyDate(d)}}
 if(kind==="week"){const d=new Date(now);d.setDate(d.getDate()-((d.getDay()+6)%7)+offset*7);const s=new Date(d),e=new Date(d);e.setDate(e.getDate()+6);return {start:keyDate(s),end:keyDate(e)}}
 if(kind==="month"){const s=new Date(now.getFullYear(),now.getMonth()+offset,1),e=new Date(s.getFullYear(),s.getMonth()+1,0);return {start:keyDate(s),end:keyDate(e)}}
 const y=now.getFullYear()+offset;return {start:y+"-01-01",end:y+"-12-31"};
}
function advisorPeriodLabel(kind,range){
 const f=d=>new Date(d+"T12:00:00").toLocaleDateString("es-ES",{day:"numeric",month:"long",year:"numeric"});
 if(kind==="day")return f(range.start);
 if(kind==="week")return "Semana del "+f(range.start)+" al "+f(range.end);
 if(kind==="month")return new Date(range.start+"T12:00:00").toLocaleDateString("es-ES",{month:"long",year:"numeric"});
 return "Año "+range.start.slice(0,4);
}
function advisorFmtDelta(cur,prev,fmt){
 if(prev===null||prev===undefined)return "sin datos del periodo anterior";
 if(cur===prev)return "igual que el periodo anterior";
 const diff=cur-prev,sign=diff>0?"+":"−";
 let out=sign+fmt(Math.abs(diff));
 if(prev!==0)out+=" ("+sign+Math.round(Math.abs(diff)/Math.abs(prev)*100)+" %)";
 return out+" respecto al periodo anterior";
}
function advisorSummaryData(kind){
 const cur=advisorPeriodRange(kind,0),prev=advisorPeriodRange(kind,-1);
 const todayKey=today();
 const daysCounted=range=>{const end=range.end>todayKey?todayKey:range.end;const a=new Date(range.start+"T12:00:00"),b=new Date(end+"T12:00:00");return Math.max(0,Math.round((b-a)/86400000)+1)};
 const inR=(arr,range)=>arr.filter(x=>(x.date||"")>=range.start&&(x.date||"")<=range.end);
 const txIn=(range,type)=>records("transactions").filter(x=>x.type===type&&(x.date||"")>=range.start&&(x.date||"")<=range.end);
 const expTotal=r=>txIn(r,"Gasto").reduce((s,x)=>s+Number(x.amount||0),0);
 const incTotal=r=>txIn(r,"Ingreso").reduce((s,x)=>s+Number(x.amount||0),0);
 const byCat={};txIn(cur,"Gasto").forEach(x=>{const c=x.category||"Otros";byCat[c]=(byCat[c]||0)+Number(x.amount||0)});
 const topCat=Object.entries(byCat).sort((a,b)=>b[1]-a[1])[0];
 const habits=records("habits");
 const habitRate=range=>{const days=daysCounted(range);if(!habits.length||!days)return null;let done=0;habits.forEach(h=>{const checks=data.habitChecks[h.id]||{};Object.keys(checks).forEach(d=>{if(checks[d]&&d>=range.start&&d<=range.end)done++})});return {rate:done/(habits.length*days),done,possible:habits.length*days}};
 const hrCur=habitRate(cur),hrPrev=habitRate(prev);
 const bestStreak=habits.map(h=>habitStreak(h.id)).reduce((m,v)=>Math.max(m,v),0);
 const routinesDone=range=>{let n=0;records("routines").forEach(rt=>{const checks=data.routineChecks[rt.id]||{};Object.keys(checks).forEach(d=>{if(checks[d]&&d>=range.start&&d<=range.end)n++})});return n};
 const wbIn=(k,range)=>records("wellbeing").filter(x=>x.kind===k&&(x.date||"")>=range.start&&(x.date||"")<=range.end);
 const avgVal=arr=>arr.length?arr.reduce((s,x)=>s+Number(x.value||0),0)/arr.length:null;
 const sleepCur=avgVal(wbIn("Sueño",cur).filter(x=>Number.isFinite(Number(x.value))));
 const sleepPrev=avgVal(wbIn("Sueño",prev).filter(x=>Number.isFinite(Number(x.value))));
 const sleepCount=wbIn("Sueño",cur).filter(x=>Number.isFinite(Number(x.value))).length;
 const lastWeight=range=>{const arr=wbIn("Peso",range).filter(x=>Number.isFinite(Number(x.value))).sort((a,b)=>(a.date||"").localeCompare(b.date||""));return arr.length?Number(arr[arr.length-1].value):null};
 const weightCur=lastWeight(cur),weightPrev=lastWeight(prev);
 const waterArr=wbIn("Agua",cur).filter(x=>Number.isFinite(Number(x.value)));
 const waterAvg=waterArr.length?waterArr.reduce((s,x)=>s+Number(x.value),0)/Math.max(1,daysCounted(cur)):null;
 const sportMin=r=>wbIn("Deporte",r).concat(wbIn("Caminata",r)).filter(x=>Number.isFinite(Number(x.duration))).reduce((s,x)=>s+Number(x.duration),0);
 const lessonsIn=r=>records("lessons").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const lessonsCur=lessonsIn(cur),lessonsPrev=lessonsIn(prev);
 const lessonsPaid=r=>r.filter(x=>x.paid==="Sí").reduce((s,x)=>s+Number(x.amount||0),0);
 const lessonsUnpaid=lessonsCur.filter(x=>x.paid==="No"&&Number(x.amount||0)>0);
 const unpaidTotal=lessonsUnpaid.reduce((s,x)=>s+Number(x.amount||0),0);
 const evalsIn=r=>records("evaluations").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const evalsCur=evalsIn(cur);
 const evalAvg=arr=>{const v=arr.filter(x=>Number.isFinite(Number(x.score))&&Number(x.maxScore)>0);return v.length?v.reduce((s,x)=>s+Number(x.score)/Number(x.maxScore),0)/v.length*10:null};
 const evalAvgCur=evalAvg(evalsCur),evalAvgPrev=evalAvg(evalsIn(prev));
 const shiftsIn=r=>records("shifts").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const workHours=r=>shiftsIn(r).filter(x=>isWorkShiftKind(x.kind)).reduce((s,x)=>s+shiftDuration(x),0);
 const nightCount=r=>shiftsIn(r).filter(x=>x.kind==="Noche").length;
 const restCount=r=>shiftsIn(r).filter(x=>x.kind==="Descanso").length;
 const mealsIn=r=>records("meals").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const mealsCur=mealsIn(cur),mealsPrev=mealsIn(prev);
 const dishesCur=[...new Set(mealsCur.map(x=>(x.title||"").trim()).filter(Boolean))].length;
 const vegCur=mealsCur.filter(m=>advisorMealGroup(m.title)==="verdura").length;
 const tasksIn=r=>records("tasks").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const tasksCur=tasksIn(cur),tasksPrev=tasksIn(prev);
 const tasksDoneCur=tasksCur.filter(x=>x.done).length;
 const eventsIn=r=>records("events").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const entriesCur=inR(records("diary"),cur),entriesPrev=inR(records("diary"),prev);
 const moods={};entriesCur.forEach(x=>{if(x.mood)moods[x.mood]=(moods[x.mood]||0)+1});
 const topMood=Object.entries(moods).sort((a,b)=>b[1]-a[1])[0];
 const memoriesCur=inR(records("memories"),cur);
 const voiceIn=r=>(data.voiceNotes||[]).filter(x=>((x.createdAt||"").slice(0,10)>=r.start&&(x.createdAt||"").slice(0,10)<=r.end));
 const projectsIn=r=>records("projects").filter(x=>{const s=x.start||"",e=x.end||"";return (s&&s<=r.end&&(e===""||e>=r.start))||(s===""&&e&&e>=r.start&&e<=r.end)});
 const projectsCur=projectsIn(cur);
 const docsIn=r=>records("documents").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const docsExpiring=r=>records("documents").filter(x=>x.expiryDate&&x.expiryDate>=r.start&&x.expiryDate<=r.end);
 const sportsIn=r=>records("sports").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const sportsCur=sportsIn(cur);
 const lotteryIn=r=>(data.lotteryChecks||[]).filter(x=>((x.createdAt||"").slice(0,10)>=r.start&&(x.createdAt||"").slice(0,10)<=r.end));
 const lotteryCur=lotteryIn(cur),lotteryPrev=lotteryIn(prev);
 const lotteryWins=lotteryCur.filter(x=>x.winner).length;
 const placesIn=r=>records("places").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const dietIn=r=>records("dietPlans").filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const pantryExpiring=r=>records("pantry").filter(x=>x.expiryDate&&x.expiryDate>=r.start&&x.expiryDate<=r.end);
 const hmIn=r=>(data.healthMetrics||[]).filter(x=>(x.date||"")>=r.start&&(x.date||"")<=r.end);
 const hmCur=hmIn(cur);
 const hmDays=[...new Set(hmCur.map(x=>x.date))].length;
 const hmSum=(key,r)=>hmIn(r).filter(x=>x.key===key).reduce((s,x)=>s+Number(x.total||0),0);
 const hmAvg=(key,r)=>{const arr=hmIn(r).filter(x=>x.key===key);return arr.length?arr.reduce((s,x)=>s+Number(x.total||0),0)/arr.length:null};
 const hmStepsAvg=hmCur.length?hmSum("steps",cur)/Math.max(1,daysCounted(cur)):null;
 const hmExercise=hmSum("exercise",cur);
 const hmRestHr=hmAvg("restingHeartRate",cur);
 const hmSleepMin=hmSum("sleep",cur);
 const label=advisorPeriodLabel(kind,cur),prevLabel=advisorPeriodLabel(kind,prev);
 const fileLabel=normalizeText(label).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 const hrs=v=>v.toLocaleString("es-ES",{maximumFractionDigits:1})+" h";
 const groups=[];
 const add=(title,rows,hasData)=>{if(hasData)groups.push({title,rows})};
 add("Gastos",[
  {label:"Gastos",value:money(expTotal(cur))+" ("+txIn(cur,"Gasto").length+" movimientos)",delta:advisorFmtDelta(expTotal(cur),expTotal(prev),money)},
  {label:"Ingresos",value:money(incTotal(cur)),delta:advisorFmtDelta(incTotal(cur),incTotal(prev),money)},
  {label:"Balance",value:money(incTotal(cur)-expTotal(cur)),delta:advisorFmtDelta(incTotal(cur)-expTotal(cur),incTotal(prev)-expTotal(prev),money)},
  {label:"Mayor partida",value:topCat?topCat[0]+" · "+money(topCat[1]):"sin gastos",delta:""}],txIn(cur,"Gasto").length||txIn(cur,"Ingreso").length);
 add("Hábitos",[
  {label:"Constancia",value:hrCur?Math.round(hrCur.rate*100)+" % ("+hrCur.done+" de "+hrCur.possible+" marcas)":"sin hábitos",delta:hrCur&&hrPrev?advisorFmtDelta(Math.round(hrCur.rate*100),Math.round(hrPrev.rate*100),v=>v+" puntos"):"sin datos del periodo anterior"},
  {label:"Mejor racha actual",value:bestStreak+" "+plural(bestStreak,"día","días"),delta:""},
  {label:"Rutinas completadas",value:String(routinesDone(cur)),delta:advisorFmtDelta(routinesDone(cur),routinesDone(prev),v=>v+" rutinas")}],habits.length||records("routines").length);
 const goals=records("goals");
 add("Metas y retos",goals.map(g=>({label:g.title,value:goalProgress(g)+"% ("+(g.current??0)+" / "+(g.target??0)+" "+(g.unit||"")+")"+(g.deadline?" · hasta "+dateText(g.deadline):""),delta:""})),goals.length);
 add("Sueño y bienestar",[
  {label:"Sueño medio",value:sleepCur!==null?hrs(sleepCur)+" ("+sleepCount+" registros)":"sin registros",delta:sleepCur!==null&&sleepPrev!==null?advisorFmtDelta(sleepCur,sleepPrev,hrs):"sin datos del periodo anterior"},
  {label:"Peso",value:weightCur!==null?weightCur.toLocaleString("es-ES",{maximumFractionDigits:1})+" kg":"sin registros",delta:weightCur!==null&&weightPrev!==null?advisorFmtDelta(weightCur,weightPrev,v=>v.toLocaleString("es-ES",{maximumFractionDigits:1})+" kg"):"sin datos del periodo anterior"},
  {label:"Agua",value:waterAvg!==null?waterAvg.toLocaleString("es-ES",{maximumFractionDigits:1})+" vasos al día":"sin registros",delta:""},
  {label:"Deporte y caminata",value:sportMin(cur)+" min",delta:advisorFmtDelta(sportMin(cur),sportMin(prev),v=>v+" min")}],wbIn("Sueño",cur).length||wbIn("Peso",cur).length||wbIn("Agua",cur).length||wbIn("Deporte",cur).length||wbIn("Caminata",cur).length);
 add("Clases particulares",[
  {label:"Clases dadas",value:String(lessonsCur.length),delta:advisorFmtDelta(lessonsCur.length,lessonsPrev.length,v=>v+" clases")},
  {label:"Ingresos por clases",value:money(lessonsPaid(lessonsCur)),delta:advisorFmtDelta(lessonsPaid(lessonsCur),lessonsPaid(lessonsPrev),money)},
  {label:"Pendientes de cobro",value:lessonsUnpaid.length+" · "+money(unpaidTotal),delta:""},
  {label:"Evaluaciones",value:String(evalsCur.length),delta:advisorFmtDelta(evalsCur.length,evalsIn(prev).length,v=>v+" evaluaciones")},
  {label:"Nota media (sobre 10)",value:evalAvgCur!==null?evalAvgCur.toLocaleString("es-ES",{maximumFractionDigits:1}):"sin notas",delta:evalAvgCur!==null&&evalAvgPrev!==null?advisorFmtDelta(evalAvgCur,evalAvgPrev,v=>v.toLocaleString("es-ES",{maximumFractionDigits:1})+" puntos"):"sin datos del periodo anterior"}],lessonsCur.length||evalsCur.length);
 add("Turnos",[
  {label:"Horas de trabajo",value:hrs(workHours(cur)),delta:advisorFmtDelta(workHours(cur),workHours(prev),hrs)},
  {label:"Turnos de noche",value:String(nightCount(cur)),delta:advisorFmtDelta(nightCount(cur),nightCount(prev),v=>v+" turnos")},
  {label:"Descansos",value:String(restCount(cur)),delta:advisorFmtDelta(restCount(cur),restCount(prev),v=>v+" días")}],shiftsIn(cur).length);
 add("Comidas",[
  {label:"Comidas registradas",value:String(mealsCur.length),delta:advisorFmtDelta(mealsCur.length,mealsPrev.length,v=>v+" comidas")},
  {label:"Platos distintos",value:String(dishesCur),delta:""},
  {label:"Comidas con verdura",value:String(vegCur),delta:""}],mealsCur.length);
 add("Tareas y agenda",[
  {label:"Tareas con fecha en el periodo",value:tasksCur.length+" · "+tasksDoneCur+" completadas",delta:advisorFmtDelta(tasksCur.length,tasksPrev.length,v=>v+" tareas")},
  {label:"Eventos",value:String(eventsIn(cur).length),delta:advisorFmtDelta(eventsIn(cur).length,eventsIn(prev).length,v=>v+" eventos")}],tasksCur.length||eventsIn(cur).length);
 add("Diario y recuerdos",[
  {label:"Entradas de diario",value:String(entriesCur.length),delta:advisorFmtDelta(entriesCur.length,entriesPrev.length,v=>v+" entradas")},
  ...(topMood?[{label:"Ánimo más frecuente",value:topMood[0]+" ("+topMood[1]+" de "+entriesCur.length+" entradas)",delta:""}]:[]),
  {label:"Recuerdos",value:String(memoriesCur.length),delta:""},
  {label:"Notas de voz",value:String(voiceIn(cur).length),delta:""}],entriesCur.length||memoriesCur.length||voiceIn(cur).length);
 add("Viajes y proyectos",[
  {label:"Viajes y proyectos en el periodo",value:String(projectsCur.length),delta:""},
  {label:"En curso",value:String(projectsCur.filter(x=>x.status==="En curso").length),delta:""},
  {label:"Presupuesto total",value:money(projectsCur.reduce((s,x)=>s+Number(x.budget||0),0)),delta:""}],projectsCur.length);
 add("Documentos",[
  {label:"Documentos con fecha en el periodo",value:String(docsIn(cur).length),delta:""},
  {label:"Documentos que vencen en el periodo",value:String(docsExpiring(cur).length),delta:""}],docsIn(cur).length||docsExpiring(cur).length);
 add("Deportes",[
  {label:"Partidos y eventos registrados",value:String(sportsCur.length),delta:advisorFmtDelta(sportsCur.length,sportsIn(prev).length,v=>v+" eventos")},
  {label:"Finalizados",value:String(sportsCur.filter(x=>x.status==="Finalizado").length),delta:""}],sportsCur.length);
 add("Lotería",[
  {label:"Comprobaciones",value:String(lotteryCur.length),delta:advisorFmtDelta(lotteryCur.length,lotteryPrev.length,v=>v+" comprobaciones")},
  {label:"Con premio",value:String(lotteryWins),delta:""}],lotteryCur.length);
 add("Lugares visitados",[
  {label:"Visitas",value:String(placesIn(cur).length),delta:advisorFmtDelta(placesIn(cur).length,placesIn(prev).length,v=>v+" visitas")}],placesIn(cur).length);
 add("Compras y despensa",[
  {label:"Dietas y pautas guardadas",value:String(dietIn(cur).length),delta:""},
  {label:"Productos que caducan en el periodo",value:String(pantryExpiring(cur).length),delta:""}],dietIn(cur).length||pantryExpiring(cur).length);
 add("Salud (Apple Salud)",[
  {label:"Días con datos",value:String(hmDays),delta:""},
  {label:"Pasos (media al día)",value:hmStepsAvg!==null?Math.round(hmStepsAvg).toLocaleString("es-ES")+" pasos":"sin datos",delta:""},
  {label:"Tiempo de ejercicio",value:hmExercise+" min",delta:""},
  {label:"Frecuencia cardiaca en reposo (media)",value:hmRestHr!==null?Math.round(hmRestHr)+" lpm":"sin datos",delta:""},
  {label:"Sueño registrado",value:hmSleepMin?Math.round(hmSleepMin/60*10)/10+" h":"sin datos",delta:""}],hmCur.length);
 return {kind,label,prevLabel,fileLabel,groups};
}
function advisorSummaryHtml(kind){
 const s=advisorSummaryData(kind);
 if(!s.groups.length)return '<div class="advisor-summary"><p class="muted">'+esc(s.label)+' · Comparado con '+esc(s.prevLabel)+'.</p><p class="muted">No hay datos registrados en este periodo en ningún módulo.</p></div>';
 return '<div class="advisor-summary"><p class="muted">'+esc(s.label)+' · Comparado con '+esc(s.prevLabel)+'.</p>'+s.groups.map(g=>'<section class="card" style="margin-top:12px"><h3>'+esc(g.title)+'</h3><div class="advisor-summary-rows">'+g.rows.map(r=>'<div class="advisor-summary-row"><div><b>'+esc(r.label)+'</b><span>'+esc(r.value)+'</span></div>'+(r.delta?'<small>'+esc(r.delta)+'</small>':"")+'</div>').join("")+'</div></section>').join("")+'<small class="muted">La constancia se calcula sobre tus hábitos actuales. Resumen orientativo, generado en este dispositivo.</small></div>';
}
async function advisorDownloadSummaryPdf(){
 if(!(await confirmPlainExport("el PDF del resumen del Asesor")))throw new Error("Exportación cancelada. No se ha generado ningún PDF.");
 const s=advisorSummaryData(advisorSummaryPeriod);
 if(!window.MiDiaPDF)throw new Error("El generador PDF no está disponible en esta versión.");
 const lines=[{t:"h1",text:"Resumen del Asesor · Mi Todo"},{t:"p",text:s.label+" · Comparado con "+s.prevLabel+" · Generado el "+new Date().toLocaleDateString("es-ES",{day:"numeric",month:"long",year:"numeric"})}];
 s.groups.forEach(g=>{lines.push({t:"h2",text:g.title});g.rows.forEach(r=>lines.push({t:"li",text:r.label+": "+r.value+(r.delta?" · "+r.delta:"")}))});
 lines.push({t:"p",text:"Resumen orientativo generado en este dispositivo con tus datos locales. No sustituye a un profesional."});
 const W=1240,H=1754,M=90;
 const pages=[];
 let canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
 let ctx=canvas.getContext("2d");
 if(!ctx)throw new Error("Este navegador no puede dibujar el resumen.");
 const newPage=()=>{ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);return M};
 let y=newPage();
 const wrap=(text,font)=>{ctx.font=font;const words=String(text).split(/\s+/);const out=[];let line="";words.forEach(w=>{const test=line?line+" "+w:w;if(ctx.measureText(test).width>W-2*M&&line){out.push(line);line=w}else line=test});if(line)out.push(line);return out};
 const draw=(text,font,color,after)=>{wrap(text,font).forEach(l=>{if(y+30>H-M){pages.push(canvas);canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;ctx=canvas.getContext("2d");y=newPage()}ctx.font=font;ctx.fillStyle=color;ctx.fillText(l,M,y);y+=30});y+=after};
 lines.forEach(l=>{
  if(l.t==="h1")draw(l.text,"bold 34px Georgia, serif","#27352e",18);
  else if(l.t==="h2")draw(l.text,"bold 24px Georgia, serif","#526d55",10);
  else if(l.t==="li")draw("•  "+l.text,"20px Inter, sans-serif","#27352e",6);
  else draw(l.text,"20px Inter, sans-serif","#7d8980",10);
 });
 pages.push(canvas);
 const files=[];
 for(const c of pages){const blob=await new Promise(res=>c.toBlob(res,"image/png"));if(!blob)throw new Error("No se pudo dibujar una página del resumen.");files.push(new File([blob],"resumen.png",{type:"image/png"}))}
 let pdf;
 try{pdf=await window.MiDiaPDF.build(files,null,{searchable:true})}catch(e){pdf=await window.MiDiaPDF.build(files)}
 const url=URL.createObjectURL(pdf);
 const a=document.createElement("a");a.href=url;a.download="resumen-asesor-"+advisorSummaryPeriod+"-"+s.fileLabel+".pdf";document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),5000);
 toast("Resumen en PDF descargado. En iPhone, guárdalo en Archivos.");
}
function askAssistant(question){
 const q=normalizeText(question),todayKey=today(),dayGap=date=>Math.round((new Date(date+"T12:00:00")-new Date(todayKey+"T12:00:00"))/86400000);
 const due=records("tasks").filter(x=>!x.done&&x.date&&x.date<=todayKey).sort((a,b)=>(a.date||"").localeCompare(b.date||""));
 const upcoming=records("events").map(x=>{if(!x.date)return null;for(let i=0;i<=7;i++){const k=addDaysKey(todayKey,i);if(eventCoversDate(x,k))return {...x,date:k}}return null}).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
 const expired=records("documents").filter(x=>x.expiryDate&&dayGap(x.expiryDate)<0);
 const soon=records("documents").filter(x=>x.expiryDate&&dayGap(x.expiryDate)>=0&&dayGap(x.expiryDate)<=Math.max(30,Number(x.reminderDays)||0)).sort((a,b)=>a.expiryDate.localeCompare(b.expiryDate));
 if(/hoy|pendiente|vencid|tarea/.test(q)){const lines=[];if(due.length)lines.push(due.length+" "+plural(due.length,"tarea","tareas")+""+" "+plural(due.length,"vencida","vencidas")+" o para hoy: "+due.slice(0,5).map(x=>x.title+" ("+dateText(x.date)+")").join("; ")+(due.length>5?" y "+(due.length-5)+" más":"")+".");else lines.push("No tienes tareas vencidas ni con fecha de hoy.");const todayEvents=upcoming.filter(x=>x.date===todayKey);if(todayEvents.length)lines.push("Eventos de hoy: "+todayEvents.map(x=>x.title).join(", ")+".");return lines.join(" ")}
 if(/document|caduc|vencimiento|renov/.test(q)){if(!expired.length&&!soon.length)return "No encuentro documentos vencidos ni próximos a vencer dentro de sus plazos de aviso.";return (expired.length?"Tienes "+expired.length+" "+plural(expired.length,"documento","documentos")+""+" "+plural(expired.length,"vencido","vencidos")+": "+expired.slice(0,4).map(x=>x.title).join(", ")+". ":"")+" "+(soon.length?"Próximos vencimientos: "+soon.slice(0,5).map(x=>x.title+" ("+dateText(x.expiryDate)+")").join("; ")+".":"")}
 if(/evento|agenda|calendario|proxim/.test(q)){return upcoming.length?"En los próximos 7 días tienes "+upcoming.length+" "+plural(upcoming.length,"evento","eventos")+": "+upcoming.slice(0,6).map(x=>x.title+" · "+dateText(x.date)).join("; ")+".":"No tienes eventos guardados para los próximos 7 días."}
 if(/clase|alumno/.test(q))return "Tienes "+records("students").length+" "+plural(records("students").length,"alumno","alumnos")+""+" "+plural(records("students").length,"guardado","guardados")+" y "+records("lessons").length+" "+plural(records("lessons").length,"clase","clases")+""+" "+plural(records("lessons").length,"registrada","registradas")+". En Clases particulares puedes añadir fichas, sesiones, asistencia, evaluaciones y pagos.";
 if(/gasto|presupuesto|dinero/.test(q)){const month=todayKey.slice(0,7),expenses=records("transactions").filter(x=>x.type==="Gasto"&&(x.date||"").startsWith(month)),total=expenses.reduce((sum,x)=>sum+Number(x.amount||0),0),budgets=records("budgets").filter(x=>x.month===month);return "Este mes tienes "+expenses.length+" "+plural(expenses.length,"gasto","gastos")+""+" "+plural(expenses.length,"registrado","registrados")+", por un total de "+money(total)+". Presupuestos configurados para este mes: "+budgets.length+". Puedes ver el detalle en Gastos y presupuestos."}
 if(/turno|descanso|trabaj/.test(q)){const next=records("shifts").filter(x=>x.date>=todayKey).sort((a,b)=>a.date.localeCompare(b.date))[0];return next?"Tu próximo registro de turnos es «"+next.title+"» el "+dateText(next.date)+(next.startTime?" de "+next.startTime+" a "+(next.endTime||""):"")+".":"No tienes turnos futuros registrados. Puedes generarlos desde el módulo Turnos."}
 if(/clima|tiempo/.test(q))return "La previsión se consulta desde el panel Inicio mediante Open-Meteo, con tu ubicación actual si das permiso, o con la localidad que elijas. Necesitas conexión para actualizarla; la última consulta puede quedar guardada localmente.";
 if(/clase|alumno/.test(q))return "Abre Clases particulares para registrar alumnos, sesiones, evaluaciones y pagos.";
 if(/habito|rutina/.test(q))return "En Hábitos y rutinas puedes crear hábitos, marcar su cumplimiento diario y consultar rachas y registros de bienestar.";
 if(/compra|receta|menu|despensa/.test(q))return "En Compras y menús puedes gestionar la lista de compra, recetas, menús y despensa. También puedes generar la lista desde las recetas vinculadas a tus comidas.";
 if(/viaje|proyecto/.test(q))return "En Viajes y proyectos puedes organizar fechas, etapas, gastos, presupuesto, reservas e itinerarios.";
 if(/deporte|partido/.test(q))return "En Deportes puedes consultar próximos eventos disponibles y añadir tus propios partidos. Las consultas automáticas necesitan conexión.";
 if(/diario|recuerdo|foto/.test(q))return "En Diario y recuerdos puedes guardar entradas, fotografías y vídeos cifrados en el almacenamiento local de esta instalación.";
 if(/ayuda|que puedes|funcion/.test(q))return "Puedo consultar tus tareas, eventos, vencimientos, gastos, alumnos y próximos turnos usando los datos guardados en este dispositivo. También puedo orientarte sobre cada módulo. No soy un modelo generativo y no envío tus datos a servicios externos.";
 return "Puedo ayudarte a localizar tareas de hoy, próximos eventos, documentos que vencen, gastos del mes, alumnos o tu próximo turno. Prueba una de esas consultas; la respuesta se calcula localmente con tus datos.";
}
document.addEventListener("click",async e=>{const moduleMove=e.target.closest("[data-module-move]");if(moduleMove){const [id,direction]=moduleMove.dataset.moduleMove.split(":");const order=getModuleOrder().map(m=>m.id),index=order.indexOf(id),next=index+(direction==="up"?-1:1);if(index<0||next<0||next>=order.length)return;[order[index],order[next]]=[order[next],order[index]];const previous=data.settings.moduleOrder;data.settings.moduleOrder=order;if(!await save()){data.settings.moduleOrder=previous;return}nav();render();toast("Orden de módulos actualizado.");return}const move=e.target.closest("[data-home-block-move]");if(move){const [key,direction]=move.dataset.homeBlockMove.split(":");const order=getHomeBlockOrder(),index=order.indexOf(key),nextIndex=index+(direction==="up"?-1:1);if(index<0||nextIndex<0||nextIndex>=order.length)return;[order[index],order[nextIndex]]=[order[nextIndex],order[index]];const previous=data.settings.homeBlockOrder;data.settings.homeBlockOrder=order;if(!await save()){data.settings.homeBlockOrder=previous;return}render();toast("Orden del Inicio actualizado.");return}});
/* A-24 (CSP): sin manejadores inline. Las imágenes de noticias que fallan
   se sustituyen por el icono 📰 con un listener delegado en fase de captura
   (el error de <img> no burbujea, pero sí se captura). */
document.addEventListener("error",e=>{const img=e.target;if(!img||img.tagName!=="IMG"||!img.classList.contains("news-image"))return;const l=img.closest(".news-image-link");if(l){const s=document.createElement("span");s.className="news-image-fallback";s.textContent="📰";l.replaceWith(s)}},true);
document.addEventListener("click",async e=>{const closeGallery=e.target.closest("[data-close-gallery-picker]");if(closeGallery){closeGalleryPhotoPicker();return}const galleryPhoto=e.target.closest("[data-link-gallery-photo]");if(galleryPhoto){const picker=document.getElementById("galleryPhotoPicker");await linkGalleryPhotoToRecord(galleryPhoto.dataset.linkGalleryPhoto,picker?.dataset.recordId);return}const openGallery=e.target.closest("[data-open-gallery-picker]");if(openGallery){await openGalleryPhotoPicker(openGallery.dataset.openGalleryPicker);return}const playVoice=e.target.closest("[data-play-voice-note]");if(playVoice){await playVoiceNote(playVoice.dataset.playVoiceNote);return}const deleteVoice=e.target.closest("[data-delete-voice-note]");if(deleteVoice){await deleteVoiceNote(deleteVoice.dataset.deleteVoiceNote);return}const vaultAction=e.target.closest("[data-vault-action]");if(vaultAction){const action=vaultAction.dataset.vaultAction,id=vaultAction.dataset.id;try{if(action==="back"){lockPrivateVault();navFromBack=true;await setActive(vaultReturnTo==="modules"?"modules":"space")}else if(action==="lock"){lockPrivateVault();navFromBack=true;await setActive(vaultReturnTo==="modules"?"modules":"space");toast("Bóveda bloqueada.")}else if(action==="new"){vaultEditId="new";render()}else if(action==="import"){document.getElementById("vaultRestorePicker")?.click()}else if(action==="cancel-import"){pendingVaultImport=null;render()}else if(action==="export"){await exportPrivateVault()}else if(action==="edit"){vaultEditId=id;render()}else if(action==="cancel-edit"){vaultEditId=null;render()}else if(action==="reveal"){vaultRevealed.has(id)?vaultRevealed.delete(id):vaultRevealed.add(id);render()}else if(action==="copy"){const entry=vaultEntries.find(x=>x.id===id);if(!entry)throw new Error("No se encuentra la entrada.");if(!navigator.clipboard?.writeText)throw new Error("El navegador no permite copiar al portapapeles en este contexto.");await navigator.clipboard.writeText(entry.secret);toast("Secreto copiado. Recuerda borrar el portapapeles cuando termines.")}else if(action==="delete"){if(await confirmDialog("¿Eliminar definitivamente esta entrada de la bóveda?","Eliminar entrada de la bóveda")){await MiDiaStorage.deletePrivateVaultEntry(id);vaultEntries=vaultEntries.filter(x=>x.id!==id);vaultRevealed.delete(id);render();toast("Entrada eliminada.")}}else if(action==="gen-generate"){const len=Number(document.getElementById("vaultGenLength")?.value||16),sym=document.getElementById("vaultGenSymbols")?.value!=="no";vaultGenPassword=generatePassword({length:len,symbols:sym});const out=document.getElementById("vaultGenOutput");if(out)out.value=vaultGenPassword;toast("Contraseña generada en tu iPhone.")}else if(action==="gen-copy"){if(!vaultGenPassword)throw new Error("Primero pulsa «Generar».");if(!navigator.clipboard?.writeText)throw new Error("El navegador no permite copiar al portapapeles en este contexto.");await navigator.clipboard.writeText(vaultGenPassword);toast("Contraseña copiada. Recuerda borrar el portapapeles cuando termines.")}else if(action==="wifi-qr"){vaultQrId=vaultQrId===id?null:id;render()}else if(action==="toggle-entry-secret"){const input=document.getElementById("vaultSecret");if(input)input.type=input.type==="password"?"text":"password"}}catch(error){toast(error?.message||"No se pudo completar la operación.")}return}const projectDelete=e.target.closest("[data-project-entry-delete]");if(projectDelete){const [projectId,entryId]=projectDelete.dataset.projectEntryDelete.split(":");const project=records("projects").find(x=>x.id===projectId);if(project&&await confirmDialog("¿Eliminar esta etapa o gasto del proyecto?","Eliminar elemento del proyecto")){const previousItems=project.planItems||[];project.planItems=previousItems.filter(x=>x.id!==entryId);if(!await save()){project.planItems=previousItems;toast("No se pudo guardar la eliminación. Se ha conservado el elemento y sus adjuntos.");return}try{await MiDiaStorage.deleteEncryptedDocumentAttachments(dataKey,entryId);render();toast("Elemento y archivos adjuntos eliminados.")}catch(error){render();toast("Elemento eliminado; no se pudieron limpiar todos sus archivos adjuntos.")}}return}const closePreview=e.target.closest("[data-close-preview]");if(closePreview||e.target.id==="attachmentViewer"){closeAttachmentViewer();return}const viewPdfFile=e.target.closest("[data-view-pdf-attachment]");if(viewPdfFile){await openPdfAttachmentViewer(viewPdfFile.dataset.viewPdfAttachment);return}const previewFile=e.target.closest("[data-preview-attachment]");if(previewFile){await previewAttachment(previewFile.dataset.previewAttachment);return}const ocrFile=e.target.closest("[data-ocr-attachment]");if(ocrFile){await openOcrAttachment(ocrFile.dataset.ocrAttachment);return}const favoriteAttachment=e.target.closest("[data-toggle-attachment-favorite]");if(favoriteAttachment){try{const favId=favoriteAttachment.dataset.toggleAttachmentFavorite;const item=(attachmentLibraryCache||[]).find(a=>a.id===favId)||await MiDiaStorage.getAttachmentMetadata(dataKey,favId);await MiDiaStorage.updateEncryptedAttachmentMetadata(dataKey,item.id,{favorite:!item.favorite});await populateDocumentAttachments();toast(item.favorite?"Archivo eliminado de favoritos.":"Archivo añadido a favoritos.")}catch(error){toast(error?.message||"No se pudo actualizar el favorito.")}return}const tagsAttachment=e.target.closest("[data-edit-attachment-tags]");if(tagsAttachment){try{const tagsId=tagsAttachment.dataset.editAttachmentTags;const item=(attachmentLibraryCache||[]).find(a=>a.id===tagsId)||await MiDiaStorage.getAttachmentMetadata(dataKey,tagsId);const value=await promptTextDialog("Etiquetas del archivo","Etiquetas separadas por comas (máximo 200 caracteres):",item.tags||"",200);if(value!==null){await MiDiaStorage.updateEncryptedAttachmentMetadata(dataKey,item.id,{tags:value.trim()});await populateDocumentAttachments();toast("Etiquetas guardadas.")}}catch(error){toast(error?.message||"No se pudieron guardar las etiquetas.")}return}const captionAttachment=e.target.closest("[data-edit-attachment-caption]");if(captionAttachment){try{const captionId=captionAttachment.dataset.editAttachmentCaption;const item=(attachmentLibraryCache||[]).find(a=>a.id===captionId)||await MiDiaStorage.getAttachmentMetadata(dataKey,captionId);const value=await promptTextDialog("Nota del archivo","Nota o descripción breve (máximo 500 caracteres):",item.caption||"",500);if(value!==null){await MiDiaStorage.updateEncryptedAttachmentMetadata(dataKey,item.id,{caption:value.trim()});await populateDocumentAttachments();toast("Nota guardada.")}}catch(error){toast(error?.message||"No se pudo guardar la nota.")}return}const downloadFile=e.target.closest("[data-download-attachment]");if(downloadFile){await downloadAttachment(downloadFile.dataset.downloadAttachment);return}const deleteFile=e.target.closest("[data-delete-attachment]");if(deleteFile){if(await confirmDialog("¿Eliminar este archivo adjunto definitivamente?","Eliminar archivo adjunto")){try{await MiDiaStorage.deleteEncryptedAttachment(deleteFile.dataset.deleteAttachment);render();toast("Archivo eliminado.")}catch(error){toast("No se pudo eliminar el archivo.")}}return}const favoriteQuote=e.target.closest("[data-favorite-quote]");if(favoriteQuote){const quote=favoriteQuote.dataset.favoriteQuote;data.favoriteQuotes=data.favoriteQuotes||[];const exists=data.favoriteQuotes.includes(quote);data.favoriteQuotes=exists?data.favoriteQuotes.filter(x=>x!==quote):[...data.favoriteQuotes,quote];await save();render();toast(exists?"Frase eliminada de favoritos.":"Frase guardada en favoritos.");return}const go=e.target.closest("[data-go]");if(go){setActive(go.dataset.go);return}const nw=e.target.closest("[data-new]");if(nw){const panel=document.getElementById("globalQuickAdd");if(panel)panel.hidden=true;openForm(nw.dataset.new);return}const edit=e.target.closest("[data-edit]");if(edit){const [k,id]=edit.dataset.edit.split(":");const key=Object.keys(collections).find(x=>collections[x]===k);if(key)openForm(key,id);return}const del=e.target.closest("[data-delete]");if(del){const [k,id]=del.dataset.delete.split(":");try{await removeItem(k,id)}catch(error){toast(error?.message||"No se pudo eliminar el elemento.")}return}const tog=e.target.closest("[data-toggle]");if(tog){const [k,id]=tog.dataset.toggle.split(":");const x=records(k).find(z=>z.id===id);if(x){x.done=tog.checked;if(x.done&&(k==="tasks"||k==="shopping"))playCompleteSound();if(k==="tasks"&&x.done&&x.repeat&&x.repeat!=="No se repite"){const anchorDay=globalThis.MiDiaScheduling?.monthlyAnchorDay?globalThis.MiDiaScheduling.monthlyAnchorDay(x):undefined;const nextDate=globalThis.MiDiaScheduling?.nextRepeatDate?globalThis.MiDiaScheduling.nextRepeatDate(x.date||today(),x.repeat,anchorDay):"";if(anchorDay)x.repeatAnchorDay=anchorDay;if(nextDate){const deltaDays=Math.round((Date.parse(nextDate+"T00:00:00Z")-Date.parse((x.date||today())+"T00:00:00Z"))/86400000);x.lastGenerated=nextDate;if(!records("tasks").some(t=>t.title===x.title&&t.date===nextDate&&!t.done)){records("tasks").push({...x,id:"rec-"+x.id+"-"+nextDate,createdAt:new Date().toISOString(),date:nextDate,done:false,lastGenerated:nextDate,repeatAnchorDay:anchorDay,reminderAt:x.reminderAt&&globalThis.MiDiaScheduling?.shiftIsoDateTime?globalThis.MiDiaScheduling.shiftIsoDateTime(x.reminderAt,deltaDays):(x.reminderAt||""),remindedAt:"",steps:(x.steps||[]).map(s=>({text:s.text,done:false}))})}}}await save();render()}return}
const ts=e.target.closest("[data-task-step]");if(ts){const parts=ts.dataset.taskStep.split(":");const t=records("tasks").find(z=>z.id===parts[0]);if(t){t.steps=toggleTaskStep(t,Number(parts[1]));await save();render()}return}
const tsd=e.target.closest("[data-task-step-del]");if(tsd){const parts=tsd.dataset.taskStepDel.split(":");const t=records("tasks").find(z=>z.id===parts[0]);if(t&&await confirmDialog("¿Quitar este paso de la tarea?","Quitar paso")){t.steps=removeTaskStep(t,Number(parts[1]));await save();render()}return}
const rs=e.target.closest("[data-recipe-shop]");if(rs){await addRecipeToShopping(rs.dataset.recipeShop);return}const ds=e.target.closest("[data-diet-shop]");if(ds){await addDietToShopping(ds.dataset.dietShop);return}
const sn=e.target.closest("[data-save-news]");if(sn){const parts=sn.dataset.saveNews.split(":").map(Number);const cache=data.settings.newsCache;const item=cache&&cache.sections&&cache.sections[parts[0]]&&cache.sections[parts[0]].items&&cache.sections[parts[0]].items[parts[1]];if(!item){toast("No se encontró la noticia.");return}const before=(data.savedNews||[]).length;data.savedNews=savedNewsAdd(data.savedNews||[],item);if(data.savedNews.length===before){toast("Esta noticia ya está guardada.");return}if(!await save()){data.savedNews=(data.savedNews||[]).slice(0,before);toast("No se pudo guardar la noticia.");return}render();toast("Noticia guardada para después.");return}
const usn=e.target.closest("[data-unsave-news]");if(usn){if(!(await confirmDialog("¿Quitar esta noticia de las guardadas?","Quitar noticia guardada")))return;data.savedNews=savedNewsRemove(data.savedNews||[],usn.dataset.unsaveNews);if(!await save()){toast("No se pudo quitar la noticia.");return}render();toast("Noticia quitada de las guardadas.");return}const rt=e.target.closest("[data-routine]");if(rt){const id=rt.dataset.routine;data.routineChecks=data.routineChecks||{};data.routineChecks[id]=data.routineChecks[id]||{};data.routineChecks[id][today()]=!data.routineChecks[id][today()];await save();render();return}const memBtn=e.target.closest("[data-mem159-action]");if(memBtn){await handleMem159Action(memBtn.dataset.mem159Action,memBtn.dataset.id,memBtn);return}const recBtn=e.target.closest("[data-rec-action]");if(recBtn){await handleRecAction(recBtn.dataset.recAction,recBtn.dataset.id,recBtn);return}const simpleBtn=e.target.closest("[data-simple-action]");if(simpleBtn){const cfg=SIMPLE_CFGS[simpleBtn.dataset.module];if(cfg)await handleSimpleAction(cfg,simpleBtn.dataset.simpleAction,simpleBtn.dataset.id,simpleBtn);return}const medBtn=e.target.closest("[data-med-action]");if(medBtn){await handleMedicineAction(medBtn.dataset.medAction,medBtn.dataset.id,medBtn.dataset.time);return}const healthBtn=e.target.closest("[data-health-action]");if(healthBtn){await handleHealthAction(healthBtn.dataset.healthAction,healthBtn.dataset.id);return}const hb=e.target.closest("[data-habit]");if(hb){const id=hb.dataset.habit;data.habitChecks[id]=data.habitChecks[id]||{};data.habitChecks[id][today()]=!data.habitChecks[id][today()];await save();if(data.habitChecks[id][today()])playCompleteSound();render();return}const mode=e.target.closest("[data-calendar-mode]");if(mode){highlightedEventId=null;calendarMode=mode.dataset.calendarMode;render();return}const shiftDate=e.target.closest("[data-date-shift]");if(shiftDate){openForm("shifts");const field=document.querySelector('#itemForm [name="date"]');if(field)field.value=shiftDate.dataset.date;return}const dateEvent=e.target.closest("[data-date-event]");if(dateEvent){openForm("events");const dateField=document.querySelector('#itemForm [name="date"]');if(dateField)dateField.value=dateEvent.dataset.date;return}const dt=e.target.closest("[data-date]");if(dt){highlightedEventId=null;calendarDate=new Date(dt.dataset.date+"T12:00:00");calendarMode="day";render();return}const md=e.target.closest("[data-match-detail]");if(md){if(e.target.closest("a,button,details,summary,input,select,textarea"))return;openMatchDetail(md.dataset.matchDetail);return}const ed2=e.target.closest("[data-event-detail]");if(ed2){if(e.target.closest("a,button,input,select,textarea"))return;openEventDetail(ed2.dataset.eventDetail);return}const dc=e.target.closest("[data-detail-close]");if(dc){closeDetailDialog();return}const maa=e.target.closest("[data-match-add-agenda]");if(maa){await addMatchToAgenda(maa.dataset.matchAddAgenda);return}const mvs=e.target.closest("[data-match-view-sports]");if(mvs){closeDetailDialog();setActive("sports");toast("Partido en Deportes.");return}const mva=e.target.closest("[data-match-view-agenda]");if(mva){const ev=linkedEventForMatch(records("events"),mva.dataset.matchViewAgenda);if(ev)showEventInAgenda(ev);else toast("No se encontró el evento vinculado en la Agenda.");return}const eva=e.target.closest("[data-event-view-agenda]");if(eva){const ev=records("events").find(x=>x.id===eva.dataset.eventViewAgenda);if(ev)showEventInAgenda(ev);else toast("No se encontró el evento.");return}const eed=e.target.closest("[data-event-edit]");if(eed){closeDetailDialog();openForm("events",eed.dataset.eventEdit);return}const evm=e.target.closest("[data-event-view-match]");if(evm){openMatchDetail(evm.dataset.eventViewMatch);return}const lm=e.target.closest("[data-list-more]");if(lm){listVisibleCounts[lm.dataset.listMore]=(listVisibleCounts[lm.dataset.listMore]||50)+50;render();return}const ago=e.target.closest("[data-advisor-go]");if(ago&&!e.target.closest("button,a,input,select,textarea")){const target=ago.dataset.advisorGo;await setActive("advisor");const node=document.getElementById(target==="alerts"?"advisorAlerts":"advisorSuggestions");if(node)node.scrollIntoView({behavior:"smooth",block:"start"});return}const a=e.target.closest("[data-action]");if(!a)return;if(active==="vault"){lockPrivateVault();active="space";nav();render()}if(active==="diary"&&a.dataset.action!=="toggle-voice-recording"&&voiceRecorder){if(!(await confirmDialog("Hay una grabación de voz en curso. Si continúas, la grabación se descartará. ¿Quieres descartarla?","Grabación de voz en curso","Sí, descartar")))return;discardVoiceRecording()}switch(a.dataset.action){case"toggle-voice-recording":await toggleVoiceRecording();break;case"add-gallery-media":document.getElementById("galleryMediaPicker")?.click();break;case"gallery-more":galleryVisibleCount+=60;renderMemoryGallery();break;case"attachment-library-more":attachmentLibraryVisibleCount+=60;renderAttachmentLibrary();break;case"global-add":{const panel=document.getElementById("globalQuickAdd");if(panel)panel.hidden=!panel.hidden;break}case"global-add-close":{const panel=document.getElementById("globalQuickAdd");if(panel)panel.hidden=true;break}case"home":setActive("home");break;case"go-back":await goBack();break;case"profile":setActive("space");break;case"reset-module-order":{const previous=data.settings.moduleOrder;delete data.settings.moduleOrder;if(!await save()){data.settings.moduleOrder=previous;toast("No se pudo restablecer el orden.");break}nav();render();toast("Orden original restablecido.");break}case"toggle-large-text":{const prevScale=data.settings.textScale,prevSize=data.settings.textSize,largeOn=textScaleNormalize(prevScale,prevSize)>=120;data.settings.textScale=largeOn?100:130;data.settings.textSize=largeOn?"normal":"large";applyTextSize();if(!await save()){data.settings.textScale=prevScale;data.settings.textSize=prevSize;applyTextSize();toast("No se pudo cambiar el tamaño de letra.");break}render();toast(largeOn?"Letra normal (100 %).":"🔠 Letra grande activada (130 %). Ajuste fino en Ajustes.");break}case"reset-module-icon":{const prev={...(data.settings.moduleIcons||{})};const next={...moduleIconsNormalize(prev,modules.map(m=>m.id))};delete next[iconPickerModuleId];data.settings.moduleIcons=next;if(!await save()){data.settings.moduleIcons=prev;toast("No se pudo restablecer el icono.");break}nav();render();toast("Icono restablecido al de siempre.");break}case"reset-all-module-icons":{const prev={...(data.settings.moduleIcons||{})};data.settings.moduleIcons={};if(!await save()){data.settings.moduleIcons=prev;toast("No se pudieron restablecer los iconos.");break}nav();render();toast("Todos los iconos restablecidos.");break}case"reset-home-blocks":{const prevOrder=data.settings.homeBlockOrder,prevHidden=data.settings.homeBlocksHidden;data.settings.homeBlockOrder=null;data.settings.homeBlocksHidden=[];if(!await save()){data.settings.homeBlockOrder=prevOrder;data.settings.homeBlocksHidden=prevHidden;toast("No se pudo restablecer Inicio.");break}render();toast("Inicio restablecido.");break}case"reset-bottom-nav":{const previous=data.settings.bottomNav;data.settings.bottomNav=DEFAULT_BOTTOM_NAV.slice();if(!await save()){data.settings.bottomNav=previous;toast("No se pudieron restablecer los accesos.");break}nav();render();toast("Accesos restablecidos.");break}case"share-tell-day":{if(!(await confirmPlainExport("el resumen de tu día"))){toast("Compartir cancelado. No se ha enviado nada.");break}const text=advisorTellMyDay();let shared=false;if(navigator.share){try{await navigator.share({title:"Mi día",text:text});shared=true;toast("Compartido.")}catch(error){if(error&&error.name==="AbortError")break}}if(!shared){try{if(!navigator.clipboard||!navigator.clipboard.writeText)throw new Error("el portapapeles no está disponible en este navegador");await navigator.clipboard.writeText(text);toast("Copiado al portapapeles.")}catch(error){toast("No se pudo compartir ni copiar: "+(error&&error.message||"error desconocido")+".")}}break}case"all-modules":setActive("modules");break;case"settings":await setActive("settings");break;case"open-private-vault":await openPrivateVault();break;case"search":await setActive("search");if(active==="search")document.getElementById("globalSearch")?.focus();break;case"trash":await setActive("trash");break;case"empty-trash":if(await confirmDialog("¿Eliminar definitivamente todos los elementos y sus archivos adjuntos de la papelera?","Vaciar la papelera")){try{const result=await purgeAllTrash();render();toast(result.failed?"Papelera vaciada; "+result.failed+" "+plural(result.failed,"elemento","elementos")+" conservan adjuntos que no se pudieron limpiar.":"Papelera vaciada y archivos adjuntos eliminados.")}catch(error){toast(error?.message||"No se pudo vaciar la papelera.")}}break;case"focus-study":openFocusStudy158();break;case"voice-shortcuts":openVoiceShortcuts158();break;case"export-section-pdf":await exportSectionPdf158(document.getElementById("pdfSection158")?.value);break;case"faceid-register":await registerFaceId158();break;case"faceid-remove":{if(await confirmDialog("Se desactivará Face ID para desbloquear la sesión. Tu contraseña maestra y el PIN no se tocan.","Desactivar Face ID")){const prev=data.settings.faceIdCredentialId;data.settings.faceIdCredentialId="";data.settings.faceIdUserHandle="";if(!await save()){data.settings.faceIdCredentialId=prev;toast("No se pudo desactivar Face ID.");break}render();toast("Face ID desactivado.")}break}case"clear-search-history":{if(await confirmDialog("Se borrará el historial de búsqueda guardado en este dispositivo. Tus registros no se tocan.","Borrar historial de búsqueda")){const prev=data.settings.searchHistory;data.settings.searchHistory=[];if(!await save()){data.settings.searchHistory=prev;toast("No se pudo borrar el historial.");break}render();toast("Historial de búsqueda borrado.")}break}case"theme":if(normalizeColorTheme(data.settings.colorTheme)==="oscuro-total"){toast("Estás en «Oscuro total»: cambia el tema de colores en Ajustes → 🎨 Estilo y accesibilidad.");break}data.settings.theme=themeIsDark()?"light":"dark";applyTheme();await save();toast(data.settings.theme==="dark"?"Tema oscuro activado. Para seguir al sistema, elígelo en Mi espacio.":"Tema claro activado. Para seguir al sistema, elígelo en Mi espacio.");break;case"close-modal":closeModal();break;case"save-pin":{const pin=document.getElementById("quickPinNew")?.value||"",confirmPin=document.getElementById("quickPinConfirm")?.value||"";if(pin!==confirmPin){toast("Los dos PIN no coinciden.");break}try{await MiDiaSecurity.configureQuickPin(pin);document.getElementById("quickPinNew").value="";document.getElementById("quickPinConfirm").value="";toast("PIN configurado para esta sesión.");render()}catch(error){toast(error.message||"No se pudo configurar el PIN.")}break}case"clear-pin":MiDiaSecurity.clearQuickPin();render();toast("PIN eliminado de esta sesión.");break;case"save-lock-timeout":{const value=Number(document.getElementById("lockTimeout")?.value);if(![0,1,5,10,15].includes(value)){toast("Selecciona un tiempo válido.");break}data.settings.lockTimeoutMinutes=value;await save();lastActivity=Date.now();render();toast(value?"Bloqueo automático actualizado.":"Bloqueo automático desactivado.");break}case"lock-now":showSessionLock();break;case"master-unlock":requireMasterUnlock();break;case"quarantine":await showQuarantine();break;
case"dismiss-snapshot-share-warning":{const prevDismissed=data.settings.snapshotShareWarningDismissedUntil||"",prevHint=data.settings.snapshotShareHintSeenAt||"";const until=new Date();until.setDate(until.getDate()+7);data.settings.snapshotShareWarningDismissedUntil=keyDate(until);if(!data.settings.lastSnapshotSharedAt&&!data.settings.lastBackupAt&&!data.settings.lastFilesCopyAt)data.settings.snapshotShareHintSeenAt=new Date().toISOString();if(!await save()){data.settings.snapshotShareWarningDismissedUntil=prevDismissed;data.settings.snapshotShareHintSeenAt=prevHint;toast("No se pudo posponer el aviso.");break}render();toast("Aviso pospuesto una semana.");break}case"snapshot-now":{try{const result=await MiDiaStorage.createAutoSnapshot(dataKey,"manual",{force:true});toast(result.created?"Instantánea creada.":"No hacía falta: nada ha cambiado desde la última instantánea.");render()}catch(error){console.error("Instantánea:",error);toast(error?.message||"No se ha podido crear la instantánea.")}break}
case"snapshot-share":{try{await shareAutoSnapshot(a.dataset.snapshotId)}catch(error){console.error("Compartir instantánea:",error);toast(error?.message||"No se ha podido preparar el archivo de la instantánea.")}break}
case"snapshot-restore":{try{await restoreAutoSnapshotById(a.dataset.snapshotId)}catch(error){console.error("Restaurar instantánea:",error);toast(error?.message||"No se ha podido restaurar la instantánea. Tus datos actuales se mantienen.")}break}
case"snapshot-delete":{if(!(await confirmDialog("Se eliminará esta instantánea interna. Tus datos actuales no se tocan.","Eliminar instantánea","Eliminar")))break;try{await MiDiaStorage.deleteAutoSnapshot(a.dataset.snapshotId);toast("Instantánea eliminada.");render()}catch(error){console.error("Eliminar instantánea:",error);toast(error?.message||"No se ha podido eliminar la instantánea.")}break}case"curtain-home":{const curtain=document.getElementById("privacyCurtain");if(curtain)curtain.hidden=true;if(!dataKey){needsReauth=false;startApp()}break}case"refresh-storage":await updateStorageStatus();break;case"request-storage-persistence":{const granted=await MiDiaStorage.requestStoragePersistence();await updateStorageStatus();toast(granted?"El navegador ha concedido almacenamiento persistente.":"El navegador no ha concedido o no admite almacenamiento persistente. Mantén tus copias cifradas al día.");break}case"wipe-all-data":await wipeAllData();break;case"backup":await backup();break;case"restore":document.getElementById("restorePicker").click();break;case"export":await exportICS();break;case"form-ics":await shareFormIcs();break;case"export-csv":{if(!window.MiDiaFinance96){toast("No se ha podido cargar el componente de exportación.");break}if(!(await confirmPlainExport("el archivo CSV de gastos"))){toast("Exportación cancelada. No se ha generado ningún archivo.");break}const m=today().slice(0,7);const csv=window.MiDiaFinance96.transactionsToCsv(records("transactions").filter(x=>(x.date||"").startsWith(m)),m);window.MiDiaFinance96.downloadCsv(window.MiDiaFinance96.defaultCsvFilename(m),csv);break}case"import-ics":document.getElementById("icsPicker")?.click();break;case"print-report":{if(!(await confirmPlainExport("el PDF o la impresión de esta vista"))){toast("Impresión cancelada.");break}window.print();break}case"generate-shift-cycle":{const start=document.getElementById("cycleStartDate")?.value||"",days=Number(document.getElementById("cycleDays")?.value),patternRaw=document.getElementById("cyclePattern")?.value||"",startTime=document.getElementById("cycleStartTime")?.value||"22:00",endTime=document.getElementById("cycleEndTime")?.value||"08:00",pattern=patternRaw.split(/[\s,;]+/).map(x=>x.trim().toUpperCase()).filter(Boolean);if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isInteger(days)||days<1||days>366||!pattern.length||pattern.some(x=>x!=="T"&&x!=="D")){toast("Revisa la fecha, los días y el patrón. Solo se admiten T y D.");break}data.settings.shiftCycle={pattern:pattern.join(","),days,startTime,endTime};const base=new Date(start+"T12:00:00");let added=0,skipped=0;for(let i=0;i<days;i++){const date=new Date(base);date.setDate(base.getDate()+i);const key=keyDate(date);if(records("shifts").some(x=>x.date===key)){skipped++;continue}const isWork=pattern[i%pattern.length]==="T";records("shifts").push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()+i),createdAt:new Date().toISOString(),title:isWork?"Turno de trabajo":"Día de descanso",date:key,kind:isWork?"Trabajo":"Descanso",startTime:isWork?startTime:"",endTime:isWork?endTime:"",notes:"Generado automáticamente desde el ciclo "+pattern.join(",")}) ;added++}await save();render();toast("Ciclo generado: "+added+" días añadidos"+(skipped?", "+skipped+" ya existentes omitidos":"")+".");break}case"save-backup-reminder":{const days=Number(document.getElementById("backupReminderDays")?.value);if(![0,7,14,30,60,90].includes(days)){toast("Selecciona un intervalo válido.");break}const previousDays=data.settings.backupReminderDays;data.settings.backupReminderDays=days;if(!await save()){data.settings.backupReminderDays=previousDays;toast("No se pudo guardar el recordatorio.");break}render();toast(days?"Recordatorio de copias actualizado.":"Recordatorio de copias desactivado.");break}case"capture-place":if(!navigator.geolocation){toast("Este navegador no permite consultar la ubicación. Puedes añadir el lugar manualmente.");openForm("places");break}navigator.geolocation.getCurrentPosition(position=>{openForm("places");const form=document.getElementById("itemForm");if(form?.elements.latitude)form.elements.latitude.value=position.coords.latitude.toFixed(6);if(form?.elements.longitude)form.elements.longitude.value=position.coords.longitude.toFixed(6);if(form?.elements.date)form.elements.date.value=today();if(form?.elements.time)form.elements.time.value=new Date().toTimeString().slice(0,5);toast("Ubicación capturada. Añade el nombre y guarda el lugar.")},error=>{toast(error.code===1?"Has denegado el permiso de ubicación. Puedes añadir el lugar manualmente.":"No se pudo obtener la ubicación. Puedes añadir el lugar manualmente.");openForm("places")},{enableHighAccuracy:false,timeout:12000,maximumAge:60000});break;case"import-apple-health":document.getElementById("healthExportPicker")?.click();break;case"clear-apple-health":{if(!(await confirmDialog("¿Eliminar todos los resúmenes importados de Apple Salud de esta instalación?","Eliminar datos de Apple Salud")))break;const oldMetrics=data.healthMetrics,oldAt=data.settings.healthImportAt,oldCount=data.settings.healthImportCount;data.healthMetrics=[];delete data.settings.healthImportAt;delete data.settings.healthImportCount;if(!await save()){data.healthMetrics=oldMetrics;data.settings.healthImportAt=oldAt;data.settings.healthImportCount=oldCount;toast("No se pudieron eliminar los datos importados.");break}render();toast("Datos importados eliminados.");break}case"enable-reminders":await enableReminders();break;case"new-vacation":openVacationForm();break;case"weather-locate":{data.settings.weatherMode="auto";await save();await loadWeather(true);break}
case"advisor-refresh-news":{const pending=advisorPushMessage("advisor","Actualizando las noticias…");let r;try{r=await advisorRefreshNews()}catch(error){console.warn("Actualizar noticias:",error);r={message:"No se pudieron actualizar las noticias: "+(error?.message||"sin conexión")+".",ok:false}}try{render()}catch(error){console.warn("Actualizar noticias:",error)}advisorReplaceMessage(pending,r.message);if(r.message&&advisorVoiceEnabled())advisorSpeak(r.message);toast(r.ok?"Noticias actualizadas.":"No se pudieron actualizar todas las noticias.");break}case"check-update":{await checkAppUpdate(true);render();break}case"apply-update":{if(hasUnsavedFormChanges()&&!(await confirmDialog("Tienes un formulario abierto con cambios sin guardar. Si actualizas ahora, la app se recargará y perderás ese borrador. ¿Actualizar igualmente?","Cambios sin guardar","Actualizar y perder el borrador"))){toast("Actualización pospuesta: guarda o cierra el formulario y vuelve a intentarlo.");break}try{const reg=await navigator.serviceWorker.getRegistration();if(!reg){toast("No se pudo comprobar la actualización. Recarga la app para intentarlo de nuevo.");break}if(reg.waiting){reg.waiting.postMessage({type:"SKIP_WAITING"});location.reload();break}toast("Comprobando si hay una versión nueva…");await reg.update();if(reg.waiting){reg.waiting.postMessage({type:"SKIP_WAITING"});location.reload();break}if(updateAvailableBuild&&updateAvailableBuild!==APP_BUILD){toast("La versión "+updateAvailableBuild+" está publicada pero aún no ha llegado a este dispositivo. Cierra y vuelve a abrir la app con conexión para instalarla.");render()}else toast("Ya tienes la última versión instalada.");}catch(e){toast("No se pudo comprobar la actualización. Comprueba la conexión y vuelve a intentarlo.")}break}case"dismiss-update":updateDismissed=true;render();break;case"advisor-mic":advisorListen();break;case"advisor-stop-speech":advisorStopSpeech();toast("Voz detenida.");break;case"listen-screen":speakScreen();break;case"listen-screen-stop":{const wasScreen=screenSpeech.playing;stopScreenSpeech(false);if(!wasScreen)toast("La pantalla no se estaba leyendo.");break}case"advisor-refresh":render();break;case"advisor-clear-chat":{if(await confirmDialog("Se borrará el historial de esta conversación con el Asesor. Tus datos no se tocan y la conversación no estaba guardada.","Borrar conversación")){advisorChat=[];advisorContext=null;render();toast("Conversación borrada.")}break}case"advisor-dismiss-tip":advisorTipDismissed=true;render();break;case"advisor-dismiss-alerts":advisorAlertsDismissed=true;render();break;case"dismiss-release-notes":{data.settings.seenBuild=APP_BUILD;releaseNotesOpen=false;await save();render();break}case"show-release-notes":{releaseNotesOpen=true;active="home";nav();render();break}case"advisor-fix":await advisorApplyFix(a.dataset.fix);break;case"advisor-summary-period":advisorSummaryPeriod=a.dataset.period||"month";render();break;case"advisor-summary-pdf":advisorDownloadSummaryPdf().catch(e=>{console.error("Resumen PDF:",e);toast(e?.message||"No se pudo generar el PDF.")});break;
case"weather-manual":{const wEl=document.getElementById("weather");if(wEl)showWeatherPlaceForm(wEl);break}
case"weather-save-place":{const v=document.getElementById("weatherPlaceInput")?.value.trim()||"";if(!v){toast("Escribe una localidad.");break}data.settings.weatherPlace=v;data.settings.weatherMode="manual";data.settings.location=v;await save();await loadWeather(true);break}
case"weather":await loadWeather(true);break;case"news-listen":{if(!globalThis.MiDiaNews96){toast("No se ha podido cargar el componente de lectura de noticias.");break}const headlines=globalThis.MiDiaNews96.headlinesFromNewsCache(data.settings.newsCache||null);globalThis.MiDiaNews96.speakHeadlines(headlines,{rate:advisorRate(),toast:toast});break}case"news-stop-speech":{if(globalThis.MiDiaNews96){globalThis.MiDiaNews96.stopHeadlines({toast:toast})}else{advisorStopSpeech()}break}case"news":{toast("Actualizando las noticias…");if(a){a.disabled=true;a.textContent="Actualizando…"}let s=null,loadError=null;try{s=await loadNews(true)}catch(error){loadError=error;console.warn("Actualizar noticias:",error)}try{render()}catch(error){console.warn("Actualizar noticias:",error)}toast(loadError?"No se pudieron actualizar las noticias: "+(loadError?.message||"sin conexión")+".":(s&&s.failed?"No se pudieron actualizar las noticias. Comprueba la conexión.":"Noticias actualizadas."));break}case"whatsapp-template":await createWhatsAppTemplate();break;case"whatsapp-share":{if(!window.MiDiaWhatsAppShare){toast("No se ha podido cargar el componente para compartir por WhatsApp.");break}const kind=a?.dataset?.kind||"",col=window.MiDiaWhatsAppShare.KINDS[kind]||"",rec=col?records(col).find(x=>x.id===(a?.dataset?.id||"")):null;if(!rec){toast("No he encontrado ese registro para compartir.");break}await window.MiDiaWhatsAppShare.shareRecord(kind,rec,{money:money,dateText:dateText,formatTime:formatTime24},{confirm:confirmDialog,toast:toast});break}case"whatsapp-share-finance":{if(!window.MiDiaWhatsAppShare){toast("No se ha podido cargar el componente para compartir por WhatsApp.");break}const m=today().slice(0,7),tx=records("transactions").filter(x=>(x.date||"").startsWith(m)),income=tx.filter(x=>x.type==="Ingreso").reduce((s,x)=>s+Number(x.amount||0),0),expenses=tx.filter(x=>x.type==="Gasto").reduce((s,x)=>s+Number(x.amount||0),0),pending=billsSummary(records("bills"),today()),text=window.MiDiaWhatsAppShare.buildMonthSummaryText({month:m,income:income,expenses:expenses,pendingBills:pending.unpaid,pendingAmount:pending.totalPending},{money:money,dateText:dateText,formatTime:formatTime24});await window.MiDiaWhatsAppShare.openWhatsAppShare(text,{confirm:confirmDialog,toast:toast});break}case"scan-receipt":{if(receiptScanBusy){toast("Ya estoy leyendo un ticket. Espera un momento.");break}let picker=document.getElementById("receiptScanFile");if(!picker){active="finance";nav();render();picker=document.getElementById("receiptScanFile")}if(picker)picker.click();else toast("El escáner no está disponible en esta vista. Abre Gastos para escanear el ticket.");break}case"scan-bill":{if(billScanBusy){toast("Ya estoy leyendo una factura. Espera un momento.");break}let picker=document.getElementById("billScanFile");if(!picker){active="finance";nav();render();picker=document.getElementById("billScanFile")}if(picker)picker.click();else toast("El escáner no está disponible en esta vista. Abre Gastos para escanear la factura.");break}
case"shifts-period":{const input=document.getElementById("shiftsPeriod");const val=input?input.value:"";if(!/^\d{4}-\d{2}$/.test(val)){toast("Elige un mes válido.");break}shiftsPeriod=val;render();toast("Periodo: "+val+".");break}
case"save-vacation-days":{const input=document.getElementById("vacationDaysPerYear");const val=Number(input?input.value:"");if(!Number.isFinite(val)||val<0||val>60){toast("Escribe entre 0 y 60 días de vacaciones al año.");break}data.settings.vacationDaysPerYear=val;if(!await save()){toast("No se pudieron guardar los días de vacaciones.");break}render();toast("Días de vacaciones al año: "+val+".");break}
case"class-list-pdf":{if(!window.MiDiaAttendance||typeof window.MiDiaAttendance.exportClassListPdf!=="function"){toast("El listado de clases no está disponible en este dispositivo.");break}await window.MiDiaAttendance.exportClassListPdf({student:document.getElementById("receiptStudent")?.value,period:document.getElementById("classListPeriod")?.value||"mes",lessons:records("lessons"),students:records("students"),money:money,dateText:dateText,toast:toast,confirmPlainExport:confirmPlainExport});break}
case"class-receipt":{const sid=document.getElementById("receiptStudent")?.value;if(sid==="__todos__"){toast("El recibo es por alumno: elige un alumno concreto, o usa «PDF listado de clases» para todos juntos.");break}const month=document.getElementById("receiptMonth")?.value||today().slice(0,7);const student=records("students").find(s=>s.id===sid);if(!student){toast("Elige un alumno para generar su recibo.");break}if(!window.MiDiaClassReceipt||typeof window.MiDiaClassReceipt.buildReceiptPdf!=="function"){toast("El generador de recibos no está disponible en este dispositivo.");break}if(!(await confirmPlainExport("el PDF del recibo de clases"))){toast("Exportación cancelada. No se ha generado ningún PDF.");break}try{toast("Generando el recibo…");const res=await window.MiDiaClassReceipt.buildReceiptPdf({student:student.title,lessons:records("lessons"),month:month,money:money,dateText:dateText});if(!res||!res.blob){toast("No se pudo generar el recibo.");break}const url=URL.createObjectURL(res.blob);const a=document.createElement("a");a.href=url;a.download=res.name||("Recibo "+student.title+" "+month+".pdf");document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);toast("Recibo generado: "+(res.name||"recibo.pdf")+".")}catch(error){console.warn("Recibo en PDF:",error);toast("No se pudo generar el recibo: "+(error&&error.message||"error desconocido")+".")}break}
case"generate-shopping-list":{try{const items=generateShoppingList();if(!items.length){toast("No hay ingredientes nuevos. Vincula las comidas con recetas guardadas.");break}shoppingPreview=items;render();toast(items.length+" productos listos para añadir. Revísalos y confirma.")}catch(error){console.warn("Generar compra:",error);toast("No se pudo generar la lista: "+(error?.message||"error desconocido")+".")}break}case"shopping-preview-add":{if(!shoppingPreview||!shoppingPreview.length){toast("No hay vista previa pendiente.");break}const items=shoppingPreview;shoppingPreview=null;for(const it of items){records("shopping").push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random()),createdAt:new Date().toISOString(),title:it.title,category:it.category||"Receta",notes:(it.qtyText?"Cantidad: "+it.qtyText:"")+(it.notes?" · "+it.notes:"")})}if(!await save()){toast("No se pudo guardar la lista.");break}render();toast(items.length+" productos añadidos a la lista de la compra.");break}case"shopping-preview-cancel":{shoppingPreview=null;render();toast("Vista previa descartada.");break}case"diet-shop-notice-dismiss":{dietShopNotice="";render();break}case"save-profile":data.settings.name=document.getElementById("profileName")?.value||"";data.settings.weatherPlace=document.getElementById("profileLocation")?.value.trim()||"";data.settings.weatherMode=data.settings.weatherPlace?"manual":"auto";data.settings.location=data.settings.weatherPlace;data.settings.accentColor=document.getElementById("profileAccent")?.value||"terracotta";const themeChoice=document.getElementById("profileTheme")?.value;if(["auto","light","dark","noche-auto"].includes(themeChoice))data.settings.theme=themeChoice;applyAccent();applyTheme();await save();render();toast("Perfil guardado en este dispositivo.");break;case"prev-month":if(calendarMode==="month"){calendarDate.setDate(1);calendarDate.setMonth(calendarDate.getMonth()-1)}else calendarDate.setDate(calendarDate.getDate()-(calendarMode==="day"?1:7));render();break;case"next-month":if(calendarMode==="month"){calendarDate.setDate(1);calendarDate.setMonth(calendarDate.getMonth()+1)}else calendarDate.setDate(calendarDate.getDate()+(calendarMode==="day"?1:7));render();break;case"today-month":calendarDate=new Date();render();break;case"import-file":openForm("documents");break;case"pdf":break;/* Informes (reports.js) gestiona "pdf" en su propio listener; aquí solo se evita el toast de acción no disponible */default:toast("Acción no disponible: "+a.dataset.action);break}});
document.addEventListener("input",e=>{if(e.target?.id==="moduleFilter")applyModulesDirFilter();const ms=e.target.closest?e.target.closest("[data-mem159-search]"):null;if(ms){const kind=ms.dataset.mem159Search;if(kind==="conv")mem159ConvQuery=ms.value;else mem159FavorQuery=ms.value;const box=document.getElementById(kind==="conv"?"convList159":"favorList159");if(box)box.innerHTML=kind==="conv"?convListHtml159():favorListHtml159()}});
document.addEventListener("change",async e=>{if(e.target?.id==="screenVoiceSelect"){const previousVoice=data.settings.screenVoiceURI||"";data.settings.screenVoiceURI=e.target.value||"";if(!await save()){data.settings.screenVoiceURI=previousVoice;e.target.value=previousVoice;toast("No se pudo guardar la voz elegida.");return}toast("Voz de lectura de pantalla actualizada.");if(screenSpeech.playing)speakScreen();return}const box=e.target.closest?e.target.closest("[data-bottom-nav]"):null;if(box){const checked=[...document.querySelectorAll("[data-bottom-nav]:checked")].map(x=>x.dataset.bottomNav);const countEl=document.getElementById("bottomNavCount");if(checked.length>4){box.checked=false;toast("Elige solo 4 accesos.");return}if(!checked.length){box.checked=true;toast("Elige al menos un acceso.");return}const previous=Array.isArray(data.settings.bottomNav)?data.settings.bottomNav.slice():[];data.settings.bottomNav=checked;if(!await save()){data.settings.bottomNav=previous;box.checked=!box.checked;toast("No se pudieron guardar los accesos.");return}if(countEl)countEl.textContent=checked.length+" de 4 elegidos";nav();return}if(e.target?.id==="textSizeSelect"){const scale=textScaleNormalize(Number(e.target.value),e.target.value),prevScale=data.settings.textScale,prevSize=data.settings.textSize;data.settings.textScale=scale;data.settings.textSize=scale>=120?"large":"normal";applyTextSize();if(!await save()){data.settings.textScale=prevScale;data.settings.textSize=prevSize;applyTextSize();e.target.value=String(textScaleNormalize(prevScale,prevSize));toast("No se pudo guardar el tamaño de texto.");return}toast("Tamaño de texto actualizado. Ahora: "+scale+" %.")}});
document.addEventListener("input",e=>{if(e.target?.dataset?.simpleSearch){const cfg=SIMPLE_CFGS[e.target.dataset.simpleSearch];if(cfg){simpleSt(cfg.id).query=e.target.value;const box=document.getElementById("simpleList-"+cfg.id);if(box)box.innerHTML=simpleListHtml(cfg)}}if(e.target?.id==="medicineSearch"){medicineQuery=e.target.value;const box=document.getElementById("medicinesList");if(box)box.innerHTML=medicinesListHtml()}if(e.target?.id==="healthSearch"){healthQuery=e.target.value;const box=document.getElementById("healthList");if(box)box.innerHTML=healthListHtml()}if(e.target?.id==="saintSearch"){saintQuery=e.target.value;const box=document.getElementById("saintResults");if(box)box.innerHTML=saintResults()}if(e.target?.id==="globalSearch"){searchTerm=e.target.value;clearTimeout(globalSearchTimer160);globalSearchTimer160=setTimeout(()=>{const box=document.getElementById("searchResults");if(box)box.innerHTML=searchResults()},120);recordSearchTerm158(searchTerm)}});document.addEventListener("input",e=>{if(e.target?.id==="documentSearch"){const q=normalizeText(e.target.value);document.querySelectorAll("[data-doc-row]").forEach(row=>{row.hidden=!!q&&!row.dataset.docSearch.includes(q)})}});
document.addEventListener("click",e=>{const panel=document.getElementById("globalQuickAdd");if(!panel||panel.hidden)return;if(e.target.closest("#globalQuickAdd")||e.target.closest('[data-action="global-add"]'))return;panel.hidden=true;});
document.addEventListener("pointerdown",registerActivity,{passive:true});
document.addEventListener("keydown",registerActivity);
document.addEventListener("touchstart",registerActivity,{passive:true});
document.addEventListener("visibilitychange",()=>{const curtain=document.getElementById("privacyCurtain");if(document.visibilityState==="hidden"){hiddenAt=Date.now();if(curtain)curtain.hidden=false;return}if(curtain)curtain.hidden=true;if(needsReauth){needsReauth=false;startApp();return}if(hiddenAt){const elapsed=Date.now()-hiddenAt;hiddenAt=0;const minutes=Number(data.settings.lockTimeoutMinutes??5);if(minutes>0&&elapsed>=minutes*60000&&!voiceRecorder){if(curtain)curtain.hidden=true;showSessionLock()}else{if(curtain)curtain.hidden=true;registerActivity();checkReminders();checkMedicineReminders();refreshDataIfAdvanced()}}});
window.addEventListener("online",()=>{updateLocalStatus();toast("Conexión recuperada.")});
window.addEventListener("offline",()=>{updateLocalStatus();toast("Sin conexión. Los cambios se siguen guardando en este dispositivo.")});
if(window.matchMedia){const mq=window.matchMedia("(prefers-color-scheme: dark)");const onSystemTheme=()=>{if((data.settings.theme||"auto")==="auto")applyTheme()};if(mq.addEventListener)mq.addEventListener("change",onSystemTheme);else if(mq.addListener)mq.addListener(onSystemTheme)}
window.addEventListener("pageshow",()=>{const curtain=document.getElementById("privacyCurtain");if(curtain)curtain.hidden=true;if(needsReauth){needsReauth=false;startApp()}else if(!dataKey&&document.getElementById("securityGate")?.hidden!==false){startApp()}});
window.addEventListener("pagehide",()=>{appLifecycle++;needsReauth=true;MiDiaSecurity.lock();dataKey=null;data=defaults();clearPrivateViews();document.getElementById("view")?.replaceChildren()});
window.addEventListener("pageshow",()=>{if(needsReauth){needsReauth=false;startApp()}});
setInterval(checkInactivity,10000);setInterval(()=>{checkReminders();checkMedicineReminders()},30000);
document.addEventListener("click",async e=>{const sterm=e.target.closest("[data-search-term]");if(sterm){searchTerm=sterm.dataset.searchTerm;await setActive("search");recordSearchTerm158(searchTerm);return}const restore=e.target.closest("[data-restore-trash]");if(restore){const i=Number(restore.dataset.restoreTrash),entry=data.trash[i];if(entry?.item&&Array.isArray(data[entry.collection])){const prevTrash=data.trash.slice(),prevCol=data[entry.collection].slice(),prevChecks=data.medicineChecks;if(!data[entry.collection].some(x=>x.id===entry.item.id))data[entry.collection].push(entry.item);if(entry.collection==="medicines"&&entry.medicineChecks){data.medicineChecks=JSON.parse(JSON.stringify(data.medicineChecks||{}));data.medicineChecks[entry.item.id]=entry.medicineChecks}data.trash.splice(i,1);if(!await save()){data.trash=prevTrash;data[entry.collection]=prevCol;data.medicineChecks=prevChecks;render();toast("No se pudo recuperar: sigue en la papelera.");return}render();toast("Elemento recuperado.")}return}const purge=e.target.closest("[data-purge-trash]");if(purge){const i=Number(purge.dataset.purgeTrash);if(await confirmDialog("¿Eliminar este elemento y sus archivos adjuntos definitivamente?","Eliminar definitivamente")){try{await purgeTrashEntry(i);render();toast("Elemento y archivos adjuntos eliminados definitivamente.")}catch(error){toast(error?.message||"No se pudo completar la eliminación definitiva.")}}return}});
document.addEventListener("change",async e=>{const chk=e.target.closest("[data-iphone-check]");if(chk){data.settings.iphoneChecklist={...(data.settings.iphoneChecklist||{}),[chk.dataset.iphoneCheck]:chk.checked};if(!await save()){toast("No se pudo guardar la lista.");}render();return}const sel=e.target.closest("[data-combo]");if(!sel||sel.value!=="__otro__")return;const input=document.createElement("input");input.name=sel.dataset.combo;input.type=sel.dataset.comboType||"text";if(input.type==="number"){input.min="0";input.step="0.01"}input.placeholder="Escribe el valor…";input.setAttribute("aria-label",sel.name);sel.replaceWith(input);input.focus()});
document.addEventListener("submit",async e=>{const simpleForm=e.target.closest("[data-simple-form]");if(simpleForm){e.preventDefault();const cfg=SIMPLE_CFGS[simpleForm.dataset.simpleForm];if(cfg)await submitSimpleForm(cfg,simpleForm);return}const memForm=e.target.closest("#conversationForm159,#favorForm159,#futureBoxForm159,#lifeMapForm159");if(memForm){e.preventDefault();await submitMem159Form(memForm);return}const recForm=e.target.closest("#dayMemoryForm,#capsuleForm,#countdownForm");if(recForm){e.preventDefault();await submitRecForm(recForm);return}const medForm=e.target.closest("#medicineForm");if(medForm){e.preventDefault();await submitMedicineForm(medForm);return}const healthForm=e.target.closest("#healthForm");if(healthForm){e.preventDefault();await submitHealthForm(healthForm);return}const vaultForm=e.target.closest("[data-vault-form]");if(vaultForm){e.preventDefault();try{if(vaultForm.dataset.vaultForm==="access")await submitVaultAccess(vaultForm);else if(vaultForm.dataset.vaultForm==="entry")await submitVaultEntry(vaultForm);else if(vaultForm.dataset.vaultForm==="import")await submitVaultImport(vaultForm);else if(vaultForm.dataset.vaultForm==="generator-save")await submitVaultGeneratorSave(vaultForm);else if(vaultForm.dataset.vaultForm==="wifi")await submitVaultWifi(vaultForm)}catch(error){toast(error?.message||"No se pudo guardar la entrada privada.")}return}const form=e.target.closest("[data-project-entry-form]");if(!form)return;e.preventDefault();const project=records("projects").find(x=>x.id===form.elements.projectId.value);if(!project){toast("No se encuentra el viaje o proyecto.");return}const fd=new FormData(form),type=form.dataset.projectEntryForm,title=String(fd.get("title")||"").trim();if(!title){toast("Escribe un nombre para el elemento.");return}const entry={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),type,title,date:String(fd.get("date")||""),notes:String(fd.get("notes")||"")};if(type==="stop"){entry.time=String(fd.get("time")||"");entry.place=String(fd.get("place")||"")}else{entry.amount=Number(fd.get("amount")||0);entry.category=String(fd.get("category")||"");entry.status=String(fd.get("status")||"Pendiente");if(!Number.isFinite(entry.amount)||entry.amount<=0){toast("Introduce un importe válido.");return}}project.planItems=Array.isArray(project.planItems)?project.planItems:[];project.planItems.push(entry);if(!await save()){project.planItems.pop();toast("No se pudo guardar el elemento.");return}const files=Array.from(form.querySelectorAll('[name="attachments"]')).flatMap(input=>Array.from(input.files||[])).concat(Array.isArray(form._pendingScanFiles)?form._pendingScanFiles:[]);let attached=0,failedAttachments=0;for(const file of files){if((!file.type.startsWith("image/")&&!file.type.startsWith("video/")&&!file.type.startsWith("audio/")&&!/pdf|officedocument|msword|ms-excel|spreadsheet|text\//i.test(file.type))||file.size>40*1024*1024){failedAttachments++;continue}try{await MiDiaStorage.saveEncryptedAttachment(dataKey,entry.id,file);attached++}catch(error){console.error("Adjunto de etapa/gasto:",error);failedAttachments++}}render();const label=type==="stop"?"Etapa añadida al itinerario.":"Gasto añadido al presupuesto.";toast(label+(attached?" "+attached+" "+plural(attached,"archivo","archivos")+""+" "+plural(attached,"cifrado","cifrados")+".":"")+(failedAttachments?" "+failedAttachments+" "+plural(failedAttachments,"archivo","archivos")+" no se pudieron adjuntar.":""))});document.addEventListener("keydown",async e=>{const modal=document.getElementById("modal");if(e.key!=="Escape"||!modal||modal.hidden)return;if(hasUnsavedFormChanges()&&!(await confirmDialog("Tienes un formulario abierto con cambios sin guardar. Si sales ahora, perderás ese borrador. ¿Salir y descartarlo?","Cambios sin guardar","Sí, descartar")))return;closeModal()});
document.getElementById("itemForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const missingCombo=f.querySelector("[data-combo][data-required]");if(missingCombo&&!missingCombo.value){toast("Elige un valor de la lista o pulsa «Otro…» para escribirlo.");missingCombo.focus();return}const key=f.dataset.key,col=collections[key],id=f.dataset.id,fd=new FormData(f),existing=id?records(col).find(x=>x.id===id):null,item={id:id||(crypto.randomUUID?crypto.randomUUID():String(Date.now())),createdAt:existing?.createdAt||new Date().toISOString(),...(key==="projects"&&existing?.planItems?{planItems:existing.planItems}:{})};for(const [k,v] of fd.entries())if(k!=="attachments"&&k!=="scanCapture")item[k]=v;if(!col)return;if(item.date&&item.endDate&&item.endDate<item.date){toast("La fecha de finalización es anterior a la de inicio. Corrígela o déjala vacía.");return}const previousList=records(col).slice();if(id)data[col]=records(col).map(x=>x.id===id?item:x);else records(col).push(item);if(!await save()){data[col]=previousList;toast(lastSaveErrorCode==="DATA_VERSION_CONFLICT"?"Otra pestaña ha guardado cambios más recientes; recarga antes de seguir.":"No se pudieron guardar los datos. El cambio no se ha aplicado; revisa el formulario y vuelve a guardar.");return}const files=Array.from(f.querySelectorAll('[name="attachments"]')).flatMap(input=>Array.from(input.files||[])).concat(Array.isArray(f._pendingScanFiles)?f._pendingScanFiles:[]);let saved=0,failed=0;for(const file of files){if(!file.type.startsWith("image/")&&!file.type.startsWith("video/")&&!file.type.startsWith("audio/")&&!/pdf|officedocument|msword|ms-excel|spreadsheet|text\//i.test(file.type)){failed++;continue}if(file.size>40*1024*1024){failed++;continue}try{await MiDiaStorage.saveEncryptedAttachment(dataKey,item.id,file);saved++}catch(error){console.error("Adjunto:",error);failed++}}closeModal();render();if(saved&&failed)toast(saved+" "+plural(saved,"archivo","archivos")+""+" "+plural(saved,"guardado","guardados")+"; "+failed+" no se pudieron adjuntar.");else if(failed)toast("El registro se guardó, pero no se pudieron adjuntar algunos archivos.");else if(saved)toast(saved+" "+plural(saved,"archivo","archivos")+""+" "+plural(saved,"guardado","guardados")+" cifrados en este dispositivo.");else toast(id?"Cambios guardados.":"Guardado en este dispositivo.")});
document.addEventListener("change",async e=>{if(e.target?.id!=="documentScanCapture"&&!e.target?.matches("[data-scan-capture]"))return;const input=e.target,file=input.files?.[0],form=input.closest("form");input.value="";if(!file)return;try{if(!window.MiDiaScanner)throw new Error("El escáner no está disponible en esta versión.");const scanned=await window.MiDiaScanner.open(file);if(!scanned)return;if(!form||!form.isConnected||(form.id==="itemForm"&&document.getElementById("modal")?.hidden))throw new Error("El formulario se ha cerrado antes de guardar el escaneo.");form._pendingScanFiles=Array.isArray(form._pendingScanFiles)?form._pendingScanFiles:[];form._pendingScanFiles.push(scanned);renderPendingAttachmentSummary(form);const status=form.querySelector("[data-scan-status]");if(status)status.textContent=form._pendingScanFiles.length+" "+plural(form._pendingScanFiles.length,"documento","documentos")+""+" "+plural(form._pendingScanFiles.length,"escaneado","escaneados")+","+" "+plural(form._pendingScanFiles.length,"corregido","corregidos")+" y"+" "+plural(form._pendingScanFiles.length,"listo","listos")+" para guardar.";toast("Escaneo preparado. Se cifrará al guardar el registro.")}catch(error){console.error("Escáner documental:",error);toast(error?.message||"No se pudo escanear el documento.")}});
document.addEventListener("change",async e=>{if(e.target?.id!=="documentPdfCapture")return;const input=e.target,files=Array.from(input.files||[]),form=input.closest("form");input.value="";if(!files.length)return;try{if(!window.MiDiaPDF)throw new Error("El generador PDF no está disponible en esta versión.");const pdf=await MiDiaPDF.open(files);if(!pdf)return;if(!form||!form.isConnected||(form.id==="itemForm"&&document.getElementById("modal")?.hidden))throw new Error("El formulario se ha cerrado antes de preparar el PDF.");form._pendingScanFiles=Array.isArray(form._pendingScanFiles)?form._pendingScanFiles:[];form._pendingScanFiles.push(pdf);renderPendingAttachmentSummary(form);const status=form.querySelector("[data-scan-status]");if(status)status.textContent=form._pendingScanFiles.length+" "+plural(form._pendingScanFiles.length,"archivo","archivos")+""+" "+plural(form._pendingScanFiles.length,"preparado","preparados")+", incluido el PDF multipágina. Se cifrarán al guardar.";toast("PDF preparado. Se cifrará al guardar el registro.")}catch(error){console.error("PDF local:",error);toast(error?.message||"No se pudo crear el PDF.")}});
document.addEventListener("input",e=>{if(e.target?.id==="gallerySearch"){galleryVisibleCount=60;renderMemoryGallery()}if(e.target?.id==="attachmentLibrarySearch"){attachmentLibraryVisibleCount=60;renderAttachmentLibrary()}});
document.addEventListener("change",async e=>{if(["galleryType","gallerySort"].includes(e.target?.id)){galleryVisibleCount=60;renderMemoryGallery()}if(["attachmentLibraryType","attachmentLibrarySort","attachmentLibraryGroup","attachmentLibrarySection"].includes(e.target?.id)){attachmentLibraryVisibleCount=60;renderAttachmentLibrary()}const sectionSelect=e.target?.closest?.("[data-attachment-section]");if(sectionSelect){const previous=data.settings.attachmentSections;data.settings.attachmentSections=attachmentLibraryAssignSection(previous,sectionSelect.dataset.attachmentSection,sectionSelect.value);if(!await save()){data.settings.attachmentSections=previous;renderAttachmentLibrary();toast("No se pudo guardar el apartado del archivo. Se conserva el anterior.");return}renderAttachmentLibrary();toast(sectionSelect.value?"Apartado asignado: "+attachmentLibraryLabel(ATTACHMENT_LIBRARY_SECTIONS,sectionSelect.value)+".":"Apartado automático restablecido.")}});
document.addEventListener("change",e=>{if(e.target?.id==="documentAttachments")renderPendingAttachmentSummary(e.target.closest("form"))});
document.addEventListener("change",async e=>{if(e.target?.id==="galleryMediaPicker"){const files=Array.from(e.target.files||[]);e.target.value="";await importGalleryMedia(files)}});
document.addEventListener("change",e=>{if(e.target?.id==="healthTrendType"){const box=document.getElementById("healthTrendChart");if(box)box.innerHTML=healthTrendChart(e.target.value)}});
document.addEventListener("change",async e=>{if(!e.target?.matches('[data-diet-photo="true"]'))return;const file=e.target.files?.[0];if(!file)return;if(file.type==="application/pdf"||/\.pdf$/i.test(file.name||"")){toast("PDF adjunto a la dieta. Al guardarla, toca «Ingredientes a la compra» para pasar sus ingredientes a la lista.");return}if(!file.type.startsWith("image/")){toast("Selecciona una fotografía o un PDF.");return}if(file.size>20*1024*1024){toast("La fotografía supera el límite de 20 MB.");e.target.value="";return}const field=document.querySelector('#itemForm [name="dietText"]');if(typeof window.TextDetector!=="function"||typeof createImageBitmap!=="function"){toast("La foto se guardará cifrada. Este navegador no ofrece OCR local compatible; puedes transcribir la pauta manualmente.");return}try{const bitmap=await createImageBitmap(file);let results;try{results=await new window.TextDetector().detect(bitmap)}finally{bitmap.close?.()}const text=Array.isArray(results)?results.map(x=>x.rawValue||"").filter(Boolean).join("\\n"):"";if(field&&text){field.value=(field.value?field.value+"\\n":"")+text;toast("Texto reconocido localmente. Revísalo y corrige cantidades antes de guardar.")}else toast("No se reconoció texto. Puedes transcribirlo manualmente.")}catch(error){console.warn("OCR local no disponible:",error);toast("No se pudo leer el texto localmente. La fotografía se conservará; puedes transcribirla.")}});
document.addEventListener("change",async e=>{if(e.target?.id==="hideNotificationContent"||e.target?.id==="plainExportWarning"){const key=e.target.id==="hideNotificationContent"?"hideNotificationContent":"plainExportWarningDismissed";const previous=data.settings[key];data.settings[key]=e.target.id==="hideNotificationContent"?e.target.checked:!e.target.checked;if(!await save()){data.settings[key]=previous;e.target.checked=!e.target.checked;toast("No se pudo guardar el ajuste.");return}toast(e.target.id==="hideNotificationContent"?(e.target.checked?"Notificaciones sin contenido personal.":"Las notificaciones mostrarán el título del recordatorio."):(e.target.checked?"Se avisará antes de exportar en claro.":"Aviso de exportación en claro desactivado."));return}});
document.addEventListener("change",async e=>{
 const blockToggle=e.target.closest("[data-home-block-toggle]");
 if(blockToggle){const key=blockToggle.dataset.homeBlockToggle,previous=data.settings.homeBlocksHidden;const hidden=new Set(getHomeBlocksHidden());if(blockToggle.checked)hidden.delete(key);else hidden.add(key);data.settings.homeBlocksHidden=[...hidden];if(blockToggle.checked&&data.settings.homeWidgets&&key in data.settings.homeWidgets)data.settings.homeWidgets[key]=true;if(!await save()){data.settings.homeBlocksHidden=previous;blockToggle.checked=!blockToggle.checked;toast("No se pudo guardar el bloque de Inicio.");return}render();toast(blockToggle.checked?"Bloque visible en Inicio.":"Bloque oculto en Inicio. El módulo sigue en «Módulos».");return}
 const favToggle=e.target.closest("[data-favorite-module]");
 if(favToggle){const id=favToggle.dataset.favoriteModule,previous=data.settings.favoriteModules;const current=getFavoriteModules().map(m=>m.id);let next=favToggle.checked?[...current,id]:current.filter(x=>x!==id);if(next.length>8){favToggle.checked=false;toast("Elige solo 8 favoritos.");return}data.settings.favoriteModules=[...new Set(next)];if(!await save()){data.settings.favoriteModules=previous;favToggle.checked=!favToggle.checked;toast("No se pudieron guardar los favoritos.");return}render();toast("Favoritos de Inicio actualizados.");return}
 const toggle=e.target.closest("[data-home-widget]");if(toggle){const key=toggle.dataset.homeWidget,previous={...(data.settings.homeWidgets||{})};data.settings.homeWidgets={quote:true,photo:true,weather:true,saint:true,news:true,...previous,[key]:toggle.checked};if(!await save()){data.settings.homeWidgets=previous;toggle.checked=previous[key]!==false;return}if(active==="home")render();toast("Panel de Inicio actualizado.");return}});
document.addEventListener("change",async e=>{if(e.target?.dataset?.simpleFilter){const cfg=SIMPLE_CFGS[e.target.dataset.simpleFilter];if(cfg){simpleSt(cfg.id).filter=e.target.value;const box=document.getElementById("simpleList-"+cfg.id);if(box)box.innerHTML=simpleListHtml(cfg)}return}if(e.target?.id==="albumYear"){albumYear=Number(e.target.value)||null;render();return}if(e.target?.id==="healthKindFilter"){healthKindFilter=e.target.value;const box=document.getElementById("healthList");if(box)box.innerHTML=healthListHtml();return}if(e.target?.id==="saintView"){saintView=e.target.value==="all"?"all":"date";if(active==="saints")render();return}if(e.target?.id==="saintDate"){saintDate=e.target.value||today();saintView="date";saintQuery="";if(active==="saints")render();return}if(e.target?.id!=="healthExportPicker")return;const file=e.target.files?.[0];e.target.value="";if(!file)return;try{if(!window.MiDiaHealthImport)throw new Error("No se ha podido cargar el importador de Apple Salud.");const result=await window.MiDiaHealthImport.parseAppleHealthExport(file);if(!result.metrics.length)throw new Error("No se han encontrado métricas compatibles en el archivo.");const oldMetrics=data.healthMetrics,oldAt=data.settings.healthImportAt,oldCount=data.settings.healthImportCount;data.healthMetrics=result.metrics;data.settings.healthImportAt=new Date().toISOString();data.settings.healthImportCount=result.recordsProcessed;if(!await save()){data.healthMetrics=oldMetrics;data.settings.healthImportAt=oldAt;data.settings.healthImportCount=oldCount;throw new Error("No se pudieron guardar los resúmenes cifrados.")}render();toast("Importación completada: "+result.recordsProcessed+" registros agrupados en "+result.metrics.length+" valores diarios.")}catch(error){toast(error?.message||"No se pudo importar el archivo de Apple Salud.")}});
document.getElementById("icsPicker").addEventListener("change",async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;try{const count=await importICSFile(file);render();toast(count+" "+plural(count,"evento","eventos")+""+" "+plural(count,"importado","importados")+" desde Apple Calendar.")}catch(error){toast(error?.message||"No se pudo importar el calendario.")}});
document.getElementById("vaultRestorePicker").addEventListener("change",async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;try{if(file.size>10*1024*1024)throw new Error("La copia privada supera el límite de 10 MB.");const pack=JSON.parse(await file.text());if(pack.app!=="Mi Todo · Bóveda privada cifrada"&&pack.app!=="Mi Día 2.0 · Bóveda privada cifrada"||pack.formatVersion!==1||!pack.config?.keyEnvelope||!Array.isArray(pack.entries)||pack.entries.length>1000)throw new Error("El archivo no es una copia privada compatible.");pendingVaultImport=pack;active="vault";nav();render()}catch(error){toast(error?.message||"No se pudo leer la copia privada.")}});
document.getElementById("restorePicker").addEventListener("change",async e=>{
  const file=e.target.files?.[0];
  e.target.value="";
  if(!file)return;
  try{
    if(file.size>80*1024*1024)throw new Error("El archivo supera el límite de lectura de 80 MB, establecido para evitar bloqueos por memoria en el dispositivo.");
    const raw=JSON.parse(await file.text());
    if(await saveQueue===false)throw new Error("Hay cambios pendientes que no se han podido guardar. No se restaurará la copia.");
    let next;
    if(raw.app==="Mi Todo · Copia cifrada"||raw.app==="Mi Día 2.0 · Copia cifrada"){
      const inspection=MiDiaSecurity.inspectEncryptedBackup(raw);
      if(!inspection.ok)throw new Error(inspection.message);
      const backupPassword=await requestBackupPassword("Abrir la copia","Introduce la contraseña que se utilizó al crear este archivo.","Descifrar copia");
      if(backupPassword===null){toast("Restauración cancelada. Tus datos no se han modificado.");return}
      if(inspection.migratable)toast(inspection.message);
      const payload=await MiDiaSecurity.decryptEncryptedBackup(raw,backupPassword);
      if(payload.migratedFrom)toast("Copia antigua (versión "+payload.migratedFrom+") migrada al formato actual.");
      if(payload.quarantine&&payload.quarantine.length)toast("La copia declara "+payload.quarantine.length+" "+plural(payload.quarantine.length,"registro","registros")+""+" "+plural(payload.quarantine.length,"dañado","dañados")+" en cuarentena que no entraron en ella.");
      next=prepareBackup(payload);
    }else{
      if(raw.app!=="Mi Todo"&&raw.app!=="Mi Día 2.0")throw new Error("El archivo no es una copia compatible de Mi Todo.");
      if(!(await confirmDialog("Esta es una copia antigua SIN CIFRAR. Su contenido puede leerse como texto por cualquiera que tenga el archivo. Solo se importará después de tu confirmación y se guardará cifrada en este dispositivo. ¿Quieres continuar?","Copia antigua sin cifrar","Sí, continuar")))return;
      next=prepareBackup(raw);
    }
    if(next.partialBackup&&globalThis.MiDiaBackup97){const excludedCount=(next.partialBackup.excluded||[]).length;if(!(await confirmDialog("Esta copia es parcial declarada: no incluye "+excludedCount+" "+plural(excludedCount,"archivo","archivos")+""+" "+plural(excludedCount,"adjunto","adjuntos")+", en su mayoría PDF de Audiolibro. Si restauras en este dispositivo, los archivos que ya estén aquí se conservan; en un iPhone nuevo faltarían los excluidos y tendrías que volver a añadirlos. ¿Quieres continuar?","Copia parcial declarada","Sí, continuar")))return}
    await checkRestoreStorageCapacity(next);
    const currentPassword=await requestBackupPassword("Proteger el estado actual","Antes de restaurar, vamos a crear una copia cifrada de los datos que tienes ahora. Introduce la contraseña maestra de esta instalación.","Continuar");
    if(currentPassword===null){toast("Restauración cancelada. Tus datos no se han modificado.");return}
    const currentSnapshot=JSON.parse(JSON.stringify(data));
    const currentInforme=await loadBackupAttachmentsForExport(dataKey);
    const safetyPack=await MiDiaSecurity.exportEncryptedBackup(currentPassword,currentSnapshot,currentInforme.items,{quarantine:currentInforme.quarantined,partialBackup:currentInforme.plan&&globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.partialBackupDeclaration(currentInforme.plan):null,excludedAttachments:[...(currentInforme.missingIds||[]).map(id=>({id,reason:"ya no está en este dispositivo"})),...(currentInforme.overflowIds||[]).map(id=>({id,reason:"adjunto fuera del límite de 5000 archivos por copia"}))]});
    if(currentInforme.plan&&currentInforme.plan.partial)toast("La copia previa del estado actual también es parcial declarada: no incluye todos los PDF de Audiolibro, y así consta dentro del archivo.");
    if(currentInforme.quarantined.length)toast("La copia previa excluye "+currentInforme.quarantined.length+" "+plural(currentInforme.quarantined.length,"registro","registros")+""+" "+plural(currentInforme.quarantined.length,"dañado","dañados")+" en cuarentena,"+" "+plural(currentInforme.quarantined.length,"declarado","declarados")+" dentro de la propia copia.");
    downloadBackupPack(safetyPack,"mi-todo-respaldo-previo-"+today()+".json");
    if(!(await confirmDialog("Se ha preparado y descargado una copia cifrada del estado actual. Comprueba que el archivo «mi-todo-respaldo-previo-"+today()+".json» aparece en Archivos y que puedes conservarlo. Si no encuentras ese archivo, cancela la restauración. ¿Has comprobado que la copia está guardada y quieres sustituir los datos?","Copia de seguridad del estado actual","Sí, está guardada")))return;
    /* Punto 4: el respaldo previo confirmado en Archivos cuenta como
       última copia fuera de la app también tras restaurar. */
    if(next.data&&next.data.settings){const nowIso=new Date().toISOString();next.data.settings.lastFilesCopyAt=nowIso;if(!next.data.settings.lastBackupAt)next.data.settings.lastBackupAt=nowIso}
    const result=await MiDiaStorage.replaceEncryptedSnapshot(dataKey,next.data,next.attachments,next.partialBackup?{keepExistingAttachments:true,excludedAttachmentIds:(next.partialBackup.excluded||[]).map(x=>x.id)}:{});
    data=next.data;
    if(Number.isSafeInteger(result?.version))knownDataVersion=result.version;
    nav();
    render();
    const discarded=(next.report&&next.report.discardedCollections)||[],discardedTrash=(next.report&&next.report.discardedTrash)||0;
    if(discarded.length||discardedTrash){
      const parts=[];
      if(discarded.length)parts.push("colecciones que esta versión de Mi Todo no conoce y no se han restaurado: "+discarded.map(d=>"«"+d.name+"»"+(d.count===null?"":" ("+d.count+" "+plural(d.count,"elemento","elementos")+")")).join(", "));
      if(discardedTrash)parts.push(discardedTrash+" "+plural(discardedTrash,"elemento","elementos")+" de la papelera no válidos o de colecciones desconocidas");
      await confirmDialog("Copia restaurada y verificada: "+result.attachmentCount+" "+plural(result.attachmentCount,"archivo","archivos")+". Aviso: se han descartado "+parts.join(" y ")+". El resto de tus datos se ha restaurado con normalidad. Si la copia venía de una versión más nueva, actualiza Mi Todo y restaura de nuevo para recuperarlos.","Resultado de la restauración","Entendido");
    }else toast("Copia restaurada y verificada: "+result.attachmentCount+" "+plural(result.attachmentCount,"archivo","archivos")+"."+(next.partialBackup&&globalThis.MiDiaBackup97?" "+globalThis.MiDiaBackup97.partialRestoreResultText(next.partialBackup,result):""));
  }catch(error){
    console.error("Restauración cifrada:",error);
    toast(error?.message||"No se pudo restaurar la copia. Los datos actuales se mantienen.");
  }
});
document.addEventListener("click",e=>{const prompt=e.target.closest("[data-assistant-prompt]");if(prompt){const input=document.getElementById("assistantInput");if(input)input.value=prompt.dataset.assistantPrompt;const answer=document.getElementById("assistantAnswer");if(answer)answer.textContent=askAssistant(prompt.dataset.assistantPrompt)}});document.addEventListener("submit",e=>{if(e.target&&e.target.id==="assistantForm"){e.preventDefault();const q=document.getElementById("assistantInput").value.trim();document.getElementById("assistantAnswer").textContent=q?askAssistant(q):"Escribe una pregunta o elige una sugerencia."}});
document.addEventListener("click",e=>{const prompt=e.target.closest("[data-advisor-prompt]");if(prompt){const input=document.getElementById("advisorInput");if(input)input.value=prompt.dataset.advisorPrompt;answerAdvisor(prompt.dataset.advisorPrompt)}});
document.addEventListener("submit",e=>{if(e.target&&e.target.id==="advisorForm"){e.preventDefault();answerAdvisor(document.getElementById("advisorInput").value.trim())}});
document.addEventListener("change",e=>{if(e.target&&e.target.id==="advisorVoiceToggle"){data.settings.advisorVoice=e.target.checked;if(!e.target.checked)advisorStopSpeech();save()}if(e.target&&e.target.id==="advisorRate"){const v=Number(e.target.value);if([0.8,1,1.2].includes(v)){data.settings.advisorRate=v;save()}}});
document.addEventListener("change",e=>{if(e.target&&e.target.id==="receiptScanFile"){const f=e.target.files&&e.target.files[0];e.target.value="";if(f)scanReceiptFile(f)}if(e.target&&e.target.id==="billScanFile"){const f=e.target.files&&e.target.files[0];e.target.value="";if(f)scanBillFile(f)}});
document.addEventListener("submit",async e=>{const f=e.target.closest("[data-task-step-add]");if(!f)return;e.preventDefault();const input=f.querySelector('[name="step"]');const text=(input&&input.value||"").trim();if(!text){toast("Escribe el paso primero.");return}const t=records("tasks").find(z=>z.id===f.dataset.taskStepAdd);if(!t){toast("No se encontró la tarea.");return}t.steps=addTaskStep(t,text);if(await save()){render();toast("Paso añadido.")}else{t.steps=removeTaskStep(t,(t.steps||[]).length-1);toast("No se pudo guardar el paso.")}});
async function renderAutoSnapshots(root){
 if(!root)return;
 const limit=globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.autoSnapshotLimitText?globalThis.MiDiaBackup97.autoSnapshotLimitText():"";
 let list=[];
 try{list=await MiDiaStorage.listAutoSnapshots()}catch(error){console.error("Instantáneas:",error);root.innerHTML='<section class="card"><h3>🛟 Instantáneas automáticas internas</h3><p>No se han podido leer las instantáneas: '+esc(error?.message||"error desconocido")+'</p></section>';return}
 const rows=list.length?list.map(snap=>'<div class="snapshot-row"><p><b>'+esc(snap.createdAt&&!Number.isNaN(Date.parse(snap.createdAt))?new Date(snap.createdAt).toLocaleString("es-ES",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"")+'</b> · '+esc(globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.snapshotReasonLabel(snap.reason):snap.reason)+'<br><small class="muted">'+esc(String(snap.attachmentCount||0))+" "+plural(snap.attachmentCount||0,"archivo","archivos")+" · "+esc(globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.snapshotBytesText(snap.approxBytes):"")+(snap.quarantinedCount?" · "+snap.quarantinedCount+" "+plural(snap.quarantinedCount,"dañado","dañados")+""+" "+plural(snap.quarantinedCount,"excluido","excluidos")+"":"")+(snap.embeddedCount===0?" · sin duplicar archivos":"")+'</small></p><div class="toolbar"><button type="button" class="btn secondary" data-action="snapshot-share" data-snapshot-id="'+esc(snap.id)+'">📤 Guardar en Archivos</button><button type="button" class="btn secondary" data-action="snapshot-restore" data-snapshot-id="'+esc(snap.id)+'">Restaurar</button><button type="button" class="btn danger" data-action="snapshot-delete" data-snapshot-id="'+esc(snap.id)+'">Eliminar</button></div></div>').join(""):'<p class="muted">Todavía no hay instantáneas. Se crea una al abrir la app y tras guardar cambios.</p>';
 root.innerHTML='<section class="card"><h3>🛟 Instantáneas automáticas internas</h3><p class="muted">'+esc(limit)+'</p>'+rows+'<div class="toolbar"><button type="button" class="btn" data-action="snapshot-now">Crear instantánea ahora</button></div></section>';
}
/* Punto 4: registra cuándo se compartió/descargó una instantánea
   hacia Archivos. iOS no dice si se eligió Archivos en la hoja de
   compartir, así que se registra la compartición completada y la
   interfaz lo declara; si el guardado de la fecha falla, se avisa. */
async function recordSnapshotShared(){
 const prev={lastSnapshotSharedAt:data.settings.lastSnapshotSharedAt||"",lastFilesCopyAt:data.settings.lastFilesCopyAt||""};
 if(globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.markSnapshotShared)globalThis.MiDiaBackup97.markSnapshotShared(data.settings);
 else{const now=new Date().toISOString();data.settings.lastSnapshotSharedAt=now;data.settings.lastFilesCopyAt=now}
 if(!await save()){data.settings.lastSnapshotSharedAt=prev.lastSnapshotSharedAt;data.settings.lastFilesCopyAt=prev.lastFilesCopyAt;toast("La instantánea se compartió, pero no se pudo guardar la fecha para el aviso de 7 días.")}
}
async function shareAutoSnapshot(id){
 const password=await requestBackupPassword("Guardar instantánea en Archivos","Introduce tu contraseña maestra para cifrar el archivo.","Crear archivo");
 if(password===null){toast("No se ha creado ningún archivo.");return}
  const meta=await MiDiaStorage.getAutoSnapshotAttachmentMetadata(dataKey,id);
  const audiobookIds=meta.audiobookAttachmentIds||[];
  const plan=globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.planPartialBackup?globalThis.MiDiaBackup97.planPartialBackup(meta.items.filter(x=>!x.missing),{audiobookAttachmentIds:audiobookIds}):null;
  if(meta.missingAttachments&&meta.missingAttachments.length&&!(plan&&plan.partial)){if(!(await confirmDialog(meta.missingAttachments.length+" "+plural(meta.missingAttachments.length,"archivo","archivos")+" de esta instantánea "+(meta.missingAttachments.length===1?"ya no está en este dispositivo o está dañado":"ya no están en este dispositivo o están dañados")+" y no entrarán en el archivo. Quedará declarado dentro del propio archivo. ¿Crear el archivo igualmente?","Instantánea parcial declarada","Crear archivo igualmente"))){toast("No se ha creado ningún archivo.");return}}
  if(!(await confirmPartialBackupPlan(plan,"Copia parcial declarada","Crear archivo igualmente")))return;
  const payload=await MiDiaStorage.getAutoSnapshotPayload(dataKey,id,plan?{includedAttachmentIds:plan.includedIds}:{});
  const pack=await MiDiaSecurity.exportAutoSnapshotBackup(password,payload,{partialBackup:plan&&globalThis.MiDiaBackup97?globalThis.MiDiaBackup97.partialBackupDeclaration(plan):null});
  if(payload.excludedAttachments&&payload.excludedAttachments.length)toast("La instantánea se ha preparado, pero "+payload.excludedAttachments.length+" "+plural(payload.excludedAttachments.length,"archivo","archivos")+" "+(payload.excludedAttachments.length===1?"ya no estaba en este dispositivo o estaba dañado":"ya no estaban en este dispositivo o estaban dañados")+" y no han entrado en el archivo.");
 const name="mi-todo-instantanea-"+String(payload.snapshot.createdAt||"").slice(0,10)+".json";
 const file=new File([JSON.stringify(pack)],name,{type:"application/json"});
 if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});await recordSnapshotShared();toast("Instantánea compartida. Si la guardaste en Archivos, el aviso de 7 días empieza a contar desde hoy.");return}catch(error){if(error&&error.name==="AbortError"){toast("Compartir cancelado; no se ha guardado nada.");return}throw error}}
 downloadBackupPack(pack,name);
 await recordSnapshotShared();
 toast("Descarga iniciada: guarda «"+name+"» en Archivos. El aviso de 7 días cuenta desde hoy.");
}
async function restoreAutoSnapshotById(id){
 if(!(await confirmDialog("Se restaurará esta instantánea y sustituirá los datos actuales. Antes se guardará el estado actual como otra instantánea, por si quieres volver. ¿Continuar?","Restaurar instantánea","Restaurar")))return;
 try{await MiDiaStorage.createAutoSnapshot(dataKey,"antes-de-restaurar",{force:true})}catch(error){toast(error?.message||"No se ha podido guardar el estado actual; no se restaura.");return}
 const result=await MiDiaStorage.restoreAutoSnapshot(dataKey,id);
 knownDataVersion=result.version;
 data=mergeLoadedData(await MiDiaStorage.getEncryptedData(dataKey));
 await refreshQuarantine();
 nav();render();
 toast("Instantánea restaurada: "+result.attachmentCount+" "+plural(result.attachmentCount,"archivo","archivos")+""+(result.quarantined&&result.quarantined.length?"; "+result.quarantined.length+" "+plural(result.quarantined.length,"dañado","dañados")+""+" "+plural(result.quarantined.length,"excluido","excluidos")+" y"+" "+plural(result.quarantined.length,"declarado","declarados")+".":".")+(globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.snapshotRestoreResultText&&globalThis.MiDiaBackup97.snapshotRestoreResultText(result)?" "+globalThis.MiDiaBackup97.snapshotRestoreResultText(result):""));
}
let quarantineEntries=[];
async function refreshQuarantine(){try{const list=await MiDiaStorage.getQuarantine();const changed=JSON.stringify(list)!==JSON.stringify(quarantineEntries);quarantineEntries=Array.isArray(list)?list:[];if(changed&&active==="home")render()}catch(error){console.warn("Cuarentena:",error)}}
async function showQuarantine(){
 await refreshQuarantine();
 if(!quarantineEntries.length){toast("No hay registros dañados en cuarentena.");render();return}
 const overlay=document.createElement("div");overlay.className="confirm-dialog";
 const rows=quarantineEntries.map((entry,index)=>'<div class="quarantine-row"><p><b>'+esc(entry.kind==="vault-entry"?"Entrada de la Bóveda":"Archivo adjunto")+'</b> · '+esc(entry.reason||"No se puede descifrar")+'<br><small class="muted">Detectado: '+esc(dateText(String(entry.detectedAt||"").slice(0,10)))+'</small></p><button type="button" class="btn danger" data-quarantine-delete="'+index+'">Eliminar registro dañado</button></div>').join("");
 overlay.innerHTML='<section class="confirm-dialog-card" role="dialog" aria-modal="true"><h2>Registros dañados en cuarentena</h2><p>Estos registros no se pueden descifrar y están apartados para que no bloqueen la app. No se han borrado: puedes eliminarlos aquí si ya no los necesitas. El resto de tus datos no está afectado.</p>'+rows+'<div class="toolbar"><button type="button" class="btn secondary" data-quarantine-close>Cerrar</button></div></section>';
 document.body.appendChild(overlay);
 overlay.addEventListener("click",async e=>{
  if(e.target===overlay||e.target.closest("[data-quarantine-close]")){overlay.remove();return}
  const btn=e.target.closest("[data-quarantine-delete]");if(!btn)return;
  const entry=quarantineEntries[Number(btn.dataset.quarantineDelete)];if(!entry)return;
  if(!(await confirmDialog("Se eliminará definitivamente este registro dañado. No se puede recuperar porque ya no se puede descifrar. El resto de tus datos no se toca.","Eliminar registro dañado","Eliminar")))return;
  try{
   if(entry.kind==="vault-entry")await MiDiaStorage.deletePrivateVaultEntry(entry.id);else await MiDiaStorage.deleteEncryptedAttachment(entry.id);
   toast("Registro dañado eliminado.");
  }catch(error){console.error("Cuarentena:",error);toast(error?.message||"No se pudo eliminar el registro dañado.")}
  overlay.remove();await refreshQuarantine();render();
 });
}
let autoSnapshotScheduler=null;
function initAutoSnapshots(){try{if(autoSnapshotScheduler)autoSnapshotScheduler.cancel();autoSnapshotScheduler=globalThis.MiDiaBackup97&&globalThis.MiDiaBackup97.createAutoSnapshotScheduler?globalThis.MiDiaBackup97.createAutoSnapshotScheduler({create:reason=>MiDiaStorage.createAutoSnapshot(dataKey,reason),onError:error=>toast(error?.message||"No se ha podido crear la instantánea automática interna.")}):null;if(autoSnapshotScheduler)autoSnapshotScheduler.notify("apertura")}catch(error){console.warn("Instantáneas automáticas:",error)}}
async function startApp(){const lifecycle=++appLifecycle;const startCurtain=document.getElementById("privacyCurtain");if(startCurtain)startCurtain.hidden=true;try{const session=await MiDiaSecurity.initialize();if(lifecycle!==appLifecycle){return}dataKey=session.dataKey;{let indexNote=null;try{await MiDiaStorage.migrateEncryptedAttachmentMetadata(dataKey,{onProgress:(done,total)=>{if(total>0&&done<total){if(!indexNote){indexNote=document.createElement("div");indexNote.className="toast show";indexNote.setAttribute("role","status");document.body.appendChild(indexNote)}indexNote.textContent="Preparando tu biblioteca de archivos… "+done+" de "+total}}})}catch(error){console.warn("Indexación de adjuntos:",error)}finally{if(indexNote)indexNote.remove()}}if(globalThis.MiDiaQuiz&&globalThis.MiDiaQuiz.migrateReviewEncryption){globalThis.MiDiaQuiz.migrateReviewEncryption().then(result=>{if(result&&result.warning)toast(result.warning)}).catch(()=>toast("No se pudo cifrar el repaso de oposiciones guardado. Ábrelo en el Quiz para reintentarlo."))}if(lifecycle!==appLifecycle){return}initAutoSnapshots();refreshQuarantine();appLocked=false;lastActivity=Date.now();hiddenAt=0;const loaded=session.data||{};data=mergeLoadedData(loaded);try{const meta=await MiDiaStorage.getDataMeta();if(meta){knownDataVersion=meta.version;const fresh=await MiDiaStorage.getEncryptedData(dataKey);if(fresh&&JSON.stringify(fresh)!==JSON.stringify(loaded))data=mergeLoadedData(fresh)}}catch(error){console.warn("Versión de datos:",error)};if(!data.settings.seenBuild&&!isExistingInstall()){data.settings.seenBuild=APP_BUILD;save()}applyStyleSettings();applyAccent();setupStyle157();pickSessionQuote();nav();render();purgeExpiredTrash158().then(n=>{if(n&&active==="trash")render()}).catch(error=>toast("No se pudo revisar la papelera caducada: "+(error&&error.message||"error desconocido")+"."));setWelcomeTone();updateLocalStatus();checkAppUpdate();maybeAutoRefreshNews();if(globalThis.MiDiaScheduling){try{const gen=globalThis.MiDiaScheduling.generateRecurringTasks(records("tasks"),today());if(gen.created.length){data.tasks=gen.tasks;await save();render();toast("Se han creado "+gen.created.length+" "+plural(gen.created.length,"tarea repetida","tareas repetidas")+".")}}catch(error){console.warn("Tareas repetidas:",error)}}checkReminders();checkMedicineReminders();const privacyCurtain=document.getElementById("privacyCurtain");if(privacyCurtain)privacyCurtain.hidden=true;if(session.migrated)toast("Datos protegidos y migración verificada.");if(session.envelopeMigrationError&&globalThis.MiDiaReminders&&globalThis.MiDiaReminders.envelopeMigrationNotice)toast(globalThis.MiDiaReminders.envelopeMigrationNotice(session.envelopeMigrationError).toast)}catch(error){if(lifecycle!==appLifecycle)return;MiDiaSecurity.lock();dataKey=null;data=defaults();appLocked=true;if(autoSnapshotScheduler)autoSnapshotScheduler.cancel();clearPrivateViews();console.error("Inicio seguro:",error);const view=document.getElementById("view");const privacyCurtain=document.getElementById("privacyCurtain");if(privacyCurtain)privacyCurtain.hidden=true;if(view)view.innerHTML="<section class=\"card\"><h2>No se pudo iniciar Mi Todo</h2><p>"+esc(error?.message||"Comprueba el almacenamiento del navegador y vuelve a intentarlo.")+"</p></section>"}}startApp();
/* --- Actualización de la app · 2026-12-09 ---
   La PWA instalada puede quedarse en una versión vieja si iOS reanuda el
   proceso suspendido sin navegar: el service worker no se revisa y los
   botones nuevos parecen no hacer nada. Por eso la app compara su versión
   con preview-release.txt, avisa con un cartel y permite actualizar. */
function updateBannerHtml(){return '<section class="card expiry-alert"><div class="section-head"><div><h3>Hay una versión nueva ('+esc(updateAvailableBuild||"")+')</h3><p>Estás en la '+esc(APP_BUILD)+'. Para usar las últimas mejoras, actualiza la app.</p></div></div><div class="toolbar"><button class="btn primary" data-action="apply-update">Actualizar ahora</button><button class="btn secondary" data-action="dismiss-update">Ahora no</button></div></section>'}
async function checkAppUpdate(manual=false){
 try{
  const res=await fetch("./preview-release.txt",{cache:"no-store"});
  if(!res.ok)throw new Error("HTTP "+res.status);
  const text=await res.text();
  const m=text.match(/Build:\s*(\S+)/);
  const latest=m?m[1]:null;
  if(latest&&latest!==APP_BUILD){
   const changed=!updateAvailableBuild;
   updateAvailableBuild=latest;
   if(changed&&(active==="home"||active==="settings")&&!hasUnsavedFormChanges())render();
   else if(changed)toast("Hay una versión nueva ("+latest+"). Ve a Inicio para actualizarla.");
   return latest;
  }
  updateAvailableBuild=null;
  if(manual)toast("Ya tienes la última versión ("+APP_BUILD+").");
  return null;
 }catch(error){
  if(manual)toast("No se pudo comprobar la versión. Comprueba la conexión.");
  return null;
 }
}
if("serviceWorker" in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",()=>{navigator.serviceWorker.register("./sw.js").then(reg=>{try{if(reg&&reg.update)reg.update().catch(()=>{})}catch(e){}}).catch(()=>{toast("No se pudo activar el modo sin conexión. La app seguirá funcionando con conexión.");});});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){checkAppUpdate();maybeAutoRefreshNews()}});
})();