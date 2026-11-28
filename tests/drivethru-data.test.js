import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compact, serialise, QUERY } from '../scripts/drivethru-data.mjs';

test('drive-thrus kept each week from OpenStreetMap: Malaysia, Singapore and Brunei', () => {
  assert.match(QUERY, /area\["ISO3166-1"~"\^\(MY\|SG\|BN\)\$"\]/);
  assert.match(QUERY, /nwr\["drive_through"="yes"\]\(area\.a\);/);
  const data = compact({ elements: [
    { type: 'way', id: 7, center: { lat: 2.7258123, lon: 101.9424 }, tags: { amenity: 'fast_food', brand: 'McDonald\'s', drive_through: 'yes', opening_hours: '24/7' } },
    { type: 'node', id: 3, lat: 3.1, lon: 101.6, tags: { amenity: 'cafe', name: 'Starbucks DT', drive_through: 'yes' } },
    { type: 'node', id: 3, lat: 3.1, lon: 101.6, tags: { amenity: 'cafe', name: 'Starbucks DT' } },
    { type: 'node', id: 4, tags: {} },
  ] }, '2026-11-28');
  assert.deepEqual(data.places, [
    ['n3', 3.1, 101.6, 'Starbucks DT', 'cafe'],
    ['w7', 2.72581, 101.9424, 'McDonald\'s', 'fast_food', '24/7'],
  ]);
  assert.deepEqual(JSON.parse(serialise(data)).places, data.places);
});
