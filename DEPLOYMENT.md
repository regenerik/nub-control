# Publicación en Render

1. Prepará un repositorio privado con la aplicación, package-lock.json y backend. El archivo .gitignore excluye planillas originales, dependencias y credenciales locales. Conservá las planillas por separado.
2. Creá un **Static Site** conectado al repositorio desde Render. La raíz contiene package.json. Usá `npm ci && npm run build` como Build Command y `out` como Publish Directory. render.yaml ofrece la misma configuración.
3. Cargá **NEXT_PUBLIC_API_URL** con la URL /exec de Apps Script. Es la única variable del frontend. Los cambios requieren una nueva compilación.
4. Publicá y abrí el sitio HTTPS. Ingresá con el usuario y la contraseña iniciales. Probá dar de alta un barbero y comprobar su panel. Los enlaces de notificación usan /?control=UUID.
5. Si el navegador recibe HTML de inicio de sesión desde /exec, comprobá que la Web App permita acceso a cualquier persona y se ejecute como propietario.

6. Para actualizar Apps Script, editá los archivos y actualizá la implementación existente con una versión nueva. La URL /exec se conserva. Para actualizar el frontend, desplegá una compilación nueva del repositorio. Respaldá la hoja antes de cambiar el esquema. Para volver atrás, elegí la versión previa del script y el deploy previo de Render.

El editor de Apps Script basta para la puesta en marcha. Los equipos que ya usan clasp pueden asociar su proyecto a la carpeta backend con un .clasp.json local y publicar versiones de los mismos archivos. [Despliegue estático de Next en Render](https://render.com/docs/deploy-nextjs-app)
