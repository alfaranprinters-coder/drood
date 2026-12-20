/* eslint-disable @typescript-eslint/no-require-imports */
// Pure Node.js generator for crisp dark-green PWA icons (zero external dependencies)
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderIcon(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const pad = maskable ? 0 : Math.round(size * 0.04);
  const cornerR = maskable ? 0 : size * 0.2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Rounded rect mask for standard icon
      let inside = true;
      if (!maskable) {
        const dx = Math.max(pad + cornerR - x, 0, x - (size - pad - cornerR - 1));
        const dy = Math.max(pad + cornerR - y, 0, y - (size - pad - cornerR - 1));
        if (dx * dx + dy * dy > cornerR * cornerR) inside = false;
      }

      if (!inside) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
        continue;
      }

      // Elegant deep emerald green background (#0F5132 -> slight top-to-bottom depth)
      const grad = y / size;
      let r = Math.round(15 - grad * 4);
      let g = Math.round(81 - grad * 16);
      let b = Math.round(50 - grad * 10);

      // Subtle geometric double-ring & crescent-dot emblem in crisp white
      const dist = Math.hypot(x - cx, y - cy);
      const outerRingR = size * (maskable ? 0.31 : 0.36);
      const ringThickness = size * 0.022;

      const innerRingR = size * (maskable ? 0.22 : 0.26);
      const innerThickness = size * 0.012;

      // 8-point subtle Islamic star border dots (8 evenly spaced beads echoing a tasbih)
      let onBead = false;
      for (let k = 0; k < 12; k++) {
        const angle = (k * Math.PI * 2) / 12;
        const bx = cx + Math.cos(angle) * outerRingR;
        const by = cy + Math.sin(angle) * outerRingR;
        if (Math.hypot(x - bx, y - by) <= size * 0.026) {
          onBead = true;
          break;
        }
      }

      // Crisp white crescent moon inside the ring
      const moonOuterDist = Math.hypot(x - (cx + size * 0.01), y - cy);
      const moonInnerDist = Math.hypot(x - (cx - size * 0.045), y - (cy - size * 0.025));
      const onCrescent =
        moonOuterDist <= size * (maskable ? 0.14 : 0.165) &&
        moonInnerDist >= size * (maskable ? 0.115 : 0.135);

      // Subtle inner dot star
      const starDist = Math.hypot(x - (cx - size * 0.055), y - (cy - size * 0.03));
      const onStar = starDist <= size * 0.022;

      if (onBead || onCrescent || onStar) {
        r = 255;
        g = 255;
        b = 255;
      } else if (Math.abs(dist - outerRingR) < ringThickness * 0.35) {
        r = 180;
        g = 225;
        b = 200;
      } else if (Math.abs(dist - innerRingR) < innerThickness * 0.45) {
        r = 45;
        g = 128;
        b = 88;
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }

  return encodePng(size, size, buf);
}

const outDir = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "icon-192.png"), renderIcon(192, false));
fs.writeFileSync(path.join(outDir, "icon-512.png"), renderIcon(512, false));
fs.writeFileSync(path.join(outDir, "icon-maskable-512.png"), renderIcon(512, true));
console.log("Generated PWA icons in", outDir);
