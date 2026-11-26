// Whether a place will be open when you get there, from its opening hours on
// OpenStreetMap (the `opening_hours` tag, https://wiki.openstreetmap.org/wiki/Key:opening_hours).
//
// Only the usual forms are read: days ("Mo-Fr", "Sa,Su", "Fr-Mo"), times
// ("09:00-18:00", "10:00-14:00,15:00-22:00", past midnight "18:00-02:00"),
// "off", "24/7", later rules for a day replacing earlier ones ("Mo-Su
// 10:00-22:00; Fr 14:30-22:00" is closed on Friday until after Friday prayers)
// and "Mon"-style day names. Anything else (months, dates, sunset, "by
// appointment") isn't guessed at: the hours are taken as unknown, and nothing is
// said. Rules for public holidays (PH) are kept apart, and used on a day the
// caller says is one (see holidays.js).

const DAYS = { mo: 1, tu: 2, we: 3, th: 4, fr: 5, sa: 6, su: 0 };
const ORDER = [1, 2, 3, 4, 5, 6, 0];   // Monday first, as OpenStreetMap counts
const DAY = 24 * 60;

// The hours as seven days (0 Sunday … 6 Saturday, as Date counts), each a list
// of [from, to] in minutes after that day's midnight; `to` past 1440 runs into
// the next day; `ph`, the same for a public holiday, when the hours say. Null
// when the hours can't be read.
export function parseHours(text) {
  if (typeof text !== 'string') return null;
  let s = text.trim().replace(/[–—]/g, '-').replace(/\s+/g, ' ')
    .replace(/\b(Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)\b/gi, (w) => w.slice(0, 2))
    .replace(/\b(mo|tu|we|th|fr|sa|su|ph|sh)\b/gi, (w) => w[0].toUpperCase() + w[1].toLowerCase());
  if (!s || s.length > 255 || /["|]/.test(s)) return null;
  if (/^24\/7$/.test(s)) return { days: Array.from({ length: 7 }, () => [[0, DAY]]), always: true };
  const days = Array.from({ length: 7 }, () => null);
  let ph = null;
  let any = false;
  for (const rule of s.split(';').map((r) => r.trim()).filter(Boolean)) {
    let rest = rule;
    let first = true;
    while (rest) {
      const sel = readDays(rest);
      if (!sel) return null;
      rest = sel.rest;
      const times = readTimes(rest);
      if (!times) return null;
      rest = times.rest;
      if (!sel.skip) {
        for (const d of sel.days) {
          days[d] = first || !days[d] ? [...times.ranges] : [...days[d], ...times.ranges];
        }
        any = true;
      }
      if (sel.ph) ph = first || !ph ? [...times.ranges] : [...ph, ...times.ranges];
      first = false;
      if (!rest) break;
      // An additional rule: ", Sa 09:00-12:00".
      const more = /^, ?(?=[A-Z])/.exec(rest);
      if (!more) return null;
      rest = rest.slice(more[0].length);
    }
  }
  if (!any) return null;
  return { days: days.map((d) => d || []), always: false, ph };
}

// "Mo-Fr,Su" at the start of `s`, or nothing (every day). `ph`: public
// holidays too; `skip`: only holidays (public or school), no weekdays.
function readDays(s) {
  const m = /^((?:Mo|Tu|We|Th|Fr|Sa|Su|Ph|Sh)(?: ?- ?(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?: ?, ?(?:Mo|Tu|We|Th|Fr|Sa|Su|Ph|Sh)(?: ?- ?(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)(?=$| |:)/.exec(s);
  if (!m) {
    // No days: every day, unless what's there is some other selector.
    if (/^(?:[0-9]{1,2}:[0-9]{2}|off|closed|open)\b/i.test(s)) return { days: [0, 1, 2, 3, 4, 5, 6], skip: false, ph: false, rest: s };
    return null;
  }
  const out = new Set();
  let holidaysOnly = true;
  let ph = false;
  for (const part of m[1].split(/ ?, ?/)) {
    const [a, b] = part.split(/ ?- ?/).map((x) => x.toLowerCase());
    if (a === 'ph') { ph = true; continue; }
    if (a === 'sh') continue;
    holidaysOnly = false;
    if (!b) { out.add(DAYS[a]); continue; }
    // Fr-Mo wraps past Sunday.
    let i = ORDER.indexOf(DAYS[a]);
    const end = ORDER.indexOf(DAYS[b]);
    for (let n = 0; n < 7; n++) {
      out.add(ORDER[i]);
      if (i === end) break;
      i = (i + 1) % 7;
    }
  }
  let rest = s.slice(m[0].length).trimStart();
  if (rest.startsWith(':')) rest = rest.slice(1).trimStart();   // "Mo-Fr: 09:00-17:00"
  return { days: [...out], skip: holidaysOnly, ph, rest };
}

// "09:00-12:00,13:00-17:00", "off", "closed", "open" (all day) or nothing
// (all day, as "Mo-Fr" alone isn't hours: unknown).
function readTimes(s) {
  const word = /^(off|closed|open)\b ?/i.exec(s);
  if (word) return { ranges: word[1].toLowerCase() === 'open' ? [[0, DAY]] : [], rest: s.slice(word[0].length).trim() };
  const ranges = [];
  let rest = s;
  for (;;) {
    const m = /^([0-9]{1,2}):([0-9]{2}) ?- ?([0-9]{1,2}):([0-9]{2})(?![0-9+])/.exec(rest);
    if (!m) break;
    const from = +m[1] * 60 + +m[2];
    let to = +m[3] * 60 + +m[4];
    if (+m[2] > 59 || +m[4] > 59 || from > DAY || to > 2 * DAY) return null;
    if (to <= from) to += DAY;
    ranges.push([from, Math.min(to, 2 * DAY)]);
    rest = rest.slice(m[0].length);
    const comma = /^ ?, ?(?=[0-9])/.exec(rest);
    if (!comma) break;
    rest = rest.slice(comma[0].length);
  }
  if (!ranges.length) return null;
  return { ranges, rest: rest.trim() };
}

// Open at `ms` (a time, read in the phone's own time zone)? `isHoliday(ms)`
// says whether that day is a public holiday where the place is.
export function isOpenAt(h, ms, isHoliday = null) {
  if (!h) return null;
  if (h.always) return true;
  const d = new Date(ms);
  const day = d.getDay();
  const min = d.getHours() * 60 + d.getMinutes();
  const on = (at, wd) => (h.ph && isHoliday?.(at) ? h.ph : h.days[wd]);
  if (on(ms, day).some(([a, b]) => min >= a && min < b)) return true;
  return on(ms - 86400000, (day + 6) % 7).some(([, b]) => b > DAY && min < b - DAY);
}

const STEP = 60 * 1000;
const LOOK = 8 * DAY;

// When it next closes after `ms`, if it's open then; null if it's not open,
// or doesn't close within a week.
export function closesAfter(h, ms, isHoliday = null) {
  if (!h || h.always || !isOpenAt(h, ms, isHoliday)) return null;
  const start = Math.floor(ms / STEP) * STEP;
  for (let i = 1; i <= LOOK; i++) if (!isOpenAt(h, start + i * STEP, isHoliday)) return start + i * STEP;
  return null;
}

// When it next opens after `ms`, if it's shut then; null if it's open, or
// doesn't open within a week.
export function opensAfter(h, ms, isHoliday = null) {
  if (!h || isOpenAt(h, ms, isHoliday) !== false) return null;
  const start = Math.floor(ms / STEP) * STEP;
  for (let i = 1; i <= LOOK; i++) if (isOpenAt(h, start + i * STEP, isHoliday)) return start + i * STEP;
  return null;
}

// Closing this soon after you get there is worth saying.
export const CLOSING_SOON_MS = 30 * 60 * 1000;

// What to say about a place with hours `h` that you'd reach at `arrive`:
// { state: 'shut', opens } | { state: 'closing', closes } | { state: 'open' }, or
// null when the hours aren't known.
export function atArrival(h, arrive, isHoliday = null) {
  const open = isOpenAt(h, arrive, isHoliday);
  if (open == null) return null;
  if (!open) return { state: 'shut', opens: opensAfter(h, arrive, isHoliday) };
  const closes = closesAfter(h, arrive, isHoliday);
  if (closes != null && closes - arrive <= CLOSING_SOON_MS) return { state: 'closing', closes };
  return { state: 'open', closes };
}

/* ---------- Asking OpenStreetMap ---------- */

const KIND_KEYS = ['shop', 'amenity', 'tourism', 'leisure', 'healthcare', 'office', 'craft'];
// Kinds where "another one" is a fair swap: a pharmacy for a pharmacy, but not
// another school, hospital or someone's office.
const SWAPPABLE = {
  shop: null,   // any shop
  amenity: new Set(['pharmacy', 'bank', 'atm', 'post_office', 'restaurant', 'fast_food', 'cafe', 'food_court', 'ice_cream', 'fuel', 'car_wash', 'clinic', 'doctors', 'dentist', 'veterinary', 'library', 'cinema', 'marketplace', 'bureau_de_change', 'pub', 'bar']),
  leisure: new Set(['fitness_centre', 'sports_centre', 'swimming_pool', 'bowling_alley']),
  tourism: new Set(['museum', 'gallery', 'zoo', 'aquarium', 'theme_park']),
};

const OSM_ID = /^(node|way|relation)\/([0-9]+)$/;
const clean = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const sameName = (a, b) => { const x = clean(a), y = clean(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)))); };

// The query for a place's hours: by its OpenStreetMap id when known, or by its
// name close to where it is.
export function hoursQuery(place) {
  const id = OSM_ID.exec(place?.osm || place?.id || '');
  if (id) return `[out:json][timeout:10];${id[1]}(${id[2]});out tags center;`;
  if (!place?.name || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return null;
  return `[out:json][timeout:10];nwr(around:80,${place.lat.toFixed(5)},${place.lng.toFixed(5)})["name"]["opening_hours"];out tags center 10;`;
}

// { text, hours, kind: {key, value} | null, name } for the place, from the answer to hoursQuery.
export function pickHours(json, place) {
  const byId = OSM_ID.test(place?.osm || place?.id || '');
  const els = (json?.elements || []).filter((el) => el.tags?.opening_hours);
  const el = byId ? els[0] : els.find((e) => sameName(e.tags.name, place.name) || sameName(e.tags.brand, place.name));
  if (!el) return null;
  const hours = parseHours(el.tags.opening_hours);
  if (!hours) return null;
  return { text: el.tags.opening_hours, hours, kind: kindOf(el.tags), name: el.tags.name || place.name, id: `${el.type}/${el.id}` };
}

export function kindOf(tags) {
  for (const key of KIND_KEYS) {
    const value = tags?.[key];
    if (!value || !/^[a-z0-9_]+$/.test(value) || !(key in SWAPPABLE)) continue;
    if (SWAPPABLE[key] && !SWAPPABLE[key].has(value)) continue;
    return { key, value };
  }
  return null;
}

// Others of the same kind around `center`, with their hours.
export function othersQuery(kind, center, radius = 6000) {
  return `[out:json][timeout:15];nwr["${kind.key}"="${kind.value}"]["opening_hours"](around:${radius},${center.lat.toFixed(5)},${center.lng.toFixed(5)});out center tags 60;`;
}

export function parseOthers(json, notId) {
  const out = [];
  for (const el of json?.elements || []) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const tags = el.tags || {};
    const hours = parseHours(tags.opening_hours);
    const name = tags.name || tags.brand || tags.operator || '';
    if (!hours || !name || !Number.isFinite(lat) || !Number.isFinite(lng) || `${el.type}/${el.id}` === notId) continue;
    out.push({ id: `${el.type}/${el.id}`, name, lng, lat, hours });
  }
  return out;
}

// Of `places` (each { …, hours }) with `times[i]` seconds to get to each,
// leaving at `leave`: those open when you'd get there and for a while after,
// quickest first.
export function openOnes(places, times, leave, max = 4, isHoliday = null) {
  return places
    .map((p, i) => ({ ...p, s: times[i] }))
    .filter((p) => Number.isFinite(p.s))
    .map((p) => ({ ...p, arrive: leave + p.s * 1000 }))
    .map((p) => ({ ...p, at: atArrival(p.hours, p.arrive, isHoliday) }))
    .filter((p) => p.at?.state === 'open')
    .sort((a, b) => a.s - b.s)
    .slice(0, max);
}
