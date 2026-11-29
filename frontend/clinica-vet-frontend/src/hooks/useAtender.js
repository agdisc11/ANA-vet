import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { expedientesService } from '../services/clinicoService';
import { useToast } from '../context/ToastContext';
import { queryKeys } from './queryKeys';
import { mensajeError } from '../lib/queryClient';

/**
 * "Atender" en un clic.
 *
 * El recorrido para registrar una consulta era: Pacientes → buscar →
 * Ver expediente → crear expediente si no había → Consultas → formulario.
 * Seis pantallas para escribir la primera línea.
 *
 * Este hook resuelve el expediente por detrás (POST /expedientes/activo
 * reutiliza el más reciente o abre uno) y navega directo al formulario
 * que corresponde al tipo de cita.
 *
 * NO cambia el estado de la cita: pasar a sala o marcar atendida siguen
 * siendo acciones explícitas de la agenda y del flujo del día.
 */

/** Destino por tipo de cita, una vez resuelto el expediente. */
function rutaDestino(tipo, pacienteId, expedienteId) {
  switch (tipo) {
    case 'vacunacion':
      // Las vacunas cuelgan del paciente, no del expediente
      return `/vacunas/${pacienteId}`;
    case 'cirugia':
      return `/internamiento/${pacienteId}/${expedienteId}?tab=cirugia`;
    case 'hospitalizacion':
      return `/internamiento/${pacienteId}/${expedienteId}?tab=hospitalizacion`;
    default:
      return `/consulta/${pacienteId}/${expedienteId}`;
  }
}

export function useAtender() {
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [atendiendo, setAtendiendo] = useState(false);

  const atender = useCallback(async ({ pacienteId, tipo = 'consulta', citaId = null, empleadoId = null, motivo = '' }) => {
    if (!pacienteId) return;

    // Estética no usa expediente: abre el ingreso en su tablero, ya llenado
    if (tipo === 'estetica') {
      const q = new URLSearchParams({ nuevo: pacienteId });
      if (citaId) q.set('cita', citaId);
      if (empleadoId) q.set('empleado', empleadoId);
      if (motivo) q.set('motivo', motivo);
      navigate(`/estetica?${q}`);
      return;
    }

    // La vacunación no necesita expediente: se evita el viaje al servidor
    if (tipo === 'vacunacion') {
      navigate(rutaDestino(tipo, pacienteId, null));
      return;
    }

    setAtendiendo(true);
    try {
      const { id, creado } = await expedientesService.activo(pacienteId);
      if (creado) {
        // El listado del expediente ya no refleja la realidad
        qc.invalidateQueries({ queryKey: queryKeys.expedientes.porPaciente(pacienteId) });
        toast.info('Se abrió un expediente nuevo para este paciente');
      }
      navigate(rutaDestino(tipo, pacienteId, id));
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo abrir el expediente'));
    } finally {
      setAtendiendo(false);
    }
  }, [navigate, toast, qc]);

  return { atender, atendiendo };
}
