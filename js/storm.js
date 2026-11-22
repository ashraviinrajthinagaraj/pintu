// Thunderstorms and hikes. Malaysia's hills often have a storm by mid-afternoon,
// and a ridge or a summit is the worst place to be in one. From Open-Meteo's
// forecast for the place, this finds when the next storm is expected, and says
// whether to turn back early, or not go up at all. It's a forecast: it never
// says the sky will be clear, only when a storm is expected.
import { CONFIG } from './config.js';
import { within } from './net.js';

const STORM_CODES = new Set([95, 96, 99]);
const MIN_CHANCE = 30;
const AHEAD_H = 12;
const MARGIN_S = 15 * 60;   // off the hill a quarter of an hour before, to be safe

export function stormUrl(lat, lng) {
  const params = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lng.toFixed(3),
    hourly: 'weather_code,precipitation_probability',
    forecast_days: '2',
    timeformat: 'unixtime',
    timezone: 'GMT',
  });
  return `${CONFIG.weather.forecastUrl}?${params}`;
}

// The start of the first hour, from now, with a storm forecast and likely
// enough; null if none in the next twelve hours. The hour under way counts.
export function firstStorm(json, now = Date.now()) {
  const h = json?.hourly;
  if (!Array.isArray(h?.time)) throw new Error('no forecast');
  for (let i = 0; i < h.time.length; i++) {
    const start = h.time[i] * 1000;
    if (start + 3600000 <= now) continue;
    if (start > now + AHEAD_H * 3600000) break;
    if (STORM_CODES.has(h.weather_code?.[i]) && (h.precipitation_probability?.[i] ?? 50) >= MIN_CHANCE) return Math.max(start, now);
  }
  return null;
}

// What a storm means for a hike starting now, `up` seconds to get there and
// `down` seconds back: 'before' (it comes before you'd get there: don't go up),
// 'turn' (no time to get there and back: turn round by `leaveBy`, wherever you
// are, as the way back takes about as long as the way out), 'down' (there's
// time, but not much to spare at the top: start down by `leaveBy`), 'after'
// (hours to spare), or null.
const SPARE_S = 2 * 3600;
export function stormAdvice({ now = Date.now(), stormAt, up, down }) {
  if (stormAt == null) return null;
  const there = now + up * 1000;
  if (stormAt <= there) return { kind: 'before', stormAt };
  const leaveBy = stormAt - (down + MARGIN_S) * 1000;
  if (leaveBy < there) return { kind: 'turn', stormAt, leaveBy: now + Math.max(0, stormAt - MARGIN_S * 1000 - now) / 2 };
  if (leaveBy - there < SPARE_S * 1000) return { kind: 'down', stormAt, leaveBy };
  return { kind: 'after', stormAt };
}

const cache = new Map();
const CACHE_MS = 30 * 60000;

export async function fetchStorm(lat, lng, { signal, fetchImpl = (...a) => fetch(...a), now = Date.now() } = {}) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const had = cache.get(key);
  if (had && now - had.at < CACHE_MS) return firstStorm(had.json, now);
  const json = await within(8000, signal, async (s) => {
    const res = await fetchImpl(stormUrl(lat, lng), { signal: s });
    if (!res.ok) throw new Error(`forecast ${res.status}`);
    return res.json();
  });
  cache.set(key, { at: now, json });
  return firstStorm(json, now);
}

export const clearStormCache = () => cache.clear();
