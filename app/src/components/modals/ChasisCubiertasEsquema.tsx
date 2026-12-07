import React from 'react';
import { evaluarEstadoCubierta } from '@sereno/core';
import type { Cubierta } from '../../types/models';

interface ChasisCubiertasEsquemaProps {
  cubiertas: Cubierta[];
  seleccionadaId: string | null;
  onSeleccionar: (cubierta: Cubierta) => void;
  fechaHoyIso: string;
}

interface EjeConfig {
  codigo: string;
  titulo: string;
  izquierda: string[];
  derecha: string[];
  bloque: 'tractor' | 'cisterna' | 'auxilio';
}

const EJES_CHASIS: EjeConfig[] = [
  { codigo: 'E1', titulo: 'Tractor E1 · Direccional', izquierda: ['E1_IZQ'], derecha: ['E1_DER'], bloque: 'tractor' },
  {
    codigo: 'E2',
    titulo: 'Tractor E2 · Tracción',
    izquierda: ['E2_IZQ_EXT', 'E2_IZQ_INT'],
    derecha: ['E2_DER_INT', 'E2_DER_EXT'],
    bloque: 'tractor',
  },
  {
    codigo: 'E3',
    titulo: 'Tractor E3 · Apoyo',
    izquierda: ['E3_IZQ_EXT', 'E3_IZQ_INT'],
    derecha: ['E3_DER_INT', 'E3_DER_EXT'],
    bloque: 'tractor',
  },
  {
    codigo: 'C1',
    titulo: 'Cisterna C1',
    izquierda: ['C1_IZQ_EXT', 'C1_IZQ_INT'],
    derecha: ['C1_DER_INT', 'C1_DER_EXT'],
    bloque: 'cisterna',
  },
  {
    codigo: 'C2',
    titulo: 'Cisterna C2',
    izquierda: ['C2_IZQ_EXT', 'C2_IZQ_INT'],
    derecha: ['C2_DER_INT', 'C2_DER_EXT'],
    bloque: 'cisterna',
  },
  {
    codigo: 'C3',
    titulo: 'Cisterna C3',
    izquierda: ['C3_IZQ_EXT', 'C3_IZQ_INT'],
    derecha: ['C3_DER_INT', 'C3_DER_EXT'],
    bloque: 'cisterna',
  },
  { codigo: 'AUX', titulo: 'Porta-Auxilios (2)', izquierda: ['AUX_1'], derecha: ['AUX_2'], bloque: 'auxilio' },
];

export const ChasisCubiertasEsquema: React.FC<ChasisCubiertasEsquemaProps> = ({
  cubiertas,
  seleccionadaId,
  onSeleccionar,
  fechaHoyIso,
}) => {
  const porPos = new Map(cubiertas.map((c) => [c.posicion, c]));

  const estilosCubierta = (cub: Cubierta) => {
    const evalRes = evaluarEstadoCubierta(cub, fechaHoyIso);
    if (evalRes.semaforo === 'rojo') {
      return {
        card: 'tone-danger',
        barra: 'bg-red-600',
      };
    }
    if (evalRes.semaforo === 'amarillo') {
      return {
        card: 'tone-warning',
        barra: 'bg-amber-500',
      };
    }
    return {
      card: 'tone-success',
      barra: 'bg-emerald-600',
    };
  };

  const renderRueda = (pos: string) => {
    const cub = porPos.get(pos);
    if (!cub) return null;
    const isSelected = cub.id === seleccionadaId;
    const est = estilosCubierta(cub);
    const pctDibujo = Math.min(100, Math.max(8, Math.round((cub.profundidadMm / 14) * 100)));

    return (
      <button
        key={pos}
        type="button"
        onClick={() => onSeleccionar(cub)}
        className={`p-2 rounded-md border text-left transition min-w-[94px] cursor-pointer ${est.card} ${
          isSelected
            ? 'ring-2 ring-[var(--brand-primary)] ring-offset-1 ring-offset-[var(--bg-surface)] font-semibold shadow-sm'
            : 'hover:opacity-90'
        }`}
      >
        <div className="flex items-center justify-between gap-1 text-[11px] font-mono-tabular font-bold">
          <span>{pos}</span>
          <span>{cub.profundidadMm} mm</span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-black/10 overflow-hidden my-1.5">
          <div className={`h-full ${est.barra}`} style={{ width: `${pctDibujo}%` }} />
        </div>
        <div className="text-[10px] font-mono-tabular opacity-85 truncate">
          DOT {cub.dot} · {cub.recapados > 0 ? `R${cub.recapados}` : 'Orig'}
        </div>
      </button>
    );
  };

  return (
    <div className="subcard-classic p-4 space-y-3">
      {/* Cabina superior del Tractor */}
      <div className="max-w-xs mx-auto text-center py-2 px-4 rounded-t-xl tone-brand">
        <div className="text-xs font-semibold uppercase tracking-wider">
          ▲ Frente Cabina Tractor ▲
        </div>
      </div>

      {/* Ejes sobre bastidor */}
      <div className="space-y-2.5">
        {EJES_CHASIS.map((eje, idx) => (
          <React.Fragment key={eje.codigo}>
            {idx === 3 && (
              <div className="max-w-md mx-auto my-2 py-1.5 px-4 rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted)] text-center">
                <span className="font-mono-tabular text-[11px] font-semibold uppercase text-secondary-classic">
                  Plato de Enganche · Cisterna Térmica (12 Ruedas)
                </span>
              </div>
            )}
            <div className="card-classic p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-classic text-center mb-2">
                {eje.titulo}
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="flex justify-end gap-1.5 flex-wrap">
                  {eje.izquierda.map(renderRueda)}
                </div>

                {/* Puente central del eje */}
                <div className="flex flex-col items-center justify-center px-1">
                  <div className="w-8 sm:w-14 h-1.5 rounded bg-[var(--border-strong)]" />
                  <span className="font-mono-tabular text-[10px] font-semibold text-muted-classic mt-1">
                    {eje.codigo}
                  </span>
                </div>

                <div className="flex justify-start gap-1.5 flex-wrap">
                  {eje.derecha.map(renderRueda)}
                </div>
              </div>
            </div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
