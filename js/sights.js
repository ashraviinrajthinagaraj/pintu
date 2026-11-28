// Worth a stop: on a long drive, waterfalls, viewpoints, caves and hot springs
// just off the road, and the better-known places further off that are worth a
// detour (those with a Wikipedia entry: museums, forts, temples, beaches, theme
// parks), from OpenStreetMap, with what Wikipedia says about each when it has
// an article. Asked a stretch of road at a time (see overpassAlong), as one
// question about a whole long drive is too much for the servers. Shown by how
// long a detour you'd take: 10 minutes, half an hour or an hour, there and back.

import { placeOnRoute } from './places.js';
import { pointAt } from './motion.js';
import { bearing } from './geo.js';

export const SIGHTS_FROM_KM = 60;     // a drive this long or longer
export const NEAR_M = 4000;           // just off the road, as the crow flies
export const FAR_M = 30000;           // as far as a detour of an hour goes
export const DETOURS = [10, 30, 60];  // by the road (up to 10 minutes there and back), 10 to 30, 30 to 60
export const DETOUR_FIRST = 10;
const POINTS = 120;                   // the route, thinned to this many points
const ENDS_M = 8000;                  // not right at the start, nor at the end (you're there anyway)
const NEAR_TIMED = 14;                // this many just off the road have their detours worked out
const FAR_TIMED = 14;                 // and this many further off
export const SHOWN = 8;

// Every few kilometres of the route.
export function routeLine(route) {
  const step = Math.max(500, route.length / POINTS);
  const out = [];
  let next = 0;
  for (let i = 0; i < route.coords.length; i++) {
    if (route.cum[i] >= next || i === route.coords.length - 1) {
      out.push(route.coords[i]);
      next = route.cum[i] + step;
    }
  }
  return out;
}

// One stretch: along the road itself (within NEAR_M), anything named of the
// kinds worth stopping for; in its box (out to FAR_M), only the better known,
// with a Wikidata entry, worth going further for.
export function sightsQuery([s, w, n, e], line) {
  const box = `(${s},${w},${n},${e})`;
  const near = `(around:${NEAR_M},${line.map(([lng, lat]) => `${lat.toFixed(4)},${lng.toFixed(4)}`).join(',')})`;
  return '[out:json][timeout:20];('
    + `nwr["tourism"~"^(attraction|museum|zoo|theme_park|aquarium|gallery)$"]["name"]["wikidata"]${box};`
    + `nwr["historic"~"^(castle|fort|monument|ruins|archaeological_site)$"]["name"]["wikidata"]${box};`
    + `nwr["natural"~"^(beach|cave_entrance|hot_spring)$"]["name"]["wikidata"]${box};`
    + `nwr["waterway"="waterfall"]["name"]["wikidata"]${box};`
    + `nwr["waterway"="waterfall"]["name"]${near};`
    + `nwr["tourism"="viewpoint"]["name"]${near};`
    + `nwr["natural"~"^(cave_entrance|hot_spring)$"]["name"]${near};`
    + `nwr["historic"~"^(memorial|building)$"]["name"]["wikidata"]${near};`
    + `nwr["amenity"="place_of_worship"]["name"]["wikipedia"]${near};`
    + ');out center tags 800;';
}

// What sort of sight, from its tags.
function kindOf(tags) {
  if (tags.waterway === 'waterfall') return 'waterfall';
  if (tags.natural === 'cave_entrance') return 'cave';
  if (tags.natural === 'hot_spring') return 'hotspring';
  if (tags.natural === 'beach') return 'beach';
  if (tags.tourism === 'viewpoint') return 'viewpoint';
  if (tags.tourism === 'museum' || tags.tourism === 'gallery') return 'museum';
  if (tags.historic) return 'historic';
  if (tags.amenity === 'place_of_worship' && !tags.tourism) return 'worship';
  return 'attraction';
}

const WEIGHT = { waterfall: 3, cave: 3, hotspring: 3, beach: 2, viewpoint: 2, museum: 2, historic: 2, attraction: 2, worship: 1 };

// A Wikipedia article named by the `wikipedia` tag ("ms:Air Terjun Lata Kinjang").
export function wikiOf(tag) {
  const m = /^([a-z]{2,3}(?:-[a-z]+)?):(.+)$/.exec(String(tag || '').trim());
  return m ? { lang: m[1], title: m[2].trim() } : null;
}

export function parseSights(json) {
  const out = [];
  const seen = new Set();
  for (const el of json?.elements || []) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const tags = el.tags || {};
    const name = tags['name:ms'] || tags.name || tags['name:en'];
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    // A shopping centre that calls itself an attraction isn't a sight.
    if (tags.shop) continue;
    // The same waterfall mapped as a point and as its pool: once.
    const key = `${name.toLowerCase()}|${lat.toFixed(2)}|${lng.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = kindOf(tags);
    const wiki = wikiOf(tags.wikipedia);
    out.push({ id: `${el.type}/${el.id}`, name, kind, lat, lng, wiki, known: !!(wiki || tags.wikidata) });
  }
  return out;
}

// The best of a list (sorted best first), spread along the way: the best in
// each stretch of road first, then the rest; in the order you'd reach them.
function spread(best, length, most) {
  const out = [];
  const stretch = Math.max(20000, length / Math.max(1, most));
  const taken = new Set();
  for (const p of best) {
    if (out.length >= most) break;
    const key = Math.floor(p.along / stretch);
    if (taken.has(key)) continue;
    taken.add(key);
    out.push(p);
  }
  for (const p of best) {
    if (out.length >= most) break;
    if (!out.includes(p)) out.push(p);
  }
  return out.sort((a, b) => a.along - b.along);
}

// How well known: what sort it is, and whether it has a Wikidata entry and a
// Wikipedia article. A detour is for the better known.
const fame = (p) => WEIGHT[p.kind] + (p.known ? 2 : 0) + (p.wiki ? 2 : 0);

// The ones worth working out a detour for: just off the road, any of these
// kinds, the best and nearest first; further off, only the better known, the
// best known first. Each spread along the way. Not at either end.
export function pickSights(route, sights, near = NEAR_TIMED, far = FAR_TIMED) {
  const placed = sights
    .map((p) => ({ ...p, where: placeOnRoute(route, p, 0) }))
    .filter((p) => p.where && p.where.along >= ENDS_M && p.where.along <= route.length - ENDS_M)
    .map(({ where, ...p }) => ({ ...p, along: where.along, off: where.off, fame: fame(p), score: fame(p) - where.off / 8000 }));
  const close = placed.filter((p) => p.off <= NEAR_M * 1.2).sort((a, b) => b.score - a.score);
  const away = placed.filter((p) => p.off > NEAR_M * 1.2 && p.known && p.off <= FAR_M).sort((a, b) => b.fame - a.fame || a.off - b.off);
  return [...spread(close, route.length, near), ...spread(away, route.length, far)].sort((a, b) => a.along - b.along);
}

// A detour's time when the routing server couldn't say: there and back at
// about 50 km/h, the road 1.4 times as long as the crow flies.
export const guessDetour = (off) => Math.round((2 * off * 1.4) / (50 / 3.6));
export const detourFor = (p) => p.detour ?? guessDetour(p.off);

// Those in one band of detour (by the road: up to 10 minutes there and back;
// then 10 to 30; then 30 to 60), spread along the way: by the road, the best
// and nearest; the longer detours, the best known first.
export function inBand(timed, upper, length, most = SHOWN) {
  const lower = DETOURS[DETOURS.indexOf(upper) - 1] ?? 0;
  const ok = timed.filter((p) => { const d = detourFor(p); return d <= upper * 60 && (lower === 0 || d > lower * 60); });
  const rank = lower === 0 ? (a, b) => b.score - a.score : (a, b) => (b.fame ?? 0) - (a.fame ?? 0) || detourFor(a) - detourFor(b);
  return spread(ok.sort(rank), length, most);
}

// The places asked about together for their drive times: close together along
// the route, as the routing server won't time pairs too far apart.
// Each one's way off and back on spans DETOUR_SIDE_M either side, so less than
// the 150 km the server allows; and each is asked from two points to two, and
// the server times at most 100 pairs at once (10 by 10), so five at a time.
export function detourGroups(picked, span = 150000 - 2 * DETOUR_SIDE_M, most = 5) {
  const groups = [];
  for (const p of [...picked].sort((a, b) => a.along - b.along)) {
    const g = groups.at(-1);
    if (g && g.length < most && p.along - g[0].along <= span) g.push(p);
    else groups.push([p]);
  }
  return groups;
}

// What a sight adds: there from the road and back, in seconds, from the drive
// times one way (`there`, from where you'd turn off). Null when not known.
export const detourOf = (there) => (Number.isFinite(there) ? Math.round(there * 2) : null);

// What a sight adds to the drive, the way you'd really go: from a point on the
// route before it, to it, and on to a point after it, less the drive between
// those two points. From a single point on a highway and back, the routing
// server would go on to the next exit and turn round, both ways, so a place a
// kilometre off the road could seem to need most of an hour. Far enough either
// side to take in the nearest exit; each point facing the way you're driving.
export const DETOUR_SIDE_M = 15000;
export function detourAsk(route, group, side = DETOUR_SIDE_M) {
  const at = (s) => {
    const x = Math.min(Math.max(s, 0), route.length);
    const a = pointAt(route, Math.max(0, x - 25)), b = pointAt(route, Math.min(route.length, x + 25));
    const [lng, lat] = pointAt(route, x);
    return { lng, lat, heading: Math.round(bearing(a, b)) };
  };
  const before = group.map((p) => at(p.along - side));
  const after = group.map((p) => at(p.along + side));
  return { sources: [...before, ...group], targets: [...group, ...after] };
}
// Seconds added for each of the group, from the times asked for by detourAsk; null where not known.
export function detourTimes(rows, n) {
  return Array.from({ length: n }, (_, i) => {
    const to = rows?.[i]?.[i], on = rows?.[n + i]?.[n + i], past = rows?.[i]?.[n + i];
    return [to, on, past].every(Number.isFinite) ? Math.max(0, Math.round(to + on - past)) : null;
  });
}

// Wikipedia's short summary of an article, for the place's card.
export function summaryUrl(wiki) {
  if (!wiki) return null;
  return `https://${wiki.lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wiki.title.replace(/ /g, '_'))}`;
}
export const articleUrl = (wiki) => (wiki ? `https://${wiki.lang}.wikipedia.org/wiki/${encodeURIComponent(wiki.title.replace(/ /g, '_'))}` : null);

// The first sentence or two of a summary, no longer than `most` characters.
export function shortSummary(json, most = 220) {
  const text = String(json?.extract || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const sentences = text.match(/[^.!?。]+[.!?。]+(?=\s|$)/g) || [text];
  let out = '';
  for (const sentence of sentences.slice(0, 2)) {
    const next = `${out} ${sentence.trim()}`.trim();
    if (out && next.length > most) break;
    out = next;
  }
  return out.length <= most ? out : `${out.slice(0, most).replace(/\s+\S*$/, '')}…`;
}
