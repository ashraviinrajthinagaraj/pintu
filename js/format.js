// Numbers as people read and hear them.

export function roundDistance(metres) {
  if (metres < 100) return Math.max(10, Math.round(metres / 10) * 10);
  if (metres < 1000) return Math.round(metres / 50) * 50;
  return metres;
}

function kmValue(metres) {
  const km = metres / 1000;
  return km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
}

// The units as the language in use writes them (set with it, by app.js).
const SHORT = { ru: ['м', 'км'], ar: ['م', 'كم'] };
const DECIMAL_COMMA = new Set(['tr', 'es', 'ru']);
let written = 'en';
export const setUnitLang = (lang) => { written = lang; };

export function fmtDistance(metres) {
  const r = roundDistance(metres);
  const [m, km] = SHORT[written] || ['m', 'km'];
  if (r < 1000) return `${r} ${m}`;
  const v = String(kmValue(r));
  return `${DECIMAL_COMMA.has(written) ? v.replace('.', ',') : v} ${km}`;
}

// Russian and Arabic nouns change with the number: 1 километр, 2 километра,
// 5 километров. A fraction takes the "few" form in Russian.
function ruForm(n, one, few, many) {
  if (!Number.isInteger(n)) return few;
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}
// Arabic: one, two, three to ten, and eleven and up each have their own form.
function arCount(n, { one, two, few, many }) {
  if (!Number.isInteger(n)) return `${n} ${many}`;
  if (n === 1) return one;
  if (n === 2) return two;
  const b = n % 100;
  return `${n} ${b >= 3 && b <= 10 ? few : many}`;
}
// Said with the decimal comma, as these languages write it.
const comma = (n) => String(n).replace('.', ',');

export function sayDistance(metres, lang) {
  const r = roundDistance(metres);
  if (lang === 'ms') return r < 1000 ? `${r} meter` : `${kmValue(r)} kilometer`;
  if (lang === 'zh') return r < 1000 ? `${r}米` : `${kmValue(r)}公里`;
  if (lang === 'ta') return r < 1000 ? `${r} மீட்டர்` : `${kmValue(r)} கிலோமீட்டர்`;
  if (lang === 'tr') return r < 1000 ? `${r} metre` : `${comma(kmValue(r))} kilometre`;
  if (lang === 'es') {
    if (r < 1000) return `${r} metros`;
    const km = kmValue(r);
    return `${comma(km)} ${km === 1 ? 'kilómetro' : 'kilómetros'}`;
  }
  if (lang === 'ru') {
    if (r < 1000) return `${r} ${ruForm(r, 'метр', 'метра', 'метров')}`;
    const km = kmValue(r);
    return `${comma(km)} ${ruForm(km, 'километр', 'километра', 'километров')}`;
  }
  if (lang === 'ar') {
    if (r < 1000) return arCount(r, { one: 'متر واحد', two: 'متران', few: 'أمتار', many: 'متر' });
    return arCount(kmValue(r), { one: 'كيلومتر واحد', two: 'كيلومتران', few: 'كيلومترات', many: 'كيلومتر' });
  }
  if (r < 1000) return `${r} metres`;
  const km = kmValue(r);
  return `${km} ${km === 1 ? 'kilometre' : 'kilometres'}`;
}

const UNITS = {
  ms: ['j', 'min'], en: ['hr', 'min'], zh: ['小时', '分钟'], ta: ['மணி', 'நிமி'],
  tr: ['sa', 'dk'], es: ['h', 'min'], ru: ['ч', 'мин'], ar: ['س', 'د'],
};

export function fmtDuration(seconds, lang) {
  const mins = Math.max(1, Math.round(seconds / 60));
  const [hour, min] = UNITS[lang] || UNITS.en;
  if (mins < 60) return `${mins} ${min}`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} ${hour} ${m} ${min}` : `${h} ${hour}`;
}

// A length of time as it's said aloud.
export function sayDuration(seconds, lang) {
  const mins = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(mins / 60), m = mins % 60;
  if (lang === 'ms') return [h ? `${h} jam` : '', m ? `${m} minit` : ''].filter(Boolean).join(' ');
  if (lang === 'zh') return `${h ? `${h}小时` : ''}${m ? `${m}分钟` : ''}`;
  if (lang === 'ta') return [h ? `${h} மணி நேரம்` : '', m ? `${m} நிமிடம்` : ''].filter(Boolean).join(' ');
  if (lang === 'tr') return [h ? `${h} saat` : '', m ? `${m} dakika` : ''].filter(Boolean).join(' ');
  if (lang === 'es') return [h ? `${h} ${h === 1 ? 'hora' : 'horas'}` : '', m ? `${m} ${m === 1 ? 'minuto' : 'minutos'}` : ''].filter(Boolean).join(' y ');
  if (lang === 'ru') return [h ? `${h} ${ruForm(h, 'час', 'часа', 'часов')}` : '', m ? `${m} ${ruForm(m, 'минута', 'минуты', 'минут')}` : ''].filter(Boolean).join(' ');
  if (lang === 'ar') {
    return [
      h ? arCount(h, { one: 'ساعة واحدة', two: 'ساعتان', few: 'ساعات', many: 'ساعة' }) : '',
      m ? arCount(m, { one: 'دقيقة واحدة', two: 'دقيقتان', few: 'دقائق', many: 'دقيقة' }) : '',
    ].filter(Boolean).join(' و');
  }
  const part = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  return [h ? part(h, 'hour') : '', m ? part(m, 'minute') : ''].filter(Boolean).join(' ');
}

// How each language writes dates, times and numbers. Arabic with the same
// digits as the rest of Pintu's words (0-9), so a sentence doesn't mix two kinds.
export const LOCALES = {
  ms: 'ms-MY', en: 'en-MY', zh: 'zh-MY', ta: 'ta-MY',
  tr: 'tr-TR', es: 'es', ru: 'ru-RU', ar: 'ar-u-nu-latn',
};
export const localeOf = (lang) => LOCALES[lang] || LOCALES.en;

// The time on the clock, here or (with `timeZone`) somewhere else.
export function fmtClock(date, lang, timeZone) {
  return date.toLocaleTimeString(localeOf(lang), { hour: 'numeric', minute: '2-digit', ...(timeZone ? { timeZone } : {}) });
}
