import { extraerDatosTicketTexto, type DatosExtraidosTicket } from '@sereno/core';

export interface ResultadoOcrImagen {
  textoDetectado: string;
  datos: DatosExtraidosTicket;
  fuente: 'text-detector' | 'svg-meta' | 'nombre-archivo' | 'sin-texto';
}

interface TextDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

function decodificarTextoDeDataUrlSvg(dataUrl: string): string {
  if (!dataUrl.startsWith('data:image/svg+xml')) return '';
  try {
    const coma = dataUrl.indexOf(',');
    if (coma < 0) return '';
    const cabecera = dataUrl.slice(0, coma).toLowerCase();
    const payload = dataUrl.slice(coma + 1);
    const contenido = cabecera.includes(';base64')
      ? decodeURIComponent(escape(atob(payload)))
      : decodeURIComponent(payload);
    return contenido.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}

/**
 * F6: Lectura asistida visual sobre foto de ticket (TextDetector nativo del navegador,
 * metadatos SVG o texto en nombre de archivo) para autocompletar litros, °C, remito y odómetro.
 */
export async function extraerDatosDeImagenTicket(params: {
  file?: File;
  dataUrl?: string;
}): Promise<ResultadoOcrImagen> {
  const { file, dataUrl } = params;

  // 1. Lectura directa si es un comprobante SVG generado o digitalizado con texto
  if (dataUrl) {
    const textoSvg = decodificarTextoDeDataUrlSvg(dataUrl);
    if (textoSvg) {
      const datos = extraerDatosTicketTexto(textoSvg);
      if (Object.keys(datos).length > 0) {
        return { textoDetectado: textoSvg, datos, fuente: 'svg-meta' };
      }
    }
  }

  if (file && (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg'))) {
    try {
      const raw = await file.text();
      const limpio = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const datos = extraerDatosTicketTexto(limpio);
      if (Object.keys(datos).length > 0) {
        return { textoDetectado: limpio, datos, fuente: 'svg-meta' };
      }
    } catch {
      // continuar con siguientes estrategias
    }
  }

  // 2. API nativa Shape Detection TextDetector (Chrome/Android moderno)
  const win = typeof window !== 'undefined' ? (window as unknown as { TextDetector?: new () => TextDetectorLike }) : null;
  if (win?.TextDetector && file && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new win.TextDetector();
      const bloques = await detector.detect(bitmap);
      const texto = bloques.map((b) => b.rawValue ?? '').join('\n').trim();
      if (texto) {
        return {
          textoDetectado: texto,
          datos: extraerDatosTicketTexto(texto),
          fuente: 'text-detector',
        };
      }
    } catch {
      // Fallback limpio si el navegador no soporta el bitmap o TextDetector falla
    }
  }

  // 3. Fallback opcional si el nombre del archivo o el texto del SVG trae pistas (ej. remito_0001_3450L.jpg)
  if (file?.name) {
    const limpio = file.name.replace(/[_-]+/g, ' ');
    const datos = extraerDatosTicketTexto(limpio);
    if (Object.keys(datos).length > 0) {
      return { textoDetectado: limpio, datos, fuente: 'nombre-archivo' };
    }
  }

  return {
    textoDetectado: '',
    datos: {},
    fuente: 'sin-texto',
  };
}
