-- Migración 003: Autenticación PIN en servidor, cambio obligatorio de PIN,
-- sincronización de odómetro/cubiertas, limpieza de datos semilla y Storage privado.

ALTER TABLE public.perfiles
  ADD COLUMN IF NOT EXISTS debe_cambiar_pin BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.gastos_fijos
  ADD COLUMN IF NOT EXISTS ultimo_mes_generado TEXT;

-- Lista segura de cuentas para la pantalla de login (nunca devuelve pin_hash ni bloqueos internos)
CREATE OR REPLACE FUNCTION public.listar_cuentas_login()
RETURNS TABLE (
  id UUID,
  alias TEXT,
  nombre_visible TEXT,
  rol TEXT,
  empleado_id UUID
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT p.id, p.alias, p.nombre_visible, p.rol, p.empleado_id
  FROM public.perfiles p
  WHERE p.activo = TRUE
  ORDER BY
    CASE p.rol WHEN 'empleador' THEN 1 WHEN 'contaduria' THEN 2 ELSE 3 END,
    p.nombre_visible;
$$;

-- Autenticación delegada al servidor: verifica PIN contra pin_hash (SHA-256 + salt) y respeta bloqueo 5/15min
CREATE OR REPLACE FUNCTION public.autenticar_alias_pin(p_alias TEXT, p_pin TEXT)
RETURNS TABLE (
  ok BOOLEAN,
  perfil_id UUID,
  auth_user_id UUID,
  alias TEXT,
  nombre_visible TEXT,
  rol TEXT,
  empleado_id UUID,
  debe_cambiar_pin BOOLEAN,
  motivo TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_check RECORD;
  v_perf public.perfiles;
BEGIN
  SELECT * INTO v_check FROM app.verificar_pin(lower(trim(p_alias)), p_pin);

  IF v_check.perfil_id IS NOT NULL THEN
    SELECT * INTO v_perf FROM public.perfiles WHERE id = v_check.perfil_id;
  END IF;

  RETURN QUERY
  SELECT
    COALESCE(v_check.ok, FALSE),
    v_check.perfil_id,
    v_check.auth_user_id,
    COALESCE(v_perf.alias, lower(trim(p_alias))),
    v_perf.nombre_visible,
    v_check.rol,
    v_check.empleado_id,
    COALESCE(v_perf.debe_cambiar_pin, FALSE),
    v_check.motivo;
END;
$$;

-- Verificación del PIN actual del usuario autenticado (ej. retorno protegido de Vista Chofer a Empleador)
CREATE OR REPLACE FUNCTION public.verificar_mi_pin_actual(p_pin TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_perf public.perfiles;
  v_salt TEXT;
BEGIN
  v_perf := app.perfil_activo();
  IF v_perf.id IS NULL OR p_pin IS NULL THEN
    RETURN FALSE;
  END IF;
  v_salt := split_part(v_perf.pin_hash, ':', 1);
  RETURN v_perf.pin_hash = app.hash_pin(p_pin, v_salt);
END;
$$;

-- Cambio de PIN personal (obligatorio tras alta/reseteo o voluntario desde barra superior)
CREATE OR REPLACE FUNCTION public.cambiar_mi_pin(p_pin_actual TEXT, p_pin_nuevo TEXT)
RETURNS TABLE (
  ok BOOLEAN,
  mensaje TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, extensions
AS $$
DECLARE
  v_perf public.perfiles;
  v_salt TEXT;
BEGIN
  v_perf := app.perfil_activo();
  IF v_perf.id IS NULL THEN
    RETURN QUERY SELECT FALSE, 'Sesión no válida o usuario desactivado.';
    RETURN;
  END IF;

  IF p_pin_nuevo IS NULL OR p_pin_nuevo !~ '^\d{4,6}$' THEN
    RETURN QUERY SELECT FALSE, 'El nuevo PIN debe tener entre 4 y 6 dígitos numéricos.';
    RETURN;
  END IF;

  v_salt := split_part(v_perf.pin_hash, ':', 1);
  IF v_perf.pin_hash <> app.hash_pin(p_pin_actual, v_salt) THEN
    RETURN QUERY SELECT FALSE, 'El PIN actual ingresado es incorrecto.';
    RETURN;
  END IF;

  IF p_pin_nuevo = p_pin_actual THEN
    RETURN QUERY SELECT FALSE, 'Elegí un PIN diferente al actual.';
    RETURN;
  END IF;

  UPDATE public.perfiles
    SET pin_hash = app.hash_pin(p_pin_nuevo),
        debe_cambiar_pin = FALSE,
        intentos_fallidos = 0,
        bloqueado_hasta = NULL
    WHERE id = v_perf.id;

  IF to_regclass('auth.users') IS NOT NULL THEN
    EXECUTE
      'UPDATE auth.users SET encrypted_password = crypt($1, gen_salt(''bf'')), updated_at = now() WHERE id = $2'
      USING ('Sereno#Pin#' || p_pin_nuevo), v_perf.auth_user_id;
  END IF;

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('perfiles', v_perf.id::text, 'RPC', v_perf.id, v_perf.rol, 'Actualización de PIN personal');

  RETURN QUERY SELECT TRUE, 'PIN actualizado correctamente.';
END;
$$;

-- Gestión administrativa de accesos (revocar, reactivar, resetear PIN con cambio obligatorio)
CREATE OR REPLACE FUNCTION public.gestionar_acceso_perfil(
  p_perfil_id UUID,
  p_accion TEXT,
  p_nuevo_pin TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, extensions
AS $$
DECLARE
  v_target public.perfiles;
BEGIN
  IF app.rol() <> 'empleador' THEN
    RAISE EXCEPTION 'Solo el Empleador puede gestionar accesos de usuarios.';
  END IF;

  SELECT * INTO v_target FROM public.perfiles WHERE id = p_perfil_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil inexistente.';
  END IF;

  IF p_accion = 'revocar' AND v_target.rol <> 'empleador' THEN
    UPDATE public.perfiles
      SET activo = FALSE, sesion_revocada_en = now()
      WHERE id = p_perfil_id;
  ELSIF p_accion = 'reactivar' THEN
    UPDATE public.perfiles
      SET activo = TRUE, sesion_revocada_en = NULL, intentos_fallidos = 0, bloqueado_hasta = NULL
      WHERE id = p_perfil_id;
  ELSIF p_accion = 'reset_pin' THEN
    IF p_nuevo_pin IS NULL OR p_nuevo_pin !~ '^\d{4,6}$' THEN
      RAISE EXCEPTION 'El PIN de reseteo debe tener entre 4 y 6 dígitos.';
    END IF;

    UPDATE public.perfiles
      SET pin_hash = app.hash_pin(p_nuevo_pin),
          debe_cambiar_pin = TRUE,
          intentos_fallidos = 0,
          bloqueado_hasta = NULL
      WHERE id = p_perfil_id;

    IF to_regclass('auth.users') IS NOT NULL THEN
      EXECUTE
        'UPDATE auth.users SET encrypted_password = crypt($1, gen_salt(''bf'')), updated_at = now() WHERE id = $2'
        USING ('Sereno#Pin#' || p_nuevo_pin), v_target.auth_user_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Acción de acceso inválida: %', p_accion;
  END IF;

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('perfiles', p_perfil_id::text, 'RPC', app.perfil_id(), app.rol(), format('Gestión de acceso (%s) sobre @%s', p_accion, v_target.alias));
END;
$$;

-- Alta integrada de chofer + cuenta Auth + perfil con cambio obligatorio de PIN
CREATE OR REPLACE FUNCTION public.alta_chofer_con_pin(
  p_nombre TEXT,
  p_dni TEXT,
  p_cuil TEXT,
  p_categoria TEXT,
  p_antiguedad_pct NUMERIC,
  p_camion_id UUID,
  p_recorrido_id UUID,
  p_alias TEXT,
  p_pin TEXT
)
RETURNS TABLE (
  empleado_id UUID,
  perfil_id UUID,
  auth_user_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, extensions
AS $$
DECLARE
  v_alias TEXT := lower(trim(p_alias));
  v_emp_id UUID := gen_random_uuid();
  v_perf_id UUID := gen_random_uuid();
  v_auth_id UUID := gen_random_uuid();
  v_email TEXT := v_alias || '@sereno.local';
BEGIN
  IF app.rol() <> 'empleador' THEN
    RAISE EXCEPTION 'Solo el Empleador puede dar de alta choferes.';
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^\d{4,6}$' THEN
    RAISE EXCEPTION 'El PIN inicial debe tener entre 4 y 6 dígitos.';
  END IF;

  IF to_regclass('auth.users') IS NOT NULL THEN
    EXECUTE $ins_user$
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, confirmation_token, recovery_token,
        email_change_token_new, email_change,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at
      ) VALUES (
        '00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated',
        $2, crypt($3, gen_salt('bf')),
        now(), '', '', '', '',
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('alias', $4, 'nombre', $5),
        now(), now()
      )
    $ins_user$ USING v_auth_id, v_email, ('Sereno#Pin#' || p_pin), v_alias, trim(p_nombre);

    EXECUTE $ins_ident$
      INSERT INTO auth.identities (
        id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
      ) VALUES (
        gen_random_uuid(), $1,
        jsonb_build_object('sub', $1::text, 'email', $2),
        'email', $1::text, now(), now(), now()
      )
    $ins_ident$ USING v_auth_id, v_email;
  END IF;

  INSERT INTO public.empleados (
    id, nombre, dni, cuil, categoria, fecha_ingreso, antiguedad_pct,
    es_relevo, camion_habitual_id, recorrido_habitual_id, activo
  ) VALUES (
    v_emp_id, trim(p_nombre), trim(p_dni), trim(p_cuil), p_categoria, CURRENT_DATE,
    COALESCE(p_antiguedad_pct, 0), FALSE, p_camion_id, p_recorrido_id, TRUE
  );

  INSERT INTO public.perfiles (
    id, auth_user_id, alias, nombre_visible, rol, empleado_id, pin_hash, debe_cambiar_pin, activo
  ) VALUES (
    v_perf_id, v_auth_id, v_alias, trim(p_nombre), 'empleado', v_emp_id, app.hash_pin(p_pin), TRUE, TRUE
  );

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('empleados', v_emp_id::text, 'RPC', app.perfil_id(), app.rol(), format('Alta chofer %s (@%s)', trim(p_nombre), v_alias));

  RETURN QUERY SELECT v_emp_id, v_perf_id, v_auth_id;
END;
$$;

-- Propagación segura de odómetro de unidad a rodado (excluye auxilios AUX_*)
CREATE OR REPLACE FUNCTION public.propagar_odometro_camion(p_camion_id UUID, p_nuevo_odometro INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_actual INTEGER;
  v_delta INTEGER;
BEGIN
  IF app.rol() IS NULL THEN
    RAISE EXCEPTION 'Acceso no autenticado.';
  END IF;

  SELECT odometro_actual_km INTO v_actual FROM public.camiones WHERE id = p_camion_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  v_delta := GREATEST(0, COALESCE(p_nuevo_odometro, 0) - v_actual);
  IF v_delta > 0 THEN
    UPDATE public.camiones
      SET odometro_actual_km = v_actual + v_delta
      WHERE id = p_camion_id;

    UPDATE public.cubiertas
      SET km_acumulados = km_acumulados + v_delta,
          actualizado_en = now()
      WHERE camion_id = p_camion_id
        AND posicion NOT LIKE 'AUX%';
  END IF;

  RETURN v_actual + v_delta;
END;
$$;

-- Limpieza controlada de datos de prueba para iniciar operación real conservando maestros y cuentas
CREATE OR REPLACE FUNCTION public.limpiar_datos_prueba_produccion(p_confirmacion TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
BEGIN
  IF app.rol() <> 'empleador' THEN
    RAISE EXCEPTION 'Solo el Empleador puede vaciar los datos de prueba.';
  END IF;

  IF p_confirmacion IS DISTINCT FROM 'LIMPIAR PRUEBAS' THEN
    RAISE EXCEPTION 'Confirmación inválida. Escribí LIMPIAR PRUEBAS exactamente.';
  END IF;

  DELETE FROM public.solicitudes_correccion;
  DELETE FROM public.cargas_tambo;
  DELETE FROM public.tambos_salteados;
  DELETE FROM public.descargas_fabrica;
  DELETE FROM public.cargas_combustible;
  DELETE FROM public.averias;
  DELETE FROM public.viajes;
  DELETE FROM public.partes_diarios;
  DELETE FROM public.cuotas_prestamo;
  DELETE FROM public.prestamos_mutual;
  DELETE FROM public.adelantos;
  DELETE FROM public.ausencias;
  DELETE FROM public.retenciones_cobro;
  DELETE FROM public.cobros_fabrica;
  DELETE FROM public.liquidaciones_fabrica;
  DELETE FROM public.cheques;
  DELETE FROM public.gastos;
  DELETE FROM public.liquidaciones_sueldo;
  DELETE FROM public.cierres_mensuales;

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('sistema', 'produccion', 'RPC', app.perfil_id(), app.rol(), 'Limpieza inicial de movimientos de prueba para puesta en producción');

  RETURN 'Movimientos de prueba eliminados. Maestros de flota, empresas, tambos, rubros y cuentas conservados.';
END;
$$;

GRANT EXECUTE ON FUNCTION public.listar_cuentas_login() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.autenticar_alias_pin(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verificar_mi_pin_actual(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cambiar_mi_pin(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gestionar_acceso_perfil(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.alta_chofer_con_pin(TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.propagar_odometro_camion(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.limpiar_datos_prueba_produccion(TEXT) TO authenticated;

-- Hardening de vistas RLS (security_invoker), search_path fijo y permisos RPC sin PUBLIC/anon
ALTER VIEW public.v_litros_mensuales_por_empresa SET (security_invoker = true);
ALTER VIEW public.v_ficha_360_camion SET (security_invoker = true);
ALTER VIEW public.v_ficha_360_tambo SET (security_invoker = true);

ALTER FUNCTION app.current_user_id() SET search_path = pg_catalog, public, app;
ALTER FUNCTION app.hash_pin(TEXT, TEXT) SET search_path = pg_catalog, public, app;
ALTER FUNCTION app.impedir_mutacion_audit_log() SET search_path = pg_catalog, public, app;

REVOKE ALL ON FUNCTION public.cerrar_mes(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reabrir_mes(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.aprobar_partes_limpios(DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clonar_escala_salarial(TEXT, TEXT, NUMERIC) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verificar_mi_pin_actual(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cambiar_mi_pin(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.gestionar_acceso_perfil(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.alta_chofer_con_pin(TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.propagar_odometro_camion(UUID, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.limpiar_datos_prueba_produccion(TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.cerrar_mes(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reabrir_mes(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aprobar_partes_limpios(DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clonar_escala_salarial(TEXT, TEXT, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verificar_mi_pin_actual(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cambiar_mi_pin(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gestionar_acceso_perfil(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.alta_chofer_con_pin(TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.propagar_odometro_camion(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.limpiar_datos_prueba_produccion(TEXT) TO authenticated;

-- Políticas de Storage para bucket privado `partes` en Supabase Cloud
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL AND to_regclass('storage.objects') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, allowed_mime_types)
    VALUES ('partes', 'partes', false, ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
    ON CONFLICT (id) DO UPDATE
      SET public = false,
          allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/pdf'];

    EXECUTE 'DROP POLICY IF EXISTS p_storage_partes_select ON storage.objects';
    EXECUTE 'DROP POLICY IF EXISTS p_storage_partes_insert ON storage.objects';
    EXECUTE 'DROP POLICY IF EXISTS p_storage_partes_update ON storage.objects';

    EXECUTE $p_sel$
      CREATE POLICY p_storage_partes_select ON storage.objects
      FOR SELECT TO authenticated
      USING (bucket_id = 'partes' AND app.rol() IS NOT NULL)
    $p_sel$;

    EXECUTE $p_ins$
      CREATE POLICY p_storage_partes_insert ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'partes' AND app.rol() IS NOT NULL)
    $p_ins$;

    EXECUTE $p_upd$
      CREATE POLICY p_storage_partes_update ON storage.objects
      FOR UPDATE TO authenticated
      USING (bucket_id = 'partes' AND app.rol() IN ('empleador', 'contaduria'))
    $p_upd$;
  END IF;
END $$;
