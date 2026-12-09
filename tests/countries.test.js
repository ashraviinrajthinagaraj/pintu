import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMERGENCY, KMH_PER_MPH, clockThere, countryAt, emergencyFor, forgetCountries, offsetAt, usesMph, zoneFor } from '../js/countries.js';
import { homeCountryAt } from '../js/kept-area.js';
import { forgetStates } from '../js/states.js';
import { kmhOf } from '../js/geo.js';
import { saveRouteMap } from '../js/offline.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

const states = readFileSync(new URL('../data/states.json', import.meta.url), 'utf8');

test('who to call: 999 at home, the number there abroad, 112 where it isn\'t known', () => {
  assert.deepEqual(emergencyFor('MY'), { call: '999', police: undefined, ambulance: undefined, fire: undefined, one: '999', known: true });
  const th = emergencyFor('TH');
  assert.deepEqual([th.call, th.police, th.fire], ['1669', '191', '199'], 'the ambulance first, for a crash');
  assert.equal(emergencyFor('la').call, '1195');
  assert.equal(emergencyFor('SG').call, '995');
  assert.equal(emergencyFor('ID').call, '112');
  assert.equal(emergencyFor('DE').call, '112');
  assert.deepEqual(emergencyFor('XX'), { call: '112', known: false });
  // Everywhere else, from Wikipedia's list.
  assert.equal(emergencyFor('SA').call, '911');
  assert.equal(emergencyFor('VE').call, '911');
  assert.equal(emergencyFor('KE').call, '112');
  assert.deepEqual([emergencyFor('RU').call, emergencyFor('RU').ambulance], ['112', '103'], 'one for all, and the ambulance\'s own');
  assert.deepEqual([emergencyFor('BR').call, emergencyFor('BR').police], ['192', '190']);
  assert.equal(emergencyFor('UG').known, true);
  assert.ok(Object.keys(EMERGENCY).length > 200, String(Object.keys(EMERGENCY).length));
  for (const [cc, e] of Object.entries(EMERGENCY)) assert.ok(e.one || (e.police && e.ambulance), cc);
});

test('speeds in mph where the signs are', () => {
  assert.equal(usesMph('GB'), true);
  assert.equal(usesMph('us'), true);
  assert.equal(usesMph('TH'), false);
  assert.equal(Math.round(48 / KMH_PER_MPH), 30);
  assert.equal(kmhOf('30 mph'), 48);
  assert.equal(kmhOf('110'), 110);
  assert.ok(Number.isNaN(kmhOf('none')));
});

test('the time there: Thailand an hour behind, Bali on Makassar\'s time', () => {
  assert.equal(zoneFor('TH', 100.5), 'Asia/Bangkok');
  assert.equal(zoneFor('ID', 106.8), 'Asia/Jakarta');
  assert.equal(zoneFor('ID', 115.2), 'Asia/Makassar');
  assert.equal(zoneFor('ID', 140.7), 'Asia/Jayapura');
  assert.equal(offsetAt('Asia/Bangkok', Date.parse('2026-12-01T00:00:00Z')), 420);
  assert.equal(offsetAt('Asia/Kolkata', Date.parse('2026-12-01T00:00:00Z')), 330);
  const here = -new Date().getTimezoneOffset();
  const th = clockThere({ country: 'TH', lng: 100.5 });
  if (here === 480) {
    assert.deepEqual(th, { zone: 'Asia/Bangkok', ahead: -60 });
    assert.equal(clockThere({ country: 'SG', lng: 103.8 }), null, 'Singapore keeps Malaysia\'s time');
  }
  assert.equal(clockThere({ country: '', lng: 100 }), null);
  assert.equal(clockThere(null), null);
});

test('which country: Malaysia, Singapore and Brunei at once; elsewhere asked once for the area', async () => {
  forgetStates();
  forgetCountries();
  const asked = [];
  const fetchImpl = async (u) => {
    const url = String(u);
    if (url.endsWith('states.json')) return new Response(states);
    // No outlines to hand: the search server is asked.
    if (url.includes('data/countries/')) return new Response('', { status: 404 });
    asked.push(new URL(url));
    return new Response(JSON.stringify({ features: [{ properties: { countrycode: 'th' } }] }));
  };
  assert.equal(await homeCountryAt(103.7611, 1.4556, { fetchImpl }), 'MY', 'Johor Bahru, though in Singapore\'s box');
  assert.equal(await homeCountryAt(115.0, 4.75, { fetchImpl }), 'MY', 'Limbang, in Brunei\'s');
  assert.equal(await homeCountryAt(103.85, 1.29, { fetchImpl }), 'SG');
  assert.equal(await homeCountryAt(114.94, 4.89, { fetchImpl }), 'BN');
  assert.equal(await countryAt(101.69, 3.14, { fetchImpl }), 'MY');
  assert.equal(asked.length, 0);
  assert.equal(await countryAt(100.47, 7.0, { fetchImpl }), 'TH');
  assert.equal(await countryAt(100.48, 7.01, { fetchImpl }), 'TH');
  assert.equal(asked.length, 1, 'kept for the area');
  assert.equal(asked[0].pathname, '/reverse');
  forgetStates();
  forgetCountries();
});

test('saving the route\'s map says how it\'s going', async () => {
  const route = prepareTrip(buildTrip([101.69, 3.14], [{ to: [101.2, 3.0], type: 1, street: 'x', kph: 90 }]));
  const told = [];
  const r = await saveRouteMap(route, 'https://tiles.test/{z}/{x}/{y}.pbf', { fetchImpl: async () => new Response(new Uint8Array(100)), onTile: (p) => told.push(p) });
  assert.ok(r.saved > 20);
  assert.deepEqual(told.at(-1), { saved: r.saved, of: r.tiles, bytes: r.bytes });
  assert.ok(told.length >= 2);
});
