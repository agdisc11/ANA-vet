-- ============================================================
-- Bootstrap de la base local de ANA-vet.
--
-- Crea la base y el usuario de aplicación. Es lo ÚNICO que necesita
-- privilegios de root; todo lo demás (esquema, migraciones, semillas)
-- corre ya como `anavet`.
--
--   1. Copia la contraseña de DB_PASS de tu .env y sustitúyela abajo
--      (aparece dos veces). Este archivo SÍ se versiona, así que nunca
--      dejes aquí la contraseña real.
--   2. mysql -u root -p < scripts/bootstrap-db.sql
--
-- Idempotente: se puede correr las veces que haga falta.
-- ============================================================

CREATE DATABASE IF NOT EXISTS clinica_veterinaria
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_general_ci;

-- Usuario de aplicación, solo desde localhost.
-- Si YA existe, su contraseña NO se toca: este script es seguro de
-- re-ejecutar. (Antes hacía ALTER USER, lo que convertía una segunda
-- corrida con el marcador sin sustituir en una forma de romperte el
-- acceso.) Para cambiar la contraseña de un usuario ya creado, hazlo a
-- mano y actualiza DB_PASS del .env al mismo tiempo.
CREATE USER IF NOT EXISTS 'anavet'@'localhost'
  IDENTIFIED BY 'PON_AQUI_LA_MISMA_DE_DB_PASS';

-- Privilegios acotados a ESTA base: la app nunca ve el resto del servidor.
-- (Sin GRANT ALL global, sin CREATE USER, sin FILE.)
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES
  ON clinica_veterinaria.* TO 'anavet'@'localhost';

-- Capacidades de DISEÑO de la base (triggers de auditoría, procedimientos,
-- vistas). Van aparte en scripts/grants-bd-avanzada.sql para poder
-- concederlas de forma explícita, pero una instalación nueva las necesita.
GRANT TRIGGER, CREATE ROUTINE, ALTER ROUTINE, EXECUTE, CREATE VIEW, SHOW VIEW, LOCK TABLES
  ON clinica_veterinaria.* TO 'anavet'@'localhost';

FLUSH PRIVILEGES;

SELECT 'Base y usuario listos' AS resultado;
