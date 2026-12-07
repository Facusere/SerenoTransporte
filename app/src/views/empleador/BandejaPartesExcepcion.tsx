import React, { useMemo, useState } from 'react';
import { CheckCheck, Eye, RotateCcw } from 'lucide-react';
import { clasificarConfianzaParte } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import type { ParteDiario } from '../../types/models';
import { SplitScreenComprobanteModal } from '../../components/modals/SplitScreenComprobanteModal';

export const BandejaPartesExcepcion: React.FC = () => {
  const { state, aprobarParte, aprobarPartesLimpiosEnLote, devolverParte } = useSereno();
  const [filtro, setFiltro] = useState<'todos' | 'limpio' | 'alerta'>('todos');
  const [parteSplit, setParteSplit] = useState<ParteDiario | null>(null);
  const [motivoMsg, setMotivoMsg] = useState<Record<string, string>>({});
  const [bannerLote, setBannerLote] = useState<string | null>(null);

  const promedios = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of state.tambos) map[t.id] = t.promedioLitrosHistorico;
    return map;
  }, [state.tambos]);

  const empMap = new Map(state.empleados.map((e) => [e.id, e.nombre]));
  const camMap = new Map(state.camiones.map((c) => [c.id, c.patente]));

  const pendientes = state.partes
    .filter((p) => p.estado === 'enviado')
    .map((p) => {
      const clasif = clasificarConfianzaParte(
        {
          id: p.id,
          cargaTardia: p.cargaTardia,
          cargas: p.viajes.flatMap((v) => v.cargas),
          tambosSalteadosCount: p.viajes.reduce((acc, v) => acc + v.tambosSalteados.length, 0),
          descargas: p.viajes
            .filter((v) => v.descarga)
            .map((v) => ({
              litrosCargados: v.cargas
                .filter((c) => c.acidezOk)
                .reduce((acc, c) => acc + c.litros, 0),
              litrosDescargados: v.descarga?.litrosDescargados ?? 0,
            })),
        },
        promedios,
        state.parametros.margenErrorPct,
      );
      return { parte: p, clasif };
    })
    .sort((a, b) => {
      const peso = { critico: 0, observado: 1, limpio: 2 };
      return peso[a.clasif.nivel] - peso[b.clasif.nivel];
    });

  const limpiosCount = pendientes.filter((x) => x.clasif.aprobableEnLote).length;
  const filtrados = pendientes.filter((x) => {
    if (filtro === 'limpio') return x.clasif.nivel === 'limpio';
    if (filtro === 'alerta') return x.clasif.nivel !== 'limpio';
    return true;
  });

  return (
    <div className="card-classic p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-3">
        <div>
          <h3 className="font-heading text-base font-bold">
            Bandeja de Revisión por Excepción ({pendientes.length} sin revisar)
          </h3>
          <p className="text-xs text-muted-classic">
            Los partes con observaciones quedan priorizados arriba para revisión comparativa; los limpios se aprueban en lote.
          </p>
        </div>

        <button
          type="button"
          disabled={limpiosCount === 0}
          onClick={() => {
            const aprobados = aprobarPartesLimpiosEnLote();
            setBannerLote(`Se aprobaron ${aprobados} parte(s) sin observaciones.`);
          }}
          className="btn-classic btn-success text-xs"
        >
          <CheckCheck className="w-4 h-4" /> Aprobar {limpiosCount} partes limpios
        </button>
      </div>

      {bannerLote && (
        <div className="tone-success rounded-md px-3 py-2 text-xs font-medium">{bannerLote}</div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'todos', label: `Todos (${pendientes.length})` },
            { id: 'alerta', label: `Con Alerta (${pendientes.length - limpiosCount})` },
            { id: 'limpio', label: `Limpios (${limpiosCount})` },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFiltro(f.id)}
            className={`btn-classic min-h-0 py-1.5 px-3 text-xs ${
              filtro === f.id ? 'btn-primary' : 'btn-secondary'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtrados.length === 0 ? (
        <p className="text-sm text-[var(--success-text)] font-medium">
          No hay partes pendientes en esta categoría.
        </p>
      ) : (
        <div className="space-y-3">
          {filtrados.map(({ parte, clasif }) => {
            const litros = parte.viajes.reduce(
              (acc, v) => acc + v.cargas.filter((c) => c.acidezOk).reduce((s, c) => s + c.litros, 0),
              0,
            );
            const tono =
              clasif.nivel === 'critico'
                ? 'tone-danger'
                : clasif.nivel === 'observado'
                  ? 'tone-warning'
                  : 'subcard-classic';

            return (
              <div key={parte.id} className={`p-4 rounded-md border space-y-2.5 ${tono}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm">
                      {empMap.get(parte.empleadoId)} · {camMap.get(parte.camionId)}
                    </span>
                    <div className="text-xs font-mono-tabular opacity-85">
                      {parte.fecha} · {parte.horaInicio}–{parte.horaFin ?? '—'} ·{' '}
                      {litros.toLocaleString('es-AR')} L ·{' '}
                      {Math.max(0, parte.kmLlegada - parte.kmSalida)} km
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full border border-current text-[11px] font-mono-tabular font-semibold uppercase">
                    {clasif.nivel}
                  </span>
                </div>

                {clasif.motivos.length > 0 && (
                  <ul className="text-xs list-disc pl-5 space-y-0.5">
                    {clasif.motivos.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setParteSplit(parte)}
                    className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
                  >
                    <Eye className="w-3.5 h-3.5" /> Revisar Foto vs. Datos
                  </button>
                  <button
                    type="button"
                    onClick={() => aprobarParte(parte.id)}
                    className="btn-classic btn-success min-h-0 py-1.5 px-3 text-xs"
                  >
                    Aprobar
                  </button>
                  <input
                    type="text"
                    value={motivoMsg[parte.id] ?? ''}
                    onChange={(e) =>
                      setMotivoMsg((prev) => ({ ...prev, [parte.id]: e.target.value }))
                    }
                    placeholder="Motivo si devolvés..."
                    className="input-classic min-h-0 py-1.5 text-xs flex-1 min-w-[160px]"
                  />
                  <button
                    type="button"
                    disabled={!(motivoMsg[parte.id] ?? '').trim()}
                    onClick={() => devolverParte(parte.id, motivoMsg[parte.id] ?? '')}
                    className="btn-classic btn-danger min-h-0 py-1.5 px-3 text-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Devolver
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {parteSplit && (
        <SplitScreenComprobanteModal
          parte={parteSplit}
          choferNombre={empMap.get(parteSplit.empleadoId) ?? ''}
          camionPatente={camMap.get(parteSplit.camionId) ?? ''}
          tambos={state.tambos}
          onClose={() => setParteSplit(null)}
          onAprobar={() => aprobarParte(parteSplit.id)}
          onDevolver={(m) => devolverParte(parteSplit.id, m)}
        />
      )}
    </div>
  );
};
