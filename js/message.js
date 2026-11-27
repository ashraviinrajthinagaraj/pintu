// A message to someone in one tap: "Dah sampai" when you arrive, "5 minit lagi"
// to someone you're picking up. Pintu sends nothing itself: it opens WhatsApp
// with the words written (or, with no number, the phone's own share sheet), and
// you press send.

// A Malaysian number as WhatsApp wants it: digits only, with the country code.
// "012-345 6789" and "+60 12-345 6789" are both "60123456789". Null if it
// doesn't look like a phone number.
export function waNumber(phone) {
  let d = String(phone || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = `60${d.slice(1)}`;
  d = d.replace(/\D/g, '');
  return d.length >= 9 && d.length <= 15 ? d : null;
}

export function waLink(phone, text) {
  const n = waNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}

// Send `text` to `phone` by WhatsApp, or offer it to the share sheet. Resolves
// to how: 'wa', 'share', 'copy' or null (nothing could be done, or cancelled).
export async function sendMessage({ phone, text, open = (url) => window.open(url, '_blank', 'noopener'), nav = globalThis.navigator }) {
  const link = waLink(phone, text);
  if (link) { open(link); return 'wa'; }
  if (nav?.share) {
    try { await nav.share({ text }); return 'share'; } catch { return null; }
  }
  if (nav?.clipboard?.writeText) {
    try { await nav.clipboard.writeText(text); return 'copy'; } catch { return null; }
  }
  return null;
}

// How soon to say "nearly there" to someone being picked up.
export const PICKUP_SOON_S = 5 * 60;
export const PICKUP_LEAST_S = 60;       // closer than this, it's "I'm here" instead
export const pickupDue = (secondsAway) => Number.isFinite(secondsAway) && secondsAway <= PICKUP_SOON_S && secondsAway >= PICKUP_LEAST_S;

// A text message with the words already in, for the phone's own messages app:
// it goes as an SMS, which needs no mobile data.
export const smsLink = (text) => `sms:?body=${encodeURIComponent(text)}`;
