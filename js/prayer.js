// Prayer times from JAKIM's published schedule for the zone you're in. Outside
// Malaysia (where JAKIM has no zone), or if that schedule can't be fetched,
// AlAdhan's, worked out for where you are by the method of the authority there
// (MUIS in Singapore, Kemenag in Indonesia; JAKIM's own method in Malaysia and
// nearby). Pintu never works them out itself: if neither can be fetched, it
// shows nothing.
import { CONFIG } from './config.js';
import { haversine } from './geo.js';
import { load, save } from './store.js';

const ORDER = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const NAMES = { fajr: 'Subuh', dhuhr: 'Zohor', asr: 'Asar', maghrib: 'Maghrib', isha: 'Isyak' };

const BEFORE_MS = 30 * 60000;   // "close" means within the next half hour
const AFTER_MS = 15 * 60000;    // or within the last quarter hour
const MOVED_M = 25000;          // far enough that the zone might have changed
const RETRY_MS = 10 * 60000;

export function parseMonth(json) {
  if (!json || !Array.isArray(json.prayers) || !json.prayers.length) return null;
  const days = {};
  for (const p of json.prayers) {
    if (p.day) days[p.day] = Object.fromEntries(ORDER.map((n) => [n, Number(p[n]) * 1000]));
  }
  return { zone: json.zone, year: json.year, month: json.month_number, days };
}

const ALADHAN = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };

// AlAdhan's month (asked with iso8601=true, so each time carries its offset), in
// the same shape as JAKIM's. `zone` names the method it was worked out by.
export function parseCalendar(json, year, month) {
  const list = json?.data;
  if (!Array.isArray(list) || !list.length) return null;
  const days = {};
  for (const d of list) {
    const day = Number(d?.date?.gregorian?.day);
    const times = Object.fromEntries(ORDER.map((n) => [n, Date.parse(String(d?.timings?.[ALADHAN[n]] || '').split(' ')[0])]));
    if (day && ORDER.every((n) => Number.isFinite(times[n]))) days[day] = times;
  }
  if (!Object.keys(days).length) return null;
  const method = list[0]?.meta?.method || {};
  return { zone: `aladhan:${method.id ?? ''}`, method: String(method.name || ''), year, month, days };
}

// A month's times where this is (this month unless `year` and `month` are given):
// JAKIM's, or else AlAdhan's; null if neither can be had.
export async function fetchMonth(lat, lng, { year, month, now = Date.now(), fetchImpl = (...a) => fetch(...a) } = {}) {
  const d = new Date(now);
  const y = year ?? d.getFullYear(), m = month ?? d.getMonth() + 1;
  // Two decimal places is about a kilometre: plenty to find the zone. Outside
  // Malaysia, JAKIM's says there's no zone.
  const jakim = await fetchImpl(`${CONFIG.solatUrl}/${lat.toFixed(2)}/${lng.toFixed(2)}${year ? `?year=${y}&month=${m}` : ''}`)
    .then(async (res) => (res.ok ? parseMonth(await res.json()) : null)).catch(() => null);
  if (jakim) return jakim;
  // No method named: AlAdhan picks the one used where you are.
  const params = new URLSearchParams({ latitude: lat.toFixed(2), longitude: lng.toFixed(2), iso8601: 'true' });
  return fetchImpl(`${CONFIG.solatAbroadUrl}/${y}/${m}?${params}`)
    .then(async (res) => (res.ok ? parseCalendar(await res.json(), y, m) : null)).catch(() => null);
}

function timesAround(data, now) {
  const d = new Date(now);
  if (data.year !== d.getFullYear() || data.month !== d.getMonth() + 1) return [];
  const out = [];
  for (const day of [d.getDate() - 1, d.getDate(), d.getDate() + 1]) {
    const times = data.days[day];
    if (times) for (const name of ORDER) if (times[name]) out.push({ name, at: times[name] });
  }
  return out.sort((a, b) => a.at - b.at);
}

// A prayer that has just come in, or is about to.
export function closePrayer(data, now) {
  if (!data) return null;
  const times = timesAround(data, now);
  const justIn = times.filter((t) => t.at <= now && now - t.at <= AFTER_MS).pop();
  if (justIn) return { ...justIn, state: 'now', minutes: 0 };
  const soon = times.find((t) => t.at > now && t.at - now <= BEFORE_MS);
  return soon ? { ...soon, state: 'soon', minutes: Math.ceil((soon.at - now) / 60000) } : null;
}

// The first prayer to come in while you're on the road.
export function prayerDuringTrip(data, now, tripSeconds) {
  if (!data) return null;
  const end = now + tripSeconds * 1000;
  const hit = timesAround(data, now).find((t) => t.at > now && t.at <= end);
  return hit ? { ...hit, afterSeconds: (hit.at - now) / 1000 } : null;
}

export class PrayerTimes {
  constructor({ fetchImpl = (...a) => fetch(...a), onChange } = {}) {
    this.fetchImpl = fetchImpl;
    this.onChange = onChange;
    this.cached = load('solat', null);
    this.data = this.cached ? this.cached.data : null;
    this.busy = false;
    this.lastTry = 0;
  }

  // Called with your position now and then. Only goes to the network when it
  // has to: new month, new area, or nothing stored yet.
  async update(lat, lng, now = Date.now()) {
    if (this.busy || now - this.lastTry < RETRY_MS) return;
    const d = new Date(now);
    const c = this.cached;
    const sameMonth = c && c.data.year === d.getFullYear() && c.data.month === d.getMonth() + 1;
    if (sameMonth && haversine([c.lng, c.lat], [lng, lat]) < MOVED_M) return;

    this.busy = true;
    this.lastTry = now;
    try {
      const data = await fetchMonth(lat, lng, { now, fetchImpl: this.fetchImpl });
      if (!data) throw new Error('solat: nothing usable');
      this.cached = { data, lat, lng };
      this.data = data;
      save('solat', this.cached);
      this.onChange?.();
    } catch {
      // Neither could be fetched. Old times from another month or area must not
      // linger as if they were right.
      if (!sameMonth) {
        this.data = null;
        this.onChange?.();
      }
    } finally {
      this.busy = false;
    }
  }
}
