// The real bus on a stop's board: the nearest of each line coming this way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { busLine, nextBuses, normLine } from '../js/nearbus.js';
import { routeOf } from '../js/transit.js';

const KL = { id: 'rapid-bus-kl', kind: 'bus', routes: { U3030: ['303', 'Taman Mulia Jaya ~ Lebuh Ampang', '#006CFF'], U7520: ['752', '', '#006CFF'] } };
const FEEDER = { id: 'rapid-bus-mrtfeeder', kind: 'bus', routes: { 30000009: ['T808', '', '#1565C0'] } };
const KTM = { id: 'ktmb', kind: 'train', routes: { 1: ['KC05', '', '#333'] } };
const stop = { lat: 3.1500, lng: 101.7000 };
// A bus `m` metres south of the stop (or north, with `side` -1), facing `bearing`.
const bus = (route, m, bearing, extra = {}) => ({ id: `${route}-${m}-${bearing}`, route, lat: stop.lat - (m / 111320) * (extra.side ?? 1), lng: stop.lng, bearing, speed: 5, at: Date.now(), feed: KL, ...extra });

test('the line a live bus is on, as the board shows it', () => {
  assert.equal(busLine({ route: 'U3030', feed: KL }), '303');
  // The MRT feeders' live ids aren't their timetable's: the number in them.
  assert.equal(busLine({ route: 'T155 Outbound', feed: FEEDER }), 'T155');
  assert.equal(routeOf({ route: 'T155 Inbound' }, FEEDER).number, 'T155');
  assert.equal(busLine({ route: 'U9999', feed: KL }), '', 'not a number people know');
  assert.equal(normLine(' t 808 '), 'T808');
});

test('the nearest bus of each line coming this way, with a rough time', () => {
  const now = Date.now();
  const list = [
    bus('U3030', 2400, 0),                 // south, heading north: coming
    bus('U3030', 900, 180),                // closer, but heading away
    bus('U3030', 5000, 10),                // coming, but further
    bus('U7520', 12000, 0),                // too far to be next
    bus('T808 Outbound', 400, 0, { feed: FEEDER }),
  ];
  const got = nextBuses(stop, ['303', '752', 'T808', '400'], list, now);
  assert.deepEqual([...got.keys()].sort(), ['303', 'T808']);
  const m303 = got.get('303');
  assert.ok(Math.abs(m303.m - 2400) < 5);
  assert.equal(m303.min, Math.round((2400 * 1.3) / 1000 / 18 * 60));
  assert.equal(m303.here, false);
  assert.equal(got.get('T808').min, 2);
});

test('at the stop, facing anywhere; stopped with no heading, only if close', () => {
  const at = nextBuses(stop, ['303'], [bus('U3030', 100, 200)]).get('303');
  assert.equal(at.here, true);
  assert.equal(at.min, 1);
  // Bearing 0 while still says nothing.
  assert.ok(nextBuses(stop, ['303'], [bus('U3030', 1200, 0, { speed: 0, side: -1 })]).get('303'));
  assert.equal(nextBuses(stop, ['303'], [bus('U3030', 3000, 0, { speed: 0, side: -1 })]).size, 0);
  assert.equal(nextBuses(stop, ['303'], [bus('U3030', 3000, null)]).size, 0);
});

test('an old position is marked; trains and lines not on the board are left out', () => {
  const now = Date.now();
  const old = nextBuses(stop, ['303'], [bus('U3030', 1000, 0, { at: now - 4 * 60000 })], now).get('303');
  assert.equal(old.old, true);
  assert.equal(nextBuses(stop, ['KC05'], [{ ...bus('1', 500, 0), feed: KTM }]).size, 0);
  assert.equal(nextBuses(stop, [], [bus('U3030', 500, 0)]).size, 0);
  assert.equal(nextBuses(null, ['303'], [bus('U3030', 500, 0)]).size, 0);
});
