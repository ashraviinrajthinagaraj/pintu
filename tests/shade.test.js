import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shadeQuery, parseShade, shadeOf, shadiest, worthSwitching, sunHigh } from '../js/shade.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip, P } from './helpers/fixtures.js';

const walk = (to) => prepareTrip(buildTrip(P.a, [{ to, type: 1, street: 'Jalan', kph: 5 }]));

test('asked for once, for every way shown', () => {
  const q = shadeQuery([walk(P.b), walk([101.7, 3.16])]);
  assert.equal((q.match(/tree_row/g) || []).length, 2);
  assert.match(q, /covered"~"\^\(yes\|arcade\|colonnade\)\$/);
});

test('in shade under a covered walkway, a row of trees, or a tree beside the path', () => {
  const route = walk(P.b);
  const data = parseShade({ elements: [
    { type: 'way', id: 1, tags: { highway: 'footway', covered: 'yes' }, geometry: [{ lat: 3.15, lon: 101.7 }, { lat: 3.15, lon: 101.703 }] },
    { type: 'way', id: 2, tags: { natural: 'tree_row' }, geometry: [{ lat: 3.15005, lon: 101.705 }, { lat: 3.15005, lon: 101.706 }] },
    ...[101.708, 101.7081, 101.7082].map((lon, i) => ({ type: 'node', id: 10 + i, lat: 3.15003, lon })),
  ] });
  assert.equal(data.covers.length, 2);
  assert.equal(data.trees.length, 3);
  const { metres, share } = shadeOf(route, data);
  assert.ok(metres > 440 && metres < 560, String(metres));
  assert.ok(share > 0.35 && share < 0.5, String(share));
  assert.deepEqual(shadeOf(route, { covers: [], trees: [] }), { metres: 0, share: 0 });
});

test('the shadier way, when it\'s worth the walk', () => {
  const routes = [{ length: 1000 }, { length: 1200 }, { length: 2000 }];
  const shades = [{ metres: 200 }, { metres: 600 }, { metres: 1500 }];
  assert.equal(shadiest(routes, shades), 2);
  assert.equal(worthSwitching(routes, shades, 0), -1, 'twice as long');
  assert.equal(worthSwitching(routes.slice(0, 2), shades.slice(0, 2), 0), 1);
  assert.equal(worthSwitching(routes.slice(0, 2), [{ metres: 200 }, { metres: 260 }], 0), -1, 'not enough more');
});

test('only with the sun high', () => {
  assert.equal(sunHigh(Date.parse('2026-11-26T12:30:00+08:00'), 3.15, 101.7), true);
  assert.equal(sunHigh(Date.parse('2026-11-26T08:00:00+08:00'), 3.15, 101.7), false);
});
