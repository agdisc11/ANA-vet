import API from '../api';

/** Plan y pagos de la clínica. Único lugar con estas rutas del API. */
export const suscripcionService = {
  estado: () => API.get('/suscripcion').then((r) => r.data),
  contratar: (plan) => API.post('/suscripcion/contratar', { plan }).then((r) => r.data),
  portal: () => API.post('/suscripcion/portal').then((r) => r.data),
};
