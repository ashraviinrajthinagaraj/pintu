import test from 'node:test';
import assert from 'node:assert/strict';
import { Land, build, carsOf, clip, crossingsFrom, inRing, landIds, landPolygons, minutesOf, parseCsv, simplify } from '../scripts/sea-data.mjs';

const square = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const fc = (...rings) => ({ type: 'FeatureCollection', features: rings.map((r) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [r] } })) });
// Two islands with the sea between, a third joined to the first by a bridge.
const WORLD = [fc(square(0, 0, 1, 1), square(2, 0, 3, 1)), fc(square(0, 1.2, 0.5, 1.6))];
const way = (id, coords, tags = { route: 'ferry' }, nodes) => ({ id, tags, nodes: nodes || coords.map((_, i) => id * 100 + i), geometry: coords.map(([lon, lat]) => ({ lon, lat })) });

test('the coast kept to within a few hundred metres, the shape kept', () => {
  const wiggly = Array.from({ length: 101 }, (_, i) => [i / 100, (i % 2) * 0.001]);
  assert.equal(simplify(wiggly, 0.004).length, 2);
  assert.deepEqual(simplify([[0, 0], [1, 1], [2, 0]], 0.004), [[0, 0], [1, 1], [2, 0]]);
});

test('land cut to a square, and told from the sea', () => {
  const piece = clip(square(0, 0, 4, 4).slice(0, 4), [2, 2, 10, 10]);
  assert.ok(inRing([3, 3], piece));
  assert.ok(!inRing([1, 1], piece));
  assert.deepEqual(clip(square(0, 0, 1, 1).slice(0, 4), [5, 5, 6, 6]), []);
});

test('which land a point is on, or the nearest coast within 2 km', () => {
  const land = new Land(landPolygons(WORLD));
  assert.equal(land.at([0.5, 0.5]), 0);
  assert.equal(land.at([2.5, 0.5]), 1);
  assert.equal(land.at([1.5, 0.5]), -1, 'at sea');
  assert.equal(land.at([1.01, 0.5]), 0, 'a pier just off the coast');
  assert.equal(land.at([0.25, 1.4]), 2);
});

test('a bridge makes two pieces of land one', () => {
  const land = new Land(landPolygons(WORLD));
  const { ids, joined } = landIds(land, [[[0.25, 0.99], [0.25, 1.21]]]);
  assert.equal(joined, 1);
  assert.equal(ids[0], ids[2]);
  assert.notEqual(ids[0], ids[1]);
});

test('a ferry drawn in two halves meeting at sea is one crossing', () => {
  const land = new Land(landPolygons(WORLD));
  const at = (pt) => land.at(pt);
  const ways = [
    way(1, [[1.0, 0.5], [1.5, 0.5]], { route: 'ferry', name: 'East Ferry', duration: '0:40', motor_vehicle: 'yes' }, [10, 99]),
    way(2, [[1.5, 0.5], [2.0, 0.5]], { route: 'ferry', duration: '00:35', motorcar: 'yes' }, [99, 20]),
    way(3, [[0.2, 0.2], [0.8, 0.8]], { route: 'ferry', name: 'Across the bay' }),
    way(4, [[1.0, 0.2], [2.0, 0.2]], { route: 'ferry', name: 'Old ferry', disused: 'yes' }),
  ];
  const out = crossingsFrom(ways, at);
  assert.equal(out.length, 1, 'the bay ferry stays on one island; the old one is gone');
  const [c] = out;
  assert.equal(c.name, 'East Ferry');
  assert.equal(c.mins, 75);
  assert.equal(c.car, 1);
  assert.deepEqual([c.la, c.lb].sort(), [0, 1]);
  assert.ok(Math.abs(c.km - 111) < 2);
});

test('ways as Overpass gives them, their shape and not their nodes, still meet at sea', () => {
  const land = new Land(landPolygons(WORLD));
  const bare = (id, coords, tags) => ({ id, tags, geometry: coords.map(([lon, lat]) => ({ lon, lat })) });
  const out = crossingsFrom([
    bare(1, [[1.0, 0.5], [1.5, 0.5]], { route: 'ferry', name: 'East Ferry' }),
    bare(2, [[1.5, 0.5], [2.0, 0.5]], { route: 'ferry' }),
  ], (pt) => land.at(pt));
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'East Ferry');
  assert.deepEqual([out[0].la, out[0].lb].sort(), [0, 1]);
  assert.ok(Math.abs(out[0].km - 111) < 2);
});

test('a ferry to an island too small for the map still lands', () => {
  const land = new Land(landPolygons(WORLD));
  let n = 100;
  const out = crossingsFrom([way(5, [[3.0, 0.5], [5, 5]])], (pt) => land.at(pt), () => n++);
  assert.equal(out.length, 1);
  assert.equal(out[0].lb, 100);
});

test('what the tags say', () => {
  assert.equal(minutesOf('1:30'), 90);
  assert.equal(minutesOf('01:05:00'), 65);
  assert.equal(minutesOf('PT2H15M'), 135);
  assert.equal(minutesOf('45'), 45);
  assert.equal(minutesOf('about an hour'), null);
  assert.equal(carsOf({ motorcar: 'yes' }), 1);
  assert.equal(carsOf({ motor_vehicle: 'no' }), 0);
  assert.equal(carsOf({ foot: 'yes' }), null);
});

test('airports from the list, quotes and all', () => {
  const rows = parseCsv('"id","type","name","latitude_deg","longitude_deg","iso_country","scheduled_service","iata_code"\n1,"large_airport","Big ""One"" International",0.5,0.5,"AA","yes","BIG"\n2,"small_airport","Strip",0.6,0.6,"AA","no",""\n3,"medium_airport","Island Field",0.5,2.5,"BB","yes","ISL"\n');
  assert.equal(rows.length, 3);
  assert.equal(rows[0].name, 'Big "One" International');
});

test('the whole build: land squares, ferries checked and not, airports, and the ones that don\'t sail left out', () => {
  const data = build({
    landCollections: WORLD,
    links: [[[0.25, 0.99], [0.25, 1.21]]],
    ferryWays: [
      way(1, [[1.0, 0.5], [1.5, 0.5]], { route: 'ferry', name: 'East Ferry' }, [10, 99]),
      way(2, [[1.5, 0.5], [2.0, 0.5]], { route: 'ferry' }, [99, 20]),
      way(6, [[1.0, 0.9], [2.0, 0.9]], { route: 'ferry', name: 'Stopped' }),
      way(7, [[0.5, 1.6], [2.5, 1.0]], { route: 'ferry', name: 'Never sailed' }),
    ],
    terminals: [{ pt: [1.0, 0.501], name: 'West Pier' }],
    airportRows: parseCsv('"type","name","latitude_deg","longitude_deg","iso_country","scheduled_service","iata_code"\n"large_airport","West Airport",0.5,0.5,"AA","yes","WST"\n"medium_airport","East Airport",0.5,2.5,"BB","yes","EST"\n'),
    checked: {
      areas: { west: [[-1, -1], [1.2, -1], [1.2, 1.15], [-1, 1.15]], north: [[0, 1.1], [0.6, 1.1], [0.6, 1.7], [0, 1.7]], east: [[1.8, -1], [4, -1], [4, 2], [1.8, 2]] },
      none: [{ between: ['north', 'east'], why: 'seaGap' }],
      ferries: [{ id: 'fast', a: { name: 'West Port', short: 'West', lng: 1.0, lat: 0.3, country: 'AA' }, b: { name: 'East Port', short: 'East', lng: 2.0, lat: 0.3, country: 'BB' }, cars: false, mins: 50, often: 'daily', by: 'Fast boat' }],
      blocked: [{ a: [1.0, 0.9], b: [2.0, 0.9], within: 3 }],
    },
    updated: '2026-11-25',
  });
  assert.equal(data.counts.polygons, 3);
  assert.equal(data.counts.joined, 1);
  const { t, f } = data.ferries;
  assert.equal(f.length, 2, 'the checked one and East Ferry; "Stopped" is blocked, and none sails north to east');
  assert.equal(data.counts.dropped, 2);
  assert.deepEqual(f[0].slice(2, 5), [50, 0, 'Fast boat']);
  assert.equal(f[0][6].checked, 1);
  assert.equal(f[1][4], 'East Ferry');
  assert.equal(f[1][6].checked, undefined);
  assert.equal(t[f[1][0]][3], 'West Pier', 'named from the terminal nearby');
  assert.notEqual(t[f[1][0]][2], t[f[1][1]][2]);
  assert.deepEqual(Object.keys(data.ferries.areas), ['west', 'north', 'east']);
  assert.deepEqual(data.airports.a.map((a) => [a[0], a[4]]), [['EST', 1], ['WST', 0]]);
  // Each square of land holds the pieces in it, with their land's number.
  assert.deepEqual(data.ferries.tiles, ['18_9']);
  const tile = data.tiles.get('18_9');
  assert.equal(tile.length, 3);
  assert.deepEqual(tile.map((p) => p[0]), [0, 1, 0]);
  assert.deepEqual(tile[0][1].slice(0, 4), [0, 0, 1000, 0]);
});

test('road joins checked by hand make land one, and a checked landing just off the coast is on it', () => {
  const data = build({
    landCollections: WORLD,
    links: [],
    ferryWays: [],
    terminals: [],
    airportRows: [],
    checked: {
      joins: [{ name: 'Causeway', a: [0.9, 0.5], b: [2.1, 0.5] }],
      ferries: [
        { id: 'reclaimed', a: { name: 'New Pier', lng: 1.02, lat: 0.5 }, b: { name: 'North Pier', lng: 0.25, lat: 1.3 }, cars: false, mins: 30, often: 'daily', by: 'Boat' },
        { id: 'rock', a: { name: 'Rock', lng: 1.5, lat: 1.5 }, b: { name: 'North Pier', lng: 0.25, lat: 1.3 }, cars: false, mins: 30, often: 'daily', by: 'Boat' },
      ],
    },
    updated: '2026-11-25',
  });
  assert.equal(data.counts.joined, 1);
  const tile = data.tiles.get('18_9');
  assert.equal(tile[0][0], tile[1][0], 'the two squares joined by the causeway are one land');
  const { t, f } = data.ferries;
  assert.equal(t[f[0][0]][2], tile[0][0], 'the pier on reclaimed land is on the land beside it');
  assert.equal(t[f[1][0]][2], 2, 'a rock far out at sea is an island of its own (lands 0 and 1 are the squares)');
});

test('strips fetched apart, put together: a way in two strips counts once', async () => {
  const { mergeStrips } = await import('../scripts/sea-data.mjs');
  const w = { id: 7, tags: { route: 'ferry' }, nodes: [1, 2], geometry: [] };
  const m = mergeStrips([
    { ferryWays: [w], terminals: [{ key: 'n1', pt: [0, 0], name: 'A' }], links: [{ id: 3, ends: [[0, 0], [1, 1]] }] },
    { ferryWays: [w], terminals: [{ key: 'n1', pt: [0, 0], name: 'A' }], links: [{ id: 3, ends: [[0, 0], [1, 1]] }, { id: 4, ends: [[2, 2], [3, 3]] }] },
  ]);
  assert.equal(m.ferryWays.length, 1);
  assert.equal(m.terminals.length, 1);
  assert.deepEqual(m.links, [[[0, 0], [1, 1]], [[2, 2], [3, 3]]]);
});

test('fetched piece by piece: the ferries and each box of bridges kept apart, put together', async () => {
  const { mergeStrips, piecesIn } = await import('../scripts/sea-data.mjs');
  const names = ['strip-0.json', ...Array.from({ length: 35 }, (_, i) => `strip-${i + 1}-ferries.json`), 'strip-3-b0.json', 'strip-3-b-60.json', 'notes.txt'];
  const { files, missing } = piecesIn(names);
  assert.deepEqual(missing, []);
  assert.equal(files.length, 38);
  assert.ok(!files.includes('notes.txt'));
  assert.deepEqual(piecesIn(['strip-0.json', 'strip-1-b0.json']).missing.slice(0, 3), [1, 2, 3], 'bridges without the ferries: not enough');
  // A strip's ferries in one piece, its bridges in others.
  const m = mergeStrips([{ ferryWays: [{ id: 1 }], terminals: [] }, { links: [{ id: 9, ends: [[0, 0], [1, 0]] }] }]);
  assert.equal(m.ferryWays.length, 1);
  assert.equal(m.links.length, 1);
});

test('bridges asked for only in boxes with land in them', async () => {
  const { landBounds, landIn } = await import('../scripts/sea-data.mjs');
  const bounds = landBounds([{ features: [
    { geometry: { type: 'Polygon', coordinates: [[[101, 2], [104, 2], [104, 6], [101, 2]]] } },
    { geometry: { type: 'MultiPolygon', coordinates: [[[[109, 1], [119, 1], [119, 7], [109, 1]]], [[[-160, 19], [-155, 19], [-155, 22], [-160, 19]]]] } },
  ] }]);
  assert.equal(bounds.length, 3);
  assert.equal(landIn(bounds, [100, 0, 110, 15]), true, 'the peninsula');
  assert.equal(landIn(bounds, [110, -15, 120, 0]), false, 'the Java Sea, here');
  assert.equal(landIn(bounds, [-160, 15, -150, 30]), true, 'Hawaii');
  assert.equal(landIn(bounds, [-140, -45, -130, -30]), false, 'the open Pacific');
});
