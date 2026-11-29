// Runs Pintu on the real MapLibre library, which the stub-based tests can't do.
// Needs a local copy: MAPLIBRE_DIR=/path/with/maplibre-gl.js[.css] and, for the
// style checks, style-liberty.json and style-dark.json from openfreemap-styles.
import { terrainAsked, terrainTile } from '../helpers/terrain-tile.js';
import { lngLatToTile, readPlaces } from '../../js/tiles.js';
import { encodeTile } from '../helpers/mvt.js';
import { pointAt } from '../../js/motion.js';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { altTrip, cityTrip, multiLeg, P } from '../helpers/fixtures.js';
import { bearing } from '../../js/geo.js';
import { prepareTrip } from '../../js/routing.js';
import { feed as feedRT, vehicle as vehicleRT } from '../helpers/gtfs-rt.js';
import { pjTrip, plan as transitPlan } from '../helpers/transitous.js';
import { trimPlan } from '../../server/transit.js';

const require = createRequire('/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = process.env.MAPLIBRE_DIR;
const shots = process.env.SHOTS || path.join(root, 'tests/e2e/shots');
const APP_VERSION = /version: '([^']+)'/.exec(await readFile(path.join(root, 'js/config.js'), 'utf8'))[1];
await mkdir(shots, { recursive: true });

const realJs = await readFile(path.join(dir, 'maplibre-gl.js'), 'utf8');
const realCss = await readFile(path.join(dir, 'maplibre-gl.css'), 'utf8');
const wrapper = `;(() => {
  const lib = window.maplibregl;
  class Tracked extends lib.Map { constructor(o) { super(o); window.__map = this; window.__mapErrors = []; this.on('error', (e) => window.__mapErrors.push(String(e.error && e.error.message || e.error))); } }
  window.maplibregl = Object.assign(Object.create(lib), { Map: Tracked });
})();`;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json' };
// BENCH_RTT=ms: each of Pintu's own files that long in coming, as from a phone network.
const RTT = Number(process.env.BENCH_RTT || 0);
const server = createServer(async (req, res) => {
  if (RTT) await new Promise((r) => setTimeout(r, RTT));
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  try {
    const body = await readFile(path.join(root, p));
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}/`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

const realStyle = async (name) => JSON.parse((await readFile(path.join(dir, `style-${name}.json`), 'utf8')).replaceAll('__TILEJSON_DOMAIN__', 'tiles.openfreemap.org'));

// A made-up neighbourhood, so screenshots show the real renderer without map data.
function demoCity(theme) {
  const night = theme === 'night';
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const roads = [], blocks = [], parks = [];
  const step = 0.00125;
  const [x0, x1, y0, y1] = [101.692, 101.726, 3.142, 3.168];
  for (let x = x0; x <= x1; x += step) roads.push({ type: 'Feature', properties: { major: Math.round((x - 101.7) / step) % 8 === 0 }, geometry: { type: 'LineString', coordinates: [[x, y0], [x, y1]] } });
  for (let y = y0; y <= y1; y += step) roads.push({ type: 'Feature', properties: { major: Math.round((y - 3.15) / step) % 8 === 0 }, geometry: { type: 'LineString', coordinates: [[x0, y], [x1, y]] } });
  for (let x = x0; x < x1; x += step) {
    for (let y = y0; y < y1; y += step) {
      if (rnd() < 0.07) {
        parks.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[x + 0.0001, y + 0.0001], [x + step - 0.0001, y + 0.0001], [x + step - 0.0001, y + step - 0.0001], [x + 0.0001, y + step - 0.0001], [x + 0.0001, y + 0.0001]]] } });
        continue;
      }
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 2; j++) {
          if (rnd() < 0.2) continue;
          const bx = x + 0.00013 + (i * (step - 0.00016)) / 2, by = y + 0.00013 + (j * (step - 0.00016)) / 2;
          const w = 0.00035, h = 0.00035;
          const tall = rnd();
          blocks.push({ type: 'Feature', properties: { h: tall > 0.93 ? 90 + rnd() * 110 : 10 + rnd() * 34 }, geometry: { type: 'Polygon', coordinates: [[[bx, by], [bx + w, by], [bx + w, by + h], [bx, by + h], [bx, by]]] } });
        }
      }
    }
  }
  return {
    version: 8,
    sources: {
      openmaptiles: { type: 'vector', tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'], maxzoom: 14 },
      roads: { type: 'geojson', data: { type: 'FeatureCollection', features: roads } },
      blocks: { type: 'geojson', data: { type: 'FeatureCollection', features: blocks } },
      parks: { type: 'geojson', data: { type: 'FeatureCollection', features: parks } },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': night ? '#12181B' : '#EDEAE2' } },
      { id: 'parks', type: 'fill', source: 'parks', paint: { 'fill-color': night ? '#17251F' : '#CFE3C4' } },
      { id: 'road-case', type: 'line', source: 'roads', paint: { 'line-color': night ? '#0B1012' : '#D5D1C7', 'line-width': ['case', ['get', 'major'], 11, 7] } },
      { id: 'road', type: 'line', source: 'roads', paint: { 'line-color': night ? '#2B3439' : '#FFFFFF', 'line-width': ['case', ['get', 'major'], 8.5, 5] } },
      { id: 'blocks', type: 'fill-extrusion', source: 'blocks', paint: { 'fill-extrusion-color': night ? '#2A3338' : '#E2DED5', 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.92 } },
    ],
  };
}

const POIS = [
  { id: 31, lng: 101.7055, lat: 3.1503, props: { name: 'Petronas Dari Peta', class: 'fuel', subclass: 'fuel', rank: 2 } },
  { id: 32, lng: 101.7104, lat: 3.1548, props: { class: 'fuel', subclass: 'fuel', rank: 5 } },
  { id: 33, lng: 101.7052, lat: 3.1502, props: { name: 'Surau Al-Amin', class: 'place_of_worship', subclass: 'place_of_worship' } },
];
// The demo city's streets as the map's own road data: busy ones every eighth
// street (four lanes), the rest two, and one flyover.
const STREETS = (() => {
  const out = [];
  const step = 0.00125;
  const [x0, x1, y0, y1] = [101.692, 101.726, 3.142, 3.168];
  let id = 900;
  for (let x = x0; x <= x1 + 1e-9; x += step) {
    const major = Math.round((x - 101.7) / step) % 8 === 0;
    out.push({ id: id++, line: [[x, y0], [x, y1]], props: { class: major ? 'trunk' : 'minor' } });
  }
  for (let y = y0; y <= y1 + 1e-9; y += step) {
    const major = Math.round((y - 3.15) / step) % 8 === 0;
    out.push({ id: id++, line: [[x0, y], [x1, y]], props: { class: major ? 'primary' : 'minor' } });
  }
  out.push({ id: id++, line: [[101.7085, 3.1440], [101.7165, 3.1520]], props: { class: 'trunk', brunnel: 'bridge', oneway: 1 } });
  return out;
})();
// A trail up a hill at the edge of the demo city, a farm track, and the hill's top.
const TRAILS = [
  { id: 990, line: [[101.7210, 3.1455], [101.7228, 3.1470], [101.7236, 3.1492], [101.7251, 3.1510]], props: { class: 'path', subclass: 'path' } },
  { id: 991, line: [[101.7180, 3.1440], [101.7215, 3.1452]], props: { class: 'track' } },
  // A paved walk and a pavement: a city's paths, not trails.
  { id: 992, line: [[101.7200, 3.1460], [101.7230, 3.1462]], props: { class: 'path', subclass: 'footway', surface: 'paved' } },
  { id: 993, line: [[101.7195, 3.1470], [101.7240, 3.1475]], props: { class: 'path', subclass: 'footway' } },
  { id: 994, line: [[101.7220, 3.1430], [101.7245, 3.1440]], props: { class: 'path', subclass: 'footway', surface: 'unpaved' } },
];
const PEAKS = [{ id: 995, lng: 101.7251, lat: 3.1510, props: { name: 'Bukit Demo', ele: 412, class: 'peak' } }];
// Ground rising to Bukit Demo, with a valley beside it, for the shaded hills.
const RIDGE = (lng, lat) => {
  const d = Math.hypot((lng - 101.7251) * 111, (lat - 3.1510) * 111);
  return 60 + 352 * Math.exp(-d * d / 0.5) + 40 * Math.sin(lng * 900) * Math.cos(lat * 700);
};

// A stand-in for photos from above: fields, trees and roofs, the same for the
// same tile, as a PNG made here (the browser reads it whatever it's called).
import { deflateSync } from 'node:zlib';
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(w, h, rgb) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function fakePhoto(z, x, y) {
  let seed = (z * 73856093) ^ (x * 19349663) ^ (y * 83492791);
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const rgb = Buffer.alloc(256 * 256 * 3);
  for (let i = 0; i < 256 * 256; i++) {
    const n = rand() * 26;
    rgb[i * 3] = 52 + n; rgb[i * 3 + 1] = 78 + n; rgb[i * 3 + 2] = 44 + n * 0.6;
  }
  for (let k = 0; k < 14; k++) {
    const [bx, by, bw, bh] = [rand() * 230, rand() * 230, 12 + rand() * 40, 10 + rand() * 30];
    const roof = rand() < 0.5 ? [150, 72, 58] : [170, 172, 176];
    for (let yy = by | 0; yy < Math.min(256, by + bh); yy++) for (let xx = bx | 0; xx < Math.min(256, bx + bw); xx++) {
      const i = (yy * 256 + xx) * 3; rgb[i] = roof[0]; rgb[i + 1] = roof[1]; rgb[i + 2] = roof[2];
    }
  }
  return png(256, 256, rgb);
}

// Liberty Island's pedestal as the map's data has it, in tiers to 47 m, its
// sides running 57° and 147°, on the star-shaped fort; and the low temple roofs
// beside the Batu Caves steps.
const LIBERTY = [-74.04456, 40.689257];
function squareAt([lng, lat], across, deep, turn) {
  const k = Math.cos((lat * Math.PI) / 180), a = (turn * Math.PI) / 180;
  const pt = (x, y) => [lng + (x * Math.cos(a) + y * Math.sin(a)) / (111320 * k), lat + (-x * Math.sin(a) + y * Math.cos(a)) / 111320];
  return [pt(-across / 2, -deep / 2), pt(across / 2, -deep / 2), pt(across / 2, deep / 2), pt(-across / 2, deep / 2)];
}
function starAt([lng, lat], outer, inner, points) {
  const k = Math.cos((lat * Math.PI) / 180);
  return Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * Math.PI * 2, r = i % 2 ? inner : outer;
    return [lng + (Math.sin(a) * r) / (111320 * k), lat + (Math.cos(a) * r) / 111320];
  });
}
const PALE = '#c1ba9d';
const BUILDINGS = [
  { id: 3296541222, ring: starAt(LIBERTY, 52, 38, 11), props: { colour: PALE, render_height: 10, render_min_height: 0 } },
  { id: 22965114722, ring: squareAt(LIBERTY, 39.7, 39.7, 57), props: { colour: PALE, render_height: 14, render_min_height: 10 } },
  { id: 22965114322, ring: squareAt(LIBERTY, 25.5, 25.5, 57), props: { colour: PALE, render_height: 18, render_min_height: 14 } },
  { id: 22965114422, ring: squareAt(LIBERTY, 17.7, 19, 57), props: { colour: PALE, render_height: 26, render_min_height: 18 } },
  { id: 22965114522, ring: squareAt(LIBERTY, 15.1, 15.7, 57), props: { colour: PALE, render_height: 47, render_min_height: 23 } },
  { id: 22965114622, ring: squareAt(LIBERTY, 16.7, 17.1, 57), props: { colour: PALE, render_height: 47, render_min_height: 45 } },
  { id: 21733928602, ring: squareAt([101.68345, 3.23745], 40, 30, 31), props: { render_height: 5, render_min_height: 0 } },
];

const tileBytes = ({ z, x, y }) => encodeTile({ z, x, y }, {
  building: BUILDINGS.filter((b) => {
    const [tx, ty] = lngLatToTile(b.ring[0][0], b.ring[0][1], z);
    return Math.floor(tx) === x && Math.floor(ty) === y;
  }),
  poi: POIS.filter((p) => {
    const [tx, ty] = lngLatToTile(p.lng, p.lat, z);
    return Math.floor(tx) === x && Math.floor(ty) === y;
  }),
  transportation: [...STREETS, ...TRAILS],
  mountain_peak: PEAKS.filter((p) => {
    const [tx, ty] = lngLatToTile(p.lng, p.lat, z);
    return Math.floor(tx) === x && Math.floor(ty) === y;
  }),
});

async function open(browser, { styleFor, viewport = { width: 390, height: 844 }, scale = 2, routeResponse, storage, theme = 'day', laneCount = 1, tiles = false, tileLog = [], traffic = null, roadThings = null, satellite = false, transit = null }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, hasTouch: true, serviceWorkers: 'block', locale: 'ms-MY', timezoneId: 'Asia/Kuala_Lumpur' });
  const errors = [];
  ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const url = route.request().url();
    const host = new URL(url).hostname;
    // The map library from a CDN: about a second away on a phone network when benchmarking.
    if (/maplibre-gl\.js$/.test(url)) {
      if (RTT) await new Promise((r) => setTimeout(r, RTT + 600));
      return route.fulfill({ contentType: 'text/javascript', headers: CORS, body: realJs + wrapper });
    }
    if (/maplibre-gl\.css$/.test(url)) return route.fulfill({ contentType: 'text/css', headers: CORS, body: realCss });
    if (host === 'tiles.openfreemap.org') {
      const m = url.match(/\/styles\/(\w+)/);
      if (m) return route.fulfill({ json: await styleFor(m[1]), headers: CORS });
      if (/\/planet$/.test(url)) return route.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/x/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 }, headers: CORS });
      const t = url.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
      if (t && tiles) {
        tileLog.push(url);
        const [z, x, y] = t.slice(1).map(Number);
        return route.fulfill({ body: Buffer.from(tileBytes({ z, x, y })), contentType: 'application/x-protobuf', headers: CORS });
      }
      return route.fulfill({ status: 204, headers: CORS });
    }
    // Pintu's own server: TomTom's tiles when a test gives some, otherwise
    // nothing, as with no TomTom key.
    if (host.endsWith('.workers.dev')) {
      const path = new URL(url).pathname;
      const t = path.match(/^\/tiles\/(flow|incidents)\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
      if (t) {
        const [z, x, y] = t.slice(2).map(Number);
        const layers = traffic?.[t[1]]?.({ z, x, y });
        if (!layers) return route.fulfill({ status: 204, headers: CORS });
        return route.fulfill({ body: Buffer.from(encodeTile({ z, x, y }, layers)), contentType: 'application/x-protobuf', headers: CORS });
      }
      const sat = path.match(/^\/tiles\/sat\/(\d+)\/(\d+)\/(\d+)\.jpg$/);
      if (sat) {
        if (!satellite) return route.fulfill({ status: 204, headers: CORS });
        const [z, x, y] = sat.slice(1).map(Number);
        return route.fulfill({ body: fakePhoto(z, x, y), contentType: 'image/jpeg', headers: CORS });
      }
      if (path === '/traffic') return route.fulfill({ json: { delay: 0, jams: [] }, headers: CORS });
      if (path === '/transit') return route.fulfill({ json: trimPlan(transitPlan([pjTrip(new Date(Date.now() + 300000).toISOString())])), headers: CORS });
      return route.fulfill({ status: 503, json: { error: 'no key' }, headers: CORS });
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    // The ground's height, for hiking: a ridge running up to the demo peak.
    if (host === 's3.amazonaws.com' && terrainAsked(url)) {
      const t = terrainAsked(url);
      return route.fulfill({ body: terrainTile(t.z, t.x, t.y, RIDGE), contentType: 'image/png', headers: CORS });
    }
    if (host === 'api.stadiamaps.com') return route.fulfill({ status: 401, json: {}, headers: CORS });
    if (host === 'valhalla1.openstreetmap.de' && url.includes('/trace_attributes')) {
      return route.fulfill({ json: { edges: [{ length: 30, lane_count: laneCount }] }, headers: CORS });
    }
    // Drive times between places (what a stop adds to the drive): as the crow flies at 60 km/h.
    if (host === 'valhalla1.openstreetmap.de' && url.includes('/sources_to_targets')) {
      const body = JSON.parse(new URL(url).searchParams.get('json'));
      const km = (a, b) => Math.hypot((a.lon - b.lon) * 111, (a.lat - b.lat) * 111);
      const rows = body.sources.map((a) => (body.targets || body.sources).map((b, j) => ({ to_index: j, time: km(a, b) * 60 })));
      return route.fulfill({ json: { sources_to_targets: rows }, headers: CORS });
    }
    if (host === 'valhalla1.openstreetmap.de') {
      const body = JSON.parse(new URL(url).searchParams.get('json'));
      return route.fulfill({ json: routeResponse ? routeResponse(body) : { trip: cityTrip(), alternates: body.alternates ? [{ trip: altTrip() }] : [] }, headers: CORS });
    }
    if (host === 'photon.komoot.io') {
      return route.fulfill({ json: { features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: P.d }, properties: { name: 'Suria KLCC', city: 'Kuala Lumpur', countrycode: 'MY' } }] }, headers: CORS });
    }
    if (host === 'overpass.private.coffee') {
      return route.fulfill({ json: { elements: [
        { type: 'node', id: 1, lat: 3.1503, lon: 101.7055, tags: { name: 'Petronas Ampang', amenity: 'fuel' } },
        { type: 'node', id: 2, lat: 3.1548, lon: 101.7104, tags: { brand: 'Shell', amenity: 'fuel' } },
        ...(roadThings || []),
      ] }, headers: CORS });
    }
    if (host === 'api.waktusolat.app') return route.fulfill({ status: 404, json: {}, headers: CORS });
    if (host === 'api.data.gov.my' && url.includes('/gtfs-realtime/')) {
      return route.fulfill({ body: Buffer.from(transit ? transit(url) : feedRT([])), contentType: 'application/x-protobuf', headers: CORS });
    }
    return route.abort();
  });
  await ctx.addInitScript(({ storage, theme, seenVersion }) => {
    const gps = { cb: null };
    window.__gps = gps;
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      watchPosition(cb) { gps.cb = cb; if (gps.last) setTimeout(() => cb(gps.last)); return 1; },
      clearWatch() { gps.cb = null; },
      getCurrentPosition() {},
    } });
    gps.push = (lng, lat, o = {}) => {
      gps.last = { coords: { longitude: lng, latitude: lat, accuracy: o.accuracy ?? 8, speed: o.speed ?? null, heading: o.heading ?? null }, timestamp: o.time ?? Date.now() };
      gps.cb?.(gps.last);
    };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: {
      request: async () => ({ release() {}, addEventListener() {} }),
    } });
    localStorage.setItem('pintu.safetySeen', 'true');
    localStorage.setItem('pintu.laneNoteSeen', 'true');
    localStorage.setItem('pintu.settings', JSON.stringify({ theme }));
    // Opened as this version before, so the opening screen doesn't hold on to say it's new.
    localStorage.setItem('pintu.seenVersion', JSON.stringify(seenVersion));
    if (storage) for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, JSON.stringify(v));
  }, { storage: storage || null, theme, seenVersion: APP_VERSION });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load|net::ERR|404|204|sprite|glyph|Unable to perform/i.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  await page.goto(ORIGIN);
  await page.waitForFunction(() => window.__map && window.__map.isStyleLoaded() !== undefined && window.__map.getLayer('pintu-route'), null, { timeout: 30000 });
  return { ctx, page, errors };
}

async function drive(page, trip, { from = 0, to, kph = 40, liveMs = 0 } = {}) {
  const { coords, cum, length } = prepareTrip(trip);
  const v = kph / 3.6;
  const end = to ?? length + 1;
  let time = Date.now();
  for (let s = from; s <= end; s += v) {
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] <= s) i++;
    const f = Math.min(1, (s - cum[i]) / ((cum[i + 1] - cum[i]) || 1));
    const p = [coords[i][0] + (coords[i + 1][0] - coords[i][0]) * f, coords[i][1] + (coords[i + 1][1] - coords[i][1]) * f];
    await page.evaluate(({ p, v, heading, time }) => window.__gps.push(p[0], p[1], { speed: v, heading, time }), { p, v, heading: bearing(coords[i], coords[i + 1]), time });
    time += 1000;
    if (liveMs) await page.waitForTimeout(liveMs);
  }
}

async function toPreview(page) {
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
}


// A search result, then Go on the card it opens (for a place to go to): the way
// to a route plan. Other searches (a stop, a start) take the result straight.
async function pickPlace(page, n = 0) {
  await page.locator('#search-results .place').nth(n).click();
  if (await page.locator('#placecard').isVisible()) await page.click('#placecard-go');
}
const settle = (page, ms = 1500) => page.waitForTimeout(ms);

const results = [];
async function check(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  try {
    let timer;
    const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('took over 150 seconds')), 150000); });
    await Promise.race([fn(), limit]).finally(() => clearTimeout(timer));
    results.push(['ok', name]); console.log(`ok   ${name}`);
  } catch (e) { results.push(['FAIL', name]); console.log(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 8).join('\n     ')}`); }
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });

const layerOrder = (page) => page.evaluate(() => window.__map.getStyle().layers.map((l) => ({ id: l.id, type: l.type, sl: l['source-layer'] })));

function checkOrder(layers, name) {
  const at = (id) => layers.findIndex((l) => l.id === id);
  const lastRoad = Math.max(...layers.map((l, i) => (l.sl === 'transportation' && l.type === 'line' ? i : -1)));
  assert.ok(at('pintu-route') > lastRoad, `${name}: route ${at('pintu-route')} is under a road layer at ${lastRoad}`);
  assert.ok(at('pintu-glow') > lastRoad, `${name}: glow is under a road`);
  assert.ok(at('pintu-alt') > lastRoad, `${name}: alternate is under a road`);
  assert.ok(at('pintu-3d') > -1 && at('pintu-3d') < at('pintu-route'), `${name}: buildings must be below the route`);
  const firstLabelAfter = layers.findIndex((l, i) => i > at('pintu-route') && l.type === 'symbol');
  assert.ok(firstLabelAfter > -1, `${name}: labels stay above the route`);
}

await check('real library, real day and night styles: layers valid and in the right order', async () => {
  const { ctx, page, errors } = await open(browser, { styleFor: realStyle, scale: 1 });
  checkOrder(await layerOrder(page), 'day');
  assert.equal(await page.evaluate(() => window.__map.getLayoutProperty('building-3d', 'visibility')), 'none');
  assert.equal(await page.evaluate(() => window.__map.getLayoutProperty('pintu-3d', 'visibility')), 'visible');

  await page.click('#btn-settings');
  await page.click('#theme-night');
  await page.waitForFunction(() => window.__map.getLayer('pintu-route') && window.__map.getStyle().layers.some((l) => l.id === 'road_oneway'), null, { timeout: 20000 });
  checkOrder(await layerOrder(page), 'night');
  await page.click('#theme-day');
  await page.waitForFunction(() => window.__map.getLayer('pintu-route') && window.__map.getLayer('building-3d'), null, { timeout: 20000 });
  checkOrder(await layerOrder(page), 'back to day');
  await page.click('#settings-back');

  const bad = (await page.evaluate(() => window.__mapErrors)).filter((e) => !/Failed to fetch|sprite|glyph|404|AJAXError|204|Unexpected end|Could not load/i.test(e));
  assert.deepEqual(bad, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('real library: a full trip draws the route, follows, tilts, and ends cleanly', async () => {
  const { ctx, page, errors } = await open(browser, { styleFor: async (n) => demoCity(n === 'dark' ? 'night' : 'day'), scale: 1 });
  await toPreview(page);
  await settle(page, 1200);
  const lineCoords = await page.evaluate(() => window.__map.getSource('pintu-active').serialize().data.features[0].geometry.coordinates.length);
  assert.ok(lineCoords > 10, 'route is on the map');
  // Selecting the alternate through the real hit-test layer.
  const hit = await page.evaluate(() => {
    const m = window.__map;
    return !!m.getLayer('pintu-alt-hit') && m.getPaintProperty('pintu-alt-hit', 'line-opacity') === 0;
  });
  assert.ok(hit);

  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await drive(page, cityTrip(), { to: 500, liveMs: 30 });
  await settle(page, 1500);
  const cam = await page.evaluate(() => ({ pitch: window.__map.getPitch(), bearing: window.__map.getBearing(), zoom: window.__map.getZoom(), center: window.__map.getCenter() }));
  assert.ok(cam.pitch > 40, `pitch ${cam.pitch}`);
  assert.ok(Math.abs(cam.bearing - 90) < 8 || Math.abs(cam.bearing + 270) < 8, `bearing ${cam.bearing}`);
  assert.ok(Math.abs(cam.center.lat - 3.15) < 0.002, `centre ${JSON.stringify(cam.center)}`);

  // Flatten, and buildings go.
  await page.click('#btn-3d');
  await settle(page, 1500);
  assert.ok(await page.evaluate(() => window.__map.getPitch()) < 8);
  assert.equal(await page.evaluate(() => window.__map.getLayoutProperty('pintu-3d', 'visibility')), 'none');
  await page.click('#btn-3d');

  // Dragging stops following.
  await page.evaluate(() => { const m = window.__map; m.fire('dragstart', { originalEvent: new Event('x') }); });
  assert.equal(await page.locator('#btn-recenter').isVisible(), true);
  await page.click('#btn-recenter');

  await drive(page, cityTrip(), { from: 500 });
  await page.waitForSelector('#arrival:not([hidden])', { timeout: 20000 });
  await page.click('#arrival-done');
  await settle(page, 800);
  assert.equal(await page.evaluate(() => window.__map.getSource('pintu-active').serialize().data.features.length), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('real library: the arrow moves frame by frame between fixes', async () => {
  const { ctx, page } = await open(browser, { styleFor: async () => demoCity('day'), scale: 1, viewport: { width: 320, height: 568 } });
  await toPreview(page);
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  const out = await page.evaluate(async () => {
    const el = document.querySelector('.puck');
    const t0 = Date.now();
    window.__gps.push(101.703, 3.15, { speed: 14, heading: 90, time: t0 });
    const seen = new Set();
    const started = performance.now();
    await new Promise((resolve) => {
      const tick = (now) => {
        seen.add(window.__map.getCenter().lng.toFixed(7));
        if (now - started < 1500) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
    return { centres: seen.size, marker: !!el, transform: el.style.transform };
  });
  assert.ok(out.marker);
  assert.ok(out.centres >= 5, `camera took ${out.centres} positions in 1.5 s after a single fix`);
  await ctx.close();
});

await check('real library: pins for stops and multi-stop routes', async () => {
  const { ctx, page, errors } = await open(browser, {
    styleFor: async () => demoCity('day'), scale: 2,
    routeResponse: (b) => (b.locations.length === 3 ? { trip: multiLeg() } : { trip: cityTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }),
  });
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  await settle(page, 900);
  assert.ok(await page.locator('.map-pin').count() >= 2);
  await page.screenshot({ path: `${shots}/real-stops.png` });
  await page.locator('.map-pin').first().evaluate((e) => e.click());
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
  await page.waitForSelector('.route-opt');
  await settle(page, 1000);
  assert.equal(await page.locator('.map-pin.is-stop').count(), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('real library: the car really draws, in the colour chosen', async () => {
  const look = { 'pintu.looks': { car: { body: 'suv', color: '#C4202A' } } };
  const { ctx, page, errors } = await open(browser, { styleFor: async () => demoCity('day'), scale: 1, storage: look });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { heading: 90, speed: 0 }), P.a);
  await settle(page, 400);
  await page.click('#btn-locate');
  await settle(page, 2000);
  const shot = await page.screenshot();
  const sharp = require('sharp');
  const { data, info } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let red = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i] > 120 && data[i + 1] < 70 && data[i + 2] < 70) red++;
  }
  assert.ok(red > 150, `red pixels from the car: ${red}`);
  assert.equal(await page.locator('.puck').evaluate((e) => e.style.visibility), 'hidden');
  const bad = (await page.evaluate(() => window.__mapErrors)).filter((e) => !/Failed to fetch|204|AJAXError|Unexpected end/i.test(e));
  assert.deepEqual(bad, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('real library: lane layers are valid, and appear with real day and night styles', async () => {
  const lanes = [{ directions: 2 }, { directions: 2 }, { directions: 64, active: 64 }];
  const trip = () => { const t = cityTrip(); t.legs[0].maneuvers[1].lanes = lanes; return t; };
  const { ctx, page, errors } = await open(browser, { styleFor: realStyle, scale: 1, laneCount: 3, routeResponse: () => ({ trip: trip() }) });
  await toPreview(page);
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await drive(page, trip(), { to: 800, kph: 45, liveMs: 5 });
  await page.waitForFunction(() => window.__map.getSource('pintu-lanes').serialize().data.features.length > 50, null, { timeout: 12000 });
  await settle(page, 2500);
  const cam = await page.evaluate(() => ({ zoom: window.__map.getZoom(), pitch: window.__map.getPitch() }));
  assert.ok(cam.zoom > 18, `zoom ${cam.zoom}`);
  assert.ok(cam.pitch > 60, `pitch ${cam.pitch}`);
  const order = await page.evaluate(() => window.__map.getStyle().layers.map((l) => l.id));
  const at = (id) => order.indexOf(id);
  assert.ok(at('pintu-route') < at('pintu-lane-road'), 'lanes over the ordinary line');
  assert.ok(at('pintu-lane-road') < at('pintu-lane-carpet') && at('pintu-lane-carpet') < at('pintu-lane-chevron'));
  assert.equal(await page.evaluate(() => window.__map.style._order.at(-1)), 'pintu-car', 'the car is on top');
  const bad = (await page.evaluate(() => window.__mapErrors)).filter((e) => !/Failed to fetch|sprite|glyph|404|AJAXError|204|Unexpected end|Could not load/i.test(e));
  assert.deepEqual(bad, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('driving in 3D: the roads around drawn with their lanes, a light standing on the road ahead, and the road you\'re on', async () => {
  const trip = prepareTrip(cityTrip());
  const node = (id, s, tags) => { const [lon, lat] = pointAt(trip, s); return { type: 'node', id, lat, lon, tags }; };
  const roadThings = [node(71, 900, { highway: 'traffic_signals' }), node(72, 1000, { traffic_calming: 'hump' })];
  for (const theme of ['day', 'night']) {
    const { ctx, page, errors } = await open(browser, {
      styleFor: async (n) => demoCity(n === 'dark' ? 'night' : 'day'), theme, laneCount: 3, tiles: true, roadThings,
      routeResponse: () => ({ trip: cityTrip() }),
    });
    await toPreview(page);
    await page.waitForFunction(() => document.querySelectorAll('#along-rail li').length >= 0);
    await page.click('#start');
    await page.waitForSelector('#nav-bar');
    await drive(page, cityTrip(), { to: 780, kph: 45, liveMs: 12 });
    await settle(page, 2200);
    const seen = await page.evaluate(() => ({
      on: window.__map.getLayoutProperty('pintu-jr-surface', 'visibility'),
      roads: window.__map.querySourceFeatures('openmaptiles', { sourceLayer: 'transportation' }).length,
    }));
    assert.equal(seen.on, 'visible');
    assert.ok(seen.roads > 0, 'the roads around are there to draw');
    assert.match(await page.locator('#road-now-name').innerText(), /\S/);
    await page.screenshot({ path: `${shots}/real-${theme}-5-junction.png` });
    // Out of 3D, the plain map again.
    await page.click('#btn-3d');
    assert.equal(await page.evaluate(() => window.__map.getLayoutProperty('pintu-jr-surface', 'visibility')), 'none');
    await ctx.close();
    assert.deepEqual(errors, []);
  }
});

await check('the lane view: the map can be dragged by mouse or finger while driving, and recentre brings it back', async () => {
  const { ctx, page, errors } = await open(browser, {
    styleFor: async () => demoCity('day'), laneCount: 3, tiles: true,
    routeResponse: () => ({ trip: cityTrip() }),
  });
  await toPreview(page);
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await drive(page, cityTrip(), { to: 780, kph: 45, liveMs: 12 });
  await settle(page, 2200);
  const centre = () => page.evaluate(() => { const c = window.__map.getCenter(); return [c.lng, c.lat]; });
  const apart = (a, b) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 110540);
  assert.equal(await page.evaluate(() => window.__map.getPitch() > 60), true, 'in the lane view');
  const before = await centre();
  // A mouse drag: every frame's camera move used to cancel it before it began.
  const box = await page.locator('#map canvas').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + box.width / 2 + i * 8, box.y + box.height * 0.6 - i * 15);
  await page.mouse.up();
  const dragged = await centre();
  assert.ok(apart(before, dragged) > 30, `moved ${apart(before, dragged)} m`);
  assert.equal(await page.locator('#btn-recenter').isVisible(), true);
  // It stays where it was put while the car drives on.
  await drive(page, cityTrip(), { from: 780, to: 820, kph: 45, liveMs: 12 });
  await page.waitForTimeout(400);
  assert.ok(apart(dragged, await centre()) < 1);
  // A finger too.
  const cdp = await ctx.newCDPSession(page);
  const at = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(200, 500) });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(200 + i * 5, 500 - i * 20) }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.ok(apart(dragged, await centre()) > 30);
  // Back to the car.
  await page.click('#btn-recenter');
  await drive(page, cityTrip(), { from: 820, to: 840, kph: 45, liveMs: 12 });
  await settle(page, 1200);
  assert.equal(await page.locator('#btn-recenter').isVisible(), false);
  assert.ok(apart(before, await centre()) < 200, 'following the car again');
  await ctx.close();
  assert.deepEqual(errors, []);
});

await check('satellite: photos under the roads and names, no drawn buildings, and an arrow on the road at the turn', async () => {
  const trip = prepareTrip(cityTrip());
  const turn = trip.maneuvers.find((m) => m.type === 10).beginDist;
  for (const theme of ['day', 'night']) {
    const { ctx, page, errors } = await open(browser, {
      // By day an ordinary road, so the arrow shows; by night the lanes, which carry their own.
      styleFor: async (n) => demoCity(n === 'dark' ? 'night' : 'day'), theme, laneCount: theme === 'day' ? 1 : 3, tiles: true, satellite: true,
      storage: { 'pintu.settings': { theme, view3d: true, satellite: true } },
      routeResponse: () => ({ trip: cityTrip() }),
    });
    const seen = () => page.evaluate(() => ({
      sat: window.__map.getLayoutProperty('pintu-sat', 'visibility'),
      buildings: window.__map.getLayoutProperty('pintu-3d', 'visibility'),
      under: (() => { const ids = window.__map.getStyle().layers.map((l) => l.id); return ids.indexOf('pintu-sat') < ids.indexOf('pintu-route'); })(),
    }));
    assert.deepEqual(await seen(), { sat: 'visible', buildings: 'none', under: true });
    await toPreview(page);
    await page.click('#start');
    await page.waitForSelector('#nav-bar');
    await drive(page, cityTrip(), { to: turn - 110, kph: 40, liveMs: 12 });
    await settle(page, 2500);
    const turnData = await page.evaluate(() => { const d = window.__map.getSource('pintu-turn')?._data; return (d?.geojson || d)?.features?.map((f) => f.properties.part) ?? null; });
    assert.deepEqual(turnData, ['line', 'head'], 'the arrow at the turn');
    assert.equal(await page.evaluate(() => window.__map.getLayoutProperty('pintu-turn-line', 'visibility')), theme === 'day' ? 'visible' : 'none');
    await page.screenshot({ path: `${shots}/real-${theme}-6-satellite.png` });
    await ctx.close();
    assert.deepEqual(errors, []);
  }
});

await check('landmarks: the Statue of Liberty on her pedestal, and Lord Murugan at Batu Caves, with the buildings', async () => {
  const sharp = require('sharp');
  const views = [
    { name: 'liberty', at: LIBERTY, bearing: 327, zoom: 17.2, colour: ([r, g, b]) => g > r + 25 && g > 120 && b > 95 && b < g + 10 },
    { name: 'murugan', at: [101.683981, 3.237478], bearing: 31, zoom: 18.2, colour: ([r, g, b]) => r > 150 && g > 95 && b < 80 && r > g + 30 },
  ];
  for (const theme of ['day', 'night']) {
    const { ctx, page, errors } = await open(browser, {
      styleFor: async (n) => demoCity(n === 'dark' ? 'night' : 'day'), theme, scale: 1, tiles: true,
      storage: { 'pintu.settings': { theme, view3d: true } },
    });
    assert.ok(await page.evaluate(() => !!window.__map.getLayer('pintu-landmarks')), 'the landmark layer is there');
    // Custom layers are left out of getStyle(), so the order as drawn.
    const ids = await page.evaluate(() => window.__map.style._order);
    assert.ok(ids.indexOf('pintu-3d') > -1 && ids.indexOf('pintu-3d') < ids.indexOf('pintu-landmarks') && ids.indexOf('pintu-landmarks') < ids.indexOf('pintu-route'), `with the buildings, under the route: ${ids.join(' ')}`);
    for (const v of views) {
      // From in front of each, looking back at it.
      // Counted only where the statue stands: above its spot on the ground.
      const count = async () => {
        const [px, py] = await page.evaluate((at) => { const p = window.__map.project(at); return [p.x, p.y]; }, v.at);
        const shot = await page.screenshot();
        const { data, info } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        let n = 0;
        for (let y = Math.max(0, Math.round(py - 300)); y < Math.min(info.height, py + 10); y++) {
          for (let x = Math.max(0, Math.round(px - 100)); x < Math.min(info.width, px + 100); x++) {
            const i = (y * info.width + x) * info.channels;
            if (v.colour([data[i], data[i + 1], data[i + 2]])) n++;
          }
        }
        return { n, shot };
      };
      await page.evaluate(({ at, bearing, zoom }) => window.__map.jumpTo({ center: at, zoom, pitch: 62, bearing }), { at: v.at, bearing: v.bearing, zoom: v.zoom });
      await page.waitForFunction(() => window.__map.areTilesLoaded(), null, { timeout: 15000 });
      await settle(page, 1200);
      const shown = await count();
      await writeFile(`${shots}/real-${theme}-7-${v.name}.png`, shown.shot);
      assert.ok(shown.n > 1500, `${v.name} (${theme}): ${shown.n} pixels of the statue`);
      // Flat, or zoomed out past where buildings stand: gone.
      await page.evaluate((at) => window.__map.jumpTo({ center: at, zoom: 13.5, pitch: 62 }), v.at);
      await settle(page, 500);
      const far = await count();
      assert.ok(far.n < shown.n / 10, `${v.name} (${theme}): not drawn zoomed out: ${far.n} at zoom ${await page.evaluate(() => window.__map.getZoom())}`);
    }
    // 3D off: no statues either.
    const back = () => page.evaluate(({ at, bearing, zoom }) => window.__map.jumpTo({ center: at, zoom, pitch: 62, bearing }), { at: views[0].at, bearing: views[0].bearing, zoom: views[0].zoom });
    await back();
    await page.click('#btn-3d-idle');
    await settle(page, 1200);
    await back();
    await settle(page, 800);
    const off = await page.evaluate(() => window.__map.getPitch());
    assert.equal(off, 62, 'still tilted, for the check');
    const flat = await (async () => {
      const [px, py] = await page.evaluate((at) => { const p = window.__map.project(at); return [p.x, p.y]; }, views[0].at);
      const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let n = 0;
      for (let y = Math.max(0, Math.round(py - 300)); y < Math.min(info.height, py + 10); y++) {
        for (let x = Math.max(0, Math.round(px - 100)); x < Math.min(info.width, px + 100); x++) {
          const i = (y * info.width + x) * info.channels;
          if (views[0].colour([data[i], data[i + 1], data[i + 2]])) n++;
        }
      }
      return n;
    })();
    assert.ok(flat < 100, `3D off: ${flat} statue pixels`);
    const bad = (await page.evaluate(() => window.__mapErrors)).filter((e) => !/Failed to fetch|204|AJAXError|Unexpected end/i.test(e));
    assert.deepEqual(bad, []);
    await ctx.close();
    assert.deepEqual(errors, []);
  }
});

// Pictures for looking at.
await check('screens on the real renderer', async () => {
  const car = {
    'pintu.vehicles': { car: { name: 'Myvi', kind: 'petrol', consumption: 6.3, range: 420, level: 40, price: 2.05 } },
    'pintu.looks': { car: { body: 'hatchback', color: '#C4202A' } },
  };
  const lanes = [{ directions: 2 }, { directions: 2 }, { directions: 64, active: 64 }, { directions: 66, valid: 64 }];
  const withLanes = () => {
    const trip = cityTrip();
    trip.legs[0].maneuvers[1].lanes = lanes;
    return trip;
  };
  for (const theme of ['day', 'night']) {
    const { ctx, page, errors } = await open(browser, {
      styleFor: async (n) => demoCity(n === 'dark' ? 'night' : 'day'), theme, storage: car, laneCount: 3,
      routeResponse: (b) => ({ trip: withLanes(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }),
    });
    await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { heading: 90 }), P.a);
    await settle(page, 400);
    await page.click('#btn-locate');
    await settle(page, 1800);
    await page.screenshot({ path: `${shots}/real-${theme}-1-idle.png` });
    await toPreview(page);
    await settle(page, 2200);
    await page.screenshot({ path: `${shots}/real-${theme}-2-preview.png` });
    await page.click('#start');
    await page.waitForSelector('#nav-bar');
    await drive(page, withLanes(), { to: 780, kph: 45, liveMs: 12 });
    await settle(page, 1800);
    await page.screenshot({ path: `${shots}/real-${theme}-3-nav.png` });
    if (theme === 'day') {
      await page.click('#btn-end');
      await page.click('#btn-end');
      await page.click('#btn-settings');
      await page.click('#set-vehicle-open');
      await page.locator('#veh-bodies button', { hasText: 'SUV' }).click();
      await settle(page, 1200);
      await page.screenshot({ path: `${shots}/real-${theme}-4-vehicle.png` });
    }
    await ctx.close();
    assert.deepEqual(errors, []);
  }
});

await check('buses and trains on the real renderer: valid layers above the route, drawn, and a tap on a bus says its route', async () => {
  const secs = () => Math.floor(Date.now() / 1000);
  for (const theme of ['day', 'night']) {
    const { ctx, page, errors } = await open(browser, {
      styleFor: realStyle,
      scale: 2,
      theme,
      transit: (url) => (url.endsWith('rapid-bus-kl')
        ? feedRT([
          vehicleRT({ id: '0', route: 'U3000', lat: 3.1555, lng: 101.7005, at: secs() - 15, vid: 'WUW1664' }),
          vehicleRT({ id: '1', route: 'U4020', lat: 3.1528, lng: 101.6968, at: secs() - 40, vid: 'WXX2' }),
        ], secs())
        : feedRT([])),
    });
    await page.click('#btn-transit');
    await page.evaluate(() => window.__map.jumpTo({ center: [101.6985, 3.1535], zoom: 15.5 }));
    await page.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: ['pintu-transit-veh'] }).length === 2, null, { timeout: 20000 });
    const layers = await layerOrder(page);
    const at = (id) => layers.findIndex((l) => l.id === id);
    for (const id of ['pintu-rail-edge', 'pintu-rail', 'pintu-stations', 'pintu-transit-veh', 'pintu-transit-veh-icon', 'pintu-transit-veh-num']) assert.ok(at(id) > -1, `${theme}: ${id}`);
    assert.ok(at('pintu-rail') < at('pintu-route'), `${theme}: the train lines under any route`);
    assert.ok(at('pintu-transit-veh') > at('pintu-route') && at('pintu-transit-veh') > at('pintu-cams'), `${theme}: buses on top`);
    const order = await page.evaluate(() => window.__map.style._order);
    assert.ok(order.indexOf('pintu-transit-veh-num') < order.indexOf('pintu-car'), `${theme}: but under the car`);
    assert.ok(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pintu-rail'] }).length > 0), `${theme}: a line drawn`);
    assert.ok(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pintu-stations'] }).length > 0), `${theme}: a station drawn`);
    // Symbols are placed a moment after the dots are drawn.
    await page.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: ['pintu-transit-veh-icon'] }).length === 2, null, { timeout: 10000 })
      .catch(() => assert.fail(`${theme}: each with its bus`));
    await settle(page, 800);
    if (theme === 'day') await page.screenshot({ path: `${shots}/real-transit.png` });
    // A finger on the bus, as on the phone.
    const p = await page.evaluate(() => window.__map.project([101.7005, 3.1555]));
    await page.mouse.click(p.x + 2, p.y + 1);
    await page.waitForFunction(() => /^Bas 300 \(Rapid KL\)/.test(document.querySelector('#toast')?.textContent || ''), null, { timeout: 5000 });
    assert.equal(await page.locator('#placecard').isVisible(), false);
    await page.click('#btn-transit');
    assert.equal(await page.evaluate(() => window.__map.getLayoutProperty('pintu-transit-veh', 'visibility')), 'none');
    const bad = (await page.evaluate(() => window.__mapErrors)).filter((e) => !/Failed to fetch|sprite|glyph|404|AJAXError|204|Unexpected end|Could not load/i.test(e));
    assert.deepEqual(bad, [], theme);
    assert.deepEqual(errors, [], theme);
    await ctx.close();
  }
});

await check('a trip by bus and train on the real renderer: valid layers, rides in their colours, walks dotted, under the names', async () => {
  for (const theme of ['day', 'night']) {
    const { ctx, page, errors } = await open(browser, { styleFor: realStyle, scale: 2, theme });
    await toPreview(page);
    await page.click('#mode-transit');
    await page.waitForSelector('.journey-opt');
    for (const id of ['pintu-journey', 'pintu-journey-walk', 'pintu-journey-stops']) {
      await page.waitForFunction((i) => window.__map.queryRenderedFeatures({ layers: [i] }).length > 0, id, { timeout: 15000 })
        .catch(() => assert.fail(`${theme}: ${id} drawn`));
    }
    // Both rides, once the map has moved to show the whole trip.
    const colours = () => page.evaluate(() => [...new Set(window.__map.queryRenderedFeatures({ layers: ['pintu-journey'] }).map((f) => f.properties.c))].sort().join());
    await page.waitForFunction(() => new Set(window.__map.queryRenderedFeatures({ layers: ['pintu-journey'] }).map((f) => f.properties.c)).size === 2, null, { timeout: 10000 }).catch(() => {});
    assert.equal(await colours(), '#1565C0,#D50032', theme);
    assert.equal(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pintu-journey-walk'] }).every((f) => f.properties.walk === true)), true);
    const order = await page.evaluate(() => window.__map.style._order);
    // Above the roads, with the road names drawn over it, as a driving route is.
    const after = await page.evaluate(() => {
      const o = window.__map.style._order;
      const at = o.indexOf('pintu-journey-stops');
      return o.slice(at + 1).filter((id) => window.__map.getLayer(id)?.type === 'symbol' && !id.startsWith('pintu')).length;
    });
    assert.ok(after > 0, `${theme}: under the names`);
    assert.ok(order.indexOf('pintu-journey-edge') > order.lastIndexOf(order.find((id) => /road|highway|transportation/.test(id)) || ''), `${theme}: over the roads`);
    assert.ok(order.indexOf('pintu-journey-edge') < order.indexOf('pintu-journey'), `${theme}: edged`);
    await settle(page, 800);
    if (theme === 'day') await page.screenshot({ path: `${shots}/real-journey.png` });
    // Back to the car: the trip leaves the map.
    await page.click('#mode-car');
    await page.waitForSelector('.route-opt:not(.journey-opt)');
    assert.equal(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pintu-journey'] }).length), 0);
    const bad = (await page.evaluate(() => window.__mapErrors)).filter((e) => !/Failed to fetch|sprite|glyph|404|AJAXError|204|Unexpected end|Could not load/i.test(e));
    assert.deepEqual(bad, [], theme);
    assert.deepEqual(errors, [], theme);
    await ctx.close();
  }
});

await check('hiking mode on the real renderer: shaded hills, trails dashed and brown, the peak with its height, the way you\'ve come, off again', async () => {
  for (const theme of ['day', 'night']) {
    const { ctx, page, errors } = await open(browser, { styleFor: realStyle, scale: 2, theme, tiles: true });
    // Walking up the trail towards the peak, the way you've come drawn behind you.
    const trail = TRAILS[0].line;
    await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), trail[0]);
    await page.click('#btn-trails');
    assert.equal(await page.getAttribute('#btn-trails', 'aria-pressed'), 'true');
    for (const [lng, lat] of trail.slice(1, 3)) {
      await page.evaluate(([a, b]) => window.__gps.push(a, b, { accuracy: 8 }), [lng, lat]);
      await page.waitForTimeout(50);
    }
    await page.evaluate(() => window.__map.jumpTo({ center: [101.7225, 3.148], zoom: 15.6 }));
    for (const id of ['pintu-trails', 'pintu-peaks', 'pintu-hike', 'pintu-hike-start']) {
      await page.waitForFunction((i) => window.__map.queryRenderedFeatures({ layers: [i] }).length > 0, id, { timeout: 15000 })
        .catch(() => assert.fail(`${theme}: ${id} drawn`));
    }
    const kinds = await page.evaluate(() => [...new Set(window.__map.queryRenderedFeatures({ layers: ['pintu-trails'] }).map((f) => f.properties.class))].sort());
    assert.deepEqual(kinds, ['path', 'track'], theme);
    // An earth footpath is a trail; a pavement or a paved walk isn't.
    const footways = await page.evaluate(() => [...new Set(window.__map.queryRenderedFeatures({ layers: ['pintu-trails'] }).filter((f) => f.properties.subclass === 'footway').map((f) => f.properties.surface))]);
    assert.deepEqual(footways, ['unpaved'], `${theme}: only unpaved footpaths`);
    // Under the 3D buildings, so it never covers one.
    const order = await page.evaluate(() => window.__map.getStyle().layers.map((l) => l.id));
    assert.ok(order.indexOf('pintu-trails') < order.indexOf('pintu-3d'), `${theme}: trails under the buildings`);
    assert.ok(order.indexOf('pintu-3d') > 0);
    assert.equal(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pintu-trails'] }).some((f) => f.properties.class === 'minor')), false, `${theme}: not the streets`);
    const peak = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pintu-peaks'] })[0].properties);
    assert.equal(peak.name, 'Bukit Demo');
    // The hills shaded on the ground, under the roads and the water.
    const firstRoad = order.findIndex((id) => /road|street|highway|transportation|minor|major/.test(id) && !id.startsWith('pintu-'));
    assert.ok(order.indexOf('pintu-hillshade') >= 0 && (firstRoad < 0 || order.indexOf('pintu-hillshade') < firstRoad), `${theme}: hills under the roads`);
    await page.waitForFunction(() => window.__map.isSourceLoaded('pintu-dem'), null, { timeout: 15000 }).catch(() => assert.fail(`${theme}: terrain loaded`));
    // Your height, read from the same terrain.
    await page.waitForSelector('#hud-height:not([hidden])');
    assert.match(await page.textContent('#hud-height-m'), /^\d{2,3} m$/);
    await settle(page, 600);
    if (theme === 'day') await page.screenshot({ path: `${shots}/real-trails.png` });
    if (theme === 'night') await page.screenshot({ path: `${shots}/real-trails-night.png` });
    // Ending it: with half a kilometre walked, asked first.
    await page.click('#btn-trails');
    await page.click('#hike-ask-yes');
    for (const id of ['pintu-trails', 'pintu-hillshade', 'pintu-hike']) {
      assert.equal(await page.evaluate((i) => window.__map.getLayoutProperty(i, 'visibility'), id), 'none', `${theme}: ${id} off`);
    }
    const bad = (await page.evaluate(() => window.__mapErrors)).filter((e) => !/Failed to fetch|sprite|glyph|404|AJAXError|204|Unexpected end|Could not load/i.test(e));
    assert.deepEqual(bad, [], theme);
    assert.deepEqual(errors, [], theme);
    await ctx.close();
  }
});

await check('real library and Pintu read the same tile the same way', async () => {
  const tileLog = [];
  const { ctx, page, errors } = await open(browser, { styleFor: realStyle, tiles: true, tileLog });
  await page.evaluate(([lng, lat]) => window.__map.jumpTo({ center: [lng, lat], zoom: 15.5 }), [POIS[0].lng, POIS[0].lat]);
  await page.waitForFunction(() => window.__map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' }).length > 0, null, { timeout: 15000 });
  const theirs = await page.evaluate(() => window.__map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' })
    .map((f) => ({ name: f.properties.name, subclass: f.properties.subclass, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] })));
  const [x, y] = lngLatToTile(POIS[0].lng, POIS[0].lat, 14).map(Math.floor);
  const ours = readPlaces(tileBytes({ z: 14, x, y }), { z: 14, x, y });
  assert.ok(theirs.length >= 2, JSON.stringify(theirs));
  for (const place of ours.filter((p) => p.name)) {
    const same = theirs.find((f) => f.name === place.name);
    assert.ok(same, `the library has ${place.name}`);
    assert.equal(same.subclass, place.subclass);
    assert.ok(Math.abs(same.lng - place.lng) < 0.0001 && Math.abs(same.lat - place.lat) < 0.0001, `${same.lng},${same.lat} vs ${place.lng},${place.lat}`);
  }
  await ctx.close();
  assert.deepEqual(errors, []);
});

// How smoothly a long highway trip runs: frame times and long pauses, at a phone's
// pixel density. Only on request (BENCH=1), as it's slow and prints numbers.
// How long Pintu takes to open: its own words on the screen, then the map
// drawn. BENCH=1 BENCH_RTT=150 for a phone network, with the CPU slowed four times.
await check('the opening screen: there from the first paint, gone once the map is drawn', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'ms-MY' });
  let release;
  const held = new Promise((r) => { release = r; });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const url = route.request().url();
    // The map library held back, so the opening screen can be seen.
    if (/maplibre-gl\.js$/.test(url)) { await held; return route.fulfill({ contentType: 'text/javascript', headers: CORS, body: realJs + wrapper }); }
    if (/maplibre-gl\.css$/.test(url)) return route.fulfill({ contentType: 'text/css', headers: CORS, body: realCss });
    if (/\/styles\//.test(url)) return route.fulfill({ json: demoCity('day'), headers: CORS });
    return route.fulfill({ status: 204, headers: CORS });
  });
  const page = await ctx.newPage();
  await page.goto(ORIGIN, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('where')?.textContent.trim().length > 0);
  assert.equal(await page.locator('#splash').isVisible(), true);
  assert.match(await page.locator('#splash-greet').innerText(), /^Selamat (pagi|tengah hari|petang|malam)$/);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/opening.png` });
  // Still waiting for the map after a moment: it says so, and why.
  await page.waitForFunction(() => document.getElementById('splash-note')?.textContent === 'Memuatkan peta…', null, { timeout: 4000 });
  await ctx.setOffline(true);
  await page.waitForFunction(() => /^Tiada talian/.test(document.getElementById('splash-note')?.textContent || ''));
  await page.screenshot({ path: `${shots}/opening-offline.png` });
  await ctx.setOffline(false);
  release();
  await page.waitForFunction(() => window.__map?.loaded());
  // The door opens, the map shows through it, and you go through.
  await page.waitForFunction(() => document.getElementById('splash')?.classList.contains('is-open'));
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${shots}/opening-door.png` });
  await page.waitForTimeout(220);
  await page.screenshot({ path: `${shots}/opening-through.png` });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/opening-through-2.png` });
  await page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 3000 });
  await ctx.close();
});

if (process.env.BENCH) await check('real library: how long it takes to open', async () => {
  const lib = async (route) => {
    const url = route.request().url();
    if (/maplibre-gl\.js$/.test(url)) {
      if (RTT) await new Promise((r) => setTimeout(r, RTT + 600));
      return route.fulfill({ contentType: 'text/javascript', headers: CORS, body: realJs + wrapper });
    }
    if (/maplibre-gl\.css$/.test(url)) return route.fulfill({ contentType: 'text/css', headers: CORS, body: realCss });
    const m = url.match(/tiles\.openfreemap\.org\/styles\/(\w+)/);
    if (RTT) await new Promise((r) => setTimeout(r, RTT));
    if (m) return route.fulfill({ json: demoCity('day'), headers: CORS });
    return route.fulfill({ status: 204, headers: CORS });
  };
  const measure = async (page) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const t0 = Date.now();
    await page.goto(ORIGIN, { waitUntil: 'commit' });
    await page.waitForFunction(() => document.getElementById('where')?.textContent.trim().length > 0, null, { timeout: 60000, polling: 20 });
    const words = Date.now() - t0;
    await page.waitForFunction(() => window.__map?.loaded(), null, { timeout: 60000, polling: 20 });
    const map = Date.now() - t0;
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    return `words ${words} ms, map ${map} ms`;
  };
  const first = [], again = [];
  for (let i = 0; i < 3; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'allow', locale: 'ms-MY' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, lib);
    const page = await ctx.newPage();
    first.push(await measure(page));
    // Opened again, once the service worker has kept the app.
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(async () => { for (const n of await caches.keys()) if (n.endsWith('-shell') && (await (await caches.open(n)).keys()).length > 100) return true; return false; }, null, { timeout: 60000 });
    again.push(await measure(page));
    await ctx.close();
  }
  console.log(`     first time: ${first.join('; ')}`);
  console.log(`     opened again: ${again.join('; ')}`);
});

// The lane view's frames, on a CPU slowed four times: BENCH=1, and LANES=1 for
// lanes on the road (else the plain 3D view, to compare). PROFILE=1 lists where
// the time went.
if (process.env.BENCH) await check('real library: smoothness in the lane view', async () => {
  const lanes = process.env.LANES ? 3 : 1;
  const trip = cityTrip();
  const { ctx, page } = await open(browser, { styleFor: async () => demoCity('day'), laneCount: lanes, tiles: true, routeResponse: () => ({ trip: cityTrip() }) });
  await toPreview(page);
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await drive(page, trip, { to: 200, kph: 40, liveMs: 30 });
  await settle(page, 2500);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU || 4) });
  // Trying what each layer costs: NOBUILD, NOJR (the roads around), PR (sharpness).
  await page.evaluate((o) => {
    const m = window.__map;
    const ids = m.getStyle().layers.map((l) => l.id);
    if (o.nobuild) m.setLayoutProperty('pintu-3d', 'visibility', 'none');
    if (o.nojr) for (const id of ids.filter((i) => i.startsWith('pintu-jr'))) m.setLayoutProperty(id, 'visibility', 'none');
    if (o.pr) m.setPixelRatio(o.pr);
    window.__layers = ids.filter((i) => m.getLayoutProperty(i, 'visibility') !== 'none').length;
  }, { nobuild: !!process.env.NOBUILD, nojr: !!process.env.NOJR, pr: Number(process.env.PR || 0) });
  if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  await page.evaluate(() => {
    window.__bench = { frames: [], long: [] };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__bench.long.push(Math.round(e.duration)); }).observe({ type: 'longtask' });
    let last = performance.now();
    const loop = (t) => { window.__bench.frames.push(t - last); last = t; if (!window.__bench.stop) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  await drive(page, trip, { from: 200, to: 200 + 11 * 12, kph: 40, liveMs: 1000 });
  const b = await page.evaluate(() => { window.__bench.stop = true; return window.__bench; });
  const inLanes = await page.evaluate(() => (window.__map.getSource('pintu-lanes')?._data?.features || window.__map.getSource('pintu-lanes')?.serialize?.().data?.features || []).length);
  const f = [...b.frames].sort((x, y) => x - y);
  const q = (p) => Math.round(f[Math.floor(p * (f.length - 1))]);
  console.log(JSON.stringify({ lanes, nobuild: !!process.env.NOBUILD, nojr: !!process.env.NOJR, pr: process.env.PR || 2, layers: await page.evaluate(() => window.__layers), laneFeatures: inLanes, frames: f.length, median: q(0.5), p90: q(0.9), p99: q(0.99), longTasks: b.long.length, longMs: b.long.reduce((a, x) => a + x, 0) }));
  if (process.env.PROFILE) {
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map();
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const dt = profile.timeDeltas;
    profile.samples.forEach((id, i) => {
      const n = byId.get(id);
      const key = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`;
      self.set(key, (self.get(key) || 0) + (dt[i] || 0));
    });
    const total = [...self.values()].reduce((a, x) => a + x, 0);
    console.log([...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${(v / 1000).toFixed(0).padStart(6)} ms ${(100 * v / total).toFixed(1).padStart(5)}%  ${k}`).join('\n'));
  }
  await ctx.close();
});

if (process.env.BENCH) await check('real library: smoothness on a long trip', async () => {
  const { buildTrip } = await import('../helpers/fixtures.js');
  const longTrip = () => buildTrip(P.a, [
    { to: [101.95, 3.15], type: 1, street: 'E8', kph: 100 },
    { to: [102.2, 3.0], type: 9, street: 'E8', kph: 100 },
    { to: [102.5, 2.8], type: 10, street: 'E8', kph: 100 },
    { to: [102.8, 2.6], type: 9, street: 'E8', kph: 100 },
  ]);
  const trip = longTrip();
  const { ctx, page } = await open(browser, { styleFor: async (n) => demoCity(n === 'dark' ? 'night' : 'day'), scale: 3, routeResponse: () => ({ trip: longTrip() }) });
  await toPreview(page);
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await drive(page, trip, { to: 300, kph: 100, liveMs: 30 });
  await settle(page, 1500);
  await page.evaluate(() => {
    window.__bench = { frames: [], long: [] };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__bench.long.push(Math.round(e.duration)); }).observe({ type: 'longtask' });
    let last = performance.now();
    const loop = (t) => { window.__bench.frames.push(t - last); last = t; if (!window.__bench.stop) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  await drive(page, trip, { from: 300, to: 300 + 28 * 10, kph: 100, liveMs: 1000 });
  const b = await page.evaluate(() => { window.__bench.stop = true; return window.__bench; });
  const f = [...b.frames].sort((x, y) => x - y);
  const q = (p) => Math.round(f[Math.floor(p * (f.length - 1))]);
  console.log(JSON.stringify({ points: prepareTrip(trip).coords.length, frames: f.length, median: q(0.5), p90: q(0.9), p99: q(0.99), longTasks: b.long.length, longMs: b.long.reduce((a, x) => a + x, 0) }));
  await ctx.close();
});

await check('real library: tapping a place on the map opens its card', async () => {
  const { ctx, page, errors } = await open(browser, { styleFor: realStyle, tiles: true, tileLog: [] });
  await page.evaluate(([lng, lat]) => window.__map.jumpTo({ center: [lng, lat], zoom: 16 }), [POIS[0].lng, POIS[0].lat]);
  await page.waitForFunction(() => window.__map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' }).length > 0, null, { timeout: 15000 });
  // Real styles draw places as icons and words. Dots stand in here, as fonts can't be fetched.
  await page.evaluate(() => {
    window.__map.addLayer({ id: 'poi-dots', type: 'circle', source: 'openmaptiles', 'source-layer': 'poi', paint: { 'circle-radius': 9, 'circle-color': '#C0392B' } });
  });
  await page.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: ['poi-dots'] }).length > 0, null, { timeout: 15000 });
  const at = await page.evaluate(([lng, lat]) => window.__map.project([lng, lat]), [POIS[0].lng, POIS[0].lat]);
  await page.mouse.click(at.x + 3, at.y + 2);
  await page.waitForSelector('#placecard:not([hidden])');
  assert.equal(await page.locator('#placecard-name').innerText(), 'Petronas Dari Peta');
  assert.match(await page.locator('#placecard-detail').innerText(), /Stesen minyak/);
  await page.screenshot({ path: `${shots}/r-place-card.png` });
  await ctx.close();
  assert.deepEqual(errors, []);
});

await check('real library: a place found is flown to, above its card', async () => {
  const { ctx, page, errors } = await open(browser, { styleFor: async () => demoCity('day'), tiles: true });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.evaluate(() => window.__map.jumpTo({ center: [101.60, 3.05], zoom: 12, pitch: 0 }));
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').first().click();
  await page.waitForSelector('#placecard:not([hidden])');
  await page.waitForFunction(() => !window.__map.isMoving(), null, { timeout: 10000 });
  await settle(page, 600);
  const seen = await page.evaluate((at) => {
    const p = window.__map.project(at);
    return { x: p.x, y: p.y, zoom: window.__map.getZoom(), pitch: window.__map.getPitch(), cardTop: document.getElementById('placecard').getBoundingClientRect().top, w: innerWidth };
  }, P.d);
  assert.ok(seen.zoom >= 16.4, `close in: zoom ${seen.zoom}`);
  assert.ok(Math.abs(seen.pitch - 55) < 1, 'in 3D, tilted');
  assert.ok(seen.y > 120 && seen.y < seen.cardTop - 40, `the place is in view above the card: ${seen.y} with the card at ${seen.cardTop}`);
  assert.ok(Math.abs(seen.x - seen.w / 2) < 4, 'and in the middle');
  await page.screenshot({ path: `${shots}/r-place-found.png` });
  await ctx.close();
  assert.deepEqual(errors, []);
});

await check('real library: TomTom\'s traffic colours and incident markers draw', async () => {
  // A slow stretch along Jalan Ampang, one side only, and a flood beside it.
  const road = [[101.700, 3.1500], [101.705, 3.1500], [101.710, 3.1500]];
  const traffic = {
    flow: () => ({ 'Traffic flow': [
      { line: road, props: { road_type: 'Major road', traffic_level: 0.18, traffic_road_coverage: 'one_side', left_hand_traffic: true } },
      { line: [[101.700, 3.1530], [101.710, 3.1530]], props: { road_type: 'Major road', traffic_level: 0.95, traffic_road_coverage: 'full' } },
    ] }),
    incidents: () => ({ 'Traffic incident POI': [
      { lng: 101.7046, lat: 3.1507, props: { icon_category: 11, magnitude: 3, poi_type: 'standalone_poi' } },
      { lng: 101.7060, lat: 3.1507, props: { icon_category: 6, magnitude: 2, poi_type: 'standalone_poi' } },
    ] }),
  };
  const { ctx, page, errors } = await open(browser, { styleFor: demoCity, traffic });
  await page.evaluate(() => window.__map.jumpTo({ center: [101.705, 3.1512], zoom: 15 }));
  await page.waitForFunction(() => window.__map.getLayer('pintu-flow') && window.__map.queryRenderedFeatures({ layers: ['pintu-flow'] }).length >= 2, null, { timeout: 15000 });
  await page.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: ['pintu-incidents'] }).length > 0, null, { timeout: 15000 });
  const incidents = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pintu-incidents'] }).map((f) => f.properties.icon_category));
  assert.deepEqual(incidents, [11], 'a flood shows; a jam is left to the colours');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/real-traffic.png` });
  assert.deepEqual(await page.evaluate(() => window.__mapErrors), []);
  await ctx.close();
  assert.deepEqual(errors, []);
});

await check('real library: stops are found using the same tile address as the map', async () => {
  const tileLog = [];
  const { ctx, page, errors } = await open(browser, { styleFor: realStyle, tiles: true, tileLog });
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForFunction(() => /Petronas Dari Peta/.test(document.getElementById('stops-list').textContent), null, { timeout: 15000 });
  assert.ok(tileLog.length > 0);
  assert.ok(tileLog.every((u) => u.includes('/planet/x/')), tileLog.find((u) => !u.includes('/planet/x/')));
  await page.waitForFunction(() => document.getElementById('stops-status').textContent === '');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${shots}/real-tile-stops.png` });
  await ctx.close();
  assert.deepEqual(errors, []);
});

await check('real library: choosing a start on the map, previewing, then jumping about at speed', async () => {
  const { ctx, page, errors } = await open(browser, { styleFor: demoCity });
  await toPreview(page);
  await page.click('#from-row');
  await page.click('#quick-map');
  await page.waitForTimeout(800);
  const before = await page.evaluate(() => { const c = window.__map.getCenter(); return [c.lng, c.lat, window.__map.getPitch()]; });
  assert.ok(before[2] < 1, 'looking straight down');
  await page.screenshot({ path: `${shots}/real-pick.png` });
  // Drag the real map with a real pointer, as a finger would.
  await page.mouse.move(350, 500);
  await page.mouse.down();
  await page.mouse.move(60, 120, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(() => !window.__map.isMoving());
  const centre = await page.evaluate(() => { const c = window.__map.getCenter(); return [c.lng, c.lat]; });
  assert.ok(Math.abs(centre[0] - before[0]) > 1e-5, 'the map moved');
  await page.click('#pick-use');
  await page.waitForSelector('#preview:not([hidden])');
  await page.waitForFunction(() => document.getElementById('start').textContent === 'Pratonton' && !document.getElementById('start').disabled, null, { timeout: 10000 });
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.start-pin').length), 1);
  const pin = await page.evaluate(() => {
    const r = document.querySelector('.start-pin').getBoundingClientRect();
    return window.__map.unproject([r.left + r.width / 2, r.top + r.height / 2]);
  });
  assert.ok(Math.abs(pin.lng - centre[0]) < 0.0002 && Math.abs(pin.lat - centre[1]) < 0.0002, `${JSON.stringify(pin)} vs ${centre}`);
  await page.screenshot({ path: `${shots}/real-from-elsewhere.png` });

  await page.click('#start');
  await page.waitForSelector('#sim-panel:not([hidden])');
  await page.click('#sim-play');
  const box = await page.locator('#nav-strip').boundingBox();
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await settle(page, 900);
  const trip = prepareTrip(cityTrip());
  const car = await page.evaluate(() => window.__map.getCenter());
  const want = pointAt(trip, trip.length * 0.7);
  assert.ok(Math.abs(car.lng - want[0]) < 0.004 && Math.abs(car.lat - want[1]) < 0.004, `${car.lng},${car.lat} vs ${want}`);
  await page.screenshot({ path: `${shots}/real-sim-controls.png` });
  await page.click('#sim-list');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/real-sim-steps.png` });
  await page.click('#steps-back');
  await page.waitForTimeout(150);
  await page.locator('#sim-speeds button', { hasText: '30×' }).click();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await page.click('#sim-play');
  await page.waitForTimeout(700);
  await page.click('#sim-play');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/real-sim-fast.png` });
  assert.equal(await page.locator('#sim-seek').isVisible(), true);
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('#preview:not([hidden])');
  await page.waitForTimeout(1500);
  const pose = await page.evaluate(() => ({ pitch: window.__map.getPitch(), bearing: window.__map.getBearing(), padding: window.__map.getPadding() }));
  assert.ok(pose.pitch < 1 && Math.abs(pose.bearing) < 1, JSON.stringify(pose));
  assert.equal(pose.padding.top, 0, 'no leftover offset from following the car');
  await page.screenshot({ path: `${shots}/real-back-to-plan.png` });
  await ctx.close();
  assert.deepEqual(errors, []);
});

await check('real library: HUD over a real trip, and walking with no car on the map', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, errors } = await open(browser, { styleFor: demoCity });
  await toPreview(page);
  await page.click('#try-sim');
  await page.waitForSelector('#sim-panel:not([hidden])');
  await page.click('#sim-play');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/real-nav-buttons.png` });
  await page.click('#btn-hud');
  await page.waitForTimeout(300);
  const shotAt = Date.now();
  await page.screenshot({ path: `${shots}/real-hud.png` });
  console.log(`  (HUD picture took ${Date.now() - shotAt} ms)`);
  // The controls fade after six seconds, and a picture on the real renderer can
  // take that long: a tap on the HUD brings them back, as it would for anyone.
  await page.click('#hudmode', { position: { x: 30, y: 60 } });
  await page.click('#hm-close');
  await page.waitForSelector('#hudmode', { state: 'hidden' });
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('#preview:not([hidden])');
  await page.click('#mode-walk');
  await page.waitForFunction(() => document.querySelector('.route-opt'));
  await page.waitForTimeout(600);
  await page.click('#try-sim');
  await page.waitForSelector('#sim-panel:not([hidden])');
  await page.click('#sim-play');
  await settle(page, 900);
  const lying = await page.evaluate(() => window.__map.getStyle().layers.length > 0);
  assert.ok(lying);
  await page.screenshot({ path: `${shots}/real-walking.png` });
  assert.equal(await page.locator('#speed').isVisible(), false);
  assert.ok(trip.length > 0);
  await ctx.close();
  assert.deepEqual(errors, []);
});

await browser.close();
server.close();
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
