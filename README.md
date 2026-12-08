# Mi Día 2.0 — versión de pruebas

PWA personal local-first, desarrollada prioritariamente para iPhone. Cada instalación mantiene sus propios datos: no hay cuentas, sincronización entre móviles ni servidor de datos.

**Estado actual:** `2.0.0-test.78` · rama `mi-dia-2-0` · repositorio de pruebas independiente.

- [Abrir vista previa](https://pelipo522-dotcom.github.io/mi-dia-2-0-pruebas/)
- [Validación estática y criptográfica](https://github.com/pelipo522-dotcom/mi-dia-2-0-pruebas/actions/runs/48183188199)

La vista previa es pública para quien tenga el enlace. La etiqueta `noindex` no la convierte en privada. Utiliza únicamente datos ficticios hasta completar las pruebas en Safari/iOS.

## Arquitectura y módulos

- PWA con caché offline resiliente, diseño responsive, tema claro/oscuro y almacenamiento IndexedDB. El shell, los módulos locales y los recursos OCR/PDF se precargan desde el mismo origen; la validación automatizada comprueba el fallback offline del Service Worker.
- Inicio con widgets configurables; calendario y tareas; hábitos y rutinas; gastos y presupuestos; diario y recuerdos con notas de voz; compras y menús; clases particulares; viajes y proyectos; Mi espacio; documentos y archivos; deportes; turnos; lugares visitados; santoral local consultable por fecha y nombre (158 fechas con celebraciones destacadas, selección orientativa no exhaustiva ni sustitutiva del calendario litúrgico oficial).
- Funciones transversales: buscador local, altas rápidas, etiquetas, favoritos, papelera, recurrencias, calendario mensual/semanal/diario, importación/exportación iCalendar, informes imprimibles, plantillas de WhatsApp con confirmación y recordatorios en primer plano.
- Tiempo y noticias RSS requieren conexión y conservan la última consulta disponible. Deportes consulta fuentes externas cuando hay conexión y mantiene eventos manuales y datos en caché.
- Los datos de usuario no se envían a GitHub Pages ni a servicios de almacenamiento externos.

## Seguridad incorporada

- Bóveda privada en object store IndexedDB independiente, con contraseña y clave AES-GCM separadas; entradas y metadatos cifrados, excluidos de copias generales, búsquedas e impresión. La bóveda dispone de exportación/restauración cifrada independiente; antes de sustituir el almacén, cada entrada se descifra y valida con la clave de bóveda, y la sustitución se realiza en una única transacción IndexedDB. Las pruebas cubren ciphertext manipulado y rollback ante fallo transaccional; su funcionamiento real debe probarse en Safari/iPhone.

- Datos principales, bytes de adjuntos y metadatos de adjuntos cifrados localmente con AES-256-GCM.
- Derivación de contraseña mediante PBKDF2-HMAC-SHA-256 (310.000 iteraciones en el módulo criptográfico) y clave de datos independiente envuelta con contraseña.
- Contraseña maestra obligatoria al iniciar sesión; PIN opcional de 4–6 cifras únicamente como desbloqueo rápido mientras la clave siga en memoria. El PIN no sustituye a la contraseña ni ofrece protección equivalente a Face ID.
- Copias manuales formato v3 cifradas, con validación de integridad, estructura, identificadores y límites; restauración preparada antes de sustituir y transacción IndexedDB conjunta para datos y adjuntos. La batería de pruebas simula un aborto de esa transacción y comprueba que tanto los datos como los adjuntos anteriores siguen disponibles. Antes de restaurar, la app consulta la estimación de almacenamiento del navegador cuando está disponible y detiene la operación si el espacio libre estimado no ofrece margen suficiente; si la API no existe o falla, se conserva la protección transaccional y se continúa sin estimación. Si IndexedDB comunica `QuotaExceededError` durante la sustitución, se muestra un aviso específico y se verifica en pruebas que el estado anterior permanece intacto. La restauración también verifica que cada nota de voz conserva el vínculo con su adjunto cifrado y con el identificador de documento correspondiente.
- Antes de restaurar se descarga una copia cifrada del estado actual y se exige confirmar que se ha comprobado en Archivos.
- Las copias antiguas JSON sin cifrar solo se importan tras una advertencia explícita.
- Recordatorio local configurable de copias manuales; nunca se crea una copia automáticamente.


## Gestión documental, escáner y OCR local

- Biblioteca de adjuntos con fotografías, escaneo desde cámara, vista previa, organización y texto OCR asociado.
- Generador de PDF multipágina local: permite reunir, ordenar y retirar imágenes antes de generar un PDF A4 en el dispositivo. Incluye una opción para añadir una capa OCR invisible, alineada con las palabras reconocidas, que permite buscar y seleccionar texto.
- OCR español con Tesseract.js 7 y modelo `spa`, empaquetados en la publicación junto con PDF.js y sus workers. Las imágenes se reconocen directamente y los PDF se procesan página a página en memoria (máximo 30 páginas y 60 MB por documento).
- Los recursos OCR se sirven desde el mismo origen y se precargan en la caché PWA. No se llama a CDN ni a servicios OCR externos durante el reconocimiento. Si falta un recurso local, el OCR informa del problema en lugar de recurrir a un servicio remoto.
- El texto reconocido se puede revisar y corregir antes de guardarlo como metadato cifrado vinculado al adjunto original. El original no se altera.
- La capa OCR es opcional, se ejecuta en el dispositivo y puede contener errores de reconocimiento o posicionamiento; no se promete PDF/A ni firma digital. Los PDF protegidos con contraseña deben desbloquearse previamente.
- Pendiente de validación manual en Safari/iPhone: precisión del español, memoria con documentos largos, cancelación, modo avión tras actualizar la PWA y apertura de PDFs de distintas procedencias.

## Validación automatizada

La última batería automatizada registrada en la publicación actual ejecutó 181 pruebas con éxito, incluidas pruebas de Web Crypto con Node.js: cifrado/descifrado, envoltura de claves, contraseña errónea, manipulación del ciphertext, AAD e IV aleatorios. Estas pruebas no equivalen a una auditoría de seguridad ni validan Safari/iOS o el comportamiento real de IndexedDB.

## Pendiente antes de considerar la app terminada

1. Pruebas reales de Safari/iOS, migración interrumpida y fallo de cuota/rollback en el dispositivo.
2. Ampliar las pruebas de integración de IndexedDB para migración interrumpida, restauración correcta y rollback ante cuota/errores; la bóveda ya prueba descifrado/verificación previa y rollback ante fallo transaccional con IndexedDB simulada y Web Crypto.
3. Pruebas manuales de creación de contraseña, PIN, bloqueo, reanudación, adjuntos, copia y restauración en Safari/iPhone.
4. Instalación PWA real, persistencia offline, comportamiento de notificaciones y descarga/selección de archivos desde Archivos en iOS.
5. Funciones avanzadas aún pendientes o parciales: ampliación y revisión de cobertura del santoral; ordenación avanzada de accesos.
6. Revisar la cobertura exacta y la calidad de imágenes/fechas/fuentes de las noticias y los datos deportivos.

## Reglas de trabajo

- Desarrollar y validar exclusivamente en `mi-dia-2-0` de este repositorio.
- No modificar el repositorio original ni la rama principal hasta que el usuario valide la versión final.
- No introducir datos personales reales en la vista previa.
- No prometer IA generativa offline: el asistente actual usa reglas y consultas locales, no un modelo generativo completo.
- No prometer notificaciones programadas si la PWA está cerrada o suspendida; iOS/Safari impone limitaciones.
- No declarar terminada la seguridad hasta completar las pruebas funcionales reales en iPhone.

La validación de copia y restauración incluye una integración automatizada con Web Crypto y una simulación de IndexedDB. Es más completa que las pruebas estáticas, pero no sustituye la comprobación en Safari/iPhone ni una auditoría de seguridad independiente.


La versión test 66 conserva los últimos eventos deportivos válidos cuando ESPN o TheSportsDB falla total o parcialmente, muestra los avisos de fechas sin respuesta y evita sustituir un calendario completo por una respuesta de error. Se actualiza Deportes a sports.js?v=6 y la caché PWA a v76. La versión test 65 restringió la API ordinaria de almacenamiento a operaciones cifradas y separó la migración de datos legados. La versión test 64 permitió ordenar los módulos del menú lateral y de la cuadrícula de Inicio desde Ajustes, guardando el orden localmente y permitiendo restablecerlo. La barra inferior del iPhone conserva sus cuatro accesos principales.

La captura de dietas conserva la imagen cifrada y permite transcripción manual. El OCR solo se intenta localmente si el navegador ofrece la API experimental TextDetector; no se considera disponible en Safari/iPhone hasta validarlo en el dispositivo.


### Cobertura de competiciones — test 76
Se amplía el selector de fútbol con competiciones nacionales, segundas divisiones y torneos femeninos/internacionales. El acceso «Principales competiciones» conserva exactamente el grupo anterior para no multiplicar por defecto las consultas diarias; las nuevas ligas se consultan individualmente cuando se seleccionan. Los identificadores se contrastaron con un catálogo comunitario de endpoints ESPN; la API es pública y no oficial, por lo que la disponibilidad de cada competición puede variar.


### Cobertura de baloncesto — test 77
Se amplía el selector ESPN con NBA G League, FIBA, baloncesto masculino olímpico y NBL australiana, manteniendo NBA, WNBA, NCAA masculina/femenina y EuroLeague. «Principales competiciones» utiliza una selección fija de cinco ligas para evitar multiplicar consultas al abrir el módulo; el resto se consulta bajo demanda. FIBA y el calendario olímpico usan consultas por día, ya que el endpoint de FIBA documenta el rechazo de rangos de fechas. Los identificadores y disponibilidad dependen de la API pública no oficial de ESPN.


### Tenis y motociclismo — test 78
El selector de Tenis incorpora ATP Tour (TheSportsDB 4464) y WTA Tour (4517). El selector de MotoGP permite elegir MotoGP (4407), Moto2 (4436), Moto3 (4437) y WorldSBK (4454). Los IDs se han contrastado con las fichas públicas de sus ligas en TheSportsDB. La consulta diaria de 30 días puede filtrar por ID de liga mediante el parámetro l; «Todas las competiciones disponibles» consulta el deporte sin filtro. La API gratuita limita el número de eventos devueltos por consulta, por lo que estos calendarios pueden ser parciales y no deben interpretarse como cobertura exhaustiva.


### Otros deportes — test 79
Se amplía el selector de «Otros deportes» con competiciones principales verificadas en las fichas públicas de TheSportsDB: NFL (4391), MLB (4424), Indian Premier League (4460), PGA Tour (4425), NHL (4380), French Top 14 (4430) y CEV Champions League (5616). La selección de competición añade el filtro de liga l a eventsday.php; la selección de disciplina mantiene el filtro de deporte s. Se conserva «Todas las competiciones disponibles» para consultar una disciplina sin filtro de liga. La API gratuita limita la cantidad de eventos por consulta y algunas fichas del catálogo están marcadas como incompletas: los resultados pueden ser parciales.


### Calidad de calendarios externos — test 80
La interfaz avisa expresamente de que TheSportsDB gratuito limita los eventos devueltos por consulta diaria (documentación: Free Limit 3 para Schedule Day); los calendarios de 30 días son orientativos y parciales, no exhaustivos. Se reduce la concurrencia de consultas diarias de cuatro a dos para moderar la carga sobre el servicio. Al cambiar de disciplina en «Otros deportes», la selección de competición vuelve a «Todas las competiciones disponibles» y el selector se vuelve a dibujar para evitar conservar visualmente una liga de la disciplina anterior. Se retira «Motorsport» del selector genérico porque Fórmula 1 y MotoGP tienen apartados propios.


### Calidad de datos MLB — test 81
Se añade una advertencia específica para MLB: en abril y junio de 2026 se reportaron en el foro de TheSportsDB estados «CANC» incorrectos y marcadores invertidos/erróneos. Para no afirmar que un partido está cancelado sin confirmación, cuando la competición es MLB y el estado recibido es «CANC», la app muestra «Estado por verificar». Se informa también de que los marcadores de MLB deben contrastarse con la fuente oficial. No se altera ni se corrige artificialmente el marcador recibido.


### Auditoría de datos deportivos — test 82
Se normalizan abreviaturas de estados habituales (1H/2H/HT, FT/AET, NS/TBD) para que los filtros no dependan solo de descripciones largas. Para MLB, TheSportsDB tiene incidencias reportadas de estados CANC incorrectos y marcadores erróneos; la app mantiene el dato recibido, pero etiqueta el estado como «Estado por verificar» y añade advertencia junto al marcador para contrastarlo con la fuente oficial. No se inventan resultados.
Las clasificaciones eliminan filas sin equipo y equipos duplicados, ordenan por posición y muestran «—» cuando faltan estadísticas, nunca cero ficticio. OpenF1 valida que reuniones y sesiones sean arrays, consulta los años secuencialmente y conserva el calendario de reuniones si falla el endpoint de sesiones, mostrando un aviso. Las respuestas válidas sin eventos se distinguen de errores de conexión.
La documentación de TheSportsDB especifica Free Limit 3 para Schedule Day como límite de registros devueltos por consulta diaria, no tres llamadas al día; el módulo consulta cada fecha y puede recibir como máximo tres eventos por día en ese plan.


### Optimización de consultas ESPN — test 83
El modo «Principales competiciones» de fútbol queda limitado a ocho ligas/torneos de mayor seguimiento en el selector (LaLiga, Premier League, Serie A, Bundesliga, Ligue 1, Champions, Europa y Conference). El resto de competiciones siguen disponibles individualmente. La razón es el patrón diario requerido por el endpoint soccer: 30 días por liga; antes el modo principal lanzaba hasta 630 peticiones en una actualización. Ahora son 240 como máximo y la concurrencia baja de ocho a cuatro. La normalización de estados ESPN consulta también type.name y type.state, no solo description.


### Compatibilidad de instalación en iPhone — test 84
Se añade un icono PNG de 180 × 180 específico para Apple Touch Icon, además del icono SVG del manifiesto. El HTML y el manifiesto declaran el PNG y el service worker lo precarga. La publicación de GitHub Pages lo incluye. Esta comprobación estática no sustituye instalar la PWA desde Safari en un iPhone real.


## Gestión documental local

La rama de pruebas incorpora escáner local con ajuste manual de cuatro esquinas, corrección de perspectiva y filtros; gestión de fotografías y documentos con búsqueda, filtros, favoritos, etiquetas y notas cifradas; OCR local de imágenes y PDF mediante Tesseract.js 7 + WebAssembly y PDF.js, con modelo español empaquetado; y creación de PDF multipágina A4 en el dispositivo.

Los recursos del OCR se publican bajo el mismo origen y se precargan en la PWA para trabajar sin conexión tras instalar la actualización. Los resultados OCR se revisan y solo se guardan cifrados al confirmar. El original permanece intacto.

La documentación técnica, límites actuales y pruebas pendientes está en [DOCUMENTOS_OCR_LOCAL.md](./DOCUMENTOS_OCR_LOCAL.md). La comprobación final en Safari iOS y en ambos iPhone sigue pendiente; las pruebas automatizadas no sustituyen esa validación física.
