// The next buses and trains from a stop, from Transitous, as the boards at the
// station show them: each line, where it's going and when it leaves, live where
// the operator shares that. The page sends where the stop was tapped and its
// name; this finds Transitous's stop there, then asks for its departures. Both
// are light questions for Transitous (unlike planning a trip), and the stop is
// kept by Cloudflare for a day, so a station looked at often costs one question.
import { agent } from './transit.js';

export const STOPS_URL = 'https://api.transitous.org/api/v1/map/stops';
// Newest first; an older version is tried if the newer one isn't there.
export const TIMES_URLS = ['https://api.transitous.org/api/v6/stoptimes', 'https://api.transitous.org/api/v5/stoptimes'];
export const DAILY_LIMIT = 4000;
export const SHOW = 12;
const NEAR_M = 250;        // how far from the tap a stop may be
const BOX_DEG = 0.0025;    // the square searched about it, about 280 m each way

const num = (s, max) => {
  const n = Number(s);
  return Number.isFinite(n) && Math.abs(n) <= max && /^-?\d{1,3}(\.\d{1,8})?$/.test(String(s).trim()) ? n : null;
};

// What the page asked, or null if it doesn't make sense.
export function departuresAsk(params) {
  const lat = num(params.get('lat'), 90);
  const lng = num(params.get('lng'), 180);
  if (lat == null || lng == null) return null;
  const name = String(params.get('name') || '').trim().slice(0, 80);
  // To about 10 m: close enough, and the same stop asked twice is one question.
  return { lat: Math.round(lat * 1e4) / 1e4, lng: Math.round(lng * 1e4) / 1e4, name };
}

export function stopsUrl({ lat, lng }) {
  const u = new URL(STOPS_URL);
  // Corner to corner: the south-west, then the north-east.
  u.searchParams.set('min', `${(lat - BOX_DEG).toFixed(4)},${(lng - BOX_DEG).toFixed(4)}`);
  u.searchParams.set('max', `${(lat + BOX_DEG).toFixed(4)},${(lng + BOX_DEG).toFixed(4)}`);
  return u;
}

export function timesUrl(base, stopId, now = Date.now()) {
  const u = new URL(base);
  u.searchParams.set('stopId', stopId);
  u.searchParams.set('n', String(SHOW + 4));
  u.searchParams.set('time', new Date(now).toISOString());
  return u;
}

const metres = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
};
const plain = (s) => String(s || '').toLowerCase().replace(/^[a-z]{1,4}\d{2,5}[a-z]?\s+/, '').replace(/\b(lrt|mrt|ktm|brt|monorel|monorail|stesen|station|hentian|perhentian|bus stop)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// The stop meant: one of the same name near the tap, or else the nearest.
export function pickStop(list, { lat, lng, name }) {
  const here = { lat, lng };
  const stops = (Array.isArray(list) ? list : [])
    .filter((s) => s && typeof s.stopId === 'string' && s.stopId && Number.isFinite(s.lat) && Number.isFinite(s.lon))
    .map((s) => ({ s, m: metres(here, { lat: s.lat, lng: s.lon }) }))
    .filter((x) => x.m <= NEAR_M)
    .sort((a, b) => a.m - b.m);
  if (!stops.length) return null;
  const want = plain(name);
  const same = want && (stops.find((x) => plain(x.s.name) === want) || stops.find((x) => {
    const got = plain(x.s.name);
    return got && (got.includes(want) || want.includes(got));
  }));
  return (same || stops[0]).s;
}

const departure = (st) => ({
  at: st.place?.departure || st.place?.arrival || null,
  planned: st.place?.scheduledDeparture || st.place?.scheduledArrival || null,
  track: st.place?.track || st.place?.scheduledTrack || undefined,
  live: !!st.realTime,
  cancelled: st.cancelled || st.tripCancelled || st.place?.cancelled || undefined,
  mode: st.mode || '',
  name: st.routeShortName || st.displayName || st.tripShortName || '',
  long: st.routeLongName || '',
  colour: st.routeColor || '',
  text: st.routeTextColor || '',
  agency: st.agencyName || '',
  toward: st.tripTo?.name || st.headsign || '',
});

// Only what's shown: the stop, and its next departures in time order.
export function trimDepartures(json, stop) {
  const list = (json?.stopTimes || [])
    .map(departure)
    .filter((d) => d.at && !Number.isNaN(Date.parse(d.at)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .slice(0, SHOW);
  return { stop: stop ? { name: stop.name || '', lat: stop.lat, lon: stop.lon } : null, departures: list };
}

let today = { day: '', n: 0 };
export function underDailyLimit(now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (today.day !== day) today = { day, n: 0 };
  today.n++;
  return today.n <= DAILY_LIMIT;
}
export const forgetDailyCount = () => { today = { day: '', n: 0 }; };

const NONE = { stop: null, departures: [] };

export async function departuresRoute(url, origin, reply, { fetchImpl = (...a) => fetch(...a), now = Date.now() } = {}) {
  const want = departuresAsk(url.searchParams);
  if (!want) return reply({ error: 'bad request' }, origin, 400);
  if (!underDailyLimit(now)) return reply({ error: 'daily limit' }, origin, 429, { 'retry-after': '3600' });
  const headers = { 'user-agent': agent(url.searchParams.get('v')), accept: 'application/json' };
  const get = async (u, ttl) => {
    const res = await fetchImpl(u.href, { headers, cf: { cacheTtl: ttl, cacheEverything: true } });
    if (res.status === 429) throw Object.assign(new Error('busy'), { busy: true });
    return res;
  };
  try {
    const stopsRes = await get(stopsUrl(want), 86400);
    if (stopsRes.status === 400 || stopsRes.status === 404) return reply(NONE, origin, 200, { 'cache-control': 'no-store' });
    if (!stopsRes.ok) return reply({ error: 'unavailable' }, origin, 502);
    const stop = pickStop(await stopsRes.json(), want);
    if (!stop) return reply(NONE, origin, 200, { 'cache-control': 'no-store' });
    for (const base of TIMES_URLS) {
      const res = await get(timesUrl(base, stop.stopId, now), 30);
      if (res.status === 404 && base !== TIMES_URLS.at(-1)) continue;
      if (res.status === 400 || res.status === 404 || res.status === 422) return reply(trimDepartures({}, stop), origin, 200, { 'cache-control': 'no-store' });
      if (!res.ok) return reply({ error: 'unavailable' }, origin, 502);
      return reply(trimDepartures(await res.json(), stop), origin, 200, { 'cache-control': 'no-store' });
    }
  } catch (err) {
    if (err?.busy) return reply({ error: 'busy' }, origin, 429, { 'retry-after': '60' });
    return reply({ error: 'unavailable' }, origin, 502);
  }
  return reply({ error: 'unavailable' }, origin, 502);
}
