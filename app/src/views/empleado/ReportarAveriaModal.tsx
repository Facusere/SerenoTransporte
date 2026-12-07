import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';
import { comprimirImagenCliente } from '../../services/fotoCompressionService';
import { guardarFotoEnIndexedDb } from '../../services/indexedDbFotoService';

interface ReportarAveriaModalProps {
  camionId: string;
  empleadoId: string;
  parteId?: string;
  onClose: () => void;
}

export const ReportarAveriaModal: React.FC<ReportarAveriaModalProps> = ({
  camionId,
  empleadoId,
  parteId,
  onClose,
}) => {
  const { state, reportarAveria } = useSereno();
  const camion = state.camiones.find((c) => c.id === camionId);

  const [categoria, setCategoria] = useState('Bomba / Cisterna Láctea');
  const [severidad, setSeveridad] = useState<'baja' | 'media' | 'alta'>('media');
  const [descripcion, setDescripcion] = useState('');
  const [fotoUrl, setFotoUrl] = useState<string | undefined>();

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!descripcion.trim()) return;
    reportarAveria({
      camionId,
      empleadoId,
      parteId,
      categoria,
      severidad,
      descripcion: descripcion.trim(),
      fotoUrl,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Reportar avería mecánica"
    >
      <form onSubmit={enviar} className="card-classic w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold text-[var(--danger-text)] inline-flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" /> Reportar Avería · {camion?.patente}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar avería"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-secondary-classic">
              Sistema afectado
            </label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="input-classic w-full"
            >
              <option>Bomba / Cisterna Láctea</option>
              <option>Frenos / Aire</option>
              <option>Neumáticos / Válvula</option>
              <option>Motor / Temperatura</option>
              <option>Sistema Eléctrico</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-secondary-classic">
              Estado en ruta
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'baja', label: 'Puede seguir' },
                  { id: 'media', label: 'Requiere taller' },
                  { id: 'alta', label: 'Detenido en ruta' },
                ] as const
              ).map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setSeveridad(op.id)}
                  className={`btn-classic min-h-[42px] text-xs ${
                    severidad === op.id ? 'tone-danger font-bold' : 'btn-secondary'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-secondary-classic">
              Descripción del inconveniente
            </label>
            <textarea
              rows={3}
              required
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Describí qué sucedió para coordinar asistencia o taller..."
              className="input-classic w-full"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-secondary-classic">
              Foto (opcional)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  const comp = await comprimirImagenCliente(f);
                  setFotoUrl(await guardarFotoEnIndexedDb(comp.dataUrl, 'averia'));
                }
              }}
              className="input-classic w-full text-xs py-2"
            />
          </div>

          <button type="submit" className="btn-classic btn-danger btn-cabina w-full">
            Enviar aviso de avería
          </button>
        </div>
      </form>
    </div>
  );
};
