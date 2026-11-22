// Hiking: how long a trail really takes, the shape of its climb, how much
// daylight is left, and a record of where you've walked, how far, and how far
// up and down. Nothing here touches the screen.
import { climbOf } from './eco.js';
import { haversine } from './geo.js';

// Tobler's hiking function: about 5 km/h on the flat, fastest going gently
// down, and slow on steep ground either way.
export const toblerKph = (slope) => 6 * Math.exp(-3.5 * Math.abs(slope + 0.05));

// A route's heights spread evenly along it (the routing server sends one every
// so many metres). Null when it sent none.
export function profileOf(route) {
  const h = route?.heights;
  if (!Array.isArray(h) || h.length < 2 || !(route.length > 0) || !h.every(Number.isFinite)) return null;
  return { heights: h, step: route.length / (h.length - 1), length: route.length };
}

// The height `s` metres along.
export function heightAt(profile, s) {
  if (!profile) return null;
  const x = Math.max(0, Math.min(profile.length, s)) / profile.step;
  const i = Math.min(profile.heights.length - 2, Math.floor(x));
  const f = x - i;
  return profile.heights[i] * (1 - f) + profile.heights[i + 1] * f;
}

// Seconds on foot from `from` to `to` metres along, slope by slope.
export function hikeSeconds(profile, from, to) {
  if (!profile || !(to > from)) return 0;
  const { heights, step } = profile;
  let t = 0;
  for (let i = Math.max(0, Math.floor(from / step)); i < heights.length - 1; i++) {
    const a = Math.max(from, i * step), b = Math.min(to, (i + 1) * step);
    if (i * step >= to) break;
    if (b <= a) continue;
    const slope = (heights[i + 1] - heights[i]) / step;
    t += ((b - a) / 1000 / toblerKph(slope)) * 3600;
  }
  return t;
}

// Times a walk as a hike: each stretch by its slope rather than as a stroll on
// the flat, so a climb takes as long as it does and coming down is quicker.
export function retimeForHiking(route) {
  const profile = profileOf(route);
  if (!profile) return route;
  const ms = route.maneuvers || [];
  for (let i = 0; i < ms.length; i++) {
    const end = i + 1 < ms.length ? ms[i + 1].beginDist : route.length;
    ms[i].time = hikeSeconds(profile, ms[i].beginDist, end);
  }
  let t = 0;
  for (let i = ms.length - 1; i >= 0; i--) {
    t += ms[i].time;
    ms[i].timeFromHere = t;
  }
  route.time = t;
  route.hiking = true;
  return route;
}

// Seconds to come back the same way: the same slopes, the other way up.
export function downSeconds(profile) {
  if (!profile) return null;
  return hikeSeconds({ ...profile, heights: [...profile.heights].reverse() }, 0, profile.length);
}

// Up, down, and the highest and lowest points.
export function profileStats(profile) {
  const { up, down } = climbOf(profile.heights);
  let top = -Infinity, bottom = Infinity, topAt = 0;
  profile.heights.forEach((h, i) => {
    if (h > top) { top = h; topAt = i * profile.step; }
    if (h < bottom) bottom = h;
  });
  return { up, down, top: Math.round(top), bottom: Math.round(bottom), topAt };
}

// How much climbing is left from `s` metres along.
export function climbLeft(profile, s) {
  if (!profile) return null;
  const from = Math.ceil(s / profile.step);
  return climbOf([heightAt(profile, s), ...profile.heights.slice(from)]).up;
}

// The profile as a picture `w` by `h`: the line, the shaded ground under it,
// and where any point along it or any height falls. A flat walk isn't stretched
// into cliffs: the picture spans at least 40 m.
export function profileShape(profile, w, h, { pad = 3, most = 240 } = {}) {
  const { heights, step, length } = profile;
  const lo = Math.min(...heights), hi = Math.max(...heights);
  const span = Math.max(hi - lo, 40);
  const floor = lo - (span - (hi - lo)) * 0.15;
  const x = (s) => (Math.max(0, Math.min(length, s)) / length) * w;
  const y = (m) => h - pad - ((m - floor) / span) * (h - 2 * pad);
  const every = Math.max(1, Math.ceil(heights.length / most));
  const pts = [];
  for (let i = 0; i < heights.length; i += every) pts.push([x(i * step), y(heights[i])]);
  if ((heights.length - 1) % every) pts.push([w, y(heights.at(-1))]);
  const r = (v) => Math.round(v * 10) / 10;
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${r(px)} ${r(py)}`).join('');
  return { line, area: `${line}L${w} ${h}L0 ${h}Z`, x, y, lo: Math.round(lo), hi: Math.round(hi) };
}

/* ---------- Daylight ---------- */

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440587.5, J2000 = 2451545;

// Sunrise and sunset around a moment at a place (the sunrise equation; a
// minute or two out at most). Near the equator the sun always rises and sets.
export function sunTimes(at, lat, lng) {
  const jd = at / DAY_MS + J1970;
  // The solar noon nearest the moment, counted in days from the year 2000.
  const n = Math.round(jd - J2000 - 0.0009 + lng / 360);
  const jStar = n + 0.0009 - lng / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const L = (M + C + 180 + 102.9372) % 360;
  const transit = J2000 + jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * L * RAD);
  const sinD = Math.sin(L * RAD) * Math.sin(23.4397 * RAD);
  const cosD = Math.cos(Math.asin(sinD));
  const cosW = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinD) / (Math.cos(lat * RAD) * cosD);
  if (cosW <= -1 || cosW >= 1) return null;
  const w = Math.acos(cosW) / RAD;
  const toMs = (j) => Math.round((j - J1970) * DAY_MS);
  return { rise: toMs(transit - w / 360), set: toMs(transit + w / 360), noon: toMs(transit) };
}

// Whether it's dark at a place now: before sunrise or after sunset.
export function isDark(now, lat, lng) {
  const sun = sunTimes(now, lat, lng);
  return !!sun && (now < sun.rise || now > sun.set);
}

// Whether a hike starting now ends in the dark: 'dark' (it already is),
// 'after' (you'd get there after sunset), 'close' (within half an hour of it),
// or null.
export function darkness(now, seconds, lat, lng) {
  const sun = sunTimes(now, lat, lng);
  if (!sun) return null;
  const end = now + seconds * 1000;
  if (now < sun.rise - 20 * 60000 || now > sun.set) return { kind: 'dark', sun };
  if (end > sun.set) return { kind: 'after', sun, end };
  if (end > sun.set - 30 * 60000) return { kind: 'close', sun, end };
  return null;
}

/* ---------- Where you've walked ---------- */

const MIN_STEP_M = 10;        // a new point every 10 m walked
const MAX_POINTS = 4000;
const POOR_FIX_M = 50;        // a fix this unsure isn't counted
const SETTLE_M = { dem: 4, gps: 10 };   // up or down this much before it counts

// A hike as it goes: where it started, the trail of points behind you, how far
// you've walked, and how far up and down. Kept on the phone, so a reload or a
// closed app doesn't lose it.
export class HikeLog {
  constructor(saved = null) {
    const s = saved && typeof saved === 'object' ? saved : {};
    this.start = s.start && Number.isFinite(s.start.lng) && Number.isFinite(s.start.lat) ? { lng: s.start.lng, lat: s.start.lat, at: Number(s.start.at) || Date.now() } : null;
    // Each point [lng, lat], with the height there when it was known.
    this.points = Array.isArray(s.points) ? s.points.filter((p) => Array.isArray(p) && (p.length === 2 || p.length === 3) && p.every(Number.isFinite)) : [];
    this.dist = Number(s.dist) || 0;
    this.up = Number(s.up) || 0;
    this.down = Number(s.down) || 0;
    this.top = Number.isFinite(s.top) ? s.top : null;
    this.base = Number.isFinite(s.base) ? s.base : null;
    this.source = s.source || null;
    this.height = Number.isFinite(s.height) ? s.height : null;
  }

  // A new fix, and the height there if known ({ m, source: 'dem' | 'gps' }).
  // Says whether anything changed.
  add(fix, height = null) {
    if (!fix || !Number.isFinite(fix.lng) || !Number.isFinite(fix.lat)) return false;
    if ((fix.accuracy ?? 0) > POOR_FIX_M) return false;
    const here = [Math.round(fix.lng * 1e6) / 1e6, Math.round(fix.lat * 1e6) / 1e6];
    if (!this.start) this.start = { lng: here[0], lat: here[1], at: fix.time || Date.now() };
    let changed = false;
    if (height && Number.isFinite(height.m)) {
      const m = Math.round(height.m);
      if (m !== this.height) { this.height = m; changed = true; }
    }
    const last = this.points.at(-1);
    const moved = last ? haversine(last, here) : Infinity;
    if (last && moved < MIN_STEP_M) return changed;
    this.points.push(height && Number.isFinite(height.m) ? [...here, Math.round(height.m)] : here);
    if (last) this.dist += moved;
    if (this.points.length > MAX_POINTS) this.points = this.points.filter((p, i, a) => i % 2 === 0 || i === a.length - 1);
    // Up and down only as you go, so standing still doesn't climb, and a change
    // of source (the map's heights, or the GPS's) doesn't count as a climb.
    if (height && Number.isFinite(height.m)) {
      const m = height.m;
      if (this.base == null || height.source !== this.source) {
        this.base = m;
        this.source = height.source;
      } else {
        const settle = SETTLE_M[height.source] || SETTLE_M.gps;
        if (m - this.base >= settle) { this.up += m - this.base; this.base = m; } else if (this.base - m >= settle) { this.down += this.base - m; this.base = m; }
      }
      this.top = this.top == null ? m : Math.max(this.top, m);
    }
    return true;
  }

  seconds(now = Date.now()) { return this.start ? Math.max(0, (now - this.start.at) / 1000) : 0; }

  toJSON() {
    return {
      start: this.start,
      points: this.points,
      dist: Math.round(this.dist),
      up: Math.round(this.up),
      down: Math.round(this.down),
      top: this.top,
      base: this.base,
      source: this.source,
      height: this.height,
    };
  }
}
