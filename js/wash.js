// Car wash weather: whether today is worth washing the car, or better to wait
// for a dry day, from the forecast where the car is (Open-Meteo). A day is dry
// when it isn't likely to rain more than a shower; worth washing when tomorrow
// is dry too, so the car stays clean a day at least. A forecast, so said as one.

import { CONFIG } from './config.js';
import { within } from './net.js';
import { dayOf } from './holidays.js';

export const WET_MM = 2;        // a day's rain of this much or more
export const WET_CHANCE = 50;   // as likely as not
const EVENING_H = 17;           // after this, today's too late: from tomorrow
const WAIT_MS = 8000;
const KEEP_MS = 60 * 60000;

export function washUrl(lat, lng) {
  const params = new URLSearchParams({
    latitude: lat.toFixed(2),
    longitude: lng.toFixed(2),
    daily: 'precipitation_sum,precipitation_probability_max',
    forecast_days: '7',
    timezone: 'Asia/Kuala_Lumpur',
  });
  return `${CONFIG.weather.forecastUrl}?${params}`;
}

// [{ date: "2026-11-28", mm, chance }]
export function parseDays(json) {
  const d = json?.daily;
  if (!Array.isArray(d?.time)) return [];
  return d.time.map((date, i) => ({
    date,
    mm: d.precipitation_sum?.[i],
    chance: d.precipitation_probability_max?.[i],
  })).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x.date) && Number.isFinite(x.mm));
}

export const isWet = (d) => d.mm >= WET_MM && (d.chance ?? 100) >= WET_CHANCE;

// { verdict: 'go', day, dryUntil } — dry the day and the next, so wash then;
// { verdict: 'wait', day, rain } — rain first (on `rain`), the next good day `day`;
// { verdict: 'wet' } — rain most days this week; or null with no forecast.
export function washDay(days, now = Date.now()) {
  const today = dayOf(now);
  const hour = new Date(now + 8 * 3600e3).getUTCHours();
  const ahead = days.filter((d) => d.date > today || (d.date === today && hour < EVENING_H));
  if (ahead.length < 2) return null;
  for (let i = 0; i + 1 < ahead.length && i <= 4; i++) {
    if (isWet(ahead[i]) || isWet(ahead[i + 1])) continue;
    let j = i + 1;
    while (j + 1 < ahead.length && !isWet(ahead[j + 1])) j++;
    const until = j + 1 < ahead.length ? ahead[j].date : null;   // null: dry as far as the forecast goes
    if (i === 0) return { verdict: 'go', day: ahead[0].date, dryUntil: until };
    return { verdict: 'wait', day: ahead[i].date, rain: ahead.slice(0, i + 1).find(isWet)?.date ?? ahead[0].date };
  }
  return { verdict: 'wet' };
}

let kept = null;
export async function fetchWash(lat, lng, { fetchImpl = (...a) => fetch(...a), signal, now = Date.now() } = {}) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  if (kept?.key === key && now - kept.at < KEEP_MS) return kept.days;
  const json = await within(WAIT_MS, signal, async (s) => {
    const res = await fetchImpl(washUrl(lat, lng), { signal: s });
    if (!res.ok) throw new Error(`forecast ${res.status}`);
    return res.json();
  });
  const days = parseDays(json);
  if (!days.length) throw new Error('no forecast');
  kept = { key, at: now, days };
  return days;
}
export const forgetWash = () => { kept = null; };
