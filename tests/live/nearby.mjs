// Nearby, against the real servers: for each kind of place, how long each
// source took and what came back: the map's own tiles, the search server
// (Photon, by kind), and each Overpass server. Run by hand, or by the "Check
// nearby" workflow: it needs the internet, so it's not one of the usual tests.
//   node tests/live/nearby.mjs [lng,lat ...]
// KINDS=hospital,food to ask about only those; NO_OSM=1 to leave out Overpass.
import { CONFIG } from '../../js/config.js';
import { NEARBY, NEARBY_ORDER, findNearby, nearbyQuery, parseNearby, rankNearby } from '../../js/nearby.js';
import { tilesAround } from '../../js/parking.js';
import { readPlaces, tileAddress } from '../../js/tiles.js';
import { haversine } from '../../js/geo.js';
import { readFile } from 'node:fs/promises';

const UA = 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)';
const timed = async (ms, fn) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const t0 = Date.now();
  try { return { value: await fn(ctrl.signal), ms: Date.now() - t0 }; } catch (e) { return { error: e.name === 'AbortError' ? `no answer in ${ms / 1000} s` : e.message, ms: Date.now() - t0 }; } finally { clearTimeout(timer); }
};
const get = (url, signal, init = {}) => fetch(url, { ...init, signal, headers: { ...(init.headers || {}), 'User-Agent': UA } });

// What the search server is asked for, by kind (as js/nearby.js has it).
const KINDS_ASKED = {
  sights: ['osm.tourism.attraction', 'osm.tourism.museum', 'osm.tourism.viewpoint', 'osm.tourism.theme_park', 'osm.tourism.zoo', 'osm.tourism.aquarium', 'osm.tourism.gallery'],
  food: ['osm.amenity.restaurant', 'osm.amenity.fast_food', 'osm.amenity.cafe', 'osm.amenity.food_court'],
  market: ['osm.amenity.marketplace'],
  ideas: ['osm.waterway.waterfall', 'osm.natural.waterfall', 'osm.natural.beach', 'osm.leisure.nature_reserve', 'osm.tourism.theme_park', 'osm.tourism.zoo', 'osm.tourism.aquarium', 'osm.tourism.viewpoint', 'osm.tourism.museum'],
  sunset: ['osm.tourism.viewpoint', 'osm.natural.beach'],
  toilets: ['osm.amenity.toilets'],
  playground: ['osm.leisure.playground'],
  fuel: ['osm.amenity.fuel'],
  ev: ['osm.amenity.charging_station'],
  hotel: ['osm.tourism.hotel', 'osm.tourism.motel', 'osm.tourism.guest_house', 'osm.tourism.hostel'],
  hospital: ['osm.amenity.hospital'],
};

const tileJson = await timed(15000, async (s) => (await get('https://tiles.openfreemap.org/planet', s)).json());
const tileUrl = tileJson.value?.tiles?.[0];
console.log(`Map tiles: ${tileUrl || tileJson.error} (${tileJson.ms} ms)`);

const spread = (list, c) => {
  if (!list.length) return '';
  const d = list.map((p) => haversine([c.lng, c.lat], [p.lng, p.lat])).sort((a, b) => a - b);
  return `, nearest ${(d[0] / 1000).toFixed(1)} km, furthest ${(d.at(-1) / 1000).toFixed(1)} km`;
};

const centres = (process.argv.slice(2).length ? process.argv.slice(2) : ['101.9424,2.7258', '101.6869,3.1390']).map((s) => { const [lng, lat] = s.split(',').map(Number); return { lng, lat }; });
for (const c of centres) {
  console.log(`\n=== Around ${c.lat}, ${c.lng}`);
  for (const cat of (process.env.KINDS ? process.env.KINDS.split(',') : NEARBY_ORDER)) {
    const def = NEARBY[cat];
    console.log(`\n${cat} (within ${def.radius / 1000} km):`);
    // As the app does it: everything at once, each answer shown as it comes.
    {
      const t0 = Date.now();
      let first = null;
      const r = await timed(130000, (s) => findNearby(c, cat, { signal: s, tileUrl, fetchImpl: (url, init) => (String(url).startsWith('./data/') ? readFile(new URL(`../../${String(url).slice(2)}`, import.meta.url)).then((b) => new Response(b)) : get(url, init?.signal || s, init)), onPart: (l) => { if (first == null && l.length) first = { ms: Date.now() - t0, n: l.length }; } }));
      console.log(`  the app: ${first ? `first ${first.n} shown after ${first.ms} ms, ` : ''}${r.error || `${r.value.length} in the end`} (${r.ms} ms)${r.value?.length ? `: ${r.value.slice(0, 4).map((p) => `${p.name || '?'} ${(p.distance / 1000).toFixed(1)} km`).join('; ')}` : ''}`);
      await new Promise((res) => setTimeout(res, 1500));
    }
    // The map's tiles.
    if (tileUrl && !def.queries && !def.overpassOnly) {
      const tiles = tilesAround(c.lng, c.lat, 2500);
      const r = await timed(10000, async (s) => {
        const found = [];
        await Promise.all(tiles.map(async (t) => {
          const res = await get(tileAddress(tileUrl, t), s);
          if (!res.ok) return;
          for (const p of readPlaces(await res.arrayBuffer(), t)) if (def.tile(p)) found.push({ ...p });
        }));
        return found;
      });
      console.log(`  tiles: ${r.error || `${r.value.length} found${spread(r.value, c)}`} (${r.ms} ms)`);
    }
    // The search server, by kind.
    // As the app asks: every kind in one "include", within a box the size of the search.
    const include = def.photon || KINDS_ASKED[cat] || [];
    if (include.length) {
      const form = 'as the app asks';
      await new Promise((r) => setTimeout(r, 1500));   // the search server turns away quick repeats
      const r = await timed(10000, async (s) => {
        const dLat = def.radius / 110540, dLng = def.radius / (111320 * Math.cos((c.lat * Math.PI) / 180));
        const bbox = [c.lng - dLng, c.lat - dLat, c.lng + dLng, c.lat + dLat].map((x) => x.toFixed(4)).join(',');
        const params = new URLSearchParams({ lat: c.lat.toFixed(4), lon: c.lng.toFixed(4), limit: '50', include: include.join(','), bbox });
        const res = await get(`${CONFIG.search.url}?${params}`, s);
        if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 120).replace(/\s+/g, ' ')}`);
        const json = await res.json();
        return (json.features || []).map((f) => ({ name: f.properties?.name, kind: `${f.properties?.osm_key}=${f.properties?.osm_value}`, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
      });
      const within = r.value ? rankNearby(r.value, c, def.radius, 1000) : [];
      console.log(`  photon (${form}): ${r.error || `${r.value.length} found, ${within.length} within ${def.radius / 1000} km${spread(r.value, c)}; kinds ${[...new Set(r.value.map((p) => p.kind))].slice(0, 6).join(' ')}`} (${r.ms} ms)`);
      if (r.value?.length) console.log(`    first: ${r.value.slice(0, 5).map((p) => `${p.name} ${(haversine([c.lng, c.lat], [p.lng, p.lat]) / 1000).toFixed(1)} km`).join('; ')}`);
    }
    // Each Overpass server.
    // Each Overpass server: the nearest, and everything out to 38 km (how many, how big, how long).
    for (const server of process.env.NO_OSM ? [] : CONFIG.overpass) {
      for (const wide of [false, true]) {
        let bytes = 0;
        const r = await timed(wide ? 100000 : 30000, async (s) => {
          const res = await get(server, s, { method: 'POST', headers: { 'Accept-Encoding': 'gzip' }, body: new URLSearchParams({ data: nearbyQuery(cat, c, { wide }) }) });
          if (!res.ok) throw new Error(`${res.status}`);
          const text = await res.text();
          bytes = text.length;
          if (!text.startsWith('{')) throw new Error(text.slice(0, 120).replace(/\s+/g, ' '));
          const json = JSON.parse(text);
          if (json.remark) throw new Error(json.remark.slice(0, 120));
          return parseNearby(json);
        });
        console.log(`  ${new URL(server).host}${wide ? ' out to 38 km' : ''}: ${r.error || `${r.value.length} found${spread(r.value, c)}, ${(bytes / 1024).toFixed(0)} KB`} (${r.ms} ms)`);
      }
    }
  }
}
