import React, { useState } from 'react';
import { AlertTriangle, FileCheck2, Lock, LogOut, ShieldCheck, X } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';

interface ConformidadVialModalProps {
  obligatorio?: boolean;
  onClose?: () => void;
}

/**
 * Constancia digital de Seguridad Vial (Ley 24.449 / ART), uso de PIN personal,
 * conservación de remitos en papel y confidencialidad de datos (Ley 25.326).
 */
export const ConformidadVialModal: React.FC<ConformidadVialModalProps> = ({
  obligatorio = false,
  onClose,
}) => {
  const { perfilActual, aceptarConformidadVial, cerrarSesion } = useSereno();
  const yaAceptado = Boolean(perfilActual?.aceptoNormasVialesEn);
  const [acepto, setAcepto] = useState(yaAceptado);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acepto) {
      setError('Marcá la casilla de aceptación para continuar.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      const res = await aceptarConformidadVial();
      if (!res.ok) {
        setError(res.mensaje ?? 'No se pudo registrar la conformidad.');
        return;
      }
      if (!obligatorio) onClose?.();
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Normas de Seguridad Vial y Uso Digital"
    >
      <form
        onSubmit={(e) => void confirmar(e)}
        className="card-classic w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[var(--brand-primary)]" />
            Seguridad Vial y Condiciones de Uso
          </h2>
          {!obligatorio && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar conformidad vial"
              className="btn-classic btn-secondary min-h-0 p-1.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4 text-xs leading-relaxed">
          <div className="tone-warning rounded-md p-3 flex items-start gap-2.5 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Prohibición estricta al volante (Ley Nacional de Tránsito 24.449):</strong>{' '}
              esta aplicación solo puede utilizarse con el camión completamente detenido y el freno de
              estacionamiento colocado (playa de tambo, estación o planta).
            </span>
          </div>

          <ul className="space-y-2.5 text-secondary-classic">
            <li className="subcard-classic p-2.5 flex items-start gap-2">
              <Lock className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
              <span>
                <strong>PIN personal e intransferible:</strong> el acceso con tu usuario (@
                {perfilActual?.alias}) representa tu carga operativa declarada y no debe compartirse
                con terceros.
              </span>
            </li>
            <li className="subcard-classic p-2.5 flex items-start gap-2">
              <FileCheck2 className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
              <span>
                <strong>Remitos físicos y tickets originales:</strong> la foto en la app agiliza la
                revisión, pero los remitos lácteos firmados y comprobantes originales deben
                conservarse y entregarse en administración.
              </span>
            </li>
            <li className="subcard-classic p-2.5 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
              <span>
                <strong>Carácter estimativo y Ley 25.326:</strong> la información de jornadas y
                haberes en la app es de seguimiento operativo interno (no reemplaza el recibo oficial
                emitido en Holistor). Tus datos personales se resguardan bajo acceso restringido por
                rol conforme a la Ley 25.326.
              </span>
            </li>
          </ul>

          {yaAceptado && perfilActual?.aceptoNormasVialesEn ? (
            <div className="tone-success rounded-md p-3 font-semibold">
              Conformidad registrada el{' '}
              {new Date(perfilActual.aceptoNormasVialesEn).toLocaleDateString('es-AR')} · Recordá
              firmar además la constancia impresa en administración.
            </div>
          ) : (
            <label className="subcard-classic p-3 flex items-start gap-2.5 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={acepto}
                onChange={(e) => {
                  setAcepto(e.target.checked);
                  setError(null);
                }}
                className="w-4 h-4 mt-0.5 accent-[var(--brand-primary)]"
              />
              <span>
                He leído y acepto las normas de seguridad vial (Ley 24.449), el uso personal de mi
                PIN y la conservación de remitos originales.
              </span>
            </label>
          )}

          {error && (
            <div role="alert" className="tone-danger rounded-md p-2.5 font-semibold">
              {error}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {obligatorio && (
              <button
                type="button"
                onClick={cerrarSesion}
                className="btn-classic btn-secondary text-xs"
              >
                <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
              </button>
            )}
            {yaAceptado && !obligatorio ? (
              <button
                type="button"
                onClick={onClose}
                className="btn-classic btn-primary text-xs"
              >
                Entendido
              </button>
            ) : (
              <button
                type="submit"
                disabled={guardando || !acepto}
                className="btn-classic btn-primary text-xs"
              >
                {guardando ? 'Registrando...' : 'Confirmar conformidad digital'}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
