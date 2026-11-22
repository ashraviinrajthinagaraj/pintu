// School zones: at the times children arrive and leave, on the state's school days.
import test from 'node:test';
import assert from 'node:assert/strict';
import { schoolDay, schoolTime } from '../js/school.js';
import { featureAhead, featuresOnRoute, parseFeature } from '../js/road-features.js';
import { prepareTrip } from '../js/routing.js';
import { cityTrip } from './helpers/fixtures.js';

const at = (s) => Date.parse(`${s}+08:00`);

test('school times: before school, midday, and the afternoon session\'s end; not at night or at the weekend', () => {
  // Monday 23 November 2026.
  assert.equal(schoolTime(at('2026-11-23T07:15:00')), true);
  assert.equal(schoolTime(at('2026-11-23T13:00:00')), true);
  assert.equal(schoolTime(at('2026-11-23T18:00:00')), true);
  assert.equal(schoolTime(at('2026-11-23T10:00:00')), false);
  assert.equal(schoolTime(at('2026-11-23T21:00:00')), false);
  // Sunday is a school day in Kedah, Kelantan and Terengganu; Friday isn't.
  assert.equal(schoolTime(at('2026-11-22T07:15:00')), false, 'Sunday in Selangor');
  assert.equal(schoolTime(at('2026-11-22T07:15:00'), 'Kelantan'), true);
  assert.equal(schoolDay(at('2026-11-27T07:15:00'), 'Terengganu'), false, 'Friday');
  assert.equal(schoolDay(at('2026-11-27T07:15:00'), 'Johor'), true, 'Johor went back to Saturday and Sunday');
  assert.equal(schoolDay(at('2026-11-28T07:15:00'), 'Kedah'), false, 'Saturday');
});

test('a school beside the road is placed by its grounds\' middle, and warned of only when wanted', () => {
  const school = parseFeature({ type: 'way', id: 7, center: { lat: 3.1503, lon: 101.7128 }, tags: { amenity: 'school', name: 'SK Jalan Ampang' } });
  assert.deepEqual(school, { id: 'way/7', lat: 3.1503, lng: 101.7128, kind: 'school', name: 'SK Jalan Ampang' });
  const route = prepareTrip(cityTrip());
  const [lng, lat] = route.coords[Math.floor(route.coords.length / 3)];
  // 100 m off the road: still beside it.
  const placed = featuresOnRoute(route, [{ ...school, lat: lat + 100 / 110574, lng }]);
  assert.equal(placed.length, 1);
  const s = placed[0].along - 150;
  assert.equal(featureAhead(placed, s, 14), null, 'not at school times');
  assert.equal(featureAhead(placed, s, 14, { light: true, bump: true, rail: true, school: true }).feature.kind, 'school');
  assert.equal(featuresOnRoute(route, [{ ...school, lat: lat - 0.02, lng: lng - 0.02 }]).length, 0, 'too far off');
});
