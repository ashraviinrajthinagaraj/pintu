// Thunderstorms and hikes: when the next one is due, and what that means for the climb.
import test from 'node:test';
import assert from 'node:assert/strict';
import { clearStormCache, fetchStorm, firstStorm, stormAdvice, stormUrl } from '../js/storm.js';

const at = (hhmm) => Date.parse(`2026-11-22T${hhmm}:00+08:00`);
// Hourly from midnight: a storm forecast from 3 pm (likely), and one at 1 pm (unlikely).
const day = (overrides = {}) => {
  const time = [], code = [], chance = [];
  for (let h = 0; h < 48; h++) {
    time.push(at('00:00') / 1000 + h * 3600);
    code.push(h === 13 ? 95 : h >= 15 && h <= 17 ? 95 : 3);
    chance.push(h === 13 ? 15 : h >= 15 && h <= 17 ? 70 : 10);
  }
  return { hourly: { time, weather_code: code, precipitation_probability: chance, ...overrides } };
};

test('the next storm: likely enough, within twelve hours, the hour under way counting', () => {
  assert.equal(firstStorm(day(), at('08:00')), at('15:00'), 'not the unlikely one at 1 pm');
  assert.equal(firstStorm(day(), at('15:30')), at('15:30'), 'already started');
  assert.equal(firstStorm(day(), at('18:30')), null, 'over for today, and none by morning');
  assert.throws(() => firstStorm({}), /no forecast/);
  assert.match(stormUrl(3.2, 101.8), /hourly=weather_code%2Cprecipitation_probability/);
});

test('what it means: don\'t go up, head down by a time, or be down before it', () => {
  // Two hours up and an hour and a half down, from 8 am: down by 11:30; storm at 3 pm.
  assert.equal(stormAdvice({ now: at('08:00'), stormAt: at('15:00'), up: 7200, down: 5400 }).kind, 'after');
  // From 11 am: there at 1, down by 2:30, with the storm at 3; leave the top by 1:15.
  const down = stormAdvice({ now: at('11:00'), stormAt: at('15:00'), up: 7200, down: 5400 });
  assert.equal(down.kind, 'down');
  assert.equal(down.leaveBy, at('13:15'));
  // From noon: there at 2, but the top must be left by 1:15. Turn round by 1:22,
  // wherever you are, to be back by 2:45.
  const turn = stormAdvice({ now: at('12:00'), stormAt: at('15:00'), up: 7200, down: 5400 });
  assert.equal(turn.kind, 'turn');
  assert.equal(turn.leaveBy, at('13:22') + 30000);
  // From 1:30 pm: the storm comes before the top.
  assert.equal(stormAdvice({ now: at('13:30'), stormAt: at('15:00'), up: 7200, down: 5400 }).kind, 'before');
  assert.equal(stormAdvice({ now: at('13:30'), stormAt: null, up: 7200, down: 5400 }), null);
});

test('asked once for a place, then kept a while', async () => {
  clearStormCache();
  let asked = 0;
  const fetchImpl = async () => { asked++; return new Response(JSON.stringify(day())); };
  assert.equal(await fetchStorm(3.2, 101.8, { fetchImpl, now: at('08:00') }), at('15:00'));
  assert.equal(await fetchStorm(3.2001, 101.8001, { fetchImpl, now: at('08:10') }), at('15:00'));
  assert.equal(asked, 1);
  await assert.rejects(fetchStorm(4, 102, { fetchImpl: async () => new Response('', { status: 500 }), now: at('08:00') }));
});
