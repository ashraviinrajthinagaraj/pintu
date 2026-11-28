// Builds data/sights.json: the places "Berbaloi singgah" offers, all of them in
// Malaysia, Singapore and Brunei that OpenStreetMap knows: named waterfalls,
// viewpoints, caves and hot springs, and the better-known attractions,
// museums, historic places, beaches and places of worship (those with a
// Wikidata or Wikipedia entry); and for the tour guide, the towns and peaks
// with a Wikipedia article, with its title in each language there is. The plan
// then finds what's along any drive at once, with no map server to wait for
// (the public ones were too busy to answer for a long drive, even a stretch at
// a time). Run by .github/workflows/sights-data.yml each week.
//
//   node scripts/sights-data.mjs [out-file]
//
// The data is © OpenStreetMap contributors, under the Open Database License.
import { readFile, writeFile } from 'node:fs/promises';

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

export const QUERY = '[out:json][timeout:300];'
  + 'area["ISO3166-1"~"^(MY|SG|BN)$"][admin_level=2]->.a;('
  + 'nwr["waterway"="waterfall"]["name"](area.a);'
  + 'nwr["tourism"="viewpoint"]["name"](area.a);'
  + 'nwr["natural"~"^(cave_entrance|hot_spring)$"]["name"](area.a);'
  + 'nwr["tourism"~"^(attraction|museum|zoo|theme_park|aquarium|gallery)$"]["name"]["wikidata"](area.a);'
  + 'nwr["historic"~"^(castle|fort|monument|ruins|archaeological_site|memorial|building)$"]["name"]["wikidata"](area.a);'
  + 'nwr["natural"="beach"]["name"]["wikidata"](area.a);'
  + 'nwr["amenity"="place_of_worship"]["name"]["wikipedia"](area.a);'
  + 'nwr["historic"]["name"]["wikipedia"](area.a);'
  + 'nwr["place"~"^(city|town)$"]["name"]["wikipedia"](area.a);'
  + 'nwr["natural"="peak"]["name"]["wikipedia"](area.a);'
  + ');out center tags;';

// Fewer than this means something went wrong, not that they were all removed.
export const AT_LEAST = 1000;

const round = (x) => Math.round(x * 1e5) / 1e5;
const short = (type) => ({ node: 'n', way: 'w', relation: 'r' }[type] || 'n');

// What sort of place, as a letter: the same sorts as js/sights.js.
export function kindLetter(tags) {
  if (tags.place === 'city' || tags.place === 'town') return 't';
  if (tags.natural === 'peak') return 'k';
  if (tags.waterway === 'waterfall') return 'w';
  if (tags.natural === 'cave_entrance') return 'c';
  if (tags.natural === 'hot_spring') return 'h';
  if (tags.natural === 'beach') return 'b';
  if (tags.tourism === 'viewpoint') return 'v';
  if (tags.tourism === 'museum' || tags.tourism === 'gallery') return 'm';
  if (tags.historic) return 's';
  if (tags.amenity === 'place_of_worship' && !tags.tourism) return 'p';
  return 'a';
}

// The other languages' articles: { en: 'Ipoh' }, from the wikipedia:xx tags.
const LANGS = ['ms', 'en', 'zh', 'ta'];
function otherWikis(tags) {
  const main = /^([a-z]{2,3}):/.exec(String(tags.wikipedia || ''))?.[1];
  const out = {};
  for (const l of LANGS) {
    const v = tags[`wikipedia:${l}`];
    if (v && l !== main) out[l] = String(v).replace(/^[a-z]{2,3}:/, '');
  }
  return out;
}

// The server's answer as short lists: [id, lat, lng, kind, name, wikipedia,
// known], and the other languages' articles after, when there are any.
export function compact(json, updated) {
  const rows = [];
  const seen = new Set();
  for (const el of json?.elements || []) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    const name = String(tags['name:ms'] || tags.name || tags['name:en'] || '').trim();
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    // A shopping centre that calls itself an attraction isn't a sight.
    if (tags.shop && !tags.place) continue;
    const id = `${short(el.type)}${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const row = [id, round(lat), round(lng), kindLetter(tags), name, String(tags.wikipedia || ''), tags.wikipedia || tags.wikidata ? 1 : 0];
    const others = otherWikis(tags);
    if (Object.keys(others).length) row.push(others);
    rows.push(row);
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { source: '© OpenStreetMap contributors, ODbL', updated, sights: rows };
}

// One place a line, so each week's change reads clearly in the history.
export function serialise(data) {
  const rows = data.sights.length ? `[\n${data.sights.map((r) => JSON.stringify(r)).join(',\n')}\n]` : '[]';
  return `{"source":${JSON.stringify(data.source)},"updated":${JSON.stringify(data.updated)},\n"sights":${rows}}\n`;
}

async function ask(server) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 330000);
  try {
    const res = await fetch(server, {
      method: 'POST',
      body: new URLSearchParams({ data: QUERY }),
      headers: { 'user-agent': 'Pintu sights-data (https://github.com/ashraviinrajthinagaraj/pintu)' },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`${res.status}`);
    const json = await res.json();
    if (json.remark && /error|timed out/i.test(json.remark)) throw new Error(json.remark);
    return json;
  } finally {
    clearTimeout(timer);
  }
}

async function main(out = new URL('../data/sights.json', import.meta.url)) {
  // The public servers are often full: each tried in turn, three rounds, a few
  // minutes apart.
  let json = null;
  for (let round = 1; round <= 3 && !json; round++) {
    if (round > 1) {
      console.log('waiting 3 minutes before trying again');
      await new Promise((r) => setTimeout(r, 180000));
    }
    for (const server of SERVERS) {
      const started = Date.now();
      try {
        json = await ask(server);
        console.log(`${new URL(server).host}: answered in ${Math.round((Date.now() - started) / 1000)} s`);
        break;
      } catch (err) {
        console.log(`${new URL(server).host}: ${err.message}`);
      }
    }
  }
  if (!json) throw new Error('no server answered');
  const data = compact(json, new Date().toISOString().slice(0, 10));
  if (data.sights.length < AT_LEAST) throw new Error(`only ${data.sights.length} places: not saved`);
  try {
    const before = JSON.parse(await readFile(out, 'utf8'));
    if (serialise({ ...before, updated: data.updated }) === serialise(data)) {
      console.log('no change');
      return;
    }
  } catch { /* no file yet */ }
  const text = serialise(data);
  await writeFile(out, text);
  const kinds = {};
  for (const r of data.sights) kinds[r[3]] = (kinds[r[3]] || 0) + 1;
  console.log(`${data.sights.length} places ${JSON.stringify(kinds)}, ${text.length} bytes`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv[2]).catch((err) => { console.error(err.message); process.exit(1); });
}
