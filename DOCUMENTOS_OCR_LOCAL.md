# Gestión de fotografías, documentos, OCR y PDF local

## Principios de arquitectura

- El procesamiento de fotografías, documentos, OCR y PDF se ejecuta en el dispositivo.
- Durante el uso no se envían imágenes, PDF ni texto reconocido a APIs, CDN o servicios externos.
- El motor OCR, los modelos y los workers se empaquetan en la publicación y se sirven desde el mismo origen de la PWA.
- El Service Worker precarga los recursos necesarios para que el OCR siga funcionando sin conexión después de instalar la actualización.
- Los originales se conservan. El texto OCR solo se guarda cuando la persona lo revisa y confirma.
- Los adjuntos y sus metadatos (favoritos, etiquetas, notas y texto OCR) se cifran en IndexedDB con la clave local de la aplicación.

## Fotografías y documentos — implementado

- Escáner local de fotografías con ajuste manual de las cuatro esquinas, corrección de perspectiva y filtros de color, blanco y negro y contraste. El original se conserva y el resultado corregido se añade como un archivo nuevo.
- Adjuntos disponibles en los formularios de los módulos, con selección desde Fotos/Archivos y escáner de cámara.
- Vista previa local de imágenes, vídeos, audio y PDF.
- Biblioteca de archivos con búsqueda por nombre, etiqueta, nota, registro asociado y texto OCR.
- Filtros por tipo de archivo y ordenación por fecha, nombre o favoritos.
- Favoritos, etiquetas y notas descriptivas guardados como metadatos cifrados.
- Galería de fotos y vídeos con búsqueda, filtros y favoritos.
- El texto OCR guardado se incorpora al buscador global, sin indexar los datos fuera del dispositivo.

## OCR local — implementado

Motor principal: Tesseract.js 7.0.0 con WebAssembly y modelo español `spa`.

- El build empaqueta Tesseract.js, su worker, núcleos WebAssembly LSTM base y SIMD-LSTM, y el modelo español comprimido.
- PDF.js 3.11.174 y su worker se empaquetan para poder renderizar PDF página por página.
- Los recursos se sirven desde el mismo origen; el Service Worker los precarga.
- Se selecciona el núcleo SIMD cuando el navegador lo admite y se utiliza el núcleo base como alternativa.
- Si Tesseract no está disponible, solo se ofrece TextDetector como alternativa local cuando el navegador realmente lo implementa. La aplicación no finge que el OCR está disponible en navegadores sin motor.
- El reconocimiento de PDF procesa cada página en memoria y une el texto con separadores de página.
- Límites actuales: imagen 25 MB; PDF 60 MB; PDF de hasta 30 páginas; renderizado limitado aproximadamente a 5 megapíxeles por página.
- Los PDF protegidos por contraseña deben desbloquearse previamente. La aplicación no pide ni transmite contraseñas.
- El resultado muestra confianza estimada y permite revisar/corregir el texto antes de guardarlo cifrado junto al adjunto original.
- Los workers, canvas y recursos temporales se liberan al finalizar o cancelar.

## PDF multipágina — implementado

- Selección de varias imágenes, ordenación y retirada de páginas antes de crear el documento.
- Cada imagen se optimiza en memoria y se compone en una página A4.
- Límite de 30 páginas y 40 MB de imágenes de entrada. El PDF generado también queda limitado a 40 MB para que pueda guardarse como adjunto cifrado sin superar el máximo de almacenamiento por archivo.
- El PDF se añade a la cola de adjuntos del registro y se cifra al guardar.
- Opción activada por defecto para añadir una capa de texto OCR invisible y alineada con las palabras reconocidas; permite buscar y seleccionar texto sin alterar visualmente la imagen original.
- La capa usa los cuadros de palabra del OCR local y una fuente PDF estándar con codificación WinAnsi para caracteres habituales del español. Los caracteres fuera de esa codificación se sustituyen de forma segura.

## Límites y siguientes mejoras

- La capa OCR de PDF generado depende de que Tesseract local esté disponible y reconozca texto; puede haber errores de precisión, palabras omitidas o posiciones aproximadas. Se puede desactivar al crear el PDF.
- El escáner fotográfico ya permite recortar mediante ajuste de las cuatro esquinas, corregir perspectiva y aplicar filtros antes de guardar una copia; no modifica el original. Esto no equivale a un editor de páginas PDF.
- El generador PDF aún no ofrece rotación de página, recorte visual de páginas PDF ya incorporadas ni reordenación mediante arrastre (la selección inicial sí permite ordenar y retirar imágenes).
- No se promete PDF/A, firma digital, compresión avanzada ni accesibilidad PDF hasta implementar y probar esas capacidades.
- La publicación y las pruebas automatizadas no sustituyen la comprobación en Safari iOS real: hay que validar uso offline, memoria, velocidad y calidad OCR en ambos iPhone.
- Antes de procesar grandes lotes conviene comprobar cuota disponible y gestionar explícitamente `QuotaExceededError`; no se debe borrar un original si falla la generación o el cifrado.

## Pruebas

Las pruebas automatizadas cubren generación PDF multipágina, selección de motor OCR, renderizado de PDF página a página con PDF.js simulado, cifrado de metadatos, ausencia de llamadas de red en los adaptadores y filtros de la biblioteca. La validación en dispositivos físicos sigue pendiente.
