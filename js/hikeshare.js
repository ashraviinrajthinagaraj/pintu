// A hike shared with someone at home. They get a link: where you were last
// seen (whenever the phone had signal), the way you've come, and the time you
// said you'd be back by. If the hike isn't ended by then, the server wakes
// their phone, and again an hour later; and tells them when you're back.
import { get, isCode, linkFor, posOf, post } from './hub.js';
import { load, remove, save } from './store.js';

export const SEND_EVERY_MS = 60e3;        // with signal, a word a minute is plenty
export const HIKE_SHARE_MS = 48 * 3600e3;

// The time to be back by, offered first: half an hour before sunset, or four
// hours from now if that comes sooner, on the quarter hour; at least an hour on.
export function suggestBackBy(now, sunset) {
  const q = 15 * 60e3;
  let at = now + 4 * 3600e3;
  if (sunset && sunset - 30 * 60e3 > now + 3600e3) at = Math.min(at, sunset - 30 * 60e3);
  return Math.ceil(at / q) * q;
}

// A clock time today (or tomorrow, if it's gone) for "HH:MM".
export function backByFrom(hhmm, now) {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return null;
  const d = new Date(now);
  d.setHours(+m[1], +m[2], 0, 0);
  let at = d.getTime();
  if (at <= now) at += 86400e3;
  return at;
}

export class HikeShare {
  constructor(saved = {}) {
    this.id = saved.id || null;
    this.key = saved.key || null;
    this.backBy = saved.backBy || null;
    this.started = saved.started || 0;
    this.sent = saved.sent || 0;          // how many points of the track have gone
    this.sentAt = 0;
    this.busy = false;
  }

  get link() { return this.id ? linkFor('hike', this.id) : null; }

  static resume(now = Date.now()) {
    const s = load('hikeShare', null);
    if (!s || !isCode(s.id, 10) || !isCode(s.key, 22) || now - s.started > HIKE_SHARE_MS) return null;
    return new HikeShare(s);
  }

  keep() { save('hikeShare', { id: this.id, key: this.key, backBy: this.backBy, started: this.started, sent: this.sent }); }

  async start({ name, fix, backBy, points = [] }, now = Date.now()) {
    const r = await post('/hike/start', { name, pos: posOf(fix), backBy, points: points.slice(-500).map(([x, y]) => [x, y]) });
    this.id = r.id;
    this.key = r.key;
    this.backBy = backBy;
    this.started = now;
    this.sent = points.length;
    this.sentAt = now;
    this.keep();
    return this;
  }

  // Where you are and the way since last time, when there's signal; quietly
  // tried again later when there isn't.
  async update({ fix, points = [], backBy = null, force = false }, now = Date.now()) {
    if (this.busy || (!force && now - this.sentAt < SEND_EVERY_MS)) return false;
    this.busy = true;
    // The record of the hike thins itself when long: then start from its end.
    const from = this.sent > points.length ? Math.max(0, points.length - 50) : this.sent;
    try {
      await post('/hike/update', {
        id: this.id, key: this.key, pos: posOf(fix),
        points: points.slice(from).slice(-500).map(([x, y]) => [x, y]),
        ...(backBy ? { backBy } : {}),
      });
      this.sent = points.length;
      this.sentAt = now;
      if (backBy) this.backBy = backBy;
      this.keep();
      return true;
    } catch {
      this.sentAt = now;
      return false;
    } finally {
      this.busy = false;
    }
  }

  async end() {
    remove('hikeShare');
    try { await post('/hike/end', { id: this.id, key: this.key }); } catch { /* it ends itself in time */ }
  }
}

export const watchHike = (id) => get(`/hike?id=${id}`);
export const followHike = (id, sub, lang) => post('/hike/watch', { id, sub: { endpoint: sub.endpoint }, lang });
