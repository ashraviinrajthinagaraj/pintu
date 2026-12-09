// What the law allows about speed camera warnings, country by country. Most
// countries allow an app to say where cameras are (Turkey and Malaysia do; it's
// radar detectors, which sense a camera's signal, that some ban). A few don't:
//  - banned: Switzerland, Liechtenstein, Cyprus, North Macedonia and Kuwait
//    don't allow camera warnings at all;
//  - driver: in Germany the driver mustn't use them; a passenger may, so
//    they're shown when Pintu is set for a passenger;
//  - zones: France allows only "danger zones", a stretch of road to take care
//    on, never a camera's place.
// From TomTom's "Are speed camera warnings legal?" (2026), with Germany's
// StVO §23 (1c) and France's décret n° 2012-3.
// Where Pintu can't tell which country a camera is in, it goes by the country
// you're in.

export const CAMERA_LAW = {
  CH: 'banned', LI: 'banned', CY: 'banned', MK: 'banned', KW: 'banned',
  DE: 'driver',
  FR: 'zones',
};
export const cameraLaw = (cc) => CAMERA_LAW[String(cc || '').toUpperCase()] || null;

// A danger zone is a stretch this long, the same squares along the road for
// every camera in it, so where it starts says nothing about where one is.
export const ZONE_FAST_M = 4000;   // motorways and fast roads
export const ZONE_M = 2000;        // everywhere else
export const zoneLength = (limitKmh) => (limitKmh >= 110 ? ZONE_FAST_M : ZONE_M);

// Cameras as the law allows: `kept` are fine to show; `held` the countries
// whose cameras were left out (or made into zones), for saying why. `countryOf`
// answers a camera's country, or null/undefined if it can't tell.
export function lawfulCameras(cameras, countryOf, fallback = null, { passenger = false } = {}) {
  const kept = [];
  const held = new Set();
  for (const cam of cameras || []) {
    const cc = (countryOf(cam.lng, cam.lat) || fallback || '').toUpperCase();
    const law = cameraLaw(cc);
    if (!law || (law === 'driver' && passenger)) { kept.push(cam); continue; }
    held.add(cc);
    // France: kept only as the zone it's in, never drawn.
    if (law === 'zones') kept.push({ ...cam, zoned: true });
  }
  return { kept, held };
}

// Zoned cameras along a route, placed (with `along`), as the zones they're in:
// one per square of road, however many cameras it has.
export function toZones(placed) {
  const out = [];
  const zones = new Map();
  for (const cam of placed) {
    if (!cam.zoned) { out.push(cam); continue; }
    const len = zoneLength(cam.limit ?? 0);
    const start = Math.floor(cam.along / len) * len;
    const key = `${len}:${start}`;
    if (zones.has(key)) continue;
    const zone = { id: `zone:${key}`, zone: true, along: start, end: start + len, length: len };
    zones.set(key, zone);
    out.push(zone);
  }
  return out.sort((a, b) => a.along - b.along);
}

// Only cameras with a place: zones aren't drawn on the map or counted.
export const shownCameras = (list) => (list || []).filter((c) => !c.zoned && !c.zone);
