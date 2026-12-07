import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Fuel,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  Plus,
  Route,
  ScanText,
  ShieldCheck,
  SkipForward,
  Sun,
  Trash2,
  Truck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  calcularDefaultsParadaTambo,
  calcularOdometroEncadenado,
  detectarAnomaliaCarga,
  evaluarAlertaJornadaExtendida,
  evaluarMargenViajePreventivo,
} from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import { comprimirImagenCliente } from '../../services/fotoCompressionService';
import { guardarFotoEnIndexedDb } from '../../services/indexedDbFotoService';
import { extraerDatosDeImagenTicket } from '../../services/ocrImagenService';
import { PinConfirmModal } from '../../components/ui/PinConfirmModal';
import { CambiarPinInicialModal } from '../../components/modals/CambiarPinInicialModal';
import { ConformidadVialModal } from '../../components/modals/ConformidadVialModal';
import { PwaInstallBanner } from '../../components/ui/PwaInstallBanner';
import { SlideToConfirm } from '../../components/ui/SlideToConfirm';
import { StepperNumericInput } from '../../components/ui/StepperNumericInput';
import { CargaCombustibleModal } from './CargaCombustibleModal';
import { MiMesCompletoView } from './MiMesCompletoView';
import { ReportarAveriaModal } from './ReportarAveriaModal';
import { TicketOcrVoiceBar } from './TicketOcrVoiceBar';

export const EmpleadoDashboard: React.FC = () => {
  const {
    state,
    perfilActual,
    temaOscuro,
    toggleTema,
    fechaOperativa,
    online,
    colaOffline,
    cerrarSesion,
    cambiarVistaConPin,
    iniciarParteDiario,
    registrarCargaTambo,
    actualizarCargaTambo,
    eliminarCargaTambo,
    registrarTamboSalteado,
    registrarDescargaFabrica,
    iniciarSegundoViaje,
    cerrarYEnviarParte,
  } = useSereno();

  const empleado =
    state.empleados.find((e) => e.id === perfilActual?.empleadoId) ??
    state.empleados.find((e) => e.activo) ??
    state.empleados[0];

  const hoyIso = fechaOperativa;
  const [vistaPrincipal, setVistaPrincipal] = useState<'jornada' | 'mi_mes'>('jornada');
  const [vistaCabina, setVistaCabina] = useState<
    'ruta' | 'cargar_tambo' | 'saltear' | 'descarga' | 'cerrar'
  >('ruta');
  const [viajeIdx, setViajeIdx] = useState(0);

  // Modales auxiliares
  const [mostrarGasoil, setMostrarGasoil] = useState(false);
  const [mostrarAveria, setMostrarAveria] = useState(false);
  const [mostrarPinRetorno, setMostrarPinRetorno] = useState(false);
  const [mostrarCambiarPin, setMostrarCambiarPin] = useState(false);
  const [mostrarConformidadVial, setMostrarConformidadVial] = useState(false);

  // Parte activo del chofer (borrador o devuelto)
  const parteActivo = state.partes.find(
    (p) =>
      p.empleadoId === empleado.id && (p.estado === 'borrador' || p.estado === 'devuelto'),
  );
  const parteHoyEnviado = state.partes.find(
    (p) => p.empleadoId === empleado.id && p.fecha === hoyIso && p.estado !== 'borrador',
  );

  // Formulario iniciar parte
  const [camionInicioId, setCamionInicioId] = useState(empleado.camionHabitualId);
  const [recorridoInicioId, setRecorridoInicioId] = useState(empleado.recorridoHabitualId);
  const [fechaParteInicio, setFechaParteInicio] = useState(hoyIso);
  const [motivoCambioCamion, setMotivoCambioCamion] = useState('');

  useEffect(() => {
    setFechaParteInicio(hoyIso);
  }, [hoyIso]);

  const camionInicio =
    state.camiones.find((c) => c.id === camionInicioId) ?? state.camiones[0];
  const recorridoInicio =
    state.recorridos.find((r) => r.id === recorridoInicioId) ?? state.recorridos[0];
  const odoInicialSugerido = calcularOdometroEncadenado(
    camionInicio.odometroActualKm,
    recorridoInicio.kmEstandar,
  );

  // Formulario carga en tambo
  const viajeActivo = parteActivo?.viajes[viajeIdx] ?? parteActivo?.viajes[0];
  const recorridoViaje = state.recorridos.find((r) => r.id === viajeActivo?.recorridoId);
  const empresaViaje = state.empresas.find((e) => e.id === viajeActivo?.empresaId);

  const ultimoRemitoGlobal = useMemo(() => {
    const remitos = state.partes.flatMap((p) =>
      p.viajes.flatMap((v) => v.cargas.map((c) => c.numeroRemito)),
    );
    return remitos[remitos.length - 1] ?? '0001-00001000';
  }, [state.partes]);

  const defaultsParada = useMemo(() => {
    if (!recorridoViaje || !viajeActivo) return null;
    const tempPorTambo: Record<string, number> = {};
    for (const t of state.tambos) tempPorTambo[t.id] = t.temperaturaHabitualC;
    return calcularDefaultsParadaTambo({
      tambosOrdenadosIds: recorridoViaje.tambosOrdenadosIds,
      tambosYaCargadosIds: viajeActivo.cargas.map((c) => c.tamboId),
      tambosSalteadosIds: viajeActivo.tambosSalteados.map((s) => s.tamboId),
      ultimoRemitoEmpresa: ultimoRemitoGlobal,
      temperaturaHabitualPorTambo: tempPorTambo,
    });
  }, [recorridoViaje, state.tambos, ultimoRemitoGlobal, viajeActivo]);

  const [editandoCargaId, setEditandoCargaId] = useState<string | null>(null);
  const [tamboSelId, setTamboSelId] = useState<string>(state.tambos[0].id);
  const [litrosCarga, setLitrosCarga] = useState(3200);
  const [tempCarga, setTempCarga] = useState(3.8);
  const [acidezOk, setAcidezOk] = useState(true);
  const [metodoMedicion, setMetodoMedicion] = useState<'caudalimetro' | 'regla'>('caudalimetro');
  const [numeroRemito, setNumeroRemito] = useState('0001-00001010');
  const [fotoTicketCarga, setFotoTicketCarga] = useState<string | undefined>();
  const [avisoOcrCarga, setAvisoOcrCarga] = useState<string | null>(null);
  const [avisoAcidezMedio, setAvisoAcidezMedio] = useState<'WhatsApp' | 'Teléfono'>('WhatsApp');
  const [obsCarga, setObsCarga] = useState('');

  // Tambo salteado
  const [tamboSaltearId, setTamboSaltearId] = useState(state.tambos[0].id);
  const [motivoSalteado, setMotivoSalteado] = useState('');

  // Descarga en fábrica
  const litrosCargadosViaje =
    viajeActivo?.cargas.filter((c) => c.acidezOk).reduce((acc, c) => acc + c.litros, 0) ?? 0;
  const [litrosDescarga, setLitrosDescarga] = useState(litrosCargadosViaje);
  const [fotoDescarga, setFotoDescarga] = useState<string | undefined>();
  const [avisoOcrDescarga, setAvisoOcrDescarga] = useState<string | null>(null);

  // Cierre de parte
  const [horaFin, setHoraFin] = useState('12:30');
  const [kmLlegadaCierre, setKmLlegadaCierre] = useState(odoInicialSugerido.kmLlegadaSugerido);
  const [esDomingoCierre, setEsDomingoCierre] = useState(false);
  const [esFeriadoCierre, setEsFeriadoCierre] = useState(false);

  const abrirFormularioTambo = (tamboIdForzado?: string) => {
    const idTarget = tamboIdForzado ?? defaultsParada?.tamboId ?? state.tambos[0].id;
    const tObj = state.tambos.find((t) => t.id === idTarget);
    setEditandoCargaId(null);
    setTamboSelId(idTarget);
    setLitrosCarga(tObj?.promedioLitrosHistorico ?? 3000);
    setTempCarga(tObj?.temperaturaHabitualC ?? 3.8);
    setAcidezOk(true);
    setMetodoMedicion('caudalimetro');
    setNumeroRemito(defaultsParada?.numeroRemitoSugerido ?? '0001-00001011');
    setFotoTicketCarga(undefined);
    setAvisoOcrCarga(null);
    setObsCarga('');
    setVistaCabina('cargar_tambo');
  };

  const manejarFotoTambo = async (file: File | undefined) => {
    if (!file) return;
    const comp = await comprimirImagenCliente(file);
    const refFoto = await guardarFotoEnIndexedDb(comp.dataUrl, 'tambo');
    setFotoTicketCarga(refFoto);

    // F6: Extracción automática desde imagen de comprobante
    const ocr = await extraerDatosDeImagenTicket({ file, dataUrl: comp.dataUrl });
    const cambios: string[] = [];
    if (ocr.datos.litros !== undefined) {
      setLitrosCarga(ocr.datos.litros);
      cambios.push(`${ocr.datos.litros} L`);
    }
    if (ocr.datos.temperaturaC !== undefined) {
      setTempCarga(ocr.datos.temperaturaC);
      cambios.push(`${ocr.datos.temperaturaC} °C`);
    }
    if (ocr.datos.numeroRemito) {
      setNumeroRemito(ocr.datos.numeroRemito);
      cambios.push(`Remito ${ocr.datos.numeroRemito}`);
    }
    setAvisoOcrCarga(
      cambios.length > 0
        ? `Lectura automática de ticket: ${cambios.join(' · ')}`
        : 'Foto comprimida y guardada offline en IndexedDB.',
    );
  };

  const manejarFotoDescarga = async (file: File | undefined) => {
    if (!file) return;
    const comp = await comprimirImagenCliente(file);
    const refFoto = await guardarFotoEnIndexedDb(comp.dataUrl, 'planta');
    setFotoDescarga(refFoto);

    const ocr = await extraerDatosDeImagenTicket({ file, dataUrl: comp.dataUrl });
    if (ocr.datos.litros !== undefined) {
      setLitrosDescarga(ocr.datos.litros);
      setAvisoOcrDescarga(`Ticket planta detectado: ${ocr.datos.litros.toLocaleString('es-AR')} L`);
    } else {
      setAvisoOcrDescarga('Foto de descarga guardada offline en IndexedDB.');
    }
  };

  const tamboSeleccionado = state.tambos.find((t) => t.id === tamboSelId);
  const anomaliaActual = detectarAnomaliaCarga({
    litros: acidezOk ? litrosCarga : 0,
    temperaturaC: tempCarga,
    acidezOk,
    promedioHistoricoLitros: tamboSeleccionado?.promedioLitrosHistorico,
  });

  const margenDescarga = evaluarMargenViajePreventivo(
    litrosCargadosViaje,
    litrosDescarga,
    state.parametros.margenErrorPct,
  );
  const alertaHorarioCierre = parteActivo
    ? evaluarAlertaJornadaExtendida(parteActivo.horaInicio, horaFin)
    : null;

  return (
    <div className="app-shell min-h-screen pb-24">
      {/* Header Cabina Clásico */}
      <header className="topbar-classic px-4 sm:px-6 py-3 flex items-center justify-between gap-2 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-md bg-[var(--brand-primary)] text-white flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-heading text-base sm:text-lg font-bold leading-tight truncate">
              Cabina · {empleado.nombre}
            </div>
            <div className="text-[11px] font-mono-tabular text-muted-classic flex items-center gap-2 flex-wrap">
              <span>{empleado.categoria.toUpperCase()}</span>
              <span>·</span>
              <span>Fecha: {hoyIso}</span>
              {online ? (
                <span className="text-[var(--success-text)] inline-flex items-center gap-1 font-medium">
                  <Wifi className="w-3 h-3" /> En línea
                </span>
              ) : (
                <span className="text-[var(--warning-text)] inline-flex items-center gap-1 font-medium">
                  <WifiOff className="w-3 h-3" /> Sin conexión ({colaOffline.length} en cola)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {perfilActual?.rol === 'empleador' && (
            <button
              type="button"
              onClick={() => setMostrarPinRetorno(true)}
              className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
            >
              <Lock className="w-3.5 h-3.5" /> Volver a Empleador
            </button>
          )}
          <button
            type="button"
            onClick={() => setMostrarCambiarPin(true)}
            aria-label="Cambiar mi PIN"
            title="Cambiar PIN personal"
            className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
          >
            <KeyRound className="w-4 h-4 text-[var(--brand-primary)]" />
          </button>
          <button
            type="button"
            onClick={toggleTema}
            aria-label="Cambiar tema"
            className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
          >
            {temaOscuro ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={cerrarSesion}
            aria-label="Cerrar sesión"
            className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs text-[var(--danger-text)]"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-5">
        <PwaInstallBanner />
        {vistaPrincipal === 'mi_mes' ? (
          <MiMesCompletoView empleado={empleado} />
        ) : !parteActivo ? (
          /* PANTALLA INICIO JORNADA */
          <div className="space-y-4">
            <div className="card-classic p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-heading text-xl font-bold">
                  Iniciar parte diario de recolección
                </h2>
                <p className="text-sm text-secondary-classic mt-0.5">
                  Confirmá la unidad y el recorrido habitual para comenzar la jornada.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Camión asignado
                  </label>
                  <select
                    aria-label="Camión asignado"
                    value={camionInicioId}
                    onChange={(e) => setCamionInicioId(e.target.value)}
                    className="input-classic w-full"
                  >
                    {state.camiones.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.patente} — {c.modelo} ({c.rolFlota})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Recorrido
                  </label>
                  <select
                    aria-label="Recorrido habitual"
                    value={recorridoInicioId}
                    onChange={(e) => setRecorridoInicioId(e.target.value)}
                    className="input-classic w-full"
                  >
                    {state.recorridos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nombre} ({r.kmEstandar} km)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Fecha del parte
                  </label>
                  <input
                    type="date"
                    aria-label="Fecha del parte"
                    value={fechaParteInicio}
                    onChange={(e) => setFechaParteInicio(e.target.value)}
                    className="input-classic w-full font-mono-tabular"
                  />
                </div>

                <div className="subcard-classic p-3 flex flex-col justify-center">
                  <div className="text-xs text-muted-classic">Odómetro encadenado</div>
                  <div className="font-mono-tabular text-base font-bold text-[var(--success-text)]">
                    Salida: {odoInicialSugerido.kmSalidaSugerido.toLocaleString('es-AR')} km
                  </div>
                </div>
              </div>

              {camionInicioId !== empleado.camionHabitualId && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--warning-text)] mb-1">
                    Motivo de cambio de unidad (relevo / barro)
                  </label>
                  <input
                    type="text"
                    value={motivoCambioCamion}
                    onChange={(e) => setMotivoCambioCamion(e.target.value)}
                    placeholder="Ej: Camino con barro tras lluvia"
                    className="input-classic w-full"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const ahora = new Date();
                  const hhmm = `${String(ahora.getHours()).padStart(2, '0')}:${String(
                    ahora.getMinutes(),
                  ).padStart(2, '0')}`;
                  iniciarParteDiario({
                    empleadoId: empleado.id,
                    fecha: fechaParteInicio,
                    camionId: camionInicioId,
                    recorridoId: recorridoInicioId,
                    horaInicio: hhmm,
                    kmSalida: odoInicialSugerido.kmSalidaSugerido,
                    motivoCambioCamion,
                    cargaTardia: fechaParteInicio !== hoyIso,
                  });
                  setVistaCabina('ruta');
                }}
                className="btn-classic btn-primary btn-cabina w-full text-base"
              >
                Iniciar jornada de hoy
              </button>

              <div className="subcard-classic p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-secondary-classic inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                  <span>
                    <strong>Seguridad Vial (Ley 24.449):</strong> operar únicamente con camión
                    detenido · Conservá siempre remitos y tickets originales en papel.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setMostrarConformidadVial(true)}
                  className="text-xs font-semibold text-[var(--brand-soft-text)] underline cursor-pointer shrink-0"
                >
                  Ver conformidad vial
                </button>
              </div>
            </div>

            {parteHoyEnviado && parteHoyEnviado.viajes.length === 1 && (
              <div className="card-classic p-4 border-l-4 border-l-[var(--brand-primary)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-sm">
                    Ya enviaste el 1.º recorrido de hoy ({parteHoyEnviado.fecha})
                  </div>
                  <div className="text-xs text-muted-classic">
                    Podés iniciar un 2.º recorrido adicional con la unidad asignada.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const p = iniciarParteDiario({
                      empleadoId: empleado.id,
                      fecha: `${hoyIso}-2`,
                      camionId: empleado.camionHabitualId,
                      recorridoId: empleado.recorridoHabitualId,
                      horaInicio: '13:30',
                      kmSalida: camionInicio.odometroActualKm,
                    });
                    if (p) setVistaCabina('ruta');
                  }}
                  className="btn-classic btn-secondary text-sm"
                >
                  + Iniciar 2.º viaje
                </button>
              </div>
            )}

            {/* Barra Auxilio en Ruta */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMostrarGasoil(true)}
                className="btn-classic btn-secondary btn-cabina text-sm"
              >
                <Fuel className="w-4 h-4 text-[var(--brand-primary)]" /> Cargar Gasoil
              </button>
              <button
                type="button"
                onClick={() => setMostrarAveria(true)}
                className="btn-classic btn-secondary btn-cabina text-sm text-[var(--danger-text)]"
              >
                <AlertTriangle className="w-4 h-4" /> Reportar Avería
              </button>
            </div>
          </div>
        ) : (
          /* PARTE ACTIVO EN CABINA */
          <div className="space-y-4">
            {parteActivo.estado === 'devuelto' && (
              <div className="tone-danger rounded-md p-3.5 text-sm">
                <strong>Parte devuelto para revisar:</strong> {parteActivo.motivoDevolucion}
              </div>
            )}

            {/* Tabs de viajes (1 o 2) */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex gap-2">
                {parteActivo.viajes.map((v, i) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setViajeIdx(i);
                      setVistaCabina('ruta');
                    }}
                    className={`btn-classic min-h-0 py-1.5 px-3 text-xs font-mono-tabular ${
                      i === viajeIdx ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    Viaje #{v.numeroViaje} ({v.cargas.length} cargas)
                  </button>
                ))}
                {parteActivo.viajes.length < 2 && viajeActivo?.descarga && (
                  <button
                    type="button"
                    onClick={() => {
                      iniciarSegundoViaje(
                        parteActivo.id,
                        parteActivo.recorridoId,
                        recorridoViaje?.empresaId ?? state.empresas[0].id,
                      );
                      setViajeIdx(1);
                    }}
                    className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
                  >
                    + 2.º viaje
                  </button>
                )}
              </div>

              <div className="font-mono-tabular text-sm font-bold text-[var(--success-text)]">
                Total viaje: {litrosCargadosViaje.toLocaleString('es-AR')} L
              </div>
            </div>

            {vistaCabina === 'ruta' && viajeActivo && (
              <div className="space-y-4">
                {/* Hoja de ruta del viaje */}
                <div className="card-classic p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--border-default)] pb-3">
                    <div>
                      <div className="text-xs font-mono-tabular text-muted-classic">
                        {empresaViaje?.nombre} · {recorridoViaje?.nombre}
                      </div>
                      <h3 className="font-heading text-lg font-bold">Tambos del Recorrido</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVistaCabina('saltear')}
                      className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
                    >
                      <SkipForward className="w-3.5 h-3.5" /> Saltear tambo
                    </button>
                  </div>

                  <div className="space-y-2">
                    {(recorridoViaje?.tambosOrdenadosIds ?? []).map((tId, idx) => {
                      const t = state.tambos.find((x) => x.id === tId);
                      const carga = viajeActivo.cargas.find((c) => c.tamboId === tId);
                      const salteado = viajeActivo.tambosSalteados.find((s) => s.tamboId === tId);
                      return (
                        <div
                          key={tId}
                          className={`p-3.5 rounded-md border flex items-center justify-between gap-2 ${
                            carga
                              ? 'tone-success'
                              : salteado
                                ? 'tone-warning'
                                : 'subcard-classic'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-sm">
                              #{idx + 1} · Tambo {t?.numeroTambo} — {t?.nombre}
                            </div>
                            <div className="text-xs font-mono-tabular opacity-85 mt-0.5">
                              {carga
                                ? `${carga.litros.toLocaleString('es-AR')} L · ${carga.temperaturaC}°C · Remito ${carga.numeroRemito} (${carga.acidezOk ? 'OK' : 'ÁCIDA'})`
                                : salteado
                                  ? `Salteado: ${salteado.motivo}`
                                  : `Habitual ~${t?.promedioLitrosHistorico.toLocaleString('es-AR')} L`}
                            </div>
                          </div>

                          {carga ? (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                aria-label={`Editar tambo ${t?.numeroTambo}`}
                                onClick={() => {
                                  setEditandoCargaId(carga.id);
                                  setTamboSelId(carga.tamboId);
                                  setLitrosCarga(carga.litros);
                                  setTempCarga(carga.temperaturaC);
                                  setAcidezOk(carga.acidezOk);
                                  setMetodoMedicion(carga.metodoMedicion);
                                  setNumeroRemito(carga.numeroRemito);
                                  setFotoTicketCarga(carga.fotoTicketUrl);
                                  setAvisoOcrCarga(null);
                                  setObsCarga(carga.observaciones ?? '');
                                  setVistaCabina('cargar_tambo');
                                }}
                                className="btn-classic btn-secondary min-h-0 p-2"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Eliminar tambo ${t?.numeroTambo}`}
                                onClick={() =>
                                  eliminarCargaTambo(parteActivo.id, viajeActivo.id, carga.id)
                                }
                                className="btn-classic btn-secondary min-h-0 p-2 text-[var(--danger-text)]"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            !salteado && (
                              <button
                                type="button"
                                onClick={() => abrirFormularioTambo(tId)}
                                className="btn-classic btn-primary min-h-0 py-2 px-4 text-sm"
                              >
                                Cargar
                              </button>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Estado Descarga & Acciones finales */}
                {viajeActivo.descarga && (
                  <div className="card-classic p-4 border-l-4 border-l-emerald-600 flex items-center justify-between">
                    <div>
                      <div className="text-xs text-muted-classic uppercase font-semibold">
                        Descarga registrada en planta
                      </div>
                      <div className="font-mono-tabular font-bold text-base text-[var(--success-text)]">
                        {viajeActivo.descarga.litrosDescargados.toLocaleString('es-AR')} L ·{' '}
                        {empresaViaje?.nombre}
                      </div>
                    </div>
                    <CheckCircle2 className="w-6 h-6 text-[var(--success-text)]" />
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setMostrarGasoil(true)}
                    className="btn-classic btn-secondary btn-cabina text-sm"
                  >
                    <Fuel className="w-4 h-4 text-[var(--brand-primary)]" /> Gasoil
                  </button>
                  <button
                    type="button"
                    onClick={() => setMostrarAveria(true)}
                    className="btn-classic btn-secondary btn-cabina text-sm text-[var(--danger-text)]"
                  >
                    <AlertTriangle className="w-4 h-4" /> Avería
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setKmLlegadaCierre(
                        parteActivo.kmLlegada ||
                          parteActivo.kmSalida + (recorridoViaje?.kmEstandar ?? 90),
                      );
                      setEsDomingoCierre(parteActivo.esDomingo);
                      setVistaCabina('cerrar');
                    }}
                    className="btn-classic btn-success btn-cabina col-span-2 sm:col-span-1 text-sm"
                  >
                    Cerrar y Enviar Parte
                  </button>
                </div>
              </div>
            )}

            {vistaCabina === 'cargar_tambo' && viajeActivo && (
              <div className="card-classic p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
                  <h3 className="font-heading text-lg font-bold">
                    {editandoCargaId ? 'Editar Parada en Tambo' : 'Registrar Carga en Tambo'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setVistaCabina('ruta')}
                    className="text-xs font-medium text-[var(--brand-soft-text)] underline"
                  >
                    Volver a ruta
                  </button>
                </div>

                {/* Asistente Voz / Texto */}
                <TicketOcrVoiceBar
                  contexto="tambo"
                  onDatosDetectados={(datos) => {
                    if (datos.litros !== undefined) setLitrosCarga(datos.litros);
                    if (datos.temperaturaC !== undefined) setTempCarga(datos.temperaturaC);
                    if (datos.numeroRemito) setNumeroRemito(datos.numeroRemito);
                  }}
                />

                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Tambo
                  </label>
                  <select
                    value={tamboSelId}
                    onChange={(e) => setTamboSelId(e.target.value)}
                    className="input-classic w-full"
                  >
                    {state.tambos.map((t) => (
                      <option key={t.id} value={t.id}>
                        Tambo {t.numeroTambo} — {t.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Acidez OK / Rechazada */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAcidezOk(true)}
                    className={`btn-classic text-sm ${acidezOk ? 'btn-success' : 'btn-secondary'}`}
                  >
                    Acidez OK (Carga normal)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAcidezOk(false)}
                    className={`btn-classic text-sm ${!acidezOk ? 'btn-danger' : 'btn-secondary'}`}
                  >
                    Leche Ácida (Rechazada)
                  </button>
                </div>

                {acidezOk ? (
                  <>
                    <StepperNumericInput
                      label="Litros cargados"
                      inputId="input-litros-carga"
                      value={litrosCarga}
                      onChange={setLitrosCarga}
                      step={100}
                      min={0}
                      unit="L"
                    />

                    <StepperNumericInput
                      label="Temperatura"
                      inputId="input-temp-carga"
                      value={tempCarga}
                      onChange={setTempCarga}
                      step={0.1}
                      min={0}
                      max={20}
                      decimal
                      unit="°C"
                      quickChips={[3.5, 3.8, 4.0, 4.2, 4.5, 5.0]}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-secondary-classic mb-1">
                          N.º Remito (correlativo sugerido)
                        </label>
                        <input
                          type="text"
                          value={numeroRemito}
                          onChange={(e) => setNumeroRemito(e.target.value)}
                          className="input-classic w-full font-mono-tabular"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-secondary-classic mb-1">
                          Método de medición
                        </label>
                        <select
                          value={metodoMedicion}
                          onChange={(e) =>
                            setMetodoMedicion(e.target.value as 'caudalimetro' | 'regla')
                          }
                          className="input-classic w-full"
                        >
                          <option value="caudalimetro">Caudalímetro</option>
                          <option value="regla">Regla / Varilla</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-secondary-classic">
                        Foto del remito / ticket (lectura automática al subir)
                      </label>
                      <input
                        type="file"
                        aria-label="Foto ticket tambo"
                        accept="image/*"
                        onChange={(e) => void manejarFotoTambo(e.target.files?.[0])}
                        className="input-classic w-full text-xs py-2"
                      />
                      {avisoOcrCarga && (
                        <div className="tone-brand rounded px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 w-full">
                          <ScanText className="w-3.5 h-3.5 shrink-0" /> {avisoOcrCarga}
                        </div>
                      )}
                      <p className="text-[11px] text-muted-classic">
                        Recordá archivar el remito físico firmado en cabina (respaldo comercial e
                        impositivo).
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="tone-danger rounded-md p-4 space-y-2.5 text-sm">
                    <div className="font-semibold">
                      Protocolo de rechazo por leche ácida · Notificar a{' '}
                      {empresaViaje?.areaAvisoAcidez ?? 'Producción Primaria'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setAvisoAcidezMedio('WhatsApp')}
                        className={`btn-classic min-h-0 py-1.5 px-3 text-xs ${
                          avisoAcidezMedio === 'WhatsApp' ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        Aviso por WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => setAvisoAcidezMedio('Teléfono')}
                        className={`btn-classic min-h-0 py-1.5 px-3 text-xs ${
                          avisoAcidezMedio === 'Teléfono' ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        Aviso telefónico
                      </button>
                    </div>
                  </div>
                )}

                {anomaliaActual.tieneAnomalia && (
                  <div
                    className={`rounded-md p-3 text-xs font-medium ${
                      anomaliaActual.severidad === 'critica' ? 'tone-danger' : 'tone-warning'
                    }`}
                  >
                    {anomaliaActual.motivos.join(' ')}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-secondary-classic mb-1">
                    Observaciones (opcional)
                  </label>
                  <input
                    type="text"
                    value={obsCarga}
                    onChange={(e) => setObsCarga(e.target.value)}
                    placeholder="Detalle adicional en parada..."
                    className="input-classic w-full"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const payload = {
                      empresaId: viajeActivo.empresaId,
                      tamboId: tamboSelId,
                      horaCarga: new Date().toTimeString().slice(0, 5),
                      litros: acidezOk ? litrosCarga : 0,
                      temperaturaC: tempCarga,
                      acidezOk,
                      metodoMedicion,
                      numeroRemito,
                      fotoTicketUrl: fotoTicketCarga,
                      avisoAcidezA: acidezOk ? undefined : empresaViaje?.areaAvisoAcidez,
                      avisoAcidezMedio: acidezOk ? undefined : avisoAcidezMedio,
                      avisoAcidezEn: acidezOk ? undefined : new Date().toISOString(),
                      observaciones: obsCarga,
                    };
                    if (editandoCargaId) {
                      actualizarCargaTambo(parteActivo.id, viajeActivo.id, editandoCargaId, payload);
                    } else {
                      registrarCargaTambo(parteActivo.id, viajeActivo.id, payload);
                    }
                    setVistaCabina('ruta');
                  }}
                  className="btn-classic btn-primary btn-cabina w-full text-base"
                >
                  {editandoCargaId ? 'Guardar cambios' : 'Confirmar carga de tambo'}
                </button>
              </div>
            )}

            {vistaCabina === 'saltear' && viajeActivo && (
              <div className="card-classic p-4 sm:p-5 space-y-3">
                <h3 className="font-heading text-lg font-bold">Registrar Tambo Salteado</h3>
                <select
                  value={tamboSaltearId}
                  onChange={(e) => setTamboSaltearId(e.target.value)}
                  className="input-classic w-full"
                >
                  {state.tambos.map((t) => (
                    <option key={t.id} value={t.id}>
                      Tambo {t.numeroTambo} — {t.nombre}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={motivoSalteado}
                  onChange={(e) => setMotivoSalteado(e.target.value)}
                  placeholder="Motivo (ej. camino cortado por lluvia, corte de luz)"
                  className="input-classic w-full"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      registrarTamboSalteado(parteActivo.id, viajeActivo.id, {
                        tamboId: tamboSaltearId,
                        motivo: motivoSalteado || 'Sin acceso por clima',
                      });
                      setVistaCabina('ruta');
                    }}
                    className="btn-classic btn-primary flex-1"
                  >
                    Confirmar salteado
                  </button>
                  <button
                    type="button"
                    onClick={() => setVistaCabina('ruta')}
                    className="btn-classic btn-secondary px-4"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {vistaCabina === 'descarga' && viajeActivo && (
              <div className="card-classic p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
                  <h3 className="font-heading text-lg font-bold">
                    Descarga en {empresaViaje?.nombre}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setVistaCabina('ruta')}
                    className="text-xs font-medium text-[var(--brand-soft-text)] underline"
                  >
                    Volver
                  </button>
                </div>

                <div className="subcard-classic p-3 font-mono-tabular text-sm">
                  Litros cargados en tambos:{' '}
                  <strong className="text-[var(--success-text)]">
                    {litrosCargadosViaje.toLocaleString('es-AR')} L
                  </strong>
                </div>

                <StepperNumericInput
                  label="Litros descargados en planta"
                  value={litrosDescarga}
                  onChange={setLitrosDescarga}
                  step={50}
                  min={0}
                  unit="L"
                />

                <div
                  className={`p-3 rounded-md text-xs font-mono-tabular ${
                    margenDescarga.superaMargenPreventivo ? 'tone-warning' : 'tone-success'
                  }`}
                >
                  Diferencia preventiva: {margenDescarga.diferenciaLitros} L (
                  {margenDescarga.porcentajeDiferencia}%) — Referencia {state.parametros.margenErrorPct}%
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-secondary-classic">
                    Foto de ticket de balanza / planta
                  </label>
                  <input
                    type="file"
                    aria-label="Foto ticket planta"
                    accept="image/*"
                    onChange={(e) => void manejarFotoDescarga(e.target.files?.[0])}
                    className="input-classic w-full text-xs py-2"
                  />
                  {avisoOcrDescarga && (
                    <div className="tone-brand rounded px-2.5 py-1.5 text-xs">{avisoOcrDescarga}</div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    registrarDescargaFabrica(parteActivo.id, viajeActivo.id, {
                      empresaId: viajeActivo.empresaId,
                      litrosDescargados: litrosDescarga,
                      fotoTicketUrl: fotoDescarga,
                      registradoEn: new Date().toISOString(),
                    });
                    setVistaCabina('ruta');
                  }}
                  className="btn-classic btn-success btn-cabina w-full"
                >
                  Guardar descarga en planta
                </button>
              </div>
            )}

            {vistaCabina === 'cerrar' && (
              <div className="card-classic p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
                  <h3 className="font-heading text-lg font-bold">Cierre y Envío de Parte</h3>
                  <button
                    type="button"
                    onClick={() => setVistaCabina('ruta')}
                    className="text-xs font-medium text-[var(--brand-soft-text)] underline"
                  >
                    Volver
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-secondary-classic mb-1">
                      Hora de llegada / fin
                    </label>
                    <input
                      type="time"
                      aria-label="Hora de fin"
                      value={horaFin}
                      onChange={(e) => setHoraFin(e.target.value)}
                      className="input-classic w-full font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-secondary-classic mb-1">
                      Kilómetros llegada (odómetro)
                    </label>
                    <input
                      type="number"
                      aria-label="Km Llegada"
                      value={kmLlegadaCierre}
                      onChange={(e) => setKmLlegadaCierre(Number(e.target.value) || 0)}
                      className="input-classic w-full font-mono-tabular font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="subcard-classic p-3 flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={esDomingoCierre}
                      onChange={(e) => setEsDomingoCierre(e.target.checked)}
                      className="w-4 h-4 accent-[var(--brand-primary)]"
                    />
                    Jornada de Domingo
                  </label>
                  <label className="subcard-classic p-3 flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={esFeriadoCierre}
                      onChange={(e) => setEsFeriadoCierre(e.target.checked)}
                      className="w-4 h-4 accent-[var(--brand-primary)]"
                    />
                    Día Feriado
                  </label>
                </div>

                {alertaHorarioCierre?.alerta && alertaHorarioCierre.motivo && (
                  <div
                    role="status"
                    className="tone-warning rounded-md p-3 text-xs font-medium flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{alertaHorarioCierre.motivo}</span>
                  </div>
                )}

                <SlideToConfirm
                  label="Deslizá para enviar parte a revisión"
                  onConfirm={() => {
                    cerrarYEnviarParte(parteActivo.id, {
                      horaFin,
                      kmSalida: parteActivo.kmSalida,
                      kmLlegada: kmLlegadaCierre,
                      esDomingo: esDomingoCierre,
                      esFeriado: esFeriadoCierre,
                    });
                    setVistaCabina('ruta');
                  }}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Dock inferior fijo en Cabina */}
      <nav
        aria-label="Navegación Cabina"
        className="dock-cabina fixed bottom-0 inset-x-0 z-30 px-3 py-2 no-print"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => {
              setVistaPrincipal('jornada');
              setVistaCabina('ruta');
            }}
            className={`btn-classic min-h-[46px] flex-col gap-0.5 py-1.5 text-[11px] ${
              vistaPrincipal === 'jornada' && vistaCabina === 'ruta'
                ? 'btn-primary'
                : 'btn-secondary'
            }`}
          >
            <Route className="w-4 h-4" /> Ruta
          </button>

          <button
            type="button"
            disabled={!parteActivo}
            onClick={() => {
              setVistaPrincipal('jornada');
              abrirFormularioTambo();
            }}
            className={`btn-classic min-h-[46px] flex-col gap-0.5 py-1.5 text-[11px] ${
              vistaPrincipal === 'jornada' && vistaCabina === 'cargar_tambo'
                ? 'btn-primary'
                : 'btn-secondary'
            }`}
          >
            <Plus className="w-4 h-4" /> Tambo
          </button>

          <button
            type="button"
            disabled={!parteActivo}
            onClick={() => {
              setVistaPrincipal('jornada');
              setLitrosDescarga(litrosCargadosViaje);
              setAvisoOcrDescarga(null);
              setVistaCabina('descarga');
            }}
            className={`btn-classic min-h-[46px] flex-col gap-0.5 py-1.5 text-[11px] ${
              vistaPrincipal === 'jornada' && vistaCabina === 'descarga'
                ? 'btn-primary'
                : 'btn-secondary'
            }`}
          >
            <ClipboardList className="w-4 h-4" /> Descarga
          </button>

          <button
            type="button"
            onClick={() => setVistaPrincipal('mi_mes')}
            className={`btn-classic min-h-[46px] flex-col gap-0.5 py-1.5 text-[11px] ${
              vistaPrincipal === 'mi_mes' ? 'btn-primary' : 'btn-secondary'
            }`}
          >
            <Calendar className="w-4 h-4" /> Mi Mes
          </button>
        </div>
      </nav>

      {mostrarGasoil && (
        <CargaCombustibleModal
          camionId={parteActivo?.camionId ?? camionInicioId}
          empleadoId={empleado.id}
          parteId={parteActivo?.id}
          onClose={() => setMostrarGasoil(false)}
        />
      )}

      {mostrarAveria && (
        <ReportarAveriaModal
          camionId={parteActivo?.camionId ?? camionInicioId}
          empleadoId={empleado.id}
          parteId={parteActivo?.id}
          onClose={() => setMostrarAveria(false)}
        />
      )}

      {mostrarPinRetorno && (
        <PinConfirmModal
          titulo="Regresar a Modo Empleador"
          descripcion="Ingresá tu PIN personal de Empleador para salir de la Vista de Chofer."
          onValidar={(pin) => cambiarVistaConPin('empleador', pin)}
          onClose={() => setMostrarPinRetorno(false)}
        />
      )}

      {mostrarCambiarPin && (
        <CambiarPinInicialModal onClose={() => setMostrarCambiarPin(false)} />
      )}

      {mostrarConformidadVial && (
        <ConformidadVialModal onClose={() => setMostrarConformidadVial(false)} />
      )}
    </div>
  );
};
