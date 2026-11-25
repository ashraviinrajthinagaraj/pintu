// Fill up before the border: the last petrol station on the way before it,
// and why it matters there. Brunei turns back a foreign car with less than
// three-quarters of a tank (from 1 April 2026); petrol costs much more in
// Singapore and in Thailand than at home.
export const LOOK_BACK_M = 60000;          // a station this far before the border still counts
export const SAY_AHEAD_M = 15000;          // said this far before the station
export const WHY = { BN: 'fillBn', SG: 'fillSg', TH: 'fillTh' };

// The last station before the border: [{ along, name }] ranked along the route.
export function lastStation(stations, borderS) {
  return (stations || [])
    .filter((p) => Number.isFinite(p.along) && p.along < borderS - 200 && p.along > borderS - LOOK_BACK_M)
    .reduce((best, p) => (!best || p.along > best.along ? p : best), null);
}

// While driving: the station coming up, once, when it's the last before a border.
export function fillAhead(fills, s) {
  for (const f of fills || []) {
    if (!f.station) continue;
    const ahead = f.station.along - s;
    if (ahead > 0 && ahead <= SAY_AHEAD_M) return { ...f, ahead };
  }
  return null;
}
