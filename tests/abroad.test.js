import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIGHT_KINDS, outsideStretches, parseSightsFound, samplePoints, sightsAbroad, tourAbroad } from '../js/abroad.js';
import { keptCover } from '../js/kept-area.js';
import { forgetStates } from '../js/states.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

// Kuala Lumpur to Hat Yai, over the border at Bukit Kayu Hitam.
const north = () => parseResponse({ trip: buildTrip([101.69, 3.14], [
  { to: [100.40, 6.50], type: 1, street: 'E1', kph: 100 },
  { to: [100.47, 7.01], type: 1, street: '4', kph: 90 },
]) })[0];

const statesFile = readFileSync(new URL('../data/states.json', import.meta.url), 'utf8');
const withStates = async (url) => (String(url).endsWith('states.json') ? new Response(statesFile) : new Response('', { status: 404 }));

test('what the kept copies cover: Malaysia by its states, Singapore and Brunei; not Thailand or Indonesia', async () => {
  forgetStates();
  const covered = await keptCover({ fetchImpl: withStates });
  assert.equal(covered(101.69, 3.14), true, 'Kuala Lumpur');
  assert.equal(covered(103.85, 1.29), true, 'Singapore');
  assert.equal(covered(114.94, 4.89), true, 'Bandar Seri Begawan');
  assert.equal(covered(116.07, 5.98), true, 'Kota Kinabalu');
  assert.equal(covered(100.345, 5.355), true, 'on the Penang Bridge, off the shore');
  assert.equal(covered.inside(101.69, 3.14), true);
  assert.equal(covered.inside(100.47, 7.01), false);
  assert.equal(covered(100.47, 7.01), false, 'Hat Yai');
  assert.equal(covered(101.82, 6.43), false, 'Narathiwat, just over the border');
  assert.equal(covered(106.85, -6.2), false, 'Jakarta');
  forgetStates();
  // Without the states: roughly, by boxes.
  const rough = await keptCover({ fetchImpl: async () => new Response('', { status: 500 }) });
  assert.equal(rough(101.69, 3.14), true);
  assert.equal(rough(100.47, 7.01), false);
  forgetStates();
});

test('only the stretches that leave Malaysia are asked about elsewhere', async () => {
  forgetStates();
  const covered = await keptCover({ fetchImpl: withStates });
  const route = north();
  const away = outsideStretches(route, covered, 30000);
  assert.ok(away.length >= 1 && away.length <= 2, String(away.length));
  // The last stretch, into Thailand.
  assert.ok(away.every((st) => st.box[2] > 6.3), JSON.stringify(away.map((st) => st.box)));
  forgetStates();
});

test('worth a stop abroad: the search server by kind, a stretch at a time, the best known first', async () => {
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(new URL(url));
    return new Response(JSON.stringify({ features: [
      { geometry: { coordinates: [100.6, 7.1] }, properties: { osm_type: 'W', osm_id: 1, osm_key: 'amenity', osm_value: 'place_of_worship', name: 'Wat Hat Yai Nai' } },
      { geometry: { coordinates: [100.5, 7.0] }, properties: { osm_type: 'N', osm_id: 2, osm_key: 'waterway', osm_value: 'waterfall', name: 'Ton Nga Chang' } },
      { geometry: { coordinates: [100.5, 7.0] }, properties: { osm_type: 'N', osm_id: 3, osm_key: 'shop', osm_value: 'mall', name: 'Central Festival' } },
      { geometry: { coordinates: [100.5, 7.0] }, properties: { osm_type: 'N', osm_id: 4, osm_key: 'tourism', osm_value: 'museum' } },
    ] }));
  };
  const stretches = [{ box: [6.5, 100.2, 7.3, 100.8] }, { box: [6.8, 100.3, 7.5, 100.9] }];
  const { found, asked: n, failed } = await sightsAbroad(stretches, { fetchImpl });
  assert.equal(n, 2);
  assert.equal(failed, 0);
  assert.deepEqual(found.map((p) => [p.id, p.name, p.kind, p.known]), [['way/1', 'Wat Hat Yai Nai', 'worship', true], ['node/2', 'Ton Nga Chang', 'waterfall', true]], 'each once; no shops, nothing nameless');
  assert.equal(asked[0].searchParams.get('include'), SIGHT_KINDS.join(','));
  assert.equal(asked[0].searchParams.get('bbox'), '100.2,6.5,100.8,7.3');
  assert.equal(asked[0].searchParams.get('q'), null);
  // Down: counted, not thrown.
  const down = await sightsAbroad(stretches.slice(0, 1), { fetchImpl: async () => new Response('', { status: 503 }) });
  assert.deepEqual([down.found, down.failed], [[], 1]);
  // Named only in Thai: not counted as well known here.
  assert.equal(parseSightsFound({ features: [{ geometry: { coordinates: [100, 7] }, properties: { osm_type: 'N', osm_id: 1, osm_key: 'amenity', osm_value: 'place_of_worship', name: 'วัดยางทอง' } }] })[0].known, false);
  // Beyond the first dozen of a stretch: not counted as well known.
  const many = parseSightsFound({ features: Array.from({ length: 15 }, (_, i) => ({ geometry: { coordinates: [100, 7] }, properties: { osm_type: 'N', osm_id: i, osm_key: 'tourism', osm_value: 'attraction', name: `P${i}` } })) });
  assert.deepEqual([many[11].known, many[12].known], [true, false]);
});

test('the tour guide abroad: Wikipedia\'s places near the road, in the language spoken', async () => {
  const pts = samplePoints([{ line: [[100.0, 7.0], [100.0, 7.5]] }]);
  assert.equal(pts.length, 4, '55 km of road: at 0, 15, 30 and 45 km');
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(new URL(url));
    return new Response(JSON.stringify({ query: { geosearch: [{ pageid: 9, title: 'Hat Yai', lat: 7.0, lon: 100.47 }, { pageid: 10, title: 'Songkhla Lake', lat: 7.2, lon: 100.4 }] } }));
  };
  const found = await tourAbroad(pts.slice(0, 2), 'en', { fetchImpl });
  assert.deepEqual(found, [
    { id: 'wp/en/9', name: 'Hat Yai', kind: 'sight', lng: 100.47, lat: 7.0, wikis: { en: 'Hat Yai' } },
    { id: 'wp/en/10', name: 'Songkhla Lake', kind: 'sight', lng: 100.4, lat: 7.2, wikis: { en: 'Songkhla Lake' } },
  ]);
  assert.equal(asked[0].host, 'en.wikipedia.org');
  assert.equal(asked[0].searchParams.get('list'), 'geosearch');
  assert.equal(asked[0].searchParams.get('gsradius'), '10000');
  assert.equal(asked[0].searchParams.get('origin'), '*');
  assert.ok(samplePoints([{ line: [[100, 0], [100, 20]] }]).length <= 40, 'no more than forty asks');
});
