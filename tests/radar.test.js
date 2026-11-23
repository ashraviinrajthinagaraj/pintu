// Rain falling now, from radar: reading RainViewer's pictures at the places the
// road goes, and saying where the rain is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cumulative } from '../js/geo.js';
import { dbzOf, kindOf, latestFrame, pixelOf, RadarReader, radarTiles, rainOnRoute, RADAR_INDEX } from '../js/radar.js';

const NOW = Date.parse('2026-11-23T09:00:00Z');
const FRAME = { host: 'https://tilecache.rainviewer.com', path: '/v2/radar/abc123', at: NOW - 6 * 60000 };

test("Universal Blue's colours as radar strength, and what each means on the road", () => {
  assert.equal(dbzOf(0x00, 0xa3, 0xe0, 255), 20);
  assert.equal(dbzOf(0xff, 0xaa, 0x00, 255), 40);
  assert.equal(dbzOf(0xc1, 0x00, 0x00, 255), 50);
  assert.equal(dbzOf(0x02, 0xa1, 0xdf, 255), 20, 'a colour a shade off still reads');
  assert.equal(dbzOf(0x82, 0x7b, 0x69, 0x49), null, 'drizzle is drawn see-through');
  assert.equal(dbzOf(0, 0, 0, 0), null);
  assert.equal(dbzOf(30, 200, 30, 255), null, "green isn't in the scheme");
  assert.deepEqual([10, 19, 20, 34, 35, 44, 45, 60, null].map(kindOf), [null, null, 'rain', 'rain', 'heavy', 'heavy', 'storm', 'storm', null]);
});

test("the newest picture from RainViewer's list, if it's recent and looks right", () => {
  const json = { version: '2.0', generated: 0, host: 'https://tilecache.rainviewer.com', radar: { past: [{ time: (NOW - 16 * 60000) / 1000, path: '/v2/radar/old1' }, { time: (NOW - 6 * 60000) / 1000, path: '/v2/radar/abc123' }] } };
  assert.deepEqual(latestFrame(json, NOW), FRAME);
  assert.equal(latestFrame({ ...json, host: 'https://evil.example/x?' }, NOW), null);
  assert.equal(latestFrame({ ...json, radar: { past: [{ time: NOW / 1000, path: '"><script>' }] } }, NOW), null);
  assert.equal(latestFrame(json, NOW + 3600e3), null, 'an hour old says nothing about now');
  assert.equal(latestFrame({}, NOW), null);
  assert.equal(radarTiles(FRAME), 'https://tilecache.rainviewer.com/v2/radar/abc123/256/{z}/{x}/{y}/2/1_0.png');
  assert.equal(RADAR_INDEX, 'https://api.rainviewer.com/public/weather-maps.json');
});

// A 512-pixel radar tile, dry but for a square of the given colour.
function tileWith(paint) {
  const w = 512, h = 512, data = new Uint8ClampedArray(w * h * 4);
  for (const { x0, y0, x1, y1, rgb } of paint) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = (y * w + x) * 4;
      data[i] = (rgb >> 16) & 255; data[i + 1] = (rgb >> 8) & 255; data[i + 2] = rgb & 255; data[i + 3] = 255;
    }
  }
  return { w, h, data };
}

test('rain on the road ahead: the first of it and the worst, as distances along the route', async () => {
  // A road due east from Kuala Lumpur, 40 km.
  const coords = [[101.6, 3.15], [101.96, 3.15]];
  const route = { coords, cum: cumulative(coords), length: cumulative(coords).at(-1) };
  const a = pixelOf(101.70, 3.15), b = pixelOf(101.75, 3.15), c = pixelOf(101.80, 3.15);
  assert.equal(a.x, b.x, 'one tile, at zoom 7');
  const asked = [];
  const reader = new RadarReader(FRAME, {
    fetchImpl: async (url) => { asked.push(url); return new Response(new Blob(['png'])); },
    decode: async () => tileWith([
      { x0: a.px - 2, y0: a.py - 2, x1: a.px + 2, y1: a.py + 2, rgb: 0x0077aa },   // 25 dBZ: rain
      { x0: c.px - 3, y0: c.py - 3, x1: c.px + 3, y1: c.py + 3, rgb: 0xff4400 },   // 45 dBZ: a storm
    ]),
  });
  const found = await rainOnRoute(route, 0, reader);
  assert.equal(found.first.kind, 'rain');
  assert.ok(Math.abs(found.first.s - 11100) < 2000, `first at ${found.first.s}`);
  assert.equal(found.worst.kind, 'storm');
  assert.ok(Math.abs(found.worst.s - 22200) < 2500, `worst at ${found.worst.s}`);
  assert.equal(found.upTo, 30000, 'the next 30 km');
  assert.equal(asked.length, 1, 'the tile read once');
  assert.match(asked[0], /^https:\/\/tilecache\.rainviewer\.com\/v2\/radar\/abc123\/512\/7\/\d+\/\d+\/2\/0_0\.png$/);

  // From further along, past the first shower: only the storm is ahead.
  const later = await rainOnRoute(route, 15000, reader);
  assert.equal(later.first.kind, 'storm');

  // Near a place: the closest rain within 10 km.
  const near = await reader.nearest(101.68, 3.15, 10000);
  assert.equal(near.kind, 'rain');
  assert.ok(near.m > 300 && near.m < 2500, `${near.m}`);
  assert.equal(await reader.nearest(101.6, 3.35, 10000), null, 'dry within 10 km');
});

test('no picture to be had: said as a failure, not as dry', async () => {
  const reader = new RadarReader(FRAME, { fetchImpl: async () => new Response('', { status: 503 }) });
  const coords = [[101.6, 3.15], [101.7, 3.15]];
  await assert.rejects(rainOnRoute({ coords, cum: cumulative(coords), length: cumulative(coords).at(-1) }, 0, reader));
});
