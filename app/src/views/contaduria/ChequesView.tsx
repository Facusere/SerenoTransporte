import React, { useState } from 'react';
import { Banknote, Plus, RefreshCw } from 'lucide-react';
import { diasEntreFechasIso, formatearMonedaARS, pesosACentavos } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import type { ChequeRegistro } from '../../types/models';

export const ChequesView: React.FC = () => {
  const { state, fechaOperativa, agregarCheque, actualizarEstadoCheque } = useSereno();
  const hoyIso = fechaOperativa;

  const [tipo, setTipo] = useState<'emitido' | 'recibido'>('emitido');
  const [formato, setFormato] = useState<'fisico' | 'echeq'>('echeq');
  const [ambito, setAmbito] = useState<'empresa' | 'personal'>('empresa');
  const [numero, setNumero] = useState('');
  const [banco, setBanco] = useState('Banco Nación');
  const [contraparte, setContraparte] = useState('');
  const [concepto, setConcepto] = useState('');
  const [fechaPago, setFechaPago] = useState(fechaOperativa);
  const [montoPesos, setMontoPesos] = useState('');
  const [reemplazarId, setReemplazarId] = useState<string | null>(null);

  const crearCheque = (e: React.FormEvent) => {
    e.preventDefault();
    const montoCentavos = pesosACentavos(Number(montoPesos) || 0);
    if (!numero.trim() || !contraparte.trim() || montoCentavos <= 0) return;

    agregarCheque({
      tipo,
      formato,
      ambito,
      numero: numero.trim(),
      banco: banco.trim(),
      origenContraparte: contraparte.trim(),
      concepto: concepto.trim() || (reemplazarId ? 'Reposición de cheque rechazado' : ''),
      fechaEmision: hoyIso,
      fechaPago,
      montoCentavos,
      estado: 'pendiente',
    });

    if (reemplazarId) {
      const recien = state.cheques[0]?.id;
      actualizarEstadoCheque(reemplazarId, 'rechazado', recien);
      setReemplazarId(null);
    }

    setNumero('');
    setContraparte('');
    setConcepto('');
    setMontoPesos('');
  };

  const pendientesOrdenados = [...state.cheques].sort((a, b) =>
    a.fechaPago.localeCompare(b.fechaPago),
  );

  return (
    <div className="space-y-5">
      <form onSubmit={crearCheque} className="card-classic p-5 space-y-3">
        <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
          <Plus className="w-4 h-4 text-[var(--brand-primary)]" />{' '}
          {reemplazarId ? 'Cargar Cheque de Reemplazo' : 'Registrar Cheque Físico / e-Cheq'}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <select
            aria-label="Tipo de cheque"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as 'emitido' | 'recibido')}
            className="input-classic"
          >
            <option value="emitido">Emitido (por salir)</option>
            <option value="recibido">Recibido (por entrar / cartera)</option>
          </select>
          <select
            aria-label="Formato de cheque"
            value={formato}
            onChange={(e) => setFormato(e.target.value as 'fisico' | 'echeq')}
            className="input-classic"
          >
            <option value="echeq">e-Cheq</option>
            <option value="fisico">Físico</option>
          </select>
          <select
            aria-label="Ámbito de cheque"
            value={ambito}
            onChange={(e) => setAmbito(e.target.value as 'empresa' | 'personal')}
            className="input-classic"
          >
            <option value="empresa">Empresa</option>
            <option value="personal">Personal</option>
          </select>
          <input
            type="date"
            aria-label="Fecha de cobro o pago"
            value={fechaPago}
            onChange={(e) => setFechaPago(e.target.value)}
            className="input-classic font-mono-tabular"
          />
          <input
            type="text"
            placeholder="N.º de cheque"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            className="input-classic font-mono-tabular"
          />
          <input
            type="text"
            placeholder="Origen / Proveedor"
            value={contraparte}
            onChange={(e) => setContraparte(e.target.value)}
            className="input-classic"
          />
          <input
            type="text"
            placeholder="Banco (opcional)"
            value={banco}
            onChange={(e) => setBanco(e.target.value)}
            className="input-classic"
          />
          <input
            type="number"
            placeholder="Monto $"
            value={montoPesos}
            onChange={(e) => setMontoPesos(e.target.value)}
            className="input-classic font-mono-tabular"
          />
        </div>
        <button type="submit" className="btn-classic btn-primary text-xs">
          Guardar cheque en agenda
        </button>
      </form>

      <div className="card-classic overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-[var(--border-default)] flex items-center justify-between">
          <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
            <Banknote className="w-4 h-4 text-[var(--brand-primary)]" /> Cartera y Agenda de
            Cheques ({pendientesOrdenados.length})
          </h3>
        </div>
        <table className="table-classic">
          <thead>
            <tr>
              <th>Movimiento / N.º</th>
              <th>Contraparte</th>
              <th>Fecha Pago</th>
              <th>Estado</th>
              <th className="text-right">Importe</th>
              <th className="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {pendientesOrdenados.map((ch: ChequeRegistro) => {
              const dias = diasEntreFechasIso(hoyIso, ch.fechaPago);
              const esUrgente = ch.estado === 'pendiente' && dias >= 0 && dias <= 7;
              const reemplazo = ch.chequeReemplazoId
                ? state.cheques.find((x) => x.id === ch.chequeReemplazoId)
                : null;

              const badgeTone =
                ch.estado === 'rechazado'
                  ? 'tone-danger'
                  : ch.estado === 'cobrado'
                    ? 'tone-success'
                    : ch.estado === 'endosado'
                      ? 'tone-brand'
                      : esUrgente
                        ? 'tone-warning'
                        : 'subcard-classic';

              return (
                <tr key={ch.id}>
                  <td>
                    <div className="font-semibold text-sm">
                      {ch.tipo === 'recibido' ? 'ENTRA' : 'SALE'} · {ch.numero} ({ch.formato})
                    </div>
                    <div className="text-xs text-muted-classic">
                      {ch.banco || 'Sin banco'} · [{ch.ambito}]
                    </div>
                    {reemplazo && (
                      <div className="text-xs font-medium text-[var(--success-text)]">
                        Repuesto por {reemplazo.numero}
                      </div>
                    )}
                    {ch.gastoVinculadoId && (
                      <div className="text-xs font-medium text-[var(--brand-soft-text)]">
                        Endosado en gasto {ch.gastoVinculadoId}
                      </div>
                    )}
                  </td>
                  <td className="font-medium">{ch.origenContraparte}</td>
                  <td className="font-mono-tabular text-xs">
                    {ch.fechaPago}
                    <div className="text-muted-classic">
                      {dias >= 0 ? `en ${dias}d` : `hace ${Math.abs(dias)}d`}
                    </div>
                  </td>
                  <td>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono-tabular font-semibold uppercase ${badgeTone}`}
                    >
                      {ch.estado}
                    </span>
                  </td>
                  <td className="text-right font-mono-tabular font-bold">
                    {formatearMonedaARS(ch.montoCentavos)}
                  </td>
                  <td className="text-right">
                    {ch.estado === 'pendiente' && (
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => actualizarEstadoCheque(ch.id, 'cobrado')}
                          className="btn-classic btn-success min-h-0 py-1 px-2.5 text-xs"
                        >
                          Cobrado/Pagado
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            actualizarEstadoCheque(ch.id, 'rechazado');
                            setReemplazarId(ch.id);
                            setContraparte(ch.origenContraparte);
                            setMontoPesos(String(ch.montoCentavos / 100));
                          }}
                          className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs text-[var(--danger-text)]"
                        >
                          <RefreshCw className="w-3 h-3" /> Rechazado
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
