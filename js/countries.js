// What changes from one country to the next for someone driving: who to call in
// an emergency, the time on the clocks, whether the signs are in mph, and which
// country a point is in. Malaysia's neighbours have more in borders.js (papers,
// checkpoints' hours, the rules that differ).
import { CONFIG } from './config.js';
import { homeCountryAt } from './kept-area.js';
import { countryOf } from './world.js';
import { WORLD_EMERGENCY } from './emergency-world.js';

// Emergency numbers, as listed by Microsoft's "Emergency numbers for countries"
// (Teams' reference, 2026) and, for Southeast Asia by service, SEAsia.co's
// "Southeast Asia emergency numbers" (September 2026). `one` is a number for
// everything; otherwise police, ambulance and fire. Every other country's are
// from Wikipedia's list (emergency-world.js). Where none is known, 112 reaches
// the emergency services from most mobile phones.
const EU = ['AT', 'BE', 'BG', 'HR', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IT', 'LV', 'LT', 'LU', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'NO', 'CH', 'IS'];
export const EMERGENCY = {
  ...WORLD_EMERGENCY,
  MY: { one: '999' },
  SG: { police: '999', ambulance: '995', fire: '995' },
  BN: { police: '993', ambulance: '991', fire: '995' },
  TH: { police: '191', ambulance: '1669', fire: '199' },
  LA: { police: '1191', ambulance: '1195', fire: '1190' },
  KH: { police: '117', ambulance: '119', fire: '118' },
  VN: { police: '113', ambulance: '115', fire: '114' },
  MM: { police: '199', ambulance: '192', fire: '191' },
  ID: { one: '112', police: '110', ambulance: '119', fire: '113' },
  TL: { police: '112', ambulance: '110', fire: '115' },
  PH: { one: '911' },
  JP: { police: '110', ambulance: '119', fire: '119' },
  KR: { police: '112', ambulance: '119', fire: '119' },
  CN: { police: '110', ambulance: '120', fire: '119' },
  TW: { police: '110', ambulance: '119', fire: '119' },
  HK: { one: '999' },
  MO: { one: '999' },
  IN: { one: '112' },
  BD: { one: '999' },
  NP: { police: '100', ambulance: '102', fire: '101' },
  PK: { police: '15', ambulance: '1122', fire: '16' },
  AU: { one: '000' },
  NZ: { one: '111' },
  GB: { one: '999' },
  IE: { one: '112' },
  US: { one: '911' },
  CA: { one: '911' },
  SA: { one: '911' },
  AE: { police: '999', ambulance: '998', fire: '997' },
  QA: { one: '999' },
  TR: { one: '112' },
  ZA: { one: '112', police: '10111', ambulance: '10177' },
  ...Object.fromEntries(EU.map((cc) => [cc, { one: '112' }])),
};

// Who to call: the number to ring first (the one for everything, or an
// ambulance), and the rest; `known` false where it's only 112, the mobile standard.
export function emergencyFor(cc) {
  const e = EMERGENCY[String(cc || '').toUpperCase()];
  if (!e) return { call: '112', known: false };
  return { call: e.one || e.ambulance, police: e.police, ambulance: e.ambulance, fire: e.fire, one: e.one, known: true };
}

// Where the road signs give speeds in miles an hour.
export const MPH = new Set(['GB', 'US', 'LR', 'BS', 'BZ', 'KY', 'VG', 'VI', 'AG', 'DM', 'GD', 'KN', 'LC', 'VC', 'TC', 'MS', 'FK', 'PR', 'GU', 'AS', 'MP', 'JE', 'GG', 'IM']);
export const usesMph = (cc) => MPH.has(String(cc || '').toUpperCase());
export const KMH_PER_MPH = 1.609344;

// A country's usual car speed limits where no sign says otherwise, as
// Wikipedia's "Speed limits by country" sets them out (November 2026): in
// towns, outside them, and on motorways or expressways. Shown, not used as the
// limit where none is mapped: a guessed limit on the screen would be worse than
// none. Where Wikipedia doesn't list a country (Laos, Cambodia, Myanmar), none.
export const LIMITS = {
  TH: ['80', '90', '120'],
  SG: ['50', '60', '90'],
  BN: ['50', '80', '100'],
  VN: ['50–60', '60–90', '120'],
  ID: ['40–60', '80', '80–100'],
  PH: ['20–60', '40–80', '100'],
  JP: ['60', '60', '80–120'],
  KR: ['50', '80', '80–120'],
  CN: ['30–60', '80', '100–120'],
  IN: ['50', '60', '120'],
  AU: ['50', '100', '110'],
  NZ: ['50', '100', '100–110'],
  GB: ['30', '60', '70'],
  FR: ['50', '80', '130'],
  DE: ['50', '100', '130'],
};
export const limitsFor = (cc) => LIMITS[String(cc || '').toUpperCase()] || null;

/* ---------- The time there ---------- */

// Minutes ahead of UTC in a time zone at a moment, or null.
export function offsetAt(zone, ms = Date.now()) {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value || '';
    const m = /GMT(?:([+-])(\d{1,2})(?::(\d\d))?)?/.exec(part);
    if (!m) return null;
    return m[1] ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) : 0;
  } catch {
    return null;
  }
}

// A country's time zone where it is (by longitude where a country has several:
// Bali keeps Makassar's time, Jakarta its own), or null if the phone can't say.
export function zoneFor(cc, lng, ms = Date.now()) {
  let zones;
  try {
    const locale = new Intl.Locale(`und-${String(cc || '').toUpperCase()}`);
    zones = locale.getTimeZones?.() ?? locale.timeZones;
  } catch {
    return null;
  }
  if (!zones?.length) return null;
  if (zones.length === 1 || !Number.isFinite(lng)) return zones[0];
  const solar = (lng / 15) * 60;
  return zones.map((z) => [z, offsetAt(z, ms)]).filter(([, o]) => o != null).sort((a, b) => Math.abs(a[1] - solar) - Math.abs(b[1] - solar))[0]?.[0] || zones[0];
}

// A place's clock at a moment, if it differs from this phone's: { zone, ahead }
// (minutes ahead of the phone, negative behind), or null where it's the same.
export function clockThere(place, ms = Date.now()) {
  if (!place?.country) return null;
  const zone = zoneFor(place.country, place.lng, ms);
  const there = zone && offsetAt(zone, ms);
  if (there == null) return null;
  const here = -new Date(ms).getTimezoneOffset();
  return there === here ? null : { zone, ahead: there - here };
}

/* ---------- Which country ---------- */

// The country a point is in: at once in Malaysia, Singapore and Brunei; from
// the outlines kept with the app elsewhere (world.js), with or without signal;
// failing those, the search server's reverse lookup (kept for the 0.25° square).
const known = new Map();
export async function countryAt(lng, lat, { fetchImpl = (...a) => fetch(...a), signal } = {}) {
  const home = await homeCountryAt(lng, lat).catch(() => null);
  if (home) return home;
  const drawn = await countryOf(lng, lat, { fetchImpl }).catch(() => null);
  if (drawn) return drawn;
  const key = `${Math.round(lng * 4)},${Math.round(lat * 4)}`;
  if (known.has(key)) return known.get(key);
  const params = new URLSearchParams({ lat: lat.toFixed(4), lon: lng.toFixed(4), limit: '1' });
  const res = await fetchImpl(`${CONFIG.search.reverseUrl}?${params}`, { signal });
  if (!res.ok) throw new Error(`reverse ${res.status}`);
  const cc = String((await res.json())?.features?.[0]?.properties?.countrycode || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return null;
  known.set(key, cc);
  return cc;
}
export const forgetCountries = () => known.clear();
