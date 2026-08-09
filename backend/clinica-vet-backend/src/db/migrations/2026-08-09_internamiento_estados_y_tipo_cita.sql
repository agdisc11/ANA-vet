-- ============================================================
-- Migración: estados del episodio de internamiento + tipo de cita
-- Aplicar con:
--   node scripts/run-migration.js src/db/migrations/2026-08-09_internamiento_estados_y_tipo_cita.sql
--
-- Motivo (feedback del cliente):
--   1. Hospitalización y cirugía se manejan como UN SOLO episodio del
--      animal. Para verlos juntos hace falta un vocabulario de estado
--      común a las dos tablas.
--   2. "Según el estado del animal se debe marcar si tiene programado
--      algo, si está en proceso o recuperación" → columna `estado`.
--   3. La agenda no distinguía consulta de vacunación → columna `tipo`.
--
-- Bug que corrige de paso: el formulario de hospitalización enviaba
-- `fecha_alta` desde siempre, pero la columna NO existía y el INSERT la
-- descartaba en silencio; el badge del listado quedaba clavado en
-- "Activo". Aquí se crea la columna.
--
-- Estados (los valida la entidad de dominio EpisodioClinico):
--   programado   → en_proceso | cancelado
--   en_proceso   → recuperacion | alta | cancelado
--   recuperacion → alta | en_proceso | cancelado
--   alta         → (final)          cancelado → programado (reactivar)
--
-- IDEMPOTENCIA: MySQL 8 no soporta `ADD COLUMN IF NOT EXISTS`, así que
-- cada ALTER se decide consultando information_schema y se ejecuta como
-- sentencia preparada. Correr esta migración dos veces es inofensivo.
-- ============================================================

-- ── hospitalizacion.estado ──────────────────────────────────
SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'hospitalizacion'
      AND COLUMN_NAME  = 'estado') = 0,
  "ALTER TABLE hospitalizacion
     ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'en_proceso'
     COMMENT 'programado | en_proceso | recuperacion | alta | cancelado'",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ── hospitalizacion.fecha_alta ──────────────────────────────
SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'hospitalizacion'
      AND COLUMN_NAME  = 'fecha_alta') = 0,
  "ALTER TABLE hospitalizacion
     ADD COLUMN fecha_alta DATE NULL
     COMMENT 'Fecha de egreso; NULL mientras sigue internado'",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ── hospitalizacion: índice por estado ──────────────────────
SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'hospitalizacion'
      AND INDEX_NAME   = 'idx_hosp_estado') = 0,
  'ALTER TABLE hospitalizacion ADD KEY idx_hosp_estado (estado)',
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ── cirugia.estado ──────────────────────────────────────────
-- Default distinto a hospitalización: una cirugía se captura casi
-- siempre ANTES de realizarse (queda programada), mientras que una
-- hospitalización se registra al ingresar al animal (ya en proceso).
SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'cirugia'
      AND COLUMN_NAME  = 'estado') = 0,
  "ALTER TABLE cirugia
     ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'programado'
     COMMENT 'programado | en_proceso | recuperacion | alta | cancelado'",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ── cirugia.fecha_alta ──────────────────────────────────────
SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'cirugia'
      AND COLUMN_NAME  = 'fecha_alta') = 0,
  "ALTER TABLE cirugia
     ADD COLUMN fecha_alta DATE NULL
     COMMENT 'Fin de la recuperación posquirúrgica'",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ── cirugia: índice por estado ──────────────────────────────
SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'cirugia'
      AND INDEX_NAME   = 'idx_cx_estado') = 0,
  'ALTER TABLE cirugia ADD KEY idx_cx_estado (estado)',
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ── cita.tipo ───────────────────────────────────────────────
-- Permite agendar "una consulta" o "una vacunación" como tal, en vez de
-- escribirlo a mano en el campo libre `motivo`.
SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'cita'
      AND COLUMN_NAME  = 'tipo') = 0,
  "ALTER TABLE cita
     ADD COLUMN tipo VARCHAR(30) NOT NULL DEFAULT 'consulta'
     COMMENT 'consulta | vacunacion | cirugia | hospitalizacion | revision | estetica'",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ============================================================
-- Backfill de los registros que ya existían.
-- Solo toca filas que siguen en el estado por defecto, así que
-- re-ejecutar la migración no pisa estados editados a mano.
-- ============================================================

-- Una hospitalización con tipo de alta registrado ya terminó.
UPDATE hospitalizacion
   SET estado = 'alta'
 WHERE estado = 'en_proceso'
   AND tipo_alta IS NOT NULL
   AND tipo_alta <> '';

-- Una cirugía con fecha pasada ya se realizó.
UPDATE cirugia
   SET estado = 'alta'
 WHERE estado = 'programado'
   AND fecha < CURDATE();
