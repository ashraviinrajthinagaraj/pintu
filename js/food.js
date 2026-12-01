// Food: finding somewhere to eat, choosing where, and keeping track of where
// you've eaten. What's worked out lives here; the screens are in app.js.
//
// What Pintu knows about a place comes from OpenStreetMap (its kind, its
// cooking, its hours, whether it says halal) and from what people using Pintu
// say when they're there ("Dah buka?": open or shut, sent with no name or
// account, see server/hub.js). It has no ratings: Google's can't be shown on
// Pintu's own map, so nothing here pretends to know which places are good.

/* ---------- How sure it's open ---------- */

export const SAID_FRESH_MS = 3 * 3600e3;     // what people said there counts this long
export const SAID_OVER_MS = 90 * 60e3;       // and outweighs the hours on the map this long

// How sure it is that a place is open now. `line` is what its hours say now
// (app.js's openLine: { kind: 'open' | 'closing' | 'always' | 'shut', closes,
// opens }) or null; `said` what people there said lately: [{ open, at }].
// { level, by, open, people }:
//   'open' / 'shut'   by its hours (with anyone there since agreeing)
//   'maybe' / 'doubt' by what people there said: open, or shut, lately
//   'unknown'         nothing to go by
export function openSureness(line, said = [], now = Date.now()) {
  const fresh = (said || []).filter((c) => c && now - c.at >= -60e3 && now - c.at <= SAID_FRESH_MS).sort((a, b) => b.at - a.at);
  const latest = fresh[0];
  const people = latest ? { open: !!latest.open, n: fresh.filter((c) => !!c.open === !!latest.open).length, at: latest.at } : null;
  if (line) {
    const open = line.kind !== 'shut';
    // Someone there since says otherwise: they'd know.
    if (people && people.open !== open && now - people.at <= SAID_OVER_MS) {
      return { level: people.open ? 'maybe' : 'doubt', by: 'people', open: people.open, people };
    }
    return { level: open ? 'open' : 'shut', by: 'hours', open, people: people && people.open === open ? people : null };
  }
  if (people) return { level: people.open ? 'maybe' : 'doubt', by: 'people', open: people.open, people };
  return { level: 'unknown', by: null, open: null, people: null };
}

/* ---------- Supper ---------- */

export const SUPPER_CLOSING_MS = 30 * 60e3;   // closing sooner than this: not worth going
// Late at night, Malaysia time: from ten until five.
export function supperTime(now = Date.now()) {
  const h = new Date(now + 8 * 3600e3).getUTCHours();
  return h >= 22 || h < 5;
}

// Kinds of place that are often open late or all night in Malaysia, said as
// such ("selalunya buka lewat"), never as open: mamak and nasi kandar, and any
// that says "24 jam" in its name.
const LATE_COOKING = /(^|;)\s*(mamak|indian_muslim|nasi_kandar|roti_canai)\s*(;|$)/i;
const LATE_NAME = /\b(mamak|nasi kandar|24\s*jam|24\s*hours?|24\/7)\b/i;
export const lateKind = (p) => LATE_COOKING.test(p?.cuisine || '') || LATE_NAME.test(p?.name || '');

// Supper's best bets, best first: open by their hours for another half an hour
// at least (or all night), then those people there said were open lately, then
// the kinds often open late; nearest first within each. Known shut, or said
// shut, left out. `lineOf(p)` gives what its hours say now; `saidOf(p)` what
// people said. Each comes with `supper`: 'hours', 'people' or 'usually'.
export function supperPicks(places, { now = Date.now(), lineOf = () => null, saidOf = () => [] } = {}) {
  const out = [];
  for (const p of places) {
    const line = lineOf(p);
    const sure = openSureness(line, saidOf(p), now);
    if (sure.level === 'shut' || sure.level === 'doubt') continue;
    if (sure.level === 'open') {
      if (line.kind !== 'always' && Number.isFinite(line.closes) && line.closes - now < SUPPER_CLOSING_MS) continue;
      out.push({ ...p, supper: 'hours', rank: 0 });
    } else if (sure.level === 'maybe') {
      out.push({ ...p, supper: 'people', rank: 1 });
    } else if (lateKind(p)) {
      out.push({ ...p, supper: 'usually', rank: 2 });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || (a.distance ?? 0) - (b.distance ?? 0)).map(({ rank, ...p }) => p);
}

/* ---------- Pasar malam, any night ---------- */

const MYT = 8 * 3600e3;
// Seven in the evening, Malaysia time, on the next `weekday` (0 Sunday), today
// if it's today: for asking which markets are on that night.
export function eveningOf(weekday, now = Date.now()) {
  const local = new Date(now + MYT);
  const ahead = (((weekday - local.getUTCDay()) % 7) + 7) % 7;
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + ahead, 19) - MYT;
}
export const weekdayNow = (now = Date.now()) => new Date(now + MYT).getUTCDay();
