// What kind of road the route goes along, from OpenStreetMap: unlit stretches,
// for a drive after dark, and narrow ones, where two cars can't always pass.
// And the mosques beside it, for the traffic at Friday prayers. Asked once per
// route, along it. Only what's mapped is known: nothing found isn't "all lit".

import { angleDiff, bearing } from './geo.js';
import { pointAt } from './motion.js';
import { samplePoints } from './cameras.js';
import { overpass, placeOnRoute } from './places.js';
import { toSegment } from './roadlines.js';
import { sunPosition } from './glare.js';
import { timeBetween, roadOver } from './routing.js';
import { CONFIG } from './config.js';
import { readableName } from './thai.js';

const NEAR_M = 30;             // asked for generously, then matched properly here
const MOSQUE_NEAR_M = 80;      // a mosque this close, its cars are on your road
const MARKET_NEAR_M = 60;      // a market this close is on the road, or its cars are
const DRIVEN = '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track|road)(_link)?$';

export function roadwaysQuery(points, { mosques = false, markets = false } = {}) {
  const line = points.map(([lng, lat]) => `${lat.toFixed(5)},${lng.toFixed(5)}`).join(',');
  const way = (filter) => `way["highway"~"${DRIVEN}"]${filter}(around:${NEAR_M},${line});`;
  const ways = [way('["lit"="no"]'), way('["width"]'), way('["lanes"="1"]'), way('["narrow"="yes"]'), `way["highway"="track"](around:${NEAR_M},${line});`].join('');
  let q = `[out:json][timeout:25];(${ways})->.w;.w out tags geom 3000;`;
  if (mosques) q += `nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${MOSQUE_NEAR_M},${line});out tags center 300;`;
  if (markets) q += `nwr["amenity"="marketplace"](around:${MARKET_NEAR_M},${line});out tags center 100;`;
  return q;
}

// "3.5", "3,5 m", "4 metres": metres, or null (feet and the like are left out).
export function widthOf(v) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?)?\s*$/i.exec(v || '');
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

const isOneway = (tags) => ['yes', '1', '-1'].includes(tags.oneway) || /^motorway/.test(tags.highway) || /_link$/.test(tags.highway);

// Too narrow for two cars to pass with ease.
export function isNarrow(tags = {}) {
  if (tags.highway === 'service' && ['parking_aisle', 'driveway', 'drive-through'].includes(tags.service)) return false;
  if (tags.narrow === 'yes' || tags.highway === 'track') return true;
  const w = widthOf(tags.width);
  if (w != null) return w < (isOneway(tags) ? 3 : 4);
  return tags.lanes === '1' && !isOneway(tags) && !/^(motorway|trunk|primary)/.test(tags.highway) && tags.highway !== 'service';
}

export const isUnlit = (tags = {}) => tags.lit === 'no';

// { roads: [{ id, name, tags, lines }], mosques: [{ id, lng, lat, name }], markets: [{ id, lng, lat, name, hours }] }
export function parseRoadways(json) {
  const roads = [], mosques = [], markets = [];
  for (const el of json?.elements || []) {
    const tags = el.tags || {};
    if (tags.amenity === 'marketplace') {
      const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
      if (Number.isFinite(lat) && Number.isFinite(lng) && tags.opening_hours) markets.push({ id: `${el.type}/${el.id}`, lng, lat, name: readableName(tags.name || '', tags['name:en']), hours: tags.opening_hours });
      continue;
    }
    if (tags.amenity === 'place_of_worship') {
      const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
      if (Number.isFinite(lat) && Number.isFinite(lng)) mosques.push({ id: `${el.type}/${el.id}`, lng, lat, name: readableName(tags.name || '', tags['name:en']) });
      continue;
    }
    if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
    const line = el.geometry.filter((g) => Number.isFinite(g?.lat) && Number.isFinite(g?.lon)).map((g) => [g.lon, g.lat]);
    if (line.length >= 2) roads.push({ id: `way/${el.id}`, name: tags.name || tags.ref || '', tags, lines: [line] });
  }
  return { roads, mosques, markets };
}

/* ---------- The stretches of route along such roads ---------- */

const CELL = 0.002;   // degrees, about 220 m: segments filed by where they are
const cellOf = (lng, lat) => `${Math.floor(lat / CELL)}:${Math.floor(lng / CELL)}`;

function indexSegments(roads) {
  const grid = new Map();
  for (const road of roads) {
    for (const line of road.lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i];
        const seg = { road, a, b, way: bearing(a, b) };
        const x0 = Math.floor(Math.min(a[0], b[0]) / CELL), x1 = Math.floor(Math.max(a[0], b[0]) / CELL);
        const y0 = Math.floor(Math.min(a[1], b[1]) / CELL), y1 = Math.floor(Math.max(a[1], b[1]) / CELL);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) continue;   // something odd: a line across the map
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const k = `${y}:${x}`;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(seg);
        }
      }
    }
  }
  return grid;
}

// The road under a point on the route, going along it (either way): or null.
function roadUnder(grid, p, heading, within) {
  let best = null, bestD = within;
  const y = Math.floor(p[1] / CELL), x = Math.floor(p[0] / CELL);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    for (const seg of grid.get(`${y + dy}:${x + dx}`) || []) {
      const turn = angleDiff(seg.way, heading);
      if (turn > 30 && turn < 150) continue;
      const d = toSegment(p, seg.a, seg.b);
      if (d <= bestD) { bestD = d; best = seg.road; }
    }
  }
  return best;
}

// The stretches of a route along the roads `pick` chooses: [{ from, to, name }].
export function stretchesOn(route, roads, pick, { step = 25, within = 12, least = 50 } = {}) {
  const chosen = roads.filter((r) => pick(r.tags || {}));
  if (!chosen.length || !(route?.length > 0)) return [];
  const grid = indexSegments(chosen);
  const out = [];
  let cur = null;
  for (let s = 0; s <= route.length; s += step) {
    const p = pointAt(route, s);
    const q = pointAt(route, Math.min(route.length, s + step));
    if (p[0] === q[0] && p[1] === q[1]) continue;
    const road = roadUnder(grid, p, bearing(p, q), within);
    if (!road) continue;
    if (cur && s - cur.to <= step * 2) cur.to = s;
    else { cur = { from: s, to: s, name: road.name }; out.push(cur); }
  }
  return out.filter((x) => x.to - x.from >= least);
}

export const metresOf = (list) => list.reduce((sum, x) => sum + (x.to - x.from), 0);

// The longest, and the road most of them are on.
export function summarise(route, list) {
  if (!list.length) return null;
  const longest = list.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  return { metres: metresOf(list), count: list.length, longest, road: roadOver(route, longest.from, longest.to) || longest.name || '' };
}

/* ---------- After dark ---------- */

const DARK_SUN = -4;   // degrees: a few minutes after sunset, the road's dark

// The unlit stretches you'd drive in the dark, leaving at `leave`, each with
// when you'd get to it.
export function inTheDark(route, list, leave) {
  return list.map((x) => {
    const mid = (x.from + x.to) / 2;
    const [lng, lat] = pointAt(route, mid);
    const at = leave + timeBetween(route, 0, x.from) * 1000;
    const atMid = leave + timeBetween(route, 0, mid) * 1000;
    return { ...x, at, dark: sunPosition(atMid, lat, lng).elevation < DARK_SUN };
  }).filter((x) => x.dark);
}

export const DARK_PLAN_M = 2000;   // worth a word in the plan
export const DARK_SAY_M = 1500;    // a stretch this long is said as you come to it
export const NARROW_PLAN_M = 200;

/* ---------- Friday prayers ---------- */

// Mosques beside the route (not the surau, where Friday prayers aren't usually
// held): [{ along, name }].
export function mosquesOn(route, mosques) {
  const out = [];
  for (const m of mosques || []) {
    if (/^surau\b/i.test(m.name)) continue;
    const where = placeOnRoute(route, m, 0);
    if (!where || where.off > MOSQUE_NEAR_M) continue;
    if (out.some((x) => Math.abs(x.along - where.along) < 150)) continue;
    out.push({ along: where.along, name: m.name, id: m.id });
  }
  return out.sort((a, b) => a.along - b.along);
}

const MYT = 8 * 3600e3;
export const isFriday = (ms) => new Date(ms + MYT).getUTCDay() === 5;

// The roads round a mosque are busy from a little before Zohor on a Friday
// until well after the prayers end.
export const JUMAAT_BEFORE_MS = 25 * 60000;
export const JUMAAT_AFTER_MS = 75 * 60000;
export const jumaatWindow = (zohor) => ({ from: zohor - JUMAAT_BEFORE_MS, to: zohor + JUMAAT_AFTER_MS });

// The mosques you'd pass while it's busy: [{ along, name, at }]. `zohorOn(ms)`
// gives that day's Zohor (from JAKIM's times, or near enough).
export function mosquesAtPrayers(route, list, leave, zohorOn) {
  return list.map((m) => ({ ...m, at: leave + timeBetween(route, 0, m.along) * 1000 })).filter((m) => {
    if (!isFriday(m.at)) return false;
    const zohor = zohorOn(m.at);
    if (!Number.isFinite(zohor)) return false;
    const w = jumaatWindow(zohor);
    return m.at >= w.from && m.at <= w.to;
  });
}

// Whether a trip from `leave` to `arrive` might meet Friday prayers at all.
export function mayMeetJumaat(leave, arrive, zohorOn) {
  for (let t = leave; t <= arrive + 60000; t += 15 * 60000) {
    if (!isFriday(t)) continue;
    const zohor = zohorOn(Math.min(t, arrive));
    if (!Number.isFinite(zohor)) continue;
    const w = jumaatWindow(zohor);
    if (arrive >= w.from && leave <= w.to) return true;
  }
  return false;
}

/* ---------- Pasar malam on the way ---------- */

// Whether a trip is in the evening at all, when night markets are on.
export function mayMeetMarket(leave, arrive) {
  for (let t = leave; t <= arrive + 60000; t += 15 * 60000) {
    const h = new Date(Math.min(t, arrive) + MYT).getUTCHours();
    if (h >= 16) return true;
  }
  return false;
}

// The markets beside the route that are on when you'd pass: [{ along, name, at }].
// `openAt(hours, ms)` says whether its hours have it open then.
export function marketsOnWay(route, markets, leave, openAt) {
  const out = [];
  for (const m of markets || []) {
    const where = placeOnRoute(route, m, 0);
    if (!where || where.off > MARKET_NEAR_M) continue;
    const at = leave + timeBetween(route, 0, where.along) * 1000;
    if (!openAt(m.hours, at)) continue;
    if (out.some((x) => Math.abs(x.along - where.along) < 200)) continue;
    out.push({ along: where.along, name: m.name, at, road: roadOver(route, Math.max(0, where.along - 300), Math.min(route.length, where.along + 300)) });
  }
  return out.sort((a, b) => a.along - b.along);
}

/* ---------- Asking ---------- */

export async function fetchRoadways(route, { mosques = false, markets = false, signal, fetchImpl, servers = CONFIG.overpass } = {}) {
  const json = await overpass(roadwaysQuery(samplePoints(route), { mosques, markets }), { signal, fetchImpl, servers });
  if (!json) throw new Error('no server answered');
  return parseRoadways(json);
}
