import { asegurarCentavos, type Centavos } from './dinero.ts';

export interface ViajeMargenInput {
  viajeId: string;
  empresaId: string;
  litrosCargados: number;
  litrosDescargados: number;
}

export interface ResultadoMargenViaje {
  litrosCargados: number;
  litrosDescargados: number;
  diferenciaLitros: number; // positivo = merma (faltante)
  porcentajeDiferencia: number;
  superaMargenPreventivo: boolean;
}

export type ModoCalculoMargen = 'total' | 'exceso';

export interface ResultadoMargenMensualEmpresa {
  empresaId: string;
  litrosCargadosTotal: number;
  litrosDescargadosTotal: number;
  diferenciaTotalLitros: number;
  margenPermitidoLitros: number;
  porcentajeDiferencia: number;
  superaMargen: boolean;
  modo: ModoCalculoMargen;
  litrosDescontables: number;
  valorLecheCentavos: Centavos;
  descuentoEsperadoCentavos: Centavos;
}

/**
 * Alerta preventiva por viaje al momento de descargar en fábrica (solo informativa).
 */
export function evaluarMargenViajePreventivo(
  litrosCargados: number,
  litrosDescargados: number,
  margenPermitidoPct = 0.2,
): ResultadoMargenViaje {
  const cargados = Math.max(0, Math.round(litrosCargados));
  const descargados = Math.max(0, Math.round(litrosDescargados));
  const diferenciaLitros = cargados - descargados;
  const porcentajeDiferencia =
    cargados > 0 ? Math.round((diferenciaLitros / cargados) * 10000) / 100 : 0;

  return {
    litrosCargados: cargados,
    litrosDescargados: descargados,
    diferenciaLitros,
    porcentajeDiferencia,
    superaMargenPreventivo: porcentajeDiferencia > margenPermitidoPct,
  };
}

/**
 * Control oficial mensual por empresa (RF56 / D1).
 * Evalúa sobre el total de litros del mes; si supera el 0,2 % descuenta a valor leche actual.
 */
export function calcularMargenMensualEmpresa(params: {
  empresaId: string;
  viajes: readonly ViajeMargenInput[];
  margenPermitidoPct?: number; // default 0.2
  valorLecheCentavos: Centavos; // por litro
  modo?: ModoCalculoMargen; // default 'total' (supuesto D1)
}): ResultadoMargenMensualEmpresa {
  const margenPermitidoPct = params.margenPermitidoPct ?? 0.2;
  const modo = params.modo ?? 'total';
  const valorLeche = asegurarCentavos(params.valorLecheCentavos, 'valorLecheCentavos');

  let cargadosTotal = 0;
  let descargadosTotal = 0;

  for (const v of params.viajes) {
    if (v.empresaId !== params.empresaId) continue;
    cargadosTotal += Math.max(0, Math.round(v.litrosCargados));
    descargadosTotal += Math.max(0, Math.round(v.litrosDescargados));
  }

  const diferenciaTotalLitros = cargadosTotal - descargadosTotal;
  const margenPermitidoLitros = Math.round((cargadosTotal * margenPermitidoPct) / 100);
  const porcentajeDiferencia =
    cargadosTotal > 0 ? Math.round((diferenciaTotalLitros / cargadosTotal) * 10000) / 100 : 0;
  const superaMargen = diferenciaTotalLitros > 0 && porcentajeDiferencia > margenPermitidoPct;

  let litrosDescontables = 0;
  if (superaMargen) {
    litrosDescontables =
      modo === 'exceso'
        ? Math.max(0, diferenciaTotalLitros - margenPermitidoLitros)
        : diferenciaTotalLitros;
  }

  const descuentoEsperadoCentavos = litrosDescontables * valorLeche;

  return {
    empresaId: params.empresaId,
    litrosCargadosTotal: cargadosTotal,
    litrosDescargadosTotal: descargadosTotal,
    diferenciaTotalLitros,
    margenPermitidoLitros,
    porcentajeDiferencia,
    superaMargen,
    modo,
    litrosDescontables,
    valorLecheCentavos: valorLeche,
    descuentoEsperadoCentavos,
  };
}
