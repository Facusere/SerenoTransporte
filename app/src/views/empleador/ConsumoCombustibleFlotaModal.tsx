import React from 'react';
import { Fuel, X } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';

interface ConsumoCombustibleFlotaModalProps {
  onClose: () => void;
}

export const ConsumoCombustibleFlotaModal: React.FC<ConsumoCombustibleFlotaModalProps> = ({
  onClose,
}) => {
  const { state } = useSereno();
  const camMap = new Map(state.camiones.map((c) => [c.id, c]));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Rendimiento de consumo de gasoil"
    >
      <div className="card-classic w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
            <Fuel className="w-5 h-5 text-[var(--brand-primary)]" /> Rendimiento de Gasoil por
            Camión (L/100 km)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar telemetría gasoil"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          <table className="table-classic">
            <thead>
              <tr>
                <th>Unidad / Estación</th>
                <th>Fecha</th>
                <th>Litros</th>
                <th>Odómetro</th>
                <th className="text-right">Consumo</th>
              </tr>
            </thead>
            <tbody>
              {state.cargasCombustible.map((cc) => {
                const cam = camMap.get(cc.camionId);
                const alerta =
                  cc.rendimientoL100 > state.parametros.umbralRendimientoCombustibleL100;
                return (
                  <tr key={cc.id}>
                    <td className="font-semibold">
                      {cam?.patente} · {cc.estacion}
                    </td>
                    <td className="font-mono-tabular text-xs text-muted-classic">{cc.fecha}</td>
                    <td className="font-mono-tabular">{cc.litros} L</td>
                    <td className="font-mono-tabular">
                      {cc.odometroKm.toLocaleString('es-AR')} km
                    </td>
                    <td className="text-right">
                      <span
                        className={`px-2 py-0.5 rounded font-mono-tabular text-xs font-bold ${
                          alerta ? 'tone-danger' : 'tone-success'
                        }`}
                      >
                        {cc.rendimientoL100} L/100km
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
