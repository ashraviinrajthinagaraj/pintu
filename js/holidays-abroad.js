// Public holidays outside Malaysia: each country's national ones for this year
// and next, from data/holidays-abroad.json (see scripts/holidays-abroad.py),
// asked for only when a trip starts or ends abroad. Malaysia's own, by state,
// are in holidays.js.

const URL_ = './data/holidays-abroad.json';
let loading = null;
export function loadHolidaysAbroad({ fetchImpl = (...a) => fetch(...a) } = {}) {
  loading ||= fetchImpl(URL_)
    .then((res) => {
      if (!res.ok) throw new Error(`holidays abroad ${res.status}`);
      return res.json();
    })
    .then((json) => {
      const countries = new Map();
      for (const [cc, days] of Object.entries(json?.countries || {})) {
        if (!/^[A-Z]{2}$/.test(cc) || !Array.isArray(days)) continue;
        countries.set(cc, new Map(days.filter((d) => /^\d{4}-\d\d-\d\d$/.test(d?.[0] || '') && d[1]).map(([date, name]) => [date, String(name)])));
      }
      if (!countries.size) throw new Error('no holidays');
      return countries;
    })
    .catch((err) => { loading = null; throw err; });
  return loading;
}
export const forgetHolidaysAbroad = () => { loading = null; };

// The date there at `ms`, by the place's longitude (about as its clocks are:
// Thailand seven hours ahead of UTC, an hour behind Malaysia).
export const dayThere = (ms, lng) => new Date(ms + Math.round((Number(lng) || 0) / 15) * 3600e3).toISOString().slice(0, 10);

// The public holiday in country `cc` on that day at that place: { date, name }, or null.
export function holidayAbroad(data, cc, ms, lng) {
  const days = data?.get?.(String(cc || '').toUpperCase());
  if (!days) return null;
  const date = dayThere(ms, lng);
  return days.has(date) ? { date, name: days.get(date) } : null;
}
