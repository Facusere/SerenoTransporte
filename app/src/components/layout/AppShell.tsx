import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { sumarMesesIso } from '@sereno/core';
import { useSereno } from '../../store/serenoStore';
import { CambiarPinInicialModal } from '../modals/CambiarPinInicialModal';

export interface NavItem {
  id: string;
  label: string;
  badge?: number | string;
  icon: React.ReactNode;
}

interface AppShellProps {
  areaLabel: string;
  subtituloArea: string;
  navItems: NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  extraHeaderActions?: React.ReactNode;
  extraSidebarFooter?: React.ReactNode;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  areaLabel,
  subtituloArea,
  navItems,
  activeNavId,
  onSelectNav,
  extraHeaderActions,
  extraSidebarFooter,
  children,
}) => {
  const {
    perfilActual,
    temaOscuro,
    toggleTema,
    mesActivo,
    setMesActivo,
    online,
    colaOffline,
    estadoSync,
    sincronizarAhora,
    cerrarSesion,
  } = useSereno();

  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [mostrarCambiarPin, setMostrarCambiarPin] = useState(false);

  const navActivoObj = navItems.find((n) => n.id === activeNavId);

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Marca */}
      <div className="px-4 py-4 border-b border-[var(--border-default)] flex items-center gap-3">
        <div className="w-9 h-9 rounded-md bg-[var(--brand-primary)] text-white flex items-center justify-center shrink-0">
          <Truck className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="font-heading font-bold text-base leading-tight truncate">
            Transporte Sereno
          </div>
          <div className="text-xs text-muted-classic truncate">{areaLabel}</div>
        </div>
      </div>

      {/* Navegación */}
      <nav aria-label={`Navegación ${areaLabel}`} className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const active = item.id === activeNavId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectNav(item.id);
                setMenuMovilAbierto(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition cursor-pointer ${
                active
                  ? 'tone-brand font-semibold'
                  : 'text-secondary-classic hover:bg-[var(--bg-muted)]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && Number(item.badge) > 0 && (
                <span className="font-mono-tabular text-xs px-1.5 py-0.5 rounded-full bg-[var(--bg-muted)] text-[var(--text-primary)] border border-[var(--border-default)]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Pie de barra lateral */}
      <div className="p-3 border-t border-[var(--border-default)] space-y-2">
        {extraSidebarFooter}
        <div className="px-2 py-1.5 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-default)]">
          <div className="text-xs font-semibold truncate">{perfilActual?.nombreVisible}</div>
          <div className="text-[11px] text-muted-classic font-mono-tabular">
            @{perfilActual?.alias} · {perfilActual?.rol}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMostrarCambiarPin(true)}
          className="btn-classic btn-secondary w-full text-xs justify-start"
        >
          <KeyRound className="w-4 h-4 text-[var(--brand-primary)]" />
          Cambiar mi PIN
        </button>
        <button
          type="button"
          onClick={cerrarSesion}
          className="btn-classic btn-secondary w-full text-xs justify-start"
        >
          <LogOut className="w-4 h-4 text-[var(--danger-text)]" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Sidebar fijo escritorio */}
      <aside className="hidden lg:block w-64 shrink-0 sidebar-classic sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Drawer móvil */}
      {menuMovilAbierto && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMenuMovilAbierto(false)}
          />
          <aside className="relative w-72 max-w-[85vw] sidebar-classic h-full z-10 shadow-xl">
            <button
              type="button"
              aria-label="Cerrar menú"
              onClick={() => setMenuMovilAbierto(false)}
              className="absolute top-3 right-3 p-1.5 rounded border border-[var(--border-default)]"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Contenido principal */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="topbar-classic sticky top-0 z-30 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Abrir menú"
              onClick={() => setMenuMovilAbierto(true)}
              className="lg:hidden p-2 rounded-md border border-[var(--border-default)]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-heading text-lg sm:text-xl font-bold leading-tight truncate">
                {navActivoObj?.label ?? areaLabel}
              </h1>
              <p className="text-xs text-muted-classic truncate">{subtituloArea}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* F4 Selector Global de Período */}
            <div className="inline-flex items-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden">
              <button
                type="button"
                aria-label="Mes anterior"
                onClick={() => setMesActivo(sumarMesesIso(mesActivo, -1))}
                className="px-2 py-1.5 hover:bg-[var(--bg-muted)] border-r border-[var(--border-default)]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="month"
                aria-label="Período activo"
                value={mesActivo}
                onChange={(e) => setMesActivo(e.target.value)}
                className="px-2 py-1 text-xs font-mono-tabular font-semibold bg-transparent focus:outline-none"
              />
              <button
                type="button"
                aria-label="Mes siguiente"
                onClick={() => setMesActivo(sumarMesesIso(mesActivo, 1))}
                className="px-2 py-1.5 hover:bg-[var(--bg-muted)] border-l border-[var(--border-default)]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* F10 Estado de sincronización */}
            <button
              type="button"
              onClick={() => sincronizarAhora()}
              title={estadoSync.mensaje}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border ${
                !online
                  ? 'tone-warning'
                  : estadoSync.modo === 'conectado'
                    ? 'tone-success'
                    : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-secondary-classic'
              }`}
            >
              {!online ? (
                <>
                  <CloudOff className="w-3.5 h-3.5" /> Offline ({colaOffline.length})
                </>
              ) : estadoSync.modo === 'sincronizando' ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Sincronizando
                </>
              ) : estadoSync.modo === 'conectado' ? (
                <>
                  <Cloud className="w-3.5 h-3.5" /> Nube al día
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5" /> Modo local
                </>
              )}
            </button>

            {extraHeaderActions}

            <button
              type="button"
              onClick={toggleTema}
              aria-label="Cambiar tema"
              className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
            >
              {temaOscuro ? (
                <>
                  <Sun className="w-4 h-4" /> Claro
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4" /> Oscuro
                </>
              )}
            </button>

            <button
              type="button"
              onClick={cerrarSesion}
              aria-label="Cerrar sesión"
              className="lg:hidden p-2 rounded-md border border-[var(--border-default)] text-[var(--danger-text)]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">{children}</main>
      </div>

      {mostrarCambiarPin && (
        <CambiarPinInicialModal onClose={() => setMostrarCambiarPin(false)} />
      )}
    </div>
  );
};
