import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { esteticaService } from '../services/esteticaService';

/**
 * Hooks del módulo Estética. El tablero del día se refresca solo cada
 * 30 s, igual que el Flujo del día: si recepción entrega un animal, el
 * estilista lo ve sin recargar.
 */
const CLAVE = ['estetica'];

export function useVisitasEstetica(filtros, opciones = {}) {
  return useQuery({
    queryKey: [...CLAVE, filtros],
    queryFn: () => esteticaService.listar(filtros),
    ...opciones,
  });
}

export function useServiciosEstetica() {
  return useQuery({
    queryKey: [...CLAVE, 'servicios'],
    queryFn: esteticaService.servicios,
    staleTime: 60 * 60_000,
  });
}

export function useGuardarVisita() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => (id ? esteticaService.actualizar(id, payload) : esteticaService.registrar(payload)),
    onSuccess: () => qc.invalidateQueries({ queryKey: CLAVE }),
  });
}

export function useCambiarEstadoVisita() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, estado }) => esteticaService.cambiarEstado(id, estado),
    onSuccess: () => qc.invalidateQueries({ queryKey: CLAVE }),
  });
}
