import {
  ajustarPorPorcentaje,
  aplicarPorcentajeCentavos,
  asegurarCentavos,
  sumarCentavos,
  type Centavos,
} from './dinero.ts';

export type CategoriaChofer = 'corta' | 'larga';
export type TipoConceptoRecibo = 'remunerativo' | 'no_remunerativo' | 'descuento';

export interface EscalaSalarialMensual {
  mes: string; // YYYY-MM
  basicoCortaCentavos: Centavos;
  basicoLargaCentavos: Centavos;
  divisorHoras: number; // default 192
  recargoExtra50: number; // default 1.5
  recargoExtra100: number; // default 2.0
  tarifaKm423RemunerativoCentavos: Centavos;
  tarifaKm424NoRemunerativoCentavos: Centavos;
  valorComidaUnidadCentavos: Centavos; // 4.1.12
  valorViaticoUnidadCentavos: Centavos; // 4.1.13
  valorDomingoCentavos: Centavos; // escala sindicato
  valorFrancoNoGozadoCentavos: Centavos; // escala sindicato
  domingosYFrancosRemunerativos?: boolean;
  pctJubilacion: number; // 11
  pctLey19032: number; // 3
  pctObraSocial: number; // 3
  pctCuotaSindical: number; // 3
  pctSeguroSepelio: number; // 1.5
  cuotaAfiliacionFijaCentavos: Centavos;
  bonoAnualReferenciaCentavos?: Centavos;
}

export interface EmpleadoLiquidacionInput {
  id: string;
  nombre: string;
  cuil?: string;
  categoria: CategoriaChofer;
  antiguedadPct: number; // ej. 8 para 8%
  adheridoAfiliacion?: boolean; // default true
}

export interface VariablesLiquidacion {
  diasDelMes?: number; // 30 o 31 informativo
  horasExtras50?: number;
  horasExtras100?: number;
  unidadesComida?: number;
  unidadesViatico?: number;
  kmItem423A?: number; // 014104
  kmItem423B?: number; // 014106
  kmItem424A?: number; // 014103
  kmItem424B?: number; // 014105
  domingosTrabajados?: number;
  francosNoGozados?: number;
  bonoAnualCentavos?: Centavos;
}

export interface ConceptoRecibo {
  codigo: string;
  concepto: string;
  unidades: number | null;
  tipo: TipoConceptoRecibo;
  importeCentavos: Centavos;
}

export interface ReciboTeorico {
  mes: string;
  empleadoId: string;
  empleadoNombre: string;
  categoria: CategoriaChofer;
  conceptos: ConceptoRecibo[];
  totalRemunerativoCentavos: Centavos;
  totalNoRemunerativoCentavos: Centavos;
  totalBrutoCentavos: Centavos;
  totalDescuentosCentavos: Centavos;
  netoTeoricoCentavos: Centavos;
}

export type TipoAjustePago = 'aguinaldo_adicional' | 'adelanto' | 'cuota_mutual' | 'otro';

export interface AjustePagoReal {
  id?: string;
  tipo: TipoAjustePago;
  concepto: string;
  montoCentavos: Centavos; // positivo suma al bolsillo, negativo descuenta
  nota?: string;
}

export interface LiquidacionCompleta {
  reciboTeorico: ReciboTeorico;
  ajustes: AjustePagoReal[];
  totalAjustesCentavos: Centavos;
  pagoRealCentavos: Centavos;
}

export interface LineaHolistor {
  empleadoId: string;
  empleadoNombre: string;
  cuil: string;
  codigo: string;
  concepto: string;
  unidades: string;
  remunerativoCentavos: Centavos;
  noRemunerativoCentavos: Centavos;
  descuentoCentavos: Centavos;
}

export interface ParteParaVariables {
  id: string;
  fecha: string; // YYYY-MM-DD
  horaInicio: string; // HH:mm
  horaFin: string; // HH:mm
  esDomingo?: boolean;
  esFeriado?: boolean;
  kmRecorridos?: number;
  estado: 'borrador' | 'enviado' | 'devuelto' | 'aprobado' | 'bloqueado';
}

export interface AusenciaParaVariables {
  fecha: string; // YYYY-MM-DD
  tipo: 'franco' | 'vacaciones' | 'enfermedad' | 'otro';
  aprobada: boolean;
}

export interface VariablesAutocalculadas extends VariablesLiquidacion {
  francosGozados: number;
  francosConvenioMensual: number;
  trazabilidadPorDia: Array<{
    fecha: string;
    parteId: string;
    horasTotales: number;
    horasNormales: number;
    extras50: number;
    extras100: number;
    km: number;
    esDomingoOFeriado: boolean;
  }>;
}

function parsearHoraMinutos(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

function esSabado(fechaIso: string): boolean {
  const d = new Date(`${fechaIso}T12:00:00Z`);
  return d.getUTCDay() === 6;
}

function esDomingoIso(fechaIso: string): boolean {
  const d = new Date(`${fechaIso}T12:00:00Z`);
  return d.getUTCDay() === 0;
}

function redondearDosDecimales(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * M5: Deduce automáticamente variables de sueldo a partir de los partes diarios y francos del mes.
 * Resuelve D6 (mapeo km 4.2.3 / 4.2.4), D13 (extras 50% vs 100%) y D14 (comida/viático por jornada).
 * Cualquier campo puede luego ajustarse manualmente antes de liquidar.
 */
export function calcularVariablesDesdePartes(params: {
  categoria: CategoriaChofer;
  partesMes: readonly ParteParaVariables[];
  ausenciasMes: readonly AusenciaParaVariables[];
  feriados?: readonly string[];
  jornadaNormalHoras?: number; // default 8
  francosConvenioMensual?: number; // default 6
  proporcionKmRemunerativo?: number; // default 0.5 (50% 4.2.3, 50% 4.2.4)
  incluirBorradoresOEnviados?: boolean;
}): VariablesAutocalculadas {
  const jornadaNormalHoras = params.jornadaNormalHoras ?? 8;
  const francosConvenioMensual = params.francosConvenioMensual ?? 6;
  const proporcionKmRem = params.proporcionKmRemunerativo ?? 0.5;
  const feriadosSet = new Set(params.feriados ?? []);
  const estadosValidos = params.incluirBorradoresOEnviados
    ? new Set(['borrador', 'enviado', 'devuelto', 'aprobado', 'bloqueado'])
    : new Set(['aprobado', 'bloqueado']);

  let horasExtras50 = 0;
  let horasExtras100 = 0;
  let unidadesComida = 0;
  let unidadesViatico = 0;
  let domingosTrabajados = 0;
  let kmTotales = 0;
  const fechasUnicasTrabajadas = new Set<string>();
  const trazabilidadPorDia: VariablesAutocalculadas['trazabilidadPorDia'] = [];

  for (const parte of params.partesMes) {
    if (!estadosValidos.has(parte.estado)) continue;

    const minInicio = parsearHoraMinutos(parte.horaInicio);
    let minFin = parsearHoraMinutos(parte.horaFin);
    if (minFin < minInicio) {
      // Turno que cruza medianoche (ej. arranque 03:00 o llegada madrugada)
      minFin += 24 * 60;
    }
    const horasTotales = redondearDosDecimales(Math.max(0, (minFin - minInicio) / 60));
    const domingo = parte.esDomingo ?? esDomingoIso(parte.fecha);
    const feriado = parte.esFeriado ?? feriadosSet.has(parte.fecha);
    const sabado = esSabado(parte.fecha);
    const esDomingoOFeriado = domingo || feriado;

    let diaExtras50 = 0;
    let diaExtras100 = 0;
    let horasNormales = horasTotales;

    if (params.categoria === 'corta') {
      if (esDomingoOFeriado) {
        diaExtras100 = horasTotales;
        horasNormales = 0;
      } else if (horasTotales > jornadaNormalHoras) {
        const exceso = horasTotales - jornadaNormalHoras;
        horasNormales = jornadaNormalHoras;
        if (sabado && minFin > 13 * 60) {
          const minDesde13 = Math.min(minFin - 13 * 60, Math.round(exceso * 60));
          diaExtras100 = redondearDosDecimales(Math.max(0, minDesde13 / 60));
          diaExtras50 = redondearDosDecimales(Math.max(0, exceso - diaExtras100));
        } else {
          diaExtras50 = redondearDosDecimales(exceso);
        }
      }
      horasExtras50 = redondearDosDecimales(horasExtras50 + diaExtras50);
      horasExtras100 = redondearDosDecimales(horasExtras100 + diaExtras100);
    }

    if (!fechasUnicasTrabajadas.has(parte.fecha)) {
      fechasUnicasTrabajadas.add(parte.fecha);
      if (params.categoria === 'corta') {
        unidadesComida += 1;
        unidadesViatico += 1;
      }
      if (domingo) {
        domingosTrabajados += 1;
      }
    }

    const kmParte = Math.max(0, Math.round(parte.kmRecorridos ?? 0));
    kmTotales += kmParte;

    trazabilidadPorDia.push({
      fecha: parte.fecha,
      parteId: parte.id,
      horasTotales,
      horasNormales: redondearDosDecimales(horasNormales),
      extras50: diaExtras50,
      extras100: diaExtras100,
      km: kmParte,
      esDomingoOFeriado,
    });
  }

  const francosGozados = new Set(
    params.ausenciasMes
      .filter((a) => a.aprobada && a.tipo === 'franco')
      .map((a) => a.fecha),
  ).size;
  const francosNoGozados = Math.max(0, francosConvenioMensual - francosGozados);

  let kmItem423A = 0;
  let kmItem423B = 0;
  let kmItem424A = 0;
  let kmItem424B = 0;
  if (params.categoria === 'larga' && kmTotales > 0) {
    const remTotal = Math.round(kmTotales * proporcionKmRem);
    const noRemTotal = kmTotales - remTotal;
    kmItem423A = Math.ceil(remTotal / 2);
    kmItem423B = remTotal - kmItem423A;
    kmItem424A = Math.ceil(noRemTotal / 2);
    kmItem424B = noRemTotal - kmItem424A;
  }

  return {
    horasExtras50,
    horasExtras100,
    unidadesComida,
    unidadesViatico,
    kmItem423A,
    kmItem423B,
    kmItem424A,
    kmItem424B,
    domingosTrabajados,
    francosGozados,
    francosConvenioMensual,
    francosNoGozados,
    trazabilidadPorDia,
  };
}

/**
 * Calcula el recibo teórico mensual según docs/14-calculo-de-sueldos.md.
 * Cada concepto se redondea al centavo entero antes de sumar.
 */
export function calcularReciboTeorico(
  escala: EscalaSalarialMensual,
  empleado: EmpleadoLiquidacionInput,
  variables: VariablesLiquidacion,
): ReciboTeorico {
  const conceptos: ConceptoRecibo[] = [];
  const sueldoBasico =
    empleado.categoria === 'corta'
      ? asegurarCentavos(escala.basicoCortaCentavos, 'basicoCortaCentavos')
      : asegurarCentavos(escala.basicoLargaCentavos, 'basicoLargaCentavos');

  conceptos.push({
    codigo: '001000',
    concepto: 'Sueldo mensual',
    unidades: variables.diasDelMes ?? 30,
    tipo: 'remunerativo',
    importeCentavos: sueldoBasico,
  });

  let baseAntiguedad = sueldoBasico;

  if (empleado.categoria === 'corta') {
    const valorHora = sueldoBasico / (escala.divisorHoras || 192);
    const h50 = variables.horasExtras50 ?? 0;
    const h100 = variables.horasExtras100 ?? 0;

    if (h50 > 0) {
      const imp50 = Math.round(valorHora * (escala.recargoExtra50 || 1.5) * h50);
      baseAntiguedad += imp50;
      conceptos.push({
        codigo: '002000',
        concepto: 'Horas extras 50 %',
        unidades: h50,
        tipo: 'remunerativo',
        importeCentavos: imp50,
      });
    }

    if (h100 > 0) {
      const imp100 = Math.round(valorHora * (escala.recargoExtra100 || 2) * h100);
      baseAntiguedad += imp100;
      conceptos.push({
        codigo: '002100',
        concepto: 'Horas extras 100 %',
        unidades: h100,
        tipo: 'remunerativo',
        importeCentavos: imp100,
      });
    }
  } else {
    const km423A = variables.kmItem423A ?? 0;
    const km423B = variables.kmItem423B ?? 0;
    if (km423A > 0) {
      const imp = Math.round(km423A * escala.tarifaKm423RemunerativoCentavos);
      baseAntiguedad += imp;
      conceptos.push({
        codigo: '014104',
        concepto: 'Km ítem 4.2.3 (A)',
        unidades: km423A,
        tipo: 'remunerativo',
        importeCentavos: imp,
      });
    }
    if (km423B > 0) {
      const imp = Math.round(km423B * escala.tarifaKm423RemunerativoCentavos);
      baseAntiguedad += imp;
      conceptos.push({
        codigo: '014106',
        concepto: 'Km ítem 4.2.3 (B)',
        unidades: km423B,
        tipo: 'remunerativo',
        importeCentavos: imp,
      });
    }
  }

  if (empleado.antiguedadPct > 0) {
    const impAntiguedad = aplicarPorcentajeCentavos(baseAntiguedad, empleado.antiguedadPct);
    conceptos.push({
      codigo: '018801',
      concepto: `Antigüedad (6.1.5 · ${empleado.antiguedadPct}%)`,
      unidades: empleado.antiguedadPct,
      tipo: 'remunerativo',
      importeCentavos: impAntiguedad,
    });
  }

  // Conceptos no remunerativos
  if (empleado.categoria === 'corta') {
    const comidas = variables.unidadesComida ?? 0;
    const viaticos = variables.unidadesViatico ?? 0;
    if (comidas > 0) {
      conceptos.push({
        codigo: '014400',
        concepto: 'Comida (4.1.12)',
        unidades: comidas,
        tipo: 'no_remunerativo',
        importeCentavos: Math.round(comidas * escala.valorComidaUnidadCentavos),
      });
    }
    if (viaticos > 0) {
      conceptos.push({
        codigo: '015000',
        concepto: 'Viático especial (4.1.13)',
        unidades: viaticos,
        tipo: 'no_remunerativo',
        importeCentavos: Math.round(viaticos * escala.valorViaticoUnidadCentavos),
      });
    }
  } else {
    const km424A = variables.kmItem424A ?? 0;
    const km424B = variables.kmItem424B ?? 0;
    if (km424A > 0) {
      conceptos.push({
        codigo: '014103',
        concepto: 'Km ítem 4.2.4 (A)',
        unidades: km424A,
        tipo: 'no_remunerativo',
        importeCentavos: Math.round(km424A * escala.tarifaKm424NoRemunerativoCentavos),
      });
    }
    if (km424B > 0) {
      conceptos.push({
        codigo: '014105',
        concepto: 'Km ítem 4.2.4 (B)',
        unidades: km424B,
        tipo: 'no_remunerativo',
        importeCentavos: Math.round(km424B * escala.tarifaKm424NoRemunerativoCentavos),
      });
    }
  }

  const domingos = variables.domingosTrabajados ?? 0;
  const francosNoGozados = variables.francosNoGozados ?? 0;
  const tipoExtraSindical: TipoConceptoRecibo = escala.domingosYFrancosRemunerativos
    ? 'remunerativo'
    : 'no_remunerativo';

  if (domingos > 0) {
    conceptos.push({
      codigo: '019001',
      concepto: 'Domingos trabajados (escala sindicato)',
      unidades: domingos,
      tipo: tipoExtraSindical,
      importeCentavos: Math.round(domingos * escala.valorDomingoCentavos),
    });
  }
  if (francosNoGozados > 0) {
    conceptos.push({
      codigo: '019002',
      concepto: 'Francos no gozados (escala sindicato)',
      unidades: francosNoGozados,
      tipo: tipoExtraSindical,
      importeCentavos: Math.round(francosNoGozados * escala.valorFrancoNoGozadoCentavos),
    });
  }

  const bonoAnual = asegurarCentavos(variables.bonoAnualCentavos ?? 0);
  if (bonoAnual > 0) {
    conceptos.push({
      codigo: '019500',
      concepto: 'Bono anual convenio',
      unidades: 1,
      tipo: 'no_remunerativo',
      importeCentavos: bonoAnual,
    });
  }

  const totalRemunerativoCentavos = sumarCentavos(
    conceptos.filter((c) => c.tipo === 'remunerativo').map((c) => c.importeCentavos),
  );
  const totalNoRemunerativoCentavos = sumarCentavos(
    conceptos.filter((c) => c.tipo === 'no_remunerativo').map((c) => c.importeCentavos),
  );

  // Descuentos legales sobre el total remunerativo (cada uno redondeado a centavos antes de sumar)
  const descuentosSpec: Array<{ codigo: string; concepto: string; pct: number }> = [
    { codigo: '030000', concepto: 'Jubilación', pct: escala.pctJubilacion },
    { codigo: '030200', concepto: 'Ley 19032', pct: escala.pctLey19032 },
    { codigo: '031000', concepto: 'Obra social', pct: escala.pctObraSocial },
    { codigo: '032305', concepto: 'Cuota sindical', pct: escala.pctCuotaSindical },
    { codigo: '034005', concepto: 'Seguro de sepelio', pct: escala.pctSeguroSepelio },
  ];

  for (const desc of descuentosSpec) {
    const imp = aplicarPorcentajeCentavos(totalRemunerativoCentavos, desc.pct);
    conceptos.push({
      codigo: desc.codigo,
      concepto: `${desc.concepto} (${desc.pct}%)`,
      unidades: desc.pct,
      tipo: 'descuento',
      importeCentavos: imp,
    });
  }

  const adherido = empleado.adheridoAfiliacion ?? true;
  if (adherido && escala.cuotaAfiliacionFijaCentavos > 0) {
    conceptos.push({
      codigo: '032306',
      concepto: 'Cuota de afiliación (fija)',
      unidades: 1,
      tipo: 'descuento',
      importeCentavos: asegurarCentavos(escala.cuotaAfiliacionFijaCentavos),
    });
  }

  const totalDescuentosCentavos = sumarCentavos(
    conceptos.filter((c) => c.tipo === 'descuento').map((c) => c.importeCentavos),
  );
  const totalBrutoCentavos = totalRemunerativoCentavos + totalNoRemunerativoCentavos;
  const netoTeoricoCentavos = totalBrutoCentavos - totalDescuentosCentavos;

  return {
    mes: escala.mes,
    empleadoId: empleado.id,
    empleadoNombre: empleado.nombre,
    categoria: empleado.categoria,
    conceptos,
    totalRemunerativoCentavos,
    totalNoRemunerativoCentavos,
    totalBrutoCentavos,
    totalDescuentosCentavos,
    netoTeoricoCentavos,
  };
}

export function calcularPagoReal(
  reciboTeorico: ReciboTeorico,
  ajustes: readonly AjustePagoReal[],
): LiquidacionCompleta {
  const totalAjustesCentavos = sumarCentavos(ajustes.map((a) => a.montoCentavos));
  const pagoRealCentavos = reciboTeorico.netoTeoricoCentavos + totalAjustesCentavos;
  return {
    reciboTeorico,
    ajustes: [...ajustes],
    totalAjustesCentavos,
    pagoRealCentavos,
  };
}

/**
 * M8: Clona la escala salarial FEDCAM de un mes y aplica un % de paritaria en centavos.
 */
export function clonarEscalaConPorcentaje(
  escalaOrigen: EscalaSalarialMensual,
  nuevoMes: string,
  porcentajeAumento: number,
): EscalaSalarialMensual {
  return {
    ...escalaOrigen,
    mes: nuevoMes,
    basicoCortaCentavos: ajustarPorPorcentaje(escalaOrigen.basicoCortaCentavos, porcentajeAumento),
    basicoLargaCentavos: ajustarPorPorcentaje(escalaOrigen.basicoLargaCentavos, porcentajeAumento),
    tarifaKm423RemunerativoCentavos: ajustarPorPorcentaje(
      escalaOrigen.tarifaKm423RemunerativoCentavos,
      porcentajeAumento,
    ),
    tarifaKm424NoRemunerativoCentavos: ajustarPorPorcentaje(
      escalaOrigen.tarifaKm424NoRemunerativoCentavos,
      porcentajeAumento,
    ),
    valorComidaUnidadCentavos: ajustarPorPorcentaje(
      escalaOrigen.valorComidaUnidadCentavos,
      porcentajeAumento,
    ),
    valorViaticoUnidadCentavos: ajustarPorPorcentaje(
      escalaOrigen.valorViaticoUnidadCentavos,
      porcentajeAumento,
    ),
    valorDomingoCentavos: ajustarPorPorcentaje(escalaOrigen.valorDomingoCentavos, porcentajeAumento),
    valorFrancoNoGozadoCentavos: ajustarPorPorcentaje(
      escalaOrigen.valorFrancoNoGozadoCentavos,
      porcentajeAumento,
    ),
    cuotaAfiliacionFijaCentavos: ajustarPorPorcentaje(
      escalaOrigen.cuotaAfiliacionFijaCentavos,
      porcentajeAumento,
    ),
    bonoAnualReferenciaCentavos:
      escalaOrigen.bonoAnualReferenciaCentavos !== undefined
        ? ajustarPorPorcentaje(escalaOrigen.bonoAnualReferenciaCentavos, porcentajeAumento)
        : undefined,
  };
}

/**
 * M9: Genera la tabla codificada lista para copiar y cargar en Holistor.
 */
export function generarLineasHolistor(
  recibo: ReciboTeorico,
  cuil = '',
): LineaHolistor[] {
  return recibo.conceptos.map((c) => ({
    empleadoId: recibo.empleadoId,
    empleadoNombre: recibo.empleadoNombre,
    cuil,
    codigo: c.codigo,
    concepto: c.concepto,
    unidades: c.unidades === null ? '' : String(c.unidades),
    remunerativoCentavos: c.tipo === 'remunerativo' ? c.importeCentavos : 0,
    noRemunerativoCentavos: c.tipo === 'no_remunerativo' ? c.importeCentavos : 0,
    descuentoCentavos: c.tipo === 'descuento' ? c.importeCentavos : 0,
  }));
}
