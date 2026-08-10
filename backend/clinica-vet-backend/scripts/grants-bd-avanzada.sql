-- ============================================================
-- Privilegios adicionales para el bloque de Bases de Datos Avanzadas.
--
--   mysql -u root -p < scripts/grants-bd-avanzada.sql
--
-- NO lleva contraseñas: solo amplía lo que el usuario `anavet` puede
-- hacer dentro de `clinica_veterinaria`. Se puede correr sin miedo las
-- veces que haga falta.
--
-- Por qué hace falta: bootstrap-db.sql concede lo mínimo para que la
-- aplicación funcione (principio de mínimo privilegio). Crear triggers,
-- procedimientos y vistas son capacidades de DISEÑO de la base, no de
-- operación, así que se conceden aparte y de forma explícita.
-- ============================================================

GRANT
  TRIGGER,          -- auditoría automática (tablas control e historial)
  CREATE ROUTINE,   -- procedimientos y funciones almacenadas
  ALTER ROUTINE,
  EXECUTE,          -- invocarlas desde la aplicación
  CREATE VIEW,      -- vistas de los tableros
  SHOW VIEW,        -- necesario para mysqldump y para EXPLAIN sobre vistas
  LOCK TABLES       -- respaldos consistentes
ON clinica_veterinaria.* TO 'anavet'@'localhost';

FLUSH PRIVILEGES;

-- ── Permitir crear triggers con el log binario activo ───────────────────
-- MySQL 8 trae `log_bin = ON` por defecto. Con el binlog activo, crear un
-- TRIGGER o una FUNCTION exige el privilegio SUPER, porque una rutina no
-- determinista podría replicarse produciendo un resultado distinto en la
-- réplica. El servidor lo bloquea con el error 1419.
--
-- Dar SUPER a la cuenta de la aplicación sería excesivo: SUPER permite
-- matar sesiones ajenas, cambiar variables globales y saltarse el modo
-- de solo lectura. La alternativa documentada por MySQL es declarar que
-- se confía en quien crea rutinas en este servidor.
--
-- Es aceptable aquí porque los triggers de auditoría son deterministas
-- (solo insertan en `control` e `historial`) y esto es una instalación
-- local sin réplicas. En un servidor con replicación real, lo correcto
-- sería crear los triggers con una cuenta administrativa y dejar esta
-- variable en OFF.
--
-- SET PERSIST (no SET GLOBAL) para que sobreviva a un reinicio del
-- servicio MySQL.
SET PERSIST log_bin_trust_function_creators = 1;

SELECT 'Privilegios ampliados para el bloque de BD Avanzadas' AS resultado;
