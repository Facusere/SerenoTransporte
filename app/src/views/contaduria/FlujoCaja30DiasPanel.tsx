import React, { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import {
  calcularEstadoPrestamoMutual,
  calcularIngresoViaje,
  formatearMonedaARS,
  proyectarFlujoCaja30Dias,
  sumarMesesIso,
  type AmbitoFiltroCaja,
} from '@sereno/core';
import { useSereno } from '../../store/serenoStore';

function sumarDiasIso(fechaIso: string, dias: number): string {
  const d = new Date(`${fechaIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Proyección de Flujo de Caja a 30 días para Administración (Empresa / Personal / Consolidado).
 */
export const FlujoCaja30DiasPanel: React.FC = () => {
  const { state, mesActivo, fechaOperativa } = useSereno();
  const [filtro, setFiltro] = useState<AmbitoFiltroCaja>('consolidado');
  const fechaInicio = fechaOperativa;
  const fechaFin = sumarDiasIso(fechaInicio, 30);
  const mesProximo = sumarMesesIso(mesActivo, 1);

  const flujo = useMemo(() => {
    const chequesPending = state.cheques.map((c) => ({
      id: c.id,
      tipo: c.tipo,
      ambito: c.ambito,
      fechaPago: c.fechaPago,
      montoCentavos: c.montoCentavos,
      estado: c.estado === 'endosado' ? ('cobrado' as const) : c.estado,
      contraparte: c.origenContraparte,
    }));

    const ingresosViajesPend = state.partes
      .filter((p) => p.fecha.startsWith(mesActivo))
      .reduce((acc, p) => {
        return (
          acc +
          p.viajes.reduce((va, v) => {
            const tar = state.tarifas.find((t) => t.empresaId === v.empresaId);
            if (!tar) return va;
            const litros = v.cargas.filter((c) => c.acidezOk).reduce((s, c) => s + c.litros, 0);
            return (
              va +
              calcularIngresoViaje(
                {
                  viajeId: v.id,
                  empresaId: v.empresaId,
                  recorridoId: v.recorridoId,
                  litrosCargados: litros,
                  kmRecorridos: v.kmRecorridos,
                },
                tar,
              )
            );
          }, 0)
        );
      }, 0);

    const escala = state.escalas.find((e) => e.mes === mesActivo) ?? state.escalas[0];
    const nominaEstimada =
      state.empleados.filter((e) => e.id !== 'cho-papa' && e.activo).length *
      (escala?.basicoCortaCentavos ?? 96000000);

    const cuotasMutuales = state.prestamosMutual
      .filter((p) => p.activo)
      .reduce((acc, p) => acc + calcularEstadoPrestamoMutual(p).proximaCuotaCentavos, 0);

    const compromisos = [
      {
        id: 'est-liq-fab',
        concepto: 'Liquidaciones lácteas estimadas a cobrar',
        ambito: 'empresa' as const,
        fechaEstimada: `${mesProximo}-10`,
        montoCentavos: ingresosViajesPend,
      },
      {
        id: 'est-sueldos',
        concepto: 'Nómina estimada choferes (primeros 5 días hábiles)',
        ambito: 'empresa' as const,
        fechaEstimada: `${mesProximo}-05`,
        montoCentavos: -nominaEstimada,
      },
      ...(cuotasMutuales > 0
        ? [
            {
              id: 'est-mutuales',
              concepto: 'Transferencia mensual cuotas de mutuales',
              ambito: 'empresa' as const,
              fechaEstimada: `${mesProximo}-06`,
              montoCentavos: -cuotasMutuales,
            },
          ]
        : []),
      ...state.gastosFijos
        .filter((gf) => gf.activo)
        .map((gf) => ({
          id: `gf-proj-${gf.id}`,
          concepto: `Gasto fijo: ${gf.nombre}`,
          ambito: gf.ambito,
          fechaEstimada: `${mesProximo}-${String(Math.min(25, gf.diaVencimiento)).padStart(2, '0')}`,
          montoCentavos: -gf.montoCentavos,
        })),
    ];

    return proyectarFlujoCaja30Dias({
      fechaInicioIso: fechaInicio,
      fechaFinIso: fechaFin,
      chequesPendientes: chequesPending,
      compromisos,
      saldoInicialCentavos: 0,
      filtroAmbito: filtro,
    });
  }, [state, filtro, fechaInicio, fechaFin, mesActivo, mesProximo]);

  const totalIn = flujo.ingresosChequesCentavos + flujo.ingresosLiquidacionesCentavos;
  const totalOut = flujo.egresosChequesCentavos + flujo.egresosCompromisosCentavos;
  const suma = totalIn + totalOut || 1;
  const pctIn = Math.round((totalIn / suma) * 100);

  return (
    <div className="card-classic p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-3">
        <div>
          <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--brand-primary)]" /> Flujo de Caja Proyectado
            (30 días · {fechaInicio} al {fechaFin})
          </h3>
          <p className="text-xs text-muted-classic">
            Cheques pendientes + liquidaciones estimadas + nómina + mutuales + gastos fijos.
          </p>
        </div>

        <div className="flex gap-1.5">
          {(
            [
              { id: 'consolidado', label: 'Consolidado' },
              { id: 'empresa', label: 'Solo Empresa' },
              { id: 'personal', label: 'Solo Personal' },
            ] as const
          ).map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => setFiltro(op.id)}
              className={`btn-classic min-h-0 py-1.5 px-3 text-xs ${
                filtro === op.id ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono-tabular">
        <div className="subcard-classic p-3">
          <div className="text-xs text-muted-classic">Ingresos proyectados</div>
          <div className="text-base font-bold text-[var(--success-text)] mt-0.5">
            {formatearMonedaARS(totalIn)}
          </div>
        </div>
        <div className="subcard-classic p-3">
          <div className="text-xs text-muted-classic">Cheques emitidos</div>
          <div className="text-base font-bold text-[var(--warning-text)] mt-0.5">
            −{formatearMonedaARS(flujo.egresosChequesCentavos)}
          </div>
        </div>
        <div className="subcard-classic p-3">
          <div className="text-xs text-muted-classic">Sueldos / Fijos / Mutuales</div>
          <div className="text-base font-bold text-[var(--danger-text)] mt-0.5">
            −{formatearMonedaARS(flujo.egresosCompromisosCentavos)}
          </div>
        </div>
        <div
          className={`p-3 rounded-md ${
            flujo.saldoNetoProyectadoCentavos < 0 ? 'tone-danger' : 'tone-success'
          }`}
        >
          <div className="text-xs font-medium">Saldo neto 30 días</div>
          <div className="text-base font-bold mt-0.5">
            {formatearMonedaARS(flujo.saldoNetoProyectadoCentavos)}
          </div>
        </div>
      </div>

      {/* Barra comparativa Ingresos vs Egresos */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs font-mono-tabular text-muted-classic">
          <span>Entradas ({pctIn}%)</span>
          <span>Salidas ({100 - pctIn}%)</span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-red-600/75 overflow-hidden flex">
          <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pctIn}%` }} />
        </div>
      </div>

      <div className="overflow-x-auto max-h-64">
        <table className="table-classic">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Ámbito</th>
              <th>Concepto</th>
              <th className="text-right">Movimiento</th>
              <th className="text-right">Saldo Acumulado</th>
            </tr>
          </thead>
          <tbody>
            {flujo.eventosOrdenados.map((ev, idx) => (
              <tr key={`${ev.fecha}-${idx}`} className="font-mono-tabular text-xs">
                <td>{ev.fecha}</td>
                <td className="uppercase text-[11px]">{ev.ambito}</td>
                <td className="font-sans">{ev.concepto}</td>
                <td
                  className={`text-right font-semibold ${
                    ev.montoCentavos >= 0
                      ? 'text-[var(--success-text)]'
                      : 'text-[var(--danger-text)]'
                  }`}
                >
                  {ev.montoCentavos >= 0 ? '+' : ''}
                  {formatearMonedaARS(ev.montoCentavos)}
                </td>
                <td className="text-right font-semibold">
                  {formatearMonedaARS(ev.saldoAcumuladoCentavos)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
