// The road trip diary: each long drive kept as a page to look back on, or
// share: where from and to, the day, how far and how long, the states, the
// stops made and when, the towns told about on the way, the highest point.
// On the phone only, with the trip summaries (and off with them).

import { load, save } from './store.js';

export const DIARY_FROM_KM = 80;
const KEEP = 60;
const KEY = 'diary';

const text = (v, n = 60) => String(v || '').slice(0, n);

export function cleanEntry(e) {
  return {
    at: Math.round(Number(e?.at) || 0),
    from: text(e?.from),
    to: text(e?.to),
    km: Math.round((Number(e?.km) || 0) * 10) / 10,
    s: Math.round(Number(e?.s) || 0),
    states: (Array.isArray(e?.states) ? e.states : []).map((x) => text(x, 30)).filter(Boolean).slice(0, 16),
    stops: (Array.isArray(e?.stops) ? e.stops : []).filter((x) => x && x.name).map((x) => ({ name: text(x.name), at: Math.round(Number(x.at) || 0) })).slice(0, 20),
    towns: (Array.isArray(e?.towns) ? e.towns : []).map((x) => text(x, 40)).filter(Boolean).slice(0, 30),
    high: Number.isFinite(Number(e?.high)) && e?.high != null ? Math.round(Number(e.high)) : null,
  };
}

export const diaryKept = () => (load(KEY, []) || []).map(cleanEntry).filter((e) => e.at > 0);

export function keepEntry(entry) {
  if (!(entry?.km >= DIARY_FROM_KM)) return false;
  const list = [...diaryKept(), cleanEntry(entry)].slice(-KEEP);
  save(KEY, list);
  return true;
}

export const forgetDiary = (at) => save(KEY, diaryKept().filter((e) => e.at !== at));

// The page as words, for sharing: lines in order.
export function diaryLines(e, { t, date, clock, distance, duration }) {
  const lines = [`${date(e.at)}: ${e.from || '?'} → ${e.to || '?'}`, t('diaryHowFar', { km: distance(e.km * 1000), time: duration(e.s) })];
  if (e.states.length) lines.push(t('diaryStates', { states: e.states.join(', ') }));
  if (e.stops.length) lines.push(t('diaryStops', { stops: e.stops.map((s) => `${s.name} (${clock(s.at)})`).join(', ') }));
  if (e.towns.length) lines.push(t('diaryTowns', { towns: e.towns.join(', ') }));
  if (e.high != null && e.high >= 300) lines.push(t('diaryHigh', { m: e.high }));
  return lines;
}
