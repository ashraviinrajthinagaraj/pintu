// A stand-in terrain tile, as the elevation tiles are: a PNG whose colours are
// heights ("terrarium": red × 256 + green + blue ÷ 256 − 32768 metres), with
// the ground's height at each pixel given by `heightAt(lng, lat)`.
import { deflateSync } from 'node:zlib';

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function pngRGB(w, h, rgb) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export function terrainTile(z, x, y, heightAt, size = 256) {
  const n = 2 ** z;
  const rgb = Buffer.alloc(size * size * 3);
  for (let py = 0; py < size; py++) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (py + 0.5) / size)) / n))) * 180) / Math.PI;
    for (let px = 0; px < size; px++) {
      const lng = ((x + (px + 0.5) / size) / n) * 360 - 180;
      const v = Math.max(0, Math.min(65535.99, heightAt(lng, lat) + 32768));
      const i = (py * size + px) * 3;
      rgb[i] = Math.floor(v / 256);
      rgb[i + 1] = Math.floor(v) % 256;
      rgb[i + 2] = Math.min(255, Math.round((v - Math.floor(v)) * 256));
    }
  }
  return pngRGB(size, size, rgb);
}

// The tile a terrain address asks for, or null.
export function terrainAsked(url) {
  const m = /\/terrarium\/(\d+)\/(\d+)\/(\d+)\.png/.exec(url);
  return m ? { z: +m[1], x: +m[2], y: +m[3] } : null;
}
