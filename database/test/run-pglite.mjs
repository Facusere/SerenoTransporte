import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbDir = path.resolve(__dirname, '..');

async function main() {
  const schemaSql = await fs.readFile(path.join(dbDir, 'schema.sql'), 'utf8');
  const mig003Sql = await fs.readFile(
    path.join(dbDir, 'migrations', '003_produccion_cloud_sync.sql'),
    'utf8',
  );
  const mig004Sql = await fs.readFile(
    path.join(dbDir, 'migrations', '004_cumplimiento_legal_vial.sql'),
    'utf8',
  );
  const seedSql = await fs.readFile(path.join(dbDir, 'seed.sql'), 'utf8');
  const testSql = await fs.readFile(path.join(__dirname, 'rls_test.sql'), 'utf8');

  const db = new PGlite();

  await db.exec(schemaSql);
  await db.exec(mig003Sql);
  await db.exec(mig004Sql);
  await db.exec(seedSql);
  await db.exec(mig004Sql);
  const results = await db.exec(testSql);

  const lastResult = results[results.length - 1];
  const total = lastResult?.rows?.[0]?.total_pruebas_rls ?? 0;

  // Verificar vistas 360 y v_litros_mensuales_por_empresa
  const litrosView = await db.query('SELECT * FROM public.v_litros_mensuales_por_empresa');
  const camion360 = await db.query('SELECT * FROM public.v_ficha_360_camion');
  const tambo360 = await db.query('SELECT * FROM public.v_ficha_360_tambo');

  if (litrosView.rows.length < 1 || camion360.rows.length !== 7 || tambo360.rows.length !== 8) {
    throw new Error(
      `Conteo inesperado en vistas: litros=${litrosView.rows.length}, camiones=${camion360.rows.length}, tambos=${tambo360.rows.length}`,
    );
  }

  // Verificar RPCs de migración 003 (login seguro, verificar PIN actual, cambio PIN)
  const cuentas = await db.query('SELECT * FROM public.listar_cuentas_login()');
  if (cuentas.rows.length < 5) {
    throw new Error(`listar_cuentas_login devolvió ${cuentas.rows.length} cuentas.`);
  }
  const authPapa = await db.query("SELECT * FROM public.autenticar_alias_pin('papa', '1234')");
  if (!authPapa.rows[0]?.ok) {
    throw new Error('autenticar_alias_pin falló para papa/1234.');
  }

  await db.query(`SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111101', false)`);
  const pinOk = await db.query("SELECT public.verificar_mi_pin_actual('1234') AS ok");
  if (!pinOk.rows[0]?.ok) {
    throw new Error('verificar_mi_pin_actual falló.');
  }
  const chPin = await db.query("SELECT * FROM public.cambiar_mi_pin('1234', '4321')");
  if (!chPin.rows[0]?.ok) {
    throw new Error(`cambiar_mi_pin falló: ${chPin.rows[0]?.mensaje}`);
  }
  const reAuth = await db.query("SELECT * FROM public.autenticar_alias_pin('papa', '4321')");
  if (!reAuth.rows[0]?.ok) {
    throw new Error('autenticar_alias_pin no aceptó el nuevo PIN tras cambiar_mi_pin.');
  }

  // Verificar RPC 004 registrar_conformidad_vial() y registro en audit_log
  await db.query(`SELECT set_config('app.user_id', 'aaaa1111-1111-1111-1111-111111111103', false)`);
  const confRes = await db.query('SELECT public.registrar_conformidad_vial() AS ts');
  const confAudit = await db.query(
    "SELECT motivo FROM public.audit_log WHERE tabla = 'perfiles' AND motivo LIKE '%Ley 24.449%'",
  );
  if (!confRes.rows[0]?.ts || confAudit.rows.length < 1) {
    throw new Error('registrar_conformidad_vial no actualizó conformidad o audit_log.');
  }

  // Verificar bundle unificado DEPLOY_SUPABASE_CLOUD.sql simulando esquema prototipo previo + auth + extensions
  const deploySql = await fs.readFile(path.join(dbDir, 'DEPLOY_SUPABASE_CLOUD.sql'), 'utf8');
  const dbDeploy = new PGlite();
  await dbDeploy.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE SCHEMA IF NOT EXISTS extensions;
    CREATE TABLE auth.users (
      instance_id UUID, id UUID PRIMARY KEY, aud TEXT, role TEXT, email TEXT,
      encrypted_password TEXT, email_confirmed_at TIMESTAMPTZ,
      confirmation_token TEXT, recovery_token TEXT, email_change_token_new TEXT,
      email_change TEXT, raw_app_meta_data JSONB, raw_user_meta_data JSONB,
      created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ
    );
    CREATE TABLE auth.identities (
      id UUID PRIMARY KEY, user_id UUID, identity_data JSONB, provider TEXT,
      provider_id TEXT, last_sign_in_at TIMESTAMPTZ, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ
    );
    CREATE OR REPLACE FUNCTION extensions.gen_salt(TEXT) RETURNS TEXT LANGUAGE sql AS $$ SELECT 'salt'; $$;
    CREATE OR REPLACE FUNCTION extensions.crypt(TEXT, TEXT) RETURNS TEXT LANGUAGE sql AS $$ SELECT 'hash:' || $1; $$;

    CREATE SCHEMA IF NOT EXISTS app;
    CREATE TYPE public.categoria_chofer AS ENUM ('corta', 'larga');
    CREATE TYPE public.estado_parte AS ENUM ('borrador', 'enviado');
    CREATE TYPE public.metodo_medicion AS ENUM ('caudalimetro', 'regla');
    CREATE TYPE public.rol_flota AS ENUM ('regular', 'relevo', 'barro');
    CREATE TABLE public.empresas (id UUID PRIMARY KEY);
    CREATE TABLE public.perfiles (id UUID PRIMARY KEY);
    CREATE VIEW public.v_litros_mensuales_por_empresa AS SELECT 1 AS ok;
  `);
  await dbDeploy.exec(deploySql);

  const cuentasDeploy = await dbDeploy.query('SELECT * FROM public.listar_cuentas_login()');
  const camDeploy = await dbDeploy.query('SELECT count(*)::int AS cnt FROM public.camiones');
  const cubDeploy = await dbDeploy.query('SELECT count(*)::int AS cnt FROM public.cubiertas');
  const partesDeploy = await dbDeploy.query('SELECT count(*)::int AS cnt FROM public.partes_diarios');
  const authUsersDeploy = await dbDeploy.query('SELECT count(*)::int AS cnt FROM auth.users');
  const authPapaDeploy = await dbDeploy.query("SELECT * FROM public.autenticar_alias_pin('papa', '1234')");
  const vialSeedDeploy = await dbDeploy.query(
    'SELECT count(*)::int AS cnt FROM public.perfiles WHERE acepto_normas_viales_en IS NOT NULL',
  );
  await dbDeploy.query(
    `SELECT set_config('request.jwt.claims', '{"sub":"aaaa1111-1111-1111-1111-111111111101"}', false)`,
  );
  const jwtRolDeploy = await dbDeploy.query('SELECT app.rol() AS rol');

  if (
    cuentasDeploy.rows.length !== 5 ||
    camDeploy.rows[0]?.cnt !== 7 ||
    cubDeploy.rows[0]?.cnt !== 168 ||
    partesDeploy.rows[0]?.cnt !== 2 ||
    authUsersDeploy.rows[0]?.cnt !== 5 ||
    vialSeedDeploy.rows[0]?.cnt !== 5 ||
    !authPapaDeploy.rows[0]?.ok ||
    jwtRolDeploy.rows[0]?.rol !== 'empleador'
  ) {
    throw new Error('Fallo verificando DEPLOY_SUPABASE_CLOUD.sql en PGlite.');
  }

  console.log(`✅ RLS & Schema PGlite: ${total} pruebas de permisos y reglas de negocio pasaron (0 fallas).`);
  console.log(
    `✅ Vistas y RPC 003 verificadas: v_litros_mensuales=${litrosView.rows.length}, v_ficha_360_camion=${camion360.rows.length}, v_ficha_360_tambo=${tambo360.rows.length}, cuentas=${cuentas.rows.length}.`,
  );
  console.log(
    `✅ Bundle cloud DEPLOY_SUPABASE_CLOUD.sql simulado con éxito: cuentas=${cuentasDeploy.rows.length}, auth.users=${authUsersDeploy.rows[0].cnt}, camiones=${camDeploy.rows[0].cnt}, cubiertas=${cubDeploy.rows[0].cnt}, jwt.claims.rol=${jwtRolDeploy.rows[0].rol}.`,
  );

  await dbDeploy.close();
  await db.close();
}

main().catch((err) => {
  console.error('❌ Error en suite database/test:', err);
  process.exit(1);
});
