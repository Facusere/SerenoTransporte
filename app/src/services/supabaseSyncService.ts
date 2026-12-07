import {
  calcularEstadoPrestamoMutual,
  calcularPagoReal,
  calcularReciboTeorico,
  calcularVariablesDesdePartes,
  type TarifaEmpresa,
} from '@sereno/core';
import { supabase, supabaseConfigured } from '../lib/supabase';
import type { SerenoAppState } from '../data/seedAppState';
import type {
  AdelantoRegistro,
  AuditLogRegistro,
  AusenciaRegistro,
  AveriaCamion,
  Camion,
  CargaCombustible,
  CargaTambo,
  ChequeRegistro,
  CierreMensualRegistro,
  CobroFabricaRegistro,
  Cubierta,
  DescargaFabrica,
  Empleado,
  Empresa,
  EscalaSalarialMensual,
  GastoFijoRegistro,
  GastoRegistro,
  LiquidacionFabricaRegistro,
  LiquidacionSueldoEstado,
  ParteDiario,
  PerfilUsuario,
  PrestamoMutualRegistro,
  Recorrido,
  RolUsuario,
  RubroGasto,
  SolicitudCorreccion,
  Tambo,
  TamboSalteado,
  VencimientoRegistro,
  ViajeParte,
} from '../types/models';
import { obtenerFotoDeIndexedDb } from './indexedDbFotoService';

export interface EstadoSincronizacion {
  modo: 'local' | 'conectado' | 'sincronizando' | 'error';
  ultimaSincronizacion?: string;
  mensaje: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SEED_UUID_MAP: Record<string, string> = {
  'emp-manfrey': '11111111-1111-1111-1111-111111111101',
  'emp-molfino': '11111111-1111-1111-1111-111111111102',
  'tam-104': '22222222-2222-2222-2222-222222222201',
  'tam-108': '22222222-2222-2222-2222-222222222202',
  'tam-115': '22222222-2222-2222-2222-222222222203',
  'tam-122': '22222222-2222-2222-2222-222222222204',
  'tam-201': '22222222-2222-2222-2222-222222222205',
  'tam-207': '22222222-2222-2222-2222-222222222206',
  'tam-214': '22222222-2222-2222-2222-222222222207',
  'tam-130': '22222222-2222-2222-2222-222222222208',
  'rec-1': '33333333-3333-3333-3333-333333333301',
  'rec-2': '33333333-3333-3333-3333-333333333302',
  'rec-3': '33333333-3333-3333-3333-333333333303',
  'tar-manf-11': '44444444-4444-4444-4444-444444444401',
  'tar-molf-11': '44444444-4444-4444-4444-444444444402',
  'cam-1': '55555555-5555-5555-5555-555555555501',
  'cam-2': '55555555-5555-5555-5555-555555555502',
  'cam-3': '55555555-5555-5555-5555-555555555503',
  'cam-4': '55555555-5555-5555-5555-555555555504',
  'cam-5': '55555555-5555-5555-5555-555555555505',
  'cam-6': '55555555-5555-5555-5555-555555555506',
  'cam-7': '55555555-5555-5555-5555-555555555507',
  'cho-1': '66666666-6666-6666-6666-666666666601',
  'cho-2': '66666666-6666-6666-6666-666666666602',
  'cho-3': '66666666-6666-6666-6666-666666666603',
  'cho-4': '66666666-6666-6666-6666-666666666604',
  'cho-5': '66666666-6666-6666-6666-666666666605',
  'cho-papa': '66666666-6666-6666-6666-666666666699',
  'usr-papa': '77777777-7777-7777-7777-777777777701',
  'usr-mama': '77777777-7777-7777-7777-777777777702',
  'usr-carlos': '77777777-7777-7777-7777-777777777703',
  'usr-miguel': '77777777-7777-7777-7777-777777777704',
  'usr-diego': '77777777-7777-7777-7777-777777777705',
  'rub-comb': '88888888-8888-8888-8888-888888888801',
  'rub-rep': '88888888-8888-8888-8888-888888888802',
  'rub-gom': '88888888-8888-8888-8888-888888888803',
  'rub-seg': '88888888-8888-8888-8888-888888888804',
  'rub-sue': '88888888-8888-8888-8888-888888888805',
  'rub-alq': '88888888-8888-8888-8888-888888888806',
  'rub-imp': '88888888-8888-8888-8888-888888888807',
  'rub-pserv': '88888888-8888-8888-8888-888888888820',
  'rub-pcole': '88888888-8888-8888-8888-888888888821',
  'rub-ptarj': '88888888-8888-8888-8888-888888888822',
  'mut-1': '99999999-9999-9999-9999-999999999901',
  'parte-24-carlos': 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
  'parte-23-miguel': 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
};

/**
 * Convierte cualquier identificador de dominio en un UUID v4 determinístico válido para PostgreSQL.
 */
export function aUuid(id: string): string {
  const limpio = id.trim();
  if (UUID_REGEX.test(limpio)) return limpio.toLowerCase();
  const mapped = SEED_UUID_MAP[limpio];
  if (mapped) return mapped;

  // FNV-1a extendido a 128 bits determinísticos
  const seeds = [0x811c9dc5, 0x9e3779b1, 0x85ebca6b, 0xc2b2ae35];
  const hexParts = seeds.map((init) => {
    let h = init >>> 0;
    for (let i = 0; i < limpio.length; i++) {
      h ^= limpio.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  });
  const hex = hexParts.join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function nullableUuid(id?: string | null): string | null {
  return id && id.trim() ? aUuid(id) : null;
}

function horaATimestamptz(fecha: string, hora?: string): string {
  if (!hora) return new Date().toISOString();
  if (hora.includes('T')) return hora;
  const hhmm = hora.trim().slice(0, 5);
  return `${fecha}T${hhmm}:00Z`;
}

function timestamptzAHora(iso?: string | null): string {
  if (!iso) return '00:00';
  const match = /T(\d{2}:\d{2})/.exec(iso);
  if (match) return match[1];
  return iso.slice(0, 5);
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [header, body] = dataUrl.split(',');
    if (!header || !body) return null;
    const mimeMatch = /data:([^;]+)/.exec(header);
    const mime = mimeMatch?.[1] ?? 'image/webp';
    if (header.includes(';base64')) {
      const bin = atob(body);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
  } catch {
    return null;
  }
}

function extraerRutaStorage(valor?: string | null): string | null {
  if (!valor) return null;
  if (valor.startsWith('idb://') || valor.startsWith('data:')) return null;
  const match = /\/object\/(?:sign|public)\/partes\/([^?]+)/.exec(valor);
  if (match) return decodeURIComponent(match[1]);
  return valor.replace(/^partes\//, '');
}

/**
 * F10: Sube una imagen comprimida (dataUrl o idb://fotos/...) al bucket privado `partes` de Supabase Storage.
 */
export async function subirFotoComprobanteSupabase(
  rutaRelativa: string,
  dataUrl: string,
): Promise<{ ok: boolean; path?: string }> {
  if (!supabaseConfigured || !supabase) {
    return { ok: false };
  }
  const resuelta = (await obtenerFotoDeIndexedDb(dataUrl)) ?? dataUrl;
  const blob = dataUrlToBlob(resuelta);
  if (!blob) return { ok: false };

  const rutaLimpia = rutaRelativa.replace(/^partes\//, '');
  const { data, error } = await supabase.storage
    .from('partes')
    .upload(rutaLimpia, blob, { upsert: true });
  if (error) return { ok: false };
  return { ok: true, path: data.path };
}

async function resolverPathParaGuardar(
  carpeta: string,
  id: string,
  valorActual?: string | null,
): Promise<string | null> {
  if (!valorActual) return null;
  if (valorActual.startsWith('idb://') || valorActual.startsWith('data:')) {
    const ext = valorActual.includes('svg+xml') ? 'svg' : 'webp';
    const res = await subirFotoComprobanteSupabase(`${carpeta}/${id}.${ext}`, valorActual);
    return res.ok && res.path ? res.path : null;
  }
  return extraerRutaStorage(valorActual);
}

// =========================================================================
// AUTENTICACIÓN PIN EN SERVIDOR Y GESTIÓN DE ACCESOS
// =========================================================================

export async function listarCuentasLoginRemotas(): Promise<PerfilUsuario[]> {
  if (!supabaseConfigured || !supabase) return [];
  const { data, error } = await supabase.rpc('listar_cuentas_login');
  if (error || !Array.isArray(data)) return [];
  return data.map((r: { id: string; alias: string; nombre_visible: string; rol: RolUsuario; empleado_id?: string | null }) => ({
    id: r.id,
    alias: r.alias,
    nombreVisible: r.nombre_visible,
    rol: r.rol,
    empleadoId: r.empleado_id ?? undefined,
    pin: '',
    debeCambiarPin: false,
    intentosFallidos: 0,
    bloqueadoHasta: null,
    activo: true,
  }));
}

export async function autenticarConPinSupabase(
  alias: string,
  pin: string,
): Promise<{ ok: boolean; perfil?: PerfilUsuario; mensaje?: string }> {
  if (!supabaseConfigured || !supabase) {
    return { ok: false, mensaje: 'Supabase no configurado.' };
  }
  const aliasNorm = alias.trim().toLowerCase();
  const { data, error } = await supabase.rpc('autenticar_alias_pin', {
    p_alias: aliasNorm,
    p_pin: pin,
  });
  if (error || !Array.isArray(data) || data.length === 0) {
    return { ok: false, mensaje: error?.message ?? 'Error al verificar PIN en servidor.' };
  }
  const row = data[0] as {
    ok: boolean;
    perfil_id: string | null;
    alias: string;
    nombre_visible: string | null;
    rol: RolUsuario | null;
    empleado_id: string | null;
    debe_cambiar_pin: boolean;
    motivo: string | null;
  };
  if (!row.ok || !row.perfil_id || !row.rol) {
    return { ok: false, mensaje: row.motivo ?? 'PIN incorrecto.' };
  }

  const { error: authErr } = await supabase.auth.signInWithPassword({
    email: `${row.alias}@sereno.local`,
    password: `Sereno#Pin#${pin}`,
  });
  if (authErr) {
    return {
      ok: false,
      mensaje: `PIN verificado pero falló la sesión de red: ${authErr.message}`,
    };
  }

  return {
    ok: true,
    perfil: {
      id: row.perfil_id,
      alias: row.alias,
      nombreVisible: row.nombre_visible ?? row.alias,
      rol: row.rol,
      empleadoId: row.empleado_id ?? undefined,
      pin: '',
      debeCambiarPin: Boolean(row.debe_cambiar_pin),
      intentosFallidos: 0,
      bloqueadoHasta: null,
      activo: true,
    },
  };
}

export async function verificarPinActualSupabase(pin: string): Promise<boolean> {
  if (!supabaseConfigured || !supabase) return false;
  const { data, error } = await supabase.rpc('verificar_mi_pin_actual', { p_pin: pin });
  return !error && Boolean(data);
}

export async function registrarConformidadVialSupabase(): Promise<{
  ok: boolean;
  fechaIso?: string;
  mensaje?: string;
}> {
  if (!supabaseConfigured || !supabase) {
    return { ok: false, mensaje: 'Supabase no configurado.' };
  }
  const { data, error } = await supabase.rpc('registrar_conformidad_vial');
  if (error || !data) {
    return { ok: false, mensaje: error?.message ?? 'No se pudo registrar conformidad vial.' };
  }
  return { ok: true, fechaIso: String(data) };
}

export async function cambiarMiPinSupabase(
  alias: string,
  pinActual: string,
  pinNuevo: string,
): Promise<{ ok: boolean; mensaje: string }> {
  if (!supabaseConfigured || !supabase) {
    return { ok: false, mensaje: 'Supabase no configurado.' };
  }
  const { data, error } = await supabase.rpc('cambiar_mi_pin', {
    p_pin_actual: pinActual,
    p_pin_nuevo: pinNuevo,
  });
  if (error || !Array.isArray(data) || data.length === 0) {
    return { ok: false, mensaje: error?.message ?? 'No se pudo cambiar el PIN.' };
  }
  const res = data[0] as { ok: boolean; mensaje: string };
  if (res.ok) {
    await supabase.auth.signInWithPassword({
      email: `${alias.trim().toLowerCase()}@sereno.local`,
      password: `Sereno#Pin#${pinNuevo}`,
    });
  }
  return res;
}

export async function gestionarPerfilRemotoSupabase(
  perfilId: string,
  accion: 'revocar' | 'reactivar' | 'reset_pin',
  nuevoPin?: string,
): Promise<void> {
  if (!supabaseConfigured || !supabase) return;
  await supabase.rpc('gestionar_acceso_perfil', {
    p_perfil_id: aUuid(perfilId),
    p_accion: accion,
    p_nuevo_pin: nuevoPin ?? null,
  });
}

export async function altaChoferConPinSupabase(datos: {
  nombre: string;
  dni: string;
  cuil: string;
  categoria: 'corta' | 'larga';
  antiguedadPct: number;
  camionHabitualId: string;
  recorridoHabitualId: string;
  alias: string;
  pin: string;
}): Promise<{ ok: boolean; empleadoId?: string; perfilId?: string; mensaje?: string }> {
  if (!supabaseConfigured || !supabase) {
    return { ok: false, mensaje: 'Supabase no configurado.' };
  }
  const { data, error } = await supabase.rpc('alta_chofer_con_pin', {
    p_nombre: datos.nombre,
    p_dni: datos.dni,
    p_cuil: datos.cuil,
    p_categoria: datos.categoria,
    p_antiguedad_pct: datos.antiguedadPct,
    p_camion_id: nullableUuid(datos.camionHabitualId),
    p_recorrido_id: nullableUuid(datos.recorridoHabitualId),
    p_alias: datos.alias,
    p_pin: datos.pin,
  });
  if (error || !Array.isArray(data) || data.length === 0) {
    return { ok: false, mensaje: error?.message ?? 'Error creando chofer en servidor.' };
  }
  const row = data[0] as { empleado_id: string; perfil_id: string };
  return { ok: true, empleadoId: row.empleado_id, perfilId: row.perfil_id };
}

export async function limpiarDatosPruebaSupabase(
  confirmacion: string,
): Promise<{ ok: boolean; mensaje: string }> {
  if (!supabaseConfigured || !supabase) {
    return { ok: false, mensaje: 'Supabase no configurado.' };
  }
  const { data, error } = await supabase.rpc('limpiar_datos_prueba_produccion', {
    p_confirmacion: confirmacion,
  });
  if (error) {
    return { ok: false, mensaje: error.message };
  }
  return { ok: true, mensaje: String(data ?? 'Datos de prueba eliminados.') };
}

export async function cerrarSesionSupabase(): Promise<void> {
  if (!supabaseConfigured || !supabase) return;
  await supabase.auth.signOut().catch(() => undefined);
}

// =========================================================================
// DESCARGA COMPLETA DESDE SUPABASE (RESPETANDO RLS POR ROL)
// =========================================================================

async function firmarRutasStorage(rutas: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const unicas = Array.from(
    new Set(rutas.map((r) => extraerRutaStorage(r)).filter((r): r is string => Boolean(r))),
  );
  if (!supabase || unicas.length === 0) return mapa;
  const { data } = await supabase.storage.from('partes').createSignedUrls(unicas, 3600);
  if (Array.isArray(data)) {
    for (const item of data) {
      if (item.path && item.signedUrl) {
        mapa.set(item.path, item.signedUrl);
      }
    }
  }
  return mapa;
}

export async function descargarEstadoDesdeSupabase(
  rol: RolUsuario,
  fallbackBase: SerenoAppState,
): Promise<SerenoAppState | null> {
  if (!supabaseConfigured || !supabase) return null;

  const { data: sessionRes } = await supabase.auth.getSession();
  if (!sessionRes.session) return null;

  const esAdmin = rol === 'empleador' || rol === 'contaduria';

  const [
    paramRes,
    empRes,
    tamRes,
    recRes,
    recTamRes,
    camRes,
    empLegRes,
    perfRes,
    partesRes,
    viajesRes,
    cargasRes,
    saltRes,
    descRes,
    solRes,
    avRes,
    combRes,
    adRes,
    mutRes,
    ausRes,
    venRes,
    cierresRes,
  ] = await Promise.all([
    supabase.from('parametros_sistema').select('*'),
    supabase.from('empresas').select('*').order('nombre'),
    supabase.from('tambos').select('*').order('numero_tambo'),
    supabase.from('recorridos').select('*').order('nombre'),
    supabase.from('recorrido_tambos').select('*').order('orden'),
    supabase.from('camiones').select('*').order('patente'),
    supabase.from('empleados').select('*').order('nombre'),
    supabase
      .from('perfiles')
      .select('id, auth_user_id, alias, nombre_visible, rol, empleado_id, debe_cambiar_pin, acepto_normas_viales_en, intentos_fallidos, bloqueado_hasta, activo'),
    supabase.from('partes_diarios').select('*').order('fecha', { ascending: false }),
    supabase.from('viajes').select('*').order('numero_viaje'),
    supabase.from('cargas_tambo').select('*'),
    supabase.from('tambos_salteados').select('*'),
    supabase.from('descargas_fabrica').select('*'),
    supabase.from('solicitudes_correccion').select('*').order('creado_en', { ascending: false }),
    supabase.from('averias').select('*').order('creado_en', { ascending: false }),
    supabase.from('cargas_combustible').select('*').order('fecha', { ascending: false }),
    supabase.from('adelantos').select('*').order('fecha', { ascending: false }),
    supabase.from('prestamos_mutual').select('*'),
    supabase.from('ausencias').select('*').order('fecha'),
    supabase.from('vencimientos').select('*').order('fecha_vencimiento'),
    supabase.from('cierres_mensuales').select('*').order('mes', { ascending: false }),
  ]);

  // Tablas exclusivas de Empleador / Contaduría según RLS
  let cubRows: any[] = fallbackBase.cubiertas;
  let tarRows: any[] | null = null;
  let escRows: any[] | null = null;
  let liqSueRows: any[] | null = null;
  let rubRows: any[] | null = null;
  let gasRows: any[] | null = null;
  let gfRows: any[] | null = null;
  let chqRows: any[] | null = null;
  let liqFabRows: any[] | null = null;
  let cobFabRows: any[] | null = null;
  let retCobRows: any[] | null = null;
  let audRows: any[] | null = null;

  if (esAdmin) {
    const [
      cubR,
      tarR,
      escR,
      lsR,
      rubR,
      gasR,
      gfR,
      chqR,
      lfR,
      cfR,
      rcR,
      audR,
    ] = await Promise.all([
      supabase.from('cubiertas').select('*').order('posicion'),
      supabase.from('tarifas_empresa').select('*').order('vigente_desde', { ascending: false }),
      supabase.from('escalas_salariales').select('*').order('mes', { ascending: false }),
      supabase.from('liquidaciones_sueldo').select('*'),
      supabase.from('rubros_gasto').select('*').order('nombre'),
      supabase.from('gastos').select('*').order('fecha', { ascending: false }),
      supabase.from('gastos_fijos').select('*').order('nombre'),
      supabase.from('cheques').select('*').order('fecha_pago'),
      supabase.from('liquidaciones_fabrica').select('*').order('mes', { ascending: false }),
      supabase.from('cobros_fabrica').select('*').order('fecha', { ascending: false }),
      supabase.from('retenciones_cobro').select('*'),
      supabase.from('audit_log').select('*').order('ocurrido_en', { ascending: false }).limit(200),
    ]);
    cubRows = cubR.data ?? [];
    tarRows = tarR.data ?? null;
    escRows = escR.data ?? null;
    liqSueRows = lsR.data ?? null;
    rubRows = rubR.data ?? null;
    gasRows = gasR.data ?? null;
    gfRows = gfR.data ?? null;
    chqRows = chqR.data ?? null;
    liqFabRows = lfR.data ?? null;
    cobFabRows = cfR.data ?? null;
    retCobRows = rcR.data ?? null;
    audRows = audR.data ?? null;
  } else {
    // Chofer puede leer su propia fila en liquidaciones_sueldo cuando nivel C o D lo habilita
    const lsChofer = await supabase.from('liquidaciones_sueldo').select('*');
    if (lsChofer.data) liqSueRows = lsChofer.data;
  }

  // Firmar todas las rutas de Storage recolectadas
  const rutasFotos: string[] = [];
  for (const c of cargasRes.data ?? []) {
    if (c.foto_ticket_path) rutasFotos.push(c.foto_ticket_path);
    if (c.foto_remito_path) rutasFotos.push(c.foto_remito_path);
  }
  for (const d of descRes.data ?? []) {
    if (d.foto_ticket_path) rutasFotos.push(d.foto_ticket_path);
  }
  for (const s of saltRes.data ?? []) {
    if (s.foto_path) rutasFotos.push(s.foto_path);
  }
  for (const av of avRes.data ?? []) {
    if (av.foto_path) rutasFotos.push(av.foto_path);
  }
  for (const cc of combRes.data ?? []) {
    if (cc.foto_ticket_path) rutasFotos.push(cc.foto_ticket_path);
  }
  for (const g of gasRows ?? []) {
    if (g.foto_path) rutasFotos.push(g.foto_path);
  }
  const signedMap = await firmarRutasStorage(rutasFotos);
  const resUrl = (raw?: string | null) => {
    if (!raw) return undefined;
    const ruta = extraerRutaStorage(raw);
    return (ruta && signedMap.get(ruta)) || raw;
  };

  // Parámetros sistema
  const paramMap = new Map<string, any>();
  for (const row of paramRes.data ?? []) {
    paramMap.set(row.clave, row.valor);
  }
  const numParam = (clave: string, def: number) => {
    const v = Number(paramMap.get(clave));
    return Number.isFinite(v) ? v : def;
  };

  const parametros = {
    margenErrorPct: numParam('margen_error_pct', fallbackBase.parametros.margenErrorPct),
    modoCalculoMargen:
      paramMap.get('modo_calculo_margen') === 'exceso' ? ('exceso' as const) : ('total' as const),
    topeAdelantoPct: numParam('tope_adelanto_pct', fallbackBase.parametros.topeAdelantoPct),
    alertasVencimientoDias: Array.isArray(paramMap.get('alertas_vencimiento_dias'))
      ? (paramMap.get('alertas_vencimiento_dias') as number[])
      : fallbackBase.parametros.alertasVencimientoDias,
    valorLecheCentavos: numParam('valor_leche_centavos', fallbackBase.parametros.valorLecheCentavos),
    nivelVisibilidadChofer: (['B', 'C', 'D'].includes(String(paramMap.get('nivel_visibilidad_chofer')))
      ? String(paramMap.get('nivel_visibilidad_chofer'))
      : fallbackBase.parametros.nivelVisibilidadChofer) as 'B' | 'C' | 'D',
    umbralLluviaBarroMm: numParam(
      'umbral_lluvia_barro_mm',
      fallbackBase.parametros.umbralLluviaBarroMm,
    ),
    umbralRendimientoCombustibleL100: numParam(
      'umbral_rendimiento_combustible_l100',
      fallbackBase.parametros.umbralRendimientoCombustibleL100,
    ),
  };

  const empresas: Empresa[] = (empRes.data ?? []).map((e: any) => ({
    id: e.id,
    nombre: e.nombre,
    razonSocial: e.razon_social ?? e.nombre,
    cuit: e.cuit ?? '',
    esquemaTarifa: e.esquema_tarifa,
    margenPermitidoPct: Number(e.margen_permitido_pct ?? 0.2),
    areaAvisoAcidez: e.area_aviso_acidez ?? 'Producción Primaria',
  }));

  const tambos: Tambo[] = (tamRes.data ?? []).map((t: any) => ({
    id: t.id,
    empresaId: t.empresa_id,
    numeroTambo: t.numero_tambo,
    nombre: t.nombre,
    zona: t.zona,
    tieneCaminoTierra: Boolean(t.tiene_camino_tierra),
    temperaturaHabitualC: Number(t.temperatura_habitual_c),
    promedioLitrosHistorico: Number(t.promedio_litros_historico),
    contacto: t.contacto ?? undefined,
  }));

  const rtByRec = new Map<string, string[]>();
  for (const rt of recTamRes.data ?? []) {
    const arr = rtByRec.get(rt.recorrido_id) ?? [];
    arr.push(rt.tambo_id);
    rtByRec.set(rt.recorrido_id, arr);
  }
  const recorridos: Recorrido[] = (recRes.data ?? []).map((r: any) => ({
    id: r.id,
    empresaId: r.empresa_id,
    nombre: r.nombre,
    kmEstandar: Number(r.km_estandar),
    tieneCaminoTierra: Boolean(r.tiene_camino_tierra),
    temporada: r.temporada ?? 'Anual',
    tambosOrdenadosIds: rtByRec.get(r.id) ?? [],
  }));

  const camiones: Camion[] = (camRes.data ?? []).map((c: any) => ({
    id: c.id,
    patente: c.patente,
    modelo: c.modelo,
    anio: Number(c.anio),
    rolFlota: c.rol_flota,
    odometroActualKm: Number(c.odometro_actual_km),
    proximoServiceKm: Number(c.proximo_service_km),
    activo: Boolean(c.activo),
  }));

  const cubiertas: Cubierta[] = esAdmin
    ? (cubRows ?? []).map((cb: any) => ({
        id: cb.id,
        camionId: cb.camion_id,
        posicion: cb.posicion,
        marca: cb.marca,
        numeroSerie: cb.numero_serie ?? undefined,
        dot: cb.dot,
        profundidadMm: Number(cb.profundidad_mm),
        kmAcumulados: Number(cb.km_acumulados),
        recapados: Number(cb.recapados),
        estado: cb.estado,
      }))
    : fallbackBase.cubiertas;

  const empleados: Empleado[] = (empLegRes.data ?? []).map((em: any) => ({
    id: em.id,
    nombre: em.nombre,
    dni: em.dni,
    cuil: em.cuil,
    categoria: em.categoria,
    fechaIngreso: em.fecha_ingreso,
    antiguedadPct: Number(em.antiguedad_pct),
    esRelevo: Boolean(em.es_relevo),
    camionHabitualId: em.camion_habitual_id ?? camiones[0]?.id ?? '',
    recorridoHabitualId: em.recorrido_habitual_id ?? recorridos[0]?.id ?? '',
    activo: Boolean(em.activo),
  }));

  const perfiles: PerfilUsuario[] = (perfRes.data ?? []).map((p: any) => ({
    id: p.id,
    alias: p.alias,
    nombreVisible: p.nombre_visible,
    rol: p.rol,
    empleadoId: p.empleado_id ?? undefined,
    pin: '',
    debeCambiarPin: Boolean(p.debe_cambiar_pin),
    aceptoNormasVialesEn: p.acepto_normas_viales_en ?? null,
    intentosFallidos: Number(p.intentos_fallidos ?? 0),
    bloqueadoHasta: p.bloqueado_hasta ?? null,
    activo: Boolean(p.activo),
  }));

  const cargasPorViaje = new Map<string, CargaTambo[]>();
  for (const c of cargasRes.data ?? []) {
    const arr = cargasPorViaje.get(c.viaje_id) ?? [];
    arr.push({
      id: c.id,
      empresaId: c.empresa_id,
      tamboId: c.tambo_id,
      horaCarga: timestamptzAHora(c.hora_carga),
      litros: Number(c.litros),
      temperaturaC: Number(c.temperatura_c),
      acidezOk: Boolean(c.acidez_ok),
      metodoMedicion: c.metodo_medicion,
      numeroRemito: c.numero_remito ?? '',
      fotoTicketUrl: resUrl(c.foto_ticket_path),
      fotoRemitoUrl: resUrl(c.foto_remito_path),
      avisoAcidezA: c.aviso_acidez_a ?? undefined,
      avisoAcidezMedio: c.aviso_acidez_medio ?? undefined,
      avisoAcidezEn: c.aviso_acidez_en ?? undefined,
      observaciones: c.observaciones ?? undefined,
    });
    cargasPorViaje.set(c.viaje_id, arr);
  }

  const saltPorViaje = new Map<string, TamboSalteado[]>();
  for (const s of saltRes.data ?? []) {
    const arr = saltPorViaje.get(s.viaje_id) ?? [];
    arr.push({
      id: s.id,
      tamboId: s.tambo_id,
      motivo: s.motivo,
      fotoUrl: resUrl(s.foto_path),
      observaciones: s.observaciones ?? undefined,
      creadoEn: s.creado_en,
    });
    saltPorViaje.set(s.viaje_id, arr);
  }

  const descPorViaje = new Map<string, DescargaFabrica>();
  for (const d of descRes.data ?? []) {
    descPorViaje.set(d.viaje_id, {
      empresaId: d.empresa_id,
      litrosDescargados: Number(d.litros_descargados),
      fotoTicketUrl: resUrl(d.foto_ticket_path),
      observaciones: d.observaciones ?? undefined,
      registradoEn: d.registrado_en,
    });
  }

  const viajesPorParte = new Map<string, ViajeParte[]>();
  for (const v of viajesRes.data ?? []) {
    const arr = viajesPorParte.get(v.parte_id) ?? [];
    arr.push({
      id: v.id,
      numeroViaje: Number(v.numero_viaje) === 2 ? 2 : 1,
      recorridoId: v.recorrido_id ?? '',
      empresaId: v.empresa_id,
      camionId: v.camion_id,
      kmRecorridos: Number(v.km_recorridos),
      horaSalida: v.hora_salida ? String(v.hora_salida).slice(0, 5) : '04:00',
      horaLlegada: v.hora_llegada ? String(v.hora_llegada).slice(0, 5) : undefined,
      cargas: cargasPorViaje.get(v.id) ?? [],
      tambosSalteados: saltPorViaje.get(v.id) ?? [],
      descarga: descPorViaje.get(v.id),
    });
    viajesPorParte.set(v.parte_id, arr);
  }

  const perfilNombreMap = new Map(perfiles.map((p) => [p.id, p.nombreVisible]));
  const partes: ParteDiario[] = (partesRes.data ?? []).map((p: any) => ({
    id: p.id,
    fecha: p.fecha,
    empleadoId: p.empleado_id,
    camionId: p.camion_id,
    recorridoId: p.recorrido_id ?? '',
    horaInicio: String(p.hora_inicio).slice(0, 5),
    horaFin: p.hora_fin ? String(p.hora_fin).slice(0, 5) : undefined,
    kmSalida: Number(p.km_salida),
    kmLlegada: Number(p.km_llegada),
    esDomingo: Boolean(p.es_domingo),
    esFeriado: Boolean(p.es_feriado),
    cargaTardia: Boolean(p.carga_tardia),
    motivoCambioCamion: p.motivo_cambio_camion ?? undefined,
    observaciones: p.observaciones ?? undefined,
    estado: p.estado,
    motivoDevolucion: p.motivo_devolucion ?? undefined,
    aprobadoPor: p.aprobado_por ? perfilNombreMap.get(p.aprobado_por) ?? 'Empleador' : undefined,
    aprobadoEn: p.aprobado_en ?? undefined,
    viajes: viajesPorParte.get(p.id) ?? [],
  }));

  const solicitudesCorreccion: SolicitudCorreccion[] = (solRes.data ?? []).map((s: any) => ({
    id: s.id,
    parteId: s.parte_id,
    empleadoId: s.empleado_id,
    motivo: s.motivo,
    estado: s.estado,
    creadoEn: s.creado_en,
    resueltoPor: s.resuelto_por ? perfilNombreMap.get(s.resuelto_por) : undefined,
  }));

  const averias: AveriaCamion[] = (avRes.data ?? []).map((av: any) => ({
    id: av.id,
    camionId: av.camion_id,
    empleadoId: av.empleado_id,
    parteId: av.parte_id ?? undefined,
    categoria: av.categoria,
    severidad: av.severidad,
    descripcion: av.descripcion,
    fotoUrl: resUrl(av.foto_path),
    estado: av.estado,
    creadoEn: av.creado_en,
  }));

  const cargasCombustible: CargaCombustible[] = (combRes.data ?? []).map((cc: any) => ({
    id: cc.id,
    camionId: cc.camion_id,
    empleadoId: cc.empleado_id ?? undefined,
    parteId: cc.parte_id ?? undefined,
    fecha: cc.fecha,
    litros: Number(cc.litros),
    odometroKm: Number(cc.odometro_km),
    estacion: cc.estacion,
    tanqueLleno: Boolean(cc.tanque_lleno),
    rendimientoL100: Number(cc.rendimiento_l100 ?? 0),
    fotoTicketUrl: resUrl(cc.foto_ticket_path),
  }));

  const tarifas: TarifaEmpresa[] =
    tarRows !== null
      ? tarRows.map((t: any) => ({
          id: t.id,
          empresaId: t.empresa_id,
          esquema: t.esquema,
          recorridoId: t.recorrido_id ?? null,
          vigenteDesde: t.vigente_desde,
          valorPorRecorridoCentavos: Number(t.valor_por_recorrido_centavos),
          valorPorKmCentavos: Number(t.valor_por_km_centavos),
          valorPorLitroCentavos: Number(t.valor_por_litro_centavos),
        }))
      : fallbackBase.tarifas;

  const escalas: EscalaSalarialMensual[] =
    escRows !== null && escRows.length > 0
      ? escRows.map((e: any) => ({
          mes: e.mes,
          basicoCortaCentavos: Number(e.basico_corta_centavos),
          basicoLargaCentavos: Number(e.basico_larga_centavos),
          divisorHoras: Number(e.divisor_horas),
          recargoExtra50: Number(e.recargo_extra_50),
          recargoExtra100: Number(e.recargo_extra_100),
          tarifaKm423RemunerativoCentavos: Number(e.tarifa_km_423_centavos),
          tarifaKm424NoRemunerativoCentavos: Number(e.tarifa_km_424_centavos),
          valorComidaUnidadCentavos: Number(e.valor_comida_centavos),
          valorViaticoUnidadCentavos: Number(e.valor_viatico_centavos),
          valorDomingoCentavos: Number(e.valor_domingo_centavos),
          valorFrancoNoGozadoCentavos: Number(e.valor_franco_no_gozado_centavos),
          pctJubilacion: Number(e.pct_jubilacion),
          pctLey19032: Number(e.pct_ley_19032),
          pctObraSocial: Number(e.pct_obra_social),
          pctCuotaSindical: Number(e.pct_cuota_sindical),
          pctSeguroSepelio: Number(e.pct_seguro_sepelio),
          cuotaAfiliacionFijaCentavos: Number(e.cuota_afiliacion_fija_centavos),
          bonoAnualReferenciaCentavos: Number(e.bono_anual_centavos ?? 0),
        }))
      : fallbackBase.escalas;

  const liquidacionesEstado: LiquidacionSueldoEstado[] = (liqSueRows ?? []).map((l: any) => ({
    mes: l.mes,
    empleadoId: l.empleado_id,
    overridesVariables: l.detalle_json?.overridesVariables ?? undefined,
    ajustes: Array.isArray(l.detalle_json?.ajustes) ? l.detalle_json.ajustes : [],
    estado: l.estado,
  }));

  const adelantos: AdelantoRegistro[] = (adRes.data ?? []).map((a: any) => ({
    id: a.id,
    empleadoId: a.empleado_id,
    fecha: a.fecha,
    mesDescuento: a.mes_descuento,
    montoCentavos: Number(a.monto_centavos),
    cantidadCuotas: Number(a.cantidad_cuotas ?? 1),
    motivo: a.motivo ?? '',
    estado: a.estado,
  }));

  const prestamosMutual: PrestamoMutualRegistro[] = (mutRes.data ?? []).map((p: any) => ({
    id: p.id,
    empleadoId: p.empleado_id,
    mutual: p.mutual,
    garante: p.garante,
    montoTotalCentavos: Number(p.monto_total_centavos),
    cuotaMensualCentavos: Number(p.cuota_mensual_centavos),
    cantidadCuotas: Number(p.cantidad_cuotas),
    cuotasPagadas: Number(p.cuotas_pagadas),
    activo: Boolean(p.activo),
  }));

  const ausencias: AusenciaRegistro[] = (ausRes.data ?? []).map((a: any) => ({
    id: a.id,
    empleadoId: a.empleado_id,
    fecha: a.fecha,
    tipo: a.tipo,
    aprobada: Boolean(a.aprobada),
    observaciones: a.observaciones ?? undefined,
  }));

  const rubros: RubroGasto[] =
    rubRows !== null
      ? rubRows.map((r: any) => ({
          id: r.id,
          nombre: r.nombre,
          ambito: r.ambito,
          requiereCamion: Boolean(r.requiere_camion),
        }))
      : fallbackBase.rubros;

  const gastos: GastoRegistro[] =
    gasRows !== null
      ? gasRows.map((g: any) => ({
          id: g.id,
          fecha: g.fecha,
          rubroId: g.rubro_id,
          ambito: g.ambito,
          camionId: g.camion_id ?? undefined,
          proveedor: g.proveedor,
          cuitProveedor: g.cuit_proveedor ?? undefined,
          tipoComprobante: g.tipo_comprobante,
          numeroComprobante: g.numero_comprobante ?? undefined,
          medioPago: g.medio_pago,
          montoCentavos: Number(g.monto_centavos),
          fotoUrl: resUrl(g.foto_path),
          observaciones: g.observaciones ?? undefined,
        }))
      : [];

  const gastosFijos: GastoFijoRegistro[] =
    gfRows !== null
      ? gfRows.map((gf: any) => ({
          id: gf.id,
          nombre: gf.nombre,
          rubroId: gf.rubro_id,
          ambito: gf.ambito,
          camionId: gf.camion_id ?? undefined,
          proveedor: gf.proveedor,
          montoCentavos: Number(gf.monto_centavos),
          diaVencimiento: Number(gf.dia_vencimiento),
          ultimoMesGenerado: gf.ultimo_mes_generado ?? undefined,
          activo: Boolean(gf.activo),
        }))
      : [];

  const cheques: ChequeRegistro[] =
    chqRows !== null
      ? chqRows.map((ch: any) => ({
          id: ch.id,
          tipo: ch.tipo,
          formato: ch.formato,
          ambito: ch.ambito,
          numero: ch.numero,
          banco: ch.banco ?? undefined,
          origenContraparte: ch.origen_contraparte,
          concepto: ch.concepto ?? undefined,
          fechaEmision: ch.fecha_emision,
          fechaPago: ch.fecha_pago,
          montoCentavos: Number(ch.monto_centavos),
          estado: ch.estado,
          chequeReemplazoId: ch.cheque_reemplazo_id ?? undefined,
          gastoVinculadoId: ch.gasto_vinculado_id ?? undefined,
        }))
      : [];

  const liquidacionesFabrica: LiquidacionFabricaRegistro[] =
    liqFabRows !== null
      ? liqFabRows.map((lf: any) => ({
          id: lf.id,
          empresaId: lf.empresa_id,
          mes: lf.mes,
          litrosLiquidados: Number(lf.litros_liquidados),
          kmLiquidados: Number(lf.km_liquidados),
          montoBrutoCentavos: Number(lf.monto_bruto_centavos),
          descuentoMermaCentavos: Number(lf.descuento_merma_centavos),
          archivoNombre: lf.archivo_nombre ?? undefined,
          conciliada: Boolean(lf.conciliada),
        }))
      : [];

  const retByCobro = new Map<string, { iibb: number; contrib: number }>();
  for (const rc of retCobRows ?? []) {
    const cur = retByCobro.get(rc.cobro_id) ?? { iibb: 0, contrib: 0 };
    if (rc.tipo === 'iibb') cur.iibb += Number(rc.monto_centavos);
    else cur.contrib += Number(rc.monto_centavos);
    retByCobro.set(rc.cobro_id, cur);
  }
  const cobrosFabrica: CobroFabricaRegistro[] =
    cobFabRows !== null
      ? cobFabRows.map((cb: any) => {
          const ret = retByCobro.get(cb.id) ?? { iibb: 0, contrib: 0 };
          const liq = liquidacionesFabrica.find((l) => l.id === cb.liquidacion_id);
          return {
            id: cb.id,
            liquidacionId: cb.liquidacion_id,
            empresaId: liq?.empresaId ?? empresas[0]?.id ?? '',
            fecha: cb.fecha,
            ordenPago: cb.orden_pago,
            medio: cb.medio,
            montoNetoCentavos: Number(cb.monto_neto_centavos),
            retencionIibbCentavos: ret.iibb,
            retencionContribucionesCentavos: ret.contrib,
          };
        })
      : [];

  const vencimientos: VencimientoRegistro[] = (venRes.data ?? []).map((v: any) => ({
    id: v.id,
    entidadTipo: v.entidad_tipo,
    camionId: v.camion_id ?? undefined,
    empleadoId: v.empleado_id ?? undefined,
    tipoDocumento: v.tipo_documento,
    fechaVencimiento: v.fecha_vencimiento,
    diasAviso: Number(v.dias_aviso ?? 15),
  }));

  const cierresMensuales: CierreMensualRegistro[] = (cierresRes.data ?? []).map((c: any) => ({
    mes: c.mes,
    estado: c.estado,
    cerradoEn: c.cerrado_en ?? undefined,
    cerradoPor: c.cerrado_por ? perfilNombreMap.get(c.cerrado_por) : undefined,
    reabiertoEn: c.reabierto_en ?? undefined,
    motivoReapertura: c.motivo_reapertura ?? undefined,
  }));

  const auditLog: AuditLogRegistro[] = (audRows ?? []).map((a: any) => ({
    id: String(a.id),
    ocurridoEn: a.ocurrido_en,
    actorNombre: a.actor_perfil_id ? perfilNombreMap.get(a.actor_perfil_id) ?? 'Sistema' : 'Sistema',
    actorRol: (a.actor_rol ?? 'empleador') as RolUsuario,
    tabla: a.tabla,
    registroId: a.registro_id,
    accion: a.accion,
    motivo: a.motivo ?? a.accion,
  }));

  return {
    parametros,
    empresas: empresas.length > 0 ? empresas : fallbackBase.empresas,
    tambos: tambos.length > 0 ? tambos : fallbackBase.tambos,
    recorridos: recorridos.length > 0 ? recorridos : fallbackBase.recorridos,
    tarifas,
    camiones: camiones.length > 0 ? camiones : fallbackBase.camiones,
    cubiertas,
    empleados: empleados.length > 0 ? empleados : fallbackBase.empleados,
    perfiles: perfiles.length > 0 ? perfiles : fallbackBase.perfiles,
    partes,
    solicitudesCorreccion,
    averias,
    cargasCombustible,
    escalas,
    liquidacionesEstado,
    adelantos,
    prestamosMutual,
    ausencias,
    rubros,
    gastos,
    gastosFijos,
    cheques,
    liquidacionesFabrica,
    cobrosFabrica,
    vencimientos,
    cierresMensuales,
    auditLog,
    backups: fallbackBase.backups,
  };
}

// =========================================================================
// SINCRONIZACIÓN COMPLETA HACIA SUPABASE (RESPETANDO RLS Y STORAGE)
// =========================================================================

async function subirPartesYHijos(
  partes: ParteDiario[],
  permitidosBloqueados: boolean,
): Promise<{ error?: string }> {
  if (!supabase) return {};

  for (const p of partes) {
    if (p.estado === 'bloqueado' && !permitidosBloqueados) continue;
    const pId = aUuid(p.id);
    const { error: pErr } = await supabase.from('partes_diarios').upsert(
      {
        id: pId,
        fecha: p.fecha,
        empleado_id: aUuid(p.empleadoId),
        camion_id: aUuid(p.camionId),
        recorrido_id: nullableUuid(p.recorridoId),
        hora_inicio: p.horaInicio,
        hora_fin: p.horaFin ?? null,
        km_salida: Math.max(0, Math.round(p.kmSalida)),
        km_llegada: Math.max(0, Math.round(p.kmLlegada)),
        es_domingo: Boolean(p.esDomingo),
        es_feriado: Boolean(p.esFeriado),
        carga_tardia: Boolean(p.cargaTardia),
        motivo_cambio_camion: p.motivoCambioCamion ?? null,
        observaciones: p.observaciones ?? null,
        estado: p.estado,
        motivo_devolucion: p.estado === 'devuelto' ? p.motivoDevolucion ?? 'Revisar parte' : null,
        aprobado_en: p.aprobadoEn ?? null,
      },
      { onConflict: 'id' },
    );
    if (pErr) return { error: `partes_diarios: ${pErr.message}` };

    for (const v of p.viajes) {
      const vId = aUuid(v.id);
      const { error: vErr } = await supabase.from('viajes').upsert(
        {
          id: vId,
          parte_id: pId,
          numero_viaje: v.numeroViaje,
          recorrido_id: nullableUuid(v.recorridoId),
          empresa_id: aUuid(v.empresaId),
          camion_id: aUuid(v.camionId),
          km_recorridos: Math.max(0, Math.round(v.kmRecorridos)),
          hora_salida: v.horaSalida ?? null,
          hora_llegada: v.horaLlegada ?? null,
        },
        { onConflict: 'id' },
      );
      if (vErr) return { error: `viajes: ${vErr.message}` };

      for (const c of v.cargas) {
        const cId = aUuid(c.id);
        const fotoTicketPath = await resolverPathParaGuardar('tambo', cId, c.fotoTicketUrl);
        const fotoRemitoPath = await resolverPathParaGuardar('remito', cId, c.fotoRemitoUrl);
        const { error: cErr } = await supabase.from('cargas_tambo').upsert(
          {
            id: cId,
            viaje_id: vId,
            empresa_id: aUuid(c.empresaId || v.empresaId),
            tambo_id: aUuid(c.tamboId),
            hora_carga: horaATimestamptz(p.fecha, c.horaCarga),
            litros: c.acidezOk ? Math.max(0, Math.round(c.litros)) : 0,
            temperatura_c: c.temperaturaC,
            acidez_ok: Boolean(c.acidezOk),
            metodo_medicion: c.metodoMedicion,
            numero_remito: c.numeroRemito || null,
            foto_ticket_path: fotoTicketPath,
            foto_remito_path: fotoRemitoPath,
            aviso_acidez_a: c.avisoAcidezA ?? null,
            aviso_acidez_medio: c.avisoAcidezMedio ?? null,
            aviso_acidez_en: c.avisoAcidezEn ?? null,
            observaciones: c.observaciones ?? null,
          },
          { onConflict: 'id' },
        );
        if (cErr) return { error: `cargas_tambo: ${cErr.message}` };
      }

      for (const s of v.tambosSalteados) {
        const sId = aUuid(s.id);
        const fotoPath = await resolverPathParaGuardar('salteados', sId, s.fotoUrl);
        const { error: sErr } = await supabase.from('tambos_salteados').upsert(
          {
            id: sId,
            viaje_id: vId,
            tambo_id: aUuid(s.tamboId),
            motivo: s.motivo,
            foto_path: fotoPath,
            observaciones: s.observaciones ?? null,
            creado_en: s.creadoEn,
          },
          { onConflict: 'id' },
        );
        if (sErr) return { error: `tambos_salteados: ${sErr.message}` };
      }

      if (v.descarga) {
        const fotoDescPath = await resolverPathParaGuardar('descargas', vId, v.descarga.fotoTicketUrl);
        const { error: dErr } = await supabase.from('descargas_fabrica').upsert(
          {
            viaje_id: vId,
            empresa_id: aUuid(v.descarga.empresaId || v.empresaId),
            litros_descargados: Math.max(0, Math.round(v.descarga.litrosDescargados)),
            foto_ticket_path: fotoDescPath,
            observaciones: v.descarga.observaciones ?? null,
            registrado_en: v.descarga.registradoEn,
          },
          { onConflict: 'viaje_id' },
        );
        if (dErr) return { error: `descargas_fabrica: ${dErr.message}` };
      }
    }
  }
  return {};
}

export async function sincronizarConSupabase(
  state: SerenoAppState,
  rolActivo: RolUsuario = 'empleador',
): Promise<EstadoSincronizacion> {
  const ahora = new Date().toISOString();
  if (!supabaseConfigured || !supabase) {
    return {
      modo: 'local',
      ultimaSincronizacion: ahora,
      mensaje: 'Modo local activo (sin configuración Supabase). Datos guardados en el dispositivo.',
    };
  }

  const { data: sessionRes } = await supabase.auth.getSession();
  if (!sessionRes.session) {
    return {
      modo: 'local',
      ultimaSincronizacion: ahora,
      mensaje: 'Conectate con tu PIN de usuario para sincronizar con la nube.',
    };
  }

  try {
    // 1. Parámetros compartidos (Empleador / Contaduría)
    if (rolActivo === 'empleador' || rolActivo === 'contaduria') {
      const { error: paramErr } = await supabase.from('parametros_sistema').upsert([
        { clave: 'margen_error_pct', valor: state.parametros.margenErrorPct },
        { clave: 'modo_calculo_margen', valor: state.parametros.modoCalculoMargen },
        { clave: 'tope_adelanto_pct', valor: state.parametros.topeAdelantoPct },
        { clave: 'alertas_vencimiento_dias', valor: state.parametros.alertasVencimientoDias },
        { clave: 'valor_leche_centavos', valor: state.parametros.valorLecheCentavos },
        { clave: 'nivel_visibilidad_chofer', valor: state.parametros.nivelVisibilidadChofer },
        { clave: 'umbral_lluvia_barro_mm', valor: state.parametros.umbralLluviaBarroMm },
        {
          clave: 'umbral_rendimiento_combustible_l100',
          valor: state.parametros.umbralRendimientoCombustibleL100,
        },
      ]);
      if (paramErr) throw new Error(paramErr.message);
    }

    // 2. Maestros y operación de Flota (Empleador)
    if (rolActivo === 'empleador') {
      if (state.tambos.length > 0) {
        const { error } = await supabase.from('tambos').upsert(
          state.tambos.map((t) => ({
            id: aUuid(t.id),
            empresa_id: aUuid(t.empresaId),
            numero_tambo: t.numeroTambo,
            nombre: t.nombre,
            zona: t.zona,
            tiene_camino_tierra: Boolean(t.tieneCaminoTierra),
            temperatura_habitual_c: t.temperaturaHabitualC,
            promedio_litros_historico: Math.max(0, Math.round(t.promedioLitrosHistorico)),
            contacto: t.contacto ?? null,
            activo: true,
          })),
          { onConflict: 'id' },
        );
        if (error) throw new Error(`tambos: ${error.message}`);
      }

      if (state.camiones.length > 0) {
        const { error } = await supabase.from('camiones').upsert(
          state.camiones.map((c) => ({
            id: aUuid(c.id),
            patente: c.patente,
            modelo: c.modelo,
            anio: c.anio,
            rol_flota: c.rolFlota,
            odometro_actual_km: Math.max(0, Math.round(c.odometroActualKm)),
            proximo_service_km: Math.max(0, Math.round(c.proximoServiceKm)),
            activo: Boolean(c.activo),
          })),
          { onConflict: 'id' },
        );
        if (error) throw new Error(`camiones: ${error.message}`);
      }

      if (state.cubiertas.length > 0) {
        const { error } = await supabase.from('cubiertas').upsert(
          state.cubiertas.map((cb) => ({
            id: aUuid(cb.id),
            camion_id: aUuid(cb.camionId),
            posicion: cb.posicion,
            marca: cb.marca,
            numero_serie: cb.numeroSerie ?? null,
            dot: cb.dot,
            profundidad_mm: cb.profundidadMm,
            km_acumulados: Math.max(0, Math.round(cb.kmAcumulados)),
            recapados: Math.max(0, Math.round(cb.recapados)),
            estado: cb.estado,
          })),
          { onConflict: 'camion_id,posicion' },
        );
        if (error) throw new Error(`cubiertas: ${error.message}`);
      }

      for (const r of state.recorridos) {
        const recId = aUuid(r.id);
        const { error } = await supabase.from('recorridos').upsert(
          {
            id: recId,
            empresa_id: aUuid(r.empresaId),
            nombre: r.nombre,
            km_estandar: Math.max(0, Math.round(r.kmEstandar)),
            tiene_camino_tierra: Boolean(r.tieneCaminoTierra),
            temporada: r.temporada || 'Anual',
            activo: true,
          },
          { onConflict: 'id' },
        );
        if (error) throw new Error(`recorridos: ${error.message}`);

        await supabase.from('recorrido_tambos').delete().eq('recorrido_id', recId);
        if (r.tambosOrdenadosIds.length > 0) {
          const { error: rtErr } = await supabase.from('recorrido_tambos').insert(
            r.tambosOrdenadosIds.map((tId, idx) => ({
              recorrido_id: recId,
              tambo_id: aUuid(tId),
              orden: idx + 1,
            })),
          );
          if (rtErr) throw new Error(`recorrido_tambos: ${rtErr.message}`);
        }
      }
    }

    // 3. Partes diarios (Empleado los suyos borrador/enviado/devuelto; Empleador borrador..aprobado)
    if (rolActivo === 'empleado' || rolActivo === 'empleador') {
      const partesSync =
        rolActivo === 'empleado'
          ? state.partes.filter((p) => p.estado === 'borrador' || p.estado === 'enviado' || p.estado === 'devuelto')
          : state.partes.filter((p) => p.estado !== 'bloqueado');
      const resPartes = await subirPartesYHijos(partesSync, false);
      if (resPartes.error) throw new Error(resPartes.error);

      for (const av of state.averias) {
        const avId = aUuid(av.id);
        const fotoPath = await resolverPathParaGuardar('averias', avId, av.fotoUrl);
        await supabase.from('averias').upsert(
          {
            id: avId,
            camion_id: aUuid(av.camionId),
            empleado_id: aUuid(av.empleadoId),
            parte_id: nullableUuid(av.parteId),
            categoria: av.categoria,
            severidad: av.severidad,
            descripcion: av.descripcion,
            foto_path: fotoPath,
            estado: av.estado,
            creado_en: av.creadoEn,
          },
          { onConflict: 'id' },
        );
      }

      for (const cc of state.cargasCombustible) {
        const ccId = aUuid(cc.id);
        const fotoPath = await resolverPathParaGuardar('combustible', ccId, cc.fotoTicketUrl);
        await supabase.from('cargas_combustible').upsert(
          {
            id: ccId,
            camion_id: aUuid(cc.camionId),
            empleado_id: nullableUuid(cc.empleadoId),
            parte_id: nullableUuid(cc.parteId),
            fecha: cc.fecha,
            litros: cc.litros,
            odometro_km: Math.max(0, Math.round(cc.odometroKm)),
            estacion: cc.estacion,
            tanque_lleno: Boolean(cc.tanqueLleno),
            rendimiento_l100: cc.rendimientoL100,
            foto_ticket_path: fotoPath,
          },
          { onConflict: 'id' },
        );
        await supabase.rpc('propagar_odometro_camion', {
          p_camion_id: aUuid(cc.camionId),
          p_nuevo_odometro: Math.round(cc.odometroKm),
        });
      }

      for (const sol of state.solicitudesCorreccion) {
        if (rolActivo === 'empleado' && sol.estado !== 'pendiente') continue;
        await supabase.from('solicitudes_correccion').upsert(
          {
            id: aUuid(sol.id),
            parte_id: aUuid(sol.parteId),
            empleado_id: aUuid(sol.empleadoId),
            motivo: sol.motivo,
            estado: sol.estado,
            creado_en: sol.creadoEn,
          },
          { onConflict: 'id' },
        );
      }
    }

    // 4. Adelantos y Ausencias (permitidos por RLS según rol)
    for (const ad of state.adelantos) {
      if (rolActivo === 'empleado' && ad.estado !== 'pendiente') continue;
      await supabase.from('adelantos').upsert(
        {
          id: aUuid(ad.id),
          empleado_id: aUuid(ad.empleadoId),
          fecha: ad.fecha,
          mes_descuento: ad.mesDescuento,
          monto_centavos: Math.max(1, Math.round(ad.montoCentavos)),
          cantidad_cuotas: Math.max(1, Math.round(ad.cantidadCuotas || 1)),
          motivo: ad.motivo,
          estado: ad.estado,
        },
        { onConflict: 'id' },
      );
    }

    for (const aus of state.ausencias) {
      if (rolActivo === 'empleado' && aus.aprobada) continue;
      await supabase.from('ausencias').upsert(
        {
          id: aUuid(aus.id),
          empleado_id: aUuid(aus.empleadoId),
          fecha: aus.fecha,
          tipo: aus.tipo,
          aprobada: Boolean(aus.aprobada),
          observaciones: aus.observaciones ?? null,
        },
        { onConflict: 'empleado_id,fecha' },
      );
    }

    // 5. Vencimientos, Contaduría y Finanzas (Empleador / Contaduría)
    if (rolActivo === 'empleador' || rolActivo === 'contaduria') {
      if (state.vencimientos.length > 0) {
        await supabase.from('vencimientos').upsert(
          state.vencimientos.map((v) => ({
            id: aUuid(v.id),
            entidad_tipo: v.entidadTipo,
            camion_id: nullableUuid(v.camionId),
            empleado_id: nullableUuid(v.empleadoId),
            tipo_documento: v.tipoDocumento,
            fecha_vencimiento: v.fechaVencimiento,
            dias_aviso: v.diasAviso,
          })),
          { onConflict: 'id' },
        );
      }
    }

    if (rolActivo === 'contaduria' || rolActivo === 'empleador') {
      if (state.escalas.length > 0) {
        await supabase.from('escalas_salariales').upsert(
          state.escalas.map((e) => ({
            mes: e.mes,
            basico_corta_centavos: e.basicoCortaCentavos,
            basico_larga_centavos: e.basicoLargaCentavos,
            divisor_horas: e.divisorHoras,
            recargo_extra_50: e.recargoExtra50,
            recargo_extra_100: e.recargoExtra100,
            tarifa_km_423_centavos: e.tarifaKm423RemunerativoCentavos,
            tarifa_km_424_centavos: e.tarifaKm424NoRemunerativoCentavos,
            valor_comida_centavos: e.valorComidaUnidadCentavos,
            valor_viatico_centavos: e.valorViaticoUnidadCentavos,
            valor_domingo_centavos: e.valorDomingoCentavos,
            valor_franco_no_gozado_centavos: e.valorFrancoNoGozadoCentavos,
            pct_jubilacion: e.pctJubilacion,
            pct_ley_19032: e.pctLey19032,
            pct_obra_social: e.pctObraSocial,
            pct_cuota_sindical: e.pctCuotaSindical,
            pct_seguro_sepelio: e.pctSeguroSepelio,
            cuota_afiliacion_fija_centavos: e.cuotaAfiliacionFijaCentavos,
            bono_anual_centavos: e.bonoAnualReferenciaCentavos ?? 0,
          })),
          { onConflict: 'mes' },
        );
      }

      if (state.tarifas.length > 0) {
        await supabase.from('tarifas_empresa').upsert(
          state.tarifas.map((t) => ({
            id: aUuid(t.id),
            empresa_id: aUuid(t.empresaId),
            recorrido_id: nullableUuid(t.recorridoId),
            esquema: t.esquema,
            vigente_desde: t.vigenteDesde,
            valor_por_recorrido_centavos: t.valorPorRecorridoCentavos,
            valor_por_km_centavos: t.valorPorKmCentavos,
            valor_por_litro_centavos: t.valorPorLitroCentavos,
          })),
          { onConflict: 'id' },
        );
      }
    }

    if (rolActivo === 'contaduria') {
      if (state.rubros.length > 0) {
        await supabase.from('rubros_gasto').upsert(
          state.rubros.map((r) => ({
            id: aUuid(r.id),
            nombre: r.nombre,
            ambito: r.ambito,
            requiere_camion: Boolean(r.requiereCamion),
          })),
          { onConflict: 'nombre,ambito' },
        );
      }

      if (state.gastosFijos.length > 0) {
        await supabase.from('gastos_fijos').upsert(
          state.gastosFijos.map((gf) => ({
            id: aUuid(gf.id),
            nombre: gf.nombre,
            rubro_id: aUuid(gf.rubroId),
            ambito: gf.ambito,
            camion_id: nullableUuid(gf.camionId),
            proveedor: gf.proveedor,
            monto_centavos: gf.montoCentavos,
            dia_vencimiento: gf.diaVencimiento,
            ultimo_mes_generado: gf.ultimoMesGenerado ?? null,
            activo: Boolean(gf.activo),
          })),
          { onConflict: 'id' },
        );
      }

      for (const g of state.gastos) {
        const gId = aUuid(g.id);
        const fotoPath = await resolverPathParaGuardar('gastos', gId, g.fotoUrl);
        await supabase.from('gastos').upsert(
          {
            id: gId,
            fecha: g.fecha,
            rubro_id: aUuid(g.rubroId),
            ambito: g.ambito,
            camion_id: nullableUuid(g.camionId),
            proveedor: g.proveedor,
            cuit_proveedor: g.cuitProveedor ?? null,
            tipo_comprobante: g.tipoComprobante,
            numero_comprobante: g.numeroComprobante ?? null,
            medio_pago: g.medioPago,
            monto_centavos: g.montoCentavos,
            foto_path: fotoPath,
            observaciones: g.observaciones ?? null,
          },
          { onConflict: 'id' },
        );
      }

      if (state.cheques.length > 0) {
        await supabase.from('cheques').upsert(
          state.cheques.map((ch) => ({
            id: aUuid(ch.id),
            tipo: ch.tipo,
            formato: ch.formato,
            ambito: ch.ambito,
            numero: ch.numero,
            banco: ch.banco ?? null,
            origen_contraparte: ch.origenContraparte,
            concepto: ch.concepto ?? null,
            fecha_emision: ch.fechaEmision,
            fecha_pago: ch.fechaPago,
            monto_centavos: ch.montoCentavos,
            estado: ch.estado,
            cheque_reemplazo_id: nullableUuid(ch.chequeReemplazoId),
            gasto_vinculado_id: nullableUuid(ch.gastoVinculadoId),
          })),
          { onConflict: 'id' },
        );
      }

      if (state.prestamosMutual.length > 0) {
        await supabase.from('prestamos_mutual').upsert(
          state.prestamosMutual.map((pr) => ({
            id: aUuid(pr.id),
            empleado_id: aUuid(pr.empleadoId),
            mutual: pr.mutual,
            garante: pr.garante,
            monto_total_centavos: pr.montoTotalCentavos,
            cuota_mensual_centavos: pr.cuotaMensualCentavos,
            cantidad_cuotas: pr.cantidadCuotas,
            cuotas_pagadas: pr.cuotasPagadas,
            activo: Boolean(pr.activo),
          })),
          { onConflict: 'id' },
        );
      }

      for (const ls of state.liquidacionesEstado) {
        const emp = state.empleados.find((e) => e.id === ls.empleadoId);
        const escala = state.escalas.find((es) => es.mes === ls.mes) ?? state.escalas[0];
        if (!emp || !escala) continue;
        const partesMes = state.partes.filter(
          (p) => p.empleadoId === emp.id && p.fecha.startsWith(ls.mes),
        );
        const ausenciasMes = state.ausencias.filter(
          (a) => a.empleadoId === emp.id && a.fecha.startsWith(ls.mes),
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
        const vars = { ...autoVars, ...(ls.overridesVariables ?? {}) };
        const recibo = calcularReciboTeorico(escala, emp, vars);
        const adelantosEmp = state.adelantos
          .filter(
            (a) =>
              a.empleadoId === emp.id &&
              a.mesDescuento === ls.mes &&
              (a.estado === 'aprobado' || a.estado === 'descontado'),
          )
          .reduce((acc, a) => acc + a.montoCentavos, 0);
        const mutualesEmp = state.prestamosMutual
          .filter((p) => p.empleadoId === emp.id && p.activo)
          .reduce((acc, p) => acc + calcularEstadoPrestamoMutual(p).proximaCuotaCentavos, 0);
        const completo = calcularPagoReal(recibo, [
          ...ls.ajustes,
          ...(adelantosEmp > 0
            ? [{ tipo: 'adelanto' as const, concepto: 'Adelantos', montoCentavos: -adelantosEmp }]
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

        await supabase.from('liquidaciones_sueldo').upsert(
          {
            mes: ls.mes,
            empleado_id: aUuid(emp.id),
            remunerativo_centavos: recibo.totalRemunerativoCentavos,
            no_remunerativo_centavos: recibo.totalNoRemunerativoCentavos,
            descuentos_centavos: recibo.totalDescuentosCentavos,
            neto_teorico_centavos: recibo.netoTeoricoCentavos,
            ajustes_centavos: completo.totalAjustesCentavos,
            pago_real_centavos: completo.pagoRealCentavos,
            detalle_json: {
              overridesVariables: ls.overridesVariables ?? {},
              ajustes: ls.ajustes,
            },
            estado: ls.estado,
          },
          { onConflict: 'mes,empleado_id' },
        );
      }

      for (const lf of state.liquidacionesFabrica) {
        await supabase.from('liquidaciones_fabrica').upsert(
          {
            id: aUuid(lf.id),
            empresa_id: aUuid(lf.empresaId),
            mes: lf.mes,
            litros_liquidados: lf.litrosLiquidados,
            km_liquidados: lf.kmLiquidados,
            monto_bruto_centavos: lf.montoBrutoCentavos,
            descuento_merma_centavos: lf.descuentoMermaCentavos,
            archivo_nombre: lf.archivoNombre ?? null,
            conciliada: Boolean(lf.conciliada),
          },
          { onConflict: 'empresa_id,mes' },
        );
      }

      for (const cb of state.cobrosFabrica) {
        const cbId = aUuid(cb.id);
        await supabase.from('cobros_fabrica').upsert(
          {
            id: cbId,
            liquidacion_id: aUuid(cb.liquidacionId),
            fecha: cb.fecha,
            orden_pago: cb.ordenPago,
            medio: cb.medio,
            monto_neto_centavos: cb.montoNetoCentavos,
          },
          { onConflict: 'id' },
        );
        await supabase.from('retenciones_cobro').delete().eq('cobro_id', cbId);
        await supabase.from('retenciones_cobro').insert([
          { cobro_id: cbId, tipo: 'iibb', monto_centavos: cb.retencionIibbCentavos },
          {
            cobro_id: cbId,
            tipo: 'contribuciones',
            monto_centavos: cb.retencionContribucionesCentavos,
          },
        ]);
      }

      for (const cm of state.cierresMensuales) {
        await supabase.from('cierres_mensuales').upsert(
          {
            mes: cm.mes,
            estado: cm.estado,
            cerrado_en: cm.cerradoEn ?? null,
            reabierto_en: cm.reabiertoEn ?? null,
            motivo_reapertura: cm.motivoReapertura ?? null,
          },
          { onConflict: 'mes' },
        );
      }
    }

    return {
      modo: 'conectado',
      ultimaSincronizacion: ahora,
      mensaje: `Nube al día (${state.partes.length} partes, ${state.camiones.length} unidades).`,
    };
  } catch (err) {
    return {
      modo: 'error',
      ultimaSincronizacion: ahora,
      mensaje: err instanceof Error ? err.message : 'Fallo de red al sincronizar con Supabase.',
    };
  }
}

export function suscribirRealtimeSupabase(onCambio: () => void): () => void {
  if (!supabaseConfigured || !supabase) return () => undefined;
  const channel = supabase
    .channel('sereno-live-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'partes_diarios' }, onCambio)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'averias' }, onCambio)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cheques' }, onCambio)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gastos' }, onCambio)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'adelantos' }, onCambio)
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
