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

import {
  BADGES, LAWAN, POINTS, emptyPass, gems, lawanOf, localDay, longestStreak, makanYear, newBadges, passStats, roomPlaces, roomResult,
  saidPoints, shakeWatcher, spinPick, spinPool, stamp, streakOf, topMove, topSet,
} from '../js/food.js';

const sureBy = (levels) => (p) => ({ level: levels[p.id] || 'unknown' });

test('makan apa?: picked from those not known shut, only the open ones if there are a few, not the same twice running', () => {
  const places = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  assert.deepEqual(spinPool(places, sureBy({ a: 'shut', b: 'doubt' })).map((p) => p.id), ['c', 'd', 'e']);
  assert.deepEqual(spinPool(places, sureBy({ a: 'open', b: 'maybe', c: 'open', d: 'shut' })).map((p) => p.id), ['a', 'b', 'c']);
  assert.equal(spinPick([{ id: 'x' }, { id: 'y' }], { rand: () => 0, not: 'x' }).id, 'y');
  assert.equal(spinPick([{ id: 'x' }], { rand: () => 0.9, not: 'x' }).id, 'x', 'only one: that one');
  assert.equal(spinPick([], {}), null);
});

test('a shake: two hard swings within a moment, then a rest', () => {
  const shook = shakeWatcher();
  assert.equal(shook({ x: 3, y: 1, z: 0 }, 0), false, 'gentle');
  assert.equal(shook({ x: 18, y: 0, z: 0 }, 100), false, 'one swing');
  assert.equal(shook({ x: -17, y: 2, z: 0 }, 400), true, 'and another');
  assert.equal(shook({ x: 18, y: 0, z: 0 }, 900), false, 'resting');
  assert.equal(shook({ x: 18, y: 0, z: 0 }, 1300), false);
  // With gravity in it: only what's beyond gravity counts.
  const g = shakeWatcher();
  assert.equal(g({ x: 0, y: 0, z: 9.8 }, 0, { gravity: true }), false);
  assert.equal(g({ x: 0, y: 0, z: 9.8 }, 300, { gravity: true }), false, 'lying still');
  assert.equal(g({ x: 25, y: 5, z: 9.8 }, 2000, { gravity: true }), false);
  assert.equal(g({ x: -25, y: 5, z: 9.8 }, 2300, { gravity: true }), true);
});

test('hidden gems: places of their own with their cooking known, that you haven\'t been to, nearest first', () => {
  const places = [
    { id: 'n/1', name: "McDonald's", kind: 'fast_food', cuisine: 'burger', distance: 100 },
    { id: 'n/2', name: 'Restoran Kak Yah', kind: 'restaurant', cuisine: 'malay', distance: 800 },
    { id: 'n/3', name: 'Kedai Tanpa Apa', kind: 'restaurant', distance: 50 },
    { id: 'n/4', name: 'Kopitiam Lama', kind: 'cafe', detail: 3, distance: 300 },
    { id: 'n/5', name: 'Secret Recipe', kind: 'cafe', cuisine: 'cake', distance: 200 },
    { id: 'n/6', name: 'Warung Dah Pergi', kind: 'restaurant', cuisine: 'malay', distance: 20 },
  ];
  const chain = (p) => /secret recipe|mcdonald/i.test(p.name);
  assert.deepEqual(gems(places, { tried: new Set(['n/6']), keyOf: (p) => p.id, chain }).map((p) => p.id), ['n/4', 'n/2']);
});

test('where we makan?: up to eight not known shut; the most wanted first, the first offered if even', () => {
  const places = Array.from({ length: 11 }, (_, i) => ({ id: `p${i}` }));
  const offered = roomPlaces(places, sureBy({ p0: 'shut', p1: 'doubt' }));
  assert.deepEqual(offered.map((p) => p.id), ['p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']);
  const r = roomResult({ places: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], tally: { a: 1, b: 3, c: 3 }, voters: 4 });
  assert.deepEqual(r.ranked.map((x) => [x.place.key, x.yes]), [['b', 3], ['c', 3], ['a', 1]]);
  assert.equal(r.winner.place.key, 'b');
  assert.equal(roomResult({ places: [{ key: 'a' }], tally: { a: 0 }, voters: 0 }).winner, null);
});

const at = (iso) => Date.parse(iso);

test('the food passport: a stamp a place a day, more for a first visit; points for "Dah buka?" once a place in six hours', () => {
  let pass = emptyPass();
  const kopi = { name: 'Kopitiam Lama', lng: 101.7, lat: 3.15, cuisine: 'coffee_shop', kind: 'cafe' };
  let r = stamp(pass, kopi, { key: 'n/4', at: at('2026-12-01T01:00:00Z'), state: 'Selangor' });
  assert.deepEqual([r.fresh, r.earned], [true, POINTS.first]);
  pass = r.pass;
  r = stamp(pass, kopi, { key: 'n/4', at: at('2026-12-01T05:00:00Z') });
  assert.deepEqual([r.again, r.earned], [true, 0], 'once a day');
  r = stamp(r.pass, kopi, { key: 'n/4', at: at('2026-12-02T01:00:00Z') });
  assert.deepEqual([r.fresh, r.earned, r.pass.places['n/4'].visits, r.pass.places['n/4'].state], [false, POINTS.again, 2, 'Selangor']);
  pass = r.pass;
  let s = saidPoints(pass, 'n/4', true, at('2026-12-02T02:00:00Z'));
  assert.equal(s.earned, POINTS.said);
  s = saidPoints(s.pass, 'n/4', false, at('2026-12-02T03:00:00Z'));
  assert.equal(s.earned, 0, 'again within six hours: no points');
  assert.equal(s.pass.points, POINTS.first + POINTS.again + POINTS.said);
  assert.equal(localDay(at('2026-12-01T16:30:00Z')), '2026-12-02', 'half past midnight in Malaysia');
});

test('a streak: days in a row with a stamp or a "Dah buka?", up to today or yesterday', () => {
  const day = (d) => ({ k: 'x', at: at(`2026-12-${d}T04:00:00Z`) });
  const pass = { ...emptyPass(), log: [day('01'), day('02')], said: [day('03'), day('05'), day('06'), day('07')] };
  assert.equal(streakOf(pass, at('2026-12-07T10:00:00Z')), 3);
  assert.equal(streakOf(pass, at('2026-12-08T10:00:00Z')), 3, 'today isn\'t over');
  assert.equal(streakOf(pass, at('2026-12-09T10:00:00Z')), 0);
  assert.equal(longestStreak(pass), 3);
  assert.equal(longestStreak({ ...pass, said: [] }), 2);
});

test('badges, each once, kept with when; the stats they come from', () => {
  let pass = emptyPass();
  const add = (i, extra) => { pass = stamp(pass, { name: `P${i}`, lng: 101, lat: 3, ...extra }, { key: `n/${i}`, at: at('2026-12-01T05:00:00Z') + i * 86400e3, state: extra.state }).pass; };
  for (let i = 0; i < 5; i++) add(i, { cuisine: 'indian_muslim', state: i < 3 ? ['Selangor', 'Perak', 'Johor'][i] : 'Selangor' });
  for (let i = 5; i < 10; i++) add(i, { cuisine: ['malay', 'chinese', 'thai', 'japanese', 'korean'][i - 5], kind: i === 9 ? 'marketplace' : 'restaurant' });
  const st = passStats(pass);
  assert.deepEqual([st.places, st.mamak, st.states, st.cuisines, st.markets, st.bestStreak], [10, 5, 3, 6, 1, 10]);
  const r = newBadges(pass, 123);
  assert.deepEqual(r.got.sort(), ['first', 'mamak', 'states', 'ten', 'week'].sort());
  assert.equal(r.pass.badges.mamak, 123);
  assert.deepEqual(newBadges(r.pass).got, [], 'each once');
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
});

test('top makan: in at the bottom, out, up and down, ten at most', () => {
  let pass = emptyPass();
  for (const k of ['a', 'b', 'c']) pass = topSet(pass, k, true);
  pass = topMove(pass, 'c', -1);
  assert.deepEqual(pass.top, ['a', 'c', 'b']);
  assert.deepEqual(topMove(pass, 'a', -1).top, ['a', 'c', 'b'], 'already first');
  pass = topSet(pass, 'a', false);
  assert.deepEqual(pass.top, ['c', 'b']);
  for (let i = 0; i < 20; i++) pass = topSet(pass, `x${i}`, true);
  assert.equal(pass.top.length, 10);
});

test('lawan: a pair a week, in turn, from the hub\'s week', () => {
  assert.deepEqual(lawanOf('2026-W49'), LAWAN[(2026 * 53 + 49) % LAWAN.length]);
  assert.notDeepEqual(lawanOf('2026-W49'), lawanOf('2026-W50'));
  assert.equal(lawanOf('nonsense'), null);
  assert.equal(new Set(LAWAN.flat()).size, LAWAN.length * 2, 'no dish twice');
});

test('your makan year: new places, visits, the most visited, the cooking had most, the latest supper', () => {
  let pass = emptyPass();
  const visit = (key, name, cuisine, iso) => { pass = stamp(pass, { name, lng: 101, lat: 3, cuisine }, { key, at: at(iso), state: 'Selangor' }).pass; };
  visit('n/1', 'Ali Maju', 'indian_muslim', '2026-03-01T04:00:00Z');
  visit('n/1', 'Ali Maju', 'indian_muslim', '2026-03-02T04:00:00Z');
  visit('n/1', 'Ali Maju', 'indian_muslim', '2026-03-09T17:40:00Z');   // 1:40 am
  visit('n/2', 'Kopitiam Lama', 'coffee_shop', '2026-03-03T15:00:00Z'); // 11 pm
  visit('n/3', 'Last Year', 'malay', '2025-12-30T04:00:00Z');
  pass = saidPoints(pass, 'n/2', true, at('2026-05-01T04:00:00Z')).pass;
  const y = makanYear(pass, 2026);
  assert.deepEqual([y.visits, y.places, y.fresh, y.most.name, y.most.times, y.cooking, y.streak, y.states, y.said], [4, 2, 2, 'Ali Maju', 3, 'indian_muslim', 3, 1, 1]);
  assert.equal(y.latest.name, 'Ali Maju', 'half past one is later than eleven');
  assert.equal(makanYear(pass, 2024), null);
});
