import API from '../api';

/** Capa de servicio del módulo Estética (grooming). */
export const esteticaService = {
  listar: (params) => API.get('/estetica', { params }).then((r) => r.data),
  servicios: () => API.get('/estetica/servicios').then((r) => r.data),
  obtener: (id) => API.get(`/estetica/${id}`).then((r) => r.data),
  registrar: (payload) => API.post('/estetica', payload).then((r) => r.data),
  actualizar: (id, payload) => API.put(`/estetica/${id}`, payload).then((r) => r.data),
  cambiarEstado: (id, estado) => API.put(`/estetica/${id}/estado`, { estado }).then((r) => r.data),
};
