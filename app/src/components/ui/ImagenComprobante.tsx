import React, { useEffect, useState } from 'react';
import { IDB_FOTO_PREFIX, obtenerFotoDeIndexedDb } from '../../services/indexedDbFotoService';

interface ImagenComprobanteProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
}

/**
 * Resuelve automáticamente referencias `idb://fotos/<id>` en IndexedDB antes de renderizar `<img>`.
 */
export const ImagenComprobante: React.FC<ImagenComprobanteProps> = ({ src, alt, ...rest }) => {
  const [resuelta, setResuelta] = useState<string | undefined>(() =>
    src && !src.startsWith(IDB_FOTO_PREFIX) ? src : undefined,
  );

  useEffect(() => {
    let cancelado = false;
    if (!src) {
      setResuelta(undefined);
      return;
    }
    if (!src.startsWith(IDB_FOTO_PREFIX)) {
      setResuelta(src);
      return;
    }
    void obtenerFotoDeIndexedDb(src).then((dataUrl) => {
      if (!cancelado) setResuelta(dataUrl);
    });
    return () => {
      cancelado = true;
    };
  }, [src]);

  if (!resuelta) return null;
  return <img src={resuelta} alt={alt} {...rest} />;
};
