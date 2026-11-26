// The roads around a place, from the map's own tiles (see tiles.js): for
// telling when you're going the wrong way down a one-way road, and where the
// tunnels are on the way. The phone has usually fetched these tiles already to
// draw the map, so they come from its cache.

import { angleDiff, bearing } from './geo.js';
import { pointAt } from './motion.js';
import { lngLatToTile, readRoads, tileAddress, TILE_Z } from './tiles.js';

const KEPT = 40;
const cache = new Map();

function tileRoads(tile, { tileUrl, fetchImpl, layer = 'transportation' }) {
  const key = `${layer}:${tile.x}/${tile.y}`;
  if (cache.has(key)) return cache.get(key);
  const job = fetchImpl(tileAddress(tileUrl, tile))
    .then((res) => {
      if (res.status === 404 || res.status === 204) return new ArrayBuffer(0);
      if (!res.ok) throw new Error(`tile ${res.status}`);
      return res.arrayBuffer();
    })
    .then((buf) => readRoads(buf, tile, layer))
    .catch((err) => { cache.delete(key); throw err; });
  cache.set(key, job);
  while (cache.size > KEPT) cache.delete(cache.keys().next().value);
  return job;
}

// The roads within `margin` metres of a point: its tile, and any next to it
// that close.
export async function roadsAround(lng, lat, { tileUrl, fetchImpl = (...a) => fetch(...a), margin = 40, layer = 'transportation' } = {}) {
  if (!tileUrl) return [];
  const [tx, ty] = lngLatToTile(lng, lat, TILE_Z);
  const x = Math.floor(tx), y = Math.floor(ty);
  const size = 40075016 * Math.cos((lat * Math.PI) / 180) / 2 ** TILE_Z;   // metres across a tile
  const edge = margin / size;
  const tiles = [[x, y]];
  const fx = tx - x, fy = ty - y;
  if (fx < edge) tiles.push([x - 1, y]);
  if (fx > 1 - edge) tiles.push([x + 1, y]);
  if (fy < edge) tiles.push([x, y - 1]);
  if (fy > 1 - edge) tiles.push([x, y + 1]);
  const all = await Promise.all(tiles.map(([tx2, ty2]) => tileRoads({ x: tx2, y: ty2, z: TILE_Z }, { tileUrl, fetchImpl, layer }).catch(() => [])));
  return all.flat();
}
export const forgetRoadTiles = () => cache.clear();

// Metres between a point and a segment, near enough flat.
export function toSegment(p, a, b) {
  const k = 111320 * Math.cos((p[1] * Math.PI) / 180);
  const ax = (a[0] - p[0]) * k, ay = (a[1] - p[1]) * 110574;
  const bx = (b[0] - p[0]) * k, by = (b[1] - p[1]) * 110574;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

// Each road segment near a point: { road, d (metres), ways (the bearings it may be driven) }.
function segmentsNear(roads, p, within) {
  const out = [];
  for (const road of roads) {
    for (const line of road.lines) {
      for (let i = 1; i < line.length; i++) {
        const d = toSegment(p, line[i - 1], line[i]);
        if (d > within) continue;
        const b = bearing(line[i - 1], line[i]);
        const ways = road.oneway === 1 ? [b] : road.oneway === -1 ? [(b + 180) % 360] : [b, (b + 180) % 360];
        out.push({ road, d, ways });
      }
    }
  }
  return out;
}

const MAJOR = new Set(['motorway', 'trunk', 'primary']);
export const WRONG_NEAR_M = 12;
const RIGHT_NEAR_M = 25;

// Going against a one-way main road or its ramp, with no road nearby that goes
// your way (the other side of a dual carriageway, a GPS a little off): the road,
// or null.
export function againstTraffic(roads, at, heading) {
  const near = segmentsNear(roads, at, RIGHT_NEAR_M);
  if (near.some((x) => x.ways.some((w) => angleDiff(w, heading) <= 45))) return null;
  const wrong = near.find((x) => x.d <= WRONG_NEAR_M && x.road.oneway && MAJOR.has(x.road.cls) && angleDiff(x.ways[0], heading) >= 150);
  return wrong ? wrong.road : null;
}

// Not on one reading: three in a row, over 40 m or more, at more than walking pace.
export class WrongWayWatch {
  constructor({ need = 3, needM = 40 } = {}) { Object.assign(this, { need, needM, run: [], said: false }); }

  // → true once, when it's sure.
  push({ against, lng, lat }) {
    if (!against) { this.run = []; this.said = false; return false; }
    this.run.push([lng, lat]);
    if (this.said || this.run.length < this.need) return false;
    const first = this.run[0], last = this.run[this.run.length - 1];
    const k = 111320 * Math.cos((lat * Math.PI) / 180);
    const moved = Math.hypot((last[0] - first[0]) * k, (last[1] - first[1]) * 110574);
    if (moved < this.needM) return false;
    this.said = true;
    return true;
  }
}

// The tunnels on a stretch of route: [{ from, to, name }], from the roads along it.
export function tunnelsOn(route, roads, fromS, toS, step = 20) {
  const out = [];
  let cur = null;
  for (let s = Math.max(0, fromS); s <= Math.min(route.length, toS); s += step) {
    const p = pointAt(route, s);
    const heading = bearing(p, pointAt(route, Math.min(route.length, s + step)));
    const hit = segmentsNear(roads, p, 10).find((x) => x.road.tunnel && x.ways.some((w) => angleDiff(w, heading) <= 30));
    if (hit) {
      if (cur && s - cur.to <= step * 2) cur.to = s;
      else { cur = { from: s, to: s, name: hit.road.name }; out.push(cur); }
    }
  }
  return out.filter((x) => x.to - x.from >= step);
}
