import React, { useState } from 'react';
import { ArrowLeftRight, ShieldAlert, X } from 'lucide-react';
import { evaluarEstadoCubierta } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import type { Camion, Cubierta } from '../../types/models';
import { SemaforoBadge } from '../ui/SemaforoBadge';
import { ChasisCubiertasEsquema } from './ChasisCubiertasEsquema';

interface CubiertasModalProps {
  camion: Camion;
  onClose: () => void;
}

export const CubiertasModal: React.FC<CubiertasModalProps> = ({ camion, onClose }) => {
  const { state, rotarCubiertas, actualizarMedicionCubierta } = useSereno();
  const hoyIso = new Date().toISOString().slice(0, 10);
  const cubiertasCamion = state.cubiertas.filter((c) => c.camionId === camion.id);

  const [seleccionada, setSeleccionada] = useState<Cubierta | null>(cubiertasCamion[0] ?? null);
  const [modoRotacionOrigen, setModoRotacionOrigen] = useState<Cubierta | null>(null);
  const [mmEdit, setMmEdit] = useState<string>(String(cubiertasCamion[0]?.profundidadMm ?? 10));
  const [dotEdit, setDotEdit] = useState<string>(cubiertasCamion[0]?.dot ?? '1824');
  const [recapEdit, setRecapEdit] = useState<number>(cubiertasCamion[0]?.recapados ?? 0);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const cubiertaViva =
    cubiertasCamion.find((c) => c.id === seleccionada?.id) ?? cubiertasCamion[0] ?? null;

  const seleccionarCubierta = (cub: Cubierta) => {
    if (modoRotacionOrigen) {
      if (modoRotacionOrigen.id === cub.id) {
        setModoRotacionOrigen(null);
        return;
      }
      const res = rotarCubiertas(camion.id, modoRotacionOrigen.id, cub.id);
      setMensaje({
        tipo: res.ok ? 'ok' : 'error',
        texto: res.ok
          ? `Rotadas ${modoRotacionOrigen.posicion} <-> ${cub.posicion}`
          : res.mensaje ?? 'Error de rotación',
      });
      setModoRotacionOrigen(null);
      return;
    }

    setSeleccionada(cub);
    setMmEdit(String(cub.profundidadMm));
    setDotEdit(cub.dot);
    setRecapEdit(cub.recapados);
    setMensaje(null);
  };

  const evalActual = cubiertaViva ? evaluarEstadoCubierta(cubiertaViva, hoyIso) : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Diagrama 22 cubiertas ${camion.patente}`}
    >
      <div className="card-classic w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <div>
            <h2 className="font-heading text-lg font-bold">
              Esquema 22 Cubiertas + 2 Auxilios · {camion.patente} ({camion.modelo})
            </h2>
            <p className="text-xs font-mono-tabular text-muted-classic">
              Odómetro sincronizado: {camion.odometroActualKm.toLocaleString('es-AR')} km ·{' '}
              {cubiertasCamion.length} posiciones activas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar cubiertas"
            className="btn-classic btn-secondary min-h-0 p-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4 sm:p-5 overflow-y-auto">
          <div className="lg:col-span-2 space-y-3">
            {modoRotacionOrigen && (
              <div className="p-3 rounded-md text-sm font-medium tone-warning">
                Modo rotación activo: seleccioná la posición destino para intercambiar con{' '}
                <strong>{modoRotacionOrigen.posicion}</strong> (o volvé a tocarla para cancelar).
              </div>
            )}
            {mensaje && (
              <div
                className={`p-3 rounded-md text-sm font-medium flex items-center gap-2 ${
                  mensaje.tipo === 'error' ? 'tone-danger' : 'tone-success'
                }`}
              >
                {mensaje.tipo === 'error' && <ShieldAlert className="w-4 h-4 shrink-0" />}
                {mensaje.texto}
              </div>
            )}

            <ChasisCubiertasEsquema
              cubiertas={cubiertasCamion}
              seleccionadaId={cubiertaViva?.id ?? null}
              onSeleccionar={seleccionarCubierta}
              fechaHoyIso={hoyIso}
            />
          </div>

          {cubiertaViva && evalActual && (
            <div className="subcard-classic p-4 space-y-4 h-fit">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] pb-2.5">
                <h3 className="font-heading text-base font-bold">
                  Posición {cubiertaViva.posicion}
                </h3>
                <SemaforoBadge estado={evalActual.semaforo} texto={evalActual.semaforo} />
              </div>

              <div className="text-xs font-mono-tabular space-y-1 text-secondary-classic">
                <div>Marca: {cubiertaViva.marca}</div>
                <div>Serie: {cubiertaViva.numeroSerie ?? 'S/D'}</div>
                <div>
                  Fabricación DOT {cubiertaViva.dot}:{' '}
                  {evalActual.semanaFabricacion
                    ? `Sem ${evalActual.semanaFabricacion} / ${evalActual.anioFabricacion} (${evalActual.edadAnios} años)`
                    : 'Inválido'}
                </div>
                <div>Km rodados: {cubiertaViva.kmAcumulados.toLocaleString('es-AR')} km</div>
              </div>

              {evalActual.motivos.length > 0 && (
                <ul className="text-xs tone-warning rounded-md p-2.5 list-disc pl-6 space-y-1">
                  {evalActual.motivos.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}

              <div className="space-y-2.5 pt-2 border-t border-[var(--border-default)]">
                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Dibujo (mm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={mmEdit}
                    onChange={(e) => setMmEdit(e.target.value)}
                    className="input-classic w-full font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Código DOT (SSAA)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={dotEdit}
                    onChange={(e) => setDotEdit(e.target.value)}
                    className="input-classic w-full font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Recapados
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={4}
                    value={recapEdit}
                    onChange={(e) => setRecapEdit(Number(e.target.value))}
                    className="input-classic w-full font-mono-tabular"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const res = actualizarMedicionCubierta(
                      cubiertaViva.id,
                      Number(mmEdit) || 0,
                      dotEdit,
                      recapEdit,
                    );
                    setMensaje({
                      tipo: res.ok ? 'ok' : 'error',
                      texto: res.ok
                        ? `Medición actualizada en ${cubiertaViva.posicion}`
                        : res.mensaje ?? 'Error',
                    });
                  }}
                  className="btn-classic btn-primary w-full text-sm mt-1"
                >
                  Guardar medición
                </button>

                <button
                  type="button"
                  onClick={() => setModoRotacionOrigen(cubiertaViva)}
                  className="btn-classic btn-secondary w-full text-sm"
                >
                  <ArrowLeftRight className="w-4 h-4" /> Rotar con otra posición
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
