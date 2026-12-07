-- Datos semilla realistas para Transporte Sereno (Porteña, Córdoba)
-- Flota de 7 camiones (5 regulares, 1 relevo, 1 barro), 24 posiciones de cubiertas c/u,
-- 2 empresas (Manfrey y Molfino / La Paulina), 8 tambos, 5 choferes + Empleador + Contaduría.

-- Parámetros del sistema
INSERT INTO public.parametros_sistema (clave, valor, descripcion) VALUES
  ('margen_error_pct', '0.2', 'Margen permitido carga/descarga mensual por empresa'),
  ('modo_calculo_margen', '"total"', 'total (D1) o exceso'),
  ('tope_adelanto_pct', '30', 'Tope porcentual de adelantos sobre neto teórico'),
  ('alertas_vencimiento_dias', '[15, 7, 0]', 'Anticipación en días para alertas de vencimiento'),
  ('valor_leche_centavos', '45000', 'Valor leche de referencia por litro ($450,00)'),
  ('nivel_visibilidad_chofer', '"B"', 'Visibilidad M10: B (operativo+adelantos+francos), C (+estimado), D (+pago final)')
ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor;

-- Empresas
INSERT INTO public.empresas (id, nombre, razon_social, cuit, esquema_tarifa, margen_permitido_pct) VALUES
  ('11111111-1111-1111-1111-111111111101', 'Manfrey', 'Manfrey Cooperativa de Tamberos Ltda.', '30-50111222-8', 'km_mas_litros', 0.20),
  ('11111111-1111-1111-1111-111111111102', 'Molfino', 'Molfino Hnos. S.A. (La Paulina)', '30-50333444-9', 'por_recorrido', 0.20)
ON CONFLICT (id) DO NOTHING;

-- Tambos
INSERT INTO public.tambos (id, empresa_id, numero_tambo, nombre, zona, tiene_camino_tierra, temperatura_habitual_c, promedio_litros_historico) VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', '104', 'La Esperanza', 'Porteña Norte', TRUE, 3.7, 3400),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', '108', 'San José', 'Porteña Norte', TRUE, 3.9, 2800),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111101', '115', 'El Ceibo', 'Freyre', FALSE, 3.8, 4100),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111101', '122', 'Don Pedro', 'Freyre', TRUE, 4.0, 2500),
  ('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111102', '201', 'Santa Rita', 'Brinkmann', TRUE, 3.6, 5200),
  ('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111102', '207', 'Los Álamos', 'Brinkmann', FALSE, 3.8, 3900),
  ('22222222-2222-2222-2222-222222222207', '11111111-1111-1111-1111-111111111102', '214', 'La Morocha', 'Seeber', TRUE, 4.1, 3100),
  ('22222222-2222-2222-2222-222222222208', '11111111-1111-1111-1111-111111111101', '130', 'Tambo Modelo', 'Porteña Sur', FALSE, 3.5, 4800)
ON CONFLICT (id) DO NOTHING;

-- Recorridos
INSERT INTO public.recorridos (id, empresa_id, nombre, km_estandar, tiene_camino_tierra) VALUES
  ('33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111101', 'Manfrey Porteña-Freyre', 115, TRUE),
  ('33333333-3333-3333-3333-333333333302', '11111111-1111-1111-1111-111111111102', 'La Paulina Brinkmann', 98, TRUE),
  ('33333333-3333-3333-3333-333333333303', '11111111-1111-1111-1111-111111111101', 'Manfrey Larga Troncal', 420, FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.recorrido_tambos (recorrido_id, tambo_id, orden) VALUES
  ('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222201', 1),
  ('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222202', 2),
  ('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222203', 3),
  ('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222204', 4),
  ('33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222205', 1),
  ('33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222206', 2),
  ('33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222207', 3),
  ('33333333-3333-3333-3333-333333333303', '22222222-2222-2222-2222-222222222208', 1)
ON CONFLICT DO NOTHING;

-- Tarifas
INSERT INTO public.tarifas_empresa (id, empresa_id, recorrido_id, esquema, vigente_desde, valor_por_recorrido_centavos, valor_por_km_centavos, valor_por_litro_centavos) VALUES
  ('44444444-4444-4444-4444-444444444401', '11111111-1111-1111-1111-111111111101', NULL, 'km_mas_litros', '2026-11-01', 0, 115000, 1250),
  ('44444444-4444-4444-4444-444444444402', '11111111-1111-1111-1111-111111111102', '33333333-3333-3333-3333-333333333302', 'por_recorrido', '2026-11-01', 24500000, 0, 0)
ON CONFLICT (id) DO NOTHING;

-- Flota de 7 camiones
INSERT INTO public.camiones (id, patente, modelo, anio, rol_flota, odometro_actual_km, proximo_service_km) VALUES
  ('55555555-5555-5555-5555-555555555501', 'AF123CD', 'Scania R450 Cisterna', 2022, 'regular', 214500, 220000),
  ('55555555-5555-5555-5555-555555555502', 'AE456FG', 'Mercedes Axor 2041', 2021, 'regular', 289100, 290000),
  ('55555555-5555-5555-5555-555555555503', 'AD789HJ', 'Iveco Stralis 440', 2020, 'regular', 312000, 325000),
  ('55555555-5555-5555-5555-555555555504', 'AG234KL', 'Volvo FH 460', 2023, 'regular', 142300, 155000),
  ('55555555-5555-5555-5555-555555555505', 'AC890MN', 'Scania G410', 2019, 'regular', 418900, 420000),
  ('55555555-5555-5555-5555-555555555506', 'AB555PQ', 'Mercedes 1938S', 2018, 'relevo', 512000, 520000),
  ('55555555-5555-5555-5555-555555555507', 'AE999RS', 'Ford Cargo 1933 6x4', 2021, 'barro', 176400, 185000)
ON CONFLICT (id) DO NOTHING;

-- Inicializar las 24 posiciones de cubiertas para cada camión (22 rodado + 2 auxilios)
INSERT INTO public.cubiertas (camion_id, posicion, marca, dot, profundidad_mm, km_acumulados, recapados, estado)
SELECT
  c.id,
  pos.codigo,
  CASE WHEN pos.codigo IN ('E1_IZQ','E1_DER') THEN 'Michelin X Multi' ELSE 'Fate Cargo DR' END,
  '1824',
  CASE WHEN pos.codigo IN ('E1_IZQ','E1_DER') THEN 11.5 ELSE 9.5 END,
  24000,
  0,
  CASE WHEN pos.codigo LIKE 'AUX_%' THEN 'auxilio' ELSE 'montada' END
FROM public.camiones c
CROSS JOIN (
  VALUES
    ('E1_IZQ'),('E1_DER'),
    ('E2_IZQ_EXT'),('E2_IZQ_INT'),('E2_DER_INT'),('E2_DER_EXT'),
    ('E3_IZQ_EXT'),('E3_IZQ_INT'),('E3_DER_INT'),('E3_DER_EXT'),
    ('C1_IZQ_EXT'),('C1_IZQ_INT'),('C1_DER_INT'),('C1_DER_EXT'),
    ('C2_IZQ_EXT'),('C2_IZQ_INT'),('C2_DER_INT'),('C2_DER_EXT'),
    ('C3_IZQ_EXT'),('C3_IZQ_INT'),('C3_DER_INT'),('C3_DER_EXT'),
    ('AUX_1'),('AUX_2')
) AS pos(codigo)
ON CONFLICT DO NOTHING;

-- Empleados (5 choferes + Gastón padre que maneja)
INSERT INTO public.empleados (id, nombre, dni, cuil, categoria, fecha_ingreso, antiguedad_pct, es_relevo, camion_habitual_id, recorrido_habitual_id) VALUES
  ('66666666-6666-6666-6666-666666666601', 'Carlos Gómez', '30111222', '20-30111222-3', 'corta', '2018-04-01', 8.00, FALSE, '55555555-5555-5555-5555-555555555501', '33333333-3333-3333-3333-333333333301'),
  ('66666666-6666-6666-6666-666666666602', 'Diego Fernández', '32444555', '20-32444555-4', 'corta', '2020-07-15', 6.00, FALSE, '55555555-5555-5555-5555-555555555502', '33333333-3333-3333-3333-333333333302'),
  ('66666666-6666-6666-6666-666666666603', 'Lucas Peralta', '34777888', '20-34777888-1', 'corta', '2022-03-10', 4.00, FALSE, '55555555-5555-5555-5555-555555555503', '33333333-3333-3333-3333-333333333301'),
  ('66666666-6666-6666-6666-666666666604', 'Miguel Torres', '28999888', '20-28999888-7', 'larga', '2016-02-01', 10.00, FALSE, '55555555-5555-5555-5555-555555555504', '33333333-3333-3333-3333-333333333303'),
  ('66666666-6666-6666-6666-666666666605', 'Luis Sánchez', '36222333', '20-36222333-9', 'corta', '2024-01-10', 2.00, TRUE, '55555555-5555-5555-5555-555555555506', '33333333-3333-3333-3333-333333333302'),
  ('66666666-6666-6666-6666-666666666699', 'Gastón Sereno', '22111333', '20-22111333-5', 'corta', '2010-01-01', 0.00, FALSE, '55555555-5555-5555-5555-555555555505', '33333333-3333-3333-3333-333333333301')
ON CONFLICT (id) DO NOTHING;

-- Perfiles de acceso (PIN hashed con SHA-256 + salt por usuario vía app.hash_pin)
INSERT INTO public.perfiles (id, auth_user_id, alias, nombre_visible, rol, empleado_id, pin_hash) VALUES
  ('77777777-7777-7777-7777-777777777701', 'aaaa1111-1111-1111-1111-111111111101', 'papa', 'Gastón Sereno (Empleador)', 'empleador', '66666666-6666-6666-6666-666666666699', app.hash_pin('1234')),
  ('77777777-7777-7777-7777-777777777702', 'aaaa1111-1111-1111-1111-111111111102', 'mama', 'Contaduría Sereno', 'contaduria', NULL, app.hash_pin('5678')),
  ('77777777-7777-7777-7777-777777777703', 'aaaa1111-1111-1111-1111-111111111103', 'carlos', 'Carlos Gómez', 'empleado', '66666666-6666-6666-6666-666666666601', app.hash_pin('1111')),
  ('77777777-7777-7777-7777-777777777704', 'aaaa1111-1111-1111-1111-111111111104', 'miguel', 'Miguel Torres', 'empleado', '66666666-6666-6666-6666-666666666604', app.hash_pin('2222')),
  ('77777777-7777-7777-7777-777777777705', 'aaaa1111-1111-1111-1111-111111111105', 'diego', 'Diego Fernández', 'empleado', '66666666-6666-6666-6666-666666666602', app.hash_pin('3333'))
ON CONFLICT (id) DO NOTHING;

-- Escala salarial vigente 2026-11
INSERT INTO public.escalas_salariales (
  mes, basico_corta_centavos, basico_larga_centavos, divisor_horas, recargo_extra_50, recargo_extra_100,
  tarifa_km_423_centavos, tarifa_km_424_centavos, valor_comida_centavos, valor_viatico_centavos,
  valor_domingo_centavos, valor_franco_no_gozado_centavos, cuota_afiliacion_fija_centavos
) VALUES (
  '2026-11', 96000000, 105600000, 192, 1.50, 2.00, 12000, 12000, 1450000, 980000, 4500000, 4500000, 850000
) ON CONFLICT (mes) DO NOTHING;

-- Rubros oficiales de mamá (empresa y personales)
INSERT INTO public.rubros_gasto (id, nombre, ambito, requiere_camion) VALUES
  ('88888888-8888-8888-8888-888888888801', 'Combustibles', 'empresa', TRUE),
  ('88888888-8888-8888-8888-888888888802', 'Repuestos y reparaciones', 'empresa', TRUE),
  ('88888888-8888-8888-8888-888888888803', 'Gomas', 'empresa', TRUE),
  ('88888888-8888-8888-8888-888888888804', 'Seguros', 'empresa', FALSE),
  ('88888888-8888-8888-8888-888888888805', 'Sueldos y aportes', 'empresa', FALSE),
  ('88888888-8888-8888-8888-888888888806', 'Alquiler tanque', 'empresa', FALSE),
  ('88888888-8888-8888-8888-888888888807', 'Planes ARCA e impuestos', 'empresa', FALSE),
  ('88888888-8888-8888-8888-888888888820', 'Servicios públicos y celulares', 'personal', FALSE),
  ('88888888-8888-8888-8888-888888888821', 'Colegio / Universidad', 'personal', FALSE),
  ('88888888-8888-8888-8888-888888888822', 'Tarjetas y préstamos personales', 'personal', FALSE)
ON CONFLICT DO NOTHING;

-- Préstamo de mutual (3 choferes)
INSERT INTO public.prestamos_mutual (id, empleado_id, mutual, monto_total_centavos, cuota_mensual_centavos, cantidad_cuotas, cuotas_pagadas) VALUES
  ('99999999-9999-9999-9999-999999999901', '66666666-6666-6666-6666-666666666601', 'Mutual Porteña', 60000000, 5000000, 12, 4)
ON CONFLICT (id) DO NOTHING;

-- Partes diarios de prueba (uno limpio enviado, uno aprobado)
INSERT INTO public.partes_diarios (id, fecha, empleado_id, camion_id, recorrido_id, hora_inicio, hora_fin, km_salida, km_llegada, estado) VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', '2026-11-24', '66666666-6666-6666-6666-666666666601', '55555555-5555-5555-5555-555555555501', '33333333-3333-3333-3333-333333333301', '03:30', '12:30', 214385, 214500, 'enviado'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', '2026-11-23', '66666666-6666-6666-6666-666666666604', '55555555-5555-5555-5555-555555555504', '33333333-3333-3333-3333-333333333303', '04:00', '15:00', 141880, 142300, 'aprobado')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.viajes (id, parte_id, numero_viaje, recorrido_id, empresa_id, camion_id, km_recorridos, hora_salida, hora_llegada) VALUES
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 1, '33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111101', '55555555-5555-5555-5555-555555555501', 115, '03:30', '12:00'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 1, '33333333-3333-3333-3333-333333333303', '11111111-1111-1111-1111-111111111101', '55555555-5555-5555-5555-555555555504', 420, '04:00', '14:45')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cargas_tambo (viaje_id, empresa_id, tambo_id, litros, temperatura_c, acidez_ok, metodo_medicion, numero_remito, foto_ticket_path) VALUES
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', 3450, 3.7, TRUE, 'caudalimetro', '0001-00001001', 'partes/2026-11/ticket-1001.webp'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', '11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222208', 4820, 3.5, TRUE, 'caudalimetro', '0001-00001002', 'partes/2026-11/ticket-1002.webp')
ON CONFLICT DO NOTHING;

INSERT INTO public.descargas_fabrica (viaje_id, empresa_id, litros_descargados) VALUES
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111101', 3448),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', '11111111-1111-1111-1111-111111111101', 4815)
ON CONFLICT DO NOTHING;

-- Cheques y vencimientos de muestra
INSERT INTO public.cheques (tipo, formato, ambito, numero, banco, origen_contraparte, concepto, fecha_emision, fecha_pago, monto_centavos, estado) VALUES
  ('recibido', 'echeq', 'empresa', 'ECHQ-990011', 'Banco Nación', 'Manfrey', 'Liquidación quincena', '2026-11-15', '2026-11-26', 450000000, 'pendiente'),
  ('emitido', 'fisico', 'empresa', 'CHQ-441122', 'Banco Córdoba', 'Estación YPF Porteña', 'Gasoil flota', '2026-11-10', '2026-11-28', 195000000, 'pendiente');

INSERT INTO public.vencimientos (entidad_tipo, camion_id, empleado_id, tipo_documento, fecha_vencimiento, dias_aviso) VALUES
  ('camion', '55555555-5555-5555-5555-555555555501', NULL, 'VTV Técnica', '2026-11-30', 15),
  ('empleado', NULL, '66666666-6666-6666-6666-666666666601', 'Licencia LINTI', '2026-12-20', 15);
