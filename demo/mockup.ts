// Макеты для пробных ковров: простые узоры, которые рисует этот код. Картинка в формате PNG.
import { crc32, deflateSync } from "node:zlib";
import { type Pattern, type RugData, YARNS, type YarnKey } from "./data";

const PX_PER_CM = 5;
const GAP_CM = 4;
type Rgb = [number, number, number];
const CLOTH: Rgb = [232, 226, 212];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const wave = (x: number, turns: number) => Math.sin(x * Math.PI * 2 * turns);

/** Номер цвета в точке ковра. x и y от 0 до 1, n: сколько цветов. */
const PATTERNS: Record<Pattern, (x: number, y: number, n: number) => number> = {
  hills: (x, y, n) => Math.floor(Math.max(0, Math.min(0.999, y + wave(x + y, 1) * 0.08)) * n),
  waves: (x, y, n) => Math.floor((y + wave(x, 2) * 0.04) * 8 + n) % n,
  stripes: (_, y, n) => Math.floor(y * 9) % n,
  checks: (x, y, n) => (Math.floor(x * 6) + Math.floor(y * 6)) % n,
  rings: (x, y, n) => Math.floor(Math.hypot(x - 0.5, y - 0.5) * 11) % n,
  dots: (x, y, n) => {
    const col = Math.floor(x * 4),
      row = Math.floor(y * 4);
    if (Math.hypot(x * 4 - col - 0.5, y * 4 - row - 0.5) > 0.3) return 0;
    return 1 + ((col + row) % (n - 1));
  },
  sun: (x, y, n) => {
    const far = Math.hypot(x - 0.5, y - 0.5);
    if (far < 0.22) return 0;
    return far < 0.42 && wave(Math.atan2(y - 0.5, x - 0.5) / (Math.PI * 2), 12) > 0 ? 0 : 1 % n;
  },
  slice: (x, y, n) => {
    const far = Math.hypot(x - 0.5, y - 0.5),
      spoke = Math.abs(Math.sin(Math.atan2(y - 0.5, x - 0.5) * 4));
    return far > 0.4 && far < 0.44 ? 1 % n : far < 0.4 && spoke * far < 0.03 ? 1 % n : 0;
  },
};

/** Полотно с коврами в ряд. */
export function drawMockup(work: { w: number; l: number }, rugs: RugData[]): ArrayBuffer {
  const width = work.w * PX_PER_CM,
    height = work.l * PX_PER_CM;
  const row = 1 + width * 3,
    pixels = Buffer.alloc(row * height);
  const paint = (x: number, y: number, [r, g, b]: Rgb) => {
    const at = y * row + 1 + x * 3;
    pixels[at] = r;
    pixels[at + 1] = g;
    pixels[at + 2] = b;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) paint(x, y, CLOTH);

  const total = rugs.reduce((sum, r) => sum + r.w, 0) + GAP_CM * (rugs.length - 1);
  let left = (work.w - total) / 2;
  for (const r of rugs) {
    const colors = (Object.keys(r.yarn) as YarnKey[]).map((k) => rgb(YARNS[k].hex));
    const x0 = Math.round(left * PX_PER_CM),
      y0 = Math.round(((work.l - r.l) / 2) * PX_PER_CM);
    for (let y = 0; y < r.l * PX_PER_CM; y++)
      for (let x = 0; x < r.w * PX_PER_CM; x++) {
        const u = x / (r.w * PX_PER_CM),
          v = y / (r.l * PX_PER_CM);
        if (r.round && Math.hypot(u - 0.5, v - 0.5) > 0.5) continue;
        if (x0 + x < 0 || x0 + x >= width) continue;
        paint(x0 + x, y0 + y, colors[PATTERNS[r.pattern](u, v, colors.length)]);
      }
    left += r.w + GAP_CM;
  }
  return png(width, height, pixels);
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]),
    size = Buffer.alloc(4),
    crc = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, crc]);
}

function png(width: number, height: number, pixels: Buffer): ArrayBuffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8); // 8 бит на цвет, RGB
  const file = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(pixels, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return new Uint8Array(file).buffer;
}
