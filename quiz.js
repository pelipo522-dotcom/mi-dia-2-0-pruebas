/* Mi Día 2.0 — Quiz de preguntas (cultura general).
   Partidas de 10 preguntas originales escritas para esta app, en
   español, con 4 opciones y exactamente una correcta. Hay categorías,
   puntuación con bonus por racha y resultado final.
   Privacidad (LOPD): todo es local. La mejor puntuación se guarda, si el
   coordinador lo conecta, en la colección cifrada de la app mediante las
   deps onBestScore/bestScore (como onMediaItems en media.js); si no se
   pasa ese callback, se guarda en localStorage con la clave
   "mi-dia-quiz-best" de este dispositivo. Nada se envía a ningún
   servidor: el módulo no hace ninguna petición de red y funciona sin
   conexión. No usa diálogos nativos del navegador. */
(function () {
"use strict";

var VERSION = 1;

var CATEGORIES = ["Historia", "Ciencia", "Geografía", "Arte", "Deportes", "Música"];
var QUESTIONS_PER_GAME = 10;
var BEST_KEY = "mi-dia-quiz-best";

/* Preguntas originales de cultura general, escritas para Mi Día 2.0.
   `answer` es el índice (0-3) de la opción correcta. */
var QUESTIONS = [
  /* Historia */
  { id: "h1", category: "Historia", q: "¿En qué año llegó Cristóbal Colón por primera vez a América?", options: ["1488", "1492", "1502", "1519"], answer: 1 },
  { id: "h2", category: "Historia", q: "¿Qué civilización construyó las pirámides de Guiza?", options: ["Los romanos", "Los griegos", "Los egipcios", "Los persas"], answer: 2 },
  { id: "h3", category: "Historia", q: "¿Qué emperador romano ordenó construir el Coliseo?", options: ["Nerón", "Augusto", "Trajano", "Vespasiano"], answer: 3 },
  { id: "h4", category: "Historia", q: "¿En qué siglo estalló la Revolución francesa?", options: ["Siglo XVI", "Siglo XVII", "Siglo XVIII", "Siglo XIX"], answer: 2 },
  { id: "h5", category: "Historia", q: "¿Qué país fue el primero del mundo en conceder el voto a las mujeres?", options: ["Francia", "Estados Unidos", "Reino Unido", "Nueva Zelanda"], answer: 3 },
  { id: "h6", category: "Historia", q: "¿Qué navegante completó la primera vuelta al mundo tras la muerte de Magallanes?", options: ["Juan Sebastián Elcano", "Vasco da Gama", "Hernán Cortés", "Fernando de Magallanes"], answer: 0 },
  { id: "h7", category: "Historia", q: "¿En qué año se aprobó la Constitución española que sigue vigente hoy?", options: ["1931", "1978", "1982", "1975"], answer: 1 },
  { id: "h8", category: "Historia", q: "¿Qué antigua ciudad quedó sepultada por la erupción del Vesubio en el año 79?", options: ["Atenas", "Pompeya", "Cartago", "Troya"], answer: 1 },
  /* Ciencia */
  { id: "c1", category: "Ciencia", q: "¿Cuál es el símbolo químico del oro?", options: ["Ag", "Fe", "Au", "Or"], answer: 2 },
  { id: "c2", category: "Ciencia", q: "¿Qué planeta es conocido como el planeta rojo?", options: ["Venus", "Júpiter", "Saturno", "Marte"], answer: 3 },
  { id: "c3", category: "Ciencia", q: "¿Cuántos huesos tiene el cuerpo humano adulto?", options: ["106", "206", "306", "156"], answer: 1 },
  { id: "c4", category: "Ciencia", q: "¿Qué órgano del cuerpo humano produce la insulina?", options: ["El hígado", "El páncreas", "El riñón", "El bazo"], answer: 1 },
  { id: "c5", category: "Ciencia", q: "¿Cuál es, aproximadamente, la velocidad de la luz en el vacío?", options: ["150.000 km/s", "300.000 km/s", "30.000 km/s", "3.000.000 km/s"], answer: 1 },
  { id: "c6", category: "Ciencia", q: "¿Qué gas toman las plantas del aire para hacer la fotosíntesis?", options: ["Oxígeno", "Nitrógeno", "Dióxido de carbono", "Hidrógeno"], answer: 2 },
  { id: "c7", category: "Ciencia", q: "¿Cuál es el animal terrestre más rápido del mundo?", options: ["El león", "El caballo", "El guepardo", "La gacela"], answer: 2 },
  { id: "c8", category: "Ciencia", q: "¿Qué científico propuso la teoría de la relatividad?", options: ["Isaac Newton", "Albert Einstein", "Galileo Galilei", "Niels Bohr"], answer: 1 },
  /* Geografía */
  { id: "g1", category: "Geografía", q: "¿Cuál es el río más caudaloso del mundo?", options: ["El Nilo", "El Amazonas", "El Danubio", "El Misisipi"], answer: 1 },
  { id: "g2", category: "Geografía", q: "¿Cuál es la capital de Australia?", options: ["Sídney", "Melbourne", "Canberra", "Perth"], answer: 2 },
  { id: "g3", category: "Geografía", q: "¿Qué desierto es el más grande del mundo sin contar las zonas polares?", options: ["El Gobi", "El Sáhara", "El Kalahari", "El de Atacama"], answer: 1 },
  { id: "g4", category: "Geografía", q: "¿En qué continente se encuentra el monte Kilimanjaro?", options: ["Asia", "Oceanía", "América", "África"], answer: 3 },
  { id: "g5", category: "Geografía", q: "¿Cuál es el país más grande del mundo por superficie?", options: ["China", "Canadá", "Rusia", "Estados Unidos"], answer: 2 },
  { id: "g6", category: "Geografía", q: "¿Qué océano baña las costas de California?", options: ["El Atlántico", "El Índico", "El Pacífico", "El Ártico"], answer: 2 },
  { id: "g7", category: "Geografía", q: "¿Cuál es la capital de Canadá?", options: ["Toronto", "Vancouver", "Montreal", "Ottawa"], answer: 3 },
  { id: "g8", category: "Geografía", q: "¿Qué cordillera se considera la frontera natural entre Europa y Asia?", options: ["Los Alpes", "Los Pirineos", "Los Urales", "Los Cárpatos"], answer: 2 },
  /* Arte */
  { id: "a1", category: "Arte", q: "¿Quién pintó «La Mona Lisa»?", options: ["Rafael", "Leonardo da Vinci", "Miguel Ángel", "Rembrandt"], answer: 1 },
  { id: "a2", category: "Arte", q: "¿Quién escribió «Don Quijote de la Mancha»?", options: ["Miguel de Cervantes", "Lope de Vega", "Quevedo", "Góngora"], answer: 0 },
  { id: "a3", category: "Arte", q: "¿Quién pintó «La noche estrellada»?", options: ["Claude Monet", "Pablo Picasso", "Vincent van Gogh", "Salvador Dalí"], answer: 2 },
  { id: "a4", category: "Arte", q: "¿Qué arquitecto diseñó la Sagrada Familia de Barcelona?", options: ["Antoni Gaudí", "Santiago Calatrava", "Frank Gehry", "Le Corbusier"], answer: 0 },
  { id: "a5", category: "Arte", q: "¿Quién esculpió el David de mármol que se conserva en Florencia?", options: ["Donatello", "Bernini", "Rodin", "Miguel Ángel"], answer: 3 },
  { id: "a6", category: "Arte", q: "¿Qué pintor español es famoso por «Las Meninas»?", options: ["Francisco de Goya", "Diego Velázquez", "Joaquín Sorolla", "El Greco"], answer: 1 },
  { id: "a7", category: "Arte", q: "¿En qué ciudad se encuentra el museo del Louvre?", options: ["Londres", "Madrid", "París", "Roma"], answer: 2 },
  { id: "a8", category: "Arte", q: "¿Quién escribió «Cien años de soledad»?", options: ["Julio Cortázar", "Gabriel García Márquez", "Mario Vargas Llosa", "Jorge Luis Borges"], answer: 1 },
  /* Deportes */
  { id: "d1", category: "Deportes", q: "¿Cada cuántos años se celebran los Juegos Olímpicos de verano?", options: ["Cada 2 años", "Cada 3 años", "Cada 4 años", "Cada 5 años"], answer: 2 },
  { id: "d2", category: "Deportes", q: "¿En qué deporte se golpea un volante con una raqueta por encima de una red?", options: ["Tenis", "Squash", "Bádminton", "Pádel"], answer: 2 },
  { id: "d3", category: "Deportes", q: "¿Cuántos jugadores de un equipo de fútbol hay sobre el campo durante el partido?", options: ["9", "10", "11", "12"], answer: 2 },
  { id: "d4", category: "Deportes", q: "¿En qué país se creó el judo?", options: ["China", "Corea", "Japón", "Tailandia"], answer: 2 },
  { id: "d5", category: "Deportes", q: "¿Cuántos puntos vale un triple en baloncesto?", options: ["1", "2", "3", "4"], answer: 2 },
  { id: "d6", category: "Deportes", q: "¿Sobre qué superficie se juega el torneo de tenis de Wimbledon?", options: ["Tierra batida", "Hierba", "Pista dura", "Moqueta"], answer: 1 },
  { id: "d7", category: "Deportes", q: "¿Qué deporte practica quien sube por una pared agarrándose a presas de colores?", options: ["Alpinismo", "Escalada", "Parkour", "Senderismo"], answer: 1 },
  { id: "d8", category: "Deportes", q: "¿Qué carrera ciclista de tres semanas termina cada año en París?", options: ["La Vuelta a España", "El Giro de Italia", "El Tour de Francia", "La París-Roubaix"], answer: 2 },
  /* Música */
  { id: "m1", category: "Música", q: "¿Qué instrumento musical tiene 88 teclas?", options: ["El órgano", "El piano", "El clavecín", "El acordeón"], answer: 1 },
  { id: "m2", category: "Música", q: "¿Quién compuso la «Novena sinfonía»?", options: ["Johann Sebastian Bach", "Wolfgang Amadeus Mozart", "Ludwig van Beethoven", "Franz Schubert"], answer: 2 },
  { id: "m3", category: "Música", q: "¿Qué cantante es conocido como «el Rey del Pop»?", options: ["Elvis Presley", "Freddie Mercury", "Michael Jackson", "Prince"], answer: 2 },
  { id: "m4", category: "Música", q: "¿Cuántos músicos forman un cuarteto de cuerda?", options: ["Tres", "Cuatro", "Cinco", "Seis"], answer: 1 },
  { id: "m5", category: "Música", q: "¿Qué género musical nació en Nueva Orleans a principios del siglo XX?", options: ["El rock", "El jazz", "El blues", "El reggae"], answer: 1 },
  { id: "m6", category: "Música", q: "¿A qué familia de instrumentos pertenece la trompeta?", options: ["Cuerda", "Percusión", "Viento madera", "Viento metal"], answer: 3 },
  { id: "m7", category: "Música", q: "¿Quién compuso «Las cuatro estaciones»?", options: ["Antonio Vivaldi", "Georg Friedrich Händel", "Joseph Haydn", "Antonio Salieri"], answer: 0 },
  { id: "m8", category: "Música", q: "¿Qué grupo británico publicó el álbum «Abbey Road»?", options: ["The Rolling Stones", "The Beatles", "Queen", "Pink Floyd"], answer: 1 }
];

/* ---------- Funciones puras ---------- */

function shuffleCopy(list, rng) {
  var random = typeof rng === "function" ? rng : Math.random;
  var out = list.slice();
  for (var i = out.length - 1; i > 0; i--) {
    var j = Math.floor(random() * (i + 1));
    var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}

/* Elige n preguntas al azar sin repetir ninguna dentro de la partida.
   Con `category` (una de CATEGORIES) solo salen preguntas de esa
   categoría; con "Todas" o sin categoría, de todas. Si hay menos
   preguntas disponibles que n, devuelve todas las que hay. */
function pickQuestions(n, category, rng) {
  var count = Number(n);
  if (!Number.isFinite(count) || count < 1) count = QUESTIONS_PER_GAME;
  var pool = QUESTIONS;
  if (category && category !== "Todas") {
    pool = QUESTIONS.filter(function (q) { return q.category === category; });
  }
  return shuffleCopy(pool, rng).slice(0, Math.min(count, pool.length));
}

/* Mezcla el orden de las opciones de una pregunta y recalcula cuál es
   la correcta. Devuelve una copia: la pregunta original no cambia. */
function shuffleOptions(question, rng) {
  var order = shuffleCopy([0, 1, 2, 3], rng);
  return {
    id: question.id,
    category: question.category,
    q: question.q,
    options: order.map(function (i) { return question.options[i]; }),
    answer: order.indexOf(question.answer)
  };
}

/* Puntúa una respuesta. `streak` es la racha de aciertos seguidos que
   trae el jugador antes de esta pregunta. Acierto: 10 puntos + 2 por
   cada acierto de la racha (máximo +10) y la racha sube en 1. Fallo:
   0 puntos y la racha se reinicia. */
function scoreAnswer(question, chosenIndex, streak) {
  var current = Number.isFinite(streak) && streak > 0 ? Math.floor(streak) : 0;
  if (!question || Number(chosenIndex) !== question.answer) {
    return { correct: false, points: 0, streak: 0 };
  }
  var bonus = Math.min(current, 5) * 2;
  return { correct: true, points: 10 + bonus, streak: current + 1 };
}

/* Mensaje del resultado final según los aciertos. */
function resultMessage(correct, total) {
  var t = Number(total) || 0;
  var c = Number(correct) || 0;
  if (t <= 0) return "Juega una partida para poner a prueba lo que sabes.";
  if (c === t) return "¡Puntuación perfecta! Eres una enciclopedia andante.";
  if (c >= t * 0.8) return "¡Impresionante! Casi lo sabes todo.";
  if (c >= t * 0.6) return "¡Muy bien! Buen nivel de cultura general.";
  if (c >= t * 0.4) return "Nada mal. Con un poco más de práctica, lo bordas.";
  return "Buen intento. Cada partida se aprende algo nuevo.";
}

/* Una puntuación de quiz es mejor que otra si tiene más puntos y, a
   igualdad de puntos, más aciertos. Sin puntuación previa, la primera
   siempre es mejor. */
function isBetterQuizScore(candidate, best) {
  if (!candidate || !Number.isFinite(candidate.points) || !Number.isFinite(candidate.correct)) return false;
  if (!best) return true;
  if (!Number.isFinite(best.points) || !Number.isFinite(best.correct)) return true;
  if (candidate.points !== best.points) return candidate.points > best.points;
  return candidate.correct > best.correct;
}

function loadBestScore(storage) {
  try {
    if (!storage || typeof storage.getItem !== "function") return null;
    var raw = storage.getItem(BEST_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (!parsed || !Number.isFinite(parsed.points) || !Number.isFinite(parsed.correct)) return null;
    return { points: parsed.points, correct: parsed.correct, date: parsed.date || "" };
  } catch (e) {
    return null;
  }
}

function saveBestScore(storage, score) {
  try {
    if (!storage || typeof storage.setItem !== "function") return false;
    if (!score || !Number.isFinite(score.points) || !Number.isFinite(score.correct)) return false;
    storage.setItem(BEST_KEY, JSON.stringify({ points: score.points, correct: score.correct, date: score.date || "" }));
    return true;
  } catch (e) {
    return false;
  }
}

function todayIso() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
var state = {
  category: "Todas",
  questions: [],
  index: 0,
  score: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
  answered: false,
  chosen: -1,
  finished: false,
  best: null
};

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) {
  if (api.toast) { try { api.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ } }
}

function persistBest(score) {
  state.best = score;
  if (api.onBestScore) {
    try {
      var r = api.onBestScore({ points: score.points, correct: score.correct, date: score.date || "" });
      if (r && typeof r.catch === "function") r.catch(function () { /* guardar es opcional; no bloquea el juego */ });
    } catch (e) { /* guardar es opcional; no bloquea el juego */ }
    return;
  }
  try {
    if (typeof localStorage !== "undefined") saveBestScore(localStorage, score);
  } catch (e) { /* sin almacenamiento local, la puntuación solo vive en la sesión */ }
}

function startGame() {
  var picked = pickQuestions(QUESTIONS_PER_GAME, state.category);
  state.questions = picked.map(function (q) { return shuffleOptions(q); });
  state.index = 0;
  state.score = 0;
  state.correct = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.answered = false;
  state.chosen = -1;
  state.finished = false;
}

function bestText() {
  if (!state.best) return "Sin partidas todavía";
  return state.best.points + " puntos · " + state.best.correct + " aciertos";
}

function categoryOptions(selected) {
  return ["Todas"].concat(CATEGORIES).map(function (c) {
    return "<option value=\"" + esc(c) + "\"" + (c === selected ? " selected" : "") + ">" + esc(c) + "</option>";
  }).join("");
}

function render() {
  if (!rootEl) return;
  var html = "";
  html += "<div class=\"section-head\"><div><h2>❓ Quiz</h2><p>Pon a prueba tu cultura general en partidas de 10 preguntas</p></div></div>";
  html += "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">⭐</span><small>Puntos</small><strong>" + state.score + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">✅</span><small>Aciertos</small><strong>" + state.correct + " / " + (state.questions.length || QUESTIONS_PER_GAME) + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">🔥</span><small>Racha</small><strong>" + state.streak + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">🏆</span><small>Mejor puntuación</small><strong style=\"font-size:15px\">" + esc(bestText()) + "</strong></div>" +
    "</div>";

  /* Pantalla inicial o de resultado: selector de categoría y empezar. */
  if (!state.questions.length || state.finished) {
    if (state.finished) {
      var total = state.questions.length;
      html += "<section class=\"card\"><h3>🎉 Resultado final</h3>" +
        "<p>" + esc(resultMessage(state.correct, total)) + "</p>" +
        "<div class=\"stats-grid\" style=\"margin-top:12px\">" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">⭐</span><small>Puntos</small><strong>" + state.score + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">✅</span><small>Aciertos</small><strong>" + state.correct + " de " + total + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">🔥</span><small>Mejor racha</small><strong>" + state.bestStreak + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">🏆</span><small>Mejor puntuación</small><strong style=\"font-size:15px\">" + esc(bestText()) + "</strong></div>" +
        "</div></section>";
    }
    html += "<section class=\"card\"><h3>🎲 Nueva partida</h3>" +
      "<p class=\"muted\">10 preguntas con 4 opciones cada una. Acertar vale 10 puntos, y cada acierto seguido suma 2 puntos extra de racha (hasta +10).</p>" +
      "<div class=\"form-grid\"><div class=\"field\"><label for=\"quizCategory\">Categoría</label>" +
      "<select id=\"quizCategory\">" + categoryOptions(state.category) + "</select></div></div>" +
      "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-quiz-action=\"start\">Empezar partida</button></div>" +
      "</section>";
    html += "<section class=\"card\"><h3>Privacidad</h3>" +
      "<p class=\"muted\">El juego es solo tuyo y no sale de este dispositivo: la mejor puntuación se guarda cifrada con el resto de tus datos (o en este dispositivo si la app aún no la conecta). Nada se envía a ningún servidor.</p></section>";
    rootEl.innerHTML = html;
    return;
  }

  /* Pregunta en curso. */
  var q = state.questions[state.index];
  var progress = Math.round(((state.index) / state.questions.length) * 100);
  html += "<section class=\"card\"><h3>Pregunta " + (state.index + 1) + " de " + state.questions.length + " · " + esc(q.category) + "</h3>" +
    "<div class=\"progress\" style=\"margin-bottom:14px\"><span style=\"width:" + progress + "%\"></span></div>" +
    "<p style=\"font-size:16px;line-height:1.5\"><b>" + esc(q.q) + "</b></p>" +
    "<div class=\"list\">";
  q.options.forEach(function (opt, i) {
    var cls = "btn secondary";
    var style = "text-align:left;justify-content:flex-start;width:100%;padding:13px 16px;font-size:13px;";
    var mark = "";
    if (state.answered) {
      if (i === q.answer) { style += "background:#dcead9;color:#2f5233;border:1px solid #9dbf9a;"; mark = " ✓"; }
      else if (i === state.chosen) { style += "background:#f6dcd8;color:#7a2e22;border:1px solid #d9a49b;"; mark = " ✗"; }
      else { style += "opacity:0.55;"; }
    }
    html += "<button type=\"button\" class=\"" + cls + "\" data-quiz-option=\"" + i + "\" style=\"" + style + "\"" +
      (state.answered ? " disabled" : "") + ">" + esc(opt) + mark + "</button>";
  });
  html += "</div>";
  if (state.answered) {
    var last = state.index === state.questions.length - 1;
    html += "<p class=\"muted\" style=\"margin-top:12px\">" +
      (state.chosen === q.answer
        ? "¡Correcto! " + (state.streak > 1 ? "Llevas una racha de " + state.streak + " aciertos seguidos. 🔥" : "Buen comienzo.")
        : "La respuesta correcta era: «" + esc(q.options[q.answer]) + "».") +
      "</p>" +
      "<div class=\"toolbar\" style=\"margin-top:12px\"><button type=\"button\" class=\"btn primary\" data-quiz-action=\"" + (last ? "finish" : "next") + "\">" +
      (last ? "Ver resultado" : "Siguiente pregunta") + "</button></div>";
  }
  html += "</section>";
  rootEl.innerHTML = html;
}

/* ---------- Acciones ---------- */
function answer(chosen) {
  if (state.finished || state.answered || !state.questions.length) return;
  var q = state.questions[state.index];
  if (!q || chosen < 0 || chosen >= q.options.length) return;
  var result = scoreAnswer(q, chosen, state.streak);
  state.chosen = chosen;
  state.answered = true;
  state.streak = result.streak;
  state.score += result.points;
  if (result.correct) {
    state.correct++;
    if (result.streak > state.bestStreak) state.bestStreak = result.streak;
  }
  render();
}

function next() {
  if (!state.answered) return;
  state.index++;
  state.answered = false;
  state.chosen = -1;
  render();
}

function finish() {
  if (!state.answered) return;
  state.finished = true;
  var score = { points: state.score, correct: state.correct, date: todayIso() };
  if (isBetterQuizScore(score, state.best)) {
    persistBest(score);
    toast("¡Nueva mejor puntuación en el Quiz: " + score.points + " puntos con " + score.correct + " aciertos!");
  }
  render();
}

/* ---------- Eventos ---------- */
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-quiz-option],[data-quiz-action]") : null;
  if (!t) return;
  var option = t.getAttribute("data-quiz-option");
  if (option !== null && option !== undefined && option !== "") { answer(Number(option)); return; }
  var action = t.getAttribute("data-quiz-action");
  if (action === "start") { startGame(); render(); }
  else if (action === "next") { next(); }
  else if (action === "finish") { finish(); }
}

function onChange(e) {
  var t = e.target;
  if (!t || t.id !== "quizCategory") return;
  if (t.value !== "Todas" && CATEGORIES.indexOf(t.value) < 0) return;
  state.category = t.value;
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("quiz-root");
  state.category = "Todas";
  state.questions = [];
  state.index = 0;
  state.score = 0;
  state.correct = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.answered = false;
  state.chosen = -1;
  state.finished = false;
  state.best = null;
  if (api.bestScore && Number.isFinite(api.bestScore.points) && Number.isFinite(api.bestScore.correct)) {
    state.best = { points: api.bestScore.points, correct: api.bestScore.correct, date: api.bestScore.date || "" };
  } else {
    try {
      if (typeof localStorage !== "undefined") state.best = loadBestScore(localStorage);
    } catch (e) { state.best = null; }
  }
  if (!rootEl._quizBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("change", onChange);
    rootEl._quizBound = true;
  }
  render();
}

window.MiDiaQuiz = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  pickQuestions: pickQuestions,
  shuffleOptions: shuffleOptions,
  scoreAnswer: scoreAnswer,
  resultMessage: resultMessage,
  isBetterQuizScore: isBetterQuizScore,
  loadBestScore: loadBestScore,
  saveBestScore: saveBestScore,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { CATEGORIES: CATEGORIES, QUESTIONS: QUESTIONS, QUESTIONS_PER_GAME: QUESTIONS_PER_GAME, BEST_KEY: BEST_KEY }
});

})();
