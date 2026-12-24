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
  { id: "decide", label: "🎲 A suertes" },
  { id: "mas", label: "🎲 Más juegos" }
];
var PANES = {
  menu: "#gameMenuRoot", palabra: "#gamePalabraRoot", ahorcado: "#gameAhorcadoRoot",
  calculo: "#gameCalculoRoot", simon: "#gameSimonRoot", tres: "#gameTresRoot",
  memory: "#gameMemoryRoot", sudoku: "#gameSudokuRoot", quiz: "#gameQuizRoot",
  decide: "#gameDecideRoot", mas: "#gameMasRoot"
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
  { id: "decide", icon: "🎲", name: "A suertes", desc: "Dados, cara o cruz y decisiones al azar" },
  { id: "mas", icon: "🎲", name: "Más juegos", desc: "46 juegos: ajedrez, solitario, bloques, snake, pinball y mucho más" }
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
    "<p>Minijuegos para ratos cortos y 46 juegos más en «Más juegos». Todo funciona sin conexión y las puntuaciones se quedan en tu dispositivo.</p></div></div>" +
    '<div class="games-menu-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">' + cards + "</div>" +
    storageNote() +
    '<section class="card games-privacy" style="margin-top:14px"><h3>Privacidad</h3>' +
    '<p class="muted">Los juegos son solo tuyos: no se envía nada a ningún servidor y las mejores puntuaciones se guardan únicamente en este dispositivo y los récords de «Más juegos» van cifrados con tus datos de la app.</p></section>');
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
  else if (id === "mas") renderMas();
}
function renderAllNew() {
  ["menu", "palabra", "ahorcado", "calculo", "simon", "tres", "mas"].forEach(renderNewGame);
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


/* ---------- Más juegos (test.148) ----------
   Cuarenta juegos generales aprobados por Josemi más seis
   extras a criterio propio: torre de Hanói, luces fuera,
   caza números, busca el tesoro, cadena de palabras y busca
   la diferencia. Todo local, sin dinero real ni apuestas
   (blackjack y póker de dados solo con puntos), nombres
   propios sin marcas ajenas, controles táctiles de al menos
   44 px, pausa y reiniciar en cada juego. Los récords se
   guardan cifrados con los datos de la app (deps
   gamesRecords/onGamesRecords); sin esa vía quedan solo en
   memoria y se declara en pantalla. */
var MAS_JUEGOS = [
  ["g2048","🔢","2048","Desliza y suma fichas iguales hasta llegar a 2048"],
  ["buscaminas","💣","Buscaminas","Descubre casillas sin pisar las minas"],
  ["solitario","🃏","Solitario","El solitario de cartas de siempre, a tu ritmo"],
  ["ajedrez","♟️","Ajedrez contra la app","Tres niveles: fácil, normal y difícil"],
  ["damas","⚫","Damas","Damas contra la app, con capturas"],
  ["parchis","🎲","Parchís simplificado","Dos fichas por jugador y a llegar a casa"],
  ["oca","🦢","La oca","De oca a oca contra la app"],
  ["serpientes","🐍","Serpientes y escaleras","Sube escaleras y evita las serpientes"],
  ["bloques","🧱","Bloques que caen","Piezas que caen: completa líneas"],
  ["snake","🐛","Snake","La serpiente que crece comiendo"],
  ["pinball","🕹️","Pinball sencillo","Paletas, rebotes y puntos"],
  ["deslizable","🧩","Rompecabezas deslizable","Ordena las fichas deslizando"],
  ["colorear","🎨","Colorear por números","Pinta cada número de su color"],
  ["laberinto","🌀","Laberinto diario","Un laberinto nuevo cada día"],
  ["reflejos","⚡","Reflejos","Toca en cuanto se ponga verde"],
  ["conecta4","🔴","Conecta 4","Cuatro en línea contra la app"],
  ["flota","🚢","Hundir la flota","Encuentra los barcos de la app"],
  ["domino","🁢","Dominó","Dominó contra la app"],
  ["bingo","🎱","Bingo","Tu cartón contra el bombo"],
  ["ruleta","🎡","Ruleta de frases","Gira y te toca una frase y un reto"],
  ["premios","🏆","Escalera de premios","Preguntas con comodines, sin dinero"],
  ["ppt","✂️","Piedra, papel o tijera","Al mejor de rondas contra la app"],
  ["yatzy","🎲","Yatzy de dados","Cinco dados y categorías que puntuar"],
  ["pokerdados","🃏","Póker de dados","Solo puntos: la mejor mano de dados"],
  ["blackjack","🂡","Blackjack de puntos","21 con puntos, nunca dinero"],
  ["memoriacolores","🌈","Memoria visual de colores","Repite la secuencia de colores"],
  ["fruta","🍎","Atrapa la fruta","Mueve la cesta y atrapa la fruta"],
  ["carrera","🏎️","Carrera esquivando","Esquiva el tráfico por carriles"],
  ["pajaro","🐦","Pájaro entre tuberías","Toca para volar entre tuberías"],
  ["ladrillos","🧱","Rompe ladrillos","Pala, bola y muro de ladrillos"],
  ["sopageneral","🔎","Sopa de letras general","Palabras escondidas de cada día"],
  ["crucidiario","✏️","Crucigrama diario","Un crucigrama breve cada día"],
  ["kakuro","➕","Kakuro","Sumas cruzadas en la rejilla"],
  ["nonograma","⬛","Nonogramas","Dibuja con las pistas de filas y columnas"],
  ["tangram","🔺","Tangram","Coloca las piezas en la silueta"],
  ["cubos","🧊","Cubos de colores","Reproduce el patrón de colores"],
  ["torres","🏰","Defensa de torres","Torres contra oleadas sencillas"],
  ["globos","🎈","Caza globos","Explota globos antes de que escapen"],
  ["piano","🎹","Piano guiado","Toca la melodía siguiendo las teclas"],
  ["dibujo","✏️","Dibujo libre","Dibuja con el dedo y guarda tu obra"],
  ["hanoi","🗼","Torre de Hanói","Mueve la torre disco a disco (extra)"],
  ["luces","💡","Luces fuera","Apaga todas las luces (extra)"],
  ["cazanumeros","🔢","Caza números","Toca del 1 al 20 lo más rápido (extra)"],
  ["tesoro","🗺️","Busca el tesoro","Frío, caliente… encuentra el tesoro (extra)"],
  ["cadena","🔗","Cadena de palabras","Encadena palabras con la app (extra)"],
  ["diferencia","👀","Busca la diferencia","Encuentra el emoji distinto (extra)"]
].map(function (j) {
  return { id: j[0], icon: j[1], nombre: j[2], desc: j[3] };
});
function masInfo(id) {
  var found = null;
  MAS_JUEGOS.forEach(function (j) { if (j.id === id) found = j; });
  return found;
}
function masRecordsNormalizar(raw) {
  var out = {};
  if (!raw || typeof raw !== "object") return out;
  MAS_JUEGOS.forEach(function (j) {
    var r = raw[j.id];
    if (r && typeof r === "object") {
      out[j.id] = {
        partidas: Math.max(0, Number(r.partidas) || 0),
        victorias: Math.max(0, Number(r.victorias) || 0),
        mejor: Number.isFinite(Number(r.mejor))
          ? Number(r.mejor) : null
      };
    }
  });
  return out;
}
function masEnsure() {
  ensureState();
  if (!state.mas) {
    state.mas = { juego: null, d: {}, msg: "", error: "",
      paused: false, recorded: false, timer: null,
      records: masRecordsNormalizar(api.gamesRecords),
      recordsNote: api.onGamesRecords ? "" :
        "Los récords de esta sesión no se guardarán: falta " +
        "la vía cifrada de la app." };
  }
  return state.mas;
}
function masStopTimer() {
  var m = state && state.mas;
  if (m && m.timer != null) {
    clearInterval(m.timer);
    m.timer = null;
  }
}
function masRecord(score, win) {
  var m = masEnsure();
  if (m.recorded || !m.juego) return;
  m.recorded = true;
  var r = m.records[m.juego] ||
    { partidas: 0, victorias: 0, mejor: null };
  r.partidas++;
  if (win) r.victorias++;
  if (score != null && Number.isFinite(score) &&
      (r.mejor === null || score > r.mejor)) r.mejor = score;
  m.records[m.juego] = r;
  if (api.onGamesRecords) {
    try {
      var p = api.onGamesRecords(
        JSON.parse(JSON.stringify(m.records)));
      if (p && p.catch) p.catch(function () {
        m.error = "No se pudo guardar el récord cifrado; " +
          "sigue en esta sesión.";
        renderMas();
      });
    } catch (e) {
      m.error = "No se pudo guardar el récord cifrado; " +
        "sigue en esta sesión.";
    }
  }
}
function masFinish(score, win, msg) {
  var m = masEnsure();
  masStopTimer();
  m.d.finished = true;
  m.msg = msg;
  masRecord(score, win);
  toast(msg);
}
function masBtn(action, value, label, cls) {
  return '<button type="button" class="btn ' +
    (cls || "secondary") + '" data-games-action="mas" ' +
    'data-mas-action="' + esc(action) + '" data-value="' +
    esc(value == null ? "" : value) +
    '" style="min-height:44px">' + label + "</button>";
}
function masGrid(cells, cols, cellHtml) {
  return '<div class="mas-grid" style="display:grid;' +
    "grid-template-columns:repeat(" + cols +
    ',minmax(0,1fr));gap:4px;max-width:420px;margin:0 auto">' +
    cells.map(cellHtml).join("") + "</div>";
}
function masCellBtn(action, value, label, style, disabled) {
  return '<button type="button" data-games-action="mas" ' +
    'data-mas-action="' + esc(action) + '" data-value="' +
    esc(value) + '" style="min-height:44px;min-width:0;' +
    "padding:2px;font-size:17px;border-radius:8px;" +
    (style || "") + '"' + (disabled ? " disabled" : "") +
    ">" + label + "</button>";
}
function masRand(n) { return Math.floor(Math.random() * n); }
function masSeeded(seedText) {
  var h = 2166136261;
  for (var i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h ^= h >>> 13;
    return ((h >>> 0) % 100000) / 100000;
  };
}
var MAS_INIT = {}, MAS_RENDER = {}, MAS_ACT = {};

/* 2048 */
MAS_INIT.g2048 = function () {
  var b = new Array(16).fill(0);
  var d = { board: b, score: 0, finished: false };
  mas2048Add(d); mas2048Add(d);
  return d;
};
function mas2048Add(d) {
  var empty = [];
  d.board.forEach(function (v, i) { if (!v) empty.push(i); });
  if (empty.length) {
    d.board[empty[masRand(empty.length)]] =
      Math.random() < 0.9 ? 2 : 4;
  }
}
function mas2048Line(line) {
  var vals = line.filter(Boolean), out = [], gained = 0;
  for (var i = 0; i < vals.length; i++) {
    if (vals[i] === vals[i + 1]) {
      out.push(vals[i] * 2); gained += vals[i] * 2; i++;
    } else out.push(vals[i]);
  }
  while (out.length < 4) out.push(0);
  return { line: out, gained: gained };
}
function mas2048Move(d, dir) {
  var before = d.board.join(","), gained = 0;
  for (var k = 0; k < 4; k++) {
    var idx = [];
    for (var i = 0; i < 4; i++) {
      if (dir === "left") idx.push(k * 4 + i);
      else if (dir === "right") idx.push(k * 4 + (3 - i));
      else if (dir === "up") idx.push(i * 4 + k);
      else idx.push((3 - i) * 4 + k);
    }
    var res = mas2048Line(idx.map(function (x) {
      return d.board[x];
    }));
    gained += res.gained;
    idx.forEach(function (x, i2) { d.board[x] = res.line[i2]; });
  }
  if (d.board.join(",") === before) return false;
  d.score += gained;
  mas2048Add(d);
  return true;
}
MAS_RENDER.g2048 = function (d) {
  var colors = { 2:"#eee4da",4:"#ede0c8",8:"#f2b179",
    16:"#f59563",32:"#f67c5f",64:"#f65e3b",128:"#edcf72",
    256:"#edcc61",512:"#edc850",1024:"#edc53f",2048:"#edc22e" };
  return "<p><b>Puntos: " + d.score + "</b></p>" +
    masGrid(d.board, 4, function (v) {
      return '<span style="min-height:56px;display:grid;' +
        "place-items:center;border-radius:8px;font-weight:800;" +
        "background:" + (colors[v] || "#cdc1b4") +
        ';color:#5b4a3a">' + (v || "") + "</span>";
    }) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:12px;flex-wrap:wrap">' +
    masBtn("move", "up", "⬆️") + masBtn("move", "left", "⬅️") +
    masBtn("move", "down", "⬇️") + masBtn("move", "right", "➡️") +
    "</div>";
};
MAS_ACT.g2048 = function (action, value, d) {
  if (action !== "move" || d.finished) return;
  if (!mas2048Move(d, value)) {
    state.mas.msg = "Ese movimiento no cambia el tablero.";
    return;
  }
  state.mas.msg = "";
  if (d.board.indexOf(2048) >= 0 && !d.won) {
    d.won = true;
    masFinish(d.score, true,
      "🎉 ¡Has llegado a 2048 con " + d.score + " puntos!");
    return;
  }
  var moves = ["up", "down", "left", "right"].some(
    function (dir) {
      var copy = { board: d.board.slice(), score: 0 };
      return mas2048Move(copy, dir);
    });
  if (!moves) {
    masFinish(d.score, false,
      "Sin movimientos: " + d.score + " puntos.");
  }
};

/* Buscaminas */
MAS_INIT.buscaminas = function () {
  var mines = {};
  while (Object.keys(mines).length < 10) {
    mines[masRand(64)] = true;
  }
  return { mines: mines, open: {}, flags: {}, flagMode: false,
    finished: false };
};
function masMineCount(d, i) {
  var r = Math.floor(i / 8), c = i % 8, n = 0;
  for (var dr = -1; dr <= 1; dr++) {
    for (var dc = -1; dc <= 1; dc++) {
      var rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 &&
          d.mines[rr * 8 + cc]) n++;
    }
  }
  return n;
}
function masMineOpen(d, i) {
  if (d.open[i] || d.flags[i]) return;
  d.open[i] = true;
  if (masMineCount(d, i) === 0 && !d.mines[i]) {
    var r = Math.floor(i / 8), c = i % 8;
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        var rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          masMineOpen(d, rr * 8 + cc);
        }
      }
    }
  }
}
MAS_RENDER.buscaminas = function (d) {
  var cells = [];
  for (var i = 0; i < 64; i++) cells.push(i);
  return '<p class="muted">10 minas. Toca para descubrir; ' +
    "activa 🚩 para marcar.</p>" +
    '<div class="toolbar">' +
    masBtn("flagmode", "", d.flagMode
      ? "🚩 Marcando (toca para descubrir)"
      : "🚩 Marcar minas", d.flagMode ? "primary" : "secondary") +
    "</div>" +
    masGrid(cells, 8, function (i) {
      var label = "", style = "background:var(--surface2)";
      if (d.flags[i] && !d.open[i]) label = "🚩";
      if (d.open[i]) {
        style = "background:#e8e0d0;color:#333";
        label = d.mines[i] ? "💣"
          : (masMineCount(d, i) || "");
      }
      if (d.finished && d.mines[i] && !d.open[i]) label = "💣";
      return masCellBtn("cell", i, label, style, d.finished);
    });
};
MAS_ACT.buscaminas = function (action, value, d) {
  if (d.finished) return;
  if (action === "flagmode") { d.flagMode = !d.flagMode; return; }
  if (action !== "cell") return;
  var i = Number(value);
  if (d.flagMode) {
    if (!d.open[i]) d.flags[i] = !d.flags[i];
    return;
  }
  if (d.mines[i]) {
    d.open[i] = true;
    masFinish(Object.keys(d.open).length, false,
      "💥 ¡Mina! Has descubierto " +
      Object.keys(d.open).length + " casillas.");
    return;
  }
  masMineOpen(d, i);
  if (Object.keys(d.open).length >= 54) {
    masFinish(54, true, "🎉 ¡Campo limpio sin pisar minas!");
  }
};

/* Ajedrez contra la app */
var MAS_CHESS_VAL = { p: 100, n: 320, b: 330, r: 500,
  q: 900, k: 20000 };
var MAS_CHESS_GLYPH = { K:"♔",Q:"♕",R:"♖",B:"♗",N:"♘",P:"♙",
  k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟" };
MAS_INIT.ajedrez = function () {
  return { board: ("rnbqkbnrpppppppp" + " ".repeat(32) +
      "PPPPPPPPRNBQKBNR").split(""),
    turn: "w", sel: -1, level: 2, finished: false,
    castling: { K: true, Q: true, k: true, q: true },
    ep: -1, half: 0 };
};
function masChessColor(p) {
  return p === " " ? "" : (p === p.toUpperCase() ? "w" : "b");
}
function masChessMoves(d, color, pseudo) {
  var moves = [];
  function inside(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  function add(from, to, extra) {
    moves.push(Object.assign({ from: from, to: to }, extra || {}));
  }
  for (var i = 0; i < 64; i++) {
    var p = d.board[i];
    if (masChessColor(p) !== color) continue;
    var r = Math.floor(i / 8), c = i % 8, t = p.toLowerCase();
    if (t === "p") {
      var dir = color === "w" ? -1 : 1;
      var startRow = color === "w" ? 6 : 1;
      var promoRow = color === "w" ? 0 : 7;
      if (inside(r + dir, c) && d.board[(r + dir) * 8 + c] === " ") {
        add(i, (r + dir) * 8 + c,
          r + dir === promoRow ? { promo: "q" } : null);
        if (r === startRow &&
            d.board[(r + 2 * dir) * 8 + c] === " ") {
          add(i, (r + 2 * dir) * 8 + c, { dbl: true });
        }
      }
      [-1, 1].forEach(function (dc) {
        var rr = r + dir, cc = c + dc;
        if (!inside(rr, cc)) return;
        var to = rr * 8 + cc;
        if (masChessColor(d.board[to]) &&
            masChessColor(d.board[to]) !== color) {
          add(i, to, rr === promoRow ? { promo: "q" } : null);
        } else if (to === d.ep) add(i, to, { ep: true });
      });
    } else if (t === "n" || t === "k") {
      var deltas = t === "n"
        ? [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
        : [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
      deltas.forEach(function (dd) {
        var rr = r + dd[0], cc = c + dd[1];
        if (inside(rr, cc) &&
            masChessColor(d.board[rr * 8 + cc]) !== color) {
          add(i, rr * 8 + cc);
        }
      });
      if (t === "k" && !pseudo) {
        var home = color === "w" ? 60 : 4;
        if (i === home && !masChessAttacked(d, home, color)) {
          var ks = color === "w" ? "K" : "k";
          var qs = color === "w" ? "Q" : "q";
          if (d.castling[ks] && d.board[home + 1] === " " &&
              d.board[home + 2] === " " &&
              !masChessAttacked(d, home + 1, color) &&
              !masChessAttacked(d, home + 2, color)) {
            add(i, home + 2, { castle: "K" });
          }
          if (d.castling[qs] && d.board[home - 1] === " " &&
              d.board[home - 2] === " " &&
              d.board[home - 3] === " " &&
              !masChessAttacked(d, home - 1, color) &&
              !masChessAttacked(d, home - 2, color)) {
            add(i, home - 2, { castle: "Q" });
          }
        }
      }
    } else {
      var dirs = t === "b" ? [[-1,-1],[-1,1],[1,-1],[1,1]]
        : t === "r" ? [[-1,0],[1,0],[0,-1],[0,1]]
        : [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
      dirs.forEach(function (dd) {
        var rr = r, cc = c;
        while (true) {
          rr += dd[0]; cc += dd[1];
          if (!inside(rr, cc)) break;
          var to = rr * 8 + cc;
          if (masChessColor(d.board[to]) === color) break;
          add(i, to);
          if (d.board[to] !== " ") break;
        }
      });
    }
  }
  if (pseudo) return moves;
  return moves.filter(function (m) {
    var copy = masChessApply(d, m, true);
    var king = copy.board.indexOf(color === "w" ? "K" : "k");
    return !masChessAttacked(copy, king, color);
  });
}
function masChessAttacked(d, square, color) {
  var enemy = color === "w" ? "b" : "w";
  return masChessMoves(d, enemy, true).some(function (m) {
    return m.to === square;
  });
}
function masChessApply(d, m, cloneOnly) {
  var nd = cloneOnly ? {
    board: d.board.slice(), turn: d.turn, sel: -1,
    level: d.level, finished: false,
    castling: Object.assign({}, d.castling), ep: -1,
    half: d.half
  } : d;
  var p = nd.board[m.from];
  nd.ep = m.dbl ? (m.from + m.to) / 2 : -1;
  nd.board[m.to] = m.promo
    ? (masChessColor(p) === "w" ? "Q" : "q") : p;
  nd.board[m.from] = " ";
  if (m.ep) nd.board[m.to + (masChessColor(p) === "w" ? 8 : -8)] = " ";
  if (m.castle === "K") {
    nd.board[m.to - 1] = nd.board[m.to + 1];
    nd.board[m.to + 1] = " ";
  }
  if (m.castle === "Q") {
    nd.board[m.to + 1] = nd.board[m.to - 2];
    nd.board[m.to - 2] = " ";
  }
  if (p === "K") { nd.castling.K = false; nd.castling.Q = false; }
  if (p === "k") { nd.castling.k = false; nd.castling.q = false; }
  [[63,"K"],[56,"Q"],[7,"k"],[0,"q"]].forEach(function (x) {
    if (m.from === x[0] || m.to === x[0]) nd.castling[x[1]] = false;
  });
  return nd;
}
function masChessEval(d) {
  var score = 0;
  d.board.forEach(function (p, i) {
    if (p === " ") return;
    var v = MAS_CHESS_VAL[p.toLowerCase()];
    var r = Math.floor(i / 8), c = i % 8;
    var center = (3.5 - Math.abs(3.5 - r)) +
      (3.5 - Math.abs(3.5 - c));
    v += center * 2;
    score += masChessColor(p) === "b" ? v : -v;
  });
  return score;
}
function masChessSearch(d, depth, alpha, beta, color) {
  var moves = masChessMoves(d, color);
  if (!moves.length) {
    var king = d.board.indexOf(color === "w" ? "K" : "k");
    if (masChessAttacked(d, king, color)) {
      return color === "b" ? -99999 - depth : 99999 + depth;
    }
    return 0;
  }
  if (depth === 0) return masChessEval(d);
  moves.sort(function (a, b) {
    return (MAS_CHESS_VAL[(d.board[b.to] || " ").toLowerCase()] || 0) -
      (MAS_CHESS_VAL[(d.board[a.to] || " ").toLowerCase()] || 0);
  });
  var enemy = color === "w" ? "b" : "w";
  if (color === "b") {
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      best = Math.max(best, masChessSearch(
        masChessApply(d, moves[i], true), depth - 1,
        alpha, beta, enemy));
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }
  var bestW = Infinity;
  for (var j = 0; j < moves.length; j++) {
    bestW = Math.min(bestW, masChessSearch(
      masChessApply(d, moves[j], true), depth - 1,
      alpha, beta, enemy));
    beta = Math.min(beta, bestW);
    if (beta <= alpha) break;
  }
  return bestW;
}
function masChessAi(d) {
  var moves = masChessMoves(d, "b");
  if (!moves.length) return null;
  if (d.level === 1 && Math.random() < 0.55) {
    return moves[masRand(moves.length)];
  }
  var depth = d.level === 1 ? 1 : d.level === 2 ? 2 : 3;
  var best = null, bestScore = -Infinity;
  moves.forEach(function (m) {
    var s = masChessSearch(masChessApply(d, m, true),
      depth - 1, -Infinity, Infinity, "w") +
      (d.level === 1 ? Math.random() * 60 : 0);
    if (s > bestScore) { bestScore = s; best = m; }
  });
  return best;
}
function masChessEndCheck(d) {
  var moves = masChessMoves(d, d.turn);
  if (moves.length) return false;
  var king = d.board.indexOf(d.turn === "w" ? "K" : "k");
  if (masChessAttacked(d, king, d.turn)) {
    masFinish(d.turn === "b" ? 100 : 0, d.turn === "b",
      d.turn === "b"
        ? "🎉 ¡Jaque mate! Has ganado a la app."
        : "♚ Jaque mate de la app. ¡A por la revancha!");
  } else {
    masFinish(50, false, "🤝 Tablas por rey ahogado.");
  }
  return true;
}
MAS_RENDER.ajedrez = function (d) {
  var targets = {};
  if (d.sel >= 0) {
    masChessMoves(d, "w").forEach(function (m) {
      if (m.from === d.sel) targets[m.to] = true;
    });
  }
  var cells = [];
  for (var i = 0; i < 64; i++) cells.push(i);
  return '<div class="toolbar" style="flex-wrap:wrap">' +
    [1, 2, 3].map(function (n) {
      return masBtn("level", n,
        ["", "Fácil", "Normal", "Difícil"][n],
        d.level === n ? "primary" : "secondary");
    }).join("") + "</div>" +
    "<p class=\"muted\">Juegas con blancas. Toca una pieza y " +
    "después su casilla. La coronación es a dama.</p>" +
    masGrid(cells, 8, function (i) {
      var r = Math.floor(i / 8), c = i % 8;
      var bg = (r + c) % 2 ? "#b58863" : "#f0d9b5";
      if (i === d.sel) bg = "#f6f669";
      else if (targets[i]) bg = "#a9c98a";
      return masCellBtn("cell", i,
        MAS_CHESS_GLYPH[d.board[i]] || "",
        "background:" + bg + ";font-size:26px;color:#222",
        d.finished || d.turn !== "w");
    });
};
MAS_ACT.ajedrez = function (action, value, d) {
  if (action === "level") {
    var level = Number(value);
    var fresh = MAS_INIT.ajedrez();
    fresh.level = level;
    state.mas.d = fresh;
    state.mas.recorded = false;
    state.mas.msg = "Nivel " +
      ["", "fácil", "normal", "difícil"][level] +
      ": partida nueva.";
    return;
  }
  if (action !== "cell" || d.finished || d.turn !== "w") return;
  var i = Number(value);
  if (d.sel >= 0) {
    var move = masChessMoves(d, "w").filter(function (m) {
      return m.from === d.sel && m.to === i;
    })[0];
    if (move) {
      masChessApply(d, move);
      d.sel = -1;
      d.turn = "b";
      if (masChessEndCheck(d)) return;
      var ai = masChessAi(d);
      if (ai) masChessApply(d, ai);
      d.turn = "w";
      masChessEndCheck(d);
      return;
    }
  }
  d.sel = masChessColor(d.board[i]) === "w" ? i : -1;
};

/* Damas */
MAS_INIT.damas = function () {
  var b = new Array(64).fill("");
  for (var i = 0; i < 64; i++) {
    var r = Math.floor(i / 8), c = i % 8;
    if ((r + c) % 2 === 1 && r < 3) b[i] = "b";
    if ((r + c) % 2 === 1 && r > 4) b[i] = "w";
  }
  return { board: b, sel: -1, finished: false };
};
function masDamasMoves(d, color) {
  var moves = [], captures = [];
  var dirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
  for (var i = 0; i < 64; i++) {
    var p = d.board[i];
    if (!p || p.toLowerCase() !== color) continue;
    var king = p === p.toUpperCase();
    var r = Math.floor(i / 8), c = i % 8;
    dirs.forEach(function (dd) {
      if (!king && ((color === "w" && dd[0] > 0) ||
          (color === "b" && dd[0] < 0))) {
        /* captura hacia atrás también permitida abajo */
      }
      var r1 = r + dd[0], c1 = c + dd[1];
      var r2 = r + 2 * dd[0], c2 = c + 2 * dd[1];
      if (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8) {
        var mid = d.board[r1 * 8 + c1];
        if (mid && mid.toLowerCase() !== color &&
            !d.board[r2 * 8 + c2]) {
          captures.push({ from: i, to: r2 * 8 + c2,
            capture: r1 * 8 + c1 });
        }
      }
      if (king || (color === "w" ? dd[0] < 0 : dd[0] > 0)) {
        if (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8 &&
            !d.board[r1 * 8 + c1]) {
          moves.push({ from: i, to: r1 * 8 + c1 });
        }
      }
    });
  }
  return captures.length ? captures : moves;
}
function masDamasApply(d, m) {
  var p = d.board[m.from];
  d.board[m.from] = "";
  if (m.capture != null) d.board[m.capture] = "";
  var r = Math.floor(m.to / 8);
  if ((p === "w" && r === 0) || (p === "b" && r === 7)) {
    p = p.toUpperCase();
  }
  d.board[m.to] = p;
}
MAS_RENDER.damas = function (d) {
  var targets = {};
  if (d.sel >= 0) {
    masDamasMoves(d, "w").forEach(function (m) {
      if (m.from === d.sel) targets[m.to] = true;
    });
  }
  var cells = [];
  for (var i = 0; i < 64; i++) cells.push(i);
  var glyph = { w: "⚪", W: "👑", b: "⚫", B: "♛" };
  return '<p class="muted">Tus fichas son las blancas. ' +
    "Capturar es obligatorio si puedes.</p>" +
    masGrid(cells, 8, function (i) {
      var r = Math.floor(i / 8), c = i % 8;
      var bg = (r + c) % 2 ? "#8a5a3b" : "#ecd8b8";
      if (i === d.sel) bg = "#f6f669";
      else if (targets[i]) bg = "#a9c98a";
      return masCellBtn("cell", i, glyph[d.board[i]] || "",
        "background:" + bg + ";font-size:22px", d.finished);
    });
};
MAS_ACT.damas = function (action, value, d) {
  if (action !== "cell" || d.finished) return;
  var i = Number(value);
  if (d.sel >= 0) {
    var move = masDamasMoves(d, "w").filter(function (m) {
      return m.from === d.sel && m.to === i;
    })[0];
    if (move) {
      masDamasApply(d, move);
      d.sel = -1;
      var aiMoves = masDamasMoves(d, "b");
      if (!aiMoves.length) {
        masFinish(100, true, "🎉 ¡Has ganado a las damas!");
        return;
      }
      var caps = aiMoves.filter(function (m) {
        return m.capture != null;
      });
      masDamasApply(d, (caps.length ? caps : aiMoves)[
        masRand((caps.length ? caps : aiMoves).length)]);
      if (!masDamasMoves(d, "w").length) {
        masFinish(0, false, "La app gana a las damas.");
      }
      return;
    }
  }
  d.sel = d.board[i] && d.board[i].toLowerCase() === "w"
    ? i : -1;
};

/* Conecta 4 */
MAS_INIT.conecta4 = function () {
  return { board: new Array(42).fill(""), finished: false };
};
function masC4Drop(board, col, who) {
  for (var r = 5; r >= 0; r--) {
    if (!board[r * 7 + col]) {
      board[r * 7 + col] = who;
      return r * 7 + col;
    }
  }
  return -1;
}
function masC4Win(board, who) {
  var dirs = [[0,1],[1,0],[1,1],[1,-1]];
  for (var i = 0; i < 42; i++) {
    if (board[i] !== who) continue;
    var r = Math.floor(i / 7), c = i % 7;
    for (var k = 0; k < dirs.length; k++) {
      var ok = true;
      for (var s = 1; s < 4; s++) {
        var rr = r + dirs[k][0] * s, cc = c + dirs[k][1] * s;
        if (rr < 0 || rr > 5 || cc < 0 || cc > 6 ||
            board[rr * 7 + cc] !== who) { ok = false; break; }
      }
      if (ok) return true;
    }
  }
  return false;
}
MAS_RENDER.conecta4 = function (d) {
  var cells = [];
  for (var i = 0; i < 42; i++) cells.push(i);
  return '<p class="muted">Toca una columna para soltar tu ' +
    "ficha 🔴.</p>" +
    masGrid([0,1,2,3,4,5,6], 7, function (c) {
      return masCellBtn("col", c, "⬇️",
        "background:var(--surface2)", d.finished);
    }) +
    masGrid(cells, 7, function (i) {
      return '<span style="min-height:44px;display:grid;' +
        "place-items:center;font-size:24px;background:#2b5ea7;" +
        'border-radius:8px">' +
        (d.board[i] === "w" ? "🔴" : d.board[i] === "b"
          ? "🟡" : "⚪") + "</span>";
    });
};
MAS_ACT.conecta4 = function (action, value, d) {
  if (action !== "col" || d.finished) return;
  if (masC4Drop(d.board, Number(value), "w") < 0) {
    state.mas.msg = "Esa columna está llena.";
    return;
  }
  if (masC4Win(d.board, "w")) {
    masFinish(100, true, "🎉 ¡Cuatro en línea! Has ganado.");
    return;
  }
  var cols = [0,1,2,3,4,5,6].filter(function (c) {
    return !d.board[c];
  });
  if (!cols.length) {
    masFinish(50, false, "🤝 Tablero lleno: empate.");
    return;
  }
  function winningCol(who) {
    var found = -1;
    cols.forEach(function (c) {
      var copy = d.board.slice();
      masC4Drop(copy, c, who);
      if (masC4Win(copy, who)) found = c;
    });
    return found;
  }
  var col = winningCol("b");
  if (col < 0) col = winningCol("w");
  if (col < 0) col = cols.indexOf(3) >= 0 && Math.random() < 0.6
    ? 3 : cols[masRand(cols.length)];
  masC4Drop(d.board, col, "b");
  if (masC4Win(d.board, "b")) {
    masFinish(0, false, "🟡 La app conecta cuatro.");
  }
};

/* Hundir la flota */
MAS_INIT.flota = function () {
  function place() {
    var ships = {}, sizes = [4, 3, 3, 2];
    sizes.forEach(function (size) {
      var placed = false, guard = 0;
      while (!placed && guard++ < 200) {
        var horiz = Math.random() < 0.5;
        var r = masRand(8), c = masRand(8), cells = [], ok = true;
        for (var s = 0; s < size; s++) {
          var rr = r + (horiz ? 0 : s), cc = c + (horiz ? s : 0);
          if (rr > 7 || cc > 7 || ships[rr * 8 + cc]) {
            ok = false; break;
          }
          cells.push(rr * 8 + cc);
        }
        if (ok) {
          cells.forEach(function (x) { ships[x] = size; });
          placed = true;
        }
      }
    });
    return ships;
  }
  return { enemy: place(), mine: place(), shots: {},
    enemyShots: {}, finished: false };
};
MAS_RENDER.flota = function (d) {
  var cells = [];
  for (var i = 0; i < 64; i++) cells.push(i);
  var hits = Object.keys(d.shots).filter(function (i) {
    return d.enemy[i];
  }).length;
  var myHits = Object.keys(d.enemyShots).filter(function (i) {
    return d.mine[i];
  }).length;
  return "<p><b>Tus impactos: " + hits + "/12 · Impactos de " +
    "la app: " + myHits + "/12</b></p>" +
    '<p class="muted">Toca el mar enemigo para disparar:</p>' +
    masGrid(cells, 8, function (i) {
      var label = "🌊";
      if (d.shots[i]) label = d.enemy[i] ? "💥" : "⚪";
      return masCellBtn("shot", i, label,
        "background:#bcd8f0", d.finished || !!d.shots[i]);
    }) +
    '<p class="muted" style="margin-top:10px">Tu flota:</p>' +
    masGrid(cells, 8, function (i) {
      var label = d.mine[i] ? "🚢" : "🌊";
      if (d.enemyShots[i]) label = d.mine[i] ? "💥" : "⚪";
      return '<span style="min-height:34px;display:grid;' +
        "place-items:center;background:#dcebf7;" +
        'border-radius:6px">' + label + "</span>";
    });
};
MAS_ACT.flota = function (action, value, d) {
  if (action !== "shot" || d.finished) return;
  var i = Number(value);
  if (d.shots[i]) return;
  d.shots[i] = true;
  state.mas.msg = d.enemy[i] ? "💥 ¡Tocado!" : "🌊 Agua.";
  var hits = Object.keys(d.shots).filter(function (x) {
    return d.enemy[x];
  }).length;
  if (hits >= 12) {
    masFinish(100, true, "🎉 ¡Flota enemiga hundida!");
    return;
  }
  var options = [];
  for (var k = 0; k < 64; k++) {
    if (!d.enemyShots[k]) options.push(k);
  }
  var smart = options.filter(function (x) {
    var r = Math.floor(x / 8), c = x % 8;
    return [[1,0],[-1,0],[0,1],[0,-1]].some(function (dd) {
      var rr = r + dd[0], cc = c + dd[1];
      return rr >= 0 && rr < 8 && cc >= 0 && cc < 8 &&
        d.enemyShots[rr * 8 + cc] && d.mine[rr * 8 + cc];
    });
  });
  var pool = smart.length && Math.random() < 0.8 ? smart : options;
  d.enemyShots[pool[masRand(pool.length)]] = true;
  var myHits = Object.keys(d.enemyShots).filter(function (x) {
    return d.mine[x];
  }).length;
  if (myHits >= 12) {
    masFinish(hits, false, "🚢 La app ha hundido tu flota.");
  }
};

/* Solitario (Klondike simplificado y jugable) */
var MAS_SUITS = ["♠", "♥", "♦", "♣"];
function masCardLabel(card) {
  if (!card) return "";
  var ranks = ["A","2","3","4","5","6","7","8","9","10",
    "J","Q","K"];
  return ranks[card.rank - 1] + MAS_SUITS[card.suit];
}
function masCardRed(card) {
  return card.suit === 1 || card.suit === 2;
}
MAS_INIT.solitario = function () {
  var deck = [];
  for (var s = 0; s < 4; s++) {
    for (var r = 1; r <= 13; r++) deck.push({ suit: s, rank: r });
  }
  deck = shuffled(deck);
  var tableau = [];
  for (var col = 0; col < 7; col++) {
    var pile = [];
    for (var k = 0; k <= col; k++) {
      var card = deck.pop();
      card.up = k === col;
      pile.push(card);
    }
    tableau.push(pile);
  }
  return { stock: deck, waste: [], foundations: [[],[],[],[]],
    tableau: tableau, sel: null, moves: 0, finished: false };
};
function masSolCanTableau(card, pile) {
  if (!pile.length) return card.rank === 13;
  var top = pile[pile.length - 1];
  return top.up && masCardRed(top) !== masCardRed(card) &&
    top.rank === card.rank + 1;
}
function masSolCanFoundation(card, pile, suit) {
  if (card.suit !== suit) return false;
  return pile.length ? pile[pile.length - 1].rank === card.rank - 1
    : card.rank === 1;
}
function masSolFlip(d) {
  d.tableau.forEach(function (pile) {
    if (pile.length) pile[pile.length - 1].up = true;
  });
  if (d.foundations.reduce(function (n, p) {
    return n + p.length;
  }, 0) >= 52) {
    masFinish(1000 - d.moves, true,
      "🎉 ¡Solitario completado en " + d.moves + " movimientos!");
  }
}
MAS_RENDER.solitario = function (d) {
  function cardHtml(card, action, value, selected) {
    if (!card) {
      return masCellBtn(action, value, "·",
        "background:var(--surface2);min-height:52px", false);
    }
    if (!card.up) {
      return '<span style="min-height:52px;display:grid;' +
        "place-items:center;background:#7a4a8c;color:#fff;" +
        'border-radius:8px">🂠</span>';
    }
    return masCellBtn(action, value, masCardLabel(card),
      "background:" + (selected ? "#f6f669" : "#fff") +
      ";color:" + (masCardRed(card) ? "#c62828" : "#222") +
      ";min-height:52px;font-weight:700;border:1px solid #ccc",
      false);
  }
  var html = "<p><b>Movimientos: " + d.moves + "</b> · " +
    "Toca una carta y después dónde va. Toca el mazo para " +
    "robar.</p>" +
    '<div class="toolbar" style="flex-wrap:wrap;align-items:center">' +
    masBtn("stock", "", "🂠 Mazo (" + d.stock.length + ")") +
    (d.waste.length
      ? cardHtml(d.waste[d.waste.length - 1], "waste", "",
          d.sel && d.sel.from === "waste")
      : "<span>Descarte vacío</span>") +
    masBtn("auto", "", "✨ Subir ases y doses") + "</div>" +
    '<p class="muted">Bases (toca para colocar la elegida):</p>' +
    masGrid([0,1,2,3], 4, function (s) {
      var pile = d.foundations[s];
      return cardHtml(pile[pile.length - 1] || null,
        "foundation", s, false);
    }) +
    '<p class="muted" style="margin-top:10px">Columnas:</p>' +
    '<div style="display:grid;grid-template-columns:' +
    'repeat(7,minmax(0,1fr));gap:4px">';
  d.tableau.forEach(function (pile, col) {
    html += '<div style="display:grid;gap:2px">';
    if (!pile.length) {
      html += cardHtml(null, "tableau", col, false);
    }
    pile.forEach(function (card, idx) {
      html += cardHtml(card, "tableau", col + ":" + idx,
        d.sel && d.sel.from === "tableau" &&
        d.sel.col === col && idx >= d.sel.idx);
    });
    html += "</div>";
  });
  return html + "</div>";
};
MAS_ACT.solitario = function (action, value, d) {
  if (d.finished) return;
  if (action === "stock") {
    if (d.stock.length) d.waste.push(d.stock.pop());
    else {
      d.stock = d.waste.reverse();
      d.waste = [];
      state.mas.msg = "Mazo rehecho desde el descarte.";
    }
    d.sel = null;
    d.moves++;
    return;
  }
  if (action === "auto") {
    var moved = true, guard = 0;
    while (moved && guard++ < 60) {
      moved = false;
      var sources = [];
      if (d.waste.length) sources.push({ from: "waste" });
      d.tableau.forEach(function (pile, col) {
        if (pile.length && pile[pile.length - 1].up) {
          sources.push({ from: "tableau", col: col,
            idx: pile.length - 1 });
        }
      });
      sources.forEach(function (src) {
        var card = src.from === "waste"
          ? d.waste[d.waste.length - 1]
          : d.tableau[src.col][src.idx];
        if (card && card.rank <= 2 &&
            masSolCanFoundation(card,
              d.foundations[card.suit], card.suit)) {
          if (src.from === "waste") d.waste.pop();
          else d.tableau[src.col].pop();
          d.foundations[card.suit].push(card);
          moved = true;
          d.moves++;
        }
      });
    }
    d.sel = null;
    masSolFlip(d);
    return;
  }
  if (action === "waste") {
    d.sel = d.waste.length ? { from: "waste" } : null;
    return;
  }
  if (action === "foundation") {
    var suit = Number(value);
    if (!d.sel) {
      state.mas.msg = "Elige primero una carta.";
      return;
    }
    var cardF = d.sel.from === "waste"
      ? d.waste[d.waste.length - 1]
      : (d.sel.idx === d.tableau[d.sel.col].length - 1
          ? d.tableau[d.sel.col][d.sel.idx] : null);
    if (cardF && masSolCanFoundation(cardF,
        d.foundations[suit], suit)) {
      if (d.sel.from === "waste") d.waste.pop();
      else d.tableau[d.sel.col].pop();
      d.foundations[suit].push(cardF);
      d.sel = null;
      d.moves++;
      masSolFlip(d);
    } else {
      state.mas.msg = "Esa carta no va en esa base todavía.";
    }
    return;
  }
  if (action === "tableau") {
    var parts = String(value).split(":");
    var col = Number(parts[0]);
    var idx = parts.length > 1 ? Number(parts[1]) : -1;
    if (d.sel) {
      var moving = d.sel.from === "waste"
        ? [d.waste[d.waste.length - 1]]
        : d.tableau[d.sel.col].slice(d.sel.idx);
      if (moving.length && moving[0] &&
          !(d.sel.from === "tableau" && d.sel.col === col) &&
          masSolCanTableau(moving[0], d.tableau[col])) {
        if (d.sel.from === "waste") d.waste.pop();
        else d.tableau[d.sel.col].length = d.sel.idx;
        moving.forEach(function (c) { d.tableau[col].push(c); });
        d.sel = null;
        d.moves++;
        masSolFlip(d);
        return;
      }
      state.mas.msg = "Ahí no encaja: colores alternos y " +
        "rango descendente; solo reyes a hueco vacío.";
    }
    if (idx >= 0 && d.tableau[col][idx] &&
        d.tableau[col][idx].up) {
      d.sel = { from: "tableau", col: col, idx: idx };
    } else d.sel = null;
  }
};

/* Carreras con dado: parchís, oca, serpientes */
function masDice() { return 1 + masRand(6); }
MAS_INIT.parchis = function () {
  return { mine: [-1, -1], app: [-1, -1], dice: 0,
    finished: false };
};
MAS_RENDER.parchis = function (d) {
  function track(pos, icon) {
    var cells = [];
    for (var i = 0; i < 20; i++) cells.push(i);
    return masGrid(cells, 10, function (i) {
      return '<span style="min-height:36px;display:grid;' +
        "place-items:center;background:var(--surface2);" +
        'border-radius:6px">' +
        (pos.indexOf(i) >= 0 ? icon : i + 1) + "</span>";
    });
  }
  return '<p class="muted">Parchís simplificado: 2 fichas, ' +
    "circuito de 20 y casa al llegar a 20 exacto o pasarlo. " +
    "Con un 6 sacas ficha o repites. Si caes en una ficha de " +
    "la app, la mandas a casa.</p>" +
    "<p><b>Tus fichas 🔴:</b> " + d.mine.map(function (p) {
      return p < 0 ? "en casa" : p >= 20 ? "¡meta!" : p + 1;
    }).join(" · ") + "</p>" + track(d.mine, "🔴") +
    "<p><b>Fichas de la app 🔵:</b> " + d.app.map(function (p) {
      return p < 0 ? "en casa" : p >= 20 ? "¡meta!" : p + 1;
    }).join(" · ") + "</p>" + track(d.app, "🔵") +
    '<div class="toolbar" style="margin-top:12px">' +
    masBtn("roll", "", "🎲 Tirar dado", "primary") +
    (d.dice ? "<span>Salió un <b>" + d.dice + "</b></span>" : "") +
    "</div>";
};
function masParchisMove(pos, dice, rival) {
  var options = [];
  pos.forEach(function (p, i) {
    if (p >= 20) return;
    if (p < 0) { if (dice === 6) options.push(i); }
    else options.push(i);
  });
  if (!options.length) return -1;
  options.sort(function (a, b) { return pos[b] - pos[a]; });
  var i = options[0];
  pos[i] = pos[i] < 0 ? 0 : Math.min(20, pos[i] + dice);
  rival.forEach(function (p, j) {
    if (p === pos[i] && p < 20) rival[j] = -1;
  });
  return i;
}
MAS_ACT.parchis = function (action, value, d) {
  if (action !== "roll" || d.finished) return;
  d.dice = masDice();
  var moved = masParchisMove(d.mine, d.dice, d.app);
  state.mas.msg = moved < 0
    ? "Sin 6 no sales de casa."
    : "Mueves tu ficha con un " + d.dice + ".";
  if (d.mine.every(function (p) { return p >= 20; })) {
    masFinish(100, true, "🎉 ¡Parchís ganado!");
    return;
  }
  if (d.dice === 6) {
    state.mas.msg += " ¡Seis! Repites turno.";
    return;
  }
  var appDice = masDice();
  masParchisMove(d.app, appDice, d.mine);
  state.mas.msg += " La app saca un " + appDice + ".";
  if (d.app.every(function (p) { return p >= 20; })) {
    masFinish(0, false, "🔵 La app gana al parchís.");
  }
};
var MAS_OCA = { 4: "puente", 8: "oca", 13: "oca", 17: "posada",
  22: "oca", 26: "pozo", 29: "muerte" };
MAS_INIT.oca = function () {
  return { mine: 0, app: 0, dice: 0, skip: 0, finished: false };
};
MAS_RENDER.oca = function (d) {
  var cells = [];
  for (var i = 0; i <= 30; i++) cells.push(i);
  return '<p class="muted">30 casillas: ocas que saltan, ' +
    "puente, posada que hace perder turno, pozo y muerte que " +
    "devuelve al principio. Gana quien llegue a 30.</p>" +
    masGrid(cells, 6, function (i) {
      var label = i === 0 ? "🏁" : i === 30 ? "🏆" : i;
      if (MAS_OCA[i] === "oca") label = "🦢";
      if (MAS_OCA[i] === "puente") label = "🌉";
      if (MAS_OCA[i] === "posada") label = "🏠";
      if (MAS_OCA[i] === "pozo") label = "🕳️";
      if (MAS_OCA[i] === "muerte") label = "💀";
      if (d.mine === i) label += "🔴";
      if (d.app === i) label += "🔵";
      return '<span style="min-height:44px;display:grid;' +
        "place-items:center;background:var(--surface2);" +
        'border-radius:8px;font-size:15px">' + label + "</span>";
    }) +
    '<div class="toolbar" style="margin-top:12px">' +
    masBtn("roll", "", "🎲 Tirar dado", "primary") + "</div>";
};
function masOcaMove(pos, dice) {
  pos = Math.min(30, pos + dice);
  var note = "";
  if (MAS_OCA[pos] === "oca") {
    pos = Math.min(30, pos + 5);
    note = "🦢 ¡De oca a oca y tiro porque me toca!";
  } else if (MAS_OCA[pos] === "puente") {
    pos = 12; note = "🌉 Puente: saltas a la 12.";
  } else if (MAS_OCA[pos] === "muerte") {
    pos = 0; note = "💀 ¡Muerte! Vuelves al principio.";
  } else if (MAS_OCA[pos] === "pozo") {
    pos = 20; note = "🕳️ Pozo: retrocedes a la 20.";
  } else if (MAS_OCA[pos] === "posada") {
    note = "🏠 Posada: pierdes el próximo turno.";
  }
  return { pos: pos, note: note,
    skip: MAS_OCA[pos] === "posada" };
}
MAS_ACT.oca = function (action, value, d) {
  if (action !== "roll" || d.finished) return;
  if (d.skip > 0) {
    d.skip--;
    state.mas.msg = "🏠 Estás en la posada: pierdes turno.";
  } else {
    d.dice = masDice();
    var res = masOcaMove(d.mine, d.dice);
    d.mine = res.pos;
    if (res.skip) d.skip = 1;
    state.mas.msg = "Sacas un " + d.dice + ". " + res.note;
    if (d.mine >= 30) {
      masFinish(100, true, "🎉 ¡Has ganado a la oca!");
      return;
    }
  }
  var appDice = masDice();
  var appRes = masOcaMove(d.app, appDice);
  d.app = appRes.pos;
  state.mas.msg += " La app saca un " + appDice + ".";
  if (d.app >= 30) masFinish(0, false, "🔵 La app gana a la oca.");
};
var MAS_SNAKES = { 16: 6, 27: 5, 39: 3, 47: 19, 54: 34,
  62: 19, 87: 36, 95: 75 };
var MAS_LADDERS = { 2: 38, 6: 16, 11: 28, 21: 42, 31: 49,
  46: 67, 51: 72, 71: 92 };
MAS_INIT.serpientes = function () {
  return { mine: 0, app: 0, dice: 0, finished: false };
};
MAS_RENDER.serpientes = function (d) {
  return "<p><b>Tú 🔴: casilla " + d.mine +
    " · App 🔵: casilla " + d.app + "</b> (meta: 100)</p>" +
    '<p class="muted">🪜 Escaleras: ' +
    Object.keys(MAS_LADDERS).map(function (k) {
      return k + "→" + MAS_LADDERS[k];
    }).join(", ") + "<br>🐍 Serpientes: " +
    Object.keys(MAS_SNAKES).map(function (k) {
      return k + "→" + MAS_SNAKES[k];
    }).join(", ") + "</p>" +
    '<div class="toolbar">' +
    masBtn("roll", "", "🎲 Tirar dado", "primary") +
    (d.dice ? "<span>Salió un <b>" + d.dice + "</b></span>" : "") +
    "</div>";
};
function masSerpMove(pos, dice) {
  pos += dice;
  if (pos > 100) pos = 100 - (pos - 100);
  var note = "";
  if (MAS_LADDERS[pos]) {
    note = "🪜 ¡Escalera hasta la " + MAS_LADDERS[pos] + "!";
    pos = MAS_LADDERS[pos];
  } else if (MAS_SNAKES[pos]) {
    note = "🐍 ¡Serpiente! Bajas a la " + MAS_SNAKES[pos] + ".";
    pos = MAS_SNAKES[pos];
  }
  return { pos: pos, note: note };
}
MAS_ACT.serpientes = function (action, value, d) {
  if (action !== "roll" || d.finished) return;
  d.dice = masDice();
  var res = masSerpMove(d.mine, d.dice);
  d.mine = res.pos;
  state.mas.msg = "Sacas un " + d.dice + ". " + res.note;
  if (d.mine >= 100) {
    masFinish(100, true,
      "🎉 ¡Meta! Ganas a serpientes y escaleras.");
    return;
  }
  var appDice = masDice();
  d.app = masSerpMove(d.app, appDice).pos;
  state.mas.msg += " La app saca un " + appDice +
    " y va por la " + d.app + ".";
  if (d.app >= 100) {
    masFinish(0, false, "🔵 La app llega antes a la meta.");
  }
};

/* Rompecabezas deslizable */
MAS_INIT.deslizable = function () {
  var tiles = [1,2,3,4,5,6,7,8,0];
  for (var k = 0; k < 80; k++) {
    var empty = tiles.indexOf(0);
    var options = [];
    var r = Math.floor(empty / 3), c = empty % 3;
    [[1,0],[-1,0],[0,1],[0,-1]].forEach(function (dd) {
      var rr = r + dd[0], cc = c + dd[1];
      if (rr >= 0 && rr < 3 && cc >= 0 && cc < 3) {
        options.push(rr * 3 + cc);
      }
    });
    var swap = options[masRand(options.length)];
    tiles[empty] = tiles[swap];
    tiles[swap] = 0;
  }
  return { tiles: tiles, moves: 0, finished: false };
};
MAS_RENDER.deslizable = function (d) {
  return "<p><b>Movimientos: " + d.moves + "</b></p>" +
    masGrid(d.tiles, 3, function (v, i) {
      return masCellBtn("tile", i, v || "",
        "min-height:64px;font-size:26px;font-weight:800;" +
        "background:" + (v ? "#f2b179" : "var(--surface2)"),
        d.finished || !v);
    });
};
MAS_ACT.deslizable = function (action, value, d) {
  if (action !== "tile" || d.finished) return;
  var i = Number(value), empty = d.tiles.indexOf(0);
  var r1 = Math.floor(i / 3), c1 = i % 3;
  var r2 = Math.floor(empty / 3), c2 = empty % 3;
  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) {
    state.mas.msg = "Solo se mueve la ficha junto al hueco.";
    return;
  }
  d.tiles[empty] = d.tiles[i];
  d.tiles[i] = 0;
  d.moves++;
  if (d.tiles.join(",") === "1,2,3,4,5,6,7,8,0") {
    masFinish(Math.max(10, 500 - d.moves * 5), true,
      "🎉 ¡Rompecabezas ordenado en " + d.moves +
      " movimientos!");
  }
};

/* Colorear por números */
var MAS_COLOR_PATTERN = [
  "00011000","00111100","01111110","11122111",
  "11122111","01111110","00111100","00011000"];
var MAS_COLORS = ["#f6e8c9", "#e76f51", "#2a9d8f"];
MAS_INIT.colorear = function () {
  return { filled: {}, color: 1, finished: false };
};
MAS_RENDER.colorear = function (d) {
  var cells = [];
  MAS_COLOR_PATTERN.forEach(function (row, r) {
    row.split("").forEach(function (n, c) {
      cells.push({ r: r, c: c, n: Number(n) });
    });
  });
  return '<p class="muted">Elige un color y toca las ' +
    "casillas con su número: 0 fondo, 1 sol, 2 centro.</p>" +
    '<div class="toolbar">' + MAS_COLORS.map(function (col, i) {
      return masBtn("color", i,
        '<span style="display:inline-block;width:18px;' +
        "height:18px;border-radius:4px;background:" + col +
        '"></span> ' + i, d.color === i ? "primary" : "secondary");
    }).join("") + "</div>" +
    masGrid(cells, 8, function (cell) {
      var key = cell.r + ":" + cell.c;
      var filled = d.filled[key];
      return masCellBtn("cell", key,
        filled == null ? cell.n : "",
        "background:" + (filled == null ? "#fff"
          : MAS_COLORS[filled]) + ";color:#666",
        d.finished);
    });
};
MAS_ACT.colorear = function (action, value, d) {
  if (d.finished) return;
  if (action === "color") { d.color = Number(value); return; }
  if (action !== "cell") return;
  var parts = String(value).split(":");
  var need = Number(MAS_COLOR_PATTERN[Number(parts[0])]
    [Number(parts[1])]);
  if (d.color !== need) {
    state.mas.msg = "Esa casilla es del número " + need +
      ": elige ese color.";
    return;
  }
  d.filled[value] = d.color;
  state.mas.msg = "";
  if (Object.keys(d.filled).length >= 64) {
    masFinish(100, true, "🎉 ¡Dibujo coloreado completo!");
  }
};

/* Laberinto diario */
MAS_INIT.laberinto = function () {
  var size = 11;
  var rng = masSeeded("laberinto-" + localDateKey());
  var walls = new Array(size * size).fill(true);
  var stack = [[1, 1]];
  walls[size + 1] = false;
  while (stack.length) {
    var cur = stack[stack.length - 1];
    var options = [];
    [[2,0],[-2,0],[0,2],[0,-2]].forEach(function (dd) {
      var rr = cur[0] + dd[0], cc = cur[1] + dd[1];
      if (rr > 0 && rr < size - 1 && cc > 0 && cc < size - 1 &&
          walls[rr * size + cc]) options.push([rr, cc, dd]);
    });
    if (!options.length) { stack.pop(); continue; }
    var next = options[Math.floor(rng() * options.length)];
    walls[(cur[0] + next[2][0] / 2) * size +
      (cur[1] + next[2][1] / 2)] = false;
    walls[next[0] * size + next[1]] = false;
    stack.push([next[0], next[1]]);
  }
  return { walls: walls, size: size, pos: size + 1,
    steps: 0, finished: false };
};
MAS_RENDER.laberinto = function (d) {
  var cells = [];
  for (var i = 0; i < d.size * d.size; i++) cells.push(i);
  var goal = (d.size - 2) * d.size + (d.size - 2);
  return "<p><b>Pasos: " + d.steps + "</b> · Laberinto de " +
    "hoy (" + esc(localDateKey()) + ")</p>" +
    masGrid(cells, d.size, function (i) {
      var label = d.walls[i] ? "⬛" : i === d.pos ? "🔴"
        : i === goal ? "🏆" : "";
      return '<span style="min-height:30px;display:grid;' +
        "place-items:center;background:" +
        (d.walls[i] ? "#444" : "#f4ead8") +
        ';border-radius:4px;font-size:14px">' + label + "</span>";
    }) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:12px;flex-wrap:wrap">' +
    masBtn("move", "up", "⬆️") + masBtn("move", "left", "⬅️") +
    masBtn("move", "down", "⬇️") + masBtn("move", "right", "➡️") +
    "</div>";
};
MAS_ACT.laberinto = function (action, value, d) {
  if (action !== "move" || d.finished) return;
  var delta = { up: -d.size, down: d.size, left: -1,
    right: 1 }[value];
  var next = d.pos + delta;
  var col = d.pos % d.size;
  if ((value === "left" && col === 0) ||
      (value === "right" && col === d.size - 1) ||
      next < 0 || next >= d.walls.length || d.walls[next]) {
    state.mas.msg = "🧱 Ahí hay pared.";
    return;
  }
  d.pos = next;
  d.steps++;
  state.mas.msg = "";
  var goal = (d.size - 2) * d.size + (d.size - 2);
  if (d.pos === goal) {
    masFinish(Math.max(10, 300 - d.steps * 2), true,
      "🎉 ¡Laberinto de hoy resuelto en " + d.steps + " pasos!");
  }
};

/* Reflejos */
MAS_INIT.reflejos = function () {
  return { phase: "ready", since: 0, finished: false };
};
MAS_RENDER.reflejos = function (d) {
  var bg = d.phase === "wait" ? "#c62828"
    : d.phase === "go" ? "#2e7d32" : "var(--surface2)";
  var label = d.phase === "wait" ? "Espera al verde…"
    : d.phase === "go" ? "¡TOCA!"
    : "Toca para empezar";
  return '<button type="button" data-games-action="mas" ' +
    'data-mas-action="tap" data-value="" style="width:100%;' +
    "min-height:220px;border-radius:16px;font-size:26px;" +
    "font-weight:800;background:" + bg + ';color:#fff">' +
    label + "</button>";
};
MAS_ACT.reflejos = function (action, value, d) {
  if (action !== "tap") return;
  var m = state.mas;
  if (d.phase === "ready") {
    d.phase = "wait";
    var delay = 1200 + Math.random() * 2800;
    m.timer = setTimeout(function () {
      if (state.mas && state.mas.d === d &&
          d.phase === "wait" && !state.mas.paused) {
        d.phase = "go";
        d.since = Date.now();
        renderMas();
      }
    }, delay);
    return;
  }
  if (d.phase === "wait") {
    clearTimeout(m.timer);
    d.phase = "ready";
    m.msg = "⚠️ Demasiado pronto: espera al verde.";
    return;
  }
  if (d.phase === "go") {
    var ms = Date.now() - d.since;
    d.phase = "ready";
    masFinish(Math.max(0, 1000 - ms), ms < 400,
      "⚡ Tu reacción: " + ms + " ms.");
    d.finished = false;
    m.recorded = false;
  }
};

/* Dominó */
MAS_INIT.domino = function () {
  var tiles = [];
  for (var a = 0; a <= 6; a++) {
    for (var b = a; b <= 6; b++) tiles.push([a, b]);
  }
  tiles = shuffled(tiles);
  return { mine: tiles.slice(0, 7), app: tiles.slice(7, 14),
    pile: tiles.slice(14), board: [], finished: false };
};
function masDominoEnds(d) {
  if (!d.board.length) return null;
  return [d.board[0][0], d.board[d.board.length - 1][1]];
}
function masDominoPlay(d, hand, index) {
  var tile = hand[index];
  if (!d.board.length) {
    d.board.push(tile.slice());
    hand.splice(index, 1);
    return true;
  }
  var ends = masDominoEnds(d);
  if (tile[0] === ends[1] || tile[1] === ends[1]) {
    d.board.push(tile[0] === ends[1] ? tile.slice()
      : [tile[1], tile[0]]);
    hand.splice(index, 1);
    return true;
  }
  if (tile[0] === ends[0] || tile[1] === ends[0]) {
    d.board.unshift(tile[1] === ends[0] ? tile.slice()
      : [tile[1], tile[0]]);
    hand.splice(index, 1);
    return true;
  }
  return false;
}
function masDominoCan(d, hand) {
  if (!d.board.length) return hand.length > 0;
  var ends = masDominoEnds(d);
  return hand.some(function (t) {
    return t.indexOf(ends[0]) >= 0 || t.indexOf(ends[1]) >= 0;
  });
}
MAS_RENDER.domino = function (d) {
  return "<p><b>Mesa:</b> " + (d.board.length
    ? d.board.map(function (t) {
        return "[" + t[0] + "|" + t[1] + "]";
      }).join(" ")
    : "vacía, abre tú") + "</p>" +
    "<p class=\"muted\">Fichas de la app: " + d.app.length +
    " · Pozo: " + d.pile.length + "</p>" +
    '<div class="toolbar" style="flex-wrap:wrap">' +
    d.mine.map(function (t, i) {
      return masBtn("tile", i, "🁢 " + t[0] + "|" + t[1]);
    }).join("") +
    masBtn("draw", "", "Robar / pasar") + "</div>";
};
MAS_ACT.domino = function (action, value, d) {
  if (d.finished) return;
  var played = false;
  if (action === "tile") {
    played = masDominoPlay(d, d.mine, Number(value));
    if (!played) {
      state.mas.msg = "Esa ficha no encaja en ningún extremo.";
      return;
    }
  } else if (action === "draw") {
    if (masDominoCan(d, d.mine)) {
      state.mas.msg = "Tienes ficha que encaja: juégala.";
      return;
    }
    if (d.pile.length) {
      d.mine.push(d.pile.pop());
      state.mas.msg = "Robas una ficha.";
      return;
    }
    state.mas.msg = "Pasas: no hay pozo.";
    played = true;
  } else return;
  if (!d.mine.length) {
    masFinish(100, true, "🎉 ¡Dominó! Te quedas sin fichas.");
    return;
  }
  var appPlayed = false;
  for (var i = 0; i < d.app.length; i++) {
    if (masDominoPlay(d, d.app, i)) { appPlayed = true; break; }
  }
  if (!appPlayed && d.pile.length) {
    d.app.push(d.pile.pop());
    state.mas.msg += " La app roba.";
  } else if (!appPlayed) {
    state.mas.msg += " La app pasa.";
  }
  if (!d.app.length) {
    masFinish(0, false, "La app se queda sin fichas y gana.");
    return;
  }
  if (!d.pile.length && !masDominoCan(d, d.mine) &&
      !masDominoCan(d, d.app)) {
    var myPoints = d.mine.reduce(function (n, t) {
      return n + t[0] + t[1];
    }, 0);
    var appPoints = d.app.reduce(function (n, t) {
      return n + t[0] + t[1];
    }, 0);
    masFinish(myPoints < appPoints ? 80 : 20,
      myPoints < appPoints,
      "Cierre: tú " + myPoints + " puntos en mano, app " +
      appPoints + ". " + (myPoints < appPoints
        ? "¡Ganas!" : "Gana la app."));
  }
};

/* Bingo */
MAS_INIT.bingo = function () {
  var card = [];
  for (var col = 0; col < 5; col++) {
    var nums = shuffled(Array.from({ length: 15 },
      function (_, i) { return col * 15 + i + 1; })).slice(0, 5);
    for (var row = 0; row < 5; row++) card[row * 5 + col] =
      nums[row];
  }
  card[12] = 0;
  return { card: card, marked: { 12: true }, drawn: [],
    finished: false };
};
MAS_RENDER.bingo = function (d) {
  var cells = [];
  for (var i = 0; i < 25; i++) cells.push(i);
  return "<p><b>Bolas: " + d.drawn.length + "</b> · Última: " +
    (d.drawn.length ? d.drawn[d.drawn.length - 1] : "—") +
    "</p>" +
    masGrid(cells, 5, function (i) {
      var n = d.card[i];
      var canMark = n && d.drawn.indexOf(n) >= 0 &&
        !d.marked[i];
      return masCellBtn("mark", i, n || "⭐",
        "background:" + (d.marked[i] ? "#2e7d32"
          : canMark ? "#f6f669" : "#fff") +
        ";color:" + (d.marked[i] ? "#fff" : "#333") +
        ";font-weight:700", d.finished);
    }) +
    '<div class="toolbar" style="margin-top:12px">' +
    masBtn("draw", "", "🎱 Sacar bola", "primary") +
    masBtn("bingo", "", "¡Bingo!") + "</div>" +
    '<p class="muted">Marca los números que salgan y canta ' +
    "bingo al completar el cartón.</p>";
};
MAS_ACT.bingo = function (action, value, d) {
  if (d.finished) return;
  if (action === "draw") {
    if (d.drawn.length >= 75) {
      masFinish(0, false, "Se acabaron las bolas.");
      return;
    }
    var n;
    do { n = 1 + masRand(75); } while (d.drawn.indexOf(n) >= 0);
    d.drawn.push(n);
    state.mas.msg = "🎱 Bola " + n +
      (d.card.indexOf(n) >= 0 ? ": ¡la tienes!" : ".");
    return;
  }
  if (action === "mark") {
    var i = Number(value), num = d.card[i];
    if (num && d.drawn.indexOf(num) >= 0) d.marked[i] = true;
    else state.mas.msg = "Ese número aún no ha salido.";
    return;
  }
  if (action === "bingo") {
    var complete = d.card.every(function (num, idx) {
      return !num || d.marked[idx];
    });
    if (complete) {
      masFinish(Math.max(10, 200 - d.drawn.length), true,
        "🎉 ¡BINGO en " + d.drawn.length + " bolas!");
    } else {
      state.mas.msg = "⚠️ Aún no: faltan números por marcar.";
    }
  }
};

/* Ruleta de frases */
var MAS_FRASES = [
  ["La suerte favorece a quien madruga.", "Di tu frase favorita en voz alta."],
  ["Hoy es un buen día para aprender algo nuevo.", "Aprende una palabra nueva y úsala."],
  ["Pequeños pasos, grandes destinos.", "Da 20 pasos ahora mismo."],
  ["La risa es la mejor medicina.", "Cuenta un chiste corto."],
  ["Quien tiene un porqué, encuentra el cómo.", "Escribe tu meta de la semana."],
  ["El café sabe mejor compartido.", "Manda un mensaje amable a alguien."],
  ["La paciencia también es una jugada.", "Respira hondo tres veces."],
  ["Cada día trae su propia luz.", "Mira por la ventana un minuto."],
  ["La curiosidad abre todas las puertas.", "Busca un dato curioso y compártelo."],
  ["Hazlo con calma, pero hazlo.", "Ordena un cajón o una carpeta."],
  ["La música pone banda sonora al día.", "Pon tu canción favorita."],
  ["Un libro es un viaje sin maletas.", "Lee una página de lo que tengas a mano."]
];
MAS_INIT.ruleta = function () {
  return { index: -1, spins: 0, finished: false };
};
MAS_RENDER.ruleta = function (d) {
  var frase = d.index >= 0 ? MAS_FRASES[d.index] : null;
  return '<div style="text-align:center;font-size:64px">🎡</div>' +
    (frase
      ? "<p style=\"font-size:19px\"><b>«" + esc(frase[0]) +
        "»</b></p><p>🎯 Reto: " + esc(frase[1]) + "</p>"
      : '<p class="muted">Gira la ruleta y te toca una ' +
        "frase con su reto divertido.</p>") +
    '<div class="toolbar" style="justify-content:center">' +
    masBtn("spin", "", "🎡 Girar", "primary") + "</div>" +
    "<p class=\"muted\">Giros: " + d.spins + "</p>";
};
MAS_ACT.ruleta = function (action, value, d) {
  if (action !== "spin") return;
  d.index = masRand(MAS_FRASES.length);
  d.spins++;
  masRecord(d.spins, false);
  state.mas.recorded = false;
  state.mas.msg = "🎡 ¡Ha salido tu frase!";
};

/* Escalera de premios (preguntas con comodines) */
var MAS_QUIZ = [
  ["¿Cuál es la capital de Australia?", ["Sídney","Canberra","Melbourne","Perth"], 1],
  ["¿Cuántos lados tiene un hexágono?", ["5","6","7","8"], 1],
  ["¿Quién pintó Las Meninas?", ["Goya","Velázquez","Murillo","El Greco"], 1],
  ["¿Qué planeta es el más cercano al Sol?", ["Venus","Marte","Mercurio","La Tierra"], 2],
  ["¿En qué año llegó el ser humano a la Luna?", ["1965","1969","1972","1959"], 1],
  ["¿Cuál es el río más largo de la península ibérica?", ["Ebro","Duero","Guadiana","Tajo"], 3],
  ["¿Qué gas respiramos para vivir?", ["Oxígeno","Nitrógeno","CO2","Helio"], 0],
  ["¿Cuántos minutos tiene un día y medio?", ["1440","2160","2880","720"], 1],
  ["¿Quién escribió Don Quijote de la Mancha?", ["Lope de Vega","Cervantes","Quevedo","Góngora"], 1],
  ["¿Cuál es el océano más grande?", ["Atlántico","Índico","Pacífico","Ártico"], 2],
  ["¿Qué instrumento mide la temperatura?", ["Barómetro","Termómetro","Altímetro","Higrómetro"], 1],
  ["¿Cuántas cuerdas tiene una guitarra española?", ["4","5","6","7"], 2]
];
MAS_INIT.premios = function () {
  return { order: shuffled(MAS_QUIZ.map(function (_, i) {
      return i;
    })).slice(0, 10),
    index: 0, points: 0, hidden: {}, lifelines: {
      fifty: true, pista: true, cambio: true },
    answered: -1, finished: false };
};
MAS_RENDER.premios = function (d) {
  if (d.index >= d.order.length) return "<p>Fin.</p>";
  var q = MAS_QUIZ[d.order[d.index]];
  var escalera = [100,200,300,500,1000,2000,4000,8000,16000,32000];
  return "<p><b>Pregunta " + (d.index + 1) + " de 10 · " +
    "Premio: " + escalera[d.index] + " puntos</b> " +
    "(solo puntos, sin dinero)</p>" +
    "<p style=\"font-size:17px\"><b>" + esc(q[0]) + "</b></p>" +
    '<div class="list">' + q[1].map(function (opt, i) {
      if (d.hidden[i]) return "";
      var style = "width:100%;text-align:left;min-height:44px";
      if (d.answered >= 0 && i === q[2]) {
        style += ";background:#dcead9";
      } else if (d.answered === i) {
        style += ";background:#f6dcd8";
      }
      return '<button type="button" class="btn secondary" ' +
        'data-games-action="mas" data-mas-action="answer" ' +
        'data-value="' + i + '" style="' + style + '"' +
        (d.answered >= 0 ? " disabled" : "") + ">" +
        "ABCD"[i] + ") " + esc(opt) + "</button>";
    }).join("") + "</div>" +
    (d.answered >= 0
      ? '<div class="toolbar">' +
        masBtn("next", "", "Siguiente", "primary") + "</div>"
      : '<div class="toolbar" style="flex-wrap:wrap">' +
        masBtn("fifty", "", "50:50" +
          (d.lifelines.fifty ? "" : " (usado)")) +
        masBtn("pista", "", "💡 Pista" +
          (d.lifelines.pista ? "" : " (usada)")) +
        masBtn("cambio", "", "🔄 Cambiar pregunta" +
          (d.lifelines.cambio ? "" : " (usado)")) +
        masBtn("plantarse", "", "🏳️ Plantarse") + "</div>");
};
MAS_ACT.premios = function (action, value, d) {
  if (d.finished) return;
  var q = MAS_QUIZ[d.order[d.index]];
  var escalera = [100,200,300,500,1000,2000,4000,8000,16000,32000];
  if (action === "fifty" && d.lifelines.fifty &&
      d.answered < 0) {
    d.lifelines.fifty = false;
    var wrong = [0,1,2,3].filter(function (i) {
      return i !== q[2];
    });
    shuffled(wrong).slice(0, 2).forEach(function (i) {
      d.hidden[i] = true;
    });
    return;
  }
  if (action === "pista" && d.lifelines.pista &&
      d.answered < 0) {
    d.lifelines.pista = false;
    state.mas.msg = "💡 La app cree que es la " +
      "ABCD"[q[2]] + "… pero tú decides.";
    return;
  }
  if (action === "cambio" && d.lifelines.cambio &&
      d.answered < 0) {
    d.lifelines.cambio = false;
    var unused = MAS_QUIZ.map(function (_, i) { return i; })
      .filter(function (i) { return d.order.indexOf(i) < 0; });
    if (unused.length) {
      d.order[d.index] = unused[masRand(unused.length)];
      d.hidden = {};
    }
    return;
  }
  if (action === "plantarse") {
    masFinish(d.points, d.points > 0,
      "🏳️ Te plantas con " + d.points + " puntos.");
    return;
  }
  if (action === "answer" && d.answered < 0) {
    d.answered = Number(value);
    if (d.answered === q[2]) {
      d.points = escalera[d.index];
      state.mas.msg = "✅ ¡Correcto! Llevas " + d.points +
        " puntos.";
    } else {
      state.mas.msg = "❌ Era la " + "ABCD"[q[2]] + ") " +
        q[1][q[2]] + ".";
    }
    return;
  }
  if (action === "next" && d.answered >= 0) {
    if (d.answered !== q[2]) {
      var seguro = d.index >= 5 ? 1000 : d.index >= 2 ? 300 : 0;
      masFinish(seguro, false,
        "Fin de la escalera: te llevas " + seguro +
        " puntos de seguro.");
      return;
    }
    d.index++;
    d.answered = -1;
    d.hidden = {};
    if (d.index >= d.order.length) {
      masFinish(d.points, true,
        "🎉 ¡Escalera completa! " + d.points + " puntos.");
    }
  }
};

/* Piedra, papel o tijera */
MAS_INIT.ppt = function () {
  return { mine: 0, app: 0, last: "", finished: false };
};
MAS_RENDER.ppt = function (d) {
  return "<p><b>Tú " + d.mine + " · App " + d.app +
    "</b> (gana quien llegue a 5)</p>" +
    (d.last ? "<p>" + esc(d.last) + "</p>" : "") +
    '<div class="toolbar" style="flex-wrap:wrap">' +
    masBtn("play", "piedra", "🪨 Piedra", "primary") +
    masBtn("play", "papel", "📄 Papel", "primary") +
    masBtn("play", "tijera", "✂️ Tijera", "primary") +
    "</div>";
};
MAS_ACT.ppt = function (action, value, d) {
  if (action !== "play" || d.finished) return;
  var options = ["piedra", "papel", "tijera"];
  var app = options[masRand(3)];
  var beats = { piedra: "tijera", papel: "piedra",
    tijera: "papel" };
  var icon = { piedra: "🪨", papel: "📄", tijera: "✂️" };
  if (value === app) {
    d.last = icon[value] + " contra " + icon[app] + ": empate.";
  } else if (beats[value] === app) {
    d.mine++;
    d.last = icon[value] + " gana a " + icon[app] + ": punto tuyo.";
  } else {
    d.app++;
    d.last = icon[app] + " gana a " + icon[value] +
      ": punto de la app.";
  }
  if (d.mine >= 5) {
    masFinish(100, true, "🎉 ¡Ganas a piedra, papel o tijera!");
  } else if (d.app >= 5) {
    masFinish(d.mine * 10, false, "La app gana la serie.");
  }
};

/* Dados: Yatzy y póker de dados */
function masRollDice(n) {
  return Array.from({ length: n }, function () {
    return 1 + masRand(6);
  });
}
var MAS_DICE_FACE = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
MAS_INIT.yatzy = function () {
  return { dice: masRollDice(5), held: {}, rolls: 2,
    scores: {}, finished: false };
};
var MAS_YATZY_CATS = [
  ["unos", "Unos", function (d) { return d.filter(function (x) { return x === 1; }).length; }],
  ["doses", "Doses", function (d) { return d.filter(function (x) { return x === 2; }).length * 2; }],
  ["treses", "Treses", function (d) { return d.filter(function (x) { return x === 3; }).length * 3; }],
  ["cuatros", "Cuatros", function (d) { return d.filter(function (x) { return x === 4; }).length * 4; }],
  ["cincos", "Cincos", function (d) { return d.filter(function (x) { return x === 5; }).length * 5; }],
  ["seises", "Seises", function (d) { return d.filter(function (x) { return x === 6; }).length * 6; }],
  ["trio", "Trío", function (d) {
    var counts = {};
    d.forEach(function (x) { counts[x] = (counts[x] || 0) + 1; });
    return Object.values(counts).some(function (n) { return n >= 3; })
      ? d.reduce(function (a, b) { return a + b; }, 0) : 0;
  }],
  ["yatzy", "¡Yatzy! (5 iguales)", function (d) {
    return d.every(function (x) { return x === d[0]; }) ? 50 : 0;
  }]
];
MAS_RENDER.yatzy = function (d) {
  var total = Object.values(d.scores).reduce(function (a, b) {
    return a + b;
  }, 0);
  return "<p><b>Total: " + total + "</b> · Tiradas que " +
    "quedan: " + d.rolls + "</p>" +
    '<div class="toolbar" style="flex-wrap:wrap">' +
    d.dice.map(function (v, i) {
      return masBtn("hold", i,
        '<span style="font-size:34px">' + MAS_DICE_FACE[v] +
        "</span>" + (d.held[i] ? " 🔒" : ""),
        d.held[i] ? "primary" : "secondary");
    }).join("") + "</div>" +
    '<p class="muted">Toca dados para guardarlos y vuelve a ' +
    "tirar, o puntúa una categoría:</p>" +
    '<div class="toolbar">' +
    masBtn("roll", "", "🎲 Tirar de nuevo", "primary") +
    "</div><div class=\"list\">" +
    MAS_YATZY_CATS.map(function (cat) {
      var used = d.scores[cat[0]] != null;
      return '<button type="button" class="btn secondary" ' +
        'data-games-action="mas" data-mas-action="score" ' +
        'data-value="' + cat[0] + '" style="width:100%;' +
        'text-align:left;min-height:44px"' +
        (used || d.finished ? " disabled" : "") + ">" +
        esc(cat[1]) + ": " +
        (used ? d.scores[cat[0]] + " puntos"
          : "valdría " + cat[2](d.dice)) + "</button>";
    }).join("") + "</div>";
};
MAS_ACT.yatzy = function (action, value, d) {
  if (d.finished) return;
  if (action === "hold") {
    d.held[value] = !d.held[value];
    return;
  }
  if (action === "roll") {
    if (d.rolls <= 0) {
      state.mas.msg = "Sin tiradas: puntúa una categoría.";
      return;
    }
    d.rolls--;
    d.dice = d.dice.map(function (v, i) {
      return d.held[i] ? v : 1 + masRand(6);
    });
    return;
  }
  if (action === "score") {
    var cat = MAS_YATZY_CATS.filter(function (c) {
      return c[0] === value;
    })[0];
    if (!cat || d.scores[value] != null) return;
    d.scores[value] = cat[2](d.dice);
    d.dice = masRollDice(5);
    d.held = {};
    d.rolls = 2;
    if (Object.keys(d.scores).length >= MAS_YATZY_CATS.length) {
      var total = Object.values(d.scores).reduce(
        function (a, b) { return a + b; }, 0);
      masFinish(total, total >= 80,
        "🎲 Yatzy terminado: " + total + " puntos.");
    }
  }
};
function masPokerHand(dice) {
  var counts = {};
  dice.forEach(function (x) { counts[x] = (counts[x] || 0) + 1; });
  var groups = Object.values(counts).sort(function (a, b) {
    return b - a;
  });
  var sorted = dice.slice().sort(function (a, b) { return a - b; });
  var straight = sorted.every(function (v, i) {
    return i === 0 || v === sorted[i - 1] + 1;
  });
  if (groups[0] === 5) return ["¡Repóker!", 100];
  if (groups[0] === 4) return ["Póker", 70];
  if (groups[0] === 3 && groups[1] === 2) return ["Full", 55];
  if (straight) return ["Escalera", 45];
  if (groups[0] === 3) return ["Trío", 30];
  if (groups[0] === 2 && groups[1] === 2) {
    return ["Doble pareja", 20];
  }
  if (groups[0] === 2) return ["Pareja", 10];
  return ["Carta alta", Math.max.apply(null, dice)];
}
MAS_INIT.pokerdados = function () {
  return { dice: masRollDice(5), held: {}, rolls: 2,
    rounds: 0, points: 0, finished: false };
};
MAS_RENDER.pokerdados = function (d) {
  var hand = masPokerHand(d.dice);
  return "<p><b>Ronda " + (d.rounds + 1) + " de 5 · Puntos: " +
    d.points + "</b> (solo puntos)</p>" +
    '<div class="toolbar" style="flex-wrap:wrap">' +
    d.dice.map(function (v, i) {
      return masBtn("hold", i,
        '<span style="font-size:34px">' + MAS_DICE_FACE[v] +
        "</span>" + (d.held[i] ? " 🔒" : ""),
        d.held[i] ? "primary" : "secondary");
    }).join("") + "</div>" +
    "<p>Ahora tienes: <b>" + hand[0] + "</b> (" + hand[1] +
    " puntos). Tiradas que quedan: " + d.rolls + "</p>" +
    '<div class="toolbar" style="flex-wrap:wrap">' +
    masBtn("roll", "", "🎲 Tirar de nuevo") +
    masBtn("bank", "", "💰 Plantarse y puntuar", "primary") +
    "</div>";
};
MAS_ACT.pokerdados = function (action, value, d) {
  if (d.finished) return;
  if (action === "hold") { d.held[value] = !d.held[value]; return; }
  if (action === "roll") {
    if (d.rolls <= 0) {
      state.mas.msg = "Sin tiradas: plántate y puntúa.";
      return;
    }
    d.rolls--;
    d.dice = d.dice.map(function (v, i) {
      return d.held[i] ? v : 1 + masRand(6);
    });
    return;
  }
  if (action === "bank") {
    var hand = masPokerHand(d.dice);
    d.points += hand[1];
    d.rounds++;
    state.mas.msg = hand[0] + ": +" + hand[1] + " puntos.";
    if (d.rounds >= 5) {
      masFinish(d.points, d.points >= 150,
        "🃏 Póker de dados: " + d.points + " puntos en 5 rondas.");
      return;
    }
    d.dice = masRollDice(5);
    d.held = {};
    d.rolls = 2;
  }
};

/* Blackjack de puntos */
function masBjValue(hand) {
  var total = 0, aces = 0;
  hand.forEach(function (c) {
    total += Math.min(10, c.rank);
    if (c.rank === 1) aces++;
  });
  while (aces && total + 10 <= 21) { total += 10; aces--; }
  return total;
}
MAS_INIT.blackjack = function () {
  var deck = [];
  for (var s = 0; s < 4; s++) {
    for (var r = 1; r <= 13; r++) deck.push({ suit: s, rank: r });
  }
  return { deck: shuffled(deck), points: 100, bet: 10,
    mine: [], dealer: [], phase: "bet", finished: false };
};
MAS_RENDER.blackjack = function (d) {
  function handHtml(hand, hideSecond) {
    return hand.map(function (c, i) {
      return '<span style="display:inline-grid;place-items:center;' +
        "min-width:44px;min-height:56px;background:#fff;" +
        "border:1px solid #ccc;border-radius:8px;font-weight:700;" +
        "color:" + (masCardRed(c) ? "#c62828" : "#222") + '">' +
        (hideSecond && i === 1 ? "🂠" : masCardLabel(c)) +
        "</span>";
    }).join(" ");
  }
  var html = "<p><b>Tus puntos: " + d.points + "</b> · " +
    "Apuesta de puntos (nunca dinero): " + d.bet + "</p>";
  if (d.phase === "bet") {
    html += '<div class="toolbar" style="flex-wrap:wrap">' +
      [10, 20, 50].map(function (n) {
        return masBtn("bet", n, "Apostar " + n,
          d.bet === n ? "primary" : "secondary");
      }).join("") +
      masBtn("deal", "", "🂡 Repartir", "primary") + "</div>";
  } else {
    html += "<p>La banca: " + handHtml(d.dealer,
      d.phase === "play") +
      (d.phase === "play" ? "" :
        " = <b>" + masBjValue(d.dealer) + "</b>") + "</p>" +
      "<p>Tú: " + handHtml(d.mine, false) + " = <b>" +
      masBjValue(d.mine) + "</b></p>";
    if (d.phase === "play") {
      html += '<div class="toolbar">' +
        masBtn("hit", "", "Pedir carta", "primary") +
        masBtn("stand", "", "Plantarse") + "</div>";
    } else {
      html += '<div class="toolbar">' +
        masBtn("again", "", "Otra mano", "primary") + "</div>";
    }
  }
  return html;
};
MAS_ACT.blackjack = function (action, value, d) {
  if (action === "bet") { d.bet = Number(value); return; }
  if (action === "deal") {
    if (d.bet > d.points) {
      state.mas.msg = "No tienes tantos puntos: baja la apuesta.";
      return;
    }
    if (d.deck.length < 15) {
      var deck = [];
      for (var s = 0; s < 4; s++) {
        for (var r = 1; r <= 13; r++) {
          deck.push({ suit: s, rank: r });
        }
      }
      d.deck = shuffled(deck);
    }
    d.mine = [d.deck.pop(), d.deck.pop()];
    d.dealer = [d.deck.pop(), d.deck.pop()];
    d.phase = "play";
    if (masBjValue(d.mine) === 21) {
      MAS_ACT.blackjack("stand", "", d);
    }
    return;
  }
  if (action === "hit" && d.phase === "play") {
    d.mine.push(d.deck.pop());
    if (masBjValue(d.mine) > 21) {
      d.phase = "done";
      d.points -= d.bet;
      state.mas.msg = "💥 Te pasas de 21: pierdes " + d.bet +
        " puntos.";
      masRecord(d.points, false);
      state.mas.recorded = false;
      if (d.points <= 0) {
        masFinish(0, false,
          "Sin puntos: reinicia para volver a 100.");
      }
    }
    return;
  }
  if (action === "stand" && d.phase === "play") {
    while (masBjValue(d.dealer) < 17) d.dealer.push(d.deck.pop());
    d.phase = "done";
    var mine = masBjValue(d.mine), dealer = masBjValue(d.dealer);
    if (dealer > 21 || mine > dealer) {
      var gain = mine === 21 && d.mine.length === 2
        ? Math.round(d.bet * 1.5) : d.bet;
      d.points += gain;
      state.mas.msg = "🎉 Ganas la mano: +" + gain + " puntos.";
    } else if (mine === dealer) {
      state.mas.msg = "🤝 Empate: recuperas tu apuesta.";
    } else {
      d.points -= d.bet;
      state.mas.msg = "La banca gana: -" + d.bet + " puntos.";
    }
    masRecord(d.points, mine > dealer || dealer > 21);
    state.mas.recorded = false;
    if (d.points <= 0) {
      masFinish(0, false, "Sin puntos: reinicia para volver a 100.");
    }
    return;
  }
  if (action === "again") {
    d.phase = "bet";
    d.mine = [];
    d.dealer = [];
  }
};

/* Memoria visual de colores */
var MAS_MEM_COLORS = ["#e76f51","#2a9d8f","#e9c46a","#4361ee",
  "#9b5de5","#f15bb5","#00bbf9","#80ed99","#ff9770"];
MAS_INIT.memoriacolores = function () {
  return { seq: [masRand(9)], input: 0, phase: "ready",
    flash: -1, round: 1, finished: false };
};
MAS_RENDER.memoriacolores = function (d) {
  var cells = [0,1,2,3,4,5,6,7,8];
  return "<p><b>Ronda " + d.round + "</b> · " +
    (d.phase === "showing" ? "Mira la secuencia…"
      : d.phase === "input"
        ? "Repite: " + d.input + " de " + d.seq.length
        : "Toca empezar y memoriza los colores.") + "</p>" +
    masGrid(cells, 3, function (i) {
      return masCellBtn("pad", i, "",
        "min-height:72px;background:" + MAS_MEM_COLORS[i] +
        ";opacity:" + (d.flash === i ? "1" : "0.45") +
        ";border:" + (d.flash === i ? "4px solid #fff" : "none"),
        d.phase !== "input");
    }) +
    (d.phase === "ready"
      ? '<div class="toolbar" style="margin-top:12px">' +
        masBtn("start", "", "▶️ Empezar", "primary") + "</div>"
      : "");
};
function masMemShow(d) {
  var m = state.mas;
  d.phase = "showing";
  d.input = 0;
  renderMas();
  var i = 0;
  var token = d;
  function step() {
    if (!state.mas || state.mas.d !== token || m.paused) return;
    if (i >= d.seq.length) {
      d.flash = -1;
      d.phase = "input";
      renderMas();
      return;
    }
    d.flash = d.seq[i++];
    renderMas();
    m.timer = setTimeout(function () {
      d.flash = -1;
      renderMas();
      m.timer = setTimeout(step, 220);
    }, 520);
  }
  m.timer = setTimeout(step, 500);
}
MAS_ACT.memoriacolores = function (action, value, d) {
  if (action === "start") { masMemShow(d); return; }
  if (action !== "pad" || d.phase !== "input") return;
  if (Number(value) !== d.seq[d.input]) {
    masFinish(d.round - 1, d.round > 3,
      "🌈 Secuencia rota en la ronda " + d.round +
      ": completaste " + (d.round - 1) + ".");
    return;
  }
  d.input++;
  if (d.input >= d.seq.length) {
    d.round++;
    d.seq.push(masRand(9));
    state.mas.msg = "✅ Ronda superada.";
    masMemShow(d);
  }
};

/* Sopa de letras general */
var MAS_SOPA_WORDS = ["CASA","LIBRO","MAR","SOL","LUNA","FLOR",
  "GATO","PAN","RIO","LUZ"];
MAS_INIT.sopageneral = function () {
  var size = 10, grid = [], placed = [];
  for (var i = 0; i < size * size; i++) grid.push("");
  shuffled(MAS_SOPA_WORDS.slice()).slice(0, 6).forEach(
    function (word) {
      var done = false, guard = 0;
      while (!done && guard++ < 100) {
        var horiz = Math.random() < 0.6;
        var r = masRand(size), c = masRand(size), ok = true;
        for (var s = 0; s < word.length; s++) {
          var rr = r + (horiz ? 0 : s), cc = c + (horiz ? s : 0);
          if (rr >= size || cc >= size ||
              (grid[rr * size + cc] &&
               grid[rr * size + cc] !== word[s])) {
            ok = false; break;
          }
        }
        if (ok) {
          for (var s2 = 0; s2 < word.length; s2++) {
            var r2 = r + (horiz ? 0 : s2);
            var c2 = c + (horiz ? s2 : 0);
            grid[r2 * size + c2] = word[s2];
          }
          placed.push(word);
          done = true;
        }
      }
    });
  var letters = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";
  grid = grid.map(function (ch) {
    return ch || letters[masRand(letters.length)];
  });
  return { grid: grid, words: placed, found: {}, draft: "",
    finished: false };
};
MAS_RENDER.sopageneral = function (d) {
  var cells = [];
  for (var i = 0; i < 100; i++) cells.push(i);
  return masGrid(cells, 10, function (i) {
      return '<span style="min-height:32px;display:grid;' +
        "place-items:center;background:var(--surface2);" +
        'border-radius:4px;font-weight:700">' + d.grid[i] +
        "</span>";
    }) +
    "<p>Palabras: " + d.words.map(function (w) {
      return d.found[w] ? "<b>" + w + " ✅</b>"
        : w.length + " letras";
    }).join(" · ") + "</p>" +
    '<div class="field"><label for="masSopaInput">' +
    'Palabra encontrada</label><input id="masSopaInput" ' +
    'type="text" value="' + esc(d.draft) + '" ' +
    'style="font-size:16px;min-height:44px" ' +
    'autocomplete="off"></div>' +
    '<div class="toolbar">' +
    masBtn("check", "", "Comprobar", "primary") +
    masBtn("reveal", "", "Revelar y terminar") + "</div>";
};
MAS_ACT.sopageneral = function (action, value, d) {
  if (d.finished) return;
  if (action === "check") {
    var input = paneEls.mas && paneEls.mas.querySelector
      ? paneEls.mas.querySelector("#masSopaInput") : null;
    var word = normalizeWord(input ? input.value : d.draft);
    if (d.words.indexOf(word) >= 0 && !d.found[word]) {
      d.found[word] = true;
      d.draft = "";
      state.mas.msg = "✅ ¡" + word + " encontrada!";
      if (Object.keys(d.found).length >= d.words.length) {
        masFinish(100, true, "🎉 ¡Sopa completa!");
      }
    } else {
      state.mas.msg = "Esa no está (o ya la encontraste).";
    }
    return;
  }
  if (action === "reveal") {
    var found = Object.keys(d.found).length;
    d.words.forEach(function (w) { d.found[w] = true; });
    masFinish(found * 15, found === d.words.length,
      "Palabras: " + d.words.join(", ") + ". Encontraste " +
      found + ".");
  }
};

/* Crucigrama diario */
var MAS_CRUCI = [
  { word: "SOL", clue: "Estrella que nos alumbra" },
  { word: "MAR", clue: "Agua salada inmensa" },
  { word: "LUNA", clue: "Satélite de la Tierra" },
  { word: "CASA", clue: "Donde vivimos" },
  { word: "LIBRO", clue: "Se lee por páginas" },
  { word: "FLOR", clue: "Parte colorida de la planta" },
  { word: "GATO", clue: "Felino doméstico" },
  { word: "PAN", clue: "Alimento de harina horneada" }
];
MAS_INIT.crucidiario = function () {
  var rng = masSeeded("cruci-" + localDateKey());
  var entries = shuffled(MAS_CRUCI.slice(), rng).slice(0, 4);
  return { entries: entries, answers: {}, checked: false,
    finished: false };
};
MAS_RENDER.crucidiario = function (d) {
  return "<p class=\"muted\">Crucigrama de hoy (" +
    esc(localDateKey()) + "): escribe cada palabra.</p>" +
    d.entries.map(function (e, i) {
      var ok = d.checked &&
        normalizeWord(d.answers[i] || "") === e.word;
      return '<div class="field"><label for="masCruci' + i +
        '">' + (i + 1) + ". " + esc(e.clue) + " (" +
        e.word.length + " letras)" +
        (d.checked ? (ok ? " ✅" : " ❌ era " + e.word) : "") +
        '</label><input id="masCruci' + i + '" type="text" ' +
        'value="' + esc(d.answers[i] || "") + '" ' +
        'style="font-size:16px;min-height:44px" ' +
        'autocomplete="off"></div>';
    }).join("") +
    '<div class="toolbar">' +
    masBtn("check", "", "Comprobar", "primary") + "</div>";
};
MAS_ACT.crucidiario = function (action, value, d) {
  if (action !== "check" || d.finished) return;
  d.entries.forEach(function (e, i) {
    var input = paneEls.mas && paneEls.mas.querySelector
      ? paneEls.mas.querySelector("#masCruci" + i) : null;
    d.answers[i] = input ? input.value : "";
  });
  d.checked = true;
  var hits = d.entries.filter(function (e, i) {
    return normalizeWord(d.answers[i] || "") === e.word;
  }).length;
  masFinish(hits * 25, hits === d.entries.length,
    "✏️ Crucigrama de hoy: " + hits + " de " +
    d.entries.length + " palabras.");
};

/* Kakuro */
MAS_INIT.kakuro = function () {
  /* Solución: filas 3+4=7, 5+2=7; columnas 3+5=8, 4+2=6 */
  return { answers: {}, checked: false, finished: false };
};
MAS_RENDER.kakuro = function (d) {
  function cell(i) {
    return '<div class="field" style="margin:0">' +
      '<input id="masKakuro' + i + '" type="number" min="1" ' +
      'max="9" value="' + esc(d.answers[i] || "") + '" ' +
      'style="font-size:18px;min-height:52px;text-align:center" ' +
      'aria-label="Casilla ' + (i + 1) + '"></div>';
  }
  return '<p class="muted">Rellena con dígitos del 1 al 9 ' +
    "sin repetir en cada suma: filas suman 7 y 7; columnas " +
    "suman 8 y 6.</p>" +
    '<div style="display:grid;grid-template-columns:' +
    'repeat(3,64px);gap:6px;justify-content:center">' +
    '<span></span><span class="mas-sum">↓8</span>' +
    '<span class="mas-sum">↓6</span>' +
    '<span class="mas-sum">→7</span>' + cell(0) + cell(1) +
    '<span class="mas-sum">→7</span>' + cell(2) + cell(3) +
    "</div>" +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:12px">' +
    masBtn("check", "", "Comprobar", "primary") + "</div>";
};
MAS_ACT.kakuro = function (action, value, d) {
  if (action !== "check" || d.finished) return;
  var vals = [0,1,2,3].map(function (i) {
    var input = paneEls.mas && paneEls.mas.querySelector
      ? paneEls.mas.querySelector("#masKakuro" + i) : null;
    d.answers[i] = input ? input.value : "";
    return Number(d.answers[i]);
  });
  var ok = vals[0] + vals[1] === 7 && vals[2] + vals[3] === 7 &&
    vals[0] + vals[2] === 8 && vals[1] + vals[3] === 6 &&
    vals.every(function (v) { return v >= 1 && v <= 9; }) &&
    vals[0] !== vals[1] && vals[2] !== vals[3] &&
    vals[0] !== vals[2] && vals[1] !== vals[3];
  d.checked = true;
  if (ok) {
    masFinish(100, true, "🎉 ¡Kakuro resuelto!");
  } else {
    state.mas.msg = "⚠️ Aún no cuadran las sumas o se repite " +
      "algún dígito en una suma.";
  }
};

/* Nonograma */
var MAS_NONO = ["01110","10001","10101","10001","01110"];
MAS_INIT.nonograma = function () {
  return { filled: {}, finished: false };
};
function masNonoClues(line) {
  var clues = [], run = 0;
  line.split("").forEach(function (ch) {
    if (ch === "1") run++;
    else if (run) { clues.push(run); run = 0; }
  });
  if (run) clues.push(run);
  return clues.length ? clues.join(" ") : "0";
}
MAS_RENDER.nonograma = function (d) {
  var colClues = [0,1,2,3,4].map(function (c) {
    return masNonoClues(MAS_NONO.map(function (row) {
      return row[c];
    }).join(""));
  });
  var html = '<p class="muted">Pistas de columnas: ' +
    colClues.join(" · ") + ". Toca casillas para pintar el " +
    "dibujo.</p>";
  MAS_NONO.forEach(function (row, r) {
    html += '<div style="display:flex;gap:4px;align-items:center;' +
      'justify-content:center;margin-bottom:4px">' +
      '<span style="min-width:44px;text-align:right">' +
      masNonoClues(row) + "</span>" +
      row.split("").map(function (ch, c) {
        var key = r + ":" + c;
        return masCellBtn("cell", key, "",
          "min-width:44px;min-height:44px;background:" +
          (d.filled[key] ? "#333" : "#fff") +
          ";border:1px solid #999", d.finished);
      }).join("") + "</div>";
  });
  return html + '<div class="toolbar" ' +
    'style="justify-content:center">' +
    masBtn("check", "", "Comprobar", "primary") + "</div>";
};
MAS_ACT.nonograma = function (action, value, d) {
  if (d.finished) return;
  if (action === "cell") {
    d.filled[value] = !d.filled[value];
    return;
  }
  if (action === "check") {
    var ok = true;
    MAS_NONO.forEach(function (row, r) {
      row.split("").forEach(function (ch, c) {
        if (!!d.filled[r + ":" + c] !== (ch === "1")) ok = false;
      });
    });
    if (ok) {
      masFinish(100, true, "🎉 ¡Nonograma resuelto: una cara!");
    } else {
      state.mas.msg = "⚠️ El dibujo aún no coincide con las pistas.";
    }
  }
};

/* Tangram simplificado */
MAS_INIT.tangram = function () {
  return { pieces: [
      { name: "Triángulo grande", icon: "🔺", cells: 2 },
      { name: "Triángulo mediano", icon: "🔻", cells: 2 },
      { name: "Cuadrado", icon: "🟦", cells: 1 },
      { name: "Rombo", icon: "🔷", cells: 2 },
      { name: "Triángulo pequeño", icon: "▽", cells: 1 }
    ],
    placed: {}, selected: 0, finished: false };
};
var MAS_TANGRAM_TARGET = { "0:1":1,"0:2":1,"1:0":1,"1:1":1,
  "1:2":1,"1:3":1,"2:1":1,"2:2":1 };
MAS_RENDER.tangram = function (d) {
  var cells = [];
  for (var r = 0; r < 3; r++) {
    for (var c = 0; c < 4; c++) cells.push(r + ":" + c);
  }
  return '<p class="muted">Tangram simplificado: elige una ' +
    "pieza y toca las casillas de la silueta (8 casillas) " +
    "para colocarla. Cada pieza ocupa sus casillas.</p>" +
    '<div class="toolbar" style="flex-wrap:wrap">' +
    d.pieces.map(function (p, i) {
      var used = Object.values(d.placed).filter(function (x) {
        return x === i;
      }).length;
      return masBtn("piece", i,
        p.icon + " " + esc(p.name) + " (" + used + "/" +
        p.cells + ")",
        d.selected === i ? "primary" : "secondary");
    }).join("") + "</div>" +
    masGrid(cells, 4, function (key) {
      var inTarget = MAS_TANGRAM_TARGET[key];
      var piece = d.placed[key];
      return masCellBtn("cell", key,
        piece != null ? d.pieces[piece].icon : inTarget ? "·" : "",
        "min-height:56px;background:" +
        (inTarget ? "#f4ead8" : "transparent") +
        ";border:1px dashed #bbb", d.finished || !inTarget);
    });
};
MAS_ACT.tangram = function (action, value, d) {
  if (d.finished) return;
  if (action === "piece") { d.selected = Number(value); return; }
  if (action !== "cell") return;
  if (d.placed[value] != null) {
    delete d.placed[value];
    return;
  }
  var used = Object.values(d.placed).filter(function (x) {
    return x === d.selected;
  }).length;
  if (used >= d.pieces[d.selected].cells) {
    state.mas.msg = "Esa pieza ya está completa: elige otra.";
    return;
  }
  d.placed[value] = d.selected;
  if (Object.keys(d.placed).length >= 8) {
    masFinish(100, true, "🎉 ¡Silueta de tangram completada!");
  }
};

/* Cubos de colores */
MAS_INIT.cubos = function () {
  var target = Array.from({ length: 9 }, function () {
    return masRand(4);
  });
  return { target: target, mine: new Array(9).fill(0),
    taps: 0, finished: false };
};
var MAS_CUBE_COLORS = ["#e76f51", "#2a9d8f", "#e9c46a", "#4361ee"];
MAS_RENDER.cubos = function (d) {
  return "<p><b>Toques: " + d.taps + "</b> · Reproduce el " +
    "patrón tocando tus cubos para cambiar su color.</p>" +
    '<p class="muted">Patrón:</p>' +
    masGrid(d.target, 3, function (v) {
      return '<span style="min-height:44px;border-radius:8px;' +
        "background:" + MAS_CUBE_COLORS[v] + '"></span>';
    }) +
    '<p class="muted">Tus cubos:</p>' +
    masGrid(d.mine, 3, function (v, i) {
      return masCellBtn("cube", i, "",
        "min-height:56px;background:" + MAS_CUBE_COLORS[v],
        d.finished);
    });
};
MAS_ACT.cubos = function (action, value, d) {
  if (action !== "cube" || d.finished) return;
  var i = Number(value);
  d.mine[i] = (d.mine[i] + 1) % 4;
  d.taps++;
  if (d.mine.join(",") === d.target.join(",")) {
    masFinish(Math.max(10, 200 - d.taps * 5), true,
      "🎉 ¡Patrón reproducido en " + d.taps + " toques!");
  }
};

/* Piano guiado */
var MAS_PIANO_NOTES = [
  ["Do", 261.63], ["Re", 293.66], ["Mi", 329.63],
  ["Fa", 349.23], ["Sol", 392.0], ["La", 440.0],
  ["Si", 493.88], ["Do'", 523.25]
];
var MAS_MELODY = [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0];
MAS_INIT.piano = function () {
  return { step: 0, guided: true, finished: false };
};
function masPlayNote(freq) {
  try {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    if (!state.mas.audioCtx) state.mas.audioCtx = new Ctx();
    var ctx = state.mas.audioCtx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.frequency.value = freq;
    osc.type = "sine";
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001,
      ctx.currentTime + 0.7);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
    return true;
  } catch (e) { return false; }
}
MAS_RENDER.piano = function (d) {
  return '<p class="muted">Melodía guiada «Estrellita»: toca ' +
    "la tecla iluminada. O desactiva la guía y toca libre.</p>" +
    "<p><b>Nota " + Math.min(d.step + 1, MAS_MELODY.length) +
    " de " + MAS_MELODY.length + "</b></p>" +
    '<div style="display:grid;grid-template-columns:' +
    'repeat(8,minmax(0,1fr));gap:3px">' +
    MAS_PIANO_NOTES.map(function (note, i) {
      var isNext = d.guided && !d.finished &&
        MAS_MELODY[d.step] === i;
      return '<button type="button" data-games-action="mas" ' +
        'data-mas-action="key" data-value="' + i + '" ' +
        'style="min-height:120px;border-radius:0 0 8px 8px;' +
        "background:" + (isNext ? "#f6f669" : "#fff") +
        ";border:1px solid #999;color:#333;font-weight:700;" +
        'display:flex;align-items:flex-end;justify-content:center;' +
        'padding-bottom:8px">' + note[0] + "</button>";
    }).join("") + "</div>" +
    '<div class="toolbar" style="margin-top:12px">' +
    masBtn("guide", "", d.guided
      ? "🎹 Guía activada" : "🎹 Tocar libre") + "</div>";
};
MAS_ACT.piano = function (action, value, d) {
  if (action === "guide") {
    d.guided = !d.guided;
    d.step = 0;
    d.finished = false;
    return;
  }
  if (action !== "key") return;
  var i = Number(value);
  if (!masPlayNote(MAS_PIANO_NOTES[i][1])) {
    state.mas.error = "Este navegador no ha podido reproducir " +
      "el sonido del piano.";
  }
  if (!d.guided || d.finished) return;
  if (i === MAS_MELODY[d.step]) {
    d.step++;
    state.mas.msg = "";
    if (d.step >= MAS_MELODY.length) {
      masFinish(100, true, "🎉 ¡Melodía completa al piano!");
    }
  } else {
    state.mas.msg = "Esa no es: sigue la tecla iluminada.";
  }
};

/* Extras: Hanói, luces, caza números, tesoro, cadena, diferencia */
MAS_INIT.hanoi = function () {
  return { pegs: [[3, 2, 1], [], []], sel: -1, moves: 0,
    finished: false };
};
MAS_RENDER.hanoi = function (d) {
  return "<p><b>Movimientos: " + d.moves + "</b> · Mueve la " +
    "torre a la tercera clavija; nunca un disco grande sobre " +
    "uno pequeño. Toca clavija origen y destino.</p>" +
    '<div style="display:grid;grid-template-columns:' +
    'repeat(3,minmax(0,1fr));gap:8px">' +
    d.pegs.map(function (peg, i) {
      var disks = peg.slice().reverse().map(function (size) {
        return '<div style="height:22px;margin:2px auto;' +
          "width:" + (30 + size * 22) + "%;background:" +
          ["", "#e76f51", "#2a9d8f", "#4361ee"][size] +
          ';border-radius:6px"></div>';
      }).join("");
      return '<button type="button" data-games-action="mas" ' +
        'data-mas-action="peg" data-value="' + i + '" ' +
        'style="min-height:120px;background:' +
        (d.sel === i ? "#f6f669" : "var(--surface2)") +
        ';border-radius:10px;padding:8px">' + disks +
        "<b>Clavija " + (i + 1) + "</b></button>";
    }).join("") + "</div>";
};
MAS_ACT.hanoi = function (action, value, d) {
  if (action !== "peg" || d.finished) return;
  var i = Number(value);
  if (d.sel < 0) {
    if (d.pegs[i].length) d.sel = i;
    else state.mas.msg = "Esa clavija está vacía.";
    return;
  }
  if (d.sel === i) { d.sel = -1; return; }
  var disk = d.pegs[d.sel][d.pegs[d.sel].length - 1];
  var top = d.pegs[i][d.pegs[i].length - 1];
  if (top && top < disk) {
    state.mas.msg = "⚠️ Un disco grande no va sobre uno pequeño.";
    d.sel = -1;
    return;
  }
  d.pegs[i].push(d.pegs[d.sel].pop());
  d.sel = -1;
  d.moves++;
  if (d.pegs[2].length === 3) {
    masFinish(Math.max(10, 200 - d.moves * 10), true,
      "🎉 ¡Torre movida en " + d.moves + " movimientos" +
      (d.moves === 7 ? ", el mínimo posible!" : "!"));
  }
};
MAS_INIT.luces = function () {
  var lights = new Array(16).fill(false);
  for (var k = 0; k < 6; k++) {
    var i = masRand(16);
    masLucesToggle(lights, i);
  }
  if (lights.every(function (x) { return !x; })) lights[5] = true;
  return { lights: lights, moves: 0, finished: false };
};
function masLucesToggle(lights, i) {
  var r = Math.floor(i / 4), c = i % 4;
  [[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(function (dd) {
    var rr = r + dd[0], cc = c + dd[1];
    if (rr >= 0 && rr < 4 && cc >= 0 && cc < 4) {
      lights[rr * 4 + cc] = !lights[rr * 4 + cc];
    }
  });
}
MAS_RENDER.luces = function (d) {
  var cells = [];
  for (var i = 0; i < 16; i++) cells.push(i);
  return "<p><b>Toques: " + d.moves + "</b> · Cada toque " +
    "cambia esa luz y sus vecinas. Apágalas todas.</p>" +
    masGrid(cells, 4, function (i) {
      return masCellBtn("light", i, d.lights[i] ? "💡" : "·",
        "min-height:60px;background:" +
        (d.lights[i] ? "#f6f669" : "#555"), d.finished);
    });
};
MAS_ACT.luces = function (action, value, d) {
  if (action !== "light" || d.finished) return;
  masLucesToggle(d.lights, Number(value));
  d.moves++;
  if (d.lights.every(function (x) { return !x; })) {
    masFinish(Math.max(10, 200 - d.moves * 5), true,
      "🎉 ¡Todas las luces apagadas en " + d.moves + " toques!");
  }
};
MAS_INIT.cazanumeros = function () {
  return { order: shuffled(Array.from({ length: 20 },
      function (_, i) { return i + 1; })),
    next: 1, started: 0, finished: false };
};
MAS_RENDER.cazanumeros = function (d) {
  return "<p><b>Busca el " + d.next + "</b> · Toca del 1 al " +
    "20 en orden, lo más rápido que puedas.</p>" +
    masGrid(d.order, 5, function (n) {
      return masCellBtn("num", n, n,
        "min-height:52px;font-weight:800;background:" +
        (n < d.next ? "#2e7d32" : "#fff") + ";color:" +
        (n < d.next ? "#fff" : "#333"), d.finished || n < d.next);
    });
};
MAS_ACT.cazanumeros = function (action, value, d) {
  if (action !== "num" || d.finished) return;
  var n = Number(value);
  if (!d.started) d.started = Date.now();
  if (n !== d.next) {
    state.mas.msg = "⚠️ Ahora toca el " + d.next + ".";
    return;
  }
  d.next++;
  state.mas.msg = "";
  if (d.next > 20) {
    var secs = Math.round((Date.now() - d.started) / 100) / 10;
    masFinish(Math.max(10, 300 - Math.round(secs * 5)), true,
      "🎉 ¡Del 1 al 20 en " + secs + " segundos!");
  }
};
MAS_INIT.tesoro = function () {
  return { treasure: masRand(36), tried: {}, tries: 0,
    finished: false };
};
MAS_RENDER.tesoro = function (d) {
  var cells = [];
  for (var i = 0; i < 36; i++) cells.push(i);
  return "<p><b>Intentos: " + d.tries + "</b> · El tesoro " +
    "está enterrado en una casilla: te diré si estás frío, " +
    "templado o caliente.</p>" +
    masGrid(cells, 6, function (i) {
      var label = d.tried[i] || "🏖️";
      return masCellBtn("dig", i, label,
        "background:#f4ead8", d.finished || !!d.tried[i]);
    });
};
MAS_ACT.tesoro = function (action, value, d) {
  if (action !== "dig" || d.finished) return;
  var i = Number(value);
  if (d.tried[i]) return;
  d.tries++;
  if (i === d.treasure) {
    d.tried[i] = "💎";
    masFinish(Math.max(10, 200 - d.tries * 10), true,
      "🎉 ¡Tesoro encontrado en " + d.tries + " intentos!");
    return;
  }
  var dist = Math.abs(Math.floor(i / 6) -
    Math.floor(d.treasure / 6)) +
    Math.abs(i % 6 - d.treasure % 6);
  d.tried[i] = dist <= 1 ? "🔥" : dist <= 3 ? "🌤️" : "❄️";
  state.mas.msg = dist <= 1 ? "🔥 ¡Caliente, caliente!"
    : dist <= 3 ? "🌤️ Templado…" : "❄️ Frío, frío.";
};
var MAS_CADENA = ["casa","árbol","luna","avión","nube","elefante",
  "escuela","avestruz","zapato","oso","océano","ojo","oreja",
  "abeja","anillo","oveja","uva","uno","olivo","orquesta",
  "arena","ardilla","azul","lápiz","zorra","amapola","ala",
  "ancla","almohada","albahaca"];
MAS_INIT.cadena = function () {
  return { last: "casa", used: { casa: true }, rounds: 0,
    finished: false };
};
MAS_RENDER.cadena = function (d) {
  var letter = normalizeWord(d.last).slice(-1);
  return "<p>Última palabra: <b>" + esc(d.last) +
    "</b>. Di una palabra que empiece por <b>" + letter +
    "</b> (vale cualquiera; la app responde con su lista).</p>" +
    "<p><b>Rondas: " + d.rounds + "</b></p>" +
    '<div class="field"><label for="masCadenaInput">' +
    'Tu palabra</label><input id="masCadenaInput" type="text" ' +
    'style="font-size:16px;min-height:44px" ' +
    'autocomplete="off"></div>' +
    '<div class="toolbar">' +
    masBtn("say", "", "Decir palabra", "primary") +
    masBtn("giveup", "", "Me rindo") + "</div>";
};
MAS_ACT.cadena = function (action, value, d) {
  if (d.finished) return;
  if (action === "giveup") {
    masFinish(d.rounds * 10, d.rounds >= 5,
      "🔗 Cadena de " + d.rounds + " rondas.");
    return;
  }
  if (action !== "say") return;
  var input = paneEls.mas && paneEls.mas.querySelector
    ? paneEls.mas.querySelector("#masCadenaInput") : null;
  var word = (input ? input.value : "").trim().toLowerCase();
  var letter = normalizeWord(d.last).slice(-1);
  if (!word || normalizeWord(word)[0] !== letter) {
    state.mas.msg = "⚠️ Tu palabra debe empezar por " + letter + ".";
    return;
  }
  if (d.used[normalizeWord(word)]) {
    state.mas.msg = "⚠️ Esa palabra ya salió en la cadena.";
    return;
  }
  d.used[normalizeWord(word)] = true;
  d.rounds++;
  var nextLetter = normalizeWord(word).slice(-1);
  var reply = MAS_CADENA.filter(function (w) {
    return normalizeWord(w)[0] === nextLetter &&
      !d.used[normalizeWord(w)];
  })[0];
  if (!reply) {
    masFinish(d.rounds * 15, true,
      "🎉 ¡La app se queda sin palabras! Cadena de " +
      d.rounds + " rondas.");
    return;
  }
  d.used[normalizeWord(reply)] = true;
  d.last = reply;
  state.mas.msg = "La app dice «" + reply + "». Tu turno.";
};
MAS_INIT.diferencia = function () {
  var pairs = [["😀","😃"],["🍎","🍏"],["⭐","🌟"],["🐶","🐕"],
    ["🌸","🌺"],["⚽","🏀"]];
  var pair = pairs[masRand(pairs.length)];
  return { base: pair[0], odd: pair[1], oddAt: masRand(36),
    round: 1, started: Date.now(), finished: false };
};
MAS_RENDER.diferencia = function (d) {
  var cells = [];
  for (var i = 0; i < 36; i++) cells.push(i);
  return "<p><b>Ronda " + d.round + " de 5</b> · Encuentra " +
    "el emoji distinto.</p>" +
    masGrid(cells, 6, function (i) {
      return masCellBtn("cell", i,
        i === d.oddAt ? d.odd : d.base,
        "background:var(--surface2);font-size:24px", d.finished);
    });
};
MAS_ACT.diferencia = function (action, value, d) {
  if (action !== "cell" || d.finished) return;
  if (Number(value) !== d.oddAt) {
    state.mas.msg = "⚠️ Ese es igual que los demás: sigue mirando.";
    return;
  }
  if (d.round >= 5) {
    var secs = Math.round((Date.now() - d.started) / 100) / 10;
    masFinish(Math.max(10, 300 - Math.round(secs * 5)), true,
      "🎉 ¡5 diferencias en " + secs + " segundos!");
    return;
  }
  var fresh = MAS_INIT.diferencia();
  fresh.round = d.round + 1;
  fresh.started = d.started;
  state.mas.d = fresh;
  state.mas.msg = "✅ ¡Encontrado! Ronda " + fresh.round + ".";
};

/* Juegos de lienzo (canvas): bloques, snake, pinball, fruta,
   carrera, pájaro, ladrillos, torres, globos y dibujo. */
var MAS_TICK = {}, MAS_CANVAS_CLICK = {};
function masCanvasHtml(d) {
  return '<canvas id="masCanvas" width="' + d.canvas.w +
    '" height="' + d.canvas.h + '" style="width:100%;' +
    "max-width:420px;display:block;margin:0 auto;" +
    'border-radius:12px;background:#1d2b3a;touch-action:none" ' +
    'aria-label="Zona de juego"></canvas>';
}
function masDrawBox(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
function masDrawText(ctx, text, x, y, size, color) {
  ctx.fillStyle = color || "#fff";
  ctx.font = "bold " + (size || 16) + "px sans-serif";
  ctx.fillText(text, x, y);
}

/* Bloques que caen */
var MAS_TETRA = [
  [[0,0],[1,0],[2,0],[3,0]], [[0,0],[1,0],[0,1],[1,1]],
  [[0,0],[1,0],[2,0],[1,1]], [[1,0],[2,0],[0,1],[1,1]],
  [[0,0],[1,0],[1,1],[2,1]], [[0,0],[0,1],[1,1],[2,1]],
  [[2,0],[0,1],[1,1],[2,1]]
];
var MAS_TETRA_COLORS = ["#00bbf9","#f6e8c9","#9b5de5",
  "#80ed99","#e76f51","#4361ee","#ff9770"];
MAS_INIT.bloques = function () {
  var d = { canvas: { w: 300, h: 480 },
    grid: Array.from({ length: 20 }, function () {
      return new Array(10).fill(-1);
    }),
    piece: null, score: 0, lines: 0, tick: 0, finished: false };
  masBloquesNew(d);
  return d;
};
function masBloquesNew(d) {
  var kind = masRand(7);
  d.piece = { kind: kind, cells: MAS_TETRA[kind].map(
      function (c) { return c.slice(); }),
    x: 3, y: 0 };
  if (!masBloquesFits(d, d.piece)) {
    masFinish(d.score, d.lines >= 10,
      "🧱 Fin: " + d.lines + " líneas y " + d.score + " puntos.");
  }
}
function masBloquesFits(d, piece) {
  return piece.cells.every(function (c) {
    var x = piece.x + c[0], y = piece.y + c[1];
    return x >= 0 && x < 10 && y < 20 &&
      (y < 0 || d.grid[y][x] < 0);
  });
}
function masBloquesLock(d) {
  d.piece.cells.forEach(function (c) {
    var x = d.piece.x + c[0], y = d.piece.y + c[1];
    if (y >= 0) d.grid[y][x] = d.piece.kind;
  });
  var before = d.grid.length;
  d.grid = d.grid.filter(function (row) {
    return row.some(function (v) { return v < 0; });
  });
  var cleared = before - d.grid.length;
  while (d.grid.length < 20) {
    d.grid.unshift(new Array(10).fill(-1));
  }
  if (cleared) {
    d.lines += cleared;
    d.score += [0, 100, 300, 500, 800][cleared];
  }
  d.score += 10;
  masBloquesNew(d);
}
MAS_TICK.bloques = function (d, ctx) {
  if (!d.finished && ++d.tick % 10 === 0) {
    d.piece.y++;
    if (!masBloquesFits(d, d.piece)) {
      d.piece.y--;
      masBloquesLock(d);
    }
  }
  masDrawBox(ctx, 0, 0, 300, 480, "#1d2b3a");
  d.grid.forEach(function (row, y) {
    row.forEach(function (v, x) {
      if (v >= 0) {
        masDrawBox(ctx, x * 30 + 1, y * 24 + 1, 28, 22,
          MAS_TETRA_COLORS[v]);
      }
    });
  });
  if (d.piece) {
    d.piece.cells.forEach(function (c) {
      masDrawBox(ctx, (d.piece.x + c[0]) * 30 + 1,
        (d.piece.y + c[1]) * 24 + 1, 28, 22,
        MAS_TETRA_COLORS[d.piece.kind]);
    });
  }
  masDrawText(ctx, "Puntos " + d.score + " · Líneas " +
    d.lines, 10, 20, 15);
};
MAS_RENDER.bloques = function (d) {
  return masCanvasHtml(d) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:10px;flex-wrap:wrap">' +
    masBtn("left", "", "⬅️") + masBtn("rotate", "", "🔄 Girar") +
    masBtn("right", "", "➡️") + masBtn("down", "", "⬇️ Bajar") +
    masBtn("drop", "", "⏬ Soltar", "primary") + "</div>";
};
MAS_ACT.bloques = function (action, value, d) {
  if (d.finished || !d.piece) return false;
  var p = d.piece;
  if (action === "left") {
    p.x--;
    if (!masBloquesFits(d, p)) p.x++;
  } else if (action === "right") {
    p.x++;
    if (!masBloquesFits(d, p)) p.x--;
  } else if (action === "down") {
    p.y++;
    if (!masBloquesFits(d, p)) { p.y--; masBloquesLock(d); }
  } else if (action === "drop") {
    while (true) {
      p.y++;
      if (!masBloquesFits(d, p)) { p.y--; break; }
    }
    masBloquesLock(d);
  } else if (action === "rotate") {
    var old = p.cells;
    p.cells = p.cells.map(function (c) { return [-c[1], c[0]]; });
    if (!masBloquesFits(d, p)) p.cells = old;
  }
  return false;
};

/* Snake */
MAS_INIT.snake = function () {
  return { canvas: { w: 320, h: 320 },
    snake: [[8,8],[7,8],[6,8]], dir: [1,0], nextDir: [1,0],
    food: [12, 8], score: 0, tick: 0, finished: false };
};
MAS_TICK.snake = function (d, ctx) {
  if (!d.finished && ++d.tick % 4 === 0) {
    d.dir = d.nextDir;
    var head = [d.snake[0][0] + d.dir[0],
      d.snake[0][1] + d.dir[1]];
    if (head[0] < 0 || head[0] > 15 || head[1] < 0 ||
        head[1] > 15 || d.snake.some(function (s) {
          return s[0] === head[0] && s[1] === head[1];
        })) {
      masFinish(d.score, d.score >= 100,
        "🐛 Fin de la serpiente: " + d.score + " puntos.");
    } else {
      d.snake.unshift(head);
      if (head[0] === d.food[0] && head[1] === d.food[1]) {
        d.score += 10;
        d.food = [masRand(16), masRand(16)];
      } else d.snake.pop();
    }
  }
  masDrawBox(ctx, 0, 0, 320, 320, "#17301f");
  masDrawBox(ctx, d.food[0] * 20 + 2, d.food[1] * 20 + 2,
    16, 16, "#e76f51");
  d.snake.forEach(function (s, i) {
    masDrawBox(ctx, s[0] * 20 + 1, s[1] * 20 + 1, 18, 18,
      i === 0 ? "#a7e08b" : "#4caf50");
  });
  masDrawText(ctx, "Puntos " + d.score, 10, 20, 15);
};
MAS_RENDER.snake = function (d) {
  return masCanvasHtml(d) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:10px;flex-wrap:wrap">' +
    masBtn("dir", "up", "⬆️") + masBtn("dir", "left", "⬅️") +
    masBtn("dir", "down", "⬇️") + masBtn("dir", "right", "➡️") +
    "</div>";
};
MAS_ACT.snake = function (action, value, d) {
  if (action !== "dir") return false;
  var dirs = { up: [0,-1], down: [0,1], left: [-1,0],
    right: [1,0] };
  var nd = dirs[value];
  if (nd && !(nd[0] === -d.dir[0] && nd[1] === -d.dir[1])) {
    d.nextDir = nd;
  }
  return false;
};

/* Pinball sencillo */
MAS_INIT.pinball = function () {
  return { canvas: { w: 320, h: 440 },
    ball: { x: 290, y: 400, vx: 0, vy: 0 }, launched: false,
    score: 0, balls: 3, flipL: 0, flipR: 0, finished: false };
};
MAS_TICK.pinball = function (d, ctx) {
  var b = d.ball;
  if (!d.finished && d.launched) {
    b.vy += 0.18;
    b.x += b.vx;
    b.y += b.vy;
    if (b.x < 12) { b.x = 12; b.vx = Math.abs(b.vx); }
    if (b.x > 308) { b.x = 308; b.vx = -Math.abs(b.vx); }
    if (b.y < 12) { b.y = 12; b.vy = Math.abs(b.vy); }
    [[80,110],[160,80],[240,110],[120,190],[200,190]]
      .forEach(function (peg) {
        var dx = b.x - peg[0], dy = b.y - peg[1];
        var dist = Math.hypot(dx, dy);
        if (dist < 24 && dist > 0) {
          b.vx = dx / dist * 5;
          b.vy = dy / dist * 5;
          d.score += 25;
        }
      });
    var flipperY = 405;
    if (b.y > flipperY - 14 && b.y < flipperY + 10 &&
        b.vy > 0) {
      if (b.x > 70 && b.x < 145 && d.flipL > 0) {
        b.vy = -9; b.vx = (b.x - 107) / 8; d.score += 10;
      }
      if (b.x > 175 && b.x < 250 && d.flipR > 0) {
        b.vy = -9; b.vx = (b.x - 212) / 8; d.score += 10;
      }
    }
    if (d.flipL > 0) d.flipL--;
    if (d.flipR > 0) d.flipR--;
    if (b.y > 450) {
      d.balls--;
      if (d.balls <= 0) {
        masFinish(d.score, d.score >= 300,
          "🕹️ Pinball terminado: " + d.score + " puntos.");
      } else {
        d.ball = { x: 290, y: 400, vx: 0, vy: 0 };
        d.launched = false;
        state.mas.msg = "Bola perdida: quedan " + d.balls + ".";
        renderMas();
        return;
      }
    }
  }
  masDrawBox(ctx, 0, 0, 320, 440, "#241b3a");
  [[80,110],[160,80],[240,110],[120,190],[200,190]]
    .forEach(function (peg) {
      ctx.beginPath();
      ctx.arc(peg[0], peg[1], 14, 0, Math.PI * 2);
      ctx.fillStyle = "#e9c46a";
      ctx.fill();
    });
  masDrawBox(ctx, 70, d.flipL > 0 ? 390 : 405, 75, 10, "#e76f51");
  masDrawBox(ctx, 175, d.flipR > 0 ? 390 : 405, 75, 10, "#2a9d8f");
  ctx.beginPath();
  ctx.arc(b.x, b.y, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  masDrawText(ctx, "Puntos " + d.score + " · Bolas " +
    d.balls, 10, 22, 15);
};
MAS_RENDER.pinball = function (d) {
  return masCanvasHtml(d) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:10px;flex-wrap:wrap">' +
    masBtn("flip", "left", "⬅️ Paleta", "primary") +
    masBtn("launch", "", "🚀 Lanzar bola") +
    masBtn("flip", "right", "Paleta ➡️", "primary") + "</div>";
};
MAS_ACT.pinball = function (action, value, d) {
  if (action === "launch" && !d.launched && !d.finished) {
    d.launched = true;
    d.ball.vx = -2 - Math.random() * 2;
    d.ball.vy = -11;
  }
  if (action === "flip") {
    if (value === "left") d.flipL = 6;
    else d.flipR = 6;
  }
  return false;
};

/* Atrapa la fruta */
MAS_INIT.fruta = function () {
  return { canvas: { w: 320, h: 400 }, basket: 140,
    items: [], score: 0, lives: 3, tick: 0, finished: false };
};
MAS_TICK.fruta = function (d, ctx) {
  if (!d.finished) {
    if (++d.tick % 28 === 0) {
      d.items.push({ x: 16 + masRand(288), y: -16,
        bad: Math.random() < 0.18,
        icon: ["🍎","🍐","🍊","🍓"][masRand(4)] });
    }
    d.items = d.items.filter(function (item) {
      item.y += 3.4;
      if (item.y > 352 && item.y < 386 &&
          Math.abs(item.x - (d.basket + 40)) < 48) {
        if (item.bad) {
          d.lives--;
          state.mas.msg = "💣 ¡Eso era una bomba!";
        } else d.score += 10;
        return false;
      }
      if (item.y > 410) {
        if (!item.bad) d.lives--;
        return false;
      }
      return true;
    });
    if (d.lives <= 0) {
      masFinish(d.score, d.score >= 150,
        "🍎 Fin: " + d.score + " puntos atrapando fruta.");
    }
  }
  masDrawBox(ctx, 0, 0, 320, 400, "#bfe3f0");
  ctx.font = "30px sans-serif";
  d.items.forEach(function (item) {
    ctx.fillText(item.bad ? "💣" : item.icon, item.x - 15, item.y);
  });
  masDrawBox(ctx, d.basket, 362, 80, 22, "#8a5a3b");
  masDrawText(ctx, "🧺", d.basket + 24, 386, 28, "#333");
  masDrawText(ctx, "Puntos " + d.score + " · Vidas " +
    "❤️".repeat(Math.max(0, d.lives)), 10, 24, 15, "#234");
};
MAS_RENDER.fruta = function (d) {
  return masCanvasHtml(d) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:10px">' +
    masBtn("move", "left", "⬅️ Cesta", "primary") +
    masBtn("move", "right", "Cesta ➡️", "primary") + "</div>" +
    '<p class="muted">También puedes tocar el lienzo para ' +
    "mover la cesta.</p>";
};
MAS_ACT.fruta = function (action, value, d) {
  if (action === "move") {
    d.basket = Math.max(0, Math.min(240,
      d.basket + (value === "left" ? -36 : 36)));
  }
  return false;
};
MAS_CANVAS_CLICK.fruta = function (d, x) {
  d.basket = Math.max(0, Math.min(240, x - 40));
};

/* Carrera esquivando */
MAS_INIT.carrera = function () {
  return { canvas: { w: 320, h: 440 }, lane: 1, cars: [],
    score: 0, tick: 0, finished: false };
};
MAS_TICK.carrera = function (d, ctx) {
  if (!d.finished) {
    d.score++;
    if (++d.tick % 34 === 0) {
      d.cars.push({ lane: masRand(3), y: -60 });
    }
    var crash = false;
    d.cars = d.cars.filter(function (car) {
      car.y += 5.2;
      if (car.lane === d.lane && car.y > 330 && car.y < 420) {
        crash = true;
      }
      return car.y < 470;
    });
    if (crash) {
      masFinish(d.score, d.score >= 600,
        "🏎️ ¡Choque! Distancia: " + d.score + " metros.");
    }
  }
  masDrawBox(ctx, 0, 0, 320, 440, "#333");
  [106, 213].forEach(function (x) {
    for (var y = (d.tick * 6) % 60 - 60; y < 440; y += 60) {
      masDrawBox(ctx, x, y, 6, 34, "#f6e8c9");
    }
  });
  ctx.font = "44px sans-serif";
  d.cars.forEach(function (car) {
    ctx.fillText("🚙", car.lane * 106 + 28, car.y);
  });
  ctx.fillText("🏎️", d.lane * 106 + 28, 405);
  masDrawText(ctx, d.score + " m", 10, 24, 16);
};
MAS_RENDER.carrera = function (d) {
  return masCanvasHtml(d) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:10px">' +
    masBtn("lane", "left", "⬅️ Carril", "primary") +
    masBtn("lane", "right", "Carril ➡️", "primary") + "</div>";
};
MAS_ACT.carrera = function (action, value, d) {
  if (action === "lane") {
    d.lane = Math.max(0, Math.min(2,
      d.lane + (value === "left" ? -1 : 1)));
  }
  return false;
};

/* Pájaro entre tuberías */
MAS_INIT.pajaro = function () {
  return { canvas: { w: 360, h: 440 }, y: 200, vy: 0,
    pipes: [{ x: 360, gap: 150 }], score: 0, started: false,
    finished: false };
};
MAS_TICK.pajaro = function (d, ctx) {
  if (!d.finished && d.started) {
    d.vy += 0.42;
    d.y += d.vy;
    var crash = d.y < 0 || d.y > 424;
    d.pipes.forEach(function (pipe) {
      pipe.x -= 3;
      if (!pipe.scored && pipe.x < 52) {
        pipe.scored = true;
        d.score++;
      }
      if (pipe.x < 86 && pipe.x + 58 > 52 &&
          (d.y < pipe.gap - 62 || d.y > pipe.gap + 62)) {
        crash = true;
      }
    });
    d.pipes = d.pipes.filter(function (p) { return p.x > -70; });
    if (!d.pipes.length ||
        d.pipes[d.pipes.length - 1].x < 190) {
      d.pipes.push({ x: 380, gap: 90 + masRand(250) });
    }
    if (crash) {
      masFinish(d.score * 10, d.score >= 10,
        "🐦 Fin del vuelo: " + d.score + " tuberías.");
    }
  }
  masDrawBox(ctx, 0, 0, 360, 440, "#aee2f5");
  d.pipes.forEach(function (pipe) {
    masDrawBox(ctx, pipe.x, 0, 58, pipe.gap - 70, "#2e7d32");
    masDrawBox(ctx, pipe.x, pipe.gap + 70, 58,
      440 - pipe.gap - 70, "#2e7d32");
  });
  ctx.font = "36px sans-serif";
  ctx.fillText("🐦", 52, d.y + 12);
  masDrawText(ctx, "Tuberías: " + d.score, 10, 26, 17, "#234");
  if (!d.started) {
    masDrawText(ctx, "Toca para volar", 112, 220, 22, "#234");
  }
};
MAS_RENDER.pajaro = function (d) {
  return masCanvasHtml(d) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:10px">' +
    masBtn("flap", "", "🐦 ¡Aletear!", "primary") + "</div>" +
    '<p class="muted">También vale tocar el lienzo.</p>';
};
function masPajaroFlap(d) {
  if (d.finished) return;
  d.started = true;
  d.vy = -7.2;
}
MAS_ACT.pajaro = function (action, value, d) {
  if (action === "flap") masPajaroFlap(d);
  return false;
};
MAS_CANVAS_CLICK.pajaro = function (d) { masPajaroFlap(d); };

/* Rompe ladrillos */
MAS_INIT.ladrillos = function () {
  var bricks = [];
  for (var r = 0; r < 5; r++) {
    for (var c = 0; c < 8; c++) bricks.push({ r: r, c: c });
  }
  return { canvas: { w: 360, h: 440 }, paddle: 140,
    ball: { x: 180, y: 360, vx: 3, vy: -4 }, bricks: bricks,
    score: 0, lives: 3, started: false, finished: false };
};
MAS_TICK.ladrillos = function (d, ctx) {
  var b = d.ball;
  if (!d.finished && d.started) {
    b.x += b.vx;
    b.y += b.vy;
    if (b.x < 10 || b.x > 350) b.vx = -b.vx;
    if (b.y < 10) b.vy = Math.abs(b.vy);
    if (b.y > 392 && b.y < 414 && b.vy > 0 &&
        b.x > d.paddle && b.x < d.paddle + 80) {
      b.vy = -Math.abs(b.vy);
      b.vx = (b.x - (d.paddle + 40)) / 9;
    }
    d.bricks = d.bricks.filter(function (brick) {
      var x = brick.c * 44 + 6, y = brick.r * 26 + 46;
      if (b.x > x && b.x < x + 40 && b.y > y && b.y < y + 20) {
        b.vy = -b.vy;
        d.score += 10;
        return false;
      }
      return true;
    });
    if (!d.bricks.length) {
      masFinish(d.score + 100, true,
        "🎉 ¡Muro de ladrillos derribado!");
    }
    if (b.y > 450) {
      d.lives--;
      if (d.lives <= 0) {
        masFinish(d.score, d.score >= 200,
          "🧱 Fin: " + d.score + " puntos.");
      } else {
        d.ball = { x: 180, y: 360, vx: 3, vy: -4 };
        d.started = false;
        state.mas.msg = "Bola perdida: quedan " + d.lives + ".";
        renderMas();
        return;
      }
    }
  }
  masDrawBox(ctx, 0, 0, 360, 440, "#20242e");
  var colors = ["#e76f51","#ff9770","#e9c46a","#2a9d8f","#4361ee"];
  d.bricks.forEach(function (brick) {
    masDrawBox(ctx, brick.c * 44 + 6, brick.r * 26 + 46,
      40, 20, colors[brick.r]);
  });
  masDrawBox(ctx, d.paddle, 402, 80, 12, "#f6e8c9");
  ctx.beginPath();
  ctx.arc(b.x, b.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  masDrawText(ctx, "Puntos " + d.score + " · Bolas " +
    d.lives, 10, 24, 15);
};
MAS_RENDER.ladrillos = function (d) {
  return masCanvasHtml(d) +
    '<div class="toolbar" style="justify-content:center;' +
    'margin-top:10px;flex-wrap:wrap">' +
    masBtn("move", "left", "⬅️ Pala", "primary") +
    masBtn("start", "", "🚀 Lanzar") +
    masBtn("move", "right", "Pala ➡️", "primary") + "</div>";
};
MAS_ACT.ladrillos = function (action, value, d) {
  if (action === "move") {
    d.paddle = Math.max(0, Math.min(280,
      d.paddle + (value === "left" ? -34 : 34)));
  }
  if (action === "start") d.started = true;
  return false;
};
MAS_CANVAS_CLICK.ladrillos = function (d, x) {
  d.paddle = Math.max(0, Math.min(280, x - 40));
  d.started = true;
};

/* Defensa de torres sencilla */
MAS_INIT.torres = function () {
  return { canvas: { w: 360, h: 360 }, towers: [],
    enemies: [], gold: 60, lives: 10, wave: 0, tick: 0,
    score: 0, finished: false };
};
MAS_TICK.torres = function (d, ctx) {
  if (!d.finished) {
    d.tick++;
    if (d.tick % 90 === 0 && d.wave < 30) {
      d.wave++;
      d.enemies.push({ x: -16, y: 168,
        hp: 3 + Math.floor(d.wave / 3), speed: 1.15 });
    }
    d.enemies = d.enemies.filter(function (e) {
      e.x += e.speed;
      if (e.x > 372) {
        d.lives--;
        return false;
      }
      return e.hp > 0;
    });
    if (d.tick % 16 === 0) {
      d.towers.forEach(function (t) {
        var target = d.enemies.filter(function (e) {
          return Math.hypot(e.x - t.x, e.y - t.y) < 105;
        })[0];
        if (target) {
          target.hp--;
          t.flash = 4;
          if (target.hp <= 0) {
            d.gold += 8;
            d.score += 10;
          }
        }
      });
      d.enemies = d.enemies.filter(function (e) {
        return e.hp > 0;
      });
    }
    d.towers.forEach(function (t) {
      if (t.flash > 0) t.flash--;
    });
    if (d.lives <= 0) {
      masFinish(d.score, false,
        "🏰 La base ha caído en la oleada " + d.wave + ".");
    } else if (d.wave >= 30 && !d.enemies.length) {
      masFinish(d.score + 100, true,
        "🎉 ¡Base defendida en 30 oleadas!");
    }
  }
  masDrawBox(ctx, 0, 0, 360, 360, "#9dbf7a");
  masDrawBox(ctx, 0, 148, 360, 44, "#c9a86a");
  ctx.font = "28px sans-serif";
  ctx.fillText("🏰", 326, 182);
  d.towers.forEach(function (t) {
    ctx.fillText(t.flash > 0 ? "💥" : "🗼", t.x - 14, t.y + 10);
  });
  d.enemies.forEach(function (e) {
    ctx.fillText("👾", e.x - 14, e.y + 10);
  });
  masDrawText(ctx, "Oro " + d.gold + " · Vidas " + d.lives +
    " · Oleada " + d.wave + "/30", 10, 24, 15, "#234");
};
MAS_RENDER.torres = function (d) {
  return masCanvasHtml(d) +
    '<p class="muted">Toca el campo (fuera del camino) para ' +
    "poner una torre: cuesta 30 de oro. Cada enemigo caído " +
    "da 8.</p>";
};
MAS_CANVAS_CLICK.torres = function (d, x, y) {
  if (d.finished) return;
  if (y > 140 && y < 200) {
    state.mas.msg = "⚠️ En el camino no: pon la torre al lado.";
    renderMas();
    return;
  }
  if (d.gold < 30) {
    state.mas.msg = "⚠️ Te falta oro para otra torre.";
    renderMas();
    return;
  }
  d.gold -= 30;
  d.towers.push({ x: x, y: y, flash: 0 });
  state.mas.msg = "🗼 Torre colocada.";
};

/* Caza globos */
MAS_INIT.globos = function () {
  return { canvas: { w: 360, h: 440 }, balloons: [],
    score: 0, missed: 0, tick: 0, finished: false };
};
MAS_TICK.globos = function (d, ctx) {
  if (!d.finished) {
    if (++d.tick % 36 === 0) {
      d.balloons.push({ x: 30 + masRand(300), y: 470,
        color: ["#e76f51","#2a9d8f","#e9c46a","#4361ee",
          "#f15bb5"][masRand(5)] });
    }
    d.balloons = d.balloons.filter(function (b) {
      b.y -= 2.1;
      if (b.y < -40) {
        d.missed++;
        return false;
      }
      return true;
    });
    if (d.missed >= 8) {
      masFinish(d.score, d.score >= 200,
        "🎈 Fin: " + d.score + " puntos cazando globos.");
    }
  }
  masDrawBox(ctx, 0, 0, 360, 440, "#aee2f5");
  d.balloons.forEach(function (b) {
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, 24, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + 30);
    ctx.lineTo(b.x, b.y + 52);
    ctx.strokeStyle = "#555";
    ctx.stroke();
  });
  masDrawText(ctx, "Puntos " + d.score + " · Escapados " +
    d.missed + "/8", 10, 24, 15, "#234");
};
MAS_RENDER.globos = function (d) {
  return masCanvasHtml(d) +
    '<p class="muted">Toca los globos para explotarlos ' +
    "antes de que escapen por arriba.</p>";
};
MAS_CANVAS_CLICK.globos = function (d, x, y) {
  var hit = -1;
  d.balloons.forEach(function (b, i) {
    if (Math.hypot(b.x - x, b.y - y) < 38) hit = i;
  });
  if (hit >= 0) {
    d.balloons.splice(hit, 1);
    d.score += 10;
  }
};

/* Dibujo libre */
MAS_INIT.dibujo = function () {
  return { canvas: { w: 360, h: 400 }, color: "#222222",
    size: 5, strokes: [], current: null, finished: false };
};
MAS_TICK.dibujo = function (d, ctx) {
  masDrawBox(ctx, 0, 0, 360, 400, "#ffffff");
  d.strokes.concat(d.current ? [d.current] : [])
    .forEach(function (stroke) {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = "round";
      ctx.beginPath();
      stroke.points.forEach(function (p, i) {
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      });
      ctx.stroke();
    });
};
MAS_RENDER.dibujo = function (d) {
  var colors = ["#222222","#c62828","#2a9d8f","#4361ee",
    "#e9a13b","#9b5de5"];
  return masCanvasHtml(d) +
    '<div class="toolbar" style="flex-wrap:wrap;' +
    'margin-top:10px">' +
    colors.map(function (c) {
      return masBtn("color", c,
        '<span style="display:inline-block;width:20px;' +
        "height:20px;border-radius:50%;background:" + c +
        '"></span>', d.color === c ? "primary" : "secondary");
    }).join("") +
    masBtn("size", "", "Grosor: " + d.size) +
    masBtn("undo", "", "↩️ Deshacer") +
    masBtn("clear", "", "🧹 Borrar") +
    masBtn("save", "", "💾 Guardar obra", "primary") +
    "</div>" +
    '<p class="muted">Dibuja con el dedo sobre el lienzo. ' +
    "Guardar descarga tu dibujo como imagen en este " +
    "dispositivo.</p>";
};
MAS_ACT.dibujo = function (action, value, d) {
  if (action === "color") d.color = value;
  else if (action === "size") {
    d.size = d.size >= 12 ? 3 : d.size + 3;
  } else if (action === "undo") d.strokes.pop();
  else if (action === "clear") d.strokes = [];
  else if (action === "save") {
    var canvas = paneEls.mas && paneEls.mas.querySelector
      ? paneEls.mas.querySelector("#masCanvas") : null;
    if (canvas && canvas.toDataURL) {
      var link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = "mi-todo-dibujo.png";
      link.click();
      masRecord(d.strokes.length, true);
      state.mas.recorded = false;
      state.mas.msg = "💾 Dibujo guardado como imagen.";
    } else {
      state.mas.error = "No se pudo guardar el dibujo en " +
        "este navegador.";
    }
  }
  return true;
};

/* ---------- Catálogo y motor de Más juegos ---------- */
function masStart(id) {
  var m = masEnsure();
  if (!masInfo(id) || !MAS_INIT[id]) return;
  masStopTimer();
  m.juego = id;
  m.d = MAS_INIT[id]();
  m.msg = "";
  m.error = "";
  m.paused = false;
  m.recorded = false;
  renderMas();
}
function masCatalogHtml() {
  var m = masEnsure();
  return '<div class="section-head games-head"><div>' +
    "<h2>🎲 Más juegos</h2><p>" + MAS_JUEGOS.length +
    " juegos generales para ratos cortos: tablero, cartas, " +
    "dados, habilidad y dibujo. Sin dinero real ni apuestas; " +
    "los récords se guardan cifrados en este dispositivo.</p>" +
    "</div></div>" +
    (m.recordsNote
      ? '<p class="muted" role="alert">⚠️ ' +
        esc(m.recordsNote) + "</p>"
      : "") +
    '<div class="games-menu-grid" style="display:grid;' +
    'grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">' +
    MAS_JUEGOS.map(function (j) {
      var r = m.records[j.id];
      return '<button type="button" class="module-card ' +
        'games-menu-card" data-games-action="mas" ' +
        'data-mas-action="open" data-value="' + j.id + '" ' +
        'style="min-height:118px;text-align:left">' +
        '<span class="module-icon">' + j.icon + "</span><b>" +
        esc(j.nombre) + "</b><small>" + esc(j.desc) +
        (r ? '<br><span class="games-menu-best">🏆 ' +
          r.partidas + " partidas" +
          (r.mejor !== null ? " · récord " + r.mejor : "") +
          "</span>" : "") +
        "</small></button>";
    }).join("") + "</div>";
}
function renderMas() {
  var m = masEnsure();
  masStopTimer();
  if (!m.juego) {
    setPane("mas", masCatalogHtml());
    return;
  }
  var info = masInfo(m.juego);
  var r = m.records[m.juego];
  var body = "";
  try {
    body = MAS_RENDER[m.juego](m.d);
  } catch (err) {
    body = '<p role="alert">⚠️ Este juego no ha podido ' +
      "dibujarse: " + esc(err && err.message
        ? err.message : "error") + "</p>";
  }
  setPane("mas",
    '<div class="section-head games-head"><div><h2>' +
    info.icon + " " + esc(info.nombre) + "</h2><p>" +
    esc(info.desc) + "</p></div>" +
    '<button type="button" class="btn secondary games-back" ' +
    'data-games-action="mas" data-mas-action="catalog" ' +
    'data-value="">← Más juegos</button></div>' +
    (r ? '<p class="muted">🏆 ' + r.partidas + " partidas · " +
      r.victorias + " victorias" +
      (r.mejor !== null ? " · récord " + r.mejor : "") +
      " (guardado cifrado en este dispositivo)</p>" : "") +
    (m.recordsNote
      ? '<p class="muted" role="alert">⚠️ ' +
        esc(m.recordsNote) + "</p>"
      : "") +
    (m.error
      ? '<p role="alert">⚠️ ' + esc(m.error) + "</p>" : "") +
    messageHtml(m.paused
      ? "⏸️ En pausa: toca Seguir para continuar."
      : m.msg) +
    body +
    '<div class="toolbar" style="margin-top:14px;' +
    'flex-wrap:wrap">' +
    masBtn("pause", "", m.paused ? "▶️ Seguir" : "⏸️ Pausa") +
    masBtn("restart", "", "↻ Reiniciar") +
    masBtn("catalog", "", "← Todos los juegos") +
    "</div>");
  masBindCanvas();
}
function masBindCanvas() {
  var m = masEnsure();
  if (!m.juego || !m.d.canvas || !paneEls.mas ||
      !paneEls.mas.querySelector) return;
  var canvas = paneEls.mas.querySelector("#masCanvas");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var tick = MAS_TICK[m.juego];
  function draw() {
    if (tick) {
      try { tick(m.d, ctx); } catch (err) {
        masStopTimer();
        m.error = "El juego se ha detenido por un error: " +
          (err && err.message ? err.message : "error");
        var el = paneEls.mas.querySelector(".games-message");
        if (el) el.textContent = "⚠️ " + m.error;
      }
    }
  }
  draw();
  if (!m.paused && !m.d.finished && tick &&
      m.juego !== "dibujo") {
    m.timer = setInterval(function () {
      if (!state.mas || state.mas.juego !== m.juego ||
          state.mas.paused) return;
      draw();
      if (m.d.finished) {
        masStopTimer();
        renderMas();
      }
    }, 50);
  }
  function pos(e) {
    var rect = canvas.getBoundingClientRect();
    var touch = e.touches && e.touches[0]
      ? e.touches[0] : e;
    return [
      (touch.clientX - rect.left) * canvas.width / rect.width,
      (touch.clientY - rect.top) * canvas.height / rect.height
    ];
  }
  canvas.addEventListener("pointerdown", function (e) {
    if (m.paused) return;
    var p = pos(e);
    if (m.juego === "dibujo") {
      m.d.current = { color: m.d.color, size: m.d.size,
        points: [p] };
      draw();
      return;
    }
    if (MAS_CANVAS_CLICK[m.juego]) {
      MAS_CANVAS_CLICK[m.juego](m.d, p[0], p[1]);
      draw();
    }
  });
  canvas.addEventListener("pointermove", function (e) {
    if (m.juego === "dibujo" && m.d.current) {
      m.d.current.points.push(pos(e));
      draw();
    }
  });
  canvas.addEventListener("pointerup", function () {
    if (m.juego === "dibujo" && m.d.current) {
      m.d.strokes.push(m.d.current);
      m.d.current = null;
      draw();
    }
  });
}
function masClick(action, value) {
  var m = masEnsure();
  if (action === "open") { masStart(value); return; }
  if (action === "catalog") {
    masStopTimer();
    m.juego = null;
    renderMas();
    return;
  }
  if (action === "restart") {
    if (m.juego) masStart(m.juego);
    return;
  }
  if (action === "pause") {
    m.paused = !m.paused;
    renderMas();
    return;
  }
  if (!m.juego || m.paused) {
    if (m.paused) {
      m.msg = "⏸️ Está en pausa: toca Seguir.";
      renderMas();
    }
    return;
  }
  var handler = MAS_ACT[m.juego];
  if (!handler) return;
  var result;
  try {
    result = handler(action, value, m.d);
  } catch (err) {
    m.error = "Algo ha fallado en el juego: " +
      (err && err.message ? err.message : "error") +
      ". Puedes reiniciar la partida.";
    renderMas();
    return;
  }
  if (result !== false) renderMas();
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
  if (id !== "mas") masStopTimer();
  if (id === "mas" && paneEls.mas) renderMas();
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
  if (action === "mas") masClick(t.getAttribute("data-mas-action"), value);
  else if (action === "menu") goMenu();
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
    MAS_JUEGOS: MAS_JUEGOS, masInfo: masInfo,
    masRecordsNormalizar: masRecordsNormalizar,
    MAS_INIT: MAS_INIT, MAS_RENDER: MAS_RENDER,
    masChessMoves: masChessMoves, mas2048Move: mas2048Move,
    getState: function () { return state; }
  }
});

})();
