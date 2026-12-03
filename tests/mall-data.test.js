import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AT_LEAST, QUERY, areaM2, compact, encodeRing, mallName, rings, serialise, simplify } from '../scripts/malls-data.mjs';
import { canBeInMall, decodeRing, forgetMalls, indexMalls, loadMalls, mallAt, mallsNow, mallsWithin, withMall } from '../js/mall-data.js';
import { parseResults, searchPlaces, toPlace } from '../js/search.js';

beforeEach(() => forgetMalls());

// A square mall about 220 m across, around (101.7149, 2.9701): IOI City Mall's spot.
const box = (x, y, d) => [[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]];
const geom = (ring) => ring.map(([lon, lat]) => ({ lon, lat }));
const IOI = { type: 'way', id: 1, tags: { shop: 'mall', name: 'IOI City Mall' }, geometry: geom(box(101.7149, 2.9701, 0.001)) };
// A department store tagged as a mall inside it: the smaller one is said.
const INNER = { type: 'way', id: 2, tags: { shop: 'mall', name: 'Inner Arcade' }, geometry: geom(box(101.7155, 2.9705, 0.0002)) };
const json = { elements: [IOI, INNER] };

const feature = (name, [lng, lat], props = {}) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: { name, osm_key: 'amenity', osm_value: 'restaurant', countrycode: 'MY', city: 'Putrajaya', state: 'Wilayah Persekutuan Putrajaya', ...props } });

test('the malls file: every outline in Malaysia, Singapore and Brunei, small and in whole numbers', () => {
  assert.match(QUERY, /MY\|SG\|BN/);
  assert.match(QUERY, /way\["shop"="mall"\]/);
  assert.match(QUERY, /relation\["shop"="mall"\]/);
  assert.match(QUERY, /out geom;$/, 'with a relation\'s members');
  assert.ok(AT_LEAST >= 100);
  const data = compact({ elements: [
    IOI,
    { type: 'way', id: 3, tags: { shop: 'mall' }, geometry: geom(box(101, 3, 0.001)) },                       // no name
    { type: 'way', id: 4, tags: { shop: 'mall', name: 'Kiosk' }, geometry: geom(box(101, 3, 0.00005)) },       // too small
    { type: 'way', id: 5, tags: { shop: 'mall', name: 'Bandar' }, geometry: geom(box(101, 3, 0.02)) },          // a whole town
    { type: 'way', id: 1, tags: { shop: 'mall', name: 'IOI City Mall' }, geometry: geom(box(101.7149, 2.9701, 0.001)) }, // twice
  ] }, '2026-12-03');
  assert.deepEqual(data.malls.map((m) => m.slice(0, 2)), [['w1', 'IOI City Mall']]);
  assert.equal(data.source, '© OpenStreetMap contributors, ODbL');
  const back = decodeRing(data.malls[0][2]);
  assert.equal(back.length, 4, 'the closing point left off');
  assert.deepEqual(back[0], [101.7139, 2.9691]);
  assert.deepEqual(back[2], [101.7159, 2.9711]);
  const text = serialise(data);
  assert.deepEqual(JSON.parse(text).malls, data.malls);
  assert.ok(text.includes('\n["w1","IOI City Mall",['));
});

test('a relation\'s outline from its pieces, in any order and either way round', () => {
  const [a, b, c, d] = [[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001]];
  const rel = { type: 'relation', id: 9, tags: { shop: 'mall', name: 'Pieces' }, members: [
    { type: 'way', role: 'outer', geometry: geom([c, b]) },        // backwards
    { type: 'way', role: 'outer', geometry: geom([a, b]) },
    { type: 'way', role: 'inner', geometry: geom([[0.0004, 0.0004], [0.0005, 0.0004], [0.0004, 0.0005], [0.0004, 0.0004]]) },
    { type: 'way', role: 'outer', geometry: geom([c, d, a]) },
  ] };
  const [ring, ...more] = rings(rel);
  assert.equal(more.length, 0, 'the inner way is not an outline');
  assert.deepEqual(ring[0], ring.at(-1));
  assert.equal(ring.length, 5);
  assert.ok(Math.abs(areaM2(ring) - 111320 * 110540 * 1e-6) < 50);
});

test('fewer points, the same shape', () => {
  // A square with a hundred points along each side: four corners are enough.
  const side = (x0, y0, x1, y1) => Array.from({ length: 100 }, (_, i) => [x0 + ((x1 - x0) * i) / 100, y0 + ((y1 - y0) * i) / 100]);
  const ring = [...side(0, 0, 0.002, 0), ...side(0.002, 0, 0.002, 0.002), ...side(0.002, 0.002, 0, 0.002), ...side(0, 0.002, 0, 0), [0, 0]];
  const small = simplify(ring);
  assert.equal(small.length, 5);
  assert.deepEqual(encodeRing(small), [0, 0, 200, 0, 0, 200, -200, 0]);
  assert.equal(mallName({ name: '柏威年', 'name:en': 'Pavilion Kuala Lumpur' }), 'Pavilion Kuala Lumpur', 'in letters read here');
  assert.equal(mallName({ name: 'Mid Valley Megamall' }), 'Mid Valley Megamall');
});

test('which mall a point is in: inside the outline only, the smaller where one is in another', () => {
  const index = indexMalls(compact(json, '2026-12-03'));
  assert.equal(mallAt(index, 101.7149, 2.9701), 'IOI City Mall');
  assert.equal(mallAt(index, 101.7155, 2.9705), 'Inner Arcade');
  assert.equal(mallAt(index, 101.7149, 2.9725), null, 'across the road');
  assert.equal(mallAt(index, 101.7162, 2.9701), null, 'just outside');
  assert.equal(mallAt(null, 101.7149, 2.9701), null);
  // An L-shaped mall: the corner it doesn't cover isn't in it.
  const L = indexMalls({ malls: [['w7', 'L Mall', encodeRing([[0, 0], [0.002, 0], [0.002, 0.001], [0.001, 0.001], [0.001, 0.002], [0, 0.002], [0, 0]])]] });
  assert.equal(mallAt(L, 0.0005, 0.0015), 'L Mall');
  assert.equal(mallAt(L, 0.0015, 0.0015), null);
});

test('"Oriental Kopi @ IOI City Mall", unless the name says where already', () => {
  assert.equal(withMall('Oriental Kopi', 'IOI City Mall'), 'Oriental Kopi @ IOI City Mall');
  assert.equal(withMall('The Manhattan FISH MARKET', 'Sunway Pyramid'), 'The Manhattan FISH MARKET @ Sunway Pyramid');
  assert.equal(withMall('Oriental Kopi @ Bandar Puteri华阳', 'IOI Mall Puchong'), 'Oriental Kopi @ Bandar Puteri华阳');
  assert.equal(withMall('Starbucks Sunway Pyramid', 'Sunway Pyramid'), 'Starbucks Sunway Pyramid');
  assert.equal(withMall('Starbucks Mid Valley', 'Mid Valley Megamall'), 'Starbucks Mid Valley');
  assert.equal(withMall('Starbucks Pavilion', 'Pavilion Kuala Lumpur'), 'Starbucks Pavilion');
  assert.equal(withMall('Plaza Kopitiam', 'Plaza Low Yat'), 'Plaza Kopitiam @ Plaza Low Yat', '"Plaza" alone says nothing');
  assert.equal(withMall('AEON', 'AEON Mall Tebrau City'), 'AEON @ AEON Mall Tebrau City');
  assert.equal(withMall('Sushi King', null), 'Sushi King');
  // Shops, restaurants, clinics, chargers: in a mall. The mall itself, its car park, a petrol station: not.
  assert.ok(canBeInMall(['restaurant', 'amenity']));
  assert.ok(canBeInMall(['clothes', 'shop']));
  assert.ok(canBeInMall(['cinema', 'amenity']));
  assert.ok(!canBeInMall(['mall', 'shop']));
  assert.ok(!canBeInMall(['parking', 'amenity']));
  assert.ok(!canBeInMall(['residential', 'highway']));
  assert.ok(!canBeInMall(['yes', 'building']));
  assert.ok(canBeInMall('fast_food'));
  assert.ok(!canBeInMall('fuel'));
});

test('a search result in a mall: called by it, and the mall said instead of the car park\'s road', () => {
  const malls = indexMalls(compact(json, '2026-12-03'));
  const inside = toPlace(feature('Oriental Kopi', [101.7146, 2.9699], { street: 'To Car Park', district: 'IOI City Mall' }), { malls });
  assert.equal(inside.name, 'Oriental Kopi @ IOI City Mall');
  assert.equal(inside.detail, 'Putrajaya, Wilayah Persekutuan Putrajaya');
  assert.equal(inside.mall, 'IOI City Mall');
  assert.equal(inside.town, 'Putrajaya');
  const outside = toPlace(feature('Oriental Kopi', [101.7149, 2.9730], { street: 'Jalan IOI' }), { malls });
  assert.equal(outside.name, 'Oriental Kopi');
  assert.equal(outside.detail, 'Jalan IOI, Putrajaya, Wilayah Persekutuan Putrajaya');
  assert.equal(outside.mall, undefined);
  const theMall = toPlace(feature('IOI City Mall', [101.7149, 2.9701], { osm_key: 'shop', osm_value: 'mall' }), { malls });
  assert.equal(theMall.name, 'IOI City Mall', 'the mall itself');
  assert.equal(toPlace(feature('Oriental Kopi', [101.7146, 2.9699])).name, 'Oriental Kopi', 'no outlines yet: as before');
  // Two branches in two malls are two places now, not one.
  const two = parseResults({ features: [feature('Oriental Kopi', [101.7146, 2.9699]), feature('Oriental Kopi', [101.7155, 2.9705])] }, { malls });
  assert.deepEqual(two.map((p) => p.name), ['Oriental Kopi @ IOI City Mall', 'Oriental Kopi @ Inner Arcade']);
});

test('searching: the outlines asked for once, waited for only a moment, and kept', async () => {
  let asked = 0;
  const file = JSON.stringify(compact(json, '2026-12-03'));
  const fetchImpl = async (url) => {
    if (String(url).includes('data/malls.json')) { asked++; return new Response(file); }
    return new Response('{}', { status: 404 });
  };
  assert.equal(mallsNow(), null);
  await loadMalls({ fetchImpl });
  await loadMalls({ fetchImpl });
  assert.equal(asked, 1);
  assert.equal(mallAt(mallsNow(), 101.7149, 2.9701), 'IOI City Mall');
  forgetMalls();
  // Never there: the search goes on without it after a moment.
  const t0 = Date.now();
  assert.equal(await mallsWithin(80, () => new Promise(() => {})), null);
  assert.ok(Date.now() - t0 < 1000);
  // A failed load is asked again next time.
  await assert.rejects(loadMalls({ fetchImpl: async () => new Response('', { status: 500 }) }));
  await loadMalls({ fetchImpl });
  assert.ok(mallsNow());
  const photon = { features: [feature('Oriental Kopi', [101.7146, 2.9699], { street: 'To Car Park' })] };
  const found = await searchPlaces('oriental kopi', { fetchImpl: async () => new Response(JSON.stringify(photon)) });
  assert.equal(found[0].name, 'Oriental Kopi @ IOI City Mall');
});
