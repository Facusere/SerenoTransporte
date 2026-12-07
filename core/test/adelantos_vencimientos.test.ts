import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pesosACentavos,
  sumarCentavos,
  dividirEnCuotasExactas,
  validarAdelantoConTope,
  generarPlanCuotas,
  calcularEstadoPrestamoMutual,
  evaluarSemaforoVencimiento,
  decodificarDot,
  validarCambioPosicionCubierta,
  evaluarEstadoCubierta,
  evaluarServiceCamion,
} from '../src/index.ts';

test('dividirEnCuotasExactas conserva hasta el último centavo', () => {
  const cuotas = dividirEnCuotasExactas(10000, 3); // $100.00 en 3 cuotas
  assert.deepEqual(cuotas, [3334, 3333, 3333]);
  assert.equal(sumarCentavos(cuotas), 10000);
});

test('validarAdelantoConTope aplica tope 30 % sobre neto teórico', () => {
  const ok = validarAdelantoConTope({
    montoSolicitadoCentavos: pesosACentavos(250000),
    adelantosPreviosMesCentavos: pesosACentavos(50000),
    netoTeoricoCentavos: pesosACentavos(1000000),
    topePct: 30,
  });
  assert.equal(ok.aprobadoPorTope, true);
  assert.equal(ok.disponibleRestanteCentavos, 0);

  const excedido = validarAdelantoConTope({
    montoSolicitadoCentavos: pesosACentavos(260000),
    adelantosPreviosMesCentavos: pesosACentavos(50000),
    netoTeoricoCentavos: pesosACentavos(1000000),
    topePct: 30,
  });
  assert.equal(excedido.aprobadoPorTope, false);
});

test('generarPlanCuotas y calcularEstadoPrestamoMutual', () => {
  const plan = generarPlanCuotas(pesosACentavos(100000), 4, '2026-11');
  assert.equal(plan[0].mesDescuento, '2026-11');
  assert.equal(plan[3].mesDescuento, '2027-02');

  const estado = calcularEstadoPrestamoMutual({
    id: 'pr-1',
    empleadoId: 'emp-1',
    mutual: 'Mutual Porteña',
    montoTotalCentavos: pesosACentavos(600000),
    cuotaMensualCentavos: pesosACentavos(50000),
    cantidadCuotas: 12,
    cuotasPagadas: 4,
  });
  assert.equal(estado.cuotasRestantes, 8);
  assert.equal(estado.saldoRestanteCentavos, pesosACentavos(400000));
  assert.equal(estado.etiquetaProgreso, 'Cuota 5 de 12');
});

test('Semáforo de vencimientos y alertas 15/7/0 días', () => {
  const hoy = '2026-11-25';
  const verde = evaluarSemaforoVencimiento('2026-12-20', hoy);
  assert.equal(verde.estado, 'verde');
  assert.equal(verde.debeAlertar, false);

  const aviso15 = evaluarSemaforoVencimiento('2026-12-10', hoy);
  assert.equal(aviso15.estado, 'verde');
  assert.equal(aviso15.debeAlertar, true);
  assert.equal(aviso15.alertaCoincidente, 15);

  const amarillo = evaluarSemaforoVencimiento('2026-12-02', hoy);
  assert.equal(amarillo.estado, 'amarillo');
  assert.equal(amarillo.debeAlertar, true);

  const rojo = evaluarSemaforoVencimiento('2026-11-20', hoy);
  assert.equal(rojo.estado, 'rojo');
  assert.equal(rojo.debeAlertar, true);
});

test('Cubiertas: decodifica DOT, alerta por mm bajos y bloquea recapada en eje direccional', () => {
  assert.deepEqual(decodificarDot('1823'), { semana: 18, anio: 2023 });
  assert.equal(decodificarDot('9923'), null);

  const bloqueo = validarCambioPosicionCubierta({ recapados: 1 }, 'E1_IZQ');
  assert.equal(bloqueo.permitido, false);

  const okTrasero = validarCambioPosicionCubierta({ recapados: 1 }, 'E2_IZQ_EXT');
  assert.equal(okTrasero.permitido, true);

  const evalCritica = evaluarEstadoCubierta(
    {
      id: 'cub-1',
      posicion: 'E1_DER',
      marca: 'Michelin',
      dot: '1222',
      profundidadMm: 2.4,
      recapados: 0,
      kmAcumulados: 95000,
    },
    '2026-11-25',
  );
  assert.equal(evalCritica.semaforo, 'rojo');
});

test('evaluarServiceCamion calcula alerta de mantenimiento preventivo por km', () => {
  assert.equal(evaluarServiceCamion(148000, 155000).estado, 'verde');
  assert.equal(evaluarServiceCamion(154000, 155000).estado, 'amarillo');
  assert.equal(evaluarServiceCamion(155500, 155000).estado, 'rojo');
});
