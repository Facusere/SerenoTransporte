import * as XLSX from 'xlsx';
import { pesosACentavos, type Centavos } from '@sereno/core';

export interface RegistroHistoricoCheque {
  numero: string;
  tipo: 'emitido' | 'recibido';
  formato: 'fisico' | 'echeq';
  contraparte: string;
  fechaPago: string;
  montoCentavos: Centavos;
}

export interface RegistroHistoricoGasto {
  fecha: string;
  rubroNombre: string;
  ambito: 'empresa' | 'personal';
  proveedor: string;
  montoCentavos: Centavos;
}

export interface ResultadoImportacionHistorica {
  hojasDetectadas: string[];
  cheques: RegistroHistoricoCheque[];
  gastos: RegistroHistoricoGasto[];
  advertencias: string[];
}

function normalizarFechaExcel(valor: unknown): string {
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor.trim())) {
    return valor.trim();
  }
  if (typeof valor === 'string') {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  }
  if (typeof valor === 'number' && valor > 25000) {
    const utcDays = Math.floor(valor - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function parsearMontoCentavos(valor: unknown): Centavos {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return pesosACentavos(Math.abs(valor));
  }
  const limpio = String(valor ?? '0')
    .replace(/[$ ]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const num = Number(limpio);
  return Number.isFinite(num) ? pesosACentavos(Math.abs(num)) : 0;
}

export function parsearWorkbookHistorico(buffer: ArrayBuffer): ResultadoImportacionHistorica {
  const wb = XLSX.read(buffer, { type: 'array' });
  const cheques: RegistroHistoricoCheque[] = [];
  const gastos: RegistroHistoricoGasto[] = [];
  const advertencias: string[] = [];

  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    const lowerName = sheetName.toLowerCase();

    if (lowerName.includes('cheq')) {
      for (const row of rows) {
        const numero = String(row.Numero ?? row.numero ?? row.Nro ?? '').trim();
        const contraparte = String(
          row.Contraparte ?? row.Proveedor ?? row.Origen ?? row.contraparte ?? 'Sin especificar',
        ).trim();
        const montoCentavos = parsearMontoCentavos(row.MontoARS ?? row.Monto ?? row.monto ?? 0);
        if (!numero || montoCentavos <= 0) continue;

        cheques.push({
          numero,
          tipo: String(row.Tipo ?? 'emitido').toLowerCase().includes('recib')
            ? 'recibido'
            : 'emitido',
          formato: String(row.Formato ?? '').toLowerCase().includes('ech') ? 'echeq' : 'fisico',
          contraparte,
          fechaPago: normalizarFechaExcel(row.Pago ?? row.FechaPago ?? row.Fecha),
          montoCentavos,
        });
      }
    } else if (lowerName.includes('gast') || lowerName.includes('egres')) {
      for (const row of rows) {
        const proveedor = String(row.Proveedor ?? row.Detalle ?? 'Proveedor histórico').trim();
        const montoCentavos = parsearMontoCentavos(row.MontoARS ?? row.Monto ?? row.Importe ?? 0);
        if (montoCentavos <= 0) continue;

        gastos.push({
          fecha: normalizarFechaExcel(row.Fecha ?? row.fecha),
          rubroNombre: String(row.Rubro ?? 'Repuestos y reparaciones').trim(),
          ambito: String(row.Ambito ?? 'empresa').toLowerCase().includes('pers')
            ? 'personal'
            : 'empresa',
          proveedor,
          montoCentavos,
        });
      }
    } else {
      advertencias.push(`Hoja "${sheetName}" leída como referencia (${rows.length} filas).`);
    }
  }

  return {
    hojasDetectadas: wb.SheetNames,
    cheques,
    gastos,
    advertencias,
  };
}
