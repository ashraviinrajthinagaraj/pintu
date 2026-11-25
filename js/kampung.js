// Balik kampung: a long drive home, planned before you go. Where to rest (an
// R&R every two hours or so), where you'd be when each prayer comes in and the
// stop to make it at, where to break the fast in Ramadan, where to fill up, when
// you'd get there with all that, and the festive rush if it's that time of year.
import { distanceAfter, timeBetween } from './routing.js';

export const LONG_KM = 150;               // a planner is worth it from about here
export const REST_EVERY_S = 2 * 3600;     // rest every two hours, as JPJ and the highways ask
export const REST_S = 20 * 60;            // a stop: a stretch, the toilet, a drink
export const PRAYER_REST_S = 30 * 60;     // a stop that's also for solat
export const IFTAR_REST_S = 45 * 60;      // breaking the fast
const EARLIEST_M = 40000;                 // a rest may come this much before the two-hour mark
const LATEST_M = 8000;                    // or this much after
const FIRST_GAP_M = 20000;                // not straight after the last
const LAST_GAP_S = 30 * 60;               // no rest in the last half hour
const PRAYER_WAIT_S = 90 * 60;            // a prayer is made at a stop within this of its time
const IFTAR_EARLY_S = 30 * 60;            // reach the R&R by Maghrib, give or take
const IFTAR_LATE_S = 20 * 60;

// The national holidays people drive home for, from the Prime Minister's
// Department's list (the Islamic ones depend on the moon and can move a day).
// Update each year.
export const FESTIVALS = [
  { key: 'christmas', date: '2026-12-25', days: 1 },
  { key: 'cny', date: '2027-02-06', days: 2 },
  { key: 'raya', date: '2027-03-10', days: 2 },
  { key: 'haji', date: '2027-05-17', days: 1 },
  { key: 'deepavali', date: '2027-10-28', days: 1 },
  { key: 'christmas', date: '2027-12-25', days: 1 },
];
const DAY = 86400e3;
const localDay = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

// The festival a day falls near: going home before it, during it, or coming
// back after. `peak` marks the worst days on the highways: the two before, and
// the last day and the one after.
export function festivalNear(at, list = FESTIVALS) {
  for (const f of list) {
    const start = localDay(f.date), end = start + f.days * DAY;
    if (at < start - 6 * DAY || at >= end + 3 * DAY) continue;
    const phase = at < start ? 'going' : at < end ? 'during' : 'returning';
    const peak = phase === 'going' ? start - at <= 2 * DAY : at >= end - DAY && at < end + DAY;
    return { key: f.key, start, days: f.days, phase, peak };
  }
  return null;
}

// Ramadan, from the Islamic calendar the phone knows (Umm al-Qura, close to
// JAKIM's but a day out at times).
export function isRamadan(at) {
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric' }).format(new Date(at)) === '9';
  } catch {
    return false;
  }
}

// R&Rs to rest at, about every two hours: an R&R over a lay-by when there's one
// near the mark. [{ rest, along }], `rest` null where there's nowhere mapped.
export function restStops(route, rests, { every = REST_EVERY_S } = {}) {
  const out = [];
  let from = 0;
  const pool = (rests || []).filter((r) => Number.isFinite(r.along));
  for (let k = 0; k < 20; k++) {
    if (timeBetween(route, from, route.length) <= every + LAST_GAP_S) break;
    const target = distanceAfter(route, from, every);
    const near = pool.filter((r) => r.along > from + FIRST_GAP_M && r.along >= target - EARLIEST_M && r.along <= target + LATEST_M);
    const best = (list) => list.reduce((a, b) => (!a || Math.abs(b.along - target) < Math.abs(a.along - target) ? b : a), null);
    const rest = best(near.filter((r) => r.kind === 'rnr')) || best(near);
    const along = rest ? rest.along : target;
    out.push({ rest, along });
    from = along;
  }
  return out;
}

// Prayer times from JAKIM's month, between two moments: [{ name, at }].
export function prayersBetween(data, from, to) {
  if (!data?.days) return [];
  const out = [];
  for (const day of Object.values(data.days)) {
    for (const [name, at] of Object.entries(day)) if (at > from && at <= to) out.push({ name, at });
  }
  return out.sort((a, b) => a.at - b.at);
}

// How long a stop takes: a rest, solat, or breaking the fast.
export const restOfStop = (x) => (x.why.includes('iftar') ? IFTAR_REST_S : x.why.includes('solat') ? PRAYER_REST_S : REST_S);

// The whole drive, stop by stop, with the clock: when you'd reach each stop,
// what it's for (a rest, solat, berbuka, fuel), and when you'd arrive.
// `prayers` are the times to fit in ([{ name, at }], from the zones you start
// and end in); `refillKm` how far you can go before filling up.
export function planDrive(route, rests, { departAt, prayers = [], fasting = false, refillKm = null, every = REST_EVERY_S } = {}) {
  const stops = restStops(route, rests, { every }).map((x) => ({ ...x, why: ['rest'] }));
  const pool = (rests || []).filter((r) => Number.isFinite(r.along));
  const addAt = (rest, why) => {
    const same = stops.find((x) => x.rest && rest && x.rest === rest);
    if (same) { if (!same.why.includes(why)) same.why.push(why); return same; }
    const stop = { rest, along: rest.along, why: [why] };
    stops.push(stop);
    stops.sort((a, b) => a.along - b.along);
    return stop;
  };
  const restOf = restOfStop;
  // When you'd reach each stop, with the stops before it.
  const timed = () => {
    let spent = 0;
    for (const x of stops) {
      x.at = departAt + (timeBetween(route, 0, x.along) + spent) * 1000;
      spent += restOf(x);
    }
    return spent;
  };
  // Where you'd be, and when, at a moment along the drive, with the stops before it.
  const reachAt = (rest) => {
    let spent = 0;
    for (const x of stops) if (x.along < rest.along) spent += restOf(x);
    return departAt + (timeBetween(route, 0, rest.along) + spent) * 1000;
  };

  // Filling up: at the last stop that's in reach, or an R&R before running low.
  if (refillKm != null && refillKm * 1000 < route.length) {
    const limit = refillKm * 1000;
    const inReach = stops.filter((x) => x.rest && x.along <= limit && x.along >= limit * 0.5);
    if (inReach.length) inReach.at(-1).why.push('fuel');
    else {
      const rnr = pool.filter((r) => r.kind === 'rnr' && r.along <= limit).at(-1);
      if (rnr) addAt(rnr, 'fuel');
    }
  }

  timed();
  const onWay = [];
  for (const p of prayers) {
    // Only those before you'd arrive, with the stops so far.
    if (p.at < departAt || p.at >= departAt + (route.time + timed()) * 1000) continue;
    const iftar = fasting && p.name === 'maghrib';
    if (iftar) {
      // Berbuka at an R&R reached close to Maghrib.
      const fits = pool.filter((r) => { const t = reachAt(r); return t >= p.at - IFTAR_EARLY_S * 1000 && t <= p.at + IFTAR_LATE_S * 1000; });
      const rest = fits.find((r) => r.kind === 'rnr') || fits[0];
      if (rest) { addAt(rest, 'iftar').prayer = p; timed(); continue; }
    } else {
      // Solat at the first stop after it comes in, if there's one soon enough.
      const stop = stops.find((x) => x.rest && !x.prayer && x.at >= p.at - 10 * 60e3 && x.at <= p.at + PRAYER_WAIT_S * 1000);
      if (stop) { stop.prayer = p; if (!stop.why.includes('solat')) stop.why.push('solat'); timed(); continue; }
      const rest = pool.find((r) => r.kind === 'rnr' && !stops.some((x) => x.rest === r) && reachAt(r) >= p.at && reachAt(r) <= p.at + PRAYER_WAIT_S * 1000);
      if (rest) { addAt(rest, 'solat').prayer = p; timed(); continue; }
    }
    onWay.push(p);
  }
  const spent = timed();
  return {
    stops,
    onWay,
    departAt,
    arriveAt: departAt + (route.time + spent) * 1000,
    stopped: spent,
  };
}
