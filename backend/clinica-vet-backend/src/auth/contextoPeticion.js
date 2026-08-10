const { AsyncLocalStorage } = require('node:async_hooks');

/**
 * Contexto de la petición en curso (quién la está haciendo).
 *
 * ── El problema ─────────────────────────────────────────────
 * Los triggers de auditoría necesitan saber QUÉ EMPLEADO hizo cada
 * cambio, pero MySQL solo ve al usuario `anavet`: la identidad real vive
 * en el JWT, en la capa HTTP.
 *
 * Pasarla a mano significaría añadir un parámetro `actorId` a cada
 * controlador, cada servicio y cada repositorio del sistema — decenas de
 * firmas tocadas para un dato que no es del dominio, sino del contexto de
 * ejecución. Eso ensucia la arquitectura en capas que ya existe.
 *
 * ── La solución ─────────────────────────────────────────────
 * AsyncLocalStorage guarda el dato en el "hilo" lógico de la petición.
 * Un middleware lo deposita al entrar; la capa de base de datos lo lee al
 * abrir una transacción. Nada en medio se entera, y no hay variable
 * global que se pise entre peticiones concurrentes: cada cadena async
 * tiene su propio almacén.
 *
 * Es el mismo patrón que usan los sistemas de trazas distribuidas para
 * propagar el id de correlación.
 */
const almacen = new AsyncLocalStorage();

/**
 * Ejecuta `fn` con el contexto dado. Todo lo que se llame dentro —por
 * más anidado o asíncrono que sea— podrá leerlo con contextoActual().
 *
 * @param {{ empleadoId: number|null, clinicaId: number|null }} contexto
 */
function conContexto(contexto, fn) {
  return almacen.run(contexto, fn);
}

/** @returns {{ empleadoId: number|null, clinicaId: number|null }|undefined} */
function contextoActual() {
  return almacen.getStore();
}

/**
 * Id del empleado responsable de la petición en curso, o null.
 *
 * Devuelve null cuando quien opera es el dueño de la clínica (tipo
 * 'clinica'): no es un empleado, así que no existe un `empleados.id` al
 * que apuntar. La auditoría lo registra como "sin empleado identificado",
 * que es lo correcto — inventar un id sería mentir en la bitácora.
 */
function empleadoActual() {
  return almacen.getStore()?.empleadoId ?? null;
}

/**
 * Middleware de Express: abre el contexto para toda la petición.
 * Debe ir DESPUÉS de authMiddleware, que es quien pone req.user.
 */
function contextoPeticion(req, res, next) {
  const esEmpleado = req.user?.tipo === 'empleado';
  conContexto(
    {
      empleadoId: esEmpleado ? req.user.id : null,
      clinicaId: req.user?.clinica_id ?? null,
    },
    next
  );
}

module.exports = { conContexto, contextoActual, empleadoActual, contextoPeticion };
