-- ============================================================
-- Migración: constancia de aceptación de Términos y Aviso de privacidad
-- Se aplica sola en cada despliegue (scripts/preparar-db.js) o a mano:
--   node scripts/run-migration.js src/db/migrations/2026-11-30_terminos_clinica.sql
--
-- Cada clínica nueva guarda qué versión de los documentos aceptó y
-- cuándo. Las clínicas registradas antes quedan en NULL (no hay
-- constancia de que los hayan aceptado: pídeles aceptarlos).
--
-- Idempotente: consulta information_schema antes del ALTER.
-- ============================================================

SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clinicas' AND COLUMN_NAME = 'terminos_version') = 0,
  "ALTER TABLE clinicas
     ADD COLUMN terminos_version VARCHAR(20) NULL COMMENT 'Versión de Términos/Aviso de privacidad aceptada al registrarse' AFTER suscripcion_vence,
     ADD COLUMN terminos_aceptados_en DATETIME NULL COMMENT 'Cuándo se aceptaron' AFTER terminos_version",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
