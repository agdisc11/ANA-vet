import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { suscripcionService } from '../services/suscripcionService';
import { queryKeys } from './queryKeys';

/**
 * Plan de la clínica. Solo la cuenta de la clínica lo puede leer, así
 * que las vistas que también abren empleados pasan `enabled`.
 * `refetchInterval` sirve al volver de Stripe: el webhook puede tardar
 * unos segundos en confirmar el pago.
 */
export function useSuscripcion({ enabled = true, refetchInterval = false } = {}) {
  return useQuery({
    queryKey: queryKeys.suscripcion.estado(),
    queryFn: suscripcionService.estado,
    enabled,
    refetchInterval,
  });
}

export function useContratarPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: suscripcionService.contratar,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.suscripcion.estado() }),
  });
}

export function usePortalPagos() {
  return useMutation({ mutationFn: suscripcionService.portal });
}
