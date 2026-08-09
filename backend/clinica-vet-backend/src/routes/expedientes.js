const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { crearExpedienteSchema } = require('../validators/clinicoSchema');

function crearRouterExpedientes({ expedientesController }) {
  const router = express.Router();
  router.use(authMiddleware);

  // '/activo' es fijo: se declara antes que cualquier paramétrica.
  // Reutiliza el expediente más reciente del paciente (o abre uno) para
  // que "atender" sea un clic en vez de un recorrido por Pacientes.
  router.post(
    '/activo',
    requierePermiso('clinico.editar'),
    validate(crearExpedienteSchema),
    expedientesController.activo
  );

  router.get('/:paciente_id', requierePermiso('clinico.ver'), expedientesController.getByPaciente);
  router.post('/', requierePermiso('clinico.editar'), validate(crearExpedienteSchema), expedientesController.create);
  return router;
}

const { expedientesController } = require('../container');
const router = crearRouterExpedientes({ expedientesController });
router.crearRouterExpedientes = crearRouterExpedientes;

module.exports = router;
