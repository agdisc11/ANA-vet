const express = require('express');
const { authMiddleware, soloClinica, requierePermiso } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { loginSchema } = require('../validators/clinicaSchema');
const {
  crearEmpleadoSchema,
  actualizarEmpleadoSchema,
  cambiarPasswordEmpleadoSchema,
} = require('../validators/empleadoSchema');

/**
 * Router de empleados.
 * - login: público (rate-limit en index.js)
 * - listado: quien asigna personal médico a un episodio clínico
 *   (Administrador y Veterinario). Antes bastaba con estar autenticado,
 *   así que recepción y auxiliares veían los correos y teléfonos de todo
 *   el equipo sin necesitarlo.
 * - gestión (alta/edición/baja/contraseña): solo el administrador (tipo 'clinica')
 */
function crearRouterEmpleados({ empleadosController }) {
  const router = express.Router();

  router.post('/login', validate(loginSchema), empleadosController.login);

  router.get('/', authMiddleware, requierePermiso('clinico.editar'), empleadosController.getAll);
  router.get('/:id', authMiddleware, soloClinica, empleadosController.getById);
  router.post('/', authMiddleware, soloClinica, validate(crearEmpleadoSchema), empleadosController.create);
  router.put('/:id/cambiar-password', authMiddleware, soloClinica, validate(cambiarPasswordEmpleadoSchema), empleadosController.cambiarPassword);
  router.put('/:id', authMiddleware, soloClinica, validate(actualizarEmpleadoSchema), empleadosController.update);
  router.delete('/:id', authMiddleware, soloClinica, empleadosController.remove);

  return router;
}

const { empleadosController } = require('../container');
const router = crearRouterEmpleados({ empleadosController });
router.crearRouterEmpleados = crearRouterEmpleados;

module.exports = router;
