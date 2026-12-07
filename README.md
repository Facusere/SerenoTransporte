# Transporte Sereno

Sistema de gestión para el transporte de leche de la familia Sereno: viajes, litros, precios, sueldos, adelantos, francos/vacaciones, gastos por camión y reportes contables.

> Repositorio **privado**. Contiene datos y procesos internos de la familia. No subir datos reales de empleados, sueldos ni fotos de comprobantes sin revisar.

## Estado del proyecto

**Fase actual: aplicación completa, conectada a Supabase Cloud y lista para piloto en paralelo.** Hay lógica de negocio probada (`core/`), esquema PostgreSQL/RLS y migraciones en producción (`database/` + Supabase Cloud), y PWA web/móvil implementada con cumplimiento legal y respaldos Excel (`app/`).

1. [x] Armar estructura de documentación
2. [x] Completar supuestos propios (`docs/01-supuestos.md`)
3. [x] Entrevistar a papá (`docs/09-preguntas/papa.md`)
4. [x] Entrevistar a mamá (`docs/09-preguntas/mama.md`)
5. [ ] Fotografiar y analizar el cuaderno histórico (`docs/03-proceso-actual.md`) — opcional para importación histórica
6. [x] Actualizar supuestos y requisitos con todas las respuestas (rondas 1 a 3) y cálculo de sueldos (`docs/14-calculo-de-sueldos.md`)
7. [x] Tecnologías confirmadas en ADR (`docs/10-decisiones/`)
7b. [x] `core/`: sueldos, margen mensual 0,2 %, validaciones legales LCT/Vial, semáforo de vencimientos, adelantos (46 pruebas)
7c. [x] `database/`: esquema PostgreSQL/Supabase, migraciones `003`/`004` (PIN servidor, Storage privado, conformidad vial) y pruebas RLS (74 pruebas en PGlite)
8. [x] `app/`: PWA instalable (Android/iOS) + web Contaduría, sincronización Supabase Cloud + Realtime, modo offline (`sw.js` + IndexedDB), 22+2 cubiertas, constancias legales A4, selector S40 y Excel Estudio Contable (25 pruebas)

## Puesta en Producción HTTPS (Vercel / Firebase) e Instalación en Celulares

### 1. Publicar frontend HTTPS (Vercel — recomendado, gratis)
1. Subir el repositorio privado a GitHub/GitLab y conectarlo desde [Vercel](https://vercel.com/) (`app/vercel.json` ya está configurado).
2. En **Project Settings -> Build & Deployment**:
   - **Root Directory:** `app`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. En **Environment Variables**, definir:
   - `VITE_SUPABASE_URL` (copiar de `app/.env.example` / `.env.local`)
   - `VITE_SUPABASE_ANON_KEY` (clave `anon`/`publishable` del proyecto `ofziomuduyupnsrvnyav`)
4. Desplegar y verificar con `npm --prefix app run verify:cloud` que la base y los 5 perfiles responden en la nube. *(Alternativa: `firebase deploy --only hosting` usando `firebase.json` tras ejecutar `npm --prefix app run build`).*

### 2. Instalar la App (PWA) en celulares y PC
- **Choferes con Android (Chrome):** abrir el enlace HTTPS -> menú `⋮` -> **Instalar aplicación** / **Agregar a la pantalla principal**. Queda como app de pantalla completa con guardado offline.
- **Choferes con iPhone (Safari):** abrir el enlace HTTPS -> botón **Compartir** -> **Agregar a inicio**.
- **Contaduría (Mamá) / Dirección (Papá) en PC o tablet:** abrir el mismo enlace HTTPS en Chrome/Edge (puede fijarse en marcadores o instalarse como app de escritorio).

### 3. Protocolo antes de abandonar el papel
1. Ejecutar **2 o 3 partes ficticios** de práctica con los choferes (verificando fotos offline y cambio de PIN inicial).
2. Entrar como Empleador -> *Maestros y Vencimientos -> Puesta en Marcha*, revisar que el **Semáforo de Preparación Pre-Piloto** esté en verde y ejecutar `LIMPIAR PRUEBAS` para vaciar los movimientos de ejemplo conservando los maestros.
3. Operar el **primer mes completo en paralelo** cotejando Holistor (`Neto Teórico`) y liquidaciones de Manfrey/Molfino (`Criterio S40: total vs exceso`) antes de cerrar.

## Índice de documentación

| Doc | Contenido |
|---|---|
| [01 Supuestos](docs/01-supuestos.md) | Lo que creemos hoy; se marca confirmado/descartado |
| [02 Actores y roles](docs/02-actores-y-roles.md) | Quién usa el sistema y qué ve |
| [03 Proceso actual](docs/03-proceso-actual.md) | Cómo funciona el cuaderno hoy |
| [04 Glosario](docs/04-glosario.md) | Vocabulario común |
| [05 Requisitos funcionales](docs/05-requisitos-funcionales.md) | Qué debe hacer el sistema |
| [06 Requisitos no funcionales](docs/06-requisitos-no-funcionales.md) | Conectividad, seguridad, dispositivos, backups, etc. |
| [07 Reportes](docs/07-reportes.md) | Vistas y exportaciones para papá y mamá |
| [08 Modelo de datos](docs/08-modelo-de-datos.md) | Modelo conceptual e historial de ajustes |
| [09 Preguntas y respuestas](docs/09-preguntas/) | Entrevistas (papá, mamá) y seguimiento |
| [10 Decisiones](docs/10-decisiones/) | Registro de decisiones técnicas (ADR 001–007) |
| [11 Roadmap MVP](docs/11-roadmap-mvp.md) | Etapas de desarrollo |
| [12 Hallazgos y análisis](docs/12-hallazgos-y-analisis.md) | Conclusiones de las 3 rondas, reglas de negocio y supuestos vigentes (D1–D14) |
| [13 Vista del Empleado](docs/13-vista-empleado.md) | Especificación de la carga por choferes, flujos, validaciones y adopción |
| [14 Cálculo de sueldos](docs/14-calculo-de-sueldos.md) | Fórmulas verificadas de corta y larga distancia, escala mensual y pago real |
| [15 Sistema de trabajo IA](docs/15-sistema-de-trabajo-ia.md) | Reglas de orquestación, niveles N0–N3, skills, conexiones y costos |

## Cómo trabajar con esta documentación

- Cada doc tiene una sección **Estado** o **Pendiente** al final. Actualizarla al cambiar algo.
- Las respuestas de las entrevistas van en `09-preguntas/` y `12-hallazgos-y-analisis.md`; después se reflejan en supuestos y requisitos.
- Los supuestos nunca se borran: se marcan como ✅ Confirmado, ❌ Descartado o ✏️ Corregido, con fecha.
- Las fotos del cuaderno van en `assets/cuaderno/` (no se versionan en Git por contener datos sensibles; ver `.gitignore`).

## Código
| Carpeta | Contenido | Cómo probarlo |
|---|---|---|
| [`core/`](core/) | Lógica de negocio en TypeScript, sin dependencias de runtime (sueldos, margen, adelantos, vencimientos/cubiertas y motores M1–M5, M8–M10) | `npm --prefix core run typecheck` y `npm --prefix core test` (Node 22+) |
| [`database/`](database/) | Esquema PostgreSQL/Supabase, datos semilla y pruebas de permisos RLS | `npm --prefix database test` (PGlite local) o `DATABASE_URL=... bash database/test/run.sh` |
| [`app/`](app/) | Aplicación web PWA (React 19 + TypeScript + Vite + Tailwind v4) con las 3 vistas, diseño *Agro-Logistics Rugged Industrial*, cola offline, 22+2 cubiertas y respaldos Excel | `npm --prefix app test -- --run` y `npm --prefix app run build` |
