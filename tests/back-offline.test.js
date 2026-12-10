import test from 'node:test';
import assert from 'node:assert/strict';
import { sideOf, wayBack } from '../js/back-to-route.js';
import { fold, indexArea, indexKey, searchSaved } from '../js/offline-search.js';
import { AREAS, areaKey, areaTiles } from '../js/areas.js';

// A road going east along the equator, 2 km long.
const route = { coords: [[101.0, 3.0], [101.009, 3.0], [101.018, 3.0]] };

test('the way back to the route: how far, which way, and only the part not yet driven', () => {
  // 300 m north of the road, 1 km along, heading north (away from it).
  const back = wayBack(route, { lng: 101.009, lat: 3.0027, heading: 0, speed: 10 }, 900);
  assert.ok(Math.abs(back.distance - 300) < 10, back.distance);
  assert.equal(back.point, 'S');
  assert.equal(back.side, 'behind');
  assert.ok(Math.abs(back.s - 1000) < 15, back.s);
  // Heading east: it's to the right.
  assert.equal(wayBack(route, { lng: 101.009, lat: 3.0027, heading: 90, speed: 10 }, 900).side, 'right');
  // Standing still: which way you face can't be told, so only the compass point.
  assert.equal(wayBack(route, { lng: 101.009, lat: 3.0027, heading: 90, speed: 0 }, 900).side, null);
  // Already driven to 1.8 km: the start of the route isn't where to go back to.
  const later = wayBack(route, { lng: 101.0, lat: 3.001 }, 1800);
  assert.ok(Math.abs(later.s - 1500) < 1, later.s);
  assert.equal(sideOf(180, { heading: 0, speed: 5 }), 'behind');
  assert.equal(sideOf(270, { heading: 0, speed: 5 }), 'left');
  assert.equal(sideOf(10, { heading: 0, speed: 5 }), 'ahead');
});

// A z14 vector tile with a poi layer (one point) and a street (one line).
function tileWith() {
  const enc = [];
  const varint = (out, n) => { while (n > 127) { out.push((n & 127) | 128); n >>>= 7; } out.push(n); };
  const bytes = (out, field, arr) => { varint(out, (field << 3) | 2); varint(out, arr.length); out.push(...arr); };
  const str = (out, field, s) => bytes(out, field, [...Buffer.from(s)]);
  const zz = (n) => (n << 1) ^ (n >> 31);
  const value = (s) => { const v = []; str(v, 1, s); return v; };
  const feature = (tags, geom) => { const f = []; bytes(f, 2, tags); varint(f, (3 << 3) | 0); varint(f, geom.length > 3 ? 2 : 1); bytes(f, 4, geom); return f; };
  const layer = (name, keys, values, feats) => {
    const l = []; str(l, 1, name); for (const f of feats) bytes(l, 2, f); for (const k of keys) str(l, 3, k); for (const v of values) bytes(l, 4, value(v)); varint(l, (5 << 3) | 0); varint(l, 4096); return l;
  };
  const poi = layer('poi', ['name', 'class', 'subclass'], ['Kedai Kopi Café Tioman', 'cafe', 'cafe'], [feature([0, 0, 1, 1, 2, 2], [9, zz(2048), zz(2048)])]);
  const road = layer('transportation_name', ['name'], ['Jalan Tekek'], [feature([0, 0], [9, zz(100), zz(100), 10, zz(200), zz(0)])]);
  bytes(enc, 3, poi);
  bytes(enc, 3, road);
  return new Uint8Array(enc).buffer;
}

function fakeCaches(entries) {
  const store = new Map(entries);
  const cache = {
    match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined),
    put: async (k, res) => { store.set(k, await res.arrayBuffer()); },
    delete: async (k) => store.delete(k),
  };
  return { open: async (name) => { assert.equal(name, AREAS); return cache; }, store };
}

test('searching the areas saved for no signal: by any word, accents and case aside', async () => {
  assert.equal(fold('Café Kopi-Tiam'), 'cafe kopi tiam');
  // One z14 piece over Tioman.
  const box = [104.150, 2.790, 104.151, 2.791];
  const [tile] = areaTiles(box, { minZ: 14, maxZ: 14 });
  const caches = fakeCaches([[areaKey(tile), tileWith()]]);
  const area = { id: 'a1', name: 'Pulau Tioman', box, tiles: 1 };
  const listed = await indexArea(area, { caches });
  assert.deepEqual(listed.map((r) => [r[0], r[1]]), [['Kedai Kopi Café Tioman', 'cafe'], ['Jalan Tekek', 'street']]);
  assert.ok(caches.store.has(indexKey('a1')), 'kept with its pieces');
  const found = await searchSaved('kopi cafe', [area], { caches });
  assert.deepEqual(found.map((h) => [h.name, h.area]), [['Kedai Kopi Café Tioman', 'Pulau Tioman']]);
  assert.deepEqual((await searchSaved('tekek', [area], { caches })).map((h) => h.kind), ['street']);
  assert.deepEqual(await searchSaved('x', [area], { caches }), [], 'one letter is too little');
  assert.deepEqual(await searchSaved('mersing', [area], { caches }), []);
});
