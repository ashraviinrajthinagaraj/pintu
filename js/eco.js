// Which way uses the least petrol (or charge). The fastest way isn't always the
// thriftiest: a highway at 110 pushes a lot of air, a town road stops and starts
// at every junction, a jam burns fuel going nowhere, and a hill has to be climbed.
// Each route is costed from those (speed along every stretch, the turns where you
// slow right down, the time lost in traffic, and the climbs, from the heights
// the routing server sends), then scaled so ordinary mixed driving costs what
// the car's own figure says.

const G = 9.81;
const AIR = 1.2;             // kg/m³
const PETROL_J_PER_L = 34.2e6;
const KWH_J = 3.6e6;

// What each kind of vehicle is like, near enough.
const BODY_KG = { hatchback: 1150, sedan: 1350, suv: 1750, mpv: 1700, pickup: 2050 };
const SHAPE = {
  car: { kg: 1350, cda: 0.68, rolling: 0.012, idleW: 6500, idleEvW: 400 },
  motorcycle: { kg: 260, cda: 0.45, rolling: 0.018, idleW: 2200, idleEvW: 150 },
};
// Engine (or motor) efficiency, and how much of braking or coming downhill is won back.
const DRIVE = {
  petrol: { eff: 0.25, perJ: 1 / PETROL_J_PER_L, regen: 0 },
  ev: { eff: 0.85, perJ: 1 / KWH_J, regen: 0.6 },
};

// Turns that mean slowing almost to a stop, and starting again.
const SLOW_TYPES = new Set([9, 10, 11, 12, 13, 14, 15, 16, 26, 27]);
// A junction counted on the way too: a turn off a busy road usually waits for a gap.
const STOP_SPEED_KPH = 45;

function profile(vehicle, mode) {
  const shape = SHAPE[mode === 'motorcycle' ? 'motorcycle' : 'car'];
  const kg = mode === 'motorcycle' ? shape.kg : (BODY_KG[vehicle?.body] || shape.kg) + 75;
  const ev = vehicle?.kind === 'ev';
  const drive = ev ? DRIVE.ev : DRIVE.petrol;
  // Fuel burnt (or charge drawn) just by being switched on, per second.
  return { ...shape, kg, ...drive, idleW: ev ? shape.idleEvW : shape.idleW };
}

// Energy at the wheels and in the engine for one stretch, in joules of fuel.
function stretchJ(p, metres, seconds) {
  if (!(metres > 0)) return 0;
  const v = Math.max(1.5, metres / Math.max(seconds, 1));          // m/s
  const rolling = p.rolling * p.kg * G * metres;
  const air = 0.5 * AIR * p.cda * v * v * metres;
  return (rolling + air) / p.eff + p.idleW * (metres / v);
}

// Getting back up to speed after slowing for a turn.
function stopJ(p, kph) {
  const v = Math.min(kph, 60) / 3.6;
  return ((0.5 * p.kg * v * v) / p.eff) * (1 - p.regen);
}

// Up and down, from heights every so many metres: small wobbles in the height
// data are ignored, so only real climbs count.
export function climbOf(heights, step = 5) {
  if (!heights?.length) return { up: 0, down: 0 };
  let up = 0, down = 0, base = heights[0];
  for (const h of heights) {
    if (!Number.isFinite(h)) continue;
    if (h - base >= step) { up += h - base; base = h; } else if (base - h >= step) { down += base - h; base = h; }
  }
  return { up: Math.round(up), down: Math.round(down) };
}

// Fuel for a route in the model's own units (joules of fuel), before scaling to the car.
export function routeJoules(route, p) {
  let j = 0;
  const ms = route?.maneuvers || [];
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const metres = (m.length || 0) * 1000;
    j += stretchJ(p, metres, m.time || 0);
    if (i > 0 && SLOW_TYPES.has(m.type)) {
      const kph = metres > 0 && m.time > 0 ? (metres / m.time) * 3.6 : STOP_SPEED_KPH;
      j += stopJ(p, Math.max(kph, STOP_SPEED_KPH));
    }
  }
  // No turn-by-turn detail: the whole way at its average speed.
  if (!ms.length && route?.length) j += stretchJ(p, route.length, route.time || route.length / 13);
  // Traffic lights on the way: about half the time, a stop.
  if (route?.lights) j += route.lights * 0.5 * stopJ(p, 50);
  // Crawling in a jam: the engine runs, the car stops and starts.
  const jam = route?.traffic?.delay || 0;
  if (jam > 0) j += (p.idleW * jam) + stopJ(p, 25) * (jam / 60);
  // Climbing, less what's won back coming down (none, for petrol).
  const climb = route?.climb;
  if (climb) j += (p.kg * G * climb.up) / p.eff - p.kg * G * climb.down * p.regen * 0.5;
  return Math.max(0, j);
}

// The same model over ordinary mixed driving: town with junctions, suburbs, highway.
function referencePerKm(p) {
  const town = stretchJ(p, 1000, 1000 / (28 / 3.6)) + 1.2 * stopJ(p, 40);
  const suburb = stretchJ(p, 1000, 1000 / (60 / 3.6)) + 0.3 * stopJ(p, 60);
  const highway = stretchJ(p, 1000, 1000 / (100 / 3.6));
  return (town + suburb + highway) / 3;
}

// How much more (above 1) or less (below 1) fuel than the car's own figure says
// for this route's distance. Kept within reason, whatever the route.
export function fuelFactor(route, vehicle, mode = 'car') {
  const km = route?.distanceKm ?? (route?.length || 0) / 1000;
  if (!(km > 0)) return 1;
  const p = profile(vehicle, mode);
  const f = routeJoules(route, p) / (referencePerKm(p) * km);
  return Math.min(2.5, Math.max(0.6, f));
}

// The route of several that uses least, and by how much against the fastest:
// { index, share (0..1 saved against the fastest), factors } or null when it's
// the fastest anyway, or the difference is too small to matter.
export const MIN_SHARE = 0.03;
export function thriftiest(routes, vehicle, mode = 'car', timeOf = (r) => r.time) {
  if (!routes || routes.length < 2) return null;
  const factors = routes.map((r) => fuelFactor(r, vehicle, mode));
  const use = routes.map((r, i) => factors[i] * (r.distanceKm ?? r.length / 1000));
  let best = 0, fastest = 0;
  for (let i = 1; i < routes.length; i++) {
    if (use[i] < use[best]) best = i;
    if (timeOf(routes[i]) < timeOf(routes[fastest])) fastest = i;
  }
  // Clearly less than every other way, or it's not worth a mark.
  const next = Math.min(...use.filter((_, i) => i !== best));
  if (next - use[best] < use[best] * MIN_SHARE) return null;
  const share = best === fastest ? 0 : 1 - use[best] / use[fastest];
  return { index: best, fastest: best === fastest, share, factors };
}
