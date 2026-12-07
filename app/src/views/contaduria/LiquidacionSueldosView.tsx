import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Copy,
  CreditCard,
  Edit3,
  FileText,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  calcularEstadoPrestamoMutual,
  calcularPagoReal,
  calcularReciboTeorico,
  calcularVariablesDesdePartes,
  centavosAPesos,
  evaluarTopeRetencionesLct,
  formatearMonedaARS,
  generarLineasHolistor,
  generarPlanCuotas,
  pesosACentavos,
  sumarMesesIso,
} from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import type { Empleado, EscalaSalarialMensual } from '../../types/models';
import {
  ConstanciasLegalesModal,
  type DetalleDescuentoConstancia,
} from '../../components/modals/ConstanciasLegalesModal';

export const LiquidacionSueldosView: React.FC = () => {
  const {
    state,
    mesActivo,
    guardarEstadoLiquidacion,
    clonarEscalaSalarialMes,
    actualizarEscalaSalarial,
    registrarPrestamoMutual,
    registrarPagoCuotaMutual,
    registrarAdelantoEnCuotas,
  } = useSereno();

  const mes = mesActivo;
  const mesSiguiente = sumarMesesIso(mes, 1);

  const [pctParitaria, setPctParitaria] = useState('5');
  const [avisoEscala, setAvisoEscala] = useState<string | null>(null);
  const [editandoEscala, setEditandoEscala] = useState(false);
  const [holistorEmpId, setHolistorEmpId] = useState<string | null>(null);
  const [copiadoHolistor, setCopiadoHolistor] = useState(false);
  const [constanciaLct, setConstanciaLct] = useState<{
    empleado: Empleado;
    detalle?: DetalleDescuentoConstancia;
  } | null>(null);

  const escala = state.escalas.find((e) => e.mes === mes) ?? state.escalas[0];

  // F1: Estado del editor individual de la escala FEDCAM
  const [escalaDraft, setEscalaDraft] = useState({
    basicoCorta: String(centavosAPesos(escala.basicoCortaCentavos)),
    basicoLarga: String(centavosAPesos(escala.basicoLargaCentavos)),
    km423: String(centavosAPesos(escala.tarifaKm423RemunerativoCentavos)),
    km424: String(centavosAPesos(escala.tarifaKm424NoRemunerativoCentavos)),
    comida: String(centavosAPesos(escala.valorComidaUnidadCentavos)),
    viatico: String(centavosAPesos(escala.valorViaticoUnidadCentavos)),
    domingo: String(centavosAPesos(escala.valorDomingoCentavos)),
    francoNoGozado: String(centavosAPesos(escala.valorFrancoNoGozadoCentavos)),
    cuotaSindicalFija: String(centavosAPesos(escala.cuotaAfiliacionFijaCentavos)),
  });

  useEffect(() => {
    setEscalaDraft({
      basicoCorta: String(centavosAPesos(escala.basicoCortaCentavos)),
      basicoLarga: String(centavosAPesos(escala.basicoLargaCentavos)),
      km423: String(centavosAPesos(escala.tarifaKm423RemunerativoCentavos)),
      km424: String(centavosAPesos(escala.tarifaKm424NoRemunerativoCentavos)),
      comida: String(centavosAPesos(escala.valorComidaUnidadCentavos)),
      viatico: String(centavosAPesos(escala.valorViaticoUnidadCentavos)),
      domingo: String(centavosAPesos(escala.valorDomingoCentavos)),
      francoNoGozado: String(centavosAPesos(escala.valorFrancoNoGozadoCentavos)),
      cuotaSindicalFija: String(centavosAPesos(escala.cuotaAfiliacionFijaCentavos)),
    });
  }, [escala]);

  // F1: Estado por empleado para nuevos ajustes manuales de Pago Real
  const [nuevoAjusteEmp, setNuevoAjusteEmp] = useState<
    Record<
      string,
      { tipo: 'aguinaldo_adicional' | 'otro'; concepto: string; montoPesos: string }
    >
  >({});

  // F7: Alta Préstamo de Mutual & Adelantos en Cuotas
  const choferes = state.empleados.filter((e) => e.id !== 'cho-papa' && e.activo);
  const [mutEmpId, setMutEmpId] = useState(choferes[0]?.id ?? '');
  const [mutNombre, setMutNombre] = useState('Mutual SanCor');
  const [mutGarante, setMutGarante] = useState('Transporte Sereno');
  const [mutTotalPesos, setMutTotalPesos] = useState('300000');
  const [mutCuotas, setMutCuotas] = useState('6');

  const [advEmpId, setAdvEmpId] = useState(choferes[0]?.id ?? '');
  const [advTotalPesos, setAdvTotalPesos] = useState('120000');
  const [advCuotas, setAdvCuotas] = useState('3');
  const [advMotivo, setAdvMotivo] = useState('Adelanto programado en cuotas');
  const [avisoF7, setAvisoF7] = useState<string | null>(null);

  const guardarEscalaEditada = (e: React.FormEvent) => {
    e.preventDefault();
    const actualizada: EscalaSalarialMensual = {
      ...escala,
      mes,
      basicoCortaCentavos: pesosACentavos(Number(escalaDraft.basicoCorta) || 0),
      basicoLargaCentavos: pesosACentavos(Number(escalaDraft.basicoLarga) || 0),
      tarifaKm423RemunerativoCentavos: pesosACentavos(Number(escalaDraft.km423) || 0),
      tarifaKm424NoRemunerativoCentavos: pesosACentavos(Number(escalaDraft.km424) || 0),
      valorComidaUnidadCentavos: pesosACentavos(Number(escalaDraft.comida) || 0),
      valorViaticoUnidadCentavos: pesosACentavos(Number(escalaDraft.viatico) || 0),
      valorDomingoCentavos: pesosACentavos(Number(escalaDraft.domingo) || 0),
      valorFrancoNoGozadoCentavos: pesosACentavos(Number(escalaDraft.francoNoGozado) || 0),
      cuotaAfiliacionFijaCentavos: pesosACentavos(Number(escalaDraft.cuotaSindicalFija) || 0),
    };
    actualizarEscalaSalarial(actualizada);
    setAvisoEscala(`Escala salarial ${mes} actualizada manualmente.`);
    setEditandoEscala(false);
  };

  const liquidarEmpleado = (emp: (typeof state.empleados)[number]) => {
    const partesMes = state.partes.filter(
      (p) => p.empleadoId === emp.id && p.fecha.startsWith(mes),
    );
    const ausenciasMes = state.ausencias.filter(
      (a) => a.empleadoId === emp.id && a.fecha.startsWith(mes),
    );

    const autoVars = calcularVariablesDesdePartes({
      categoria: emp.categoria,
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
      incluirBorradoresOEnviados: false,
    });

    const estadoGuardado = state.liquidacionesEstado.find(
      (l) => l.mes === mes && l.empleadoId === emp.id,
    );
    const varsFinales = {
      ...autoVars,
      ...(estadoGuardado?.overridesVariables ?? {}),
    };

    const recibo = calcularReciboTeorico(escala, emp, varsFinales);
    const adelantosEmp = state.adelantos
      .filter(
        (a) =>
          a.empleadoId === emp.id &&
          a.mesDescuento === mes &&
          (a.estado === 'aprobado' || a.estado === 'descontado'),
      )
      .reduce((acc, a) => acc + a.montoCentavos, 0);

    const mutualesEmp = state.prestamosMutual
      .filter((p) => p.empleadoId === emp.id && p.activo)
      .reduce((acc, p) => acc + calcularEstadoPrestamoMutual(p).proximaCuotaCentavos, 0);

    const completo = calcularPagoReal(recibo, [
      ...(estadoGuardado?.ajustes ?? []),
      ...(adelantosEmp > 0
        ? [{ tipo: 'adelanto' as const, concepto: 'Adelantos mes', montoCentavos: -adelantosEmp }]
        : []),
      ...(mutualesEmp > 0
        ? [
            {
              tipo: 'cuota_mutual' as const,
              concepto: 'Cuotas mutuales',
              montoCentavos: -mutualesEmp,
            },
          ]
        : []),
    ]);

    return { emp, varsFinales, recibo, completo, estadoGuardado, adelantosEmp, mutualesEmp };
  };

  const empHolistor = holistorEmpId
    ? state.empleados.find((e) => e.id === holistorEmpId)
    : undefined;
  const liqHolistor = empHolistor ? liquidarEmpleado(empHolistor) : null;
  const lineasHolistor =
    liqHolistor && empHolistor ? generarLineasHolistor(liqHolistor.recibo, empHolistor.cuil) : [];

  const planAdelantoPreview = generarPlanCuotas(
    pesosACentavos(Number(advTotalPesos) || 0),
    Math.max(1, Number(advCuotas) || 1),
    mes,
  );

  const empMap = new Map(state.empleados.map((e) => [e.id, e.nombre]));

  return (
    <div className="space-y-5">
      {/* F1: Escala Salarial FEDCAM + Edición Individual + Clonado Paritaria */}
      <div className="card-classic p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--brand-primary)]" /> Escala Salarial FEDCAM
              CCT 40/89 ({escala.mes})
            </h3>
            <p className="text-xs font-mono-tabular text-muted-classic mt-0.5">
              Básico Corta: {formatearMonedaARS(escala.basicoCortaCentavos)} · Básico Larga:{' '}
              {formatearMonedaARS(escala.basicoLargaCentavos)} · Comida:{' '}
              {formatearMonedaARS(escala.valorComidaUnidadCentavos)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditandoEscala((v) => !v)}
              className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
            >
              <Edit3 className="w-3.5 h-3.5" /> {editandoEscala ? 'Cerrar editor' : 'Editar valores'}
            </button>
            <input
              type="number"
              step="0.5"
              aria-label="Porcentaje incremento salarial"
              value={pctParitaria}
              onChange={(e) => setPctParitaria(e.target.value)}
              className="input-classic min-h-0 py-1.5 w-20 font-mono-tabular text-xs"
            />
            <button
              type="button"
              onClick={() => {
                clonarEscalaSalarialMes(escala.mes, mesSiguiente, Number(pctParitaria) || 0);
                setAvisoEscala(
                  `Escala ${mesSiguiente} generada con +${pctParitaria}% desde ${escala.mes}.`,
                );
              }}
              className="btn-classic btn-primary min-h-0 py-1.5 px-3 text-xs"
            >
              Clonar +{pctParitaria}% a {mesSiguiente}
            </button>
          </div>
        </div>

        {avisoEscala && (
          <div className="tone-success rounded px-3 py-2 text-xs font-medium">{avisoEscala}</div>
        )}

        {editandoEscala && (
          <form
            onSubmit={guardarEscalaEditada}
            className="subcard-classic p-4 space-y-3 border-t border-[var(--border-default)]"
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">Básico Corta ($)</span>
                <input
                  type="number"
                  step="0.01"
                  aria-label="Básico Corta ARS"
                  value={escalaDraft.basicoCorta}
                  onChange={(e) =>
                    setEscalaDraft((d) => ({ ...d, basicoCorta: e.target.value }))
                  }
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">Básico Larga ($)</span>
                <input
                  type="number"
                  step="0.01"
                  aria-label="Básico Larga ARS"
                  value={escalaDraft.basicoLarga}
                  onChange={(e) =>
                    setEscalaDraft((d) => ({ ...d, basicoLarga: e.target.value }))
                  }
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">Km 4.2.3 Rem. ($)</span>
                <input
                  type="number"
                  step="0.01"
                  value={escalaDraft.km423}
                  onChange={(e) => setEscalaDraft((d) => ({ ...d, km423: e.target.value }))}
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">
                  Km 4.2.4 No Rem. ($)
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={escalaDraft.km424}
                  onChange={(e) => setEscalaDraft((d) => ({ ...d, km424: e.target.value }))}
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">Comida 4.1.12 ($)</span>
                <input
                  type="number"
                  step="0.01"
                  value={escalaDraft.comida}
                  onChange={(e) => setEscalaDraft((d) => ({ ...d, comida: e.target.value }))}
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">
                  Viático 4.1.13 ($)
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={escalaDraft.viatico}
                  onChange={(e) => setEscalaDraft((d) => ({ ...d, viatico: e.target.value }))}
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">Domingo ($)</span>
                <input
                  type="number"
                  step="0.01"
                  value={escalaDraft.domingo}
                  onChange={(e) => setEscalaDraft((d) => ({ ...d, domingo: e.target.value }))}
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">
                  Franco no goz. ($)
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={escalaDraft.francoNoGozado}
                  onChange={(e) =>
                    setEscalaDraft((d) => ({ ...d, francoNoGozado: e.target.value }))
                  }
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-secondary-classic block">Cuota Fija ($)</span>
                <input
                  type="number"
                  step="0.01"
                  value={escalaDraft.cuotaSindicalFija}
                  onChange={(e) =>
                    setEscalaDraft((d) => ({ ...d, cuotaSindicalFija: e.target.value }))
                  }
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
            </div>
            <button type="submit" className="btn-classic btn-primary text-xs">
              Guardar escala {mes}
            </button>
          </form>
        )}
      </div>

      {/* Motor de Sueldos: Recibo Teórico (Holistor) vs Pago Real */}
      <div className="card-classic p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-3">
          <div>
            <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[var(--brand-primary)]" /> Liquidación de Sueldos
              ({mes}) — Recibo Teórico vs. Pago Real
            </h3>
            <p className="text-xs text-muted-classic">
              Pre-liquidación interna (CCT 40/89) para cargar en Holistor — no constituye recibo
              legal ni liquidación final homologada.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {choferes.map((emp) => {
            const { varsFinales, recibo, completo, estadoGuardado, adelantosEmp, mutualesEmp } =
              liquidarEmpleado(emp);
            const evalLct = evaluarTopeRetencionesLct({
              totalRemunerativoCentavos: recibo.totalRemunerativoCentavos,
              totalNoRemunerativoCentavos: recibo.totalNoRemunerativoCentavos,
              netoTeoricoCentavos: recibo.netoTeoricoCentavos,
              adelantosMesCentavos: adelantosEmp,
              cuotasMutualesMesCentavos: mutualesEmp,
              topeAdelantoPct: state.parametros.topeAdelantoPct,
            });

            const actualizarOverride = (campo: string, valor: number) => {
              guardarEstadoLiquidacion({
                mes,
                empleadoId: emp.id,
                ajustes: estadoGuardado?.ajustes ?? [],
                estado: estadoGuardado?.estado ?? 'borrador',
                overridesVariables: {
                  ...(estadoGuardado?.overridesVariables ?? {}),
                  [campo]: valor,
                },
              });
            };

            const draftAjuste = nuevoAjusteEmp[emp.id] ?? {
              tipo: 'otro' as const,
              concepto: '',
              montoPesos: '',
            };

            const agregarAjusteManual = () => {
              const montoCentavos = pesosACentavos(Number(draftAjuste.montoPesos) || 0);
              if (!draftAjuste.concepto.trim() || montoCentavos === 0) return;
              const nuevosAjustes = [
                ...(estadoGuardado?.ajustes ?? []),
                {
                  id: `aj-${Date.now()}`,
                  tipo: draftAjuste.tipo,
                  concepto: draftAjuste.concepto.trim(),
                  montoCentavos,
                },
              ];
              guardarEstadoLiquidacion({
                mes,
                empleadoId: emp.id,
                overridesVariables: estadoGuardado?.overridesVariables,
                estado: estadoGuardado?.estado ?? 'borrador',
                ajustes: nuevosAjustes,
              });
              setNuevoAjusteEmp((prev) => ({
                ...prev,
                [emp.id]: { tipo: 'otro', concepto: '', montoPesos: '' },
              }));
            };

            const quitarAjusteManual = (idx: number) => {
              const siguientes = (estadoGuardado?.ajustes ?? []).filter((_, i) => i !== idx);
              guardarEstadoLiquidacion({
                mes,
                empleadoId: emp.id,
                overridesVariables: estadoGuardado?.overridesVariables,
                estado: estadoGuardado?.estado ?? 'borrador',
                ajustes: siguientes,
              });
            };

            return (
              <div key={emp.id} className="subcard-classic p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">
                      {emp.nombre}{' '}
                      <span className="text-xs font-mono-tabular font-normal text-muted-classic">
                        ({emp.categoria.toUpperCase()} · Antig. {emp.antiguedadPct}%)
                      </span>
                    </div>
                    <div className="text-xs font-mono-tabular text-muted-classic">
                      CUIL: {emp.cuil} · Adelantos: −{formatearMonedaARS(adelantosEmp)} · Mutual: −
                      {formatearMonedaARS(mutualesEmp)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setConstanciaLct({
                          empleado: emp,
                          detalle:
                            evalLct.totalRetencionesInternasCentavos > 0
                              ? {
                                  concepto: `Descuentos mes ${mes} (Adelantos y Mutuales)`,
                                  montoTotalCentavos: evalLct.totalRetencionesInternasCentavos,
                                  cantidadCuotas: 1,
                                  cuotaMensualCentavos: evalLct.totalRetencionesInternasCentavos,
                                }
                              : undefined,
                        })
                      }
                      className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
                    >
                      <FileText className="w-3.5 h-3.5" /> Autorización impresa
                    </button>
                    <button
                      type="button"
                      onClick={() => setHolistorEmpId(emp.id)}
                      className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
                    >
                      Tabla para Holistor
                    </button>
                  </div>
                </div>

                {evalLct.requiereRevisionContable && evalLct.mensajeLegal && (
                  <div
                    role="note"
                    className="tone-warning rounded-md p-2.5 text-xs font-medium flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{evalLct.mensajeLegal}</span>
                  </div>
                )}

                {/* Variables pre-rellenadas editables */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  {emp.categoria === 'corta' ? (
                    <>
                      <label className="space-y-1">
                        <span className="text-muted-classic block">Hs Extras 50%</span>
                        <input
                          type="number"
                          step="0.5"
                          value={varsFinales.horasExtras50 ?? 0}
                          onChange={(e) =>
                            actualizarOverride('horasExtras50', Number(e.target.value) || 0)
                          }
                          className="input-classic w-full font-mono-tabular"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-classic block">Hs Extras 100%</span>
                        <input
                          type="number"
                          step="0.5"
                          value={varsFinales.horasExtras100 ?? 0}
                          onChange={(e) =>
                            actualizarOverride('horasExtras100', Number(e.target.value) || 0)
                          }
                          className="input-classic w-full font-mono-tabular"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-classic block">Comida / Viát. (u)</span>
                        <input
                          type="number"
                          value={varsFinales.unidadesComida ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            guardarEstadoLiquidacion({
                              mes,
                              empleadoId: emp.id,
                              ajustes: estadoGuardado?.ajustes ?? [],
                              estado: estadoGuardado?.estado ?? 'borrador',
                              overridesVariables: {
                                ...(estadoGuardado?.overridesVariables ?? {}),
                                unidadesComida: val,
                                unidadesViatico: val,
                              },
                            });
                          }}
                          className="input-classic w-full font-mono-tabular"
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="space-y-1">
                        <span className="text-muted-classic block">Km 4.2.3 (Rem.)</span>
                        <input
                          type="number"
                          value={(varsFinales.kmItem423A ?? 0) + (varsFinales.kmItem423B ?? 0)}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0;
                            guardarEstadoLiquidacion({
                              mes,
                              empleadoId: emp.id,
                              ajustes: estadoGuardado?.ajustes ?? [],
                              estado: estadoGuardado?.estado ?? 'borrador',
                              overridesVariables: {
                                ...(estadoGuardado?.overridesVariables ?? {}),
                                kmItem423A: v,
                                kmItem423B: 0,
                              },
                            });
                          }}
                          className="input-classic w-full font-mono-tabular"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-classic block">Km 4.2.4 (No Rem.)</span>
                        <input
                          type="number"
                          value={(varsFinales.kmItem424A ?? 0) + (varsFinales.kmItem424B ?? 0)}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0;
                            guardarEstadoLiquidacion({
                              mes,
                              empleadoId: emp.id,
                              ajustes: estadoGuardado?.ajustes ?? [],
                              estado: estadoGuardado?.estado ?? 'borrador',
                              overridesVariables: {
                                ...(estadoGuardado?.overridesVariables ?? {}),
                                kmItem424A: v,
                                kmItem424B: 0,
                              },
                            });
                          }}
                          className="input-classic w-full font-mono-tabular"
                        />
                      </label>
                    </>
                  )}
                  <label className="space-y-1">
                    <span className="text-muted-classic block">Domingos</span>
                    <input
                      type="number"
                      value={varsFinales.domingosTrabajados ?? 0}
                      onChange={(e) =>
                        actualizarOverride('domingosTrabajados', Number(e.target.value) || 0)
                      }
                      className="input-classic w-full font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-muted-classic block">Francos no gozados</span>
                    <input
                      type="number"
                      value={varsFinales.francosNoGozados ?? 0}
                      onChange={(e) =>
                        actualizarOverride('francosNoGozados', Number(e.target.value) || 0)
                      }
                      className="input-classic w-full font-mono-tabular"
                    />
                  </label>
                </div>

                {/* F1: Ajustes manuales sobre Pago Real */}
                <div className="pt-2 border-t border-[var(--border-default)] space-y-2">
                  {(estadoGuardado?.ajustes ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {(estadoGuardado?.ajustes ?? []).map((aj, idx) => (
                        <span
                          key={aj.id ?? `${aj.concepto}-${idx}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono-tabular ${
                            aj.montoCentavos >= 0 ? 'tone-success' : 'tone-danger'
                          }`}
                        >
                          {aj.concepto}: {aj.montoCentavos >= 0 ? '+' : ''}
                          {formatearMonedaARS(aj.montoCentavos)}
                          <button
                            type="button"
                            aria-label={`Quitar ajuste ${aj.concepto}`}
                            onClick={() => quitarAjusteManual(idx)}
                            className="hover:opacity-75 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      aria-label={`Tipo ajuste ${emp.nombre}`}
                      value={draftAjuste.tipo}
                      onChange={(e) =>
                        setNuevoAjusteEmp((prev) => ({
                          ...prev,
                          [emp.id]: {
                            ...draftAjuste,
                            tipo: e.target.value as 'aguinaldo_adicional' | 'otro',
                          },
                        }))
                      }
                      className="input-classic min-h-0 py-1.5"
                    >
                      <option value="otro">Ajuste / Premio / Descuento</option>
                      <option value="aguinaldo_adicional">Aguinaldo adicional</option>
                    </select>
                    <input
                      type="text"
                      aria-label={`Concepto ajuste ${emp.nombre}`}
                      placeholder="Concepto ajuste manual..."
                      value={draftAjuste.concepto}
                      onChange={(e) =>
                        setNuevoAjusteEmp((prev) => ({
                          ...prev,
                          [emp.id]: { ...draftAjuste, concepto: e.target.value },
                        }))
                      }
                      className="input-classic min-h-0 py-1.5 flex-1 min-w-[150px]"
                    />
                    <input
                      type="number"
                      aria-label={`Importe ajuste ${emp.nombre}`}
                      placeholder="Importe $ (+ o -)"
                      value={draftAjuste.montoPesos}
                      onChange={(e) =>
                        setNuevoAjusteEmp((prev) => ({
                          ...prev,
                          [emp.id]: { ...draftAjuste, montoPesos: e.target.value },
                        }))
                      }
                      className="input-classic min-h-0 py-1.5 w-36 font-mono-tabular"
                    />
                    <button
                      type="button"
                      onClick={agregarAjusteManual}
                      className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ajuste Pago Real
                    </button>
                  </div>
                </div>

                {/* Totales por Chofer */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[var(--border-default)] font-mono-tabular text-xs">
                  <div>
                    <span className="text-muted-classic block">Remunerativo</span>
                    <strong>{formatearMonedaARS(recibo.totalRemunerativoCentavos)}</strong>
                  </div>
                  <div>
                    <span className="text-muted-classic block">No Remunerativo</span>
                    <strong>{formatearMonedaARS(recibo.totalNoRemunerativoCentavos)}</strong>
                  </div>
                  <div>
                    <span className="text-muted-classic block">Neto Teórico (Holistor)</span>
                    <strong className="text-[var(--brand-soft-text)]">
                      {formatearMonedaARS(recibo.netoTeoricoCentavos)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-classic block">Pago Real a Transferir</span>
                    <strong className="text-[var(--success-text)] text-base">
                      {formatearMonedaARS(completo.pagoRealCentavos)}
                    </strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* F7: Préstamos de Mutual y Adelantos en Cuotas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Préstamos de Mutual */}
        <div className="card-classic p-5 space-y-4">
          <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[var(--brand-primary)]" /> Préstamos de Mutual
          </h3>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const totalC = pesosACentavos(Number(mutTotalPesos) || 0);
              const cuotas = Math.max(1, Number(mutCuotas) || 1);
              if (!mutEmpId || !mutNombre.trim() || totalC <= 0) return;
              registrarPrestamoMutual({
                empleadoId: mutEmpId,
                mutual: mutNombre.trim(),
                garante: mutGarante.trim() || 'Transporte Sereno',
                montoTotalCentavos: totalC,
                cuotaMensualCentavos: Math.round(totalC / cuotas),
                cantidadCuotas: cuotas,
                cuotasPagadas: 0,
                activo: true,
              });
              setAvisoF7(`Préstamo en ${mutNombre.trim()} registrado en ${cuotas} cuotas.`);
            }}
            className="subcard-classic p-3.5 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <select
                aria-label="Chofer préstamo mutual"
                value={mutEmpId}
                onChange={(e) => setMutEmpId(e.target.value)}
                className="input-classic"
              >
                {choferes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Entidad mutual"
                placeholder="Mutual (ej. Mutual SanCor)"
                value={mutNombre}
                onChange={(e) => setMutNombre(e.target.value)}
                className="input-classic"
              />
              <input
                type="number"
                aria-label="Monto préstamo mutual"
                placeholder="Monto total $"
                value={mutTotalPesos}
                onChange={(e) => setMutTotalPesos(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <input
                type="number"
                min={1}
                max={36}
                aria-label="Cuotas préstamo mutual"
                placeholder="Cuotas"
                value={mutCuotas}
                onChange={(e) => setMutCuotas(e.target.value)}
                className="input-classic font-mono-tabular"
              />
            </div>
            <button type="submit" className="btn-classic btn-primary text-xs">
              Registrar préstamo de mutual
            </button>
          </form>

          <div className="space-y-2">
            {state.prestamosMutual.map((pr) => {
              const st = calcularEstadoPrestamoMutual(pr);
              return (
                <div
                  key={pr.id}
                  className="subcard-classic p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold">
                      {empMap.get(pr.empleadoId)} — {st.mutual}
                    </div>
                    <div className="font-mono-tabular text-muted-classic">
                      {st.etiquetaProgreso} · Cuota: {formatearMonedaARS(pr.cuotaMensualCentavos)} ·{' '}
                      {pr.activo ? 'Activo' : 'Cancelado'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const empMut = state.empleados.find((e) => e.id === pr.empleadoId);
                        if (!empMut) return;
                        setConstanciaLct({
                          empleado: empMut,
                          detalle: {
                            concepto: `Préstamo ${st.mutual} (Garante: ${pr.garante})`,
                            montoTotalCentavos: pr.montoTotalCentavos,
                            cantidadCuotas: pr.cantidadCuotas,
                            cuotaMensualCentavos: pr.cuotaMensualCentavos,
                          },
                        });
                      }}
                      className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
                    >
                      <FileText className="w-3.5 h-3.5" /> Imprimir autorización
                    </button>
                    {pr.activo && (
                      <button
                        type="button"
                        onClick={() => registrarPagoCuotaMutual(pr.id)}
                        className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
                      >
                        Marcar cuota pagada
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Adelantos en Cuotas */}
        <div className="card-classic p-5 space-y-4">
          <h3 className="font-heading text-base font-bold">
            Generar Adelanto en Cuotas Mensuales ({mes})
          </h3>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const montoTotalCentavos = pesosACentavos(Number(advTotalPesos) || 0);
              const cantidadCuotas = Math.max(1, Number(advCuotas) || 1);
              if (!advEmpId || montoTotalCentavos <= 0) return;
              registrarAdelantoEnCuotas({
                empleadoId: advEmpId,
                montoTotalCentavos,
                cantidadCuotas,
                mesInicio: mes,
                motivo: advMotivo,
              });
              setAvisoF7(
                `Adelanto de ${formatearMonedaARS(montoTotalCentavos)} distribuido en ${cantidadCuotas} cuotas desde ${mes}.`,
              );
            }}
            className="subcard-classic p-3.5 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <select
                aria-label="Chofer adelanto en cuotas"
                value={advEmpId}
                onChange={(e) => setAdvEmpId(e.target.value)}
                className="input-classic"
              >
                {choferes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
              <input
                type="number"
                aria-label="Monto total adelanto"
                placeholder="Importe total $"
                value={advTotalPesos}
                onChange={(e) => setAdvTotalPesos(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <input
                type="number"
                min={1}
                max={24}
                aria-label="Cantidad cuotas adelanto"
                placeholder="Cuotas"
                value={advCuotas}
                onChange={(e) => setAdvCuotas(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <input
                type="text"
                aria-label="Motivo adelanto en cuotas"
                placeholder="Motivo"
                value={advMotivo}
                onChange={(e) => setAdvMotivo(e.target.value)}
                className="input-classic"
              />
            </div>

            {planAdelantoPreview.length > 0 && (
              <div className="text-[11px] font-mono-tabular text-muted-classic pt-1">
                Plan desde {mes}:{' '}
                {planAdelantoPreview
                  .slice(0, 4)
                  .map((q) => `${q.mesDescuento}: ${formatearMonedaARS(q.montoCentavos)}`)
                  .join(' · ')}
                {planAdelantoPreview.length > 4 ? ' ...' : ''}
              </div>
            )}

            <button type="submit" className="btn-classic btn-primary text-xs">
              Emitir adelanto en cuotas
            </button>
          </form>

          {avisoF7 && (
            <div className="tone-success rounded px-3 py-2 text-xs font-medium">{avisoF7}</div>
          )}
        </div>
      </div>

      {/* Modal Tabla Codificada para Holistor */}
      {empHolistor && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Tabla codificada para Holistor"
        >
          <div className="card-classic w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
              <div>
                <h3 className="font-heading text-lg font-bold">
                  Detalle para Holistor — {empHolistor.nombre}
                </h3>
                <p className="text-xs font-mono-tabular text-muted-classic">
                  CUIL: {empHolistor.cuil} · Período {mes}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const tsv = lineasHolistor
                      .map(
                        (l) =>
                          `${l.codigo}\t${l.concepto}\t${l.unidades}\t${centavosAPesos(
                            l.remunerativoCentavos,
                          )}\t${centavosAPesos(l.noRemunerativoCentavos)}\t${centavosAPesos(
                            l.descuentoCentavos,
                          )}`,
                      )
                      .join('\n');
                    navigator.clipboard?.writeText(tsv);
                    setCopiadoHolistor(true);
                    setTimeout(() => setCopiadoHolistor(false), 2000);
                  }}
                  className="btn-classic btn-primary min-h-0 py-1.5 px-3 text-xs"
                >
                  <Copy className="w-3.5 h-3.5" />{' '}
                  {copiadoHolistor ? 'Copiado TSV' : 'Copiar para Holistor'}
                </button>
                <button
                  type="button"
                  onClick={() => setHolistorEmpId(null)}
                  className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto">
              <table className="table-classic font-mono-tabular text-xs">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Concepto</th>
                    <th>Unid.</th>
                    <th className="text-right">Remunerativo</th>
                    <th className="text-right">No Remun.</th>
                    <th className="text-right">Descuento</th>
                  </tr>
                </thead>
                <tbody>
                  {lineasHolistor.map((l) => (
                    <tr key={l.codigo}>
                      <td className="font-bold">{l.codigo}</td>
                      <td className="font-sans">{l.concepto}</td>
                      <td>{l.unidades}</td>
                      <td className="text-right">
                        {l.remunerativoCentavos > 0
                          ? formatearMonedaARS(l.remunerativoCentavos)
                          : '—'}
                      </td>
                      <td className="text-right">
                        {l.noRemunerativoCentavos > 0
                          ? formatearMonedaARS(l.noRemunerativoCentavos)
                          : '—'}
                      </td>
                      <td className="text-right text-[var(--danger-text)]">
                        {l.descuentoCentavos > 0 ? formatearMonedaARS(l.descuentoCentavos) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {constanciaLct && (
        <ConstanciasLegalesModal
          empleado={constanciaLct.empleado}
          tipoInicial="descuento_lct"
          detalleDescuento={constanciaLct.detalle}
          onClose={() => setConstanciaLct(null)}
        />
      )}
    </div>
  );
};
