import React, { useState } from 'react';
import { Calendar, DollarSign, FileText, Lock, ShieldCheck } from 'lucide-react';
import {
  calcularEstadoPrestamoMutual,
  calcularPagoReal,
  calcularReciboTeorico,
  calcularVariablesDesdePartes,
  construirResumenMesChofer,
  formatearMonedaARS,
  pesosACentavos,
  validarAdelantoConTope,
} from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import type { Empleado } from '../../types/models';

interface MiMesCompletoViewProps {
  empleado: Empleado;
}

/**
 * Resumen integral mensual del Chofer: calendario, partes, mutuales, adelantos y haberes
 * según nivelVisibilidadChofer (B | C | D).
 */
export const MiMesCompletoView: React.FC<MiMesCompletoViewProps> = ({ empleado }) => {
  const { state, mesActivo, setMesActivo, solicitarAdelanto, solicitarAusencia, solicitarCorreccionParte } =
    useSereno();
  const mesActual = mesActivo;

  const partesMes = state.partes.filter(
    (p) => p.empleadoId === empleado.id && p.fecha.startsWith(mesActual),
  );
  const ausenciasMes = state.ausencias.filter(
    (a) => a.empleadoId === empleado.id && a.fecha.startsWith(mesActual),
  );
  const escala = state.escalas.find((e) => e.mes === mesActual) ?? state.escalas[0];

  const vars = calcularVariablesDesdePartes({
    categoria: empleado.categoria,
    partesMes: partesMes.map((p) => ({
      id: p.id,
      fecha: p.fecha,
      horaInicio: p.horaInicio,
      horaFin: p.horaFin ?? p.horaInicio,
      esDomingo: p.esDomingo,
      esFeriado: p.esFeriado,
      kmRecorridos: p.viajes.reduce((acc, v) => acc + v.kmRecorridos, 0),
      estado: p.estado,
    })),
    ausenciasMes,
    incluirBorradoresOEnviados: true,
  });

  const reciboTeorico = calcularReciboTeorico(escala, empleado, vars);
  const adelantosMes = state.adelantos.filter(
    (a) => a.empleadoId === empleado.id && a.mesDescuento === mesActual,
  );
  const adelantosAprobadosCentavos = adelantosMes
    .filter((a) => a.estado === 'aprobado' || a.estado === 'descontado')
    .reduce((acc, a) => acc + a.montoCentavos, 0);

  const prestamosEmp = state.prestamosMutual.filter((p) => p.empleadoId === empleado.id && p.activo);
  const cuotasMesCentavos = prestamosEmp.reduce(
    (acc, p) => acc + calcularEstadoPrestamoMutual(p).proximaCuotaCentavos,
    0,
  );

  const liqEstado = state.liquidacionesEstado.find(
    (l) => l.mes === mesActual && l.empleadoId === empleado.id,
  );
  const pagoReal = calcularPagoReal(reciboTeorico, [
    ...(liqEstado?.ajustes ?? []),
    ...(adelantosAprobadosCentavos > 0
      ? [{ tipo: 'adelanto' as const, concepto: 'Adelantos mes', montoCentavos: -adelantosAprobadosCentavos }]
      : []),
    ...(cuotasMesCentavos > 0
      ? [{ tipo: 'cuota_mutual' as const, concepto: 'Cuotas mutuales', montoCentavos: -cuotasMesCentavos }]
      : []),
  ]);

  const cierreMes = state.cierresMensuales.find((c) => c.mes === mesActual);
  const litrosMes = partesMes.reduce(
    (acc, p) =>
      acc +
      p.viajes.reduce(
        (va, v) => va + v.cargas.filter((c) => c.acidezOk).reduce((ca, c) => ca + c.litros, 0),
        0,
      ),
    0,
  );
  const kmMes = partesMes.reduce((acc, p) => acc + Math.max(0, p.kmLlegada - p.kmSalida), 0);

  const resumen = construirResumenMesChofer({
    mes: mesActual,
    nivelVisibilidad: state.parametros.nivelVisibilidadChofer,
    diasTrabajados: new Set(partesMes.map((p) => p.fecha)).size,
    domingosTrabajados: vars.domingosTrabajados ?? 0,
    francosGozados: vars.francosGozados,
    vacacionesDias: ausenciasMes.filter((a) => a.aprobada && a.tipo === 'vacaciones').length,
    horasExtras50: vars.horasExtras50 ?? 0,
    horasExtras100: vars.horasExtras100 ?? 0,
    kmAcumulados: kmMes,
    litrosTransportados: litrosMes,
    adelantosMesCentavos: adelantosAprobadosCentavos,
    cuotasMutualesMesCentavos: cuotasMesCentavos,
    netoTeoricoCentavos: reciboTeorico.netoTeoricoCentavos,
    pagoRealCentavos: pagoReal.pagoRealCentavos,
    mesCerrado: cierreMes?.estado === 'cerrado',
  });

  const [montoAdelantoPesos, setMontoAdelantoPesos] = useState('50000');
  const [motivoAdelanto, setMotivoAdelanto] = useState('Gastos familiares');
  const [errorAdelanto, setErrorAdelanto] = useState<string | null>(null);
  const [fechaFranco, setFechaFranco] = useState(`${mesActual}-28`);
  const [tipoAusencia, setTipoAusencia] = useState<'franco' | 'vacaciones'>('franco');
  const [motivoCorreccion, setMotivoCorreccion] = useState('');
  const [parteCorreccionId, setParteCorreccionId] = useState<string | null>(null);

  const diasCalendario = Array.from({ length: 30 }, (_, i) => String(i + 1).padStart(2, '0'));
  const partePorFecha = new Map(partesMes.map((p) => [p.fecha.slice(0, 10), p]));
  const ausenciaPorFecha = new Map(ausenciasMes.map((a) => [a.fecha, a]));

  const pedirAdelanto = (e: React.FormEvent) => {
    e.preventDefault();
    const montoC = pesosACentavos(Number(montoAdelantoPesos) || 0);
    const val = validarAdelantoConTope({
      montoSolicitadoCentavos: montoC,
      adelantosPreviosMesCentavos: adelantosAprobadosCentavos,
      netoTeoricoCentavos: reciboTeorico.netoTeoricoCentavos,
      topePct: state.parametros.topeAdelantoPct,
    });
    if (!val.aprobadoPorTope) {
      setErrorAdelanto(val.motivo ?? 'Supera el tope permitido');
      return;
    }
    setErrorAdelanto(null);
    solicitarAdelanto({
      empleadoId: empleado.id,
      fecha: `${mesActual}-25`,
      mesDescuento: mesActual,
      montoCentavos: montoC,
      cantidadCuotas: 1,
      motivo: motivoAdelanto,
    });
  };

  return (
    <div className="space-y-5">
      {/* Encabezado y Selector de Mes */}
      <div className="card-classic p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-3">
          <div>
            <h2 className="font-heading text-xl font-bold">
              Mi Mes Completo · {empleado.nombre}
            </h2>
            <p className="text-xs text-muted-classic">
              Seguimiento de jornadas, francos, adelantos, mutuales y haberes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="mi-mes-selector" className="text-xs font-semibold text-secondary-classic">
              Período:
            </label>
            <input
              id="mi-mes-selector"
              type="month"
              value={mesActivo}
              onChange={(e) => {
                if (e.target.value) {
                  setMesActivo(e.target.value);
                  setFechaFranco(`${e.target.value}-28`);
                }
              }}
              className="input-classic min-h-0 py-1.5 text-xs font-mono-tabular"
            />
          </div>
        </div>

        {/* KPIs del Mes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="subcard-classic p-3">
            <div className="text-xs text-muted-classic">Días / Domingos</div>
            <div className="font-mono-tabular text-lg font-bold mt-0.5">
              {resumen.diasTrabajados} d · {resumen.domingosTrabajados} dom
            </div>
          </div>
          <div className="subcard-classic p-3">
            <div className="text-xs text-muted-classic">Francos gozados</div>
            <div className="font-mono-tabular text-lg font-bold text-emerald-700 mt-0.5">
              {resumen.francosGozados} / {resumen.francosMensualesObjetivo}
            </div>
          </div>
          <div className="subcard-classic p-3">
            <div className="text-xs text-muted-classic">Horas extras 50%</div>
            <div className="font-mono-tabular text-lg font-bold mt-0.5">{resumen.horasExtras50} hs</div>
          </div>
          <div className="subcard-classic p-3">
            <div className="text-xs text-muted-classic">Km y Litros</div>
            <div className="font-mono-tabular text-base font-bold mt-0.5">
              {resumen.kmAcumulados.toLocaleString('es-AR')} km ·{' '}
              {(resumen.litrosTransportados / 1000).toFixed(1)}k L
            </div>
          </div>
        </div>
      </div>

      {/* Haberes según nivel de visibilidad */}
      <div className="card-classic p-4 sm:p-5 space-y-3">
        <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-[var(--brand-primary)]" /> Resumen de Haberes y
          Descuentos
        </h3>
        {resumen.nivelVisibilidad === 'B' ? (
          <div className="subcard-classic p-3.5 text-sm text-muted-classic flex items-center gap-2.5">
            <Lock className="w-4 h-4 shrink-0" />
            Modo Operativo (Nivel B): montos salariales visibles exclusivamente en administración.
            Adelantos aprobados del mes: {formatearMonedaARS(resumen.adelantosMesCentavos)}.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="subcard-classic p-3.5">
              <div className="text-xs text-muted-classic">Neto Teórico Estimado</div>
              <div className="font-mono-tabular text-lg font-bold mt-0.5">
                {resumen.netoTeoricoEstimadoCentavos !== null
                  ? formatearMonedaARS(resumen.netoTeoricoEstimadoCentavos)
                  : 'Oculto'}
              </div>
            </div>
            <div className="subcard-classic p-3.5">
              <div className="text-xs text-muted-classic">Adelantos y Mutuales</div>
              <div className="font-mono-tabular text-lg font-bold text-amber-700 mt-0.5">
                −{formatearMonedaARS(resumen.adelantosMesCentavos + resumen.cuotasMutualesMesCentavos)}
              </div>
            </div>
            <div className="subcard-classic p-3.5 tone-success">
              <div className="text-xs font-medium">Pago Real Estimado</div>
              <div className="font-mono-tabular text-lg font-bold mt-0.5">
                {resumen.pagoRealEstimadoCentavos !== null
                  ? formatearMonedaARS(resumen.pagoRealEstimadoCentavos)
                  : 'Disponible al cerrar mes'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Calendario del Mes */}
      <div className="card-classic p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--brand-primary)]" /> Calendario de Jornadas (
            {mesActual})
          </h3>
          <div className="flex items-center gap-3 text-[11px] text-muted-classic">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" /> Día común
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> Domingo
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" /> Franco / Vac.
            </span>
          </div>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 gap-1.5">
          {diasCalendario.map((dia) => {
            const fecha = `${mesActual}-${dia}`;
            const p = partePorFecha.get(fecha);
            const a = ausenciaPorFecha.get(fecha);
            let cls =
              'border border-[var(--border-default)] bg-[var(--bg-subtle)] text-muted-classic';
            let tag = '';
            if (a) {
              cls = 'tone-brand font-semibold';
              tag = a.tipo === 'franco' ? 'FR' : 'VAC';
            } else if (p) {
              cls = p.esDomingo ? 'tone-warning font-semibold' : 'tone-success font-semibold';
              tag = p.estado.slice(0, 3).toUpperCase();
            }
            return (
              <div key={fecha} className={`p-2 rounded text-center font-mono-tabular ${cls}`}>
                <div className="text-sm font-bold">{dia}</div>
                <div className="text-[10px]">{tag || '—'}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mis Partes y Solicitudes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-classic p-4 sm:p-5 space-y-3">
          <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
            <FileText className="w-4 h-4 text-[var(--brand-primary)]" /> Mis Partes ({partesMes.length})
          </h3>
          {partesMes.length === 0 ? (
            <div className="subcard-classic p-4 text-xs text-muted-classic">
              Sin partes cargados en {mesActual}.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {partesMes.map((p) => {
                const lts = p.viajes.reduce(
                  (acc, v) => acc + v.cargas.reduce((s, c) => s + c.litros, 0),
                  0,
                );
                return (
                  <div key={p.id} className="subcard-classic p-3 space-y-1">
                    <div className="flex justify-between font-mono-tabular text-sm font-semibold">
                      <span>{p.fecha}</span>
                      <span className="uppercase text-xs px-2 py-0.5 rounded tone-brand">
                        {p.estado}
                      </span>
                    </div>
                    <div className="text-xs font-mono-tabular text-muted-classic">
                      {p.horaInicio}–{p.horaFin ?? 'activo'} · {lts.toLocaleString('es-AR')} L ·{' '}
                      {Math.max(0, p.kmLlegada - p.kmSalida)} km
                    </div>
                    {p.motivoDevolucion && (
                      <div className="tone-danger rounded px-2 py-1 text-xs font-medium mt-1">
                        Observación de Dirección: {p.motivoDevolucion}
                      </div>
                    )}
                    {(p.estado === 'enviado' || p.estado === 'aprobado') && (
                      <button
                        type="button"
                        onClick={() => setParteCorreccionId(p.id)}
                        className="text-xs font-medium text-[var(--brand-soft-text)] underline cursor-pointer"
                      >
                        Solicitar corrección
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {parteCorreccionId && (
            <div className="tone-brand rounded-md p-3 space-y-2">
              <div className="text-xs font-semibold">Motivo de corrección</div>
              <input
                type="text"
                value={motivoCorreccion}
                onChange={(e) => setMotivoCorreccion(e.target.value)}
                placeholder="Ej: Faltó anotar demora por espera en tambo"
                className="input-classic w-full text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (motivoCorreccion.trim()) {
                      solicitarCorreccionParte(parteCorreccionId, empleado.id, motivoCorreccion);
                      setMotivoCorreccion('');
                      setParteCorreccionId(null);
                    }
                  }}
                  className="btn-classic btn-primary min-h-0 py-1.5 px-3 text-xs"
                >
                  Enviar pedido
                </button>
                <button
                  type="button"
                  onClick={() => setParteCorreccionId(null)}
                  className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Adelantos, Mutual y Pedido de Franco */}
        <div className="space-y-4">
          <div className="card-classic p-4 sm:p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">
              Préstamos de Mutual ({prestamosEmp.length})
            </h3>
            {prestamosEmp.length === 0 ? (
              <p className="text-xs text-muted-classic">Sin créditos activos en mutuales.</p>
            ) : (
              prestamosEmp.map((pr) => {
                const st = calcularEstadoPrestamoMutual(pr);
                return (
                  <div
                    key={pr.id}
                    className="subcard-classic p-3 text-xs font-mono-tabular flex justify-between items-center"
                  >
                    <div>
                      <div className="font-bold text-sm">{st.mutual}</div>
                      <div className="text-muted-classic">{st.etiquetaProgreso}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-amber-700">
                        Cuota: {formatearMonedaARS(st.proximaCuotaCentavos)}
                      </div>
                      <div className="text-muted-classic">
                        Saldo: {formatearMonedaARS(st.saldoRestanteCentavos)}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={pedirAdelanto} className="card-classic p-4 sm:p-5 space-y-2.5">
            <h4 className="font-heading text-base font-bold">
              Solicitar Adelanto (Tope {state.parametros.topeAdelantoPct}%)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="number"
                value={montoAdelantoPesos}
                onChange={(e) => setMontoAdelantoPesos(e.target.value)}
                placeholder="Pesos $"
                className="input-classic font-mono-tabular"
              />
              <input
                type="text"
                value={motivoAdelanto}
                onChange={(e) => setMotivoAdelanto(e.target.value)}
                placeholder="Motivo breve"
                className="input-classic"
              />
            </div>
            {errorAdelanto && (
              <div className="tone-danger rounded px-2.5 py-1.5 text-xs font-medium">
                {errorAdelanto}
              </div>
            )}
            <button type="submit" className="btn-classic btn-primary w-full text-sm">
              Solicitar adelanto
            </button>
          </form>

          <div className="card-classic p-4 sm:p-5 space-y-2.5">
            <h4 className="font-heading text-base font-bold">Solicitar Franco / Vacaciones</h4>
            <div className="flex flex-wrap gap-2">
              <input
                type="date"
                value={fechaFranco}
                onChange={(e) => setFechaFranco(e.target.value)}
                className="input-classic flex-1 font-mono-tabular"
              />
              <select
                value={tipoAusencia}
                onChange={(e) => setTipoAusencia(e.target.value as 'franco' | 'vacaciones')}
                className="input-classic"
              >
                <option value="franco">Franco</option>
                <option value="vacaciones">Vacaciones</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  solicitarAusencia({
                    empleadoId: empleado.id,
                    fecha: fechaFranco,
                    tipo: tipoAusencia,
                  })
                }
                className="btn-classic btn-secondary px-4 text-sm"
              >
                Solicitar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Aviso legal fijo LCT / CCT 40/89 + Ley 25.326 */}
      <footer
        role="note"
        aria-label="Aviso legal de haberes"
        className="card-classic p-4 text-xs text-secondary-classic flex items-start gap-2.5 border-l-4 border-l-[var(--brand-primary)]"
      >
        <ShieldCheck className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Carácter estimativo e interno (LCT 20.744 / CCT 40/89):</strong> Resumen operativo
          interno y estimativo. No constituye recibo de haberes ni liquidación final, los cuales se
          emiten exclusivamente por las vías legales correspondientes (Holistor / Libro de Sueldos
          Digital). Tratamiento confidencial de datos conforme Ley 25.326.
        </p>
      </footer>
    </div>
  );
};
