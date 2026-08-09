import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { internamientoService } from '../services/internamientoService';
import { queryKeys } from './queryKeys';

/**
 * Hooks del módulo Internamiento (hospitalización + cirugía unificadas).
 *
 * Cambiar el estado invalida el tablero completo — y también los
 * listados por expediente, porque la ficha del paciente muestra el mismo
 * estado y quedaría desfasada.
 */

export function useInternamientos(estado = null) {
  return useQuery({
    queryKey: queryKeys.internamientos.lista(estado),
    queryFn: () => internamientoService.listar(estado ? { estado } : {}),
    // El tablero lo miran varias personas a la vez (piso y mostrador)
    refetchInterval: 60_000,
  });
}

export function useCambiarEstadoInternamiento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tipo, id, estado }) => internamientoService.cambiarEstado(tipo, id, estado),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: queryKeys.internamientos.all() });
      qc.invalidateQueries({
        queryKey: vars.tipo === 'cirugia'
          ? queryKeys.cirugias.all()
          : queryKeys.hospitalizaciones.all(),
      });
    },
  });
}
