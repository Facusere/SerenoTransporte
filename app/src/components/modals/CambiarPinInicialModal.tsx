import React, { useState } from 'react';
import { KeyRound, LogOut, ShieldCheck, X } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';

interface CambiarPinInicialModalProps {
  obligatorio?: boolean;
  onClose?: () => void;
}

/**
 * Permite actualizar el PIN personal. En modo obligatorio (primer ingreso tras alta o reseteo),
 * bloquea el acceso hasta definir un PIN nuevo personal de 4 a 6 dígitos.
 */
export const CambiarPinInicialModal: React.FC<CambiarPinInicialModalProps> = ({
  obligatorio = false,
  onClose,
}) => {
  const { perfilActual, cambiarMiPin, cerrarSesion } = useSereno();
  const [pinActual, setPinActual] = useState('');
  const [pinNuevo, setPinNuevo] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOkMsg(null);

    if (!/^\d{4,6}$/.test(pinNuevo)) {
      setError('El nuevo PIN debe tener entre 4 y 6 números.');
      return;
    }
    if (pinNuevo !== confirmacion) {
      setError('La confirmación no coincide con el nuevo PIN.');
      return;
    }
    if (pinActual === pinNuevo) {
      setError('Elegí un PIN distinto al actual.');
      return;
    }

    setGuardando(true);
    try {
      const res = await cambiarMiPin(pinActual, pinNuevo);
      if (!res.ok) {
        setError(res.mensaje ?? 'No se pudo actualizar el PIN.');
        return;
      }
      setOkMsg(res.mensaje ?? 'PIN actualizado correctamente.');
      if (!obligatorio) {
        onClose?.();
      }
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={obligatorio ? 'Cambio obligatorio de PIN' : 'Cambiar mi PIN personal'}
    >
      <form onSubmit={(e) => void enviar(e)} className="card-classic w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[var(--brand-primary)]" />
            {obligatorio ? 'Definí tu PIN personal' : 'Cambiar PIN de acceso'}
          </h2>
          {!obligatorio && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar cambio de PIN"
              className="btn-classic btn-secondary min-h-0 p-1.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          <div className="tone-brand rounded-md p-3 text-xs flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {obligatorio
                ? `Hola ${perfilActual?.nombreVisible ?? ''}. Por seguridad, cambiá tu PIN inicial antes de comenzar a operar.`
                : `Cuenta @${perfilActual?.alias ?? ''}. Elegí un PIN personal de 4 a 6 dígitos.`}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="pin-actual-input" className="block text-xs font-semibold mb-1">
                PIN actual
              </label>
              <input
                id="pin-actual-input"
                type="password"
                inputMode="numeric"
                required
                value={pinActual}
                onChange={(e) => setPinActual(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                className="input-classic w-full font-mono-tabular text-lg tracking-[0.35em]"
              />
            </div>

            <div>
              <label htmlFor="pin-nuevo-input" className="block text-xs font-semibold mb-1">
                Nuevo PIN (4 a 6 dígitos)
              </label>
              <input
                id="pin-nuevo-input"
                type="password"
                inputMode="numeric"
                required
                value={pinNuevo}
                onChange={(e) => setPinNuevo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                className="input-classic w-full font-mono-tabular text-lg tracking-[0.35em]"
              />
            </div>

            <div>
              <label htmlFor="pin-confirm-nuevo-input" className="block text-xs font-semibold mb-1">
                Confirmar nuevo PIN
              </label>
              <input
                id="pin-confirm-nuevo-input"
                type="password"
                inputMode="numeric"
                required
                value={confirmacion}
                onChange={(e) => setConfirmacion(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                className="input-classic w-full font-mono-tabular text-lg tracking-[0.35em]"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="tone-danger rounded-md p-2.5 text-xs font-semibold">
              {error}
            </div>
          )}

          {okMsg && (
            <div className="tone-success rounded-md p-2.5 text-xs font-semibold">{okMsg}</div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {obligatorio ? (
              <button
                type="button"
                onClick={cerrarSesion}
                className="btn-classic btn-secondary text-xs"
              >
                <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
              </button>
            ) : (
              onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-classic btn-secondary text-xs"
                >
                  Cancelar
                </button>
              )
            )}
            <button
              type="submit"
              disabled={guardando || pinActual.length < 4 || pinNuevo.length < 4}
              className="btn-classic btn-primary text-xs"
            >
              {guardando ? 'Guardando...' : 'Actualizar PIN y continuar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
