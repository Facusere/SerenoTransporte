import {
  aplicarPorcentajeCentavos,
  sumarCentavos,
  type Centavos,
} from './dinero.ts';

export interface ParametrosRetencionesLct {
  totalRemunerativoCentavos: Centavos;
  totalNoRemunerativoCentavos: Centavos;
  netoTeoricoCentavos: Centavos;
  adelantosMesCentavos: Centavos;
  cuotasMutualesMesCentavos: Centavos;
  topeAdelantoPct?: number;
}

export interface EvaluacionRetencionesLct {
  brutoTotalCentavos: Centavos;
  netoTeoricoCentavos: Centavos;
  totalRetencionesInternasCentavos: Centavos;
  topeReferencia20BrutoCentavos: Centavos;
  topeAdelanto30NetoCentavos: Centavos;
  porcentajeSobreNeto: number;
  superaReferencia20Bruto: boolean;
  superaTope30Neto: boolean;
  requiereRevisionContable: boolean;
  mensajeLegal: string | null;
}

export interface AlertaJornadaHoraria {
  duracionMinutos: number;
  horasRedondeadas: number;
  alerta: boolean;
  motivo: string | null;
}

function exigirCentavosEnteros(valor: number, campo: string): Centavos {
  if (!Number.isInteger(valor)) {
    throw new RangeError(`El campo ${campo} debe ser un entero en centavos (sin decimales).`);
  }
  return valor;
}

function parsearHoraAMinutos(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Evalúa adelantos y cuotas de mutuales frente a los topes orientativos de retención
 * (Arts. 130–133 LCT: 20 % referencia sobre remuneración bruta y tope interno sobre neto).
 */
export function evaluarTopeRetencionesLct(
  params: ParametrosRetencionesLct,
): EvaluacionRetencionesLct {
  const rem = exigirCentavosEnteros(params.totalRemunerativoCentavos, 'totalRemunerativoCentavos');
  const noRem = exigirCentavosEnteros(
    params.totalNoRemunerativoCentavos,
    'totalNoRemunerativoCentavos',
  );
  const neto = exigirCentavosEnteros(params.netoTeoricoCentavos, 'netoTeoricoCentavos');
  const adelantos = exigirCentavosEnteros(params.adelantosMesCentavos, 'adelantosMesCentavos');
  const mutuales = exigirCentavosEnteros(
    params.cuotasMutualesMesCentavos,
    'cuotasMutualesMesCentavos',
  );
  const topePct = params.topeAdelantoPct ?? 30;
  if (!Number.isFinite(topePct) || topePct < 0) {
    throw new RangeError('El tope porcentual debe ser un número finito no negativo.');
  }

  const brutoTotalCentavos = sumarCentavos([rem, noRem]);
  const totalRetencionesInternasCentavos = sumarCentavos([adelantos, mutuales]);
  const topeReferencia20BrutoCentavos = aplicarPorcentajeCentavos(Math.max(0, brutoTotalCentavos), 20);
  const topeAdelanto30NetoCentavos = aplicarPorcentajeCentavos(Math.max(0, neto), topePct);

  const porcentajeSobreNeto =
    neto > 0 ? Math.round((totalRetencionesInternasCentavos * 1000) / neto) / 10 : 0;

  const superaReferencia20Bruto = totalRetencionesInternasCentavos > topeReferencia20BrutoCentavos;
  const superaTope30Neto = totalRetencionesInternasCentavos > topeAdelanto30NetoCentavos;
  const requiereRevisionContable =
    totalRetencionesInternasCentavos > 0 && (superaReferencia20Bruto || superaTope30Neto);

  let mensajeLegal: string | null = null;
  if (requiereRevisionContable) {
    const detallePartes: string[] = [];
    if (superaReferencia20Bruto) {
      detallePartes.push('20 % de referencia sobre bruto (Art. 133 LCT)');
    }
    if (superaTope30Neto) {
      detallePartes.push(`tope interno del ${topePct} % sobre neto teórico`);
    }
    mensajeLegal = `Atención Arts. 130–133 LCT: los descuentos por adelantos y mutuales (${porcentajeSobreNeto}% del neto teórico) superan el ${detallePartes.join(' y el ')}. Verificá con Contaduría y conservá autorización escrita firmada por el chofer.`;
  }

  return {
    brutoTotalCentavos,
    netoTeoricoCentavos: neto,
    totalRetencionesInternasCentavos,
    topeReferencia20BrutoCentavos,
    topeAdelanto30NetoCentavos,
    porcentajeSobreNeto,
    superaReferencia20Bruto,
    superaTope30Neto,
    requiereRevisionContable,
    mensajeLegal,
  };
}

/**
 * Control preventivo de trazabilidad horaria al cerrar parte (S35):
 * advierte si la duración declarada supera las 12 horas o es inferior a 30 minutos.
 */
export function evaluarAlertaJornadaExtendida(
  horaInicio: string,
  horaFin: string,
): AlertaJornadaHoraria {
  const ini = parsearHoraAMinutos(horaInicio);
  const fin = parsearHoraAMinutos(horaFin);
  if (ini === null || fin === null) {
    return { duracionMinutos: 0, horasRedondeadas: 0, alerta: false, motivo: null };
  }

  const duracionMinutos = fin >= ini ? fin - ini : fin + 1440 - ini;
  const horasRedondeadas = Math.round((duracionMinutos / 60) * 10) / 10;

  if (duracionMinutos > 720) {
    return {
      duracionMinutos,
      horasRedondeadas,
      alerta: true,
      motivo: `La jornada declarada (${horasRedondeadas} hs) supera las 12 horas. Confirmá la hora de llegada/fin por trazabilidad horaria (ej. si quedó el parte abierto de antes).`,
    };
  }

  if (duracionMinutos < 30) {
    return {
      duracionMinutos,
      horasRedondeadas,
      alerta: true,
      motivo: `La jornada declarada dura solo ${duracionMinutos} min. Revisá la hora de inicio y fin antes de enviar el parte.`,
    };
  }

  return { duracionMinutos, horasRedondeadas, alerta: false, motivo: null };
}
