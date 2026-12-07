import React, { useEffect, useState } from 'react';
import { ArrowRight, Delete, Lock, Moon, ShieldCheck, Sun, Truck, User } from 'lucide-react';
import { useSereno } from '../../store/serenoStore';
import { supabaseConfigured } from '../../lib/supabase';
import { listarCuentasLoginRemotas } from '../../services/supabaseSyncService';
import type { PerfilUsuario } from '../../types/models';
import { PwaInstallBanner } from '../../components/ui/PwaInstallBanner';

export const LoginView: React.FC = () => {
  const { state, loginConPin, loginDemoRapido, temaOscuro, toggleTema } = useSereno();

  const [cuentasRemotas, setCuentasRemotas] = useState<PerfilUsuario[]>([]);
  const perfilesActivos =
    supabaseConfigured && cuentasRemotas.length > 0
      ? cuentasRemotas
      : state.perfiles.filter((p) => p.activo);
  const [alias, setAlias] = useState<string>(perfilesActivos[0]?.alias ?? 'papa');
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let cancelado = false;
    void listarCuentasLoginRemotas().then((lista) => {
      if (cancelado || lista.length === 0) return;
      setCuentasRemotas(lista);
      setAlias((prev) => (lista.some((c) => c.alias === prev) ? prev : lista[0].alias));
    });
    return () => {
      cancelado = true;
    };
  }, []);

  const enviarLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const res = await loginConPin(alias.trim().toLowerCase(), pin);
      if (!res.ok) {
        setError(res.mensaje ?? 'Credenciales incorrectas.');
        setPin('');
      }
    } finally {
      setEnviando(false);
    }
  };

  const agregarDigito = (d: string) => {
    if (pin.length >= 6) return;
    setError(null);
    setPin((prev) => prev + d);
  };

  const rolTexto = (rol: string) => {
    if (rol === 'empleador') return 'Empleador';
    if (rol === 'contaduria') return 'Contaduría';
    return 'Chofer';
  };

  return (
    <div className="app-shell min-h-screen flex flex-col justify-center items-center p-4 sm:p-6 gap-4">
      <div className="w-full max-w-4xl">
        <PwaInstallBanner />
      </div>
      <div className="w-full max-w-4xl card-classic overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-lg">
        {/* Columna izquierda corporativa */}
        <div className="lg:col-span-5 bg-[#1e3a5f] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="font-heading text-xl font-bold tracking-tight text-white">
                  Transporte Sereno
                </h1>
                <p className="text-xs text-blue-100/80">
                  Gestión Operativa y Administrativa
                </p>
              </div>
            </div>

            <div className="space-y-4 pt-2 border-t border-white/15 text-sm">
              <div>
                <div className="font-semibold text-white">Cabina de Choferes</div>
                <p className="text-xs text-blue-100/80 mt-0.5 leading-relaxed">
                  Carga ágil de partes diarios, litros de tambo, lectura automática de tickets,
                  combustible y reporte de averías.
                </p>
              </div>
              <div>
                <div className="font-semibold text-white">Dirección y Flota</div>
                <p className="text-xs text-blue-100/80 mt-0.5 leading-relaxed">
                  Revisión de viajes sin frenar al chofer, control de cubiertas, mantenimientos,
                  rutas y vencimientos.
                </p>
              </div>
              <div>
                <div className="font-semibold text-white">Contaduría y Administración</div>
                <p className="text-xs text-blue-100/80 mt-0.5 leading-relaxed">
                  Conciliación por litros cargados, margen 0,2 % mensual, cheques en cartera,
                  sueldos teóricos y exportación para Holistor.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/15 text-[11px] text-blue-100/75 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 text-blue-200" />
            <span>Registro interno al centavo · Sin emisión de recibos legales ni liquidación ARCA.</span>
          </div>
        </div>

        {/* Columna derecha de acceso */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-[var(--bg-surface)]">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] pb-4">
              <div>
                <h2 className="font-heading text-xl font-bold">Ingreso al sistema</h2>
                <p className="text-xs text-muted-classic">
                  Seleccioná tu cuenta e ingresá tu PIN personal.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleTema}
                aria-label="Cambiar tema"
                className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
              >
                {temaOscuro ? (
                  <>
                    <Sun className="w-3.5 h-3.5" /> Claro
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" /> Oscuro
                  </>
                )}
              </button>
            </div>

            <form onSubmit={enviarLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-usuario"
                  className="block text-xs font-semibold text-secondary-classic mb-1.5"
                >
                  Cuenta de usuario
                </label>
                <div className="relative">
                  <select
                    id="login-usuario"
                    aria-label="Usuario"
                    value={alias}
                    onChange={(e) => {
                      setAlias(e.target.value);
                      setError(null);
                    }}
                    className="input-classic w-full pl-9"
                  >
                    {perfilesActivos.map((p) => (
                      <option key={p.id} value={p.alias}>
                        {p.nombreVisible} (@{p.alias}) — {rolTexto(p.rol)}
                      </option>
                    ))}
                  </select>
                  <User className="w-4 h-4 text-muted-classic absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-pin"
                  className="block text-xs font-semibold text-secondary-classic mb-1.5"
                >
                  PIN de acceso
                </label>
                <div className="relative">
                  <input
                    id="login-pin"
                    type="password"
                    inputMode="numeric"
                    aria-label="PIN"
                    value={pin}
                    onChange={(e) => {
                      setError(null);
                      setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    }}
                    placeholder="••••"
                    className="input-classic w-full pl-9 pr-20 font-mono-tabular text-lg tracking-[0.35em]"
                  />
                  <Lock className="w-4 h-4 text-muted-classic absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono-tabular text-muted-classic">
                    {pin.length}/6
                  </span>
                </div>
              </div>

              {/* Teclado numérico compacto para uso en tablet/celular */}
              <div className="grid grid-cols-6 gap-1.5 pt-1">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => agregarDigito(d)}
                    className="btn-classic btn-secondary min-h-[38px] py-1 px-2 font-mono-tabular text-sm"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPin((p) => p.slice(0, -1))}
                  aria-label="Borrar dígito"
                  className="col-span-2 btn-classic btn-secondary min-h-[38px] py-1 px-2 text-xs"
                >
                  <Delete className="w-4 h-4" /> Borrar
                </button>
              </div>

              {error && (
                <div role="alert" className="p-3 rounded-md tone-danger text-xs font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={!alias.trim() || pin.length < 4 || enviando}
                className="btn-classic btn-primary w-full"
              >
                {enviando ? 'Verificando PIN...' : 'Ingresar al sistema'}{' '}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Acceso directo discreto (solo modo demo local sin Supabase Cloud) */}
          {!supabaseConfigured && (
            <div className="pt-4 border-t border-[var(--border-default)] space-y-2">
              <div className="flex items-center justify-between text-[11px] text-muted-classic">
                <span className="font-medium">Acceso rápido (entorno de pruebas)</span>
                <span className="font-mono-tabular">PINs: 1234 · 5678 · 1111</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {perfilesActivos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => loginDemoRapido(p.id)}
                    className="px-2.5 py-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-muted)] text-xs font-medium text-secondary-classic transition cursor-pointer"
                  >
                    {p.nombreVisible.split(' ')[0]} · {rolTexto(p.rol)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
