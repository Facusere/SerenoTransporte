import React from 'react';
import { Calendar, Check, X } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';

interface CalendarioFrancosModalProps {
  onClose: () => void;
}

export const CalendarioFrancosModal: React.FC<CalendarioFrancosModalProps> = ({ onClose }) => {
  const { state, mesActivo, aprobarAusencia } = useSereno();
  const mes = mesActivo;

  const ausenciasMes = state.ausencias.filter((a) => a.fecha.startsWith(mes));

  // Detección de solapamientos (2 o más choferes ausentes el mismo día)
  const porFecha = new Map<string, typeof ausenciasMes>();
  for (const a of ausenciasMes) {
    const arr = porFecha.get(a.fecha) ?? [];
    arr.push(a);
    porFecha.set(a.fecha, arr);
  }
  const solapamientos = Array.from(porFecha.entries()).filter(([, arr]) => arr.length >= 2);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Calendario de francos y relevo"
    >
      <div className="card-classic w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[var(--brand-primary)]" /> Matriz de Francos y Relevo
            ({mes})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar calendario"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {solapamientos.length > 0 && (
            <div className="tone-danger rounded-md p-3 text-xs">
              <strong>Alerta de cobertura:</strong> hay {solapamientos.length} fecha(s) con
              múltiples choferes ausentes simultáneamente.
            </div>
          )}

          <div className="space-y-2.5">
            {state.empleados
              .filter((e) => e.id !== 'cho-papa')
              .map((emp) => {
                const delEmp = ausenciasMes.filter((a) => a.empleadoId === emp.id);
                const gozados = delEmp.filter((a) => a.aprobada && a.tipo === 'franco').length;
                return (
                  <div key={emp.id} className="subcard-classic p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">
                        {emp.nombre}{' '}
                        {emp.esRelevo ? (
                          <span className="text-xs tone-brand px-2 py-0.5 rounded ml-1">
                            Relevo / Comodín
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono-tabular text-xs font-semibold text-[var(--success-text)]">
                        Francos aprobados: {gozados}/6
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {delEmp.map((a) => (
                        <div
                          key={a.id}
                          className={`px-2.5 py-1 rounded text-xs font-mono-tabular inline-flex items-center gap-2 ${
                            a.aprobada ? 'tone-success' : 'tone-warning'
                          }`}
                        >
                          <span>
                            {a.fecha} ({a.tipo})
                          </span>
                          {!a.aprobada && (
                            <button
                              type="button"
                              onClick={() => aprobarAusencia(a.id, true)}
                              className="btn-classic btn-success min-h-0 py-0.5 px-2 text-[11px]"
                            >
                              <Check className="w-3 h-3" /> Aprobar
                            </button>
                          )}
                        </div>
                      ))}
                      {delEmp.length === 0 && (
                        <span className="text-xs text-muted-classic">
                          Sin francos registrados en {mes}.
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
