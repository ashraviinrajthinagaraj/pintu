import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isIntercity, trainOption, lateEvening, nightEnd, lastHome } from '../js/rail.js';
import { isPlusRoad, nearestMilestone, parseWorkshops, rankWorkshops, telOf, PLUS_LINE } from '../js/breakdown.js';

const leg = (kind, name, extra = {}) => ({ kind, name, long: '', agency: '', seconds: 600, ...extra });
const trip = (start, legs, seconds = 9000) => ({ start, end: start + seconds * 1000, seconds, legs });

test('the ETS, not the LRT or the Komuter', () => {
  assert.equal(isIntercity(leg('train', 'ETS 9121')), true);
  assert.equal(isIntercity(leg('train', '', { agency: 'KTMB' })), true);
  assert.equal(isIntercity(leg('train', 'KA', { long: 'KTM Komuter Port Klang Line', agency: 'KTMB' })), false);
  assert.equal(isIntercity(leg('metro', 'KJL')), false);
});

test('the first train trip leaving about when you would, where the train is most of it', () => {
  const at = Date.parse('2026-11-28T09:00:00+08:00');
  const ets = trip(at + 20 * 60000, [leg('walk', ''), leg('train', 'ETS 9121', { seconds: 7200 }), leg('walk', '')]);
  const hop = trip(at + 5 * 60000, [leg('metro', 'KJL', { seconds: 1200 }), leg('bus', 'T100', { seconds: 6000 })]);
  const early = trip(at - 3600e3, [leg('train', 'ETS 9101', { seconds: 7200 })]);
  assert.equal(trainOption([hop, ets, early], at).trip, ets);
  assert.equal(trainOption([hop], at), null);
});

test('the last way home tonight: asked for arriving by 2:30, the one leaving last', () => {
  const now = Date.parse('2026-11-26T22:10:00+08:00');
  assert.equal(lateEvening(now), true);
  assert.equal(lateEvening(Date.parse('2026-11-26T20:00:00+08:00')), false);
  assert.equal(new Date(nightEnd(now)).toISOString(), '2026-11-26T18:30:00.000Z');
  const a = trip(now + 600e3, [leg('metro', 'KJL')]);
  const b = trip(now + 3000e3, [leg('metro', 'KJL')]);
  const gone = trip(now - 600e3, [leg('metro', 'KJL')]);
  const walk = trip(now + 6000e3, [leg('walk', '')]);
  assert.equal(lastHome([a, b, gone, walk], now), b);
  assert.equal(lastHome([gone], now), null);
});

test('PLUS roads, by name or number', () => {
  assert.equal(isPlusRoad(['Lebuhraya Utara–Selatan']), true);
  assert.equal(isPlusRoad(['E2']), true);
  assert.equal(isPlusRoad(['NKVE']), true);
  assert.equal(isPlusRoad(['Lebuhraya Pantai Timur', 'E8']), false);
  assert.equal(isPlusRoad(['Jalan Ampang']), false);
  assert.equal(PLUS_LINE.tel, '1800880000');
});

test('the nearest kilometre post, and workshops open now first', () => {
  const at = { lng: 101.7, lat: 3.15 };
  const km = nearestMilestone({ elements: [
    { type: 'node', lat: 3.152, lon: 101.7, tags: { highway: 'milestone', distance: '245.4' } },
    { type: 'node', lat: 3.1505, lon: 101.7, tags: { highway: 'milestone', distance: '245,6' } },
    { type: 'node', lat: 3.1501, lon: 101.7, tags: { highway: 'milestone' } },
  ] }, at);
  assert.equal(km.km, 245.6);
  const shops = parseWorkshops({ elements: [
    { type: 'node', id: 1, lat: 3.151, lon: 101.7, tags: { shop: 'car_repair', name: 'Bengkel Ah Seng', opening_hours: 'Mo-Sa 09:00-18:00', phone: '+60 3-1234 5678;+60 12-345 6789' } },
    { type: 'node', id: 2, lat: 3.16, lon: 101.7, tags: { shop: 'tyres', name: 'Kedai Tayar' } },
    { type: 'node', id: 3, lat: 3.1502, lon: 101.7, tags: { shop: 'car_repair', name: 'Tutup' } },
  ] });
  assert.equal(shops[0].phone, '+60 3-1234 5678');
  const ranked = rankWorkshops(shops, at, (w) => (w.name === 'Tutup' ? false : w.hours ? true : null));
  assert.deepEqual(ranked.map((w) => w.name), ['Bengkel Ah Seng', 'Kedai Tayar', 'Tutup']);
  assert.equal(telOf('+60 3-1234 5678'), '+60312345678');
});
