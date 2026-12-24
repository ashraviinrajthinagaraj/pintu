import { CONFIG } from './config.js';
import { readableName } from './thai.js';
import { parsePlusCode } from './pluscode.js';
import { canBeInMall, mallAt, mallsNow, mallsWithin, sameAsMall, withMall } from './mall-data.js';

const uniq = (list) => [...new Set(list.filter(Boolean))];

// `malls`: the outlines of the malls (see mall-data.js), for a shop or a
// restaurant inside one to be called by it.
export function toPlace(feature, { malls = null } = {}) {
  const p = feature.properties || {};
  const [lng, lat] = feature.geometry.coordinates;
  const street = [p.street, p.housenumber].filter(Boolean).join(' ');
  const own = p.name || street || p.city || p.county || p.state || '';
  // In Thai: in English letters, with the Thai first in the detail, to match the signs.
  const plain = readableName(own);
  // What sort of place: a station or a bus stop gets its departures shown.
  const kind = [p.osm_value, p.osm_key].filter((k) => typeof k === 'string' && k);
  // Inside a mall: "Oriental Kopi @ IOI City Mall", and the mall said instead of
  // the street (search gives the nearest road, often a car park's).
  const mall = malls && p.name && canBeInMall(kind) ? mallAt(malls, lng, lat) : null;
  const name = mall ? withMall(plain, mall) : plain;
  const detail = uniq([own !== plain ? own : '', ...uniq([p.name && !mall ? street : '', p.district || p.locality, p.city, p.state || p.county]).filter((x) => x !== own && !sameAsMall(x, mall)).map((x) => readableName(x))])
    .filter((x) => x !== plain)
    .join(', ');
  // Its town, for the year's summary of where you went.
  const town = readableName(p.city || p.county || '');
  // Its OpenStreetMap id: its opening hours can be asked for by it.
  const type = { N: 'node', W: 'way', R: 'relation' }[p.osm_type];
  const osm = type && Number.isFinite(+p.osm_id) ? `${type}/${p.osm_id}` : '';
  return { name, detail, lng, lat, country: p.countrycode || '', ...(kind.length ? { kind } : {}), ...(town && town !== plain ? { town } : {}), ...(osm ? { osm } : {}), ...(mall ? { mall } : {}) };
}

// Where the kept copies are, and names are in letters everyone here reads.
const HOME = ['MY', 'SG', 'BN'];
// A city, a country, an island, an airport: somewhere a whole name finds anywhere.
const BIG = new Set(['city', 'town', 'state', 'province', 'country', 'island', 'region', 'county', 'municipality', 'archipelago', 'aerodrome', 'administrative']);

export const isBig = (p, q) => (p.kind || []).some((k) => BIG.has(k)) && p.name.toLowerCase().startsWith(q.trim().toLowerCase());

// The search near you, with the same search anywhere in the world (in English):
// "Bangkok" is the city, not a Bangkok Bank down the road, while "Tesco" is the
// one nearby. Places abroad keep their English names, which are readable here
// (หาดใหญ่ is Hat Yai).
export function mergeSearch(near, wide, q) {
  const english = new Map(wide.filter((p) => p.osm).map((p) => [p.osm, p]));
  const out = near.map((p) => (p.osm && english.has(p.osm) && !HOME.includes(p.country) ? { ...p, name: english.get(p.osm).name, detail: english.get(p.osm).detail } : p));
  const same = (p) => (x) => (p.osm && x.osm === p.osm) || (x.name === p.name && x.detail === p.detail);
  // Only towns, countries and the like from far away; a shop abroad isn't put
  // among the ones nearby.
  const big = (p) => isBig(p, q);
  const [top, ...rest] = wide;
  if (top && big(top)) {
    const at = out.findIndex(same(top));
    // Here, by the name it has here (Pulau Pinang, not "Penang Island").
    const mine = at >= 0 && HOME.includes(out[at].country) ? out[at] : null;
    if (at >= 0) out.splice(at, 1);
    out.unshift({ ...(mine || top), big: true });
  }
  for (const p of rest) if (big(p) && !out.some(same(p))) out.push(p);
  return out.slice(0, 10);
}

export function parseResults(json, { malls = null } = {}) {
  const seen = new Set();
  const places = [];
  for (const f of json.features || []) {
    const place = toPlace(f, { malls });
    if (!place.name) continue;
    const key = `${place.name}|${place.detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    places.push(place);
  }
  return places;
}

// Someone sends you "3.1579, 101.7116": that's a place too.
export function parseCoordinates(text) {
  const m = text.trim().match(/^(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)$/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { name: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, detail: '', lat, lng, country: '' };
}

// How long a search waits for the malls' outlines the first time (they're
// asked for as the search box opens, so usually they're there already).
const MALLS_WAIT_MS = 250;

const SLOW_MS = 9000;
const inTime = (asked, ms) => new Promise((yes, no) => {
  const id = setTimeout(() => no(new Error('search too slow')), ms);
  asked.then(yes, no).finally(() => clearTimeout(id));
});
const ANSWER_MS = 10 * 60000;
const answers = new Map();

export async function searchPlaces(q, { near, signal, fetchImpl = (...a) => fetch(...a), malls = () => mallsWithin(MALLS_WAIT_MS) } = {}) {
  const coords = parseCoordinates(q);
  if (coords) return [coords];
  // A Plus Code: "6PH57VP3+PR", or "7VP3+PR" near where you are.
  const plus = parsePlusCode(q, near);
  if (plus) return [plus];
  // Typed a moment ago, and rubbed out back to: the same answer.
  const said = `${q.trim().toLowerCase()}|${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`;
  const before = answers.get(said);
  if (before && Date.now() - before.at < ANSWER_MS) return before.list;
  // Anywhere in the world: those nearer where you are (or the map is) first, and
  // the same asked without that, for a city or country far away (see mergeSearch).
  const params = new URLSearchParams({ q, limit: '10' });
  if (near) {
    params.set('lat', near.lat.toFixed(4));
    params.set('lon', near.lng.toFixed(4));
    params.set('location_bias_scale', '0.3');
  }
  const wide = new URLSearchParams({ q, limit: '5', lang: 'en' });
  const [res, far, outlines] = await Promise.all([
    // Busy now and then: nobody waits longer than this for it.
    inTime(fetchImpl(`${CONFIG.search.url}?${params}`, { signal }), SLOW_MS),
    fetchImpl(`${CONFIG.search.url}?${wide}`, { signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    Promise.resolve().then(malls).catch(() => null),
  ]);
  if (!res.ok) throw new Error(`search ${res.status}`);
  const list = mergeSearch(parseResults(await res.json(), { malls: outlines }), far ? parseResults(far, { malls: outlines }) : [], q);
  answers.set(said, { at: Date.now(), list });
  if (answers.size > 40) answers.delete(answers.keys().next().value);
  return list;
}
export const forgetAnswers = () => answers.clear();

export async function reversePlace(lng, lat, { signal, fetchImpl = (...a) => fetch(...a) } = {}) {
  const params = new URLSearchParams({ lat: lat.toFixed(6), lon: lng.toFixed(6), limit: '1' });
  const res = await fetchImpl(`${CONFIG.search.reverseUrl}?${params}`, { signal });
  if (!res.ok) throw new Error(`reverse ${res.status}`);
  const [place] = parseResults(await res.json(), { malls: mallsNow() });
  return place ? { ...place, lng, lat } : null;
}
