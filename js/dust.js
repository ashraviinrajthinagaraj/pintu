// Dust and sand storms on the way, where they happen (the Arabian Peninsula,
// the Sahara and the Sahel, Iran and Central Asia, northern China and Mongolia,
// north-west India and Pakistan, the Australian outback): the dust in the air
// when you'd be at each point, from Open-Meteo's air quality forecast
// (Copernicus CAMS; CC BY 4.0). Blowing dust from 300 µg/m³; a storm, where
// you may see less than a kilometre, from 1,000.
import { AIR_URL } from './air-abroad.js';

export const DUST_BELT = new Set(['SA', 'AE', 'QA', 'KW', 'OM', 'BH', 'YE', 'IQ', 'IR', 'JO', 'SY', 'IL', 'PS', 'EG', 'LY', 'DZ', 'TN', 'MA', 'EH', 'MR', 'ML', 'NE', 'TD', 'SD', 'ER', 'DJ', 'AF', 'PK', 'IN', 'TM', 'UZ', 'KZ', 'MN', 'CN', 'AU']);
export const BLOWING = 300;
export const STORM = 1000;

export function dustUrl(samples) {
  const params = new URLSearchParams({
    latitude: samples.map((p) => p.lat.toFixed(3)).join(','),
    longitude: samples.map((p) => p.lng.toFixed(3)).join(','),
    hourly: 'dust',
    forecast_days: '3',
    timeformat: 'unixtime',
    timezone: 'GMT',
  });
  return `${AIR_URL}?${params}`;
}

// The worst along the way when you'd be there: { s, at, dust, kind } or null.
export function dustOn(json, samples) {
  const list = Array.isArray(json) ? json : [json];
  let worst = null;
  samples.forEach((sample, i) => {
    const h = list[i]?.hourly;
    if (!h?.time?.length) return;
    let idx = -1;
    for (let k = 0; k < h.time.length; k++) {
      if (h.time[k] * 1000 <= sample.at) idx = k;
      else break;
    }
    const dust = idx >= 0 ? Number(h.dust?.[idx]) : NaN;
    if (!Number.isFinite(dust) || dust < BLOWING) return;
    if (!worst || dust > worst.dust) worst = { s: sample.s, at: sample.at, dust: Math.round(dust), kind: dust >= STORM ? 'storm' : 'blowing' };
  });
  return worst;
}
