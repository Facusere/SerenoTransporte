import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2, Sparkles } from 'lucide-react';
import {
  calcularMargenMensualEmpresa,
  detectarCambioTarifaEnLiquidacion,
  formatearMonedaARS,
  pesosACentavos,
  seleccionarTarifaVigente,
  sumarMesesIso,
} from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import { parsearLiquidacionFabricaTexto } from '../../services/excelBackupService';

export const ConciliacionFabricaView: React.FC = () => {
  const {
    state,
    mesActivo,
    fechaOperativa,
    clonarTarifaConAumento,
    agregarTarifa,
    registrarConciliacionFabrica,
    registrarCobroFabrica,
    actualizarParametrosSistema,
  } = useSereno();

  const [empresaId, setEmpresaId] = useState(state.empresas[0].id);
  const mes = mesActivo;
  const proximoMesInicio = `${sumarMesesIso(mes, 1)}-01`;

  const [valorLechePesosInput, setValorLechePesosInput] = useState(() =>
    (state.parametros.valorLecheCentavos / 100).toFixed(2),
  );
  useEffect(() => {
    setValorLechePesosInput((state.parametros.valorLecheCentavos / 100).toFixed(2));
  }, [state.parametros.valorLecheCentavos]);

  const [textoLiq, setTextoLiq] = useState(
    '2026-11-22;3380;115;165000\n2026-11-23;4820;420;558000\n2026-11-24;6230;115;215000',
  );
  const [ordenPago, setOrdenPago] = useState('OP-2026-0842');
  const [medioCobro, setMedioCobro] = useState<'transferencia' | 'echeq' | 'mixto'>('echeq');
  const [montoCobroPesos, setMontoCobroPesos] = useState('900000');
  const [retIibbPesos, setRetIibbPesos] = useState('28000');
  const [retContribPesos, setRetContribPesos] = useState('10000');
  const [pctTarifaClone, setPctTarifaClone] = useState('6');
  const [mensaje, setMensaje] = useState<string | null>(null);

  const viajesPropios = useMemo(
    () =>
      state.partes
        .filter((p) => p.fecha.startsWith(mes))
        .flatMap((p) =>
          p.viajes
            .filter((v) => v.empresaId === empresaId)
            .map((v) => ({
              viajeId: v.id,
              empresaId: v.empresaId,
              recorridoId: v.recorridoId,
              litrosCargados: v.cargas.filter((c) => c.acidezOk).reduce((a, c) => a + c.litros, 0),
              litrosDescargados: v.descarga?.litrosDescargados ?? 0,
              kmRecorridos: v.kmRecorridos,
            })),
        ),
    [state.partes, mes, empresaId],
  );

  const margenModoTotal = calcularMargenMensualEmpresa({
    empresaId,
    viajes: viajesPropios,
    margenPermitidoPct: state.parametros.margenErrorPct,
    valorLecheCentavos: state.parametros.valorLecheCentavos,
    modo: 'total',
  });
  const margenModoExceso = calcularMargenMensualEmpresa({
    empresaId,
    viajes: viajesPropios,
    margenPermitidoPct: state.parametros.margenErrorPct,
    valorLecheCentavos: state.parametros.valorLecheCentavos,
    modo: 'exceso',
  });
  const margenMensual =
    state.parametros.modoCalculoMargen === 'exceso' ? margenModoExceso : margenModoTotal;

  const parsed = useMemo(() => parsearLiquidacionFabricaTexto(textoLiq), [textoLiq]);
  const tarifaActual =
    seleccionarTarifaVigente(
      state.tarifas,
      empresaId,
      viajesPropios[0]?.recorridoId ?? '',
      `${mes}-28`,
    ) ?? state.tarifas.find((t) => t.empresaId === empresaId);

  const deteccionTarifa = tarifaActual
    ? detectarCambioTarifaEnLiquidacion({
        liquidacionFabrica: {
          empresaId,
          totalFacturadoFabricaCentavos: parsed.totalMontoCentavos,
          totalLitrosFabrica: parsed.totalLitros,
          totalKmFabrica: parsed.totalKm,
        },
        viajesPropios,
        tarifaActual,
        fechaNuevaVigencia: `${mes}-01`,
      })
    : null;

  return (
    <div className="space-y-5">
      {/* Control de Margen Mensual 0.2% por Empresa */}
      <div className="card-classic p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-3">
          <div>
            <h3 className="font-heading text-base font-bold">
              Control Mensual de Margen {state.parametros.margenErrorPct}% y Tarifas ({mes})
            </h3>
            <p className="text-xs text-muted-classic">
              Evaluación mensual por empresa sobre litros cargados en tambo a valor leche actual.
            </p>
          </div>
          <select
            aria-label="Empresa a conciliar"
            value={empresaId}
            onChange={(e) => setEmpresaId(e.target.value)}
            className="input-classic"
          >
            {state.empresas.map((em) => (
              <option key={em.id} value={em.id}>
                {em.nombre} ({em.esquemaTarifa})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular text-xs">
          <div className="subcard-classic p-3">
            <div className="text-muted-classic">Cargados (tambos)</div>
            <div className="text-base font-bold text-[var(--success-text)] mt-0.5">
              {margenMensual.litrosCargadosTotal.toLocaleString('es-AR')} L
            </div>
          </div>
          <div className="subcard-classic p-3">
            <div className="text-muted-classic">Descargados (planta)</div>
            <div className="text-base font-bold mt-0.5">
              {margenMensual.litrosDescargadosTotal.toLocaleString('es-AR')} L
            </div>
          </div>
          <div
            className={`p-3 rounded-md ${
              margenMensual.superaMargen ? 'tone-danger' : 'tone-success'
            }`}
          >
            <div className="font-medium">Merma / % Mes</div>
            <div className="text-base font-bold mt-0.5">
              {margenMensual.diferenciaTotalLitros} L ({margenMensual.porcentajeDiferencia}%)
            </div>
          </div>
          <div className="subcard-classic p-3">
            <div className="text-muted-classic">Descuento esperado</div>
            <div className="text-base font-bold text-[var(--warning-text)] mt-0.5">
              {formatearMonedaARS(margenMensual.descuentoEsperadoCentavos)}
            </div>
          </div>
        </div>

        {/* Selector S40 (total vs exceso) + Valor leche de referencia */}
        <div
          className="subcard-classic p-3.5 space-y-2.5 text-xs"
          aria-label="Criterio S40 y valor leche"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-primary-classic">
                Criterio de descuento por merma (S40 — Verificar con liquidación real de fábrica)
              </div>
              <div className="text-muted-classic">
                Comparativa en vivo para validar si la planta descuenta el total faltante o solo el
                excedente sobre {state.parametros.margenErrorPct} %.
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor="valor-leche-input" className="text-muted-classic font-medium">
                Valor leche ($/L):
              </label>
              <input
                id="valor-leche-input"
                aria-label="Valor leche ($/L)"
                type="number"
                step="0.5"
                min="0"
                value={valorLechePesosInput}
                onChange={(e) => setValorLechePesosInput(e.target.value)}
                className="input-classic min-h-0 py-1 w-24 font-mono-tabular text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const centavos = pesosACentavos(Number(valorLechePesosInput) || 0);
                  actualizarParametrosSistema(
                    { valorLecheCentavos: centavos },
                    `Valor leche actualizado a ${formatearMonedaARS(centavos)}/L`,
                  );
                  setMensaje(
                    `Valor leche de referencia actualizado a ${formatearMonedaARS(centavos)}/L.`,
                  );
                }}
                className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
              >
                Guardar $/L
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-tabular">
            <button
              type="button"
              aria-pressed={state.parametros.modoCalculoMargen === 'total'}
              onClick={() => {
                actualizarParametrosSistema(
                  { modoCalculoMargen: 'total' },
                  'Criterio S40 cambiado a modo total',
                );
                setMensaje('Criterio de merma configurado en Modo Total.');
              }}
              className={`text-left p-2.5 rounded-md border transition-colors ${
                state.parametros.modoCalculoMargen === 'total'
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-tint)] font-semibold'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span>Modo Total (todo faltante si supera {state.parametros.margenErrorPct}%)</span>
                {state.parametros.modoCalculoMargen === 'total' && (
                  <span className="text-[11px] text-[var(--brand-primary)]">ACTIVO</span>
                )}
              </div>
              <div className="text-sm font-bold mt-1">
                {formatearMonedaARS(margenModoTotal.descuentoEsperadoCentavos)}
              </div>
            </button>

            <button
              type="button"
              aria-pressed={state.parametros.modoCalculoMargen === 'exceso'}
              onClick={() => {
                actualizarParametrosSistema(
                  { modoCalculoMargen: 'exceso' },
                  'Criterio S40 cambiado a modo exceso',
                );
                setMensaje('Criterio de merma configurado en Modo Exceso.');
              }}
              className={`text-left p-2.5 rounded-md border transition-colors ${
                state.parametros.modoCalculoMargen === 'exceso'
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-tint)] font-semibold'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span>Modo Exceso (solo excedente sobre {state.parametros.margenErrorPct}%)</span>
                {state.parametros.modoCalculoMargen === 'exceso' && (
                  <span className="text-[11px] text-[var(--brand-primary)]">ACTIVO</span>
                )}
              </div>
              <div className="text-sm font-bold mt-1">
                {formatearMonedaARS(margenModoExceso.descuentoEsperadoCentavos)}
              </div>
            </button>
          </div>
        </div>

        {/* Clonado de tarifa con porcentaje */}
        {tarifaActual && (
          <div className="subcard-classic p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-mono-tabular">
              Tarifa vigente ({tarifaActual.vigenteDesde}):{' '}
              {tarifaActual.esquema === 'por_recorrido'
                ? `${formatearMonedaARS(tarifaActual.valorPorRecorridoCentavos)} / recorrido`
                : `${formatearMonedaARS(tarifaActual.valorPorKmCentavos)}/km + ${formatearMonedaARS(
                    tarifaActual.valorPorLitroCentavos,
                  )}/L`}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.5"
                value={pctTarifaClone}
                onChange={(e) => setPctTarifaClone(e.target.value)}
                className="input-classic min-h-0 py-1.5 w-20 font-mono-tabular text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  clonarTarifaConAumento(
                    tarifaActual.id,
                    proximoMesInicio,
                    Number(pctTarifaClone) || 0,
                  );
                  setMensaje(`Tarifa clonada con +${pctTarifaClone}% desde ${proximoMesInicio}.`);
                }}
                className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
              >
                Clonar tarifa +{pctTarifaClone}%
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Conciliación de liquidación de planta + detector de cambio de tarifa */}
      <div className="card-classic p-5 space-y-3">
        <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-[var(--brand-primary)]" /> Conciliar Liquidación
          Mensual de Planta ({mes})
        </h3>
        <textarea
          rows={4}
          value={textoLiq}
          onChange={(e) => setTextoLiq(e.target.value)}
          placeholder="Fecha;Litros;Km;Monto$"
          className="input-classic w-full font-mono-tabular text-xs"
        />
        <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-mono-tabular">
          <span>
            Fábrica: <strong>{parsed.totalLitros.toLocaleString('es-AR')} L</strong> ·{' '}
            {formatearMonedaARS(parsed.totalMontoCentavos)} | Propio:{' '}
            <strong>{margenMensual.litrosCargadosTotal.toLocaleString('es-AR')} L</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              registrarConciliacionFabrica({
                empresaId,
                mes,
                litrosLiquidados: parsed.totalLitros,
                kmLiquidados: parsed.totalKm,
                montoBrutoCentavos: parsed.totalMontoCentavos,
                descuentoMermaCentavos: margenMensual.descuentoEsperadoCentavos,
                conciliada: true,
              });
              setMensaje('Conciliación mensual guardada.');
            }}
            className="btn-classic btn-success min-h-0 py-2 px-4 text-xs"
          >
            <CheckCircle2 className="w-4 h-4" /> Guardar conciliación
          </button>
        </div>

        {deteccionTarifa?.cambioDetectado && deteccionTarifa.tarifaSugerida && (
          <div className="tone-warning rounded-md p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Sparkles className="w-4 h-4" /> Variación de tarifa detectada (
              {deteccionTarifa.variacionPorcentual > 0 ? '+' : ''}
              {deteccionTarifa.variacionPorcentual}% respecto a tarifa actual)
            </span>
            <button
              type="button"
              onClick={() => {
                agregarTarifa(deteccionTarifa.tarifaSugerida!);
                setMensaje('Nueva tarifa detectada incorporada.');
              }}
              className="btn-classic btn-primary min-h-0 py-1.5 px-3 text-xs"
            >
              Actualizar tarifa
            </button>
          </div>
        )}
      </div>

      {/* Registro de Cobros y Retenciones IIBB/Contribuciones */}
      <div className="card-classic p-5 space-y-3">
        <h3 className="font-heading text-base font-bold">
          Registrar Cobro y Retenciones (IIBB / Contribuciones)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <input
            type="text"
            placeholder="Orden de pago"
            value={ordenPago}
            onChange={(e) => setOrdenPago(e.target.value)}
            className="input-classic font-mono-tabular"
          />
          <select
            value={medioCobro}
            onChange={(e) => setMedioCobro(e.target.value as 'transferencia' | 'echeq' | 'mixto')}
            className="input-classic"
          >
            <option value="echeq">e-Cheq</option>
            <option value="transferencia">Transferencia</option>
            <option value="mixto">Mixto</option>
          </select>
          <input
            type="number"
            placeholder="Neto cobrado $"
            value={montoCobroPesos}
            onChange={(e) => setMontoCobroPesos(e.target.value)}
            className="input-classic font-mono-tabular"
          />
          <input
            type="number"
            placeholder="Ret. IIBB $"
            value={retIibbPesos}
            onChange={(e) => setRetIibbPesos(e.target.value)}
            className="input-classic font-mono-tabular"
          />
          <input
            type="number"
            placeholder="Ret. Contrib. $"
            value={retContribPesos}
            onChange={(e) => setRetContribPesos(e.target.value)}
            className="input-classic font-mono-tabular"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            registrarCobroFabrica({
              liquidacionId: state.liquidacionesFabrica[0]?.id ?? 'manual',
              empresaId,
              fecha: fechaOperativa,
              ordenPago,
              medio: medioCobro,
              montoNetoCentavos: pesosACentavos(Number(montoCobroPesos) || 0),
              retencionIibbCentavos: pesosACentavos(Number(retIibbPesos) || 0),
              retencionContribucionesCentavos: pesosACentavos(Number(retContribPesos) || 0),
            });
            setMensaje(`Cobro ${ordenPago} registrado.`);
          }}
          className="btn-classic btn-primary text-xs"
        >
          Guardar cobro y retenciones
        </button>

        {mensaje && (
          <div className="tone-success rounded px-3 py-2 text-xs font-medium">{mensaje}</div>
        )}
      </div>
    </div>
  );
};
