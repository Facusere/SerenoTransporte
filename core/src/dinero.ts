/**
 * Utilidades monetarias en centavos enteros.
 * Invariante: ningún cálculo financiero usa coma flotante para acumular importes.
 */

export type Centavos = number;

export function asegurarCentavos(valor: number, campo = 'monto'): Centavos {
  if (!Number.isFinite(valor)) {
    throw new RangeError(`El campo ${campo} debe ser un número finito.`);
  }
  return Math.round(valor);
}

export function pesosACentavos(pesos: number): Centavos {
  if (!Number.isFinite(pesos)) {
    throw new RangeError('El importe en pesos debe ser un número finito.');
  }
  return Math.round(pesos * 100);
}

export function centavosAPesos(centavos: Centavos): number {
  return asegurarCentavos(centavos) / 100;
}

export function sumarCentavos(valores: readonly Centavos[]): Centavos {
  let total = 0;
  for (const v of valores) {
    total += asegurarCentavos(v);
  }
  return total;
}

/**
 * Calcula un porcentaje sobre centavos redondeando al centavo más cercano.
 * Ej: aplicarPorcentajeCentavos(100_000, 11) => 11_000.
 */
export function aplicarPorcentajeCentavos(baseCentavos: Centavos, porcentaje: number): Centavos {
  if (!Number.isFinite(porcentaje)) {
    throw new RangeError('El porcentaje debe ser finito.');
  }
  return Math.round((asegurarCentavos(baseCentavos) * porcentaje) / 100);
}

/**
 * Aplica un incremento o ajuste porcentual (ej. paritaria +4.5%).
 */
export function ajustarPorPorcentaje(baseCentavos: Centavos, porcentajeVariacion: number): Centavos {
  const base = asegurarCentavos(baseCentavos);
  return Math.round(base * (1 + porcentajeVariacion / 100));
}

/**
 * Divide un monto entero en N cuotas cuya suma es exactamente `totalCentavos`.
 * El resto indivisible en centavos se asigna a la primera cuota.
 */
export function dividirEnCuotasExactas(totalCentavos: Centavos, cantidadCuotas: number): Centavos[] {
  const total = asegurarCentavos(totalCentavos, 'totalCentavos');
  if (!Number.isInteger(cantidadCuotas) || cantidadCuotas <= 0) {
    throw new RangeError('La cantidad de cuotas debe ser un entero positivo.');
  }
  const signo = total < 0 ? -1 : 1;
  const absTotal = Math.abs(total);
  const cuotaBase = Math.floor(absTotal / cantidadCuotas);
  const resto = absTotal - cuotaBase * cantidadCuotas;

  const resultado: Centavos[] = [];
  for (let i = 0; i < cantidadCuotas; i++) {
    const monto = cuotaBase + (i === 0 ? resto : 0);
    resultado.push(monto * signo);
  }
  return resultado;
}

export function formatearMonedaARS(centavos: Centavos): string {
  const pesos = centavosAPesos(centavos);
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(pesos);
}
