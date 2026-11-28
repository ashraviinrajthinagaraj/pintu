// The places "Berbaloi singgah" offers, kept with the app in data/sights.json
// (from OpenStreetMap, refreshed each week by scripts/sights-data.mjs), so
// what's along a drive is found at once, however long the drive, with no map
// server to wait for.

import { wikiOf } from './sights.js';

const URL_ = './data/sights.json';
const KINDS = { w: 'waterfall', v: 'viewpoint', c: 'cave', h: 'hotspring', b: 'beach', m: 'museum', s: 'historic', a: 'attraction', p: 'worship', t: 'town', k: 'peak' };
const LONG = { n: 'node', w: 'way', r: 'relation' };

// As js/sights.js reads them from OpenStreetMap: { id, name, kind, lat, lng, wiki, known },
// and every language's article for the tour guide: wikis { ms: 'Ipoh', en: 'Ipoh' }.
export function expandSights(json) {
  if (!Array.isArray(json?.sights)) throw new Error('not sights data');
  return json.sights.map(([id, lat, lng, kind, name, wikipedia, known, others]) => {
    const wiki = wikiOf(wikipedia);
    return {
      id: `${LONG[id[0]] || 'node'}/${id.slice(1)}`, name, kind: KINDS[kind] || 'attraction', lat, lng, wiki, known: !!known,
      wikis: { ...(others || {}), ...(wiki ? { [wiki.lang]: wiki.title } : {}) },
    };
  });
}

// Worth a stop leaves out the towns and peaks, kept for the tour guide.
export const stopsOnly = (list) => list.filter((p) => p.kind !== 'town' && p.kind !== 'peak');

// The tour guide's, as js/tour.js reads them: those with an article.
export const tourPlaces = (list) => list.filter((p) => Object.keys(p.wikis).length).map((p) => ({
  id: p.id, name: p.name, kind: p.kind === 'town' ? 'town' : 'sight', lng: p.lng, lat: p.lat, wikis: p.wikis,
}));

let loading = null;
export function loadSightsData({ fetchImpl = (...a) => fetch(...a) } = {}) {
  loading ||= fetchImpl(URL_)
    .then((res) => {
      if (!res.ok) throw new Error(`sights data ${res.status}`);
      return res.json();
    })
    .then(expandSights)
    .catch((err) => { loading = null; throw err; });
  return loading;
}
export const forgetSightsData = () => { loading = null; };

// Those within `marginM` of the route, more or less: the squares of a coarse
// grid the route passes near. What's kept is measured properly after.
const CELL = 0.05;   // about 5.5 km
export function sightsNear(route, sights, marginM) {
  const cells = new Set();
  const m = marginM / 111320;
  const { coords, cum } = route;
  let next = 0;
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] < next && i !== coords.length - 1) continue;
    next = cum[i] + 2000;
    const [lng, lat] = coords[i];
    const mx = m / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    for (let x = Math.floor((lng - mx) / CELL); x <= Math.floor((lng + mx) / CELL); x++) {
      for (let y = Math.floor((lat - m) / CELL); y <= Math.floor((lat + m) / CELL); y++) cells.add(`${x},${y}`);
    }
  }
  return sights.filter((p) => cells.has(`${Math.floor(p.lng / CELL)},${Math.floor(p.lat / CELL)}`));
}
