// Builds data/countries/: which country every point on land is in, so Pintu
// knows at once, with or without signal, which country's rules, numbers,
// money and laws apply along a route (a speed camera in Switzerland, where
// warning of them isn't allowed; the number to call; the tolls to pay). The
// world in 10° squares: each square with land has a file with every country's
// outline in it, cut to the square; index.json lists them. A phone fetches only
// the squares it needs.
//   node scripts/countries-data.mjs
// Outlines from Natural Earth's 1:10m countries (public domain), simplified to
// about a kilometre.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { clip, simplify, tileKey, TILE } from './sides-data.mjs';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson';
const UA = 'Pintu countries-data (https://github.com/ashraviinrajthinagaraj/pintu)';

const TOLERANCE = 0.01;      // degrees, about a kilometre
const MIN_AREA = 0.0004;     // square degrees: islands smaller than about 5 km² are left out
const DIGITS = 3;

const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => {
  const [x2, y2] = ring[(i + 1) % ring.length];
  return sum + (x * y2 - x2 * y);
}, 0) / 2);
const boxOf = (ring) => ring.reduce(([w, s, e, n], [x, y]) => [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)], [180, 90, -180, -90]);
const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

// Natural Earth's code for a country: its own where it has one (France and
// Norway are -99 in ISO_A2, but not in ISO_A2_EH).
export function codeOf(p = {}) {
  return [p.ISO_A2_EH, p.ISO_A2, p.WB_A2].find((c) => /^[A-Z]{2}$/.test(c || '')) || null;
}

// Every ring of every country, outer and inner alike (a hole is a ring of the
// same country, so a point in both is in neither: Lesotho isn't South Africa).
export function outlinesFrom(geojson) {
  const all = [];
  for (const f of geojson.features || []) {
    const cc = codeOf(f.properties);
    if (!cc) continue;
    const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : [];
    for (const poly of polys) {
      for (const ring of poly) {
        if (area(ring) < MIN_AREA) continue;
        const simple = simplify(ring, TOLERANCE);
        if (simple.length >= 4) all.push({ cc, ring: simple, box: boxOf(simple) });
      }
    }
  }
  return all;
}

// Every square with land, each with every country's outlines cut to it:
// Map key -> [{ cc, rings: [[lng, lat, ...]] }].
export function tilesFrom(all) {
  const keys = new Set();
  for (const o of all) {
    const [w, s, e, n] = o.box;
    for (let x = Math.floor(w / TILE) * TILE; x < e; x += TILE) for (let y = Math.floor(s / TILE) * TILE; y < n; y += TILE) keys.add(`${x},${y}`);
  }
  const tiles = new Map();
  for (const xy of keys) {
    const [x, y] = xy.split(',').map(Number);
    const box = [x, y, x + TILE, y + TILE];
    const shapes = new Map();
    for (const o of all) {
      if (!overlaps(o.box, box)) continue;
      const cut = clip(o.ring, box);
      if (!cut) continue;
      const flat = cut.flatMap(([a, b]) => [+a.toFixed(DIGITS), +b.toFixed(DIGITS)]);
      if (!shapes.has(o.cc)) shapes.set(o.cc, { cc: o.cc, rings: [] });
      shapes.get(o.cc).rings.push(flat);
    }
    if (shapes.size) tiles.set(tileKey(x + 0.5, y + 0.5), [...shapes.values()].sort((a, b) => a.cc.localeCompare(b.cc)));
  }
  return tiles;
}

async function main() {
  const res = await fetch(NE, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Natural Earth ${res.status}`);
  const all = outlinesFrom(await res.json());
  const found = new Set(all.map((o) => o.cc));
  for (const cc of ['MY', 'SG', 'TH', 'ID', 'TR', 'RU', 'SA', 'UG', 'VE', 'FR', 'NO', 'CH', 'US', 'AU', 'BR', 'CN']) if (!found.has(cc)) throw new Error(`${cc} missing`);
  const tiles = tilesFrom(all);
  const dir = new URL('../data/countries/', import.meta.url);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  let bytes = 0, biggest = ['', 0];
  for (const [key, shapes] of tiles) {
    const text = `${JSON.stringify({ shapes })}\n`;
    bytes += text.length;
    if (text.length > biggest[1]) biggest = [key, text.length];
    await writeFile(new URL(`${key}.json`, dir), text);
  }
  await writeFile(new URL('index.json', dir), `${JSON.stringify({
    about: "Which country a point is in, in 10° squares: each square listed has a file with every country's outline in it, cut to the square. Simplified to about a kilometre from Natural Earth's 1:10m countries (public domain). Built by scripts/countries-data.mjs.",
    tile: TILE,
    countries: [...found].sort(),
    tiles: [...tiles.keys()].sort(),
  })}\n`);
  console.log(`${found.size} countries, ${tiles.size} squares, ${(bytes / 1024).toFixed(0)} KB in all, the biggest ${biggest[0]} at ${(biggest[1] / 1024).toFixed(0)} KB`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
