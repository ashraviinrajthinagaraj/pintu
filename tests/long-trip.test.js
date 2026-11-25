import test from 'node:test';
import assert from 'node:assert/strict';
import { between, candidatesAround, crow, crowAlong, joinTrips, mergeLegs, offset, planPieces, roadsFound } from '../js/long-trip.js';
import { fetchRoutes, resetRouting } from '../js/routing.js';
import { decodePolyline } from '../js/geo.js';
import { buildTrip } from './helpers/fixtures.js';

const KL = { lng: 101.6869, lat: 3.139 };
const CHIANG_RAI = { lng: 99.8406, lat: 19.9105 };

test('on the great circle, and off it by a bearing', () => {
  const mid = between(KL, CHIANG_RAI, 0.5);
  assert.ok(Math.abs(crow(KL, mid) - crow(mid, CHIANG_RAI)) < 1);
  const east = offset({ lng: 100, lat: 0 }, 90, 111195);
  assert.ok(Math.abs(east.lng - 101) < 0.001 && Math.abs(east.lat) < 1e-6);
});

test('KL to Chiang Rai, about 1,880 km as the crow flies, in two pieces, broken at Bangkok', () => {
  assert.ok(Math.abs(crow(KL, CHIANG_RAI) - 1876e3) < 10e3);
  const pieces = planPieces([KL, CHIANG_RAI], 1200e3);
  assert.equal(pieces.length, 2);
  assert.equal(pieces[0][0], KL);
  assert.equal(pieces[1].at(-1), CHIANG_RAI);
  assert.equal(pieces[0].at(-1), pieces[1][0], 'each piece starts where the last ended');
  assert.equal(pieces[0].at(-1).split, true);
  assert.equal(pieces[0].at(-1).name, 'Bangkok');
  for (const p of pieces) assert.ok(crowAlong(p) <= 1200e3);
});

test('by the roads round the Gulf of Thailand, not over it', async () => {
  const { hubPath } = await import('../js/long-trip.js');
  const SG = { lng: 103.8198, lat: 1.3521 }, VIENTIANE = { lng: 102.6331, lat: 17.9757 };
  const names = hubPath(SG, VIENTIANE).map((h) => h.name);
  assert.ok(names.includes('Bangkok') && !names.includes('Phnom Penh'), names.join(' > '));
  assert.equal(planPieces([SG, VIENTIANE], 1200e3)[0].at(-1).name, 'Chumphon');
  // Where no town is known, evenly along the line.
  const lisbon = { lng: -9.14, lat: 38.72 }, warsaw = { lng: 21.01, lat: 52.23 };
  assert.equal(hubPath(lisbon, warsaw), null);
  const pieces = planPieces([lisbon, warsaw], 1200e3);
  assert.equal(pieces.length, 3);
  assert.ok(pieces.slice(0, -1).every((p) => p.at(-1).split && !p.at(-1).hub));
});

test('stops stay stops; a long gap after them is broken on the way, never in a piece', () => {
  const ipoh = { lng: 101.09, lat: 4.6, name: 'Ipoh' };
  const hatYai = { lng: 100.48, lat: 7.01, name: 'Hat Yai' };
  const pieces = planPieces([KL, ipoh, hatYai, CHIANG_RAI], 1200e3);
  const flat = pieces.flatMap((p, i) => (i ? p.slice(1) : p));
  assert.deepEqual(flat.filter((p) => !p.split), [KL, ipoh, hatYai, CHIANG_RAI], 'the stops, in order');
  for (const p of pieces) {
    assert.ok(crowAlong(p) <= 1200e3);
    assert.ok(p.slice(1, -1).every((x) => !x.split), 'a point the way is broken at is never in the middle of a piece');
  }
  // Short: one piece, as asked.
  assert.equal(planPieces([KL, ipoh], 1200e3).length, 1);
});

test('roads looked for near a point that may be out at sea, main roads first', () => {
  const p = { ...between(KL, CHIANG_RAI, 0.5), bearing: 355 };
  const cands = candidatesAround(p);
  assert.equal(cands.length, 33);
  assert.equal(cands[0].off, 0);
  assert.ok(Math.max(...cands.map((c) => crow(p, c))) < 300e3);
  const located = cands.map((c, i) => (i === 0 ? { edges: null } : i === 3 ? { edges: [{ correlated_lat: 11.1, correlated_lon: 99.5, edge: { classification: { classification: 'residential' } } }] } : i === 5 ? { edges: [{ correlated_lat: 11.2, correlated_lon: 99.4, edge: { classification: { classification: 'trunk' } } }] } : { edges: [] }));
  assert.deepEqual(roadsFound(cands, located).map((r) => [r.lat, r.rank]), [[11.2, 0], [11.1, 4]]);
});

// Valhalla's way: each leg arrives at its end, and the next sets off from it.
const leg = (start, legs) => buildTrip(start, legs).legs[0];

test('two pieces joined at a point found only to break the way: one leg, the road going on', () => {
  const a = leg([100, 10], [{ to: [100, 10.1], type: 1, street: 'Route 4' }]);
  const b = leg([100, 10.1], [{ to: [100, 10.2], type: 1, street: 'Route 4' }, { to: [100.1, 10.2], type: 10, street: 'Route 41' }]);
  const m = mergeLegs(a, b);
  const coords = decodePolyline(m.shape, 6);
  assert.deepEqual(coords[0], [100, 10]);
  assert.deepEqual(coords.at(-1), [100.1, 10.2]);
  assert.equal(coords.length, decodePolyline(a.shape).length + decodePolyline(b.shape).length - 1);
  assert.deepEqual(m.maneuvers.map((x) => x.type), [1, 10, 4], 'no arriving, no setting off, between');
  assert.equal(m.maneuvers[0].end_shape_index, m.maneuvers[1].begin_shape_index);
  assert.ok(Math.abs(m.maneuvers[0].length - (a.maneuvers[0].length + b.maneuvers[0].length)) < 1e-9);
  assert.ok(Math.abs(m.summary.length - (a.summary.length + b.summary.length)) < 1e-9);
  // Another road from there: carry on onto it.
  const c = leg([100, 10.1], [{ to: [100, 10.2], type: 2, street: 'Asian Highway 2' }]);
  const n = mergeLegs(a, c);
  assert.deepEqual(n.maneuvers.map((x) => x.type), [1, 8, 4]);
  assert.deepEqual(n.maneuvers[1].street_names, ['Asian Highway 2']);
});

test('joined at a stop, the stop stays', () => {
  const t1 = buildTrip([100, 10], [{ to: [100, 10.1], type: 1, street: 'A' }]);
  const t2 = buildTrip([100, 10.1], [{ to: [100, 10.2], type: 1, street: 'A' }]);
  assert.equal(joinTrips([t1, t2], [false]).legs.length, 2);
  assert.equal(joinTrips([t1, t2], [true]).legs.length, 1);
});

// A routing server that refuses more than 1,500 km as the crow flies, finds
// roads on land (west of 100.9°E, here), and drives straight lines.
function fakeValhalla(log) {
  return async (url) => {
    const u = new URL(url);
    const body = JSON.parse(u.searchParams.get('json'));
    const pts = body.locations.map((l) => ({ lng: l.lon, lat: l.lat }));
    if (u.pathname === '/locate') {
      log.locate.push(pts.length);
      return new Response(JSON.stringify(pts.map((p) => ({ input_lat: p.lat, input_lon: p.lng, edges: p.lng < 100.9 ? [{ correlated_lat: p.lat, correlated_lon: p.lng, edge: { classification: { classification: 'trunk' } } }] : null }))));
    }
    log.route.push(pts);
    if (crowAlong(pts) > 1500e3) return new Response(JSON.stringify({ error_code: 154, error: 'Path distance exceeds the max distance limit: 1500000 meters' }), { status: 400 });
    const legs = pts.slice(1).map((p, i) => buildTrip([pts[i].lng, pts[i].lat], [{ to: [p.lng, p.lat], type: 1, street: 'AH2', kph: 90 }]).legs[0]);
    const trip = { legs, summary: { length: legs.reduce((n, l) => n + l.summary.length, 0), time: legs.reduce((n, l) => n + l.summary.time, 0) } };
    return new Response(JSON.stringify({ trip }));
  };
}
const fossgis = [{ name: 'fossgis', url: 'https://valhalla1.openstreetmap.de/route', locateUrl: 'https://valhalla1.openstreetmap.de/locate', method: 'GET' }];

test('too far in one go: worked out in pieces from a road found on the way, joined as one route', async () => {
  resetRouting();
  const log = { route: [], locate: [] };
  const progress = [];
  const [route, ...others] = await fetchRoutes({ from: KL, to: CHIANG_RAI, mode: 'car', alternates: 2, onProgress: (n, of) => progress.push([n, of]) }, { fetchImpl: fakeValhalla(log), providers: fossgis });
  assert.equal(others.length, 0);
  assert.equal(route.pieces, 2);
  assert.deepEqual(progress, [[1, 2], [2, 2]]);
  assert.equal(log.route.length, 5, 'once whole (refused), each piece, then each again broken short of Bangkok');
  assert.equal(log.locate.length, 0, 'broken at Bangkok: no road to look for');
  assert.deepEqual(log.route[1].at(-1), { lng: 100.5018, lat: 13.7563 });
  // Short of Bangkok it's quicker (here, the straight line): kept.
  const short = log.route[3].at(-1);
  assert.ok(Math.abs(crow(short, { lng: 100.5018, lat: 13.7563 }) - 60000) < 500);
  assert.deepEqual(log.route[4][0], short);
  assert.ok(log.route.slice(1).every((pts) => crowAlong(pts) <= 1500e3));
  // One way through, no stop where it was joined.
  assert.ok(!route.maneuvers.some((m) => m.isStop));
  assert.deepEqual(route.coords[0], [KL.lng, KL.lat]);
  assert.deepEqual(route.coords.at(-1), [CHIANG_RAI.lng, CHIANG_RAI.lat]);
  assert.ok(route.distanceKm > 1870 && route.distanceKm < 2000, route.distanceKm);
  assert.equal(route.provider, 'fossgis');
});

test('stops on a long trip stay stops; too long altogether, or no road near: said so', async () => {
  resetRouting();
  const log = { route: [], locate: [] };
  const ipoh = { lng: 101.09, lat: 4.6 };
  const [route] = await fetchRoutes({ from: KL, to: CHIANG_RAI, stops: [ipoh], mode: 'car' }, { fetchImpl: fakeValhalla(log), providers: fossgis });
  assert.equal(route.maneuvers.filter((m) => m.isStop).length, 1, 'Ipoh');
  // Where no town is known: a road looked for near the line.
  resetRouting();
  const far = { route: [], locate: [] };
  const [europe] = await fetchRoutes({ from: { lng: -9.14, lat: 38.72 }, to: { lng: 21.01, lat: 52.23 }, mode: 'car' }, { fetchImpl: fakeValhalla(far), providers: fossgis });
  assert.equal(europe.pieces, 3);
  assert.equal(far.locate.length, 2);
  // Over five pieces: too far still.
  resetRouting();
  await assert.rejects(fetchRoutes({ from: KL, to: { lng: -0.13, lat: 51.5 }, mode: 'car' }, { fetchImpl: fakeValhalla({ route: [], locate: [] }), providers: fossgis }), (e) => e.code === 'too_far');
  // The way out over the sea, with no road near the middle: no road.
  resetRouting();
  await assert.rejects(fetchRoutes({ from: KL, to: { lng: 115, lat: 20 }, mode: 'car' }, { fetchImpl: fakeValhalla({ route: [], locate: [] }), providers: fossgis }), (e) => e.code === 'no_route');
});

test('broken at a road off the way: where the way on leaves the road it came along, facing on', async () => {
  const { spurBase } = await import('../js/long-trip.js');
  // Up to a junction, then 30 km east to the road found; and back, then on north.
  const before = buildTrip([100, 10], [{ to: [100, 11], type: 1, street: 'Route 4' }, { to: [100.27, 11], type: 10, street: 'Route 36' }]);
  const after = buildTrip([100.27, 11.0003], [{ to: [100, 11.0003], type: 1, street: 'Route 36' }, { to: [100, 12], type: 9, street: 'Route 4' }]);
  const base = spurBase(before, after);
  assert.ok(base, 'a detour');
  assert.ok(Math.abs(base.spur - 29500) < 1000, base.spur);
  assert.ok(Math.abs(base.lng - 100) < 0.001 && base.lat > 11 && base.lat < 11.01, JSON.stringify(base));
  assert.ok(base.heading < 1 || base.heading > 359, base.heading);
  // Found on the natural way: no detour.
  const straight = buildTrip([100, 11], [{ to: [100, 12], type: 1, street: 'Route 4' }]);
  assert.equal(spurBase(buildTrip([100, 10], [{ to: [100, 11], type: 1, street: 'Route 4' }]), straight), null);
});

test('a point short of where a piece ends, facing on', async () => {
  const { pullBack } = await import('../js/long-trip.js');
  const trip = buildTrip([100, 10], [{ to: [100, 11], type: 1, street: 'Route 4' }]);
  const p = pullBack(trip, 60000);
  assert.ok(Math.abs(crow(p, { lng: 100, lat: 11 }) - 60000) < 100);
  assert.ok(p.heading < 1 || p.heading > 359);
  assert.equal(pullBack(trip, 200000), null, 'a leg shorter than that');
});

test('by bicycle, 150 km at most in one go: KL to Ipoh broken near the middle, not in KL', () => {
  const ipoh = { lng: 101.0901, lat: 4.5975 };
  const pieces = planPieces([KL, ipoh], 120e3);
  assert.equal(pieces.length, 2);
  const mid = pieces[0].at(-1);
  assert.ok(!mid.hub && crow(KL, mid) > 80e3 && crow(mid, ipoh) > 80e3);
});
