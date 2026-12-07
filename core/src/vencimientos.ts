export type SemaforoEstado = 'verde' | 'amarillo' | 'rojo';

export interface EvaluacionVencimiento {
  estado: SemaforoEstado;
  diasRestantes: number;
  debeAlertar: boolean;
  alertaCoincidente?: number;
}

export interface CubiertaInput {
  id: string;
  posicion: string; // E1_IZQ, E1_DER, E2_IZQ_EXT, ..., AUX_1, AUX_2
  marca: string;
  dot: string; // SSAA (4 dígitos, semana + año)
  profundidadMm: number;
  recapados: number;
  kmAcumulados: number;
}

export interface EvaluacionCubierta {
  id: string;
  posicion: string;
  semaforo: SemaforoEstado;
  semanaFabricacion: number | null;
  anioFabricacion: number | null;
  edadAnios: number | null;
  riesgoSeguridadDireccional: boolean;
  motivos: string[];
}

export interface EvaluacionService {
  estado: SemaforoEstado;
  kmRestantes: number;
  mensaje: string;
}

export function diasEntreFechasIso(fechaDesdeIso: string, fechaHastaIso: string): number {
  const d1 = new Date(`${fechaDesdeIso}T00:00:00Z`);
  const d2 = new Date(`${fechaHastaIso}T00:00:00Z`);
  return Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Semáforo oficial de vencimientos (S64 / RF64 / D10):
 * - rojo: vencido (< 0 días)
 * - amarillo: <= 7 días (configurable)
 * - verde: > 7 días
 * - alertas activas por defecto a los 15, 7 y 0 días (o ya vencido).
 */
export function evaluarSemaforoVencimiento(
  fechaVencimientoIso: string,
  fechaHoyIso: string,
  diasAmarillo = 7,
  alertasDias: readonly number[] = [15, 7, 0],
): EvaluacionVencimiento {
  const diasRestantes = diasEntreFechasIso(fechaHoyIso, fechaVencimientoIso);
  let estado: SemaforoEstado = 'verde';
  if (diasRestantes < 0) {
    estado = 'rojo';
  } else if (diasRestantes <= diasAmarillo) {
    estado = 'amarillo';
  }

  const maxAlerta = alertasDias.length > 0 ? Math.max(...alertasDias) : diasAmarillo;
  const alertaCoincidente = alertasDias.find((a) => a === diasRestantes);
  const debeAlertar = diasRestantes <= 0 || diasRestantes <= maxAlerta;

  return {
    estado,
    diasRestantes,
    debeAlertar,
    alertaCoincidente,
  };
}

export function decodificarDot(dot: string): { semana: number; anio: number } | null {
  const limpio = dot.replace(/\D/g, '');
  if (limpio.length !== 4) return null;
  const semana = Number(limpio.slice(0, 2));
  const anioCorto = Number(limpio.slice(2, 4));
  if (semana < 1 || semana > 53) return null;
  return {
    semana,
    anio: 2000 + anioCorto,
  };
}

export function esPosicionDireccional(posicion: string): boolean {
  return posicion === 'E1_IZQ' || posicion === 'E1_DER';
}

export function validarCambioPosicionCubierta(
  cubierta: Pick<CubiertaInput, 'recapados'>,
  posicionDestino: string,
): { permitido: boolean; motivo?: string } {
  if (cubierta.recapados > 0 && esPosicionDireccional(posicionDestino)) {
    return {
      permitido: false,
      motivo: 'Seguridad vial: no se permite montar una cubierta recapada en el eje direccional delantero.',
    };
  }
  return { permitido: true };
}

export function evaluarEstadoCubierta(
  cubierta: CubiertaInput,
  fechaHoyIso: string,
): EvaluacionCubierta {
  const motivos: string[] = [];
  let semaforo: SemaforoEstado = 'verde';

  const dotInfo = decodificarDot(cubierta.dot);
  const anioActual = Number(fechaHoyIso.slice(0, 4));
  const edadAnios = dotInfo ? Math.max(0, anioActual - dotInfo.anio) : null;

  const riesgoSeguridadDireccional =
    cubierta.recapados > 0 && esPosicionDireccional(cubierta.posicion);
  if (riesgoSeguridadDireccional) {
    semaforo = 'rojo';
    motivos.push('Cubierta recapada en eje direccional delantero.');
  }

  if (cubierta.profundidadMm < 3) {
    semaforo = 'rojo';
    motivos.push(`Dibujo crítico (${cubierta.profundidadMm} mm < 3 mm).`);
  } else if (cubierta.profundidadMm <= 4.5) {
    if (semaforo !== 'rojo') semaforo = 'amarillo';
    motivos.push(`Dibujo próximo a recambio (${cubierta.profundidadMm} mm).`);
  }

  if (edadAnios !== null && edadAnios >= 6) {
    semaforo = 'rojo';
    motivos.push(`DOT vencido por antigüedad (${edadAnios} años).`);
  } else if (edadAnios !== null && edadAnios === 5) {
    if (semaforo !== 'rojo') semaforo = 'amarillo';
    motivos.push('DOT con 5 años de antigüedad.');
  }

  return {
    id: cubierta.id,
    posicion: cubierta.posicion,
    semaforo,
    semanaFabricacion: dotInfo?.semana ?? null,
    anioFabricacion: dotInfo?.anio ?? null,
    edadAnios,
    riesgoSeguridadDireccional,
    motivos,
  };
}

export function evaluarServiceCamion(
  odometroActualKm: number,
  proximoServiceKm: number,
  umbralAmarilloKm = 1500,
): EvaluacionService {
  const kmRestantes = Math.round(proximoServiceKm - odometroActualKm);
  if (kmRestantes <= 0) {
    return {
      estado: 'rojo',
      kmRestantes,
      mensaje: `Service vencido por ${Math.abs(kmRestantes)} km.`,
    };
  }
  if (kmRestantes <= umbralAmarilloKm) {
    return {
      estado: 'amarillo',
      kmRestantes,
      mensaje: `Faltan ${kmRestantes} km para el próximo service.`,
    };
  }
  return {
    estado: 'verde',
    kmRestantes,
    mensaje: `${kmRestantes} km hasta el próximo service.`,
  };
}
