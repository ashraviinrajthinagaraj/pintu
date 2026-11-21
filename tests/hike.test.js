// Hiking: trail times by slope, the climb's shape, daylight, and the record of a hike.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HikeLog, climbLeft, darkness, heightAt, hikeSeconds, profileOf, profileShape, profileStats, retimeForHiking, sunTimes, toblerKph } from '../js/hike.js';
import { Ground, terrarium } from '../js/terrain.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} is not within ${tol} of ${b}`);

test('Tobler: 5 km/h on the flat, quickest gently downhill, slow up a steep hill', () => {
  near(toblerKph(0), 5.04, 0.01);
  near(toblerKph(-0.05), 6, 1e-9);
  assert.ok(toblerKph(0.3) < 2.2);
  assert.ok(toblerKph(-0.3) > toblerKph(0.3));
});

// 2 km: 1 km of flat, then 1 km climbing 300 m, heights every 100 m.
const flatThenUp = () => {
  const heights = [];
  for (let i = 0; i <= 10; i++) heights.push(100);
  for (let i = 1; i <= 10; i++) heights.push(100 + i * 30);
  return heights;
};

test('a profile: heights along the way, the time by slope, and the climb left', () => {
  const route = { length: 2000, heights: flatThenUp() };
  const p = profileOf(route);
  assert.equal(p.step, 100);
  assert.equal(heightAt(p, 1500), 250);
  assert.equal(heightAt(p, 5000), 400, 'past the end is the end');
  const flat = hikeSeconds(p, 0, 1000), up = hikeSeconds(p, 1000, 2000);
  near(flat, 714, 2, 'a kilometre on the flat, about 12 minutes');
  assert.ok(up > flat * 2, 'the climb takes far longer');
  near(hikeSeconds(p, 0, 2000), flat + up, 1e-6);
  near(hikeSeconds(p, 950, 1050), hikeSeconds(p, 950, 1000) + hikeSeconds(p, 1000, 1050), 1e-6, 'split anywhere');
  assert.equal(climbLeft(p, 0), 300);
  assert.equal(climbLeft(p, 1500), 150);
  assert.deepEqual(profileStats(p), { up: 300, down: 0, top: 400, bottom: 100, topAt: 2000 });
  assert.equal(profileOf({ length: 2000, heights: [1] }), null);
  assert.equal(profileOf({ length: 2000 }), null);
});

test('a walk retimed as a hike: each stretch by its slope, and the total with it', () => {
  const route = {
    length: 2000, heights: flatThenUp(), time: 1440,
    maneuvers: [{ beginDist: 0, time: 720 }, { beginDist: 1000, time: 720 }, { beginDist: 2000, time: 0 }],
  };
  retimeForHiking(route);
  near(route.maneuvers[0].time, 714, 2);
  assert.ok(route.maneuvers[1].time > 1500);
  assert.equal(route.maneuvers[2].time, 0);
  near(route.time, route.maneuvers[0].time + route.maneuvers[1].time, 1e-6);
  assert.equal(route.maneuvers[0].timeFromHere, route.time);
  assert.equal(route.hiking, true);
  // Without heights, left as it was.
  const plain = { length: 1000, time: 700, maneuvers: [{ beginDist: 0, time: 700 }] };
  retimeForHiking(plain);
  assert.equal(plain.time, 700);
});

test('the profile drawn: fills the box, and a flat walk isn\'t drawn as a cliff', () => {
  const p = profileOf({ length: 2000, heights: flatThenUp() });
  const s = profileShape(p, 300, 60);
  assert.match(s.line, /^M0 57L/);
  assert.match(s.area, /L300 60L0 60Z$/);
  assert.equal(s.x(1000), 150);
  near(s.y(400), 3, 1e-9);
  assert.deepEqual([s.lo, s.hi], [100, 400]);
  const flat = profileShape(profileOf({ length: 500, heights: [20, 22, 21, 20, 23, 22] }), 300, 60);
  assert.ok(flat.y(20) - flat.y(23) < 6, 'three metres stays small');
});

test('sunrise and sunset in Kuala Lumpur, to a few minutes', () => {
  const myt = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(11, 16);
  // 22 November: about 7:02 and 7:00 pm. 21 June: about 7:07 and 7:25 pm.
  for (const [at, rise, set] of [['2026-11-22T15:00:00+08:00', '07:01', '18:59'], ['2026-11-22T02:00:00+08:00', '07:01', '18:59'], ['2026-06-21T12:00:00+08:00', '07:07', '19:25']]) {
    const sun = sunTimes(Date.parse(at), 3.139, 101.687);
    assert.equal(myt(sun.rise), rise, at);
    assert.equal(myt(sun.set), set, at);
  }
});

test('the dark: already dark, getting there after sunset, or only just before', () => {
  const at = (hhmm) => Date.parse(`2026-11-22T${hhmm}:00+08:00`);
  // Sunset that day is at 6:59 pm.
  assert.equal(darkness(at('15:00'), 4.2 * 3600, 3.139, 101.687).kind, 'after');
  assert.equal(darkness(at('15:00'), 3.7 * 3600, 3.139, 101.687).kind, 'close');
  assert.equal(darkness(at('15:00'), 3.4 * 3600, 3.139, 101.687), null);
  assert.equal(darkness(at('20:00'), 600, 3.139, 101.687).kind, 'dark');
  assert.equal(darkness(at('05:30'), 600, 3.139, 101.687).kind, 'dark');
});

test('the record of a hike: points as you go, distance, and up and down without the jitter', () => {
  const log = new HikeLog();
  const t0 = Date.parse('2026-11-22T08:00:00+08:00');
  const at = (m, i) => ({ lng: 101.7 + m / 111320, lat: 3.2, accuracy: 8, time: t0 + i * 60000 });
  assert.equal(log.add(at(0, 0), { m: 100, source: 'dem' }), true);
  assert.deepEqual(log.start, { lng: 101.7, lat: 3.2, at: t0 });
  // Standing about: no new point and no climb, though the height wobbles.
  log.add(at(3, 1), { m: 103, source: 'dem' });
  log.add(at(1, 2), { m: 99, source: 'dem' });
  assert.equal(log.points.length, 1);
  assert.equal(log.up, 0);
  assert.equal(log.height, 99, 'the latest height is still shown');
  // Walking up 50 m over 200 m, then down 20 m.
  for (let i = 1; i <= 10; i++) log.add(at(i * 20, i + 2), { m: 100 + i * 5, source: 'dem' });
  for (let i = 1; i <= 4; i++) log.add(at(200 + i * 20, i + 12), { m: 150 - i * 5, source: 'dem' });
  near(log.dist, 280, 1);
  assert.equal(log.up, 50);
  assert.equal(log.down, 20);
  assert.equal(log.top, 150);
  // A poor fix isn't counted; nor is a jump when the heights' source changes.
  assert.equal(log.add({ ...at(500, 20), accuracy: 120 }, { m: 300, source: 'dem' }), false);
  log.add(at(300, 21), { m: 160, source: 'gps' });
  assert.equal(log.up, 50);
  assert.equal(log.seconds(t0 + 3600000), 3600);
  // Kept and brought back.
  const again = new HikeLog(JSON.parse(JSON.stringify(log)));
  assert.deepEqual(again.toJSON(), log.toJSON());
  assert.equal(new HikeLog('nonsense').start, null);
});

test('the ground\'s height read from a terrain tile, between its pixels', async () => {
  assert.equal(terrarium(128, 0, 0), 0);
  assert.equal(terrarium(128, 100, 128), 100.5);
  // A 2x2 tile: heights 100, 200 along the top, 300, 400 below.
  const px = (m) => { const v = m + 32768; return [Math.floor(v / 256), Math.floor(v) % 256, 0, 255]; };
  const data = new Uint8ClampedArray([...px(100), ...px(200), ...px(300), ...px(400)]);
  const asked = [];
  const ground = new Ground({
    z: 13,
    fetchImpl: async (url) => { asked.push(url); return new Response('png'); },
    decode: async () => ({ w: 2, h: 2, data }),
  });
  const m = await ground.heightAt(101.7, 3.2);
  assert.ok(m >= 100 && m <= 400);
  assert.match(asked[0], /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/terrarium\/13\/\d+\/\d+\.png$/);
  await ground.heightAt(101.7, 3.2);
  assert.equal(asked.length, 1, 'the tile is kept');
  // No signal: no height, and asked again later.
  const offline = new Ground({ fetchImpl: async () => { throw new TypeError('offline'); } });
  assert.equal(await offline.heightAt(101.7, 3.2), null);
  assert.equal(offline.tiles.size, 0);
});
