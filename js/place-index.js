// Search by name in a list of shops, offices, clinics and the like that Pintu
// keeps for itself, on top of OpenStreetMap's: Overture Maps' places (from
// Meta, Foursquare, Microsoft and others), which has far more of them. Built
// each month by scripts/places-data.mjs onto the `places` branch, in files by
// the first letters of each word, so "ori" fetches one small file and "orient",
// "oriental k" and the rest are found in it on the phone, with nothing asked.
//
//   regions.json           which parts of the world there are lists for
//   <region>/index.json    { heavy: [...] } the beginnings too common for one file
//   <region>/<key>.txt     every place with a word beginning so
//   <region>/<key>/_.txt   a common one: its best-known, and which squares it's split into
//   <region>/<key>/<cell>.txt   those in that square
import { haversine } from './geo.js';

export const PLACES_BASE = 'https://raw.githubusercontent.com/ashraviinrajthinagaraj/pintu/places/places/';

/* ---------- Words and keys: the same here as when the files are made ---------- */

const ODD = { ı: 'i', ø: 'o', đ: 'd', ł: 'l', ß: 'ss', æ: 'ae', œ: 'oe' };
export const fold = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[ıøđłßæœ]/g, (c) => ODD[c]);
const CJK = /[\u3400-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/;
// "McDonald's" is one word, and so are "K.L." and "A&W".
export const wordsOf = (s) => fold(s).replace(/['’`.]/g, '').replace(/(^|[^\p{L}])(\p{L})\s?&\s?(\p{L})(?!\p{L})/gu, '$1$2$3').match(/[\u3400-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]+|[^\P{L}\u3400-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]+\p{N}*|\p{N}+\p{L}*/gu) || [];

// What a word is filed under: its first three letters, and (for beginnings too
// common for one file) its first five. Chinese by each pair of characters.
export function keysOf(word) {
  if (CJK.test(word)) {
    const c = [...word];
    return c.length === 1 ? [c[0]] : c.slice(0, -1).map((x, i) => x + c[i + 1]);
  }
  return [[...word].slice(0, 3).join('')];
}
export const longKeyOf = (word) => { const c = [...word]; return !CJK.test(word) && c.length >= 5 ? c.slice(0, 5).join('') : null; };
export const fileOf = (key) => (/^[a-z0-9]+$/.test(key) ? key : `u${[...key].map((c) => c.codePointAt(0).toString(16)).join('-')}`);

// What sort of place, as OpenStreetMap would say it, for its icon and its word.
export const KINDS = [null, ['restaurant', 'amenity'], ['cafe', 'amenity'], ['fast_food', 'amenity'], ['hotel', 'tourism'], ['hospital', 'amenity'], ['clinic', 'amenity'],
  ['pharmacy', 'amenity'], ['mosque', 'amenity'], ['place_of_worship', 'amenity'], ['school', 'amenity'], ['university', 'amenity'], ['bank', 'amenity'], ['atm', 'amenity'],
  ['fuel', 'amenity'], ['charging_station', 'amenity'], ['parking', 'amenity'], ['supermarket', 'shop'], ['convenience', 'shop'], ['mall', 'shop'], ['park', 'leisure'],
  ['museum', 'tourism'], ['police', 'amenity'], ['post_office', 'amenity'], ['sports_centre', 'leisure'], ['cinema', 'amenity'], ['library', 'amenity'], ['car_repair', 'shop'],
  ['tyres', 'shop'], ['aerodrome', 'aeroway'], ['station', 'railway'], ['beach', 'natural'], ['attraction', 'tourism'], ['shop', 'shop'], ['food_court', 'amenity']];

export function readLines(text) {
  const out = [];
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const [name, detail, x, y, kind, sure] = line.split('\t');
    const lng = Number(x) / 1e5, lat = Number(y) / 1e5;
    if (!name || !Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    out.push({ name, detail: detail || '', lng, lat, kind: KINDS[Number(kind) || 0], sure: Number(sure) / 9 });
  }
  return out;
}
export const cellsOf = (text) => (text.startsWith('#') ? text.slice(1, text.indexOf('\n')).split(' ').filter(Boolean) : []);

// A square: its level (each half the size of the last, from 4 degrees) and place.
export const cellAt = (level, lng, lat) => { const d = 4 / 2 ** level; return `${level}_${Math.floor(lng / d)}_${Math.floor(lat / d)}`; };
function cellDistance(cell, near) {
  const [level, x, y] = cell.split('_').map(Number);
  const d = 4 / 2 ** level;
  const lng = Math.min(Math.max(near.lng, x * d), (x + 1) * d), lat = Math.min(Math.max(near.lat, y * d), (y + 1) * d);
  return haversine([near.lng, near.lat], [lng, lat]);
}

/* ---------- Matching ---------- */

// Words that say nothing about which place: never what a place is looked up by.
export const EMPTY = new Set(['sdn', 'bhd', 'plt', 'ltd', 'pte', 'co', 'and', 'the', 'of', 'dan', 'di', 'by', 'at', 'in', 've', 'tic', 'san', 'sti', 'ltd', 'as', 'sh', 'pk', 'doo', 'de', 'la', 'e', 'i', 'u', 's', 'm', 'h', 'no', 'ms', 'malaysia', 'turkiye', 'official']);

// What people type for short.
const SHORT = { jln: 'jalan', jl: 'jalan', sg: 'sungai', kg: 'kampung', kpg: 'kampung', tmn: 'taman', bkt: 'bukit', pj: 'petaling', jb: 'johor', kk: 'kota', kb: 'kota', jpn: 'jabatan', rest: 'restoran', st: 'stesen', cad: 'cadde', mah: 'mahalle' };

// One letter wrong, missing, extra or swapped, once a word is long enough for that to be a slip.
export function nearlyStarts(word, typed) {
  if (typed.length < 5) return false;
  for (const len of [typed.length, typed.length - 1, typed.length + 1]) {
    const w = word.slice(0, len);
    if (w.length < typed.length - 1) continue;
    let i = 0;
    while (i < w.length && i < typed.length && w[i] === typed[i]) i++;
    const a = w.slice(i), b = typed.slice(i);
    if (a.slice(1) === b.slice(1) || a === b.slice(1) || a.slice(1) === b) return true;
    if (a.length > 1 && a[0] === b[1] && a[1] === b[0] && a.slice(2) === b.slice(2)) return true;
  }
  return false;
}

// How well a place answers what was typed, 0 to 100, or 0 if it doesn't.
export function howWell(place, typed) {
  const { words, whole } = typed;
  place.w ||= wordsOf(place.name);
  const name = (place.n ||= place.w.join(' '));
  if (name === whole) return 100;
  let inName = 0, slips = 0;
  const left = [];
  for (const q of words) {
    if (place.w.some((w) => w.startsWith(q) || (CJK.test(q) && w.includes(q)))) inName++;
    else left.push(q);
  }
  if (left.length) {
    // The rest may say where: "village park damansara".
    place.dw ||= wordsOf(place.detail);
    for (const q of left) {
      if (place.dw.some((w) => w.startsWith(q) || w.startsWith(SHORT[q] || q)) || (SHORT[q] && place.w.some((w) => w.startsWith(SHORT[q])))) continue;
      if (place.w.some((w) => nearlyStarts(w, q))) { slips++; inName++; continue; }
      return 0;
    }
  }
  if (!inName) return 0;
  const base = name.startsWith(whole) ? 84 : left.length ? 62 : 74;
  // "ZUS Coffee" for "zus" more than a name with much else in it.
  return Math.max(1, base - slips * 22 - Math.min(10, Math.max(0, place.w.length - words.length) * 1.5));
}

// Nearer is better, less and less: a kilometre or two hardly matters, and a
// place 300 km away isn't much worse than one 150 km away.
export const awayCost = (metres) => (metres == null ? 0 : Math.min(48, 8 * Math.log2(1 + metres / 2000)));

// How sure it is that it's there: a little for the surest, a lot off for one
// that doesn't say its street, which may only be somewhere in that town.
const trust = (p) => { const d = (p.sure ?? 0.7) - 0.7; return d > 0 ? d * 12 : d * 45; };
// Places many people look for, before a shop with their name in its own.
const KNOWN = new Set(['mall', 'hospital', 'university', 'aerodrome', 'station', 'attraction', 'museum']);

export function typedOf(q) { const words = wordsOf(q); return { words, whole: words.join(' ') }; }

export function rankPlaces(places, typed, near, max = 12) {
  const hits = [];
  for (const p of places) {
    const well = howWell(p, typed);
    if (!well) continue;
    const metres = near ? haversine([near.lng, near.lat], [p.lng, p.lat]) : null;
    hits.push({ p, metres, score: well - awayCost(metres) + trust(p) + (KNOWN.has(p.kind?.[0]) ? 5 : 0) });
  }
  hits.sort((a, b) => b.score - a.score);
  const out = [];
  for (const h of hits) {
    // The same place entered twice, a street apart.
    if (out.some((o) => o.p.n === h.p.n && haversine([o.p.lng, o.p.lat], [h.p.lng, h.p.lat]) < 150)) continue;
    out.push(h);
    if (out.length >= max) break;
  }
  return out;
}

/* ---------- The files ---------- */

const CELLS_READ = 5;      // a common word: the squares around you, no more
const KEEP = 60;
let regionsAsked = null;
const files = new Map();   // url -> promise of its text

export const forgetPlaces = () => { files.clear(); regionsAsked = null; };

async function read(path, { fetchImpl = (...a) => fetch(...a) } = {}) {
  let p = files.get(path);
  if (!p) {
    p = fetchImpl(PLACES_BASE + path).then((res) => {
      if (res.status === 404) return '';
      if (!res.ok) throw new Error(`places ${res.status}`);
      return res.text();
    }).catch((e) => { files.delete(path); throw e; });
    files.set(path, p);
    if (files.size > KEEP) files.delete(files.keys().next().value);
  }
  return p;
}
const parsed = new WeakMap();
async function placesIn(path, opts) {
  const text = await read(path, opts);
  const key = files.get(path);
  if (key && parsed.has(key)) return parsed.get(key);
  const got = { places: readLines(text), cells: cellsOf(text) };
  if (key) parsed.set(key, got);
  return got;
}

export async function regionsFor(near, opts = {}) {
  regionsAsked ||= read('regions.json', opts).then((t) => JSON.parse(t || '[]')).catch((e) => { regionsAsked = null; throw e; });
  const all = await regionsAsked;
  const inside = near ? all.filter((r) => r.boxes.some(([w, s, e, n]) => near.lng >= w && near.lng <= e && near.lat >= s && near.lat <= n)) : [];
  return inside.length ? inside : all.filter((r) => r.home);
}

// The commonest beginnings, asked for as the search box opens so the first
// letters typed go straight to the right file.
const heavyIn = async (region, opts) => { const t = await read(`${region.id}/index.json`, opts); return new Set(JSON.parse(t || '{}').heavy || []); };
export const warmPlaces = (near, opts = {}) => regionsFor(near, opts).then((rs) => Promise.all(rs.map((r) => heavyIn(r, opts)))).catch(() => {});

// Which files answer what's typed: those of its rarest words.
export function filesFor(typed, heavy) {
  const picks = [];
  for (const word of typed.words) {
    if (EMPTY.has(word)) continue;
    for (const w of new Set([word, SHORT[word]].filter(Boolean))) {
      const long = longKeyOf(w);
      for (const key of keysOf(w).slice(0, 1)) {
        // Two letters say little, when there's a longer word to go by.
        if ([...w].length < 3 && !CJK.test(w) && !/^\d/.test(w) && typed.words.some((x) => x.length > 2)) continue;
        if (!heavy.has(key)) picks.push({ key, common: false, size: [...w].length });
        else if (long && !heavy.has(long)) picks.push({ key: long, common: false, size: [...w].length });
        else picks.push({ key: long || key, common: true, size: [...w].length });
      }
    }
  }
  picks.sort((a, b) => a.common - b.common || b.size - a.size);
  const seen = new Set();
  const out = picks.filter((p) => !seen.has(p.key) && seen.add(p.key));
  // Common words only if there's nothing better, and then the most telling one or two.
  const rare = out.filter((p) => !p.common);
  return rare.length ? [...rare.slice(0, 2), ...out.filter((p) => p.common).slice(0, 1)] : out.slice(0, 2);
}

// Places by name, best first: [{ p, metres, score }].
export async function findInPlaces(q, near, opts = {}) {
  const typed = typedOf(q);
  if (!typed.words.length) return [];
  const regions = await regionsFor(near, opts);
  const found = await Promise.all(regions.map(async (region) => {
    const heavy = await heavyIn(region, opts);
    const lists = await Promise.all(filesFor(typed, heavy).map(async ({ key, common }) => {
      const base = `${region.id}/${fileOf(key)}`;
      if (!common) return (await placesIn(`${base}.txt`, opts)).places;
      const top = await placesIn(`${base}/_.txt`, opts);
      if (!near) return top.places;
      const cells = top.cells.map((c) => ({ c, d: cellDistance(c, near) })).sort((a, b) => a.d - b.d).slice(0, CELLS_READ);
      const parts = await Promise.all(cells.map(({ c }) => placesIn(`${base}/${c}.txt`, opts).then((x) => x.places).catch(() => [])));
      return [...top.places, ...parts.flat()];
    }));
    return lists.flat();
  }));
  // One place can be in several of the files.
  const seen = new Set();
  const all = found.flat().filter((p) => { const k = `${p.name}|${p.lng}|${p.lat}`; return !seen.has(k) && seen.add(k); });
  return rankPlaces(all, typed, near);
}
