// The next buses and trains from a stop or a station, as its boards show them:
// each line in its colour, where it's going, and how long until it leaves (live,
// where the operator shares that). Asked of Pintu's server, which asks Transitous.
import { colourOf, JourneyError, placeName, rideKind, textOn } from './journeys.js';

export const REFRESH_MS = 30000;
export const SHOWN = 6;

// The kinds of place on the map that are stops: bus stops and stations, the
// LRT's and the MRT's, KTM's, the monorail's and the ferries'.
const STOP_KINDS = new Set(['bus', 'bus_stop', 'bus_station', 'railway', 'station', 'halt', 'subway', 'subway_entrance', 'train_station',
  'tram_stop', 'light_rail', 'monorail', 'ferry_terminal', 'public_transport', 'stop_position', 'platform']);
const STOP_NAME = /\b(LRT|MRT|KTM|BRT|ETS|Monorel|Monorail|Stesen|Station|Hentian|Perhentian|Terminal|Bus Stop|Komuter)\b/i;

export function isStop(place) {
  if (!place || place.isCar || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return false;
  if ([].concat(place.kind || []).some((k) => STOP_KINDS.has(k))) return true;
  return STOP_NAME.test(place.name || '');
}

const ms = (iso) => (iso ? Date.parse(iso) : NaN);

// The server's answer made ready to show.
export function prepareDepartures(json) {
  const list = (json?.departures || []).map((d) => {
    const kind = rideKind(d.mode, d.agency);
    const name = String(d.name || '').trim();
    const colour = colourOf(d.colour, kind, name);
    const at = ms(d.at);
    const planned = ms(d.planned);
    return {
      kind,
      name,
      colour,
      text: textOn(colour),
      toward: placeName(d.toward || ''),
      at,
      planned,
      track: d.track || '',
      live: !!d.live,
      cancelled: !!d.cancelled,
      late: d.live && Number.isFinite(planned) ? Math.round((at - planned) / 1000) : null,
    };
  }).filter((d) => Number.isFinite(d.at));
  return { stop: json?.stop ? { name: placeName(json.stop.name), lat: json.stop.lat, lng: json.stop.lon } : null, list };
}

// Those still to leave, a minute's grace for one at the platform.
export const stillToGo = (list, now = Date.now()) => list.filter((d) => d.at >= now - 30000);

// "Now", minutes, or the clock: [kind, n].
export function whenLeaves(at, now = Date.now()) {
  const min = Math.floor((at - now) / 60000);
  if (min < 1) return ['now', 0];
  if (min < 60) return ['min', min];
  return ['clock', at];
}

export async function fetchDepartures({ server, lat, lng, name = '', version = '', fetchImpl = (...a) => fetch(...a), signal } = {}) {
  if (!server) throw new JourneyError('unavailable');
  const u = new URL(`${server}/departures`);
  u.searchParams.set('lat', lat.toFixed(5));
  u.searchParams.set('lng', lng.toFixed(5));
  if (name) u.searchParams.set('name', name.slice(0, 80));
  if (version) u.searchParams.set('v', version);
  let res;
  try {
    res = await fetchImpl(u.href, { signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new JourneyError('offline');
  }
  if (res.status === 429) throw new JourneyError('busy');
  if (!res.ok) throw new JourneyError('unavailable');
  return prepareDepartures(await res.json());
}
