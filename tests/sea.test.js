import test from 'node:test';
import assert from 'node:assert/strict';
import { built, checked } from './helpers/sea-world.js';
import { flightsLink, inSingapore, landOf, legsBy, planSea, prepare, rough, seaFeatures, seaWay, tileKey } from '../js/sea.js';

const DATA = prepare({ ferries: built.ferries, airports: built.airports }, (k) => built.tiles.get(k));
const load = async () => DATA;
const P = {
  KL: { lng: 101.6869, lat: 3.1390 }, KK: { lng: 116.0735, lat: 5.9804 }, JAKARTA: { lng: 106.8456, lat: -6.2088 },
  SINGAPORE: { lng: 103.8520, lat: 1.2900 }, LABUAN: { lng: 115.2416, lat: 5.2807 }, MEDAN: { lng: 98.67, lat: 3.59 },
  TIOMAN: { lng: 104.165, lat: 2.82 }, LONDON: { lng: -0.1276, lat: 51.5072 }, PARIS: { lng: 2.3522, lat: 48.8566 }, ISLAND: { lng: -3.0, lat: 49.951 },
  PENANG: { lng: 100.33, lat: 5.41 }, KUCHING: { lng: 110.3442, lat: 1.5535 }, LAGOI: { lng: 104.40, lat: 1.15 }, PALEMBANG: { lng: 104.75, lat: -2.98 },
};
const plan = (a, b) => seaWay(P[a], P[b], { load });
const ferriesOf = (p) => p.legs.filter((l) => l.kind === 'ferry').map((l) => l.ferry.id);

test('the data: the checked ferries first, the map\'s after, none where none sails', () => {
  assert.ok(built.ferries.f.slice(0, checked.ferries.length).every((f) => f[6].checked));
  assert.equal(built.ferries.f.length, checked.ferries.length + 2);
  assert.equal(built.counts.dropped, 1, 'Port Klang – Kuching is left out');
  assert.equal(tileKey([101.69, 3.14]), '28_9');
});

test('which land a place is on, from the squares', async () => {
  const [kl, sg, kk, jb] = await Promise.all([P.KL, P.SINGAPORE, P.KK, { lng: 103.76, lat: 1.46 }].map((p) => landOf(DATA, p)));
  assert.equal(kl, sg);
  assert.equal(kl, jb);
  assert.notEqual(kl, kk);
  assert.notEqual(await landOf(DATA, P.LABUAN), kk);
  assert.equal(await landOf(DATA, { lng: 80, lat: -30 }), null, 'the middle of the ocean');
  assert.equal(await landOf(DATA, { lng: NaN, lat: 1 }), null);
  // Tioman isn't on the rough map: it's the island of its jetty.
  const tioman = await landOf(DATA, P.TIOMAN);
  assert.notEqual(tioman, null);
  assert.notEqual(tioman, kl);
});

test('along one road there is no sea to cross', async () => {
  assert.equal(await plan('KL', 'PENANG'), null);
  assert.equal(await plan('KUCHING', 'KK'), null);
  assert.equal(await plan('KL', 'SINGAPORE'), null);
  assert.equal(await seaWay(P.KL, null, { load }), null);
});

test('KL to Kota Kinabalu: no ferry, so the airport', async () => {
  const p = await plan('KL', 'KK');
  assert.equal(p.legs, null);
  assert.equal(p.gap, 'seaGapBorneo');
  assert.deepEqual([p.fly.from.code, p.fly.to.code], ['KUL', 'BKI']);
  assert.equal(p.fly.link, 'https://www.google.com/travel/flights?q=Flights%20from%20KUL%20to%20BKI');
  assert.equal((await plan('KL', 'LABUAN')).gap, 'seaGapBorneo');
});

test('KL to Jakarta: drive to Stulang Laut, the boat to Batam, the ship to Jakarta', async () => {
  const p = await plan('KL', 'JAKARTA');
  assert.deepEqual(p.legs.map((l) => l.kind), ['road', 'ferry', 'road', 'ferry', 'road']);
  const [drive, boat, taxi, ship, last] = p.legs;
  assert.equal(drive.to.short, 'Stulang Laut', 'Johor rather than over the border to Singapore');
  assert.ok(drive.car);
  assert.equal(boat.ferry.id, 'stulang-batam');
  assert.ok(boat.park && boat.abroad);
  assert.equal(taxi.to.short, 'Batu Ampar');
  assert.ok(!taxi.car);
  assert.equal(ship.ferry.id, 'kelud');
  assert.ok(!ship.park && !ship.abroad);
  assert.ok(last.last);
  assert.ok(p.checked);
  assert.ok(p.s > 30 * 3600);
  assert.deepEqual([p.fly.from.code, p.fly.to.code], ['KUL', 'CGK']);
});

test('from Singapore, the boat leaves from Singapore', async () => {
  const p = await plan('SINGAPORE', 'JAKARTA');
  assert.equal(p.legs[1].from.country, 'SG');
});

test('the way back runs the other way, the car left on the far side', async () => {
  const p = await plan('JAKARTA', 'KL');
  assert.equal(p.legs[0].to.short, 'Tanjung Priok');
  assert.equal(p.legs[1].ferry.id, 'kelud');
  assert.ok(p.legs[1].back && p.legs[1].park);
  assert.equal(p.legs.at(-1).car, false);
});

test('to Labuan from KK: by Menumbok, with the car, and a word on the KK ferry', async () => {
  const p = await plan('KK', 'LABUAN');
  assert.deepEqual(p.legs.map((l) => l.kind), ['road', 'ferry', 'road']);
  assert.equal(p.legs[0].to.short, 'Menumbok');
  assert.ok(p.legs[1].ferry.cars && !p.legs[1].park);
  assert.ok(p.legs[2].car);
  assert.equal(p.note, 'seaNoteKk');
  assert.equal(p.fly, null, 'three hours by road and ferry: no need to fly');
});

test('Tioman: drive to Mersing and the boat over', async () => {
  const p = await plan('KL', 'TIOMAN');
  assert.deepEqual(ferriesOf(p), ['mersing-tioman']);
  assert.ok(p.legs[1].park);
  assert.equal(p.fly, null);
});

test('Bintan from KL: by Singapore\'s Tanah Merah or by Batam, whichever is quicker', async () => {
  const p = await plan('KL', 'LAGOI');
  assert.ok(p.legs.some((l) => l.kind === 'ferry'));
  assert.ok(p.checked);
});

test('Sumatra to Java over the Sunda Strait, the car too', async () => {
  const p = await plan('PALEMBANG', 'JAKARTA');
  assert.deepEqual(ferriesOf(p), ['bakauheni-merak']);
  assert.ok(p.legs[2].car);
});

test('a way round by three seas and a week is no way: KL to Medan flies', async () => {
  const p = await plan('KL', 'MEDAN');
  assert.equal(p.legs, null);
  assert.equal(p.gap, 'seaRoundabout');
  assert.ok(p.round > 2 * 86400);
  assert.equal(p.note, 'seaNoteDumai');
  assert.deepEqual([p.fly.from.code, p.fly.to.code], ['KUL', 'KNO']);
});

test('elsewhere in the world, by the map\'s ferries: London to Paris with the car', async () => {
  const p = await plan('LONDON', 'PARIS');
  assert.deepEqual(p.legs.map((l) => l.kind), ['road', 'ferry', 'road']);
  const boat = p.legs[1];
  assert.equal(boat.ferry.name, 'Dover – Calais');
  assert.equal(boat.from.name, 'Port of Dover');
  assert.ok(boat.ferry.cars && !boat.ferry.checked);
  assert.equal(boat.s, 90 * 60);
  assert.ok(p.legs[2].car);
  assert.equal(p.checked, false);
});

test('an island too small for the land map, by a ferry the map has', async () => {
  const p = await plan('LONDON', 'ISLAND');
  assert.equal(p.legs.filter((l) => l.kind === 'ferry').length, 1);
  const boat = p.legs.find((l) => l.kind === 'ferry');
  assert.ok(boat.ask, 'the map doesn\'t say if cars go: ask');
  assert.ok(!boat.park);
});

test('the legs, and a guess of a time given as one', () => {
  const t = { lng: 1, lat: 0, name: 'Pier', short: 'Pier', country: '' };
  const u = { lng: 2, lat: 0, name: 'Other', short: 'Other', country: '' };
  const legs = legsBy({ lng: 0, lat: 0 }, { lng: 3, lat: 0 }, [{ ferry: { cars: true, mins: 60, via: [] }, from: t, to: u, back: false }]);
  assert.deepEqual(legs.map((l) => [l.kind, l.car]), [['road', true], ['ferry', undefined], ['road', true]]);
  assert.equal(rough(7 * 60), 5 * 60);
  assert.equal(rough(2 * 3600 + 14 * 60), 2 * 3600 + 10 * 60);
  assert.equal(rough(39 * 3600 + 53 * 60), 40 * 3600);
});

test('Singapore is told from Johor, for the border on the way', () => {
  assert.ok(inSingapore([103.82, 1.2645]));
  assert.ok(!inSingapore([103.7885, 1.4697]), 'Stulang Laut is in JB');
  assert.ok(!inSingapore([103.66, 1.416]), 'Puteri Harbour is in Johor');
});

test('the way on the map: dotted roads, the crossings at sea', async () => {
  const p = await plan('KL', 'JAKARTA');
  const f = seaFeatures(p).features;
  const lines = f.filter((x) => x.geometry.type === 'LineString');
  assert.deepEqual(lines.map((x) => !!x.properties.walk), [true, false, true, false, true]);
  assert.ok(lines[3].geometry.coordinates.length > 2, 'the ship goes by sea, not over Bangka');
  assert.equal(f.filter((x) => x.properties.stop).length, 4);
  assert.deepEqual(seaFeatures(null).features, []);
  assert.equal(flightsLink({ code: 'A' }, { code: 'B' }), 'https://www.google.com/travel/flights?q=Flights%20from%20A%20to%20B');
});

test('without the data, nothing is said rather than something wrong', async () => {
  assert.equal(await seaWay(P.KL, P.KK, { load: async () => { throw new Error('offline'); } }), null);
  assert.equal(planSea(DATA, P.KL, P.KK, null, 3), null);
});

test('flying door to door: to the airport, the flight, and on from the airport', async () => {
  const p = await plan('KL', 'KK');
  const f = p.fly;
  assert.ok(f.first.km > 40 && f.first.km < 90, 'KL to KLIA');
  assert.ok(f.air > 2 * 3600 && f.air < 3.5 * 3600, 'about two and a half hours in the air');
  assert.ok(f.last.km < 20, 'KKIA into town');
  assert.ok(f.door > f.first.s + f.air + f.last.s, 'with time at the airport');
});

test('too far to drive on the same land: flying, said so', async () => {
  // As if the route server found the road too long to work out.
  const p = await seaWay(P.KL, P.SINGAPORE, { load, far: true });
  assert.equal(p.legs, null);
  assert.equal(p.gap, 'seaTooFar');
  assert.ok(p.far);
  assert.deepEqual([p.fly.from.code, p.fly.to.code], ['KUL', 'SIN']);
  // Otherwise, on the same land, nothing to say: the road goes.
  assert.equal(await seaWay(P.KL, P.SINGAPORE, { load }), null);
});
