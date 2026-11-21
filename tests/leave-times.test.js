import test from 'node:test';
import assert from 'node:assert/strict';
import { barHeights, COUNT, departures, leaveTimes, quickest } from '../js/leave-times.js';

const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

test('today: each hour from the next; another day: every two hours from dawn', () => {
  const now = new Date(2026, 10, 21, 21, 49).getTime();
  const today = departures(now, 0);
  assert.equal(today.length, COUNT);
  assert.deepEqual(today.map(hm), ['22:00', '23:00', '00:00', '01:00', '02:00', '03:00', '04:00', '05:00']);
  const tomorrow = departures(now, 1);
  assert.deepEqual(tomorrow.map(hm), ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00']);
  assert.equal(tomorrow[0].getDate(), 22);
  assert.equal(departures(now, 2)[0].getDate(), 23);
});

test('each time asked, two at a time, and an unanswered one left out', async () => {
  const times = departures(new Date(2026, 10, 22, 5, 0).getTime(), 1);
  let open = 0, most = 0;
  const ask = async (at) => {
    open++; most = Math.max(most, open);
    await new Promise((r) => setTimeout(r, 5));
    open--;
    if (at.getHours() === 10) throw new Error('no answer');
    return 3 * 3600 + (at.getHours() >= 16 ? 2400 : 0);
  };
  const out = await leaveTimes(times, ask);
  assert.equal(most, 2);
  assert.deepEqual(out.map((r) => r.seconds), [10800, 10800, null, 10800, 10800, 13200, 13200, 13200]);
  assert.deepEqual(quickest(out), { index: 0, spread: 2400 });
});

test('out of requests for today: the rest aren\'t asked, and nothing at all is an error', async () => {
  const times = departures(Date.now(), 1);
  let asked = 0;
  const err = Object.assign(new Error('daily limit'), { kind: 'daily limit' });
  await assert.rejects(leaveTimes(times, async () => { asked++; throw err; }), /daily limit/);
  assert.ok(asked <= 2, `asked ${asked}`);
});

test('bars: the quickest low, the slowest full, and nothing for no answer', () => {
  const h = barHeights([{ seconds: 3600 }, { seconds: 5400 }, { seconds: null }, { seconds: 4500 }]);
  assert.deepEqual(h, [0.25, 1, 0, 0.625]);
  assert.deepEqual(barHeights([{ seconds: 100 }, { seconds: 100 }]), [0.6, 0.6]);
  assert.equal(quickest([{ seconds: null }]), null);
});
