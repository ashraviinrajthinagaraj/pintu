// The next buses and trains from a stop: what the server asks Transitous and
// passes back, and how the page shows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/worker.js';
import { departuresAsk, forgetDailyCount, DAILY_LIMIT, pickStop, stopsUrl, timesUrl, trimDepartures, underDailyLimit, TIMES_URLS } from '../server/departures.js';
import { forgetCounts, PER_MINUTE } from '../server/tomtom.js';
import { fetchDepartures, isStop, prepareDepartures, stillToGo, whenLeaves } from '../js/departures.js';
import { masjidJamekStops, masjidJamekTimes } from './helpers/transitous.js';

const PINTU = 'https://ashraviinrajthinagaraj.github.io';
const HOME = 'https://pintu.example.workers.dev';
const q = (o) => new URLSearchParams(o);

test('only a sensible question: a place, to about ten metres, and a short name', () => {
  assert.deepEqual(departuresAsk(q({ lat: '3.149412', lng: '101.696388', name: 'LRT Masjid Jamek' })), { lat: 3.1494, lng: 101.6964, name: 'LRT Masjid Jamek' });
  assert.equal(departuresAsk(q({ lat: '3.1', lng: '101.6', name: 'x'.repeat(200) })).name.length, 80);
  for (const bad of [{}, { lat: '3.1' }, { lat: '91', lng: '101.6' }, { lat: '3.1', lng: '181' }, { lat: '3.1e2', lng: '101' }, { lat: 'https://evil.example', lng: '1' }, { lat: '3.1;', lng: '101.6' }]) {
    assert.equal(departuresAsk(q(bad)), null, JSON.stringify(bad));
  }
  const box = stopsUrl({ lat: 3.1494, lng: 101.6964 });
  assert.equal(box.origin + box.pathname, 'https://api.transitous.org/api/v1/map/stops');
  assert.equal(box.searchParams.get('min'), '3.1469,101.6939');
  assert.equal(box.searchParams.get('max'), '3.1519,101.6989');
  const times = timesUrl(TIMES_URLS[0], 'rail-kl_KJ13', Date.parse('2026-11-23T00:30:00Z'));
  assert.equal(times.origin + times.pathname, 'https://api.transitous.org/api/v6/stoptimes');
  assert.equal(times.searchParams.get('stopId'), 'rail-kl_KJ13');
  assert.equal(times.searchParams.get('time'), '2026-11-23T00:30:00.000Z');
  assert.ok(Number(times.searchParams.get('n')) > 10);
});

test('the stop meant: the one of that name near where it was tapped, or else the nearest', () => {
  const list = masjidJamekStops();
  assert.equal(pickStop(list, { lat: 3.1489, lng: 101.6958, name: 'LRT Masjid Jamek' }).stopId, 'rail-kl_KJ13', 'by name, though a bus stop is nearer');
  assert.equal(pickStop(list, { lat: 3.1472, lng: 101.6969, name: 'Medan Pasar' }).stopId, 'bus-kl_KL108', "a bus stop's code isn't part of its name");
  assert.equal(pickStop(list, { lat: 3.1487, lng: 101.6957, name: '' }).stopId, 'bus-kl_KL1234', 'no name: the nearest');
  assert.equal(pickStop(list, { lat: 3.17, lng: 101.70, name: 'Masjid Jamek' }), null, 'none near');
  assert.equal(pickStop([{ name: 'X', lat: 3.1494, lon: 101.6964 }, null, 'junk'], { lat: 3.1494, lng: 101.6964 }), null, 'one without an id is no use');
  assert.equal(pickStop({ error: 'x' }, { lat: 3.1, lng: 101.6 }), null);
});

test('only what the board shows, in time order', () => {
  const out = trimDepartures(masjidJamekTimes(), masjidJamekStops()[0]);
  assert.deepEqual(out.stop, { name: 'MASJID JAMEK', lat: 3.1494, lon: 101.6964 });
  // The live one is three minutes late: after the Ampang Line's, by when it really leaves.
  assert.deepEqual(out.departures.map((d) => d.toward), ['SENTUL TIMUR', 'GOMBAK', 'HAB PASAR SENI', 'PUTRA HEIGHTS', 'GOMBAK']);
  const first = out.departures[1];
  assert.deepEqual(first, {
    at: '2026-11-23T00:35:00Z', planned: '2026-11-23T00:32:00Z', track: '2', live: true, cancelled: undefined,
    mode: 'SUBWAY', name: 'KJL', long: '', colour: 'd50032', text: 'ffffff', agency: 'rapidrail', toward: 'GOMBAK',
  });
  assert.equal(out.departures[2].cancelled, true);
  assert.equal(JSON.stringify(out).includes('stop_times'), false, 'nothing about where it came from inside Transitous');
  assert.equal(JSON.stringify(out).includes('Cursor'), false);
  assert.deepEqual(trimDepartures({}, null), { stop: null, departures: [] });
});

test('no more than the daily share is asked for', () => {
  forgetDailyCount();
  const day = Date.parse('2026-11-23T03:00:00Z');
  for (let i = 0; i < DAILY_LIMIT; i++) assert.ok(underDailyLimit(day));
  assert.equal(underDailyLimit(day), false);
  assert.ok(underDailyLimit(day + 86400000));
  forgetDailyCount();
});

function internet(answer) {
  const asked = [];
  globalThis.fetch = async (url, init = {}) => {
    asked.push({ url: String(url), init });
    return answer(String(url));
  };
  return asked;
}
const ask = (path, { origin = PINTU, ip = '1.2.3.4' } = {}) => worker.fetch(new Request(`${HOME}${path}`, { headers: { ...(origin ? { origin } : {}), 'cf-connecting-ip': ip } }));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('/departures: finds the stop, asks for its times as Pintu, and answers the page with the board', async () => {
  forgetCounts();
  forgetDailyCount();
  const asked = internet((url) => (url.includes('/map/stops') ? json(masjidJamekStops()) : json(masjidJamekTimes())));
  const res = await ask('/departures?lat=3.14941&lng=101.69639&name=LRT%20Masjid%20Jamek&v=0.10.39');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), PINTU);
  const body = await res.json();
  assert.equal(body.stop.name, 'MASJID JAMEK');
  assert.equal(body.departures.length, 5);
  assert.equal(asked.length, 2);
  assert.match(asked[0].url, /^https:\/\/api\.transitous\.org\/api\/v1\/map\/stops\?min=/);
  assert.match(asked[1].url, /^https:\/\/api\.transitous\.org\/api\/v6\/stoptimes\?stopId=rail-kl_KJ13&/);
  for (const a of asked) {
    assert.equal(a.init.headers['user-agent'], 'Pintu/0.10.39 (+https://github.com/ashraviinrajthinagaraj/pintu)');
    assert.equal(JSON.stringify(a.init.headers).includes('@'), false, 'no email address');
  }
  assert.equal(asked[0].init.cf.cacheTtl, 86400, 'stops are kept a day');
  assert.equal(asked[1].init.cf.cacheTtl, 30, 'times half a minute');

  // An older Transitous without the newest version.
  const older = internet((url) => (url.includes('/map/stops') ? json(masjidJamekStops()) : url.includes('/v6/') ? json({}, 404) : json(masjidJamekTimes())));
  assert.equal((await (await ask('/departures?lat=3.1494&lng=101.6964')).json()).departures.length, 5);
  assert.match(older[2].url, /\/api\/v5\/stoptimes\?/);

  // No stop there: an empty board, not an error.
  internet(() => json([]));
  assert.deepEqual(await (await ask('/departures?lat=3.2&lng=101.8')).json(), { stop: null, departures: [] });

  // Transitous busy, or down.
  internet(() => json({}, 429));
  assert.equal((await ask('/departures?lat=3.1494&lng=101.6964')).status, 429);
  internet(() => json({}, 500));
  assert.equal((await ask('/departures?lat=3.1494&lng=101.6964')).status, 502);
  internet(() => { throw new Error('down'); });
  assert.equal((await ask('/departures?lat=3.1494&lng=101.6964')).status, 502);

  // Nonsense, other pages, and too many at once.
  assert.equal((await ask('/departures?lat=x&lng=101')).status, 400);
  assert.equal((await ask('/departures?lat=3.1&lng=101.6', { origin: 'https://evil.example' })).status, 403);
  forgetCounts();
  internet((url) => (url.includes('/map/stops') ? json(masjidJamekStops()) : json(masjidJamekTimes())));
  for (let i = 0; i < PER_MINUTE.departures; i++) assert.equal((await ask('/departures?lat=3.1494&lng=101.6964', { ip: '9.9.9.9' })).status, 200);
  assert.equal((await ask('/departures?lat=3.1494&lng=101.6964', { ip: '9.9.9.9' })).status, 429);
  forgetCounts();
  forgetDailyCount();
});

test('stops and stations are known by their kind on the map, or by their name', () => {
  assert.ok(isStop({ name: 'Masjid Jamek', kind: ['station', 'railway'], lat: 3.1, lng: 101.6 }));
  assert.ok(isStop({ name: 'Medan Pasar', kind: ['bus_stop', 'bus'], lat: 3.1, lng: 101.6 }));
  assert.ok(isStop({ name: 'LRT Pasar Seni', lat: 3.1, lng: 101.6 }));
  assert.ok(isStop({ name: 'Stesen KTM Kajang', lat: 3.1, lng: 101.6 }));
  assert.ok(isStop({ name: 'Terminal Bersepadu Selatan', lat: 3.1, lng: 101.6 }));
  assert.equal(isStop({ name: 'Suria KLCC', kind: ['mall'], lat: 3.1, lng: 101.6 }), false);
  assert.equal(isStop({ name: 'Petronas Twin Towers', lat: 3.1, lng: 101.6 }), false);
  assert.equal(isStop({ name: 'LRT', isCar: true, lat: 3.1, lng: 101.6 }), false);
  assert.equal(isStop({ name: 'LRT Pasar Seni' }), false, 'nowhere');
});

test('the board made ready: names as people say them, line colours, how late, and what is still to go', () => {
  const now = Date.parse('2026-11-23T00:30:00Z');
  const { stop, list } = prepareDepartures(trimDepartures(masjidJamekTimes(), masjidJamekStops()[0]));
  assert.deepEqual(stop, { name: 'Masjid Jamek', lat: 3.1494, lng: 101.6964 });
  assert.deepEqual(list.map((d) => d.toward), ['Sentul Timur', 'Gombak', 'Hab Pasar Seni', 'Putra Heights', 'Gombak']);
  assert.equal(list[1].kind, 'metro');
  assert.equal(list[1].colour, '#D50032');
  assert.equal(list[1].text, '#FFFFFF');
  assert.equal(list[1].late, 180);
  assert.equal(list[1].track, '2');
  assert.equal(list[0].colour, '#E57200');
  assert.equal(list[0].late, null, 'not live: not said');
  assert.equal(list[2].kind, 'bus');
  assert.equal(list[2].colour, '#1565C0', "a bus with no colour of its own");
  assert.equal(list[2].cancelled, true);
  assert.deepEqual(whenLeaves(now + 20000, now), ['now', 0]);
  assert.deepEqual(whenLeaves(now + 5 * 60000 + 10000, now), ['min', 5]);
  assert.deepEqual(whenLeaves(now + 75 * 60000, now), ['clock', now + 75 * 60000]);
  assert.equal(stillToGo(list, now + 6 * 60000).length, 3, 'gone once left, after half a minute');
});

test('asked of the server: where the stop is and its name; offline and busy told apart', async () => {
  const asked = [];
  const out = await fetchDepartures({
    server: 'https://s.example', lat: 3.149412, lng: 101.696388, name: 'LRT Masjid Jamek', version: '0.10.39',
    fetchImpl: async (url) => { asked.push(url); return json(trimDepartures(masjidJamekTimes(), masjidJamekStops()[0])); },
  });
  assert.equal(asked[0], 'https://s.example/departures?lat=3.14941&lng=101.69639&name=LRT+Masjid+Jamek&v=0.10.39');
  assert.equal(out.list.length, 5);
  await assert.rejects(fetchDepartures({ server: 'https://s.example', lat: 3, lng: 101, fetchImpl: async () => { throw new TypeError('x'); } }), { code: 'offline' });
  await assert.rejects(fetchDepartures({ server: 'https://s.example', lat: 3, lng: 101, fetchImpl: async () => json({}, 429) }), { code: 'busy' });
  await assert.rejects(fetchDepartures({ server: 'https://s.example', lat: 3, lng: 101, fetchImpl: async () => json({}, 502) }), { code: 'unavailable' });
  await assert.rejects(fetchDepartures({ server: '', lat: 3, lng: 101 }), { code: 'unavailable' });
});
