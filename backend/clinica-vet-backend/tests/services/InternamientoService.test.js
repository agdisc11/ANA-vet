const InternamientoService = require('../../src/services/InternamientoService');
const ExpedienteService = require('../../src/services/ExpedienteService');
const EpisodioClinico = require('../../src/domain/EpisodioClinico');
const { NotFoundError, ValidationError } = require('../../src/errors/ApiError');

const CLINICA = 42;
const { ESTADOS } = EpisodioClinico;

/** Repositorio falso con una sola fila; `obtener` filtra por clínica. */
const repoConEpisodio = (estado, { deLaClinica = true } = {}) => ({
  obtener: jest.fn(async () => (deLaClinica ? { id: 5, estado, expediente_id: 3, paciente_id: 8 } : null)),
  cambiarEstado: jest.fn(async () => 1),
  listarPorClinica: jest.fn(async () => []),
  contarPorEstado: jest.fn(async () => ({})),
});

describe('InternamientoService — cambio de estado', () => {
  test('aplica una transición válida y la persiste', async () => {
    const repo = repoConEpisodio(ESTADOS.EN_PROCESO);
    const service = new InternamientoService({ internamientoRepository: repo });

    await expect(
      service.cambiarEstado('hospitalizacion', 5, CLINICA, ESTADOS.RECUPERACION)
    ).resolves.toEqual({ id: 5, tipo: 'hospitalizacion', estado: ESTADOS.RECUPERACION });

    expect(repo.cambiarEstado).toHaveBeenCalledWith('hospitalizacion', 5, CLINICA, ESTADOS.RECUPERACION);
  });

  test('rechaza una transición inválida SIN tocar la base', async () => {
    const repo = repoConEpisodio(ESTADOS.PROGRAMADO);
    const service = new InternamientoService({ internamientoRepository: repo });

    await expect(
      service.cambiarEstado('cirugia', 5, CLINICA, ESTADOS.ALTA)
    ).rejects.toBeInstanceOf(ValidationError);

    expect(repo.cambiarEstado).not.toHaveBeenCalled();
  });

  test('rechaza episodios de otra clínica con 404', async () => {
    const repo = repoConEpisodio(ESTADOS.EN_PROCESO, { deLaClinica: false });
    const service = new InternamientoService({ internamientoRepository: repo });

    await expect(
      service.cambiarEstado('hospitalizacion', 5, CLINICA, ESTADOS.ALTA)
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(repo.cambiarEstado).not.toHaveBeenCalled();
  });

  // El tipo viaja en la URL y acaba siendo un nombre de tabla:
  // debe morir en el dominio, antes de que el repositorio lo interpole.
  test('rechaza un tipo fuera de la lista blanca antes de consultar', async () => {
    const repo = repoConEpisodio(ESTADOS.EN_PROCESO);
    const service = new InternamientoService({ internamientoRepository: repo });

    await expect(
      service.cambiarEstado('empleados', 5, CLINICA, ESTADOS.ALTA)
    ).rejects.toBeInstanceOf(ValidationError);

    expect(repo.obtener).not.toHaveBeenCalled();
  });
});

describe('InternamientoService — tablero', () => {
  test('pasa el filtro de estado al repositorio', async () => {
    const repo = repoConEpisodio(ESTADOS.EN_PROCESO);
    const service = new InternamientoService({ internamientoRepository: repo });

    await service.listar(CLINICA, { estado: ESTADOS.RECUPERACION });
    expect(repo.listarPorClinica).toHaveBeenCalledWith(CLINICA, { estado: ESTADOS.RECUPERACION });
  });

  test('un estado desconocido se ignora en vez de vaciar el tablero', async () => {
    const repo = repoConEpisodio(ESTADOS.EN_PROCESO);
    const service = new InternamientoService({ internamientoRepository: repo });

    await service.listar(CLINICA, { estado: 'inventado' });
    expect(repo.listarPorClinica).toHaveBeenCalledWith(CLINICA, { estado: null });
  });
});

describe('ExpedienteService.abrirOReutilizar — atender sin vuelta rueda', () => {
  test('reutiliza el expediente más reciente sin crear uno nuevo', async () => {
    const abrirHoy = jest.fn();
    const service = new ExpedienteService({
      expedienteRepository: {
        abrirHoy,
        // listarPorPaciente ordena por fecha_apertura DESC
        listarPorPaciente: jest.fn(async () => [{ id: 11 }, { id: 4 }]),
      },
      pacienteRepository: { existeEnClinica: jest.fn(async () => true) },
    });

    await expect(service.abrirOReutilizar(8, CLINICA)).resolves.toEqual({ id: 11, creado: false });
    expect(abrirHoy).not.toHaveBeenCalled();
  });

  test('abre uno nuevo cuando el paciente no tiene expedientes', async () => {
    const abrirHoy = jest.fn(async () => 21);
    const service = new ExpedienteService({
      expedienteRepository: { abrirHoy, listarPorPaciente: jest.fn(async () => []) },
      pacienteRepository: { existeEnClinica: jest.fn(async () => true) },
    });

    await expect(service.abrirOReutilizar(8, CLINICA)).resolves.toEqual({ id: 21, creado: true });
    expect(abrirHoy).toHaveBeenCalledWith(CLINICA, 8);
  });
});
