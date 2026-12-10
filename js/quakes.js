// Strong earthquakes near the way in the last two days, for the plan: roads,
// bridges and tunnels may be shut or damaged, and there may be aftershocks.
// From the European-Mediterranean Seismological Centre's catalogue (EMSC,
// seismicportal.eu; CC BY 4.0), which covers the whole world, asked once for
// the box around the routes. A 5.0 counts within 150 km, a 6.0 within 300 km.
import { haversine } from './geo.js';

export const QUAKE_URL = 'https://www.seismicportal.eu/fdsnws/event/1/query';
export const DAYS = 2;
export const NEAR = [{ mag: 6, km: 300 }, { mag: 5, km: 150 }];

export function quakeUrl([w, s, e, n], now = Date.now()) {
  const pad = 3;
  const q = new URLSearchParams({
    minlat: Math.max(-90, s - pad).toFixed(2), maxlat: Math.min(90, n + pad).toFixed(2),
    minlon: Math.max(-180, w - pad).toFixed(2), maxlon: Math.min(180, e + pad).toFixed(2),
    minmag: '5', starttime: new Date(now - DAYS * 86400e3).toISOString().slice(0, 19), format: 'json', limit: '50',
  });
  return `${QUAKE_URL}?${q}`;
}

// { id, mag, lat, lng, at, region } for each one in EMSC's answer.
export function parseQuakes(json) {
  const out = [];
  for (const f of json?.features || []) {
    const p = f.properties || {};
    const mag = Number(p.mag), lat = Number(p.lat), lng = Number(p.lon), at = Date.parse(p.time || '');
    if (!Number.isFinite(mag) || !Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(at)) continue;
    out.push({ id: String(f.id || p.unid), mag: Math.round(mag * 10) / 10, lat, lng, at, region: String(p.flynn_region || '') });
  }
  return out;
}

// The strongest one near a route (its coords as [lng, lat]), with how far from
// the road it was: { quake, km } or null.
export function quakeNear(quakes, coords) {
  let best = null;
  const step = Math.max(1, Math.floor(coords.length / 400));
  for (const q of quakes) {
    let min = Infinity;
    for (let i = 0; i < coords.length; i += step) min = Math.min(min, haversine(coords[i], [q.lng, q.lat]));
    min = Math.min(min, haversine(coords[coords.length - 1], [q.lng, q.lat]));
    const km = min / 1000;
    if (!NEAR.some((n) => q.mag >= n.mag && km <= n.km)) continue;
    if (!best || q.mag > best.quake.mag) best = { quake: q, km: Math.round(km) };
  }
  return best;
}
