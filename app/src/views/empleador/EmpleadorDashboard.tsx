import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ClipboardCheck,
  CloudRain,
  Copy,
  Disc,
  FileText,
  Fuel,
  KeyRound,
  MessageSquareCode,
  Printer,
  Send,
  SlidersHorizontal,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import {
  evaluarSemaforoVencimiento,
  evaluarServiceCamion,
  formatearMonedaARS,
  generarSugerenciaDespachoDiario,
  generarTextoHojaDeRutaGlobal,
  type NivelVisibilidadChofer,
} from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import type { Camion, Empleado } from '../../types/models';
import { obtenerClimaPortena, type EstadoClimaPortena } from '../../services/climaService';
import { AppShell, type NavItem } from '../../components/layout/AppShell';
import { SemaforoBadge } from '../../components/ui/SemaforoBadge';
import { ConstanciasLegalesModal } from '../../components/modals/ConstanciasLegalesModal';
import { CubiertasModal } from '../../components/modals/CubiertasModal';
import { Ficha360Modal, type Ficha360Target } from '../../components/modals/Ficha360Modal';
import { BandejaPartesExcepcion } from './BandejaPartesExcepcion';
import { CalendarioFrancosModal } from './CalendarioFrancosModal';
import { ConsumoCombustibleFlotaModal } from './ConsumoCombustibleFlotaModal';
import { ImportarRutaWhatsAppModal } from './ImportarRutaWhatsAppModal';
import { MaestrosFlotaView } from './MaestrosFlotaView';

type TabEmpleador = 'inicio' | 'flota' | 'maestros' | 'averias' | 'personal';

export const EmpleadorDashboard: React.FC = () => {
  const {
    state,
    mesActivo,
    fechaOperativa,
    cambiarVistaConPin,
    actualizarEstadoAveria,
    resolverSolicitudCorreccion,
    registrarDespachoCamionHabitual,
    gestionarUsuarioPin,
    crearEmpleadoYPerfil,
    cambiarNivelVisibilidadChofer,
    aprobarAdelanto,
  } = useSereno();

  const [tab, setTab] = useState<TabEmpleador>('inicio');
  const [clima, setClima] = useState<EstadoClimaPortena | null>(null);
  const [simularLluvia, setSimularLluvia] = useState(false);

  // Modales
  const [modalCubiertas, setModalCubiertas] = useState<Camion | null>(null);
  const [ficha360, setFicha360] = useState<Ficha360Target | null>(null);
  const [mostrarWhatsAppRuta, setMostrarWhatsAppRuta] = useState(false);
  const [mostrarFrancos, setMostrarFrancos] = useState(false);
  const [mostrarGasoilFlota, setMostrarGasoilFlota] = useState(false);
  const [copiadoRuta, setCopiadoRuta] = useState(false);
  const [constanciaEmp, setConstanciaEmp] = useState<Empleado | null>(null);

  // Alta nuevo chofer
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoDni, setNuevoDni] = useState('');
  const [nuevoCuil, setNuevoCuil] = useState('');
  const [nuevaCat, setNuevaCat] = useState<'corta' | 'larga'>('corta');
  const [nuevoAlias, setNuevoAlias] = useState('');
  const [nuevoPin, setNuevoPin] = useState('4444');
  const [pinResetInput, setPinResetInput] = useState<Record<string, string>>({});
  const [avisoPersonal, setAvisoPersonal] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => {
    void obtenerClimaPortena().then(setClima);
  }, []);

  const partesMes = useMemo(
    () => state.partes.filter((p) => p.fecha.startsWith(mesActivo)),
    [state.partes, mesActivo],
  );

  const pendientesCount = state.partes.filter((p) => p.estado === 'enviado').length;
  const litrosMes = useMemo(
    () =>
      partesMes.reduce(
        (acc, p) =>
          acc +
          p.viajes.reduce(
            (va, v) => va + v.cargas.filter((c) => c.acidezOk).reduce((ca, c) => ca + c.litros, 0),
            0,
          ),
        0,
      ),
    [partesMes],
  );

  const lluviaEfectiva = simularLluvia ? 28 : (clima?.lluviaProximas24hMm ?? 0);

  const sugerenciasDespacho = useMemo(() => {
    return generarSugerenciaDespachoDiario({
      fechaIso: fechaOperativa,
      lluviaMm24h: lluviaEfectiva,
      umbralBarroMm: state.parametros.umbralLluviaBarroMm,
      recorridos: state.recorridos.map((r) => {
        const choferHab =
          state.empleados.find((e) => e.recorridoHabitualId === r.id) ?? state.empleados[0];
        return {
          id: r.id,
          nombre: r.nombre,
          tieneCaminoTierra: r.tieneCaminoTierra,
          choferHabitualId: choferHab.id,
          camionHabitualId: choferHab.camionHabitualId,
        };
      }),
      camiones: state.camiones.map((c) => ({ id: c.id, patente: c.patente, rol: c.rolFlota })),
      empleados: state.empleados.map((e) => ({
        id: e.id,
        nombre: e.nombre,
        esRelevo: e.esRelevo,
      })),
      ausenciasEnFecha: state.ausencias.filter((a) => a.fecha === fechaOperativa),
    });
  }, [
    fechaOperativa,
    lluviaEfectiva,
    state.ausencias,
    state.camiones,
    state.empleados,
    state.parametros.umbralLluviaBarroMm,
    state.recorridos,
  ]);

  const textoHojaGlobal = useMemo(() => {
    const empMap = new Map(state.empleados.map((e) => [e.id, e.nombre]));
    const camMap = new Map(state.camiones.map((c) => [c.id, c.patente]));
    const emprMap = new Map(state.empresas.map((e) => [e.id, e.nombre]));
    const recMap = new Map(state.recorridos.map((r) => [r.id, r.nombre]));

    const origenPartes =
      partesMes.filter((p) => p.fecha === fechaOperativa).length > 0
        ? partesMes.filter((p) => p.fecha === fechaOperativa)
        : partesMes.slice(0, 4);

    return generarTextoHojaDeRutaGlobal({
      fechaIso: fechaOperativa,
      filas: origenPartes.flatMap((p) =>
        p.viajes.map((v) => ({
          empresaNombre: emprMap.get(v.empresaId) ?? v.empresaId,
          recorridoNombre: recMap.get(v.recorridoId) ?? v.recorridoId,
          camionPatente: camMap.get(v.camionId) ?? v.camionId,
          choferNombre: empMap.get(p.empleadoId) ?? p.empleadoId,
          litrosCargados: v.cargas.filter((c) => c.acidezOk).reduce((acc, c) => acc + c.litros, 0),
          litrosDescargados: v.descarga?.litrosDescargados ?? 0,
          remitos: v.cargas.map((c) => c.numeroRemito),
        })),
      ),
    });
  }, [fechaOperativa, partesMes, state.camiones, state.empleados, state.empresas, state.recorridos]);

  const vencimientosAlertas = state.vencimientos.map((v) => {
    const evalV = evaluarSemaforoVencimiento(
      v.fechaVencimiento,
      fechaOperativa,
      7,
      state.parametros.alertasVencimientoDias,
    );
    const cam = state.camiones.find((c) => c.id === v.camionId);
    const chof = state.empleados.find((e) => e.id === v.empleadoId);
    return {
      v,
      evalV,
      etiqueta: cam ? cam.patente : chof ? chof.nombre : 'Empresa',
    };
  });

  const averiasAbiertas = state.averias.filter((a) => a.estado !== 'resuelta').length;
  const solicitudesPend =
    state.solicitudesCorreccion.filter((s) => s.estado === 'pendiente').length +
    state.adelantos.filter((a) => a.estado === 'pendiente').length;

  const navItems: NavItem[] = [
    {
      id: 'inicio',
      label: 'Resumen Operativo',
      badge: pendientesCount,
      icon: <ClipboardCheck className="w-4 h-4" />,
    },
    { id: 'flota', label: 'Flota y Cubiertas', icon: <Truck className="w-4 h-4" /> },
    {
      id: 'maestros',
      label: 'Maestros y Vencimientos',
      icon: <SlidersHorizontal className="w-4 h-4" />,
    },
    {
      id: 'averias',
      label: 'Averías y Solicitudes',
      badge: averiasAbiertas + solicitudesPend,
      icon: <AlertTriangle className="w-4 h-4" />,
    },
    { id: 'personal', label: 'Choferes y Accesos', icon: <Users className="w-4 h-4" /> },
  ];

  return (
    <AppShell
      areaLabel="Dirección y Flota"
      subtituloArea="Control operativo de viajes, mantenimiento y revisión de partes"
      navItems={navItems}
      activeNavId={tab}
      onSelectNav={(id) => setTab(id as TabEmpleador)}
      extraHeaderActions={
        <button
          type="button"
          onClick={() => cambiarVistaConPin('empleado')}
          className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
        >
          <Truck className="w-3.5 h-3.5 text-[var(--brand-primary)]" /> Probar Vista Chofer
        </button>
      }
    >
      {/* RESUMEN OPERATIVO */}
      {tab === 'inicio' && (
        <div className="space-y-5">
          {/* KPIs Clásicos */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="kpi-classic p-4">
              <div className="text-xs font-semibold text-muted-classic uppercase">
                Partes sin revisar
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-1 text-[var(--warning-text)]">
                {pendientesCount}
              </div>
              <div className="text-xs text-muted-classic mt-0.5">En espera de aprobación</div>
            </div>

            <div className="kpi-classic p-4">
              <div className="text-xs font-semibold text-muted-classic uppercase">
                Litros ({mesActivo})
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-1 text-[var(--success-text)]">
                {litrosMes.toLocaleString('es-AR')} L
              </div>
              <div className="text-xs text-muted-classic mt-0.5">
                {partesMes.length} partes registrados en período
              </div>
            </div>

            <div className="kpi-classic p-4">
              <div className="text-xs font-semibold text-muted-classic uppercase">
                Averías abiertas
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-1 text-[var(--danger-text)]">
                {averiasAbiertas}
              </div>
              <div className="text-xs text-muted-classic mt-0.5">Unidades a seguir</div>
            </div>

            <div className="kpi-classic p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-classic uppercase">
                <span className="inline-flex items-center gap-1">
                  <CloudRain className="w-3.5 h-3.5" /> Clima Porteña
                </span>
                <button
                  type="button"
                  onClick={() => setSimularLluvia((v) => !v)}
                  className="text-[var(--brand-soft-text)] underline font-normal normal-case cursor-pointer"
                >
                  {simularLluvia ? 'Quitar lluvia' : 'Simular 28mm'}
                </button>
              </div>
              <div className="font-mono-tabular text-xl font-bold mt-1">
                {clima?.temperaturaC ?? 22}°C · {lluviaEfectiva} mm
              </div>
              <div className="text-xs text-muted-classic mt-0.5 truncate">
                {simularLluvia
                  ? 'Lluvia fuerte simulada — Caminos con barro'
                  : clima?.descripcion ?? 'Consultando estado...'}
              </div>
            </div>
          </div>

          {/* Sugerencias de Despacho */}
          {sugerenciasDespacho.length > 0 && (
            <div className="card-classic p-4 border-l-4 border-l-amber-500 space-y-2.5">
              <h3 className="font-heading text-base font-bold">
                Sugerencias de Despacho por Clima y Francos ({sugerenciasDespacho.length})
              </h3>
              {sugerenciasDespacho.map((sug, i) => (
                <div
                  key={`${sug.tipo}-${i}`}
                  className="subcard-classic p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium">{sug.motivo}</span>
                  {sug.camionSugeridoId && (
                    <button
                      type="button"
                      onClick={() =>
                        registrarDespachoCamionHabitual(
                          sug.empleadoAfectadoId,
                          sug.camionSugeridoId!,
                          sug.motivo,
                        )
                      }
                      className="btn-classic btn-primary min-h-0 py-1.5 px-3 text-xs"
                    >
                      Asignar camión de barro
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Bandeja de Revisión */}
          <BandejaPartesExcepcion />

          {/* Hoja de Ruta Global + Semáforo de Vencimientos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card-classic p-5 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-[var(--border-default)] pb-3">
                <h3 className="font-heading text-base font-bold">
                  Hoja de Ruta Global (Planta)
                </h3>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(textoHojaGlobal);
                      setCopiadoRuta(true);
                      setTimeout(() => setCopiadoRuta(false), 2000);
                    }}
                    className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
                  >
                    <Copy className="w-3.5 h-3.5" /> {copiadoRuta ? 'Copiado' : 'Copiar'}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(textoHojaGlobal)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-classic btn-success min-h-0 py-1.5 px-2.5 text-xs"
                  >
                    <Send className="w-3.5 h-3.5" /> WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" /> Imprimir
                  </button>
                </div>
              </div>
              <pre className="subcard-classic p-3 text-xs font-mono-tabular whitespace-pre-wrap max-h-60 overflow-y-auto">
                {textoHojaGlobal}
              </pre>
            </div>

            <div className="card-classic p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
                <h3 className="font-heading text-base font-bold">
                  Vencimientos Documentales (15 / 7 / 0 días)
                </h3>
                <button
                  type="button"
                  onClick={() => setMostrarFrancos(true)}
                  className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
                >
                  <Calendar className="w-3.5 h-3.5" /> Francos
                </button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {vencimientosAlertas.map(({ v, evalV, etiqueta }) => (
                  <div
                    key={v.id}
                    className="subcard-classic p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold">
                        {etiqueta} — {v.tipoDocumento}
                      </div>
                      <div className="font-mono-tabular text-muted-classic">
                        Vence: {v.fechaVencimiento}
                      </div>
                    </div>
                    <SemaforoBadge
                      estado={evalV.estado}
                      texto={
                        evalV.diasRestantes < 0
                          ? `Vencido ${Math.abs(evalV.diasRestantes)}d`
                          : `${evalV.diasRestantes}d`
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FLOTA Y CUBIERTAS */}
      {tab === 'flota' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setMostrarWhatsAppRuta(true)}
              className="btn-classic btn-primary text-xs"
            >
              <MessageSquareCode className="w-4 h-4" /> Importar Ruta desde WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setMostrarGasoilFlota(true)}
              className="btn-classic btn-secondary text-xs"
            >
              <Fuel className="w-4 h-4 text-[var(--brand-primary)]" /> Rendimiento de Gasoil
              (L/100 km)
            </button>
            <button
              type="button"
              onClick={() => setTab('maestros')}
              className="btn-classic btn-secondary text-xs"
            >
              <SlidersHorizontal className="w-4 h-4" /> Administrar Maestros y Service
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {state.camiones.map((cam) => {
              const srv = evaluarServiceCamion(cam.odometroActualKm, cam.proximoServiceKm);
              return (
                <div key={cam.id} className="card-classic p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono-tabular text-lg font-bold">{cam.patente}</div>
                      <div className="text-xs text-muted-classic">
                        {cam.modelo} · {cam.rolFlota.toUpperCase()}
                      </div>
                    </div>
                    <SemaforoBadge estado={srv.estado} texto={`${srv.kmRestantes} km srv`} />
                  </div>
                  <div className="text-xs font-mono-tabular text-secondary-classic">
                    Odómetro actual: {cam.odometroActualKm.toLocaleString('es-AR')} km
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setModalCubiertas(cam)}
                      className="btn-classic btn-secondary min-h-0 py-2 text-xs"
                    >
                      <Disc className="w-3.5 h-3.5" /> 22+2 Cubiertas
                    </button>
                    <button
                      type="button"
                      onClick={() => setFicha360({ tipo: 'camion', id: cam.id })}
                      className="btn-classic btn-primary min-h-0 py-2 text-xs"
                    >
                      Ficha integral
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card-classic p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">
              Tambos Activos ({state.tambos.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {state.tambos.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFicha360({ tipo: 'tambo', id: t.id })}
                  className="subcard-classic p-3 text-left hover:bg-[var(--bg-muted)] transition cursor-pointer"
                >
                  <div className="font-semibold text-sm">
                    Tambo {t.numeroTambo} — {t.nombre}
                  </div>
                  <div className="text-xs font-mono-tabular text-muted-classic mt-0.5">
                    Prom: {t.promedioLitrosHistorico.toLocaleString('es-AR')} L ·{' '}
                    {t.tieneCaminoTierra ? 'Tierra' : 'Asfalto'}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MAESTROS Y VENCIMIENTOS (F2) */}
      {tab === 'maestros' && <MaestrosFlotaView />}

      {/* AVERÍAS Y SOLICITUDES */}
      {tab === 'averias' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card-classic p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">
              Reportes de Averías ({state.averias.length})
            </h3>
            <div className="space-y-2.5">
              {state.averias.map((av) => {
                const cam = state.camiones.find((c) => c.id === av.camionId);
                return (
                  <div key={av.id} className="subcard-classic p-3.5 space-y-2">
                    <div className="flex justify-between text-xs font-mono-tabular">
                      <span className="font-bold">
                        {cam?.patente} · {av.categoria}
                      </span>
                      <span
                        className={`uppercase px-2 py-0.5 rounded font-semibold ${
                          av.estado === 'abierta'
                            ? 'tone-danger'
                            : av.estado === 'en_taller'
                              ? 'tone-warning'
                              : 'tone-success'
                        }`}
                      >
                        {av.estado}
                      </span>
                    </div>
                    <p className="text-sm">{av.descripcion}</p>
                    <div className="flex gap-1.5">
                      {(['abierta', 'en_taller', 'resuelta'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => actualizarEstadoAveria(av.id, st)}
                          className={`btn-classic min-h-0 py-1 px-2.5 text-xs ${
                            av.estado === st ? 'btn-primary' : 'btn-secondary'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div className="card-classic p-5 space-y-3">
              <h3 className="font-heading text-base font-bold">
                Solicitudes de Corrección de Partes
              </h3>
              {state.solicitudesCorreccion.length === 0 ? (
                <p className="text-xs text-muted-classic">Sin pedidos de corrección pendientes.</p>
              ) : (
                state.solicitudesCorreccion.map((sol) => (
                  <div key={sol.id} className="subcard-classic p-3 space-y-2 text-xs">
                    <div className="font-semibold">
                      Parte {sol.parteId} · Estado: {sol.estado.toUpperCase()}
                    </div>
                    <div className="text-secondary-classic">{sol.motivo}</div>
                    {sol.estado === 'pendiente' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => resolverSolicitudCorreccion(sol.id, true)}
                          className="btn-classic btn-success min-h-0 py-1 px-3 text-xs"
                        >
                          Habilitar edición
                        </button>
                        <button
                          type="button"
                          onClick={() => resolverSolicitudCorreccion(sol.id, false)}
                          className="btn-classic btn-danger min-h-0 py-1 px-3 text-xs"
                        >
                          Rechazar
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="card-classic p-5 space-y-3">
              <h3 className="font-heading text-base font-bold">Solicitudes de Adelanto</h3>
              {state.adelantos.map((ad) => {
                const ch = state.empleados.find((e) => e.id === ad.empleadoId);
                return (
                  <div
                    key={ad.id}
                    className="subcard-classic p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold">
                        {ch?.nombre} · {formatearMonedaARS(ad.montoCentavos)}
                      </div>
                      <div className="text-muted-classic">
                        {ad.mesDescuento} · {ad.motivo} · [{ad.estado}]
                      </div>
                    </div>
                    {ad.estado === 'pendiente' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => aprobarAdelanto(ad.id, true)}
                          className="btn-classic btn-success min-h-0 py-1 px-2.5 text-xs"
                        >
                          Aprobar
                        </button>
                        <button
                          type="button"
                          onClick={() => aprobarAdelanto(ad.id, false)}
                          className="btn-classic btn-danger min-h-0 py-1 px-2.5 text-xs"
                        >
                          Rechazar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CHOFERES Y ACCESOS */}
      {tab === 'personal' && (
        <div className="space-y-5">
          {/* Nivel de Visibilidad Chofer */}
          <div className="card-classic p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">
              Nivel de Visibilidad de Haberes en Cabina (Mi Mes)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'B', desc: 'Nivel B: Solo operativo (ocultar importes)' },
                  { id: 'C', desc: 'Nivel C: Teórico en vivo + Real al cerrar mes' },
                  { id: 'D', desc: 'Nivel D: Teórico y Pago Real siempre visibles' },
                ] as const
              ).map((nv) => (
                <button
                  key={nv.id}
                  type="button"
                  onClick={() => cambiarNivelVisibilidadChofer(nv.id as NivelVisibilidadChofer)}
                  className={`p-3 rounded-md border text-left text-xs font-medium cursor-pointer transition ${
                    state.parametros.nivelVisibilidadChofer === nv.id
                      ? 'tone-brand font-semibold ring-1 ring-[var(--brand-primary)]'
                      : 'subcard-classic hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  {nv.desc}
                </button>
              ))}
            </div>
          </div>

          {/* Alta nuevo chofer + PIN */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!nuevoNombre.trim() || !nuevoAlias.trim()) return;
              const aliasVal = nuevoAlias.trim().toLowerCase();
              const res = await crearEmpleadoYPerfil({
                nombre: nuevoNombre.trim(),
                dni: nuevoDni.trim() || '35000000',
                cuil: nuevoCuil.trim() || '20-35000000-1',
                categoria: nuevaCat,
                antiguedadPct: 0,
                camionHabitualId: state.camiones[0].id,
                recorridoHabitualId: state.recorridos[0].id,
                alias: aliasVal,
                pin: nuevoPin.trim() || '4444',
              });
              if (res.ok) {
                setAvisoPersonal({
                  ok: true,
                  texto: `Chofer @${aliasVal} creado. Deberá definir su PIN personal al primer ingreso.`,
                });
                setNuevoNombre('');
                setNuevoAlias('');
                setNuevoDni('');
                setNuevoCuil('');
              } else {
                setAvisoPersonal({
                  ok: false,
                  texto: res.mensaje ?? 'No se pudo dar de alta al chofer.',
                });
              }
            }}
            className="card-classic p-5 space-y-3"
          >
            {avisoPersonal && (
              <div
                role="status"
                className={`p-2.5 rounded-md text-xs font-medium ${
                  avisoPersonal.ok ? 'tone-success' : 'tone-danger'
                }`}
              >
                {avisoPersonal.texto}
              </div>
            )}
            <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[var(--brand-primary)]" /> Alta de Chofer y PIN de
              Cabina
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="Nombre completo"
                value={nuevoNombre}
                onChange={(e) => setNuevoNombre(e.target.value)}
                className="input-classic"
              />
              <input
                type="text"
                placeholder="DNI"
                value={nuevoDni}
                onChange={(e) => setNuevoDni(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <input
                type="text"
                placeholder="CUIL"
                value={nuevoCuil}
                onChange={(e) => setNuevoCuil(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <select
                value={nuevaCat}
                onChange={(e) => setNuevaCat(e.target.value as 'corta' | 'larga')}
                className="input-classic"
              >
                <option value="corta">Corta Distancia (4.1.12/13)</option>
                <option value="larga">Larga Distancia (4.2.3/4)</option>
              </select>
              <input
                type="text"
                placeholder="Alias (ej. lucas)"
                value={nuevoAlias}
                onChange={(e) => setNuevoAlias(e.target.value)}
                className="input-classic"
              />
              <input
                type="text"
                placeholder="PIN inicial (4 dígitos)"
                value={nuevoPin}
                onChange={(e) => setNuevoPin(e.target.value)}
                className="input-classic font-mono-tabular"
              />
            </div>
            <button type="submit" className="btn-classic btn-primary text-xs">
              Crear Chofer y Habilitar Acceso
            </button>
          </form>

          {/* Lista de perfiles y gestión PIN */}
          <div className="card-classic overflow-x-auto">
            <table className="table-classic">
              <thead>
                <tr>
                  <th>Usuario / Alias</th>
                  <th>Rol / Estado</th>
                  <th className="text-right">Seguridad y Acceso</th>
                </tr>
              </thead>
              <tbody>
                {state.perfiles.map((pf) => (
                  <tr key={pf.id}>
                    <td>
                      <div className="font-semibold text-sm">{pf.nombreVisible}</div>
                      <div className="text-xs font-mono-tabular text-muted-classic">
                        @{pf.alias} ·{' '}
                        {pf.debeCambiarPin
                          ? 'Cambio de PIN pendiente'
                          : 'PIN protegido (SHA-256)'}
                        {pf.rol === 'empleado' && (
                          <>
                            {' · '}
                            {pf.aceptoNormasVialesEn ? 'Vial OK' : 'Conformidad vial pendiente'}
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          pf.activo ? 'tone-success' : 'tone-danger'
                        }`}
                      >
                        {pf.rol} · {pf.activo ? 'ACTIVO' : 'REVOCADO'}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {pf.empleadoId && (
                          <>
                            <button
                              type="button"
                              onClick={() => setFicha360({ tipo: 'empleado', id: pf.empleadoId! })}
                              className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
                            >
                              Legajo
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const empTarget = state.empleados.find(
                                  (e) => e.id === pf.empleadoId,
                                );
                                if (empTarget) setConstanciaEmp(empTarget);
                              }}
                              className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
                            >
                              <FileText className="w-3.5 h-3.5" /> Constancia Legal
                            </button>
                          </>
                        )}
                        <input
                          type="text"
                          placeholder="Nuevo PIN"
                          value={pinResetInput[pf.id] ?? ''}
                          onChange={(e) =>
                            setPinResetInput((prev) => ({ ...prev, [pf.id]: e.target.value }))
                          }
                          className="input-classic min-h-0 py-1 w-24 text-xs font-mono-tabular"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const pinReset = pinResetInput[pf.id]?.trim() || '9999';
                            gestionarUsuarioPin(pf.id, 'reset_pin', pinReset);
                            setPinResetInput((prev) => ({ ...prev, [pf.id]: '' }));
                            setAvisoPersonal({
                              ok: true,
                              texto: `PIN reseteado para @${pf.alias}. Se exigirá cambio obligatorio al próximo ingreso.`,
                            });
                          }}
                          className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Reset PIN
                        </button>
                        {pf.rol !== 'empleador' &&
                          (pf.activo ? (
                            <button
                              type="button"
                              onClick={() => gestionarUsuarioPin(pf.id, 'revocar')}
                              className="btn-classic btn-danger min-h-0 py-1 px-2.5 text-xs"
                            >
                              <UserX className="w-3.5 h-3.5" /> Revocar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => gestionarUsuarioPin(pf.id, 'reactivar')}
                              className="btn-classic btn-success min-h-0 py-1 px-2.5 text-xs"
                            >
                              <UserCheck className="w-3.5 h-3.5" /> Reactivar
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalCubiertas && (
        <CubiertasModal camion={modalCubiertas} onClose={() => setModalCubiertas(null)} />
      )}
      {ficha360 && <Ficha360Modal target={ficha360} onClose={() => setFicha360(null)} />}
      {mostrarWhatsAppRuta && (
        <ImportarRutaWhatsAppModal onClose={() => setMostrarWhatsAppRuta(false)} />
      )}
      {mostrarFrancos && <CalendarioFrancosModal onClose={() => setMostrarFrancos(false)} />}
      {mostrarGasoilFlota && (
        <ConsumoCombustibleFlotaModal onClose={() => setMostrarGasoilFlota(false)} />
      )}
      {constanciaEmp && (
        <ConstanciasLegalesModal empleado={constanciaEmp} onClose={() => setConstanciaEmp(null)} />
      )}
    </AppShell>
  );
};
