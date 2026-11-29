# 🐾 Vai-Vet — Sistema de Gestión Veterinaria

SaaS **multi-tenant** para clínicas veterinarias: gestión de tutores, pacientes,
expedientes, consultas, internamiento (hospitalización + cirugía), vacunas,
estética (baño, corte y entrega), inventario, recibos, reportes en PDF y un
módulo avanzado de **calculadoras clínicas**.

Cada clínica (tenant) opera con sus propios datos, aislados por `clinica_id`, y
con control de acceso por rol (Administrador / Veterinario / Recepcionista /
Auxiliar / Estilista).

---

## 🧱 Arquitectura

```
Vai-Vet/
├── backend/clinica-vet-backend     → API REST (Node + Express 5 + MySQL)
│   ├── index.js                    → bootstrap, CORS, rutas, health, errores
│   └── src/
│       ├── routes/                 → endpoints por dominio
│       ├── controllers/            → lógica de negocio
│       ├── domain/                 → entidades con sus reglas (Cita, EpisodioClinico…)
│       ├── auth/permisos.js        → RBAC por rol (fuente de verdad)
│       ├── middleware/             → auth JWT + manejo global de errores
│       └── db/                     → conexión y migraciones
├── frontend/clinica-vet-frontend   → SPA (React 19 + Tailwind + React Router 7)
│   └── src/
│       ├── pages/                  → vistas por módulo
│       ├── components/             → UI reutilizable (Sidebar, Loaders, Toast…)
│       ├── auth/permisos.js        → espejo del RBAC (decide qué se pinta)
│       ├── context/                → Auth, Toast, Confirm
│       └── api.js                  → cliente axios + interceptor 401
└── Base de datos/                  → scripts SQL
```

### Stack

| Capa      | Tecnología                                                        |
|-----------|-------------------------------------------------------------------|
| Frontend  | React 19, React Router 7, Tailwind CSS 3, Axios, jsPDF            |
| Backend   | Node.js, Express 5, MySQL2, JWT, bcryptjs, PDFKit                 |
| Auth      | JWT (Bearer) + bcrypt, multi-tenant por `clinica_id`             |

---

## 🚀 Puesta en marcha

### Requisitos
- Node.js 18+
- MySQL 8+ con la base `clinica_veterinaria` creada (ver `Base de datos/`)

### Puesta a punto de la base (una sola vez)

```bash
cd backend/clinica-vet-backend
mysql -u root -p < scripts/bootstrap-db.sql          # crea la base y el usuario `anavet`
node scripts/run-migration.js src/db/schema.sql      # esquema
node scripts/run-migration.js src/db/migrations/2026-08-09_internamiento_estados_y_tipo_cita.sql
node scripts/run-migration.js src/db/migrations/2026-11-29_create_estetica.sql   # Estética y rol Estilista
```

`bootstrap-db.sql` es lo único que necesita root. La app corre siempre
como `anavet`, con privilegios acotados a `clinica_veterinaria`.

Datos de demostración (clínica, un empleado por rol, tutores, pacientes,
consultas, vacunas, internamientos en los cuatro estados y citas de cada
tipo) — se siembran **por la API**, así que además son prueba de humo:

```bash
node scripts/seed-demo.js
```

### Backend

```bash
cd backend/clinica-vet-backend
npm install
# crea un archivo .env (ver variables abajo)
npm run dev          # nodemon en http://localhost:4000
```

Variables de entorno (`backend/clinica-vet-backend/.env`):

```env
PORT=4000
DB_HOST=localhost
DB_USER=root
DB_PASS=
DB_NAME=clinica_veterinaria
JWT_SECRET=<cadena-secreta-larga-y-aleatoria>
CORS_ORIGIN=http://localhost:3000,http://localhost:3001
```

> `JWT_SECRET` es **obligatorio**: el servidor no arranca sin él.

### Frontend

```bash
cd frontend/clinica-vet-frontend
npm install
npm start            # http://localhost:3000
```

Opcional — apuntar a otra API (`frontend/clinica-vet-frontend/.env`):

```env
REACT_APP_API_URL=http://localhost:4000/api
```

---

## 🔌 Endpoints clave

| Método | Ruta                                       | Descripción                                     |
|--------|--------------------------------------------|-------------------------------------------------|
| GET    | `/api/health`                              | Health check (uptime / timestamp)               |
| POST   | `/api/clinicas/login`                      | Login de administrador de clínica               |
| POST   | `/api/empleados/login`                     | Login de empleado                               |
| CRUD   | `/api/tutores`                             | Tutores (propietarios)                          |
| CRUD   | `/api/pacientes`                           | Pacientes (animales)                            |
| GET    | `/api/citas?tipo=`                         | Agenda (consulta, vacunación, cirugía…)         |
| GET    | `/api/internamientos?estado=`              | Tablero unificado hospitalización + cirugía     |
| PUT    | `/api/internamientos/:tipo/:id/estado`     | Mueve el episodio en la máquina de estados      |
| POST   | `/api/expedientes/activo`                  | Expediente para atender ahora (reutiliza o abre)|
| GET    | `/api/dashboard/clinica`                   | Métricas de la torre de control                 |
| GET    | `/api/reports/:tipo`                       | Reportes en PDF                                 |

Todas las rutas (excepto login/registro/health) requieren el header
`Authorization: Bearer <token>`, y además el permiso del rol (ver abajo).

---

## 🏥 Internamiento (hospitalización + cirugía)

Para la clínica, hospitalización y cirugía son **el mismo episodio** del
animal, así que viven en un solo módulo con un vocabulario de estado común:

```
programado  → en_proceso  → recuperacion → alta
     ↓             ↓             ↓
        ──────  cancelado  ──────  (cancelado → programado, reactivar)
```

La máquina de estados vive en `src/domain/EpisodioClinico.js` (backend) y
se refleja en `src/components/internamiento/constantes.js` (frontend).
Las tablas `hospitalizacion` y `cirugia` siguen separadas: lo unificado es
el modelo de **lectura** (`InternamientoRepository`, un `UNION ALL`).

---

## 🔐 Permisos por rol

Definidos en `backend/src/auth/permisos.js` (fuente de verdad) y
reflejados en `frontend/src/auth/permisos.js` para pintar el menú.
**Ocultar un botón no protege el endpoint**: cada permiso se aplica con
`requierePermiso(...)` en su router.

| Capacidad                                  | Admin | Veterinario | Recepcionista | Auxiliar |
|--------------------------------------------|:-----:|:-----------:|:-------------:|:--------:|
| Agenda / flujo del día                     | ✅    | ✅          | ✅            | ver      |
| Tutores y pacientes                        | ✅    | ✅          | ✅            | ver      |
| Baja / veto de tutores                     | ✅    | ✅          | —             | —        |
| Ver expediente e internamiento             | ✅    | ✅          | ✅            | ✅       |
| Escribir consulta, cirugía, hospitalización| ✅    | ✅          | —             | —        |
| Cambiar estado del internamiento           | ✅    | ✅          | —             | ✅       |
| Vacunas                                    | ✅    | ✅          | ver           | ✅       |
| Hoja de tratamiento                        | ✅    | ✅          | —             | ✅       |
| Recibos / cobro                            | ✅    | ✅          | ✅            | —        |
| Catálogo de servicios (precios)            | ✅    | ver         | ver           | —        |
| Inventario                                 | ✅    | ver         | ver           | ver      |
| Reportes PDF                               | ✅    | ✅          | —             | —        |
| Listado del equipo (correos, teléfonos)    | ✅    | ✅          | —             | —        |
| Alta/baja de empleados y roles             | ✅    | —           | —             | —        |

El Veterinario lee el listado del equipo porque lo necesita para asignar
personal médico a una cirugía u hospitalización; nadie más lo necesita.

Cada rol aterriza donde trabaja: Administrador y Veterinario en el
Dashboard, Recepcionista y Auxiliar en **Flujo del día**. Entrar a mano a
una URL sin permiso redirige a ese inicio, y la API responde `403`.

### Auditoría de fugas

Con la app levantada y la demo sembrada:

```bash
cd backend/clinica-vet-backend && node scripts/auditoria.js
```

124 comprobaciones sobre la API real: la matriz de arriba rol por rol,
aislamiento entre clínicas (una segunda clínica intentando leer, escribir
y borrar datos de la primera), la máquina de estados del internamiento y
los flujos de expediente activo y tipo de cita. Sale con código 1 si algo
falla y limpia sus propios registros de prueba.

---

## 🗄️ Migraciones

```bash
cd backend/clinica-vet-backend
node scripts/run-migration.js src/db/migrations/<archivo>.sql
```

Las migraciones son **idempotentes** (se pueden correr dos veces sin
efecto). La última añade `estado` y `fecha_alta` a `hospitalizacion` y
`cirugia`, y `tipo` a `cita`:

```bash
node scripts/run-migration.js src/db/migrations/2026-08-09_internamiento_estados_y_tipo_cita.sql
```

---

## ✨ Convenciones de UX (frontend)

- **Notificaciones:** usa `useToast()` (`success` / `error` / `warning` / `info`)
  en lugar de `alert()`.
- **Confirmaciones:** usa `useConfirm()` (promesa) en lugar de `window.confirm()`.
- **Cargando:** componentes en `components/Loaders.js`
  (`Spinner`, `PageLoader`, `Skeleton`, `TableSkeleton`, `EmptyState`).
- **Sesión expirada:** el interceptor de `api.js` cierra sesión automáticamente
  ante un `401` y notifica al usuario.
- **Estilos:** clases utilitarias en `index.css` (`.btn-primary`, `.card`,
  `.input`, `.badge-*`, etc.). Soporta modo claro/oscuro.
