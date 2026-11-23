// Rain falling now, from weather radar. The forecast says where rain may be by
// the time you get there; radar shows where it's raining at this moment, which
// for the next half hour of a ride is the better guide. It comes from RainViewer
// (rainviewer.com), whose Malaysian picture is MET Malaysia's radars: free for
// personal use, credited, a picture every 10 minutes for the past two hours, as
// map tiles to zoom 7 (about 600 m a pixel). Nothing about you is sent: the
// phone asks for the latest list of pictures, then the tiles where the road goes.
import { lngLatToTile } from './tiles.js';
import { decodePng } from './terrain.js';
import { pointAt } from './motion.js';

export const RADAR_INDEX = 'https://api.rainviewer.com/public/weather-maps.json';
export const RADAR_CREDIT = '<a href="https://www.rainviewer.com/" target="_blank" rel="noopener">Weather data by RainViewer</a>';
export const RADAR_MAX_Z = 7;
export const RADAR_EVERY_MS = 10 * 60000;
export const AHEAD_M = 30000;       // radar is worth having for the next half hour or so
const STEP_M = 500;
const SAMPLE_SIZE = 512;            // the bigger tiles, for the finer pixels
const COLOUR = 2;                   // Universal Blue, the scheme the free tiles come in
const STALE_MS = 45 * 60000;        // a picture older than this says nothing about now

// Universal Blue's rain colours, from RainViewer's table, with the radar
// reflectivity (dBZ) each stands for. Fainter than 15 dBZ is drawn see-through:
// drizzle or nothing. The pixels are read unblurred, so they're these exactly.
const PALETTE = [
  [15, 0x88ddee], [16, 0x6cd1eb], [17, 0x51c5e8], [18, 0x36bae5], [19, 0x1baee2], [20, 0x00a3e0],
  [21, 0x009ad5], [22, 0x0091ca], [23, 0x0088bf], [24, 0x007fb4], [25, 0x0077aa], [26, 0x0070a3],
  [27, 0x00699c], [28, 0x006295], [29, 0x005b8e], [30, 0x005588], [31, 0x005180], [32, 0x004e78],
  [33, 0x004a70], [34, 0x004768], [35, 0xffee00], [36, 0xffe000], [37, 0xffd200], [38, 0xffc500],
  [39, 0xffb700], [40, 0xffaa00], [41, 0xff9f00], [42, 0xff9500], [43, 0xff8b00], [44, 0xff8100],
  [45, 0xff4400], [46, 0xf23600], [47, 0xe62800], [48, 0xd91b00], [49, 0xcd0d00], [50, 0xc10000],
  [51, 0xa80000], [52, 0x8f0000], [53, 0x760000], [54, 0x5d0000], [55, 0xffaaff], [56, 0xff9fff],
  [57, 0xff95ff], [58, 0xff8bff], [59, 0xff81ff], [60, 0xff77ff], [61, 0xff6cff], [62, 0xff62ff],
  [63, 0xff58ff], [64, 0xff4eff], [65, 0xffffff],
].map(([dbz, hex]) => [dbz, (hex >> 16) & 255, (hex >> 8) & 255, hex & 255]);

// A pixel's colour as dBZ, or null where nothing worth the name is falling.
export function dbzOf(r, g, b, a) {
  if (a < 200) return null;
  let best = null, bestD = Infinity;
  for (const [dbz, pr, pg, pb] of PALETTE) {
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (d < bestD) { bestD = d; best = dbz; }
  }
  return bestD <= 1200 ? best : null;
}

// What it means on a motorbike: about 1 mm an hour from 20 dBZ, 5 from 35
// (heavy), 25 from 45 (a thunderstorm's downpour).
export function kindOf(dbz) {
  if (dbz == null || dbz < 20) return null;
  if (dbz >= 45) return 'storm';
  if (dbz >= 35) return 'heavy';
  return 'rain';
}
const RANK = { rain: 1, heavy: 2, storm: 3 };

// The newest picture in RainViewer's list, or null if there's none recent.
export function latestFrame(json, now = Date.now()) {
  const past = json?.radar?.past;
  const host = typeof json?.host === 'string' && /^https:\/\/[a-z0-9.-]+$/i.test(json.host) ? json.host : null;
  if (!host || !Array.isArray(past) || !past.length) return null;
  const f = past.at(-1);
  if (typeof f?.path !== 'string' || !/^\/[A-Za-z0-9/_-]+$/.test(f.path)) return null;
  const at = Number(f.time) * 1000;
  if (!Number.isFinite(at) || now - at > STALE_MS) return null;
  return { host, path: f.path, at };
}

// The map layer's tiles, blurred a little as radar pictures usually are.
export const radarTiles = (frame) => `${frame.host}${frame.path}/256/{z}/{x}/{y}/${COLOUR}/1_0.png`;
const sampleTile = (frame, x, y) => `${frame.host}${frame.path}/${SAMPLE_SIZE}/${RADAR_MAX_Z}/${x}/${y}/${COLOUR}/0_0.png`;

// Where on which tile a place is, at the zoom the radar has.
export function pixelOf(lng, lat, size = SAMPLE_SIZE) {
  const [fx, fy] = lngLatToTile(lng, lat, RADAR_MAX_Z);
  const x = Math.floor(fx), y = Math.floor(fy);
  return { x, y, px: Math.min(size - 1, Math.floor((fx - x) * size)), py: Math.min(size - 1, Math.floor((fy - y) * size)) };
}

// Reads tiles of one picture, keeping the few it's read.
export class RadarReader {
  constructor(frame, { fetchImpl = (...a) => fetch(...a), decode = decodePng, signal } = {}) {
    this.frame = frame;
    this.fetchImpl = fetchImpl;
    this.decode = decode;
    this.signal = signal;
    this.tiles = new Map();
  }

  tile(x, y) {
    const key = `${x}/${y}`;
    if (!this.tiles.has(key)) {
      this.tiles.set(key, (async () => {
        const res = await this.fetchImpl(sampleTile(this.frame, x, y), { signal: this.signal });
        if (!res.ok) throw new Error(`radar ${res.status}`);
        return this.decode(await res.blob());
      })());
    }
    return this.tiles.get(key);
  }

  // dBZ at a place, or null where it's dry.
  async dbzAt(lng, lat) {
    const p = pixelOf(lng, lat);
    const t = await this.tile(p.x, p.y);
    const k = Math.round((p.py * t.h) / SAMPLE_SIZE) * t.w + Math.round((p.px * t.w) / SAMPLE_SIZE);
    const i = Math.min(t.data.length - 4, k * 4);
    return dbzOf(t.data[i], t.data[i + 1], t.data[i + 2], t.data[i + 3]);
  }

  // The nearest rain within `radius` metres of a place: its distance and kind.
  async nearest(lng, lat, radius = 10000) {
    const p = pixelOf(lng, lat);
    const t = await this.tile(p.x, p.y);
    const mPerPx = (40075016 * Math.cos((lat * Math.PI) / 180)) / (2 ** RADAR_MAX_Z * t.w);
    const r = Math.ceil(radius / mPerPx);
    let best = null;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = p.px + dx, y = p.py + dy;
        if (x < 0 || y < 0 || x >= t.w || y >= t.h) continue;   // the edge of the tile is as far as it looks
        const m = Math.hypot(dx, dy) * mPerPx;
        if (m > radius || (best && m >= best.m)) continue;
        const i = (y * t.w + x) * 4;
        const kind = kindOf(dbzOf(t.data[i], t.data[i + 1], t.data[i + 2], t.data[i + 3]));
        if (kind) best = { m, kind };
      }
    }
    return best;
  }
}

// Rain falling now on the road ahead: the first of it, and the worst, as
// distances along the route; null for each if it's dry all the way.
export async function rainOnRoute(route, fromS, reader, ahead = AHEAD_M) {
  const end = Math.min(route.length, fromS + ahead);
  let first = null, worst = null;
  for (let s = fromS; s <= end; s += STEP_M) {
    const [lng, lat] = pointAt(route, s);
    const kind = kindOf(await reader.dbzAt(lng, lat));
    if (!kind) continue;
    if (!first) first = { kind, s };
    if (!worst || RANK[kind] > RANK[worst.kind]) worst = { kind, s };
  }
  return { first, worst, upTo: end };
}

export async function fetchFrame({ fetchImpl = (...a) => fetch(...a), signal, now = Date.now() } = {}) {
  const res = await fetchImpl(RADAR_INDEX, { signal });
  if (!res.ok) throw new Error(`radar list ${res.status}`);
  const frame = latestFrame(await res.json(), now);
  if (!frame) throw new Error('no recent radar');
  return frame;
}

