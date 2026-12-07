import { sumarCentavos, type Centavos } from './dinero.ts';
import { evaluarMargenViajePreventivo } from './margen.ts';

/** M1: Extracción asistida de ticket (OCR ligero / dictado por voz) */
export interface DatosExtraidosTicket {
  litros?: number;
  temperaturaC?: number;
  numeroRemito?: string;
  odometroKm?: number;
  estacion?: string;
}

export function extraerDatosTicketTexto(textoCrudo: string): DatosExtraidosTicket {
  const normalizado = textoCrudo.replace(/,/g, '.');
  const resultado: DatosExtraidosTicket = {};

  const matchLitros =
    /(?:litros?|lts?|vol(?:umen)?|cantidad|carga)\s*[:=\-]?\s*(\d{2,5}(?:\.\d{1,2})?)/i.exec(
      normalizado,
    ) ?? /(\d{2,5}(?:\.\d{1,2})?)\s*(?:litros?|lts?|l\b)/i.exec(normalizado);
  if (matchLitros) {
    resultado.litros = Math.round(Number(matchLitros[1]));
  }

  const matchTemp =
    /(?:temp(?:eratura)?|t°|grados?)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)/i.exec(normalizado) ??
    /(\d{1,2}(?:\.\d{1,2})?)\s*(?:°c|°|grados?)/i.exec(normalizado);
  if (matchTemp) {
    const temp = Number(matchTemp[1]);
    if (temp >= 0 && temp <= 25) {
      resultado.temperaturaC = Math.round(temp * 10) / 10;
    }
  }

  const matchRemito = /(?:remito|nro|n°|numero|ticket)\s*[:=#\-]?\s*([A-Z0-9\-]*\d[A-Z0-9\-]{1,15})/i.exec(
    normalizado,
  );
  if (matchRemito) {
    resultado.numeroRemito = matchRemito[1].toUpperCase();
  }

  const matchOdo = /(?:od[oó]metro|km|kil[oó]metros?)\s*[:=\-]?\s*(\d{4,7})/i.exec(normalizado);
  if (matchOdo) {
    resultado.odometroKm = Number(matchOdo[1]);
  }

  const matchEstacion = /(?:ypf|shell|axion|puma|dapsa|estaci[oó]n\s+[a-záéíóúñ\s]+)/i.exec(
    textoCrudo,
  );
  if (matchEstacion) {
    resultado.estacion = matchEstacion[0].trim();
  }

  return resultado;
}

/** M2: Modo Cero Tipeo + Odómetro encadenado */
export interface DefaultsParadaTambo {
  tamboId: string;
  numeroRemitoSugerido: string;
  temperaturaSugeridaC: number;
  metodoDefault: 'caudalimetro' | 'regla';
  acidezOkDefault: boolean;
}

export function sugerirSiguienteRemito(ultimoRemitoEmpresa: string | null | undefined): string {
  if (!ultimoRemitoEmpresa) return '0001-00000001';
  const match = /^(.*?)(\d+)$/.exec(ultimoRemitoEmpresa.trim());
  if (!match) return `${ultimoRemitoEmpresa}-1`;
  const prefijo = match[1];
  const digitos = match[2];
  const siguiente = String(Number(digitos) + 1).padStart(digitos.length, '0');
  return `${prefijo}${siguiente}`;
}

export function calcularDefaultsParadaTambo(params: {
  tambosOrdenadosIds: readonly string[];
  tambosYaCargadosIds: readonly string[];
  tambosSalteadosIds?: readonly string[];
  ultimoRemitoEmpresa: string | null;
  temperaturaHabitualPorTambo?: Record<string, number>;
}): DefaultsParadaTambo | null {
  const visitados = new Set([
    ...params.tambosYaCargadosIds,
    ...(params.tambosSalteadosIds ?? []),
  ]);
  const siguienteTamboId = params.tambosOrdenadosIds.find((id) => !visitados.has(id));
  if (!siguienteTamboId) return null;

  return {
    tamboId: siguienteTamboId,
    numeroRemitoSugerido: sugerirSiguienteRemito(params.ultimoRemitoEmpresa),
    temperaturaSugeridaC: params.temperaturaHabitualPorTambo?.[siguienteTamboId] ?? 3.8,
    metodoDefault: 'caudalimetro',
    acidezOkDefault: true,
  };
}

export interface AnomaliaCarga {
  tieneAnomalia: boolean;
  severidad: 'normal' | 'advertencia' | 'critica';
  motivos: string[];
}

export function detectarAnomaliaCarga(params: {
  litros: number;
  temperaturaC: number;
  acidezOk: boolean;
  promedioHistoricoLitros?: number | null;
  tempMaximaC?: number; // default 5.5
}): AnomaliaCarga {
  const motivos: string[] = [];
  let severidad: AnomaliaCarga['severidad'] = 'normal';
  const tempMax = params.tempMaximaC ?? 5.5;

  if (!params.acidezOk) {
    severidad = 'critica';
    motivos.push('Leche ácida rechazada en tambo (requiere aviso a Producción Primaria).');
  }

  if (params.temperaturaC > tempMax) {
    severidad = 'critica';
    motivos.push(`Temperatura fuera de rango (${params.temperaturaC} °C > ${tempMax} °C).`);
  }

  if (params.acidezOk && params.promedioHistoricoLitros && params.promedioHistoricoLitros > 0) {
    const ratio = params.litros / params.promedioHistoricoLitros;
    if (ratio > 2.2) {
      if (severidad !== 'critica') severidad = 'advertencia';
      motivos.push(
        `Posible cero de más: ${params.litros} L supera 2,2× el promedio habitual (${Math.round(params.promedioHistoricoLitros)} L).`,
      );
    } else if (ratio < 0.35 && params.litros > 0) {
      if (severidad !== 'critica') severidad = 'advertencia';
      motivos.push(
        `Posible cero de menos: ${params.litros} L está debajo de 0,35× el promedio habitual (${Math.round(params.promedioHistoricoLitros)} L).`,
      );
    }
  }

  return {
    tieneAnomalia: motivos.length > 0,
    severidad,
    motivos,
  };
}

export function calcularOdometroEncadenado(
  ultimoOdometroCamionKm: number,
  kmEstandarRecorrido: number,
): { kmSalidaSugerido: number; kmLlegadaSugerido: number } {
  const salida = Math.max(0, Math.round(ultimoOdometroCamionKm));
  const llegada = salida + Math.max(0, Math.round(kmEstandarRecorrido));
  return {
    kmSalidaSugerido: salida,
    kmLlegadaSugerido: llegada,
  };
}

export function propagarKilometrosFlota<T extends { kmAcumulados: number; posicion: string }>(params: {
  odometroActualCamionKm: number;
  nuevoOdometroKm: number;
  cubiertasCamion: readonly T[];
}): { odometroActualizadoKm: number; deltaKm: number; cubiertasActualizadas: T[] } {
  const deltaKm = Math.max(
    0,
    Math.round(params.nuevoOdometroKm) - Math.round(params.odometroActualCamionKm),
  );
  const odometroActualizadoKm = Math.max(
    Math.round(params.odometroActualCamionKm),
    Math.round(params.nuevoOdometroKm),
  );

  const cubiertasActualizadas = params.cubiertasCamion.map((c) => {
    // Los auxilios no suman km rodados mientras permanecen guardados
    if (c.posicion.startsWith('AUX')) return { ...c };
    return {
      ...c,
      kmAcumulados: c.kmAcumulados + deltaKm,
    };
  });

  return {
    odometroActualizadoKm,
    deltaKm,
    cubiertasActualizadas,
  };
}

export function calcularRendimientoCombustible(
  litrosCargados: number,
  kmRecorridosDesdeUltimaCarga: number,
  umbralAlertaL100 = 38,
): { litrosCada100Km: number; superaUmbral: boolean } {
  if (litrosCargados <= 0 || kmRecorridosDesdeUltimaCarga <= 0) {
    return { litrosCada100Km: 0, superaUmbral: false };
  }
  const l100 = Math.round(((litrosCargados * 100) / kmRecorridosDesdeUltimaCarga) * 10) / 10;
  return {
    litrosCada100Km: l100,
    superaUmbral: l100 > umbralAlertaL100,
  };
}

/** M3: Bandeja de Aprobación por Excepción */
export type NivelConfianzaParte = 'limpio' | 'observado' | 'critico';

export interface ParteParaClasificacion {
  id: string;
  cargaTardia?: boolean;
  cargas: ReadonlyArray<{
    tamboId: string;
    litros: number;
    temperaturaC: number;
    acidezOk: boolean;
    fotoTicketUrl?: string | null;
    fotoRemitoUrl?: string | null;
  }>;
  tambosSalteadosCount: number;
  descargas: ReadonlyArray<{
    litrosCargados: number;
    litrosDescargados: number;
  }>;
}

export interface ResultadoClasificacionParte {
  parteId: string;
  nivel: NivelConfianzaParte;
  aprobableEnLote: boolean;
  motivos: string[];
}

export function clasificarConfianzaParte(
  parte: ParteParaClasificacion,
  promediosPorTambo: Record<string, number>,
  margenPermitidoPct = 0.2,
): ResultadoClasificacionParte {
  const motivos: string[] = [];
  let nivel: NivelConfianzaParte = 'limpio';

  if (parte.cargas.length === 0) {
    nivel = 'critico';
    motivos.push('El parte no registra cargas en tambos.');
  }

  for (const c of parte.cargas) {
    const anomalia = detectarAnomaliaCarga({
      litros: c.litros,
      temperaturaC: c.temperaturaC,
      acidezOk: c.acidezOk,
      promedioHistoricoLitros: promediosPorTambo[c.tamboId],
    });
    if (anomalia.tieneAnomalia) {
      if (anomalia.severidad === 'critica') nivel = 'critico';
      else if (nivel === 'limpio') nivel = 'observado';
      motivos.push(...anomalia.motivos);
    }
    if (c.acidezOk && !c.fotoTicketUrl && !c.fotoRemitoUrl) {
      if (nivel === 'limpio') nivel = 'observado';
      motivos.push('Falta foto de ticket/remito en al menos un tambo.');
    }
  }

  if (parte.tambosSalteadosCount > 0) {
    if (nivel === 'limpio') nivel = 'observado';
    motivos.push(`Registra ${parte.tambosSalteadosCount} tambo(s) salteado(s).`);
  }

  if (parte.cargaTardia) {
    if (nivel === 'limpio') nivel = 'observado';
    motivos.push('Parte cargado fuera de fecha (carga tardía).');
  }

  for (const d of parte.descargas) {
    const margen = evaluarMargenViajePreventivo(
      d.litrosCargados,
      d.litrosDescargados,
      margenPermitidoPct,
    );
    if (margen.superaMargenPreventivo) {
      if (nivel === 'limpio') nivel = 'observado';
      motivos.push(
        `Merma preventiva del ${margen.porcentajeDiferencia}% supera ${margenPermitidoPct}%.`,
      );
    }
  }

  return {
    parteId: parte.id,
    nivel,
    aprobableEnLote: nivel === 'limpio',
    motivos,
  };
}

/** M4: Despacho inteligente por lluvia, francos e importación de WhatsApp */
export interface SugerenciaDespachoItem {
  tipo: 'camion_barro' | 'relevo_franco';
  recorridoId?: string;
  empleadoAfectadoId: string;
  camionSugeridoId?: string;
  empleadoRelevoSugeridoId?: string;
  motivo: string;
}

export function generarSugerenciaDespachoDiario(params: {
  fechaIso: string;
  lluviaMm24h: number;
  umbralBarroMm?: number; // default 12mm
  recorridos: ReadonlyArray<{
    id: string;
    nombre: string;
    tieneCaminoTierra: boolean;
    choferHabitualId: string;
    camionHabitualId: string;
  }>;
  camiones: ReadonlyArray<{ id: string; patente: string; rol: 'regular' | 'relevo' | 'barro' }>;
  empleados: ReadonlyArray<{ id: string; nombre: string; esRelevo?: boolean }>;
  ausenciasEnFecha: ReadonlyArray<{ empleadoId: string; tipo: string; aprobada: boolean }>;
}): SugerenciaDespachoItem[] {
  const sugerencias: SugerenciaDespachoItem[] = [];
  const umbral = params.umbralBarroMm ?? 12;
  const camionBarro = params.camiones.find((c) => c.rol === 'barro');
  const relevo = params.empleados.find((e) => e.esRelevo);
  const ausentes = new Set(
    params.ausenciasEnFecha.filter((a) => a.aprobada).map((a) => a.empleadoId),
  );

  for (const rec of params.recorridos) {
    if (params.lluviaMm24h >= umbral && rec.tieneCaminoTierra && camionBarro) {
      sugerencias.push({
        tipo: 'camion_barro',
        recorridoId: rec.id,
        empleadoAfectadoId: rec.choferHabitualId,
        camionSugeridoId: camionBarro.id,
        motivo: `Lluvia en Porteña (${params.lluviaMm24h} mm): cambiar ${rec.nombre} al camión de barro (${camionBarro.patente}).`,
      });
    }
    if (ausentes.has(rec.choferHabitualId) && relevo) {
      sugerencias.push({
        tipo: 'relevo_franco',
        recorridoId: rec.id,
        empleadoAfectadoId: rec.choferHabitualId,
        empleadoRelevoSugeridoId: relevo.id,
        motivo: `Chofer habitual ausente hoy: asignar ${rec.nombre} al relevo (${relevo.nombre}).`,
      });
    }
  }

  return sugerencias;
}

export interface TamboCatalogoBasico {
  id: string;
  numero: string;
  nombre: string;
}

export function parsearMensajeRutaWhatsApp(
  textoMensaje: string,
  catalogoTambos: readonly TamboCatalogoBasico[],
): { tambosDetectados: TamboCatalogoBasico[]; tokensNoReconocidos: string[] } {
  const lineas = textoMensaje
    .split(/[\n,;→>-]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const tambosDetectados: TamboCatalogoBasico[] = [];
  const tokensNoReconocidos: string[] = [];
  const yaAgregados = new Set<string>();

  for (const token of lineas) {
    const tokenLower = token.toLowerCase();
    const numMatch = /\b(\d{2,6})\b/.exec(tokenLower);
    const encontrado = catalogoTambos.find((t) => {
      if (numMatch && t.numero.toLowerCase() === numMatch[1]) return true;
      return (
        tokenLower.includes(t.nombre.toLowerCase()) ||
        t.nombre.toLowerCase().includes(tokenLower)
      );
    });

    if (encontrado) {
      if (!yaAgregados.has(encontrado.id)) {
        yaAgregados.add(encontrado.id);
        tambosDetectados.push(encontrado);
      }
    } else if (token.length >= 2) {
      tokensNoReconocidos.push(token);
    }
  }

  return { tambosDetectados, tokensNoReconocidos };
}

export function generarTextoHojaDeRutaGlobal(params: {
  fechaIso: string;
  filas: ReadonlyArray<{
    empresaNombre: string;
    recorridoNombre: string;
    camionPatente: string;
    choferNombre: string;
    litrosCargados: number;
    litrosDescargados: number;
    remitos: string[];
    observaciones?: string;
  }>;
}): string {
  const encabezado = [
    `*HOJA DE RUTA GLOBAL — TRANSPORTE SERENO*`,
    `Fecha: ${params.fechaIso}`,
    `----------------------------------------`,
  ];

  let totalCargado = 0;
  let totalDescargado = 0;
  const cuerpo: string[] = [];

  for (const f of params.filas) {
    totalCargado += f.litrosCargados;
    totalDescargado += f.litrosDescargados;
    cuerpo.push(
      `• *${f.empresaNombre}* | ${f.recorridoNombre}`,
      `  Camión: ${f.camionPatente} · Chofer: ${f.choferNombre}`,
      `  Cargado: ${f.litrosCargados.toLocaleString('es-AR')} L | Descargado: ${f.litrosDescargados.toLocaleString('es-AR')} L`,
      `  Remitos: ${f.remitos.length > 0 ? f.remitos.join(', ') : 'Sin remitos'}`,
      ...(f.observaciones ? [`  Obs: ${f.observaciones}`] : []),
    );
  }

  const pie = [
    `----------------------------------------`,
    `TOTAL CARGADO: ${totalCargado.toLocaleString('es-AR')} L`,
    `TOTAL DESCARGADO: ${totalDescargado.toLocaleString('es-AR')} L`,
  ];

  return [...encabezado, ...cuerpo, ...pie].join('\n');
}

/** M9: Proyección de Flujo de Caja a 30 días */
export type AmbitoFiltroCaja = 'empresa' | 'personal' | 'consolidado';

export interface ChequeCajaInput {
  id: string;
  tipo: 'recibido' | 'emitido';
  ambito: 'empresa' | 'personal';
  fechaPago: string; // YYYY-MM-DD
  montoCentavos: Centavos;
  estado: 'pendiente' | 'cobrado' | 'rechazado';
  contraparte: string;
}

export interface CompromisoCajaInput {
  id: string;
  concepto: string;
  ambito: 'empresa' | 'personal';
  fechaEstimada: string; // YYYY-MM-DD
  montoCentavos: Centavos; // positivo = ingreso, negativo = egreso
}

export interface FlujoCaja30Dias {
  ingresosChequesCentavos: Centavos;
  ingresosLiquidacionesCentavos: Centavos;
  egresosChequesCentavos: Centavos;
  egresosCompromisosCentavos: Centavos; // sueldos, mutuales, gastos fijos
  saldoNetoProyectadoCentavos: Centavos;
  alertaDeficit: boolean;
  eventosOrdenados: Array<{
    fecha: string;
    concepto: string;
    ambito: 'empresa' | 'personal';
    montoCentavos: Centavos;
    saldoAcumuladoCentavos: Centavos;
  }>;
}

export function proyectarFlujoCaja30Dias(params: {
  fechaInicioIso: string;
  fechaFinIso: string;
  chequesPendientes: readonly ChequeCajaInput[];
  compromisos: readonly CompromisoCajaInput[];
  saldoInicialCentavos?: Centavos;
  filtroAmbito?: AmbitoFiltroCaja;
}): FlujoCaja30Dias {
  const filtro = params.filtroAmbito ?? 'consolidado';
  const coincideAmbito = (ambito: 'empresa' | 'personal') =>
    filtro === 'consolidado' || ambito === filtro;

  const eventosRaw: Array<{
    fecha: string;
    concepto: string;
    ambito: 'empresa' | 'personal';
    montoCentavos: Centavos;
    esCheque: boolean;
  }> = [];

  for (const ch of params.chequesPendientes) {
    if (ch.estado !== 'pendiente' || !coincideAmbito(ch.ambito)) continue;
    if (ch.fechaPago < params.fechaInicioIso || ch.fechaPago > params.fechaFinIso) continue;
    const monto = ch.tipo === 'recibido' ? Math.abs(ch.montoCentavos) : -Math.abs(ch.montoCentavos);
    eventosRaw.push({
      fecha: ch.fechaPago,
      concepto: `Cheque ${ch.tipo === 'recibido' ? 'a cobrar' : 'emitido'} · ${ch.contraparte}`,
      ambito: ch.ambito,
      montoCentavos: monto,
      esCheque: true,
    });
  }

  for (const comp of params.compromisos) {
    if (!coincideAmbito(comp.ambito)) continue;
    if (comp.fechaEstimada < params.fechaInicioIso || comp.fechaEstimada > params.fechaFinIso) {
      continue;
    }
    eventosRaw.push({
      fecha: comp.fechaEstimada,
      concepto: comp.concepto,
      ambito: comp.ambito,
      montoCentavos: comp.montoCentavos,
      esCheque: false,
    });
  }

  eventosRaw.sort((a, b) => a.fecha.localeCompare(b.fecha));

  let saldoAcumulado = params.saldoInicialCentavos ?? 0;
  let alertaDeficit = saldoAcumulado < 0;
  const eventosOrdenados = eventosRaw.map((e) => {
    saldoAcumulado += e.montoCentavos;
    if (saldoAcumulado < 0) alertaDeficit = true;
    return {
      fecha: e.fecha,
      concepto: e.concepto,
      ambito: e.ambito,
      montoCentavos: e.montoCentavos,
      saldoAcumuladoCentavos: saldoAcumulado,
    };
  });

  const ingresosChequesCentavos = sumarCentavos(
    eventosRaw.filter((e) => e.esCheque && e.montoCentavos > 0).map((e) => e.montoCentavos),
  );
  const egresosChequesCentavos = Math.abs(
    sumarCentavos(
      eventosRaw.filter((e) => e.esCheque && e.montoCentavos < 0).map((e) => e.montoCentavos),
    ),
  );
  const ingresosLiquidacionesCentavos = sumarCentavos(
    eventosRaw.filter((e) => !e.esCheque && e.montoCentavos > 0).map((e) => e.montoCentavos),
  );
  const egresosCompromisosCentavos = Math.abs(
    sumarCentavos(
      eventosRaw.filter((e) => !e.esCheque && e.montoCentavos < 0).map((e) => e.montoCentavos),
    ),
  );

  return {
    ingresosChequesCentavos,
    ingresosLiquidacionesCentavos,
    egresosChequesCentavos,
    egresosCompromisosCentavos,
    saldoNetoProyectadoCentavos: saldoAcumulado,
    alertaDeficit,
    eventosOrdenados,
  };
}

/** M10: Panel "Mi Mes Completo" para Chofer con nivel configurable B | C | D */
export type NivelVisibilidadChofer = 'B' | 'C' | 'D';

export interface ResumenMesChofer {
  mes: string;
  nivelVisibilidad: NivelVisibilidadChofer;
  diasTrabajados: number;
  domingosTrabajados: number;
  francosGozados: number;
  francosMensualesObjetivo: number;
  francosDisponiblesRestantes: number;
  vacacionesDias: number;
  horasExtras50: number;
  horasExtras100: number;
  kmAcumulados: number;
  litrosTransportados: number;
  adelantosMesCentavos: Centavos;
  cuotasMutualesMesCentavos: Centavos;
  netoTeoricoEstimadoCentavos: Centavos | null;
  pagoRealEstimadoCentavos: Centavos | null;
}

export function construirResumenMesChofer(params: {
  mes: string;
  nivelVisibilidad: NivelVisibilidadChofer;
  diasTrabajados: number;
  domingosTrabajados: number;
  francosGozados: number;
  francosMensualesObjetivo?: number;
  vacacionesDias: number;
  horasExtras50: number;
  horasExtras100: number;
  kmAcumulados: number;
  litrosTransportados: number;
  adelantosMesCentavos: Centavos;
  cuotasMutualesMesCentavos: Centavos;
  netoTeoricoCentavos: Centavos;
  pagoRealCentavos: Centavos;
  mesCerrado: boolean;
}): ResumenMesChofer {
  const objetivo = params.francosMensualesObjetivo ?? 6;
  const mostrarEstimado =
    params.nivelVisibilidad === 'C' || params.nivelVisibilidad === 'D';
  const mostrarPagoFinal =
    params.nivelVisibilidad === 'D' || (params.nivelVisibilidad === 'C' && params.mesCerrado);

  return {
    mes: params.mes,
    nivelVisibilidad: params.nivelVisibilidad,
    diasTrabajados: params.diasTrabajados,
    domingosTrabajados: params.domingosTrabajados,
    francosGozados: params.francosGozados,
    francosMensualesObjetivo: objetivo,
    francosDisponiblesRestantes: Math.max(0, objetivo - params.francosGozados),
    vacacionesDias: params.vacacionesDias,
    horasExtras50: params.horasExtras50,
    horasExtras100: params.horasExtras100,
    kmAcumulados: params.kmAcumulados,
    litrosTransportados: params.litrosTransportados,
    adelantosMesCentavos: params.adelantosMesCentavos,
    cuotasMutualesMesCentavos: params.cuotasMutualesMesCentavos,
    netoTeoricoEstimadoCentavos: mostrarEstimado ? params.netoTeoricoCentavos : null,
    pagoRealEstimadoCentavos: mostrarPagoFinal ? params.pagoRealCentavos : null,
  };
}
