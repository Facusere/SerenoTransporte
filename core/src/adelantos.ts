import {
  aplicarPorcentajeCentavos,
  asegurarCentavos,
  dividirEnCuotasExactas,
  sumarCentavos,
  type Centavos,
} from './dinero.ts';

export interface ValidacionAdelantoResult {
  aprobadoPorTope: boolean;
  topeMaximoCentavos: Centavos;
  acumuladoMesCentavos: Centavos;
  disponibleRestanteCentavos: Centavos;
  motivo?: string;
}

export interface CuotaPlan {
  numeroCuota: number;
  mesDescuento: string; // YYYY-MM
  montoCentavos: Centavos;
}

export interface PrestamoMutualInput {
  id: string;
  empleadoId: string;
  mutual: string;
  montoTotalCentavos: Centavos;
  cuotaMensualCentavos: Centavos;
  cantidadCuotas: number;
  cuotasPagadas: number;
}

export interface EstadoPrestamoMutual {
  id: string;
  mutual: string;
  cuotasTotales: number;
  cuotasPagadas: number;
  cuotasRestantes: number;
  saldoRestanteCentavos: Centavos;
  proximaCuotaCentavos: Centavos;
  etiquetaProgreso: string;
}

export function sumarMesesIso(mesIso: string, desplazamiento: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(mesIso);
  if (!match) {
    throw new RangeError(`Formato de mes inválido: ${mesIso}. Se espera YYYY-MM.`);
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1 + desplazamiento;
  const date = new Date(Date.UTC(year, monthIndex, 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Valida adelantos contra el tope configurable (30 % del sueldo neto teórico, D4).
 */
export function validarAdelantoConTope(params: {
  montoSolicitadoCentavos: Centavos;
  adelantosPreviosMesCentavos: Centavos;
  netoTeoricoCentavos: Centavos;
  topePct?: number; // default 30
}): ValidacionAdelantoResult {
  const solicitado = asegurarCentavos(params.montoSolicitadoCentavos, 'montoSolicitadoCentavos');
  const previos = asegurarCentavos(params.adelantosPreviosMesCentavos, 'adelantosPreviosMesCentavos');
  const neto = asegurarCentavos(params.netoTeoricoCentavos, 'netoTeoricoCentavos');
  const topePct = params.topePct ?? 30;

  if (solicitado <= 0) {
    return {
      aprobadoPorTope: false,
      topeMaximoCentavos: aplicarPorcentajeCentavos(Math.max(0, neto), topePct),
      acumuladoMesCentavos: previos,
      disponibleRestanteCentavos: 0,
      motivo: 'El adelanto debe ser mayor a cero.',
    };
  }

  const topeMaximoCentavos = aplicarPorcentajeCentavos(Math.max(0, neto), topePct);
  const acumuladoMesCentavos = previos + solicitado;
  const disponibleRestanteCentavos = Math.max(0, topeMaximoCentavos - previos);
  const aprobadoPorTope = acumuladoMesCentavos <= topeMaximoCentavos;

  return {
    aprobadoPorTope,
    topeMaximoCentavos,
    acumuladoMesCentavos,
    disponibleRestanteCentavos: aprobadoPorTope
      ? Math.max(0, topeMaximoCentavos - acumuladoMesCentavos)
      : disponibleRestanteCentavos,
    motivo: aprobadoPorTope
      ? undefined
      : `Supera el tope del ${topePct}% del neto teórico (${topeMaximoCentavos} centavos).`,
  };
}

/**
 * Genera el cronograma de cuotas exactas en centavos (sin pérdida por redondeo).
 */
export function generarPlanCuotas(
  montoTotalCentavos: Centavos,
  cantidadCuotas: number,
  mesInicio: string,
): CuotaPlan[] {
  const montos = dividirEnCuotasExactas(montoTotalCentavos, cantidadCuotas);
  return montos.map((montoCentavos, idx) => ({
    numeroCuota: idx + 1,
    mesDescuento: sumarMesesIso(mesInicio, idx),
    montoCentavos,
  }));
}

export function calcularEstadoPrestamoMutual(prestamo: PrestamoMutualInput): EstadoPrestamoMutual {
  const cuotasTotales = Math.max(1, prestamo.cantidadCuotas);
  const cuotasPagadas = Math.min(cuotasTotales, Math.max(0, prestamo.cuotasPagadas));
  const cuotasRestantes = Math.max(0, cuotasTotales - cuotasPagadas);
  const cuotaCentavos = asegurarCentavos(prestamo.cuotaMensualCentavos);
  const montoTotal = asegurarCentavos(prestamo.montoTotalCentavos);
  const pagadoEstimado = cuotasPagadas * cuotaCentavos;
  const saldoRestanteCentavos =
    cuotasRestantes === 0 ? 0 : Math.max(0, montoTotal - pagadoEstimado);
  const proximaCuotaCentavos =
    cuotasRestantes === 0 ? 0 : Math.min(cuotaCentavos, saldoRestanteCentavos);

  return {
    id: prestamo.id,
    mutual: prestamo.mutual,
    cuotasTotales,
    cuotasPagadas,
    cuotasRestantes,
    saldoRestanteCentavos,
    proximaCuotaCentavos,
    etiquetaProgreso:
      cuotasRestantes === 0
        ? `Cancelado (${cuotasTotales}/${cuotasTotales})`
        : `Cuota ${cuotasPagadas + 1} de ${cuotasTotales}`,
  };
}

export function sumarCuotasActivasMes(prestamos: readonly PrestamoMutualInput[]): Centavos {
  return sumarCentavos(
    prestamos.map((p) => calcularEstadoPrestamoMutual(p).proximaCuotaCentavos),
  );
}
