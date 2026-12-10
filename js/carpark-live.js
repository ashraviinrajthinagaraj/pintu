// How many spaces a car park has free right now, where that's published openly:
// Singapore's HDB car parks (data.gov.sg, every minute) and the cities in
// ParkAPI (Basel, Zürich, Dresden, Freiburg, Nürnberg and others). A count
// that hasn't changed in an hour and a half is out of date, and isn't shown.
import { haversine } from './geo.js';

export const SG_LOTS = 'data/carparks-sg.json';
export const SG_NOW = 'https://api.data.gov.sg/v1/transport/carpark-availability';
export const PARKAPI = 'https://api.parkendd.de/';
const SG_BOX = [103.59, 1.15, 104.1, 1.48];
const NEAR_M = 600;
const CITY_M = 25000;
const STALE_MS = 90 * 60000;
const FRESH_MS = 60000;
const SAME_M = 80;

const inSg = ({ lat, lng }) => lng >= SG_BOX[0] && lng <= SG_BOX[2] && lat >= SG_BOX[1] && lat <= SG_BOX[3];

// "BLK 270/271 ALBERT CENTRE BASEMENT CAR PARK" → "Blk 270/271 Albert Centre Basement Car Park".
export const titleCase = (s) => String(s || '').toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

// HDB's counts by car park number: { ACB: { free, total, at } }, cars only.
export function sgCounts(json, now = Date.now()) {
  const out = {};
  for (const item of json?.items || []) {
    for (const c of item.carpark_data || []) {
      const car = (c.carpark_info || []).find((i) => i.lot_type === 'C');
      const at = Date.parse(`${c.update_datetime}+08:00`);
      if (!car || !Number.isFinite(at) || now - at > STALE_MS) continue;
      out[c.carpark_number] = { free: Number(car.lots_available), total: Number(car.total_lots), at };
    }
  }
  return out;
}

// ParkAPI's car parks in a city, if it has been updated lately.
export function parkapiLots(json, now = Date.now()) {
  const at = Date.parse(`${json?.last_updated || ''}Z`);
  if (!Number.isFinite(at) || now - at > STALE_MS) return [];
  return (json.lots || []).filter((l) => l.coords && Number.isFinite(l.free) && l.state !== 'nodata')
    .map((l) => ({ id: `parkapi:${l.id}`, name: l.name || '', lat: l.coords.lat, lng: l.coords.lng, free: l.free, total: Number.isFinite(l.total) ? l.total : null, shut: l.state === 'closed', at }));
}

const memo = new Map();
function kept(key, ms, make) {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value;
  const value = make().catch((err) => { memo.delete(key); throw err; });
  memo.set(key, { at: Date.now(), value });
  return value;
}

async function getJson(url, fetchImpl, signal) {
  const res = await fetchImpl(url, { signal });
  if (!res.ok) throw new Error(`parking ${res.status}`);
  return res.json();
}

// Car parks with a live count near a place: { lots: [...], source } or null.
export async function liveLots(dest, { fetchImpl = (...a) => fetch(...a), signal, now = Date.now() } = {}) {
  const near = (l) => haversine([dest.lng, dest.lat], [l.lng, l.lat]) <= NEAR_M;
  if (inSg(dest)) {
    const [places, counts] = await Promise.all([
      kept(SG_LOTS, 86400000, () => getJson(SG_LOTS, fetchImpl, signal)),
      kept(SG_NOW, FRESH_MS, () => getJson(SG_NOW, fetchImpl, signal)),
    ]);
    const live = sgCounts(counts, now);
    const lots = (places.lots || []).map(([id, lat, lng, name]) => ({ id: `hdb:${id}`, lat, lng, name: titleCase(name), ...live[id] }))
      .filter((l) => Number.isFinite(l.free) && near(l));
    return lots.length ? { lots, source: 'HDB, data.gov.sg' } : null;
  }
  const cities = await kept(PARKAPI, 86400000, () => getJson(PARKAPI, fetchImpl, signal));
  const close = Object.entries(cities?.cities || {}).filter(([, c]) => c.coords && haversine([dest.lng, dest.lat], [c.coords.lng, c.coords.lat]) <= CITY_M).slice(0, 2);
  const lots = [];
  for (const [id] of close) {
    const json = await kept(`${PARKAPI}${id}`, FRESH_MS, () => getJson(`${PARKAPI}${encodeURIComponent(id)}`, fetchImpl, signal)).catch(() => null);
    lots.push(...parkapiLots(json, now).filter(near));
  }
  return lots.length ? { lots, source: 'ParkAPI' } : null;
}

// The car parks on the map near where you're going, with the live counts where
// a car park has one, and the counted car parks the map didn't have added.
export function withSpaces(list, lots, dest, most = 8) {
  const out = list.map((p) => ({ ...p }));
  for (const l of lots || []) {
    const twin = out.find((p) => haversine([p.lng, p.lat], [l.lng, l.lat]) < SAME_M || (p.name && l.name && p.name.toLowerCase() === l.name.toLowerCase()));
    const live = { free: l.free, total: l.total, ...(l.shut ? { shut: true } : {}) };
    if (twin) { Object.assign(twin, live); if (!twin.name) twin.name = l.name; continue; }
    out.push({ id: l.id, name: l.name, lng: l.lng, lat: l.lat, distance: haversine([dest.lng, dest.lat], [l.lng, l.lat]), ...live });
  }
  return out.sort((a, b) => a.distance - b.distance).slice(0, most);
}

export const forgetLots = () => memo.clear();
