import { test } from 'node:test';
import assert from 'node:assert/strict';
import { washDay, parseDays, washUrl, fetchWash, forgetWash, isWet } from '../js/wash.js';
import { weekend, dayOff } from '../js/holidays.js';

const at = (iso) => Date.parse(`${iso}+08:00`);
const days = (start, mm) => mm.map((x, i) => ({ date: new Date(Date.parse(`${start}T12:00:00Z`) + i * 86400e3).toISOString().slice(0, 10), mm: x, chance: 80 }));

test('a good day to wash: dry today and tomorrow, and until when', () => {
  assert.deepEqual(washDay(days('2026-11-28', [0, 0.5, 0, 6, 0]), at('2026-11-28T09:00:00')), { verdict: 'go', day: '2026-11-28', dryUntil: '2026-11-30' });
  assert.deepEqual(washDay(days('2026-11-28', [0, 0, 0]), at('2026-11-28T09:00:00')), { verdict: 'go', day: '2026-11-28', dryUntil: null }, 'dry as far as the forecast goes');
});

test('wait when rain comes first, for the next dry pair of days; or rain all week', () => {
  assert.deepEqual(washDay(days('2026-11-28', [0, 9, 0, 0, 4]), at('2026-11-28T09:00:00')), { verdict: 'wait', day: '2026-11-30', rain: '2026-11-29' });
  assert.deepEqual(washDay(days('2026-11-28', [5, 0, 5, 0, 5, 0, 5]), at('2026-11-28T09:00:00')), { verdict: 'wet' });
  assert.equal(isWet({ mm: 5, chance: 20 }), false, 'unlikely');
});

test('in the evening, from tomorrow', () => {
  assert.deepEqual(washDay(days('2026-11-28', [0, 0, 0, 8]), at('2026-11-28T19:00:00')), { verdict: 'go', day: '2026-11-29', dryUntil: '2026-11-30' });
  assert.equal(washDay([], at('2026-11-28T09:00:00')), null);
});

test('the forecast asked for, read, and kept an hour', async () => {
  assert.match(washUrl(3.139, 101.687), /daily=precipitation_sum%2Cprecipitation_probability_max/);
  assert.match(washUrl(3.139, 101.687), /timezone=Asia%2FKuala_Lumpur/);
  const json = { daily: { time: ['2026-11-28', '2026-11-29'], precipitation_sum: [0, 3.2], precipitation_probability_max: [10, 70] } };
  assert.deepEqual(parseDays(json), [{ date: '2026-11-28', mm: 0, chance: 10 }, { date: '2026-11-29', mm: 3.2, chance: 70 }]);
  forgetWash();
  let n = 0;
  const fetchImpl = async () => { n++; return new Response(JSON.stringify(json)); };
  await fetchWash(3.139, 101.687, { fetchImpl });
  await fetchWash(3.139, 101.687, { fetchImpl });
  assert.equal(n, 1);
  forgetWash();
  await assert.rejects(fetchWash(3.139, 101.687, { fetchImpl: async () => new Response('{}') }));
});

test('the weekend: Friday and Saturday in Kedah, Kelantan and Terengganu', () => {
  const fri = at('2026-11-27T09:00:00'), sun = at('2026-11-29T09:00:00');
  assert.equal(weekend(fri, 'Kelantan'), true);
  assert.equal(weekend(sun, 'Kelantan'), false);
  assert.equal(weekend(fri, 'Selangor'), false);
  assert.equal(weekend(sun, 'Johor'), true);
  assert.equal(weekend(sun, null), true);
  const data = { public: [{ date: '2026-12-25', in: 'all' }], school: {}, groupA: new Set() };
  assert.equal(dayOff(data, at('2026-12-25T09:00:00'), 'Selangor'), true, 'Christmas, a Friday');
});
