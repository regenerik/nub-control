# Reglas del control mensual

## Evidencia

El libro mensual tiene seis pestañas. Dashboard!B1 selecciona el primer día del período. Las filas 4 a 6 aplican las mismas reglas a Emiliano, Tobias y Amir. Las tres pestañas de formularios y Reseñas conservan encabezados y cero filas de respuestas. Formularios registra enlaces de carga y edición. Los tres archivos individuales contienen Panel y Mi progreso. Panel!B4:B20 conserva el estado de diciembre de 2026 y Mi progreso presenta esos valores.

| Rubro | Denominador y condición | Incremento en puntos porcentuales |
|---|---|---|
| Ingresos | C cuenta «Cumple» y «No cumple». O debe ser positiva e igual a C. D divide cumplimientos por C. | 2 con 100 %, 1 desde 95 % inclusive, 0 en los demás casos |
| Servicios | E cuenta servicios sin excepción. F exige una duración positiva de hasta 35 minutos para corte, 50 para corte y barba, 60 para corte, barba y toalla. | 1 con al menos 12 válidos y al menos 90 % en tiempo |
| Limpieza | H divide los ítems cumplidos por diez veces la cantidad de auditorías G. I cuenta faltas críticas comprobadas. | 2 con al menos 12 auditorías, al menos 90 % de ítems y cero faltas críticas |
| Reseñas | J cuenta reseñas marcadas válidas en el mes. | 1 a partir de 10, 2 a partir de 20, 3 a partir de 30 |

Dashboard!K4 suma los cuatro incrementos. L4 suma la base del 32 %. Hay **nueve tasas**: 32, 33, 34, 35, 36, 37, 38, 39 y 40 %. Una foto sirve a todas las combinaciones con el mismo porcentaje. El cálculo compara proporciones sin redondear. El formato de pantalla redondea solo la presentación monetaria.

Los promedios de servicios y limpieza pueden recuperarse con más controles válidos. Una falta crítica vigente impide el bono mensual de limpieza. Un ingreso negativo impide alcanzar puntualidad perfecta y puede dejar disponible el bono parcial según las jornadas previstas. La falta de evaluación afecta la cobertura, sin crear una infracción. Un barbero nuevo comienza con una proyección del 32 % y criterios pendientes.

## Formulario reconstruido

Todos registran barbero, fecha, hora, autor y observaciones. Ingresos agrega hora real y resultado. Servicios agrega servicio, duración real y excepción justificada. Limpieza agrega momento, piso, sillón, espejo, mesada, productos, máquinas limpias, máquinas y cables ordenados, herramientas desinfectadas, capa limpia y guardada, puesto listo y falta crítica. Reseñas agrega cliente, enlace y validez.

## Liquidación y cierre

Dashboard!B4:B6 importa la comisión base de CAJA 2026, fila 36, y divide por 32 %. Las columnas son K para Emiliano, J para Tobias e I para Amir. CAJA no se suministró. B contiene resultados de respaldo de IMPORTRANGE. La aplicación recibe la facturación mensual confirmada. M multiplica facturación por comisión. N exige cobertura, fin de mes y aprobación de P para habilitar Q y R. La nota de A8 exige que Nacho verifique las excepciones y tres controles semanales por rubro. Este control semanal es una revisión humana. El botón de cierre exige confirmarla. La aprobación es individual por barbero y mes. El detalle de cada revisión permanece en auditoría.

| Panel, diciembre de 2026 | Facturación | Proyección | Liquidación proyectada |
|---|---:|---:|---:|
| Amir | $ 1.439.625 | 32 % | $ 460.680 |
| Emiliano | $ 2.254.000 | 32 % | $ 721.280 |
| Tobias | $ 2.349.000 | 32 % | $ 751.680 |

Todos muestran «Revisar cobertura». La comisión definitiva está vacía. Ninguno constituye evidencia histórica de un bono cobrado.

## Decisiones implementadas

- «Justificado» identifica un ingreso excluido. La fórmula solo reconoce las dos respuestas evaluables. El nombre exacto de la tercera opción y las opciones de Momento no figuran en el archivo.
- Se permite un ingreso evaluable por jornada. El original contaba filas y un duplicado podía ocultar un día faltante. Los servicios fuera de agenda se reflejan mediante la duración. No se identificó bono separado por salida ni por demora de agenda.
- El propietario asigna la autorización de cierre mediante el rol Administrador. La cuenta inicial puede otorgar ese rol. La corrección exige reabrir, justificar, corregir y volver a aprobar.
- Los cambios de parámetros entran en vigor desde el mes en curso o uno posterior. Se pueden crear tipos adicionales y asociarles un mínimo, un umbral y puntos en una nueva versión. La suma de los niveles se recalcula en el servidor.
- La aplicación distingue una auditoría negativa de la cantidad de ítems fallidos. La comisión usa los ítems. La evolución diaria reconstruye las tasas con los datos vigentes del período, incluidas las correcciones y jornadas previstas actuales.

## Controles actuales

Recepción marca En horario, Atrasado o Justificado al observar un servicio. Los justificados se excluyen del porcentaje. Los reportes antiguos con servicio y minutos se evalúan con sus límites históricos. El mínimo mensual de puntualidad, si se configura, reemplaza la cobertura exacta de jornadas por un mínimo de registros evaluables; se mantienen los porcentajes de cumplimiento para los bonos. Si se deja vacío se aplica la cobertura por jornadas. El mínimo de reseñas define cada escalón.
