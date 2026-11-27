import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highestWaves, isBeach, marineUrl, seaState, tideAt, tideTurns } from '../js/marine.js';
import { LORRY_BANS, lorryBan, monsoonIsland, monsoonMonths } from '../js/seasons.js';

const at = (iso) => Date.parse(iso);

test('the sea in words, by the Douglas scale', () => {
  assert.equal(seaState(0.3), 'smooth');
  assert.equal(seaState(0.8), 'slight');
  assert.equal(seaState(1.8), 'moderate');
  assert.equal(seaState(2.8), 'rough');
  assert.equal(seaState(4.5), 'veryRough');
  assert.equal(seaState(null), null);
});

test('the marine forecast asked for several places at once, and the highest waves while you\'re on the water', () => {
  const url = new URL(marineUrl([{ lng: 102.65, lat: 5.867 }, { lng: 104.0, lat: 2.62 }], 'wave_height'));
  assert.equal(url.host, 'marine-api.open-meteo.com');
  assert.equal(url.searchParams.get('latitude'), '5.867,2.620');
  assert.equal(url.searchParams.get('longitude'), '102.650,104.000');
  assert.equal(url.searchParams.get('timeformat'), 'unixtime');
  const t0 = at('2026-11-27T10:00:00+08:00') / 1000;
  const time = [0, 1, 2, 3, 4].map((h) => t0 + h * 3600);
  const json = [{ hourly: { time, wave_height: [1.0, 2.6, 1.1, 3.9, 0.4] } }, { hourly: { time, wave_height: [0.2, 0.3, null, 0.5, 0.6] } }];
  // From 10:30 to 12:30: the hours of 10, 11 and 12.
  assert.deepEqual(highestWaves(json, t0 * 1000 + 1800e3, t0 * 1000 + 9000e3), [2.6, 0.3]);
  assert.deepEqual(highestWaves({ hourly: { time, wave_height: [null, null, null, null, null] } }, t0 * 1000, t0 * 1000 + 3600e3), [null]);
});

test('the tide\'s turns from the sea\'s level, between the hours', () => {
  const noon = at('2026-11-27T12:00:00+08:00') / 1000;
  const time = Array.from({ length: 30 }, (_, i) => noon - 3 * 3600 + i * 3600);
  const level = time.map((x) => Math.cos(((x - noon) / (12.42 * 3600)) * 2 * Math.PI));
  const turns = tideTurns({ hourly: { time, sea_level_height_msl: level } });
  assert.deepEqual(turns.map((x) => x.kind), ['high', 'low', 'high', 'low', 'high']);
  assert.ok(Math.abs(turns[0].at - noon * 1000) < 3 * 60e3, 'high water at noon, within minutes');
  assert.ok(Math.abs(turns[1].at - (noon + 6.21 * 3600) * 1000) < 10 * 60e3, 'low water six hours on');
  assert.equal(tideAt(turns, at('2026-11-27T14:00:00+08:00')), 'falling');
  assert.equal(tideAt(turns, at('2026-11-27T20:00:00+08:00')), 'rising');
  assert.equal(tideAt([], Date.now()), null);
});

test('a beach is one the search or the map says is', () => {
  assert.equal(isBeach({ kind: ['beach', 'natural'] }), true);
  assert.equal(isBeach({ kind: 'beach' }), true);
  // Pantai Dalam is a part of Kuala Lumpur.
  assert.equal(isBeach({ name: 'Pantai Dalam', kind: ['suburb', 'place'] }), false);
  assert.equal(isBeach(null), false);
});

test('the monsoon at Terengganu\'s islands, from October to February', () => {
  const perhentian = { lng: 102.752, lat: 5.903 };
  const tioman = { lng: 104.16, lat: 2.819 };
  assert.equal(monsoonMonths(at('2026-10-01T00:30:00+08:00')), true);
  assert.equal(monsoonMonths(at('2027-02-28T23:00:00+08:00')), true);
  assert.equal(monsoonMonths(at('2027-03-01T00:30:00+08:00')), false);
  assert.equal(monsoonIsland([tioman, perhentian], at('2026-11-27T10:00:00+08:00')), 'Perhentian');
  assert.equal(monsoonIsland([perhentian], at('2027-06-01T10:00:00+08:00')), null);
  assert.equal(monsoonIsland([tioman], at('2026-11-27T10:00:00+08:00')), null);
  assert.equal(monsoonIsland([{ lng: 103.02, lat: 5.77 }], at('2026-12-01T10:00:00+08:00')), 'Redang');
});

test('lorries off the roads on the days announced, by Malaysian time', () => {
  assert.equal(lorryBan(at('2026-03-19T00:10:00+08:00'))?.festival, 'raya');
  assert.equal(lorryBan(at('2026-02-21T23:50:00+08:00'))?.festival, 'cny');
  assert.equal(lorryBan(at('2026-03-21T12:00:00+08:00')), null, 'not on Hari Raya itself');
  for (const b of LORRY_BANS) {
    assert.match(b.source, /^https:\/\//);
    for (const d of b.days) assert.match(d, /^\d{4}-\d\d-\d\d$/);
  }
});
