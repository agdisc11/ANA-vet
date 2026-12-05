-- ============================================================
-- Migración: código de tutor corto y fácil de recordar
-- Se aplica sola en cada despliegue (scripts/preparar-db.js).
--
-- Antes:  TUT-1796346816877-6606
-- Ahora:  MS-1  (inicial del nombre + inicial del primer apellido,
--               y un número consecutivo por clínica que nunca se repite)
--
-- `clinicas.tutor_consecutivo` guarda el último número usado; al crear
-- un tutor se incrementa de forma atómica (TutorRepository.siguienteNumero).
-- Los tutores existentes se renumeran 1, 2, 3… en orden de alta.
-- Idempotente: volver a correrla da los mismos códigos.
-- ============================================================

SET @sql = (SELECT IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clinicas' AND COLUMN_NAME = 'tutor_consecutivo') = 0,
  "ALTER TABLE clinicas ADD COLUMN tutor_consecutivo INT NOT NULL DEFAULT 0 COMMENT 'Último número usado en el código de tutor'",
  'SELECT 1'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Paso 1: códigos temporales únicos, para no chocar con el índice
-- UNIQUE (clinica_id, codigo) mientras se asignan los nuevos.
UPDATE tutor SET codigo = CONCAT('tmp-', id) WHERE clinica_id IS NOT NULL;

-- Paso 2: iniciales sin acentos + número en orden de alta.
UPDATE tutor t
JOIN (
  SELECT id,
         ROW_NUMBER() OVER (PARTITION BY clinica_id ORDER BY id) AS n,
         UPPER(LEFT(TRIM(nombre), 1))    AS a,
         UPPER(LEFT(TRIM(apellidos), 1)) AS b
  FROM tutor WHERE clinica_id IS NOT NULL
) x ON x.id = t.id
SET t.codigo = CONCAT(
  IF(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(x.a,'Á','A'),'É','E'),'Í','I'),'Ó','O'),'Ú','U'),'Ñ','N'),'Ü','U') REGEXP '^[A-Z]$',
     REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(x.a,'Á','A'),'É','E'),'Í','I'),'Ó','O'),'Ú','U'),'Ñ','N'),'Ü','U'), 'X'),
  IF(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(x.b,'Á','A'),'É','E'),'Í','I'),'Ó','O'),'Ú','U'),'Ñ','N'),'Ü','U') REGEXP '^[A-Z]$',
     REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(x.b,'Á','A'),'É','E'),'Í','I'),'Ó','O'),'Ú','U'),'Ñ','N'),'Ü','U'), 'X'),
  '-', x.n);

-- Paso 3: el contador de cada clínica arranca donde quedó.
UPDATE clinicas c
SET c.tutor_consecutivo = (SELECT COUNT(*) FROM tutor t WHERE t.clinica_id = c.id);
