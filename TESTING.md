# Verificación

## Resultado de esta entrega

Las pruebas del backend y Chrome incluyen el cupo semanal y mensual, la edición desde la lista y el cambio de reglas y mínimos del mes en curso. La compilación estática generó out y se comprobó que instalacion/Code.gs contiene todas las fuentes del backend. La batería comprueba el acceso local, el bloqueo temporal, la renovación de contraseña y las sesiones por rol. Chrome recorre el formulario y los paneles con un backend en memoria. La comprobación con la hoja privada desplegada se describe al final.

## Pruebas locales reproducibles

Ejecutá `npm ci`, `npm test`, `npm run test:browser` y `npm run build` desde la raíz. Las pruebas de interfaz usan Chrome instalado. Para Edge definí PLAYWRIGHT_CHANNEL=msedge. Playwright inicia un servidor local en el puerto 3294; la URL del servicio de prueba solo está presente en ese proceso.

Las pruebas Node cargan los archivos .gs reales en un entorno aislado, con almacenamiento en memoria y adaptadores Google de prueba. Comprueban los tres paneles reales, nueve niveles, bordes de duración, umbral parcial de ingresos, excepción, falta crítica, escalones de reseñas, usuario nuevo y desactivado, alta, permisos, vencimiento, salida, ausencia, agenda, duplicados, corrección, invalidación, cambio de mes, fotos, cierre y reapertura. La prueba de doble registro procesa las dos solicitudes en el orden serial que impondría el bloqueo. La contención física de LockService requiere la prueba real siguiente.

Las pruebas de navegador recorren los paneles por rol, formulario móvil, filtros, salida y error temporal con respuestas HTTP controladas. La compilación comprueba TypeScript y genera out/index.html, recursos estáticos, manifest y service worker.

## Aceptación con servicios configurados

1. En una hoja de ensayo ejecutá instalarNubControl dos veces. Verificá un administrador, una regla inicial y un solo trigger. Conservá esa hoja separada de producción.
2. Desde Render comprobá un acceso permitido, otro usuario sin alta y el cierre de sesión. Repetí tras desactivar el usuario y después del vencimiento de ocho horas. Verificá que solo la propia identidad se devuelva a un barbero y que una operación administrativa iniciada con cuenta de recepción sea rechazada.
3. Creá dos barberos y dos cuentas de recepción. Configurá un turno fijo con tiempo suficiente, abrilo en dos dispositivos e intentá completarlo en ambos. Debe existir un solo reporte y un solo turno completado. Repetí con una ausencia, un turno vencido y un día no laborable.
4. Cargá una excepción de servicio, una falta crítica y una reseña. Revisá cada denominador. Corregí e invalidá un control como administrador. Cotejá el motivo y los estados anteriores y nuevos en auditoría. Exportá los filtros del mes a CSV.
5. En un período pasado cargá jornadas y facturación, completá la cobertura, verificá semanas y aprobá. Guardá el CSV. Cambiá reglas para un mes futuro. Compará el resultado cerrado y luego probá el ciclo explícito de reapertura y corrección.
6. Cargá dos fotos para niveles distintos, provocá el cambio de nivel en un mes abierto y verificá ambas vistas. Reemplazá y eliminá una foto. Confirmá las iniciales de respaldo y el recurso en Cloudinary.
7. Activá los avisos en cada dispositivo de recepción. Probá pestaña visible, segundo plano y aplicación cerrada. Comprobá que el enlace abre el formulario correcto tras autenticarse. Denegá permiso en un dispositivo y verificá que la agenda siga operativa. Inspeccioná el historial de ejecuciones del trigger y los registros notice.
8. Verificá navegación, legibilidad y operabilidad en el móvil real que usará recepción. Medí la latencia y las cuotas con el volumen del local.
