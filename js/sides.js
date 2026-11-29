// Which side of the road traffic keeps to, along a route. Malaysia, Singapore,
// Brunei and Thailand keep left; Laos, Cambodia, Myanmar, Vietnam and most of
// the world keep right. Where a route goes over from one to the other (at the
// Friendship Bridge into Laos, say) it's said before and at the border, and on
// the far side the R&Rs you can turn into, the turns that cross the traffic and
// a new driver's reminders are the other way round.
//
// Which side comes from data/sides/ (see scripts/sides-data.mjs): the world in
// 10° squares, each with land keeping left having every country's outline in it,
// marked by side; anywhere else keeps right. Asked for only when a route leaves
// Malaysia, Singapore and Brunei (which all keep left), and only the squares the
// route goes through.
import { keptCover } from './kept-area.js';

const DIR = './data/sides/';
const TILE = 10;
const LOOK_EVERY_M = 2000;
const NOISE_M = 5000;      // a stretch shorter than this, on an outline drawn to a kilometre, is the other side's
const NEAR = 0.03;          // about 3 km: a coast road, a bridge, a border drawn roughly

const parse = (json) => (json?.outlines || []).map(({ cc, side, rings }) => ({
  cc,
  side: side === 'right' ? 'right' : 'left',
  rings: (rings || []).filter((r) => r.length >= 8).map((r) => {
    let w = 180, s = 90, e = -180, n = -90;
    for (let i = 0; i < r.length; i += 2) { w = Math.min(w, r[i]); e = Math.max(e, r[i]); s = Math.min(s, r[i + 1]); n = Math.max(n, r[i + 1]); }
    return { r, box: [w, s, e, n] };
  }),
}));

export const tileKey = (lng, lat) => `${Math.floor((lng + 180) / TILE)}_${Math.floor((lat + 90) / TILE)}`;

let index = null;
const tiles = new Map();
function getJson(url, fetchImpl) {
  return fetchImpl(url).then((res) => {
    if (!res.ok) throw new Error(`sides ${res.status}`);
    return res.json();
  });
}
// The squares with land keeping left (a Set of keys).
export function loadSides({ fetchImpl = (...a) => fetch(...a) } = {}) {
  index ||= getJson(`${DIR}index.json`, fetchImpl)
    .then((json) => {
      if (!Array.isArray(json?.tiles) || !json.tiles.length) throw new Error('no squares');
      return new Set(json.tiles);
    })
    .catch((err) => { index = null; throw err; });
  return index;
}
// One square's outlines, once.
function loadTile(key, fetchImpl) {
  if (!tiles.has(key)) {
    tiles.set(key, getJson(`${DIR}${key}.json`, fetchImpl).then(parse).catch((err) => { tiles.delete(key); throw err; }));
  }
  return tiles.get(key);
}
export const forgetSides = () => { index = null; tiles.clear(); };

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

// The country keeping left that this point is in (or within about 3 km of,
// for a coast road or a bridge), or null. Within a country keeping right, null.
export function leftCountryAt(shapes, lng, lat) {
  const inside = shapes.find((sh) => inRings(sh.rings, lng, lat));
  if (inside) return inside.side === 'left' ? inside.cc : null;
  for (const p of [[NEAR, 0], [-NEAR, 0], [0, NEAR], [0, -NEAR]]) {
    const hit = shapes.find((sh) => sh.side === 'left' && inRings(sh.rings, lng + p[0], lat + p[1]));
    if (hit) return hit.cc;
  }
  return null;
}

// Points along the route about every 2 km, and its end: [{ s, lng, lat }].
function looksAlong(route) {
  const { coords, cum } = route;
  const out = [];
  let next = 0;
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] < next && i !== coords.length - 1) continue;
    next = cum[i] + LOOK_EVERY_M;
    out.push({ s: cum[i], lng: coords[i][0], lat: coords[i][1] });
  }
  return out;
}

// Each stretch of the route by the side traffic keeps to: [{ from, to, side }]
// in metres along it. `shapesAt(lng, lat)` gives the outlines for where a point
// is (null where there's no land keeping left); `covered` is keptCover's test
// (Malaysia, Singapore and Brunei, all keeping left, without the outlines).
export function routeSides(route, shapesAt, covered) {
  const looks = looksAlong(route).map(({ s, lng, lat }) => {
    if (covered?.(lng, lat)) return { s, side: 'left' };
    const shapes = shapesAt(lng, lat);
    return { s, side: shapes && leftCountryAt(shapes, lng, lat) ? 'left' : 'right' };
  });
  const spans = [];
  for (const { s, side } of looks) {
    const last = spans.at(-1);
    if (last && last.side === side) last.to = s;
    else spans.push({ from: last ? last.to : 0, to: s, side });
  }
  if (spans.length) spans.at(-1).to = route.length;
  // A short stretch either way is the outline's roughness, not a border.
  for (let i = 1; i < spans.length - 1; i++) {
    if (spans[i].to - spans[i].from < NOISE_M && spans[i - 1].side === spans[i + 1].side) {
      spans[i - 1].to = spans[i + 1].to;
      spans.splice(i, 2);
      i--;
    }
  }
  return spans;
}

// The side traffic keeps to at `s` along the route: 'left' unless known otherwise.
export function sideAt(route, s) {
  const spans = route?.sides;
  if (!spans?.length) return 'left';
  return (spans.find((x) => s >= x.from && s < x.to) || spans.at(-1)).side;
}

// The far side of the road at `s`: what's on it is for the traffic the other way.
export const farSide = (route, s) => (sideAt(route, s) === 'left' ? 'right' : 'left');

// Where the route goes over from one side to the other: [{ s, side }].
export const sideChanges = (route) => (route?.sides || []).slice(1).map((x) => ({ s: x.from, side: x.side }));

// Works out route.sides, once: at once for a route within Malaysia, Singapore and
// Brunei; otherwise from the outlines. Resolves to the spans, or null if they
// can't be had (then it's taken as keeping left all the way, as before).
export async function findSides(route, { fetchImpl } = {}) {
  if (route.sides) return route.sides;
  const covered = await keptCover(fetchImpl ? { fetchImpl } : {}).catch(() => null);
  const { coords } = route;
  const step = Math.max(1, Math.floor(coords.length / 400));
  const home = covered && coords.every(([lng, lat], i) => i % step !== 0 || covered(lng, lat));
  if (home) return (route.sides = [{ from: 0, to: route.length, side: 'left' }]);
  const listed = await loadSides(fetchImpl ? { fetchImpl } : {}).catch(() => null);
  if (!listed) return null;
  // The squares the route goes through that have land keeping left.
  const keys = [...new Set(looksAlong(route).filter((p) => !covered?.(p.lng, p.lat)).map((p) => tileKey(p.lng, p.lat)))].filter((k) => listed.has(k));
  const loaded = new Map();
  try {
    await Promise.all(keys.map(async (k) => loaded.set(k, await loadTile(k, fetchImpl || ((...a) => fetch(...a))))));
  } catch {
    return null;
  }
  return (route.sides = routeSides(route, (lng, lat) => loaded.get(tileKey(lng, lat)) || null, covered));
}

// Said before the place where the side changes, and at it: { change, kind: 'before' | 'now', ahead }.
const BEFORE_M = 20000;
const NOW_M = 400;
export function sideAhead(route, s) {
  for (const change of sideChanges(route)) {
    const ahead = change.s - s;
    if (ahead < -1500) continue;
    if (ahead <= NOW_M) return { change, kind: 'now', ahead: Math.max(0, ahead) };
    if (ahead <= BEFORE_M) return { change, kind: 'before', ahead };
    return null;
  }
  return null;
}
