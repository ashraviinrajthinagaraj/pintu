import test from 'node:test';
import assert from 'node:assert/strict';
import { SAID_FRESH_MS, eveningOf, lateKind, openSureness, supperPicks, supperTime, weekdayNow } from '../js/food.js';
import { halalFirst, halalOf } from '../js/halal.js';
import { marketsTonight } from '../js/nearby.js';
import { isOpenAt, parseHours } from '../js/hours.js';

// 2026-12-02, a Wednesday, at 11 pm in Malaysia.
const NIGHT = Date.parse('2026-12-02T15:00:00Z');
const min = 60e3;

test('how sure it is that a place is open: its hours, and what people there said lately', () => {
  assert.deepEqual(openSureness(null, [], NIGHT), { level: 'unknown', by: null, open: null, people: null });
  assert.equal(openSureness({ kind: 'open' }, [], NIGHT).level, 'open');
  assert.equal(openSureness({ kind: 'shut' }, [], NIGHT).level, 'shut');
  // No hours, but people there said so.
  const said = [{ open: true, at: NIGHT - 20 * min }, { open: true, at: NIGHT - 50 * min }, { open: false, at: NIGHT - 4 * 3600e3 }];
  assert.deepEqual(openSureness(null, said, NIGHT), { level: 'maybe', by: 'people', open: true, people: { open: true, n: 2, at: NIGHT - 20 * min } });
  assert.equal(openSureness(null, [{ open: false, at: NIGHT - 10 * min }], NIGHT).level, 'doubt');
  // Too long ago to count.
  assert.equal(openSureness(null, [{ open: true, at: NIGHT - SAID_FRESH_MS - min }], NIGHT).level, 'unknown');
  // Someone there just now says it's shut, whatever the hours say.
  assert.equal(openSureness({ kind: 'open' }, [{ open: false, at: NIGHT - 15 * min }], NIGHT).level, 'doubt');
  // Agreeing with the hours: still by its hours, with them.
  const agree = openSureness({ kind: 'open' }, [{ open: true, at: NIGHT - 15 * min }], NIGHT);
  assert.deepEqual([agree.level, agree.by, agree.people.n], ['open', 'hours', 1]);
  // Said otherwise a while back: the hours win.
  assert.equal(openSureness({ kind: 'open' }, [{ open: false, at: NIGHT - 2 * 3600e3 }], NIGHT).level, 'open');
});

test('supper: late at night, the best bets first, known shut left out', () => {
  assert.equal(supperTime(NIGHT), true);
  assert.equal(supperTime(Date.parse('2026-12-02T04:00:00Z')), false, 'noon');
  assert.equal(supperTime(Date.parse('2026-12-02T20:30:00Z')), true, 'half four in the morning');
  const places = [
    { id: 'a', name: 'Restoran Shut', distance: 100, hours: 'shut' },
    { id: 'b', name: 'Kedai Kopi Closing', distance: 200, hours: 'closing' },
    { id: 'c', name: 'Restoran Pelita', distance: 900, hours: 'always' },
    { id: 'd', name: 'Restoran Ali Maju', cuisine: 'indian_muslim', distance: 300 },
    { id: 'e', name: 'Kafe Senyap', distance: 150 },
    { id: 'f', name: 'Warung Said', distance: 700 },
    { id: 'g', name: 'Burger Malam', distance: 400, hours: 'late' },
  ];
  const lines = { shut: { kind: 'shut' }, closing: { kind: 'closing', closes: NIGHT + 10 * min }, always: { kind: 'always' }, late: { kind: 'open', closes: NIGHT + 3 * 3600e3 } };
  const said = { f: [{ open: true, at: NIGHT - 30 * min }] };
  const picks = supperPicks(places, { now: NIGHT, lineOf: (p) => lines[p.hours] || null, saidOf: (p) => said[p.id] || [] });
  assert.deepEqual(picks.map((p) => [p.id, p.supper]), [['g', 'hours'], ['c', 'hours'], ['f', 'people'], ['d', 'usually']]);
  assert.ok(lateKind({ name: 'Restoran Nasi Kandar Pelita' }));
  assert.ok(lateKind({ name: 'Kedai Makan 24 Jam' }));
  assert.ok(!lateKind({ name: 'Kafe Senyap', cuisine: 'coffee_shop' }));
});

test('pasar malam any night: which markets are on Friday night, asked on Wednesday', () => {
  assert.equal(weekdayNow(NIGHT), 3);
  const fri = eveningOf(5, NIGHT);
  assert.equal(new Date(fri).toISOString(), '2026-12-04T11:00:00.000Z', '7 pm on Friday, Malaysia time');
  assert.equal(eveningOf(3, NIGHT), Date.parse('2026-12-02T11:00:00Z'), 'tonight');
  assert.equal(eveningOf(2, NIGHT), Date.parse('2026-12-08T11:00:00Z'), 'next Tuesday');
  const markets = [
    { id: 'wed', name: 'Pasar Malam Rabu', hours: 'We 17:00-22:00' },
    { id: 'fri', name: 'Pasar Malam Jumaat', hours: 'Fr 17:00-23:00' },
  ];
  const fns = { parseHours, isOpenAt };
  assert.deepEqual(marketsTonight(markets, NIGHT, fns).filter((p) => p.market.tonight).map((p) => p.id), ['wed']);
  assert.deepEqual(marketsTonight(markets, fri, fns).filter((p) => p.market.tonight).map((p) => p.id), ['fri']);
});

test('no pork, no lard: its own kind, not halal, shown only when asked for, after the halal ones', () => {
  assert.equal(halalOf({ name: 'Restoran Hock Seng (No Pork No Lard)' }), 'porkfree', 'not taken for a pork place by the word "pork"');
  assert.equal(halalOf({ name: 'Dim Sum Kitchen', tags: { description: 'Pork-free, no lard' } }), 'porkfree');
  assert.equal(halalOf({ name: '好味茶餐室 无猪肉' }), 'porkfree');
  assert.equal(halalOf({ name: 'Wong Kok', tags: { 'diet:pork': 'no' } }), 'porkfree');
  assert.equal(halalOf({ name: 'Restoran Ah Seng', tags: { 'diet:halal': 'yes', description: 'no pork' } }), 'yes', 'marked halal stays halal');
  assert.equal(halalOf({ name: 'Bak Kut Teh Klang' }), 'no');
  const list = [{ id: 1, halal: 'porkfree' }, { id: 2, halal: 'likely' }, { id: 3, halal: 'yes' }, { id: 4, halal: null }];
  assert.deepEqual(halalFirst(list).shown.map((p) => p.id), [3, 2]);
  assert.deepEqual(halalFirst(list, { porkFree: true }).shown.map((p) => p.id), [3, 2, 1]);
});
