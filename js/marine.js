// The sea: how rough it is on a ferry crossing, and when the tide turns at a
// beach. From Open-Meteo's marine forecast (wave models, and a tide model at
// about 8 km), free for non-commercial use and credited. Open-Meteo says it
// isn't for navigating a boat, and that it's less sure near the coast: so it's
// a guide to whether the crossing will be lumpy and when the beach is wide.

export const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';

// The Douglas sea scale's names for the height of the waves, in metres.
export function seaState(h) {
  if (!Number.isFinite(h)) return null;
  return h < 0.5 ? 'smooth' : h < 1.25 ? 'slight' : h < 2.5 ? 'moderate' : h < 4 ? 'rough' : 'veryRough';
}
export const ROUGH_M = 2.5;   // from here, boats may not sail

export function marineUrl(points, hourly, days = 3) {
  const q = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(3)).join(','),
    longitude: points.map((p) => p.lng.toFixed(3)).join(','),
    hourly,
    timeformat: 'unixtime',
    forecast_days: String(days),
  });
  return `${MARINE_URL}?${q}`;
}

// Several places come back as a list; one on its own.
const each = (json) => (Array.isArray(json) ? json : json ? [json] : []);

// The highest waves forecast at each place between two moments (ms): [metres or null].
export function highestWaves(json, from, to) {
  return each(json).map((one) => {
    const time = one?.hourly?.time || [], h = one?.hourly?.wave_height || [];
    let most = null;
    for (let i = 0; i < time.length; i++) {
      const at = time[i] * 1000;
      // The hour that's under way counts too.
      if (at + 3600e3 <= from || at > to || !Number.isFinite(h[i])) continue;
      most = most == null ? h[i] : Math.max(most, h[i]);
    }
    return most;
  });
}

// The tide's turns from hourly sea level: [{ at (ms), kind: 'high' | 'low', level }],
// each worked out between the hours around it.
export function tideTurns(json) {
  const one = each(json)[0];
  const time = one?.hourly?.time || [], level = one?.hourly?.sea_level_height_msl || [];
  const out = [];
  for (let i = 1; i < level.length - 1; i++) {
    const a = level[i - 1], b = level[i], c = level[i + 1];
    if (![a, b, c].every(Number.isFinite)) continue;
    const high = b > a && b >= c, low = b < a && b <= c;
    if (!high && !low) continue;
    const bend = a - 2 * b + c;
    const dt = bend ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : 0;
    out.push({ at: Math.round((time[i] + dt * 3600) * 1000), kind: high ? 'high' : 'low', level: b - 0.25 * (a - c) * dt });
  }
  return out;
}

// Rising or falling at a moment, from the turns either side of it.
export function tideAt(turns, at) {
  const next = turns.find((x) => x.at > at);
  if (!next) return null;
  return next.kind === 'high' ? 'rising' : 'falling';
}

// A beach, as the search or the map says.
export const isBeach = (place) => [].concat(place?.kind || []).includes('beach');

async function ask(url, { signal, fetchImpl = (...a) => fetch(...a) }) {
  const res = await fetchImpl(url, { signal });
  if (!res.ok) throw new Error(`marine ${res.status}`);
  return res.json();
}

const kept = new Map();
const keep = (key, make) => {
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < 30 * 60e3) return hit.value;
  const value = make();
  kept.set(key, { at: Date.now(), value });
  value.catch(() => kept.delete(key));
  return value;
};

// The highest waves at each point over the hours given: [metres or null].
export function fetchWaves(points, from, to, opts = {}) {
  const url = marineUrl(points, 'wave_height');
  return keep(url, () => ask(url, opts)).then((json) => highestWaves(json, from, to));
}

// The tide at a beach over the next three days: its turns.
export function fetchTide(place, opts = {}) {
  const url = marineUrl([place], 'sea_level_height_msl');
  return keep(url, () => ask(url, opts)).then(tideTurns);
}
