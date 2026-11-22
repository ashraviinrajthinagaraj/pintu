// School zones: a school beside the road, at the times children are arriving
// or leaving. Malaysia's schools run a morning session and, in many, an
// afternoon one: the busy times are before school, around midday when one
// ends and the other starts, and when the afternoon ends. Kedah, Kelantan and
// Terengganu keep Friday and Saturday as the weekend; the rest of the country,
// Johor included since 2025, Saturday and Sunday. School holidays aren't known,
// so a quiet school on a holiday is still warned of: better than the other way.

const FRI_SAT = new Set(['Kedah', 'Kelantan', 'Terengganu']);
// Minutes from midnight: 6:30–8:00, 12:30–2:30 and 5:30–7:00.
export const SCHOOL_WINDOWS = [[390, 480], [750, 870], [1050, 1140]];
const MYT_MS = 8 * 3600e3;

export function schoolDay(now, state = null) {
  const day = new Date(now + MYT_MS).getUTCDay();
  return FRI_SAT.has(state) ? day !== 5 && day !== 6 : day !== 0 && day !== 6;
}

export function schoolTime(now, state = null) {
  if (!schoolDay(now, state)) return false;
  const d = new Date(now + MYT_MS);
  const m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return SCHOOL_WINDOWS.some(([a, b]) => m >= a && m < b);
}
