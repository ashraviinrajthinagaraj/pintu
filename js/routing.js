import { CONFIG } from './config.js';
import { countUse, overCap } from './usage.js';
import { cumulative, decodePolyline, encodePolyline } from './geo.js';
import { roadNames } from './instructions.js';
import { climbOf } from './eco.js';
import { retimeForHiking } from './hike.js';
import { CALM_PENALTY } from './calm.js';
import { LIMIT_M, MAX_PIECES, PIECE_SHARE, candidatesAround, crowAlong, joinTrips, planPieces, pullBack, roadsFound, spurBase } from './long-trip.js';

const MIN_GAP_MS = 1200;   // the public routing servers ask for about one call a second
const TIMEOUT_MS = 15000;
const PIECE_TIMEOUT_MS = 45000;   // a piece of a long trip is a lot to work out

export class RouteError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

const skipped = new Set();
const lastCall = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function resetRouting() { skipped.clear(); lastCall.clear(); }

let nextRouteId = 1;
// A fresh id for a route made elsewhere (a saved trail, a file), unlike any here.
export const takeRouteId = () => nextRouteId++;

const COSTING = { car: 'auto', motorcycle: 'motorcycle', bicycle: 'bicycle', walk: 'pedestrian' };

function buildBody({ from, to, stops = [], through = [], mode, avoidTolls, heading, arriveHeading, alternates, id, hiking = false, wheelchair = false, lit = false, calm = false, exclude = [], scenic = false }) {
  const start = { lat: from.lat, lon: from.lng, type: 'break' };
  if (heading != null) { start.heading = Math.round(heading); start.heading_tolerance = 45; }
  // Points to pass on the way without stopping, facing the way the road goes,
  // so a point on a highway isn't taken as the road beside it.
  const via = through.map((p) => ({ lat: p.lat, lon: p.lng, type: 'through', ...(p.heading != null ? { heading: Math.round(p.heading), heading_tolerance: 60 } : {}) }));
  const body = {
    locations: [
      start,
      ...via,
      ...stops.map((p) => ({ lat: p.lat, lon: p.lng, type: 'break' })),
      // Arriving the way the road goes on (a long trip broken there, see long-trip.js).
      { lat: to.lat, lon: to.lng, type: 'break', ...(arriveHeading != null ? { heading: Math.round(arriveHeading), heading_tolerance: 45 } : {}) },
    ],
    costing: COSTING[mode] || 'auto',
    units: 'kilometers',
    language: 'en-GB',
    turn_lanes: true,
  };
  // Heights every 100 m, for the hills that cost fuel, or legs.
  body.elevation_interval = 100;
  // A town bike, kept to quieter roads and paths where it can be, and spared the worst hills.
  if (mode === 'bicycle') body.costing_options = { bicycle: { bicycle_type: 'Hybrid', use_roads: 0.25, use_hills: 0.3 } };
  // Hiking: any trail but the alpine ones (the routing server keeps a walk to
  // easy paths otherwise), hills welcome, and a height every 30 m to draw the
  // climb and time it.
  if (mode === 'walk' && hiking) {
    body.costing_options = { pedestrian: { max_hiking_difficulty: 4, use_hills: 1 } };
    body.elevation_interval = 30;
  } else if (mode === 'walk' && (wheelchair || lit)) {
    // In a wheelchair: no steps, and a wheelchair's pace. After dark: lit streets where there are some.
    body.costing_options = { pedestrian: { ...(wheelchair ? { type: 'wheelchair' } : {}), ...(lit ? { use_lit: 1 } : {}) } };
  }
  // Valhalla can't offer alternatives once a route has stops.
  if (alternates && !stops.length && !through.length) body.alternates = alternates;
  if (mode === 'car' && avoidTolls) body.costing_options = { auto: { use_tolls: 0 } };
  // A new driver: fewer changes of road, so fewer turns (see calm.js).
  if (calm && (mode === 'car' || mode === 'motorcycle')) {
    const costing = COSTING[mode];
    body.costing_options = { ...body.costing_options, [costing]: { ...body.costing_options?.[costing], maneuver_penalty: CALM_PENALTY } };
  }
  // The back roads: kept off expressways and highways where there's another way.
  if (scenic && (mode === 'car' || mode === 'motorcycle')) {
    const costing = COSTING[mode];
    body.costing_options = { ...body.costing_options, [costing]: { ...body.costing_options?.[costing], use_highways: 0 } };
  }
  // Roads to avoid (see avoid.js): points along them to keep off, driving.
  if (exclude?.length && (mode === 'car' || mode === 'motorcycle')) body.exclude_locations = exclude.slice(0, 50).map(([lng, lat]) => ({ lat, lon: lng }));
  // Valhalla hands this back untouched: a label for which question this was.
  if (id) body.id = id;
  return body;
}

async function call(provider, body, outerSignal, fetchImpl, url = provider.url, ms = TIMEOUT_MS) {
  const wait = (lastCall.get(provider.name) || 0) + MIN_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall.set(provider.name, Date.now());

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const onOuter = () => ctrl.abort();
  outerSignal?.addEventListener('abort', onOuter);
  try {
    if (provider.method === 'GET') {
      return await fetchImpl(`${url}?json=${encodeURIComponent(JSON.stringify(body))}`, { signal: ctrl.signal });
    }
    return await fetchImpl(url, {
      method: 'POST',
      // Pintu's own server takes plain text, which a page can send without asking first.
      headers: { 'Content-Type': provider.plain ? 'text/plain' : 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', onOuter);
  }
}

// The usual route planners, then TomTom through Pintu's server as a backup
// for when they're down or busy.
export function routeProviders() {
  const backup = CONFIG.server ? [{ name: 'tomtom', url: `${CONFIG.server}/route`, method: 'POST', plain: true }] : [];
  return [...CONFIG.routing, ...backup];
}

export async function fetchRoutes(opts, more = {}) {
  if (!opts.exclude?.length || (opts.mode !== 'car' && opts.mode !== 'motorcycle')) return fetchRoutesNow(opts, more);
  try {
    return await fetchRoutesNow(opts, more);
  } catch (err) {
    // The roads to avoid can't all be got round (the place you're going is on
    // one): the way there anyway, marked so.
    if (err?.code !== 'no_route') throw err;
    const routes = await fetchRoutesNow({ ...opts, exclude: [] }, more);
    for (const r of routes) r.avoidFailed = true;
    return routes;
  }
}

async function fetchRoutesNow(opts, { fetchImpl = (...a) => fetch(...a), providers = routeProviders() } = {}) {
  const body = buildBody(opts);
  let lastError = new RouteError('offline');

  for (const provider of providers) {
    if (skipped.has(provider.name)) continue;
    // The backup counts against the shared TomTom allowance.
    if (provider.plain) {
      if (overCap()) continue;
      countUse();
    }
    let res;
    try {
      res = await call(provider, body, opts.signal, fetchImpl);
    } catch (err) {
      if (opts.signal?.aborted) throw new RouteError('cancelled');
      lastError = new RouteError('offline', err.message);
      continue;
    }
    if (res.ok) {
      const data = await res.json();
      const routes = parseResponse(data);
      if (!routes.length) { lastError = new RouteError('no_route'); continue; }
      return finish(routes, provider, opts);
    }
    // Not set up for this site. Don't ask again until the app next opens.
    if (res.status === 401 || res.status === 403) { skipped.add(provider.name); continue; }
    if (res.status === 429 || res.status >= 500) { lastError = new RouteError('busy'); continue; }

    // The server understood but there's no way through. Asking another won't help.
    let info = {};
    try { info = await res.json(); } catch { /* not JSON */ }
    // Too far to work out in one go: in pieces, joined.
    if (info.error_code === 154) {
      const { trip, pieces } = await fetchInPieces(opts, provider, providers, fetchImpl);
      const routes = parseResponse({ trip });
      if (!routes.length) throw new RouteError('no_route');
      routes[0].pieces = pieces;
      return finish(routes, provider, opts);
    }
    throw new RouteError('no_route', info.error);
  }
  throw lastError;
}

function finish(routes, provider, opts) {
  for (const r of routes) r.provider = provider.name;
  if (opts.mode === 'walk' && opts.hiking) routes.forEach(retimeForHiking);
  else if (opts.mode === 'walk') for (const r of routes) { r.lit = !!opts.lit; r.wheelchair = !!opts.wheelchair; }
  return routes;
}

/* ---------- A trip too long to work out in one go ---------- */

// One piece, as the server sends it (not yet made into a route).
async function pieceTrip(provider, opts, fetchImpl) {
  let res;
  try {
    res = await call(provider, buildBody(opts), opts.signal, fetchImpl, provider.url, PIECE_TIMEOUT_MS);
  } catch (err) {
    if (opts.signal?.aborted) throw new RouteError('cancelled');
    throw new RouteError('offline', err.message);
  }
  if (res.ok) {
    const data = await res.json();
    if (!data.trip?.legs?.length) throw new RouteError('no_route');
    return data.trip;
  }
  if (res.status === 429 || res.status >= 500 || res.status === 401 || res.status === 403) throw new RouteError('busy');
  let info = {};
  try { info = await res.json(); } catch { /* not JSON */ }
  throw new RouteError(info.error_code === 154 ? 'too_far' : 'no_route', info.error);
}

// Roads near a point the way is broken at, best first.
async function roadsNear(locator, point, opts, fetchImpl) {
  const candidates = candidatesAround(point);
  const body = { locations: candidates.map((c) => ({ lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) })), costing: COSTING[opts.mode] || 'auto', verbose: true };
  let res;
  try {
    res = await call(locator, body, opts.signal, fetchImpl, locator.locateUrl, PIECE_TIMEOUT_MS);
  } catch (err) {
    if (opts.signal?.aborted) throw new RouteError('cancelled');
    throw new RouteError('offline', err.message);
  }
  if (!res.ok) throw new RouteError(res.status === 429 || res.status >= 500 ? 'busy' : 'too_far');
  return roadsFound(candidates, await res.json());
}

// The trip in pieces, each within the server's limit, from one point on the
// road to the next, joined (see long-trip.js). → { trip, pieces }.
async function fetchInPieces(opts, provider, providers, fetchImpl) {
  const limit = LIMIT_M[opts.mode || 'car'];
  if (!limit || opts.through?.length) throw new RouteError('too_far');
  const pieces = planPieces([opts.from, ...(opts.stops || []), opts.to], limit * PIECE_SHARE);
  if (pieces.length < 2 || pieces.length > MAX_PIECES) throw new RouteError('too_far');
  const locator = [provider, ...providers].find((p) => p.locateUrl && !skipped.has(p.name));
  if (!locator) throw new RouteError('too_far');
  const room = limit * 0.97;
  const trips = [], split = [], starts = [], middles = [], ends = [];
  // A piece from `from` (with its heading, if it was a point the way was
  // broken at) to `to`, arriving the way the road goes on.
  const ask = (i, from, to) => pieceTrip(provider, {
    ...opts, from, to, stops: middles[i], through: [], alternates: 0,
    heading: i === 0 ? opts.heading : from.heading, arriveHeading: to.heading,
  }, fetchImpl);
  const fatal = (err) => ['cancelled', 'offline', 'busy'].includes(err.code);
  starts[0] = opts.from;
  for (let i = 0; i < pieces.length; i++) {
    opts.onProgress?.(i + 1, pieces.length);
    const piece = pieces[i];
    middles[i] = piece.slice(1, -1);
    const end = piece.at(-1);
    const next = pieces[i + 1]?.slice(1) || [];
    const roads = async () => (await roadsNear(locator, end, opts, fetchImpl))
      .filter((p) => crowAlong([starts[i], ...middles[i], p]) <= room && crowAlong([p, ...next]) <= room)
      .slice(0, 4);
    let failed = null;
    const attempt = async (tries) => {
      for (const e of tries) {
        try {
          trips[i] = await ask(i, starts[i], e);
          ends[i] = { lng: e.lng, lat: e.lat };
          return;
        } catch (err) {
          if (fatal(err)) throw err;
          failed = err;
        }
      }
    };
    // A town on the way, or else a road near the line; a town that can't be
    // reached (it happens), a road near it.
    await attempt(!end.split ? [end] : end.hub ? [end] : await roads());
    if (!trips[i] && end.hub) await attempt(await roads());
    if (!trips[i]) throw failed || new RouteError('no_route');
    if (i < pieces.length - 1) {
      split.push(!!end.split);
      starts[i + 1] = ends[i];
    }
    // The way broken at a town's centre or a road found near the line may not
    // be the way at all: through the town, or out to the road and back. Broken
    // instead where the way on leaves the way there (out and back), or else a
    // little short of it, so the way on can go round; both pieces asked for
    // again, and kept if quicker.
    if (i > 0 && split[i - 1]) {
      const base = spurBase(trips[i - 1], trips[i]) || pullBack(trips[i - 1]);
      if (base && crowAlong([starts[i - 1], ...middles[i - 1], base]) <= room && crowAlong([base, ...middles[i], ends[i]]) <= room) {
        try {
          const before = await ask(i - 1, starts[i - 1], base);
          const after = await ask(i, base, ends[i]);
          const time = (t) => t.summary?.time ?? Infinity;
          if (time(before) + time(after) < time(trips[i - 1]) + time(trips[i])) {
            trips[i - 1] = before;
            trips[i] = after;
            ends[i - 1] = base;
            starts[i] = base;
          }
        } catch (err) {
          if (fatal(err)) throw err;
        }
      }
    }
  }
  return { trip: joinTrips(trips, split), pieces: pieces.length };
}

// Seconds of driving from each of `points` to each other one, as rows and
// columns in the same order (or, given `targets`, from each of `points` to
// each of those): null where there's no way through.
export async function fetchDriveTimes(points, { fetchImpl = (...a) => fetch(...a), providers = CONFIG.routing, signal, mode = 'car', avoidTolls = false, targets } = {}) {
  // A heading, when given, keeps a point on the side of the road going that way.
  const where = (p) => (Number.isFinite(p.heading) ? { lat: p.lat, lon: p.lng, heading: p.heading, heading_tolerance: 45 } : { lat: p.lat, lon: p.lng });
  const locations = points.map(where);
  const columns = targets || points;
  const body = { sources: locations, targets: columns.map(where), costing: COSTING[mode] || 'auto' };
  if (mode === 'car' && avoidTolls) body.costing_options = { auto: { use_tolls: 0 } };
  for (const provider of providers) {
    if (skipped.has(provider.name) || !provider.matrixUrl) continue;
    let res;
    try {
      res = await call(provider, body, signal, fetchImpl, provider.matrixUrl);
    } catch (err) {
      if (signal?.aborted) throw new RouteError('cancelled');
      continue;
    }
    if (res.status === 401 || res.status === 403) { skipped.add(provider.name); continue; }
    if (!res.ok) continue;
    const json = await res.json();
    const rows = json.sources_to_targets;
    if (!Array.isArray(rows) || rows.length !== points.length) continue;
    return rows.map((row) => columns.map((_, j) => {
      const t = (row.find((c) => c.to_index === j) ?? row[j])?.time;
      return Number.isFinite(t) ? t : null;
    }));
  }
  throw new RouteError('offline');
}

// How many lanes each stretch of road has, for the next part of the route.
// A route only carries lane arrows at junctions that have them mapped. The road's
// lane count is mapped far more often, as is its speed limit, and asking for them
// separately keeps routes quick.
export async function fetchLaneCounts(route, fromS, toS, opts = {}) {
  return (await fetchRoadDetails(route, fromS, toS, opts)).counts;
}

export async function fetchRoadDetails(route, fromS, toS, { fetchImpl = (...a) => fetch(...a), providers = CONFIG.routing, signal, mode = 'car' } = {}) {
  const { coords, cum } = route;
  const part = [];
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] >= fromS && cum[i] <= toS) part.push(coords[i]);
    if (cum[i] > toS) break;
  }
  if (part.length < 2) return { counts: [], limits: [] };
  const start = cum[coords.indexOf(part[0])];
  const body = {
    encoded_polyline: encodePolyline(part),
    costing: mode === 'motorcycle' ? 'motorcycle' : 'auto',
    shape_match: 'edge_walk',
    filters: { attributes: ['edge.lane_count', 'edge.length', 'edge.speed_limit'], action: 'include' },
    directions_options: { units: 'kilometers' },
  };
  for (const provider of providers) {
    if (skipped.has(provider.name) || !provider.traceUrl) continue;
    let res;
    try {
      res = await call(provider, body, signal, fetchImpl, provider.traceUrl);
    } catch (err) {
      if (signal?.aborted) throw err;
      continue;
    }
    if (res.status === 401 || res.status === 403) { skipped.add(provider.name); continue; }
    if (!res.ok) continue;
    const json = await res.json();
    return { counts: parseLaneCounts(json, start), limits: parseSpeedLimits(json, start) };
  }
  throw new RouteError('offline');
}

// Unpaved stretches along a whole route (edge.unpaved, or a surface of dirt,
// gravel or worse), for the plan: after rain they can turn to mud a small car
// can't get through. Asked of the routing server's trace in one go, the line
// thinned to at most 1,500 points.
export const UNPAVED = new Set(['compacted', 'dirt', 'gravel', 'path', 'impassable']);
export async function fetchUnpaved(route, { fetchImpl = (...a) => fetch(...a), providers = CONFIG.routing, signal, mode = 'car' } = {}) {
  const step = Math.max(1, Math.ceil(route.coords.length / 1500));
  const part = route.coords.filter((_, i) => i % step === 0 || i === route.coords.length - 1);
  const body = {
    encoded_polyline: encodePolyline(part),
    costing: mode === 'motorcycle' ? 'motorcycle' : 'auto',
    shape_match: 'map_snap',
    filters: { attributes: ['edge.length', 'edge.unpaved', 'edge.surface'], action: 'include' },
    directions_options: { units: 'kilometers' },
  };
  for (const provider of providers) {
    if (skipped.has(provider.name) || !provider.traceUrl) continue;
    let res;
    try {
      res = await call(provider, body, signal, fetchImpl, provider.traceUrl);
    } catch (err) {
      if (signal?.aborted) throw err;
      continue;
    }
    if (res.status === 401 || res.status === 403) { skipped.add(provider.name); continue; }
    if (!res.ok) continue;
    return parseUnpaved(await res.json());
  }
  throw new RouteError('offline');
}
export function parseUnpaved(json) {
  const out = [];
  let s = 0;
  for (const edge of json.edges || []) {
    const len = (edge.length || 0) * 1000;
    if (len <= 0) continue;
    if (edge.unpaved === true || UNPAVED.has(edge.surface)) {
      const last = out[out.length - 1];
      if (last && last.to === s) last.to = s + len;
      else out.push({ from: s, to: s + len });
    }
    s += len;
  }
  return out;
}

export function parseLaneCounts(json, baseS = 0) {
  const out = [];
  let s = baseS;
  for (const edge of json.edges || []) {
    const len = (edge.length || 0) * 1000;
    if (len <= 0) continue;
    const count = Math.min(8, Math.max(1, edge.lane_count || 1));
    const last = out[out.length - 1];
    if (last && last.count === count) last.to = s + len;
    else out.push({ from: s, to: s + len, count });
    s += len;
  }
  return out;
}

// Only what's actually mapped. No limit shown is better than a guessed one.
export function parseSpeedLimits(json, baseS = 0) {
  const out = [];
  let s = baseS;
  for (const edge of json.edges || []) {
    const len = (edge.length || 0) * 1000;
    if (len <= 0) continue;
    const limit = Number(edge.speed_limit);
    if (limit >= 5 && limit <= 130) {
      const last = out[out.length - 1];
      if (last && last.limit === limit && last.to === s) last.to = s + len;
      else out.push({ from: s, to: s + len, limit });
    }
    s += len;
  }
  return out;
}

export function limitAt(segments, s) {
  for (const seg of segments || []) {
    if (s >= seg.from && s < seg.to) return seg.limit;
  }
  return null;
}

export function parseResponse(data) {
  const trips = [];
  if (data.trip) trips.push(data.trip);
  for (const alt of data.alternates || []) {
    const t = alt.trip || alt;
    if (t && t.legs) trips.push(t);
  }
  return trips.map(prepareTrip).filter(Boolean);
}

const DESTINATION_TYPES = new Set([4, 5, 6]);

// Joins a trip's legs into one line with one list of manoeuvres. Each stop
// splits a trip into legs, and each leg ends with its own "destination".
export function prepareTrip(trip) {
  const legs = trip.legs || [];
  if (!legs.length) return null;

  const coords = [];
  const maneuvers = [];
  const heights = [];
  for (let l = 0; l < legs.length; l++) {
    const leg = legs[l];
    if (!leg.shape || !leg.maneuvers || !leg.maneuvers.length) return null;
    if (Array.isArray(leg.elevation)) heights.push(...leg.elevation);
    const part = decodePolyline(leg.shape, 6);
    // Each leg starts where the last one ended, so that point is already there.
    const offset = coords.length ? coords.length - 1 : 0;
    coords.push(...(offset ? part.slice(1) : part));
    for (const m of leg.maneuvers) {
      maneuvers.push({
        ...m,
        begin_shape_index: (m.begin_shape_index ?? 0) + offset,
        end_shape_index: (m.end_shape_index ?? 0) + offset,
        isStop: l < legs.length - 1 && DESTINATION_TYPES.has(m.type),
      });
    }
  }
  if (coords.length < 2) return null;
  const cum = cumulative(coords);

  for (const m of maneuvers) m.beginDist = cum[Math.min(m.begin_shape_index, cum.length - 1)];

  // How long is left from the start of each manoeuvre to the end of the trip.
  let t = 0;
  for (let i = maneuvers.length - 1; i >= 0; i--) {
    t += maneuvers[i].time || 0;
    maneuvers[i].timeFromHere = t;
  }

  const summary = trip.summary || legs[0].summary || {};
  return {
    id: nextRouteId++,
    coords,
    cum,
    length: cum[cum.length - 1],
    maneuvers,
    time: summary.time ?? t,
    distanceKm: summary.length ?? cum[cum.length - 1] / 1000,
    hasToll: !!summary.has_toll || maneuvers.some((m) => m.toll),
    // A manoeuvre is marked if any of it is tolled, so this is a little generous.
    tollKm: maneuvers.reduce((km, m) => km + (m.toll ? m.length || 0 : 0), 0),
    hasHighway: !!summary.has_highway || maneuvers.some((m) => m.highway),
    hasFerry: !!summary.has_ferry || maneuvers.some((m) => m.ferry),
    via: mainRoads(maneuvers),
    // Metres climbed and come down, when the server sent heights, and the heights.
    climb: heights.length > 1 ? climbOf(heights) : null,
    heights: heights.length > 1 ? heights : null,
  };
}

// Seconds of driving between two points along a route.
export function timeBetween(route, fromS, toS) {
  const at = (s) => {
    const { maneuvers } = route;
    let i = 0;
    while (i < maneuvers.length - 1 && maneuvers[i + 1].beginDist <= s) i++;
    const m = maneuvers[i];
    const next = maneuvers[i + 1];
    const span = next ? next.beginDist - m.beginDist : 0;
    const done = span > 0 ? Math.min(1, (s - m.beginDist) / span) : 0;
    return route.time - m.timeFromHere + (m.time || 0) * done;
  };
  return Math.max(0, at(toS) - at(fromS));
}

// How far along the route you'd be after a given number of seconds.
export function distanceAfter(route, fromS, seconds) {
  let lo = fromS, hi = route.length;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (timeBetween(route, fromS, mid) < seconds) lo = mid; else hi = mid;
  }
  return hi;
}

// The road you're on for most of a stretch of a route, by name or number.
export function roadOver(route, from, to) {
  const totals = new Map();
  const ms = route.maneuvers || [];
  for (let i = 0; i < ms.length; i++) {
    const a = Math.max(from, ms[i].beginDist ?? 0);
    const b = Math.min(to, ms[i + 1]?.beginDist ?? route.length);
    if (b <= a) continue;
    const { name, ref } = roadNames(ms[i]);
    const label = name || ref;
    if (label) totals.set(label, (totals.get(label) || 0) + (b - a));
  }
  return [...totals.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || '';
}

// The road you spend the most distance on, to tell routes apart at a glance.
function mainRoads(maneuvers) {
  const totals = new Map();
  for (const m of maneuvers) {
    const { name, ref } = roadNames(m);
    const label = name || ref;
    if (label) totals.set(label, (totals.get(label) || 0) + (m.length || 0));
  }
  return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n);
}
