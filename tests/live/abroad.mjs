// Pintu beyond Malaysia, against the real servers: place search anywhere, worth
// a stop and the tour guide's sources, and prayer times. Run by the "Check
// abroad" workflow: it needs the internet, so it's not one of the usual tests.
import { readFile } from 'node:fs/promises';
import { CONFIG } from '../../js/config.js';
import { fetchRoutes } from '../../js/routing.js';
import { FAR_M, pickSights } from '../../js/sights.js';
import { keptCover, outsideStretches, samplePoints, sightsAbroad, tourAbroad } from '../../js/abroad.js';
import { fetchMonth } from '../../js/prayer.js';
import { findSides } from '../../js/sides.js';
import { holidayAbroad, loadHolidaysAbroad } from '../../js/holidays-abroad.js';
import { romanThai } from '../../js/thai.js';
import { airAbroad } from '../../js/air-abroad.js';
import { countryAt, emergencyFor, zoneFor } from '../../js/countries.js';
import { CURRENCY, loadRates } from '../../js/fx.js';

const UA = 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)';
const get = async (url) => {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, text: text.slice(0, 200), ms: Date.now() - t0 };
  } catch (e) { return { status: 0, text: e.message, ms: Date.now() - t0 }; }
};
const pause = () => new Promise((r) => setTimeout(r, 1500));

console.log('== Place search, anywhere, from near Kuala Lumpur');
for (const q of ['Hat Yai', 'Bangkok', 'Jakarta', 'Tokyo Tower', 'Phuket airport']) {
  const r = await get(`https://photon.komoot.io/api?${new URLSearchParams({ q, limit: '3', lat: '3.1390', lon: '101.6869', location_bias_scale: '0.3' })}`);
  console.log(`  ${q}: ${r.status} ${r.ms} ms: ${(r.json?.features || []).map((f) => `${f.properties.name} (${f.properties.countrycode}, ${f.properties.city || f.properties.state || ''})`).join('; ') || r.text}`);
  await pause();
}

console.log('\n== Worth a stop abroad: the search server by kind, in a stretch\'s box');
const KINDS = ['osm.tourism.attraction', 'osm.tourism.museum', 'osm.tourism.gallery', 'osm.tourism.viewpoint', 'osm.tourism.theme_park',
  'osm.tourism.zoo', 'osm.tourism.aquarium', 'osm.waterway.waterfall', 'osm.natural.waterfall', 'osm.natural.beach',
  'osm.natural.cave_entrance', 'osm.natural.hot_spring', 'osm.historic.castle', 'osm.historic.fort', 'osm.historic.monument',
  'osm.historic.ruins', 'osm.historic.archaeological_site', 'osm.historic.palace', 'osm.amenity.place_of_worship'];
for (const [name, [w, s, e, n]] of [['Hat Yai to Songkhla', [100.2, 6.8, 100.8, 7.4]], ['Ayutthaya', [100.3, 14.1, 100.8, 14.6]], ['Bali, Ubud', [115.1, -8.7, 115.5, -8.3]]]) {
  const r = await get(`https://photon.komoot.io/api?${new URLSearchParams({ lat: ((s + n) / 2).toFixed(4), lon: ((w + e) / 2).toFixed(4), limit: '50', include: KINDS.join(','), bbox: [w, s, e, n].join(',') })}`);
  const f = r.json?.features || [];
  console.log(`  ${name}: ${r.status} ${r.ms} ms, ${f.length} found: ${f.slice(0, 10).map((x) => `${x.properties.name} [${x.properties.osm_value}]`).join('; ')}`);
  await pause();
}

console.log('\n== The tour guide abroad: Wikipedia\'s places near a point');
for (const [lang, lat, lng] of [['en', 14.3532, 100.5689], ['ms', 7.0086, 100.4747], ['zh', 13.7563, 100.5018], ['ta', 1.3521, 103.8198]]) {
  const r = await get(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', list: 'geosearch', gscoord: `${lat}|${lng}`, gsradius: '10000', gslimit: '50', format: 'json', origin: '*' })}`);
  const g = r.json?.query?.geosearch || [];
  console.log(`  ${lang} at ${lat},${lng}: ${r.status} ${r.ms} ms, ${g.length} articles: ${g.slice(0, 6).map((x) => x.title).join('; ') || r.text}`);
}

console.log('\n== Prayer times');
const now = new Date();
for (const [name, lat, lng] of [['Kuala Lumpur', 3.139, 101.6869], ['Bangkok', 13.7563, 100.5018], ['Singapore', 1.2903, 103.852], ['Jakarta', -6.2088, 106.8456], ['Hat Yai', 7.0086, 100.4747], ['Tokyo', 35.6762, 139.6503]]) {
  const jakim = await get(`https://api.waktusolat.app/v2/solat/gps/${lat.toFixed(2)}/${lng.toFixed(2)}`);
  console.log(`  ${name}, JAKIM (Waktu Solat API): ${jakim.status} ${jakim.json?.zone || jakim.text.slice(0, 100)}`);
  const al = await get(`https://api.aladhan.com/v1/calendar/${now.getFullYear()}/${now.getMonth() + 1}?${new URLSearchParams({ latitude: String(lat), longitude: String(lng), iso8601: 'true' })}`);
  const day = al.json?.data?.[0];
  console.log(`  ${name}, Aladhan (no method given): ${al.status} ${al.ms} ms, method ${JSON.stringify(day?.meta?.method?.id)} ${day?.meta?.method?.name || ''}, zone ${day?.meta?.timezone || ''}; day ${day?.date?.gregorian?.day}: ${day ? ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((k) => `${k} ${day.timings[k]}`).join(', ') : al.text}`);
  await pause();
}

console.log('\n== Pintu itself, on real drives');
const withUa = (url, init = {}) => (String(url).startsWith('./data/')
  ? readFile(new URL(`../../${String(url).slice(2)}`, import.meta.url)).then((b) => new Response(b))
  : fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': UA } }));
const covered = await keptCover({ fetchImpl: withUa });
for (const [name, from, to] of [['Kuala Lumpur to Hat Yai', [101.6869, 3.139], [100.4747, 7.0086]], ['Bangkok to Ayutthaya', [100.5018, 13.7563], [100.5689, 14.3532]]]) {
  const t0 = Date.now();
  const [route] = await fetchRoutes({ from: { lng: from[0], lat: from[1], name: '' }, to: { lng: to[0], lat: to[1], name: '' }, stops: [], mode: 'car', alternates: 0 }, { fetchImpl: withUa, providers: CONFIG.routing.filter((p) => p.name === 'fossgis') }).catch((e) => { console.log(`  ${name}: no route, ${e.message}`); return []; });
  if (!route) continue;
  const away = outsideStretches(route, covered, FAR_M);
  console.log(`  ${name}: ${(route.length / 1000).toFixed(0)} km (${Date.now() - t0} ms); ${away.length} stretches outside the kept copies`);
  const t1 = Date.now();
  const { found, asked, failed } = await sightsAbroad(away, { fetchImpl: withUa });
  // As the app does: those in Malaysia are kept already.
  const picked = pickSights(route, found.filter((p) => !covered.inside(p.lng, p.lat)));
  console.log(`    worth a stop: ${found.length} found in ${asked} asks (${failed} failed, ${Date.now() - t1} ms); picked ${picked.length}: ${picked.slice(0, 10).map((p) => `${p.name} [${p.kind}${p.known ? ', known' : ''}]`).join('; ')}`);
  const t2 = Date.now();
  const tour = (await tourAbroad(samplePoints(outsideStretches(route, covered, 3500)), 'en', { fetchImpl: withUa })).filter((p) => !covered.inside(p.lng, p.lat));
  console.log(`    tour guide (en): ${tour.length} articles (${Date.now() - t2} ms): ${tour.slice(0, 8).map((p) => p.name).join('; ')}`);
}
for (const [name, lat, lng] of [['Hat Yai', 7.0086, 100.4747], ['Singapore', 1.2903, 103.852], ['Kuala Lumpur', 3.139, 101.6869]]) {
  const data = await fetchMonth(lat, lng, { fetchImpl: withUa });
  const today = data?.days[new Date().getDate()];
  console.log(`  prayer times, ${name}: ${data ? `${data.zone}${data.method ? ` (${data.method})` : ''}; today Maghrib ${today ? new Date(today.maghrib).toISOString() : '?'}` : 'none'}`);
  await pause();
}

console.log('\n== Which side traffic keeps to (data/sides.json), on real drives');
for (const [name, from, to] of [['Udon Thani to Vang Vieng, over the Friendship Bridge', [102.79, 17.41], [102.4497, 18.9235]], ['Aranyaprathet to Siem Reap', [102.5, 13.69], [103.86, 13.36]], ['Kuala Lumpur to Hat Yai', [101.6869, 3.139], [100.4747, 7.0086]]]) {
  const [route] = await fetchRoutes({ from: { lng: from[0], lat: from[1], name: '' }, to: { lng: to[0], lat: to[1], name: '' }, stops: [], mode: 'car', alternates: 0 }, { fetchImpl: withUa, providers: CONFIG.routing.filter((p) => p.name === 'fossgis') }).catch((e) => { console.log(`  ${name}: no route, ${e.message}`); return []; });
  if (!route) continue;
  const spans = await findSides(route, { fetchImpl: withUa });
  console.log(`  ${name}, ${(route.length / 1000).toFixed(0)} km: ${spans ? spans.map((x) => `${x.side} ${(x.from / 1000).toFixed(1)}–${(x.to / 1000).toFixed(1)} km`).join(', ') : 'no outlines yet'}`);
}

console.log('\n== Public holidays abroad (data/holidays-abroad.json)');
const hols = await loadHolidaysAbroad({ fetchImpl: withUa }).catch(() => null);
if (!hols) console.log('  not built yet');
else for (const cc of ['TH', 'SG', 'ID', 'BN', 'LA', 'KH', 'VN', 'JP']) {
  const days = hols.get(cc);
  const next = days ? [...days].filter(([d]) => d >= new Date().toISOString().slice(0, 10)).slice(0, 3) : [];
  console.log(`  ${cc}: ${days ? `${days.size} days; next ${next.map(([d, n]) => `${d} ${n}`).join('; ')}` : 'none'}`);
}

console.log('\n== Thai names in English letters, from the search server');
const thai = await get(`https://photon.komoot.io/api?${new URLSearchParams({ q: 'วัด', lat: '7.0086', lon: '100.4747', limit: '15' })}`);
for (const f of thai.json?.features || []) if (/[฀-๿]/.test(f.properties.name || '')) console.log(`  ${f.properties.name} -> ${romanThai(f.properties.name)}`);

console.log('\n== The air abroad (Open-Meteo, Copernicus CAMS): Chiang Mai, Chiang Rai, Hat Yai, Vientiane');
const airAt = [{ lng: 98.98, lat: 18.79 }, { lng: 99.83, lat: 19.91 }, { lng: 100.47, lat: 7.01 }, { lng: 102.63, lat: 17.97 }];
try {
  const air = await airAbroad(airAt, { fetchImpl: withUa, name: (p) => `${p.lat},${p.lng}` });
  for (const a of air) console.log(`  ${a.name}: US AQI ${a.api}, at ${new Date(a.at).toISOString()}`);
  if (air.length !== airAt.length) console.log(`  only ${air.length} of ${airAt.length} answered`);
} catch (e) { console.log(`  failed: ${e.message}`); }

console.log('\n== Which country, from the search server, with who to call and the clocks there');
for (const [lng, lat] of [[100.47, 7.01], [102.63, 17.97], [104.92, 11.56], [105.85, 21.03], [96.16, 16.84], [106.83, -6.2], [103.82, 1.35], [114.94, 4.89], [139.69, 35.69], [-0.13, 51.51]]) {
  const cc = await countryAt(lng, lat, { fetchImpl: withUa }).catch((e) => `failed: ${e.message}`);
  const e = emergencyFor(cc);
  console.log(`  ${lat},${lng}: ${cc}; call ${e.call}${e.known ? '' : ' (112, not listed)'}; ${zoneFor(cc, lng) || 'no zone'}`);
  await pause();
}

console.log("\n== Bank Negara's rates for the money abroad");
const rates = await loadRates({ fetchImpl: withUa }).catch((e) => ({ error: e.message }));
if (rates.error) console.log(`  failed: ${rates.error}`);
else console.log(`  ${rates.date}: ${Object.entries(CURRENCY).map(([cc, code]) => `${cc} ${code} ${rates[code] ? `RM${rates[code].toFixed(4)}` : 'none'}`).join('; ')}`);
