# NUB Control

Aplicación en español para el equipo de NEGRO URBAN BARBER. Recepción registra controles desde el celular, cada barbero consulta su comisión provisional y administración aprueba la liquidación mensual. La base original es 32 % y el máximo es 40 %. El sueldo fijo queda fuera de la liquidación de servicios.

## Empezar

1. En Drive creá una hoja privada dentro de la carpeta del local.
2. Abrí Apps Script desde esa hoja. Pegá el [archivo de instalación](instalacion/Code.gs), configurá la contraseña inicial y ejecutá `instalarNubControl`.
3. Cargá las credenciales de Cloudinary en Apps Script.
4. Publicá en Render con una sola variable, `NEXT_PUBLIC_API_URL`. Desde el panel administrás usuarios y contraseñas.

La [guía de instalación](SETUP.md) detalla los cuatro pasos. Para desarrollo local, ejecutá `npm ci`, copiá `.env.example` a `.env.local` y ejecutá `npm run dev`.

| Documento | Contenido |
|---|---|
| [Reglas verificadas](BUSINESS_RULES.md) | Fórmulas, formularios, importes y decisiones inferidas |
| [Arquitectura](ARCHITECTURE.md) | Responsabilidades, acceso, concurrencia y red |
| [Modelo de datos](DATA_MODEL.md) | Entidades, historial y persistencia |
| [Configuración](SETUP.md) | Primer acceso, Cloudinary, avisos y migración |
| [Despliegue](DEPLOYMENT.md) | Render Static Site y actualización de Apps Script |
| [Pruebas](TESTING.md) | Pruebas reproducibles y aceptación con cuentas reales |
| [Límites](LIMITATIONS.md) | Cuotas, entrega de avisos y alcance de la verificación |

Las planillas originales permanecen en su directorio. El sitio exportado contiene la aplicación cliente. Los datos mensuales se obtienen tras autenticar la sesión.
