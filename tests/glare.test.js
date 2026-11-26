import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunPosition, isGlare, glareAlong, glareMetres, betterLeave } from '../js/glare.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

const KL = [3.139, 101.687];
// Times in Malaysia (UTC+8), whatever the computer's own time zone.
const myt = (iso) => Date.parse(`${iso}+08:00`);

test('where the sun is: setting in the west-south-west over KL at 7 in late November, high at noon', () => {
  const set = sunPosition(myt('2026-11-25T19:00:00'), ...KL);
  assert.ok(Math.abs(set.azimuth - 249) < 1.5, String(set.azimuth));
  assert.ok(Math.abs(set.elevation) < 1.5, String(set.elevation));
  const noon = sunPosition(myt('2026-11-25T13:00:00'), ...KL);
  assert.ok(noon.elevation > 64 && noon.elevation < 68, String(noon.elevation));
  const rise = sunPosition(myt('2026-11-25T07:30:00'), ...KL);
  assert.ok(rise.azimuth > 100 && rise.azimuth < 120, String(rise.azimuth));
  // London at midsummer noon: 90 − 51.5 + 23.44.
  assert.ok(Math.abs(sunPosition(Date.parse('2026-06-21T12:02:00Z'), 51.5, -0.12).elevation - 61.9) < 0.5);
});

test('glare: low, and nearly straight ahead', () => {
  assert.equal(isGlare({ azimuth: 250, elevation: 10 }, 270), true);
  assert.equal(isGlare({ azimuth: 250, elevation: 10 }, 200), false, 'off to one side');
  assert.equal(isGlare({ azimuth: 250, elevation: 40 }, 250), false, 'above the visor');
  assert.equal(isGlare({ azimuth: 250, elevation: -2 }, 250), false, 'set');
  assert.equal(isGlare({ azimuth: 5, elevation: 10 }, 350), true, 'either side of north');
});

// West along a highway out of KL for about 33 km, then north.
const westThenNorth = () => parseResponse({ trip: buildTrip([101.70, 3.14], [
  { to: [101.40, 3.14], type: 1, street: 'NKVE', kph: 90 },
  { to: [101.40, 3.40], type: 10, street: 'Jalan Utara', kph: 60 },
]) })[0];

test('the stretch heading west at 6 in the evening has the sun in your eyes; the way north after it doesn\'t', () => {
  const route = westThenNorth();
  const list = glareAlong(route, myt('2026-11-25T18:00:00'));
  assert.equal(list.length, 1);
  const [g] = list;
  assert.equal(g.road, 'NKVE');
  assert.ok(g.from < 300, String(g.from));
  assert.ok(Math.abs(g.to - 33400) < 600, String(g.to));
  assert.equal(g.start, myt('2026-11-25T18:00:00'));
  assert.ok(glareMetres(list) > 30000);
});

test('no glare at noon, nor driving east into the evening', () => {
  assert.deepEqual(glareAlong(westThenNorth(), myt('2026-11-25T12:00:00')), []);
  const east = parseResponse({ trip: buildTrip([101.40, 3.14], [{ to: [101.70, 3.14], type: 1, street: 'NKVE', kph: 90 }]) })[0];
  assert.deepEqual(glareAlong(east, myt('2026-11-25T18:00:00')), []);
});

test('leaving an hour earlier or later keeps the sun out of your eyes; a time already gone isn\'t offered', () => {
  const route = westThenNorth();
  const at = myt('2026-11-25T18:00:00');
  const best = betterLeave(route, at, { now: at - 2 * 3600000 });
  assert.ok(best, 'a better time');
  assert.ok([-60, 60].includes(best.shift), String(best.shift));
  assert.ok(best.metres < 2000);
  const later = betterLeave(route, at, { now: at });
  assert.equal(later.shift, 60, 'earlier has gone');
  assert.equal(betterLeave(route, myt('2026-11-25T12:00:00'), { now: 0 }), null, 'nothing to better');
});

test('traffic slows the drive: you reach the stretch later', () => {
  const route = westThenNorth();
  const [quick] = glareAlong(route, myt('2026-11-25T18:00:00'));
  const [slow] = glareAlong(route, myt('2026-11-25T18:00:00'), { slow: 1.5 });
  assert.ok(slow.end > quick.end);
});
