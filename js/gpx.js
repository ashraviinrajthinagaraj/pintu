// GPX: the file hikers pass trails around in (from Wikiloc, AllTrails, a
// friend's watch). Reading one gives a trail to follow; writing one keeps a hike
// somewhere else, or shares it.
import { cumulative } from './geo.js';
import { retimeForHiking } from './hike.js';
import { takeRouteId } from './routing.js';

const MAX_POINTS = 5000;
const STEP_M = 30;           // a height every 30 m, as the routing server gives for hikes
const FLAT_MS = 5 / 3.6;     // walking on the flat, for a trail with no heights

const num = (v) => (v == null || v === '' ? NaN : Number(v));

// The track in a GPX file: its points (with their heights where given) and its
// name. A track's segments run on from one another; with no track, a planned
// route; with neither, the waypoints in order. Null if there's nothing to follow.
// GPX is plain enough to read directly, the same on the phone as in tests.
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*(["'])([^"']*)\\1`).exec(tag);
  return m ? m[2] : null;
};
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
const textIn = (xml, tag) => {
  const m = new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${tag}>`).exec(xml);
  return m ? unescape(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim() : '';
};

export function parseGpx(text) {
  if (typeof text !== 'string' || !/<gpx[\s>]/.test(text)) return null;
  const xml = text.replace(/<!--[\s\S]*?-->/g, '');
  const pointsOf = (tag) => {
    const out = [];
    const re = new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${tag}>)`, 'g');
    for (let m; (m = re.exec(xml));) {
      const lat = num(attr(m[1], 'lat')), lng = num(attr(m[1], 'lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      const ele = num(m[2] ? textIn(m[2], 'ele') : '');
      out.push(Number.isFinite(ele) ? [lng, lat, ele] : [lng, lat]);
    }
    return out;
  };
  const points = [pointsOf('trkpt'), pointsOf('rtept'), pointsOf('wpt')].find((list) => list.length >= 2);
  if (!points) return null;
  // The trail's own name, not a point's: from the track or route before its first point.
  const head = (tag) => {
    const m = new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)(?:<(?:\\w+:)?(?:trkseg|trkpt|rtept)\\b|</(?:\\w+:)?${tag}>)`).exec(xml);
    return m ? textIn(m[1], 'name') : '';
  };
  const name = head('trk') || head('rte') || head('metadata') || '';
  // A long recording is thinned evenly, keeping both ends.
  const every = Math.ceil(points.length / MAX_POINTS);
  const thin = every > 1 ? points.filter((_, i) => i % every === 0 || i === points.length - 1) : points;
  return { name: name.slice(0, 80), points: thin };
}

// Heights every STEP_M metres along a line, from the heights its points carry.
export function heightsAlong(points, cum) {
  const known = points.map((p, i) => [cum[i], p[2]]).filter(([, h]) => Number.isFinite(h));
  if (known.length < 2) return null;
  const length = cum[cum.length - 1];
  const n = Math.max(2, Math.round(length / STEP_M) + 1);
  const out = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * length;
    while (k < known.length - 2 && known[k + 1][0] < s) k++;
    const [s0, h0] = known[k], [s1, h1] = known[k + 1];
    const f = s1 > s0 ? Math.max(0, Math.min(1, (s - s0) / (s1 - s0))) : 0;
    out.push(Math.round((h0 + (h1 - h0) * f) * 10) / 10);
  }
  return out;
}

// A trail from a file as a route Pintu can guide along: one stretch, start to
// finish, timed by the slope when the file has heights.
export function routeFromTrack({ name, points }) {
  const coords = points.map(([x, y]) => [x, y]);
  const cum = cumulative(coords);
  const length = cum[cum.length - 1];
  if (!(length > 0)) return null;
  const end = coords.length - 1;
  const time = length / FLAT_MS;
  const street = name ? [name] : undefined;
  const route = {
    id: takeRouteId(),
    coords,
    cum,
    length,
    maneuvers: [
      { type: 1, instruction: '', street_names: street, begin_shape_index: 0, end_shape_index: end, length: length / 1000, time, beginDist: 0, timeFromHere: time, travel_mode: 'pedestrian' },
      { type: 4, instruction: '', begin_shape_index: end, end_shape_index: end, length: 0, time: 0, beginDist: length, timeFromHere: 0, travel_mode: 'pedestrian' },
    ],
    time,
    distanceKm: length / 1000,
    hasToll: false,
    tollKm: 0,
    hasHighway: false,
    hasFerry: false,
    via: name ? [name] : [],
    climb: null,
    heights: heightsAlong(points, cum),
    hiking: true,
    provider: 'gpx',
  };
  if (route.heights) retimeForHiking(route);
  return route;
}

const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

// A hike as a GPX file: its track, with heights where they were known.
export function buildGpx({ name = '', at = Date.now(), points = [] }) {
  const pts = points.map(([lng, lat, h]) => `      <trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}">${Number.isFinite(h) ? `<ele>${Math.round(h)}</ele>` : ''}</trkpt>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Pintu" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${esc(name)}</name><time>${new Date(at).toISOString()}</time></metadata>`,
    `  <trk><name>${esc(name)}</name>`,
    '    <trkseg>',
    ...pts,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
    '',
  ].join('\n');
}
