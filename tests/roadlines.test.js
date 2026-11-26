import { test } from 'node:test';
import assert from 'node:assert/strict';
import { againstTraffic, WrongWayWatch, tunnelsOn, roadsAround, forgetRoadTiles } from '../js/roadlines.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';
import { encodeTile } from './helpers/mvt.js';
import { lngLatToTile } from '../js/tiles.js';

// A dual carriageway running east–west: eastbound on the south side, westbound 20 m north.
const east = { cls: 'trunk', oneway: 1, lines: [[[101.70, 3.1500], [101.71, 3.1500]]] };
const west = { cls: 'trunk', oneway: 1, lines: [[[101.71, 3.1502], [101.70, 3.1502]]] };
const ramp = { cls: 'motorway', oneway: 1, ramp: true, lines: [[[101.72, 3.16], [101.72, 3.17]]] };
const lane = { cls: 'minor', oneway: 1, lines: [[[101.73, 3.16], [101.74, 3.16]]] };

test('going the wrong way down a one-way main road or ramp', () => {
  // Heading west on the eastbound side, with nothing going west within 25 m.
  assert.equal(againstTraffic([east], [101.705, 3.1500], 270), east);
  assert.equal(againstTraffic([ramp], [101.72, 3.165], 180), ramp, 'down an on-ramp');
});

test('not when the right side is just there, nor the right way, nor on a small lane', () => {
  // GPS a little south of the westbound side: the eastbound line is nearer, but west is right there.
  assert.equal(againstTraffic([east, west], [101.705, 3.15008], 270), null);
  assert.equal(againstTraffic([east], [101.705, 3.1500], 90), null);
  assert.equal(againstTraffic([east], [101.705, 3.1500], 0), null, 'crossing it');
  assert.equal(againstTraffic([lane], [101.735, 3.16], 270), null, 'a kampung one-way: GPS too rough to be sure');
  assert.equal(againstTraffic([east], [101.705, 3.1505], 270), null, '55 m off');
});

test('sure only after three readings over 40 m, said once, and again only after putting it right', () => {
  const w = new WrongWayWatch();
  const at = (lng) => ({ against: east, lng, lat: 3.15 });
  assert.equal(w.push(at(101.7050)), false);
  assert.equal(w.push(at(101.7048)), false);
  assert.equal(w.push(at(101.7047)), false, '33 m: not yet');
  assert.equal(w.push(at(101.7045)), true);
  assert.equal(w.push(at(101.7043)), false, 'said once');
  assert.equal(w.push({ against: null, lng: 101.7041, lat: 3.15 }), false);
  w.push(at(101.704)); w.push(at(101.7038));
  assert.equal(w.push(at(101.7035)), true, 'again after a break');
});

test('tunnels on the way, from the roads along it', () => {
  const route = parseResponse({ trip: buildTrip([101.70, 3.15], [{ to: [101.72, 3.15], type: 1, street: 'Lebuhraya', kph: 80 }]) })[0];
  const tunnel = { cls: 'motorway', oneway: 1, tunnel: true, name: 'Terowong Menora', lines: [[[101.705, 3.15], [101.708, 3.15]]] };
  const beside = { cls: 'motorway', oneway: 1, tunnel: true, lines: [[[101.708, 3.1505], [101.705, 3.1505]]] };
  const out = tunnelsOn(route, [tunnel, beside], 0, route.length);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'Terowong Menora');
  assert.ok(Math.abs(out[0].from - 555) < 30, String(out[0].from));
  assert.ok(Math.abs(out[0].to - 888) < 30, String(out[0].to));
  assert.deepEqual(tunnelsOn(route, [beside], 0, route.length), [], 'the other way, beside the route');
});

test('the roads come from the map\'s tiles, the one you\'re on and the next one when near its edge', async () => {
  forgetRoadTiles();
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    const [, z, x, y] = /(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(url).map(Number);
    const tile = { x, y, z };
    return new Response(encodeTile(tile, { transportation: [{ line: [[101.7, 3.15], [101.701, 3.15]], props: { class: 'trunk', oneway: 1 } }] }));
  };
  const [tx, ty] = lngLatToTile(101.7, 3.15);
  const roads = await roadsAround(101.7, 3.15, { tileUrl: 'https://tiles.test/{z}/{x}/{y}.pbf', fetchImpl });
  assert.ok(roads.length >= 1);
  assert.equal(roads[0].cls, 'trunk');
  const again = asked.length;
  await roadsAround(101.7, 3.15, { tileUrl: 'https://tiles.test/{z}/{x}/{y}.pbf', fetchImpl });
  assert.equal(asked.length, again, 'kept');
  assert.ok(asked.some((u) => u.endsWith(`/14/${Math.floor(tx)}/${Math.floor(ty)}.pbf`)));
  assert.deepEqual(await roadsAround(101.7, 3.15, {}), [], 'no map, no roads');
});
