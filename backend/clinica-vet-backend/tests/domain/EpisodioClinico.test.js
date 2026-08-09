const EpisodioClinico = require('../../src/domain/EpisodioClinico');
const { ValidationError } = require('../../src/errors/ApiError');

const { ESTADOS, TIPOS } = EpisodioClinico;

const episodio = (estado, tipo = TIPOS.HOSPITALIZACION) =>
  EpisodioClinico.desdeFila({ id: 1, tipo, estado });

describe('EpisodioClinico — reconstrucción desde la base', () => {
  test('conserva un estado válido', () => {
    expect(episodio(ESTADOS.RECUPERACION).estado).toBe('recuperacion');
  });

  test('las filas anteriores a la migración (estado NULL) caen en en_proceso', () => {
    expect(episodio(null).estado).toBe(ESTADOS.EN_PROCESO);
    expect(episodio('').estado).toBe(ESTADOS.EN_PROCESO);
    expect(episodio('cualquier_cosa').estado).toBe(ESTADOS.EN_PROCESO);
  });
});

describe('EpisodioClinico — máquina de estados', () => {
  test('programado avanza a en proceso', () => {
    expect(episodio(ESTADOS.PROGRAMADO).transicionarA(ESTADOS.EN_PROCESO).estado)
      .toBe(ESTADOS.EN_PROCESO);
  });

  test('en proceso puede pasar a recuperación o directo al alta', () => {
    expect(episodio(ESTADOS.EN_PROCESO).transicionarA(ESTADOS.RECUPERACION).estado)
      .toBe(ESTADOS.RECUPERACION);
    expect(episodio(ESTADOS.EN_PROCESO).transicionarA(ESTADOS.ALTA).estado)
      .toBe(ESTADOS.ALTA);
  });

  test('una recaída regresa de recuperación a en proceso', () => {
    expect(episodio(ESTADOS.RECUPERACION).transicionarA(ESTADOS.EN_PROCESO).estado)
      .toBe(ESTADOS.EN_PROCESO);
  });

  test('programado NO puede saltarse el proceso e irse al alta', () => {
    expect(() => episodio(ESTADOS.PROGRAMADO).transicionarA(ESTADOS.ALTA))
      .toThrow(ValidationError);
  });

  test('el alta es final', () => {
    const alta = episodio(ESTADOS.ALTA);
    expect(alta.esFinal()).toBe(true);
    expect(alta.transicionesDisponibles()).toEqual([]);
    expect(() => alta.transicionarA(ESTADOS.EN_PROCESO)).toThrow(ValidationError);
  });

  test('un cancelado se reactiva volviendo a programado', () => {
    expect(episodio(ESTADOS.CANCELADO).transicionarA(ESTADOS.PROGRAMADO).estado)
      .toBe(ESTADOS.PROGRAMADO);
  });

  test('rechaza estados que no existen', () => {
    expect(() => episodio(ESTADOS.EN_PROCESO).transicionarA('curado'))
      .toThrow(ValidationError);
  });

  test('transicionar no muta el episodio original (inmutabilidad)', () => {
    const original = episodio(ESTADOS.EN_PROCESO);
    original.transicionarA(ESTADOS.ALTA);
    expect(original.estado).toBe(ESTADOS.EN_PROCESO);
  });
});

describe('EpisodioClinico — animales bajo cuidado', () => {
  test.each([
    [ESTADOS.PROGRAMADO, true],
    [ESTADOS.EN_PROCESO, true],
    [ESTADOS.RECUPERACION, true],
    [ESTADOS.ALTA, false],
    [ESTADOS.CANCELADO, false],
  ])('%s → activo: %s', (estado, esperado) => {
    expect(episodio(estado).estaActivo()).toBe(esperado);
  });
});

describe('EpisodioClinico — lista blanca de tipos', () => {
  test('acepta los dos tipos conocidos', () => {
    expect(EpisodioClinico.validarTipo('hospitalizacion')).toBe('hospitalizacion');
    expect(EpisodioClinico.validarTipo('cirugia')).toBe('cirugia');
  });

  // El tipo llega en la URL y decide el nombre de tabla del SQL:
  // cualquier otra cosa debe morir antes de tocar la base.
  test.each(['empleados', 'clinicas; DROP TABLE paciente', '', null, undefined])(
    'rechaza el tipo %p',
    (tipo) => {
      expect(() => EpisodioClinico.validarTipo(tipo)).toThrow(ValidationError);
    }
  );
});
