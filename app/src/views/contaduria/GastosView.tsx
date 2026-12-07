import React, { useState } from 'react';
import { Eye, FileSpreadsheet, Plus, Repeat } from 'lucide-react';
import { formatearMonedaARS, pesosACentavos } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import {
  parsearCsvArcaComprobantes,
  type ComprobanteArcaParseado,
} from '../../services/excelBackupService';
import { comprimirImagenCliente } from '../../services/fotoCompressionService';
import { guardarFotoEnIndexedDb } from '../../services/indexedDbFotoService';
import { Ficha360Modal, type Ficha360Target } from '../../components/modals/Ficha360Modal';

export const GastosView: React.FC = () => {
  const { state, mesActivo, fechaOperativa, agregarGasto, generarGastosFijosMes } = useSereno();
  const [filtroAmbito, setFiltroAmbito] = useState<'todos' | 'empresa' | 'personal'>('todos');
  const [ambito, setAmbito] = useState<'empresa' | 'personal'>('empresa');
  const [rubroId, setRubroId] = useState(state.rubros[0]?.id ?? '');
  const [camionId, setCamionId] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [tipoComprobante, setTipoComprobante] = useState('Factura A');
  const [numeroComprobante, setNumeroComprobante] = useState('');
  const [medioPago, setMedioPago] = useState('Transferencia');
  const [montoPesos, setMontoPesos] = useState('');
  const [fotoUrl, setFotoUrl] = useState<string | undefined>();
  const [chequesEndosadosIds, setChequesEndosadosIds] = useState<string[]>([]);
  const [drillDown, setDrillDown] = useState<Ficha360Target | null>(null);

  // Importador ARCA CSV
  const [csvArca, setCsvArca] = useState('');
  const [previewArca, setPreviewArca] = useState<ComprobanteArcaParseado[]>([]);
  const [msgFijos, setMsgFijos] = useState<string | null>(null);

  const rubrosFiltrados = state.rubros.filter((r) => r.ambito === ambito);
  const rubroActual = state.rubros.find((r) => r.id === rubroId);

  // F8: Cheques recibidos de terceros en cartera disponibles para endosar
  const chequesEndosables = state.cheques.filter(
    (c) => c.tipo === 'recibido' && c.estado === 'pendiente',
  );

  const totalEndosadoCentavos = chequesEndosables
    .filter((c) => chequesEndosadosIds.includes(c.id))
    .reduce((acc, c) => acc + c.montoCentavos, 0);

  const toggleChequeEndoso = (chequeId: string) => {
    setChequesEndosadosIds((prev) => {
      const next = prev.includes(chequeId)
        ? prev.filter((id) => id !== chequeId)
        : [...prev, chequeId];
      const suma = chequesEndosables
        .filter((c) => next.includes(c.id))
        .reduce((acc, c) => acc + c.montoCentavos, 0);
      if (suma > 0) setMontoPesos(String(suma / 100));
      return next;
    });
  };

  const guardarGasto = (e: React.FormEvent) => {
    e.preventDefault();
    const montoCentavos = pesosACentavos(Number(montoPesos) || 0);
    if (!proveedor.trim() || montoCentavos <= 0) return;
    if (rubroActual?.requiereCamion && !camionId) return;

    agregarGasto(
      {
        fecha: fechaOperativa,
        rubroId,
        ambito,
        camionId: camionId || undefined,
        proveedor: proveedor.trim(),
        tipoComprobante,
        numeroComprobante: numeroComprobante.trim(),
        medioPago,
        montoCentavos,
        fotoUrl,
      },
      medioPago === 'Cheque / e-Cheq' ? chequesEndosadosIds : [],
    );
    setProveedor('');
    setMontoPesos('');
    setNumeroComprobante('');
    setFotoUrl(undefined);
    setChequesEndosadosIds([]);
  };

  const gastosVisibles = state.gastos.filter(
    (g) => filtroAmbito === 'todos' || g.ambito === filtroAmbito,
  );
  const rubroMap = new Map(state.rubros.map((r) => [r.id, r]));
  const camMap = new Map(state.camiones.map((c) => [c.id, c.patente]));

  return (
    <div className="space-y-5">
      {/* Banner Gastos Fijos Mensuales */}
      <div className="card-classic p-4 border-l-4 border-l-[var(--brand-primary)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-sm inline-flex items-center gap-1.5">
            <Repeat className="w-4 h-4 text-[var(--brand-primary)]" /> Gastos Fijos y Cuotas
            Recurrentes ({mesActivo})
          </div>
          <div className="text-xs text-muted-classic">
            Seguros, plan de pagos, alquiler de cisterna y servicios personales del período activo.
          </div>
          {msgFijos && (
            <div className="text-xs text-[var(--success-text)] font-semibold mt-1">{msgFijos}</div>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            const cant = generarGastosFijosMes(mesActivo);
            setMsgFijos(
              cant > 0
                ? `Se generaron ${cant} gastos fijos del mes ${mesActivo}.`
                : `Los gastos fijos de ${mesActivo} ya fueron generados.`,
            );
          }}
          className="btn-classic btn-secondary text-xs"
        >
          Generar gastos fijos ({mesActivo})
        </button>
      </div>

      {/* Formulario Nuevo Gasto */}
      <form onSubmit={guardarGasto} className="card-classic p-5 space-y-3">
        <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
          <Plus className="w-4 h-4 text-[var(--brand-primary)]" /> Registrar Gasto y Foto de
          Comprobante
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            aria-label="Ámbito del gasto"
            value={ambito}
            onChange={(e) => {
              const amb = e.target.value as 'empresa' | 'personal';
              setAmbito(amb);
              const firstRub = state.rubros.find((r) => r.ambito === amb);
              if (firstRub) setRubroId(firstRub.id);
            }}
            className="input-classic"
          >
            <option value="empresa">Ámbito: Empresa</option>
            <option value="personal">Ámbito: Personal</option>
          </select>

          <select
            aria-label="Rubro del gasto"
            value={rubroId}
            onChange={(e) => setRubroId(e.target.value)}
            className="input-classic"
          >
            {rubrosFiltrados.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
          </select>

          <select
            aria-label="Camión imputado"
            value={camionId}
            onChange={(e) => setCamionId(e.target.value)}
            required={Boolean(rubroActual?.requiereCamion)}
            className="input-classic"
          >
            <option value="">
              {rubroActual?.requiereCamion ? 'Camión obligatorio *' : 'Sin camión (general)'}
            </option>
            {state.camiones.map((c) => (
              <option key={c.id} value={c.id}>
                {c.patente} — {c.modelo}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Proveedor"
            value={proveedor}
            onChange={(e) => setProveedor(e.target.value)}
            className="input-classic"
          />
          <select
            aria-label="Tipo comprobante"
            value={tipoComprobante}
            onChange={(e) => setTipoComprobante(e.target.value)}
            className="input-classic"
          >
            <option>Factura A</option>
            <option>Factura B</option>
            <option>Factura C / Ticket</option>
            <option>Recibo sin IVA</option>
          </select>
          <input
            type="text"
            placeholder="N.º Comprobante"
            value={numeroComprobante}
            onChange={(e) => setNumeroComprobante(e.target.value)}
            className="input-classic font-mono-tabular"
          />
          <select
            aria-label="Medio de pago"
            value={medioPago}
            onChange={(e) => {
              setMedioPago(e.target.value);
              if (e.target.value !== 'Cheque / e-Cheq') setChequesEndosadosIds([]);
            }}
            className="input-classic"
          >
            <option>Transferencia</option>
            <option>Cheque / e-Cheq</option>
            <option>Efectivo</option>
            <option>Tarjeta</option>
          </select>
          <input
            type="number"
            placeholder="Importe $"
            value={montoPesos}
            onChange={(e) => setMontoPesos(e.target.value)}
            className="input-classic font-mono-tabular"
          />
        </div>

        {/* F8: Selector de Cheques en Cartera para Endosar */}
        {medioPago === 'Cheque / e-Cheq' && (
          <div className="subcard-classic p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-secondary-classic">
                Endosar cheque recibido en cartera (opcional):
              </span>
              {totalEndosadoCentavos > 0 && (
                <span className="font-mono-tabular font-bold text-[var(--brand-soft-text)]">
                  Total endosado: {formatearMonedaARS(totalEndosadoCentavos)}
                </span>
              )}
            </div>
            {chequesEndosables.length === 0 ? (
              <div className="text-xs text-muted-classic">
                No hay cheques recibidos pendientes disponibles para endosar.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {chequesEndosables.map((ch) => {
                  const marcado = chequesEndosadosIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleChequeEndoso(ch.id)}
                      className={`px-3 py-1.5 rounded-md border text-xs font-mono-tabular cursor-pointer transition ${
                        marcado ? 'tone-brand font-semibold' : 'card-classic hover:bg-[var(--bg-muted)]'
                      }`}
                    >
                      {marcado ? '✓ ' : ''}
                      Cheque {ch.numero} · {ch.origenContraparte} (
                      {formatearMonedaARS(ch.montoCentavos)})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="space-y-1">
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  const comp = await comprimirImagenCliente(f);
                  setFotoUrl(await guardarFotoEnIndexedDb(comp.dataUrl, 'gasto'));
                }
              }}
              className="text-xs"
            />
            <p className="text-[11px] text-muted-classic">
              La foto digital agiliza el control; conservá siempre la factura o comprobante físico
              original para archivo contable/impositivo.
            </p>
          </div>
          <button type="submit" className="btn-classic btn-primary text-xs">
            Guardar gasto
          </button>
        </div>
      </form>

      {/* Importador ARCA "Mis Comprobantes" */}
      <div className="card-classic p-5 space-y-3">
        <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-[var(--brand-primary)]" /> Importar
          Comprobantes ARCA (CSV / Mis Comprobantes)
        </h3>
        <textarea
          rows={3}
          value={csvArca}
          onChange={(e) => setCsvArca(e.target.value)}
          placeholder="Pegá CSV de ARCA (Fecha;Tipo;PuntoVenta;Nro;...;CUIT;Denominacion;Total)"
          className="input-classic w-full font-mono-tabular text-xs"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPreviewArca(parsearCsvArcaComprobantes(csvArca))}
            className="btn-classic btn-secondary text-xs"
          >
            Previsualizar CSV ARCA
          </button>
          {previewArca.length > 0 && (
            <button
              type="button"
              onClick={() => {
                for (const item of previewArca) {
                  const r =
                    state.rubros.find((rb) => rb.ambito === item.ambitoSugerido) ?? state.rubros[0];
                  agregarGasto({
                    fecha: item.fecha,
                    rubroId: r.id,
                    ambito: item.ambitoSugerido,
                    proveedor: item.denominacion,
                    cuitProveedor: item.cuit,
                    tipoComprobante: item.tipoComprobante,
                    numeroComprobante: item.numeroComprobante,
                    medioPago: 'A confirmar',
                    montoCentavos: item.montoCentavos,
                  });
                }
                setPreviewArca([]);
                setCsvArca('');
              }}
              className="btn-classic btn-success text-xs"
            >
              Confirmar importación ({previewArca.length})
            </button>
          )}
        </div>
      </div>

      {/* Tabla de Erogaciones con Drill-Down */}
      <div className="card-classic overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-[var(--border-default)] flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-bold">
            Erogaciones Registradas ({gastosVisibles.length})
          </h3>
          <div className="flex gap-1.5">
            {(['todos', 'empresa', 'personal'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFiltroAmbito(f)}
                className={`btn-classic min-h-0 py-1 px-3 text-xs uppercase ${
                  filtroAmbito === f ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <table className="table-classic">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Proveedor / Rubro</th>
              <th>Comprobante / Pago</th>
              <th className="text-right">Importe</th>
              <th className="text-right">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {gastosVisibles.map((g) => (
              <tr key={g.id}>
                <td className="font-mono-tabular text-xs text-muted-classic">{g.fecha}</td>
                <td>
                  <div className="font-semibold text-sm">{g.proveedor}</div>
                  <div className="text-xs text-muted-classic">
                    {rubroMap.get(g.rubroId)?.nombre} · [{g.ambito}] ·{' '}
                    {g.camionId ? `Camión ${camMap.get(g.camionId)}` : 'General'}
                  </div>
                </td>
                <td className="text-xs font-mono-tabular">
                  {g.tipoComprobante} {g.numeroComprobante}
                  <div className="text-muted-classic">{g.medioPago}</div>
                </td>
                <td className="text-right font-mono-tabular font-bold">
                  {formatearMonedaARS(g.montoCentavos)}
                </td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() => setDrillDown({ tipo: 'gasto', id: g.id })}
                    className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
                  >
                    <Eye className="w-3.5 h-3.5" /> Ver comprobante
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {drillDown && <Ficha360Modal target={drillDown} onClose={() => setDrillDown(null)} />}
    </div>
  );
};
