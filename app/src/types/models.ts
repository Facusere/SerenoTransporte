import type {
  AjustePagoReal,
  CategoriaChofer,
  Centavos,
  EscalaSalarialMensual,
  EsquemaTarifa,
  NivelVisibilidadChofer,
} from '@sereno/core';

export type RolUsuario = 'empleador' | 'contaduria' | 'empleado';
export type EstadoParte = 'borrador' | 'enviado' | 'devuelto' | 'aprobado' | 'bloqueado';

export interface ParametrosSistema {
  margenErrorPct: number;
  modoCalculoMargen: 'total' | 'exceso';
  topeAdelantoPct: number;
  alertasVencimientoDias: number[];
  valorLecheCentavos: Centavos;
  nivelVisibilidadChofer: NivelVisibilidadChofer;
  umbralLluviaBarroMm: number;
  umbralRendimientoCombustibleL100: number;
}

export interface Empresa {
  id: string;
  nombre: string;
  razonSocial: string;
  cuit: string;
  esquemaTarifa: EsquemaTarifa;
  margenPermitidoPct: number;
  areaAvisoAcidez: string;
}

export interface Tambo {
  id: string;
  empresaId: string;
  numeroTambo: string;
  nombre: string;
  zona: string;
  tieneCaminoTierra: boolean;
  temperaturaHabitualC: number;
  promedioLitrosHistorico: number;
  contacto?: string;
}

export interface Recorrido {
  id: string;
  empresaId: string;
  nombre: string;
  kmEstandar: number;
  tieneCaminoTierra: boolean;
  temporada: string;
  tambosOrdenadosIds: string[];
}

export interface Camion {
  id: string;
  patente: string;
  modelo: string;
  anio: number;
  rolFlota: 'regular' | 'relevo' | 'barro';
  odometroActualKm: number;
  proximoServiceKm: number;
  activo: boolean;
}

export interface Cubierta {
  id: string;
  camionId: string;
  posicion: string; // E1_IZQ, E1_DER, ..., AUX_1, AUX_2
  marca: string;
  numeroSerie?: string;
  dot: string;
  profundidadMm: number;
  kmAcumulados: number;
  recapados: number;
  estado: 'montada' | 'auxilio' | 'baja';
}

export interface Empleado {
  id: string;
  nombre: string;
  dni: string;
  cuil: string;
  categoria: CategoriaChofer;
  fechaIngreso: string;
  antiguedadPct: number;
  esRelevo: boolean;
  camionHabitualId: string;
  recorridoHabitualId: string;
  activo: boolean;
}

export interface PerfilUsuario {
  id: string;
  alias: string;
  nombreVisible: string;
  rol: RolUsuario;
  empleadoId?: string;
  pin: string;
  debeCambiarPin?: boolean;
  aceptoNormasVialesEn?: string | null;
  intentosFallidos: number;
  bloqueadoHasta?: string | null;
  activo: boolean;
}

export interface CargaTambo {
  id: string;
  empresaId: string;
  tamboId: string;
  horaCarga: string;
  litros: number;
  temperaturaC: number;
  acidezOk: boolean;
  metodoMedicion: 'caudalimetro' | 'regla';
  numeroRemito: string;
  fotoTicketUrl?: string;
  fotoRemitoUrl?: string;
  textoTicketOcr?: string;
  avisoAcidezA?: string;
  avisoAcidezMedio?: string;
  avisoAcidezEn?: string;
  observaciones?: string;
}

export interface TamboSalteado {
  id: string;
  tamboId: string;
  motivo: string;
  fotoUrl?: string;
  observaciones?: string;
  creadoEn: string;
}

export interface DescargaFabrica {
  empresaId: string;
  litrosDescargados: number;
  fotoTicketUrl?: string;
  observaciones?: string;
  registradoEn: string;
}

export interface ViajeParte {
  id: string;
  numeroViaje: 1 | 2;
  recorridoId: string;
  empresaId: string;
  camionId: string;
  kmRecorridos: number;
  horaSalida: string;
  horaLlegada?: string;
  cargas: CargaTambo[];
  tambosSalteados: TamboSalteado[];
  descarga?: DescargaFabrica;
}

export interface ParteDiario {
  id: string;
  fecha: string; // YYYY-MM-DD
  empleadoId: string;
  camionId: string;
  recorridoId: string;
  horaInicio: string; // HH:mm
  horaFin?: string; // HH:mm
  kmSalida: number;
  kmLlegada: number;
  esDomingo: boolean;
  esFeriado: boolean;
  cargaTardia: boolean;
  motivoCambioCamion?: string;
  observaciones?: string;
  estado: EstadoParte;
  motivoDevolucion?: string;
  aprobadoPor?: string;
  aprobadoEn?: string;
  viajes: ViajeParte[];
}

export interface SolicitudCorreccion {
  id: string;
  parteId: string;
  empleadoId: string;
  motivo: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  creadoEn: string;
  resueltoPor?: string;
}

export interface AveriaCamion {
  id: string;
  camionId: string;
  empleadoId: string;
  parteId?: string;
  categoria: string;
  severidad: 'baja' | 'media' | 'alta';
  descripcion: string;
  fotoUrl?: string;
  estado: 'abierta' | 'en_taller' | 'resuelta';
  creadoEn: string;
}

export interface CargaCombustible {
  id: string;
  camionId: string;
  empleadoId?: string;
  parteId?: string;
  fecha: string;
  litros: number;
  odometroKm: number;
  estacion: string;
  tanqueLleno: boolean;
  rendimientoL100: number;
  fotoTicketUrl?: string;
}

export interface AdelantoRegistro {
  id: string;
  empleadoId: string;
  fecha: string;
  mesDescuento: string;
  montoCentavos: Centavos;
  cantidadCuotas: number;
  motivo: string;
  estado: 'pendiente' | 'aprobado' | 'rechazado' | 'descontado';
}

export interface PrestamoMutualRegistro {
  id: string;
  empleadoId: string;
  mutual: string;
  garante: string;
  montoTotalCentavos: Centavos;
  cuotaMensualCentavos: Centavos;
  cantidadCuotas: number;
  cuotasPagadas: number;
  activo: boolean;
}

export interface AusenciaRegistro {
  id: string;
  empleadoId: string;
  fecha: string;
  tipo: 'franco' | 'vacaciones' | 'enfermedad' | 'otro';
  aprobada: boolean;
  observaciones?: string;
}

export interface RubroGasto {
  id: string;
  nombre: string;
  ambito: 'empresa' | 'personal';
  requiereCamion: boolean;
}

export interface GastoRegistro {
  id: string;
  fecha: string;
  rubroId: string;
  ambito: 'empresa' | 'personal';
  camionId?: string;
  proveedor: string;
  cuitProveedor?: string;
  tipoComprobante: string;
  numeroComprobante?: string;
  medioPago: string;
  montoCentavos: Centavos;
  fotoUrl?: string;
  observaciones?: string;
  parteRelacionadoId?: string;
}

export interface GastoFijoRegistro {
  id: string;
  nombre: string;
  rubroId: string;
  ambito: 'empresa' | 'personal';
  camionId?: string;
  proveedor: string;
  montoCentavos: Centavos;
  diaVencimiento: number;
  ultimoMesGenerado?: string;
  activo: boolean;
}

export interface ChequeRegistro {
  id: string;
  tipo: 'emitido' | 'recibido';
  formato: 'fisico' | 'echeq';
  ambito: 'empresa' | 'personal';
  numero: string;
  banco?: string;
  origenContraparte: string;
  concepto?: string;
  fechaEmision: string;
  fechaPago: string;
  montoCentavos: Centavos;
  estado: 'pendiente' | 'cobrado' | 'rechazado' | 'endosado';
  chequeReemplazoId?: string;
  gastoVinculadoId?: string;
}

export interface LiquidacionFabricaRegistro {
  id: string;
  empresaId: string;
  mes: string;
  litrosLiquidados: number;
  kmLiquidados: number;
  montoBrutoCentavos: Centavos;
  descuentoMermaCentavos: Centavos;
  archivoNombre?: string;
  conciliada: boolean;
}

export interface CobroFabricaRegistro {
  id: string;
  liquidacionId: string;
  empresaId: string;
  fecha: string;
  ordenPago: string;
  medio: 'transferencia' | 'echeq' | 'mixto';
  montoNetoCentavos: Centavos;
  retencionIibbCentavos: Centavos;
  retencionContribucionesCentavos: Centavos;
}

export interface VencimientoRegistro {
  id: string;
  entidadTipo: 'camion' | 'empleado' | 'empresa';
  camionId?: string;
  empleadoId?: string;
  tipoDocumento: string;
  fechaVencimiento: string;
  diasAviso: number;
}

export interface LiquidacionSueldoEstado {
  mes: string;
  empleadoId: string;
  overridesVariables?: {
    horasExtras50?: number;
    horasExtras100?: number;
    unidadesComida?: number;
    unidadesViatico?: number;
    kmItem423A?: number;
    kmItem423B?: number;
    kmItem424A?: number;
    kmItem424B?: number;
    domingosTrabajados?: number;
    francosNoGozados?: number;
    bonoAnualCentavos?: Centavos;
  };
  ajustes: AjustePagoReal[];
  estado: 'borrador' | 'cerrada' | 'pagada';
}

export interface AuditLogRegistro {
  id: string;
  ocurridoEn: string;
  actorNombre: string;
  actorRol: RolUsuario;
  tabla: string;
  registroId: string;
  accion: string;
  motivo: string;
  detalle?: string;
}

export interface CierreMensualRegistro {
  mes: string;
  estado: 'abierto' | 'cerrado';
  cerradoEn?: string;
  cerradoPor?: string;
  reabiertoEn?: string;
  motivoReapertura?: string;
}

export interface BackupExcelRegistro {
  id: string;
  fecha: string;
  nombreArchivo: string;
  hojas: number;
  registrosTotales: number;
  origen: 'manual' | 'cierre_mes' | 'automatico';
  alcance?: 'completo' | 'solo_empresa';
}

export interface DespachoOverride {
  fecha: string;
  recorridoId: string;
  camionId: string;
  empleadoId: string;
  motivo: string;
}

export interface ColaOfflineItem {
  id: string;
  tipo: string;
  descripcion: string;
  creadoEn: string;
}

export type { EscalaSalarialMensual };
