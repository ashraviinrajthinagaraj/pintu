// Pintu on a car's screen: what goes on the car's cards, and the app's location
// and voice standing in for the phone's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { carActive, carDistance, carSeenAt, carStep, CAR_GONE_MS, maneuverKind, sendState, forgetState, startCar } from '../js/car.js';
import { nativePlugin } from '../js/native.js';

test("Valhalla's turns as Android Auto's, roundabouts clockwise as in Malaysia", () => {
  const kinds = Object.fromEntries([1, 4, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 23, 24, 25, 26, 27, 28, 37, 38, 99].map((type) => [type, maneuverKind({ type })]));
  assert.deepEqual(kinds, {
    1: 'depart', 4: 'destination', 8: 'straight', 9: 'slight-right', 10: 'right', 11: 'sharp-right', 12: 'uturn-right', 13: 'uturn-left',
    14: 'sharp-left', 15: 'left', 16: 'slight-left', 18: 'ramp-right', 19: 'ramp-left', 20: 'exit-right', 21: 'exit-left',
    23: 'keep-right', 24: 'keep-left', 25: 'merge', 26: 'roundabout', 27: 'roundabout-exit', 28: 'ferry', 37: 'merge-right', 38: 'merge-left', 99: 'unknown',
  });
  assert.equal(maneuverKind(null), 'unknown');
});

test('distances on the card rounded as on Pintu\'s own sign', () => {
  assert.deepEqual(carDistance(37), { m: 37, value: 40, unit: 'm' });
  assert.deepEqual(carDistance(268), { m: 268, value: 250, unit: 'm' });
  assert.deepEqual(carDistance(1449), { m: 1449, value: 1.4, unit: 'km' });
  assert.deepEqual(carDistance(23600), { m: 23600, value: 24, unit: 'km' });
  assert.deepEqual(carDistance(-5), { m: -5, value: 10, unit: 'm' });
});

test("the card's words: the road first, else where the exit goes, else what to do", () => {
  const exit = { type: 20 };
  assert.deepEqual(carStep(exit, { action: 'Keluar ke kiri', road: '', ref: '', toward: 'Seremban' }, 't20'), {
    kind: 'exit-right', exit: 0, cue: 'Seremban', action: 'Keluar ke kiri', road: '', toward: 'Seremban', icon: 't20',
  });
  assert.equal(carStep({ type: 15 }, { action: 'Belok kiri', road: 'Jalan Ampang', ref: 'FT2', toward: '' }, 't15').cue, 'Jalan Ampang');
  assert.equal(carStep({ type: 15 }, { action: 'Belok kiri', road: '', ref: 'FT2', toward: '' }, 't15').cue, 'FT2');
  assert.equal(carStep({ type: 15 }, { action: 'Belok kiri', road: '', ref: '', toward: '' }, 't15').cue, 'Belok kiri');
  assert.equal(carStep({ type: 26, roundabout_exit_count: 3 }, { action: 'Di bulatan, ambil susur keluar ketiga', road: '', ref: '', toward: '' }, 't26-3').exit, 3);
});

test("the car's screen counts as there while it's been heard from lately", () => {
  const now = Date.parse('2026-11-22T10:00:00Z');
  assert.equal(carActive(now - 3000, now), true);
  assert.equal(carActive(now - CAR_GONE_MS - 1, now), false);
  assert.equal(carActive(0, now), false);
  assert.equal(carActive(now + 3600e3, now), false, 'a clock far ahead is ignored');
  assert.equal(carSeenAt('nonsense'), 0);
  assert.equal(carSeenAt(1234), 1234);
});

test('on the car screen: location and voice from the app, the state sent once per change, and commands passed on', async () => {
  const calls = [];
  globalThis.PintuCarNative = new Proxy({}, { get: (_, name) => (...args) => calls.push([name, ...args]) });
  const heard = [];
  try {
    assert.ok(startCar((kind, data) => heard.push([kind, data])));
    assert.deepEqual(calls.shift(), ['ready']);

    // Location, shaped like the Android app's plugin.
    const gps = nativePlugin('BackgroundGeolocation');
    const fixes = [];
    const id = await gps.addWatcher({}, (loc, err) => fixes.push(loc || err));
    assert.deepEqual(calls.shift(), ['locate', true]);
    globalThis.pintuCar('fix', JSON.stringify({ latitude: 3.15, longitude: 101.7, speed: 12, bearing: 90, time: 5 }));
    globalThis.pintuCar('fixError', { code: 'NOT_AUTHORIZED' });
    assert.deepEqual(fixes, [{ latitude: 3.15, longitude: 101.7, speed: 12, bearing: 90, time: 5 }, { code: 'NOT_AUTHORIZED' }]);
    await gps.removeWatcher({ id });
    assert.deepEqual(calls.shift(), ['locate', false]);

    // The voice: done when the app says it's been said.
    const tts = nativePlugin('TextToSpeech');
    let done = false;
    const p = tts.speak({ text: 'Belok kiri', lang: 'ms-MY', rate: 1.05, pitch: 0.9 }).then(() => { done = true; });
    const [name, sid, text, lang, rate, pitch] = calls.shift();
    assert.deepEqual([name, text, lang, rate, pitch], ['speak', 'Belok kiri', 'ms-MY', 1.05, 0.9]);
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(done, false);
    globalThis.pintuCar('spoken', { id: sid });
    await p;
    assert.equal(done, true);
    await tts.stop();
    assert.deepEqual(calls.shift(), ['hush']);
    assert.equal(nativePlugin('Share'), null, 'nothing else from the app here');

    // The cards: only when something's changed.
    forgetState();
    assert.equal(sendState({ mode: 'idle' }), true);
    assert.equal(sendState({ mode: 'idle' }), false);
    assert.equal(sendState({ mode: 'nav', dest: 'KLCC' }), true);
    assert.deepEqual(calls.splice(0), [['state', '{"mode":"idle"}'], ['state', '{"mode":"nav","dest":"KLCC"}']]);

    // Anything else is for the app.
    globalThis.pintuCar('go', '{"id":"home"}');
    globalThis.pintuCar('stop');
    globalThis.pintuCar('area', 'not json');
    assert.deepEqual(heard, [['go', { id: 'home' }], ['stop', {}], ['area', {}]]);
  } finally {
    delete globalThis.PintuCarNative;
    delete globalThis.pintuCar;
  }
  assert.equal(startCar(() => {}), false, 'not on a car screen: nothing');
});
