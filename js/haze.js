// Haze on the way: the air along a drive and where it ends, from the
// Department of Environment's readings (APIMS), as the user's own Malaysia IPU
// dashboard publishes them each hour (a small file of the latest reading at each
// station, https://github.com/ashraviinrajthinagaraj/malaysia-ipu). Pintu says
// something only on an unhealthy day: where it's worst, how bad, and what to
// do (windows up and the air on recirculate; a mask on a motorbike).
import { haversine, projectOnSegment } from './geo.js';
import { timeBetween } from './routing.js';

export const HAZE_URL = 'https://ashraviinrajthinagaraj.github.io/malaysia-ipu/data/readings.json';
export const STALE_MS = 3 * 3600e3;       // older readings than this: nothing said
export const NEAR_ROUTE_M = 15000;        // a station this near the road reads its air
export const NEAR_END_M = 30000;          // and this near where you're going
export const UNHEALTHY = 101;             // DOE's "Tidak sihat" begins here
export const SAY_AHEAD_M = 8000;          // said this far before

// DOE's bands for the API (IPU).
export function band(api) {
  if (!Number.isFinite(api)) return null;
  if (api <= 50) return 'good';
  if (api <= 100) return 'moderate';
  if (api <= 200) return 'unhealthy';
  if (api <= 300) return 'veryUnhealthy';
  return 'hazardous';
}

// The stations with a reading recent enough to go by: [{ id, name, state, lng, lat, api, at }].
export function readingsOf(json, now = Date.now()) {
  if (json?.schema !== 1 || !Array.isArray(json.stations)) return null;
  const when = Date.parse(json.observation_time);
  if (!Number.isFinite(when) || now - when > STALE_MS) return null;
  return json.stations
    .map((s) => ({ id: s.id, name: s.name, state: s.state, lng: +s.lon, lat: +s.lat, api: +s.api, at: Date.parse(s.time) }))
    .filter((s) => Number.isFinite(s.lng) && Number.isFinite(s.lat) && Number.isFinite(s.api) && Number.isFinite(s.at) && now - s.at <= STALE_MS);
}

let cached = null;
// The latest readings, fetched at most every 20 minutes.
export async function loadHaze({ fetchImpl = globalThis.fetch, url = HAZE_URL, now = Date.now() } = {}) {
  if (cached && now - cached.at < 20 * 60e3) return cached.stations;
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`${res.status}`);
  const stations = readingsOf(await res.json(), now);
  cached = { at: now, stations };
  return stations;
}
export const clearHaze = () => { cached = null; };

// Where each station near the road is along it: [{ station, s, off }], in order.
export function stationsOnRoute(route, stations, near = NEAR_ROUTE_M) {
  const { coords, cum } = route || {};
  if (!coords?.length || !stations?.length) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of coords) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const pad = near / 90000;
  const out = [];
  for (const st of stations) {
    if (st.lng < x0 - pad || st.lng > x1 + pad || st.lat < y0 - pad || st.lat > y1 + pad) continue;
    const p = [st.lng, st.lat];
    let best = null;
    for (let i = 1; i < coords.length; i++) {
      const hit = projectOnSegment(p, coords[i - 1], coords[i]);
      if (!best || hit.dist < best.dist) best = { dist: hit.dist, s: cum[i - 1] + hit.t * (cum[i] - cum[i - 1]) };
    }
    if (best && best.dist <= near) out.push({ station: st, s: best.s, off: best.dist });
  }
  return out.sort((a, b) => a.s - b.s);
}

// The air on a drive: the worst along it, and where it ends. `bad` when either
// is unhealthy or worse; null with nothing to go by.
export function hazeOn(route, stations) {
  if (!route?.coords?.length || !stations?.length) return null;
  const along = stationsOnRoute(route, stations);
  const end = route.coords.at(-1);
  let atEnd = null, endM = NEAR_END_M;
  for (const st of stations) {
    const m = haversine(end, [st.lng, st.lat]);
    if (m < endM) { endM = m; atEnd = st; }
  }
  if (!along.length && !atEnd) return null;
  const worst = along.reduce((w, x) => (!w || x.station.api > w.station.api ? x : w), null);
  const bad = (worst && worst.station.api >= UNHEALTHY) || (atEnd && atEnd.api >= UNHEALTHY);
  // The stretch that's unhealthy: from the first such station to the last.
  const unhealthy = along.filter((x) => x.station.api >= UNHEALTHY);
  return {
    along, worst, end: atEnd, bad: !!bad,
    from: unhealthy[0]?.s ?? null, to: unhealthy.at(-1)?.s ?? null,
    inS: unhealthy.length ? timeBetween(route, 0, unhealthy[0].s) : null,
  };
}

// While driving: the unhealthy air coming up, once, a few kilometres before.
export function hazeAhead(haze, s) {
  const next = haze?.along?.find((x) => x.station.api >= UNHEALTHY && x.s - s > -2000);
  if (!next) return null;
  const ahead = next.s - s;
  return ahead <= SAY_AHEAD_M ? { station: next.station, ahead: Math.max(0, ahead) } : null;
}
