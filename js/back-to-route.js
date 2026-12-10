// Off the route where there's no signal for a new one: which way the planned
// route is, and how far, so you can find your way back to it, as a compass
// would. Only the part not yet driven counts (with a little behind, in case you
// went past a turn), and the way to it is a straight line: the phone has the
// route and where you are, but not the roads in between.
import { angleDiff, bearing, cumulative, haversine, projectOnSegment } from './geo.js';
import { pointOf } from './compass.js';

const BEHIND_M = 300;

// { distance, s, lng, lat, bearing, point ('N', 'NE' …), side ('ahead', 'left',
// 'right', 'behind', or null when it can't be told which way you're facing) }.
export function wayBack(route, fix, fromS = 0) {
  const coords = route?.coords;
  if (!coords?.length || !fix) return null;
  if (!route.cum || route.cum.length !== coords.length) route.cum = cumulative(coords);
  const cum = route.cum;
  const here = [fix.lng, fix.lat];
  let best = null;
  const min = fromS - BEHIND_M;
  for (let i = 1; i < coords.length; i++) {
    if (cum[i] < min) continue;
    const a = coords[i - 1], b = coords[i], len = cum[i] - cum[i - 1];
    const pr = projectOnSegment(here, a, b);
    let s = cum[i - 1] + len * pr.t, point = pr.point, distance = pr.dist;
    // Not back before the part still to drive.
    if (s < min && len > 0) {
      const k = (min - cum[i - 1]) / len;
      point = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      s = min;
      distance = haversine(here, point);
    }
    if (!best || distance < best.distance) best = { distance, s, point };
  }
  if (!best) return null;
  const toward = bearing(here, best.point);
  return {
    distance: best.distance, s: best.s, lng: best.point[0], lat: best.point[1], bearing: toward, point: pointOf(toward),
    side: sideOf(toward, fix),
  };
}

// Where a bearing is from the way you're going: ahead, behind, left or right.
export function sideOf(toward, fix) {
  if (!Number.isFinite(fix?.heading) || !((fix.speed ?? 0) > 2)) return null;
  const off = angleDiff(toward, fix.heading);
  if (off <= 35) return 'ahead';
  if (off >= 145) return 'behind';
  return ((toward - fix.heading + 360) % 360) < 180 ? 'right' : 'left';
}
