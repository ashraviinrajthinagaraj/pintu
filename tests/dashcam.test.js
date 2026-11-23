// The dashcam: pieces recorded one after another, the last two minutes kept,
// and a clip of before and after when asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Dashcam, extOf, pickType, piecesFor, clipFiles, KEEP_PIECES } from '../js/dashcam.js';

// A recorder that "records" the clock: each blob says when it ran.
function fakes() {
  let now = 1_000_000;
  const made = [];
  class Recorder {
    static isTypeSupported(t) { return t === 'video/webm;codecs=vp9' || t === 'video/webm'; }
    constructor(stream, opts) { this.opts = opts; this.state = 'inactive'; made.push(this); }
    start() { this.state = 'recording'; this.from = now; }
    stop() {
      this.state = 'inactive';
      this.ondataavailable({ data: new Blob([`${this.from}-${now}`], { type: 'video/webm' }) });
      this.onstop();
    }
  }
  const tracks = [{ stopped: false, stop() { this.stopped = true; }, addEventListener() {} }];
  const media = { getUserMedia: async (c) => { media.asked = c; return { getTracks: () => tracks, getVideoTracks: () => tracks }; } };
  // Timers the test runs itself.
  const timers = { setInterval: () => 1, clearInterval() {}, setTimeout: (fn) => { later.push(fn); return 1; } };
  const later = [];
  return { Recorder, media, made, tracks, timers, later, tick: (ms) => { now += ms; }, now: () => now };
}

test('the best kind of video the phone can record, and its file ending', () => {
  assert.equal(pickType((t) => t === 'video/mp4'), 'video/mp4');
  assert.equal(pickType((t) => t.startsWith('video/webm')), 'video/webm;codecs=h264');
  assert.equal(pickType(() => false), '');
  assert.equal(extOf('video/mp4;codecs=avc1'), 'mp4');
  assert.equal(extOf('video/webm;codecs=vp9'), 'webm');
});

test('a clip is the last few pieces before, the one going then, and those after', () => {
  const p = (start) => ({ start });
  const pieces = [0, 30, 60, 90, 120, 150, 180, 210].map((s) => p(s * 1000));
  assert.deepEqual(piecesFor(pieces, 165e3, 195e3).map((x) => x.start / 1000), [30, 60, 90, 120, 150, 180]);
  assert.equal(KEEP_PIECES, 4);
});

test('records the back camera without sound, in pieces, and keeps a clip of before and after when asked', async () => {
  const f = fakes();
  const cam = new Dashcam({ media: () => f.media, Recorder: () => f.Recorder, now: f.now, pieceMs: 30e3, timers: f.timers });
  await cam.start();
  assert.equal(f.media.asked.audio, false);
  assert.deepEqual(f.media.asked.video.facingMode, { ideal: 'environment' });
  assert.equal(f.made[0].opts.mimeType, 'video/webm;codecs=vp9');
  // Five minutes of driving, a piece every 30 seconds.
  for (let i = 0; i < 10; i++) { f.tick(30e3); cam.next(); }
  assert.ok(cam.pieces.length <= KEEP_PIECES + 3, `${cam.pieces.length} pieces kept`);
  // Saved 10 seconds into a piece: it waits for the half minute after.
  f.tick(10e3);
  const saving = cam.save('tap', 30e3);
  f.tick(20e3); cam.next();
  f.tick(10e3); cam.next();
  const clip = await saving;
  assert.equal(clip.reason, 'tap');
  assert.equal(clip.type, 'video/webm;codecs=vp9');
  const spans = await Promise.all(clip.blobs.map((b) => b.text()));
  // From two minutes and more before, to the half minute after.
  const first = Number(spans[0].split('-')[0]), last = Number(spans.at(-1).split('-')[1]);
  assert.ok(clip.at - first >= 120e3 && clip.at - first <= 160e3, `${clip.at - first}`);
  assert.equal(last - clip.at, 30e3);
  assert.equal(clip.seconds, (last - first) / 1000);
  // No gaps between pieces.
  for (let i = 1; i < spans.length; i++) assert.equal(spans[i].split('-')[0], spans[i - 1].split('-')[1]);
  cam.stop();
  assert.equal(f.tracks[0].stopped, true);
  assert.equal(cam.on, false);
});

test('stopping mid-save still gives the clip, with what there is', async () => {
  const f = fakes();
  const cam = new Dashcam({ media: () => f.media, Recorder: () => f.Recorder, now: f.now, pieceMs: 30e3, timers: f.timers });
  await cam.start();
  f.tick(40e3); cam.next();
  f.tick(5e3);
  const saving = cam.save('crash', 30e3);
  f.tick(5e3);
  cam.stop();
  const clip = await saving;
  assert.equal(clip.reason, 'crash');
  assert.equal(clip.blobs.length, 2);
});

test('a clip\'s pieces as files named by when', () => {
  const at = new Date(2026, 10, 23, 8, 5, 9).getTime();
  const files = clipFiles({ at, type: 'video/mp4', blobs: [new Blob(['a']), new Blob(['b'])] });
  assert.deepEqual(files.map((x) => x.name), ['pintu-20261123-080509-1.mp4', 'pintu-20261123-080509-2.mp4']);
  assert.equal(files[0].type, 'video/mp4');
});
