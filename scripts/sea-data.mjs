// Builds data/sea/: what Pintu needs to find a way across the sea anywhere in
// the world, where no road goes. Run each month by .github/workflows/sea-data.yml.
//
//   node scripts/sea-data.mjs [out-dir]
//
// - Land: which island or continent a place is on, from Natural Earth's land
//   and minor islands (public domain), joined where a long road bridge or
//   tunnel joins them (OpenStreetMap). Cut into 10° squares, so the app loads
//   only the one it needs (`land/<x>_<y>.json`).
// - Ferries: every ferry on OpenStreetMap between two different pieces of land,
//   with the hand-checked ones in Southeast Asia (`checked.json`) added and
//   preferred (`ferries.json`).
// - Airports: the airports with scheduled flights, from OurAirports (public
//   domain), on the land they're on (`airports.json`).
//
// The ferries, bridges and terminals are © OpenStreetMap contributors, under
// the Open Database License.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const LAND_FILES = ['ne_10m_land.geojson', 'ne_10m_minor_islands.geojson'];
const AIRPORTS_CSV = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const UA = 'Pintu sea-data (https://github.com/ashraviinrajthinagaraj/pintu)';

export const TILE = 10;              // degrees a square of land
const SIMPLIFY = 0.004;              // about 400 m: plenty to tell islands apart
const ON_LAND = 0.02;                // a terminal this near the coast is on it (about 2 km)
const BRIDGE_END = 0.01;             // a bridge's end this near a coast is on it
const CHECKED_NEAR = 0.03;           // a checked landing this near a coast (about 3 km) is on it
const MIN_KM = 0.8;                  // a ferry shorter than this joins nothing new
const VIA_TOLERANCE = 0.02;          // the crossing's line, to draw: within 2 km
const MAX_VIA = 16;

// Fewer than this means something went wrong, not that the world changed.
export const AT_LEAST = { polygons: 3000, ferries: 800, terminals: 800, airports: 1500 };

/* ---------- Geometry ---------- */

const R = 6371;
export function km([x1, y1], [x2, y2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((y2 - y1) * r) / 2) ** 2 + Math.cos(y1 * r) * Math.cos(y2 * r) * Math.sin(((x2 - x1) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
export const lineKm = (pts) => pts.reduce((s, p, i) => (i ? s + km(pts[i - 1], p) : 0), 0);

// Douglas–Peucker, without recursion: Eurasia has a lot of coast.
export function simplify(pts, tol) {
  if (pts.length <= 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    let far = -1, farD = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
      t = Math.max(0, Math.min(1, t));
      const d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      if (d > farD) { farD = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// A ring cut to a rectangle (Sutherland–Hodgman). Where it leaves and comes
// back, the cut runs along the edge: harmless for telling inside from out.
export function clip(ring, [x0, y0, x1, y1]) {
  let out = ring;
  const edges = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]],
  ];
  for (const [inside, cut] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const p = input[i], q = input[(i + 1) % input.length];
      if (inside(p)) {
        out.push(p);
        if (!inside(q)) out.push(cut(p, q));
      } else if (inside(q)) out.push(cut(p, q));
    }
    if (out.length < 3) return [];
  }
  return out;
}

export function inRing([x, y], ring) {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on;
  }
  return on;
}

// The distance from a point to a segment, in degrees with longitude shrunk to
// its latitude: near enough for "within two kilometres of the coast".
function segDist([px, py], [ax, ay], [bx, by]) {
  const c = Math.cos((py * Math.PI) / 180);
  const dx = (bx - ax) * c, dy = by - ay, qx = (px - ax) * c, qy = py - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, (qx * dx + qy * dy) / len)) : 0;
  return Math.hypot(qx - t * dx, qy - t * dy);
}

/* ---------- Land ---------- */

// Every polygon's outer ring, simplified: [{ ring, bbox }].
export function landPolygons(collections) {
  const out = [];
  for (const fc of collections) {
    for (const f of fc.features || []) {
      const g = f.geometry;
      const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
      for (const p of polys) {
        let ring = (p[0] || []).map(([x, y]) => [x, y]);
        if (ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]) ring.pop();
        if (ring.length < 3) continue;
        const small = simplify(ring, SIMPLIFY);
        if (small.length >= 3) ring = small;
        let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
        for (const [x, y] of ring) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
        out.push({ ring, bbox: [bx0, by0, bx1, by1] });
      }
    }
  }
  return out;
}

// Which polygon a point is on, fast: polygons by 1° square, each one's edges by
// band of latitude, and every edge by 0.1° square for "near the coast".
export class Land {
  constructor(polys) {
    this.polys = polys;
    this.cells = new Map();
    this.near = new Map();
    polys.forEach((p, i) => {
      const [x0, y0, x1, y1] = p.bbox;
      for (let x = Math.floor(x0); x <= Math.floor(x1); x++) {
        for (let y = Math.floor(y0); y <= Math.floor(y1); y++) {
          const k = `${x},${y}`;
          if (!this.cells.has(k)) this.cells.set(k, []);
          this.cells.get(k).push(i);
        }
      }
      p.area = (x1 - x0) * (y1 - y0);
      p.bands = new Map();
      const n = p.ring.length;
      for (let e = 0; e < n; e++) {
        const a = p.ring[e], b = p.ring[(e + 1) % n];
        for (let band = Math.floor(Math.min(a[1], b[1]) * 4); band <= Math.floor(Math.max(a[1], b[1]) * 4); band++) {
          if (!p.bands.has(band)) p.bands.set(band, []);
          p.bands.get(band).push(e);
        }
        for (let cx = Math.floor(Math.min(a[0], b[0]) * 10); cx <= Math.floor(Math.max(a[0], b[0]) * 10); cx++) {
          for (let cy = Math.floor(Math.min(a[1], b[1]) * 10); cy <= Math.floor(Math.max(a[1], b[1]) * 10); cy++) {
            const k = `${cx},${cy}`;
            if (!this.near.has(k)) this.near.set(k, []);
            this.near.get(k).push(i, e);
          }
        }
      }
    });
    for (const list of this.cells.values()) list.sort((a, b) => polys[a].area - polys[b].area);
  }

  inside([x, y], i) {
    const p = this.polys[i];
    const [x0, y0, x1, y1] = p.bbox;
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    let on = false;
    const n = p.ring.length;
    for (const e of p.bands.get(Math.floor(y * 4)) || []) {
      const [xi, yi] = p.ring[e], [xj, yj] = p.ring[(e + 1) % n];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on;
    }
    return on;
  }

  // The polygon a point is on, or the nearest within `within` degrees; -1 at sea.
  at(pt, within = ON_LAND) {
    for (const i of this.cells.get(`${Math.floor(pt[0])},${Math.floor(pt[1])}`) || []) if (this.inside(pt, i)) return i;
    if (!within) return -1;
    let best = -1, bestD = within;
    const r = Math.ceil(within * 10);
    const cx = Math.floor(pt[0] * 10), cy = Math.floor(pt[1] * 10);
    for (let x = cx - r; x <= cx + r; x++) {
      for (let y = cy - r; y <= cy + r; y++) {
        const list = this.near.get(`${x},${y}`);
        if (!list) continue;
        for (let k = 0; k < list.length; k += 2) {
          const p = this.polys[list[k]], e = list[k + 1];
          const d = segDist(pt, p.ring[e], p.ring[(e + 1) % p.ring.length]);
          if (d < bestD) { bestD = d; best = list[k]; }
        }
      }
    }
    return best;
  }
}

export class Union {
  constructor(n) { this.up = Int32Array.from({ length: n }, (_, i) => i); }
  find(i) { while (this.up[i] !== i) { this.up[i] = this.up[this.up[i]]; i = this.up[i]; } return i; }
  join(a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.up[Math.max(a, b)] = Math.min(a, b); }
}

// Pieces of land joined by a bridge or tunnel are one: a land number for each
// polygon, counted from 0 in the order they first come.
export function landIds(land, links) {
  const u = new Union(land.polys.length);
  let joined = 0;
  for (const [a, b] of links) {
    const i = land.at(a, BRIDGE_END), j = land.at(b, BRIDGE_END);
    if (i >= 0 && j >= 0 && u.find(i) !== u.find(j)) { u.join(i, j); joined++; }
  }
  const number = new Map();
  const ids = land.polys.map((_, i) => {
    const root = u.find(i);
    if (!number.has(root)) number.set(root, number.size);
    return number.get(root);
  });
  return { ids, joined };
}

// The land cut into squares for the app: { "x_y": [[land, [x, y, x, y, ...] in thousandths], ...] }.
export function landTiles(land, ids) {
  const tiles = new Map();
  land.polys.forEach((p, i) => {
    const [x0, y0, x1, y1] = p.bbox;
    for (let tx = Math.floor((x0 + 180) / TILE); tx <= Math.floor((x1 + 180) / TILE); tx++) {
      for (let ty = Math.floor((y0 + 90) / TILE); ty <= Math.floor((y1 + 90) / TILE); ty++) {
        const box = [tx * TILE - 180, ty * TILE - 90, (tx + 1) * TILE - 180, (ty + 1) * TILE - 90];
        const whole = x0 >= box[0] && x1 <= box[2] && y0 >= box[1] && y1 <= box[3];
        const piece = whole ? p.ring : clip(p.ring, box);
        if (piece.length < 3) continue;
        const flat = [];
        let px = null, py = null;
        for (const [x, y] of piece) {
          const qx = Math.round(x * 1000), qy = Math.round(y * 1000);
          if (qx === px && qy === py) continue;
          flat.push(qx, qy);
          px = qx; py = qy;
        }
        if (flat.length < 6) continue;
        const k = `${tx}_${ty}`;
        if (!tiles.has(k)) tiles.set(k, []);
        tiles.get(k).push([ids[i], flat]);
      }
    }
  });
  return tiles;
}

/* ---------- Ferries ---------- */

// "1:30", "01:30", "90", "PT1H30M", "1:30:00" → minutes, or null.
export function minutesOf(v) {
  if (v == null) return null;
  const s = String(v).trim();
  let m = /^(\d{1,3}):(\d{2})(?::\d{2})?$/.exec(s);
  if (m) return +m[1] * 60 + +m[2];
  m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/i.exec(s);
  if (m && (m[1] || m[2])) return (+m[1] || 0) * 60 + (+m[2] || 0);
  m = /^(\d{1,4})$/.exec(s);
  return m ? +m[1] : null;
}

// Whether a car can come: 1 yes, 0 no, null not said.
export function carsOf(tags) {
  const v = [tags.motorcar, tags.motor_vehicle, tags.vehicle].find((x) => x != null);
  if (v == null) return null;
  return /^(yes|designated|permissive)$/.test(v) ? 1 : /^(no|private)$/.test(v) ? 0 : null;
}

const gone = (tags) => ['disused', 'abandoned', 'proposed', 'construction', 'razed'].some((k) => tags[k] && tags[k] !== 'no')
  || Object.keys(tags).some((k) => /^(disused|abandoned|proposed|was|razed):/.test(k))
  || /^(private|no)$/.test(tags.access || '');

// OpenStreetMap's ferry ways as crossings between two pieces of land. A long
// crossing is often drawn as several ways meeting at sea: those are joined. An
// end off the land map that no other way meets is a landing on an island too
// small for it (`islandAt` gives it a number). Ways meet where they end at
// the same place: Overpass gives each way's shape (`out tags geom`), not its
// nodes, and a node shared by two ways is at the same place in both.
// `ways`: [{ id, geometry: [{lat, lon}], tags }]. → [{ a, b, la, lb, km, mins, car, name, op, link, via }]
export function crossingsFrom(ways, landAt, islandAt = () => -1) {
  const usable = ways.filter((w) => w.geometry?.length >= 2 && !gone(w.tags || {}));
  const pts = usable.map((w) => w.geometry.map((g) => [g.lon, g.lat]));
  const place = (pt) => `${pt[0]},${pt[1]}`;
  const degree = new Map();
  pts.forEach((p) => [p[0], p.at(-1)].forEach((pt) => degree.set(place(pt), (degree.get(place(pt)) || 0) + 1)));
  const ends = usable.map((w, i) => [0, pts[i].length - 1].map((k) => {
    const pt = pts[i][k], node = place(pt);
    let land = landAt(pt);
    if (land < 0 && degree.get(node) === 1) land = islandAt(pt);
    return { node, pt, land };
  }));
  // Ways meeting at sea are one crossing.
  const u = new Union(usable.length);
  const atSea = new Map();
  ends.forEach((pair, i) => pair.forEach((e) => {
    if (e.land >= 0) return;
    if (atSea.has(e.node)) u.join(i, atSea.get(e.node)); else atSea.set(e.node, i);
  }));
  const groups = new Map();
  usable.forEach((_, i) => { const r = u.find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });

  const out = [];
  for (const members of groups.values()) {
    // The ways as edges between their end nodes, to walk from one landing to another.
    const byNode = new Map();
    for (const i of members) for (const e of ends[i]) { if (!byNode.has(e.node)) byNode.set(e.node, []); byNode.get(e.node).push(i); }
    const landings = [...new Map(members.flatMap((i) => ends[i]).filter((e) => e.land >= 0).map((e) => [e.node, e])).values()].slice(0, 20);
    for (let x = 0; x < landings.length; x++) {
      for (let y = x + 1; y < landings.length; y++) {
        const A = landings[x], B = landings[y];
        if (A.land === B.land) continue;
        // The ways from A to B, through the joins at sea only.
        const prev = new Map([[A.node, null]]);
        const queue = [A.node];
        while (queue.length && !prev.has(B.node)) {
          const n = queue.shift();
          if (n !== A.node && byNode.get(n).some((i) => ends[i].find((e) => e.node === n).land >= 0)) continue;
          for (const i of byNode.get(n)) {
            const other = ends[i][0].node === n ? ends[i][1].node : ends[i][0].node;
            if (!prev.has(other)) { prev.set(other, { n, i }); queue.push(other); }
          }
        }
        if (!prev.has(B.node)) continue;
        const path = [];
        for (let n = B.node; prev.get(n); n = prev.get(n).n) path.unshift(prev.get(n));
        let line = [], mins = 0, car = 1, name = '', op = '', link = '';
        for (const { n, i } of path) {
          const seg = ends[i][0].node === n ? pts[i] : [...pts[i]].reverse();
          line = line.concat(line.length ? seg.slice(1) : seg);
          const tags = usable[i].tags || {};
          const m = minutesOf(tags.duration);
          mins = mins == null || m == null ? null : mins + m;
          const c = carsOf(tags);
          car = car === 0 || c === 0 ? 0 : car == null || c == null ? null : 1;
          name ||= (tags.name || tags['name:en'] || '').trim();
          op ||= (tags.operator || '').trim();
          const site = tags.website || tags['contact:website'] || tags.url || '';
          if (!link && /^https:\/\/[^\s]+$/.test(site)) link = site;
        }
        const length = lineKm(line);
        if (length < MIN_KM) continue;
        out.push({
          id: `w${usable[path[0].i].id}`, a: A.pt, b: B.pt, na: A.node, nb: B.node, la: A.land, lb: B.land,
          km: length, mins, car, name, op, link,
          via: simplify(line, VIA_TOLERANCE).slice(1, -1).slice(0, MAX_VIA),
        });
      }
    }
  }
  return out;
}

// The name of the terminal at each landing, from the nearest named ferry
// terminal within 1.5 km.
export function terminalNamer(terminals) {
  const grid = new Map();
  for (const t of terminals) {
    const k = `${Math.floor(t.pt[0] * 20)},${Math.floor(t.pt[1] * 20)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(t);
  }
  return (pt) => {
    let best = '', bestKm = 1.5;
    const cx = Math.floor(pt[0] * 20), cy = Math.floor(pt[1] * 20);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) {
      for (const t of grid.get(`${x},${y}`) || []) { const d = km(pt, t.pt); if (d < bestKm) { bestKm = d; best = t.name; } }
    }
    return best;
  };
}

// A suspended ferry, or one known not to sail: none of OpenStreetMap's between those ends.
export const blockedBy = (blocked) => (c) => (blocked || []).some((b) => {
  const near = (p, q) => km(p, q) <= (b.within || 3);
  return (near(c.a, b.a) && near(c.b, b.b)) || (near(c.a, b.b) && near(c.b, b.a));
});

/* ---------- Airports ---------- */

export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...rest] = rows;
  return rest.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

// Airports with scheduled flights and a three-letter code: [{ code, name, pt, country }].
export const airportsFrom = (rows) => rows
  .filter((r) => /^(large|medium)_airport$/.test(r.type) && r.scheduled_service === 'yes' && /^[A-Z]{3}$/.test(r.iata_code))
  .map((r) => ({ code: r.iata_code, name: r.name, pt: [+r.longitude_deg, +r.latitude_deg], country: r.iso_country }))
  .filter((a) => a.pt.every(Number.isFinite));

/* ---------- Putting it together ---------- */

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const r3 = (v) => Math.round(v * 1e3) / 1e3;

// Everything, from what was fetched: { tiles, ferries, airports, counts }.
export function build({ landCollections, links, ferryWays, terminals, airportRows, checked, updated }) {
  const polys = landPolygons(landCollections);
  const land = new Land(polys);
  // With the road joins the map's bridges miss (checked.json): a causeway
  // drawn as an embankment, or a bridge drawn in pieces that meet at sea.
  const { ids, joined } = landIds(land, [...links, ...(checked?.joins || []).map((j) => [j.a, j.b])]);
  let next = Math.max(-1, ...ids) + 1;
  // A landing on an island too small for the land map: an island of its own,
  // shared with any other landing within 3 km.
  const tiny = [];
  const landAt = (pt) => {
    const i = land.at(pt);
    if (i >= 0) return ids[i];
    const near = tiny.find((t) => km(t.pt, pt) <= 3);
    if (near) return near.id;
    tiny.push({ pt, id: next });
    return next++;
  };

  const named = terminalNamer(terminals);
  const stops = [];                      // [lng, lat, land, name, short, country]
  const stopAt = new Map();
  const stop = (key, pt, landId, name, short = '', country = '') => {
    if (stopAt.has(key)) return stopAt.get(key);
    stopAt.set(key, stops.length);
    stops.push([r4(pt[0]), r4(pt[1]), landId, name, short, country]);
    return stops.length - 1;
  };

  const ferries = [];
  // A checked landing just off the land map's coast (on land reclaimed since,
  // like Tanah Merah's) is on the land nearest it.
  const checkedAt = (pt) => { const i = land.at(pt, CHECKED_NEAR); return i >= 0 ? ids[i] : landAt(pt); };
  // The hand-checked ones first: preferred, with what's known about them.
  for (const f of checked?.ferries || []) {
    const a = stop(`c:${f.id}:a`, [f.a.lng, f.a.lat], checkedAt([f.a.lng, f.a.lat]), f.a.name, f.a.short, f.a.country);
    const b = stop(`c:${f.id}:b`, [f.b.lng, f.b.lat], checkedAt([f.b.lng, f.b.lat]), f.b.name, f.b.short, f.b.country);
    ferries.push([a, b, f.mins, f.cars ? 1 : 0, f.by, (f.via || []).flat().map(r3), { id: f.id, checked: 1, often: f.often, ...(f.link ? { link: f.link } : {}) }]);
  }
  const blocked = blockedBy(checked?.blocked);
  // Between areas where it's known no ferry sails, none of the map's either.
  const areas = Object.entries(checked?.areas || {});
  const areaOf = (pt) => areas.find(([, ring]) => inRing(pt, ring))?.[0] || null;
  const none = new Set((checked?.none || []).map((n) => [...n.between].sort().join('|')));
  const noneBetween = (c) => { const x = areaOf(c.a), y = areaOf(c.b); return !!x && !!y && none.has([x, y].sort().join('|')); };
  // Then OpenStreetMap's, but not where it's known that none sails.
  const osm = crossingsFrom(ferryWays, (pt) => { const i = land.at(pt); return i >= 0 ? ids[i] : -1; }, landAt);
  let dropped = 0;
  for (const c of osm) {
    if (blocked(c) || noneBetween(c)) { dropped++; continue; }
    const a = stop(`n:${c.na}`, c.a, c.la, named(c.a));
    const b = stop(`n:${c.nb}`, c.b, c.lb, named(c.b));
    ferries.push([a, b, c.mins ?? null, c.car, c.name, c.via.flat().map(r3), { id: c.id, km: Math.round(c.km), ...(c.op ? { op: c.op } : {}), ...(c.link ? { link: c.link } : {}) }]);
  }

  const airports = airportsFrom(airportRows).map((a) => {
    const i = land.at(a.pt, 0.05);
    return [a.code, a.name, r4(a.pt[0]), r4(a.pt[1]), i >= 0 ? ids[i] : -1, a.country];
  }).sort((x, y) => (x[0] < y[0] ? -1 : 1));

  const tiles = landTiles(land, ids);
  return {
    tiles,
    ferries: {
      source: 'Ferries and terminals © OpenStreetMap contributors, ODbL; land from Natural Earth; Southeast Asia checked by hand (checked.json)',
      updated,
      tiles: [...tiles.keys()].sort(),
      areas: checked?.areas || {},
      none: checked?.none || [],
      notes: checked?.notes || [],
      t: stops,
      f: ferries,
    },
    airports: { source: 'OurAirports (public domain)', updated, a: airports },
    counts: { polygons: polys.length, joined, ferries: ferries.length, osm: osm.length, dropped, terminals: stops.length, airports: airports.length, tiles: tiles.size },
  };
}

// One ferry, terminal or airport a line, so each month's change reads clearly.
export function serialise(obj, listKeys) {
  const parts = Object.entries(obj).map(([k, v]) => (listKeys.includes(k) && Array.isArray(v)
    ? `${JSON.stringify(k)}:[\n${v.map((r) => JSON.stringify(r)).join(',\n')}\n]`
    : `${JSON.stringify(k)}:${JSON.stringify(v)}`));
  return `{${parts.join(',\n')}}\n`;
}

/* ---------- Fetching ---------- */

async function fetchText(url, opts = {}, ms = 600000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...opts, headers: { 'user-agent': UA, ...(opts.headers || {}) }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// A modest question, asked patiently: the public servers turn away ones that
// ask for a lot of memory or time, and are busy at times. Not asked again
// after `until`.
async function overpass(query, waits = [20, 60, 120, 240], { until = Infinity, ms = 330000 } = {}) {
  for (let round = 0; round <= waits.length; round++) {
    for (const server of SERVERS) {
      if (Date.now() > until) throw new Error('out of time');
      const started = Date.now();
      try {
        const json = JSON.parse(await fetchText(server, { method: 'POST', body: new URLSearchParams({ data: query }) }, ms));
        if (json.remark && /error|timed out|out of memory/i.test(json.remark)) throw new Error(json.remark);
        console.log(`  ${new URL(server).host}: ${json.elements?.length ?? 0} in ${Math.round((Date.now() - started) / 1000)} s`);
        return json.elements || [];
      } catch (err) {
        console.log(`  ${new URL(server).host}: ${err.message.slice(0, 160)}`);
      }
    }
    if (round < waits.length) await new Promise((r) => setTimeout(r, waits[round] * 1000));
  }
  throw new Error('no Overpass server answered');
}

// The world in strips of 10°, so no one question is too big.
const STRIPS = Array.from({ length: 36 }, (_, i) => [-180 + i * 10, -180 + (i + 1) * 10]);
const bbox = ([w, e]) => `(-90,${w},90,${e})`;

// The boxes of 15° in which long bridges and tunnels are asked for.
const SOUTHS = Array.from({ length: 9 }, (_, i) => -60 + i * 15);

// Which boxes have land in them, from Natural Earth's land: [{ w, s, e, n }]
// for each piece of land, and a test for a box. Over open sea, nothing's asked.
export function landBounds(collections) {
  const out = [];
  const ring = (r) => {
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const [x, y] of r) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
    if (w <= e) out.push({ w, s, e, n });
  };
  for (const c of collections) {
    for (const f of c.features || []) {
      const g = f.geometry;
      if (g?.type === 'Polygon') ring(g.coordinates[0]);
      else if (g?.type === 'MultiPolygon') for (const p of g.coordinates) ring(p[0]);
    }
  }
  return out;
}
export const landIn = (bounds, [w, s, e, n]) => bounds.some((b) => b.w <= e && b.e >= w && b.s <= n && b.n >= s);

// A strip's ferries and named terminals.
async function fetchFerries(strip, until) {
  const ferryWays = [], terminals = [];
  console.log(`ferries ${strip.join('..')}`);
  const els = await overpass(`[out:json][timeout:300];way["route"="ferry"]${bbox(strip)};out tags geom;nwr["amenity"="ferry_terminal"]["name"]${bbox(strip)};out tags center;`, undefined, { until });
  for (const el of els) {
    if (el.type === 'way' && el.tags?.route === 'ferry') ferryWays.push({ id: el.id, tags: el.tags, geometry: el.geometry });
    else if (el.tags?.amenity === 'ferry_terminal') {
      const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
      if (Number.isFinite(lat) && Number.isFinite(lon)) terminals.push({ key: `${el.type}${el.id}`, pt: [lon, lat], name: el.tags.name });
    }
  }
  return { ferryWays, terminals };
}

// Long bridges and tunnels on main roads in a box of 15° (just their ends), so
// islands joined by road count as one land.
async function fetchLinks(strip, south, until) {
  const roads = '["highway"~"^(motorway|trunk|primary)$"]';
  const box = `(${south},${strip[0]},${south + 15},${strip[1]})`;
  console.log(`bridges and tunnels ${strip.join('..')} ${south}..${south + 15}`);
  const els = await overpass(`[out:json][timeout:180];(way${roads}["bridge"]${box}(if:length()>500);way${roads}["tunnel"]${box}(if:length()>500););out skel geom;`, [30, 90], { until, ms: 200000 });
  const links = [];
  for (const el of els) {
    const g = el.geometry || [];
    if (g.length >= 2) links.push({ id: el.id, ends: [[g[0].lon, g[0].lat], [g.at(-1).lon, g.at(-1).lat]] });
  }
  return { links };
}

// One strip, piece by piece into `dir`: its ferries (strip-<i>-ferries.json),
// then its bridges box by box (strip-<i>-b<south>.json), where there's land.
// Each piece is kept as it comes, so a run that stops part way (the servers
// busy, or out of time) asks only for the rest next time. A strip fetched
// whole by an earlier version (strip-<i>.json) is kept as it is.
async function fetchStripPieces(i, dir, { bounds, until }) {
  const strip = STRIPS[i];
  const piece = async (name, ask) => {
    const file = `${dir}strip-${i}-${name}.json`;
    try { JSON.parse(await readFile(file, 'utf8')); return; } catch { /* ask for it */ }
    try {
      await writeFile(file, JSON.stringify(await ask()));
    } catch (err) {
      console.log(`  left for next time: strip ${i} ${name} (${err.message})`);
    }
  };
  await piece('ferries', () => fetchFerries(strip, until));
  for (const south of SOUTHS) {
    if (bounds && !landIn(bounds, [strip[0], south, strip[1], south + 15])) continue;
    await piece(`b${south}`, () => fetchLinks(strip, south, until));
  }
}

// The pieces in a directory: every strip's ferries, or the strips missing.
export function piecesIn(names) {
  const whole = new Set(), ferries = new Set();
  for (const n of names) {
    const m = n.match(/^strip-(\d+)(-ferries)?\.json$/);
    if (m) (m[2] ? ferries : whole).add(+m[1]);
  }
  const missing = STRIPS.map((_, i) => i).filter((i) => !whole.has(i) && !ferries.has(i));
  return { files: names.filter((n) => /^strip-\d+(-[a-z0-9-]+)?\.json$/.test(n)), missing };
}

// Strips fetched apart (each a file), put together: the same way crossing two
// strips counts once.
export function mergeStrips(parts) {
  const ferryWays = new Map(), terminals = new Map(), links = new Map();
  for (const p of parts) {
    for (const w of p.ferryWays || []) ferryWays.set(w.id, w);
    for (const t of p.terminals || []) terminals.set(t.key, t);
    for (const l of p.links || []) links.set(l.id, l.ends);
  }
  return { ferryWays: [...ferryWays.values()], terminals: [...terminals.values()], links: [...links.values()] };
}

async function fetchBase() {
  const landCollections = [];
  for (const f of LAND_FILES) {
    console.log(`land: ${f}`);
    landCollections.push(JSON.parse(await fetchText(NE + f)));
  }
  console.log('airports');
  const airportRows = parseCsv(await fetchText(AIRPORTS_CSV));
  return { landCollections, airportRows };
}

async function save(got, outDir) {
  const out = outDir.replace(/\/?$/, '/');
  const checked = JSON.parse(await readFile(`${out}checked.json`, 'utf8'));
  const data = build({ ...got, checked, updated: new Date().toISOString().slice(0, 10) });
  console.log(JSON.stringify(data.counts));
  for (const [k, min] of Object.entries(AT_LEAST)) {
    if (data.counts[k] < min) throw new Error(`only ${data.counts[k]} ${k}: not saved`);
  }
  // The land squares, written afresh.
  const dir = `${out}land/`;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const [k, list] of data.tiles) await writeFile(`${dir}${k}.json`, `${JSON.stringify(list)}\n`);
  await writeFile(`${out}ferries.json`, serialise(data.ferries, ['t', 'f']));
  await writeFile(`${out}airports.json`, serialise(data.airports, ['a']));
  const files = await readdir(dir);
  console.log(`wrote ${files.length} land squares, ${data.counts.ferries} ferries, ${data.counts.airports} airports`);
}

const DEFAULT_OUT = new URL('../data/sea/', import.meta.url).pathname;

// Strips from..to-1 into `dir`, piece by piece. SEA_STOP_AFTER_MIN: no new
// question after so many minutes, so what's been fetched is kept before a
// job's time is up.
async function fetchPieces(from, to, dir) {
  dir = dir.replace(/\/?$/, '/');
  await mkdir(dir, { recursive: true });
  const until = Date.now() + (+process.env.SEA_STOP_AFTER_MIN || Infinity) * 60000;
  let bounds = null;
  try {
    bounds = landBounds(await Promise.all(LAND_FILES.map(async (f) => JSON.parse(await fetchText(NE + f)))));
  } catch (err) {
    console.log(`land not had (${err.message}): every box asked`);
  }
  for (let i = from; i < to && i < STRIPS.length; i++) {
    try { JSON.parse(await readFile(`${dir}strip-${i}.json`, 'utf8')); console.log(`strip ${i}: kept`); continue; } catch { /* fetch it */ }
    await fetchStripPieces(i, dir, { bounds, until });
  }
}

// The data, from the pieces in `dir`: every strip's ferries are needed; a box
// of bridges not had leaves its islands apart.
async function buildFrom(dir, out) {
  dir = dir.replace(/\/?$/, '/');
  const { files, missing } = piecesIn(await readdir(dir));
  if (missing.length) throw new Error(`no ferries yet for strips ${missing.join(', ')}: run again to fetch them`);
  const parts = await Promise.all(files.map(async (n) => JSON.parse(await readFile(dir + n, 'utf8'))));
  await save({ ...(await fetchBase()), ...mergeStrips(parts) }, out);
}

// node scripts/sea-data.mjs [out]                      everything (pieces kept in ./strips)
// node scripts/sea-data.mjs strips <from> <to> <dir>   strips from..to-1 into dir, piece by piece
// node scripts/sea-data.mjs build <dir> [out]          the rest, from the pieces in dir
async function main([mode, ...args]) {
  if (mode === 'strips') return fetchPieces(+args[0], +args[1], args[2]);
  if (mode === 'build') return buildFrom(args[0], args[1] || DEFAULT_OUT);
  await fetchPieces(0, STRIPS.length, 'strips');
  await buildFrom('strips', mode || DEFAULT_OUT);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((err) => { console.error(err.message); process.exit(1); });
}
