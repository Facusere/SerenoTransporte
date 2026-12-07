import React from 'react';
import type { SemaforoEstado } from '@sereno/core';

interface SemaforoBadgeProps {
  estado: SemaforoEstado;
  texto: string;
}

export const SemaforoBadge: React.FC<SemaforoBadgeProps> = ({ estado, texto }) => {
  const estilos: Record<SemaforoEstado, { badge: string; dot: string }> = {
    verde: { badge: 'tone-success', dot: 'bg-emerald-600' },
    amarillo: { badge: 'tone-warning', dot: 'bg-amber-600' },
    rojo: { badge: 'tone-danger', dot: 'bg-red-600' },
  };

  const s = estilos[estado];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono-tabular text-xs font-semibold ${s.badge}`}
    >
      <span className={`w-2 h-2 rounded-full shrink-0 ${s.dot}`} />
      {texto}
    </span>
  );
};
