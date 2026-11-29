-- ============================================================
-- Migración: plan y suscripción de cada clínica
-- Aplicar con:
--   node scripts/run-migration.js src/db/migrations/2026-11-29_suscripcion_clinica.sql
--
-- Cada clínica tiene un plan. El plan Básico (sin pago) permite 2
-- usuarios de personal; los planes de pago permiten más. Los límites y
-- precios viven en src/domain/Suscripcion.js, no aquí.
--
--   plan                   basico | clinica | hospital
--   suscripcion_estado     ninguna | activa | por_vencer | vencida | cancelada
--   suscripcion_vence      fin del periodo pagado (NULL = sin fecha, p. ej. cortesía)
--   stripe_customer_id     cliente en Stripe (se crea en el primer pago)
--   stripe_subscription_id suscripción en Stripe
--
-- Las clínicas que ya existían quedan en Básico. Para no dejar sin
-- acceso al personal que ya dieron de alta, se les deja en el plan que
-- cubre su número actual de usuarios, activo y sin fecha de vencimiento
-- (el dueño del sistema decide después si se les cobra).
--
-- IDEMPOTENCIA: MySQL 8 no soporta `ADD COLUMN IF NOT EXISTS`; cada
-- ALTER consulta information_schema primero.
-- ============================================================

SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clinicas' AND COLUMN_NAME = 'plan') = 0,
  "ALTER TABLE clinicas
     ADD COLUMN plan VARCHAR(20) NOT NULL DEFAULT 'basico' COMMENT 'basico | clinica | hospital' AFTER activa,
     ADD COLUMN suscripcion_estado VARCHAR(20) NOT NULL DEFAULT 'ninguna' COMMENT 'ninguna | activa | por_vencer | vencida | cancelada' AFTER plan,
     ADD COLUMN suscripcion_vence DATETIME NULL COMMENT 'Fin del periodo pagado; NULL = sin fecha' AFTER suscripcion_estado,
     ADD COLUMN stripe_customer_id VARCHAR(64) NULL AFTER suscripcion_vence,
     ADD COLUMN stripe_subscription_id VARCHAR(64) NULL AFTER stripe_customer_id",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clinicas' AND INDEX_NAME = 'idx_clinica_stripe_customer') = 0,
  'ALTER TABLE clinicas ADD INDEX idx_clinica_stripe_customer (stripe_customer_id)',
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Clínicas que ya pasan de 2 usuarios: plan que las cubre, sin cobro.
UPDATE clinicas c
JOIN (SELECT clinica_id, COUNT(*) AS n FROM empleados WHERE activo = 1 GROUP BY clinica_id) e
  ON e.clinica_id = c.id
SET c.plan = IF(e.n <= 8, 'clinica', 'hospital'),
    c.suscripcion_estado = 'activa'
WHERE c.plan = 'basico' AND c.suscripcion_estado = 'ninguna' AND e.n > 2;
