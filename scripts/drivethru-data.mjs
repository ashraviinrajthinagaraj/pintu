// Builds data/drivethru.json: every drive-thru in Malaysia, Singapore and
// Brunei that OpenStreetMap knows. The map's own tiles don't say which places
// have one, and the public OpenStreetMap servers are often too busy to answer
// while you wait, so the app keeps this copy and finds the nearest at once.
// Run by .github/workflows/drivethru-data.yml each week.
//
//   node scripts/drivethru-data.mjs [out-file]
//
// The data is © OpenStreetMap contributors, under the Open Database License.
import { readFile, writeFile } from 'node:fs/promises';

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

export const QUERY = '[out:json][timeout:180];'
  + 'area["ISO3166-1"~"^(MY|SG|BN)$"][admin_level=2]->.a;'
  + 'nwr["drive_through"="yes"](area.a);out center tags;';

// Fewer than this means something went wrong, not that they all closed.
export const AT_LEAST = 100;

const round = (x) => Math.round(x * 1e5) / 1e5;
const short = (type) => ({ node: 'n', way: 'w', relation: 'r' }[type] || 'n');

// [id, lat, lng, name, kind, hours?], sorted by id so a week's changes are small.
export function compact(json, updated) {
  const rows = [];
  const seen = new Set();
  for (const el of json.elements || []) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const id = `${short(el.type)}${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const name = String(tags.name || tags.brand || tags['name:en'] || '').trim();
    const kind = String(tags.amenity || tags.shop || '').trim();
    const row = [id, round(lat), round(lng), name, kind];
    if (tags.opening_hours) row.push(String(tags.opening_hours));
    rows.push(row);
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { source: '© OpenStreetMap contributors, ODbL', updated, places: rows };
}

export function serialise(data) {
  const rows = data.places.length ? `[\n${data.places.map((r) => JSON.stringify(r)).join(',\n')}\n]` : '[]';
  return `{"source":${JSON.stringify(data.source)},"updated":${JSON.stringify(data.updated)},\n"places":${rows}}\n`;
}

async function ask(server) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 210000);
  try {
    const res = await fetch(server, {
      method: 'POST',
      body: new URLSearchParams({ data: QUERY }),
      headers: { 'user-agent': 'Pintu drivethru-data (https://github.com/ashraviinrajthinagaraj/pintu)' },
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

async function main(out = new URL('../data/drivethru.json', import.meta.url)) {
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
  if (data.places.length < AT_LEAST) throw new Error(`only ${data.places.length} drive-thrus: not saved`);
  try {
    const before = JSON.parse(await readFile(out, 'utf8'));
    if (serialise({ ...before, updated: data.updated }) === serialise(data)) {
      console.log('no change');
      return;
    }
  } catch { /* no file yet */ }
  const text = serialise(data);
  await writeFile(out, text);
  console.log(`${data.places.length} drive-thrus, ${text.length} bytes`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv[2]).catch((err) => { console.error(err.message); process.exit(1); });
}
