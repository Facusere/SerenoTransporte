import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Cloud,
  Edit3,
  Plus,
  RefreshCw,
  Route,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  evaluarSemaforoVencimiento,
  evaluarServiceCamion,
  formatearMonedaARS,
  pesosACentavos,
  seleccionarTarifaVigente,
} from '@sereno/core';
import { supabaseConfigured } from '../../lib/supabase';
import { useSereno } from '../../store/serenoStore';
import { SemaforoBadge } from '../../components/ui/SemaforoBadge';

/**
 * F2: Gestión completa de Maestros de Flota (Camiones + Service, Tambos, Recorridos y Vencimientos)
 * y utilidades de Puesta en Marcha en la nube.
 */
export const MaestrosFlotaView: React.FC = () => {
  const {
    state,
    mesActivo,
    fechaOperativa,
    estadoSync,
    sincronizarAhora,
    guardarCamion,
    registrarServiceRealizado,
    guardarTambo,
    guardarRecorrido,
    guardarORenovarVencimiento,
    renovarVencimientoUnAnio,
    actualizarParametrosSistema,
    limpiarDatosPruebaProduccion,
  } = useSereno();

  const [subTab, setSubTab] = useState<
    'camiones' | 'tambos' | 'recorridos' | 'vencimientos' | 'puesta_en_marcha'
  >('camiones');
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmLimpieza, setConfirmLimpieza] = useState('');
  const [resultadoLimpieza, setResultadoLimpieza] = useState<{ ok: boolean; mensaje: string } | null>(
    null,
  );
  const [limpiando, setLimpiando] = useState(false);

  // Estado formulario Camión
  const [camEditId, setCamEditId] = useState<string | undefined>();
  const [patente, setPatente] = useState('');
  const [modelo, setModelo] = useState('');
  const [anio, setAnio] = useState('2024');
  const [rolFlota, setRolFlota] = useState<'regular' | 'relevo' | 'barro'>('regular');
  const [odometroKm, setOdometroKm] = useState('120000');
  const [proximoServiceKm, setProximoServiceKm] = useState('135000');

  // Estado formulario Tambo
  const [tamboEditId, setTamboEditId] = useState<string | undefined>();
  const [tamboEmpresaId, setTamboEmpresaId] = useState(state.empresas[0]?.id ?? 'emp-manfrey');
  const [numeroTambo, setNumeroTambo] = useState('');
  const [nombreTambo, setNombreTambo] = useState('');
  const [zonaTambo, setZonaTambo] = useState('Porteña');
  const [caminoTierraTambo, setCaminoTierraTambo] = useState(false);
  const [tempTambo, setTempTambo] = useState('3.8');
  const [promedioLitrosTambo, setPromedioLitrosTambo] = useState('3200');
  const [contactoTambo, setContactoTambo] = useState('');

  // Estado formulario Recorrido
  const [recEditId, setRecEditId] = useState<string | undefined>();
  const [recEmpresaId, setRecEmpresaId] = useState(state.empresas[0]?.id ?? 'emp-manfrey');
  const [recNombre, setRecNombre] = useState('');
  const [recKm, setRecKm] = useState('95');
  const [recTierra, setRecTierra] = useState(false);
  const [recTemporada, setRecTemporada] = useState('Anual');
  const [recTambosIds, setRecTambosIds] = useState<string[]>([]);

  // Estado formulario Vencimiento
  const [venEditId, setVenEditId] = useState<string | undefined>();
  const [venEntidadTipo, setVenEntidadTipo] = useState<'camion' | 'empleado' | 'empresa'>('camion');
  const [venCamionId, setVenCamionId] = useState(state.camiones[0]?.id ?? '');
  const [venEmpleadoId, setVenEmpleadoId] = useState(state.empleados[0]?.id ?? '');
  const [venTipoDoc, setVenTipoDoc] = useState('RTO / VTV');
  const [venFecha, setVenFecha] = useState('2027-06-30');
  const [venDiasAviso, setVenDiasAviso] = useState('15');

  // Estado formulario Parámetros Operativos
  const [paramMargenPct, setParamMargenPct] = useState(() =>
    String(state.parametros.margenErrorPct),
  );
  const [paramModoMargen, setParamModoMargen] = useState<'total' | 'exceso'>(
    state.parametros.modoCalculoMargen,
  );
  const [paramValorLechePesos, setParamValorLechePesos] = useState(() =>
    (state.parametros.valorLecheCentavos / 100).toFixed(2),
  );
  const [paramTopeAdelantoPct, setParamTopeAdelantoPct] = useState(() =>
    String(state.parametros.topeAdelantoPct),
  );
  const [paramUmbralLluviaMm, setParamUmbralLluviaMm] = useState(() =>
    String(state.parametros.umbralLluviaBarroMm),
  );
  const [paramUmbralGasoilL100, setParamUmbralGasoilL100] = useState(() =>
    String(state.parametros.umbralRendimientoCombustibleL100),
  );

  useEffect(() => {
    setParamMargenPct(String(state.parametros.margenErrorPct));
    setParamModoMargen(state.parametros.modoCalculoMargen);
    setParamValorLechePesos((state.parametros.valorLecheCentavos / 100).toFixed(2));
    setParamTopeAdelantoPct(String(state.parametros.topeAdelantoPct));
    setParamUmbralLluviaMm(String(state.parametros.umbralLluviaBarroMm));
    setParamUmbralGasoilL100(String(state.parametros.umbralRendimientoCombustibleL100));
  }, [state.parametros]);

  const empMap = new Map(state.empresas.map((e) => [e.id, e.nombre]));
  const camMap = new Map(state.camiones.map((c) => [c.id, c.patente]));
  const chofMap = new Map(state.empleados.map((e) => [e.id, e.nombre]));
  const tamMap = new Map(state.tambos.map((t) => [t.id, t]));

  const guardarFormCamion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patente.trim() || !modelo.trim()) return;
    guardarCamion({
      id: camEditId,
      patente: patente.trim().toUpperCase(),
      modelo: modelo.trim(),
      anio: Number(anio) || 2024,
      rolFlota,
      odometroActualKm: Number(odometroKm) || 0,
      proximoServiceKm: Number(proximoServiceKm) || 15000,
      activo: true,
    });
    setAviso(camEditId ? `Unidad ${patente.toUpperCase()} actualizada.` : `Unidad ${patente.toUpperCase()} creada con 22+2 cubiertas.`);
    setCamEditId(undefined);
    setPatente('');
    setModelo('');
  };

  const guardarFormTambo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!numeroTambo.trim() || !nombreTambo.trim()) return;
    guardarTambo({
      id: tamboEditId,
      empresaId: tamboEmpresaId,
      numeroTambo: numeroTambo.trim(),
      nombre: nombreTambo.trim(),
      zona: zonaTambo.trim() || 'Porteña',
      tieneCaminoTierra: caminoTierraTambo,
      temperaturaHabitualC: Number(tempTambo) || 3.8,
      promedioLitrosHistorico: Number(promedioLitrosTambo) || 3000,
      contacto: contactoTambo.trim() || undefined,
    });
    setAviso(tamboEditId ? `Tambo ${numeroTambo} actualizado.` : `Tambo ${numeroTambo} agregado.`);
    setTamboEditId(undefined);
    setNumeroTambo('');
    setNombreTambo('');
    setContactoTambo('');
  };

  const guardarFormRecorrido = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recNombre.trim() || recTambosIds.length === 0) return;
    guardarRecorrido({
      id: recEditId,
      empresaId: recEmpresaId,
      nombre: recNombre.trim(),
      kmEstandar: Number(recKm) || 80,
      tieneCaminoTierra: recTierra,
      temporada: recTemporada.trim() || 'Anual',
      tambosOrdenadosIds: recTambosIds,
    });
    setAviso(recEditId ? `Recorrido "${recNombre}" actualizado.` : `Recorrido "${recNombre}" creado.`);
    setRecEditId(undefined);
    setRecNombre('');
    setRecTambosIds([]);
  };

  const guardarFormVencimiento = (e: React.FormEvent) => {
    e.preventDefault();
    if (!venTipoDoc.trim() || !venFecha) return;
    guardarORenovarVencimiento({
      id: venEditId,
      entidadTipo: venEntidadTipo,
      camionId: venEntidadTipo === 'camion' ? venCamionId : undefined,
      empleadoId: venEntidadTipo === 'empleado' ? venEmpleadoId : undefined,
      tipoDocumento: venTipoDoc.trim(),
      fechaVencimiento: venFecha,
      diasAviso: Number(venDiasAviso) || 15,
    });
    setAviso(venEditId ? `Vencimiento "${venTipoDoc}" actualizado.` : `Vencimiento "${venTipoDoc}" registrado.`);
    setVenEditId(undefined);
    setVenTipoDoc('');
  };

  const toggleTamboEnRecorrido = (tId: string) => {
    setRecTambosIds((prev) =>
      prev.includes(tId) ? prev.filter((x) => x !== tId) : [...prev, tId],
    );
  };

  return (
    <div className="space-y-5">
      {/* Sub-navegación */}
      <div className="card-classic p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'camiones', label: `Camiones (${state.camiones.length})`, icon: Truck },
              { id: 'tambos', label: `Tambos (${state.tambos.length})`, icon: Plus },
              { id: 'recorridos', label: `Recorridos (${state.recorridos.length})`, icon: Route },
              { id: 'vencimientos', label: `Vencimientos (${state.vencimientos.length})`, icon: ShieldAlert },
              { id: 'puesta_en_marcha', label: 'Puesta en Marcha', icon: Cloud },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubTab(tab.id);
                  setAviso(null);
                }}
                className={`btn-classic min-h-0 py-2 px-3.5 text-xs ${
                  subTab === tab.id ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {tab.label}
              </button>
            );
          })}
        </div>

        {aviso && (
          <div className="tone-success rounded px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5" /> {aviso}
          </div>
        )}
      </div>

      {/* ABM CAMIONES */}
      {subTab === 'camiones' && (
        <div className="space-y-4">
          <form onSubmit={guardarFormCamion} className="card-classic p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">
              {camEditId ? 'Editar Camión' : 'Nuevo Camión de Flota'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <input
                type="text"
                aria-label="Patente camión"
                placeholder="Patente (ej. AG-410-ZZ)"
                value={patente}
                onChange={(e) => setPatente(e.target.value)}
                required
                className="input-classic font-mono-tabular"
              />
              <input
                type="text"
                aria-label="Modelo camión"
                placeholder="Modelo (ej. Iveco Tector)"
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                required
                className="input-classic"
              />
              <input
                type="number"
                aria-label="Año camión"
                placeholder="Año"
                value={anio}
                onChange={(e) => setAnio(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <select
                aria-label="Rol flota"
                value={rolFlota}
                onChange={(e) => setRolFlota(e.target.value as 'regular' | 'relevo' | 'barro')}
                className="input-classic"
              >
                <option value="regular">Regular</option>
                <option value="relevo">Relevo</option>
                <option value="barro">Barro / Rural</option>
              </select>
              <input
                type="number"
                aria-label="Odómetro camión km"
                placeholder="Odómetro km"
                value={odometroKm}
                onChange={(e) => setOdometroKm(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <input
                type="number"
                aria-label="Próximo service km"
                placeholder="Próx. service km"
                value={proximoServiceKm}
                onChange={(e) => setProximoServiceKm(e.target.value)}
                className="input-classic font-mono-tabular"
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-classic btn-primary text-xs">
                {camEditId ? 'Guardar cambios' : 'Agregar camión'}
              </button>
              {camEditId && (
                <button
                  type="button"
                  onClick={() => {
                    setCamEditId(undefined);
                    setPatente('');
                    setModelo('');
                  }}
                  className="btn-classic btn-secondary text-xs"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <div className="card-classic overflow-x-auto">
            <table className="table-classic">
              <thead>
                <tr>
                  <th>Patente</th>
                  <th>Modelo / Año</th>
                  <th>Rol</th>
                  <th>Odómetro</th>
                  <th>Estado Service</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {state.camiones.map((cam) => {
                  const srv = evaluarServiceCamion(cam.odometroActualKm, cam.proximoServiceKm);
                  return (
                    <tr key={cam.id}>
                      <td className="font-mono-tabular font-bold">{cam.patente}</td>
                      <td>
                        {cam.modelo} <span className="text-muted-classic">({cam.anio})</span>
                      </td>
                      <td className="uppercase text-xs font-semibold">{cam.rolFlota}</td>
                      <td className="font-mono-tabular">
                        {cam.odometroActualKm.toLocaleString('es-AR')} km
                      </td>
                      <td>
                        <SemaforoBadge estado={srv.estado} texto={`${srv.kmRestantes} km`} />
                      </td>
                      <td className="text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              registrarServiceRealizado(cam.id);
                              setAviso(`Service registrado en ${cam.patente} (+15.000 km).`);
                            }}
                            className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
                          >
                            <Wrench className="w-3.5 h-3.5" /> Registrar service
                          </button>
                          <button
                            type="button"
                            aria-label={`Editar camión ${cam.patente}`}
                            onClick={() => {
                              setCamEditId(cam.id);
                              setPatente(cam.patente);
                              setModelo(cam.modelo);
                              setAnio(String(cam.anio));
                              setRolFlota(cam.rolFlota);
                              setOdometroKm(String(cam.odometroActualKm));
                              setProximoServiceKm(String(cam.proximoServiceKm));
                            }}
                            className="btn-classic btn-secondary min-h-0 p-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABM TAMBOS */}
      {subTab === 'tambos' && (
        <div className="space-y-4">
          <form onSubmit={guardarFormTambo} className="card-classic p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">
              {tamboEditId ? 'Editar Tambo' : 'Nuevo Tambo'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <select
                aria-label="Empresa del tambo"
                value={tamboEmpresaId}
                onChange={(e) => setTamboEmpresaId(e.target.value)}
                className="input-classic"
              >
                {state.empresas.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.nombre}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Número de tambo"
                placeholder="N.º Tambo (ej. 305)"
                value={numeroTambo}
                onChange={(e) => setNumeroTambo(e.target.value)}
                required
                className="input-classic font-mono-tabular"
              />
              <input
                type="text"
                aria-label="Nombre de tambo"
                placeholder="Nombre establecimiento"
                value={nombreTambo}
                onChange={(e) => setNombreTambo(e.target.value)}
                required
                className="input-classic"
              />
              <input
                type="text"
                aria-label="Zona de tambo"
                placeholder="Zona (ej. Porteña)"
                value={zonaTambo}
                onChange={(e) => setZonaTambo(e.target.value)}
                className="input-classic"
              />
              <input
                type="number"
                aria-label="Promedio litros histórico"
                placeholder="Prom. Litros"
                value={promedioLitrosTambo}
                onChange={(e) => setPromedioLitrosTambo(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <input
                type="number"
                step="0.1"
                aria-label="Temperatura habitual"
                placeholder="Temp °C"
                value={tempTambo}
                onChange={(e) => setTempTambo(e.target.value)}
                className="input-classic font-mono-tabular"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={caminoTierraTambo}
                  onChange={(e) => setCaminoTierraTambo(e.target.checked)}
                  className="w-4 h-4 accent-[var(--brand-primary)]"
                />
                Tiene camino de tierra
              </label>
              <div className="flex gap-2">
                <button type="submit" className="btn-classic btn-primary text-xs">
                  {tamboEditId ? 'Guardar tambo' : 'Agregar tambo'}
                </button>
                {tamboEditId && (
                  <button
                    type="button"
                    onClick={() => {
                      setTamboEditId(undefined);
                      setNumeroTambo('');
                      setNombreTambo('');
                    }}
                    className="btn-classic btn-secondary text-xs"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </div>
          </form>

          <div className="card-classic overflow-x-auto">
            <table className="table-classic">
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Establecimiento</th>
                  <th>Empresa</th>
                  <th>Zona / Acceso</th>
                  <th>Promedio</th>
                  <th className="text-right">Editar</th>
                </tr>
              </thead>
              <tbody>
                {state.tambos.map((t) => (
                  <tr key={t.id}>
                    <td className="font-mono-tabular font-bold">{t.numeroTambo}</td>
                    <td className="font-medium">{t.nombre}</td>
                    <td>{empMap.get(t.empresaId) ?? t.empresaId}</td>
                    <td>
                      {t.zona} ·{' '}
                      <span className="text-xs text-muted-classic">
                        {t.tieneCaminoTierra ? 'Tierra' : 'Asfalto'}
                      </span>
                    </td>
                    <td className="font-mono-tabular">
                      {t.promedioLitrosHistorico.toLocaleString('es-AR')} L ({t.temperaturaHabitualC}°C)
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        aria-label={`Editar tambo ${t.numeroTambo}`}
                        onClick={() => {
                          setTamboEditId(t.id);
                          setTamboEmpresaId(t.empresaId);
                          setNumeroTambo(t.numeroTambo);
                          setNombreTambo(t.nombre);
                          setZonaTambo(t.zona);
                          setCaminoTierraTambo(t.tieneCaminoTierra);
                          setTempTambo(String(t.temperaturaHabitualC));
                          setPromedioLitrosTambo(String(t.promedioLitrosHistorico));
                          setContactoTambo(t.contacto ?? '');
                        }}
                        className="btn-classic btn-secondary min-h-0 p-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABM RECORRIDOS */}
      {subTab === 'recorridos' && (
        <div className="space-y-4">
          <form onSubmit={guardarFormRecorrido} className="card-classic p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">
              {recEditId ? 'Editar Recorrido' : 'Nuevo Recorrido'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <select
                value={recEmpresaId}
                onChange={(e) => setRecEmpresaId(e.target.value)}
                className="input-classic"
              >
                {state.empresas.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.nombre}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Nombre recorrido"
                placeholder="Nombre del recorrido"
                value={recNombre}
                onChange={(e) => setRecNombre(e.target.value)}
                required
                className="input-classic"
              />
              <input
                type="number"
                aria-label="Km estándar"
                placeholder="Km estándar"
                value={recKm}
                onChange={(e) => setRecKm(e.target.value)}
                className="input-classic font-mono-tabular"
              />
              <input
                type="text"
                aria-label="Temporada recorrido"
                placeholder="Temporada (ej. Anual)"
                value={recTemporada}
                onChange={(e) => setRecTemporada(e.target.value)}
                className="input-classic"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-secondary-classic">
                Tambos incluidos en orden ({recTambosIds.length} seleccionados):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {state.tambos.map((t) => {
                  const ordenIdx = recTambosIds.indexOf(t.id);
                  const activo = ordenIdx >= 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTamboEnRecorrido(t.id)}
                      className={`px-2.5 py-1 rounded border text-xs font-mono-tabular cursor-pointer ${
                        activo ? 'tone-brand font-bold' : 'subcard-classic text-muted-classic'
                      }`}
                    >
                      {activo ? `#${ordenIdx + 1} · ` : ''}
                      {t.numeroTambo} ({t.nombre})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={recTierra}
                  onChange={(e) => setRecTierra(e.target.checked)}
                  className="w-4 h-4 accent-[var(--brand-primary)]"
                />
                Incluye caminos de tierra
              </label>
              <button
                type="submit"
                disabled={recTambosIds.length === 0 || !recNombre.trim()}
                className="btn-classic btn-primary text-xs"
              >
                {recEditId ? 'Guardar recorrido' : 'Crear recorrido'}
              </button>
            </div>
          </form>

          <div className="card-classic overflow-x-auto">
            <table className="table-classic">
              <thead>
                <tr>
                  <th>Recorrido</th>
                  <th>Empresa</th>
                  <th>Km Estándar</th>
                  <th>Paradas en orden</th>
                  <th className="text-right">Editar</th>
                </tr>
              </thead>
              <tbody>
                {state.recorridos.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold">
                      {r.nombre}
                      <div className="text-xs text-muted-classic">
                        {r.temporada} · {r.tieneCaminoTierra ? 'Tierra' : 'Asfalto'}
                      </div>
                    </td>
                    <td>{empMap.get(r.empresaId)}</td>
                    <td className="font-mono-tabular">{r.kmEstandar} km</td>
                    <td className="text-xs font-mono-tabular">
                      {r.tambosOrdenadosIds
                        .map((id) => tamMap.get(id)?.numeroTambo ?? id)
                        .join(' → ')}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setRecEditId(r.id);
                          setRecEmpresaId(r.empresaId);
                          setRecNombre(r.nombre);
                          setRecKm(String(r.kmEstandar));
                          setRecTierra(r.tieneCaminoTierra);
                          setRecTemporada(r.temporada);
                          setRecTambosIds(r.tambosOrdenadosIds);
                        }}
                        className="btn-classic btn-secondary min-h-0 p-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABM VENCIMIENTOS + RENOVACIÓN +1 AÑO */}
      {subTab === 'vencimientos' && (
        <div className="space-y-4">
          <form onSubmit={guardarFormVencimiento} className="card-classic p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">
              {venEditId ? 'Editar Vencimiento' : 'Nuevo Vencimiento Documental'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <select
                value={venEntidadTipo}
                onChange={(e) =>
                  setVenEntidadTipo(e.target.value as 'camion' | 'empleado' | 'empresa')
                }
                className="input-classic"
              >
                <option value="camion">Camión</option>
                <option value="empleado">Chofer</option>
                <option value="empresa">Empresa / Habilitación</option>
              </select>

              {venEntidadTipo === 'camion' ? (
                <select
                  value={venCamionId}
                  onChange={(e) => setVenCamionId(e.target.value)}
                  className="input-classic"
                >
                  {state.camiones.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.patente}
                    </option>
                  ))}
                </select>
              ) : venEntidadTipo === 'empleado' ? (
                <select
                  value={venEmpleadoId}
                  onChange={(e) => setVenEmpleadoId(e.target.value)}
                  className="input-classic"
                >
                  {state.empleados.map((em) => (
                    <option key={em.id} value={em.id}>
                      {em.nombre}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="input-classic flex items-center text-muted-classic text-xs">
                  Transporte Sereno
                </div>
              )}

              <input
                type="text"
                aria-label="Documento vencimiento"
                placeholder="Ej. Seguro Automotor / LiNTI"
                value={venTipoDoc}
                onChange={(e) => setVenTipoDoc(e.target.value)}
                required
                className="input-classic"
              />
              <input
                type="date"
                aria-label="Fecha vencimiento"
                value={venFecha}
                onChange={(e) => setVenFecha(e.target.value)}
                required
                className="input-classic font-mono-tabular"
              />
              <input
                type="number"
                aria-label="Días de aviso"
                placeholder="Días aviso"
                value={venDiasAviso}
                onChange={(e) => setVenDiasAviso(e.target.value)}
                className="input-classic font-mono-tabular"
              />
            </div>
            <button type="submit" className="btn-classic btn-primary text-xs">
              {venEditId ? 'Guardar vencimiento' : 'Registrar vencimiento'}
            </button>
          </form>

          <div className="card-classic overflow-x-auto">
            <table className="table-classic">
              <thead>
                <tr>
                  <th>Titular / Unidad</th>
                  <th>Documento</th>
                  <th>Vencimiento</th>
                  <th>Estado</th>
                  <th className="text-right">Renovación rápida</th>
                </tr>
              </thead>
              <tbody>
                {state.vencimientos.map((v) => {
                  const ev = evaluarSemaforoVencimiento(
                    v.fechaVencimiento,
                    fechaOperativa,
                    7,
                    state.parametros.alertasVencimientoDias,
                  );
                  const titular = v.camionId
                    ? camMap.get(v.camionId)
                    : v.empleadoId
                      ? chofMap.get(v.empleadoId)
                      : 'Empresa';
                  return (
                    <tr key={v.id}>
                      <td className="font-semibold">{titular}</td>
                      <td>{v.tipoDocumento}</td>
                      <td className="font-mono-tabular">{v.fechaVencimiento}</td>
                      <td>
                        <SemaforoBadge
                          estado={ev.estado}
                          texto={
                            ev.diasRestantes < 0
                              ? `Vencido ${Math.abs(ev.diasRestantes)}d`
                              : `${ev.diasRestantes}d`
                          }
                        />
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => {
                            renovarVencimientoUnAnio(v.id);
                            setAviso(`${v.tipoDocumento} renovado +1 año.`);
                          }}
                          className="btn-classic btn-secondary min-h-0 py-1 px-2.5 text-xs"
                        >
                          <CalendarCheck2 className="w-3.5 h-3.5" /> Renovar +1 año
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PUESTA EN MARCHA / LIMPIEZA PARA PRODUCCIÓN */}
      {subTab === 'puesta_en_marcha' &&
        (() => {
          const choferesActivos = state.perfiles.filter((p) => p.rol === 'empleado' && p.activo);
          const pinPendientes = choferesActivos.filter((p) => p.debeCambiarPin).length;
          const vialPendientes = choferesActivos.filter((p) => !p.aceptoNormasVialesEn).length;
          const escalaMesOk = state.escalas.some((e) => e.mes === mesActivo);
          const empresasSinTarifa = state.empresas.filter(
            (em) =>
              !seleccionarTarifaVigente(state.tarifas, em.id, '', fechaOperativa) &&
              !state.tarifas.some((t) => t.empresaId === em.id),
          );
          const vencidosCount = state.vencimientos.filter(
            (v) =>
              evaluarSemaforoVencimiento(
                v.fechaVencimiento,
                fechaOperativa,
                7,
                state.parametros.alertasVencimientoDias,
              ).diasRestantes < 0,
          ).length;
          const cubiertasCriticas = state.cubiertas.filter((c) => c.profundidadMm <= 2).length;
          const hayDatosPrueba = state.partes.length > 0 || state.gastos.length > 0;

          const checksPrePiloto = [
            {
              titulo: '1. Nube Supabase Multi-dispositivo',
              ok: supabaseConfigured,
              detalle: supabaseConfigured
                ? 'Variables Cloud activas (PostgreSQL + Storage privado + Realtime).'
                : 'Modo Local activo en este navegador. Cargar VITE_SUPABASE_* para multi-dispositivo.',
            },
            {
              titulo: '2. Choferes: PIN personal y Conformidad Vial (Ley 24.449)',
              ok: choferesActivos.length > 0 && pinPendientes === 0 && vialPendientes === 0,
              detalle: `${choferesActivos.length} chofer(es) activo(s) · ${pinPendientes} con cambio de PIN pendiente · ${vialPendientes} sin conformidad vial aceptada en pantalla.`,
            },
            {
              titulo: `3. Escala FEDCAM (${mesActivo}) y Tarifas vigentes`,
              ok: escalaMesOk && empresasSinTarifa.length === 0,
              detalle: `${escalaMesOk ? 'Escala del mes cargada' : 'Falta cargar escala del mes'} · ${
                empresasSinTarifa.length === 0
                  ? 'Todas las plantas tienen tarifa cargada'
                  : `Sin tarifa: ${empresasSinTarifa.map((e) => e.nombre).join(', ')}`
              }.`,
            },
            {
              titulo: '4. Vencimientos legales y cubiertas críticas',
              ok: vencidosCount === 0 && cubiertasCriticas === 0,
              detalle: `${vencidosCount} documento(s) vencido(s) · ${cubiertasCriticas} cubierta(s) con ≤ 2 mm de dibujo.`,
            },
            {
              titulo: '5. Estado de movimientos antes del Día 1 real',
              ok: !hayDatosPrueba,
              detalle: hayDatosPrueba
                ? `Hay ${state.partes.length} parte(s) y ${state.gastos.length} gasto(s) cargados. Usá LIMPIAR PRUEBAS abajo antes del arranque real.`
                : 'Sin movimientos previos: base limpia y lista para el Día 1.',
            },
          ];

          return (
            <div className="space-y-4">
              {/* Semáforo de Preparación Pre-Piloto */}
              <div className="card-classic p-5 space-y-3">
                <div>
                  <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--brand-primary)]" /> Semáforo de
                    Preparación Pre-Piloto
                  </h3>
                  <p className="text-xs text-secondary-classic mt-1">
                    Control automático antes de iniciar el mes de prueba en paralelo (cuaderno /
                    Holistor / Manfrey / Molfino).
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {checksPrePiloto.map((item) => (
                    <div
                      key={item.titulo}
                      className={`p-3 rounded-md text-xs space-y-1 ${
                        item.ok ? 'tone-success' : 'tone-warning'
                      }`}
                    >
                      <div className="font-semibold flex items-center justify-between gap-2">
                        <span>{item.titulo}</span>
                        <span className="font-mono-tabular uppercase text-[11px]">
                          {item.ok ? 'OK' : 'Revisar'}
                        </span>
                      </div>
                      <div className="opacity-90 leading-relaxed">{item.detalle}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Parámetros Operativos y Umbrales */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const centavosLeche = pesosACentavos(Number(paramValorLechePesos) || 0);
                  actualizarParametrosSistema(
                    {
                      margenErrorPct: Number(paramMargenPct) || 0.2,
                      modoCalculoMargen: paramModoMargen,
                      valorLecheCentavos: centavosLeche,
                      topeAdelantoPct: Number(paramTopeAdelantoPct) || 30,
                      umbralLluviaBarroMm: Number(paramUmbralLluviaMm) || 15,
                      umbralRendimientoCombustibleL100: Number(paramUmbralGasoilL100) || 42,
                    },
                    'Parámetros operativos actualizados desde Puesta en Marcha',
                  );
                  setAviso(
                    `Parámetros operativos guardados (Modo ${paramModoMargen}, ${formatearMonedaARS(centavosLeche)}/L, tope adelanto ${paramTopeAdelantoPct}%).`,
                  );
                }}
                className="card-classic p-5 space-y-3"
              >
                <div>
                  <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[var(--brand-primary)]" /> Parámetros
                    Operativos y Umbrales del Sistema
                  </h3>
                  <p className="text-xs text-secondary-classic mt-1">
                    Ajustes compartidos entre Dirección y Contaduría (persistidos en la nube).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold text-secondary-classic block">
                      Margen merma permitido (%)
                    </span>
                    <input
                      aria-label="Margen merma permitido (%)"
                      type="number"
                      step="0.05"
                      min="0"
                      value={paramMargenPct}
                      onChange={(e) => setParamMargenPct(e.target.value)}
                      className="input-classic w-full font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-secondary-classic block">
                      Criterio descuento S40
                    </span>
                    <select
                      aria-label="Criterio descuento S40"
                      value={paramModoMargen}
                      onChange={(e) => setParamModoMargen(e.target.value as 'total' | 'exceso')}
                      className="input-classic w-full"
                    >
                      <option value="total">Total faltante</option>
                      <option value="exceso">Solo exceso sobre margen</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-secondary-classic block">
                      Valor leche ref. ($/L)
                    </span>
                    <input
                      aria-label="Parámetro valor leche ($/L)"
                      type="number"
                      step="0.5"
                      min="0"
                      value={paramValorLechePesos}
                      onChange={(e) => setParamValorLechePesos(e.target.value)}
                      className="input-classic w-full font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-secondary-classic block">
                      Tope adelanto sueldo (%)
                    </span>
                    <input
                      aria-label="Tope adelanto sueldo (%)"
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={paramTopeAdelantoPct}
                      onChange={(e) => setParamTopeAdelantoPct(e.target.value)}
                      className="input-classic w-full font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-secondary-classic block">
                      Umbral lluvia / barro (mm)
                    </span>
                    <input
                      aria-label="Umbral lluvia / barro (mm)"
                      type="number"
                      step="1"
                      min="0"
                      value={paramUmbralLluviaMm}
                      onChange={(e) => setParamUmbralLluviaMm(e.target.value)}
                      className="input-classic w-full font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-secondary-classic block">
                      Alerta rendimiento gasoil (L/100km)
                    </span>
                    <input
                      aria-label="Alerta rendimiento gasoil (L/100km)"
                      type="number"
                      step="0.5"
                      min="0"
                      value={paramUmbralGasoilL100}
                      onChange={(e) => setParamUmbralGasoilL100(e.target.value)}
                      className="input-classic w-full font-mono-tabular"
                    />
                  </label>
                </div>

                <button type="submit" className="btn-classic btn-primary text-xs">
                  Guardar parámetros operativos
                </button>
              </form>

              <div className="card-classic p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-heading text-base font-bold inline-flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-[var(--brand-primary)]" /> Estado de Conexión
                      Cloud
                    </h3>
                    <p className="text-xs text-secondary-classic mt-1">
                      {supabaseConfigured
                        ? 'Sincronización multi-dispositivo activa contra Supabase Cloud (PostgreSQL + Storage + Realtime).'
                        : 'Modo Local activo (sin credenciales VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void sincronizarAhora()}
                    className="btn-classic btn-secondary text-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Sincronizar ahora
                  </button>
                </div>
                <div className="subcard-classic p-3 text-xs font-mono-tabular flex flex-wrap items-center justify-between gap-2">
                  <span>Estado: {estadoSync.modo.toUpperCase()}</span>
                  <span className="text-muted-classic">{estadoSync.mensaje}</span>
                </div>
              </div>

              <div className="card-classic p-5 space-y-4 border border-[var(--danger-border)]">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[var(--danger-text)] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="font-heading text-base font-bold text-[var(--danger-text)]">
                      Vaciar movimientos de prueba para comenzar a operar
                    </h3>
                    <p className="text-xs text-secondary-classic leading-relaxed">
                      Esta acción elimina únicamente los movimientos operativos de ejemplo (partes
                      diarios, cargas, descargas, gasoil, averías, adelantos, préstamos mutuales,
                      cheques, gastos, liquidaciones y cierres). <strong>Se conservan intactos</strong>{' '}
                      los maestros de empresas, camiones, cubiertas, tambos, recorridos, escalas
                      salariales, tarifas, rubros, vencimientos y perfiles/PINs.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                  <input
                    type="text"
                    aria-label="Confirmación limpieza pruebas"
                    placeholder="Escribí LIMPIAR PRUEBAS"
                    value={confirmLimpieza}
                    onChange={(e) => {
                      setConfirmLimpieza(e.target.value);
                      setResultadoLimpieza(null);
                    }}
                    className="input-classic sm:col-span-2 font-mono-tabular text-xs"
                  />
                  <button
                    type="button"
                    disabled={limpiando || confirmLimpieza.trim() !== 'LIMPIAR PRUEBAS'}
                    onClick={async () => {
                      setLimpiando(true);
                      try {
                        const res = await limpiarDatosPruebaProduccion(confirmLimpieza.trim());
                        setResultadoLimpieza(res);
                        if (res.ok) setConfirmLimpieza('');
                      } finally {
                        setLimpiando(false);
                      }
                    }}
                    className="btn-classic btn-danger text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />{' '}
                    {limpiando ? 'Limpiando...' : 'Vaciar datos de prueba para producción'}
                  </button>
                </div>

                {resultadoLimpieza && (
                  <div
                    role="status"
                    className={`p-3 rounded-md text-xs font-medium ${
                      resultadoLimpieza.ok ? 'tone-success' : 'tone-danger'
                    }`}
                  >
                    {resultadoLimpieza.mensaje}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
    </div>
  );
};
