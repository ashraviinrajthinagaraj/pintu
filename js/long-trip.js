// A trip longer than the routing server will work out in one go: worked out
// in pieces, each within its limit, from one point on the road to the next,
// and joined into one route, as if asked for whole.
//
// The public server (FOSSGIS's Valhalla) adds up the straight lines between
// the points asked for, and refuses beyond 1,500 km by car or motorbike,
// 150 km by bicycle and 100 km on foot (asked of it, November 2026). KL to
// Chiang Rai is about 1,880 km that way.
import { decodePolyline, encodePolyline, haversine } from './geo.js';

export const LIMIT_M = { car: 1500e3, motorcycle: 1500e3, bicycle: 150e3, walk: 100e3 };
// Pieces this share of the limit, leaving room to find a road off the line.
export const PIECE_SHARE = 0.8;
export const MAX_PIECES = 5;

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const at = (p) => [p.lng, p.lat];
export const crow = (a, b) => haversine(at(a), at(b));
export const crowAlong = (points) => points.slice(1).reduce((m, p, i) => m + crow(points[i], p), 0);

// The point a share `f` of the way from a to b, on the great circle.
export function between(a, b, f) {
  const [l1, p1, l2, p2] = [rad(a.lng), rad(a.lat), rad(b.lng), rad(b.lat)];
  const d = crow(a, b) / R;
  if (d < 1e-9) return { lng: a.lng, lat: a.lat };
  const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
  const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
  const z = A * Math.sin(p1) + B * Math.sin(p2);
  return { lng: deg(Math.atan2(y, x)), lat: deg(Math.atan2(z, Math.hypot(x, y))) };
}

// The point `m` metres from p, heading `bearing` degrees.
export function offset(p, bearing, m) {
  const d = m / R, b = rad(bearing), p1 = rad(p.lat), l1 = rad(p.lng);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return { lng: ((deg(l2) + 540) % 360) - 180, lat: deg(p2) };
}

const heading = (a, b) => {
  const [l1, p1, l2, p2] = [rad(a.lng), rad(a.lat), rad(b.lng), rad(b.lat)];
  const y = Math.sin(l2 - l1) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(l2 - l1);
  return (deg(Math.atan2(y, x)) + 360) % 360;
};

// The long roads of mainland Southeast Asia, Sumatra, Java and Borneo, town
// to town: where a long drive is best broken, as the way surely goes through
// or near. The straight line from Singapore to Vientiane is out over the Gulf
// of Thailand; the road goes round by Chumphon and Bangkok. [name, lng, lat].
export const HUBS = [
  ['Singapore', 103.8198, 1.3521], ['Johor Bahru', 103.7414, 1.4927], ['Kuala Lumpur', 101.6869, 3.139], ['Ipoh', 101.0901, 4.5975],
  ['Butterworth', 100.3638, 5.3991], ['Alor Setar', 100.3678, 6.1248], ['Kuantan', 103.326, 3.8077], ['Kota Bharu', 102.2381, 6.1254],
  ['Hat Yai', 100.4747, 7.0086], ['Surat Thani', 99.3215, 9.1382], ['Chumphon', 99.18, 10.493], ['Hua Hin', 99.9577, 12.5684],
  ['Bangkok', 100.5018, 13.7563], ['Nakhon Ratchasima', 102.0978, 14.9799], ['Nakhon Sawan', 100.1372, 15.7047], ['Phitsanulok', 100.2659, 16.8211],
  ['Khon Kaen', 102.836, 16.4419], ['Udon Thani', 102.787, 17.4138], ['Ubon Ratchathani', 104.8473, 15.2448], ['Chiang Mai', 98.9853, 18.7883],
  ['Chiang Rai', 99.8406, 19.9105], ['Phuket', 98.3923, 7.8804], ['Mae Sot', 98.5747, 16.7134], ['Vientiane', 102.6331, 17.9757],
  ['Luang Prabang', 102.1347, 19.8856], ['Pakse', 105.7987, 15.1202], ['Savannakhet', 104.7529, 16.5564], ['Phnom Penh', 104.9282, 11.5564],
  ['Siem Reap', 103.8448, 13.3671], ['Ho Chi Minh City', 106.6297, 10.8231], ['Nha Trang', 109.1967, 12.2388], ['Da Nang', 108.2022, 16.0544],
  ['Vinh', 105.6813, 18.6796], ['Hanoi', 105.8542, 21.0285], ['Yangon', 96.1735, 16.8409], ['Naypyidaw', 96.0785, 19.7633],
  ['Mandalay', 96.0891, 21.9588], ['Kunming', 102.7183, 25.0389], ['Nanning', 108.3665, 22.817], ['Medan', 98.6722, 3.5952],
  ['Pekanbaru', 101.4478, 0.5071], ['Padang', 100.4172, -0.9471], ['Palembang', 104.7754, -2.9761], ['Jakarta', 106.8456, -6.2088],
  ['Semarang', 110.4167, -6.9667], ['Surabaya', 112.7521, -7.2575], ['Kuching', 110.3592, 1.5533], ['Bintulu', 113.0428, 3.1739],
  ['Miri', 113.9914, 4.3995], ['Kota Kinabalu', 116.0735, 5.9804], ['Pontianak', 109.3425, -0.0263], ['Balikpapan', 116.8529, -1.2379],
].map(([name, lng, lat]) => ({ name, lng, lat }));
const ROADS = [
  'Singapore|Johor Bahru', 'Johor Bahru|Kuala Lumpur', 'Johor Bahru|Kuantan', 'Kuala Lumpur|Kuantan', 'Kuala Lumpur|Ipoh',
  'Ipoh|Butterworth', 'Butterworth|Alor Setar', 'Alor Setar|Hat Yai', 'Kuantan|Kota Bharu', 'Kota Bharu|Butterworth', 'Kota Bharu|Hat Yai',
  'Hat Yai|Surat Thani', 'Hat Yai|Phuket', 'Phuket|Surat Thani', 'Surat Thani|Chumphon', 'Chumphon|Hua Hin', 'Hua Hin|Bangkok',
  'Bangkok|Nakhon Sawan', 'Bangkok|Nakhon Ratchasima', 'Bangkok|Siem Reap', 'Nakhon Sawan|Phitsanulok', 'Nakhon Sawan|Mae Sot',
  'Phitsanulok|Chiang Mai', 'Phitsanulok|Chiang Rai', 'Chiang Mai|Chiang Rai', 'Nakhon Ratchasima|Khon Kaen', 'Khon Kaen|Udon Thani',
  'Udon Thani|Vientiane', 'Khon Kaen|Savannakhet', 'Nakhon Ratchasima|Ubon Ratchathani', 'Ubon Ratchathani|Pakse', 'Pakse|Savannakhet',
  'Savannakhet|Vientiane', 'Savannakhet|Da Nang', 'Vientiane|Luang Prabang', 'Luang Prabang|Chiang Rai', 'Luang Prabang|Kunming',
  'Vientiane|Vinh', 'Vinh|Hanoi', 'Vinh|Da Nang', 'Da Nang|Nha Trang', 'Nha Trang|Ho Chi Minh City', 'Ho Chi Minh City|Phnom Penh',
  'Phnom Penh|Siem Reap', 'Phnom Penh|Pakse', 'Hanoi|Nanning', 'Hanoi|Kunming', 'Mae Sot|Yangon', 'Yangon|Naypyidaw',
  'Naypyidaw|Mandalay', 'Mandalay|Kunming', 'Medan|Pekanbaru', 'Pekanbaru|Padang', 'Pekanbaru|Palembang', 'Palembang|Jakarta',
  'Jakarta|Semarang', 'Semarang|Surabaya', 'Kuching|Pontianak', 'Kuching|Bintulu', 'Bintulu|Miri', 'Miri|Kota Kinabalu', 'Pontianak|Balikpapan',
].map((r) => r.split('|'));
const ROAD_FACTOR = 1.3;          // a road's length, roughly, for the straight line
const JOIN_M = 400e3;             // the start and end joined to towns this near

// The towns the way goes through, by the roads above: [hub, ...] from near a
// to near b, or null where a or b is far from all of them.
export function hubPath(a, b) {
  const nodes = [a, b, ...HUBS];
  const index = new Map(HUBS.map((h, i) => [h.name, i + 2]));
  const adj = nodes.map(() => []);
  const join = (i, j, w = crow(nodes[i], nodes[j]) * ROAD_FACTOR) => { adj[i].push([j, w]); adj[j].push([i, w]); };
  for (const [x, y] of ROADS) join(index.get(x), index.get(y));
  for (const end of [0, 1]) {
    let joined = false;
    HUBS.forEach((h, i) => { if (crow(nodes[end], h) <= JOIN_M) { join(end, i + 2); joined = true; } });
    if (!joined) return null;
  }
  // Dijkstra, small enough to do simply.
  const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1), done = nodes.map(() => false);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || dist[u] === Infinity || u === 1) break;
    done[u] = true;
    for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
  }
  if (dist[1] === Infinity) return null;
  const path = [];
  for (let v = prev[1]; v > 0; v = prev[v]) path.unshift(nodes[v]);
  return path;
}

// Points to break a long gap at: the towns on the way, each as far on as a
// piece goes; where the way isn't known, evenly along the straight line, to
// be found on the road.
function splitGap(a, b, piece) {
  const out = [];
  let cur = a;
  const path = [...(hubPath(a, b) || []), b];
  let k = 0;
  while (crow(cur, b) > piece && out.length < MAX_PIECES) {
    // The furthest town on the way a piece reaches, if it's a good way on.
    let far = -1;
    const left = crow(cur, b);
    for (let j = k; j < path.length; j++) if (crow(cur, path[j]) <= piece && crow(path[j], b) < left - piece * 0.3) far = j;
    if (far < 0 || path[far] === b) break;
    const h = path[far];
    out.push({ lng: h.lng, lat: h.lat, name: h.name, split: true, hub: true, bearing: heading(cur, b) });
    cur = h;
    k = far + 1;
  }
  const n = Math.ceil(crow(cur, b) / piece);
  for (let i = 1; i < n; i++) out.push({ ...between(cur, b, i / n), split: true, bearing: heading(cur, b) });
  return out;
}

// Where to break the way. `points`: [from, ...stops, to]. Gaps longer than
// `piece` metres get points between them (marked { split: true }; a town on
// the way, or a place on the line to find a road near); then the points are
// cut into pieces whose straight lines add up to no more than `piece`, always
// at those points, so they're never taken for stops. → [[p, ...], ...], each
// piece starting where the last ended.
export function planPieces(points, piece) {
  const all = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (crow(a, b) > piece) all.push(...splitGap(a, b, piece));
    all.push(b);
  }
  const pieces = [[all[0]]];
  let run = 0;
  for (let i = 1; i < all.length; i++) {
    const d = crow(all[i - 1], all[i]);
    if ((run + d > piece || all[i - 1].split) && pieces.at(-1).length > 1) {
      pieces.push([all[i - 1]]);
      run = 0;
    }
    pieces.at(-1).push(all[i]);
    run += d;
  }
  return pieces;
}

// Places to look for a road near a split point: on it, then a little back
// and on along the way, and further and further to either side (a point on
// the line may be out at sea).
const ALONG_KM = [0, -80, 80];
const SIDE_KM = [0, 40, -40, 80, -80, 130, -130, 200, -200, 280, -280];
export function candidatesAround(p) {
  const out = [];
  for (const side of SIDE_KM) {
    for (const along of ALONG_KM) {
      let q = along ? offset(p, p.bearing, along * 1000) : p;
      if (side) q = offset(q, p.bearing + 90, side * 1000);
      out.push({ lng: q.lng, lat: q.lat, off: Math.hypot(side, along) });
    }
  }
  return out;
}

// Main roads first: a point found on a motorway is surely joined to the rest,
// a village lane on an island may not be. Each step down a class counts as
// much as looking 60 km further off the line.
const CLASS_RANK = { motorway: 0, trunk: 0, primary: 1, secondary: 2, tertiary: 3 };
const RANK_KM = 60;
const classOf = (e) => e?.edge?.classification?.classification || e?.edge?.road_class || e?.classification || '';
// A ferry's line is an "edge" too, out at sea (Sattahip–Songkhla, found in the
// middle of the Gulf of Thailand): never a place to break a drive.
const isFerry = (e) => [e?.edge?.classification?.use, e?.edge?.use, e?.use].includes('ferry');

// What the routing server's `locate` found near each candidate → the points
// on roads, best first: [{ lng, lat, rank, off }].
export function roadsFound(candidates, located) {
  const found = [];
  (Array.isArray(located) ? located : []).forEach((loc, i) => {
    const c = candidates[i];
    for (const e of loc?.edges || []) {
      if (!Number.isFinite(e.correlated_lat) || !Number.isFinite(e.correlated_lon) || isFerry(e)) continue;
      found.push({ lng: e.correlated_lon, lat: e.correlated_lat, rank: CLASS_RANK[classOf(e)] ?? 4, off: c?.off ?? 0 });
      break;
    }
  });
  // The same road found from several candidates: once.
  const seen = new Set();
  return found.sort((a, b) => (a.rank * RANK_KM + a.off) - (b.rank * RANK_KM + b.off)).filter((p) => {
    const key = `${p.lng.toFixed(3)},${p.lat.toFixed(3)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// A road found off the natural way makes a detour: out to it and back along
// the same road (KL to Chiang Rai broken at a road near Rayong: out from
// Bangkok and back). Given the trip to the found point and the trip on from
// it, where the second leaves the road the first came along: a point just
// past there on the way on, and the heading there, so the way can be broken
// at it instead (no detour, no turning round). Null when there's no detour.
const STEP_M = 100;
const CELL = 0.002;              // about 220 m: the two sides of a dual carriageway fall together
const OFF_FOR = 6;               // steps clear of the first trip before it's parted from it
const SPUR_MIN_M = 1000;
// A point every STEP_M along a line.
const densify = (coords) => {
  const out = [coords[0]];
  let carry = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    const d = haversine(a, b);
    let at = STEP_M - carry;
    for (; at <= d; at += STEP_M) out.push([a[0] + ((b[0] - a[0]) * at) / d, a[1] + ((b[1] - a[1]) * at) / d]);
    carry = d - (at - STEP_M);
  }
  return out;
};
const lastShape = (trip) => decodePolyline(trip.legs.at(-1).shape, 6);
const firstShape = (trip) => decodePolyline(trip.legs[0].shape, 6);
const cellOf = ([x, y]) => [Math.floor(x / CELL), Math.floor(y / CELL)];

export function spurBase(before, after) {
  const came = densify(lastShape(before));
  const cells = new Set(came.map((p) => cellOf(p).join(',')));
  const near = (p) => {
    const [x, y] = cellOf(p);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (cells.has(`${x + dx},${y + dy}`)) return true;
    return false;
  };
  const on = densify(firstShape(after));
  let parted = -1;
  for (let k = 0; k + OFF_FOR < on.length; k++) {
    let off = true;
    for (let j = k; j <= k + OFF_FOR && off; j++) off = !near(on[j]);
    if (off) { parted = k; break; }
  }
  if (parted * STEP_M < SPUR_MIN_M) return null;
  const at = Math.min(parted + 3, on.length - 2);
  const [lng, lat] = on[at];
  return { lng, lat, heading: heading({ lng, lat }, { lng: on[at + 1][0], lat: on[at + 1][1] }), spur: parted * STEP_M };
}

// A point `m` metres back along the trip's last leg from where it ends, and
// the heading there: where to break the way instead of in a town's centre
// (KL to Chiang Rai broken in the middle of Bangkok goes through it; from
// 60 km short of it the way on can go round). Null on a short leg.
export const PULL_M = 60000;
export function pullBack(trip, m = PULL_M) {
  const c = lastShape(trip);
  let left = m;
  for (let i = c.length - 1; i > 0; i--) {
    const d = haversine(c[i - 1], c[i]);
    if (d >= left && d > 0) {
      const f = 1 - left / d;
      const p = { lng: c[i - 1][0] + (c[i][0] - c[i - 1][0]) * f, lat: c[i - 1][1] + (c[i][1] - c[i - 1][1]) * f };
      return { ...p, heading: heading({ lng: c[i - 1][0], lat: c[i - 1][1] }, { lng: c[i][0], lat: c[i][1] }) };
    }
    left -= d;
  }
  return null;
}

const DESTINATION_TYPES = new Set([4, 5, 6]);
const START_TYPES = new Set([1, 2, 3]);
const names = (m) => (m.street_names || m.begin_street_names || []).join('|');

const sumSummaries = (list) => {
  const s = list.filter(Boolean);
  const out = { time: 0, length: 0, cost: 0, has_toll: false, has_highway: false, has_ferry: false, has_time_restrictions: false };
  for (const x of s) {
    out.time += x.time || 0;
    out.length += x.length || 0;
    out.cost += x.cost || 0;
    for (const k of ['has_toll', 'has_highway', 'has_ferry', 'has_time_restrictions']) out[k] ||= !!x[k];
  }
  const ext = (k, f) => { const v = s.map((x) => x[k]).filter(Number.isFinite); if (v.length) out[k] = f(...v); };
  ext('min_lat', Math.min); ext('min_lon', Math.min); ext('max_lat', Math.max); ext('max_lon', Math.max);
  return out;
};

// Two legs, the second setting off where the first arrived (a point found only
// to break the way): one leg, with no arrival there and no setting off, the
// road simply going on.
export function mergeLegs(a, b) {
  const ca = decodePolyline(a.shape, 6), cb = decodePolyline(b.shape, 6);
  const shift = ca.length - 1;
  const moved = (m) => ({ ...m, begin_shape_index: (m.begin_shape_index ?? 0) + shift, end_shape_index: (m.end_shape_index ?? 0) + shift });
  const ma = a.maneuvers.map((m) => ({ ...m }));
  const mb = b.maneuvers.map(moved);
  if (DESTINATION_TYPES.has(ma.at(-1)?.type)) ma.pop();
  const first = START_TYPES.has(mb[0]?.type) ? mb.shift() : null;
  const last = ma.at(-1);
  if (first && last && names(first) === names(last) && !first.ferry && !last.ferry) {
    // The same road on: the last manoeuvre runs on to where the first would have ended.
    last.end_shape_index = first.end_shape_index;
    last.length = (last.length || 0) + (first.length || 0);
    last.time = (last.time || 0) + (first.time || 0);
    if (first.cost != null) last.cost = (last.cost || 0) + first.cost;
  } else if (first) {
    // Another road: carry on onto it.
    const { verbal_pre_transition_instruction, verbal_succinct_transition_instruction, ...rest } = first;
    mb.unshift({ ...rest, type: 8, instruction: `Continue${first.street_names?.length ? ` on ${first.street_names[0]}` : ''}.` });
  }
  const leg = { ...a, shape: encodePolyline([...ca, ...cb.slice(1)], 6), maneuvers: [...ma, ...mb], summary: sumSummaries([a.summary, b.summary]) };
  if (Array.isArray(a.elevation) && Array.isArray(b.elevation)) leg.elevation = [...a.elevation, ...b.elevation];
  else delete leg.elevation;
  return leg;
}

// The trips for each piece, joined into one. `split[i]`: the point between
// trip i and trip i+1 was found only to break the way (else it's a stop).
export function joinTrips(trips, split) {
  const legs = [];
  trips.forEach((trip, i) => {
    const own = trip.legs.slice();
    if (i > 0 && split[i - 1]) legs.push(mergeLegs(legs.pop(), own.shift()));
    legs.push(...own);
  });
  return {
    ...trips[0],
    locations: trips.flatMap((t, i) => (i ? (t.locations || []).slice(1) : t.locations || [])),
    legs,
    summary: sumSummaries(legs.map((l) => l.summary)),
  };
}
