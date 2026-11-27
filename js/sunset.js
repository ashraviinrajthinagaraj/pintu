// A sunset spot tonight: viewpoints and beaches near you, the ones that look
// west first (by the way a viewpoint is mapped as facing, or a beach on a
// coast that faces the sunset), with when the sun goes down and when to leave
// to be there twenty minutes before.

import { sunTimes } from './hike.js';

const EARLY_MS = 20 * 60000;   // there this long before the sun goes

const COMPASS = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 };

// A direction tag ("W", "250", "200-320") as degrees, or null.
export function directionOf(v) {
  const s = String(v || '').trim().toUpperCase();
  if (!s) return null;
  if (COMPASS[s] != null) return COMPASS[s];
  const range = /^(\d{1,3})\s*-\s*(\d{1,3})$/.exec(s);
  if (range) {
    const a = Number(range[1]), b = Number(range[2]);
    const mid = b >= a ? (a + b) / 2 : ((a + b + 360) / 2) % 360;
    return mid % 360;
  }
  const n = Number(s);
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : null;
}

// The coasts that face the sunset: the Strait of Malacca side of the Peninsula
// (Penang, Perak, Selangor, Negeri Sembilan, Melaka and west Johor), Langkawi,
// and Sabah's west coast. Rough boxes, enough to tell a west-coast beach.
const WEST_COASTS = [
  [99.5, 1.2, 102.2, 6.8],     // [west, south, east, north]
  [115.3, 4.6, 116.6, 7.1],
];
const onWestCoast = (p) => WEST_COASTS.some(([w, s, e, n]) => p.lng >= w && p.lng <= e && p.lat >= s && p.lat <= n);

// true: it faces the sunset; false: it doesn't; null: not known.
export function facesSunset(place) {
  const d = directionOf(place.direction);
  if (d != null) return d >= 200 && d <= 340;
  if (place.kind === 'beach') return onWestCoast(place) ? true : null;
  return null;
}

// West-facing first, then those not known, nearest first within each; none known to face away.
export function pickSunset(places, most = 12) {
  const rank = (p) => (facesSunset(p) === true ? 0 : 1);
  return places.filter((p) => facesSunset(p) !== false && (p.name || p.kind === 'viewpoint'))
    .sort((a, b) => rank(a) - rank(b) || a.distance - b.distance)
    .slice(0, most);
}

// When the sun goes down where you are, tonight or (after it) tomorrow.
export function nextSunset(now, at) {
  const today = sunTimes(now, at.lat, at.lng)?.set;
  if (Number.isFinite(today) && today > now) return today;
  return sunTimes(now + 86400e3, at.lat, at.lng)?.set ?? null;
}

// When to leave to be there before the sun goes, given the drive's seconds.
export const leaveBy = (sunset, driveS) => sunset - EARLY_MS - driveS * 1000;
