# Configuración inicial

## 1. Drive

Creá una carpeta del proyecto y, dentro, una **hoja de cálculo privada** para NUB Control. Abrila y elegí **Extensiones → Apps Script**. En una instalación nueva el inicializador vincula esa hoja automáticamente.

## 2. Apps Script

1. Pegá el contenido completo de [instalacion/Code.gs](instalacion/Code.gs) en el archivo Código del editor. El archivo incluye las bibliotecas. En Configuración del proyecto activá la visualización de appsscript.json y copiá el [manifiesto](backend/appsscript.json).
2. En **Configuración del proyecto → Propiedades de la secuencia de comandos**, agregá `INITIAL_ADMIN_PASSWORD` con una contraseña de al menos 10 caracteres y hasta 72 bytes. El usuario inicial es **admin**. Si preferís otro nombre, agregá `INITIAL_ADMIN_USER`.
3. Guardá y ejecutá **instalarNubControl** desde el editor. Autorizá el acceso a tu hoja y los permisos del script. El inicializador crea la estructura y el administrador, guarda la contraseña con bcrypt, retira la propiedad temporal e instala el disparador. Podés volver a ejecutarlo.
4. Elegí **Implementar → Nueva implementación → Aplicación web**. Seleccioná **ejecutar como yo** y acceso para **cualquier persona**. Copiá la dirección que termina en **/exec**. La API verifica usuario, contraseña, sesión y rol.
5. Después de publicar en Render, ingresá con el usuario inicial. En **Administración → Equipo** creá cada usuario, elegí su rol y asignale su contraseña. Para restablecer una clave, editá ese usuario e ingresá una nueva. Si el propietario pierde su propio acceso, puede definir las dos propiedades iniciales y ejecutar **resetAdminPassword_** desde el editor.

**Actualización de una instalación anterior.** Conservá la hoja y la implementación. Reemplazá los scripts anteriores por el archivo unificado (evitá duplicar funciones y constantes), actualizá el manifiesto, configurá la contraseña inicial y ejecutá instalarNubControl. Si hay varios administradores anteriores, indicá el correo del administrador elegido como INITIAL_ADMIN_USER. Las cuentas previas conservan su ID y su historial. Entrá al panel y asignales usuario y contraseña antes de que vuelvan a ingresar. Actualizá la implementación con una versión nueva y republicá el frontend. En los dispositivos de recepción volvé a pulsar **Habilitar avisos**.

## 3. Cloudinary

1. Creá una cuenta y un entorno de producto gratuito en Cloudinary. Desde la consola de claves del entorno obtené cloud name, API key y API secret.
2. Guardá los tres valores en Apps Script como CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET. El frontend llama a Apps Script con la sesión del administrador. El servidor valida tamaño, formato y firma del archivo antes de enviar la imagen a Cloudinary con una firma SHA-256. El flujo usa carga firmada y prescinde de presets públicos.
3. Los identificadores siguen nub-control/UUID-del-barbero/nivel-porcentaje. Cloudinary puede organizar carpetas de su biblioteca independientemente del identificador público en entornos con carpetas dinámicas. La aplicación identifica los recursos por public_id.
4. En Administración → Fotografías elegí un barbero y nivel, seleccioná JPEG, PNG o WebP de hasta 2 MiB. Revisá la vista previa, escribí el motivo y guardá. La lista marca los niveles faltantes.
5. Verificá el recurso en Media Library y la foto en el panel si coincide el porcentaje. La URL utiliza transformación a 360 px, recorte cuadrado, formato y calidad automáticos. Un nivel sin imagen o un error de descarga muestra las iniciales.
6. Para reemplazar, subí otra imagen al mismo nivel y guardá. Para eliminar, seleccioná el nivel con foto, dejá vacío el selector de archivo y confirmá **Eliminar fotografía**. El servidor solicita la invalidación de caché. Las referencias de niveles que dejan de estar vigentes se conservan. [API de Cloudinary](https://cloudinary.com/documentation/image_upload_api_reference)

## 4. Render

Creá el Static Site siguiendo [Despliegue](DEPLOYMENT.md). Usá `npm ci && npm run build`, directorio `out` y una sola variable pública, `NEXT_PUBLIC_API_URL`, con la URL /exec. Abrí el sitio e ingresá con tu usuario y contraseña.

### Avisos del equipo

Desde Agenda, recepción puede pulsar **Habilitar avisos** en cada dispositivo. Apps Script genera y guarda la clave privada de Web Push automáticamente. El navegador registra el dispositivo y el disparador envía el aviso cifrado al servicio push del navegador. El permiso del dispositivo y HTTPS son necesarios. Probá una notificación con el sitio cerrado.

## Operación del local

- En **Programación** se listan las programaciones vigentes. Elegí **Editar** para cambiar una o **Nueva programación** para crearla. En días específicos, la cantidad es por día elegido. En días aleatorios, elegí un total por semana (lunes a domingo) o mes calendario y marcá los días habilitados para el sorteo. El horario puede ser fijo o al azar en ambos casos. La cantidad se puede aplicar a cada barbero o repartirse entre el equipo. Los turnos ya generados se conservan; podés cancelarlos en Agenda.
- En **Programación → Mínimos para la comisión** cada fila muestra su valor y permite guardarlo por separado. En puntualidad, un campo vacío conserva la cobertura por jornadas previstas. Un número establece el mínimo de controles válidos. En reseñas, el valor fija la cantidad de reseñas válidas por aumento. En servicios, recepción registra si el barbero está en horario, atrasado o justificado al momento del control.
- Registrá ausencias y cierres del local en **Calendario**. El trigger cancela los turnos abiertos afectados. Un turno vencido queda en la agenda sin generar un reporte negativo.
- En **Liquidación** cargá la facturación y las jornadas evaluables, excluyendo excepciones autorizadas. Al mes siguiente revisá las semanas y aprobá el período. Para una corrección elegí Reabrir el mes y dejá el motivo. Consultá la auditoría y volvé a aprobarlo.
- En **Reglas** elegí el mes actual o uno posterior como inicio de vigencia. Los tipos adicionales admiten preguntas propias y bonos. Los cambios de usuario, contraseña, rol y activación invalidan sesiones existentes.

## Recuperar los importes originales

Los archivos suministrados permiten recuperar facturación de diciembre, sin respuestas operativas para importar. Podés cargar esos tres importes en **Liquidación** o usar la importación por lote. Tras crear las tres cuentas, cargá en la propiedad privada IMPORT_PANELS un arreglo JSON con un objeto por persona. Cada objeto lleva month igual a 2026-12, el campo username con su usuario de acceso y el revenue numérico de la tabla de BUSINESS_RULES.md. Ejecutá **importPanels_** desde el editor. Valida todo el lote antes de escribir, conserva jornadas y omite las filas ya importadas. Rechaza sobrescribir facturación existente. Retirá la propiedad al terminar.
