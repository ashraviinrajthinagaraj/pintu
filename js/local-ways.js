// Ways of a country worth knowing before you go: when its weekend is, its
// calendar, shops shutting at prayer times, and where not everyone may go.
//  - Weekends on Friday and Saturday across much of the Middle East and North
//    Africa, Bangladesh and Israel; Friday alone in Iran and Afghanistan;
//    Friday and Sunday in Brunei (the UAE moved to Saturday and Sunday in 2022).
//    Malaysia's own states are in holidays.js.
//  - The calendar in daily use: Saudi Arabia's Umm al-Qura Hijri dates, and
//    the Solar Hijri in Iran and Afghanistan, as the phone's calendar gives them.
//  - Saudi Arabia: since 2021 shops may stay open at prayer times, but many still
//    close for about 15 to 30 minutes.
//  - Makkah: only Muslims may enter; police checkpoints on the roads in turn
//    others onto a separate road. In the weeks of Hajj, entry needs a Hajj
//    permit, which tourist and visit visas don't give (Saudi Ministry of Hajj).

export const WEEKEND = {
  SA: [5, 6], QA: [5, 6], KW: [5, 6], OM: [5, 6], BH: [5, 6], JO: [5, 6], EG: [5, 6], IQ: [5, 6], YE: [5, 6],
  DZ: [5, 6], LY: [5, 6], SD: [5, 6], BD: [5, 6], IL: [5, 6], IR: [5], AF: [5], BN: [5, 0],
};
export const CALENDAR = { SA: 'islamic-umalqura', IR: 'persian', AF: 'persian' };
export const PRAYER_SHUT = new Set(['SA']);

const up = (cc) => String(cc || '').toUpperCase();
export const weekendOf = (cc) => WEEKEND[up(cc)] || null;
export const calendarOf = (cc) => CALENDAR[up(cc)] || null;

// A date in a calendar, as numbers: { year, month, day }, or null if the
// phone doesn't have it.
export function datesIn(calendar, ms = Date.now()) {
  try {
    const parts = new Intl.DateTimeFormat(`en-u-ca-${calendar}-nu-latn`, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'Asia/Riyadh' }).formatToParts(new Date(ms));
    const get = (type) => Number(parts.find((p) => p.type === type)?.value);
    const out = { year: get('year') || Number(parts.find((p) => p.type === 'relatedYear')?.value), month: get('month'), day: get('day') };
    return Number.isFinite(out.month) && Number.isFinite(out.day) ? out : null;
  } catch {
    return null;
  }
}

// Places not everyone may go: a centre and how far out the roads in are checked.
export const HOLY = [{ id: 'makkah', cc: 'SA', lat: 21.4225, lng: 39.8262, radiusM: 15000 }];
const M_PER_DEG = 111320;
const near = (p, h) => {
  const k = Math.cos((h.lat * Math.PI) / 180);
  return Math.hypot((p[0] - h.lng) * M_PER_DEG * k, (p[1] - h.lat) * M_PER_DEG) <= h.radiusM;
};
// Those a route goes into (its coords as [lng, lat]).
export function holyOnRoute(coords) {
  const step = Math.max(1, Math.floor((coords?.length || 0) / 2000));
  return HOLY.filter((h) => {
    for (let i = 0; i < coords.length; i += step) if (near(coords[i], h)) return true;
    return near(coords[coords.length - 1], h);
  });
}
// The weeks of Hajj, when entering Makkah needs a permit: from the 25th of
// Shawwal to the 15th of Dhu al-Hijjah (as Saudi Arabia has set them lately).
export function hajjSeason(ms = Date.now()) {
  const d = datesIn('islamic-umalqura', ms);
  if (!d) return false;
  return (d.month === 10 && d.day >= 25) || d.month === 11 || (d.month === 12 && d.day <= 15);
}
