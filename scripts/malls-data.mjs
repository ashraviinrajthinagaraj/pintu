// Builds data/malls.json: the outline of every shopping mall in Malaysia,
// Singapore and Brunei that OpenStreetMap knows, so a restaurant or shop found
// inside one can be called by it: "Oriental Kopi @ IOI City Mall". Search
// results don't say which building a place is in, and asking OpenStreetMap
// for each one would be far too slow.
// Run by .github/workflows/malls-data.yml each week.
//
//   node scripts/malls-data.mjs [out-file]
//
// The data is © OpenStreetMap contributors, under the Open Database License.
import { readFile, writeFile } from 'node:fs/promises';

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

// Outlines only: a mall that's just a point can't say what's inside it.
// (`out geom`, not `out geom tags`: a relation's pieces only come with its members.)
export const QUERY = '[out:json][timeout:240];'
  + 'area["ISO3166-1"~"^(MY|SG|BN)$"][admin_level=2]->.a;'
  + '(way["shop"="mall"](area.a);relation["shop"="mall"](area.a););out geom;';

// Fewer than this means something went wrong, not that they all closed.
export const AT_LEAST = 300;
// Bigger than this is a whole township tagged as a mall, not a building.
export const BIGGEST_M2 = 1.5e6;
// Smaller than this is a kiosk, or a mistake.
export const SMALLEST_M2 = 150;
// The outline kept to within about 2 m: enough to tell inside from next door.
const TOLERANCE = 0.00002;
const SCALE = 1e5;

const short = (type) => ({ node: 'n', way: 'w', relation: 'r' }[type] || 'n');
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]*$/u;

// Its name, in letters everyone here reads.
export function mallName(tags = {}) {
  const name = String(tags.name || '').trim();
  if (name && LATIN.test(name)) return name;
  for (const k of ['name:en', 'name:ms']) {
    const other = String(tags[k] || '').trim();
    if (other && LATIN.test(other)) return other;
  }
  return name;
}

// Its outline's pieces joined into rings: a relation's outer ways come in
// pieces, end to end, in any order and either way round.
export function rings(el) {
  const pts = (g) => (g || []).map((p) => [p.lon, p.lat]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (el.type === 'way') {
    const r = pts(el.geometry);
    return r.length >= 4 ? [r] : [];
  }
  // A multipolygon's outer ways; a site's outline ("perimeter") or its buildings.
  const pieces = (el.members || []).filter((m) => m.type === 'way' && ['outer', '', 'perimeter'].includes(m.role)).map((m) => pts(m.geometry)).filter((p) => p.length >= 2);
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const out = [];
  while (pieces.length) {
    let ring = pieces.shift();
    let grown = true;
    while (!same(ring[0], ring.at(-1)) && grown) {
      grown = false;
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (same(ring.at(-1), p[0])) ring = ring.concat(p.slice(1));
        else if (same(ring.at(-1), p.at(-1))) ring = ring.concat(p.slice(0, -1).reverse());
        else if (same(ring[0], p.at(-1))) ring = p.slice(0, -1).concat(ring);
        else if (same(ring[0], p[0])) ring = p.slice(1).reverse().concat(ring);
        else continue;
        pieces.splice(i, 1);
        grown = true;
        break;
      }
    }
    if (same(ring[0], ring.at(-1)) && ring.length >= 4) out.push(ring);
  }
  return out;
}

// Square metres inside a ring.
export function areaM2(ring) {
  const lat0 = (ring[0][1] * Math.PI) / 180;
  const kx = 111320 * Math.cos(lat0), ky = 110540;
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] * kx) * (ring[i][1] * ky) - (ring[i][0] * kx) * (ring[j][1] * ky);
  return Math.abs(s / 2);
}

// Fewer points, the same shape (Douglas–Peucker).
export function simplify(ring, tol = TOLERANCE) {
  if (ring.length <= 4) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = ring[a], [bx, by] = ring[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let far = -1, most = 0;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = ring[i];
      const d = len ? Math.abs(dy * px - dx * py + bx * ay - by * ax) / len : Math.hypot(px - ax, py - ay);
      if (d > most) { most = d; far = i; }
    }
    if (far > 0 && most > tol) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  const out = ring.filter((_, i) => keep[i]);
  // A closed ring whose first and last are the same point: at least a triangle.
  return out.length >= 4 ? out : ring;
}

// A ring as whole numbers: the first point in hundred-thousandths of a degree,
// then each one as the step from the one before (small numbers, a small file).
export function encodeRing(ring) {
  const out = [];
  let px = 0, py = 0;
  for (const [x, y] of ring.slice(0, -1)) {
    const ix = Math.round(x * SCALE), iy = Math.round(y * SCALE);
    out.push(ix - px, iy - py);
    px = ix; py = iy;
  }
  return out;
}

// [id, name, ring, ring...], sorted by id so a week's changes are small.
export function compact(json, updated) {
  const rows = [];
  const seen = new Set();
  for (const el of json.elements || []) {
    const name = mallName(el.tags);
    if (!name) continue;
    const id = `${short(el.type)}${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const kept = rings(el).filter((r) => { const a = areaM2(r); return a >= SMALLEST_M2 && a <= BIGGEST_M2; });
    if (!kept.length) continue;
    rows.push([id, name, ...kept.map((r) => encodeRing(simplify(r)))]);
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { source: '© OpenStreetMap contributors, ODbL', updated, malls: rows };
}

export function serialise(data) {
  const rows = data.malls.length ? `[\n${data.malls.map((r) => JSON.stringify(r)).join(',\n')}\n]` : '[]';
  return `{"source":${JSON.stringify(data.source)},"updated":${JSON.stringify(data.updated)},\n"malls":${rows}}\n`;
}

async function ask(server) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 270000);
  try {
    const res = await fetch(server, {
      method: 'POST',
      body: new URLSearchParams({ data: QUERY }),
      headers: { 'user-agent': 'Pintu malls-data (https://github.com/ashraviinrajthinagaraj/pintu)' },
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

async function main(out = new URL('../data/malls.json', import.meta.url)) {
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
  console.log(`${(json.elements || []).length} from OpenStreetMap, ${data.malls.length} kept`);
  if (data.malls.length < AT_LEAST) throw new Error(`only ${data.malls.length} malls: not saved`);
  try {
    const before = JSON.parse(await readFile(out, 'utf8'));
    if (serialise({ ...before, updated: data.updated }) === serialise(data)) {
      console.log('no change');
      return;
    }
  } catch { /* no file yet */ }
  const text = serialise(data);
  await writeFile(out, text);
  console.log(`${data.malls.length} malls, ${text.length} bytes`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv[2]).catch((err) => { console.error(err.message); process.exit(1); });
}
