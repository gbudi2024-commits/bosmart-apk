import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const publicDir = path.join(process.cwd(), 'public');
fs.mkdirSync(publicDir, { recursive: true });

// 1. Write crisp SVG brand icon
const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#312e81"/>
      <stop offset="50%" stop-color="#4f46e5"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="28" y="28" width="456" height="456" rx="90" stroke="#ffffff" stroke-opacity="0.22" stroke-width="6"/>
  <path d="M128 164C128 144.118 144.118 128 164 128H244V372H164C144.118 372 128 355.882 128 336V164Z" fill="#ffffff"/>
  <path d="M268 128H348C367.882 128 384 144.118 384 164V336C384 355.882 367.882 372 348 372H268V128Z" fill="#d1fae5"/>
  <rect x="242" y="120" width="28" height="260" rx="14" fill="#fbbf24"/>
  <path d="M162 200H214M162 246H214M162 292H200" stroke="#4f46e5" stroke-width="18" stroke-linecap="round"/>
  <path d="M298 200H350M298 246H350M298 292H336" stroke="#047857" stroke-width="18" stroke-linecap="round"/>
</svg>
`;
fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgIcon, 'utf8');

// 2. Pure Node PNG encoder (RGBA)
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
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
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(x, y, rx, ry, rw, rh, rad) {
  if (x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false;
  const cx = x < rx + rad ? rx + rad : x > rx + rw - rad ? rx + rw - rad : x;
  const cy = y < ry + rad ? ry + rad : y > ry + rh - rad ? ry + rh - rad : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= rad * rad;
}

function renderIconPng(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const pad = maskable ? 0.16 : 0; // 16% safe-zone margin for maskable icon
  const contentScale = (1 - pad * 2) * scale;
  const offset = size * pad;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const t = (x + y) / (2 * size);
      // Smooth gradient #312e81 -> #4f46e5 -> #059669
      let r, g, b, a = 255;
      if (t < 0.5) {
        const k = t * 2;
        r = Math.round(49 + (79 - 49) * k);
        g = Math.round(46 + (70 - 46) * k);
        b = Math.round(129 + (229 - 129) * k);
      } else {
        const k = (t - 0.5) * 2;
        r = Math.round(79 + (5 - 79) * k);
        g = Math.round(70 + (150 - 70) * k);
        b = Math.round(229 + (105 - 229) * k);
      }

      if (!maskable && !inRoundedRect(x, y, 0, 0, size, size, size * 0.22)) {
        a = 0;
      } else {
        // Map pixel back to 512x512 canonical canvas
        const vx = (x - offset) / contentScale;
        const vy = (y - offset) / contentScale;

        // Left book page
        if (inRoundedRect(vx, vy, 128, 132, 116, 248, 26)) {
          r = 255; g = 255; b = 255;
          // Blue lines on left page
          if (
            inRoundedRect(vx, vy, 158, 192, 58, 18, 9) ||
            inRoundedRect(vx, vy, 158, 240, 58, 18, 9) ||
            inRoundedRect(vx, vy, 158, 288, 44, 18, 9)
          ) {
            r = 79; g = 70; b = 229;
          }
        }
        // Right book page
        else if (inRoundedRect(vx, vy, 268, 132, 116, 248, 26)) {
          r = 209; g = 250; b = 229;
          if (
            inRoundedRect(vx, vy, 296, 192, 58, 18, 9) ||
            inRoundedRect(vx, vy, 296, 240, 58, 18, 9) ||
            inRoundedRect(vx, vy, 296, 288, 44, 18, 9)
          ) {
            r = 4; g = 120; b = 87;
          }
        }
        // Gold bookmark / spine
        if (inRoundedRect(vx, vy, 242, 120, 28, 268, 14)) {
          r = 251; g = 191; b = 36;
        }
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = a;
    }
  }
  return encodePng(size, size, buf);
}

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), renderIconPng(192, false));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), renderIconPng(512, false));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), renderIconPng(512, true));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), renderIconPng(180, false));
console.log('Generated PWA icons in public/: icon.svg, pwa-192x192.png, pwa-512x512.png, pwa-maskable-512x512.png, apple-touch-icon.png');
