-- ============================================================
-- Migración: módulo Estética (grooming) y rol Estilista
-- Aplicar con: node scripts/run-migration.js src/db/migrations/2026-11-29_create_estetica.sql
--
-- Cada fila es una visita de estética: el animal entra, se le hacen
-- uno o más servicios (baño, corte, uñas…) y se entrega al tutor.
-- Estados y transiciones (los valida la entidad de dominio Estetica):
--   recibido   → en_proceso | cancelado
--   en_proceso → listo | cancelado
--   listo      → entregado | en_proceso (se regresó a retocar)
--   entregado  → (final)          cancelado → recibido (reactivar)
--
-- Idempotente: se puede correr más de una vez sin duplicar nada.
-- ============================================================

CREATE TABLE IF NOT EXISTS estetica (
  id             INT PRIMARY KEY AUTO_INCREMENT,
  clinica_id     INT           NOT NULL,
  paciente_id    INT           NOT NULL,
  cita_id        INT           NULL COMMENT 'Cita de tipo estetica de la que viene (opcional)',
  empleado_id    INT           NULL COMMENT 'Estilista que atiende',
  fecha          DATE          NOT NULL,
  hora_ingreso   TIME          NULL,
  servicios      TEXT          NOT NULL COMMENT 'JSON: lista de claves de servicio',
  indicaciones   TEXT          NULL COMMENT 'Lo que pidió el tutor: estilo de corte, largo, perfume…',
  comportamiento VARCHAR(20)   NULL COMMENT 'tranquilo | nervioso | agresivo',
  hallazgos      TEXT          NULL COMMENT 'Lo que el veterinario debe revisar: pulgas, heridas, otitis…',
  notas          TEXT          NULL,
  precio         DECIMAL(10,2) NULL,
  estado         VARCHAR(20)   NOT NULL DEFAULT 'recibido',
  created_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  KEY idx_estetica_clinica_fecha (clinica_id, fecha),
  KEY idx_estetica_paciente      (paciente_id),

  CONSTRAINT fk_estetica_clinica  FOREIGN KEY (clinica_id)  REFERENCES clinicas  (id) ON DELETE CASCADE,
  CONSTRAINT fk_estetica_paciente FOREIGN KEY (paciente_id) REFERENCES paciente  (id) ON DELETE CASCADE,
  CONSTRAINT fk_estetica_cita     FOREIGN KEY (cita_id)     REFERENCES cita      (id) ON DELETE SET NULL,
  CONSTRAINT fk_estetica_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Rol Estilista en cada clínica que aún no lo tenga (las clínicas nuevas
-- lo reciben al registrarse: domain/Clinica.js → ROLES_DEFAULT).
INSERT INTO roles (clinica_id, nombre, descripcion)
SELECT c.id, 'Estilista', 'Estética y grooming: baño, corte y entrega al tutor'
FROM clinicas c
WHERE NOT EXISTS (
  SELECT 1 FROM roles r WHERE r.clinica_id = c.id AND r.nombre = 'Estilista'
);
