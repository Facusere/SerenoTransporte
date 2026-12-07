import React, { useState } from 'react';
import { Fuel, ScanText, X } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';
import { comprimirImagenCliente } from '../../services/fotoCompressionService';
import { guardarFotoEnIndexedDb } from '../../services/indexedDbFotoService';
import { extraerDatosDeImagenTicket } from '../../services/ocrImagenService';
import { StepperNumericInput } from '../../components/ui/StepperNumericInput';
import { TicketOcrVoiceBar } from './TicketOcrVoiceBar';

interface CargaCombustibleModalProps {
  camionId: string;
  empleadoId: string;
  parteId?: string;
  onClose: () => void;
}

export const CargaCombustibleModal: React.FC<CargaCombustibleModalProps> = ({
  camionId,
  empleadoId,
  parteId,
  onClose,
}) => {
  const { state, fechaOperativa, registrarCargaCombustible } = useSereno();
  const camion = state.camiones.find((c) => c.id === camionId);

  const [litros, setLitros] = useState(200);
  const [odometroKm, setOdometroKm] = useState(camion?.odometroActualKm ?? 200000);
  const [estacion, setEstacion] = useState('YPF Porteña');
  const [tanqueLleno, setTanqueLleno] = useState(true);
  const [fotoUrl, setFotoUrl] = useState<string | undefined>();
  const [avisoOcrFoto, setAvisoOcrFoto] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{
    rendimientoL100: number;
    superaUmbral: boolean;
  } | null>(null);

  const manejarFoto = async (file: File | undefined) => {
    if (!file) return;
    const comp = await comprimirImagenCliente(file);
    const refFoto = await guardarFotoEnIndexedDb(comp.dataUrl, 'gasoil');
    setFotoUrl(refFoto);

    // F6: Lectura automática sobre foto de ticket de gasoil
    const ocr = await extraerDatosDeImagenTicket({ file, dataUrl: comp.dataUrl });
    const cambios: string[] = [];
    if (ocr.datos.litros !== undefined) {
      setLitros(ocr.datos.litros);
      cambios.push(`${ocr.datos.litros} L`);
    }
    if (ocr.datos.odometroKm !== undefined) {
      setOdometroKm(ocr.datos.odometroKm);
      cambios.push(`${ocr.datos.odometroKm.toLocaleString('es-AR')} km`);
    }
    if (ocr.datos.estacion) {
      setEstacion(ocr.datos.estacion);
      cambios.push(ocr.datos.estacion);
    }
    setAvisoOcrFoto(
      cambios.length > 0
        ? `Lectura automática desde foto: ${cambios.join(' · ')}`
        : 'Foto guardada offline en IndexedDB.',
    );
  };

  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    const res = registrarCargaCombustible({
      camionId,
      empleadoId,
      parteId,
      fecha: fechaOperativa,
      litros,
      odometroKm,
      estacion,
      tanqueLleno,
      fotoTicketUrl: fotoUrl,
    });
    setResultado(res);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Registrar carga de combustible"
    >
      <div className="card-classic w-full max-w-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
            <Fuel className="w-5 h-5 text-[var(--brand-primary)]" /> Carga de Gasoil · {camion?.patente}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carga de gasoil"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <TicketOcrVoiceBar
            contexto="combustible"
            onDatosDetectados={(datos) => {
              if (datos.litros) setLitros(datos.litros);
              if (datos.odometroKm) setOdometroKm(datos.odometroKm);
              if (datos.estacion) setEstacion(datos.estacion);
            }}
          />

          {resultado ? (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-md ${
                  resultado.superaUmbral ? 'tone-danger' : 'tone-success'
                }`}
              >
                <div className="font-bold text-base font-mono-tabular">
                  Rendimiento calculado: {resultado.rendimientoL100} L / 100 km
                </div>
                <p className="text-xs mt-1">
                  {resultado.superaUmbral
                    ? 'Atención: supera el umbral de referencia de 38 L/100 km.'
                    : 'Consumo normal. Odómetro de flota y cubiertas actualizado correctamente.'}
                </p>
              </div>
              <button type="button" onClick={onClose} className="btn-classic btn-primary w-full">
                Volver a Cabina
              </button>
            </div>
          ) : (
            <form onSubmit={guardar} className="space-y-4">
              <StepperNumericInput
                label="Litros de gasoil"
                value={litros}
                onChange={setLitros}
                step={10}
                min={1}
                unit="L"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Odómetro actual (km)
                  </label>
                  <input
                    type="number"
                    value={odometroKm}
                    onChange={(e) => setOdometroKm(Number(e.target.value) || 0)}
                    className="input-classic w-full font-mono-tabular text-lg font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Estación de servicio
                  </label>
                  <select
                    value={estacion}
                    onChange={(e) => setEstacion(e.target.value)}
                    className="input-classic w-full"
                  >
                    <option value="YPF Porteña">YPF Porteña</option>
                    <option value="Shell Brinkmann">Shell Brinkmann</option>
                    <option value="Axion Freyre">Axion Freyre</option>
                    <option value="Otra estación en ruta">Otra estación en ruta</option>
                  </select>
                </div>
              </div>

              <label className="subcard-classic flex items-center gap-3 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tanqueLleno}
                  onChange={(e) => setTanqueLleno(e.target.checked)}
                  className="w-5 h-5 accent-[var(--brand-primary)]"
                />
                <span className="font-semibold text-sm">Tanque lleno</span>
              </label>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-secondary-classic">
                  Foto del ticket (opcional — lectura automática de litros y km)
                </label>
                <input
                  type="file"
                  aria-label="Foto ticket combustible"
                  accept="image/*"
                  onChange={(e) => void manejarFoto(e.target.files?.[0])}
                  className="input-classic w-full text-xs py-2"
                />
                {avisoOcrFoto && (
                  <div className="tone-brand rounded px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 w-full">
                    <ScanText className="w-3.5 h-3.5 shrink-0" /> {avisoOcrFoto}
                  </div>
                )}
              </div>

              <button type="submit" className="btn-classic btn-primary btn-cabina w-full text-base">
                Guardar carga de combustible
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
