import React, { useState } from 'react';
import { MessageSquareCode, X } from 'lucide-react';
import { parsearMensajeRutaWhatsApp } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';

interface ImportarRutaWhatsAppModalProps {
  onClose: () => void;
}

/**
 * Importador de mensaje de WhatsApp de planta láctea para actualizar orden de tambos.
 */
export const ImportarRutaWhatsAppModal: React.FC<ImportarRutaWhatsAppModalProps> = ({
  onClose,
}) => {
  const { state, aplicarCambioRecorridoWhatsApp } = useSereno();
  const [recorridoId, setRecorridoId] = useState(state.recorridos[0]?.id ?? '');
  const [mensaje, setMensaje] = useState(
    'Tambo 122 Don Pedro -> Tambo 104 La Esperanza -> Tambo 108 San José -> Tambo 115 El Ceibo',
  );

  const preview = parsearMensajeRutaWhatsApp(
    mensaje,
    state.tambos.map((t) => ({ id: t.id, numero: t.numeroTambo, nombre: t.nombre })),
  );

  const aplicar = () => {
    if (preview.tambosDetectados.length === 0 || !recorridoId) return;
    aplicarCambioRecorridoWhatsApp(
      recorridoId,
      preview.tambosDetectados.map((t) => t.id),
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Importar recorrido desde WhatsApp"
    >
      <div className="card-classic w-full max-w-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
            <MessageSquareCode className="w-5 h-5 text-[var(--brand-primary)]" /> Actualizar Ruta
            desde WhatsApp
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar importador WhatsApp"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-secondary-classic mb-1">
              Recorrido a actualizar
            </label>
            <select
              value={recorridoId}
              onChange={(e) => setRecorridoId(e.target.value)}
              className="input-classic w-full"
            >
              {state.recorridos.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-secondary-classic mb-1">
              Pegá el mensaje de la empresa
            </label>
            <textarea
              rows={4}
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              className="input-classic w-full font-mono-tabular text-xs"
            />
          </div>

          <div className="subcard-classic p-3.5 space-y-1.5">
            <div className="text-xs font-semibold text-[var(--success-text)]">
              Orden detectado ({preview.tambosDetectados.length} tambos):
            </div>
            <ol className="text-xs font-mono-tabular list-decimal pl-5 space-y-0.5">
              {preview.tambosDetectados.map((t) => (
                <li key={t.id}>
                  Tambo {t.numero} — {t.nombre}
                </li>
              ))}
            </ol>
            {preview.tokensNoReconocidos.length > 0 && (
              <div className="text-xs text-[var(--warning-text)] pt-1">
                Sin coincidencia: {preview.tokensNoReconocidos.join(', ')}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={preview.tambosDetectados.length === 0}
            onClick={aplicar}
            className="btn-classic btn-primary w-full"
          >
            Aplicar orden al recorrido
          </button>
        </div>
      </div>
    </div>
  );
};
