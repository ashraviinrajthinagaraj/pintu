// Official weather warnings in force on the way, outside Malaysia (MET
// Malaysia's are in warnings.js): every national weather service in WMO's
// register that publishes CAP alerts, gathered each hour by
// scripts/alerts-data.mjs into 10° squares on the `alerts` branch, and the
// United States' asked of the National Weather Service (api.weather.gov) by
// place. Moderate severity or worse, with the area each covers; a warning is
// on the way when the road goes into its area. And fires seen by satellite in
// the last day (NASA FIRMS), within 5 km of the road.
import { tileKey } from './world.js';

export const ALERTS_BASE = 'https://raw.githubusercontent.com/ashraviinrajthinagaraj/pintu/alerts/alerts/';
export const NWS_URL = 'https://api.weather.gov/alerts/active';
const SEVERITY = { Extreme: 3, Severe: 2, Moderate: 1 };

const inside = (flat, x, y) => {
  let r = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const xi = flat[i], yi = flat[i + 1], xj = flat[j], yj = flat[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
};
const within = ([lng, lat, km], x, y) => Math.hypot((x - lng) * 111.32 * Math.cos((lat * Math.PI) / 180), (y - lat) * 110.57) <= km;

// Points every couple of kilometres, with where along the route they are.
export function routePoints(route, every = 2000) {
  const out = [];
  let next = 0;
  for (let i = 0; i < route.coords.length; i++) {
    if (route.cum[i] < next && i < route.coords.length - 1) continue;
    out.push({ p: route.coords[i], s: route.cum[i] });
    next = route.cum[i] + every;
  }
  return out;
}

// The alerts whose area the route goes into, each once, worst first:
// [{ ...alert, s }], `s` where the road first goes in.
export function alertsOnRoute(alerts, points) {
  const out = [];
  for (const a of alerts) {
    const hit = points.find(({ p: [x, y] }) => (a.polygons || []).some((r) => inside(r, x, y)) || (a.circles || []).some((c) => within(c, x, y)));
    if (hit) out.push({ ...a, s: hit.s });
  }
  return out.sort((x, y) => (SEVERITY[y.severity] || 0) - (SEVERITY[x.severity] || 0) || x.s - y.s);
}

export const FIRE_NEAR_KM = 5;
// The nearest fire cell to the road: { km, s, n } or null.
export function fireNear(fires, points) {
  let best = null;
  for (const [lng, lat, n] of fires) {
    for (const { p: [x, y], s } of points) {
      const km = Math.hypot((x - lng) * 111.32 * Math.cos((lat * Math.PI) / 180), (y - lat) * 110.57);
      if (km <= FIRE_NEAR_KM && (!best || km < best.km)) best = { km: Math.round(km * 10) / 10, s, n };
    }
  }
  return best;
}

// The squares a route goes through, then their alerts (and fires, as one
// more of them, with `fire` set).
export async function worldAlerts(route, { fetchImpl = (...a) => fetch(...a), now = Date.now() } = {}) {
  const points = routePoints(route);
  const index = await (await fetchImpl(`${ALERTS_BASE}index.json`)).json();
  const have = new Set(index.squares || []);
  const keys = [...new Set(points.map(({ p }) => tileKey(p[0], p[1])))].filter((k) => have.has(k));
  const lists = await Promise.all(keys.map((k) => fetchImpl(`${ALERTS_BASE}${k}.json`).then((r) => (r.ok ? r.json() : { alerts: [] })).catch(() => ({ alerts: [] }))));
  const seen = new Set();
  const all = lists.flatMap((l) => l.alerts || []).filter((a) => !seen.has(a.id) && seen.add(a.id) && (!a.expires || a.expires > now));
  const fire = fireNear(lists.flatMap((l) => l.fires || []), points);
  return [...alertsOnRoute(all, points), ...(fire ? [{ id: 'fire', fire, severity: 'Moderate', s: fire.s }] : [])];
}

// The National Weather Service's for points along a route in the US (up to
// five of them), as the others.
export async function usAlerts(route, inUs, { fetchImpl = (...a) => fetch(...a) } = {}) {
  const pts = routePoints(route, 25000).filter(({ p }) => inUs(p[0], p[1]));
  const pick = pts.length <= 5 ? pts : pts.filter((_, i) => i % Math.ceil(pts.length / 5) === 0);
  const out = new Map();
  for (const { p, s } of pick) {
    const res = await fetchImpl(`${NWS_URL}?point=${p[1].toFixed(4)},${p[0].toFixed(4)}`, { headers: { accept: 'application/geo+json' } });
    if (!res.ok) continue;
    for (const f of (await res.json()).features || []) {
      const q = f.properties || {};
      if (!SEVERITY[q.severity] || out.has(q.id)) continue;
      out.set(q.id, { id: q.id, event: q.event, headline: String(q.headline || '').slice(0, 200), severity: q.severity, sender: q.senderName || 'NWS', area: String(q.areaDesc || '').slice(0, 160), expires: Date.parse(q.expires || q.ends || '') || null, link: '', s });
    }
  }
  return [...out.values()].sort((x, y) => (SEVERITY[y.severity] || 0) - (SEVERITY[x.severity] || 0) || x.s - y.s);
}
