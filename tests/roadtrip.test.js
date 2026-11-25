import test from 'node:test';
import assert from 'node:assert/strict';
import { planDays, DAY_S } from '../js/roadtrip.js';
import { BORDERS } from '../js/borders.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

// A straight 1,200 km at 100 km/h: twelve hours of driving.
const long = prepareTrip(buildTrip([100.0, 1.0], [{ to: [100.0, 11.79], kph: 100 }]));
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const rest = () => 20 * 60;

test('twelve hours of driving: a night after eight, on again at eight next morning', () => {
  const p = planDays(long, { stops: [] }, { departAt: at(1, 9), restOf: rest });
  assert.equal(p.days.length, 2);
  const night = p.events.find((e) => e.kind === 'night');
  assert.ok(Math.abs(night.at - at(1, 17)) < 1000);
  assert.equal(night.until, at(2, 8));
  assert.ok(Math.abs(night.along - 800e3) < 2000);
  assert.ok(Math.abs(p.arriveAt - at(2, 12)) < 120e3);
  assert.ok(p.days.every((d) => d.drive <= DAY_S + 1));
});

test('the night at a rest stop just before the hours run out', () => {
  const stops = [{ along: 760e3, why: ['rest'] }];
  const p = planDays(long, { stops }, { departAt: at(1, 9), restOf: rest });
  const night = p.events.find((e) => e.kind === 'night');
  assert.ok(Math.abs(night.along - 760e3) < 10, 'stopped where there was somewhere to stop');
});

test('a short drive is one day', () => {
  const short = prepareTrip(buildTrip([100.0, 1.0], [{ to: [100.0, 3.0], kph: 100 }]));
  const p = planDays(short, { stops: [] }, { departAt: at(1, 9), restOf: rest });
  assert.equal(p.days.length, 1);
  assert.equal(p.events.filter((e) => e.kind === 'night').length, 0);
});

test('a border shut when you get there: a short wait, or the night before it', () => {
  const dw = BORDERS.find((b) => b.name === 'Durian Burung');   // 8 am to 6 pm
  // Getting there at 7:00: wait an hour.
  const early = planDays(long, { stops: [] }, { departAt: at(1, 5), restOf: rest, crossings: [{ border: dw, s: 200e3, into: 'TH' }] });
  const b1 = early.events.find((e) => e.kind === 'border');
  assert.equal(b1.at, at(1, 7));
  assert.equal(b1.wait, 3600e3);
  // Getting there at 19:00: the night before it, over at 8 next morning.
  const late = planDays(long, { stops: [] }, { departAt: at(1, 17), restOf: rest, crossings: [{ border: dw, s: 200e3, into: 'TH' }] });
  const night = late.events.find((e) => e.kind === 'night');
  assert.equal(night.why, 'border');
  assert.equal(night.until, at(2, 8));
  const b2 = late.events.find((e) => e.kind === 'border');
  assert.ok(b2.after && b2.open);
});
