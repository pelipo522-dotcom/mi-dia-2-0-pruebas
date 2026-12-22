/* Mi Todo — Quiz de preguntas: cultura general y oposiciones.
   Partidas de 10 preguntas originales escritas para esta app, en
   español, con 4 opciones y exactamente una correcta. Hay categorías,
   puntuación con bonus por racha y resultado final.
   Modo Oposiciones: preguntas de memoria de Lengua Castellana y
   Literatura etiquetadas con el número de tema del temario oficial
   estatal de 72 temas (Orden de 9 de septiembre de 1993, BOE núm. 226,
   de 21 de septiembre de 1993, anexo III), 4 por tema (288 en total),
   con explicación breve tras responder para memorizar. Las preguntas
   son originales, escritas para esta app a partir de ese temario; no
   se ha copiado ningún banco de terceros.
   Repaso espaciado (solo oposiciones): cada pregunta fallada entra en
   la lista de repaso y reaparece con prioridad —las primeras de la
   partida, respetando el bloque de temas elegido— en las sesiones
   siguientes hasta que se acierta, momento en que sale de la lista.
   La pantalla inicial declara cuántas quedan por repasar.
   Privacidad (LOPD): todo es local. La mejor puntuación de cada modo
   se guarda, si el coordinador lo conecta, en la colección cifrada de
   la app mediante las deps onBestScore/bestScore (onBestScore recibe
   también el campo `mode`: "general" u "oposiciones"; bestScore es la
   de cultura general y bestScoreOposiciones la de oposiciones); si no
   se pasa ese callback, se guarda en localStorage con las claves
   "mi-dia-quiz-best" y "mi-dia-quiz-best-oposiciones" de este
   dispositivo. La lista de repaso sigue el mismo patrón: deps
   opcionales reviewOposiciones/onReviewOposiciones para la colección
   cifrada o, si no se pasan, localStorage con la clave
   "mi-dia-quiz-review-oposiciones" pero CIFRADO con la clave de
   datos de la sesión (MiDiaSecurity.encryptLocalJson, AES-256-GCM):
   solo contiene ids de preguntas falladas y su número de fallos, y
   aun así es dato personal de estudio, así que ya no va en claro
   (auditoría 3, P-3). El formato antiguo en claro (array JSON) se
   lee una vez y se reescribe cifrado en la misma clave, sin perder
   el repaso; si el cifrado falla se conserva el formato antiguo y
   se avisa en pantalla, nunca se borra en silencio. Sin
   MiDiaSecurity (pruebas o uso suelto fuera de la app) se mantiene
   el guardado en claro de siempre, porque no hay clave con la que
   cifrar. Nada se envía
   a ningún servidor: el módulo no hace
   ninguna petición de red y funciona sin conexión. No usa diálogos
   nativos del navegador. */
(function () {
"use strict";

var VERSION = 2;

var CATEGORIES = ["Historia", "Ciencia", "Geografía", "Arte", "Deportes", "Música",
  "Literatura", "Cine", "Naturaleza", "Tecnología", "Gastronomía", "España"];
var MODES = ["general", "oposiciones"];
var QUESTIONS_PER_GAME = 10;
var BEST_KEY = "mi-dia-quiz-best";
var BEST_KEY_OPOSICIONES = "mi-dia-quiz-best-oposiciones";
var REVIEW_KEY_OPOSICIONES = "mi-dia-quiz-review-oposiciones";

/* Títulos cortos de los 72 temas del temario oficial estatal de Lengua
   Castellana y Literatura (Profesores de Enseñanza Secundaria), anexo
   III de la Orden de 9 de septiembre de 1993 (BOE 21-9-1993). Son
   resúmenes para etiquetar cada pregunta, no el epígrafe literal. */
var TOPICS = [
  "Lenguaje y comunicación", "Teorías lingüísticas actuales", "Lenguaje y pensamiento",
  "Lenguaje verbal y no verbal", "Medios de comunicación y publicidad",
  "El proceso de comunicación", "Las lenguas de España", "Lenguas en contacto",
  "El español de América y en el mundo", "La lengua como sistema y la norma",
  "Fonética y fonología", "Estructura de la palabra", "Relaciones semánticas",
  "El sintagma nominal", "El sintagma verbal", "Sujeto y predicado",
  "La oración", "Cantidad, cualidad y grado", "Tiempo, espacio y modo",
  "Aserción, opinión, deseo y exhortación", "Duda, hipótesis y contraste",
  "Causa, consecuencia y finalidad", "El texto como unidad comunicativa",
  "Coherencia textual", "Cohesión textual", "El texto narrativo",
  "El texto descriptivo", "El texto expositivo", "El texto dialógico",
  "El texto argumentativo", "Textos orales", "Textos escritos",
  "El discurso literario y la retórica", "Análisis y crítica literaria",
  "Didáctica de la literatura", "El género literario", "Los géneros narrativos",
  "La lírica y sus convenciones", "El teatro", "El ensayo y el periodismo",
  "Fuentes de la literatura occidental", "La épica medieval: el Cantar de Mio Cid",
  "Mester de clerecía: Berceo y el Arcipreste de Hita", "La prosa medieval",
  "Lírica del siglo XV y romancero", "La Celestina",
  "Lírica renacentista: Garcilaso", "Fray Luis, San Juan y Santa Teresa",
  "La novela picaresca y el Lazarillo", "El Quijote",
  "Lírica barroca: Góngora, Quevedo y Lope", "Creación del teatro nacional: Lope",
  "Teatro barroco: Calderón y Tirso", "Teatros de Inglaterra y Francia en el Barroco",
  "La literatura española en el siglo XVIII", "El ensayo en los siglos XVIII-XX",
  "El Romanticismo en España", "Realismo y naturalismo en la novela del siglo XIX",
  "El realismo en Galdós", "Modernismo y 98",
  "Renovación de la lírica (finales del XIX y principios del XX)",
  "Las vanguardias literarias", "La lírica del grupo poético del 27",
  "La novela española en la primera mitad del siglo XX",
  "El teatro español en la primera mitad del siglo XX",
  "Nuevos modelos narrativos desde 1940", "La narrativa hispanoamericana del siglo XX",
  "La poesía española a partir de 1940", "La poesía hispanoamericana del siglo XX",
  "El teatro español a partir de 1940", "Literatura de tradición oral",
  "Literatura catalana, gallega y vasca"
];

/* Bloques para filtrar las preguntas de oposiciones por temas. */
var BLOCKS = [
  { id: "lengua", label: "Lengua y gramática (temas 1-22)", from: 1, to: 22 },
  { id: "texto", label: "Texto, géneros y retórica (temas 23-40)", from: 23, to: 40 },
  { id: "medieval-oro", label: "Medieval y Siglos de Oro (temas 41-54)", from: 41, to: 54 },
  { id: "moderna", label: "Del siglo XVIII a hoy (temas 55-72)", from: 55, to: 72 }
];

/* Preguntas originales de cultura general, escritas para Mi Todo.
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

/* Ampliación del banco de cultura general: filas compactas
   [pregunta, respuesta correcta, tres distractores]. Al convertirlas,
   la correcta se coloca en una posición rotatoria (0-3) para que no
   esté siempre en el mismo sitio; además la partida mezcla las
   opciones. Preguntas originales escritas para Mi Todo. */
var GENERAL_EXTRA = {
"Historia": [
  ["¿En qué año cayó el Imperio romano de Occidente?", "476", "410", "529", "395"],
  ["¿En qué año comenzó la Primera Guerra Mundial?", "1914", "1905", "1918", "1939"],
  ["¿En qué año cayó el Muro de Berlín?", "1989", "1991", "1985", "1979"],
  ["¿En qué año se declaró la independencia de Estados Unidos?", "1776", "1789", "1801", "1750"],
  ["¿En qué siglo desarrolló Gutenberg la imprenta de tipos móviles en Europa?", "Siglo XV", "Siglo XIII", "Siglo XVII", "Siglo XVIII"],
  ["¿En qué año tuvo lugar la batalla de Lepanto?", "1571", "1588", "1492", "1643"],
  ["¿Qué matrimonio real unió las coronas de Castilla y Aragón?", "Isabel y Fernando", "Carlos y Juana", "Felipe e Isabel", "Alfonso y Leonor"],
  ["¿En qué año triunfó la Revolución rusa?", "1917", "1905", "1922", "1898"],
  ["¿Qué arqueólogo descubrió la tumba de Tutankamón en 1922?", "Howard Carter", "Heinrich Schliemann", "Arthur Evans", "Jean-François Champollion"],
  ["¿En qué año comenzó la Guerra Civil española?", "1936", "1931", "1939", "1923"],
  ["¿En qué año se fundó la Organización de las Naciones Unidas (ONU)?", "1945", "1919", "1955", "1939"],
  ["¿Quién fue la primera persona que pisó la Luna?", "Neil Armstrong", "Buzz Aldrin", "Yuri Gagarin", "Michael Collins"]
],
"Ciencia": [
  ["¿Cuál es la fórmula química del agua?", "H2O", "CO2", "O2", "H2SO4"],
  ["¿Cuál es el planeta más grande del sistema solar?", "Júpiter", "Saturno", "Neptuno", "La Tierra"],
  ["¿Qué órgano bombea la sangre por todo el cuerpo?", "El corazón", "El pulmón", "El hígado", "El cerebro"],
  ["¿Cuál es la unidad de fuerza en el sistema internacional?", "El newton", "El julio", "El vatio", "El pascal"],
  ["¿Qué hueso es el más largo del cuerpo humano?", "El fémur", "La tibia", "El húmero", "La columna vertebral"],
  ["¿Qué gas necesitamos respirar para vivir?", "El oxígeno", "El nitrógeno", "El dióxido de carbono", "El helio"],
  ["¿A qué temperatura hierve el agua al nivel del mar?", "100 °C", "90 °C", "80 °C", "120 °C"],
  ["¿Qué partícula del átomo tiene carga negativa?", "El electrón", "El protón", "El neutrón", "El núcleo"],
  ["¿Qué astro ocupa el centro del sistema solar?", "El Sol", "La Tierra", "Júpiter", "La Luna"],
  ["¿Qué vitamina produce la piel al recibir la luz del sol?", "Vitamina D", "Vitamina C", "Vitamina B12", "Vitamina A"],
  ["¿Qué metal es líquido a temperatura ambiente?", "El mercurio", "El plomo", "El estaño", "El aluminio"],
  ["¿Cómo se llama el proceso por el que un líquido se convierte en gas?", "Evaporación", "Condensación", "Solidificación", "Sublimación"]
],
"Geografía": [
  ["¿Cuál es la capital de Japón?", "Tokio", "Kioto", "Osaka", "Seúl"],
  ["¿Qué río atraviesa Egipto de sur a norte?", "El Nilo", "El Éufrates", "El Jordán", "El Níger"],
  ["¿Qué país europeo tiene forma de bota?", "Italia", "Grecia", "Portugal", "Croacia"],
  ["¿Cuál es la isla más grande del mundo?", "Groenlandia", "Borneo", "Madagascar", "Nueva Guinea"],
  ["¿Qué estrecho separa España de Marruecos?", "El estrecho de Gibraltar", "El canal de la Mancha", "El estrecho de Bering", "El estrecho de Mesina"],
  ["¿Cuál es la capital de Portugal?", "Lisboa", "Oporto", "Coímbra", "Faro"],
  ["¿Cuál es la montaña más alta del mundo?", "El Everest", "El K2", "El Mont Blanc", "El Aconcagua"],
  ["¿Qué río pasa por París?", "El Sena", "El Támesis", "El Rin", "El Loira"],
  ["¿Cuál es la capital de Islandia?", "Reikiavik", "Oslo", "Helsinki", "Tallin"],
  ["¿Qué mar baña las costas de España, Francia e Italia?", "El Mediterráneo", "El mar del Norte", "El mar Báltico", "El mar Negro"],
  ["¿En qué país está la ciudad de Marrakech?", "Marruecos", "Argelia", "Túnez", "Egipto"],
  ["¿Cuál es el océano más grande del planeta?", "El Pacífico", "El Atlántico", "El Índico", "El Ártico"]
],
"Arte": [
  ["¿Quién pintó «El Guernica»?", "Pablo Picasso", "Joan Miró", "Salvador Dalí", "Juan Gris"],
  ["¿Quién pintó la bóveda de la Capilla Sixtina?", "Miguel Ángel", "Rafael", "Botticelli", "Tiziano"],
  ["¿Quién pintó «El grito»?", "Edvard Munch", "Gustav Klimt", "Paul Cézanne", "Henri Matisse"],
  ["¿Qué escultor creó «El pensador»?", "Auguste Rodin", "Donatello", "Bernini", "Henry Moore"],
  ["¿Qué pintor es una figura clave del impresionismo francés?", "Claude Monet", "Francisco de Goya", "Caravaggio", "Piet Mondrian"],
  ["¿Quién pintó «La persistencia de la memoria», con los relojes blandos?", "Salvador Dalí", "René Magritte", "Max Ernst", "Joan Miró"],
  ["¿Quién pintó «El nacimiento de Venus»?", "Sandro Botticelli", "Leonardo da Vinci", "El Greco", "Rubens"],
  ["¿En qué ciudad está el Museo del Prado?", "Madrid", "Barcelona", "Sevilla", "Bilbao"],
  ["¿Qué técnica pictórica compone la imagen con pequeños puntos de color?", "El puntillismo", "El claroscuro", "El fresco", "El collage"],
  ["¿Quién diseñó la torre que lleva su nombre en París?", "Gustave Eiffel", "Antoni Gaudí", "Norman Foster", "Zaha Hadid"],
  ["¿En qué museo se conserva la Venus de Milo?", "El Louvre", "El Prado", "La Galería de los Uffizi", "El Museo Británico"],
  ["¿Qué pintor español retrató a la familia de Carlos IV?", "Francisco de Goya", "Diego Velázquez", "Bartolomé Esteban Murillo", "José de Ribera"]
],
"Deportes": [
  ["¿Cuántos kilómetros tiene aproximadamente un maratón?", "42", "26", "35", "50"],
  ["¿Cuántos anillos forman el símbolo olímpico?", "Cinco", "Cuatro", "Seis", "Tres"],
  ["¿En qué país se fijaron las reglas modernas del fútbol?", "Inglaterra", "Brasil", "Alemania", "Italia"],
  ["¿Cuántos jugadores de un equipo de baloncesto juegan a la vez en la pista?", "Cinco", "Seis", "Cuatro", "Siete"],
  ["¿En qué deporte se puede conseguir un «hoyo en uno»?", "Golf", "Hockey", "Críquet", "Béisbol"],
  ["¿De qué color es el cinturón de mayor grado habitual en judo?", "Negro", "Rojo", "Marrón", "Blanco"],
  ["¿Cada cuántos años se celebra el Mundial de fútbol masculino?", "Cada 4 años", "Cada 2 años", "Cada 3 años", "Cada 5 años"],
  ["¿Cuántas piezas tiene cada jugador al empezar una partida de ajedrez?", "16", "12", "20", "8"],
  ["¿Cuántos jugadores de un equipo de rugby union hay en el campo?", "15", "13", "11", "17"],
  ["¿Cuántos jugadores de un equipo de voleibol hay en la pista?", "Seis", "Cinco", "Siete", "Cuatro"],
  ["¿Qué bandera se muestra al final de una carrera de Fórmula 1?", "La de cuadros", "La amarilla", "La roja", "La verde"],
  ["¿En qué deporte se usa un bate para golpear una pelota lanzada por el pícher?", "Béisbol", "Tenis", "Golf", "Hockey sobre hierba"]
],
"Música": [
  ["¿Cuántas notas distintas tiene la escala de do mayor?", "Siete", "Cinco", "Ocho", "Doce"],
  ["¿Cuántas cuerdas tiene una guitarra clásica?", "Seis", "Cuatro", "Cinco", "Doce"],
  ["¿Quién compuso la ópera «Carmen»?", "Georges Bizet", "Giuseppe Verdi", "Richard Wagner", "Giacomo Puccini"],
  ["¿Qué grupo interpretó «Bohemian Rhapsody»?", "Queen", "ABBA", "The Beatles", "Led Zeppelin"],
  ["¿A qué familia pertenece el clarinete?", "Viento madera", "Viento metal", "Cuerda", "Percusión"],
  ["¿Qué compás es típico del vals?", "3/4", "4/4", "2/4", "6/8"],
  ["¿Cómo se llama la varilla que usa quien dirige una orquesta?", "Batuta", "Arco", "Púa", "Maza"],
  ["¿De qué país procede el reggae?", "Jamaica", "Cuba", "Brasil", "Nigeria"],
  ["¿Quién compuso la ópera «Las bodas de Fígaro»?", "Wolfgang Amadeus Mozart", "Ludwig van Beethoven", "Johann Sebastian Bach", "Antonio Vivaldi"],
  ["¿Cuál es el instrumento de cuerda frotada más grave de la orquesta?", "El contrabajo", "El violonchelo", "La viola", "El violín"],
  ["¿Qué cantante española popularizó «La gata bajo la lluvia»?", "Rocío Dúrcal", "Rocío Jurado", "Isabel Pantoja", "Marifé de Triana"],
  ["¿Qué instrumento de tecla se toca también con los pies en los pedales?", "El órgano", "El piano", "El clavecín", "La celesta"]
],
"Literatura": [
  ["¿Quién escribió la tragedia «Hamlet»?", "William Shakespeare", "Charles Dickens", "Oscar Wilde", "Jane Austen"],
  ["¿A quién se atribuye la «Odisea»?", "Homero", "Virgilio", "Sófocles", "Platón"],
  ["¿Quién escribió la «Divina comedia»?", "Dante Alighieri", "Petrarca", "Boccaccio", "Maquiavelo"],
  ["¿Quién escribió «Orgullo y prejuicio»?", "Jane Austen", "Charlotte Brontë", "Virginia Woolf", "Mary Shelley"],
  ["¿Quién escribió «Moby Dick»?", "Herman Melville", "Mark Twain", "Edgar Allan Poe", "Nathaniel Hawthorne"],
  ["¿Quién escribió «Crimen y castigo»?", "Fiódor Dostoievski", "León Tolstói", "Antón Chéjov", "Iván Turguénev"],
  ["¿Quién escribió «La metamorfosis»?", "Franz Kafka", "Thomas Mann", "Hermann Hesse", "Stefan Zweig"],
  ["¿Quién escribió «El principito»?", "Antoine de Saint-Exupéry", "Jules Verne", "Victor Hugo", "Alexandre Dumas"],
  ["¿Qué se sabe del autor del «Lazarillo de Tormes»?", "Es anónimo", "Fue Lope de Vega", "Fue Quevedo", "Fue Garcilaso de la Vega"],
  ["¿Quién escribió la comedia «Fuenteovejuna»?", "Lope de Vega", "Calderón de la Barca", "Tirso de Molina", "Miguel de Cervantes"],
  ["¿Quién escribió «La casa de Bernarda Alba»?", "Federico García Lorca", "Rafael Alberti", "Antonio Machado", "Miguel Hernández"],
  ["¿Quién escribió «Platero y yo»?", "Juan Ramón Jiménez", "Rubén Darío", "Gustavo Adolfo Bécquer", "José de Espronceda"],
  ["¿Quién escribió las «Rimas» que empiezan «Volverán las oscuras golondrinas»?", "Gustavo Adolfo Bécquer", "Rosalía de Castro", "Jorge Manrique", "Garcilaso de la Vega"],
  ["¿Quién escribió «Fortunata y Jacinta»?", "Benito Pérez Galdós", "Leopoldo Alas «Clarín»", "Emilia Pardo Bazán", "Juan Valera"],
  ["¿Quién escribió «La Regenta»?", "Leopoldo Alas «Clarín»", "Benito Pérez Galdós", "Armando Palacio Valdés", "José María de Pereda"],
  ["¿Quién escribió la novela «Niebla», que él llamaba «nivola»?", "Miguel de Unamuno", "Pío Baroja", "Azorín", "Ramón del Valle-Inclán"],
  ["¿Quién escribió «El árbol de la ciencia»?", "Pío Baroja", "Miguel de Unamuno", "Vicente Blasco Ibáñez", "Camilo José Cela"],
  ["¿Quién escribió el drama «Don Juan Tenorio»?", "José Zorrilla", "Tirso de Molina", "Duque de Rivas", "José de Espronceda"],
  ["¿Quién escribió «Don Quijote de la Mancha» además de las «Novelas ejemplares»?", "Miguel de Cervantes", "Lope de Vega", "Mateo Alemán", "Fernando de Rojas"],
  ["¿Qué poeta chileno escribió «Veinte poemas de amor y una canción desesperada»?", "Pablo Neruda", "Gabriela Mistral", "Vicente Huidobro", "Octavio Paz"]
],
"Cine": [
  ["¿Quién dirigió la película «Tiburón» (1975)?", "Steven Spielberg", "Martin Scorsese", "Francis Ford Coppola", "Ridley Scott"],
  ["¿Qué personaje cómico interpretaba Charles Chaplin con bombín y bastón?", "Charlot", "Buster", "Harold", "Groucho"],
  ["¿Cuál fue el primer largometraje animado de Disney?", "Blancanieves y los siete enanitos", "Pinocho", "Dumbo", "La Cenicienta"],
  ["¿Quién dirigió «Psicosis»?", "Alfred Hitchcock", "Orson Welles", "John Ford", "Billy Wilder"],
  ["¿Cómo se llaman los premios del cine español?", "Premios Goya", "Premios Óscar", "Premios César", "Premios BAFTA"],
  ["¿En qué país se celebra el festival de cine de Cannes?", "Francia", "Italia", "España", "Alemania"],
  ["¿Quién dirigió «El padrino»?", "Francis Ford Coppola", "Stanley Kubrick", "Woody Allen", "David Lynch"],
  ["¿Qué arqueólogo aventurero protagoniza «En busca del arca perdida»?", "Indiana Jones", "James Bond", "Ethan Hunt", "John McClane"],
  ["¿Qué estudio japonés creó «Mi vecino Totoro»?", "Studio Ghibli", "Toei Animation", "Madhouse", "Pixar"],
  ["¿Quién dirigió «Pulp Fiction»?", "Quentin Tarantino", "Christopher Nolan", "Joel Coen", "Tim Burton"],
  ["¿Qué género cinematográfico se ambienta en el oeste americano con vaqueros?", "El wéstern", "El cine negro", "El musical", "La comedia romántica"],
  ["¿Qué director español dirigió «Todo sobre mi madre»?", "Pedro Almodóvar", "Alejandro Amenábar", "Fernando Trueba", "Bigas Luna"],
  ["¿Quién compuso la música de «La guerra de las galaxias»?", "John Williams", "Hans Zimmer", "Ennio Morricone", "Howard Shore"],
  ["¿En qué ciudad marroquí se ambienta la película «Casablanca»?", "Casablanca", "Rabat", "Tánger", "Marrakech"],
  ["¿Qué actor interpretó al Joker en la película «Joker» (2019)?", "Joaquin Phoenix", "Heath Ledger", "Jared Leto", "Jack Nicholson"],
  ["¿Cómo se llama la técnica de rodar a cámara lenta?", "Cámara lenta o ralentí", "Travelling", "Zoom", "Plano secuencia"],
  ["¿Quién dirigió «2001: Una odisea del espacio»?", "Stanley Kubrick", "Ridley Scott", "George Lucas", "James Cameron"],
  ["¿Qué película de animación cuenta la amistad de un vaquero y un guardián espacial de juguete?", "Toy Story", "Shrek", "Buscando a Nemo", "Up"],
  ["¿Qué actriz protagonizó «Desayuno con diamantes»?", "Audrey Hepburn", "Marilyn Monroe", "Grace Kelly", "Elizabeth Taylor"],
  ["¿Cómo se llama el premio de cine más famoso de Estados Unidos?", "El Óscar", "El Goya", "El César", "El David de Donatello"]
],
"Naturaleza": [
  ["¿Cuál es el mamífero más grande del mundo?", "La ballena azul", "El elefante africano", "La jirafa", "El hipopótamo"],
  ["¿Qué ave marina no vuela pero nada muy bien y vive en zonas frías?", "El pingüino", "La gaviota", "El albatros", "El pelícano"],
  ["¿Qué fruto da la encina?", "La bellota", "La castaña", "La avellana", "La nuez"],
  ["¿Qué animal puede cambiar el color de su piel para camuflarse?", "El camaleón", "La rana", "El zorro", "La mariposa"],
  ["¿Qué insecto produce la miel?", "La abeja", "La avispa", "La hormiga", "El escarabajo"],
  ["¿Qué gas liberan las plantas en la fotosíntesis?", "Oxígeno", "Dióxido de carbono", "Nitrógeno", "Metano"],
  ["¿Qué animal pasa el invierno hibernando en una cueva?", "El oso", "El lobo", "El ciervo", "La ardilla roja"],
  ["¿Qué felino en peligro de extinción es propio de la península ibérica?", "El lince ibérico", "El tigre", "El jaguar", "El leopardo de las nieves"],
  ["¿Qué ave rapaz caza de noche?", "El búho", "El águila", "El halcón", "El buitre"],
  ["¿Cómo se llaman los árboles que pierden las hojas en otoño?", "De hoja caduca", "De hoja perenne", "Coníferas", "Tropicales"],
  ["¿Cuál es el mineral natural más duro?", "El diamante", "El cuarzo", "El granito", "El mármol"],
  ["¿Cómo se llama la roca fundida que aún está bajo tierra?", "Magma", "Lava", "Ceniza", "Obsidiana"],
  ["¿Cuál es el animal terrestre más alto?", "La jirafa", "El elefante", "El caballo", "El avestruz"],
  ["¿Cómo se llama la cría del caballo?", "Potro", "Ternero", "Cordero", "Lechón"],
  ["¿Cómo se llama el grupo de lobos que vive junto?", "Manada", "Rebaño", "Bandada", "Cardumen"],
  ["¿Cuántas patas tiene una araña?", "Ocho", "Seis", "Diez", "Cuatro"],
  ["¿Qué planta carnívora cierra sus hojas como una trampa?", "La atrapamoscas", "La orquídea", "El cactus", "La hiedra"],
  ["¿Qué animal marino tiene ocho brazos?", "El pulpo", "El calamar", "La medusa", "La estrella de mar"],
  ["¿Qué árbol de hoja perenne y fruto en piña abunda en los bosques mediterráneos?", "El pino", "El roble", "El haya", "El castaño"],
  ["¿Cómo se llama el proceso por el que el agua del mar se convierte en vapor?", "Evaporación", "Precipitación", "Filtración", "Congelación"]
],
"Tecnología": [
  ["¿Quién inventó la World Wide Web?", "Tim Berners-Lee", "Bill Gates", "Steve Jobs", "Alan Turing"],
  ["¿Qué siglas designan el procesador central de un ordenador?", "CPU", "USB", "RAM", "GPS"],
  ["¿Qué lenguaje se usa para estructurar las páginas web?", "HTML", "Python", "Java", "SQL"],
  ["¿Qué empresa fabrica el iPhone?", "Apple", "Samsung", "Google", "Xiaomi"],
  ["¿Qué unidad se usa para medir la capacidad de almacenamiento?", "El gigabyte", "El vatio", "El hercio", "El píxel"],
  ["En Windows, ¿qué combinación de teclas copia lo seleccionado?", "Ctrl + C", "Ctrl + V", "Ctrl + X", "Ctrl + Z"],
  ["¿Qué símbolo llevan todas las direcciones de correo electrónico?", "La arroba (@)", "La almohadilla (#)", "El asterisco (*)", "La barra (/)"],
  ["¿En qué sistema de numeración se basa el código binario?", "En unos y ceros", "En letras", "En colores", "En sonidos"],
  ["¿Qué significan las siglas GPS?", "Sistema de posicionamiento global", "Grupo de programas seguros", "Gestor de páginas y sitios", "Gran pantalla de silicio"],
  ["¿Cómo construye una impresora 3D un objeto?", "Capa a capa", "Tallándolo de un bloque", "Fundiendo un molde", "Imprimiéndolo en papel"],
  ["¿Qué hace más segura una contraseña?", "Que sea larga y única", "Que sea tu fecha de nacimiento", "Usar la misma en todas partes", "Que sea «123456»"],
  ["¿Qué ondas usa el wifi para transmitir datos?", "Ondas de radio", "Ondas de sonido", "Rayos X", "Ultrasonidos"],
  ["¿Qué memoria se borra al apagar el ordenador?", "La RAM", "El disco duro", "La tarjeta SD", "El pendrive"],
  ["¿Cómo se llama el programa que permite visitar páginas web?", "Navegador", "Compilador", "Antivirus", "Editor de texto"],
  ["¿Qué significan las siglas IA?", "Inteligencia artificial", "Internet avanzado", "Información automática", "Interfaz adaptable"],
  ["¿Qué dispositivo convierte el papel en una imagen digital?", "El escáner", "La impresora", "El módem", "El altavoz"],
  ["¿Qué tipo de batería usan la mayoría de los móviles actuales?", "De iones de litio", "De plomo", "Alcalina desechable", "De níquel-cadmio"],
  ["¿Cómo se llama el conjunto de instrucciones que sigue un ordenador?", "Programa o software", "Hardware", "Servidor", "Periférico"],
  ["¿Qué tecla borra el carácter que está a la izquierda del cursor?", "Retroceso", "Suprimir", "Intro", "Tabulador"],
  ["¿Qué red mundial conecta ordenadores de todo el planeta?", "Internet", "La intranet", "El Bluetooth", "La red local"]
],
"Gastronomía": [
  ["¿De qué ciudad es típica la paella?", "Valencia", "Sevilla", "Barcelona", "Bilbao"],
  ["¿De qué país es típico el sushi?", "Japón", "China", "Corea", "Tailandia"],
  ["¿Cuál es el ingrediente principal del guacamole?", "El aguacate", "El tomate", "La cebolla", "El pimiento"],
  ["¿De qué leche se hace el queso manchego?", "De oveja", "De vaca", "De cabra", "De búfala"],
  ["¿Qué dos ingredientes principales lleva la tortilla española clásica?", "Huevo y patata", "Huevo y cebolla", "Patata y pimiento", "Huevo y chorizo"],
  ["¿Qué ingrediente es la base del gazpacho andaluz?", "El tomate", "La remolacha", "La zanahoria", "El pepino"],
  ["¿De qué comunidad es típica la fabada?", "Asturias", "Galicia", "Cantabria", "País Vasco"],
  ["¿De qué comunidad es típico el pulpo a feira?", "Galicia", "Asturias", "Andalucía", "Murcia"],
  ["¿De qué fruto se obtiene el aceite de oliva?", "La aceituna", "La almendra", "La nuez", "La avellana"],
  ["¿Qué uva tinta es la principal en los vinos de Rioja?", "Tempranillo", "Garnacha", "Monastrell", "Albariño"],
  ["¿De qué planta se obtiene el chocolate?", "Del cacao", "Del café", "De la vainilla", "De la canela"],
  ["¿De qué isla balear es típica la ensaimada?", "Mallorca", "Menorca", "Ibiza", "Formentera"],
  ["¿Qué fruto seco es la base del turrón de Jijona?", "La almendra", "La avellana", "El pistacho", "La nuez"],
  ["¿De qué ciudad andaluza es típico el salmorejo?", "Córdoba", "Granada", "Cádiz", "Jaén"],
  ["¿Con qué se hace la horchata valenciana?", "Con chufa", "Con almendra", "Con arroz", "Con avena"],
  ["¿Qué plato mexicano se hace con tortillas enrolladas y rellenas?", "Los tacos", "La paella", "El ceviche", "La feijoada"],
  ["¿Qué especia da color amarillo a muchos arroces?", "El azafrán", "El pimentón", "La cúrcuma", "El comino"],
  ["¿Cómo se llama el pan redondo y plano típico de la cocina india?", "Pan naan", "Baguette", "Focaccia", "Pita griega"],
  ["¿Qué queso italiano rallado acompaña a la pasta?", "El parmesano", "El manchego", "El brie", "El roquefort"],
  ["¿Qué bebida caliente se prepara infusionando hojas en agua?", "El té", "El café", "El chocolate", "La horchata"]
],
"España": [
  ["¿Cuál es la capital de Andalucía?", "Sevilla", "Málaga", "Granada", "Córdoba"],
  ["¿Qué río pasa por Sevilla?", "El Guadalquivir", "El Guadiana", "El Tajo", "El Ebro"],
  ["¿Cómo se conoce la costa de la provincia de Málaga?", "Costa del Sol", "Costa Brava", "Costa Blanca", "Costa de la Luz"],
  ["¿Qué fortaleza musulmana domina la ciudad de Málaga junto al teatro romano?", "La Alcazaba", "La Alhambra", "El Alcázar de Segovia", "La Giralda"],
  ["¿Qué pintor famoso nació en Málaga en 1881?", "Pablo Picasso", "Joan Miró", "Salvador Dalí", "Juan Gris"],
  ["¿En qué mar desemboca el río Ebro?", "En el Mediterráneo", "En el Atlántico", "En el Cantábrico", "En el mar de Alborán"],
  ["¿Cuál es la isla balear más grande?", "Mallorca", "Menorca", "Ibiza", "Formentera"],
  ["¿Cuál es el pico más alto de España?", "El Teide", "El Mulhacén", "El Aneto", "El Pico del Veleta"],
  ["¿En qué comunidad autónoma está Santiago de Compostela?", "Galicia", "Asturias", "Castilla y León", "Cantabria"],
  ["¿Qué moneda se usaba en España antes del euro?", "La peseta", "El escudo", "El franco", "La lira"],
  ["¿En qué ciudad se celebran los Sanfermines?", "Pamplona", "Logroño", "Vitoria", "Burgos"],
  ["¿En qué ciudad se celebran las Fallas?", "Valencia", "Alicante", "Castellón", "Murcia"],
  ["¿En qué pueblo valenciano se celebra la Tomatina?", "Buñol", "Requena", "Xàtiva", "Alzira"],
  ["¿A qué provincia pertenece Marbella?", "Málaga", "Cádiz", "Granada", "Almería"],
  ["¿En qué provincia andaluza está el Caminito del Rey?", "Málaga", "Córdoba", "Jaén", "Huelva"],
  ["¿Qué desierto de Almería se usa mucho como escenario de cine?", "El desierto de Tabernas", "El desierto de los Monegros", "Las Bardenas Reales", "El desierto de Gorafe"],
  ["¿Cuál es la capital de Extremadura?", "Mérida", "Badajoz", "Cáceres", "Plasencia"],
  ["¿Qué río forma la frontera entre Galicia y Portugal en su tramo final?", "El Miño", "El Duero", "El Tajo", "El Guadiana"],
  ["¿Cuál es la capital de la isla de Tenerife?", "Santa Cruz de Tenerife", "Las Palmas de Gran Canaria", "La Laguna", "Arrecife"],
  ["¿Qué lengua es cooficial en Cataluña junto con el castellano?", "El catalán", "El gallego", "El euskera", "El asturiano"]
]
};
/* Banco de oposiciones: 4 preguntas por cada uno de los 72 temas
   (2 en OPOS_ROWS y 2 más en OPOS_ROWS_EXTRA, 288 en total).
   Filas compactas [tema, pregunta, respuesta correcta, tres
   distractores, explicación breve para memorizar]. Originales,
   escritas para Mi Todo a partir del temario oficial. */
var OPOS_ROWS = [
[1, "¿Quién acuñó el concepto de «competencia comunicativa» frente a la competencia lingüística de Chomsky?", "Dell Hymes", "Ferdinand de Saussure", "Roman Jakobson", "Leonard Bloomfield", "Hymes (1972) amplía la competencia gramatical: saber usar la lengua adecuadamente en cada contexto social."],
[1, "En el esquema de Jakobson, ¿qué función del lenguaje se centra en el canal y busca mantener el contacto?", "La función fática", "La función conativa", "La función poética", "La función metalingüística", "La fática comprueba el canal: «¿Me oyes?», «¿Vale?». La conativa se orienta al receptor y la poética, al mensaje."],
[2, "¿Qué obra póstuma de Saussure, publicada en 1916, funda el estructuralismo lingüístico?", "Curso de lingüística general", "Lenguaje", "Fundamentos de la teoría del lenguaje", "Aspectos de la teoría de la sintaxis", "El Curso, reconstruido por sus alumnos Bally y Sechehaye, introduce signo, lengua/habla y sincronía/diacronía."],
[2, "¿Qué lingüista propuso la gramática generativa y la idea de una gramática universal innata?", "Noam Chomsky", "Edward Sapir", "André Martinet", "Eugenio Coseriu", "Chomsky defiende un dispositivo innato de adquisición del lenguaje y reglas que generan las oraciones."],
[3, "¿Qué hipótesis sostiene que la lengua que hablamos condiciona nuestra visión del mundo?", "La hipótesis de Sapir-Whorf", "La teoría de los actos de habla", "El distribucionalismo", "La glosemática", "La relatividad lingüística de Sapir y Whorf: las categorías de cada lengua orientan la percepción de la realidad."],
[3, "Para Vygotsky, el lenguaje egocéntrico del niño se transforma con el desarrollo en…", "Lenguaje interior", "Lenguaje escrito", "Lenguaje gestual", "Silencio absoluto", "Vygotsky: el habla egocéntrica se interioriza y se convierte en pensamiento verbal que regula la conducta."],
[4, "¿Cómo se llama el estudio del uso del espacio en la comunicación humana?", "Proxémica", "Kinésica", "Paralingüística", "Cronémica", "La proxémica (Edward T. Hall) estudia distancias y territorios; la kinésica, gestos y posturas."],
[4, "Los gestos, la postura y la expresión facial pertenecen a la comunicación…", "No verbal kinésica", "Verbal escrita", "Paralingüística vocal", "Icónica impresa", "La kinésica abarca los movimientos corporales con valor comunicativo; el tono de voz sería paralingüística."],
[5, "¿Qué función del lenguaje predomina en un anuncio publicitario que busca que compres un producto?", "La conativa o apelativa", "La referencial", "La poética", "La fática", "La publicidad apela al receptor (imperativos, segunda persona) para persuadirlo: función conativa."],
[5, "¿Qué teoría explica que los medios no dicen qué pensar, pero sí sobre qué pensar?", "La agenda-setting", "La aguja hipodérmica", "La espiral del silencio", "El determinismo tecnológico", "McCombs y Shaw: los medios fijan la agenda de temas que el público considera importantes."],
[6, "En el proceso de comunicación, ¿quién codifica el mensaje?", "El emisor", "El receptor", "El canal", "El referente", "El emisor codifica (elige el código y formula el mensaje); el receptor lo decodifica e interpreta."],
[6, "¿Cómo se llama cualquier interferencia que dificulta la comunicación?", "Ruido", "Retroalimentación", "Contexto", "Código", "El ruido puede ser físico (un golpe), fisiológico o semántico (una palabra desconocida)."],
[7, "Además del castellano, ¿qué lenguas son cooficiales en alguna comunidad autónoma española?", "Catalán, gallego y euskera", "Catalán, aragonés y asturiano", "Gallego, euskera y occitano en toda España", "Solo el catalán", "Son cooficiales el catalán (con el aranés en el Valle de Arán), el gallego y el euskera en sus comunidades."],
[7, "¿De qué lengua procede históricamente el castellano?", "Del latín vulgar", "Del griego clásico", "Del árabe", "Del celta", "El castellano es una lengua romance: evoluciona del latín vulgar hablado en la península."],
[8, "¿Qué término de Ferguson describe la coexistencia de una variedad «alta» y otra «baja» con funciones diferenciadas?", "Diglosia", "Bilingüismo equilibrado", "Interferencia", "Pidgin", "En la diglosia una variedad se reserva a usos formales y otra a los cotidianos, con distinto prestigio."],
[8, "Cuando un hablante traslada rasgos de su lengua materna a la segunda lengua, se produce…", "Interferencia", "Normalización", "Sustitución lingüística", "Diglosia", "La interferencia es la influencia de una lengua sobre otra en el habla bilingüe (calcos, falsos amigos)."],
[9, "¿Qué fenómeno consiste en pronunciar la «c» ante «e, i» y la «z» como /s/?", "Seseo", "Ceceo", "Yeísmo", "Voseo", "El seseo es general en Hispanoamérica y en gran parte de Andalucía y Canarias; el ceceo pronuncia /s/ como /θ/."],
[9, "¿Cómo se llama el uso de «vos» en lugar de «tú» en amplias zonas de América?", "Voseo", "Tuteo", "Ustedismo", "Leísmo", "El voseo (vos tenés, vos cantás) es habitual en el Río de la Plata, Centroamérica y otras regiones."],
[10, "¿Qué variedad de la lengua depende del nivel sociocultural del hablante?", "La diastrática", "La diatópica", "La diafásica", "La diacrónica", "Diastrática = estrato social; diatópica = lugar; diafásica = situación o registro."],
[10, "El registro formal o informal que elegimos según la situación es una variedad…", "Diafásica", "Diatópica", "Diastrática", "Histórica", "La variación diafásica o funcional depende del contexto: no hablamos igual en una entrevista que con amigos."],
[11, "¿Cuántos fonemas vocálicos tiene el español?", "Cinco", "Tres", "Siete", "Diez", "El español tiene cinco vocales /a e i o u/, sin distinción fonológica de cantidad ni de abertura."],
[11, "«Paso» y «vaso» forman un par mínimo que opone los fonemas…", "/p/ y /b/", "/p/ y /f/", "/b/ y /g/", "/s/ y /θ/", "Solo cambia el primer fonema y cambia el significado: así se demuestra que /p/ y /b/ son fonemas distintos."],
[12, "¿Cómo se llama la unidad mínima de la palabra con significado?", "Morfema", "Fonema", "Sílaba", "Lexema compuesto", "El morfema es la unidad mínima significativa; el fonema es la unidad mínima distintiva, sin significado."],
[12, "«Sacacorchos» es una palabra formada por…", "Composición", "Derivación", "Parasíntesis", "Acronimia", "Composición: se unen dos palabras (saca + corchos). En la parasíntesis se añaden prefijo y sufijo a la vez."],
[13, "«Perro» respecto de «animal» es un…", "Hipónimo", "Hiperónimo", "Sinónimo", "Antónimo", "El hipónimo es el término específico (perro) incluido en el hiperónimo general (animal)."],
[13, "«Banco» (asiento) y «banco» (entidad financiera) son palabras…", "Homónimas", "Sinónimas", "Polisémicas con origen común claro", "Antónimas", "La homonimia reúne significados sin relación entre sí; en la polisemia los sentidos sí están relacionados."],
[14, "¿Cuál es el núcleo de un sintagma nominal?", "El sustantivo o el pronombre", "El determinante", "El adjetivo", "La preposición", "El núcleo del SN es un nombre o pronombre; determinantes y adyacentes lo acompañan y concuerdan con él."],
[14, "En «los libros nuevos», ¿qué función cumple «los»?", "Determinante actualizador", "Núcleo", "Complemento del nombre", "Atributo", "El artículo actualiza al sustantivo y lo presenta como conocido; el núcleo es «libros»."],
[15, "¿Cuál es el núcleo del sintagma verbal predicado?", "El verbo", "El sujeto", "El complemento directo", "El adverbio", "El verbo es el núcleo del predicado y concuerda en persona y número con el sujeto."],
[15, "«Voy a estudiar» es un ejemplo de…", "Perífrasis verbal", "Locución adverbial", "Verbo pronominal", "Oración pasiva", "La perífrasis «ir a + infinitivo» expresa futuro próximo o intención como un solo núcleo verbal."],
[16, "¿Con qué concuerda el verbo de la oración?", "Con el sujeto en persona y número", "Con el complemento directo", "Con el atributo siempre", "Con el complemento circunstancial", "La concordancia sujeto-verbo es la marca formal que permite identificar el sujeto."],
[16, "En «Había mucha gente», el verbo «haber» existencial forma una oración…", "Impersonal", "Pasiva refleja", "Copulativa", "Recíproca", "El «haber» existencial es impersonal: va en tercera persona del singular y no tiene sujeto."],
[17, "¿Qué modalidad oracional expresa una orden o ruego?", "Exhortativa o imperativa", "Enunciativa", "Desiderativa", "Dubitativa", "La exhortativa usa el imperativo (o subjuntivo con «que»): «Ven aquí», «Que pase el siguiente»."],
[17, "En «Quiero que vengas», «que vengas» es una subordinada…", "Sustantiva de complemento directo", "Adjetiva o de relativo", "Adverbial causal", "Comparativa", "La subordinada sustantiva equivale a un sustantivo («quiero eso») y funciona como complemento directo."],
[18, "En «Es más alto que su hermano», «más alto que» expresa grado…", "Comparativo de superioridad", "Superlativo absoluto", "Positivo", "Comparativo de igualdad", "Comparativo de superioridad: más + adjetivo + que. El superlativo absoluto sería «altísimo» o «muy alto»."],
[18, "¿Qué sufijo forma el superlativo absoluto en «grandísimo»?", "-ísimo", "-ito", "-ón", "-azo", "El sufijo -ísimo expresa el grado máximo sin comparar: grandísimo, buenísimo, rapidísimo."],
[19, "Palabras como «aquí», «ahora» o «yo», cuyo referente depende de la situación, son…", "Deícticos", "Anáforas", "Conectores", "Hipónimos", "La deixis señala elementos del contexto de enunciación: persona (yo/tú), espacio (aquí) y tiempo (ahora)."],
[19, "«He cantado» es un pretérito…", "Perfecto compuesto", "Perfecto simple", "Pluscuamperfecto", "Imperfecto", "El perfecto compuesto (haber + participio) vincula la acción pasada con el presente del hablante."],
[20, "¿Qué forma verbal se usa típicamente para dar una orden afirmativa a un «tú»?", "El imperativo: «ven»", "El infinitivo: «venir»", "El gerundio: «viniendo»", "El condicional: «vendrías»", "El imperativo afirmativo de tú tiene formas propias (ven, sal, di) y no lleva pronombre sujeto."],
[20, "«¡Ojalá apruebe!» expresa un deseo y lleva el verbo en…", "Subjuntivo", "Indicativo", "Imperativo", "Infinitivo", "«Ojalá» (del árabe «si Dios quiere») exige subjuntivo para expresar deseo."],
[21, "En «Quizá venga mañana», el adverbio de duda favorece el uso del…", "Subjuntivo", "Imperativo", "Gerundio", "Participio", "Con «quizá(s)», «tal vez» o «acaso» la duda se marca con subjuntivo, sobre todo si la duda es mayor."],
[21, "En «Si tuviera tiempo, viajaría», la prótasis «si tuviera» expresa una hipótesis…", "Irreal o poco probable, en imperfecto de subjuntivo", "Real, en presente de indicativo", "Imposible en pasado perfecto", "Segura, en futuro", "Condicional irreal: si + imperfecto de subjuntivo, y la apódosis en condicional simple."],
[22, "¿Qué conector introduce una causa?", "Porque", "Para que", "Sin embargo", "Por tanto", "«Porque» introduce la causa; «para que» la finalidad y «por tanto» la consecuencia."],
[22, "En «Estudia para que apruebes», «para que» + subjuntivo expresa…", "Finalidad", "Causa", "Consecuencia", "Concesión", "La finalidad se expresa con «para que» + subjuntivo cuando cambia el sujeto de la acción."],
[23, "¿Qué propiedad hace que un texto sea apropiado a la situación y al receptor?", "La adecuación", "La cohesión", "La coherencia", "La corrección ortográfica", "Adecuación: registro y variedad apropiados al contexto. Coherencia y cohesión afectan a sentido y forma."],
[23, "El texto como unidad comunicativa se diferencia de la oración porque…", "Tiene sentido completo y una intención comunicativa global", "Siempre es más largo que una oración", "No contiene verbos", "Solo existe por escrito", "Un texto puede ser una sola palabra («¡Socorro!») si comunica con sentido completo en su contexto."],
[24, "En «María llegó tarde. Ella no dio explicaciones», «ella» es un mecanismo de…", "Anáfora", "Catáfora", "Elipsis", "Deixis espacial", "La anáfora retoma un elemento ya mencionado; la catáfora lo anticipa («Esto te digo: estudia»)."],
[24, "La progresión temática de un texto se refiere a…", "Cómo avanza la información nueva a partir de lo ya conocido", "El número de párrafos", "La rima de los versos", "El orden alfabético de las ideas", "Cada enunciado parte de un tema conocido y añade un rema o información nueva: así progresa el texto."],
[25, "«Sin embargo» es un conector de…", "Oposición o contraste", "Adición", "Causa", "Orden temporal", "Conectores de contraste: sin embargo, no obstante, en cambio. De adición: además, también."],
[25, "Omitir un elemento ya conocido que se sobreentiende es un recurso de cohesión llamado…", "Elipsis", "Anáfora", "Sustitución léxica", "Marcador discursivo", "La elipsis evita repeticiones: «Yo pedí café y él, té» (se omite «pidió»)."],
[26, "¿Cómo se llama el narrador que conoce los pensamientos de todos los personajes?", "Omnisciente", "Protagonista", "Testigo", "Equisciente", "El narrador omnisciente lo sabe todo; el testigo solo cuenta lo que ve y el protagonista narra su historia."],
[26, "La estructura clásica del relato es…", "Planteamiento, nudo y desenlace", "Introducción, tesis y conclusión", "Estrofa, estribillo y coda", "Acto, escena y cuadro", "El planteamiento presenta la situación, el nudo la complica y el desenlace la resuelve."],
[27, "La descripción de los rasgos físicos de una persona se llama…", "Prosopografía", "Etopeya", "Retrato", "Topografía", "Prosopografía = rasgos físicos; etopeya = rasgos morales; retrato = ambos. Topografía describe un lugar."],
[27, "¿Qué tiempo verbal predomina en la descripción?", "El presente y el imperfecto de indicativo", "El futuro simple", "El imperativo", "El pretérito perfecto simple", "La descripción presenta lo descrito como estable: presente e imperfecto, con abundancia de adjetivos."],
[28, "Un texto expositivo divulgativo se dirige a…", "Un público amplio no especialista", "Solo a especialistas", "A un tribunal", "A los personajes de una obra", "La exposición divulgativa adapta el tema al público general; la especializada usa terminología técnica."],
[28, "En la estructura deductiva de un texto expositivo se va…", "De lo general a lo particular", "De lo particular a lo general", "Del final al principio", "De la causa al efecto siempre", "Deductiva: idea general y después casos. Inductiva: ejemplos primero y conclusión general al final."],
[29, "En un diálogo escrito, el signo que marca las intervenciones de cada personaje es…", "La raya o guion de diálogo", "El punto y coma", "Los dos puntos siempre", "El paréntesis", "La raya (—) abre cada intervención en la narrativa y el teatro en español."],
[29, "«—Ven aquí —dijo Ana» es un ejemplo de estilo…", "Directo", "Indirecto", "Indirecto libre", "Epistolar", "El estilo directo reproduce las palabras exactas del personaje; el indirecto las integra («dijo que viniera»)."],
[30, "En un texto argumentativo, la idea que se defiende se llama…", "Tesis", "Argumento", "Falacia", "Conclusión parcial", "La tesis es la postura defendida; los argumentos son las razones que la apoyan."],
[30, "Atacar a la persona en vez de refutar sus ideas es la falacia…", "Ad hominem", "Ad populum", "De autoridad", "De falsa causa", "Ad hominem: se descalifica al interlocutor. Ad populum apela a lo que piensa la mayoría."],
[31, "¿Qué rasgo es típico de los textos orales espontáneos?", "Muletillas, repeticiones y frases inacabadas", "Ortografía cuidada", "Párrafos muy estructurados", "Ausencia total de gestos", "La oralidad espontánea es inmediata e improvisada; se apoya en gestos, entonación y contexto compartido."],
[31, "La escucha activa consiste en…", "Prestar atención, interpretar y mostrar que se comprende", "Esperar en silencio a que el otro acabe", "Interrumpir para dar la propia opinión", "Grabar la conversación", "Escuchar activamente implica atender, parafrasear y responder mostrando comprensión."],
[32, "Frente al texto oral, el texto escrito permite sobre todo…", "Planificar, revisar y corregir antes de entregar", "Usar gestos y entonación", "Cambiar de tema sin avisar", "Prescindir de la ortografía", "La escritura es diferida: se puede planificar, redactar y revisar; exige corrección ortográfica y puntuación."],
[32, "¿Qué fase del proceso de escritura consiste en generar y organizar las ideas antes de redactar?", "La planificación", "La revisión", "La edición", "La publicación", "Planificar → redactar → revisar: las tres fases clásicas de la composición escrita."],
[33, "«Tus ojos son dos luceros» contiene una…", "Metáfora", "Comparación o símil", "Hipérbole", "Personificación", "Metáfora: identificación sin «como». Con «como» («como dos luceros») sería un símil o comparación."],
[33, "En el esquema de Jakobson, la función poética se centra en…", "El mensaje mismo y su forma", "El emisor", "El canal", "El contexto", "La función poética (predominante en literatura) llama la atención sobre la forma del mensaje."],
[34, "¿Qué concepto de Shklovski y el formalismo ruso describe el efecto de hacer extraño lo cotidiano?", "Extrañamiento o desautomatización", "Catarsis", "Mímesis", "Intertextualidad", "El arte desautomatiza la percepción: presenta lo familiar como nuevo para que lo veamos de verdad."],
[34, "La disciplina que interpreta los textos atendiendo a su sentido se llama…", "Hermenéutica", "Fonética", "Paleografía", "Lexicografía", "La hermenéutica es la teoría de la interpretación; la paleografía estudia la escritura antigua."],
[35, "¿Qué se entiende por «canon» en didáctica de la literatura?", "El conjunto de obras consideradas valiosas y dignas de leerse", "La lista de faltas de ortografía", "El horario de lectura del aula", "Un tipo de verso", "El canon escolar selecciona las obras de referencia; hoy se debate su apertura a otras voces y literaturas."],
[35, "La competencia literaria del alumnado incluye…", "Interpretar textos, conocer géneros y disfrutar la lectura", "Solo memorizar fechas de autores", "Recitar sin comprender", "Escribir sin faltas únicamente", "La educación literaria busca formar lectores capaces de interpretar, valorar y gozar los textos."],
[36, "¿Qué obra de Aristóteles es el tratado fundacional sobre los géneros literarios?", "La Poética", "La Retórica", "La Política", "El Organon", "En la Poética Aristóteles analiza la tragedia y la epopeya y conceptos como mímesis y catarsis."],
[36, "Los tres grandes géneros literarios tradicionales son…", "Narrativo, lírico y dramático", "Épico, cómico y trágico", "Novela, cuento y ensayo", "Prosa, verso y teatro", "Narrativa (cuenta), lírica (expresa sentimientos) y drama (se representa) forman la tríada clásica."],
[37, "¿Qué género narrativo breve se caracteriza por la concentración y un final efectista?", "El cuento", "La novela", "La epopeya", "La crónica", "El cuento es breve e intenso, con pocos personajes; la novela es extensa y de trama compleja."],
[37, "La epopeya es un poema narrativo extenso que canta…", "Las hazañas de un héroe", "El amor cortés", "La vida pastoril", "La muerte de un rey", "La epopeya (Ilíada, Eneida) narra en verso las gestas heroicas de un pueblo."],
[38, "¿Cuántos versos tiene un soneto?", "Catorce", "Diez", "Doce", "Dieciséis", "Soneto: dos cuartetos y dos tercetos de versos endecasílabos, forma llegada de Italia en el Renacimiento."],
[38, "La voz que habla en un poema lírico se llama…", "Yo poético", "Narrador omnisciente", "Autor implícito teatral", "Personaje testigo", "El yo poético no siempre coincide con el autor real: es la voz creada dentro del poema."],
[39, "¿Cómo se llaman las indicaciones del autor teatral sobre gestos, escenario o tono?", "Acotaciones", "Apartes", "Monólogos", "Coros", "Las acotaciones no se pronuncian: orientan la representación. El aparte lo oye el público, no los personajes."],
[39, "La unidad mayor en que se divide una obra teatral es…", "El acto", "La escena", "El cuadro", "El entremés", "Acto > cuadro > escena: la escena cambia cuando entra o sale un personaje."],
[40, "¿Quién es considerado el creador del ensayo moderno con sus «Essais» (1580)?", "Michel de Montaigne", "Francis Bacon", "Voltaire", "José Ortega y Gasset", "Montaigne inaugura el ensayo como reflexión personal y libre, sin pretensión de tratado sistemático."],
[40, "El artículo de opinión periodístico se diferencia de la noticia porque…", "Valora e interpreta los hechos desde una postura", "Solo informa de datos", "Se escribe en verso", "No lleva firma nunca", "La noticia informa; el artículo opina y argumenta, y suele ir firmado."],
[41, "¿Qué dos grandes fuentes alimentan los orígenes de la literatura occidental según el temario?", "La Biblia y los clásicos grecolatinos", "El Corán y la épica germánica", "La mitología nórdica y la celta", "Las crónicas medievales y el romancero", "La tradición judeocristiana (Biblia) y la grecolatina (Homero, Virgilio) son las dos raíces clásicas."],
[41, "¿Qué héroe protagoniza la «Odisea» en su regreso a Ítaca?", "Ulises u Odiseo", "Aquiles", "Eneas", "Héctor", "Odiseo tarda diez años en volver de Troya; Eneas es el héroe de la Eneida de Virgilio."],
[42, "¿Cuántos versos tiene aproximadamente el «Cantar de Mio Cid»?", "Unos 3.730", "Unos 1.000", "Unos 10.000", "Unos 500", "El manuscrito conservado ronda los 3.730 versos de medida irregular, agrupados en tiradas monorrimas."],
[42, "Los versos del «Cantar de Mio Cid» se agrupan en…", "Tiradas con la misma rima asonante", "Cuartetos de arte mayor", "Pareados consonantes", "Estrofas de cuaderna vía", "La tirada épica mantiene una rima asonante durante un número variable de versos."],
[43, "¿Qué estrofa caracteriza al mester de clerecía?", "La cuaderna vía", "El romance", "La redondilla", "El soneto", "Cuaderna vía: cuatro versos alejandrinos (14 sílabas) con la misma rima consonante."],
[43, "¿Quién escribió los «Milagros de Nuestra Señora»?", "Gonzalo de Berceo", "El Arcipreste de Hita", "Alfonso X", "Don Juan Manuel", "Berceo, primer poeta castellano de nombre conocido, escribe en cuaderna vía con fin didáctico y devoto."],
[44, "¿Qué rey impulsó la Escuela de Traductores de Toledo y obras como las «Partidas»?", "Alfonso X el Sabio", "Fernando III el Santo", "Sancho IV", "Alfonso XI", "Alfonso X convierte el castellano en lengua de cultura: historia, leyes, astronomía y traducciones."],
[44, "«El conde Lucanor» de don Juan Manuel está formado por…", "Cuentos o ejemplos con moraleja", "Poemas líricos", "Comedias", "Crónicas de batallas", "Patronio cuenta ejemplos al conde Lucanor y cada uno cierra con una moraleja en verso."],
[45, "¿Quién escribió las «Coplas por la muerte de su padre»?", "Jorge Manrique", "El Marqués de Santillana", "Juan de Mena", "Fernando de Rojas", "Manrique medita sobre la fugacidad de la vida: «Nuestras vidas son los ríos / que van a dar en la mar»."],
[45, "El romance tradicional está formado por versos…", "Octosílabos con rima asonante en los pares", "Endecasílabos con rima consonante", "Alejandrinos monorrimos", "Hexasílabos sin rima", "Romance: serie indefinida de octosílabos, asonancia en los versos pares y sueltos los impares."],
[46, "¿Quién es el autor reconocido de «La Celestina»?", "Fernando de Rojas", "Juan del Encina", "Diego de San Pedro", "Anónimo seguro", "Rojas declara haber continuado un primer acto ajeno; la obra (1499) es la «Tragicomedia de Calisto y Melibea»."],
[46, "Celestina es en la obra una…", "Alcahueta que concierta los amores de Calisto y Melibea", "Monja confidente", "Reina de Castilla", "Pastora enamorada", "La vieja alcahueta, movida por la codicia, desencadena la tragedia de los amantes."],
[47, "¿Qué poeta introdujo en España las formas italianas como el soneto y la égloga?", "Garcilaso de la Vega", "Jorge Manrique", "Juan Boscán en solitario", "Fray Luis de León", "Garcilaso (con Boscán) adapta el endecasílabo y los géneros italianos: sonetos, églogas, odas."],
[47, "El verso característico de la lírica renacentista italianizante es el…", "Endecasílabo", "Octosílabo", "Alejandrino", "Hexasílabo", "El endecasílabo (11 sílabas), a menudo combinado con heptasílabos en liras y silvas."],
[48, "«Noche oscura del alma» es obra de…", "San Juan de la Cruz", "Fray Luis de León", "Santa Teresa de Jesús", "Garcilaso de la Vega", "San Juan expresa la unión mística del alma con Dios con símbolos de la noche y la amada."],
[48, "La «Oda a la vida retirada» («¡Qué descansada vida…») es de…", "Fray Luis de León", "San Juan de la Cruz", "Jorge Manrique", "Quevedo", "Fray Luis canta el retiro y la armonía con la naturaleza, ideal renacentista del «beatus ille»."],
[49, "El «Lazarillo de Tormes» se publicó en 1554 y su autor es…", "Anónimo", "Mateo Alemán", "Miguel de Cervantes", "Fernando de Rojas", "El anonimato se explica por la crítica anticlerical y social de la obra en la España contrarreformista."],
[49, "Un rasgo central de la novela picaresca es que el pícaro cuenta…", "Su propia vida en primera persona, desde su origen humilde", "Las hazañas de un caballero", "Una historia de amor idealizado", "La vida de los dioses", "Autobiografía fingida, origen vil, hambre y servicio a varios amos definen al pícaro."],
[50, "¿En qué años se publicaron las dos partes del «Quijote»?", "1605 y 1615", "1492 y 1502", "1554 y 1564", "1615 y 1625", "La primera parte (1605) triunfa y Cervantes responde al Quijote apócrifo de Avellaneda con la segunda (1615)."],
[50, "¿Qué supuesto autor arábigo inventa Cervantes como fuente de la historia?", "Cide Hamete Benengeli", "Avellaneda", "Sansón Carrasco", "El cura Pero Pérez", "El juego de narradores (Cide Hamete, el traductor, el editor) parodia los libros de caballerías."],
[51, "El estilo recargado y sensorial de Góngora se conoce como…", "Culteranismo", "Conceptismo", "Manierismo pastoril", "Neoclasicismo", "Góngora busca la belleza formal con metáforas audaces y latinismos; Quevedo representa el conceptismo."],
[51, "Quevedo es el máximo representante del…", "Conceptismo", "Culteranismo", "Modernismo", "Romanticismo", "El conceptismo condensa ideas ingeniosas y juegos de palabras; Quevedo lo aplica a sátira y desengaño."],
[52, "¿En qué obra defiende Lope de Vega su fórmula teatral?", "Arte nuevo de hacer comedias (1609)", "El criticón", "La Dorotea", "Fuenteovejuna", "Lope rompe las unidades clásicas y mezcla lo trágico y lo cómico para gustar al público del corral."],
[52, "La comedia nueva de Lope se divide en…", "Tres actos o jornadas", "Cinco actos", "Un solo acto", "Dos partes con entremés", "Tres jornadas frente a los cinco actos clásicos; incluye al gracioso y variedad de versos."],
[53, "Segismundo, encerrado en una torre, protagoniza…", "La vida es sueño, de Calderón", "El burlador de Sevilla, de Tirso", "Fuenteovejuna, de Lope", "El alcalde de Zalamea, de Calderón", "Calderón plantea el libre albedrío frente al destino: «que toda la vida es sueño»."],
[53, "¿Qué obra de Tirso de Molina crea el mito de don Juan?", "El burlador de Sevilla", "La prudencia en la mujer", "Don Gil de las calzas verdes", "El condenado por desconfiado", "Don Juan Tenorio nace en Tirso: burlador, desafía a Dios y es castigado por el convidado de piedra."],
[54, "¿En qué teatro londinense representaba la compañía de Shakespeare?", "El Globe", "La Comédie-Française", "El corral del Príncipe", "El teatro Olímpico", "El Globe (1599) era un teatro público circular; Shakespeare fue copropietario de la compañía."],
[54, "¿Qué comediógrafo francés del siglo XVII escribió «Tartufo» y «El avaro»?", "Molière", "Racine", "Corneille", "Voltaire", "Molière crea la comedia de caracteres; Racine y Corneille destacan en la tragedia clásica francesa."],
[55, "«El sí de las niñas», comedia neoclásica sobre la libertad de la mujer para casarse, es de…", "Leandro Fernández de Moratín", "Ramón de la Cruz", "José Cadalso", "Gaspar Melchor de Jovellanos", "Moratín defiende en 1806 la educación y el consentimiento de la joven frente a matrimonios impuestos."],
[55, "¿Qué autor ilustrado combatió las supersticiones en el «Teatro crítico universal»?", "Benito Jerónimo Feijoo", "Diego de Torres Villarroel", "José de Cadalso", "Juan Meléndez Valdés", "Feijoo difunde la razón ilustrada y critica errores comunes en ensayos accesibles al público."],
[56, "¿Qué escritor romántico firmaba artículos satíricos como «Fígaro»?", "Mariano José de Larra", "José de Espronceda", "Gustavo Adolfo Bécquer", "José Zorrilla", "Larra renueva el artículo periodístico con crítica social y política; se suicidó en 1837."],
[56, "Las «Cartas marruecas», crítica ilustrada de España en forma epistolar, son de…", "José Cadalso", "Benito Jerónimo Feijoo", "Leandro Fernández de Moratín", "Gaspar Melchor de Jovellanos", "Cadalso finge cartas de un marroquí que observa España: recurso típico de la Ilustración europea."],
[57, "«La canción del pirata» («Con diez cañones por banda…») es de…", "José de Espronceda", "Gustavo Adolfo Bécquer", "José Zorrilla", "Rosalía de Castro", "Espronceda encarna al héroe romántico rebelde y amante de la libertad."],
[57, "¿Qué drama romántico de Zorrilla se representa tradicionalmente en torno al Día de Difuntos?", "Don Juan Tenorio (1844)", "Don Álvaro o la fuerza del sino", "El trovador", "Los amantes de Teruel", "El Tenorio de Zorrilla, con su don Juan redimido por el amor de doña Inés, es tradición del 1 de noviembre."],
[58, "¿Qué novelista defendió el naturalismo en España con «Los pazos de Ulloa»?", "Emilia Pardo Bazán", "Benito Pérez Galdós", "Leopoldo Alas «Clarín»", "Juan Valera", "Pardo Bazán introduce el naturalismo de Zola adaptándolo a la realidad gallega y católica."],
[58, "«La Regenta» (1884-1885), cima del realismo español, transcurre en la ciudad ficticia de…", "Vetusta", "Orbajosa", "Macondo", "Vetusta de la Mancha", "Vetusta es el trasunto de Oviedo; Ana Ozores se debate entre el marido, el confesor y el seductor."],
[59, "¿Qué serie de novelas históricas escribió Galdós sobre la España del siglo XIX?", "Los Episodios nacionales", "Las Novelas ejemplares", "La Comedia humana", "Los Pazos de Ulloa", "Cuarenta y seis Episodios nacionales recorren desde Trafalgar hasta la Restauración."],
[59, "Fortunata y Jacinta representan en la novela de Galdós…", "El pueblo y la burguesía, unidas por Juanito Santa Cruz", "Dos hermanas monjas", "La nobleza y el clero", "Dos reinas rivales", "Galdós contrapone a la «pueblo» Fortunata y la burguesa Jacinta en el Madrid de la Restauración."],
[60, "¿Qué libro de Rubén Darío (1888) se considera inicio del modernismo hispánico?", "Azul…", "Prosas profanas", "Cantos de vida y esperanza", "Los raros", "Azul…, publicado en Chile, renueva la poesía en español con musicalidad y exotismo."],
[60, "La generación del 98 reacciona ante…", "La crisis de España tras el desastre colonial de 1898", "La Guerra Civil", "La llegada del ferrocarril", "La pérdida de las colonias americanas en 1824", "La pérdida de Cuba, Puerto Rico y Filipinas agudiza la reflexión sobre la identidad y regeneración de España."],
[61, "«Campos de Castilla» (1912), con la mirada a Soria y al Duero, es de…", "Antonio Machado", "Juan Ramón Jiménez", "Rubén Darío", "Miguel de Unamuno", "Machado pasa del intimismo modernista a la poesía del paisaje y la preocupación por España."],
[61, "Juan Ramón Jiménez defendió una poesía «desnuda» y recibió el Premio Nobel en…", "1956", "1936", "1977", "1989", "El Nobel de 1956 premia su obra lírica; ese año murió su esposa Zenobia Camprubí."],
[62, "¿Qué manifiesto de André Breton (1924) funda el surrealismo?", "El Manifiesto surrealista", "El Manifiesto futurista", "El Manifiesto dadaísta", "El Manifiesto ultraísta", "Breton define el surrealismo como automatismo psíquico y expresión del inconsciente y el sueño."],
[62, "La vanguardia española que buscaba la metáfora nueva y suprimía la anécdota fue el…", "Ultraísmo", "Creacionismo chileno en exclusiva", "Futurismo italiano", "Expresionismo alemán", "El ultraísmo (1918-1922) se difunde en revistas como Grecia y Ultra; Huidobro impulsa el creacionismo."],
[63, "¿En qué año se reunió el grupo del 27 en Sevilla para homenajear a Góngora?", "1927", "1936", "1917", "1947", "El tricentenario de la muerte de Góngora (1627) da nombre a la generación: Lorca, Alberti, Guillén, Salinas…"],
[63, "«Romancero gitano» (1928), que funde tradición y vanguardia, es de…", "Federico García Lorca", "Rafael Alberti", "Jorge Guillén", "Gerardo Diego", "Lorca renueva el romance octosílabo con metáforas vanguardistas y el mundo gitano andaluz."],
[64, "¿Qué autor llamó «nivola» a su novela «Niebla» (1914)?", "Miguel de Unamuno", "Pío Baroja", "Azorín", "Ramón Pérez de Ayala", "Unamuno rompe la novela realista: Augusto Pérez visita al autor y discute su existencia."],
[64, "Andrés Hurtado, protagonista de «El árbol de la ciencia», es creación de…", "Pío Baroja", "Miguel de Unamuno", "Vicente Blasco Ibáñez", "Gabriel Miró", "Baroja refleja en Hurtado la crisis de la ciencia y la voluntad en la España del 98."],
[65, "¿Cómo llamó Valle-Inclán a su estética deformante de «Luces de bohemia»?", "Esperpento", "Tremendismo", "Realismo mágico", "Costumbrismo", "El esperpento deforma la realidad como los espejos cóncavos del callejón del Gato para criticar España."],
[65, "«La casa de Bernarda Alba» de Lorca se escribió en 1936 y se estrenó…", "En Buenos Aires en 1945, tras la muerte del autor", "En Madrid en 1936", "En París en 1920", "Nunca se ha estrenado", "La censura franquista impidió su estreno en España hasta 1964; Margarita Xirgu la estrenó en Argentina."],
[66, "«La familia de Pascual Duarte» (1942) de Camilo José Cela inaugura el…", "Tremendismo", "Realismo mágico", "Modernismo", "Romanticismo tardío", "El tremendismo de posguerra presenta violencia y miseria con crudeza, en la estela picaresca."],
[66, "«Nada» (1945), novela de la posguerra barcelonesa de Carmen Laforet, ganó el primer…", "Premio Nadal", "Premio Planeta", "Premio Cervantes", "Premio Nacional de Poesía", "Andrea llega a Barcelona a estudiar y descubre un ambiente familiar opresivo y degradado."],
[67, "«Cien años de soledad» (1967) transcurre en el pueblo ficticio de…", "Macondo", "Comala", "Santa María", "Vetusta", "Macondo y la familia Buendía son el centro del realismo mágico de García Márquez."],
[67, "«Rayuela» (1963), novela que puede leerse en distinto orden, es de…", "Julio Cortázar", "Gabriel García Márquez", "Mario Vargas Llosa", "Juan Rulfo", "Cortázar propone una lectura «a saltos» según un tablero de dirección: novela abierta y lúdica."],
[68, "¿Qué poeta de posguerra escribió «Hijos de la ira» (1944)?", "Dámaso Alonso", "Blas de Otero", "Gabriel Celaya", "José Hierro", "Dámaso Alonso rompe con la poesía arraigada y expresa la angustia existencial de la posguerra."],
[68, "Blas de Otero y Gabriel Celaya son figuras de la poesía…", "Social o comprometida", "Modernista", "Neoclásica", "Surrealista francesa", "La poesía social de los cincuenta denuncia la injusticia: «La poesía es un arma cargada de futuro» (Celaya)."],
[69, "¿Qué poeta chilena fue la primera hispanoamericana en ganar el Nobel de Literatura (1945)?", "Gabriela Mistral", "Alfonsina Storni", "Juana de Ibarbourou", "Delmira Agustini", "Mistral, maestra rural, canta el amor, la infancia y la tierra americana en «Desolación» y «Tala»."],
[69, "«Trilce» (1922), libro de experimentación radical con el lenguaje, es del peruano…", "César Vallejo", "Pablo Neruda", "Octavio Paz", "Nicolás Guillén", "Vallejo rompe la sintaxis y crea palabras para expresar el dolor humano; antes publicó «Los heraldos negros»."],
[70, "«Historia de una escalera» (1949) de Antonio Buero Vallejo retrata…", "La frustración de tres generaciones de vecinos en la posguerra", "Una corte medieval", "Un viaje a América", "La vida de un torero", "Buero inaugura el teatro comprometido de posguerra con un realismo que elude la censura."],
[70, "«Tres sombreros de copa», comedia del absurdo de Miguel Mihura, se escribió en 1932 y se estrenó en…", "1952", "1932", "1975", "1990", "Su humor vanguardista tardó veinte años en llegar al escenario, donde hoy es un clásico."],
[71, "Los romances de tradición oral se caracterizan por…", "Transmitirse de memoria con variantes en cada versión", "Fijarse en un texto único impreso", "Tener autor conocido siempre", "Escribirse en latín", "La oralidad produce variantes: cada cantor recrea el romance conservando su estructura."],
[71, "¿Qué estudioso analizó las funciones de los personajes del cuento folclórico en «Morfología del cuento»?", "Vladímir Propp", "Claude Lévi-Strauss", "Roland Barthes", "Mijaíl Bajtín", "Propp describió 31 funciones constantes (alejamiento, prohibición, lucha…) en los cuentos maravillosos rusos."],
[72, "«Cantares gallegos» (1863), inicio del Rexurdimento gallego, es obra de…", "Rosalía de Castro", "Eduardo Pondal", "Manuel Curros Enríquez", "Ramón Cabanillas", "Rosalía dignifica el gallego como lengua literaria y canta la emigración y la tierra."],
[72, "¿Cuál es el primer libro impreso en euskera, publicado en 1545?", "Linguae Vasconum Primitiae, de Bernat Etxepare", "Gero, de Pedro de Axular", "El Quijote en vasco", "Cantares gallegos", "Etxepare publica en Burdeos el primer libro en lengua vasca: poemas religiosos y amorosos."]
];
/* Ampliación del banco de oposiciones: 2 preguntas más por tema, para
   llegar a 4 por cada uno de los 72 temas (288 en total). Van en un
   array aparte y se concatenan DESPUÉS de OPOS_ROWS para que los ids
   de las 144 preguntas originales (op<tema>-1 y op<tema>-2) no
   cambien: el repaso espaciado guardado en el dispositivo se refiere
   a esos ids. Mismo formato de fila compacta que OPOS_ROWS. */
var OPOS_ROWS_EXTRA = [
[1, "En el esquema de Jakobson, la función emotiva o expresiva se centra en…", "El emisor", "El receptor", "El canal", "El código", "La emotiva expresa la actitud del emisor: interjecciones, primera persona y entonación marcada son sus señales típicas."],
[1, "¿Quién formuló la teoría de los actos de habla en «Cómo hacer cosas con palabras» (1962)?", "John L. Austin", "Noam Chomsky", "Ferdinand de Saussure", "Paul Grice", "Austin distingue lo locutivo (decir), lo ilocutivo (lo que se hace al decir: prometer, ordenar) y lo perlocutivo (el efecto)."],
[2, "Para Saussure, la «lengua» frente al «habla» es…", "El sistema social y abstracto de signos compartido por la comunidad", "El acto individual de hablar en cada momento", "La escritura de una época", "El acento de cada hablante", "La lengua es el sistema que la comunidad comparte; el habla es su realización individual y concreta en cada enunciado."],
[2, "La doble articulación del lenguaje (monemas y fonemas) es un concepto central de…", "El funcionalismo de André Martinet", "La glosemática de Hjelmslev", "El distribucionalismo de Bloomfield", "La gramática generativa de Chomsky", "Martinet: el lenguaje se articula en unidades con significado (monemas) y estas, en unidades sin significado (fonemas)."],
[3, "Para Piaget, el lenguaje egocéntrico del niño pequeño es…", "Un reflejo de su pensamiento egocéntrico, que disminuye al socializarse", "La base del lenguaje interior adulto", "Una imitación exacta del habla de los adultos", "Un trastorno que hay que corregir cuanto antes", "Piaget lo ve como habla para sí mismo sin intención comunicativa; Vygotsky, en cambio, lo valora como origen del pensamiento verbal."],
[3, "¿Qué concepto de Bruner complementa el innatismo chomskiano con el apoyo social del adulto?", "El sistema de apoyo a la adquisición del lenguaje (LASS)", "La zona de desarrollo próximo", "La competencia comunicativa", "La doble articulación", "Bruner: además del dispositivo innato (LAD), el niño aprende gracias a las rutinas de interacción con los adultos (LASS)."],
[4, "La paralingüística estudia sobre todo…", "El tono, el timbre, el ritmo y el volumen de la voz", "Los gestos y la postura corporal", "Las distancias entre los interlocutores", "La escritura y la ortografía", "Lo paralingüístico acompaña a la voz sin ser palabras: un mismo «sí» puede sonar alegre, dudoso o irónico según el tono."],
[4, "El estudio del uso del tiempo en la comunicación (puntualidad, esperas, turnos) se llama…", "Cronémica", "Proxémica", "Kinésica", "Paralingüística", "La cronémica analiza cómo cada cultura valora el tiempo: llegar tarde o hacer esperar también comunica."],
[5, "¿Quién formuló la teoría de la «espiral del silencio» sobre la opinión pública?", "Elisabeth Noelle-Neumann", "Marshall McLuhan", "Harold Lasswell", "Umberto Eco", "Noelle-Neumann: quien se percibe en minoría calla por miedo al aislamiento, y ese silencio refuerza la opinión dominante."],
[5, "La frase «el medio es el mensaje» es de…", "Marshall McLuhan", "Roland Barthes", "Theodor Adorno", "Roman Jakobson", "McLuhan sostiene que el medio mismo (prensa, radio, televisión) transforma la sociedad más que los contenidos que transmite."],
[6, "En el proceso de comunicación, la retroalimentación es…", "La respuesta del receptor que permite al emisor ajustar su mensaje", "El canal físico por el que viaja el mensaje", "La interferencia que dificulta la comunicación", "El sistema de signos compartido", "Sin retroalimentación no hay diálogo: gestos, preguntas o silencios del receptor orientan al emisor sobre cómo seguir."],
[6, "El código, en el proceso de comunicación, es…", "El sistema de signos compartido por emisor y receptor, como una lengua", "El soporte material del mensaje", "La situación en la que se produce el intercambio", "La realidad a la que se refiere el mensaje", "Si emisor y receptor no comparten código (por ejemplo, hablan lenguas distintas), el mensaje no puede decodificarse."],
[7, "¿Qué lengua romance, hablada en el Valle de Arán, es cooficial en Cataluña?", "El occitano, en su variedad aranesa", "El aragonés", "El asturiano", "El euskera", "El aranés es la variedad occitana del Valle de Arán y es oficial en Cataluña junto al catalán y el castellano."],
[7, "Las Glosas Emilianenses, primeras muestras escritas del romance hispánico, se escribieron en…", "El monasterio de San Millán de la Cogolla, en La Rioja", "La Escuela de Traductores de Toledo", "El monasterio de Santo Domingo de Silos, en Burgos", "La catedral de León", "En San Millán, un monje anotó en romance (y en euskera) un texto latino: son los primeros testimonios escritos del castellano."],
[8, "Cuando la segunda lengua se aprende en detrimento de la lengua materna, el bilingüismo es…", "Sustractivo", "Aditivo", "Equilibrado", "Simultáneo", "En el bilingüismo sustractivo la lengua dominante desplaza a la materna; en el aditivo, la segunda lengua suma sin restar."],
[8, "Cambiar de una lengua a otra dentro de una misma conversación se llama…", "Alternancia de códigos", "Diglosia", "Calco lingüístico", "Interferencia", "La alternancia de códigos es frecuente en hablantes bilingües y responde a la situación, al interlocutor o al tema."],
[9, "El yeísmo, muy extendido en América y en España, consiste en…", "Pronunciar la «ll» igual que la «y», fundiendo ambos fonemas", "Pronunciar la «c» y la «z» como /s/", "Aspirar la «s» final de sílaba", "Usar «vos» en lugar de «tú»", "Con el yeísmo, «pollo» y «poyo» suenan igual; el seseo, en cambio, es pronunciar «caza» como «casa»."],
[9, "En la mayor parte de Hispanoamérica, el pronombre de segunda persona del plural usado es…", "Ustedes, también en el trato informal", "Vosotros, como en España", "Vos, en todos los registros", "Ellos, para dirigirse a un grupo", "En América «vosotros» desapareció: «ustedes» sirve tanto para el trato formal como para el informal."],
[10, "La norma lingüística es…", "El conjunto de usos considerados correctos y prestigiosos por la comunidad", "Las reglas que inventa la Academia sin atender al uso", "El habla espontánea de cada individuo", "La ortografía de las palabras extranjeras", "La norma nace del uso culto y prestigioso; las academias la describen y la codifican, no la inventan de la nada."],
[10, "La variedad estándar de una lengua se caracteriza por ser…", "Codificada y suprarregional, propia de la enseñanza y los medios formales", "La que se habla solo en la capital", "La más antigua de todas las variedades", "Exclusiva de la literatura clásica", "El estándar no coincide con ningún dialecto concreto: es la variedad común que permite entenderse a toda la comunidad."],
[11, "Un alófono es…", "Cada realización concreta de un fonema según el contexto", "Un fonema que solo aparece en préstamos", "La letra que representa un sonido", "Un sonido que cambia el significado de la palabra", "El fonema /b/ se realiza como [b] tras pausa y como [β] entre vocales: son alófonos del mismo fonema."],
[11, "¿Qué rasgo distingue los fonemas /p/ y /b/?", "La sonoridad: en /b/ vibran las cuerdas vocales y en /p/ no", "El punto de articulación", "La nasalidad", "La duración de la vocal siguiente", "Ambos son oclusivos bilabiales; /p/ es sordo y /b/, sonoro. Ese rasgo basta para oponer «pata» y «bata»."],
[12, "«Infeliz» se ha formado por…", "Prefijación: se añade el prefijo «in-» a «feliz»", "Composición de dos palabras", "Parasíntesis", "Acortamiento", "La prefijación es un tipo de derivación: «in-» aporta el significado de negación sin cambiar la categoría de la palabra."],
[12, "«Enrojecer» es un ejemplo de parasíntesis porque…", "Añade a la vez un prefijo y un sufijo a la base «rojo»", "Une dos palabras independientes", "Acorta una palabra más larga", "Cambia solo la vocal de la raíz", "En la parasíntesis, prefijo y sufijo se añaden simultáneamente: no existen «enrojo» ni «rojecer» como pasos previos."],
[13, "Un campo semántico es…", "Un conjunto de palabras que comparten un rasgo de significado, como los muebles", "El significado figurado de una palabra", "La relación entre una palabra y su antónimo", "El conjunto de acepciones de una palabra en el diccionario", "«Mesa, silla, armario, cama» forman el campo semántico de los muebles: comparten el rasgo «mueble»."],
[13, "«Pasar a mejor vida» en lugar de «morir» es un…", "Eufemismo", "Hipérbole", "Calco", "Arcaísmo", "El eufemismo sustituye una expresión que suena dura o tabú por otra más suave o socialmente aceptable."],
[14, "En «Madrid, capital de España, acoge la sede del Gobierno», «capital de España» es…", "Una aposición explicativa del sujeto", "Un complemento directo", "Un atributo", "Un complemento circunstancial", "La aposición es un sintagma nominal que se yuxtapone a otro para explicarlo o especificarlo, entre comas si es explicativa."],
[14, "En «el libro de Ana», el sintagma «de Ana» funciona como…", "Complemento del nombre", "Complemento indirecto", "Sujeto", "Complemento agente", "El complemento del nombre depende de un sustantivo («libro») y suele ir introducido por la preposición «de»."],
[15, "El complemento directo se puede sustituir por los pronombres…", "Lo, la, los, las", "Le, les", "Se lo, se la", "Me, te, se", "«Veo el libro» → «Lo veo»: la sustitución por lo/la/los/las es la prueba clásica para reconocer el complemento directo."],
[15, "En «Está cansado», la palabra «cansado» funciona como…", "Atributo, con el verbo copulativo «estar»", "Complemento directo", "Complemento predicativo", "Complemento circunstancial de modo", "Ser, estar y parecer son copulativos: unen el sujeto con el atributo, que concuerda con él en género y número."],
[16, "En «Llegaron tarde a la reunión», el sujeto es…", "Omitido o elíptico: se deduce de la desinencia verbal (ellos/ellas)", "«Tarde»", "«A la reunión»", "No hay sujeto porque es impersonal", "El español permite omitir el sujeto cuando la desinencia verbal lo identifica: «llegaron» remite a una tercera persona del plural."],
[16, "«Se venden pisos» es una oración de pasiva refleja porque…", "El sujeto paciente («pisos») concuerda con el verbo", "No tiene sujeto de ningún tipo", "El verbo está en voz pasiva con «ser»", "«Se» es el complemento directo", "En la pasiva refleja el sujeto paciente concuerda con el verbo; en la impersonal refleja («se vive bien») no hay sujeto."],
[17, "«El libro que leí ayer es muy bueno» contiene una subordinada…", "Adjetiva o de relativo, que modifica a «libro»", "Sustantiva de complemento directo", "Adverbial de tiempo", "Coordinada copulativa", "Las subordinadas de relativo funcionan como un adjetivo: especifican o explican a un sustantivo antecedente."],
[17, "«Llegó, vio, venció» es una oración compuesta por…", "Yuxtaposición: las proposiciones se unen sin nexos, con comas", "Coordinación copulativa", "Subordinación causal", "Subordinación sustantiva", "En la yuxtaposición no hay conjunciones: la relación entre las proposiciones se deduce del contexto y la entonación."],
[18, "El comparativo irregular de «bueno» es…", "Mejor", "Más bueno", "Buenísimo", "Óptimo", "Bueno, malo, grande y pequeño tienen comparativos irregulares: mejor, peor, mayor y menor."],
[18, "«Es el más alto de la clase» expresa el grado…", "Superlativo relativo", "Comparativo de superioridad", "Superlativo absoluto", "Positivo", "El superlativo relativo destaca a uno dentro de un grupo («de la clase»); el absoluto usa «-ísimo» o «muy»."],
[19, "«Había cantado» es el pretérito pluscuamperfecto y expresa…", "Una acción pasada anterior a otra también pasada", "Una acción que aún no ha ocurrido", "Una acción habitual en el presente", "Una orden en pasado", "El pluscuamperfecto sitúa una acción antes de otro momento pasado: «Cuando llegué, ya había cantado»."],
[19, "«Empezar a + infinitivo» es una perífrasis verbal de tipo…", "Aspectual incoativa: marca el inicio de la acción", "Modal de obligación", "Modal de probabilidad", "Aspectual durativa", "Las perífrasis aspectuales informan de la fase de la acción: empezar a (inicio), estar + gerundio (desarrollo), dejar de (fin)."],
[20, "La modalidad oracional enunciativa o declarativa sirve para…", "Afirmar o negar un hecho: «Hoy hace sol»", "Dar una orden al receptor", "Expresar un deseo", "Formular una pregunta", "La enunciativa es la modalidad básica de la información; frente a ella están la interrogativa, la exhortativa, la desiderativa…"],
[20, "En «No creo que venga», el subjuntivo de «venga» se debe a que…", "La negación de un verbo de opinión convierte la creencia en duda", "Es una orden negativa", "Expresa un deseo", "Depende de una preposición", "«Creo que viene» lleva indicativo porque se afirma; al negar la creencia («no creo que…») se pasa al subjuntivo."],
[21, "En «Si hubieras venido, te habría visto», la forma «habría visto» expresa…", "Una consecuencia hipotética que no se realizó en el pasado", "Una acción segura en el futuro", "Una costumbre pasada", "Una orden cortés", "Es la condicional irreal de pasado: la condición no se cumplió y la consecuencia tampoco ocurrió."],
[21, "«Aunque llueva, saldremos de excursión» contiene una subordinada…", "Concesiva: expresa un obstáculo que no impide la acción principal", "Causal", "Final", "Condicional", "La concesiva presenta una dificultad («aunque llueva») que no basta para impedir lo afirmado en la principal."],
[22, "«Estaba tan cansado que se durmió en el sofá» es una subordinada…", "Consecutiva: expresa la consecuencia de la intensidad anterior", "Causal", "Final", "Comparativa", "Las consecutivas con «tan… que» o «tanto… que» presentan el efecto de una causa llevada a un grado extremo."],
[22, "«Ya que no vienes, iré yo solo» introduce la causa con el conector…", "Ya que", "Para que", "Por lo tanto", "Sin embargo", "«Ya que», «puesto que» y «como» (al principio) son conectores causales; «por lo tanto» introduce la consecuencia."],
[23, "Un texto puede constar de una sola palabra, como «¡Fuego!», si…", "Cumple una intención comunicativa completa en su contexto", "Tiene al menos un verbo conjugado", "Aparece escrito en un cartel", "Contiene una oración subordinada", "Lo que define al texto no es su extensión, sino que sea una unidad comunicativa completa y adecuada a la situación."],
[23, "La superestructura de un texto es…", "El esquema global que organiza sus partes según el tipo de texto", "El título y los subtítulos", "La suma de todas sus oraciones", "El vocabulario especializado que emplea", "Cada tipo textual tiene su superestructura: en el relato, planteamiento, nudo y desenlace; en la noticia, titular y cuerpo."],
[24, "La macroestructura de un texto, en la teoría de Van Dijk, es…", "Su estructura semántica global: el tema o asunto general", "El número de párrafos que lo forman", "La relación entre dos oraciones seguidas", "El orden alfabético de sus ideas", "La macroestructura resume de qué trata el texto en conjunto y garantiza su coherencia global."],
[24, "Hay progresión de tema constante cuando…", "Un mismo tema recibe información nueva en enunciados sucesivos", "Cada enunciado introduce un tema sin relación con el anterior", "El texto repite la misma frase varias veces", "El tema aparece solo al final del texto", "«María llegó. María saludó a todos. María se sentó»: el tema se mantiene y los remas van añadiendo información."],
[25, "La catáfora es el mecanismo de cohesión que…", "Anticipa un elemento que aparecerá después: «Te diré esto: no iré»", "Repite un elemento ya mencionado", "Omite un elemento conocido", "Sustituye una palabra por un sinónimo", "Frente a la anáfora, que mira hacia atrás, la catáfora crea expectación anunciando lo que viene a continuación."],
[25, "«En primer lugar», «a continuación» y «por último» son marcadores discursivos de tipo…", "Ordenador: estructuran el orden de la información", "Consecutivo", "Adversativo", "Reformulador", "Los marcadores ordenadores guían al receptor por las partes del texto y refuerzan su cohesión."],
[26, "El salto hacia atrás en el tiempo del relato para contar algo anterior se llama…", "Analepsis o flashback", "Prolepsis", "Elipsis", "In medias res", "La analepsis rompe el orden cronológico; su contrario, anticipar hechos futuros, es la prolepsis o flashforward."],
[26, "El narrador testigo se caracteriza por…", "Contar en primera persona hechos que presenció sin ser el protagonista", "Conocer los pensamientos de todos los personajes", "Ser el protagonista de la historia que cuenta", "No intervenir nunca en el relato", "El testigo narra desde dentro, pero como observador: su visión es parcial, a diferencia del narrador omnisciente."],
[27, "La descripción de los rasgos morales y psicológicos de una persona se llama…", "Etopeya", "Prosopografía", "Topografía", "Cronografía", "La etopeya describe el carácter; la prosopografía, el físico; ambas juntas forman el retrato."],
[27, "La descripción detallada de un lugar o paisaje se denomina…", "Topografía", "Etopeya", "Prosopografía", "Retrato", "La topografía recrea el espacio con detalle y suele crear la atmósfera en la que se mueven los personajes."],
[28, "En la estructura inductiva de un texto expositivo se va…", "De los ejemplos o datos particulares a la conclusión general", "De la idea general a los casos concretos", "Del final al principio", "De una opinión a su refutación", "La inducción parte de lo particular para llegar a lo general; la deducción recorre el camino contrario."],
[28, "Definir, clasificar y poner ejemplos son recursos propios del texto…", "Expositivo", "Narrativo", "Dialógico", "Argumentativo", "La exposición explica un tema con orden y claridad: define conceptos, los clasifica y los ilustra con ejemplos."],
[29, "«Ana dijo que viniera» es un ejemplo de estilo…", "Indirecto: el narrador reproduce las palabras con cambios de persona y tiempo", "Directo", "Indirecto libre", "Monólogo interior", "En el estilo indirecto las palabras se integran en la narración: «—Ven» se convierte en «dijo que viniera»."],
[29, "En la conversación, cada intervención de un participante se llama…", "Turno de palabra", "Acotación", "Aparte", "Parlamento teatral", "La conversación se organiza en turnos: los participantes se ceden la palabra y respetan (o no) las normas de cortesía."],
[30, "Citar a un especialista reconocido para apoyar la tesis es un argumento…", "De autoridad", "Por analogía", "Ad hominem", "De causa-efecto", "El argumento de autoridad refuerza la tesis con la opinión de expertos o instituciones de prestigio en la materia."],
[30, "La parte del texto argumentativo que responde a las objeciones contrarias es la…", "Refutación", "Tesis", "Introducción", "Conclusión", "Refutar los contraargumentos hace la argumentación más sólida: muestra que se han tenido en cuenta otras posturas."],
[31, "En un debate oral formal, el moderador se encarga de…", "Dar los turnos de palabra y controlar los tiempos", "Defender siempre una de las posturas", "Escribir las conclusiones sin consultar", "Interrumpir a quien no comparta su opinión", "El moderador garantiza el orden del debate: presenta el tema, concede la palabra y vela por el respeto de las normas."],
[31, "Una conferencia es un texto oral…", "Planificado y formal, preparado de antemano", "Espontáneo e improvisado", "Dialógico entre iguales", "Sin estructura previa", "Frente a la conversación espontánea, los textos orales planificados se preparan y siguen un guion o esquema."],
[32, "La fase final del proceso de escritura, dedicada a corregir ortografía, puntuación y coherencia, es la…", "Revisión o edición", "Planificación", "Textualización", "Invención", "Revisar no es solo corregir faltas: también se comprueba que el texto sea claro, coherente y adecuado al receptor."],
[32, "La instancia es un texto escrito formal que se dirige a…", "Una administración u organismo para solicitar algo", "Un amigo para contarle novedades", "Un periódico para opinar", "Los personajes de una obra", "La instancia sigue una estructura fija (datos, exposición, solicitud, firma) propia de los textos administrativos."],
[33, "La repetición de una palabra o grupo al principio de varios versos o frases es una…", "Anáfora", "Hipérbole", "Metáfora", "Ironía", "La anáfora («Volverán las oscuras golondrinas… / Volverán las tupidas madreselvas…») crea ritmo y énfasis."],
[33, "«Te lo he dicho un millón de veces» contiene una…", "Hipérbole: una exageración expresiva", "Comparación", "Personificación", "Antítesis", "La hipérbole exagera la realidad para intensificar el efecto: nadie ha repetido algo un millón de veces."],
[34, "La intertextualidad, concepto de Julia Kristeva, designa…", "Las relaciones que un texto establece con otros textos anteriores", "La estructura interna de un poema", "La intención oculta del autor", "La traducción de un texto a otra lengua", "Todo texto dialoga con otros: citas, parodias, alusiones o reescrituras son formas de intertextualidad."],
[34, "En la focalización interna, según Genette, el relato se cuenta…", "Desde la percepción y el conocimiento de un personaje", "Conociendo los pensamientos de todos los personajes", "Solo con lo que se ve desde fuera", "Sin narrador de ningún tipo", "Con focalización interna sabemos lo que sabe un personaje; con focalización cero, el narrador lo sabe todo."],
[35, "La educación literaria actual prioriza…", "Formar lectores competentes que disfrutan e interpretan las obras", "Memorizar fechas y listas de autores", "Solo la historia de la literatura por siglos", "Evitar las obras contemporáneas en el aula", "Frente al enfoque historicista, la educación literaria busca crear el hábito lector y la capacidad de interpretación."],
[35, "Las tertulias literarias dialógicas consisten en…", "Leer una obra y comentarla en grupo dialogando sobre ella", "Examinar de memoria el argumento de un libro", "Representar una obra de teatro en clase", "Escribir un resumen individual de cada capítulo", "En la tertulia, cada participante aporta su interpretación y el sentido de la obra se construye entre todos."],
[36, "La tragicomedia se caracteriza por…", "Mezclar elementos trágicos y cómicos, como en «La Celestina»", "Tener siempre un final feliz", "Estar escrita solo en verso", "No tener personajes secundarios", "La tragicomedia rompe la separación clásica de géneros: personajes nobles y humildes comparten la escena."],
[36, "La sátira es un subgénero que…", "Critica vicios y costumbres con burla e ironía", "Canta las hazañas de un héroe", "Describe la vida pastoril idealizada", "Llora la muerte de un ser querido", "Quevedo y Larra son maestros de la sátira española: la risa se convierte en instrumento de crítica social."],
[37, "La fábula es un relato breve que…", "Suele estar protagonizado por animales y termina con una moraleja", "Cuenta hechos históricos verídicos", "No tiene desenlace", "Está escrito siempre en verso épico", "Esopo, Samaniego e Iriarte cultivaron la fábula: la moraleja final extrae la enseñanza del relato."],
[37, "La leyenda, como género narrativo tradicional,…", "Mezcla un hecho o lugar real con elementos fantásticos", "Es un relato totalmente inventado sin base alguna", "Solo puede transmitirse por escrito", "Tiene siempre un autor conocido", "Las leyendas de Bécquer unen lugares reales de España con sucesos misteriosos de tradición popular."],
[38, "El verso alejandrino tiene…", "Catorce sílabas, divididas en dos hemistiquios de siete", "Once sílabas", "Ocho sílabas", "Dieciséis sílabas", "El alejandrino es el verso del mester de clerecía y renace en el modernismo de Rubén Darío."],
[38, "La rima es consonante cuando…", "Coinciden todos los sonidos desde la última vocal tónica", "Coinciden solo las vocales", "No hay ninguna coincidencia de sonidos", "Los versos terminan en la misma palabra", "En la rima consonante coinciden vocales y consonantes («canto/llanto»); en la asonante, solo las vocales."],
[39, "En una obra teatral, la escena es la unidad marcada por…", "La entrada o salida de personajes", "El cambio de decorado completo", "El final de cada acto", "La intervención del coro", "El acto se divide en escenas según los personajes presentes; el cuadro, según el cambio de espacio o tiempo."],
[39, "El aparte teatral es el parlamento en el que un personaje…", "Habla al público sin que los demás personajes lo oigan", "Abandona el escenario en silencio", "Lee una carta en voz alta", "Se dirige a un personaje ausente", "El aparte rompe la ficción: el personaje comparte con el público lo que oculta a los demás."],
[40, "La crónica periodística se distingue de la noticia porque…", "Relata e interpreta los hechos con un estilo personal y literario", "Solo contiene datos sin ningún orden", "Nunca lleva firma", "Se publica únicamente en revistas", "La crónica combina información e interpretación: el cronista cuenta lo ocurrido desde su mirada."],
[40, "El editorial de un periódico es el texto que…", "Expresa la opinión del medio y no lleva firma", "Resume las noticias del día", "Recoge las cartas de los lectores", "Anuncia los espectáculos de la semana", "El editorial representa la línea ideológica del periódico; por eso no lo firma un periodista concreto."],
[41, "¿Qué poema épico latino de Virgilio narra la llegada de Eneas a Italia y el origen de Roma?", "La «Eneida»", "Las «Metamorfosis»", "La «Ilíada»", "Las «Geórgicas»", "Virgilio convierte a Eneas, héroe troyano, en antepasado de los romanos: la Eneida es la epopeya nacional de Roma."],
[41, "«Edipo rey», la tragedia griega modelo para Aristóteles, es obra de…", "Sófocles", "Esquilo", "Eurípides", "Aristófanes", "Sófocles lleva a escena el destino de Edipo, que descubre haber matado a su padre y casado con su madre."],
[42, "El Cid fue desterrado de Castilla por orden del rey…", "Alfonso VI", "Fernando I", "Sancho II", "Alfonso X", "El Cantar comienza con el destierro: Rodrigo pierde el favor de Alfonso VI y busca recuperar su honra con hazañas."],
[42, "En el robledal de Corpes, las hijas del Cid sufren…", "El maltrato y abandono de sus maridos, los infantes de Carrión", "Un rapto por parte de los moros", "La pérdida de su herencia", "Un destierro ordenado por el rey", "La afrenta de Corpes es el clímax del Cantar: el Cid pide justicia al rey y los infantes son derrotados en duelo."],
[43, "El «Libro de buen amor», obra cumbre del mester de clerecía, es de…", "Juan Ruiz, arcipreste de Hita", "Gonzalo de Berceo", "Don Juan Manuel", "Jorge Manrique", "El arcipreste mezcla autobiografía fingida, exempla, sátira y lírica en torno al amor, con intención ambigua y humorística."],
[43, "Frente al mester de juglaría, el mester de clerecía se caracteriza por…", "Autores cultos, forma cuidada y temas didácticos o religiosos", "Improvisación oral ante el público", "Versos irregulares sin rima fija", "Temas exclusivamente guerreros", "Los clérigos escriben para ser leídos o recitados con forma regular: la cuaderna vía de versos alejandrinos."],
[44, "En «El conde Lucanor», Patronio es…", "El consejero que cuenta un exemplo al conde para resolver su duda", "El protagonista de todas las historias", "Un rey moro de Granada", "El autor de la obra", "Cada exemplo sigue el mismo esquema: el conde plantea un problema y Patronio responde con un cuento y su moraleja."],
[44, "«Calila e Dimna», colección de cuentos de origen oriental, se tradujo en…", "La Escuela de Traductores de Toledo, en tiempos de Alfonso X", "La corte de los Reyes Católicos", "La Universidad de Salamanca en el siglo XVI", "El monasterio de San Millán", "Los cuentos de animales de Calila e Dimna, de raíz india, influyeron en la narrativa didáctica medieval europea."],
[45, "¿Qué poeta del siglo XV escribió el «Laberinto de Fortuna»?", "Juan de Mena", "Jorge Manrique", "El marqués de Santillana", "Fernando de Rojas", "Juan de Mena, poeta culto de la corte de Juan II, compone un poema alegórico en coplas de arte mayor."],
[45, "Las «Serranillas», poemas sobre encuentros con pastoras en la sierra, son de…", "Íñigo López de Mendoza, marqués de Santillana", "Juan de Mena", "Jorge Manrique", "Garcilaso de la Vega", "El marqués de Santillana cultiva la serranilla y ensaya también el soneto a la manera italiana."],
[46, "¿Cómo muere Calisto en «La Celestina»?", "Cae de una escalera al bajar del huerto de Melibea", "Lo mata Sempronio en una pelea", "Se suicida con una espada", "Lo envenena Celestina", "La muerte accidental de Calisto precipita el final: Melibea, desesperada, se arroja desde la torre de su casa."],
[46, "La versión definitiva de «La Celestina» (Tragicomedia) consta de…", "21 actos", "3 actos", "5 actos", "12 actos", "La obra creció de 16 a 21 actos; su extensión y su forma dialogada hacen dudar entre teatro para leer y novela dialogada."],
[47, "Salicio y Nemoroso, pastores que lamentan sus amores, protagonizan las églogas de…", "Garcilaso de la Vega", "Fray Luis de León", "Jorge Manrique", "Lope de Vega", "En las églogas garcilasianas, el paisaje idealizado (locus amoenus) acoge el lamento amoroso de los pastores."],
[47, "¿Con qué poeta amigo introdujo Garcilaso las formas italianas en España?", "Juan Boscán", "Diego Hurtado de Mendoza", "Fernando de Herrera", "Gutierre de Cetina", "Boscán y Garcilaso renuevan la lírica castellana con el soneto, la octava real y el endecasílabo."],
[48, "«Las moradas» o «Castillo interior», obra cumbre de la mística en prosa, es de…", "Santa Teresa de Jesús", "San Juan de la Cruz", "Fray Luis de León", "Sor Juana Inés de la Cruz", "Santa Teresa describe el camino del alma hacia Dios como el recorrido por las moradas de un castillo interior."],
[48, "Fray Luis de León estuvo encarcelado por la Inquisición, entre otros motivos, por…", "Traducir el «Cantar de los cantares» al castellano", "Escribir comedias para el corral", "Defender a los moriscos", "Publicar sin licencia el Quijote", "Traducir la Biblia a lengua vulgar estaba prohibido; Fray Luis pasó casi cinco años preso antes de ser absuelto."],
[49, "El primer amo al que sirve Lázaro de Tormes es…", "Un ciego, del que aprende a sobrevivir con astucia", "Un clérigo de Maqueda", "Un escudero arruinado", "Un fraile de la Merced", "El ciego es el primer «maestro» de Lázaro: el golpe contra el toro de piedra despierta su ingenio."],
[49, "La novela que consolida el género picaresco a finales del siglo XVI es «Guzmán de Alfarache», de…", "Mateo Alemán", "Vicente Espinel", "Francisco de Quevedo", "Miguel de Cervantes", "El Guzmán (1599) retoma el modelo del Lazarillo y lo carga de digresiones morales: es el gran éxito editorial de su época."],
[50, "Sancho Panza llega a ser gobernador de…", "La ínsula Barataria, en una burla de los duques", "La Mancha entera", "La ciudad de Toledo", "Una isla del Mediterráneo", "Los duques fingen darle un gobierno a Sancho, que sorprende a todos con su buen juicio antes de renunciar."],
[50, "En el capítulo VIII de la primera parte, don Quijote ataca…", "Unos molinos de viento que toma por gigantes", "Un rebaño de ovejas que cree un ejército", "Una venta que confunde con un castillo", "Unos cueros de vino que cree enemigos", "«Son gigantes» frente a «son molinos»: el choque entre la imaginación de don Quijote y la realidad de Sancho define la novela."],
[51, "«Fábula de Polifemo y Galatea», poema mitológico en octavas reales, es de…", "Luis de Góngora", "Francisco de Quevedo", "Lope de Vega", "Calderón de la Barca", "Góngora recrea el mito ovidiano con su estilo culterano: metáforas audaces, hipérbaton y sensorialidad."],
[51, "El soneto de Quevedo que termina «polvo serán, mas polvo enamorado» trata de…", "El amor que perdura más allá de la muerte", "La vanidad de la riqueza", "La decadencia de España", "La burla de un rival literario", "«Cerrar podrá mis ojos la postrera» es el gran soneto del amor constante más allá de la muerte, tema barroco del desengaño."],
[52, "En «Fuenteovejuna», de Lope de Vega, el pueblo se rebela contra…", "El comendador, que abusa de su poder y de las mujeres del lugar", "El rey Fernando el Católico", "Un capitán moro invasor", "El alcalde del pueblo", "Todo el pueblo asume la muerte del comendador: «Fuenteovejuna lo hizo», respuesta colectiva que impide castigar a nadie."],
[52, "El gracioso de la comedia nueva de Lope es…", "El personaje cómico, confidente y contrapunto del galán", "El protagonista noble de la obra", "El autor de los versos cómicos", "Un músico que toca entre actos", "El gracioso aporta humor y sentido común frente al idealismo del galán, y suele enamorarse de la criada."],
[53, "«El alcalde de Zalamea», de Calderón, defiende el honor de…", "Pedro Crespo, un villano rico cuya hija es deshonrada por un capitán", "Un noble arruinado", "El propio rey Felipe II", "Un soldado veterano de Flandes", "Calderón plantea que el honor no depende del linaje: el villano Pedro Crespo hace justicia contra el capitán."],
[53, "«Don Gil de las calzas verdes», comedia de enredo con una mujer disfrazada de hombre, es de…", "Tirso de Molina", "Calderón de la Barca", "Lope de Vega", "Juan Ruiz de Alarcón", "Doña Juana se disfraza de don Gil para recuperar a su prometido: el enredo y el disfraz son marcas de Tirso."],
[54, "Hamlet, príncipe de Dinamarca, duda entre vengar o no la muerte de su padre en la tragedia de…", "William Shakespeare", "Christopher Marlowe", "Ben Jonson", "John Webster", "La duda de Hamlet («ser o no ser») convierte la tragedia de venganza en una reflexión sobre la conciencia."],
[54, "«Fedra», tragedia clásica francesa sobre una pasión prohibida, es obra de…", "Jean Racine", "Molière", "Pierre Corneille", "Voltaire", "Racine lleva la tragedia clásica a su perfección: unidad, contención y análisis psicológico de la pasión."],
[55, "Las fábulas morales en verso de «La zorra y las uvas» son de…", "Félix María de Samaniego", "Tomás de Iriarte", "Leandro Fernández de Moratín", "Gaspar Melchor de Jovellanos", "Samaniego e Iriarte cultivan la fábula ilustrada: relatos breves de animales con enseñanza moral."],
[55, "El «Informe sobre la ley agraria», texto clave del pensamiento ilustrado español, es de…", "Gaspar Melchor de Jovellanos", "Benito Jerónimo Feijoo", "José Cadalso", "Leandro Fernández de Moratín", "Jovellanos propone reformas económicas y educativas: es la gran figura de la Ilustración española."],
[56, "«Del sentimiento trágico de la vida», ensayo sobre la fe y la razón, es de…", "Miguel de Unamuno", "José Ortega y Gasset", "Azorín", "Pío Baroja", "Unamuno convierte el ensayo en lucha personal: el deseo de inmortalidad frente a la razón que lo niega."],
[56, "«La rebelión de las masas» (1930), ensayo de enorme difusión europea, es de…", "José Ortega y Gasset", "Miguel de Unamuno", "Eugenio d'Ors", "Gregorio Marañón", "Ortega analiza al «hombre-masa» y defiende la cultura y la minoría selecta frente a la vulgaridad dominante."],
[57, "«El estudiante de Salamanca», poema narrativo romántico de ambiente nocturno y sobrenatural, es de…", "José de Espronceda", "Gustavo Adolfo Bécquer", "José Zorrilla", "Rosalía de Castro", "Don Félix de Montemar, seductor y descreído, persigue a una dama misteriosa que resulta ser la muerte."],
[57, "«En las orillas del Sar», poemario en castellano de tono intimista y dolorido, es de…", "Rosalía de Castro", "Carolina Coronado", "Gertrudis Gómez de Avellaneda", "Emilia Pardo Bazán", "Rosalía canta en gallego y en castellano la tierra, la emigración y el dolor: es la gran voz poética del siglo XIX."],
[58, "«La Regenta» es obra de Leopoldo Alas, que firmaba con el seudónimo de…", "Clarín", "Fígaro", "Azorín", "El Solitario", "Clarín, crítico temido y novelista, retrata en Vetusta la hipocresía de la sociedad provinciana."],
[58, "El naturalismo francés, que explica la conducta por la herencia y el medio, tiene su máximo representante en…", "Émile Zola", "Gustave Flaubert", "Honoré de Balzac", "Stendhal", "Zola aplica a la novela el método experimental: sus personajes están determinados por la herencia y el ambiente."],
[59, "Benina, la criada mendiga de «Misericordia», es una creación de…", "Benito Pérez Galdós", "Leopoldo Alas, Clarín", "Emilia Pardo Bazán", "Juan Valera", "En «Misericordia» Galdós retrata la pobreza madrileña y la caridad verdadera de Benina frente a la falsa piedad."],
[59, "En «Doña Perfecta», Galdós enfrenta en la ciudad de Orbajosa…", "El liberalismo de Pepe Rey con el tradicionalismo intolerante", "Dos familias por una herencia", "La ciudad con el campo", "España con Francia", "La novela, de tesis, denuncia el fanatismo y la intolerancia que ahogan al joven ingeniero Pepe Rey."],
[60, "El cisne es el símbolo más característico de la poesía…", "Modernista, como en los versos de Rubén Darío", "Romántica", "Barroca", "De la generación del 27", "El cisne modernista representa la belleza, la pureza y el exotismo que Darío opone a la vulgaridad burguesa."],
[60, "¿Qué escritor dio nombre a la «generación del 98» en unos artículos de 1913?", "Azorín", "Miguel de Unamuno", "Pío Baroja", "Ramón María del Valle-Inclán", "Azorín (José Martínez Ruiz) bautiza al grupo que reacciona ante la crisis de España tras perder Cuba y Filipinas."],
[61, "«Soledades» (1903), primer libro de Antonio Machado, es de tono…", "Modernista e intimista, centrado en el paso del tiempo", "Épico y patriótico", "Satírico y burlesco", "Religioso y místico", "El Machado joven canta la melancolía, los sueños y el tiempo; después vendrá la mirada a Castilla de «Campos de Castilla»."],
[61, "El «Diario de un poeta recién casado», de Juan Ramón Jiménez, destaca por…", "Introducir el verso libre y una poesía depurada en España", "Usar solo sonetos clásicos", "Ser una novela histórica", "Estar escrito en gallego", "El Diario (1917) abre la poesía española a la modernidad: verso libre, imagen y desnudez expresiva."],
[62, "El futurismo, que exalta la velocidad, la máquina y la ciudad moderna, fue fundado por…", "Filippo Tommaso Marinetti, con su manifiesto de 1909", "André Breton", "Tristan Tzara", "Guillaume Apollinaire", "Marinetti publica el manifiesto futurista en París: la belleza nueva es la del automóvil y la industria."],
[62, "El dadaísmo, movimiento de protesta contra la lógica y la guerra, se caracteriza por…", "El azar, el absurdo y la negación del arte tradicional", "La exaltación de la máquina", "El regreso a las formas clásicas", "La poesía pura y desnuda", "Tristan Tzara y los dadaístas responden al horror de la Primera Guerra Mundial con el sinsentido y la provocación."],
[63, "¿Qué poeta del grupo del 27 recibió el Premio Nobel de Literatura en 1977?", "Vicente Aleixandre", "Rafael Alberti", "Jorge Guillén", "Pedro Salinas", "Aleixandre, maestro de las generaciones de posguerra, recibe el Nobel como reconocimiento a la poesía española."],
[63, "«La realidad y el deseo» es el título que agrupa la obra poética de…", "Luis Cernuda", "Federico García Lorca", "Rafael Alberti", "Gerardo Diego", "Cernuda resume en ese título su conflicto central: el deseo del poeta frente a una realidad que lo frustra."],
[64, "«Tirano Banderas», novela sobre un dictador hispanoamericano, es de…", "Ramón María del Valle-Inclán", "Miguel de Unamuno", "Pío Baroja", "Azorín", "Valle-Inclán crea en Santos Banderas el modelo del tirano y ensaya una lengua literaria de raíz americana."],
[64, "La greguería, creada por Ramón Gómez de la Serna, se define como…", "Humor más metáfora: una imagen breve e ingeniosa de la realidad", "Un poema extenso en verso libre", "Una novela corta de aventuras", "Un artículo de opinión política", "«El arco iris es la bufanda del cielo»: la greguería condensa en una frase la mirada vanguardista de Ramón."],
[65, "«Bodas de sangre», tragedia rural de amor y muerte, es obra de…", "Federico García Lorca", "Jacinto Benavente", "Ramón María del Valle-Inclán", "Alejandro Casona", "Lorca lleva a escena la pasión prohibida en la Andalucía rural: la Novia huye con Leonardo el día de su boda."],
[65, "«Los intereses creados», comedia de Jacinto Benavente, se inspira en…", "La comedia del arte italiana y sus personajes tipo", "El teatro griego clásico", "La novela picaresca", "El drama romántico", "Crispín y Leandro, pícaros a la manera de la commedia dell'arte, triunfan creando intereses a su alrededor."],
[66, "«Cinco horas con Mario», monólogo de Carmen ante el cadáver de su marido, es de…", "Miguel Delibes", "Camilo José Cela", "Carmen Laforet", "Ana María Matute", "Delibes retrata a través del monólogo de Carmen la España de posguerra, sus prejuicios y su incomunicación."],
[66, "«Primera memoria», novela sobre la adolescencia en Mallorca durante la Guerra Civil, es de…", "Ana María Matute", "Carmen Laforet", "Elena Quiroga", "Dolores Medio", "Matute cuenta el paso de la infancia a la edad adulta marcado por la violencia y la pérdida de la inocencia."],
[67, "«Pedro Páramo», novela en la que Juan Preciado busca a su padre en un pueblo de muertos, es de…", "Juan Rulfo", "Gabriel García Márquez", "Julio Cortázar", "Carlos Fuentes", "Comala, el pueblo de Rulfo, está habitado por voces de muertos: es una cima de la narrativa hispanoamericana."],
[67, "Los laberintos, espejos y bibliotecas infinitas son motivos centrales de los cuentos de…", "Jorge Luis Borges", "Juan Rulfo", "Alejo Carpentier", "Miguel Ángel Asturias", "En «Ficciones» Borges convierte la literatura en un juego de ideas sobre el tiempo, el infinito y la identidad."],
[68, "La poesía de la experiencia, de tono conversacional y autobiográfico, tiene en Jaime Gil de Biedma…", "A uno de sus máximos representantes, de la generación de los 50", "A un poeta modernista", "A un miembro del grupo del 27", "A un poeta social de los años 40", "Gil de Biedma y los poetas de los 50 abandonan el tono épico por una poesía íntima, irónica y de experiencia."],
[68, "«Cuaderno de Nueva York» (1998), poemario tardío y muy celebrado, es de…", "José Hierro", "Blas de Otero", "Gabriel Celaya", "Dámaso Alonso", "Hierro, poeta de la posguerra, cierra su obra con la mirada asombrada sobre Nueva York y la memoria."],
[69, "«Residencia en la tierra», poemario de tono oscuro y cercano al surrealismo, es de…", "Pablo Neruda", "César Vallejo", "Gabriela Mistral", "Nicolás Guillén", "Antes del Neruda amoroso y político, el de «Residencia en la tierra» escribe una poesía densa y visionaria."],
[69, "¿Qué poeta mexicano, autor de «Piedra de sol», recibió el Nobel de Literatura en 1990?", "Octavio Paz", "José Emilio Pacheco", "Jaime Sabines", "Alfonso Reyes", "Paz une poesía y ensayo: reflexiona sobre México, el amor y el lenguaje en una obra de alcance universal."],
[70, "«El tragaluz», de Antonio Buero Vallejo, usa el «efecto de inmersión» para…", "Hacer que el público comparta la percepción de un personaje", "Representar la obra sin decorado", "Mezclar actores con marionetas", "Romper la cuarta pared con canciones", "Buero hace que veamos y oigamos como el personaje: el espectador se sumerge en su experiencia."],
[70, "«La camisa», de Lauro Olmo, retrata en el teatro de posguerra…", "La emigración y la pobreza de una familia obrera", "La vida de la aristocracia madrileña", "Un crimen en un pueblo andaluz", "La corte de Felipe II", "Juan necesita una camisa blanca para buscar trabajo: Olmo denuncia la miseria y la emigración de los años 60."],
[71, "Un refrán es…", "Un enunciado breve y sentencioso de tradición oral que encierra una enseñanza", "Un poema narrativo extenso", "Una adivinanza en verso", "Un cuento de autor conocido", "«A quien madruga, Dios le ayuda»: el refranero guarda la sabiduría popular en frases hechas que se transmiten oralmente."],
[71, "El romancero nuevo, de los siglos XVI y XVII, se diferencia del viejo en que…", "Sus autores son cultos y conocidos, como Lope o Góngora, que imitan la tradición", "Se transmite solo de forma oral", "Está escrito en latín", "No usa la rima asonante", "Los poetas cultos recrean el romance tradicional con autor conocido; el romancero viejo es anónimo y oral."],
[72, "Ramon Llull, autor de «Blanquerna», es una figura fundamental de la literatura…", "Catalana medieval", "Gallega del Rexurdimento", "Vasca del siglo XX", "Castellana del Siglo de Oro", "Llull escribe en catalán filosofía y novela en el siglo XIII: es uno de los creadores de la prosa literaria catalana."],
[72, "«La plaça del Diamant», novela sobre una mujer en la Barcelona de la Guerra Civil y la posguerra, es de…", "Mercè Rodoreda", "Montserrat Roig", "Carme Riera", "Maria Aurèlia Capmany", "La Colometa de Rodoreda es un símbolo de la resistencia silenciosa; la novela es un clásico de la literatura catalana."]
];
/* Convierte una fila compacta en pregunta: la respuesta correcta se
   inserta en la posición `pos` (0-3) y los distractores ocupan el
   resto en su orden. */
function rowToQuestion(id, category, row, pos, extra) {
  var options = row.slice(2, 5);
  options.splice(pos, 0, row[1]);
  var q = { id: id, category: category, q: row[0], options: options, answer: pos };
  if (extra) { for (var k in extra) q[k] = extra[k]; }
  return q;
}

(function buildBanks() {
  var prefixes = { "Historia": "h", "Ciencia": "c", "Geografía": "g", "Arte": "a",
    "Deportes": "d", "Música": "m", "Literatura": "l", "Cine": "ci",
    "Naturaleza": "n", "Tecnología": "t", "Gastronomía": "ga", "España": "e" };
  CATEGORIES.forEach(function (cat) {
    var rows = GENERAL_EXTRA[cat] || [];
    var existing = QUESTIONS.filter(function (q) { return q.category === cat; }).length;
    rows.forEach(function (row, i) {
      QUESTIONS.push(rowToQuestion(prefixes[cat] + (existing + i + 1), cat, row, (i + cat.length) % 4));
    });
  });
})();


/* Tema 1 completo (test.114): 80 test + 20 desarrollo corto generados
   con introducción y conclusión rotuladas en el resumen de
   4 páginas con referencias bibliográficas (patrón definitivo
   para los demás temas: 80 test + 20 desarrollo, corrección en
   la app, resumen de 4 páginas con introducción, conclusión y
   referencias, audio completo y elección de voz; si un tema no
   trae esos apartados, se redactan desde su propio temario).
   desde el temario propio de Josemi para validar nivel y formato.
   Las de test entran en el banco de oposiciones (tema 1, con repaso
   espaciado); las de desarrollo se estudian en su tarjeta con
   respuesta modelo y puntos clave. */
var PILOT_TEMA1_TEST = [{"id": "op1p-01", "apartado": "A", "q": "Según la definición de Sapir recogida en el tema, el lenguaje es…", "options": ["Un instinto animal para expresar emociones sin aprendizaje.", "Un método puramente humano y no instintivo para comunicar ideas, emociones y deseos mediante símbolos producidos voluntariamente.", "Todo medio, natural o artificial, capaz de transmitir cualquier señal.", "La suma de palabras y frases con que un hombre expresa sus pensamientos."], "answer": 1, "explanation": "Sapir subraya tres rasgos: es humano, no instintivo y usa símbolos producidos voluntariamente. La opción d) corresponde en el tema a Whitney."}, {"id": "op1p-02", "apartado": "A", "q": "¿Qué contraste establece el tema entre el lenguaje animal y el humano?", "options": ["El animal es creativo y el humano solo reactivo.", "Ambos se aprenden del mismo modo y tienen la misma función creativa.", "El animal es innato e instintivo, está ligado al contexto y carece de función creativa; el humano se aprende, admite el desplazamiento y sirve también como órgano de pensamiento.", "El humano es práctico y siempre tiene una finalidad inmediata; el animal, en cambio, piensa con el lenguaje."], "answer": 2, "explanation": "El tema opone reacción automática y ligazón al contexto, en el animal, a aprendizaje, desplazamiento, creatividad y uso como órgano de pensamiento, en el humano. Chomsky habla del «aspecto creador del uso del lenguaje corriente», ilimitado y sin precisar estímulo."}, {"id": "op1p-03", "apartado": "A.1", "q": "En la definición de J. Dubois (Diccionario de Lingüística, 1979), el lenguaje es…", "options": ["La capacidad específica de la especie humana para comunicarse por medio de un sistema de signos vocales, con función simbólica y centros nerviosos genéticamente especializados.", "Una emanación del espíritu de una nación y de su forma interior.", "La reducción de las incertidumbres en el proceso comunicativo.", "El conocimiento individual de las reglas gramaticales del sistema."], "answer": 0, "explanation": "Dubois une capacidad humana, signos vocales o lengua, técnica corporal compleja, función simbólica y base nerviosa especializada. La opción b) es de Humboldt y la d) remite a la competencia de Chomsky."}, {"id": "op1p-04", "apartado": "A.1", "q": "¿Por qué no debe confundirse la comunicación con la estimulación, según el tema?", "options": ["Porque en la estimulación no interviene ningún código.", "Porque la estimulación es de sentido único y sin reciprocidad: quien contempla un cuadro o escucha una canción no puede dialogar por el mismo canal.", "Porque la estimulación exige siempre dos individuos con el mismo código.", "Porque la comunicación carece de intención y la estimulación no."], "answer": 1, "explanation": "La falta de intención define la transmisión; la estimulación, en cambio, es unidireccional y no recíproca. La comunicación requiere, como mínimo, dos individuos y un código compartido."}, {"id": "op1p-05", "apartado": "A.1", "q": "El ejemplo de Berlo de la letra «q» seguida siempre de «u» ilustra la información entendida como…", "options": ["Transmisión sin intención comunicativa.", "Intercambio recíproco entre emisor y receptor.", "Función poética del mensaje.", "Reducción de las incertidumbres: al ver la «q» podemos prever con certeza que seguirá una «u»."], "answer": 3, "explanation": "Para Berlo (El proceso de comunicación, 1976), la acepción más usual de información es la reducción de incertidumbres; el ejemplo muestra una previsión sin incertidumbre."}, {"id": "op1p-06", "apartado": "A.2", "q": "La arbitrariedad del lenguaje humano significa que…", "options": ["No existe motivación entre significante y significado; si hay relación motivada entre señal-signo y referente, hablamos de iconicidad.", "Cada señal se refiere a cosas lejanas en el tiempo o en el espacio.", "Las señales son claramente separables en elementos distintos.", "Los elementos del sistema tienen denotaciones asociadas a cosas y situaciones."], "answer": 0, "explanation": "Arbitrariedad es ausencia de motivación entre los elementos del signo. Las demás opciones definen, respectivamente, desplazamiento, discretidad y semanticidad."}, {"id": "op1p-07", "apartado": "A.2", "q": "La dualidad o doble articulación de Martinet consiste en que…", "options": ["Emisor y receptor pueden intercambiar sus papeles.", "La señal sonora se expande en todas direcciones y el receptor localiza al emisor.", "En un primer nivel están los monemas, unidades mínimas con significación, y en un segundo los fonemas, con forma fónica y carácter distintivo pero sin significado.", "El sistema permite referirse a sí mismo mediante enunciados sobre la lengua."], "answer": 2, "explanation": "Los monemas comprenden lexemas, de significado léxico, y morfemas, de significado gramatical. Los fonemas distinguen, pero no significan. La opción d) define la reflexividad."}, {"id": "op1p-08", "apartado": "A.2", "q": "¿Cómo distingue el tema productividad y creatividad?", "options": ["Son sinónimos exactos y pueden usarse indistintamente.", "La productividad es posible gracias al sistema de reglas y a su aplicación recursiva; la creatividad permite reaccionar sin mecanización, y su rasgo —emitir mensajes novedosos— está dentro de la productividad sin confundirse con ella.", "La creatividad es la aplicación recursiva de reglas y la productividad, la reacción no mecanizada.", "La productividad es propia de los animales y la creatividad, solo humana."], "answer": 1, "explanation": "El tema pide no confundirlas: reglas y recursividad explican la productividad; la creatividad es la reacción del hablante no movida por mecanización."}, {"id": "op1p-09", "apartado": "A.2", "q": "Un hablante se refiere a un hecho ocurrido hace años en otro país. ¿Qué propiedad del lenguaje humano está ejerciendo?", "options": ["Evanescencia.", "Especialización.", "Desplazamiento.", "Retroalimentación total."], "answer": 2, "explanation": "Hay desplazamiento cuando las señales pueden referirse a cosas lejanas en el tiempo y/o en el espacio, frente a la ligazón al contexto del lenguaje animal."}, {"id": "op1p-10", "apartado": "A.2", "q": "La reflexividad, última de las quince propiedades enumeradas, permite…", "options": ["Falsear la realidad del mundo a través del lenguaje.", "Que el sistema se refiera a sí mismo: hacer enunciados que tengan a la lengua como objeto, función metalingüística señalada por Jakobson.", "Transmitir la lengua de generación en generación como parte de una cultura.", "Que las señales sonoras se desvanezcan rápidamente."], "answer": 1, "explanation": "La opción a) define la prevaricación, la c) la transmisión cultural y la d) la evanescencia o fading rápido."}, {"id": "op1p-11", "apartado": "A.2", "q": "Según Hochkett, citado en el tema, las convenciones de un sistema de comunicación pueden establecerse en un organismo por dos mecanismos:", "options": ["El genético y la tradición.", "El vocal-auditivo y el químico.", "La semanticidad y la discretidad.", "La especialización y la evanescencia."], "answer": 0, "explanation": "Así se explica la transmisión cultural: la lengua, propia de una forma de vida social, pasa de generación en generación como parte de una cultura."}, {"id": "op1p-12", "apartado": "A.3", "q": "Las tres funciones básicas del lenguaje según K. Bühler son…", "options": ["Fática, metalingüística y poética.", "Expresiva, apelativa y representativa.", "Expresiva, fática y poética.", "Apelativa, representativa y metalingüística."], "answer": 1, "explanation": "Bühler (Teoría del lenguaje) propone expresiva, apelativa y representativa. Jakobson añadió las tres complementarias: fática, metalingüística y poética. Casi nunca se dan aisladas."}, {"id": "op1p-13", "apartado": "A.3", "q": "El imperativo y el vocativo son las manifestaciones lingüísticas más típicas de la función…", "options": ["Expresiva.", "Representativa.", "Apelativa.", "Fática."], "answer": 2, "explanation": "En la función apelativa el hombre busca un interlocutor, mientras que el animal busca una respuesta. La expresiva se manifiesta en interjecciones y exclamativas; la representativa, en frases enunciativas y objetivas."}, {"id": "op1p-14", "apartado": "A.3", "q": "Expresiones como «bien», «en fin», «claro» o el «oiga-diga» telefónico ejemplifican la función…", "options": ["Poética.", "Metalingüística.", "Representativa.", "Fática, que facilita iniciar la comunicación y no interrumpir el circuito de habla."], "answer": 3, "explanation": "Son palabras «expletivas», no necesarias gramaticalmente y vacías de contenido, que mantienen abierto el canal. La metalingüística aparece, por ejemplo, en los diccionarios."}, {"id": "op1p-15", "apartado": "A.3", "q": "Para Samuel R. Levin, definen el lenguaje poético…", "options": ["Los couplings o emparejamientos y la matriz convencional, es decir, las estructuras métricas.", "El imperativo y el vocativo.", "Las palabras expletivas y el circuito de habla.", "La reducción de las incertidumbres."], "answer": 0, "explanation": "Levin (Estructuras lingüísticas en la poesía, 1976) señala couplings y matriz convencional. La función poética potencia el mensaje mediante la motivación entre contenido y expresión, en una especie de juego estético."}, {"id": "op1p-16", "apartado": "A.4", "q": "Saussure definió en su Curso de Lingüística General (1916) la semiología como…", "options": ["La ciencia que estudia solo los signos constituidos por sonidos.", "La ciencia que estudia la vida de los signos en el seno de la vida social.", "La ciencia de las funciones del lenguaje.", "El estudio de las señales olfativas y la comunicación táctil."], "answer": 1, "explanation": "Con esa definición Saussure inició el camino de una macrociencia de la comunicación, llamada semiótica en América. El estudio del lenguaje articulado corresponde, en sentido estricto, a la lingüística."}, {"id": "op1p-17", "apartado": "A.4", "q": "Según Coseriu, la relación entre semiología y lingüística es que…", "options": ["La lingüística es la ciencia general y la semiología, una de sus ramas.", "Son ciencias sin ninguna relación entre sí.", "La semiología es la ciencia general de los signos o de todos los lenguajes simbólicos, y la lingüística es solo una parte de ella.", "La semiología estudia únicamente las lenguas naturales."], "answer": 2, "explanation": "Eco enumera junto a la lingüística otras ramas: zoosemiótica, señales olfativas, comunicación táctil, paralenguaje, códigos musicales, comunicaciones visuales, códigos estéticos o retórica, entre otras."}, {"id": "op1p-18", "apartado": "A.5", "q": "En el cuadro de planos, niveles y unidades del tema, el plano de la expresión se organiza así:", "options": ["Forma: fonemas, estudiados por la Fonología; sustancia: sonidos, estudiados por la Fonética.", "Forma: sonidos, estudiados por la Fonética; sustancia: fonemas, estudiados por la Fonología.", "Forma: morfemas; sustancia: semas.", "Forma: sintagmas; sustancia: fonemas."], "answer": 0, "explanation": "En la expresión, la forma corresponde a los fonemas y la sustancia a los sonidos. Morfemas, sintagmas y semas pertenecen al plano del contenido."}, {"id": "op1p-19", "apartado": "A.5", "q": "En el plano del contenido, las unidades y ciencias del cuadro son…", "options": ["Fonemas y Fonología; sonidos y Fonética.", "Morfemas, de la Morfología, y sintagmas, de la Sintaxis, en la forma; semas, de la Semántica, en la sustancia.", "Lexemas y fonemas, ambos de la Morfología.", "Semas en la forma y morfemas en la sustancia."], "answer": 1, "explanation": "El contenido se divide en forma —morfemas y sintagmas— y sustancia —semas—, con Morfología, Sintaxis y Semántica como ciencias respectivas."}, {"id": "op1p-20", "apartado": "B", "q": "¿Qué decidió DARPA en 1983, según el apartado sobre Internet?", "options": ["Crear el correo electrónico con el símbolo arroba.", "Sustituir ARPANET por tablones de anuncios.", "Que todas las pequeñas redes que quisieran conectarse a ARPANET utilizaran un mismo protocolo de comunicaciones, el TCP/IP.", "Que los documentos web se escribieran en HTML."], "answer": 2, "explanation": "El TCP/IP es el conjunto de reglas que indican a los ordenadores cómo iniciar la transferencia de datos, dónde enviarlos o cómo mostrar la información en pantalla."}, {"id": "op1p-21", "apartado": "B", "q": "En la World Wide Web descrita en el tema, HTTP y HTML son, respectivamente…", "options": ["El navegador y el servidor.", "El protocolo que permite enviar y recibir información con estructura de páginas web, y el lenguaje de etiquetas de hipertexto en que están escritos los documentos.", "El índice de búsqueda y el buscador.", "La dirección del usuario y la dirección IP del servidor."], "answer": 1, "explanation": "Tim Berners-Lee, científico del CERN, organizó la información como páginas de un libro. El servidor atiende los mensajes de los programas clientes y el navegador traduce las etiquetas HTML."}, {"id": "op1p-22", "apartado": "C.1", "q": "Para Chomsky, la competencia lingüística del hablante-oyente es…", "options": ["El uso real de la lengua en situaciones concretas.", "El producto cultural creado por la sociedad para comunicarse.", "El conocimiento de las reglas gramaticales del sistema —fónicas, morfosintácticas y léxico-semánticas— que permiten construir oraciones adecuadas.", "La capacidad de adecuar el comportamiento a cada situación comunicativa."], "answer": 2, "explanation": "La opción a) define la actuación, aplicación concreta de la competencia. La d) corresponde a la competencia comunicativa."}, {"id": "op1p-23", "apartado": "C.1", "q": "¿En qué se diferencia la competencia de Chomsky de la lengua de Saussure?", "options": ["La competencia es social y estática; la lengua, individual y creadora.", "La competencia es individual y expresa el uso creador del lenguaje; la lengua saussureana es social, no está completa en ningún individuo, es estática y se concibe como producto cultural, no como propiedad innata de la mente.", "No hay ninguna diferencia: son el mismo concepto con distinto nombre.", "La lengua es una propiedad biológica innata y la competencia, un producto social."], "answer": 1, "explanation": "Caravedo resume la propuesta chomskyana como una doble idealización: del conocimiento —hablante-oyente perfecto y comunidad homogénea— y de su manifestación —aplicación óptima, sin limitaciones de memoria, atención o errores—."}, {"id": "op1p-24", "apartado": "C.2", "q": "Dell Hymes introdujo el término competencia comunicativa para referirse a…", "options": ["El conocimiento de las reglas gramaticales del sistema.", "El dominio de los gestos, el cuerpo y las distancias.", "El conjunto de saberes universales y particulares de una persona.", "El conocimiento y la capacidad de utilizar todos los sistemas semióticos a disposición como miembro de una comunidad, adecuando el comportamiento lingüístico y extralingüístico a la situación comunicativa."], "answer": 3, "explanation": "No basta saber construir oraciones adecuadas: hay que saber usar la lengua y los demás sistemas semióticos según la situación. Las opciones b) y c) definen las competencias paralingüística y enciclopédica."}, {"id": "op1p-25", "apartado": "C.3", "q": "Un hablante que valora la belleza de un mensaje cotidiano o de una manifestación artística del lenguaje está ejerciendo su competencia…", "options": ["Paralingüística.", "Enciclopédica.", "Estética.", "Lingüística."], "answer": 2, "explanation": "La paralingüística domina los elementos no verbales —cuerpo, gestos, distancias— y la enciclopédica reúne los saberes y el discernimiento sobre cuándo usarlos. La estética valora la belleza de los mensajes."}, {"id": "op1p-26", "apartado": "A", "q": "En la tradición filosófica recogida al inicio del tema, el lenguaje se ha denominado tradicionalmente…", "options": ["Solo el sistema de signos vocales articulados propio de una comunidad de hablantes que comparte una misma lengua.", "La capacidad innata de construir oraciones gramaticalmente adecuadas.", "Todo medio para expresar las ideas: también la mímica, las lágrimas o la pintura.", "El conjunto de reglas fónicas, morfosintácticas y léxico-semánticas de una lengua."], "answer": 2, "explanation": "Ese uso amplio explica el frecuente empleo sinonímico de lenguaje y comunicación; Sapir restringe después el concepto a lo humano, no instintivo y voluntario."}, {"id": "op1p-27", "apartado": "A", "q": "Frente a esa acepción amplia, la definición de Sapir restringe el lenguaje porque exige que los símbolos sean…", "options": ["Producidos voluntariamente por un método puramente humano y no instintivo.", "Innatos y producidos por reacciones automáticas ante un estímulo.", "Motivados naturalmente por el referente al que remiten.", "Compartidos por cualquier especie capaz de emitir señales."], "answer": 0, "explanation": "La voluntariedad y el carácter no instintivo separan el lenguaje humano de la señalización animal automática."}, {"id": "op1p-28", "apartado": "A", "q": "Según la cita de Chomsky en La lingüística cartesiana (1972), la capacidad específica del hombre es un tipo único de organización intelectual que…", "options": ["Se explica por la inteligencia general y por órganos exteriores especializados.", "Comparten los animales con comunicación compleja, aunque en menor grado.", "Depende del estímulo presente y se agota en la finalidad práctica inmediata.", "No puede atribuirse a órganos exteriores ni relacionarse con la inteligencia general."], "answer": 3, "explanation": "Esa organización se manifiesta en el aspecto creador del uso del lenguaje corriente, ilimitado en su alcance y sin precisar estímulo."}, {"id": "op1p-29", "apartado": "A", "q": "Que el aspecto creador del uso del lenguaje corriente sea ilimitado en su alcance y no precise estímulo significa que el hablante…", "options": ["Solo reacciona automáticamente ante el estímulo presente en el contexto.", "Puede producir y comprender enunciados nuevos ante situaciones nuevas, sin que un estímulo los determine.", "Repite un repertorio cerrado de señales ligadas a una finalidad práctica.", "Necesita que el interlocutor comparta previamente cada mensaje concreto."], "answer": 1, "explanation": "Esa creatividad sin estímulo separa el uso humano del lenguaje de la reacción automática animal."}, {"id": "op1p-30", "apartado": "A", "q": "Una persona razona en silencio consigo misma, sin interlocutor y sin finalidad práctica inmediata. ¿Qué uso del lenguaje ilustra según el tema?", "options": ["Un lenguaje práctico, siempre ligado a una finalidad y al contexto.", "El lenguaje como órgano de pensamiento, propio del ser humano.", "Una reacción automática comparable a la comunicación animal.", "Una estimulación de sentido único y sin reciprocidad."], "answer": 1, "explanation": "Los lenguajes animales son prácticos y con finalidad; el humano puede emplearse también como órgano de pensamiento."}, {"id": "op1p-31", "apartado": "A.1", "q": "La definición de E. Martínez Celdrán (Bases para el estudio del lenguaje, 1995) es más fisiológica porque presenta el lenguaje como capacidad de comunicarse mediante signos…", "options": ["Vocales que ponen en juego una técnica corporal compleja, suponen una función simbólica y centros nerviosos genéticamente especializados.", "Que emanan del espíritu de una nación y expresan su forma interior.", "Formados por la suma de palabras y frases con que se expresan los pensamientos.", "Producidos por el aparato fonador y captados por el oído, mediador entre el exterior y el cerebro."], "answer": 3, "explanation": "Martínez Celdrán subraya aparato fonador, oído y cerebro; las demás opciones corresponden a Dubois, Humboldt y Whitney."}, {"id": "op1p-32", "apartado": "A.1", "q": "Para Humboldt (1767-1835), el lenguaje es una emanación específica del espíritu de una nación concreta, expresión de una «forma interior». ¿Qué consecuencia tuvo esa definición?", "options": ["Se dio más importancia al aspecto colectivo del lenguaje que al individual.", "Se redujo el lenguaje a la suma de palabras y frases de cada hombre.", "Se identificó el lenguaje con la competencia individual del hablante-oyente.", "Se excluyó toda concepción peculiar del mundo de la definición de lenguaje."], "answer": 0, "explanation": "La forma interior comporta una concepción peculiar del mundo y desplaza el acento hacia lo colectivo."}, {"id": "op1p-33", "apartado": "A.1", "q": "¿Quién define el lenguaje, acercándose ya al concepto de lengua, como la suma de las palabras y las frases por medio de las cuales cualquier hombre expresa sus pensamientos?", "options": ["Dubois.", "Martínez Celdrán.", "Whitney.", "Humboldt."], "answer": 2, "explanation": "El tema presenta a Whitney como más cercano al concepto de lengua que las definiciones anteriores."}, {"id": "op1p-34", "apartado": "A.1", "q": "Dos personas hablan la misma lengua, pero un ruido constante impide oír el mensaje. Según el esquema del proceso comunicativo, el fallo está en…", "options": ["El código, porque emisor y receptor no comparten la misma lengua.", "El referente, porque no existe aquello de lo que se habla.", "La información, porque no se reduce ninguna incertidumbre.", "El canal, que debe ser apto y sin ruidos que dificulten o imposibiliten la comunicación."], "answer": 3, "explanation": "Comparten código; lo que falla es el canal. Emisor y receptor deben poseer el mismo código y el canal debe ser apto."}, {"id": "op1p-35", "apartado": "A.1", "q": "Alguien capta un gesto involuntario de otra persona, sin que esta pretendiera comunicarse. El tema clasificaría ese hecho como…", "options": ["Comunicación plena, porque intervienen dos individuos y un código.", "Transmisión, porque implica carencia de intención de comunicación.", "Estimulación, porque el consumidor no puede dialogar por el mismo canal.", "Información, porque se reduce la incertidumbre del receptor."], "answer": 1, "explanation": "La ausencia de intención define la transmisión; la estimulación se define por la falta de reciprocidad."}, {"id": "op1p-36", "apartado": "A.2", "q": "La vía vocal-auditiva, primera propiedad enumerada, consiste en que las señales…", "options": ["Se expanden en todas direcciones como onda sonora y permiten al receptor localizar al emisor por su dirección.", "Se desvanecen rápidamente, a diferencia de las señales químicas.", "Son emisiones vocales producidas fisiológicamente y recibidas por vía auditiva.", "Son claramente separables en elementos distintos y diferenciados."], "answer": 2, "explanation": "Las demás opciones definen la transmisión irradiada, la evanescencia y la discretidad."}, {"id": "op1p-37", "apartado": "A.2", "q": "Que el receptor pueda localizar al emisor por la dirección de la onda en la audición es propio de…", "options": ["La transmisión irradiada y recepción dirigida: la señal sonora se expande en todas direcciones.", "La retroalimentación total, si no hay demora entre emisión y recepción.", "La intercambiabilidad, al poder adoptar ambos papeles los participantes.", "La especialización, al ser el sistema biológicamente irrelevante."], "answer": 0, "explanation": "Irradiación de la onda y localización del emisor definen esta segunda propiedad."}, {"id": "op1p-38", "apartado": "Introducción", "q": "Según la introducción del tema, ¿por qué este tema fundamenta el resto del temario y es una herramienta de aula para el futuro profesor de Lengua y Literatura?", "options": ["Porque sustituye al estudio de la gramática, la literatura y la didáctica, que ya no hacen falta.", "Porque antes de estudiar gramática, literatura o didáctica conviene saber qué es el lenguaje humano y cómo comunica, y enseñar a hablar, leer y escribir exige distinguir entre conocer un código y saber usarlo con adecuación.", "Porque se ocupa solo de la comunicación por Internet, hoy imprescindible en el aula.", "Porque define la competencia como conocimiento de reglas gramaticales, sin atender a la situación comunicativa."], "answer": 1, "explanation": "La introducción presenta el tema como fundamento: delimita qué es el lenguaje y cómo comunica, y esa distinción entre conocer un código y usarlo con adecuación es la que el profesor necesita en el aula."}, {"id": "op1p-39", "apartado": "A.2", "q": "¿Qué ejemplo usa el tema para mostrar un sistema sin intercambiabilidad?", "options": ["La orina como señal química que no se desvanece rápidamente.", "Las señales de sumisión que unen al grupo animal.", "El canto de los pájaros, que suelen hacer solo los machos, mientras la hembra es solo receptora.", "La demora entre emisión y recepción que perturba la comunicación."], "answer": 2, "explanation": "En el lenguaje humano los participantes pueden adoptar ambos papeles, emisor y receptor."}, {"id": "op1p-40", "apartado": "A.2", "q": "Según la formulación del tema, la retroalimentación total puede verse perturbada cuando…", "options": ["La señal sonora se expande en todas direcciones desde el emisor.", "Se produce una demora entre el momento de emisión y el de recepción.", "Los participantes intercambian los papeles de emisor y receptor.", "El sistema resulta biológicamente irrelevante para quien lo usa."], "answer": 1, "explanation": "La demora emisión–recepción puede originar una perturbación en la función comunicativa."}, {"id": "op1p-41", "apartado": "A.2", "q": "Hay especialización cuando el sistema de comunicación es biológicamente irrelevante, como en el lenguaje humano. ¿Qué contraste animal ofrece el tema?", "options": ["El canto de los pájaros lo realizan solo los machos de cada especie.", "Las señales químicas animales, como la orina, perduran en el tiempo.", "Los animales no pueden falsear la realidad mediante sus señales.", "Algunos sistemas animales no están especializados: sus señales unen al grupo o sirven a la sumisión y el apaciguamiento."], "answer": 3, "explanation": "Esas funciones biológicas de las señales animales muestran su falta de especialización."}, {"id": "op1p-42", "apartado": "A.2", "q": "La semanticidad se da cuando los elementos de un sistema de comunicación…", "options": ["Son claramente separables en elementos distintos percibidos como unidades diferenciadas.", "Pueden referirse a cosas lejanas en el tiempo y/o en el espacio.", "Tienen denotaciones, lazos asociativos con cosas y situaciones, y el funcionamiento del sistema reposa sobre tales lazos.", "Carecen de motivación entre significante y significado."], "answer": 2, "explanation": "Las demás opciones definen discretidad, desplazamiento y arbitrariedad."}, {"id": "op1p-43", "apartado": "A.2", "q": "Decimos que un sistema es discreto cuando…", "options": ["Sus elementos tienen denotaciones, lazos asociativos con cosas y situaciones sobre los que reposa el funcionamiento del sistema.", "Sus señales se desvanecen rápidamente tras ser emitidas.", "Sus convenciones se transmiten de generación en generación.", "Sus señales son separables en elementos distintos, perceptibles como unidades diferenciadas."], "answer": 3, "explanation": "Discretidad es separabilidad en unidades diferenciadas; no debe confundirse con semanticidad ni con evanescencia."}, {"id": "op1p-44", "apartado": "A.2", "q": "Mentir deliberadamente sobre un hecho mediante palabras es posible gracias a la propiedad llamada…", "options": ["Reflexividad: el sistema puede referirse a sí mismo con enunciados sobre la lengua.", "Prevaricación: a través del lenguaje, mediador entre el yo y el mundo, el individuo puede falsear la realidad.", "Arbitrariedad: no existe motivación entre significante y significado.", "Transmisión cultural: la lengua pasa de generación en generación."], "answer": 1, "explanation": "La prevaricación no la poseen los sistemas animales de comunicación."}, {"id": "op1p-45", "apartado": "A.3", "q": "En el apartado de las funciones, la palabra función debe entenderse como…", "options": ["Finalidad: cuando un emisor se comunica con el receptor, lo hace con un fin.", "Unidad mínima dotada de significación dentro del sistema.", "Capacidad de adecuar el comportamiento a la situación comunicativa.", "Reducción de las incertidumbres en el proceso comunicativo."], "answer": 0, "explanation": "Por eso casi nunca se dan aisladas: en un mensaje suelen aparecer varias e incluso confluir todas."}, {"id": "op1p-46", "apartado": "A.3", "q": "«¡Ay, qué alegría!» manifiesta ante todo la función expresiva porque…", "options": ["Busca un interlocutor, cuyas manifestaciones lingüísticas más típicas son el imperativo y el vocativo.", "Manifiesta el estado de ánimo del emisor, como las interjecciones y exclamativas.", "Transmite una información con frases enunciativas y objetivas.", "Mantiene abierto el circuito de habla con palabras expletivas."], "answer": 1, "explanation": "Interjecciones, exclamativas y procedimientos más complejos son manifestaciones de la función expresiva."}, {"id": "op1p-47", "apartado": "A.3", "q": "Una frase enunciativa, lógica y cargada de objetividad es el ejemplo más frecuente de la función…", "options": ["Representativa: el emisor transmite una información para que sea traducida por el receptor.", "Expresiva: manifiesta el estado de ánimo del emisor mediante interjecciones, frases exclamativas o procedimientos más complejos.", "Apelativa: busca un interlocutor con imperativo y vocativo.", "Poética: potencia el mensaje en una especie de juego estético."], "answer": 0, "explanation": "La representativa es una de las tres funciones básicas de Bühler."}, {"id": "op1p-48", "apartado": "A.3", "q": "¿Qué contraste formula el tema a propósito de la función apelativa?", "options": ["El hombre busca una respuesta; el animal, un interlocutor.", "El hombre manifiesta su estado de ánimo; el animal, información objetiva.", "El hombre mantiene el circuito de habla; el animal, el juego estético.", "El hombre busca un interlocutor; el animal, una respuesta."], "answer": 3, "explanation": "Imperativo y vocativo son las manifestaciones lingüísticas más típicas de esa búsqueda de interlocutor."}, {"id": "op1p-49", "apartado": "A.3", "q": "¿Qué matiz introduce el tema sobre la función fática y los animales?", "options": ["Es exclusiva de los animales en cualquiera de las dos interpretaciones.", "Es exclusiva del hombre tanto si se entiende como intención de mantener la comunicación como si se entiende como simple manifestación de un estar ahí.", "Como intención de mantener la comunicación sería exclusiva del hombre; como estar ahí, también es propia de los animales.", "Solo aparece en la conversación telefónica, con el «oiga-diga»."], "answer": 2, "explanation": "El matiz depende de si se entiende como intención comunicativa o como simple estar ahí."}, {"id": "op1p-50", "apartado": "A.3", "q": "Un diccionario define una palabra usando palabras del mismo sistema, mientras un poema potencia el mensaje por la motivación entre contenido y expresión. Las funciones predominantes son, respectivamente…", "options": ["Fática y representativa.", "Expresiva y apelativa.", "Poética y metalingüística.", "Metalingüística y poética."], "answer": 3, "explanation": "La metalingüística habla del lenguaje con el léxico del propio sistema; la poética es un juego estético sobre el mensaje."}, {"id": "op1p-51", "apartado": "Introducción", "q": "¿Qué estructura anuncia la introducción para el desarrollo del tema?", "options": ["Primero la competencia (C), después Internet (B) y al final la relación entre lenguaje y comunicación (A).", "Solo dos bloques: las funciones del lenguaje y las máximas de Grice.", "Primero la relación entre lenguaje y comunicación (A), después la comunicación a través de Internet (B) y por último la competencia (C), con la lingüística de Chomsky (C.1), la comunicativa de Hymes (C.2) y las demás competencias necesarias (C.3).", "Primero la semiología de Saussure y después, sin apartados intermedios, las competencias paralingüística, enciclopédica y estética."], "answer": 2, "explanation": "La introducción anuncia ese orden A, B y C: definiciones, propiedades, funciones, semiología y planos; Internet; y la competencia en sus apartados C.1, C.2 y C.3."}, {"id": "op1p-52", "apartado": "A.4", "q": "La lingüística, en sentido estricto, se ocupa solo del estudio de…", "options": ["El lenguaje articulado, cuyos signos son palabras constituidas por sonidos.", "Todos los lenguajes simbólicos y sistemas de signos que tienen vida en el seno de la vida social.", "Las señales olfativas, la comunicación táctil y los códigos musicales.", "La vida de los signos en el seno de la vida social en general."], "answer": 0, "explanation": "Por eso es solo una rama de la semiología, ciencia general de los signos según Coseriu."}, {"id": "op1p-53", "apartado": "A.4", "q": "¿Cuál de estas ramas cita Eco junto a la lingüística dentro de la semiología?", "options": ["La fonología, junto a la fonética y la morfología.", "La zoosemiótica, junto a señales olfativas, comunicación táctil, paralenguaje o códigos musicales.", "La competencia lingüística, junto a la actuación del hablante-oyente.", "La productividad, junto a la creatividad y la recursividad."], "answer": 1, "explanation": "Eco enumera además lenguas naturales, comunicaciones visuales, códigos estéticos y retórica."}, {"id": "op1p-54", "apartado": "A.4", "q": "Estudiar los códigos estéticos y la retórica como sistemas de signos corresponde, en la clasificación de Eco, a…", "options": ["Ramas de la semiología o semiótica, al mismo nivel que la lingüística.", "Partes de la lingüística en sentido estricto, como la sintaxis.", "Funciones complementarias del lenguaje según Jakobson.", "Propiedades específicas del lenguaje humano según Alonso Cortés."], "answer": 0, "explanation": "La lingüística es solo una rama de esa gran ciencia que es la semiología."}, {"id": "op1p-55", "apartado": "A.4", "q": "Un investigador estudia las señales olfativas con que se comunican unos animales. Su objeto pertenece a…", "options": ["La lingüística en sentido estricto, porque todo signo es objeto suyo.", "La semiología, pero no a la lingüística en sentido estricto, reservada al lenguaje articulado.", "La fonética, porque estudia la sustancia del plano de la expresión.", "La competencia comunicativa, porque usa sistemas semióticos."], "answer": 1, "explanation": "Las señales olfativas son una de las ramas que Eco sitúa junto a la lingüística."}, {"id": "op1p-56", "apartado": "A.5", "q": "¿Qué emparejamiento del cuadro de planos, niveles y unidades es incorrecto?", "options": ["Expresión–forma: fonemas, estudiados por la Fonología.", "Contenido–forma: sintagmas, estudiados por la Sintaxis.", "Contenido–sustancia: semas, estudiados por la Semántica.", "Expresión–sustancia: fonemas, estudiados por la Fonología."], "answer": 3, "explanation": "En la expresión, la sustancia corresponde a los sonidos y la Fonética; los fonemas son la forma y los estudia la Fonología."}, {"id": "op1p-57", "apartado": "A.5", "q": "Si el objeto de estudio son los sonidos como sustancia del plano de la expresión, la ciencia correspondiente es…", "options": ["La Fonología; la Fonética estudia los fonemas como forma.", "La Morfología; la Sintaxis estudia los sonidos como sustancia.", "La Fonética; la Fonología estudia los fonemas, forma de ese mismo plano.", "La Semántica; la Fonética estudia los semas del contenido."], "answer": 2, "explanation": "Forma–fonemas–Fonología y sustancia–sonidos–Fonética ordenan el plano de la expresión."}, {"id": "op1p-58", "apartado": "A.5", "q": "En el plano del contenido y en el nivel de la forma, el cuadro distingue dos unidades con sus ciencias:", "options": ["Fonemas, de la Fonología, y sonidos, de la Fonética.", "Semas, de la Semántica, y morfemas, de la Morfología.", "Morfemas, de la Morfología, y sintagmas, de la Sintaxis.", "Sintagmas, de la Morfología, y morfemas, de la Sintaxis."], "answer": 2, "explanation": "Los semas pertenecen a la sustancia del contenido, no a su forma."}, {"id": "op1p-59", "apartado": "A.5", "q": "Los semas ocupan en el cuadro la posición de…", "options": ["Sustancia del plano del contenido, estudiada por la Semántica.", "Forma del plano del contenido, estudiada por la Morfología.", "Sustancia del plano de la expresión, estudiada por la Fonética.", "Forma del plano de la expresión, estudiada por la Fonología."], "answer": 0, "explanation": "No deben confundirse con los morfemas, que son forma del contenido."}, {"id": "op1p-60", "apartado": "B", "q": "El proyecto que DARPA subvencionó en los años sesenta buscaba crear una red de ordenadores capaz de…", "options": ["Organizar la información disponible en un ordenador como páginas de un libro, con servidores conectados entre sí por Internet.", "Enviar información en circunstancias de emergencia o ataque.", "Enviar correo asociado a las personas y no a los lugares.", "Buscar documentos que contuvieran determinadas palabras."], "answer": 1, "explanation": "Ese origen defensivo explica la red; su uso científico posterior amplió su alcance."}, {"id": "op1p-61", "apartado": "B", "q": "El TCP/IP se define en el tema como el conjunto de reglas que indican a los ordenadores…", "options": ["Cómo traducir las etiquetas de hipertexto de un documento.", "Cómo organizar por materias los contenidos de los lugares web analizados.", "Cómo supervisar los mensajes que se publican en un tablón.", "Cómo iniciar la transferencia de datos, dónde enviarlos o cómo mostrar la información en pantalla."], "answer": 3, "explanation": "Era el lenguaje común necesario para que todas las redes pudieran comunicarse entre sí."}, {"id": "op1p-62", "apartado": "B", "q": "La World Wide Web se describe en el tema como…", "options": ["El protocolo que permite enviar y recibir información con estructura de páginas web entre servidores y programas clientes.", "El conjunto de servidores de páginas web conectados entre sí por Internet.", "El lenguaje de etiquetas de hipertexto en que están escritos los documentos.", "El programa cliente que traduce las etiquetas para el usuario."], "answer": 1, "explanation": "Tim Berners-Lee, científico del CERN, organizó así la información disponible en un ordenador."}, {"id": "op1p-63", "apartado": "Conclusiones", "q": "¿Cuál es la idea clave final que recogen las conclusiones sobre lo que exige dominar una lengua?", "options": ["Exige más que gramática: a la competencia lingüística debe sumarse la comunicativa de Hymes, que adecua el mensaje a la situación, y las competencias paralingüística, enciclopédica y estética.", "Exige solo conocer las reglas fónicas, morfosintácticas y léxico-semánticas del sistema.", "Exige identificar lenguaje y comunicación como sinónimos perfectos.", "Exige prescindir del contexto, porque el código basta para que el mensaje se entienda."], "answer": 0, "explanation": "Las conclusiones cierran con esa suma de competencias: conocer el código no basta si no se adecua el mensaje a la situación y se apoya en los demás recursos."}, {"id": "op1p-64", "apartado": "B", "q": "¿Cuál es la gran ventaja del correo electrónico destacada en el tema?", "options": ["Permite dialogar sin que emisor y receptor compartan el mismo código, porque el servidor traduce automáticamente cada mensaje recibido.", "Exige un moderador que supervise los mensajes antes de publicarlos.", "La dirección se asocia a las personas, no a los lugares, y el mensaje puede enviarse a todo un grupo.", "Organiza por materias los contenidos de los lugares web analizados."], "answer": 2, "explanation": "La dirección une nombre de usuario y servidor separados por la arroba, y puede leerse desde cualquier lugar."}, {"id": "op1p-65", "apartado": "Conclusiones", "q": "Según las conclusiones, ¿qué consecuencia tiene para el aula todo lo estudiado en el tema?", "options": ["Enseñar Lengua consiste únicamente en transmitir reglas gramaticales correctas.", "El profesor debe limitarse a la lengua escrita y evitar los contextos digitales.", "La comunicación por Internet hace innecesario trabajar la adecuación del mensaje.", "Enseñar Lengua no es solo transmitir reglas, sino formar hablantes capaces de comprender, crear y adecuar mensajes en contextos reales, también digitales."], "answer": 3, "explanation": "Las conclusiones aplican el tema al aula: el objetivo es formar hablantes competentes en contextos reales, incluidos los digitales, no solo transmisores de reglas."}, {"id": "op1p-66", "apartado": "B", "q": "¿En qué se diferencian los índices y los buscadores como herramientas para encontrar información?", "options": ["Los índices buscan documentos que contienen determinadas palabras; los buscadores organizan por materias los contenidos que han analizado las personas que los mantienen.", "Los índices usan el correo electrónico; los buscadores, un moderador de tablón.", "Los índices atienden a los clientes; los buscadores traducen etiquetas HTML.", "Los índices organizan por materias contenidos analizados por personas; los buscadores buscan documentos con determinadas palabras."], "answer": 3, "explanation": "Son los dos tipos de herramientas de búsqueda que distingue el tema, al margen de ejemplos concretos de época."}, {"id": "op1p-67", "apartado": "C.1", "q": "Un hablante comete un lapsus en una conversación concreta pese a conocer las reglas de su lengua. El lapsus pertenece a…", "options": ["La actuación: aplicación concreta de la competencia, el uso real en situaciones concretas.", "La competencia: conocimiento de las reglas gramaticales del sistema, fónicas, morfosintácticas y léxico-semánticas.", "La lengua saussureana: producto cultural creado por la sociedad.", "La competencia comunicativa: adecuación a la situación comunicativa."], "answer": 0, "explanation": "La actuación puede verse afectada por condiciones que no alteran el conocimiento del sistema."}, {"id": "op1p-68", "apartado": "C.1", "q": "Que la lengua no esté completa en ningún individuo y solo pertenezca de manera completa a la comunidad que la habla muestra que, para Saussure, la lengua es…", "options": ["Individual, frente a la competencia de Chomsky, que es social.", "Una propiedad de la mente con características biológicas innatas.", "Social, frente a la competencia de Chomsky, que es individual.", "Un uso creador que expresa la organización intelectual del hombre."], "answer": 2, "explanation": "Ese carácter social y estático separa la lengua saussureana de la competencia chomskyana."}, {"id": "op1p-69", "apartado": "C.1", "q": "La idealización del conocimiento en el esquema de Caravedo supone…", "options": ["Una aplicación óptima no afectada por memoria, atención o errores.", "Un hablante-oyente que conoce perfectamente su lengua y una comunidad lingüística homogénea.", "Un hablante que adecua su comportamiento a cada situación comunicativa.", "Una comunidad que domina todos los sistemas semióticos a su disposición."], "answer": 1, "explanation": "Es la primera de las dos idealizaciones con que Caravedo esquematiza la propuesta de Chomsky."}, {"id": "op1p-70", "apartado": "C.1", "q": "La idealización de la manifestación del conocimiento supone una aplicación óptima no afectada por condiciones gramaticalmente irrelevantes como…", "options": ["Limitaciones de memoria, cambios de atención e interés y errores característicos o esporádicos.", "El desconocimiento de las reglas fónicas, morfosintácticas y léxico-semánticas.", "La falta de adecuación del comportamiento a la situación comunicativa.", "El dominio de los gestos, las distancias y demás elementos no verbales."], "answer": 0, "explanation": "Esas condiciones afectan a la actuación, no al conocimiento idealizado del sistema."}, {"id": "op1p-71", "apartado": "C.1", "q": "Si un hablante pierde el hilo de una frase larga por una limitación de memoria, según el esquema chomskyano…", "options": ["Carece de competencia lingüística, porque no construye la oración adecuada.", "Pierde la lengua, que deja de pertenecerle de manera completa.", "Falla la manifestación o actuación, sin que ello niegue su competencia, el conocimiento de las reglas del sistema.", "Incumple la máxima de cantidad de Grice en la conversación."], "answer": 2, "explanation": "Memoria, atención y errores son condiciones gramaticalmente irrelevantes para la competencia idealizada."}, {"id": "op1p-72", "apartado": "C.2", "q": "La máxima de cantidad de Grice exige que la contribución del hablante…", "options": ["No diga nada que crea falso o de cuya verdad no tenga pruebas.", "Sea relevante en el tema de la conversación.", "Evite la ambigüedad y sea clara, ordenada y concisa.", "Sea todo lo informativa que requiera el propósito de la conversación y no más de lo requerido."], "answer": 3, "explanation": "Las demás opciones formulan las máximas de cualidad, relación y modo o manera."}, {"id": "op1p-73", "apartado": "C.2", "q": "Afirmar algo que se cree falso, o de cuya verdad no se tienen pruebas, incumple la máxima de…", "options": ["Cantidad.", "Cualidad.", "Relación.", "Modo o manera."], "answer": 1, "explanation": "La cualidad prohíbe decir lo que se cree falso o no está probado."}, {"id": "op1p-74", "apartado": "C.2", "q": "Responder en una conversación con algo irrelevante para el tema incumple la máxima de…", "options": ["Cantidad: la contribución no debe ser más informativa de lo requerido.", "Cualidad: no debe decirse nada que se crea falso.", "Relación: lo que diga el hablante debe ser relevante en el tema.", "Modo: debe evitarse la ambigüedad y ser claro y conciso."], "answer": 2, "explanation": "La relevancia respecto al tema define la máxima de relación."}, {"id": "op1p-75", "apartado": "C.2", "q": "La máxima de modo o manera pide al hablante que…", "options": ["Sea todo lo informativo que requiera el propósito y no más.", "Evite la ambigüedad y sea claro, ordenado y conciso.", "No diga nada que crea falso o sin pruebas de su verdad.", "Diga solo lo relevante en el tema de la conversación."], "answer": 1, "explanation": "Cantidad, cualidad y relación regulan cuánto, con qué verdad y sobre qué se habla; el modo, cómo."}, {"id": "op1p-76", "apartado": "C.2", "q": "Según Lyons, en toda situación comunicativa los interlocutores deben conocer su oficio y su estado, es decir…", "options": ["Su papel en la enunciación y su situación social relativa, con sexo y edad.", "Las reglas fónicas, morfosintácticas y léxico-semánticas del sistema que permiten construir oraciones adecuadas.", "Los gestos, movimientos del cuerpo y manejo de las distancias.", "Los saberes universales y particulares y cuándo conviene usarlos."], "answer": 0, "explanation": "La referencia de pronombres personales o demostrativos depende de la participación del referente en el evento lingüístico."}, {"id": "op1p-77", "apartado": "C.2", "q": "El hablante comunicativamente competente debe dominar, según Lyons, dos sistemas de referencia espacio-temporal y elegir el medio adecuado porque…", "options": ["Junto a la competencia lingüística hay una competencia estética que valora la belleza de los mensajes cotidianos y artísticos.", "La lengua no está completa en ningún individuo y solo pertenece a la comunidad.", "El canal debe ser apto y sin ruidos que imposibiliten la comunicación.", "Hay un sistema deíctico creado por la enunciación y otro cultural lexicalizado, y la gramática y el vocabulario dependen del medio."], "answer": 3, "explanation": "Deixis, referencia cultural al tiempo y al lugar y adecuación del medio forman parte de la competencia comunicativa."}, {"id": "op1p-78", "apartado": "C.3", "q": "Controlar los movimientos del cuerpo, los gestos y el manejo de las distancias al hablar es dominio de la competencia…", "options": ["Enciclopédica, conjunto de saberes universales y particulares.", "Paralingüística, dominio de los elementos no verbales que intervienen en la comunicación.", "Estética, capacidad de valorar la belleza de los mensajes.", "Lingüística, conocimiento de las reglas gramaticales del sistema."], "answer": 1, "explanation": "Además de la lingüística y la comunicativa, el hablante competente en todas sus dimensiones domina también esta."}, {"id": "op1p-79", "apartado": "C.3", "q": "La competencia enciclopédica no es solo poseer saberes universales y particulares, sino también…", "options": ["Valorar la belleza de los mensajes cotidianos y artísticos.", "Adecuar el comportamiento extralingüístico a la situación.", "Discernir cuándo es conveniente o no utilizar dichos conocimientos.", "Construir oraciones adecuadas según las reglas del sistema."], "answer": 2, "explanation": "Poseer el saber y saber cuándo emplearlo definen esta competencia."}, {"id": "op1p-80", "apartado": "C.3", "q": "En una exposición, una alumna usa bien los gestos y las distancias, aporta datos pertinentes sabiendo cuáles omitir y aprecia la belleza de un poema citado. Ejerce, respectivamente, las competencias…", "options": ["Enciclopédica, estética y paralingüística.", "Estética, paralingüística y enciclopédica.", "Comunicativa, lingüística y paralingüística.", "Paralingüística, enciclopédica y estética."], "answer": 3, "explanation": "Elementos no verbales, saberes con discernimiento y valoración de la belleza definen esas tres competencias."}];
var PILOT_TEMA1_DEV = [{"id": "op1d-01", "apartado": "A", "q": "Explica por qué, según el tema, el lenguaje animal no puede equipararse al lenguaje humano.", "model": "El lenguaje animal es innato e instintivo y se produce por reacciones automáticas, fuertemente ligado al contexto y siempre con una finalidad práctica. El humano, en cambio, debe aprenderse, contiene una función creativa, admite el desplazamiento respecto al aquí y ahora y puede usarse como órgano de pensamiento. Chomsky lo resume en el «aspecto creador del uso del lenguaje corriente», ilimitado en su alcance y sin precisar estímulo (La lingüística cartesiana, 1972).", "points": ["Animal: innato, instintivo, reacción automática.", "Ligazón al contexto frente a desplazamiento.", "Función creativa y lenguaje como órgano de pensamiento.", "Cita de Chomsky: aspecto creador, ilimitado, sin estímulo."]}, {"id": "op1d-02", "apartado": "A.1", "q": "Define el proceso comunicativo con sus elementos y distingue comunicación de transmisión, estimulación e información.", "model": "En el proceso intervienen emisor, mensaje y receptor, con un código compartido, un canal apto y sin ruidos, un referente y un contexto; sin el mismo código no hay comunicación, y hacen falta al menos dos individuos. No debe confundirse con la transmisión, que carece de intención comunicativa; ni con la estimulación, producción de sentido único y sin reciprocidad, como contemplar un cuadro; ni con la información, entendida con Berlo como reducción de las incertidumbres.", "points": ["Elementos: emisor, mensaje, receptor, código, canal, referente, contexto.", "Mismo código y canal sin ruidos como condiciones.", "Transmisión: sin intención. Estimulación: sin reciprocidad.", "Información (Berlo): reducción de incertidumbres."]}, {"id": "op1d-03", "apartado": "A.2", "q": "Explica la dualidad y la productividad como propiedades específicas del lenguaje humano.", "model": "La dualidad o doble articulación de Martinet organiza la lengua en dos niveles: los monemas —lexemas, de significado léxico, y morfemas, de significado gramatical—, unidades mínimas con significación, y los fonemas, con forma fónica y carácter distintivo pero sin significado, cuya combinatoria es lineal. La productividad hace posible emitir mensajes novedosos gracias al sistema de reglas y a su aplicación recursiva; dentro de ella está la creatividad, reacción del hablante no mecanizada, con la que no debe confundirse.", "points": ["Primer nivel: monemas (lexemas y morfemas).", "Segundo nivel: fonemas distintivos, sin significado.", "Combinatoria lineal de las unidades asignificativas.", "Productividad: reglas y recursividad; creatividad: sin mecanización."]}, {"id": "op1d-04", "apartado": "A.2", "q": "Comenta tres propiedades del lenguaje humano: arbitrariedad, prevaricación y reflexividad.", "model": "El lenguaje humano es arbitrario porque no existe motivación entre significante y significado; cuando la relación entre señal-signo y referente sí está motivada hablamos de iconicidad. La prevaricación permite falsear la realidad del mundo a través del lenguaje, mediador entre el yo y el mundo, algo que no poseen los sistemas animales. La reflexividad permite al sistema referirse a sí mismo, con enunciados que tienen a la lengua como objeto: es la función metalingüística anunciada por Jakobson.", "points": ["Arbitrariedad: sin motivación significante–significado; iconicidad si la hay.", "Prevaricación: falsear la realidad; ausente en animales.", "Reflexividad: la lengua como objeto; función metalingüística de Jakobson."]}, {"id": "op1d-05", "apartado": "A.3", "q": "Expón las seis funciones del lenguaje distinguiendo las básicas de Bühler y las complementarias de Jakobson.", "model": "Entendiendo función como finalidad, Bühler distingue tres funciones básicas: la expresiva, manifestación del estado de ánimo del emisor, con interjecciones y frases exclamativas; la apelativa, que busca un interlocutor, típica del imperativo y el vocativo; y la representativa, que transmite información, propia de las frases enunciativas y objetivas. Jakobson añadió la fática, que inicia y mantiene el circuito de habla; la metalingüística, que habla del lenguaje con el propio léxico del sistema, como en los diccionarios; y la poética, que potencia el mensaje en un juego estético. Casi nunca aparecen aisladas: en un mensaje suelen confluir varias, incluso todas.", "points": ["Función = finalidad; rara vez aisladas.", "Bühler: expresiva, apelativa, representativa, con sus marcas.", "Jakobson: fática, metalingüística, poética, con sus marcas."]}, {"id": "op1d-06", "apartado": "A.4", "q": "Sitúa la lingüística dentro de la semiología según Saussure, Coseriu y Eco.", "model": "Saussure definió la semiología como la ciencia que estudia la vida de los signos en el seno de la vida social, abriendo el camino de una macrociencia de la comunicación, llamada semiótica en América. Para Coseriu, la semiología es la ciencia general de los signos o de todos los lenguajes simbólicos, de la cual la lingüística es solo una parte: en sentido estricto, esta se ocupa del lenguaje cuyos signos son palabras constituidas por sonidos, el lenguaje articulado. Eco sitúa junto a la lingüística otras ramas, como la zoosemiótica, las señales olfativas, la comunicación táctil, el paralenguaje, los códigos musicales y estéticos, las comunicaciones visuales o la retórica.", "points": ["Saussure (1916): vida de los signos en la vida social.", "Coseriu: semiología general; lingüística, una parte.", "Lingüística: lenguaje articulado, signos-palabra sonoros.", "Eco: otras ramas semióticas junto a la lingüística."]}, {"id": "op1d-07", "apartado": "A.5", "q": "Describe el planteamiento metodológico del tema: planos, niveles, unidades y ciencias del lenguaje.", "model": "El lenguaje se analiza en dos planos. En el de la expresión, la forma corresponde a los fonemas, estudiados por la Fonología, y la sustancia a los sonidos, estudiados por la Fonética. En el plano del contenido, la forma comprende los morfemas, de la Morfología, y los sintagmas, de la Sintaxis, mientras que la sustancia corresponde a los semas, estudiados por la Semántica. El cuadro ordena así cada unidad según su plano y su nivel, forma o sustancia, y le asigna su ciencia.", "points": ["Expresión–forma: fonemas / Fonología.", "Expresión–sustancia: sonidos / Fonética.", "Contenido–forma: morfemas / Morfología; sintagmas / Sintaxis.", "Contenido–sustancia: semas / Semántica."]}, {"id": "op1d-08", "apartado": "B", "q": "Resume el origen de Internet y sus recursos de comunicación tal como los presenta el tema.", "model": "En los años sesenta, DARPA subvencionó una red de ordenadores capaz de enviar información en circunstancias de emergencia o ataque, que luego usaron científicos de otras disciplinas para intercambiar resultados a grandes distancias. En 1983 se impuso un protocolo común, el TCP/IP, para conectar las redes a ARPANET. Tim Berners-Lee, del CERN, organizó la información como páginas de un libro: la World Wide Web, con el protocolo HTTP, documentos en HTML, un servidor que atiende a los programas clientes y el navegador que traduce las etiquetas. El tema destaca además el correo electrónico —usuario y servidor separados por la arroba, asociado a las personas y no a los lugares—, las listas de distribución, los tablones de anuncios y las herramientas de búsqueda, índices y buscadores, como recursos al servicio, entre otros, del profesorado.", "points": ["Origen: DARPA, años sesenta, red para emergencias.", "1983: protocolo común TCP/IP en ARPANET.", "WWW de Berners-Lee (CERN): HTTP, HTML, servidor/cliente, navegador.", "Recursos: correo, listas, tablones, índices y buscadores."]}, {"id": "op1d-09", "apartado": "C.1", "q": "Explica la competencia lingüística de Chomsky, su diferencia con la actuación y con la lengua de Saussure.", "model": "Por competencia lingüística del hablante-oyente entiende Chomsky el conocimiento de las reglas gramaticales del sistema —fónicas, morfosintácticas y léxico-semánticas— que permiten construir oraciones adecuadas; la actuación es su aplicación concreta, el uso real de la lengua en situaciones concretas. Frente a la lengua de Saussure, social, incompleta en cada individuo, estática y concebida como producto cultural, la competencia es individual, expresa el uso creador del lenguaje y se concibe como propiedad de la mente con características biológicas innatas. Caravedo lo esquematiza como una doble idealización: del conocimiento y de su manifestación óptima, no afectada por memoria, atención o errores.", "points": ["Competencia: conocimiento de reglas fónicas, morfosintácticas y léxico-semánticas.", "Actuación: uso real en situaciones concretas.", "Frente a Saussure: individual, creadora, innata / social, estática, cultural.", "Caravedo: idealización del conocimiento y de su manifestación."]}, {"id": "op1d-10", "apartado": "C.2–C.3", "q": "Define la competencia comunicativa y las demás competencias necesarias para la comunicación.", "model": "Dell Hymes introdujo la competencia comunicativa como el conocimiento y la capacidad de utilizar todos los sistemas semióticos a disposición como miembro de una comunidad, adecuando el comportamiento lingüístico y extralingüístico a la situación comunicativa. Incluye las máximas conversacionales de Grice, bajo un principio de cooperación: cantidad, cualidad, relación y modo o manera. Lyons añade que los interlocutores deben conocer su oficio y su estado, dominar el sistema deíctico y el sistema cultural de referencia espacio-temporal, y elegir el medio adecuado a la situación. Además, el hablante competente domina la competencia paralingüística —elementos no verbales, gestos y distancias—, la enciclopédica —saberes y discernimiento sobre cuándo usarlos— y la estética —valorar la belleza de los mensajes—.", "points": ["Hymes: sistemas semióticos y adecuación a la situación.", "Grice: cantidad, cualidad, relación, modo; principio de cooperación.", "Lyons: oficio y estado, deixis y sistema cultural, medio adecuado.", "C.3: paralingüística, enciclopédica y estética."]}, {"id": "op1d-11", "apartado": "A", "q": "Contrasta la acepción amplia y tradicional de lenguaje con la restricción que introducen Sapir y Chomsky.", "model": "La filosofía denominó tradicionalmente lenguaje a «todo medio para expresar las ideas», de modo que también lo serían la mímica, las lágrimas o la pintura, lo que explica el frecuente uso sinonímico de lenguaje y comunicación. Sapir restringe el concepto: es un método puramente humano y no instintivo para comunicar ideas, emociones y deseos mediante símbolos producidos voluntariamente. Chomsky añade que el hombre posee una capacidad específica, un tipo único de organización intelectual no atribuible a órganos exteriores ni a la inteligencia general, manifiesta en el aspecto creador del uso del lenguaje corriente, ilimitado y sin precisar estímulo (La lingüística cartesiana, 1972).", "points": ["Acepción amplia: todo medio de expresar ideas (mímica, lágrimas, pintura).", "Sapir: humano, no instintivo, símbolos voluntarios.", "Chomsky: organización intelectual única, aspecto creador ilimitado y sin estímulo."]}, {"id": "op1d-12", "apartado": "A.1", "q": "Comenta cómo las definiciones de Dubois, Martínez Celdrán, Humboldt y Whitney acercan progresivamente el lenguaje al concepto de lengua.", "model": "Dubois define el lenguaje como capacidad específica de la especie humana para comunicarse por un sistema de signos vocales, con técnica corporal compleja, función simbólica y centros nerviosos genéticamente especializados. Martínez Celdrán da una definición más fisiológica: signos producidos por el aparato fonador y captados por el oído, mediador entre el exterior y el cerebro, sede del proceso lingüístico. Humboldt lo entiende como emanación del espíritu de una nación y expresión de una «forma interior» con una concepción peculiar del mundo, dando más importancia a lo colectivo que a lo individual. Whitney, ya más cercano al concepto de lengua, lo reduce a la suma de palabras y frases con que cualquier hombre expresa sus pensamientos.", "points": ["Dubois: capacidad humana, signos vocales, función simbólica, base nerviosa.", "Martínez Celdrán: aparato fonador, oído mediador, cerebro sede del proceso.", "Humboldt: espíritu de la nación, forma interior, acento colectivo.", "Whitney: suma de palabras y frases; cercanía al concepto de lengua."]}, {"id": "op1d-13", "apartado": "A.2", "q": "Explica las seis primeras propiedades del lenguaje humano, relativas al canal, los participantes y la especialización, con sus contrastes animales.", "model": "Siguiendo a Alonso Cortés, que recoge las quince «design features» de Hochkett, las primeras propiedades son: vía vocal-auditiva, pues las señales son emisiones vocales recibidas generalmente por el oído; transmisión irradiada y recepción dirigida, porque la onda sonora se expande en todas direcciones y el receptor localiza al emisor; evanescencia o fading rápido, frente a señales químicas perdurables como la orina; intercambiabilidad, pues los participantes pueden ser emisor y receptor, a diferencia del canto de los pájaros, solo de los machos; retroalimentación total, perturbable si hay demora entre emisión y recepción; y especialización, porque el sistema es biológicamente irrelevante, mientras las señales animales sirven para unir al grupo, la sumisión o el apaciguamiento.", "points": ["Vocal-auditiva e irradiada/dirigida: emisión, expansión y localización.", "Evanescencia frente a señales químicas como la orina.", "Intercambiabilidad frente al canto solo de los machos; retroalimentación y demora.", "Especialización: irrelevancia biológica frente a funciones animales de grupo."]}, {"id": "op1d-14", "apartado": "A.3", "q": "Analiza cómo pueden confluir varias funciones en un mismo mensaje y precisa el matiz del tema sobre la función fática.", "model": "Entendida la función como finalidad, casi nunca se da aislada: en un mensaje aparecen varias e incluso pueden confluir todas. Un saludo telefónico con un «oiga, ¡qué alegría oírle!, mañana nos vemos, ¿vale?» combina la fática, que inicia y mantiene el circuito de habla con palabras expletivas; la expresiva, manifestación del estado de ánimo; la representativa, que transmite información en frase enunciativa; y la apelativa, que busca al interlocutor. Sobre la fática el tema matiza: entendida como intención de mantener la comunicación sería exclusiva del hombre; entendida como manifestación de un estar ahí, sin propósito comunicativo, es también propia de los animales.", "points": ["Función = finalidad; rara vez aisladas, pueden confluir todas.", "Ejemplo analizado: fática, expresiva, representativa y apelativa en un mensaje.", "Matiz fático: intención de mantener la comunicación, humana; estar ahí, también animal."]}, {"id": "op1d-15", "apartado": "A.4", "q": "Clasifica estos objetos de estudio dentro de la semiología: las señales olfativas animales, los códigos musicales, las comunicaciones visuales y el lenguaje articulado.", "model": "Todos pertenecen a la semiología, ciencia que estudia la vida de los signos en el seno de la vida social (Saussure, 1916) y ciencia general de los signos o de todos los lenguajes simbólicos (Coseriu), denominada semiótica en América. Pero solo el lenguaje articulado —signos que son palabras constituidas por sonidos— es objeto de la lingüística en sentido estricto, que es solo una rama de la semiología. Las señales olfativas, los códigos musicales y las comunicaciones visuales son otras ramas enumeradas por Eco junto a la zoosemiótica, la comunicación táctil, el paralenguaje, las lenguas naturales, los códigos estéticos o la retórica.", "points": ["Semiología/semiotica: ciencia general de los signos (Saussure, Coseriu).", "Lingüística estricta: solo lenguaje articulado, palabras-sonidos.", "Eco: señales olfativas, códigos musicales y comunicaciones visuales como otras ramas."]}, {"id": "op1d-16", "apartado": "A.5", "q": "Un estudiante confunde fonema con sonido y morfema con sema. Corrige ambas confusiones usando el cuadro de planos, niveles, unidades y ciencias.", "model": "El cuadro cruza dos planos, expresión y contenido, con dos niveles, forma y sustancia. En el plano de la expresión, la forma corresponde a los fonemas, estudiados por la Fonología, y la sustancia a los sonidos, estudiados por la Fonética: fonema y sonido no ocupan la misma casilla. En el plano del contenido, la forma comprende los morfemas, de la Morfología, y los sintagmas, de la Sintaxis, mientras la sustancia corresponde a los semas, de la Semántica: morfema y sema tampoco se confunden, pues uno es forma y otro sustancia del contenido. Cada unidad queda así situada por su plano y su nivel, con su ciencia asignada.", "points": ["Expresión: forma–fonemas–Fonología; sustancia–sonidos–Fonética.", "Contenido–forma: morfemas–Morfología y sintagmas–Sintaxis.", "Contenido–sustancia: semas–Semántica.", "La confusión se resuelve situando cada unidad en su plano y nivel."]}, {"id": "op1d-17", "apartado": "B", "q": "Compara el correo electrónico, las listas de distribución, los tablones de anuncios y las herramientas de búsqueda como recursos de comunicación e información.", "model": "El correo electrónico une nombre de usuario y servidor separados por la arroba; su gran ventaja es que la dirección se asocia a las personas y no a los lugares, puede leerse desde cualquier sitio y enviarse a todo un grupo con ahorro temporal. Las listas de distribución permiten a un especialista intercambiar mensajes con todos los suscritos a un tema: cada correo a la lista llega a todos y se recibe todo el generado. Los tablones de anuncios sirven para depositar noticias o novedades sin usar el correo, y pueden tener un moderador que supervise lo publicado. Para encontrar información hay índices, que organizan por materias contenidos analizados por las personas que los mantienen, y buscadores, que localizan documentos con determinadas palabras.", "points": ["Correo: usuario@servidor, asociado a personas, envío a grupos.", "Listas: suscripción temática, todos reciben todo lo generado.", "Tablones: sin correo, posible moderador supervisor.", "Índices por materias analizadas frente a buscadores por palabras."]}, {"id": "op1d-18", "apartado": "C.1", "q": "Explica la doble idealización con que Caravedo esquematiza la propuesta de Chomsky y qué queda fuera de ella.", "model": "Según R. Caravedo (La competencia lingüística, 1990), la propuesta de Chomsky se esquematiza en dos idealizaciones. La del conocimiento supone un hablante-oyente que conoce perfectamente su lengua y una comunidad lingüística homogénea. La de la manifestación del conocimiento supone una aplicación óptima de ese conocimiento, no afectada por condiciones gramaticalmente irrelevantes como limitaciones de memoria, cambios de atención e interés o errores característicos o esporádicos. Queda fuera, por tanto, la actuación real en situaciones concretas, con sus fallos y limitaciones, que no niega la competencia entendida como conocimiento de las reglas fónicas, morfosintácticas y léxico-semánticas del sistema.", "points": ["Idealización del conocimiento: hablante-oyente perfecto, comunidad homogénea.", "Idealización de la manifestación: aplicación óptima sin memoria, atención ni errores.", "Fuera queda la actuación real; sus fallos no niegan la competencia."]}, {"id": "op1d-19", "apartado": "C.2", "q": "Expón lo que, según Lyons, debe dominar un hablante comunicativamente competente además de las reglas del sistema.", "model": "Según Lyons (Semántica, 1989), los interlocutores deben conocer su oficio y su estado: el oficio, porque el hablante dirige su enunciación a personas presentes y puede aludir a sí mismo o a objetos mediante pronombres personales o demostrativos cuya referencia depende de la participación del referente en el evento lingüístico; el estado, situación social relativa de los participantes, teniendo en cuenta también el sexo y la edad. Debe dominar además dos sistemas de referencia espacio-temporal: el deíctico, cuyas coordenadas crea el acto mismo de la enunciación, y un sistema cultural de referencia al tiempo y al lugar, lexicalizado en la lengua. Y debe saber qué medio o manera es el más adecuado a la situación, pues hay diferencias de gramática y vocabulario dependientes del medio.", "points": ["Oficio: destinatario y referencia pronominal según el evento lingüístico.", "Estado: situación social relativa, sexo y edad.", "Deixis frente a sistema cultural espacio-temporal lexicalizado.", "Medio adecuado: gramática y vocabulario dependen del medio."]}, {"id": "op1d-20", "apartado": "C.3", "q": "Muestra, con una situación concreta de aula, cómo actúan las competencias paralingüística, enciclopédica y estética junto a la lingüística y la comunicativa.", "model": "Además de la competencia lingüística y la comunicativa, el hablante competente en todas sus dimensiones domina otras tres. En una exposición en clase, la paralingüística se muestra en el dominio de los elementos no verbales: movimientos del cuerpo, gestos y manejo de las distancias con el auditorio. La enciclopédica aporta el conjunto de saberes universales y particulares sobre el tema y el discernimiento para decidir cuándo conviene utilizarlos y cuáles omitir según el público. La estética permite valorar la belleza de los mensajes, tanto en el uso cotidiano como en las manifestaciones artísticas del lenguaje, por ejemplo al comentar la forma de un poema citado. Sin ellas, construir oraciones adecuadas y adecuarlas a la situación no bastaría para una comunicación plena.", "points": ["Paralingüística: cuerpo, gestos, distancias en la exposición.", "Enciclopédica: saberes y discernimiento sobre cuándo usarlos.", "Estética: valorar la belleza cotidiana y artística de los mensajes.", "Complementan a la lingüística y la comunicativa."]}];
var TEMA1_RESUMEN_AUDIO = ["Tema 1. Lenguaje y comunicación. Competencia lingüística y competencia comunicativa.", "Introducción. Este tema, que abre el temario, fundamenta todo lo demás: antes de estudiar gramática, literatura o didáctica conviene saber qué es el lenguaje humano, cómo comunica y qué debe dominar quien lo usa. No es un preámbulo decorativo, sino el marco que da sentido al resto de la materia: cada vez que analicemos una oración, comentemos un texto o diseñemos una actividad de aula estaremos presuponiendo una idea de lenguaje y de comunicación, y este tema la hace explícita y la somete a examen. Para el futuro profesor de Lengua y Literatura es además una herramienta de aula, porque enseñar a hablar, leer y escribir exige comprender la diferencia entre conocer un código y saber usarlo con adecuación: un alumno puede dominar las reglas y, sin embargo, no saber dirigirse a un interlocutor, sostener una conversación o elegir el registro que pide cada situación.", "Siguiendo el orden del tema, primero se delimita la relación entre lenguaje y comunicación (A), con las definiciones de Sapir o Dubois, las quince propiedades del lenguaje humano, las funciones de Bühler y Jakobson, el lugar de la lingüística en la semiología y su ordenación por planos y niveles. Después se examina la comunicación a través de Internet (B), hoy inseparable de la vida del alumnado, y por último la competencia (C): la lingüística de Chomsky (C.1), la comunicativa de Hymes (C.2) y las demás competencias necesarias (C.3). El hilo conductor es un desplazamiento progresivo: de qué es el lenguaje, a cómo se comunica con él, y de ahí a qué significa dominarlo de verdad.", "A. Relación entre lenguaje y comunicación. Lenguaje y comunicación se han usado a menudo como sinónimos. La filosofía llamó lenguaje a «todo medio para expresar las ideas», de modo que también lo serían la mímica, las lágrimas o la pintura. Frente a esa amplitud, Sapir precisó que el lenguaje es un método puramente humano y no instintivo para comunicar ideas, emociones y deseos por medio de símbolos producidos voluntariamente. Cada término de la definición trabaja: puramente humano lo separa de los sistemas animales; no instintivo, de las reacciones automáticas; y símbolos producidos voluntariamente subraya que el hablante elige y combina, no se limita a reaccionar. Por eso el lenguaje animal no puede equipararse al humano: aquel es innato e instintivo, automático, ligado al contexto y siempre práctico; el humano se aprende, es creativo, admite el desplazamiento y sirve como órgano de pensamiento, es decir, no solo transmite lo pensado, sino que ayuda a pensarlo. Chomsky habló en La lingüística cartesiana (1972) de una capacidad específica del hombre que se manifiesta en el «aspecto creador del uso del lenguaje corriente», ilimitado en su alcance y sin precisar de estímulo: con medios finitos producimos mensajes nunca oídos, y esa creatividad cotidiana es el rasgo que ningún sistema animal comparte.", "A.1. Definición de conceptos. Para J. Dubois, en su Diccionario de Lingüística (1979), el lenguaje es la capacidad específica de la especie humana para comunicarse por medio de un sistema de signos vocales, con una técnica corporal compleja, una función simbólica y centros nerviosos genéticamente especializados. La definición combina lo biológico y lo simbólico: hay un cuerpo que produce sonidos y un cerebro preparado para ello, pero lo decisivo es la función simbólica, que los sonidos valgan por otra cosa. Martínez Celdrán (1995) da una definición más fisiológica: signos producidos por el aparato fonador y captados por el oído, mediador entre el exterior y el cerebro, sede de todo el proceso lingüístico. Humboldt vio el lenguaje como emanación del espíritu de una nación, expresión de una «forma interior» y de una concepción peculiar del mundo, con lo que el acento pasa de lo individual a lo colectivo; Whitney, más cercano a la lengua, como la suma de las palabras y las frases por medio de las cuales cualquier hombre expresa sus pensamientos. El recorrido de definiciones muestra un acercamiento histórico: del lenguaje como facultad general a la lengua como sistema concreto de una comunidad.", "La comunicación exige al menos dos individuos integrados en una comunidad, porque nadie se comunica en el vacío: hace falta un acuerdo tácito con los semejantes. Intervienen emisor, mensaje y receptor, junto con código, canal, referente y contexto; emisor y receptor deben compartir código y el canal ha de ser apto, sin ruidos que dificulten o imposibiliten la comunicación. No debe confundirse con la transmisión, sin intención comunicativa; ni con la estimulación, de sentido único y sin reciprocidad, como contemplar un cuadro o escuchar una canción, donde el consumidor no puede dialogar por el mismo canal; ni con la información, entendida con Berlo (1976) como reducción de las incertidumbres: en castellano la q va siempre seguida de la u, y al verla prevemos sin incertidumbre la letra siguiente. Distinguir estos tres vecinos de la comunicación no es un refinamiento teórico: en el aula permite ver que emitir mensajes no basta, que hace falta intención, código compartido y posibilidad de respuesta.", "A.2. Propiedades específicas del lenguaje humano. Siguiendo a Ángel Alonso Cortés (2002), el tema enumera quince características de las lenguas naturales, las «design features» de Hochkett (1979), que no se encuentran juntas en ningún sistema no humano, aunque no todos los lingüistas aceptan el conjunto, como advierte Serrano (1981). Su valor no está en memorizar la lista como un catálogo, sino en comprobar que cada propiedad responde a una diferencia comprobable con los sistemas animales y que juntas dibujan un sistema único. Las primeras describen el canal: vía vocal-auditiva; transmisión irradiada y recepción dirigida, que permite localizar al emisor; y evanescencia, pues las señales sonoras se desvanecen rápidamente, a diferencia de las químicas, que persisten. Siguen la intercambiabilidad —los participantes pueden ser emisores y receptores, frente al canto de los pájaros, reservado a los machos—, la retroalimentación total, por la que el emisor se escucha a sí mismo y puede corregirse, y la especialización: el sistema humano es biológicamente irrelevante, mientras que algunas señales animales sirven para unir al grupo, someterse o apaciguar.", "Otras afectan al signo y a su uso. La semanticidad supone que los elementos tienen denotaciones, lazos asociativos con cosas y situaciones; la arbitrariedad, que no hay motivación entre significante y significado —si la hay, hablamos de iconicidad—, y de ahí que cada lengua nombre el mundo a su manera; la discretidad, que las señales son separables en unidades diferenciadas, lo que permite analizarlas y recombinarlas; y el desplazamiento, que permite referirse a cosas lejanas en el tiempo o el espacio, hablar de ayer, de mañana o de lo que nunca existió. La dualidad, o doble articulación de Martinet, organiza un primer nivel de monemas, unidades mínimas con significación —lexemas y morfemas—, y un segundo de fonemas, distintivos pero sin significado, de combinatoria lineal: con unas decenas de sonidos se construyen miles de palabras y con ellas infinitos mensajes, la economía que hace posible la creatividad.", "Las últimas miran a la creatividad y la cultura. La productividad permite emitir mensajes novedosos gracias a las reglas y su aplicación recursiva; dentro de ella está la creatividad, reacción no mecanizada del hablante, con la que no debe confundirse: la productividad es el mecanismo, la creatividad, su uso vivo. La transmisión cultural hace pasar la lengua de generación en generación; Hochkett señala dos mecanismos de las convenciones: el genético y la tradición, y es la tradición la que explica que un niño hable la lengua de su entorno y no otra. La prevaricación permite falsear la realidad del mundo a través del lenguaje, mediador entre el yo y el mundo —mentir, fabular, imaginar—, y la reflexividad, que el sistema se refiera a sí mismo: es la función metalingüística de Jakobson, la que ejercemos al definir una palabra o al estudiar gramática.", "A.3. Funciones del lenguaje. Aquí función significa finalidad: cuando un emisor se comunica con un receptor, lo hace con un fin. El tema destaca seis funciones, tres básicas y tres complementarias, que casi nunca se dan aisladas; en un mensaje real suelen confluir varias, aunque una domine. Bühler, en su Teoría del lenguaje (1985), propuso la expresiva, manifestación del estado de ánimo del emisor en interjecciones y frases exclamativas; la apelativa, con la que el hombre busca un interlocutor —el animal, una respuesta—, típica del imperativo y el vocativo; y la representativa, que transmite información con frases enunciativas, lógicas y cargadas de objetividad. Es el triángulo clásico: emisor, receptor y mundo representado.", "Jakobson añadió la fática, que facilita iniciar la comunicación y no interrumpir el circuito de habla, con palabras expletivas como «bien», «en fin» o «claro», gramaticalmente innecesarias pero socialmente imprescindibles; la metalingüística, cuando hablamos del lenguaje con palabras del mismo sistema, como en los diccionarios; y la poética, que potencia el mensaje mediante la motivación entre contenido y expresión, en una especie de juego estético. Para Samuel R. Levin (1976), definen el lenguaje poético los couplings o emparejamientos y la matriz convencional, las estructuras métricas. El esquema de seis funciones es una herramienta de análisis inmediata para el aula: ante cualquier texto cabe preguntar qué función domina y qué marcas la delatan.", "A.4. Lingüística y semiología. Saussure definió en su Curso de Lingüística General (1916) la semiología como la ciencia que estudia la vida de los signos en el seno de la vida social, iniciando una macrociencia de la comunicación, denominada semiótica en América. Para Coseriu (1986), la semiología es la ciencia general de los signos, de la cual la lingüística es solo una parte: en sentido estricto se ocupa del lenguaje articulado, cuyos signos son palabras constituidas por sonidos. Junto a ella, Umberto Eco (1975) enumera la zoosemiótica, las señales olfativas, la comunicación táctil, el paralenguaje, los códigos musicales y visuales, los códigos estéticos o la retórica. Situar la lingüística dentro de la semiología evita dos errores opuestos: creer que todo comunica del mismo modo y creer que solo comunica la palabra; el lenguaje verbal es un sistema entre otros, aunque el más completo.", "A.5. Planos, niveles y unidades del lenguaje. El planteamiento metodológico ordena el lenguaje en dos planos. En el de la expresión, la forma corresponde a los fonemas, estudiados por la Fonología, y la sustancia a los sonidos, estudiados por la Fonética. En el del contenido, la forma comprende los morfemas, de la Morfología, y los sintagmas, de la Sintaxis, mientras que la sustancia corresponde a los semas, estudiados por la Semántica. Cada unidad queda así situada por su plano y su nivel, con su ciencia: el esquema es el mapa que ordena las disciplinas que el resto del temario irá recorriendo, y conviene tenerlo presente para no confundir, por ejemplo, el sonido como hecho físico con el fonema como unidad del sistema.", "B. La comunicación a través de Internet. En los años sesenta, DARPA subvencionó una red de ordenadores capaz de enviar información en emergencias o ataques. Luego la usaron científicos de otras disciplinas para intercambiar resultados a grandes distancias, y se hizo necesario un lenguaje común: en 1983, conectarse a ARPANET exigía el protocolo TCP/IP, conjunto de reglas sobre cómo transferir los datos, dónde enviarlos o cómo mostrarlos. Tim Berners-Lee, del CERN, organizó la información como páginas de un libro: la World Wide Web, conjunto de servidores conectados por Internet, con el protocolo HTTP, documentos en HTML —lenguaje de etiquetas de hipertexto—, un servidor que atiende a los clientes y el navegador que traduce las etiquetas. El paralelismo con el apartado A es evidente: también aquí hay código compartido, canal y protocolos, y sin ellos no hay comunicación posible.", "Entre sus recursos destaca el correo electrónico, cuya dirección une usuario y servidor separados por la arroba; está asociado a las personas y no a los lugares, puede leerse desde cualquier parte y enviarse a todo un grupo. Añade listas de distribución, tablones de anuncios y herramientas de búsqueda, índices por materias y buscadores por palabras: la pantalla es una ventana al mundo y una herramienta útil para el profesorado. Aunque algunos ejemplos del tema han quedado fechados, lo sustantivo permanece: Internet multiplicó los canales y los interlocutores, y con ello las exigencias de adecuación que estudia el apartado siguiente; el alumnado se comunica hoy en entornos que el tema ya anticipaba.", "C. La competencia.", "C.1. Competencia lingüística. Por competencia lingüística del hablante-oyente entiende Chomsky el conocimiento de las reglas gramaticales del sistema —fónicas, morfosintácticas y léxico-semánticas— que permiten construir oraciones adecuadas. La actuación es su aplicación concreta: el uso real de la lengua en situaciones concretas, con sus titubeos, errores y limitaciones. Difiere de la lengua de Saussure, social, incompleta en cada individuo y completa solo en la comunidad, estática y producto cultural creado por la sociedad para comunicarse. La competencia es individual, expresa el uso creador y es propiedad de la mente con características biológicas innatas. Caravedo (1990) lo esquematiza como doble idealización: la del conocimiento —hablante-oyente perfecto en comunidad homogénea— y la de su manifestación óptima, sin limitaciones de memoria, atención o errores. Reconocer la idealización importa: la competencia describe un saber, no el rendimiento real de cada hablante en cada momento.", "C.2. Competencia comunicativa. Dell Hymes introdujo la competencia comunicativa como el conocimiento y la capacidad de utilizar todos los sistemas semióticos a disposición como miembro de una comunidad dada: la capacidad de adecuar nuestro comportamiento lingüístico y extralingüístico a una determinada situación comunicativa. Frente a la abstracción chomskyana, Hymes devuelve el lenguaje a la vida social: no basta con construir oraciones correctas, hay que saber cuándo hablar, con quién, de qué y cómo. Incluye las máximas conversacionales de Grice, que los interlocutores aceptan tácitamente bajo un principio de cooperación: la de cantidad, ser tan informativo como requiera el propósito y no más; la de cualidad, no decir nada que se crea falso o sin pruebas; la de relación, decir lo relevante; y la de modo o manera, evitar la ambigüedad y ser claro, ordenado y conciso. Son normas que rara vez se enuncian y que, sin embargo, gobiernan cada conversación; infringirlas tiene efectos que el oyente interpreta.", "Según Lyons (1989), los interlocutores deben conocer su oficio —dirigir la enunciación a otros y aludir con pronombres cuya referencia depende de ese momento— y su estado, la situación social relativa de los participantes, con su sexo y su edad. El hablante competente domina además dos sistemas de referencia espacio-temporal: el deíctico, cuyas coordenadas crea la enunciación —yo, aquí, ahora solo se entienden desde quien habla—, y uno cultural, lexicalizado en la lengua. Y debe elegir el medio adecuado, pues «hay diferencias de gramática y vocabulario dependientes del medio»: no se escribe como se habla ni se habla igual en todos los canales, algo que la comunicación digital ha hecho aún más visible.", "C.3. Competencias necesarias para la comunicación. Además de la lingüística y la comunicativa, el hablante competente domina la competencia paralingüística, los elementos no verbales como los movimientos del cuerpo, los gestos y el manejo de las distancias; la enciclopédica, el conjunto de saberes universales y particulares y el discernimiento sobre cuándo utilizarlos, según la situación y el interlocutor; y la estética, la capacidad de valorar la belleza de los mensajes, en el uso cotidiano y en las manifestaciones artísticas del lenguaje. El cierre del tema amplía así el foco: comunicar bien es un saber complejo en el que la gramática es solo una pieza, y esa es precisamente la justificación de una asignatura que enseña lengua, literatura y comunicación a la vez.", "Conclusión. El recorrido permite afirmar que lenguaje y comunicación no son sinónimos: el lenguaje humano es un sistema aprendido, simbólico y creativo —en palabras de Chomsky, de «aspecto creador» ilimitado— que sirve para comunicar, pero también para pensar y para referirse a sí mismo. Sus quince propiedades lo separan de cualquier sistema animal; sus seis funciones muestran que comunicar es siempre hacer algo con palabras; su ordenación por planos y niveles ofrece el mapa de las disciplinas que lo estudian, y la semiología lo sitúa entre los demás sistemas de signos, hoy ampliados por Internet. Ninguno de estos apartados es un fin en sí mismo: todos preparan la pregunta final del tema, qué significa dominar una lengua.", "La idea clave final es que dominar una lengua exige más que gramática: a la competencia lingüística debe sumarse la comunicativa de Hymes, que adecua el mensaje a la situación, y las competencias paralingüística, enciclopédica y estética. Para el aula, la consecuencia es clara: enseñar Lengua no es solo transmitir reglas, sino formar hablantes capaces de comprender, crear y adecuar mensajes en contextos reales, también digitales. Quien expone este tema ante un tribunal no recita definiciones: defiende una concepción de la materia, y esa concepción es la que luego sostiene su programación y su práctica docente.", "Referencias bibliográficas. Apartado de consulta al final del resumen escrito, con las obras citadas en el tema: Alonso Cortés, Ángel (2002): Lingüística. Madrid, Cátedra; Berlo, David K. (1976): El proceso de comunicación. Buenos Aires, El Ateneo; Bühler, Karl (1985): Teoría del lenguaje. Madrid, Alianza Editorial; Caravedo, Rocío (1990): La competencia lingüística. Madrid, Gredos; Chomsky, Noam (1972): La lingüística cartesiana. Madrid, Gredos; Coseriu, Eugenio (1986): Introducción a la Lingüística. Madrid, Gredos; Dubois, Jean (1979): Diccionario de Lingüística. Madrid, Alianza Editorial; Eco, Umberto (1975): La estructura ausente. Introducción a la semiótica. Barcelona, Lumen; Grice, Paul: máximas conversacionales y principio de cooperación, citados en el tema a propósito de la competencia comunicativa; Hochkett, Charles F. (1979): Curso de Lingüística general. Buenos Aires, Eudeba (grafía del temario); Humboldt, Wilhelm von (1767-1835): lenguaje como emanación del espíritu de una nación y «forma interior», citado en el tema; Hymes, Dell: competencia comunicativa, citada en el tema como adecuación del comportamiento lingüístico y extralingüístico a la situación; Jakobson, Roman: funciones fática, metalingüística y poética, citadas en el tema como complemento de las de Bühler; Levin, Samuel R. (1976): Estructuras lingüísticas en la poesía. Madrid, Cátedra; Lyons, John (1989): Semántica. Barcelona, Teide; Martínez Celdrán, Eugenio (1995): Bases para el estudio del lenguaje. Barcelona, Octaedro; Martinet, André: doble articulación del lenguaje, citada en el tema a propósito de la dualidad; Sapir, Edward: definición del lenguaje como método puramente humano y no instintivo de comunicación mediante símbolos, citada en el tema; Saussure, Ferdinand de (1916): Curso de Lingüística General; Serrano, Sebastià (1981): La semiótica. Barcelona, Montesinos; Whitney, William Dwight: lenguaje como suma de palabras y frases con que se expresan los pensamientos, citado en el tema."];

var oposCountByTopic = {};
var OPOS_QUESTIONS = OPOS_ROWS.concat(OPOS_ROWS_EXTRA).map(function (row, i) {
  var tema = row[0];
  oposCountByTopic[tema] = (oposCountByTopic[tema] || 0) + 1;
  return rowToQuestion("op" + tema + "-" + oposCountByTopic[tema], "Oposiciones",
    [row[1], row[2], row[3], row[4], row[5]], (i + tema) % 4,
    { topic: tema, topicTitle: TOPICS[tema - 1], explanation: row[6] });
}).concat(PILOT_TEMA1_TEST.map(function (t) {
  return { id: t.id, category: "Oposiciones", q: t.q, options: t.options.slice(),
    answer: t.answer, topic: 1, topicTitle: TOPICS[0],
    apartado: t.apartado, explanation: "Tema 1 (" + t.apartado + "): " + t.explanation };
}));
/* ---------- Funciones puras ---------- */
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

/* Igual que pickQuestions, pero del banco de oposiciones. `block` es
   el id de uno de BLOCKS; con "todos" o sin bloque salen preguntas de
   los 72 temas. Un bloque desconocido devuelve lista vacía.
   `review` (opcional) es la lista de repaso espaciado: las preguntas
   falladas que caen dentro del bloque elegido salen primero, en el
   orden en que entraron en la lista (las más antiguas antes), y el
   resto de la partida se completa al azar sin repetir. Las falladas
   de otros bloques no se fuerzan: quedan pendientes para cuando se
   juegue su bloque o "todos". */
function pickOposiciones(n, block, rng, review) {
  var count = Number(n);
  if (!Number.isFinite(count) || count < 1) count = QUESTIONS_PER_GAME;
  var pool = OPOS_QUESTIONS;
  if (block && block !== "todos") {
    var found = null;
    BLOCKS.forEach(function (b) { if (b.id === block) found = b; });
    if (!found) return [];
    pool = OPOS_QUESTIONS.filter(function (q) { return q.topic >= found.from && q.topic <= found.to; });
  }
  var priority = [];
  var priorityIds = {};
  normalizeReview(review).forEach(function (entry) {
    var q = null;
    pool.forEach(function (candidate) { if (candidate.id === entry.id) q = candidate; });
    if (q && !priorityIds[q.id]) { priorityIds[q.id] = true; priority.push(q); }
  });
  var rest = shuffleCopy(pool.filter(function (q) { return !priorityIds[q.id]; }), rng);
  return priority.concat(rest).slice(0, Math.min(count, pool.length));
}

/* Tema 1 desde el temario propio: las 80 tipo test op1p-*. Con
   reviewOnly solo devuelve las falladas pendientes de ese tema, en
   orden de entrada; si no, pone primero las falladas y completa al
   azar sin repetir. */
function pickTema1(n, rng, review, reviewOnly) {
  var count = Number(n);
  if (!Number.isFinite(count) || count < 1) count = QUESTIONS_PER_GAME;
  var pool = OPOS_QUESTIONS.filter(function (q) { return q.id.indexOf("op1p-") === 0; });
  var priority = [];
  var priorityIds = {};
  normalizeReview(review).forEach(function (entry) {
    var q = null;
    pool.forEach(function (candidate) { if (candidate.id === entry.id) q = candidate; });
    if (q && !priorityIds[q.id]) { priorityIds[q.id] = true; priority.push(q); }
  });
  if (reviewOnly) return priority.slice(0, Math.min(count, priority.length));
  var rest = shuffleCopy(pool.filter(function (q) { return !priorityIds[q.id]; }), rng);
  return priority.concat(rest).slice(0, Math.min(count, pool.length));
}

/* Mezcla el orden de las opciones de una pregunta y recalcula cuál es
   la correcta. Devuelve una copia: la pregunta original no cambia. */
function shuffleOptions(question, rng) {
  var order = shuffleCopy([0, 1, 2, 3], rng);
  var out = {
    id: question.id,
    category: question.category,
    q: question.q,
    options: order.map(function (i) { return question.options[i]; }),
    answer: order.indexOf(question.answer)
  };
  if (question.apartado) out.apartado = question.apartado;
  if (question.topic) {
    out.topic = question.topic;
    out.topicTitle = question.topicTitle;
    out.explanation = question.explanation;
  }
  return out;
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
function resultMessage(correct, total, mode) {
  var t = Number(total) || 0;
  var c = Number(correct) || 0;
  var opos = mode === "oposiciones";
  if (t <= 0) return "Juega una partida para poner a prueba lo que sabes.";
  if (c === t) return opos ? "¡Puntuación perfecta! El temario no tiene secretos para ti."
    : "¡Puntuación perfecta! Eres una enciclopedia andante.";
  if (c >= t * 0.8) return opos ? "¡Impresionante! Dominas el temario casi por completo."
    : "¡Impresionante! Casi lo sabes todo.";
  if (c >= t * 0.6) return opos ? "¡Muy bien! Buen repaso de los temas."
    : "¡Muy bien! Buen nivel de cultura general.";
  if (c >= t * 0.4) return opos ? "Nada mal. Fíjate en los temas que has fallado y repásalos."
    : "Nada mal. Con un poco más de práctica, lo bordas.";
  return opos ? "Buen intento. Cada explicación te ayuda a memorizar un tema más."
    : "Buen intento. Cada partida se aprende algo nuevo.";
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

function bestKeyForMode(mode) {
  return mode === "oposiciones" ? BEST_KEY_OPOSICIONES : BEST_KEY;
}

function loadBestScore(storage, mode) {
  try {
    if (!storage || typeof storage.getItem !== "function") return null;
    var raw = storage.getItem(bestKeyForMode(mode));
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (!parsed || !Number.isFinite(parsed.points) || !Number.isFinite(parsed.correct)) return null;
    return { points: parsed.points, correct: parsed.correct, date: parsed.date || "" };
  } catch (e) {
    return null;
  }
}

function saveBestScore(storage, score, mode) {
  try {
    if (!storage || typeof storage.setItem !== "function") return false;
    if (!score || !Number.isFinite(score.points) || !Number.isFinite(score.correct)) return false;
    storage.setItem(bestKeyForMode(mode), JSON.stringify({ points: score.points, correct: score.correct, date: score.date || "" }));
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------- Repaso espaciado de oposiciones ----------
   La lista de repaso es un array de { id, fails } en orden de entrada
   (la fallada hace más tiempo, primero). Solo guarda ids de preguntas
   del banco y cuántas veces se han fallado; es dato personal de
   estudio de baja sensibilidad y se guarda cifrado (ver abajo). */

var OPOS_IDS = {};
OPOS_QUESTIONS.forEach(function (q) { OPOS_IDS[q.id] = true; });

/* Deja la lista en forma válida: descarta entradas sin id conocido,
   duplicados y valores imposibles, y la acota al tamaño del banco.
   Acepta también ids sueltos (cadenas) por tolerancia con datos
   guardados por versiones futuras o pasados por la app. */
function normalizeReview(review) {
  var out = [];
  var seen = {};
  if (!Array.isArray(review)) return out;
  review.forEach(function (entry) {
    var id = typeof entry === "string" ? entry : (entry && entry.id);
    if (typeof id !== "string" || !OPOS_IDS[id] || seen[id]) return;
    var fails = entry && Number.isFinite(entry.fails) ? Math.floor(entry.fails) : 1;
    if (fails < 1) fails = 1;
    seen[id] = true;
    out.push({ id: id, fails: fails });
  });
  return out.slice(0, OPOS_QUESTIONS.length);
}

/* Actualiza la lista tras responder una pregunta de oposiciones:
   si se falla, entra (o suma un fallo conservando su sitio, para que
   las más antiguas sigan saliendo antes); si se acierta, sale de la
   lista. Devuelve una lista nueva; la recibida no se modifica. */
function updateReview(review, questionId, correct) {
  var list = normalizeReview(review);
  if (typeof questionId !== "string" || !OPOS_IDS[questionId]) return list;
  if (correct) {
    return list.filter(function (entry) { return entry.id !== questionId; });
  }
  var found = false;
  list.forEach(function (entry) {
    if (entry.id === questionId) { entry.fails += 1; found = true; }
  });
  if (!found) list.push({ id: questionId, fails: 1 });
  return list;
}

/* Lee la lista de repaso del almacenamiento local en el formato
   antiguo en claro (array JSON). Devuelve [] si aún no hay nada
   guardado y null si lo guardado está corrupto, cifrado (hay que
   usar loadReviewAsync) o el almacenamiento no responde, para poder
   avisar en pantalla en vez de perder el repaso en silencio. */
function loadReview(storage) {
  try {
    if (!storage || typeof storage.getItem !== "function") return null;
    var raw = storage.getItem(REVIEW_KEY_OPOSICIONES);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return normalizeReview(parsed);
  } catch (e) {
    return null;
  }
}

/* Guarda la lista de repaso (ya normalizada) en claro. Solo se usa
   sin MiDiaSecurity (pruebas/uso suelto) y como formato antiguo de
   lectura; en la app manda saveReviewAsync cifrado. Devuelve true
   si se guardó y false si el almacenamiento falló. */
function saveReview(storage, review) {
  try {
    if (!storage || typeof storage.setItem !== "function") return false;
    storage.setItem(REVIEW_KEY_OPOSICIONES, JSON.stringify(normalizeReview(review)));
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------- Repaso cifrado (auditoría 3, P-3) ----------
   Formato nuevo en la misma clave de localStorage:
   { v: 1, encrypted: true, envelope: {…AES-256-GCM…} } cifrado con
   la clave de datos de la sesión vía MiDiaSecurity.encryptLocalJson
   (propósito «quiz-review-oposiciones»). El formato antiguo (array
   en claro de test.105) se lee y se reescribe cifrado en la misma
   clave al cargar: migración compatible sin perder el repaso. Si
   cifrar o guardar falla, el array antiguo queda intacto y se
   devuelve un aviso para mostrarlo; jamás se borra ni se sustituye
   por una lista vacía en silencio. */
var REVIEW_PURPOSE = "quiz-review-oposiciones";

function isEncryptedReview(parsed) {
  return !!(parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
    parsed.v === 1 && parsed.encrypted === true &&
    parsed.envelope && typeof parsed.envelope === "object");
}

function hasSecurityCrypto(security) {
  return !!(security && typeof security.encryptLocalJson === "function" &&
    typeof security.decryptLocalJson === "function");
}

/* Guarda cifrado si hay MiDiaSecurity; si el cifrado o el guardado
   fallan devuelve false y NO cae a guardar en claro (eso sería
   bajar la protección en silencio). Sin MiDiaSecurity conserva el
   comportamiento antiguo en claro. */
async function saveReviewAsync(storage, review, security) {
  if (!hasSecurityCrypto(security)) return saveReview(storage, review);
  try {
    if (!storage || typeof storage.setItem !== "function") return false;
    var envelope = await security.encryptLocalJson(
      normalizeReview(review), REVIEW_PURPOSE, REVIEW_KEY_OPOSICIONES);
    storage.setItem(REVIEW_KEY_OPOSICIONES,
      JSON.stringify({ v: 1, encrypted: true, envelope: envelope }));
    return true;
  } catch (e) {
    return false;
  }
}

/* Lee el repaso en cualquiera de los dos formatos y migra el
   antiguo a cifrado. Devuelve { review, migrated, encrypted,
   warning }: review es la lista (o null si no se pudo leer, con el
   motivo en warning en español); migrated indica que el formato en
   claro ya se reescribió cifrado. */
async function loadReviewAsync(storage, security) {
  var out = { review: null, migrated: false, encrypted: false, warning: "" };
  try {
    if (!storage || typeof storage.getItem !== "function") {
      out.warning = "No se pudo leer tu repaso guardado en este dispositivo; empezará de cero.";
      return out;
    }
    var raw = storage.getItem(REVIEW_KEY_OPOSICIONES);
    if (!raw) { out.review = []; return out; }
    var parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      out.review = normalizeReview(parsed);
      if (hasSecurityCrypto(security)) {
        out.migrated = await saveReviewAsync(storage, out.review, security);
        out.encrypted = out.migrated;
        if (!out.migrated) {
          out.warning = "Tu repaso se ha leído, pero no se ha podido cifrar en este dispositivo; se conserva tal cual y se reintentará la próxima vez.";
        }
      }
      return out;
    }
    if (isEncryptedReview(parsed)) {
      out.encrypted = true;
      if (!hasSecurityCrypto(security)) {
        out.warning = "Tu repaso guardado está cifrado y no se puede leer sin desbloquear Mi Todo; no se ha tocado.";
        return out;
      }
      var plain = await security.decryptLocalJson(
        parsed.envelope, REVIEW_PURPOSE, REVIEW_KEY_OPOSICIONES);
      if (!Array.isArray(plain)) {
        out.warning = "Tu repaso guardado no tiene un formato válido; empezará de cero y no se ha tocado lo guardado.";
        return out;
      }
      out.review = normalizeReview(plain);
      return out;
    }
    out.warning = "No se pudo leer tu repaso guardado en este dispositivo; empezará de cero.";
    return out;
  } catch (e) {
    out.review = null;
    out.warning = out.encrypted
      ? "No se pudo descifrar tu repaso guardado (puede que la clave haya cambiado al restaurar o recrear la protección); empezará de cero y lo guardado no se ha tocado."
      : "No se pudo leer tu repaso guardado en este dispositivo; empezará de cero.";
    return out;
  }
}

/* Declaración honesta de alcance de la copia: el repaso vive en
   localStorage cifrado con la clave de esta instalación y las
   puntuaciones/palabra diaria en localStorage de este dispositivo;
   ninguno entra en la copia cifrada ni en las instantáneas. */
var REVIEW_BACKUP_NOTE = "Tu lista de repaso de oposiciones, tus mejores puntuaciones " +
  "y tu partida de la palabra diaria (en Juegos) viven solo en este dispositivo: " +
  "no entran en la copia cifrada ni en las instantáneas automáticas. Si cambias de " +
  "iPhone o recreas la protección, el repaso y las puntuaciones empezarán de cero.";

var reviewMigrationChain = Promise.resolve();

/* migrateReviewEncryption(storage?, security?): cifra el repaso
   antiguo en claro (array JSON de test.105) si aún existe, para
   llamarla al desbloquear la app sin esperar a abrir el Quiz
   (auditoría 4, seguridad E-2). Idempotente: si ya está cifrado o
   no hay repaso, no toca nada. Sin MiDiaSecurity o si cifrar/guardar
   falla, NO cae a claro ni borra lo guardado: devuelve un aviso en
   español en `warning` para mostrarlo. Sin argumentos usa
   localStorage y window.MiDiaSecurity. También acepta un objeto
   {storage, security}. Devuelve Promise<{migrated, encrypted,
   alreadyEncrypted, empty, warning}>. */
function migrateReviewEncryption(storage, security) {
  var store = storage, sec = security;
  if (storage && typeof storage === "object" &&
      typeof storage.getItem !== "function") {
    store = storage.storage;
    sec = storage.security || security;
  }
  if (!store && typeof localStorage !== "undefined") store = localStorage;
  if (!sec && typeof window !== "undefined" && hasSecurityCrypto(window.MiDiaSecurity)) {
    sec = window.MiDiaSecurity;
  }
  var run = reviewMigrationChain.then(async function () {
    var out = { migrated: false, encrypted: false, alreadyEncrypted: false,
      empty: false, warning: "" };
    try {
      if (!store || typeof store.getItem !== "function") {
        out.warning = "No se pudo comprobar tu repaso guardado en este dispositivo.";
        return out;
      }
      var raw = store.getItem(REVIEW_KEY_OPOSICIONES);
      if (!raw) { out.empty = true; out.encrypted = true; return out; }
      var parsed = JSON.parse(raw);
      if (isEncryptedReview(parsed)) {
        out.encrypted = true; out.alreadyEncrypted = true; return out;
      }
      if (!Array.isArray(parsed)) {
        out.warning = "Tu repaso guardado no tiene un formato válido; no se ha tocado.";
        return out;
      }
      if (!hasSecurityCrypto(sec)) {
        out.warning = "Tu repaso antiguo aún está sin cifrar y no se ha podido cifrar " +
          "porque la app no está desbloqueada; se conserva tal cual y se reintentará al desbloquear.";
        return out;
      }
      var saved = await saveReviewAsync(store, normalizeReview(parsed), sec);
      if (!saved) {
        out.warning = "No se ha podido cifrar tu repaso antiguo en este dispositivo; " +
          "se conserva tal cual y se reintentará la próxima vez que desbloquees Mi Todo.";
        return out;
      }
      out.migrated = true; out.encrypted = true;
      return out;
    } catch (e) {
      out.warning = "No se ha podido cifrar tu repaso antiguo en este dispositivo; " +
        "se conserva tal cual y se reintentará la próxima vez que desbloquees Mi Todo.";
      return out;
    }
  });
  reviewMigrationChain = run.then(function () {}, function () {});
  return run;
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
  mode: "general",
  category: "Todas",
  block: "todos",
  questions: [],
  index: 0,
  score: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
  answered: false,
  chosen: -1,
  finished: false,
  gameKind: "partida",
  best: null,
  bestOposiciones: null,
  reviewOposiciones: [],
  reviewNote: "",
  reviewWarning: "",
  reviewLoading: false,
  reviewUnreadable: false,
  audio: { kind: "", chunks: [], index: 0, playing: false, paused: false, rate: 1, voiceURI: "", status: "", error: "" }
};
var reviewWriteChain = Promise.resolve();

/* MiDiaSecurity de la app (cifrado con la clave de la sesión) o el
   inyectado en deps para las pruebas. Sin él no hay clave y se usa
   el formato antiguo en claro, como antes. */
function securityHook() {
  if (hasSecurityCrypto(api.security)) return api.security;
  if (typeof window !== "undefined" && hasSecurityCrypto(window.MiDiaSecurity)) {
    return window.MiDiaSecurity;
  }
  return null;
}

function currentBest() {
  return state.mode === "oposiciones" ? state.bestOposiciones : state.best;
}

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
  if (state.mode === "oposiciones") state.bestOposiciones = score;
  else state.best = score;
  if (api.onBestScore) {
    try {
      var r = api.onBestScore({ points: score.points, correct: score.correct, date: score.date || "", mode: state.mode });
      if (r && typeof r.catch === "function") r.catch(function () { /* guardar es opcional; no bloquea el juego */ });
    } catch (e) { /* guardar es opcional; no bloquea el juego */ }
    return;
  }
  try {
    if (typeof localStorage !== "undefined") saveBestScore(localStorage, score, state.mode);
  } catch (e) { /* sin almacenamiento local, la puntuación solo vive en la sesión */ }
}

/* Guarda la lista de repaso: en la colección cifrada si la app pasa
   onReviewOposiciones y, si no, en localStorage cifrado con la
   clave de la sesión (saveReviewAsync). Las escrituras se encadenan
   para que dos respuestas seguidas no se pisen fuera de orden. Si
   lo guardado estaba cifrado y no se pudo leer, no se sobrescribe:
   el repaso de esta sesión no destruye el anterior. Si no se puede
   guardar, se avisa en español y la lista sigue viva en la sesión. */
function persistReview() {
  if (api.onReviewOposiciones) {
    try {
      var r = api.onReviewOposiciones(state.reviewOposiciones.map(function (entry) {
        return { id: entry.id, fails: entry.fails };
      }));
      if (r && typeof r.catch === "function") {
        r.catch(function () {
          toast("No se pudo guardar tu repaso de oposiciones; seguirá activo en esta sesión.");
        });
      }
    } catch (e) {
      toast("No se pudo guardar tu repaso de oposiciones; seguirá activo en esta sesión.");
    }
    return;
  }
  if (state.reviewUnreadable) {
    toast("Tu repaso guardado no se pudo leer y no se sobrescribirá; el de esta sesión seguirá activo hasta cerrar.");
    return;
  }
  if (typeof localStorage === "undefined") {
    toast("No se pudo guardar tu repaso de oposiciones en este dispositivo; seguirá activo en esta sesión.");
    return;
  }
  var snapshot = state.reviewOposiciones.map(function (entry) {
    return { id: entry.id, fails: entry.fails };
  });
  var security = securityHook();
  reviewWriteChain = reviewWriteChain.then(function () {
    return saveReviewAsync(localStorage, snapshot, security);
  }).then(function (saved) {
    if (!saved) {
      toast("No se pudo guardar tu repaso de oposiciones en este dispositivo; seguirá activo en esta sesión.");
    }
  }).catch(function () {
    toast("No se pudo guardar tu repaso de oposiciones en este dispositivo; seguirá activo en esta sesión.");
  });
}

function startGame(kind) {
  state.gameKind = kind || "partida";
  var picked;
  if (state.mode === "oposiciones" && state.gameKind === "tema1-10") {
    picked = pickTema1(10, null, state.reviewOposiciones, false);
  } else if (state.mode === "oposiciones" && state.gameKind === "tema1-80") {
    picked = pickTema1(80, null, state.reviewOposiciones, false);
  } else if (state.mode === "oposiciones" && state.gameKind === "tema1-repaso") {
    picked = pickTema1(80, null, state.reviewOposiciones, true);
  } else if (state.mode === "oposiciones") {
    picked = pickOposiciones(QUESTIONS_PER_GAME, state.block, null, state.reviewOposiciones);
  } else {
    picked = pickQuestions(QUESTIONS_PER_GAME, state.category);
  }
  state.questions = picked.map(function (q) { return shuffleOptions(q); });
  state.index = 0;
  state.score = 0;
  state.correct = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.answered = false;
  state.chosen = -1;
  state.finished = false;
  state.reviewNote = "";
}

function bestText() {
  var best = currentBest();
  if (!best) return "Sin partidas todavía";
  return best.points + " puntos · " + best.correct + " aciertos";
}

/* Línea de repaso espaciado de la pantalla inicial de oposiciones:
   declara cuántas preguntas falladas quedan por repasar. */
function reviewText() {
  var pending = state.reviewOposiciones.length;
  var html = "";
  if (state.reviewLoading) {
    return "<p class=\"muted quiz-review-pending\">🔁 Cargando tu repaso cifrado…</p>";
  }
  if (state.reviewWarning) {
    html += "<p class=\"muted quiz-review-warning\">⚠️ " + esc(state.reviewWarning) + "</p>";
  }
  if (pending > 0) {
    html += "<p class=\"muted quiz-review-pending\">🔁 Repaso espaciado: te quedan <b>" + pending +
      (pending === 1 ? " pregunta fallada" : " preguntas falladas") +
      " por repasar</b>. Saldrán primero en tus próximas partidas de oposiciones (según el bloque elegido) hasta que las aciertes.</p>";
  } else {
    html += "<p class=\"muted quiz-review-pending\">🔁 Repaso espaciado: no tienes preguntas pendientes. Las que falles volverán en próximas partidas hasta que las aciertes.</p>";
  }
  return html;
}

function categoryOptions(selected) {
  return ["Todas"].concat(CATEGORIES).map(function (c) {
    return "<option value=\"" + esc(c) + "\"" + (c === selected ? " selected" : "") + ">" + esc(c) + "</option>";
  }).join("");
}

function blockOptions(selected) {
  var all = [{ id: "todos", label: "Todos los temas (1-72)" }].concat(BLOCKS);
  return all.map(function (b) {
    return "<option value=\"" + esc(b.id) + "\"" + (b.id === selected ? " selected" : "") + ">" + esc(b.label) + "</option>";
  }).join("");
}

function modeButtons() {
  var modes = [
    { id: "general", label: "🌍 Cultura general" },
    { id: "oposiciones", label: "📚 Oposiciones · Lengua y Literatura" }
  ];
  return "<div class=\"quiz-modes\" role=\"group\" aria-label=\"Modo de juego\">" + modes.map(function (m) {
    var active = state.mode === m.id;
    return "<button type=\"button\" class=\"btn " + (active ? "primary" : "secondary") +
      " quiz-mode-btn\" data-quiz-mode=\"" + m.id + "\" aria-pressed=\"" + (active ? "true" : "false") +
      "\" style=\"min-height:44px;font-size:15px\">" + esc(m.label) + "</button>";
  }).join("") + "</div>";
}


var AUDIO_KEY_TEMA1 = "mi-dia-quiz-audio-tema1";
function audioChunksFor(kind) {
  var paras = [];
  if (kind === "resumen") {
    paras = ["Tema 1. Resumen de cuatro páginas para escuchar, con introducción, conclusión y referencias bibliográficas."].concat(TEMA1_RESUMEN_AUDIO);
  } else if (kind === "preguntas") {
    paras.push("Tema 1. Preguntas para escuchar. Primero las ochenta preguntas tipo test, con sus opciones. Después las veinte de desarrollo corto.");
    PILOT_TEMA1_TEST.forEach(function (q, i) {
      paras.push("Pregunta tipo test " + (i + 1) + ", apartado " + q.apartado + ". " + q.q +
        " Opción a. " + q.options[0] + " Opción b. " + q.options[1] +
        " Opción c. " + q.options[2] + " Opción d. " + q.options[3]);
    });
    PILOT_TEMA1_DEV.forEach(function (q, i) {
      paras.push("Pregunta de desarrollo corto " + (i + 1) + ", apartado " + q.apartado + ". " + q.q);
    });
  } else if (kind === "respuestas") {
    paras.push("Tema 1. Respuestas, justificación y explicación de fallo. Primero las ochenta respuestas tipo test. Después las veinte respuestas modelo de desarrollo corto.");
    PILOT_TEMA1_TEST.forEach(function (q, i) {
      paras.push("Respuesta tipo test " + (i + 1) + ", apartado " + q.apartado +
        ". La respuesta correcta es la opción " + "abcd"[q.answer] + ". " + q.options[q.answer] +
        " Justificación. " + q.explanation +
        " Si fallaste, compara tu opción con esta justificación y quédate con la idea clave del apartado " + q.apartado + ".");
    });
    PILOT_TEMA1_DEV.forEach(function (q, i) {
      paras.push("Respuesta de desarrollo corto " + (i + 1) + ", apartado " + q.apartado + ". " + q.q +
        " Respuesta modelo. " + q.model + " Puntos clave. " + q.points.join(" "));
    });
  }
  var chunks = [];
  paras.forEach(function (para) {
    var parts = String(para).match(/[^.!?;,]+[.!?;,]+["»)]?\s*|[^.!?;,]+$/g) || [para];
    var cur = "";
    var safeParts = [];
    parts.forEach(function (part) {
      while (part.length > 260) {
        var cut = part.lastIndexOf(" ", 260);
        if (cut < 80) cut = 260;
        safeParts.push(part.slice(0, cut));
        part = part.slice(cut).trim();
      }
      if (part) safeParts.push(part);
    });
    safeParts.forEach(function (part) {
      if ((cur + part).length > 220 && cur) { chunks.push(cur.trim()); cur = part; }
      else cur += part;
    });
    if (cur.trim()) chunks.push(cur.trim());
  });
  return chunks;
}
function audioLabel(kind) {
  return kind === "resumen" ? "el resumen" : kind === "preguntas" ? "las preguntas" : "las respuestas";
}
function saveAudioPosition() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(AUDIO_KEY_TEMA1, JSON.stringify({
        kind: state.audio.kind, index: state.audio.index, rate: state.audio.rate, voiceURI: state.audio.voiceURI || ""
      }));
    }
  } catch (e) { /* la posición es una comodidad; la escucha sigue */ }
}
function loadAudioPosition() {
  try {
    if (typeof localStorage === "undefined") return;
    var raw = localStorage.getItem(AUDIO_KEY_TEMA1);
    if (!raw) return;
    var saved = JSON.parse(raw);
    if (saved && typeof saved.voiceURI === "string") state.audio.voiceURI = saved.voiceURI;
    if (saved && ["resumen", "preguntas", "respuestas"].indexOf(saved.kind) >= 0) {
      state.audio.kind = saved.kind;
      state.audio.chunks = audioChunksFor(saved.kind);
      state.audio.index = Math.max(0, Math.min(Number(saved.index) || 0, Math.max(0, state.audio.chunks.length - 1)));
      if ([0.8, 1, 1.15, 1.3].indexOf(Number(saved.rate)) >= 0) state.audio.rate = Number(saved.rate);
      if (state.audio.index > 0) state.audio.status = "Posición guardada en " + audioLabel(saved.kind) + ": fragmento " + (state.audio.index + 1) + " de " + state.audio.chunks.length + ". Pulsa Escuchar para seguir ahí.";
    }
  } catch (e) { /* posición ilegible: se empieza de cero, sin bloquear */ }
}

function spanishVoicesList(synth) {
  var voices = [];
  try { voices = synth && synth.getVoices ? synth.getVoices() : []; } catch (e) { voices = []; }
  return {
    all: voices,
    es: voices.filter(function (v) { return /^es([-_]|$)/i.test(v.lang || ""); })
  };
}
function voiceRegionLabel(lang) {
  var code = String(lang || "").replace("_", "-").toLowerCase();
  var map = {
    "es-es": "España", "es-mx": "México", "es-us": "Estados Unidos",
    "es-ar": "Argentina", "es-cl": "Chile", "es-co": "Colombia",
    "es-pe": "Perú", "es-ve": "Venezuela", "es-419": "Latinoamérica"
  };
  return map[code] || code;
}
function voiceLabel(v) {
  var name = String((v && v.name) || "Voz en español");
  var known = {
    "Mónica": "femenina", "Monica": "femenina", "Paulina": "femenina",
    "Marisol": "femenina", "Lucía": "femenina", "Lucia": "femenina",
    "Jorge": "masculina", "Diego": "masculina", "Carlos": "masculina",
    "Juan": "masculina"
  };
  var first = name.split(/[\s(]/)[0];
  return name + " · " + voiceRegionLabel(v && v.lang) + (known[first] ? " · " + known[first] : "");
}
function spanishVoice(synth) {
  var found = spanishVoicesList(synth);
  var chosen = null;
  if (state.audio.voiceURI) {
    chosen = found.es.find(function (v) { return (v.voiceURI || v.name) === state.audio.voiceURI; }) || null;
  }
  if (!chosen) chosen = found.es.find(function (v) { return /^es[-_]ES$/i.test(v.lang || ""); }) || found.es[0] || null;
  return { voice: chosen, any: found.all.length > 0, es: found.es };
}
function speakAudioChunk() {
  var synth = (typeof window !== "undefined" && window.speechSynthesis) ? window.speechSynthesis : null;
  if (!synth || typeof SpeechSynthesisUtterance !== "function") {
    state.audio.playing = false; state.audio.paused = false;
    state.audio.error = "Este navegador no puede leer en voz alta. Prueba con Safari actualizado en tu iPhone.";
    render(); return;
  }
  var found = spanishVoice(synth);
  if (found.any && !found.voice) {
    state.audio.playing = false; state.audio.paused = false;
    state.audio.error = "No hay una voz en español en este dispositivo. Añádela en Ajustes de iOS, Accesibilidad, Contenido leído, Voces, Español, y vuelve a intentarlo.";
    render(); return;
  }
  if (state.audio.index >= state.audio.chunks.length) {
    state.audio.playing = false; state.audio.paused = false; state.audio.index = 0;
    state.audio.status = "Has terminado de escuchar " + audioLabel(state.audio.kind) + ".";
    saveAudioPosition(); render(); return;
  }
  var utter = new SpeechSynthesisUtterance(state.audio.chunks[state.audio.index]);
  utter.lang = "es-ES";
  if (found.voice) utter.voice = found.voice;
  utter.rate = state.audio.rate;
  utter.onend = function () {
    if (!state.audio.playing || state.audio.paused) return;
    state.audio.index++;
    saveAudioPosition();
    if (state.audio.index % 5 === 0) render();
    speakAudioChunk();
  };
  utter.onerror = function (ev) {
    if (ev && (ev.error === "canceled" || ev.error === "interrupted")) return;
    state.audio.playing = false; state.audio.paused = false;
    state.audio.error = "La voz se ha interrumpido. Pulsa Escuchar para seguir desde la posición guardada.";
    saveAudioPosition(); render();
  };
  state.audio.status = "Escuchando " + audioLabel(state.audio.kind) + ": fragmento " + (state.audio.index + 1) + " de " + state.audio.chunks.length + ". Si bloqueas la pantalla, iOS puede pausar la voz; la posición queda guardada.";
  synth.speak(utter);
}
function playAudio(kind) {
  var synth = (typeof window !== "undefined" && window.speechSynthesis) ? window.speechSynthesis : null;
  if (!synth) {
    state.audio.error = "Este navegador no puede leer en voz alta. Prueba con Safari actualizado en tu iPhone.";
    render(); return;
  }
  if (state.audio.kind !== kind) {
    state.audio.kind = kind;
    state.audio.chunks = audioChunksFor(kind);
    state.audio.index = 0;
  }
  if (!state.audio.chunks.length) state.audio.chunks = audioChunksFor(kind);
  state.audio.error = "";
  state.audio.playing = true;
  state.audio.paused = false;
  synth.cancel();
  saveAudioPosition();
  render();
  speakAudioChunk();
}
function pauseAudio() {
  var synth = (typeof window !== "undefined" && window.speechSynthesis) ? window.speechSynthesis : null;
  if (!state.audio.playing) return;
  if (state.audio.paused) {
    state.audio.paused = false;
    if (synth && synth.resume) synth.resume();
    state.audio.status = "Escuchando " + audioLabel(state.audio.kind) + ": fragmento " + (state.audio.index + 1) + " de " + state.audio.chunks.length + ".";
  } else {
    state.audio.paused = true;
    if (synth && synth.pause) synth.pause();
    state.audio.status = "Pausa en " + audioLabel(state.audio.kind) + ": fragmento " + (state.audio.index + 1) + " de " + state.audio.chunks.length + ". La posición queda guardada.";
    saveAudioPosition();
  }
  render();
}
function stopAudio(keepStatus) {
  var synth = (typeof window !== "undefined" && window.speechSynthesis) ? window.speechSynthesis : null;
  state.audio.playing = false;
  state.audio.paused = false;
  if (synth) synth.cancel();
  if (!keepStatus && state.audio.kind) {
    state.audio.status = "Parado. Posición guardada en " + audioLabel(state.audio.kind) + ": fragmento " + (state.audio.index + 1) + " de " + state.audio.chunks.length + ".";
  }
  saveAudioPosition();
}

function voiceSelectHtml() {
  var synth = (typeof window !== "undefined" && window.speechSynthesis) ? window.speechSynthesis : null;
  var found = spanishVoicesList(synth);
  var options = "<option value=\"\"" + (!state.audio.voiceURI ? " selected" : "") + ">Automática (voz en español del sistema)</option>" +
    found.es.map(function (v) {
      var value = v.voiceURI || v.name;
      return "<option value=\"" + esc(value) + "\"" + (state.audio.voiceURI === value ? " selected" : "") + ">" + esc(voiceLabel(v)) + "</option>";
    }).join("");
  var help = "";
  if (found.all.length && !found.es.length) {
    help = "<small>⚠️ No hay ninguna voz en español en este dispositivo. Descárgala en Ajustes del iPhone → Accesibilidad → Contenido leído → Voces → Español.</small>";
  } else if (found.es.length <= 1) {
    help = "<small>Tu dispositivo ofrece " + found.es.length + " voz en español. Para descargar más voces: Ajustes del iPhone → Accesibilidad → Contenido leído → Voces → Español; las que descargues aparecerán aquí.</small>";
  } else {
    help = "<small>Hay " + found.es.length + " voces en español en tu dispositivo. Puedes cambiarla mientras escuchas: se repite el fragmento actual y no pierdes la posición.</small>";
  }
  return "<div class=\"field\"><label for=\"quizAudioVoice\">Voz en español</label>" +
    "<select id=\"quizAudioVoice\" style=\"font-size:16px;min-height:44px\">" + options + "</select>" + help + "</div>";
}
/* Patrón visual de resúmenes (Josemi, 2026-12-22): apartados en negrita y
   referencias bibliográficas internas (autores y años) en color cálido. */
var RESUMEN_AUTORES = ["Ángel Alonso Cortés","Alonso Cortés","J. Dubois","Dubois","Martínez Celdrán","Dell Hymes","Hymes","Chomsky","Sapir","Bühler","Jakobson","Saussure","Coseriu","Eco","Martinet","Grice","Lyons","Berlo","Caravedo","Hochkett","Humboldt","Levin","Serrano","Whitney"];
function colorCitas(text) {
  var out = esc(text);
  RESUMEN_AUTORES.forEach(function (a) {
    out = out.split(a).join('<span class="ref-cita">' + a + '</span>');
  });
  return out.replace(/(\(\d{4}(?:-\d{4})?\))/g, '<span class="ref-cita">$1</span>');
}
function resumenHtml() {
  return TEMA1_RESUMEN_AUDIO.map(function (p, i) {
    if (i === 0) return '<h4 class="resumen-titulo">' + esc(p) + '</h4>';
    var m = p.match(/^(Introducción|Conclusión|Referencias bibliográficas|A\.\d|A|B|C\.\d|C)\.\s+(?:([^.]{3,80})\.\s+)?/);
    if (m) {
      var head = m[1] + '.' + (m[2] ? ' ' + m[2] + '.' : '');
      var rest = p.slice(m[0].length);
      return '<h4 class="resumen-apartado">' + esc(head) + '</h4>' +
        (rest ? '<p class="resumen-p">' + colorCitas(rest) + '</p>' : '');
    }
    return '<p class="resumen-p">' + colorCitas(p) + '</p>';
  }).join('');
}
function resumenCard() {
  return '<section class="card"><h3>📖 Leer el resumen del tema 1</h3>' +
    '<p class="muted">Resumen de 4 páginas con introducción, conclusión y referencias bibliográficas. Los apartados van en negrita y las referencias internas (autores y años) en color, igual que en el PDF.</p>' +
    '<details><summary style="min-height:44px;cursor:pointer"><b>Desplegar el resumen completo</b></summary>' +
    resumenHtml() + '</details></section>';
}
function audioCard() {
  var a = state.audio;
  var rates = [0.8, 1, 1.15, 1.3].map(function (r) {
    return "<option value=\"" + r + "\"" + (a.rate === r ? " selected" : "") + ">" + String(r).replace(".", ",") + "×</option>";
  }).join("");
  return "<section class=\"card\"><h3>🎧 Escuchar el tema 1</h3>" +
    "<p class=\"muted\">Todo se lee con la voz en español de tu dispositivo, sin salir del iPhone. Puedes escuchar el resumen, las 100 preguntas con sus opciones y las 100 respuestas con justificación y explicación de fallo. La posición se guarda en este dispositivo. Si bloqueas la pantalla, iOS puede pausar la voz.</p>" +
    "<div class=\"toolbar\" style=\"flex-wrap:wrap;gap:8px\">" +
    "<button type=\"button\" class=\"btn primary\" data-quiz-action=\"audio-resumen\" style=\"min-height:44px\">▶ Escuchar resumen</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-quiz-action=\"audio-preguntas\" style=\"min-height:44px\">▶ Escuchar preguntas</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-quiz-action=\"audio-respuestas\" style=\"min-height:44px\">▶ Escuchar respuestas</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-quiz-action=\"audio-pause\" style=\"min-height:44px\"" + (a.playing ? "" : " disabled") + ">" + (a.paused ? "▶ Seguir" : "⏸ Pausar") + "</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-quiz-action=\"audio-stop\" style=\"min-height:44px\"" + (a.playing ? "" : " disabled") + ">⏹ Parar</button>" +
    "</div>" +
    "<div class=\"form-grid\"><div class=\"field\"><label for=\"quizAudioRate\">Velocidad de la voz</label>" +
    "<select id=\"quizAudioRate\" style=\"font-size:16px;min-height:44px\">" + rates + "</select></div>" +
    voiceSelectHtml() + "</div>" +
    (a.error ? "<p class=\"muted\" role=\"alert\">⚠️ " + esc(a.error) + "</p>" : "") +
    (a.status ? "<p class=\"muted\">" + esc(a.status) + "</p>" : "") +
    "<h4>Tema extenso en Audiolibro</h4>" +
    "<p class=\"muted\">Tu temario completo no se sube a la app pública: añádelo tú en Audiolibro con «＋ Añadir PDF» y quedará cifrado solo en tu iPhone, con su posición de escucha.</p>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn secondary\" data-go=\"audiolibro\" style=\"min-height:44px\">🎧 Abrir Audiolibro y añadir el PDF del tema</button></div>" +
    "</section>";
}

function tema1Buttons() {
  var failed = state.reviewOposiciones.filter(function (e) { return e.id.indexOf("op1p-") === 0; }).length;
  return "<div class=\"quiz-tema1\" style=\"margin-top:14px\"><h4>Tema 1 completo · 80 test + 20 desarrollo</h4>" +
    "<p class=\"muted\">Responde tocando una opción: la app corrige al momento, marca la correcta, explica y guarda tus falladas para repasarlas.</p>" +
    "<div class=\"toolbar\" style=\"flex-wrap:wrap;gap:8px\">" +
    "<button type=\"button\" class=\"btn secondary\" data-quiz-action=\"start-tema1-10\" style=\"min-height:44px\">Practicar tema 1 · 10 preguntas</button>" +
    "<button type=\"button\" class=\"btn primary\" data-quiz-action=\"start-tema1-80\" style=\"min-height:44px\">Examen tema 1 · 80 preguntas</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-quiz-action=\"start-tema1-repaso\" style=\"min-height:44px\"" + (failed ? "" : " disabled") + ">Repasar falladas del tema 1 (" + failed + ")</button>" +
    "</div></div>";
}

function render() {
  if (!rootEl) return;
  var html = "";
  var opos = state.mode === "oposiciones";
  html += "<div class=\"section-head\"><div><h2>❓ Quiz</h2><p>" +
    (opos ? "Repasa de memoria los 72 temas de Lengua Castellana y Literatura"
          : "Pon a prueba tu cultura general en partidas de 10 preguntas") +
    "</p></div></div>";
  if (!state.questions.length || state.finished) html += modeButtons();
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
        "<p>" + esc(resultMessage(state.correct, total, state.mode)) + "</p>" +
        (state.gameKind === "tema1-80" ? "<p><b>Nota del examen del tema 1: " + state.correct + " de " + total + " (" + Math.round((state.correct / total) * 100) + " %).</b> Las falladas quedan en tu repaso.</p>" : "") +
        "<div class=\"stats-grid\" style=\"margin-top:12px\">" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">⭐</span><small>Puntos</small><strong>" + state.score + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">✅</span><small>Aciertos</small><strong>" + state.correct + " de " + total + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">🔥</span><small>Mejor racha</small><strong>" + state.bestStreak + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">🏆</span><small>Mejor puntuación</small><strong style=\"font-size:15px\">" + esc(bestText()) + "</strong></div>" +
        "</div></section>";
    }
    html += "<section class=\"card\"><h3>🎲 Nueva partida</h3>" +
      "<p class=\"muted\">10 preguntas con 4 opciones cada una. Acertar vale 10 puntos, y cada acierto seguido suma 2 puntos extra de racha (hasta +10)." +
      (opos ? " Banco de oposiciones: " + OPOS_QUESTIONS.length + " preguntas (4 por cada uno de los 72 temas, más 80 del tema 1 desde tu temario), con explicación para memorizar."
            : " Banco de cultura general: " + QUESTIONS.length + " preguntas en " + CATEGORIES.length + " categorías.") + "</p>" +
      (opos
        ? "<div class=\"form-grid\"><div class=\"field\"><label for=\"quizBlock\">Bloque de temas</label>" +
          "<select id=\"quizBlock\" class=\"quiz-select\" style=\"font-size:16px;min-height:44px\">" + blockOptions(state.block) + "</select></div></div>"
        : "<div class=\"form-grid\"><div class=\"field\"><label for=\"quizCategory\">Categoría</label>" +
          "<select id=\"quizCategory\" class=\"quiz-select\" style=\"font-size:16px;min-height:44px\">" + categoryOptions(state.category) + "</select></div></div>") +
      (opos ? reviewText() : "") +
      "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary quiz-start-btn\" data-quiz-action=\"start\" style=\"min-height:44px\">Empezar partida</button></div>" +
      (opos ? tema1Buttons() : "") +
      "</section>";
    if (opos) {
      html += audioCard();
      html += resumenCard();
      html += "<section class=\"card\"><h3>✍️ Desarrollo corto · Tema 1 (20 preguntas)</h3>" +
        "<p class=\"muted\">20 preguntas concretas de tu temario. Piensa tu respuesta en pocas líneas y despliega la respuesta modelo con sus puntos clave para autoevaluarte.</p>" +
        PILOT_TEMA1_DEV.map(function (t, i) {
          return "<details style=\"margin:10px 0\"><summary style=\"min-height:44px;cursor:pointer\"><b>" + (i + 1) + ". (" + esc(t.apartado) + ")</b> " + esc(t.q) + "</summary>" +
            "<p style=\"margin:8px 0\">" + esc(t.model) + "</p><ul>" +
            t.points.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul></details>";
        }).join("") + "</section>";
    }
    html += "<section class=\"card\"><h3>Privacidad</h3>" +
      "<p class=\"muted\">El juego es solo tuyo y no sale de este dispositivo: tu lista de repaso de oposiciones (solo los identificadores de las preguntas falladas y cuántas veces) se guarda cifrada con tu clave, y las mejores puntuaciones se guardan sin cifrar en este dispositivo. " + esc(REVIEW_BACKUP_NOTE) + " Nada se envía a ningún servidor.</p></section>";
    rootEl.innerHTML = html;
    return;
  }

  /* Pregunta en curso. */
  var q = state.questions[state.index];
  var progress = Math.round(((state.index) / state.questions.length) * 100);
  var qLabel = q.topic ? "Tema " + q.topic + (q.apartado ? " · Apartado " + q.apartado : "") + " · " + q.topicTitle : q.category;
  html += "<section class=\"card\"><h3>Pregunta " + (state.index + 1) + " de " + state.questions.length + " · " + esc(qLabel) + "</h3>" +
    "<div class=\"progress\" style=\"margin-bottom:14px\"><span style=\"width:" + progress + "%\"></span></div>" +
    "<p style=\"font-size:16px;line-height:1.5\"><b>" + esc(q.q) + "</b></p>" +
    "<div class=\"list\">";
  q.options.forEach(function (opt, i) {
    var cls = "btn secondary quiz-option-btn";
    var style = "text-align:left;justify-content:flex-start;width:100%;padding:13px 16px;font-size:15px;min-height:44px;";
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
    html += "<p class=\"muted quiz-feedback\" style=\"margin-top:12px\">" +
      (state.chosen === q.answer
        ? "¡Correcto! " + (state.streak > 1 ? "Llevas una racha de " + state.streak + " aciertos seguidos. 🔥" : "Buen comienzo.")
        : "La respuesta correcta era: «" + esc(q.options[q.answer]) + "».") +
      "</p>";
    if (q.topic) {
      html += "<div class=\"quiz-explanation\" style=\"margin-top:10px;padding:12px 14px;border-radius:12px\">" +
        "<p style=\"margin:0\"><b>Tema " + q.topic + " · " + esc(q.topicTitle) + "</b></p>" +
        "<p class=\"muted\" style=\"margin:6px 0 0\">" + esc(q.explanation || "") + "</p>" +
        (state.reviewNote ? "<p class=\"muted quiz-review-note\" style=\"margin:6px 0 0\">" + esc(state.reviewNote) + "</p>" : "") +
        "</div>";
    }
    html += "<div class=\"toolbar\" style=\"margin-top:12px\"><button type=\"button\" class=\"btn primary quiz-next-btn\" data-quiz-action=\"" + (last ? "finish" : "next") + "\" style=\"min-height:44px\">" +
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
  state.reviewNote = "";
  if (state.mode === "oposiciones" && q.topic) {
    var wasPending = state.reviewOposiciones.some(function (entry) { return entry.id === q.id; });
    state.reviewOposiciones = updateReview(state.reviewOposiciones, q.id, result.correct);
    persistReview();
    if (!result.correct) {
      state.reviewNote = "🔁 Esta pregunta queda en tu repaso: volverá en próximas partidas hasta que la aciertes. Te quedan " +
        state.reviewOposiciones.length + " por repasar.";
    } else if (wasPending) {
      state.reviewNote = "🔁 ¡La has sacado de tu repaso! Te quedan " +
        state.reviewOposiciones.length + " por repasar.";
    }
  }
  render();
}

function next() {
  if (!state.answered) return;
  state.index++;
  state.answered = false;
  state.chosen = -1;
  state.reviewNote = "";
  render();
}

function finish() {
  if (!state.answered) return;
  state.finished = true;
  var score = { points: state.score, correct: state.correct, date: todayIso() };
  if (state.questions.length === QUESTIONS_PER_GAME && isBetterQuizScore(score, currentBest())) {
    persistBest(score);
    toast("¡Nueva mejor puntuación en el Quiz" +
      (state.mode === "oposiciones" ? " de oposiciones" : "") +
      ": " + score.points + " puntos con " + score.correct + " aciertos!");
  }
  render();
}

/* ---------- Eventos ---------- */
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-quiz-option],[data-quiz-action],[data-quiz-mode]") : null;
  if (!t) return;
  var mode = t.getAttribute("data-quiz-mode");
  if (mode) {
    if (MODES.indexOf(mode) < 0 || mode === state.mode) return;
    state.mode = mode;
    state.questions = [];
    state.finished = false;
    state.index = 0; state.score = 0; state.correct = 0;
    state.streak = 0; state.bestStreak = 0;
    state.answered = false; state.chosen = -1; state.gameKind = "partida";
    render();
    return;
  }
  var option = t.getAttribute("data-quiz-option");
  if (option !== null && option !== undefined && option !== "") { answer(Number(option)); return; }
  var action = t.getAttribute("data-quiz-action");
  if (action === "audio-resumen" || action === "audio-preguntas" || action === "audio-respuestas") {
    playAudio(action.replace("audio-", "")); return;
  }
  if (action === "audio-pause") { pauseAudio(); return; }
  if (action === "audio-stop") { stopAudio(false); render(); return; }
  if (action === "start" || action === "start-tema1-10" || action === "start-tema1-80" || action === "start-tema1-repaso") {
    /* No empezar hasta leer el repaso cifrado: una partida sin él
       podría guardar una lista que pise el repaso anterior. */
    if (state.reviewLoading) { toast("Espera un instante: estamos cargando tu repaso cifrado."); return; }
    var kind = action === "start" ? "partida" : action.replace("start-", "");
    if (kind === "tema1-repaso" && !state.reviewOposiciones.some(function (e) { return e.id.indexOf("op1p-") === 0; })) {
      toast("No tienes preguntas falladas del tema 1 por repasar."); return;
    }
    startGame(kind); render();
  }
  else if (action === "next") { next(); }
  else if (action === "finish") { finish(); }
}

function onChange(e) {
  var t = e.target;
  if (!t) return;
  if (t.id === "quizCategory") {
    if (t.value !== "Todas" && CATEGORIES.indexOf(t.value) < 0) return;
    state.category = t.value;
  } else if (t.id === "quizAudioRate") {
    var rate = Number(t.value);
    if ([0.8, 1, 1.15, 1.3].indexOf(rate) < 0) return;
    state.audio.rate = rate;
    saveAudioPosition();
    if (state.audio.playing && !state.audio.paused) playAudio(state.audio.kind);
  } else if (t.id === "quizAudioVoice") {
    state.audio.voiceURI = t.value || "";
    saveAudioPosition();
    if (state.audio.playing) playAudio(state.audio.kind);
    else render();
  } else if (t.id === "quizBlock") {
    var ok = t.value === "todos" || BLOCKS.some(function (b) { return b.id === t.value; });
    if (!ok) return;
    state.block = t.value;
  }
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("quiz-root");
  state.mode = "general";
  state.category = "Todas";
  state.block = "todos";
  state.questions = [];
  state.index = 0;
  state.score = 0;
  state.correct = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.answered = false;
  state.chosen = -1;
  state.finished = false;
  state.gameKind = "partida";
  state.best = null;
  state.bestOposiciones = null;
  state.reviewOposiciones = [];
  state.reviewNote = "";
  state.reviewWarning = "";
  state.reviewLoading = false;
  state.reviewUnreadable = false;
  if (api.bestScore && Number.isFinite(api.bestScore.points) && Number.isFinite(api.bestScore.correct)) {
    state.best = { points: api.bestScore.points, correct: api.bestScore.correct, date: api.bestScore.date || "" };
  } else {
    try {
      if (typeof localStorage !== "undefined") state.best = loadBestScore(localStorage);
    } catch (e) { state.best = null; }
  }
  if (api.bestScoreOposiciones && Number.isFinite(api.bestScoreOposiciones.points) && Number.isFinite(api.bestScoreOposiciones.correct)) {
    state.bestOposiciones = { points: api.bestScoreOposiciones.points, correct: api.bestScoreOposiciones.correct, date: api.bestScoreOposiciones.date || "" };
  } else {
    try {
      if (typeof localStorage !== "undefined") state.bestOposiciones = loadBestScore(localStorage, "oposiciones");
    } catch (e) { state.bestOposiciones = null; }
  }
  if (Array.isArray(api.reviewOposiciones)) {
    state.reviewOposiciones = normalizeReview(api.reviewOposiciones);
  } else if (typeof localStorage !== "undefined") {
    /* Lectura asíncrona: descifra el formato nuevo o migra el
       antiguo en claro a cifrado en la misma clave. Mientras carga,
       la pantalla lo declara y no se puede empezar partida. Si no
       se puede leer, se avisa en pantalla y lo guardado no se pisa.
       En entornos sin localStorage (pruebas) no hay aviso. */
    state.reviewLoading = true;
    var mountedRoot = root;
    loadReviewAsync(localStorage, securityHook()).then(function (result) {
      state.reviewLoading = false;
      if (result.review === null) {
        state.reviewOposiciones = [];
        state.reviewUnreadable = true;
        state.reviewWarning = result.warning ||
          "No se pudo leer tu repaso guardado en este dispositivo; empezará de cero.";
      } else {
        state.reviewOposiciones = result.review;
        if (result.warning) state.reviewWarning = result.warning;
      }
      if (rootEl === mountedRoot) render();
    }).catch(function () {
      state.reviewLoading = false;
      state.reviewOposiciones = [];
      state.reviewUnreadable = true;
      state.reviewWarning = "No se pudo leer tu repaso guardado en este dispositivo; empezará de cero.";
      if (rootEl === mountedRoot) render();
    });
  }
  loadAudioPosition();
  if (typeof window !== "undefined" && window.addEventListener && !window._quizAudioStopBound) {
    window.addEventListener("mi-todo:stop-speech", function () { stopAudio(true); });
    if (window.speechSynthesis && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener("voiceschanged", function () {
        if (rootEl && rootEl.isConnected && state.mode === "oposiciones") render();
      });
    }
    window._quizAudioStopBound = true;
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
  pickOposiciones: pickOposiciones,
  pickTema1: pickTema1,
  shuffleOptions: shuffleOptions,
  scoreAnswer: scoreAnswer,
  resultMessage: resultMessage,
  isBetterQuizScore: isBetterQuizScore,
  loadBestScore: loadBestScore,
  saveBestScore: saveBestScore,
  normalizeReview: normalizeReview,
  updateReview: updateReview,
  loadReview: loadReview,
  saveReview: saveReview,
  loadReviewAsync: loadReviewAsync,
  saveReviewAsync: saveReviewAsync,
  migrateReviewEncryption: migrateReviewEncryption,
  REVIEW_BACKUP_NOTE: REVIEW_BACKUP_NOTE,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { CATEGORIES: CATEGORIES, QUESTIONS: QUESTIONS, OPOS_QUESTIONS: OPOS_QUESTIONS,
    TOPICS: TOPICS, BLOCKS: BLOCKS, MODES: MODES, PILOT_TEMA1_TEST: PILOT_TEMA1_TEST, PILOT_TEMA1_DEV: PILOT_TEMA1_DEV, TEMA1_RESUMEN_AUDIO: TEMA1_RESUMEN_AUDIO, audioChunksFor: audioChunksFor, voiceLabel: voiceLabel,
    QUESTIONS_PER_GAME: QUESTIONS_PER_GAME, BEST_KEY: BEST_KEY, BEST_KEY_OPOSICIONES: BEST_KEY_OPOSICIONES,
    REVIEW_KEY_OPOSICIONES: REVIEW_KEY_OPOSICIONES }
});

})();
