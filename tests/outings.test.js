import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directionOf, facesSunset, pickSunset, nextSunset, leaveBy } from '../js/sunset.js';
import { profileOf, worthAChart, profilePaths } from '../js/profile.js';
import { parseFacilities, facilityWords, facilitiesQuery } from '../js/rnr.js';
import { parseNearby } from '../js/nearby.js';

test('which way a place looks: compass words, degrees, ranges', () => {
  assert.equal(directionOf('W'), 270);
  assert.equal(directionOf('wsw'), 247.5);
  assert.equal(directionOf('250'), 250);
  assert.equal(directionOf('200-320'), 260);
  assert.equal(directionOf('330-30'), 0);
  assert.equal(directionOf(''), null);
});

test('sunset spots: facing west first, none that face away', () => {
  const p = (name, kind, lng, lat, distance, direction) => ({ name, kind, lng, lat, distance, direction });
  const list = pickSunset([
    p('Bukit Timur', 'viewpoint', 101.8, 3.2, 5000, 'E'),
    p('Puncak', 'viewpoint', 101.7, 3.2, 3000),
    p('Pantai Morib', 'beach', 101.44, 2.75, 40000),
    p('Pantai Cherating', 'beach', 103.39, 4.13, 20000),
    p('Bukit Barat', 'viewpoint', 101.6, 3.1, 9000, 'W'),
  ]);
  assert.deepEqual(list.map((x) => x.name), ['Bukit Barat', 'Pantai Morib', 'Puncak', 'Pantai Cherating']);
  assert.equal(facesSunset({ kind: 'beach', lng: 101.44, lat: 2.75 }), true);
  assert.equal(facesSunset({ kind: 'beach', lng: 103.39, lat: 4.13 }), null);
});

test('tonight\'s sunset, or tomorrow\'s once it\'s gone; when to leave', () => {
  const at = { lat: 3.15, lng: 101.7 };
  const noon = Date.parse('2026-11-27T12:00:00+08:00');
  const set = nextSunset(noon, at);
  const local = new Date(set + 8 * 3600e3).toISOString().slice(0, 16);
  assert.match(local, /^2026-11-27T19:0\d$/);
  const late = nextSunset(Date.parse('2026-11-27T20:00:00+08:00'), at);
  assert.match(new Date(late + 8 * 3600e3).toISOString(), /^2026-11-28T19:0/);
  assert.equal(leaveBy(set, 1800), set - 50 * 60000);
});

test('the rise and fall of a route, and whether it\'s worth a chart', () => {
  const heights = [100, 120, 300, 600, 900, 700, 400, 380, 390];
  const route = { length: 8000, heights };
  const p = profileOf(route);
  assert.equal(p.high, 900);
  assert.equal(p.low, 100);
  assert.equal(p.highS, 4000);
  assert.equal(p.up, 810);
  assert.equal(p.down, 520);
  assert.equal(worthAChart(p), true);
  assert.equal(worthAChart(profileOf({ length: 2000, heights: [30, 40, 35, 50] })), false);
  assert.equal(profileOf({ length: 100 }), null);
  const paths = profilePaths(p);
  assert.match(paths.line, /^M4\.0 /);
  assert.match(paths.area, /Z$/);
});

test('what an R&R has, from what\'s mapped in it', () => {
  assert.match(facilitiesQuery({ lat: 3.5, lng: 101.6 }), /around:350,3\.50000,101\.60000/);
  const has = parseFacilities({ elements: [
    { tags: { amenity: 'fuel', brand: 'Petronas' } }, { tags: { amenity: 'fuel', brand: 'Shell' } },
    { tags: { amenity: 'place_of_worship', religion: 'muslim', name: 'Surau R&R' } },
    { tags: { amenity: 'toilets' } }, { tags: { amenity: 'food_court' } }, { tags: { amenity: 'charging_station' } },
  ] });
  assert.deepEqual(facilityWords(has, { fuel: 'petrol', food: 'food', surau: 'surau', toilets: 'toilets', ev: 'EV', atm: 'ATM' }), ['Petronas, Shell', 'food', 'surau', 'toilets', 'EV']);
  assert.deepEqual(facilityWords(parseFacilities({ elements: [] }), {}), []);
});

test('toilets: free or not, wheelchair access, baby changing', () => {
  const [t] = parseNearby({ elements: [{ type: 'node', id: 1, lat: 3.1, lon: 101.6, tags: { amenity: 'toilets', fee: 'no', wheelchair: 'yes', changing_table: 'yes' } }] });
  assert.deepEqual(t.toilet, { fee: 'no', wheelchair: 'yes', changing: 'yes' });
});
