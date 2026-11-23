// A stand-in rain radar, as RainViewer's: the list of pictures, and tiles in
// its Universal Blue colours, raining wherever `rainAt(lng, lat)` gives a colour.
import { deflateSync } from 'node:zlib';

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function pngRGBA(w, h, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export const RAIN = 0x0077aa;      // 25 dBZ
export const HEAVY = 0xffaa00;     // 40 dBZ
export const STORM = 0xff4400;     // 45 dBZ

export function radarList(now = Date.now()) {
  const t = Math.floor(now / 600000) * 600;
  return { version: '2.0', generated: t + 60, host: 'https://tilecache.rainviewer.com', radar: { past: [{ time: t - 600, path: '/v2/radar/older' }, { time: t, path: '/v2/radar/newest' }] } };
}

export function radarTile(z, x, y, size, rainAt) {
  const n = 2 ** z;
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (py + 0.5) / size)) / n))) * 180) / Math.PI;
    for (let px = 0; px < size; px++) {
      const lng = ((x + (px + 0.5) / size) / n) * 360 - 180;
      const c = rainAt(lng, lat);
      if (c == null) continue;
      const i = (py * size + px) * 4;
      rgba[i] = (c >> 16) & 255; rgba[i + 1] = (c >> 8) & 255; rgba[i + 2] = c & 255; rgba[i + 3] = 255;
    }
  }
  return pngRGBA(size, size, rgba);
}
