// Which mall a place is in: "Oriental Kopi @ IOI City Mall", not one of a dozen
// "Oriental Kopi"s. Search results don't say which building a place is in, so
// the outline of every mall in Malaysia, Singapore and Brunei is kept with the
// app in data/malls.json (from OpenStreetMap, refreshed each week by
// scripts/malls-data.mjs), and a place inside one is called by it.

const URL_ = './data/malls.json';
const SCALE = 1e5;
const CELL = 0.01;   // about 1 km: the malls near a point are found at once

// A ring back from whole-number steps (see encodeRing in scripts/malls-data.mjs).
export function decodeRing(flat) {
  const out = [];
  let x = 0, y = 0;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    x += flat[i]; y += flat[i + 1];
    out.push([x / SCALE, y / SCALE]);
  }
  return out;
}

const cellKey = (cx, cy) => `${cx},${cy}`;

export function indexMalls(json) {
  if (!Array.isArray(json?.malls)) throw new Error('not mall data');
  const grid = new Map();
  const list = [];
  for (const [, name, ...encoded] of json.malls) {
    const rings = encoded.map(decodeRing).filter((r) => r.length >= 3);
    if (!name || !rings.length) continue;
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity, area = 0;
    for (const r of rings) {
      for (const [x, y] of r) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
      let a = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
      area += Math.abs(a / 2);
    }
    const mall = { name, rings, box: [w, s, e, n], area };
    list.push(mall);
    for (let cx = Math.floor(w / CELL); cx <= Math.floor(e / CELL); cx++) {
      for (let cy = Math.floor(s / CELL); cy <= Math.floor(n / CELL); cy++) {
        const k = cellKey(cx, cy);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(mall);
      }
    }
  }
  return { grid, list };
}

function inside(ring, x, y) {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) yes = !yes;
  }
  return yes;
}

// The mall a point is inside (the smallest, where one is inside another), or null.
export function mallAt(index, lng, lat) {
  if (!index || !Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  let best = null;
  for (const m of index.grid.get(cellKey(Math.floor(lng / CELL), Math.floor(lat / CELL))) || []) {
    const [w, s, e, n] = m.box;
    if (lng < w || lng > e || lat < s || lat > n) continue;
    if ((!best || m.area < best.area) && m.rings.some((r) => inside(r, lng, lat))) best = m;
  }
  return best ? best.name : null;
}

// The kinds of place that are in a mall rather than just near one: shops,
// restaurants, banks, clinics... not the mall itself, its car park or a road.
const KEYS = new Set(['amenity', 'shop', 'healthcare', 'office', 'craft', 'leisure', 'tourism']);
const NOT = new Set(['mall', 'parking', 'parking_entrance', 'parking_space', 'motorcycle_parking', 'fuel', 'bus_station', 'bus_stop',
  'taxi', 'station', 'platform', 'entrance', 'building', 'yes', 'house', 'apartments', 'residential', 'commercial', 'retail']);
// What sort of place, as search says it ([value, key]) or as Nearby does (the value).
export function canBeInMall(kind) {
  if (Array.isArray(kind)) {
    const [value, key] = kind;
    return KEYS.has(key) && !NOT.has(value);
  }
  return !kind || !NOT.has(kind);
}

const norm = (s) => String(s).toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// First words that don't by themselves say which mall.
const GENERIC = new Set(['pusat', 'plaza', 'shopping', 'galeria', 'gallery', 'centre', 'center', 'kompleks', 'complex', 'megamall', 'wisma', 'menara', 'dataran', 'bangunan', 'pasaraya', 'square', 'avenue', 'paragon', 'central', 'station', 'terminal', 'premium', 'outlets']);

// "Oriental Kopi" in IOI City Mall: "Oriental Kopi @ IOI City Mall". A name
// that already says where ("Starbucks Sunway Pyramid", "Oriental Kopi @ Bandar
// Puteri") is left as it is.
export function withMall(name, mall) {
  if (!mall || !name || name.includes('@')) return name;
  const n = ` ${norm(name)} `, words = norm(mall).split(' ').filter(Boolean);
  if (!words.length) return name;
  const has = (w) => n.includes(` ${w.join(' ')} `);
  if (has(words)) return name;
  if (words.length >= 2 && words[0] !== 'the' && has(words.slice(0, 2))) return name;
  if (words[0].length >= 6 && !GENERIC.has(words[0]) && has(words.slice(0, 1))) return name;
  return `${name} @ ${mall}`;
}

// Which of a place's address lines is the mall's own name, said already.
export const sameAsMall = (part, mall) => !!mall && norm(part) === norm(mall);

let loading = null;
let ready = null;
export function loadMalls({ fetchImpl = (...a) => fetch(...a) } = {}) {
  loading ||= fetchImpl(URL_)
    .then((res) => {
      if (!res.ok) throw new Error(`mall data ${res.status}`);
      return res.json();
    })
    .then(indexMalls)
    .then((index) => { ready = index; return index; })
    .catch((err) => { loading = null; throw err; });
  return loading;
}
// What's loaded already, without waiting: null until then.
export const mallsNow = () => ready;
// Loaded, but waited for no longer than `ms`: null if it isn't there by then.
export function mallsWithin(ms, load = loadMalls) {
  if (ready) return Promise.resolve(ready);
  return Promise.race([load().catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);
}
export const forgetMalls = () => { loading = null; ready = null; };
