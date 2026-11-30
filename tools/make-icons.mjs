#!/usr/bin/env node
/* Generates the PNG app icons for Kin without any dependencies. */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'icons');
mkdirSync(outDir, { recursive: true });

const SIZE = 512;
const px = new Uint8Array(SIZE * SIZE * 4);

function set(x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const i = (y * SIZE + x) * 4;
  const alpha = a / 255;
  px[i] = Math.round(px[i] * (1 - alpha) + r * alpha);
  px[i + 1] = Math.round(px[i + 1] * (1 - alpha) + g * alpha);
  px[i + 2] = Math.round(px[i + 2] * (1 - alpha) + b * alpha);
  px[i + 3] = 255;
}

function circle(cx, cy, radius, color) {
  const r2 = radius * radius;
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2) {
        const edge = radius - Math.sqrt(d2);
        const a = edge < 1.2 ? Math.max(0, edge / 1.2) : 1;
        set(x, y, color[0], color[1], color[2], Math.round(255 * a));
      }
    }
  }
}

function line(x1, y1, x2, y2, width, color) {
  const half = width / 2;
  const minX = Math.floor(Math.min(x1, x2) - half), maxX = Math.ceil(Math.max(x1, x2) + half);
  const minY = Math.floor(Math.min(y1, y2) - half), maxY = Math.ceil(Math.max(y1, y2) + half);
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const t = Math.max(0, Math.min(1, (((x + 0.5) - x1) * dx + ((y + 0.5) - y1) * dy) / len2));
      const px1 = x1 + t * dx, py1 = y1 + t * dy;
      const d = Math.hypot(x + 0.5 - px1, y + 0.5 - py1);
      if (d <= half) set(x, y, color[0], color[1], color[2], 255);
    }
  }
}

// background: diagonal teal gradient
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const t = (x / SIZE) * 0.45 + (y / SIZE) * 0.55;
    const r = Math.round(58 + (24 - 58) * t);
    const g = Math.round(133 + (84 - 133) * t);
    const b = Math.round(112 + (72 - 112) * t);
    set(x, y, r, g, b, 255);
  }
}

// subtle corner glow
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const d = Math.hypot(x - 120, y - 90) / 420;
    if (d < 1) {
      const a = Math.round(28 * (1 - d) ** 2);
      set(x, y, 255, 255, 255, a);
    }
  }
}

const white = [255, 253, 247];
// family tree: two parents joined at the top, branching to two children
line(186, 150, 326, 150, 20, white);
line(256, 176, 256, 286, 20, white);
line(256, 286, 172, 352, 20, white);
line(256, 286, 340, 352, 20, white);
circle(186, 150, 54, white);
circle(326, 150, 54, white);
circle(172, 352, 46, white);
circle(340, 352, 46, white);

/* ---------------------------------------------------------------- encoder */

const table = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(rgba, size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size * 4; x++) {
      raw[y * (size * 4 + 1) + 1 + x] = rgba[y * size * 4 + x];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function downscale(src, size, target) {
  const out = new Uint8Array(target * target * 4);
  const ratio = size / target;
  for (let y = 0; y < target; y++) {
    for (let x = 0; x < target; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      const x0 = Math.floor(x * ratio), y0 = Math.floor(y * ratio);
      const x1 = Math.min(size, Math.ceil((x + 1) * ratio)), y1 = Math.min(size, Math.ceil((y + 1) * ratio));
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * size + sx) * 4;
          r += src[i]; g += src[i + 1]; b += src[i + 2]; a += src[i + 3];
          n++;
        }
      }
      const o = (y * target + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
    }
  }
  return out;
}

const files = [
  ['icon-512.png', 512],
  ['icon-192.png', 192],
  ['apple-touch-icon.png', 180],
  ['icon-384.png', 384]
];

for (const [name, size] of files) {
  const data = size === SIZE ? px : downscale(px, SIZE, size);
  writeFileSync(join(outDir, name), encodePNG(data, size));
  console.log('wrote', name, size + 'x' + size);
}

writeFileSync(join(outDir, 'icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#3a8580"/><stop offset="1" stop-color="#184854"/>
  </linearGradient></defs>
  <rect width="512" height="512" rx="112" fill="url(#g)"/>
  <g stroke="#fffdf7" stroke-width="20" stroke-linecap="round">
    <path d="M186 150H326M256 176V286M256 286 172 352M256 286 340 352"/>
  </g>
  <circle cx="186" cy="150" r="54" fill="#fffdf7"/>
  <circle cx="326" cy="150" r="54" fill="#fffdf7"/>
  <circle cx="172" cy="352" r="46" fill="#fffdf7"/>
  <circle cx="340" cy="352" r="46" fill="#fffdf7"/>
</svg>
`);
console.log('wrote icon.svg');
