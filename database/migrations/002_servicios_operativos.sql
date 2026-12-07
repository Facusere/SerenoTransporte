-- Migración 002: Servicios Operativos, Flota 22+2 Cubiertas, Vistas 360 y Automatizaciones M3/M8
-- Seguro de aplicar de forma idempotente sobre instalaciones que partieron de 001.

CREATE TABLE IF NOT EXISTS public.tambos_salteados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  viaje_id UUID NOT NULL REFERENCES public.viajes(id) ON DELETE CASCADE,
  tambo_id UUID NOT NULL REFERENCES public.tambos(id),
  motivo TEXT NOT NULL,
  foto_path TEXT,
  observaciones TEXT,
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
