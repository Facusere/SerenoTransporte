import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import * as XLSX from 'xlsx';
import App from '../App';
import { crearEstadoInicialSeed } from '../data/seedAppState';
import {
  construirResumenLiquidacionesParaExcel,
  generarLibroBackupExcel,
  parsearCsvArcaComprobantes,
} from '../services/excelBackupService';
import { parsearWorkbookHistorico } from '../services/importadorExcelHistoricoService';
import { generarDataUrlTicketSimulado } from '../services/fotoCompressionService';
import {
  guardarFotoEnIndexedDb,
  IDB_FOTO_PREFIX,
  limpiarFotosIndexedDbParaTests,
  obtenerFotoDeIndexedDb,
} from '../services/indexedDbFotoService';
import { extraerDatosDeImagenTicket } from '../services/ocrImagenService';
import { ImagenComprobante } from '../components/ui/ImagenComprobante';

describe('Transporte Sereno — Interfaz Clásica y Mejoras F1–F10', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    limpiarFotosIndexedDbParaTests();
    document.documentElement.classList.remove('theme-dark');
    document.body.classList.remove('theme-dark');
  });

  it('1. Tema Claro Clásico activo por defecto y alterna .theme-dark persistiendo entre vistas', async () => {
    render(<App />);
    expect(document.documentElement.classList.contains('theme-dark')).toBe(false);
    expect(document.body.classList.contains('theme-dark')).toBe(false);

    fireEvent.click(screen.getByLabelText('Cambiar tema'));
    expect(document.documentElement.classList.contains('theme-dark')).toBe(true);
    expect(document.body.classList.contains('theme-dark')).toBe(true);

    // Persiste al iniciar sesión en Contaduría
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i, {}, { timeout: 4000 });
    expect(document.documentElement.classList.contains('theme-dark')).toBe(true);
    expect(screen.getByText(/Claro/i)).toBeInTheDocument();
  });

  it('2. LoginView autentica con PIN válido y bloquea tras 5 intentos fallidos', async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'papa' } });
    const pinInput = screen.getByLabelText('PIN');

    for (let i = 0; i < 5; i++) {
      fireEvent.change(pinInput, { target: { value: '9999' } });
      fireEvent.click(screen.getByRole('button', { name: /Ingresar al sistema/i }));
      await screen.findByRole('alert');
    }
    expect(screen.getByRole('alert')).toHaveTextContent(/bloqueado por 15 min/i);

    // Entrar como Carlos (PIN 1111)
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'carlos' } });
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '1111' } });
    fireEvent.click(screen.getByRole('button', { name: /Ingresar al sistema/i }));

    expect(await screen.findByText(/Cabina · Carlos Gómez/i)).toBeInTheDocument();
  });

  it('3. Cabina Chofer: inicio de jornada, OCR/voz en ticket, descarga y envío con SlideToConfirm', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Carlos · Chofer/i }));
    await screen.findByText(/Cabina · Carlos Gómez/i);

    fireEvent.click(screen.getByRole('button', { name: /Iniciar jornada de hoy/i }));
    expect(screen.getByText(/Tambos del Recorrido/i)).toBeInTheDocument();

    // Abrir primer tambo desde el dock o botón Cargar
    fireEvent.click(screen.getAllByRole('button', { name: 'Cargar' })[0]);

    const inputOcr = screen.getByLabelText('Texto de ticket o dictado de voz');
    fireEvent.change(inputOcr, {
      target: { value: 'Remito: 0001-00001055 Litros: 3480 Temp: 3,6 °C' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Extraer datos/i }));
    expect(screen.getByText(/Detectado: 3480 L/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirmar carga de tambo/i }));
    expect(screen.getByText(/Total viaje: 3\.480 L/i)).toBeInTheDocument();

    // Ir a Descarga en dock
    fireEvent.click(screen.getByRole('button', { name: /Descarga/i }));
    fireEvent.click(screen.getByRole('button', { name: /Guardar descarga en planta/i }));
    expect(screen.getByText(/Descarga registrada en planta/i)).toBeInTheDocument();

    // Cerrar y enviar
    fireEvent.click(screen.getByRole('button', { name: /Cerrar y Enviar Parte/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar por teclado/i }));

    expect(screen.getByRole('button', { name: /Iniciar jornada de hoy/i })).toBeInTheDocument();
  });

  it('4. F6 OCR visual sobre foto SVG/ticket extrae litros, temperatura y remito automáticamente', async () => {
    const svgUrl = generarDataUrlTicketSimulado('REMITO TAMBO', [
      'REMITO: 0001-00008812',
      'LITROS: 4120 L',
      'TEMPERATURA: 3.9 C',
    ]);
    const res = await extraerDatosDeImagenTicket({ dataUrl: svgUrl });
    expect(res.fuente).toBe('svg-meta');
    expect(res.datos.litros).toBe(4120);
    expect(res.datos.temperaturaC).toBe(3.9);
    expect(res.datos.numeroRemito).toBe('0001-00008812');

    // Prueba también OCR en modal de carga de tambo via archivo SVG
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Carlos · Chofer/i }));
    await screen.findByText(/Cabina · Carlos Gómez/i);
    fireEvent.click(screen.getByRole('button', { name: /Iniciar jornada de hoy/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Cargar' })[0]);

    const svgContent = decodeURIComponent(svgUrl.split(',')[1]);
    const file = new File([svgContent], 'ticket_tambo.svg', { type: 'image/svg+xml' });
    // Asegurar readAsDataURL en FileReader retorna svgUrl correctamente
    const inputFoto = screen.getByLabelText('Foto ticket tambo');
    fireEvent.change(inputFoto, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText(/Lectura automática de ticket/i)).toBeInTheDocument();
    });
  });

  it('5. Cabina Chofer detecta anomalía de litros (>2.2x) y temperatura >5.5 °C', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Carlos · Chofer/i }));
    await screen.findByText(/Cabina · Carlos Gómez/i);

    fireEvent.click(screen.getByRole('button', { name: /Iniciar jornada de hoy/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Cargar' })[0]);

    fireEvent.change(screen.getByLabelText('Litros cargados'), { target: { value: '34000' } });
    fireEvent.change(screen.getByLabelText('Temperatura'), { target: { value: '6.2' } });

    expect(screen.getByText(/Temperatura fuera de rango/i)).toBeInTheDocument();
    expect(screen.getByText(/Posible cero de más/i)).toBeInTheDocument();
  });

  it('6. Mi Mes Completo muestra francos (de 6), mutuales y respeta visibilidad Nivel B vs Nivel D', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Carlos · Chofer/i }));
    await screen.findByText(/Cabina · Carlos Gómez/i);

    fireEvent.click(screen.getByRole('button', { name: /Mi Mes/i }));
    expect(screen.getByText(/Mi Mes Completo · Carlos Gómez/i)).toBeInTheDocument();
    expect(screen.getByText(/Mutual Porteña/i)).toBeInTheDocument();
    expect(screen.getByText(/3 \/ 6/i)).toBeInTheDocument();
    expect(screen.queryByText(/Neto Teórico Estimado/i)).not.toBeInTheDocument();

    // Cambiar a Empleador -> Visibilidad Nivel D
    fireEvent.click(screen.getByLabelText('Cerrar sesión'));
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Choferes y Accesos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Nivel D:/i }));

    fireEvent.click(screen.getAllByRole('button', { name: /Cerrar sesión/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Carlos · Chofer/i }));
    await screen.findByText(/Cabina · Carlos Gómez/i);
    fireEvent.click(screen.getByRole('button', { name: /Mi Mes/i }));

    expect(screen.getByText(/Neto Teórico Estimado/i)).toBeInTheDocument();
    expect(screen.getByText(/Pago Real Estimado/i)).toBeInTheDocument();
  });

  it('7. F5: Volver de Vista Chofer a Empleador exige el PIN de Papá', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Probar Vista Chofer/i }));
    await screen.findByText(/Cabina ·/i);

    // Click en Volver a Empleador abre PinConfirmModal
    fireEvent.click(screen.getByRole('button', { name: /Volver a Empleador/i }));
    const pinModal = screen.getByLabelText('PIN de Empleador');

    // PIN incorrecto es rechazado
    fireEvent.change(pinModal, { target: { value: '0000' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar acceso/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/PIN incorrecto/i);

    // PIN correcto 1234 restaura Vista Empleador
    fireEvent.change(pinModal, { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar acceso/i }));
    expect(await screen.findByText(/Dirección y Flota/i)).toBeInTheDocument();
  });

  it('8. Empleador: Bandeja de Revisión aprueba partes limpios en lote y retiene los con alerta', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Bandeja de Revisión por Excepción \(2 sin revisar\)/i);

    fireEvent.click(screen.getByRole('button', { name: /Aprobar 1 partes limpios/i }));
    expect(screen.getByText(/Se aprobaron 1 parte\(s\) sin observaciones/i)).toBeInTheDocument();
    expect(screen.getByText(/Bandeja de Revisión por Excepción \(1 sin revisar\)/i)).toBeInTheDocument();
  });

  it('9. Empleador: Simulador de lluvia dispara sugerencia de camión de barro y parser WhatsApp actualiza ruta', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Simular 28mm/i }));
    expect(screen.getAllByText(/Lluvia en Porteña \(28 mm\)/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Flota y Cubiertas/i }));
    fireEvent.click(screen.getByRole('button', { name: /Importar Ruta desde WhatsApp/i }));
    expect(screen.getByText(/Orden detectado \(4 tambos\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Aplicar orden al recorrido/i }));
  });

  it('10. Empleador: Diagrama 22+2 cubiertas bloquea montaje de recapada en eje direccional E1_IZQ', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Flota y Cubiertas/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /22\+2 Cubiertas/i })[0]);

    expect(screen.getByText(/Esquema 22 Cubiertas \+ 2 Auxilios/i)).toBeInTheDocument();
    const recapInput = screen.getByDisplayValue('0');
    fireEvent.change(recapInput, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar medición/i }));

    expect(screen.getByText(/Seguridad vial: no se permite montar una cubierta recapada/i)).toBeInTheDocument();
  });

  it('11. F2: Maestros y Vencimientos permite alta de camión con 22+2 cubiertas, registrar service y renovar vencimiento +1 año', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Maestros y Vencimientos/i }));

    // Crear nuevo camión
    fireEvent.change(screen.getByLabelText('Patente camión'), { target: { value: 'AG-999-KL' } });
    fireEvent.change(screen.getByLabelText('Modelo camión'), { target: { value: 'Scania R450' } });
    fireEvent.click(screen.getByRole('button', { name: /Agregar camión/i }));
    expect(screen.getByText('AG-999-KL')).toBeInTheDocument();

    // Registrar service
    fireEvent.click(screen.getAllByRole('button', { name: /Registrar service/i })[0]);
    expect(screen.getByText(/Service registrado/i)).toBeInTheDocument();

    // Pasar a Vencimientos y renovar +1 año
    fireEvent.click(screen.getByRole('button', { name: /Vencimientos \(/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Renovar \+1 año/i })[0]);
    expect(screen.getByText(/renovado \+1 año/i)).toBeInTheDocument();
  });

  it('12. F4 y F10: Selector global de mes activo actualiza tableros y botón de sincronización responde', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);

    expect(screen.getByLabelText('Período activo')).toHaveValue('2026-11');
    fireEvent.click(screen.getByLabelText('Mes siguiente'));
    expect(screen.getByLabelText('Período activo')).toHaveValue('2026-12');
    expect(screen.getByText(/Partes p\/ cierre \(2026-12\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Mes anterior'));
    expect(screen.getByLabelText('Período activo')).toHaveValue('2026-11');

    // F10 botón sync
    const syncBtn = screen.getByRole('button', { name: /Modo local|Nube al día/i });
    fireEvent.click(syncBtn);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Modo local|Nube al día/i })).toBeInTheDocument();
    });
  });

  it('13. Contaduría: Flujo de Caja a 30 días filtra entre Consolidado y Solo Personal', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Flujo de Caja Proyectado \(30 días/i);

    fireEvent.click(screen.getByRole('button', { name: 'Solo Personal' }));
    expect(screen.getByText(/Saldo neto 30 días/i)).toBeInTheDocument();
  });

  it('14. F1 Contaduría: Clona escala +% y permite edición individual FEDCAM + ajuste manual en Pago Real', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);

    fireEvent.click(screen.getByRole('button', { name: /Sueldos y Mutuales/i }));

    // Editor individual F1
    fireEvent.click(screen.getByRole('button', { name: /Editar valores/i }));
    fireEvent.change(screen.getByLabelText('Básico Corta ARS'), { target: { value: '1050000' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar escala 2026-11/i }));
    expect(screen.getByText(/Escala salarial 2026-11 actualizada manualmente/i)).toBeInTheDocument();

    // Ajuste manual en Pago Real
    const conceptoInputs = screen.getAllByPlaceholderText(/Concepto ajuste manual/i);
    const importeInputs = screen.getAllByPlaceholderText(/Importe \$ \(\+ o -\)/i);
    fireEvent.change(conceptoInputs[0], { target: { value: 'Premio puntualidad' } });
    fireEvent.change(importeInputs[0], { target: { value: '45000' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Ajuste Pago Real/i })[0]);
    expect(screen.getByText(/Premio puntualidad:/i)).toBeInTheDocument();

    // Vista Holistor
    fireEvent.click(screen.getAllByRole('button', { name: /Tabla para Holistor/i })[0]);
    expect(screen.getByText(/001000/i)).toBeInTheDocument();
  });

  it('15. F7 Contaduría: Registra préstamo de mutual, marca cuota pagada y emite adelanto en cuotas exactas', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);

    fireEvent.click(screen.getByRole('button', { name: /Sueldos y Mutuales/i }));

    fireEvent.change(screen.getByLabelText('Entidad mutual'), { target: { value: 'Mutual Freyre' } });
    fireEvent.change(screen.getByLabelText('Monto préstamo mutual'), { target: { value: '240000' } });
    fireEvent.change(screen.getByLabelText('Cuotas préstamo mutual'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: /Registrar préstamo de mutual/i }));
    expect(screen.getByText(/Préstamo en Mutual Freyre registrado en 4 cuotas/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Marcar cuota pagada/i })[0]);

    // Adelanto en 3 cuotas
    fireEvent.change(screen.getByLabelText('Monto total adelanto'), { target: { value: '150000' } });
    fireEvent.change(screen.getByLabelText('Cantidad cuotas adelanto'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Emitir adelanto en cuotas/i }));
    expect(screen.getByText(/distribuido en 3 cuotas desde 2026-11/i)).toBeInTheDocument();
  });

  it('16. F8 Contaduría: Pagar gasto con "Cheque / e-Cheq" permite endosar cheque en cartera y pasa su estado a endosado', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);

    fireEvent.click(screen.getByRole('button', { name: /Gastos y Comprobantes/i }));
    fireEvent.change(screen.getByLabelText('Camión imputado'), { target: { value: 'cam-1' } });
    fireEvent.change(screen.getByPlaceholderText('Proveedor'), { target: { value: 'Lubricentro Porteña' } });
    fireEvent.change(screen.getByLabelText('Medio de pago'), { target: { value: 'Cheque / e-Cheq' } });

    // Seleccionar primer cheque recibido pendiente para endosar
    const btnCheque = screen.getAllByRole('button', { name: /Cheque /i })[0];
    const textoCheque = btnCheque.textContent ?? '';
    fireEvent.click(btnCheque);
    fireEvent.click(screen.getByRole('button', { name: /Guardar gasto/i }));

    expect(screen.getByText('Lubricentro Porteña')).toBeInTheDocument();

    // Ir a Cheques en Cartera y verificar estado ENDOSADO
    fireEvent.click(screen.getByRole('button', { name: /Cheques en Cartera/i }));
    expect(screen.getAllByText(/endosado/i).length).toBeGreaterThanOrEqual(1);
    expect(textoCheque.length).toBeGreaterThan(5);
  });

  it('17. Contaduría: Cierre de mes se bloquea si hay partes sin revisar y permite cerrar tras aprobarlos', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);

    fireEvent.click(screen.getByRole('button', { name: /Cierre de Mes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ejecutar Cierre y Bloquear Mes/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/quedan 2 parte\(s\) sin aprobar/i);

    // Aprobar como Papá y volver a Mamá
    fireEvent.click(screen.getByLabelText('Cerrar asistente'));
    fireEvent.click(screen.getAllByRole('button', { name: /Cerrar sesión/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Bandeja de Revisión/i);

    fireEvent.click(screen.getByRole('button', { name: /Aprobar 1 partes limpios/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Aprobar$/i }));

    fireEvent.click(screen.getAllByRole('button', { name: /Cerrar sesión/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);

    fireEvent.click(screen.getByRole('button', { name: /Cierre de Mes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ejecutar Cierre y Bloquear Mes/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/cerrado y bloqueado correctamente/i);
  });

  it('18. F3 Backup Excel: Construye hoja Sueldos poblada y round-trip .xlsx + CSV ARCA', () => {
    const seed = crearEstadoInicialSeed();
    const resumenSueldos = construirResumenLiquidacionesParaExcel(seed, '2026-11');
    expect(resumenSueldos.length).toBeGreaterThan(0);

    const { workbook, nombreArchivo, registrosTotales } = generarLibroBackupExcel({
      mes: '2026-11',
      partes: seed.partes,
      empleados: seed.empleados,
      camiones: seed.camiones,
      cubiertas: seed.cubiertas,
      empresas: seed.empresas,
      tambos: seed.tambos,
      cheques: seed.cheques,
      gastos: seed.gastos,
      rubros: seed.rubros,
      auditLog: seed.auditLog,
      liquidacionesResumen: resumenSueldos,
    });

    expect(nombreArchivo).toMatch(/Sereno_Respaldo_2026-11/);
    expect(workbook.SheetNames.length).toBe(7);
    const filasSueldos = XLSX.utils.sheet_to_json(workbook.Sheets['Sueldos']);
    expect(filasSueldos.length).toBe(resumenSueldos.length);
    expect(registrosTotales).toBeGreaterThan(100);

    const out = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const importado = parsearWorkbookHistorico(out);
    expect(importado.cheques.length).toBe(seed.cheques.length);
    expect(importado.gastos.length).toBe(seed.gastos.length);

    const csvArca =
      'Fecha;Tipo;PV;Nro;CUIT;Denominacion;Total\n20/11/2026;Factura A;0001;00004421;30-55555555-9;Estacion YPF Portena;450000,50';
    const arcaRows = parsearCsvArcaComprobantes(csvArca);
    expect(arcaRows.length).toBe(1);
    expect(arcaRows[0].montoCentavos).toBe(45000050);
  });

  it('19. PWA Instalable: Banner aparece en Login y Cabina móvil, ejecuta prompt() y no molesta en Contaduría', async () => {
    render(<App />);
    const promptFn = vi.fn().mockResolvedValue(undefined);
    const ev = Object.assign(new Event('beforeinstallprompt'), {
      prompt: promptFn,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });

    act(() => {
      window.dispatchEvent(ev);
    });

    const btnInstalarLogin = await screen.findByRole('button', {
      name: /Instalar App en este dispositivo/i,
    });
    fireEvent.click(btnInstalarLogin);
    await waitFor(() => expect(promptFn).toHaveBeenCalledTimes(1));

    // En Cabina de Chofer vuelve a estar disponible para otro prompt
    fireEvent.click(screen.getByRole('button', { name: /Carlos · Chofer/i }));
    await screen.findByText(/Cabina · Carlos Gómez/i);
    const promptCabina = vi.fn().mockResolvedValue(undefined);
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event('beforeinstallprompt'), {
          prompt: promptCabina,
          userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
        }),
      );
    });
    expect(
      await screen.findByRole('button', { name: /Instalar App en este dispositivo/i }),
    ).toBeInTheDocument();

    // En Contaduría (escritorio) nunca muestra el banner de instalación móvil
    fireEvent.click(screen.getByLabelText('Cerrar sesión'));
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event('beforeinstallprompt'), {
          prompt: vi.fn().mockResolvedValue(undefined),
          userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
        }),
      );
    });
    expect(
      screen.queryByRole('button', { name: /Instalar App en este dispositivo/i }),
    ).not.toBeInTheDocument();
  });

  it('20. IndexedDB de fotos guarda referencia liviana idb://fotos/... sin inflar localStorage y resuelve <img>', async () => {
    const svgUrl = generarDataUrlTicketSimulado('COMPROBANTE LACTEO', [
      'REMITO: 0001-00009911',
      'LITROS: 3890 L',
      'TEMPERATURA: 3.7 C',
    ]);
    const ref = await guardarFotoEnIndexedDb(svgUrl, 'test');
    expect(ref.startsWith(IDB_FOTO_PREFIX)).toBe(true);
    expect(await obtenerFotoDeIndexedDb(ref)).toBe(svgUrl);

    const { rerender } = render(<ImagenComprobante src={ref} alt="Ticket test" />);
    await waitFor(() => {
      const img = screen.getByAltText('Ticket test') as HTMLImageElement;
      expect(img.src).toContain('data:image/svg+xml');
    });

    // Flujo real en Cabina: subir archivo SVG guarda referencia idb:// en el estado persistido
    rerender(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Carlos · Chofer/i }));
    await screen.findByText(/Cabina · Carlos Gómez/i);
    fireEvent.click(screen.getByRole('button', { name: /Iniciar jornada de hoy/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Cargar' })[0]);

    const svgContent = decodeURIComponent(svgUrl.split(',')[1]);
    const file = new File([svgContent], 'ticket_idb.svg', { type: 'image/svg+xml' });
    fireEvent.change(screen.getByLabelText('Foto ticket tambo'), { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText(/Lectura automática de ticket/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar carga de tambo/i }));

    const rawState = localStorage.getItem('sereno_transporte_state_v1') ?? '';
    expect(rawState).toContain(IDB_FOTO_PREFIX);
  });

  it('21. Seguridad de PIN: oculta PIN en texto plano, exige cambio obligatorio tras Reset PIN y permite reingresar con clave nueva', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Choferes y Accesos/i }));
    expect(screen.queryByText(/PIN 1111/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/PIN protegido \(SHA-256\)/i).length).toBeGreaterThanOrEqual(1);

    // Resetear PIN de Carlos (tercera fila después de Papá y Mamá) a 7788
    const pinInputs = screen.getAllByPlaceholderText('Nuevo PIN');
    fireEvent.change(pinInputs[2], { target: { value: '7788' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Reset PIN/i })[2]);
    expect(screen.getByText(/Cambio de PIN pendiente/i)).toBeInTheDocument();

    // Cerrar sesión e ingresar como Carlos con el PIN reseteado 7788
    fireEvent.click(screen.getAllByRole('button', { name: /Cerrar sesión/i })[0]);
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'carlos' } });
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '7788' } });
    fireEvent.click(screen.getByRole('button', { name: /Ingresar al sistema/i }));

    // Exige cambio obligatorio
    await screen.findByRole('dialog', { name: /Cambio obligatorio de PIN/i });
    fireEvent.change(screen.getByLabelText('PIN actual'), { target: { value: '0000' } });
    fireEvent.change(screen.getByLabelText('Nuevo PIN (4 a 6 dígitos)'), { target: { value: '2468' } });
    fireEvent.change(screen.getByLabelText('Confirmar nuevo PIN'), { target: { value: '2468' } });
    fireEvent.click(screen.getByRole('button', { name: /Actualizar PIN y continuar/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/PIN actual.*incorrecto/i);

    // Con PIN actual 7788 actualiza y desbloquea Cabina
    fireEvent.change(screen.getByLabelText('PIN actual'), { target: { value: '7788' } });
    fireEvent.click(screen.getByRole('button', { name: /Actualizar PIN y continuar/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Cambio obligatorio de PIN/i })).not.toBeInTheDocument();
    });

    // Reingresar con el nuevo PIN 2468 entra directo
    fireEvent.click(screen.getByLabelText('Cerrar sesión'));
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'carlos' } });
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '2468' } });
    fireEvent.click(screen.getByRole('button', { name: /Ingresar al sistema/i }));
    expect(await screen.findByText(/Cabina · Carlos Gómez/i)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /Cambio obligatorio de PIN/i })).not.toBeInTheDocument();
  });

  it('22. Puesta en Marcha: vacía movimientos de prueba conservando maestros de flota, tambos y cuentas', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Maestros y Vencimientos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Puesta en Marcha/i }));

    const btnVaciar = screen.getByRole('button', { name: /Vaciar datos de prueba para producción/i });
    expect(btnVaciar).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Confirmación limpieza pruebas'), {
      target: { value: 'LIMPIAR PRUEBAS' },
    });
    expect(btnVaciar).not.toBeDisabled();
    fireEvent.click(btnVaciar);

    expect(await screen.findByRole('status')).toHaveTextContent(/Movimientos de prueba eliminados/i);
    const persisted = JSON.parse(localStorage.getItem('sereno_transporte_state_v1') ?? '{}');
    expect(persisted.partes).toHaveLength(0);
    expect(persisted.cheques).toHaveLength(0);
    expect(persisted.gastos).toHaveLength(0);
    expect(persisted.empresas.length).toBeGreaterThanOrEqual(2);
    expect(persisted.camiones.length).toBe(7);
    expect(persisted.cubiertas.length).toBe(168);
    expect(persisted.perfiles.length).toBe(5);
  });

  it('23. Cumplimiento Legal y Vial: disclaimer no homologado en Mi Mes, conformidad obligatoria en alta nueva y alerta >12h', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Carlos · Chofer/i }));
    await screen.findByText(/Cabina · Carlos Gómez/i);

    fireEvent.click(screen.getByRole('button', { name: /Mi Mes/i }));
    expect(screen.getByRole('note', { name: /Aviso legal de haberes/i })).toHaveTextContent(
      /No constituye recibo de haberes ni liquidación final/i,
    );

    // Crear chofer nuevo como Empleador (requiere cambio de PIN + conformidad vial digital)
    fireEvent.click(screen.getByLabelText('Cerrar sesión'));
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Choferes y Accesos/i }));
    fireEvent.change(screen.getByPlaceholderText('Nombre completo'), {
      target: { value: 'Roberto Paz' },
    });
    fireEvent.change(screen.getByPlaceholderText('Alias (ej. lucas)'), {
      target: { value: 'roberto' },
    });
    fireEvent.change(screen.getByPlaceholderText('PIN inicial (4 dígitos)'), {
      target: { value: '4444' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Crear Chofer y Habilitar Acceso/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/Chofer @roberto creado/i);

    // Ingresar como Roberto con PIN 4444
    fireEvent.click(screen.getAllByRole('button', { name: /Cerrar sesión/i })[0]);
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'roberto' } });
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '4444' } });
    fireEvent.click(screen.getByRole('button', { name: /Ingresar al sistema/i }));

    await screen.findByRole('dialog', { name: /Cambio obligatorio de PIN/i });
    fireEvent.change(screen.getByLabelText('PIN actual'), { target: { value: '4444' } });
    fireEvent.change(screen.getByLabelText('Nuevo PIN (4 a 6 dígitos)'), {
      target: { value: '5566' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar nuevo PIN'), { target: { value: '5566' } });
    fireEvent.click(screen.getByRole('button', { name: /Actualizar PIN y continuar/i }));

    // Inmediatamente exige aceptar conformidad vial (Ley 24.449 / Ley 25.326)
    await screen.findByRole('dialog', { name: /Normas de Seguridad Vial y Uso Digital/i });
    const btnConfirmarVial = screen.getByRole('button', {
      name: /Confirmar conformidad digital/i,
    });
    expect(btnConfirmarVial).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(btnConfirmarVial).not.toBeDisabled();
    fireEvent.click(btnConfirmarVial);

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Normas de Seguridad Vial y Uso Digital/i }),
      ).not.toBeInTheDocument();
    });
    expect(await screen.findByText(/Cabina · Roberto Paz/i)).toBeInTheDocument();

    // Iniciar parte y verificar alerta preventiva >12h al fijar horaFin = 1h antes (23h transcurridas)
    fireEvent.click(screen.getByRole('button', { name: /Iniciar jornada de hoy/i }));
    fireEvent.click(screen.getByRole('button', { name: /Cerrar y Enviar Parte/i }));

    const persisted = JSON.parse(localStorage.getItem('sereno_transporte_state_v1') ?? '{}');
    const horaIni = persisted.partes[0].horaInicio as string;
    const [hh, mm] = horaIni.split(':').map(Number);
    const prevHora = `${String((hh + 23) % 24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    fireEvent.change(screen.getByLabelText('Hora de fin'), { target: { value: prevHora } });

    expect(await screen.findByRole('status')).toHaveTextContent(/supera las 12 horas/i);
  });

  it('24. Contaduría Legal: Excel "Solo Empresa (Estudio Contable)" filtra gastos personales y Constancias LCT imprimibles', async () => {
    const seed = crearEstadoInicialSeed();
    const resumenSueldos = construirResumenLiquidacionesParaExcel(seed, '2026-11');

    // Verificar que hay datos personales en semilla para validar el filtrado estricto
    expect(seed.gastos.some((g) => g.ambito === 'personal')).toBe(true);

    const filtrado = generarLibroBackupExcel({
      mes: '2026-11',
      partes: seed.partes,
      empleados: seed.empleados,
      camiones: seed.camiones,
      cubiertas: seed.cubiertas,
      empresas: seed.empresas,
      tambos: seed.tambos,
      cheques: [
        ...seed.cheques,
        {
          id: 'chq-pers-test',
          tipo: 'emitido',
          formato: 'fisico',
          ambito: 'personal',
          numero: 'PERS-001',
          origenContraparte: 'Colegio Particular',
          fechaEmision: '2026-11-10',
          fechaPago: '2026-11-28',
          montoCentavos: 5000000,
          estado: 'pendiente',
        },
      ],
      gastos: seed.gastos,
      rubros: seed.rubros,
      auditLog: seed.auditLog,
      liquidacionesResumen: resumenSueldos,
      alcance: 'solo_empresa',
    });

    expect(filtrado.nombreArchivo).toMatch(/Sereno_EstudioContable_2026-11/);
    const gastosExcel = XLSX.utils.sheet_to_json<{ Ambito: string }>(filtrado.workbook.Sheets['Gastos']);
    const chequesExcel = XLSX.utils.sheet_to_json<{ Ambito: string }>(filtrado.workbook.Sheets['Cheques']);
    const sueldosExcel = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      filtrado.workbook.Sheets['Sueldos'],
    );
    expect(gastosExcel.length).toBeGreaterThan(0);
    expect(gastosExcel.every((g) => g.Ambito === 'empresa')).toBe(true);
    expect(chequesExcel.every((c) => c.Ambito === 'empresa')).toBe(true);
    expect(sueldosExcel[0]).not.toHaveProperty('PagoReal');

    // Probar UI en Contaduría: Autorización impresa LCT + botón Solo Empresa en Respaldos Excel
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);

    fireEvent.click(screen.getByRole('button', { name: /Sueldos y Mutuales/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Autorización impresa/i })[0]);
    expect(
      await screen.findByText(/Autorización Expresa de Reintegro \/ Descuento Mensual/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Cerrar constancias legales'));

    fireEvent.click(screen.getByRole('button', { name: /Respaldos Excel/i }));
    fireEvent.click(screen.getByRole('button', { name: /Solo Empresa \(Estudio Contable\)/i }));
    expect(screen.getByText(/Exportación para Estudio Contable/i)).toBeInTheDocument();
    expect(screen.getByText(/excluidos/i)).toBeInTheDocument();
  });

  it('25. Piloto y Puesta en Marcha: simulador S40 (total vs exceso), valor leche $/L, cierre paralelo Holistor y semáforo pre-piloto', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /· Contaduría/i }));
    await screen.findByText(/Contaduría y Finanzas/i);

    // Simulador S40 + Valor leche en Plantas y Margen 0,2%
    fireEvent.click(screen.getByRole('button', { name: /Plantas y Margen 0,2%/i }));
    expect(await screen.findByText(/Criterio de descuento por merma/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Valor leche ($/L)'), { target: { value: '600' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar \$\/L/i }));

    const btnExceso = screen.getByRole('button', { name: /Modo Exceso/i });
    fireEvent.click(btnExceso);
    expect(btnExceso).toHaveAttribute('aria-pressed', 'true');

    let persisted = JSON.parse(localStorage.getItem('sereno_transporte_state_v1') ?? '{}');
    expect(persisted.parametros.modoCalculoMargen).toBe('exceso');
    expect(persisted.parametros.valorLecheCentavos).toBe(60000);

    // Verificar bloque paralelo Holistor en Cierre de Mes
    fireEvent.click(screen.getByRole('button', { name: /Cierre de Mes/i }));
    expect(
      await screen.findByText(/Control de Piloto en Paralelo \(Recibo Teórico Holistor/i),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Descargar también Excel filtrado/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Cerrar asistente'));

    // Empleador -> Puesta en Marcha -> Semáforo Pre-Piloto y Parámetros Operativos
    fireEvent.click(screen.getAllByRole('button', { name: /Cerrar sesión/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /· Empleador/i }));
    await screen.findByText(/Dirección y Flota/i);

    fireEvent.click(screen.getByRole('button', { name: /Maestros y Vencimientos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Puesta en Marcha/i }));

    expect(await screen.findByText(/Semáforo de Preparación Pre-Piloto/i)).toBeInTheDocument();
    expect(screen.getByText(/1\. Nube Supabase Multi-dispositivo/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Escala FEDCAM/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Tope adelanto sueldo (%)'), {
      target: { value: '25' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Guardar parámetros operativos/i }));

    persisted = JSON.parse(localStorage.getItem('sereno_transporte_state_v1') ?? '{}');
    expect(persisted.parametros.topeAdelantoPct).toBe(25);
  });
});
