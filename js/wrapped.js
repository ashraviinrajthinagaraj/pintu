// A year with Pintu: how far, how long, where, and how smoothly, from the lines
// the monthly summary keeps (js/trips.js). All of it worked out on the phone.
// Those lines go after 13 months, so a year that's over is kept as its summary
// (`pintu.wrapped`), a few hundred characters a year.
import { stateAt } from './states.js';

export const NSE_KM = 772;          // the North–South Expressway, Bukit Kayu Hitam to Johor Bahru
export const EARTH_KM = 40075;
export const MIN_TRIPS = 5;         // fewer than this isn't a year worth telling
const TOP_PLACES = 5;
const MAX_POINTS = 300;
const SMOOTH_MIN = 3;               // marked drives a month needs to be the smoothest

const round1 = (v) => Math.round(v * 10) / 10;

// Where a trip ended: its own record, or a place of the same name the phone knows.
function endOf(t, known) {
  if (Array.isArray(t.e) && t.e.length === 2) return t.e;
  const p = t.to ? known.get(t.to) : null;
  return p ? [p.lng, p.lat] : null;
}

export function yearSummary(trips, year, { states = null, known = [] } = {}) {
  const these = (trips || []).filter((t) => new Date(t.at).getFullYear() === year);
  if (!these.length) return null;
  const knownBy = new Map(known.filter((p) => p?.name && Number.isFinite(p.lng) && Number.isFinite(p.lat)).map((p) => [p.name, p]));
  const months = Array.from({ length: 12 }, () => ({ km: 0, trips: 0, marks: 0, marked: 0 }));
  const places = new Map(), towns = new Map(), stateSet = new Set(), points = new Map();
  const hours = Array(24).fill(0), weekdays = Array(7).fill(0), days = new Set();
  let km = 0, seconds = 0, slow = 0, cost = 0, costed = 0, workKm = 0, longest = null;

  for (const t of these) {
    const end = new Date(t.at);
    const start = new Date(t.at - (t.s || 0) * 1000);
    const m = months[end.getMonth()];
    m.km += t.km;
    m.trips++;
    if (Number.isFinite(t.sc)) { m.marks += t.sc; m.marked++; }
    km += t.km;
    seconds += t.s || 0;
    slow += t.slow || 0;
    if (t.cost != null) { cost += t.cost; costed++; }
    if (t.w) workKm += t.km;
    if (!longest || t.km > longest.km) longest = { km: t.km, to: t.to || '', at: t.at };
    if (t.to) places.set(t.to, (places.get(t.to) || 0) + 1);
    if (t.tw) towns.set(t.tw, (towns.get(t.tw) || 0) + 1);
    for (const s of t.st || []) stateSet.add(s);
    hours[start.getHours()]++;
    weekdays[start.getDay()]++;
    days.add(`${end.getMonth()}-${end.getDate()}`);
    const e = endOf(t, knownBy);
    if (e) {
      const key = `${e[0].toFixed(2)},${e[1].toFixed(2)}`;
      const p = points.get(key) || { lng: Math.round(e[0] * 100) / 100, lat: Math.round(e[1] * 100) / 100, n: 0 };
      p.n++;
      points.set(key, p);
      if (states && !t.st?.length) {
        const s = stateAt(states, e[0], e[1]);
        if (s) stateSet.add(s);
      }
    }
  }

  const byCount = (map) => [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const busiest = months.reduce((best, m, i) => (m.km > (best?.km ?? 0) ? { month: i, km: round1(m.km) } : best), null);
  let smoothest = null;
  months.forEach((m, i) => {
    if (m.marked < SMOOTH_MIN) return;
    const score = Math.round(m.marks / m.marked);
    if (!smoothest || score > smoothest.score) smoothest = { month: i, score, trips: m.marked };
  });
  const most = (list) => list.reduce((best, n, i) => (n > list[best] ? i : best), 0);

  return {
    year,
    trips: these.length,
    days: days.size,
    km: round1(km),
    seconds: Math.round(seconds),
    slow: Math.round(slow),
    cost: costed ? Math.round(cost) : null,
    costAll: costed === these.length,
    workKm: round1(workKm),
    longest,
    busiest,
    smoothest,
    places: byCount(places).filter((p) => p.count >= 2).slice(0, TOP_PLACES),
    towns: byCount(towns).map((x) => x.name),
    states: [...stateSet].sort(),
    points: [...points.values()].sort((a, b) => b.n - a.n).slice(0, MAX_POINTS).map((p) => [p.lng, p.lat, p.n]),
    monthKm: months.map((m) => round1(m.km)),
    hour: most(hours),
    weekday: most(weekdays),
  };
}

// Years that are over and have trips: their summaries, to keep once the lines
// behind them have gone. A year already kept is replaced only by one counting
// at least as many trips (lines drop off a month at a time). Null when nothing changed.
export function keepYears(trips, saved, now = Date.now(), opts = {}) {
  const thisYear = new Date(now).getFullYear();
  const years = new Set((trips || []).map((t) => new Date(t.at).getFullYear()).filter((y) => y < thisYear));
  const out = { ...(saved || {}) };
  let changed = false;
  for (const y of years) {
    const sum = yearSummary(trips, y, opts);
    if (!sum || sum.trips < MIN_TRIPS) continue;
    const had = out[y];
    if (had && had.trips > sum.trips) continue;
    if (had && JSON.stringify(had) === JSON.stringify(sum)) continue;
    out[y] = sum;
    changed = true;
  }
  return changed ? out : null;
}

// The years there's something to tell, newest first: this one (so far) when it
// has enough trips, and the ones kept.
export function yearsToTell(trips, saved, now = Date.now()) {
  const thisYear = new Date(now).getFullYear();
  const years = new Set(Object.keys(saved || {}).map(Number).filter((y) => Number.isFinite(y) && y < thisYear));
  const count = (y) => (trips || []).filter((t) => new Date(t.at).getFullYear() === y).length;
  if (count(thisYear) >= MIN_TRIPS) years.add(thisYear);
  if (count(thisYear - 1) >= MIN_TRIPS) years.add(thisYear - 1);
  return [...years].sort((a, b) => b - a);
}

// How far that is, in terms anyone in Malaysia knows: the North–South
// Expressway end to end, or the world round.
export function farAs(km) {
  if (km >= EARTH_KM) return { kind: 'earth', n: round1(km / EARTH_KM) };
  if (km >= NSE_KM) return { kind: 'nse', n: round1(km / NSE_KM) };
  return { kind: 'nsePart', pct: Math.max(1, Math.round((100 * km) / NSE_KM)) };
}

// The states drawn as an SVG, lit where you drove, with a dot where you went.
// Only the peninsula, unless the year went to Sabah, Sarawak or Labuan.
const BORNEO = new Set(['Sabah', 'Sarawak', 'Labuan']);
const PENINSULA = [99.55, 1.2, 104.65, 6.8];
const COUNTRY = [99.55, 0.75, 119.35, 7.45];
export function mapOf(states, { lit = [], points = [] } = {}, width = 1000) {
  const east = lit.some((n) => BORNEO.has(n)) || points.some(([lng]) => lng > 108);
  const [w, s, e, n] = east ? COUNTRY : PENINSULA;
  const k = Math.cos(((s + n) / 2) * (Math.PI / 180));
  const scale = width / ((e - w) * k);
  const height = Math.round((n - s) * scale);
  const xy = ([lng, lat]) => [((lng - w) * k * scale).toFixed(1), ((n - lat) * scale).toFixed(1)];
  const litSet = new Set(lit);
  const shapes = [];
  for (const f of states || []) {
    const name = f.properties?.name;
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
    if (!east && BORNEO.has(name)) continue;
    const d = polys.map((rings) => rings.map((ring) => `M${ring.map((p) => xy(p).join(' ')).join('L')}Z`).join('')).join('');
    shapes.push({ name, d, lit: litSet.has(name) });
  }
  const most = Math.max(1, ...points.map((p) => p[2]));
  const dots = points
    .filter(([lng, lat]) => lng >= w && lng <= e && lat >= s && lat <= n)
    .map(([lng, lat, c]) => { const [x, y] = xy([lng, lat]); return { x: Number(x), y: Number(y), r: Math.round((14 + 14 * Math.sqrt(c / most)) * (width / 1000) * 10) / 10 }; });
  return { width, height, shapes, dots };
}
