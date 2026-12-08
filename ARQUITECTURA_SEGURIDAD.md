# Arquitectura de seguridad — Mi Día 2.0

Estado: implementación en desarrollo. Las secciones de estado distinguen lo incorporado de lo pendiente; todavía no se considera validado en Safari/iOS.

## Estado de implementación (8 de diciembre de 2026)

Se ha añadido `crypto.js` como núcleo criptográfico aislado. Incluye derivación PBKDF2-HMAC-SHA-256, generación de clave AES-256-GCM, envoltura y desenvoltura de la clave de datos, cifrado/descifrado de bytes y JSON, IV/salt aleatorios y datos autenticados adicionales (AAD). Se validó la sintaxis JavaScript y varios invariantes estáticos.

**Este módulo todavía no está conectado a la aplicación ni cifra datos existentes.** No se ha modificado el arranque, la persistencia, IndexedDB, los adjuntos, la bóveda ni el sistema de copias. No se debe activar ni desplegar como seguridad terminada. Falta medir el coste de PBKDF2 en Safari/iPhone, realizar pruebas criptográficas de ida y vuelta y manipulación, y diseñar e implementar la migración recuperable.

## Segunda fase técnica: almacenamiento cifrado preparado (8 de diciembre de 2026)

Se ha actualizado `db.js` a IndexedDB versión 2. La actualización conserva el almacén legado `attachments` y crea tres almacenes nuevos, sin borrar ni transformar los registros existentes:

- `secureData`: registro raíz con el sobre cifrado de los datos principales.
- `secureAttachments`: bytes y metadatos de adjuntos cifrados por separado con AES-GCM; el identificador de documento y fechas técnicas quedan como metadatos de índice.
- `security`: configuración de autenticación y sobre de la clave de datos, nunca la contraseña.

Se añadieron APIs separadas para guardar/leer datos cifrados y adjuntos cifrados. El módulo criptográfico se carga antes de `db.js` y ambos quedan incluidos en la caché del Service Worker versión 15.

**Límite importante:** la aplicación todavía utiliza `localStorage` y el almacén legado para su funcionamiento normal. Las APIs cifradas son una vía paralela de preparación; aún no existe flujo de alta de contraseña, desbloqueo, migración, ni cifrado integral activo. No desplegar ni considerar protegidos los datos por estos cambios.

Comprobaciones realizadas: sintaxis de `crypto.js`, `db.js` y `app.js`; presencia de los almacenes y APIs nuevas; conservación del almacén anterior; orden de carga de scripts y presencia del nuevo módulo en la caché PWA. No se ha ejecutado todavía una prueba real de IndexedDB/WebCrypto en Safari iOS.

## Tercera fase técnica: acceso y migración inicial integrados (8 de diciembre de 2026)

Se ha añadido `security.js` y una pantalla de acceso inicial. En una instalación sin configuración de seguridad, solicita crear y repetir una contraseña maestra de al menos 12 caracteres. En instalaciones ya configuradas, solicita la contraseña para desenvolver la clave de datos.

El alta realiza una migración controlada:
1. Lee el registro legado `midia20_data` y los adjuntos del almacén anterior sin modificarlos.
2. Genera una clave de datos AES-GCM y cifra el registro principal y los adjuntos.
3. Vuelve a descifrar el resultado y comprueba la igualdad del JSON, el número de archivos y sus metadatos esenciales.
4. Solo después guarda la configuración con la clave de datos envuelta por la contraseña.
5. Intenta limpiar los datos antiguos; si esa limpieza se interrumpe, vuelve a intentarlo después de un desbloqueo correcto.

La aplicación ahora espera a la autenticación antes de renderizar, guarda los cambios principales cifrados y utiliza los nuevos métodos cifrados para los adjuntos. Se desactivaron temporalmente las copias/restauraciones JSON sin cifrar para evitar exportar datos sensibles en claro.

**Limitaciones pendientes:** no hay PIN rápido ni bloqueo automático todavía; tampoco está implementado el nuevo formato de copias cifradas. No se ha probado la ejecución real en Safari/iPhone, ni el comportamiento ante cierre forzado durante cada fase de migración. La comprobación realizada hasta ahora es estática (sintaxis y presencia/orden de funciones). No considerar esta fase validada para datos importantes hasta completar pruebas en dispositivo y revisar la limpieza del almacenamiento legado.

## Cuarta fase técnica: copias cifradas y restauración (8 de diciembre de 2026)

Se ha implementado el formato de copia v3. La copia contiene datos y adjuntos dentro de un único payload cifrado con AES-256-GCM. Cada copia genera una clave aleatoria independiente, protegida mediante PBKDF2-HMAC-SHA-256 y AES-GCM con la contraseña que introduce el usuario. La contraseña no se guarda. Para exportar se vuelve a verificar la contraseña maestra de la instalación.

La restauración solicita la contraseña de la copia mediante un campo protegido, descifra y valida su estructura, solicita la contraseña maestra actual y genera primero un respaldo cifrado del estado existente. La aplicación inicia la descarga del respaldo previo y pide confirmación de que se ha guardado antes de continuar. La sustitución de los datos principales y de todos los adjuntos se ejecuta en una única transacción IndexedDB de lectura/escritura, tras preparar y verificar los registros nuevos; si la transacción falla, no se completa la sustitución.

Se ha corregido también la migración de adjuntos para conservar sus identificadores originales, de modo que no se rompan las referencias desde los registros. La verificación de migración compara ahora también los identificadores. Los diálogos de contraseña usan campos de tipo password; las contraseñas no se escriben en la copia ni se guardan en la aplicación.

**Límites:** el tamaño total de adjuntos por copia se limita provisionalmente a 100 MB para reducir riesgos de memoria en Safari/iPhone. La restauración requiere una instalación ya desbloqueada y no es un mecanismo de transferencia automática entre móviles. No se ha probado aún el flujo en Safari iOS ni la descarga/selección real de archivos en el dispositivo. Las comprobaciones actuales son estáticas; antes de confiar en copias importantes hay que probar exportación, contraseña incorrecta, archivo alterado, restauración correcta y fallo de almacenamiento en un iPhone.

## 1. Auditoría del estado actual

- Los datos de negocio se leen y escriben en `localStorage` bajo la clave `midia20_data` como JSON legible.
- Los archivos adjuntos se guardan como `Blob` sin cifrar en IndexedDB (`mi-dia-2-0-local`, versión 1, almacén `attachments`).
- La copia actual es formato v2: JSON legible con datos y adjuntos codificados en Base64. Base64 no es cifrado.
- La restauración v2 valida parte de la estructura y crea una copia previa, pero no ofrece confidencialidad ni autenticidad criptográfica.
- La aplicación carga y renderiza los datos inmediatamente al evaluar `app.js`; el almacenamiento cifrado requiere convertir el arranque en asíncrono.
- Las llamadas a `save()` son síncronas y numerosas. Deben migrarse a una capa de persistencia asíncrona con cola para evitar escrituras fuera de orden y pérdidas.
- La bóveda, contraseña maestra, PIN y bloqueo real todavía no existen.

## 2. Objetivos y límites

1. Cifrar los datos personales completos y los archivos adjuntos en reposo, no solo las copias.
2. Mantener el funcionamiento local y sin servidor; la clave y los datos no se envían a terceros.
3. No sobrescribir ni eliminar datos antiguos hasta que la migración haya sido verificada.
4. No guardar contraseñas, PIN, claves derivadas ni claves de cifrado en texto claro.
5. No llamar «cifrado total» a la solución si algún almacén o metadato sensible sigue legible.
6. La protección del almacenamiento del navegador no protege frente a un dispositivo desbloqueado, código malicioso ejecutado en el mismo origen, extensiones comprometidas o una persona que ya tenga acceso a la sesión desbloqueada. Se necesita bloqueo del propio iPhone además de la app.

## 3. Diseño criptográfico propuesto

- Cifrado autenticado AES-GCM de 256 bits.
- Nonce/IV aleatorio de 96 bits nuevo para cada cifrado; nunca reutilizar un IV con la misma clave.
- Salt aleatoria de al menos 128 bits para cada derivación de contraseña.
- Derivación mediante PBKDF2-HMAC-SHA-256 con un coste calibrado en iPhone. Se fijará un mínimo documentado y se probará el tiempo real en Safari antes de decidir el valor definitivo.
- Generar una clave de datos aleatoria (DEK) independiente. Cifrar los datos y adjuntos con esa DEK; proteger la DEK con una clave derivada de la contraseña maestra (key wrapping).
- Incluir como datos autenticados adicionales (AAD) el propósito, identificador y versión del formato, para impedir intercambiar ciphertexts entre tipos de registro.
- Usar `crypto.getRandomValues` para sales, IVs y material aleatorio. No usar `Math.random` para seguridad.
- Guardar solo parámetros públicos (salt, IV, versión, algoritmo y ciphertext). Nunca guardar la contraseña ni la clave derivada.
- La clave de datos descifrada solo permanece en memoria durante la sesión desbloqueada; se elimina de referencias al bloquear, cerrar o abandonar la aplicación. JavaScript no permite garantizar borrado físico inmediato de todas las copias de memoria.

## 4. Política de PIN aprobada por el usuario

El usuario ha aceptado esta política: contraseña maestra obligatoria al iniciar una sesión nueva o después de cerrar/reiniciar la aplicación; PIN opcional de 4–6 cifras solo para desbloqueo rápido mientras la clave de datos permanezca en memoria durante la sesión. Si se pierde esa sesión, se vuelve a pedir la contraseña maestra. El PIN no se tratará como clave criptográfica ni como sustituto equivalente de la contraseña.

## 5. Diseño técnico del PIN y límites

Un PIN corto no tiene entropía suficiente para proteger por sí solo una clave de cifrado. Derivar una clave AES directamente del PIN, aunque se use PBKDF2, permitiría probar las combinaciones fuera de línea si alguien copia el almacenamiento. Los contadores de intentos en JavaScript/IndexedDB no solucionan ese ataque porque pueden modificarse o eliminarse.

Por tanto, no se implementará un PIN como sustituto criptográfico de la contraseña maestra sin un autenticador respaldado por hardware que haya sido probado en Safari/iOS.

Comportamiento seguro propuesto:
- Contraseña maestra obligatoria al iniciar una sesión nueva o después de recargar/cerrar la PWA.
- PIN opcional como desbloqueo rápido solo mientras la sesión y la clave de datos sigan vivas en memoria, si el usuario vuelve a la app tras un bloqueo visual sin que la sesión haya sido destruida.
- Al cerrar/reiniciar la app, expirar la sesión o perder la clave en memoria, se vuelve a pedir la contraseña maestra.
- Una futura opción biométrica/passkey solo se ofrecerá tras verificar compatibilidad y resistencia real en iPhone/Safari.

Esta limitación debe explicarse al usuario antes de activar el PIN. No presentar el PIN como equivalente a una contraseña robusta.

## 6. Almacenamiento

### Datos principales
- Ampliar IndexedDB de versión 1 a una versión nueva con un almacén para el sobre cifrado de datos.
- Mantener la clave local `midia20_data` únicamente como fuente de migración temporal.
- Cifrar el objeto completo de datos antes de persistirlo. El JSON descifrado solo existe en memoria durante la sesión abierta.
- Evitar escrituras concurrentes: cola serializada, control de errores y confirmación de persistencia.
- La interfaz debe mostrar error de guardado y no confirmar éxito si IndexedDB falla.

### Archivos adjuntos
- Cifrar el contenido binario de cada adjunto con AES-GCM y un IV nuevo.
- Cifrar también nombre, MIME, tamaño y relación con el documento; no dejar índices de `documentId` en claro si se quiere minimizar metadatos expuestos.
- Adaptar vista previa, descarga, galería, papelera y exportación para descifrar bajo demanda.
- No crear URL de objeto con datos descifrados más tiempo del necesario; revocar URLs al cerrar vista previa, bloquear o cambiar de pantalla.
- El esquema actual de IndexedDB v1 debe migrarse sin borrar registros.

## 7. Migración no destructiva desde el almacenamiento actual

1. Detectar si existe `midia20_data` o adjuntos v1.
2. Antes de cambiar nada, ofrecer/crear una copia de seguridad de migración v2 y advertir claramente que no está cifrada.
3. Pedir y confirmar la nueva contraseña maestra; comprobar que el usuario puede volver a introducirla.
4. Leer los datos y adjuntos antiguos sin alterarlos.
5. Cifrar y escribir el nuevo conjunto en una transacción/flujo recuperable.
6. Leer de nuevo, descifrar y validar recuentos, estructura, IDs y tamaño de los adjuntos.
7. Solo después de validar, marcar la migración como completada y ofrecer eliminar la copia temporal en claro.
8. No borrar automáticamente el origen si cualquier fase falla. Permitir reintentar o restaurar.
9. Si el usuario cancela, la instalación debe seguir pudiendo abrir el formato antiguo y no quedar bloqueada.

La migración debe ser idempotente: recargar o interrumpir el proceso no puede duplicar ni destruir datos.

## 8. Copias de seguridad

- Mantener lectura de copias v2 sin cifrar, mostrando advertencia antes de importarlas.
- Crear formato v3 cifrado con cabecera de versión, KDF, salt, IV, algoritmo y ciphertext autenticado.
- Incluir todos los datos y adjuntos dentro del contenido cifrado; los metadatos externos deben limitarse a lo imprescindible.
- Usar una contraseña de copia o la contraseña maestra con derivación y salt propios. La restauración debe pedirla y verificar autenticidad antes de modificar el almacenamiento.
- Validar íntegramente el contenido descifrado antes de restaurar.
- Crear una copia de seguridad previa cifrada antes de cualquier sustitución.
- Restaurar de forma atómica o con staging y rollback; nunca borrar el estado actual antes de validar y escribir el nuevo.
- No exportar contraseñas ni secretos de la bóveda en informes o copias generales sin una decisión explícita separada.

## 9. Bóveda privada

- Almacén lógico separado del resto de datos.
- Cifrado autenticado con clave derivada de la contraseña maestra o clave específica protegida por ella.
- Excluir por defecto de búsquedas globales, informes, PDF, impresión, exportaciones ordinarias y asistente local.
- Revelar/copiar un secreto solo tras acción explícita; ocultar de nuevo al salir o bloquear.
- No afirmar que un gestor de contraseñas web ofrece la misma resistencia que un gestor nativo con integración de hardware.

## 10. Bloqueo y ciclo de vida

- Bloqueo manual y por inactividad configurable.
- Escuchar eventos de visibilidad y ciclo de vida compatibles; bloquear al abandonar/ocultar la app según política acordada.
- Al bloquear: ocultar la interfaz sensible, cancelar tareas de descifrado pendientes cuando sea posible, revocar URLs de adjuntos y limpiar referencias de claves/datos.
- No confiar en `sessionStorage` como mecanismo de seguridad.
- El bloqueo visual por sí solo no cifra datos ni protege contra acceso al origen; debe estar unido al estado criptográfico de la sesión.

## 11. Pruebas obligatorias antes de declararlo terminado

- Cifrado/descifrado de texto, Unicode, datos grandes y adjuntos binarios.
- IV distinto por cifrado; rechazo de ciphertext alterado, IV incorrecto, contraseña incorrecta y AAD incorrecto.
- Persistencia y recuperación de claves en Safari iOS; compatibilidad de IndexedDB y Web Crypto.
- Arranque, bloqueo, reanudación, cierre, recarga, pérdida de memoria y expiración.
- Migración interrumpida en cada fase, sin pérdida ni duplicación.
- Copias v2, v3, contraseña errónea, archivo corrupto, adjuntos grandes y rollback.
- Borrado/recuperación de papelera, galería, vista previa y descargas.
- Pruebas reales en iPhone; pruebas de escritorio no sustituyen a Safari/iOS.

## 12. Criterio de aceptación

La seguridad no se considerará terminada hasta que datos principales, adjuntos y copias estén cifrados y autenticados, la migración sea recuperable, el bloqueo destruya el estado de sesión razonablemente y las pruebas reales en iPhone hayan pasado. Hasta entonces, la app debe describirse como almacenamiento local sin cifrado completo.


## Quinta fase técnica: PIN rápido y bloqueo por inactividad (8 de diciembre de 2026)

Se ha añadido un PIN rápido opcional de 4–6 cifras y un bloqueo por inactividad configurable (desactivado, 1, 5, 10 o 15 minutos; valor inicial de 5 minutos).

- El PIN se deriva con PBKDF2-HMAC-SHA-256 (120.000 iteraciones) y una sal aleatoria, pero **el verificador y la sal solo permanecen en memoria**. No se guardan en IndexedDB, LocalStorage ni en una copia.
- El PIN no cifra ni envuelve la clave de datos. Solo permite retirar la pantalla de bloqueo visual mientras la clave de la sesión sigue viva en memoria.
- Después de recargar, cerrar, reiniciar o perder la sesión, la app vuelve a pedir la contraseña maestra. El PIN debe configurarse de nuevo tras ese acceso.
- Tras cinco intentos fallidos se aplica una espera temporal de 30 segundos en la sesión actual. Este control no es una defensa frente a alguien que controla el navegador o el código en ejecución.
- La app comprueba la inactividad y el tiempo que ha permanecido en segundo plano. También intenta destruir la sesión al recibir `pagehide`; el comportamiento exacto depende de Safari/iOS y de si el sistema suspende o termina la PWA.

**Limitaciones importantes:** el PIN rápido no equivale a Face ID ni a una protección respaldada por hardware. Un atacante con control del dispositivo desbloqueado o del contexto JavaScript de la app podría eludir una pantalla de bloqueo visual. La disponibilidad del PIN durante el retorno desde segundo plano depende del ciclo de vida real de Safari/iOS. No se ha probado aún en un iPhone; la fase sigue siendo una implementación estática pendiente de validación en dispositivo.

Comprobaciones previstas antes de considerar esta fase terminada: configuración/cambio/eliminación del PIN; PIN correcto e incorrecto; límite de intentos; bloqueo por inactividad; reanudación tras segundo plano; cierre, recarga y pérdida de sesión; contraseña maestra obligatoria después de perder la clave; y funcionamiento de copias cifradas tras bloquear y desbloquear.


## Validación automatizada de la quinta fase (8 de diciembre de 2026)

Se incorporó el flujo de GitHub Actions `.github/workflows/validate-security.yml` y la batería `tests/security-static.test.mjs`.

**Resultado del primer flujo:** correcto (GitHub Actions, ejecución `48023318074`, commit `754906ae0ec378a2a03c64ec938a7ddb56816543`). El trabajo ejecutó correctamente:
- `node --check` sobre `crypto.js`, `db.js`, `security.js`, `app.js` y `sw.js`.
- 10 pruebas automáticas estáticas de PIN, bloqueo, limpieza de sesión, presencia de interfaces, persistencia cifrada y versión de caché.

Este resultado confirma sintaxis y condiciones estáticas del código, **no** el comportamiento funcional en un navegador real. No prueba WebCrypto con claves reales, IndexedDB, descargas/restauraciones, ciclo de vida de Safari, suspensión de iOS, accesibilidad ni resistencia ante manipulación del navegador.

### Lista de pruebas manuales pendiente en iPhone

1. Abrir la versión de pruebas en Safari y crear una contraseña maestra.
2. Cerrar y volver a abrir: confirmar que pide la contraseña maestra.
3. Configurar un PIN de cuatro cifras; comprobar que acepta y que rechaza PIN no coincidentes o fuera de rango.
4. Usar «Bloquear ahora» y desbloquear con el PIN correcto.
5. Probar un PIN incorrecto y verificar el mensaje; tras cinco intentos, comprobar la espera temporal.
6. Seleccionar un minuto de inactividad, dejar la app sin tocar y comprobar el bloqueo.
7. Mandar la app a segundo plano y volver antes y después del tiempo configurado.
8. Recargar y cerrar/reabrir la pestaña o PWA; comprobar que exige contraseña maestra y que el PIN ya no está configurado.
9. Crear un registro y adjuntar una imagen; comprobar que siguen disponibles después de cerrar y volver a autenticar.
10. Crear una copia cifrada, restaurarla y verificar que se recuperan datos y adjuntos.
11. Interrumpir una restauración antes de confirmar; comprobar que los datos actuales siguen intactos.

La versión de pruebas no se ha publicado ni desplegado en GitHub Pages. No se debe introducir información personal importante hasta completar estas pruebas en el dispositivo.


## Preparación de vista previa web (8 de diciembre de 2026)

Se ha preparado una publicación manual y aislada desde la rama `mi-dia-2-0` mediante el flujo `.github/workflows/deploy-preview.yml`. El flujo copia únicamente los archivos de ejecución a `_site` y los publica como artefacto de GitHub Pages; no modifica `main` ni el repositorio original.

La interfaz muestra una franja persistente **VERSIÓN DE PRUEBAS** y recomienda utilizar datos ficticios. Se añade `noindex,nofollow` como indicación a buscadores, pero esto no hace privado el sitio ni impide que alguien con el enlace lo abra.

**Activación pendiente del propietario:** en el repositorio de pruebas, abrir Settings → Pages → Build and deployment → Source y elegir **GitHub Actions**. Cuando esté configurado, avisarme: haré un pequeño commit marcador en la rama `mi-dia-2-0` que disparará automáticamente el despliegue. El flujo solo se activa cuando cambia `preview-release.txt`. La URL prevista es `https://pelipo522-dotcom.github.io/mi-dia-2-0-pruebas/`; solo debe considerarse publicada cuando el flujo termine correctamente y se compruebe la página desde el iPhone.

No se ha cambiado el origen actual de GitHub Pages porque la integración disponible no permite modificar la configuración de Pages del repositorio. La vista previa no se ha desplegado todavía.
