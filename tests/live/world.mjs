// By hand, against the real map servers: what Pintu finds for driving abroad
// (average speed checks, fuel along a desert road, animal crossings, cameras
// where the law doesn't allow them) with the countries' outlines kept with the
// app. Run by .github/workflows/check-world.yml.
//
//   node tests/live/world.mjs
import { readFile } from 'node:fs/promises';
import { overpass, overpassAlong } from '../../js/places.js';
import { averageOnRoute, averageQuery, parseAverage } from '../../js/average-speed.js';
import { fuelGaps, fuelOnRoute, fuelQuery, parseFuel } from '../../js/fuel-gaps.js';
import { parseFeature } from '../../js/road-features.js';
import { lawfulCameras } from '../../js/camera-law.js';
import { parseCameras } from '../../js/cameras.js';
import { countriesAlong, countryOf, countryNow, prepare } from '../../js/world.js';
import { emergencyFor } from '../../js/countries.js';
import { pumpAdvice } from '../../js/pump-names.js';
import { prepareTrip } from '../../js/routing.js';

const UA = { 'user-agent': 'Pintu check (https://github.com/ashraviinrajthinagaraj/pintu)' };
const local = async (u) => {
  const name = String(u).replace(/^\.\//, '');
  try { return new Response(await readFile(new URL(`../../${name}`, import.meta.url))); } catch { return new Response('', { status: 404 }); }
};
const net = (url, init) => fetch(url, { ...init, headers: { ...(init?.headers || {}), ...UA } });
globalThis.fetch = ((real) => (u, init) => (String(u).startsWith('./') ? local(u) : real(u, { ...init, headers: { ...(init?.headers || {}), ...UA } })))(globalThis.fetch);
const waits = { server: 60000, total: 180000 };

// A real road, from the routing server (FOSSGIS's Valhalla), as Pintu asks for it.
async function road(from, to) {
  const body = { locations: [{ lon: from[0], lat: from[1] }, { lon: to[0], lat: to[1] }], costing: 'auto', units: 'kilometers' };
  const res = await net('https://valhalla1.openstreetmap.de/route', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
  if (!res.ok) throw new Error(`route ${res.status}`);
  return prepareTrip((await res.json()).trip);
}
const km = (m) => `${Math.round(m / 1000)} km`;

console.log('== Which country, from the outlines');
for (const [name, p] of Object.entries({ 'Kuala Lumpur': [101.69, 3.14], Istanbul: [28.97, 41.01], Kampala: [32.58, 0.35], Riyadh: [46.72, 24.69], Caracas: [-66.9, 10.48], Moscow: [37.62, 55.75], Geneva: [6.14, 46.2], Strasbourg: [7.75, 48.58], Kehl: [7.81, 48.57] })) {
  const cc = await countryOf(p[0], p[1]);
  const e = emergencyFor(cc);
  const pump = pumpAdvice(cc, 'petrol');
  console.log(`${name}: ${cc}; call ${e.call}${e.known ? '' : ' (not known: 112)'}${pump ? `; petrol ${pump.yours}, not ${pump.other}` : ''}`);
}

console.log('\n== Average speed checks on the O-1 and O-2 in Istanbul');
try {
  const json = await overpass(averageQuery([40.95, 28.75, 41.15, 29.20]), { waits });
  if (!json) throw new Error('no server answered');
  const zones = parseAverage(json?.elements);
  console.log(`${zones.length} with a start and an end; ${json?.elements?.length ?? 0} relations`);
  for (const z of zones.slice(0, 8)) console.log(`  ${z.id} limit ${z.limit ?? '?'}`);
  const r = await road([28.86, 41.03], [29.09, 41.06]);
  const on = averageOnRoute(r, zones);
  console.log(`on a ${km(r.length)} drive across: ${on.map((z) => `${km(z.fromS)}–${km(z.toS)} at ${z.limit ?? '?'}`).join(', ') || 'none'}`);
} catch (e) { console.log('failed:', e.message); }

console.log('\n== Fuel from Riyadh to Hofuf');
try {
  const r = await road([46.72, 24.69], [49.58, 25.38]);
  const { elements, failed, asked } = await overpassAlong(r, fuelQuery, { padM: 1700, waits });
  const placed = fuelOnRoute(r, parseFuel(elements));
  console.log(`${km(r.length)}; ${asked} stretches asked, ${failed} failed; ${placed.length} stations by the road`);
  const gaps = failed ? [] : fuelGaps(placed, r.length);
  for (const g of gaps) console.log(`  ${km(g.toS - g.fromS)} with none after ${g.after ? `${g.after.name || 'a station'} at ${km(g.after.along)}` : 'the start'}`);
  if (!gaps.length) console.log('  no stretch of 100 km without one');
  const r2 = await road([133.88, -23.70], [131.04, -25.34]);
  const two = await overpassAlong(r2, fuelQuery, { padM: 1700, waits });
  const placed2 = fuelOnRoute(r2, parseFuel(two.elements));
  console.log(`Alice Springs to Uluru, ${km(r2.length)}: ${placed2.length} stations, ${two.failed} stretches failed`);
  for (const g of two.failed ? [] : fuelGaps(placed2, r2.length)) console.log(`  ${km(g.toS - g.fromS)} with none after ${g.after ? `${g.after.name || 'a station'} at ${km(g.after.along)}` : 'the start'}`);
} catch (e) { console.log('failed:', e.message); }

console.log('\n== Animal crossings');
for (const [name, b] of Object.entries({ 'Saudi Arabia, Riyadh–Hofuf': [24.5, 46.6, 25.5, 49.7], 'Sweden, around Umeå': [63.5, 19.5, 64.2, 20.8], 'Australia, the Stuart Highway': [-25.5, 130.8, -23.5, 134.0] })) {
  try {
    const json = await overpass(`[out:json][timeout:60];nwr["hazard"="animal_crossing"](${b.join(',')});out center tags 300;`, { waits });
    if (!json) throw new Error('no server answered');
    const found = (json?.elements || []).map(parseFeature).filter(Boolean);
    const kinds = {};
    for (const f of found) kinds[f.animal || 'not said'] = (kinds[f.animal || 'not said'] || 0) + 1;
    console.log(`${name}: ${found.length}`, kinds);
  } catch (e) { console.log(name, 'failed:', e.message); }
}

console.log('\n== Cameras where the law says no');
for (const [name, b] of Object.entries({ 'Zürich': [47.3, 8.4, 47.45, 8.65], 'Strasbourg and Kehl': [48.5, 7.65, 48.65, 7.9], 'Istanbul': [41.0, 28.9, 41.1, 29.1] })) {
  try {
    const json = await overpass(`[out:json][timeout:60];node["highway"="speed_camera"](${b.join(',')});out body 300;`, { waits });
    if (!json) throw new Error('no server answered');
    const cams = parseCameras(json || {});
    await prepare(cams.map((c) => [c.lng, c.lat]));
    const { kept, held } = lawfulCameras(cams, countryNow, null);
    console.log(`${name}: ${cams.length} mapped; ${kept.filter((c) => !c.zoned).length} shown, ${kept.filter((c) => c.zoned).length} as zones; held for ${[...held].join(', ') || 'none'}`);
  } catch (e) { console.log(name, 'failed:', e.message); }
}

console.log('\n== The countries on a drive from Geneva to Kehl');
try {
  const r = await road([6.14, 46.2], [7.81, 48.57]);
  console.log((await countriesAlong(r)).map((c) => `${c.cc} ${km(c.fromS)}–${km(c.toS)}`).join(', '));
} catch (e) { console.log('failed:', e.message); }

console.log('\n== What each pump charges (France, Austria)');
{
  const { pricesNear } = await import('../../js/pump-prices.js');
  for (const [cc, name, p] of [['FR', 'Paris', { lat: 48.8566, lng: 2.3522 }], ['AT', 'Vienna', { lat: 48.2082, lng: 16.3738 }]]) {
    try {
      const list = await pricesNear(cc, p, { fetchImpl: net });
      const one = list[0];
      console.log(`${name}: ${list.length} stations with prices; e.g. ${one ? `${one.address || one.name}: ${one.prices.map((x) => `${x.fuel} ${x.price}`).join(', ')}` : 'none'}`);
    } catch (e) { console.log(name, 'failed:', e.message); }
  }
}

console.log('\n== Bikes to hire, live (from the gbfs branch, once it is built)');
{
  const { bikesNear } = await import('../../js/bikes.js');
  for (const [name, p] of Object.entries({ Paris: { lat: 48.8566, lng: 2.3522 }, 'New York': { lat: 40.758, lng: -73.9855 }, Dubai: { lat: 25.2048, lng: 55.2708 } })) {
    try {
      const server = 'https://pintu.ashraviinrajthinagaraj.workers.dev';
      const asPage = (u, init) => net(u, String(u).startsWith(server) ? { ...init, headers: { origin: 'https://ashraviinrajthinagaraj.github.io' } } : init);
      const got = await bikesNear(p, { fetchImpl: asPage, server });
      console.log(`${name}: schemes ${got.schemes.join(', ') || 'none'}; ${got.stations.length} docks within 1.5 km (nearest: ${got.stations[0] ? `${got.stations[0].name}, ${got.stations[0].bikes} bikes, ${got.stations[0].ebikes} e-bikes` : '-'}); in the street: ${got.floating.map((f) => `${f.system} ${f.count} ${f.kind}`).join(', ') || 'none'}`);
    } catch (e) { console.log(name, 'failed:', e.message); }
  }
}

console.log('\n== Free spaces in car parks (Singapore, ParkAPI)');
{
  const { liveLots, SG_LOTS } = await import('../../js/carpark-live.js');
  for (const [name, p] of Object.entries({ 'Albert Centre, Singapore': { lat: 1.3015, lng: 103.8547 }, 'Zürich HB': { lat: 47.3779, lng: 8.5403 }, 'Dresden Altmarkt': { lat: 51.0504, lng: 13.7373 } })) {
    try {
      const got = await liveLots(p, { fetchImpl: (u, init) => (u === SG_LOTS ? local(u) : net(u, init)) });
      console.log(`${name}: ${got ? `${got.lots.length} car parks counted by ${got.source}; e.g. ${got.lots[0].name}: ${got.lots[0].free} of ${got.lots[0].total}` : 'none counted now'}`);
    } catch (e) { console.log(name, 'failed:', e.message); }
  }
}

console.log('\n== Arabic names on the map: the part of the map library that joins them');
{
  const { CONFIG } = await import('../../js/config.js');
  const res = await fetch(CONFIG.maplibre.rtlPlugin);
  const body = await res.text();
  console.log(res.status, `${Math.round(body.length / 1024)} KB`, `CORS ${res.headers.get('access-control-allow-origin')}`, /registerRTLTextPlugin/.test(body) ? 'registers itself' : 'NOT the plugin');
}
