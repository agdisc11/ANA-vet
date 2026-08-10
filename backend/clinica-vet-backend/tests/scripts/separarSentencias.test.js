const fs = require('fs');
const path = require('path');
const { separarSentencias } = require('../../scripts/run-migration');

/**
 * El separador de sentencias del runner de migraciones.
 *
 * Importa porque un `;` solo termina una sentencia cuando está "al aire":
 * dentro de una cadena, de un identificador con backticks o del cuerpo
 * `BEGIN … END` de un trigger es texto normal. Cortar mal ahí produce
 * migraciones a medias, que es la peor clase de fallo en una base.
 */

describe('separarSentencias — casos básicos', () => {
  test('separa sentencias simples', () => {
    expect(separarSentencias('SELECT 1; SELECT 2;')).toEqual(['SELECT 1', 'SELECT 2']);
  });

  test('no exige punto y coma final', () => {
    expect(separarSentencias('SELECT 1')).toEqual(['SELECT 1']);
  });

  test('ignora sentencias vacías y espacios sobrantes', () => {
    expect(separarSentencias(';;  SELECT 1 ;;  ')).toEqual(['SELECT 1']);
  });
});

describe('separarSentencias — el punto y coma que NO separa', () => {
  test('dentro de una cadena', () => {
    const sql = "INSERT INTO t VALUES ('hola; adiós'); SELECT 1;";
    const s = separarSentencias(sql);
    expect(s).toHaveLength(2);
    expect(s[0]).toContain("'hola; adiós'");
  });

  test('dentro de un identificador con backticks', () => {
    const s = separarSentencias('SELECT `raro;nombre` FROM t; SELECT 2;');
    expect(s).toHaveLength(2);
    expect(s[0]).toContain('`raro;nombre`');
  });

  test('dentro de un comentario de línea', () => {
    const s = separarSentencias('SELECT 1 -- comentario; con punto y coma\n; SELECT 2;');
    expect(s).toHaveLength(2);
  });

  test('dentro de un comentario de bloque', () => {
    const s = separarSentencias('SELECT 1 /* nota; con ; puntos */ ; SELECT 2;');
    expect(s).toHaveLength(2);
  });

  test('comilla escapada con barra no cierra la cadena', () => {
    const s = separarSentencias("INSERT INTO t VALUES ('a\\'; b'); SELECT 2;");
    expect(s).toHaveLength(2);
  });

  test('comilla duplicada no cierra la cadena', () => {
    const s = separarSentencias("INSERT INTO t VALUES ('a''; b'); SELECT 2;");
    expect(s).toHaveLength(2);
  });
});

describe('separarSentencias — DELIMITER', () => {
  test('respeta el cuerpo de un trigger con BEGIN … END', () => {
    const sql = `
DELIMITER $$
CREATE TRIGGER t AFTER INSERT ON x
FOR EACH ROW
BEGIN
  INSERT INTO a VALUES (1);
  INSERT INTO b VALUES (2);
END$$
DELIMITER ;
SELECT 1;`;
    const s = separarSentencias(sql);
    expect(s).toHaveLength(2);
    expect(s[0]).toContain('CREATE TRIGGER');
    expect(s[0]).toContain('INSERT INTO a');
    expect(s[0]).toContain('INSERT INTO b');
    expect(s[0].trim().endsWith('END')).toBe(true);
    expect(s[1]).toBe('SELECT 1');
  });

  test('la palabra delimiter dentro de una cadena no cambia el delimitador', () => {
    const s = separarSentencias("SELECT 'delimiter $$'; SELECT 2;");
    expect(s).toHaveLength(2);
  });
});

describe('Migraciones reales del proyecto', () => {
  const dir = path.join(__dirname, '../../src/db/migrations');
  const archivos = fs.readdirSync(dir).filter((f) => f.endsWith('.sql'));

  test('hay migraciones que revisar', () => {
    expect(archivos.length).toBeGreaterThan(0);
  });

  test.each(archivos)('%s se separa sin dejar sentencias vacías', (archivo) => {
    const sql = fs.readFileSync(path.join(dir, archivo), 'utf8');
    const s = separarSentencias(sql);
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((x) => x.trim().length > 0)).toBe(true);
  });

  test('la migración de auditoría produce triggers completos', () => {
    const archivo = archivos.find((f) => f.includes('auditoria'));
    expect(archivo).toBeDefined();

    const sql = fs.readFileSync(path.join(dir, archivo), 'utf8');
    const s = separarSentencias(sql);
    const creates = s.filter((x) => /^CREATE TRIGGER/i.test(x));

    // Un trigger por acción (INSERT/UPDATE/DELETE) en cada tabla auditada
    expect(creates.length).toBeGreaterThanOrEqual(21);

    // Todo cuerpo que abre BEGIN debe cerrar con END: si el separador
    // cortara en un ';' interno, esto fallaría.
    for (const trigger of creates.filter((x) => /\bBEGIN\b/i.test(x))) {
      expect(trigger.trim()).toMatch(/END$/i);
    }

    // Y cada DROP debe tener su CREATE correspondiente (idempotencia)
    const drops = s.filter((x) => /^DROP TRIGGER/i.test(x));
    expect(drops.length).toBe(creates.length);
  });
});
