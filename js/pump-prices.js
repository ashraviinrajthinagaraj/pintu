// What each pump charges, where the country publishes every station's price as
// it changes: France (the government's prix-carburants, through
// data.economie.gouv.fr) and Austria (E-Control's Spritpreisrechner). Both let
// a web page ask them directly. Elsewhere no price is shown: none is guessed.
// (Malaysia's are the same everywhere, and come from data.gov.my; see fuel.js.)
import { haversine } from './geo.js';

export const PRICE_SOURCES = {
  FR: { name: 'prix-carburants.gouv.fr', url: 'https://www.prix-carburants.gouv.fr/', currency: 'EUR' },
  AT: { name: 'E-Control', url: 'https://www.spritpreisrechner.at/', currency: 'EUR' },
};
const SAME_M = 150;       // a station on the map and one in the list this close are the same
const FRESH_MS = 5 * 60000;

// France: each fuel the station sells, its price and when it was last changed.
const FR_FUELS = [['gazole', 'Gazole'], ['e10', 'SP95-E10'], ['sp95', 'SP95'], ['sp98', 'SP98'], ['e85', 'E85'], ['gplc', 'GPLc']];

export function frUrl(lat, lng, km = 5) {
  const u = new URL('https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records');
  u.searchParams.set('where', `within_distance(geom, geom'POINT(${lng.toFixed(5)} ${lat.toFixed(5)})', ${km}km)`);
  u.searchParams.set('limit', '100');
  return u.href;
}

export function parseFr(json, now = Date.now()) {
  const out = [];
  for (const r of json?.results || []) {
    const lat = Number(r.geom?.lat), lng = Number(r.geom?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const prices = [];
    for (const [key, fuel] of FR_FUELS) {
      const price = Number(r[`${key}_prix`]);
      const at = Date.parse(r[`${key}_maj`] || '');
      // A price not changed in a fortnight is probably out of date: left out.
      if (r[`${key}_prix`] == null || !Number.isFinite(price) || price <= 0 || !Number.isFinite(at) || now - at > 14 * 86400000) continue;
      prices.push({ fuel, price, at });
    }
    if (prices.length) out.push({ id: `fr:${r.id}`, lat, lng, address: [r.adresse, r.ville].filter(Boolean).join(', '), prices });
  }
  return out;
}

// Austria: asked once for petrol and once for diesel.
export const atUrl = (lat, lng, fuel) => `https://api.e-control.at/sprit/1.0/search/gas-stations/by-address?latitude=${lat.toFixed(5)}&longitude=${lng.toFixed(5)}&fuelType=${fuel}&includeClosed=false`;
const AT_FUELS = { SUP: 'Super 95', DIE: 'Diesel' };

export function parseAt(lists, now = Date.now()) {
  const by = new Map();
  for (const list of lists) {
    for (const s of Array.isArray(list) ? list : []) {
      const lat = Number(s.location?.latitude), lng = Number(s.location?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const st = by.get(s.id) || { id: `at:${s.id}`, name: s.name || '', lat, lng, address: [s.location?.address, s.location?.city].filter(Boolean).join(', '), prices: [] };
      for (const p of s.prices || []) {
        const price = Number(p.amount);
        if (Number.isFinite(price) && price > 0 && !st.prices.some((x) => x.fuel === (AT_FUELS[p.fuelType] || p.label))) st.prices.push({ fuel: AT_FUELS[p.fuelType] || p.label || p.fuelType, price, at: now });
      }
      by.set(s.id, st);
    }
  }
  return [...by.values()].filter((s) => s.prices.length);
}

const cache = new Map();

// The stations with prices around a point in a country that publishes them, or [].
export async function pricesNear(cc, center, { fetchImpl = (...a) => fetch(...a), signal, km = 5 } = {}) {
  if (!PRICE_SOURCES[cc]) return [];
  const key = `${cc}:${center.lat.toFixed(2)},${center.lng.toFixed(2)}:${km}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.value;
  const get = async (url) => {
    const res = await fetchImpl(url, { signal });
    if (!res.ok) throw new Error(`prices ${res.status}`);
    return res.json();
  };
  const value = cc === 'FR'
    ? parseFr(await get(frUrl(center.lat, center.lng, km)))
    : parseAt(await Promise.all(Object.keys(AT_FUELS).map((f) => get(atUrl(center.lat, center.lng, f)).catch(() => []))));
  cache.set(key, { at: Date.now(), value });
  return value;
}

// The prices of the station at a place on the map, if one is listed there.
export function pricesAt(stations, place, within = SAME_M) {
  let best = null, bestD = within;
  for (const s of stations || []) {
    const d = haversine([s.lng, s.lat], [place.lng, place.lat]);
    if (d <= bestD) { best = s; bestD = d; }
  }
  return best;
}

export const forgetPrices = () => cache.clear();
