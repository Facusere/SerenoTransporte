import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public/icons');

// Tabla CRC32 estándar para chunks PNG
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, pixels) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter 0
    pixels.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Mapa binario limpio 5x7 para "T" y "S" corporativo
const GLYPH_T = [
  '11111',
  '00100',
  '00100',
  '00100',
  '00100',
  '00100',
  '00100',
];

const GLYPH_S = [
  '01111',
  '10000',
  '10000',
  '01110',
  '00001',
  '00001',
  '11110',
];

function drawIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const navy = [30, 58, 95, 255]; // #1e3a5f
  const navyBorder = [21, 41, 67, 255]; // #152943
  const white = [255, 255, 255, 255];
  const accent = [147, 197, 253, 255]; // #93c5fd

  const setPx = (x, y, rgba) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    buf[i] = rgba[0];
    buf[i + 1] = rgba[1];
    buf[i + 2] = rgba[2];
    buf[i + 3] = rgba[3];
  };

  // Fondo uniforme azul marino
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      setPx(x, y, navy);
    }
  }

  // Marco interior clásico (respetando zona segura maskable del 20% cuando aplica)
  const pad = Math.round(size * (maskable ? 0.14 : 0.08));
  const stroke = Math.max(2, Math.round(size * 0.025));
  for (let y = pad; y < size - pad; y++) {
    for (let x = pad; x < size - pad; x++) {
      const onBorder =
        x < pad + stroke ||
        x >= size - pad - stroke ||
        y < pad + stroke ||
        y >= size - pad - stroke;
      if (onBorder) {
        setPx(x, y, white);
      } else if (x < pad + stroke * 2 || x >= size - pad - stroke * 2) {
        setPx(x, y, navyBorder);
      }
    }
  }

  // Franja horizontal inferior sutil como emblema de ruta
  const barY0 = Math.round(size * 0.72);
  const barY1 = Math.round(size * 0.75);
  const barX0 = Math.round(size * 0.24);
  const barX1 = Math.round(size * 0.76);
  for (let y = barY0; y < barY1; y++) {
    for (let x = barX0; x < barX1; x++) {
      setPx(x, y, accent);
    }
  }

  // Dibujar monograma geométrico "TS" centrado dentro del área segura
  const scale = maskable ? Math.max(4, Math.floor(size / 26)) : Math.max(5, Math.floor(size / 22));
  const letterW = 5 * scale;
  const letterH = 7 * scale;
  const gap = Math.round(scale * 1.4);
  const totalW = letterW * 2 + gap;
  const startX = Math.floor((size - totalW) / 2);
  const startY = Math.floor(size * 0.5 - letterH * 0.58);

  const drawGlyph = (glyph, gx) => {
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] !== '1') continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            setPx(gx + col * scale + dx, startY + row * scale + dy, white);
          }
        }
      }
    }
  };

  drawGlyph(GLYPH_T, startX);
  drawGlyph(GLYPH_S, startX + letterW + gap);

  return encodeRgbaPng(size, size, buf);
}

fs.mkdirSync(outDir, { recursive: true });

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: false },
];

for (const t of targets) {
  const png = drawIcon(t.size, t.maskable);
  const dest = path.join(outDir, t.file);
  fs.writeFileSync(dest, png);
  console.log(`Generated ${t.file} (${t.size}x${t.size}, ${png.length} bytes)`);
}
