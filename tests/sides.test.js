import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { farSide, findSides, forgetSides, leftCountryAt, loadSides, routeSides, sideAhead, sideAt, sideChanges } from '../js/sides.js';
import { forgetStates } from '../js/states.js';
import { prepareTrip } from '../js/routing.js';
import { hardMoments, tipFor } from '../js/calm.js';
import { pickShelter } from '../js/shelter.js';
import { restsOnRoute } from '../js/along.js';
import { LEFT, shapesFrom, simplify } from '../scripts/sides-data.mjs';
import { buildTrip } from './helpers/fixtures.js';

// Thailand, roughly (the Mekong at Nong Khai is the border with Laos, at about 17.88°N).
const box = (w, s, e, n) => [w, s, e, s, e, n, w, n, w, s];
const SIDES = { shapes: [{ cc: 'TH', rings: [box(97.5, 5.6, 105.6, 17.85)] }] };
const states = readFileSync(new URL('../data/states.json', import.meta.url), 'utf8');
const serve = async (url) => {
  const u = String(url);
  if (u.endsWith('sides.json')) return new Response(JSON.stringify(SIDES));
  if (u.endsWith('states.json')) return new Response(states);
  return new Response('', { status: 404 });
};

// Udon Thani to Vientiane, over the Friendship Bridge.
const toLaos = () => prepareTrip(buildTrip([102.79, 17.41], [
  { to: [102.72, 17.87], type: 1, street: '2', kph: 90 },
  { to: [102.62, 17.97], type: 10, street: 'Thanon Tha Deua', kph: 60 },
]));

test('where a route goes over to driving on the right, and back', async () => {
  forgetSides();
  forgetStates();
  const route = toLaos();
  const spans = await findSides(route, { fetchImpl: serve });
  assert.deepEqual(spans.map((x) => x.side), ['left', 'right']);
  const at = spans[1].from;
  assert.ok(at > 48000 && at < 62000, `the switch at ${at} m, near the bridge`);
  assert.equal(sideAt(route, 1000), 'left');
  assert.equal(sideAt(route, route.length - 100), 'right');
  assert.equal(farSide(route, route.length - 100), 'left');
  assert.deepEqual(sideChanges(route), [{ s: at, side: 'right' }]);
  // Said 20 km before, and at it.
  assert.equal(sideAhead(route, at - 30000), null);
  assert.equal(sideAhead(route, at - 15000).kind, 'before');
  assert.equal(sideAhead(route, at - 100).kind, 'now');
  assert.equal(sideAhead(route, at + 5000), null);
  forgetSides();
  forgetStates();
});

test('a drive in Malaysia needs no outlines: left all the way, at once', async () => {
  forgetSides();
  forgetStates();
  const asked = [];
  const route = prepareTrip(buildTrip([101.69, 3.14], [{ to: [101.45, 3.05], type: 1, street: 'E5', kph: 90 }]));
  const spans = await findSides(route, { fetchImpl: async (u) => { asked.push(String(u)); return serve(u); } });
  assert.deepEqual(spans, [{ from: 0, to: route.length, side: 'left' }]);
  assert.ok(!asked.some((u) => u.endsWith('sides.json')));
  // Without any idea of sides: the left, as before.
  assert.equal(sideAt({}, 100), 'left');
  forgetStates();
});

test('a town on the border is on its own side: Vientiane, across the Mekong from Thailand', () => {
  const ring = (w, s, e, n) => ({ r: box(w, s, e, n), box: [w, s, e, n] });
  const shapes = [{ cc: 'TH', side: 'left', rings: [ring(100, 15, 103, 17.9)] }, { cc: 'LA', side: 'right', rings: [ring(100, 17.9, 103, 20)] }];
  assert.equal(leftCountryAt(shapes, 102.6, 17.92), null, 'a kilometre or two over the river: Laos');
  assert.equal(leftCountryAt(shapes, 102.6, 17.88), 'TH');
  assert.equal(leftCountryAt(shapes, 103.02, 16), 'TH', 'just off the outline, by the coast: the side of the nearby country');
  assert.equal(leftCountryAt(shapes, 104, 16), null);
});

test('a rough outline\'s wobble isn\'t a border', () => {
  const route = prepareTrip(buildTrip([100.0, 10.0], [{ to: [100.0, 11.0], type: 1, street: 'x', kph: 90 }]));
  // A 2 km sliver outside the outline halfway.
  const shapes = [{ cc: 'TH', side: 'left', rings: [{ r: box(99, 9, 101, 10.495), box: [99, 9, 101, 10.495] }, { r: box(99, 10.515, 101, 12), box: [99, 10.515, 101, 12] }] }];
  assert.deepEqual(routeSides(route, shapes, null).map((x) => x.side), ['left']);
  assert.equal(leftCountryAt(shapes, 100, 10.5), 'TH', 'within about 3 km counts');
  assert.equal(leftCountryAt(shapes, 102, 10.5), null);
});

test('where traffic keeps right: the left turns cross it, and a new driver\'s reminders turn round', async () => {
  forgetSides();
  forgetStates();
  const route = toLaos();
  await findSides(route, { fetchImpl: serve });
  const late = route.length - 2000;
  const turnLeft = { type: 15, beginDist: late };
  const turnRight = { type: 10, beginDist: late };
  assert.equal(tipFor('far', turnLeft, 'right'), 'laneLeft');
  assert.equal(tipFor('now', turnLeft, 'right'), 'oncoming');
  assert.equal(tipFor('far', turnRight, 'right'), null);
  assert.equal(tipFor('far', { type: 26 }, 'right'), 'giveWayLeft');
  assert.equal(tipFor('far', { type: 26 }), 'giveWay');
  assert.equal(tipFor('far', turnRight), 'laneRight', 'in Malaysia as before');
  const counted = hardMoments({ ...route, maneuvers: [{ type: 10, beginDist: 1000 }, turnLeft, turnRight] });
  assert.deepEqual([counted.right, counted.left], [1, 1], 'a right turn in Thailand, a left in Laos');
  // R&Rs and shelter: on your side of the road, whichever that is.
  const a = route.coords[Math.floor(route.coords.length * 0.9)];
  const rest = (side) => ({ id: side, kind: 'rnr', name: side, lng: a[0] + (side === 'east' ? 0.002 : -0.002), lat: a[1] });
  const kept = restsOnRoute(route, [rest('east'), rest('west')]).map((r) => r.id);
  assert.equal(kept.length, 1);
  assert.equal(pickShelter([{ along: 50000, off: 100, side: 'left' }, { along: 50000, off: 100, side: 'right' }], { s: 0, rainS: 60000, farSide: () => 'left' }).side, 'right');
  assert.equal(pickShelter([{ along: 50000, off: 100, side: 'right' }], { s: 0, rainS: 60000 }), null, 'in Malaysia, not across the road');
  forgetSides();
  forgetStates();
});

test('the outlines are built from Natural Earth, keeping only the countries that keep left', () => {
  assert.ok(LEFT.includes('MY') && LEFT.includes('TH') && !LEFT.includes('LA') && !LEFT.includes('KH') && !LEFT.includes('MM'));
  const square = [[100, 10], [100.5, 10.0001], [101, 10], [101, 11], [100, 11], [100, 10]];
  assert.equal(simplify(square).length, 5, 'the point on a straight edge goes');
  const shapes = shapesFrom({ features: [
    { properties: { ISO_A2_EH: 'TH' }, geometry: { type: 'Polygon', coordinates: [square] } },
    { properties: { ISO_A2_EH: 'LA' }, geometry: { type: 'Polygon', coordinates: [square] } },
    { properties: { ISO_A2: '-99', ISO_A2_EH: 'GB' }, geometry: { type: 'MultiPolygon', coordinates: [[square], [[[0, 0], [0.001, 0], [0.001, 0.001], [0, 0]]]] } },
  ] });
  assert.deepEqual(shapes.map((x) => [x.cc, x.side, x.rings.length]), [['GB', 'left', 1], ['LA', 'right', 1], ['TH', 'left', 1]], 'Laos, next to Thailand, keeping right; a speck of an island left out');
  assert.deepEqual(shapes[2].rings[0].slice(0, 4), [100, 10, 101, 10]);
  // A country keeping right far from any keeping left: not needed.
  const far = shapesFrom({ features: [{ properties: { ISO_A2_EH: 'TH' }, geometry: { type: 'Polygon', coordinates: [square] } }, { properties: { ISO_A2_EH: 'BR' }, geometry: { type: 'Polygon', coordinates: [square.map(([x, y]) => [x - 150, y - 20])] } }] });
  assert.deepEqual(far.map((x) => x.cc), ['TH']);
});

test('without the outlines, it stays as before', async () => {
  forgetSides();
  forgetStates();
  const route = toLaos();
  assert.equal(await findSides(route, { fetchImpl: async (u) => (String(u).endsWith('sides.json') ? new Response('', { status: 404 }) : serve(u)) }), null);
  assert.equal(sideAt(route, route.length - 10), 'left');
  await assert.rejects(loadSides({ fetchImpl: async () => new Response('{"shapes":[]}') }));
  forgetSides();
  forgetStates();
});
