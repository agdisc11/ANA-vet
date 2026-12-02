-- ============================================================
-- Migración: cerrar sesiones viejas
-- Se aplica sola en cada despliegue (scripts/preparar-db.js).
--
-- Los tokens de sesión duran 8 h. Con esta columna, cualquier token
-- emitido ANTES de `sesion_valida_desde` deja de servir en la siguiente
-- petición. Se actualiza al cambiar o recuperar la contraseña, al
-- desactivar a un empleado y al cambiarle el rol.
-- NULL = sin restricción. Idempotente.
-- ============================================================

SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clinicas' AND COLUMN_NAME = 'sesion_valida_desde') = 0,
  "ALTER TABLE clinicas ADD COLUMN sesion_valida_desde DATETIME NULL COMMENT 'Tokens emitidos antes de esta fecha ya no valen'",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'empleados' AND COLUMN_NAME = 'sesion_valida_desde') = 0,
  "ALTER TABLE empleados ADD COLUMN sesion_valida_desde DATETIME NULL COMMENT 'Tokens emitidos antes de esta fecha ya no valen'",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
