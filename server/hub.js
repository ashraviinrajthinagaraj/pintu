// The few things Pintu's phones share with each other, held for hours, not kept:
//
//   a live trip someone has shared with a link   (gone 1 hour after it ends, or 12 hours on)
//   road reports: police, accidents, hazards    (each gone after an hour or a few)
//   convoys: friends driving to the same place  (gone 12 hours after the last move)
//   morning alerts: home, work and a time       (until switched off)
//   a parking reminder: when the time paid ends (gone an hour after it ends)
//   toll fares drivers say they paid, at a plaza and after which plaza (a year)
//   map fixes: a light, bump or camera missing from the map, or one that's gone (two years)
//   food: a room friends choose where to eat in (a day), "Dah buka?" (a day),
//         and each week's Lawan vote (a year)
//
// One Durable Object holds it all in its own small SQLite database. Nothing here
// says who anyone is: names are whatever people type, and a phone is a random code.

import { allowedStart, followLink } from './links.js';

// Malaysia has no summer time, so local time is always eight hours ahead.
export const LOCAL_OFFSET_MS = 8 * 3600e3;

export const SHARE_MS = 12 * 3600e3;
export const SHARE_AFTER_MS = 3600e3;         // "arrived" stays readable this long
export const SHARE_QUIET_MS = 30 * 60e3;      // no word from the phone in this long: over
export const CONVOY_MS = 12 * 3600e3;
export const MEMBER_STALE_MS = 10 * 60e3;
export const CONVOY_MAX = 12;
// And at a fuel station: a long queue, or none to sell (where fuel runs short).
export const REPORT_LIFE_MIN = { police: 60, crash: 90, hazard: 180, jam: 45, closed: 360, fuelQueue: 90, noFuel: 360 };
export const REPORT_SAME_M = 150;
export const REPORTS_PER_HOUR = 12;
export const COMMUTE_PER_RUN = 15;
export const TESTS_PER_DAY = 5;
const MESSAGE_MS = 3 * 3600e3;
export const PARKING_WARN_MS = 10 * 60e3;     // the reminder comes this long before the time is up
export const PARKING_MAX_MS = 24 * 3600e3;
export const REMINDERS_PER_RUN = 30;
export const FARES_PER_DAY = 60;              // one phone, in a day
export const FARES_KEEP_MS = 400 * 86400e3;
export const FARES_SHOWN = 20;                // the newest, per plaza
const PLAZA = /^(node|way)\/\d{1,12}$/;
// A hike shared with someone at home: they see where you were last, and are
// told if you're not back by the time you gave.
export const HIKE_MAX_MS = 48 * 3600e3;         // a hike's link lasts at most this long
export const HIKE_KEEP_MS = 24 * 3600e3;        // and stays readable this long after it ends
export const HIKE_TRACK_MAX = 1500;             // points of the way you've come, the newest kept
export const HIKE_POINTS_PER_CALL = 500;
export const HIKE_WATCHERS_MAX = 5;
export const HIKE_AGAIN_MS = 3600e3;            // a second word, an hour after the first
export const HIKES_PER_RUN = 20;
// Someone to tell after a crash: whoever opened your invitation and allowed
// notifications is woken if Pintu thinks you've crashed and you don't answer.
export const GUARD_WATCHERS_MAX = 5;
export const GUARD_ALERT_MS = 24 * 3600e3;      // an alert stays readable this long
export const GUARD_EVERY_MS = 10 * 60e3;        // at most one alert in this long
export const GUARD_IDLE_MS = 30 * 86400e3;      // an invitation nobody took is dropped after this
// A phone's things on the way to another phone, locked there with a code the hub never sees.
export const MOVE_KEEP_MS = 7 * 86400e3;
export const MOVE_MAX = 500000;
export const MOVES_MAX = 500;                  // waiting at once, from everyone
const MOVE_ID = /^[0-9a-f]{32}$/;
const MOVE_DATA = /^[A-Za-z0-9+/]+={0,2}$/;
export const MARK_KINDS = ['light', 'bump', 'camera'];
export const MARKS_PER_DAY = 40;
export const MARKS_KEEP_MS = 730 * 86400e3;
export const MARK_SAME_M = 30;
const MARK_REF = /^(node|way|mark)\/\d{1,12}$/;
const MARKS_BOX_DEG = 8;
const PUSH_SUB = 'https://ashraviinrajthinagaraj.github.io/pintu/';
// Food. "Where we makan?": a room with a few places in it, where friends each say
// which they'd go to. "Dah buka?": someone at a place says it's open, or shut.
// Lawan: each week, two things to eat, and which everyone would have.
export const ROOM_MS = 24 * 3600e3;            // a room lasts a day from its last vote
export const ROOM_PLACES_MAX = 12;
export const ROOM_MEMBERS_MAX = 20;
export const ROOMS_PER_DAY = 20;               // one phone, in a day
export const SAID_KEEP_MS = 24 * 3600e3;
export const SAID_SHOWN_MS = 3 * 3600e3;       // what's handed out: the last three hours
export const SAID_PER_DAY = 60;
export const SAID_AGAIN_MS = 30 * 60e3;        // the same phone at the same place: one answer in this long
const SAID_BOX_DEG = 0.8;           // about 38 km each way from you
export const LAWAN_KEEP_MS = 400 * 86400e3;
const FOOD_PLACE = /^((node|way|relation)\/\d{1,12}|-?\d{1,3}\.\d{4},-?\d{1,3}\.\d{4})$/;

// Push services the server will send to, and nothing else.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, key TEXT, name TEXT, dest TEXT, pos TEXT, eta INTEGER, remaining INTEGER, started INTEGER, updated INTEGER, seen INTEGER, ended INTEGER, arrived INTEGER);
CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, lng REAL, lat REAL, heading REAL, at INTEGER, expires INTEGER, up INTEGER, down INTEGER, device TEXT);
CREATE INDEX IF NOT EXISTS reports_place ON reports (lat, lng);
CREATE TABLE IF NOT EXISTS convoys (id TEXT PRIMARY KEY, dest TEXT, started INTEGER, touched INTEGER);
CREATE TABLE IF NOT EXISTS members (convoy TEXT, member TEXT, key TEXT, name TEXT, pos TEXT, eta INTEGER, remaining INTEGER, at INTEGER, left INTEGER, PRIMARY KEY (convoy, member));
CREATE TABLE IF NOT EXISTS commuters (id TEXT PRIMARY KEY, key TEXT, endpoint TEXT UNIQUE, home TEXT, work TEXT, time TEXT, days TEXT, slow_only INTEGER, lang TEXT, sent_day TEXT, message TEXT, message_at INTEGER, tests_day TEXT, tests INTEGER);
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS fares (id INTEGER PRIMARY KEY AUTOINCREMENT, plaza TEXT, prev TEXT, rm REAL, at INTEGER, device TEXT);
CREATE INDEX IF NOT EXISTS fares_plaza ON fares (plaza, at);
CREATE TABLE IF NOT EXISTS marks (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, action TEXT, lng REAL, lat REAL, heading REAL, ref TEXT, at INTEGER, device TEXT);
CREATE INDEX IF NOT EXISTS marks_at ON marks (lat, lng);
CREATE TABLE IF NOT EXISTS reminders (id TEXT PRIMARY KEY, key TEXT, endpoint TEXT UNIQUE, at INTEGER, until INTEGER, lang TEXT, sent INTEGER, message TEXT, message_at INTEGER);
CREATE TABLE IF NOT EXISTS leaves (id TEXT PRIMARY KEY, key TEXT, endpoint TEXT UNIQUE, at INTEGER, arrive INTEGER, lang TEXT, sent INTEGER, message TEXT, message_at INTEGER);
CREATE TABLE IF NOT EXISTS hikes (id TEXT PRIMARY KEY, key TEXT, name TEXT, pos TEXT, track TEXT, back_by INTEGER, started INTEGER, updated INTEGER, ended INTEGER, alerted INTEGER);
CREATE TABLE IF NOT EXISTS moves (id TEXT PRIMARY KEY, data TEXT, made INTEGER);
CREATE TABLE IF NOT EXISTS hike_watchers (hike TEXT, endpoint TEXT, lang TEXT, message TEXT, message_at INTEGER, PRIMARY KEY (hike, endpoint));
CREATE TABLE IF NOT EXISTS guards (id TEXT PRIMARY KEY, key TEXT, name TEXT, made INTEGER, alert TEXT, alert_at INTEGER, ok_at INTEGER, test INTEGER);
CREATE TABLE IF NOT EXISTS guard_watchers (guard TEXT, endpoint TEXT, lang TEXT, message TEXT, message_at INTEGER, PRIMARY KEY (guard, endpoint));
CREATE TABLE IF NOT EXISTS food_rooms (id TEXT PRIMARY KEY, places TEXT, made INTEGER, touched INTEGER, device TEXT);
CREATE TABLE IF NOT EXISTS food_votes (room TEXT, member TEXT, name TEXT, votes TEXT, at INTEGER, PRIMARY KEY (room, member));
CREATE TABLE IF NOT EXISTS food_said (id INTEGER PRIMARY KEY AUTOINCREMENT, place TEXT, lng REAL, lat REAL, open INTEGER, at INTEGER, device TEXT);
CREATE INDEX IF NOT EXISTS food_said_at ON food_said (lat, lng);
CREATE TABLE IF NOT EXISTS lawan_votes (week TEXT, device TEXT, pick INTEGER, at INTEGER, PRIMARY KEY (week, device));
`;

/* ---------- Checking what phones send ---------- */

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function randomId(n = 10) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}
const isId = (s, n) => typeof s === 'string' && s.length === n && [...s].every((c) => ALPHABET.includes(c));

const text = (s, max) => (typeof s === 'string' ? s.replace(/<[^>]*>/g, '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const finite = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

// A place in a food room, as the phone sends it: its key (its OpenStreetMap id,
// or where it is), its name, where it is, and a word or two about it.
export function cleanFoodPlace(p) {
  const at = cleanPoint(p);
  const key = typeof p?.key === 'string' && FOOD_PLACE.test(p.key) ? p.key : null;
  const name = text(p?.name, 80);
  if (!at || !key || !name) return null;
  return { key, name, lng: at.lng, lat: at.lat, about: text(p.about, 60), halal: ['yes', 'likely', 'porkfree'].includes(p.halal) ? p.halal : null };
}

// The week a moment is in, Malaysia time, as ISO 8601 numbers it: "2026-W49".
export function weekOf(now) {
  const d = new Date(now + LOCAL_OFFSET_MS);
  const day = (d.getUTCDay() + 6) % 7;                 // Monday 0
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const year = thursday.getUTCFullYear();
  const week = 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * 86400e3));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function cleanPoint(p) {
  const lng = finite(p?.lng, -180, 180), lat = finite(p?.lat, -90, 90);
  return lng == null || lat == null ? null : { lng: Math.round(lng * 1e6) / 1e6, lat: Math.round(lat * 1e6) / 1e6 };
}

export function cleanPos(p) {
  const at = cleanPoint(p);
  if (!at) return null;
  const heading = finite(p.heading, 0, 360);
  const speed = finite(p.speed, 0, 120);
  return { ...at, heading: heading == null ? null : Math.round(heading), speed: speed == null ? null : Math.round(speed * 10) / 10 };
}

export function cleanDest(d) {
  const at = cleanPoint(d);
  return at ? { name: text(d.name, 80), ...at } : null;
}

// Points of the way you've come, as [lng, lat], only so many at a time.
const cleanTrack = (pts) => (Array.isArray(pts) ? pts.slice(-HIKE_POINTS_PER_CALL) : [])
  .map((p) => (Array.isArray(p) ? cleanPoint({ lng: p[0], lat: p[1] }) : null))
  .filter(Boolean)
  .map((p) => [p.lng, p.lat]);

const cleanEta = (v, now) => (finite(v, now - 3600e3, now + 2 * 86400e3) == null ? null : Math.round(v));
const cleanRemaining = (v) => { const n = finite(v, 0, 5e6); return n == null ? null : Math.round(n); };

export function metres(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// The endpoint a phone's browser gave for notifications, if it's a real push service.
export function cleanSubscription(sub) {
  if (!sub || typeof sub.endpoint !== 'string' || sub.endpoint.length > 1000) return null;
  let url;
  try { url = new URL(sub.endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !PUSH_HOSTS.test(url.hostname)) return null;
  return { endpoint: url.href };
}

const cleanTime = (s) => (typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : null);
const cleanDays = (d) => {
  if (!Array.isArray(d)) return null;
  const days = [...new Set(d.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
  return days.length ? days : null;
};

/* ---------- Local time ---------- */

export function localNow(now) {
  const d = new Date(now + LOCAL_OFFSET_MS);
  return {
    day: d.toISOString().slice(0, 10),
    weekday: d.getUTCDay(),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}
const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
// Due from the chosen minute until a quarter of an hour after, once a day.
export const COMMUTE_WINDOW_MIN = 15;
export function commuteDue(c, now) {
  const t = localNow(now);
  const days = JSON.parse(c.days || '[]');
  if (!days.includes(t.weekday) || c.sent_day === t.day) return false;
  const from = minutesOf(c.time);
  return t.minutes >= from && t.minutes < from + COMMUTE_WINDOW_MIN;
}

/* ---------- The morning message ---------- */

const mins = (s) => Math.max(1, Math.round(s / 60));
const UNITS = { ms: ['j', 'min'], en: ['hr', 'min'], zh: ['小时', '分钟'], ta: ['மணி', 'நிமி'],
  tr: ['sa', 'dk'], es: ['h', 'min'], ru: ['ч', 'мин'], ar: ['س', 'د'] };
function duration(seconds, lang) {
  const m = mins(seconds);
  const [hour, min] = UNITS[lang] || UNITS.ms;
  if (m < 60) return `${m} ${min}`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} ${hour} ${r} ${min}` : `${h} ${hour}`;
}
function clock(ms, lang) {
  const d = new Date(ms + LOCAL_OFFSET_MS);
  let h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  if (lang === 'en') {
    const pm = h >= 12;
    h = h % 12 || 12;
    return `${h}:${m} ${pm ? 'pm' : 'am'}`;
  }
  if (lang === 'zh') return `${h < 12 ? '上午' : '下午'}${h % 12 || 12}:${m}`;
  if (lang === 'ta') return `${h < 12 ? 'காலை' : h < 15 ? 'மதியம்' : h < 19 ? 'மாலை' : 'இரவு'} ${h % 12 || 12}:${m}`;
  if (lang === 'tr' || lang === 'es' || lang === 'ru') return `${String(h).padStart(lang === 'es' ? 1 : 2, '0')}:${m}`;
  if (lang === 'ar') return `${h % 12 || 12}:${m} ${h < 12 ? 'ص' : 'م'}`;
  const part = h < 12 ? 'pg' : h < 14 ? 'tgh' : h < 19 ? 'ptg' : 'mlm';
  return `${h % 12 || 12}:${m} ${part}`;
}

const MORNING = {
  ms: {
    title: (t) => `Ke tempat kerja: ${t}`,
    slow: (x) => `${x} lebih lama daripada biasa.`, fast: () => 'Lebih lancar daripada biasa.', usual: () => 'Seperti biasa.',
    leave: (a) => `Bertolak sekarang, sampai lebih kurang ${a}.`,
  },
  en: {
    title: (t) => `To work: ${t}`,
    slow: (x) => `${x} longer than usual.`, fast: () => 'Quicker than usual.', usual: () => 'About as usual.',
    leave: (a) => `Leave now and you'll arrive about ${a}.`,
  },
  zh: {
    title: (t) => `去公司：${t}`,
    slow: (x) => `比平常慢 ${x}。`, fast: () => '比平常顺畅。', usual: () => '和平常差不多。',
    leave: (a) => `现在出发，大约 ${a} 到达。`,
  },
  ta: {
    title: (t) => `வேலைக்கு: ${t}`,
    slow: (x) => `வழக்கத்தைவிட ${x} அதிகம்.`, fast: () => 'வழக்கத்தைவிட விரைவாக உள்ளது.', usual: () => 'வழக்கம் போலவே.',
    leave: (a) => `இப்போது புறப்பட்டால் சுமார் ${a} மணிக்குச் சேர்வீர்கள்.`,
  },
  tr: {
    title: (t) => `İşe: ${t}`,
    slow: (x) => `Her zamankinden ${x} uzun.`, fast: () => 'Her zamankinden hızlı.', usual: () => 'Her zamanki gibi.',
    leave: (a) => `Şimdi çıkarsanız varış yaklaşık ${a}.`,
  },
  es: {
    title: (t) => `Al trabajo: ${t}`,
    slow: (x) => `${x} más de lo habitual.`, fast: () => 'Más rápido de lo habitual.', usual: () => 'Más o menos como siempre.',
    leave: (a) => `Si sales ahora, llegarás hacia las ${a}.`,
  },
  ru: {
    title: (t) => `На работу: ${t}`,
    slow: (x) => `На ${x} дольше обычного.`, fast: () => 'Быстрее обычного.', usual: () => 'Примерно как обычно.',
    leave: (a) => `Если выехать сейчас, прибытие около ${a}.`,
  },
  ar: {
    title: (t) => `إلى العمل: ${t}`,
    slow: (x) => `أطول من المعتاد بـ ${x}.`, fast: () => 'أسرع من المعتاد.', usual: () => 'كالمعتاد تقريبًا.',
    leave: (a) => `انطلق الآن لتصل نحو ${a}.`,
  },
};
export const MORNING_LANGS = Object.keys(MORNING);

const PARKING = {
  ms: { title: 'Masa parkir hampir tamat', body: (n, c) => `Parkir anda tamat dalam ${n} minit, jam ${c}.`, over: (c) => `Parkir anda tamat jam ${c}.` },
  en: { title: 'Parking nearly up', body: (n, c) => `Your parking ends in ${n} minutes, at ${c}.`, over: (c) => `Your parking ended at ${c}.` },
  zh: { title: '停车时间快到了', body: (n, c) => `您的停车时间将在 ${n} 分钟后（${c}）结束。`, over: (c) => `您的停车时间已在 ${c} 结束。` },
  ta: { title: 'பார்க்கிங் நேரம் முடியப்போகிறது', body: (n, c) => `உங்கள் பார்க்கிங் ${n} நிமிடங்களில், ${c} மணிக்கு முடியும்.`, over: (c) => `உங்கள் பார்க்கிங் ${c} மணிக்கு முடிந்தது.` },
  tr: { title: 'Park süresi bitiyor', body: (n, c) => `Park süreniz ${n} dakika sonra, saat ${c} itibarıyla bitiyor.`, over: (c) => `Park süreniz saat ${c} itibarıyla bitti.` },
  es: { title: 'El aparcamiento está por terminar', body: (n, c) => `Tu aparcamiento termina en ${n} min, a las ${c}.`, over: (c) => `Tu aparcamiento terminó a las ${c}.` },
  ru: { title: 'Парковка скоро закончится', body: (n, c) => `Парковка закончится через ${n} мин, в ${c}.`, over: (c) => `Парковка закончилась в ${c}.` },
  ar: { title: 'وقت الموقف يوشك على الانتهاء', body: (n, c) => `ينتهي وقت موقفك بعد ${n} د، عند ${c}.`, over: (c) => `انتهى وقت موقفك عند ${c}.` },
};

const LEAVE = {
  ms: { title: 'Masa untuk bertolak', body: (c) => `Bertolak sekarang untuk sampai jam ${c}. Buka Pintu untuk laluan.` },
  en: { title: 'Time to leave', body: (c) => `Leave now to be there by ${c}. Open Pintu for the way.` },
  zh: { title: '该出发了', body: (c) => `现在出发，可在 ${c} 前到达。打开 Pintu 查看路线。` },
  ta: { title: 'புறப்படும் நேரம்', body: (c) => `${c} மணிக்குள் சேர இப்போதே புறப்படுங்கள். வழிக்கு Pintu-வைத் திறக்கவும்.` },
  tr: { title: 'Çıkma vakti', body: (c) => `Saat ${c} için orada olmak üzere şimdi çıkın. Yol için Pintu'yu açın.` },
  es: { title: 'Hora de salir', body: (c) => `Sal ahora para llegar a las ${c}. Abre Pintu para ver el camino.` },
  ru: { title: 'Пора выезжать', body: (c) => `Выезжайте сейчас, чтобы быть на месте к ${c}. Откройте Pintu, чтобы увидеть маршрут.` },
  ar: { title: 'حان وقت الانطلاق', body: (c) => `انطلق الآن لتصل قبل ${c}. افتح Pintu لرؤية الطريق.` },
};

// What a reminder to leave says: when you wanted to be there. No place is kept.
export function leaveMessage(arrive, lang = 'ms') {
  const l = LEAVE[lang] ? lang : 'ms';
  return { title: LEAVE[l].title, body: LEAVE[l].body(clock(arrive, l)), url: './', tag: 'leave' };
}

// What a parking reminder says, worked out when it's sent: cron runs every
// five minutes, so the minutes left are counted then, not when it was set.
export function parkingMessage(until, now, lang = 'ms') {
  const l = PARKING[lang] ? lang : 'ms';
  const w = PARKING[l];
  const left = Math.round((until - now) / 60e3);
  return { title: w.title, body: left >= 1 ? w.body(left, clock(until, l)) : w.over(clock(until, l)), url: './?go=car', tag: 'parking' };
}

const HIKE = {
  ms: {
    someone: 'Seseorang',
    late: (n) => `${n} belum balik dari mendaki`,
    lateBody: (by, seen) => `Dijangka balik sebelum ${by}. Kali terakhir dilihat ${seen}. Buka untuk lokasi terakhirnya.`,
    still: (n) => `${n} masih belum balik`,
    stillBody: () => 'Sudah lewat sejam. Jika tidak dapat dihubungi, telefon 999 dan beri lokasi terakhirnya.',
    back: (n) => `${n} sudah balik`,
    backBody: (at) => `Pendakian ditamatkan pada ${at}.`,
  },
  en: {
    someone: 'Someone',
    late: (n) => `${n} isn't back from their hike`,
    lateBody: (by, seen) => `Expected back by ${by}. Last seen at ${seen}. Open for their last known spot.`,
    still: (n) => `${n} still isn't back`,
    stillBody: () => "It's an hour past. If you can't reach them, call 999 and give their last known spot.",
    back: (n) => `${n} is back`,
    backBody: (at) => `They ended the hike at ${at}.`,
  },
  zh: {
    someone: '有人',
    late: (n) => `${n} 登山还没回来`,
    lateBody: (by, seen) => `预计 ${by} 前回来。最后一次出现在 ${seen}。打开查看最后位置。`,
    still: (n) => `${n} 仍未回来`,
    stillBody: () => '已经超过一小时。如果联系不上，请拨打 999 并提供最后位置。',
    back: (n) => `${n} 已经回来了`,
    backBody: (at) => `已在 ${at} 结束登山。`,
  },
  ta: {
    someone: 'ஒருவர்',
    late: (n) => `${n} மலையேற்றத்திலிருந்து இன்னும் திரும்பவில்லை`,
    lateBody: (by, seen) => `${by}-க்குள் திரும்புவதாக இருந்தது. கடைசியாக ${seen}-க்குத் தெரிந்தது. கடைசி இருப்பிடத்தைக் காணத் திறக்கவும்.`,
    still: (n) => `${n} இன்னும் திரும்பவில்லை`,
    stillBody: () => 'ஒரு மணி நேரம் கடந்துவிட்டது. தொடர்பு கொள்ள முடியாவிட்டால், 999-ஐ அழைத்து கடைசி இருப்பிடத்தைச் சொல்லுங்கள்.',
    back: (n) => `${n} திரும்பிவிட்டார்`,
    backBody: (at) => `${at}-க்கு மலையேற்றத்தை முடித்தார்.`,
  },
  tr: {
    someone: 'Biri',
    late: (n) => `${n} yürüyüşten dönmedi`,
    lateBody: (by, seen) => `Beklenen dönüş: ${by}. Son görülme: ${seen}. Bilinen son yeri için açın.`,
    still: (n) => `${n} hâlâ dönmedi`,
    stillBody: () => "Bir saat geçti. Ulaşamıyorsanız 999'u arayın ve bilinen son yerini bildirin.",
    back: (n) => `${n} döndü`,
    backBody: (at) => `Yürüyüşün bitişi: ${at}.`,
  },
  es: {
    someone: 'Alguien',
    late: (n) => `${n} no ha vuelto de su caminata`,
    lateBody: (by, seen) => `Debía volver antes de las ${by}. Visto por última vez a las ${seen}. Abre para ver su último lugar conocido.`,
    still: (n) => `${n} sigue sin volver`,
    stillBody: () => 'Ya ha pasado una hora. Si no consigues contactar, llama al 999 y da su último lugar conocido.',
    back: (n) => `${n} ha vuelto`,
    backBody: (at) => `Terminó la caminata a las ${at}.`,
  },
  ru: {
    someone: 'Кто-то',
    late: (n) => `${n}: ещё нет возвращения из похода`,
    lateBody: (by, seen) => `Возвращение ожидалось до ${by}. Последний сигнал в ${seen}. Откройте, чтобы увидеть последнее известное место.`,
    still: (n) => `${n}: возвращения всё ещё нет`,
    stillBody: () => 'Прошёл уже час. Если связаться не удаётся, позвоните 999 и сообщите последнее известное место.',
    back: (n) => `${n}: поход окончен`,
    backBody: (at) => `Поход завершён в ${at}.`,
  },
  ar: {
    someone: 'شخص ما',
    late: (n) => `${n}: لم يُسجَّل الرجوع من المشي الجبلي`,
    lateBody: (by, seen) => `كان الرجوع متوقعًا قبل ${by}. آخر ظهور ${seen}. افتح لرؤية آخر موقع معروف.`,
    still: (n) => `${n}: لا رجوع حتى الآن`,
    stillBody: () => 'مرّت ساعة. إن تعذّر الاتصال، فاتصل بـ 999 وأعطِ آخر موقع معروف.',
    back: (n) => `${n}: تم الرجوع`,
    backBody: (at) => `انتهى المشي عند ${at}.`,
  },
};

const GUARD = {
  ms: {
    someone: 'Seseorang',
    crash: (n) => `${n} mungkin terlibat dalam kemalangan`,
    crashBody: (at) => `Pintu mengesan hentakan kuat pada ${at} dan tiada jawapan. Buka untuk lokasinya. Jika tidak dapat dihubungi, telefon 999.`,
    ok: (n) => `${n} kata dia OK`,
    okBody: (at) => `Dijawab pada ${at}.`,
    test: (n) => `Ujian daripada ${n}`,
    testBody: () => 'Beginilah anda akan dimaklumkan jika Pintu mengesan kemalangan. Tiada apa yang berlaku.',
  },
  en: {
    someone: 'Someone',
    crash: (n) => `${n} may have been in a crash`,
    crashBody: (at) => `Pintu felt a hard knock at ${at} and got no answer. Open for where. If you can't reach them, call 999.`,
    ok: (n) => `${n} says they're OK`,
    okBody: (at) => `Answered at ${at}.`,
    test: (n) => `A test from ${n}`,
    testBody: () => "This is how you'd be told if Pintu thought there had been a crash. Nothing has happened.",
  },
  zh: {
    someone: '有人',
    crash: (n) => `${n} 可能发生了车祸`,
    crashBody: (at) => `Pintu 在 ${at} 测到猛烈撞击，而且没有回应。打开查看位置。如果联系不上，请拨打 999。`,
    ok: (n) => `${n} 说没事`,
    okBody: (at) => `在 ${at} 回应。`,
    test: (n) => `${n} 发来的测试`,
    testBody: () => '如果 Pintu 测到车祸，您会这样收到通知。现在什么事也没有。',
  },
  ta: {
    someone: 'ஒருவர்',
    crash: (n) => `${n} விபத்தில் சிக்கியிருக்கலாம்`,
    crashBody: (at) => `${at}-க்கு Pintu கடுமையான மோதலை உணர்ந்தது, பதில் இல்லை. இருப்பிடத்தைக் காணத் திறக்கவும். தொடர்பு கொள்ள முடியாவிட்டால் 999-ஐ அழைக்கவும்.`,
    ok: (n) => `${n} நலமாக இருப்பதாகச் சொல்கிறார்`,
    okBody: (at) => `${at}-க்குப் பதிலளித்தார்.`,
    test: (n) => `${n} அனுப்பிய சோதனை`,
    testBody: () => 'Pintu விபத்தை உணர்ந்தால் இப்படித்தான் உங்களுக்குத் தெரிவிக்கப்படும். எதுவும் நடக்கவில்லை.',
  },
  tr: {
    someone: 'Biri',
    crash: (n) => `${n} kaza geçirmiş olabilir`,
    crashBody: (at) => `Pintu saat ${at} sularında sert bir darbe algıladı ve yanıt alamadı. Yeri için açın. Ulaşamıyorsanız 999'u arayın.`,
    ok: (n) => `${n} iyi olduğunu söylüyor`,
    okBody: (at) => `Yanıt saati: ${at}.`,
    test: (n) => `Deneme bildirimi: ${n}`,
    testBody: () => 'Pintu bir kaza algılarsa size böyle haber verilir. Hiçbir şey olmadı.',
  },
  es: {
    someone: 'Alguien',
    crash: (n) => `${n} puede haber tenido un accidente`,
    crashBody: (at) => `Pintu notó un golpe fuerte a las ${at} y nadie respondió. Abre para ver dónde. Si no consigues contactar, llama al 999.`,
    ok: (n) => `${n} dice que está bien`,
    okBody: (at) => `Respondió a las ${at}.`,
    test: (n) => `Una prueba de ${n}`,
    testBody: () => 'Así te avisaríamos si Pintu detectara un accidente. No ha pasado nada.',
  },
  ru: {
    someone: 'Кто-то',
    crash: (n) => `${n}: возможна авария`,
    crashBody: (at) => `В ${at} Pintu заметил сильный удар, ответа нет. Откройте, чтобы увидеть место. Если связаться не удаётся, позвоните 999.`,
    ok: (n) => `${n}: всё в порядке`,
    okBody: (at) => `Ответ получен в ${at}.`,
    test: (n) => `${n}: проверка`,
    testBody: () => 'Так вы узнаете, если Pintu заметит аварию. Ничего не случилось.',
  },
  ar: {
    someone: 'شخص ما',
    crash: (n) => `${n}: احتمال وقوع حادث`,
    crashBody: (at) => `شعر Pintu بصدمة قوية عند ${at} ولم يتلقَّ ردًا. افتح لرؤية المكان. إن تعذّر الاتصال، فاتصل بـ 999.`,
    ok: (n) => `${n}: كل شيء بخير`,
    okBody: (at) => `وصل الرد عند ${at}.`,
    test: (n) => `اختبار من ${n}`,
    testBody: () => 'هكذا سيصلك التنبيه إن رصد Pintu حادثًا. لم يحدث شيء.',
  },
};

// What someone looking out for you is told: a crash, that you're OK after all, or a test.
export function guardMessage(kind, { id, name, at }, lang = 'ms') {
  const l = GUARD[lang] ? lang : 'ms';
  const w = GUARD[l];
  const who = name || w.someone;
  const url = `./?guard=${id}`;
  if (kind === 'ok') return { title: w.ok(who), body: w.okBody(clock(at, l)), url, tag: 'guard' };
  if (kind === 'test') return { title: w.test(who), body: w.testBody(), url, tag: 'guard' };
  return { title: w.crash(who), body: w.crashBody(clock(at, l)), url, tag: 'guard', urgent: true };
}

// What someone watching a hike is told: late, still late an hour on, or back.
export function hikeMessage(kind, { id, name, backBy, seen, now }, lang = 'ms') {
  const l = HIKE[lang] ? lang : 'ms';
  const w = HIKE[l];
  const who = name || w.someone;
  const url = `./?hike=${id}`;
  if (kind === 'back') return { title: w.back(who), body: w.backBody(clock(now, l)), url, tag: 'hike' };
  if (kind === 'still') return { title: w.still(who), body: w.stillBody(), url, tag: 'hike' };
  return { title: w.late(who), body: w.lateBody(clock(backBy, l), clock(seen, l)), url, tag: 'hike' };
}

// What to say, from TomTom's live and usual times for the trip.
export function commuteMessage({ travel, usual }, now, lang = 'ms') {
  const w = MORNING[lang] || MORNING.ms;
  const l = MORNING[lang] ? lang : 'ms';
  const extra = usual ? travel - usual : 0;
  const how = extra >= 5 * 60 ? w.slow(duration(extra, l)) : extra <= -5 * 60 ? w.fast() : w.usual();
  const gap = l === 'zh' ? '' : ' ';
  return { title: w.title(duration(travel, l)), body: `${how}${gap}${w.leave(clock(now + travel * 1000, l))}`, slow: extra >= 5 * 60, url: './?go=work' };
}

/* ---------- Notifications ---------- */

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const utf8 = (s) => new TextEncoder().encode(s);

// The key that says notifications come from this server. Made once and kept.
export async function vapidKeys(load, store) {
  const kept = load();
  if (kept) {
    const v = JSON.parse(kept);
    const key = await crypto.subtle.importKey('jwk', v.private, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    return { key, public: v.public };
  }
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = b64url(await crypto.subtle.exportKey('raw', pair.publicKey));
  const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  store(JSON.stringify({ public: pub, private: priv }));
  return { key: pair.privateKey, public: pub };
}

export async function vapidHeader(endpoint, keys, now) {
  const head = b64url(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: PUSH_SUB })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.key, utf8(`${head}.${claims}`));
  return `vapid t=${head}.${claims}.${b64url(sig)}, k=${keys.public}`;
}

/* ---------- TomTom, for the morning trip ---------- */

const loc = (p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
export async function commuteTimes(home, work, key, fetchImpl = fetch) {
  const q = new URLSearchParams({ key, traffic: 'true', computeTravelTimeFor: 'all', travelMode: 'car', routeType: 'fastest' });
  const res = await fetchImpl(`https://api.tomtom.com/routing/1/calculateRoute/${loc(home)}:${loc(work)}/json?${q}`);
  if (!res.ok) return null;
  const sum = (await res.json())?.routes?.[0]?.summary;
  if (!Number.isFinite(sum?.travelTimeInSeconds)) return null;
  const usual = sum.historicTrafficTravelTimeInSeconds ?? sum.noTrafficTravelTimeInSeconds ?? null;
  return { travel: sum.travelTimeInSeconds, usual: Number.isFinite(usual) ? usual : null };
}

/* ---------- The Durable Object ---------- */

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const nope = (error, status = 400) => json({ error }, status);

export class Hub {
  constructor(state, env, { fetchImpl = (...a) => fetch(...a), clock: now = () => Date.now() } = {}) {
    this.state = state;
    this.env = env;
    this.sql = state.storage.sql;
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.sql.exec(SCHEMA);
  }

  rows(query, ...args) { return [...this.sql.exec(query, ...args)]; }
  row(query, ...args) { return this.rows(query, ...args)[0] || null; }
  run(query, ...args) { this.sql.exec(query, ...args); }

  async fetch(request) {
    const url = new URL(request.url);
    let body = null;
    if (request.method === 'POST') {
      try { body = JSON.parse(await request.text()); } catch { return nope('not understood'); }
      if (!body || typeof body !== 'object') return nope('not understood');
    }
    const q = url.searchParams;
    switch (url.pathname) {
      case '/share/start': return this.shareStart(body);
      case '/share/update': return this.shareUpdate(body);
      case '/share/end': return this.shareEnd(body);
      case '/share': return this.shareGet(q.get('id'));
      case '/reports': return this.reportList(q.get('bbox'));
      case '/reports/add': return this.reportAdd(body);
      case '/reports/vote': return this.reportVote(body);
      case '/convoy/start': return this.convoyStart(body);
      case '/convoy/join': return this.convoyJoin(body);
      case '/convoy/update': return this.convoyUpdate(body);
      case '/convoy/leave': return this.convoyLeave(body);
      case '/convoy': return this.convoyGet(q.get('id'));
      case '/push/key': return json({ key: (await this.vapid()).public });
      case '/commute/set': return this.commuteSet(body);
      case '/commute/off': return this.commuteOff(body);
      case '/commute/test': return this.commuteTest(body);
      case '/commute/message': return this.commuteMessageFor(body);
      case '/remind/set': return this.remindSet(body);
      case '/fares/add': return this.faresAdd(body);
      case '/fares': return this.faresGet(q.get('ids'));
      case '/marks/add': return this.markAdd(body);
      case '/marks': return this.markList(q.get('bbox'));
      case '/remind/off': return this.remindOff(body);
      case '/leave/set': return this.leaveSet(body);
      case '/leave/off': return this.leaveOff(body);
      case '/hike/start': return this.hikeStart(body);
      case '/hike/update': return this.hikeUpdate(body);
      case '/hike/end': return this.hikeEnd(body);
      case '/hike/watch': return this.hikeWatch(body);
      case '/hike': return this.hikeGet(q.get('id'));
      case '/guard/start': return this.guardStart(body);
      case '/guard/watch': return this.guardWatch(body);
      case '/guard/alert': return this.guardAlert(body);
      case '/guard/ok': return this.guardOk(body);
      case '/guard/end': return this.guardEnd(body);
      case '/guard': return this.guardGet(q.get('id'), q.get('key'));
      case '/move/put': return this.movePut(body);
      case '/move': return this.moveGet(q.get('id'));
      case '/food/room/start': return this.roomStart(body);
      case '/food/room/vote': return this.roomVote(body);
      case '/food/room': return this.roomGet(q.get('id'));
      case '/food/said/add': return this.saidAdd(body);
      case '/food/said': return this.saidList(q.get('bbox'));
      case '/food/lawan/vote': return this.lawanVote(body);
      case '/food/lawan': return this.lawanGet(q.get('device'));
      case '/cron': return json(await this.cron());
      case '/follow': return this.follow(q.get('u'));
      default: return nope('not found', 404);
    }
  }

  /* ----- A map link, followed from wherever this copy of the hub is ----- */

  async follow(raw) {
    const start = allowedStart(raw || '');
    if (!start) return nope('not a map link');
    const trail = [];
    try {
      return json({ ...(await followLink(start, trail, this.fetchImpl)), trail });
    } catch (err) {
      return json({ error: err.message, trail }, 502);
    }
  }

  /* ----- Moving to another phone ----- */

  // Kept as it came: locked on the phone, found by a fingerprint of its code.
  movePut(b) {
    const id = b?.id, data = b?.data;
    if (typeof id !== 'string' || !MOVE_ID.test(id)) return nope('not a move');
    if (typeof data !== 'string' || data.length < 40 || data.length > MOVE_MAX || !MOVE_DATA.test(data)) return nope('not a move');
    const now = this.now();
    this.run('DELETE FROM moves WHERE made < ?', now - MOVE_KEEP_MS);
    if ((this.row('SELECT COUNT(*) AS n FROM moves')?.n || 0) >= MOVES_MAX) return nope('busy', 503);
    if (this.row('SELECT id FROM moves WHERE id = ?', id)) return nope('taken', 409);
    this.run('INSERT INTO moves (id, data, made) VALUES (?, ?, ?)', id, data, now);
    return json({ until: now + MOVE_KEEP_MS });
  }

  moveGet(id) {
    if (typeof id !== 'string' || !MOVE_ID.test(id)) return nope('not a move');
    const m = this.row('SELECT data, made FROM moves WHERE id = ? AND made >= ?', id, this.now() - MOVE_KEEP_MS);
    return m ? json({ data: m.data, made: m.made }) : nope('not found', 404);
  }

  /* ----- A live trip, shared with a link ----- */

  shareStart(b) {
    const pos = cleanPos(b?.pos);
    const dest = cleanDest(b?.dest);
    if (!pos || !dest) return nope('not a trip');
    const now = this.now();
    const id = randomId(10), key = randomId(22);
    this.run('INSERT INTO shares (id, key, name, dest, pos, eta, remaining, started, updated, seen, ended, arrived) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0)',
      id, key, text(b.name, 30), JSON.stringify(dest), JSON.stringify(pos), cleanEta(b.eta, now), cleanRemaining(b.remaining), now, now);
    return json({ id, key, until: now + SHARE_MS });
  }

  ownShare(b) {
    if (!isId(b?.id, 10) || !isId(b?.key, 22)) return null;
    const s = this.row('SELECT * FROM shares WHERE id = ?', b.id);
    return s && s.key === b.key ? s : null;
  }

  shareUpdate(b) {
    const s = this.ownShare(b);
    const pos = cleanPos(b?.pos);
    if (!s) return nope('no such trip', 404);
    if (!pos) return nope('no position');
    const now = this.now();
    if (s.ended || now - s.started > SHARE_MS) return nope('ended', 410);
    const dest = b.dest ? cleanDest(b.dest) : null;
    this.run('UPDATE shares SET pos = ?, eta = ?, remaining = ?, updated = ?, dest = COALESCE(?, dest) WHERE id = ?',
      JSON.stringify(pos), cleanEta(b.eta, now), cleanRemaining(b.remaining), now, dest ? JSON.stringify(dest) : null, s.id);
    return json({ ok: true, watched: now - s.seen < 60e3 });
  }

  shareEnd(b) {
    const s = this.ownShare(b);
    if (!s) return nope('no such trip', 404);
    this.run('UPDATE shares SET ended = ?, arrived = ? WHERE id = ?', this.now(), b.arrived ? 1 : 0, s.id);
    return json({ ok: true });
  }

  shareGet(id) {
    if (!isId(id, 10)) return nope('no such trip', 404);
    const s = this.row('SELECT * FROM shares WHERE id = ?', id);
    const now = this.now();
    if (!s || now - s.started > SHARE_MS + SHARE_AFTER_MS || (s.ended && now - s.ended > SHARE_AFTER_MS)) return nope('ended', 404);
    this.run('UPDATE shares SET seen = ? WHERE id = ?', now, id);
    const quiet = now - s.updated > SHARE_QUIET_MS;
    return json({
      name: s.name, dest: JSON.parse(s.dest), pos: JSON.parse(s.pos), eta: s.eta, remaining: s.remaining,
      at: s.updated, now, ended: !!s.ended || quiet || now - s.started > SHARE_MS, arrived: !!s.arrived,
    });
  }

  /* ----- Someone to tell after a crash ----- */

  guardStart(b) {
    const id = randomId(10), key = randomId(22);
    this.run('INSERT INTO guards (id, key, name, made, alert, alert_at, ok_at, test) VALUES (?, ?, ?, ?, NULL, 0, 0, 0)', id, key, text(b?.name, 30), this.now());
    return json({ id, key });
  }

  ownGuard(b) {
    if (!isId(b?.id, 10) || !isId(b?.key, 22)) return null;
    const g = this.row('SELECT * FROM guards WHERE id = ?', b.id);
    return g && g.key === b.key ? g : null;
  }

  // For whoever was invited: whose it is and any alert. For its owner (with the
  // key), how many are looking out.
  guardGet(id, key) {
    if (!isId(id, 10)) return nope('no such invitation', 404);
    const g = this.row('SELECT * FROM guards WHERE id = ?', id);
    if (!g) return nope('ended', 404);
    const now = this.now();
    const watchers = this.row('SELECT COUNT(*) AS n FROM guard_watchers WHERE guard = ?', id)?.n || 0;
    const alert = g.alert && now - g.alert_at <= GUARD_ALERT_MS ? { pos: JSON.parse(g.alert), at: g.alert_at, ok: g.ok_at >= g.alert_at ? g.ok_at : null } : null;
    return json({ name: g.name, watchers, alert, now, mine: key === g.key });
  }

  guardWatch(b) {
    if (!isId(b?.id, 10)) return nope('no such invitation', 404);
    const g = this.row('SELECT * FROM guards WHERE id = ?', b.id);
    if (!g) return nope('ended', 404);
    const sub = cleanSubscription(b?.sub);
    if (!sub) return nope('notifications not supported here');
    const lang = MORNING_LANGS.includes(b.lang) ? b.lang : 'ms';
    const had = this.row('SELECT 1 AS x FROM guard_watchers WHERE guard = ? AND endpoint = ?', g.id, sub.endpoint);
    const count = this.row('SELECT COUNT(*) AS n FROM guard_watchers WHERE guard = ?', g.id)?.n || 0;
    if (!had && count >= GUARD_WATCHERS_MAX) return nope('too many', 429);
    this.run(`INSERT INTO guard_watchers (guard, endpoint, lang, message, message_at) VALUES (?, ?, ?, NULL, 0)
      ON CONFLICT(guard, endpoint) DO UPDATE SET lang = excluded.lang`, g.id, sub.endpoint, lang);
    return json({ ok: true });
  }

  // A crash Pintu thinks happened and nobody answered, or a test: everyone looking out is woken.
  async guardAlert(b) {
    const g = this.ownGuard(b);
    if (!g) return nope('no such invitation', 404);
    const now = this.now();
    const test = !!b.test;
    const pos = test ? null : cleanPos(b?.pos);
    if (!test && !pos) return nope('no position');
    // A test doesn't stand in the way of a real alert, nor one alert another soon after.
    if (now - ((test ? g.test : g.alert_at) || 0) < GUARD_EVERY_MS) return nope('too soon', 429);
    const name = text(b.name, 30) || g.name;
    if (test) this.run('UPDATE guards SET test = ?, name = ? WHERE id = ?', now, name, g.id);
    else this.run('UPDATE guards SET alert = ?, alert_at = ?, ok_at = 0, name = ? WHERE id = ?', JSON.stringify(pos), now, name, g.id);
    const told = await this.tellGuards({ ...g, name }, test ? 'test' : 'crash', now);
    return json({ ok: true, told });
  }

  // You were fine after all: whoever was told is told that too.
  async guardOk(b) {
    const g = this.ownGuard(b);
    if (!g) return nope('no such invitation', 404);
    const now = this.now();
    if (!g.alert || now - g.alert_at > GUARD_ALERT_MS) return json({ ok: true, told: 0 });
    this.run('UPDATE guards SET ok_at = ? WHERE id = ?', now, g.id);
    return json({ ok: true, told: await this.tellGuards(g, 'ok', now) });
  }

  guardEnd(b) {
    const g = this.ownGuard(b);
    if (g) {
      this.run('DELETE FROM guard_watchers WHERE guard = ?', g.id);
      this.run('DELETE FROM guards WHERE id = ?', g.id);
    }
    return json({ ok: true });
  }

  async tellGuards(g, kind, now) {
    let sent = 0;
    for (const w of this.rows('SELECT * FROM guard_watchers WHERE guard = ?', g.id)) {
      const message = guardMessage(kind, { id: g.id, name: g.name, at: now }, w.lang);
      this.run('UPDATE guard_watchers SET message = ?, message_at = ? WHERE guard = ? AND endpoint = ?', JSON.stringify(message), now, g.id, w.endpoint);
      const res = await this.wake(w.endpoint, now, kind === 'crash' ? 24 * 3600 : 3600);
      if (res && (res.status === 404 || res.status === 410)) this.run('DELETE FROM guard_watchers WHERE guard = ? AND endpoint = ?', g.id, w.endpoint);
      else if (res?.ok) sent++;
    }
    return sent;
  }

  /* ----- A hike, shared with someone at home ----- */

  hikeStart(b) {
    const now = this.now();
    const pos = cleanPos(b?.pos);
    const backBy = finite(b?.backBy, now + 5 * 60e3, now + HIKE_MAX_MS);
    if (!pos || backBy == null) return nope('not a hike');
    const id = randomId(10), key = randomId(22);
    this.run('INSERT INTO hikes (id, key, name, pos, track, back_by, started, updated, ended, alerted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)',
      id, key, text(b.name, 30), JSON.stringify(pos), JSON.stringify(cleanTrack(b.points)), Math.round(backBy), now, now);
    return json({ id, key });
  }

  ownHike(b) {
    if (!isId(b?.id, 10) || !isId(b?.key, 22)) return null;
    const h = this.row('SELECT * FROM hikes WHERE id = ?', b.id);
    return h && h.key === b.key ? h : null;
  }

  hikeUpdate(b) {
    const h = this.ownHike(b);
    if (!h) return nope('no such hike', 404);
    const now = this.now();
    if (h.ended || now - h.started > HIKE_MAX_MS) return nope('ended', 410);
    const pos = b.pos ? cleanPos(b.pos) : null;
    const track = [...JSON.parse(h.track || '[]'), ...cleanTrack(b.points)].slice(-HIKE_TRACK_MAX);
    // A later time to be back by is a fresh start for the warnings.
    const backBy = b.backBy == null ? null : finite(b.backBy, now + 5 * 60e3, h.started + HIKE_MAX_MS);
    if (b.backBy != null && backBy == null) return nope('not a time');
    this.run('UPDATE hikes SET pos = COALESCE(?, pos), track = ?, updated = ?, back_by = COALESCE(?, back_by), alerted = ? WHERE id = ?',
      pos ? JSON.stringify(pos) : null, JSON.stringify(track), pos ? now : h.updated, backBy == null ? null : Math.round(backBy),
      backBy != null && backBy > h.back_by ? 0 : h.alerted, h.id);
    return json({ ok: true });
  }

  async hikeEnd(b) {
    const h = this.ownHike(b);
    if (!h) return nope('no such hike', 404);
    if (h.ended) return json({ ok: true });
    const now = this.now();
    this.run('UPDATE hikes SET ended = ? WHERE id = ?', now, h.id);
    // Whoever was told to watch is told it's over.
    await this.tellWatchers({ ...h, ended: now }, 'back', now);
    return json({ ok: true });
  }

  hikeGet(id) {
    if (!isId(id, 10)) return nope('no such hike', 404);
    const h = this.row('SELECT * FROM hikes WHERE id = ?', id);
    const now = this.now();
    if (!h || now - h.started > HIKE_MAX_MS + HIKE_KEEP_MS || (h.ended && now - h.ended > HIKE_KEEP_MS)) return nope('ended', 404);
    const watchers = this.row('SELECT COUNT(*) AS n FROM hike_watchers WHERE hike = ?', id)?.n || 0;
    return json({
      name: h.name, pos: JSON.parse(h.pos), track: JSON.parse(h.track || '[]'), backBy: h.back_by, at: h.updated, started: h.started,
      now, ended: h.ended || null, overdue: !h.ended && now > h.back_by, watchers,
    });
  }

  hikeWatch(b) {
    if (!isId(b?.id, 10)) return nope('no such hike', 404);
    const h = this.row('SELECT * FROM hikes WHERE id = ?', b.id);
    if (!h || h.ended) return nope('ended', 404);
    const sub = cleanSubscription(b?.sub);
    if (!sub) return nope('notifications not supported here');
    const lang = MORNING_LANGS.includes(b.lang) ? b.lang : 'ms';
    const had = this.row('SELECT 1 AS x FROM hike_watchers WHERE hike = ? AND endpoint = ?', h.id, sub.endpoint);
    const count = this.row('SELECT COUNT(*) AS n FROM hike_watchers WHERE hike = ?', h.id)?.n || 0;
    if (!had && count >= HIKE_WATCHERS_MAX) return nope('too many', 429);
    this.run(`INSERT INTO hike_watchers (hike, endpoint, lang, message, message_at) VALUES (?, ?, ?, NULL, 0)
      ON CONFLICT(hike, endpoint) DO UPDATE SET lang = excluded.lang`, h.id, sub.endpoint, lang);
    return json({ ok: true, backBy: h.back_by });
  }

  // Each watcher's phone is woken, and asks what to show.
  async tellWatchers(h, kind, now) {
    let sent = 0;
    for (const w of this.rows('SELECT * FROM hike_watchers WHERE hike = ?', h.id)) {
      const message = hikeMessage(kind, { id: h.id, name: h.name, backBy: h.back_by, seen: h.updated, now }, w.lang);
      this.run('UPDATE hike_watchers SET message = ?, message_at = ? WHERE hike = ? AND endpoint = ?', JSON.stringify(message), now, h.id, w.endpoint);
      const res = await this.wake(w.endpoint, now, 6 * 3600);
      if (res && (res.status === 404 || res.status === 410)) this.run('DELETE FROM hike_watchers WHERE hike = ? AND endpoint = ?', h.id, w.endpoint);
      else if (res?.ok) sent++;
    }
    return sent;
  }

  /* ----- Road reports ----- */

  reportList(bbox) {
    const box = String(bbox || '').split(',').map(Number);
    if (box.length !== 4 || box.some((n) => !Number.isFinite(n))) return nope('no area');
    const [w, s, e, n] = box;
    if (e < w || n < s || e - w > 2 || n - s > 2) return nope('area too big');
    const now = this.now();
    const found = this.rows('SELECT id, kind, lng, lat, heading, at, up, down FROM reports WHERE expires > ? AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ? ORDER BY at DESC LIMIT 200',
      now, s, n, w, e);
    return json({ reports: found, now });
  }

  reportAdd(b) {
    const kind = Object.hasOwn(REPORT_LIFE_MIN, b?.kind) ? b.kind : null;
    const at = cleanPoint(b);
    const device = isId(b?.device, 16) ? b.device : null;
    if (!kind || !at || !device) return nope('not a report');
    const now = this.now();
    const recent = this.row('SELECT COUNT(*) AS n FROM reports WHERE device = ? AND at > ?', device, now - 3600e3).n;
    if (recent >= REPORTS_PER_HOUR) return nope('too many', 429);
    const life = REPORT_LIFE_MIN[kind] * 60e3;
    // The same thing reported again nearby is the same report, seen again.
    const d = 0.002;
    const near = this.rows('SELECT * FROM reports WHERE kind = ? AND expires > ? AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?',
      kind, now, at.lat - d, at.lat + d, at.lng - d, at.lng + d).find((r) => metres(r, at) <= REPORT_SAME_M);
    if (near) {
      this.run('UPDATE reports SET up = up + 1, expires = MAX(expires, ?) WHERE id = ?', now + life, near.id);
      return json({ id: near.id, again: true });
    }
    const heading = finite(b.heading, 0, 360);
    this.run('INSERT INTO reports (kind, lng, lat, heading, at, expires, up, down, device) VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)',
      kind, at.lng, at.lat, heading == null ? null : Math.round(heading), now, now + life, device);
    return json({ id: this.row('SELECT last_insert_rowid() AS id').id });
  }

  reportVote(b) {
    const id = Number.isInteger(b?.id) ? b.id : null;
    const device = isId(b?.device, 16) ? b.device : null;
    if (id == null || !device) return nope('not a vote');
    const now = this.now();
    const r = this.row('SELECT * FROM reports WHERE id = ? AND expires > ?', id, now);
    if (!r) return json({ gone: true });
    if (b.still) {
      const life = REPORT_LIFE_MIN[r.kind] * 60e3;
      this.run('UPDATE reports SET up = up + 1, expires = MAX(expires, ?) WHERE id = ?', now + life / 2, id);
      return json({ ok: true });
    }
    const down = r.down + 1;
    // Gone if whoever reported it says so, or enough others do.
    const gone = r.device === device || down >= 2 || down > r.up;
    this.run('UPDATE reports SET down = ?, expires = ? WHERE id = ?', down, gone ? now : r.expires, id);
    return json({ gone });
  }

  /* ----- Convoys ----- */

  convoyStart(b) {
    const dest = cleanDest(b?.dest);
    const pos = cleanPos(b?.pos);
    if (!dest) return nope('no destination');
    const now = this.now();
    const id = randomId(10);
    this.run('INSERT INTO convoys (id, dest, started, touched) VALUES (?, ?, ?, ?)', id, JSON.stringify(dest), now, now);
    return this.addMember(id, b, pos, now, dest);
  }

  addMember(convoy, b, pos, now, dest) {
    const member = randomId(6), key = randomId(22);
    this.run('INSERT INTO members (convoy, member, key, name, pos, eta, remaining, at, left) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, 0)',
      convoy, member, key, text(b?.name, 30), pos ? JSON.stringify(pos) : null, pos ? now : 0);
    return json({ id: convoy, member, key, dest, members: this.membersOf(convoy, now) });
  }

  liveConvoy(id) {
    if (!isId(id, 10)) return null;
    const c = this.row('SELECT * FROM convoys WHERE id = ?', id);
    return c && this.now() - c.touched < CONVOY_MS ? c : null;
  }

  membersOf(convoy, now) {
    return this.rows('SELECT member, name, pos, eta, remaining, at FROM members WHERE convoy = ? AND left = 0', convoy)
      .map((m) => ({ ...m, pos: m.pos && now - m.at < MEMBER_STALE_MS ? JSON.parse(m.pos) : null }));
  }

  convoyGet(id) {
    const c = this.liveConvoy(id);
    if (!c) return nope('ended', 404);
    const now = this.now();
    return json({ id: c.id, dest: JSON.parse(c.dest), members: this.membersOf(c.id, now).map(({ member, name, pos }) => ({ member, name, pos })) });
  }

  convoyJoin(b) {
    const c = this.liveConvoy(b?.id);
    if (!c) return nope('ended', 404);
    const now = this.now();
    if (this.row('SELECT COUNT(*) AS n FROM members WHERE convoy = ? AND left = 0', c.id).n >= CONVOY_MAX) return nope('full', 409);
    this.run('UPDATE convoys SET touched = ? WHERE id = ?', now, c.id);
    return this.addMember(c.id, b, cleanPos(b?.pos), now, JSON.parse(c.dest));
  }

  ownMember(b) {
    const c = this.liveConvoy(b?.id);
    if (!c || !isId(b?.member, 6) || !isId(b?.key, 22)) return null;
    const m = this.row('SELECT * FROM members WHERE convoy = ? AND member = ? AND left = 0', c.id, b.member);
    return m && m.key === b.key ? { c, m } : null;
  }

  convoyUpdate(b) {
    const own = this.ownMember(b);
    if (!own) return nope('ended', 404);
    const now = this.now();
    const pos = cleanPos(b.pos);
    if (pos) {
      this.run('UPDATE members SET pos = ?, eta = ?, remaining = ?, at = ? WHERE convoy = ? AND member = ?',
        JSON.stringify(pos), cleanEta(b.eta, now), cleanRemaining(b.remaining), now, own.c.id, own.m.member);
      this.run('UPDATE convoys SET touched = ? WHERE id = ?', now, own.c.id);
    }
    return json({ dest: JSON.parse(own.c.dest), members: this.membersOf(own.c.id, now), now });
  }

  convoyLeave(b) {
    const own = this.ownMember(b);
    if (own) this.run('UPDATE members SET left = 1 WHERE convoy = ? AND member = ?', own.c.id, own.m.member);
    return json({ ok: true });
  }

  /* ----- Morning alerts ----- */

  async vapid() {
    if (!this.keys) {
      this.keys = await vapidKeys(
        () => this.row("SELECT v FROM settings WHERE k = 'vapid'")?.v,
        (v) => this.run("INSERT OR REPLACE INTO settings (k, v) VALUES ('vapid', ?)", v),
      );
    }
    return this.keys;
  }

  commuteSet(b) {
    const sub = cleanSubscription(b?.sub);
    const home = cleanPoint(b?.home), work = cleanPoint(b?.work);
    const time = cleanTime(b?.time), days = cleanDays(b?.days);
    if (!sub) return nope('notifications not supported here');
    if (!home || !work || !time || !days) return nope('not an alert');
    if (metres(home, work) < 300) return nope('home and work are the same place');
    const lang = MORNING_LANGS.includes(b.lang) ? b.lang : 'ms';
    const known = isId(b.id, 10) && isId(b.key, 22) ? this.row('SELECT * FROM commuters WHERE id = ?', b.id) : null;
    const mine = known && known.key === b.key;
    const id = mine ? known.id : randomId(10);
    const key = mine ? known.key : randomId(22);
    // A browser has one endpoint, so setting it again replaces the old alert.
    this.run('DELETE FROM commuters WHERE endpoint = ? AND id != ?', sub.endpoint, id);
    this.run(`INSERT INTO commuters (id, key, endpoint, home, work, time, days, slow_only, lang, sent_day, message, message_at, tests_day, tests)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, NULL, 0)
      ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, home = excluded.home, work = excluded.work, time = excluded.time,
        days = excluded.days, slow_only = excluded.slow_only, lang = excluded.lang`,
    id, key, sub.endpoint, JSON.stringify(home), JSON.stringify(work), time, JSON.stringify(days), b.slowOnly ? 1 : 0, lang);
    return json({ id, key });
  }

  ownCommuter(b) {
    if (!isId(b?.id, 10) || !isId(b?.key, 22)) return null;
    const c = this.row('SELECT * FROM commuters WHERE id = ?', b.id);
    return c && c.key === b.key ? c : null;
  }

  commuteOff(b) {
    const c = this.ownCommuter(b);
    if (c) this.run('DELETE FROM commuters WHERE id = ?', c.id);
    return json({ ok: true });
  }

  // The service worker asks what to show, giving the endpoint it was woken on.
  // A phone has one endpoint for both, so whichever was sent last is the one it was woken for.
  commuteMessageFor(b) {
    const sub = cleanSubscription(b);
    if (!sub) return nope('nothing', 404);
    const found = [
      this.row('SELECT message, message_at FROM commuters WHERE endpoint = ?', sub.endpoint),
      this.row('SELECT message, message_at FROM reminders WHERE endpoint = ?', sub.endpoint),
      this.row('SELECT message, message_at FROM leaves WHERE endpoint = ?', sub.endpoint),
      this.row('SELECT message, message_at FROM hike_watchers WHERE endpoint = ? ORDER BY message_at DESC LIMIT 1', sub.endpoint),
      this.row('SELECT message, message_at FROM guard_watchers WHERE endpoint = ? ORDER BY message_at DESC LIMIT 1', sub.endpoint),
    ].filter((r) => r?.message && this.now() - r.message_at <= MESSAGE_MS).sort((a, b) => b.message_at - a.message_at);
    if (!found.length) return nope('nothing', 404);
    return json(JSON.parse(found[0].message));
  }

  /* ----- Toll fares drivers paid ----- */

  // What a car paid at each plaza on one trip. `prev` is the plaza before it on
  // that trip: on a closed highway the fare at the exit depends on the entry.
  faresAdd(b) {
    const device = isId(b?.device, 16) ? b.device : null;
    const paid = Array.isArray(b?.paid) ? b.paid.slice(0, 20) : null;
    if (!device || !paid?.length) return nope('not fares');
    const clean = paid.map((p) => ({
      plaza: typeof p?.plaza === 'string' && PLAZA.test(p.plaza) ? p.plaza : null,
      prev: typeof p?.prev === 'string' && PLAZA.test(p.prev) ? p.prev : null,
      rm: finite(p?.rm, 0, 300),
    }));
    if (clean.some((p) => !p.plaza || p.rm == null)) return nope('not fares');
    const now = this.now();
    const today = this.row('SELECT COUNT(*) AS n FROM fares WHERE device = ? AND at > ?', device, now - 86400e3).n;
    if (today + clean.length > FARES_PER_DAY) return nope('too many', 429);
    for (const p of clean) {
      this.run('INSERT INTO fares (plaza, prev, rm, at, device) VALUES (?, ?, ?, ?, ?)', p.plaza, p.prev, Math.round(p.rm * 100) / 100, now, device);
    }
    return json({ ok: true, added: clean.length });
  }

  faresGet(ids) {
    const list = [...new Set(String(ids || '').split(',').filter((id) => PLAZA.test(id)))].slice(0, 80);
    if (!list.length) return nope('which plazas?');
    const out = {};
    for (const plaza of list) {
      const rows = this.rows('SELECT prev, rm, at FROM fares WHERE plaza = ? ORDER BY at DESC LIMIT ?', plaza, FARES_SHOWN);
      if (rows.length) out[plaza] = rows.map((r) => ({ prev: r.prev, rm: r.rm, at: r.at }));
    }
    return json({ fares: out });
  }

  /* ----- Map fixes ----- */

  // Something the map has wrong: a light, bump or camera it's missing, or one
  // it shows that isn't there (`ref` is which, when it came from the map).
  markAdd(b) {
    const device = isId(b?.device, 16) ? b.device : null;
    const kind = MARK_KINDS.includes(b?.kind) ? b.kind : null;
    const action = b?.action === 'add' || b?.action === 'gone' ? b.action : null;
    const at = cleanPoint(b);
    const ref = typeof b?.ref === 'string' && MARK_REF.test(b.ref) ? b.ref : null;
    if (!device || !kind || !action || !at) return nope('not a fix');
    const now = this.now();
    const today = this.row('SELECT COUNT(*) AS n FROM marks WHERE device = ? AND at > ?', device, now - 86400e3).n;
    if (today >= MARKS_PER_DAY) return nope('too many', 429);
    // The same thing said twice is said once.
    const d = 0.0005;
    const same = this.rows('SELECT * FROM marks WHERE kind = ? AND action = ? AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?',
      kind, action, at.lat - d, at.lat + d, at.lng - d, at.lng + d).find((m) => (ref ? m.ref === ref : metres(m, at) <= MARK_SAME_M));
    if (same) return json({ id: same.id, again: true });
    const heading = finite(b.heading, 0, 360);
    this.run('INSERT INTO marks (kind, action, lng, lat, heading, ref, at, device) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      kind, action, at.lng, at.lat, heading == null ? null : Math.round(heading), ref, now, device);
    return json({ id: this.row('SELECT last_insert_rowid() AS id').id });
  }

  markList(bbox) {
    const box = String(bbox || '').split(',').map(Number);
    if (box.length !== 4 || box.some((v) => !Number.isFinite(v))) return nope('which area?');
    const [w, s, e, n] = box;
    if (e <= w || n <= s || e - w > MARKS_BOX_DEG || n - s > MARKS_BOX_DEG) return nope('too big an area');
    const rows = this.rows('SELECT id, kind, action, lng, lat, heading, ref, at FROM marks WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ? ORDER BY at DESC LIMIT 3000', s, n, w, e);
    return json({ marks: rows });
  }

  /* ----- Food ----- */

  // "Where we makan?": a room with the places to choose from, opened by one phone.
  roomStart(b) {
    const device = isId(b?.device, 16) ? b.device : null;
    const places = Array.isArray(b?.places) ? b.places.slice(0, ROOM_PLACES_MAX).map(cleanFoodPlace) : null;
    if (!device || !places || places.length < 2 || places.some((p) => !p)) return nope('not a room');
    const now = this.now();
    if (this.row('SELECT COUNT(*) AS n FROM food_rooms WHERE device = ? AND made > ?', device, now - 86400e3).n >= ROOMS_PER_DAY) return nope('too many', 429);
    let id = randomId(6);
    while (this.row('SELECT id FROM food_rooms WHERE id = ?', id)) id = randomId(6);
    this.run('INSERT INTO food_rooms (id, places, made, touched, device) VALUES (?, ?, ?, ?, ?)', id, JSON.stringify(places), now, now, device);
    return json({ id, ...this.roomState(id) });
  }

  // Which places each friend would go to: { key: 1 (yes) or 0 (no) }, sent again as they change.
  roomVote(b) {
    const id = isId(b?.id, 6) ? b.id : null;
    const member = isId(b?.member, 10) ? b.member : null;
    const room = id ? this.row('SELECT * FROM food_rooms WHERE id = ?', id) : null;
    if (!room || !member) return nope('no such room', 404);
    const keys = new Set(JSON.parse(room.places).map((p) => p.key));
    const votes = {};
    for (const [k, v] of Object.entries(b?.votes && typeof b.votes === 'object' ? b.votes : {})) if (keys.has(k) && (v === 0 || v === 1)) votes[k] = v;
    const known = this.row('SELECT member FROM food_votes WHERE room = ? AND member = ?', id, member);
    if (!known && this.row('SELECT COUNT(*) AS n FROM food_votes WHERE room = ?', id).n >= ROOM_MEMBERS_MAX) return nope('room full', 429);
    const now = this.now();
    this.run('INSERT OR REPLACE INTO food_votes (room, member, name, votes, at) VALUES (?, ?, ?, ?, ?)', id, member, text(b.name, 24), JSON.stringify(votes), now);
    this.run('UPDATE food_rooms SET touched = ? WHERE id = ?', now, id);
    return json(this.roomState(id));
  }

  roomGet(id) {
    if (!isId(id, 6) || !this.row('SELECT id FROM food_rooms WHERE id = ?', id)) return nope('no such room', 404);
    return json(this.roomState(id));
  }

  // The places, and for each how many would go; who has voted, by name if they gave one. Not who chose what.
  roomState(id) {
    const room = this.row('SELECT * FROM food_rooms WHERE id = ?', id);
    const places = JSON.parse(room.places);
    const votes = this.rows('SELECT name, votes FROM food_votes WHERE room = ? ORDER BY at', id);
    const tally = Object.fromEntries(places.map((p) => [p.key, 0]));
    for (const v of votes) for (const [k, yes] of Object.entries(JSON.parse(v.votes || '{}'))) if (yes === 1 && k in tally) tally[k]++;
    return { places, tally, voters: votes.length, names: votes.map((v) => v.name).filter(Boolean), made: room.made };
  }

  // "Dah buka?": someone at a place says whether it's open. One answer per phone per place in half an hour.
  saidAdd(b) {
    const device = isId(b?.device, 16) ? b.device : null;
    const place = typeof b?.place === 'string' && FOOD_PLACE.test(b.place) ? b.place : null;
    const at = cleanPoint(b);
    if (!device || !place || !at || typeof b.open !== 'boolean') return nope('not a check-in');
    const now = this.now();
    if (this.row('SELECT COUNT(*) AS n FROM food_said WHERE device = ? AND at > ?', device, now - 86400e3).n >= SAID_PER_DAY) return nope('too many', 429);
    const again = this.row('SELECT id FROM food_said WHERE device = ? AND place = ? AND at > ?', device, place, now - SAID_AGAIN_MS);
    if (again) this.run('UPDATE food_said SET open = ?, at = ? WHERE id = ?', b.open ? 1 : 0, now, again.id);
    else this.run('INSERT INTO food_said (place, lng, lat, open, at, device) VALUES (?, ?, ?, ?, ?, ?)', place, at.lng, at.lat, b.open ? 1 : 0, now, device);
    return json({ ok: true });
  }

  // What people said in an area in the last three hours: [{ place, open, at }], newest first.
  saidList(bbox) {
    const box = String(bbox || '').split(',').map(Number);
    if (box.length !== 4 || box.some((v) => !Number.isFinite(v))) return nope('which area?');
    const [w, s, e, n] = box;
    if (e <= w || n <= s || e - w > SAID_BOX_DEG || n - s > SAID_BOX_DEG) return nope('too big an area');
    const rows = this.rows('SELECT place, open, at FROM food_said WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ? AND at > ? ORDER BY at DESC LIMIT 2000', s, n, w, e, this.now() - SAID_SHOWN_MS);
    return json({ said: rows.map((r) => ({ place: r.place, open: r.open === 1, at: r.at })) });
  }

  // Lawan: this week's vote, one per phone (changed if sent again).
  lawanVote(b) {
    const device = isId(b?.device, 16) ? b.device : null;
    const week = weekOf(this.now());
    if (!device || b?.week !== week || (b.pick !== 0 && b.pick !== 1)) return nope('not a vote');
    this.run('INSERT OR REPLACE INTO lawan_votes (week, device, pick, at) VALUES (?, ?, ?, ?)', week, device, b.pick, this.now());
    return json(this.lawanState(device));
  }

  lawanGet(device) {
    return json(this.lawanState(isId(device, 16) ? device : null));
  }

  // This week's count, and last week's; and what this phone picked this week.
  lawanState(device) {
    const now = this.now();
    const week = weekOf(now);
    const last = weekOf(now - 7 * 86400e3);
    const count = (w) => {
      const t = [0, 0];
      for (const r of this.rows('SELECT pick, COUNT(*) AS n FROM lawan_votes WHERE week = ? GROUP BY pick', w)) t[r.pick] = r.n;
      return t;
    };
    const mine = device ? this.row('SELECT pick FROM lawan_votes WHERE week = ? AND device = ?', week, device) : null;
    return { week, tally: count(week), last: { week: last, tally: count(last) }, mine: mine ? mine.pick : null };
  }

  /* ----- Parking reminders ----- */

  remindSet(b) {
    const sub = cleanSubscription(b?.sub);
    if (!sub) return nope('notifications not supported here');
    const now = this.now();
    const until = finite(b?.until, now + 60e3, now + PARKING_MAX_MS);
    if (until == null) return nope('not a time');
    const lang = MORNING_LANGS.includes(b.lang) ? b.lang : 'ms';
    const known = isId(b.id, 10) && isId(b.key, 22) ? this.row('SELECT * FROM reminders WHERE id = ?', b.id) : null;
    const mine = known && known.key === b.key;
    const id = mine ? known.id : randomId(10);
    const key = mine ? known.key : randomId(22);
    this.run('DELETE FROM reminders WHERE endpoint = ? AND id != ?', sub.endpoint, id);
    this.run(`INSERT INTO reminders (id, key, endpoint, at, until, lang, sent, message, message_at) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, 0)
      ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, at = excluded.at, until = excluded.until, lang = excluded.lang, sent = 0`,
    id, key, sub.endpoint, Math.round(Math.max(now, until - PARKING_WARN_MS)), Math.round(until), lang);
    return json({ id, key, at: Math.round(Math.max(now, until - PARKING_WARN_MS)) });
  }

  remindOff(b) {
    if (!isId(b?.id, 10) || !isId(b?.key, 22)) return json({ ok: true });
    const r = this.row('SELECT * FROM reminders WHERE id = ?', b.id);
    if (r && r.key === b.key) this.run('DELETE FROM reminders WHERE id = ?', r.id);
    return json({ ok: true });
  }

  /* ----- Reminders to leave ----- */

  // When to leave to get somewhere by a time: one for each phone, gone an hour after.
  leaveSet(b) {
    const sub = cleanSubscription(b?.sub);
    if (!sub) return nope('notifications not supported here');
    const now = this.now();
    const at = finite(b?.at, now + 60e3, now + PARKING_MAX_MS);
    const arrive = finite(b?.arrive, now, now + 2 * PARKING_MAX_MS);
    if (at == null || arrive == null || arrive < at) return nope('not a time');
    const lang = MORNING_LANGS.includes(b.lang) ? b.lang : 'ms';
    const known = isId(b.id, 10) && isId(b.key, 22) ? this.row('SELECT * FROM leaves WHERE id = ?', b.id) : null;
    const mine = known && known.key === b.key;
    const id = mine ? known.id : randomId(10);
    const key = mine ? known.key : randomId(22);
    this.run('DELETE FROM leaves WHERE endpoint = ? AND id != ?', sub.endpoint, id);
    this.run(`INSERT INTO leaves (id, key, endpoint, at, arrive, lang, sent, message, message_at) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, 0)
      ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, at = excluded.at, arrive = excluded.arrive, lang = excluded.lang, sent = 0`,
    id, key, sub.endpoint, Math.round(at), Math.round(arrive), lang);
    return json({ id, key, at: Math.round(at) });
  }

  leaveOff(b) {
    if (!isId(b?.id, 10) || !isId(b?.key, 22)) return json({ ok: true });
    const r = this.row('SELECT * FROM leaves WHERE id = ?', b.id);
    if (r && r.key === b.key) this.run('DELETE FROM leaves WHERE id = ?', r.id);
    return json({ ok: true });
  }

  // Wakes a phone. It then asks what to show.
  async wake(endpoint, now, ttl) {
    const keys = await this.vapid();
    try {
      return await this.fetchImpl(endpoint, {
        method: 'POST',
        headers: { TTL: String(ttl), Urgency: 'high', Authorization: await vapidHeader(endpoint, keys, now), 'Content-Length': '0' },
      });
    } catch {
      return null;
    }
  }

  async commuteTest(b) {
    const c = this.ownCommuter(b);
    if (!c) return nope('no such alert', 404);
    const now = this.now();
    const today = localNow(now).day;
    const tests = c.tests_day === today ? c.tests : 0;
    if (tests >= TESTS_PER_DAY) return nope('too many', 429);
    this.run('UPDATE commuters SET tests_day = ?, tests = ? WHERE id = ?', today, tests + 1, c.id);
    const sent = await this.alert(c, now, { force: true });
    return sent.ok ? json({ ok: true }) : nope(sent.why, sent.status || 502);
  }

  async alert(c, now, { force = false } = {}) {
    const key = this.env?.TOMTOM_API_KEY;
    if (!key) return { ok: false, why: 'no traffic key', status: 503 };
    let times;
    try { times = await commuteTimes(JSON.parse(c.home), JSON.parse(c.work), key, this.fetchImpl); } catch { times = null; }
    if (!times) return { ok: false, why: 'traffic unavailable' };
    const message = commuteMessage(times, now, c.lang);
    if (c.slow_only && !message.slow && !force) return { ok: true, quiet: true };
    this.run('UPDATE commuters SET message = ?, message_at = ? WHERE id = ?', JSON.stringify(message), now, c.id);
    const res = await this.wake(c.endpoint, now, 1800);
    if (!res) return { ok: false, why: 'could not reach the phone' };
    // The phone has turned notifications off or uninstalled: forget the alert.
    if (res.status === 404 || res.status === 410) {
      this.run('DELETE FROM commuters WHERE id = ?', c.id);
      return { ok: false, why: 'notifications were turned off', status: 410 };
    }
    return res.ok ? { ok: true } : { ok: false, why: `push ${res.status}` };
  }

  async cron() {
    const now = this.now();
    // Tidy away what's over.
    this.run('DELETE FROM shares WHERE started < ? OR (ended > 0 AND ended < ?)', now - SHARE_MS - SHARE_AFTER_MS, now - SHARE_AFTER_MS);
    this.run('DELETE FROM reports WHERE expires < ?', now - 3600e3);
    const old = this.rows('SELECT id FROM convoys WHERE touched < ?', now - CONVOY_MS).map((r) => r.id);
    for (const id of old) {
      this.run('DELETE FROM members WHERE convoy = ?', id);
      this.run('DELETE FROM convoys WHERE id = ?', id);
    }
    this.run('DELETE FROM reminders WHERE until < ?', now - 3600e3);
    this.run('DELETE FROM leaves WHERE at < ?', now - 3600e3);
    this.run('DELETE FROM fares WHERE at < ?', now - FARES_KEEP_MS);
    this.run('DELETE FROM marks WHERE at < ?', now - MARKS_KEEP_MS);
    this.run('DELETE FROM hikes WHERE started < ? OR (ended > 0 AND ended < ?)', now - HIKE_MAX_MS - HIKE_KEEP_MS, now - HIKE_KEEP_MS);
    this.run('DELETE FROM hike_watchers WHERE hike NOT IN (SELECT id FROM hikes)');
    this.run('DELETE FROM moves WHERE made < ?', now - MOVE_KEEP_MS);
    this.run('DELETE FROM food_votes WHERE room IN (SELECT id FROM food_rooms WHERE touched < ?)', now - ROOM_MS);
    this.run('DELETE FROM food_rooms WHERE touched < ?', now - ROOM_MS);
    this.run('DELETE FROM food_said WHERE at < ?', now - SAID_KEEP_MS);
    this.run('DELETE FROM lawan_votes WHERE at < ?', now - LAWAN_KEEP_MS);
    // An invitation nobody took up is let go; one with someone looking out stays.
    this.run('DELETE FROM guards WHERE made < ? AND id NOT IN (SELECT guard FROM guard_watchers)', now - GUARD_IDLE_MS);
    const due = this.rows('SELECT * FROM commuters').filter((c) => commuteDue(c, now)).slice(0, COMMUTE_PER_RUN);
    let sent = 0;
    for (const c of due) {
      this.run('UPDATE commuters SET sent_day = ? WHERE id = ?', localNow(now).day, c.id);
      const r = await this.alert(c, now);
      if (r.ok && !r.quiet) sent++;
    }
    const reminders = this.rows('SELECT * FROM reminders WHERE sent = 0 AND at <= ? ORDER BY at LIMIT ?', now, REMINDERS_PER_RUN);
    for (const r of reminders) {
      this.run('UPDATE reminders SET sent = 1, message = ?, message_at = ? WHERE id = ?', JSON.stringify(parkingMessage(r.until, now, r.lang)), now, r.id);
      const res = await this.wake(r.endpoint, now, Math.max(60, Math.round((r.until - now) / 1000)));
      if (res && (res.status === 404 || res.status === 410)) this.run('DELETE FROM reminders WHERE id = ?', r.id);
      else if (res?.ok) sent++;
    }
    const leaves = this.rows('SELECT * FROM leaves WHERE sent = 0 AND at <= ? ORDER BY at LIMIT ?', now, REMINDERS_PER_RUN);
    for (const r of leaves) {
      this.run('UPDATE leaves SET sent = 1, message = ?, message_at = ? WHERE id = ?', JSON.stringify(leaveMessage(r.arrive, r.lang)), now, r.id);
      const res = await this.wake(r.endpoint, now, Math.max(60, Math.round((r.arrive - now) / 1000)));
      if (res && (res.status === 404 || res.status === 410)) this.run('DELETE FROM leaves WHERE id = ?', r.id);
      else if (res?.ok) sent++;
    }
    // Hikes not ended by the time given: watchers told, then again an hour on.
    const late = this.rows('SELECT * FROM hikes WHERE ended = 0 AND ((alerted = 0 AND back_by <= ?) OR (alerted = 1 AND back_by <= ?)) ORDER BY back_by LIMIT ?',
      now, now - HIKE_AGAIN_MS, HIKES_PER_RUN);
    for (const h of late) {
      this.run('UPDATE hikes SET alerted = ? WHERE id = ?', h.alerted + 1, h.id);
      sent += await this.tellWatchers(h, h.alerted === 0 ? 'late' : 'still', now);
    }
    return { due: due.length + reminders.length + leaves.length + late.length, sent };
  }
}
