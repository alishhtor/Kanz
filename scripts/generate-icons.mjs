import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// مولد أيقونات PNG نظيفة لتطبيق كنز (أخضر زمردي + جوهرة ذهبية) بدون أي تبعيات خارجية
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateKanzPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const t = (x + y) / (size * 2);

      // خلفية متدرجة من الأخضر الزمردي الغني إلى الأخضر الداكن
      let r = Math.round(5 + (6 - 5) * t);
      let g = Math.round(150 + (78 - 150) * t);
      let b = Math.round(105 + (59 - 105) * t);
      let a = 255;

      // بطاقة محفظة شفافة في الوسط
      const inWallet =
        x >= size * 0.16 &&
        x <= size * 0.84 &&
        y >= size * 0.27 &&
        y <= size * 0.77;
      if (inWallet) {
        r = Math.min(255, r + 24);
        g = Math.min(255, g + 26);
        b = Math.min(255, b + 22);
      }

      // رمز الجوهرة الذهبية (كنز) في المنتصف
      const dx = Math.abs(x - half);
      const dy = Math.abs(y - half * 1.04);
      const diamondRadius = size * 0.16;
      const innerDot = Math.hypot(x - half, y - half * 1.04);

      if (dx + dy <= diamondRadius) {
        const gt = dy / diamondRadius;
        r = Math.round(252 - 35 * gt);
        g = Math.round(211 - 92 * gt);
        b = Math.round(77 - 71 * gt);
      }
      if (innerDot <= size * 0.045) {
        r = 6;
        g = 78;
        b = 59;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "icon-192.png"), generateKanzPng(192));
fs.writeFileSync(path.join(outDir, "icon-512.png"), generateKanzPng(512));
fs.writeFileSync(path.join(outDir, "apple-touch-icon.png"), generateKanzPng(180));
console.log("Generated Kanz PWA PNG icons successfully.");
