// Worth a stop, against the real servers: a real route (Kuala Lumpur to Kangar
// unless told otherwise), each stretch asked of each Overpass server in turn
// with how long it took and what came back, then the whole of it as the app
// does it. Run by hand, or by the "Check worth a stop" workflow: it needs the
// internet, so it's not one of the usual tests.
//   node tests/live/sights.mjs [fromLng,fromLat] [toLng,toLat]
import { CONFIG } from '../../js/config.js';
import { fetchRoutes, fetchDriveTimes } from '../../js/routing.js';
import { routeStretches, overpassAlong } from '../../js/places.js';
import { sightsQuery, parseSights, pickSights, inBand, detourAsk, detourGroups, detourTimes, FAR_M, DETOURS } from '../../js/sights.js';
import { expandSights, sightsNear, stopsOnly } from '../../js/sights-data.js';
import { readFile } from 'node:fs/promises';

const UA = 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)';
const ask = async (url, init = {}) => {
  const t = Date.now();
  try {
    const res = await fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': UA } });
    // What the routing server said when it wouldn't time a group, and how long it took.
    if (!res.ok && /sources_to_targets/.test(url)) console.log(`  matrix ${res.status} after ${Date.now() - t} ms, ${url.length} characters asked: ${(await res.clone().text()).slice(0, 300)}`);
    return res;
  } catch (e) {
    if (/sources_to_targets/.test(url)) console.log(`  matrix failed after ${Date.now() - t} ms, ${url.length} characters asked: ${e.message}`);
    throw e;
  }
};
const pt = (s, d) => { const [lng, lat] = (s || d).split(',').map(Number); return { lng, lat, name: '' }; };
const from = pt(process.argv[2], '101.6869,3.1390');
const to = pt(process.argv[3], '100.1980,6.4414');

const t0 = Date.now();
const [route] = await fetchRoutes({ from, to, stops: [], mode: 'car', alternates: 0 }, { fetchImpl: ask, providers: CONFIG.routing.filter((p) => p.name === 'fossgis') });
console.log(`Route: ${(route.length / 1000).toFixed(0)} km, ${route.coords.length} points (${Date.now() - t0} ms)`);

const stretches = routeStretches(route, FAR_M);
console.log(`${stretches.length} stretches`);

// As the app does it first: the copy kept with it, if it's been built.
const times = async (picked) => {
  const out = [];
  for (const group of detourGroups(picked)) {
    const { sources, targets } = detourAsk(route, group);
    const rows = await fetchDriveTimes(sources, { targets, fetchImpl: ask, providers: CONFIG.routing.filter((p) => p.name === 'fossgis') }).catch((e) => { console.log(`  drive times failed: ${e.message}`); return null; });
    const adds = detourTimes(rows, group.length);
    group.forEach((p, i) => out.push({ ...p, detour: adds[i] }));
  }
  return out;
};
const show = (timed) => {
  DETOURS.forEach((m, i) => {
    const shown = inBand(timed, m, route.length);
    console.log(`\n${i ? `${DETOURS[i - 1]} to ${m}` : `Under ${m}`} min there and back (${shown.length}):`);
    for (const p of shown) console.log(`  ${(p.along / 1000).toFixed(0)} km  ${p.name} (${p.kind}), ${(p.off / 1000).toFixed(1)} km off, +${p.detour != null ? Math.round(p.detour / 60) : '~?'} min`);
  });
};
try {
  const kept = expandSights(JSON.parse(await readFile(new URL('../../data/sights.json', import.meta.url), 'utf8')));
  const t2 = Date.now();
  const picked = pickSights(route, sightsNear(route, stopsOnly(kept), FAR_M + 5000));
  console.log(`\nFrom data/sights.json (${kept.length} places): ${picked.length} picked in ${Date.now() - t2} ms`);
  show(await times(picked));
} catch (e) {
  console.log(`\nNo data/sights.json to use (${e.message})`);
}
if (process.env.ONLY_DATA) process.exit(0);

// Each stretch, each server: status, time, how many, and any remark.
console.log('\nThe map servers, stretch by stretch:');
for (const [i, { box, line }] of stretches.entries()) {
  const body = new URLSearchParams({ data: sightsQuery(box, line) });
  for (const server of CONFIG.overpass) {
    const t = Date.now();
    let said;
    try {
      const res = await ask(server, { method: 'POST', body, signal: AbortSignal.timeout(30000) });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON */ }
      said = json ? `${res.status} ${json.elements?.length ?? '?'} found${json.remark ? `, remark: ${json.remark.slice(0, 160)}` : ''}` : `${res.status} ${text.replace(/\s+/g, ' ').slice(0, 200)}`;
    } catch (e) {
      said = `failed: ${e.name} ${e.message}`;
    }
    console.log(`  stretch ${i + 1} ${new URL(server).host}: ${said} (${Date.now() - t} ms)`);
  }
}

// As the app does it.
const t1 = Date.now();
const { elements, asked, failed } = await overpassAlong(route, sightsQuery, {
  padM: FAR_M,
  fetchImpl: ask,
  onPart: (p) => console.log(`  app: ${p.done}/${p.asked} done, ${p.failed} failed, ${p.elements.length} places so far (${Date.now() - t1} ms)`),
});
console.log(`App's way: ${asked} asked, ${failed} failed, ${elements.length} places (${Date.now() - t1} ms)`);
show(await times(pickSights(route, parseSights({ elements }))));
if (failed === asked) process.exit(1);
