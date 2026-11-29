const EsteticaService = require('../../src/services/EsteticaService');
const { NotFoundError, ValidationError } = require('../../src/errors/ApiError');

const CLINICA = 42;

const fila = {
  id: 3,
  paciente_id: 1,
  paciente_nombre: 'Firulais',
  tutor_nombre: 'Carlos Mendoza',
  tutor_whatsapp: '5512345678',
  tutor_telefono: null,
  fecha: '2026-11-29',
  servicios: '["bano","unas"]',
  hallazgos: null,
  precio: '350.00',
  estado: 'recibido',
};

function crearFakes({ pacienteExiste = true, empleadoExiste = true, citaExiste = true, visita = fila } = {}) {
  const esteticaRepository = {
    listar: jest.fn(async () => [visita]),
    obtenerPorId: jest.fn(async () => visita),
    insert: jest.fn(async () => 77),
    updateById: jest.fn(async () => 1),
  };
  const pacienteRepository = { existeEnClinica: jest.fn(async () => pacienteExiste) };
  const empleadoRepository = { existeEnClinica: jest.fn(async () => empleadoExiste) };
  const citaRepository = { existeEnClinica: jest.fn(async () => citaExiste) };
  const service = new EsteticaService({ esteticaRepository, pacienteRepository, empleadoRepository, citaRepository });
  return { service, esteticaRepository, pacienteRepository, empleadoRepository, citaRepository };
}

const dto = { paciente_id: 1, empleado_id: 9, cita_id: null, fecha: '2026-11-29', servicios: ['bano', 'corte'] };

describe('EsteticaService.registrar', () => {
  test('registra el ingreso en estado recibido con servicios en JSON', async () => {
    const { service, esteticaRepository } = crearFakes();
    expect(await service.registrar(dto, CLINICA)).toBe(77);
    const [clinicaId, datos] = esteticaRepository.insert.mock.calls[0];
    expect(clinicaId).toBe(CLINICA);
    expect(datos.estado).toBe('recibido');
    expect(datos.servicios).toBe('["bano","corte"]');
  });

  test('rechaza paciente de otra clínica', async () => {
    const { service, esteticaRepository } = crearFakes({ pacienteExiste: false });
    await expect(service.registrar(dto, CLINICA)).rejects.toThrow(ValidationError);
    expect(esteticaRepository.insert).not.toHaveBeenCalled();
  });

  test('rechaza estilista o cita de otra clínica', async () => {
    await expect(crearFakes({ empleadoExiste: false }).service.registrar(dto, CLINICA)).rejects.toThrow(/estilista/);
    await expect(crearFakes({ citaExiste: false }).service.registrar({ ...dto, cita_id: 5 }, CLINICA)).rejects.toThrow(/cita/);
  });
});

describe('EsteticaService.cambiarEstado', () => {
  test('avanza de recibido a en_proceso', async () => {
    const { service, esteticaRepository } = crearFakes();
    expect(await service.cambiarEstado(3, 'en_proceso', CLINICA)).toBe('en_proceso');
    expect(esteticaRepository.updateById).toHaveBeenCalledWith(3, CLINICA, { estado: 'en_proceso' });
  });

  test('rechaza saltos inválidos', async () => {
    const { service } = crearFakes();
    await expect(service.cambiarEstado(3, 'entregado', CLINICA)).rejects.toThrow(/Transición inválida/);
  });

  test('404 si la visita no es de la clínica', async () => {
    const { service } = crearFakes({ visita: null });
    await expect(service.cambiarEstado(3, 'en_proceso', CLINICA)).rejects.toThrow(NotFoundError);
  });
});

describe('EsteticaService.actualizar', () => {
  test('no edita una visita ya entregada', async () => {
    const { service } = crearFakes({ visita: { ...fila, estado: 'entregado' } });
    await expect(service.actualizar(3, dto, CLINICA)).rejects.toThrow(/entregado/);
  });

  test('conserva el estado actual al editar', async () => {
    const { service, esteticaRepository } = crearFakes({ visita: { ...fila, estado: 'en_proceso' } });
    await service.actualizar(3, { ...dto, hallazgos: 'Otitis leve' }, CLINICA);
    const [, , datos] = esteticaRepository.updateById.mock.calls[0];
    expect(datos.estado).toBe('en_proceso');
    expect(datos.hallazgos).toBe('Otitis leve');
  });
});

describe('EsteticaService.presentar', () => {
  test('arma nombres de servicios, precio numérico y enlace de WhatsApp', () => {
    const v = EsteticaService.presentar(fila);
    expect(v.servicios).toEqual(['bano', 'unas']);
    expect(v.servicios_nombres).toEqual(['Baño', 'Corte de uñas']);
    expect(v.precio).toBe(350);
    expect(v.requiere_revision).toBe(false);
    expect(v.enlace_whatsapp).toMatch(/^https:\/\/wa\.me\/525512345678\?text=/);
    expect(decodeURIComponent(v.enlace_whatsapp)).toContain('Firulais ya está listo');
  });

  test('sin teléfono no hay enlace; con hallazgos pide revisión', () => {
    const v = EsteticaService.presentar({ ...fila, tutor_whatsapp: null, hallazgos: 'Pulgas' });
    expect(v.enlace_whatsapp).toBeNull();
    expect(v.requiere_revision).toBe(true);
  });
});
