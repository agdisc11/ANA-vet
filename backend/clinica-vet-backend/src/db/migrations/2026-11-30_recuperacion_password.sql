-- ============================================================
-- Migración: recuperación de contraseña por correo
-- Se aplica sola en cada despliegue (scripts/preparar-db.js).
--
-- Cada fila es un enlace de "olvidé mi contraseña". Solo se guarda el
-- HASH (SHA-256) del token: quien lea la base no puede usar los
-- enlaces. Caducan a los 30 minutos y sirven una sola vez.
--
-- tipo = 'clinica' (cuenta del dueño) | 'empleado'
-- Idempotente.
-- ============================================================

CREATE TABLE IF NOT EXISTS recuperacion_password (
  id          INT PRIMARY KEY AUTO_INCREMENT,
  tipo        VARCHAR(10)  NOT NULL COMMENT 'clinica | empleado',
  usuario_id  INT          NOT NULL COMMENT 'clinicas.id o empleados.id según tipo',
  clinica_id  INT          NOT NULL,
  token_hash  CHAR(64)     NOT NULL,
  expira_en   DATETIME     NOT NULL,
  usado_en    DATETIME     NULL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_recuperacion_token (token_hash),
  KEY idx_recuperacion_usuario (tipo, usuario_id),
  CONSTRAINT fk_recuperacion_clinica FOREIGN KEY (clinica_id) REFERENCES clinicas (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
