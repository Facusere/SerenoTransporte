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
