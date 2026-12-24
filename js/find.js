// Search as you type, from everywhere Pintu can look, each shown as it answers
// rather than when the slowest has:
//
//   at once      where you've been before
//   ~50 ms       Pintu's own list of places (js/place-index.js), found on the phone
//   ~300 ms      OpenStreetMap's, by Photon (js/search.js)
//   on a pause   street addresses and shops from TomTom (js/tomtom.js)
import { haversine } from './geo.js';
import { mallAt, mallsNow, withMall } from './mall-data.js';
import { awayCost, findInPlaces, howWell, typedOf, wordsOf } from './place-index.js';
import { isBig, parseCoordinates, searchPlaces } from './search.js';
import { mergeResults, searchAddresses } from './tomtom.js';

export const NAMED_PAUSE_MS = 160;
export const ADDRESS_PAUSE_MS = 450;
const MOST = 14;
const LOOKS_LIKE_ADDRESS = /\d.*\p{L}|\p{L}.*\d|\b(jalan|jln|lorong|lrg|persiaran|lebuh)\b/iu;

const metresOf = (near, p) => (near ? haversine([near.lng, near.lat], [p.lng, p.lat]) : null);
const plain = (s) => wordsOf(String(s).split(' @ ')[0]).join(' ');

// One place by two sources: the same name (or one that starts with the other)
// a short walk apart, or the very same spot and the same first word.
export function sameOne(a, b) {
  const d = haversine([a.lng, a.lat], [b.lng, b.lat]);
  const x = plain(a.name), y = plain(b.name);
  // A mall is a big place: its pin can be at any of its doors.
  const mall = a.kind?.[0] === 'mall' || b.kind?.[0] === 'mall';
  if (mall && x === y && d < 700) return true;
  if (d > 250) return false;
  if (!x || !y) return false;
  if (x === y) return true;
  if (d < 120 && (x.startsWith(`${y} `) || y.startsWith(`${x} `))) return true;
  return d < 30 && x.split(' ')[0] === y.split(' ')[0];
}

// The malls by what's typed, at the building itself: "mid valley", "ioi city".
function mallsFor(typed, near, malls) {
  if (!malls?.list || typed.whole.length < 3) return [];
  const out = [];
  for (const m of malls.list) {
    const well = howWell(m, typed);
    if (well < 62) continue;
    const p = { name: m.name, detail: '', lng: (m.box[0] + m.box[2]) / 2, lat: (m.box[1] + m.box[3]) / 2, country: '', kind: ['mall', 'shop'] };
    // The bigger, the more it's likely meant (a square of 0.002 degrees is about 5 hectares).
    out.push({ p, score: well - awayCost(metresOf(near, p)) * 0.7 + 14 + Math.min(8, (m.area / 4e-6) * 4) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 4);
}

// A page called by a mall's whole name but pinned somewhere else altogether:
// it isn't there. (One whose name goes on, "KFC", say, is a place of its own.)
function misplaced(p, malls) {
  if (!malls?.list) return false;
  const name = plain(p.name);
  const called = malls.list.filter((m) => { const w = (m.plain ??= plain(m.name)); return w.includes(' ') && (name === w || name.startsWith(`${w} `)); });
  return called.length > 0 && called.every((m) => haversine([p.lng, p.lat], [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2]) > 1500);
}

// Everything found so far in one list, the likeliest first.
//   kept     places you've been to that match
//   listed   from Pintu's own list: [{ p, metres, score }]
//   named    from OpenStreetMap, in its order (which knows what's well known)
//   addresses   from TomTom
export function putTogether(q, near, { kept = [], listed = [], named = [], addresses = [] }, malls = null) {
  const typed = typedOf(q);
  const street = LOOKS_LIKE_ADDRESS.test(q);
  const base = mergeResults(named, addresses, q);
  const scored = base.map((p, i) => {
    const well = howWell({ name: p.name.split(' @ ')[0], detail: `${p.detail || ''} ${p.name.split(' @ ')[1] || ''}` }, typed) || 40;
    const at = named.indexOf(p);
    return { p, score: well - awayCost(metresOf(near, p)) + (at >= 0 ? [16, 11, 7, 4][at] ?? 2 : 0) + (i === 0 && (p.big || isBig(p, q)) ? 100 : 0) + (p.address && street ? 45 : 0) };
  });
  // Their own order stands: each is worth at least what comes after it.
  for (let i = scored.length - 2; i >= 0; i--) scored[i].score = Math.max(scored[i].score, scored[i + 1].score);
  for (const m of mallsFor(typed, near, malls)) {
    const twin = scored.find((s) => sameOne(s.p, m.p) || (plain(s.p.name) === plain(m.p.name) && haversine([s.p.lng, s.p.lat], [m.p.lng, m.p.lat]) < 700));
    if (twin) twin.score = Math.max(twin.score, m.score);
    else scored.push(m);
  }
  for (const { p, score } of listed) {
    if (misplaced(p, malls)) continue;
    const twin = scored.find((s) => sameOne(s.p, p));
    if (twin) {
      twin.score = Math.max(twin.score, score);
      if (!twin.p.detail && p.detail) twin.p = { ...twin.p, detail: p.detail };
      continue;
    }
    const mall = malls && p.kind ? mallAt(malls, p.lng, p.lat) : null;
    scored.push({ score, p: { name: mall && p.kind[0] !== 'mall' ? withMall(p.name, mall) : p.name, detail: p.detail, lng: p.lng, lat: p.lat, country: '', ...(p.kind ? { kind: p.kind } : {}), listed: true } });
  }
  scored.sort((a, b) => b.score - a.score);
  const out = [];
  for (const p of kept) {
    if (howWell({ name: p.name, detail: p.detail || '' }, typed) >= 40 && out.length < 3) out.push({ ...p, kept: true });
  }
  for (const { p } of scored) {
    if (out.length >= MOST) break;
    if (out.some((o) => sameOne(o, p) || (o.name === p.name && o.detail === p.detail))) continue;
    out.push(p);
  }
  return out;
}

const pause = (ms, signal) => new Promise((resolve, reject) => {
  if (ms <= 0) { resolve(); return; }
  const id = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(id); reject(new DOMException('stopped', 'AbortError')); }, { once: true });
});

// Asks them all; `on(list, { done })` each time there's more to show. Resolves
// with the whole list; throws only if the main search failed and nothing else
// found anything.
export async function find(q, { near = null, signal, kept = [], on = () => {}, wait = true, server = null, places = true, sources = {} } = {}) {
  const { byName = searchPlaces, byAddress = searchAddresses, inList = findInPlaces, malls = mallsNow } = sources;
  const got = { kept, listed: [], named: [], addresses: [] };
  if (parseCoordinates(q)) {
    const list = await byName(q, { near, signal });
    on(list, { done: true });
    return list;
  }
  let failed = null, left = 3;
  const show = () => { if (!signal?.aborted) on(putTogether(q, near, got, malls()), { done: left === 0 }); };
  const add = async (what, asked, { matters = false } = {}) => {
    try { got[what] = await asked(); } catch (e) { if (matters) failed = e; }
    left--;
    if (left === 0 || got[what].length) show();
  };
  if (kept.length) show();
  await Promise.all([
    add('listed', () => (places && q.trim().length >= 2 ? inList(q, near) : [])),
    add('named', () => pause(wait ? NAMED_PAUSE_MS : 0, signal).then(() => byName(q, { near, signal })), { matters: true }),
    add('addresses', () => (server && q.length >= 4 ? pause(wait ? ADDRESS_PAUSE_MS : 0, signal).then(() => byAddress(q, near, { signal })) : [])),
  ]);
  const list = putTogether(q, near, got, malls());
  if (failed && !list.length) throw failed;
  return list;
}

// What's on the screen stays where it is once it's been there long enough to be
// tapped: later answers go below, so nothing moves under a finger.
export function settle(shown, next, shownForMs, after = 700) {
  if (!shown?.length || shownForMs < after) return next;
  const same = (a) => (b) => a.name === b.name && a.lng === b.lng && a.lat === b.lat;
  const stays = shown.map((a) => next.find((b) => same(a)(b) || sameOne(a, b)) || a);
  return [...stays, ...next.filter((b) => !stays.includes(b) && !stays.some((a) => sameOne(a, b)))].slice(0, MOST);
}
