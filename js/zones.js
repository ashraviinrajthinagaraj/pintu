// Zones a drive goes into where not every car may: low-emission zones mapped in
// OpenStreetMap (boundary=low_emission_zone; © OpenStreetMap contributors,
// ODbL), and cities that keep cars off the road on some days by the number
// plate. Said on the plan, by name, with what the country asks for.
import { haversine } from './geo.js';

// Where low-emission zones are mapped: Europe. Elsewhere they aren't asked for.
export const LEZ_COUNTRIES = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'NO', 'CH']);
export const lezQuery = ([s, w, n, e]) => `[out:json][timeout:25];(relation["boundary"="low_emission_zone"](${s},${w},${n},${e});way["boundary"="low_emission_zone"](${s},${w},${n},${e}););out geom tags;`;

// Ways joined end to end into closed rings ([[lng, lat], ...]).
function rings(lines) {
  const left = lines.filter((l) => l.length > 1).map((l) => l.slice());
  const out = [];
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
  while (left.length) {
    let ring = left.shift();
    let grew = true;
    while (!same(ring[0], ring[ring.length - 1]) && grew) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const l = left[i];
        if (same(ring[ring.length - 1], l[0])) ring = ring.concat(l.slice(1));
        else if (same(ring[ring.length - 1], l[l.length - 1])) ring = ring.concat(l.slice(0, -1).reverse());
        else continue;
        left.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (ring.length >= 4) out.push(ring);
  }
  return out;
}

// { id, name, rings } for each zone in Overpass's answer.
export function parseZones(json) {
  const out = [];
  for (const el of json?.elements || []) {
    const tags = el.tags || {};
    const pts = (g) => (g || []).filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon)).map((p) => [p.lon, p.lat]);
    const lines = el.type === 'way' ? [pts(el.geometry)] : (el.members || []).filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => pts(m.geometry));
    const found = rings(lines);
    if (!found.length) continue;
    out.push({ id: `${el.type}/${el.id}`, name: tags['name:en'] || tags.name || '', rings: found });
  }
  return out;
}

const inside = (ring, [x, y]) => {
  let r = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
};

// The zones a route goes into, each once, with where along it: [{ zone, s }].
export function zonesOnRoute(route, zones, step = 200) {
  const out = [];
  if (!route?.coords?.length || !zones?.length) return out;
  const { coords, cum } = route;
  let next = 0;
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] < next && i < coords.length - 1) continue;
    next = cum[i] + step;
    for (const z of zones) {
      if (out.some((o) => o.zone.id === z.id)) continue;
      if (z.rings.some((r) => inside(r, coords[i]))) out.push({ zone: z, s: cum[i] });
    }
  }
  return out;
}

// Cities that keep cars off the road on some days by the plate's last digit
// (Waze's list of them, and Mexico City's Hoy No Circula). Jakarta's and São
// Paulo's have kept the same hours for years; the others change often, so
// Pintu says that there's a rule, not which plates it's for today.
export const PLATE_CITIES = [
  { id: 'jakarta', name: 'Jakarta', cc: 'ID', lat: -6.2, lng: 106.83, km: 18, rule: 'jakarta' },
  { id: 'saopaulo', name: 'São Paulo', cc: 'BR', lat: -23.55, lng: -46.63, km: 12, rule: 'saopaulo' },
  { id: 'bogota', name: 'Bogotá', cc: 'CO', lat: 4.65, lng: -74.08, km: 18, rule: 'pico' },
  { id: 'medellin', name: 'Medellín', cc: 'CO', lat: 6.25, lng: -75.57, km: 12, rule: 'pico' },
  { id: 'cali', name: 'Cali', cc: 'CO', lat: 3.44, lng: -76.52, km: 12, rule: 'pico' },
  { id: 'bucaramanga', name: 'Bucaramanga', cc: 'CO', lat: 7.12, lng: -73.12, km: 8, rule: 'pico' },
  { id: 'popayan', name: 'Popayán', cc: 'CO', lat: 2.44, lng: -76.61, km: 6, rule: 'pico' },
  { id: 'villavicencio', name: 'Villavicencio', cc: 'CO', lat: 4.14, lng: -73.63, km: 8, rule: 'pico' },
  { id: 'quito', name: 'Quito', cc: 'EC', lat: -0.18, lng: -78.47, km: 12, rule: 'pico' },
  { id: 'lima', name: 'Lima', cc: 'PE', lat: -12.05, lng: -77.04, km: 15, rule: 'pico' },
  { id: 'arequipa', name: 'Arequipa', cc: 'PE', lat: -16.4, lng: -71.54, km: 8, rule: 'pico' },
  { id: 'sanjose', name: 'San José', cc: 'CR', lat: 9.93, lng: -84.08, km: 10, rule: 'pico' },
  { id: 'mexicocity', name: 'Ciudad de México', cc: 'MX', lat: 19.43, lng: -99.13, km: 25, rule: 'hoynocircula' },
];
export function platesOnRoute(route) {
  if (!route?.coords?.length) return [];
  const step = Math.max(1, Math.floor(route.coords.length / 1500));
  return PLATE_CITIES.filter((c) => {
    for (let i = 0; i < route.coords.length; i += step) if (haversine(route.coords[i], [c.lng, c.lat]) <= c.km * 1000) return true;
    return haversine(route.coords[route.coords.length - 1], [c.lng, c.lat]) <= c.km * 1000;
  });
}

// What a low-emission zone asks for, by country, where it's one thing.
export const LEZ_NEEDS = { FR: 'critair', DE: 'plakette', GB: 'ulez', ES: 'distintivo' };
