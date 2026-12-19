/* Mi Todo — Quiz de preguntas: cultura general y oposiciones.
   Partidas de 10 preguntas originales escritas para esta app, en
   español, con 4 opciones y exactamente una correcta. Hay categorías,
   puntuación con bonus por racha y resultado final.
   Modo Oposiciones: preguntas de memoria de Lengua Castellana y
   Literatura etiquetadas con el número de tema del temario oficial
   estatal de 72 temas (Orden de 9 de septiembre de 1993, BOE núm. 226,
   de 21 de septiembre de 1993, anexo III), con explicación breve tras
   responder para memorizar. Las preguntas son originales, escritas
   para esta app a partir de ese temario; no se ha copiado ningún
   banco de terceros.
   Privacidad (LOPD): todo es local. La mejor puntuación de cada modo
   se guarda, si el coordinador lo conecta, en la colección cifrada de
   la app mediante las deps onBestScore/bestScore (onBestScore recibe
   también el campo `mode`: "general" u "oposiciones"; bestScore es la
   de cultura general y bestScoreOposiciones la de oposiciones); si no
   se pasa ese callback, se guarda en localStorage con las claves
   "mi-dia-quiz-best" y "mi-dia-quiz-best-oposiciones" de este
   dispositivo. Nada se envía a ningún servidor: el módulo no hace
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
/* Banco de oposiciones: 2 preguntas por cada uno de los 72 temas.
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

var oposCountByTopic = {};
var OPOS_QUESTIONS = OPOS_ROWS.map(function (row, i) {
  var tema = row[0];
  oposCountByTopic[tema] = (oposCountByTopic[tema] || 0) + 1;
  return rowToQuestion("op" + tema + "-" + oposCountByTopic[tema], "Oposiciones",
    [row[1], row[2], row[3], row[4], row[5]], (i + tema) % 4,
    { topic: tema, topicTitle: TOPICS[tema - 1], explanation: row[6] });
});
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
   los 72 temas. Un bloque desconocido devuelve lista vacía. */
function pickOposiciones(n, block, rng) {
  var count = Number(n);
  if (!Number.isFinite(count) || count < 1) count = QUESTIONS_PER_GAME;
  var pool = OPOS_QUESTIONS;
  if (block && block !== "todos") {
    var found = null;
    BLOCKS.forEach(function (b) { if (b.id === block) found = b; });
    if (!found) return [];
    pool = OPOS_QUESTIONS.filter(function (q) { return q.topic >= found.from && q.topic <= found.to; });
  }
  return shuffleCopy(pool, rng).slice(0, Math.min(count, pool.length));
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
  best: null,
  bestOposiciones: null
};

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

function startGame() {
  var picked = state.mode === "oposiciones"
    ? pickOposiciones(QUESTIONS_PER_GAME, state.block)
    : pickQuestions(QUESTIONS_PER_GAME, state.category);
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
  var best = currentBest();
  if (!best) return "Sin partidas todavía";
  return best.points + " puntos · " + best.correct + " aciertos";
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
        "<div class=\"stats-grid\" style=\"margin-top:12px\">" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">⭐</span><small>Puntos</small><strong>" + state.score + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">✅</span><small>Aciertos</small><strong>" + state.correct + " de " + total + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">🔥</span><small>Mejor racha</small><strong>" + state.bestStreak + "</strong></div>" +
        "<div class=\"stat-card\"><span class=\"stat-icon\">🏆</span><small>Mejor puntuación</small><strong style=\"font-size:15px\">" + esc(bestText()) + "</strong></div>" +
        "</div></section>";
    }
    html += "<section class=\"card\"><h3>🎲 Nueva partida</h3>" +
      "<p class=\"muted\">10 preguntas con 4 opciones cada una. Acertar vale 10 puntos, y cada acierto seguido suma 2 puntos extra de racha (hasta +10)." +
      (opos ? " Banco de oposiciones: " + OPOS_QUESTIONS.length + " preguntas, 2 por cada uno de los 72 temas, con explicación para memorizar."
            : " Banco de cultura general: " + QUESTIONS.length + " preguntas en " + CATEGORIES.length + " categorías.") + "</p>" +
      (opos
        ? "<div class=\"form-grid\"><div class=\"field\"><label for=\"quizBlock\">Bloque de temas</label>" +
          "<select id=\"quizBlock\" class=\"quiz-select\" style=\"font-size:16px;min-height:44px\">" + blockOptions(state.block) + "</select></div></div>"
        : "<div class=\"form-grid\"><div class=\"field\"><label for=\"quizCategory\">Categoría</label>" +
          "<select id=\"quizCategory\" class=\"quiz-select\" style=\"font-size:16px;min-height:44px\">" + categoryOptions(state.category) + "</select></div></div>") +
      "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary quiz-start-btn\" data-quiz-action=\"start\" style=\"min-height:44px\">Empezar partida</button></div>" +
      "</section>";
    html += "<section class=\"card\"><h3>Privacidad</h3>" +
      "<p class=\"muted\">El juego es solo tuyo y no sale de este dispositivo: la mejor puntuación de cada modo se guarda cifrada con el resto de tus datos (o en este dispositivo si la app aún no la conecta). Nada se envía a ningún servidor.</p></section>";
    rootEl.innerHTML = html;
    return;
  }

  /* Pregunta en curso. */
  var q = state.questions[state.index];
  var progress = Math.round(((state.index) / state.questions.length) * 100);
  var qLabel = q.topic ? "Tema " + q.topic + " · " + q.topicTitle : q.category;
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
        "<p class=\"muted\" style=\"margin:6px 0 0\">" + esc(q.explanation || "") + "</p></div>";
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
  if (isBetterQuizScore(score, currentBest())) {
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
    state.answered = false; state.chosen = -1;
    render();
    return;
  }
  var option = t.getAttribute("data-quiz-option");
  if (option !== null && option !== undefined && option !== "") { answer(Number(option)); return; }
  var action = t.getAttribute("data-quiz-action");
  if (action === "start") { startGame(); render(); }
  else if (action === "next") { next(); }
  else if (action === "finish") { finish(); }
}

function onChange(e) {
  var t = e.target;
  if (!t) return;
  if (t.id === "quizCategory") {
    if (t.value !== "Todas" && CATEGORIES.indexOf(t.value) < 0) return;
    state.category = t.value;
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
  state.best = null;
  state.bestOposiciones = null;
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
  shuffleOptions: shuffleOptions,
  scoreAnswer: scoreAnswer,
  resultMessage: resultMessage,
  isBetterQuizScore: isBetterQuizScore,
  loadBestScore: loadBestScore,
  saveBestScore: saveBestScore,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { CATEGORIES: CATEGORIES, QUESTIONS: QUESTIONS, OPOS_QUESTIONS: OPOS_QUESTIONS,
    TOPICS: TOPICS, BLOCKS: BLOCKS, MODES: MODES,
    QUESTIONS_PER_GAME: QUESTIONS_PER_GAME, BEST_KEY: BEST_KEY, BEST_KEY_OPOSICIONES: BEST_KEY_OPOSICIONES }
});

})();
