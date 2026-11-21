// Pointing the way back: the compass, and where the arrow points.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Compass, backAlong, easeAngle, headingFrom, pointOf, pointing, turnTo } from '../js/compass.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} is not within ${tol} of ${b}`);

test('the compass: Android\'s absolute direction and the iPhone\'s heading, turned with the screen', () => {
  assert.equal(headingFrom({ absolute: true, alpha: 0 }), 0);
  assert.equal(headingFrom({ absolute: true, alpha: 90 }), 270, 'counted the other way round');
  assert.equal(headingFrom({ absolute: true, alpha: 90 }, 90), 0, 'phone on its side');
  assert.equal(headingFrom({ webkitCompassHeading: 45 }), 45);
  assert.equal(headingFrom({ absolute: false, alpha: 90 }), null, 'not tied to north');
  assert.equal(headingFrom({ absolute: true, alpha: null }), null);
});

test('the arrow eases the short way round, and turns the right way', () => {
  assert.equal(easeAngle(null, 30), 30);
  near(easeAngle(350, 10, 0.5), 0, 1e-9, 'across north, not back round');
  near(easeAngle(10, 350, 0.5), 0, 1e-9);
  assert.equal(turnTo(350, 10), 20);
  assert.equal(turnTo(10, 350), -20);
  assert.equal(turnTo(0, 180), -180);
  assert.deepEqual([0, 44, 46, 180, 300, 359].map(pointOf), ['N', 'NE', 'NE', 'S', 'NW', 'N']);
});

// A track walked north 400 m, then east 200 m.
const m = (dx, dy) => [101.7 + dx / 111320, 3.2 + dy / 110574];
const track = [];
for (let y = 0; y <= 400; y += 20) track.push(m(0, y));
for (let x = 20; x <= 200; x += 20) track.push(m(x, 400));

test('back along the track: a little way back from the nearest point, and the distance by the track', () => {
  const end = m(200, 400);
  const b = backAlong(track, end);
  assert.equal(b.toTrack, false);
  near(b.left, 600, 2, 'back by the track, not straight');
  // The arrow leads back along the eastward leg: due west.
  const p = pointing(end, { place: { lng: track[0][0], lat: track[0][1] }, track, mode: 'track' });
  near(p.bearing, 270, 1);
  near(p.distance, 600, 2);
  near(p.straight, 447, 2);
  // Wandered 60 m off it: back to the track first.
  const lost = m(100, 460);
  const q = pointing(lost, { place: m(0, 0), track, mode: 'track' });
  assert.equal(q.toTrack, true);
  near(q.gap, 60, 1);
  near(q.bearing, 180, 1);
  // Straight there, whatever the track.
  const s = pointing(end, { place: m(0, 0), track, mode: 'straight' });
  near(s.bearing, 206.6, 1);
  assert.equal(s.there, false);
  assert.equal(pointing(m(5, 5), { place: m(0, 0) }).there, true);
});

test('the compass listens only while pointing, and an iPhone is asked first', async () => {
  const events = [];
  const win = {
    ondeviceorientationabsolute: null,
    screen: { orientation: { angle: 0 } },
    addEventListener: (type, fn) => events.push(['add', type, fn]),
    removeEventListener: (type) => events.push(['remove', type]),
  };
  const got = [];
  const c = new Compass((h) => got.push(h), { win });
  assert.equal(await c.start(), true);
  assert.equal(events[0][1], 'deviceorientationabsolute');
  events[0][2]({ absolute: true, alpha: 270 });
  assert.deepEqual(got, [90]);
  c.stop();
  assert.deepEqual(events[1], ['remove', 'deviceorientationabsolute']);
  const iphone = { DeviceOrientationEvent: { requestPermission: async () => 'denied' }, addEventListener() { throw new Error('not asked'); } };
  assert.equal(await new Compass(() => {}, { win: iphone }).start(), false);
  // An unclear answer: listened to anyway.
  let listening = false;
  const unsure = { DeviceOrientationEvent: { requestPermission: async () => 'prompt' }, addEventListener() { listening = true; } };
  assert.equal(await new Compass(() => {}, { win: unsure }).start(), true);
  assert.equal(listening, true);
});
