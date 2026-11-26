import { test } from 'node:test';
import assert from 'node:assert/strict';
import { descentsOn, descentAhead, isLong } from '../js/hills.js';

// A route of `heights`, one every 100 m, all on one road.
const route = (heights, street = 'Jalan Genting') => ({
  length: (heights.length - 1) * 100,
  heights,
  maneuvers: [{ beginDist: 0, street_names: [street] }, { beginDist: (heights.length - 1) * 100, type: 4 }],
});
const flat = (n, at) => Array(n).fill(at);
const slope = (n, from, to) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 1)) / n);

test('Genting: 1,200 m down in about 17 km is said, where it starts and ends, on which road', () => {
  const h = [...flat(20, 1700), ...slope(170, 1700, 500), ...flat(20, 500)];
  const [d, more] = descentsOn(route(h));
  assert.equal(more, undefined);
  assert.ok(Math.abs(d.drop - 1200) < 40, String(d.drop));
  assert.ok(Math.abs(d.from - 1900) < 400, String(d.from));
  assert.ok(Math.abs(d.to - 18900) < 400, String(d.to));
  assert.ok(d.grade > 0.06 && d.grade < 0.08, String(d.grade));
  assert.equal(d.road, 'Jalan Genting');
});

test('the way up isn\'t a way down; a gentle slope or a short dip isn\'t either', () => {
  assert.deepEqual(descentsOn(route([...flat(10, 100), ...slope(150, 100, 1300)])), []);
  // 200 m down over 20 km: 1%.
  assert.deepEqual(descentsOn(route([...flat(10, 300), ...slope(200, 300, 100)])), []);
  // 150 m down at 10%: steep, but not long.
  assert.deepEqual(descentsOn(route([...flat(10, 300), ...slope(15, 300, 150), ...flat(10, 150)])), []);
});

test('small rises on the way down (a bridge, a bump in the map\'s heights) don\'t split it', () => {
  const h = [...flat(5, 1000), ...slope(40, 1000, 800), 820, 815, ...slope(40, 800, 600), ...flat(5, 600)];
  const list = descentsOn(route(h));
  assert.equal(list.length, 1);
  assert.ok(list[0].drop > 380);
});

test('down, a real climb, then down again: two ways down', () => {
  const h = [...flat(5, 1000), ...slope(60, 1000, 700), ...slope(20, 700, 800), ...slope(60, 800, 500), ...flat(5, 500)];
  const list = descentsOn(route(h));
  assert.equal(list.length, 2);
  assert.ok(list[0].to < list[1].from);
});

test('a very long way down at only 2–3% still heats the brakes', () => {
  assert.equal(isLong(1300, 0.023), true);
  assert.equal(isLong(300, 0.023), false);
  assert.equal(isLong(260, 0.05), true);
  const h = [...flat(5, 1400), ...slope(550, 1400, 100), ...flat(5, 100)];
  assert.equal(descentsOn(route(h)).length, 1);
});

test('no heights, no hills', () => {
  assert.deepEqual(descentsOn({ length: 1000, heights: null }), []);
  assert.deepEqual(descentsOn({ length: 1000, heights: [1, null, 3] }), []);
});

test('said 600 m before it starts, and in its first kilometre; not before or after', () => {
  const list = [{ from: 5000, to: 20000 }];
  assert.equal(descentAhead(list, 4000), null);
  assert.equal(descentAhead(list, 4500).ahead, 500);
  assert.equal(descentAhead(list, 5800).ahead, -800);
  assert.equal(descentAhead(list, 6500), null);
  assert.equal(descentAhead(list, 21000), null);
});
