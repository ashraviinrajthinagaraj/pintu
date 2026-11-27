// Times of year the roads and the sea are different.
//
// The northeast monsoon on the east coast: most of the resorts on Terengganu's
// islands close, and the boats to them mostly stop. Terengganu's tourism
// director, in Malay Mail on 27 September 2024: operators "suspend operations
// and booking packages from October to February"; the state doesn't order it,
// so a few may stay open.
//
// Days the Ministry of Transport keeps goods vehicles off the roads for a
// festival, enforced by JPJ. They're announced about two weeks before, so each
// is added here by hand when it is, with where it was read.

const MYT = 8 * 3600e3;

export const MONSOON_ISLANDS = [
  { name: 'Perhentian', box: [102.68, 5.87, 102.79, 5.96] },   // [west, south, east, north]
  { name: 'Redang', box: [102.97, 5.71, 103.08, 5.84] },
  { name: 'Lang Tengah', box: [102.87, 5.77, 102.92, 5.82] },
  { name: 'Kapas', box: [103.24, 5.19, 103.29, 5.25] },
  { name: 'Bidong', box: [103.03, 5.59, 103.08, 5.64] },
  { name: 'Tenggol', box: [103.65, 4.78, 103.70, 4.83] },
];
export const MONSOON_SOURCE = 'https://www.malaymail.com/news/malaysia/2024/09/27/as-tourist-arrivals-rise-terengganu-islands-close-resorts-and-hotels-in-preparation-for-northeast-monsoon/151773';

// October to February, in Malaysia.
export const monsoonMonths = (at) => { const m = new Date(at + MYT).getUTCMonth(); return m >= 9 || m <= 1; };

// The island one of these places is on, in the monsoon months: its name, or null.
export function monsoonIsland(places, at) {
  if (!monsoonMonths(at)) return null;
  for (const p of places) {
    if (!p || !Number.isFinite(p.lng)) continue;
    const hit = MONSOON_ISLANDS.find(({ box: [w, s, e, n] }) => p.lng >= w && p.lng <= e && p.lat >= s && p.lat <= n);
    if (hit) return hit.name;
  }
  return null;
}

export const LORRY_BANS = [
  { festival: 'cny', days: ['2026-02-14', '2026-02-15', '2026-02-21', '2026-02-22'], source: 'https://paultan.org/2026/02/04/mot-keluarkan-larangan-kenderaan-berat-guna-jalan-raya-dari-14-15-21-22-feb-sempena-tahun-baru-cina/' },
  { festival: 'raya', days: ['2026-03-19', '2026-03-20', '2026-03-28', '2026-03-29'], source: 'https://paultan.org/2026/03/12/mot-keluarkan-larangan-kenderaan-berat-guna-jalan-raya-dari-19-20-28-29-mac-sempena-aidilfitri-2026/' },
];

const dayOf = (at) => new Date(at + MYT).toISOString().slice(0, 10);

// A ban on the day of `at` (Malaysian time): { festival, source }, or null.
export function lorryBan(at, list = LORRY_BANS) {
  const day = dayOf(at);
  return list.find((b) => b.days.includes(day)) || null;
}
