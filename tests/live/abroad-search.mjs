// Place search anywhere in the world, against the real search server: what
// Pintu's search (js/search.js) finds from Kuala Lumpur, next to a single ask in
// English, so "Bangkok" is the city and "Tesco" the one down the road.
import { searchPlaces } from '../../js/search.js';

const UA = 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)';
const get = (url, init = {}) => fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': UA } });
const pause = () => new Promise((r) => setTimeout(r, 1200));
const KL = { lat: 3.1390, lng: 101.6869 };
const show = (list) => list.slice(0, 4).map((p) => `${p.name} (${p.country}${p.detail ? `, ${p.detail.slice(0, 30)}` : ''})`).join('; ');
let refused = 0;
for (const q of (process.argv[2] ? process.argv.slice(2) : ['Bangkok', 'Hat Yai', 'Danok', 'Phuket', 'Singapore', 'Jakarta', 'Tokyo', 'Tesco', 'KLCC', 'Masjid Negara', 'Penang', 'Mid Valley', 'Jalan Ampang', 'Mydin', 'Petronas Ipoh'])) {
  console.log(`\n${q}:`);
  const t0 = Date.now();
  try {
    const found = await searchPlaces(q, { near: KL, fetchImpl: get });
    console.log(`  Pintu (${Date.now() - t0} ms): ${show(found)}`);
  } catch (e) {
    refused++;
    console.log(`  Pintu: failed, ${e.message}`);
  }
  await pause();
  const one = new URLSearchParams({ q, limit: '4', lat: KL.lat, lon: KL.lng, location_bias_scale: '0.3', lang: 'en' });
  const res = await get(`https://photon.komoot.io/api?${one}`);
  const json = res.ok ? await res.json() : null;
  console.log(`  one ask, English, bias 0.3: ${res.status} ${(json?.features || []).map((f) => `${f.properties.name} (${f.properties.countrycode})`).join('; ')}`);
  await pause();
}
console.log(`\nRefused: ${refused}`);
