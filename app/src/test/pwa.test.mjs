import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

describe('PWA Assets — Manifest e Íconos Instalables', () => {
  it('21. Manifest PWA e íconos PNG válidos (192x192, 512x512, maskable y apple-touch-icon) existen en public/', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);

    const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    for (const file of [
      'icon-192.png',
      'icon-512.png',
      'icon-maskable-512.png',
      'apple-touch-icon.png',
    ]) {
      const iconBuf = fs.readFileSync(path.resolve(process.cwd(), 'public/icons', file));
      expect(iconBuf.subarray(0, 8).equals(pngHeader)).toBe(true);
    }
  });
});
