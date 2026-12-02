const EmpleadoService = require('../../src/services/EmpleadoService');
const { NotFoundError, ValidationError, ForbiddenError, ConflictError, PagoRequeridoError } = require('../../src/errors/ApiError');

const CLINICA = 4;

const passwordsFake = {
  hashPassword: jest.fn(async (p) => `hash(${p})`),
  verificarPassword: jest.fn(async (p, h) => h === `hash(${p})`),
  generarPasswordTemporal: jest.fn(() => 'Temp1234!'),
};
const tokensFake = {
  firmarTokenClinica: jest.fn((c) => `token-clinica-${c.id}`),
  firmarTokenEmpleado: jest.fn((e) => `token-empleado-${e.id}`),
};

const empleadoFila = {
  id: 10,
  clinica_id: CLINICA,
  rol_id: 800,
  rol_nombre: 'Veterinario',
  nombre: 'Sofía',
  apellidos: 'Ramírez',
  email: 'sofia.ramirez@vaivet-4.com',
  telefono: null,
  activo: 1,
  password_hash: 'hash(secreto)',
  clinica_nombre: 'Clínica Demo',
  clinica_activa: 1,
};

function crearFakes({
  empleado = empleadoFila,
  rolValido = true,
  emailExiste = false,
  emailsExistentes = [],
  existeEnClinica = true,
  afectadas = 1,
  sinCupo = false,
  enPausa = false,
} = {}) {
  const empleadoRepository = {
    listarActivos: jest.fn(async () => []),
    listarPorClinica: jest.fn(async () => []),
    obtenerPorId: jest.fn(async () => empleado),
    buscarPorEmailConRelaciones: jest.fn(async () => empleado),
    existeEmail: jest.fn(async () => emailExiste),
    emailsConPatron: jest.fn(async () => emailsExistentes),
    existeEnClinica: jest.fn(async () => existeEnClinica),
    insert: jest.fn(async () => 21),
    updateById: jest.fn(async () => afectadas),
    deleteById: jest.fn(async () => afectadas),
  };
  const rolRepository = { existeEnClinica: jest.fn(async () => rolValido) };
  const suscripcionService = {
    verificarCupo: jest.fn(async () => { if (sinCupo) throw new PagoRequeridoError('sin lugar'); }),
    verificarAcceso: jest.fn(async () => { if (enPausa) throw new ForbiddenError('en pausa'); }),
  };
  const service = new EmpleadoService({
    empleadoRepository, rolRepository, passwords: passwordsFake, tokens: tokensFake, suscripcionService,
  });
  return { service, empleadoRepository, rolRepository, suscripcionService };
}

beforeEach(() => jest.clearAllMocks());

describe('EmpleadoService.login', () => {
  test('devuelve el contrato de sesión de empleado', async () => {
    const { service } = crearFakes();
    const sesion = await service.login({ email: 'sofia.ramirez@vaivet-4.com', password: 'secreto' });

    expect(sesion.token).toBe('token-empleado-10');
    expect(sesion.tipo).toBe('empleado');
    expect(sesion.empleado).toMatchObject({
      id: 10, rol_nombre: 'Veterinario', clinica_id: CLINICA, clinica_nombre: 'Clínica Demo',
    });
    expect(sesion.empleado.password_hash).toBeUndefined();
  });

  test('403 cuenta desactivada / clínica suspendida', async () => {
    const desactivado = crearFakes({ empleado: { ...empleadoFila, activo: 0 } });
    await expect(desactivado.service.login({ email: 'x', password: 'secreto' }))
      .rejects.toBeInstanceOf(ForbiddenError);

    const suspendida = crearFakes({ empleado: { ...empleadoFila, clinica_activa: 0 } });
    await expect(suspendida.service.login({ email: 'x', password: 'secreto' }))
      .rejects.toBeInstanceOf(ForbiddenError);
  });

  test('cuenta desactivada con contraseña MAL: 401 genérico (no revela que existe)', async () => {
    const { service } = crearFakes({ empleado: { ...empleadoFila, activo: 0 } });
    await expect(service.login({ email: 'x', password: 'mala' })).rejects.toMatchObject({ status: 401 });
  });

  test('401 con credenciales incorrectas', async () => {
    const { service } = crearFakes();
    await expect(service.login({ email: 'x', password: 'mala' }))
      .rejects.toMatchObject({ status: 401 });
  });
});

describe('EmpleadoService y el límite de usuarios del plan', () => {
  const dto = { nombre: 'Ana', apellidos: 'Pérez', rol_id: 800, email: 'ana@x.com', password: 'abc' };

  test('alta: 402 sin lugar en el plan, y no inserta', async () => {
    const { service, empleadoRepository } = crearFakes({ sinCupo: true });
    await expect(service.crear(dto, CLINICA)).rejects.toBeInstanceOf(PagoRequeridoError);
    expect(empleadoRepository.insert).not.toHaveBeenCalled();
  });

  test('reactivar a alguien dado de baja también ocupa lugar', async () => {
    const { service, empleadoRepository, suscripcionService } = crearFakes({
      empleado: { ...empleadoFila, activo: 0 }, sinCupo: true,
    });
    await expect(service.actualizar(10, { activo: 1 }, CLINICA)).rejects.toBeInstanceOf(PagoRequeridoError);
    expect(suscripcionService.verificarCupo).toHaveBeenCalledWith(CLINICA);
    expect(empleadoRepository.updateById).not.toHaveBeenCalled();
  });

  test('editar a alguien ya activo no revisa el cupo', async () => {
    const { service, suscripcionService } = crearFakes({ sinCupo: true });
    await service.actualizar(10, { activo: 1, telefono: '1' }, CLINICA);
    expect(suscripcionService.verificarCupo).not.toHaveBeenCalled();
  });

  test('login: usuario en pausa recibe 403 y no token', async () => {
    const { service } = crearFakes({ enPausa: true });
    await expect(service.login({ email: 'x', password: 'secreto' })).rejects.toBeInstanceOf(ForbiddenError);
    expect(tokensFake.firmarTokenEmpleado).not.toHaveBeenCalled();
  });

  test('login: con contraseña mala no revela nada del plan', async () => {
    const { service, suscripcionService } = crearFakes({ enPausa: true });
    await expect(service.login({ email: 'x', password: 'mala' })).rejects.toMatchObject({ status: 401 });
    expect(suscripcionService.verificarAcceso).not.toHaveBeenCalled();
  });
});

describe('EmpleadoService.crear', () => {
  const dtoManual = {
    nombre: 'Ana', apellidos: 'Pérez', rol_id: 800,
    email: 'ana@x.com', password: 'abc', generar_correo: false,
  };

  test('generar_correo: correo corporativo único + password temporal', async () => {
    const { service, empleadoRepository } = crearFakes({
      emailsExistentes: ['ana.perez@vaivet-4.com'],
    });
    const resultado = await service.crear(
      { nombre: 'Ana', apellidos: 'Pérez', rol_id: 800, generar_correo: true },
      CLINICA
    );

    expect(resultado).toEqual({
      empleado_id: 21,
      correo_generado: 'ana.perez1@vaivet-4.com',
      email: 'ana.perez1@vaivet-4.com',
      password_temporal: 'Temp1234!',
    });
    const [clinicaId, datos] = empleadoRepository.insert.mock.calls[0];
    expect(clinicaId).toBe(CLINICA);
    expect(datos.password_hash).toBe('hash(Temp1234!)');
  });

  test('manual: 409 si el email ya existe', async () => {
    const { service } = crearFakes({ emailExiste: true });
    await expect(service.crear(dtoManual, CLINICA)).rejects.toBeInstanceOf(ConflictError);
  });

  test('rechaza rol de otra clínica (los rol_id son globales)', async () => {
    const { service, empleadoRepository } = crearFakes({ rolValido: false });
    await expect(service.crear(dtoManual, CLINICA)).rejects.toBeInstanceOf(ValidationError);
    expect(empleadoRepository.insert).not.toHaveBeenCalled();
  });
});

describe('EmpleadoService.actualizar / cambiarPassword / eliminar', () => {
  test('actualiza solo los campos provistos (semántica COALESCE)', async () => {
    const { service, empleadoRepository } = crearFakes();
    await service.actualizar(10, { telefono: '555', activo: 0 }, CLINICA);
    expect(empleadoRepository.updateById).toHaveBeenCalledWith(10, CLINICA, {
      telefono: '555',
      activo: 0,
      // darlo de baja le cierra la sesión de inmediato
      sesion_valida_desde: expect.any(Date),
    });
  });

  test('editar sin baja ni cambio de rol no le cierra la sesión', async () => {
    const { service, empleadoRepository } = crearFakes();
    await service.actualizar(10, { telefono: '555', rol_id: 800 }, CLINICA); // mismo rol
    expect(empleadoRepository.updateById.mock.calls[0][2].sesion_valida_desde).toBeUndefined();
  });

  test('cambiar el rol le cierra la sesión (vuelve a entrar con los permisos nuevos)', async () => {
    const { service, empleadoRepository } = crearFakes();
    await service.actualizar(10, { rol_id: 801 }, CLINICA);
    expect(empleadoRepository.updateById.mock.calls[0][2].sesion_valida_desde).toBeInstanceOf(Date);
  });

  test('al cambiar rol verifica que pertenezca a la clínica', async () => {
    const { service, empleadoRepository } = crearFakes({ rolValido: false });
    await expect(service.actualizar(10, { rol_id: 999 }, CLINICA)).rejects.toBeInstanceOf(ValidationError);
    expect(empleadoRepository.updateById).not.toHaveBeenCalled();
  });

  test('cambiarPassword guarda el hash nuevo', async () => {
    const { service, empleadoRepository } = crearFakes();
    await service.cambiarPassword(10, CLINICA, 'nueva');
    expect(empleadoRepository.updateById).toHaveBeenCalledWith(10, CLINICA, {
      password_hash: 'hash(nueva)',
      sesion_valida_desde: expect.any(Date),
    });
  });

  test('404 en operaciones sobre empleados de otra clínica', async () => {
    const { service } = crearFakes({ existeEnClinica: false, afectadas: 0 });
    await expect(service.actualizar(10, { telefono: '1' }, CLINICA)).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.cambiarPassword(10, CLINICA, 'x')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.eliminar(10, CLINICA)).rejects.toBeInstanceOf(NotFoundError);
  });
});
