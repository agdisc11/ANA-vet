const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate, validateQuery } = require('../middleware/validate');
const { listarRecordatoriosQuerySchema, marcarEnviadoSchema } = require('../validators/recordatorioSchema');

/** Los recordatorios son seguimiento de la agenda: mismo permiso. */
function crearRouterRecordatorios({ recordatoriosController }) {
  const router = express.Router();
  router.use(authMiddleware);
  router.get('/', requierePermiso('agenda.ver'), validateQuery(listarRecordatoriosQuerySchema), recordatoriosController.getAll);
  router.post('/enviado', requierePermiso('agenda.editar'), validate(marcarEnviadoSchema), recordatoriosController.marcarEnviado);
  router.delete('/enviado/:tipo/:referencia_id', requierePermiso('agenda.editar'), recordatoriosController.desmarcarEnviado);
  return router;
}

const { recordatoriosController } = require('../container');
const router = crearRouterRecordatorios({ recordatoriosController });
router.crearRouterRecordatorios = crearRouterRecordatorios;

module.exports = router;
