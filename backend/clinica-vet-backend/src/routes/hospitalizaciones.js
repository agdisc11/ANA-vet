const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate, validateQuery } = require('../middleware/validate');
const { crearHospitalizacionSchema } = require('../validators/clinicoSchema');
const { crearTareaSchema, crearPautaSchema, hojaQuerySchema } = require('../validators/tratamientoSchema');

/**
 * Router de hospitalizaciones. El tablero unificado con cirugía vive en
 * /api/internamientos; esto sigue siendo el detalle por expediente y la
 * hoja de tratamiento por horas.
 */
function crearRouterHospitalizaciones({ hospitalizacionesController, tratamientoController }) {
  const router = express.Router();
  router.use(authMiddleware);

  // Rutas fijas antes de las paramétricas
  router.get('/all', requierePermiso('clinico.ver'), hospitalizacionesController.getAll);

  // Hoja de tratamiento hospitalario (Fase 3.6): la ejecuta el personal
  // de piso, así que va con tratamiento.editar y no con clinico.editar.
  if (tratamientoController) {
    router.get('/internados', requierePermiso('clinico.ver'), validateQuery(hojaQuerySchema), tratamientoController.internados);
    router.get('/:id/tratamiento', requierePermiso('clinico.ver'), validateQuery(hojaQuerySchema), tratamientoController.hoja);
    router.post('/:id/tratamiento/pauta', requierePermiso('tratamiento.editar'), validate(crearPautaSchema), tratamientoController.crearPauta);
    router.post('/:id/tratamiento', requierePermiso('tratamiento.editar'), validate(crearTareaSchema), tratamientoController.crearTarea);
  }

  router.get('/:expediente_id', requierePermiso('clinico.ver'), hospitalizacionesController.getByExpediente);
  router.post('/', requierePermiso('clinico.editar'), validate(crearHospitalizacionSchema), hospitalizacionesController.create);

  return router;
}

const { hospitalizacionesController, tratamientoController } = require('../container');
const router = crearRouterHospitalizaciones({ hospitalizacionesController, tratamientoController });
router.crearRouterHospitalizaciones = crearRouterHospitalizaciones;

module.exports = router;
