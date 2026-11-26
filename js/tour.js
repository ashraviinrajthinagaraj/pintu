// Tour guide: on a longer drive, a word now and then about the towns and places
// you pass, from what Wikipedia says about each (in the language Pintu speaks,
// when it has an article in it), and only when nothing else needs saying.
// Wikipedia's text is CC BY-SA: it's credited as it's said.

import { routeLine, wikiOf } from './sights.js';
import { placeOnRoute } from './places.js';

export const TOUR_FROM_M = 30000;         // a drive this long or longer
export const TOUR_EVERY_MS = 8 * 60000;   // no more often than this
const SPACED_M = 8000;                    // places told about, this far apart at least
const ENDS_M = 4000;                      // not right where you start or finish

export function tourQuery(route) {
  const line = routeLine(route).map(([lng, lat]) => `${lat.toFixed(4)},${lng.toFixed(4)}`).join(',');
  const near = (m) => `(around:${m},${line})`;
  return `[out:json][timeout:25];(`
    + `nwr["place"~"^(city|town)$"]["wikipedia"]${near(3000)};`
    + `nwr["tourism"~"^(attraction|museum|viewpoint|theme_park|zoo)$"]["wikipedia"]${near(1500)};`
    + `nwr["natural"~"^(peak|cave_entrance)$"]["wikipedia"]${near(4000)};`
    + `nwr["waterway"="waterfall"]["wikipedia"]${near(3000)};`
    + `nwr["historic"]["wikipedia"]${near(1000)};`
    + `);out center tags 300;`;
}

// [{ id, name, kind, lng, lat, wikis: { ms: 'Ipoh', en: 'Ipoh' } }]
export function parseTour(json) {
  const out = [];
  for (const el of json?.elements || []) {
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    const tags = el.tags || {};
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const wikis = {};
    const main = wikiOf(tags.wikipedia);
    if (main) wikis[main.lang] = main.title;
    for (const [k, v] of Object.entries(tags)) {
      const m = /^wikipedia:([a-z]{2,3})$/.exec(k);
      if (m && v) wikis[m[1]] = String(v).replace(/^[a-z]{2,3}:/, '');
    }
    if (!Object.keys(wikis).length) continue;
    out.push({ id: `${el.type}/${el.id}`, name: tags[`name:ms`] || tags.name || tags['name:en'] || '', kind: tags.place ? 'town' : 'sight', lng, lat, wikis });
  }
  return out.filter((p) => p.name);
}

// The article in the language spoken, or null (an English article read out in
// Malay would be odd; Chinese and Tamil take their own, or none).
export function wikiFor(place, lang) {
  const title = place.wikis?.[lang];
  return title ? { lang, title } : null;
}

// Where each is along the route, in order, spaced out, towns and sights alike.
export function tourStops(route, places, lang) {
  const placed = places
    .filter((p) => wikiFor(p, lang))
    .map((p) => ({ ...p, where: placeOnRoute(route, p, 0) }))
    .filter((p) => p.where && p.where.off <= (p.kind === 'town' ? 3500 : 2500) && p.where.along >= ENDS_M && p.where.along <= route.length - ENDS_M)
    .map((p) => ({ id: p.id, name: p.name, kind: p.kind, wiki: wikiFor(p, lang), along: p.where.along, side: p.where.side }))
    .sort((a, b) => a.along - b.along);
  const out = [];
  for (const p of placed) {
    if (out.length && p.along - out[out.length - 1].along < SPACED_M) continue;
    out.push(p);
  }
  return out;
}

// The next one to tell about: coming up within 1.5 km, or just passed.
export function tourNext(stops, s, told) {
  return (stops || []).find((p) => !told.has(p.id) && p.along - s <= 1500 && p.along - s >= -400) || null;
}

// One sentence from a summary, short enough to say.
export function oneSentence(json, most = 170) {
  const text = String(json?.extract || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const first = (text.match(/^[^.!?。]+[.!?。]/) || [text])[0].trim();
  return first.length <= most ? first : `${first.slice(0, most).replace(/\s+\S*$/, '')}…`;
}
