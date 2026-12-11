# Datos y trazabilidad

La inicialización crea la hoja privada Registro con ocho columnas. Cada fila contiene entidad, identificador, fecha UTC, actor, rol, operación, motivo serializado y datos JSON. Las versiones sucesivas comparten entidad e ID. El estado actual corresponde a su última versión. Las relaciones internas usan UUID. Una fila conserva la versión anterior al efectuar una corrección. Administración puede consultar antes y después.

| Entidad | Identidad y contenido |
|---|---|
| user | UUID, nombre, usuario de acceso, rol, activo y versión de acceso |
| credential | UUID del usuario y hash bcrypt con sal propia, de acceso exclusivo al backend |
| session | Hash del token aleatorio, UUID de usuario, versión y vencimiento |
| type | UUID, nombre y preguntas de un control adicional |
| rule | Mes efectivo, base, bonos, mínimos, umbrales y límites. La primera versión arranca en 2000-01 |
| report | UUID de operación, UUID de barbero y autor, tipo, fecha y hora locales, respuestas, observaciones, turno opcional, estado y fechas de edición |
| schedule | UUID, modalidad, cantidad por día elegido, semana o mes, grupo, ventana de trabajo, días, horarios fijos y plazo |
| slot / generated | Turno persistente y marca de generación única por programación y fecha. missing indica turnos sin espacio |
| absence | Cierre del local o ausencia individual por fecha |
| plan / import | Jornadas y facturación por barbero y mes, con marca de migración opcional |
| close | Resultado definitivo, versión íntegra de reglas, aprobación y reaperturas |
| image | UUID de barbero y porcentaje real, identificador público y URL versionada |
| device / notice | Suscripción Web Push privada por dispositivo y confirmación de envío por turno y dispositivo |

El cierre congela el resumen y bloquea cambios a los reportes de ese período hasta la reapertura. El registro conserva los reportes originales y sus cambios. Las versiones anteriores pueden reconstruirse hasta el instante de cierre. Al desactivar un usuario se conserva su UUID. La auditoría de la aplicación excluye tokens y sesiones.

Los valores libres se serializan dentro de JSON, y las columnas de texto usan formato literal. El CSV protege las celdas con prefijos interpretables como fórmulas. No se debe editar el registro desde Sheets durante la operación normal.
