# Arquitectura

La aplicación React/Next usa un documento estático con navegación cliente por rol. TypeScript estricto comprueba el contrato del cliente. Tailwind y CSS resuelven el diseño responsive. Apps Script concentra autorización, reglas, programación y escrituras sobre una hoja privada. Cloudinary conserva las fotos. Apps Script entrega los avisos directamente al servicio Web Push del navegador usando VAPID.

## Comunicación y sesión

El formulario envía usuario y contraseña por HTTPS. Apps Script busca el nombre normalizado en la hoja y verifica bcrypt con sal individual y costo 10. El registro privado credential está excluido de las vistas y de la auditoría que devuelve la API. El cliente conserva solo el token opaco en sessionStorage. El servidor guarda su hash y verifica usuario activo, versión y vencimiento de ocho horas en cada operación. Restablecer la contraseña invalida las sesiones anteriores. El acceso limita intentos por usuario y por ventana global.

El cliente envía un POST simple de tipo text/plain con JSON al endpoint /exec y sigue la redirección de ContentService. Evita cabeceras de autorización personalizadas y preflight. Lee el cuerpo JSON y distingue fallos HTTP, errores de negocio y vencimiento. El acceso externo exige una implementación anónima que se ejecute como propietario y una política Workspace compatible. El intercambio desde el origen Render se valida según TESTING.md. [Content Service](https://developers.google.com/apps-script/guides/content)

## Consistencia

LockService serializa decisiones que compiten. Cada petición reconstruye un índice privado, valida referencias y prepara filas en memoria. Una sola escritura agrupada guarda el reporte, el turno y su trazabilidad. Los horarios se eligen en el servidor y se persisten una vez por día y programación. Las ventanas asignadas al mismo barbero evitan superposiciones. Las operaciones administrativas exigen motivo. Los reportes manuales tienen un identificador estable para el reintento del formulario.

Las vistas aplican las reglas del período a los reportes vigentes. Una corrección se refleja en la siguiente lectura. El cierre guarda la liquidación. Un disparador cada cinco minutos genera turnos y entrega push con un presupuesto de envíos por ejecución. El navegador mantiene una agenda persistida y consulta novedades cada minuto mientras esté visible. [Disparadores instalables](https://developers.google.com/apps-script/guides/triggers/installable)

El archivo instalacion/Code.gs combina el backend y sus bibliotecas para el editor. Al modificar los .gs o las bibliotecas, ejecutá `npm run package:script` antes de actualizar Apps Script. El código fuente de la integración criptográfica está en tools/crypto-entry.js.
