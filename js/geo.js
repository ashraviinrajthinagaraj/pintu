// Small geometry helpers. Coordinates are always [lng, lat].
const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function decodePolyline(str, precision = 6) {
  const factor = 10 ** precision;
  const out = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const axis of [0, 1]) {
      let shift = 0, result = 0, b;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta; else lng += delta;
    }
    out.push([lng / factor, lat / factor]);
  }
  return out;
}

export function encodePolyline(coords, precision = 6) {
  const factor = 10 ** precision;
  let out = '', pLat = 0, pLng = 0;
  const enc = (v) => {
    let n = v < 0 ? ~(v << 1) : v << 1, part = '';
    while (n >= 0x20) { part += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>>= 5; }
    return part + String.fromCharCode(n + 63);
  };
  for (const [lng, lat] of coords) {
    const a = Math.round(lat * factor), b = Math.round(lng * factor);
    out += enc(a - pLat) + enc(b - pLng);
    pLat = a;
    pLng = b;
  }
  return out;
}

export function haversine(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a, b) {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) -
    Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export function angleDiff(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// Nearest point on segment a-b to p, using a flat projection that is accurate
// at the scale of one road segment.
export function projectOnSegment(p, a, b) {
  const k = Math.cos(rad(p[1]));
  const ax = (a[0] - p[0]) * k, ay = a[1] - p[1];
  const bx = (b[0] - p[0]) * k, by = b[1] - p[1];
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(-(ax * dx + ay * dy) / len2, 0, 1);
  const point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { point, t, dist: haversine(p, point) };
}

export function cumulative(coords) {
  const cum = new Array(coords.length);
  cum[0] = 0;
  for (let i = 1; i < coords.length; i++) cum[i] = cum[i - 1] + haversine(coords[i - 1], coords[i]);
  return cum;
}

// The part of a line still ahead of distance s.
export function sliceFrom(coords, cum, s) {
  if (s <= 0) return coords;
  let i = 0;
  while (i < cum.length - 1 && cum[i + 1] <= s) i++;
  if (i >= coords.length - 1) return [coords[coords.length - 1]];
  const span = cum[i + 1] - cum[i];
  const t = span > 0 ? (s - cum[i]) / span : 0;
  const start = [
    coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t,
    coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t,
  ];
  return [start, ...coords.slice(i + 1)];
}

// The part of a line between distances a and b along it.
export function sliceBetween(coords, cum, a, b) {
  const n = coords.length;
  if (n < 2) return coords.slice();
  const total = cum[n - 1];
  const from = Math.min(Math.max(a, 0), total);
  const to = Math.min(Math.max(b, from), total);
  const at = (s) => {
    let lo = 0, hi = n - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid - 1;
    }
    return lo;
  };
  const point = (i, s) => {
    const span = cum[i + 1] - cum[i];
    const t = span > 0 ? Math.min(1, Math.max(0, (s - cum[i]) / span)) : 0;
    return [coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t, coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t];
  };
  const i = at(from), j = at(to);
  const out = [point(i, from)];
  for (let k = i + 1; k <= j; k++) out.push(coords[k]);
  const last = point(j, to);
  const prev = out[out.length - 1];
  if (last[0] !== prev[0] || last[1] !== prev[1]) out.push(last);
  return out;
}

export function boundsOf(coords) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of coords) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [[w, s], [e, n]];
}

// A speed limit as OpenStreetMap writes it, in km/h ("30 mph" in Britain).
export function kmhOf(maxspeed) {
  const n = parseInt(maxspeed, 10);
  if (!Number.isFinite(n)) return NaN;
  return /mph/i.test(String(maxspeed)) ? Math.round(n * 1.609344) : n;
}
