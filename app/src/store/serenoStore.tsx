import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  calcularOdometroEncadenado,
  calcularRendimientoCombustible,
  clasificarConfianzaParte,
  clonarEscalaConPorcentaje,
  clonarTarifaConPorcentaje,
  generarPlanCuotas,
  propagarKilometrosFlota,
  validarCambioPosicionCubierta,
  type NivelVisibilidadChofer,
  type TarifaEmpresa,
} from '@sereno/core';
import { crearEstadoInicialSeed, type SerenoAppState } from '../data/seedAppState';
import { supabase, supabaseConfigured } from '../lib/supabase';
import {
  altaChoferConPinSupabase,
  autenticarConPinSupabase,
  cambiarMiPinSupabase,
  cerrarSesionSupabase,
  descargarEstadoDesdeSupabase,
  gestionarPerfilRemotoSupabase,
  limpiarDatosPruebaSupabase,
  registrarConformidadVialSupabase,
  sincronizarConSupabase,
  suscribirRealtimeSupabase,
  verificarPinActualSupabase,
  type EstadoSincronizacion,
} from '../services/supabaseSyncService';
import type {
  AdelantoRegistro,
  AuditLogRegistro,
  AusenciaRegistro,
  AveriaCamion,
  BackupExcelRegistro,
  Camion,
  CargaCombustible,
  CargaTambo,
  ChequeRegistro,
  CobroFabricaRegistro,
  Cubierta,
  DescargaFabrica,
  Empleado,
  GastoRegistro,
  LiquidacionFabricaRegistro,
  LiquidacionSueldoEstado,
  ParametrosSistema,
  ParteDiario,
  PerfilUsuario,
  PrestamoMutualRegistro,
  Recorrido,
  SolicitudCorreccion,
  Tambo,
  TamboSalteado,
  VencimientoRegistro,
} from '../types/models';

function nuevoId(prefijo: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefijo}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

const STORAGE_KEY_STATE = 'sereno_transporte_state_v1';
const STORAGE_KEY_SESSION = 'sereno_transporte_session_v1';
const STORAGE_KEY_QUEUE = 'sereno_transporte_offline_queue_v1';

interface ColaSyncItem {
  id: string;
  descripcion: string;
  creadoEn: string;
}

interface SessionState {
  perfilId: string | null;
  vistaActiva: 'empleador' | 'contaduria' | 'empleado' | null;
  temaOscuro: boolean;
  mesActivo: string;
  fechaOperativa: string;
}

interface SerenoContextValue {
  state: SerenoAppState;
  perfilActual: PerfilUsuario | null;
  vistaActiva: 'empleador' | 'contaduria' | 'empleado' | null;
  temaOscuro: boolean;
  mesActivo: string;
  fechaOperativa: string;
  colaOffline: ColaSyncItem[];
  online: boolean;
  estadoSync: EstadoSincronizacion;
  sincronizarAhora: () => Promise<void>;
  setMesActivo: (mes: string) => void;
  loginConPin: (alias: string, pin: string) => Promise<{ ok: boolean; mensaje?: string }>;
  loginDemoRapido: (perfilId: string) => void;
  cerrarSesion: () => void;
  cambiarVistaConPin: (vista: 'empleador' | 'empleado', pin?: string) => Promise<boolean>;
  cambiarMiPin: (pinActual: string, pinNuevo: string) => Promise<{ ok: boolean; mensaje?: string }>;
  aceptarConformidadVial: () => Promise<{ ok: boolean; mensaje?: string }>;
  toggleTema: () => void;
  // M2 & Operación Chofer
  iniciarParteDiario: (params: {
    empleadoId: string;
    fecha: string;
    camionId: string;
    recorridoId: string;
    horaInicio: string;
    kmSalida: number;
    motivoCambioCamion?: string;
    cargaTardia?: boolean;
  }) => ParteDiario;
  registrarCargaTambo: (
    parteId: string,
    viajeId: string,
    carga: Omit<CargaTambo, 'id'>,
  ) => void;
  actualizarCargaTambo: (
    parteId: string,
    viajeId: string,
    cargaId: string,
    cambios: Partial<CargaTambo>,
  ) => void;
  eliminarCargaTambo: (parteId: string, viajeId: string, cargaId: string) => void;
  registrarTamboSalteado: (
    parteId: string,
    viajeId: string,
    salteado: Omit<TamboSalteado, 'id' | 'creadoEn'>,
  ) => void;
  registrarDescargaFabrica: (parteId: string, viajeId: string, descarga: DescargaFabrica) => void;
  iniciarSegundoViaje: (parteId: string, recorridoId: string, empresaId: string) => void;
  cerrarYEnviarParte: (
    parteId: string,
    datos: {
      horaFin: string;
      kmSalida: number;
      kmLlegada: number;
      esDomingo: boolean;
      esFeriado: boolean;
      observaciones?: string;
    },
  ) => void;
  solicitarCorreccionParte: (parteId: string, empleadoId: string, motivo: string) => void;
  reportarAveria: (averia: Omit<AveriaCamion, 'id' | 'creadoEn' | 'estado'>) => void;
  registrarCargaCombustible: (
    carga: Omit<CargaCombustible, 'id' | 'rendimientoL100'>,
  ) => { rendimientoL100: number; superaUmbral: boolean };
  solicitarAdelanto: (adelanto: Omit<AdelantoRegistro, 'id' | 'estado'>) => void;
  solicitarAusencia: (ausencia: Omit<AusenciaRegistro, 'id' | 'aprobada'>) => void;
  // M3 & M4 Empleador
  aprobarParte: (parteId: string) => void;
  aprobarPartesLimpiosEnLote: () => number;
  devolverParte: (parteId: string, motivo: string) => void;
  editarParteComoEmpleador: (parteId: string, cambios: Partial<ParteDiario>, motivo: string) => void;
  resolverSolicitudCorreccion: (solicitudId: string, aprobar: boolean) => void;
  actualizarEstadoAveria: (averiaId: string, estado: AveriaCamion['estado']) => void;
  rotarCubiertas: (
    camionId: string,
    origenId: string,
    destinoId: string,
  ) => { ok: boolean; mensaje?: string };
  actualizarMedicionCubierta: (cubiertaId: string, profundidadMm: number, dot: string, recapados: number) => {
    ok: boolean;
    mensaje?: string;
  };
  aplicarCambioRecorridoWhatsApp: (recorridoId: string, tambosOrdenadosIds: string[]) => void;
  registrarDespachoCamionHabitual: (empleadoId: string, camionId: string, motivo: string) => void;
  gestionarUsuarioPin: (perfilId: string, accion: 'revocar' | 'reactivar' | 'reset_pin', nuevoPin?: string) => void;
  crearEmpleadoYPerfil: (datos: {
    nombre: string;
    dni: string;
    cuil: string;
    categoria: 'corta' | 'larga';
    antiguedadPct: number;
    camionHabitualId: string;
    recorridoHabitualId: string;
    alias: string;
    pin: string;
  }) => Promise<{ ok: boolean; mensaje?: string }>;
  limpiarDatosPruebaProduccion: (confirmacion: string) => Promise<{ ok: boolean; mensaje: string }>;
  cambiarNivelVisibilidadChofer: (nivel: NivelVisibilidadChofer) => void;
  actualizarParametrosSistema: (cambios: Partial<ParametrosSistema>, detalleAudit?: string) => void;
  aprobarAdelanto: (adelantoId: string, aprobar: boolean) => void;
  aprobarAusencia: (ausenciaId: string, aprobar: boolean) => void;
  // F2: ABM Maestros, Vencimientos y Service
  guardarTambo: (tambo: Omit<Tambo, 'id'> & { id?: string }) => void;
  guardarCamion: (camion: Omit<Camion, 'id'> & { id?: string }) => void;
  registrarServiceRealizado: (camionId: string) => void;
  guardarRecorrido: (recorrido: Omit<Recorrido, 'id'> & { id?: string }) => void;
  guardarORenovarVencimiento: (vencimiento: Omit<VencimientoRegistro, 'id'> & { id?: string }) => void;
  renovarVencimientoUnAnio: (vencimientoId: string) => void;
  // Contaduría F1, F7, F8 & Cierre
  guardarEstadoLiquidacion: (registro: LiquidacionSueldoEstado) => void;
  clonarEscalaSalarialMes: (mesOrigen: string, mesDestino: string, porcentaje: number) => void;
  actualizarEscalaSalarial: (escala: SerenoAppState['escalas'][number]) => void;
  clonarTarifaConAumento: (tarifaId: string, fechaVigencia: string, porcentaje: number) => void;
  agregarTarifa: (tarifa: TarifaEmpresa) => void;
  agregarCheque: (cheque: Omit<ChequeRegistro, 'id'>) => void;
  actualizarEstadoCheque: (
    chequeId: string,
    estado: ChequeRegistro['estado'],
    chequeReemplazoId?: string,
  ) => void;
  agregarGasto: (gasto: Omit<GastoRegistro, 'id'>, chequesEndosadosIds?: string[]) => void;
  generarGastosFijosMes: (mes: string) => number;
  registrarConciliacionFabrica: (liq: Omit<LiquidacionFabricaRegistro, 'id'>) => void;
  registrarCobroFabrica: (cobro: Omit<CobroFabricaRegistro, 'id'>) => void;
  registrarPrestamoMutual: (prestamo: Omit<PrestamoMutualRegistro, 'id'>) => void;
  registrarPagoCuotaMutual: (prestamoId: string) => void;
  registrarAdelantoEnCuotas: (params: {
    empleadoId: string;
    montoTotalCentavos: number;
    cantidadCuotas: number;
    mesInicio: string;
    motivo: string;
  }) => void;
  cerrarMesContable: (mes: string) => { ok: boolean; mensaje: string };
  reabrirMesContable: (mes: string, motivo: string) => void;
  registrarBackupHistorial: (backup: Omit<BackupExcelRegistro, 'id'>) => void;
  importarDatosHistoricos: (datos: {
    cheques: Array<Omit<ChequeRegistro, 'id'>>;
    gastos: Array<Omit<GastoRegistro, 'id'>>;
  }) => void;
  restaurarDatosDemo: () => void;
}

const SerenoContext = createContext<SerenoContextValue | null>(null);

function sanitizarPerfilesSiCloud(perfiles: PerfilUsuario[]): PerfilUsuario[] {
  return supabaseConfigured ? perfiles.map((p) => ({ ...p, pin: '' })) : perfiles;
}

function cargarEstadoInicial(): SerenoAppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STATE);
    if (raw) {
      const parsed = JSON.parse(raw) as SerenoAppState;
      return supabaseConfigured
        ? { ...parsed, perfiles: sanitizarPerfilesSiCloud(parsed.perfiles ?? []) }
        : parsed;
    }
  } catch {
    // Fallback a semilla
  }
  const seed = crearEstadoInicialSeed();
  return supabaseConfigured
    ? { ...seed, perfiles: sanitizarPerfilesSiCloud(seed.perfiles) }
    : seed;
}

function cargarSesionInicial(): SessionState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SESSION);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SessionState>;
      return {
        perfilId: parsed.perfilId ?? null,
        vistaActiva: parsed.vistaActiva ?? null,
        temaOscuro: Boolean(parsed.temaOscuro),
        mesActivo: parsed.mesActivo ?? '2026-11',
        fechaOperativa: parsed.fechaOperativa ?? '2026-11-25',
      };
    }
  } catch {
    // ignore
  }
  return {
    perfilId: null,
    vistaActiva: null,
    temaOscuro: false,
    mesActivo: '2026-11',
    fechaOperativa: '2026-11-25',
  };
}

export const SerenoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<SerenoAppState>(cargarEstadoInicial);
  const [session, setSession] = useState<SessionState>(cargarSesionInicial);
  const [colaOffline, setColaOffline] = useState<ColaSyncItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_QUEUE);
      return raw ? (JSON.parse(raw) as ColaSyncItem[]) : [];
    } catch {
      return [];
    }
  });
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [estadoSync, setEstadoSync] = useState<EstadoSincronizacion>({
    modo: supabaseConfigured ? 'conectado' : 'local',
    mensaje: supabaseConfigured ? 'Supabase configurado y listo' : 'Guardado local en el dispositivo',
  });

  const perfilActual =
    session.perfilId ? state.perfiles.find((p) => p.id === session.perfilId) ?? null : null;

  const stateRef = useRef(state);
  stateRef.current = state;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const perfilActualRef = useRef(perfilActual);
  perfilActualRef.current = perfilActual;

  const omitirAutoSyncRef = useRef(false);
  const hidratandoRef = useRef(false);
  const ultimaSyncPropiaAtRef = useRef(0);

  const aplicarEstadoRemoto = (remoto: SerenoAppState, perfilPreferido?: PerfilUsuario) => {
    const perfilesBase = sanitizarPerfilesSiCloud(remoto.perfiles);
    const perfilesFinales = perfilPreferido
      ? perfilesBase.some((p) => p.id === perfilPreferido.id)
        ? perfilesBase.map((p) =>
            p.id === perfilPreferido.id
              ? {
                  ...p,
                  pin: '',
                  debeCambiarPin: perfilPreferido.debeCambiarPin ?? p.debeCambiarPin,
                  aceptoNormasVialesEn:
                    p.aceptoNormasVialesEn ?? perfilPreferido.aceptoNormasVialesEn ?? null,
                }
              : p,
          )
        : [{ ...perfilPreferido, pin: '' }, ...perfilesBase]
      : perfilesBase;
    omitirAutoSyncRef.current = true;
    setState({ ...remoto, perfiles: perfilesFinales });
  };

  useEffect(() => {
    try {
      const paraPersistir: SerenoAppState = supabaseConfigured
        ? { ...state, perfiles: sanitizarPerfilesSiCloud(state.perfiles) }
        : state;
      localStorage.setItem(STORAGE_KEY_STATE, JSON.stringify(paraPersistir));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(session));
    } catch {
      // ignore
    }
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('theme-dark', session.temaOscuro);
      document.body.classList.toggle('theme-dark', session.temaOscuro);
    }
  }, [session]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_QUEUE, JSON.stringify(colaOffline));
    } catch {
      // ignore
    }
  }, [colaOffline]);

  useEffect(() => {
    if (!supabaseConfigured || !supabase) return;
    let cancelado = false;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (cancelado) return;
      if (!data.session) {
        if (sessionRef.current.perfilId) {
          setSession((prev) => ({ ...prev, perfilId: null, vistaActiva: null }));
        }
        return;
      }
      const perfil = perfilActualRef.current;
      if (!perfil) return;
      hidratandoRef.current = true;
      try {
        const remoto = await descargarEstadoDesdeSupabase(perfil.rol, stateRef.current);
        if (!cancelado && remoto) {
          aplicarEstadoRemoto(remoto, perfil);
          setEstadoSync({
            modo: 'conectado',
            ultimaSincronizacion: new Date().toISOString(),
            mensaje: 'Estado restaurado desde Supabase Cloud.',
          });
        }
      } finally {
        hidratandoRef.current = false;
      }
    });
    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    if (!supabaseConfigured || !session.perfilId || !online) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const desuscribir = suscribirRealtimeSupabase(() => {
      if (Date.now() - ultimaSyncPropiaAtRef.current < 1500) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const perfil = perfilActualRef.current;
        if (!perfil || hidratandoRef.current) return;
        hidratandoRef.current = true;
        try {
          const remoto = await descargarEstadoDesdeSupabase(perfil.rol, stateRef.current);
          if (remoto) {
            aplicarEstadoRemoto(remoto, perfil);
            setEstadoSync({
              modo: 'conectado',
              ultimaSincronizacion: new Date().toISOString(),
              mensaje: 'Actualizado en vivo desde Supabase.',
            });
          }
        } finally {
          hidratandoRef.current = false;
        }
      }, 500);
    });
    return () => {
      if (timer) clearTimeout(timer);
      desuscribir();
    };
  }, [session.perfilId, online]);

  const sincronizarAhora = async () => {
    setEstadoSync({ modo: 'sincronizando', mensaje: 'Sincronizando...' });
    ultimaSyncPropiaAtRef.current = Date.now();
    const res = await sincronizarConSupabase(
      stateRef.current,
      perfilActualRef.current?.rol ?? 'empleador',
    );
    if (res.modo === 'conectado') {
      ultimaSyncPropiaAtRef.current = Date.now();
    }
    setEstadoSync(res);
    if (res.modo === 'conectado' || res.modo === 'local') {
      setColaOffline([]);
    }
  };

  useEffect(() => {
    if (!supabaseConfigured || !session.perfilId || !online) return;
    if (omitirAutoSyncRef.current) {
      omitirAutoSyncRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void sincronizarAhora();
    }, 900);
    return () => clearTimeout(timer);
  }, [state, online, session.perfilId]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      setColaOffline([]);
      if (supabaseConfigured && sessionRef.current.perfilId) {
        void sincronizarAhora();
      }
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const encolarSiOffline = (descripcion: string) => {
    if (!online) {
      setColaOffline((prev) => [
        { id: nuevoId('q'), descripcion, creadoEn: new Date().toISOString() },
        ...prev,
      ]);
    }
  };

  const registrarAudit = (
    prevAudit: AuditLogRegistro[],
    tabla: string,
    registroId: string,
    accion: string,
    motivo: string,
    detalle?: string,
  ): AuditLogRegistro[] => {
    const actor = perfilActual;
    return [
      {
        id: nuevoId('aud'),
        ocurridoEn: new Date().toISOString(),
        actorNombre: actor?.nombreVisible ?? 'Sistema',
        actorRol: actor?.rol ?? 'empleador',
        tabla,
        registroId,
        accion,
        motivo,
        detalle,
      },
      ...prevAudit,
    ];
  };

  const loginConPin: SerenoContextValue['loginConPin'] = async (alias, pin) => {
    if (supabaseConfigured) {
      const res = await autenticarConPinSupabase(alias, pin);
      if (!res.ok || !res.perfil) {
        return { ok: false, mensaje: res.mensaje ?? 'Credenciales incorrectas.' };
      }

      const perfilRemoto: PerfilUsuario = { ...res.perfil, pin: '' };
      const baseConPerfil: SerenoAppState = {
        ...stateRef.current,
        perfiles: stateRef.current.perfiles.some((p) => p.id === perfilRemoto.id)
          ? sanitizarPerfilesSiCloud(
              stateRef.current.perfiles.map((p) => (p.id === perfilRemoto.id ? perfilRemoto : p)),
            )
          : [perfilRemoto, ...sanitizarPerfilesSiCloud(stateRef.current.perfiles)],
      };

      const estadoRemoto = await descargarEstadoDesdeSupabase(perfilRemoto.rol, baseConPerfil);
      aplicarEstadoRemoto(estadoRemoto ?? baseConPerfil, perfilRemoto);
      setEstadoSync({
        modo: 'conectado',
        ultimaSincronizacion: new Date().toISOString(),
        mensaje: 'Sesión sincronizada con Supabase Cloud.',
      });
      setSession((prev) => ({
        ...prev,
        perfilId: perfilRemoto.id,
        vistaActiva: perfilRemoto.rol,
      }));
      return { ok: true };
    }

    const perfil = state.perfiles.find(
      (p) => p.alias.toLowerCase() === alias.trim().toLowerCase(),
    );
    if (!perfil) {
      return { ok: false, mensaje: 'Usuario no encontrado.' };
    }
    if (!perfil.activo) {
      return { ok: false, mensaje: 'Acceso revocado por el Empleador.' };
    }
    if (perfil.bloqueadoHasta && new Date(perfil.bloqueadoHasta).getTime() > Date.now()) {
      return { ok: false, mensaje: 'Usuario bloqueado temporalmente por intentos fallidos.' };
    }
    if (perfil.pin !== pin) {
      const intentos = perfil.intentosFallidos + 1;
      const bloqueadoHasta =
        intentos >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
      setState((prev) => ({
        ...prev,
        perfiles: prev.perfiles.map((p) =>
          p.id === perfil.id ? { ...p, intentosFallidos: intentos, bloqueadoHasta } : p,
        ),
      }));
      return {
        ok: false,
        mensaje:
          intentos >= 5
            ? 'PIN incorrecto (5 intentos). Usuario bloqueado por 15 min.'
            : `PIN incorrecto (intento ${intentos}/5).`,
      };
    }

    setState((prev) => ({
      ...prev,
      perfiles: prev.perfiles.map((p) =>
        p.id === perfil.id ? { ...p, intentosFallidos: 0, bloqueadoHasta: null } : p,
      ),
    }));
    setSession((prev) => ({ ...prev, perfilId: perfil.id, vistaActiva: perfil.rol }));
    return { ok: true };
  };

  const loginDemoRapido: SerenoContextValue['loginDemoRapido'] = (perfilId) => {
    if (supabaseConfigured) return;
    const perfil = state.perfiles.find((p) => p.id === perfilId && p.activo);
    if (!perfil) return;
    setSession((prev) => ({ ...prev, perfilId: perfil.id, vistaActiva: perfil.rol }));
  };

  const cerrarSesion = () => {
    setSession((prev) => ({ ...prev, perfilId: null, vistaActiva: null }));
    if (supabaseConfigured) {
      void cerrarSesionSupabase();
    }
  };

  const cambiarVistaConPin: SerenoContextValue['cambiarVistaConPin'] = async (vista, pin) => {
    if (!perfilActual || perfilActual.rol !== 'empleador') return false;
    if (vista === 'empleador') {
      if (!pin) return false;
      if (supabaseConfigured) {
        const ok = await verificarPinActualSupabase(pin);
        if (!ok) return false;
      } else if (pin !== perfilActual.pin) {
        return false;
      }
    }
    setSession((prev) => ({ ...prev, vistaActiva: vista }));
    return true;
  };

  const cambiarMiPin: SerenoContextValue['cambiarMiPin'] = async (pinActual, pinNuevo) => {
    if (!perfilActual) {
      return { ok: false, mensaje: 'No hay sesión activa.' };
    }
    if (!/^\d{4,6}$/.test(pinNuevo)) {
      return { ok: false, mensaje: 'El nuevo PIN debe tener entre 4 y 6 números.' };
    }

    if (supabaseConfigured) {
      const res = await cambiarMiPinSupabase(perfilActual.alias, pinActual, pinNuevo);
      if (!res.ok) return res;
      omitirAutoSyncRef.current = true;
      setState((prev) => ({
        ...prev,
        perfiles: prev.perfiles.map((p) =>
          p.id === perfilActual.id ? { ...p, pin: '', debeCambiarPin: false } : p,
        ),
      }));
      return res;
    }

    if (perfilActual.pin !== pinActual) {
      return { ok: false, mensaje: 'El PIN actual ingresado es incorrecto.' };
    }
    if (pinNuevo === pinActual) {
      return { ok: false, mensaje: 'Elegí un PIN distinto al actual.' };
    }

    setState((prev) => ({
      ...prev,
      perfiles: prev.perfiles.map((p) =>
        p.id === perfilActual.id
          ? {
              ...p,
              pin: pinNuevo,
              debeCambiarPin: false,
              intentosFallidos: 0,
              bloqueadoHasta: null,
            }
          : p,
      ),
      auditLog: registrarAudit(
        prev.auditLog,
        'perfiles',
        perfilActual.id,
        'RPC',
        'Actualización de PIN personal',
      ),
    }));
    return { ok: true, mensaje: 'PIN actualizado correctamente.' };
  };

  const aceptarConformidadVial: SerenoContextValue['aceptarConformidadVial'] = async () => {
    if (!perfilActual) {
      return { ok: false, mensaje: 'No hay sesión activa.' };
    }
    let fechaIso = new Date().toISOString();
    if (supabaseConfigured) {
      const res = await registrarConformidadVialSupabase();
      if (!res.ok) {
        return { ok: false, mensaje: res.mensaje };
      }
      if (res.fechaIso) fechaIso = res.fechaIso;
      omitirAutoSyncRef.current = true;
    }

    setState((prev) => ({
      ...prev,
      perfiles: prev.perfiles.map((p) =>
        p.id === perfilActual.id ? { ...p, aceptoNormasVialesEn: fechaIso } : p,
      ),
      auditLog: supabaseConfigured
        ? prev.auditLog
        : registrarAudit(
            prev.auditLog,
            'perfiles',
            perfilActual.id,
            'RPC',
            'Aceptación digital de normas viales (Ley 24.449), PIN personal y Ley 25.326',
          ),
    }));
    return { ok: true };
  };

  const toggleTema = () => {
    setSession((prev) => ({ ...prev, temaOscuro: !prev.temaOscuro }));
  };

  const setMesActivo = (mes: string) => {
    if (!/^\d{4}-\d{2}$/.test(mes)) return;
    setSession((prev) => ({
      ...prev,
      mesActivo: mes,
      fechaOperativa: mes === '2026-11' ? '2026-11-25' : `${mes}-15`,
    }));
  };

  const iniciarParteDiario: SerenoContextValue['iniciarParteDiario'] = (params) => {
    const rec = state.recorridos.find((r) => r.id === params.recorridoId) ?? state.recorridos[0];
    const cam = state.camiones.find((c) => c.id === params.camionId) ?? state.camiones[0];
    const odoSugerido = calcularOdometroEncadenado(
      params.kmSalida || cam.odometroActualKm,
      rec?.kmEstandar ?? 90,
    );
    const fechaDia = new Date(`${params.fecha}T12:00:00Z`).getUTCDay();

    const nuevo: ParteDiario = {
      id: nuevoId('parte'),
      fecha: params.fecha,
      empleadoId: params.empleadoId,
      camionId: params.camionId,
      recorridoId: params.recorridoId,
      horaInicio: params.horaInicio,
      kmSalida: odoSugerido.kmSalidaSugerido,
      kmLlegada: odoSugerido.kmLlegadaSugerido,
      esDomingo: fechaDia === 0,
      esFeriado: false,
      cargaTardia: Boolean(params.cargaTardia),
      motivoCambioCamion: params.motivoCambioCamion,
      estado: 'borrador',
      viajes: [
        {
          id: nuevoId('viaje'),
          numeroViaje: 1,
          recorridoId: params.recorridoId,
          empresaId: rec.empresaId,
          camionId: params.camionId,
          kmRecorridos: rec?.kmEstandar ?? 90,
          horaSalida: params.horaInicio,
          cargas: [],
          tambosSalteados: [],
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      partes: [nuevo, ...prev.partes],
    }));
    encolarSiOffline(`Inicio de parte ${params.fecha}`);
    return nuevo;
  };

  const registrarCargaTambo: SerenoContextValue['registrarCargaTambo'] = (
    parteId,
    viajeId,
    carga,
  ) => {
    const nuevaCarga: CargaTambo = { ...carga, id: nuevoId('carga') };
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.id !== parteId
          ? p
          : {
              ...p,
              viajes: p.viajes.map((v) =>
                v.id !== viajeId ? v : { ...v, cargas: [...v.cargas, nuevaCarga] },
              ),
            },
      ),
    }));
    encolarSiOffline(`Carga tambo ${carga.numeroRemito}`);
  };

  const actualizarCargaTambo: SerenoContextValue['actualizarCargaTambo'] = (
    parteId,
    viajeId,
    cargaId,
    cambios,
  ) => {
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.id !== parteId || (p.estado !== 'borrador' && p.estado !== 'devuelto')
          ? p
          : {
              ...p,
              viajes: p.viajes.map((v) =>
                v.id !== viajeId
                  ? v
                  : {
                      ...v,
                      cargas: v.cargas.map((c) => (c.id === cargaId ? { ...c, ...cambios } : c)),
                    },
              ),
            },
      ),
    }));
  };

  const eliminarCargaTambo: SerenoContextValue['eliminarCargaTambo'] = (
    parteId,
    viajeId,
    cargaId,
  ) => {
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.id !== parteId || (p.estado !== 'borrador' && p.estado !== 'devuelto')
          ? p
          : {
              ...p,
              viajes: p.viajes.map((v) =>
                v.id !== viajeId ? v : { ...v, cargas: v.cargas.filter((c) => c.id !== cargaId) },
              ),
            },
      ),
    }));
  };

  const registrarTamboSalteado: SerenoContextValue['registrarTamboSalteado'] = (
    parteId,
    viajeId,
    salteado,
  ) => {
    const item: TamboSalteado = {
      ...salteado,
      id: nuevoId('salt'),
      creadoEn: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.id !== parteId
          ? p
          : {
              ...p,
              viajes: p.viajes.map((v) =>
                v.id !== viajeId
                  ? v
                  : { ...v, tambosSalteados: [...v.tambosSalteados, item] },
              ),
            },
      ),
    }));
  };

  const registrarDescargaFabrica: SerenoContextValue['registrarDescargaFabrica'] = (
    parteId,
    viajeId,
    descarga,
  ) => {
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.id !== parteId
          ? p
          : {
              ...p,
              viajes: p.viajes.map((v) =>
                v.id !== viajeId ? v : { ...v, descarga },
              ),
            },
      ),
    }));
    encolarSiOffline(`Descarga ${descarga.litrosDescargados} L`);
  };

  const iniciarSegundoViaje: SerenoContextValue['iniciarSegundoViaje'] = (
    parteId,
    recorridoId,
    empresaId,
  ) => {
    const rec = state.recorridos.find((r) => r.id === recorridoId);
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) => {
        if (p.id !== parteId || p.viajes.length >= 2) return p;
        return {
          ...p,
          viajes: [
            ...p.viajes,
            {
              id: nuevoId('viaje'),
              numeroViaje: 2,
              recorridoId,
              empresaId,
              camionId: p.camionId,
              kmRecorridos: rec?.kmEstandar ?? 80,
              horaSalida: '13:30',
              cargas: [],
              tambosSalteados: [],
            },
          ],
        };
      }),
    }));
  };

  const cerrarYEnviarParte: SerenoContextValue['cerrarYEnviarParte'] = (parteId, datos) => {
    setState((prev) => {
      const parte = prev.partes.find((p) => p.id === parteId);
      if (!parte) return prev;

      const camion = prev.camiones.find((c) => c.id === parte.camionId);
      let camiones = prev.camiones;
      let cubiertas = prev.cubiertas;

      // M2: Propaga automáticamente km del odómetro al camión y a las cubiertas montadas
      if (camion && datos.kmLlegada > camion.odometroActualKm) {
        const cubCamion = prev.cubiertas.filter((cb) => cb.camionId === camion.id);
        const prop = propagarKilometrosFlota({
          odometroActualCamionKm: camion.odometroActualKm,
          nuevoOdometroKm: datos.kmLlegada,
          cubiertasCamion: cubCamion,
        });
        camiones = prev.camiones.map((c) =>
          c.id === camion.id ? { ...c, odometroActualKm: prop.odometroActualizadoKm } : c,
        );
        const mapCub = new Map(prop.cubiertasActualizadas.map((cb) => [cb.id, cb]));
        cubiertas = prev.cubiertas.map((cb) => mapCub.get(cb.id) ?? cb);
      }

      const kmTotalesParte = Math.max(0, datos.kmLlegada - datos.kmSalida);

      return {
        ...prev,
        camiones,
        cubiertas,
        partes: prev.partes.map((p) =>
          p.id !== parteId
            ? p
            : {
                ...p,
                horaFin: datos.horaFin,
                kmSalida: datos.kmSalida,
                kmLlegada: datos.kmLlegada,
                esDomingo: datos.esDomingo,
                esFeriado: datos.esFeriado,
                observaciones: datos.observaciones,
                estado: 'enviado',
                motivoDevolucion: undefined,
                viajes: p.viajes.map((v, i) =>
                  i === 0 ? { ...v, kmRecorridos: kmTotalesParte || v.kmRecorridos } : v,
                ),
              },
        ),
        auditLog: registrarAudit(
          prev.auditLog,
          'partes_diarios',
          parteId,
          'UPDATE',
          'Parte diario cerrado y enviado por chofer',
        ),
      };
    });
    encolarSiOffline(`Envío de parte ${parteId}`);
  };

  const solicitarCorreccionParte: SerenoContextValue['solicitarCorreccionParte'] = (
    parteId,
    empleadoId,
    motivo,
  ) => {
    const sol: SolicitudCorreccion = {
      id: nuevoId('sol'),
      parteId,
      empleadoId,
      motivo,
      estado: 'pendiente',
      creadoEn: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      solicitudesCorreccion: [sol, ...prev.solicitudesCorreccion],
    }));
  };

  const reportarAveria: SerenoContextValue['reportarAveria'] = (averia) => {
    const nueva: AveriaCamion = {
      ...averia,
      id: nuevoId('av'),
      estado: 'abierta',
      creadoEn: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, averias: [nueva, ...prev.averias] }));
  };

  const registrarCargaCombustible: SerenoContextValue['registrarCargaCombustible'] = (carga) => {
    const camion = state.camiones.find((c) => c.id === carga.camionId);
    const prevCarga = state.cargasCombustible
      .filter((c) => c.camionId === carga.camionId)
      .sort((a, b) => b.odometroKm - a.odometroKm)[0];

    const kmBase = prevCarga?.odometroKm ?? (camion ? camion.odometroActualKm - 500 : 0);
    const kmRecorridos = Math.max(0, carga.odometroKm - kmBase);
    const rend = calcularRendimientoCombustible(
      carga.litros,
      kmRecorridos,
      state.parametros.umbralRendimientoCombustibleL100,
    );

    const nueva: CargaCombustible = {
      ...carga,
      id: nuevoId('comb'),
      rendimientoL100: rend.litrosCada100Km,
    };

    setState((prev) => {
      let camiones = prev.camiones;
      let cubiertas = prev.cubiertas;
      if (camion && carga.odometroKm > camion.odometroActualKm) {
        const prop = propagarKilometrosFlota({
          odometroActualCamionKm: camion.odometroActualKm,
          nuevoOdometroKm: carga.odometroKm,
          cubiertasCamion: prev.cubiertas.filter((cb) => cb.camionId === camion.id),
        });
        camiones = prev.camiones.map((c) =>
          c.id === camion.id ? { ...c, odometroActualKm: prop.odometroActualizadoKm } : c,
        );
        const mapCub = new Map(prop.cubiertasActualizadas.map((cb) => [cb.id, cb]));
        cubiertas = prev.cubiertas.map((cb) => mapCub.get(cb.id) ?? cb);
      }

      return {
        ...prev,
        camiones,
        cubiertas,
        cargasCombustible: [nueva, ...prev.cargasCombustible],
      };
    });

    return {
      rendimientoL100: rend.litrosCada100Km,
      superaUmbral: rend.superaUmbral,
    };
  };

  const solicitarAdelanto: SerenoContextValue['solicitarAdelanto'] = (adelanto) => {
    setState((prev) => ({
      ...prev,
      adelantos: [
        { ...adelanto, id: nuevoId('ad'), estado: 'pendiente' },
        ...prev.adelantos,
      ],
    }));
  };

  const solicitarAusencia: SerenoContextValue['solicitarAusencia'] = (ausencia) => {
    setState((prev) => ({
      ...prev,
      ausencias: [
        { ...ausencia, id: nuevoId('aus'), aprobada: false },
        ...prev.ausencias,
      ],
    }));
  };

  const aprobarParte: SerenoContextValue['aprobarParte'] = (parteId) => {
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.id === parteId
          ? {
              ...p,
              estado: 'aprobado',
              aprobadoPor: perfilActual?.nombreVisible ?? 'Empleador',
              aprobadoEn: new Date().toISOString(),
            }
          : p,
      ),
      auditLog: registrarAudit(
        prev.auditLog,
        'partes_diarios',
        parteId,
        'UPDATE',
        'Parte aprobado por Empleador',
      ),
    }));
  };

  const aprobarPartesLimpiosEnLote: SerenoContextValue['aprobarPartesLimpiosEnLote'] = () => {
    const promedios: Record<string, number> = {};
    for (const t of state.tambos) {
      promedios[t.id] = t.promedioLitrosHistorico;
    }
    const idsLimpios = new Set<string>();
    for (const p of state.partes) {
      if (p.estado !== 'enviado') continue;
      const res = clasificarConfianzaParte(
        {
          id: p.id,
          cargaTardia: p.cargaTardia,
          cargas: p.viajes.flatMap((v) => v.cargas),
          tambosSalteadosCount: p.viajes.reduce((acc, v) => acc + v.tambosSalteados.length, 0),
          descargas: p.viajes
            .filter((v) => v.descarga)
            .map((v) => ({
              litrosCargados: v.cargas
                .filter((c) => c.acidezOk)
                .reduce((acc, c) => acc + c.litros, 0),
              litrosDescargados: v.descarga?.litrosDescargados ?? 0,
            })),
        },
        promedios,
        state.parametros.margenErrorPct,
      );
      if (res.aprobableEnLote) {
        idsLimpios.add(p.id);
      }
    }
    if (idsLimpios.size === 0) return 0;

    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        idsLimpios.has(p.id)
          ? {
              ...p,
              estado: 'aprobado',
              aprobadoPor: perfilActual?.nombreVisible ?? 'Empleador',
              aprobadoEn: new Date().toISOString(),
            }
          : p,
      ),
      auditLog: registrarAudit(
        prev.auditLog,
        'partes_diarios',
        Array.from(idsLimpios).join(','),
        'RPC',
        `Aprobación en lote M3 de ${idsLimpios.size} parte(s) limpios`,
      ),
    }));
    return idsLimpios.size;
  };

  const devolverParte: SerenoContextValue['devolverParte'] = (parteId, motivo) => {
    if (!motivo.trim()) return;
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.id === parteId ? { ...p, estado: 'devuelto', motivoDevolucion: motivo.trim() } : p,
      ),
      auditLog: registrarAudit(prev.auditLog, 'partes_diarios', parteId, 'UPDATE', motivo.trim()),
    }));
  };

  const editarParteComoEmpleador: SerenoContextValue['editarParteComoEmpleador'] = (
    parteId,
    cambios,
    motivo,
  ) => {
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.id === parteId && p.estado !== 'bloqueado' ? { ...p, ...cambios } : p,
      ),
      auditLog: registrarAudit(
        prev.auditLog,
        'partes_diarios',
        parteId,
        'UPDATE',
        motivo || 'Corrección directa del Empleador',
      ),
    }));
  };

  const resolverSolicitudCorreccion: SerenoContextValue['resolverSolicitudCorreccion'] = (
    solicitudId,
    aprobar,
  ) => {
    setState((prev) => {
      const sol = prev.solicitudesCorreccion.find((s) => s.id === solicitudId);
      return {
        ...prev,
        solicitudesCorreccion: prev.solicitudesCorreccion.map((s) =>
          s.id === solicitudId
            ? {
                ...s,
                estado: aprobar ? 'aprobada' : 'rechazada',
                resueltoPor: perfilActual?.nombreVisible ?? 'Empleador',
              }
            : s,
        ),
        partes:
          aprobar && sol
            ? prev.partes.map((p) =>
                p.id === sol.parteId
                  ? { ...p, estado: 'devuelto', motivoDevolucion: `Corrección solicitada: ${sol.motivo}` }
                  : p,
              )
            : prev.partes,
        auditLog: registrarAudit(
          prev.auditLog,
          'solicitudes_correccion',
          solicitudId,
          'UPDATE',
          aprobar ? 'Solicitud de corrección habilitada' : 'Solicitud rechazada',
        ),
      };
    });
  };

  const actualizarEstadoAveria: SerenoContextValue['actualizarEstadoAveria'] = (averiaId, estado) => {
    setState((prev) => ({
      ...prev,
      averias: prev.averias.map((a) => (a.id === averiaId ? { ...a, estado } : a)),
    }));
  };

  const rotarCubiertas: SerenoContextValue['rotarCubiertas'] = (
    camionId,
    origenId,
    destinoId,
  ) => {
    const origen = state.cubiertas.find((c) => c.id === origenId && c.camionId === camionId);
    const destino = state.cubiertas.find((c) => c.id === destinoId && c.camionId === camionId);
    if (!origen || !destino) return { ok: false, mensaje: 'Cubierta no encontrada.' };

    const check1 = validarCambioPosicionCubierta(origen, destino.posicion);
    if (!check1.permitido) return { ok: false, mensaje: check1.motivo };

    const check2 = validarCambioPosicionCubierta(destino, origen.posicion);
    if (!check2.permitido) return { ok: false, mensaje: check2.motivo };

    setState((prev) => ({
      ...prev,
      cubiertas: prev.cubiertas.map((c) => {
        if (c.id === origen.id) {
          return {
            ...c,
            posicion: destino.posicion,
            estado: destino.posicion.startsWith('AUX_') ? 'auxilio' : 'montada',
          };
        }
        if (c.id === destino.id) {
          return {
            ...c,
            posicion: origen.posicion,
            estado: origen.posicion.startsWith('AUX_') ? 'auxilio' : 'montada',
          };
        }
        return c;
      }),
      auditLog: registrarAudit(
        prev.auditLog,
        'cubiertas',
        camionId,
        'UPDATE',
        `Rotación de cubiertas ${origen.posicion} <-> ${destino.posicion}`,
      ),
    }));
    return { ok: true };
  };

  const actualizarMedicionCubierta: SerenoContextValue['actualizarMedicionCubierta'] = (
    cubiertaId,
    profundidadMm,
    dot,
    recapados,
  ) => {
    const cub = state.cubiertas.find((c) => c.id === cubiertaId);
    if (!cub) return { ok: false, mensaje: 'Cubierta no encontrada.' };
    const valid = validarCambioPosicionCubierta({ recapados }, cub.posicion);
    if (!valid.permitido) return { ok: false, mensaje: valid.motivo };

    setState((prev) => ({
      ...prev,
      cubiertas: prev.cubiertas.map((c) =>
        c.id === cubiertaId ? { ...c, profundidadMm, dot, recapados } : c,
      ),
    }));
    return { ok: true };
  };

  const aplicarCambioRecorridoWhatsApp: SerenoContextValue['aplicarCambioRecorridoWhatsApp'] = (
    recorridoId,
    tambosOrdenadosIds,
  ) => {
    setState((prev) => ({
      ...prev,
      recorridos: prev.recorridos.map((r) =>
        r.id === recorridoId ? { ...r, tambosOrdenadosIds } : r,
      ),
      auditLog: registrarAudit(
        prev.auditLog,
        'recorridos',
        recorridoId,
        'UPDATE',
        'Recorrido actualizado desde parser WhatsApp M4',
      ),
    }));
  };

  const registrarDespachoCamionHabitual: SerenoContextValue['registrarDespachoCamionHabitual'] = (
    empleadoId,
    camionId,
    motivo,
  ) => {
    setState((prev) => ({
      ...prev,
      empleados: prev.empleados.map((e) =>
        e.id === empleadoId ? { ...e, camionHabitualId: camionId } : e,
      ),
      auditLog: registrarAudit(prev.auditLog, 'empleados', empleadoId, 'UPDATE', motivo),
    }));
  };

  const gestionarUsuarioPin: SerenoContextValue['gestionarUsuarioPin'] = (
    perfilId,
    accion,
    nuevoPin,
  ) => {
    setState((prev) => ({
      ...prev,
      perfiles: prev.perfiles.map((p) => {
        if (p.id !== perfilId) return p;
        if (accion === 'revocar') return { ...p, activo: false };
        if (accion === 'reactivar')
          return { ...p, activo: true, intentosFallidos: 0, bloqueadoHasta: null };
        return {
          ...p,
          pin: supabaseConfigured ? '' : nuevoPin || p.pin,
          debeCambiarPin: true,
          activo: true,
          intentosFallidos: 0,
          bloqueadoHasta: null,
        };
      }),
      auditLog: registrarAudit(
        prev.auditLog,
        'perfiles',
        perfilId,
        'RPC',
        `Gestión de acceso: ${accion}`,
      ),
    }));
    if (supabaseConfigured) {
      void gestionarPerfilRemotoSupabase(perfilId, accion, nuevoPin);
    }
  };

  const crearEmpleadoYPerfil: SerenoContextValue['crearEmpleadoYPerfil'] = async (datos) => {
    const aliasNorm = datos.alias.trim().toLowerCase();
    if (stateRef.current.perfiles.some((p) => p.alias.toLowerCase() === aliasNorm)) {
      return { ok: false, mensaje: `El alias @${aliasNorm} ya está en uso.` };
    }

    let empId = nuevoId('cho');
    let perId = nuevoId('per');

    if (supabaseConfigured) {
      const res = await altaChoferConPinSupabase({ ...datos, alias: aliasNorm });
      if (!res.ok || !res.empleadoId || !res.perfilId) {
        return { ok: false, mensaje: res.mensaje ?? 'Error al registrar chofer en Supabase.' };
      }
      empId = res.empleadoId;
      perId = res.perfilId;
      omitirAutoSyncRef.current = true;
    }

    const nuevoEmp: Empleado = {
      id: empId,
      nombre: datos.nombre,
      dni: datos.dni,
      cuil: datos.cuil,
      categoria: datos.categoria,
      fechaIngreso: new Date().toISOString().slice(0, 10),
      antiguedadPct: datos.antiguedadPct,
      esRelevo: false,
      camionHabitualId: datos.camionHabitualId,
      recorridoHabitualId: datos.recorridoHabitualId,
      activo: true,
    };
    const nuevoPerf: PerfilUsuario = {
      id: perId,
      alias: aliasNorm,
      nombreVisible: datos.nombre,
      rol: 'empleado',
      empleadoId: empId,
      pin: supabaseConfigured ? '' : datos.pin,
      debeCambiarPin: true,
      aceptoNormasVialesEn: null,
      intentosFallidos: 0,
      activo: true,
    };
    setState((prev) => ({
      ...prev,
      empleados: [...prev.empleados, nuevoEmp],
      perfiles: [...prev.perfiles, nuevoPerf],
      auditLog: registrarAudit(
        prev.auditLog,
        'empleados',
        empId,
        'INSERT',
        `Alta de empleado y PIN: ${datos.nombre}`,
      ),
    }));
    return { ok: true };
  };

  const limpiarDatosPruebaProduccion: SerenoContextValue['limpiarDatosPruebaProduccion'] = async (
    confirmacion,
  ) => {
    if (perfilActualRef.current?.rol !== 'empleador') {
      return { ok: false, mensaje: 'Solo el Empleador puede vaciar los datos de prueba.' };
    }
    if (confirmacion !== 'LIMPIAR PRUEBAS') {
      return {
        ok: false,
        mensaje: 'Confirmación inválida. Escribí LIMPIAR PRUEBAS exactamente.',
      };
    }

    let mensaje =
      'Movimientos de prueba eliminados. Maestros de flota, empresas, tambos, rubros y cuentas conservados.';
    if (supabaseConfigured) {
      const res = await limpiarDatosPruebaSupabase(confirmacion);
      if (!res.ok) return res;
      mensaje = res.mensaje;
      omitirAutoSyncRef.current = true;
    }

    setState((prev) => ({
      ...prev,
      partes: [],
      solicitudesCorreccion: [],
      averias: [],
      cargasCombustible: [],
      liquidacionesEstado: [],
      adelantos: [],
      prestamosMutual: [],
      ausencias: [],
      gastos: [],
      cheques: [],
      liquidacionesFabrica: [],
      cobrosFabrica: [],
      cierresMensuales: [],
      backups: [],
      gastosFijos: prev.gastosFijos.map((gf) => ({ ...gf, ultimoMesGenerado: undefined })),
      auditLog: registrarAudit(
        [],
        'sistema',
        'produccion',
        'RPC',
        'Limpieza inicial de movimientos de prueba para puesta en producción',
      ),
    }));
    setColaOffline([]);
    return { ok: true, mensaje };
  };

  const cambiarNivelVisibilidadChofer: SerenoContextValue['cambiarNivelVisibilidadChofer'] = (
    nivel,
  ) => {
    setState((prev) => ({
      ...prev,
      parametros: { ...prev.parametros, nivelVisibilidadChofer: nivel },
      auditLog: registrarAudit(
        prev.auditLog,
        'parametros_sistema',
        'nivel_visibilidad_chofer',
        'UPDATE',
        `Visibilidad de chofer M10 cambiada a Nivel ${nivel}`,
      ),
    }));
  };

  const actualizarParametrosSistema: SerenoContextValue['actualizarParametrosSistema'] = (
    cambios,
    detalleAudit,
  ) => {
    setState((prev) => {
      const nPos = (valor: number | undefined, actual: number) =>
        valor !== undefined && Number.isFinite(valor) ? Math.max(0, valor) : actual;
      const prox: ParametrosSistema = {
        ...prev.parametros,
        ...cambios,
        margenErrorPct: nPos(cambios.margenErrorPct, prev.parametros.margenErrorPct),
        topeAdelantoPct: nPos(cambios.topeAdelantoPct, prev.parametros.topeAdelantoPct),
        valorLecheCentavos:
          cambios.valorLecheCentavos !== undefined && Number.isFinite(cambios.valorLecheCentavos)
            ? Math.max(0, Math.round(cambios.valorLecheCentavos))
            : prev.parametros.valorLecheCentavos,
        umbralLluviaBarroMm: nPos(
          cambios.umbralLluviaBarroMm,
          prev.parametros.umbralLluviaBarroMm,
        ),
        umbralRendimientoCombustibleL100: nPos(
          cambios.umbralRendimientoCombustibleL100,
          prev.parametros.umbralRendimientoCombustibleL100,
        ),
        modoCalculoMargen:
          cambios.modoCalculoMargen === 'exceso' || cambios.modoCalculoMargen === 'total'
            ? cambios.modoCalculoMargen
            : prev.parametros.modoCalculoMargen,
        nivelVisibilidadChofer:
          cambios.nivelVisibilidadChofer ?? prev.parametros.nivelVisibilidadChofer,
      };
      const claves = Object.keys(cambios).join(',') || 'general';
      return {
        ...prev,
        parametros: prox,
        auditLog: registrarAudit(
          prev.auditLog,
          'parametros_sistema',
          claves,
          'UPDATE',
          detalleAudit ?? `Actualización de parámetros (${claves})`,
        ),
      };
    });
  };

  const aprobarAdelanto: SerenoContextValue['aprobarAdelanto'] = (adelantoId, aprobar) => {
    setState((prev) => ({
      ...prev,
      adelantos: prev.adelantos.map((a) =>
        a.id === adelantoId ? { ...a, estado: aprobar ? 'aprobado' : 'rechazado' } : a,
      ),
    }));
  };

  const aprobarAusencia: SerenoContextValue['aprobarAusencia'] = (ausenciaId, aprobar) => {
    setState((prev) => ({
      ...prev,
      ausencias: prev.ausencias.map((a) => (a.id === ausenciaId ? { ...a, aprobada: aprobar } : a)),
    }));
  };

  const guardarEstadoLiquidacion: SerenoContextValue['guardarEstadoLiquidacion'] = (registro) => {
    setState((prev) => {
      const idx = prev.liquidacionesEstado.findIndex(
        (l) => l.mes === registro.mes && l.empleadoId === registro.empleadoId,
      );
      const next =
        idx >= 0
          ? prev.liquidacionesEstado.map((l, i) => (i === idx ? registro : l))
          : [...prev.liquidacionesEstado, registro];
      return {
        ...prev,
        liquidacionesEstado: next,
        auditLog: registrarAudit(
          prev.auditLog,
          'liquidaciones_sueldo',
          `${registro.mes}-${registro.empleadoId}`,
          'UPDATE',
          'Actualización de variables/ajustes de liquidación',
        ),
      };
    });
  };

  const clonarEscalaSalarialMes: SerenoContextValue['clonarEscalaSalarialMes'] = (
    mesOrigen,
    mesDestino,
    porcentaje,
  ) => {
    const origen = state.escalas.find((e) => e.mes === mesOrigen);
    if (!origen) return;
    const nueva = clonarEscalaConPorcentaje(origen, mesDestino, porcentaje);
    setState((prev) => ({
      ...prev,
      escalas: [nueva, ...prev.escalas.filter((e) => e.mes !== mesDestino)],
      auditLog: registrarAudit(
        prev.auditLog,
        'escalas_salariales',
        mesDestino,
        'RPC',
        `Escala clonada ${mesOrigen} -> ${mesDestino} (${porcentaje >= 0 ? '+' : ''}${porcentaje}%)`,
      ),
    }));
  };

  const actualizarEscalaSalarial: SerenoContextValue['actualizarEscalaSalarial'] = (escala) => {
    setState((prev) => ({
      ...prev,
      escalas: prev.escalas.some((e) => e.mes === escala.mes)
        ? prev.escalas.map((e) => (e.mes === escala.mes ? escala : e))
        : [escala, ...prev.escalas],
    }));
  };

  const clonarTarifaConAumento: SerenoContextValue['clonarTarifaConAumento'] = (
    tarifaId,
    fechaVigencia,
    porcentaje,
  ) => {
    const origen = state.tarifas.find((t) => t.id === tarifaId);
    if (!origen) return;
    const clon = clonarTarifaConPorcentaje(origen, fechaVigencia, porcentaje, nuevoId('tar'));
    setState((prev) => ({
      ...prev,
      tarifas: [clon, ...prev.tarifas],
      auditLog: registrarAudit(
        prev.auditLog,
        'tarifas_empresa',
        clon.id,
        'RPC',
        `Tarifa clonada con +${porcentaje}% desde ${fechaVigencia}`,
      ),
    }));
  };

  const agregarTarifa: SerenoContextValue['agregarTarifa'] = (tarifa) => {
    setState((prev) => ({ ...prev, tarifas: [tarifa, ...prev.tarifas] }));
  };

  const agregarCheque: SerenoContextValue['agregarCheque'] = (cheque) => {
    const nuevo: ChequeRegistro = { ...cheque, id: nuevoId('chq') };
    setState((prev) => ({
      ...prev,
      cheques: [nuevo, ...prev.cheques],
      auditLog: registrarAudit(
        prev.auditLog,
        'cheques',
        nuevo.id,
        'INSERT',
        `Alta cheque ${cheque.numero} (${cheque.origenContraparte})`,
      ),
    }));
  };

  const actualizarEstadoCheque: SerenoContextValue['actualizarEstadoCheque'] = (
    chequeId,
    estado,
    chequeReemplazoId,
  ) => {
    setState((prev) => ({
      ...prev,
      cheques: prev.cheques.map((c) =>
        c.id === chequeId ? { ...c, estado, chequeReemplazoId: chequeReemplazoId ?? c.chequeReemplazoId } : c,
      ),
      auditLog: registrarAudit(
        prev.auditLog,
        'cheques',
        chequeId,
        'UPDATE',
        `Estado cheque -> ${estado}`,
      ),
    }));
  };

  const agregarGasto: SerenoContextValue['agregarGasto'] = (gasto, chequesEndosadosIds = []) => {
    const nuevo: GastoRegistro = { ...gasto, id: nuevoId('gas') };
    const endosadosSet = new Set(chequesEndosadosIds);
    setState((prev) => ({
      ...prev,
      gastos: [nuevo, ...prev.gastos],
      cheques:
        endosadosSet.size > 0
          ? prev.cheques.map((c) =>
              endosadosSet.has(c.id)
                ? { ...c, estado: 'endosado', gastoVinculadoId: nuevo.id }
                : c,
            )
          : prev.cheques,
      auditLog: registrarAudit(
        prev.auditLog,
        'gastos',
        nuevo.id,
        'INSERT',
        endosadosSet.size > 0
          ? `Gasto registrado (${gasto.proveedor}) con ${endosadosSet.size} cheque(s) endosado(s)`
          : `Gasto registrado: ${gasto.proveedor}`,
      ),
    }));
  };

  const generarGastosFijosMes: SerenoContextValue['generarGastosFijosMes'] = (mes) => {
    const pendientes = state.gastosFijos.filter(
      (gf) => gf.activo && gf.ultimoMesGenerado !== mes,
    );
    if (pendientes.length === 0) return 0;

    const nuevosGastos: GastoRegistro[] = pendientes.map((gf) => ({
      id: `gas-gf-${gf.id}-${mes}`,
      fecha: `${mes}-${String(Math.min(28, gf.diaVencimiento)).padStart(2, '0')}`,
      rubroId: gf.rubroId,
      ambito: gf.ambito,
      camionId: gf.camionId,
      proveedor: gf.proveedor,
      tipoComprobante: 'Gasto fijo recurrente',
      medioPago: 'Débito / Transferencia',
      montoCentavos: gf.montoCentavos,
      observaciones: `Generado automático mes ${mes}: ${gf.nombre}`,
    }));

    setState((prev) => ({
      ...prev,
      gastos: [...nuevosGastos, ...prev.gastos],
      gastosFijos: prev.gastosFijos.map((gf) =>
        gf.activo && gf.ultimoMesGenerado !== mes ? { ...gf, ultimoMesGenerado: mes } : gf,
      ),
      auditLog: registrarAudit(
        prev.auditLog,
        'gastos_fijos',
        mes,
        'INSERT',
        `Generados ${nuevosGastos.length} gastos fijos del mes ${mes}`,
      ),
    }));
    return nuevosGastos.length;
  };

  const registrarConciliacionFabrica: SerenoContextValue['registrarConciliacionFabrica'] = (liq) => {
    const nueva: LiquidacionFabricaRegistro = { ...liq, id: nuevoId('lfab') };
    setState((prev) => ({
      ...prev,
      liquidacionesFabrica: [
        nueva,
        ...prev.liquidacionesFabrica.filter(
          (l) => !(l.empresaId === liq.empresaId && l.mes === liq.mes),
        ),
      ],
    }));
  };

  const registrarCobroFabrica: SerenoContextValue['registrarCobroFabrica'] = (cobro) => {
    const nuevo: CobroFabricaRegistro = { ...cobro, id: nuevoId('cob') };
    setState((prev) => ({ ...prev, cobrosFabrica: [nuevo, ...prev.cobrosFabrica] }));
  };

  const registrarPrestamoMutual: SerenoContextValue['registrarPrestamoMutual'] = (prestamo) => {
    const nuevo: PrestamoMutualRegistro = { ...prestamo, id: nuevoId('pm') };
    setState((prev) => ({
      ...prev,
      prestamosMutual: [nuevo, ...prev.prestamosMutual],
      auditLog: registrarAudit(
        prev.auditLog,
        'prestamos_mutual',
        nuevo.id,
        'INSERT',
        `Alta préstamo ${prestamo.mutual} (${prestamo.cantidadCuotas} cuotas)`,
      ),
    }));
  };

  const registrarPagoCuotaMutual: SerenoContextValue['registrarPagoCuotaMutual'] = (prestamoId) => {
    setState((prev) => ({
      ...prev,
      prestamosMutual: prev.prestamosMutual.map((pm) => {
        if (pm.id !== prestamoId) return pm;
        const nextPagadas = Math.min(pm.cantidadCuotas, pm.cuotasPagadas + 1);
        return {
          ...pm,
          cuotasPagadas: nextPagadas,
          activo: nextPagadas < pm.cantidadCuotas,
        };
      }),
      auditLog: registrarAudit(
        prev.auditLog,
        'prestamos_mutual',
        prestamoId,
        'UPDATE',
        'Cuota mensual de mutual marcada como transferida',
      ),
    }));
  };

  const registrarAdelantoEnCuotas: SerenoContextValue['registrarAdelantoEnCuotas'] = ({
    empleadoId,
    montoTotalCentavos,
    cantidadCuotas,
    mesInicio,
    motivo,
  }) => {
    const plan = generarPlanCuotas(montoTotalCentavos, cantidadCuotas, mesInicio);
    const fechaHoy = session.fechaOperativa;
    const nuevos: AdelantoRegistro[] = plan.map((cuota) => ({
      id: nuevoId('ad-cuota'),
      empleadoId,
      fecha: fechaHoy,
      mesDescuento: cuota.mesDescuento,
      montoCentavos: cuota.montoCentavos,
      cantidadCuotas,
      motivo: `${motivo || 'Adelanto en cuotas'} (Cuota ${cuota.numeroCuota}/${cantidadCuotas})`,
      estado: 'aprobado',
    }));

    setState((prev) => ({
      ...prev,
      adelantos: [...nuevos, ...prev.adelantos],
      auditLog: registrarAudit(
        prev.auditLog,
        'adelantos',
        empleadoId,
        'INSERT',
        `Adelanto en ${cantidadCuotas} cuota(s) desde ${mesInicio}`,
      ),
    }));
  };

  const guardarTambo: SerenoContextValue['guardarTambo'] = (tambo) => {
    setState((prev) => {
      if (tambo.id) {
        return {
          ...prev,
          tambos: prev.tambos.map((t) => (t.id === tambo.id ? { ...t, ...tambo, id: t.id } : t)),
        };
      }
      const nuevo: Tambo = { ...tambo, id: nuevoId('tam') };
      return { ...prev, tambos: [...prev.tambos, nuevo] };
    });
  };

  const guardarCamion: SerenoContextValue['guardarCamion'] = (camion) => {
    setState((prev) => {
      if (camion.id) {
        return {
          ...prev,
          camiones: prev.camiones.map((c) =>
            c.id === camion.id ? { ...c, ...camion, id: c.id } : c,
          ),
        };
      }
      const camId = nuevoId('cam');
      const nuevo: Camion = { ...camion, id: camId };
      const posiciones = [
        'E1_IZQ', 'E1_DER',
        'E2_IZQ_EXT', 'E2_IZQ_INT', 'E2_DER_INT', 'E2_DER_EXT',
        'E3_IZQ_EXT', 'E3_IZQ_INT', 'E3_DER_INT', 'E3_DER_EXT',
        'C1_IZQ_EXT', 'C1_IZQ_INT', 'C1_DER_INT', 'C1_DER_EXT',
        'C2_IZQ_EXT', 'C2_IZQ_INT', 'C2_DER_INT', 'C2_DER_EXT',
        'C3_IZQ_EXT', 'C3_IZQ_INT', 'C3_DER_INT', 'C3_DER_EXT',
        'AUX_1', 'AUX_2',
      ];
      const nuevasCubs: Cubierta[] = posiciones.map((pos) => ({
        id: nuevoId('cub'),
        camionId: camId,
        posicion: pos,
        marca: pos.startsWith('E1_') ? 'Michelin X Multi Z' : 'Fate Cargo DR400',
        dot: '1826',
        profundidadMm: 12,
        kmAcumulados: 0,
        recapados: 0,
        estado: pos.startsWith('AUX_') ? 'auxilio' : 'montada',
      }));
      return {
        ...prev,
        camiones: [...prev.camiones, nuevo],
        cubiertas: [...prev.cubiertas, ...nuevasCubs],
      };
    });
  };

  const registrarServiceRealizado: SerenoContextValue['registrarServiceRealizado'] = (camionId) => {
    setState((prev) => ({
      ...prev,
      camiones: prev.camiones.map((c) =>
        c.id === camionId ? { ...c, proximoServiceKm: c.odometroActualKm + 15000 } : c,
      ),
      auditLog: registrarAudit(
        prev.auditLog,
        'camiones',
        camionId,
        'UPDATE',
        'Service realizado (+15.000 km para próximo control)',
      ),
    }));
  };

  const guardarRecorrido: SerenoContextValue['guardarRecorrido'] = (recorrido) => {
    setState((prev) => {
      if (recorrido.id) {
        return {
          ...prev,
          recorridos: prev.recorridos.map((r) =>
            r.id === recorrido.id ? { ...r, ...recorrido, id: r.id } : r,
          ),
        };
      }
      const nuevo: Recorrido = { ...recorrido, id: nuevoId('rec') };
      return { ...prev, recorridos: [...prev.recorridos, nuevo] };
    });
  };

  const guardarORenovarVencimiento: SerenoContextValue['guardarORenovarVencimiento'] = (venc) => {
    setState((prev) => {
      if (venc.id) {
        return {
          ...prev,
          vencimientos: prev.vencimientos.map((v) =>
            v.id === venc.id ? { ...v, ...venc, id: v.id } : v,
          ),
        };
      }
      const nuevo: VencimientoRegistro = { ...venc, id: nuevoId('ven') };
      return { ...prev, vencimientos: [nuevo, ...prev.vencimientos] };
    });
  };

  const renovarVencimientoUnAnio: SerenoContextValue['renovarVencimientoUnAnio'] = (vencId) => {
    setState((prev) => ({
      ...prev,
      vencimientos: prev.vencimientos.map((v) => {
        if (v.id !== vencId) return v;
        const anio = Number(v.fechaVencimiento.slice(0, 4)) + 1;
        return { ...v, fechaVencimiento: `${anio}${v.fechaVencimiento.slice(4)}` };
      }),
      auditLog: registrarAudit(
        prev.auditLog,
        'vencimientos',
        vencId,
        'UPDATE',
        'Vencimiento renovado +1 año',
      ),
    }));
  };

  const cerrarMesContable: SerenoContextValue['cerrarMesContable'] = (mes) => {
    const sinRevisar = state.partes.filter(
      (p) =>
        p.fecha.startsWith(mes) &&
        (p.estado === 'borrador' || p.estado === 'enviado' || p.estado === 'devuelto'),
    );
    if (sinRevisar.length > 0) {
      return {
        ok: false,
        mensaje: `No se puede cerrar ${mes}: quedan ${sinRevisar.length} parte(s) sin aprobar por Papá.`,
      };
    }

    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.fecha.startsWith(mes) && p.estado === 'aprobado' ? { ...p, estado: 'bloqueado' } : p,
      ),
      cierresMensuales: [
        {
          mes,
          estado: 'cerrado',
          cerradoEn: new Date().toISOString(),
          cerradoPor: perfilActual?.nombreVisible ?? 'Contaduría',
        },
        ...prev.cierresMensuales.filter((c) => c.mes !== mes),
      ],
      auditLog: registrarAudit(
        prev.auditLog,
        'cierres_mensuales',
        mes,
        'RPC',
        `Cierre oficial de mes ${mes}`,
      ),
    }));
    return { ok: true, mensaje: `Mes ${mes} cerrado y bloqueado correctamente.` };
  };

  const reabrirMesContable: SerenoContextValue['reabrirMesContable'] = (mes, motivo) => {
    setState((prev) => ({
      ...prev,
      partes: prev.partes.map((p) =>
        p.fecha.startsWith(mes) && p.estado === 'bloqueado' ? { ...p, estado: 'aprobado' } : p,
      ),
      cierresMensuales: prev.cierresMensuales.map((c) =>
        c.mes === mes
          ? {
              ...c,
              estado: 'abierto',
              reabiertoEn: new Date().toISOString(),
              motivoReapertura: motivo,
            }
          : c,
      ),
      auditLog: registrarAudit(prev.auditLog, 'cierres_mensuales', mes, 'RPC', motivo),
    }));
  };

  const registrarBackupHistorial: SerenoContextValue['registrarBackupHistorial'] = (backup) => {
    const entry: BackupExcelRegistro = { ...backup, id: nuevoId('bkp') };
    const limite = new Date(Date.now() - 31 * 86400000).toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      // Retención rotativa de 31 días
      backups: [entry, ...prev.backups.filter((b) => b.fecha >= limite)],
    }));
  };

  const importarDatosHistoricos: SerenoContextValue['importarDatosHistoricos'] = ({
    cheques,
    gastos,
  }) => {
    setState((prev) => ({
      ...prev,
      cheques: [
        ...cheques.map((c) => ({ ...c, id: nuevoId('chq-imp') })),
        ...prev.cheques,
      ],
      gastos: [
        ...gastos.map((g) => ({ ...g, id: nuevoId('gas-imp') })),
        ...prev.gastos,
      ],
      auditLog: registrarAudit(
        prev.auditLog,
        'importador_historico',
        'excel',
        'INSERT',
        `Importados ${cheques.length} cheques y ${gastos.length} gastos desde Excel`,
      ),
    }));
  };

  const restaurarDatosDemo = () => {
    const seed = crearEstadoInicialSeed();
    setState(seed);
  };

  return (
    <SerenoContext.Provider
      value={{
        state,
        perfilActual,
        vistaActiva: session.vistaActiva,
        temaOscuro: session.temaOscuro,
        mesActivo: session.mesActivo,
        fechaOperativa: session.fechaOperativa,
        colaOffline,
        online,
        estadoSync,
        sincronizarAhora,
        setMesActivo,
        loginConPin,
        loginDemoRapido,
        cerrarSesion,
        cambiarVistaConPin,
        cambiarMiPin,
        aceptarConformidadVial,
        toggleTema,
        iniciarParteDiario,
        registrarCargaTambo,
        actualizarCargaTambo,
        eliminarCargaTambo,
        registrarTamboSalteado,
        registrarDescargaFabrica,
        iniciarSegundoViaje,
        cerrarYEnviarParte,
        solicitarCorreccionParte,
        reportarAveria,
        registrarCargaCombustible,
        solicitarAdelanto,
        solicitarAusencia,
        aprobarParte,
        aprobarPartesLimpiosEnLote,
        devolverParte,
        editarParteComoEmpleador,
        resolverSolicitudCorreccion,
        actualizarEstadoAveria,
        rotarCubiertas,
        actualizarMedicionCubierta,
        aplicarCambioRecorridoWhatsApp,
        registrarDespachoCamionHabitual,
        gestionarUsuarioPin,
        crearEmpleadoYPerfil,
        limpiarDatosPruebaProduccion,
        cambiarNivelVisibilidadChofer,
        actualizarParametrosSistema,
        aprobarAdelanto,
        aprobarAusencia,
        guardarTambo,
        guardarCamion,
        registrarServiceRealizado,
        guardarRecorrido,
        guardarORenovarVencimiento,
        renovarVencimientoUnAnio,
        guardarEstadoLiquidacion,
        clonarEscalaSalarialMes,
        actualizarEscalaSalarial,
        clonarTarifaConAumento,
        agregarTarifa,
        agregarCheque,
        actualizarEstadoCheque,
        agregarGasto,
        generarGastosFijosMes,
        registrarConciliacionFabrica,
        registrarCobroFabrica,
        registrarPrestamoMutual,
        registrarPagoCuotaMutual,
        registrarAdelantoEnCuotas,
        cerrarMesContable,
        reabrirMesContable,
        registrarBackupHistorial,
        importarDatosHistoricos,
        restaurarDatosDemo,
      }}
    >
      <div className={session.temaOscuro ? 'theme-dark app-shell min-h-screen' : 'app-shell min-h-screen'}>
        {children}
      </div>
    </SerenoContext.Provider>
  );
};

export function useSereno(): SerenoContextValue {
  const ctx = useContext(SerenoContext);
  if (!ctx) throw new Error('useSereno debe usarse dentro de SerenoProvider.');
  return ctx;
}
