import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pesosACentavos,
  extraerDatosTicketTexto,
  calcularDefaultsParadaTambo,
  detectarAnomaliaCarga,
  calcularOdometroEncadenado,
  propagarKilometrosFlota,
  calcularRendimientoCombustible,
  clasificarConfianzaParte,
  generarSugerenciaDespachoDiario,
  parsearMensajeRutaWhatsApp,
  generarTextoHojaDeRutaGlobal,
  proyectarFlujoCaja30Dias,
  construirResumenMesChofer,
} from '../src/index.ts';

test('M1: extraerDatosTicketTexto lee OCR de ticket o dictado de voz', () => {
  const ocr = extraerDatosTicketTexto(
    'CAUDALIMETRO SERENO\nRemito: 0001-00004521\nLitros: 3420 L\nTemp: 3,8 °C',
  );
  assert.equal(ocr.numeroRemito, '0001-00004521');
  assert.equal(ocr.litros, 3420);
  assert.equal(ocr.temperaturaC, 3.8);

  const voz = extraerDatosTicketTexto('carga 2850 litros temperatura 4.2 grados ypf odometro 184520');
  assert.equal(voz.litros, 2850);
  assert.equal(voz.temperaturaC, 4.2);
  assert.equal(voz.odometroKm, 184520);
  assert.match(voz.estacion ?? '', /ypf/i);
});

test('M2: defaults de parada, anomalías, odómetro encadenado y propagación a cubiertas', () => {
  const defaults = calcularDefaultsParadaTambo({
    tambosOrdenadosIds: ['t1', 't2', 't3'],
    tambosYaCargadosIds: ['t1'],
    ultimoRemitoEmpresa: '0001-00000099',
    temperaturaHabitualPorTambo: { t2: 3.6 },
  });
  assert.equal(defaults?.tamboId, 't2');
  assert.equal(defaults?.numeroRemitoSugerido, '0001-00000100');
  assert.equal(defaults?.temperaturaSugeridaC, 3.6);
  assert.equal(defaults?.acidezOkDefault, true);

  const anomalia = detectarAnomaliaCarga({
    litros: 32000, // un cero de más sobre promedio 3200
    temperaturaC: 6.1,
    acidezOk: true,
    promedioHistoricoLitros: 3200,
  });
  assert.equal(anomalia.tieneAnomalia, true);
  assert.equal(anomalia.severidad, 'critica');

  const odo = calcularOdometroEncadenado(150000, 115);
  assert.equal(odo.kmSalidaSugerido, 150000);
  assert.equal(odo.kmLlegadaSugerido, 150115);

  const prop = propagarKilometrosFlota({
    odometroActualCamionKm: 150000,
    nuevoOdometroKm: 150120,
    cubiertasCamion: [
      { posicion: 'E1_IZQ', kmAcumulados: 40000 },
      { posicion: 'AUX_1', kmAcumulados: 0 },
    ],
  });
  assert.equal(prop.deltaKm, 120);
  assert.equal(prop.cubiertasActualizadas[0].kmAcumulados, 40120);
  assert.equal(prop.cubiertasActualizadas[1].kmAcumulados, 0);

  const cons = calcularRendimientoCombustible(120, 300, 38);
  assert.equal(cons.litrosCada100Km, 40);
  assert.equal(cons.superaUmbral, true);
});

test('M3: clasificarConfianzaParte distingue partes limpios aprobables en lote de observados/críticos', () => {
  const limpio = clasificarConfianzaParte(
    {
      id: 'p-limpio',
      cargas: [
        {
          tamboId: 't1',
          litros: 3200,
          temperaturaC: 3.8,
          acidezOk: true,
          fotoTicketUrl: 'foto1.webp',
        },
      ],
      tambosSalteadosCount: 0,
      descargas: [{ litrosCargados: 3200, litrosDescargados: 3198 }],
    },
    { t1: 3100 },
  );
  assert.equal(limpio.nivel, 'limpio');
  assert.equal(limpio.aprobableEnLote, true);

  const critico = clasificarConfianzaParte(
    {
      id: 'p-critico',
      cargas: [
        {
          tamboId: 't1',
          litros: 0,
          temperaturaC: 6.4,
          acidezOk: false,
        },
      ],
      tambosSalteadosCount: 1,
      descargas: [],
    },
    { t1: 3100 },
  );
  assert.equal(critico.nivel, 'critico');
  assert.equal(critico.aprobableEnLote, false);
});

test('M4: despacho inteligente por lluvia/francos, parser WhatsApp y Hoja de Ruta Global', () => {
  const sugerencias = generarSugerenciaDespachoDiario({
    fechaIso: '2026-11-25',
    lluviaMm24h: 22,
    recorridos: [
      {
        id: 'r1',
        nombre: 'Porteña Norte',
        tieneCaminoTierra: true,
        choferHabitualId: 'e1',
        camionHabitualId: 'c1',
      },
    ],
    camiones: [
      { id: 'c1', patente: 'AF123CD', rol: 'regular' },
      { id: 'c7', patente: 'AE999ZZ', rol: 'barro' },
    ],
    empleados: [
      { id: 'e1', nombre: 'Carlos' },
      { id: 'e5', nombre: 'Luis (Relevo)', esRelevo: true },
    ],
    ausenciasEnFecha: [{ empleadoId: 'e1', tipo: 'franco', aprobada: true }],
  });

  assert.equal(sugerencias.length, 2);
  assert.equal(sugerencias[0].tipo, 'camion_barro');
  assert.equal(sugerencias[1].tipo, 'relevo_franco');

  const parsed = parsearMensajeRutaWhatsApp('Tambo 104 - La Esperanza\nTambo 108\nOtro Nuevo', [
    { id: 't1', numero: '104', nombre: 'La Esperanza' },
    { id: 't2', numero: '108', nombre: 'San José' },
  ]);
  assert.deepEqual(
    parsed.tambosDetectados.map((t) => t.id),
    ['t1', 't2'],
  );
  assert.deepEqual(parsed.tokensNoReconocidos, ['Otro Nuevo']);

  const texto = generarTextoHojaDeRutaGlobal({
    fechaIso: '2026-11-25',
    filas: [
      {
        empresaNombre: 'Manfrey',
        recorridoNombre: 'Porteña Norte',
        camionPatente: 'AF123CD',
        choferNombre: 'Carlos Gómez',
        litrosCargados: 11200,
        litrosDescargados: 11190,
        remitos: ['0001-00000101'],
      },
    ],
  });
  assert.match(texto, /HOJA DE RUTA GLOBAL/);
  assert.match(texto, /11\.200/);
});

test('M9: proyectarFlujoCaja30Dias filtra empresa, personal y consolidado', () => {
  const flujo = proyectarFlujoCaja30Dias({
    fechaInicioIso: '2026-11-25',
    fechaFinIso: '2026-12-25',
    saldoInicialCentavos: pesosACentavos(1000000),
    chequesPendientes: [
      {
        id: 'ch1',
        tipo: 'recibido',
        ambito: 'empresa',
        fechaPago: '2026-11-28',
        montoCentavos: pesosACentavos(2500000),
        estado: 'pendiente',
        contraparte: 'Manfrey',
      },
      {
        id: 'ch2',
        tipo: 'emitido',
        ambito: 'empresa',
        fechaPago: '2026-12-02',
        montoCentavos: pesosACentavos(1800000),
        estado: 'pendiente',
        contraparte: 'Estación YPF',
      },
    ],
    compromisos: [
      {
        id: 'cp1',
        concepto: 'Cuota Colegio',
        ambito: 'personal',
        fechaEstimada: '2026-12-05',
        montoCentavos: -pesosACentavos(300000),
      },
    ],
    filtroAmbito: 'consolidado',
  });

  // 1.000.000 + 2.500.000 - 1.800.000 - 300.000 = 1.400.000
  assert.equal(flujo.saldoNetoProyectadoCentavos, pesosACentavos(1400000));
  assert.equal(flujo.alertaDeficit, false);
});

test('M10: construirResumenMesChofer respeta nivelVisibilidad B, C y D', () => {
  const base = {
    mes: '2026-11',
    diasTrabajados: 22,
    domingosTrabajados: 1,
    francosGozados: 4,
    vacacionesDias: 0,
    horasExtras50: 12,
    horasExtras100: 4,
    kmAcumulados: 2100,
    litrosTransportados: 210000,
    adelantosMesCentavos: pesosACentavos(100000),
    cuotasMutualesMesCentavos: pesosACentavos(45000),
    netoTeoricoCentavos: pesosACentavos(1200000),
    pagoRealCentavos: pesosACentavos(1055000),
    mesCerrado: false,
  };

  const b = construirResumenMesChofer({ ...base, nivelVisibilidad: 'B' });
  assert.equal(b.francosDisponiblesRestantes, 2);
  assert.equal(b.netoTeoricoEstimadoCentavos, null);
  assert.equal(b.pagoRealEstimadoCentavos, null);

  const c = construirResumenMesChofer({ ...base, nivelVisibilidad: 'C' });
  assert.equal(c.netoTeoricoEstimadoCentavos, pesosACentavos(1200000));
  assert.equal(c.pagoRealEstimadoCentavos, null);

  const d = construirResumenMesChofer({ ...base, nivelVisibilidad: 'D' });
  assert.equal(d.pagoRealEstimadoCentavos, pesosACentavos(1055000));
});
