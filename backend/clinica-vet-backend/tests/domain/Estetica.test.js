const Estetica = require('../../src/domain/Estetica');
const { ValidationError } = require('../../src/errors/ApiError');

const dto = {
  paciente_id: 1,
  fecha: '2026-11-29',
  hora_ingreso: '10:00',
  servicios: ['bano', 'unas'],
};

describe('Estetica.crear', () => {
  test('nace en estado recibido y quita servicios repetidos', () => {
    const v = Estetica.crear({ ...dto, servicios: ['bano', 'bano', 'unas'] });
    expect(v.estado).toBe('recibido');
    expect(v.servicios).toEqual(['bano', 'unas']);
  });

  test('exige al menos un servicio', () => {
    expect(() => Estetica.crear({ ...dto, servicios: [] })).toThrow(ValidationError);
  });

  test('rechaza servicios fuera del catálogo', () => {
    expect(() => Estetica.crear({ ...dto, servicios: ['bano', 'masaje'] })).toThrow(/masaje/);
  });

  test('rechaza fecha inválida y comportamiento desconocido', () => {
    expect(() => Estetica.crear({ ...dto, fecha: '29/11/2026' })).toThrow(ValidationError);
    expect(() => Estetica.crear({ ...dto, comportamiento: 'feliz' })).toThrow(ValidationError);
  });

  test('rechaza precio negativo', () => {
    expect(() => Estetica.crear({ ...dto, precio: -1 })).toThrow(ValidationError);
  });

  test('persiste los servicios como JSON', () => {
    expect(Estetica.crear(dto).aDatosPersistencia().servicios).toBe('["bano","unas"]');
  });
});

describe('Estetica: ciclo de vida', () => {
  const desde = (estado) => Estetica.desdeFila({ ...dto, servicios: '["bano"]', estado });

  test('recibido → en_proceso → listo → entregado', () => {
    const entregado = desde('recibido').transicionarA('en_proceso').transicionarA('listo').transicionarA('entregado');
    expect(entregado.estado).toBe('entregado');
    expect(entregado.esFinal()).toBe(true);
  });

  test('no se puede entregar algo que no se empezó', () => {
    expect(() => desde('recibido').transicionarA('entregado')).toThrow(/Transición inválida/);
  });

  test('un retoque regresa de listo a en_proceso', () => {
    expect(desde('listo').transicionarA('en_proceso').estado).toBe('en_proceso');
  });

  test('una cancelada se puede reactivar', () => {
    expect(desde('cancelado').transicionarA('recibido').estado).toBe('recibido');
  });

  test('solo se edita mientras el animal sigue en la clínica', () => {
    expect(desde('listo').puedeEditarse()).toBe(true);
    expect(desde('entregado').puedeEditarse()).toBe(false);
  });

  test('requiere revisión solo si hay hallazgos escritos', () => {
    expect(Estetica.desdeFila({ ...dto, servicios: '[]', hallazgos: '  ' }).requiereRevision).toBe(false);
    expect(Estetica.desdeFila({ ...dto, servicios: '[]', hallazgos: 'Pulgas' }).requiereRevision).toBe(true);
  });

  test('lee servicios dañados como lista vacía', () => {
    expect(Estetica.leerServicios('no-es-json')).toEqual([]);
  });
});
