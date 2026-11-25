// Across the sea: somewhere no road goes, like Kota Kinabalu or Jakarta from
// KL. Pintu knows the ferries that really sail between the places a road can't
// join, and plans the way by them: the drive to the terminal, the crossing, and
// on from the other side. Where no ferry goes, it says so plainly, and offers
// the drive to the airport instead.
//
// Small islands with a ferry on the map (Langkawi, Penang's ferry, Pangkor,
// Tioman) aren't this: the route planner takes those ferries itself
// (`ferries.js`). This is for the crossings it can't plan: between Peninsular
// Malaysia, Borneo, Labuan, Batam, Sumatra and Java.
//
// Every ferry here was checked as sailing in 2026. They change, so each says
// where to look the times up, and the list needs looking over each year:
// - Stulang Laut (Johor Bahru) – Batam Centre: several a day, about 2 hours
//   (Dolphin, Indomas, Pintas and others, on redBus in November 2026).
// - HarbourFront (Singapore) – Batam Centre: several a day, about an hour
//   (Majestic Fast Ferry's timetable of May 2026).
// - Batu Ampar (Batam) – Tanjung Priok (Jakarta): PELNI's KM Kelud, once a
//   week, about 32 hours (Metro TV, October 2026).
// - Menumbok – Labuan: car ferries, eight trips a day, about an hour (Bernama,
//   March and April 2026).
// - Bakauheni (Sumatra) – Merak (Java): ASDP's car ferries, day and night,
//   about 2 hours.
// Not running: the KK – Labuan ferry from Jesselton Point (suspended "until
// further notice"); the Melaka – Dumai car ferry (still being planned,
// Bernama, January 2026); any ferry between the peninsula and Sabah or Sarawak.
import { haversine } from './geo.js';

export const MAX_CROSSINGS = 2;
const ROAD = 1.2;                 // roads wind: this much longer than straight
const ROAD_KMH = 80;              // a long drive, highways and towns
const BORDER_S = 90 * 60;         // into or out of Singapore by road
const NEAR_M = 300;               // a leg shorter than this isn't one
export const FLY_AFTER_S = 8 * 3600; // by sea longer than this: flying is offered too

// Rough outlines, [lng, lat], drawn through the sea between each. The first
// that holds a point is where it is; anywhere else, this stays out of the way.
export const REGIONS = [
  { id: 'labuan', poly: [[115.05, 5.13], [115.31, 5.13], [115.31, 5.42], [115.05, 5.42]] },
  { id: 'batam', poly: [[103.85, 1.10], [103.90, 1.18], [104.13, 1.235], [104.19, 1.10], [104.20, 0.95], [104.32, 0.75], [104.32, 0.45], [103.85, 0.45]] },
  // Peninsular Malaysia, Singapore and southern Thailand: one road joins them.
  { id: 'peninsula', poly: [[97.5, 10.5], [105.0, 10.5], [105.0, 1.33], [104.30, 1.31], [104.13, 1.255], [103.90, 1.195], [103.75, 1.17], [103.60, 1.20], [103.45, 1.20], [102.6, 1.6], [102.0, 2.0], [101.5, 2.4], [100.8, 2.9], [100.0, 3.8], [99.5, 4.5], [98.6, 5.5], [97.5, 6.4]] },
  { id: 'sumatra', poly: [[95.0, 6.2], [97.5, 6.4], [98.6, 5.5], [99.5, 4.5], [100.0, 3.8], [100.8, 2.9], [101.5, 2.4], [102.0, 2.0], [102.6, 1.6], [103.15, 1.0], [103.35, 0.0], [103.9, -1.0], [105.08, -2.1], [105.9, -3.1], [106.0, -3.3], [106.0, -5.6], [105.85, -5.95], [104.6, -6.4], [100.0, -3.5], [97.0, -1.0], [95.5, 2.0]] },
  { id: 'java', poly: [[106.0, -5.6], [112.0, -5.3], [114.415, -6.6], [114.415, -9.0], [105.0, -7.6], [104.9, -6.9], [105.85, -5.95]] },
  // Sabah, Sarawak, Brunei and Kalimantan: one island, joined by road.
  { id: 'borneo', poly: [[108.5, -3.3], [108.5, 2.6], [113.0, 4.0], [114.8, 5.4], [116.3, 6.6], [117.0, 7.45], [117.6, 7.0], [119.4, 5.4], [118.9, 4.2], [118.3, 3.0], [119.3, 1.0], [117.8, -1.0], [116.9, -3.5], [116.5, -4.3], [114.6, -4.5], [110.0, -3.5]] },
];

function inside([x, y], poly) {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on;
  }
  return on;
}

const at = (p) => (Array.isArray(p) ? p : [p.lng, p.lat]);
export function regionOf(p) {
  if (!p) return null;
  const pt = at(p);
  if (!pt.every(Number.isFinite)) return null;
  return REGIONS.find((r) => inside(pt, r.poly))?.id || null;
}
// Singapore, from the rest of the peninsula: a border on the way by road.
const SINGAPORE = [[103.58, 1.15], [104.10, 1.15], [104.10, 1.33], [104.06, 1.385], [104.03, 1.435], [103.95, 1.43], [103.87, 1.445], [103.80, 1.462], [103.76, 1.452], [103.71, 1.432], [103.67, 1.385], [103.63, 1.34], [103.58, 1.30]];
export const inSingapore = (p) => inside(at(p), SINGAPORE);

export const TERMINALS = {
  stulang: { name: 'Terminal Feri Stulang Laut', short: 'Stulang Laut', lng: 103.7885, lat: 1.4697, country: 'MY' },
  harbourfront: { name: 'HarbourFront Centre', short: 'HarbourFront', lng: 103.8207, lat: 1.2645, country: 'SG' },
  batamCentre: { name: 'Pelabuhan Batam Centre', short: 'Batam Centre', lng: 104.0527, lat: 1.1290, country: 'ID' },
  batuAmpar: { name: 'Pelabuhan Batu Ampar', short: 'Batu Ampar', lng: 104.0110, lat: 1.1680, country: 'ID' },
  priok: { name: 'Pelabuhan Tanjung Priok', short: 'Tanjung Priok', lng: 106.8830, lat: -6.1050, country: 'ID' },
  menumbok: { name: 'Terminal Feri Menumbok', short: 'Menumbok', lng: 115.3590, lat: 5.3085, country: 'MY' },
  labuan: { name: 'Terminal Feri Ro-Ro Labuan', short: 'Labuan Ro-Ro', lng: 115.2460, lat: 5.2805, country: 'MY' },
  bakauheni: { name: 'Pelabuhan Bakauheni', short: 'Bakauheni', lng: 105.7520, lat: -5.8706, country: 'ID' },
  merak: { name: 'Pelabuhan Merak', short: 'Merak', lng: 106.0045, lat: -5.9284, country: 'ID' },
};
for (const t of Object.values(TERMINALS)) t.region = regionOf(t);

// `cars`: your car can come too. `often`: how often it sails (a word in
// i18n). `via`: points at sea, only to draw the crossing.
export const FERRIES = [
  { id: 'stulang-batam', a: 'stulang', b: 'batamCentre', cars: false, mins: 120, often: 'daily', by: 'Stulang Laut – Batam Centre', via: [[103.92, 1.445], [104.03, 1.425], [104.11, 1.36], [104.09, 1.22]] },
  { id: 'harbourfront-batam', a: 'harbourfront', b: 'batamCentre', cars: false, mins: 60, often: 'daily', by: 'HarbourFront – Batam Centre', via: [[103.86, 1.24], [103.98, 1.21], [104.04, 1.16]] },
  { id: 'kelud', a: 'batuAmpar', b: 'priok', cars: false, mins: 32 * 60, often: 'weekly', by: 'PELNI KM Kelud', link: 'https://www.pelni.co.id/', via: [[104.75, 0.2], [105.9, -1.3], [107.15, -2.6], [107.0, -5.2]] },
  { id: 'menumbok-labuan', a: 'menumbok', b: 'labuan', cars: true, mins: 60, often: 'daily', by: 'Menumbok – Labuan RoRo' },
  { id: 'bakauheni-merak', a: 'bakauheni', b: 'merak', cars: true, mins: 120, often: 'allDay', by: 'Bakauheni – Merak', link: 'https://ferizy.com/' },
];

// Why there's no ferry between two places (a word in i18n), and what else is
// worth knowing about the way there.
const key = (a, b) => [a, b].sort().join('|');
const GAPS = {
  [key('peninsula', 'borneo')]: 'seaGapBorneo',
  [key('peninsula', 'labuan')]: 'seaGapBorneo',
  [key('peninsula', 'sumatra')]: 'seaGapSumatra',
  [key('batam', 'sumatra')]: 'seaGapSumatra',
};
const NOTES = {
  [key('borneo', 'labuan')]: 'seaNoteKk',
};

// The airports worth driving to, for flying where no ferry goes.
export const AIRPORTS = [
  { code: 'KUL', name: 'KLIA', lng: 101.7072, lat: 2.7456 },
  { code: 'PEN', name: 'Penang International Airport', lng: 100.2770, lat: 5.2971 },
  { code: 'JHB', name: 'Senai International Airport', lng: 103.6696, lat: 1.6413 },
  { code: 'KBR', name: 'Sultan Ismail Petra Airport', lng: 102.2930, lat: 6.1669 },
  { code: 'TGG', name: 'Sultan Mahmud Airport', lng: 103.1030, lat: 5.3826 },
  { code: 'KUA', name: 'Sultan Haji Ahmad Shah Airport', lng: 103.2094, lat: 3.7754 },
  { code: 'AOR', name: 'Sultan Abdul Halim Airport', lng: 100.3981, lat: 6.1897 },
  { code: 'IPH', name: 'Sultan Azlan Shah Airport', lng: 101.0920, lat: 4.5680 },
  { code: 'LGK', name: 'Langkawi International Airport', lng: 99.7287, lat: 6.3297 },
  { code: 'SIN', name: 'Changi Airport', lng: 103.9915, lat: 1.3644 },
  { code: 'BKI', name: 'Kota Kinabalu International Airport', lng: 116.0510, lat: 5.9372 },
  { code: 'KCH', name: 'Kuching International Airport', lng: 110.3470, lat: 1.4847 },
  { code: 'MYY', name: 'Miri Airport', lng: 113.9870, lat: 4.3220 },
  { code: 'SBW', name: 'Sibu Airport', lng: 111.9853, lat: 2.2616 },
  { code: 'BTU', name: 'Bintulu Airport', lng: 113.0200, lat: 3.1239 },
  { code: 'SDK', name: 'Sandakan Airport', lng: 118.0590, lat: 5.9009 },
  { code: 'TWU', name: 'Tawau Airport', lng: 118.1280, lat: 4.3202 },
  { code: 'LBU', name: 'Labuan Airport', lng: 115.2500, lat: 5.3007 },
  { code: 'BWN', name: 'Brunei International Airport', lng: 114.9284, lat: 4.9442 },
  { code: 'PNK', name: 'Supadio Airport', lng: 109.4039, lat: -0.1507 },
  { code: 'BPN', name: 'Sepinggan Airport', lng: 116.8945, lat: -1.2683 },
  { code: 'CGK', name: 'Soekarno–Hatta Airport', lng: 106.6559, lat: -6.1256 },
  { code: 'SUB', name: 'Juanda Airport', lng: 112.7868, lat: -7.3798 },
  { code: 'YIA', name: 'Yogyakarta International Airport', lng: 110.0570, lat: -7.9006 },
  { code: 'KNO', name: 'Kualanamu Airport', lng: 98.8853, lat: 3.6422 },
  { code: 'PKU', name: 'Sultan Syarif Kasim II Airport', lng: 101.4445, lat: 0.4608 },
  { code: 'PDG', name: 'Minangkabau Airport', lng: 100.2809, lat: -0.7869 },
  { code: 'PLM', name: 'Sultan Mahmud Badaruddin II Airport', lng: 104.6999, lat: -2.8983 },
  { code: 'BTH', name: 'Hang Nadim Airport', lng: 104.1190, lat: 1.1210 },
];
for (const a of AIRPORTS) a.region = regionOf(a);

export function nearestAirport(p, region = regionOf(p)) {
  let best = null, bestM = Infinity;
  for (const a of AIRPORTS) {
    if (a.region !== region) continue;
    const m = haversine(at(p), [a.lng, a.lat]);
    if (m < bestM) { best = a; bestM = m; }
  }
  return best;
}

// A flight search, as a link: where to look, not flights Pintu shows.
export const flightsLink = (a, b) => `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${a.code} to ${b.code}`)}`;

// Every way across, ferry by ferry: [{ ferry, from, to }], at most `max`.
export function crossings(a, b, max = MAX_CROSSINGS) {
  const out = [];
  const walk = (region, used, seen) => {
    if (region === b) { out.push(used); return; }
    if (used.length >= max) return;
    for (const f of FERRIES) {
      for (const [x, y] of [[f.a, f.b], [f.b, f.a]]) {
        if (TERMINALS[x].region !== region || seen.has(TERMINALS[y].region)) continue;
        walk(TERMINALS[y].region, [...used, { ferry: f, from: x, to: y }], new Set([...seen, TERMINALS[y].region]));
      }
    }
  };
  walk(a, [], new Set([a]));
  return out;
}

// The way by one of them, leg by leg: on the road (with your car, or by taxi
// or bus once a ferry that takes only people has left it behind), then over
// the water. `s` is a rough time for each, and `score` the whole with the
// border by road counted.
function legsBy(from, to, hops) {
  const legs = [];
  let score = 0, here = from, withCar = true;
  const road = (a, b, last) => {
    const m = haversine(at(a), at(b)) * ROAD;
    if (m < NEAR_M) return;
    const s = (m / 1000 / ROAD_KMH) * 3600;
    legs.push({ kind: 'road', from: a, to: b, km: m / 1000, s, car: withCar, last });
    score += s + (inSingapore(a) !== inSingapore(b) ? BORDER_S : 0);
  };
  for (const h of hops) {
    const a = TERMINALS[h.from], b = TERMINALS[h.to];
    road(here, a, false);
    // A ferry for people only: the car stays parked at the terminal.
    legs.push({ kind: 'ferry', ferry: h.ferry, from: a, to: b, s: h.ferry.mins * 60, park: withCar && !h.ferry.cars, abroad: a.country !== b.country, back: h.from === h.ferry.b });
    score += h.ferry.mins * 60;
    if (!h.ferry.cars) withCar = false;
    here = b;
  }
  road(here, to, true);
  return { legs, score, s: legs.reduce((n, l) => n + l.s, 0) };
}

// The way across the sea from one place to another, or null when a road goes
// there (or Pintu doesn't know the place's island). Either
// { legs, s, fly, note } with the ferries in it, or { gap, fly } with none.
export function seaPlan(from, to) {
  const a = regionOf(from), b = regionOf(to);   // nowhere, or somewhere unknown: no plan
  if (!a || !b || a === b) return null;
  const ways = crossings(a, b).map((hops) => legsBy(from, to, hops)).sort((x, y) => x.score - y.score);
  const best = ways[0];
  // Flying, where no ferry goes or the way by sea takes most of a day.
  const fromAir = nearestAirport(from, a), toAir = nearestAirport(to, b);
  const fly = (!best || best.s > FLY_AFTER_S) && fromAir && toAir && fromAir.code !== toAir.code
    ? { from: fromAir, to: toAir, link: flightsLink(fromAir, toAir) } : null;
  const note = NOTES[key(a, b)] || null;
  if (best) return { from: a, to: b, legs: best.legs, s: best.s, fly, note };
  return { from: a, to: b, legs: null, gap: GAPS[key(a, b)] || 'seaGap', fly, note };
}

// A time worth giving for a guess: to five minutes, ten, or the hour.
export function rough(s) {
  const m = s / 60;
  const step = m < 60 ? 5 : m < 300 ? 10 : 60;
  return Math.max(step, Math.round(m / step) * step) * 60;
}

// The way on the map: the roads as dotted straight lines (the route itself
// comes when you go), the crossings in sea blue.
export const SEA_BLUE = '#2F80ED';
const ROAD_GREY = '#5f6b7a';
export function seaFeatures(plan) {
  const features = [];
  for (const l of plan?.legs || []) {
    const line = [at(l.from), ...(l.kind === 'ferry' ? (l.back ? [...(l.ferry.via || [])].reverse() : l.ferry.via || []) : []), at(l.to)];
    features.push({ type: 'Feature', properties: { c: l.kind === 'ferry' ? SEA_BLUE : ROAD_GREY, walk: l.kind === 'road' }, geometry: { type: 'LineString', coordinates: line } });
    if (l.kind === 'ferry') {
      for (const p of [l.from, l.to]) features.push({ type: 'Feature', properties: { c: SEA_BLUE, stop: true }, geometry: { type: 'Point', coordinates: at(p) } });
    }
  }
  return { type: 'FeatureCollection', features };
}
export const seaCoords = (plan) => seaFeatures(plan).features.flatMap((f) => (f.geometry.type === 'Point' ? [f.geometry.coordinates] : f.geometry.coordinates));
