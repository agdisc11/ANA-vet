# Contexto de sesión — ANA-vet

> **Para retomar en un chat nuevo.** Este archivo resume el estado del proyecto,
> lo que se hizo, por qué se decidió así y qué falta. Léelo completo antes de
> tocar código: varias decisiones tienen razones que no se ven en el diff.

**Fecha:** 10 de agosto de 2026
**Rama:** `feat/internamiento-unificado-y-roles`
**Último commit:** `812277c` — todo commiteado y subido a
`https://github.com/agdisc11/ANA-vet`
**`main` sigue intacto:** nada se mezcló todavía; falta abrir el Pull Request.

---

## 1. Quién es el usuario y qué necesita

Agdiel Saldaña Capetillo — **Universidad Politécnica de Chiapas**,
Ingeniería en Tecnologías de la Información e Innovación Digital.

- Aprobó el **cuatrimestre 3** (ahí hizo el Proyecto Integrador I).
- Está entrando al **cuatrimestre 4**.
- Se está preparando para el **cuatrimestre 5**, donde va el **Proyecto Integrador II**.

El proyecto debe cubrir estas cuatro materias del cuatrimestre 5:

| Clave | Materia |
|---|---|
| `E-AWOS-2` | Aplicaciones Web Orientadas a Servicios |
| `E-BDAV-2` | Bases de Datos Avanzadas |
| `E-EMDS-2` | Estándares y Métricas para el Desarrollo de Software |
| `E-PIN2-2` | Proyecto Integrador II |

*(Ecuaciones Diferenciales, Inglés V y Liderazgo quedan fuera: no las cubre el proyecto.)*

La carrera pide **un documento por materia** respaldado por el proyecto. Los del
cuatrimestre 3 están en `documentacion/`: `DOC_POO.md`, `DOC_BASE_DATOS.md`,
`DOC_CALIDAD.md`. Para el cuatrimestre 5 harán falta los equivalentes de AWOS,
BDAV y EMDS.

---

## 2. Estado del entorno

Ya está todo montado y funcionando en la máquina local.

| Cosa | Estado |
|---|---|
| MySQL 8.0.46 | instalado y corriendo (servicio `MySQL80`) |
| Base `clinica_veterinaria` | creada, con esquema y 3 migraciones aplicadas |
| Usuario `anavet` | creado, con privilegios acotados a esa base |
| `.env` del backend | creado (**no versionado**, está en `.gitignore`) |
| JDK 25 Temurin + `javac` | instalados |
| Maven / Gradle | **no** instalados (se usará Maven Wrapper) |
| `cloudflared` 2026.7.3 | instalado vía winget |
| Docker | **no** instalado |
| `node_modules` | instalados en backend y frontend |

**Credenciales de la demo** (sembradas por `scripts/seed-demo.js`):

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador (clínica) | `demo@anavet.local` | `DemoAnaVet2026!` |
| Veterinario | `maria.gomez@clinicaveterinariapatasb.mx` | `Demo2026!` |
| Recepcionista | `laura.mendez@clinicaveterinariapatasb.mx` | `Demo2026!` |
| Auxiliar | `jorge.ramirez@clinicaveterinariapatasb.mx` | `Demo2026!` |

**Pendiente de seguridad:** la contraseña de root de MySQL se escribió en el chat
de la sesión anterior. El usuario sabe que debe cambiarla y dijo que lo haría al
terminar. No hace falta root para nada de lo que sigue.

---

## 3. Qué se hizo en esta sesión

### 3.1 Feedback del cliente (punto de partida)

El cliente mandó por WhatsApp cuatro observaciones, y el usuario añadió una quinta:

1. Hospitalización y cirugía estaban separadas; deberían ir juntas.
2. Debe poder marcarse si el animal tiene algo programado, está en proceso o en recuperación.
3. «La enorme vuelta rueda» para agendar una consulta o vacunación.
4. (Del usuario) No había separación de vistas por rol.

**Las cuatro están resueltas.** Es el contenido del commit `9966314`.

### 3.2 Módulo Internamiento

Hospitalización y cirugía se unificaron en un solo módulo (`/internamiento`).
**Las tablas `hospitalizacion` y `cirugia` siguen separadas** — no se fusionaron
a propósito, para no romper los reportes PDF, los recibos ni la hoja de
tratamiento que apuntan a ellas. Lo unificado es el modelo de *lectura*.

Máquina de estados en `src/domain/EpisodioClinico.js`:

```
programado → en_proceso → recuperacion → alta     (+ cancelado)
```

Las rutas viejas (`/hospitalizaciones`, `/cirugias`, `/hospitalizacion/:p/:e`,
`/cirugia/:p/:e`) redirigen, para no romper enlaces guardados.

### 3.3 RBAC real

El mapa de permisos existía pero `Recepcionista` y `Auxiliar` estaban vacíos, y
solo se aplicaba en dos rutas. Ahora hay permisos granulares aplicados en todos
los routers, con espejo en el frontend para pintar el menú.

- Fuente de verdad: `backend/src/auth/permisos.js`
- Espejo (solo decide qué se **pinta**): `frontend/src/auth/permisos.js`

Cada rol aterriza donde trabaja: Administrador y Veterinario en el Dashboard,
Recepcionista y Auxiliar en Flujo del día.

### 3.4 Agendado rápido y «Atender»

- La cita ahora tiene **tipo** (consulta, vacunación, cirugía, hospitalización,
  revisión, estética), que precarga duración y motivo.
- Botón **+ Agendar** disponible desde cualquier pantalla (menú y `Ctrl+K`).
- Botón **Atender** que resuelve el expediente por detrás
  (`POST /api/expedientes/activo`, reutiliza el existente o abre uno) y salta al
  formulario que corresponde al tipo de cita.

De seis pantallas a una o dos.

### 3.5 Bloque de Bases de Datos Avanzadas (commit `b419a0e`)

**Auditoría automática con triggers.** Las tablas `control` e `historial` que el
documento de diseño ER (`Base de datos/253582.sql`) contemplaba y nunca se
implementaron. 21 triggers sobre paciente, tutor, cita, hospitalizacion, cirugia,
consulta y recibo.

Va en la base y no en la aplicación por dos razones: **no se puede olvidar** (un
UPDATE desde Workbench queda auditado igual) y **es atómica** (el registro entra
en la misma transacción que el cambio).

La identidad del empleado viaja del JWT al trigger con **AsyncLocalStorage** →
`@app_empleado_id` (`src/auth/contextoPeticion.js`), sin añadir un parámetro
`actor` a cada firma del sistema. Cuando opera el dueño de la clínica queda
`NULL`: no es un empleado, y la bitácora no inventa un autor.

**Condición de carrera en el agendado, corregida.** Comprobar traslape y luego
insertar eran dos operaciones sueltas. Medido: **7 de 12** peticiones simultáneas
creaban citas encimadas. Ahora van en una transacción con `SELECT ... FOR UPDATE`.
Medido de nuevo: **1 de 12**.

**Vistas y rutinas.** 4 vistas y 3 rutinas, **todas con `SQL SECURITY INVOKER`** —
MySQL las crea con `DEFINER` por defecto, lo que es un vector de escalada de
privilegios. Ninguna vista filtra por clínica; todas exponen `clinica_id` para
que filtre el llamante.

### 3.6 Fugas de permisos encontradas y corregidas

La auditoría (`scripts/auditoria.js`) destapó **cuatro agujeros que ya existían**:

| Endpoint | Qué pasaba |
|---|---|
| `GET /api/empleados` | Recepción y auxiliares veían correos y teléfonos de todo el equipo |
| `POST/PUT /api/servicios-catalogo` | Cualquier empleado podía cambiar los precios que facturan los recibos |
| `/api/recordatorios` (escritura) | Sin permiso alguno |
| `GET /api/buscar` | Sin permiso alguno |

Las dos primeras tienen test de regresión en `tests/http/permisos.routes.test.js`.

### 3.7 Preparación de la demo (commit `812277c`)

**Express sirve también el frontend** (bloque al final de `index.js`), con
fallback de SPA. Solo se activa si existe el build. Con eso la app entera corre
en **un solo puerto**, así que una demo por túnel necesita un único enlace y
desaparecen el CORS y el contenido mixto.

`npm run demo` compila el frontend y arranca todo.

**Datos poblados** con `scripts/poblar-demo.js`: 30 tutores, 56 pacientes, 76
consultas, 77 vacunas, 37 internamientos, 104 citas y 23 recibos. Nombres, razas
y texto clínico creíbles (a diferencia de `benchmark-consultas.js`, que genera
`PacienteCarga1..N` solo para medir).

---

## 4. Decisiones tomadas (no relitigar sin motivo)

| Decisión | Razón |
|---|---|
| **No reescribir el backend a Java**; añadir un **segundo servicio** | Un monolito reescrito en Java es *menos* SOA que dos servicios heterogéneos. Y reescribir no avanza ninguna de las tres materias. |
| Framework: **Spring Boot**, no Javalin | Actuator da métricas medidas para ISO 25010; springdoc genera el OpenAPI; Spring WS cubre SOAP si lo piden. Javalin no trae nada de eso. |
| El servicio a extraer: **facturación y recibos** | Es el dominio más independiente. Y no comparte base: una factura debe **congelar** los datos al emitirse, así que la separación está justificada por el negocio, no por moda. |
| Estándar para EMDS: **ISO/IEC 25010** | Lo eligió el usuario. |
| Las tablas `hospitalizacion` y `cirugia` **no** se fusionan | Romperían reportes PDF, recibos y hoja de tratamiento. |
| El repositorio **no** usa la vista `v_internamiento` en el camino caliente | Medido: la vista es 2–3× más lenta (ver abajo). Las vistas quedan para reportes y consultas ad-hoc. |
| **No** se añadió el índice `(expediente_id, estado)` | Medido: lo hacía más lento (22 → 28 ms). Confundía al optimizador. |
| `Base de datos/253582.sql` **no se ejecuta nunca** | Es el documento de diseño ER de la entrega académica. Define ~18 tablas con los mismos nombres que las reales pero otra estructura. Cargarlo rompe la base. |

---

## 5. Hallazgos que valen para los documentos académicos

Son medidos y reproducibles. Sirven de material para BDAV y EMDS.

**Una vista con `UNION` bloquea el empuje de predicados.** MySQL no puede
fusionarla con la consulta externa, así que la materializa entera —los episodios
de todas las clínicas— y filtra después.

| Consulta | Con vista | Con `UNION` y filtro empujado |
|---|---|---|
| Conteo por estado | 61 ms | **21 ms** |
| Tablero filtrado | 14 ms | **6 ms** |

**Y el detalle más interesante:** en el tablero el **costo estimado es idéntico**
(457.67) y las filas examinadas también. Solo difiere el tiempo real. El modelo
de costos de MySQL no cobra la materialización, así que `EXPLAIN` por sí solo
habría dicho que daba igual. Hay que medir tiempos.

**Más índices no es más rápido.** El índice compuesto probado empeoró la consulta
y encarecía las escrituras. Se retiró.

**Cobertura de tests medida:** 68.42 % líneas, 53.04 % ramas (con 342 tests). Es
la línea base para EMDS.

---

## 6. Trampas conocidas (no volver a pisarlas)

- **`bootstrap-db.sql` tenía un `ALTER USER`** que cambió la contraseña de
  `anavet` al texto del marcador y rompió la conexión. Ya se quitó: ahora usa
  solo `CREATE USER IF NOT EXISTS`, así que es seguro re-ejecutarlo. Un usuario
  puede reparar su propia contraseña con `ALTER USER USER() IDENTIFIED BY ...`,
  sin root.
- **`run-migration.js` partía el SQL por `;`**, lo que habría destrozado
  cualquier trigger. Se reescribió con un separador que respeta comillas,
  comentarios y `DELIMITER`, con 21 tests propios en
  `tests/scripts/separarSentencias.test.js`.
- **Editar SQL con regex es mala idea.** Se corrompieron 3 triggers al intentarlo;
  los tests los detectaron antes de que tocaran la base.
- **No dejar dos backends corriendo.** Pasó, y el viejo atendió una prueba de
  concurrencia dando un resultado equivocado. Antes de medir, verificar que solo
  hay un proceso en el puerto 4000.
- **Crear triggers exige `log_bin_trust_function_creators = 1`** cuando el log
  binario está activo (MySQL 8 lo trae por defecto). Ya está puesto con
  `SET PERSIST`.

---

## 7. Dónde vamos

### Bloque 1 — Bases de Datos Avanzadas · **casi completo**

- [x] Auditoría con triggers (`control` + `historial`)
- [x] Condición de carrera del agendado
- [x] Atribución del autor (AsyncLocalStorage)
- [x] Vistas, procedimientos y función
- [x] Análisis de índices con `EXPLAIN` medido
- [ ] Particionamiento — *se decidió dejarlo documentado como estrategia y no
      implementado: con el volumen actual sería teatro*
- [ ] El documento `DOC_BD_AVANZADAS.md`

### Bloque 2 — Aplicaciones Web Orientadas a Servicios · **sin empezar**

Servicio de facturación en Spring Boot:

1. Esqueleto con Maven Wrapper (descarga Maven + dependencias de Spring, varios
   cientos de MB — avisar antes).
2. Contrato OpenAPI y Swagger UI.
3. Extracción del dominio de recibos, con snapshot de los datos al emitir.
4. El backend Node actúa de **API Gateway**: `/api/recibos/*` hace proxy al
   servicio Java. El frontend no se entera (patrón *strangler fig*).
5. Circuit breaker con Resilience4j y tests de contrato.
6. SOAP con Spring WS **solo si la materia lo pide** (confirmar con el profesor).

### Bloque 3 — Estándares y Métricas · **sin empezar**

- Evaluación contra las 8 características de ISO/IEC 25010, con evidencia medida
  (Actuator da latencia, throughput, salud y JVM).
- CI en GitHub Actions con umbrales de calidad por PR.
- Complejidad ciclomática y subir la cobertura desde el 68.42 %.

---

## 8. Comandos útiles

```bash
# Arrancar todo en un puerto (compila el frontend y sirve la app entera)
cd backend/clinica-vet-backend && npm run demo

# Túnel público para demostraciones (la URL cambia en cada arranque)
cloudflared tunnel --url http://localhost:4000

# Tests
cd backend/clinica-vet-backend && npm test          # 342 tests, 31 suites
npx jest --coverage --coverageReporters=text-summary

# Verificaciones contra la app corriendo
node scripts/auditoria.js            # 124 comprobaciones: RBAC + multi-tenant
node scripts/prueba-auditoria.js     # los triggers registran qué cambió y quién
node scripts/prueba-concurrencia.js 12   # el agendado no se encima

# Banco de pruebas de rendimiento (genera y borra su propia carga)
node scripts/benchmark-consultas.js cargar
node scripts/benchmark-consultas.js medir
node scripts/benchmark-consultas.js limpiar

# Datos
node scripts/seed-demo.js            # clínica base + un empleado por rol
node scripts/poblar-demo.js          # volumen realista encima
SOLO=agenda,recibos node scripts/poblar-demo.js   # solo algunas fases

# Migraciones (idempotentes: se pueden correr dos veces)
node scripts/run-migration.js src/db/migrations/<archivo>.sql
```

---

## 9. Archivos clave

| Ruta | Qué es |
|---|---|
| `backend/src/auth/permisos.js` | RBAC — **fuente de verdad** |
| `frontend/src/auth/permisos.js` | Espejo del RBAC (solo decide qué se pinta) |
| `backend/src/auth/contextoPeticion.js` | AsyncLocalStorage para la auditoría |
| `backend/src/domain/EpisodioClinico.js` | Máquina de estados del internamiento |
| `backend/src/domain/Cita.js` | Máquina de estados de la agenda + tipos de cita |
| `backend/src/repositories/InternamientoRepository.js` | Tablero unificado (lee el comentario: explica por qué no usa la vista) |
| `backend/src/db/migrations/2026-08-09_*.sql` | Las 3 migraciones de esta sesión |
| `backend/scripts/auditoria.js` | Las 124 comprobaciones de fugas |
| `documentacion/GUION_DEMO_CLIENTES.html` | Guion para presentar a los clientes |
| `CONTEXTO-SESION.md` | Este archivo |

---

## 10. Pendientes inmediatos

1. **Abrir el Pull Request** — la rama tiene 3 commits sobre `main`:
   https://github.com/agdisc11/ANA-vet/pull/new/feat/internamiento-unificado-y-roles
2. **Cambiar la contraseña de root de MySQL** (quedó expuesta en el chat anterior).
3. **Confirmar con el profesor de AWOS** si piden SOAP/WSDL o basta con REST. Eso
   decide parte del diseño del servicio Java.
4. **Docker** — el usuario lo pidió para que el enlace de la demostración viva sin
   su laptop encendida. Daría además portabilidad demostrable para ISO 25010.
   Camino: Docker + un host gratis (Render, Railway o Fly.io) con MySQL gestionado.

---

## 11. Cómo trabaja el usuario

- Escribe en español; responde en español.
- Prefiere que se avance y se le reporte, no que se le pregunte por cada paso.
- Valora que se le expliquen las decisiones técnicas: las va a defender ante un
  profesor, así que el «por qué» importa tanto como el «qué».
- Pidió expresamente cuidar que **no haya fugas** de datos ni de permisos.
- Tenía una demostración con clientes agendada; puede que ya haya pasado. Vale la
  pena preguntar cómo le fue y si salió feedback nuevo.
