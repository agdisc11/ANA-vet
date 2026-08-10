-- ============================================================
-- Migración: vistas y rutinas almacenadas
--
--   node scripts/run-migration.js src/db/migrations/2026-08-09_vistas_y_rutinas.sql
--
-- ── SEGURIDAD: por qué todo lleva SQL SECURITY INVOKER ──────
-- MySQL crea vistas y rutinas con `SQL SECURITY DEFINER` POR DEFECTO.
-- Eso significa que se ejecutan con los privilegios de QUIEN LAS CREÓ,
-- no de quien las llama. Es un vector clásico de escalada: una vista
-- creada por una cuenta potente deja leer, a través de ella, tablas que
-- el llamante no podría tocar directamente.
--
-- Aquí todo va con INVOKER: quien consulta necesita sus propios permisos
-- sobre las tablas de base. Como `anavet` ya los tiene, no se pierde
-- nada, y el día que exista una cuenta de solo lectura no podrá usar
-- estas vistas para saltarse sus límites.
--
-- ── SEGURIDAD: aislamiento multi-tenant ─────────────────────
-- NINGUNA vista filtra por clínica: todas EXPONEN `clinica_id` para que
-- el llamante filtre. Es deliberado. Una vista no puede saber qué
-- clínica está pidiendo los datos —no existe "el tenant actual" en SQL—
-- así que si escondiera el filtro, quien la consultara sin WHERE vería
-- TODAS las clínicas creyéndose protegido. Mejor que el filtro siga
-- siendo visible y obligatorio en el repositorio, donde ya está probado.
--
-- Las rutinas sí reciben `p_clinica_id` y VERIFICAN pertenencia antes de
-- escribir: una rutina que aceptara solo el id del registro sería una
-- puerta trasera para tocar datos de otra clínica.
--
-- Idempotente: CREATE OR REPLACE / DROP IF EXISTS.
-- ============================================================

-- ============================================================
-- VISTAS
-- ============================================================

-- ── v_internamiento ─────────────────────────────────────────
-- Hospitalización y cirugía como un solo episodio. Esta consulta vivía
-- embebida en InternamientoRepository; como vista queda en un solo sitio,
-- se puede analizar con EXPLAIN por separado y consultar desde Workbench
-- para revisar datos sin levantar la aplicación.
CREATE OR REPLACE
  SQL SECURITY INVOKER
  VIEW `v_internamiento` AS
SELECT 'hospitalizacion'                                     AS tipo,
       h.id                                                  AS id,
       h.expediente_id                                       AS expediente_id,
       e.clinica_id                                          AS clinica_id,
       e.paciente_id                                         AS paciente_id,
       p.nombre                                              AS paciente_nombre,
       p.especie                                             AS paciente_especie,
       t.nombre                                              AS tutor_nombre,
       t.apellidos                                           AS tutor_apellidos,
       COALESCE(NULLIF(h.tipo_alta, ''), 'Hospitalización')  AS titulo,
       h.estado                                              AS estado,
       h.fecha_ingreso                                       AS fecha_inicio,
       h.fecha_alta                                          AS fecha_alta
  FROM hospitalizacion h
  JOIN expediente e ON h.expediente_id = e.id
  JOIN paciente   p ON e.paciente_id   = p.id
  JOIN tutor      t ON p.tutor_id      = t.id
UNION ALL
SELECT 'cirugia'                                             AS tipo,
       c.id,
       c.expediente_id,
       e.clinica_id,
       e.paciente_id,
       p.nombre,
       p.especie,
       t.nombre,
       t.apellidos,
       COALESCE(NULLIF(c.procedimiento, ''), 'Cirugía'),
       c.estado,
       c.fecha,
       c.fecha_alta
  FROM cirugia c
  JOIN expediente e ON c.expediente_id = e.id
  JOIN paciente   p ON e.paciente_id   = p.id
  JOIN tutor      t ON p.tutor_id      = t.id;

-- Los empleados asignados van aparte y NO dentro de v_internamiento: un
-- GROUP_CONCAT sobre el UNION obliga a materializar y agrupar todo el
-- conjunto antes de poder filtrar por clínica. Como vista suelta, el
-- repositorio la une solo a las filas que ya seleccionó.
CREATE OR REPLACE
  SQL SECURITY INVOKER
  VIEW `v_internamiento_personal` AS
SELECT 'hospitalizacion' AS tipo,
       he.hospitalizacion_id AS id,
       GROUP_CONCAT(DISTINCT CONCAT(emp.nombre, ' ', emp.apellidos)
                    ORDER BY emp.nombre SEPARATOR ', ') AS empleados_nombres
  FROM hospitalizacion_empleados he
  JOIN empleados emp ON he.empleado_id = emp.id
 GROUP BY he.hospitalizacion_id
UNION ALL
SELECT 'cirugia',
       ce.cirugia_id,
       GROUP_CONCAT(DISTINCT CONCAT(emp.nombre, ' ', emp.apellidos)
                    ORDER BY emp.nombre SEPARATOR ', ')
  FROM cirugia_empleados ce
  JOIN empleados emp ON ce.empleado_id = emp.id
 GROUP BY ce.cirugia_id;

-- ── v_auditoria ─────────────────────────────────────────────
-- La bitácora en lenguaje humano: resuelve el id del empleado a su
-- nombre. LEFT JOIN a propósito — un empleado dado de baja no debe hacer
-- desaparecer su rastro (por eso `control` tampoco tiene FK a empleados).
CREATE OR REPLACE
  SQL SECURITY INVOKER
  VIEW `v_auditoria` AS
SELECT c.id,
       c.fecha,
       c.tabla,
       c.registro_id,
       c.accion,
       c.empleado_id,
       COALESCE(CONCAT(emp.nombre, ' ', emp.apellidos), 'Sin empleado identificado') AS autor,
       emp.clinica_id AS clinica_id
  FROM control c
  LEFT JOIN empleados emp ON c.empleado_id = emp.id;

-- ── v_agenda ────────────────────────────────────────────────
-- Cita con paciente, tutor y veterinario ya resueltos. Incluye la hora
-- de término calculada, que la aplicación repetía en varios sitios.
CREATE OR REPLACE
  SQL SECURITY INVOKER
  VIEW `v_agenda` AS
SELECT ci.id,
       ci.clinica_id,
       ci.fecha,
       ci.hora_inicio,
       ADDTIME(ci.hora_inicio, SEC_TO_TIME(ci.duracion_min * 60)) AS hora_fin,
       ci.duracion_min,
       ci.tipo,
       ci.estado,
       ci.motivo,
       ci.paciente_id,
       p.nombre  AS paciente_nombre,
       p.especie AS paciente_especie,
       t.id      AS tutor_id,
       CONCAT(t.nombre, ' ', t.apellidos) AS tutor_nombre,
       t.telefono AS tutor_telefono,
       t.whatsapp AS tutor_whatsapp,
       ci.empleado_id,
       CONCAT(emp.nombre, ' ', emp.apellidos) AS empleado_nombre
  FROM cita ci
  JOIN paciente p        ON ci.paciente_id = p.id
  LEFT JOIN tutor t      ON p.tutor_id     = t.id
  LEFT JOIN empleados emp ON ci.empleado_id = emp.id;

-- ============================================================
-- FUNCIONES
-- ============================================================

-- ── fn_edad_meses ───────────────────────────────────────────
-- La edad se calculaba en el frontend, en el generador de PDFs y en las
-- calculadoras clínicas, cada uno a su manera. Aquí hay una sola
-- definición, y las consultas pueden ordenar y filtrar por edad sin
-- traerse las fechas a la aplicación.
--
-- DETERMINISTIC sería MENTIRA: depende de CURDATE(), así que el mismo
-- argumento da distinto resultado mañana. Declararla determinista
-- permitiría a MySQL cachear el resultado y devolver edades obsoletas.
DROP FUNCTION IF EXISTS `fn_edad_meses`;
CREATE FUNCTION `fn_edad_meses`(p_fecha_nacimiento DATE)
RETURNS INT
NOT DETERMINISTIC
READS SQL DATA
SQL SECURITY INVOKER
RETURN CASE
         WHEN p_fecha_nacimiento IS NULL THEN NULL
         WHEN p_fecha_nacimiento > CURDATE() THEN 0
         ELSE TIMESTAMPDIFF(MONTH, p_fecha_nacimiento, CURDATE())
       END;

-- ============================================================
-- PROCEDIMIENTOS
--
-- Criterio de qué SÍ va aquí: trabajo de conjunto que vive pegado a los
-- datos y que hacerlo desde la aplicación costaría varios viajes.
--
-- Qué NO va aquí: reglas de negocio. La máquina de estados del
-- internamiento y la de las citas viven en src/domain/ y ahí se quedan.
-- Duplicarlas en la base daría dos verdades que se desincronizan, y son
-- mucho más difíciles de probar que una clase de JavaScript.
-- ============================================================

DELIMITER $$

-- ── sp_recalcular_total_recibo ──────────────────────────────
-- Suma los renglones y actualiza el total del recibo en una sola
-- operación, dentro de la base.
--
-- SEGURIDAD: recibe la clínica y solo actúa si el recibo le pertenece.
-- Un procedimiento que aceptara únicamente p_recibo_id sería una puerta
-- trasera para modificar recibos de otro inquilino desde cualquier
-- llamada que olvidara comprobarlo.
DROP PROCEDURE IF EXISTS `sp_recalcular_total_recibo`$$
CREATE PROCEDURE `sp_recalcular_total_recibo`(
  IN  p_recibo_id  INT,
  IN  p_clinica_id INT,
  OUT p_total      DECIMAL(10,2)
)
MODIFIES SQL DATA
SQL SECURITY INVOKER
BEGIN
  DECLARE v_pertenece INT DEFAULT 0;

  SELECT COUNT(*) INTO v_pertenece
    FROM recibo
   WHERE id = p_recibo_id AND clinica_id = p_clinica_id;

  IF v_pertenece = 0 THEN
    -- 45000 es el SQLSTATE para excepciones definidas por el usuario
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'El recibo no pertenece a esta clinica';
  END IF;

  -- Los subtotales se recalculan también: si un renglón quedó
  -- desincronizado, sumar subtotales heredaría el error
  UPDATE recibo_item
     SET subtotal = precio_unitario * cantidad
   WHERE recibo_id = p_recibo_id;

  SELECT COALESCE(SUM(subtotal), 0) INTO p_total
    FROM recibo_item
   WHERE recibo_id = p_recibo_id;

  UPDATE recibo
     SET total = p_total
   WHERE id = p_recibo_id AND clinica_id = p_clinica_id;
END$$

-- ── sp_purgar_auditoria ─────────────────────────────────────
-- La bitácora crece sin límite: cada operación del sistema deja una fila
-- en `control`, y cada campo modificado otra en `historial`. Sin una
-- política de retención, en producción acaban pesando más que los datos
-- que auditan.
--
-- Borra por lotes y no de un golpe: un DELETE de millones de filas
-- mantiene bloqueos y llena el log de deshacer, y puede tumbar la base
-- justo en horario de clínica.
DROP PROCEDURE IF EXISTS `sp_purgar_auditoria`$$
CREATE PROCEDURE `sp_purgar_auditoria`(
  IN  p_dias_retencion INT,
  IN  p_lote           INT,
  OUT p_borradas       INT
)
MODIFIES SQL DATA
SQL SECURITY INVOKER
BEGIN
  DECLARE v_afectadas INT DEFAULT 1;
  DECLARE v_corte DATE;

  IF p_dias_retencion IS NULL OR p_dias_retencion < 30 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'La retencion minima de la bitacora es de 30 dias';
  END IF;

  SET v_corte = DATE_SUB(CURDATE(), INTERVAL p_dias_retencion DAY);
  SET p_lote = COALESCE(NULLIF(p_lote, 0), 1000);
  SET p_borradas = 0;

  WHILE v_afectadas > 0 DO
    DELETE FROM historial WHERE fecha < v_corte LIMIT p_lote;
    SET v_afectadas = ROW_COUNT();
    SET p_borradas = p_borradas + v_afectadas;
  END WHILE;

  SET v_afectadas = 1;
  WHILE v_afectadas > 0 DO
    DELETE FROM control WHERE fecha < v_corte LIMIT p_lote;
    SET v_afectadas = ROW_COUNT();
    SET p_borradas = p_borradas + v_afectadas;
  END WHILE;
END$$

DELIMITER ;
