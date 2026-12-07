import * as XLSX from 'xlsx';
import {
  calcularEstadoPrestamoMutual,
  calcularPagoReal,
  calcularReciboTeorico,
  calcularVariablesDesdePartes,
  centavosAPesos,
  pesosACentavos,
  type Centavos,
  type ReciboTeorico,
} from '@sereno/core';
import type { SerenoAppState } from '../data/seedAppState';
import type {
  AuditLogRegistro,
  Camion,
  ChequeRegistro,
  Cubierta,
  Empleado,
  Empresa,
  GastoRegistro,
  ParteDiario,
  RubroGasto,
  Tambo,
} from '../types/models';

export interface ResumenSueldoExcel {
  empleado: string;
  categoria: string;
  recibo: ReciboTeorico;
  pagoRealCentavos: Centavos;
}

export interface DatosBackupExcel {
  mes: string;
  partes: ParteDiario[];
  empleados: Empleado[];
  camiones: Camion[];
  cubiertas: Cubierta[];
  empresas: Empresa[];
  tambos: Tambo[];
  cheques: ChequeRegistro[];
  gastos: GastoRegistro[];
  rubros: RubroGasto[];
  auditLog: AuditLogRegistro[];
  liquidacionesResumen: ResumenSueldoExcel[];
  alcance?: 'completo' | 'solo_empresa';
}

/**
 * F3: Calcula el resumen real de liquidaciones (Recibo Teórico + Pago Real) de todos
 * los choferes activos del mes para incluirlo en la pestaña Sueldos de los backups Excel.
 */
export function construirResumenLiquidacionesParaExcel(
  state: SerenoAppState,
  mes: string,
): ResumenSueldoExcel[] {
  const escala = state.escalas.find((e) => e.mes === mes) ?? state.escalas[0];
  if (!escala) return [];

  return state.empleados
    .filter((e) => e.id !== 'cho-papa' && e.activo)
    .map((emp) => {
      const partesMes = state.partes.filter(
        (p) => p.empleadoId === emp.id && p.fecha.startsWith(mes),
      );
      const ausenciasMes = state.ausencias.filter(
        (a) => a.empleadoId === emp.id && a.fecha.startsWith(mes),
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

      const guardado = state.liquidacionesEstado.find(
        (l) => l.mes === mes && l.empleadoId === emp.id,
      );
      const varsFinales = {
        ...autoVars,
        ...(guardado?.overridesVariables ?? {}),
      };

      const recibo = calcularReciboTeorico(escala, emp, varsFinales);
      const adelantosEmp = state.adelantos
        .filter(
          (a) =>
            a.empleadoId === emp.id &&
            a.mesDescuento === mes &&
            (a.estado === 'aprobado' || a.estado === 'descontado'),
        )
        .reduce((acc, a) => acc + a.montoCentavos, 0);

      const mutualesEmp = state.prestamosMutual
        .filter((p) => p.empleadoId === emp.id && p.activo)
        .reduce((acc, p) => acc + calcularEstadoPrestamoMutual(p).proximaCuotaCentavos, 0);

      const completo = calcularPagoReal(recibo, [
        ...(guardado?.ajustes ?? []),
        ...(adelantosEmp > 0
          ? [{ tipo: 'adelanto' as const, concepto: 'Adelantos mes', montoCentavos: -adelantosEmp }]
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

      return {
        empleado: emp.nombre,
        categoria: emp.categoria,
        recibo,
        pagoRealCentavos: completo.pagoRealCentavos,
      };
    });
}

export function generarLibroBackupExcel(datos: DatosBackupExcel): {
  workbook: XLSX.WorkBook;
  nombreArchivo: string;
  registrosTotales: number;
} {
  const wb = XLSX.utils.book_new();
  const empMap = new Map(datos.empleados.map((e) => [e.id, e.nombre]));
  const camMap = new Map(datos.camiones.map((c) => [c.id, c.patente]));
  const tamboMap = new Map(datos.tambos.map((t) => [t.id, `${t.numeroTambo} - ${t.nombre}`]));
  const empEmpresaMap = new Map(datos.empresas.map((e) => [e.id, e.nombre]));
  const rubroMap = new Map(datos.rubros.map((r) => [r.id, r.nombre]));

  const filasPartes = datos.partes.map((p) => ({
    Fecha: p.fecha,
    Chofer: empMap.get(p.empleadoId) ?? p.empleadoId,
    Camion: camMap.get(p.camionId) ?? p.camionId,
    HoraInicio: p.horaInicio,
    HoraFin: p.horaFin ?? '',
    KmSalida: p.kmSalida,
    KmLlegada: p.kmLlegada,
    KmRecorridos: Math.max(0, p.kmLlegada - p.kmSalida),
    Estado: p.estado,
    Domingo: p.esDomingo ? 'Sí' : 'No',
    Observaciones: p.observaciones ?? '',
  }));

  const filasCargas = datos.partes.flatMap((p) =>
    p.viajes.flatMap((v) =>
      v.cargas.map((c) => ({
        Fecha: p.fecha,
        Chofer: empMap.get(p.empleadoId) ?? '',
        Empresa: empEmpresaMap.get(c.empresaId) ?? '',
        Tambo: tamboMap.get(c.tamboId) ?? '',
        Remito: c.numeroRemito,
        Litros: c.litros,
        TemperaturaC: c.temperaturaC,
        Acidez: c.acidezOk ? 'OK' : 'RECHAZADA',
        Metodo: c.metodoMedicion,
      })),
    ),
  );

  const soloEmpresa = datos.alcance === 'solo_empresa';
  const chequesFiltrados = soloEmpresa
    ? datos.cheques.filter((ch) => ch.ambito === 'empresa')
    : datos.cheques;
  const gastosFiltrados = soloEmpresa
    ? datos.gastos.filter((g) => g.ambito === 'empresa')
    : datos.gastos;
  const idsPersonales = soloEmpresa
    ? new Set([
        ...datos.cheques.filter((c) => c.ambito === 'personal').map((c) => c.id),
        ...datos.gastos.filter((g) => g.ambito === 'personal').map((g) => g.id),
      ])
    : new Set<string>();
  const auditFiltrado = soloEmpresa
    ? datos.auditLog.filter((a) => !idsPersonales.has(a.registroId) && !/personal/i.test(a.motivo))
    : datos.auditLog;

  const filasSueldos = datos.liquidacionesResumen.map((s) =>
    soloEmpresa
      ? {
          Mes: datos.mes,
          Chofer: s.empleado,
          Categoria: s.categoria,
          Remunerativo: centavosAPesos(s.recibo.totalRemunerativoCentavos),
          NoRemunerativo: centavosAPesos(s.recibo.totalNoRemunerativoCentavos),
          Descuentos: centavosAPesos(s.recibo.totalDescuentosCentavos),
          NetoTeorico: centavosAPesos(s.recibo.netoTeoricoCentavos),
        }
      : {
          Mes: datos.mes,
          Chofer: s.empleado,
          Categoria: s.categoria,
          Remunerativo: centavosAPesos(s.recibo.totalRemunerativoCentavos),
          NoRemunerativo: centavosAPesos(s.recibo.totalNoRemunerativoCentavos),
          Descuentos: centavosAPesos(s.recibo.totalDescuentosCentavos),
          NetoTeorico: centavosAPesos(s.recibo.netoTeoricoCentavos),
          PagoReal: centavosAPesos(s.pagoRealCentavos),
        },
  );

  const filasCheques = chequesFiltrados.map((ch) => ({
    Tipo: ch.tipo,
    Formato: ch.formato,
    Ambito: ch.ambito,
    Numero: ch.numero,
    Banco: ch.banco ?? '',
    Contraparte: ch.origenContraparte,
    Emision: ch.fechaEmision,
    Pago: ch.fechaPago,
    MontoARS: centavosAPesos(ch.montoCentavos),
    Estado: ch.estado,
    ReemplazoId: ch.chequeReemplazoId ?? '',
  }));

  const filasGastos = gastosFiltrados.map((g) => ({
    Fecha: g.fecha,
    Ambito: g.ambito,
    Rubro: rubroMap.get(g.rubroId) ?? g.rubroId,
    Camion: g.camionId ? camMap.get(g.camionId) ?? g.camionId : '',
    Proveedor: g.proveedor,
    Comprobante: `${g.tipoComprobante} ${g.numeroComprobante ?? ''}`.trim(),
    MedioPago: g.medioPago,
    MontoARS: centavosAPesos(g.montoCentavos),
  }));

  const filasCubiertas = datos.cubiertas.map((cb) => ({
    Camion: camMap.get(cb.camionId) ?? cb.camionId,
    Posicion: cb.posicion,
    Marca: cb.marca,
    DOT: cb.dot,
    DibujoMm: cb.profundidadMm,
    KmAcumulados: cb.kmAcumulados,
    Recapados: cb.recapados,
    Estado: cb.estado,
  }));

  const filasAudit = auditFiltrado.map((a) => ({
    FechaHora: a.ocurridoEn,
    Actor: a.actorNombre,
    Rol: a.actorRol,
    Tabla: a.tabla,
    Accion: a.accion,
    Motivo: a.motivo,
  }));

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filasPartes), 'PartesDiarios');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filasCargas), 'CargasRemitos');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filasSueldos), 'Sueldos');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filasCheques), 'Cheques');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filasGastos), 'Gastos');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filasCubiertas), 'Cubiertas');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filasAudit), 'Auditoria');

  const hoy = new Date().toISOString().slice(0, 10);
  const nombreArchivo = soloEmpresa
    ? `Sereno_EstudioContable_${datos.mes}_${hoy}.xlsx`
    : `Sereno_Respaldo_${datos.mes}_${hoy}.xlsx`;
  const registrosTotales =
    filasPartes.length +
    filasCargas.length +
    filasSueldos.length +
    filasCheques.length +
    filasGastos.length +
    filasCubiertas.length;

  return { workbook: wb, nombreArchivo, registrosTotales };
}

export function descargarLibroExcel(workbook: XLSX.WorkBook, nombreArchivo: string): void {
  try {
    XLSX.writeFile(workbook, nombreArchivo);
  } catch {
    // En entornos de test JSDOM sin descarga real, evitamos romper el flujo
  }
}

export interface ComprobanteArcaParseado {
  fecha: string;
  tipoComprobante: string;
  numeroComprobante: string;
  cuit: string;
  denominacion: string;
  montoCentavos: Centavos;
  ambitoSugerido: 'empresa' | 'personal';
}

export function parsearCsvArcaComprobantes(contenido: string): ComprobanteArcaParseado[] {
  const lineas = contenido
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lineas.length < 2) return [];

  const separador = lineas[0].includes(';') ? ';' : ',';
  const filas: ComprobanteArcaParseado[] = [];

  for (let i = 1; i < lineas.length; i++) {
    const cols = lineas[i].split(separador).map((c) => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 5) continue;

    const fechaRaw = cols[0];
    let fecha = fechaRaw;
    const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fechaRaw);
    if (dmy) fecha = `${dmy[3]}-${dmy[2]}-${dmy[1]}`;

    const tipo = cols[1] || 'Factura';
    const numero = cols.length >= 6 ? `${cols[2]}-${cols[3]}` : cols[2] || '';
    const cuit = cols.find((c) => /^\d{2}-?\d{8}-?\d$/.test(c)) ?? '';
    const denominacion = cols[cols.length >= 8 ? 7 : 4] || 'Proveedor ARCA';
    const montoRaw = cols[cols.length - 1].replace(/\./g, '').replace(',', '.');
    const montoNum = Number(montoRaw);
    if (!Number.isFinite(montoNum) || montoNum <= 0) continue;

    const esPersonal = /colegio|gym|gimnasio|telefon|personal|hogar|alquiler casa/i.test(
      denominacion,
    );

    filas.push({
      fecha,
      tipoComprobante: tipo,
      numeroComprobante: numero,
      cuit,
      denominacion,
      montoCentavos: pesosACentavos(montoNum),
      ambitoSugerido: esPersonal ? 'personal' : 'empresa',
    });
  }

  return filas;
}

export interface FilaLiquidacionFabricaParseada {
  fecha: string;
  litros: number;
  km: number;
  montoCentavos: Centavos;
}

export function parsearLiquidacionFabricaTexto(texto: string): {
  filas: FilaLiquidacionFabricaParseada[];
  totalLitros: number;
  totalKm: number;
  totalMontoCentavos: Centavos;
} {
  const lineas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const filas: FilaLiquidacionFabricaParseada[] = [];

  for (const linea of lineas) {
    if (/fecha/i.test(linea)) continue;
    const cols = linea.split(/[;\t,]/).map((c) => c.trim());
    if (cols.length < 3) continue;
    const fecha = cols[0];
    const litros = Math.round(Number(cols[1].replace(/\./g, '').replace(',', '.')) || 0);
    const km = Math.round(Number((cols[2] ?? '0').replace(/\./g, '').replace(',', '.')) || 0);
    const montoRaw = (cols[3] ?? cols[2]).replace(/[$ ]/g, '').replace(/\./g, '').replace(',', '.');
    const montoCentavos = pesosACentavos(Number(montoRaw) || 0);
    if (litros > 0 || montoCentavos > 0) {
      filas.push({ fecha, litros, km, montoCentavos });
    }
  }

  return {
    filas,
    totalLitros: filas.reduce((acc, f) => acc + f.litros, 0),
    totalKm: filas.reduce((acc, f) => acc + f.km, 0),
    totalMontoCentavos: filas.reduce((acc, f) => acc + f.montoCentavos, 0),
  };
}
