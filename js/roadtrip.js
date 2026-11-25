// A road trip over days: the balik kampung plan (rests, solat, fuel) split
// into days of so many hours' driving, with a night's stop between, and the
// borders on the way fitted in: a checkpoint that would be shut when you'd get
// there means a wait, or a night before it. KL to Hat Yai and on to Bangkok,
// Miri to Brunei, or just a long way home.
import { distanceAfter, timeBetween } from './routing.js';
import { openAt, opensNext } from './borders.js';

export const DAY_S = 8 * 3600;           // driving a day
export const START_HOUR = 8;             // on the road again next morning
export const WAIT_S = 2 * 3600;          // longer than this for a border: a night instead
export const SLEEP_S = 8 * 3600;         // a night is at least this
const BACK_FOR_STOP_S = 45 * 60;         // a stop this near before the end of the day: the night's there

// `plan`: planDrive's { stops: [{ along, why, at }], ... }; `restOf(stop)` its
// seconds; `crossings`: [{ border, s, into }]. →
// { days: [{ n, start, end, drive, nights }], events: [...], arriveAt }, the
// events in order: { kind: 'stop' | 'night' | 'border', along, at, ... }.
export function planDays(route, plan, { departAt, restOf, crossings = [], dayS = DAY_S, startHour = START_HOUR } = {}) {
  const items = [
    ...(plan?.stops || []).map((x) => ({ kind: 'stop', along: x.along, stop: x, rest: restOf(x) })),
    ...crossings.map((c) => ({ kind: 'border', along: c.s, crossing: c, rest: 0 })),
  ].sort((a, b) => a.along - b.along);
  const events = [];
  let t = departAt, pos = 0, driven = 0, n = 1;
  const days = [{ n: 1, start: departAt, drive: 0 }];
  // On the road again: the next morning, after a proper night.
  const nextMorning = (at) => {
    const d = new Date(at);
    let morning = new Date(d.getFullYear(), d.getMonth(), d.getDate(), startHour, 0, 0, 0).getTime();
    if (morning <= at) morning = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, startHour, 0, 0, 0).getTime();
    return Math.max(morning, at + SLEEP_S * 1000);
  };
  const night = (along, resumeAt, why = 'tired') => {
    events.push({ kind: 'night', along, at: t, until: resumeAt, why });
    days.at(-1).end = t;
    t = resumeAt;
    driven = 0;
    n += 1;
    days.push({ n, start: t, drive: 0 });
  };
  // Drive on to `to`, stopping for the night as the day's hours run out.
  const driveTo = (to) => {
    for (let guard = 0; guard < 30; guard++) {
      const need = timeBetween(route, pos, to);
      if (driven + need <= dayS) {
        t += need * 1000; driven += need; days.at(-1).drive += need; pos = to;
        return;
      }
      // The day ends on the way: at a stop just before, if one's close, else where the hours run out.
      const left = Math.max(0, dayS - driven);
      let at = distanceAfter(route, pos, left);
      const before = events.filter((e) => e.kind === 'stop' && e.along > pos - 1 && e.along <= at).at(-1);
      if (before && timeBetween(route, before.along, at) <= BACK_FOR_STOP_S && before.along >= pos) at = before.along;
      const go = timeBetween(route, pos, at);
      t += go * 1000; driven += go; days.at(-1).drive += go; pos = at;
      night(at, nextMorning(t));
    }
  };
  for (const it of items) {
    driveTo(it.along);
    if (it.kind === 'border') {
      const open = openAt(it.crossing.border, t);
      let event = { kind: 'border', along: it.along, at: t, crossing: it.crossing, open };
      if (open === false) {
        const opens = opensNext(it.crossing.border, t);
        if (opens - t <= WAIT_S * 1000) {
          event = { ...event, wait: opens - t };
          events.push(event);
          t = opens;
        } else {
          // Shut till morning: the night before it, on with the opening.
          night(it.along, Math.max(opens, nextMorning(t)), 'border');
          events.push({ ...event, at: t, open: true, after: true });
        }
      } else events.push(event);
      continue;
    }
    events.push({ kind: 'stop', along: it.along, at: t, stop: it.stop });
    t += it.rest * 1000;
  }
  driveTo(route.length);
  days.at(-1).end = t;
  return { days, events, arriveAt: t };
}
