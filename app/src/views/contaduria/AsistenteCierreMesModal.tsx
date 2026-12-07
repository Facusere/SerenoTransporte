import React, { useMemo, useState } from 'react';
import { AlertOctagon, CheckCircle2, Lock, Unlock, X } from 'lucide-react';
import { formatearMonedaARS } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import {
  construirResumenLiquidacionesParaExcel,
  descargarLibroExcel,
  generarLibroBackupExcel,
} from '../../services/excelBackupService';

interface AsistenteCierreMesModalProps {
  mes: string;
  onClose: () => void;
}

/**
 * Asistente guiado de cierre mensual en 4 pasos.
 * Exige 0 partes sin aprobar antes de bloquear el período y genera respaldo Excel automático.
 */
export const AsistenteCierreMesModal: React.FC<AsistenteCierreMesModalProps> = ({
  mes,
  onClose,
}) => {
  const {
    state,
    fechaOperativa,
    cerrarMesContable,
    reabrirMesContable,
    registrarBackupHistorial,
  } = useSereno();

  const [motivoReapertura, setMotivoReapertura] = useState('');
  const [incluirSoloEmpresa, setIncluirSoloEmpresa] = useState(true);
  const [resultado, setResultado] = useState<{ ok: boolean; mensaje: string } | null>(null);

  const partesMes = state.partes.filter((p) => p.fecha.startsWith(mes));
  const sinRevisar = partesMes.filter(
    (p) => p.estado === 'borrador' || p.estado === 'enviado' || p.estado === 'devuelto',
  );
  const escalaVigente = state.escalas.some((e) => e.mes === mes);
  const cierre = state.cierresMensuales.find((c) => c.mes === mes);
  const estaCerrado = cierre?.estado === 'cerrado';

  const resumenSueldos = useMemo(
    () => construirResumenLiquidacionesParaExcel(state, mes),
    [state, mes],
  );
  const totalNetoHolistorCentavos = resumenSueldos.reduce(
    (acc, r) => acc + r.recibo.netoTeoricoCentavos,
    0,
  );
  const totalPagoRealCentavos = resumenSueldos.reduce(
    (acc, r) => acc + r.pagoRealCentavos,
    0,
  );
  const plantasConciliadas = state.empresas.filter((em) =>
    state.liquidacionesFabrica.some((l) => l.mes === mes && l.empresaId === em.id && l.conciliada),
  ).length;

  const ejecutarCierre = () => {
    const res = cerrarMesContable(mes);
    setResultado(res);
    if (res.ok) {
      // F3: Poblar pestaña Sueldos al generar respaldo de cierre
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
        liquidacionesResumen: resumenSueldos,
        alcance: 'completo',
      });
      descargarLibroExcel(workbook, nombreArchivo);
      registrarBackupHistorial({
        fecha: fechaOperativa,
        nombreArchivo,
        hojas: 7,
        registrosTotales,
        origen: 'cierre_mes',
      });

      if (incluirSoloEmpresa) {
        const contable = generarLibroBackupExcel({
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
          liquidacionesResumen: resumenSueldos,
          alcance: 'solo_empresa',
        });
        descargarLibroExcel(contable.workbook, contable.nombreArchivo);
        registrarBackupHistorial({
          fecha: fechaOperativa,
          nombreArchivo: contable.nombreArchivo,
          hojas: 7,
          registrosTotales: contable.registrosTotales,
          origen: 'cierre_mes',
        });
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Asistente cierre de mes ${mes}`}
    >
      <div className="card-classic w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <h2 className="font-heading text-lg font-bold">
            Asistente de Cierre de Mes ({mes})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar asistente"
            className="btn-classic btn-secondary min-h-0 p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="space-y-2.5 text-sm">
            <div
              className={`p-3.5 rounded-md flex items-center justify-between gap-2 ${
                sinRevisar.length === 0 ? 'tone-success' : 'tone-danger'
              }`}
            >
              <span>
                <strong>Paso 1 · Partes revisados por Dirección:</strong>{' '}
                {sinRevisar.length === 0
                  ? 'Todos los partes del período están aprobados.'
                  : `Quedan ${sinRevisar.length} parte(s) sin aprobar (borrador / enviado / devuelto).`}
              </span>
              {sinRevisar.length === 0 ? (
                <CheckCircle2 className="w-5 h-5 shrink-0" />
              ) : (
                <AlertOctagon className="w-5 h-5 shrink-0" />
              )}
            </div>

            <div
              className={`p-3.5 rounded-md flex items-center justify-between gap-2 ${
                escalaVigente ? 'tone-success' : 'tone-warning'
              }`}
            >
              <span>
                <strong>Paso 2 · Escala salarial FEDCAM {mes}:</strong>{' '}
                {escalaVigente ? 'Cargada y vigente.' : 'Se utilizará la última escala disponible.'}
              </span>
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            </div>

            <div className="subcard-classic p-3.5 space-y-1">
              <div>
                <strong>Paso 3 · Control mensual margen {state.parametros.margenErrorPct}%:</strong>{' '}
                calculado sobre {partesMes.length} parte(s) del período · Criterio S40:{' '}
                <strong className="uppercase">{state.parametros.modoCalculoMargen}</strong> (
                {formatearMonedaARS(state.parametros.valorLecheCentavos)}/L).
              </div>
              <div className="text-xs text-muted-classic">
                Plantas con liquidación conciliada: {plantasConciliadas} / {state.empresas.length}.
              </div>
            </div>

            <div className="subcard-classic p-3.5 space-y-1.5">
              <div>
                <strong>Paso 4 · Backup Excel multi-hoja automático:</strong> se descarga con la hoja
                Sueldos completa y se archiva al confirmar el bloqueo del mes.
              </div>
              <label className="flex items-center gap-2 text-xs text-secondary-classic cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={incluirSoloEmpresa}
                  onChange={(e) => setIncluirSoloEmpresa(e.target.checked)}
                />
                Descargar también Excel filtrado <strong>Solo Empresa (Estudio Contable)</strong>
              </label>
            </div>

            <div className="subcard-classic p-3.5 text-xs space-y-1">
              <div className="font-semibold text-primary-classic">
                Control de Piloto en Paralelo (Recibo Teórico Holistor vs. Pago Real)
              </div>
              <div className="flex flex-wrap justify-between gap-2 font-mono-tabular">
                <span>
                  Neto Teórico Holistor ({resumenSueldos.length} choferes):{' '}
                  <strong>{formatearMonedaARS(totalNetoHolistorCentavos)}</strong>
                </span>
                <span>
                  Pago Real estimado:{' '}
                  <strong>{formatearMonedaARS(totalPagoRealCentavos)}</strong>
                </span>
              </div>
              <div className="text-muted-classic">
                Cotejar al centavo el Neto Teórico antes de emitir recibos oficiales en Holistor.
              </div>
            </div>
          </div>

          {resultado && (
            <div
              role="alert"
              className={`p-3 rounded-md text-xs font-semibold ${
                resultado.ok ? 'tone-success' : 'tone-danger'
              }`}
            >
              {resultado.mensaje}
            </div>
          )}

          {!estaCerrado ? (
            <button type="button" onClick={ejecutarCierre} className="btn-classic btn-primary w-full">
              <Lock className="w-4 h-4" /> Ejecutar Cierre y Bloquear Mes {mes}
            </button>
          ) : (
            <div className="tone-warning rounded-md p-3.5 space-y-2.5">
              <div className="text-xs font-semibold">
                Mes cerrado el {cierre?.cerradoEn?.slice(0, 10)}. Para reabrir ingresá el motivo
                auditado:
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={motivoReapertura}
                  onChange={(e) => setMotivoReapertura(e.target.value)}
                  placeholder="Motivo de reapertura"
                  className="input-classic flex-1 text-sm"
                />
                <button
                  type="button"
                  disabled={!motivoReapertura.trim()}
                  onClick={() => {
                    reabrirMesContable(mes, motivoReapertura.trim());
                    setResultado({ ok: true, mensaje: `Mes ${mes} reabierto.` });
                  }}
                  className="btn-classic btn-secondary text-xs"
                >
                  <Unlock className="w-4 h-4" /> Reabrir mes
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
