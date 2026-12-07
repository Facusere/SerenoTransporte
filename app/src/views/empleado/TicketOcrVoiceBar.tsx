import React, { useState } from 'react';
import { Mic, ScanText } from 'lucide-react';
import { extraerDatosTicketTexto, type DatosExtraidosTicket } from '@sereno/core';

interface TicketOcrVoiceBarProps {
  onDatosDetectados: (datos: DatosExtraidosTicket, textoOriginal: string) => void;
  contexto?: 'tambo' | 'combustible';
}

/**
 * Asistente de dictado por voz y lectura rápida de texto de comprobantes en cabina.
 */
export const TicketOcrVoiceBar: React.FC<TicketOcrVoiceBarProps> = ({
  onDatosDetectados,
  contexto = 'tambo',
}) => {
  const [textoEntrada, setTextoEntrada] = useState('');
  const [escuchando, setEscuchando] = useState(false);
  const [resumenDetectado, setResumenDetectado] = useState<string | null>(null);

  const procesarTexto = (texto: string) => {
    const datos = extraerDatosTicketTexto(texto);
    onDatosDetectados(datos, texto);
    const partes: string[] = [];
    if (datos.litros !== undefined) partes.push(`${datos.litros} L`);
    if (datos.temperaturaC !== undefined) partes.push(`${datos.temperaturaC} °C`);
    if (datos.numeroRemito) partes.push(`Remito ${datos.numeroRemito}`);
    if (datos.odometroKm !== undefined) partes.push(`Odómetro ${datos.odometroKm} km`);
    if (datos.estacion) partes.push(datos.estacion);
    setResumenDetectado(
      partes.length > 0
        ? `Detectado: ${partes.join(' · ')}`
        : 'No se detectaron valores numéricos claros; verificá el texto ingresado.',
    );
  };

  const iniciarDictadoVoz = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };

    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      const ejemplo =
        contexto === 'combustible'
          ? '210 litros YPF odometro 214620'
          : 'carga 3480 litros temperatura 3.7 grados remito 0001-00001003';
      setTextoEntrada(ejemplo);
      procesarTexto(ejemplo);
      return;
    }

    const rec = new Recognition();
    rec.lang = 'es-AR';
    rec.interimResults = false;
    setEscuchando(true);
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript ?? '';
      setTextoEntrada(transcript);
      procesarTexto(transcript);
    };
    rec.onerror = () => setEscuchando(false);
    rec.onend = () => setEscuchando(false);
    rec.start();
  };

  return (
    <div className="subcard-classic p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-secondary-classic inline-flex items-center gap-1.5">
          <ScanText className="w-4 h-4 text-[var(--brand-primary)]" /> Carga asistida por voz o texto
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={iniciarDictadoVoz}
            className="btn-classic btn-secondary min-h-0 py-1.5 px-3 text-xs"
          >
            <Mic className="w-3.5 h-3.5" /> {escuchando ? 'Escuchando...' : 'Dictar por voz'}
          </button>
          <button
            type="button"
            onClick={() => procesarTexto(textoEntrada)}
            disabled={!textoEntrada.trim()}
            className="btn-classic btn-primary min-h-0 py-1.5 px-3 text-xs"
          >
            Extraer datos
          </button>
        </div>
      </div>

      <input
        type="text"
        aria-label="Texto de ticket o dictado de voz"
        value={textoEntrada}
        onChange={(e) => setTextoEntrada(e.target.value)}
        placeholder={
          contexto === 'combustible'
            ? 'Dictá o pegá datos del surtidor: ej. "215 litros YPF odometro 214700"'
            : 'Dictá o pegá datos del ticket: ej. "3450 litros 3.8°C remito 0001-00001005"'
        }
        className="input-classic w-full text-sm font-mono-tabular"
      />

      {resumenDetectado && (
        <div className="tone-success rounded px-2.5 py-1.5 text-xs font-mono-tabular font-medium">
          {resumenDetectado}
        </div>
      )}
    </div>
  );
};
