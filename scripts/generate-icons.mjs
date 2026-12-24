import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// مولّد أيقونات PNG عالية الدقة بـ 2x supersampling مطابقة 100% لشعار «كنز» الموحد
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

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const v0x = cx - ax, v0y = cy - ay;
  const v1x = bx - ax, v1y = by - ay;
  const v2x = px - ax, v2y = py - ay;
  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;
  const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
  const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
  const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
  return u >= 0 && v >= 0 && u + v <= 1;
}

function blend(base, fg, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    base[0] * (1 - a) + fg[0] * a,
    base[1] * (1 - a) + fg[1] * a,
    base[2] * (1 - a) + fg[2] * a,
  ];
}

function sampleKanzPixel(u, v) {
  // u, v in [0, 512]
  const t = Math.max(0, Math.min(1, (u + v) / 1024));
  // Rich diagonal emerald-to-obsidian gradient
  let col;
  if (t < 0.48) {
    const k = t / 0.48;
    col = [16 + (4 - 16) * k, 185 + (120 - 185) * k, 129 + (87 - 129) * k];
  } else {
    const k = (t - 0.48) / 0.52;
    col = [4 + (6 - 4) * k, 120 + (40 - 120) * k, 87 + (37 - 87) * k];
  }

  // Subtle top-right golden ambient glow
  const glowDist = Math.hypot(u - 390, v - 110);
  if (glowDist < 240) {
    col = blend(col, [252, 211, 77], (1 - glowDist / 240) * 0.14);
  }

  // Upper golden handle arch (rounded U-top behind wallet)
  const archOuter = sdRoundedBox(u, v, 256, 152, 127, 63, 49);
  const archInner = sdRoundedBox(u, v, 256, 152, 105, 41, 27);
  if (archOuter <= 0 && archInner >= 0 && v <= 165) {
    col = blend(col, [252, 211, 77], 0.92);
  }

  // Glass wallet body
  const walletD = sdRoundedBox(u, v, 256, 278, 168, 122, 54);
  if (walletD <= 0) {
    const wt = Math.max(0, Math.min(1, (u - 88 + (v - 156)) / 580));
    col = blend(col, [255, 255, 255], 0.22 - 0.14 * wt);
    if (walletD >= -8) {
      col = blend(col, [255, 255, 255], 0.32);
    }
  }

  // Faceted Golden Kanz Gem (Top + Bottom + Inner Highlight)
  const inTopL = pointInTriangle(u, v, 256, 184, 184, 256, 256, 282);
  const inTopR = pointInTriangle(u, v, 256, 184, 328, 256, 256, 282);
  const inBotL = pointInTriangle(u, v, 184, 256, 256, 282, 256, 356);
  const inBotR = pointInTriangle(u, v, 328, 256, 256, 282, 256, 356);
  const inInnerL = pointInTriangle(u, v, 256, 184, 224, 256, 256, 282);
  const inInnerR = pointInTriangle(u, v, 256, 184, 288, 256, 256, 282);

  if (inTopL || inTopR) {
    const gt = (v - 184) / 98;
    col = [254 + (245 - 254) * gt, 240 + (158 - 240) * gt, 138 + (11 - 138) * gt];
    if (inInnerL || inInnerR) {
      col = blend(col, [254, 249, 195], 0.45);
    }
  } else if (inBotL || inBotR) {
    const gb = (v - 256) / 100;
    const baseBot = [245 + (180 - 245) * gb, 158 + (83 - 158) * gb, 11 + (9 - 11) * gb];
    col = inBotR ? blend(baseBot, [120, 53, 15], 0.22) : baseBot;
  }

  // Sleek Side Clasp + Golden Dot
  const claspD = sdRoundedBox(u, v, 390, 278, 46, 34, 34);
  if (claspD <= 0) {
    col = [6, 78, 59];
    if (claspD >= -7) {
      col = blend(col, [167, 243, 208], 0.7);
    }
  }
  const dotD = Math.hypot(u - 376, v - 278);
  if (dotD <= 13) {
    col = [252, 211, 77];
  }

  // Subtle inner frame border
  const frameD = sdRoundedBox(u, v, 256, 256, 246, 246, 114);
  if (frameD <= 0 && frameD >= -6) {
    col = blend(col, [255, 255, 255], 0.18);
  }

  return col;
}

function generateKanzPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const offsets = [0.25, 0.75];

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (const oy of offsets) {
        for (const ox of offsets) {
          const u = ((x + ox) / size) * 512;
          const v = ((y + oy) / size) * 512;
          const c = sampleKanzPixel(u, v);
          r += c[0];
          g += c[1];
          b += c[2];
        }
      }
      const px = rowStart + 1 + x * 4;
      raw[px] = Math.round(r / 4);
      raw[px + 1] = Math.round(g / 4);
      raw[px + 2] = Math.round(b / 4);
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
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
console.log("Generated unified high-res Kanz PWA icons successfully.");
