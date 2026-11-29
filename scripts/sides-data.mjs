// Builds data/sides/: where traffic keeps to the left, so Pintu knows where a
// route goes over to driving on the right (Laos, Cambodia, Myanmar, and most of
// the world) and back. The world in 10° squares: each square with any land
// keeping left has a file with every country's outline in it, cut to the square
// and marked by side (so Vientiane, a kilometre across the Mekong from Thailand,
// is on its own side); index.json lists those squares, and anywhere else keeps
// right. A phone fetches only the squares its route goes through.
//   node scripts/sides-data.mjs
// Outlines from Natural Earth's 1:10m countries (public domain). Which countries
// keep left: Wikipedia's "Left- and right-hand traffic" (CC BY-SA), checked by
// hand; the list is below.
import { mkdir, rm, writeFile } from 'node:fs/promises';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson';
const UA = 'Pintu sides-data (https://github.com/ashraviinrajthinagaraj/pintu)';

// Where traffic keeps to the left (ISO 3166 codes).
export const LEFT = [
  // Europe
  'GB', 'IE', 'MT', 'CY', 'IM', 'JE', 'GG',
  // Asia
  'MY', 'SG', 'BN', 'TH', 'ID', 'TL', 'JP', 'HK', 'MO', 'IN', 'PK', 'BD', 'LK', 'NP', 'BT', 'MV',
  // Oceania
  'AU', 'NZ', 'PG', 'FJ', 'SB', 'TO', 'WS', 'KI', 'NR', 'TV', 'CK', 'NU', 'NF',
  // Africa
  'ZA', 'BW', 'NA', 'LS', 'SZ', 'ZW', 'ZM', 'MW', 'MZ', 'TZ', 'KE', 'UG', 'MU', 'SC', 'SH',
  // The Americas
  'GY', 'SR', 'JM', 'BS', 'BB', 'TT', 'AG', 'DM', 'GD', 'KN', 'LC', 'VC', 'AI', 'BM', 'VG', 'KY', 'MS', 'TC', 'VI', 'FK',
];

const TOLERANCE = 0.003;     // degrees, about 300 m
export const TILE = 10;      // degrees
const MIN_AREA = 0.0004;     // square degrees: islands smaller than about 5 km² are left out

// Douglas–Peucker, keeping a ring closed: a closed ring is done in two halves,
// split at the point furthest from where it starts.
export function simplify(ring, tol = TOLERANCE) {
  if (ring.length <= 4) return ring;
  const [x0, y0] = ring[0], [xn, yn] = ring[ring.length - 1];
  if (x0 === xn && y0 === yn) {
    let m = 1;
    ring.forEach(([x, y], i) => { if (Math.hypot(x - x0, y - y0) > Math.hypot(ring[m][0] - x0, ring[m][1] - y0)) m = i; });
    return [...line(ring.slice(0, m + 1), tol).slice(0, -1), ...line(ring.slice(m), tol)];
  }
  return line(ring, tol);
}

function line(ring, tol) {
  if (ring.length <= 2) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [x1, y1] = ring[a], [x2, y2] = ring[b];
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1e-12;
    let far = -1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * ring[i][0] - dx * ring[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > far) { far = d; at = i; }
    }
    if (far > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return ring.filter((_, i) => keep[i]);
}

const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => {
  const [x2, y2] = ring[(i + 1) % ring.length];
  return sum + (x * y2 - x2 * y);
}, 0) / 2);

const boxOf = (ring) => ring.reduce(([w, s, e, n], [x, y]) => [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)], [180, 90, -180, -90]);
const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
export const tileKey = (lng, lat) => `${Math.floor((lng + 180) / TILE)}_${Math.floor((lat + 90) / TILE)}`;

// A ring cut to a box (Sutherland–Hodgman): what's inside, still a closed ring,
// or null if nothing is.
export function clip(ring, [w, s, e, n]) {
  let pts = ring;
  const edges = [
    [(p) => p[0] >= w, (a, b) => [w, a[1] + ((b[1] - a[1]) * (w - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= e, (a, b) => [e, a[1] + ((b[1] - a[1]) * (e - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= s, (a, b) => [a[0] + ((b[0] - a[0]) * (s - a[1])) / (b[1] - a[1]), s]],
    [(p) => p[1] <= n, (a, b) => [a[0] + ((b[0] - a[0]) * (n - a[1])) / (b[1] - a[1]), n]],
  ];
  for (const [inside, cross] of edges) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i];
      if (inside(b)) {
        if (!inside(a)) out.push(cross(a, b));
        out.push(b);
      } else if (inside(a)) out.push(cross(a, b));
    }
    pts = out;
    if (!pts.length) return null;
  }
  if (pts.length < 3 || area(pts) < 1e-6) return null;
  const [x0, y0] = pts[0], [xn, yn] = pts.at(-1);
  return x0 === xn && y0 === yn ? pts : [...pts, pts[0]];
}

// Every country's outlines from Natural Earth's GeoJSON, simplified, with the side
// it keeps to: [{ cc, side, ring, box }].
export function outlinesFrom(geojson, left = LEFT) {
  const want = new Set(left);
  const all = [];
  for (const f of geojson.features || []) {
    const p = f.properties || {};
    const cc = [p.ISO_A2_EH, p.ISO_A2, p.WB_A2].find((c) => /^[A-Z]{2}$/.test(c || ''));
    if (!cc) continue;
    const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : [];
    for (const poly of polys) {
      for (const ring of poly) {
        if (area(ring) < MIN_AREA) continue;
        const simple = simplify(ring);
        if (simple.length >= 4) all.push({ cc, side: want.has(cc) ? 'left' : 'right', ring: simple, box: boxOf(simple) });
      }
    }
  }
  return all;
}

// The squares with land keeping left, each with every country's outlines cut to
// it: Map key -> [{ cc, side, rings: [[lng, lat, ...]] }].
export function tilesFrom(all) {
  const keys = new Set();
  for (const o of all) {
    if (o.side !== 'left') continue;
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
      const flat = cut.flatMap(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]);
      const key = `${o.cc}:${o.side}`;
      if (!shapes.has(key)) shapes.set(key, { cc: o.cc, side: o.side, rings: [] });
      shapes.get(key).rings.push(flat);
    }
    const list = [...shapes.values()];
    if (list.some((sh) => sh.side === 'left')) tiles.set(tileKey(x + 0.5, y + 0.5), list.sort((a, b) => a.cc.localeCompare(b.cc)));
  }
  return tiles;
}

async function main() {
  const res = await fetch(NE, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Natural Earth ${res.status}`);
  const all = outlinesFrom(await res.json());
  const found = new Set(all.map((o) => o.cc));
  // Malaysia and its neighbours must be there, or something's wrong with the source.
  for (const cc of ['MY', 'SG', 'TH', 'ID', 'IN', 'JP', 'AU', 'GB', 'LA', 'KH', 'MM']) if (!found.has(cc)) throw new Error(`${cc} missing`);
  const tiles = tilesFrom(all);
  const dir = new URL('../data/sides/', import.meta.url);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  let bytes = 0, biggest = ['', 0];
  for (const [key, outlines] of tiles) {
    const text = `${JSON.stringify({ outlines })}\n`;
    bytes += text.length;
    if (text.length > biggest[1]) biggest = [key, text.length];
    await writeFile(new URL(`${key}.json`, dir), text);
  }
  await writeFile(new URL('index.json', dir), `${JSON.stringify({
    about: "Where traffic keeps to the left, in 10° squares: each square listed has a file with every country's outline in it, cut to the square and marked by side; anywhere else keeps to the right. Simplified to about 300 m from Natural Earth's 1:10m countries (public domain). Built by scripts/sides-data.mjs.",
    left: LEFT,
    tile: TILE,
    tiles: [...tiles.keys()].sort(),
  })}\n`);
  // The single file of before, no longer used.
  await rm(new URL('../data/sides.json', import.meta.url), { force: true });
  const missing = LEFT.filter((cc) => !all.some((o) => o.cc === cc));
  console.log(`${tiles.size} squares, ${(bytes / 1024).toFixed(0)} KB in all, the biggest ${biggest[0]} at ${(biggest[1] / 1024).toFixed(0)} KB; not found: ${missing.join(' ') || 'none'}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
