import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluarAlertaJornadaExtendida,
  evaluarTopeRetencionesLct,
} from '../src/validacionesLegales.ts';

test('evaluarTopeRetencionesLct exige centavos enteros y rechaza coma flotante', () => {
  assert.throws(
    () =>
      evaluarTopeRetencionesLct({
        totalRemunerativoCentavos: 100000.5,
        totalNoRemunerativoCentavos: 0,
        netoTeoricoCentavos: 80000,
        adelantosMesCentavos: 0,
        cuotasMutualesMesCentavos: 0,
      }),
    RangeError,
  );
});

test('evaluarTopeRetencionesLct no alerta cuando los descuentos están debajo del 20% bruto y 30% neto', () => {
  const res = evaluarTopeRetencionesLct({
    totalRemunerativoCentavos: 100_000_00, // $ 100.000
    totalNoRemunerativoCentavos: 20_000_00, // $ 20.000 -> bruto $ 120.000 -> 20% = $ 24.000
    netoTeoricoCentavos: 100_000_00, // 30% = $ 30.000
    adelantosMesCentavos: 10_000_00, // $ 10.000
    cuotasMutualesMesCentavos: 5_000_00, // $ 5.000 -> total $ 15.000
  });

  assert.equal(res.brutoTotalCentavos, 120_000_00);
  assert.equal(res.totalRetencionesInternasCentavos, 15_000_00);
  assert.equal(res.topeReferencia20BrutoCentavos, 24_000_00);
  assert.equal(res.topeAdelanto30NetoCentavos, 30_000_00);
  assert.equal(res.superaReferencia20Bruto, false);
  assert.equal(res.superaTope30Neto, false);
  assert.equal(res.requiereRevisionContable, false);
  assert.equal(res.mensajeLegal, null);
});

test('evaluarTopeRetencionesLct detecta exceso sobre tope LCT y pide autorización escrita', () => {
  const res = evaluarTopeRetencionesLct({
    totalRemunerativoCentavos: 100_000_00,
    totalNoRemunerativoCentavos: 20_000_00,
    netoTeoricoCentavos: 100_000_00,
    adelantosMesCentavos: 20_000_00,
    cuotasMutualesMesCentavos: 15_000_00, // total $ 35.000 > $ 24.000 y > $ 30.000
  });

  assert.equal(res.superaReferencia20Bruto, true);
  assert.equal(res.superaTope30Neto, true);
  assert.equal(res.requiereRevisionContable, true);
  assert.equal(res.porcentajeSobreNeto, 35);
  assert.match(res.mensajeLegal ?? '', /Arts\. 130–133 LCT/i);
});

test('evaluarAlertaJornadaExtendida respeta cruces de medianoche y alerta en >12h o <30m', () => {
  const normal = evaluarAlertaJornadaExtendida('04:00', '12:30');
  assert.equal(normal.duracionMinutos, 510);
  assert.equal(normal.alerta, false);

  const nocturno = evaluarAlertaJornadaExtendida('22:00', '05:30');
  assert.equal(nocturno.duracionMinutos, 450);
  assert.equal(nocturno.alerta, false);

  const extendida = evaluarAlertaJornadaExtendida('03:30', '19:00');
  assert.equal(extendida.duracionMinutos, 930);
  assert.equal(extendida.alerta, true);
  assert.match(extendida.motivo ?? '', /supera las 12 horas/i);

  const muyCorta = evaluarAlertaJornadaExtendida('08:00', '08:10');
  assert.equal(muyCorta.duracionMinutos, 10);
  assert.equal(muyCorta.alerta, true);
  assert.match(muyCorta.motivo ?? '', /solo 10 min/i);
});
