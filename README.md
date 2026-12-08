# Mi Día 2.0

Aplicación web progresiva (PWA) personal, con almacenamiento local por instalación.

## Desarrollo
- La rama de trabajo es `mi-dia-2-0`; la rama `main` se mantiene separada.
- Archivos principales: `index.html`, `styles.css`, `app.js`, `manifest.json` y `sw.js`.
- El contenido personal se guarda en el almacenamiento local del navegador de cada dispositivo. No existe sincronización entre móviles.

## Especificación completa
El alcance funcional acordado, incluidos los requisitos generales, los 12 apartados, las funciones transversales, la privacidad, la seguridad y las limitaciones técnicas, está documentado en [ESPECIFICACION.md](./ESPECIFICACION.md). Este documento es la referencia para completar el producto; no significa que todas esas funciones estén implementadas todavía.

## Módulos incluidos en esta base
Inicio; calendario y tareas; hábitos; gastos y presupuestos; diario y recuerdos; compras y menús; clases particulares; viajes y proyectos; Mi espacio; documentos y archivos.

## Funciones disponibles en esta fase
- Crear y consultar registros básicos de los módulos.
- Marcar tareas como completadas y registrar el cumplimiento diario de hábitos.
- Resumen inicial de tareas, eventos, hábitos y balance.
- Calendario mensual con eventos y tareas.
- Exportación de eventos en formato iCalendar (.ics).
- Exportación e importación manual de copias JSON.
- Preferencia de tema claro/oscuro.
- Consulta meteorológica mediante Open-Meteo cuando hay conexión.
- Diseño adaptable a móvil y escritorio.

## Pendiente antes de considerar la versión completa
- Cifrado integral de los datos, contraseña maestra, PIN y bloqueo automático.
- Cifrado de copias de seguridad y bóveda privada.
- Almacenamiento y gestión real de fotografías y archivos binarios con IndexedDB.
- Sincronización/recordatorios de notificaciones locales con las limitaciones de iOS.
- Fuente de noticias verificada para nueve noticias diarias (3 Málaga, 3 Andalucía y 3 nacionales).
- Ampliación y verificación del santoral.
- Funciones avanzadas: recurrencias, estadísticas históricas, menús/recetas detallados, seguimiento académico, etapas de proyectos e informes.
- Pruebas funcionales en Safari iOS, instalación PWA, modo sin conexión y restauración de copias.

**Aviso:** esta rama es una base de desarrollo. No se debe presentar como versión final ni almacenar información sensible hasta implementar y probar las medidas de seguridad pendientes.

- [Arquitectura de seguridad y migración](./ARQUITECTURA_SEGURIDAD.md)


## Vista previa en iPhone

Esta rama se publica como una **vista previa de pruebas**, separada de la aplicación original. Antes de probarla:
- Utiliza datos ficticios; no introduzcas información personal ni documentos reales.
- La validación automática no sustituye las pruebas funcionales en Safari/iOS.
- Para publicar la vista previa, configura GitHub Pages con origen **GitHub Actions** en Settings → Pages. Después, avísanos para activar el despliegue desde la rama `mi-dia-2-0`.
- El sitio es público: el aviso de pruebas y la etiqueta noindex no son mecanismos de privacidad. El código del repositorio también es público.
