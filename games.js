/* Mi Todo — Módulo Juegos.
   Menú con Memoria, Sudoku, Quiz y «A suertes» (módulos propios que se
   montan una vez en su contenedor) y cinco minijuegos nuevos que viven
   en este mismo archivo: «Palabra oculta», «Ahorcado», «Cálculo
   rápido», «Simón dice» y «Tres en raya». Cambiar de pestaña no
   reinicia la partida en curso, y salir del apartado y volver tampoco:
   el estado se conserva en memoria mientras la app siga abierta.
   Todo local y sin conexión (LOPD): el diccionario y las palabras van
   dentro del archivo, no hay peticiones de red y las mejores
   puntuaciones se guardan solo en este dispositivo (localStorage,
   clave "mi-dia-games-best-v1"). «Palabra oculta» tiene modo diario
   (punto 8): la palabra del día se deriva de la fecha local sin
   servidor, hay una sola partida diaria guardada en este dispositivo
   (clave "mi-dia-palabra-diaria-v1") y al terminar se puede compartir
   la rejilla de colores sin revelar la palabra; el modo libre sigue
   como antes. Sin diálogos nativos del navegador:
   las confirmaciones de reinicio usan deps.confirm, el diálogo propio
   de la app. Objetivos táctiles de al menos 44 px y teclados en
   pantalla para no abrir el teclado del iPhone ni provocar zoom. */
(function () {
"use strict";
var VERSION = 2;
var TABS = [
  { id: "menu", label: "🎮 Menú" },
  { id: "palabra", label: "🔤 Palabra" },
  { id: "ahorcado", label: "🪢 Ahorcado" },
  { id: "calculo", label: "🧮 Cálculo" },
  { id: "simon", label: "🎨 Simón" },
  { id: "tres", label: "⭕ Tres en raya" },
  { id: "memory", label: "🧠 Memoria" },
  { id: "sudoku", label: "🔢 Sudoku" },
  { id: "quiz", label: "❓ Quiz" },
  { id: "decide", label: "🎲 A suertes" }
];
var PANES = {
  menu: "#gameMenuRoot", palabra: "#gamePalabraRoot", ahorcado: "#gameAhorcadoRoot",
  calculo: "#gameCalculoRoot", simon: "#gameSimonRoot", tres: "#gameTresRoot",
  memory: "#gameMemoryRoot", sudoku: "#gameSudokuRoot", quiz: "#gameQuizRoot",
  decide: "#gameDecideRoot"
};
var MENU_CARDS = [
  { id: "palabra", icon: "🔤", name: "Palabra oculta", desc: "Palabra del día y modo libre: 5 letras en 6 intentos" },
  { id: "ahorcado", icon: "🪢", name: "Ahorcado", desc: "Letra a letra, con categorías y mucha lengua" },
  { id: "calculo", icon: "🧮", name: "Cálculo rápido", desc: "Operaciones contrarreloj durante 60 segundos" },
  { id: "simon", icon: "🎨", name: "Simón dice", desc: "Repite la secuencia de colores y símbolos" },
  { id: "tres", icon: "⭕", name: "Tres en raya", desc: "Contra la app, con tres dificultades" },
  { id: "memory", icon: "🧠", name: "Memoria", desc: "Encuentra todas las parejas de cartas" },
  { id: "sudoku", icon: "🔢", name: "Sudoku", desc: "El clásico de números, con niveles" },
  { id: "quiz", icon: "❓", name: "Quiz", desc: "Preguntas de cultura general y oposiciones" },
  { id: "decide", icon: "🎲", name: "A suertes", desc: "Dados, cara o cruz y decisiones al azar" }
];
var BEST_KEY = "mi-dia-games-best-v1";
var api = {};
var rootEl = null;
var paneEls = {};
var activeTab = "menu";

/* ---------- Utilidades puras ---------- */
function rngInt(rng, min, max) {
  var random = typeof rng === "function" ? rng : Math.random;
  return min + Math.floor(random() * (max - min + 1));
}
function pick(list, rng) {
  return list[rngInt(rng, 0, list.length - 1)];
}
function shuffled(list, rng) {
  var random = typeof rng === "function" ? rng : Math.random;
  var out = list.slice();
  for (var i = out.length - 1; i > 0; i--) {
    var j = Math.floor(random() * (i + 1));
    var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}
/* Mayúsculas y sin tildes ni diéresis, pero conservando la Ñ, que en
   español es una letra distinta de la N. */
function normalizeWord(word) {
  return String(word == null ? "" : word).toUpperCase()
    .replace(/[ÁÀÂÄ]/g, "A").replace(/[ÉÈÊË]/g, "E")
    .replace(/[ÍÌÎÏ]/g, "I").replace(/[ÓÒÔÖ]/g, "O")
    .replace(/[ÚÙÛÜ]/g, "U").replace(/Ç/g, "C")
    .replace(/[^A-ZÑ]/g, "");
}

/* ---------- Palabra oculta: diccionario local ----------
   Soluciones: palabras comunes de 5 letras (sin tilde al jugar).
   Intentos válidos: las soluciones más una lista extra de plurales,
   formas verbales y palabras menos frecuentes. Si un intento no está
   en el diccionario local no cuenta como intento y se avisa en
   pantalla, para que nadie pierda una jugada por eso. */
var WORD_SOLUTIONS = (
  "ABETO ABRIL ACERO ACTOR ADIOS AGUJA AHORA AJENO ALADO ALAMO ALBUM ALDEA ALETA ALFIL ALGAS ALIAS ALTAR AMIGA AMIGO ANCHO ANDAR ANGEL ANIMO ANTES ANUAL APODO APOYO ARADO ARBOL ARENA AROMA ARROZ ASADO ASILO ASTRO ATICO ATLAS ATRAS AUDIO AUNAR AUTOR AVENA AVION AZADA AZOTE " +
  "BAHIA BAJAR BALON BANCO BANDA BARBA BARCO BARRA BARRO BASTO BATIR BEBER BELLO BICHO BIELA BINGO BLUSA BOCAL BOLSA BOLSO BOMBA BORDE BORRA BOTAS BOTON BRAVO BRAZO BREVE BRISA BROMA BRUJA BRUJO BUENO BURLA BURRO BUSCA " +
  "CABAL CABER CABRA CACAO CAIDA CAJON CALDO CALLE CALMA CALOR CALVO CAMPO CANAL CANAS CANOA CANTO CAÑON CAPAZ CARAS CARGO CARNE CARPA CARRO CARTA CASAS CASCO CASTA CATAR CAUCE CAUSA CAVAR CEBRA CEDER CEJAS CELDA CENAR CERCA CERDO CERRO CESTA CETRO CHAPA CHICO CHILE CHINA CHINO CHOZA CIEGO CIELO CIFRA CINCO CINTA CIRCO CISNE CITAR CIVIL CLARO CLASE CLAVO CLIMA COBRE COCER COCHE COFRE COGER COJIN COLAR COLES COLOR COMER COMICO CONDE COPAS COPIA CORAL CORRO CORTE CORTO COSAS COSER COSTA COSTO CREDO CREMA CRETA CRIAR CUEVA CULPA CULTO CUOTA CURAR CURSO CURVA CUTIS " +
  "DADOS DANZA DARDO DATIL DATOS DEBER DEBIL DECIR DEDAL DEDOS DEJAR DELTA DEMAS DENSO DESDE DESEO DETRAS DEUDA DIANA DICHO DIGNO DIOSA DISCO DOBLE DOLOR DONAR DONDE DORSO DOSEL DOTAR DRAMA DROGA DUCHA DUDAR DUELO DUEÑO DUETO DULCE DUQUE DURAR " +
  "EBANO ECHAR ELITE ENANO ENERO ENTRE EPOCA ERIZO ERROR ESTAR ESTIO ESTOFA ESTOLA ESTOPA ETAPA ETICA ETNIA EUROS EXITO EXTRA " +
  "FACHA FACIL FAENA FAGOT FALDA FALLO FALSA FALSO FALTA FANGO FARDO FAROL FARSA FATAL FAVOR FECHA FELIZ FELPA FEMUR FERIA FEROZ FICHA FIDEO FIERA FIERO FIJAR FINAL FINCA FINES FIRMA FIRME FLACO FLOJO FLORA FLOTA FLUIR FLUJO FOBIA FOGON FOLIO FONDA FONDO FOQUE FORMA FORRO FOSCO FOSIL FOTON FRASE FREIR FRENO FRESA FRISA FRISO FRITO FRUTA FRUTO FUEGO FUERA FUERO FUGAR FUGAZ FUMAR FUNDA FURIA FUROR FUSIL FUSTA FUSTE FUTIL " +
  "GAFAS GALAN GALGO GALLO GALON GAMBA GANAR GANAS GANGA GANSO GARRA GARZA GASTO GATOS GEMIR GENIO GENTE GESTA GESTO GIBON GIRAR GIROS GLIFO GLOBO GLOSA GOLFO GOLPE GOMAS GORDO GORDA GORRA GORRO GOTAS GOTEO GOZAR GOZNE GRADA GRADO GRAFO GRAMA GRAMO GRANA GRANO GRAPA GRASA GRATA GRATO GRAVA GRAVE GRECA GREDA GRELO GREÑA GRIFO GRIMA GRIPA GRITO GRUMO GRUPO GRUTA GUAPO GUASA GUATA GUBIA GUETO GUIAR GUIJA GUINDA GUIÑO GUISA GUISO GUSTO " +
  "HABER HABLA HACER HACHA HADAS HALDA HALLA HAMPA HARTO HASTA HECHO HELAR HELIO HERIR HEROE HIELO HIENA HIGOS HIJAS HIJOS HILAR HILOS HIMNO HINDU HITOS HOGAR HOJAS HONDA HONDO HONOR HONRA HORAS HORCA HORDA HORNO HOSCO HOTEL HOYOS HUECO HUESO HUEVO HUIDA HUIDO HUIRA HULES HUMOS HUMOR HUMUS " +
  "ICONO IDEAL IDEAS IDOLO IGUAL ILESO ILUSO IMPAR INCAS INDIO ISLAS " +
  "JABON JACAL JADES JADEO JAIBA JAIMA JALEO JALON JAMAS JAMON JAQUE JARAL JARDA JARRA JARRO JASPE JAUJA JAULA JEFES JEFAS JEJEN JEREZ JERGA JIBIA JIPIO JIRON JOFRE JOVEN JOYAS JUEGO JUGAR JUGOS " +
  "KEBAB KEFIR KEPIS " +
  "LABOR LABIO LACIA LADOS LADRA LAGAR LAGOS LAICO LAICA LAMAS LAMER LANAS LANZA LAPIZ LARGO LARGA LARVA LASER LATAS LATIN LAVAR LAXOS LAXAS " +
  "LECHE LEJOS LEMAS " +
  "MACHO MACHA MADRE MAGIA MALOS MALAS MAMAS MANAS MANCO MANCA MANDO MANGA MANGO MANIA MANOS MANTA MANTO MAPAS MARCA MARCO MAREA MAREO " +
  "NACER NADAR NADIE NAIPE NALGA NANAS NANOS NARIZ " +
  "OBRAS OCASO OCHOS OCIOS ODIAR ODIOS " +
  "PACAS PACER PADRE PAGAR PAISA " +
  "QUEJA QUESO QUIEN " +
  "RABIA RABOS RACHA " +
  "SABER SABIO SABIA SACAR SACOS SACRA SACRO " +
  "TABLA " +
  "UBICA ULTRA UNICO UNICA UNIDOS UNIDAS UNION " +
  "LANCE LAPSO LATIR LECHO LEGAL LEJIA LEMUR LENTO LEONA LEPRA LERDO LETAL LETRA LIBRE " +
  "LIBRO LICOR LIDER LIGAR LIJAR LIMON LINDO LINEA LIRIO LISTA LISTO LITIO LITRO LLAGA " +
  "LLAMA LLANO LLAVE LLENO LOBOS LOCAL LOCAS LOCOS LOGRO LONJA LOTES LUCHA LUEGO LUGAR " +
  "LUNAS LUNES MALLA MALTA MAMBO MAMUT MANSA MANSO MASIA MASON MATAS MATIZ MATON MAULA " +
  "MEJOR MELON MENEO MENOR MENTA MENTE MERMA MEDIO MENOS MESES NABOS NACAR NAPAS NARDO " +
  "NARRA NASAL NATAL NAVAL NAVES NAVIO NECIA NECIO NEGRA NEGRO NENAS NENES NETAS NETOS " +
  "NICHO NIDOS NIEGA NIEGO NIEVE NILON NIMBO NIMIO NINFA NIÑAS NIÑOS NITRO NIVEL NOBLE " +
  "NOCHE NODOS NOGAL NONAS NONOS NOPAL NORIA NORMA NORTE NOTAR NOTAS NOVAS NOVIA NOVIO " +
  "NULAS NULOS NUMEN NUNCA OBESO OBOES OBRAR OCRES OCTAL OCUPA OCUPO ODRES OESTE OGROS " +
  "OIDOS OJALA OJEAR OJERA OJETE OJIVA OLEOS OLIVA OLIVO OLLAS OLMOS ONDAS ONICE ONZAS " +
  "OPACA OPACO OPALO OPERA OPINA OPONE OPTAR ORATE ORBES ORCAS ORDEN OREAR OREJA ORLAR " +
  "ORLAS ORNAR ORNAS ORUGA ORUJO ORZAR ORZAS OSEAS OSEOS OSERA OSERO OSITA OSITO OSMIO " +
  "OSTIA OSTRA OTOÑO OTROS OVALA OVALO OVEJA OVEJO OVINO OVULO OYERA PACTO PAGAN PAGAS " +
  "PAJAS PAJES PALAS PALCO PALMA PALMAS PALMO PALMOS PALOS PALPA PALPO PALTA PAMPA PANAL " +
  "PANAS PANDA PANDO PANEL PANES PANZA PAPAL PAPAS PAPEL PAPOS PARAN PARAS PARCA PARCO " +
  "PARDA PARDO PAREA PARED PARES PARGO PARIA PARIO PARLA PARLO PAROS PARRA PARTE PARTOS " +
  "PARVA PARVO PASAN PASAS PASEA PASEO PASEOS PASMA PASMO PASOS PASTA PASTAS PASTO PASTOS " +
  "PATAN PATAS PATEA PATEO PATIN PATIO PATIOS PATOS PAUSA PAUSAS PAUTA PAUTAS PAVAS PAVON " +
  "PAVOS PAYAS PAYOS PERRO PERRA PESAS PESCA PESOS PESTE QUEDA QUEDO QUEDOS QUEJAS QUEMA " +
  "QUEMO QUEMOS QUENA QUENAS QUENOS QUESA QUESAS QUESOS RADAR RADIO RADON RAFIA RAIDA RAIDO " +
  "RAJAN RAJAR RAJAS RAJON RALAS RALEA RALEO RALLO RAMAL RAMAS RAMOS RAMPA RAMPAS RANAS " +
  "RANGO RANGOS RANOS RAPAR RAPAS RAPAZ RAPEA RAPEO RAPES RAPIA RAPOS RARAS RAROS RASAR " +
  "RASAS RASCA RASCO RASCOS RASES RASGA RASGO RASGOS RASIA RASIO RASOS RASPA RASPO RASPOS " +
  "RASTA RASTAS RASTEO RASTES RATAS RATEA RATEO RATES RATIA RATIO RATIOS RATON RATOS SABEA " +
  "SABEO SABES SABIAS SABIOS SABLE SABLES SABOR SACAN SACAS SACHA SACHO SACIA SACIO SACROS " +
  "SALAS SALDO SALDOS SALEN SALES SALGA SALGO SALIA SALIAS SALIO SALIOS SALMA SALMAS SALMO " +
  "SALMOS SALON SALPA SALPO SALPOS SALSA SALSAS SALSO SALSOS SALTA SALTAS SALTO SALTOS SALUD " +
  "SALVA SALVAS SALVO SALVOS SAMBA SAMBAS SAMBO SAMBOS TABLAS TACAN TACAR TACAS TACEN TACON " +
  "TACOS TACTO TACTOS TALAR TALAS TALCA TALCAS TALCO TALCOS TALEN TALES TALIA TALIO TALIOS " +
  "TALLO TALLOS TALMA TALMAS TALMO TALMOS TALON TALPA TALPO TALPOS TALSA TALSAS TALSO TALSOS " +
  "TALTA TALTAS TALTO TALTOS TALUD TALVA TALVAS TALVO TALVOS TAMBA TAMBAS TAMBO TAMBOS UBICAS " +
  "UBICO UBICOS ULTRAS UMBRAS UMBRO UMBROS UNAS UNAN UNAR UNEN UNES UNIA UNIAS UNICAS " +
  "UNICOS UNIDA UNIDO UNIOS UNIRA UNIRE UNIRO UNIROS VACAS VACIAS VACIOS VACUNO VACUNOS VADAS " +
  "VADEA VADEO VADES VADIA VADIO VADIOS VADOS XENON YACEN YACER YACES YACIA YACIO YACIOS " +
  "YACOS YAGUA YAGUAS YAGUO YAGUOS ZAFAR ZAFAS ZAFEA ZAFEO ZAFES ZAFIA ZAFIO ZAFIOS ZAFOS " +
  "ZAGAS ZAGEA ZAGEO ZAGES ZAGIA ZAGIO ZAGIOS ZAGON ZAGOS " +
  "VACIO VACIA "
).split(" ").filter(function (w) { return /^[A-ZÑ]{5}$/.test(w); });
var WORD_EXTRA = (
  "ABRIR AGUAS ALMAS ALTOS ALTAS AMBOS AMBAS ARCOS AREAS ARMAS ARTES AULAS " +
  "BALAS BAÑOS BEBES BESOS BOCAS BOLAS BONOS BUHOS " +
  "CABOS CAJAS CAMAS CAPAS CASAR CASOS CENAS CERAS CINES CITAS COCOS CODOS COLAS COMAS COROS CREER CRIAS CUBOS CUNAS CURAS " +
  "DAGAS DOSIS DUDAS DUNAS " +
  "ELLOS ELLAS ESTOS ESTAS " +
  "FAMAS FAROS FILAS FILOS FINAS FINOS FIJAS FIJOS FOCAS FOCOS FOSAS FOSOS FOTOS FUGAS " +
  "GATAS GOZOS " +
  "LUCIR MARZO MASAS MATAR MATES MAYOR MAYOS MAZAS MAZOS MECHA MEDIR MIRAR MOVER " +
  "NEGAR PARAR PASAR PEDIR PEGAR PESAR PICAR PISAR PODER PONER POSAR " +
  "QUITAR REZAR ROBAR RODAR ROGAR SALIR SANAR SOÑAR SUBIR SUDAR SUMAR " +
  "TAPAR TEMER TENER TIRAR TOCAR TOMAR TOPAR TOSER TRAER " +
  "VALER VENIR VIVIR VOLAR VOTAR " +
  "MESAS MESON METAL METAS METER METIO METRO " +
  "MICRO MIEDO " +
  "NUBES NUDOS NUEVO NUEVA"
).split(" ").filter(function (w) { return /^[A-ZÑ]{5}$/.test(w); });

var WORD_SET = {};
WORD_SOLUTIONS.concat(WORD_EXTRA).forEach(function (w) { WORD_SET[w] = true; });
var WORD_MAX_TRIES = 6;

function isValidWordGuess(word) {
  return !!WORD_SET[normalizeWord(word)];
}
/* Verde/amarillo/gris con duplicadas bien resueltas: primero se marcan
   las posiciones exactas y solo las letras restantes de la solución
   pueden dar un amarillo. */
function evaluateWordGuess(guess, solution) {
  var g = normalizeWord(guess);
  var s = normalizeWord(solution);
  var result = ["absent", "absent", "absent", "absent", "absent"];
  var rest = {};
  var i;
  for (i = 0; i < 5; i++) {
    if (g.charAt(i) === s.charAt(i)) result[i] = "correct";
    else rest[s.charAt(i)] = (rest[s.charAt(i)] || 0) + 1;
  }
  for (i = 0; i < 5; i++) {
    if (result[i] === "correct") continue;
    var letter = g.charAt(i);
    if (rest[letter] > 0) { result[i] = "present"; rest[letter]--; }
  }
  return result;
}
function newWordGame(rng, solution) {
  var sol = solution ? normalizeWord(solution) : pick(WORD_SOLUTIONS, rng);
  return { solution: sol, guesses: [], current: "", status: "playing", message: "" };
}
/* Devuelve { game, event, message } sin modificar el juego recibido.
   event: "ok", "win", "lose", "invalid" (no cuenta intento),
   "short" o "ignored" (partida terminada). */
function applyWordGuess(game, guess) {
  var g = {
    solution: game.solution, guesses: game.guesses.slice(),
    current: "", status: game.status, message: "",
    daily: !!game.daily, date: game.date || ""
  };
  var word = normalizeWord(guess == null ? game.current : guess);
  if (g.status !== "playing") return { game: g, event: "ignored", message: "La partida ya ha terminado." };
  if (word.length !== 5) {
    g.current = word;
    return { game: g, event: "short", message: "Escribe una palabra de 5 letras." };
  }
  if (!isValidWordGuess(word)) {
    g.current = word;
    return { game: g, event: "invalid", message: "«" + word + "» no está en el diccionario local. No cuenta como intento: prueba otra." };
  }
  if (g.guesses.indexOf(word) >= 0) {
    g.current = word;
    return { game: g, event: "invalid", message: "Ya has probado «" + word + "». No cuenta como intento." };
  }
  g.guesses.push(word);
  if (word === g.solution) {
    g.status = "won";
    return { game: g, event: "win", message: "¡Palabra encontrada!" };
  }
  if (g.guesses.length >= WORD_MAX_TRIES) {
    g.status = "lost";
    return { game: g, event: "lose", message: "Sin intentos. La palabra era «" + g.solution + "»." };
  }
  return { game: g, event: "ok", message: "Intento " + g.guesses.length + " de " + WORD_MAX_TRIES + "." };
}
/* Mejor estado conocido de cada letra para pintar el teclado. */
function wordKeyboardState(game) {
  var rank = { absent: 1, present: 2, correct: 3 };
  var out = {};
  game.guesses.forEach(function (guess) {
    var marks = evaluateWordGuess(guess, game.solution);
    for (var i = 0; i < 5; i++) {
      var letter = guess.charAt(i);
      if (!out[letter] || rank[marks[i]] > rank[out[letter]]) out[letter] = marks[i];
    }
  });
  return out;
}

/* ---------- Palabra oculta diaria (punto 8) ----------
   Sin servidor: la palabra del día se deriva determinísticamente de
   la fecha LOCAL (año-mes-día de este dispositivo), así que el mismo
   día siempre sale la misma y al cambiar el día cambia la palabra.
   Se usa un paso coprimo con el tamaño del diccionario de soluciones:
   días consecutivos nunca repiten palabra y no se repite ninguna
   hasta agotar el ciclo completo de soluciones. La partida diaria
   (intentos y estado) se guarda solo en este dispositivo; si la fecha
   guardada no es hoy, se empieza la de hoy. */
var DAILY_KEY = "mi-dia-palabra-diaria-v1";
function localDateKey(date) {
  var d = date instanceof Date ? date
    : (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? null : new Date(date == null ? Date.now() : date));
  if (!d) return date;
  if (isNaN(d.getTime())) d = new Date();
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function gcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }
function dailyWordForDate(date) {
  var key = localDateKey(date);
  var parts = key.split("-");
  var dayNumber = Math.floor(Date.UTC(+parts[0], +parts[1] - 1, +parts[2]) / 86400000);
  var n = WORD_SOLUTIONS.length;
  var step = 197;
  while (gcd(step, n) !== 1) step++;
  var idx = ((dayNumber * step + 41) % n + n) % n;
  return WORD_SOLUTIONS[idx];
}
function newDailyWordGame(date) {
  var key = localDateKey(date);
  return { solution: dailyWordForDate(key), guesses: [], current: "",
    status: "playing", message: "", daily: true, date: key };
}
/* Reconstruye la diaria guardada validándola: solo intentos del
   diccionario, sin repetir, máximo WORD_MAX_TRIES; el estado se
   recalcula (no se fía del guardado). Si no es de hoy o está corrupta,
   devuelve una partida nueva de hoy. */
function restoreDailyWordGame(saved, date) {
  var game = newDailyWordGame(date);
  if (!saved || typeof saved !== "object" || saved.date !== game.date ||
      !Array.isArray(saved.guesses)) return game;
  saved.guesses.forEach(function (guess) {
    if (game.status !== "playing") return;
    var result = applyWordGuess(game, guess);
    if (result.event === "ok" || result.event === "win" || result.event === "lose") {
      game = result.game;
    }
  });
  game.message = game.status === "won" ? "Ya has encontrado la palabra de hoy. Mañana habrá otra."
    : game.status === "lost" ? "Ya has jugado la palabra de hoy. Mañana habrá otra."
    : game.guesses.length ? "Sigue con la palabra de hoy: llevas " + game.guesses.length +
        (game.guesses.length === 1 ? " intento." : " intentos.") : "";
  return game;
}
function loadDailyWordGame(storage, date) {
  try {
    if (!storage || typeof storage.getItem !== "function") return newDailyWordGame(date);
    var raw = storage.getItem(DAILY_KEY);
    if (!raw) return newDailyWordGame(date);
    return restoreDailyWordGame(JSON.parse(raw), date);
  } catch (e) {
    return newDailyWordGame(date);
  }
}
function saveDailyWordGame(storage, game) {
  try {
    if (!storage || typeof storage.setItem !== "function" || !game || !game.daily) return false;
    storage.setItem(DAILY_KEY, JSON.stringify({
      date: game.date, guesses: game.guesses.slice(), status: game.status
    }));
    return true;
  } catch (e) {
    return false;
  }
}
/* Texto compartible: rejilla de colores, sin letras ni la palabra. */
function dailyShareText(game) {
  var key = (game && game.date) || localDateKey();
  var parts = key.split("-");
  var fecha = parts.length === 3 ? parts[2] + "/" + parts[1] + "/" + parts[0] : key;
  var score = game && game.status === "won" ? game.guesses.length + "/" + WORD_MAX_TRIES
    : "X/" + WORD_MAX_TRIES;
  var marks = { correct: "🟩", present: "🟨", absent: "⬜" };
  var rows = ((game && game.guesses) || []).map(function (guess) {
    return evaluateWordGuess(guess, game.solution).map(function (m) { return marks[m]; }).join("");
  });
  return "🔤 Palabra oculta diaria · " + fecha + "\n" + score +
    (rows.length ? "\n" + rows.join("\n") : "");
}

/* ---------- Ahorcado: palabras por categorías ---------- */
var HANGMAN_MAX_ERRORS = 7;
var HANGMAN_ENTRIES = [
  ["Lengua y literatura", "METÁFORA"], ["Lengua y literatura", "SONETO"],
  ["Lengua y literatura", "VERSO"], ["Lengua y literatura", "RIMA"],
  ["Lengua y literatura", "SÍLABA"], ["Lengua y literatura", "ACENTO"],
  ["Lengua y literatura", "NOVELA"], ["Lengua y literatura", "TEATRO"],
  ["Lengua y literatura", "POESÍA"], ["Lengua y literatura", "LECTOR"],
  ["Lengua y literatura", "LIBRO"], ["Lengua y literatura", "CUENTO"],
  ["Lengua y literatura", "FÁBULA"], ["Lengua y literatura", "ENSAYO"],
  ["Lengua y literatura", "DRAMA"], ["Lengua y literatura", "COMEDIA"],
  ["Lengua y literatura", "TRAGEDIA"], ["Lengua y literatura", "GRAMÁTICA"],
  ["Lengua y literatura", "SINTAXIS"], ["Lengua y literatura", "SEMÁNTICA"],
  ["Lengua y literatura", "FONEMA"], ["Lengua y literatura", "MORFEMA"],
  ["Lengua y literatura", "LÉXICO"], ["Lengua y literatura", "DIALECTO"],
  ["Lengua y literatura", "SINÓNIMO"], ["Lengua y literatura", "ANTÓNIMO"],
  ["Lengua y literatura", "METONIMIA"], ["Lengua y literatura", "ALEGORÍA"],
  ["Lengua y literatura", "EPÍTETO"], ["Lengua y literatura", "ANÁFORA"],
  ["Lengua y literatura", "PARADOJA"], ["Lengua y literatura", "IRONÍA"],
  ["Lengua y literatura", "SARCASMO"], ["Lengua y literatura", "ORTOGRAFÍA"],
  ["Animales", "ELEFANTE"], ["Animales", "JIRAFA"], ["Animales", "TIBURÓN"],
  ["Animales", "MARIPOSA"], ["Animales", "TORTUGA"], ["Animales", "CABALLO"],
  ["Animales", "GALLINA"], ["Animales", "PINGÜINO"], ["Animales", "MURCIÉLAGO"],
  ["Animales", "COCODRILO"], ["Animales", "HIPOPÓTAMO"], ["Animales", "RINOCERONTE"],
  ["Animales", "LEOPARDO"], ["Animales", "GORILA"], ["Animales", "CANGURO"],
  ["Animales", "DELFÍN"], ["Animales", "BALLENA"], ["Animales", "ÁGUILA"],
  ["Animales", "BÚHO"], ["Animales", "ZORRO"],
  ["Comida", "TORTILLA"], ["Comida", "PAELLA"], ["Comida", "GAZPACHO"],
  ["Comida", "CROQUETA"], ["Comida", "ENSALADA"], ["Comida", "MANZANA"],
  ["Comida", "PLÁTANO"], ["Comida", "NARANJA"], ["Comida", "CHOCOLATE"],
  ["Comida", "QUESO"], ["Comida", "JAMÓN"], ["Comida", "ACEITUNA"],
  ["Comida", "TOMATE"], ["Comida", "PATATA"], ["Comida", "CEBOLLA"],
  ["Comida", "PIMIENTO"], ["Comida", "BERENJENA"], ["Comida", "CALABAZA"],
  ["Comida", "SANDÍA"], ["Comida", "MELÓN"],
  ["Lugares", "PLAYA"], ["Lugares", "MONTAÑA"], ["Lugares", "DESIERTO"],
  ["Lugares", "BOSQUE"], ["Lugares", "CIUDAD"], ["Lugares", "PUEBLO"],
  ["Lugares", "CASTILLO"], ["Lugares", "PUENTE"], ["Lugares", "FARO"],
  ["Lugares", "PUERTO"], ["Lugares", "MERCADO"], ["Lugares", "BIBLIOTECA"],
  ["Lugares", "MUSEO"], ["Lugares", "ESCUELA"], ["Lugares", "HOSPITAL"],
  ["Lugares", "ESTACIÓN"], ["Lugares", "AEROPUERTO"], ["Lugares", "JARDÍN"],
  ["Lugares", "PLAZA"], ["Lugares", "ISLA"],
  ["Deporte y ocio", "FÚTBOL"], ["Deporte y ocio", "TENIS"],
  ["Deporte y ocio", "NATACIÓN"], ["Deporte y ocio", "CICLISMO"],
  ["Deporte y ocio", "ATLETISMO"], ["Deporte y ocio", "BALONCESTO"],
  ["Deporte y ocio", "AJEDREZ"], ["Deporte y ocio", "SUDOKU"],
  ["Deporte y ocio", "GUITARRA"], ["Deporte y ocio", "PIANO"],
  ["Deporte y ocio", "MÚSICA"], ["Deporte y ocio", "PINTURA"],
  ["Deporte y ocio", "LECTURA"], ["Deporte y ocio", "VIAJE"],
  ["Deporte y ocio", "CAMPING"], ["Deporte y ocio", "PESCA"],
  ["Deporte y ocio", "ESCALADA"], ["Deporte y ocio", "ESQUÍ"],
  ["Deporte y ocio", "CINE"], ["Deporte y ocio", "SURF"],
  ["En casa", "VENTANA"], ["En casa", "PUERTA"], ["En casa", "COCINA"],
  ["En casa", "SALÓN"], ["En casa", "DORMITORIO"], ["En casa", "BAÑO"],
  ["En casa", "ESPEJO"], ["En casa", "LÁMPARA"], ["En casa", "SOFÁ"],
  ["En casa", "MESA"], ["En casa", "SILLA"], ["En casa", "ARMARIO"],
  ["En casa", "NEVERA"], ["En casa", "HORNO"], ["En casa", "DUCHA"],
  ["En casa", "BALCÓN"], ["En casa", "TERRAZA"], ["En casa", "PASILLO"],
  ["En casa", "ESCALERA"], ["En casa", "TEJADO"]
];
function newHangmanGame(rng, entry) {
  var chosen = entry || pick(HANGMAN_ENTRIES, rng);
  return {
    category: chosen[0], word: chosen[1], normalized: normalizeWord(chosen[1]),
    guessed: [], errors: 0, status: "playing", message: ""
  };
}
function hangmanMasked(game) {
  var out = [];
  for (var i = 0; i < game.word.length; i++) {
    var shown = game.status === "lost" ||
      game.guessed.indexOf(game.normalized.charAt(i)) >= 0;
    out.push(shown ? game.word.charAt(i) : "_");
  }
  return out;
}
/* event: "hit", "miss", "win", "lose", "repeated" o "ignored". */
function guessHangmanLetter(game, letter) {
  var g = {
    category: game.category, word: game.word, normalized: game.normalized,
    guessed: game.guessed.slice(), errors: game.errors,
    status: game.status, message: ""
  };
  var l = normalizeWord(letter).charAt(0);
  if (g.status !== "playing" || !l) return { game: g, event: "ignored", message: "La partida ya ha terminado." };
  if (g.guessed.indexOf(l) >= 0) return { game: g, event: "repeated", message: "La letra " + l + " ya estaba probada." };
  g.guessed.push(l);
  if (g.normalized.indexOf(l) >= 0) {
    var complete = true;
    for (var i = 0; i < g.normalized.length; i++) {
      if (g.guessed.indexOf(g.normalized.charAt(i)) < 0) complete = false;
    }
    if (complete) {
      g.status = "won";
      return { game: g, event: "win", message: "¡Palabra completa!" };
    }
    return { game: g, event: "hit", message: "¡Bien! La " + l + " está en la palabra." };
  }
  g.errors++;
  if (g.errors >= HANGMAN_MAX_ERRORS) {
    g.status = "lost";
    return { game: g, event: "lose", message: "Sin fallos restantes. La palabra era «" + g.word + "»." };
  }
  return { game: g, event: "miss", message: "La " + l + " no está. Te quedan " + (HANGMAN_MAX_ERRORS - g.errors) + " fallos." };
}

/* ---------- Cálculo rápido ---------- */
var MATH_LEVELS = {
  facil: { label: "Fácil", seconds: 60 },
  normal: { label: "Normal", seconds: 60 },
  dificil: { label: "Difícil", seconds: 60 }
};
function mathOptions(answer, rng) {
  var seen = {};
  var options = [answer];
  seen[answer] = true;
  var offsets = shuffled([1, -1, 2, -2, 3, -3, 5, -5, 10, -10, 4, -4, 6, -6, 9, -9], rng);
  for (var i = 0; i < offsets.length && options.length < 4; i++) {
    var candidate = answer + offsets[i];
    if (candidate >= 0 && !seen[candidate]) { options.push(candidate); seen[candidate] = true; }
  }
  var extra = answer + 11;
  while (options.length < 4) {
    if (!seen[extra]) { options.push(extra); seen[extra] = true; }
    extra++;
  }
  return shuffled(options, rng);
}
function makeMathQuestion(level, rng) {
  var a, b, answer, text, op;
  if (level === "facil") {
    op = pick(["+", "-", "×"], rng);
    if (op === "×") { a = rngInt(rng, 2, 9); b = rngInt(rng, 2, 9); answer = a * b; }
    else {
      a = rngInt(rng, 4, 60); b = rngInt(rng, 3, 50);
      if (op === "-" && b > a) { var t = a; a = b; b = t; }
      answer = op === "+" ? a + b : a - b;
    }
    text = a + " " + op + " " + b;
  } else if (level === "dificil") {
    op = pick(["+", "-", "×", "÷", "%"], rng);
    if (op === "×") { a = rngInt(rng, 6, 19); b = rngInt(rng, 4, 12); answer = a * b; text = a + " × " + b; }
    else if (op === "÷") { b = rngInt(rng, 4, 19); answer = rngInt(rng, 6, 24); a = b * answer; text = a + " ÷ " + b; }
    else if (op === "%") {
      a = pick([10, 20, 25, 50, 75], rng);
      b = rngInt(rng, 2, 40) * 20;
      answer = a * b / 100;
      text = a + "% de " + b;
    } else {
      a = rngInt(rng, 47, 399); b = rngInt(rng, 38, 299);
      if (op === "-" && b > a) { var t2 = a; a = b; b = t2; }
      answer = op === "+" ? a + b : a - b;
      text = a + " " + op + " " + b;
    }
  } else {
    level = "normal";
    op = pick(["+", "-", "×", "÷"], rng);
    if (op === "×") { a = rngInt(rng, 3, 15); b = rngInt(rng, 3, 9); answer = a * b; }
    else if (op === "÷") { b = rngInt(rng, 3, 12); answer = rngInt(rng, 3, 15); a = b * answer; }
    else {
      a = rngInt(rng, 18, 140); b = rngInt(rng, 12, 110);
      if (op === "-" && b > a) { var t3 = a; a = b; b = t3; }
      answer = op === "+" ? a + b : a - b;
    }
    text = a + " " + op + " " + b;
  }
  return { level: level, text: text, answer: answer, options: mathOptions(answer, rng) };
}
function newMathGame(level) {
  return {
    level: MATH_LEVELS[level] ? level : "normal", status: "idle",
    score: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0,
    question: null, questionId: 0, message: ""
  };
}
/* Acierto: 10 puntos, y 5 extra si la racha llega a 3 o más.
   Fallo: se corta la racha y la interfaz resta 3 segundos. */
function applyMathAnswer(game, choice) {
  var g = {
    level: game.level, status: game.status, score: game.score,
    correct: game.correct, wrong: game.wrong, streak: game.streak,
    bestStreak: game.bestStreak, question: game.question,
    questionId: game.questionId, message: ""
  };
  if (g.status !== "playing" || !g.question) return { game: g, event: "ignored", message: "La partida no está en marcha." };
  if (Number(choice) === g.question.answer) {
    g.correct++;
    g.streak++;
    if (g.streak > g.bestStreak) g.bestStreak = g.streak;
    var points = 10 + (g.streak >= 3 ? 5 : 0);
    g.score += points;
    return { game: g, event: "correct", points: points, message: "¡Correcto! +" + points + " puntos." };
  }
  g.wrong++;
  g.streak = 0;
  return { game: g, event: "wrong", points: 0, message: "No: " + g.question.text + " = " + g.question.answer + ". −3 segundos." };
}

/* ---------- Simón dice ---------- */
var SIMON_PADS = [
  { id: "verde", label: "Verde", symbol: "●", bg: "#2e7d32", lit: "#81c784", fg: "#ffffff" },
  { id: "rojo", label: "Rojo", symbol: "▲", bg: "#b3261e", lit: "#ef9a9a", fg: "#ffffff" },
  { id: "amarillo", label: "Amarillo", symbol: "■", bg: "#c49002", lit: "#ffe082", fg: "#241d18" },
  { id: "azul", label: "Azul", symbol: "◆", bg: "#1565c0", lit: "#90caf9", fg: "#ffffff" }
];
function newSimonGame() {
  return { sequence: [], inputIndex: 0, completed: 0, status: "idle" };
}
function extendSimon(game, rng) {
  var g = {
    sequence: game.sequence.concat([pick(SIMON_PADS, rng).id]),
    inputIndex: 0, completed: game.completed, status: "showing"
  };
  return g;
}
/* event: "progress", "round" (ronda completada; hay que extender la
   secuencia) o "over". */
function pressSimon(game, padId) {
  var g = {
    sequence: game.sequence.slice(), inputIndex: game.inputIndex,
    completed: game.completed, status: game.status
  };
  if (g.status !== "input") return { game: g, event: "ignored" };
  if (g.sequence[g.inputIndex] !== padId) {
    g.status = "over";
    return { game: g, event: "over" };
  }
  g.inputIndex++;
  if (g.inputIndex >= g.sequence.length) {
    g.completed = g.sequence.length;
    g.inputIndex = 0;
    g.status = "showing";
    return { game: g, event: "round" };
  }
  return { game: g, event: "progress" };
}

/* ---------- Tres en raya ---------- */
var TIC_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function ticWinner(board) {
  for (var i = 0; i < TIC_LINES.length; i++) {
    var line = TIC_LINES[i];
    var v = board[line[0]];
    if (v && v === board[line[1]] && v === board[line[2]]) return { player: v, line: line.slice() };
  }
  return null;
}
function ticMoves(board) {
  var out = [];
  for (var i = 0; i < 9; i++) if (!board[i]) out.push(i);
  return out;
}
function ticWinningMove(board, player) {
  var moves = ticMoves(board);
  for (var i = 0; i < moves.length; i++) {
    var copy = board.slice();
    copy[moves[i]] = player;
    if (ticWinner(copy)) return moves[i];
  }
  return -1;
}
function ticMinimax(board, isMax, depth) {
  var winner = ticWinner(board);
  if (winner) return winner.player === "O" ? 10 - depth : depth - 10;
  var moves = ticMoves(board);
  if (!moves.length) return 0;
  var best = isMax ? -Infinity : Infinity;
  for (var i = 0; i < moves.length; i++) {
    var copy = board.slice();
    copy[moves[i]] = isMax ? "O" : "X";
    var score = ticMinimax(copy, !isMax, depth + 1);
    if (isMax ? score > best : score < best) best = score;
  }
  return best;
}
/* La app juega con O. Fácil: casi siempre al azar. Normal: gana si
   puede, bloquea y prefiere centro/esquinas. Difícil: minimax, no
   pierde nunca. */
function chooseTicMove(board, difficulty, rng) {
  var moves = ticMoves(board);
  if (!moves.length || ticWinner(board)) return -1;
  if (difficulty === "dificil") {
    var bestScore = -Infinity;
    var bestMoves = [];
    moves.forEach(function (move) {
      var copy = board.slice();
      copy[move] = "O";
      var score = ticMinimax(copy, false, 0);
      if (score > bestScore) { bestScore = score; bestMoves = [move]; }
      else if (score === bestScore) bestMoves.push(move);
    });
    return pick(bestMoves, rng);
  }
  if (difficulty === "facil" && (typeof rng === "function" ? rng() : Math.random()) < 0.7) {
    return pick(moves, rng);
  }
  var win = ticWinningMove(board, "O");
  if (win >= 0) return win;
  var block = ticWinningMove(board, "X");
  if (block >= 0) return block;
  if (difficulty === "facil") return pick(moves, rng);
  if (!board[4]) return 4;
  var corners = [0, 2, 6, 8].filter(function (i) { return !board[i]; });
  if (corners.length) return pick(corners, rng);
  return pick(moves, rng);
}
function newTicGame(difficulty) {
  return {
    board: [null, null, null, null, null, null, null, null, null],
    difficulty: difficulty || "normal", status: "playing",
    winner: null, line: null, recorded: false, message: "Tu turno: juegas con ✕."
  };
}

/* ---------- Mejores puntuaciones (solo en este dispositivo) ---------- */
function emptyBest() {
  return {
    palabra: { played: 0, wins: 0, bestAttempts: null },
    ahorcado: { played: 0, wins: 0, bestErrors: null },
    calculo: { facil: null, normal: null, dificil: null },
    simon: { best: 0 },
    tres: { wins: 0, draws: 0, losses: 0 }
  };
}
function loadBest(storage) {
  var best = emptyBest();
  try {
    if (!storage || typeof storage.getItem !== "function") return best;
    var raw = storage.getItem(BEST_KEY);
    if (!raw) return best;
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return best;
    ["palabra", "ahorcado", "calculo", "simon", "tres"].forEach(function (key) {
      if (parsed[key] && typeof parsed[key] === "object") {
        for (var field in best[key]) {
          if (parsed[key][field] != null && Number.isFinite(Number(parsed[key][field]))) {
            best[key][field] = Number(parsed[key][field]);
          }
        }
      }
    });
    return best;
  } catch (e) {
    return best;
  }
}
function saveBest(storage, best) {
  try {
    if (!storage || typeof storage.setItem !== "function") return false;
    storage.setItem(BEST_KEY, JSON.stringify(best));
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------- Interfaz ---------- */
var state = null;

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) {
  if (api.toast) { try { api.toast(msg); } catch (e) { /* aviso informativo */ } }
}
function ensureState() {
  if (state) return state;
  var best = emptyBest();
  var diaria = newDailyWordGame();
  try {
    if (typeof localStorage !== "undefined") {
      best = loadBest(localStorage);
      diaria = loadDailyWordGame(localStorage);
    }
  } catch (e) { best = emptyBest(); }
  state = {
    best: best, storageMsg: "",
    palabra: newWordGame(), lastPalabra: "",
    palabraMode: "diaria", palabraDiaria: diaria,
    ahorcado: newHangmanGame(), lastAhorcado: "",
    calculo: newMathGame("normal"), calculoDeadline: 0,
    calculoTimer: null, calculoLastTick: 0,
    simon: newSimonGame(), simonFlash: null, simonTimer: null, simonToken: 0,
    tres: newTicGame("normal"), tresTimer: null, tresToken: 0, tresThinking: false
  };
  state.lastPalabra = state.palabra.solution;
  state.lastAhorcado = state.ahorcado.word;
  return state;
}
function persistBest() {
  try {
    if (typeof localStorage === "undefined") return;
    if (!saveBest(localStorage, state.best)) {
      state.storageMsg = "No se ha podido guardar la mejor puntuación en este dispositivo. El juego sigue funcionando.";
    } else {
      state.storageMsg = "";
    }
  } catch (e) {
    state.storageMsg = "No se ha podido guardar la mejor puntuación en este dispositivo. El juego sigue funcionando.";
  }
}
function storageNote() {
  return state.storageMsg
    ? '<p class="muted games-storage-note" role="alert">⚠️ ' + esc(state.storageMsg) + "</p>"
    : "";
}
function gameHead(icon, title, desc) {
  return '<div class="section-head games-head"><div><h2>' + icon + " " + esc(title) +
    "</h2><p>" + esc(desc) + '</p></div>' +
    '<button type="button" class="btn secondary games-back" data-games-action="menu">← Menú</button></div>';
}
function endPanel(title, text, againAction, againLabel) {
  return '<div class="empty games-end" role="status"><b>' + esc(title) + "</b>" + esc(text) +
    '<div class="toolbar games-end-actions" style="justify-content:center;margin-top:12px">' +
    '<button type="button" class="btn primary" data-games-action="' + againAction + '">' + esc(againLabel) + "</button>" +
    '<button type="button" class="btn secondary" data-games-action="menu">Volver al menú</button></div></div>';
}
function statsHtml(items) {
  return '<div class="stats-grid games-stats">' + items.map(function (item) {
    return '<div class="stat-card"><span class="stat-icon">' + item[0] + "</span><small>" +
      esc(item[1]) + "</small><strong" + (item[3] ? ' id="' + item[3] + '"' : "") +
      ' style="font-size:19px">' + esc(item[2]) + "</strong></div>";
  }).join("") + "</div>";
}
function messageHtml(message) {
  return message
    ? '<p class="games-message" aria-live="polite" style="min-height:22px;margin:10px 0;font-weight:650">' + esc(message) + "</p>"
    : '<p class="games-message" aria-live="polite" style="min-height:22px;margin:10px 0"></p>';
}
function setPane(id, html) {
  var el = paneEls[id];
  if (el) el.innerHTML = html;
}

function menuBestText(id) {
  var b = state.best;
  if (id === "palabra") return b.palabra.played ? b.palabra.wins + " de " + b.palabra.played + " palabras" : "Sin partidas todavía";
  if (id === "ahorcado") return b.ahorcado.played ? b.ahorcado.wins + " de " + b.ahorcado.played + " palabras" : "Sin partidas todavía";
  if (id === "calculo") {
    var scores = [b.calculo.facil, b.calculo.normal, b.calculo.dificil].filter(function (v) { return v != null; });
    return scores.length ? "Récord: " + Math.max.apply(null, scores) + " puntos" : "Sin partidas todavía";
  }
  if (id === "simon") return b.simon.best ? "Récord: " + b.simon.best + " rondas" : "Sin partidas todavía";
  if (id === "tres") {
    var total = b.tres.wins + b.tres.draws + b.tres.losses;
    return total ? "Tú " + b.tres.wins + " · Empates " + b.tres.draws + " · App " + b.tres.losses : "Sin partidas todavía";
  }
  return "";
}
function renderMenu() {
  ensureState();
  var cards = MENU_CARDS.map(function (card) {
    var best = menuBestText(card.id);
    return '<button type="button" class="module-card games-menu-card" data-games-open="' + card.id +
      '" style="min-height:118px;text-align:left">' +
      '<span class="module-icon">' + card.icon + "</span><b>" + esc(card.name) + "</b><small>" +
      esc(card.desc) + (best ? "<br><span class=\"games-menu-best\">🏆 " + esc(best) + "</span>" : "") +
      "</small></button>";
  }).join("");
  setPane("menu",
    '<div class="section-head games-head"><div><h2>🎮 Juegos</h2>' +
    "<p>Nueve minijuegos para ratos cortos. Todo funciona sin conexión y las puntuaciones se quedan en tu dispositivo.</p></div></div>" +
    '<div class="games-menu-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">' + cards + "</div>" +
    storageNote() +
    '<section class="card games-privacy" style="margin-top:14px"><h3>Privacidad</h3>' +
    '<p class="muted">Los juegos son solo tuyos: no se envía nada a ningún servidor y las mejores puntuaciones se guardan únicamente en este dispositivo.</p></section>');
}

/* ----- Palabra oculta ----- */
var WORD_KEY_ROWS = ["QWERTYUIOP", "ASDFGHJKLÑ", "ZXCVBNM"];
function wordTileStyle(mark, filled) {
  var bg = "var(--surface2)", fg = "var(--text)", border = "var(--line)";
  if (mark === "correct") { bg = "#2e7d32"; fg = "#ffffff"; border = "#2e7d32"; }
  else if (mark === "present") { bg = "#b58900"; fg = "#ffffff"; border = "#b58900"; }
  else if (mark === "absent") { bg = "#6b7280"; fg = "#ffffff"; border = "#6b7280"; }
  else if (filled) border = "var(--accent)";
  return "aspect-ratio:1;min-height:48px;display:grid;place-items:center;border:2px solid " + border +
    ";border-radius:10px;background:" + bg + ";color:" + fg + ";font-size:24px;font-weight:800;text-transform:uppercase";
}
function currentPalabra() {
  ensureState();
  /* Si el día ha cambiado con la app abierta, la diaria es la de hoy. */
  if (state.palabraDiaria.date !== localDateKey()) {
    try {
      state.palabraDiaria = typeof localStorage !== "undefined"
        ? loadDailyWordGame(localStorage) : newDailyWordGame();
    } catch (e) { state.palabraDiaria = newDailyWordGame(); }
  }
  return state.palabraMode === "diaria" ? state.palabraDiaria : state.palabra;
}
function persistDaily() {
  try {
    if (typeof localStorage === "undefined" ||
        !saveDailyWordGame(localStorage, state.palabraDiaria)) {
      state.storageMsg = "No se ha podido guardar la partida diaria en este dispositivo. Si cierras la app, puede que empiece de nuevo.";
    } else if (state.storageMsg.indexOf("partida diaria") >= 0) {
      state.storageMsg = "";
    }
  } catch (e) {
    state.storageMsg = "No se ha podido guardar la partida diaria en este dispositivo. Si cierras la app, puede que empiece de nuevo.";
  }
}
/* Hoja de compartir del iPhone; si no está, portapapeles. Errores
   visibles en español, como en el resto de la app. */
function shareDaily() {
  var text = dailyShareText(state.palabraDiaria);
  var copiar = function () {
    if (typeof navigator === "undefined" || !navigator.clipboard ||
        !navigator.clipboard.writeText) {
      toast("No se ha podido compartir ni copiar: el portapapeles no está disponible en este navegador.");
      return;
    }
    navigator.clipboard.writeText(text).then(function () {
      toast("Resultado copiado al portapapeles. No revela la palabra.");
    }).catch(function (error) {
      toast("No se ha podido copiar el resultado: " +
        (error && error.message ? error.message : "error desconocido") + ".");
    });
  };
  if (typeof navigator !== "undefined" && navigator.share) {
    navigator.share({ title: "Palabra oculta diaria", text: text }).then(function () {
      toast("Compartido. La rejilla no revela la palabra.");
    }).catch(function (error) {
      if (error && error.name === "AbortError") { toast("Compartir cancelado; no se ha enviado nada."); return; }
      copiar();
    });
  } else {
    copiar();
  }
}
function renderPalabra() {
  ensureState();
  var g = currentPalabra();
  var diaria = state.palabraMode === "diaria";
  var rows = "";
  for (var r = 0; r < WORD_MAX_TRIES; r++) {
    var guess = g.guesses[r] || "";
    var isCurrent = !guess && g.status === "playing" && r === g.guesses.length;
    var shown = guess || (isCurrent ? g.current : "");
    var marks = guess ? evaluateWordGuess(guess, g.solution) : [];
    rows += '<div class="games-word-row" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px" role="row" aria-label="Intento ' + (r + 1) + '">';
    for (var c = 0; c < 5; c++) {
      var letter = shown.charAt(c) || "";
      rows += '<div class="games-word-tile games-word-tile-' + (marks[c] || "empty") + '" style="' +
        wordTileStyle(marks[c], !!letter) + '">' + esc(letter) + "</div>";
    }
    rows += "</div>";
  }
  var keys = wordKeyboardState(g);
  var keyboard = WORD_KEY_ROWS.map(function (row, rowIndex) {
    var html = '<div class="games-key-row" style="display:flex;gap:5px;margin-top:6px">';
    if (rowIndex === 2) {
      html += '<button type="button" class="btn primary games-key games-key-wide" data-games-action="palabra-enter" ' +
        'style="flex:1.7;min-height:52px;min-width:0;padding:0 4px;font-size:14px" aria-label="Enviar palabra"' +
        (g.status !== "playing" ? " disabled" : "") + ">Enviar</button>";
    }
    row.split("").forEach(function (letter) {
      var mark = keys[letter];
      var bg = mark === "correct" ? "#2e7d32" : mark === "present" ? "#b58900" : mark === "absent" ? "#6b7280" : "var(--surface2)";
      var fg = mark ? "#ffffff" : "var(--text)";
      html += '<button type="button" class="games-key games-key-' + (mark || "unused") + '" data-games-action="palabra-key" data-value="' +
        letter + '" aria-label="Letra ' + letter + '" style="flex:1;min-height:52px;min-width:0;padding:0;border:1px solid var(--line);border-radius:9px;background:' +
        bg + ";color:" + fg + ';font-size:16px;font-weight:750;touch-action:manipulation"' +
        (g.status !== "playing" ? " disabled" : "") + ">" + letter + "</button>";
    });
    if (rowIndex === 2) {
      html += '<button type="button" class="btn secondary games-key games-key-wide" data-games-action="palabra-delete" ' +
        'style="flex:1.4;min-height:52px;min-width:0;padding:0 4px;font-size:18px" aria-label="Borrar letra"' +
        (g.status !== "playing" ? " disabled" : "") + ">⌫</button>";
    }
    return html + "</div>";
  }).join("");
  var end = "";
  if (g.status === "won" || g.status === "lost") {
    var titulo = g.status === "won" ? "🎉 ¡Enhorabuena!" : "😅 Esta vez no";
    var texto = g.status === "won"
      ? "Has encontrado «" + g.solution + "» en " + g.guesses.length + (g.guesses.length === 1 ? " intento." : " intentos.")
      : "La palabra era «" + g.solution + "»." + (diaria ? " Mañana habrá otra palabra del día." : " La próxima sale seguro.");
    end = diaria
      ? '<div class="empty games-end" role="status"><b>' + titulo + "</b>" + esc(texto) +
        '<div class="toolbar games-end-actions" style="justify-content:center;margin-top:12px">' +
        '<button type="button" class="btn primary" data-games-action="palabra-share" style="min-height:44px">📤 Compartir resultado</button>' +
        '<button type="button" class="btn secondary" data-games-action="palabra-mode" data-value="libre" style="min-height:44px">🎲 Jugar en modo libre</button>' +
        '<button type="button" class="btn secondary" data-games-action="menu" style="min-height:44px">Volver al menú</button></div>' +
        '<p class="muted">Al compartir solo va la rejilla de colores: no se revela la palabra.</p></div>'
      : endPanel(titulo, texto, "palabra-restart", "Otra palabra");
  }
  var modeBtn = function (mode, label) {
    return '<button type="button" class="btn ' + (state.palabraMode === mode ? "primary" : "secondary") +
      '" data-games-action="palabra-mode" data-value="' + mode +
      '" aria-pressed="' + (state.palabraMode === mode) + '" style="min-height:44px;flex:1">' + label + "</button>";
  };
  var modeHtml = '<div class="toolbar games-palabra-modes" role="group" aria-label="Modo de Palabra oculta" style="display:flex;gap:8px;margin:10px 0">' +
    modeBtn("diaria", "📅 Palabra del día") + modeBtn("libre", "🎲 Modo libre") + "</div>" +
    '<p class="muted">' + (diaria
      ? "Una sola partida al día con la palabra de hoy (" + esc(g.date.split("-").reverse().join("/")) +
        "), derivada de la fecha de tu dispositivo sin servidor. Tus intentos se guardan solo en este dispositivo."
      : "Modo libre: palabras al azar, las que quieras, sin guardar la partida.") + "</p>";
  setPane("palabra",
    gameHead("🔤", "Palabra oculta", diaria ? "La palabra del día: 5 letras en 6 intentos" : "Adivina la palabra de 5 letras en 6 intentos") +
    modeHtml +
    statsHtml([
      ["🎯", "Intento", Math.min(g.guesses.length + (g.status === "playing" ? 1 : 0), WORD_MAX_TRIES) + " / " + WORD_MAX_TRIES],
      ["🏆", "Aciertos", state.best.palabra.wins + " / " + state.best.palabra.played],
      ["⭐", "Mejor", state.best.palabra.bestAttempts ? state.best.palabra.bestAttempts + " intentos" : "—"],
      ["📚", "Diccionario", String(Object.keys(WORD_SET).length) + " palabras"]
    ]) +
    '<section class="card games-card"><p class="muted games-help">🟩 Letra en su sitio · 🟨 Está, pero en otro sitio · ⬜ No está. ' +
    "Las tildes no cuentan y la Ñ es una letra distinta. Si una palabra no está en el diccionario local, no gasta intento.</p>" +
    messageHtml(g.message) +
    '<div class="games-word-grid" style="display:grid;gap:6px;max-width:340px;margin:0 auto" role="grid" aria-label="Tablero de la palabra oculta">' + rows + "</div>" +
    end +
    '<div class="games-keyboard" style="margin-top:14px">' + keyboard + "</div>" +
    '<div class="toolbar games-controls" style="margin-top:14px;justify-content:center">' +
    (diaria
      ? (g.status !== "playing"
          ? '<button type="button" class="btn primary" data-games-action="palabra-share" style="min-height:44px">📤 Compartir resultado</button>'
          : '<span class="muted">La palabra del día no se puede reiniciar: un intento diario.</span>')
      : '<button type="button" class="btn secondary" data-games-action="palabra-restart" style="min-height:44px">↻ Nueva palabra</button>') +
    "</div>" +
    storageNote() + "</section>");
}

/* ----- Ahorcado ----- */
var HANGMAN_KEY_ROWS = ["ABCDEFGHIJ", "KLMNÑOPQR", "STUVWXYZ"];
function hangmanSvg(errors) {
  var parts = [
    '<line x1="10" y1="132" x2="80" y2="132"/>',
    '<line x1="28" y1="132" x2="28" y2="12"/><line x1="28" y1="12" x2="84" y2="12"/>',
    '<line x1="84" y1="12" x2="84" y2="34"/>',
    '<circle cx="84" cy="46" r="12" fill="none"/>',
    '<line x1="84" y1="58" x2="84" y2="92"/>',
    '<line x1="84" y1="68" x2="64" y2="82"/><line x1="84" y1="68" x2="104" y2="82"/>',
    '<line x1="84" y1="92" x2="66" y2="116"/><line x1="84" y1="92" x2="102" y2="116"/>'
  ];
  var drawn = parts.slice(0, errors).join("");
  return '<svg class="games-hangman-svg" viewBox="0 0 120 140" width="132" height="154" role="img" ' +
    'aria-label="Dibujo del ahorcado: ' + errors + " de " + HANGMAN_MAX_ERRORS + ' fallos" ' +
    'style="display:block;margin:0 auto;stroke:var(--text);stroke-width:4;stroke-linecap:round;fill:none">' + drawn + "</svg>";
}
function renderAhorcado() {
  ensureState();
  var g = state.ahorcado;
  var masked = hangmanMasked(g).map(function (letter) {
    return '<span class="games-hangman-letter" style="display:inline-grid;place-items:center;min-width:30px;min-height:44px;margin:2px;padding:0 2px;border-bottom:3px solid var(--accent);font-size:26px;font-weight:800">' +
      esc(letter === "_" ? "" : letter) + "</span>";
  }).join("");
  var wrong = g.guessed.filter(function (l) { return g.normalized.indexOf(l) < 0; });
  var keyboard = HANGMAN_KEY_ROWS.map(function (row) {
    return '<div class="games-key-row" style="display:flex;gap:5px;margin-top:6px;justify-content:center">' +
      row.split("").map(function (letter) {
        var used = g.guessed.indexOf(letter) >= 0;
        var hit = used && g.normalized.indexOf(letter) >= 0;
        var bg = hit ? "#2e7d32" : used ? "#6b7280" : "var(--surface2)";
        var fg = used ? "#ffffff" : "var(--text)";
        return '<button type="button" class="games-key" data-games-action="ahorcado-key" data-value="' + letter +
          '" aria-label="Letra ' + letter + (used ? (hit ? ", acertada" : ", fallada") : "") +
          '" style="flex:1;min-height:48px;min-width:0;max-width:52px;padding:0;border:1px solid var(--line);border-radius:9px;background:' +
          bg + ";color:" + fg + ';font-size:16px;font-weight:750;touch-action:manipulation"' +
          (used || g.status !== "playing" ? " disabled" : "") + ">" + letter + "</button>";
      }).join("") + "</div>";
  }).join("");
  var end = "";
  if (g.status === "won") {
    end = endPanel("🎉 ¡Palabra salvada!",
      "Era «" + g.word + "» (" + g.category + ") con " + g.errors + (g.errors === 1 ? " fallo." : " fallos."),
      "ahorcado-restart", "Otra palabra");
  } else if (g.status === "lost") {
    end = endPanel("😅 Al ahorcado",
      "La palabra era «" + g.word + "» (" + g.category + ").",
      "ahorcado-restart", "Otra palabra");
  }
  setPane("ahorcado",
    gameHead("🪢", "Ahorcado", "Descubre la palabra letra a letra") +
    statsHtml([
      ["❌", "Fallos", g.errors + " / " + HANGMAN_MAX_ERRORS],
      ["🏷️", "Categoría", g.category],
      ["🏆", "Aciertos", state.best.ahorcado.wins + " / " + state.best.ahorcado.played],
      ["⭐", "Mejor", state.best.ahorcado.bestErrors != null ? state.best.ahorcado.bestErrors + " fallos" : "—"]
    ]) +
    '<section class="card games-card"><p class="muted games-help">Toca una letra para probarla. Las tildes y la diéresis no cuentan: la A vale para Á y la U para Ü. ' +
    "Tienes " + HANGMAN_MAX_ERRORS + " fallos antes de completar el dibujo.</p>" +
    messageHtml(g.message) +
    hangmanSvg(g.errors) +
    '<div class="games-hangman-word" style="text-align:center;margin:8px 0" aria-label="Palabra: ' + esc(hangmanMasked(g).join(" ")) + '">' + masked + "</div>" +
    (wrong.length ? '<p class="muted" style="text-align:center">Letras falladas: <b>' + esc(wrong.join(" · ")) + "</b></p>" : "") +
    end +
    '<div class="games-keyboard" style="margin-top:12px">' + keyboard + "</div>" +
    '<div class="toolbar games-controls" style="margin-top:14px;justify-content:center">' +
    '<button type="button" class="btn secondary" data-games-action="ahorcado-restart">↻ Nueva palabra</button></div>' +
    storageNote() + "</section>");
}

/* ----- Cálculo rápido ----- */
function mathTimeLeft() {
  if (!state || state.calculo.status !== "playing") return MATH_LEVELS[state.calculo.level].seconds;
  return Math.max(0, Math.ceil((state.calculoDeadline - Date.now()) / 1000));
}
function renderCalculo() {
  ensureState();
  var g = state.calculo;
  var levelButtons = Object.keys(MATH_LEVELS).map(function (level) {
    var best = state.best.calculo[level];
    return '<button type="button" class="btn ' + (g.level === level ? "primary" : "secondary") +
      ' games-level" data-games-action="calculo-level" data-value="' + level +
      '" style="flex:1;min-height:48px" aria-pressed="' + (g.level === level) + '">' +
      MATH_LEVELS[level].label + (best != null ? "<br><small>Récord " + best + "</small>" : "") + "</button>";
  }).join("");
  var body = "";
  if (g.status === "playing" && g.question) {
    body =
      statsHtml([
        ["⏱️", "Tiempo", mathTimeLeft() + " s", "gamesCalculoTime"],
        ["⭐", "Puntos", String(g.score)],
        ["🔥", "Racha", String(g.streak)],
        ["🎯", "Aciertos", g.correct + " · Fallos " + g.wrong]
      ]) +
      '<section class="card games-card">' + messageHtml(g.message) +
      '<div class="games-math-question" style="text-align:center;font-size:44px;font-weight:800;margin:14px 0" aria-label="Operación: ' +
      esc(g.question.text) + '">' + esc(g.question.text) + " = ?</div>" +
      '<div class="games-math-options" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">' +
      g.question.options.map(function (option) {
        return '<button type="button" class="btn secondary games-math-option" data-games-action="calculo-answer" data-value="' +
          option + '" data-qid="' + g.questionId + '" style="min-height:64px;font-size:22px;touch-action:manipulation">' + option + "</button>";
      }).join("") + "</div>" +
      '<div class="toolbar games-controls" style="margin-top:14px;justify-content:center">' +
      '<button type="button" class="btn secondary" data-games-action="calculo-finish">Terminar partida</button></div>' +
      storageNote() + "</section>";
  } else {
    var end = "";
    if (g.status === "finished") {
      var record = state.best.calculo[g.level];
      end = endPanel("🏁 ¡Tiempo!",
        "Has hecho " + g.score + " puntos en nivel " + MATH_LEVELS[g.level].label.toLowerCase() +
        ": " + g.correct + " aciertos, " + g.wrong + " fallos y una racha máxima de " + g.bestStreak + "." +
        (record === g.score && g.score > 0 ? " ¡Es tu récord en este nivel!" : ""),
        "calculo-start", "Jugar otra vez");
    }
    body =
      '<section class="card games-card"><p class="muted games-help">Responde tantas operaciones como puedas en 60 segundos. ' +
      "Cada acierto vale 10 puntos (15 si llevas una racha de 3 o más) y cada fallo resta 3 segundos. " +
      "Si cambias de pestaña, el reloj se pausa.</p>" +
      messageHtml(g.message) + end +
      '<p class="muted" style="margin:12px 0 6px"><b>Nivel</b></p>' +
      '<div class="toolbar games-levels" style="display:flex;gap:8px">' + levelButtons + "</div>" +
      '<button type="button" class="btn primary games-start" data-games-action="calculo-start" ' +
      'style="width:100%;min-height:56px;margin-top:14px;font-size:17px">▶ Empezar (60 segundos)</button>' +
      storageNote() + "</section>";
  }
  setPane("calculo",
    gameHead("🧮", "Cálculo rápido", "Operaciones contrarreloj con niveles") + body);
}

/* ----- Simón dice ----- */
function renderSimon() {
  ensureState();
  var g = state.simon;
  var statusText = "Pulsa «Empezar» y mira la secuencia.";
  if (g.status === "showing") statusText = "👀 Mira la secuencia…";
  else if (g.status === "input") statusText = "👆 Tu turno: repite " + (g.inputIndex + 1) + " de " + g.sequence.length + ".";
  else if (g.status === "over") statusText = "Partida terminada.";
  var pads = SIMON_PADS.map(function (pad) {
    var lit = state.simonFlash === pad.id;
    return '<button type="button" class="games-simon-pad games-simon-pad-' + pad.id +
      '" data-games-action="simon-pad" data-value="' + pad.id + '" aria-label="Botón ' + pad.label +
      '" style="min-height:118px;border:3px solid ' + (lit ? "#ffffff" : "var(--line)") +
      ";border-radius:18px;background:" + (lit ? pad.lit : pad.bg) + ";color:" + pad.fg +
      ';font-size:17px;font-weight:800;touch-action:manipulation;box-shadow:' +
      (lit ? "0 0 0 4px var(--accent)" : "none") + '"' +
      (g.status !== "input" ? " disabled" : "") + '><span style="display:block;font-size:42px;line-height:1.1">' +
      pad.symbol + "</span>" + pad.label + "</button>";
  }).join("");
  var end = "";
  if (g.status === "over") {
    end = endPanel("🎨 Fin de la secuencia",
      "Has completado " + g.completed + (g.completed === 1 ? " ronda." : " rondas.") +
      (state.best.simon.best === g.completed && g.completed > 0 ? " ¡Es tu récord!" : " Tu récord es de " + state.best.simon.best + " rondas."),
      "simon-start", "Jugar otra vez");
  }
  setPane("simon",
    gameHead("🎨", "Simón dice", "Repite la secuencia de colores y símbolos") +
    statsHtml([
      ["🎯", "Ronda", String(g.sequence.length || g.completed)],
      ["✅", "Completadas", String(g.completed)],
      ["🏆", "Récord", state.best.simon.best + " rondas"],
      ["👀", "Estado", g.status === "input" ? "Tu turno" : g.status === "showing" ? "Mira" : "—"]
    ]) +
    '<section class="card games-card"><p class="muted games-help">La app ilumina una secuencia y tú la repites tocando los botones en el mismo orden. ' +
    "Cada ronda añade un paso y va un poco más rápido. No hace falta sonido: cada color lleva también su símbolo.</p>" +
    '<p class="games-message" aria-live="polite" style="min-height:22px;margin:10px 0;font-weight:650">' + esc(statusText) + "</p>" +
    '<div class="games-simon-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">' + pads + "</div>" +
    end +
    '<div class="toolbar games-controls" style="margin-top:14px;justify-content:center">' +
    '<button type="button" class="btn primary" data-games-action="simon-start" style="min-height:52px">' +
    (g.status === "idle" ? "▶ Empezar" : "↻ Reiniciar") + "</button></div>" +
    storageNote() + "</section>");
}

/* ----- Tres en raya ----- */
function renderTres() {
  ensureState();
  var g = state.tres;
  var difficulties = [
    ["facil", "Fácil"], ["normal", "Normal"], ["dificil", "Difícil"]
  ].map(function (item) {
    return '<button type="button" class="btn ' + (g.difficulty === item[0] ? "primary" : "secondary") +
      ' games-level" data-games-action="tres-level" data-value="' + item[0] +
      '" style="flex:1;min-height:48px" aria-pressed="' + (g.difficulty === item[0]) + '">' + item[1] + "</button>";
  }).join("");
  var cells = g.board.map(function (value, index) {
    var inLine = g.line && g.line.indexOf(index) >= 0;
    return '<button type="button" class="games-tres-cell" data-games-action="tres-cell" data-value="' + index +
      '" aria-label="Casilla ' + (index + 1) + (value ? ": " + value : ": vacía") +
      '" style="min-height:84px;border:2px solid var(--line);border-radius:14px;background:' +
      (inLine ? "#2e7d32" : "var(--surface2)") + ";color:" + (inLine ? "#ffffff" : value === "X" ? "var(--accent-dark)" : "#b3261e") +
      ';font-size:40px;font-weight:800;touch-action:manipulation"' +
      (value || g.status !== "playing" || state.tresThinking ? " disabled" : "") + ">" +
      (value === "X" ? "✕" : value === "O" ? "○" : "") + "</button>";
  }).join("");
  var end = "";
  if (g.status === "finished") {
    var title = g.winner === "X" ? "🎉 ¡Has ganado!" : g.winner === "O" ? "🤖 Gana la app" : "🤝 Empate";
    var text = g.winner === "X" ? "Tres en raya para ti. Muy bien jugado."
      : g.winner === "O" ? "La app ha hecho tres en raya. ¿Revancha?"
      : "Tablero completo sin ganador. Bien defendido.";
    end = endPanel(title, text, "tres-restart", "Otra ronda");
  }
  setPane("tres",
    gameHead("⭕", "Tres en raya", "Tú juegas con ✕ y la app con ○") +
    statsHtml([
      ["✕", "Tú", String(state.best.tres.wins)],
      ["🤝", "Empates", String(state.best.tres.draws)],
      ["○", "App", String(state.best.tres.losses)],
      ["🎚️", "Nivel", g.difficulty === "facil" ? "Fácil" : g.difficulty === "dificil" ? "Difícil" : "Normal"]
    ]) +
    '<section class="card games-card"><p class="muted games-help">Toca una casilla vacía para colocar tu ✕. ' +
    "En fácil la app se despista; en normal defiende y ataca; en difícil no pierde nunca, así que el empate ya es un triunfo.</p>" +
    '<div class="toolbar games-levels" style="display:flex;gap:8px;margin:10px 0">' + difficulties + "</div>" +
    messageHtml(state.tresThinking ? "La app está pensando…" : g.message) +
    '<div class="games-tres-grid" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-width:360px;margin:0 auto" role="grid" aria-label="Tablero de tres en raya">' +
    cells + "</div>" + end +
    '<div class="toolbar games-controls" style="margin-top:14px;justify-content:center">' +
    '<button type="button" class="btn secondary" data-games-action="tres-restart">↻ Nueva ronda</button>' +
    '<button type="button" class="btn secondary" data-games-action="tres-reset-score">Reiniciar marcador</button></div>' +
    storageNote() + "</section>");
}

function renderNewGame(id) {
  if (id === "menu") renderMenu();
  else if (id === "palabra") renderPalabra();
  else if (id === "ahorcado") renderAhorcado();
  else if (id === "calculo") renderCalculo();
  else if (id === "simon") renderSimon();
  else if (id === "tres") renderTres();
}
function renderAllNew() {
  ["menu", "palabra", "ahorcado", "calculo", "simon", "tres"].forEach(renderNewGame);
}

/* ---------- Acciones ---------- */
function confirmRestart(inProgress, text, title) {
  if (!inProgress || !api.confirm) return Promise.resolve(true);
  return Promise.resolve()
    .then(function () { return api.confirm(text, title); })
    .then(function (ok) { return !!ok; })
    .catch(function () { return false; });
}
function newPalabraRound() {
  var game = newWordGame();
  var guard = 0;
  while (game.solution === state.lastPalabra && guard < 20) { game = newWordGame(); guard++; }
  state.lastPalabra = game.solution;
  state.palabra = game;
  state.palabraMode = "libre";
  renderPalabra();
}
function palabraRestart() {
  if (state.palabraMode === "diaria") {
    toast("La palabra del día no se puede reiniciar: un intento diario. Mañana habrá otra.");
    return;
  }
  var g = state.palabra;
  confirmRestart(g.status === "playing" && (g.guesses.length > 0 || g.current.length > 0),
    "¿Empezar con una palabra nueva? Se perderá la partida actual.", "Nueva palabra")
    .then(function (ok) { if (ok) newPalabraRound(); });
}
function palabraEnter() {
  var diaria = state.palabraMode === "diaria";
  var result = applyWordGuess(currentPalabra());
  if (diaria) {
    state.palabraDiaria = result.game;
    state.palabraDiaria.message = result.message;
    if (result.event === "ok" || result.event === "win" || result.event === "lose") {
      persistDaily();
    }
    if (result.event === "win") {
      toast("🎉 ¡Palabra del día encontrada en " + result.game.guesses.length +
        (result.game.guesses.length === 1 ? " intento!" : " intentos!"));
    } else if (result.event === "lose") {
      toast("La palabra de hoy era «" + result.game.solution + "». Mañana habrá otra.");
    }
    renderPalabra();
    return;
  }
  state.palabra = result.game;
  state.palabra.message = result.message;
  if (result.event === "win" || result.event === "lose") {
    state.best.palabra.played++;
    if (result.event === "win") {
      state.best.palabra.wins++;
      var attempts = state.palabra.guesses.length;
      if (state.best.palabra.bestAttempts == null || attempts < state.best.palabra.bestAttempts) {
        state.best.palabra.bestAttempts = attempts;
      }
      toast("🎉 ¡Palabra encontrada en " + attempts + (attempts === 1 ? " intento!" : " intentos!"));
    } else {
      toast("La palabra era «" + state.palabra.solution + "».");
    }
    persistBest();
  }
  renderPalabra();
}
function newAhorcadoRound() {
  var game = newHangmanGame();
  var guard = 0;
  while (game.word === state.lastAhorcado && guard < 20) { game = newHangmanGame(); guard++; }
  state.lastAhorcado = game.word;
  state.ahorcado = game;
  renderAhorcado();
}
function ahorcadoRestart() {
  var g = state.ahorcado;
  confirmRestart(g.status === "playing" && g.guessed.length > 0,
    "¿Empezar con una palabra nueva? Se perderá la partida actual.", "Nueva palabra")
    .then(function (ok) { if (ok) newAhorcadoRound(); });
}
function ahorcadoKey(letter) {
  var result = guessHangmanLetter(state.ahorcado, letter);
  state.ahorcado = result.game;
  state.ahorcado.message = result.message;
  if (result.event === "win" || result.event === "lose") {
    state.best.ahorcado.played++;
    if (result.event === "win") {
      state.best.ahorcado.wins++;
      if (state.best.ahorcado.bestErrors == null || state.ahorcado.errors < state.best.ahorcado.bestErrors) {
        state.best.ahorcado.bestErrors = state.ahorcado.errors;
      }
      toast("🎉 ¡Palabra salvada: " + state.ahorcado.word + "!");
    } else {
      toast("La palabra era «" + state.ahorcado.word + "».");
    }
    persistBest();
  }
  renderAhorcado();
}

/* Cálculo: el reloj se pausa fuera de la pestaña o del apartado. */
function stopCalculoTimer() {
  if (state.calculoTimer != null) { clearInterval(state.calculoTimer); state.calculoTimer = null; }
}
function calculoTick() {
  var g = state.calculo;
  if (g.status !== "playing") { stopCalculoTimer(); return; }
  var now = Date.now();
  var away = activeTab !== "calculo" || (rootEl && rootEl.isConnected === false);
  if (away) {
    state.calculoDeadline += now - state.calculoLastTick;
    state.calculoLastTick = now;
    return;
  }
  state.calculoLastTick = now;
  if (now >= state.calculoDeadline) { finishCalculo(); return; }
  var el = rootEl && rootEl.querySelector ? rootEl.querySelector("#gamesCalculoTime") : null;
  if (el) el.textContent = mathTimeLeft() + " s";
  else renderCalculo();
}
function ensureCalculoTimer() {
  if (!state) return;
  if (state.calculo.status === "playing" && state.calculoTimer == null) {
    state.calculoLastTick = Date.now();
    state.calculoTimer = setInterval(calculoTick, 200);
  }
}
function startCalculo() {
  stopCalculoTimer();
  var level = state.calculo.level;
  state.calculo = newMathGame(level);
  state.calculo.status = "playing";
  state.calculo.question = makeMathQuestion(level);
  state.calculo.questionId = 1;
  state.calculo.message = "¡A por ello! Nivel " + MATH_LEVELS[level].label.toLowerCase() + ".";
  state.calculoDeadline = Date.now() + MATH_LEVELS[level].seconds * 1000;
  state.calculoLastTick = Date.now();
  ensureCalculoTimer();
  renderCalculo();
}
function finishCalculo() {
  stopCalculoTimer();
  var g = state.calculo;
  if (g.status !== "playing") return;
  g.status = "finished";
  g.question = null;
  if (state.best.calculo[g.level] == null || g.score > state.best.calculo[g.level]) {
    state.best.calculo[g.level] = g.score;
  }
  persistBest();
  toast("🏁 Cálculo rápido: " + g.score + " puntos.");
  renderCalculo();
}
function calculoAnswer(value, qid) {
  var g = state.calculo;
  if (g.status !== "playing" || Number(qid) !== g.questionId) return;
  var result = applyMathAnswer(g, value);
  state.calculo = result.game;
  state.calculo.message = result.message;
  if (result.event === "wrong") state.calculoDeadline -= 3000;
  if (Date.now() >= state.calculoDeadline) { finishCalculo(); return; }
  state.calculo.question = makeMathQuestion(state.calculo.level);
  state.calculo.questionId++;
  renderCalculo();
}

/* Simón: la reproducción se pausa fuera de la pestaña. */
function simonPlayback(token, index) {
  var g = state.simon;
  if (token !== state.simonToken || g.status !== "showing") { state.simonTimer = null; return; }
  var away = activeTab !== "simon" || (rootEl && rootEl.isConnected === false);
  if (away) {
    state.simonTimer = setTimeout(function () { simonPlayback(token, index); }, 400);
    return;
  }
  if (index >= g.sequence.length) {
    state.simonFlash = null;
    state.simonTimer = null;
    g.status = "input";
    g.inputIndex = 0;
    renderSimon();
    return;
  }
  state.simonFlash = g.sequence[index];
  renderSimon();
  var lit = Math.max(260, 520 - g.completed * 18);
  var gap = Math.max(90, 180 - g.completed * 6);
  state.simonTimer = setTimeout(function () {
    if (token !== state.simonToken) { state.simonTimer = null; return; }
    state.simonFlash = null;
    renderSimon();
    state.simonTimer = setTimeout(function () { simonPlayback(token, index + 1); }, gap);
  }, lit);
}
function startSimon() {
  var g = state.simon;
  confirmRestart((g.status === "showing" || g.status === "input") && g.sequence.length > 1,
    "¿Reiniciar Simón dice? Se perderá la secuencia actual.", "Reiniciar Simón dice")
    .then(function (ok) {
      if (!ok) return;
      state.simonToken++;
      if (state.simonTimer != null) { clearTimeout(state.simonTimer); state.simonTimer = null; }
      state.simon = extendSimon(newSimonGame());
      state.simonFlash = null;
      renderSimon();
      var token = state.simonToken;
      state.simonTimer = setTimeout(function () { simonPlayback(token, 0); }, 550);
    });
}
function simonPad(padId) {
  var result = pressSimon(state.simon, padId);
  state.simon = result.game;
  if (result.event === "over") {
    if (state.simon.completed > state.best.simon.best) state.best.simon.best = state.simon.completed;
    persistBest();
    toast("🎨 Has completado " + state.simon.completed + (state.simon.completed === 1 ? " ronda." : " rondas."));
    renderSimon();
    return;
  }
  if (result.event === "round") {
    state.simon = extendSimon(state.simon);
    state.simonFlash = null;
    renderSimon();
    var token = state.simonToken;
    state.simonTimer = setTimeout(function () { simonPlayback(token, 0); }, 700);
    return;
  }
  if (result.event === "progress") {
    state.simonFlash = padId;
    renderSimon();
    var flashToken = state.simonToken;
    setTimeout(function () {
      if (flashToken === state.simonToken && state.simon.status === "input") {
        state.simonFlash = null;
        renderSimon();
      }
    }, 180);
  }
}

/* Tres en raya. */
function checkTresEnd() {
  var g = state.tres;
  var winner = ticWinner(g.board);
  if (winner) {
    g.status = "finished";
    g.winner = winner.player;
    g.line = winner.line;
    g.message = winner.player === "X" ? "🎉 ¡Tres en raya! Has ganado." : "🤖 La app ha hecho tres en raya.";
  } else if (!ticMoves(g.board).length) {
    g.status = "finished";
    g.winner = null;
    g.message = "🤝 Empate: tablero completo.";
  } else {
    return false;
  }
  if (!g.recorded) {
    g.recorded = true;
    if (g.winner === "X") state.best.tres.wins++;
    else if (g.winner === "O") state.best.tres.losses++;
    else state.best.tres.draws++;
    persistBest();
  }
  return true;
}
function tresCell(index) {
  var g = state.tres;
  if (g.status !== "playing" || state.tresThinking || g.board[index]) return;
  g.board[index] = "X";
  if (checkTresEnd()) { renderTres(); return; }
  g.message = "La app está pensando…";
  state.tresThinking = true;
  renderTres();
  var token = state.tresToken;
  state.tresTimer = setTimeout(function () {
    if (token !== state.tresToken) return;
    state.tresThinking = false;
    var move = chooseTicMove(state.tres.board, state.tres.difficulty);
    if (move >= 0) state.tres.board[move] = "O";
    if (!checkTresEnd()) state.tres.message = "Tu turno: juegas con ✕.";
    renderTres();
  }, 420);
}
function tresRestart() {
  var g = state.tres;
  var moves = g.board.filter(Boolean).length;
  confirmRestart(g.status === "playing" && moves > 0,
    "¿Empezar una ronda nueva? Se perderá la partida actual.", "Nueva ronda")
    .then(function (ok) {
      if (!ok) return;
      state.tresToken++;
      if (state.tresTimer != null) { clearTimeout(state.tresTimer); state.tresTimer = null; }
      state.tresThinking = false;
      state.tres = newTicGame(g.difficulty);
      renderTres();
    });
}

function showTab(id) {
  if (!PANES[id]) id = "menu";
  activeTab = id;
  if (!rootEl) return;
  var btns = rootEl.querySelectorAll ? rootEl.querySelectorAll("[data-games-tab]") : [];
  for (var i = 0; i < btns.length; i++) {
    var b = btns[i];
    var isActive = b.getAttribute && b.getAttribute("data-games-tab") === id;
    if (b.classList && b.classList.toggle) { b.classList.toggle("primary", !!isActive); b.classList.toggle("secondary", !isActive); }
    if (b.setAttribute) b.setAttribute("aria-selected", isActive ? "true" : "false");
  }
  for (var k in PANES) {
    var pane = paneEls[k] || (rootEl.querySelector ? rootEl.querySelector(PANES[k]) : null);
    if (pane) pane.hidden = (k !== id);
  }
  if (id === "menu" && paneEls.menu) renderMenu();
  if (id === "calculo") ensureCalculoTimer();
  if (id === "simon" && state && state.simon.status === "showing" && state.simonTimer == null) {
    simonPlayback(state.simonToken, 0);
  }
}
function goMenu() {
  showTab("menu");
  if (rootEl && typeof rootEl.scrollIntoView === "function") {
    try { rootEl.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) { /* sin desplazamiento */ }
  }
}

function onClick(e) {
  var t = e.target && e.target.closest
    ? e.target.closest("[data-games-tab],[data-games-open],[data-games-action]")
    : null;
  if (!t || !t.getAttribute) return;
  var tab = t.getAttribute("data-games-tab");
  if (tab) { showTab(tab); return; }
  var open = t.getAttribute("data-games-open");
  if (open) { showTab(open); return; }
  var action = t.getAttribute("data-games-action");
  var value = t.getAttribute("data-value");
  ensureState();
  if (action === "menu") goMenu();
  else if (action === "palabra-key") {
    var g = currentPalabra();
    if (g.status === "playing" && g.current.length < 5) {
      g.current += value;
      g.message = "";
      renderPalabra();
    }
  } else if (action === "palabra-delete") {
    var gd = currentPalabra();
    gd.current = gd.current.slice(0, -1);
    gd.message = "";
    renderPalabra();
  } else if (action === "palabra-enter") palabraEnter();
  else if (action === "palabra-restart") palabraRestart();
  else if (action === "palabra-mode") {
    if (value === "diaria" || value === "libre") {
      state.palabraMode = value;
      currentPalabra();
      renderPalabra();
    }
  } else if (action === "palabra-share") {
    if (state.palabraDiaria.status === "playing") {
      toast("Termina primero la palabra de hoy para compartir el resultado.");
    } else {
      shareDaily();
    }
  }
  else if (action === "ahorcado-key") ahorcadoKey(value);
  else if (action === "ahorcado-restart") ahorcadoRestart();
  else if (action === "calculo-level") {
    if (state.calculo.status !== "playing" && MATH_LEVELS[value]) {
      /* Tras terminar, cambiar de nivel vuelve a la pantalla de inicio
         para no mezclar la puntuación de un nivel con otro. */
      state.calculo = newMathGame(value);
      renderCalculo();
    }
  } else if (action === "calculo-start") startCalculo();
  else if (action === "calculo-answer") calculoAnswer(value, t.getAttribute("data-qid"));
  else if (action === "calculo-finish") finishCalculo();
  else if (action === "simon-start") startSimon();
  else if (action === "simon-pad") simonPad(value);
  else if (action === "tres-cell") tresCell(Number(value));
  else if (action === "tres-restart") tresRestart();
  else if (action === "tres-level") {
    if (["facil", "normal", "dificil"].indexOf(value) >= 0 && value !== state.tres.difficulty) {
      var tresMoves = state.tres.board.filter(Boolean).length;
      confirmRestart(state.tres.status === "playing" && tresMoves > 0,
        "¿Cambiar la dificultad? Se empezará una ronda nueva.", "Cambiar dificultad")
        .then(function (ok) {
          if (!ok) { renderTres(); return; }
          state.tresToken++;
          if (state.tresTimer != null) { clearTimeout(state.tresTimer); state.tresTimer = null; }
          state.tresThinking = false;
          state.tres = newTicGame(value);
          renderTres();
        });
    }
  } else if (action === "tres-reset-score") {
    var total = state.best.tres.wins + state.best.tres.draws + state.best.tres.losses;
    confirmRestart(total > 0, "¿Reiniciar el marcador de Tres en raya?", "Reiniciar marcador")
      .then(function (ok) {
        if (!ok) return;
        state.best.tres = { wins: 0, draws: 0, losses: 0 };
        persistBest();
        renderTres();
      });
  }
}
function onKeydown(e) {
  if (!state || (activeTab !== "palabra" && activeTab !== "ahorcado")) return;
  var target = e.target;
  var tag = target && target.tagName ? String(target.tagName).toUpperCase() : "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (activeTab === "palabra") {
    if (e.key === "Enter") { if (e.preventDefault) e.preventDefault(); palabraEnter(); }
    else if (e.key === "Backspace") {
      if (e.preventDefault) e.preventDefault();
      var gb = currentPalabra();
      gb.current = gb.current.slice(0, -1);
      renderPalabra();
    } else if (/^[a-zñáéíóúü]$/i.test(e.key || "")) {
      var letter = normalizeWord(e.key);
      var gl = currentPalabra();
      if (gl.status === "playing" && gl.current.length < 5 && letter) {
        gl.current += letter;
        gl.message = "";
        renderPalabra();
      }
    }
  } else if (/^[a-zñáéíóúü]$/i.test(e.key || "")) {
    ahorcadoKey(normalizeWord(e.key));
  }
}

function mountExternal(id, globalName, label, deps) {
  var pane = paneEls[id];
  if (!pane) return;
  if (!window[globalName]) {
    pane.innerHTML = '<section class="card"><h2>No se ha podido cargar ' + esc(label) + "</h2>" +
      '<p class="muted">El navegador no ha cargado este juego. Cierra y vuelve a abrir la app; si continúa, avísame.</p></section>';
    return;
  }
  try {
    window[globalName].mount(pane, deps);
  } catch (err) {
    console.error("Juego " + label + ":", err);
    pane.innerHTML = '<section class="card"><h2>' + esc(label) + " no ha podido iniciarse</h2>" +
      '<p class="muted">' + esc(err && err.message ? err.message : "Error al iniciar el juego") + "</p></section>";
  }
}
function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  ensureState();
  /* Si la página se vuelve a pintar, no se reinician las partidas:
     se muestra la pestaña activa tal como estaba. */
  if (rootEl._gamesMounted) {
    paneEls = {};
    for (var existing in PANES) paneEls[existing] = rootEl.querySelector(PANES[existing]);
    showTab(activeTab);
    return;
  }
  rootEl._gamesMounted = true;
  var tabsHtml = TABS.map(function (t) {
    return '<button type="button" class="btn games-tab ' + (t.id === activeTab ? "primary" : "secondary") +
      '" data-games-tab="' + esc(t.id) + '" role="tab" aria-selected="' + (t.id === activeTab) +
      '" style="min-height:44px;flex:none">' + esc(t.label) + "</button>";
  }).join("");
  rootEl.innerHTML =
    '<div class="toolbar games-tabs" role="tablist" aria-label="Juegos" ' +
    'style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:6px;-webkit-overflow-scrolling:touch">' +
    tabsHtml + "</div>" +
    TABS.map(function (t) {
      return '<div id="' + PANES[t.id].slice(1) + '" class="games-pane games-pane-' + t.id + '"' +
        (t.id === activeTab ? "" : " hidden") + "></div>";
    }).join("");
  paneEls = {};
  for (var k in PANES) paneEls[k] = rootEl.querySelector(PANES[k]);
  renderAllNew();
  mountExternal("memory", "MiDiaMemory", "Memoria",
    { confirm: api.confirm, toast: api.toast, esc: api.esc });
  mountExternal("sudoku", "MiDiaSudoku", "Sudoku",
    { game: api.game || null, onGame: api.onGame, confirm: api.confirm, toast: api.toast, esc: api.esc });
  mountExternal("quiz", "MiDiaQuiz", "Quiz",
    { confirm: api.confirm, toast: api.toast, esc: api.esc });
  mountExternal("decide", "MiDiaDecide", "A suertes",
    { decideOptions: api.decideOptions || [], onDecideOptions: api.onDecideOptions, confirm: api.confirm, toast: api.toast, esc: api.esc });
  if (!rootEl._gamesBound && typeof rootEl.addEventListener === "function") {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("keydown", onKeydown);
    rootEl._gamesBound = true;
  }
  showTab(activeTab);
}

window.MiDiaGames = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  showTab: showTab,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: {
    TABS: TABS, PANES: PANES, MENU_CARDS: MENU_CARDS, BEST_KEY: BEST_KEY,
    WORD_SOLUTIONS: WORD_SOLUTIONS, WORD_EXTRA: WORD_EXTRA,
    WORD_MAX_TRIES: WORD_MAX_TRIES, normalizeWord: normalizeWord,
    isValidWordGuess: isValidWordGuess, evaluateWordGuess: evaluateWordGuess,
    newWordGame: newWordGame, applyWordGuess: applyWordGuess,
    wordKeyboardState: wordKeyboardState,
    DAILY_KEY: DAILY_KEY, localDateKey: localDateKey,
    dailyWordForDate: dailyWordForDate, newDailyWordGame: newDailyWordGame,
    restoreDailyWordGame: restoreDailyWordGame,
    loadDailyWordGame: loadDailyWordGame, saveDailyWordGame: saveDailyWordGame,
    dailyShareText: dailyShareText,
    HANGMAN_ENTRIES: HANGMAN_ENTRIES, HANGMAN_MAX_ERRORS: HANGMAN_MAX_ERRORS,
    newHangmanGame: newHangmanGame, hangmanMasked: hangmanMasked,
    guessHangmanLetter: guessHangmanLetter,
    MATH_LEVELS: MATH_LEVELS, makeMathQuestion: makeMathQuestion,
    newMathGame: newMathGame, applyMathAnswer: applyMathAnswer,
    SIMON_PADS: SIMON_PADS, newSimonGame: newSimonGame,
    extendSimon: extendSimon, pressSimon: pressSimon,
    ticWinner: ticWinner, ticMoves: ticMoves, chooseTicMove: chooseTicMove,
    newTicGame: newTicGame, emptyBest: emptyBest,
    loadBest: loadBest, saveBest: saveBest,
    getState: function () { return state; }
  }
});

})();
