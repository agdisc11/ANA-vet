import API from '../api';

/**
 * Capa de servicio del módulo Internamiento: la vista unificada de
 * hospitalizaciones y cirugías. Único lugar del frontend que conoce
 * estas rutas.
 */
export const internamientoService = {
  /** @returns {Promise<{ episodios: object[], conteos: Record<string, number> }>} */
  listar: (params = {}) => API.get('/internamientos', { params }).then((r) => r.data),

  cambiarEstado: (tipo, id, estado) =>
    API.put(`/internamientos/${tipo}/${id}/estado`, { estado }).then((r) => r.data),
};
