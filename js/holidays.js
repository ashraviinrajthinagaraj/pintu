// Public holidays by state, and the schools' term breaks, from
// data/holidays.json (the Prime Minister's Department's and the Ministry of
// Education's lists; see its "about"). A holiday in Selangor isn't one in
// Kuala Lumpur: so a school zone in Shah Alam is quiet on the Sultan of
// Selangor's birthday while one in Bangsar isn't, and a drive that ends in a
// state on holiday says so.

const URL_ = './data/holidays.json';
let loading = null;
export function loadHolidays({ fetchImpl = (...a) => fetch(...a) } = {}) {
  loading ||= fetchImpl(URL_)
    .then((res) => {
      if (!res.ok) throw new Error(`holidays ${res.status}`);
      return res.json();
    })
    .then((json) => ({
      public: (json?.public || []).filter((h) => /^\d{4}-\d\d-\d\d$/.test(h?.date || '')),
      school: json?.school || {},
      groupA: new Set(json?.groupA || []),
    }))
    .catch((err) => { loading = null; throw err; });
  return loading;
}

const MYT_MS = 8 * 3600e3;
// The day in Malaysia at `ms`, as "2027-02-01".
export const dayOf = (ms) => new Date(ms + MYT_MS).toISOString().slice(0, 10);

const observes = (h, state) => (h.in === 'all' || (Array.isArray(h.in) && h.in.includes(state)) || (Array.isArray(h.except) && !!state && !h.except.includes(state)));

// The public holiday on that day in that state ({ date, ms, en }), or null. With
// no state known, only those the whole country has.
export function publicHoliday(data, ms, state) {
  if (!data) return null;
  const day = dayOf(ms);
  return data.public.find((h) => h.date === day && (state ? observes(h, state) : h.in === 'all')) || null;
}

// Within the schools' term breaks in that state?
export function schoolBreak(data, ms, state) {
  if (!data || !state) return false;
  const day = dayOf(ms);
  const breaks = data.school[data.groupA.has(state) ? 'A' : 'B'] || [];
  return breaks.some(([from, to]) => day >= from && day <= to);
}

// No school that day: a public holiday, or the term break.
export const noSchool = (data, ms, state) => !!publicHoliday(data, ms, state) || schoolBreak(data, ms, state);

// The weekend: Friday and Saturday in Kedah, Kelantan and Terengganu, Saturday
// and Sunday elsewhere (Johor too, since 2025).
const FRI_SAT = new Set(['Kedah', 'Kelantan', 'Terengganu']);
export function weekend(ms, state) {
  const day = new Date(ms + MYT_MS).getUTCDay();
  return FRI_SAT.has(state) ? day === 5 || day === 6 : day === 6 || day === 0;
}

// A day off: the weekend there, or a public holiday.
export const dayOff = (data, ms, state) => weekend(ms, state) || !!publicHoliday(data, ms, state);

export const holidayName = (h, lang) => (lang === 'ms' ? h.ms : h.en) || h.en || h.ms;

// A drive from one state to another: { at: 'both' | 'start' | 'end', holiday,
// state, other }, or null when neither end has a holiday. `leave` and `arrive`
// in ms; a holiday at the start is the day you leave, at the end the day you arrive.
export function holidayOnTrip(data, { leave, arrive, from, to }) {
  const start = publicHoliday(data, leave, from);
  const end = publicHoliday(data, arrive, to);
  if (start && end && (from === to || start.date === end.date && start.en === end.en)) return { at: 'both', holiday: end, state: to, other: from };
  if (end && !(from && publicHoliday(data, arrive, from))) return { at: 'end', holiday: end, state: to, other: from };
  if (start && !(to && publicHoliday(data, leave, to))) return { at: 'start', holiday: start, state: from, other: to };
  if (end) return { at: 'both', holiday: end, state: to, other: from };
  return null;
}
