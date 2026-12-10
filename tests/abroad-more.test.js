import test from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCY, fmtMoney, ratesOf, roundUnit } from '../js/fx.js';
import { PHRASES, phrasesFor } from '../js/phrases.js';
import { airAbroad, airPoints } from '../js/air-abroad.js';
import { halalOf, isChain } from '../js/halal.js';
import { parseAlong } from '../js/along.js';
import { LIMITS, limitsFor } from '../js/countries.js';
import { hazeOn } from '../js/haze.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

test('money for more countries: Bank Negara\'s rates, per unit or per hundred, and a round amount', () => {
  const rates = ratesOf({ data: [{ date: '2026-11-27', rate_type: 'middle', sgd: 3.31, thb: 13.05, vnd: 0.0172, khr: 0.107, jpy: 2.9, eur: 4.81 }] });
  assert.equal(rates.thb, 0.1305);
  assert.ok(Math.abs(rates.vnd - 0.000172) < 1e-12, 'quoted per 100');
  assert.equal(rates.khr, 0.00107);
  assert.ok(Math.abs(rates.jpy - 0.029) < 1e-9);
  assert.equal(rates.eur, 4.81);
  assert.equal(CURRENCY.VN, 'vnd');
  assert.equal(CURRENCY.FR, 'eur');
  assert.equal(CURRENCY.LA, 'lak', 'every country has its money, Bank Negara\'s or not');
  assert.equal(roundUnit(0.1305), 100);
  assert.equal(roundUnit(0.000172), 100000);
  assert.equal(roundUnit(4.81), 10);
  assert.equal(fmtMoney(100, 'thb', 'ms-MY'), '฿100');
  assert.equal(fmtMoney(10, 'eur', 'en-MY'), '€10');
  assert.match(fmtMoney(10, 'aud', 'en-MY'), /^AUD\s?10$/, 'not a bare $');
});

test('phrases in Lao, Khmer and Vietnamese, with their meanings in each of Pintu\'s languages', () => {
  for (const cc of ['LA', 'KH', 'VN']) {
    const set = phrasesFor(cc, 'ms');
    assert.ok(set.list.length >= 10, cc);
    assert.ok(set.list.every((p) => p.text && p.mean), cc);
    for (const lang of ['ms', 'en', 'zh', 'ta']) assert.ok(PHRASES[cc].list.every((p) => p.mean[lang]), `${cc} ${lang}`);
  }
  assert.equal(PHRASES.LA.tag, 'lo-LA');
  assert.ok(phrasesFor('LA', 'en').list.every((p) => p.say), 'how to say each, in our letters');
  assert.equal(phrasesFor('XX', 'ms'), null);
});

test('the air abroad: points along the road outside Malaysia, read as haze stations', async () => {
  const route = prepareTrip(buildTrip([100.37, 6.12], [{ to: [100.42, 6.50], type: 1, street: 'E1', kph: 100 }, { to: [100.6, 8.5], type: 1, street: '4', kph: 90 }]));
  const covered = (lng, lat) => lat < 6.6;
  const pts = airPoints(route, covered);
  assert.ok(pts.length >= 3 && pts.length <= 8, String(pts.length));
  assert.ok(pts.every((p) => p.lat >= 6.6));
  assert.equal(pts.at(-1).end, true);
  const asked = [];
  const fetchImpl = async (u) => {
    asked.push(new URL(u));
    return new Response(JSON.stringify(pts.map((p, i) => ({ latitude: p.lat, longitude: p.lng, current: { time: '2026-03-20T04:00', us_aqi: i === pts.length - 1 ? 168 : 60, pm2_5: 40 } }))));
  };
  const stations = await airAbroad(pts, { fetchImpl, name: (p) => (p.end ? 'Hat Yai' : 'on the way') });
  assert.equal(asked.length, 1, 'all in one ask');
  assert.equal(asked[0].host, 'air-quality-api.open-meteo.com');
  assert.equal(asked[0].searchParams.get('current'), 'us_aqi,pm2_5');
  assert.equal(asked[0].searchParams.get('latitude').split(',').length, pts.length);
  assert.deepEqual([stations.at(-1).name, stations.at(-1).api, stations.at(-1).abroad], ['Hat Yai', 168, true]);
  assert.equal(stations[0].at, Date.parse('2026-03-20T04:00Z'));
  // As haze.js reads them: unhealthy where it ends.
  const on = hazeOn(route, stations);
  assert.equal(on.bad, true);
  assert.equal(on.end.name, 'Hat Yai');
  // A single point comes back as one answer, not a list.
  const one = await airAbroad(pts.slice(-1), { fetchImpl: async () => new Response(JSON.stringify({ current: { time: '2026-03-20T04:00', us_aqi: 42 } })) });
  assert.equal(one[0].api, 42);
  assert.deepEqual(await airAbroad([], { fetchImpl: () => { throw new Error('not asked'); } }), []);
});

test('halal abroad: a chain isn\'t taken as halal there; Muslim cooking still is likely', () => {
  assert.equal(isChain({ name: "McDonald's" }), true);
  assert.equal(isChain({ name: 'Restoran Pak Ali' }), false);
  assert.equal(halalOf({ name: 'KFC' }), 'likely', 'in Malaysia, as before');
});

test('toll plazas say how they\'re paid where the map does', () => {
  const { tolls } = parseAlong({ elements: [{ type: 'node', id: 1, lat: 13.7, lon: 100.6, tags: { barrier: 'toll_booth', name: 'ด่านทับช้าง', 'payment:cash': 'yes', 'payment:easy_pass': 'yes', 'payment:credit_cards': 'no' } }] });
  assert.deepEqual(tolls[0].pay, ['cash', 'easy_pass']);
  assert.equal(tolls[0].name, 'Dan Thap Chang', 'and its name in English letters');
});

test('usual limits by country, only where a source lists them', () => {
  assert.deepEqual(limitsFor('th'), ['80', '90', '120']);
  assert.deepEqual(limitsFor('GB'), ['30', '60', '70']);
  assert.equal(limitsFor('LA'), null);
  assert.equal(limitsFor('MY'), null, 'at home, the signs and the map');
  for (const [cc, l] of Object.entries(LIMITS)) assert.equal(l.length, 3, cc);
});

test('a plaza found twice keeps how it\'s paid, from whichever had it', async () => {
  const { tollsOnRoute } = await import('../js/tolls.js');
  const route = prepareTrip(buildTrip([100.47, 7.01], [{ to: [100.59, 7.19], type: 1, street: '407', kph: 80 }], { has_toll: true }));
  const on = tollsOnRoute(route, [
    { id: 'n1', lat: 7.10, lng: 100.53, name: null, gantry: false },
    { id: 'node/81', lat: 7.1001, lng: 100.5301, name: 'Hat Yai Toll', gantry: false, pay: ['cash'] },
  ]);
  assert.equal(on.length, 1);
  assert.deepEqual([on[0].name, on[0].pay], ['Hat Yai Toll', ['cash']]);
});
