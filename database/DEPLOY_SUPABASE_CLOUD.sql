-- =====================================================================
-- TRANSPORTE SERENO — DEPLOY UNIFICADO PARA SUPABASE CLOUD
-- Proyecto destino: ofziomuduyupnsrvnyav (Sereno Transporte)
-- Ejecutar completo en Supabase Dashboard -> SQL Editor -> Run
-- =====================================================================

-- 0. Reemplazo autorizado del esquema prototipo anterior (20 tablas demo vacías/viejas)
DROP VIEW IF EXISTS public.v_litros_mensuales_por_empresa CASCADE;
DROP VIEW IF EXISTS public.v_ficha_360_camion CASCADE;
DROP VIEW IF EXISTS public.v_ficha_360_tambo CASCADE;

DROP TABLE IF EXISTS
  public.solicitudes_correccion,
  public.cargas_combustible,
  public.gastos_fijos,
  public.cubiertas,
  public.averias,
  public.tambos_salteados,
  public.checklists_salida,
  public.descargas,
  public.cargas,
  public.viajes,
  public.partes_diarios,
  public.meses_cerrados,
  public.recorrido_tambos,
  public.recorridos,
  public.tambos,
  public.perfiles,
  public.empleados,
  public.camiones,
  public.empresas,
  public.audit_log
  CASCADE;

DROP TYPE IF EXISTS
  public.categoria_chofer,
  public.estado_parte,
  public.metodo_medicion,
  public.rol_flota
  CASCADE;

DROP SCHEMA IF EXISTS app CASCADE;

DO $$
BEGIN
  IF to_regclass('auth.identities') IS NOT NULL THEN
    DELETE FROM auth.identities;
  END IF;
  IF to_regclass('auth.users') IS NOT NULL THEN
    DELETE FROM auth.users;
  END IF;
END $$;

-- Esquema canónico de Transporte Sereno (PostgreSQL 15+ / Supabase / PGlite)
-- Incluye modelo operativo, financiero, RLS por rol, auditoría inmutable y RPCs de negocio.

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;

CREATE SCHEMA IF NOT EXISTS app;

-- Roles de acceso (compatibles con Supabase y PostgreSQL standalone)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT USAGE ON SCHEMA app TO anon, authenticated;

-- =====================================================================
-- 1. TABLAS DE CONFIGURACIÓN Y MAESTROS
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.parametros_sistema (
  clave TEXT PRIMARY KEY,
  valor JSONB NOT NULL,
  descripcion TEXT,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.empresas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  razon_social TEXT,
  cuit TEXT,
  esquema_tarifa TEXT NOT NULL CHECK (esquema_tarifa IN ('por_recorrido', 'km_mas_litros')),
  margen_permitido_pct NUMERIC(5,2) NOT NULL DEFAULT 0.20,
  area_aviso_acidez TEXT NOT NULL DEFAULT 'Producción Primaria',
  activa BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.tambos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id),
  numero_tambo TEXT NOT NULL,
  nombre TEXT NOT NULL,
  zona TEXT NOT NULL DEFAULT 'Porteña',
  tiene_camino_tierra BOOLEAN NOT NULL DEFAULT TRUE,
  temperatura_habitual_c NUMERIC(4,1) NOT NULL DEFAULT 3.8,
  promedio_litros_historico INTEGER NOT NULL DEFAULT 3000 CHECK (promedio_litros_historico >= 0),
  contacto TEXT,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (empresa_id, numero_tambo)
);

CREATE TABLE IF NOT EXISTS public.recorridos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id),
  nombre TEXT NOT NULL,
  km_estandar INTEGER NOT NULL DEFAULT 80 CHECK (km_estandar >= 0),
  tiene_camino_tierra BOOLEAN NOT NULL DEFAULT TRUE,
  temporada TEXT NOT NULL DEFAULT 'habitual',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (empresa_id, nombre)
);

CREATE TABLE IF NOT EXISTS public.recorrido_tambos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recorrido_id UUID NOT NULL REFERENCES public.recorridos(id) ON DELETE CASCADE,
  tambo_id UUID NOT NULL REFERENCES public.tambos(id),
  orden INTEGER NOT NULL CHECK (orden > 0),
  UNIQUE (recorrido_id, orden),
  UNIQUE (recorrido_id, tambo_id)
);

CREATE TABLE IF NOT EXISTS public.tarifas_empresa (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id),
  recorrido_id UUID REFERENCES public.recorridos(id),
  esquema TEXT NOT NULL CHECK (esquema IN ('por_recorrido', 'km_mas_litros')),
  vigente_desde DATE NOT NULL,
  valor_por_recorrido_centavos BIGINT NOT NULL DEFAULT 0 CHECK (valor_por_recorrido_centavos >= 0),
  valor_por_km_centavos BIGINT NOT NULL DEFAULT 0 CHECK (valor_por_km_centavos >= 0),
  valor_por_litro_centavos BIGINT NOT NULL DEFAULT 0 CHECK (valor_por_litro_centavos >= 0),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.camiones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patente TEXT NOT NULL UNIQUE,
  modelo TEXT NOT NULL,
  anio INTEGER NOT NULL,
  rol_flota TEXT NOT NULL CHECK (rol_flota IN ('regular', 'relevo', 'barro')),
  odometro_actual_km INTEGER NOT NULL DEFAULT 0 CHECK (odometro_actual_km >= 0),
  proximo_service_km INTEGER NOT NULL DEFAULT 15000 CHECK (proximo_service_km >= 0),
  activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.cubiertas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  camion_id UUID NOT NULL REFERENCES public.camiones(id) ON DELETE CASCADE,
  posicion TEXT NOT NULL,
  marca TEXT NOT NULL,
  numero_serie TEXT,
  dot TEXT NOT NULL,
  profundidad_mm NUMERIC(4,1) NOT NULL DEFAULT 12.0 CHECK (profundidad_mm >= 0),
  km_acumulados INTEGER NOT NULL DEFAULT 0 CHECK (km_acumulados >= 0),
  recapados INTEGER NOT NULL DEFAULT 0 CHECK (recapados >= 0),
  estado TEXT NOT NULL DEFAULT 'montada' CHECK (estado IN ('montada', 'auxilio', 'baja')),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (camion_id, posicion),
  CONSTRAINT chk_no_recapada_en_direccional CHECK (
    NOT (recapados > 0 AND posicion IN ('E1_IZQ', 'E1_DER'))
  )
);

CREATE TABLE IF NOT EXISTS public.empleados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  dni TEXT NOT NULL UNIQUE,
  cuil TEXT NOT NULL UNIQUE,
  categoria TEXT NOT NULL CHECK (categoria IN ('corta', 'larga')),
  fecha_ingreso DATE NOT NULL,
  antiguedad_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (antiguedad_pct >= 0),
  es_relevo BOOLEAN NOT NULL DEFAULT FALSE,
  camion_habitual_id UUID REFERENCES public.camiones(id),
  recorrido_habitual_id UUID REFERENCES public.recorridos(id),
  activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.perfiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL UNIQUE,
  alias TEXT NOT NULL UNIQUE,
  nombre_visible TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('empleador', 'contaduria', 'empleado')),
  empleado_id UUID REFERENCES public.empleados(id),
  pin_hash TEXT NOT NULL,
  intentos_fallidos INTEGER NOT NULL DEFAULT 0,
  bloqueado_hasta TIMESTAMPTZ,
  sesion_revocada_en TIMESTAMPTZ,
  activo BOOLEAN NOT NULL DEFAULT TRUE
);

-- =====================================================================
-- 2. OPERACIÓN DIARIA (PARTES, VIAJES, CARGAS, DESCARGAS, FLOTA)
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.partes_diarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha DATE NOT NULL,
  empleado_id UUID NOT NULL REFERENCES public.empleados(id),
  camion_id UUID NOT NULL REFERENCES public.camiones(id),
  recorrido_id UUID REFERENCES public.recorridos(id),
  hora_inicio TIME NOT NULL,
  hora_fin TIME,
  km_salida INTEGER NOT NULL DEFAULT 0 CHECK (km_salida >= 0),
  km_llegada INTEGER NOT NULL DEFAULT 0 CHECK (km_llegada >= 0),
  es_domingo BOOLEAN NOT NULL DEFAULT FALSE,
  es_feriado BOOLEAN NOT NULL DEFAULT FALSE,
  carga_tardia BOOLEAN NOT NULL DEFAULT FALSE,
  motivo_cambio_camion TEXT,
  observaciones TEXT,
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'enviado', 'devuelto', 'aprobado', 'bloqueado')),
  motivo_devolucion TEXT,
  aprobado_por UUID REFERENCES public.perfiles(id),
  aprobado_en TIMESTAMPTZ,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (fecha, empleado_id),
  CONSTRAINT chk_devuelto_con_motivo CHECK (
    estado <> 'devuelto' OR (motivo_devolucion IS NOT NULL AND length(trim(motivo_devolucion)) > 0)
  )
);

CREATE TABLE IF NOT EXISTS public.viajes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parte_id UUID NOT NULL REFERENCES public.partes_diarios(id) ON DELETE CASCADE,
  numero_viaje INTEGER NOT NULL CHECK (numero_viaje IN (1, 2)),
  recorrido_id UUID REFERENCES public.recorridos(id),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id),
  camion_id UUID NOT NULL REFERENCES public.camiones(id),
  km_recorridos INTEGER NOT NULL DEFAULT 0 CHECK (km_recorridos >= 0),
  hora_salida TIME,
  hora_llegada TIME,
  UNIQUE (parte_id, numero_viaje)
);

CREATE TABLE IF NOT EXISTS public.cargas_tambo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  viaje_id UUID NOT NULL REFERENCES public.viajes(id) ON DELETE CASCADE,
  empresa_id UUID NOT NULL REFERENCES public.empresas(id),
  tambo_id UUID NOT NULL REFERENCES public.tambos(id),
  hora_carga TIMESTAMPTZ NOT NULL DEFAULT now(),
  litros INTEGER NOT NULL CHECK (litros >= 0),
  temperatura_c NUMERIC(4,1) NOT NULL,
  acidez_ok BOOLEAN NOT NULL DEFAULT TRUE,
  metodo_medicion TEXT NOT NULL DEFAULT 'caudalimetro' CHECK (metodo_medicion IN ('caudalimetro', 'regla')),
  numero_remito TEXT,
  foto_ticket_path TEXT,
  foto_remito_path TEXT,
  aviso_acidez_a TEXT,
  aviso_acidez_medio TEXT,
  aviso_acidez_en TIMESTAMPTZ,
  observaciones TEXT,
  CONSTRAINT chk_acidez_cero_litros CHECK (acidez_ok = TRUE OR litros = 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_remito_por_empresa
  ON public.cargas_tambo (empresa_id, numero_remito)
  WHERE numero_remito IS NOT NULL AND length(trim(numero_remito)) > 0 AND acidez_ok = TRUE;

CREATE TABLE IF NOT EXISTS public.tambos_salteados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  viaje_id UUID NOT NULL REFERENCES public.viajes(id) ON DELETE CASCADE,
  tambo_id UUID NOT NULL REFERENCES public.tambos(id),
  motivo TEXT NOT NULL,
  foto_path TEXT,
  observaciones TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.descargas_fabrica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  viaje_id UUID NOT NULL UNIQUE REFERENCES public.viajes(id) ON DELETE CASCADE,
  empresa_id UUID NOT NULL REFERENCES public.empresas(id),
  litros_descargados INTEGER NOT NULL CHECK (litros_descargados >= 0),
  foto_ticket_path TEXT,
  observaciones TEXT,
  registrado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.solicitudes_correccion (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parte_id UUID NOT NULL REFERENCES public.partes_diarios(id) ON DELETE CASCADE,
  empleado_id UUID NOT NULL REFERENCES public.empleados(id),
  motivo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  resuelto_por UUID REFERENCES public.perfiles(id),
  resuelto_en TIMESTAMPTZ,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.averias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  camion_id UUID NOT NULL REFERENCES public.camiones(id),
  empleado_id UUID NOT NULL REFERENCES public.empleados(id),
  parte_id UUID REFERENCES public.partes_diarios(id),
  categoria TEXT NOT NULL,
  severidad TEXT NOT NULL CHECK (severidad IN ('baja', 'media', 'alta')),
  descripcion TEXT NOT NULL,
  foto_path TEXT,
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'en_taller', 'resuelta')),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  resuelto_en TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.cargas_combustible (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  camion_id UUID NOT NULL REFERENCES public.camiones(id),
  empleado_id UUID REFERENCES public.empleados(id),
  parte_id UUID REFERENCES public.partes_diarios(id),
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  litros NUMERIC(8,2) NOT NULL CHECK (litros > 0),
  odometro_km INTEGER NOT NULL CHECK (odometro_km >= 0),
  estacion TEXT NOT NULL,
  tanque_lleno BOOLEAN NOT NULL DEFAULT TRUE,
  rendimiento_l100 NUMERIC(6,2),
  foto_ticket_path TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 3. SUELDOS, ADELANTOS, PRÉSTAMOS, AUSENCIAS Y CONTADURÍA
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.escalas_salariales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mes TEXT NOT NULL UNIQUE CHECK (mes ~ '^\d{4}-\d{2}$'),
  basico_corta_centavos BIGINT NOT NULL CHECK (basico_corta_centavos >= 0),
  basico_larga_centavos BIGINT NOT NULL CHECK (basico_larga_centavos >= 0),
  divisor_horas INTEGER NOT NULL DEFAULT 192 CHECK (divisor_horas > 0),
  recargo_extra_50 NUMERIC(4,2) NOT NULL DEFAULT 1.50,
  recargo_extra_100 NUMERIC(4,2) NOT NULL DEFAULT 2.00,
  tarifa_km_423_centavos BIGINT NOT NULL DEFAULT 0 CHECK (tarifa_km_423_centavos >= 0),
  tarifa_km_424_centavos BIGINT NOT NULL DEFAULT 0 CHECK (tarifa_km_424_centavos >= 0),
  valor_comida_centavos BIGINT NOT NULL DEFAULT 0 CHECK (valor_comida_centavos >= 0),
  valor_viatico_centavos BIGINT NOT NULL DEFAULT 0 CHECK (valor_viatico_centavos >= 0),
  valor_domingo_centavos BIGINT NOT NULL DEFAULT 0 CHECK (valor_domingo_centavos >= 0),
  valor_franco_no_gozado_centavos BIGINT NOT NULL DEFAULT 0 CHECK (valor_franco_no_gozado_centavos >= 0),
  pct_jubilacion NUMERIC(5,2) NOT NULL DEFAULT 11.00,
  pct_ley_19032 NUMERIC(5,2) NOT NULL DEFAULT 3.00,
  pct_obra_social NUMERIC(5,2) NOT NULL DEFAULT 3.00,
  pct_cuota_sindical NUMERIC(5,2) NOT NULL DEFAULT 3.00,
  pct_seguro_sepelio NUMERIC(5,2) NOT NULL DEFAULT 1.50,
  cuota_afiliacion_fija_centavos BIGINT NOT NULL DEFAULT 0 CHECK (cuota_afiliacion_fija_centavos >= 0),
  bono_anual_centavos BIGINT NOT NULL DEFAULT 0 CHECK (bono_anual_centavos >= 0)
);

CREATE TABLE IF NOT EXISTS public.liquidaciones_sueldo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mes TEXT NOT NULL CHECK (mes ~ '^\d{4}-\d{2}$'),
  empleado_id UUID NOT NULL REFERENCES public.empleados(id),
  remunerativo_centavos BIGINT NOT NULL,
  no_remunerativo_centavos BIGINT NOT NULL,
  descuentos_centavos BIGINT NOT NULL,
  neto_teorico_centavos BIGINT NOT NULL,
  ajustes_centavos BIGINT NOT NULL DEFAULT 0,
  pago_real_centavos BIGINT NOT NULL,
  detalle_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'cerrada', 'pagada')),
  UNIQUE (mes, empleado_id)
);

CREATE TABLE IF NOT EXISTS public.adelantos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id UUID NOT NULL REFERENCES public.empleados(id),
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  mes_descuento TEXT NOT NULL CHECK (mes_descuento ~ '^\d{4}-\d{2}$'),
  monto_centavos BIGINT NOT NULL CHECK (monto_centavos > 0),
  cantidad_cuotas INTEGER NOT NULL DEFAULT 1 CHECK (cantidad_cuotas > 0),
  motivo TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado', 'descontado')),
  aprobado_por UUID REFERENCES public.perfiles(id)
);

CREATE TABLE IF NOT EXISTS public.prestamos_mutual (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id UUID NOT NULL REFERENCES public.empleados(id),
  mutual TEXT NOT NULL,
  garante TEXT NOT NULL DEFAULT 'Gastón Sereno',
  monto_total_centavos BIGINT NOT NULL CHECK (monto_total_centavos > 0),
  cuota_mensual_centavos BIGINT NOT NULL CHECK (cuota_mensual_centavos > 0),
  cantidad_cuotas INTEGER NOT NULL CHECK (cantidad_cuotas > 0),
  cuotas_pagadas INTEGER NOT NULL DEFAULT 0 CHECK (cuotas_pagadas >= 0),
  activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.cuotas_prestamo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prestamo_id UUID NOT NULL REFERENCES public.prestamos_mutual(id) ON DELETE CASCADE,
  numero_cuota INTEGER NOT NULL CHECK (numero_cuota > 0),
  mes_vencimiento TEXT NOT NULL CHECK (mes_vencimiento ~ '^\d{4}-\d{2}$'),
  monto_centavos BIGINT NOT NULL CHECK (monto_centavos > 0),
  pagada_empresa BOOLEAN NOT NULL DEFAULT FALSE,
  descontada_empleado BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (prestamo_id, numero_cuota)
);

CREATE TABLE IF NOT EXISTS public.ausencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id UUID NOT NULL REFERENCES public.empleados(id),
  fecha DATE NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('franco', 'vacaciones', 'enfermedad', 'otro')),
  aprobada BOOLEAN NOT NULL DEFAULT FALSE,
  aprobado_por UUID REFERENCES public.perfiles(id),
  observaciones TEXT,
  UNIQUE (empleado_id, fecha)
);

CREATE TABLE IF NOT EXISTS public.rubros_gasto (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  ambito TEXT NOT NULL CHECK (ambito IN ('empresa', 'personal')),
  requiere_camion BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (nombre, ambito)
);

CREATE TABLE IF NOT EXISTS public.gastos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha DATE NOT NULL,
  rubro_id UUID NOT NULL REFERENCES public.rubros_gasto(id),
  ambito TEXT NOT NULL CHECK (ambito IN ('empresa', 'personal')),
  camion_id UUID REFERENCES public.camiones(id),
  proveedor TEXT NOT NULL,
  cuit_proveedor TEXT,
  tipo_comprobante TEXT NOT NULL,
  numero_comprobante TEXT,
  medio_pago TEXT NOT NULL,
  monto_centavos BIGINT NOT NULL CHECK (monto_centavos > 0),
  foto_path TEXT,
  observaciones TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gastos_fijos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  rubro_id UUID NOT NULL REFERENCES public.rubros_gasto(id),
  ambito TEXT NOT NULL CHECK (ambito IN ('empresa', 'personal')),
  camion_id UUID REFERENCES public.camiones(id),
  proveedor TEXT NOT NULL,
  monto_centavos BIGINT NOT NULL CHECK (monto_centavos > 0),
  dia_vencimiento INTEGER NOT NULL DEFAULT 10 CHECK (dia_vencimiento BETWEEN 1 AND 31),
  activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.cheques (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo TEXT NOT NULL CHECK (tipo IN ('emitido', 'recibido')),
  formato TEXT NOT NULL CHECK (formato IN ('fisico', 'echeq')),
  ambito TEXT NOT NULL DEFAULT 'empresa' CHECK (ambito IN ('empresa', 'personal')),
  numero TEXT NOT NULL,
  banco TEXT,
  origen_contraparte TEXT NOT NULL,
  concepto TEXT,
  fecha_emision DATE NOT NULL,
  fecha_pago DATE NOT NULL,
  monto_centavos BIGINT NOT NULL CHECK (monto_centavos > 0),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'cobrado', 'rechazado', 'endosado')),
  cheque_reemplazo_id UUID REFERENCES public.cheques(id),
  gasto_vinculado_id UUID REFERENCES public.gastos(id)
);

CREATE TABLE IF NOT EXISTS public.liquidaciones_fabrica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id),
  mes TEXT NOT NULL CHECK (mes ~ '^\d{4}-\d{2}$'),
  litros_liquidados INTEGER NOT NULL CHECK (litros_liquidados >= 0),
  km_liquidados INTEGER NOT NULL DEFAULT 0 CHECK (km_liquidados >= 0),
  monto_bruto_centavos BIGINT NOT NULL CHECK (monto_bruto_centavos >= 0),
  descuento_merma_centavos BIGINT NOT NULL DEFAULT 0 CHECK (descuento_merma_centavos >= 0),
  archivo_nombre TEXT,
  conciliada BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (empresa_id, mes)
);

CREATE TABLE IF NOT EXISTS public.cobros_fabrica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  liquidacion_id UUID NOT NULL REFERENCES public.liquidaciones_fabrica(id),
  fecha DATE NOT NULL,
  orden_pago TEXT NOT NULL,
  medio TEXT NOT NULL CHECK (medio IN ('transferencia', 'echeq', 'mixto')),
  monto_neto_centavos BIGINT NOT NULL CHECK (monto_neto_centavos > 0)
);

CREATE TABLE IF NOT EXISTS public.retenciones_cobro (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cobro_id UUID NOT NULL REFERENCES public.cobros_fabrica(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('iibb', 'contribuciones', 'ganancias', 'seguridad_social', 'otra')),
  monto_centavos BIGINT NOT NULL CHECK (monto_centavos >= 0)
);

CREATE TABLE IF NOT EXISTS public.vencimientos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entidad_tipo TEXT NOT NULL CHECK (entidad_tipo IN ('camion', 'empleado', 'empresa')),
  camion_id UUID REFERENCES public.camiones(id),
  empleado_id UUID REFERENCES public.empleados(id),
  tipo_documento TEXT NOT NULL,
  fecha_vencimiento DATE NOT NULL,
  dias_aviso INTEGER NOT NULL DEFAULT 15,
  observaciones TEXT
);

CREATE TABLE IF NOT EXISTS public.cierres_mensuales (
  mes TEXT PRIMARY KEY CHECK (mes ~ '^\d{4}-\d{2}$'),
  estado TEXT NOT NULL CHECK (estado IN ('abierto', 'cerrado')),
  cerrado_por UUID REFERENCES public.perfiles(id),
  cerrado_en TIMESTAMPTZ,
  reabierto_por UUID REFERENCES public.perfiles(id),
  reabierto_en TIMESTAMPTZ,
  motivo_reapertura TEXT
);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tabla TEXT NOT NULL,
  registro_id TEXT NOT NULL,
  accion TEXT NOT NULL CHECK (accion IN ('INSERT', 'UPDATE', 'DELETE', 'RPC')),
  actor_perfil_id UUID,
  actor_rol TEXT,
  motivo TEXT,
  datos_anteriores JSONB,
  datos_nuevos JSONB,
  ocurrido_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 4. FUNCIONES DE IDENTIDAD, AUTENTICACIÓN PIN Y AUDITORÍA
-- =====================================================================

CREATE OR REPLACE FUNCTION app.current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid,
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid,
    NULLIF(current_setting('app.user_id', true), '')::uuid
  );
$$;

CREATE OR REPLACE FUNCTION app.perfil_activo()
RETURNS public.perfiles
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT p.*
  FROM public.perfiles p
  WHERE p.auth_user_id = app.current_user_id()
    AND p.activo = TRUE
    AND (
      p.sesion_revocada_en IS NULL
      OR COALESCE(
        NULLIF(current_setting('request.jwt.claim.iat', true), ''),
        NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'iat'
      ) IS NULL
      OR to_timestamp(
        COALESCE(
          NULLIF(current_setting('request.jwt.claim.iat', true), ''),
          NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'iat'
        )::double precision
      ) >= p.sesion_revocada_en
    )
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION app.rol()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT (app.perfil_activo()).rol;
$$;

CREATE OR REPLACE FUNCTION app.empleado_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT (app.perfil_activo()).empleado_id;
$$;

CREATE OR REPLACE FUNCTION app.perfil_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app
AS $$
  SELECT (app.perfil_activo()).id;
$$;

CREATE OR REPLACE FUNCTION app.hash_pin(p_pin TEXT, p_salt TEXT DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  v_salt TEXT := COALESCE(p_salt, substr(md5(random()::text || clock_timestamp()::text), 1, 16));
BEGIN
  RETURN v_salt || ':' || encode(sha256((v_salt || ':' || p_pin)::bytea), 'hex');
END;
$$;

CREATE OR REPLACE FUNCTION app.verificar_pin(p_alias TEXT, p_pin TEXT)
RETURNS TABLE (
  ok BOOLEAN,
  perfil_id UUID,
  auth_user_id UUID,
  rol TEXT,
  empleado_id UUID,
  motivo TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_perfil public.perfiles;
  v_salt TEXT;
BEGIN
  SELECT * INTO v_perfil FROM public.perfiles WHERE alias = p_alias LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, NULL::uuid, NULL::uuid, NULL::text, NULL::uuid, 'Usuario inexistente';
    RETURN;
  END IF;

  IF v_perfil.activo = FALSE THEN
    RETURN QUERY SELECT FALSE, v_perfil.id, v_perfil.auth_user_id, v_perfil.rol, v_perfil.empleado_id, 'Acceso revocado';
    RETURN;
  END IF;

  IF v_perfil.bloqueado_hasta IS NOT NULL AND v_perfil.bloqueado_hasta > now() THEN
    RETURN QUERY SELECT FALSE, v_perfil.id, v_perfil.auth_user_id, v_perfil.rol, v_perfil.empleado_id, 'Bloqueado temporalmente por intentos fallidos';
    RETURN;
  END IF;

  v_salt := split_part(v_perfil.pin_hash, ':', 1);
  IF v_perfil.pin_hash = app.hash_pin(p_pin, v_salt) THEN
    UPDATE public.perfiles
      SET intentos_fallidos = 0, bloqueado_hasta = NULL
      WHERE id = v_perfil.id;
    RETURN QUERY SELECT TRUE, v_perfil.id, v_perfil.auth_user_id, v_perfil.rol, v_perfil.empleado_id, NULL::text;
  ELSE
    UPDATE public.perfiles
      SET intentos_fallidos = intentos_fallidos + 1,
          bloqueado_hasta = CASE WHEN intentos_fallidos + 1 >= 5 THEN now() + interval '15 minutes' ELSE NULL END
      WHERE id = v_perfil.id;
    RETURN QUERY SELECT FALSE, v_perfil.id, v_perfil.auth_user_id, v_perfil.rol, v_perfil.empleado_id, 'PIN incorrecto';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION app.revocar_sesiones_empleado(p_empleado_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
BEGIN
  IF app.rol() <> 'empleador' THEN
    RAISE EXCEPTION 'Solo el Empleador puede revocar sesiones de empleados.';
  END IF;

  UPDATE public.perfiles
    SET activo = FALSE,
        sesion_revocada_en = now()
    WHERE empleado_id = p_empleado_id
      AND rol = 'empleado';

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('perfiles', p_empleado_id::text, 'RPC', app.perfil_id(), app.rol(), 'Revocación de sesión de empleado');
END;
$$;

-- Trigger de auditoría inmutable
CREATE OR REPLACE FUNCTION app.registrar_auditoria()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_id TEXT;
  v_old JSONB := NULL;
  v_new JSONB := NULL;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_old := to_jsonb(OLD);
    v_id := COALESCE(v_old->>'id', v_old->>'clave', v_old->>'mes', '');
  ELSIF TG_OP = 'INSERT' THEN
    v_new := to_jsonb(NEW);
    v_id := COALESCE(v_new->>'id', v_new->>'clave', v_new->>'mes', '');
  ELSE
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    v_id := COALESCE(v_new->>'id', v_new->>'clave', v_new->>'mes', '');
  END IF;

  INSERT INTO public.audit_log (
    tabla, registro_id, accion, actor_perfil_id, actor_rol, datos_anteriores, datos_nuevos
  ) VALUES (
    TG_TABLE_NAME, v_id, TG_OP, app.perfil_id(), app.rol(), v_old, v_new
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION app.impedir_mutacion_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log es inmutable: no se permite %', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_inmutable ON public.audit_log;
CREATE TRIGGER trg_audit_log_inmutable
  BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION app.impedir_mutacion_audit_log();

DROP TRIGGER IF EXISTS trg_auditoria_partes ON public.partes_diarios;
CREATE TRIGGER trg_auditoria_partes
  AFTER INSERT OR UPDATE OR DELETE ON public.partes_diarios
  FOR EACH ROW EXECUTE FUNCTION app.registrar_auditoria();

DROP TRIGGER IF EXISTS trg_auditoria_sueldos ON public.liquidaciones_sueldo;
CREATE TRIGGER trg_auditoria_sueldos
  AFTER INSERT OR UPDATE OR DELETE ON public.liquidaciones_sueldo
  FOR EACH ROW EXECUTE FUNCTION app.registrar_auditoria();

DROP TRIGGER IF EXISTS trg_auditoria_cheques ON public.cheques;
CREATE TRIGGER trg_auditoria_cheques
  AFTER INSERT OR UPDATE OR DELETE ON public.cheques
  FOR EACH ROW EXECUTE FUNCTION app.registrar_auditoria();

DROP TRIGGER IF EXISTS trg_auditoria_gastos ON public.gastos;
CREATE TRIGGER trg_auditoria_gastos
  AFTER INSERT OR UPDATE OR DELETE ON public.gastos
  FOR EACH ROW EXECUTE FUNCTION app.registrar_auditoria();

-- =====================================================================
-- 5. VISTAS ANALÍTICAS Y 360°
-- =====================================================================

CREATE OR REPLACE VIEW public.v_litros_mensuales_por_empresa AS
SELECT
  to_char(pd.fecha, 'YYYY-MM') AS mes,
  e.id AS empresa_id,
  e.nombre AS empresa_nombre,
  e.margen_permitido_pct,
  COALESCE(SUM(c.litros), 0)::bigint AS litros_cargados,
  COALESCE(SUM(DISTINCT_DESC.litros_descargados), 0)::bigint AS litros_descargados,
  (COALESCE(SUM(c.litros), 0) - COALESCE(SUM(DISTINCT_DESC.litros_descargados), 0))::bigint AS diferencia_litros,
  CASE
    WHEN COALESCE(SUM(c.litros), 0) > 0 THEN
      ROUND(((COALESCE(SUM(c.litros), 0) - COALESCE(SUM(DISTINCT_DESC.litros_descargados), 0))::numeric / SUM(c.litros)::numeric) * 100, 4)
    ELSE 0
  END AS porcentaje_diferencia
FROM public.viajes v
JOIN public.partes_diarios pd ON pd.id = v.parte_id
JOIN public.empresas e ON e.id = v.empresa_id
LEFT JOIN (
  SELECT viaje_id, SUM(litros)::bigint AS litros
  FROM public.cargas_tambo
  WHERE acidez_ok = TRUE
  GROUP BY viaje_id
) c ON c.viaje_id = v.id
LEFT JOIN (
  SELECT viaje_id, litros_descargados::bigint AS litros_descargados
  FROM public.descargas_fabrica
) DISTINCT_DESC ON DISTINCT_DESC.viaje_id = v.id
GROUP BY to_char(pd.fecha, 'YYYY-MM'), e.id, e.nombre, e.margen_permitido_pct;

CREATE OR REPLACE VIEW public.v_ficha_360_camion AS
SELECT
  cm.id AS camion_id,
  cm.patente,
  cm.modelo,
  cm.rol_flota,
  cm.odometro_actual_km,
  cm.proximo_service_km,
  (cm.proximo_service_km - cm.odometro_actual_km) AS km_para_service,
  (SELECT COUNT(*) FROM public.averias av WHERE av.camion_id = cm.id AND av.estado <> 'resuelta') AS averias_abiertas,
  (SELECT COALESCE(SUM(g.monto_centavos), 0) FROM public.gastos g WHERE g.camion_id = cm.id) AS gastos_totales_centavos,
  (SELECT ROUND(AVG(cc.rendimiento_l100), 2) FROM public.cargas_combustible cc WHERE cc.camion_id = cm.id AND cc.rendimiento_l100 IS NOT NULL) AS rendimiento_promedio_l100
FROM public.camiones cm;

CREATE OR REPLACE VIEW public.v_ficha_360_tambo AS
SELECT
  t.id AS tambo_id,
  t.empresa_id,
  t.numero_tambo,
  t.nombre,
  t.zona,
  COUNT(ct.id) AS cantidad_cargas,
  COALESCE(ROUND(AVG(NULLIF(ct.litros, 0))), 0)::integer AS promedio_litros_real,
  COALESCE(ROUND(AVG(ct.temperatura_c), 1), t.temperatura_habitual_c) AS temperatura_media_c,
  COUNT(*) FILTER (WHERE ct.acidez_ok = FALSE) AS rechazos_acidez,
  (SELECT COUNT(*) FROM public.tambos_salteados ts WHERE ts.tambo_id = t.id) AS veces_salteado
FROM public.tambos t
LEFT JOIN public.cargas_tambo ct ON ct.tambo_id = t.id
GROUP BY t.id, t.empresa_id, t.numero_tambo, t.nombre, t.zona, t.temperatura_habitual_c;

-- =====================================================================
-- 6. RPCs DE NEGOCIO (CIERRE DE MES, M3 APROBACIÓN EN LOTE, M8 CLONACIÓN)
-- =====================================================================

CREATE OR REPLACE FUNCTION public.cerrar_mes(p_mes TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_pendientes INTEGER;
  v_bloqueados INTEGER;
BEGIN
  IF app.rol() <> 'contaduria' THEN
    RAISE EXCEPTION 'Solo Contaduría puede cerrar el mes.';
  END IF;

  SELECT COUNT(*) INTO v_pendientes
  FROM public.partes_diarios
  WHERE to_char(fecha, 'YYYY-MM') = p_mes
    AND estado IN ('borrador', 'enviado', 'devuelto');

  IF v_pendientes > 0 THEN
    RAISE EXCEPTION 'No se puede cerrar el mes %: quedan % parte(s) sin revisar.', p_mes, v_pendientes;
  END IF;

  UPDATE public.partes_diarios
    SET estado = 'bloqueado',
        actualizado_en = now()
    WHERE to_char(fecha, 'YYYY-MM') = p_mes
      AND estado = 'aprobado';

  GET DIAGNOSTICS v_bloqueados = ROW_COUNT;

  INSERT INTO public.cierres_mensuales (mes, estado, cerrado_por, cerrado_en)
  VALUES (p_mes, 'cerrado', app.perfil_id(), now())
  ON CONFLICT (mes) DO UPDATE
    SET estado = 'cerrado',
        cerrado_por = EXCLUDED.cerrado_por,
        cerrado_en = EXCLUDED.cerrado_en;

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('cierres_mensuales', p_mes, 'RPC', app.perfil_id(), app.rol(), format('Cierre de mes (%s partes bloqueados)', v_bloqueados));

  RETURN v_bloqueados;
END;
$$;

CREATE OR REPLACE FUNCTION public.reabrir_mes(p_mes TEXT, p_motivo TEXT DEFAULT 'Corrección contable')
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_reabiertos INTEGER;
BEGIN
  IF app.rol() <> 'contaduria' THEN
    RAISE EXCEPTION 'Solo Contaduría puede reabrir un mes cerrado.';
  END IF;

  UPDATE public.partes_diarios
    SET estado = 'aprobado',
        actualizado_en = now()
    WHERE to_char(fecha, 'YYYY-MM') = p_mes
      AND estado = 'bloqueado';

  GET DIAGNOSTICS v_reabiertos = ROW_COUNT;

  UPDATE public.cierres_mensuales
    SET estado = 'abierto',
        reabierto_por = app.perfil_id(),
        reabierto_en = now(),
        motivo_reapertura = p_motivo
    WHERE mes = p_mes;

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('cierres_mensuales', p_mes, 'RPC', app.perfil_id(), app.rol(), p_motivo);

  RETURN v_reabiertos;
END;
$$;

-- M3: Aprobar en lote los partes limpios enviados hasta p_fecha_hasta
CREATE OR REPLACE FUNCTION public.aprobar_partes_limpios(p_fecha_hasta DATE DEFAULT CURRENT_DATE)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_aprobados INTEGER;
BEGIN
  IF app.rol() <> 'empleador' THEN
    RAISE EXCEPTION 'Solo el Empleador puede aprobar partes diarios.';
  END IF;

  UPDATE public.partes_diarios pd
    SET estado = 'aprobado',
        aprobado_por = app.perfil_id(),
        aprobado_en = now(),
        actualizado_en = now()
    WHERE pd.estado = 'enviado'
      AND pd.fecha <= p_fecha_hasta
      AND pd.carga_tardia = FALSE
      AND NOT EXISTS (
        SELECT 1
        FROM public.viajes v
        JOIN public.cargas_tambo ct ON ct.viaje_id = v.id
        JOIN public.tambos t ON t.id = ct.tambo_id
        WHERE v.parte_id = pd.id
          AND (
            ct.acidez_ok = FALSE
            OR ct.temperatura_c > 5.5
            OR (t.promedio_litros_historico > 0 AND (ct.litros > t.promedio_litros_historico * 2.2 OR ct.litros < t.promedio_litros_historico * 0.35))
          )
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.viajes v
        JOIN public.tambos_salteados ts ON ts.viaje_id = v.id
        WHERE v.parte_id = pd.id
      );

  GET DIAGNOSTICS v_aprobados = ROW_COUNT;

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('partes_diarios', p_fecha_hasta::text, 'RPC', app.perfil_id(), app.rol(), format('Aprobación en lote de %s parte(s) limpios', v_aprobados));

  RETURN v_aprobados;
END;
$$;

-- M8: Clonar escala salarial aplicando porcentaje de paritaria
CREATE OR REPLACE FUNCTION public.clonar_escala_salarial(
  p_mes_origen TEXT,
  p_mes_destino TEXT,
  p_porcentaje NUMERIC
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_origen public.escalas_salariales;
  v_factor NUMERIC := 1 + (p_porcentaje / 100.0);
  v_nuevo_id UUID;
BEGIN
  IF app.rol() NOT IN ('empleador', 'contaduria') THEN
    RAISE EXCEPTION 'Solo Empleador o Contaduría pueden clonar escalas salariales.';
  END IF;

  SELECT * INTO v_origen FROM public.escalas_salariales WHERE mes = p_mes_origen;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe escala salarial para el mes %.', p_mes_origen;
  END IF;

  INSERT INTO public.escalas_salariales (
    mes, basico_corta_centavos, basico_larga_centavos, divisor_horas,
    recargo_extra_50, recargo_extra_100, tarifa_km_423_centavos, tarifa_km_424_centavos,
    valor_comida_centavos, valor_viatico_centavos, valor_domingo_centavos, valor_franco_no_gozado_centavos,
    pct_jubilacion, pct_ley_19032, pct_obra_social, pct_cuota_sindical, pct_seguro_sepelio,
    cuota_afiliacion_fija_centavos, bono_anual_centavos
  ) VALUES (
    p_mes_destino,
    ROUND(v_origen.basico_corta_centavos * v_factor),
    ROUND(v_origen.basico_larga_centavos * v_factor),
    v_origen.divisor_horas,
    v_origen.recargo_extra_50,
    v_origen.recargo_extra_100,
    ROUND(v_origen.tarifa_km_423_centavos * v_factor),
    ROUND(v_origen.tarifa_km_424_centavos * v_factor),
    ROUND(v_origen.valor_comida_centavos * v_factor),
    ROUND(v_origen.valor_viatico_centavos * v_factor),
    ROUND(v_origen.valor_domingo_centavos * v_factor),
    ROUND(v_origen.valor_franco_no_gozado_centavos * v_factor),
    v_origen.pct_jubilacion,
    v_origen.pct_ley_19032,
    v_origen.pct_obra_social,
    v_origen.pct_cuota_sindical,
    v_origen.pct_seguro_sepelio,
    ROUND(v_origen.cuota_afiliacion_fija_centavos * v_factor),
    ROUND(v_origen.bono_anual_centavos * v_factor)
  )
  RETURNING id INTO v_nuevo_id;

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES ('escalas_salariales', v_nuevo_id::text, 'RPC', app.perfil_id(), app.rol(), format('Clonada escala %s -> %s (+%s%%)', p_mes_origen, p_mes_destino, p_porcentaje));

  RETURN v_nuevo_id;
END;
$$;

-- =====================================================================
-- 7. ROW LEVEL SECURITY (RLS) Y PERMISOS POR ROL
-- =====================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_log FROM authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION app.current_user_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION app.rol() TO authenticated;
GRANT EXECUTE ON FUNCTION app.empleado_id() TO authenticated;
GRANT EXECUTE ON FUNCTION app.perfil_id() TO authenticated;
GRANT EXECUTE ON FUNCTION app.hash_pin(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION app.verificar_pin(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION app.revocar_sesiones_empleado(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cerrar_mes(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reabrir_mes(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aprobar_partes_limpios(DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clonar_escala_salarial(TEXT, TEXT, NUMERIC) TO authenticated;

-- Habilitar RLS en todas las tablas
ALTER TABLE public.parametros_sistema ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tambos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recorridos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recorrido_tambos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tarifas_empresa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.camiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cubiertas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.empleados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partes_diarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.viajes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cargas_tambo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tambos_salteados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.descargas_fabrica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solicitudes_correccion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.averias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cargas_combustible ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalas_salariales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.liquidaciones_sueldo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adelantos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prestamos_mutual ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cuotas_prestamo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ausencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rubros_gasto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gastos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gastos_fijos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cheques ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.liquidaciones_fabrica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cobros_fabrica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.retenciones_cobro ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vencimientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cierres_mensuales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Maestros visibles para los 3 roles; edición solo Empleador
CREATE POLICY p_parametros_select ON public.parametros_sistema FOR SELECT TO authenticated USING (app.rol() IS NOT NULL);
CREATE POLICY p_parametros_write ON public.parametros_sistema FOR ALL TO authenticated USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

CREATE POLICY p_empresas_select ON public.empresas FOR SELECT TO authenticated USING (app.rol() IS NOT NULL);
CREATE POLICY p_empresas_write ON public.empresas FOR ALL TO authenticated USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_tambos_select ON public.tambos FOR SELECT TO authenticated USING (app.rol() IS NOT NULL);
CREATE POLICY p_tambos_write ON public.tambos FOR ALL TO authenticated USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_recorridos_select ON public.recorridos FOR SELECT TO authenticated USING (app.rol() IS NOT NULL);
CREATE POLICY p_recorridos_write ON public.recorridos FOR ALL TO authenticated USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_recorrido_tambos_select ON public.recorrido_tambos FOR SELECT TO authenticated USING (app.rol() IS NOT NULL);
CREATE POLICY p_recorrido_tambos_write ON public.recorrido_tambos FOR ALL TO authenticated USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_camiones_select ON public.camiones FOR SELECT TO authenticated USING (app.rol() IS NOT NULL);
CREATE POLICY p_camiones_write ON public.camiones FOR ALL TO authenticated USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_cubiertas_select ON public.cubiertas FOR SELECT TO authenticated USING (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_cubiertas_write ON public.cubiertas FOR ALL TO authenticated USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_empleados_select ON public.empleados FOR SELECT TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND id = app.empleado_id()));
CREATE POLICY p_empleados_write ON public.empleados FOR ALL TO authenticated
  USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_perfiles_select ON public.perfiles FOR SELECT TO authenticated
  USING (app.rol() = 'empleador' OR auth_user_id = app.current_user_id());
CREATE POLICY p_perfiles_write ON public.perfiles FOR ALL TO authenticated
  USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

-- Tarifas y escalas: Empleador y Contaduría
CREATE POLICY p_tarifas_select ON public.tarifas_empresa FOR SELECT TO authenticated USING (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_tarifas_write ON public.tarifas_empresa FOR ALL TO authenticated USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

CREATE POLICY p_escalas_select ON public.escalas_salariales FOR SELECT TO authenticated USING (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_escalas_write ON public.escalas_salariales FOR ALL TO authenticated USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

-- Partes diarios
CREATE POLICY p_partes_select ON public.partes_diarios FOR SELECT TO authenticated
  USING (
    app.rol() = 'empleador'
    OR (app.rol() = 'contaduria' AND estado IN ('enviado', 'aprobado', 'bloqueado'))
    OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id())
  );

CREATE POLICY p_partes_insert ON public.partes_diarios FOR INSERT TO authenticated
  WITH CHECK (
    (app.rol() = 'empleador' AND estado <> 'bloqueado')
    OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id() AND estado IN ('borrador', 'enviado'))
  );

CREATE POLICY p_partes_update ON public.partes_diarios FOR UPDATE TO authenticated
  USING (
    (app.rol() = 'empleador' AND estado <> 'bloqueado')
    OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id() AND estado IN ('borrador', 'devuelto'))
  )
  WITH CHECK (
    (app.rol() = 'empleador' AND estado <> 'bloqueado')
    OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id() AND estado IN ('borrador', 'enviado'))
  );

CREATE POLICY p_partes_delete ON public.partes_diarios FOR DELETE TO authenticated
  USING (
    (app.rol() = 'empleador' AND estado IN ('borrador', 'devuelto'))
    OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id() AND estado = 'borrador')
  );

-- Tablas hijas del parte diario
CREATE POLICY p_viajes_select ON public.viajes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.partes_diarios pd WHERE pd.id = parte_id));
CREATE POLICY p_viajes_write ON public.viajes FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.partes_diarios pd
    WHERE pd.id = parte_id
      AND ((app.rol() = 'empleador' AND pd.estado <> 'bloqueado') OR (app.rol() = 'empleado' AND pd.empleado_id = app.empleado_id() AND pd.estado IN ('borrador', 'devuelto')))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.partes_diarios pd
    WHERE pd.id = parte_id
      AND ((app.rol() = 'empleador' AND pd.estado <> 'bloqueado') OR (app.rol() = 'empleado' AND pd.empleado_id = app.empleado_id() AND pd.estado IN ('borrador', 'devuelto')))
  ));

CREATE POLICY p_cargas_select ON public.cargas_tambo FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.viajes v WHERE v.id = viaje_id));
CREATE POLICY p_cargas_write ON public.cargas_tambo FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.viajes v JOIN public.partes_diarios pd ON pd.id = v.parte_id
    WHERE v.id = viaje_id
      AND ((app.rol() = 'empleador' AND pd.estado <> 'bloqueado') OR (app.rol() = 'empleado' AND pd.empleado_id = app.empleado_id() AND pd.estado IN ('borrador', 'devuelto')))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.viajes v JOIN public.partes_diarios pd ON pd.id = v.parte_id
    WHERE v.id = viaje_id
      AND ((app.rol() = 'empleador' AND pd.estado <> 'bloqueado') OR (app.rol() = 'empleado' AND pd.empleado_id = app.empleado_id() AND pd.estado IN ('borrador', 'devuelto')))
  ));

CREATE POLICY p_salteados_select ON public.tambos_salteados FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.viajes v WHERE v.id = viaje_id));
CREATE POLICY p_salteados_write ON public.tambos_salteados FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.viajes v JOIN public.partes_diarios pd ON pd.id = v.parte_id
    WHERE v.id = viaje_id
      AND ((app.rol() = 'empleador' AND pd.estado <> 'bloqueado') OR (app.rol() = 'empleado' AND pd.empleado_id = app.empleado_id() AND pd.estado IN ('borrador', 'devuelto')))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.viajes v JOIN public.partes_diarios pd ON pd.id = v.parte_id
    WHERE v.id = viaje_id
      AND ((app.rol() = 'empleador' AND pd.estado <> 'bloqueado') OR (app.rol() = 'empleado' AND pd.empleado_id = app.empleado_id() AND pd.estado IN ('borrador', 'devuelto')))
  ));

CREATE POLICY p_descargas_select ON public.descargas_fabrica FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.viajes v WHERE v.id = viaje_id));
CREATE POLICY p_descargas_write ON public.descargas_fabrica FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.viajes v JOIN public.partes_diarios pd ON pd.id = v.parte_id
    WHERE v.id = viaje_id
      AND ((app.rol() = 'empleador' AND pd.estado <> 'bloqueado') OR (app.rol() = 'empleado' AND pd.empleado_id = app.empleado_id() AND pd.estado IN ('borrador', 'devuelto')))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.viajes v JOIN public.partes_diarios pd ON pd.id = v.parte_id
    WHERE v.id = viaje_id
      AND ((app.rol() = 'empleador' AND pd.estado <> 'bloqueado') OR (app.rol() = 'empleado' AND pd.empleado_id = app.empleado_id() AND pd.estado IN ('borrador', 'devuelto')))
  ));

CREATE POLICY p_solicitudes_select ON public.solicitudes_correccion FOR SELECT TO authenticated
  USING (app.rol() = 'empleador' OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_solicitudes_insert ON public.solicitudes_correccion FOR INSERT TO authenticated
  WITH CHECK (app.rol() = 'empleado' AND empleado_id = app.empleado_id() AND estado = 'pendiente');
CREATE POLICY p_solicitudes_update ON public.solicitudes_correccion FOR UPDATE TO authenticated
  USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_averias_select ON public.averias FOR SELECT TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_averias_insert ON public.averias FOR INSERT TO authenticated
  WITH CHECK (app.rol() = 'empleador' OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_averias_update ON public.averias FOR UPDATE TO authenticated
  USING (app.rol() = 'empleador') WITH CHECK (app.rol() = 'empleador');

CREATE POLICY p_combustible_select ON public.cargas_combustible FOR SELECT TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_combustible_insert ON public.cargas_combustible FOR INSERT TO authenticated
  WITH CHECK (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_combustible_update ON public.cargas_combustible FOR UPDATE TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

-- Sueldos, adelantos, préstamos y ausencias
CREATE POLICY p_liquidaciones_select ON public.liquidaciones_sueldo FOR SELECT TO authenticated
  USING (
    app.rol() IN ('empleador', 'contaduria')
    OR (
      app.rol() = 'empleado'
      AND empleado_id = app.empleado_id()
      AND COALESCE((SELECT valor #>> '{}' FROM public.parametros_sistema WHERE clave = 'nivel_visibilidad_chofer'), 'B') IN ('C', 'D')
      AND (
        COALESCE((SELECT valor #>> '{}' FROM public.parametros_sistema WHERE clave = 'nivel_visibilidad_chofer'), 'B') = 'D'
        OR estado = 'cerrada'
      )
    )
  );
CREATE POLICY p_liquidaciones_write ON public.liquidaciones_sueldo FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

CREATE POLICY p_adelantos_select ON public.adelantos FOR SELECT TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_adelantos_insert ON public.adelantos FOR INSERT TO authenticated
  WITH CHECK (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id() AND estado = 'pendiente'));
CREATE POLICY p_adelantos_update ON public.adelantos FOR UPDATE TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

CREATE POLICY p_prestamos_select ON public.prestamos_mutual FOR SELECT TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_prestamos_write ON public.prestamos_mutual FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

CREATE POLICY p_cuotas_select ON public.cuotas_prestamo FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.prestamos_mutual pm WHERE pm.id = prestamo_id));
CREATE POLICY p_cuotas_write ON public.cuotas_prestamo FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

CREATE POLICY p_ausencias_select ON public.ausencias FOR SELECT TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_ausencias_insert ON public.ausencias FOR INSERT TO authenticated
  WITH CHECK (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND empleado_id = app.empleado_id() AND aprobada = FALSE));
CREATE POLICY p_ausencias_update ON public.ausencias FOR UPDATE TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

-- Finanzas y contaduría: estrictamente Empleador y Contaduría (prohibido a Empleados)
CREATE POLICY p_rubros_all ON public.rubros_gasto FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_gastos_all ON public.gastos FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_gastos_fijos_all ON public.gastos_fijos FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_cheques_all ON public.cheques FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_liq_fab_all ON public.liquidaciones_fabrica FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_cobros_all ON public.cobros_fabrica FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));
CREATE POLICY p_retenciones_all ON public.retenciones_cobro FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

CREATE POLICY p_vencimientos_select ON public.vencimientos FOR SELECT TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria') OR (app.rol() = 'empleado' AND entidad_tipo = 'empleado' AND empleado_id = app.empleado_id()));
CREATE POLICY p_vencimientos_write ON public.vencimientos FOR ALL TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria')) WITH CHECK (app.rol() IN ('empleador', 'contaduria'));

CREATE POLICY p_cierres_select ON public.cierres_mensuales FOR SELECT TO authenticated
  USING (app.rol() IS NOT NULL);
CREATE POLICY p_cierres_write ON public.cierres_mensuales FOR ALL TO authenticated
  USING (app.rol() = 'contaduria') WITH CHECK (app.rol() = 'contaduria');

CREATE POLICY p_audit_select ON public.audit_log FOR SELECT TO authenticated
  USING (app.rol() IN ('empleador', 'contaduria'));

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

-- Migración 004: Cumplimiento legal, seguridad vial (Ley 24.449), uso de PIN personal
-- y protección de datos personales (Ley 25.326).

ALTER TABLE public.perfiles
  ADD COLUMN IF NOT EXISTS acepto_normas_viales_en TIMESTAMPTZ;

-- Marcar perfiles existentes de semilla como aceptados al inicio del período operativo;
-- las altas nuevas vía alta_chofer_con_pin quedan en NULL para exigir aceptación en el primer ingreso.
UPDATE public.perfiles
  SET acepto_normas_viales_en = COALESCE(acepto_normas_viales_en, '2026-11-01T08:00:00Z'::timestamptz)
  WHERE alias IN ('papa', 'mama', 'carlos', 'miguel', 'diego');

CREATE OR REPLACE FUNCTION public.registrar_conformidad_vial()
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app
AS $$
DECLARE
  v_perf public.perfiles;
  v_ts TIMESTAMPTZ := now();
BEGIN
  v_perf := app.perfil_activo();
  IF v_perf.id IS NULL THEN
    RAISE EXCEPTION 'Sesión no válida o usuario desactivado.';
  END IF;

  UPDATE public.perfiles
    SET acepto_normas_viales_en = v_ts
    WHERE id = v_perf.id;

  INSERT INTO public.audit_log (tabla, registro_id, accion, actor_perfil_id, actor_rol, motivo)
  VALUES (
    'perfiles',
    v_perf.id::text,
    'RPC',
    v_perf.id,
    v_perf.rol,
    'Aceptación digital de normas viales (Ley 24.449), uso de PIN personal, guarda de remitos y Ley 25.326'
  );

  RETURN v_ts;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_conformidad_vial() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_conformidad_vial() TO authenticated;


-- =====================================================================
-- 4. PUBLICACIÓN REALTIME PARA SINCRONIZACIÓN EN VIVO MULTI-DISPOSITIVO
-- =====================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['partes_diarios', 'averias', 'cheques', 'gastos', 'adelantos'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
    END LOOP;
  END IF;
END $$;

-- =====================================================================
-- 5. CUENTAS CANÓNICAS DE SUPABASE AUTH + IDENTIDADES
-- =====================================================================
DO $$
DECLARE
  v_cuenta RECORD;
BEGIN
  IF to_regclass('auth.users') IS NOT NULL AND to_regclass('auth.identities') IS NOT NULL THEN
    FOR v_cuenta IN
      SELECT * FROM (VALUES
        ('aaaa1111-1111-1111-1111-111111111101'::uuid, 'papa', 'Gastón Sereno (Empleador)', '1234'),
        ('aaaa1111-1111-1111-1111-111111111102'::uuid, 'mama', 'Contaduría Sereno', '5678'),
        ('aaaa1111-1111-1111-1111-111111111103'::uuid, 'carlos', 'Carlos Gómez', '1111'),
        ('aaaa1111-1111-1111-1111-111111111104'::uuid, 'miguel', 'Miguel Torres', '2222'),
        ('aaaa1111-1111-1111-1111-111111111105'::uuid, 'diego', 'Diego Fernández', '3333')
      ) AS t(id, alias, nombre, pin)
    LOOP
      EXECUTE $u$
        INSERT INTO auth.users (
          instance_id, id, aud, role, email, encrypted_password,
          email_confirmed_at, confirmation_token, recovery_token,
          email_change_token_new, email_change,
          raw_app_meta_data, raw_user_meta_data, created_at, updated_at
        ) VALUES (
          '00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated',
          $2, extensions.crypt($3, extensions.gen_salt('bf')),
          now(), '', '', '', '',
          '{"provider":"email","providers":["email"]}'::jsonb,
          jsonb_build_object('alias', $4, 'nombre', $5),
          now(), now()
        )
      $u$ USING v_cuenta.id, (v_cuenta.alias || '@sereno.local'), ('Sereno#Pin#' || v_cuenta.pin), v_cuenta.alias, v_cuenta.nombre;

      EXECUTE $i$
        INSERT INTO auth.identities (
          id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), $1,
          jsonb_build_object('sub', $1::text, 'email', $2),
          'email', $1::text, now(), now(), now()
        )
      $i$ USING v_cuenta.id, (v_cuenta.alias || '@sereno.local');
    END LOOP;
  END IF;
END $$;

-- =====================================================================
-- 6. DATOS SEMILLA CANÓNICOS (EMPRESAS, FLOTA 22+2, CHOFERES, ESCALAS)
-- =====================================================================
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
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', 3450, 3.7, TRUE, 'caudalimetro', '0001-00001001', NULL),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', '11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222208', 4820, 3.5, TRUE, 'caudalimetro', '0001-00001002', NULL)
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


UPDATE public.perfiles
  SET acepto_normas_viales_en = COALESCE(acepto_normas_viales_en, '2026-11-01T08:00:00Z'::timestamptz)
  WHERE alias IN ('papa', 'mama', 'carlos', 'miguel', 'diego');
