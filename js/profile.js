// How the road rises and falls on a drive: the heights the routing server
// sends (every 100 m), drawn as a small chart in the plan, with the highest
// point and how much climbing and descending there is.

const SMOOTH_M = 5;   // ups and downs smaller than this are the GPS of the map, not hills

// { points: [[s, h]], high, low, highS, up, down } or null without heights.
export function profileOf(route) {
  const h = route?.heights;
  if (!Array.isArray(h) || h.length < 3 || !(route.length > 0)) return null;
  const step = route.length / (h.length - 1);
  const points = [];
  h.forEach((v, i) => { if (Number.isFinite(v)) points.push([i * step, v]); });
  if (points.length < 3) return null;
  let high = -Infinity, low = Infinity, highS = 0, up = 0, down = 0;
  let last = points[0][1];
  for (const [s, v] of points) {
    if (v > high) { high = v; highS = s; }
    if (v < low) low = v;
    if (Math.abs(v - last) >= SMOOTH_M) {
      if (v > last) up += v - last; else down += last - v;
      last = v;
    }
  }
  return { points, high: Math.round(high), low: Math.round(low), highS, up: Math.round(up), down: Math.round(down) };
}

// Worth a chart: 150 m or more between the lowest and the highest.
export const worthAChart = (p) => !!p && p.high - p.low >= 150;

// The chart's area and line, for an SVG of the given size.
export function profilePaths(p, width = 300, height = 80, pad = 4) {
  const maxS = p.points[p.points.length - 1][0] || 1;
  const span = Math.max(1, p.high - p.low);
  const x = (s) => (pad + (s / maxS) * (width - pad * 2)).toFixed(1);
  const y = (v) => (pad + (1 - (v - p.low) / span) * (height - pad * 2)).toFixed(1);
  // At most one point a pixel across.
  const every = Math.max(1, Math.floor(p.points.length / width));
  const pts = p.points.filter((_, i) => i % every === 0 || i === p.points.length - 1);
  const line = pts.map(([s, v], i) => `${i ? 'L' : 'M'}${x(s)} ${y(v)}`).join('');
  const area = `${line}L${x(maxS)} ${height - pad}L${x(0)} ${height - pad}Z`;
  return { line, area, top: [Number(x(p.highS)), Number(y(p.high))] };
}
