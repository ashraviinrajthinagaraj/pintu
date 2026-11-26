// Roads you know: on the drives you make every day, Pintu needn't tell you
// every turn. Each real drive notes the stretches of road it went along, and
// which way (patches about 200 m across, in eight directions); one driven on
// three different days is known. A turn on a known stretch is passed over in
// silence; one somewhere new, or off the usual way, is said as ever, as are the
// warnings. Kept on the phone only.

import { bearing } from './geo.js';
import { pointAt } from './motion.js';

const CELL = 0.002;            // degrees: about 220 m
export const KNOWN_TIMES = 3;  // driven on this many different trips
export const KNOWN_KEPT = 12000;
const NOTE_EVERY_M = 100;

export function cellKey(lng, lat, heading) {
  const dir = Math.round((((heading % 360) + 360) % 360) / 45) % 8;
  return `${Math.round(lat / CELL)}:${Math.round(lng / CELL)}:${dir}`;
}

// The stretches one drive goes along, noted every 100 m.
export class TripCells {
  constructor() { this.keys = new Set(); this.last = null; }

  add(lng, lat, heading) {
    if (!Number.isFinite(heading)) return;
    if (this.last) {
      const k = 111320 * Math.cos((lat * Math.PI) / 180);
      if (Math.hypot((lng - this.last[0]) * k, (lat - this.last[1]) * 110574) < NOTE_EVERY_M) return;
    }
    this.last = [lng, lat];
    this.keys.add(cellKey(lng, lat, heading));
  }
}

// What's known, with one more drive added: each stretch once a drive. The least
// driven go first when there's too much to keep.
export function withTrip(known, keys, kept = KNOWN_KEPT) {
  const out = { ...(known || {}) };
  for (const k of keys) out[k] = (out[k] || 0) + 1;
  const all = Object.entries(out);
  if (all.length <= kept) return out;
  // Of those driven as often, this drive's are kept.
  const fresh = new Set(keys);
  return Object.fromEntries(all.sort((a, b) => b[1] - a[1] || fresh.has(b[0]) - fresh.has(a[0])).slice(0, kept));
}

const knownKey = (known, key) => (known?.[key] || 0) >= KNOWN_TIMES;

// Whether you know the road at `s` along a route, going the way it goes.
export function knownAt(known, route, s) {
  const a = pointAt(route, Math.max(0, s - 60));
  const b = pointAt(route, s);
  if (a[0] === b[0] && a[1] === b[1]) return false;
  return knownKey(known, cellKey(b[0], b[1], bearing(a, b)));
}

// How much of a route you know, 0 to 1.
export function knownShare(known, route) {
  if (!route?.length || !known) return 0;
  let all = 0, yes = 0;
  for (let s = 60; s <= route.length; s += NOTE_EVERY_M) {
    all++;
    if (knownAt(known, route, s)) yes++;
  }
  return all ? yes / all : 0;
}

// Quiet on this route: most of it known.
export const QUIET_SHARE = 0.8;
// The prompts that can go unsaid on a known stretch: turns, not stops or arrival.
export const QUIET_KINDS = new Set(['intro', 'far', 'now', 'continue', 'repeat']);
