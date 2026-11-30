# Publicar Vai-Vet en Render

Todo lo que se crea está descrito en [`render.yaml`](../../render.yaml), en
la raíz del repo. Render lo lee y arma los tres servicios de una vez.

| Servicio | Qué es | Costo aprox. |
|---|---|---|
| `vaivet` | La app y la API en una sola URL (`https://vaivet.onrender.com` o tu dominio) | $7 USD/mes |
| `vaivet-mysql` | MySQL 8.4, privado (no se ve desde internet), con disco de 10 GB | $7 USD/mes + disco (~$2.50) |
| `vaivet-respaldo` | Respaldo diario de la base a las 3:00 am (hora del centro) | centavos al mes |

Total: unos **$17 USD al mes** (≈ $300–330 MXN). Render cobra en dólares
a la tarjeta. Revisa los precios vigentes en https://render.com/pricing.

## 1. Antes de empezar

- El código debe estar en GitHub. Render despliega una rama: usa `main`
  (fusiona ahí tu rama de trabajo) o elige otra al crear el Blueprint.
- Cada `git push` a esa rama publica la versión nueva sola. Antes de
  arrancarla, Render corre `scripts/preparar-db.js`: crea las tablas que
  falten y aplica las migraciones nuevas. Si eso falla, la versión
  anterior sigue funcionando.

## 2. Crear los servicios

1. Crea tu cuenta en https://render.com y conecta GitHub.
2. **New → Blueprint**, elige el repositorio y la rama.
3. Render muestra los tres servicios y te pide las variables marcadas
   como `sync: false`. Para el primer despliegue puedes dejarlas vacías:
   - `APP_URL`: la URL pública (ej. `https://vaivet.onrender.com`). Si la
     dejas vacía, Stripe regresa al dominio desde donde se pagó.
   - `STRIPE_*`: solo si ya vas a cobrar con tarjeta (paso 5).
   - `VENTAS_WHATSAPP`: tu número con lada (ej. `5215512345678`) para el
     botón "Contratar por WhatsApp" mientras no haya Stripe.
   - `RESPALDO_S3_*` (en `vaivet-respaldo`): el bucket del paso 4.
4. **Apply**. El primer despliegue tarda unos minutos: MySQL se
   inicializa y luego la app crea sus 29 tablas.
5. Abre la URL de `vaivet` y registra la clínica en **Regístrala**. La
   base de producción empieza vacía: los datos de demostración de tu
   computadora no se suben.

La contraseña de la base y el `JWT_SECRET` los genera Render; no tienes
que inventarlos ni guardarlos en ningún archivo.

## 3. Tu dominio (opcional)

En `vaivet` → **Settings → Custom Domains** agrega, por ejemplo,
`app.vaivet.mx` y crea en tu proveedor de dominio el registro CNAME que
Render indica. El certificado HTTPS es automático y gratis. Después
cambia `APP_URL` a ese dominio.

## 4. Respaldos (no lo dejes para después)

El disco de MySQL tiene una foto diaria de Render, pero Render mismo
advierte que no es confiable para restaurar una base MySQL. Por eso
`vaivet-respaldo` saca cada noche un `.sql.gz` completo y lo sube a un
bucket fuera de Render.

Con Cloudflare R2 (10 GB gratis):

1. Cloudflare → **R2** → crea el bucket `vaivet-respaldos`.
2. **Manage API tokens → Create API token** con permiso *Object Read &
   Write* solo para ese bucket. Copia *Access Key ID*, *Secret Access
   Key* y el endpoint `https://<cuenta>.r2.cloudflarestorage.com`.
3. En Render, servicio `vaivet-respaldo` → **Environment**:
   `RESPALDO_S3_ENDPOINT`, `RESPALDO_S3_BUCKET=vaivet-respaldos`,
   `RESPALDO_S3_KEY_ID`, `RESPALDO_S3_SECRET`.
4. En el bucket → **Settings → Object lifecycle rules**: borrar objetos
   con más de 30 días.
5. Pruébalo: en `vaivet-respaldo` → **Trigger Run** y revisa los logs
   (`✔ Respaldo subido: …`) y que el archivo aparezca en R2.

**Restaurar** (solo si se perdió algo): descarga el `.sql.gz` de R2, ábrelo
en la **Shell** del servicio `vaivet` (o súbelo con `curl` desde un enlace
temporal de R2) y corre:

```bash
cd backend/clinica-vet-backend
node scripts/restaurar.js /tmp/vaivet_....sql.gz        # dice qué haría
node scripts/restaurar.js /tmp/vaivet_....sql.gz --si   # reemplaza las tablas
```

## 5. Correo para "olvidé mi contraseña"

Vai-Vet manda el enlace para elegir una contraseña nueva con Brevo
(300 correos al día gratis):

1. Crea tu cuenta en https://app.brevo.com.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: el
   correo que verán las clínicas como remitente. Brevo te manda un
   correo para verificarlo.
3. **SMTP & API → API Keys → Generate a new API key**.
4. En Render, servicio `vaivet` → **Environment**: `BREVO_API_KEY` (la
   llave) y `CORREO_REMITENTE` (el correo verificado). Guarda.

Prueba: en la pantalla de inicio de sesión, "¿La olvidaste?" con tu
correo. Si no llega, revisa spam; con un dominio propio verificado en
Brevo llegan mejor que desde una dirección de Gmail.

## 6. Cobro con tarjeta (cuando estés listo)

Ver la sección "Planes y pagos" del [README principal](../../README.md).
El endpoint del webhook es `https://TU-DOMINIO/api/suscripcion/webhook`.
Llena las variables `STRIPE_*` en el servicio `vaivet` y Render lo
reinicia solo.

Sin Stripe, activa los planes a mano desde la **Shell** de `vaivet`:

```bash
cd backend/clinica-vet-backend
node scripts/suscripcion.js lista
node scripts/suscripcion.js 1 clinica 1
```

## Si algo falla

- **El despliegue de `vaivet` falla en "pre-deploy"**: la base no
  respondió. Revisa que `vaivet-mysql` esté en *Live* y vuelve a
  desplegar (**Manual Deploy → Deploy latest commit**).
- **`vaivet-mysql` se reinicia solo**: le falta memoria. Sube su
  instancia a 1 GB en **Settings → Instance Type**.
- **Login con "Demasiados intentos" para toda la clínica**: revisa que
  `TRUST_PROXY=1` siga en las variables de `vaivet`.
