# Integraciones: GA4, Instagram y TikTok

Orden recomendado (de más fácil a más lenta):

1. **GA4**: 15 minutos, sin aprobaciones.
2. **Instagram**: 30 minutos. No necesita App Review si solo conectas tu propia cuenta.
3. **TikTok**: el Sandbox funciona de inmediato; producción requiere revisión (días). **Crea la app hoy** aunque la integres al final.

> **Antes de empezar:** despliega el admin en Vercel con un dominio (ej. `admin.juantapias.dev`).
> Meta y TikTok exigen redirect URIs **HTTPS** registradas. Para probar en local usa un túnel (`ngrok http 3000`) y registra esa URL también.

Todos los secretos van en las variables de entorno del proyecto `admin` en Vercel (y en `apps/admin/.env.local` para desarrollo). Nunca con prefijo `NEXT_PUBLIC_`.

---

## 1. Google Analytics 4 (Data API)

Se usa una **service account**: un "usuario robot" con acceso de solo lectura a tu propiedad. No hay OAuth ni tokens que renovar.

### Pasos

1. **Proyecto en Google Cloud**
   - Ve a <https://console.cloud.google.com> → selector de proyectos → *Nuevo proyecto* (ej. `portfolio-admin`).
2. **Activa la API**
   - *APIs y servicios → Biblioteca* → busca **Google Analytics Data API** → *Habilitar*.
3. **Crea la service account**
   - *IAM y administración → Cuentas de servicio → Crear cuenta de servicio*.
   - Nombre: `admin-analytics`. No le asignes roles de Cloud (no los necesita).
   - Entra a la cuenta → pestaña *Claves* → *Agregar clave → Crear clave nueva → JSON*. Se descarga un archivo.
   - Si tu organización bloquea la creación de claves (`iam.disableServiceAccountKeyCreation`), desactiva esa política para este proyecto.
4. **Dale acceso en GA4**
   - <https://analytics.google.com> → *Administrar* → *Propiedad* → *Gestión del acceso a la propiedad* → `+` → *Añadir usuarios*.
   - Pega el `client_email` del JSON (termina en `.iam.gserviceaccount.com`), rol **Lector**, desmarca "Notificar por correo".
5. **Copia el ID de la propiedad**
   - *Administrar → Configuración de la propiedad* → **ID de propiedad** (solo números, no el `G-XXXX`).
6. **Variables de entorno** (del JSON descargado). La misma cuenta sirve para Search Console
   (actívale la *Google Search Console API* y añádela como usuario **Restringido** en Search Console):
   ```env
   GA4_PROPERTY_ID=123456789
   GSC_SITE_URL=sc-domain:juantapias.dev
   GOOGLE_SA_CLIENT_EMAIL=admin-analytics@portfolio-admin.iam.gserviceaccount.com
   GOOGLE_SA_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   ```
   Después borra el JSON de tu equipo o guárdalo en un gestor de contraseñas.
7. **Marca la conversión como evento clave**
   - En la web, envía un evento `generate_lead` al enviar el formulario o al hacer clic en WhatsApp.
   - GA4 → *Administrar → Eventos clave* → márcalo. Esto es lo que usa el módulo **Conversión**.

### Implementación

`src/lib/google/client.ts` firma las peticiones con `google-auth-library` (JWT) y llama a las APIs REST de
GA4 Data y Search Console, con caché en memoria de 10 minutos. `src/lib/analytics.ts` arma los reportes.
GA4 y Search Console guardan histórico, así que el módulo **consulta en vivo** y no necesita cron.

---

## 2. Instagram (inicio de sesión unificado de Meta) — configurado el 18 nov 2026

Meta ya no ofrece el "inicio de sesión con Instagram" en apps nuevas: se usa el **inicio de sesión unificado**,
que exige un **portafolio comercial**. Configuración actual:

- **App de Meta:** "Tapias Admin" (`1497505052254891`), caso de uso *Administrar mensajes y contenido en Instagram*.
- **Portafolio comercial:** "Tapias" (sin verificar; la verificación solo hace falta para revisión de apps/anuncios).
- **Permisos (acceso estándar, sin revisión):** `instagram_basic`, `instagram_manage_insights`
  (+ `instagram_business_basic` / `instagram_business_manage_insights` agregados en la app).
- **Rol:** `@tapias.dev` es *evaluador de Instagram*. La invitación se acepta en
  <https://www.instagram.com/accounts/manage_access/> → *Invitaciones de prueba* (en la app móvil no aparece).
- **Configuración de inicio de sesión:** "Admin lectura Instagram" (`2711341919284584`): token de **usuario del
  sistema que no caduca**, activo = cuenta de Instagram, solo los dos permisos de lectura.
- **Token:** se genera en *Casos de uso → API de Instagram → API setup with Unified login → 2. Generar tokens*.
  Meta lo muestra una sola vez. Variables: `INSTAGRAM_USER_ID`, `INSTAGRAM_ACCESS_TOKEN`.
  Para revocarlo: portafolio comercial → usuarios del sistema.

### Endpoints (graph.facebook.com/v23.0)

- `<ig-user-id>?fields=username,followers_count,follows_count,media_count,profile_picture_url`
- `<ig-user-id>/insights?metric=reach,views,profile_views,accounts_engaged,total_interactions,saves,shares&period=day&metric_type=total_value&since=…&until=…` (ventanas de máx. 30 días)
- `<ig-user-id>/insights?metric=reach|follower_count&period=day` (serie diaria; `follower_count` solo últimos 30 días)
- `<ig-user-id>/media?fields=…` y `<media-id>/insights?metric=reach,views,saved,shares,total_interactions`

El historial de seguidores no lo da la API: lo guarda el cron diario (§4) en `social_metrics_daily`.

---

## 3. TikTok

Hay dos APIs:

| | **Display API** (Login Kit) | **TikTok API for Business** |
|---|---|---|
| Datos | Seguidores, likes totales, nº de videos; por video: vistas, likes, comentarios, compartidos | Lo anterior + alcance, tiempo de visualización, tráfico al perfil, demografía |
| Requisitos | Cualquier cuenta | Cuenta **Business** de TikTok + aprobación del Business API |
| Recomendación | **Empezar aquí** | Migrar después si necesitas más profundidad |

### Pasos (Display API)

1. **Cuenta de desarrollador**: <https://developers.tiktok.com> → *Log in* → registra una organización o cuenta individual.
2. **Crea la app**: *Manage apps → Connect an app*.
   - Completa icono, nombre, categoría y descripción.
   - **URL de Términos de servicio** y **URL de Política de privacidad**. Ya tienes `/es/privacidad/`; falta una página de términos en el portfolio.
   - Plataforma: **Web**, con la URL del admin.
3. **Agrega productos**
   - **Login Kit** → *Redirect URI*: `https://admin.juantapias.dev/api/integrations/tiktok/callback` (HTTPS obligatorio).
   - **Display API**.
4. **Scopes** (en *Scopes*, agrega):
   - `user.info.basic`
   - `user.info.profile`
   - `user.info.stats`: seguidores, likes y número de videos.
   - `video.list`: videos y sus métricas.
5. **Sandbox (para empezar ya)**
   - Arriba a la derecha del panel de la app → cambia a **Sandbox** → crea uno.
   - *Target users* → agrega tu cuenta de TikTok. Con eso funciona el login completo **sin revisión**.
6. **Credenciales** (*App details*):
   ```env
   TIKTOK_CLIENT_KEY=
   TIKTOK_CLIENT_SECRET=
   ```
7. **Producción (opcional, en paralelo):** *Submit for review*. Piden un video demo del flujo de login y la explicación de cada scope. Si solo vas a conectar tu propia cuenta, el Sandbox puede bastarte. Confirma en su documentación vigente si los tokens del Sandbox tienen restricciones.

### Cómo funciona en el admin

```
Ajustes → "Conectar TikTok"
  → https://www.tiktok.com/v2/auth/authorize/?client_key=…&response_type=code
      &scope=user.info.basic,user.info.profile,user.info.stats,video.list
      &redirect_uri=…&state=<csrf>
  → callback recibe ?code=
  → POST https://open.tiktokapis.com/v2/oauth/token/   (grant_type=authorization_code)
  → guarda access_token (24 h) y refresh_token (365 días) en `integrations`
```

- **Renovación:** el access token dura **24 horas**. El cron diario lo renueva antes de sincronizar con
  `POST /v2/oauth/token/` y `grant_type=refresh_token`.
- **Endpoints:**
  - `GET https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url,follower_count,following_count,likes_count,video_count`
  - `POST https://open.tiktokapis.com/v2/video/list/?fields=id,title,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count`

---

## 3b. Google Drive (imágenes y videos del calendario)

Las imágenes de las historias y los videos se guardan en **tu** Google Drive, en
`tapias.dev / Historias|Posts / AAAA-MM / AAAA-MM-DD · título` (las ideas sin fecha, en `Ideas`).
Si cambias el formato, la fecha o el título de una publicación, su carpeta se mueve y renombra sola, para abrirlos desde el celular.
Se suben directo del navegador a Drive (subida reanudable), sin pasar por Vercel.

No sirve la cuenta de servicio de GA4: las cuentas de servicio no tienen cuota en un Drive
personal. Se usa un cliente OAuth en el mismo proyecto de Google Cloud (`admin-tapias-dev`):

1. **APIs y servicios → Biblioteca:** habilita **Google Drive API**.
2. **Pantalla de consentimiento de OAuth** (Google Auth Platform):
   - Tipo **Externo**, nombre «Tapias Admin», tu correo como soporte y contacto.
   - **Acceso a los datos → Agregar permisos:** `.../auth/drive.file`, `openid` y `.../auth/userinfo.email`
     (todos «no sensibles»: Google no pide revisión).
   - **Público → Publicar app** («En producción»). En «Prueba», Google invalida el acceso a los 7 días.
3. **Clientes → Crear cliente** → «Aplicación web»:
   - Orígenes autorizados de JavaScript: `http://localhost:3000` y `https://admin.juantapias.dev`
   - URIs de redireccionamiento autorizados:
     `http://localhost:3000/api/integrations/google-drive/callback` y
     `https://admin.juantapias.dev/api/integrations/google-drive/callback`
4. Copia el ID y el secreto a `GOOGLE_OAUTH_CLIENT_ID` y `GOOGLE_OAUTH_CLIENT_SECRET`
   (en `.env.local` y en Vercel como *Sensitive*).
5. En el admin: **Ajustes → Integraciones → Conectar Google Drive** (migración `0010` aplicada).

Al conectar, Google mostrará «Google no verificó esta app» mientras no hagas la verificación de
marca: entra en «Configuración avanzada → Ir a Tapias Admin». Es tu propia app.

- **Permiso `drive.file`:** el admin solo ve las carpetas y archivos que él mismo creó; no puede leer el resto de tu Drive.
- **Desconectar** (Ajustes) revoca el acceso en Google; los archivos se quedan en tu Drive.
- Borrar desde el admin manda el archivo a la **papelera** de Drive (recuperable 30 días).

---

## 3c. Google Calendar (videollamadas con Meet)

`/videollamada/` muestra solo las horas libres de tu calendario **principal** y, al reservar, crea el
evento con Google Meet y envía la invitación al cliente. Usa el mismo cliente OAuth de Drive (§3b):

1. Ejecuta la migración `0011_google_calendar.sql` en Supabase → SQL Editor.
2. En Google Cloud (`admin-tapias-dev`), **APIs y servicios → Biblioteca:** habilita **Google Calendar API**.
3. **Acceso a los datos → Agregar permisos:** `.../auth/calendar.events.owned` y `.../auth/calendar.freebusy`.
4. **Clientes →** el cliente web existente → agrega estas URIs de redireccionamiento:
   `http://localhost:3000/api/integrations/google-calendar/callback` y
   `https://admin.juantapias.dev/api/integrations/google-calendar/callback`
5. En el admin: **Ajustes → Integraciones → Conectar Google Calendar** y marca los dos permisos.

- **Horarios y duración:** `packages/types/src/call-slots.ts` (los usan la web y el admin).
- **Bloquear horas:** crea un evento marcado como «Ocupado» en tu calendario principal. Los eventos de
  todo el día suelen crearse como «Disponible» y no bloquean.
- **Cancelar:** borra el evento en Google Calendar; la hora vuelve a ofrecerse.
- **Si Calendar falla o no está conectado,** el formulario sigue funcionando como solicitud por WhatsApp.
- **Desconectar** Drive o Calendar no afecta al otro; el acceso se revoca en Google al desconectar el último.

---

## 4. Sincronización diaria (Vercel Cron)

Instagram (y TikTok cuando se conecte) se guardan como snapshots. `apps/admin/vercel.json`:

```json
{
  "crons": [{ "path": "/api/cron/sync-social", "schedule": "0 11 * * *" }]
}
```

- Vercel envía `Authorization: Bearer <CRON_SECRET>` si defines `CRON_SECRET` en las variables del proyecto; el endpoint lo verifica.
- El plan Hobby permite crons **diarios**, que es suficiente para este caso.
- El endpoint:
  1. renueva los tokens que lo necesiten;
  2. guarda los seguidores y las métricas del día en `social_metrics_daily`;
  3. actualiza las métricas de las publicaciones recientes en `social_posts`.

### Recordatorios del calendario (Supabase pg_cron, cada 10 min)

Los avisos con hora (30 min antes de un post o de las historias, y «¿ya lo publicaste?» 2 h después)
necesitan correr más seguido de lo que permite Vercel Hobby. Los dispara **Supabase**:
`pg_cron` llama a `GET /api/cron/content` cada 10 minutos con `pg_net` (migración `0009`).

- El `CRON_SECRET` se guarda en **Vault**, no en la migración:
  `select vault.create_secret('<CRON_SECRET>', 'cron_secret');`
- Ver las últimas ejecuciones: `select * from cron.job_run_details order by start_time desc limit 10;`
  y las respuestas HTTP: `select status_code, content from net._http_response order by created desc limit 10;`
- Pausar: `select cron.unschedule('content-reminders');` (volver a activar: correr de nuevo la migración).
- Cada publicación guarda para qué horario ya avisó (`reminded_for`, `followup_for`): si la mueves, el aviso vuelve a salir.

---

## 5. Atribución de leads (para la tasa de conversión)

Para que el CRM sepa de dónde viene cada lead, el formulario de la web debe enviar:

- `utm_source`, `utm_medium` y `utm_campaign`, guardados en `sessionStorage` al llegar a la página (tus redirects `/ig`, `/tiktok` y `/propuesta` ya los agregan);
- `landing_page`, la ruta donde se envió el formulario.

El formulario hará POST a un endpoint del admin (`/api/leads`, con validación y rate limit), que inserta el lead en `leads` con la clave secreta. Al mismo tiempo, la web dispara `generate_lead` en GA4.

**Tasa de conversión** = leads (CRM) ÷ sesiones (GA4), por canal y campaña, en el mismo rango de fechas.
