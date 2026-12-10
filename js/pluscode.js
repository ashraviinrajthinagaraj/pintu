// Plus Codes (Open Location Code): an address for anywhere, used where streets
// have no names or numbers (much of Africa, the Gulf, rural Asia). "6PH57VP3+PR"
// is a spot about 14 m across; "7VP3+PR" the same spot, near wherever you are.
// Typed into search they're found; shared, a place carries its own. From the
// open specification (github.com/google/open-location-code, Apache 2.0).
//
// Saudi Arabia's national short address (four letters and four numbers,
// "RRRD2929") is recognised too, but only Saudi Post's service can say where it
// is, and that needs a key: those are opened in Google Maps instead.

const ALPHABET = '23456789CFGHJMPQRVWX';
const RES = [160000, 8000, 400, 20, 1];   // each pair's step, in 1/8000 of a degree
const STEP = 1 / 8000;

const clipLat = (lat) => Math.min(90 - 1e-9, Math.max(-90, lat));
const normLng = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;

// The ten-digit code for a point: "6PH57VP3+PR".
export function encode(lat, lng) {
  let la = Math.floor((clipLat(lat) + 90) * 8000);
  let lo = Math.floor((normLng(lng) + 180) * 8000);
  let code = '';
  for (let i = 0; i < 5; i++) {
    const a = Math.floor(la / RES[i]), b = Math.floor(lo / RES[i]);
    la -= a * RES[i]; lo -= b * RES[i];
    code += ALPHABET[a] + ALPHABET[b];
    if (i === 3) code += '+';
  }
  return code;
}

const FULL = new RegExp(`^[${ALPHABET}]{8}\\+[${ALPHABET}]{2,3}$`);
const SHORT = new RegExp(`^[${ALPHABET}]{2,6}\\+[${ALPHABET}]{2,3}$`);

// The centre of a full code's square: { lat, lng }, or null.
export function decode(code) {
  const c = String(code || '').toUpperCase().trim();
  if (!FULL.test(c)) return null;
  const digits = c.replace('+', '').slice(0, 10);
  let la = 0, lo = 0;
  for (let i = 0; i < 5; i++) {
    la += ALPHABET.indexOf(digits[2 * i]) * RES[i];
    lo += ALPHABET.indexOf(digits[2 * i + 1]) * RES[i];
  }
  return { lat: (la + 0.5) * STEP - 90, lng: (lo + 0.5) * STEP - 180 };
}

// A short code ("7VP3+PR"), as the spot nearest a reference point.
export function recover(short, ref) {
  const c = String(short || '').toUpperCase().trim();
  if (FULL.test(c)) return decode(c);
  if (!SHORT.test(c) || !ref) return null;
  const missing = 8 - c.indexOf('+');
  if (missing % 2) return null;
  const span = 20 ** (2 - missing / 2);
  const full = encode(ref.lat, ref.lng).slice(0, missing) + c;
  const p = decode(full);
  if (!p) return null;
  let { lat, lng } = p;
  if (ref.lat + span / 2 < lat && lat - span >= -90) lat -= span;
  else if (ref.lat - span / 2 > lat && lat + span <= 90) lat += span;
  if (ref.lng + span / 2 < lng) lng -= span;
  else if (ref.lng - span / 2 > lng) lng += span;
  return { lat, lng };
}

// What someone typed, if it's a Plus Code (with a town after it, which is
// passed over: the code is found near where you are). "7VP3+PR Kuala Lumpur".
export function parsePlusCode(text, near) {
  const first = String(text || '').trim().split(/[\s,]+/)[0];
  const p = recover(first, near);
  if (!p) return null;
  return { name: first.toUpperCase(), detail: 'Plus Code', lat: p.lat, lng: p.lng, country: '' };
}

// A Saudi national short address: four letters, four numbers.
export const isSaudiShort = (text) => /^[A-Z]{4}\d{4}$/i.test(String(text || '').trim());
