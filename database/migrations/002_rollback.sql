-- Rollback de Migración 002: Servicios Operativos y Vistas 360
DROP VIEW IF EXISTS public.v_ficha_360_tambo;
DROP VIEW IF EXISTS public.v_ficha_360_camion;
DROP FUNCTION IF EXISTS public.aprobar_partes_limpios(DATE);
DROP FUNCTION IF EXISTS public.clonar_escala_salarial(TEXT, TEXT, NUMERIC);
DROP TABLE IF EXISTS public.solicitudes_correccion;
DROP TABLE IF EXISTS public.gastos_fijos;
DROP TABLE IF EXISTS public.cargas_combustible;
DROP TABLE IF EXISTS public.cubiertas;
DROP TABLE IF EXISTS public.averias;
DROP TABLE IF EXISTS public.tambos_salteados;
