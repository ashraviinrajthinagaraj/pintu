// Builds data/sides.json: the countries where traffic keeps to the left, as
// simplified outlines, so Pintu knows where a route goes over to driving on the
// right (Laos, Cambodia, Myanmar, and most of the world) and back.
//   node scripts/sides-data.mjs
// Outlines from Natural Earth's 1:50m countries (public domain). Which countries
// keep left: Wikipedia's "Left- and right-hand traffic" (CC BY-SA), checked by
// hand; the list is below.
import { writeFile } from 'node:fs/promises';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';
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

const TOLERANCE = 0.01;      // degrees, about a kilometre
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

// The countries kept, from Natural Earth's GeoJSON: [{ cc, rings: [[lng, lat, lng, lat, ...]] }].
export function shapesFrom(geojson, left = LEFT) {
  const want = new Set(left);
  const out = [];
  for (const f of geojson.features || []) {
    const p = f.properties || {};
    const cc = [p.ISO_A2_EH, p.ISO_A2, p.WB_A2].find((c) => /^[A-Z]{2}$/.test(c || ''));
    if (!cc || !want.has(cc)) continue;
    const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : [];
    const rings = [];
    for (const poly of polys) {
      for (const ring of poly) {
        if (area(ring) < MIN_AREA) continue;
        const s = simplify(ring);
        if (s.length >= 4) rings.push(s.flatMap(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]));
      }
    }
    if (rings.length) {
      const had = out.find((x) => x.cc === cc);
      if (had) had.rings.push(...rings);
      else out.push({ cc, rings });
    }
  }
  return out.sort((a, b) => a.cc.localeCompare(b.cc));
}

async function main() {
  const res = await fetch(NE, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Natural Earth ${res.status}`);
  const shapes = shapesFrom(await res.json());
  const found = new Set(shapes.map((s) => s.cc));
  // Malaysia and its neighbours must be there, or something's wrong with the source.
  for (const cc of ['MY', 'SG', 'TH', 'ID', 'IN', 'JP', 'AU', 'GB']) if (!found.has(cc)) throw new Error(`${cc} missing`);
  const missing = LEFT.filter((cc) => !found.has(cc));
  const json = {
    about: "Countries where traffic keeps to the left, simplified to about a kilometre from Natural Earth's 1:50m countries (public domain). Everywhere else keeps to the right. Built by scripts/sides-data.mjs.",
    left: LEFT,
    shapes,
  };
  await writeFile(new URL('../data/sides.json', import.meta.url), `${JSON.stringify(json)}\n`);
  console.log(`${shapes.length} countries, ${shapes.reduce((n, s) => n + s.rings.length, 0)} outlines; too small for Natural Earth at 1:50m: ${missing.join(' ') || 'none'}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
