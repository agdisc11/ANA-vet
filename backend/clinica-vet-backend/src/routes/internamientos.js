const express = require('express');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requierePermiso } = require('../auth/permisos');
const { validate, validateQuery } = require('../middleware/validate');
const {
  cambiarEstadoInternamientoSchema,
  listarInternamientosQuerySchema,
} = require('../validators/internamientoSchema');

/**
 * Router del módulo Internamiento: el tablero que junta hospitalización
 * y cirugía en un solo listado con estados.
 *
 * Leerlo lo puede todo el equipo (recepción necesita saber si el animal
 * está internado); moverle el estado es acto clínico.
 */
function crearRouterInternamientos({ internamientosController }) {
  const router = express.Router();
  router.use(authMiddleware);

  router.get(
    '/',
    requierePermiso('clinico.ver'),
    validateQuery(listarInternamientosQuerySchema),
    internamientosController.getAll
  );

  router.put(
    '/:tipo/:id/estado',
    requierePermiso('internamiento.estado'),
    validate(cambiarEstadoInternamientoSchema),
    internamientosController.cambiarEstado
  );

  return router;
}

const { internamientosController } = require('../container');
const router = crearRouterInternamientos({ internamientosController });
router.crearRouterInternamientos = crearRouterInternamientos;

module.exports = router;
