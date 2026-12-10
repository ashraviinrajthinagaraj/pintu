// Which country a point is in, anywhere on land, with or without signal: from
// data/countries/ (see scripts/countries-data.mjs), the world in 10° squares,
// each with every country's outline in it, simplified to about a kilometre.
// Only the squares needed are fetched, once, and the app's offline store keeps
// them. Used for what changes at a border: the number to call, the money, the
// rules, and what the law there allows (no speed camera warnings in
// Switzerland, say).

const DIR = './data/countries/';
const TILE = 10;
const NEAR = 0.03;          // about 3 km: a coast road, a bridge, a border drawn roughly
const LOOK_EVERY_M = 2000;  // along a route, a point this often
const NOISE_M = 5000;       // a stretch shorter than this is the outline's roughness, not a border

export const tileKey = (lng, lat) => `${Math.floor((lng + 180) / TILE)}_${Math.floor((lat + 90) / TILE)}`;

const parse = (json) => (json?.shapes || []).map(({ cc, rings }) => ({
  cc,
  rings: (rings || []).filter((r) => r.length >= 8).map((r) => {
    let w = 180, s = 90, e = -180, n = -90;
    for (let i = 0; i < r.length; i += 2) { w = Math.min(w, r[i]); e = Math.max(e, r[i]); s = Math.min(s, r[i + 1]); n = Math.max(n, r[i + 1]); }
    return { r, box: [w, s, e, n] };
  }),
}));

let index = null;
const tiles = new Map();
const ready = new Map();
function getJson(url, fetchImpl) {
  return fetchImpl(url).then((res) => {
    if (!res.ok) throw new Error(`countries ${res.status}`);
    return res.json();
  });
}
// The squares that have land (a Set of keys).
export function loadIndex({ fetchImpl = (...a) => fetch(...a) } = {}) {
  index ||= getJson(`${DIR}index.json`, fetchImpl)
    .then((json) => {
      if (!Array.isArray(json?.tiles) || !json.tiles.length) throw new Error('no squares');
      return new Set(json.tiles);
    })
    .catch((err) => { index = null; throw err; });
  return index;
}
// One square's outlines, once. A square of sea has none.
function loadTile(key, fetchImpl) {
  if (!tiles.has(key)) {
    tiles.set(key, loadIndex({ fetchImpl })
      .then((have) => (have.has(key) ? getJson(`${DIR}${key}.json`, fetchImpl).then(parse) : []))
      .then((shapes) => { ready.set(key, shapes); return shapes; })
      .catch((err) => { tiles.delete(key); throw err; }));
  }
  return tiles.get(key);
}
export const forgetWorld = () => { index = null; tiles.clear(); ready.clear(); };

function inRings(rings, lng, lat) {
  let inside = false;
  for (const { r, box: [w, s, e, n] } of rings) {
    if (lng < w || lng > e || lat < s || lat > n) continue;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

// The country this point is in (or within about 3 km of, for a coast road or a
// bridge), from a square's outlines, or null.
export function countryIn(shapes, lng, lat) {
  const inside = shapes.find((sh) => inRings(sh.rings, lng, lat));
  if (inside) return inside.cc;
  for (const p of [[NEAR, 0], [-NEAR, 0], [0, NEAR], [0, -NEAR]]) {
    const hit = shapes.find((sh) => inRings(sh.rings, lng + p[0], lat + p[1]));
    if (hit) return hit.cc;
  }
  return null;
}

// The country a point is in, or null (at sea, or the outlines can't be had).
export async function countryOf(lng, lat, { fetchImpl } = {}) {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  const f = fetchImpl || ((...a) => fetch(...a));
  const shapes = await loadTile(tileKey(lng, lat), f);
  return countryIn(shapes, lng, lat);
}

// The same, only from squares already fetched: undefined if its square isn't.
export function countryNow(lng, lat) {
  const shapes = ready.get(tileKey(lng, lat));
  if (!shapes) return undefined;
  return countryIn(shapes, lng, lat);
}

// Fetch the squares a set of points are in, so countryNow can answer for them.
export async function prepare(points, { fetchImpl } = {}) {
  const f = fetchImpl || ((...a) => fetch(...a));
  const keys = new Set(points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)).map(([x, y]) => tileKey(x, y)));
  await Promise.all([...keys].map((k) => loadTile(k, f)));
}

// The countries a route goes through, in order: [{ cc, fromS, toS }] in metres
// along it. A stretch at sea goes with the country before it; a stretch under 5
// km is taken as the outline's roughness, not a border.
export async function countriesAlong(route, { fetchImpl } = {}) {
  if (!route?.coords?.length) return [];
  const { coords, cum } = route;
  const pts = [];
  let next = 0;
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] >= next || i === coords.length - 1) { pts.push([coords[i], cum[i]]); next = cum[i] + LOOK_EVERY_M; }
  }
  await prepare(pts.map(([p]) => p), { fetchImpl });
  const runs = [];
  for (const [[x, y], s] of pts) {
    const cc = countryNow(x, y) || runs[runs.length - 1]?.cc || null;
    if (!cc) continue;
    const last = runs[runs.length - 1];
    if (last && last.cc === cc) last.toS = s;
    else {
      if (last) last.toS = s;
      runs.push({ cc, fromS: s, toS: s });
    }
  }
  // Short stretches join their neighbours.
  const out = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (last && (r.toS - r.fromS < NOISE_M) && runs.indexOf(r) < runs.length - 1) { last.toS = r.toS; continue; }
    if (last && last.cc === r.cc) { last.toS = r.toS; continue; }
    out.push({ ...r });
  }
  if (out.length) { out[0].fromS = 0; out[out.length - 1].toS = cum[cum.length - 1]; }
  return out;
}

// The country at a point along the route, from countriesAlong's stretches.
export function countryAtS(stretches, s) {
  for (const r of stretches || []) if (s >= r.fromS && s <= r.toS) return r.cc;
  return stretches?.length ? stretches[stretches.length - 1].cc : null;
}
