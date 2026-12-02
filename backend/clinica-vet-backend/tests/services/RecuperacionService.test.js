const RecuperacionService = require('../../src/services/RecuperacionService');
const { crearCorreo, API_BREVO } = require('../../src/infra/correo');

const AHORA = new Date('2026-11-30T12:00:00Z');
const { sha256 } = RecuperacionService;

function fakes({ clinica = null, empleado = null, vigente = null } = {}) {
  const clinicaRepository = {
    buscarPorEmail: jest.fn(async () => clinica),
    actualizarPassword: jest.fn(async () => undefined),
  };
  const empleadoRepository = {
    buscarPorEmailConRelaciones: jest.fn(async () => empleado),
    updateById: jest.fn(async () => 1),
  };
  const recuperacionRepository = {
    crear: jest.fn(async () => undefined),
    invalidarPendientes: jest.fn(async () => undefined),
    buscarVigente: jest.fn(async () => vigente),
  };
  const correo = { enviar: jest.fn(async () => ({ enviado: true })) };
  const passwords = { hashPassword: jest.fn(async (p) => `hash(${p})`) };
  const log = { error: jest.fn() };
  let n = 0;
  const service = new RecuperacionService({
    clinicaRepository, empleadoRepository, recuperacionRepository, passwords, correo,
    reloj: () => AHORA, generarToken: () => `token-${++n}`, log,
  });
  return { service, clinicaRepository, empleadoRepository, recuperacionRepository, correo, passwords, log };
}

const CLINICA = { id: 4, nombre: 'Patitas', email: 'dueno@x.mx', activa: 1 };
const EMPLEADO = { id: 10, nombre: 'Sofía', clinica_id: 4, clinica_nombre: 'Patitas', activo: 1, clinica_activa: 1 };

describe('solicitar', () => {
  test('correo que no existe: no crea nada ni envía (y no truena)', async () => {
    const f = fakes();
    await expect(f.service.solicitar('nadie@x.mx', { urlApp: 'https://app.mx' })).resolves.toBeUndefined();
    expect(f.recuperacionRepository.crear).not.toHaveBeenCalled();
    expect(f.correo.enviar).not.toHaveBeenCalled();
  });

  test('clínica: guarda solo el hash, caduca en 30 min y manda el enlace', async () => {
    const f = fakes({ clinica: CLINICA });
    await f.service.solicitar('  Dueno@X.mx ', { urlApp: 'https://app.mx' });

    expect(f.recuperacionRepository.invalidarPendientes).toHaveBeenCalledWith('clinica', 4, AHORA);
    const fila = f.recuperacionRepository.crear.mock.calls[0][0];
    expect(fila).toMatchObject({ tipo: 'clinica', usuarioId: 4, clinicaId: 4, tokenHash: sha256('token-1') });
    expect(fila.tokenHash).not.toContain('token-1');
    expect(fila.expiraEn.getTime() - AHORA.getTime()).toBe(30 * 60_000);

    const [enviado] = f.correo.enviar.mock.calls[0];
    expect(enviado.para).toBe('dueno@x.mx');
    expect(enviado.texto).toContain('https://app.mx/restablecer?token=token-1');
    expect(enviado.html).toContain('https://app.mx/restablecer?token=token-1');
  });

  test('empleado activo también recibe enlace; desactivado no', async () => {
    const activo = fakes({ empleado: EMPLEADO });
    await activo.service.solicitar('sofia@x.mx', { urlApp: 'https://app.mx' });
    expect(activo.recuperacionRepository.crear.mock.calls[0][0]).toMatchObject({ tipo: 'empleado', usuarioId: 10, clinicaId: 4 });

    const baja = fakes({ empleado: { ...EMPLEADO, activo: 0 } });
    await baja.service.solicitar('sofia@x.mx', { urlApp: 'https://app.mx' });
    expect(baja.correo.enviar).not.toHaveBeenCalled();
  });

  test('clínica suspendida no recibe enlace', async () => {
    const f = fakes({ clinica: { ...CLINICA, activa: 0 } });
    await f.service.solicitar('dueno@x.mx', { urlApp: 'https://app.mx' });
    expect(f.correo.enviar).not.toHaveBeenCalled();
  });

  test('si el correo falla, se registra y no se revela al usuario', async () => {
    const f = fakes({ clinica: CLINICA });
    f.correo.enviar.mockRejectedValue(new Error('Brevo caído'));
    await expect(f.service.solicitar('dueno@x.mx', { urlApp: 'https://app.mx' })).resolves.toBeUndefined();
    expect(f.log.error).toHaveBeenCalled();
  });
});

describe('restablecer', () => {
  test('enlace vigente de clínica: cambia su contraseña y anula el enlace', async () => {
    const f = fakes({ vigente: { id: 1, tipo: 'clinica', usuario_id: 4, clinica_id: 4 } });
    await expect(f.service.restablecer('token-1', 'nueva-segura')).resolves.toEqual({ tipo: 'clinica' });
    expect(f.recuperacionRepository.buscarVigente).toHaveBeenCalledWith(sha256('token-1'), AHORA);
    expect(f.clinicaRepository.actualizarPassword).toHaveBeenCalledWith(4, 'hash(nueva-segura)', AHORA);
    expect(f.recuperacionRepository.invalidarPendientes).toHaveBeenCalledWith('clinica', 4, AHORA);
  });

  test('enlace de empleado: actualiza dentro de su clínica', async () => {
    const f = fakes({ vigente: { id: 2, tipo: 'empleado', usuario_id: 10, clinica_id: 4 } });
    await f.service.restablecer('token-1', 'nueva-segura');
    expect(f.empleadoRepository.updateById).toHaveBeenCalledWith(10, 4, { password_hash: 'hash(nueva-segura)', sesion_valida_desde: AHORA });
  });

  test('enlace caducado, usado o inventado: 400 y no cambia nada', async () => {
    const f = fakes({ vigente: null });
    await expect(f.service.restablecer('lo-que-sea', 'nueva-segura')).rejects.toMatchObject({ status: 400 });
    expect(f.passwords.hashPassword).not.toHaveBeenCalled();
    expect(f.clinicaRepository.actualizarPassword).not.toHaveBeenCalled();
  });

  test('contraseña corta: 400 antes de tocar el enlace', async () => {
    const f = fakes({ vigente: { id: 1, tipo: 'clinica', usuario_id: 4, clinica_id: 4 } });
    await expect(f.service.restablecer('token-1', '123')).rejects.toMatchObject({ status: 400 });
    expect(f.recuperacionRepository.buscarVigente).not.toHaveBeenCalled();
  });

  test('verificar dice si el enlace sirve', async () => {
    expect(await fakes({ vigente: { id: 1 } }).service.verificar('t')).toEqual({ valido: true });
    expect(await fakes().service.verificar('t')).toEqual({ valido: false });
    expect(await fakes().service.verificar('')).toEqual({ valido: false });
  });
});

describe('infra/correo', () => {
  test('con Brevo manda remitente, destinatario y ambos formatos', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: true }));
    const correo = crearCorreo({ apiKey: 'xkeysib-1', remitente: 'hola@x.mx', fetchImpl });
    await correo.enviar({ para: 'a@b.mx', asunto: 'Hola', html: '<p>h</p>', texto: 'h' });
    const [url, opciones] = fetchImpl.mock.calls[0];
    expect(url).toBe(API_BREVO);
    expect(opciones.headers['api-key']).toBe('xkeysib-1');
    expect(JSON.parse(opciones.body)).toEqual({
      sender: { email: 'hola@x.mx', name: 'Vai-Vet' },
      to: [{ email: 'a@b.mx' }],
      subject: 'Hola', htmlContent: '<p>h</p>', textContent: 'h',
    });
  });

  test('sin llave en producción: no escribe el contenido (el enlace es secreto)', async () => {
    const log = { warn: jest.fn(), info: jest.fn() };
    const correo = crearCorreo({ produccion: true, log });
    expect(await correo.enviar({ para: 'a@b.mx', asunto: 'x', html: '', texto: 'enlace-secreto' })).toEqual({ enviado: false });
    expect(log.info).not.toHaveBeenCalled();
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain('enlace-secreto');
  });

  test('Brevo con error: lanza para que el servicio lo registre', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: false, status: 401, text: async () => 'unauthorized' }));
    const correo = crearCorreo({ apiKey: 'k', remitente: 'r@x.mx', fetchImpl });
    await expect(correo.enviar({ para: 'a', asunto: 'b', html: '', texto: '' })).rejects.toThrow(/401/);
  });
});
