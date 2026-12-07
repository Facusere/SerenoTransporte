import React, { useState } from 'react';
import { Check, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { CargaTambo, ParteDiario, Tambo } from '../../types/models';
import { ImagenComprobante } from '../ui/ImagenComprobante';

interface SplitScreenComprobanteModalProps {
  parte: ParteDiario;
  choferNombre: string;
  camionPatente: string;
  tambos: Tambo[];
  onClose: () => void;
  onAprobar?: () => void;
  onDevolver?: (motivo: string) => void;
}

export const SplitScreenComprobanteModal: React.FC<SplitScreenComprobanteModalProps> = ({
  parte,
  choferNombre,
  camionPatente,
  tambos,
  onClose,
  onAprobar,
  onDevolver,
}) => {
  const todasLasCargas: CargaTambo[] = parte.viajes.flatMap((v) => v.cargas);
  const [indiceSeleccionado, setIndiceSeleccionado] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotacion, setRotacion] = useState(0);
  const [motivoDevolucion, setMotivoDevolucion] = useState('');
  const [mostrarDevolucion, setMostrarDevolucion] = useState(false);

  const cargaActual = todasLasCargas[indiceSeleccionado];
  const tamboMap = new Map(tambos.map((t) => [t.id, t]));
  const tamboActual = cargaActual ? tamboMap.get(cargaActual.tamboId) : undefined;
  const imagenSrc = cargaActual?.fotoRemitoUrl || cargaActual?.fotoTicketUrl;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Auditoría Split-Screen de Comprobantes"
    >
      <div className="card-classic w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <div>
            <h2 className="font-heading text-lg font-bold">
              Revisión de Comprobantes · {choferNombre} ({camionPatente})
            </h2>
            <p className="text-xs text-muted-classic font-mono-tabular">
              Fecha: {parte.fecha} · Estado: {parte.estado.toUpperCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar auditoría"
            className="btn-classic btn-secondary min-h-0 p-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Split-Screen */}
        <div className="grid grid-cols-1 lg:grid-cols-2 flex-1 overflow-y-auto">
          {/* Izquierda: Foto con Zoom y Rotación */}
          <div className="p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-[var(--border-default)] flex flex-col gap-3 bg-[var(--bg-subtle)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-mono-tabular uppercase text-secondary-classic font-semibold">
                Ticket / Remito {cargaActual ? `#${cargaActual.numeroRemito || 'S/N'}` : ''}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  aria-label="Alejar foto"
                  className="btn-classic btn-secondary min-h-0 px-2.5 py-1 text-xs"
                >
                  <ZoomOut className="w-3.5 h-3.5" /> −
                </button>
                <span className="font-mono-tabular text-xs px-1">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                  aria-label="Acercar foto"
                  className="btn-classic btn-secondary min-h-0 px-2.5 py-1 text-xs"
                >
                  <ZoomIn className="w-3.5 h-3.5" /> +
                </button>
                <button
                  type="button"
                  onClick={() => setRotacion((r) => (r + 90) % 360)}
                  aria-label="Rotar foto"
                  className="btn-classic btn-secondary min-h-0 px-2.5 py-1 text-xs"
                >
                  <RotateCw className="w-3.5 h-3.5" /> 90°
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-[260px] flex items-center justify-center overflow-auto rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              {imagenSrc ? (
                <ImagenComprobante
                  src={imagenSrc}
                  alt={`Comprobante ${cargaActual?.numeroRemito}`}
                  style={{
                    transform: `scale(${zoom}) rotate(${rotacion}deg)`,
                    transition: 'transform 150ms ease',
                  }}
                  className="max-w-full max-h-[380px] object-contain"
                />
              ) : (
                <p className="text-sm text-muted-classic">
                  Sin foto adjunta en esta parada.
                </p>
              )}
            </div>
          </div>

          {/* Derecha: Datos declarados por el chofer */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-classic">
              Cargas declaradas ({todasLasCargas.length})
            </div>

            <div className="space-y-2">
              {todasLasCargas.map((c, idx) => {
                const t = tamboMap.get(c.tamboId);
                const selected = idx === indiceSeleccionado;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setIndiceSeleccionado(idx);
                      setZoom(1);
                      setRotacion(0);
                    }}
                    className={`w-full text-left p-3 rounded-md border transition cursor-pointer ${
                      selected
                        ? 'tone-brand ring-1 ring-[var(--brand-primary)]'
                        : 'subcard-classic hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">
                        Tambo {t?.numeroTambo} — {t?.nombre}
                      </span>
                      <span className="font-mono-tabular text-base font-bold">
                        {c.litros.toLocaleString('es-AR')} L
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs font-mono-tabular text-muted-classic">
                      <span>Remito: {c.numeroRemito || '—'}</span>
                      <span className={c.temperaturaC > 5.5 ? 'text-red-600 font-semibold' : ''}>
                        Temp: {c.temperaturaC} °C
                      </span>
                      <span>Acidez: {c.acidezOk ? 'OK' : 'RECHAZADA'}</span>
                      <span>Método: {c.metodoMedicion}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {tamboActual && cargaActual && (
              <div className="subcard-classic p-3 text-xs space-y-1">
                <div className="font-semibold text-secondary-classic">
                  Comparativa histórica · Tambo {tamboActual.numeroTambo}
                </div>
                <div className="font-mono-tabular text-muted-classic">
                  Promedio habitual: {tamboActual.promedioLitrosHistorico.toLocaleString('es-AR')} L ·
                  Declarado: {cargaActual.litros.toLocaleString('es-AR')} L
                </div>
              </div>
            )}

            {mostrarDevolucion && onDevolver && (
              <div className="p-3.5 rounded-md tone-danger space-y-2.5">
                <label className="block text-xs font-semibold">
                  Motivo obligatorio para devolver al chofer
                </label>
                <input
                  type="text"
                  value={motivoDevolucion}
                  onChange={(e) => setMotivoDevolucion(e.target.value)}
                  placeholder="Ej: Los litros del ticket no coinciden con lo cargado"
                  className="input-classic w-full"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!motivoDevolucion.trim()}
                    onClick={() => {
                      onDevolver(motivoDevolucion);
                      onClose();
                    }}
                    className="btn-classic btn-danger px-4 text-xs"
                  >
                    Confirmar devolución
                  </button>
                  <button
                    type="button"
                    onClick={() => setMostrarDevolucion(false)}
                    className="btn-classic btn-secondary px-4 text-xs"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer acciones */}
        {(onAprobar || onDevolver) && parte.estado !== 'aprobado' && parte.estado !== 'bloqueado' && (
          <div className="px-5 py-3 border-t border-[var(--border-default)] bg-[var(--bg-subtle)] flex flex-wrap justify-end gap-2.5">
            {onDevolver && !mostrarDevolucion && (
              <button
                type="button"
                onClick={() => setMostrarDevolucion(true)}
                className="btn-classic btn-danger text-sm"
              >
                Devolver al Chofer
              </button>
            )}
            {onAprobar && (
              <button
                type="button"
                onClick={() => {
                  onAprobar();
                  onClose();
                }}
                className="btn-classic btn-success text-sm"
              >
                <Check className="w-4 h-4" /> Aprobar Parte
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
