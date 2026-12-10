import test from 'node:test';
import assert from 'node:assert/strict';
import { lowerLimitAhead, lookAhead, worthSaying, MIN_AHEAD_M, MAX_AHEAD_M } from '../js/limit-ahead.js';
import { countriesAlong, countryAtS, countryIn, countryNow, countryOf, forgetWorld, prepare, tileKey } from '../js/world.js';
import { cameraLaw, lawfulCameras, shownCameras, toZones, ZONE_FAST_M, ZONE_M } from '../js/camera-law.js';
import { cameraAhead } from '../js/cameras.js';
import { PUMPS, pumpAdvice, pumpsFor } from '../js/pump-names.js';
import { GAP_M, fuelGaps, fuelOnRoute, fuelQuery, gapAhead, parseFuel } from '../js/fuel-gaps.js';
import { averageAhead, averageOnRoute, averageQuery, averageSoFar, parseAverage } from '../js/average-speed.js';
import { animalOf, featureAhead, parseFeature, warnDistance } from '../js/road-features.js';
import { alongQuery } from '../js/along.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

/* ---------- A lower limit ahead ---------- */

test('a lower limit ahead: where it starts, found to within a few metres, and only a real drop', () => {
  // 90 until 1,000 m, then 60.
  const limits = (s) => (s < 1000 ? 90 : 60);
  assert.equal(lookAhead(0), MIN_AHEAD_M);
  assert.equal(lookAhead(25), 375);
  assert.equal(lookAhead(200), MAX_AHEAD_M);
  assert.equal(lowerLimitAhead(limits, 0, 25), null, 'too far off at 90 km/h');
  const drop = lowerLimitAhead(limits, 700, 25);
  assert.equal(drop.limit, 60);
  assert.ok(Math.abs(drop.ahead - 300) <= 3, String(drop.ahead));
  assert.ok(Math.abs(drop.at - 1000) <= 3);
  // 90 to 85 isn't worth a word; up again isn't a drop.
  assert.equal(lowerLimitAhead((s) => (s < 500 ? 90 : 85), 300, 25), null);
  assert.equal(lowerLimitAhead((s) => (s < 500 ? 60 : 90), 300, 25), null);
  // Not known here: nothing to compare with.
  assert.equal(lowerLimitAhead(() => null, 0, 25), null);
  // A gap in what's known is passed over.
  assert.equal(lowerLimitAhead((s) => (s < 200 ? 110 : s < 400 ? null : 80), 0, 30).limit, 80);
  // Said only when you're going faster than the new limit.
  assert.equal(worthSaying(drop, 58), false);
  assert.equal(worthSaying(drop, 70), true);
  assert.equal(worthSaying(null, 120), false);
});

/* ---------- Which country ---------- */

// Two made-up countries side by side in one square: AA west of 101.5, BB east.
const square = (key, shapes) => ({ [key]: { shapes } });
const box = (w, s, e, n) => [w, s, e, s, e, n, w, n, w, s];
const WORLD = {
  'index.json': { tiles: [tileKey(101, 3)], countries: ['AA', 'BB'] },
  ...square(`${tileKey(101, 3)}.json`, [
    { cc: 'AA', rings: [box(100.5, 2.5, 101.5, 3.5)] },
    { cc: 'BB', rings: [box(101.5, 2.5, 102.5, 3.5)] },
  ]),
};
const worldFetch = (asked = []) => async (u) => {
  const name = String(u).split('/').pop();
  asked.push(name);
  return WORLD[name] ? new Response(JSON.stringify(WORLD[name])) : new Response('', { status: 404 });
};

test('which country a point is in, from the outlines, with or without signal', async () => {
  forgetWorld();
  const asked = [];
  const fetchImpl = worldFetch(asked);
  assert.equal(await countryOf(101.0, 3.0, { fetchImpl }), 'AA');
  assert.equal(await countryOf(102.0, 3.0, { fetchImpl }), 'BB');
  assert.equal(await countryOf(101.0, 3.52, { fetchImpl }), 'AA', 'a coast road just outside the outline');
  assert.equal(await countryOf(101.0, 4.0, { fetchImpl }), null, 'at sea');
  assert.equal(await countryOf(120, 30, { fetchImpl }), null, 'a square with no land');
  assert.deepEqual(asked.filter((n) => n !== 'index.json'), [`${tileKey(101, 3)}.json`], 'each square once');
  assert.equal(countryNow(101.0, 3.0), 'AA');
  assert.equal(countryNow(10, 50), undefined, 'not fetched');
  assert.equal(countryIn([], 1, 1), null);
  forgetWorld();
  assert.equal(countryNow(101.0, 3.0), undefined, 'forgotten');
  await prepare([[101.0, 3.0]], { fetchImpl });
  assert.equal(countryNow(101.0, 3.0), 'AA');
  forgetWorld();
});

test('the countries a route goes through, in order, with the outline\'s roughness ignored', async () => {
  forgetWorld();
  const route = prepareTrip(buildTrip([101.0, 3.0], [{ to: [102.0, 3.0], kph: 90 }]));
  const list = await countriesAlong(route, { fetchImpl: worldFetch() });
  assert.deepEqual(list.map((c) => c.cc), ['AA', 'BB']);
  assert.equal(list[0].fromS, 0);
  assert.equal(list.at(-1).toS, route.length);
  assert.ok(Math.abs(list[1].fromS - route.length / 2) < 3000, String(list[1].fromS));
  assert.equal(countryAtS(list, 1000), 'AA');
  assert.equal(countryAtS(list, route.length - 1000), 'BB');
  assert.equal(countryAtS([], 10), null);
  forgetWorld();
});

/* ---------- What the law allows about camera warnings ---------- */

test('camera warnings as the law allows: none in Switzerland, none for a driver in Germany, zones in France', () => {
  assert.equal(cameraLaw('ch'), 'banned');
  assert.equal(cameraLaw('DE'), 'driver');
  assert.equal(cameraLaw('FR'), 'zones');
  assert.equal(cameraLaw('TR'), null, 'apps are fine in Turkey');
  assert.equal(cameraLaw('MY'), null);
  const where = { a: 'CH', b: 'DE', c: 'FR', d: 'TR' };
  const cams = Object.keys(where).map((id) => ({ id, lng: 0, lat: 0, at: id }));
  const law = (list, opts) => lawfulCameras(list, (lng, lat) => where[list.find((c) => c.lng === lng && c.lat === lat)?.id], null, opts);
  const each = cams.map((c, i) => ({ ...c, lng: i, lat: i }));
  const kept = law(each).kept;
  assert.deepEqual(kept.map((c) => [c.id, !!c.zoned]), [['c', true], ['d', false]]);
  assert.deepEqual([...law(each).held].sort(), ['CH', 'DE', 'FR']);
  assert.deepEqual(law(each, { passenger: true }).kept.map((c) => c.id), ['b', 'c', 'd'], 'a passenger in Germany may');
  // Where the outlines can't tell, the country you're in decides.
  assert.equal(lawfulCameras([{ id: 'x', lng: 9, lat: 9 }], () => undefined, 'CH').kept.length, 0);
  assert.equal(lawfulCameras([{ id: 'x', lng: 9, lat: 9 }], () => undefined, null).kept.length, 1);
  assert.deepEqual(shownCameras(kept).map((c) => c.id), ['d'], 'France\'s aren\'t drawn or counted');
});

test('a French camera becomes the danger zone it\'s in: a fixed square of road, one per square', () => {
  const zones = toZones([
    { id: 'a', along: 2500, zoned: true, limit: 80 },
    { id: 'b', along: 3900, zoned: true, limit: 80 },
    { id: 'c', along: 9000, zoned: true, limit: 130 },
    { id: 'd', along: 5000, limit: 90 },
  ]);
  assert.deepEqual(zones.map((z) => [z.id, z.along, z.end ?? null]), [
    [`zone:${ZONE_M}:2000`, 2000, 4000],
    [`zone:${ZONE_FAST_M}:8000`, 8000, 12000],
    ['d', 5000, null],
  ].sort((x, y) => x[1] - y[1]));
  // Ahead while you're in it, until its end.
  const z = zones[0];
  assert.equal(cameraAhead(zones, 1700, 20).camera, z);
  assert.equal(cameraAhead(zones, 3000, 20).ahead, 0);
  assert.equal(cameraAhead(zones, 3990, 20).camera, z);
  assert.notEqual(cameraAhead(zones, 4100, 30)?.camera, z);
});

/* ---------- What the fuel is called ---------- */

test('the pump names: your fuel and the one not to use, the EU\'s labels, and the easy mistakes', () => {
  const fr = pumpAdvice('fr', 'petrol', 'ron95');
  assert.equal(fr.yours, 'SP95-E10 / SP95');
  assert.equal(fr.other, 'Gazole');
  assert.equal(fr.labelled, true);
  assert.equal(fr.note, 'gazole');
  assert.equal(pumpAdvice('FR', 'petrol', 'ron97').yours, 'SP98');
  assert.equal(pumpAdvice('TR', 'diesel').yours, 'Motorin');
  assert.equal(pumpAdvice('TR', 'petrol', 'ron97').yours, 'Kurşunsuz Benzin 95', 'no premium named: the usual');
  assert.equal(pumpAdvice('JP', 'diesel').note, 'keiyu');
  assert.equal(pumpAdvice('ID', 'petrol').note, 'solar');
  assert.equal(pumpAdvice('US', 'petrol').note, 'octane');
  assert.equal(pumpAdvice('TR', 'petrol').labelled, false);
  assert.equal(pumpAdvice('MY', 'petrol'), null, 'home: nothing to say');
  assert.equal(pumpAdvice('FR', 'ev'), null);
  assert.equal(pumpsFor('xx'), null);
  for (const [cc, p] of Object.entries(PUMPS)) {
    assert.match(cc, /^[A-Z]{2}$/);
    assert.ok(p.petrol && p.diesel, cc);
  }
});

/* ---------- A long way without fuel ---------- */

test('long stretches with no fuel mapped: from the start, between stations and to the end', () => {
  const route = prepareTrip(buildTrip([40.0, 24.0], [{ to: [43.0, 24.0], kph: 110 }]));
  const L = route.length;
  assert.ok(L > 300000, String(L));
  const at = (m) => [40.0 + (3.0 * m) / L, 24.0];
  const els = [
    { type: 'node', id: 1, lat: 24.0, lon: at(150000)[0], tags: { amenity: 'fuel', brand: 'Aldrees' } },
    { type: 'node', id: 2, lat: 24.0, lon: at(180000)[0], tags: { amenity: 'fuel', name: 'Sasco' } },
    { type: 'node', id: 3, lat: 24.0, lon: at(200000)[0], tags: { amenity: 'fuel', access: 'private' } },
    { type: 'way', id: 4, center: { lat: 24.0, lon: at(230000)[0] }, tags: { amenity: 'fuel', 'fuel:octane_95': 'no', 'fuel:diesel': 'no' } },
    { type: 'node', id: 5, lat: 24.3, lon: at(250000)[0], tags: { amenity: 'fuel' } },
  ];
  const stations = parseFuel(els);
  assert.deepEqual(stations.map((s) => s.id), ['node/1', 'node/2', 'node/5'], 'private and gas-only ones aren\'t a fill-up');
  assert.equal(stations[0].name, 'Aldrees');
  const placed = fuelOnRoute(route, stations);
  assert.deepEqual(placed.map((s) => s.id), ['node/1', 'node/2'], 'one 30 km off the road isn\'t on it');
  const gaps = fuelGaps(placed, L);
  assert.equal(gaps.length, 2);
  assert.equal(gaps[0].after, null);
  assert.ok(Math.abs(gaps[0].toS - 150000) < 2000);
  assert.equal(gaps[1].after.id, 'node/2');
  assert.equal(gaps[1].toEnd, true);
  assert.ok(gaps.every((g) => g.toS - g.fromS >= GAP_M));
  // Said at the start, and as you reach the last station before the long way.
  assert.equal(gapAhead(gaps, 0).gap, gaps[0]);
  assert.equal(gapAhead(gaps, 50000), null);
  const before = gapAhead(gaps, gaps[1].fromS - 3000);
  assert.equal(before.gap, gaps[1]);
  assert.ok(Math.abs(before.ahead - 3000) < 1);
  assert.equal(gapAhead(gaps, gaps[1].fromS - 9000), null);
  assert.deepEqual(fuelGaps([], 50000), [], 'a short route has none');
  assert.match(fuelQuery([0, 0, 1, 1], [[101.5, 3.1], [101.6, 3.2]]), /nwr\["amenity"="fuel"\]\(around:1500,3\.10000,101\.50000,3\.20000,101\.60000\)/);
});

/* ---------- Average speed checks ---------- */

test('average speed checks: from the map\'s start and end, in your direction, and your average in it', () => {
  const route = prepareTrip(buildTrip([29.0, 41.0], [{ to: [29.2, 41.0], kph: 110 }]));
  const L = route.length;
  const lng = (m) => 29.0 + (0.2 * m) / L;
  const rel = (id, a, b, tags = { maxspeed: '110' }) => ({ type: 'relation', id, tags: { type: 'enforcement', enforcement: 'average_speed', ...tags }, members: [
    { type: 'node', role: 'from', lat: 41.0, lon: lng(a) },
    { type: 'node', role: 'device', lat: 41.0, lon: lng(a) },
    { type: 'node', role: 'to', lat: 41.0, lon: lng(b) },
  ] });
  const zones = parseAverage([rel(1, 2000, 8000), rel(2, 8000, 2000), { type: 'relation', id: 3, members: [] }, { type: 'node', id: 4 }]);
  assert.deepEqual(zones.map((z) => [z.id, z.limit]), [['relation/1', 110], ['relation/2', 110]]);
  const on = averageOnRoute(route, zones);
  assert.deepEqual(on.map((z) => z.id), ['relation/1'], 'the other way\'s isn\'t yours');
  assert.ok(Math.abs(on[0].length - 6000) < 50);
  assert.equal(averageAhead(on, 0, 800), null);
  assert.equal(averageAhead(on, 1500, 800).inside, false);
  const inside = averageAhead(on, 5000, 800);
  assert.equal(inside.inside, true);
  assert.ok(Math.abs(inside.left - 3000) < 50);
  assert.equal(averageAhead(on, 8500, 800), null);
  // 3 km in 100 s is 108 km/h.
  assert.equal(Math.round(averageSoFar({ s: 2000, t: 0 }, 5000, 100000)), 108);
  assert.equal(averageSoFar({ s: 2000, t: 0 }, 2100, 5000), null, 'too soon to say');
  assert.equal(averageSoFar(null, 1, 1), null);
  assert.match(averageQuery([1, 2, 3, 4]), /rel\["type"="enforcement"\]\["enforcement"="average_speed"\]\(1,2,3,4\);out geom;/);
});

/* ---------- Animals on the road ---------- */

test('animals that cross: the kind where the map says, asked for with the rest, warned of in time', () => {
  assert.equal(animalOf({ animal: 'camel' }), 'camel');
  assert.equal(animalOf({ animal: 'Cows' }), 'cattle');
  assert.equal(animalOf({ 'hazard:animal': 'elk' }), 'moose');
  assert.equal(animalOf({ animal: 'deer;cattle' }), 'deer');
  assert.equal(animalOf({ animal: 'unicorn' }), null);
  assert.equal(animalOf({}), null);
  const f = parseFeature({ type: 'node', id: 7, lat: 1, lon: 2, tags: { hazard: 'animal_crossing', animal: 'kangaroo' } });
  assert.deepEqual(f, { id: 'node/7', lat: 1, lng: 2, kind: 'animal', animal: 'kangaroo' });
  assert.equal(warnDistance('animal', 30), 450);
  assert.equal(featureAhead([{ ...f, along: 400 }], 0, 30).feature.kind, 'animal');
  assert.equal(featureAhead([{ ...f, along: 400 }], 0, 30, { animal: false }), null);
  assert.match(alongQuery([prepareTrip(buildTrip([101.0, 3.0], [{ to: [101.1, 3.0] }]))]), /nwr\["hazard"="animal_crossing"\]/, 'points and mapped stretches');
});
