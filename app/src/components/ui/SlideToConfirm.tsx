import React, { useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { triggerHaptic } from '../../utils/haptics';

interface SlideToConfirmProps {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
}

/**
 * Confirmación deslizable antivibración (88 %) para evitar cierres accidentales en ruta.
 */
export const SlideToConfirm: React.FC<SlideToConfirmProps> = ({
  label,
  onConfirm,
  disabled = false,
}) => {
  const [progreso, setProgreso] = useState(0);
  const [confirmado, setConfirmado] = useState(false);

  const manejarCambio = (valor: number) => {
    if (disabled || confirmado) return;
    setProgreso(valor);
    if (valor >= 88) {
      setConfirmado(true);
      setProgreso(100);
      triggerHaptic([25, 40, 35]);
      onConfirm();
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative h-14 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted)] overflow-hidden flex items-center select-none">
        <div
          className="absolute inset-y-0 left-0 bg-emerald-600/20 transition-all"
          style={{ width: `${progreso}%` }}
        />
        <div className="relative z-10 w-full flex items-center justify-between px-3 pointer-events-none">
          <span className="inline-flex items-center gap-2 text-sm font-semibold">
            {confirmado ? (
              <Check className="w-5 h-5 text-[var(--success-text)]" />
            ) : (
              <span className="w-8 h-8 rounded-md bg-[var(--brand-primary)] text-white flex items-center justify-center">
                <ChevronRight className="w-4 h-4" />
              </span>
            )}
            {confirmado ? 'Parte enviado' : label}
          </span>
          <span className="font-mono-tabular text-xs text-muted-classic">{progreso}%</span>
        </div>
        <input
          type="range"
          aria-label={label}
          min={0}
          max={100}
          value={progreso}
          disabled={disabled || confirmado}
          onChange={(e) => manejarCambio(Number(e.target.value))}
          onMouseUp={() => {
            if (!confirmado && progreso < 88) setProgreso(0);
          }}
          onTouchEnd={() => {
            if (!confirmado && progreso < 88) setProgreso(0);
          }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
        />
      </div>
      {!disabled && !confirmado && (
        <button
          type="button"
          onClick={() => manejarCambio(92)}
          className="text-xs underline text-muted-classic hover:text-[var(--text-primary)]"
        >
          Confirmar por teclado (accesibilidad)
        </button>
      )}
    </div>
  );
};
