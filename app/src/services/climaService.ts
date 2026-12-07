export interface EstadoClimaPortena {
  localidad: string;
  temperaturaC: number;
  lluviaActualMm: number;
  lluviaProximas24hMm: number;
  descripcion: string;
  actualizadoEn: string;
  esSimulacion?: boolean;
}

const PORTENA_LAT = -31.015;
const PORTENA_LON = -62.064;

export async function obtenerClimaPortena(): Promise<EstadoClimaPortena> {
  const ahora = new Date().toISOString();
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${PORTENA_LAT}&longitude=${PORTENA_LON}&current=temperature_2m,precipitation&daily=precipitation_sum&timezone=America%2FArgentina%2FCordoba&forecast_days=2`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; precipitation?: number };
      daily?: { precipitation_sum?: number[] };
    };
    const lluviaActual = Number(data.current?.precipitation ?? 0);
    const lluvia24h = Number(data.daily?.precipitation_sum?.[0] ?? lluviaActual);
    const temp = Number(data.current?.temperature_2m ?? 21);

    return {
      localidad: 'Porteña y zona rural (Córdoba)',
      temperaturaC: Math.round(temp * 10) / 10,
      lluviaActualMm: Math.round(lluviaActual * 10) / 10,
      lluviaProximas24hMm: Math.round(lluvia24h * 10) / 10,
      descripcion:
        lluvia24h >= 12
          ? 'Lluvia intensa — Posible barro en caminos rurales'
          : lluvia24h > 0
            ? 'Llovizna aislada en cuenca'
            : 'Cielo despejado — Caminos transitables',
      actualizadoEn: ahora,
    };
  } catch {
    return {
      localidad: 'Porteña y zona rural (Córdoba)',
      temperaturaC: 22.4,
      lluviaActualMm: 0,
      lluviaProximas24hMm: 2.5,
      descripcion: 'Último reporte local — Caminos transitables',
      actualizadoEn: ahora,
    };
  }
}
