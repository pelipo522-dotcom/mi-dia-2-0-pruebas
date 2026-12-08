# Especificación funcional completa — Mi Día 2.0

Este documento es la referencia de alcance del proyecto. Distingue requisitos acordados de limitaciones técnicas que deben resolverse o explicarse antes de prometer una función.

## 1. Principios generales y arquitectura

- Aplicación personal todo-en-uno, moderna, elegante, visual, intuitiva y adaptada prioritariamente a iPhone en orientación vertical; diseño responsive para otras pantallas.
- PWA instalable en la pantalla de inicio, con navegación clara, accesos rápidos, buscador global, botón «+» para crear desde cualquier sección y panel de Inicio configurable.
- Una instalación y un perfil local e independientes por dispositivo. La instalación del usuario y la de Fátima no comparten información: sin cuentas comunes, sincronización, servidor de datos ni base de datos externa.
- Los datos personales permanecen en el dispositivo. GitHub Pages aloja únicamente los archivos de la aplicación, nunca los datos personales.
- Funciones personales disponibles sin conexión; caché y almacenamiento local. Noticias, meteorología, resultados deportivos, mapas y otros datos externos necesitan conexión y deben conservar la última información descargada cuando sea posible.
- Almacenamiento apropiado: IndexedDB para fotografías, vídeos y documentos; almacenamiento pequeño local para preferencias y datos que no sean binarios. Evitar archivos grandes en localStorage.
- Tema claro y oscuro, paleta verde salvia y tonos cálidos, tarjetas visuales, fotografías, iconos y stickers. Personalización de accesos y widgets internos.
- Privacidad desde el diseño, permisos explícitos, minimización de datos y controles para exportar, eliminar y recuperar información.
- No se presentará ninguna función como terminada hasta implementarla y probarla en Safari/iOS, especialmente almacenamiento, restauración, permisos y notificaciones.

## 2. Inicio

- Cabecera con saludo, fecha y resumen del día.
- Resumen visual de tareas pendientes, próximos eventos, hábitos, turnos y datos relevantes.
- Agenda próxima, recordatorios y accesos rápidos a los módulos.
- Frase motivacional diaria sin conexión, con colección de favoritas.
- Santoral diario y consulta de otras fechas.
- Nueve noticias al día, exactamente: tres de Málaga y provincia, tres de Andalucía y tres nacionales; titulares, imágenes, medio, fecha/hora cuando exista y enlace a la fuente. Guardar la última descarga para consulta offline.
- Meteorología actual y previsión para la localidad elegida; guardar la última consulta.
- Fotografía de recuerdos del día, elegida aleatoriamente entre las imágenes importadas y cambiando cada día.
- Estadísticas y tarjetas configurables, sin saturar la pantalla.

## 3. Módulos

### 3.1 Calendario y tareas
- Vistas mensual, semanal y diaria.
- Tareas, eventos, citas, cumpleaños, festivos, vacaciones, fechas límite y subtareas/checklists.
- Prioridades, categorías, etiquetas, colores, notas, adjuntos, recurrencias y recordatorios.
- Ciclos laborales automáticos configurables: varios patrones de trabajo/descanso, con visualización clara de jornadas y días libres.
- Festivos oficiales automáticos: nacionales, autonómicos de Andalucía y locales de Marbella, con actualización por año y fuente verificable.
- Exportar e importar eventos mediante iCalendar (.ics), compatible con Apple Calendar. Permitir preparar la incorporación de avisos a Apple Calendar desde la aplicación y mostrar qué se ha exportado.
- Filtros, búsqueda, historial y papelera.

### 3.2 Hábitos, rutinas y bienestar
- Hábitos y rutinas configurables, frecuencia, objetivos, registro manual, cumplimiento, rachas, porcentajes, gráficos y evolución.
- Rutinas de mañana/noche y seguimiento diario/semanal.
- Registros manuales de sueño (hora de acostarse y levantarse), descanso, deporte (tipo, duración), caminatas, agua, peso y otros indicadores definidos por el usuario.
- Importación local del XML exportado desde Apple Salud, con agregados diarios de pasos, distancia, frecuencia cardiaca, sueño y otras métricas compatibles.
- La PWA no tiene acceso directo a HealthKit como una app nativa: plantear importación explícita desde un archivo/atajo compatible o una futura integración nativa. No prometer sincronización automática directa desde Safari.
- Ubicaciones visitadas: historial con fecha/hora, mapa, ciudad/país, rutas y favoritos; controles para pausar, excluir o borrar registros. Solicitar permiso y usar ubicación solo mientras se utiliza la aplicación, según lo acordado. No realizar seguimiento oculto ni en segundo plano desde la PWA.

### 3.3 Gastos y presupuestos
- Ingresos, gastos, pagos recurrentes, presupuestos, límites, categorías y subcategorías editables.
- Categorías iniciales: vivienda; alimentación y hogar; ocio; transporte y viajes; vida personal; finanzas y otros.
- Registrar quién pagó («Yo» o «Fátima») como dato local de cada instalación, sin compartir ni sincronizar los registros entre móviles.
- Repartos 50/50 o porcentajes personalizados, saldos, importes pendientes, deudas/compensaciones y balance aportado.
- Objetivos de ahorro, evolución mensual, gráficos, filtros e informes exportables.
- Recordatorios locales configurables; opción de preparar/exportar avisos a Apple Calendar.

### 3.4 Diario y recuerdos
- Entradas personales con texto, fecha, estado de ánimo, notas, fotografías, vídeos y notas de voz cifradas localmente.
- Álbumes, etiquetas, ubicaciones opcionales, línea temporal, búsqueda y filtros.
- «Un día como hoy», fechas especiales, cumpleaños y recuerdos.
- Galería visual con rotación aleatoria diaria de imágenes importadas.
- Adjuntos locales, favoritos, papelera y exportación/impresión selectiva.

### 3.5 Compras, menús y recetas
- Menú semanal de lunes a domingo con desayuno, almuerzo, comida, merienda y cena.
- Recetas con ingredientes, cantidades, preparación, categorías y fotografías.
- Generación automática de listas de compra desde menús y recetas; agrupar productos y sumar cantidades cuando sea posible.
- Listas manuales por categorías, cantidades, responsable, estado comprado y filtros.
- Despensa, existencias y fechas de caducidad.
- Incorporar dietas o pautas alimentarias fotografiadas: conservar la imagen original, extraer alimentos/cantidades mediante OCR local cuando sea viable, permitir revisar y corregir antes de guardar y organizar por fecha.
- Exportar e imprimir menús, recetas y listas.

### 3.6 Clases particulares
- Expediente por alumno: datos de contacto y teléfonos del alumno y, cuando proceda, de padres/tutores; asignaturas, horario, observaciones y documentación.
- Clases y calendario, asistencia, contenidos, apuntes, materiales, fotografías, deberes y fechas de entrega.
- Evaluaciones y notas antes/después de un periodo o contrato, competencias y seguimiento académico.
- Gráficos comparativos de evolución por alumno y estadísticas.
- Pagos, tarifas, clases realizadas, pendientes y balances.
- Carpeta documental por alumno e informes individuales imprimibles/exportables a PDF.
- Avisos para clases, deberes, entregas y próximos exámenes; posibilidad de añadirlos a Apple Calendar mediante exportación/compartición.

### 3.7 Viajes y proyectos
- Viajes: destinos, fechas, transporte, alojamientos, reservas, itinerarios, presupuestos, listas, notas, fotografías y recuerdos.
- Proyectos personales o de trabajo: objetivos, responsables locales si se necesitan, etapas, tareas vinculadas, fechas, presupuesto, documentación y progreso.
- Relacionar tareas, calendario, archivos, fotografías y gastos con cada viaje/proyecto.
- Mapas y organización por etapas; información externa sujeta a conexión.

### 3.8 Mi espacio
- Perfil local, preferencias, personalización visual, accesos y widgets.
- Colecciones de favoritos, preferencias y herramientas personales.
- Asistente privado local, con ayuda contextual y automatizaciones sin enviar datos a servicios externos. Diferenciarlo claramente de un modelo generativo completo: no prometer ChatGPT offline en Safari.
- Importación/exportación de datos personales y controles de privacidad.

### 3.9 Documentos y archivos
- Importar y organizar archivos, fotografías, PDF y otros formatos; carpetas, etiquetas, favoritos, categorías y búsqueda.
- Adjuntar documentos a diarios, recuerdos, clases, alumnos, viajes, proyectos y otros registros.
- Vista previa según compatibilidad del navegador, descarga, impresión y exportación.
- Generación de PDF e informes; escaneo/incorporación de documentos cuando sea compatible.
- Facturas, garantías y documentos personales con fechas de vencimiento/renovación y recordatorios.
- Los adjuntos se guardan en IndexedDB, no como cadenas grandes en localStorage.

### 3.10 Deportes
- Apartado propio inspirado en Wosti, conectado con el calendario.
- Consultar y organizar eventos deportivos, calendarios, partidos y competiciones relevantes.
- Filtros por deporte, competición, equipo y fecha, con favoritos y próximos eventos.
- Resultados y datos actualizados requieren conexión; conservar la última consulta para consulta offline cuando sea posible.
- No fijar ligas o equipos concretos hasta que se definan.

### 3.11 Turnos
- Apartado propio inspirado en Shifter, conectado con el calendario.
- Crear y configurar patrones de turnos, jornadas, descansos, rotaciones y excepciones.
- Calendario de turnos con colores y resumen de horas/jornadas trabajadas, descansos, noches y festivos.
- Estadísticas por periodos, totales y evolución.
- Los ciclos deben ser configurables, no asumir un patrón fijo.

## 4. Funciones transversales

- Buscador global de tareas, eventos, notas, documentos, alumnos, viajes, proyectos, turnos y otros registros.
- Botón «+» global para crear rápidamente desde cualquier pantalla.
- Etiquetas, categorías, colores, favoritos, filtros, ordenación y búsqueda.
- Papelera con recuperación y eliminación definitiva controlada; historial de cambios cuando sea posible.
- Estadísticas, gráficos, porcentajes, balances y comparativas en los módulos pertinentes.
- Recordatorios locales para tareas, eventos, hábitos, cumpleaños, clases, deberes, exámenes, turnos, vencimientos y otros hitos.
- Exportación/importación .ics y compatibilidad práctica con Apple Calendar.
- Plantillas de mensajes para WhatsApp; mostrar el contenido para revisar y exigir confirmación explícita antes de abrir/compartir/enviar. No enviar mensajes automáticamente.
- Informes y exportaciones a PDF/impresión, con selección de periodos y módulos.
- Excluir siempre contraseñas y contenido de la bóveda de informes, PDF e impresiones generales.
- Importación/exportación de fotografías y documentos; copias de seguridad completas con adjuntos.
- Confirmaciones para acciones destructivas y mensajes claros de errores, permisos y estado offline.

## 5. Seguridad y copias

- Contraseña maestra y PIN alternativo de 4–6 cifras para desbloqueo; bloqueo manual y automático por inactividad o al abandonar la aplicación.
- Cifrado real de datos y archivos mediante AES-GCM; derivación de claves con PBKDF2 y sales aleatorias. No almacenar contraseñas ni PIN en claro.
- Diseñar con cuidado el PIN: no usar un PIN corto como clave AES directa; proteger frente a intentos y explicar la limitación de ataques offline sobre secretos de baja entropía.
- Bóveda privada separada para contraseñas y otros datos sensibles.
- Copias manuales cifradas que incluyan datos y adjuntos, versión de formato, validación de integridad, restauración segura y copia previa. Compatibilidad con copias antiguas sin cifrar solo con aviso claro.
- No afirmar que toda la aplicación está cifrada si solo lo están las copias o la bóveda.
- Migración no destructiva, preservando los datos existentes y ofreciendo recuperación antes de modificar el almacenamiento.
- Revisar compatibilidad real de Web Crypto, IndexedDB y persistencia de claves en Safari iOS antes de depender de ella.

## 6. Límites técnicos y pruebas obligatorias

- Las funciones de datos personales deben trabajar offline; noticias, tiempo, deportes, mapas y fuentes externas necesitan Internet.
- Las notificaciones PWA en iOS dependen de la versión del sistema, instalación y permisos. Ofrecer exportación a Apple Calendar como vía complementaria; probar en dispositivo real.
- Apple Salud/HealthKit, ubicación en segundo plano y otras integraciones nativas no están disponibles directamente para una PWA web estándar. Resolver mediante importación explícita o futura app nativa, sin prometer capacidades inexistentes.
- OCR de dietas, vista previa PDF/Office, notas de voz, mapas y generación de PDF deben verificarse en Safari iOS.
- Pruebas reales: instalación en iPhone, funcionamiento offline, permisos, almacenamiento persistente, importación/exportación, cifrado, recuperación de contraseña, PIN, bloqueo, restauración con adjuntos, accesibilidad y rendimiento.
- La aplicación no se considerará completa ni segura hasta superar estas pruebas.

 
---

## 8. Estado de implementación — test 48 (8 de diciembre de 2026)

Este resumen refleja la rama de pruebas, no una declaración de producto terminado.

### Incorporado en la versión de pruebas

- PWA local-first con 12 módulos y almacenamiento cifrado local.
- Inicio con resumen de tareas, eventos, hábitos, balance, foto de recuerdo, meteorología, santoral básico y noticias RSS.
- Calendario mensual/semanal/diario; tareas recurrentes; eventos; turnos; festivos 2027 de Andalucía y Marbella; periodos de vacaciones; importación/exportación iCalendar.
- Hábitos, rutinas de mañana/noche, rachas y registros manuales de bienestar.
- Finanzas con presupuestos mensuales y reparto configurable de gastos.
- Diario y recuerdos con fotos y vídeos cifrados; galería mixta.
- Compras, menús, recetas, despensa, caducidades y lista generada desde ingredientes.
- Clases particulares con alumnos, sesiones, asistencia, evaluaciones, pagos y plantillas WhatsApp con confirmación.
- Viajes/proyectos con etapas, gastos, presupuesto, reservas y adjuntos.
- Mi espacio con perfil y asistente local basado en reglas; no es IA generativa.
- Documentos y archivos con adjuntos cifrados, búsqueda y vencimientos.
- Deportes con eventos manuales y consultas de fuentes públicas para próximos 30 días; actualización externa requiere conexión.
- Funciones generales: búsqueda, altas rápidas, etiquetas, favoritos, papelera, informes imprimibles, recordatorios en primer plano, importación/exportación y copia cifrada.
- Recordatorio manual de copias configurable; aviso al abrir Inicio.
- Importación de copias JSON antiguas solo tras aviso de que no están cifradas.

### Parcial o pendiente

- La bóveda privada separada ya está implementada en la rama de pruebas, con contraseña independiente, clave y almacén IndexedDB separados y exportación/restauración independiente; faltan pruebas funcionales reales en Safari/iPhone.
- El santoral incorpora un módulo local con búsqueda por fecha y nombre y una selección de celebraciones destacadas. No es exhaustivo ni sustituye al calendario litúrgico oficial local; ampliar la cobertura sigue pendiente.
- Noticias RSS requieren revisar cobertura exacta, imágenes, fecha/hora y calidad de las fuentes para cumplir los nueve titulares diarios.
- Apple Salud/Watch no se conecta directamente desde una PWA; la importación voluntaria local del XML exportado está implementada, con límites de procesamiento y pendiente de pruebas Safari/iPhone.
- Historial de lugares visitados, mapas y rutas no está implementado. No se realizará seguimiento oculto ni en segundo plano.
- Dietas: registro local con fotografías cifradas y OCR local opcional mediante `TextDetector`; si no está disponible, se transcribe manualmente. Pendiente comprobar disponibilidad y UX real en Safari/iOS.
- La visibilidad de los widgets del Inicio se puede personalizar; siguen pendientes su ordenación avanzada, gráficos históricos completos e historial de cambios.
- Las notificaciones PWA no garantizan avisos con la app cerrada o suspendida; Apple Calendar es una vía complementaria, no una sincronización automática completa.
- No se ha validado visual ni funcionalmente en Safari/iPhone.

### Seguridad y pruebas

- Datos principales, adjuntos y metadatos de adjuntos se cifran con AES-256-GCM; PBKDF2-HMAC-SHA-256 usa 310.000 iteraciones en el núcleo criptográfico.
- Las copias v3 son manuales y cifradas; restauración con validación, respaldo previo y transacción IndexedDB.
- El PIN solo es temporal y no sustituye a la contraseña maestra.
- La última batería automatizada registrada ejecutó 125 pruebas con éxito, incluidas pruebas de Web Crypto en Node.js. No es una auditoría independiente ni sustituye las pruebas en iPhone.


## 9. Bóveda privada — implementación test 52

- Object store IndexedDB `privateVault` independiente (DB versión 3), separado de datos principales y adjuntos.
- Contraseña propia de al menos 12 caracteres, distinta de la contraseña maestra; clave AES-GCM independiente envuelta mediante PBKDF2.
- Entradas y metadatos cifrados; solo IDs aleatorios quedan visibles en el almacén.
- Excluida de búsquedas, informes imprimibles y copias/restauraciones generales. Bloqueo al bloquear o cerrar Mi Día.
- La exportación/restauración independiente está implementada; existe una primera prueba de integración con IndexedDB simulada y Web Crypto. Siguen pendientes las pruebas reales en Safari/iOS y de fallo de cuota/rollback.


La bóveda permite exportar una copia JSON independiente que contiene únicamente la clave envuelta y entradas cifradas. La restauración verifica la contraseña y descifra/verifica cada entrada antes de sustituir el almacén privado mediante una transacción IndexedDB.


## 10. Estado de seguridad — test 53

La bóveda privada cuenta con contraseña y clave independientes, almacén IndexedDB propio, entradas cifradas, bloqueo al abandonar la sección, exportación/restauración privada y verificación previa de todas las entradas. Las pruebas automatizadas actuales son 85/85, incluyendo una prueba de integración con IndexedDB simulada y Web Crypto real. Esta simulación no equivale a Safari/iOS ni a probar cuota, abortos y transacciones en el dispositivo.

La validación automatizada consolidada más reciente alcanza 85/85 pruebas. No sustituye la ronda funcional en iPhone.


Personalización: perfil local con selección de paleta (salvia, océano, lavanda y terracota), compatible con tema claro y oscuro; la preferencia se cifra y permanece separada por instalación.

La validación automatizada consolidada tras incorporar el importador XML de Apple Salud alcanza 92/98 pruebas superadas. Incluye parser de XML por flujo con fragmentos partidos, agregación diaria y almacenamiento IndexedDB simulado. No sustituye una importación con un export real en Safari/iPhone.

La validación más reciente del importador de Apple Salud alcanza 94/98 pruebas automatizadas. La prueba funcional utiliza XML sintético y no reemplaza la comprobación con el archivo exportado de un iPhone real.


Lugares visitados: registro manual o captura de coordenadas solo mediante acción expresa y permiso de geolocalización. No se realiza seguimiento en segundo plano. Los datos se almacenan cifrados localmente; el enlace a mapas solo comparte coordenadas si el usuario lo abre.


Notas de voz: el Diario incorpora grabación local mediante MediaRecorder, reproducción y eliminación. El audio y sus metadatos quedan en el almacenamiento cifrado local y se incluyen en la copia general cifrada. La función requiere permiso de micrófono y queda pendiente validar en Safari/iPhone.


La aplicación incorpora un módulo de lugares visitados con alta manual y captura puntual de ubicación solo tras acción expresa, sin rastreo en segundo plano. El Diario incorpora notas de voz: permiso de micrófono, grabación local, almacenamiento como adjunto cifrado y reproducción/eliminación. Safari/iOS puede limitar MediaRecorder y permisos; debe probarse en el dispositivo.

La validación automatizada consolidada tras incorporar la bóveda privada, Apple Salud, lugares visitados y notas de voz alcanza 98/98 pruebas. Las pruebas estáticas y simuladas no sustituyen la comprobación funcional en Safari/iPhone.


La grabación de voz comprueba que la sesión y el módulo Diario siguen activos tras conceder el permiso de micrófono; si el usuario abandona la pantalla o cambia de sesión mientras el permiso está pendiente, detiene inmediatamente las pistas y no inicia la grabación.


Santoral: módulo local con búsqueda por fecha y nombre y celebraciones destacadas de 158 fechas. No pretende ser un Martirologio completo ni sustituye los calendarios litúrgicos propios de cada diócesis o país.


Estado histórico — 2.0.0-test.64: 115/115 pruebas automatizadas superadas. Incluye la consulta local del santoral por fecha y nombre y la conexión del bloque Santoral del Inicio al mismo calendario local. La selección contiene celebraciones destacadas de 158 fechas; no equivale a un Martirologio completo. Los widgets del Inicio pueden mostrarse, ocultarse y reordenarse; los módulos del menú y la cuadrícula también pueden ordenarse, manteniendo fijos los cuatro accesos inferiores del iPhone. Pendiente ampliar la base de santoral y validar todos los módulos en Safari/iPhone.


### Lugares visitados — test 62
El registro permite fecha y hora, categoría, dirección o zona, coordenadas y notas. Incluye resumen de lugares guardados, visitas del mes y categorías, además de enlaces a mapa y a indicaciones de Apple Maps cuando hay coordenadas. La geolocalización solo se solicita tras una acción expresa y permiso del usuario; no se realiza seguimiento en segundo plano. Pendiente comprobar permisos y navegación en Safari/iPhone.


### Tendencias de Bienestar — test 63
El módulo de Bienestar permite elegir una métrica importada de Apple Salud y visualizar una tendencia de los últimos 14 registros guardados localmente. Los gráficos no implican acceso directo a HealthKit ni seguimiento continuo; dependen de la importación manual del XML exportado.

La restauración de copias generales cuenta con pruebas de integración de cifrado y descifrado del paquete, contraseña incorrecta, manipulación del ciphertext, formato incompatible, adjuntos cifrados, duplicados y límite de 100 MB. La restauración del almacén se prueba con IndexedDB simulado; falta validación real de cuota/transacción y Safari/iPhone.


### Validación integrada — test 63
La batería histórica alcanzó 114/115 pruebas. Incluye copia y restauración cifrada con Web Crypto y simulación de IndexedDB, gráficos locales de Apple Salud y ampliaciones de lugares visitados. Sigue pendiente la validación real en Safari/iPhone, así como la cobertura exhaustiva del santoral, OCR local de dietas y mapas/rutas más avanzados.


La restauración del snapshot cifrado incluye una prueba simulada de aborto de la transacción IndexedDB: el contenido previo y sus adjuntos permanecen intactos si la sustitución no se completa. Es una comprobación de la lógica transaccional simulada; la cuota y el aborto real deben validarse en Safari/iPhone.


### Orden de módulos y accesos
El usuario puede reordenar los módulos desde Ajustes. El orden afecta al menú lateral y a la cuadrícula de Inicio, se guarda localmente y puede restablecerse. La navegación inferior del iPhone conserva los cuatro accesos principales.


### Integridad de copias, bóveda y adjuntos — test 69
128/128 pruebas automatizadas superadas (run 48107279955). Se añade validación de integridad referencial de notas de voz en la restauración general: cada nota debe tener un `attachmentId` presente y el adjunto debe pertenecer al mismo identificador de documento. Las pruebas verifican que las copias con enlaces ausentes o cruzados se rechazan y que el estado previo permanece intacto. También se mantienen las pruebas de restauración cifrada, límites de adjuntos, migración, Web Crypto y bóveda privada. No sustituye la ronda funcional en Safari/iPhone.


### Dietas y organización de módulos — test 64
Se añade una colección local de dietas y pautas con fecha, origen, texto transcrito y fotografías guardadas como adjuntos cifrados. Si el navegador ofrece `TextDetector`, se intenta extraer texto localmente de la imagen; el usuario debe revisar y corregir el resultado antes de guardarlo. Si no existe esa API, la aplicación ofrece transcripción manual, sin enviar la fotografía a servicios externos. También se puede ordenar el menú lateral y la cuadrícula de Inicio desde Ajustes, con opción de restablecer el orden; los cuatro accesos inferiores permanecen fijos.


### Dietas y pautas — test 64
En Compras y menús se pueden guardar pautas alimentarias con fecha, origen, texto editable y notas, junto con la fotografía original como adjunto cifrado local. El OCR se intenta solo si el navegador dispone de las APIs locales `TextDetector` y `createImageBitmap`; no se envía la imagen a servidores. En navegadores sin esa API se conserva la imagen y se ofrece transcripción manual. El OCR no se considera validado ni disponible en Safari/iPhone hasta probarlo en dispositivo real.

### Validación — test 64
126/126 pruebas automatizadas superadas (run 48104962277), incluidas pruebas de preservación de caché deportiva ante fallos de fuentes, API de almacenamiento legado, copia/restauración con adjuntos, migración interrumpida y reintento, Web Crypto, bóveda privada, Apple Salud, lugares visitados, dietas y ordenación de módulos. No sustituye la ronda funcional en Safari/iPhone.
\n\n### Comprobación preventiva de espacio para restauraciones — test 70\nAntes de crear la copia de seguridad previa y sustituir el almacenamiento, la aplicación consulta `navigator.storage.estimate()` cuando el navegador lo ofrece. Calcula un margen orientativo a partir de los datos y adjuntos que se van a restaurar y bloquea la operación si el espacio libre informado es insuficiente. Si la API no está disponible o falla, no se bloquea por falta de información: la sustitución sigue protegida por la transacción conjunta de IndexedDB. La estimación no garantiza la cuota final ni sustituye la prueba en Safari/iPhone.\n\n### Tratamiento explícito de cuota agotada — test 71\nSi la transacción conjunta de restauración falla con `QuotaExceededError`, el almacenamiento traduce el error a un mensaje claro para el usuario. Las pruebas de integración simulan el fallo y verifican que los datos principales y los adjuntos previos permanecen disponibles tras el aborto.\n
### Consistencia de consultas deportivas — test 72
Las respuestas ESPN se deduplican por identificador de evento para evitar mostrar dos veces un partido presente en más de una competición. Cada actualización lleva un identificador de generación; si el usuario cambia de deporte, liga o fecha y una consulta anterior termina después, esa respuesta obsoleta no se guarda ni modifica la vista actual.

### Fiabilidad de fuentes deportivas — test 73
El módulo valida la estructura de las respuestas de ESPN y TheSportsDB antes de tratarlas como consultas correctas. Los eventos sin identificador válido no se incorporan. Si la caché contiene avisos de error o respuestas parciales, la siguiente apertura vuelve a intentar la descarga en lugar de considerar esos avisos una caché completa durante quince minutos. Cuando TheSportsDB no aporta una marca temporal, se conserva la hora como hora local sin añadir una zona UTC no confirmada.

### Ventana temporal y estados de eventos — test 74
Antes de guardar los resultados, Deportes filtra los eventos por la fecha local del dispositivo y mantiene únicamente los que estén dentro de los 30 días seleccionados. Los avisos de error se conservan para no ocultar incidencias de la fuente. La clasificación de estados reconoce también encuentros abandonados, interrumpidos y finalizados tras prórroga o penaltis.

### Compatibilidad de calendarios ESPN — test 75
El calendario de fútbol consulta ESPN por día y competición dentro de la ventana de 30 días, con concurrencia global limitada y errores agrupados por competición. Esto evita depender de rangos de fechas que algunas ligas de fútbol no aceptan. Baloncesto conserva la consulta por rango. Las incidencias parciales quedan visibles sin presentar la consulta como totalmente correcta.


### Cobertura del selector de fútbol — test 76
Se amplía el catálogo seleccionable con LaLiga Hypermotion, Supercopa de España, Liga F, Championship/League One/League Two, 2. Bundesliga, DFB-Pokal, Serie B, Coppa Italia, Ligue 2, Premiership escocesa, Pro League belga, Süper Lig turca, Saudi Pro League, J1 League, A-League australiana, Champions League femenina, Eurocopa, Copa América, Serie B brasileña y Copa Argentina. El acceso «Principales competiciones» mantiene la lista anterior para no aumentar por defecto la carga de red; las ligas añadidas se descargan al elegirlas. Los slugs se basan en documentación comunitaria de ESPN y no constituyen una garantía oficial de disponibilidad.


### Cobertura de baloncesto — test 77
El selector ESPN incorpora NBA G League (nba-development), FIBA, baloncesto masculino olímpico y NBL australiana. Se conservan NBA, WNBA, NCAA masculina/femenina y EuroLeague. La vista «Principales competiciones» se limita a NBA, WNBA, EuroLeague y NCAA masculina/femenina; las ligas añadidas se descargan al seleccionarlas. Para FIBA y baloncesto olímpico se consulta el calendario por día, evitando rangos que el endpoint FIBA no admite. La disponibilidad de cada slug puede variar porque se utiliza una API pública no oficial.


### Tenis y motociclismo — test 78
TheSportsDB: Tenis ofrece ATP Tour (4464) y WTA Tour (4517). MotoGP permite seleccionar MotoGP (4407), Moto2 (4436), Moto3 (4437) y WorldSBK (4454). El filtro de competición se aplica al endpoint eventsday.php mediante el parámetro l con el ID de liga, y el filtro de deporte mediante s. Se conserva la ventana móvil de 30 días. La API gratuita tiene un límite bajo de eventos por consulta, de modo que los resultados pueden ser parciales; la interfaz no debe prometer cobertura completa ni datos en directo.


### Otros deportes — test 79
El selector «Otros deportes» incorpora una competición principal por disciplina, con identificadores de liga contrastados en fichas públicas de TheSportsDB: NFL 4391, MLB 4424, Indian Premier League 4460, PGA Tour 4425, NHL 4380, French Top 14 4430 y CEV Champions League 5616. El filtro de disciplina se aplica mediante s y el filtro opcional de liga mediante l en eventsday.php. Se ofrece consulta sin filtro de liga. La cobertura depende de los eventos publicados y de los límites de la API gratuita; no se garantiza exhaustividad.


### Calidad de calendarios externos — test 80
TheSportsDB documenta un límite gratuito de tres eventos devueltos para Schedule Day; por ello, el calendario consultado durante 30 días puede ser incompleto y la interfaz debe mostrar una advertencia visible de cobertura parcial. Se reduce la concurrencia de consultas TheSportsDB a dos workers. El cambio de disciplina en «Otros deportes» reinicia la liga seleccionada a «featured», vuelve a renderizar los controles y actualiza la consulta. Se elimina «Motorsport» de la lista genérica porque Fórmula 1 y MotoGP disponen de pestañas dedicadas.


### Calidad de datos MLB — test 81
TheSportsDB registró reportes comunitarios de estados «CANC» incorrectos en MLB y de marcadores erróneos/invertidos durante 2026. La app no debe interpretar ese código como cancelación confirmada: si la competición es MLB y el estado recibido es «CANC», mostrará «Estado por verificar» y una advertencia de calidad de datos. No se inventan ni corrigen resultados.


### Auditoría de datos deportivos — test 82
Normalizar abreviaturas de estados comunes para filtrar correctamente encuentros en directo, terminados y programados. En MLB, por incidencias reportadas de TheSportsDB sobre CANC y marcadores, mostrar «Estado por verificar» y advertencia junto al resultado, sin alterar los datos recibidos. Validar filas de clasificación, descartar equipos ausentes y duplicados, ordenar por posición y no convertir valores nulos en ceros. Validar las respuestas de OpenF1; consultar los años de forma secuencial y permitir mostrar reuniones aunque el endpoint de sesiones falle, con aviso explícito. Distinguir una respuesta correcta sin eventos de un fallo de fuente. El límite gratuito Schedule Day (3) corresponde a registros devueltos por consulta diaria, no a llamadas diarias.


### Optimización de consultas ESPN — test 83
El selector predeterminado de fútbol limita «Principales competiciones» a ocho competiciones, conservando el resto de ligas disponibles en selección individual. Dado que el endpoint de fútbol se consulta por día, se reduce la carga potencial de 630 a 240 peticiones por ventana de 30 días y la concurrencia de ocho a cuatro. La normalización ESPN debe considerar description, name y state del objeto status.type.


### Compatibilidad de instalación en iPhone — test 84
Se incorpora `apple-touch-icon.png` (180 × 180) y se declara en el HTML y en el manifiesto PWA. El service worker lo incluye en la caché y el flujo de publicación de GitHub Pages lo copia a la vista previa. La instalación y el icono final deben verificarse en Safari/iPhone real.
