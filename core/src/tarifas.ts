import { ajustarPorPorcentaje, asegurarCentavos, type Centavos } from './dinero.ts';

export type EsquemaTarifa = 'por_recorrido' | 'km_mas_litros';

export interface TarifaEmpresa {
  id: string;
  empresaId: string;
  esquema: EsquemaTarifa;
  recorridoId?: string | null;
  vigenteDesde: string; // YYYY-MM-DD
  valorPorRecorridoCentavos: Centavos;
  valorPorKmCentavos: Centavos;
  valorPorLitroCentavos: Centavos;
}

export interface ViajeFacturable {
  viajeId: string;
  empresaId: string;
  recorridoId: string;
  litrosCargados: number; // H4 / S08: se factura sobre litros cargados
  kmRecorridos: number;
}

export interface LiquidacionFabricaResumen {
  empresaId: string;
  totalFacturadoFabricaCentavos: Centavos;
  totalLitrosFabrica: number;
  totalKmFabrica: number;
}

export interface DeteccionCambioTarifa {
  cambioDetectado: boolean;
  estimadoPropioCentavos: Centavos;
  facturadoFabricaCentavos: Centavos;
  variacionPorcentual: number;
  tarifaSugerida?: TarifaEmpresa;
}

export function seleccionarTarifaVigente(
  tarifas: readonly TarifaEmpresa[],
  empresaId: string,
  recorridoId: string,
  fechaIso: string,
): TarifaEmpresa | undefined {
  const candidatas = tarifas
    .filter(
      (t) =>
        t.empresaId === empresaId &&
        t.vigenteDesde <= fechaIso &&
        (!t.recorridoId || t.recorridoId === recorridoId),
    )
    .sort((a, b) => {
      // Prioriza tarifa específica del recorrido y luego fecha más reciente
      const espA = a.recorridoId === recorridoId ? 1 : 0;
      const espB = b.recorridoId === recorridoId ? 1 : 0;
      if (espA !== espB) return espB - espA;
      return b.vigenteDesde.localeCompare(a.vigenteDesde);
    });

  return candidatas[0];
}

/**
 * Calcula el ingreso de un viaje según el esquema de la empresa.
 * Regla H4 / S08: siempre sobre litros cargados en tambo.
 */
export function calcularIngresoViaje(viaje: ViajeFacturable, tarifa: TarifaEmpresa): Centavos {
  if (tarifa.esquema === 'por_recorrido') {
    return asegurarCentavos(tarifa.valorPorRecorridoCentavos);
  }
  const ingresoKm = Math.round(
    Math.max(0, viaje.kmRecorridos) * asegurarCentavos(tarifa.valorPorKmCentavos),
  );
  const ingresoLitros = Math.round(
    Math.max(0, viaje.litrosCargados) * asegurarCentavos(tarifa.valorPorLitroCentavos),
  );
  return ingresoKm + ingresoLitros;
}

/**
 * M8: Clona una tarifa aplicando un % de incremento (paritaria / combustible).
 */
export function clonarTarifaConPorcentaje(
  tarifaOrigen: TarifaEmpresa,
  nuevaFechaVigencia: string,
  porcentajeAumento: number,
  nuevoId = `${tarifaOrigen.id}-${nuevaFechaVigencia}`,
): TarifaEmpresa {
  return {
    ...tarifaOrigen,
    id: nuevoId,
    vigenteDesde: nuevaFechaVigencia,
    valorPorRecorridoCentavos: ajustarPorPorcentaje(
      tarifaOrigen.valorPorRecorridoCentavos,
      porcentajeAumento,
    ),
    valorPorKmCentavos: ajustarPorPorcentaje(tarifaOrigen.valorPorKmCentavos, porcentajeAumento),
    valorPorLitroCentavos: ajustarPorPorcentaje(
      tarifaOrigen.valorPorLitroCentavos,
      porcentajeAumento,
    ),
  };
}

/**
 * M8: Detecta automáticamente si la fábrica actualizó su tarifa (ej. Molfino/La Paulina)
 * comparando el monto liquidado por la planta contra los viajes propios a tarifa actual.
 */
export function detectarCambioTarifaEnLiquidacion(params: {
  liquidacionFabrica: LiquidacionFabricaResumen;
  viajesPropios: readonly ViajeFacturable[];
  tarifaActual: TarifaEmpresa;
  fechaNuevaVigencia: string;
}): DeteccionCambioTarifa {
  const { liquidacionFabrica, viajesPropios, tarifaActual, fechaNuevaVigencia } = params;
  const propiosEmpresa = viajesPropios.filter((v) => v.empresaId === liquidacionFabrica.empresaId);

  let estimadoPropioCentavos = 0;
  for (const v of propiosEmpresa) {
    estimadoPropioCentavos += calcularIngresoViaje(v, tarifaActual);
  }

  const facturado = asegurarCentavos(liquidacionFabrica.totalFacturadoFabricaCentavos);
  if (estimadoPropioCentavos <= 0 || facturado <= 0) {
    return {
      cambioDetectado: false,
      estimadoPropioCentavos,
      facturadoFabricaCentavos: facturado,
      variacionPorcentual: 0,
    };
  }

  const variacionPorcentual =
    Math.round(((facturado - estimadoPropioCentavos) / estimadoPropioCentavos) * 10000) / 100;
  const cambioDetectado = Math.abs(variacionPorcentual) >= 1.5;

  return {
    cambioDetectado,
    estimadoPropioCentavos,
    facturadoFabricaCentavos: facturado,
    variacionPorcentual,
    tarifaSugerida: cambioDetectado
      ? clonarTarifaConPorcentaje(tarifaActual, fechaNuevaVigencia, variacionPorcentual)
      : undefined,
  };
}
