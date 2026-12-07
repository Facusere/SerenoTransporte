import React, { useState } from 'react';
import { Building2, Download, ShieldCheck, Upload, X } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';
import {
  construirResumenLiquidacionesParaExcel,
  descargarLibroExcel,
  generarLibroBackupExcel,
} from '../../services/excelBackupService';
import {
  parsearWorkbookHistorico,
  type ResultadoImportacionHistorica,
} from '../../services/importadorExcelHistoricoService';

interface BackupExcelModalProps {
  mes: string;
  onClose: () => void;
}

export const BackupExcelModal: React.FC<BackupExcelModalProps> = ({ mes, onClose }) => {
  const { state, fechaOperativa, registrarBackupHistorial, importarDatosHistoricos } = useSereno();
  const [previewImport, setPreviewImport] = useState<ResultadoImportacionHistorica | null>(null);
  const [alcance, setAlcance] = useState<'completo' | 'solo_empresa'>('completo');
  const [msg, setMsg] = useState<string | null>(null);

  const chequesPersonalesCount = state.cheques.filter((c) => c.ambito === 'personal').length;
  const gastosPersonalesCount = state.gastos.filter((g) => g.ambito === 'personal').length;

  const exportarAhora = (alcanceElegido: 'completo' | 'solo_empresa' = alcance) => {
    // F3: Hoja Sueldos poblada con liquidaciones reales del período
    const liquidacionesResumen = construirResumenLiquidacionesParaExcel(state, mes);
    const { workbook, nombreArchivo, registrosTotales } = generarLibroBackupExcel({
      mes,
      partes: state.partes,
      empleados: state.empleados,
      camiones: state.camiones,
      cubiertas: state.cubiertas,
      empresas: state.empresas,
      tambos: state.tambos,
      cheques: state.cheques,
      gastos: state.gastos,
      rubros: state.rubros,
      auditLog: state.auditLog,
      liquidacionesResumen,
      alcance: alcanceElegido,
    });
    descargarLibroExcel(workbook, nombreArchivo);
    registrarBackupHistorial({
      fecha: fechaOperativa,
      nombreArchivo,
      hojas: 7,
      registrosTotales,
      origen: 'manual',
      alcance: alcanceElegido,
    });
    setMsg(
      alcanceElegido === 'solo_empresa'
        ? `Exportación para Estudio Contable ${nombreArchivo} generada (${registrosTotales} registros de empresa; excluidos ${gastosPersonalesCount} gastos y ${chequesPersonalesCount} cheques personales).`
        : `Respaldo ${nombreArchivo} generado (${registrosTotales} registros en 7 hojas, ${liquidacionesResumen.length} sueldos).`,
    );
  };

  const leerArchivoExcel = async (file: File | undefined) => {
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const res = parsearWorkbookHistorico(buffer);
    setPreviewImport(res);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Respaldos Excel 31 días e Importador Histórico"
    >
      <div className="card-classic w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold">
            Respaldos Multi-Hoja Excel (31 días) e Importador Histórico
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar respaldos"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <div className="subcard-classic p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-sm">
                  Exportar Libro Completo .xlsx (7 hojas · período {mes})
                </div>
                <div className="text-xs text-muted-classic">
                  PartesDiarios, CargasRemitos, Sueldos, Cheques, Gastos, Cubiertas y Auditoría.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAlcance('solo_empresa');
                    exportarAhora('solo_empresa');
                  }}
                  className="btn-classic btn-secondary text-xs"
                >
                  <Building2 className="w-4 h-4 text-[var(--brand-primary)]" /> Solo Empresa (Estudio
                  Contable)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAlcance('completo');
                    exportarAhora('completo');
                  }}
                  className="btn-classic btn-primary text-xs"
                >
                  <Download className="w-4 h-4" /> Descargar Backup Completo
                </button>
              </div>
            </div>
            <div className="text-[11px] text-secondary-classic flex items-start gap-2 pt-1">
              <ShieldCheck className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
              <span>
                <strong>Estudio Contable vs. Interno (Ley 25.326):</strong> la opción{' '}
                <em>Solo Empresa</em> excluye {gastosPersonalesCount} gasto(s) y{' '}
                {chequesPersonalesCount} cheque(s) personales además de pagos informales. El archivo
                contiene datos laborales sensibles (DNI/CUIL/haberes): resguardar con acceso
                restringido.
              </span>
            </div>
            {msg && (
              <div className="tone-success rounded px-3 py-2 text-xs font-medium">{msg}</div>
            )}
          </div>

          <div className="subcard-classic p-4 space-y-3">
            <div className="font-semibold text-sm inline-flex items-center gap-2">
              <Upload className="w-4 h-4 text-[var(--brand-primary)]" /> Importar Planilla Excel
              Histórica (.xlsx)
            </div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void leerArchivoExcel(e.target.files?.[0])}
              className="input-classic w-full text-xs py-2"
            />
            {previewImport && (
              <div className="tone-brand rounded-md p-3 text-xs space-y-2">
                <div>
                  Hojas: {previewImport.hojasDetectadas.join(', ')} · Detectados:{' '}
                  <strong>{previewImport.cheques.length} cheques</strong> y{' '}
                  <strong>{previewImport.gastos.length} gastos</strong>.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const defaultRubro = state.rubros[0].id;
                    importarDatosHistoricos({
                      cheques: previewImport.cheques.map((c) => ({
                        tipo: c.tipo,
                        formato: c.formato,
                        ambito: 'empresa',
                        numero: c.numero,
                        origenContraparte: c.contraparte,
                        fechaEmision: c.fechaPago,
                        fechaPago: c.fechaPago,
                        montoCentavos: c.montoCentavos,
                        estado: 'pendiente',
                      })),
                      gastos: previewImport.gastos.map((g) => ({
                        fecha: g.fecha,
                        rubroId:
                          state.rubros.find((r) =>
                            r.nombre.toLowerCase().includes(g.rubroNombre.toLowerCase()),
                          )?.id ?? defaultRubro,
                        ambito: g.ambito,
                        proveedor: g.proveedor,
                        tipoComprobante: 'Importado Excel',
                        medioPago: 'Histórico',
                        montoCentavos: g.montoCentavos,
                      })),
                    });
                    setMsg('Datos históricos importados correctamente.');
                    setPreviewImport(null);
                  }}
                  className="btn-classic btn-success min-h-0 py-1.5 px-3 text-xs"
                >
                  Confirmar importación
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-classic">
              Historial Rotativo (últimos 31 días: {state.backups.length})
            </div>
            {state.backups.map((b) => (
              <div
                key={b.id}
                className="subcard-classic p-2.5 text-xs font-mono-tabular flex justify-between"
              >
                <span>{b.nombreArchivo}</span>
                <span className="text-muted-classic">
                  {b.fecha} · {b.registrosTotales} reg. ({b.origen})
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
