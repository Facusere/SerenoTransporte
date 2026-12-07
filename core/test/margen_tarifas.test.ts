import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pesosACentavos,
  evaluarMargenViajePreventivo,
  calcularMargenMensualEmpresa,
  calcularIngresoViaje,
  seleccionarTarifaVigente,
  clonarTarifaConPorcentaje,
  detectarCambioTarifaEnLiquidacion,
  type TarifaEmpresa,
} from '../src/index.ts';

test('Margen preventivo por viaje detecta exceso sobre 0,2 %', () => {
  const ok = evaluarMargenViajePreventivo(10000, 9985, 0.2);
  assert.equal(ok.diferenciaLitros, 15);
  assert.equal(ok.porcentajeDiferencia, 0.15);
  assert.equal(ok.superaMargenPreventivo, false);

  const exceso = evaluarMargenViajePreventivo(10000, 9970, 0.2);
  assert.equal(exceso.diferenciaLitros, 30);
  assert.equal(exceso.porcentajeDiferencia, 0.3);
  assert.equal(exceso.superaMargenPreventivo, true);
});

test('Margen mensual por empresa soporta modo total (D1) y modo exceso', () => {
  const viajes = [
    { viajeId: 'v1', empresaId: 'manfrey', litrosCargados: 50000, litrosDescargados: 49950 }, // 50L
    { viajeId: 'v2', empresaId: 'manfrey', litrosCargados: 50000, litrosDescargados: 49800 }, // 200L
    { viajeId: 'v3', empresaId: 'molfino', litrosCargados: 40000, litrosDescargados: 39990 },
  ];
  // Total Manfrey = 100.000 L cargados, 99.750 L descargados -> merma 250 L (0.25% > 0.2%)
  // Margen permitido = 200 L
  const totalModo = calcularMargenMensualEmpresa({
    empresaId: 'manfrey',
    viajes,
    margenPermitidoPct: 0.2,
    valorLecheCentavos: pesosACentavos(450),
    modo: 'total',
  });
  assert.equal(totalModo.superaMargen, true);
  assert.equal(totalModo.litrosDescontables, 250);
  assert.equal(totalModo.descuentoEsperadoCentavos, pesosACentavos(250 * 450));

  const excesoModo = calcularMargenMensualEmpresa({
    empresaId: 'manfrey',
    viajes,
    margenPermitidoPct: 0.2,
    valorLecheCentavos: pesosACentavos(450),
    modo: 'exceso',
  });
  assert.equal(excesoModo.litrosDescontables, 50);
  assert.equal(excesoModo.descuentoEsperadoCentavos, pesosACentavos(50 * 450));
});

test('Tarifas por recorrido (Molfino) y por km + litros cargados (Manfrey)', () => {
  const tarifas: TarifaEmpresa[] = [
    {
      id: 't-molf-base',
      empresaId: 'molfino',
      esquema: 'por_recorrido',
      recorridoId: 'rec-1',
      vigenteDesde: '2026-10-01',
      valorPorRecorridoCentavos: pesosACentavos(210000),
      valorPorKmCentavos: 0,
      valorPorLitroCentavos: 0,
    },
    {
      id: 't-manf-nov',
      empresaId: 'manfrey',
      esquema: 'km_mas_litros',
      vigenteDesde: '2026-11-01',
      valorPorRecorridoCentavos: 0,
      valorPorKmCentavos: pesosACentavos(1100),
      valorPorLitroCentavos: pesosACentavos(12),
    },
  ];

  const vigenteMolf = seleccionarTarifaVigente(tarifas, 'molfino', 'rec-1', '2026-11-15');
  assert.ok(vigenteMolf);
  assert.equal(
    calcularIngresoViaje(
      { viajeId: 'v1', empresaId: 'molfino', recorridoId: 'rec-1', litrosCargados: 12000, kmRecorridos: 95 },
      vigenteMolf,
    ),
    pesosACentavos(210000),
  );

  const vigenteManf = seleccionarTarifaVigente(tarifas, 'manfrey', 'rec-2', '2026-11-15');
  assert.ok(vigenteManf);
  // 100 * 1100 + 15000 * 12 = 110.000 + 180.000 = 290.000
  assert.equal(
    calcularIngresoViaje(
      { viajeId: 'v2', empresaId: 'manfrey', recorridoId: 'rec-2', litrosCargados: 15000, kmRecorridos: 100 },
      vigenteManf,
    ),
    pesosACentavos(290000),
  );
});

test('M8: clonarTarifaConPorcentaje y detectarCambioTarifaEnLiquidacion', () => {
  const actual: TarifaEmpresa = {
    id: 't-molf',
    empresaId: 'molfino',
    esquema: 'por_recorrido',
    vigenteDesde: '2026-10-01',
    valorPorRecorridoCentavos: pesosACentavos(200000),
    valorPorKmCentavos: 0,
    valorPorLitroCentavos: 0,
  };
  const clonada = clonarTarifaConPorcentaje(actual, '2026-11-01', 10);
  assert.equal(clonada.valorPorRecorridoCentavos, pesosACentavos(220000));

  const deteccion = detectarCambioTarifaEnLiquidacion({
    liquidacionFabrica: {
      empresaId: 'molfino',
      totalFacturadoFabricaCentavos: pesosACentavos(432000), // +8% sobre 400.000
      totalLitrosFabrica: 24000,
      totalKmFabrica: 180,
    },
    viajesPropios: [
      { viajeId: 'v1', empresaId: 'molfino', recorridoId: 'r1', litrosCargados: 12000, kmRecorridos: 90 },
      { viajeId: 'v2', empresaId: 'molfino', recorridoId: 'r1', litrosCargados: 12000, kmRecorridos: 90 },
    ],
    tarifaActual: actual,
    fechaNuevaVigencia: '2026-11-01',
  });

  assert.equal(deteccion.cambioDetectado, true);
  assert.equal(deteccion.variacionPorcentual, 8);
  assert.equal(deteccion.tarifaSugerida?.valorPorRecorridoCentavos, pesosACentavos(216000));
});
