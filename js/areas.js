// Saving the map of a whole area for when there's no signal: a kampung, a
// holiday island, a national park. Pintu already keeps the map along each route;
// this is for wandering about somewhere without one. The map's pieces (vector
// tiles, zoom 8 to 14; closer in, the map draws from the zoom-14 ones) go into
// a store of their own on the phone, which the service worker (sw.js) reads
// before going to the network, and which isn't trimmed like the route store.
//
// OpenFreeMap puts the date of its data in each piece's address, and moves it on
// every week or so. So saved pieces are kept under an address without the date
// (`areaKey`), and the service worker looks them up the same way.
import { lngLatToTile, tileAddress } from './tiles.js';
import { DEM_MAX_Z, DEM_TILES } from './terrain.js';

export const AREAS = 'pintu-areas-1';     // the same name as in sw.js
export const MIN_Z = 8;
export const MAX_Z = 14;
export const MAX_TILES = 2500;            // about a state, or 80 MB or so
export const AVG_BYTES = 32000;           // a piece of map, on average, for the estimate
export const DEM_BYTES = 90000;           // a terrain tile, on average: hills are bigger than the sea
const AT_ONCE = 4;

// The pieces covering a box [west, south, east, north], wide views first.
export function areaTiles(box, { minZ = MIN_Z, maxZ = MAX_Z } = {}) {
  const out = [];
  for (let z = minZ; z <= maxZ; z++) {
    const [x0, y0] = lngLatToTile(box[0], box[3], z).map(Math.floor);
    const [x1, y1] = lngLatToTile(box[2], box[1], z).map(Math.floor);
    const n = 2 ** z;
    for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) {
      for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) out.push({ z, x, y });
    }
  }
  return out;
}

// For hiking, the heights of the ground too, for the shaded hills and how high
// you are: tiles kept under their own addresses, which never change.
export const demTiles = (box) => areaTiles(box, { minZ: MIN_Z, maxZ: DEM_MAX_Z });

// How many pieces, roughly how big, and whether it's more than can be kept.
export function estimate(box, { terrain = false } = {}) {
  const tiles = areaTiles(box).length;
  const dem = terrain ? demTiles(box).length : 0;
  return { tiles, bytes: tiles * AVG_BYTES + dem * DEM_BYTES, tooBig: tiles > MAX_TILES };
}

// Where a saved piece is kept: its address without OpenFreeMap's data date.
export const areaKey = ({ z, x, y }) => `https://tiles.openfreemap.org/area/${z}/${x}/${y}.pbf`;
const TILE_URL = /^https:\/\/tiles\.openfreemap\.org\/planet\/[^/]+\/(\d+)\/(\d+)\/(\d+)\.pbf(?:\?.*)?$/;
export function keyForUrl(url) {
  const m = TILE_URL.exec(String(url));
  return m ? areaKey({ z: +m[1], x: +m[2], y: +m[3] }) : null;
}

const openStore = (caches) => caches.open(AREAS);

// Fetches every piece of the area and keeps it, a few at a time. `onProgress`
// hears how far it has got. Gives up after a run of failures (no signal).
export async function saveArea(box, template, { caches = globalThis.caches, fetchImpl = (...a) => fetch(...a), signal, onProgress, terrain = false } = {}) {
  if (!template || !caches) throw new Error('nowhere to keep it');
  const map = areaTiles(box);
  if (map.length > MAX_TILES) throw new Error('too big');
  const tiles = [
    ...map.map((tile) => ({ url: tileAddress(template, tile), key: areaKey(tile) })),
    ...(terrain ? demTiles(box).map((tile) => ({ url: tileAddress(DEM_TILES, tile), key: tileAddress(DEM_TILES, tile) })) : []),
  ];
  const store = await openStore(caches);
  let i = 0, done = 0, bytes = 0, failedInRow = 0, failed = 0;
  const next = async () => {
    while (i < tiles.length && !signal?.aborted && failedInRow < 10) {
      const tile = tiles[i++];
      try {
        const res = await fetchImpl(tile.url, { signal });
        // Empty sea comes back with nothing in it, which is an answer too.
        if (!res.ok && res.status !== 204) throw new Error(String(res.status));
        const body = await res.arrayBuffer();
        await store.put(tile.key, new Response(body, { headers: { 'content-type': res.headers.get('content-type') || 'application/x-protobuf' } }));
        bytes += body.byteLength;
        failedInRow = 0;
      } catch {
        if (signal?.aborted) return;
        failedInRow++;
        failed++;
      }
      done++;
      onProgress?.({ done, total: tiles.length, bytes });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
  return { tiles: tiles.length, saved: done - failed, failed, bytes, stopped: !!signal?.aborted || failedInRow >= 10 };
}

// Forgets an area's pieces, except those another saved area still needs.
export async function removeArea(area, others = [], { caches = globalThis.caches } = {}) {
  if (!caches) return 0;
  const keys = (a) => [
    ...areaTiles(a.box).map(areaKey),
    ...(a.terrain ? demTiles(a.box).map((tile) => tileAddress(DEM_TILES, tile)) : []),
  ];
  const keep = new Set(others.flatMap(keys));
  const store = await openStore(caches);
  let removed = 0;
  for (const key of keys(area)) {
    if (keep.has(key)) continue;
    if (await store.delete(key)) removed++;
  }
  return removed;
}

// The saved areas as kept in settings, tidied: [{ id, name, box, tiles, bytes, at }].
export function cleanAreas(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((a) => a && Array.isArray(a.box) && a.box.length === 4 && a.box.every(Number.isFinite) && a.box[0] < a.box[2] && a.box[1] < a.box[3])
    .map((a) => ({
      id: String(a.id || `${a.at || 0}`),
      name: String(a.name || '').slice(0, 80),
      box: a.box.map((v) => Math.round(v * 1e5) / 1e5),
      tiles: Math.max(0, Number(a.tiles) || 0),
      bytes: Math.max(0, Number(a.bytes) || 0),
      at: Number(a.at) || 0,
      ...(a.partial ? { partial: true } : {}),
      ...(a.terrain ? { terrain: true } : {}),
      ...(a.trailId ? { trailId: String(a.trailId) } : {}),
    }));
}
