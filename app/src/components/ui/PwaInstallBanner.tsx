import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'sereno_pwa_dismissed';

function detectarStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = typeof window.matchMedia === 'function'
    ? window.matchMedia('(display-mode: standalone)').matches
    : false;
  const iosStandalone = Boolean((navigator as { standalone?: boolean }).standalone);
  return mq || iosStandalone;
}

function detectarIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/**
 * Aviso discreto para instalar Transporte Sereno como App en celulares Android / iPhone.
 * En navegador de escritorio normal (sin prompt instalable ni iOS) permanece oculto.
 */
export const PwaInstallBanner: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [instalada, setInstalada] = useState<boolean>(detectarStandalone);
  const [descartada, setDescartada] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [esIos] = useState<boolean>(detectarIos);

  useEffect(() => {
    const onBeforeInstall = (ev: Event) => {
      ev.preventDefault();
      setDeferredPrompt(ev as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstalada(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (instalada || descartada) return null;

  const descartar = () => {
    setDescartada(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignorar errores de almacenamiento en modo privado
    }
  };

  const instalarAndroid = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    try {
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalada(true);
      }
    } catch {
      // ignorar si el entorno no resuelve userChoice
    }
    setDeferredPrompt(null);
  };

  if (deferredPrompt) {
    return (
      <div
        role="region"
        aria-label="Instalar aplicación móvil"
        className="card-classic tone-brand px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs no-print"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Smartphone className="w-4 h-4 shrink-0" />
          <span className="font-medium">
            Usá Transporte Sereno como app en tu celular sin ocupar memoria extra.
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void instalarAndroid()}
            className="btn-classic btn-primary min-h-0 py-1.5 px-3 text-xs"
          >
            <Download className="w-3.5 h-3.5" /> Instalar App en este dispositivo
          </button>
          <button
            type="button"
            onClick={descartar}
            className="btn-classic btn-secondary min-h-0 py-1.5 px-2.5 text-xs"
          >
            Ahora no
          </button>
        </div>
      </div>
    );
  }

  if (esIos) {
    return (
      <div
        role="region"
        aria-label="Instalar aplicación en iPhone"
        className="card-classic tone-brand px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs no-print"
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Share className="w-4 h-4 shrink-0" />
          Instalar en iPhone: tocá <strong>Compartir</strong> y luego{' '}
          <strong>&apos;Agregar a Inicio&apos;</strong>.
        </span>
        <button
          type="button"
          onClick={descartar}
          aria-label="Cerrar guía de instalación"
          className="btn-classic btn-secondary min-h-0 py-1 px-2 text-xs shrink-0"
        >
          <X className="w-3.5 h-3.5" /> Cerrar
        </button>
      </div>
    );
  }

  return null;
};
