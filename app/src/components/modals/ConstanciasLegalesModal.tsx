import React, { useState } from 'react';
import { FileText, Printer, ShieldCheck, X } from 'lucide-react';
import { centavosAPesos, formatearMonedaARS, pesosACentavos, type Centavos } from '@sereno/core';
import type { Empleado } from '../../types/models';

export interface DetalleDescuentoConstancia {
  concepto: string;
  montoTotalCentavos: Centavos;
  cantidadCuotas: number;
  cuotaMensualCentavos: Centavos;
}

interface ConstanciasLegalesModalProps {
  empleado: Empleado;
  tipoInicial?: 'vial_pin' | 'descuento_lct';
  detalleDescuento?: DetalleDescuentoConstancia;
  onClose: () => void;
}

/**
 * Genera constancias legales listas para imprimir (A4) y archivar firmadas en papel:
 * 1) Uso de herramienta digital, seguridad vial (Ley 24.449), PIN y privacidad (Ley 25.326).
 * 2) Autorización escrita de descuento/reintegro por mutuales o adelantos (Arts. 130–133 LCT).
 */
export const ConstanciasLegalesModal: React.FC<ConstanciasLegalesModalProps> = ({
  empleado,
  tipoInicial = 'vial_pin',
  detalleDescuento,
  onClose,
}) => {
  const [tipo, setTipo] = useState<'vial_pin' | 'descuento_lct'>(tipoInicial);
  const [concepto, setConcepto] = useState(
    detalleDescuento?.concepto ?? 'Préstamo de Mutual / Adelanto con garantía empresarial',
  );
  const [montoTotalPesos, setMontoTotalPesos] = useState(
    detalleDescuento ? String(centavosAPesos(detalleDescuento.montoTotalCentavos)) : '300000',
  );
  const [cuotas, setCuotas] = useState(
    detalleDescuento ? String(detalleDescuento.cantidadCuotas) : '6',
  );

  const hoy = new Date().toLocaleDateString('es-AR');
  const montoTotalCentavos = pesosACentavos(Number(montoTotalPesos) || 0);
  const cantidadCuotas = Math.max(1, Number(cuotas) || 1);
  const cuotaEstimadaCentavos =
    detalleDescuento &&
    montoTotalCentavos === detalleDescuento.montoTotalCentavos &&
    cantidadCuotas === detalleDescuento.cantidadCuotas
      ? detalleDescuento.cuotaMensualCentavos
      : Math.round(montoTotalCentavos / cantidadCuotas);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Constancias Legales — ${empleado.nombre}`}
    >
      <div className="card-classic w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)] no-print">
          <div>
            <h2 className="font-heading text-lg font-bold inline-flex items-center gap-2">
              <FileText className="w-5 h-5 text-[var(--brand-primary)]" /> Constancias Legales para
              Firma en Papel
            </h2>
            <p className="text-xs text-muted-classic font-mono-tabular">
              {empleado.nombre} · DNI {empleado.dni} · CUIL {empleado.cuil}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-classic btn-primary min-h-0 py-1.5 px-3 text-xs"
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir / Guardar PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar constancias legales"
              className="btn-classic btn-secondary min-h-0 p-1.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 pt-3 flex flex-wrap gap-2 border-b border-[var(--border-default)] pb-3 no-print">
          <button
            type="button"
            onClick={() => setTipo('vial_pin')}
            className={`btn-classic min-h-0 py-1.5 px-3 text-xs ${
              tipo === 'vial_pin' ? 'btn-primary' : 'btn-secondary'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Uso Digital, PIN y Seguridad Vial (Ley 24.449)
          </button>
          <button
            type="button"
            onClick={() => setTipo('descuento_lct')}
            className={`btn-classic min-h-0 py-1.5 px-3 text-xs ${
              tipo === 'descuento_lct' ? 'btn-primary' : 'btn-secondary'
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> Autorización Descuento / Mutual (Arts. 130–133 LCT)
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {tipo === 'descuento_lct' && (
            <div className="subcard-classic p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs no-print">
              <label className="space-y-1 sm:col-span-3">
                <span className="font-semibold block text-secondary-classic">
                  Concepto / Mutual / Adelanto
                </span>
                <input
                  type="text"
                  value={concepto}
                  onChange={(e) => setConcepto(e.target.value)}
                  className="input-classic w-full"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block text-secondary-classic">Importe total ($)</span>
                <input
                  type="number"
                  value={montoTotalPesos}
                  onChange={(e) => setMontoTotalPesos(e.target.value)}
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block text-secondary-classic">Cuotas</span>
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={cuotas}
                  onChange={(e) => setCuotas(e.target.value)}
                  className="input-classic w-full font-mono-tabular"
                />
              </label>
              <div className="subcard-classic p-2 flex flex-col justify-center font-mono-tabular">
                <span className="text-muted-classic">Cuota mensual aprox.</span>
                <strong>{formatearMonedaARS(cuotaEstimadaCentavos)}</strong>
              </div>
            </div>
          )}

          {/* Hoja imprimible A4 */}
          <article className="bg-white text-slate-900 border border-slate-300 rounded-md p-6 space-y-4 text-sm leading-relaxed">
            <div className="border-b border-slate-300 pb-3 flex justify-between items-start gap-4">
              <div>
                <h3 className="font-bold text-base uppercase tracking-tight">
                  Transporte Sereno — Documentación Interna de Personal
                </h3>
                <p className="text-xs text-slate-600">
                  Porteña, Provincia de Córdoba · Fecha de emisión: {hoy}
                </p>
              </div>
              <span className="text-xs font-mono border border-slate-400 px-2 py-0.5 rounded">
                ARCHIVO LEGAJO
              </span>
            </div>

            {tipo === 'vial_pin' ? (
              <div className="space-y-3 text-xs leading-relaxed">
                <h4 className="font-bold text-sm uppercase text-slate-900">
                  Constancia de Uso de Herramienta Digital, PIN Personal, Seguridad Vial y Protección
                  de Datos
                </h4>
                <p>
                  En Porteña (Córdoba), el Sr./Sra. <strong>{empleado.nombre}</strong>, DNI N.º{' '}
                  <strong>{empleado.dni}</strong>, CUIL <strong>{empleado.cuil}</strong>, en su
                  carácter de conductor dependiente de <strong>Transporte Sereno</strong>, deja
                  constancia de recibir acceso a la aplicación interna de partes diarios bajo las
                  siguientes condiciones obligatorias:
                </p>
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>
                    <strong>Seguridad Vial y Prohibición de Uso en Conducción (Ley 24.449):</strong>{' '}
                    queda terminantemente prohibido manipular el teléfono celular o cargar datos en
                    la aplicación mientras el vehículo se encuentre en movimiento. Todo registro o
                    fotografía de ticket deberá realizarse exclusivamente con la unidad detenida y el
                    freno de estacionamiento aplicado.
                  </li>
                  <li>
                    <strong>PIN Personal e Intransferible:</strong> la clave numérica (PIN) asignada
                    es de uso exclusivo e intransferible del trabajador y deberá ser modificada en su
                    primer ingreso. Las horas de inicio y cierre declaradas deben reflejar la
                    jornada real cumplida.
                  </li>
                  <li>
                    <strong>Guarda Obligatoria de Remitos y Comprobantes Físicos:</strong> la captura
                    fotográfica en el sistema no reemplaza la entrega de los remitos lácteos
                    firmados ni comprobantes originales de combustible/gastos en papel.
                  </li>
                  <li>
                    <strong>Naturaleza Estimativa (CCT 40/89 y LCT 20.744):</strong> las métricas de
                    kilómetros, francos y eventuales montos estimativos visibles en la aplicación
                    son informativos internos y no sustituyen el recibo de haberes oficial emitido
                    mediante el sistema contable homologado.
                  </li>
                  <li>
                    <strong>Protección de Datos Personales (Ley 25.326):</strong> la información de
                    identificación, legajo y actividad operativa será utilizada únicamente para
                    gestión laboral, logística y contable de la empresa.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs leading-relaxed">
                <h4 className="font-bold text-sm uppercase text-slate-900">
                  Autorización Expresa de Reintegro / Descuento Mensual (Arts. 130–133 LCT)
                </h4>
                <p>
                  En Porteña (Córdoba), el Sr./Sra. <strong>{empleado.nombre}</strong>, DNI N.º{' '}
                  <strong>{empleado.dni}</strong>, CUIL <strong>{empleado.cuil}</strong>, manifiesta y
                  autoriza expresamente a <strong>Transporte Sereno</strong> a computar el reintegro
                  correspondiente al concepto: <strong>{concepto}</strong>, por un capital total de{' '}
                  <strong>{formatearMonedaARS(montoTotalCentavos)}</strong> en{' '}
                  <strong>{cantidadCuotas} cuota(s)</strong> mensual(es) estimada(s) de{' '}
                  <strong>{formatearMonedaARS(cuotaEstimadaCentavos)}</strong>.
                </p>
                <p>
                  Las partes dejan constancia de que cualquier deducción practicada sobre la
                  liquidación de haberes se ajustará estrictamente a los límites legales previstos
                  por los Arts. 130, 131, 132 y 133 de la Ley de Contrato de Trabajo 20.744, sujeta a
                  validación contable en el recibo oficial emitido por el Estudio Contable /
                  Holistor. En caso de cese de la relación laboral con saldo pendiente, el trabajador
                  reconoce el saldo exigible conforme la liquidación final aplicable.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-8 pt-10 text-xs">
              <div className="border-t border-slate-400 pt-2 text-center">
                <div className="font-semibold">Firma del Trabajador</div>
                <div className="text-slate-600">
                  {empleado.nombre} · DNI {empleado.dni}
                </div>
              </div>
              <div className="border-t border-slate-400 pt-2 text-center">
                <div className="font-semibold">Por Transporte Sereno</div>
                <div className="text-slate-600">Empleador / Administración · Fecha: ___/___/_____</div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
