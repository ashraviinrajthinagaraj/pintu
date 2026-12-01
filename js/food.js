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

/* ---------- Makan apa? ---------- */

// What a spin picks from: places not known to be shut; and if a few are open
// by their hours, or said open, only those.
export function spinPool(places, sureOf) {
  const live = places.filter((p) => { const l = sureOf(p).level; return l !== 'shut' && l !== 'doubt'; });
  const open = live.filter((p) => { const l = sureOf(p).level; return l === 'open' || l === 'maybe'; });
  return open.length >= 3 ? open : live;
}
// One of them, not the same as last time if there's a choice.
export function spinPick(pool, { rand = Math.random, not = null, keyOf = (p) => p.id } = {}) {
  const from = pool.length > 1 && not != null ? pool.filter((p) => keyOf(p) !== not) : pool;
  return from.length ? from[Math.floor(rand() * from.length)] : null;
}

// A shake: the phone swung hard twice within a moment (then a rest before the
// next). Fed devicemotion's acceleration, with or without gravity, and the time.
export function shakeWatcher({ force = 14, within = 700, rest = 1500 } = {}) {
  let first = -Infinity, last = -Infinity;
  return ({ x = 0, y = 0, z = 0 } = {}, t, { gravity = false } = {}) => {
    const m = Math.hypot(x || 0, y || 0, z || 0);
    if ((gravity ? Math.abs(m - 9.81) : m) < force || t - last < rest) return false;
    if (t - first <= within && t - first > 80) { first = -Infinity; last = t; return true; }
    first = t;
    return false;
  };
}

/* ---------- Hidden gems ---------- */

// Places of their own, not chains or fast food, with their cooking (or more
// than a name) on the map, that you haven't been to: nearest first. Pintu has
// no ratings, so these aren't "the best": just the ones it'd be easy to miss.
export function gems(places, { tried = new Set(), keyOf, chain }) {
  return places.filter((p) => p.name && !chain(p) && p.kind !== 'fast_food' && !tried.has(keyOf(p)) && (p.cuisine || (p.detail || 0) >= 2))
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
}

/* ---------- Where we makan? ---------- */

export const ROOM_PICK = 8;
// The places a room offers: not known to be shut, nearest first, at most eight.
export function roomPlaces(places, sureOf) {
  return places.filter((p) => { const l = sureOf(p).level; return l !== 'shut' && l !== 'doubt'; }).slice(0, ROOM_PICK);
}
// How a room's vote stands: each place with how many would go, most first (in
// the order they were offered when it's even); the winner once anyone's voted.
export function roomResult(state) {
  const order = (state?.places || []).map((p, i) => ({ place: p, yes: state.tally?.[p.key] || 0, i }));
  const ranked = order.sort((a, b) => b.yes - a.yes || a.i - b.i).map(({ place, yes }) => ({ place, yes }));
  return { ranked, winner: ranked[0]?.yes ? ranked[0] : null, voters: state?.voters || 0 };
}

/* ---------- Your food passport ---------- */

const DAY = 86400e3;
export const localDay = (ms) => new Date(ms + MYT).toISOString().slice(0, 10);
export const STAMP_NEAR_M = 150;           // a stamp for being there: this close
export const SAID_POINTS_EVERY_MS = 6 * 3600e3;
export const POINTS = { said: 10, first: 20, again: 5 };
export const LOG_MAX = 1500;

export const emptyPass = () => ({ places: {}, log: [], said: [], points: 0, badges: {}, top: [] });

// A stamp for being at a place: the first there earns more than a visit back.
// Once a day a place. { pass, fresh, earned } (fresh: the first ever there).
export function stamp(pass, place, { key, at = Date.now(), state = null, abroad = false } = {}) {
  const p = structuredClone(pass || emptyPass());
  const had = p.places[key];
  const day = localDay(at);
  if (had && localDay(had.last) === day) return { pass: p, fresh: false, earned: 0, again: true };
  const fresh = !had;
  p.places[key] = {
    name: place.name || had?.name || '',
    lng: place.lng, lat: place.lat,
    cuisine: place.cuisine || had?.cuisine || '',
    kind: place.kind || had?.kind || '',
    ...(state || had?.state ? { state: state || had.state } : {}),
    ...(abroad || had?.abroad ? { abroad: true } : {}),
    first: had?.first || at,
    last: at,
    visits: (had?.visits || 0) + 1,
  };
  const earned = fresh ? POINTS.first : POINTS.again;
  p.points += earned;
  p.log = [...p.log, { k: key, at }].slice(-LOG_MAX);
  return { pass: p, fresh, earned, again: false };
}

// "Dah buka?" answered: points, at most once a place in six hours.
export function saidPoints(pass, key, open, at = Date.now()) {
  const p = structuredClone(pass || emptyPass());
  const lately = p.said.some((s) => s.k === key && at - s.at < SAID_POINTS_EVERY_MS);
  p.said = [...p.said, { k: key, open: !!open, at }].slice(-LOG_MAX);
  const earned = lately ? 0 : POINTS.said;
  p.points += earned;
  return { pass: p, earned };
}

// The days you did something (a stamp or a "Dah buka?"), and the run of them
// up to today (or yesterday: today isn't over).
export function streakOf(pass, now = Date.now()) {
  const days = new Set([...(pass?.log || []), ...(pass?.said || [])].map((x) => localDay(x.at)));
  let d = localDay(now);
  if (!days.has(d)) d = localDay(now - DAY);
  let n = 0;
  for (let t = Date.parse(`${d}T12:00:00Z`); days.has(new Date(t).toISOString().slice(0, 10)); t -= DAY) n++;
  return n;
}
// The longest run there's been (in one year, if given).
export function longestStreak(pass, year = null) {
  const days = [...new Set([...(pass?.log || []), ...(pass?.said || [])].map((x) => localDay(x.at)))].filter((d) => !year || d.startsWith(String(year))).sort();
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    run = prev && Date.parse(d) - Date.parse(prev) === DAY ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

const MAMAK = /(^|;)\s*(mamak|indian_muslim|nasi_kandar)\s*(;|$)/i;
const KOPITIAM = /(^|;)\s*(coffee_shop|kopitiam)\s*(;|$)/i;
const localHour = (ms) => new Date(ms + MYT).getUTCHours();

// The badges (lencana), each with what earns it.
export const BADGES = [
  { id: 'first', test: (s) => s.places >= 1 },
  { id: 'ten', test: (s) => s.places >= 10 },
  { id: 'fifty', test: (s) => s.places >= 50 },
  { id: 'mamak', test: (s) => s.mamak >= 5 },
  { id: 'kopitiam', test: (s) => s.kopitiam >= 5 },
  { id: 'owl', test: (s) => s.late >= 5 },
  { id: 'pasar', test: (s) => s.markets >= 3 },
  { id: 'states', test: (s) => s.states >= 3 },
  { id: 'abroad', test: (s) => s.abroad >= 1 },
  { id: 'variety', test: (s) => s.cuisines >= 8 },
  { id: 'helper', test: (s) => s.said >= 20 },
  { id: 'week', test: (s) => s.bestStreak >= 7 },
];

// What the passport adds up to.
export function passStats(pass) {
  const places = Object.values(pass?.places || {});
  const cuisines = new Set(places.flatMap((p) => String(p.cuisine || '').split(/[;,]/).map((c) => c.trim().toLowerCase()).filter(Boolean)));
  return {
    places: places.length,
    visits: places.reduce((n, p) => n + (p.visits || 0), 0),
    mamak: places.filter((p) => MAMAK.test(p.cuisine || '')).length,
    kopitiam: places.filter((p) => KOPITIAM.test(p.cuisine || '')).length,
    markets: places.filter((p) => p.kind === 'marketplace').length,
    states: new Set(places.map((p) => p.state).filter(Boolean)).size,
    abroad: places.filter((p) => p.abroad).length,
    cuisines: cuisines.size,
    late: [...(pass?.log || []), ...(pass?.said || [])].filter((x) => { const h = localHour(x.at); return h >= 23 || h < 4; }).length,
    said: (pass?.said || []).length,
    bestStreak: longestStreak(pass),
  };
}

// Badges just earned: given the passport, those not had before. Kept in it, with when.
export function newBadges(pass, at = Date.now()) {
  const s = passStats(pass);
  const got = BADGES.filter((b) => !pass.badges?.[b.id] && b.test(s)).map((b) => b.id);
  if (!got.length) return { pass, got };
  return { pass: { ...pass, badges: { ...pass.badges, ...Object.fromEntries(got.map((id) => [id, at])) } }, got };
}

/* ---------- Top makan ---------- */

export const TOP_MAX = 10;
// Your favourites, best first: put one in (at the bottom), take it out, move it up or down.
export function topSet(pass, key, on) {
  const top = (pass.top || []).filter((k) => k !== key);
  if (on) top.push(key);
  return { ...pass, top: top.slice(0, TOP_MAX) };
}
export function topMove(pass, key, by) {
  const top = [...(pass.top || [])];
  const i = top.indexOf(key);
  const j = i + by;
  if (i < 0 || j < 0 || j >= top.length) return pass;
  [top[i], top[j]] = [top[j], top[i]];
  return { ...pass, top };
}

/* ---------- Lawan: each week, two to choose between ---------- */

// What everyone's asked to choose between, a pair a week, in turn. Their
// Malaysian names, which everyone here uses whatever language they speak.
export const LAWAN = [
  ['Nasi lemak', 'Roti canai'], ['Teh tarik', 'Kopi O'], ['Cendol', 'Ais kacang'], ['Char kuey teow', 'Mee goreng mamak'],
  ['Satay', 'Ayam percik'], ['Nasi kandar', 'Nasi campur'], ['Laksa Penang', 'Kari laksa'], ['Roti john', 'Murtabak'],
  ['Thosai', 'Idli'], ['Nasi ayam', 'Nasi kerabu'], ['Rendang', 'Kari ayam'], ['Milo ais', 'Teh O ais limau'],
  ['Pisang goreng', 'Keropok lekor'], ['Yong tau foo', 'Lok-lok'], ['Nasi goreng kampung', 'Nasi goreng pattaya'], ['Apam balik', 'Kuih lapis'],
  ['Mee rebus', 'Mee bandung'], ['Capati', 'Naan'], ['Nasi dagang', 'Nasi tomato'], ['Durian', 'Manggis'],
  ['Asam pedas', 'Masak lemak'], ['Wantan mee', 'Pan mee'], ['Kuih seri muka', 'Onde-onde'], ['Sup tulang', 'Sup kambing'],
  ['Bubur ayam', 'Lontong'], ['Ais krim potong', 'Aiskrim Malaysia'],
];
// This week's pair, from the week the hub counts in ("2026-W49").
export function lawanOf(week) {
  const m = /^(\d{4})-W(\d{2})$/.exec(week || '');
  if (!m) return null;
  return LAWAN[(Number(m[1]) * 53 + Number(m[2])) % LAWAN.length];
}

/* ---------- Your makan year ---------- */

// A year of eating out, from the passport: places new that year, visits, the
// most visited, the cooking had most, the latest supper, the longest run, the
// states, the "Dah buka?"s, the badges earned. Null with nothing that year.
export function makanYear(pass, year) {
  const inYear = (ms) => localDay(ms).startsWith(String(year));
  const log = (pass?.log || []).filter((x) => inYear(x.at));
  const said = (pass?.said || []).filter((x) => inYear(x.at));
  if (!log.length && !said.length) return null;
  const counts = new Map();
  for (const x of log) counts.set(x.k, (counts.get(x.k) || 0) + 1);
  const most = [...counts].sort((a, b) => b[1] - a[1])[0];
  const places = pass.places || {};
  const cook = new Map();
  for (const x of log) {
    const c = String(places[x.k]?.cuisine || '').split(/[;,]/)[0].trim().toLowerCase();
    if (c) cook.set(c, (cook.get(c) || 0) + 1);
  }
  const latest = log.map((x) => ({ x, mins: ((new Date(x.at + MYT).getUTCHours() + 19) % 24) * 60 + new Date(x.at + MYT).getUTCMinutes() }))
    .sort((a, b) => b.mins - a.mins)[0];
  return {
    year,
    visits: log.length,
    places: counts.size,
    fresh: Object.entries(places).filter(([, p]) => inYear(p.first)).length,
    most: most ? { key: most[0], name: places[most[0]]?.name || '', times: most[1] } : null,
    cooking: [...cook].sort((a, b) => b[1] - a[1])[0]?.[0] || null,
    // "Latest" counting from five in the morning: half past one is later than eleven.
    latest: latest && (localHour(latest.x.at) >= 22 || localHour(latest.x.at) < 5) ? { at: latest.x.at, name: places[latest.x.k]?.name || '' } : null,
    streak: longestStreak(pass, year),
    states: new Set(log.map((x) => places[x.k]?.state).filter(Boolean)).size,
    said: said.length,
    badges: Object.entries(pass.badges || {}).filter(([, at]) => inYear(at)).map(([id]) => id),
  };
}
