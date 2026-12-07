import React, { Suspense } from 'react';
import { SerenoProvider, useSereno } from './store/serenoStore';
import { LoginView } from './views/auth/LoginView';
import { CambiarPinInicialModal } from './components/modals/CambiarPinInicialModal';
import { ConformidadVialModal } from './components/modals/ConformidadVialModal';

const EmpleadoDashboard = React.lazy(() =>
  import('./views/empleado/EmpleadoDashboard').then((m) => ({ default: m.EmpleadoDashboard })),
);
const EmpleadorDashboard = React.lazy(() =>
  import('./views/empleador/EmpleadorDashboard').then((m) => ({ default: m.EmpleadorDashboard })),
);
const ContaduriaDashboard = React.lazy(() =>
  import('./views/contaduria/ContaduriaDashboard').then((m) => ({ default: m.ContaduriaDashboard })),
);

const CargandoModulo: React.FC = () => (
  <div className="app-shell min-h-screen flex items-center justify-center p-6">
    <div className="card-classic px-6 py-4 text-sm text-secondary-classic font-medium">
      Cargando módulo de Transporte Sereno...
    </div>
  </div>
);

const RouterPrincipal: React.FC = () => {
  const { perfilActual, vistaActiva } = useSereno();

  if (!perfilActual || !vistaActiva) {
    return <LoginView />;
  }

  return (
    <>
      <Suspense fallback={<CargandoModulo />}>
        {vistaActiva === 'empleador' && <EmpleadorDashboard />}
        {vistaActiva === 'contaduria' && <ContaduriaDashboard />}
        {vistaActiva === 'empleado' && <EmpleadoDashboard />}
      </Suspense>
      {perfilActual.debeCambiarPin && <CambiarPinInicialModal obligatorio />}
      {!perfilActual.debeCambiarPin &&
        vistaActiva === 'empleado' &&
        perfilActual.rol === 'empleado' &&
        !perfilActual.aceptoNormasVialesEn && <ConformidadVialModal obligatorio />}
    </>
  );
};

export function App() {
  return (
    <SerenoProvider>
      <RouterPrincipal />
    </SerenoProvider>
  );
}

export default App;
