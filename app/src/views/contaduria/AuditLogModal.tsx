import React from 'react';
import { Shield, X } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';

interface AuditLogModalProps {
  onClose: () => void;
}

export const AuditLogModal: React.FC<AuditLogModalProps> = ({ onClose }) => {
  const { state } = useSereno();

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Historial de auditoría inmutable"
    >
      <div className="card-classic w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
            <Shield className="w-5 h-5 text-[var(--brand-primary)]" /> Registro de Auditoría
            Inmutable ({state.auditLog.length} eventos)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar auditoría"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          <table className="table-classic text-xs font-mono-tabular">
            <thead>
              <tr>
                <th>Fecha y Hora</th>
                <th>Actor</th>
                <th>Acción / Tabla</th>
                <th>Motivo / Detalle</th>
              </tr>
            </thead>
            <tbody>
              {state.auditLog.map((ev) => (
                <tr key={ev.id}>
                  <td className="text-muted-classic whitespace-nowrap">
                    {ev.ocurridoEn.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td>
                    <div className="font-semibold font-sans">{ev.actorNombre}</div>
                    <div className="text-[11px] text-muted-classic">{ev.actorRol}</div>
                  </td>
                  <td>
                    <span className="tone-brand px-2 py-0.5 rounded font-semibold">
                      {ev.accion}
                    </span>{' '}
                    <span className="text-muted-classic">{ev.tabla}</span>
                  </td>
                  <td className="font-sans">{ev.motivo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
