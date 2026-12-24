// Bikes and scooters to hire near you, wherever there's a share scheme that
// says what it has: how many bikes (and e-bikes) are at each dock right now and
// how many spaces to leave one, and the scooters lying about nearby.
//
// The schemes come from MobilityData's list of those publishing GBFS, the open
// standard for this (over a thousand, from Paris to Dubai to New York), turned
// each week into small files by place (scripts/gbfs-data.mjs). The live counts
// are then asked of the scheme itself, straight from the phone where its feed
// allows that, and through Pintu's server where it doesn't.
import { haversine } from './geo.js';
import { tileKey } from './world.js';

export const GBFS_BASE = 'https://raw.githubusercontent.com/ashraviinrajthinagaraj/pintu/gbfs/gbfs/';
const NEAR_M = 1500;      // docks this far
const FLOAT_M = 500;      // scooters and bikes left in the street this far
const FRESH_MS = 60000;   // counts kept a minute
const INFO_MS = 6 * 3600000;

// A name in one language or several (GBFS 3 gives a list).
export function textOf(v, lang = 'en') {
  if (typeof v === 'string') return v;
  if (!Array.isArray(v)) return '';
  return (v.find((x) => x?.language?.startsWith(lang)) || v.find((x) => x?.language?.startsWith('en')) || v[0])?.text || '';
}

// What a vehicle type is, in a word: bike, ebike, cargo, scooter, moped or car.
export function kindOf(type) {
  const f = type?.form_factor || '';
  const motor = /electric/.test(type?.propulsion_type || '');
  if (f === 'bicycle') return motor ? 'ebike' : 'bike';
  if (f === 'cargo_bicycle') return 'cargo';
  if (/scooter/.test(f)) return f === 'scooter_seated' || f === 'moped' ? 'moped' : 'scooter';
  if (f === 'moped') return 'moped';
  if (f === 'car') return 'car';
  return motor ? 'ebike' : 'bike';
}

const typesOf = (json) => new Map((json?.data?.vehicle_types || []).map((t) => [t.vehicle_type_id, kindOf(t)]));

// The schemes whose area takes in this point.
export function systemsAt(list, lat, lng, pad = 0.01) {
  return (list || []).filter((s) => {
    const [w, so, e, n] = s.box || [];
    return lng >= w - pad && lng <= e + pad && lat >= so - pad && lat <= n + pad;
  });
}

// Docks with what's at each now: [{ id, name, lat, lng, bikes, ebikes, scooters, docks, renting }].
// The painted spots where dockless firms want their bikes left (thousands of
// them in Paris) are listed as "virtual" stations. They aren't docks: the bikes
// on them are counted as in the street. For a scheme that doesn't list its
// bikes one by one, a spot counts only while something is on it.
const isSpot = (st) => st.is_virtual_station === true || st.is_virtual_station === 1;
export const spotsOf = (info) => new Set((info?.data?.stations || []).filter(isSpot).map((st) => String(st.station_id)));

export function stationsOf(info, status, types = new Map(), { listsBikes = false } = {}) {
  const now = new Map((status?.data?.stations || []).map((s) => [String(s.station_id), s]));
  const out = [];
  for (const st of info?.data?.stations || []) {
    const lat = Number(st.lat), lng = Number(st.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const s = now.get(String(st.station_id));
    if (!s || (listsBikes && isSpot(st))) continue;
    const counts = { bike: 0, ebike: 0, scooter: 0, cargo: 0, moped: 0, car: 0 };
    let typed = 0;
    for (const v of s.vehicle_types_available || []) {
      const k = types.get(v.vehicle_type_id) || 'bike';
      counts[k] += Number(v.count) || 0;
      typed += Number(v.count) || 0;
    }
    const all = Number(s.num_vehicles_available ?? s.num_bikes_available) || 0;
    if (!typed) {
      const e = Number(s.num_ebikes_available) || 0;
      counts.ebike = e;
      counts.bike = Math.max(0, all - e);
    }
    if (isSpot(st) && !all && !typed) continue;
    const renting = s.is_renting !== false && s.is_renting !== 0 && s.is_installed !== false && s.is_installed !== 0;
    out.push({
      id: `gbfs:${st.station_id}`, name: textOf(st.name) || '', lat, lng,
      bikes: counts.bike + counts.cargo, ebikes: counts.ebike, scooters: counts.scooter + counts.moped,
      docks: Number(s.num_docks_available ?? NaN), renting,
    });
  }
  return out;
}

// Bikes and scooters left in the street, free to take: [{ lat, lng, kind, range }].
export function vehiclesOf(json, types = new Map(), spots = new Set()) {
  const list = json?.data?.vehicles || json?.data?.bikes || [];
  return list.filter((v) => !v.is_reserved && !v.is_disabled && (!v.station_id || spots.has(String(v.station_id))) && Number.isFinite(Number(v.lat)) && Number.isFinite(Number(v.lon)))
    .map((v) => ({ lat: Number(v.lat), lng: Number(v.lon), kind: types.get(v.vehicle_type_id) || 'bike', ...(Number.isFinite(v.current_range_meters) ? { range: v.current_range_meters } : {}) }));
}

// Free-floating vehicles near a point, by scheme and kind, with the nearest of
// each: [{ system, kind, count, nearest: { lat, lng, distance, range } }].
export function floatingNear(groups, center, within = FLOAT_M) {
  const out = [];
  for (const { system, vehicles } of groups) {
    const by = new Map();
    for (const v of vehicles) {
      const d = haversine([center.lng, center.lat], [v.lng, v.lat]);
      if (d > within) continue;
      const g = by.get(v.kind) || { system, kind: v.kind, count: 0, nearest: null };
      g.count++;
      if (!g.nearest || d < g.nearest.distance) g.nearest = { ...v, distance: d };
      by.set(v.kind, g);
    }
    out.push(...by.values());
  }
  return out.sort((a, b) => a.nearest.distance - b.nearest.distance);
}

// Docks the scheme knows of, and the map's own bike hire, as one list: a dock
// the map has too is the scheme's, with its counts, not shown twice.
export function mergeBikes(mapped, live, same = 60) {
  const out = live.map((s) => ({ ...s }));
  for (const p of mapped) {
    const twin = out.find((s) => haversine([s.lng, s.lat], [p.lng, p.lat]) < same);
    if (twin) { if (!twin.name && p.name) twin.name = p.name; continue; }
    out.push(p);
  }
  return out.sort((a, b) => a.distance - b.distance);
}

/* ---------- Asking ---------- */

const tiles = new Map();
const cache = new Map();

async function getJson(url, { signal, fetchImpl }) {
  const res = await fetchImpl(url, { signal });
  if (!res.ok) throw new Error(`gbfs ${res.status}`);
  return res.json();
}

// A feed, from the phone where the scheme allows it, else through the server.
function feed(system, url, ms, opts) {
  const key = url;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value;
  const via = system.cors ? url : `${opts.server}/gbfs?u=${encodeURIComponent(url)}`;
  const value = getJson(via, opts).catch((err) => { cache.delete(key); throw err; });
  cache.set(key, { at: Date.now(), value });
  return value;
}

// Which schemes to ask first, at most a few: those with docks, then the most
// local (a scheme whose area is a whole region says less about this street).
export function rankSchemes(systems) {
  const area = (s) => Math.max(1e-6, (s.box[2] - s.box[0]) * (s.box[3] - s.box[1]));
  return [...systems].filter((s) => !(s.kinds?.length && s.kinds.every((k) => k === 'car')))
    .sort((a, b) => (b.info && b.status ? 1 : 0) - (a.info && a.status ? 1 : 0) || area(a) - area(b));
}

export async function schemesNear(center, { signal, fetchImpl = (...a) => fetch(...a) } = {}) {
  const key = tileKey(center.lng, center.lat);
  if (!tiles.has(key)) {
    tiles.set(key, getJson(`${GBFS_BASE}${key}.json`, { signal, fetchImpl }).then((j) => j.systems || []).catch((err) => {
      tiles.delete(key);
      if (/gbfs 404/.test(err?.message)) return [];
      throw err;
    }));
  }
  return systemsAt(await tiles.get(key), center.lat, center.lng);
}

// What's to hire near a point: { stations, floating }, each station with its
// scheme's name and distance. Schemes that don't answer are left out.
export async function bikesNear(center, { signal, server, fetchImpl = (...a) => fetch(...a) } = {}) {
  const systems = await schemesNear(center, { signal, fetchImpl }).catch(() => []);
  const opts = { signal, server, fetchImpl };
  const stations = [];
  const groups = [];
  await Promise.all(rankSchemes(systems).slice(0, 8).map(async (sys) => {
    try {
      const types = sys.types ? typesOf(await feed(sys, sys.types, INFO_MS, opts).catch(() => null)) : new Map();
      let spots;
      if (sys.info && sys.status) {
        const [info, status] = await Promise.all([feed(sys, sys.info, INFO_MS, opts), feed(sys, sys.status, FRESH_MS, opts)]);
        spots = spotsOf(info);
        for (const st of stationsOf(info, status, types, { listsBikes: !!sys.vehicles })) {
          const distance = haversine([center.lng, center.lat], [st.lng, st.lat]);
          if (distance <= NEAR_M) stations.push({ ...st, id: `${sys.id}:${st.id}`, distance, system: sys.name, kind: 'bicycle_rental' });
        }
      }
      if (sys.vehicles) groups.push({ system: sys.name, vehicles: vehiclesOf(await feed(sys, sys.vehicles, FRESH_MS, opts), types, spots) });
    } catch { /* this scheme didn't answer; the others may */ }
  }));
  return { stations: stations.sort((a, b) => a.distance - b.distance), floating: floatingNear(groups, center), schemes: systems.map((s) => s.name) };
}

export const forgetBikes = () => { tiles.clear(); cache.clear(); };
