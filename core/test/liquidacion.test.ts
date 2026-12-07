import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pesosACentavos,
  calcularReciboTeorico,
  calcularPagoReal,
  calcularVariablesDesdePartes,
  clonarEscalaConPorcentaje,
  generarLineasHolistor,
  type EscalaSalarialMensual,
  type EmpleadoLiquidacionInput,
} from '../src/index.ts';

const escalaBase: EscalaSalarialMensual = {
  mes: '2026-11',
  basicoCortaCentavos: pesosACentavos(960000), // $5.000/h sobre 192
  basicoLargaCentavos: pesosACentavos(1056000),
  divisorHoras: 192,
  recargoExtra50: 1.5,
  recargoExtra100: 2.0,
  tarifaKm423RemunerativoCentavos: pesosACentavos(120),
  tarifaKm424NoRemunerativoCentavos: pesosACentavos(120),
  valorComidaUnidadCentavos: pesosACentavos(14500),
  valorViaticoUnidadCentavos: pesosACentavos(9800),
  valorDomingoCentavos: pesosACentavos(45000),
  valorFrancoNoGozadoCentavos: pesosACentavos(45000),
  pctJubilacion: 11,
  pctLey19032: 3,
  pctObraSocial: 3,
  pctCuotaSindical: 3,
  pctSeguroSepelio: 1.5,
  cuotaAfiliacionFijaCentavos: pesosACentavos(8500),
};

const choferCorta: EmpleadoLiquidacionInput = {
  id: 'emp-1',
  nombre: 'Carlos Gómez',
  cuil: '20-30111222-3',
  categoria: 'corta',
  antiguedadPct: 8,
  adheridoAfiliacion: true,
};

const choferLarga: EmpleadoLiquidacionInput = {
  id: 'emp-2',
  nombre: 'Miguel Torres',
  cuil: '20-28999888-7',
  categoria: 'larga',
  antiguedadPct: 10,
  adheridoAfiliacion: true,
};

test('Recibo teórico corta distancia reproduce conceptos y redondeo al centavo exacto', () => {
  const recibo = calcularReciboTeorico(escalaBase, choferCorta, {
    diasDelMes: 30,
    horasExtras50: 20,
    horasExtras100: 8,
    unidadesComida: 24,
    unidadesViatico: 24,
    domingosTrabajados: 1,
    francosNoGozados: 1,
  });

  // Valor hora = 960.000 / 192 = 5.000
  // Extra 50% (20h) = 5.000 * 1.5 * 20 = 150.000
  // Extra 100% (8h) = 5.000 * 2 * 8 = 80.000
  // Base antigüedad = 960.000 + 150.000 + 80.000 = 1.190.000
  // Antigüedad 8% = 95.200
  // Total Remunerativo = 1.285.200
  assert.equal(recibo.totalRemunerativoCentavos, pesosACentavos(1285200));

  // No remunerativo = 24*14.500 + 24*9.800 + 45.000 + 45.000 = 348.000 + 235.200 + 90.000 = 673.200
  assert.equal(recibo.totalNoRemunerativoCentavos, pesosACentavos(673200));

  // Descuentos = 11% (141.372) + 3% (38.556)*3 + 1.5% (19.278) + 8.500 = 284.818
  assert.equal(recibo.totalDescuentosCentavos, pesosACentavos(284818));
  assert.equal(
    recibo.netoTeoricoCentavos,
    pesosACentavos(1285200) + pesosACentavos(673200) - pesosACentavos(284818),
  );
});

test('Recibo teórico larga distancia separa km remunerativos 4.2.3 y no remunerativos 4.2.4', () => {
  const recibo = calcularReciboTeorico(escalaBase, choferLarga, {
    kmItem423A: 1200,
    kmItem423B: 800,
    kmItem424A: 1500,
    kmItem424B: 500,
  });

  // Basico = 1.056.000; Km 4.2.3 = 2000 * 120 = 240.000; Base antig = 1.296.000; Antig 10% = 129.600
  assert.equal(recibo.totalRemunerativoCentavos, pesosACentavos(1425600));
  // Km 4.2.4 = 2000 * 120 = 240.000
  assert.equal(recibo.totalNoRemunerativoCentavos, pesosACentavos(240000));
});

test('Redondeo individual por cada descuento antes de sumar (centavos impares)', () => {
  const escalaImpar: EscalaSalarialMensual = {
    ...escalaBase,
    basicoCortaCentavos: 100003, // $1000.03
    cuotaAfiliacionFijaCentavos: 0,
  };
  const recibo = calcularReciboTeorico(escalaImpar, { ...choferCorta, antiguedadPct: 0 }, {});
  // 11%: 11000.33 -> 11000; 3%: 3000.09 -> 3000 (x3 = 9000); 1.5%: 1500.045 -> 1500
  // Suma individual = 21500 (mientras que 21.5% directo sería 21500.645 -> 21501)
  assert.equal(recibo.totalDescuentosCentavos, 21500);
});

test('Pago real aplica aguinaldo adicional, adelantos y cuotas de mutuales sobre neto teórico', () => {
  const recibo = calcularReciboTeorico(escalaBase, choferCorta, { unidadesComida: 10 });
  const completo = calcularPagoReal(recibo, [
    { tipo: 'aguinaldo_adicional', concepto: 'Diferencia SAC', montoCentavos: pesosACentavos(80000) },
    { tipo: 'adelanto', concepto: 'Adelanto quincena', montoCentavos: -pesosACentavos(100000) },
    { tipo: 'cuota_mutual', concepto: 'Mutual 3/12', montoCentavos: -pesosACentavos(42000) },
  ]);

  assert.equal(completo.totalAjustesCentavos, -pesosACentavos(62000));
  assert.equal(completo.pagoRealCentavos, recibo.netoTeoricoCentavos - pesosACentavos(62000));
});

test('M5: calcularVariablesDesdePartes deduce extras 50%/100%, comida, viático, domingos y francos no gozados', () => {
  const vars = calcularVariablesDesdePartes({
    categoria: 'corta',
    partesMes: [
      // Viernes 10 horas -> 2h al 50%
      { id: 'p1', fecha: '2026-11-06', horaInicio: '04:00', horaFin: '14:00', estado: 'aprobado' },
      // Sábado 05:00 a 15:00 (10 horas; excede 2h y termina 15:00 -> 2h al 100%)
      { id: 'p2', fecha: '2026-11-07', horaInicio: '05:00', horaFin: '15:00', estado: 'aprobado' },
      // Domingo 6 horas -> 6h al 100% + 1 domingo trabajado
      { id: 'p3', fecha: '2026-11-08', horaInicio: '04:00', horaFin: '10:00', estado: 'aprobado' },
      // Borrador ignorado por defecto
      { id: 'p4', fecha: '2026-11-09', horaInicio: '04:00', horaFin: '14:00', estado: 'borrador' },
    ],
    ausenciasMes: [
      { fecha: '2026-11-10', tipo: 'franco', aprobada: true },
      { fecha: '2026-11-17', tipo: 'franco', aprobada: true },
      { fecha: '2026-11-24', tipo: 'franco', aprobada: false }, // no aprobada no descuenta
    ],
  });

  assert.equal(vars.horasExtras50, 2);
  assert.equal(vars.horasExtras100, 8);
  assert.equal(vars.unidadesComida, 3);
  assert.equal(vars.unidadesViatico, 3);
  assert.equal(vars.domingosTrabajados, 1);
  assert.equal(vars.francosGozados, 2);
  assert.equal(vars.francosNoGozados, 4);
  assert.equal(vars.trazabilidadPorDia.length, 3);
});

test('M5: calcularVariablesDesdePartes distribuye km en larga distancia (4.2.3 y 4.2.4)', () => {
  const vars = calcularVariablesDesdePartes({
    categoria: 'larga',
    partesMes: [
      { id: 'l1', fecha: '2026-11-02', horaInicio: '04:00', horaFin: '14:00', kmRecorridos: 600, estado: 'aprobado' },
      { id: 'l2', fecha: '2026-11-04', horaInicio: '04:00', horaFin: '15:00', kmRecorridos: 400, estado: 'bloqueado' },
    ],
    ausenciasMes: [],
  });

  assert.equal((vars.kmItem423A ?? 0) + (vars.kmItem423B ?? 0), 500);
  assert.equal((vars.kmItem424A ?? 0) + (vars.kmItem424B ?? 0), 500);
});

test('M8: clonarEscalaConPorcentaje aplica aumento paritario en centavos exactos', () => {
  const diciembre = clonarEscalaConPorcentaje(escalaBase, '2026-12', 5);
  assert.equal(diciembre.mes, '2026-12');
  assert.equal(diciembre.basicoCortaCentavos, pesosACentavos(1008000));
  assert.equal(diciembre.valorComidaUnidadCentavos, pesosACentavos(15225));
  assert.equal(diciembre.pctJubilacion, 11);
});

test('M9: generarLineasHolistor entrega los códigos oficiales del convenio', () => {
  const recibo = calcularReciboTeorico(escalaBase, choferCorta, {
    horasExtras50: 4,
    unidadesComida: 10,
  });
  const lineas = generarLineasHolistor(recibo, choferCorta.cuil);
  const codigos = lineas.map((l) => l.codigo);
  assert.ok(codigos.includes('001000'));
  assert.ok(codigos.includes('002000'));
  assert.ok(codigos.includes('018801'));
  assert.ok(codigos.includes('014400'));
  assert.ok(codigos.includes('030000'));
  assert.ok(codigos.includes('034005'));
});
