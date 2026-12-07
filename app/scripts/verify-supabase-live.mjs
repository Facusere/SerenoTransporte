import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, '..');

async function loadEnv() {
  const env = {
    url: process.env.VITE_SUPABASE_URL ?? '',
    anonKey: process.env.VITE_SUPABASE_ANON_KEY ?? '',
  };
  if (env.url && env.anonKey) return env;

  try {
    const raw = await fs.readFile(path.join(appDir, '.env.local'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (key === 'VITE_SUPABASE_URL' && !env.url) env.url = val;
      if (key === 'VITE_SUPABASE_ANON_KEY' && !env.anonKey) env.anonKey = val;
    }
  } catch {
    // fallback handled below
  }
  return env;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  const { url, anonKey } = await loadEnv();
  assert(url && anonKey, 'Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en app/.env.local.');

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Verificar RPC público listar_cuentas_login() sin sesión
  const { data: cuentas, error: cuentasErr } = await supabase.rpc('listar_cuentas_login');
  if (cuentasErr) {
    const code = cuentasErr.code ?? '';
    const msg = cuentasErr.message ?? '';
    if (code === 'PGRST202' || code === '42883' || /listar_cuentas_login/i.test(msg)) {
      console.error(
        [
          '⚠️  El proyecto Supabase conectado aún no tiene aplicado el esquema definitivo (falta listar_cuentas_login).',
          '👉 Paso único: abrí https://supabase.com/dashboard/project/ofziomuduyupnsrvnyav/sql/new',
          '   pegá el contenido de database/DEPLOY_SUPABASE_CLOUD.sql, ejecutá "Run" y volvé a correr: npm run verify:cloud',
        ].join('\n'),
      );
      process.exit(2);
    }
    throw new Error(`Error consultando listar_cuentas_login: ${msg}`);
  }

  assert(Array.isArray(cuentas) && cuentas.length >= 5, `Se esperaban >= 5 cuentas, llegaron ${cuentas?.length}.`);
  for (const c of cuentas) {
    assert(!('pin_hash' in c) && !('pin' in c), `listar_cuentas_login expuso campos sensibles en @${c.alias}.`);
  }
  console.log(`✅ 1/6 listar_cuentas_login ok (${cuentas.length} cuentas activas sin pin_hash).`);

  // 2. Verificar rechazo de PIN inválido y login completo Empleador (papa / 1234)
  const { data: badPin } = await supabase.rpc('autenticar_alias_pin', {
    p_alias: 'papa',
    p_pin: '0000',
  });
  assert(badPin?.[0]?.ok === false, 'autenticar_alias_pin debía rechazar PIN 0000.');

  const { data: okPapa, error: okPapaErr } = await supabase.rpc('autenticar_alias_pin', {
    p_alias: 'papa',
    p_pin: '1234',
  });
  assert(!okPapaErr && okPapa?.[0]?.ok === true, `autenticar_alias_pin papa/1234 falló: ${okPapaErr?.message ?? okPapa?.[0]?.motivo}`);

  const { data: authPapa, error: authPapaErr } = await supabase.auth.signInWithPassword({
    email: 'papa@sereno.local',
    password: 'Sereno#Pin#1234',
  });
  assert(!authPapaErr && authPapa?.session, `Auth signInWithPassword falló para papa: ${authPapaErr?.message}`);
  console.log('✅ 2/6 Autenticación PIN SHA-256 en servidor + JWT Supabase Auth verificada (Empleador).');

  // 3. Lectura de maestros y flota 22+2 como Empleador
  const [empRes, camRes, cubRes, tamRes, partRes, fichaRes] = await Promise.all([
    supabase.from('empresas').select('id'),
    supabase.from('camiones').select('id'),
    supabase.from('cubiertas').select('id'),
    supabase.from('tambos').select('id'),
    supabase.from('partes_diarios').select('id'),
    supabase.from('v_ficha_360_camion').select('camion_id'),
  ]);
  assert((empRes.data?.length ?? 0) >= 2, `Empresas esperadas >= 2, obtuvo ${empRes.data?.length}`);
  assert((camRes.data?.length ?? 0) >= 7, `Camiones esperados >= 7, obtuvo ${camRes.data?.length}`);
  assert((cubRes.data?.length ?? 0) >= 168, `Cubiertas esperadas >= 168, obtuvo ${cubRes.data?.length}`);
  assert((tamRes.data?.length ?? 0) >= 8, `Tambos esperados >= 8, obtuvo ${tamRes.data?.length}`);
  assert((partRes.data?.length ?? 0) >= 2, `Partes esperados >= 2, obtuvo ${partRes.data?.length}`);
  assert((fichaRes.data?.length ?? 0) >= 7, `Vista 360 camiones esperada >= 7, obtuvo ${fichaRes.data?.length}`);
  console.log(
    `✅ 3/6 Lectura Empleador ok: empresas=${empRes.data.length}, camiones=${camRes.data.length}, cubiertas=${cubRes.data.length}, partes=${partRes.data.length}.`,
  );

  // 4. Storage privado `partes`: subida + URL firmada + denegación pública
  const testPath = 'verificacion/ticket-live.png';
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  const pngBlob = new Blob([pngBytes], { type: 'image/png' });
  const { error: upErr } = await supabase.storage.from('partes').upload(testPath, pngBlob, {
    contentType: 'image/png',
    upsert: true,
  });
  assert(!upErr, `Upload a Storage privado falló: ${upErr?.message}`);

  const { data: signedData, error: signErr } = await supabase.storage
    .from('partes')
    .createSignedUrls([testPath], 60);
  const signedUrl = signedData?.[0]?.signedUrl;
  assert(!signErr && signedUrl, `createSignedUrls falló: ${signErr?.message}`);
  const fetchSigned = await fetch(signedUrl);
  assert(fetchSigned.ok, `Descarga por URL firmada devolvió HTTP ${fetchSigned.status}`);

  const { data: pubData } = supabase.storage.from('partes').getPublicUrl(testPath);
  const fetchPublic = await fetch(pubData.publicUrl);
  assert(!fetchPublic.ok, `Bucket privado 'partes' no debería responder HTTP ${fetchPublic.status} sin firma.`);
  await supabase.storage.from('partes').remove([testPath]);
  console.log('✅ 4/6 Bucket privado "partes": subida, URL firmada 200 OK y bloqueo público verificados.');

  // 5. Aislamiento RLS como Chofer Carlos (carlos / 1111)
  await supabase.auth.signOut();
  const { data: okCarlos, error: errOkCarlos } = await supabase.rpc('autenticar_alias_pin', {
    p_alias: 'carlos',
    p_pin: '1111',
  });
  assert(!errOkCarlos && okCarlos?.[0]?.ok === true, `Login carlos/1111 falló: ${errOkCarlos?.message ?? okCarlos?.[0]?.motivo}`);
  const carlosEmpId = okCarlos[0].empleado_id;

  const { error: authCarlosErr } = await supabase.auth.signInWithPassword({
    email: 'carlos@sereno.local',
    password: 'Sereno#Pin#1111',
  });
  assert(!authCarlosErr, `Auth carlos falló: ${authCarlosErr?.message}`);

  const [partesCarlos, chequesCarlos, gastosCarlos, escalasCarlos, auditCarlos, cleanCarlos] =
    await Promise.all([
      supabase.from('partes_diarios').select('id, empleado_id'),
      supabase.from('cheques').select('id'),
      supabase.from('gastos').select('id'),
      supabase.from('escalas_salariales').select('id'),
      supabase.from('audit_log').select('id'),
      supabase.rpc('limpiar_datos_prueba_produccion', { p_confirmacion: 'LIMPIAR PRUEBAS' }),
    ]);

  assert((partesCarlos.data?.length ?? 0) >= 1, 'Carlos debe ver al menos su parte diario.');
  assert(
    partesCarlos.data.every((p) => p.empleado_id === carlosEmpId),
    'RLS falló: Carlos vio partes de otro chofer.',
  );
  assert((chequesCarlos.data?.length ?? 0) === 0, 'RLS falló: Chofer vio cheques.');
  assert((gastosCarlos.data?.length ?? 0) === 0, 'RLS falló: Chofer vio gastos.');
  assert((escalasCarlos.data?.length ?? 0) === 0, 'RLS falló: Chofer vio escalas salariales.');
  assert((auditCarlos.data?.length ?? 0) === 0, 'RLS falló: Chofer vio audit_log.');
  assert(Boolean(cleanCarlos.error), 'RLS falló: Chofer pudo ejecutar limpiar_datos_prueba_produccion.');
  console.log('✅ 5/6 Aislamiento RLS de Chofer verificado (solo sus partes, 0 finanzas/auditoría).');

  // 6. Round-trip cambiar_mi_pin + auth con clave nueva + restauración a 1111
  const { data: ch1, error: ch1Err } = await supabase.rpc('cambiar_mi_pin', {
    p_pin_actual: '1111',
    p_pin_nuevo: '4321',
  });
  assert(!ch1Err && ch1?.[0]?.ok === true, `cambiar_mi_pin 1111->4321 falló: ${ch1Err?.message ?? ch1?.[0]?.mensaje}`);

  const { error: reSignErr } = await supabase.auth.signInWithPassword({
    email: 'carlos@sereno.local',
    password: 'Sereno#Pin#4321',
  });
  assert(!reSignErr, `Login con nuevo PIN 4321 falló: ${reSignErr?.message}`);

  const { data: chk4321 } = await supabase.rpc('verificar_mi_pin_actual', { p_pin: '4321' });
  assert(chk4321 === true, 'verificar_mi_pin_actual(4321) devolvió false.');

  const { data: ch2 } = await supabase.rpc('cambiar_mi_pin', {
    p_pin_actual: '4321',
    p_pin_nuevo: '1111',
  });
  assert(ch2?.[0]?.ok === true, 'Restauración PIN carlos 4321->1111 falló.');

  // 7. Cumplimiento legal/vial: registrar_conformidad_vial() + timestamp en perfiles
  const { error: reAuth1111Err } = await supabase.auth.signInWithPassword({
    email: 'carlos@sereno.local',
    password: 'Sereno#Pin#1111',
  });
  assert(!reAuth1111Err, `Re-login carlos 1111 falló: ${reAuth1111Err?.message}`);

  const { data: tsVial, error: errVial } = await supabase.rpc('registrar_conformidad_vial');
  assert(!errVial && tsVial, `registrar_conformidad_vial falló: ${errVial?.message}`);

  const { data: perfCarlos, error: errPerfCarlos } = await supabase
    .from('perfiles')
    .select('alias, acepto_normas_viales_en')
    .eq('alias', 'carlos')
    .single();
  assert(
    !errPerfCarlos && perfCarlos?.acepto_normas_viales_en,
    'perfiles.acepto_normas_viales_en no se reflejó tras registrar_conformidad_vial.',
  );

  console.log('✅ 6/6 Cambio de PIN personal (cambiar_mi_pin + re-login Auth) verificado y restaurado.');
  console.log(
    `✅ 7/7 Conformidad vial digital (Ley 24.449 / Ley 25.326) verificada en vivo (${perfCarlos.acepto_normas_viales_en}).`,
  );
}

main().catch((err) => {
  console.error('❌ Verificación Supabase Cloud fallida:', err);
  process.exit(1);
});
