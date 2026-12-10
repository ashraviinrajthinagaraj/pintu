// Stops along a route. The map's own tiles come first: if the map shows, they
// work, and they answer quickly. The Overpass API and the search service fill
// in what the tiles don't carry, or step in if the tiles can't be read.
import { CONFIG } from './config.js';
import { bearing, haversine, projectOnSegment } from './geo.js';
import { cancelled, within } from './net.js';
import { readPlaces, tileAddress, tilesAlongRoute } from './tiles.js';
import { halalOf } from './halal.js';
import { loadDriveThrus } from './drivethru-data.js';
import { keptCover } from './kept-area.js';
import { readableName } from './thai.js';

const MUSLIM_NAME = /masjid|surau|musolla|musalla|musala|mosque|madrasah|مسجد|\bal[- ]/i;
const REST_NAME = /\br\s?&\s?r\b|\brnr\b|kawasan rehat|hentian rehat|rehat dan rawat|hentian sebelah|rest area/i;
const FOOD = new Set(['restaurant', 'fast_food', 'food_court', 'cafe']);

// `tile` picks a category's places out of a map tile. `partial` means the tiles
// don't reliably hold them all, so Overpass is asked as well, and a blank result
// can't be taken as there being none.
export const CATEGORIES = {
  fuel: {
    filter: '["amenity"="fuel"]', radius: 1500, photon: ['osm.amenity.fuel'],
    // The map's tiles put charging stations under "fuel" too: those are EV.
    tile: (p) => (p.class === 'fuel' || p.subclass === 'fuel') && p.subclass !== 'charging_station',
  },
  ev: {
    filter: '["amenity"="charging_station"]', radius: 2500, photon: ['osm.amenity.charging_station'],
    tile: (p) => p.subclass === 'charging_station', partial: true,
  },
  rest: {
    filter: '["highway"~"^(services|rest_area)$"]', radius: 1500, photon: ['osm.highway.services', 'osm.highway.rest_area'],
    tile: (p) => REST_NAME.test(p.name), partial: true,
  },
  surau: {
    filter: '["amenity"="place_of_worship"]["religion"="muslim"]', radius: 1500, photon: ['osm.amenity.place_of_worship'],
    tile: (p) => p.subclass === 'place_of_worship' && MUSLIM_NAME.test(p.name),
  },
  food: {
    filter: '["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]["name"]', radius: 700, photon: ['osm.amenity.restaurant', 'osm.amenity.fast_food'],
    tile: (p) => !!p.name && (FOOD.has(p.subclass) || FOOD.has(p.class)),
  },
  // Toilets, and playgrounds for a break with children: OpenStreetMap is asked.
  toilets: { filter: '["amenity"="toilets"]', radius: 1500, photon: [], tile: () => false, partial: true },
  playground: { filter: '["leisure"="playground"]', radius: 2000, photon: [], tile: () => false, partial: true },
  // Drive-thrus: the map's tiles don't say which, so the copy kept with the app
  // (see drivethru-data.js), or else OpenStreetMap.
  drivethru: { filter: '["drive_through"="yes"]', radius: 1500, photon: [], tile: () => false, partial: true, kept: loadDriveThrus },
  // Open all night, so lit and busy late: petrol stations and places to eat.
  night: {
    filter: '["opening_hours"="24/7"]["amenity"~"^(fuel|fast_food|restaurant|cafe)$"]', radius: 1500, photon: [],
    tile: () => false, partial: true,
  },
};

const MAX_AHEAD = 200000;   // look this far along the route
const MAX_POINTS = 100;     // keep the Overpass request a reasonable size
const CACHE_MS = 15 * 60000;
const REST_MS = 60000;      // a struggling server gets left alone for a while
const TILES_AT_ONCE = 6;
const TILE_FAILS_TO_QUIT = 6;
const MAX_PER_TILE = 8;     // a busy street shouldn't fill the list by itself
const REPORT_MS = 250;
// However bad the network is, a search ends within these limits.
const WAITS = { tile: 6000, server: 10000, search: 5000, total: 22000 };

// The stretch of route to search along, thinned out to a sensible size.
export function routeSample(route, fromS) {
  const { coords, cum } = route;
  const toS = Math.min(route.length, fromS + MAX_AHEAD);
  const step = Math.max(250, (toS - fromS) / MAX_POINTS);
  const out = [];
  let nextS = fromS;
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] < fromS) continue;
    if (cum[i] > toS) break;
    if (cum[i] >= nextS) {
      out.push(coords[i]);
      nextS = cum[i] + step;
    }
  }
  if (out.length < 2) out.push(coords[coords.length - 1]);
  return out;
}

export function buildQuery(category, points) {
  const { filter, radius } = CATEGORIES[category];
  const line = points.map(([lng, lat]) => `${lat.toFixed(5)},${lng.toFixed(5)}`).join(',');
  return `[out:json][timeout:12];nwr${filter}(around:${radius},${line});out center tags 150;`;
}

export function parseElements(json, category) {
  const out = [];
  for (const el of json.elements || []) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat == null || lng == null) continue;
    const tags = el.tags || {};
    out.push({
      id: `${el.type}/${el.id}`,
      category,
      name: readableName(tags.name || tags['name:ms'] || tags['name:en'] || tags.brand || tags.operator || '', tags['name:en']),
      brand: tags.brand || '',
      lat,
      lng,
      ...(tags.opening_hours ? { hours: tags.opening_hours } : {}),
      ...(category === 'food' ? { halal: halalOf({ name: tags.name || '', brand: tags.brand || '', tags }) } : {}),
      ...(levelOf(tags) ? { level: levelOf(tags) } : {}),
    });
  }
  return out;
}

// The floor a shop is on, as the signs say it where the map has that (level:ref,
// addr:floor), else from its level number: 0 is G, -1 is B1.
export function levelOf(tags) {
  const said = String(tags['level:ref'] || tags['addr:floor'] || '').trim();
  if (said && said.length <= 6) return said;
  const n = Number(String(tags.level || '').split(';')[0]);
  if (tags.level == null || tags.level === '' || !Number.isFinite(n) || Math.abs(n) > 20 || !Number.isInteger(n)) return null;
  return n === 0 ? 'G' : n < 0 ? `B${-n}` : String(n);
}

// Where a place sits relative to the route ahead of you.
export function placeOnRoute(route, place, fromS) {
  const { coords, cum } = route;
  const p = [place.lng, place.lat];
  let best = null;
  // Check every few points first, then look closely around the best one.
  const stride = Math.max(1, Math.floor(coords.length / 1500));
  let bestI = -1, bestD = Infinity;
  for (let i = 0; i < coords.length - 1; i += stride) {
    if (cum[i + 1] < fromS) continue;
    const d = haversine(p, coords[i]);
    if (d < bestD) { bestD = d; bestI = i; }
  }
  if (bestI < 0) return null;
  for (let i = Math.max(0, bestI - stride); i <= Math.min(coords.length - 2, bestI + stride); i++) {
    if (cum[i + 1] < fromS) continue;
    const pr = projectOnSegment(p, coords[i], coords[i + 1]);
    if (!best || pr.dist < best.dist) {
      best = { dist: pr.dist, i, s: cum[i] + (cum[i + 1] - cum[i]) * pr.t };
    }
  }
  // Nearest to a stretch you've already driven: it's behind you.
  if (!best || best.s < fromS - 5) return null;
  const a = coords[best.i], b = coords[best.i + 1];
  const k = Math.cos((p[1] * Math.PI) / 180);
  const cross = (b[0] - a[0]) * k * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) * k;
  return {
    along: best.s,
    ahead: best.s - fromS,
    off: best.dist,
    side: best.dist < 12 ? null : cross > 0 ? 'left' : 'right',
    bearing: bearing(a, b),
  };
}

function rankInto(ranked, route, place, fromS) {
  const where = placeOnRoute(route, place, fromS);
  if (!where) return;
  // Found for a stretch of road further back, and now out of reach of this one.
  const radius = CATEGORIES[place.category]?.radius;
  if (radius && where.off > radius * 1.3) return;
  // The same place is sometimes mapped twice, once as a point and once as a building.
  const dup = ranked.find((q) => q.name === place.name && haversine([q.lng, q.lat], [place.lng, place.lat]) < 120);
  if (!dup) ranked.push({ ...place, ...where });
  // What one source knew about halal food, the other may not have.
  else if (dup.halal == null && place.halal != null) dup.halal = place.halal;
}

export function rankAlongRoute(route, places, fromS) {
  const ranked = [];
  for (const place of places) rankInto(ranked, route, place, fromS);
  return ranked.sort((a, b) => a.ahead - b.ahead);
}

// A short list that still covers the whole way, closest to the road first.
export function thinAlong(places, max = 40, stretch = 5000) {
  if (places.length <= max) return places;
  const groups = new Map();
  for (const p of places) {
    const key = Math.floor(p.ahead / stretch);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  for (const g of groups.values()) g.sort((a, b) => a.off - b.off);
  const out = [];
  for (let round = 0; out.length < max; round++) {
    let any = false;
    for (const g of groups.values()) {
      if (!g[round]) continue;
      any = true;
      out.push(g[round]);
      if (out.length === max) break;
    }
    if (!any) break;
  }
  return out.sort((a, b) => a.ahead - b.ahead);
}

const cache = new Map();
const resting = new Map();
export const clearPlacesCache = () => { cache.clear(); resting.clear(); };

// The map's tiles along the route, the nearest first, reporting as they come.
async function fromTiles(route, category, fromS, { signal, fetchImpl, tileUrl, waits }, report) {
  const cat = CATEGORIES[category];
  const toS = Math.min(route.length, fromS + MAX_AHEAD);
  const tiles = tilesAlongRoute(route, fromS, toS, Math.min(cat.radius, 1500));
  const seen = new Set();
  let next = 0, read = 0, failsInARow = 0, quit = false;

  const readTile = async (tile) => {
    const res = await within(waits.tile, signal, async (s) => {
      const r = await fetchImpl(tileAddress(tileUrl, tile), { signal: s });
      // Nothing on this bit of the Earth: an empty tile, not a fault.
      if (r.status === 404 || r.status === 204) return new ArrayBuffer(0);
      if (!r.ok) throw new Error(`tile ${r.status}`);
      return r.arrayBuffer();
    });
    const places = [];
    for (const p of readPlaces(res, tile)) {
      if (seen.has(p.id) || !cat.tile(p)) continue;
      seen.add(p.id);
      const where = placeOnRoute(route, p, fromS);
      if (where) places.push({ id: p.id, category, name: p.name, brand: '', lat: p.lat, lng: p.lng, off: where.off, ...(category === 'food' ? { halal: halalOf({ name: p.name }) } : {}) });
    }
    return places.sort((a, b) => a.off - b.off).slice(0, MAX_PER_TILE).map(({ off, ...p }) => p);
  };

  const worker = async () => {
    while (next < tiles.length && !quit && !signal.aborted) {
      const tile = tiles[next++];
      try {
        report(await readTile(tile));
        read++;
        failsInARow = 0;
      } catch {
        if (++failsInARow >= TILE_FAILS_TO_QUIT) quit = true;
      }
    }
  };
  await Promise.all(Array.from({ length: TILES_AT_ONCE }, worker));
  return !quit && !signal.aborted && read >= tiles.length / 2;
}

// One server, given a fair time to answer. Anything else counts as no answer.
function askServer(server, body, signal, fetchImpl, waits) {
  return within(waits.server, signal, async (s) => {
    // A form post, so the browser doesn't need to ask permission first.
    const res = await fetchImpl(server, { method: 'POST', body, signal: s });
    if (!res.ok) throw new Error(`overpass ${res.status}`);
    const json = await res.json();
    // Running out of time still comes back as "OK", with a note and no results.
    if (json.remark && !(json.elements || []).length) throw new Error(`overpass: ${json.remark}`);
    return json;
  });
}

// No more than two requests at a time from Pintu. Each goes to two servers, and
// a server gives each phone only two places at once: more than that is refused,
// and a refused server is left alone for a minute, which makes everything slower.
export const AT_ONCE = 2;
let running = 0;
const queue = [];
function takeTurn(signal) {
  if (running < AT_ONCE) { running++; return Promise.resolve(true); }
  return new Promise((resolve) => {
    const entry = () => resolve(true);
    queue.push(entry);
    signal.addEventListener('abort', () => {
      const i = queue.indexOf(entry);
      if (i >= 0) { queue.splice(i, 1); resolve(false); }
    }, { once: true });
  });
}
function endTurn() {
  const next = queue.shift();
  if (next) next();
  else running = Math.max(0, running - 1);
}
export const overpassBusy = () => ({ running, waiting: queue.length });

// Two different servers at once and the first good answer wins. Each only ever
// gets one request, and one that fails isn't asked again for a while, because
// these servers ban clients that keep asking after being told to stop.
export async function overpass(query, opts = {}) {
  const signal = opts.signal || new AbortController().signal;
  if (signal.aborted || !(await takeTurn(signal))) return null;
  try {
    return await overpassNow(query, { ...opts, signal });
  } finally {
    endTurn();
  }
}

async function overpassNow(query, {
  signal,
  fetchImpl = (...a) => fetch(...a),
  servers = CONFIG.overpass,
  waits = WAITS,
} = {}) {
  const body = new URLSearchParams({ data: query });
  const open = servers.filter((server) => Date.now() >= (resting.get(server) || 0));
  for (let i = 0; i < open.length && !signal.aborted; i += 2) {
    const ctrl = new AbortController();
    const stop = () => ctrl.abort();
    signal.addEventListener('abort', stop);
    try {
      return await Promise.any(open.slice(i, i + 2).map(async (server) => {
        try {
          return await askServer(server, body, ctrl.signal, fetchImpl, waits);
        } catch (err) {
          if (!ctrl.signal.aborted) resting.set(server, Date.now() + REST_MS);
          throw err;
        }
      }));
    } catch {
      // Neither answered: on to the next pair, if there is one.
    } finally {
      ctrl.abort();
      signal.removeEventListener('abort', stop);
    }
  }
  return null;
}

// A long route asked about a stretch at a time, each a box around its stretch
// (wider by `padM`), and the stretch itself as a line of no more than 30
// points: a box, or "around" a short line, is quick for Overpass to search,
// where "around" a whole long drive can take longer than a server allows.
// [{ box: [south, west, north, east], line: [[lng, lat]...] }]
export function routeStretches(route, padM, chunkM = 80000) {
  const { coords, cum } = route;
  const out = [];
  for (let from = 0; from < route.length || !out.length; from += chunkM) {
    let s = 90, w = 180, n = -90, e = -180;
    const part = [];
    for (let i = 0; i < coords.length; i++) {
      if (cum[i] < from - 1000 || cum[i] > from + chunkM + 1000) continue;
      const [lng, lat] = coords[i];
      part.push(coords[i]);
      s = Math.min(s, lat); n = Math.max(n, lat); w = Math.min(w, lng); e = Math.max(e, lng);
    }
    if (part.length) {
      const dLat = padM / 111320;
      const dLng = padM / (111320 * Math.cos((((s + n) / 2) * Math.PI) / 180));
      const step = Math.max(1, Math.ceil(part.length / 29));
      const line = part.filter((_, i) => i % step === 0);
      if (line.at(-1) !== part.at(-1)) line.push(part.at(-1));
      out.push({ box: [s - dLat, w - dLng, n + dLat, e + dLng].map((x) => Number(x.toFixed(4))), line });
    }
    if (from + chunkM >= route.length) break;
  }
  return out;
}
export const routeBoxes = (route, padM, chunkM) => routeStretches(route, padM, chunkM).map((x) => x.box);

// Every stretch's answer, put together (each place once), as they come:
// { elements, asked, failed }. A stretch that fails is asked once more at the
// end; one that fails again is counted.
export async function overpassAlong(route, queryFor, { padM, chunkM, signal, onPart, waits = { ...WAITS, server: 20000 }, fetchImpl, servers } = {}) {
  const boxes = routeStretches(route, padM, chunkM);
  const seen = new Set();
  const elements = [];
  let done = 0;
  const missed = [];
  const ask = async (box) => {
    try { return await overpass(queryFor(box.box, box.line), { signal, waits, fetchImpl, servers }); } catch { return null; }
  };
  const take = (json) => {
    for (const el of json?.elements || []) {
      const key = `${el.type}/${el.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      elements.push(el);
    }
  };
  await Promise.all(boxes.map(async (box) => {
    const json = await ask(box);
    if (signal?.aborted) return;
    done++;
    if (json) take(json);
    else missed.push(box);
    onPart?.({ elements, asked: boxes.length, done, failed: missed.length });
  }));
  let failed = 0;
  for (const box of missed) {
    if (signal?.aborted) break;
    const json = await ask(box);
    if (json) take(json);
    else failed++;
  }
  return { elements, asked: boxes.length, failed };
}

// From a copy kept with the app: those near the road ahead, roughly (rankInto
// measures them properly), and whether it covers all the road ahead (it's kept
// for Malaysia, Singapore and Brunei). Null when it can't be had.
async function fromKept(route, category, fromS, { fetchImpl }) {
  const load = CATEGORIES[category].kept;
  const all = await load({ fetchImpl }).catch(() => null);
  if (!all) return null;
  const pts = routeSample(route, fromS);
  const covered = await keptCover({ fetchImpl });
  const whole = pts.every(([lng, lat]) => covered(lng, lat));
  const m = (CATEGORIES[category].radius * 1.3) / 111000;
  let w = Infinity, so = Infinity, e = -Infinity, n = -Infinity;
  for (const [lng, lat] of pts) { w = Math.min(w, lng); e = Math.max(e, lng); so = Math.min(so, lat); n = Math.max(n, lat); }
  const found = all.filter((p) => p.lng >= w - m && p.lng <= e + m && p.lat >= so - m && p.lat <= n + m)
    .map((p) => ({ id: p.id, category, name: p.name, brand: '', lat: p.lat, lng: p.lng, ...(p.hours ? { hours: p.hours } : {}) }));
  return { found, whole };
}

async function fromOverpass(route, category, fromS, { signal, fetchImpl, servers, waits }) {
  const json = await overpass(buildQuery(category, routeSample(route, fromS)), { signal, fetchImpl, servers, waits });
  return json ? parseElements(json, category) : null;
}

// The search service, asked what it knows around a few points along the way.
async function fromPhoton(route, category, fromS, { signal, fetchImpl, waits }) {
  const { photon } = CATEGORIES[category];
  if (!photon?.length) return null;
  const toS = Math.min(route.length, fromS + MAX_AHEAD);
  const points = [];
  for (const part of [0.08, 0.36, 0.64, 0.92]) {
    const at = fromS + (toS - fromS) * part;
    const i = route.cum.findIndex((c) => c >= at);
    if (i >= 0) points.push(route.coords[i]);
  }
  const found = [];
  let answered = false;
  for (const [lng, lat] of points) {
    if (signal.aborted) break;
    // Any of the kinds: in one "include", commas between (given separately, a
    // place would have to be all of them, and none is).
    const params = new URLSearchParams({ lat: lat.toFixed(4), lon: lng.toFixed(4), limit: '15', include: photon.join(',') });
    try {
      const json = await within(waits.search, signal, async (s) => {
        const res = await fetchImpl(`${CONFIG.search.url}?${params}`, { signal: s });
        if (!res.ok) throw new Error(`search ${res.status}`);
        return res.json();
      });
      answered = true;
      for (const f of json.features || []) {
        const p = f.properties || {};
        // Only what was asked for, in case a server ignores the filter.
        if (!photon.includes(`osm.${p.osm_key}.${p.osm_value}`)) continue;
        // This source can't tell a mosque from any other place of worship by tag.
        if (category === 'surau' && !MUSLIM_NAME.test(p.name || '')) continue;
        const [fLng, fLat] = f.geometry.coordinates;
        found.push({ id: `${p.osm_type}/${p.osm_id}`, category, name: readableName(p.name || ''), brand: '', lat: fLat, lng: fLng });
      }
    } catch { /* this point stays unknown */ }
  }
  return answered ? found : null;
}

export async function findAlongRoute(route, category, fromS, {
  signal,
  onProgress,
  fetchImpl = (...a) => fetch(...a),
  servers = CONFIG.overpass,
  tileUrl = CONFIG.poiTiles,
  waits = WAITS,
  tags = false,     // what OpenStreetMap says about each place is wanted (halal food), not only where
} = {}) {
  // Moving a few km along the same route doesn't need a fresh search.
  const key = `${route.id}:${category}${tags ? ':tags' : ''}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return rankAlongRoute(route, hit.places, fromS);

  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  const deadline = setTimeout(stop, waits.total);
  if (signal?.aborted) stop();
  signal?.addEventListener('abort', stop);

  const places = [];
  const ranked = [];
  let lastReport = 0;
  const report = (list) => {
    if (!list.length) return;
    for (const place of list) {
      places.push(place);
      rankInto(ranked, route, place, fromS);
    }
    const now = Date.now();
    if (onProgress && now - lastReport >= REPORT_MS) {
      lastReport = now;
      onProgress([...ranked].sort((a, b) => a.ahead - b.ahead));
    }
  };

  const partial = CATEGORIES[category].partial || tags;
  const opts = { signal: ctrl.signal, fetchImpl, servers, tileUrl, waits };
  // OpenStreetMap and the search server at once, each shown as it answers:
  // OpenStreetMap's busy servers can take longer than the whole search may.
  const moreFromServers = async () => {
    const shown = (job) => job.catch(() => null).then((found) => { if (found) report(found); return found; });
    const [osm, search] = await Promise.all([shown(fromOverpass(route, category, fromS, opts)), shown(fromPhoton(route, category, fromS, opts))]);
    return !!(osm || search);
  };

  try {
    // Nothing is left waiting on a job that's stuck: the deadline stops them all.
    const stopped = new Promise((resolve) => ctrl.signal.addEventListener('abort', () => resolve(false)));
    const settle = (job) => Promise.race([job.catch(() => false), stopped]);
    const tiles = settle(fromTiles(route, category, fromS, opts, report));
    // Kept with the app: with that, the servers aren't needed, unless the road
    // goes beyond where it's kept for.
    const kept = CATEGORIES[category].kept ? await settle(fromKept(route, category, fromS, opts).then((got) => { if (got) report(got.found); return !!got?.whole; })) : false;
    const others = partial && !kept ? settle(moreFromServers()) : null;
    const tilesOk = await tiles;
    let sure = kept || (partial ? await others : tilesOk);
    // Nothing yet, or the tiles couldn't be read: worth asking elsewhere before giving up.
    if (!partial && !ranked.length && !ctrl.signal.aborted) sure = (await settle(moreFromServers())) || tilesOk;

    if (signal?.aborted) throw cancelled();
    if (sure) cache.set(key, { at: Date.now(), places });
    else if (!ranked.length) throw new Error('no server answered');
    return ranked.sort((a, b) => a.ahead - b.ahead);
  } finally {
    clearTimeout(deadline);
    signal?.removeEventListener('abort', stop);
  }
}
