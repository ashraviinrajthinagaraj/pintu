// Places worth going to near you: from the map's own tiles, the search server
// (asked by kind) and OpenStreetMap all at once, each shown as it answers, so
// a busy OpenStreetMap server never leaves you looking at nothing.
import { CONFIG } from './config.js';
import { haversine } from './geo.js';
import { within } from './net.js';
import { tilesAround } from './parking.js';
import { overpass } from './places.js';
import { readPlaces, tileAddress } from './tiles.js';
import { halalOf } from './halal.js';
import { loadDriveThrus } from './drivethru-data.js';
import { keptCover } from './kept-area.js';
import { readableName } from './thai.js';

const FOOD = new Set(['restaurant', 'fast_food', 'food_court', 'cafe']);
const SIGHTS = new Set(['attraction', 'museum', 'viewpoint', 'theme_park', 'zoo', 'aquarium', 'gallery', 'monument', 'memorial', 'castle', 'ruins', 'fort']);
const STAYS = new Set(['hotel', 'motel', 'guest_house', 'hostel', 'resort']);

// `radius` is how far OpenStreetMap is asked first, for the nearest quickly;
// then it's asked out to WIDE_M (38 km), or further where the category already
// looks further (weekend ideas, sunsets), and everything in it is kept.
export const NEARBY = {
  sights: {
    tile: (p) => !!p.name && (SIGHTS.has(p.subclass) || SIGHTS.has(p.class)),
    query: '["tourism"~"^(attraction|museum|viewpoint|theme_park|zoo|aquarium|gallery)$"]["name"]',
    radius: 10000,
    photon: ['osm.tourism.attraction', 'osm.tourism.museum', 'osm.tourism.viewpoint', 'osm.tourism.theme_park', 'osm.tourism.zoo', 'osm.tourism.aquarium', 'osm.tourism.gallery'],
  },
  food: {
    tile: (p) => !!p.name && (FOOD.has(p.subclass) || FOOD.has(p.class)),
    query: '["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]["name"]',
    radius: 3000,
    photon: ['osm.amenity.restaurant', 'osm.amenity.fast_food', 'osm.amenity.cafe', 'osm.amenity.food_court'],
  },
  // The map's tiles don't say which have one: kept with the app (see drivethru-data.js).
  drivethru: { tile: () => false, query: '["drive_through"="yes"]', radius: 10000, kept: loadDriveThrus },
  // The map's tiles put charging stations under "fuel" too: those are EV.
  fuel: { tile: (p) => (p.class === 'fuel' || p.subclass === 'fuel') && p.subclass !== 'charging_station', query: '["amenity"="fuel"]', radius: 6000, photon: ['osm.amenity.fuel'] },
  ev: { tile: (p) => p.subclass === 'charging_station', query: '["amenity"="charging_station"]', radius: 15000, photon: ['osm.amenity.charging_station'] },
  hospital: { tile: (p) => p.subclass === 'hospital', query: '["amenity"="hospital"]', radius: 30000, photon: ['osm.amenity.hospital'] },
  hotel: {
    tile: (p) => !!p.name && (p.class === 'lodging' || STAYS.has(p.subclass)),
    query: '["tourism"~"^(hotel|motel|guest_house|hostel|resort)$"]["name"]',
    radius: 10000,
    photon: ['osm.tourism.hotel', 'osm.tourism.motel', 'osm.tourism.guest_house', 'osm.tourism.hostel'],
  },
  // Pasar malam: markets, with the nights they're on from their hours (see marketNights).
  market: { tile: () => false, query: '["amenity"="marketplace"]', radius: 15000, overpassOnly: true, photon: ['osm.amenity.marketplace'] },
  // Somewhere for the weekend, further out: waterfalls, beaches, forests, the
  // zoo, a viewpoint, a museum. Each kind asked as far as it's worth driving.
  ideas: {
    tile: () => false,
    queries: [
      ['["natural"="waterfall"]["name"]', 60000], ['["natural"="beach"]["name"]', 90000],
      ['["leisure"="nature_reserve"]["name"]', 60000], ['["tourism"~"^(theme_park|zoo|aquarium)$"]["name"]', 60000],
      ['["tourism"="viewpoint"]["name"]', 40000], ['["tourism"="museum"]["name"]', 20000], ['["leisure"="park"]["name"]["wikidata"]', 25000],
    ],
    radius: 90000,
    photon: ['osm.waterway.waterfall', 'osm.natural.waterfall', 'osm.natural.beach', 'osm.leisure.nature_reserve', 'osm.tourism.theme_park', 'osm.tourism.zoo', 'osm.tourism.aquarium', 'osm.tourism.viewpoint', 'osm.tourism.museum'],
  },
  // Toilets: mapped ones (in malls, R&Rs, parks), and playgrounds, for a break with children.
  toilets: { tile: () => false, query: '["amenity"="toilets"]', radius: 3000, overpassOnly: true, photon: ['osm.amenity.toilets'] },
  playground: { tile: () => false, query: '["leisure"="playground"]', radius: 5000, overpassOnly: true, photon: ['osm.leisure.playground'] },
  // Somewhere to watch the sun go down: viewpoints and beaches (see sunset.js).
  sunset: {
    tile: () => false,
    queries: [['["tourism"="viewpoint"]', 40000], ['["natural"="beach"]["name"]', 60000]],
    radius: 60000,
    photon: ['osm.tourism.viewpoint', 'osm.natural.beach'],
  },
  // Bikes and scooters to hire: the docks and shops on the map, with how many
  // are there right now where the scheme says (see bikes.js).
  bikes: { tile: () => false, query: '["amenity"~"^(bicycle_rental|kick-scooter_rental)$"]', radius: 3000, overpassOnly: true, photon: ['osm.amenity.bicycle_rental'] },
};
export const NEARBY_ORDER = ['sights', 'food', 'market', 'ideas', 'sunset', 'toilets', 'playground', 'drivethru', 'fuel', 'ev', 'bikes', 'hotel', 'hospital'];

const TILE_RADIUS = 2500;
const TILE_WAIT_MS = 6000;
const SEARCH_WAIT_MS = 6000;
const OSM_WAIT_MS = 25000;   // OpenStreetMap's busy servers, for the nearest: no longer than this, with the others shown meanwhile
export const WIDE_M = 38000; // and then everything this far, for every category
export const WIDE_MAX = 20000;          // places, at most, from one ask (more than any category has within 38 km, but food in a city)
const WIDE_WAIT_MS = 90000;
const WIDE_KEEP_MS = 20 * 60e3;         // asked again here within this long: kept from last time
export const MAX_SHOWN = 30;            // shown at a time; "Tunjuk lagi" for the next

const at = (center) => `${center.lat.toFixed(5)},${center.lng.toFixed(5)}`;
// How far a category is searched in all: 38 km, or further where it already looked further.
export const wideRadius = (category) => Math.max(NEARBY[category].radius, WIDE_M);

// The nearest first (its own radius, a few), or `wide`: everything out to 38 km.
export function nearbyQuery(category, center, { wide = false } = {}) {
  const { query, queries, radius } = NEARBY[category];
  if (queries) return `[out:json][timeout:90];(${queries.map(([q, r]) => `nwr${q}(around:${Math.max(r, WIDE_M)},${at(center)});`).join('')});out center tags ${WIDE_MAX};`;
  if (wide) return `[out:json][timeout:90];nwr${query}(around:${wideRadius(category)},${at(center)});out center tags ${WIDE_MAX};`;
  return `[out:json][timeout:15];nwr${query}(around:${radius},${at(center)});out center tags 120;`;
}

// Food of one kind ("nasi lemak", "roti canai", "kopi"): by its name, or what
// OpenStreetMap says it serves.
const FOOD_PLACES = '["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]';
const regexSafe = (s) => s.replace(/[\\^$.*+?()[\]{}|"]/g, '').trim();
export function termQuery(term, center, radius = 5000) {
  const name = regexSafe(term);
  const cuisine = name.toLowerCase().replace(/\s+/g, '_');
  const wide = radius > 5000;
  return `[out:json][timeout:${wide ? 90 : 15}];(nwr${FOOD_PLACES}["name"~"${name}",i](around:${radius},${at(center)});nwr${FOOD_PLACES}["cuisine"~"${cuisine}",i](around:${radius},${at(center)}););out center tags ${wide ? WIDE_MAX : 120};`;
}

export function parseNearby(json) {
  const out = [];
  for (const el of json.elements || []) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const tags = el.tags || {};
    out.push({
      id: `${el.type}/${el.id}`,
      name: readableName(tags.name || tags['name:ms'] || tags['name:en'] || tags.brand || tags.operator || '', tags['name:en']),
      kind: tags.tourism || tags.amenity || tags.natural || tags.leisure || '',
      lng,
      lat,
      ...(tags.opening_hours ? { hours: tags.opening_hours } : {}),
      // Food: halal or not, its cooking and its brand (for chains), for the food screens (food.js).
      ...(FOOD.has(tags.amenity) ? {
        halal: halalOf({ name: tags.name || '', brand: tags.brand || '', tags }),
        ...(tags.cuisine ? { cuisine: tags.cuisine } : {}),
        ...(tags.brand ? { brand: tags.brand } : {}),
        // How much the map says about it, beyond where it is (hidden gems want some).
        detail: ['cuisine', 'opening_hours', 'website', 'phone', 'contact:phone', 'description', 'diet:halal', 'outdoor_seating', 'takeaway', 'delivery'].filter((k) => tags[k]).length,
      } : {}),
      // What a toilet has, and which way a viewpoint looks.
      ...(tags.amenity === 'toilets' ? { toilet: { fee: tags.fee || '', wheelchair: tags.wheelchair || '', changing: tags.changing_table || '' } } : {}),
      ...(tags.direction ? { direction: tags.direction } : {}),
    });
  }
  return out;
}

// Closest first, each place once (the same place from two sources, or twice on
// the map, is one). Thousands at a time, out to 38 km: twins are looked for only
// in the squares around each place, about 220 m across.
const CELL = 0.002;
const MORE = ['hours', 'cuisine', 'brand', 'detail', 'halal'];
export function rankNearby(places, center, radius, most = Infinity) {
  const near = places
    .map((p) => ({ ...p, distance: haversine([center.lng, center.lat], [p.lng, p.lat]) }))
    .filter((p) => p.distance <= radius)
    .sort((a, b) => a.distance - b.distance);
  const out = [];
  const cells = new Map();
  for (const p of near) {
    const cx = Math.floor(p.lng / CELL), cy = Math.floor(p.lat / CELL);
    let twin = null;
    for (let dx = -1; dx <= 1 && !twin; dx++) {
      for (let dy = -1; dy <= 1 && !twin; dy++) {
        twin = (cells.get(`${cx + dx},${cy + dy}`) || []).find((q) => haversine([q.lng, q.lat], [p.lng, p.lat]) < (p.name && p.name === q.name ? 120 : 30)) || null;
      }
    }
    if (!twin) {
      out.push(p);
      const k = `${cx},${cy}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
      if (out.length === most) break;
      continue;
    }
    // What one source knew about it, the other may not have: its hours, its
    // cooking, whether it's halal, and its OpenStreetMap id.
    for (const k of MORE) if (twin[k] == null && p[k] != null) twin[k] = p[k];
    if (/^(node|way|relation)\//.test(p.id || '') && !/^(node|way|relation)\//.test(twin.id || '')) twin.id = p.id;
  }
  return out;
}

async function fromTiles(center, category, { signal, fetchImpl, tileUrl }) {
  const cat = NEARBY[category];
  const tiles = tilesAround(center.lng, center.lat, TILE_RADIUS);
  let read = 0;
  const found = [];
  await Promise.all(tiles.map(async (tile) => {
    try {
      const buffer = await within(TILE_WAIT_MS, signal, async (s) => {
        const r = await fetchImpl(tileAddress(tileUrl, tile), { signal: s });
        if (r.status === 404 || r.status === 204) return new ArrayBuffer(0);
        if (!r.ok) throw new Error(`tile ${r.status}`);
        return r.arrayBuffer();
      });
      for (const p of readPlaces(buffer, tile)) {
        if (cat.tile(p)) found.push({ id: p.id, name: p.name, kind: p.subclass || p.class, lng: p.lng, lat: p.lat, ...(category === 'food' ? { halal: halalOf({ name: p.name }) } : {}) });
      }
      read++;
    } catch { /* the rest may still answer */ }
  }));
  return { found, ok: read >= tiles.length / 2 };
}

// The search server, asked for places of these kinds within `radius` of a
// point (or with this in their name): [{ id, name, kind, lng, lat }]. The
// kinds go in one "include", commas between, meaning any of them; given
// separately it would want a place to be all of them, and find none.
export const searchBox = (center, radius) => {
  const dLat = radius / 110540, dLng = radius / (111320 * Math.cos((center.lat * Math.PI) / 180));
  return [center.lng - dLng, center.lat - dLat, center.lng + dLng, center.lat + dLat].map((x) => x.toFixed(4)).join(',');
};
export async function fromSearch(center, include, { signal, fetchImpl, term = '', limit = 50, radius }) {
  const params = new URLSearchParams({ lat: center.lat.toFixed(4), lon: center.lng.toFixed(4), limit: String(limit), include: include.join(',') });
  if (term) params.set('q', term);
  if (radius) params.set('bbox', searchBox(center, radius));
  const json = await within(SEARCH_WAIT_MS, signal, async (s) => {
    const res = await fetchImpl(`${CONFIG.search.url}?${params}`, { signal: s });
    if (!res.ok) throw new Error(`search ${res.status}`);
    return res.json();
  });
  const out = [];
  for (const f of json.features || []) {
    const p = f.properties || {};
    // Only what was asked for, in case a server ignores the filter.
    if (!include.includes(`osm.${p.osm_key}.${p.osm_value}`)) continue;
    const [lng, lat] = f.geometry?.coordinates || [];
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    out.push({ id: `${p.osm_type === 'N' ? 'node' : p.osm_type === 'W' ? 'way' : 'relation'}/${p.osm_id}`, name: readableName(p.name || ''), kind: p.osm_value, lng, lat });
  }
  return out;
}

// All the sources at once; `onPart(list)` with what's found so far, each time
// one answers. Throws only when none could be asked. The list's `whole` says
// whether it's everything out to 38 km, or only the nearest (the wide ask
// didn't answer).
export async function findNearby(center, category, {
  signal = new AbortController().signal,
  fetchImpl = (...a) => fetch(...a),
  tileUrl = CONFIG.poiTiles,
  servers = CONFIG.overpass,
  tags = false,     // what OpenStreetMap says about each place is wanted (halal food), not only where
  term = '',        // one kind of food, by name
  onPart,
  osmWait = OSM_WAIT_MS,
  wideWait = WIDE_WAIT_MS,
} = {}) {
  const cat = NEARBY[category];
  const byName = !!(term && category === 'food');
  const radius = byName ? WIDE_M : wideRadius(category);
  const got = { osm: null, near: null, kept: null, search: null, tiles: null };
  // OpenStreetMap's first: it says more about each place than the others do.
  const ranked = () => rankNearby([...(got.osm || []), ...(got.near || []), ...(got.kept || []), ...(got.search || []), ...(got.tiles || [])], center, radius);
  const asks = [];
  const ask = (key, run) => {
    const done = run().then((list) => {
      if (signal.aborted) return;
      got[key] = list;
      onPart?.(ranked());
    }, () => {});
    asks.push(done);
    return done;
  };
  // Kept with the app for Malaysia, Singapore and Brunei; elsewhere, OpenStreetMap.
  const keptHere = cat.kept && !byName && (await keptCover({ fetchImpl }))(center.lng, center.lat);
  if (keptHere) ask('kept', () => cat.kept({ fetchImpl }));
  // Nothing in the map's tiles says which nights a market is on, or where the waterfalls are.
  if (!byName && !cat.queries && !cat.overpassOnly && !cat.kept) {
    ask('tiles', async () => {
      const t = await fromTiles(center, category, { signal, fetchImpl, tileUrl });
      if (!t.ok && !t.found.length) throw new Error('no tiles');
      return t.found;
    });
  }
  if (cat.photon?.length) ask('search', () => fromSearch(center, cat.photon, { signal, fetchImpl, term: byName ? term : '', radius }));
  // OpenStreetMap: the nearest first, quickly, and then everything out to 38 km
  // (one ask at a time: its servers take two from a phone at most). What it said
  // here a little while ago is kept, and not asked again.
  const keep = `${category}:${byName ? term.toLowerCase() : ''}:${center.lat.toFixed(2)},${center.lng.toFixed(2)}`;
  const kept = wideKept.get(keep);
  if (kept && Date.now() - kept.at < WIDE_KEEP_MS) {
    got.osm = kept.list;
    onPart?.(ranked());
  } else if (!keptHere) {
    const nearFirst = cat.queries ? Promise.resolve() : ask('near', async () => {
      const json = await within(osmWait, signal, (s) => overpass(byName ? termQuery(term, center) : nearbyQuery(category, center), { signal: s, fetchImpl, servers }));
      if (!json) throw new Error('nothing answered');
      return parseNearby(json);
    });
    ask('osm', async () => {
      await nearFirst;
      if (signal.aborted) throw new Error('stopped');
      const json = await within(wideWait, signal, (s) => overpass(byName ? termQuery(term, center, WIDE_M) : nearbyQuery(category, center, { wide: true }), { signal: s, fetchImpl, servers }));
      if (!json) throw new Error('nothing answered');
      const list = parseNearby(json);
      wideKept.set(keep, { at: Date.now(), list });
      if (wideKept.size > 24) wideKept.delete(wideKept.keys().next().value);
      return list;
    });
  }
  await Promise.all(asks);
  if (signal.aborted) return [];
  if (!got.osm && !got.near && !got.search && !got.tiles && !got.kept) throw new Error('nothing answered');
  const out = ranked();
  Object.defineProperty(out, 'whole', { value: !!(got.osm || (keptHere && got.kept)) });
  return out;
}
const wideKept = new Map();
export const forgetNearby = () => wideKept.clear();

/* ---------- Pasar malam ---------- */

const DAY = 86400e3;
const MYT = 8 * 3600e3;
const EVENING = [18, 19, 20, 21];   // hours of the evening a night market is on
const midnightMyt = (ms) => Math.floor((ms + MYT) / DAY) * DAY - MYT;

// The evenings a market is on, from its opening hours: { tonight, nights: [0..6
// (Sunday first)], known }. Without hours, a "pasar malam" by name is a night
// market on nights unknown.
export function marketNights(place, now, { parseHours, isOpenAt }) {
  const h = place.hours ? parseHours(place.hours) : null;
  const named = /pasar\s*malam|night\s*market/i.test(place.name || '');
  if (!h) return { known: false, named, tonight: false, nights: [] };
  const today = midnightMyt(now);
  const nights = [];
  let tonight = false;
  for (let d = 0; d < 7; d++) {
    const day = today + d * DAY;
    const on = EVENING.some((hr) => isOpenAt(h, day + hr * 3600e3));
    if (!on) continue;
    nights.push(new Date(day + MYT).getUTCDay());
    if (d === 0) tonight = true;
  }
  return { known: true, named, tonight, nights: nights.sort((a, b) => a - b) };
}

// Tonight's first (nearest first), then the others on some evening, then
// those named "pasar malam" with no hours; daytime markets left out.
export function marketsTonight(places, now, fns) {
  const all = places.map((p) => ({ ...p, market: marketNights(p, now, fns) }));
  const tonight = all.filter((p) => p.market.tonight);
  const others = all.filter((p) => p.market.known && !p.market.tonight && p.market.nights.length);
  const unknown = all.filter((p) => !p.market.known && p.market.named);
  return [...tonight, ...others, ...unknown];
}

/* ---------- Weekend ideas ---------- */

const IDEA_GROUP = { waterfall: 'water', beach: 'water', nature_reserve: 'green', park: 'green', viewpoint: 'view', theme_park: 'fun', zoo: 'fun', aquarium: 'fun', museum: 'indoor' };
const INDOOR = new Set(['museum', 'aquarium']);
export const isIndoor = (p) => INDOOR.has(p.kind);

// A few of each kind, nearest first within each, taken in turn so the list
// isn't all one thing; indoor places first when the weekend's wet.
export function pickIdeas(places, { wet = false, most = 15, each = 3 } = {}) {
  const groups = new Map();
  for (const p of places) {
    const g = IDEA_GROUP[p.kind];
    if (!g || !p.name) continue;
    if (!groups.has(g)) groups.set(g, []);
    const list = groups.get(g);
    if (list.length < each) list.push(p);
  }
  const order = wet ? ['indoor', 'fun', 'view', 'water', 'green'] : ['water', 'green', 'view', 'fun', 'indoor'];
  const out = [];
  for (let round = 0; round < each; round++) {
    for (const g of order) {
      const p = groups.get(g)?.[round];
      if (p) out.push(p);
    }
  }
  return out.slice(0, most);
}
