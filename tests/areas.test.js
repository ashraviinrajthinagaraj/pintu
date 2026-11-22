import test from 'node:test';
import assert from 'node:assert/strict';
import { areaKey, areaTiles, AREAS, cleanAreas, DEM_BYTES, demTiles, estimate, keyForUrl, MAX_TILES, removeArea, saveArea } from '../js/areas.js';
import { fakeCaches } from './helpers/fake-caches.js';

// About 6 km by 5 km around Kuala Lumpur's centre, and the whole of Selangor and more.
const KL = [101.67, 3.13, 101.725, 3.175];
const HUGE = [100.5, 2.0, 103.5, 4.5];
const TEMPLATE = 'https://tiles.openfreemap.org/planet/20251112_001001_pt/{z}/{x}/{y}.pbf';

test('the pieces of an area, wide views first, down to zoom 14', () => {
  const tiles = areaTiles(KL);
  assert.equal(tiles[0].z, 8);
  assert.equal(tiles.at(-1).z, 14);
  assert.ok(tiles.every((t, i) => i === 0 || t.z >= tiles[i - 1].z));
  const z14 = tiles.filter((t) => t.z === 14);
  assert.ok(z14.length >= 4 && z14.length <= 12, String(z14.length));
  assert.equal(new Set(tiles.map(areaKey)).size, tiles.length);
});

test('how big an area is, and when it is too big to keep', () => {
  const small = estimate(KL);
  assert.equal(small.tooBig, false);
  assert.ok(small.bytes > 0 && small.bytes < 2e6);
  const huge = estimate(HUGE);
  assert.ok(huge.tiles > MAX_TILES);
  assert.equal(huge.tooBig, true);
});

test('a saved piece is kept without the date OpenFreeMap puts in its address', () => {
  assert.equal(keyForUrl('https://tiles.openfreemap.org/planet/20251112_001001_pt/14/13030/7940.pbf'), 'https://tiles.openfreemap.org/area/14/13030/7940.pbf');
  assert.equal(keyForUrl('https://tiles.openfreemap.org/planet/20260101_000000_pt/14/13030/7940.pbf'), 'https://tiles.openfreemap.org/area/14/13030/7940.pbf');
  assert.equal(keyForUrl('https://tiles.openfreemap.org/styles/liberty'), null);
  assert.equal(keyForUrl('https://evil.example/planet/x/1/2/3.pbf'), null);
});

test('saving an area: every piece fetched and kept, with progress; empty sea is fine', async () => {
  const caches = fakeCaches();
  const asked = [];
  const progress = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    if (url.includes('/8/')) return new Response(null, { status: 204 });
    return new Response(new Uint8Array(100), { status: 200, headers: { 'content-type': 'application/x-protobuf' } });
  };
  const got = await saveArea(KL, TEMPLATE, { caches, fetchImpl, onProgress: (p) => progress.push(p) });
  const tiles = areaTiles(KL);
  assert.equal(got.tiles, tiles.length);
  assert.equal(got.saved, tiles.length);
  assert.equal(asked.length, tiles.length);
  assert.ok(asked.every((u) => u.startsWith('https://tiles.openfreemap.org/planet/20251112_001001_pt/')));
  assert.deepEqual(progress.at(-1), { done: tiles.length, total: tiles.length, bytes: (tiles.length - tiles.filter((t) => t.z === 8).length) * 100 });
  const store = await caches.open(AREAS);
  assert.ok(await store.match(areaKey(tiles.at(-1))));
});

test('no signal: it gives up after a run of failures, and says so', async () => {
  const caches = fakeCaches();
  let asked = 0;
  const got = await saveArea(KL, TEMPLATE, { caches, fetchImpl: async () => { asked++; throw new TypeError('Failed to fetch'); } });
  assert.equal(got.stopped, true);
  assert.ok(asked < 20, String(asked));
  await assert.rejects(saveArea(HUGE, TEMPLATE, { caches, fetchImpl: async () => new Response('') }), /too big/);
});

test('forgetting an area keeps the pieces another saved area shares', async () => {
  const caches = fakeCaches();
  const fetchImpl = async () => new Response(new Uint8Array(10));
  const next = [101.70, 3.13, 101.76, 3.175];   // overlaps KL on its east side
  await saveArea(KL, TEMPLATE, { caches, fetchImpl });
  await saveArea(next, TEMPLATE, { caches, fetchImpl });
  const store = await caches.open(AREAS);
  const shared = areaTiles(KL).filter((t) => areaTiles(next).some((u) => u.z === t.z && u.x === t.x && u.y === t.y));
  assert.ok(shared.length > 0);
  const removed = await removeArea({ box: KL }, [{ box: next }], { caches });
  assert.equal(removed, areaTiles(KL).length - shared.length);
  for (const t of shared) assert.ok(await store.match(areaKey(t)), 'still there for the other area');
});

test('a hike\'s area keeps the ground\'s heights too, and forgets them with it', async () => {
  const caches = fakeCaches();
  const asked = [];
  const fetchImpl = async (url) => { asked.push(url); return new Response(new Uint8Array(10), { headers: { 'content-type': url.endsWith('.png') ? 'image/png' : 'application/x-protobuf' } }); };
  const hill = [101.78, 3.20, 101.80, 3.22];
  const plain = estimate(hill), withHills = estimate(hill, { terrain: true });
  assert.equal(withHills.tiles, plain.tiles);
  assert.equal(withHills.bytes - plain.bytes, demTiles(hill).length * DEM_BYTES);
  const got = await saveArea(hill, TEMPLATE, { caches, fetchImpl, terrain: true });
  const dem = asked.filter((u) => u.startsWith('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'));
  assert.equal(dem.length, demTiles(hill).length);
  assert.ok(demTiles(hill).every((t) => t.z <= 13), 'no finer than the terrain goes');
  assert.equal(got.tiles, areaTiles(hill).length + dem.length);
  const store = await caches.open(AREAS);
  assert.ok(await store.match(dem[0]), 'kept under its own address');
  assert.equal(await removeArea({ box: hill, terrain: true }, [], { caches }), got.tiles);
  assert.equal(await store.match(dem[0]), undefined);
});

test('the list of saved areas, tidied', () => {
  assert.deepEqual(cleanAreas([
    { id: 'a', name: 'Kampung', box: [101.67, 3.13, 101.725, 3.175], tiles: 120, bytes: 4000000, at: 5 },
    { id: 'b', box: [1, 1, 0, 2] },
    { id: 'c', box: 'x' },
    null,
  ]), [{ id: 'a', name: 'Kampung', box: [101.67, 3.13, 101.725, 3.175], tiles: 120, bytes: 4000000, at: 5 }]);
  assert.deepEqual(cleanAreas('nope'), []);
});
