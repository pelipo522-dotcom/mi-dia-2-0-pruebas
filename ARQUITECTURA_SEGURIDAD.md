# Arquitectura de seguridad — Mi Día 2.0

## Estado vigente — versión 2.0.0-test.64 (8 de diciembre de 2026)

Este bloque describe el código actual. Las secciones posteriores que llevan el título «fase técnica» son el historial de implementación y pueden contener estados antiguos; no deben interpretarse como descripción del estado actual.

### Implementado en el código de pruebas

- `crypto.js`: AES-256-GCM, IV de 96 bits aleatorios, AAD por finalidad e identificador, PBKDF2-HMAC-SHA-256 con 310.000 iteraciones y salt de 128 bits; clave de datos aleatoria envuelta con contraseña maestra.
- `db.js`: IndexedDB v3 conserva los almacenes heredados y usa `secureData`, `secureAttachments` y `security`. Los datos principales, bytes de adjuntos y metadatos de asociación/fecha/nombre/tipo/tamaño se almacenan cifrados.
- `security.js`: contraseña maestra obligatoria al iniciar una sesión nueva; PIN de 4–6 cifras opcional y efímero, válido solo mientras la clave permanezca en memoria; bloqueo por inactividad y limpieza de estado de sesión.
- Migración inicial: conserva el origen antiguo hasta verificar los datos y adjuntos cifrados; si no puede eliminar copias antiguas en claro, bloquea el inicio y permite reintentar la limpieza tras autenticarse.
- Copia v3: exportación manual cifrada de datos y adjuntos, contraseña comprobada, validación de formato/integridad/tamaños/IDs y límite de 100 MB de adjuntos.
- Restauración: descifra y valida antes de escribir, prepara todos los registros nuevos, descarga una copia cifrada previa y exige confirmación del usuario; datos principales y adjuntos se sustituyen en una única transacción IndexedDB.
- Importación heredada: los JSON antiguos sin cifrar se aceptan únicamente tras advertencia y confirmación explícitas; después se guardan en el almacenamiento cifrado actual.
- Recordatorios de copias: intervalo local configurable y aviso en Inicio; no se generan copias automáticas.

### Lo que no debe afirmarse todavía

- No es una auditoría de seguridad independiente ni una garantía frente a un dispositivo comprometido, navegador manipulado o malware.
- El PIN rápido no cifra la clave ni equivale a Face ID o a un autenticador respaldado por hardware.
- La bóveda privada separada ya está implementada en la rama de pruebas: object store IndexedDB propio, clave envuelta con contraseña independiente y registros cifrados. Ya dispone de exportación/restauración cifrada independiente. Aún faltan auditoría de la gestión de secretos y pruebas reales de IndexedDB/Safari. Las notas de voz se guardan como adjuntos cifrados y se descartan al abandonar la pantalla o bloquear la sesión. La solicitud de micrófono se vuelve a validar tras conceder el permiso para evitar que una respuesta tardía inicie una grabación en otra pantalla o sesión.
- Las pruebas automatizadas de Web Crypto se ejecutan con Node.js; no prueban IndexedDB, ciclo de vida, rendimiento ni persistencia real en Safari/iOS.
- No se ha completado el round-trip funcional de copia/restauración ni las pruebas de fallo de cuota/rollback en iPhone.
- La descarga del respaldo previo depende de que el usuario confirme que lo encuentra en Archivos; la PWA no puede comprobarlo por sí sola.
- JavaScript no puede garantizar el borrado físico inmediato de todas las copias de una clave en memoria.

### Próximas pruebas obligatorias

1. Probar creación de contraseña, cierre, recarga y desbloqueo en Safari/iOS.
2. Probar PIN correcto/incorrecto, cinco intentos, bloqueo, retorno desde segundo plano y pérdida de sesión.
3. Probar adjuntos grandes, metadatos cifrados, migración interrumpida y recuperación.
4. Probar copia v3, contraseña errónea, archivo manipulado, importación JSON antigua con advertencia, restauración correcta y fallo de almacenamiento.
5. Verificar que la restauración fallida conserva el estado anterior y que los adjuntos mantienen su asociación.
6. Completar auditoría de la gestión de secretos y pruebas reales de la bóveda privada en Safari/iOS.

---

## Historial de implementación

Las secciones siguientes documentan fases anteriores del desarrollo. Sus frases de «pendiente» describen el estado de aquel momento, no necesariamente el código actual. Se conservan como registro técnico de decisiones y cambios.

- Notas de voz: grabación local con permiso explícito de micrófono, archivo de audio cifrado como adjunto y reproducción desde el dispositivo. Pendiente comprobar MediaRecorder y permisos en Safari/iPhone.


Validación estática consolidada test 64: 123 pruebas superadas y 0 fallos (run 48103075625). La batería incluye comprobaciones de sintaxis para el importador Apple Salud, pruebas criptográficas Web Crypto y pruebas de parser XML por fragmentos. No sustituye una auditoría independiente ni pruebas reales de Safari/iOS, permisos, almacenamiento y restauración en dispositivo.


Test 63: la exportación cifrada general se prueba mediante integración con Web Crypto y almacenamiento IndexedDB simulado, incluyendo contraseña incorrecta, alteración de ciphertext, adjuntos y límites. No se ha probado aún el comportamiento real de cuota, transacciones abortadas ni recuperación en Safari/iOS.


Validación test 63: 123/123 pruebas automatizadas superadas (run 48103075625). Se incluye una integración automatizada de copia/restauración con Web Crypto y almacenamiento IndexedDB simulado. No equivale a una prueba real de persistencia/rollback en Safari/iOS.


La batería también simula un aborto de transacción al restaurar la copia general y comprueba que el snapshot anterior y sus adjuntos siguen disponibles. No sustituye una prueba de IndexedDB real en Safari/iOS.


## Organización de accesos — test 64
El orden de módulos se guarda en `data.settings.moduleOrder`, cifrado junto con el resto de datos locales. La lista se valida contra los módulos conocidos, elimina duplicados y añade automáticamente los módulos nuevos u omitidos. El menú lateral y la cuadrícula de Inicio comparten el orden; la navegación inferior móvil mantiene Inicio, Agenda, Hábitos y Gastos para conservar una referencia estable.


Validación test 64: 123/123 pruebas superadas (run 48103075625). Se incluyen pruebas de migración interrumpida y reintento, restauración cifrada con adjuntos, gráficos locales de bienestar, dietas con fotografías cifradas y OCR experimental opcional, además de pruebas de ordenación de módulos. El OCR depende de una API no estándar y no se considera disponible en Safari/iPhone sin comprobación real.
