// Worth a stop: on a long drive, waterfalls, viewpoints, caves, hot springs
// and places with a Wikipedia article a few minutes off the road, from
// OpenStreetMap, with what Wikipedia says about each when it has an article.

import { placeOnRoute } from './places.js';

export const SIGHTS_FROM_KM = 60;     // a drive this long or longer
export const SIGHT_RADIUS = 4000;     // this far off the road, as the crow flies
const POINTS = 120;                   // the route, thinned to this many points for the question
const ENDS_M = 8000;                  // not right at the start, nor at the end (you're there anyway)
export const SHOWN = 6;

// Every few kilometres of the route, for Overpass's "around" a line.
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

export function sightsQuery(route) {
  const line = routeLine(route).map(([lng, lat]) => `${lat.toFixed(4)},${lng.toFixed(4)}`).join(',');
  const near = `(around:${SIGHT_RADIUS},${line})`;
  return `[out:json][timeout:25];(`
    + `nwr["waterway"="waterfall"]["name"]${near};`
    + `nwr["tourism"="viewpoint"]["name"]${near};`
    + `nwr["natural"~"^(cave_entrance|hot_spring)$"]["name"]${near};`
    + `nwr["tourism"~"^(attraction|museum|zoo|theme_park|aquarium|gallery)$"]["name"]["wikidata"]${near};`
    + `nwr["historic"~"^(castle|fort|monument|ruins|archaeological_site|memorial|building)$"]["name"]["wikidata"]${near};`
    + `);out center tags 300;`;
}

// What sort of sight, from its tags.
function kindOf(tags) {
  if (tags.waterway === 'waterfall') return 'waterfall';
  if (tags.natural === 'cave_entrance') return 'cave';
  if (tags.natural === 'hot_spring') return 'hotspring';
  if (tags.tourism === 'viewpoint') return 'viewpoint';
  if (tags.tourism === 'museum' || tags.tourism === 'gallery') return 'museum';
  if (tags.historic) return 'historic';
  return 'attraction';
}

const WEIGHT = { waterfall: 3, cave: 3, hotspring: 3, viewpoint: 2, museum: 2, historic: 2, attraction: 2 };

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

// The ones to show: off the road no more than SIGHT_RADIUS, not at either end,
// the better known and the more worth it first, spread along the way (one
// every 30 km or so first), in the order you'd reach them.
export function pickSights(route, sights, max = SHOWN) {
  const placed = sights
    .map((p) => ({ ...p, where: placeOnRoute(route, p, 0) }))
    .filter((p) => p.where && p.where.off <= SIGHT_RADIUS * 1.2 && p.where.along >= ENDS_M && p.where.along <= route.length - ENDS_M)
    .map((p) => ({ ...p, along: p.where.along, off: p.where.off, score: WEIGHT[p.kind] + (p.known ? 2 : 0) - p.where.off / 4000 }))
    .sort((a, b) => b.score - a.score);
  const out = [];
  const stretch = Math.max(30000, route.length / (max * 1.5));
  // First the best in each stretch, then the rest by how worth it they are.
  const taken = new Set();
  for (const p of placed) {
    if (out.length >= max) break;
    const key = Math.floor(p.along / stretch);
    if (taken.has(key)) continue;
    taken.add(key);
    out.push(p);
  }
  for (const p of placed) {
    if (out.length >= max) break;
    if (!out.includes(p)) out.push(p);
  }
  return out.sort((a, b) => a.along - b.along);
}

// What a sight adds: there from the road and back, in seconds, from the drive
// times one way (`there`, from where you'd turn off). Null when not known.
export const detourOf = (there) => (Number.isFinite(there) ? Math.round(there * 2) : null);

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
