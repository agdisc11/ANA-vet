const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate, validateQuery } = require('../middleware/validate');
const {
  crearPacienteSchema,
  actualizarPacienteSchema,
  reasignarTutorSchema,
  listarPacientesQuerySchema,
} = require('../validators/pacienteSchema');

/**
 * Router de pacientes.
 * Declarativo: autenticación → validación (Zod) → controlador.
 * La factory permite inyectar un controlador con servicio fake en los tests.
 */
function crearRouterPacientes({ pacientesController, carnetController }) {
  const router = express.Router();

  router.use(authMiddleware);

  router.get('/', requierePermiso('pacientes.ver'), validateQuery(listarPacientesQuerySchema), pacientesController.getAll);
  // Carnet de vacunación compartible (rutas fijas antes de '/:id')
  if (carnetController) {
    router.get('/:id/carnet', requierePermiso('vacunas.ver'), carnetController.obtenerEnlace);
    router.post('/:id/carnet/regenerar', requierePermiso('vacunas.editar'), carnetController.regenerar);
  }
  router.get('/:id', requierePermiso('pacientes.ver'), pacientesController.getById);
  router.post('/', requierePermiso('pacientes.editar'), validate(crearPacienteSchema), pacientesController.create);
  router.put('/:id/reasignar', requierePermiso('pacientes.editar'), validate(reasignarTutorSchema), pacientesController.reasignar);
  router.put('/:id', requierePermiso('pacientes.editar'), validate(actualizarPacienteSchema), pacientesController.update);
  // Dar de baja a un paciente borra su historial clínico en cascada
  router.delete('/:id', requierePermiso('clinico.editar'), pacientesController.remove);

  return router;
}

const { pacientesController, carnetController } = require('../container');
const router = crearRouterPacientes({ pacientesController, carnetController });
router.crearRouterPacientes = crearRouterPacientes;

module.exports = router;
