import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { farSide, findSides, forgetSides, leftCountryAt, loadSides, routeSides, sideAhead, sideAt, sideChanges } from '../js/sides.js';
import { forgetStates } from '../js/states.js';
import { prepareTrip } from '../js/routing.js';
import { hardMoments, tipFor } from '../js/calm.js';
import { pickShelter } from '../js/shelter.js';
import { restsOnRoute } from '../js/along.js';
import { LEFT, clip, outlinesFrom, simplify, tilesFrom, tileKey as scriptKey } from '../scripts/sides-data.mjs';
import { tileKey } from '../js/sides.js';
import { buildTrip } from './helpers/fixtures.js';

// Thailand and Laos, roughly (the Mekong at Nong Khai is the border, at about
// 17.88°N), in the 10° square they share, as scripts/sides-data.mjs writes it.
const box = (w, s, e, n) => [w, s, e, s, e, n, w, n, w, s];
const SQUARE = { outlines: [{ cc: 'TH', side: 'left', rings: [box(100, 10, 105.6, 17.85)] }, { cc: 'LA', side: 'right', rings: [box(100, 17.85, 107, 20)] }] };
const states = readFileSync(new URL('../data/states.json', import.meta.url), 'utf8');
const asked = [];
const serve = async (url) => {
  const u = String(url);
  asked.push(u);
  if (u.endsWith('sides/index.json')) return new Response(JSON.stringify({ tiles: ['28_10', '29_10'] }));
  if (u.endsWith('sides/28_10.json')) return new Response(JSON.stringify(SQUARE));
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
  asked.length = 0;
  const spans = await findSides(route, { fetchImpl: serve });
  assert.deepEqual(spans.map((x) => x.side), ['left', 'right']);
  const at = spans[1].from;
  assert.ok(at > 45000 && at < 58000, `the switch at ${at} m, near the bridge`);
  assert.deepEqual(asked.filter((u) => u.includes('sides/')), ['./data/sides/index.json', './data/sides/28_10.json'], 'only the square the route goes through');
  assert.equal(tileKey(102.7, 17.9), '28_10');
  assert.equal(scriptKey(102.7, 17.9), '28_10', 'the same squares as the data');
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
  const route = prepareTrip(buildTrip([101.69, 3.14], [{ to: [101.45, 3.05], type: 1, street: 'E5', kph: 90 }]));
  asked.length = 0;
  const spans = await findSides(route, { fetchImpl: serve });
  assert.deepEqual(spans, [{ from: 0, to: route.length, side: 'left' }]);
  assert.ok(!asked.some((u) => u.includes('sides/')));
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
  assert.deepEqual(routeSides(route, () => shapes, null).map((x) => x.side), ['left']);
  // Somewhere with no land keeping left: the right.
  assert.deepEqual(routeSides(route, () => null, null).map((x) => x.side), ['right']);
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

test('the outlines are built from Natural Earth: squares with land keeping left, every country cut to each', () => {
  assert.ok(LEFT.includes('MY') && LEFT.includes('TH') && !LEFT.includes('LA') && !LEFT.includes('KH') && !LEFT.includes('MM'));
  const square = [[100, 10], [100.5, 10.0001], [101, 10], [101, 11], [100, 11], [100, 10]];
  assert.equal(simplify(square).length, 5, 'the point on a straight edge goes');
  // Cut to a box: what's inside, closed.
  const cut = clip([[95, 15], [105, 15], [105, 25], [95, 25], [95, 15]], [100, 10, 110, 20]);
  assert.deepEqual(cut.slice(0, -1).map(([x, y]) => `${x},${y}`).sort(), ['100,15', '100,20', '105,15', '105,20']);
  assert.deepEqual(cut[0], cut.at(-1));
  assert.equal(clip([[0, 0], [1, 0], [1, 1], [0, 0]], [100, 10, 110, 20]), null);
  const all = outlinesFrom({ features: [
    { properties: { ISO_A2_EH: 'TH' }, geometry: { type: 'Polygon', coordinates: [[[98, 6], [105, 6], [105, 17.9], [98, 17.9], [98, 6]]] } },
    { properties: { ISO_A2_EH: 'LA' }, geometry: { type: 'Polygon', coordinates: [[[100, 17.9], [107, 17.9], [107, 22], [100, 22], [100, 17.9]]] } },
    { properties: { ISO_A2_EH: 'BR' }, geometry: { type: 'Polygon', coordinates: [[[-60, -20], [-50, -20], [-50, -10], [-60, -10], [-60, -20]]] } },
    { properties: { ISO_A2: '-99', ISO_A2_EH: 'GB' }, geometry: { type: 'MultiPolygon', coordinates: [[[[0.001, 51], [0.002, 51], [0.002, 51.001], [0.001, 51]]]] } },
  ] });
  assert.deepEqual(all.map((o) => [o.cc, o.side]), [['TH', 'left'], ['LA', 'right'], ['BR', 'right']], 'a speck of an island left out');
  const tiles = tilesFrom(all);
  // Thailand spans two squares; Laos is in the northern one with it; Brazil has no land keeping left near it.
  assert.deepEqual([...tiles.keys()].sort(), ['27_10', '27_9', '28_10', '28_9']);
  const north = tiles.get(tileKey(102, 17.95));
  assert.deepEqual(north.map((x) => [x.cc, x.side]), [['LA', 'right'], ['TH', 'left']]);
  assert.ok(![...tiles.values()].flat().some((x) => x.cc === 'BR'));
});

test('without the outlines, it stays as before', async () => {
  forgetSides();
  forgetStates();
  const route = toLaos();
  assert.equal(await findSides(route, { fetchImpl: async (u) => (String(u).includes('sides/') ? new Response('', { status: 404 }) : serve(u)) }), null);
  assert.equal(sideAt(route, route.length - 10), 'left');
  await assert.rejects(loadSides({ fetchImpl: async () => new Response('{"tiles":[]}') }));
  forgetSides();
  forgetStates();
});
