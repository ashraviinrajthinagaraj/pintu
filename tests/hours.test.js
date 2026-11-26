import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHours, isOpenAt, closesAfter, opensAfter, atArrival, hoursQuery, pickHours, kindOf, parseOthers, openOnes } from '../js/hours.js';

// 25 November 2026 is a Wednesday.
const at = (day, h, m = 0) => new Date(2026, 10, day, h, m).getTime();
const WED = 25, THU = 26, FRI = 27, SAT = 28, SUN = 29, MON = 30;

test('the usual hours are read, day by day', () => {
  const h = parseHours('Mo-Fr 09:00-18:00; Sa 09:00-13:00; Su off');
  assert.equal(isOpenAt(h, at(WED, 10)), true);
  assert.equal(isOpenAt(h, at(WED, 18)), false);
  assert.equal(isOpenAt(h, at(WED, 8, 59)), false);
  assert.equal(isOpenAt(h, at(SAT, 12, 30)), true);
  assert.equal(isOpenAt(h, at(SAT, 13, 30)), false);
  assert.equal(isOpenAt(h, at(SUN, 12)), false);
});

test('a later rule replaces an earlier one for its days: closed on Friday until after Friday prayers', () => {
  const h = parseHours('Mo-Su 10:00-22:00; Fr 14:30-22:00');
  assert.equal(isOpenAt(h, at(THU, 13)), true);
  assert.equal(isOpenAt(h, at(FRI, 13)), false);
  assert.equal(opensAfter(h, at(FRI, 13)), at(FRI, 14, 30));
});

test('lunch breaks, comma lists, additional rules and wrapping day ranges', () => {
  const lunch = parseHours('Mo-Fr 09:00-12:30,14:00-17:00');
  assert.equal(isOpenAt(lunch, at(WED, 13)), false);
  assert.equal(opensAfter(lunch, at(WED, 13)), at(WED, 14));
  const more = parseHours('Mo-Fr 08:00-17:00, Sa 08:00-12:00');
  assert.equal(isOpenAt(more, at(SAT, 9)), true);
  assert.equal(isOpenAt(more, at(SUN, 9)), false);
  const wrap = parseHours('Fr-Mo 18:00-23:00');
  assert.equal(isOpenAt(wrap, at(SUN, 19)), true);
  assert.equal(isOpenAt(wrap, at(MON, 19)), true);
  assert.equal(isOpenAt(wrap, at(WED, 19)), false);
  const list = parseHours('Mo,We,Fr 10:00-16:00');
  assert.equal(isOpenAt(list, at(WED, 11)), true);
  assert.equal(isOpenAt(list, at(THU, 11)), false);
});

test('past midnight runs into the next day, and 24/7 never closes', () => {
  const late = parseHours('Mo-Su 18:00-02:00');
  assert.equal(isOpenAt(late, at(THU, 1, 30)), true);
  assert.equal(isOpenAt(late, at(THU, 2, 30)), false);
  assert.equal(closesAfter(late, at(WED, 23)), at(THU, 2));
  const always = parseHours('24/7');
  assert.equal(isOpenAt(always, at(SUN, 4)), true);
  assert.equal(closesAfter(always, at(SUN, 4)), null);
  assert.equal(closesAfter(parseHours('Mo-Su 00:00-24:00'), at(SUN, 4)), null);
});

test('everyday spellings: times alone, "Mon-Fri", "9:00", a colon after the days, and en dashes', () => {
  assert.equal(isOpenAt(parseHours('10:00-22:00'), at(SUN, 21)), true);
  assert.equal(isOpenAt(parseHours('Mon-Fri 9:00-17:00'), at(FRI, 16)), true);
  assert.equal(isOpenAt(parseHours('Mo-Fr: 09:00-17:00'), at(FRI, 16)), true);
  assert.equal(isOpenAt(parseHours('Mo–Fr 09:00–17:00'), at(SAT, 10)), false);
});

test('what can\'t be read is unknown, never a guess', () => {
  for (const text of ['sunrise-sunset', 'Jan-Mar Mo-Fr 09:00-17:00', 'Mo-Fr 09:00-17:00 "by appointment"', 'Mo-Fr 17:00+', 'Mo-Fr', 'whenever', 'PH off', '', null, 'Mo-Fr 09:00-17:00 || "call"']) {
    assert.equal(parseHours(text), null, String(text));
  }
  assert.equal(isOpenAt(null, at(WED, 10)), null);
  assert.equal(atArrival(null, at(WED, 10)), null);
});

test('public holidays: their own rules, on a day said to be one', () => {
  const h = parseHours('Mo-Fr 09:00-17:00; Sa,PH 09:00-13:00; Su off');
  assert.equal(isOpenAt(h, at(SAT, 12)), true);
  assert.equal(isOpenAt(h, at(SUN, 12)), false);
  // Wednesday, a holiday: Saturday's hours.
  const holiday = (ms) => new Date(ms).getDate() === WED;
  assert.equal(isOpenAt(h, at(WED, 15)), true);
  assert.equal(isOpenAt(h, at(WED, 15), holiday), false);
  assert.equal(isOpenAt(h, at(WED, 12), holiday), true);
  assert.deepEqual(atArrival(h, at(WED, 14), holiday), { state: 'shut', opens: at(THU, 9) });
  // Closed on holidays; the next day as usual.
  const shut = parseHours('Mo-Su 10:00-22:00; PH off');
  assert.equal(isOpenAt(shut, at(WED, 12), holiday), false);
  assert.equal(opensAfter(shut, at(WED, 12), holiday), at(THU, 10));
  assert.equal(isOpenAt(shut, at(WED, 12)), true, 'not known to be a holiday: as usual');
});

test('at arrival: shut (with when it opens), closing soon, or open', () => {
  const h = parseHours('Mo-Sa 09:00-22:00');
  assert.deepEqual(atArrival(h, at(WED, 22, 15)), { state: 'shut', opens: at(THU, 9) });
  assert.deepEqual(atArrival(h, at(SAT, 22, 15)), { state: 'shut', opens: at(MON, 9) });
  assert.deepEqual(atArrival(h, at(WED, 21, 40)), { state: 'closing', closes: at(WED, 22) });
  assert.deepEqual(atArrival(h, at(WED, 20)), { state: 'open', closes: at(WED, 22) });
});

test('asking OpenStreetMap: by id when known, else by name nearby; the name has to match', () => {
  assert.match(hoursQuery({ osm: 'node/123', name: 'X', lat: 3, lng: 101 }), /node\(123\);out tags center;/);
  assert.match(hoursQuery({ id: 'way/77', name: 'X', lat: 3, lng: 101 }), /way\(77\)/);
  assert.match(hoursQuery({ name: 'Watsons', lat: 3.1, lng: 101.6 }), /around:80,3\.10000,101\.60000\)\["name"\]\["opening_hours"\]/);
  assert.equal(hoursQuery({ lat: 3, lng: 101 }), null);
  const json = { elements: [
    { type: 'node', id: 1, tags: { name: 'Kedai Lain', opening_hours: '24/7', shop: 'convenience' } },
    { type: 'node', id: 2, tags: { name: 'Watsons Mid Valley', opening_hours: 'Mo-Su 10:00-22:00', shop: 'chemist' } },
  ] };
  const got = pickHours(json, { name: 'Watsons', lat: 3.1, lng: 101.6 });
  assert.equal(got.id, 'node/2');
  assert.deepEqual(got.kind, { key: 'shop', value: 'chemist' });
  assert.equal(pickHours(json, { name: 'Guardian', lat: 3.1, lng: 101.6 }), null);
  assert.equal(pickHours({ elements: [{ type: 'node', id: 9, tags: { name: 'A', opening_hours: 'sunrise-sunset' } }] }, { osm: 'node/9' }), null);
});

test('only kinds where another one will do', () => {
  assert.deepEqual(kindOf({ amenity: 'pharmacy' }), { key: 'amenity', value: 'pharmacy' });
  assert.deepEqual(kindOf({ shop: 'hardware' }), { key: 'shop', value: 'hardware' });
  assert.equal(kindOf({ amenity: 'school' }), null);
  assert.equal(kindOf({ amenity: 'hospital' }), null);
  assert.equal(kindOf({ office: 'company' }), null);
});

test('others: open when you\'d get there, quickest first, not the place itself', () => {
  const json = { elements: [
    { type: 'node', id: 2, lat: 3.1, lon: 101.6, tags: { name: 'The same one', opening_hours: 'Mo-Su 09:00-22:00' } },
    { type: 'node', id: 3, lat: 3.11, lon: 101.6, tags: { name: 'Late', opening_hours: 'Mo-Su 09:00-24:00' } },
    { type: 'way', id: 4, center: { lat: 3.12, lon: 101.6 }, tags: { name: 'All night', opening_hours: '24/7' } },
    { type: 'node', id: 5, lat: 3.13, lon: 101.6, tags: { name: 'Shut', opening_hours: 'Mo-Su 09:00-21:00' } },
    { type: 'node', id: 6, lat: 3.14, lon: 101.6, tags: { name: 'Closing', opening_hours: 'Mo-Su 09:00-22:15' } },
    { type: 'node', id: 7, lat: 3.15, lon: 101.6, tags: { name: 'Unknown', opening_hours: 'by appointment' } },
  ] };
  const others = parseOthers(json, 'node/2');
  assert.deepEqual(others.map((p) => p.name), ['Late', 'All night', 'Shut', 'Closing']);
  const leave = at(WED, 21, 50);
  const open = openOnes(others, [900, 600, 300, 300], leave);
  assert.deepEqual(open.map((p) => p.name), ['All night', 'Late']);
  assert.equal(open[1].arrive, at(WED, 22, 5));
});
