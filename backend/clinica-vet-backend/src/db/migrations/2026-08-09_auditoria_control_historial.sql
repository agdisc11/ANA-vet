-- ============================================================
-- Migración: auditoría automática con triggers (control + historial)
--
-- Requiere haber corrido antes:
--   mysql -u root -p < scripts/grants-bd-avanzada.sql
--
-- Aplicar con:
--   node scripts/run-migration.js src/db/migrations/2026-08-09_auditoria_control_historial.sql
--
-- ── Por qué existe ──────────────────────────────────────────
-- El documento de diseño de la base ("Base de datos/253582.sql")
-- contempla dos tablas de auditoría, `control` e `historial`, que nunca
-- llegaron al esquema real. Esta migración cierra esa brecha.
--
-- La auditoría se hace con TRIGGERS y no en la aplicación a propósito:
--   · No se puede olvidar. Un INSERT hecho desde MySQL Workbench, desde
--     un script de mantenimiento o desde una ruta futura queda auditado
--     igual, porque la regla vive en la base y no en el código.
--   · Es atómica. El registro de auditoría entra en la MISMA transacción
--     que el cambio: o quedan los dos, o no queda ninguno. Auditar desde
--     la aplicación permite que el cambio se guarde y la bitácora no.
--
-- ── Las dos tablas ──────────────────────────────────────────
--   `control`   → QUÉ pasó: una fila por operación (INSERT/UPDATE/DELETE)
--   `historial` → QUÉ cambió: una fila por CAMPO modificado, con su
--                 valor antes y después. Solo para UPDATE.
--
-- ── Quién hizo el cambio ────────────────────────────────────
-- MySQL solo ve al usuario `anavet`: no sabe qué empleado está detrás,
-- porque la identidad vive en el JWT de la aplicación. Se resuelve con
-- una variable de sesión que la app fija en la conexión antes de
-- escribir:
--
--     SET @app_empleado_id = 7;
--
-- Los triggers la leen. Si no viene (script de mantenimiento, carga
-- masiva), se guarda NULL, que es honesto: nadie identificado la hizo.
-- IMPORTANTE: la variable es POR CONEXIÓN, así que solo es fiable dentro
-- de una transacción, donde la conexión está dedicada (ver
-- withTransaction en src/db/connection.js).
--
-- Idempotente: DROP TRIGGER IF EXISTS antes de cada CREATE.
-- ============================================================

-- ── Tablas de auditoría ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS `control` (
  `id`          INT PRIMARY KEY AUTO_INCREMENT,
  `tabla`       VARCHAR(100) NOT NULL,
  `registro_id` INT          NOT NULL,
  `accion`      VARCHAR(20)  NOT NULL COMMENT 'INSERT | UPDATE | DELETE',
  `empleado_id` INT          NULL COMMENT 'NULL = cambio sin sesión identificada',
  `fecha`       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  -- Consulta típica: "todo lo que le pasó a este registro"
  KEY `idx_control_registro` (`tabla`, `registro_id`),
  -- Consulta típica: "qué hizo este empleado" / "qué pasó ayer"
  KEY `idx_control_empleado` (`empleado_id`, `fecha`),
  KEY `idx_control_fecha`    (`fecha`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='Bitácora de operaciones: una fila por INSERT/UPDATE/DELETE';

CREATE TABLE IF NOT EXISTS `historial` (
  `id`            INT PRIMARY KEY AUTO_INCREMENT,
  `tabla`         VARCHAR(100) NOT NULL,
  `registro_id`   INT          NOT NULL,
  `campo`         VARCHAR(100) NOT NULL,
  `valor_antes`   TEXT         NULL,
  `valor_despues` TEXT         NULL,
  `empleado_id`   INT          NULL,
  `fecha`         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY `idx_historial_registro` (`tabla`, `registro_id`, `fecha`),
  KEY `idx_historial_campo`    (`tabla`, `campo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='Detalle campo a campo de cada UPDATE: valor antes y después';

-- Sin FOREIGN KEY a `empleados` a propósito: si un empleado se da de
-- baja, su rastro de auditoría NO debe borrarse en cascada ni impedir la
-- baja. La bitácora sobrevive a quien la generó.

-- ============================================================
-- TRIGGERS
--
-- Criterio de qué campos se guardan en `historial`:
-- los que tienen valor legal, clínico o económico — estados, fechas,
-- importes y datos personales. NO se versionan las columnas TEXT largas
-- de la historia clínica (anamnesis, examen_fisico…): duplicarían el
-- tamaño de la base y su cambio ya queda registrado en `control`.
-- ============================================================

DELIMITER $$

-- ── paciente ────────────────────────────────────────────────
DROP TRIGGER IF EXISTS `trg_paciente_insert`$$
CREATE TRIGGER `trg_paciente_insert` AFTER INSERT ON `paciente`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('paciente', NEW.id, 'INSERT', @app_empleado_id)$$
DROP TRIGGER IF EXISTS `trg_paciente_update`$$
CREATE TRIGGER `trg_paciente_update` AFTER UPDATE ON `paciente`
FOR EACH ROW
BEGIN
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('paciente', NEW.id, 'UPDATE', @app_empleado_id);

  IF NOT (NEW.nombre <=> OLD.nombre) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('paciente', NEW.id, 'nombre', OLD.nombre, NEW.nombre, @app_empleado_id);
  END IF;
  IF NOT (NEW.tutor_id <=> OLD.tutor_id) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('paciente', NEW.id, 'tutor_id', OLD.tutor_id, NEW.tutor_id, @app_empleado_id);
  END IF;
  IF NOT (NEW.microchip <=> OLD.microchip) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('paciente', NEW.id, 'microchip', OLD.microchip, NEW.microchip, @app_empleado_id);
  END IF;
END$$
DROP TRIGGER IF EXISTS `trg_paciente_delete`$$
CREATE TRIGGER `trg_paciente_delete` AFTER DELETE ON `paciente`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('paciente', OLD.id, 'DELETE', @app_empleado_id)$$
-- ── tutor ───────────────────────────────────────────────────
DROP TRIGGER IF EXISTS `trg_tutor_insert`$$
CREATE TRIGGER `trg_tutor_insert` AFTER INSERT ON `tutor`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('tutor', NEW.id, 'INSERT', @app_empleado_id)$$
DROP TRIGGER IF EXISTS `trg_tutor_update`$$
CREATE TRIGGER `trg_tutor_update` AFTER UPDATE ON `tutor`
FOR EACH ROW
BEGIN
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('tutor', NEW.id, 'UPDATE', @app_empleado_id);

  IF NOT (NEW.telefono <=> OLD.telefono) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('tutor', NEW.id, 'telefono', OLD.telefono, NEW.telefono, @app_empleado_id);
  END IF;
  IF NOT (NEW.correo <=> OLD.correo) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('tutor', NEW.id, 'correo', OLD.correo, NEW.correo, @app_empleado_id);
  END IF;
  -- Vetar a un tutor le niega el servicio: queda registrado siempre
  IF NOT (NEW.vetado <=> OLD.vetado) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('tutor', NEW.id, 'vetado', OLD.vetado, NEW.vetado, @app_empleado_id);
  END IF;
END$$
DROP TRIGGER IF EXISTS `trg_tutor_delete`$$
CREATE TRIGGER `trg_tutor_delete` AFTER DELETE ON `tutor`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('tutor', OLD.id, 'DELETE', @app_empleado_id)$$
-- ── cita ────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS `trg_cita_insert`$$
CREATE TRIGGER `trg_cita_insert` AFTER INSERT ON `cita`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('cita', NEW.id, 'INSERT', @app_empleado_id)$$
DROP TRIGGER IF EXISTS `trg_cita_update`$$
CREATE TRIGGER `trg_cita_update` AFTER UPDATE ON `cita`
FOR EACH ROW
BEGIN
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('cita', NEW.id, 'UPDATE', @app_empleado_id);

  IF NOT (NEW.estado <=> OLD.estado) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('cita', NEW.id, 'estado', OLD.estado, NEW.estado, @app_empleado_id);
  END IF;
  -- Reagendar: quién movió la cita y de cuándo a cuándo
  IF NOT (NEW.fecha <=> OLD.fecha) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('cita', NEW.id, 'fecha', OLD.fecha, NEW.fecha, @app_empleado_id);
  END IF;
  IF NOT (NEW.hora_inicio <=> OLD.hora_inicio) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('cita', NEW.id, 'hora_inicio', OLD.hora_inicio, NEW.hora_inicio, @app_empleado_id);
  END IF;
  IF NOT (NEW.empleado_id <=> OLD.empleado_id) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('cita', NEW.id, 'empleado_id', OLD.empleado_id, NEW.empleado_id, @app_empleado_id);
  END IF;
END$$
DROP TRIGGER IF EXISTS `trg_cita_delete`$$
CREATE TRIGGER `trg_cita_delete` AFTER DELETE ON `cita`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('cita', OLD.id, 'DELETE', @app_empleado_id)$$
-- ── hospitalizacion ─────────────────────────────────────────
DROP TRIGGER IF EXISTS `trg_hospitalizacion_insert`$$
CREATE TRIGGER `trg_hospitalizacion_insert` AFTER INSERT ON `hospitalizacion`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('hospitalizacion', NEW.id, 'INSERT', @app_empleado_id)$$
DROP TRIGGER IF EXISTS `trg_hospitalizacion_update`$$
CREATE TRIGGER `trg_hospitalizacion_update` AFTER UPDATE ON `hospitalizacion`
FOR EACH ROW
BEGIN
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('hospitalizacion', NEW.id, 'UPDATE', @app_empleado_id);

  -- El estado del animal es lo que más se consulta después: cada cambio
  -- deja rastro de quién lo movió y cuándo
  IF NOT (NEW.estado <=> OLD.estado) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('hospitalizacion', NEW.id, 'estado', OLD.estado, NEW.estado, @app_empleado_id);
  END IF;
  IF NOT (NEW.fecha_alta <=> OLD.fecha_alta) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('hospitalizacion', NEW.id, 'fecha_alta', OLD.fecha_alta, NEW.fecha_alta, @app_empleado_id);
  END IF;
  IF NOT (NEW.tipo_alta <=> OLD.tipo_alta) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('hospitalizacion', NEW.id, 'tipo_alta', OLD.tipo_alta, NEW.tipo_alta, @app_empleado_id);
  END IF;
END$$
DROP TRIGGER IF EXISTS `trg_hospitalizacion_delete`$$
CREATE TRIGGER `trg_hospitalizacion_delete` AFTER DELETE ON `hospitalizacion`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('hospitalizacion', OLD.id, 'DELETE', @app_empleado_id)$$
-- ── cirugia ─────────────────────────────────────────────────
DROP TRIGGER IF EXISTS `trg_cirugia_insert`$$
CREATE TRIGGER `trg_cirugia_insert` AFTER INSERT ON `cirugia`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('cirugia', NEW.id, 'INSERT', @app_empleado_id)$$
DROP TRIGGER IF EXISTS `trg_cirugia_update`$$
CREATE TRIGGER `trg_cirugia_update` AFTER UPDATE ON `cirugia`
FOR EACH ROW
BEGIN
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('cirugia', NEW.id, 'UPDATE', @app_empleado_id);

  IF NOT (NEW.estado <=> OLD.estado) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('cirugia', NEW.id, 'estado', OLD.estado, NEW.estado, @app_empleado_id);
  END IF;
  IF NOT (NEW.fecha <=> OLD.fecha) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('cirugia', NEW.id, 'fecha', OLD.fecha, NEW.fecha, @app_empleado_id);
  END IF;
  IF NOT (NEW.procedimiento <=> OLD.procedimiento) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('cirugia', NEW.id, 'procedimiento', OLD.procedimiento, NEW.procedimiento, @app_empleado_id);
  END IF;
END$$
DROP TRIGGER IF EXISTS `trg_cirugia_delete`$$
CREATE TRIGGER `trg_cirugia_delete` AFTER DELETE ON `cirugia`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('cirugia', OLD.id, 'DELETE', @app_empleado_id)$$
-- ── consulta ────────────────────────────────────────────────
-- Solo `control`: el contenido clínico son columnas TEXT largas y
-- versionarlas campo a campo duplicaría la base. Lo que importa es que
-- quede constancia de que la consulta se creó o se tocó, y por quién.
DROP TRIGGER IF EXISTS `trg_consulta_insert`$$
CREATE TRIGGER `trg_consulta_insert` AFTER INSERT ON `consulta`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('consulta', NEW.id, 'INSERT', @app_empleado_id)$$
DROP TRIGGER IF EXISTS `trg_consulta_update`$$
CREATE TRIGGER `trg_consulta_update` AFTER UPDATE ON `consulta`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('consulta', NEW.id, 'UPDATE', @app_empleado_id)$$
DROP TRIGGER IF EXISTS `trg_consulta_delete`$$
CREATE TRIGGER `trg_consulta_delete` AFTER DELETE ON `consulta`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('consulta', OLD.id, 'DELETE', @app_empleado_id)$$
-- ── recibo ──────────────────────────────────────────────────
-- El dinero se audita completo: importes y estatus de cobro.
DROP TRIGGER IF EXISTS `trg_recibo_insert`$$
CREATE TRIGGER `trg_recibo_insert` AFTER INSERT ON `recibo`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('recibo', NEW.id, 'INSERT', @app_empleado_id)$$
DROP TRIGGER IF EXISTS `trg_recibo_update`$$
CREATE TRIGGER `trg_recibo_update` AFTER UPDATE ON `recibo`
FOR EACH ROW
BEGIN
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('recibo', NEW.id, 'UPDATE', @app_empleado_id);

  IF NOT (NEW.total <=> OLD.total) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('recibo', NEW.id, 'total', OLD.total, NEW.total, @app_empleado_id);
  END IF;
  IF NOT (NEW.status <=> OLD.status) THEN
    INSERT INTO historial (tabla, registro_id, campo, valor_antes, valor_despues, empleado_id)
    VALUES ('recibo', NEW.id, 'status', OLD.status, NEW.status, @app_empleado_id);
  END IF;
END$$
DROP TRIGGER IF EXISTS `trg_recibo_delete`$$
CREATE TRIGGER `trg_recibo_delete` AFTER DELETE ON `recibo`
FOR EACH ROW
  INSERT INTO control (tabla, registro_id, accion, empleado_id)
  VALUES ('recibo', OLD.id, 'DELETE', @app_empleado_id)$$

DELIMITER ;
