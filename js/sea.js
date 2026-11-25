// Across the sea, anywhere: somewhere no road goes, like Kota Kinabalu or
// Jakarta from KL, Tioman, Batam, or an island anywhere in the world. When the
// route planner finds no way by road (or car ferry), Pintu looks for a way by
// the ferries that sail there, up to three crossings: the drive to the
// terminal, each crossing, and on from the other side. Where no ferry goes, it
// says so plainly, and offers the drive to the airport instead.
//
// What it knows comes from data/sea/ (built by scripts/sea-data.mjs): which
// island or continent a place is on (in 10° squares, loaded only when needed),
// the ferries between them, and the airports. In Southeast Asia the ferries
// were checked by hand that they sail (data/sea/checked.json), and those come
// first; elsewhere, and where none was checked, the ferries are from
// OpenStreetMap, and Pintu says to check that one still sails.
import { haversine } from './geo.js';

export const SEA_DIR = 'data/sea/';
export const MAX_CROSSINGS = 3;
const ROAD = 1.2;                    // roads wind: this much longer than straight
const ROAD_KMH = 80;                 // a long drive, highways and towns
const BORDER_S = 90 * 60;            // into or out of Singapore by road
const UNCHECKED_S = 3 * 3600;        // a ferry nobody checked: only if nothing checked is near as good
const FERRY_KMH = 25;                // for a crossing the map gives no time for
const FERRY_SPARE_S = 20 * 60;       // boarding and getting off, then
const NEAR_M = 300;                  // a leg shorter than this isn't one
const COAST_DEG = 0.025;             // a place this near the coast is on it (about 2.5 km)
const ISLAND_M = 5000;               // off the land map: the island of a terminal this near
const AIRPORT_OFF_M = 300e3;         // with no airport on your island, one this near
export const FLY_AFTER_S = 8 * 3600; // by sea longer than this: flying is offered too
const DETOUR = 4;                    // a way round this many times the straight drive, with a flight to take: no way
export const TILE = 10;

const at = (p) => (Array.isArray(p) ? p : [p.lng, p.lat]);
const ok = (p) => !!p && at(p).every(Number.isFinite);

function inRing([x, y], ring) {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on;
  }
  return on;
}

// Singapore, from the rest of the peninsula: a border on the way by road.
const SINGAPORE = [[103.58, 1.15], [104.10, 1.15], [104.10, 1.33], [104.06, 1.385], [104.03, 1.435], [103.95, 1.43], [103.87, 1.445], [103.80, 1.462], [103.76, 1.452], [103.71, 1.432], [103.67, 1.385], [103.63, 1.34], [103.58, 1.30]];
export const inSingapore = (p) => inRing(at(p), SINGAPORE);

/* ---------- The data ---------- */

// The files as Pintu uses them. `files`: { ferries, airports } as built, and
// `tile(key)` the land square of that name.
export function prepare({ ferries, airports }, tile) {
  const terminals = (ferries.t || []).map(([lng, lat, land, name, short, country], i) => ({ i, lng, lat, land, name: name || '', short: short || name || '', country: country || '' }));
  const list = (ferries.f || []).map(([a, b, mins, car, name, via, extra = {}], i) => {
    const pts = [];
    for (let k = 0; k + 1 < (via || []).length; k += 2) pts.push([via[k], via[k + 1]]);
    return {
      i, a: terminals[a], b: terminals[b], mins: Number.isFinite(mins) ? mins : null,
      cars: car === 1 ? true : car === 0 ? false : null, name: name || '', via: pts,
      checked: !!extra.checked, often: extra.often || '', link: extra.link || '', id: extra.id || `f${i}`, km: extra.km ?? null, op: extra.op || '',
    };
  });
  // From each terminal, the ferries that leave it, either way.
  const from = new Map();
  const leaving = (t, f, to, back) => { if (!from.has(t.i)) from.set(t.i, []); from.get(t.i).push({ ferry: f, to, back }); };
  for (const f of list) {
    if (!f.a || !f.b) continue;
    leaving(f.a, f, f.b, false);
    leaving(f.b, f, f.a, true);
  }
  const onLand = new Map();
  for (const t of terminals) if (from.has(t.i)) { if (!onLand.has(t.land)) onLand.set(t.land, []); onLand.get(t.land).push(t); }
  const ports = (airports?.a || []).map(([code, name, lng, lat, land, country]) => ({ code, name, lng, lat, land, country }));
  return {
    terminals, ferries: list, from, onLand, airports: ports,
    tiles: new Set(ferries.tiles || []),
    areas: Object.entries(ferries.areas || {}),
    none: ferries.none || [],
    notes: ferries.notes || [],
    tile,
    cache: new Map(),
  };
}

const getJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
};

let loading = null;
// The ferries and airports, once, when first needed.
export function loadSea(get = getJson, dir = SEA_DIR) {
  loading ||= Promise.all([get(`${dir}ferries.json`), get(`${dir}airports.json`)])
    .then(([ferries, airports]) => prepare({ ferries, airports }, (k) => get(`${dir}land/${k}.json`)))
    .catch((err) => { loading = null; throw err; });
  return loading;
}

export const tileKey = ([x, y]) => `${Math.floor((x + 180) / TILE)}_${Math.floor((y + 90) / TILE)}`;

async function pieces(data, key) {
  if (!data.tiles.has(key)) return [];
  if (!data.cache.has(key)) {
    data.cache.set(key, Promise.resolve(data.tile(key)).then((list) => (list || []).map(([land, flat]) => {
      const ring = [];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k + 1 < flat.length; k += 2) {
        const x = flat[k] / 1000, y = flat[k + 1] / 1000;
        ring.push([x, y]);
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      return { land, ring, box: [x0, y0, x1, y1] };
    })).catch((err) => { data.cache.delete(key); throw err; }));
  }
  return data.cache.get(key);
}

function coastDist([px, py], ring) {
  const c = Math.cos((py * Math.PI) / 180);
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    const dx = (bx - ax) * c, dy = by - ay, qx = (px - ax) * c, qy = py - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, (qx * dx + qy * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(qx - t * dx, qy - t * dy));
  }
  return best;
}

// Which piece of land a place is on: its number, or null at sea or somewhere
// the map doesn't know (then, the island of a ferry terminal close by).
export async function landOf(data, p) {
  if (!ok(p)) return null;
  const pt = at(p);
  const list = await pieces(data, tileKey(pt));
  for (const piece of list) {
    const [x0, y0, x1, y1] = piece.box;
    if (pt[0] >= x0 && pt[0] <= x1 && pt[1] >= y0 && pt[1] <= y1 && inRing(pt, piece.ring)) return piece.land;
  }
  let best = null, bestD = COAST_DEG;
  for (const piece of list) {
    const [x0, y0, x1, y1] = piece.box;
    if (pt[0] < x0 - COAST_DEG || pt[0] > x1 + COAST_DEG || pt[1] < y0 - COAST_DEG || pt[1] > y1 + COAST_DEG) continue;
    const d = coastDist(pt, piece.ring);
    if (d < bestD) { bestD = d; best = piece.land; }
  }
  if (best != null) return best;
  let near = null, nearM = ISLAND_M;
  for (const t of data.terminals) {
    if (Math.abs(t.lat - pt[1]) > 0.1) continue;
    const m = haversine(pt, [t.lng, t.lat]);
    if (m < nearM) { nearM = m; near = t; }
  }
  return near ? near.land : null;
}

const areaOf = (data, p) => data.areas.find(([, ring]) => inRing(at(p), ring))?.[0] || null;
const between = (list, a, b) => list.find((n) => n.between && [...n.between].sort().join('|') === [a, b].sort().join('|'));

/* ---------- Flying ---------- */

export function nearestAirport(data, p, land) {
  let best = null, bestM = Infinity, off = null, offM = AIRPORT_OFF_M;
  const pt = at(p);
  for (const a of data.airports) {
    const m = haversine(pt, [a.lng, a.lat]);
    if (a.land === land && land != null) { if (m < bestM) { bestM = m; best = a; } } else if (m < offM) { offM = m; off = a; }
  }
  return best || off;
}

// A flight search, as a link: where to look, not flights Pintu shows.
export const flightsLink = (a, b) => `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${a.code} to ${b.code}`)}`;

const AIR_KMH = 750;                 // a jet, airport to airport
const AIR_SPARE_S = 30 * 60;         // taxiing, climbing, landing
const AIRPORT_S = 2 * 3600;          // there before, and out after
const CITY_KMH = 50;                 // from the airport into town

// Flying door to door: the drive to the nearest airport on your side, the
// flight (a guess from the distance), and on from the airport there.
export function flyPlan(data, from, to, landFrom, landTo) {
  const A = nearestAirport(data, from, landFrom), B = nearestAirport(data, to, landTo);
  if (!A || !B || A.code === B.code) return null;
  const firstKm = (haversine(at(from), [A.lng, A.lat]) * ROAD) / 1000;
  const lastKm = (haversine([B.lng, B.lat], at(to)) * ROAD) / 1000;
  const air = (haversine([A.lng, A.lat], [B.lng, B.lat]) / 1000 / AIR_KMH) * 3600 + AIR_SPARE_S;
  const first = { km: firstKm, s: (firstKm / ROAD_KMH) * 3600 };
  const last = { km: lastKm, s: (lastKm / CITY_KMH) * 3600 };
  return { from: A, to: B, link: flightsLink(A, B), air, first, last, door: first.s + AIRPORT_S + air + last.s };
}

/* ---------- The way ---------- */

const roadS = (a, b) => (haversine(at(a), at(b)) * ROAD / 1000 / ROAD_KMH) * 3600;
const ferryS = (f) => (f.mins != null ? f.mins * 60 : ((f.km ?? haversine(at(f.a), at(f.b)) / 1000) / FERRY_KMH) * 3600 + FERRY_SPARE_S);
const border = (a, b) => (inSingapore(a) !== inSingapore(b) ? BORDER_S : 0);

// The best way by ferry from one place to another, on their pieces of land:
// a few crossings at most, checked ferries before others. Dijkstra over the
// terminals, counting crossings. → [{ ferry, from, to, back }] or null.
export function bestCrossings(data, from, to, landFrom, landTo, max = MAX_CROSSINGS) {
  const starts = data.onLand.get(landFrom) || [];
  const ends = new Set((data.onLand.get(landTo) || []).map((t) => t.i));
  if (!starts.length || !ends.size) return null;
  const best = new Map();                      // `${terminal}:${crossings}` → cost
  const heap = [];
  const push = (cost, t, k, prev, hop, ready) => {
    const id = `${t.i}:${k}:${ready ? 1 : 0}`;
    if (best.has(id) && best.get(id) <= cost) return;
    best.set(id, cost);
    heap.push({ cost, t, k, prev, hop, ready });
    // Up the heap.
    for (let i = heap.length - 1; i > 0;) {
      const up = (i - 1) >> 1;
      if (heap[up].cost <= heap[i].cost) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].cost < heap[m].cost) m = l;
        if (r < heap.length && heap[r].cost < heap[m].cost) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  // By road to each terminal on your land, ready to cross.
  for (const t of starts) push(roadS(from, t) + border(from, t), t, 0, null, null, true);
  let done = null, doneCost = Infinity;
  while (heap.length) {
    const node = pop();
    if (node.cost >= doneCost) break;
    if (best.get(`${node.t.i}:${node.k}:${node.ready ? 1 : 0}`) < node.cost) continue;
    // Arrived by ferry on the right land: on by road.
    if (!node.ready && node.t.land === landTo) {
      const total = node.cost + roadS(node.t, to) + border(node.t, to);
      if (total < doneCost) { doneCost = total; done = node; }
    }
    if (node.ready) {
      if (node.k >= max) continue;
      for (const { ferry, to: other, back } of data.from.get(node.t.i) || []) {
        push(node.cost + ferryS(ferry) + (ferry.checked ? 0 : UNCHECKED_S), other, node.k + 1, node, { ferry, from: node.t, to: other, back }, false);
      }
    } else if (node.k < max) {
      // Off one ferry: onto another from here, or by road to another terminal on this land.
      push(node.cost, node.t, node.k, node, null, true);
      for (const t of data.onLand.get(node.t.land) || []) {
        if (t.i !== node.t.i) push(node.cost + roadS(node.t, t) + border(node.t, t), t, node.k, node, null, true);
      }
    }
  }
  if (!done) return null;
  const hops = [];
  for (let n = done; n; n = n.prev) if (n.hop) hops.unshift(n.hop);
  return hops;
}

// The way by those crossings, leg by leg: on the road (with your car, or by
// taxi or bus once a ferry that takes only people has left it behind), then
// over the water. `s` is a rough time for each.
export function legsBy(from, to, hops) {
  const legs = [];
  let here = from, withCar = true;
  const road = (a, b, last) => {
    const m = haversine(at(a), at(b)) * ROAD;
    if (m < NEAR_M) return;
    legs.push({ kind: 'road', from: a, to: b, km: m / 1000, s: (m / 1000 / ROAD_KMH) * 3600, car: withCar, last });
  };
  for (const h of hops) {
    road(here, h.from, false);
    const f = h.ferry;
    // A ferry for people only: the car stays parked at the terminal. Not said
    // either way: ask, and park if not.
    legs.push({
      kind: 'ferry', ferry: f, from: h.from, to: h.to, s: ferryS(f), back: h.back,
      park: withCar && f.cars === false, ask: withCar && f.cars == null,
      abroad: !!h.from.country && !!h.to.country && h.from.country !== h.to.country,
    });
    if (f.cars !== true) withCar = false;
    here = h.to;
  }
  road(here, to, true);
  return legs;
}

// The way across the sea from one place to another, given the land each is on
// (`landOf`): { legs, s, fly, note } with the ferries in it, { legs: null, gap,
// fly, note } with none, or null when they're on the same land (a road should
// go) or Pintu doesn't know where one of them is.
export function planSea(data, from, to, landFrom, landTo) {
  if (!ok(from) || !ok(to) || landFrom == null || landTo == null || landFrom === landTo) return null;
  const areaA = areaOf(data, from), areaB = areaOf(data, to);
  const none = areaA && areaB ? between(data.none, areaA, areaB) : null;
  const note = areaA && areaB ? between(data.notes, areaA, areaB)?.note || null : null;
  // Where it's known no ferry goes, it's said, however many crossings round.
  const hops = none ? null : bestCrossings(data, from, to, landFrom, landTo);
  let legs = hops ? legsBy(from, to, hops) : null;
  const s = legs ? legs.reduce((n, l) => n + l.s, 0) : 0;
  const fly = !legs || s > FLY_AFTER_S ? flyPlan(data, from, to, landFrom, landTo) : null;
  // Days round by other seas, when a flight goes straight there: that's no way.
  if (legs && fly && s > Math.max(FLY_AFTER_S, DETOUR * roadS(from, to))) return { legs: null, gap: 'seaRoundabout', round: s, fly, note };
  if (legs) return { legs, s, fly, note, checked: legs.every((l) => l.kind !== 'ferry' || l.ferry.checked) };
  return { legs: null, gap: none?.why || 'seaGap', fly, note };
}

// All of it: the data loaded, where each place is, and the way. Null when
// there's nothing to say (a road should go, or the data couldn't be had).
// `far`: the road was too long to work out; on the same land, then, flying.
export async function seaWay(from, to, { load = loadSea, far = false } = {}) {
  if (!ok(from) || !ok(to)) return null;
  try {
    const data = await load();
    const [a, b] = await Promise.all([landOf(data, from), landOf(data, to)]);
    const sea = planSea(data, from, to, a, b);
    if (sea || !far) return sea;
    const fly = flyPlan(data, from, to, a, b);
    return fly ? { legs: null, gap: 'seaTooFar', far: true, fly, note: null } : null;
  } catch {
    return null;
  }
}

// Flying instead of a long drive: the plan door to door, or null.
export async function flyWay(from, to, { load = loadSea } = {}) {
  if (!ok(from) || !ok(to)) return null;
  try {
    const data = await load();
    const [a, b] = await Promise.all([landOf(data, from), landOf(data, to)]);
    return flyPlan(data, from, to, a, b);
  } catch {
    return null;
  }
}

// A time worth giving for a guess: to five minutes, ten, or the hour.
export function rough(s) {
  const m = s / 60;
  const step = m < 60 ? 5 : m < 300 ? 10 : 60;
  return Math.max(step, Math.round(m / step) * step) * 60;
}

// The way on the map: the roads as dotted straight lines (the route itself
// comes when you go), the crossings in sea blue.
export const SEA_BLUE = '#2F80ED';
const ROAD_GREY = '#5f6b7a';
export function seaFeatures(plan) {
  const features = [];
  for (const l of plan?.legs || []) {
    const via = l.kind === 'ferry' ? (l.back ? [...l.ferry.via].reverse() : l.ferry.via) : [];
    features.push({ type: 'Feature', properties: { c: l.kind === 'ferry' ? SEA_BLUE : ROAD_GREY, walk: l.kind === 'road' }, geometry: { type: 'LineString', coordinates: [at(l.from), ...via, at(l.to)] } });
    if (l.kind === 'ferry') {
      for (const p of [l.from, l.to]) features.push({ type: 'Feature', properties: { c: SEA_BLUE, stop: true }, geometry: { type: 'Point', coordinates: at(p) } });
    }
  }
  return { type: 'FeatureCollection', features };
}
export const seaCoords = (plan) => seaFeatures(plan).features.flatMap((f) => (f.geometry.type === 'Point' ? [f.geometry.coordinates] : f.geometry.coordinates));
