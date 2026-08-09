import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { citasService } from '../services/citasService';
import { pacientesService } from '../services/pacientesService';
import { useToast } from '../context/ToastContext';
import CitaFormModal from './agenda/CitaFormModal';
import { aISO, aHHMM } from './agenda/constantes';

/**
 * Agendar desde CUALQUIER pantalla.
 *
 * Antes había que navegar a la Agenda para poder crear una cita, y el
 * tipo (consulta, vacunación…) se escribía a mano en el motivo. Este
 * envoltorio vive en el AppShell y abre el mismo CitaFormModal de la
 * agenda ya precargado con hoy y la próxima media hora.
 *
 * Los catálogos (pacientes, veterinarios) se cargan la PRIMERA vez que
 * se abre, no al montar el shell: no se paga la petición en cada sesión
 * que nunca agenda nada.
 */

/** Próxima media hora en punto — el arranque más probable de una cita. */
function proximaMediaHora() {
  const ahora = new Date();
  const minutos = ahora.getHours() * 60 + ahora.getMinutes();
  return aHHMM(Math.min(Math.ceil(minutos / 30) * 30, 23 * 60 + 30));
}

export default function AgendarRapidoModal({ abierta, onCerrar, inicial = null }) {
  const toast = useToast();
  const qc = useQueryClient();

  const [pacientes, setPacientes] = useState([]);
  const [veterinarios, setVeterinarios] = useState([]);
  const [catalogosCargados, setCatalogosCargados] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierta || catalogosCargados) return;
    Promise.all([
      pacientesService.listar().catch(() => []),
      citasService.veterinarios().catch(() => []),
    ]).then(([pacs, vets]) => {
      setPacientes(Array.isArray(pacs) ? pacs : []);
      setVeterinarios(Array.isArray(vets) ? vets : []);
      setCatalogosCargados(true);
    });
  }, [abierta, catalogosCargados]);

  const guardar = async (datos) => {
    setGuardando(true);
    try {
      await citasService.crear(datos);
      toast.success('Cita agendada 🎉');
      // La Agenda y el Flujo del día leen de esta clave
      qc.invalidateQueries({ queryKey: ['citas'] });
      onCerrar();
    } catch (err) {
      toast.error(err.response?.data?.error || 'No se pudo agendar la cita');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <CitaFormModal
      abierta={abierta}
      inicial={{
        fecha: aISO(new Date()),
        hora_inicio: proximaMediaHora(),
        duracion_min: 30,
        tipo: 'consulta',
        ...(inicial || {}),
      }}
      pacientes={pacientes}
      veterinarios={veterinarios}
      guardando={guardando}
      onGuardar={guardar}
      onCerrar={onCerrar}
    />
  );
}
