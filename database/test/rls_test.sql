-- Suite completa de pruebas de RLS, integridad, auditoría y RPCs para Transporte Sereno
-- Compatible con psql (database/test/run.sh) y PGlite (database/test/run-pglite.mjs).

CREATE TEMP TABLE _test_assertions (
  nro SERIAL PRIMARY KEY,
  caso TEXT NOT NULL
);
COMMIT;

-- =====================================================================
-- BLOQUE 1: Maestros y acceso anónimo
-- =====================================================================
BEGIN;
SET LOCAL ROLE anon;
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  BEGIN
    PERFORM 1 FROM public.empleados LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'anon no debería leer empleados'; END IF;

  v_err := FALSE;
  BEGIN
    PERFORM 1 FROM public.partes_diarios LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'anon no debería leer partes_diarios'; END IF;

  v_err := FALSE;
  BEGIN
    PERFORM 1 FROM public.cheques LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'anon no debería leer cheques'; END IF;

  v_err := FALSE;
  BEGIN
    PERFORM 1 FROM public.audit_log LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'anon no debería leer audit_log'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('1. anon bloqueado en empleados'),
  ('2. anon bloqueado en partes_diarios'),
  ('3. anon bloqueado en cheques'),
  ('4. anon bloqueado en audit_log');
COMMIT;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true); -- carlos (empleado)
DO $$
DECLARE v_cnt INT; v_err BOOLEAN := FALSE;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.empresas;
  IF v_cnt < 2 THEN RAISE EXCEPTION 'empleado debe ver empresas'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.tambos;
  IF v_cnt < 8 THEN RAISE EXCEPTION 'empleado debe ver tambos'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.recorridos;
  IF v_cnt < 3 THEN RAISE EXCEPTION 'empleado debe ver recorridos'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.camiones;
  IF v_cnt < 7 THEN RAISE EXCEPTION 'empleado debe ver camiones'; END IF;

  BEGIN
    INSERT INTO public.empresas (nombre, esquema_tarifa) VALUES ('Ilegal', 'por_recorrido');
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'empleado no puede crear empresas'; END IF;

  UPDATE public.camiones SET modelo = 'Hackeado';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no puede editar camiones'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('5. empleado lee empresas'),
  ('6. empleado lee tambos'),
  ('7. empleado lee recorridos'),
  ('8. empleado lee camiones'),
  ('9. empleado no puede insertar empresas'),
  ('10. empleado no puede editar camiones');
COMMIT;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true); -- mama (contaduria)
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO public.tambos (empresa_id, numero_tambo, nombre) VALUES ('11111111-1111-1111-1111-111111111101', '999', 'X');
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'contaduria no edita maestros de tambos'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES ('11. contaduria no puede editar maestros');
COMMIT;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111101', true); -- papa (empleador)
DO $$
DECLARE v_cnt INT;
BEGIN
  INSERT INTO public.tambos (empresa_id, numero_tambo, nombre) VALUES ('11111111-1111-1111-1111-111111111101', '998', 'Nuevo Tambo');
  SELECT COUNT(*) INTO v_cnt FROM public.tambos WHERE numero_tambo = '998';
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'empleador debe poder crear tambos'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES ('12. empleador crea maestros');
COMMIT;

-- =====================================================================
-- BLOQUE 2: Aislamiento de empleados, perfiles y partes diarios
-- =====================================================================
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true); -- carlos
DO $$
DECLARE v_cnt INT; v_err BOOLEAN := FALSE;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.empleados;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'empleado solo ve su propia ficha (vio %)', v_cnt; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.perfiles;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'empleado solo ve su propio perfil'; END IF;

  -- Parte propio en borrador y viaje/carga/descarga
  INSERT INTO public.partes_diarios (id, fecha, empleado_id, camion_id, hora_inicio, estado)
  VALUES ('dddddddd-dddd-dddd-dddd-ddddddddddd1', '2026-11-25', '66666666-6666-6666-6666-666666666601', '55555555-5555-5555-5555-555555555501', '04:00', 'borrador');

  INSERT INTO public.viajes (id, parte_id, numero_viaje, empresa_id, camion_id)
  VALUES ('dddddddd-dddd-dddd-dddd-ddddddddddd2', 'dddddddd-dddd-dddd-dddd-ddddddddddd1', 1, '11111111-1111-1111-1111-111111111101', '55555555-5555-5555-5555-555555555501');

  INSERT INTO public.cargas_tambo (viaje_id, empresa_id, tambo_id, litros, temperatura_c, numero_remito)
  VALUES ('dddddddd-dddd-dddd-dddd-ddddddddddd2', '11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', 3300, 3.8, '0001-00001050');

  INSERT INTO public.descargas_fabrica (viaje_id, empresa_id, litros_descargados)
  VALUES ('dddddddd-dddd-dddd-dddd-ddddddddddd2', '11111111-1111-1111-1111-111111111101', 3297);

  UPDATE public.partes_diarios SET estado = 'enviado', hora_fin = '11:30'
  WHERE id = 'dddddddd-dddd-dddd-dddd-ddddddddddd1';

  -- No puede volver a editar un parte enviado
  UPDATE public.partes_diarios SET hora_fin = '13:00'
  WHERE id = 'dddddddd-dddd-dddd-dddd-ddddddddddd1';
  SELECT COUNT(*) INTO v_cnt FROM public.partes_diarios WHERE id = 'dddddddd-dddd-dddd-dddd-ddddddddddd1' AND hora_fin = '13:00';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no puede modificar parte enviado'; END IF;

  -- No puede insertar parte ajeno ni aprobar
  BEGIN
    INSERT INTO public.partes_diarios (fecha, empleado_id, camion_id, hora_inicio, estado)
    VALUES ('2026-11-26', '66666666-6666-6666-6666-666666666604', '55555555-5555-5555-5555-555555555504', '04:00', 'borrador');
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'empleado no puede insertar parte de otro chofer'; END IF;

  v_err := FALSE;
  BEGIN
    INSERT INTO public.partes_diarios (fecha, empleado_id, camion_id, hora_inicio, estado)
    VALUES ('2026-11-27', '66666666-6666-6666-6666-666666666601', '55555555-5555-5555-5555-555555555501', '04:00', 'aprobado');
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'empleado no puede auto-aprobar parte al insertar'; END IF;

  -- No puede leer parte de Miguel
  SELECT COUNT(*) INTO v_cnt FROM public.partes_diarios WHERE empleado_id = '66666666-6666-6666-6666-666666666604';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no puede leer partes ajenos'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('13. empleado solo ve su ficha en empleados'),
  ('14. empleado solo ve su perfil'),
  ('15. empleado crea parte en borrador'),
  ('16. empleado registra viaje, carga y descarga'),
  ('17. empleado envía parte'),
  ('18. empleado no modifica parte enviado'),
  ('19. empleado no crea parte ajeno'),
  ('20. empleado no se auto-aprueba'),
  ('21. empleado no lee partes ajenos');
COMMIT;

-- Contaduría solo ve partes enviado/aprobado/bloqueado, nunca borrador
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111101', true); -- papa inserta borrador
INSERT INTO public.partes_diarios (id, fecha, empleado_id, camion_id, hora_inicio, estado)
VALUES ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', '2026-11-25', '66666666-6666-6666-6666-666666666602', '55555555-5555-5555-5555-555555555502', '04:00', 'borrador');

SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true); -- mama
DO $$
DECLARE v_cnt INT; v_err BOOLEAN := FALSE;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.partes_diarios WHERE estado = 'borrador';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'contaduria no debe ver borradores'; END IF;

  SELECT COUNT(*) INTO v_cnt FROM public.partes_diarios WHERE estado IN ('enviado', 'aprobado');
  IF v_cnt < 2 THEN RAISE EXCEPTION 'contaduria debe ver enviados y aprobados'; END IF;

  BEGIN
    UPDATE public.partes_diarios SET estado = 'aprobado' WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  -- UPDATE sin permisos o 0 filas modificadas: verificamos que no cambió
  SELECT COUNT(*) INTO v_cnt FROM public.partes_diarios WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1' AND estado = 'aprobado';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'contaduria no puede aprobar partes'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('22. contaduria no ve borradores'),
  ('23. contaduria ve enviados y aprobados'),
  ('24. contaduria no puede aprobar partes');
COMMIT;

-- Empleador devuelve con motivo obligatorio y no toca bloqueados
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111101', true); -- papa
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  BEGIN
    UPDATE public.partes_diarios SET estado = 'devuelto', motivo_devolucion = '' WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
  EXCEPTION WHEN check_violation THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'devolver parte debe exigir motivo'; END IF;

  UPDATE public.partes_diarios SET estado = 'devuelto', motivo_devolucion = 'Falta foto remito' WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('25. devolver parte exige motivo obligatorio'),
  ('26. empleador devuelve parte con motivo');
COMMIT;

-- =====================================================================
-- BLOQUE 3: Finanzas privadas inaccesibles a Choferes
-- =====================================================================
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true); -- carlos
DO $$
DECLARE v_cnt INT; v_err BOOLEAN := FALSE;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.cheques;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver cheques'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.gastos;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver gastos'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.gastos_fijos;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver gastos fijos'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.rubros_gasto;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver rubros de gasto'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.tarifas_empresa;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver tarifas'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.escalas_salariales;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver escalas salariales'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.liquidaciones_fabrica;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver liquidaciones de fábrica'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.cobros_fabrica;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver cobros de fábrica'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.retenciones_cobro;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe ver retenciones'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.cubiertas;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no gestiona tabla cubiertas directamente'; END IF;

  BEGIN
    INSERT INTO public.cheques (tipo, formato, ambito, numero, origen_contraparte, fecha_emision, fecha_pago, monto_centavos)
    VALUES ('emitido', 'fisico', 'empresa', '999', 'X', '2026-11-25', '2026-11-30', 10000);
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'empleado no puede insertar cheques'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('27. empleado sin acceso a cheques'),
  ('28. empleado sin acceso a gastos'),
  ('29. empleado sin acceso a gastos_fijos'),
  ('30. empleado sin acceso a rubros_gasto'),
  ('31. empleado sin acceso a tarifas_empresa'),
  ('32. empleado sin acceso a escalas_salariales'),
  ('33. empleado sin acceso a liquidaciones_fabrica'),
  ('34. empleado sin acceso a cobros_fabrica'),
  ('35. empleado sin acceso a retenciones_cobro'),
  ('36. empleado sin acceso a cubiertas'),
  ('37. empleado no inserta cheques');
COMMIT;

-- =====================================================================
-- BLOQUE 4: Contaduría en finanzas y Vencimientos
-- =====================================================================
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true); -- mama
DO $$
DECLARE v_cnt INT;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.cheques;
  IF v_cnt < 2 THEN RAISE EXCEPTION 'contaduria debe ver cheques'; END IF;

  INSERT INTO public.gastos (fecha, rubro_id, ambito, camion_id, proveedor, tipo_comprobante, medio_pago, monto_centavos)
  VALUES ('2026-11-25', '88888888-8888-8888-8888-888888888802', 'empresa', '55555555-5555-5555-5555-555555555501', 'Repuestos Porteña', 'Factura A', 'Transferencia', 18500000);

  INSERT INTO public.gastos_fijos (nombre, rubro_id, ambito, proveedor, monto_centavos, dia_vencimiento)
  VALUES ('Seguro Flota', '88888888-8888-8888-8888-888888888804', 'empresa', 'Sancor Seguros', 42000000, 10);

  INSERT INTO public.liquidaciones_fabrica (empresa_id, mes, litros_liquidados, monto_bruto_centavos)
  VALUES ('11111111-1111-1111-1111-111111111101', '2026-11', 8200, 450000000);
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('38. contaduria consulta cheques'),
  ('39. contaduria carga gastos con camión'),
  ('40. contaduria crea gastos fijos'),
  ('41. contaduria registra liquidacion de fábrica');
COMMIT;

-- =====================================================================
-- BLOQUE 5: Nivel de visibilidad M10, adelantos, préstamos y vencimientos
-- =====================================================================
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true); -- mama carga liquidaciones
INSERT INTO public.liquidaciones_sueldo (mes, empleado_id, remunerativo_centavos, no_remunerativo_centavos, descuentos_centavos, neto_teorico_centavos, pago_real_centavos, estado) VALUES
  ('2026-11', '66666666-6666-6666-6666-666666666601', 100000000, 20000000, 21500000, 98500000, 98500000, 'borrador'),
  ('2026-11', '66666666-6666-6666-6666-666666666604', 110000000, 15000000, 23650000, 101350000, 101350000, 'cerrada');

-- Nivel B: carlos ve 0 liquidaciones
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true);
DO $$
DECLARE v_cnt INT;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.liquidaciones_sueldo;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'Con nivel B chofer no ve liquidaciones'; END IF;

  SELECT COUNT(*) INTO v_cnt FROM public.prestamos_mutual;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'Carlos debe ver su préstamo mutual'; END IF;

  SELECT COUNT(*) INTO v_cnt FROM public.vencimientos;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'Carlos solo debe ver su vencimiento personal'; END IF;
END $$;

-- Cambiar a Nivel C: borrador sigue oculto, cerrada visible solo propia
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true);
UPDATE public.parametros_sistema SET valor = '"C"' WHERE clave = 'nivel_visibilidad_chofer';

SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true);
DO $$
DECLARE v_cnt INT;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.liquidaciones_sueldo;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'Con nivel C borrador sigue oculto hasta cerrar'; END IF;
END $$;

SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111104', true); -- miguel (su liq está cerrada)
DO $$
DECLARE v_cnt INT;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.liquidaciones_sueldo;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'Con nivel C miguel ve solo su liquidación cerrada'; END IF;
END $$;

-- Nivel D: carlos ve su borrador propio, pero nunca el de miguel
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true);
UPDATE public.parametros_sistema SET valor = '"D"' WHERE clave = 'nivel_visibilidad_chofer';
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true);
DO $$
DECLARE v_cnt INT;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.liquidaciones_sueldo;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'Con nivel D carlos ve solo su liquidación (vio %)', v_cnt; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('42. Nivel B oculta liquidaciones a choferes'),
  ('43. Chofer ve sus préstamos de mutual'),
  ('44. Chofer solo ve sus propios vencimientos'),
  ('45. Nivel C oculta recibo borrador'),
  ('46. Nivel C muestra recibo cerrado propio'),
  ('47. Nivel D muestra recibo propio sin exponer ajenos');
COMMIT;

-- Solicitudes de corrección, averías, combustible, adelantos y ausencias del chofer
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true); -- carlos
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  INSERT INTO public.solicitudes_correccion (parte_id, empleado_id, motivo)
  VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', '66666666-6666-6666-6666-666666666601', 'Me faltó cargar 100 litros');

  INSERT INTO public.averias (camion_id, empleado_id, categoria, severidad, descripcion)
  VALUES ('55555555-5555-5555-5555-555555555501', '66666666-6666-6666-6666-666666666601', 'Frenos', 'media', 'Pérdida de aire leve');

  INSERT INTO public.cargas_combustible (camion_id, empleado_id, litros, odometro_km, estacion, rendimiento_l100)
  VALUES ('55555555-5555-5555-5555-555555555501', '66666666-6666-6666-6666-666666666601', 210.50, 214500, 'YPF Porteña', 34.2);

  INSERT INTO public.adelantos (empleado_id, mes_descuento, monto_centavos, motivo, estado)
  VALUES ('66666666-6666-6666-6666-666666666601', '2026-11', 5000000, 'Urgencia familiar', 'pendiente');

  INSERT INTO public.ausencias (empleado_id, fecha, tipo, aprobada)
  VALUES ('66666666-6666-6666-6666-666666666601', '2026-11-29', 'franco', FALSE);

  BEGIN
    INSERT INTO public.adelantos (empleado_id, mes_descuento, monto_centavos, estado)
    VALUES ('66666666-6666-6666-6666-666666666601', '2026-11', 5000000, 'aprobado');
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'chofer no puede auto-aprobar adelanto'; END IF;

  v_err := FALSE;
  BEGIN
    INSERT INTO public.ausencias (empleado_id, fecha, tipo, aprobada)
    VALUES ('66666666-6666-6666-6666-666666666601', '2026-11-30', 'franco', TRUE);
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'chofer no puede auto-aprobar franco'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('48. chofer solicita corrección'),
  ('49. chofer reporta avería'),
  ('50. chofer registra carga de combustible'),
  ('51. chofer solicita adelanto pendiente'),
  ('52. chofer solicita franco pendiente'),
  ('53. chofer no auto-aprueba adelanto'),
  ('54. chofer no auto-aprueba franco');
COMMIT;

-- =====================================================================
-- BLOQUE 6: Reglas físicas (cubiertas recapadas, remitos únicos, audit_log)
-- =====================================================================
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111101', true); -- papa
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  BEGIN
    UPDATE public.cubiertas
    SET recapados = 1
    WHERE camion_id = '55555555-5555-5555-5555-555555555501' AND posicion = 'E1_IZQ';
  EXCEPTION WHEN check_violation THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'cubierta recapada en eje direccional E1_IZQ debe fallar'; END IF;

  v_err := FALSE;
  BEGIN
    INSERT INTO public.cargas_tambo (viaje_id, empresa_id, tambo_id, litros, temperatura_c, acidez_ok, numero_remito)
    VALUES ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222202', 2000, 3.8, TRUE, '0001-00001001');
  EXCEPTION WHEN unique_violation THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'remito duplicado en misma empresa debe fallar'; END IF;

  -- Rechazo por leche ácida con 0 litros es válido
  INSERT INTO public.cargas_tambo (viaje_id, empresa_id, tambo_id, litros, temperatura_c, acidez_ok, aviso_acidez_a)
  VALUES ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222203', 0, 6.2, FALSE, 'Producción Primaria');
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('55. bloqueo cubierta recapada en eje direccional'),
  ('56. unicidad de numero_remito por empresa'),
  ('57. rechazo por acidez registra 0 litros y aviso');
COMMIT;

-- Audit log: inmutable y oculto a empleados
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true); -- carlos
DO $$
DECLARE v_cnt INT; v_err BOOLEAN := FALSE;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.audit_log;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'empleado no debe leer audit_log'; END IF;

  BEGIN
    INSERT INTO public.audit_log (tabla, registro_id, accion) VALUES ('x', '1', 'INSERT');
  EXCEPTION WHEN insufficient_privilege THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'empleado no puede insertar en audit_log'; END IF;
END $$;
ROLLBACK;

BEGIN;
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  UPDATE public.audit_log SET motivo = 'alterado';
EXCEPTION WHEN raise_exception THEN v_err := TRUE;
END $$;
-- Si había filas en audit_log el trigger dispara raise_exception; probamos explícitamente insertando parte primero:
ROLLBACK;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111101', true);
UPDATE public.partes_diarios SET observaciones = 'Controlado' WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
DO $$
DECLARE v_cnt INT;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.audit_log WHERE tabla = 'partes_diarios' AND accion = 'UPDATE';
  IF v_cnt < 1 THEN RAISE EXCEPTION 'trigger de auditoria debe registrar UPDATE de parte'; END IF;
END $$;
RESET ROLE;
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  BEGIN
    DELETE FROM public.audit_log;
  EXCEPTION WHEN raise_exception THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'trigger debe impedir DELETE en audit_log'; END IF;

  v_err := FALSE;
  BEGIN
    UPDATE public.audit_log SET motivo = 'forjado';
  EXCEPTION WHEN raise_exception THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'trigger debe impedir UPDATE en audit_log'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('58. empleado sin lectura en audit_log'),
  ('59. empleado no inserta en audit_log'),
  ('60. trigger genera audit_log automático'),
  ('61. audit_log bloquea DELETE'),
  ('62. audit_log bloquea UPDATE');
COMMIT;

-- =====================================================================
-- BLOQUE 7: PIN, revocación inmediata de sesión y RPCs M3 / M8 / Cierre
-- =====================================================================
BEGIN;
DO $$
DECLARE v_ok BOOLEAN; v_err BOOLEAN := FALSE; v_cnt INT;
BEGIN
  SELECT ok INTO v_ok FROM app.verificar_pin('carlos', '1111');
  IF v_ok IS NOT TRUE THEN RAISE EXCEPTION 'PIN válido de carlos debe autenticar'; END IF;

  SELECT ok INTO v_ok FROM app.verificar_pin('carlos', '9999');
  IF v_ok IS NOT FALSE THEN RAISE EXCEPTION 'PIN incorrecto debe rechazarse'; END IF;
END $$;

-- Solo empleador revoca sesión y corta acceso en el acto
SET LOCAL ROLE authenticated;
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true); -- mama intenta revocar
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  BEGIN
    PERFORM app.revocar_sesiones_empleado('66666666-6666-6666-6666-666666666601');
  EXCEPTION WHEN raise_exception THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'contaduria no puede revocar sesión'; END IF;
END $$;

SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111101', true); -- papa revoca a carlos
SELECT app.revocar_sesiones_empleado('66666666-6666-6666-6666-666666666601');

SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true); -- carlos con token viejo queda bloqueado
DO $$
DECLARE v_cnt INT; v_ok BOOLEAN;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.partes_diarios;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'usuario revocado debe perder acceso inmediato a partes'; END IF;

  SELECT ok INTO v_ok FROM app.verificar_pin('carlos', '1111');
  IF v_ok IS NOT FALSE THEN RAISE EXCEPTION 'usuario revocado no puede reingresar por PIN'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('63. verificar_pin valida hash pgcrypto correcto'),
  ('64. verificar_pin rechaza PIN inválido'),
  ('65. solo empleador puede revocar sesiones'),
  ('66. revocación corta acceso RLS inmediato'),
  ('67. revocación bloquea login por PIN');
COMMIT;

-- M3 aprobar_partes_limpios + RF71 cerrar_mes / reabrir_mes + M8 clonar_escala_salarial
BEGIN;
SET LOCAL ROLE authenticated;
-- Contaduría no puede cerrar mes 2026-11 mientras bbbb...1 siga enviado
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true); -- mama
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  BEGIN
    PERFORM public.cerrar_mes('2026-11');
  EXCEPTION WHEN raise_exception THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'cerrar_mes debe fallar con partes sin revisar'; END IF;

  v_err := FALSE;
  BEGIN
    PERFORM public.aprobar_partes_limpios('2026-11-30');
  EXCEPTION WHEN raise_exception THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'contaduria no puede ejecutar aprobar_partes_limpios'; END IF;
END $$;

-- Empleador ejecuta M3 aprobar_partes_limpios
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111101', true); -- papa
DO $$
DECLARE v_n INT;
BEGIN
  SELECT public.aprobar_partes_limpios('2026-11-30') INTO v_n;
  IF v_n <> 1 THEN RAISE EXCEPTION 'aprobar_partes_limpios debía aprobar 1 parte limpio, aprobó %', v_n; END IF;
END $$;

-- Contaduría cierra mes -> partes pasan a bloqueado -> empleador no edita -> contaduría reabre
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111102', true); -- mama
DO $$
DECLARE v_bloq INT; v_reab INT; v_escala_id UUID; v_basico BIGINT;
BEGIN
  SELECT public.cerrar_mes('2026-11') INTO v_bloq;
  IF v_bloq <> 2 THEN RAISE EXCEPTION 'cerrar_mes debía bloquear 2 partes, bloqueó %', v_bloq; END IF;

  SELECT public.reabrir_mes('2026-11', 'Ajuste horario') INTO v_reab;
  IF v_reab <> 2 THEN RAISE EXCEPTION 'reabrir_mes debía reabrir 2 partes, reabrió %', v_reab; END IF;

  SELECT public.clonar_escala_salarial('2026-11', '2026-12', 10) INTO v_escala_id;
  SELECT basico_corta_centavos INTO v_basico FROM public.escalas_salariales WHERE id = v_escala_id;
  IF v_basico <> 105600000 THEN RAISE EXCEPTION 'escala clonada +10%% esperada 105600000, fue %', v_basico; END IF;
END $$;

-- Chofer no puede clonar escala ni ver vista 360 financiera
SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', true);
DO $$
DECLARE v_err BOOLEAN := FALSE;
BEGIN
  BEGIN
    PERFORM public.clonar_escala_salarial('2026-11', '2027-01', 5);
  EXCEPTION WHEN raise_exception THEN v_err := TRUE;
  END;
  IF NOT v_err THEN RAISE EXCEPTION 'empleado no puede clonar escala salarial'; END IF;
END $$;
ROLLBACK;
INSERT INTO _test_assertions (caso) VALUES
  ('68. cerrar_mes bloqueado si hay partes pendientes'),
  ('69. solo empleador ejecuta aprobar_partes_limpios'),
  ('70. M3 aprobar_partes_limpios aprueba partes limpios en lote'),
  ('71. cerrar_mes bloquea todos los partes aprobados'),
  ('72. reabrir_mes revierte bloqueado a aprobado'),
  ('73. M8 clonar_escala_salarial escala importes +10% en centavos'),
  ('74. empleado no puede clonar escala salarial');
COMMIT;

SELECT COUNT(*) AS total_pruebas_rls FROM _test_assertions;
