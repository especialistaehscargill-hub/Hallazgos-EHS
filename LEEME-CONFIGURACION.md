# Puesta en marcha segura (hacer en este orden)

En https://console.firebase.google.com → proyecto **hallazgos-ehs**:

1. **Authentication → Sign-in method**: activar *Correo electrónico/contraseña*.
2. **Authentication → Users → Add user**: crear el administrador, por ejemplo `admin@ehs.app` con una clave NUEVA y fuerte. Copiar su **UID**.
3. **Realtime Database → Datos**: crear el nodo `users/<UID del admin>` con:
   `uid` (el UID), `username` ("Admin"), `fullName` ("Administrador EHS"), `location` ("ALL"), `role` ("ADMIN"), `active` (true).
4. Entrar a la página con usuario `admin` (o `admin@ehs.app`) y la clave nueva. Desde "Administración de Usuarios" crear al resto.
   Consejo: usar el correo real como usuario permite el botón "Restablecer clave".
5. **Realtime Database → Reglas**: pegar `database.rules.json` y Publicar.
6. **Storage → Comenzar**, luego Reglas: pegar `storage.rules` y Publicar.
7. **Borrar los nodos antiguos de `users`** (los que tienen `password` en texto plano). Dejan de usarse.
8. Authentication → Settings → Authorized domains: dejar solo el dominio donde publicas la página.

Notas
- Los usuarios que "Quitas" desde la página pierden el acceso; su cuenta de acceso se borra luego en Authentication → Users.
- Los hallazgos y fotos anteriores se siguen viendo; las fotos nuevas se guardan en Storage.
- Tras el paso 5, la versión anterior de la página deja de funcionar (es lo esperado).
- Las localidades se administran desde la pestaña de usuarios (solo Admin). Sus nombres son de lectura pública para poder mostrarse en la pantalla de acceso; no contienen datos sensibles.
- Solo el administrador puede eliminar hallazgos (las reglas lo exigen). Los usuarios de una sola localidad solo reciben los hallazgos de esa localidad.
- Las miniaturas de fotos para el Excel se guardan aparte en el nodo `thumbs`.

## Asistente EHS (burbuja flotante)
Funciona en dos niveles:
1. **Respuestas inmediatas** (sin configurar nada): LIFEsavers, SLA, uso de la app y datos de la localidad.
2. **IA abierta** (cualquier otra pregunta), con la cuota gratuita de Google Gemini. Para activarla:
   - Entra a https://aistudio.google.com/apikey con una cuenta Google y crea una clave de API.
   - En Netlify: Site configuration → Environment variables → agrega `GEMINI_API_KEY` con esa clave.
   - Publica la carpeta completa (con `index.html` y `netlify/functions/asistente.js`) arrastrándola de nuevo a Netlify.
   - (Opcional) `GEMINI_MODEL` para cambiar el modelo; por defecto `gemini-2.5-flash`. Si Google lo retira, pon el modelo vigente.
- La clave nunca queda en la página; la función solo responde a usuarios con sesión activa.
- La cuota gratuita tiene límites por minuto y por día, y Google puede usar los datos de la capa gratuita para mejorar sus productos (revisa sus términos vigentes). Por eso a la IA solo se envían la pregunta y un resumen sin descripciones ni nombres de responsables. Para uso corporativo formal, evalúa la versión de pago o la IA aprobada por tu empresa.

## Novedades: app instalable, reconocimiento, comparativo e historial

**Qué publicar:** toda la carpeta (arrastrarla a Netlify): `index.html`, `manifest.webmanifest`, `sw.js`, `netlify.toml`, carpeta `icons/` y `netlify/functions/asistente.js`. Si falta alguna, la instalación o el asistente no funcionan.

**Reglas:** vuelva a pegar `database.rules.json` y `storage.rules` (cambiaron: crean el nodo `audit`).

**App instalable:** botón "Instalar app" (iPhone/Android/Windows/Mac). Se instala desde el navegador (no está en App Store, Play Store ni es .exe/.dmg). Requiere la página publicada en https.

**Reconocimiento:** ranking de responsables por % de cierre a tiempo y áreas más seguras por periodo. Los hallazgos "Por asignar" no cuentan para ningún responsable.

**Comparativo de localidades e Historial de cambios:** solo admin. El historial lo escribe la propia app: las reglas impiden editar o borrar entradas, pero un usuario con conocimientos técnicos podría crear entradas con datos falsos propios. Para auditoría estricta se necesitaría Cloud Functions.

## Segunda ronda: recordatorios, edición, tendencias, mapa de calor, modo sin conexión e insignias

**Reglas:** vuelva a pegar `database.rules.json` (nuevo nodo `reminders` y permiso de lectura para la cuenta robot). `storage.rules` no cambia.

**Publicar:** la carpeta completa, incluida `netlify/functions/recordatorios.mjs` y la subcarpeta `netlify/functions/_lib/`. Si arrastrar la carpeta a Netlify no activa las funciones, use el repositorio de GitHub conectado o la CLI de Netlify.

### Recordatorios automáticos por correo (opcional pero recomendado)
La función corre cada hora (solo envía entre 6:00 y 20:00 hora Colombia) y avisa por correo al responsable: cuando el hallazgo está **por vencer** (Tipo A: 6 h antes; Tipo B: 48 h; Tipo C: 72 h), cuando **vence**, y si lleva mucho vencido (Tipo A: 24 h; B y C: 3 días) también a los **supervisores**. No repite avisos: si se edita el plazo o el responsable, vuelve a avisar solo.
1. **Cuenta robot:** en Firebase Authentication cree el usuario `robot@ehs.app` con una clave larga. En Realtime Database cree `users/<UID del robot>` con `uid`, `username` ("Robot"), `fullName` ("Recordatorios"), `location` ("ALL"), `role` ("BOT"), `active` (true). El rol BOT solo puede LEER hallazgos y escribir las marcas de aviso; no puede entrar a la aplicación ni modificar hallazgos.
2. **Correo:** cree una cuenta gratuita en https://www.brevo.com (300 correos al día), valide el correo remitente en *Senders* y genere una *API key* (SMTP & API).
3. **Netlify → Site configuration → Environment variables:**
   - `ROBOT_EMAIL` = robot@ehs.app, `ROBOT_PASSWORD` = su clave
   - `BREVO_API_KEY` = la clave de Brevo, `MAIL_FROM` = el remitente validado
   - `APP_URL` = la dirección https de la página (para el botón del correo)
   - `ESCALATION_EMAILS` = correos de supervisores separados por coma (opcional)
   - `DRY_RUN` = 1 para probar sin enviar (se ve el resultado en Netlify → Functions → recordatorios → logs); quitar luego.
4. Verifique que Netlify muestre la función programada en *Functions*. Sin estas variables la función no envía nada (modo seguro).
Además, en cada tarjeta hay un botón **Recordar** (abre su correo con el mensaje listo) y los hallazgos por vencer se marcan en naranja y cuentan en la alerta superior.

### Editar / reasignar
Botón **Editar / reasignar** en cada hallazgo abierto. Cualquier usuario de la localidad puede cambiar área, descripción, responsable, correo y Salvador de Vida; cambiar responsable o clasificación exige un motivo. Solo el administrador cambia la clasificación (plazo SLA, que se recalcula desde la apertura). Todo queda en el Historial. Requiere conexión.

### Modo sin conexión
Registrar y cerrar hallazgos funciona sin internet: se guardan en el equipo (con la fecha real) y se suben solos al volver la conexión. Si se abre la app ya sin internet, muestra los últimos datos guardados. Límites: ver o editar datos nuevos de otros requiere conexión; el navegador debe haber abierto la app al menos una vez con internet; si se borran los datos del navegador se pierden los pendientes.

### Insignias
Pestaña **Insignias** (explicación completa dentro). De la localidad: Racha sin vencidos, Cumplimiento del plazo, Zona sin críticos, Cultura de reporte, Mes impecable, Sin rezagos. De cada responsable: racha de cierres a tiempo, sin vencidos, cerrador, respuesta relámpago (Tipo A), mes impecable, guardián de vida. Se calculan solas con los datos reales.

## Idiomas (Español / English / Português)
- El selector está arriba a la derecha (y en la pantalla de inicio de sesión). La elección se recuerda en el navegador.
- Se traduce toda la interfaz, los gráficos y el Excel exportado. NO se traducen los datos escritos por los usuarios (descripciones, nombres, áreas) ni los correos (manuales y recordatorios automáticos), que salen en español.
- El asistente en inglés/portugués usa la IA abierta (si está activada); sin ella, responde con su base local solo disponible en español.
- Los textos nuevos que agregue al código quedan en español hasta añadirlos al diccionario `I18N`.
- Las traducciones son mías y no han sido revisadas por un traductor profesional; los nombres de los LIFEsavers en inglés/portugués no son oficiales de Cargill.

## Aviso de privacidad
- Está en el pie de página y en la pantalla de inicio de sesión (con la frase de autorización), en español, inglés y portugués.
- Es un texto base (Ley 1581 de 2012 y Decreto 1074 de 2015). Antes de publicarlo, el área jurídica debe revisarlo y completar lo marcado en amarillo: razón social, NIT, dirección, correo de privacidad y periodo de conservación. Los textos están en la constante `PRIVACY` de `index.html`.

## Perfiles de usuario
- Cada persona edita su perfil desde su nombre/foto en la esquina superior (foto, nombre, cargo, área, turno, ubicación, teléfono, correo de contacto, "sobre mí"). Al tocar el nombre de quien reportó o cerró un hallazgo se ve su perfil, con estadísticas e insignias.
- **IMPORTANTE:** publique de nuevo `database.rules.json` en Firebase (Realtime Database → Reglas). Trae los nodos nuevos `profiles` y `contacts`. Sin esto, el perfil no se guardará.
- La foto se guarda reducida (160 px) dentro de la base de datos; no usa Storage.
- Teléfono y correo solo los ven los demás si su dueño marca "Mostrar". El administrador siempre los ve.
- La "ubicación" del perfil es informativa. La localidad asignada (la que permite ver y registrar hallazgos) solo la cambia el administrador, por seguridad.
- Los hallazgos nuevos guardan quién los reportó y quién los cerró; los antiguos solo muestran el nombre de usuario de quien los creó.

## Mi día y comparador antes/después
- Al abrir el Tablero aparece "Mi día": los hallazgos abiertos ordenados por urgencia (vencimiento, tipo A > B > C y Salvador de Vida), con botones "Ver" y "Cerrar". Se puede cambiar entre "Mis hallazgos" y "Toda la localidad".
- El orden lo calcula la app (siempre funciona, incluso sin conexión). El texto del plan lo redacta la IA (Gemini, la misma función `asistente` ya configurada); si no está activa, se muestra un plan automático.
- En los hallazgos cerrados, las fotos Antes/Después se comparan con un deslizador.

## Logotipo de Cargill
- El logotipo (la imagen que entregó el usuario) va incrustado dentro de `index.html`, y su copia está en `icons/cargill-logo.png` (recortada, con "Food Latam EHS" debajo). Aparece en el encabezado y en el inicio de sesión.
- Los íconos de instalación del celular (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) también usan ese logotipo.
- Para cambiarlo, reemplace `icons/cargill-logo.png` (un PNG con fondo blanco funciona mejor; si tiene el SVG oficial, conviértalo a PNG).

## Mejoras de uso y diseño (última versión)
- **Menú de usuario** (toque su nombre arriba a la derecha): perfil, idioma, instalar app, guía de uso, novedades y cerrar sesión.
- **Guía de uso** de 6 pasos que se abre sola la primera vez que entra cada usuario (en ese navegador) y se puede repetir desde el menú.
- **Índice de Salud EHS (0–100)** en el Tablero, con su fórmula visible ("¿Cómo se calcula?").
- **Matriz de riesgo (probabilidad × severidad) y marca "Potencial SIF"** al registrar; se ven en las tarjetas, en "Mi día" (suben la prioridad) y en Analítica. Es una guía: valídela con la matriz de riesgos de su empresa.
- **IA al registrar y al cerrar:** mejora la descripción y sugiere causa raíz y acción correctiva. Usa la misma función `asistente` (Gemini); si no está activa, los botones avisan. La IA siempre sugiere: la persona revisa y decide. Los datos del hallazgo (área, categoría y descripción) se envían a Google para generar la sugerencia.
- Confeti al cerrar un hallazgo, al ganar una insignia y al terminar la guía.
- Alerta crítica compacta y cerrable; carga con esqueletos; pantallas vacías con orientación.
- Pendiente (no incluido): informe mensual automático en PDF, plano de la planta y modo TV.

## Fotos, IA y riesgo (última versión)
- Las fotos ofrecen dos botones: "Tomar foto" (cámara) y "Adjuntar foto" (galería/archivos).
- Se quitó la matriz de riesgo (probabilidad / severidad / nivel). Se conserva la casilla "Potencial SIF".
- IA: vuelva a publicar la carpeta `netlify/functions` (asistente.js actualizado) y confirme que existe la variable `GEMINI_API_KEY` en Netlify (Site configuration → Environment variables). Después haga un nuevo deploy. Si falla, la app ahora indica la causa exacta.

## IA con GitHub Pages (error 405)
GitHub Pages no ejecuta funciones. Para usar la IA: publique la carpeta completa en Netlify, ponga allí GEMINI_API_KEY y en index.html escriba su URL en `const NETLIFY_SITE = "https://su-sitio.netlify.app";`.

## Responsables por lista y notificaciones
- El campo Responsable es una lista de los perfiles (usuarios) creados en la localidad; ya no se escribe a mano.
- Al registrar o reasignar un hallazgo, esa persona recibe una notificación dentro de la app (campana 🔔) y, al abrir la app, un aviso con cuántos hallazgos nuevos tiene.
- IMPORTANTE: publique database.rules.json en Firebase (nuevas secciones `directory` y `notifications`). Luego el administrador debe iniciar sesión una vez para que se llene el directorio; cada usuario también se agrega solo al iniciar sesión.
- Reconocimientos e insignias muestran solo los datos de la persona que tiene la sesión abierta.

## Buenas prácticas
- Pestaña destacada "🌟 Buenas prácticas": muro con tarjetas, aplausos 👏, filtros por categoría y localidad, y felicitación con confeti y frase corta al publicar.
- También se abre desde "Registrar Hallazgo" con el botón "🌟 Buena práctica".
- Publique de nuevo database.rules.json (sección `goodPractices`).

## Notificaciones (campana)

- Propias del usuario (se calculan con sus hallazgos): vencidos, críticos Tipo A pendientes y 5 o más abiertos.
- Hallazgo Tipo A con LIFEsaver numerado: llega a los perfiles de esa localidad (y a quienes tienen "todas").
- Buena práctica publicada: llega a todos los perfiles de todas las localidades.
- Requiere publicar `database.rules.json` y que el administrador haya iniciado sesión una vez (llena el directorio).
