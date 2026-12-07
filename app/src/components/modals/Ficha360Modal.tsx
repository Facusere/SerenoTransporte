import React from 'react';
import { X } from 'lucide-react';
import { evaluarServiceCamion, formatearMonedaARS, calcularIngresoViaje } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import { ImagenComprobante } from '../ui/ImagenComprobante';
import { SemaforoBadge } from '../ui/SemaforoBadge';

export type Ficha360Target =
  | { tipo: 'camion'; id: string }
  | { tipo: 'tambo'; id: string }
  | { tipo: 'empleado'; id: string }
  | { tipo: 'gasto'; id: string };

interface Ficha360ModalProps {
  target: Ficha360Target;
  onClose: () => void;
}

/**
 * Ficha integral 360° en 1 clic (Camión, Tambo, Chofer o Comprobante de Gasto).
 */
export const Ficha360Modal: React.FC<Ficha360ModalProps> = ({ target, onClose }) => {
  const { state } = useSereno();

  const renderContenido = () => {
    if (target.tipo === 'camion') {
      const cam = state.camiones.find((c) => c.id === target.id);
      if (!cam) return null;
      const service = evaluarServiceCamion(cam.odometroActualKm, cam.proximoServiceKm);
      const gastosCam = state.gastos.filter((g) => g.camionId === cam.id);
      const totalGastos = gastosCam.reduce((acc, g) => acc + g.montoCentavos, 0);
      const viajesCam = state.partes.flatMap((p) =>
        p.viajes.filter((v) => v.camionId === cam.id).map((v) => ({ fecha: p.fecha, viaje: v })),
      );
      const ingresosEstimados = viajesCam.reduce((acc, item) => {
        const tar = state.tarifas.find((t) => t.empresaId === item.viaje.empresaId);
        if (!tar) return acc;
        const litros = item.viaje.cargas.filter((c) => c.acidezOk).reduce((s, c) => s + c.litros, 0);
        return (
          acc +
          calcularIngresoViaje(
            {
              viajeId: item.viaje.id,
              empresaId: item.viaje.empresaId,
              recorridoId: item.viaje.recorridoId,
              litrosCargados: litros,
              kmRecorridos: item.viaje.kmRecorridos,
            },
            tar,
          )
        );
      }, 0);
      const cargasComb = state.cargasCombustible.filter((cc) => cc.camionId === cam.id);
      const averiasCam = state.averias.filter((av) => av.camionId === cam.id);
      const cubAlerta = state.cubiertas.filter(
        (cb) => cb.camionId === cam.id && cb.profundidadMm <= 4.5,
      );

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-bold">
                Ficha de Unidad · {cam.patente}
              </h3>
              <p className="text-sm text-muted-classic">
                {cam.modelo} ({cam.anio}) · Rol: {cam.rolFlota.toUpperCase()}
              </p>
            </div>
            <SemaforoBadge estado={service.estado} texto={service.mensaje} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="subcard-classic p-3">
              <div className="text-xs text-muted-classic">Odómetro</div>
              <div className="font-mono-tabular text-base font-bold mt-0.5">
                {cam.odometroActualKm.toLocaleString('es-AR')} km
              </div>
            </div>
            <div className="subcard-classic p-3">
              <div className="text-xs text-muted-classic">Ingresos estimados</div>
              <div className="font-mono-tabular text-base font-bold text-emerald-700 mt-0.5">
                {formatearMonedaARS(ingresosEstimados)}
              </div>
            </div>
            <div className="subcard-classic p-3">
              <div className="text-xs text-muted-classic">Gastos asignados</div>
              <div className="font-mono-tabular text-base font-bold text-amber-700 mt-0.5">
                {formatearMonedaARS(totalGastos)}
              </div>
            </div>
            <div className="subcard-classic p-3">
              <div className="text-xs text-muted-classic">Margen neto</div>
              <div className="font-mono-tabular text-base font-bold mt-0.5">
                {formatearMonedaARS(ingresosEstimados - totalGastos)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="subcard-classic p-3.5 space-y-2">
              <div className="font-semibold text-xs uppercase tracking-wide text-secondary-classic">
                Consumo de Gasoil ({cargasComb.length} cargas)
              </div>
              {cargasComb.map((cc) => (
                <div
                  key={cc.id}
                  className="text-xs font-mono-tabular flex justify-between border-b border-[var(--border-default)] pb-1"
                >
                  <span>
                    {cc.fecha} · {cc.estacion} ({cc.litros} L)
                  </span>
                  <span className={cc.rendimientoL100 > 38 ? 'text-red-600 font-bold' : ''}>
                    {cc.rendimientoL100} L/100km
                  </span>
                </div>
              ))}
              {cargasComb.length === 0 && (
                <div className="text-xs text-muted-classic">Sin cargas registradas.</div>
              )}
            </div>
            <div className="subcard-classic p-3.5 space-y-2">
              <div className="font-semibold text-xs uppercase tracking-wide text-secondary-classic">
                Alertas de Cubiertas ({cubAlerta.length}) y Averías ({averiasCam.length})
              </div>
              {cubAlerta.map((cb) => (
                <div key={cb.id} className="text-xs font-mono-tabular tone-warning px-2 py-1 rounded">
                  Cubierta {cb.posicion}: {cb.profundidadMm} mm (DOT {cb.dot})
                </div>
              ))}
              {averiasCam.map((av) => (
                <div key={av.id} className="text-xs tone-danger px-2 py-1 rounded">
                  [{av.estado}] {av.categoria}: {av.descripcion}
                </div>
              ))}
              {cubAlerta.length === 0 && averiasCam.length === 0 && (
                <div className="text-xs text-muted-classic">Sin alertas activas en esta unidad.</div>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (target.tipo === 'tambo') {
      const tambo = state.tambos.find((t) => t.id === target.id);
      if (!tambo) return null;
      const cargasTambo = state.partes.flatMap((p) =>
        p.viajes.flatMap((v) =>
          v.cargas
            .filter((c) => c.tamboId === tambo.id)
            .map((c) => ({ fecha: p.fecha, carga: c })),
        ),
      );
      const mediaReal =
        cargasTambo.length > 0
          ? Math.round(
              cargasTambo.reduce((acc, x) => acc + x.carga.litros, 0) / cargasTambo.length,
            )
          : tambo.promedioLitrosHistorico;

      return (
        <div className="space-y-4">
          <h3 className="font-heading text-lg font-bold">
            Ficha Tambo {tambo.numeroTambo} — {tambo.nombre}
          </h3>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="subcard-classic p-3">
              <div className="text-xs text-muted-classic">Zona</div>
              <div className="font-semibold mt-0.5">{tambo.zona}</div>
            </div>
            <div className="subcard-classic p-3">
              <div className="text-xs text-muted-classic">Promedio Real</div>
              <div className="font-mono-tabular font-bold text-emerald-700 mt-0.5">
                {mediaReal.toLocaleString('es-AR')} L
              </div>
            </div>
            <div className="subcard-classic p-3">
              <div className="text-xs text-muted-classic">Camino</div>
              <div className="font-semibold mt-0.5">{tambo.tieneCaminoTierra ? 'Tierra' : 'Asfalto'}</div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-classic">
              Historial de Cargas y Remitos
            </div>
            {cargasTambo.map(({ fecha, carga }) => (
              <div
                key={carga.id}
                className="subcard-classic p-2.5 flex items-center justify-between text-xs font-mono-tabular"
              >
                <span>
                  {fecha} · Remito {carga.numeroRemito} · {carga.temperaturaC} °C
                </span>
                <span className="font-bold text-emerald-700">
                  {carga.litros.toLocaleString('es-AR')} L
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (target.tipo === 'empleado') {
      const emp = state.empleados.find((e) => e.id === target.id);
      if (!emp) return null;
      const partesEmp = state.partes.filter((p) => p.empleadoId === emp.id);
      const prestamos = state.prestamosMutual.filter((p) => p.empleadoId === emp.id);
      return (
        <div className="space-y-4">
          <h3 className="font-heading text-lg font-bold">
            Legajo de Chofer · {emp.nombre}
          </h3>
          <div className="text-xs font-mono-tabular text-muted-classic">
            CUIL: {emp.cuil} · Categoría: {emp.categoria.toUpperCase()} · Antigüedad:{' '}
            {emp.antiguedadPct}%
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-classic">
              Últimos Partes ({partesEmp.length})
            </div>
            {partesEmp.map((p) => (
              <div
                key={p.id}
                className="subcard-classic p-2.5 text-xs flex justify-between font-mono-tabular"
              >
                <span>
                  {p.fecha} · {p.horaInicio}–{p.horaFin ?? 'en curso'}
                </span>
                <span className="uppercase font-semibold">{p.estado}</span>
              </div>
            ))}
          </div>
          {prestamos.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-classic">
                Préstamos de Mutual
              </div>
              {prestamos.map((pr) => (
                <div key={pr.id} className="text-xs font-mono-tabular tone-warning px-2.5 py-1.5 rounded">
                  {pr.mutual}: cuota {pr.cuotasPagadas}/{pr.cantidadCuotas} (
                  {formatearMonedaARS(pr.cuotaMensualCentavos)})
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    // Drill-down contable de Gasto hasta foto del comprobante
    const gasto = state.gastos.find((g) => g.id === target.id);
    if (!gasto) return null;
    const rubro = state.rubros.find((r) => r.id === gasto.rubroId);
    const cam = state.camiones.find((c) => c.id === gasto.camionId);

    return (
      <div className="space-y-4">
        <h3 className="font-heading text-lg font-bold">
          Detalle de Comprobante · {gasto.proveedor}
        </h3>
        <div className="subcard-classic p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm font-mono-tabular">
          <div>Fecha: {gasto.fecha}</div>
          <div>Importe: {formatearMonedaARS(gasto.montoCentavos)}</div>
          <div>Rubro: {rubro?.nombre ?? '—'} ({gasto.ambito})</div>
          <div>Camión: {cam?.patente ?? 'Sin asignar'}</div>
          <div>Comprobante: {gasto.tipoComprobante} {gasto.numeroComprobante ?? ''}</div>
          <div>Medio de pago: {gasto.medioPago}</div>
        </div>
        {gasto.fotoUrl ? (
          <div className="subcard-classic p-3 flex justify-center">
            <ImagenComprobante
              src={gasto.fotoUrl}
              alt={gasto.proveedor}
              className="max-h-72 object-contain"
            />
          </div>
        ) : (
          <div className="subcard-classic p-3 text-xs text-muted-classic">
            Este gasto aún no tiene imagen adjunta.
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Ficha de detalle"
    >
      <div className="card-classic w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-classic">
            Consulta Detallada
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha 360"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{renderContenido()}</div>
      </div>
    </div>
  );
};
