// Beyond what the copies kept with the app cover. Worth a stop, the tour guide
// and drive-thrus come from data kept for Malaysia, Singapore and Brunei, built
// each week from OpenStreetMap (see sights-data.js, drivethru-data.js). Anywhere
// else in the world, they're asked for as they're needed:
//   worth a stop: the search server (Photon), by kind, a stretch of road at a
//     time, the best known first (it ranks places by their Wikipedia articles);
//   the tour guide: Wikipedia's own places near the road (CC BY-SA, credited
//     when one is read out, as for the kept ones).

import { CONFIG } from './config.js';
import { routeStretches } from './places.js';
import { cumulative } from './geo.js';
import { hasThai, readableName } from './thai.js';

export { keptCover } from './kept-area.js';

// Points along a line about this far apart, and its end.
function every(line, stepM) {
  const cum = cumulative(line);
  const out = [];
  let next = 0;
  line.forEach((p, i) => { if (cum[i] >= next) { out.push(p); next = cum[i] + stepM; } });
  if (out.at(-1) !== line.at(-1)) out.push(line.at(-1));
  return out;
}
const LOOK_EVERY_M = 2000;

// The stretches of a route (see routeStretches) with any of the road outside
// what the kept copies cover (`covered`, from keptCover).
export function outsideStretches(route, covered, padM, chunkM) {
  return routeStretches(route, padM, chunkM).filter((st) => every(st.line, LOOK_EVERY_M).some(([lng, lat]) => !covered(lng, lat)));
}

/* ---------- Worth a stop, from the search server ---------- */

export const SIGHT_KINDS = [
  'osm.tourism.attraction', 'osm.tourism.museum', 'osm.tourism.gallery', 'osm.tourism.viewpoint', 'osm.tourism.theme_park',
  'osm.tourism.zoo', 'osm.tourism.aquarium', 'osm.waterway.waterfall', 'osm.natural.waterfall', 'osm.natural.beach',
  'osm.natural.cave_entrance', 'osm.natural.hot_spring', 'osm.historic.castle', 'osm.historic.fort', 'osm.historic.monument',
  'osm.historic.ruins', 'osm.historic.archaeological_site', 'osm.historic.palace', 'osm.amenity.place_of_worship',
];
const KNOWN_FIRST = 12;    // the search server ranks by fame: the first so many of each stretch count as well known
const GAP_MS = 400;         // it turns away quick repeats

function sightKind(key, value) {
  if (value === 'waterfall') return 'waterfall';
  if (value === 'cave_entrance') return 'cave';
  if (value === 'hot_spring') return 'hotspring';
  if (value === 'beach') return 'beach';
  if (value === 'viewpoint') return 'viewpoint';
  if (value === 'museum' || value === 'gallery') return 'museum';
  if (key === 'historic') return 'historic';
  if (value === 'place_of_worship') return 'worship';
  return 'attraction';
}

// The search server's answer for one stretch, as worth a stop reads places.
export function parseSightsFound(json) {
  const out = [];
  (json?.features || []).forEach((f, i) => {
    const p = f.properties || {};
    const [lng, lat] = f.geometry?.coordinates || [];
    if (!p.name || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (!SIGHT_KINDS.includes(`osm.${p.osm_key}.${p.osm_value}`)) return;
    const type = { N: 'node', W: 'way', R: 'relation' }[p.osm_type] || 'node';
    // A name only in Thai or Japanese letters (none in English): not one of the better known here.
    // In Thai only: in English letters, the Thai kept to match the signs.
    out.push({ id: `${type}/${p.osm_id}`, name: readableName(p.name), ...(hasThai(p.name) ? { local: p.name } : {}), kind: sightKind(p.osm_key, p.osm_value), lat, lng, wiki: null, known: i < KNOWN_FIRST && /[a-z]/i.test(p.name) });
  });
  return out;
}

const wait = (ms, signal) => new Promise((resolve) => { const t = setTimeout(resolve, ms); signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true }); });

// Sights in each of these stretches, a stretch at a time: { found, asked, failed }.
export async function sightsAbroad(stretches, { signal, fetchImpl = (...a) => fetch(...a), onPart } = {}) {
  const found = new Map();
  let failed = 0;
  for (const [i, { box: [s, w, n, e] }] of stretches.entries()) {
    if (signal?.aborted) break;
    if (i) await wait(GAP_MS, signal);
    const params = new URLSearchParams({
      // English names: readable here, where the place's own may be in Thai or Japanese.
      lat: ((s + n) / 2).toFixed(4), lon: ((w + e) / 2).toFixed(4), limit: '50', lang: 'en',
      include: SIGHT_KINDS.join(','), bbox: [w, s, e, n].join(','),
    });
    try {
      const res = await fetchImpl(`${CONFIG.search.url}?${params}`, { signal });
      if (!res.ok) throw new Error(`search ${res.status}`);
      for (const p of parseSightsFound(await res.json())) if (!found.has(p.id)) found.set(p.id, p);
      onPart?.([...found.values()]);
    } catch {
      if (signal?.aborted) break;
      failed++;
    }
  }
  return { found: [...found.values()], asked: stretches.length, failed };
}

/* ---------- The tour guide, from Wikipedia ---------- */

const WIKI_RADIUS_M = 10000;   // the most Wikipedia looks around a point
const WIKI_EVERY_M = 15000;
const WIKI_MOST = 40;

// Points along these stretches of road, about every 15 km.
export function samplePoints(stretches, every = WIKI_EVERY_M, most = WIKI_MOST) {
  const out = [];
  for (const { line } of stretches) {
    const cum = cumulative(line);
    for (let d = 0; d <= cum.at(-1); d += every) {
      const i = Math.max(0, cum.findIndex((c) => c >= d));
      out.push(line[i]);
    }
  }
  const step = Math.max(1, Math.ceil(out.length / most));
  return out.filter((_, i) => i % step === 0);
}

// Wikipedia's articles near each point, in the language spoken: as the tour guide reads places.
export async function tourAbroad(points, lang, { signal, fetchImpl = (...a) => fetch(...a) } = {}) {
  const found = new Map();
  for (const [i, [lng, lat]] of points.entries()) {
    if (signal?.aborted) break;
    if (i) await wait(200, signal);
    const params = new URLSearchParams({
      action: 'query', list: 'geosearch', gscoord: `${lat.toFixed(5)}|${lng.toFixed(5)}`,
      gsradius: String(WIKI_RADIUS_M), gslimit: '50', format: 'json', origin: '*',
    });
    try {
      const res = await fetchImpl(`https://${lang}.wikipedia.org/w/api.php?${params}`, { signal });
      if (!res.ok) continue;
      for (const g of (await res.json())?.query?.geosearch || []) {
        if (!g.title || found.has(g.pageid)) continue;
        found.set(g.pageid, { id: `wp/${lang}/${g.pageid}`, name: g.title, kind: 'sight', lng: g.lon, lat: g.lat, wikis: { [lang]: g.title } });
      }
    } catch { /* that point skipped */ }
  }
  return [...found.values()];
}
