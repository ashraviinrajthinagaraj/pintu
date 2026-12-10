import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuakes, quakeNear, quakeUrl } from '../js/quakes.js';
import { DUST_BELT, dustOn, dustUrl } from '../js/dust.js';
import { parseUnpaved } from '../js/routing.js';
import { alertsOnRoute, fireNear, routePoints, usAlerts, worldAlerts, ALERTS_BASE } from '../js/alerts-world.js';
import { feedLinks, fireCells, parseCap } from '../scripts/alerts-data.mjs';
import { tileKey } from '../js/world.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

const route = () => prepareTrip(buildTrip([29.0, 41.0], [{ to: [30.0, 41.0], kph: 100 }]));

test('earthquakes: EMSC asked for the box around the way, a strong one near the road kept', () => {
  const url = new URL(quakeUrl([29, 41, 30, 41], Date.UTC(2026, 11, 10)));
  assert.equal(url.origin + url.pathname, 'https://www.seismicportal.eu/fdsnws/event/1/query');
  assert.deepEqual([url.searchParams.get('minlat'), url.searchParams.get('maxlon'), url.searchParams.get('minmag'), url.searchParams.get('starttime')], ['38.00', '33.00', '5', '2026-12-08T00:00:00']);
  const f = (id, mag, lat, lon) => ({ id, properties: { mag, lat, lon, time: '2026-12-09T10:00:00Z', flynn_region: 'WESTERN TURKEY' } });
  const quakes = parseQuakes({ features: [f('a', 5.4, 41.5, 29.5), f('b', 6.2, 39.0, 29.5), f('c', 4.0, 41.0, 29.5), { id: 'd', properties: {} }] });
  assert.equal(quakes.length, 3);
  const near = quakeNear(quakes, route().coords);
  assert.equal(near.quake.id, 'b', 'a 6.2 at 220 km beats a 5.4 at 55 km');
  assert.ok(near.km > 200 && near.km < 240, String(near.km));
  assert.equal(quakeNear([quakes[0]], route().coords).quake.id, 'a');
  assert.equal(quakeNear([{ ...quakes[0], lat: 44 }], route().coords), null, 'a 5.4 330 km away');
});

test('dust: asked only where storms happen, the worst when you\'d be there', () => {
  assert.ok(DUST_BELT.has('SA') && DUST_BELT.has('AU') && !DUST_BELT.has('MY'));
  const samples = [{ s: 0, lat: 24.7, lng: 46.7, at: 1000 * 3600 * 10 }, { s: 50000, lat: 24.8, lng: 47.2, at: 1000 * 3600 * 11 }];
  assert.match(dustUrl(samples), /hourly=dust/);
  const h = (vals) => ({ hourly: { time: [9 * 3600, 10 * 3600, 11 * 3600], dust: vals } });
  assert.equal(dustOn([h([0, 100, 100]), h([0, 0, 200])], samples), null);
  assert.deepEqual(dustOn([h([0, 400, 0]), h([0, 0, 1500])], samples), { s: 50000, at: 39600000, dust: 1500, kind: 'storm' });
  assert.equal(dustOn([h([0, 350, 0]), h([0, 0, 0])], samples).kind, 'blowing');
});

test('unpaved stretches from the routing server\'s trace, next to each other joined', () => {
  const edges = [
    { length: 1, surface: 'paved_smooth', unpaved: false },
    { length: 2, surface: 'dirt', unpaved: true },
    { length: 0.5, surface: 'gravel' },
    { length: 1, surface: 'paved' },
    { length: 3, surface: 'compacted' },
  ];
  assert.deepEqual(parseUnpaved({ edges }), [{ from: 1000, to: 3500 }, { from: 4500, to: 7500 }]);
  assert.deepEqual(parseUnpaved({}), []);
});

test('weather warnings: the CAP files a feed lists, and an alert still in force with its area', () => {
  assert.deepEqual(feedLinks('<rss><channel><item><title>x</title><link>https://a.example/1.xml</link></item><item><link><![CDATA[https://a.example/2.xml]]></link></item></channel></rss>'), ['https://a.example/1.xml', 'https://a.example/2.xml']);
  assert.deepEqual(feedLinks('<feed xmlns="http://www.w3.org/2005/Atom"><entry><link rel="alternate" href="https://b.example/3.xml"/></entry></feed>'), ['https://b.example/3.xml']);
  const cap = (body, info = '') => `<?xml version="1.0"?><alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>id1</identifier><status>Actual</status>${body}<info><language>tr-TR</language><event>Kar</event><severity>Moderate</severity></info><info><language>en-GB</language><event>Snow</event><headline>Heavy snow &amp; ice</headline><severity>Severe</severity><expires>2099-01-01T00:00:00+03:00</expires><senderName>MGM</senderName>${info}</info></alert>`;
  const area = '<area><areaDesc>Istanbul</areaDesc><polygon>41.2,28.8 41.2,29.3 40.9,29.3 40.9,28.8 41.2,28.8</polygon></area><area><areaDesc>Bursa</areaDesc><circle>40.2,29.1 30</circle></area>';
  const a = parseCap(cap('<msgType>Alert</msgType>', area), Date.UTC(2026, 11, 10));
  assert.deepEqual([a.id, a.event, a.headline, a.severity, a.sender, a.area, a.lang], ['id1', 'Snow', 'Heavy snow & ice', 'Severe', 'MGM', 'Istanbul, Bursa', 'en-GB']);
  assert.deepEqual(a.polygons, [[28.8, 41.2, 29.3, 41.2, 29.3, 40.9, 28.8, 40.9, 28.8, 41.2]]);
  assert.deepEqual(a.circles, [[29.1, 40.2, 30]]);
  assert.equal(parseCap(cap('<msgType>Cancel</msgType>', area)), null, 'cancelled');
  assert.equal(parseCap(cap('<msgType>Alert</msgType>')), null, 'nowhere');
  assert.equal(parseCap(cap('<msgType>Alert</msgType>', area), Date.UTC(2100, 0, 2)), null, 'over');
  assert.equal(parseCap('<rss/>'), null);
});

test('weather warnings on the way: the road going into an area, worst first, from the squares it crosses', async () => {
  const r = route();
  const pts = routePoints(r);
  assert.ok(pts.length > 40 && pts[0].s === 0);
  const ist = { id: 'i', event: 'Snow', severity: 'Moderate', polygons: [[28.8, 41.2, 29.3, 41.2, 29.3, 40.9, 28.8, 40.9, 28.8, 41.2]], circles: [] };
  const far = { id: 'f', event: 'Wind', severity: 'Extreme', polygons: [], circles: [[29.5, 39.0, 30]] };
  const ring = { id: 'c', event: 'Rain', severity: 'Severe', polygons: [], circles: [[29.8, 41.05, 15]] };
  const on = alertsOnRoute([ist, far, ring], pts);
  assert.deepEqual(on.map((a) => a.id), ['c', 'i']);
  assert.equal(on[1].s, 0);
  assert.ok(on[0].s > 50000);
  const key = tileKey(29, 41);
  const asked = [];
  const fetchImpl = async (u) => {
    asked.push(String(u).replace(ALERTS_BASE, ''));
    if (String(u).endsWith('index.json')) return new Response(JSON.stringify({ squares: [key, '0_0'] }));
    return new Response(JSON.stringify({ alerts: [ist, ist, { ...ring, expires: 1 }], fires: [[29.4, 41.03, 7], [29.4, 41.5, 30]] }));
  };
  const got = await worldAlerts(r, { fetchImpl, now: 1000 });
  assert.deepEqual(got.map((a) => a.id), ['i', 'fire'], 'each once; one that\'s over left out; the fire 3 km off the road');
  assert.ok(got[1].fire.km > 2 && got[1].fire.km < 4, String(got[1].fire.km));
  assert.equal(fireNear([[29.4, 41.5, 30]], pts), null, '55 km away');
  const csv = 'latitude,longitude,bright_ti4,confidence\n41.031,29.401,300,nominal\n41.032,29.402,300,high\n41.033,29.403,300,n\n41.034,29.404,300,low\n10,10,300,nominal\n';
  assert.deepEqual(fireCells(csv), [{ lng: 29.402, lat: 41.032, n: 3 }], 'three or more in a cell; low confidence left out');
  assert.deepEqual(asked, ['index.json', `${key}.json`]);
  const us = prepareTrip(buildTrip([-105.0, 39.7], [{ to: [-104.0, 39.7], kph: 100 }]));
  const nws = async (u) => new Response(JSON.stringify({ features: [{ properties: { id: 'n1', event: 'Winter Storm Warning', severity: 'Severe', senderName: 'NWS Boulder CO', areaDesc: 'Denver', expires: '2099-01-01T00:00:00Z', headline: 'Winter Storm Warning' } }, { properties: { id: 'n2', event: 'Special Weather Statement', severity: 'Minor' } }] }));
  const list = await usAlerts(us, () => true, { fetchImpl: nws });
  assert.deepEqual(list.map((a) => [a.id, a.sender]), [['n1', 'NWS Boulder CO']]);
});
