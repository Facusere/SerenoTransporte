import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Calculator,
  FileCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  Receipt,
  Shield,
} from 'lucide-react';
import { formatearMonedaARS } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import { AppShell, type NavItem } from '../../components/layout/AppShell';
import { AsistenteCierreMesModal } from './AsistenteCierreMesModal';
import { AuditLogModal } from './AuditLogModal';
import { BackupExcelModal } from './BackupExcelModal';
import { ChequesView } from './ChequesView';
import { ConciliacionFabricaView } from './ConciliacionFabricaView';
import { FlujoCaja30DiasPanel } from './FlujoCaja30DiasPanel';
import { GastosView } from './GastosView';
import { LiquidacionSueldosView } from './LiquidacionSueldosView';

type TabContaduria = 'resumen' | 'sueldos' | 'conciliacion' | 'cheques' | 'gastos';

export const ContaduriaDashboard: React.FC = () => {
  const { state, mesActivo } = useSereno();
  const [tab, setTab] = useState<TabContaduria>('resumen');
  const [mostrarCierre, setMostrarCierre] = useState(false);
  const [mostrarBackups, setMostrarBackups] = useState(false);
  const [mostrarAudit, setMostrarAudit] = useState(false);

  const mes = mesActivo;

  const pendientesRevision = useMemo(
    () =>
      state.partes.filter(
        (p) =>
          p.fecha.startsWith(mes) &&
          (p.estado === 'borrador' || p.estado === 'enviado' || p.estado === 'devuelto'),
      ).length,
    [state.partes, mes],
  );

  const chequesPendientesCentavos = useMemo(
    () =>
      state.cheques
        .filter((c) => c.estado === 'pendiente' && c.tipo === 'recibido')
        .reduce((acc, c) => acc + c.montoCentavos, 0),
    [state.cheques],
  );

  const egresosMesCentavos = useMemo(
    () =>
      state.gastos
        .filter((g) => g.fecha.startsWith(mes))
        .reduce((acc, g) => acc + g.montoCentavos, 0),
    [state.gastos, mes],
  );

  const cierreActual = state.cierresMensuales.find((c) => c.mes === mes);

  const navItems: NavItem[] = [
    { id: 'resumen', label: 'Resumen Financiero', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'sueldos', label: 'Sueldos y Mutuales', icon: <Calculator className="w-4 h-4" /> },
    { id: 'conciliacion', label: 'Plantas y Margen 0,2%', icon: <FileCheck2 className="w-4 h-4" /> },
    { id: 'cheques', label: 'Cheques en Cartera', icon: <Banknote className="w-4 h-4" /> },
    { id: 'gastos', label: 'Gastos y Comprobantes', icon: <Receipt className="w-4 h-4" /> },
  ];

  return (
    <AppShell
      areaLabel="Contaduría y Finanzas"
      subtituloArea="Liquidaciones teóricas y reales, conciliación láctea, cartera y cierre contable"
      navItems={navItems}
      activeNavId={tab}
      onSelectNav={(id) => setTab(id as TabContaduria)}
      extraHeaderActions={
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setMostrarBackups(true)}
            className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--brand-primary)]" /> Respaldos Excel
          </button>
          <button
            type="button"
            onClick={() => setMostrarAudit(true)}
            className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
          >
            <Shield className="w-3.5 h-3.5" /> Auditoría
          </button>
          <button
            type="button"
            onClick={() => setMostrarCierre(true)}
            className="btn-classic btn-primary min-h-0 py-1.5 px-2.5 text-xs"
          >
            <Lock className="w-3.5 h-3.5" /> Cierre de Mes
          </button>
        </div>
      }
    >
      {tab === 'resumen' && (
        <div className="space-y-5">
          {/* KPIs financieros del período */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="kpi-classic p-4">
              <div className="text-xs font-semibold text-muted-classic uppercase">
                Partes p/ cierre ({mes})
              </div>
              <div
                className={`font-mono-tabular text-2xl font-bold mt-1 ${
                  pendientesRevision > 0
                    ? 'text-[var(--warning-text)]'
                    : 'text-[var(--success-text)]'
                }`}
              >
                {pendientesRevision} pend.
              </div>
              <div className="text-xs text-muted-classic mt-0.5">
                {pendientesRevision === 0 ? 'Listo para cerrar mes' : 'Esperando aprobación'}
              </div>
            </div>

            <div className="kpi-classic p-4">
              <div className="text-xs font-semibold text-muted-classic uppercase">
                Cheques a cobrar
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-1 text-[var(--success-text)]">
                {formatearMonedaARS(chequesPendientesCentavos)}
              </div>
              <div className="text-xs text-muted-classic mt-0.5">En cartera vigente</div>
            </div>

            <div className="kpi-classic p-4">
              <div className="text-xs font-semibold text-muted-classic uppercase">
                Egresos ({mes})
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-1 text-[var(--danger-text)]">
                {formatearMonedaARS(egresosMesCentavos)}
              </div>
              <div className="text-xs text-muted-classic mt-0.5">Empresa + Personal</div>
            </div>

            <div className="kpi-classic p-4">
              <div className="text-xs font-semibold text-muted-classic uppercase">
                Estado período
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-1 uppercase">
                {cierreActual?.estado ?? 'abierto'}
              </div>
              <div className="text-xs text-muted-classic mt-0.5">
                {cierreActual?.estado === 'cerrado'
                  ? `Cerrado ${cierreActual.cerradoEn?.slice(0, 10)}`
                  : 'Operando en curso'}
              </div>
            </div>
          </div>

          <FlujoCaja30DiasPanel />
        </div>
      )}

      {tab === 'sueldos' && <LiquidacionSueldosView />}
      {tab === 'conciliacion' && <ConciliacionFabricaView />}
      {tab === 'cheques' && <ChequesView />}
      {tab === 'gastos' && <GastosView />}

      {mostrarCierre && (
        <AsistenteCierreMesModal mes={mes} onClose={() => setMostrarCierre(false)} />
      )}
      {mostrarBackups && (
        <BackupExcelModal mes={mes} onClose={() => setMostrarBackups(false)} />
      )}
      {mostrarAudit && <AuditLogModal onClose={() => setMostrarAudit(false)} />}
    </AppShell>
  );
};
