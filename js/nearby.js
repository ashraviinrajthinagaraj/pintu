// Places worth going to near you: from the map's own tiles first, and from
// OpenStreetMap when the tiles have too few.
import { CONFIG } from './config.js';
import { haversine } from './geo.js';
import { within } from './net.js';
import { tilesAround } from './parking.js';
import { overpass } from './places.js';
import { readPlaces, tileAddress } from './tiles.js';
import { halalOf } from './halal.js';

const FOOD = new Set(['restaurant', 'fast_food', 'food_court', 'cafe']);
const SIGHTS = new Set(['attraction', 'museum', 'viewpoint', 'theme_park', 'zoo', 'aquarium', 'gallery', 'monument', 'memorial', 'castle', 'ruins', 'fort']);
const STAYS = new Set(['hotel', 'motel', 'guest_house', 'hostel', 'resort']);

// `radius` is how far OpenStreetMap is asked to look when the tiles aren't enough.
export const NEARBY = {
  sights: {
    tile: (p) => !!p.name && (SIGHTS.has(p.subclass) || SIGHTS.has(p.class)),
    query: '["tourism"~"^(attraction|museum|viewpoint|theme_park|zoo|aquarium|gallery)$"]["name"]',
    radius: 10000,
  },
  food: {
    tile: (p) => !!p.name && (FOOD.has(p.subclass) || FOOD.has(p.class)),
    query: '["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]["name"]',
    radius: 3000,
  },
  drivethru: { tile: () => false, query: '["drive_through"="yes"]', radius: 10000 },
  fuel: { tile: (p) => p.class === 'fuel' || p.subclass === 'fuel', query: '["amenity"="fuel"]', radius: 6000 },
  ev: { tile: (p) => p.subclass === 'charging_station', query: '["amenity"="charging_station"]', radius: 15000 },
  hospital: { tile: (p) => p.subclass === 'hospital', query: '["amenity"="hospital"]', radius: 30000 },
  hotel: {
    tile: (p) => !!p.name && (p.class === 'lodging' || STAYS.has(p.subclass)),
    query: '["tourism"~"^(hotel|motel|guest_house|hostel|resort)$"]["name"]',
    radius: 10000,
  },
  // Pasar malam: markets, with the nights they're on from their hours (see marketNights).
  market: { tile: () => false, query: '["amenity"="marketplace"]', radius: 15000, overpassOnly: true },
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
  },
  // Toilets: mapped ones (in malls, R&Rs, parks), and playgrounds, for a break with children.
  toilets: { tile: () => false, query: '["amenity"="toilets"]', radius: 3000, overpassOnly: true },
  playground: { tile: () => false, query: '["leisure"="playground"]', radius: 5000, overpassOnly: true },
  // Somewhere to watch the sun go down: viewpoints and beaches (see sunset.js).
  sunset: {
    tile: () => false,
    queries: [['["tourism"="viewpoint"]', 40000], ['["natural"="beach"]["name"]', 60000]],
    radius: 60000,
  },
};
export const NEARBY_ORDER = ['sights', 'food', 'market', 'ideas', 'sunset', 'toilets', 'playground', 'drivethru', 'fuel', 'ev', 'hotel', 'hospital'];

const TILE_RADIUS = 2500;
const TILE_WAIT_MS = 6000;
const ENOUGH = 8;
const MAX_SHOWN = 30;

const at = (center) => `${center.lat.toFixed(5)},${center.lng.toFixed(5)}`;

export function nearbyQuery(category, center) {
  const { query, queries, radius } = NEARBY[category];
  if (queries) return `[out:json][timeout:25];(${queries.map(([q, r]) => `nwr${q}(around:${r},${at(center)});`).join('')});out center tags 400;`;
  return `[out:json][timeout:15];nwr${query}(around:${radius},${at(center)});out center tags 120;`;
}

// Food of one kind ("nasi lemak", "roti canai", "kopi"): by its name, or what
// OpenStreetMap says it serves.
const FOOD_PLACES = '["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]';
const regexSafe = (s) => s.replace(/[\\^$.*+?()[\]{}|"]/g, '').trim();
export function termQuery(term, center, radius = 5000) {
  const name = regexSafe(term);
  const cuisine = name.toLowerCase().replace(/\s+/g, '_');
  return `[out:json][timeout:15];(nwr${FOOD_PLACES}["name"~"${name}",i](around:${radius},${at(center)});nwr${FOOD_PLACES}["cuisine"~"${cuisine}",i](around:${radius},${at(center)}););out center tags 120;`;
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
      name: tags.name || tags['name:ms'] || tags['name:en'] || tags.brand || tags.operator || '',
      kind: tags.tourism || tags.amenity || tags.natural || tags.leisure || '',
      lng,
      lat,
      ...(tags.opening_hours ? { hours: tags.opening_hours } : {}),
      ...(FOOD.has(tags.amenity) ? { halal: halalOf({ name: tags.name || '', brand: tags.brand || '', tags }) } : {}),
      // What a toilet has, and which way a viewpoint looks.
      ...(tags.amenity === 'toilets' ? { toilet: { fee: tags.fee || '', wheelchair: tags.wheelchair || '', changing: tags.changing_table || '' } } : {}),
      ...(tags.direction ? { direction: tags.direction } : {}),
    });
  }
  return out;
}

// Closest first, each place once, never more than a screenful or two.
export function rankNearby(places, center, radius, most = MAX_SHOWN) {
  const near = places
    .map((p) => ({ ...p, distance: haversine([center.lng, center.lat], [p.lng, p.lat]) }))
    .filter((p) => p.distance <= radius)
    .sort((a, b) => a.distance - b.distance);
  const out = [];
  for (const p of near) {
    const twin = out.find((q) => haversine([q.lng, q.lat], [p.lng, p.lat]) < (p.name && p.name === q.name ? 120 : 30));
    if (!twin) out.push(p);
    // What one source knew about halal food, the other may not have.
    else if (twin.halal == null && p.halal != null) twin.halal = p.halal;
    if (out.length === most) break;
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

export async function findNearby(center, category, {
  signal = new AbortController().signal,
  fetchImpl = (...a) => fetch(...a),
  tileUrl = CONFIG.poiTiles,
  servers = CONFIG.overpass,
  tags = false,     // what OpenStreetMap says about each place is wanted (halal food), not only where
  term = '',        // one kind of food, by name
} = {}) {
  if (term && category === 'food') {
    const json = await overpass(termQuery(term, center), { signal, fetchImpl, servers });
    if (!json) throw new Error('nothing answered');
    return rankNearby(parseNearby(json), center, 5000);
  }
  const { radius } = NEARBY[category];
  // Nothing in the map's tiles says which nights a market is on, or where the waterfalls are.
  if (NEARBY[category].queries || NEARBY[category].overpassOnly) {
    const json = await overpass(nearbyQuery(category, center), { signal, fetchImpl, servers });
    if (!json) throw new Error('nothing answered');
    return rankNearby(parseNearby(json), center, radius, category === 'ideas' ? 400 : MAX_SHOWN);
  }
  const tiles = await fromTiles(center, category, { signal, fetchImpl, tileUrl });
  let ranked = rankNearby(tiles.found, center, radius);
  if (ranked.length >= ENOUGH && !tags) return ranked;
  // Too few close by, or the tiles couldn't be read: OpenStreetMap, further out.
  const json = await overpass(nearbyQuery(category, center), { signal, fetchImpl, servers }).catch(() => null);
  // OpenStreetMap's first: it says more about each place than the tiles do.
  if (json) ranked = rankNearby([...parseNearby(json), ...tiles.found], center, radius);
  else if (!tiles.ok) throw new Error('nothing answered');
  return ranked;
}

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
