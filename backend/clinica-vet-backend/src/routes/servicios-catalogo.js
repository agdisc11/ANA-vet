const express = require('express');
const { authMiddleware, soloClinica, requierePermiso } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { crearServicioSchema, actualizarServicioSchema } = require('../validators/adminSchema');

/**
 * Catálogo de servicios (la lista de precios que arma los recibos).
 *
 * Leerlo lo necesita quien cobra; TOCAR PRECIOS es decisión del dueño.
 * Antes ambas cosas bastaban con estar autenticado: cualquier empleado
 * podía cambiar el precio de un servicio. Mismo criterio que inventario.
 */
function crearRouterServiciosCatalogo({ serviciosCatalogoController }) {
  const router = express.Router();
  router.use(authMiddleware);
  router.get('/', requierePermiso('facturacion'), serviciosCatalogoController.getAll);
  router.post('/', soloClinica, validate(crearServicioSchema), serviciosCatalogoController.create);
  router.put('/:id', soloClinica, validate(actualizarServicioSchema), serviciosCatalogoController.update);
  return router;
}

const { serviciosCatalogoController } = require('../container');
const router = crearRouterServiciosCatalogo({ serviciosCatalogoController });
router.crearRouterServiciosCatalogo = crearRouterServiciosCatalogo;

module.exports = router;
