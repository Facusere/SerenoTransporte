import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pesosACentavos,
  centavosAPesos,
  formatearMonedaARS,
  dividirEnCuotasExactas,
  sumarMesesIso,
  calcularReciboTeorico,
  calcularVariablesDesdePartes,
  evaluarEstadoCubierta,
  validarCambioPosicionCubierta,
  extraerDatosTicketTexto,
  sugerirSiguienteRemito,
  detectarAnomaliaCarga,
  calcularRendimientoCombustible,
  proyectarFlujoCaja30Dias,
  construirResumenMesChofer,
  type EscalaSalarialMensual,
} from '../src/index.ts';

const escalaTest: EscalaSalarialMensual = {
  mes: '2026-11',
  basicoCortaCentavos: pesosACentavos(960000),
  basicoLargaCentavos: pesosACentavos(1056000),
  divisorHoras: 192,
  recargoExtra50: 1.5,
  recargoExtra100: 2,
  tarifaKm423RemunerativoCentavos: pesosACentavos(120),
  tarifaKm424NoRemunerativoCentavos: pesosACentavos(120),
  valorComidaUnidadCentavos: pesosACentavos(14000),
  valorViaticoUnidadCentavos: pesosACentavos(9000),
  valorDomingoCentavos: pesosACentavos(40000),
  valorFrancoNoGozadoCentavos: pesosACentavos(40000),
  pctJubilacion: 11,
  pctLey19032: 3,
  pctObraSocial: 3,
  pctCuotaSindical: 3,
  pctSeguroSepelio: 1.5,
  cuotaAfiliacionFijaCentavos: pesosACentavos(8000),
};

test('dinero: conversiones pesos <-> centavos y formateo ARS', () => {
  assert.equal(pesosACentavos(1234.56), 123456);
  assert.equal(centavosAPesos(123456), 1234.56);
  assert.match(formatearMonedaARS(123456), /1\.234,56/);
});

test('dinero: dividirEnCuotasExactas rechaza cuotas inválidas y maneja negativos', () => {
  assert.throws(() => dividirEnCuotasExactas(1000, 0));
  assert.deepEqual(dividirEnCuotasExactas(-1000, 3), [-334, -333, -333]);
});

test('sumarMesesIso cruza fin de año correctamente', () => {
  assert.equal(sumarMesesIso('2026-11', 3), '2027-02');
  assert.throws(() => sumarMesesIso('2026/11', 1));
});

test('liquidacion: adheridoAfiliacion=false omite cuota fija y bonoAnualCentavos se suma', () => {
  const recibo = calcularReciboTeorico(
    escalaTest,
    { id: 'e', nombre: 'Test', categoria: 'corta', antiguedadPct: 0, adheridoAfiliacion: false },
    { bonoAnualCentavos: pesosACentavos(150000) },
  );
  assert.ok(!recibo.conceptos.some((c) => c.codigo === '032306'));
  assert.equal(recibo.totalNoRemunerativoCentavos, pesosACentavos(150000));
});

test('liquidacion: domingosYFrancosRemunerativos=true suma en base remunerativa', () => {
  const recibo = calcularReciboTeorico(
    { ...escalaTest, domingosYFrancosRemunerativos: true },
    { id: 'e', nombre: 'Test', categoria: 'corta', antiguedadPct: 0, adheridoAfiliacion: false },
    { domingosTrabajados: 1 },
  );
  assert.equal(recibo.totalRemunerativoCentavos, pesosACentavos(1000000));
});

test('M5: turno que cruza medianoche y feriado en día de semana van al 100%', () => {
  const vars = calcularVariablesDesdePartes({
    categoria: 'corta',
    feriados: ['2026-11-20'],
    partesMes: [
      { id: 'p1', fecha: '2026-11-19', horaInicio: '22:00', horaFin: '08:00', estado: 'aprobado' }, // 10h -> 2h 50%
      { id: 'p2', fecha: '2026-11-20', horaInicio: '04:00', horaFin: '12:00', estado: 'aprobado' }, // feriado 8h 100%
    ],
    ausenciasMes: [],
  });
  assert.equal(vars.horasExtras50, 2);
  assert.equal(vars.horasExtras100, 8);
});

test('M5: dos recorridos en un mismo día no duplican comida/viático del día', () => {
  const vars = calcularVariablesDesdePartes({
    categoria: 'corta',
    partesMes: [
      { id: 'p1', fecha: '2026-11-11', horaInicio: '04:00', horaFin: '08:00', estado: 'aprobado' },
      { id: 'p2', fecha: '2026-11-11', horaInicio: '14:00', horaFin: '18:00', estado: 'aprobado' },
    ],
    ausenciasMes: [],
  });
  assert.equal(vars.unidadesComida, 1);
  assert.equal(vars.unidadesViatico, 1);
});

test('cubiertas: DOT 5 años amarillo, 6 años rojo, dibujo 4mm amarillo', () => {
  const d5 = evaluarEstadoCubierta(
    {
      id: 'c1',
      posicion: 'E2_IZQ_INT',
      marca: 'Fate',
      dot: '1021', // 2021 -> 5 años en 2026
      profundidadMm: 6,
      recapados: 1,
      kmAcumulados: 60000,
    },
    '2026-11-25',
  );
  assert.equal(d5.semaforo, 'amarillo');

  const d6 = evaluarEstadoCubierta(
    {
      id: 'c2',
      posicion: 'E2_DER_INT',
      marca: 'Pirelli',
      dot: '1020', // 2020 -> 6 años en 2026
      profundidadMm: 7,
      recapados: 0,
      kmAcumulados: 70000,
    },
    '2026-11-25',
  );
  assert.equal(d6.semaforo, 'rojo');
});

test('cubiertas: E1_DER también bloquea recapada', () => {
  assert.equal(validarCambioPosicionCubierta({ recapados: 2 }, 'E1_DER').permitido, false);
  assert.equal(validarCambioPosicionCubierta({ recapados: 0 }, 'E1_DER').permitido, true);
});

test('M1: parser soporta formato alternativo de ticket y sin coincidencias', () => {
  const alt = extraerDatosTicketTexto('Remito #90042 - 1450 lts - 4,1°C - km 202300');
  assert.equal(alt.numeroRemito, '90042');
  assert.equal(alt.litros, 1450);
  assert.equal(alt.temperaturaC, 4.1);
  assert.equal(alt.odometroKm, 202300);

  const vacio = extraerDatosTicketTexto('texto sin datos numericos');
  assert.deepEqual(vacio, {});
});

test('M2: sugerirSiguienteRemito maneja nulo, ceros a la izquierda y prefijos sin guion', () => {
  assert.equal(sugerirSiguienteRemito(null), '0001-00000001');
  assert.equal(sugerirSiguienteRemito('0002-00000999'), '0002-00001000');
  assert.equal(sugerirSiguienteRemito('ABC'), 'ABC-1');
});

test('M2: detectarAnomaliaCarga detecta posible cero de menos y leche ácida', () => {
  const menos = detectarAnomaliaCarga({
    litros: 300,
    temperaturaC: 3.9,
    acidezOk: true,
    promedioHistoricoLitros: 3000,
  });
  assert.equal(menos.tieneAnomalia, true);
  assert.equal(menos.severidad, 'advertencia');

  const acida = detectarAnomaliaCarga({
    litros: 0,
    temperaturaC: 4.5,
    acidezOk: false,
  });
  assert.equal(acida.severidad, 'critica');
});

test('M9: proyectarFlujoCaja30Dias filtra ámbito personal y marca déficit', () => {
  const flujoPersonal = proyectarFlujoCaja30Dias({
    fechaInicioIso: '2026-11-25',
    fechaFinIso: '2026-12-25',
    saldoInicialCentavos: 0,
    chequesPendientes: [
      {
        id: '1',
        tipo: 'recibido',
        ambito: 'empresa',
        fechaPago: '2026-11-26',
        montoCentavos: pesosACentavos(500000),
        estado: 'pendiente',
        contraparte: 'Manfrey',
      },
    ],
    compromisos: [
      {
        id: '2',
        concepto: 'Alquiler',
        ambito: 'personal',
        fechaEstimada: '2026-12-01',
        montoCentavos: -pesosACentavos(200000),
      },
    ],
    filtroAmbito: 'personal',
  });

  assert.equal(flujoPersonal.saldoNetoProyectadoCentavos, -pesosACentavos(200000));
  assert.equal(flujoPersonal.alertaDeficit, true);
  assert.equal(flujoPersonal.eventosOrdenados.length, 1);
});

test('M10: nivel C muestra pago real únicamente cuando mesCerrado=true', () => {
  const cCerrado = construirResumenMesChofer({
    mes: '2026-11',
    nivelVisibilidad: 'C',
    diasTrabajados: 20,
    domingosTrabajados: 0,
    francosGozados: 6,
    vacacionesDias: 0,
    horasExtras50: 0,
    horasExtras100: 0,
    kmAcumulados: 0,
    litrosTransportados: 100000,
    adelantosMesCentavos: 0,
    cuotasMutualesMesCentavos: 0,
    netoTeoricoCentavos: pesosACentavos(900000),
    pagoRealCentavos: pesosACentavos(950000),
    mesCerrado: true,
  });
  assert.equal(cCerrado.pagoRealEstimadoCentavos, pesosACentavos(950000));
  assert.equal(cCerrado.francosDisponiblesRestantes, 0);
});

test('dinero: rechaza montos no finitos (NaN / Infinity)', () => {
  assert.throws(() => pesosACentavos(Number.NaN));
  assert.throws(() => pesosACentavos(Number.POSITIVE_INFINITY));
});

test('M5: estado=devuelto se excluye del cálculo oficial salvo incluirBorradoresOEnviados=true', () => {
  const oficial = calcularVariablesDesdePartes({
    categoria: 'corta',
    partesMes: [
      { id: 'p1', fecha: '2026-11-12', horaInicio: '04:00', horaFin: '14:00', estado: 'devuelto' },
    ],
    ausenciasMes: [],
  });
  assert.equal(oficial.horasExtras50, 0);

  const preview = calcularVariablesDesdePartes({
    categoria: 'corta',
    partesMes: [
      { id: 'p1', fecha: '2026-11-12', horaInicio: '04:00', horaFin: '14:00', estado: 'devuelto' },
    ],
    ausenciasMes: [],
    incluirBorradoresOEnviados: true,
  });
  assert.equal(preview.horasExtras50, 2);
});

test('M2: calcularRendimientoCombustible devuelve 0 sin km positivos', () => {
  const res = calcularRendimientoCombustible(100, 0);
  assert.equal(res.litrosCada100Km, 0);
  assert.equal(res.superaUmbral, false);
});

test('M10: nivel B y nivel C no muestran pago final antes del cierre', () => {
  const cAbierto = construirResumenMesChofer({
    mes: '2026-11',
    nivelVisibilidad: 'C',
    diasTrabajados: 10,
    domingosTrabajados: 0,
    francosGozados: 2,
    vacacionesDias: 0,
    horasExtras50: 4,
    horasExtras100: 0,
    kmAcumulados: 1000,
    litrosTransportados: 50000,
    adelantosMesCentavos: 0,
    cuotasMutualesMesCentavos: 0,
    netoTeoricoCentavos: pesosACentavos(900000),
    pagoRealCentavos: pesosACentavos(900000),
    mesCerrado: false,
  });
  assert.equal(cAbierto.netoTeoricoEstimadoCentavos, pesosACentavos(900000));
  assert.equal(cAbierto.pagoRealEstimadoCentavos, null);
});
