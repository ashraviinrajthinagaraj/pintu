// Which side of the road traffic keeps to, along a route. Malaysia, Singapore,
// Brunei and Thailand keep left; Laos, Cambodia, Myanmar, Vietnam and most of
// the world keep right. Where a route goes over from one to the other (at the
// Friendship Bridge into Laos, say) it's said before and at the border, and on
// the far side the R&Rs you can turn into, the turns that cross the traffic and
// a new driver's reminders are the other way round.
//
// The countries that keep left come from data/sides.json (see
// scripts/sides-data.mjs), asked for only when a route leaves Malaysia,
// Singapore and Brunei, which all keep left.
import { keptCover } from './kept-area.js';

const URL_ = './data/sides.json';
const LOOK_EVERY_M = 2000;
const NOISE_M = 5000;      // a stretch shorter than this, on an outline drawn to a kilometre, is the other side's
const NEAR = 0.03;          // about 3 km: a coast road, a bridge, a border drawn roughly

let loading = null;
export function loadSides({ fetchImpl = (...a) => fetch(...a) } = {}) {
  loading ||= fetchImpl(URL_)
    .then((res) => {
      if (!res.ok) throw new Error(`sides ${res.status}`);
      return res.json();
    })
    .then((json) => {
      const shapes = (json?.outlines || json?.shapes || []).map(({ cc, side, rings }) => ({
        cc,
        side: side === 'right' ? 'right' : 'left',
        rings: (rings || []).filter((r) => r.length >= 8).map((r) => {
          let w = 180, s = 90, e = -180, n = -90;
          for (let i = 0; i < r.length; i += 2) { w = Math.min(w, r[i]); e = Math.max(e, r[i]); s = Math.min(s, r[i + 1]); n = Math.max(n, r[i + 1]); }
          return { r, box: [w, s, e, n] };
        }),
      }));
      if (!shapes.length) throw new Error('no outlines');
      return shapes;
    })
    .catch((err) => { loading = null; throw err; });
  return loading;
}
export const forgetSides = () => { loading = null; };

function inRings(rings, lng, lat) {
  let inside = false;
  for (const { r, box: [w, s, e, n] } of rings) {
    if (lng < w || lng > e || lat < s || lat > n) continue;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

// The country keeping left that this point is in (or within about 3 km of,
// for a coast road or a bridge), or null. Within a country keeping right, null.
export function leftCountryAt(shapes, lng, lat) {
  const inside = shapes.find((sh) => inRings(sh.rings, lng, lat));
  if (inside) return inside.side === 'left' ? inside.cc : null;
  for (const p of [[NEAR, 0], [-NEAR, 0], [0, NEAR], [0, -NEAR]]) {
    const hit = shapes.find((sh) => sh.side === 'left' && inRings(sh.rings, lng + p[0], lat + p[1]));
    if (hit) return hit.cc;
  }
  return null;
}

// Each stretch of the route by the side traffic keeps to: [{ from, to, side }]
// in metres along it. `covered` is keptCover's test (Malaysia, Singapore and
// Brunei, all keeping left, without the outlines).
export function routeSides(route, shapes, covered) {
  const { coords, cum } = route;
  const looks = [];
  let next = 0;
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] < next && i !== coords.length - 1) continue;
    next = cum[i] + LOOK_EVERY_M;
    const [lng, lat] = coords[i];
    looks.push({ s: cum[i], side: covered?.(lng, lat) || leftCountryAt(shapes, lng, lat) ? 'left' : 'right' });
  }
  const spans = [];
  for (const { s, side } of looks) {
    const last = spans.at(-1);
    if (last && last.side === side) last.to = s;
    else spans.push({ from: last ? last.to : 0, to: s, side });
  }
  if (spans.length) spans.at(-1).to = route.length;
  // A short stretch either way is the outline's roughness, not a border.
  for (let i = 1; i < spans.length - 1; i++) {
    if (spans[i].to - spans[i].from < NOISE_M && spans[i - 1].side === spans[i + 1].side) {
      spans[i - 1].to = spans[i + 1].to;
      spans.splice(i, 2);
      i--;
    }
  }
  return spans;
}

// The side traffic keeps to at `s` along the route: 'left' unless known otherwise.
export function sideAt(route, s) {
  const spans = route?.sides;
  if (!spans?.length) return 'left';
  return (spans.find((x) => s >= x.from && s < x.to) || spans.at(-1)).side;
}

// The far side of the road at `s`: what's on it is for the traffic the other way.
export const farSide = (route, s) => (sideAt(route, s) === 'left' ? 'right' : 'left');

// Where the route goes over from one side to the other: [{ s, side }].
export const sideChanges = (route) => (route?.sides || []).slice(1).map((x) => ({ s: x.from, side: x.side }));

// Works out route.sides, once: at once for a route within Malaysia, Singapore and
// Brunei; otherwise from the outlines. Resolves to the spans, or null if they
// can't be had (then it's taken as keeping left all the way, as before).
export async function findSides(route, { fetchImpl } = {}) {
  if (route.sides) return route.sides;
  const covered = await keptCover(fetchImpl ? { fetchImpl } : {}).catch(() => null);
  const { coords } = route;
  const step = Math.max(1, Math.floor(coords.length / 400));
  const home = covered && coords.every(([lng, lat], i) => i % step !== 0 || covered(lng, lat));
  if (home) return (route.sides = [{ from: 0, to: route.length, side: 'left' }]);
  const shapes = await loadSides(fetchImpl ? { fetchImpl } : {}).catch(() => null);
  if (!shapes) return null;
  return (route.sides = routeSides(route, shapes, covered));
}

// Said before the place where the side changes, and at it: { change, kind: 'before' | 'now', ahead }.
const BEFORE_M = 20000;
const NOW_M = 400;
export function sideAhead(route, s) {
  for (const change of sideChanges(route)) {
    const ahead = change.s - s;
    if (ahead < -1500) continue;
    if (ahead <= NOW_M) return { change, kind: 'now', ahead: Math.max(0, ahead) };
    if (ahead <= BEFORE_M) return { change, kind: 'before', ahead };
    return null;
  }
  return null;
}
