import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';

interface PinConfirmModalProps {
  titulo: string;
  descripcion: string;
  onValidar: (pin: string) => boolean | Promise<boolean>;
  onClose: () => void;
}

/**
 * F5: Solicita PIN del Empleador para volver de Vista Chofer a Modo Empleador.
 */
export const PinConfirmModal: React.FC<PinConfirmModalProps> = ({
  titulo,
  descripcion,
  onValidar,
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerificando(true);
    try {
      const valido = await onValidar(pin);
      if (valido) {
        onClose();
      } else {
        setError('PIN incorrecto. Ingresá tu clave de Empleador.');
        setPin('');
      }
    } finally {
      setVerificando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <form onSubmit={enviar} className="card-classic w-full max-w-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
            <Lock className="w-5 h-5 text-[var(--brand-primary)]" /> {titulo}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancelar verificación de PIN"
            className="p-1.5 rounded hover:bg-[var(--bg-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-secondary-classic">{descripcion}</p>

        <div>
          <label htmlFor="pin-confirm-input" className="block text-xs font-semibold mb-1">
            PIN de Empleador
          </label>
          <input
            id="pin-confirm-input"
            type="password"
            inputMode="numeric"
            autoFocus
            value={pin}
            onChange={(e) => {
              setError(null);
              setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
            }}
            placeholder="••••"
            className="input-classic w-full text-center font-mono-tabular text-2xl tracking-[0.4em]"
          />
        </div>

        {error && (
          <div role="alert" className="p-2.5 rounded-md tone-danger text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-classic btn-secondary">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={pin.length < 4 || verificando}
            className="btn-classic btn-primary"
          >
            {verificando ? 'Verificando...' : 'Confirmar acceso'}
          </button>
        </div>
      </form>
    </div>
  );
};
