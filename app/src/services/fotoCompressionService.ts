export interface FotoComprimida {
  dataUrl: string;
  bytesEstimados: number;
  ancho: number;
  alto: number;
}

export function generarDataUrlTicketSimulado(
  titulo: string,
  lineas: readonly string[],
): string {
  const filas = lineas
    .map(
      (linea, idx) =>
        `<text x="20" y="${74 + idx * 24}" fill="#0f172a" font-family="monospace" font-size="14" font-weight="600">${linea
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')}</text>`,
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="${100 + lineas.length * 24}" viewBox="0 0 380 ${100 + lineas.length * 24}">
    <rect width="100%" height="100%" fill="#f8fafc" stroke="#94a3b8" stroke-width="2" rx="6"/>
    <rect x="0" y="0" width="100%" height="44" fill="#0f172a"/>
    <text x="20" y="28" fill="#f59e0b" font-family="monospace" font-size="15" font-weight="700">${titulo}</text>
    ${filas}
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Comprime una foto en el navegador antes de subirla (ADR 004 / RF52 / RNF18).
 * Redimensiona lado máximo a 1600 px y calidad 0.75 para mantener ~150-250 KB.
 */
export async function comprimirImagenCliente(
  file: File,
  maxDimension = 1600,
  quality = 0.75,
): Promise<FotoComprimida> {
  const lecturaFallback = () =>
    new Promise<FotoComprimida>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? '');
        resolve({
          dataUrl,
          bytesEstimados: Math.round((dataUrl.length * 3) / 4),
          ancho: 800,
          alto: 600,
        });
      };
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.readAsDataURL(file);
    });

  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    file.type === 'image/svg+xml'
  ) {
    return lecturaFallback();
  }

  try {
    const rawData = await lecturaFallback();
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timer = setTimeout(() => reject(new Error('Timeout decodificando imagen')), 1500);
      el.onload = () => {
        clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Imagen inválida'));
      };
      el.src = rawData.dataUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    const ancho = Math.max(1, Math.round((img.width || 800) * scale));
    const alto = Math.max(1, Math.round((img.height || 600) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawData;

    ctx.drawImage(img, 0, 0, ancho, alto);
    const dataUrl = canvas.toDataURL('image/webp', quality);
    return {
      dataUrl: dataUrl.startsWith('data:image/') ? dataUrl : rawData.dataUrl,
      bytesEstimados: Math.round((dataUrl.length * 3) / 4),
      ancho,
      alto,
    };
  } catch {
    return lecturaFallback();
  }
}
