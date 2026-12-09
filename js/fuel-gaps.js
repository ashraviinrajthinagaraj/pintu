// Long stretches of a route with no fuel station mapped near it: across the
// Saudi desert, the Australian outback, northern Uganda, the steppe. Said in
// the plan ("No fuel mapped for 230 km after the Aldrees at km 120"), and as
// you reach the last station before one ("Last fuel for 230 km").
// From OpenStreetMap (© OpenStreetMap contributors, ODbL), asked a stretch of
// road at a time; a stretch whose answer didn't come leaves the whole route
// unsaid, so a gap is never just a server that didn't answer. Only what's
// mapped: a station nobody has mapped isn't known, so it's "no fuel mapped".
import { placeOnRoute } from './places.js';

export const GAP_M = 100000;      // this long without a station is worth saying
export const FROM_M = 120000;     // only routes at least this long are asked about
export const NEAR_M = 1500;       // a station this close to the road is on it
export const PAD_M = 1700;
export const SAY_AHEAD_M = 5000;  // the last station is mentioned this far before it
export const SAY_AT_START_M = 2000;

export const fuelQuery = (box, line) => `[out:json][timeout:25];nwr["amenity"="fuel"](around:${NEAR_M},${line.map(([lng, lat]) => `${lat.toFixed(5)},${lng.toFixed(5)}`).join(',')});out center tags 500;`;

// Stations open to anyone, from Overpass's answer.
export function parseFuel(elements) {
  const out = [];
  for (const el of elements || []) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (/^(private|no|customers)$/.test(tags.access || '') || tags.disused === 'yes' || tags['disused:amenity']) continue;
    // A station only for gas (CNG, LPG) or lorries' diesel isn't a fill-up for a car.
    if (tags['fuel:octane_95'] === 'no' && tags['fuel:diesel'] === 'no') continue;
    out.push({ id: `${el.type}/${el.id}`, lat, lng, name: tags.brand || tags.name || '' });
  }
  return out;
}

// Those by the road, in order along it.
export function fuelOnRoute(route, stations) {
  const out = [];
  for (const st of stations) {
    const where = placeOnRoute(route, st, 0);
    if (!where || where.off > NEAR_M) continue;
    out.push({ ...st, along: where.along });
  }
  return out.sort((a, b) => a.along - b.along);
}

// The stretches of GAP_M or more with none: { fromS, toS, after } where
// `after` is the station it starts at (null from the start of the route).
// One that runs to the end of the route is kept too: you'll need fuel to come
// back, or to go on.
export function fuelGaps(placed, length) {
  const gaps = [];
  let from = 0, after = null;
  for (const st of [...placed, { along: length, end: true }]) {
    if (st.along - from >= GAP_M) gaps.push({ fromS: from, toS: st.along, after, toEnd: !!st.end });
    if (!st.end) { from = st.along; after = st; }
  }
  return gaps;
}

// A gap whose last station is close ahead (or the route starts with one).
export function gapAhead(gaps, s) {
  for (const g of gaps || []) {
    const ahead = g.fromS - s;
    if (!g.after && s < g.fromS + SAY_AT_START_M) return { gap: g, ahead: 0 };
    if (g.after && ahead >= -200 && ahead <= SAY_AHEAD_M) return { gap: g, ahead: Math.max(0, ahead) };
  }
  return null;
}
