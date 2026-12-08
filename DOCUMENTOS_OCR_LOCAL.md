# Gestión documental, OCR y PDF local — diseño técnico

## Principios no negociables

- Procesamiento de fotografías, escaneos, OCR y PDF en el propio iPhone.
- Ninguna imagen, documento o texto reconocido se envía a APIs, CDN, OCR online ni servicios de terceros durante el uso.
- Los originales y los PDF terminados se guardan mediante el almacenamiento cifrado de adjuntos de Mi Día.
- El OCR nunca modifica ni sustituye el original. El texto reconocido se presenta para revisión y corrección antes de guardarlo.
- Carga diferida: los motores pesados solo se inicializan cuando la persona solicita OCR o creación documental.
- Si falta un recurso local, la función debe explicar que no está disponible; no debe recurrir silenciosamente a una alternativa remota.

## Estado de esta fase

### Incorporado

- Escáner local con captura, ajuste manual de cuatro esquinas, corrección de perspectiva y filtros.
- Adjuntos cifrados vinculados a registros y proyectos.
- Adaptador OCR local con detección de disponibilidad, cancelación y alternativa TextDetector cuando el navegador la ofrece; Tesseract queda preparado para activarse cuando se incorporen sus binarios y modelos, todavía pendientes.\n- Generador PDF multipágina local sin librerías externas: imágenes convertidas a JPEG en memoria, páginas A4, ordenación y retirada de páginas antes de crear el documento.
- El PDF resultante entra en la cola de adjuntos del formulario y se cifra al guardar el registro.
- Límite inicial de 30 páginas, 60 MB de imágenes de entrada y 100 MB para el PDF final, con reducción de resolución para controlar memoria.

### OCR: decisión técnica pendiente de empaquetado local

El OCR principal utiliza Tesseract.js 7 + WebAssembly y el modelo español empaquetados en la publicación de GitHub Pages. El motor y el modelo se sirven desde el mismo origen y se precargan en la caché del Service Worker; no se descargan desde CDN durante el reconocimiento. TextDetector se mantiene solo como alternativa limitada cuando el navegador lo implementa.

La arquitectura del adaptador OCR ya contempla Tesseract.js 7 con WebAssembly, pero sus archivos de distribución y modelos todavía no están presentes en el repositorio. Por tanto, Tesseract no está disponible en la instalación actual. No se debe mostrar como motor instalado. El adaptador solo intentará cargarlo cuando esos recursos se incorporen realmente. Como alternativa limitada, puede utilizar TextDetector si el navegador lo ofrece; esta API no es estándar ni está disponible de forma uniforme en Safari/iOS.\n\nPara activar Tesseract, será necesario empaquetar dentro de la propia aplicación:
- API y worker de Tesseract.js.
- Todas las variantes WASM requeridas por la versión elegida de `tesseract.js-core`.
- Modelos de idioma `spa` y, opcionalmente, `eng`.
- Rutas locales explícitas para worker, core y modelos.

La documentación de Tesseract.js indica que, por defecto, worker, core y modelos pueden descargarse desde CDN; para funcionamiento realmente offline hay que servirlos desde rutas locales y mantener todas las variantes del core disponibles. Por tanto, añadir solo el wrapper JavaScript o activar `TextDetector` no cumple el requisito.

PDF.js 3.11.174 y su worker también se empaquetan localmente. El adaptador renderiza cada página a un canvas limitado en resolución y la envía al worker Tesseract local. Se admiten hasta 30 páginas y 60 MB por PDF. Los documentos protegidos con contraseña deben desbloquearse antes. No se conserva una capa OCR dentro del PDF original: el texto reconocido se muestra como resultado editable y se guarda como metadato cifrado tras la confirmación.

## Flujo de OCR previsto

1. Seleccionar una imagen o un PDF desde Archivos/Fotos.
2. Decodificar y limitar resolución/páginas para evitar agotar la memoria del iPhone.
3. Ejecutar OCR en un Web Worker local; mostrar progreso y permitir cancelar.
4. Devolver texto, idioma, confianza y, cuando se solicite, bloques/posiciones.
5. Mostrar el resultado editable junto al original.
6. Guardar el texto revisado como metadato cifrado vinculado al adjunto o al registro.
7. Incorporar el texto revisado al buscador global sin indexar datos fuera del almacenamiento cifrado.

## Requisitos de aceptación OCR

- Funciona sin conexión después de instalar/actualizar la PWA y disponer de sus recursos locales.
- Ninguna petición de red al seleccionar una imagen, inicializar el motor o reconocer texto.
- Español disponible sin descarga en el primer uso; inglés opcional y también empaquetado.
- Pruebas con fotografías de iPhone, documentos inclinados, baja luz, varias columnas, texto pequeño y capturas de pantalla.
- Manejo de cancelación, cambio de pantalla, bloqueo de sesión, falta de memoria y error de carga WASM.
- El texto reconocido no se guarda hasta que la persona lo revise y confirme.
- Verificación real en Safari iOS en ambos iPhone.

## PDF multipágina: alcance y límites

- El generador actual crea PDF de imagen: cada página contiene una imagen optimizada y no una capa de texto seleccionable.
- La creación, el orden y la composición se hacen en el dispositivo.
- El siguiente refinamiento es permitir añadir páginas desde cámara/escáner además de Fotos, previsualizar miniaturas, rotar páginas y reordenarlas con controles accesibles.
- La futura integración OCR podrá generar una capa de texto invisible para PDF buscables, siempre que se validen las coordenadas y el rendimiento en Safari.
- No se debe prometer compresión avanzada, PDF/A, firma digital ni PDF accesible hasta implementar y probar expresamente esas capacidades.

## Pruebas de almacenamiento y seguridad

- Comprobar cuota disponible antes de procesar lotes grandes cuando el navegador lo permita; capturar siempre `QuotaExceededError`.
- No borrar el original si falla la generación o el cifrado del PDF.
- No marcar un adjunto como guardado hasta que la transacción IndexedDB haya terminado correctamente.
- Limpiar URLs temporales, canvas y workers al cerrar, cancelar o bloquear la sesión.
- Confirmar que copias cifradas y restauraciones conservan PDF, imágenes y metadatos asociados.


## OCR local — primera integración técnica

- Adaptador `document-ocr.js` basado en Tesseract.js 7.0.0.
- Idioma español (`spa`) empaquetado con el sitio; no se solicita al usuario descargar un modelo desde un CDN.
- El flujo de publicación descarga las dependencias de código y el modelo durante la compilación, y los publica en `vendor/ocr` bajo el mismo origen de la PWA.
- Se incluyen los núcleos WebAssembly LSTM base y SIMD-LSTM; el adaptador selecciona el compatible mediante detección de WebAssembly SIMD.
- El Service Worker precarga el motor, los dos núcleos y el modelo español para uso sin conexión después de instalar la actualización.
- La vista previa de imágenes permite abrir el OCR, revisar/corregir el resultado y guardarlo cifrado en los metadatos del adjunto original.
- El worker se termina al finalizar o cancelar; el resultado solo se persiste tras confirmación expresa.

**Pendiente de validación:** publicación real de los recursos, reconocimiento sin conexión en Safari iOS, consumo de memoria/tiempo en ambos iPhone y pruebas con documentos reales. El OCR de PDF existentes todavía no está implementado: el adaptador actual procesa imágenes.
\n\n### OCR de PDF añadido\n\n- PDF.js 3.11.174 se empaqueta en el build junto con su worker; ambos se sirven desde el mismo origen y se precargan en la caché PWA.\n- Cada PDF se procesa en memoria, página por página, hasta 30 páginas; cada página se rasteriza con un límite aproximado de 5 megapíxeles y se reconoce con Tesseract en español.\n- Los documentos protegidos por contraseña requieren desbloqueo previo; no se solicita ni se transmite la contraseña.\n- El resultado incluye separadores de página y confianza media estimada, se revisa en la interfaz y solo se guarda cifrado cuando la persona confirma.\n- El PDF original permanece intacto. No se genera todavía un PDF con capa de texto seleccionable/buscable; esa será una fase posterior.\n