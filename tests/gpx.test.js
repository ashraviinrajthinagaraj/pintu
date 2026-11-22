// GPX: reading a trail to follow, and writing a hike out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGpx, heightsAlong, parseGpx, routeFromTrack } from '../js/gpx.js';
import { cumulative } from '../js/geo.js';

// A trail up a hill, as a watch would record it: two segments, heights, a comment.
const climb = (n = 40) => {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push(`<trkpt lon="${(101.80 + i * 0.0003).toFixed(6)}" lat='${(3.20 + i * 0.0002).toFixed(6)}'><ele>${100 + i * 10}</ele><time>2026-11-01T08:${String(i).padStart(2, '0')}:00Z</time></trkpt>`);
  return `<?xml version="1.0"?>
<gpx version="1.1" creator="Watch" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>My recordings</name></metadata>
  <!-- <trkpt lat="0" lon="0"></trkpt> -->
  <trk><name>Bukit Tabur &amp; Barat</name><trkseg>${pts.slice(0, 20).join('')}</trkseg><trkseg>${pts.slice(20).join('')}</trkseg></trk>
  <wpt lat="3.2" lon="101.8"><name>Car park</name></wpt>
</gpx>`;
};

test('a recorded track: every point of every segment, with heights, and the trail\'s own name', () => {
  const got = parseGpx(climb());
  assert.equal(got.name, 'Bukit Tabur & Barat');
  assert.equal(got.points.length, 40, 'the comment and the waypoint are not part of it');
  assert.deepEqual(got.points[0], [101.8, 3.2, 100]);
  assert.deepEqual(got.points.at(-1), [101.8117, 3.2078, 490]);
});

test('a planned route, or waypoints, when there\'s no track; nothing when there\'s nothing', () => {
  const rte = '<gpx><rte><name>Plan</name><rtept lat="3.1" lon="101.1"/><rtept lat="3.2" lon="101.2"/></rte></gpx>';
  assert.deepEqual(parseGpx(rte), { name: 'Plan', points: [[101.1, 3.1], [101.2, 3.2]] });
  const wpts = '<gpx><wpt lat="1" lon="2"><name>A</name></wpt><wpt lat="1.1" lon="2.1"><name>B</name></wpt></gpx>';
  assert.equal(parseGpx(wpts).points.length, 2);
  assert.equal(parseGpx(wpts).name, '');
  assert.equal(parseGpx('<gpx><trk><trkseg><trkpt lat="1" lon="2"/></trkseg></trk></gpx>'), null, 'one point is no trail');
  assert.equal(parseGpx('<html>not a gpx</html>'), null);
  assert.equal(parseGpx(null), null);
  assert.equal(parseGpx('<gpx><trkpt lat="95" lon="2"/><trkpt lat="abc" lon="2"/></gpx>'), null);
});

test('a long recording is thinned, keeping both ends', () => {
  const many = `<gpx><trk><trkseg>${Array.from({ length: 12001 }, (_, i) => `<trkpt lat="${3 + i * 1e-5}" lon="101"/>`).join('')}</trkseg></trk></gpx>`;
  const got = parseGpx(many);
  assert.ok(got.points.length <= 5001);
  assert.equal(got.points.at(-1)[1], 3 + 12000 * 1e-5);
});

test('a trail to follow: one stretch, timed by its slope, ending where the file ends', () => {
  const { name, points } = parseGpx(climb());
  const route = routeFromTrack({ name, points });
  assert.equal(route.maneuvers.length, 2);
  assert.equal(route.maneuvers.at(-1).type, 4);
  assert.deepEqual(route.coords.at(-1), [101.8117, 3.2078]);
  assert.ok(route.heights.length > 10);
  assert.equal(route.heights[0], 100);
  assert.equal(route.heights.at(-1), 490);
  assert.equal(route.hiking, true);
  assert.ok(route.time > route.length / (5 / 3.6), 'a 390 m climb is slower than the flat');
  assert.equal(route.maneuvers[0].timeFromHere, route.time);
  // No heights: a walk on the flat.
  const flat = routeFromTrack({ name: '', points: points.map(([x, y]) => [x, y]) });
  assert.equal(flat.heights, null);
  assert.ok(Math.abs(flat.time - flat.length / (5 / 3.6)) < 1e-6);
});

test('heights along a line, every 30 m, from the points that have them', () => {
  const pts = [[0, 0, 10], [0.001, 0], [0.002, 0, 30]];
  const h = heightsAlong(pts, cumulative(pts.map(([x, y]) => [x, y])));
  assert.equal(h[0], 10);
  assert.equal(h.at(-1), 30);
  assert.ok(h.length >= 7);
  assert.equal(heightsAlong([[0, 0], [1, 1]], [0, 100]), null);
});

test('a hike written out reads back the same', () => {
  const points = [[101.8, 3.2, 100.4], [101.801, 3.2005], [101.802, 3.201, 130]];
  const text = buildGpx({ name: 'Hike <22 Nov>', at: Date.parse('2026-11-22T00:00:00Z'), points });
  assert.match(text, /<name>Hike &lt;22 Nov&gt;<\/name>/);
  assert.match(text, /<time>2026-11-22T00:00:00.000Z<\/time>/);
  const back = parseGpx(text);
  assert.equal(back.name, 'Hike <22 Nov>');
  assert.deepEqual(back.points, [[101.8, 3.2, 100], [101.801, 3.2005], [101.802, 3.201, 130]]);
});
