// "Berbaloi singgah" on a real drive anywhere, as the app does it (findSights in
// js/app.js), step by step: the kept copy, the stretches beyond it, what the
// search server found in each, what was picked, and the detours.
//   node tests/live/sights-abroad.mjs [fromLng,fromLat] [toLng,toLat]
import { readFile } from 'node:fs/promises';
import { CONFIG } from '../../js/config.js';
import { fetchDriveTimes, fetchRoutes } from '../../js/routing.js';
import { DETOURS, FAR_M, detourAsk, detourGroups, detourTimes, inBand, pickSights } from '../../js/sights.js';
import { expandSights, sightsNear, stopsOnly } from '../../js/sights-data.js';
import { keptCover, outsideStretches, sightsAbroad } from '../../js/abroad.js';

const UA = 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)';
const get = (url, init = {}) => (String(url).startsWith('./data/')
  ? readFile(new URL(`../../${String(url).slice(2)}`, import.meta.url)).then((b) => new Response(b))
  : fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': UA } }));
const pt = (s, d) => { const [lng, lat] = (s || d).split(',').map(Number); return { lng, lat, name: '' }; };
const from = pt(process.argv[2], '100.5018,13.7563');
const to = pt(process.argv[3], '99.8325,19.9105');

let t = Date.now();
const [route] = await fetchRoutes({ from, to, stops: [], mode: 'car', alternates: 0 }, { fetchImpl: get, providers: CONFIG.routing.filter((p) => p.name === 'fossgis') });
console.log(`Route: ${(route.length / 1000).toFixed(0)} km, ${route.coords.length} points (${Date.now() - t} ms)`);

const kept = expandSights(JSON.parse(await readFile(new URL('../../data/sights.json', import.meta.url), 'utf8')));
let sights = sightsNear(route, stopsOnly(kept), FAR_M + 5000);
console.log(`Kept copy: ${sights.length} near the road`);

const covered = await keptCover({ fetchImpl: get });
const away = outsideStretches(route, covered, FAR_M);
console.log(`Stretches beyond the kept copy: ${away.length}`);
t = Date.now();
const more = await sightsAbroad(away, { fetchImpl: get, onPart: (l) => console.log(`  after a stretch: ${l.length} in all (${Date.now() - t} ms)`) });
console.log(`Search server: ${more.found.length} found, ${more.asked} asked, ${more.failed} failed (${Date.now() - t} ms)`);
const have = new Set(sights.map((p) => p.id));
sights = [...sights, ...more.found.filter((p) => !have.has(p.id) && !covered.inside(p.lng, p.lat))];
console.log(`Together: ${sights.length}; kinds ${JSON.stringify(sights.reduce((m, p) => ({ ...m, [p.kind]: (m[p.kind] || 0) + 1 }), {}))}; known ${sights.filter((p) => p.known).length}`);

const picked = pickSights(route, sights);
console.log(`Picked: ${picked.length}: ${picked.map((p) => `${p.name} [${p.kind}, ${(p.off / 1000).toFixed(1)} km off, ${(p.along / 1000).toFixed(0)} km along]`).join('; ')}`);
const timed = [];
t = Date.now();
for (const group of detourGroups(picked)) {
  const { sources, targets } = detourAsk(route, group);
  const rows = await fetchDriveTimes(sources, { targets, mode: 'car', fetchImpl: get }).catch((e) => { console.log(`  a group not timed: ${e.message}`); return null; });
  const adds = detourTimes(rows, group.length);
  group.forEach((p, i) => timed.push({ ...p, detour: adds[i] }));
}
console.log(`Detours timed (${Date.now() - t} ms)`);
for (const m of DETOURS) {
  const band = inBand(timed, m, route.length);
  console.log(`  up to ${m} min: ${band.length}: ${band.map((p) => `${p.name} (${p.detour == null ? '?' : Math.round(p.detour / 60)} min)`).join('; ')}`);
}
