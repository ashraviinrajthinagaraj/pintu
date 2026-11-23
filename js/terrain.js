// The height of the ground anywhere, from open elevation tiles: pictures whose
// colours are heights (Mapzen's "terrarium" tiles, kept free on Amazon's open
// data, made from public-domain survey data: SRTM and GMTED from the USGS, and
// ETOPO1 from NOAA). The map shades hills with the same tiles while hiking, and
// this reads them to know how high you are.
import { lngLatToTile, tileAddress } from './tiles.js';

export const DEM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const DEM_MAX_Z = 13;   // about 19 m a pixel here, finer than the survey itself
export const DEM_CREDIT = '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain: Mapzen, USGS, NOAA</a>';

// A pixel's colour as metres above the sea.
export const terrarium = (r, g, b) => r * 256 + g + b / 256 - 32768;

// The picture's pixels, as the browser decodes it, with no colour correction
// (that would change the heights).
export async function decodePng(blob) {
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(bmp.width, bmp.height)
    : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  const w = bmp.width, h = bmp.height;
  const { data } = ctx.getImageData(0, 0, w, h);
  // Once closed, the picture says it has no size, so that's read first.
  bmp.close?.();
  return { w, h, data };
}

// Heights at points, a tile at a time, the last few tiles kept.
export class Ground {
  constructor({ template = DEM_TILES, z = DEM_MAX_Z, fetchImpl = (...a) => fetch(...a), decode = decodePng, keep = 12 } = {}) {
    this.template = template;
    this.z = z;
    this.fetchImpl = fetchImpl;
    this.decode = decode;
    this.keep = keep;
    this.tiles = new Map();
  }

  // Metres above the sea at a point, or null if the tile can't be had (no signal).
  async heightAt(lng, lat) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 85) return null;
    const [tx, ty] = lngLatToTile(lng, lat, this.z);
    const x = Math.floor(tx), y = Math.floor(ty);
    const tile = await this._tile(x, y);
    if (!tile) return null;
    // Between the four nearest pixels, as the ground runs between them.
    const px = Math.max(0, Math.min(tile.w - 1.001, (tx - x) * tile.w - 0.5));
    const py = Math.max(0, Math.min(tile.h - 1.001, (ty - y) * tile.h - 0.5));
    const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
    const at = (i, j) => {
      const k = ((y0 + j) * tile.w + (x0 + i)) * 4;
      return terrarium(tile.data[k], tile.data[k + 1], tile.data[k + 2]);
    };
    const top = at(0, 0) * (1 - fx) + at(1, 0) * fx;
    const bottom = at(0, 1) * (1 - fx) + at(1, 1) * fx;
    const m = top * (1 - fy) + bottom * fy;
    // The sea and gaps in the survey come out far below it.
    return m > -500 && m < 9000 ? m : null;
  }

  _tile(x, y) {
    const key = `${x}/${y}`;
    const had = this.tiles.get(key);
    if (had) {
      // The most recently used last, so the oldest is the first to go.
      this.tiles.delete(key);
      this.tiles.set(key, had);
      return had;
    }
    const p = (async () => {
      try {
        const res = await this.fetchImpl(tileAddress(this.template, { z: this.z, x, y }), { mode: 'cors' });
        if (!res.ok) throw new Error(String(res.status));
        return await this.decode(await res.blob());
      } catch {
        // Asked again next time, when there may be signal.
        this.tiles.delete(key);
        return null;
      }
    })();
    this.tiles.set(key, p);
    while (this.tiles.size > this.keep) this.tiles.delete(this.tiles.keys().next().value);
    return p;
  }
}
