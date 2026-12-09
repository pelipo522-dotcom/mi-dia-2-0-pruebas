/* Mi Día 2.0 — Módulo Tarot.
   Lectura de tarot con la baraja completa de 78 cartas (22 Arcanos Mayores
   y 56 Arcanos Menores), tiradas de 1 carta, 3 cartas y Cruz Celta.
   - Significados según la tradición clásica Rider-Waite, con el simbolismo
     correcto de cada carta y sus matices al derecho y al revés.
   - La lectura no es una lista de significados sueltos: hila las cartas
     entre sí (palo dominante, arcanos mayores, cartas al revés y
     combinaciones entre cartas) y sigue una estructura profesional:
     situación, obstáculo, apoyo, consejo y resultado probable.
   - Tiene en cuenta las circunstancias de la persona a partir de sus
     propios datos locales (turnos, gastos, tareas pendientes, clases),
     sin enviar nada fuera.
   - Ética profesional: el tarot es entretenimiento y orientación
     simbólica. No hace predicciones cerradas sobre salud, muerte o temas
     legales, no usa lenguaje fatalista y deja claro que la persona decide:
     el tarot orienta, no impone.
   Privacidad (LOPD): todo se hace en este dispositivo; las tiradas
   guardadas se cifran en IndexedDB como el resto de módulos y se borran
   con el diálogo de confirmación propio de la app. Sin dependencias
   externas de pago ni descargas. Funciona sin conexión. */
(function () {
"use strict";

var VERSION = 1;
var REVERSED_CHANCE = 0.3; /* Probabilidad de que una carta salga al revés. */

var DISCLAIMER = "El tarot es entretenimiento y orientación simbólica, no una predicción de hechos. Nada de lo que leas aquí sustituye tus decisiones ni el consejo de un profesional. Tú decides siempre; las cartas solo ayudan a mirar la situación con otros ojos.";

/* ---------- Arcanos Mayores: tradición Rider-Waite ---------- */
/* Cada carta: número, nombre, elemento, palabras clave y significado
   al derecho y al revés. Los significados recogen el simbolismo
   clásico de la baraja Rider-Waite (Waite / Pamela Colman Smith). */
var MAJORS = [
  { n: 0, name: "El Loco", element: "Aire",
    up: { kw: "Nuevo comienzo · Inocencia · Salto de fe",
      text: "El viaje empieza. El Loco camina ligero de equipaje, con la mirada al frente y un pie ya fuera del precipicio: habla de un comienzo auténtico, de atreverse sin tenerlo todo resuelto. Su inocencia no es ingenuidad, es confianza: cuando sale, suele señalar que ha llegado el momento de dar el primer paso, aunque no se vea todo el camino." },
    rev: { kw: "Imprudencia · Miedo a empezar · Caos",
      text: "Al revés, el salto se hace sin mirar: imprudencia, decisiones precipitadas o, al contrario, miedo a moverse que convierte la espera en caos. La carta pregunta si el freno es prudencia de verdad o solo temor disfrazado." } },
  { n: 1, name: "El Mago", element: "Aire",
    up: { kw: "Voluntad · Recursos · Manifestación",
      text: "El Mago tiene sobre la mesa los cuatro palos: tiene todo lo necesario para convertir una idea en realidad. Es la carta de la voluntad enfocada y de la capacidad real: lo que quieres hacer, puedes hacerlo, porque cuentas con los recursos, la habilidad y el momento. Su lección es pasar del deseo a la acción." },
    rev: { kw: "Talento desaprovechado · Manipulación · Inseguridad",
      text: "Al revés, el talento está pero no se usa: inseguridad, dispersión o la tentación de manipular en lugar de crear. Pregunta qué recurso tienes y no estás empleando, y si estás siendo honesto contigo sobre lo que quieres." } },
  { n: 2, name: "La Sacerdotisa", element: "Agua",
    up: { kw: "Intuición · Misterio · Saber interior",
      text: "La Sacerdotisa guarda lo que no se dice: la intuición, el conocimiento que aún no tiene palabras. Sentada entre las dos columnas, recuerda que no todo se resuelve pensando; hay cosas que ya sabes, aunque no puedas explicarlas. Cuando aparece, conviene escuchar esa voz baja antes de decidir." },
    rev: { kw: "Secretos · Desconexión interior · Información oculta",
      text: "Al revés, la voz interior queda tapada: hay algo que no se quiere ver, un secreto propio o ajeno, o una intuición que se ignora por miedo. La carta invita a mirar de frente lo que se está evitando." } },
  { n: 3, name: "La Emperatriz", element: "Tierra",
    up: { kw: "Abundancia · Creatividad · Cuidado",
      text: "La Emperatriz es la fertilidad en todos los sentidos: proyectos que crecen, cuidado que da fruto, placer en lo cotidiano. Representa la creatividad que se cultiva con paciencia y el bienestar que nace de atender lo que importa. Su mensaje es crear y cuidar, sin prisas y sin culpa." },
    rev: { kw: "Bloqueo creativo · Dependencia · Descuido propio",
      text: "Al revés, la energía creativa está bloqueada o se da más a los demás que a uno mismo. Puede señalar dependencia emocional o el descuido del propio bienestar. La pregunta es qué necesitas para volver a nutrirte." } },
  { n: 4, name: "El Emperador", element: "Fuego",
    up: { kw: "Autoridad · Estructura · Estabilidad",
      text: "El Emperador pone orden: estructura, límites claros y decisiones firmes. Es la figura que construye algo duradero porque sabe mandar y sabe sostener. Cuando sale, el momento pide organización, disciplina y asumir la responsabilidad de lo que se dirige." },
    rev: { kw: "Rigidez · Abuso de poder · Falta de disciplina",
      text: "Al revés, la autoridad se tuerce: rigidez, control excesivo o, al contrario, una falta de estructura que lo deja todo a la deriva. Advierte contra imponer o contra dejar que otros impongan, y pide revisar dónde se necesita un límite sano." } },
  { n: 5, name: "El Hierofante", element: "Tierra",
    up: { kw: "Tradición · Enseñanza · Consejo sabio",
      text: "El Hierofante representa lo aprendido: la tradición, el maestro, la institución, el consejo de quien sabe. No es una carta de rebeldía sino de pertenencia: hay caminos ya trazados que valen la pena, y a veces la respuesta está en preguntar a quien ya recorrió ese camino." },
    rev: { kw: "Rebeldía · Dogma · Cuestionar las normas",
      text: "Al revés, las normas se quedan pequeñas o se vuelven dogma: es el momento de cuestionar lo establecido y de buscar la propia manera. También puede avisar de un consejo bienintencionado que no encaja con tu realidad." } },
  { n: 6, name: "Los Enamorados", element: "Aire",
    up: { kw: "Amor · Unión · Elección del corazón",
      text: "Los Enamorados hablan de unión y de elección: el amor, la sociedad o la decisión que se toma con el corazón y con los valores propios. No es solo romance; es la armonía entre lo que se quiere y lo que se elige. Cuando aparece, suele haber una decisión importante que pide honestidad con uno mismo." },
    rev: { kw: "Desarmonía · Mala elección · Conflicto de valores",
      text: "Al revés, la unión se tensa: desarmonía, una elección hecha por obligación o un conflicto entre lo que se quiere y lo que se hace. La carta pide revisar si la decisión que se está tomando es realmente propia." } },
  { n: 7, name: "El Carro", element: "Agua",
    up: { kw: "Victoria · Determinación · Avance",
      text: "El Carro avanza porque su conductor mantiene juntas dos fuerzas opuestas: es la victoria de la determinación sobre la dispersión. Habla de un momento en que, si se mantiene el rumbo, se llega. Su fuerza no es la prisa, es la voluntad de no soltar las riendas." },
    rev: { kw: "Falta de dirección · Derrota · Impulsos sin control",
      text: "Al revés, las fuerzas tiran cada una por su lado: falta de dirección, impulsos que no se controlan o una victoria que se escapa por no tener claro el objetivo. Conviene parar, definir el rumbo y volver a tomar las riendas." } },
  { n: 8, name: "La Fuerza", element: "Fuego",
    up: { kw: "Coraje · Paciencia · Dominio suave",
      text: "La Fuerza no vence por la fuerza bruta: la mujer cierra la boca del león con calma, con la mano. Es el coraje sereno, la paciencia con uno mismo y con los demás, el dominio de los impulsos sin negarlos. Cuando sale, recuerda que la verdadera fortaleza es suave y constante." },
    rev: { kw: "Inseguridad · Ira · Falta de autocontrol",
      text: "Al revés, la fuerza se pierde: inseguridad, ira que se desborda o miedo que paraliza. La carta señala dónde se está perdiendo el control y pide recuperar la calma antes de actuar." } },
  { n: 9, name: "El Ermitaño", element: "Tierra",
    up: { kw: "Introspección · Búsqueda interior · Guía",
      text: "El Ermitaño se retira con su lámpara para ver con claridad: es el tiempo de mirar hacia dentro, de hacer balance y de buscar la propia respuesta. Su soledad es elegida y fecunda. Cuando aparece, la respuesta no está fuera sino en el silencio y en la experiencia acumulada." },
    rev: { kw: "Aislamiento · Soledad no deseada · Rechazo de ayuda",
      text: "Al revés, el retiro se vuelve aislamiento: soledad que pesa, rechazo de la ayuda que se ofrece o un encierro en las propias ideas. La carta pregunta si apartarse sigue ayudando o si ya es hora de volver a pedir y a recibir." } },
  { n: 10, name: "La Rueda de la Fortuna", element: "Fuego",
    up: { kw: "Cambio de ciclo · Suerte · Giro del destino",
      text: "La Rueda gira y nada se queda quieto: los ciclos cambian, lo que estaba abajo sube y lo que estaba arriba baja. Es la carta del momento propicio y del cambio que llega, se busque o no. Su consejo es adaptarse al giro en lugar de resistirse a él." },
    rev: { kw: "Mala racha · Resistencia al cambio · Ciclo que se repite",
      text: "Al revés, la rueda parece atascada: una mala racha, un ciclo que se repite o la sensación de que nada cambia. La carta señala que aferrarse a lo de antes no detiene el giro; el cambio llega cuando se suelta." } },
  { n: 11, name: "La Justicia", element: "Aire",
    up: { kw: "Equilibrio · Verdad · Decisiones justas",
      text: "La Justicia pesa con la balanza y corta con la espada: habla de verdad, de equilibrio y de consecuencias. Lo que se siembra se recoge, y el momento pide honestidad y decisiones claras. Es una carta favorable para resolver asuntos pendientes con limpieza." },
    rev: { kw: "Injusticia · Parcialidad · No asumir consecuencias",
      text: "Al revés, la balanza se inclina: una injusticia, un juicio parcial o las consecuencias de algo que no se quiere asumir. La carta pide mirar la propia parte de responsabilidad y buscar la forma de equilibrar la situación." } },
  { n: 12, name: "El Colgado", element: "Agua",
    up: { kw: "Pausa · Nueva perspectiva · Soltar el control",
      text: "El Colgado cuelga boca abajo y, sin embargo, está en calma: la pausa obligada que cambia la manera de ver las cosas. No es derrota, es rendición inteligente: dejar de forcejear para entender de otra manera. Cuando sale, lo que parece un atasco puede ser el tiempo necesario para ver claro." },
    rev: { kw: "Estancamiento · Martirio inútil · Resistirse a soltar",
      text: "Al revés, la pausa se alarga sin sentido: estancamiento, sacrificio que ya no aporta nada o resistencia a soltar lo que está frenando. La carta pregunta qué se está aguantando por inercia y qué pasaría si se dejara ir." } },
  { n: 13, name: "La Muerte", element: "Agua",
    up: { kw: "Transformación · Fin de un ciclo · Renacimiento",
      text: "La Muerte no anuncia una muerte física: en el tarot es la carta de la transformación profunda. Algo termina para que otra cosa pueda empezar: un ciclo, una etapa, una forma de ser. Su aparición marca un cambio inevitable y necesario, y su promesa es que tras el final hay un comienzo. Es una carta de renacimiento, no de pérdida." },
    rev: { kw: "Miedo al cambio · Resistencia a cerrar · Estancamiento",
      text: "Al revés, el cambio se resiste: miedo a cerrar una etapa, aferrarse a lo que ya terminó o un proceso de transformación a medias. La carta avisa de que lo que no se cierra bien sigue pesando; cerrar con calma es la forma de avanzar." } },
  { n: 14, name: "La Templanza", element: "Fuego",
    up: { kw: "Equilibrio · Moderación · Paciencia",
      text: "La Templanza mezcla las aguas de dos copas sin derramar una gota: es el arte de equilibrar, de integrar opuestos y de encontrar el punto medio. Habla de paciencia, de moderación y de que las cosas buenas necesitan su tiempo. Cuando aparece, el camino es la medida justa, ni de más ni de menos." },
    rev: { kw: "Exceso · Desequilibrio · Impaciencia",
      text: "Al revés, la mezcla se desborda: excesos, desequilibrio o impaciencia por ver resultados ya. La carta pide revisar dónde se está forzando la máquina y recuperar la medida." } },
  { n: 15, name: "El Diablo", element: "Tierra",
    up: { kw: "Ataduras · Tentación · Dependencias",
      text: "El Diablo muestra las cadenas que nos ponemos: dependencias, tentaciones, miedos y deseos que atan. Pero sus cadenas son holgadas: se pueden quitar. Es una carta honesta sobre la sombra, lo que nos domina cuando no lo miramos. Su mensaje es que reconocer la atadura es el primer paso para soltarla." },
    rev: { kw: "Liberación · Romper cadenas · Recuperar el poder",
      text: "Al revés, las cadenas se aflojan: es el momento de liberarse de una dependencia, de un hábito o de una relación que ata. La carta marca la recuperación del poder propio y la salida de una dinámica que ya no sirve." } },
  { n: 16, name: "La Torre", element: "Fuego",
    up: { kw: "Ruptura súbita · Revelación · Liberación",
      text: "La Torre es el rayo que derriba lo que estaba construido sobre bases falsas: una ruptura súbita, una verdad que sale a la luz, un cambio que no se esperaba. Duele, pero lo que cae es lo que ya no se sostenía. Tras el derrumbe queda el suelo despejado para construir de otra manera." },
    rev: { kw: "Crisis evitada · Cambio interno · Miedo al derrumbe",
      text: "Al revés, la crisis se evita o se vive por dentro: un cambio que se retrasa, un derrumbe que se teme más de lo que es, o una transformación silenciosa. La carta avisa de que posponer lo inevitable no lo cancela, solo lo retrasa." } },
  { n: 17, name: "La Estrella", element: "Aire",
    up: { kw: "Esperanza · Inspiración · Calma tras la tormenta",
      text: "Después de la Torre llega la Estrella: la calma, la esperanza y la fe en que las cosas se ordenan. Es la carta de la inspiración serena y de la confianza recuperada. Cuando aparece, el momento es bueno para soñar con claridad y para dejar que el agua vuelva a correr limpia." },
    rev: { kw: "Desesperanza · Falta de fe · Desilusión",
      text: "Al revés, la estrella se nubla: falta de fe, desilusión o la sensación de que la esperanza no llega. La carta recuerda que la esperanza no es ingenuidad sino una forma de mirar, y que se puede recuperar con pequeños gestos." } },
  { n: 18, name: "La Luna", element: "Agua",
    up: { kw: "Ilusión · Miedos · Subconsciente",
      text: "La Luna ilumina a medias: en su luz las cosas se ven confusas, los miedos crecen y lo oculto se mueve. Habla de intuición, pero también de ilusión y de engaño: no todo lo que se percibe es real. Cuando sale, conviene no decidir en la oscuridad y esperar a que amanezca." },
    rev: { kw: "Claridad que llega · Miedos que se disipan",
      text: "Al revés, la niebla se levanta: los miedos se disipan, un engaño se revela o la confusión empieza a aclararse. La carta marca el momento en que se empieza a ver la situación tal como es." } },
  { n: 19, name: "El Sol", element: "Fuego",
    up: { kw: "Alegría · Éxito · Claridad · Vitalidad",
      text: "El Sol es la carta más luminosa de la baraja: alegría, éxito, vitalidad y verdad a la vista. Todo se ve claro y lo que se hace, sale bien. Cuando aparece, anuncia un periodo favorable y la confianza de estar en el camino correcto." },
    rev: { kw: "Alegría contenida · Éxito que se retrasa",
      text: "Al revés, la luz sigue ahí pero más tenue: la alegría se contiene, el éxito se retrasa o el optimismo se nubla por un momento. No es una carta mala; pide paciencia mientras el sol termina de salir." } },
  { n: 20, name: "El Juicio", element: "Fuego",
    up: { kw: "Renacimiento · Llamada · Perdón",
      text: "El Juicio es el despertar: una llamada a renacer, a perdonar y a responder a lo que la vida pide ahora. Habla de evaluación honesta del pasado y de segunda oportunidad. Cuando sale, algo que estaba dormido pide ser retomado con una conciencia nueva." },
    rev: { kw: "Autojuicio · No perdonar · Llamada ignorada",
      text: "Al revés, el juicio se vuelve contra uno mismo: autocrítica dura, rencor que no se suelta o una llamada que se ignora. La carta invita a perdonar —a otros y a uno mismo— para poder seguir." } },
  { n: 21, name: "El Mundo", element: "Tierra",
    up: { kw: "Culminación · Realización · Cierre de ciclo",
      text: "El Mundo es la culminación del viaje: el ciclo se cierra bien, todo encaja y se recoge lo sembrado. Es la carta de la realización y de la integración, de sentir que se está en el lugar correcto. Cuando aparece, marca un logro importante y el comienzo de una nueva vuelta." },
    rev: { kw: "Ciclo incompleto · Falta de cierre",
      text: "Al revés, el ciclo no se cierra del todo: queda un cabo suelto, un logro a medias o una lección por integrar. La carta señala qué falta para completar el círculo." } }
];

/* ---------- Arcanos Menores ----------
   Cada entrada: [nombre, palabras al derecho, significado al derecho,
   palabras al revés, significado al revés].
   Bastos = Fuego (acción, trabajo, pasión). Copas = Agua (emociones,
   relaciones). Espadas = Aire (mente, verdad, conflicto). Oros = Tierra
   (dinero, cuerpo, materia). */
var MINOR_TABLE = {
  bastos: { element: "Fuego", cards: [
    ["As de Bastos", "Chispa · Nuevo proyecto · Inspiración",
      "La chispa que enciende algo nuevo: una idea, un proyecto, una oportunidad que pide acción. Es el inicio con energía y con ganas, el momento de empezar antes de que la chispa se apague.",
      "Idea sin arrancar · Falta de energía",
      "La chispa está pero no prende: retrasos, falta de energía o una idea que se queda en el aire. Conviene preguntarse qué frena el arranque."],
    ["Dos de Bastos", "Planificación · Decisiones · Visión",
      "El momento de mirar el horizonte y decidir: ya se tiene algo en las manos y ahora toca elegir el camino. Es la planificación con visión de futuro, la espera activa antes del gran paso.",
      "Indecisión · Miedo a elegir",
      "La decisión se pospone y los planes se quedan en el papel: miedo a elegir mal o a salir de lo conocido. La carta pide elegir, aunque sea un paso pequeño."],
    ["Tres de Bastos", "Expansión · Progreso · Oportunidades",
      "Lo sembrado empieza a dar fruto y el horizonte se abre: expansión, progreso y oportunidades que llegan. Es la carta de mirar lo que se ha construido y ver que el esfuerzo va por buen camino.",
      "Retrasos · Expectativas sin cumplir",
      "La expansión se retrasa o las expectativas no se cumplen todavía. No es un no, es un todavía no: conviene revisar el plan sin perder la visión."],
    ["Cuatro de Bastos", "Celebración · Estabilidad · Hogar",
      "La celebración del logro compartido: estabilidad, hogar y alegría. Es el descanso merecido después del esfuerzo, la sensación de estar a salvo y en buena compañía.",
      "Celebración pospuesta · Inestabilidad",
      "La celebración se pospone o la estabilidad en casa se tambalea. La carta recuerda que también hay que atender la base antes de seguir construyendo."],
    ["Cinco de Bastos", "Conflicto · Competencia · Tensión",
      "Choque de ideas, competencia y tensión: varias voluntades que se enfrentan. No siempre es destructivo; a veces el conflicto aclara quién quiere qué. Pide no tomarlo como algo personal.",
      "Conflicto que se resuelve · Evitar la pelea",
      "La tensión se afloja o se evita a tiempo: el conflicto se resuelve sin vencedores ni vencidos, o se elige no entrar en una pelea que no merece la pena."],
    ["Seis de Bastos", "Victoria · Reconocimiento · Éxito",
      "La victoria reconocida: el esfuerzo se ve, se celebra y se agradece. Es el éxito público y la confianza que da ser valorado. Buen momento para disfrutar del reconocimiento.",
      "Reconocimiento que no llega · Derrota",
      "El reconocimiento no llega o la victoria se escapa: puede señalar una derrota o un ego que necesita el aplauso. La carta invita a valorar el propio trabajo sin depender del aplauso."],
    ["Siete de Bastos", "Defensa · Resistencia · Mantener la posición",
      "Defender lo conseguido: la posición se mantiene frente a las presiones. Es la carta de la resistencia con dignidad, de no ceder lo que costó tanto ganar.",
      "Agotamiento · Ceder terreno",
      "La defensa agota: resistir sin descanso pasa factura y a veces ceder un poco es más sabio que mantenerse a toda costa. Conviene elegir las batallas."],
    ["Ocho de Bastos", "Rapidez · Acción · Noticias",
      "Todo se mueve deprisa: noticias que llegan, acciones que se aceleran y decisiones que no esperan. Es la carta de la velocidad bien empleada, cuando el viento sopla a favor.",
      "Retrasos · Prisa que confunde",
      "La rapidez se vuelve desorden: retrasos, mensajes que se cruzan o prisa que confunde. Conviene frenar un poco y ordenar antes de seguir."],
    ["Nueve de Bastos", "Resistencia · Última barrera · Fortaleza",
      "La última barrera antes de la meta: se ha luchado mucho y queda poco, pero el cansancio pesa. Es la carta de la fortaleza que ya se tiene, la de aguantar un poco más.",
      "Agotamiento · Rendirse antes de tiempo",
      "El cansancio amenaza con hacer abandonar antes de tiempo: paranoia, agotamiento o la sensación de que ya no se puede más. La carta recuerda cuánto camino se lleva recorrido."],
    ["Diez de Bastos", "Carga · Responsabilidad excesiva",
      "El peso de llevarlo todo: responsabilidades acumuladas que agobian. Es la carta de la carga que ya no se puede sostener sola y de la necesidad de soltar o de delegar.",
      "Soltar carga · Delegar · Alivio",
      "La carga se suelta: delegar, pedir ayuda o dejar lo que no corresponde. El alivio llega cuando se reconoce que no todo tiene que cargarlo una sola persona."],
    ["Sota de Bastos", "Entusiasmo · Mensajes · Nuevas ideas",
      "El mensajero entusiasta: nuevas ideas, noticias frescas y ganas de aprender. Es la energía joven que empieza algo con ilusión, sin miedo a equivocarse.",
      "Inmadurez · Dispersión · Noticias que tardan",
      "El entusiasmo se dispersa o las noticias tardan: inmadurez, falta de constancia o ideas que no cuajan. Conviene centrar la energía en una sola cosa."],
    ["Caballero de Bastos", "Acción impulsiva · Aventura · Pasión",
      "El avance rápido y apasionado: acción, aventura y ganas de conquistar. Es la carta del impulso que mueve montañas, aunque a veces sin mirar el camino.",
      "Impulsividad · Huida · Inconsistencia",
      "El impulso se desboca: huida hacia delante, inconsistencia o promesas que no se sostienen. La carta pide frenar y mirar si el rumbo sigue siendo el correcto."],
    ["Reina de Bastos", "Confianza · Calidez · Independencia",
      "La reina segura de sí: confianza, calidez y liderazgo creativo. Es la independencia que acoge, la persona que brilla sin apagar a nadie. Su energía es generosa y decidida.",
      "Exigencia · Celos · Inseguridad",
      "La confianza se tuerce: exigencia, celos o inseguridad que se disfraza de control. La carta invita a recuperar la seguridad sin imponerla a los demás."],
    ["Rey de Bastos", "Liderazgo · Visión · Autoridad",
      "El líder con visión: autoridad natural, espíritu emprendedor y capacidad de arrastrar a otros. Es la carta de dirigir con pasión y de convertir la visión en realidad.",
      "Tiranía · Impulsividad · Abuso de poder",
      "El liderazgo se vuelve imposición: tiranía, impulsividad o abuso del poder. La carta avisa de que mandar no es aplastar y de que la autoridad se gana, no se impone."]
  ]},
  copas: { element: "Agua", cards: [
    ["As de Copas", "Nuevo amor · Apertura emocional · Plenitud",
      "El corazón se abre: un nuevo amor, una emoción profunda o la intuición que fluye. Es el inicio emocional más puro de la baraja, la copa que se desborda de sentimiento.",
      "Bloqueo emocional · Amor no correspondido",
      "La copa está tapada: bloqueo emocional, un amor no correspondido o sentimientos que no se expresan. La carta invita a mirar qué se está conteniendo."],
    ["Dos de Copas", "Unión · Amor mutuo · Armonía",
      "La unión entre dos: amor mutuo, sociedad o amistad profunda. Es el intercambio en igualdad, el brindis compartido. Habla de relaciones que suman.",
      "Ruptura · Desequilibrio · Malentendido",
      "La unión se desequilibra: ruptura, malentendido o un intercambio que ya no es mutuo. La carta pide revisar si la relación sigue siendo de igual a igual."],
    ["Tres de Copas", "Amistad · Celebración · Apoyo",
      "La alegría compartida: amistad, celebración y el apoyo de los tuyos. Es la carta de la comunidad que sostiene y del brindis con quienes importan.",
      "Soledad · Exceso · Amistad tensa",
      "La celebración se enturbia: soledad en medio de la gente, excesos o una amistad que se tensa. Conviene mirar quién está de verdad y quién solo acompaña la fiesta."],
    ["Cuatro de Copas", "Apatía · Contemplación · Oportunidad ignorada",
      "La mirada baja: apatía, ensimismamiento y una oportunidad que se ofrece y no se ve. Es el momento de aburrimiento o de insatisfacción que pide levantar la vista.",
      "Despertar · Nuevas posibilidades",
      "La mirada se levanta: se sale del ensimismamiento y aparecen las posibilidades que antes no se veían. La carta marca el despertar del interés."],
    ["Cinco de Copas", "Pérdida · Duelo · Mirar lo que falta",
      "El duelo por lo perdido: la mirada puesta en las copas caídas sin ver las que quedan en pie. Es la carta del dolor real, que necesita su tiempo, y de la pérdida que se llora.",
      "Aceptación · Recuperación · Ver lo que queda",
      "El duelo se transforma: aceptación, recuperación y la capacidad de ver lo que queda en pie. La carta marca el momento de girarse hacia lo que sigue en pie."],
    ["Seis de Copas", "Nostalgia · Recuerdos · Reencuentro",
      "La infancia y los recuerdos: nostalgia, gestos sencillos y reencuentros. Es la carta de la ternura del pasado y de lo que vuelve con cariño.",
      "Vivir en el pasado · Soltar recuerdos",
      "La nostalgia se vuelve refugio: vivir en el pasado o aferrarse a recuerdos que ya no sirven. La carta invita a guardar lo bueno y soltar lo que ata."],
    ["Siete de Copas", "Ilusiones · Opciones · Fantasía",
      "Muchas copas y muchas ilusiones: opciones que deslumbran, fantasías que tientan y la dificultad de elegir. Es la carta de soñar despierto y de distinguir lo real de lo imaginado.",
      "Claridad · Elegir con los pies en la tierra",
      "La niebla se despeja: se elige con los pies en la tierra y las ilusiones se ordenan. La carta marca la claridad tras la confusión."],
    ["Ocho de Copas", "Búsqueda · Dejar atrás · Camino interior",
      "Marcharse para buscar: dejar atrás lo que ya no llena, aunque duela, para encontrar algo con sentido. Es la carta del camino interior y de la valentía de soltar.",
      "Miedo a marcharse · Quedarse por costumbre",
      "El miedo a marcharse mantiene en lo conocido: quedarse por costumbre aunque ya no llene. La carta pregunta qué se pierde por no atreverse a irse."],
    ["Nueve de Copas", "Satisfacción · Deseos cumplidos · Bienestar",
      "La carta de los deseos cumplidos: satisfacción, bienestar y la sensación de tener lo que se quería. Es el brindis por lo conseguido y el disfrute sin culpa.",
      "Insatisfacción · Placer vacío",
      "El deseo cumplido no llena: insatisfacción, vanidad o placer vacío. La carta señala que lo que se busca quizá no está en lo material."],
    ["Diez de Copas", "Felicidad familiar · Armonía · Plenitud",
      "La plenitud emocional completa: familia, hogar y armonía. Es la carta del arcoíris sobre la casa, de la felicidad compartida y duradera.",
      "Conflicto familiar · Valores rotos",
      "La armonía se rompe: conflicto en la familia o valores que ya no se comparten. La carta pide atender lo que se ha roto antes de que crezca."],
    ["Sota de Copas", "Sensibilidad · Mensajes del corazón",
      "El mensajero del corazón: sensibilidad, romanticismo e intuición. Es la carta de las emociones sinceras y de los mensajes que llegan del corazón.",
      "Inmadurez emocional · Ilusión rota",
      "La sensibilidad se vuelve inmadurez: ilusión rota, emociones que desbordan o mensajes que no llegan. Conviene madurar el sentimiento antes de actuar."],
    ["Caballero de Copas", "Romanticismo · Propuesta · Idealismo",
      "El romántico que llega con la copa en alto: propuesta, idealismo y búsqueda del amor. Es la carta de los gestos bonitos y de ir detrás de lo que el corazón quiere.",
      "Inconstancia · Promesas vacías",
      "El idealismo se queda en palabras: inconstancia, promesas vacías o huida cuando la realidad llega. La carta pide distinguir el gesto del compromiso."],
    ["Reina de Copas", "Compasión · Intuición · Cuidado",
      "La reina del corazón: compasión, intuición y cuidado. Es la madurez emocional que escucha y acoge, la persona que entiende lo que otros callan.",
      "Dependencia emocional · Inseguridad",
      "El cuidado se vuelve dependencia: inseguridad, manipulación emocional o dar tanto que no queda nada. La carta invita a cuidarse también a uno mismo."],
    ["Rey de Copas", "Madurez emocional · Diplomacia · Serenidad",
      "El rey sereno: madurez emocional, diplomacia y control tranquilo. Es la carta de gobernar los sentimientos sin negarlos, con calma y con tacto.",
      "Frialdad · Manipulación emocional",
      "La serenidad se vuelve frialdad: represión de los sentimientos o manipulación emocional. La carta avisa de que controlar no es sentir, y de que lo reprimido termina saliendo."]
  ]},
  espadas: { element: "Aire", cards: [
    ["As de Espadas", "Claridad mental · Verdad · Nueva idea",
      "La espada de la verdad: claridad mental, una idea nueva y la fuerza de decir las cosas como son. Es el inicio intelectual, el corte limpio que aclara.",
      "Confusión · Idea confusa · Mal uso de la palabra",
      "La espada se nubla: confusión, una idea que no cuaja o palabras usadas para herir. Conviene esperar a tener la idea clara antes de hablar."],
    ["Dos de Espadas", "Indecisión · Bloqueo · No querer ver",
      "La encrucijada con los ojos vendados: indecisión, bloqueo y no querer ver lo evidente. Es la tregua incómoda antes de tener que elegir.",
      "Decisión tomada · Ver la verdad",
      "La venda cae: se toma la decisión y se ve la verdad que se evitaba. La carta marca el fin de la duda y el inicio de la acción."],
    ["Tres de Espadas", "Dolor · Ruptura · Herida",
      "El corazón atravesado: dolor, ruptura o traición. Es una carta dura pero honesta: la herida existe y hay que nombrarla para que pueda curar.",
      "Sanación · Perdón · Cicatriz",
      "La herida cicatriza: sanación, perdón y la aceptación de lo que pasó. El dolor no desaparece del todo, pero deja de mandar."],
    ["Cuatro de Espadas", "Descanso · Pausa · Recuperación",
      "El descanso del guerrero: pausa, recuperación y recogimiento. Es la carta que pide parar para reparar fuerzas antes de seguir.",
      "Agotamiento · No descansar",
      "El descanso no llega: agotamiento, inquietud o la imposibilidad de parar. La carta avisa de que seguir sin descansar solo alarga la recuperación."],
    ["Cinco de Espadas", "Derrota · Conflicto con vencidos",
      "La victoria amarga: un conflicto en el que alguien pierde y nadie gana del todo. Es la carta de la tensión y de preguntarse si merecía la pena ganar así.",
      "Reconciliación · Soltar la pelea",
      "La pelea se suelta: reconciliación o la decisión de no seguir luchando. La carta marca la paz que llega cuando se deja de tener razón a toda costa."],
    ["Seis de Espadas", "Transición · Alejarse · Camino a la calma",
      "La barca que se aleja: transición, dejar atrás los problemas y caminar hacia aguas más tranquilas. Es la carta del paso necesario para estar mejor.",
      "Atasco · No poder marcharse",
      "La barca no zarpa: atasco, imposibilidad de marcharse o miedo al cambio. La carta señala qué amarra todavía y qué haría falta para soltar amarras."],
    ["Siete de Espadas", "Estrategia · Astucia · Actuar en silencio",
      "El que actúa en silencio: estrategia, astucia y discreción. Es la carta de hacer las cosas por cuenta propia, a veces sin decirlo todo.",
      "Sinceridad · Ser descubierto",
      "La estrategia se descubre: sinceridad obligada o un plan que falla. La carta invita a jugar limpio antes de que la verdad salga sola."],
    ["Ocho de Espadas", "Sentirse atrapado · Limitación mental",
      "La sensación de estar atrapado: ataduras que en realidad son de la mente, miedo que paraliza. Es la carta de la prisión que uno mismo construye.",
      "Liberación · Ver la salida",
      "Las ataduras se aflojan: se ve la salida que antes no se veía. La carta marca la liberación de una limitación que era más mental que real."],
    ["Nueve de Espadas", "Ansiedad · Insomnio · Preocupación",
      "La noche en vela: ansiedad, preocupaciones que crecen de noche y miedos que se hacen grandes. Es la carta de la mente que no descansa.",
      "Alivio · Miedos que se disipan",
      "La noche pasa: alivio, miedos que se disipan con la luz del día y preocupaciones que eran mayores en la cabeza que en la realidad."],
    ["Diez de Espadas", "Final doloroso · Tocar fondo",
      "El final más duro: tocar fondo, el cierre doloroso de algo que ya no daba más. Es una carta difícil, pero también es el punto desde el que solo se puede subir.",
      "Recuperación · El peor momento pasa",
      "El peor momento queda atrás: recuperación, amanecer después de la noche más oscura. La carta marca que el fondo ya se tocó y empieza la subida."],
    ["Sota de Espadas", "Curiosidad · Vigilancia · Nuevas ideas",
      "El observador curioso: vigilancia, nuevas ideas y ganas de aprender. Es la carta de estar atento y de preguntar sin miedo.",
      "Chismes · Inmadurez · Espionaje",
      "La curiosidad se tuerce: chismes, inmadurez o vigilar en lugar de preguntar. La carta invita a usar la información con limpieza."],
    ["Caballero de Espadas", "Acción rápida · Determinación",
      "La carga directa: acción rápida, determinación y mente clara. Es la carta de ir a por lo que se quiere sin dudar.",
      "Impulsividad · Agresividad",
      "La carga se desboca: impulsividad, agresividad o huida sin pensar. La carta pide frenar y mirar si el objetivo merece la embestida."],
    ["Reina de Espadas", "Claridad · Honestidad · Independencia",
      "La reina de la mente clara: honestidad, independencia y palabra justa. Es la carta de decir la verdad con inteligencia y de no dejarse engañar.",
      "Frialdad · Crítica · Amargura",
      "La claridad se vuelve filo: frialdad, crítica constante o amargura. La carta avisa de que la verdad sin tacto también hiere."],
    ["Rey de Espadas", "Autoridad intelectual · Lógica · Justicia",
      "El rey de la mente: autoridad intelectual, lógica y sentido de la justicia. Es la carta de decidir con la cabeza fría y con criterio.",
      "Manipulación · Crueldad · Abuso de la palabra",
      "La lógica se vuelve arma: manipulación, crueldad o abuso de la palabra. La carta señala el momento en que la razón se usa para dominar."]
  ]},
  oros: { element: "Tierra", cards: [
    ["As de Oros", "Nueva oportunidad material · Prosperidad",
      "La mano que ofrece la moneda de oro: una oportunidad material, un comienzo sólido y la promesa de prosperidad si se trabaja con constancia. Es la semilla que, cuidada, crece.",
      "Oportunidad perdida · Inestabilidad económica",
      "La oportunidad se escapa o la base no es sólida: inestabilidad económica o una ocasión que no se aprovechó. La carta invita a revisar los cimientos."],
    ["Dos de Oros", "Equilibrio · Adaptarse · Malabares",
      "El malabarista: equilibrio entre dos cosas, adaptarse a los cambios y gestionar los recursos con flexibilidad. Es la carta de mantenerlo todo en el aire sin que se caiga nada.",
      "Desequilibrio · Desorganización",
      "Los malabares se caen: desequilibrio, desorganización financiera o demasiadas cosas a la vez. Conviene priorizar y soltar alguna bola."],
    ["Tres de Oros", "Trabajo en equipo · Oficio · Maestría",
      "El trabajo bien hecho en equipo: oficio, colaboración y maestría. Es la carta del taller, donde cada uno aporta lo suyo y el resultado es mejor que la suma de las partes.",
      "Falta de colaboración · Trabajo mediocre",
      "El equipo no funciona: falta de colaboración, trabajo mediocre o reconocimiento que no llega. La carta pide revisar cómo se está trabajando juntos."],
    ["Cuatro de Oros", "Seguridad · Control · Apego",
      "Aferrarse a lo conseguido: seguridad, control y el deseo de no perder nada. Es la carta del tesoro guardado, útil cuando protege y pesada cuando encierra.",
      "Soltar · Generosidad · Miedo a perder",
      "El puño se abre: soltar, compartir y entender que la seguridad no está en acumular. La carta marca el momento de confiar y de dar."],
    ["Cinco de Oros", "Dificultad económica · Exclusión",
      "El frío de fuera: dificultad económica, exclusión o la sensación de estar solo ante el problema. Es una carta dura que recuerda que la ayuda está más cerca de lo que parece.",
      "Recuperación · Ayuda que llega",
      "La puerta se abre: recuperación, ayuda que llega o la salida de la dificultad. La carta marca el momento de pedir ayuda y de aceptarla."],
    ["Seis de Oros", "Generosidad · Dar y recibir",
      "La balanza generosa: dar y recibir en equilibrio. Es la carta de la ayuda mutua y de la prosperidad compartida.",
      "Deuda · Desigualdad · Dar sin medida",
      "La balanza se inclina: deuda, desigualdad o dar sin medida hasta vaciarse. La carta pide revisar si el intercambio es justo para las dos partes."],
    ["Siete de Oros", "Paciencia · Inversión · Esperar resultados",
      "El labrador que mira crecer: paciencia, inversión y la espera de los resultados. Es la carta de evaluar lo sembrado antes de seguir invirtiendo.",
      "Impaciencia · Esfuerzo sin fruto",
      "La espera se hace larga: impaciencia o esfuerzo que parece no dar fruto. La carta invita a revisar si la inversión sigue valiendo la pena."],
    ["Ocho de Oros", "Oficio · Dedicación · Maestría",
      "El artesano concentrado: dedicación, oficio y el gusto por el trabajo bien hecho. Es la carta de la maestría que se alcanza con práctica constante.",
      "Perfeccionismo · Trabajo sin pasión",
      "El oficio se vuelve rutina: perfeccionismo que paraliza o trabajo sin pasión. La carta recuerda que la maestría también necesita ilusión."],
    ["Nueve de Oros", "Independencia · Disfrute · Logro propio",
      "El jardín propio: independencia, disfrute y el logro material conseguido por uno mismo. Es la carta de saborear lo construido con esfuerzo.",
      "Dependencia · Derroche",
      "El jardín se descuida: dependencia, derroche o soledad tras el logro. La carta señala que el bienestar también hay que compartirlo."],
    ["Diez de Oros", "Riqueza familiar · Legado · Estabilidad",
      "La familia reunida bajo el arco: riqueza familiar, legado y estabilidad duradera. Es la carta de lo que se construye para los que vienen.",
      "Inestabilidad familiar · Herencia en disputa",
      "La estabilidad se tambalea: inestabilidad en la familia o un legado en disputa. La carta pide atender lo común antes de que se rompa."],
    ["Sota de Oros", "Oportunidad de aprender · Estudio",
      "El aprendiz aplicado: oportunidad de aprender, estudio y una nueva habilidad. Es la carta de empezar con humildad y con constancia.",
      "Pereza · Oportunidad desperdiciada",
      "La oportunidad se deja pasar: pereza o falta de constancia. La carta recuerda que las ocasiones de aprender no siempre vuelven."],
    ["Caballero de Oros", "Constancia · Trabajo serio · Avance seguro",
      "El paso firme: constancia, trabajo serio y avance lento pero seguro. Es la carta de la fiabilidad, del que cumple lo que promete.",
      "Pereza · Rigidez · Estancamiento",
      "El paso se detiene: pereza, rigidez o estancamiento. La carta pide revisar si la constancia se ha vuelto rutina sin rumbo."],
    ["Reina de Oros", "Abundancia práctica · Cuidado · Prosperidad",
      "La reina de la casa próspera: abundancia práctica, cuidado y sentido común. Es la carta de quien hace que las cosas funcionen y de que el bienestar se note.",
      "Descuido · Inseguridad material",
      "El cuidado se descuida: inseguridad material o la sensación de que nada alcanza. La carta invita a ordenar lo práctico con calma."],
    ["Rey de Oros", "Éxito material · Seguridad · Liderazgo",
      "El rey próspero: éxito material, seguridad y liderazgo práctico. Es la carta de quien construye riqueza con paciencia y la sostiene con criterio.",
      "Avaricia · Materialismo · Rigidez",
      "La prosperidad se vuelve obsesión: avaricia, materialismo o rigidez. La carta avisa de que el dinero es un medio, no un fin."]
  ]}
};

/* ---------- Construcción de la baraja (78 cartas) ---------- */
var SUIT_NAMES = { bastos: "Bastos", copas: "Copas", espadas: "Espadas", oros: "Oros" };
var SUIT_ICONS = { bastos: "🪵", copas: "🏆", espadas: "⚔️", oros: "🪙" };

function buildDeck() {
  var deck = [];
  MAJORS.forEach(function (m) {
    deck.push({ id: "m" + m.n, name: m.name, num: m.n, arcana: "mayor",
      suit: null, element: m.element, up: m.up, rev: m.rev });
  });
  Object.keys(MINOR_TABLE).forEach(function (suit) {
    var table = MINOR_TABLE[suit];
    table.cards.forEach(function (c, i) {
      deck.push({ id: suit.slice(0, 2) + (i + 1), name: c[0], num: i + 1,
        arcana: "menor", suit: suit, element: table.element,
        up: { kw: c[1], text: c[2] }, rev: { kw: c[3], text: c[4] } });
    });
  });
  return deck;
}
var DECK = buildDeck();

/* ---------- Tiradas ---------- */
var SPREADS = [
  { id: "one", name: "Una carta", icon: "🃏", desc: "La respuesta del día: una carta, una idea clara.",
    positions: [{ key: "today", label: "La carta del día", desc: "Qué energía marca hoy y qué conviene tener presente." }] },
  { id: "three", name: "Tres cartas", icon: "🃏", desc: "Pasado, presente y futuro: el hilo de la situación.",
    positions: [
      { key: "past", label: "Pasado", desc: "De dónde viene la situación: lo que la ha construido." },
      { key: "present", label: "Presente", desc: "Dónde estás ahora: el corazón de la situación." },
      { key: "future", label: "Futuro", desc: "Hacia dónde apunta si todo sigue su curso." }
    ] },
  { id: "celtic", name: "Cruz Celta", icon: "✦", desc: "La lectura completa: diez cartas para ver la situación entera.",
    positions: [
      { key: "situation", label: "1 · La situación", desc: "El corazón del asunto, tal como está ahora." },
      { key: "obstacle", label: "2 · El obstáculo", desc: "Lo que cruza el camino y frena o desafía." },
      { key: "root", label: "3 · La raíz", desc: "La base inconsciente: de dónde nace todo." },
      { key: "past", label: "4 · El pasado reciente", desc: "Lo que acaba de pasar y todavía influye." },
      { key: "crown", label: "5 · La corona", desc: "La meta, lo que se quiere conseguir." },
      { key: "future", label: "6 · El futuro próximo", desc: "Lo que viene en las próximas semanas." },
      { key: "self", label: "7 · Tú", desc: "Tu actitud y tu posición ante todo esto." },
      { key: "env", label: "8 · El entorno", desc: "Lo que te rodea: personas, circunstancias, ambiente." },
      { key: "hopes", label: "9 · Esperanzas y miedos", desc: "Lo que se espera y lo que se teme." },
      { key: "outcome", label: "10 · El resultado probable", desc: "Hacia dónde apunta todo, si nada cambia." }
    ] }
];

function spreadById(id) {
  for (var i = 0; i < SPREADS.length; i++) if (SPREADS[i].id === id) return SPREADS[i];
  return SPREADS[1];
}

function shuffle(arr, rand) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor((rand || Math.random)() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

/* Echa las cartas de una tirada: sin repetir carta en la misma lectura,
   cada una con su orientación (al derecho o al revés). */
function drawSpread(spreadId, rand) {
  var spread = spreadById(spreadId);
  var shuffled = shuffle(DECK, rand);
  var drawn = spread.positions.map(function (pos, i) {
    var card = shuffled[i];
    var reversed = (rand || Math.random)() < REVERSED_CHANCE;
    return { position: pos, card: card, reversed: reversed };
  });
  return { spread: spread, cards: drawn };
}

/* ---------- Análisis del conjunto ---------- */
function analyze(drawn) {
  var majors = 0, reversed = 0, suits = { bastos: 0, copas: 0, espadas: 0, oros: 0 };
  var elements = { Fuego: 0, Agua: 0, Aire: 0, Tierra: 0 };
  drawn.forEach(function (d) {
    if (d.card.arcana === "mayor") majors++;
    if (d.reversed) reversed++;
    if (d.card.suit) suits[d.card.suit]++;
    elements[d.card.element]++;
  });
  var dominantSuit = null, dominantCount = 0;
  Object.keys(suits).forEach(function (s) {
    if (suits[s] > dominantCount) { dominantCount = suits[s]; dominantSuit = s; }
  });
  return { total: drawn.length, majors: majors, reversed: reversed,
    suits: suits, elements: elements, dominantSuit: dominantSuit, dominantCount: dominantCount };
}

/* Combinaciones entre cartas: cómo cambia una carta según las que la
   rodean. Se comprueba la presencia conjunta, sin importar la posición. */
var PAIRS = [
  { cards: ["La Torre", "La Muerte"], text: "La Torre junto a La Muerte habla de una transformación profunda y sin vuelta atrás: algo se derrumba y algo termina, pero las dos cartas juntas dicen lo mismo — no es un final, es una reconstrucción. Lo que se rompe deja sitio a una forma nueva de vivir la situación." },
  { cards: ["El Sol", "La Estrella"], text: "El Sol con La Estrella es una de las combinaciones más luminosas de la baraja: claridad y esperanza se refuerzan. La situación tiene luz de sobra; lo que se desea está más cerca de lo que parece y el momento es favorable." },
  { cards: ["La Luna", "El Diablo"], text: "La Luna con El Diablo pide prudencia: ilusiones y ataduras se mezclan, y lo que se desea puede no ser lo que parece. Conviene mirar con calma antes de decidir, porque aquí hay algo que no se está viendo claro." },
  { cards: ["El Mago", "El Emperador"], text: "El Mago con El Emperador es la capacidad de materializar: idea y estructura juntas. Lo que se quiere hacer tiene tanto la chispa como el orden necesario; es un buen momento para construir algo sólido." },
  { cards: ["La Fuerza", "El Carro"], text: "La Fuerza con El Carro habla de victoria por constancia: el avance llega, pero no por empuje, sino por mantener el rumbo con calma. La determinación serena es aquí la mejor estrategia." },
  { cards: ["La Justicia", "El Juicio"], text: "La Justicia con El Juicio pone el acento en las cuentas claras: una decisión que se toma con honestidad y una evaluación del pasado que pide perdón o cierre. Resolver lo pendiente es lo que abre la puerta." },
  { cards: ["El Colgado", "La Templanza"], text: "El Colgado con La Templanza dice que la paciencia es la clave: la pausa no es un castigo, es el tiempo que la situación necesita para ordenarse. Forzar ahora sería perder el equilibrio que se está gestando." },
  { cards: ["Los Enamorados", "El Diablo"], text: "Los Enamorados con El Diablo piden revisar una relación o una decisión: hay atracción y hay atadura, y conviene distinguir cuánto hay de elección libre y cuánto de dependencia. La honestidad contigo mismo es aquí el primer paso." },
  { cards: ["La Rueda de la Fortuna", "El Mundo"], text: "La Rueda con El Mundo marca un cierre de ciclo con cambio favorable: algo se completa y la rueda gira a tu favor. Es un buen momento para recoger lo sembrado y empezar la siguiente vuelta con experiencia." },
  { cards: ["La Sacerdotisa", "La Luna"], text: "La Sacerdotisa con La Luna pone lo intuitivo y lo oculto en primer plano: hay información que aún no ha salido a la luz y una intuición que merece ser escuchada antes de actuar." },
  { cards: ["El Ermitaño", "La Estrella"], text: "El Ermitaño con La Estrella une introspección y esperanza: el retiro interior está dando fruto y la claridad que se busca en silencio empieza a llegar. Es un buen momento para confiar en lo que se ha comprendido." },
  { cards: ["El Emperador", "La Torre"], text: "El Emperador con La Torre señala que una estructura rígida se está rompiendo: algo construido con demasiado control no se sostiene. La lectura no es castigo, es aviso: lo que se reconstruya después será más honesto." }
];

function findPairs(drawn) {
  var names = drawn.map(function (d) { return d.card.name; });
  return PAIRS.filter(function (p) {
    return names.indexOf(p.cards[0]) !== -1 && names.indexOf(p.cards[1]) !== -1;
  });
}

var SUIT_READINGS = {
  bastos: "predominan los Bastos (Fuego): la lectura habla sobre todo de acción, trabajo y energía. La pregunta central es qué hacer y con qué impulso.",
  copas: "predominan las Copas (Agua): la lectura habla sobre todo de emociones y relaciones. La pregunta central es qué se siente y qué se necesita en el terreno afectivo.",
  espadas: "predominan las Espadas (Aire): la lectura habla sobre todo de la mente, las decisiones y la verdad. La pregunta central es qué pensar con claridad y qué decidir.",
  oros: "predominan los Oros (Tierra): la lectura habla sobre todo de lo material, el dinero y el cuerpo. La pregunta central es qué es sólido y qué hay que cuidar en lo práctico."
};

/* ---------- Construcción de la lectura profesional ----------
   Estructura: situación, obstáculo, apoyo, consejo y resultado probable,
   con lenguaje claro y sin fatalismo. La lectura hila las cartas entre
   sí y tiene en cuenta las circunstancias de la persona (contexto local). */
function contextSentences(ctx) {
  var out = [];
  if (!ctx) return out;
  if (ctx.nightShifts && ctx.nightShifts > 0) {
    out.push("En tu momento actual llevas " + ctx.nightShifts + (ctx.nightShifts === 1 ? " turno de noche" : " turnos de noche") + " este mes: la lectura conviene leerla también desde el cansancio y desde cómo está afectando el descanso a tus decisiones.");
  }
  if (ctx.expensesMonth != null && ctx.expensesMonth > 0) {
    out.push("En lo económico, este mes llevas gastados " + ctx.expensesMonthText + ": si alguna carta habla de dinero o de seguridad, conviene escucharla en ese contexto concreto.");
  }
  if (ctx.overdueTasks && ctx.overdueTasks > 0) {
    out.push("Tienes " + ctx.overdueTasks + (ctx.overdueTasks === 1 ? " tarea vencida" : " tareas vencidas") + " pendientes: lo que la lectura diga sobre cerrar asuntos o sobre frenos puede referirse también a ellas.");
  }
  if (ctx.pendingLessons && ctx.pendingLessons > 0) {
    out.push("Hay " + ctx.pendingLessons + (ctx.pendingLessons === 1 ? " clase pendiente de cobro" : " clases pendientes de cobro") + ": si sale alguna carta de dinero o de reconocimiento, puede estar hablando de ese ingreso que está por llegar.");
  }
  return out;
}

function cardMeaning(d) {
  var m = d.reversed ? d.card.rev : d.card.up;
  return { kw: m.kw, text: m.text };
}

function describeCard(d) {
  var m = cardMeaning(d);
  return d.card.name + (d.reversed ? " (al revés)" : " (al derecho)") + " — " + m.kw;
}

function buildReading(spreadId, drawn, ctx) {
  var spread = spreadById(spreadId);
  var a = analyze(drawn);
  var pairs = findPairs(drawn);
  var byKey = {};
  drawn.forEach(function (d) { byKey[d.position.key] = d; });

  var sections = [];
  var synthesis = [];

  if (spreadId === "one") {
    var d = drawn[0], m = cardMeaning(d);
    sections.push({ title: "Situación", text: "La carta del día es " + describeCard(d) + ". " + m.text });
    sections.push({ title: "Consejo", text: adviceFor(d) });
    sections.push({ title: "Resultado probable", text: outcomeFor(d) });
  } else if (spreadId === "three") {
    var past = byKey.past || drawn[0], present = byKey.present || drawn[1], future = byKey.future || drawn[2];
    sections.push({ title: "Situación", text: "El presente lo marca " + describeCard(present) + ". " + cardMeaning(present).text });
    sections.push({ title: "De dónde vienes", text: "El pasado lo marca " + describeCard(past) + ". " + cardMeaning(past).text });
    sections.push({ title: "Hacia dónde vas", text: "El futuro apunta con " + describeCard(future) + ". " + cardMeaning(future).text });
    sections.push({ title: "Obstáculo", text: obstacleFor(drawn, present, past) });
    sections.push({ title: "Apoyo", text: supportFor(drawn, present, future) });
    sections.push({ title: "Consejo", text: adviceFor(present) + " " + adviceFor(future) });
    sections.push({ title: "Resultado probable", text: outcomeFor(future) });
  } else {
    drawn.forEach(function (dd) {
      sections.push({ title: dd.position.label, text: describeCard(dd) + ". " + cardMeaning(dd).text + " " + dd.position.desc });
    });
    sections.push({ title: "Obstáculo", text: obstacleFor(drawn, byKey.situation || drawn[0], byKey.obstacle || drawn[1]) });
    sections.push({ title: "Apoyo", text: supportFor(drawn, byKey.situation || drawn[0], byKey.crown || drawn[4]) });
    sections.push({ title: "Consejo", text: adviceFor(byKey.situation || drawn[0]) + " " + adviceFor(byKey.outcome || drawn[9]) });
    sections.push({ title: "Resultado probable", text: outcomeFor(byKey.outcome || drawn[9]) });
  }

  /* Síntesis del conjunto: cómo se relacionan las cartas. */
  if (a.majors >= Math.ceil(a.total / 2) && a.total > 1) {
    synthesis.push("La mayoría son Arcanos Mayores (" + a.majors + " de " + a.total + "): la lectura habla de un momento importante, de temas de fondo más que de detalles. Lo que se mueve ahora tiene peso y marca una etapa.");
  } else if (a.majors > 0) {
    synthesis.push("Hay " + a.majors + (a.majors === 1 ? " Arcano Mayor" : " Arcanos Mayores") + " entre las cartas: " + drawn.filter(function (x) { return x.card.arcana === "mayor"; }).map(function (x) { return x.card.name; }).join(", ") + ". " + (a.majors === 1 ? "Esa carta es el eje de la lectura: lo demás gira en torno a ella." : "Esas cartas son el eje de la lectura: lo demás gira en torno a ellas."));
  }
  if (a.dominantSuit && a.dominantCount >= 2) {
    synthesis.push("En el conjunto, " + SUIT_READINGS[a.dominantSuit]);
  }
  if (a.reversed >= 2) {
    synthesis.push("Hay " + a.reversed + " cartas al revés: no es una señal mala en sí, sino un matiz. Lo que está al revés habla de energías que aún no se expresan del todo, de bloqueos o de procesos a medio hacer. Conviene leer esas cartas como preguntas, no como sentencias.");
  } else if (a.reversed === 1) {
    synthesis.push("Hay una carta al revés: marca el punto donde la energía se atasca o se expresa de otra manera. Merece una lectura atenta, porque ahí está el nudo de la tirada.");
  }
  pairs.forEach(function (p) { synthesis.push(p.text); });
  if (pairs.length === 0 && a.total >= 3) {
    synthesis.push("Las cartas no forman una combinación clásica señalada, así que la lectura se apoya en el hilo de las posiciones: cada una responde a la anterior y prepara la siguiente.");
  }

  var context = contextSentences(ctx);
  return { spreadId: spread.id, spreadName: spread.name, sections: sections,
    synthesis: synthesis, context: context };
}

/* Obstáculo: lo que frena. Se busca en las cartas al revés, en las
   Espadas y en la carta de cruce; si no hay nada claro, se lee el
   presente como tensión. */
function obstacleFor(drawn, present, other) {
  var rev = drawn.filter(function (d) { return d.reversed; });
  if (rev.length) {
    var d = rev[0];
    return "El freno está en " + describeCard(d) + ": " + cardMeaning(d).text + " Mientras esa energía no se mire de frente, el avance seguirá costando.";
  }
  var swords = drawn.filter(function (d) { return d.card.suit === "espadas"; });
  if (swords.length) {
    var s = swords[0];
    return "El obstáculo es mental: " + describeCard(s) + ". " + cardMeaning(s).text + " La cabeza va por delante y no deja ver la situación con calma.";
  }
  if (other) {
    return "El obstáculo no es una fuerza externa sino el peso de lo que trae " + describeCard(other) + ". " + cardMeaning(other).text;
  }
  return "No hay un obstáculo señalado con fuerza: el freno, si lo hay, está en la propia duda. La carta central pide avanzar sin esperar a tenerlo todo claro.";
}

/* Apoyo: lo que sostiene. Se busca en las cartas al derecho de Copas
   u Oros, o en la carta de futuro o de corona. */
function supportFor(drawn, present, other) {
  var good = drawn.filter(function (d) {
    return !d.reversed && (d.card.suit === "copas" || d.card.suit === "oros" || d.card.arcana === "mayor");
  });
  if (good.length) {
    var d = good[good.length - 1];
    return "El apoyo está en " + describeCard(d) + ": " + cardMeaning(d).text;
  }
  if (other) {
    return "El apoyo viene de " + describeCard(other) + ". " + cardMeaning(other).text;
  }
  return "El apoyo es la propia carta central: " + describeCard(present) + ". " + cardMeaning(present).text;
}

/* Consejo práctico a partir de una carta: qué hacer, no solo qué pasa. */
function adviceFor(d) {
  var c = d.card;
  if (d.reversed) {
    return "El consejo de " + c.name + " al revés es mirar primero lo que está atascado: antes de avanzar, conviene resolver lo que esa carta señala, aunque sea con un gesto pequeño.";
  }
  switch (c.id) {
    case "m0": return "El consejo del Loco es dar el primer paso: no hace falta tenerlo todo resuelto para empezar; basta con empezar con honestidad.";
    case "m1": return "El consejo del Mago es usar lo que ya tienes: haz inventario de tus recursos y ponlos a trabajar, en lugar de esperar a tener más.";
    case "m2": return "El consejo de la Sacerdotisa es escuchar antes de decidir: guarda silencio un día, anota lo que sientes y decide después.";
    case "m3": return "El consejo de la Emperatriz es cuidar lo que crece: dedica tiempo a lo que quieres ver florecer, también a ti mismo.";
    case "m4": return "El consejo del Emperador es poner orden: una lista, un horario, un límite claro. La estructura te dará tranquilidad.";
    case "m5": return "El consejo del Hierofante es preguntar a quien sabe: busca el consejo de alguien con experiencia en esto.";
    case "m6": return "El consejo de los Enamorados es decidir con el corazón y con los valores: elige lo que puedas sostener mañana sin arrepentirte.";
    case "m7": return "El consejo del Carro es mantener el rumbo: define el objetivo, ignora lo que distrae y sigue, aunque sea despacio.";
    case "m8": return "El consejo de la Fuerza es la paciencia contigo: no te exijas más de lo que puedes dar hoy; la constancia suave llega más lejos.";
    case "m9": return "El consejo del Ermitaño es retirarte un rato a pensar: la respuesta que buscas fuera ya la tienes dentro, pero necesita silencio.";
    case "m10": return "El consejo de la Rueda es adaptarte al giro: no te aferres a cómo eran las cosas; el cambio trae también su oportunidad.";
    case "m11": return "El consejo de la Justicia es ser honesto y claro: di la verdad, pon las cuentas en orden y decide con limpieza.";
    case "m12": return "El consejo del Colgado es cambiar la mirada: si algo no avanza, prueba a verlo desde otro ángulo antes de forzar.";
    case "m13": return "El consejo de la Muerte es cerrar con calma lo que ya terminó: un cierre limpio es lo que deja sitio a lo nuevo.";
    case "m14": return "El consejo de la Templanza es buscar la medida: ni de más ni de menos; la paciencia y el equilibrio son el camino.";
    case "m15": return "El consejo del Diablo es soltar una atadura: identifica qué te ata y da el primer paso para liberarte, aunque sea pequeño.";
    case "m16": return "El consejo de la Torre es dejar caer lo que no se sostiene: no reconstruyas sobre lo mismo; el derrumbe también limpia.";
    case "m17": return "El consejo de la Estrella es recuperar la esperanza con gestos pequeños: un paso, una conversación, un plan. La fe se reconstruye haciendo.";
    case "m18": return "El consejo de la Luna es no decidir en la oscuridad: espera a ver con más claridad y desconfía de lo que parece demasiado bueno o demasiado malo.";
    case "m19": return "El consejo del Sol es disfrutar y aprovechar el momento: la luz está a tu favor; actúa con alegría y con confianza.";
    case "m20": return "El consejo del Juicio es perdonar y retomar: perdona lo que pasó, también lo tuyo, y responde a la llamada que llevas tiempo oyendo.";
    case "m21": return "El consejo del Mundo es celebrar y cerrar el ciclo: reconoce lo conseguido y prepárate para la siguiente vuelta.";
    default:
      if (c.suit === "bastos") return "El consejo es actuar: un paso concreto, hoy, en la dirección que marca " + c.name + ".";
      if (c.suit === "copas") return "El consejo es escuchar lo que sientes: lo que marca " + c.name + " pide sinceridad emocional, contigo y con los demás.";
      if (c.suit === "espadas") return "El consejo es pensar con claridad: lo que marca " + c.name + " pide una decisión limpia, sin autoengaño.";
      return "El consejo es cuidar lo práctico: lo que marca " + c.name + " pide un gesto concreto y realista, por pequeño que sea.";
  }
}

/* Resultado probable: hacia dónde apunta la lectura, sin fatalismo y
   sin predicciones cerradas. */
function outcomeFor(d) {
  var m = cardMeaning(d);
  if (d.reversed) {
    return "El resultado apunta a un desenlace todavía abierto: " + m.kw.toLowerCase() + ". Si se atiende lo que la carta señala, la tendencia puede cambiar; nada aquí es una sentencia, es una dirección que tú puedes modificar.";
  }
  return "El resultado probable se dibuja con " + d.card.name + ": " + m.kw.toLowerCase() + ". " + m.text + " Recuerda: es una tendencia, no un destino cerrado; tus decisiones la siguen escribiendo.";
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
var state = { spreadId: "three", question: "", drawn: null, reading: null,
  readings: [], viewing: null };

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtDate(iso) {
  if (api.dateText && iso) return api.dateText(iso);
  return String(iso || "").slice(0, 10);
}
function roman(n) {
  var table = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  var out = "";
  if (n === 0) return "0";
  table.forEach(function (p) { while (n >= p[0]) { out += p[1]; n -= p[0]; } });
  return out;
}
function cardFace(d) {
  var c = d.card;
  var num = c.arcana === "mayor" ? roman(c.num) : String(c.num);
  var suit = c.suit ? SUIT_ICONS[c.suit] + " " + SUIT_NAMES[c.suit] : "Arcano Mayor";
  var m = cardMeaning(d);
  return "<article class=\"tarot-card" + (d.reversed ? " is-reversed" : "") + "\">" +
    "<div class=\"tarot-card-face\"><span class=\"tarot-card-num\">" + num + "</span>" +
    "<b>" + esc(c.name) + "</b><small>" + esc(suit) + " · " + esc(c.element) + "</small></div>" +
    "<div class=\"tarot-card-body\"><span class=\"pill\">" + d.position.label + "</span> " +
    "<span class=\"pill" + (d.reversed ? " tarot-rev" : "") + "\">" + (d.reversed ? "↺ Al revés" : "Al derecho") + "</span>" +
    "<p><b>" + esc(m.kw) + "</b></p><p>" + esc(m.text) + "</p>" +
    "<p class=\"muted\">" + esc(d.position.desc) + "</p></div></article>";
}

function injectStyles() {
  if (document.getElementById("tarotStyles")) return;
  var st = document.createElement("style");
  st.id = "tarotStyles";
  st.textContent = [
    ".tarot-root input,.tarot-root select,.tarot-root textarea{font-size:16px;min-height:44px}",
    ".tarot-root .btn{min-height:44px}",
    ".tarot-disclaimer{border-left:4px solid #cf9a3e}",
    ".tarot-spreads{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}",
    ".tarot-spreads .btn{flex:1 1 auto}",
    ".tarot-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin:14px 0}",
    ".tarot-card{border:1px solid var(--hatch-widget-border,#d8ddd2);border-radius:14px;overflow:hidden;background:var(--hatch-widget-surface,#fff)}",
    ".tarot-card-face{background:#2e3a2f;color:#f4f5ef;padding:16px 12px;text-align:center;display:flex;flex-direction:column;gap:4px}",
    ".tarot-card-face .tarot-card-num{font-size:22px;font-weight:700;letter-spacing:2px}",
    ".tarot-card-face b{font-size:17px}",
    ".tarot-card-face small{opacity:.85}",
    ".tarot-card.is-reversed .tarot-card-face{background:#5a4632}",
    ".tarot-card-body{padding:12px}",
    ".tarot-card-body p{margin:8px 0}",
    ".tarot-rev{background:#f3e2c7!important;color:#6b4e16!important}",
    ".tarot-section{margin:14px 0}",
    ".tarot-section h3{margin:0 0 4px}",
    ".tarot-history .tarot-item{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;padding:10px 0;border-top:1px solid var(--hatch-widget-border,#e3e6de)}",
    ".tarot-history .tarot-item:first-child{border-top:0}"
  ].join("\n");
  document.head.appendChild(st);
}

function spreadButtons() {
  return "<div class=\"tarot-spreads\" role=\"group\" aria-label=\"Tipo de tirada\">" +
    SPREADS.map(function (s) {
      return "<button class=\"btn" + (state.spreadId === s.id ? " primary" : " secondary") +
        "\" data-tarot-spread=\"" + s.id + "\">" + s.icon + " " + esc(s.name) + "</button>";
    }).join("") + "</div>";
}

function render() {
  if (!rootEl) return;
  var spread = spreadById(state.spreadId);
  var html = "";
  html += "<section class=\"card tarot-disclaimer\"><h3>🔮 Tarot</h3>" +
    "<p>El tarot es entretenimiento y orientación simbólica, no una predicción de hechos. Nada de lo que leas aquí sustituye tus decisiones ni el consejo de un profesional. Tú decides siempre; las cartas solo ayudan a mirar la situación con otros ojos.</p>" +
    "<p class=\"muted\">Baraja completa de 78 cartas (Rider-Waite): 22 Arcanos Mayores y 56 Arcanos Menores. Todo se hace en este dispositivo, sin enviar nada a ningún servidor.</p></section>";

  html += "<section class=\"card\"><h3>Echar las cartas</h3>" +
    "<p class=\"muted\">" + esc(spread.desc) + "</p>" + spreadButtons() +
    "<label class=\"field\"><span>Tu pregunta (opcional)</span>" +
    "<input id=\"tarotQuestion\" type=\"text\" maxlength=\"200\" value=\"" + esc(state.question) + "\" placeholder=\"¿Qué quieres preguntar?\" autocomplete=\"off\"></label>" +
    "<div class=\"toolbar\"><button class=\"btn primary\" data-tarot-action=\"draw\">Echar las cartas</button>" +
    (state.drawn ? "<button class=\"btn secondary\" data-tarot-action=\"new\">Nueva tirada</button>" : "") +
    "</div></section>";

  if (state.drawn && state.reading) {
    var r = state.reading;
    html += "<section class=\"card\"><div class=\"section-head\"><div><h3>" + esc(r.spreadName) + "</h3>" +
      (state.question ? "<p>Pregunta: “" + esc(state.question) + "”</p>" : "<p>Sin pregunta concreta: lectura general del momento.</p>") +
      "</div></div><div class=\"tarot-cards\">" +
      state.drawn.map(cardFace).join("") + "</div></section>";

    if (r.context && r.context.length) {
      html += "<section class=\"card\"><h3>Tu momento</h3>" +
        r.context.map(function (c) { return "<p>" + esc(c) + "</p>"; }).join("") +
        "<p class=\"muted\">Estas notas salen de tus propios datos guardados en la app y solo sirven para situar la lectura en tu realidad. La lectura sigue siendo simbólica.</p></section>";
    }
    if (r.synthesis && r.synthesis.length) {
      html += "<section class=\"card\"><h3>El conjunto</h3>" +
        r.synthesis.map(function (s) { return "<p>" + esc(s) + "</p>"; }).join("") + "</section>";
    }
    r.sections.forEach(function (sec) {
      html += "<section class=\"card tarot-section\"><h3>" + esc(sec.title) + "</h3><p>" + esc(sec.text) + "</p></section>";
    });
    html += "<div class=\"toolbar\"><button class=\"btn primary\" data-tarot-action=\"save\">Guardar esta lectura</button>" +
      "<button class=\"btn secondary\" data-tarot-action=\"new\">Nueva tirada</button></div>";
  }

  if (state.viewing) {
    var v = state.viewing;
    html += "<section class=\"card\"><div class=\"section-head\"><div><h3>Lectura guardada · " + esc(v.spreadName) + "</h3>" +
      "<p>" + esc(fmtDate(v.createdAt)) + (v.question ? " · “" + esc(v.question) + "”" : "") + "</p></div>" +
      "<button class=\"btn secondary\" data-tarot-action=\"close-view\">Cerrar</button></div>" +
      "<p><b>Cartas:</b> " + v.cards.map(function (c) { return esc(c.name + (c.reversed ? " (al revés)" : "")); }).join(" · ") + "</p>" +
      (v.sections || []).map(function (sec) {
        return "<div class=\"tarot-section\"><h3>" + esc(sec.title) + "</h3><p>" + esc(sec.text) + "</p></div>";
      }).join("") + "</section>";
  }

  var readings = state.readings || [];
  html += "<section class=\"card tarot-history\"><h3>Lecturas guardadas</h3>" +
    (readings.length ? readings.slice().reverse().map(function (item) {
      return "<div class=\"tarot-item\"><div><b>" + esc(item.spreadName) + "</b> · " + esc(fmtDate(item.createdAt)) +
        (item.question ? "<br><small>“" + esc(item.question) + "”</small>" : "") +
        "<br><small>" + item.cards.map(function (c) { return esc(c.name + (c.reversed ? " ↺" : "")); }).join(" · ") + "</small></div>" +
        "<div class=\"toolbar\"><button class=\"btn secondary\" data-tarot-view=\"" + esc(item.id) + "\">Ver</button>" +
        "<button class=\"btn secondary\" data-tarot-delete=\"" + esc(item.id) + "\">Eliminar</button></div></div>";
    }).join("") : "<p class=\"muted\">Aún no has guardado ninguna lectura. Cuando eches las cartas, podrás guardarla aquí con su fecha y su pregunta.</p>") +
    "</section>";

  rootEl.innerHTML = html;
}

function saveReadings(list) {
  state.readings = list;
  if (api.onReadings) return Promise.resolve(api.onReadings(list));
  return Promise.resolve();
}

function onClick(e) {
  var spreadBtn = e.target.closest("[data-tarot-spread]");
  if (spreadBtn) {
    state.spreadId = spreadBtn.getAttribute("data-tarot-spread");
    state.drawn = null; state.reading = null; state.viewing = null;
    render(); return;
  }
  var viewBtn = e.target.closest("[data-tarot-view]");
  if (viewBtn) {
    var id = viewBtn.getAttribute("data-tarot-view");
    state.viewing = (state.readings || []).find(function (x) { return x.id === id; }) || null;
    render(); return;
  }
  var delBtn = e.target.closest("[data-tarot-delete]");
  if (delBtn) {
    var delId = delBtn.getAttribute("data-tarot-delete");
    (async function () {
      var ok = api.confirm ? await api.confirm("¿Eliminar esta lectura guardada?", "Eliminar lectura de tarot") : true;
      if (!ok) return;
      var list = (state.readings || []).filter(function (x) { return x.id !== delId; });
      await saveReadings(list);
      if (state.viewing && state.viewing.id === delId) state.viewing = null;
      if (api.toast) api.toast("Lectura eliminada.");
      render();
    })();
    return;
  }
  var btn = e.target.closest("[data-tarot-action]");
  if (!btn) return;
  var action = btn.getAttribute("data-tarot-action");
  if (action === "draw") {
    var q = document.getElementById("tarotQuestion");
    state.question = q ? q.value.trim().slice(0, 200) : state.question;
    var result = drawSpread(state.spreadId);
    state.drawn = result.cards;
    state.reading = buildReading(state.spreadId, result.cards, api.context || null);
    state.viewing = null;
    render();
  } else if (action === "new") {
    state.drawn = null; state.reading = null; state.viewing = null;
    render();
  } else if (action === "close-view") {
    state.viewing = null;
    render();
  } else if (action === "save") {
    if (!state.drawn || !state.reading) return;
    (async function () {
      var item = {
        id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
        createdAt: new Date().toISOString(),
        spreadId: state.reading.spreadId,
        spreadName: state.reading.spreadName,
        question: state.question || "",
        cards: state.drawn.map(function (d) {
          return { name: d.card.name, reversed: d.reversed, position: d.position.label };
        }),
        sections: state.reading.sections,
        synthesis: state.reading.synthesis,
        context: state.reading.context
      };
      var list = (state.readings || []).slice();
      list.push(item);
      await saveReadings(list);
      if (api.toast) api.toast("Lectura guardada.");
      render();
    })();
  }
}

function onInput(e) {
  if (e.target && e.target.id === "tarotQuestion") state.question = e.target.value;
}

function mount(root, opts) {
  api = opts || {};
  rootEl = root;
  rootEl.classList.add("tarot-root");
  state.readings = Array.isArray(api.readings) ? api.readings.slice() : [];
  state.drawn = null; state.reading = null; state.viewing = null;
  injectStyles();
  if (!rootEl._tarotBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl._tarotBound = true;
  }
  render();
}

window.MiDiaTarot = Object.freeze({
  mount: mount,
  version: VERSION,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { DECK: DECK, SPREADS: SPREADS, drawSpread: drawSpread,
    analyze: analyze, buildReading: buildReading, findPairs: findPairs,
    spreadById: spreadById }
});

})();
