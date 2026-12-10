// Average speed checks: two cameras some kilometres apart that time you between
// them (Turkey's EDS "ortalama hız" corridors, Britain's average speed cameras,
// Italy's Tutor, Austria's Section Control, the Netherlands' trajectcontrole).
// Slowing for the camera doesn't help there; your average over the stretch
// does. Mapped in OpenStreetMap as an enforcement relation (type=enforcement,
// enforcement=average_speed) whose `from` and `to` members are where it starts
// and ends; © OpenStreetMap contributors, ODbL. Only what's mapped.
import { kmhOf } from './geo.js';
import { placeOnRoute } from './places.js';

export const OFF_M = 30;        // a start or end this close to the route is on it
export const MIN_M = 500;       // shorter than this, it's not a stretch
export const PAD_M = 200;

export const averageQuery = ([s, w, n, e]) => `[out:json][timeout:25];rel["type"="enforcement"]["enforcement"="average_speed"](${s},${w},${n},${e});out geom;`;

// { id, from: {lat,lng}, to: {lat,lng}, limit } for each relation with both ends.
export function parseAverage(elements) {
  const out = [];
  for (const el of elements || []) {
    if (el.type !== 'relation') continue;
    const tags = el.tags || {};
    const ends = (role) => (el.members || []).filter((m) => m.role === role && Number.isFinite(m.lat) && Number.isFinite(m.lon)).map((m) => ({ lat: m.lat, lng: m.lon }));
    const from = ends('from')[0], to = ends('to')[0];
    if (!from || !to) continue;
    const limit = kmhOf(tags.maxspeed);
    out.push({ id: `relation/${el.id}`, from, to, limit: limit >= 5 && limit <= 160 ? limit : null });
  }
  return out;
}

// Those on the route in its direction, in order: { id, fromS, toS, limit }.
export function averageOnRoute(route, zones) {
  const out = [];
  for (const z of zones || []) {
    const a = placeOnRoute(route, z.from, 0), b = placeOnRoute(route, z.to, 0);
    if (!a || !b || a.off > OFF_M || b.off > OFF_M) continue;
    // The other way's check, mapped from where this one ends.
    if (b.along - a.along < MIN_M) continue;
    if (out.some((o) => Math.abs(o.fromS - a.along) < 100)) continue;
    out.push({ id: z.id, fromS: a.along, toS: b.along, length: b.along - a.along, limit: z.limit, at: z.from });
  }
  return out.sort((x, y) => x.fromS - y.fromS);
}

// The check you're in (`inside`) or coming to within `warn` metres.
export function averageAhead(zones, s, warn) {
  for (const z of zones || []) {
    if (s > z.toS) continue;
    if (s >= z.fromS) return { zone: z, inside: true, left: z.toS - s, ahead: 0 };
    return z.fromS - s <= warn ? { zone: z, inside: false, ahead: z.fromS - s, left: z.length } : null;
  }
  return null;
}

// Your average since the start of the check, in km/h: from where you were along
// it and when. `entry` is { s, t } as you passed its start.
export function averageSoFar(entry, s, now) {
  if (!entry) return null;
  const metres = s - entry.s, secs = (now - entry.t) / 1000;
  if (metres < 200 || secs < 10) return null;
  return (metres / secs) * 3.6;
}
