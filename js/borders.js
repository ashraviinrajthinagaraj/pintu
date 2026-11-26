// Over a land border: into Thailand, Brunei, Indonesian Borneo or Singapore.
// Where the route leaves Malaysia (by Malaysia's states, data/states.json) and
// at which checkpoint, when it's open, whether you'd get there in time, the
// papers the car and you need, and what's different on the other side.
//
// The checkpoints' hours are as published (Malaysia–Thailand: 2025, with the
// new Bukit Kayu Hitam road from July 2026; Brunei's control posts: 6 am to
// 10 pm, from March 2026). They change on festive days, so Pintu always says
// to check. What each country asks of a Malaysian car:
// - Thailand (Motorist, August 2026): passport; the Thailand Digital Arrival
//   Card, filled in within three days before; Thai compulsory car insurance;
//   the car's registration; a letter from the owner if it isn't yours; the
//   customs paper given at the border, kept until you leave.
// - Brunei: a tank at least three-quarters full, or no entry (from 1 April
//   2026); third-party insurance, as for every car in Brunei (BDCB).
// - Indonesia, by Kalimantan (BNPP): passport, IC, the car's papers, a vehicle
//   declaration to customs; foreign cars may go only within West Kalimantan.
import { pointAt } from './motion.js';
import { haversine } from './geo.js';
import { stateAt } from './states.js';

const STEP_M = 1000;
const MAX_SAMPLES = 800;
const OUT_M = 6000;            // this far outside Malaysia's states: abroad, not a coast
const NEAR_M = 15000;          // the checkpoint for a crossing is within this
export const SAY_BEFORE_M = 20000;

// [name, the other side, country, lng, lat, opens, closes] (hours, on the 24-hour clock).
const LIST = [
  ['Bukit Kayu Hitam', 'Sadao', 'TH', 100.4170, 6.5130, 6, 24],
  ['Durian Burung', 'Ban Prakob', 'TH', 100.7300, 6.3700, 8, 18],
  ['Pengkalan Hulu', 'Betong', 'TH', 101.0300, 5.7300, 6, 23],
  ['Padang Besar', 'Padang Besar', 'TH', 100.3200, 6.6600, 6, 22],
  ['Wang Kelian', 'Wang Prachan', 'TH', 100.1800, 6.6800, 8, 19],
  ['Rantau Panjang', 'Sungai Golok', 'TH', 101.9800, 6.0200, 6, 22],
  ['Pengkalan Kubor', 'Tak Bai', 'TH', 102.0900, 6.2200, 6, 19],
  ['Bukit Bunga', 'Ban Buketa', 'TH', 101.8300, 5.8600, 6, 19],
  ['Sungai Tujoh', 'Kuala Belait', 'BN', 114.0700, 4.5850, 6, 22],
  ['Tedungan', 'Kuala Lurah', 'BN', 114.9300, 4.7500, 6, 22],
  ['Pandaruan', 'Puni', 'BN', 115.0500, 4.6700, 6, 22],
  ['Mengkalap', 'Labu', 'BN', 115.3000, 4.8700, 6, 22],
  ['Tebedu', 'Entikong', 'ID', 110.3600, 0.9900, null, null],
  ['Biawak', 'Aruk', 'ID', 109.6600, 1.7300, null, null],
  ['Lubok Antu', 'Badau', 'ID', 111.8500, 1.0400, null, null],
  ['Woodlands', 'Johor Bahru', 'SG', 103.7690, 1.4455, 0, 24],
  ['Tuas', 'Tanjung Kupang', 'SG', 103.6330, 1.3480, 0, 24],
];
export const BORDERS = LIST.map(([name, other, to, lng, lat, opens, closes]) => ({ name, other, to, lng, lat, hours: opens == null ? null : [opens, closes] }));

// What's different on the other side, and what to bring.
export const COUNTRIES = {
  TH: { side: 'left', police: '191', ambulance: '1669', papers: ['passport', 'tdac', 'thInsurance', 'registration', 'authority'], notes: ['thCustoms'] },
  BN: { side: 'left', police: '993', ambulance: '991', papers: ['passport', 'bnInsurance', 'registration'], notes: ['bnTank'] },
  ID: { side: 'left', police: '110', ambulance: '119', papers: ['passport', 'ic', 'registration', 'vhd'], notes: ['idKalbar'] },
  SG: { side: 'left', police: '999', ambulance: '995', papers: [], notes: [] },
};

// The road rules that differ, for a Malaysian driver, where they're known well
// enough to say. Thailand: the Tourism Authority of Thailand's "Driving in
// Thailand" (2024) (on the left, seat belts, helmets, an ASEAN licence
// accepted); motorist.my's 2026 guide (an IDP for Customs); the speed limits as
// Wikipedia's "Speed limits in Thailand" sets them out. Singapore: LTA, "Driving
// rules and regulations" (50 km/h unless signed; 30 or 40 in Silver Zones).
export const RULES = {
  TH: { list: ['thSpeed', 'thTowns', 'thLicence', 'thBelts'] },
  SG: { list: ['sgSpeed', 'sgSilver'] },
};

// Where the route leaves Malaysia, and where it comes back: [{ border, s, into }]
// (`into` the country, or 'MY' coming home). A stretch outside the states that's
// short (a bridge, a simplified coast) or nowhere near a checkpoint isn't one.
export function crossingsOn(route, states) {
  if (!route?.coords?.length || !states?.length) return [];
  const n = Math.min(MAX_SAMPLES, Math.max(2, Math.ceil(route.length / STEP_M) + 1));
  const samples = [];
  for (let i = 0; i < n; i++) {
    const s = (route.length * i) / (n - 1);
    const [lng, lat] = pointAt(route, s);
    samples.push({ s, lng, lat, home: !!stateAt(states, lng, lat) });
  }
  const out = [];
  let i = 0;
  while (i < samples.length) {
    if (samples[i].home) { i++; continue; }
    let j = i;
    while (j + 1 < samples.length && !samples[j + 1].home) j++;
    const atEnd = j === samples.length - 1, atStart = i === 0;
    const long = samples[j].s - samples[i].s >= OUT_M || atEnd || atStart;
    if (long) {
      // Leaving where the stretch begins (unless the trip starts abroad), coming back where it ends.
      if (!atStart) {
        const b = nearestBorder(samples[i]);
        if (b) out.push({ border: b, s: samples[i].s, into: b.to });
      }
      if (!atEnd) {
        const b = nearestBorder(samples[j]);
        if (b) out.push({ border: b, s: samples[j].s, into: 'MY' });
      }
    }
    i = j + 1;
  }
  return out;
}

function nearestBorder(p) {
  let best = null, bestM = NEAR_M;
  for (const b of BORDERS) {
    const m = haversine([p.lng, p.lat], [b.lng, b.lat]);
    if (m < bestM) { bestM = m; best = b; }
  }
  return best;
}

// Whether a checkpoint is open at a moment (its local hours, Malaysia's time).
export function openAt(border, at) {
  if (!border.hours) return null;
  const [opens, closes] = border.hours;
  if (opens === 0 && closes === 24) return true;
  const d = new Date(at);
  const h = d.getHours() + d.getMinutes() / 60;
  return h >= opens && h < closes;
}

// The next time it opens after a moment.
export function opensNext(border, at) {
  if (!border.hours) return null;
  const d = new Date(at);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), border.hours[0], 0, 0, 0);
  if (next.getTime() <= at) next.setDate(next.getDate() + 1);
  return next.getTime();
}

// While driving: the border coming up, once, about 20 km before; and the
// country you're in, once, just after.
export function borderAhead(crossings, s) {
  for (const c of crossings || []) {
    if (c.into === 'MY') continue;
    const ahead = c.s - s;
    if (ahead > 0 && ahead <= SAY_BEFORE_M) return { crossing: c, ahead, kind: 'before' };
    if (ahead <= 0 && ahead > -3000) return { crossing: c, ahead, kind: 'after' };
  }
  return null;
}
