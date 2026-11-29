-- ============================================================
-- Bootstrap de la base local de Vai-Vet.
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
CREATE USER IF NOT EXISTS 'anavet'@'localhost'
  IDENTIFIED BY 'PON_AQUI_LA_MISMA_DE_DB_PASS';

-- Por si el usuario ya existía con otra contraseña
ALTER USER 'anavet'@'localhost'
  IDENTIFIED BY 'PON_AQUI_LA_MISMA_DE_DB_PASS';

-- Privilegios acotados a ESTA base: la app nunca ve el resto del servidor.
-- (Sin GRANT ALL global, sin CREATE USER, sin FILE.)
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES
  ON clinica_veterinaria.* TO 'anavet'@'localhost';

FLUSH PRIVILEGES;

SELECT 'Base y usuario listos' AS resultado;
