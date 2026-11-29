// The air outside Malaysia, for haze on a drive abroad (northern Thailand in
// the burning season, March and April): Open-Meteo's air quality, worked out by
// Copernicus (CAMS) for anywhere, free and without a key (CC BY 4.0, credited).
// Malaysia's own readings, from the stations, are in haze.js; these are made to
// look like them so the same words and the same thresholds serve both. Their
// number is the US AQI, on the same bands as Malaysia's API (up to 50 good, up
// to 100 moderate, and so on).

export const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const MOST = 8;

// Points along the road outside Malaysia (from abroad.js's stretches), about
// every 60 km, and where it ends if that's outside: [{ lng, lat, s, end }].
export function airPoints(route, covered, every = 60000) {
  const { coords, cum } = route;
  const out = [];
  let next = 0;
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] < next) continue;
    const [lng, lat] = coords[i];
    if (covered(lng, lat)) continue;
    out.push({ lng, lat, s: cum[i] });
    next = cum[i] + every;
  }
  const [lng, lat] = coords.at(-1);
  if (!covered(lng, lat)) out.push({ lng, lat, s: route.length, end: true });
  if (out.length <= MOST) return out;
  const step = Math.ceil(out.length / MOST);
  return out.filter((p, i) => i % step === 0 || p.end);
}

// The air at those points, as haze.js's stations: [{ id, name, lng, lat, api, at, abroad }].
export async function airAbroad(points, { fetchImpl = (...a) => fetch(...a), signal, name = () => '' } = {}) {
  if (!points.length) return [];
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(3)).join(','),
    longitude: points.map((p) => p.lng.toFixed(3)).join(','),
    current: 'us_aqi,pm2_5',
    timezone: 'GMT',
  });
  const res = await fetchImpl(`${AIR_URL}?${params}`, { signal });
  if (!res.ok) throw new Error(`air ${res.status}`);
  const json = await res.json();
  const list = Array.isArray(json) ? json : [json];
  return list.map((r, i) => {
    const api = Number(r?.current?.us_aqi);
    const at = Date.parse(`${r?.current?.time || ''}Z`);
    if (!Number.isFinite(api) || !points[i]) return null;
    return { id: `air${i}`, name: name(points[i]), lng: points[i].lng, lat: points[i].lat, api: Math.round(api), at: Number.isFinite(at) ? at : Date.now(), abroad: true };
  }).filter(Boolean);
}
