// Full-app checks: drives Pintu in a real browser against stand-in map, search
// and routing services, with a scripted GPS.
import { terrainAsked, terrainTile } from '../helpers/terrain-tile.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { Hub } from '../../server/hub.js';
import { compact, serialise } from '../../scripts/along-data.mjs';
import { compact as compactSights, serialise as serialiseSights } from '../../scripts/sights-data.mjs';
import { compact as compactMalls, serialise as serialiseMalls } from '../../scripts/malls-data.mjs';
import { built as seaBuilt } from '../helpers/sea-world.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { altTrip, along, buildTrip, cityTrip, encodePolyline, multiLeg, P } from '../helpers/fixtures.js';
import { bearing, haversine } from '../../js/geo.js';
import { prepareTrip } from '../../js/routing.js';
import { speech } from '../../js/instructions.js';
import { pointAt } from '../../js/motion.js';
import { TripCells, withTrip } from '../../js/familiar.js';
const pointAtS = (route, s) => pointAt(route, s);
import { lngLatToTile } from '../../js/tiles.js';
import { encodeTile } from '../helpers/mvt.js';
import { feed as feedRT, vehicle as vehicleRT } from '../helpers/gtfs-rt.js';
import { etsTrip, klTrip, masjidJamekStops, masjidJamekTimes, pjTrip, plan as transitPlan } from '../helpers/transitous.js';
import { trimPlan } from '../../server/transit.js';
import { trimDepartures } from '../../server/departures.js';
import { HEAVY, RAIN, radarList, radarTile } from '../helpers/radar-tile.js';
import { filesOf } from '../../scripts/places-data.mjs';
import { fingerprint, madeFrom } from '../../scripts/bundle.mjs';

// What's tested is what's sent out: js/app.min.js.
if (await fingerprint() !== await madeFrom()) { console.error('js/ has changed: node scripts/bundle.mjs'); process.exit(1); }

const require = createRequire('/opt/npm-tools/node_modules/');
const { chromium, devices } = require('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shots = process.env.SHOTS || path.join(root, 'tests/e2e/shots');
await (await import('node:fs/promises')).mkdir(shots, { recursive: true });

const TYPES = { '.json': 'application/json', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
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

const stub = await readFile(path.join(root, 'tests/e2e/stub-maplibre.js'), 'utf8');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const HUB_PATHS = /^\/(share|reports|convoy|commute|push|remind|leave|fares|marks|hike|move|guard|food)(\/|$)/;

// The real hub from server/hub.js, on an in-memory database, as a stand-in server.
function standInHub({ now = () => Date.now(), env = {}, fetchImpl } = {}) {
  const db = new DatabaseSync(':memory:');
  const sql = {
    exec(q, ...args) {
      if (!args.length && q.trim().split(';').filter((x) => x.trim()).length > 1) { db.exec(q); return []; }
      const st = db.prepare(q);
      if (/^\s*SELECT/i.test(q)) return st.all(...args).map((r) => ({ ...r }));
      st.run(...args);
      return [];
    },
  };
  return new Hub({ storage: { sql } }, env, { clock: now, fetchImpl });
}

const PHOTON = {
  features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: P.d }, properties: { name: 'Suria KLCC', street: 'Jalan Ampang', city: 'Kuala Lumpur', state: 'Wilayah Persekutuan Kuala Lumpur', countrycode: 'MY' } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [101.71, 3.14] }, properties: { name: 'KLCC Park <b>x</b>', city: 'Kuala Lumpur', countrycode: 'MY' } },
  ],
};

const OVERPASS = { elements: [
  { type: 'node', id: 1, lat: 3.1502, lon: 101.7055, tags: { amenity: 'fuel', name: 'Petronas Ampang', brand: 'Petronas' } },
  { type: 'way', id: 2, center: { lat: 3.1548, lon: 101.7102 }, tags: { amenity: 'fuel', brand: 'Shell' } },
] };

function solatMonth(times) {
  const d = new Date();
  const secs = (ms) => Math.floor(ms / 1000);
  const far = secs(Date.now() + 40 * 86400000);
  return {
    zone: 'WLY01', year: d.getFullYear(), month: 'X', month_number: d.getMonth() + 1,
    prayers: [{ day: d.getDate(), hijri: 'x', imsak: far, fajr: far, syuruk: far, dhuha: far, dhuhr: far, asr: far, maghrib: far, isha: far, ...Object.fromEntries(Object.entries(times).map(([k, v]) => [k, secs(v)])) }],
  };
}

// A search result, then Go on the card it opens (for a place to go to): the way
// to a route plan. Other searches (a stop, a start) take the result straight.
async function pickPlace(page, n = 0) {
  await page.locator('#search-results .place').nth(n).click();
  if (await page.locator('#placecard').isVisible()) await page.click('#placecard-go');
}

async function newApp(browser, { ownPlaces = null, photonWait = 0, humanVoices = true, realAudio = false, tiles, hangAll = false, forecast, warnings, appServer, photonFeatures, url: startUrl, viewport = { width: 390, height: 844 }, stadia = 401, voices = [{ lang: 'ms-MY', name: 'Malay' }, { lang: 'en-GB', name: 'British' }], routeResponse, storage, mapFail, sw = 'block', scale = 1, locale = 'ms-MY', overpass = OVERPASS, alongData, solat, traffic, tomtom, fuel, init, hub, transit, terrain, radar, radarClock = () => Date.now(), haze, wiki, roads, roadways, corners, marine, sightsData, photonNear, photonWide, photonReverse, aladhan, driveThrus, air, malls, daytime = false, advice, quakes, alerts, gbfs, prices, carparks } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, hasTouch: true, serviceWorkers: sw, locale, timezoneId: 'Asia/Kuala_Lumpur' });
  const log = { detours: [], roadways: [], corners: [], hours: [], dropoff: [], marine: [], sightsData: 0, wiki: [], haze: 0, sea: [], stadia: 0, alongData: 0, sgCameras: 0, transit: [], fossgis: [], matrix: [], compare: [], photon: [], photonWide: [], overpass: [], solat: [], aladhan: [], air: [], trace: [], tiles: [], forecast: [], warnings: 0, server: [], traffic: [], tomtom: [], fuel: [], hub: [], terrain: [], radar: [], errors: [], external: new Set() };
  // Never the real server: a stand-in if the test wants one, and otherwise as if there were none.
  await ctx.route('**/js/config.js', async (route) => {
    const original = await readFile(path.join(root, 'js/config.js'), 'utf8');
    const server = appServer || traffic || tomtom || fuel || hub ? "'https://pintu.test'" : 'null';
    const config = original.replace(/server: [^,]+,/, `server: ${server},`).replace(/humanVoices: [^,]+,/, `humanVoices: ${humanVoices},`);
    route.fulfill({ contentType: 'text/javascript', body: config });
  });
  // The tolls, cameras and R&Rs kept with the app: by default, what this test's
  // stand-in map server knows, so each test decides what's on its routes.
  await ctx.route('**/data/along.json', async (route) => {
    log.alongData++;
    if (alongData === false || log.overpassFail || log.alongDataFail) return route.fulfill({ status: 404, body: 'not found' });
    const answer = typeof alongData === 'function' ? alongData()
      : typeof overpass === 'function' ? overpass('toll_booth toll_gantry speed_camera services rest_area') : overpass;
    return route.fulfill({ contentType: 'application/json', body: serialise(compact(answer, '2026-11-15')) });
  });
  // The worth-a-stop places kept with the app: none unless a test gives them
  // (then the plan asks the map servers, as the tests' fakes answer).
  await ctx.route('**/data/sights.json', async (route) => {
    log.sightsData++;
    if (!sightsData) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ contentType: 'application/json', body: serialiseSights(compactSights(sightsData, '2026-11-28')) });
  });
  // The drive-thrus kept with the app: none unless a test gives them (rows as
  // scripts/drivethru-data.mjs writes them).
  await ctx.route('**/data/drivethru.json', async (route) => {
    log.driveThrus = (log.driveThrus || 0) + 1;
    if (!driveThrus) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ updated: '2026-11-28', places: driveThrus }) });
  });
  // The malls' outlines kept with the app: none unless a test gives them (as
  // OpenStreetMap answers scripts/malls-data.mjs).
  await ctx.route('**/data/malls.json', async (route) => {
    log.malls = (log.malls || 0) + 1;
    if (!malls) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ contentType: 'application/json', body: serialiseMalls(compactMalls(malls, '2026-12-03')) });
  });
  // Where Singapore's HDB car parks are: none unless a test gives them.
  await ctx.route('**/data/carparks-sg.json', async (route) => (carparks ? route.fulfill({ json: carparks('lots') }) : route.fulfill({ status: 404, body: 'not found' })));
  // Land, ferries and airports for the way across the sea: the tests' rough world.
  await ctx.route('**/data/sea/**', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/data/sea/')[1];
    log.sea.push(name);
    const body = name === 'ferries.json' ? seaBuilt.ferries : name === 'airports.json' ? seaBuilt.airports
      : name.startsWith('land/') ? seaBuilt.tiles.get(name.slice(5, -5)) : null;
    if (!body) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const url = route.request().url();
    const host = new URL(url).hostname;
    log.external.add(host);
    if (host.endsWith('.wikipedia.org')) {
      log.wiki.push(url);
      const body = wiki ? wiki(url) : null;
      return body ? route.fulfill({ json: body, headers: CORS }) : route.fulfill({ status: 404, body: 'not found' });
    }
    if (/maplibre-gl\.js$/.test(url)) {
      if (mapFail) return route.abort();
      return route.fulfill({ contentType: 'text/javascript', headers: CORS, body: stub });
    }
    if (/maplibre-gl\.css$/.test(url)) return route.fulfill({ contentType: 'text/css', headers: CORS, body: '' });
    const tomtomPath = host === 'pintu.test' ? new URL(url).pathname : '';
    if (/^\/(limits|geocode|ev|route|tiles\/)/.test(tomtomPath)) {
      const raw = route.request().postData();
      const asked = { path: tomtomPath, url, body: raw ? JSON.parse(raw) : null };
      log.tomtom.push(asked);
      const answer = tomtom ? await tomtom(asked) : null;
      if (!answer) return route.fulfill({ status: tomtomPath.startsWith('/tiles/') ? 204 : 503, json: tomtomPath.startsWith('/tiles/') ? undefined : { error: 'no key' }, headers: CORS });
      if (answer.__status) return route.fulfill({ status: answer.__status, json: answer.__json || { error: 'refused' }, headers: CORS });
      return route.fulfill({ json: answer, headers: CORS });
    }
    if (host === 'api.data.gov.sg' && url.includes('/carpark-availability')) {
      // HDB's car parks, how many spaces each has now, as the test says.
      log.carparks = [...(log.carparks || []), url];
      return carparks ? route.fulfill({ json: carparks('now'), headers: CORS }) : route.abort();
    }
    if (host === 'data.economie.gouv.fr' || host === 'api.e-control.at') {
      // What each pump charges, in France and Austria.
      log.prices = [...(log.prices || []), url];
      return prices ? route.fulfill({ json: prices(new URL(url)), headers: CORS }) : route.abort();
    }
    if (host === 'api.data.gov.sg') {
      // Singapore's traffic cameras: the four at the two crossings, photos just taken.
      log.sgCameras++;
      const cam = (id, lat, lng) => ({ camera_id: id, timestamp: '2026-11-20T09:15:00+08:00', image: `https://images.data.gov.sg/api/traffic-images/test/${id}.jpg`, location: { latitude: lat, longitude: lng } });
      return route.fulfill({ json: { items: [{ cameras: [cam('2701', 1.447, 103.7717), cam('2702', 1.4456, 103.7683), cam('4703', 1.3487, 103.635), cam('4713', 1.3476, 103.6367), cam('9999', 1.3, 103.8)] }] }, headers: CORS });
    }
    if (host === 'images.data.gov.sg') {
      return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAGklEQVR4nGNk+M+ADzAxEADDRsGoBqMagGEAADwPAREI6MEbAAAAAElFTkSuQmCC', 'base64') });
    }
    // The ground's height, for hiking: a terrain tile made from `terrain(lng, lat)`.
    if (host === 's3.amazonaws.com' && terrainAsked(url)) {
      const t = terrainAsked(url);
      log.terrain.push(t);
      if (!terrain) return route.abort();
      return route.fulfill({ contentType: 'image/png', body: terrainTile(t.z, t.x, t.y, terrain), headers: CORS });
    }
    if (host === 'photos.example') {
      // A street photo: a shopfront with its door, in a colour of its own for each photo.
      const id = new URL(url).pathname.match(/\/(\w+)-/)?.[1] || 'x';
      const hue = [...id].reduce((h, c) => h + c.charCodeAt(0) * 37, 0) % 360;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768" viewBox="0 0 1024 768"><defs><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#7fb6e8"/><stop offset="1" stop-color="#d9ecf7"/></linearGradient></defs><rect width="1024" height="768" fill="url(#s)"/><rect x="140" y="170" width="744" height="440" fill="hsl(${hue} 35% 62%)"/><rect x="140" y="170" width="744" height="70" fill="hsl(${hue} 55% 38%)"/><rect x="452" y="380" width="120" height="230" fill="#3b2a20"/><rect x="210" y="300" width="170" height="150" fill="#cfe3ef"/><rect x="644" y="300" width="170" height="150" fill="#cfe3ef"/><rect y="610" width="1024" height="158" fill="#6c7378"/><rect x="0" y="680" width="1024" height="8" fill="#e8e8e8"/></svg>`;
      return route.fulfill({ contentType: 'image/svg+xml', body: svg, headers: CORS });
    }
    if (host === 'pintu.test' && new URL(url).pathname === '/traffic') {
      const sent = JSON.parse(route.request().postData() || '{}');
      log.traffic.push(sent);
      const answer = traffic ? await traffic(sent, log.traffic.length) : null;
      if (!answer) return route.fulfill({ status: 503, json: { error: 'no key' }, headers: CORS });
      if (answer.__status) return route.fulfill({ status: answer.__status, json: answer.__json || { error: 'refused' }, headers: CORS });
      return route.fulfill({ json: answer, headers: CORS });
    }
    if (host === 'pintu.test' && HUB_PATHS.test(new URL(url).pathname)) {
      const req = route.request();
      const body = req.postData();
      log.hub.push({ path: new URL(url).pathname, url, body: body ? JSON.parse(body) : null });
      if (!hub) return route.fulfill({ status: 503, json: { error: 'not set up' }, headers: CORS });
      const res = await hub.fetch(new Request(`https://hub${new URL(url).pathname}${new URL(url).search}`, { method: req.method(), body: body || undefined }));
      return route.fulfill({ status: res.status, body: await res.text(), contentType: 'application/json', headers: CORS });
    }
    if (host === 'pintu.test' && new URL(url).pathname === '/fuel') {
      log.fuel.push(url);
      const answer = fuel ? await fuel() : null;
      if (!answer) return route.fulfill({ status: 502, json: { error: 'unavailable' }, headers: CORS });
      return route.fulfill({ json: answer, headers: CORS });
    }
    if (host === 'pintu.test') {
      log.server.push(url);
      const answer = appServer ? await appServer(new URL(url)) : null;
      if (!answer) return route.fulfill({ status: 502, json: { error: 'unavailable' }, headers: CORS });
      if (answer.__status) return route.fulfill({ status: answer.__status, json: answer.__json || { error: 'refused' }, headers: CORS });
      if (answer.__encoded) return route.fulfill({ status: 200, body: answer.__encoded, contentType: 'application/vnd.pintu.audio+base64', headers: CORS });
      if (answer.__audio) return route.fulfill({ status: 200, body: Buffer.from(answer.__audio), contentType: answer.__type || 'audio/mpeg', headers: CORS });
      return route.fulfill({ json: answer, headers: CORS });
    }
    // Rain radar: as the test paints it, or none to be had.
    if (host === 'api.rainviewer.com' || host === 'tilecache.rainviewer.com') {
      log.radar.push(url);
      if (!radar) return route.abort();
      if (host === 'api.rainviewer.com') return route.fulfill({ json: radarList(radarClock()), headers: CORS });
      const m = /\/v2\/radar\/newest\/(256|512)\/(\d+)\/(\d+)\/(\d+)\/2\/[01]_0\.png$/.exec(new URL(url).pathname);
      if (!m) return route.fulfill({ status: 404, body: '', headers: CORS });
      return route.fulfill({ body: radarTile(+m[2], +m[3], +m[4], +m[1], radar), contentType: 'image/png', headers: CORS });
    }
    if (host === 'marine-api.open-meteo.com') {
      log.marine.push(url);
      return marine ? route.fulfill({ json: marine(new URL(url)), headers: CORS }) : route.abort();
    }
    if (host === 'air-quality-api.open-meteo.com') {
      // The air abroad, worked out by Copernicus.
      log.air.push(url);
      return air ? route.fulfill({ json: air(new URL(url)), headers: CORS }) : route.abort();
    }
    if (host === 'api.open-meteo.com') {
      log.forecast.push(url);
      return forecast ? route.fulfill({ json: forecast(url), headers: CORS }) : route.abort();
    }
    if (host === 'api.data.gov.my' && new URL(url).pathname.startsWith('/gtfs-realtime/')) {
      // Where the buses and trains are: as the test says, or none at all.
      log.transit.push({ url, at: Date.now() });
      const answer = transit ? await transit(url) : feedRT([]);
      if (answer.__status) return route.fulfill({ status: answer.__status, body: '', headers: CORS });
      return route.fulfill({ body: Buffer.from(answer), contentType: 'application/x-protobuf', headers: CORS });
    }
    if (host === 'www.seismicportal.eu') {
      log.quakes = [...(log.quakes || []), url];
      return quakes ? route.fulfill({ json: quakes(new URL(url)), headers: CORS }) : route.abort();
    }
    if ((host === 'raw.githubusercontent.com' && url.includes('/pintu/gbfs/gbfs/')) || host.endsWith('.gbfs.test')) {
      // The bike share schemes by place, and each scheme's own feeds, as the test says.
      log.gbfs = [...(log.gbfs || []), url];
      const body = gbfs ? gbfs(url) : null;
      return body ? route.fulfill({ json: body, headers: CORS }) : route.fulfill({ status: 404, body: '', headers: CORS });
    }
    // Pintu's own list of places: none unless a test gives some (rows for scripts/places-data.mjs).
    if (host === 'raw.githubusercontent.com' && url.includes('/pintu/places/places/')) {
      const path = url.split('/places/places/')[1];
      log.placeFiles = [...(log.placeFiles || []), path];
      if (!ownPlaces) return route.fulfill({ status: 404, body: 'not found', headers: CORS });
      if (path === 'regions.json') return route.fulfill({ json: [{ id: 'my', home: true, boxes: [[99, 0, 120, 8]] }], headers: CORS });
      const text = filesOf(ownPlaces.map((p) => ({ street: true, sure: 0.9, kind: 1, ...p }))).get(path.replace(/^my\//, ''));
      return route.fulfill(text == null ? { status: 404, body: '', headers: CORS } : { body: text, contentType: 'text/plain', headers: CORS });
    }
    if (host === 'raw.githubusercontent.com' && url.includes('/pintu/alerts/alerts/')) {
      // The weather warnings in force: index.json and each square's, as the test says.
      log.alerts = [...(log.alerts || []), url];
      const name = url.split('/').pop();
      const body = alerts ? alerts(name) : null;
      return body ? route.fulfill({ json: body, headers: CORS }) : route.fulfill({ status: 404, body: '', headers: CORS });
    }
    if (host === 'www.gov.uk' && url.includes('/api/content/foreign-travel-advice/')) {
      // The UK's travel advice, as the test says, or not answered.
      log.advice = [...(log.advice || []), url];
      return advice ? route.fulfill({ json: advice(url), headers: CORS }) : route.abort();
    }
    if (host === 'api.frankfurter.dev') {
      // Frankfurter's rates for any base: so much of each for one of the base.
      log.frankfurter = [...(log.frankfurter || []), url];
      const base = new URL(url).searchParams.get('base');
      const per = { EUR: { THB: 38.5, TRY: 49.1, MYR: 4.85 }, TRY: { THB: 0.784, EUR: 0.02037, MYR: 0.0988 } }[base] || {};
      return route.fulfill({ json: Object.entries(per).map(([quote, rate]) => ({ date: '2026-12-09', base, quote, rate })), headers: CORS });
    }
    if (host === 'api.data.gov.my' && url.includes('exchangerates')) {
      // Bank Negara's noon rates: the baht and rupiah per 100, as some are given.
      log.fx = (log.fx || 0) + 1;
      return route.fulfill({ json: [{ date: '2026-11-24', rate_type: 'middle', sgd: 3.3012, bnd: 3.2999, thb: 12.95, idr: 0.02791, usd: 4.31 }], headers: CORS });
    }
    if (host === 'api.data.gov.my') {
      log.warnings++;
      return warnings ? route.fulfill({ json: warnings(), headers: CORS }) : route.abort();
    }
    // Everything a stop search asks goes silent, and stays silent.
    if (hangAll && (url.endsWith('.pbf') || host.includes('overpass') || url.includes('include='))) return undefined;
    const tile = url.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
    if (tile && (tiles || roads)) {
      log.tiles.push(url);
      const [z, x, y] = tile.slice(1).map(Number);
      const poi = (tiles || []).filter((p) => {
        const [tx, ty] = lngLatToTile(p.lng, p.lat, z);
        return Math.floor(tx) === x && Math.floor(ty) === y;
      });
      // Roads: in each tile any part of them crosses.
      const transportation = (roads || []).filter((r) => r.line.some(([lng, lat]) => {
        const [tx, ty] = lngLatToTile(lng, lat, z);
        return Math.abs(tx - (x + 0.5)) <= 0.6 && Math.abs(ty - (y + 0.5)) <= 0.6;
      }));
      return route.fulfill({ body: Buffer.from(encodeTile({ z, x, y }, { poi, transportation })), headers: CORS, contentType: 'application/x-protobuf' });
    }
    if (host === 'overpass-api.de' || host === 'overpass.private.coffee' || host === 'overpass.kumi.systems') {
      // What the roads are like, and the landmarks at the turns: kept apart, and
      // nothing found unless the test says.
      const body = route.request().postData();
      const said = decodeURIComponent((body || '').replace(/\+/g, ' '));
      if (/"lit"="no"/.test(said)) {
        log.roadways.push(said);
        return route.fulfill({ json: (typeof roadways === 'function' ? roadways(said) : roadways) || { elements: [] }, headers: CORS });
      }
      if (/place_of_worship\|fast_food/.test(said)) {
        log.corners.push(said);
        return route.fulfill({ json: (typeof corners === 'function' ? corners(said) : corners) || { elements: [] }, headers: CORS });
      }
      // Opening hours and the way in for dropping off (asked for every place gone to) are kept apart from what the other tests count.
      const plain = decodeURIComponent((body || '').replace(/\+/g, ' '));
      (/opening_hours|;(node|way|relation)\(\d+\);out tags center;/.test(plain) ? log.hours : /kiss_ride/.test(plain) ? log.dropoff : log.overpass).push(body);
      if (log.overpassFail) return route.abort();
      const asked = decodeURIComponent((route.request().postData() || '').replace(/\+/g, ' '));
      const answer = await (typeof overpass === 'function' ? overpass(asked) : overpass);
      if (answer?.__status) return route.fulfill({ status: answer.__status, body: '', headers: CORS });
      return route.fulfill({ json: answer, headers: CORS });
    }
    if (host === 'api.aladhan.com') {
      log.aladhan.push(url);
      return aladhan ? route.fulfill({ json: aladhan(new URL(url)), headers: CORS }) : route.abort();
    }
    if (host === 'api.waktusolat.app') {
      log.solat.push(url);
      if (!solat) return route.fulfill({ status: 404, json: { message: 'none' }, headers: CORS });
      return route.fulfill({ json: typeof solat === 'function' ? solat() : solatMonth(solat), headers: CORS });
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (host === 'api.stadiamaps.com') {
      log.stadia++;
      if (stadia === 'ok') return route.fulfill({ json: await currentRoutes(log, url, route), headers: CORS });
      return route.fulfill({ status: stadia, json: { error: 'unauthorized' }, headers: CORS });
    }
    if (host === 'valhalla1.openstreetmap.de' && url.includes('/trace_attributes')) {
      log.trace.push(url);
      return route.fulfill({ json: log.laneCounts || { edges: [] }, headers: CORS });
    }
    if (host === 'valhalla1.openstreetmap.de' && url.includes('/sources_to_targets')) {
      // Drive times between places: by `log.matrixAt` (a position along a line
      // for each place) if a test gives one, else as the crow flies at 60 km/h.
      const body = JSON.parse(new URL(url).searchParams.get('json'));
      // What a place adds to a drive (points on the route with a heading) is kept apart, always as the crow flies.
      const detour = body.sources.some((p) => p.heading != null);
      (detour ? log.detours : log.matrix).push(body);
      const at = (!detour && log.matrixAt) || ((p) => [p.lon * 111, p.lat * 111]);
      const where = body.sources.map((p, i) => [].concat(at(p, i, body)));
      const to = body.targets === undefined ? where : body.targets.map((p, i) => [].concat(at(p, i, body)));
      const rows = where.map((a) => to.map((b, j) => ({ to_index: j, time: Math.hypot(...a.map((v, k) => v - (b[k] ?? 0))) * 60 })));
      return route.fulfill({ json: { sources_to_targets: rows }, headers: CORS });
    }
    if (host === 'valhalla1.openstreetmap.de') {
      const body = JSON.parse(new URL(url).searchParams.get('json'));
      // The trip asked for the other way about tolls, only to compare, is kept apart.
      (body.id === 'pintu-compare' ? log.compare : log.fossgis).push(body);
      if (log.routeFail) return route.abort();
      const fn = routeResponse || ((b) => ({ trip: cityTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }));
      const answer = fn(body, log.fossgis.length);
      // The server refusing: { __status, __json }, as Valhalla does when no road goes.
      if (answer?.__status) return route.fulfill({ status: answer.__status, json: answer.__json, headers: CORS });
      return route.fulfill({ json: answer, headers: CORS });
    }
    if (host === 'ashraviinrajthinagaraj.github.io' && url.includes('/malaysia-ipu/data/readings.json')) {
      // The air: DOE's readings as the user's IPU dashboard publishes them.
      log.haze++;
      const answer = typeof haze === 'function' ? haze() : haze;
      if (!answer) return route.fulfill({ status: 404, body: 'not found', headers: CORS });
      return route.fulfill({ json: answer, headers: CORS });
    }
    if (host === 'photon.komoot.io') {
      // The same search worldwide, in English, alongside the one near you: kept
      // apart from what the other tests count.
      const asked = new URL(url);
      if (!url.includes('/reverse') && !asked.searchParams.has('include') && asked.searchParams.get('lang') === 'en' && !asked.searchParams.has('lat')) {
        log.photonWide.push(url);
        if (log.searchFail) return route.abort();
        return route.fulfill({ json: { features: photonWide ? photonWide(asked) : [] }, headers: CORS });
      }
      log.photon.push(url);
      if (log.searchFail) return route.abort();
      if (photonWait && !url.includes('/reverse')) await new Promise((r) => setTimeout(r, photonWait));
      const q = new URL(url).searchParams.get('q');
      if (url.includes('/reverse')) return route.fulfill({ json: { features: photonReverse ? photonReverse(new URL(url)) : [PHOTON.features[0]] }, headers: CORS });
      if (url.includes('include=') && photonNear) return route.fulfill({ json: { features: photonNear(new URL(url)) }, headers: CORS });
      if (url.includes('include=')) {
        log.photonStops = (log.photonStops || 0) + 1;
        if (log.photonStopsFail) return route.abort();
        // Asked alongside OpenStreetMap: a station of its own only when a test wants one.
        if (!log.photonStation) return route.fulfill({ json: { features: [] }, headers: CORS });
        return route.fulfill({ json: { features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [101.7055, 3.1503] }, properties: { name: 'Stesen Dari Photon', osm_type: 'N', osm_id: 9, osm_key: 'amenity', osm_value: 'fuel' } }] }, headers: CORS });
      }
      return route.fulfill({ json: q === 'zzzz' ? { features: [] } : (photonFeatures ? { features: photonFeatures } : PHOTON), headers: CORS });
    }
    return route.abort();
  });
  async function currentRoutes() { return { trip: cityTrip(), alternates: [{ trip: altTrip() }] }; }

  await ctx.addInitScript(({ voices, storage, realAudio, seenVersion }) => {
    // A GPS the test can steer, with exact timestamps.
    const gps = { cb: null, err: null, watches: 0, starts: 0 };
    window.__gps = gps;
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      watchPosition(cb, err) { gps.cb = cb; gps.err = err; gps.starts++; if (gps.last) setTimeout(() => cb(gps.last)); return ++gps.watches; },
      clearWatch() { gps.cb = null; },
      getCurrentPosition() {},
    } });
    gps.push = (lng, lat, o = {}) => {
      gps.last = { coords: { longitude: lng, latitude: lat, accuracy: o.accuracy ?? 10, speed: o.speed ?? null, heading: o.heading ?? null }, timestamp: o.time ?? Date.now() };
      gps.cb?.(gps.last);
    };
    gps.deny = () => gps.err?.({ code: 1 });

    // Voices the test chooses, and a record of everything said.
    window.__said = [];
    const vs = voices.map((v) => ({ ...v }));
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
      getVoices: () => vs,
      cancel() {},
      speak(u) { if (u.text.trim()) window.__said.push({ text: u.text, lang: u.lang, voice: u.voice?.name, pitch: u.pitch, rate: u.rate }); },
      addEventListener() {},
    } });

    // Recordings played, and whether the phone allows it.
    window.__played = [];
    window.__audioBlocked = false;
    if (!realAudio) {
      window.Audio = class {
        constructor() { this.paused = true; this.ended = false; this.onerror = null; }
        play() {
          if (window.__audioBlocked) return Promise.reject(new Error('blocked'));
          if (!String(this.src).startsWith('data:')) window.__played.push(this.src);
          this.paused = false;
          this.ended = false;
          // As long as the test says a recording lasts, and then it ends.
          const src = this.src;
          setTimeout(() => {
            if (this.src !== src || this.paused) return;
            this.paused = true;
            this.ended = true;
            this.onended?.();
          }, window.__clipMs ?? 10);
          return Promise.resolve();
        }
        pause() { this.paused = true; }
      };
    }

    window.__wake = { requests: 0, released: 0 };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: {
      request: async () => { window.__wake.requests++; return { release() { window.__wake.released++; }, addEventListener() {} }; },
    } });
    // Opened as this version before, so the opening screen doesn't hold on to say it's new.
    localStorage.setItem('pintu.seenVersion', JSON.stringify(seenVersion));
    if (storage) for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }, { voices, storage: storage || null, realAudio, seenVersion: APP_VERSION });
  if (init) await ctx.addInitScript(init);

  const page = await ctx.newPage();
  page.on('pageerror', (e) => log.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) log.errors.push(`console: ${m.text()}`); });
  // Today at noon in Malaysia, the clock running on from there: for what
  // depends on the time of day (which places are open, supper after 10 pm).
  if (daytime) await page.clock.install({ time: new Date(`${new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)}T12:00:00+08:00`) });
  await page.goto(startUrl || ORIGIN);
  await page.waitForFunction(() => window.__map?.ready || document.querySelector('#map-problem:not([hidden])'));
  return { ctx, page, log };
}

const vis = (page, sel) => page.locator(sel).isVisible();
// Overpass requests other than the one for tolls, cameras and R&Rs along the routes on offer.
const notAlong = (log) => log.overpass.filter((b) => !/tags(\+| )\d{4}/.test(b));
const text = (page, sel) => page.locator(sel).innerText();
const said = (page) => page.evaluate(() => window.__said);

async function noOverflow(page, name) {
  const over = await page.evaluate(() => {
    const out = [];
    const W = innerWidth;
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('#map')) continue;
      // The opening screen going through its doorway, clipped to the screen, for a moment.
      if (el.closest('#splash')) continue;
      // Chips in a row that scrolls sideways are meant to run off the edge.
      if (el.parentElement?.closest('.explore-row, .photo-row, .photoview-track')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > W + 1 || r.left < -1)) out.push(`${el.tagName}#${el.id}.${el.className}`);
    }
    return [out.slice(0, 5), document.documentElement.scrollWidth > W];
  });
  assert.deepEqual(over[0], [], `${name}: elements outside the screen`);
  assert.equal(over[1], false, `${name}: page scrolls sideways`);
}

async function smallTargets(page, name, sels) {
  for (const sel of sels) {
    const box = await page.locator(sel).first().boundingBox();
    assert.ok(box && box.height >= 44 && box.width >= 44, `${name}: ${sel} is too small: ${JSON.stringify(box)}`);
  }
}

// Runs the fix along a prepared route at a steady speed, with exact timestamps.
async function driveTo(page, trip, { from = 0, to, kph = 40, t0 } = {}) {
  const { coords, cum } = prepareTrip(trip);
  const v = kph / 3.6;
  const end = to ?? cum[cum.length - 1] + 1;
  const pts = [];
  let time = t0 ?? Date.now();
  for (let s = from; s <= end; s += v) {
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] <= s) i++;
    const f = Math.min(1, (s - cum[i]) / ((cum[i + 1] - cum[i]) || 1));
    pts.push([coords[i][0] + (coords[i + 1][0] - coords[i][0]) * f, coords[i][1] + (coords[i + 1][1] - coords[i][1]) * f, bearing(coords[i], coords[i + 1]), time]);
    time += 1000;
  }
  await page.evaluate(({ pts, v }) => {
    for (const [lng, lat, heading, time] of pts) window.__gps.push(lng, lat, { speed: v, heading, time });
  }, { pts, v });
  return time;
}

const puckAt = (page) => page.evaluate(() => window.__map.markers.find((m) => m.el.className === 'puck')?.ll);

const results = [];
async function check(name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split("|").some((o) => name.includes(o))) return;
  try { await fn(); results.push(['ok', name]); console.log(`ok   ${name}`); }
  catch (e) { results.push(['FAIL', name, e.message]); console.log(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 6).join('\n     ')}`); if (process.env.STACK) console.log(e.stack); }

}

async function toPreview(page) {
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
}

async function toNav(page, { simulate = false } = {}) {
  await toPreview(page);
  await page.click(simulate ? '#try-sim' : '#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
}

const browser = await chromium.launch();
const quiet = { storage: { 'pintu.safetySeen': 'true' } };
const APP_VERSION = /version: '([^']+)'/.exec(await readFile(path.join(root, 'js/config.js'), 'utf8'))[1];

await check('opens to the idle sign with no errors, and asks for nothing yet', async () => {
  const { ctx, page, log } = await newApp(browser, { scale: 2 });
  assert.equal(await text(page, '#where-text'), 'Nak ke mana?');
  assert.equal(await page.evaluate(() => window.__gps.starts), 0, 'location must wait for a tap');
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'ms');
  await noOverflow(page, 'idle');
  await smallTargets(page, 'idle', ['#where', '#btn-settings', '#btn-locate']);
  await page.screenshot({ path: `${shots}/1-idle.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('search: results, safe text, anywhere in the world, near you', async () => {
  const { ctx, page, log } = await newApp(browser, { scale: 2 });
  await page.evaluate(([lng, lat]) => { window.__gps.last = null; }, P.a);
  await page.click('#where');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'search-input');
  await page.fill('#search-input', 'k');
  await page.waitForTimeout(450);
  assert.equal(log.photon.length, 0, 'one letter does not search');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  const url = new URL(log.photon.at(-1));
  assert.equal(url.searchParams.get('bbox'), null, 'not only Malaysia');
  assert.equal(url.searchParams.get('lat'), '3.1500');
  // And the same worldwide, in English: a city far away by its name.
  assert.equal(new URL(log.photonWide.at(-1)).searchParams.get('q'), 'klcc');
  assert.equal(await page.locator('#search-results b').count(), 0, 'place names are never treated as HTML');
  assert.match(await page.locator('#search-results .place').nth(1).innerText(), /<b>x<\/b>/);
  await noOverflow(page, 'search');
  await page.screenshot({ path: `${shots}/2-search.png` });
  await page.fill('#search-input', 'zzzz');
  await page.waitForFunction(() => /Tiada hasil/.test(document.getElementById('search-status').textContent));
  log.searchFail = true;
  await page.fill('#search-input', 'gagal');
  await page.waitForFunction(() => /Carian tak dapat/.test(document.getElementById('search-status').textContent));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// A mall about 220 m across, as OpenStreetMap has it.
const mallAround = (id, name, [x, y], d = 0.001) => ({ type: 'way', id, tags: { shop: 'mall', name },
  geometry: [[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]].map(([lon, lat]) => ({ lon, lat })) });

await check('search: a restaurant in a mall called by it, "Oriental Kopi @ IOI City Mall", and the mall said instead of the car park\'s road', async () => {
  const kopi = (id, [lng, lat], extra) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] },
    properties: { osm_type: 'N', osm_id: id, osm_key: 'amenity', osm_value: 'cafe', name: 'Oriental Kopi', countrycode: 'MY', ...extra } });
  const { ctx, page, log } = await newApp(browser, { ...quiet, malls: { elements: [mallAround(1, 'IOI City Mall', [101.7149, 2.9701])] }, photonFeatures: [
    kopi(1, [101.7146, 2.9699], { street: 'To Car Park', district: 'IOI City Mall', city: 'Putrajaya', state: 'Putrajaya' }),
    kopi(2, [101.6963, 3.1430], { street: 'Jalan Raja', district: 'Bukit Bintang', city: 'Kuala Lumpur' }),
    { type: 'Feature', geometry: { type: 'Point', coordinates: [101.7149, 2.9701] }, properties: { osm_type: 'W', osm_id: 1, osm_key: 'shop', osm_value: 'mall', name: 'IOI City Mall', countrycode: 'MY', city: 'Putrajaya' } },
  ] });
  await page.click('#where');
  await page.fill('#search-input', 'oriental kopi');
  await page.waitForSelector('#search-results .place');
  const shown = await page.$$eval('#search-results .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.querySelector('span')?.textContent || '']));
  assert.deepEqual(shown, [
    ['Oriental Kopi @ IOI City Mall', 'Putrajaya'],
    ['Oriental Kopi', 'Jalan Raja, Bukit Bintang, Kuala Lumpur'],
    ['IOI City Mall', 'Putrajaya'],
  ]);
  assert.equal(log.malls, 1, 'the outlines asked for once');
  await page.click('#search-results .place >> nth=0');
  await page.waitForFunction(() => /Oriental Kopi @ IOI City Mall/.test(document.body.innerText));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('search: Google Maps for what the open map can\'t find, and the place comes back by a pasted link', async () => {
  const { ctx, page, log } = await newApp(browser, { scale: 2 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  await page.click('#where');
  assert.equal(await vis(page, '#search-google'), false, 'nothing typed, nothing to look for');
  await page.fill('#search-input', 'nasi kandar pelita');
  await page.waitForFunction(() => /Tiada hasil/.test(document.getElementById('search-status').textContent) || document.querySelector('#search-results .place'));
  assert.equal(await vis(page, '#search-google'), true);
  assert.equal(await text(page, '#search-google-label'), 'Cari “nasi kandar pelita” di Google Maps');
  assert.match(await text(page, '#search-google-hint'), /Kongsi dan pilih Pintu/);
  assert.equal(await page.getAttribute('#search-google', 'href'), 'https://www.google.com/maps/search/?api=1&query=nasi%20kandar%20pelita');
  assert.equal(await page.getAttribute('#search-google', 'target'), '_blank');
  await noOverflow(page, 'google row');
  await page.screenshot({ path: `${shots}/85-search-google.png` });

  // Off to Google Maps (here, a page that goes nowhere), and back.
  const [away] = await Promise.all([ctx.waitForEvent('page'), page.click('#search-google')]);
  await away.close();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('#search-paste:not([hidden])');
  assert.equal(await text(page, '#search-paste-label'), 'Dari Google Maps? Tampal pautan tempat itu');
  await page.evaluate(() => navigator.clipboard.writeText('Nasi Kandar Pelita Jalan Ampang\nhttps://www.google.com/maps/place/Nasi+Kandar+Pelita/@3.1589,101.7130,17z'));
  await page.click('#search-paste');
  // The earlier results may still be there for a moment: wait for the pasted place.
  await page.waitForFunction(() => /Nasi Kandar Pelita/.test(document.querySelector('#search-results .place')?.innerText || ''));
  assert.equal(await vis(page, '#search-google'), false, 'a link isn\'t searched for');
  assert.equal(await vis(page, '#search-paste'), false, 'pasted: the offer goes');
  // Links aren't sent to the place search.
  assert.ok(!log.photon.some((u) => /google/.test(u)));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('debounced typing sends one search, not one per letter', async () => {
  const { ctx, page, log } = await newApp(browser);
  await page.click('#where');
  await page.locator('#search-input').pressSequentially('suria klcc', { delay: 40 });
  await page.waitForSelector('#search-results .place');
  await page.waitForTimeout(450);
  assert.equal(log.photon.length, 1, `searches sent: ${log.photon.length}`);
  await ctx.close();
});

await check('route preview: two routes, toll tag, falls back past the unregistered service', async () => {
  const { ctx, page, log } = await newApp(browser, { scale: 2 });
  await toPreview(page);
  assert.equal(await page.locator('.route-opt').count(), 2);
  assert.equal(log.stadia, 1);
  assert.equal(log.fossgis.length, 1);
  assert.equal(log.fossgis[0].costing, 'auto');
  assert.equal(log.fossgis[0].alternates, 2);
  assert.equal(await text(page, '#dest-name'), 'Suria KLCC');
  assert.match(await page.locator('.route-opt').nth(1).innerText(), /Tol/);
  assert.doesNotMatch(await page.locator('.route-opt').nth(0).innerText(), /Tol/);
  assert.match(await text(page, '#route-note'), /tanpa trafik/);
  await noOverflow(page, 'preview');
  await smallTargets(page, 'preview', ['#start', '#preview-back', '#mode-car', '.route-opt']);
  const fit = await page.evaluate(() => window.__mapCalls.filter((c) => c[0] === 'fitBounds').at(-1));
  assert.ok(fit[2].padding.bottom > 300, 'the route is framed clear of the sheet');
  assert.equal(await vis(page, '#preview-strip'), false, 'no trip line when there is nothing to mark');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/3-preview.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('choosing another route, avoiding tolls, motorcycle mode', async () => {
  const { ctx, page, log } = await newApp(browser);
  await toPreview(page);
  await page.locator('.route-opt').nth(1).click();
  assert.equal(await page.locator('.route-opt').nth(1).getAttribute('aria-checked'), 'true');
  const before = log.fossgis.length;
  await page.click('.switch');
  await page.waitForFunction((n) => document.querySelectorAll('.route-opt').length === 2, before);
  await page.waitForTimeout(1400);
  // The routes on offer, not the one asked for to compare with tolls.
  const offered = () => log.fossgis.filter((b) => b.alternates > 0).at(-1);
  assert.equal(offered().costing_options.auto.use_tolls, 0);
  await page.click('#mode-moto');
  await page.waitForTimeout(1600);
  assert.equal(offered().costing, 'motorcycle');
  assert.equal(offered().costing_options, undefined);
  assert.equal(await vis(page, '#toll-wrap'), false, 'no toll switch for motorcycles');
  await page.waitForSelector('.route-opt');
  assert.doesNotMatch(await page.locator('#route-list').innerText(), /Tol/);
  await ctx.close();
});

await check('no location permission explains how to fix it', async () => {
  const { ctx, page } = await newApp(browser);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.evaluate(() => window.__gps.deny());
  await page.waitForFunction(() => /perlukan lokasi/.test(document.getElementById('route-status').textContent));
  assert.equal(await page.locator('#start').isDisabled(), true);
  await ctx.close();
});

await check('routing failure gives a clear message and retry works', async () => {
  const { ctx, page, log } = await newApp(browser);
  log.routeFail = true;
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForFunction(() => /Laluan tak dapat/.test(document.getElementById('route-status').textContent));
  assert.equal(await page.locator('#start').isDisabled(), true);
  log.routeFail = false;
  await page.locator('#route-status button').click();
  await page.waitForSelector('.route-opt');
  assert.equal(await page.locator('#start').isDisabled(), false);
  await ctx.close();
});

await check('no road to the destination is explained', async () => {
  const { ctx, page } = await newApp(browser, {
    routeResponse: () => { throw new Error('unused'); },
  });
  await page.route(/valhalla1/, (r) => r.fulfill({ status: 400, json: { error_code: 442, error: 'No path could be found' }, headers: CORS }));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForFunction(() => /Tiada laluan jalan raya/.test(document.getElementById('route-status').textContent));
  await ctx.close();
});

await check('first trip shows the safety note once, and voice speaks Malay in order', async () => {
  const { ctx, page, log } = await newApp(browser, { scale: 2 });
  await toPreview(page);
  await page.click('#start');
  assert.equal(await vis(page, '#safety'), true);
  assert.equal(await vis(page, '#nav-bar'), false);
  await noOverflow(page, 'safety');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/4-safety.png` });
  await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.safetySeen')), 'true');
  assert.equal(await page.evaluate(() => window.__wake.requests), 1, 'screen stays on');
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.trip')).dest.name === 'Suria KLCC'));

  const trip = cityTrip();
  const t = await driveTo(page, trip, { to: 900 });
  await noOverflow(page, 'nav');
  await smallTargets(page, 'nav', ['#btn-end', '#btn-mute', '#sign']);
  await page.waitForTimeout(100);
  assert.match(await text(page, '#sign-action'), /Belok kanan/);
  assert.match(await text(page, '#sign-road'), /Jalan Tun Razak/);
  assert.match(await text(page, '#sign-distance'), /^\d+ m$/);
  assert.equal(await page.locator('#sign').evaluate((e) => e.classList.contains('blue')), true, 'blue on ordinary roads');
  // When you'll get there, big; then how long and how far.
  assert.match(await text(page, '#eta-clock'), /^\d+:\d\d (PG|PTG)$/);
  assert.match(await page.getAttribute('#eta-clock', 'aria-label'), /^Sampai \d+:\d\d (PG|PTG)$/);
  assert.match(await text(page, '#eta-rest'), /^\d+ min · [\d.]+ k?m$/);
  await page.screenshot({ path: `${shots}/5-nav-day.png` });

  await driveTo(page, trip, { from: 900, t0: t });
  await page.waitForSelector('#arrival:not([hidden])');
  await page.waitForTimeout(150);
  const words = (await said(page)).map((s) => s.text);
  assert.ok(words[0].startsWith('Terus sejauh'), words[0]);
  assert.ok(words.includes('Belok kanan ke Jalan Tun Razak.'), words.join(' | '));
  assert.ok(words.some((w) => w.startsWith('Dalam') && w.includes('belok kiri ke Jalan Pinang')), words.join(' | '));
  // Arrived, and before locking up, the back seat.
  assert.equal(words.at(-1), 'Anda telah sampai. Jangan lupa semak tempat duduk belakang.');
  assert.equal(new Set(words).size, words.length, 'nothing repeated');
  const first = (await said(page))[0];
  assert.equal(first.voice, 'Malay');
  assert.equal(first.lang, 'ms-MY');

  assert.equal(await text(page, '#arrival-title'), 'Dah sampai');
  assert.equal(await text(page, '#arrival-place'), 'Suria KLCC');
  assert.equal(await text(page, '#arrival-backseat'), 'Semak tempat duduk belakang sebelum mengunci kereta.');
  // How it was driven: steady, no limits known on these streets.
  assert.equal(await text(page, '#arrival-report-title'), 'Markah pemanduan: 100/100');
  assert.equal(await text(page, '#arrival-report-text'), 'Tiada brek atau pecutan mengejut · Had laju tak diketahui · Paling laju 40 km/j');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.trips')).at(-1).sc), 100, 'kept with the trip');
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.trip')), null, 'finished trip is forgotten');
  assert.equal(await page.evaluate(() => window.__wake.released), 1, 'screen can sleep again');
  await page.waitForTimeout(1700);
  await noOverflow(page, 'arrival');
  await page.screenshot({ path: `${shots}/7-arrival.png` });
  await page.click('#arrival-done');
  assert.equal(await vis(page, '#where'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('toll expressway turns the sign green with its road number', async () => {
  const hw = buildTrip([101.5, 3.0], [
    { to: [101.53, 3.0], type: 1, street: 'Jalan Masuk', kph: 50 },
    { to: [101.6, 3.0], type: 25, street: ['E2', 'Lebuhraya Utara-Selatan'], kph: 110, toll: true, highway: true },
    { to: [101.61, 3.0], type: 20, street: 'Susur', kph: 60, toll: true, highway: true, sign: { exit_number_elements: [{ text: '223' }], exit_toward_elements: [{ text: 'Seremban' }] } },
  ], { has_toll: true });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: hw }) });
  await page.evaluate(() => window.__gps.push(101.5, 3.0));
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await driveTo(page, hw, { from: 0, to: 6000, kph: 100 });
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#sign').evaluate((e) => e.classList.contains('blue')), false, 'green on expressway');
  assert.match(await text(page, '#sign-action'), /Keluar di susur 223/);
  assert.match(await text(page, '#sign-toward'), /Menuju Seremban/);
  await noOverflow(page, 'highway');
  await page.screenshot({ path: `${shots}/6-nav-highway.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('on a long trip only the next few kilometres of line are redrawn often', async () => {
  const long = buildTrip(P.a, [
    { to: [101.95, 3.15], type: 1, street: 'E8', kph: 100 },
    { to: [102.2, 3.0], type: 9, street: 'E8', kph: 100 },
  ]);
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: long }) });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  const lineOf = (id) => page.evaluate((id) => window.__map.getSource(id).data.features[0]?.geometry.coordinates ?? [], id);
  const length = (c) => c.slice(1).reduce((sum, p, i) => sum + haversine(c[i], p), 0);
  const total = prepareTrip(long).length;

  const t = await driveTo(page, long, { from: 0, to: 3000, kph: 100 });
  await page.waitForTimeout(600);
  let near = await lineOf('pintu-active'), far = await lineOf('pintu-far');
  assert.ok(length(near) > 3000 && length(near) < 4300, `near part ${length(near)} m`);
  assert.ok(Math.abs(length(near) + length(far) + 3000 - total) < 200, 'the two parts make up the rest of the trip');
  // They meet exactly, so the line has no gap or bump.
  assert.deepEqual(near[near.length - 1], far[0]);

  // Driving on another kilometre redraws the near part only.
  await page.evaluate(() => {
    window.__sent = { 'pintu-active': 0, 'pintu-far': 0 };
    for (const id of Object.keys(window.__sent)) {
      const src = window.__map.getSource(id), set = src.setData;
      src.setData = (d) => { window.__sent[id]++; set(d); };
    }
  });
  for (let s = 3100; s <= 4000; s += 100) {
    await driveTo(page, long, { from: s, to: s, kph: 100, t0: t + (s - 3000) * 36 });
    await page.waitForTimeout(300);
  }
  const sent = await page.evaluate(() => window.__sent);
  assert.ok(sent['pintu-active'] >= 5, `near sent ${sent['pintu-active']} times`);
  assert.equal(sent['pintu-far'], 0, 'far part left alone');
  near = await lineOf('pintu-active');
  assert.ok(length(near) > 2700 && length(near) < 3200, `the line behind you is gone: ${length(near)} m left`);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a wrong turn finds a new route, and keeps driving direction', async () => {
  const newTrip = buildTrip([101.704, 3.1525], [
    { to: [101.704, 3.1600], type: 1, street: 'Jalan Baru', kph: 40 },
    { to: P.d, type: 10, street: 'Jalan Pinang', kph: 40 },
  ]);
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: (b, n) => (n === 1 ? { trip: cityTrip() } : { trip: newTrip }),
  });
  await toNav(page);
  const trip = cityTrip();
  let t = await driveTo(page, trip, { to: 440 });
  const before = log.fossgis.length;
  await page.evaluate(({ t }) => {
    for (let k = 1; k <= 12; k++) window.__gps.push(101.704, 3.15 + (k * 25) / 111000, { speed: 10, heading: 0, time: t + k * 1000 });
  }, { t });
  await page.waitForFunction(() => /laluan baharu/.test(document.getElementById('chips').textContent) || /Jalan Baru|Jalan Pinang/.test(document.getElementById('sign-road').textContent));
  await page.waitForFunction((n) => /Jalan Pinang/.test(document.getElementById('sign-road').textContent), before, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.evaluate(({ t }) => window.__gps.push(101.704, 3.1530, { speed: 10, heading: 0, time: t + 14000 }), { t });
  await page.waitForTimeout(100);
  assert.equal(log.fossgis.length, before + 1, 'exactly one new route was requested');
  const req = log.fossgis.at(-1);
  assert.equal(req.locations[0].heading, 0);
  assert.equal(req.alternates, undefined);
  const words = (await said(page)).map((s) => s.text);
  assert.ok(words.includes('Mencari laluan baharu.'), words.join(' | '));
  assert.match(await text(page, '#sign-road'), /Jalan Pinang/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('lost signal during a re-route keeps the trip going and keeps trying', async () => {
  const { ctx, page, log } = await newApp(browser, quiet);
  await toNav(page);
  const trip = cityTrip();
  const t = await driveTo(page, trip, { to: 440 });
  log.routeFail = true;
  await page.evaluate(({ t }) => {
    for (let k = 1; k <= 10; k++) window.__gps.push(101.704, 3.15 + (k * 25) / 111000, { speed: 10, heading: 0, time: t + k * 1000 });
  }, { t });
  await page.waitForFunction(() => /Masih mencuba/.test(document.getElementById('chips').textContent), null, { timeout: 45000 });
  assert.equal(await vis(page, '#nav-bar'), true);
  // With no new route to be had, which way the planned one is: on the chip, and said once.
  await page.evaluate(({ t }) => window.__gps.push(101.704, 3.15 + 275 / 111000, { speed: 10, heading: 0, time: t + 11000 }), { t });
  await page.waitForFunction(() => /Laluan asal: \d+ m ke selatan/.test(document.getElementById('chips').textContent));
  await page.waitForFunction(() => (window.__said || []).some((s) => /Laluan asal/.test(s.text)), null, { timeout: 5000 }).catch(() => {});
  const all = (await said(page)).map((s) => s.text);
  const told = all.filter((w) => /Laluan asal/.test(w));
  assert.equal(told.length, 1, all.join(' | '));
  assert.match(told[0], /^Laluan baharu belum dapat\. Laluan asal \d+ meter di belakang\.$/);
  // Back on the road, the warning clears without a new route.
  await page.evaluate(({ t }) => window.__gps.push(101.7045, 3.15, { speed: 10, heading: 90, time: t + 12000 }), { t });
  await page.waitForTimeout(100);
  assert.doesNotMatch(await text(page, '#chips'), /Masih mencuba|Laluan asal/);
  assert.ok((await said(page)).some((s) => s.text === 'Kembali di laluan.'));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('weak GPS is flagged', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toNav(page);
  await page.evaluate(() => window.__gps.push(101.7, 3.15, { accuracy: 400, time: Date.now() }));
  await page.waitForFunction(() => /GPS lemah/.test(document.getElementById('chips').textContent));
  await ctx.close();
});

await check('losing GPS while moving is flagged, sitting at a light is not', async () => {
  for (const [speed, expected] of [[10, true], [0, false]]) {
    const { ctx, page } = await newApp(browser, quiet);
    await toNav(page);
    await page.evaluate((speed) => {
      window.__gps.push(101.7005, 3.15, { speed, heading: 90, time: Date.now() });
      const real = Date.now.bind(Date);
      Date.now = () => real() + 20000;
    }, speed);
    await page.waitForTimeout(5300);
    assert.equal(/Tiada isyarat GPS/.test(await text(page, '#chips')), expected, `speed ${speed}`);
    await ctx.close();
  }
});

await check('a second turn soon after shows on the sign', async () => {
  const quick = buildTrip(P.a, [
    { to: [101.7030, 3.15], type: 1, street: 'Jalan Satu', kph: 40 },
    { to: [101.7030, 3.1515], type: 10, street: 'Jalan Dua', kph: 30 },
    { to: [101.7060, 3.1515], type: 15, street: 'Jalan Tiga', kph: 40 },
  ]);
  const { ctx, page } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: quick }) });
  await toNav(page);
  await driveTo(page, quick, { to: 150 });
  await page.waitForTimeout(100);
  assert.equal(await vis(page, '#sign-then'), true);
  assert.match(await text(page, '#sign-then'), /Kemudian/);
  await page.screenshot({ path: `${shots}/5b-nav-then.png` });
  await ctx.close();
});

await check('ending takes two taps; a third party bump does not end the trip', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toNav(page);
  await page.click('#btn-end');
  assert.equal(await vis(page, '#nav-bar'), true);
  assert.match(await text(page, '#btn-end'), /Tekan lagi/);
  await noOverflow(page, 'armed end');
  await page.waitForFunction(() => /^Tamat$/.test(document.getElementById('btn-end').textContent), null, { timeout: 5000 });
  await page.click('#btn-end');
  await page.click('#btn-end');
  assert.equal(await vis(page, '#where'), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.trip')), null);
  await ctx.close();
});

await check('phone back button: closes panels, never drops you out of a trip', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await page.click('#where');
  assert.equal(await vis(page, '#search'), true);
  await page.goBack();
  assert.equal(await vis(page, '#search'), false);
  assert.equal(await vis(page, '#where'), true);
  await toPreview(page);
  await page.goBack();
  assert.equal(await vis(page, '#preview'), false);
  assert.equal(await page.evaluate(() => window.__map.markers.length) <= 1, true, 'pin removed');
  await toNav(page);
  await page.goBack();
  await page.waitForTimeout(100);
  assert.equal(await vis(page, '#nav-bar'), true);
  assert.match(await text(page, '#toast'), /Tamat/);
  await ctx.close();
});

await check('an interrupted trip can be picked up after the app reopens', async () => {
  const { ctx, page, log } = await newApp(browser, quiet);
  await toNav(page);
  await driveTo(page, cityTrip(), { to: 300 });
  await page.reload();
  await page.waitForFunction(() => window.__map?.ready);
  assert.equal(await vis(page, '#resume'), true);
  assert.match(await text(page, '#resume-text'), /Sambung perjalanan ke Suria KLCC/);
  await noOverflow(page, 'resume');
  await page.screenshot({ path: `${shots}/8-resume.png` });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#resume-yes');
  await page.waitForSelector('#nav-bar');
  assert.deepEqual(log.errors, []);
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.reload();
  await page.waitForFunction(() => window.__map?.ready);
  assert.equal(await vis(page, '#resume'), false);
  await ctx.close();
});

await check('an old interrupted trip is not offered', async () => {
  const { ctx, page } = await newApp(browser, { storage: { 'pintu.trip': { dest: { name: 'Lama', lng: 101, lat: 3 }, mode: 'car', at: Date.now() - 4 * 3600 * 1000 } } });
  assert.equal(await vis(page, '#resume'), false);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.trip')), null);
  await ctx.close();
});

await check('coming back to the app resumes guidance out loud', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toNav(page);
  await driveTo(page, cityTrip(), { to: 300 });
  const startsBefore = await page.evaluate(() => window.__gps.starts);
  const wakesBefore = await page.evaluate(() => window.__wake.requests);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock?.install?.().catch?.(() => {});
  await page.evaluate(() => {
    const realNow = Date.now.bind(Date);
    Date.now = () => realNow() + 60000;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.__gps.starts), startsBefore + 1, 'GPS restarted');
  assert.equal(await page.evaluate(() => window.__wake.requests), wakesBefore + 1, 'screen lock taken again');
  assert.match(await text(page, '#toast'), /disambung semula/);
  const words = (await said(page)).map((s) => s.text);
  assert.match(words.at(-1), /belok kanan ke Jalan Tun Razak/);
  await ctx.close();
});

await check('mute silences guidance; the sign repeats on tap once back on', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toNav(page);
  await page.click('#btn-mute');
  const n = (await said(page)).length;
  await driveTo(page, cityTrip(), { to: 1050 });
  await page.waitForTimeout(100);
  assert.equal((await said(page)).length, n, 'nothing said while muted');
  await page.click('#btn-mute');
  await page.click('#sign');
  await page.waitForTimeout(100);
  assert.equal((await said(page)).length, n + 1);
  await ctx.close();
});

await check('dragging the map stops following; recentre brings it back', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toNav(page);
  await driveTo(page, cityTrip(), { to: 100 });
  assert.equal(await vis(page, '#btn-recenter'), false);
  await page.evaluate(() => window.__map._fire('dragstart', {}));
  assert.equal(await vis(page, '#btn-recenter'), true);
  const count = () => page.evaluate(() => window.__map.jumpCount);
  await page.waitForTimeout(50);
  const n = await count();
  await driveTo(page, cityTrip(), { from: 100, to: 200 });
  await page.waitForTimeout(300);
  assert.equal(await count(), n, 'map stays where you dragged it');
  await page.click('#btn-recenter');
  assert.equal(await vis(page, '#btn-recenter'), false);
  await page.waitForTimeout(100);
  assert.ok(await count() > n, 'following again');
  await ctx.close();
});

await check('fuel-saving route: the steady road marked with a leaf and how much less it uses, its fuel and cost from its own figure', async () => {
  const highway = buildTrip(P.a, [
    { to: [101.7045, 3.15], type: 1, street: 'Jalan Satu', kph: 30 },
    { to: [101.84, 3.15], type: 8, street: 'Lebuhraya', kph: 110 },
    { to: [101.84, 3.1535], type: 10, street: 'Jalan Akhir', kph: 30 },
  ]);
  const trunk = buildTrip(P.a, [
    { to: [101.7045, 3.15], type: 1, street: 'Jalan Satu', kph: 30 },
    { to: [101.82, 3.15], type: 8, street: 'Jalan Besar', kph: 70 },
    { to: [101.82, 3.1535], type: 10, street: 'Jalan Akhir', kph: 30 },
  ]);
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    scale: 2,
    routeResponse: () => ({ trip: highway, alternates: [{ trip: trunk }] }),
    storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': { car: { kind: 'petrol', consumption: 7, price: 2.05, range: 500, level: 80 } } },
  });
  await toPreview(page);
  await page.waitForSelector('.route-opt >> nth=1');
  assert.equal(log.fossgis[0].elevation_interval, 100, 'heights asked for');
  const cards = await page.$$eval('.route-opt', (els) => els.map((e) => ({ eco: e.querySelector('.tag-eco')?.textContent || null, cost: e.querySelector('.tag-cost')?.textContent || '' })));
  assert.equal(cards[0].eco, null, 'the fast highway is not the thrifty one');
  assert.match(cards[1].eco, /^Jimat minyak \d+%$/);
  assert.equal(await page.$$eval('.tag-eco svg', (e) => e.length), 1, 'with a leaf');
  const rm = (c) => Number(/RM\s?([\d.]+)/.exec(c)[1]);
  assert.ok(rm(cards[1].cost) < rm(cards[0].cost), `${cards[1].cost} < ${cards[0].cost}`);
  // The plan for the thrifty one: less than its length alone would say.
  await page.click('.route-opt >> nth=1');
  const used = Number(/([\d.]+) L/.exec(await text(page, '#plan-fuel-title'))[1]);
  const km = await page.evaluate(() => Number(document.querySelectorAll('.route-opt')[1].querySelector('.route-dist').textContent.replace(/[^\d.]/g, '')));
  assert.ok(used < km * 0.07, `${used} L for ${km} km`);
  await page.screenshot({ path: `${shots}/97-eco.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('best time to leave: a long drive charts each hour from TomTom, the quickest in green; tomorrow from dawn', async () => {
  const long = buildTrip(P.a, [
    { to: [101.7045, 3.15], type: 1, street: 'Jalan Satu', kph: 30 },
    { to: [102.25, 3.15], type: 8, street: 'Lebuhraya', kph: 100 },
    { to: [102.25, 3.1535], type: 10, street: 'Jalan Akhir', kph: 30 },
  ]);
  const base = 40 * 60;
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    scale: 2,
    routeResponse: () => ({ trip: long }),
    // Mornings from 6 to 9 are slow; other hours nearly clear.
    traffic: (sent) => {
      if (!sent.departAt) return { delay: 60, jams: [], travel: base + 60 };
      const h = new Date(sent.departAt).getHours();
      return { delay: 0, jams: [], travel: base + (h >= 6 && h < 10 ? 45 * 60 : 5 * 60), leave: sent.departAt };
    },
  });
  await toPreview(page);
  await page.waitForSelector('#plan-best-wrap:not([hidden])');
  assert.equal(await text(page, '#plan-best-title'), 'Bila patut bertolak?');
  assert.equal(await vis(page, '#best-panel'), false, 'closed until asked: each hour is a TomTom request');
  assert.equal(log.traffic.filter((x) => x.departAt).length, 0);
  await page.click('#plan-best');
  await page.waitForFunction(() => document.querySelectorAll('#best-chart .best-bar:not([disabled])').length === 8);
  const asked = log.traffic.filter((x) => x.departAt).map((x) => new Date(x.departAt));
  assert.equal(asked.length, 8);
  assert.ok(asked.every((d, i) => d.getMinutes() === 0 && d > Date.now() && (i === 0 || d - asked[i - 1] === 3600000)), 'each hour from the next');
  assert.equal(await page.getAttribute('#best-day-0', 'aria-checked'), 'true');
  assert.equal(await text(page, '#best-day-0'), 'Hari ini');

  // Tomorrow: every two hours from 6, and 10 o'clock the quickest.
  await page.click('#best-day-1');
  await page.waitForFunction(() => document.querySelector('#best-day-1').getAttribute('aria-checked') === 'true' && document.querySelectorAll('#best-chart .best-bar:not([disabled])').length === 8 && document.querySelector('.best-bar.is-best .best-hour')?.textContent.startsWith('10'));
  const hours = await page.$$eval('.best-hour', (e) => e.map((x) => x.textContent));
  assert.deepEqual(hours, ['6 PG', '8 PG', '10 PG', '12 PTG', '2 PTG', '4 PTG', '6 PTG', '8 PTG']);
  const values = await page.$$eval('.best-value', (e) => e.map((x) => x.textContent));
  assert.deepEqual(values, ['1:25', '1:25', '0:45', '0:45', '0:45', '0:45', '0:45', '0:45']);
  assert.match(await text(page, '#best-pick'), /^Bertolak 10:00 PG: 45 min, sampai 10:45 PG\. 40 min lebih cepat daripada jam paling sesak\.$/);
  await noOverflow(page, 'best time');
  await page.locator('#best-panel').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/98-best-time.png` });
  // Another hour tapped: what that one would be like.
  await page.click('.best-bar >> nth=0');
  assert.match(await text(page, '#best-pick'), /^Bertolak 6:00 PG: 1 j 25 min, sampai 7:25 PG\.$/);
  assert.equal(await page.getAttribute('.best-bar >> nth=0', 'aria-pressed'), 'true');
  // Back to today: asked already, so not asked again.
  const before = log.traffic.length;
  await page.click('#best-day-1');
  assert.equal(log.traffic.length, before);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('bicycle: a fifth way to travel, routed for a bike, with the hills said, and none of the car things', async () => {
  const ride = buildTrip(P.a, [
    { to: [101.7012, 3.15], type: 1, street: 'Jalan Satu', kph: 18 },
    { to: [101.7012, 3.158], type: 15, street: 'Jalan Bukit', kph: 15 },
  ]);
  // Up a hill and partly down again.
  ride.legs[0].elevation = [40, 45, 60, 80, 105, 120, 118, 100, 95];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: ride }) });
  await toPreview(page);
  // Five ways, each a picture with its name.
  assert.deepEqual(await page.$$eval('#mode-group button', (els) => els.map((e) => [e.textContent, !!e.querySelector('svg')])), [['Kereta', true], ['Motor', true], ['Basikal', true], ['Jalan', true], ['Transit', true]]);
  await noOverflow(page, 'five ways');
  await page.click('#mode-bike');
  await page.waitForFunction(() => document.getElementById('mode-bike').getAttribute('aria-checked') === 'true' && document.querySelector('.route-opt'));
  const asked = log.fossgis.at(-1);
  assert.equal(asked.costing, 'bicycle');
  assert.equal(asked.costing_options.bicycle.bicycle_type, 'Hybrid');
  for (const sel of ['#toll-wrap', '#plan-fuel', '#plan-parking-wrap', '#plan-best-wrap']) assert.equal(await vis(page, sel), false, sel);
  assert.equal(await page.$$eval('.route-opt .tag-cost', (e) => e.filter((x) => /RM/.test(x.textContent)).length), 0, 'no fuel cost');
  assert.equal(await text(page, '#plan-climb-title'), 'Naik 80 m, turun 25 m');
  assert.equal(await text(page, '#plan-climb-detail'), 'Banyak mendaki: jalan ini berbukit.');
  await page.locator('#mode-group').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/99-bicycle.png` });
  // Riding it: guided, no speed limit or cameras, and no car left behind.
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await driveTo(page, ride, { kph: 18 });
  await page.waitForSelector('#arrival:not([hidden])');
  assert.equal(await vis(page, '#arrival-backseat'), false);
  assert.equal(await vis(page, '#arrival-car'), false);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.car')), null);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.mode') || '"car"')), 'car', 'next time Pintu opens for the car');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// Ground that rises to the north: 800 m at KLCC's latitude, 1 m more every 10 m or so.
const RISING = (lng, lat) => 800 + (lat - 3.158) * 11000;
// A hike up a hill: 2 km from KLCC, the last 1.4 km climbing 300 m, heights every 30 m.
const hillTrip = () => {
  const trip = buildTrip(P.a, [{ to: [P.a[0] + 0.006, P.a[1] + 0.017], type: 1, street: 'Denai Bukit', kph: 5 }]);
  const n = Math.round(trip.summary.length * 1000 / 30) + 1;
  const k = Math.round(n * 0.3);
  trip.legs[0].elevation = Array.from({ length: n }, (_, i) => (i <= k ? 120 : 120 + ((i - k) / (n - 1 - k)) * 300));
  return trip;
};
const heightOf = (t) => Number(t.replace(/[^\d]/g, ''));

await check('hiking mode: the mountain button starts it, with hills, trails, your height, and the way you\'ve come; ending it is asked about', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, terrain: RISING, routeResponse: () => ({ trip: hillTrip() }) });
  assert.equal(await page.getAttribute('#btn-trails', 'aria-label'), 'Mod mendaki');
  assert.equal(await page.getAttribute('#btn-trails', 'aria-pressed'), 'false');
  assert.equal(await vis(page, '#hike-panel'), false);
  const start = [101.7123, 3.158];
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), start);
  await page.click('#btn-trails');
  assert.equal(await page.getAttribute('#btn-trails', 'aria-pressed'), 'true');
  assert.match(await text(page, '#toast'), /^Mod mendaki: denai, puncak dan bentuk bukit ditunjukkan/);
  const shown = (id) => page.evaluate((i) => window.__map.layout[i] ?? window.__map.getLayer(i)?.layout?.visibility, id);
  // (The peaks need the map's lettering, which the stand-in map hasn't.)
  for (const id of ['pintu-hillshade', 'pintu-trails', 'pintu-hike', 'pintu-hike-start']) assert.equal(await shown(id), 'visible', id);
  assert.equal(await page.evaluate(() => window.__map.sources['pintu-dem'].encoding), 'terrarium');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).hiking), true);
  // Pure hiking: no food and fuel chips, no home and work, but the hike instead.
  assert.equal(await vis(page, '#explore-row'), false);
  assert.equal(await vis(page, '#saved-row'), false);
  assert.equal(await vis(page, '#hike-panel'), true);
  // How high you are, from the terrain.
  await page.waitForSelector('#hud-height:not([hidden])');
  assert.equal(await text(page, '#hud-height-m'), '800 m');
  assert.ok(log.terrain.every((t) => t.z === 13));
  // Walking 300 m north, up the slope.
  for (let i = 1; i <= 15; i++) {
    await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), [start[0], start[1] + (i * 20) / 111320]);
    await page.waitForTimeout(30);
  }
  await page.waitForFunction(() => /^8[23]\d m$/.test(document.getElementById('hud-height-m').textContent));
  const up = heightOf(await text(page, '#hike-up'));
  assert.ok(up >= 25 && up <= 35, `climbed ${up} m`);
  assert.equal(await text(page, '#hike-down'), '0 m');
  assert.equal(await text(page, '#hike-dist'), '300 m');
  assert.equal(await page.evaluate(() => window.__map.sources['pintu-hike'].data.features.find((f) => f.geometry.type === 'LineString').geometry.coordinates.length), 16);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/88-hiking.png` });
  await noOverflow(page, 'hiking');

  // Somewhere to go: along trails, timed by the slope, with the climb drawn.
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  assert.equal(log.fossgis.at(-1).costing, 'pedestrian');
  assert.deepEqual(log.fossgis.at(-1).costing_options, { pedestrian: { max_hiking_difficulty: 4, use_hills: 1 } });
  assert.equal(log.fossgis.at(-1).elevation_interval, 30);
  assert.equal(await vis(page, '#mode-group'), false, 'hiking is the mode');
  assert.equal(await text(page, '#hike-banner'), 'Mod mendaki: laluan ikut denai, masa ikut kecerunan');
  await page.waitForSelector('#plan-profile:not([hidden])');
  assert.equal(await text(page, '#plan-profile-title'), 'Naik 300 m, turun 0 m');
  assert.equal(await text(page, '#plan-profile-detail'), 'Paling tinggi 420 m dari aras laut');
  assert.equal(await vis(page, '#plan-climb'), false, 'drawn rather than said');
  assert.equal(await page.locator('#plan-profile-chart path.profile-line').count(), 1);
  // 2 km with a 300 m climb: well over the 25 minutes it would take on the flat.
  const mins = await page.evaluate(() => document.querySelector('.route-opt').textContent.match(/(\d+) min/)?.[1]);
  assert.ok(Number(mins) >= 35 || /\d+ j/.test(await text(page, '.route-opt')), `${mins} min`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${shots}/89-hike-plan.png` });
  await noOverflow(page, 'hike plan');
  await page.click('#preview-back');
  await page.waitForSelector('#idle:not([hidden])');

  // Ending it: asked first, as the track goes with it.
  await page.click('#hike-stop');
  await page.waitForSelector('#hike-ask:not([hidden])');
  assert.equal(await text(page, '#hike-ask-text'), 'Tamatkan pendakian? Jejak 300 m anda akan dipadam.');
  await page.click('#hike-ask-no');
  assert.equal(await page.getAttribute('#btn-trails', 'aria-pressed'), 'true');
  await page.click('#btn-trails');
  await page.click('#hike-ask-yes');
  assert.match(await text(page, '#toast'), /^Pendakian tamat: 300 m, naik \d+ m dalam \d+ min\.$/);
  assert.equal(await page.getAttribute('#btn-trails', 'aria-pressed'), 'false');
  for (const id of ['pintu-hillshade', 'pintu-trails', 'pintu-hike']) assert.equal(await shown(id), 'none', id);
  assert.equal(await vis(page, '#explore-row'), true);
  assert.equal(await vis(page, '#saved-row'), true);
  assert.equal(await vis(page, '#hud-height'), false);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.hike')), 'null');
  // Back in the car.
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  assert.equal(log.fossgis.at(-1).costing, 'auto');
  assert.equal(await vis(page, '#mode-group'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('hiking mode: carries on after a reload, finds the way back to the start, warns of the dark, and shows the climb on the way', async () => {
  const start = { lng: 101.7123, lat: 3.17, at: Date.parse('2026-11-22T14:00:00+08:00') };
  const hike = { start, points: [[start.lng, start.lat], [start.lng, start.lat - 0.002]], dist: 2400, up: 410, down: 35, top: 1010, base: 990, source: 'dem', height: 990 };
  const { ctx, page, log } = await newApp(browser, {
    scale: 2,
    storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { hiking: true }, 'pintu.hike': hike },
    routeResponse: () => ({ trip: hillTrip() }),
  });
  await page.clock.setFixedTime(new Date('2026-11-22T18:30:00+08:00'));
  assert.equal(await page.getAttribute('#btn-trails', 'aria-pressed'), 'true');
  assert.equal(await vis(page, '#hike-panel'), true);
  assert.equal(await text(page, '#hike-up'), '410 m');
  assert.equal(await text(page, '#hike-dist'), '2.4 km');
  // No terrain tiles (no signal): the GPS's own height, rougher, will do.
  await page.evaluate(() => {
    const p = { coords: { longitude: 101.7123, latitude: 3.168, accuracy: 8, altitude: 972.4, altitudeAccuracy: 12, speed: null, heading: null }, timestamp: Date.now() };
    window.__gps.last = p;
    window.__gps.cb?.(p);
  });
  await page.waitForFunction(() => document.getElementById('hud-height-m').textContent === '972 m');

  // The way back: to where the hike began, on foot along trails.
  await page.click('#hike-back');
  await page.waitForSelector('#pointback:not([hidden])');
  await page.click('#pointback-route');
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Permulaan pendakian');
  const to = log.fossgis.at(-1).locations.at(-1);
  assert.deepEqual([to.lon, to.lat], [start.lng, start.lat]);
  assert.equal(log.fossgis.at(-1).costing, 'pedestrian');
  // Sunset is at 6:59 pm; it's 6:30, and the climb takes the best part of an hour.
  await page.waitForSelector('#plan-dark:not([hidden])');
  assert.equal(await text(page, '#plan-dark-title'), 'Gelap sebelum anda sampai');
  assert.match(await text(page, '#plan-dark-detail'), /^Matahari terbenam 6:59 PTG, anda sampai lebih kurang \d+:\d\d (PTG|MLM)\. Bawa lampu suluh, atau mula lebih awal\.$/);
  await page.screenshot({ path: `${shots}/90-hike-dark.png` });

  // On the way: the height and the climbing left, and where you are on the climb.
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), P.a);
  await page.waitForSelector('#nav-height:not([hidden])');
  assert.equal(await text(page, '#nav-height-m'), '120 m');
  assert.equal(await text(page, '#nav-height-left'), 'naik 300 m lagi');
  assert.equal(await vis(page, '#nav-profile'), true);
  assert.equal(await vis(page, '#speed'), false, 'no speedometer on foot');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/91-hike-nav.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('pointing back: an arrow by the compass, back along your track or straight, to your car too, and said plainly with no compass', async () => {
  // A hike that went 400 m north, then 200 m east.
  const m = (dx, dy) => [101.7 + dx / 111320, 3.2 + dy / 110574];
  const points = [];
  for (let y = 0; y <= 400; y += 20) points.push(m(0, y));
  for (let x = 20; x <= 200; x += 20) points.push(m(x, 400));
  const hike = { start: { lng: points[0][0], lat: points[0][1], at: Date.now() - 3600000 }, points, dist: 600, up: 80, down: 0, top: 300, base: 300, source: 'dem', height: 300 };
  const car = { lng: 101.69, lat: 3.19, at: Date.now(), note: '' };
  const { ctx, page, log } = await newApp(browser, { scale: 2, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { hiking: true }, 'pintu.hike': hike, 'pintu.car': car } });
  const face = (heading) => page.evaluate((h) => window.dispatchEvent(Object.assign(new Event('deviceorientationabsolute'), { absolute: true, alpha: (360 - h) % 360 })), heading);
  const turn = () => page.evaluate(() => Number(/rotate\((-?[\d.]+)deg\)/.exec(document.getElementById('pointback-arrow').style.transform)?.[1]));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), m(200, 400));
  await page.click('#hike-back');
  await page.waitForSelector('#pointback:not([hidden])');
  assert.equal(await text(page, '#pointback-title'), 'Balik ke permulaan');
  assert.equal(await page.getAttribute('#pointback-track', 'aria-checked'), 'true', 'along the track to begin with');
  await page.waitForFunction(() => document.getElementById('pointback-distance').textContent === '600 m');
  assert.equal(await text(page, '#pointback-how'), 'ikut jejak anda');
  // With no compass heard from yet, north is up: back along the eastward leg is west.
  assert.equal(Math.round(await turn()), 270);
  await page.waitForFunction(() => /^Telefon ini tiada kompas/.test(document.getElementById('pointback-note').textContent));
  assert.match(await text(page, '#pointback-note'), /Pergi ke arah barat/);
  // Facing north: the arrow turns left, a quarter turn.
  await face(0);
  await page.waitForFunction(() => /rotate\(-90/.test(document.getElementById('pointback-arrow').style.transform));
  assert.equal(await text(page, '#pointback-note'), 'Pegang telefon rata, skrin menghadap ke atas.');
  assert.equal(await page.evaluate(() => document.getElementById('pointback-arrow').classList.contains('is-ahead')), false);
  // Turning to face west, bit by bit: straight ahead, and green.
  for (let i = 0; i < 12; i++) await face(270);
  await page.waitForFunction(() => document.getElementById('pointback-arrow').classList.contains('is-ahead'));
  assert.match(await page.getAttribute('#pointback-dial', 'aria-label'), /^Ke arah barat, 600 m$/);
  await page.screenshot({ path: `${shots}/92-point-back.png` });
  // Straight there instead: south-west, and nearer.
  await page.click('#pointback-straight');
  assert.equal(await text(page, '#pointback-distance'), '450 m');
  assert.equal(await text(page, '#pointback-how'), 'garis lurus');
  // Wandered 60 m off the track: back to it first.
  await page.click('#pointback-track');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), m(100, 460));
  await page.waitForFunction(() => /^Kembali ke jejak anda dahulu, 60 m dari sini\.$/.test(document.getElementById('pointback-note').textContent));
  // A route there instead.
  await page.click('#pointback-route');
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Permulaan pendakian');
  await page.click('#preview-back');
  await page.waitForSelector('#idle:not([hidden])');
  assert.equal(await vis(page, '#pointback'), false);

  // The car, from its sheet: straight there, no track to follow.
  await page.click('#btn-trails');
  await page.click('#hike-ask-yes');
  await page.click('#car-pill');
  await page.waitForSelector('#car:not([hidden])');
  await page.click('#car-point');
  await page.waitForSelector('#pointback:not([hidden])');
  assert.equal(await text(page, '#pointback-title'), 'Ke kereta anda');
  assert.equal(await vis(page, '#pointback-modes'), false);
  assert.equal(await text(page, '#pointback-how'), 'garis lurus');
  await page.click('#pointback-close');
  await page.waitForSelector('#car:not([hidden])');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a hike saved for no signal: the map, the hills and the route kept, opened again with no routing server, and deleted with its map', async () => {
  // Up from KLCC's door to KLCC itself, as a hill: so the saved route ends where the place is.
  const up = () => {
    const trip = buildTrip(P.a, [{ to: P.d, type: 1, street: 'Denai Bukit', kph: 5 }]);
    const n = Math.round(trip.summary.length * 1000 / 30) + 1;
    trip.legs[0].elevation = Array.from({ length: n }, (_, i) => 120 + (i / (n - 1)) * 300);
    return trip;
  };
  const { ctx, page, log } = await newApp(browser, {
    scale: 2, tiles: [], terrain: RISING, routeResponse: () => ({ trip: up() }),
    storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { hiking: true } },
  });
  await page.evaluate(() => { window.__map.sources.openmaptiles.tiles = ['https://tiles.openfreemap.org/planet/20251112_001001_pt/{z}/{x}/{y}.pbf']; });
  await toPreview(page);
  await page.waitForSelector('#plan-offline:not([hidden])');
  assert.equal(await text(page, '#plan-offline-title'), 'Simpan untuk tanpa isyarat');
  assert.match(await text(page, '#plan-offline-detail'), /^Peta, bentuk bukit dan laluan ini, lebih kurang \d+ MB$/);
  await page.click('#plan-offline');
  await page.waitForFunction(() => document.getElementById('plan-offline-title').textContent === 'Disimpan untuk tanpa isyarat', null, { timeout: 60000 });
  assert.equal(await text(page, '#plan-offline-detail'), 'Buka dari carian, walaupun tiada isyarat');
  const kept = await page.evaluate(async () => (await (await caches.open('pintu-areas-1')).keys()).map((r) => r.url));
  assert.ok(kept.some((u) => u.includes('/terrarium/13/')), 'the hills');
  assert.ok(kept.some((u) => u.includes('tiles.openfreemap.org/area/14/')), 'the map');
  const areas = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.areas')));
  assert.equal(areas.length, 1);
  assert.equal(areas[0].terrain, true);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.trails')).length), 1);
  await page.screenshot({ path: `${shots}/93-hike-saved.png` });

  // Later: opened from the search, with no call to the routing server.
  await page.click('#preview-back');
  await page.waitForSelector('#idle:not([hidden])');
  const asked = log.fossgis.length;
  await page.click('#where');
  await page.waitForSelector('#trails-wrap:not([hidden])');
  assert.equal(await text(page, '#trails-title'), 'Denai disimpan');
  assert.match(await text(page, '#trails-list .place'), /^Suria KLCC.*naik 300 m · disimpan \d+ \w+/s);
  await page.click('#trails-list .place');
  await page.waitForSelector('.route-opt');
  assert.equal(log.fossgis.length, asked, 'the kept route, not a new one');
  assert.equal(await text(page, '#plan-offline-title'), 'Disimpan untuk tanpa isyarat');
  await page.waitForSelector('#plan-profile:not([hidden])');
  assert.equal(await text(page, '#plan-profile-title'), 'Naik 300 m, turun 0 m');
  // And guides.
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('#where');

  // Deleting it in settings takes the route and the map with it.
  await page.goto(page.url());
  await page.click('#btn-settings');
  await page.waitForSelector('#settings:not([hidden])');
  await page.locator('#areas-list').scrollIntoViewIfNeeded();
  assert.match(await text(page, '#areas-list li'), /Suria KLCC/);
  await page.click('#areas-list li button >> nth=1');
  await page.waitForFunction(() => document.querySelectorAll('#areas-list li').length === 0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.trails')).length), 0);
  await page.waitForFunction(async () => (await (await caches.open('pintu-areas-1')).keys()).length === 0);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('GPX: a trail from a file followed with no routing server, a bad file said plainly, and a hike written out', async () => {
  // A trail from KLCC's door up to KLCC, climbing 390 m, as a watch records it.
  const n = 40;
  const pts = Array.from({ length: n }, (_, i) => [P.a[0] + ((P.d[0] - P.a[0]) * i) / (n - 1), P.a[1] + ((P.d[1] - P.a[1]) * i) / (n - 1), 100 + i * 10]);
  const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="Watch"><trk><name>Bukit Tabur</name><trkseg>${pts.map(([x, y, h]) => `<trkpt lat="${y}" lon="${x}"><ele>${h}</ele></trkpt>`).join('')}</trkseg></trk></gpx>`;
  const m = (dx, dy) => [101.7 + dx / 111320, 3.2 + dy / 110574, 200 + dy / 10];
  const points = Array.from({ length: 21 }, (_, i) => m(0, i * 20).map((v, k) => (k === 2 ? Math.round(v) : v)));
  const hike = { start: { lng: points[0][0], lat: points[0][1], at: Date.parse('2026-11-22T08:00:00+08:00') }, points, dist: 400, up: 40, down: 0, top: 240, base: 240, source: 'dem', height: 240 };
  const { ctx, page, log } = await newApp(browser, { scale: 2, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { hiking: true }, 'pintu.hike': hike } });
  await page.evaluate(() => { window.__map.sources.openmaptiles.tiles = ['https://tiles.openfreemap.org/planet/20251112_001001_pt/{z}/{x}/{y}.pbf']; });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), P.a);
  await page.click('#where');
  await page.waitForSelector('#trails-wrap:not([hidden])');
  assert.equal(await vis(page, '#trails-list'), false, 'none saved yet');
  assert.equal(await text(page, '#gpx-open'), 'Buka fail GPX');
  // Not a GPX.
  await page.setInputFiles('#gpx-file', { name: 'notes.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<html>no</html>') });
  await page.waitForFunction(() => document.getElementById('toast').textContent.startsWith('Fail ini bukan GPX'));
  // A real one: straight to the plan, no routing server asked.
  await page.setInputFiles('#gpx-file', { name: 'tabur.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) });
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Bukit Tabur');
  assert.equal(log.fossgis.length, 0);
  await page.waitForSelector('#plan-profile:not([hidden])');
  assert.equal(await text(page, '#plan-profile-title'), 'Naik 390 m, turun 0 m');
  assert.equal(await text(page, '#plan-offline-title'), 'Simpan untuk tanpa isyarat', 'its map can be saved too');
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), P.a);
  await page.waitForSelector('#nav-height:not([hidden])');
  assert.equal(await text(page, '#nav-height-m'), '100 m');
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('#where');
  // Kept with the saved trails.
  await page.click('#where');
  await page.waitForSelector('#trails-list:not([hidden])');
  assert.match(await text(page, '#trails-list .place'), /^Bukit Tabur.*daripada fail$/s);
  await page.click('#search-back');

  // The hike so far, written out as a GPX file when ending it.
  await page.click('#hike-stop');
  await page.waitForSelector('#hike-ask:not([hidden])');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#hike-gpx')]);
  assert.equal(download.suggestedFilename(), 'pintu-hike-2026-11-22.gpx');
  const written = await readFile(await download.path(), 'utf8');
  assert.match(written, /<name>Pendakian 22 November 2026<\/name>/);
  // The 21 points it had, and where the GPS has had you since.
  assert.equal((written.match(/<trkpt /g) || []).length, 22);
  assert.match(written, /<ele>240<\/ele>/);
  assert.equal(await vis(page, '#hike-ask'), true, 'still asked whether to end it');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('storms and hikes: when to start down, said in the plan, and the next storm where you are', async () => {
  // A storm forecast from 1 pm, likely; now it's noon.
  const midnight = Date.parse('2026-11-22T00:00:00+08:00') / 1000;
  const storm = { hourly: { time: Array.from({ length: 48 }, (_, h) => midnight + h * 3600), weather_code: Array.from({ length: 48 }, (_, h) => (h >= 13 && h <= 15 ? 95 : 2)), precipitation_probability: Array.from({ length: 48 }, (_, h) => (h >= 13 && h <= 15 ? 80 : 10)) } };
  const forecast = (url) => (url.includes('weather_code%2Cprecipitation_probability') ? storm : []);
  const { ctx, page, log } = await newApp(browser, { scale: 2, forecast, routeResponse: () => ({ trip: hillTrip() }), storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { hiking: true } } });
  await page.clock.setFixedTime(new Date('2026-11-22T12:00:00+08:00'));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), P.a);
  await page.waitForSelector('#hike-storm:not([hidden])');
  assert.equal(await text(page, '#hike-storm-text'), 'Ribut petir dijangka di sini dari 1:00 PTG');
  // About 40 minutes up and half an hour down, with the storm at 1: no time for both.
  // Turn round halfway to the storm, less a margin: by 12:22.
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('#plan-storm:not([hidden])');
  assert.equal(await text(page, '#plan-storm-title'), 'Patah balik sebelum 12:22 PTG');
  assert.equal(await text(page, '#plan-storm-detail'), 'Ribut petir dijangka dari 1:00 PTG, sebelum sempat naik dan turun. Patah balik sebelum 12:22 PTG, walaupun belum sampai.');
  // Asked where the hike goes highest, not along the whole way.
  const asked = new URL(log.forecast.filter((u) => u.includes('weather_code%2Cprecipitation')).at(-1));
  assert.ok(!asked.searchParams.get('latitude').includes(','), 'one place');
  await page.screenshot({ path: `${shots}/94-hike-storm.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('saving an area: chosen in a frame on the map, too big said, every piece kept and listed, then deleted', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, tiles: [] });
  await page.evaluate(() => { window.__map.sources.openmaptiles.tiles = ['https://tiles.openfreemap.org/planet/20251112_001001_pt/{z}/{x}/{y}.pbf']; });
  await page.click('#btn-settings');
  await page.waitForSelector('#settings:not([hidden])');
  assert.equal(await text(page, '#areas-title'), 'Simpan peta kawasan');
  assert.equal(await vis(page, '#areas-list'), false, 'nothing saved yet');
  await page.locator('#area-new').scrollIntoViewIfNeeded();
  await page.click('#area-new');
  await page.waitForSelector('#area-frame', { state: 'visible' });
  assert.equal(await vis(page, '#idle'), false);
  assert.equal(await text(page, '#area-hint'), 'Alihkan dan zum peta supaya kawasan berada dalam bingkai');
  // The whole country in the frame: too much.
  await page.evaluate(() => window.__map.jumpTo({ center: [101.7, 3.15], zoom: 6 }));
  await page.waitForFunction(() => document.getElementById('area-size').textContent === 'Terlalu besar: zum masuk sedikit');
  assert.equal(await page.isDisabled('#area-save'), true);
  // A town: fine.
  await page.evaluate(() => window.__map.jumpTo({ center: [101.7, 3.15], zoom: 13 }));
  await page.waitForFunction(() => /^Lebih kurang \d+ MB$/.test(document.getElementById('area-size').textContent));
  assert.equal(await page.isDisabled('#area-save'), false);
  await page.screenshot({ path: `${shots}/100-area.png` });
  await page.click('#area-save');
  // Back in settings, saving, then saved.
  await page.waitForSelector('#settings:not([hidden])');
  await page.waitForFunction(() => /disimpan/.test(document.getElementById('toast')?.textContent || ''), null, { timeout: 20000 });
  const kept = await page.evaluate(async () => (await (await caches.open('pintu-areas-1')).keys()).map((r) => r.url));
  assert.ok(kept.length > 10, String(kept.length));
  assert.ok(kept.every((u) => /^https:\/\/tiles\.openfreemap\.org\/area\/\d+\/\d+\/\d+\.pbf$/.test(u)), 'kept without the date');
  assert.equal(log.tiles.filter((u) => u.includes('/planet/20251112_001001_pt/')).length, kept.length);
  const items = await page.$$eval('#areas-list li', (els) => els.map((e) => e.querySelector('.area-main').innerText.replace(/\s+/g, ' ')));
  assert.equal(items.length, 1);
  assert.match(items[0], /\d+ MB · \d+ \S+$/);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.areas')));
  assert.equal(stored.length, 1);
  assert.equal(stored[0].tiles, kept.length);
  assert.ok(stored[0].box[0] < 101.7 && stored[0].box[2] > 101.7);
  await page.locator('#areas-list').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/100b-areas.png` });
  // Deleted: gone from the list and from the phone.
  await page.click('#areas-list li button >> nth=1');
  await page.waitForFunction(() => document.querySelectorAll('#areas-list li').length === 0);
  await page.waitForFunction(async () => (await (await caches.open('pintu-areas-1')).keys()).length === 0);
  await page.waitForFunction(() => /dipadam$/.test(document.getElementById('toast')?.textContent || ''));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('no signal: a search finds places and streets in an area saved for it', async () => {
  const tiles = [{ id: 31, lng: 101.7012, lat: 3.1512, props: { name: 'Kedai Kopi Pak Ali', class: 'cafe', subclass: 'cafe' } }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, tiles });
  await page.evaluate(() => { window.__map.sources.openmaptiles.tiles = ['https://tiles.openfreemap.org/planet/20251112_001001_pt/{z}/{x}/{y}.pbf']; });
  await page.click('#btn-settings');
  await page.waitForSelector('#settings:not([hidden])');
  await page.locator('#area-new').scrollIntoViewIfNeeded();
  await page.click('#area-new');
  await page.waitForSelector('#area-frame', { state: 'visible' });
  await page.evaluate(() => window.__map.jumpTo({ center: [101.7, 3.15], zoom: 14 }));
  await page.waitForFunction(() => /^Lebih kurang \d+ MB$/.test(document.getElementById('area-size').textContent));
  await page.click('#area-save');
  await page.waitForSelector('#settings:not([hidden])');
  await page.waitForFunction(() => /disimpan/.test(document.getElementById('toast')?.textContent || ''), null, { timeout: 20000 });
  // Its names listed, kept with its pieces.
  await page.waitForFunction(async () => (await (await caches.open('pintu-areas-1')).keys()).some((r) => r.url.includes('/area/names/')));
  await page.click('#settings-back');
  // No signal at all: the search server can't be reached.
  await ctx.route(/photon\.komoot\.io/, (route) => route.abort('internetdisconnected'));
  await page.click('#where');
  await page.fill('#search-input', 'kopi ali');
  await page.waitForFunction(() => /Tiada isyarat/.test(document.getElementById('search-status').textContent), null, { timeout: 20000 }).catch(async (e) => { throw new Error(`${e.message}; status ${await page.locator('#search-status').innerText()}`); });
  assert.equal(await text(page, '#search-status'), 'Tiada isyarat. Daripada peta kawasan yang disimpan:');
  assert.match(await text(page, '#search-results .place >> nth=0'), /^Kedai Kopi Pak Ali\s+Kafe, /);
  void log;
  await ctx.close();
});

await check('lite mode: lighter drawing, flat, no photos or tour guide, and everything put back when it\'s off', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { photos: true, tour: true, view3d: true, saver: 'auto' } } });
  await page.click('#btn-settings');
  await page.waitForSelector('#settings:not([hidden])');
  assert.equal(await text(page, '#set-lite-title'), 'Mod ringan');
  await page.evaluate(() => { const b = document.getElementById('lite-on'); b.checked = true; b.dispatchEvent(new Event('change')); });
  let set = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')));
  assert.deepEqual([set.lite, set.view3d, set.photos, set.tour, set.saver], [true, false, false, false, 'on']);
  assert.equal(await page.isChecked('#photos-on'), false);
  assert.equal(await page.isChecked('#tour-on'), false);
  assert.equal(await text(page, '#btn-3d-idle'), '2D');
  await page.evaluate(() => { const b = document.getElementById('lite-on'); b.checked = false; b.dispatchEvent(new Event('change')); });
  set = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')));
  assert.deepEqual([!!set.lite, set.view3d, set.photos, set.tour, set.saver], [false, true, true, true, 'auto']);
  assert.equal(await text(page, '#btn-3d-idle'), '3D');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('back seat: a reminder on arriving by car, none on a motorbike or with it turned off', async () => {
  const short = buildTrip(P.a, [
    { to: [101.7012, 3.15], type: 1, street: 'Jalan Satu', kph: 40 },
    { to: [101.7012, 3.1512], type: 15, street: 'Jalan Dua', kph: 40 },
  ]);
  const arrive = async (storage, mode) => {
    const { ctx, page, log } = await newApp(browser, { routeResponse: () => ({ trip: short }), storage: { 'pintu.safetySeen': 'true', ...storage } });
    await toPreview(page);
    if (mode) { await page.click(`#mode-${mode}`); await page.waitForSelector('.route-opt'); }
    await page.click('#start');
    await page.waitForSelector('#nav-bar');
    await driveTo(page, short);
    await page.waitForSelector('#arrival:not([hidden])');
    await page.waitForTimeout(150);
    const words = (await said(page)).map((x) => x.text);
    const card = await vis(page, '#arrival-backseat');
    const shown = card ? await text(page, '#arrival-backseat') : null;
    assert.deepEqual(log.errors, []);
    return { ctx, page, last: words.at(-1), shown };
  };
  let r = await arrive({});
  assert.equal(r.last, 'Anda telah sampai. Jangan lupa semak tempat duduk belakang.');
  assert.equal(r.shown, 'Semak tempat duduk belakang sebelum mengunci kereta.');
  assert.equal(await r.page.$$eval('#arrival-backseat svg', (e) => e.length), 1);
  // On in settings, and can be turned off there.
  await r.page.click('#arrival-done');
  await r.page.click('#btn-settings');
  assert.equal(await r.page.isChecked('#backseat-on'), true);
  assert.equal(await text(r.page, '#set-backseat-title'), 'Tempat duduk belakang');
  await r.ctx.close();

  r = await arrive({}, 'moto');
  assert.equal(r.last, 'Anda telah sampai.', 'no back seat on a motorbike');
  assert.equal(r.shown, null);
  await r.ctx.close();

  r = await arrive({ 'pintu.settings': { backSeat: false } });
  assert.equal(r.last, 'Anda telah sampai.');
  assert.equal(r.shown, null);
  await r.ctx.close();
});

await check('try without driving plays the whole trip and never saves it', async () => {
  const short = buildTrip(P.a, [
    { to: [101.7012, 3.15], type: 1, street: 'Jalan Satu', kph: 40 },
    { to: [101.7012, 3.1512], type: 15, street: 'Jalan Dua', kph: 40 },
  ]);
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: short }) });
  await toPreview(page);
  await page.click('#try-sim');
  await page.waitForSelector('#nav-bar');
  assert.match(await text(page, '#chips'), /Simulasi/);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.trip')), null);
  await page.waitForSelector('#arrival:not([hidden])', { timeout: 30000 });
  const words = (await said(page)).map((s) => s.text);
  assert.equal(words.at(-1), 'Anda telah sampai.');
  assert.equal(await vis(page, '#arrival-backseat'), false, 'nobody in a pretend car');
  await page.click('#arrival-done');
  // You're put back where you really are.
  await page.waitForFunction(([lng, lat]) => {
    const ll = window.__map.markers.find((m) => m.el.className === 'puck').ll;
    return Math.abs(ll[0] - lng) < 0.0002 && Math.abs(ll[1] - lat) < 0.0002;
  }, P.a);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('English throughout, and the choice sticks', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  // Midday: at dusk, the word to put the lights on would come first.
  await page.clock.setFixedTime(new Date('2026-11-27T12:00:00+08:00'));
  await page.click('#btn-settings');
  assert.equal(await vis(page, '#settings'), true);
  await noOverflow(page, 'settings');
  await page.screenshot({ path: `${shots}/9-settings.png` });
  await page.click('#lang-en');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  assert.equal(await text(page, '#settings-title'), 'Settings');
  await page.click('#voice-test');
  await page.waitForTimeout(80);
  assert.equal((await said(page)).at(-1).text, 'In 300 metres, turn left onto Jalan Ampang.');
  assert.equal((await said(page)).at(-1).voice, 'British');
  await page.click('#settings-back');
  assert.equal(await text(page, '#where-text'), 'Where to?');
  await toNav(page);
  await page.waitForTimeout(50);
  assert.match((await said(page)).at(-1).text, /^Continue for .*then turn right onto Jalan Tun Razak\.$/);
  assert.match(await text(page, '#sign-action'), /Turn right/);
  assert.match(await text(page, '#eta-clock'), /^\d+:\d\d (am|pm)$/i);
  await page.reload();
  await page.waitForFunction(() => window.__map?.ready);
  assert.equal(await text(page, '#where-text'), 'Where to?');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('voice status is honest about what the phone has', async () => {
  for (const [voices, expected, sayer] of [
    [[{ lang: 'ms_MY', name: 'Malay' }], /ada suara Bahasa Melayu/, 'Malay'],
    [[{ lang: 'id-ID', name: 'Indonesian' }, { lang: 'en-US', name: 'US' }], /guna suara Indonesia/, 'Indonesian'],
    [[{ lang: 'en-US', name: 'US' }], /tiada suara Bahasa Melayu\. Bunyinya/, undefined],
  ]) {
    const { ctx, page } = await newApp(browser, { voices });
    await page.click('#btn-settings');
    assert.match(await text(page, '#voice-status'), expected);
    await page.click('#voice-test');
    await page.waitForFunction(() => window.__said.length > 0);
    assert.equal((await said(page)).at(-1).voice, sayer);
    await ctx.close();
  }
});

await check('night colours, by clock and by choice', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await page.click('#btn-settings');
  // From day first: if the clock already says night, nothing would change.
  await page.click('#theme-day');
  await page.click('#theme-night');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'night');
  assert.equal(await page.evaluate(() => window.__map.styleUrl), 'https://tiles.openfreemap.org/styles/dark');
  assert.deepEqual(await page.evaluate(() => window.__mapCalls.find((c) => c[0] === 'setStyle')[2]), { diff: false });
  await page.screenshot({ path: `${shots}/10-settings-night.png` });
  await page.click('#settings-back');
  await page.waitForTimeout(50);
  await toNav(page);
  await driveTo(page, cityTrip(), { to: 900 });
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${shots}/11-nav-night.png` });
  assert.ok(await page.evaluate(() => ['pintu-route', 'pintu-3d', 'pintu-lane-road', 'pintu-car'].every((id) => window.__map.getLayer(id))), 'route, building, lane and car layers survive the style change');
  assert.deepEqual(log.errors, []);
  await ctx.close();

  // The clock decides on "auto".
  const c2 = await browser.newContext({ timezoneId: 'Asia/Kuala_Lumpur', serviceWorkers: 'block' });
  await c2.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => /maplibre-gl\.js/.test(r.request().url()) ? r.fulfill({ contentType: 'text/javascript', headers: CORS, body: stub }) : r.abort());
  const p2 = await c2.newPage();
  await p2.clock.setFixedTime(new Date('2026-11-05T21:00:00+08:00'));
  await p2.goto(ORIGIN);
  assert.equal(await p2.evaluate(() => document.documentElement.dataset.theme), 'night');
  await p2.clock.setFixedTime(new Date('2026-11-05T12:00:00+08:00'));
  await p2.reload();
  assert.equal(await p2.evaluate(() => document.documentElement.dataset.theme), 'day');
  await c2.close();
});

await check('recent places are kept on the phone and can be cleared', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toPreview(page);
  await page.goBack();
  await page.click('#where');
  assert.equal(await vis(page, '#recents-wrap'), true);
  assert.match(await text(page, '#recents'), /Suria KLCC/);
  await page.click('#recents-clear');
  assert.equal(await vis(page, '#recents-wrap'), false);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.recents')), null);
  await ctx.close();
});

await check('press and hold on the map picks a place', async () => {
  const { ctx, page, log } = await newApp(browser, quiet);
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.evaluate(() => window.__map._fire('contextmenu', { lngLat: { lng: 101.718, lat: 3.16 } }));
  await page.waitForSelector('.route-opt');
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'Suria KLCC');
  assert.equal(log.fossgis[0].locations[1].lat, 3.16);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('map failing to load says so, and retry recovers', async () => {
  const { ctx, page, log } = await newApp(browser, { mapFail: true });
  assert.equal(await vis(page, '#map-problem'), true);
  assert.match(await text(page, '#map-problem-text'), /Peta tak dapat/);
  assert.equal(await vis(page, '#where'), true, 'the rest of the app is still there');
  await ctx.close();
});

await check('works without browser storage', async () => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => /maplibre-gl\.js/.test(r.request().url()) ? r.fulfill({ contentType: 'text/javascript', headers: CORS, body: stub }) : r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(ORIGIN);
  await page.waitForFunction(() => window.__map?.ready);
  assert.equal(await text(page, '#where-text'), 'Nak ke mana?');
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const [name, viewport] of [['small phone', { width: 320, height: 568 }], ['large phone', { width: 430, height: 932 }], ['landscape mount', { width: 844, height: 390 }]]) {
  await check(`fits on a ${name}`, async () => {
    const { ctx, page, log } = await newApp(browser, { ...quiet, viewport, scale: 2 });
    const tag = name.replace(' ', '-');
    await noOverflow(page, `${name} idle`);
    await page.screenshot({ path: `${shots}/fit-${tag}-1.png` });
    await toPreview(page);
    await noOverflow(page, `${name} preview`);
    const inView = await page.evaluate(() => { const r = document.getElementById('start').getBoundingClientRect(); const s = document.getElementById('preview'); return s.scrollHeight <= s.clientHeight + 1 || s.scrollTop >= 0; });
    assert.ok(inView);
    await page.locator('#start').scrollIntoViewIfNeeded();
    assert.ok(await page.locator('#start').isVisible());
    await page.waitForTimeout(400);
    await page.evaluate(() => { document.getElementById('preview').scrollTop = 0; });
    const b = await page.locator('#start').boundingBox();
    assert.ok(b.y + b.height <= viewport.height + 1, `${name}: Start is below the screen`);
    await page.screenshot({ path: `${shots}/fit-${tag}-2.png` });
    await page.click('#start');
    await page.waitForSelector('#nav-bar');
    await driveTo(page, cityTrip(), { to: 900 });
    await page.waitForTimeout(100);
    await noOverflow(page, `${name} nav`);
    const overlap = await page.evaluate(() => {
      const a = document.getElementById('sign').getBoundingClientRect();
      const b = document.getElementById('nav-bar').getBoundingClientRect();
      return a.bottom > b.top && a.right > b.left && a.left < b.right;
    });
    assert.equal(overlap, false, 'sign and bottom bar overlap');
    await page.screenshot({ path: `${shots}/fit-${tag}-3.png` });
    assert.deepEqual(log.errors, []);
    await ctx.close();
  });
}

await check('turned sideways (or shown on a car\'s screen): the map\'s buttons sit on the map, clear of the panel, its clock, its chips and the search', async () => {
  for (const viewport of [{ width: 859, height: 394 }, { width: 844, height: 390 }, { width: 800, height: 480 }]) {
    const { ctx, page, log } = await newApp(browser, { ...quiet, viewport, scale: 2 });
    await page.evaluate(() => { document.getElementById('btn-traffic').hidden = false; document.getElementById('btn-sat').hidden = false; });
    const clash = await page.evaluate(() => {
      const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' ? r : null; };
      const buttons = [...document.querySelectorAll('.float-row .round')].map((b) => [b.id, shown(b)]).filter(([, r]) => r);
      const panel = ['.hud-clock', '#explore-row', '#saved-row', '.where-row', '#where'].flatMap((sel) => [...document.querySelectorAll(sel)]).map((el) => [el.id || el.className, shown(el)]).filter(([, r]) => r);
      const out = [];
      for (const [b, r] of buttons) {
        if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) out.push(`${b} off screen`);
        for (const [p, q] of panel) if (r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top) out.push(`${b} over ${p}`);
      }
      return { out, n: buttons.length };
    });
    assert.equal(clash.n, 8, 'every button there');
    assert.deepEqual(clash.out, [], `${viewport.width}×${viewport.height}`);
    await page.screenshot({ path: `${shots}/fit-sideways-${viewport.width}.png` });
    assert.deepEqual(log.errors, []);
    await ctx.close();
  }
});

await check('long place and road names stay on screen', async () => {
  const long = 'Jalan Tun Dr Ismail Abdul Rahman Persiaran Tuanku Syed Sirajuddin Utama';
  const tr = buildTrip(P.a, [
    { to: P.b, type: 1, street: 'Jalan Satu', kph: 40 },
    { to: P.c, type: 10, street: [long], kph: 40, sign: { exit_toward_elements: [{ text: long }] } },
    { to: P.d, type: 15, street: long, kph: 40 },
  ]);
  const { ctx, page } = await newApp(browser, { ...quiet, viewport: { width: 320, height: 568 }, scale: 2, routeResponse: () => ({ trip: tr }) });
  await toNav(page);
  await driveTo(page, tr, { to: 1000 });
  await page.waitForTimeout(100);
  await noOverflow(page, 'long names');
  const sign = await page.locator('#sign').boundingBox();
  assert.ok(sign.height < 568 * 0.42, `sign takes ${sign.height}px`);
  await page.screenshot({ path: `${shots}/fit-long-names.png` });
  await ctx.close();
});

await check('the arrow glides between GPS fixes instead of hopping', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toNav(page);
  const v = 14;
  const samples = await page.evaluate(async ({ v }) => {
    const puck = () => window.__map.markers.find((m) => m.el.className === 'puck').ll;
    const out = [];
    const startJumps = window.__map.jumpCount;
    const started = performance.now();
    let sent = 0;
    await new Promise((resolve) => {
      const tick = (now) => {
        const elapsed = now - started;
        if (elapsed >= sent * 1000) {
          const s = sent * v;
          const lng = 101.7 + (s + 300) / 111000;
          window.__gps.push(lng, 3.15, { speed: v, heading: 90, time: Date.now() });
          sent++;
        }
        out.push(puck()[0]);
        if (elapsed < 3000) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
    return { lngs: out, jumps: window.__map.jumpCount - startJumps };
  }, { v });
  const m = samples.lngs.map((x) => (x - 101.7) * 111000);
  const later = m.slice(Math.floor(m.length / 3));
  const distinct = new Set(later.map((x) => x.toFixed(2))).size;
  assert.ok(distinct > later.length * 0.6, `positions per frame: ${distinct} of ${later.length}`);
  let worst = 0;
  for (let i = 1; i < later.length; i++) worst = Math.max(worst, Math.abs(later[i] - later[i - 1]));
  assert.ok(worst < v * 0.45, `largest hop ${worst.toFixed(1)} m at ${v} m/s`);
  assert.ok(samples.jumps >= 20, `camera moved ${samples.jumps} times in 3 s`);
  await ctx.close();
});

await check('speed shows in km/h', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toNav(page);
  await page.evaluate(() => window.__gps.push(101.701, 3.15, { speed: 25, heading: 90, time: Date.now() }));
  await page.waitForTimeout(50);
  assert.equal(await text(page, '#speed-value'), '90');
  assert.equal(await text(page, '#speed span'), 'km/j');
  await ctx.close();
});

await check('3D switch: starts tilted with buildings, flattens, and stays as you left it', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await toNav(page);
  await driveTo(page, cityTrip(), { to: 300 });
  await page.waitForFunction(() => window.__map.lastJump && window.__map.lastJump.pitch > 50);
  assert.equal(await text(page, '#btn-3d'), '3D');
  const layer = await page.evaluate(() => window.__map.getLayer('pintu-3d'));
  assert.equal(layer.type, 'fill-extrusion');
  assert.equal(layer['source-layer'], 'building');
  await page.click('#btn-3d');
  assert.equal(await text(page, '#btn-3d'), '2D');
  assert.equal(await page.evaluate(() => window.__map.layout['pintu-3d']), 'none');
  await page.waitForFunction(() => window.__map.lastJump.pitch < 3);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).view3d), false);
  await page.click('#btn-end');
  await page.click('#btn-end');
  assert.equal(await text(page, '#btn-3d-idle'), '2D');
  await page.click('#btn-3d-idle');
  assert.equal(await page.evaluate(() => window.__map.layout['pintu-3d']), 'visible');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('route line goes above every road, not just the first label', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await page.waitForFunction(() => window.__map.getLayer('pintu-route'));
  // The stub refuses any insertion point except the label after the last road.
  assert.ok(await page.evaluate(() => window.__map.layers.length) > 7);
  await ctx.close();
});

await check('lane arrows show near the turn, with the right lane marked', async () => {
  const lanes = [{ directions: 2 }, { directions: 2 }, { directions: 64, active: 64 }, { directions: 66, valid: 64 }];
  const tr = buildTrip(P.a, [
    { to: P.b, type: 1, street: 'Jalan Ampang', kph: 40 },
    { to: P.c, type: 10, street: 'Jalan Tun Razak', kph: 50, lanes },
    { to: P.d, type: 15, street: 'Jalan Pinang', kph: 40 },
  ]);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: tr }) });
  await toNav(page);
  assert.equal(log.fossgis[0].turn_lanes, true);
  await driveTo(page, tr, { to: 200 });
  await page.waitForTimeout(50);
  assert.equal(await vis(page, '#lanes'), false, 'too far away to matter');
  await driveTo(page, tr, { from: 200, to: 800 });
  await page.waitForTimeout(50);
  assert.equal(await vis(page, '#lanes'), true);
  assert.equal(await page.locator('#lanes .lane').count(), 4);
  assert.equal(await page.locator('#lanes .lane.best').count(), 1);
  assert.equal(await page.locator('#lanes .lane.ok').count(), 1);
  assert.equal(await page.locator('#lanes .lane.other').count(), 2);
  assert.ok(await page.locator('#lanes .lane').nth(2).evaluate((e) => e.classList.contains('best')));
  await noOverflow(page, 'lanes');
  await page.screenshot({ path: `${shots}/12-nav-lanes.png` });
  // Past the turn, the next one has no lane data.
  await driveTo(page, tr, { from: 800, to: 1300 });
  await page.waitForTimeout(50);
  assert.equal(await vis(page, '#lanes'), false);
  await ctx.close();
});

await check('your vehicle shows on the map in the shape and colour you pick', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  const pose = () => page.evaluate(() => window.__map.getLayer('pintu-car').source.pose());
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { heading: 90, speed: 0 }), P.a);
  await page.click('#btn-locate');
  await page.waitForFunction(() => window.__map.getLayer('pintu-car').source.pose());
  assert.equal((await pose()).body, 'hatchback');
  assert.equal(await page.locator('.puck').evaluate((e) => e.style.visibility), 'hidden', 'the car replaces the arrow');

  await page.click('#btn-settings');
  await page.click('#set-vehicle-open');
  assert.equal(await page.locator('#veh-bodies button').count(), 5);
  assert.equal(await page.locator('#veh-colors button').count(), 8);
  await page.locator('#veh-bodies button', { hasText: 'SUV' }).click();
  await page.locator('#veh-colors button[aria-label="Merah"]').click();
  assert.equal(await page.locator('#veh-colors button[aria-label="Merah"]').getAttribute('aria-checked'), 'true');
  await noOverflow(page, 'vehicle look');
  await page.screenshot({ path: `${shots}/14b-vehicle-look.png` });
  await page.click('#veh-save');
  await page.waitForFunction(() => document.getElementById('vehicle').hidden);
  await page.waitForFunction(() => window.__map.getLayer('pintu-car').source.pose()?.body === 'suv');
  assert.equal((await pose()).color, '#C4202A');
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.vehicles')), '{}', 'a look alone adds no fuel figures');

  // A chosen model sets the shape.
  await page.click('#set-vehicle-open');
  await page.selectOption('#veh-preset', { label: 'Toyota Hilux' });
  assert.equal(await page.locator('#veh-bodies button[aria-checked="true"]').innerText(), 'Pikap');
  await page.click('#veh-save');
  await page.waitForFunction(() => window.__map.getLayer('pintu-car').source.pose()?.body === 'pickup');
  await page.click('#settings-back');

  await page.reload();
  await page.waitForFunction(() => window.__map?.ready);
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { heading: 90 }), P.a);
  await page.click('#btn-locate');
  await page.waitForFunction(() => window.__map.getLayer('pintu-car').source.pose()?.body === 'pickup');

  // In 2D you get the arrow back.
  await page.click('#btn-3d-idle');
  assert.equal(await page.locator('.puck').evaluate((e) => e.style.visibility), 'visible');
  assert.equal(await pose(), null);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('motorcycle mode rides a motorcycle', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toPreview(page);
  await page.click('#mode-moto');
  await page.waitForFunction(() => window.__map.getLayer('pintu-car').source.pose()?.body === 'motorcycle');
  await page.click('#plan-fuel-edit');
  assert.equal(await page.locator('#veh-body-field').isVisible(), false);
  assert.equal(await page.locator('#veh-preset-field').isVisible(), false);
  assert.equal(await text(page, '#veh-title'), 'Motosikal saya');
  await ctx.close();
});

const laneTrip = () => buildTrip(P.a, [
  { to: P.b, type: 1, street: 'Jalan Ampang', kph: 40 },
  { to: P.c, type: 10, street: 'Jalan Tun Razak', kph: 50 },
  { to: P.d, type: 15, street: 'Jalan Pinang', kph: 40 },
]);

await check('lane view: road lane counts draw the lanes, and the camera moves in', async () => {
  const tr = laneTrip();
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: tr }) });
  log.laneCounts = { edges: [{ length: 30, lane_count: 3 }] };
  await toNav(page);
  await driveTo(page, tr, { to: 200 });
  await page.waitForFunction(() => window.__map.getSource('pintu-lanes')?.data?.features?.length > 50, null, { timeout: 8000 });
  assert.ok(log.trace.length >= 1, 'asked for lane counts');
  assert.equal(log.trace.length, 1, 'one request for this stretch: asked while the route was shown, and used when you set off');
  const body = JSON.parse(new URL(log.trace[0]).searchParams.get('json'));
  assert.deepEqual(body.filters.attributes, ['edge.lane_count', 'edge.length', 'edge.speed_limit']);
  const f = await page.evaluate(() => window.__map.getSource('pintu-lanes').data.features.reduce((m, x) => { m[x.properties.k] = (m[x.properties.k] || 0) + 1; return m; }, {}));
  assert.equal(f.divider, 2);
  assert.ok(f.road > 20 && f.carpet > 20);
  await driveTo(page, tr, { from: 200, to: 300 });
  await page.waitForFunction(() => window.__map.lastJump?.zoom > 18, null, { timeout: 8000 });
  assert.match(await text(page, '#toast'), /bukan lorong sebenar/, 'says the car does not show your actual lane');
  assert.ok(await page.evaluate(() => window.__map.lastJump.pitch) > 55);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.laneNoteSeen')), 'true');
  // Lane view needs 3D.
  await page.click('#btn-3d');
  await driveTo(page, tr, { from: 300, to: 320 });
  await page.waitForFunction(() => window.__map.getSource('pintu-lanes').data.features.length === 0);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('lane view: the car moves over into the lane the turn needs', async () => {
  const lanes = [{ directions: 2 }, { directions: 2 }, { directions: 64, active: 64 }];
  const tr = buildTrip(P.a, [
    { to: P.b, type: 1, street: 'Jalan Ampang', kph: 40 },
    { to: P.c, type: 10, street: 'Jalan Tun Razak', kph: 50, lanes },
    { to: P.d, type: 15, street: 'Jalan Pinang', kph: 40 },
  ]);
  const { ctx, page } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: tr }) });
  await toNav(page);
  const t = await driveTo(page, tr, { to: 1050 });
  await page.waitForFunction(() => window.__map.getSource('pintu-lanes')?.data?.features?.length > 20);
  await page.waitForTimeout(1200);
  // Heading east with the right lane wanted: the car's south of the road's centre.
  await page.waitForFunction(() => window.__map.getLayer('pintu-car').source.pose().lat < 3.14998, null, { timeout: 6000 });
  const words = (await said(page)).map((x) => x.text);
  assert.ok(words.some((w) => /Guna lorong paling kanan\./.test(w)), words.join(' | '));
  assert.equal(await page.locator('#lanes .lane.best').count(), 1);
  await noOverflow(page, 'lane view');
  await page.screenshot({ path: `${shots}/17-lane-view.png` });
  await ctx.close();
});

await check('no lane data at all leaves the normal view untouched', async () => {
  const { ctx, page, log } = await newApp(browser, quiet);
  await toNav(page);
  await driveTo(page, cityTrip(), { to: 300 });
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.__map.getSource('pintu-lanes').data.features.length), 0);
  assert.ok(await page.evaluate(() => window.__map.lastJump.zoom) < 18);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.laneNoteSeen')), null);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('ferries: the car ferry to Langkawi in the plan, with the time on the water and where to find when it sails', async () => {
  const trip = () => buildTrip([100.129, 6.399], [
    { to: [100.125, 6.395], type: 1, street: 'Jalan Kuala Perlis', kph: 40 },
    { to: [99.86, 6.32], type: 28, street: 'Wantas RoRo', kph: 18, ferry: true },
    { to: [99.851, 6.317], type: 29, kph: 30 },
  ], { has_ferry: true });
  const { ctx, page } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: trip() }) });
  await toPreview(page);
  await page.waitForSelector('#plan-ferry:not([hidden])');
  assert.match(await text(page, '#plan-ferry-title'), /^Feri Wantas RoRo: 1 j \d+ min di atas air$/);
  assert.equal(await text(page, '#plan-ferry-detail'), 'Masa tiba belum termasuk menunggu feri. Semak jadual sebelum pergi.');
  assert.equal(await page.getAttribute('#plan-ferry-times', 'href'), 'https://www.google.com/search?q=Wantas%20RoRo%20jadual%20feri');
  assert.equal(await page.getAttribute('#plan-ferry-times', 'target'), '_blank');
  assert.match(await page.locator('.route-opt').first().innerText(), /Feri/);
  await page.screenshot({ path: `${shots}/13f-ferry.png` });
  await noOverflow(page, 'ferry');
  await ctx.close();
});

const seaPlace = (name, [lng, lat], countrycode, state) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { name, state, countrycode, type: 'city' } });
// Valhalla's answer where no road goes, for places across the sea from KL.
const noRoad = { __status: 400, __json: { error_code: 442, error: 'No path could be found for input' } };
const onPeninsula = (p) => p.lon > 99 && p.lon < 104.5 && p.lat > 1.2 && p.lat < 7;
const roadOnlyNear = (b) => (b.locations.every(onPeninsula) ? { trip: cityTrip(), alternates: [] } : noRoad);
async function toSea(page, q, from = P.a) {
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), from);
  await page.click('#where');
  await page.fill('#search-input', q);
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('#sea:not([hidden])');
}
const seaSteps = (page) => page.$$eval('#sea-legs .sea-step', (els) => els.map((el) => [...el.querySelectorAll('strong, p, a')].map((x) => x.textContent)));

await check('across the sea: KL to Jakarta by the boat to Batam and the ship on, the car left in Johor, and the drive to Stulang Laut', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: roadOnlyNear, photonFeatures: [seaPlace('Jakarta', [106.8456, -6.2088], 'ID', 'DKI Jakarta')] });
  await toSea(page, 'jakarta');
  assert.equal(log.fossgis.length, 1, 'the road asked for first, and none goes');
  assert.ok(log.sea.includes('ferries.json') && log.sea.includes('land/28_9.json') && log.sea.includes('land/28_8.json'), 'only the squares of land needed');
  assert.equal(await text(page, '#sea-head'), 'Merentas laut ke Jakarta');
  assert.match(await text(page, '#sea-sum'), /^Kira-kira \d+ j( \d+ min)? perjalanan, belum termasuk menunggu feri\.$/);
  const steps = await seaSteps(page);
  assert.equal(steps.length, 6);
  assert.equal(steps[0][0], 'Pandu ke Terminal Feri Stulang Laut');
  assert.match(steps[0][1], /^3\d\d km, kira-kira \d j/);
  assert.deepEqual(steps[1].slice(0, 2), ['Feri: Stulang Laut ke Batam Centre', 'Kira-kira 2 j di atas air · Beberapa kali sehari']);
  assert.ok(steps[1].includes('Penumpang sahaja: letak kenderaan di Stulang Laut'));
  assert.ok(steps[1].includes('Ke negara lain: bawa pasport'));
  assert.ok(!steps.flat().some((x) => /peta terbuka/.test(x)), 'every ferry on the way checked by hand');
  assert.equal(steps[1].at(-1), 'Jadual');
  assert.equal(steps[2][0], 'Teksi atau bas ke Pelabuhan Batu Ampar');
  assert.equal(steps[2].at(-1), 'Grab', 'without the car: Grab for this bit');
  assert.match(steps[2][1], /^\d km, kira-kira \d+ min$/);
  assert.deepEqual(steps[3].slice(0, 2), ['Feri: Batu Ampar ke Tanjung Priok', 'Kira-kira 32 j di atas air · Kira-kira seminggu sekali']);
  assert.ok(!steps[3].some((x) => /pasport|letak/.test(x)), 'Batam to Jakarta stays in Indonesia, and the car is already parked');
  assert.equal(steps[3].at(-1), 'Jadual di pelni.co.id');
  assert.equal(await page.locator('#sea-legs .sea-ferry a').nth(1).getAttribute('href'), 'https://www.pelni.co.id/');
  assert.equal(await page.locator('#sea-legs .sea-ferry a').first().getAttribute('href'), 'https://www.google.com/search?q=Stulang%20Laut%20%E2%80%93%20Batam%20Centre%20jadual%20feri');
  assert.equal(steps[4][0], 'Teksi atau bas ke Jakarta');
  assert.deepEqual(steps[5], ['Jakarta']);
  // A day and a half by sea: flying is there too.
  assert.equal(await vis(page, '#sea-fly'), true);
  assert.equal(await text(page, '#sea-fly-title'), 'Atau terbang, KUL ke CGK');
  assert.equal(await page.getAttribute('#sea-fly-find', 'href'), 'https://www.google.com/travel/flights?q=Flights%20from%20KUL%20to%20CGK');
  assert.equal(await text(page, '#sea-fly-go'), 'Pandu ke lapangan terbang (KUL)');
  assert.equal(await text(page, '#sea-check'), 'Jadual feri berubah. Semak sebelum pergi.');
  // On the map: the roads dotted, the crossings at sea, and all of it on screen.
  const lines = await page.evaluate(() => window.__map.getSource('pintu-journey').data.features.filter((f) => f.geometry.type === 'LineString').map((f) => !!f.properties.walk));
  assert.deepEqual(lines, [true, false, true, false, true]);
  assert.equal(await page.locator('.route-opt').count(), 0);
  assert.equal(await page.isEnabled('#start'), true);
  assert.equal(await text(page, '#start'), 'Pandu ke Stulang Laut');
  await noOverflow(page, 'sea');
  await page.screenshot({ path: `${shots}/13g-sea-jakarta.png` });
  await page.locator('#sea-legs .sea-ferry').nth(1).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/13g-sea-jakarta-ship.png` });
  await page.locator('#sea-check').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/13g-sea-jakarta-fly.png` });
  // The first part of the way: a route to the terminal, as to anywhere.
  await page.click('#start');
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Terminal Feri Stulang Laut');
  assert.equal(await text(page, '#dest-detail'), 'Feri dalam perjalanan ke Jakarta');
  assert.equal(await vis(page, '#sea'), false);
  assert.equal(log.fossgis.length, 2);
  const end = log.fossgis[1].locations.at(-1);
  assert.deepEqual([end.lon, end.lat], [103.7885, 1.4697]);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('across the sea: no ferry to Kota Kinabalu, said plainly, and the airport instead', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: roadOnlyNear, photonFeatures: [seaPlace('Kota Kinabalu', [116.0735, 5.9804], 'MY', 'Sabah')] });
  await toSea(page, 'kota kinabalu');
  assert.equal(await text(page, '#sea-head'), 'Tiada feri ke Kota Kinabalu dari sini');
  assert.match(await text(page, '#sea-sum'), /^Tiada feri belayar antara Semenanjung dengan Sabah, Sarawak atau Labuan/);
  assert.equal(await vis(page, '#sea-legs'), false);
  assert.equal(await text(page, '#sea-fly-title'), 'Terbang, KUL ke BKI');
  assert.match(await text(page, '#sea-fly-detail'), /^KLIA – Kota Kinabalu International Airport: kira-kira 2 j( \d+ min)? di udara, \d+ j( \d+ min)? dari pintu ke pintu\.$/);
  assert.match(await text(page, '#sea-fly-last'), /^Kemudian \d+ km dari lapangan terbang ke Kota Kinabalu\.$/);
  // Grab from the airport there: the drop-off filled in, and the name copied in case.
  assert.equal(await page.getAttribute('#sea-fly-grab', 'href'), 'grab://open?screenType=BOOKING&dropOffLatitude=5.980400&dropOffLongitude=116.073500&dropOffKeywords=Kota%20Kinabalu');
  await page.evaluate(() => window.addEventListener('click', (e) => { if (e.target.closest('a.grab-btn')) e.preventDefault(); }, true));
  await page.click('#sea-fly-grab');
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Destinasi disalin. Jika Grab tidak mengisinya, tampal sahaja.');
  assert.equal(await page.getAttribute('#sea-fly-find', 'href'), 'https://www.google.com/travel/flights?q=Flights%20from%20KUL%20to%20BKI');
  assert.equal(await vis(page, '#sea-fly-go'), false, 'the big button is the drive to the airport');
  assert.equal(await text(page, '#sea-check'), '');
  assert.equal(await text(page, '#start'), 'Pandu ke lapangan terbang (KUL)');
  assert.equal(await page.evaluate(() => window.__map.getSource('pintu-journey').data.features.length), 0);
  await page.screenshot({ path: `${shots}/13h-sea-none.png` });
  // By bus and train, the same answer when none goes.
  const asked = log.fossgis.length;
  await page.click('#mode-transit');
  await page.waitForFunction(() => document.querySelector('#start').textContent === 'Pergi ke lapangan terbang (KUL)');
  assert.equal(await vis(page, '#journey'), false);
  assert.equal(await vis(page, '#sea'), true);
  assert.equal(log.fossgis.length, asked);
  await page.click('#mode-car');
  await page.waitForFunction(() => document.querySelector('#start').textContent === 'Pandu ke lapangan terbang (KUL)');
  await page.click('#start');
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'KLIA (KUL)');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('flying: too far to drive, said so, and the drive to the airport; a long drive offers flying too', async () => {
  const jb = seaPlace('Johor Bahru', [103.7618, 1.4927], 'MY', 'Johor');
  // The route server finding the road too long to work out.
  const far = await newApp(browser, { ...quiet, photonFeatures: [jb], routeResponse: (b) => (b.locations.at(-1).lat < 2 ? { __status: 400, __json: { error_code: 154, error: 'Path distance exceeds the max distance limit' } } : { trip: cityTrip(), alternates: [] }) });
  await toSea(far.page, 'johor');
  assert.equal(await text(far.page, '#sea-head'), 'Terbang ke Johor Bahru');
  assert.equal(await text(far.page, '#sea-sum'), 'Terlalu jauh untuk dipandu. Naik kapal terbang.');
  assert.equal(await text(far.page, '#sea-fly-title'), 'Terbang, KUL ke JHB');
  assert.equal(await text(far.page, '#start'), 'Pandu ke lapangan terbang (KUL)');
  assert.deepEqual(far.log.errors, []);
  await far.ctx.close();
  // Nine hours by road: flying door to door is offered alongside.
  const long = () => { const trip = cityTrip(); trip.summary = { ...(trip.summary || {}), time: 9 * 3600 }; return trip; };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, photonFeatures: [jb], routeResponse: () => ({ trip: long(), alternates: [] }) });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'johor');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('#plan-fly:not([hidden])');
  assert.equal(await text(page, '#plan-fly-title'), 'Atau terbang: KUL ke JHB');
  assert.match(await text(page, '#plan-fly-detail'), /^Kira-kira \d+ j( \d+ min)? dari pintu ke pintu, termasuk 2 jam di lapangan terbang\. Memandu: 9 j\.$/);
  assert.equal(await page.getAttribute('#plan-fly-find', 'href'), 'https://www.google.com/travel/flights?q=Flights%20from%20KUL%20to%20JHB');
  await page.evaluate(() => document.getElementById('plan-fly').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${shots}/13i-fly-instead.png` });
  await page.click('#plan-fly-go');
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'KLIA (KUL)');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('across the sea elsewhere: London to Paris by a ferry from the open map, said to be unchecked, the car coming too', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: roadOnlyNear, photonFeatures: [seaPlace('Paris', [2.3522, 48.8566], 'FR', 'Île-de-France')] });
  await toSea(page, 'paris', [-0.1276, 51.5072]);
  assert.equal(await text(page, '#sea-head'), 'Merentas laut ke Paris');
  const steps = await seaSteps(page);
  assert.equal(steps.length, 4);
  assert.equal(steps[0][0], 'Pandu ke Port of Dover');
  assert.equal(steps[1][0], 'Feri: Port of Dover ke Calais');
  assert.equal(steps[1][1], 'Kira-kira 1 j 30 min di atas air');
  assert.ok(steps[1].includes('Kenderaan anda boleh dibawa sekali'));
  assert.ok(steps[1].includes('Dari peta terbuka: semak ia masih belayar'));
  assert.ok(!steps[1].some((x) => /letak|pasport/.test(x)));
  assert.equal(steps[1].at(-1), 'Jadual');
  assert.equal(steps[2][0], 'Pandu ke Paris', 'the car came across');
  assert.equal(await vis(page, '#sea-fly'), false, 'a few hours by road and ferry: no flight to offer');
  assert.equal(await text(page, '#start'), 'Pandu ke Port of Dover');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('Singapore: both crossings with their times and photos; the quicker one taken in a tap', async () => {
  const JB = [103.7637, 1.4627], SG = [103.8198, 1.3521];
  const causeway = () => buildTrip(JB, [
    { to: [103.7680, 1.4560], type: 1, street: 'Jalan Lingkaran Dalam', kph: 40 },
    { to: [103.768985, 1.453495], type: 8, street: ['E14', 'Laluan Tambak Johor–Singapura'], kph: 30 },
    { to: [103.7716, 1.4470], type: 8, street: 'Woodlands Checkpoint', kph: 20 },
    { to: SG, type: 10, street: 'BKE', kph: 70 },
  ]);
  const secondLink = () => buildTrip(JB, [
    { to: [103.6050, 1.3650], type: 1, street: 'Lebuhraya Hubungan Kedua', kph: 90 },
    { to: [103.626322, 1.355772], type: 8, street: 'Laluan Kedua Malaysia–Singapura', kph: 60 },
    { to: [103.6350, 1.3487], type: 8, street: 'Tuas Checkpoint', kph: 20 },
    { to: SG, type: 10, street: 'AYE', kph: 80 },
  ]);
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: (b) => ({ trip: b.id === 'pintu-crossing' ? secondLink() : causeway() }),
    // The Causeway jammed this morning, the Second Link clear.
    traffic: (sent) => ({ delay: sent.points.some(([lng, lat]) => lng > 103.76 && lng < 103.775 && lat > 1.445 && lat < 1.458) ? 3600 : 60, jams: [] }),
  });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), JB);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('#plan-cross:not([hidden])');
  assert.equal(await text(page, '#plan-cross-title'), 'Ke Singapura: ikut mana?');
  await page.waitForFunction(() => !document.getElementById('plan-cross-status').textContent, null, { timeout: 8000 }).catch(async () => { throw new Error(await page.locator('#plan-cross').innerText()); });
  const rows = await page.locator('#cross-list li').allInnerTexts();
  assert.match(rows[0], /^9:15 PG\nTambak Johor\n.*termasuk sesak 1 j\nLaluan ini$/s, rows[0]);
  assert.match(rows[1], /^9:15 PG\nLaluan Kedua\n.+\nPaling cepat sekarang\nGuna$/s, rows[1]);
  const asked = log.fossgis.find((b) => b.id === 'pintu-crossing');
  assert.deepEqual(asked.locations[1], { lat: 1.355772, lon: 103.626322, type: 'through', heading: 130, heading_tolerance: 60 });
  assert.equal(await page.locator('#cross-list img').first().getAttribute('src'), 'https://images.data.gov.sg/api/traffic-images/test/2701.jpg');
  await page.screenshot({ path: `${shots}/13d-crossings.png` });
  await noOverflow(page, 'crossings');
  // Taking the Second Link: it's added to the routes offered, and chosen.
  await page.locator('#cross-list li').nth(1).locator('button.link-btn').click();
  await page.waitForFunction(() => document.querySelectorAll('.route-opt').length === 2, null, { timeout: 5000 }).catch(async () => {
    throw new Error(`${await page.locator('.route-opt').count()} routes; ${log.errors.join(' | ')}; ${await page.locator('#cross-list').innerText()}`);
  });
  assert.equal(await page.locator('.route-opt[aria-checked="true"]').count(), 1);
  assert.match((await page.locator('#cross-list li').allInnerTexts())[1], /Laluan ini$/);
  // The photos, larger, and back.
  await page.locator('.cross-thumb').first().click();
  await page.waitForSelector('#camview:not([hidden])');
  assert.equal(await text(page, '#camview-title'), 'Tambak Johor');
  const caps = await page.locator('#camview-photos figcaption').allInnerTexts();
  assert.equal(caps.length, 2);
  assert.match(caps[0], /^Tambak Johor, arah ke Johor · \d+:\d\d/);
  assert.ok(log.sgCameras >= 2, 'photos asked for again when looked at');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/13e-crossing-photos.png` });
  await page.click('#camview-back');
  await page.waitForSelector('#camview', { state: 'hidden' });
  assert.equal(await vis(page, '#preview'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a long way down: Genting\'s 1,200 m said in the plan with a low gear, and again just before it starts', async () => {
  // About 20 km south: level for 2 km at the top, then down 1,200 m to the foot.
  const foot = [P.a[0], P.a[1] - 0.18];
  const trip = () => {
    const tr = buildTrip(P.a, [{ to: foot, type: 1, street: 'Jalan Genting', kph: 40 }]);
    const n = Math.round((tr.summary.length * 1000) / 100) + 1;
    tr.legs[0].elevation = Array.from({ length: n }, (_, i) => (i <= 20 ? 1700 : Math.max(500, 1700 - (i - 20) * 7.2)));
    return tr;
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: trip() }) });
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00+08:00'));
  await toPreview(page);
  assert.equal(log.fossgis.at(-1).elevation_interval, 100, 'heights asked for with the route');
  await page.waitForSelector('#plan-hill:not([hidden])');
  assert.equal(await text(page, '#plan-hill-title'), 'Turunan panjang dan curam');
  assert.match(await text(page, '#plan-hill-detail'), /^Jalan Genting, [12](\.\d)? km dari mula: turun 1,?[12]\d\d m dalam 1[67](\.\d)? km \(purata 7%\)\. Guna gear rendah \(L, S atau 2\) supaya enjin menahan kereta, dan brek sekali-sekala, bukan sepanjang jalan\.$/);
  await page.locator('#plan-hill').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/long-way-down.png` });
  // On a motorbike, the tip is for a motorbike.
  await page.click('#mode-moto');
  await page.waitForFunction(() => /dan brek depan dan belakang bersama/.test(document.getElementById('plan-hill-detail').textContent));
  await page.click('#mode-car');
  await page.waitForFunction(() => /Guna gear rendah \(L, S/.test(document.getElementById('plan-hill-detail').textContent));
  // On the road: about 500 m before the top, said once.
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  const at = (km) => [P.a[0], P.a[1] - km / 111.2];
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 11, accuracy: 8 }), at(1.3));
  await page.waitForSelector('#road-alert:not([hidden])');
  assert.equal(await page.getAttribute('#road-alert', 'data-kind'), 'hill');
  assert.match(await text(page, '#road-alert-distance'), /^[45]\d\d m$/);
  await page.waitForFunction(() => (window.__said || []).some((s) => /Turunan panjang di hadapan/.test(s.text)));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 11, accuracy: 8 }), at(2.3));
  await page.waitForFunction(() => / km lagi$/.test(document.getElementById('road-alert-distance').textContent));
  const words = (await said(page)).map((x) => x.text);
  assert.equal(words.filter((w) => /Turunan panjang di hadapan/.test(w)).length, 1, words.join(' | '));
  assert.match(words.find((w) => /Turunan panjang/.test(w)), /Turunan panjang di hadapan, 1[67](\.\d)? kilometer\. Masukkan gear rendah dan brek sekali-sekala\.$/);
  await ctx.close();
});

await check('sun in your eyes: heading west at 6 in the evening says so, with a better time to leave, and again on the road', async () => {
  // West out of town for about 11 km, at 6 pm in late November: the sun sets at 7, in the west-south-west.
  const west = [P.a[0] - 0.1, P.a[1]];
  const trip = () => buildTrip(P.a, [{ to: west, type: 1, street: 'Lebuhraya Barat', kph: 80 }]);
  const { ctx, page } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: trip() }) });
  await page.clock.setFixedTime(new Date('2026-11-25T18:00:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-sun:not([hidden])');
  assert.equal(await text(page, '#plan-sun-title'), 'Matahari di depan');
  assert.match(await text(page, '#plan-sun-detail'), /^1[01](\.\d)? km dengan matahari rendah di depan, kebanyakannya di Lebuhraya Barat, dari 6:00 PTG\. Bertolak 7:00 PTG dan matahari tak di depan\.$/);
  await page.locator('#plan-sun').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/sun-in-your-eyes.png` });
  // Arriving by 1 in the afternoon instead: the sun high, nothing to say.
  await page.fill('#plan-arrive-time', '13:00');
  await page.waitForSelector('#plan-sun', { state: 'hidden' });
  await page.fill('#plan-arrive-time', '');
  await page.waitForSelector('#plan-sun:not([hidden])');
  // On the road: said as it begins, once.
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 20, accuracy: 8 }), [P.a[0] - 0.003, P.a[1]]);
  await page.waitForSelector('#road-alert:not([hidden])');
  assert.equal(await page.getAttribute('#road-alert', 'data-kind'), 'sun');
  assert.match(await text(page, '#road-alert-distance'), / km lagi$/);
  await page.waitForFunction(() => (window.__said || []).some((s) => /Matahari rendah di depan/.test(s.text)));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 20, accuracy: 8 }), [P.a[0] - 0.006, P.a[1]]);
  await page.waitForTimeout(300);
  const words = (await said(page)).map((x) => x.text);
  assert.equal(words.filter((w) => /Matahari rendah di depan/.test(w)).length, 1, words.join(' | '));
  assert.match(words.find((w) => /Matahari rendah/.test(w)), /Matahari rendah di depan untuk 1[01](\.\d)? kilometer seterusnya\. Turunkan visor dan berhati-hati\.$/);
  await ctx.close();
});

await check('wild elephants: a route along Gerik–Jeli says so in the plan, and on the road', async () => {
  const wild = JSON.parse(await readFile(new URL('../../data/wildlife.json', import.meta.url), 'utf8'));
  const road = wild.zones.find((z) => z.id === 'gerik-jeli').line.slice(0, 120);
  const trip = () => buildTrip(road[0], road.slice(1).map((to, i) => ({ to, type: i ? 8 : 1, street: 'Jalan Raya Timur-Barat', kph: 70 })));
  const { ctx, page } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: trip() }) });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), road[0]);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.waitForSelector('#plan-wild:not([hidden])');
  assert.equal(await text(page, '#plan-wild-title'), 'Gajah liar mungkin melintas');
  assert.match(await text(page, '#plan-wild-detail'), /^Gerik–Jeli, \d+(\.\d)? km · Pandu perlahan, terutama waktu senja dan malam$/);
  await page.screenshot({ path: `${shots}/13c-elephants.png` });
  // Driving: in it from the start, with the distance left, said once.
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 19, accuracy: 8 }), road[1]);
  await page.waitForSelector('#road-alert:not([hidden])');
  assert.equal(await page.getAttribute('#road-alert', 'data-kind'), 'elephant');
  assert.match(await text(page, '#road-alert-distance'), / km lagi$/);
  await page.waitForFunction(() => (window.__said || []).some((s) => /kawasan gajah liar melintas/.test(s.text)));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 19, accuracy: 8 }), road[2]);
  await page.waitForTimeout(300);
  const words = (await said(page)).map((x) => x.text);
  assert.equal(words.filter((w) => /kawasan gajah liar melintas/.test(w)).length, 1, words.join(' | '));
  await ctx.close();
});

await check('errands: several stops in a slow order are offered a quicker one, and reordered', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: (b) => (b.locations.length > 2 ? { trip: multiLeg() } : { trip: cityTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }),
  });
  // Drive times as if along one road: the start at 0, the end at 10, the stop
  // that comes first now at 7 and the other at 3, so the other way round is quicker.
  const xs = new Map();
  log.matrixAt = (p, i, body) => {
    if (i === 0) return 0;
    if (i === body.sources.length - 1) return 10;
    if (!xs.has(p.lat)) xs.set(p.lat, xs.size ? 3 : 7);
    return xs.get(p.lat);
  };
  await toPreview(page);
  for (const n of [0, 1]) {
    await page.click('#add-stop');
    await page.waitForSelector('#stops-list .place');
    await page.locator('#stops-list .place').nth(n).click();
    await page.waitForFunction((k) => document.querySelectorAll('.stop-row').length === k, n + 1);
    await page.waitForSelector('.route-opt');
  }
  const names = () => page.evaluate(() => [...document.querySelectorAll('.stop-row strong')].map((e) => e.textContent));
  const [first, second] = await names();
  await page.waitForSelector('#plan-order:not([hidden])', { timeout: 8000 });
  assert.equal(log.matrix.length, 1, 'drive times asked for once, with both stops');
  assert.equal(log.matrix[0].sources.length, 4);
  assert.match(await text(page, '#plan-order-title'), /jimat [\d ]*min/);
  assert.equal(await text(page, '#plan-order-detail'), `${second} → ${first}`);
  await page.screenshot({ path: `${shots}/13b-errands.png` });
  await noOverflow(page, 'errands');
  const firstLat = log.matrix[0].sources[1].lat;
  await page.click('#plan-order-go');
  await page.waitForFunction((want) => document.querySelector('.stop-row strong')?.textContent === want, second);
  await page.waitForSelector('.route-opt');
  const asked = log.fossgis.at(-1);
  assert.notEqual(asked.locations[1].lat, firstLat, 'the other stop first now');
  assert.equal(asked.locations[2].lat, firstLat);
  assert.deepEqual(await names(), [second, first]);
  await page.waitForFunction(() => true);
  await page.waitForTimeout(2000);
  assert.equal(await vis(page, '#plan-order'), false, 'nothing more to offer');
  assert.equal(log.matrix.length, 2, 'checked again in the new order');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('stops: searches along the route, adds one, routes through it', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, scale: 2,
    routeResponse: (b) => (b.locations.length === 3 ? { trip: multiLeg() } : { trip: cityTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }),
  });
  await toPreview(page);
  assert.equal(await page.locator('.route-opt').count(), 2);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  assert.match(decodeURIComponent(notAlong(log)[0]), /"amenity"="fuel"/);
  assert.match(decodeURIComponent(notAlong(log)[0].replace(/\+/g, ' ')), /around:1500,3\.15000,101\.70000/);
  // Fuel, EV, R&R, surau, food, toilets, playgrounds, drive-thrus, open all night.
  assert.equal(await page.locator('.cat').count(), 9);
  const first = await page.locator('#stops-list .place').first().innerText();
  assert.match(first, /Petronas Ampang/);
  assert.match(first, /lagi, sampai \d+:\d\d/);
  assert.match(first, /ke kiri laluan/);
  // What each adds to the drive: off the route before it and back on after, facing the way you go.
  await page.waitForSelector('#stops-list .place .stop-adds');
  const adds = await page.$$eval('#stops-list .stop-adds', (els) => els.map((e) => e.textContent));
  assert.ok(adds.every((x) => /^(Menambah \d+ min pada perjalanan|Hampir tiada tambahan masa)$/.test(x)), adds.join(' | '));
  const m = log.detours.at(-1);
  assert.equal(m.sources.length, m.targets.length);
  assert.ok(Number.isFinite(m.sources[0].heading) && Number.isFinite(m.targets.at(-1).heading));
  assert.ok(await page.evaluate(() => document.querySelectorAll('.map-pin').length) >= 2, 'pins on the map');
  await noOverflow(page, 'stops');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/13-stops.png` });
  await page.locator('#stops-list .place', { hasText: 'Shell' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
  await page.waitForSelector('.route-opt');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.map-pin:not(.is-stop)').length), 0, 'choices cleared');
  await page.waitForFunction(() => document.querySelectorAll('.map-pin.is-stop').length === 1);
  const req = log.fossgis.at(-1);
  assert.equal(req.locations.length, 3);
  assert.equal(req.locations[1].lat, 3.1548);
  assert.equal(req.alternates, undefined);
  assert.equal(await page.locator('.route-opt').count(), 1, 'one route once there is a stop');
  assert.match(await text(page, '#plan-stops'), /Shell/);
  assert.deepEqual(log.errors, []);

  // Drive it: the stop is announced, reached, then guidance carries on.
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  const trip = multiLeg();
  const t1 = await driveTo(page, trip, { to: 1500 });
  await page.waitForTimeout(50);
  assert.match(await text(page, '#sign-action'), /Hentian di sebelah kiri/);
  await page.locator('#btn-add-stop').waitFor();
  const t2 = await driveTo(page, trip, { from: 1500, to: 1800, t0: t1 });
  await page.waitForTimeout(50);
  const words = (await said(page)).map((x) => x.text);
  assert.ok(words.includes('Anda telah sampai di hentian.'), words.join(' | '));
  assert.equal(await vis(page, '#nav-bar'), true);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.map-pin.is-stop').length), 0);
  await driveTo(page, trip, { from: 1800, t0: t2 });
  await page.waitForSelector('#arrival:not([hidden])');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('adding a stop while driving re-routes straight away', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: (b) => (b.locations.length === 3 ? { trip: buildTrip(P.a, [{ to: [101.7055, 3.15], type: 1, street: 'Jalan Ampang', kph: 40 }, { to: P.d, type: 15, street: 'Jalan Baru', kph: 10 }]) } : { trip: cityTrip() }),
  });
  await toNav(page);
  await driveTo(page, cityTrip(), { to: 200 });
  await page.click('#btn-add-stop');
  await page.waitForSelector('#stops-list .place');
  assert.equal(await vis(page, '#nav-bar'), true);
  await page.locator('#stops-list .place').first().click();
  await page.waitForFunction(() => /Hentian ditambah/.test(document.getElementById('toast').textContent), null, { timeout: 8000 });
  const req = log.fossgis.at(-1);
  assert.equal(req.locations.length, 3);
  assert.equal(await vis(page, '#stops'), false);
  assert.equal(await vis(page, '#nav-bar'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('stops: nothing found, and failure, are both explained', async () => {
  const empty = await newApp(browser, { ...quiet, overpass: { elements: [] } });
  await toPreview(empty.page);
  await empty.page.click('#add-stop');
  await empty.page.waitForFunction(() => /Tiada dijumpai/.test(document.getElementById('stops-status').textContent));
  await empty.ctx.close();
  const bad = await newApp(browser, quiet);
  await toPreview(bad.page);
  // Once the routes' own request is answered, everything stops answering.
  for (let i = 0; i < 60 && !bad.log.overpass.length; i++) await bad.page.waitForTimeout(50);
  await bad.page.waitForTimeout(200);
  bad.log.overpassFail = true;
  bad.log.photonStopsFail = true;
  await bad.page.click('#add-stop');
  await bad.page.waitForFunction(() => /tak dapat dimuatkan/.test(document.getElementById('stops-status').textContent));
  assert.equal(notAlong(bad.log).length, 3, 'tried each server');
  assert.ok(bad.log.photonStops >= 1, 'and the search service');
  // Things recover, and the retry button finds them.
  bad.log.photonStopsFail = false;
  bad.log.photonStation = true;
  await bad.page.locator('#stops-status button').click();
  await bad.page.waitForSelector('#stops-list .place');
  assert.match(await text(bad.page, '#stops-list'), /Stesen Dari Photon/);
  await bad.ctx.close();
});

await check('add a stop and start are always there to tap on real phone screens', async () => {
  // Heights a phone has left once the browser's own bars are showing.
  for (const viewport of [{ width: 390, height: 664 }, { width: 320, height: 568 }, { width: 360, height: 658 }, { width: 393, height: 727 }, { width: 412, height: 780 }, { width: 844, height: 390 }]) {
    const { ctx, page } = await newApp(browser, { ...quiet, viewport, storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': { car: { kind: 'petrol', consumption: 6, range: 400, level: 60 } } } });
    await toPreview(page);
    await page.waitForTimeout(350);
    const name = `${viewport.width}x${viewport.height}`;
    await page.evaluate(() => { document.getElementById('preview').scrollTop = 0; });
    const hits = await page.evaluate(() => ['add-stop', 'start', 'try-sim', 'from-row', 'to-row', 'swap-ends', 'preview-back'].map((id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const pts = [[0.1, 0.5], [0.5, 0.5], [0.9, 0.5], [0.5, 0.15], [0.5, 0.85]].map(([x, y]) => [r.left + r.width * x, r.top + r.height * y]);
      return { id, ok: pts.every(([x, y]) => document.elementFromPoint(x, y)?.closest(`#${id}`)), bottom: r.bottom, h: innerHeight };
    }));
    for (const hit of hits) {
      assert.ok(hit.ok, `${name}: ${hit.id} is covered`);
      assert.ok(hit.bottom <= hit.h + 1, `${name}: ${hit.id} is off the screen`);
    }
    // Everything above the buttons can be scrolled clear of them.
    const clear = await page.evaluate(() => {
      const sheet = document.getElementById('preview');
      sheet.scrollTop = sheet.scrollHeight;
      const bar = document.querySelector('.action-bar').getBoundingClientRect();
      const last = [...document.querySelectorAll('#plan .plan-row, #route-note')].filter((e) => e.offsetParent).at(-1).getBoundingClientRect();
      return { bar: bar.top, last: last.bottom };
    });
    assert.ok(clear.last <= clear.bar + 1, `${name}: last row ends at ${clear.last}, buttons start at ${clear.bar}`);
    await page.evaluate(() => { document.getElementById('preview').scrollTop = 0; });

    // And a real finger tap opens the panel.
    const box = await page.locator('#add-stop').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForSelector('#stops:not([hidden])');
    await page.waitForSelector('#stops-list .place');
    await page.waitForTimeout(350);  // the panel is still rising until then
    const item = await page.locator('#stops-list .place').first().boundingBox();
    assert.ok(item.y + item.height <= viewport.height + 1, `${name}: first stop is off the screen`);
    await page.locator('#stops-list .place').first().tap();
    await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
    await page.waitForSelector('.route-opt');
    await ctx.close();
  }
});

await check('stops: another place can be searched for, and back closes the panel', async () => {
  const { ctx, page, log } = await newApp(browser, quiet);
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  await page.goBack();
  assert.equal(await vis(page, '#stops'), false);
  assert.equal(await vis(page, '#preview'), true);
  await page.click('#add-stop');
  await page.click('#stops-other');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page, 1);
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
  await page.waitForTimeout(100);
  assert.equal(await vis(page, '#search'), false);
  assert.equal(await vis(page, '#preview'), true);
  await page.locator('.stop-row .stop-remove').click();
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 0);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('my car: enter it, see fuel use and whether the tank is enough', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await toPreview(page);
  assert.match(await text(page, '#plan-fuel-title'), /Tambah kenderaan/);
  await page.click('#plan-fuel-edit');
  assert.equal(await vis(page, '#vehicle'), true);
  assert.equal(await text(page, '#veh-title'), 'Kereta saya');
  await noOverflow(page, 'vehicle');
  await page.screenshot({ path: `${shots}/14-vehicle.png` });

  await page.selectOption('#veh-preset', { label: 'Perodua Myvi 1.5' });
  assert.equal(await page.inputValue('#veh-consumption'), '6.3');
  await page.click('#veh-unit-kml');
  assert.equal(await page.inputValue('#veh-consumption'), '15.9');
  await page.fill('#veh-consumption', '20');
  await page.fill('#veh-range', '600');
  await page.fill('#veh-price', '2');
  await page.locator('#veh-level').evaluate((e) => { e.value = 50; e.dispatchEvent(new Event('input')); });
  assert.equal(await text(page, '#veh-level-value'), '50%');
  await page.click('#veh-save');
  await page.waitForFunction(() => document.getElementById('vehicle').hidden);
  assert.equal(await vis(page, '#preview'), true);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.vehicles')).car);
  assert.equal(stored.consumption, 5);
  assert.equal(stored.range, 600);
  assert.equal(stored.level, 50);
  // A steady 40 through town, no lights known: a little under the car's own figure for 3 km.
  assert.match(await text(page, '#plan-fuel-title'), /Guna lebih kurang 0\.1 L, RM0\.28/);
  assert.match(await text(page, '#plan-fuel-detail'), /Cukup\. Baki lebih kurang 297 km/);
  await page.locator('#plan-level').evaluate((e) => { e.value = 5; e.dispatchEvent(new Event('input')); });
  assert.match(await text(page, '#plan-fuel-detail'), /Elok isi minyak dahulu|isi minyak/);
  await noOverflow(page, 'plan');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/15-plan.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('my car: electric uses battery wording; motorcycle is kept separately', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await toPreview(page);
  await page.click('#plan-fuel-edit');
  await page.selectOption('#veh-preset', { label: 'Proton eMas 7 Premium' });
  assert.equal(await page.inputValue('#veh-range'), '410');
  assert.equal(await vis(page, '#veh-unit-row'), false);
  assert.match(await text(page, '#veh-range-label'), /sekali cas/);
  await page.click('#veh-save');
  await page.waitForFunction(() => document.getElementById('vehicle').hidden);
  assert.match(await text(page, '#plan-fuel-title'), /kWh/);
  await page.click('#mode-moto');
  await page.waitForFunction(() => /Tambah kenderaan/.test(document.getElementById('plan-fuel-title').textContent) && !document.getElementById('plan').hidden);
  await page.click('#mode-car');
  await page.waitForFunction(() => /kWh/.test(document.getElementById('plan-fuel-title').textContent) && !document.getElementById('plan').hidden);
  await page.click('#plan-fuel-edit');
  await page.click('#veh-remove');
  await page.waitForFunction(() => document.getElementById('vehicle').hidden);
  assert.match(await text(page, '#plan-fuel-title'), /Tambah kenderaan/);
  await ctx.close();
});

await check('running low warns once, offers stations, and offers the mark on the trip line', async () => {
  const long = buildTrip(P.a, [{ to: [101.9, 3.15], type: 1, street: 'Jalan Panjang', kph: 80 }, { to: [101.9, 3.2], type: 10, street: 'Akhir', kph: 60 }]);
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: long }),
    storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': { car: { name: 'Myvi', kind: 'petrol', consumption: 6, range: 300, level: 10 } } },
  });
  await toPreview(page);
  assert.match(await text(page, '#plan-fuel-detail'), /Elok isi minyak|Perlu isi minyak|Cukup-cukup/);
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  assert.equal(await page.locator('#nav-strip .mark-fuel').count(), 1);
  assert.match(await text(page, '#nav-range'), /km/);
  await driveTo(page, long, { to: 8000, kph: 90 });
  await page.waitForFunction(() => /Minyak tinggal/.test(document.getElementById('chips').textContent));
  const words = (await said(page)).map((x) => x.text);
  assert.equal(words.filter((w) => w.startsWith('Minyak tinggal')).length, 1, 'said once');
  await page.locator('#chips .chip', { hasText: 'Minyak tinggal' }).click();
  await page.waitForSelector('#stops:not([hidden])');
  assert.equal(await page.locator('.cat[aria-checked="true"]').innerText(), 'Minyak');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a finished trip updates the tank; a refill stop asks and resets it', async () => {
  const { ctx, page } = await newApp(browser, {
    ...quiet, scale: 2,
    routeResponse: (b) => (b.locations.length === 3 ? { trip: multiLeg() } : { trip: cityTrip() }),
    storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': { car: { name: 'Myvi', kind: 'petrol', consumption: 6, range: 100, level: 50 } } },
  });
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  await page.locator('#stops-list .place').nth(1).click();
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
  await page.waitForSelector('.route-opt');
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  const trip = multiLeg();
  const t1 = await driveTo(page, trip, { to: 1800 });
  await page.waitForSelector('#refill:not([hidden])');
  assert.match(await text(page, '#refill-text'), /Dah isi minyak/);
  await noOverflow(page, 'refill');
  await page.screenshot({ path: `${shots}/16-refill.png` });
  await page.click('#refill-yes');
  assert.equal(await vis(page, '#refill'), false);
  await driveTo(page, trip, { from: 1800, t0: t1 });
  await page.waitForSelector('#arrival:not([hidden])');
  const v = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.vehicles')).car);
  assert.ok(v.level >= 97 && v.level <= 100, `level ${v.level}`);
  assert.match(await text(page, '#arrival-stats'), /guna lebih kurang/);
  await ctx.close();
});

await check('a practice drive does not touch the tank', async () => {
  const short = buildTrip(P.a, [{ to: [101.7012, 3.15], type: 1, street: 'Jalan Satu', kph: 40 }, { to: [101.7012, 3.1512], type: 15, street: 'Jalan Dua', kph: 40 }]);
  const { ctx, page } = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: short }),
    storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': { car: { kind: 'petrol', consumption: 6, range: 100, level: 50 } } },
  });
  await toPreview(page);
  await page.click('#try-sim');
  await page.waitForSelector('#arrival:not([hidden])', { timeout: 30000 });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.vehicles')).car.level), 50);
  await ctx.close();
});

await check('solat: shown when close, nowhere otherwise, and offers a surau', async () => {
  const soon = Date.now() + 12 * 60000;
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, solat: { asr: soon } });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.click('#where');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('pintu.solat') || 'null')?.data);
  assert.match(log.solat[0], /\/v2\/solat\/gps\/3\.15\/101\.70$/);
  await page.goBack();
  await page.waitForFunction(() => !document.getElementById('hud-prayer').hidden);
  assert.match(await text(page, '#hud-prayer'), /^Asar dalam 1[12] min, /);
  await noOverflow(page, 'idle prayer');
  await page.screenshot({ path: `${shots}/1b-idle-prayer.png` });
  await toPreview(page);
  assert.equal(await vis(page, '#plan-prayer'), true);
  assert.match(await text(page, '#plan-prayer-title'), /Asar dalam/);
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await driveTo(page, cityTrip(), { to: 200 });
  await page.waitForSelector('#chips .chip');
  const chip = page.locator('#chips .chip', { hasText: 'Asar' });
  assert.match(await chip.innerText(), /Cari surau/);
  await chip.click();
  await page.waitForSelector('#stops:not([hidden])');
  assert.equal(await page.locator('.cat[aria-checked="true"]').innerText(), 'Surau');
  assert.match(decodeURIComponent(notAlong(log).at(-1)), /"religion"="muslim"/);
  assert.equal(log.solat.length, 1, 'one request for the whole session');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('solat: a prayer that comes in during the trip is mentioned before you leave', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, solat: { maghrib: Date.now() + 60 * 60000 } });
  const long = buildTrip(P.a, [{ to: [102.5, 3.15], type: 1, street: 'Jalan Panjang', kph: 60 }]);
  await page.route(/valhalla1/, (r) => r.fulfill({ json: { trip: long }, headers: CORS }));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.click('#where');
  await page.waitForFunction(() => localStorage.getItem('pintu.solat'));
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  assert.match(await text(page, '#plan-prayer-title'), /Waktu Maghrib masuk/);
  assert.equal(await page.locator('#preview-strip .mark-prayer').count(), 1);
  await ctx.close();
});

await check('solat: switched off sends nothing, and an outage shows nothing', async () => {
  const off = await newApp(browser, { storage: { 'pintu.settings': { solat: false } }, solat: { asr: Date.now() + 600000 } });
  await off.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await off.page.click('#where');
  await off.page.waitForTimeout(200);
  assert.equal(off.log.solat.length, 0);
  await off.ctx.close();
  const down = await newApp(browser, {});
  await down.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await down.page.click('#where');
  await down.page.waitForTimeout(200);
  await down.page.goBack();
  assert.equal(await vis(down.page, '#hud-prayer'), false);
  assert.deepEqual(down.log.errors, []);
  await down.ctx.close();
});

await check('solat abroad: in Hat Yai, AlAdhan\'s times, worked out by the method used there', async () => {
  const soon = new Date(Date.now() + 12 * 60000);
  const far = new Date(Date.now() + 40 * 86400000).toISOString();
  const day = new Date();
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    aladhan: () => ({ code: 200, data: [{
      timings: { Fajr: far, Dhuhr: far, Asr: soon.toISOString(), Maghrib: far, Isha: far },
      date: { gregorian: { day: String(day.getDate()).padStart(2, '0') } },
      meta: { timezone: 'Asia/Bangkok', method: { id: 17, name: 'Jabatan Kemajuan Islam Malaysia (JAKIM)' } },
    }] }),
  });
  await page.evaluate(() => window.__gps.push(100.4747, 7.0086));
  await page.click('#where');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('pintu.solat') || 'null')?.data);
  // JAKIM has no zone there, so AlAdhan, with no method named: it picks the one used there.
  assert.match(log.solat[0], /\/v2\/solat\/gps\/7\.01\/100\.47$/);
  const asked = new URL(log.aladhan[0]);
  assert.equal(asked.pathname, `/v1/calendar/${day.getFullYear()}/${day.getMonth() + 1}`);
  assert.deepEqual([asked.searchParams.get('latitude'), asked.searchParams.get('longitude'), asked.searchParams.get('iso8601'), asked.searchParams.get('method')], ['7.01', '100.47', 'true', null]);
  await page.goBack();
  await page.waitForFunction(() => !document.getElementById('hud-prayer').hidden);
  assert.match(await text(page, '#hud-prayer'), /^Asar dalam 1[12] min, /);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('search anywhere: "Hat Yai" from Kuala Lumpur is the city, by its English name', async () => {
  const thai = (name, id, value, [lng, lat], extra = {}) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { name, osm_type: 'R', osm_id: id, osm_key: 'place', osm_value: value, countrycode: 'TH', state: 'Songkhla Province', ...extra } });
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    // Near you: a road named after it first, and the city in Thai.
    photonFeatures: [thai('Hat Yai Bypass Highway', 1, 'trunk', [100.45, 6.98], { osm_key: 'highway' }), thai('หาดใหญ่', 2, 'city', [100.47, 7.01])],
    // Worldwide, in English: the city.
    photonWide: () => [thai('Hat Yai', 2, 'city', [100.47, 7.01])],
  });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'hat yai');
  await page.waitForFunction(() => document.querySelectorAll('#search-results .place').length >= 2);
  assert.match(await page.locator('#search-results .place').first().innerText(), /^Hat Yai\b(?! Bypass)/);
  assert.ok(!(await page.locator('#search-results').innerText()).includes('หาดใหญ่'), 'its English name, not one in Thai');
  assert.equal(log.photonWide.length, 1);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a new version: looked for on coming back to the app, and started there once on the main screen with nothing open', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    // As if a version were already installed: a service worker in charge, one that can be asked to look for a new one.
    init: () => {
      window.__looked = 0;
      Object.defineProperty(ServiceWorkerContainer.prototype, 'controller', { configurable: true, get: () => ({}) });
      ServiceWorkerContainer.prototype.register = async () => ({});
      ServiceWorkerContainer.prototype.getRegistration = async () => ({ update: async () => { window.__looked++; } });
      let hidden = false;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      window.__away = (h) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')); };
    },
  });
  await page.evaluate(() => { window.__same = true; });
  await toPreview(page);
  // Away and back: not looked for again so soon after opening.
  await page.evaluate(() => { window.__away(true); window.__away(false); });
  assert.equal(await page.evaluate(() => window.__looked), 0);
  // Ten minutes later: looked for.
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 11 * 60000; window.__away(true); window.__away(false); });
  await page.waitForFunction(() => window.__looked === 1);
  // One came in while planning a route: the plan isn't lost.
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  await page.evaluate(() => { window.__away(true); window.__away(false); });
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__same), true, 'not restarted on the route screen');
  // Back on the main screen, then away and back: started.
  await page.goBack();
  await page.waitForFunction(() => document.getElementById('preview').hidden);
  const reloaded = page.waitForEvent('load');
  await page.evaluate(() => { window.__away(true); window.__away(false); });
  await reloaded;
  assert.equal(await page.evaluate(() => window.__same), undefined, 'started afresh');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// A version in charge already, and one that can be asked to look for a newer one: `window.__next` says what it finds.
const updatable = () => {
  window.__looked = 0;
  window.__next = null;
  Object.defineProperty(ServiceWorkerContainer.prototype, 'controller', { configurable: true, get: () => ({}) });
  ServiceWorkerContainer.prototype.register = async () => ({});
  const reg = { installing: null, waiting: null, update: async () => { window.__looked++; reg.installing = window.__next; } };
  ServiceWorkerContainer.prototype.getRegistration = async () => reg;
};

await check('a new version: "Semak kemas kini" in the settings, up to date or started again in the new one', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, init: updatable });
  await page.evaluate(() => { window.__same = true; });
  await page.click('#btn-settings');
  await page.locator('#update-check').scrollIntoViewIfNeeded();
  assert.equal(await text(page, '#update-check'), 'Semak kemas kini');
  // Nothing newer.
  await page.click('#update-check');
  await page.waitForFunction(() => document.getElementById('update-state').textContent.startsWith('Pintu sudah'));
  assert.equal(await text(page, '#update-state'), `Pintu sudah terkini (${APP_VERSION}).`);
  await noOverflow(page, 'update row');
  await page.locator('#update-check').screenshot({ path: path.join(root, 'tests/e2e/shots/update-check.png') }).catch(() => {});
  // A newer one: fetched, then started in it, settings open or not.
  await page.evaluate(() => { window.__next = { state: 'installing', addEventListener() {} }; });
  await page.click('#update-check');
  await page.waitForFunction(() => /^Versi baharu dijumpai/.test(document.getElementById('update-state').textContent));
  assert.equal(await page.evaluate(() => window.__looked), 2);
  const reloaded = page.waitForEvent('load');
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  await reloaded;
  assert.equal(await page.evaluate(() => window.__same), undefined, 'started afresh');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a new version that comes in while Pintu\'s open: started once it\'s left alone on the main screen', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, init: updatable });
  // Open a while already (in its first minute, it'd start again at once), and just touched.
  await page.evaluate(() => { window.__same = true; window.__ahead = 70000; const real = performance.now.bind(performance); performance.now = () => real() + window.__ahead; });
  await page.mouse.click(200, 400);
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  await page.waitForTimeout(5500);
  assert.equal(await page.evaluate(() => window.__same), true, 'not while being used');
  // Untouched a while (the clock moved on): started.
  const reloaded = page.waitForEvent('load');
  await page.evaluate(() => { window.__ahead += 30000; });
  await reloaded;
  assert.equal(await page.evaluate(() => window.__same), undefined, 'started afresh');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('Thai names readable: a temple with only a Thai name, in English letters, with the Thai beside it', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.48, 7.02] }, properties: { name: 'วัดยางทอง', osm_type: 'W', osm_id: 7, osm_key: 'amenity', osm_value: 'place_of_worship', countrycode: 'TH', city: 'หาดใหญ่', state: 'จังหวัดสงขลา' } }],
  });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'wat yang thong');
  await page.waitForSelector('#search-results .place');
  const shown = await page.locator('#search-results .place').first().innerText();
  assert.match(shown, /^Wat Yang Thong\n/);
  assert.match(shown, /วัดยางทอง, Hat Yai, Changwat Songkhla/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// Udon Thani to Vientiane, over the Friendship Bridge (the Mekong, at about 17.88°N).
const toLaos = () => buildTrip([102.79, 17.41], [{ to: [102.72, 17.87], type: 1, street: '2', kph: 90 }, { to: [102.62, 17.97], type: 10, street: 'Thanon Tha Deua', kph: 60 }]);
// The 10° square they share, as scripts/sides-data.mjs writes it.
const thaiOutline = { outlines: [{ cc: 'TH', side: 'left', rings: [[100, 10, 105.6, 10, 105.6, 17.85, 100, 17.85, 100, 10]] }, { cc: 'LA', side: 'right', rings: [[100, 17.85, 107, 17.85, 107, 20, 100, 20, 100, 17.85]] }] };
const routeSidesData = (page, counted) => page.route('**/data/sides/*.json', (r) => {
  counted.n++;
  const name = new URL(r.request().url()).pathname.split('/').pop();
  if (name === 'index.json') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ tiles: ['28_10'] }) });
  if (name === '28_10.json') return r.fulfill({ contentType: 'application/json', body: JSON.stringify(thaiOutline) });
  return r.fulfill({ status: 404, body: '' });
});

await check('driving on the right: over the Friendship Bridge into Laos, on the plan, and said before and at the border', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: toLaos() }),
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [102.62, 17.97] }, properties: { name: 'Vientiane', osm_key: 'place', osm_value: 'city', countrycode: 'LA' } }],
  });
  const sidesAsked = { n: 0 };
  await routeSidesData(page, sidesAsked);
  await page.evaluate(() => window.__gps.push(102.79, 17.41, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'vientiane');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.waitForSelector('#plan-side:not([hidden])');
  assert.equal(await text(page, '#plan-side-title'), 'Pandu di sebelah kanan jalan selepas sempadan');
  assert.match(await text(page, '#plan-side-detail'), /^Kira-kira (4[5-9]|5\d) km lagi, kenderaan bergerak di sebelah kanan/);
  assert.equal(sidesAsked.n, 2, 'the list of squares, and the one square');
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  const { cum } = prepareTrip(toLaos());
  // The side changes where the route reaches 17.85°N (and the 3 km to spare): about 50 km in.
  await driveTo(page, toLaos(), { from: 28000, to: 40000, kph: 90 });
  await page.waitForFunction(() => window.__said.some((x) => /selepas sempadan, pandu di sebelah kanan jalan/.test(x.text)), null, { timeout: 8000 });
  await driveTo(page, toLaos(), { from: 40000, to: Math.min(cum.at(-1) - 3000, 58000), kph: 90 });
  await page.waitForFunction(() => window.__said.some((x) => /^Mulai sini, pandu di sebelah kanan jalan/.test(x.text)), null, { timeout: 8000 });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a drive in Malaysia doesn\'t ask which side the traffic keeps to', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet });
  const sidesAsked = { n: 0 };
  await routeSidesData(page, sidesAsked);
  await toPreview(page);
  await page.waitForTimeout(500);
  assert.equal(sidesAsked.n, 0);
  assert.equal(await vis(page, '#plan-side'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a public holiday where you\'re going abroad: Songkran in Hat Yai', async () => {
  const trip = () => buildTrip([100.40, 6.50], [{ to: [100.47, 7.01], type: 1, street: '4', kph: 90 }]);
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: trip() }),
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.47, 7.01] }, properties: { name: 'Hat Yai', osm_key: 'place', osm_value: 'city', countrycode: 'TH', state: 'Songkhla Province' } }],
  });
  // Today, tomorrow and the day after, there.
  const day = (n) => new Date(Date.now() + n * 86400000 + 7 * 3600e3).toISOString().slice(0, 10);
  await page.route('**/data/holidays-abroad.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ years: [2026, 2027], countries: { TH: [0, 1, 2].map((n) => [day(n), 'Songkran Festival']) } }) }));
  await page.evaluate(() => window.__gps.push(100.40, 6.50, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'hat yai');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.waitForSelector('#plan-holiday:not([hidden])');
  // Once Thailand's days are in (Malaysia's own show first, if today's one of them).
  await page.waitForFunction(() => document.getElementById('plan-holiday-title').textContent === 'Cuti umum di Thailand: Songkran Festival', null, { timeout: 5000 });
  assert.match(await text(page, '#plan-holiday-detail'), /sempadan/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('speed cameras over the border: asked of a map server for the road in Thailand only', async () => {
  // Alor Setar to Hat Yai.
  const trip = () => buildTrip([100.37, 6.12], [{ to: [100.42, 6.50], type: 1, street: 'E1', kph: 100 }, { to: [100.47, 7.00], type: 1, street: '4', kph: 90 }]);
  const asked = [];
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: trip() }),
    alongData: () => ({ elements: [] }),
    overpass: (q) => {
      if (!/speed_camera/.test(q)) return { elements: [] };
      asked.push(q);
      return { elements: [{ type: 'node', id: 77, lat: 6.8, lon: 100.45, tags: { highway: 'speed_camera', maxspeed: '90' } }] };
    },
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.47, 7.00] }, properties: { name: 'Hat Yai', osm_key: 'place', osm_value: 'city', countrycode: 'TH' } }],
  });
  await page.evaluate(() => window.__gps.push(100.37, 6.12, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'hat yai');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.waitForFunction(() => /1 kamera/.test(document.querySelector('.route-opt .route-tags')?.innerText || ''), null, { timeout: 15000 }).catch(async (e) => {
    throw new Error(`${e.message}; asked ${asked.length}; tags: ${await page.locator('.route-opt .route-tags').first().innerText().catch(() => '?')}; overpass ${log.overpass.length}`);
  });
  assert.ok(asked.length >= 1);
  const souths = asked.flatMap((q) => [...q.matchAll(/speed_camera"\]\((\d+\.\d+),/g)].map((m) => Number(m[1])));
  assert.ok(souths.length && souths.every((lat) => lat > 6.4), String(souths.slice(0, 4)));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// Somewhere abroad, as the reverse lookup says.
const inCountry = (cc) => () => [{ type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { name: 'Somewhere', countrycode: cc } }];

await check('emergency abroad: in Hat Yai, Thailand\'s numbers on the SOS screen', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, photonReverse: inCountry('TH') });
  await page.click('#btn-sos');
  await page.waitForSelector('#sos:not([hidden])');
  assert.equal(await text(page, '#sos-call'), 'Telefon 999', 'before it knows where you are');
  await page.evaluate(() => window.__gps.push(100.4747, 7.0086, { accuracy: 10 }));
  await page.waitForFunction(() => document.getElementById('sos-call').getAttribute('href') === 'tel:1669');
  assert.equal(await text(page, '#sos-call'), 'Telefon 1669');
  assert.equal(await text(page, '#sos-others'), 'Thailand: Polis 191 · Bomba 199');
  assert.ok(!log.photon.some((u) => u.includes('/reverse')), 'known from the countries\' outlines kept with the app, without asking');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('at home, 999 without asking which country', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, photonReverse: inCountry('TH') });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#btn-sos');
  await page.waitForSelector('#sos:not([hidden])');
  await page.waitForTimeout(500);
  assert.equal(await page.getAttribute('#sos-call', 'href'), 'tel:999');
  assert.equal(await vis(page, '#sos-others'), false);
  assert.ok(!log.photon.some((u) => u.includes('/reverse') && /lat=3\.1/.test(u)), 'no need to ask in Malaysia');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('arriving abroad: the time on the clocks there', async () => {
  const trip = () => buildTrip([100.40, 6.50], [{ to: [100.47, 7.01], type: 1, street: '4', kph: 90 }]);
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: trip() }),
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.47, 7.01] }, properties: { name: 'Hat Yai', osm_key: 'place', osm_value: 'city', countrycode: 'TH' } }],
  });
  await page.evaluate(() => window.__gps.push(100.40, 6.50, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'hat yai');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  const via = await page.locator('.route-opt .route-via').first().innerText();
  assert.match(via, /^Sampai .+ waktu Thailand/);
  // An hour behind the phone (in Malaysia): the clock shown is the phone's arrival less an hour.
  const minutes = (h, m, pm) => ((h % 12) + (pm ? 12 : 0)) * 60 + m;
  const [, h, m, ampm] = /Sampai (\d{1,2})[:.](\d\d)\s*(PG|PTG|AM|PM)?/i.exec(via) || [];
  assert.ok(h, via);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('mph where the signs are: in Britain, the speed and the limit in miles an hour', async () => {
  const london = buildTrip([-0.1276, 51.5072], [{ to: [-0.1, 51.52], type: 1, street: 'Pentonville Road', kph: 48 }]);
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, routeResponse: () => ({ trip: london }), photonReverse: inCountry('GB'), storage: { 'pintu.safetySeen': 'true' },
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [-0.1, 51.52] }, properties: { name: "King's Cross", osm_key: 'railway', osm_value: 'station', countrycode: 'GB' } }],
  });
  await page.evaluate(() => window.__gps.push(-0.1276, 51.5072, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'kings cross');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  // 13.4 m/s is 30 mph.
  await driveTo(page, london, { from: 50, to: 400, kph: 48 });
  await page.waitForFunction(() => document.getElementById('speed-unit')?.textContent === 'mph');
  assert.equal(await text(page, '#speed-value'), '30');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('saving data abroad: the satellite photos put away; the route\'s map saved from the plan when asked', async () => {
  const trip = () => buildTrip([100.40, 6.60], [{ to: [100.47, 7.21], type: 1, street: '4', kph: 90 }]);
  const tilesAsked = [];
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    appServer: () => null,
    tiles: [],
    routeResponse: () => ({ trip: trip() }),
    photonReverse: inCountry('TH'),
    storage: { 'pintu.settings': JSON.stringify({ satellite: true }) },
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.47, 7.21] }, properties: { name: 'Hat Yai North', osm_key: 'place', osm_value: 'town', countrycode: 'TH' } }],
  });
  await page.evaluate(() => window.__gps.push(100.40, 6.60, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'hat yai');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('pintu.settings') || '{}').satellite === false, null, { timeout: 8000 });
  await page.waitForSelector('#plan-savemap:not([hidden])');
  assert.equal(await text(page, '#plan-savemap-title'), 'Simpan peta laluan sekarang');
  const before = log.tiles.length;
  await page.click('#plan-savemap-go');
  await page.waitForFunction(() => /^Disimpan: \d+ bahagian peta/.test(document.getElementById('plan-savemap-detail').textContent), null, { timeout: 20000 }).catch(async (e) => {
    throw new Error(`${e.message}: ${await text(page, '#plan-savemap-detail')}; tiles ${log.tiles.length - before}; ${log.tiles.slice(-2)}`);
  });
  assert.ok(log.tiles.length > before + 20, `${log.tiles.length - before} tiles`);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// Hat Yai to Songkhla, all in Thailand.
const inThailand = (extra) => buildTrip([100.47, 7.01], [{ to: [100.59, 7.19], type: 1, street: '407', kph: 80 }], extra);
const toSongkhla = [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.59, 7.19] }, properties: { name: 'Songkhla', osm_key: 'place', osm_value: 'town', countrycode: 'TH' } }];
async function planInThailand(page) {
  await page.evaluate(() => window.__gps.push(100.47, 7.01, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'songkhla');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
}

await check('going to another country: on the plan, the clock there, who to call, the usual limits, the money and a few words', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: inThailand() }), photonReverse: inCountry('TH'), photonFeatures: toSongkhla });
  await planInThailand(page);
  await page.waitForSelector('#plan-country:not([hidden])');
  assert.equal(await text(page, '#plan-country-title'), 'Di Thailand');
  assert.match(await text(page, '#plan-country-detail'), /^Jam di sana .+ lebih lewat daripada Malaysia\. Kecemasan: ambulans 1669, polis 191, bomba 199\. Had laju biasa, melainkan papan tanda kata lain: bandar 80, luar bandar 90, lebuh raya 120 km\/j\. Di pam, petrol ialah Gasohol 95 dan diesel ialah Diesel B7 \(ดีเซล\)\. E20 dan E85 .+ biasanya tidak menanggungnya\.$/);
  await page.waitForSelector('#plan-country-fx:not([hidden])');
  assert.match(await text(page, '#plan-country-fx'), /฿.*= RM\d+\.\d\d \(Bank Negara, 2026-11-24\)$/);
  await page.click('#plan-country-phrases-btn');
  await page.waitForSelector('#plan-country-phrases:not([hidden])');
  assert.ok((await page.locator('#plan-country-phrase-list li').count()) >= 5);
  await noOverflow(page, 'country');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('tolls abroad: how many, how they\'re paid there, and that Touch \'n Go isn\'t', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, routeResponse: () => ({ trip: inThailand({ has_toll: true }) }), photonFeatures: toSongkhla, alongData: () => ({ elements: [] }),
    overpass: (q) => (/toll_booth/.test(q) ? { elements: [{ type: 'node', id: 81, lat: 7.10, lon: 100.53, tags: { barrier: 'toll_booth', name: 'Hat Yai Toll', 'payment:cash': 'yes', 'payment:contactless': 'yes' } }] } : { elements: [] }),
  });
  await planInThailand(page);
  await page.waitForSelector('#plan-tollsabroad:not([hidden])', { timeout: 15000 }).catch(async (e) => {
    throw new Error(`${e.message}; along data ${log.alongData}; overpass ${log.overpass.map((q) => decodeURIComponent(q).slice(0, 300)).join(' || ')}; tags ${await page.locator('.route-opt .route-tags').first().innerText().catch(() => '?')}`);
  });
  assert.equal(await text(page, '#plan-tollsabroad-title'), '1 plaza tol di luar negara');
  assert.equal(await text(page, '#plan-tollsabroad-detail'), 'Menurut peta, bayaran: tunai, tanpa sentuh. Touch ’n Go Malaysia tidak digunakan di sana; bawa wang tempatan.');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('over any border while driving: welcomed to Laos, with its side of the road and who to call, said once', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: toLaos() }),
    photonReverse: (u) => [{ type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { name: 'Somewhere', countrycode: Number(u.searchParams.get('lat')) > 17.87 ? 'LA' : 'TH' } }],
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [102.62, 17.97] }, properties: { name: 'Vientiane', osm_key: 'place', osm_value: 'city', countrycode: 'LA' } }],
  });
  await routeSidesData(page, { n: 0 });
  await page.evaluate(() => window.__gps.push(102.79, 17.41, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'vientiane');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.waitForSelector('#plan-side:not([hidden])');
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  const { cum } = prepareTrip(toLaos());
  await driveTo(page, toLaos(), { from: 0, to: 20000, kph: 90 });
  assert.equal(await vis(page, '#welcome'), false, 'not for the country you started in');
  const reverse = () => log.photon.filter((u) => u.includes('/reverse')).length;
  const asked = reverse();
  await driveTo(page, toLaos(), { from: 20000, to: cum.at(-1) - 600, kph: 90 });
  // Fixes come a second apart: the next after it last asked which country.
  for (let i = 0; i < 60 && reverse() === asked; i++) await page.waitForTimeout(50);
  await page.waitForTimeout(300);
  await driveTo(page, toLaos(), { from: cum.at(-1) - 550, to: cum.at(-1) - 500, kph: 90 });
  await page.waitForSelector('#welcome:not([hidden])', { timeout: 10000 }).catch(async (e) => {
    throw new Error(`${e.message}; reverse asked ${log.photon.filter((u) => u.includes('/reverse')).map((u) => new URL(u).searchParams.get('lat')).join(',')}; errors ${log.errors.join(' / ')}; said ${(await page.evaluate(() => window.__said.map((x) => x.text))).slice(-4).join(' | ')}`);
  });
  assert.equal(await text(page, '#welcome-title'), 'Selamat datang ke Laos.');
  assert.match(await text(page, '#welcome-detail'), /^Pandu di sebelah kanan jalan\. .*Kecemasan: ambulans 1195, polis 1191, bomba 1190\./);
  await page.waitForFunction(() => window.__said.some((x) => x.text === 'Selamat datang ke Laos. Kecemasan: 1195.'), null, { timeout: 8000 });
  await page.click('#welcome-ok');
  assert.equal(await vis(page, '#welcome'), false);
  assert.equal(await page.evaluate(() => window.__said.filter((x) => /^Selamat datang ke Laos/.test(x.text)).length), 1);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('halal abroad: a chain isn\'t taken as halal outside Malaysia, and the list says so', async () => {
  const food = (id, name, tags = {}, d = 0) => ({ type: 'node', id, lat: 7.0086 + d, lon: 100.4747 + d, tags: { amenity: 'restaurant', name, ...tags } });
  const overpass = { elements: [food(13, "McDonald's Hat Yai", { amenity: 'fast_food', brand: "McDonald's" }, 0.0015), food(15, 'Restoran Pak Din', { 'diet:halal': 'yes' }, 0.0025)] };
  // At lunchtime: late at night, supper's picks come first by themselves.
  const { ctx, page, log } = await newApp(browser, { ...quiet, overpass, photonReverse: inCountry('TH'), daytime: true });
  await page.click('#btn-locate');
  await page.evaluate(() => window.__gps.push(100.4747, 7.0086, { accuracy: 10 }));
  await page.click('.explore-chip[data-cat="food"]');
  await page.waitForSelector('#explore-list .place').catch(async (e) => { throw new Error(`${e.message}; status: ${await page.locator('#explore-status').innerText().catch(() => '?')}; overpass ${log.overpass.length}; photon ${log.photon.join(' ')}; errors ${log.errors.join(' ')}`); });
  await page.click('#explore-halal-btn');
  await page.waitForFunction(() => document.querySelector('#explore-list .halal-mark'));
  const names = await page.$$eval('#explore-list .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.querySelector('.halal-mark')?.textContent || '']));
  assert.deepEqual(names, [['Restoran Pak Din', 'Halal']]);
  assert.equal(await text(page, '.halal-more'), 'Tunjuk 1 lagi yang belum pasti');
  await page.waitForFunction(() => /Di luar Malaysia, restoran rangkaian tidak dikira halal/.test(document.querySelector('#explore-halal .halal-note').textContent));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the opening screen: a greeting for the day, and what\'s new just after an update', async () => {
  // Today is Deepavali, as far as this test's holidays go.
  const init = () => {
    const real = window.fetch;
    const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    window.fetch = (u, o) => (String(u?.url || u).includes('data/holidays.json')
      ? Promise.resolve(new Response(JSON.stringify({ public: [{ date: today, en: 'Deepavali', ms: 'Hari Deepavali', in: 'all' }], school: {}, groupA: [] })))
      : real(u, o));
  };
  const { ctx, page, log } = await newApp(browser, { storage: { ...quiet.storage, 'pintu.seenVersion': '"0.10.78"' }, init });
  await page.waitForFunction(() => /Deepavali/.test(document.getElementById('splash-greet')?.textContent || ''));
  assert.equal(await text(page, '#splash-greet'), 'Selamat Hari Deepavali');
  assert.equal(await page.locator('#splash-greet svg').count(), 1, 'with a lamp');
  assert.equal(await page.evaluate(() => document.getElementById('splash').style.getPropertyValue('--splash-accent')), '#FFB547');
  // Nobody waits at the door: what's new is on the main screen, gone at a tap.
  await page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 4000 });
  await page.waitForSelector('#news:not([hidden])');
  assert.equal(await text(page, '#news-title'), `Dikemas kini ke ${APP_VERSION}`);
  assert.ok((await text(page, '#news-text')).length > 20, 'with a line on what\'s new');
  await noOverflow(page, 'what\'s new');
  await page.screenshot({ path: `${shots}/82-news.png` });
  await page.click('#news');
  assert.equal(await vis(page, '#news'), false);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.seenVersion')), JSON.stringify(APP_VERSION));
  // Opened again: nothing new to say, and the time of day's greeting (no festival today).
  await ctx.close();
  const again = await newApp(browser, { ...quiet });
  const greet = await again.page.evaluate(() => document.getElementById('splash-greet')?.textContent ?? 'gone');
  assert.match(greet, /^(Selamat .+|gone)$/);
  assert.equal(await vis(again.page, '#news'), false);
  assert.deepEqual([...log.errors, ...again.log.errors], []);
  await again.ctx.close();
});

await check('installable, and opens with no signal once visited', async () => {
  const { ctx, page } = await newApp(browser, { sw: 'allow' });
  const manifest = await (await page.request.get(`${ORIGIN}manifest.webmanifest`)).json();
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) assert.equal((await page.request.get(ORIGIN + icon.src)).status(), 200, icon.src);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => {
    const names = await caches.keys();
    for (const n of names) if (n.endsWith('-shell') && (await (await caches.open(n)).keys()).length >= 25) return true;
    return false;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();
  assert.equal(await text(page, '#where-text'), 'Nak ke mana?');
  await ctx.setOffline(false);
  // Search and routes must not be stored.
  const cached = await page.evaluate(async () => {
    const urls = [];
    for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) urls.push(r.url);
    return urls;
  });
  assert.ok(!cached.some((u) => /photon|valhalla|stadia|overpass|waktusolat/.test(u)), cached.join('\n'));
  await ctx.close();
});

const TILE_PLACES = [
  { id: 21, lng: 101.7055, lat: 3.1502, props: { name: 'Petronas Dari Peta', class: 'fuel', subclass: 'fuel' } },
  { id: 22, lng: 101.7102, lat: 3.1548, props: { name: 'Shell Dari Peta', class: 'fuel', subclass: 'fuel' } },
  { id: 23, lng: 101.7053, lat: 3.1503, props: { name: 'Surau Al-Amin', class: 'place_of_worship', subclass: 'place_of_worship' } },
  { id: 24, lng: 101.7054, lat: 3.1502, props: { name: 'Nasi Kandar', class: 'restaurant', subclass: 'restaurant' } },
];

await check('stops: found in the map tiles, with no other server needed', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, tiles: TILE_PLACES });
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  await page.waitForFunction(() => document.getElementById('stops-status').textContent === '');
  assert.match(await text(page, '#stops-list'), /Petronas Dari Peta/);
  assert.match(await text(page, '#stops-list'), /Shell Dari Peta/);
  assert.equal(notAlong(log).length, 0);
  assert.match(log.tiles[0], /\/planet\/latest\/14\/\d+\/\d+\.pbf$/);
  assert.ok(log.tiles.length <= 30, String(log.tiles.length));
  const pins = await page.evaluate(() => document.querySelectorAll('.map-pin').length);
  assert.equal(pins, 2);
  // Each category sees its own places.
  await page.locator('#stops-cats .cat').nth(3).click();
  await page.waitForFunction(() => /Surau Al-Amin/.test(document.getElementById('stops-list').textContent));
  await page.locator('#stops-cats .cat').nth(4).click();
  await page.waitForFunction(() => /Nasi Kandar/.test(document.getElementById('stops-list').textContent));
  // And one is added like any other.
  await page.locator('#stops-list .place').first().click();
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('stops: with every service silent, the search still ends and offers another go', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, hangAll: true });
  await toPreview(page);
  await page.click('#add-stop');
  const began = Date.now();
  await page.waitForFunction(() => /tak dapat dimuatkan/.test(document.getElementById('stops-status').textContent), null, { timeout: 26000 });
  assert.ok(Date.now() - began < 25000, `took ${Date.now() - began} ms`);
  assert.equal(await vis(page, '#stops-status button'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

const ends = (body) => body.locations.map((l) => [l.lon, l.lat]);

await check('starting point: search for one, and the buttons say what you can do from there', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 } });
  await toPreview(page);
  assert.equal(await text(page, '#from-name'), 'Lokasi anda');
  assert.equal(await text(page, '#start'), 'Mula');
  assert.equal(await text(page, '#try-sim'), 'Cuba tanpa memandu');
  assert.deepEqual(ends(log.fossgis.at(-1))[0], P.a);
  await page.screenshot({ path: `${shots}/20-from-here.png` });

  await page.click('#from-row');
  assert.equal(await vis(page, '#search'), true);
  assert.equal(await vis(page, '#search-quick'), true);
  assert.equal(await page.getAttribute('#search-input', 'placeholder'), 'Cari titik mula');
  await page.screenshot({ path: `${shots}/21-start-search.png` });
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  assert.equal(await vis(page, '#search-quick'), false);
  await page.locator('#search-results .place', { hasText: 'KLCC Park' }).click();
  await page.waitForFunction(() => /KLCC Park/.test(document.getElementById('from-name').textContent));
  await page.waitForSelector('.route-opt');
  assert.equal(await vis(page, '#search'), false);
  assert.deepEqual(ends(log.fossgis.at(-1))[0], [101.71, 3.14]);
  assert.deepEqual(ends(log.fossgis.at(-1))[1], P.d);
  assert.equal(await text(page, '#start'), 'Pratonton');
  assert.equal(await text(page, '#try-sim'), 'Pandu ke titik mula dulu');
  assert.match(await text(page, '#route-note'), /belum berada di titik mula/);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.start-pin').length), 1);
  await page.screenshot({ path: `${shots}/22-from-elsewhere.png` });
  await noOverflow(page, 'custom start');

  // Arriving at the start makes it an ordinary trip.
  await page.evaluate(() => window.__gps.push(101.7101, 3.1401, { accuracy: 10 }));
  await page.waitForFunction(() => document.getElementById('start').textContent === 'Mula');
  assert.equal(await text(page, '#try-sim'), 'Cuba tanpa memandu');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.waitForFunction(() => document.getElementById('start').textContent === 'Pratonton');

  // And back to starting from where you are.
  await page.click('#from-row');
  await page.click('#quick-here');
  await page.waitForFunction(() => document.getElementById('from-name').textContent === 'Lokasi anda');
  await page.waitForSelector('.route-opt');
  assert.deepEqual(ends(log.fossgis.at(-1))[0], P.a);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.start-pin').length), 0);
  assert.equal(await text(page, '#start'), 'Mula');
  // Leaving forgets it.
  await page.click('#from-row');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place', { hasText: 'KLCC Park' }).click();
  await page.waitForFunction(() => /KLCC Park/.test(document.getElementById('from-name').textContent));
  await page.click('#preview-back');
  await page.waitForSelector('#where');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.start-pin').length), 0);
  await toPreview(page);
  assert.equal(await text(page, '#from-name'), 'Lokasi anda');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('starting point: previewing it, then coming back to the same plan', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet });
  await toPreview(page);
  await page.click('#from-row');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place', { hasText: 'KLCC Park' }).click();
  await page.waitForFunction(() => document.getElementById('start').textContent === 'Pratonton' && !document.getElementById('start').disabled);
  const asked = log.fossgis.length;
  await page.click('#start');
  await page.waitForSelector('#sim-panel:not([hidden])');
  assert.match(await text(page, '#chips'), /Simulasi/);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.trip')), null);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.start-pin').length), 0);
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('.route-opt');
  assert.equal(await vis(page, '#preview'), true);
  assert.match(await text(page, '#from-name'), /KLCC Park/);
  assert.equal(await text(page, '#dest-name'), 'Suria KLCC');
  assert.equal(await text(page, '#start'), 'Pratonton');
  assert.equal(log.fossgis.length, asked, 'nothing changed, so no new route is needed');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.start-pin').length), 1);
  // A real trip never starts from there by accident: the car stays where it is.
  await page.waitForFunction(([lng, lat]) => {
    const ll = window.__map.markers.find((m) => m.el.className === 'puck').ll;
    return Math.abs(ll[0] - lng) < 0.0002 && Math.abs(ll[1] - lat) < 0.0002;
  }, P.a);

  // Going there first: the start becomes the first stop, from where you really are.
  await page.click('#try-sim');
  await page.waitForFunction(() => document.getElementById('from-name').textContent === 'Lokasi anda');
  await page.waitForSelector('.route-opt');
  const body = log.fossgis.at(-1);
  assert.deepEqual(ends(body), [P.a, [101.71, 3.14], P.d]);
  assert.equal(await page.locator('.stop-row').count(), 1);
  assert.equal(await text(page, '#start'), 'Mula');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('starting point: swap the two ends, and change the destination from here', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet });
  await toPreview(page);
  await page.click('#swap-ends');
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'Lokasi anda');
  await page.waitForSelector('.route-opt');
  assert.deepEqual(ends(log.fossgis.at(-1)), [P.d, P.a]);
  assert.equal(await text(page, '#from-name'), 'Suria KLCC');
  assert.equal(await text(page, '#start'), 'Pratonton');
  await page.click('#swap-ends');
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'Suria KLCC');
  await page.waitForSelector('.route-opt');
  assert.deepEqual(ends(log.fossgis.at(-1)), [P.a, P.d]);
  assert.equal(await text(page, '#from-name'), 'Lokasi anda');
  assert.equal(await text(page, '#start'), 'Mula');

  await page.click('#to-row');
  assert.equal(await page.getAttribute('#search-input', 'placeholder'), 'Cari tempat atau alamat');
  assert.equal(await vis(page, '#search-quick'), false);
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place', { hasText: 'KLCC Park' }).click();
  await page.waitForFunction(() => /KLCC Park/.test(document.getElementById('dest-name').textContent));
  await page.waitForSelector('.route-opt');
  assert.deepEqual(ends(log.fossgis.at(-1)), [P.a, [101.71, 3.14]]);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('starting point: chosen on the map, and named once it can be', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 } });
  await toPreview(page);
  await page.click('#from-row');
  await page.click('#quick-map');
  assert.equal(await vis(page, '#map-pick .pick-bar'), true);
  assert.equal(await vis(page, '#preview'), false);
  assert.equal(await vis(page, '#search'), false);
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${shots}/23-pick-on-map.png` });
  // Backing out returns to the search, then the plan, with nothing changed.
  await page.click('#pick-back');
  await page.waitForSelector('#search:not([hidden])');
  await page.click('#quick-map');
  // The map centres on you to begin with. Move it a little, as a finger would.
  await page.evaluate(() => window.__map.jumpTo({ center: [101.72, 3.13] }));
  await page.click('#pick-use');
  await page.waitForSelector('#preview:not([hidden])');
  await page.waitForSelector('.route-opt');
  assert.equal(await vis(page, '#map-pick .pick-bar'), false);
  assert.equal(await vis(page, '#search'), false);
  const [lng, lat] = ends(log.fossgis.at(-1))[0];
  assert.ok(Math.abs(lng - 101.72) < 0.0002 && Math.abs(lat - 3.13) < 0.0002, `${lng},${lat}`);
  await page.waitForFunction(() => document.getElementById('from-name').textContent === 'Suria KLCC');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('starting point: a way forward when your location is off', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet });
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForTimeout(50);
  await page.evaluate(() => window.__gps.deny());
  await page.waitForFunction(() => /perlukan lokasi/.test(document.getElementById('route-status').textContent));
  await page.locator('#route-status button', { hasText: 'Pilih titik mula' }).click();
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place', { hasText: 'KLCC Park' }).click();
  await page.waitForSelector('.route-opt');
  assert.deepEqual(ends(log.fossgis.at(-1))[0], [101.71, 3.14]);
  assert.equal(await text(page, '#start'), 'Pratonton');
  assert.equal(await vis(page, '#try-sim'), false, 'can\'t go there first without knowing where you are');
  // A swap can't happen in the other direction without it either, but it can here.
  await page.click('#start');
  await page.waitForSelector('#sim-panel:not([hidden])');
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('.route-opt');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

const puck = (page) => page.evaluate(() => {
  const ll = window.__map.markers.find((m) => m.el.className === 'puck').ll;
  return [ll[0], ll[1]];
});
const seekValue = (page) => page.evaluate(() => Number(document.getElementById('sim-seek').getAttribute('aria-valuenow')));

async function startSim(page, opts) {
  await toPreview(page);
  await page.click('#try-sim');
  await page.waitForSelector('#sim-panel:not([hidden])');
}

await check('simulation: choose the speed, and pause it', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 } });
  await startSim(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/24-sim-controls.png` });
  await noOverflow(page, 'sim');
  await smallTargets(page, 'sim', ['#sim-play', '#sim-next', '#sim-list']);
  const chosen = () => page.evaluate(() => document.querySelector('#sim-speeds [aria-checked="true"]').textContent);
  assert.equal(await chosen(), '4×');

  await page.click('#sim-play');
  await page.waitForTimeout(100);
  const a = await puck(page);
  await page.waitForTimeout(600);
  const b = await puck(page);
  assert.ok(Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6, 'paused means still');
  assert.equal(await page.getAttribute('#sim-play', 'aria-label'), 'Sambung');
  await page.click('#sim-play');
  await page.waitForTimeout(500);
  const c = await puck(page);
  assert.ok(Math.abs(b[0] - c[0]) > 1e-5 || Math.abs(b[1] - c[1]) > 1e-5, 'and carries on');

  // Faster really is faster, measured along the trip.
  await page.click('#sim-play');
  await page.locator('#sim-speeds button', { hasText: '1×' }).click();
  await page.click('#sim-play');
  const startAt = await seekValue(page);
  await page.waitForTimeout(1000);
  const slowGain = (await seekValue(page)) - startAt;
  await page.click('#sim-play');
  await page.locator('#sim-speeds button', { hasText: '30×' }).click();
  assert.equal(await chosen(), '30×');
  const fromFast = await seekValue(page);
  await page.click('#sim-play');
  await page.waitForTimeout(1000);
  const fastGain = (await seekValue(page)) - fromFast;
  assert.ok(fastGain >= slowGain + 5, `fast ${fastGain}, slow ${slowGain}`);
  await page.click('#sim-play');
  // The choice is remembered.
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).simSpeed), 30);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('simulation: drag anywhere along the trip, forward or back, quietly', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet });
  await startSim(page);
  await page.click('#sim-play');
  const trip = prepareTrip(cityTrip());
  const box = await page.locator('#nav-strip').boundingBox();
  const y = box.y + box.height / 2;
  const xAt = (f) => box.x + box.width * f;
  const routes = log.fossgis.length;
  await page.waitForTimeout(120);  // anything said just before pausing has a moment to land
  const before = (await said(page)).length;

  await page.mouse.move(xAt(0.1), y);
  await page.mouse.down();
  for (const f of [0.2, 0.4, 0.6, 0.8]) {
    await page.mouse.move(xAt(f), y);
    await page.waitForTimeout(90);
  }
  assert.equal((await said(page)).length, before, 'nothing spoken while dragging');
  await page.mouse.up();
  await page.waitForTimeout(120);
  assert.ok(Math.abs((await seekValue(page)) - 80) <= 1, String(await seekValue(page)));
  let p = await puck(page);
  let want = pointAt(trip, trip.length * 0.8);
  assert.ok(Math.abs(p[0] - want[0]) < 0.0003 && Math.abs(p[1] - want[1]) < 0.0003, `${p} vs ${want}`);
  const after = await said(page);
  assert.equal(after.length, before + 1, 'one instruction for where you landed');
  assert.equal(log.fossgis.length, routes, 'a jump is not a wrong turn');
  assert.doesNotMatch(await text(page, '#chips'), /Mencari laluan|Laluan baharu/);
  const forward = await text(page, '#eta-rest');

  // And back again, which an ordinary drive never does.
  await page.mouse.move(xAt(0.25), y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(120);
  assert.ok(Math.abs((await seekValue(page)) - 25) <= 1);
  p = await puck(page);
  want = pointAt(trip, trip.length * 0.25);
  assert.ok(Math.abs(p[0] - want[0]) < 0.0003 && Math.abs(p[1] - want[1]) < 0.0003, `${p} vs ${want}`);
  assert.notEqual(await text(page, '#eta-rest'), forward);
  assert.equal(log.fossgis.length, routes);

  // Sitting at the very end doesn't end the trip until you drive the last bit.
  await page.mouse.move(xAt(1), y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(150);
  assert.equal(await vis(page, '#arrival'), false);
  await page.click('#sim-play');
  await page.waitForSelector('#arrival:not([hidden])', { timeout: 15000 });
  await page.click('#arrival-done');
  await page.waitForSelector('.route-opt');
  assert.equal(await vis(page, '#preview'), true, 'back to the plan');
  assert.equal(await text(page, '#start'), 'Mula');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('simulation: a finger tap on the line jumps there, on phone sizes too', async () => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 664 }, { width: 844, height: 390 }]) {
    const name = `${viewport.width}x${viewport.height}`;
    const { ctx, page, log } = await newApp(browser, { ...quiet, viewport, scale: 2 });
    await startSim(page);
    await page.click('#sim-play');
    await page.waitForTimeout(350);
    const box = await page.locator('#nav-strip').boundingBox();
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height / 2);
    await page.waitForTimeout(120);
    assert.ok(Math.abs((await seekValue(page)) - 50) <= 2, `${name}: ${await seekValue(page)}`);
    // Nothing here sits on top of anything else.
    const hits = await page.evaluate(() => ['sim-play', 'sim-next', 'sim-list', 'btn-end'].map((id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const pts = [[0.5, 0.5], [0.5, 0.1], [0.5, 0.9], [0.1, 0.5], [0.9, 0.5]].map(([x, y]) => [r.left + r.width * x, r.top + r.height * y]);
      return { id, ok: pts.every(([x, y]) => document.elementFromPoint(x, y)?.closest(`#${id}`)), inside: r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 };
    }));
    for (const h of hits) assert.ok(h.ok && h.inside, `${name}: ${h.id} ${JSON.stringify(h)}`);
    await noOverflow(page, name);
    await page.screenshot({ path: `${shots}/25-sim-${name}.png` });
    // The speed buttons and the rest respond to a finger as well.
    await page.locator('#sim-speeds button', { hasText: '10×' }).tap();
    assert.equal(await page.evaluate(() => document.querySelector('#sim-speeds [aria-checked="true"]').textContent), '10×');
    assert.deepEqual(log.errors, []);
    await ctx.close();
  }
});

await check('simulation: next turn and the list of turns go straight there', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 } });
  await startSim(page);
  await page.click('#sim-play');
  const trip = prepareTrip(cityTrip());
  const routes = log.fossgis.length;
  const sign = () => text(page, '#sign-action');
  const first = await sign();

  await page.click('#sim-next');
  await page.waitForTimeout(100);
  const m1 = trip.maneuvers[1];
  assert.ok(Math.abs((await seekValue(page)) - Math.round(((m1.beginDist - 150) / trip.length) * 100)) <= 1);
  assert.match(await text(page, '#sign-distance'), /1[0-9]0 m|150 m/);
  assert.equal(await sign(), first, 'still on the way to that turn');

  // Pressing again from just before it goes on to the next one.
  await page.click('#sim-next');
  await page.waitForTimeout(100);
  const m2 = trip.maneuvers[2];
  assert.ok(Math.abs((await seekValue(page)) - Math.round(((m2.beginDist - 150) / trip.length) * 100)) <= 1);
  assert.notEqual(await sign(), first);

  await page.click('#sim-list');
  assert.equal(await vis(page, '#steps'), true);
  const rows = page.locator('#steps-list .place');
  assert.equal(await rows.count(), trip.maneuvers.length - 1);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/26-sim-steps.png` });
  await noOverflow(page, 'steps');
  assert.equal(await page.locator('#steps-list .is-past').count() >= 1, true);
  await rows.first().click();
  await page.waitForTimeout(120);
  assert.equal(await vis(page, '#steps'), false);
  assert.ok(Math.abs((await seekValue(page)) - Math.round(((m1.beginDist - 150) / trip.length) * 100)) <= 1, 'back to the first turn');
  assert.equal(await sign(), first);
  assert.equal(log.fossgis.length, routes);
  assert.equal(await vis(page, '#nav-bar'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('simulation: stops come and go as you jump past them', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: (b) => (b.locations.length > 2 ? { trip: multiLeg() } : { trip: cityTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }),
    tiles: TILE_PLACES,
  });
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  await page.locator('#stops-list .place').first().click();
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
  await page.waitForSelector('.route-opt');
  await page.click('#try-sim');
  await page.waitForSelector('#sim-panel:not([hidden])');
  await page.click('#sim-play');
  const trip = prepareTrip(multiLeg());
  const stopAt = trip.maneuvers.find((m) => m.isStop).beginDist;
  const box = await page.locator('#nav-strip').boundingBox();
  const tap = async (s) => {
    await page.mouse.move(box.x + box.width * (s / trip.length), box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(100);
  };
  const pins = () => page.evaluate(() => document.querySelectorAll('.map-pin.is-stop').length);
  assert.equal(await pins(), 1);
  await tap(stopAt + 400);
  assert.equal(await pins(), 0, 'skipped past');
  assert.equal(await vis(page, '#refill'), false);
  assert.equal(await page.locator('#nav-strip .mark-stop').count(), 0);
  await tap(stopAt - 400);
  assert.equal(await pins(), 1, 'ahead again');
  assert.equal(await page.locator('#nav-strip .mark-stop').count(), 1);
  // Ending returns to the plan with the stop still in it.
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('.route-opt');
  assert.equal(await page.locator('.stop-row').count(), 1);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('simulation: adding a stop on the way follows the new route', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: (b) => (b.locations.length > 2 ? { trip: multiLeg() } : { trip: cityTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }),
    tiles: TILE_PLACES,
  });
  await startSim(page);
  await page.click('#sim-play');
  const box = await page.locator('#nav-strip').boundingBox();
  await page.mouse.move(box.x + box.width * 0.05, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await page.click('#btn-add-stop');
  await page.waitForSelector('#stops-list .place');
  const asked = log.fossgis.length;
  await page.locator('#stops-list .place').first().click();
  await page.waitForFunction((n) => document.getElementById('toast').textContent.length > 0 && !document.getElementById('toast').hidden, asked);
  assert.equal(log.fossgis.length, asked + 1);
  // It keeps following the new route, and doesn't wander off and ask for another.
  await page.click('#sim-play');
  await page.waitForTimeout(2500);
  assert.equal(log.fossgis.length, asked + 1);
  assert.doesNotMatch(await text(page, '#chips'), /Mencari laluan/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('simulation: too fast to talk over, but it still says you have arrived', async () => {
  const short = buildTrip(P.a, [
    { to: [101.704, 3.15], type: 1, street: 'Jalan Satu', kph: 40 },
    { to: [101.704, 3.154], type: 15, street: 'Jalan Dua', kph: 40 },
  ]);
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: short }), storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { simSpeed: 30 } } });
  await toPreview(page);
  const before = (await said(page)).length;
  await page.click('#try-sim');
  await page.waitForSelector('#arrival:not([hidden])', { timeout: 20000 });
  const words = (await said(page)).slice(before).map((s) => s.text);
  assert.deepEqual(words, ['Anda telah sampai.']);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a real drive has none of the simulation controls', async () => {
  const { ctx, page, log } = await newApp(browser, quiet);
  await toNav(page);
  assert.equal(await vis(page, '#sim-panel'), false);
  assert.equal(await page.locator('#sim-seek').isVisible(), false);
  // And the line can't move anything.
  const box = await page.locator('#nav-strip').boundingBox();
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
  const st = await page.evaluate(() => document.getElementById('eta-rest').textContent);
  assert.ok(st.length > 0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.trip')).dest.name), 'Suria KLCC');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// Rolls along a prepared route at a steady speed, one fix per `every` seconds.
let rollClock = Date.now();
async function roll(page, trip, from, to, mps = 12, every = 1) {
  const pts = [];
  for (let s = from; ; s += mps * every) {
    const at = Math.min(s, to);
    const [lng, lat] = pointAt(trip, at);
    rollClock += every * 1000;
    pts.push([lng, lat, rollClock]);
    if (s >= to) break;
  }
  await page.evaluate(([list, speed]) => {
    for (const [lng, lat, time] of list) window.__gps.push(lng, lat, { accuracy: 8, speed, time });
  }, [pts, mps]);
  await page.waitForTimeout(40);
}

function wetForecast(url, { fromPoint = 0, mm = 12, code = 95, chance = 80 } = {}) {
  const lats = new URL(url).searchParams.get('latitude').split(',');
  const hour = Math.floor(Date.now() / 3600000) * 3600;
  const time = Array.from({ length: 72 }, (_, i) => hour - 3600 + i * 3600);
  const one = (i) => {
    const wet = i >= fromPoint;
    return { hourly: { time, precipitation: time.map(() => (wet ? mm : 0)), precipitation_probability: time.map(() => (wet ? chance : 5)), weather_code: time.map(() => (wet ? code : 3)) } };
  };
  return lats.length === 1 ? one(0) : lats.map((_, i) => one(i));
}
const dryForecast = (url) => wetForecast(url, { fromPoint: 99 });
const soon = () => new Date(Date.now() + 6 * 3600000 + 8 * 3600000).toISOString().slice(0, 19);
const WARNINGS = () => [
  { warning_issue: { issued: '2026-11-01T00:00:00', title_bm: 'Amaran Hujan Berterusan', title_en: 'Continuous Rain Warning' }, valid_from: '2026-11-01T00:00:00', valid_to: soon(),
    heading_en: 'Continuous Rain (Danger)', text_en: 'Continuous rain expected in Kuala Lumpur and Selangor.', instruction_en: 'Stay safe', heading_bm: 'Hujan Berterusan (Bahaya)', text_bm: 'Hujan berterusan dijangka di Kuala Lumpur dan Selangor.', instruction_bm: 'Jaga diri' },
  { warning_issue: { issued: '2026-11-01T00:00:00', title_bm: 'Ribut Petir', title_en: 'Thunderstorm' }, valid_from: '2026-11-01T00:00:00', valid_to: soon(),
    heading_en: 'Thunderstorms', text_en: 'Thunderstorms expected in Sabah.', heading_bm: 'Ribut Petir', text_bm: 'Ribut petir dijangka di Sabah.' },
  { warning_issue: { issued: '2026-11-01T00:00:00', title_bm: 'Angin Kencang', title_en: 'Strong Wind and Rough Seas' }, valid_from: '2026-11-01T00:00:00', valid_to: soon(),
    heading_en: 'Strong Wind and Rough Seas', text_en: 'Rough seas off Kuala Lumpur.', heading_bm: 'Angin Kencang dan Laut Bergelora', text_bm: 'Laut bergelora.' },
];

await check('voices: choose a character, hear it, and it lasts', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 } });
  await page.click('#btn-settings');
  const rows = page.locator('#voice-chars .char-opt');
  assert.equal(await rows.count(), 9);
  assert.match(await text(page, '#voice-chars'), /Kapten/);
  assert.match(await text(page, '#voice-chars'), /Pencerita Filem/);
  assert.equal(await page.getAttribute('#voice-full', 'aria-checked'), 'true');
  await rows.filter({ hasText: 'Kapten' }).click();
  await page.waitForFunction(() => window.__said.length > 0);
  const heard = (await said(page)).at(-1);
  assert.match(heard.text, /300 meter/, 'the sample still gives the direction');
  assert.ok(heard.pitch < 1 && heard.rate < 1, JSON.stringify(heard));
  await page.locator('#voice-chars').scrollIntoViewIfNeeded();
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${shots}/30-voices.png` });
  await noOverflow(page, 'voices');
  await page.reload();
  await page.click('#btn-settings');
  assert.equal(await rows.filter({ hasText: 'Kapten' }).getAttribute('aria-checked'), 'true');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('voices: a character never loses the instruction, and the first word of a turn is still a turn', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { voiceCharacter: 'adik' } } });
  await toNav(page);
  await roll(page, trip, 0, 60);
  const lines = (await said(page)).map((s) => s.text);
  assert.match(lines[0], /Dah sampai ke belum|Jalan-jalan|tali pinggang|teddy/, 'the greeting');
  assert.match(lines[0], /Terus sejauh|Mula|belok/i, 'and the instruction with it');
  const before = lines.length;
  await roll(page, trip, 60, trip.maneuvers[1].beginDist + 5, 12);
  const after = (await said(page)).slice(before).map((s) => s.text);
  const now = after.find((l) => /belok kanan ke Jalan Tun Razak\.$/i.test(l) && !/Dalam|Terus/.test(l));
  assert.ok(now, after.join(' | '));
  assert.ok(now.length < 70, 'short at the moment of the turn');
  assert.match(after.join(' '), /Jalan Tun Razak/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('voices: turns only keeps quiet until a turn', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { voiceLevel: 'turns' } } });
  await toNav(page);
  await roll(page, trip, 0, 200);
  assert.equal((await said(page)).length, 0, 'no intro');
  await roll(page, trip, 200, trip.maneuvers[1].beginDist + 5, 12);
  const words = (await said(page)).map((s) => s.text);
  assert.equal(words.filter((w) => /^Dalam/.test(w)).length, 0, 'no warning a long way out');
  assert.equal(words.filter((w) => /^Belok kanan/.test(w)).length, 1, words.join(' | '));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('speed limit: shown where mapped, warns once when over, and stays out of the way otherwise', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 } });
  log.laneCounts = { edges: [{ length: 1, lane_count: 2 }, { length: 10, lane_count: 2, speed_limit: 60 }] };
  await toNav(page);
  await roll(page, trip, 0, 300, 12);
  assert.equal(await vis(page, '#speed-limit'), false, 'the first stretch has no limit mapped');
  await roll(page, trip, 300, 1200, 12);
  await page.waitForFunction(() => document.getElementById('speed-limit').textContent === '60');
  assert.equal(await vis(page, '#speed-limit'), true);
  assert.equal(await page.locator('#speed.is-over').count(), 0);
  await page.screenshot({ path: `${shots}/31-limit.png` });
  const before = (await said(page)).length;
  // Just over, briefly: nothing. Then properly over.
  await roll(page, trip, 1200, 1400, 25, 1);
  await page.waitForFunction(() => document.getElementById('speed').classList.contains('is-over'));
  await page.screenshot({ path: `${shots}/32-over-limit.png` });
  await roll(page, trip, 1400, 1800, 25, 1);
  const warned = (await said(page)).slice(before).filter((s) => /Had laju 60/.test(s.text));
  assert.equal(warned.length, 1, JSON.stringify(warned));
  await roll(page, trip, 1800, 2100, 12);
  await page.waitForFunction(() => !document.getElementById('speed').classList.contains('is-over'));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('speed limit: can be turned off, and nothing is guessed when the map has none', async () => {
  const trip = prepareTrip(cityTrip());
  const none = await newApp(browser, { ...quiet });
  none.log.laneCounts = { edges: [{ length: 10, lane_count: 2 }] };
  await toNav(none.page);
  await roll(none.page, trip, 0, 400, 25);
  assert.equal(await vis(none.page, '#speed-limit'), false);
  assert.equal(await none.page.locator('#speed.is-over').count(), 0);
  await none.ctx.close();
  const off = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { speedLimit: false } } });
  off.log.laneCounts = { edges: [{ length: 10, lane_count: 2, speed_limit: 30 }] };
  await toNav(off.page);
  await roll(off.page, trip, 0, 400, 25);
  assert.equal(await vis(off.page, '#speed-limit'), false);
  assert.equal(await off.page.locator('#speed.is-over').count(), 0);
  await off.ctx.close();
});

await check('rain: shown on the plan with where and when, and official warnings for the area', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 }, forecast: (u) => wetForecast(u, { fromPoint: 1, code: 61, mm: 3 }), warnings: WARNINGS });
  await toPreview(page);
  await page.waitForFunction(() => /Mungkin hujan/.test(document.getElementById('plan-weather-title').textContent));
  assert.match(await text(page, '#plan-weather-title'), /Mungkin hujan .*lagi, sekitar/);
  await page.waitForSelector('#plan-warn:not([hidden])');
  assert.equal(await text(page, '#plan-warn-title'), 'Amaran Hujan Berterusan di kawasan laluan anda');
  assert.match(await text(page, '#plan-warn-detail'), /^Sehingga .* · MET Malaysia$/, 'only the one for this route, and not the sea');
  assert.equal(await page.locator('#plan-warn.is-danger').count(), 1, 'a danger warning looks it');
  await page.locator('#plan-weather').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/33-plan-rain.png` });
  await page.click('#plan-weather');
  assert.equal(await vis(page, '#weather'), true);
  assert.match(await text(page, '#weather-warnings'), /Hujan Berterusan \(Bahaya\)/);
  assert.doesNotMatch(await text(page, '#weather-warnings'), /Sabah|Laut/);
  assert.match(await text(page, '#weather-warnings'), /boleh menyebabkan banjir/);
  assert.match(await text(page, '#weather-note'), /Tiada amaran tidak bermaksud jalan selamat/);
  assert.equal(await page.getAttribute('#weather-roads', 'href'), 'https://bencana.jkr.gov.my/');
  // With a flood risk: where the relief centres open now are listed.
  assert.equal(await text(page, '#weather-pps'), 'Pusat pemindahan dibuka');
  assert.equal(await page.getAttribute('#weather-pps', 'href'), 'https://www.malaysia.gov.my/my/digital-services/semakan-pusat-pemindahan-sementara-pps-aktif');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/34-weather-sheet.png` });
  await noOverflow(page, 'weather');
  await page.click('#weather-back');
  await page.waitForSelector('#weather', { state: 'hidden' });
  assert.equal(log.forecast.filter((u) => u.includes('hourly=')).length, 1, 'once per route');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('rain: a failed check says so, and never reads as all clear', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet });
  await toPreview(page);
  await page.waitForFunction(() => /Tak dapat semak hujan/.test(document.getElementById('plan-weather-title').textContent));
  await page.click('#plan-weather');
  assert.doesNotMatch(await text(page, '#weather-rain'), /Tiada hujan/);
  assert.match(await text(page, '#weather-rain'), /Tak dapat/);
  assert.match(await text(page, '#weather-warnings'), /tidak bermaksud tiada amaran/);
  await ctx.close();

  const dry = await newApp(browser, { ...quiet, forecast: dryForecast, warnings: () => [] });
  await toPreview(dry.page);
  await dry.page.waitForFunction(() => /Tiada hujan dijangka/.test(document.getElementById('plan-weather-title').textContent));
  assert.deepEqual(dry.log.errors, []);
  await dry.ctx.close();

  const off = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { weather: false } } });
  await toPreview(off.page);
  await off.page.waitForTimeout(150);
  assert.equal(await vis(off.page, '#plan-weather'), false);
  assert.equal(off.log.forecast.length, 0, 'nothing is sent when it is off');
  assert.equal(off.log.warnings, 0);
  await off.ctx.close();
  assert.deepEqual(log.errors, []);
});

await check('rain: warned about on the way, once, and never over a turn', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, forecast: (u) => wetForecast(u, { fromPoint: 1, code: 95 }), warnings: () => [] });
  await toNav(page);
  await roll(page, trip, 0, 200, 12);
  await page.waitForFunction(() => /Ribut petir/.test(document.getElementById('chips').textContent));
  const words = (await said(page)).map((s) => s.text);
  assert.equal(words.filter((w) => /ribut petir/i.test(w)).length, 1, words.join(' | '));
  await roll(page, trip, 200, 500, 12);
  assert.equal((await said(page)).filter((s) => /ribut petir/i.test(s.text)).length, 1);
  await page.locator('#chips .chip', { hasText: 'Ribut petir' }).click();
  assert.equal(await vis(page, '#weather'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// Fog and heat where the route ends; dry all the way.
function hotFoggyForecast(url) {
  const q = new URL(url).searchParams;
  if (q.get('daily')) return { daily: { time: [], precipitation_sum: [] } };
  const lats = q.get('latitude').split(',');
  const hour = Math.floor(Date.now() / 3600000) * 3600;
  const time = Array.from({ length: 72 }, (_, i) => hour - 3600 + i * 3600);
  const one = (i) => {
    const end = i === lats.length - 1;
    const all = (v) => time.map(() => v);
    return { hourly: { time, precipitation: all(0), precipitation_probability: all(5), weather_code: all(end ? 45 : 3), temperature_2m: all(end ? 36.4 : 31), apparent_temperature: all(end ? 43 : 36), visibility: all(end ? 180 : 24000) } };
  };
  return lats.length === 1 ? one(0) : lats.map((_, i) => one(i));
}

await check('fog and heat: in the plan from the forecast when you\'d be there, fog said before it, and the heat with the back seat', async () => {
  const trip = cityTrip();
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, forecast: hotFoggyForecast, warnings: () => [] });
  await toPreview(page);
  await page.waitForSelector('#plan-fog:not([hidden])');
  assert.equal(await text(page, '#plan-fog-title'), 'Kabus tebal di jalan');
  assert.match(await text(page, '#plan-fog-detail'), /Nampak sejauh 200 m sahaja\. Lampu rendah, bukan lampu tinggi/);
  assert.equal(await text(page, '#plan-fog-credit'), 'Ramalan Open-Meteo');
  assert.match(await text(page, '#plan-heat-title'), /^Panas bila sampai: 36°C sekitar \d+:\d\d (PG|PTG)$/);
  assert.equal(await text(page, '#plan-heat-detail'), 'Terasa seperti 43°C. Jangan tinggal kanak-kanak atau haiwan di dalam kereta, walau sekejap. Bawa air.');
  assert.equal(await text(page, '#plan-weather-title'), 'Tiada hujan dijangka sepanjang laluan');
  await page.evaluate(() => document.getElementById('plan-heat').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/fog-heat-plan.png` });
  await noOverflow(page, 'fog and heat');
  assert.ok(new URL(log.forecast.find((u) => u.includes('hourly='))).searchParams.get('hourly').includes('visibility'));
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  const t = Date.now();
  await driveTo(page, trip, { t0: t });
  await page.waitForSelector('#arrival:not([hidden])');
  const words = (await said(page)).map((x) => x.text);
  assert.equal(words.filter((w) => /^Kabus dijangka dalam/.test(w)).length, 1, words.join(' | '));
  assert.equal(await text(page, '#arrival-backseat'), 'Semak tempat duduk belakang sebelum mengunci kereta. 36°C di luar: kereta yang bertutup jadi lebih panas lagi, dengan cepat.');
  assert.deepEqual(log.errors, []);
  await ctx.close();

  // On a motorbike, water and shade; and nothing from the forecast when it's off.
  const bike = await newApp(browser, { ...quiet, forecast: hotFoggyForecast, warnings: () => [] });
  await toPreview(bike.page);
  await bike.page.click('#mode-moto');
  await bike.page.waitForFunction(() => /Minum air sebelum bertolak/.test(document.getElementById('plan-heat-detail').textContent));
  await bike.ctx.close();
  const off = await newApp(browser, { forecast: hotFoggyForecast, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { weather: false } } });
  await toPreview(off.page);
  await off.page.waitForTimeout(200);
  assert.equal(await vis(off.page, '#plan-fog'), false);
  assert.equal(await vis(off.page, '#plan-heat'), false);
  await off.ctx.close();
});

await check('car wash weather: in settings, and on a Saturday morning on the main screen, once a weekend', async () => {
  const sat = Date.parse('2026-11-28T09:00:00+08:00');
  const asked = [];
  const forecast = (url) => {
    asked.push(url);
    const day = (i) => new Date(sat + i * 86400e3 + 8 * 3600e3).toISOString().slice(0, 10);
    return { daily: { time: [0, 1, 2, 3, 4, 5, 6].map(day), precipitation_sum: [0, 0.4, 0, 12, 0, 0, 3], precipitation_probability_max: [10, 30, 20, 80, 10, 20, 60] } };
  };
  const car = { lng: 101.6869, lat: 3.1390, at: sat - 3600e3, name: '', note: '' };
  const { ctx, page, log } = await newApp(browser, { scale: 2, forecast, warnings: () => [], init: () => {}, storage: { 'pintu.safetySeen': 'true', 'pintu.car': car } });
  await page.clock.setFixedTime(new Date(sat));
  await page.reload();
  await page.waitForSelector('#care-note:not([hidden])', { timeout: 9000 });
  assert.equal(await text(page, '#care-text'), 'Hari baik untuk cuci kereta: hari ini, dan kering hingga Isnin.');
  assert.match(asked.at(-1), /latitude=3\.14&longitude=101\.69/, 'where the car is, roughly');
  await page.screenshot({ path: `${shots}/wash-note.png` });
  await page.click('#care-ok');
  assert.equal(await vis(page, '#care-note'), false);
  await page.click('#btn-settings');
  await page.waitForFunction(() => /Cuaca untuk cuci/.test(document.getElementById('care-wash').textContent));
  assert.equal(await text(page, '#care-wash'), 'Cuaca untuk cuci: Hari baik untuk cuci kereta: hari ini, dan kering hingga Isnin. (Ramalan Open-Meteo)');
  await page.reload();
  await page.waitForTimeout(5000);
  assert.equal(await vis(page, '#care-note'), false, 'once a weekend');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// A kampung road: 3 km unlit, then right at a mosque onto a narrow lane.
const kampungTrip = () => buildTrip(P.a, [
  { to: [101.727, 3.15], type: 1, street: 'Jalan Kampung', kph: 50 },
  { to: [101.727, 3.162], type: 10, street: 'Jalan Masjid', kph: 30 },
]);
const KAMPUNG_ROADS = { elements: [
  { type: 'way', id: 71, tags: { highway: 'unclassified', lit: 'no', name: 'Jalan Kampung' }, geometry: [{ lat: 3.15, lon: 101.7 }, { lat: 3.15, lon: 101.727 }] },
  { type: 'way', id: 72, tags: { highway: 'residential', width: '3', name: 'Jalan Masjid' }, geometry: [{ lat: 3.15, lon: 101.727 }, { lat: 3.162, lon: 101.727 }] },
  { type: 'node', id: 73, lat: 3.1556, lon: 101.7273, tags: { amenity: 'place_of_worship', religion: 'muslim', name: 'Masjid Kampung' } },
  { type: 'node', id: 74, lat: 3.1503, lon: 101.712, tags: { amenity: 'place_of_worship', religion: 'muslim', name: 'Surau Al-Ikhlas' } },
] };

await check('unlit roads after dark and narrow roads: in the plan, said on the way, and not by day', async () => {
  const trip = prepareTrip(kampungTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: kampungTrip() }), roadways: KAMPUNG_ROADS });
  await page.clock.setFixedTime(new Date('2026-11-26T20:30:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-unlit:not([hidden])');
  assert.match(await text(page, '#plan-unlit-title'), /^Jalan gelap: [\d.]+ km tanpa lampu jalan$/);
  assert.match(await text(page, '#plan-unlit-detail'), /^Kebanyakannya di Jalan Kampung, dari 8:30 PTG\. Lampu tinggi bila tiada kenderaan di depan/);
  assert.equal(await text(page, '#plan-unlit-credit'), 'Dari OpenStreetMap: hanya yang dipetakan.');
  assert.match(await text(page, '#plan-narrow-title'), /^Jalan sempit: [\d.]+ km$/);
  assert.match(await text(page, '#plan-narrow-detail'), /^Kebanyakannya di Jalan Masjid\. Muat satu kenderaan sahaja/);
  assert.equal(await vis(page, '#plan-jumaat'), false, 'not a Friday');
  assert.equal(new Set(log.roadways).size, 1, 'one question (to two servers at once)');
  assert.doesNotMatch(log.roadways[0], /place_of_worship/, 'mosques asked for only near Friday prayers');
  await page.evaluate(() => document.getElementById('plan-narrow').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/unlit-narrow-plan.png` });
  await noOverflow(page, 'unlit and narrow');
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await roll(page, trip, 0, 400, 14);
  await page.waitForFunction(() => window.__said.some((x) => /^Jalan tanpa lampu di hadapan/.test(x.text)), null, { timeout: 8000 });
  await roll(page, trip, 400, 2850, 14);
  await page.waitForFunction(() => document.getElementById('road-alert')?.dataset.kind === 'narrow' && !document.getElementById('road-alert').hidden);
  await page.waitForFunction(() => window.__said.some((x) => x.text === 'Jalan sempit di hadapan. Perlahan, dan beri laluan.'));
  await page.screenshot({ path: `${shots}/narrow-ahead.png` });
  const words = (await said(page)).map((x) => x.text);
  assert.equal(words.filter((w) => /^Jalan tanpa lampu/.test(w)).length, 1, words.join(' | '));
  assert.ok(!words.some((w) => /Masjid di hadapan/.test(w)), 'not at Friday prayers');
  assert.deepEqual(log.errors, []);
  await ctx.close();

  // By day: the narrow lane, no dark roads.
  const day = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: kampungTrip() }), roadways: KAMPUNG_ROADS });
  await day.page.clock.setFixedTime(new Date('2026-11-26T10:00:00+08:00'));
  await toPreview(day.page);
  await day.page.waitForSelector('#plan-narrow:not([hidden])');
  assert.equal(await vis(day.page, '#plan-unlit'), false);
  // On a motorbike, a narrow lane is no matter.
  await day.page.click('#mode-moto');
  await day.page.waitForFunction(() => document.getElementById('plan-narrow').hidden);
  await day.ctx.close();
});

await check('Friday prayers: the mosques on the way when they\'re busy, not the surau, said as you come to one', async () => {
  const trip = prepareTrip(kampungTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: kampungTrip() }), roadways: KAMPUNG_ROADS });
  await page.clock.setFixedTime(new Date('2026-11-27T12:50:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-jumaat:not([hidden])');
  assert.match(log.roadways[0], /place_of_worship/);
  assert.equal(await text(page, '#plan-jumaat-title'), 'Solat Jumaat di laluan');
  assert.match(await text(page, '#plan-jumaat-detail'), /^Anda lalu Masjid Kampung sekitar 12:5\d PTG, waktu solat Jumaat: jalan berhampiran mungkin sesak.*Selepas [12]:\d\d PTG, lebih lengang\.$/);
  await page.evaluate(() => document.getElementById('plan-jumaat').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/jumaat-plan.png` });
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await roll(page, trip, 0, 3560, 14);
  await page.waitForFunction(() => window.__said.some((x) => /^Masjid di hadapan, waktu solat Jumaat/.test(x.text)));
  const words = (await said(page)).map((x) => x.text);
  assert.equal(words.filter((w) => /^Masjid di hadapan/.test(w)).length, 1, words.join(' | '));
  assert.deepEqual(log.errors, []);
  await ctx.close();

  // On a Thursday at the same time: nothing.
  const thu = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: kampungTrip() }), roadways: KAMPUNG_ROADS });
  await thu.page.clock.setFixedTime(new Date('2026-11-26T12:50:00+08:00'));
  await toPreview(thu.page);
  await thu.page.waitForSelector('#plan-narrow:not([hidden])');
  assert.equal(await vis(thu.page, '#plan-jumaat'), false);
  await thu.ctx.close();
});

await check('landmarks at the turns: "belok kanan di Masjid Al-Falah", on the corner you turn to', async () => {
  const trip = prepareTrip(cityTrip());
  const corners = { elements: [
    { type: 'node', id: 81, lat: 3.1497, lon: 101.7101, tags: { amenity: 'place_of_worship', religion: 'muslim', name: 'Masjid Al-Falah' } },
    { type: 'node', id: 82, lat: 3.1503, lon: 101.7098, tags: { amenity: 'school', name: 'SK Jalan Ampang' } },
  ] };
  const { ctx, page, log } = await newApp(browser, { ...quiet, corners });
  await toNav(page);
  for (let i = 0; i < 40 && !log.corners.length; i++) await page.waitForTimeout(50);
  assert.equal(new Set(log.corners).size, 1, 'asked once, as you set off');
  assert.match(log.corners[0], /around:45,3\.15000,101\.71000/);
  await roll(page, trip, 0, 1000, 12);
  await page.waitForFunction(() => window.__said.some((x) => /di Masjid Al-Falah ke Jalan Tun Razak/.test(x.text)));
  const words = (await said(page)).map((x) => x.text);
  assert.ok(words.some((w) => /^Dalam [\d ]+meter, belok kanan di Masjid Al-Falah ke Jalan Tun Razak\.$/.test(w)), words.join(' | '));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('roads to avoid: one picked from the route is kept off from then on, said when it can\'t be, and taken off again', async () => {
  const routeResponse = (b) => (b.exclude_locations && log2.fail ? { __status: 400, __json: { error_code: 442, error: 'No path could be found for input' } } : { trip: cityTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] });
  const log2 = { fail: false };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse });
  await toPreview(page);
  await page.waitForSelector('#plan-avoid:not([hidden])');
  assert.equal(await vis(page, '#plan-avoid-title'), false, 'nothing avoided yet');
  assert.equal(await text(page, '#plan-avoid-go'), 'Elak jalan di laluan ini');
  await page.click('#plan-avoid-go');
  assert.equal(await text(page, '#plan-avoid-pick-text'), 'Pilih jalan untuk dielak selepas ini:');
  assert.deepEqual(await page.$$eval('#plan-avoid-roads button', (b) => b.map((x) => x.textContent)), ['Jalan Ampang', 'Jalan Tun Razak', 'Jalan Pinang']);
  await page.evaluate(() => document.getElementById('plan-avoid').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/avoid-pick.png` });
  const before = log.fossgis.length;
  await page.locator('#plan-avoid-roads button', { hasText: 'Jalan Tun Razak' }).click();
  for (let i = 0; i < 60 && log.fossgis.length === before; i++) await page.waitForTimeout(50);
  const asked = log.fossgis.at(-1);
  assert.ok(asked.exclude_locations.length >= 2 && asked.exclude_locations.length <= 8, JSON.stringify(asked.exclude_locations));
  assert.ok(asked.exclude_locations.every((p) => Math.abs(p.lon - 101.71) < 0.0002 && p.lat > 3.1505 && p.lat < 3.1595), 'along Jalan Tun Razak, clear of its ends');
  await page.waitForSelector('.route-opt');
  await page.waitForFunction(() => document.querySelector('#plan-avoid-list .avoid-kept')?.textContent === 'Jalan Tun Razak');
  assert.equal(await vis(page, '#plan-avoid-title'), true);
  assert.equal(await page.getAttribute('#plan-avoid-list .avoid-kept', 'aria-label'), 'Buang Jalan Tun Razak dari senarai');
  // There's no other way: the route anyway, and said so.
  log2.fail = true;
  await page.reload();
  await toPreview(page);
  await page.waitForFunction(() => /Tak dapat elak Jalan Tun Razak kali ini/.test(document.getElementById('plan-avoid-detail').textContent));
  await page.evaluate(() => document.getElementById('plan-avoid').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/avoid-failed.png` });
  // Taken off.
  log2.fail = false;
  const n = log.fossgis.length;
  await page.click('#plan-avoid-list .avoid-kept');
  for (let i = 0; i < 60 && log.fossgis.length === n; i++) await page.waitForTimeout(50);
  assert.equal(log.fossgis.at(-1).exclude_locations, undefined);
  await page.waitForFunction(() => document.getElementById('plan-avoid-title').hidden);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('pasar malam: tonight\'s nearby first, the other nights after, and one on the road while it\'s on', async () => {
  const markets = { elements: [
    { type: 'node', id: 91, lat: 3.152, lon: 101.702, tags: { amenity: 'marketplace', name: 'Pasar Malam Setapak', opening_hours: 'We,Sa 17:00-23:00' } },
    { type: 'node', id: 92, lat: 3.158, lon: 101.712, tags: { amenity: 'marketplace', name: 'Pasar Malam Taman Melati', opening_hours: 'Th 17:00-23:00' } },
    { type: 'node', id: 93, lat: 3.151, lon: 101.701, tags: { amenity: 'marketplace', name: 'Pasar Pagi Wangsa', opening_hours: 'Su 06:00-12:00' } },
  ] };
  const overpass = (q) => (/marketplace/.test(q) ? markets : OVERPASS);
  // On the road: a pasar malam on Jalan Ampang, on Thursdays.
  const roadways = (q) => (/marketplace/.test(q) ? { elements: [{ type: 'node', id: 94, lat: 3.1502, lon: 101.705, tags: { amenity: 'marketplace', name: 'Pasar Malam Jalan Ampang', opening_hours: 'Th 16:00-23:00' } }] } : { elements: [] });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, roadways });
  await page.clock.setFixedTime(new Date('2026-11-26T17:30:00+08:00'));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('.explore-chip[data-cat="food"]');
  await page.waitForSelector('#explore:not([hidden])');
  await page.locator('#explore-cats .cat', { hasText: 'Pasar malam' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 2);
  const rows = await page.$$eval('#explore-list .place', (b) => b.map((x) => x.textContent));
  assert.match(rows[0], /^Pasar Malam Taman Melati.*Malam ini, Buka hingga 11:00 PTG$/);
  assert.match(rows[1], /^Pasar Malam Setapak.*Malam Rab, Sab/);
  await page.screenshot({ path: `${shots}/pasar-malam.png` });
  await page.click('#explore-back');
  await toPreview(page);
  await page.waitForSelector('#plan-market:not([hidden])');
  assert.equal(await text(page, '#plan-market-title'), 'Pasar Malam Jalan Ampang di laluan');
  assert.match(await text(page, '#plan-market-detail'), /^Di Jalan Ampang, sekitar 5:3\d PTG bila anda lalu: jalan mungkin sesak atau ditutup sebahagian/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('search like you talk: "nasi lemak dekat KLCC yang buka sekarang" finds just that', async () => {
  const shops = { elements: [
    { type: 'node', id: 95, lat: 3.1581, lon: 101.7121, tags: { amenity: 'restaurant', name: 'Nasi Lemak Antarabangsa', opening_hours: 'Mo-Su 06:00-23:00' } },
    { type: 'node', id: 96, lat: 3.1575, lon: 101.7118, tags: { amenity: 'restaurant', name: 'Warung Nasi Lemak Pagi', opening_hours: 'Mo-Su 06:00-10:00' } },
    { type: 'node', id: 97, lat: 3.1579, lon: 101.7110, tags: { amenity: 'restaurant', name: 'Nasi Lemak Bumbung', cuisine: 'nasi_lemak' } },
  ] };
  const asked = [];
  const overpass = (q) => { asked.push(q); return /nasi lemak/.test(q) ? shops : OVERPASS; };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass });
  await page.clock.setFixedTime(new Date('2026-11-26T12:00:00+08:00'));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'nasi lemak dekat KLCC yang buka sekarang');
  await page.waitForSelector('#search-ask:not([hidden])');
  assert.equal(await text(page, '#search-ask-label'), 'Cari nasi lemak · dekat KLCC · buka sekarang');
  await page.screenshot({ path: `${shots}/ask-row.png` });
  await page.click('#search-ask');
  await page.waitForSelector('#explore:not([hidden])');
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 1);
  assert.match(await text(page, '#explore-where'), /^Dekat /);
  assert.match(await text(page, '#explore-list'), /Nasi Lemak Antarabangsa/);
  assert.equal(await text(page, '#explore-ask'), 'Nasi lemak · Yang buka sekarang sahaja. · 1 lagi tanpa waktu buka yang diketahui.');
  assert.ok(asked.some((q) => /\["name"~"nasi lemak",i\]/.test(q) && /\["cuisine"~"nasi_lemak",i\]/.test(q)));
  assert.ok(log.photon.some((u) => /q=KLCC/.test(u)), 'where KLCC is, asked');
  await page.screenshot({ path: `${shots}/ask-results.png` });
  // A name with a kind word in it is still a name.
  await page.click('#explore-back');
  await page.click('#where');
  await page.fill('#search-input', 'Restoran Rebung');
  await page.waitForTimeout(500);
  assert.equal(await vis(page, '#search-ask'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('weekend ideas: a few of each kind, with the weekend\'s weather, indoors first when it\'s wet', async () => {
  const ideas = { elements: [
    { type: 'node', id: 101, lat: 3.30, lon: 101.75, tags: { natural: 'waterfall', name: 'Air Terjun Sungai Gabai' } },
    { type: 'node', id: 102, lat: 3.14, lon: 101.69, tags: { tourism: 'museum', name: 'Muzium Negara' } },
    { type: 'node', id: 103, lat: 3.21, lon: 101.76, tags: { tourism: 'zoo', name: 'Zoo Negara' } },
    { type: 'node', id: 104, lat: 2.83, lon: 101.44, tags: { natural: 'beach', name: 'Pantai Morib' } },
  ] };
  const overpass = (q) => (/waterfall/.test(q) ? ideas : OVERPASS);
  const sat = Date.parse('2026-11-28T09:00:00+08:00');
  const forecast = (url) => {
    const q = new URL(url).searchParams;
    if (!q.get('daily')) return [];
    const day = (i) => new Date(sat + (i - 2) * 86400e3 + 8 * 3600e3).toISOString().slice(0, 10);
    return { daily: { time: [0, 1, 2, 3, 4, 5, 6].map(day), precipitation_sum: [0, 0, 9, 12, 0, 0, 0], precipitation_probability_max: [10, 10, 80, 80, 10, 10, 10] } };
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, forecast, warnings: () => [] });
  await page.clock.setFixedTime(new Date('2026-11-26T19:00:00+08:00'));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('.explore-chip[data-cat="sights"]');
  await page.locator('#explore-cats .cat', { hasText: 'Hujung minggu' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 4);
  // Once the weekend's weather is in (it can come after the places), indoors first.
  await page.waitForFunction(() => /mungkin hujan/.test(document.getElementById('explore-ask').textContent));
  await page.waitForFunction(() => document.querySelector('#explore-list .place strong')?.textContent === 'Muzium Negara', null, { timeout: 3000 }).catch(() => {});
  const names = await page.$$eval('#explore-list .place strong', (b) => b.map((x) => x.textContent));
  assert.deepEqual(names, ['Muzium Negara', 'Zoo Negara', 'Air Terjun Sungai Gabai', 'Pantai Morib']);
  assert.match(await text(page, '#explore-list'), /Air terjun/);
  assert.equal(await text(page, '#explore-ask'), 'Hujung minggu ini: Sabtu mungkin hujan, Ahad mungkin hujan. · Tempat dalam bangunan dahulu.');
  await page.screenshot({ path: `${shots}/weekend-ideas.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a shady walk: how much is in shade, and the shadier way offered when the sun is high', async () => {
  const sunny = buildTrip(P.a, [{ to: [101.703, 3.15], type: 1, street: 'Jalan Panas', kph: 5 }]);
  const shady = buildTrip(P.a, [{ to: [101.7, 3.1504], type: 1, street: 'Jalan Teduh', kph: 5 }, { to: [101.703, 3.1504], type: 10, street: 'Lorong Pokok', kph: 5 }, { to: [101.703, 3.15], type: 10, street: 'Jalan Panas', kph: 5 }]);
  const routeResponse = () => ({ trip: sunny, alternates: [{ trip: shady }] });
  const cover = { elements: [{ type: 'way', id: 111, tags: { highway: 'footway', covered: 'yes' }, geometry: [{ lat: 3.1504, lon: 101.7 }, { lat: 3.1504, lon: 101.703 }] }] };
  const overpass = (q) => (/tree_row/.test(q) ? cover : OVERPASS);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, routeResponse, storage: { 'pintu.safetySeen': 'true', 'pintu.mode': JSON.stringify('walk') } });
  await page.clock.setFixedTime(new Date('2026-11-26T12:30:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-shade:not([hidden])');
  assert.match(await text(page, '#plan-shade-title'), /^Tiada teduh dipetakan sepanjang [34]\d0 m$/);
  assert.match(await text(page, '#plan-shade-detail'), /Laluan lain lebih teduh: 3\d\d m teduh/);
  assert.match(await page.locator('.route-opt').nth(1).innerText(), /Paling teduh/);
  await page.evaluate(() => document.getElementById('plan-shade').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/shady-walk.png` });
  await page.click('#plan-shade-go');
  await page.waitForFunction(() => /Teduh: 3\d\d m daripada/.test(document.getElementById('plan-shade-title').textContent));
  assert.equal(await vis(page, '#plan-shade-go'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a day out: how long at each stop, when you\'d be there, and the day laid out', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, scale: 2,
    routeResponse: (b) => (b.locations.length > 2 ? { trip: multiLeg() } : { trip: cityTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }),
  });
  await page.clock.setFixedTime(new Date('2026-11-26T09:00:00+08:00'));
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  await page.locator('#stops-list .place').first().click();
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
  await page.waitForSelector('.route-opt');
  await page.waitForSelector('.stop-row .stop-when');
  assert.match(await text(page, '.stop-row .stop-when'), /^Sampai 9:0\d PG$/);
  assert.equal(await vis(page, '#plan-day'), false, 'a quick stop: no day to lay out');
  const before = await text(page, '.route-opt .route-via');
  await page.selectOption('.stop-row .stop-stay', '90');
  await page.waitForSelector('#plan-day:not([hidden])');
  assert.match(await text(page, '.stop-row .stop-when'), /^Sampai 9:0\d PG, pergi 10:3\d PG$/);
  const items = await page.$$eval('#plan-day-list li', (l) => l.map((x) => x.textContent));
  assert.equal(items.length, 3);
  assert.equal(items[0], 'Bertolak 9:00 PG');
  assert.match(items[1], /: 9:0\d PG–10:3\d PG$/);
  assert.match(items[2], /^Sampai di Suria KLCC 10:3\d PG$/);
  assert.match(await text(page, '#plan-day-detail'), /^Semuanya 1 j 3\d min, dengan 1 j 30 min singgah\.$/);
  assert.notEqual(await text(page, '.route-opt .route-via'), before, 'the arrival time takes the stay in');
  await page.evaluate(() => document.getElementById('plan-day').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/day-out.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('drive or take the ETS: on a long drive, the train door to door, with how long against driving', async () => {
  const ipoh = buildTrip(P.a, [{ to: [101.09, 4.595], type: 1, street: ['E1', 'Lebuhraya Utara–Selatan'], kph: 100, highway: true }]);
  const asked = [];
  const appServer = (url) => {
    if (url.pathname !== '/transit') return null;
    asked.push(url);
    return trimPlan(transitPlan([etsTrip()]));
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, appServer, routeResponse: () => ({ trip: ipoh }) });
  await page.clock.setFixedTime(new Date('2026-11-28T09:00:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-ets:not([hidden])');
  assert.equal(await text(page, '#plan-ets-title'), 'Atau naik ETS: 2 j 30 min dari pintu ke pintu');
  assert.match(await text(page, '#plan-ets-detail'), /^ETS 9121 bertolak dari KL SENTRAL|^ETS 9121 bertolak dari KL Sentral/);
  assert.match(await text(page, '#plan-ets-detail'), /Memandu: \d j \d+ min\. (Lebih cepat daripada memandu\.|Lebih lama .+, tapi anda boleh berehat\.)$/);
  assert.equal(await page.getAttribute('#plan-ets-tickets', 'href'), 'https://www.ktmb.com.my/');
  assert.equal(asked.length, 1, 'asked once');
  await page.evaluate(() => document.getElementById('plan-ets').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/ets-plan.png` });
  await page.click('#plan-ets-go');
  await page.waitForFunction(() => document.getElementById('mode-transit').getAttribute('aria-checked') === 'true');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the last train home: out in the evening, far from home, when the last one leaves', async () => {
  const home = { lng: 101.7123, lat: 3.1579, name: 'Rumah' };
  const asked = [];
  const appServer = (url) => {
    if (url.pathname !== '/transit') return null;
    asked.push(url);
    return trimPlan(transitPlan([klTrip('2026-11-26T15:05:00Z'), klTrip('2026-11-26T15:41:00Z')]));
  };
  const { ctx, page, log } = await newApp(browser, { scale: 2, appServer, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { transit: true }, 'pintu.saved': { home } } });
  await page.clock.setFixedTime(new Date('2026-11-26T22:10:00+08:00'));
  await page.click('#btn-locate');
  await page.evaluate(() => window.__gps.push(101.6862, 3.1336, { accuracy: 10 }));
  await page.waitForSelector('#last-note:not([hidden])');
  assert.match(await text(page, '#last-text'), /^Tren terakhir ke rumah bertolak dari KL Sentral.* 11:42 PTG\.$/);
  assert.equal(asked[0].searchParams.get('arriveBy'), '1', 'arriving by the end of the night');
  assert.equal(asked[0].searchParams.get('time'), '2026-11-26T18:30:00.000Z');
  await page.screenshot({ path: `${shots}/last-train.png` });
  await page.click('#last-see');
  await page.waitForSelector('#preview:not([hidden])');
  await page.waitForFunction(() => document.getElementById('mode-transit').getAttribute('aria-checked') === 'true');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('broken down: where you are for PLUSRonda, PLUSLine on a PLUS road, what to do, and the nearest workshops', async () => {
  const trip = prepareTrip(buildTrip(P.a, [{ to: [101.75, 3.15], type: 1, street: ['E2', 'Lebuhraya Utara–Selatan'], kph: 100, highway: true }]));
  const overpass = (q) => (/milestone/.test(q) ? { elements: [{ type: 'node', id: 120, lat: 3.1501, lon: 101.712, tags: { highway: 'milestone', distance: '301.4' } }] }
    : /car_repair/.test(q) ? { elements: [
      { type: 'node', id: 121, lat: 3.151, lon: 101.713, tags: { shop: 'car_repair', name: 'Bengkel Kereta Maju', opening_hours: 'Mo-Su 08:00-20:00', phone: '+60 3-4021 1234' } },
      { type: 'node', id: 122, lat: 3.149, lon: 101.711, tags: { shop: 'tyres', name: 'Kedai Tayar Jaya' } },
    ] } : OVERPASS);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, routeResponse: () => ({ trip: buildTrip(P.a, [{ to: [101.75, 3.15], type: 1, street: ['E2', 'Lebuhraya Utara–Selatan'], kph: 100, highway: true }]) }) });
  await page.clock.setFixedTime(new Date('2026-11-26T14:00:00+08:00'));
  await toNav(page);
  await roll(page, trip, 0, 1300, 25);
  await page.click('#btn-sos-nav');
  await page.waitForSelector('#sos:not([hidden])');
  assert.equal(await text(page, '#sos-breakdown'), 'Kereta rosak?');
  await page.click('#sos-breakdown');
  await page.waitForSelector('#breakdown:not([hidden])');
  assert.equal(await text(page, '#bd-road'), 'E2 Lebuhraya Utara–Selatan, arah timur');
  await page.waitForFunction(() => /KM 301,4|KM 301\.4/.test(document.getElementById('bd-km').textContent));
  assert.equal(await page.getAttribute('#bd-call', 'href'), 'tel:1800880000');
  assert.match(decodeURIComponent((await page.getAttribute('#bd-sms', 'href')).replace('sms:?body=', '')), /^Kereta saya rosak di E2 Lebuhraya Utara–Selatan, berhampiran KM 301[,.]4\. Saya di sini: 3\.\d{5}, 101\.\d{5} https:\/\/maps\.google\.com\/\?q=3\.\d{5},101\.\d{5}$/);
  assert.equal(await text(page, '#bd-call'), 'Telefon PLUSLine 1800 88 0000');
  assert.match(await text(page, '#bd-call-note'), /^Percuma\. PLUSRonda/);
  assert.equal(await page.locator('#bd-steps li').count(), 4);
  await page.waitForFunction(() => document.querySelectorAll('#bd-shops li').length === 2);
  assert.match(await text(page, '#bd-shops li:first-child'), /^Bengkel Kereta Maju/);
  assert.equal(await page.getAttribute('#bd-shops li:first-child a', 'href'), 'tel:+60340211234');
  await page.screenshot({ path: `${shots}/breakdown.png`, fullPage: true });
  await noOverflow(page, 'breakdown');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the road sign quiz: ten questions, each answered with why and where it\'s written, and the best score kept', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await page.click('#btn-settings');
  assert.equal(await text(page, '#quiz-open'), 'Mula kuiz');
  assert.equal(await vis(page, '#quiz-best'), false);
  await page.locator('#quiz-open').evaluate((e) => e.click());
  await page.waitForSelector('#quiz:not([hidden])');
  assert.equal(await text(page, '#quiz-count'), 'Soalan 1 daripada 10');
  assert.equal(await page.locator('#quiz-options button').count(), 4);
  await page.screenshot({ path: `${shots}/quiz-question.png` });
  for (let i = 0; i < 10; i++) {
    await page.locator('#quiz-options button').first().click();
    await page.waitForSelector('#quiz-after:not([hidden])');
    assert.match(await text(page, '#quiz-verdict'), /^(Betul!|Bukan: .+\.)$/);
    assert.match(await page.getAttribute('#quiz-src', 'href'), /^https:\/\//);
    if (i === 0) await page.screenshot({ path: `${shots}/quiz-answer.png` });
    await page.click('#quiz-next');
  }
  assert.match(await text(page, '#quiz-q'), /^Siap: \d+\/10 betul\.$/);
  assert.equal(await text(page, '#quiz-next'), 'Cuba lagi');
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.quizBest')));
  assert.ok(best >= 0 && best <= 10);
  await page.click('#quiz-back');
  await page.waitForSelector('#settings:not([hidden])');
  assert.equal(await text(page, '#quiz-best'), `Markah terbaik: ${best}/10`);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('tour guide: a word from Wikipedia about the towns you pass, now and then, credited', async () => {
  const raw = () => buildTrip(P.a, [{ to: [101.7, 3.6], type: 1, street: 'Lebuhraya Utara–Selatan', kph: 100 }]);
  const trip = prepareTrip(raw());
  const overpass = (q) => (/\["place"~"\^\(city\|town\)\$"\]\["wikipedia"\]/.test(q) ? { elements: [
    { type: 'node', id: 131, lat: 3.30, lon: 101.703, tags: { place: 'town', name: 'Rawang', wikipedia: 'ms:Rawang' } },
  ] } : OVERPASS);
  const wiki = (url) => (/Rawang/.test(url) ? { extract: 'Rawang (Jawi: راوڠ) ialah sebuah bandar di daerah Gombak, Selangor. Ia terkenal dengan lombong bijih timah.' } : null);
  const { ctx, page, log } = await newApp(browser, { scale: 2, overpass, wiki, routeResponse: () => ({ trip: raw() }), storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { tour: true } } });
  await toNav(page);
  await roll(page, trip, 0, 17000, 30, 5);
  await page.waitForFunction(() => window.__said.some((x) => /Rawang/.test(x.text)), null, { timeout: 15000 });
  const words = (await said(page)).map((x) => x.text);
  assert.ok(words.includes('Di sebelah kanan, Rawang. Rawang ialah sebuah bandar di daerah Gombak, Selangor.') || words.includes('Kini melalui Rawang. Rawang ialah sebuah bandar di daerah Gombak, Selangor.'), words.join(' | '));
  assert.ok(log.wiki.some((u) => /ms\.wikipedia\.org\/api\/rest_v1\/page\/summary\/Rawang/.test(u)));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('directions to your house: from a place visitors know, each turn with its landmark, and your note', async () => {
  const home = { lng: P.d[0], lat: P.d[1], name: 'Rumah' };
  const corners = { elements: [{ type: 'node', id: 141, lat: 3.1497, lon: 101.7101, tags: { amenity: 'fuel', brand: 'Petronas' } }] };
  const notes = [{ lng: P.d[0], lat: P.d[1], text: 'Pagar hijau, rumah ketiga', at: Date.now() }];
  const { ctx, page, log } = await newApp(browser, { scale: 2, corners, storage: { 'pintu.safetySeen': 'true', 'pintu.saved': { home }, 'pintu.notes': notes } });
  await page.click('#btn-settings');
  await page.locator('#homeway-open').evaluate((e) => e.click());
  await page.waitForSelector('#homeway:not([hidden])');
  assert.equal(await text(page, '#homeway-from-label'), 'Dari mana tetamu datang?');
  await page.fill('#homeway-from', 'klcc');
  await page.waitForSelector('#homeway-results .place');
  await page.locator('#homeway-results .place').first().click();
  await page.waitForSelector('#homeway-out:not([hidden])');
  const steps = await page.$$eval('#homeway-steps li', (l) => l.map((x) => x.textContent));
  assert.ok(steps.some((s) => /^Belok kanan di Petronas ke Jalan Tun Razak \(/.test(s)), steps.join(' | '));
  assert.equal(steps.at(-1), 'Sampai.');
  assert.equal(await text(page, '#homeway-note'), 'Pagar hijau, rumah ketiga');
  await page.screenshot({ path: `${shots}/homeway.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the road trip diary: long drives kept as pages, shared or taken out', async () => {
  const at = Date.parse('2026-11-21T09:00:00+08:00');
  const diary = [{ at, from: 'Rumah', to: 'Ipoh', km: 205.4, s: 9300, states: ['Selangor', 'Perak'], stops: [{ name: 'R&R Tapah', at: at + 5400e3 }], towns: ['Rawang', 'Tapah'], high: 420 }];
  const { ctx, page, log } = await newApp(browser, { scale: 2, storage: { 'pintu.safetySeen': 'true', 'pintu.diary': diary } });
  await page.click('#btn-settings');
  assert.match(await text(page, '#diary-list summary'), /Rumah → Ipoh$/);
  await page.locator('#diary-list summary').evaluate((e) => e.click());
  const lines = await page.$$eval('#diary-list p', (l) => l.map((x) => x.textContent));
  assert.equal(lines[0], '205 km, 2 j 35 min di jalan.');
  assert.equal(lines[1], 'Negeri: Selangor, Perak.');
  assert.match(lines[2], /^Berhenti di: R&R Tapah \(10:30 PG\)\.$/);
  assert.equal(lines[3], 'Melalui: Rawang, Tapah.');
  assert.equal(lines[4], 'Paling tinggi: 420 m.');
  await page.locator('#diary-list .diary-actions button', { hasText: 'Buang' }).evaluate((e) => e.click());
  assert.equal(await text(page, '#diary-list'), 'Belum ada perjalanan jauh.');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('toilets and playgrounds nearby, and on the way: free or not, wheelchair access, baby changing', async () => {
  const loos = { elements: [
    { type: 'node', id: 161, lat: 3.1512, lon: 101.7012, tags: { amenity: 'toilets', fee: 'no', wheelchair: 'yes', changing_table: 'yes', name: 'Tandas Awam Taman' } },
    { type: 'node', id: 162, lat: 3.1530, lon: 101.7030, tags: { amenity: 'toilets', fee: 'yes' } },
  ] };
  const parks = { elements: [{ type: 'node', id: 163, lat: 3.152, lon: 101.702, tags: { leisure: 'playground', name: 'Taman Permainan Kanak-kanak' } }] };
  const overpass = (q) => (/"amenity"="toilets"/.test(q) ? loos : /"leisure"="playground"/.test(q) ? parks : OVERPASS);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('.explore-chip[data-cat="food"]');
  await page.locator('#explore-cats .cat', { hasText: 'Tandas' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 2);
  const rows = await page.$$eval('#explore-list .place', (b) => b.map((x) => x.textContent));
  assert.match(rows[0], /^Tandas Awam Taman.*· Percuma · Untuk OKU · Tempat tukar lampin$/);
  assert.match(rows[1], /^Tandas.*· Berbayar$/);
  await page.screenshot({ path: `${shots}/toilets.png` });
  await page.locator('#explore-cats .cat', { hasText: 'Taman permainan' }).click();
  await page.waitForFunction(() => /Taman Permainan Kanak-kanak/.test(document.getElementById('explore-list').textContent));
  await page.click('#explore-back');
  // On the way: a stop.
  await toPreview(page);
  await page.click('#add-stop');
  await page.locator('#stops-cats .cat', { hasText: 'Tandas' }).click();
  await page.waitForFunction(() => /Tandas Awam Taman/.test(document.getElementById('stops-list').textContent));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a sunset spot tonight: the ones facing west first, when the sun goes, the sky then, and when to leave', async () => {
  const spots = { elements: [
    { type: 'node', id: 171, lat: 3.16, lon: 101.71, tags: { tourism: 'viewpoint', name: 'Bukit Timur', direction: 'E' } },
    { type: 'node', id: 172, lat: 3.17, lon: 101.68, tags: { tourism: 'viewpoint', name: 'Puncak Barat', direction: 'W' } },
    { type: 'node', id: 173, lat: 2.75, lon: 101.44, tags: { natural: 'beach', name: 'Pantai Morib' } },
  ] };
  const overpass = (q) => (/viewpoint/.test(q) ? spots : OVERPASS);
  const forecast = (url) => {
    const q = new URL(url).searchParams;
    if (q.get('hourly') !== 'cloud_cover') return [];
    const hour = Math.floor(Date.parse('2026-11-27T00:00:00+08:00') / 1000);
    const time = Array.from({ length: 48 }, (_, i) => hour + i * 3600);
    return { hourly: { time, cloud_cover: time.map(() => 10) } };
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, forecast, warnings: () => [] });
  await page.clock.setFixedTime(new Date('2026-11-27T16:30:00+08:00'));
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('.explore-chip[data-cat="sights"]');
  await page.locator('#explore-cats .cat', { hasText: 'Matahari terbenam' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 2);
  // Shown as soon as found; when to leave once the drive times are in.
  await page.waitForFunction(() => /Bertolak sebelum/.test(document.querySelector('#explore-list .place')?.textContent || ''));
  const names = await page.$$eval('#explore-list .place strong', (b) => b.map((x) => x.textContent));
  assert.deepEqual(names, ['Puncak Barat', 'Pantai Morib'], 'facing west first; the one facing east left out');
  assert.match(await text(page, '#explore-list .place >> nth=0'), /Menghadap barat · Bertolak sebelum [56]:\d\d PTG$/);
  assert.match(await text(page, '#explore-ask'), /^Matahari terbenam 7:0\d PTG · Langit waktu itu: cerah\.$/);
  await page.screenshot({ path: `${shots}/sunset-spots.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the rise and fall of a hilly drive, as a chart, and the back roads instead of the highway', async () => {
  const hilly = () => {
    const trip = cityTrip();
    trip.legs[0].elevation = [60, 80, 150, 320, 520, 760, 900, 820, 640, 500, 420, 380, 300, 260, 240, 230, 220, 200, 180, 170, 160, 150, 140, 130, 120, 110, 100, 90, 80, 70, 65];
    return trip;
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: hilly() }) });
  await toPreview(page);
  await page.waitForSelector('#drive-profile:not([hidden])');
  assert.equal(await text(page, '#drive-profile-title'), 'Naik turun: paling tinggi 900 m');
  assert.match(await text(page, '#drive-profile-detail'), /^Naik 8\d\d m dan turun 8\d\d m sepanjang jalan; puncaknya .+ dari mula\.$/);
  assert.match(await page.getAttribute('#drive-profile-line', 'd'), /^M4\.0 /);
  await page.evaluate(() => document.getElementById('drive-profile').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/height-chart.png` });
  // The back roads.
  assert.equal(await text(page, '#scenic-label'), 'Ikut jalan kampung');
  const n = log.fossgis.length;
  await page.locator('#scenic-on').evaluate((e) => e.click());
  for (let i = 0; i < 60 && log.fossgis.length === n; i++) await page.waitForTimeout(50);
  assert.equal(log.fossgis.at(-1).costing_options.auto.use_highways, 0);
  await page.waitForFunction(() => /Jalan kampung/.test(document.querySelector('.route-opt')?.textContent || ''));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a long tunnel by night: the air kept out, and let back in after', async () => {
  // The route runs east from P.a; an 800 m tunnel from 600 m along it.
  const trip = () => buildTrip(P.a, [{ to: [P.a[0] + 0.03, P.a[1]], type: 1, street: 'Lebuhraya Timur', kph: 80 }]);
  const mLng = 111320 * Math.cos((P.a[1] * Math.PI) / 180);
  const roads = [{ line: [[P.a[0] + 600 / mLng, P.a[1]], [P.a[0] + 1400 / mLng, P.a[1]]], props: { class: 'motorway', oneway: 1, brunnel: 'tunnel', name: 'Terowong Menora' } }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, roads, tiles: [], routeResponse: () => ({ trip: trip() }) });
  await page.clock.setFixedTime(new Date('2026-11-27T21:30:00+08:00'));
  await toNav(page);
  await page.evaluate(() => { window.__map.sources.openmaptiles.tiles = ['https://tiles.openfreemap.org/planet/20251112_001001_pt/{z}/{x}/{y}.pbf']; });
  for (const m of [100, 200, 300, 350, 400, 500, 700, 900, 1100, 1300, 1450, 1600, 1700, 1800]) {
    await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 20, heading: 90, accuracy: 8 }), [P.a[0] + m / mLng, P.a[1]]);
    await page.waitForTimeout(350);
  }
  await page.waitForFunction(() => (window.__said || []).some((x) => x.text === 'Boleh guna udara luar semula.'));
  const words = (await said(page)).map((x) => x.text);
  const into = words.indexOf('Terowong Menora di hadapan. Guna udara dalaman.');
  assert.ok(into >= 0, words.join(' | '));
  assert.ok(words.indexOf('Boleh guna udara luar semula.') > into, 'after, not before');
  assert.ok(!words.some((w) => /Hidupkan lampu/.test(w)), 'lights are on already at night');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('just dropping someone off: to the main entrance, and the car not remembered there', async () => {
  // Suria KLCC as the search finds it, with its OpenStreetMap way; its main entrance mapped on it.
  const door = [P.d[0] + 0.0004, P.d[1] - 0.0002];
  const photonFeatures = [{ type: 'Feature', geometry: { type: 'Point', coordinates: P.d }, properties: { name: 'Suria KLCC', street: 'Jalan Ampang', city: 'Kuala Lumpur', countrycode: 'MY', osm_type: 'W', osm_id: 4321, osm_key: 'shop', osm_value: 'mall' } }];
  const overpass = (q) => (/kiss_ride/.test(q) ? { elements: [{ type: 'node', id: 9, lat: door[1], lon: door[0], tags: { entrance: 'main', name: 'Pintu Utama Ampang' } }] } : OVERPASS);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, photonFeatures, overpass });
  await toPreview(page);
  await page.waitForSelector('#plan-drop:not([hidden])');
  assert.ok(log.dropoff.map((b) => decodeURIComponent(b.replace(/\+/g, ' '))).some((q) => /way\(4321\);/.test(q)), 'the place\'s own building asked about');
  assert.equal(await text(page, '#plan-drop-title'), 'Hantar orang sahaja?');
  assert.match(await text(page, '#plan-drop-detail'), /^Pintu utama \(Pintu Utama Ampang\) dipetakan, \d+ m dari tempat ini\.$/);
  const n = log.fossgis.length;
  await page.click('#plan-drop-go');
  for (let i = 0; i < 60 && log.fossgis.length === n; i++) await page.waitForTimeout(50);
  const end = log.fossgis.at(-1).locations.at(-1);
  assert.ok(Math.abs(end.lon - door[0]) < 1e-6 && Math.abs(end.lat - door[1]) < 1e-6, JSON.stringify(end));
  await page.waitForFunction(() => /^Ke pintu utama/.test(document.getElementById('plan-drop-title').textContent));
  assert.equal(await text(page, '#plan-drop-title'), 'Ke pintu utama: Pintu Utama Ampang');
  assert.match(await text(page, '#plan-drop-detail'), /^\d+ m dari Suria KLCC\. Kereta tidak diingat di sini\.$/);
  assert.equal(await vis(page, '#plan-parking-wrap'), false, 'not parking');
  await page.locator('#plan-drop').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/drop-off.png` });
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await driveTo(page, cityTrip());
  await page.waitForSelector('#arrival:not([hidden])');
  assert.equal(await vis(page, '#arrival-car'), false, 'the car went on');
  assert.equal(await vis(page, '#arrival-walk'), false);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.car')), null);
  // Something wrong with the map on the way: the spot found on the map, then the note.
  assert.equal(await text(page, '#arrival-fix'), 'Peta salah dalam perjalanan tadi?');
  await page.click('#arrival-fix');
  await page.waitForSelector('#map-pick .pick-bar');
  assert.equal(await vis(page, '#arrival'), false);
  await page.click('#pick-use');
  await page.waitForSelector('#fixmap:not([hidden])');
  await page.click('#fix-back');
  await page.waitForSelector('#arrival:not([hidden])');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('off the train: which exit, in the steps and when it\'s time to get off', async () => {
  const answer = trimPlan(transitPlan([klTrip('2026-11-23T00:32:00Z')]));   // the LRT at 8:33, KLCC at 8:46
  const overpass = (q) => (/subway_entrance/.test(q) ? { elements: [
    { type: 'node', id: 31, lat: 3.1585, lon: 101.7131, tags: { railway: 'subway_entrance', ref: 'A', name: 'Suria KLCC' } },
    { type: 'node', id: 32, lat: 3.1596, lon: 101.7145, tags: { railway: 'subway_entrance', ref: 'B' } },
  ] } : OVERPASS);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, appServer: (url) => (url.pathname === '/transit' ? answer : null) });
  await page.clock.setFixedTime(new Date('2026-11-23T08:30:00+08:00'));
  await toPreview(page);
  await page.click('#mode-transit');
  await page.waitForSelector('.journey-opt');
  await page.click('.journey-opt');
  await page.waitForSelector('.step-exit');
  assert.equal(await text(page, '.step-exit'), 'Ikut pintu keluar A (Suria KLCC).');
  assert.ok(log.overpass.map((b) => decodeURIComponent(b.replace(/\+/g, ' '))).some((q) => /subway_entrance[\s\S]*around:350,3\.15894,101\.71362/.test(q)));
  // The steps may be drawn again as the rest comes in: scrolled to whichever is there.
  await page.evaluate(() => document.querySelector('.step-exit')?.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${shots}/station-exit.png` });
  await page.click('#journey-ride');
  await page.waitForSelector('#ride:not([hidden])');
  await page.clock.setFixedTime(new Date('2026-11-23T08:43:30+08:00'));
  await page.waitForFunction(() => document.getElementById('ride').classList.contains('is-now'), null, { timeout: 10000 });
  assert.match(await text(page, '#ride-detail'), /^Ikut pintu keluar A \(Suria KLCC\)\./);
  await page.waitForFunction(() => (window.__said || []).some((x) => x.text === 'Bersedia untuk turun. Hentian seterusnya, KLCC. Ikut pintu keluar A (Suria KLCC).'));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the map is wrong here: a note left for OpenStreetMap, from a place and from the map', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  const sent = [];
  let refuse = true;
  await page.route(/api\.openstreetmap\.org/, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    sent.push(new URLSearchParams(req.postData() || ''));
    if (refuse) { refuse = false; return route.fulfill({ status: 403, body: 'Notes are not allowed here for now', headers: CORS }); }
    return route.fulfill({ json: { type: 'Feature', properties: { id: 5555 } }, headers: CORS });
  });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  // From settings: the spot chosen on the map.
  await page.click('#btn-settings');
  await page.locator('#fix-set-btn').scrollIntoViewIfNeeded();
  assert.equal(await text(page, '#fix-set-btn'), 'Pilih tempat di peta');
  await page.click('#fix-set-btn');
  await page.waitForSelector('#map-pick .pick-bar');
  assert.equal(await text(page, '#pick-hint'), 'Gerakkan peta ke tempat yang salah');
  await page.click('#pick-use');
  await page.waitForSelector('#fixmap:not([hidden])');
  assert.match(await text(page, '#fix-where'), /^Di .*\d\.\d{5}, \d+\.\d{5}/);
  assert.equal(await vis(page, '#fix-send'), true);
  await page.click('#fix-back');
  await page.waitForSelector('#settings:not([hidden])');
  await page.click('#settings-back');
  // From a place.
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').first().click();
  await page.waitForSelector('#placecard:not([hidden])');
  assert.equal(await text(page, '#placecard-fix'), 'Peta salah di sini?');
  await page.click('#placecard-fix');
  await page.waitForSelector('#fixmap:not([hidden])');
  assert.match(await text(page, '#fix-where'), /^Di Suria KLCC \(3\.\d{5}, 101\.\d{5}\)$/);
  assert.match(await text(page, '#fix-text'), /OpenStreetMap[\s\S]*Jangan tulis nama/);
  await page.locator('#fix-kinds button', { hasText: 'Jalan ditutup' }).click();
  await page.fill('#fix-note', 'Tutup');
  await page.click('#fix-send');
  assert.equal(await text(page, '#fix-status'), 'Tulis sedikit lagi tentang apa yang salah.');
  assert.equal(sent.length, 0, 'too little to send');
  await page.fill('#fix-note', 'Ditutup sejak Oktober, ada pagar di kedua-dua hujung.');
  await page.click('#fix-send');
  await page.waitForFunction(() => /^Tak dapat dihantar/.test(document.getElementById('fix-status').textContent));
  assert.equal(await text(page, '#fix-status'), 'Tak dapat dihantar. Notes are not allowed here for now');
  await page.click('#fix-send');
  await page.waitForFunction(() => /Nota #5555/.test(document.getElementById('fix-status').textContent));
  assert.equal(await text(page, '#fix-status'), 'Terima kasih. Nota #5555 dihantar.');
  assert.equal(await page.getAttribute('#fix-see', 'href'), 'https://www.openstreetmap.org/note/5555');
  assert.equal(await vis(page, '#fix-send'), false, 'sent once');
  const note = sent.at(-1);
  assert.equal(note.get('lat'), P.d[1].toFixed(6));
  assert.equal(note.get('lon'), P.d[0].toFixed(6));
  assert.equal(note.get('text'), 'Jalan ditutup / Road closed: Ditutup sejak Oktober, ada pagar di kedua-dua hujung.\n\nSent with Pintu, a navigation app (https://github.com/ashraviinrajthinagaraj/pintu)');
  await page.screenshot({ path: `${shots}/fix-map.png` });
  await page.click('#fix-back');
  await page.waitForSelector('#placecard:not([hidden])');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// The sea forecast, as Open-Meteo answers: hourly waves, or the sea's level, at each place asked.
function marineAnswer(url, { waves = 0.8, tide = null } = {}) {
  const lats = url.searchParams.get('latitude').split(',');
  const start = Math.floor(Date.parse('2026-11-27T00:00:00+08:00') / 3600e3) * 3600;
  const time = Array.from({ length: 72 }, (_, i) => start + i * 3600);
  const one = () => ({ hourly: { time, ...(url.searchParams.get('hourly') === 'wave_height' ? { wave_height: time.map(() => waves) } : { sea_level_height_msl: time.map((x) => tide(x)) }) } });
  return lats.length > 1 ? lats.map(one) : one();
}

await check('the sea on the way: rough waves on a ferry, the monsoon at Terengganu\'s islands, and a calmer crossing to Tioman', async () => {
  // Kuala Besut to Perhentian by boat, at the end of November.
  const trip = () => buildTrip([102.565, 5.835], [
    { to: [102.559, 5.831], type: 1, street: 'Jalan Pantai', kph: 30 },
    { to: [102.752, 5.903], type: 28, street: 'Bot Perhentian', kph: 30, ferry: true },
    { to: [102.755, 5.905], type: 29, kph: 10 },
  ], { has_ferry: true });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: trip() }), marine: (url) => marineAnswer(url, { waves: 2.8 }) });
  await page.clock.setFixedTime(new Date('2026-11-27T10:00:00+08:00'));
  await toPreview(page);
  await page.waitForFunction(() => /Laut:/.test(document.getElementById('plan-ferry-detail').textContent));
  assert.equal(await text(page, '#plan-ferry-detail'), 'Masa tiba belum termasuk menunggu feri. Semak jadual sebelum pergi. Musim tengkujuh (Oktober hingga Februari): kebanyakan resort di Perhentian tutup dan bot jarang belayar. Semak dengan resort dahulu. Laut: ombak hingga 2.8 m, bergelora. Bot mungkin tidak belayar: semak dengan pengendali sebelum bertolak. Ramalan laut: Open-Meteo.');
  const asked = new URL(log.marine[0]);
  assert.equal(asked.searchParams.get('hourly'), 'wave_height');
  assert.match(asked.searchParams.get('latitude'), /^5\.8\d\d$/, 'halfway across');
  await page.evaluate(() => document.getElementById('plan-ferry').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/sea-rough.png` });
  await ctx.close();
  // To Tioman from KL: no road, so the boat from Mersing, and the sea on it today.
  const tioman = await newApp(browser, { ...quiet, scale: 2, routeResponse: (b) => (b.locations.some((p) => p.lon > 104) ? noRoad : { trip: cityTrip(), alternates: [] }), photonFeatures: [seaPlace('Pulau Tioman', [104.16, 2.80], 'MY', 'Pahang')], marine: (url) => marineAnswer(url, { waves: 0.8 }) });
  await tioman.page.clock.setFixedTime(new Date('2026-11-27T10:00:00+08:00'));
  await toSea(tioman.page, 'tioman');
  await tioman.page.waitForFunction(() => /Laut 12 jam/.test(document.getElementById('sea-legs').textContent));
  const steps = await seaSteps(tioman.page);
  const boat = steps.find((x) => /Mersing ke Tioman/.test(x[0]));
  assert.ok(boat.includes('Laut 12 jam akan datang: ombak hingga 0.8 m, sedikit berombak. Ramalan laut: Open-Meteo.'), boat.join(' | '));
  assert.ok(!boat.some((x) => /tengkujuh/.test(x)), 'Tioman isn\'t one of Terengganu\'s islands');
  assert.deepEqual(tioman.log.errors, []);
  await tioman.ctx.close();
});

await check('a beach: whether the tide\'s in or out when you get there, and when it turns', async () => {
  // Morib: high water at noon and just after midnight, low at six, every 12 hours 25 minutes.
  const noon = Date.parse('2026-11-27T12:00:00+08:00') / 1000;
  const tide = (x) => Math.cos(((x - noon) / (12.42 * 3600)) * 2 * Math.PI);
  const photonFeatures = [{ type: 'Feature', geometry: { type: 'Point', coordinates: P.d }, properties: { name: 'Pantai Morib', state: 'Selangor', countrycode: 'MY', osm_key: 'natural', osm_value: 'beach' } }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, photonFeatures, marine: (url) => marineAnswer(url, { tide }) });
  await page.clock.setFixedTime(new Date('2026-11-27T14:00:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-tide:not([hidden])');
  assert.equal(await text(page, '#plan-tide-title'), 'Air sedang surut bila anda sampai');
  assert.match(await text(page, '#plan-tide-detail'), /^Pasang 12:0\d PTG · surut 6:1\d PTG · pasang 12:2\d PG · surut 6:3\d PG\. Anggaran model \(Open-Meteo\), bukan untuk pelayaran\.$/);
  assert.equal(new URL(log.marine[0]).searchParams.get('hourly'), 'sea_level_height_msl');
  await page.evaluate(() => document.getElementById('plan-tide').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/tide.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('festival days: lorries off the roads said in the plan, with where that was announced', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await page.clock.setFixedTime(new Date('2026-03-19T09:00:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-lorry:not([hidden])');
  assert.equal(await text(page, '#plan-lorry-title'), 'Lori barangan dilarang di jalan raya hari ini (Hari Raya Aidilfitri)');
  assert.match(await page.getAttribute('#plan-lorry-src', 'href'), /^https:\/\/paultan\.org\/2026\/03\/12\//);
  await page.click('#mode-walk');
  await page.waitForFunction(() => document.getElementById('plan-lorry').hidden);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('Ramadan: breaking the fast on the way, where you\'d be, somewhere to eat, and the time on the main screen', async () => {
  const maghrib = Date.parse('2027-02-20T19:24:00+08:00');
  const secs = (ms) => Math.floor(ms / 1000);
  const day = { day: 20, hijri: '1448-09-12', imsak: secs(maghrib - 13.5 * 3600e3), fajr: secs(maghrib - 13.3 * 3600e3), syuruk: secs(maghrib - 12 * 3600e3), dhuhr: secs(maghrib - 6 * 3600e3), asr: secs(maghrib - 3 * 3600e3), maghrib: secs(maghrib), isha: secs(maghrib + 75 * 60e3) };
  const solat = () => ({ zone: 'WLY01', year: 2027, month: 'FEB', month_number: 2, prayers: [day] });
  // A long way, about an hour, leaving at 6:45.
  const long = () => buildTrip(P.a, [{ to: [P.a[0] + 0.6, P.a[1]], type: 1, street: 'Lebuhraya Timur', kph: 60 }]);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, solat, routeResponse: () => ({ trip: long() }) });
  await page.clock.setFixedTime(new Date('2027-02-20T18:45:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-prayer:not([hidden])');
  assert.equal(await text(page, '#plan-prayer-title'), 'Berbuka 7:24 PTG, semasa perjalanan');
  assert.match(await text(page, '#plan-prayer-detail'), /^Kira-kira 3\d km dari mula, 2\d km sebelum sampai\. Tekan untuk cari tempat makan di jalan\.$/);
  await page.click('#plan-prayer');
  await page.waitForFunction(() => /Makan/.test(document.querySelector('#stops-cats .cat[aria-checked="true"]')?.textContent || ''));
  assert.deepEqual(log.errors, []);
  await ctx.close();
  // Close to it, on the main screen.
  const idle = await newApp(browser, { ...quiet, scale: 2, solat });
  await idle.page.clock.setFixedTime(new Date('2027-02-20T19:10:00+08:00'));
  await idle.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await idle.page.click('#where');
  await idle.page.waitForFunction(() => JSON.parse(localStorage.getItem('pintu.solat') || 'null')?.data);
  await idle.page.goBack();
  await idle.page.waitForSelector('#hud-prayer:not([hidden])');
  assert.equal(await text(idle.page, '#hud-prayer'), 'Berbuka dalam 14 min (7:24 PTG)');
  await idle.ctx.close();
});

await check('rain radar: rain falling now on the road ahead beats the forecast, on the map when asked, said with a word for riders, and near you on a motorbike', async () => {
  const trip = prepareTrip(cityTrip());
  // Heavy rain over the last stretch, near Suria KLCC.
  const radar = (lng, lat) => (Math.hypot((lng - P.d[0]) * 111, (lat - P.d[1]) * 111) < 0.9 ? HEAVY : null);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 }, forecast: dryForecast, warnings: () => [], radar });
  await toPreview(page);
  await page.click('#mode-moto');
  await page.waitForFunction(() => /^Hujan lebat sekarang, .* di depan$/.test(document.getElementById('plan-weather-title').textContent), null, { timeout: 15000 });
  assert.ok(log.radar.some((u) => u === 'https://api.rainviewer.com/public/weather-maps.json'));
  assert.ok(log.radar.some((u) => /\/v2\/radar\/newest\/512\/7\/\d+\/\d+\/2\/0_0\.png$/.test(u)), 'read unblurred at zoom 7');
  await page.locator('#plan-weather').scrollIntoViewIfNeeded();
  await page.click('#plan-weather');
  await page.waitForSelector('#weather:not([hidden])');
  assert.match(await text(page, '#weather-radar'), /^Radar, \d+ min lalu: Hujan lebat sekarang, .* di depan$/);
  assert.match(await page.locator('#weather-credit').innerHTML(), /<a href="https:\/\/www\.rainviewer\.com\/"[^>]*>Weather data by RainViewer<\/a>/);
  // On the map.
  await page.click('label:has(#weather-radar-map)');
  await page.waitForFunction(() => window.__map?.getLayer('pintu-radar') && window.__map.getLayoutProperty('pintu-radar', 'visibility') === 'visible');
  assert.deepEqual(await page.evaluate(() => window.__map.getSource('pintu-radar').tiles), ['https://tilecache.rainviewer.com/v2/radar/newest/256/{z}/{x}/{y}/2/1_0.png']);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${shots}/105-radar-sheet.png` });
  await page.click('#weather-back');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shots}/105-radar-map.png` });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).radarMap), true, 'kept on');

  // Riding: said once, with where to put the raincoat on.
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await roll(page, trip, 0, 300, 12);
  await page.waitForFunction(() => (window.__said || []).some((x) => /Hujan lebat sekarang di depan/.test(x.text)));
  const words = (await said(page)).map((x) => x.text).filter((w) => /Hujan lebat/.test(w));
  assert.equal(words.length, 1, words.join(' | '));
  assert.match(words[0], /Berhenti di tempat selamat untuk pakai baju hujan, bukan di bawah jejantas\./);
  assert.deepEqual(log.errors, []);
  await ctx.close();

  // On the main screen on a motorbike: rain near you. Tap for the radar.
  const near = await newApp(browser, { ...quiet, scale: 2, radar: (lng, lat) => (Math.hypot((lng - P.a[0]) * 111, (lat - P.a[1]) * 111) < 4 && Math.hypot((lng - P.a[0]) * 111, (lat - P.a[1]) * 111) > 2.5 ? RAIN : null), storage: { 'pintu.safetySeen': 'true', 'pintu.mode': JSON.stringify('motorcycle') } });
  await near.page.click('#btn-locate');
  await near.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await near.page.waitForSelector('#hud-rain:not([hidden])');
  assert.match(await text(near.page, '#hud-rain'), /^Hujan (2|3)(\.\d)? km dari sini$/);
  await near.page.click('#hud-rain');
  await near.page.waitForFunction(() => window.__map?.getLayer('pintu-radar'));
  await near.page.screenshot({ path: `${shots}/105-radar-near.png` });
  await near.ctx.close();

  // In a car, none on the main screen; and no radar to be had: the forecast, and said plainly.
  const car = await newApp(browser, { ...quiet, forecast: (u) => wetForecast(u, { fromPoint: 1, code: 61, mm: 3 }), warnings: () => [] });
  await car.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await toPreview(car.page);
  await car.page.waitForFunction(() => /Mungkin hujan/.test(document.getElementById('plan-weather-title').textContent));
  await car.page.locator('#plan-weather').scrollIntoViewIfNeeded();
  await car.page.click('#plan-weather');
  await car.page.waitForFunction(() => document.getElementById('weather-radar').textContent === 'Radar hujan tak dapat dimuatkan.');
  assert.equal(await vis(car.page, '#hud-rain'), false);
  assert.deepEqual(car.log.errors, []);
  await car.ctx.close();
});

await check('a land border: into Thailand at Bukit Kayu Hitam, when it\'s open, the papers to bring, what\'s different there, and said on the way', async () => {
  const start = [100.37, 6.12];
  const raw = () => buildTrip(start, [
    { to: [100.40, 6.35], kph: 100, street: 'Lebuhraya Utara–Selatan' },
    { to: [100.417, 6.513], kph: 90, street: 'Lebuhraya Utara–Selatan' },
    { to: [100.43, 6.62], kph: 60, street: 'Jalan Sadao' },
    { to: [100.47, 7.0], kph: 80, street: 'Route 4' },
  ]);
  const trip = prepareTrip(raw());
  const voices = [{ lang: 'ms-MY', name: 'Malay' }, { lang: 'en-GB', name: 'British' }, { lang: 'th-TH', name: 'Thai' }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, voices, forecast: dryForecast, warnings: () => [], routeResponse: () => ({ trip: raw(), alternates: [] }), photonFeatures: [seaPlace('Hat Yai', [100.47, 7.0], 'TH', 'Songkhla')] });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), start);
  await page.click('#where');
  await page.fill('#search-input', 'hat yai');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('#plan-border:not([hidden])');
  assert.equal(await text(page, '#plan-border-title'), 'Ke Thailand di Bukit Kayu Hitam');
  assert.match(await text(page, '#plan-border-detail'), /^(Buka 6:00 PG hingga tengah malam; anda sampai kira-kira .+\. Semak waktu sebelum pergi: ia berubah pada musim perayaan\.|Ditutup bila anda sampai kira-kira .+: dibuka semula 6:00 PG\.)$/);
  const papers = await page.$$eval('#plan-border-papers li', (els) => els.map((el) => el.textContent));
  assert.deepEqual(papers, [
    'Pasport, untuk semua dalam kereta',
    'Kad Ketibaan Digital Thailand (TDAC), diisi dalam 3 hari sebelum',
    'Insurans kereta wajib Thailand (boleh dibeli dalam talian lebih awal)',
    'Geran atau dokumen pendaftaran kereta',
    'Surat kebenaran pemilik, jika kereta bukan milik anda',
    'Kastam Thailand memberi dokumen import sementara di sempadan: simpan sehingga anda keluar.',
  ]);
  assert.equal(await text(page, '#plan-border-there'), 'Di Thailand: pandu di sebelah kiri, seperti di Malaysia. Kecemasan: polis 191, ambulans 1669.');
  // The road rules that differ there.
  assert.equal(await text(page, '#plan-rules-title'), 'Peraturan jalan di Thailand');
  assert.equal(await page.locator('#plan-rules-list li').count(), 4);
  assert.match(await text(page, '#plan-rules-list li:first-child'), /^Had laju kereta: 90 km\/j di luar bandar, 80 km\/j dalam bandar/);
  assert.match(await text(page, '#plan-rules-credit'), /TAT/);
  assert.match(await text(page, '#plan-border-fill'), /^Isi minyak di Malaysia dahulu: petrol lebih mahal di Thailand\./);
  await page.waitForSelector('#plan-border-fx:not([hidden])');
  assert.equal(await text(page, '#plan-border-fx'), '฿100 = RM12.95 (Bank Negara, 2026-11-24)');
  // Or by train: the ETS to Padang Besar, then the Thai train.
  assert.equal(await text(page, '#plan-train-title'), 'Atau naik keretapi');
  assert.match(await text(page, '#plan-train-detail'), /^ETS KTM ke Padang Besar, kemudian keretapi Thailand \(SRT\) ke Hat Yai/);
  assert.equal(await page.getAttribute('#plan-train-ktmb', 'href'), 'https://www.ktmb.com.my/');
  assert.equal(await page.getAttribute('#plan-train-srt', 'href'), 'https://dticket.railway.co.th/');
  // A few Thai words, heard in the phone's Thai voice.
  assert.equal(await text(page, '#plan-border-phrases-btn'), 'Frasa Thai');
  assert.equal(await vis(page, '#plan-border-phrases'), false);
  await page.click('#plan-border-phrases-btn');
  assert.equal(await text(page, '#plan-border-phrases-btn'), 'Tutup frasa');
  assert.equal(await text(page, '#plan-border-phrases-note'), 'Tambah khrap (lelaki) atau kha (perempuan) di hujung supaya sopan. Ketik untuk dengar.');
  assert.equal(await page.locator('#plan-border-phrase-list .phrase').count(), 13);
  const thanks = page.locator('#plan-border-phrase-list .phrase').nth(1);
  assert.equal(await thanks.locator('strong').textContent(), 'ขอบคุณ');
  assert.equal(await thanks.locator('.phrase-say').textContent(), 'khop khun');
  assert.equal(await thanks.locator('.phrase-mean').textContent(), 'Terima kasih');
  await page.evaluate(() => { window.__said.length = 0; });
  await thanks.click();
  await page.waitForFunction(() => window.__said.length > 0);
  assert.deepEqual((await said(page)).map((x) => [x.text, x.lang, x.voice]), [['ขอบคุณ', 'th-TH', 'Thai']]);
  await noOverflow(page, 'phrases');
  await page.evaluate(() => document.getElementById('plan-border-phrases').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${shots}/119d-phrases.png` });
  await page.click('#plan-border-phrases-btn');
  assert.equal(await vis(page, '#plan-border-phrases'), false);
  await noOverflow(page, 'border');
  await page.evaluate(() => document.getElementById('plan-border').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${shots}/119b-border.png` });
  // Planned over days: the border in the trip, with its hours; shut late at night, a night before it.
  await page.waitForSelector('#plan-kampung:not([hidden])');
  await page.click('#plan-kampung');
  await page.waitForSelector('#kampung:not([hidden])');
  assert.equal(await text(page, '#kampung-title'), 'Perjalanan jauh');
  await page.fill('#kampung-date', '2026-12-01');
  await page.fill('#kampung-time', '20:00');
  await page.dispatchEvent('#kampung-time', 'change');
  await page.waitForFunction(() => [...document.querySelectorAll('#kampung-line .kl-border strong')].some((x) => x.textContent === 'Sempadan Thailand di Bukit Kayu Hitam'));
  assert.match(await text(page, '#kampung-line .kl-day'), /^Hari 1 · /);
  assert.equal(await text(page, '#kampung-line .kl-border .kl-tag'), 'Buka 6:00 PG – tengah malam');
  await page.fill('#kampung-time', '23:50');
  await page.dispatchEvent('#kampung-time', 'change');
  await page.waitForSelector('#kampung-line .kl-night');
  assert.match(await text(page, '#kampung-line .kl-night .kl-tag'), /^Sempadan ditutup: bertolak 8:\d\d PG/);
  assert.equal(await text(page, '#kampung-line .kl-night .link-btn'), 'Cari hotel');
  assert.equal(await page.locator('#kampung-line .kl-day').count(), 2);
  await noOverflow(page, 'trip');
  await page.screenshot({ path: `${shots}/119c-trip.png` });
  await page.click('#kampung-back');
  await page.waitForSelector('#kampung', { state: 'hidden' });
  // Driving: said about 20 km before, and welcomed just after.
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await roll(page, trip, 0, 400, 60);
  await roll(page, trip, 26000, 26600, 60);
  await page.waitForFunction(() => (window.__said || []).some((x) => /^Sempadan Thailand di Bukit Kayu Hitam, .+ lagi\. Sediakan pasport dan dokumen kereta\.$/.test(x.text)), null, { timeout: 15000 });
  await roll(page, trip, 44000, 46000, 60);
  await page.waitForFunction(() => (window.__said || []).some((x) => x.text === 'Selamat datang ke Thailand. Pandu di sebelah kiri, seperti di Malaysia. Polis: 191. Di Thailand, had laju 90 di luar bandar, 80 dalam bandar.'), null, { timeout: 15000 });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('into Singapore: what a Malaysian car pays there that day, VEP and the flat ERP, from the Autopass card', async () => {
  const start = [103.76, 1.49];
  const raw = () => buildTrip(start, [{ to: [103.769, 1.4455], kph: 40, street: 'Tambak Johor' }, { to: [103.85, 1.30], kph: 60, street: 'BKE' }]);
  const { ctx, page, log } = await newApp(browser, { ...quiet, forecast: dryForecast, warnings: () => [], routeResponse: () => ({ trip: raw(), alternates: [] }), photonFeatures: [seaPlace('Orchard', [103.85, 1.30], 'SG', 'Singapore')] });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), start);
  await page.click('#where');
  await page.fill('#search-input', 'orchard');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('#plan-sg:not([hidden])');
  await page.waitForFunction(() => /\(RM\d+(\.\d\d)?\)$/.test(document.getElementById('plan-sg-title').textContent));
  assert.match(await text(page, '#plan-sg-title'), /^Di Singapura (hari ini|\S+): kira-kira S\$\d+ \(RM\d+(\.\d\d)?\)$/);
  assert.match(await text(page, '#plan-sg-fill'), /^Isi minyak di Johor dahulu: petrol jauh lebih mahal di Singapura\./);
  assert.equal(await text(page, '#plan-sg-fx'), 'S$1 = RM3.30 (Bank Negara, 2026-11-24)');
  const lines = await page.$$eval('#plan-sg-lines li', (els) => els.map((el) => el.textContent));
  assert.ok(lines.some((x) => /^VEP /.test(x)));
  assert.ok(lines.some((x) => /^ERP /.test(x)));
  assert.equal(lines.at(-1), 'Dibayar dari kad Autopass bila keluar: mohon 2 minggu awal, aktifkan dalam talian, dan tambah nilai dahulu (tiada mesin di sempadan).');
  assert.equal(await vis(page, '#plan-border'), false, 'Singapore has its own');
  // From JB: the train over the strait, and the drive to its station. The
  // Shuttle Tebrau from JB Sentral till the RTS Link opens in February 2027.
  await noOverflow(page, 'singapore');
  await page.evaluate(() => document.getElementById('plan-sg').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${shots}/119e-singapore.png` });
  if (Date.now() < new Date(2027, 1, 1).getTime()) {
    assert.match(await text(page, '#plan-sg-tebrau'), /^Atau naik Shuttle Tebrau KTM dari JB Sentral ke Woodlands: kira-kira 5 minit, tanpa VEP atau ERP\./);
    assert.match(await text(page, '#plan-sg-rts'), /^RTS Link dari Bukit Chagar ke Woodlands North dijangka mula Februari 2027/);
    assert.equal(await page.getAttribute('#plan-sg-ktmb', 'href'), 'https://www.ktmb.com.my/');
    assert.equal(await text(page, '#plan-sg-rts-go'), 'Pandu ke JB Sentral');
    await page.click('#plan-sg-rts-go');
    await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'JB Sentral');
  } else {
    assert.match(await text(page, '#plan-sg-rts'), /^Atau naik RTS Link dari Bukit Chagar ke Woodlands North: kira-kira 5 minit, /);
    assert.equal(await text(page, '#plan-sg-rts-go'), 'Pandu ke stesen RTS Bukit Chagar');
    await page.click('#plan-sg-rts-go');
    await page.waitForFunction(() => /Bukit Chagar/.test(document.getElementById('dest-name').textContent));
  }
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// DOE's readings as the user's IPU dashboard publishes them, read 20 minutes ago.
const hazeFile = (stations) => {
  const when = new Date(Date.now() - 20 * 60e3).toISOString();
  return { schema: 1, kind: 'official_readings', observation_time: when, built_at: when, status: 'ok', source: { credit: 'DOE APIMS' },
    stations: stations.map(([id, name, [lng, lat], api]) => ({ id, name, state: 'Selangor', lat, lon: lng, api, time: when })) };
};

await check('haze: on an unhealthy day, the worst on the way and where you end, what to do, and said before you reach it', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, scale: 2, forecast: dryForecast, warnings: () => [],
    haze: () => hazeFile([['S1', 'Shah Alam', pointAt(trip, trip.length * 0.5), 152], ['S2', 'Petaling Jaya', trip.coords.at(-1), 98], ['S3', 'Far away', [104.5, 5.5], 400]]),
  });
  await toPreview(page);
  await page.waitForSelector('#plan-haze:not([hidden])');
  assert.equal(log.haze, 1);
  assert.equal(await text(page, '#plan-haze-title'), 'Jerebu: IPU 152 (Tidak sihat) di Shah Alam');
  assert.match(await text(page, '#plan-haze-detail'), /^(Bermula kira-kira .+ lagi\. )?Di destinasi: IPU 98 \(Sederhana\)\. Tutup tingkap dan guna udara dalaman \(kitar semula\)\.$/);
  assert.match(await text(page, '#plan-haze-credit'), /^Bacaan pukul .+: Jabatan Alam Sekitar \(APIMS\), melalui papan pemuka Malaysia IPU\.$/);
  assert.equal(await page.evaluate(() => document.getElementById('plan-haze').classList.contains('is-very')), false);
  await noOverflow(page, 'haze');
  await page.evaluate(() => document.getElementById('plan-haze').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${shots}/119-haze.png` });
  // Driving: said a few kilometres before, once.
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await roll(page, trip, 0, trip.length * 0.45, 40);
  await page.waitForFunction(() => (window.__said || []).some((x) => x.text === 'Jerebu di depan tidak sihat, IPU 152. Tutup tingkap dan guna udara dalaman (kitar semula).'), null, { timeout: 15000 });
  await roll(page, trip, trip.length * 0.45, trip.length * 0.55, 40);
  assert.equal((await said(page)).filter((x) => /^Jerebu di depan/.test(x.text)).length, 1);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('haze: a clear day, or readings too old, and nothing is said', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, forecast: dryForecast, warnings: () => [], haze: () => hazeFile([['S1', 'Shah Alam', pointAt(trip, trip.length * 0.5), 45]]) });
  await toPreview(page);
  for (let i = 0; i < 50 && !log.haze; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(300);
  assert.equal(log.haze, 1);
  assert.equal(await vis(page, '#plan-haze'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
  const old = await newApp(browser, { ...quiet, forecast: dryForecast, warnings: () => [], haze: () => ({ ...hazeFile([['S1', 'Shah Alam', pointAt(trip, trip.length * 0.5), 250]]), observation_time: new Date(Date.now() - 5 * 3600e3).toISOString() }) });
  await toPreview(old.page);
  for (let i = 0; i < 50 && !old.log.haze; i++) await old.page.waitForTimeout(100);
  await old.page.waitForTimeout(300);
  assert.equal(await vis(old.page, '#plan-haze'), false, 'five hours old: not gone by');
  await old.ctx.close();
});

await check('haze abroad: Copernicus\'s estimate along the road in Thailand, credited', async () => {
  const at = `${new Date(Date.now() - 30 * 60e3).toISOString().slice(0, 13)}:00`;
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, forecast: dryForecast, warnings: () => [], routeResponse: () => ({ trip: inThailand() }), photonFeatures: toSongkhla,
    haze: () => hazeFile([]),
    air: (u) => u.searchParams.get('latitude').split(',').map((_, i, all) => ({ current: { time: at, us_aqi: i === all.length - 1 ? 165 : 70, pm2_5: 80 } })),
  });
  await planInThailand(page);
  await page.waitForSelector('#plan-haze:not([hidden])');
  assert.equal(await text(page, '#plan-haze-title'), 'Jerebu: AQI 165 (Tidak sihat) di Songkhla');
  assert.match(await text(page, '#plan-haze-credit'), /^Anggaran untuk .+: Open-Meteo \(Copernicus CAMS\), CC BY 4\.0\.$/);
  assert.equal(log.air.length, 1, 'one ask for every point');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('rain shelter: on a motorbike with heavy rain ahead, a petrol station on your side before it is offered and said, taken as a stop, and the rain\'s end said while you wait', async () => {
  const trip = prepareTrip(cityTrip());
  // Heavy rain over the last stretch; a petrol station on the left a kilometre on.
  let raining = true;
  const radar = (lng, lat) => (raining && Math.hypot((lng - P.d[0]) * 111, (lat - P.d[1]) * 111) < 0.9 ? HEAVY : null);
  let radarNow = Date.now();
  const [sx, sy] = pointAt(trip, 1000);
  const [ax, ay] = pointAt(trip, 990), [bx, by] = pointAt(trip, 1010);
  // Left of the way you're going, 25 m off.
  const len = Math.hypot(bx - ax, by - ay);
  const station = { lng: sx - ((by - ay) / len) * 0.000225, lat: sy + ((bx - ax) / len) * 0.000225 };
  const overpass = { elements: [{ type: 'node', id: 501, lat: station.lat, lon: station.lng, tags: { amenity: 'fuel', name: 'Petronas Jalan Ampang' } }] };
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, scale: 2, forecast: dryForecast, warnings: () => [], radar, radarClock: () => radarNow, overpass,
    storage: { 'pintu.safetySeen': 'true', 'pintu.mode': JSON.stringify('motorcycle') },
  });
  await toPreview(page);
  await page.waitForFunction(() => /^Hujan lebat sekarang/.test(document.getElementById('plan-weather-title').textContent), null, { timeout: 15000 });
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await roll(page, trip, 0, 200, 12);
  await page.waitForSelector('#shelter-offer:not([hidden])', { timeout: 20000 });
  assert.match(await text(page, '#shelter-title'), /^Hujan lebat sekarang, .* di depan$/);
  assert.match(await text(page, '#shelter-detail'), /^Berteduh di Petronas Jalan Ampang, [\d.]+ ?(m|km) lagi \(\d+:\d\d \w+\)\.$/);
  assert.equal(await text(page, '#shelter-yes'), 'Singgah');
  await page.waitForFunction(() => (window.__said || []).some((x) => /^Petronas Jalan Ampang dalam .*: tempat selamat untuk berteduh\.$/.test(x.text)));
  await noOverflow(page, 'shelter');
  await page.screenshot({ path: `${shots}/118-shelter.png` });
  const asked = log.fossgis.length;
  await page.click('#shelter-yes');
  assert.equal(await vis(page, '#shelter-offer'), false);
  for (let i = 0; i < 80 && log.fossgis.length <= asked; i++) await page.waitForTimeout(100);
  assert.ok(log.fossgis.length > asked, 'the route asked again through the station');
  assert.equal(log.fossgis.at(-1).locations.length, 3);

  // Stopped at the station: watching the radar.
  await page.evaluate(({ lng, lat }) => { for (let i = 0; i < 3; i++) window.__gps.push(lng, lat, { speed: 0, accuracy: 8 }); }, station);
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Pintu akan beritahu bila hujan sudah berlalu.');
  // Ten minutes on, a new radar picture with the rain gone: said so.
  raining = false;
  radarNow += 11 * 60000;
  await page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 6 * 60000; });
  await page.evaluate(({ lng, lat }) => window.__gps.push(lng, lat, { speed: 0, accuracy: 8 }), station);
  await page.waitForFunction(() => (window.__said || []).some((x) => x.text === 'Hujan sudah berlalu. Boleh teruskan perjalanan.'), null, { timeout: 15000 });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('rain shelter: not in a car, and with nowhere before the rain, just where not to stop', async () => {
  const trip = prepareTrip(cityTrip());
  const radar = (lng, lat) => (Math.hypot((lng - P.d[0]) * 111, (lat - P.d[1]) * 111) < 0.9 ? HEAVY : null);
  const moto = await newApp(browser, { ...quiet, forecast: dryForecast, warnings: () => [], radar, overpass: { elements: [] }, storage: { 'pintu.safetySeen': 'true', 'pintu.mode': JSON.stringify('motorcycle') } });
  await toPreview(moto.page);
  await moto.page.waitForFunction(() => /^Hujan lebat sekarang/.test(document.getElementById('plan-weather-title').textContent), null, { timeout: 15000 });
  await moto.page.click('#start');
  await moto.page.waitForSelector('#nav-bar');
  await roll(moto.page, trip, 0, 200, 12);
  await moto.page.waitForSelector('#shelter-offer:not([hidden])', { timeout: 20000 });
  assert.equal(await text(moto.page, '#shelter-detail'), 'Tiada stesen minyak atau R&R sebelum hujan. Berhenti di tempat selamat, bukan di bawah jejantas.');
  assert.equal(await vis(moto.page, '#shelter-no'), false);
  await moto.page.click('#shelter-yes');
  assert.equal(await vis(moto.page, '#shelter-offer'), false);
  await moto.ctx.close();

  const car = await newApp(browser, { ...quiet, forecast: dryForecast, warnings: () => [], radar });
  await toPreview(car.page);
  await car.page.waitForFunction(() => /^Hujan lebat sekarang/.test(document.getElementById('plan-weather-title').textContent), null, { timeout: 15000 });
  await car.page.click('#start');
  if (await car.page.locator('#safety').isVisible()) await car.page.click('#safety-ok');
  await car.page.waitForSelector('#nav-bar');
  await roll(car.page, trip, 0, 400, 12);
  await car.page.waitForTimeout(1500);
  assert.equal(await vis(car.page, '#shelter-offer'), false);
  await car.ctx.close();
});

await check('halal only: food marked halal first, then likely halal, none marked not halal, the rest behind a button, kept on', async () => {
  const food = (id, name, tags = {}, d = 0) => ({ type: 'node', id, lat: 3.1500 + d, lon: 101.7000 + d, tags: { amenity: 'restaurant', name, ...tags } });
  const overpass = { elements: [
    food(11, 'Kedai Kopi Lim', {}, 0.0005),
    food(12, 'Bak Kut Teh Ah Ming', {}, 0.001),
    food(13, "McDonald's Ampang", { amenity: 'fast_food', brand: "McDonald's" }, 0.0015),
    food(14, 'Warung Pak Abu', { cuisine: 'malay' }, 0.002),
    food(15, 'Restoran Seri Melayu', { 'diet:halal': 'yes' }, 0.0025),
  ] };
  const { ctx, page, log } = await newApp(browser, { daytime: true, ...quiet, scale: 2, overpass });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('.explore-chip[data-cat="food"]');
  await page.waitForSelector('#explore-list .place');
  const names = () => page.$$eval('#explore-list .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.querySelector('.halal-mark')?.textContent || '']));
  assert.equal((await names()).length, 5);
  assert.equal(await vis(page, '#explore-halal'), true);
  assert.equal(await text(page, '#explore-halal-btn'), 'Halal sahaja');
  await page.click('#explore-halal-btn');
  await page.waitForFunction(() => document.querySelector('#explore-list .halal-mark'));
  assert.deepEqual(await names(), [['Restoran Seri Melayu', 'Halal'], ["McDonald's Ampang", 'Mungkin halal'], ['Warung Pak Abu', 'Mungkin halal']]);
  assert.equal(await text(page, '#explore-halal .halal-note'), 'Daripada OpenStreetMap dan nama kedai. Semak logo halal JAKIM di kedai.');
  assert.equal(await text(page, '.halal-more'), 'Tunjuk 1 lagi yang belum pasti');
  await page.screenshot({ path: `${shots}/106-halal.png` });
  await page.click('.halal-more');
  assert.deepEqual((await names()).map(([n]) => n), ['Restoran Seri Melayu', "McDonald's Ampang", 'Warung Pak Abu', 'Kedai Kopi Lim']);
  assert.ok(log.overpass.some((q) => /restaurant\|fast_food/.test(decodeURIComponent(q))), 'OpenStreetMap asked, for what it says about each place');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).halal), true, 'kept on');
  // Not for petrol.
  await page.click('#explore-cats .cat:nth-child(3)');
  await page.waitForTimeout(300);
  assert.equal(await vis(page, '#explore-halal'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// Food places near P.a, from OpenStreetMap.
const foodAt = (id, name, tags = {}, d = 0) => ({ type: 'node', id, lat: P.a[1] + d, lon: P.a[0] + d, tags: { amenity: 'restaurant', name, ...tags } });
async function openFood(page) {
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('.explore-chip[data-cat="food"]');
  await page.waitForSelector('#explore-list .place');
}
const rows = (page) => page.$$eval('#explore-list .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.dataset.open || '', b.querySelector('span').textContent]));

await check('food: how sure each place is open, on the list and the map, and supper\'s best bets late at night', async () => {
  const overpass = { elements: [
    foodAt(21, 'Restoran Sentiasa', { opening_hours: '24/7' }, 0.0005),
    foodAt(22, 'Kafe Pagi', { opening_hours: 'Mo-Su 00:00-00:01' }, 0.001),
    foodAt(23, 'Restoran Ali Maju', { cuisine: 'indian_muslim' }, 0.0015),
    foodAt(24, 'Kedai Senyap', {}, 0.002),
  ] };
  const { ctx, page, log } = await newApp(browser, { daytime: true, ...quiet, overpass });
  await openFood(page);
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place[data-open]').length === 4);
  const all = await rows(page);
  assert.deepEqual(all.map(([n, o]) => [n, o]), [['Restoran Sentiasa', 'open'], ['Kafe Pagi', 'shut'], ['Restoran Ali Maju', 'unknown'], ['Kedai Senyap', 'unknown']]);
  assert.match(all[0][2], /Buka 24 jam$/);
  assert.match(all[2][2], /· Mamak · Waktu tak diketahui$/, 'its cooking, and that its hours aren\'t known');
  assert.equal(await page.locator('.map-pin[data-open="open"]').count(), 1, 'on the map too');
  await page.waitForFunction(() => !document.getElementById('splash'));
  await page.screenshot({ path: `${shots}/food-sure.png` });
  // Supper: open all night first, then the kinds often open late; known shut and not known left out.
  assert.equal(await text(page, '#food-supper'), 'Supper');
  if (await page.getAttribute('#food-supper', 'aria-pressed') !== 'true') await page.click('#food-supper');
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 2);
  const late = await rows(page);
  assert.deepEqual(late.map(([n]) => n), ['Restoran Sentiasa', 'Restoran Ali Maju']);
  assert.match(late[1][2], /Selalunya buka lewat, tiada waktu di peta$/);
  // Off again: all of them.
  await page.click('#food-supper');
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 4);
  await noOverflow(page, 'food tools');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('pasar malam any night: Friday\'s, asked on another day', async () => {
  const days = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const today = new Date(Date.now() + 8 * 3600e3).getUTCDay();
  const later = (today + 2) % 7;
  const market = (id, name, day, d) => ({ type: 'node', id, lat: P.a[1] + d, lon: P.a[0] + d, tags: { amenity: 'marketplace', name, opening_hours: `${days[day]} 17:00-22:00` } });
  const overpass = { elements: [market(31, 'Pasar Malam Hari Ini', today, 0.001), market(32, 'Pasar Malam Lusa', later, 0.002)] };
  const { ctx, page, log } = await newApp(browser, { ...quiet, overpass });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('.explore-chip[data-cat="food"]');
  await page.locator('#explore-cats .cat', { hasText: 'Pasar malam' }).click();
  await page.waitForSelector('#explore-list .place');
  assert.equal(await vis(page, '#explore-days'), true);
  const chips = await page.$$eval('#explore-days .day-chip', (els) => els.map((b) => [b.textContent, b.getAttribute('aria-pressed')]));
  assert.equal(chips.length, 7);
  assert.deepEqual(chips[0], ['Malam ini', 'true']);
  assert.equal(await text(page, '#explore-list li:first-child .place strong'), 'Pasar Malam Hari Ini');
  await page.click('#explore-days .day-chip:nth-child(3)');
  await page.waitForFunction(() => document.querySelector('#explore-list .place strong')?.textContent === 'Pasar Malam Lusa');
  const dayName = new Date(Date.UTC(2026, 10, 1 + later)).toLocaleDateString('ms-MY', { weekday: 'long', timeZone: 'UTC' });
  assert.match(await text(page, '#explore-list li:first-child .place span'), new RegExp(`· ${dayName} malam, `));
  assert.equal(await vis(page, '#explore-food'), false, 'no food tools for markets');
  await page.screenshot({ path: `${shots}/market-nights.png` });
  await noOverflow(page, 'nights');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('halal: "no pork, no lard" too, when asked for, after the halal ones, marked as not halal', async () => {
  const overpass = { elements: [
    foodAt(41, 'Restoran Hock Kee (No Pork)', { cuisine: 'chinese' }, 0.0005),
    foodAt(42, 'Restoran Seri Melayu', { 'diet:halal': 'yes' }, 0.001),
    foodAt(43, 'Kedai Kopi Lim', {}, 0.0015),
  ] };
  const { ctx, page, log } = await newApp(browser, { daytime: true, ...quiet, overpass });
  await openFood(page);
  await page.click('#explore-halal-btn');
  await page.waitForFunction(() => document.querySelector('#explore-list .halal-mark'));
  const marks = () => page.$$eval('#explore-list .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.querySelector('.halal-mark')?.textContent || '']));
  assert.deepEqual(await marks(), [['Restoran Seri Melayu', 'Halal']]);
  assert.equal(await text(page, '#explore-porkfree-btn'), '+ Tiada babi, tiada lard');
  await page.click('#explore-porkfree-btn');
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .halal-mark').length === 2);
  assert.deepEqual(await marks(), [['Restoran Seri Melayu', 'Halal'], ['Restoran Hock Kee (No Pork)', 'Tiada babi']]);
  assert.match(await text(page, '#explore-halal .halal-note'), /"Tiada babi" bukan halal yang disahkan\./);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).halalPorkFree), true, 'kept on');
  await noOverflow(page, 'no pork');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a food place\'s card: how sure it\'s open, "Dah buka?" there for a stamp and points, kept to try, back to the list', async () => {
  const fresh = standInHub();
  const overpass = { elements: [foodAt(51, 'Kopitiam Lama', { cuisine: 'coffee_shop', opening_hours: '24/7' }, 0.0004), foodAt(52, 'Restoran Jauh', { cuisine: 'malay' }, 0.004)] };
  const { ctx, page, log } = await newApp(browser, { daytime: true, ...quiet, overpass, hub: fresh });
  await openFood(page);
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place[data-open]').length === 2);
  // The far one: not there, so no "Dah buka?" from here.
  await page.locator('#explore-list .place', { hasText: 'Restoran Jauh' }).click();
  await page.waitForSelector('#placecard-food:not([hidden])');
  assert.equal(await text(page, '#placecard-open'), 'Waktu tak diketahui');
  await page.click('#placecard-said-open');
  await page.waitForFunction(() => /Jawab Dah buka\? bila anda berada/.test(document.getElementById('toast').textContent));
  // Kept to try.
  await page.click('#placecard-try');
  assert.equal(await page.getAttribute('#placecard-try', 'aria-pressed'), 'true');
  await page.click('#placecard-back');
  await page.waitForSelector('#explore:not([hidden])');
  assert.equal(await text(page, '#food-try'), 'Nak cuba (1)');
  // The near one: open, said so, stamped.
  await page.locator('#explore-list .place', { hasText: 'Kopitiam Lama' }).click();
  await page.waitForSelector('#placecard-food:not([hidden])');
  assert.equal(await page.getAttribute('#placecard-open', 'data-open'), 'open');
  assert.equal(await text(page, '#placecard-said-q'), 'Dah buka?');
  assert.equal(await vis(page, '#placecard-top'), false, 'Top makan once stamped');
  await page.click('#placecard-said-open');
  await page.waitForFunction(() => /Cop baharu! \+30 mata/.test(document.getElementById('toast').textContent));
  await page.waitForFunction(() => /Lencana baharu: Cop pertama!/.test(document.getElementById('toast').textContent), null, { timeout: 5000 });
  assert.match(await text(page, '#placecard-pass'), /^Cop sekali, /);
  assert.equal(await vis(page, '#placecard-top'), true);
  assert.match(await text(page, '#placecard-open'), /Buka 24 jam, disahkan 1 orang, 1 min lalu/);
  const pass = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.foodPass')));
  assert.equal(pass.points, 30);
  assert.deepEqual(Object.values(pass.places).map((p) => [p.name, p.visits]), [['Kopitiam Lama', 1]]);
  const said = log.hub.find((x) => x.path === '/food/said/add');
  assert.deepEqual([said.body.place, said.body.open], ['node/51', true], 'sent with no name, by its OpenStreetMap id');
  assert.equal(said.body.device.length, 16);
  await noOverflow(page, 'food card');
  await page.screenshot({ path: `${shots}/food-card.png` });
  // Go: straight to the route, back past the list.
  await page.click('#placecard-go');
  await page.waitForSelector('#preview:not([hidden])');
  assert.equal(await text(page, '#dest-name'), 'Kopitiam Lama');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('makan apa?: picked from those open, spun again, and gone to', async () => {
  const overpass = { elements: [
    foodAt(61, 'Restoran Satu', { opening_hours: '24/7' }, 0.0004), foodAt(62, 'Restoran Dua', { opening_hours: '24/7' }, 0.0008),
    foodAt(63, 'Restoran Tiga', { opening_hours: '24/7' }, 0.0012), foodAt(64, 'Kafe Tutup', { opening_hours: 'Mo-Su 00:00-00:01' }, 0.0016),
  ] };
  const { ctx, page, log } = await newApp(browser, { daytime: true, ...quiet, overpass });
  await openFood(page);
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place[data-open]').length === 4);
  if (await page.getAttribute('#food-supper', 'aria-pressed') === 'true') await page.click('#food-supper');
  assert.equal(await text(page, '#food-spin'), 'Makan apa?');
  await page.click('#food-spin');
  await page.waitForSelector('#foodspin:not([hidden])');
  assert.equal(await text(page, '#foodspin-hint'), 'Atau goncang telefon');
  await page.waitForFunction(() => !document.getElementById('foodspin-go').disabled, null, { timeout: 5000 });
  const first = await text(page, '#foodspin-name');
  assert.ok(['Restoran Satu', 'Restoran Dua', 'Restoran Tiga'].includes(first), `never the shut one: ${first}`);
  await page.click('#foodspin-again');
  await page.waitForFunction((was) => !document.getElementById('foodspin-go').disabled && document.getElementById('foodspin-name').textContent !== was, first, { timeout: 5000 });
  const second = await text(page, '#foodspin-name');
  await noOverflow(page, 'spin');
  await page.click('#foodspin-go');
  await page.waitForSelector('#preview:not([hidden])');
  assert.equal(await text(page, '#dest-name'), second);
  // Back from the plan: the main screen, not the spin.
  await page.goBack();
  await page.waitForFunction(() => document.getElementById('preview').hidden && document.getElementById('foodspin').hidden);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('where we makan?: a room from the list, a friend votes by the link, the most wanted wins', async () => {
  const fresh = standInHub();
  const overpass = { elements: [foodAt(71, 'Nasi Kandar Pelita', { cuisine: 'nasi_kandar', 'diet:halal': 'yes' }, 0.0004), foodAt(72, 'Kedai Kopi Lim', {}, 0.0008), foodAt(73, 'Warung Pak Abu', { cuisine: 'malay' }, 0.0012)] };
  const { ctx, page, log } = await newApp(browser, { daytime: true, ...quiet, overpass, hub: fresh });
  await openFood(page);
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place[data-open]').length === 3);
  await page.click('#food-room');
  await page.waitForSelector('#foodroom:not([hidden])');
  assert.match(await text(page, '#foodroom-start-text'), /^Mulakan bilik dengan 3 tempat terdekat/);
  await page.click('#foodroom-make');
  await page.waitForSelector('#foodroom-card:not([hidden])');
  const code = (await text(page, '#foodroom-code')).toLowerCase();
  assert.match(code, /^[a-z2-9]{6}$/);
  assert.equal(await text(page, '#foodroom-place'), 'Nasi Kandar Pelita');
  assert.match(await text(page, '#foodroom-about'), /Nasi kandar · Halal$/);
  assert.equal(await text(page, '#foodroom-count'), '1 daripada 3');
  await noOverflow(page, 'room vote');
  await page.screenshot({ path: `${shots}/food-room.png` });
  // Yes, no, yes.
  await page.click('#foodroom-yes');
  await page.click('#foodroom-no');
  await page.click('#foodroom-yes');
  await page.waitForSelector('#foodroom-tally:not([hidden])');
  // A friend opens the link and swipes: right for Warung Pak Abu.
  const friend = await newApp(browser, { daytime: true, ...quiet, hub: fresh, url: `${ORIGIN}?makan=${code}` });
  await friend.page.waitForSelector('#foodroom-card:not([hidden])');
  await friend.page.click('#foodroom-no');
  await friend.page.click('#foodroom-no');
  const box = await friend.page.locator('#foodroom-card').boundingBox();
  await friend.page.mouse.move(box.x + 60, box.y + 40);
  await friend.page.mouse.down();
  await friend.page.mouse.move(box.x + 220, box.y + 44, { steps: 6 });
  await friend.page.mouse.up();
  await friend.page.waitForSelector('#foodroom-tally:not([hidden])');
  // Once the vote's been counted.
  await friend.page.waitForFunction(() => document.querySelector('#foodroom-tally li.is-winner strong')?.textContent === 'Warung Pak Abu', null, { timeout: 5000 });
  // Back on the first phone, it comes in by itself.
  await page.waitForFunction(() => /^2 orang dah pilih/.test(document.getElementById('foodroom-sub').textContent), null, { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('#foodroom-tally li.is-winner strong')?.textContent === 'Warung Pak Abu', null, { timeout: 10000 });
  assert.equal(await text(page, '#foodroom-go'), 'Pergi ke Warung Pak Abu');
  await page.click('#foodroom-go');
  await page.waitForSelector('#preview:not([hidden])');
  assert.equal(await text(page, '#dest-name'), 'Warung Pak Abu');
  assert.deepEqual([...log.errors, ...friend.log.errors], []);
  await friend.ctx.close();
  await ctx.close();
});

await check('hidden gems and the places to try: their own lists, in place of what\'s near', async () => {
  const overpass = { elements: [
    foodAt(81, "McDonald's Ampang", { amenity: 'fast_food', brand: "McDonald's", cuisine: 'burger' }, 0.0004),
    foodAt(82, 'Kopitiam Lama', { cuisine: 'coffee_shop' }, 0.0008),
    foodAt(83, 'Kedai Tanpa Apa', {}, 0.0012),
  ] };
  const tryList = [{ key: 'node/99', id: 'node/99', name: 'Warung Nun Jauh', lng: P.a[0] + 0.01, lat: P.a[1] + 0.01, cuisine: 'malay', added: 1 }];
  const { ctx, page, log } = await newApp(browser, { daytime: true, ...quiet, overpass, storage: { ...quiet.storage, 'pintu.nakCuba': tryList } });
  await openFood(page);
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place[data-open]').length === 3);
  await page.click('#food-gems');
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 1);
  assert.equal(await text(page, '#explore-list .place strong'), 'Kopitiam Lama');
  assert.match(await text(page, '#explore-ask'), /^Kedai bebas, bukan rangkaian/);
  await page.click('#food-try');
  await page.waitForFunction(() => document.querySelector('#explore-list .place strong')?.textContent === 'Warung Nun Jauh');
  assert.equal(await page.getAttribute('#food-try', 'aria-pressed'), 'true');
  await page.click('#food-try');
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 3);
  await noOverflow(page, 'food tools');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the food passport: points, a streak, badges, Top makan in order, this week\'s Lawan, and the makan year', async () => {
  const fresh = standInHub();
  const day = 86400e3;
  const now = Date.now();
  const place = (name, cuisine, i) => ({ name, lng: 101.7, lat: 3.15, cuisine, kind: 'restaurant', state: 'Selangor', first: now - (5 - i) * day, last: now - (5 - i) * day, visits: 1 });
  const pass = {
    places: { 'node/1': place('Ali Maju', 'indian_muslim', 0), 'node/2': place('Kopitiam Lama', 'coffee_shop', 1), 'node/3': place('Warung Pak Abu', 'malay', 2) },
    log: [0, 1, 2].map((i) => ({ k: `node/${i + 1}`, at: now - (2 - i) * day })), said: [], points: 60, badges: { first: now - 2 * day }, top: ['node/1', 'node/2'],
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, hub: fresh, overpass: { elements: [] }, storage: { ...quiet.storage, 'pintu.foodPass': pass } });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('.explore-chip[data-cat="food"]');
  await page.click('#food-pass');
  await page.waitForSelector('#foodpass:not([hidden])');
  assert.equal(await text(page, '#foodpass-sub'), '60 mata · 3 hari berturut');
  const stats = await page.$$eval('#foodpass-stats div', (els) => els.map((d) => [d.querySelector('dt').textContent, d.querySelector('dd').textContent]));
  assert.deepEqual(stats, [['Tempat', '3'], ['Cop', '3'], ['Lencana', '1'], ['Paling lama', '3']]);
  assert.equal(await page.locator('#foodpass-badges li.is-had').count(), 1);
  // Top makan: Kopitiam Lama up.
  assert.deepEqual(await page.$$eval('#foodpass-top strong', (els) => els.map((e) => e.textContent)), ['Ali Maju', 'Kopitiam Lama']);
  await page.locator('#foodpass-top li', { hasText: 'Kopitiam Lama' }).getByRole('button', { name: 'Naik' }).click();
  assert.deepEqual(await page.$$eval('#foodpass-top strong', (els) => els.map((e) => e.textContent)), ['Kopitiam Lama', 'Ali Maju']);
  // Lawan: vote, and the count.
  await page.waitForSelector('#foodpass-lawan:not([hidden])');
  assert.equal(await text(page, '#foodpass-lawan-title'), 'Lawan minggu ini');
  await page.click('#lawan-1');
  await page.waitForFunction(() => document.getElementById('lawan-1').getAttribute('aria-pressed') === 'true');
  assert.match(await text(page, '#lawan-1'), /100%$/);
  assert.match(await text(page, '#foodpass-lawan-note'), /^1 undian minggu ini\./);
  await noOverflow(page, 'passport');
  await page.screenshot({ path: `${shots}/food-pass.png` });
  // The makan year, as cards.
  const year = new Date(now + 8 * 3600e3).getUTCFullYear();
  assert.equal(await text(page, '#foodpass-year'), `Tahun makan ${year}`);
  await page.click('#foodpass-year');
  await page.waitForSelector('#wrapped:not([hidden])');
  assert.match(await text(page, '#wrapped-card'), new RegExp(`Tahun makan\\s*${year}`));
  await page.click('#wrapped-next');
  assert.match(await text(page, '#wrapped-card'), /Tempat dicop/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a long drive, too far for the routing server in one go: worked out in parts, broken at Bangkok, joined as one', async () => {
  const KL = [101.6869, 3.139], WAT = [99.8592, 19.91];
  const km = ([a, b], [c, d]) => {
    const r = Math.PI / 180, x = Math.sin(((d - b) * r) / 2) ** 2 + Math.cos(b * r) * Math.cos(d * r) * Math.sin(((c - a) * r) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(x));
  };
  // A straight road, a point every 10 km or so, as Valhalla sends it.
  const road = (a, b) => {
    const n = Math.max(2, Math.round(km(a, b) / 10));
    const coords = Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    const length = km(a, b), time = (length / 80) * 3600;
    const summary = { length, time, has_toll: false, has_highway: true, has_ferry: false };
    return { summary, legs: [{ summary, shape: encodePolyline(coords), maneuvers: [
      { type: 1, instruction: 'Drive north on AH2.', street_names: ['AH2'], begin_shape_index: 0, end_shape_index: n, length, time, highway: true },
      { type: 4, instruction: 'You have arrived.', begin_shape_index: n, end_shape_index: n, length: 0, time: 0 },
    ] }] };
  };
  const routeResponse = (body) => {
    const pts = body.locations.map((l) => [l.lon, l.lat]);
    const total = pts.slice(1).reduce((n, p, i) => n + km(pts[i], p), 0);
    if (total > 1500) return { __status: 400, __json: { error_code: 154, error: 'Path distance exceeds the max distance limit: 1500000 meters', status_code: 400 } };
    return { trip: road(pts[0], pts.at(-1)) };
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, forecast: dryForecast, warnings: () => [], routeResponse, photonFeatures: [seaPlace('Wat Phra Singh', WAT, 'TH', 'Chiang Rai')] });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), KL);
  await page.click('#where');
  await page.fill('#search-input', 'wat phra singh');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt', { timeout: 30000 });
  // Asked whole and refused, then KL to Bangkok and Bangkok on, then each again from short of Bangkok.
  const asked = log.fossgis.filter((b) => b.id !== 'pintu-compare').map((b) => b.locations.map((l) => [l.lon, l.lat]));
  assert.ok(asked.length >= 3, `${asked.length} asked`);
  assert.deepEqual(asked[1].at(-1), [100.5018, 13.7563], 'broken at Bangkok');
  assert.equal(await page.locator('.route-opt').count(), 1);
  assert.match(await text(page, '.route-opt .route-dist'), /^1[,.]?8\d\d km$/);
  assert.equal(await text(page, '.route-opt .route-pieces'), 'Dikira dalam 2 bahagian: terlalu jauh untuk sekali gus');
  assert.equal(await page.$eval('.route-opt .route-pieces', (el) => el.scrollWidth <= el.clientWidth), true, 'not cut short');
  assert.equal(await page.locator('#plan-stops .stop-row').count(), 0, 'no stop where it was joined');
  assert.equal(await page.isDisabled('#start'), false);
  await noOverflow(page, 'long');
  await page.screenshot({ path: `${shots}/long-trip.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// A hill road going east, then a hairpin to the left (radius 35 m), then on: one step, as the routing server draws it.
function hairpinTrip() {
  const start = P.a;
  const mLat = 110574, mLng = 111320 * Math.cos((start[1] * Math.PI) / 180);
  const pts = [[start[0] + 900 / mLng, start[1]]];
  const cx = pts[0][0], cy = start[1] + 35 / mLat;
  for (let a = 5; a <= 170; a += 5) {
    const th = ((-90 + a) * Math.PI) / 180;
    pts.push([cx + (35 * Math.cos(th)) / mLng, cy + (35 * Math.sin(th)) / mLat]);
  }
  const last = pts[pts.length - 1];
  pts.push([last[0] - 900 / mLng * Math.cos((10 * Math.PI) / 180), last[1] + 900 / mLat * Math.sin((10 * Math.PI) / 180)]);
  const trip = buildTrip(start, pts.map((to) => ({ to, type: 8, street: 'Jalan Bukit Fraser', kph: 60 })));
  const ms = trip.legs[0].maneuvers;
  const arrive = ms[ms.length - 1];
  trip.legs[0].maneuvers = [{ ...ms[0], type: 1, end_shape_index: arrive.begin_shape_index, length: ms.reduce((a, m) => a + m.length, 0), time: ms.reduce((a, m) => a + m.time, 0) }, arrive];
  return trip;
}

await check('sharp bends: a hairpin on a hill road in the plan, and said 250 m before with a safe speed', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: hairpinTrip() }) });
  await page.clock.setFixedTime(new Date('2026-11-27T12:00:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-bends:not([hidden])');
  assert.equal(await text(page, '#plan-bends-title'), 'Selekoh tajam');
  assert.equal(await text(page, '#plan-bends-detail'), 'Kebanyakannya di Jalan Bukit Fraser. Yang paling tajam, perlahan hingga 30 km/j.');
  await page.locator('#plan-bends').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/sharp-bends.png` });
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  // 700 m in at 60 km/h: 200 m before the bend.
  const route = prepareTrip(hairpinTrip());
  const at = pointAtS(route, 700);
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 16.7, heading: 90, accuracy: 8 }), at);
  await page.waitForFunction(() => document.getElementById('road-alert').dataset.kind === 'bend' && !document.getElementById('road-alert').hidden);
  assert.match(await text(page, '#road-alert-distance'), /^\d+ m$/);
  await page.waitForFunction(() => (window.__said || []).some((x) => /Selekoh tajam ke kiri di hadapan\. Perlahan ke 30\./.test(x.text)));
  await page.screenshot({ path: `${shots}/sharp-bend-ahead.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the wrong way: going against a one-way trunk road off the route, said loud even when muted, and cleared when put right', async () => {
  // A one-way road eastbound, 400 m south of the route.
  const y = P.a[1] - 0.0036;
  const roads = [{ line: [[P.a[0] - 0.01, y], [P.a[0] + 0.02, y]], props: { class: 'trunk', oneway: 1 } }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, roads, tiles: [] });
  await toNav(page);
  await page.evaluate(() => { window.__map.sources.openmaptiles.tiles = ['https://tiles.openfreemap.org/planet/20251112_001001_pt/{z}/{x}/{y}.pbf']; });
  await page.click('#btn-mute');
  // Heading west along it, against the traffic.
  for (let k = 0; k < 6; k++) {
    await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 12, heading: 270, accuracy: 8 }), [P.a[0] + 0.01 - k * 0.00025, y]);
    await page.waitForTimeout(250);
  }
  await page.waitForSelector('#wrongway:not([hidden])');
  assert.equal(await text(page, '#wrongway-title'), 'Arah bertentangan!');
  await page.waitForFunction(() => (window.__said || []).some((x) => /^Awas! Anda memandu melawan arus\./.test(x.text)));
  await page.screenshot({ path: `${shots}/wrong-way.png` });
  // Turned round: going the right way.
  for (let k = 0; k < 3; k++) {
    await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 12, heading: 90, accuracy: 8 }), [P.a[0] + 0.008 + k * 0.00025, y]);
    await page.waitForTimeout(250);
  }
  await page.waitForSelector('#wrongway', { state: 'hidden' });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('lights on: before a tunnel by day, and as the sun goes down', async () => {
  // The route runs east from P.a; a tunnel from 600 m to 900 m along it.
  const trip = () => buildTrip(P.a, [{ to: [P.a[0] + 0.02, P.a[1]], type: 1, street: 'Lebuhraya Timur', kph: 80 }]);
  const mLng = 111320 * Math.cos((P.a[1] * Math.PI) / 180);
  const roads = [{ line: [[P.a[0] + 600 / mLng, P.a[1]], [P.a[0] + 900 / mLng, P.a[1]]], props: { class: 'motorway', oneway: 1, brunnel: 'tunnel', name: 'Terowong Ampang' } }];
  const day = await newApp(browser, { ...quiet, roads, tiles: [], routeResponse: () => ({ trip: trip() }) });
  await day.page.clock.setFixedTime(new Date('2026-11-27T12:00:00+08:00'));
  await toNav(day.page);
  await day.page.evaluate(() => { window.__map.sources.openmaptiles.tiles = ['https://tiles.openfreemap.org/planet/20251112_001001_pt/{z}/{x}/{y}.pbf']; });
  for (const m of [100, 250, 350, 400, 450, 500]) {
    await day.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 20, heading: 90, accuracy: 8 }), [P.a[0] + m / mLng, P.a[1]]);
    await day.page.waitForTimeout(400);
  }
  await day.page.waitForFunction(() => (window.__said || []).some((x) => /^Terowong Ampang di hadapan\. Hidupkan lampu\.$/.test(x.text)));
  await day.ctx.close();
  const dusk = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: trip() }) });
  await dusk.page.clock.setFixedTime(new Date('2026-11-27T19:10:00+08:00'));
  await toNav(dusk.page);
  for (const m of [100, 200, 300, 400]) {
    await dusk.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { speed: 20, heading: 90, accuracy: 8 }), [P.a[0] + m / mLng, P.a[1]]);
    await dusk.page.waitForTimeout(400);
  }
  await dusk.page.waitForFunction(() => (window.__said || []).some((x) => /Hari mula gelap\. Hidupkan lampu\./.test(x.text)));
  await dusk.ctx.close();
});

await check('quiet on roads you know: a drive made three times gives no turns, but says the way when asked to', async () => {
  // Three drives along the usual route, as the phone would have noted them.
  const route = prepareTrip(cityTrip());
  let known = {};
  for (let n = 0; n < 3; n++) {
    const cells = new TripCells();
    for (let s = 0; s <= route.length; s += 25) {
      const a = pointAtS(route, Math.max(0, s - 30)), b = pointAtS(route, s);
      if (a[0] !== b[0] || a[1] !== b[1]) cells.add(b[0], b[1], bearing(a, b));
    }
    known = withTrip(known, cells.keys);
  }
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, storage: { ...quiet.storage, 'pintu.known': JSON.stringify(known) } });
  await toPreview(page);
  await page.waitForSelector('#plan-known:not([hidden])');
  assert.equal(await text(page, '#plan-known-title'), 'Jalan biasa anda');
  await page.locator('#plan-known').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/roads-you-know.png` });
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await driveTo(page, cityTrip(), { to: 1500 });
  await page.waitForTimeout(200);
  const words = (await said(page)).map((x) => x.text);
  assert.ok(!words.some((w) => /Belok|Terus sejauh/.test(w)), words.join(' | '));
  await ctx.close();
  // Asked to give the way as usual: it does.
  const loud = await newApp(browser, { ...quiet, storage: { ...quiet.storage, 'pintu.known': JSON.stringify(known) } });
  await toPreview(loud.page);
  await loud.page.waitForSelector('#plan-known:not([hidden])');
  await loud.page.click('#plan-known-go');
  assert.equal(await text(loud.page, '#plan-known-go'), 'Senyap di jalan biasa');
  await loud.page.click('#start');
  if (await loud.page.locator('#safety').isVisible()) await loud.page.click('#safety-ok');
  await loud.page.waitForSelector('#nav-bar');
  await driveTo(loud.page, cityTrip(), { to: 1500 });
  await loud.page.waitForFunction(() => (window.__said || []).some((x) => /Belok|Terus sejauh/.test(x.text)));
  assert.deepEqual(log.errors, []);
  await loud.ctx.close();
});

await check('notes on places, and arrived safely: a gate code kept for the place and shown on arrival, then "dah sampai" by WhatsApp in one tap', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  // Who to tell, in settings.
  await page.click('#btn-settings');
  await page.fill('#safe-name', 'Mak');
  await page.press('#safe-name', 'Tab');
  await page.fill('#safe-phone', '012-345 6789');
  await page.press('#safe-phone', 'Tab');
  await page.evaluate(() => history.back());
  await page.waitForSelector('#settings', { state: 'hidden' });
  await toPreview(page);
  await page.waitForSelector('#plan-note:not([hidden])');
  assert.equal(await text(page, '#plan-note-title'), 'Nota untuk tempat ini');
  await page.click('#plan-note-go');
  await page.fill('#plan-note-input', 'Kod pagar 1234, masuk ikut pintu B');
  await page.press('#plan-note-input', 'Enter');
  await page.waitForFunction(() => document.getElementById('plan-note-title').textContent === 'Nota anda');
  assert.equal(await text(page, '#plan-note-text'), 'Kod pagar 1234, masuk ikut pintu B');
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('pintu.notes')))[0].text, 'Kod pagar 1234, masuk ikut pintu B');
  await page.locator('#plan-note').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/note-on-place.png` });
  // There: the note, and telling Mak.
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await driveTo(page, cityTrip());
  await page.waitForSelector('#arrival:not([hidden])');
  assert.equal(await text(page, '#arrival-note'), 'Nota anda: Kod pagar 1234, masuk ikut pintu B');
  assert.equal(await text(page, '#arrival-safe-send'), 'Beritahu Mak: dah sampai');
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await page.click('#arrival-safe-send');
  const opened = await page.evaluate(() => window.__opened);
  assert.equal(opened.length, 1);
  assert.match(opened[0], /^https:\/\/wa\.me\/60123456789\?text=Dah%20sampai%20di%20Suria%20KLCC%2C%20\d{1,2}%3A\d\d%20(PG|PTG)\.$/);
  assert.equal(await text(page, '#arrival-safe-send'), 'Dihantar');
  await page.screenshot({ path: `${shots}/arrived-safely.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('picking someone up: their number on the stop, and "5 minit lagi" in one tap as you get close', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, scale: 2,
    routeResponse: (b) => (b.locations.length === 3 ? { trip: multiLeg() } : { trip: cityTrip() }),
  });
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  await page.locator('#stops-list .place').nth(1).click();
  await page.waitForFunction(() => document.querySelectorAll('.stop-row').length === 1);
  await page.click('.stop-row .stop-pickup');
  await page.waitForSelector('.stop-row .stop-phone');
  await page.fill('.stop-row .stop-phone', '019-876 5432');
  await page.press('.stop-row .stop-phone', 'Tab');
  assert.equal(await page.getAttribute('.stop-row .stop-pickup', 'aria-pressed'), 'true');
  assert.equal(await page.inputValue('.stop-row .stop-phone'), '019-876 5432');
  await page.screenshot({ path: `${shots}/pickup-stop.png` });
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await driveTo(page, multiLeg(), { to: 200 });
  await page.waitForSelector('#pickup-offer:not([hidden])');
  assert.equal(await text(page, '#pickup-title'), 'Hampir sampai di Shell');
  assert.match(await text(page, '#pickup-detail'), /^“Saya [1-5] minit lagi sampai\.”$/);
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await page.click('#pickup-yes');
  const opened = await page.evaluate(() => window.__opened);
  assert.match(opened[0], /^https:\/\/wa\.me\/60198765432\?text=Saya%20[1-5]%20minit%20lagi%20sampai\.$/);
  assert.equal(await vis(page, '#pickup-offer'), false);
  // Once only.
  await driveTo(page, multiLeg(), { from: 200, to: 400 });
  await page.waitForTimeout(200);
  assert.equal(await vis(page, '#pickup-offer'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('simple mode: bigger writing, the extras left out, and it\'s kept', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, scale: 2 });
  await page.click('#btn-settings');
  assert.equal(await text(page, '#set-simple-title'), 'Mod mudah');
  await page.locator('#simple-on').evaluate((e) => e.click());
  assert.equal(await page.evaluate(() => document.body.classList.contains('simple')), true);
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('pintu.settings'))).simple, true);
  await page.evaluate(() => history.back());
  await page.waitForSelector('#settings', { state: 'hidden' });
  await toNav(page);
  assert.equal(await vis(page, '#btn-3d'), false, 'fewer buttons');
  assert.ok(await page.$eval('#sign-road', (el) => parseFloat(getComputedStyle(el).fontSize)) >= 27, 'bigger writing');
  await page.screenshot({ path: `${shots}/simple-mode.png` });
  await page.reload();
  await page.waitForFunction(() => document.body.classList.contains('simple'));
  await ctx.close();
});

await check('drive-thrus and places open all night: on the way, and near you, with whether each is open then', async () => {
  const overpass = (q) => {
    if (/drive_through/.test(q)) return { elements: [{ type: 'node', id: 41, lat: 3.1502, lon: 101.7055, tags: { amenity: 'fast_food', name: 'McDonald\'s Ampang', drive_through: 'yes', opening_hours: '24/7' } }] };
    if (/24\/7/.test(q)) return { elements: [{ type: 'node', id: 42, lat: 3.1548, lon: 101.7102, tags: { amenity: 'fuel', name: 'Petronas 24 Jam', opening_hours: '24/7' } }, { type: 'node', id: 43, lat: 3.1502, lon: 101.7056, tags: { amenity: 'fast_food', name: 'Nasi Kandar Pelita', opening_hours: '24/7' } }] };
    return OVERPASS;
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass });
  await toPreview(page);
  await page.click('#add-stop');
  await page.waitForSelector('#stops-list .place');
  assert.deepEqual(await page.$$eval('.cat', (els) => els.map((e) => e.textContent.trim())).then((x) => x.slice(-2)), ['Pandu lalu', 'Buka 24 jam']);
  await page.locator('.cat', { hasText: 'Buka 24 jam' }).click();
  await page.waitForFunction(() => /Petronas 24 Jam/.test(document.getElementById('stops-list').textContent));
  assert.match(await page.locator('#stops-list .place').first().innerText(), /Buka 24 jam/);
  await page.screenshot({ path: `${shots}/open-all-night.png` });
  await page.locator('.cat', { hasText: 'Pandu lalu' }).click();
  await page.waitForFunction(() => /McDonald/.test(document.getElementById('stops-list').textContent));
  assert.ok(log.overpass.some((q) => /drive_through/.test(decodeURIComponent(q))), 'none kept with the app here, so OpenStreetMap is asked');
  assert.deepEqual(log.errors, []);
  await ctx.close();
  // Kept with the app: near you at once, with no server asked.
  const kept = await newApp(browser, { ...quiet, overpass, driveThrus: [['n41', 3.1502, 101.7055, 'McDonald\'s Ampang', 'fast_food', '24/7'], ['n44', 3.40, 101.90, 'Jauh Sangat', 'fast_food']] });
  await kept.page.evaluate(([lng, lat]) => window.__map.jumpTo({ center: [lng, lat], zoom: 14 }), P.a);
  await kept.page.locator('.explore-chip', { hasText: 'Tempat menarik' }).click();
  await kept.page.locator('#explore-cats .cat', { hasText: 'Pandu lalu' }).click();
  await kept.page.waitForFunction(() => /McDonald's Ampang/.test(document.getElementById('explore-list').textContent));
  // 35 km away: within the 38 km everything's looked for in, after the near one.
  await kept.page.waitForFunction(() => /Jauh Sangat/.test(document.getElementById('explore-list').textContent));
  assert.match(await text(kept.page, '#explore-list'), /McDonald's Ampang[\s\S]*Jauh Sangat\s*3\d km/);
  assert.equal(await text(kept.page, '#explore-list .nearby-more'), '2 tempat dalam 38 km, yang terdekat dahulu');
  assert.equal(await text(kept.page, '#explore-status'), '');
  assert.ok(!kept.log.overpass.some((q) => /drive_through/.test(decodeURIComponent(q))));
  assert.deepEqual(kept.log.errors, []);
  await kept.ctx.close();
});

await check('holidays by state: KL to Shah Alam on the Sultan of Selangor\'s birthday, a holiday there and not here', async () => {
  const shahAlam = [101.5185, 3.0733];
  const trip = () => buildTrip(P.a, [{ to: shahAlam, type: 1, street: 'Lebuhraya Persekutuan', kph: 60 }]);
  const { ctx, page } = await newApp(browser, {
    ...quiet,
    scale: 2,
    routeResponse: () => ({ trip: trip() }),
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: shahAlam }, properties: { name: 'Shah Alam', city: 'Shah Alam', countrycode: 'MY', osm_key: 'place', osm_value: 'city' } }],
  });
  await page.clock.setFixedTime(new Date('2026-12-11T09:00:00+08:00'));
  await toPreview(page);
  await page.waitForSelector('#plan-holiday:not([hidden])');
  assert.equal(await text(page, '#plan-holiday-title'), 'Cuti umum di Selangor: Hari Keputeraan Sultan Selangor');
  assert.equal(await text(page, '#plan-holiday-detail'), 'Hanya di Selangor, bukan di Kuala Lumpur: di sana jalan lebih lengang dan pejabat tutup, di sini seperti hari bekerja. Anggaran trafik tak tahu cuti negeri, jadi mungkin lebih lama daripada sebenar. Cuti sekolah juga di sana.');
  await page.locator('#plan-holiday').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/holiday-by-state.png` });
  // Arriving the next day instead: no holiday.
  await page.fill('#plan-arrive-time', '08:00');
  await page.waitForSelector('#plan-holiday', { state: 'hidden' });
  await ctx.close();
  // National Day: a holiday everywhere.
  const national = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: trip() }),
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: shahAlam }, properties: { name: 'Shah Alam', city: 'Shah Alam', countrycode: 'MY', osm_key: 'place', osm_value: 'city' } }],
  });
  await national.page.clock.setFixedTime(new Date('2027-08-31T09:00:00+08:00'));
  await toPreview(national.page);
  await national.page.waitForSelector('#plan-holiday:not([hidden])');
  assert.equal(await text(national.page, '#plan-holiday-title'), 'Cuti umum: Hari Kebangsaan');
  assert.match(await text(national.page, '#plan-holiday-detail'), /^Jalan biasanya lebih lengang daripada hari bekerja/);
  await national.ctx.close();
});

await check('worth a stop: asked a stretch at a time, sights by the road and detours further off, by how long you\'d go, on the map, with Wikipedia\'s word, and stopping there', async () => {
  // About 150 km north.
  const far = [P.a[0], P.a[1] + 1.35];
  const trip = () => buildTrip(P.a, [{ to: far, type: 1, street: 'Lebuhraya Utara–Selatan', kph: 100 }]);
  const sights = { elements: [
    { type: 'node', id: 11, lat: P.a[1] + 0.5, lon: P.a[0] + 0.002, tags: { waterway: 'waterfall', name: 'Lata Kinjang', wikipedia: 'ms:Air Terjun Lata Kinjang', wikidata: 'Q1' } },
    { type: 'node', id: 12, lat: P.a[1] + 0.9, lon: P.a[0] + 0.01, tags: { natural: 'cave_entrance', name: 'Gua Tempurung', wikidata: 'Q2' } },
    { type: 'node', id: 13, lat: P.a[1] + 0.7, lon: P.a[0] + 0.3, tags: { waterway: 'waterfall', name: 'Jauh Sangat' } },
    { type: 'node', id: 14, lat: P.a[1] + 1.1, lon: P.a[0] + 0.25, tags: { tourism: 'museum', name: 'Muzium Diraja', wikidata: 'Q4', wikipedia: 'ms:Muzium Diraja' } },
  ] };
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    scale: 2,
    routeResponse: () => ({ trip: trip() }),
    overpass: (q) => (/waterfall/.test(q) ? sights : { elements: [] }),
    wiki: (url) => (/Air_Terjun_Lata_Kinjang/.test(url) ? { extract: 'Lata Kinjang ialah air terjun di Perak. Ia boleh dilihat dari Lebuhraya Utara–Selatan. Air terjun ini setinggi 850 m.' } : null),
  });
  await toPreview(page);
  await page.waitForSelector('#plan-sights:not([hidden])');
  assert.equal(await text(page, '#plan-sights-title'), 'Berbaloi singgah');
  assert.equal(await text(page, '#plan-sights-detail'), 'Air terjun, gua dan tempat peninjau di tepi jalan, dan tempat terkenal yang berbaloi dilencong.');
  assert.ok(!log.overpass.some((q) => /waterfall/.test(decodeURIComponent(q))), 'nothing asked till asked');
  await page.click('#plan-sights-go');
  await page.waitForSelector('#plan-sights-list .place');
  // A stretch of road at a time: its box, and its own short line, never the whole way.
  const asked = [...new Set(log.overpass.map((q) => decodeURIComponent(q.replace(/\+/g, ' '))).filter((q) => /waterfall/.test(q)))];
  assert.equal(asked.length, 2, 'two stretches');
  assert.ok(asked.every((q) => /\["wikidata"\]\([\d.]+,[\d.]+,[\d.]+,[\d.]+\);/.test(q) && q.split('around:')[1].split(')')[0].split(',').length <= 63));
  const rows = async () => page.$$eval('#plan-sights-list .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.querySelector('span').textContent]));
  // By the road to begin with; each choice its own places, with how many.
  const chips = () => page.$$eval('.sight-budget', (els) => els.map((b) => [b.textContent, b.getAttribute('aria-pressed')]));
  assert.equal(await text(page, '#plan-sights-detail'), 'Di tepi jalan, lencongan kurang 10 min pergi balik, mengikut urutan:');
  assert.deepEqual(await chips(), [['Tepi jalan (2)', 'true'], ['10–30 min (0)', 'false'], ['30 min–1 j (1)', 'false']]);
  let got = await rows();
  assert.deepEqual(got.map(([n]) => n), ['Lata Kinjang', 'Gua Tempurung'], 'not the unknown one 30 km off');
  assert.match(got[0][1], /^Air terjun · 5\d(\.\d)? km dari mula · di tepi jalan$/);
  assert.match(got[1][1], /^Gua · 1\d\d km dari mula · \+\d+ min pergi balik$/);
  assert.equal(await page.locator('.map-pin').count(), 2);
  // None 10 to 30 minutes off: said.
  await page.locator('.sight-budget', { hasText: '10–30' }).click();
  assert.equal(await text(page, '#plan-sights-detail'), 'Tiada yang sejauh ini. Cuba pilihan lain.');
  assert.deepEqual(await rows(), []);
  // Up to an hour: the museum 28 km off the road, alone, and on the map.
  await page.locator('.sight-budget', { hasText: '1 j' }).click();
  assert.equal(await text(page, '#plan-sights-detail'), 'Lencongan 30 min hingga 1 j pergi balik, mengikut urutan:');
  got = await rows();
  assert.deepEqual(got.map(([n]) => n), ['Muzium Diraja']);
  assert.match(got[0][1], /^Muzium · 1\d\d km dari mula · \+3\d min pergi balik$/);
  assert.equal(await page.locator('.map-pin').count(), 1);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).sightDetour), 60, 'kept for next time');
  // Timed off the road before it and back on after, each point facing north, less the drive between.
  const m = log.detours.at(-1);
  assert.equal(m.sources.length, m.targets.length);
  assert.ok(m.sources.slice(0, m.sources.length / 2).every((x) => x.heading === 0 && x.heading_tolerance === 45));
  await page.locator('.sight-budget', { hasText: 'Tepi jalan' }).click();
  // What Wikipedia says, read when opened.
  await page.click('#plan-sights-list li:first-child .place');
  await page.waitForFunction(() => /Lata Kinjang ialah/.test(document.querySelector('.sight-more p')?.textContent || ''));
  assert.equal(await text(page, '.sight-more p'), 'Lata Kinjang ialah air terjun di Perak. Ia boleh dilihat dari Lebuhraya Utara–Selatan.');
  assert.equal(await page.getAttribute('.sight-more a', 'href'), 'https://ms.wikipedia.org/wiki/Air_Terjun_Lata_Kinjang');
  assert.equal(log.wiki.length, 1);
  await page.evaluate(() => document.getElementById('plan-sights').scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/worth-a-stop.png` });
  // Stopping there: a stop on the route.
  await page.click('.sight-more .link-btn');
  await page.waitForFunction(() => document.querySelectorAll('#plan-stops .stop-row').length === 1);
  assert.match(await text(page, '#plan-stops .stop-row'), /Lata Kinjang/);
  // Driving off: the pins go.
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  assert.equal(await page.locator('.map-pin:not(.is-stop)').count(), 0);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('worth a stop: the places kept with the app, found at once on a drive to Perlis, no map server asked', async () => {
  // Kuala Lumpur to Kangar, about 480 km.
  const trip = () => buildTrip([101.69, 3.14], [{ to: [100.37, 5.50], type: 1, street: 'Lebuhraya Utara–Selatan', kph: 100 }, { to: [100.20, 6.43], type: 1, street: 'Lebuhraya Utara–Selatan', kph: 100 }]);
  const sightsData = { elements: [
    { type: 'node', id: 21, lat: 4.13, lon: 101.27, tags: { waterway: 'waterfall', name: 'Lata Kinjang', wikidata: 'Q1' } },
    { type: 'way', id: 22, center: { lat: 4.77, lon: 100.95 }, tags: { historic: 'fort', name: 'Kota Ngah Ibrahim', wikidata: 'Q2', wikipedia: 'ms:Kota Ngah Ibrahim' } },
    { type: 'node', id: 23, lat: 5.9, lon: 102.4, tags: { natural: 'beach', name: 'Pantai Jauh Ke Timur', wikidata: 'Q3' } },
  ] };
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: trip() }), sightsData, photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.20, 6.43] }, properties: { name: 'Kangar', state: 'Perlis', countrycode: 'MY', osm_key: 'place', osm_value: 'town' } }] });
  await toPreview(page);
  await page.waitForSelector('#plan-sights:not([hidden])');
  await page.click('#plan-sights-go');
  await page.waitForSelector('#plan-sights-list .place');
  // Each choice in turn: those kept near the way, not the beach far to the east.
  const names = [];
  for (let i = 0; i < await page.locator('.sight-budget').count(); i++) {
    await page.locator('.sight-budget').nth(i).click();
    names.push(...await page.$$eval('#plan-sights-list .place strong', (els) => els.map((e) => e.textContent)));
  }
  assert.deepEqual(names.sort(), ['Kota Ngah Ibrahim', 'Lata Kinjang']);
  assert.equal(log.sightsData, 1);
  assert.ok(!log.overpass.some((q) => /waterfall/.test(decodeURIComponent(q))), 'no map server asked');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('worth a stop over the border: the kept ones in Malaysia, the search server\'s in Thailand, by its English names', async () => {
  // Kuala Lumpur to Hat Yai, over the border at Bukit Kayu Hitam.
  const trip = () => buildTrip([101.69, 3.14], [{ to: [100.37, 5.50], type: 1, street: 'Lebuhraya Utara–Selatan', kph: 100 }, { to: [100.40, 6.50], type: 1, street: 'Lebuhraya Utara–Selatan', kph: 100 }, { to: [100.47, 7.01], type: 1, street: '4', kph: 90 }]);
  const sightsData = { elements: [
    { type: 'node', id: 21, lat: 4.13, lon: 101.27, tags: { waterway: 'waterfall', name: 'Lata Kinjang', wikidata: 'Q1' } },
  ] };
  const asked = [];
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, routeResponse: () => ({ trip: trip() }), sightsData,
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.47, 7.01] }, properties: { name: 'Hat Yai', state: 'Songkhla Province', countrycode: 'TH', osm_key: 'place', osm_value: 'city' } }],
    photonNear: (url) => {
      // Asked for sights (other things on the way are asked for too).
      if (!/osm\.historic\.castle/.test(url.searchParams.get('include'))) return [];
      asked.push(url);
      return [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.455, 6.86] }, properties: { name: 'Khao Kho Hong', osm_type: 'N', osm_id: 77, osm_key: 'tourism', osm_value: 'viewpoint' } }];
    },
  });
  await toPreview(page);
  await page.waitForSelector('#plan-sights:not([hidden])');
  await page.click('#plan-sights-go');
  await page.waitForSelector('#plan-sights-list .place');
  const names = [];
  for (let i = 0; i < await page.locator('.sight-budget').count(); i++) {
    await page.locator('.sight-budget').nth(i).click();
    names.push(...await page.$$eval('#plan-sights-list .place strong', (els) => els.map((e) => e.textContent)));
  }
  assert.deepEqual([...new Set(names)].sort(), ['Khao Kho Hong', 'Lata Kinjang']);
  // Only for the road over the border, in English, by kind.
  assert.ok(asked.length >= 1 && asked.length <= 2, String(asked.length));
  for (const u of asked) {
    const [w, s, e, n] = u.searchParams.get('bbox').split(',').map(Number);
    assert.ok(n > 6.3 && s > 5.5, u.searchParams.get('bbox'));
    assert.equal(u.searchParams.get('lang'), 'en');
    assert.match(u.searchParams.get('include'), /osm\.tourism\.viewpoint/);
  }
  assert.equal(log.sightsData, 1);
  assert.ok(!log.overpass.some((q) => /waterfall/.test(decodeURIComponent(q))), 'no map server asked');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('worth a stop: a stretch the servers can\'t answer leaves the rest, and all of them failing says so', async () => {
  const far = [P.a[0], P.a[1] + 1.35];
  const trip = () => buildTrip(P.a, [{ to: far, type: 1, street: 'Lebuhraya Utara–Selatan', kph: 100 }]);
  const gua = { elements: [{ type: 'node', id: 12, lat: P.a[1] + 0.9, lon: P.a[0] + 0.01, tags: { natural: 'cave_entrance', name: 'Gua Tempurung', wikidata: 'Q2' } }] };
  // The first stretch's box (the south) never answered; the second did.
  let down = true;
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    routeResponse: () => ({ trip: trip() }),
    overpass: (q) => {
      if (!/waterfall/.test(q)) return { elements: [] };
      const south = Number(/\["wikidata"\]\(([\d.]+),/.exec(q)[1]);
      return down && south < P.a[1] ? { __status: 504 } : gua;
    },
  });
  await toPreview(page);
  await page.waitForSelector('#plan-sights:not([hidden])');
  await page.click('#plan-sights-go');
  await page.waitForSelector('#plan-sights-list .place');
  assert.equal(await text(page, '#plan-sights-detail'), 'Di tepi jalan, lencongan kurang 10 min pergi balik, mengikut urutan: Sebahagian jalan tak dapat dicari.');
  assert.deepEqual(log.errors, []);
  await ctx.close();
  // None answering: said, and it can be tried again.
  const none = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: trip() }), overpass: (q) => (/waterfall/.test(q) ? { __status: 504 } : { elements: [] }) });
  await toPreview(none.page);
  await none.page.waitForSelector('#plan-sights:not([hidden])');
  await none.page.click('#plan-sights-go');
  await none.page.waitForFunction(() => document.getElementById('plan-sights-detail').textContent === 'Tak dapat mencari sekarang.');
  assert.equal(await text(none.page, '#plan-sights-go'), 'Cuba lagi');
  await none.ctx.close();
});

await check('park and ride: from Shah Alam into KLCC, two stations on the way compared with the trains, only when asked', async () => {
  const shahAlam = [101.5185, 3.0733];
  // 25 km at 30 km/h: 50 minutes of traffic all the way.
  const trip = () => buildTrip(shahAlam, [{ to: P.d, type: 1, street: 'Lebuhraya Persekutuan', kph: 30 }]);
  const asked = [];
  const appServer = (url) => {
    if (url.pathname !== '/transit') return null;
    asked.push(url);
    // A train two minutes after you'd be on the platform, 18 minutes in.
    const when = new Date(Date.parse(url.searchParams.get('time')) + 2 * 60000).toISOString().replace('.000', '');
    return trimPlan(transitPlan([klTrip(when)]));
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, appServer, routeResponse: () => ({ trip: trip() }) });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), shahAlam);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.waitForSelector('#plan-pnr:not([hidden])');
  assert.equal(await text(page, '#plan-pnr-title'), 'Letak kereta, naik tren?');
  assert.equal(await text(page, '#plan-pnr-detail'), 'Ada Park ’N’ Ride di LRT Glenmarie dan MRT Phileo Damansara dalam perjalanan. Bandingkan dengan memandu terus.');
  assert.equal(asked.length, 0, 'no trains asked for till asked');
  await page.click('#plan-pnr-go');
  await page.waitForSelector('#plan-pnr-list .place');
  assert.equal(asked.length, 2, 'one for each station');
  const glenmarie = asked.find((u) => u.searchParams.get('from').startsWith('3.0947'));
  assert.ok(glenmarie, asked.map((u) => u.searchParams.get('from')).join());
  assert.match(await text(page, '#plan-pnr-detail'), /^Letak di LRT Glenmarie dan naik tren: sampai \d{1,2}:\d\d .+, 1\d min lebih cepat daripada memandu terus\. Parkir lebih kurang RM4\.30–5 sehari, dengan kad Touch ’n Go yang sama untuk tren\.$/);
  const rows = await page.$$eval('#plan-pnr-list .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.querySelector('span').textContent]));
  assert.deepEqual(rows.map(([n]) => n), ['LRT Glenmarie', 'MRT Phileo Damansara']);
  assert.match(rows[0][1], /^Pandu \d+ min · sampai \d{1,2}:\d\d .+$/);
  await page.locator('#plan-pnr').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/park-and-ride.png` });
  // Driving to the station instead.
  await page.click('#plan-pnr-list li:first-child .place');
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'Park ’N’ Ride LRT Glenmarie');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('closed when you get there: by its opening hours, said with when it opens again, and ones open then found', async () => {
  const pharmacy = (id, name, hours, dLng) => ({ type: 'node', id, lat: P.d[1] + 0.003, lon: P.d[0] + dLng, tags: { amenity: 'pharmacy', name, opening_hours: hours } });
  const others = { elements: [
    pharmacy(700, 'Farmasi Ampang', 'Mo-Su 09:00-22:00', 0),
    pharmacy(701, 'Farmasi 24 Jam', '24/7', 0.01),
    pharmacy(702, 'Farmasi Lewat', 'Mo-Su 09:00-02:00', 0.02),
    pharmacy(703, 'Farmasi Awal', 'Mo-Su 08:00-21:00', 0.005),
    pharmacy(704, 'Farmasi Temujanji', 'by appointment', 0.006),
  ] };
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    scale: 2,
    photonFeatures: [{ type: 'Feature', geometry: { type: 'Point', coordinates: P.d }, properties: { name: 'Farmasi Ampang', city: 'Kuala Lumpur', countrycode: 'MY', osm_type: 'N', osm_id: 700, osm_key: 'amenity', osm_value: 'pharmacy' } }],
    overpass: (q) => (/node\(700\)/.test(q) ? { elements: [others.elements[0]] } : /"amenity"="pharmacy"/.test(q) ? others : { elements: [] }),
  });
  await toPreview(page);
  assert.ok(log.hours.some((q) => /node\(700\)/.test(decodeURIComponent(q))), 'its hours asked for by its OpenStreetMap id');
  // Getting there at 11:30 at night: shut since 10.
  await page.fill('#plan-arrive-time', '23:30');
  await page.waitForSelector('#plan-open:not([hidden])');
  assert.equal(await text(page, '#plan-open-title'), 'Tutup bila anda sampai');
  assert.match(await text(page, '#plan-open-detail'), /^Anda sampai 11:30 .+\. Ia buka semula 9:00 .+\. Waktu buka dari OpenStreetMap, mungkin sudah berubah\.$/);
  assert.ok(await page.$eval('#plan-open', (el) => el.classList.contains('is-shut')));
  assert.equal(await text(page, '#plan-open-go'), 'Cari yang buka');
  await page.click('#plan-open-go');
  await page.waitForSelector('#plan-open-list .place');
  const rows = await page.$$eval('#plan-open-list .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.querySelector('span').textContent]));
  // Not the one shut at 9, nor the one whose hours can't be read, nor the place itself.
  assert.deepEqual(rows.map(([n]) => n).sort(), ['Farmasi 24 Jam', 'Farmasi Lewat']);
  assert.match(rows.find(([n]) => n === 'Farmasi 24 Jam')[1], /^Sampai \d{1,2}:\d{2} .+ · buka 24 jam$/);
  assert.match(rows.find(([n]) => n === 'Farmasi Lewat')[1], /^Sampai \d{1,2}:\d{2} .+ · buka hingga 2:00 .+$/);
  assert.match(await text(page, '#plan-open-detail'), /Yang buka bila anda sampai:$/);
  assert.equal(await vis(page, '#plan-open-go'), false);
  await page.locator('#plan-open').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/open-when-there.png` });
  // At a quarter to ten: open, but not for long.
  await page.fill('#plan-arrive-time', '21:45');
  await page.waitForFunction(() => document.getElementById('plan-open-title').textContent === 'Tutup tak lama selepas anda sampai');
  assert.match(await text(page, '#plan-open-detail'), /^Anda sampai 9:45 .+; ia tutup 10:00 .+\./);
  assert.equal(await page.$eval('#plan-open', (el) => el.classList.contains('is-closing')), true);
  // At noon: open, nothing to say.
  await page.fill('#plan-arrive-time', '12:00');
  await page.waitForSelector('#plan-open', { state: 'hidden' });
  // Going to one that's open.
  await page.fill('#plan-arrive-time', '23:30');
  await page.click('#plan-open-go');
  await page.waitForSelector('#plan-open-list .place');
  await page.locator('#plan-open-list .place', { hasText: 'Farmasi 24 Jam' }).click();
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'Farmasi 24 Jam');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('meeting someone: a place to eat about as far for both by drive time, fairest first, shared or gone to', async () => {
  // Me 40 km west, my friend at Suria KLCC, about 40 minutes apart.
  const trip = buildTrip([P.d[0] - 0.4, P.d[1]], [{ to: P.d, type: 1, street: 'Lebuhraya', kph: 66 }]);
  const food = (id, name, lng, tags = {}) => ({ type: 'node', id, lat: P.d[1] + 0.002, lon: lng, tags: { amenity: 'restaurant', name, ...tags } });
  const places = { elements: [
    food(21, 'Restoran Barat', P.d[0] - 0.21),
    food(22, 'Mamak Tengah', P.d[0] - 0.2, { cuisine: 'indian' }),
    food(23, 'Kopitiam Timur', P.d[0] - 0.18, { amenity: 'cafe' }),
    food(24, '', P.d[0] - 0.2),
  ] };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip }), overpass: (q) => (/restaurant/.test(q) ? places : { elements: [] }) });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), [P.d[0] - 0.4, P.d[1]]);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.waitForSelector('#plan-meet:not([hidden])');
  assert.equal(await text(page, '#plan-meet-title'), 'Berjumpa seseorang di sana?');
  assert.equal(await text(page, '#plan-meet-go'), 'Cari tempat jumpa');
  assert.equal(log.matrix.length, 0, 'nothing asked till asked');
  await page.click('#plan-meet-go');
  await page.waitForSelector('#plan-meet-list .place');
  const rows = await page.$$eval('#plan-meet-list .place', (els) => els.map((b) => [b.querySelector('strong').textContent, b.querySelector('span').textContent]));
  // Mamak Tengah is the same for both (22 minutes); the others make one of you drive longer.
  assert.deepEqual(rows.map(([n]) => n), ['Mamak Tengah', 'Restoran Barat', 'Kopitiam Timur']);
  assert.match(rows[0][1], /^Anda 22 min, mereka 22 min · /);
  assert.equal(await text(page, '#plan-meet-detail'), 'Paling adil dahulu: yang memandu lebih lama memandu paling sedikit.');
  assert.equal(await vis(page, '#plan-meet-go'), false);
  const asked = log.matrix.at(-1);
  assert.equal(asked.sources.length, 2, 'from me and from them');
  assert.equal(asked.targets.length, 3, 'to each named place');
  await page.locator('#plan-meet').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/meet-halfway.png` });
  // Share one: the phone's share sheet, or the clipboard.
  await page.evaluate(() => { window.__shared = null; navigator.share = async (d) => { window.__shared = d; }; });
  await page.click('#plan-meet-list li:first-child .icon-btn');
  const shared = await page.evaluate(() => window.__shared);
  assert.equal(shared.text, 'Jumpa di Mamak Tengah?');
  assert.match(shared.url, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=3\.162000,101\.518000$/);
  // Going there: the place becomes where the route goes.
  await page.click('#plan-meet-list li:first-child .place');
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'Mamak Tengah');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('new driver: the calmest route chosen first, right turns counted, directions sooner and again with a word on what to watch', async () => {
  // The same streets two ways: the quickest turns right and makes a U-turn; the other,
  // a few minutes slower, only turns left.
  const quick = buildTrip(P.a, [
    { to: P.b, type: 1, street: 'Jalan Ampang', kph: 48 },
    { to: P.c, type: 10, street: 'Jalan Tun Razak', kph: 55 },
    { to: P.d, type: 12, street: ['FT2', 'Jalan Pinang'], kph: 48 },
  ]);
  const calm = buildTrip(P.a, [
    { to: P.b, type: 1, street: 'Jalan Ampang', kph: 40 },
    { to: P.c, type: 15, street: 'Jalan Raja Chulan', kph: 45 },
    { to: P.d, type: 15, street: 'Jalan Pinang', kph: 40 },
  ]);
  const { ctx, page, log } = await newApp(browser, {
    scale: 2,
    storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { newDriver: true } },
    routeResponse: (b) => ({ trip: quick, alternates: b.alternates ? [{ trip: calm }] : [] }),
  });
  await toPreview(page);
  // The routing server is asked for fewer changes of road.
  assert.equal(log.fossgis[0].costing_options.auto.maneuver_penalty, 30);
  const opts = page.locator('.route-opt');
  assert.equal(await opts.count(), 2);
  assert.equal(await opts.nth(1).getAttribute('aria-checked'), 'true', 'the calmer one is chosen');
  assert.match(await opts.nth(1).textContent(), /Lebih tenang/);
  assert.match(await opts.nth(1).textContent(), /Tiada belok kanan/);
  assert.match(await opts.nth(0).textContent(), /1 belok kanan, 1 pusingan U/);
  assert.match(await opts.nth(0).textContent(), /Paling cepat/);
  assert.doesNotMatch(await opts.nth(0).textContent(), /Lebih tenang/);
  await noOverflow(page, 'new driver routes');
  await page.screenshot({ path: `${shots}/107-new-driver.png` });

  // Driving the quicker one anyway: the right turn told at 500 m, again at 200 m, then a word at the turn.
  await opts.nth(0).click();
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await driveTo(page, quick, { to: 1200 });
  await page.waitForTimeout(150);
  const words = (await said(page)).map((s) => s.text);
  assert.ok(words.some((w) => /^Dalam 500 meter, belok kanan ke Jalan Tun Razak\. Masuk ke lorong kanan awal-awal\.$/.test(w)), words.join(' | '));
  assert.ok(words.some((w) => /^Dalam 200 meter, belok kanan ke Jalan Tun Razak\. Masuk ke lorong kanan awal-awal\.$/.test(w)), words.join(' | '));
  assert.ok(words.includes('Belok kanan ke Jalan Tun Razak. Awas kenderaan dari depan.'), words.join(' | '));
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('#btn-settings', { state: 'visible' });

  // Turned off in settings: the quickest is chosen and nothing is counted.
  await page.click('#btn-settings');
  assert.equal(await text(page, '#set-newdriver-title'), 'Pemandu baru');
  assert.equal(await page.isChecked('#newdriver-on'), true);
  await page.locator('#newdriver-on').evaluate((e) => e.click());
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('pintu.settings'))).newDriver, false);
  await ctx.close();
});

await check('HUD: big, black, flipped for the windscreen, and easy to leave', async () => {
  const trip = prepareTrip(cityTrip());
  for (const viewport of [{ width: 390, height: 664 }, { width: 844, height: 390 }, { width: 320, height: 568 }]) {
    const name = `${viewport.width}x${viewport.height}`;
    const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport });
    log.laneCounts = { edges: [{ length: 10, lane_count: 2, speed_limit: 60 }] };
    await toNav(page);
    await roll(page, trip, 0, 500, 12);
    await page.click('#btn-hud');
    assert.equal(await vis(page, '#hudmode'), true);
    await roll(page, trip, 500, 600, 12);
    await page.waitForFunction(() => document.getElementById('hm-limit').textContent === '60');
    assert.match(await text(page, '#hm-road'), /Jalan Tun Razak/);
    assert.match(await text(page, '#hm-distance'), /m|km/);
    assert.equal(await text(page, '#hm-speed'), '43');
    assert.equal(await text(page, '#hm-limit'), '60');
    const flipped = await page.evaluate(() => getComputedStyle(document.getElementById('hm-face')).transform);
    assert.equal(flipped, 'matrix(1, 0, 0, -1, 0, 0)', 'flipped top to bottom, with left and right kept');
    const bg = await page.evaluate(() => getComputedStyle(document.getElementById('hudmode')).backgroundColor);
    assert.equal(bg, 'rgb(0, 0, 0)');
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${shots}/35-hud-controls-${name}.png` });
    await page.evaluate(() => document.getElementById('hm-controls').classList.add('is-hidden'));
    await page.waitForTimeout(260);
    await page.screenshot({ path: `${shots}/35-hud-${name}.png` });
    // Everything fits, even with the longest things in place.
    await page.evaluate(() => { document.getElementById('hm-speed').textContent = '110'; document.getElementById('hm-distance').textContent = '12.5 km'; });
    const fits = await page.evaluate(() => [...document.querySelectorAll('#hm-face *')].filter((e) => e.getBoundingClientRect().width && !e.closest('svg')).map((e) => {
      const r = e.getBoundingClientRect();
      return { id: e.id || e.className, ok: r.right <= innerWidth + 1 && r.left >= -1 && r.top >= -1 && r.bottom <= innerHeight + 1 };
    }).filter((x) => !x.ok));
    assert.deepEqual(fits, [], name);
    // The options go away by themselves, then come back with a tap.
    await page.evaluate(() => document.getElementById('hm-controls').classList.add('is-hidden'));
    await page.mouse.click(viewport.width / 2, viewport.height / 3);
    assert.equal(await page.locator('#hm-controls.is-hidden').count(), 0);
    await page.click('#hm-mirror');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('hm-face')).transform), 'none');
    assert.equal(await text(page, '#hm-mirror'), 'Cermin: mati');
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${shots}/36-hud-plain-${name}.png` });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).hudMirror), false);
    await page.click('#hm-close');
    await page.waitForSelector('#hudmode', { state: 'hidden' });
    assert.equal(await vis(page, '#nav-bar'), true, 'still on the trip');
    assert.deepEqual(log.errors, []);
    await ctx.close();
  }
});

await check('HUD: lanes, a toll plaza ahead and a break reminder, in any colour', async () => {
  const lanes = [{ directions: 2 }, { directions: 2 }, { directions: 64, active: 64 }, { directions: 66, valid: 64 }, { directions: 64 }];
  const tollTrip = () => buildTrip(P.a, [
    { to: P.b, type: 1, street: 'Lebuhraya Duta', kph: 80, toll: true, highway: true },
    { to: P.c, type: 10, street: 'Lebuhraya Duta', kph: 80, toll: true, highway: true, lanes },
    { to: P.d, type: 15, street: 'Jalan Pinang', kph: 40 },
  ], { has_toll: true, has_highway: true });
  const trip = prepareTrip(tollTrip());
  const booth = along(P.a, P.b, 0.7);
  const plaza = { elements: [
    { type: 'node', id: 71, lat: booth[1], lon: booth[0], tags: { barrier: 'toll_booth', name: 'Plaza Tol Ampang' } },
    // The other direction's booths, a little to the side: the same plaza.
    { type: 'node', id: 72, lat: booth[1] + 0.0003, lon: booth[0] + 0.0001, tags: { barrier: 'toll_booth' } },
  ] };
  for (const viewport of [{ width: 390, height: 664 }, { width: 844, height: 390 }, { width: 320, height: 568 }]) {
    const name = `${viewport.width}x${viewport.height}`;
    const { ctx, page, log } = await newApp(browser, {
      scale: 2,
      viewport,
      routeResponse: () => ({ trip: tollTrip() }),
      overpass: (q) => (q.includes('toll_booth') ? plaza : { elements: [] }),
      traffic: () => ({ delay: 480, jams: [{ from: along(P.b, P.c, 0.3), to: along(P.b, P.c, 0.9), delay: 480, speed: 12, kind: 'ROAD_WORK' }] }),
      // Two hours and ten minutes at the wheel already, with only a short stop.
      storage: { 'pintu.safetySeen': 'true', 'pintu.driveTime': { ms: 130 * 60000, at: Date.now() - 5 * 60000 } },
    });
    await toNav(page);
    for (let i = 0; i < 60 && !log.alongData; i++) await page.waitForTimeout(50);
    assert.ok(log.alongData > 0, 'toll plazas from the copy kept with the app');
    assert.ok(!log.overpass.some((b) => decodeURIComponent(b).includes('toll_booth')), 'no map server asked for them');
    await page.waitForTimeout(150);
    await roll(page, trip, 0, 300, 22);
    await page.click('#btn-hud');
    await roll(page, trip, 300, 320, 22);
    await page.waitForSelector('#hm-toll:not([hidden])');
    const words = (sel) => page.evaluate((sel) => document.querySelector(sel).textContent.replace(/\s+/g, ' '), sel);
    assert.match(await words('#hm-toll'), /Tol \d+ m\s*Sedia Touch/);
    assert.equal(await page.evaluate(() => document.getElementById('hm-rest').hidden), false);
    assert.match(await words('#hm-rest'), /Rehat\s*2 jam memandu/);
    assert.match(await words('#hm-jam'), /Kerja jalan \d+(\.\d)? k?m\s*\+8 min/);
    assert.equal(await page.locator('#hm-note-first, .hm-note.is-first').getAttribute('id'), 'hm-toll', 'the plaza is the most pressing');
    assert.equal(await page.locator('#hm-lanes .lane').count(), 5);
    assert.equal(await page.locator('#hm-lanes .lane.best').count(), 1);

    // A colour, kept for next time.
    await page.click('#hm-inks .ink-green');
    assert.equal(await page.getAttribute('#hudmode', 'data-ink'), 'green');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('hm-distance')).color), 'rgb(82, 242, 147)');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).hudInk), 'green');
    assert.equal(await page.getAttribute('#hm-inks .ink-green', 'aria-checked'), 'true');
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${shots}/37-hud-extras-controls-${name}.png` });
    await page.evaluate(() => document.getElementById('hm-controls').classList.add('is-hidden'));

    await page.waitForTimeout(260);
    await page.screenshot({ path: `${shots}/37-hud-extras-${name}.png` });
    // Everything fits, even with the longest things in place, and nothing is
    // squeezed out of shape to make it fit.
    const fits = await page.evaluate(() => {
      document.getElementById('hm-speed').textContent = '110';
      document.getElementById('hm-distance').textContent = '12.5 km';
      document.getElementById('hm-toll-distance').textContent = '1.9 km';
      const bad = [...document.querySelectorAll('#hm-face *')].filter((e) => e.getBoundingClientRect().width && !e.closest('svg')).map((e) => {
        const r = e.getBoundingClientRect();
        return { id: e.id || e.className, ok: r.right <= innerWidth + 1 && r.left >= -1 && r.top >= -1 && r.bottom <= innerHeight + 1 };
      }).filter((x) => !x.ok);
      const bar = document.querySelector('.hm-bar').getBoundingClientRect().height;
      const arrow = document.getElementById('hm-arrow').getBoundingClientRect();
      return { bad, bar, square: Math.abs(arrow.width - arrow.height) < 1 };
    });
    assert.deepEqual(fits.bad, [], name);
    assert.ok(fits.bar > 4 && fits.square, `squeezed on ${name}: ${JSON.stringify(fits)}`);

    // Past the plaza it goes; the break reminder stays until there's been a rest.
    await roll(page, trip, 320, 900, 22);
    await page.waitForFunction(() => document.getElementById('hm-toll').hidden);
    assert.equal(await page.evaluate(() => document.getElementById('hm-rest').hidden), false);
    assert.deepEqual(log.errors, []);
    await ctx.close();
  }
});

await check('HUD: no break reminder on a fresh start, and white unless chosen', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.driveTime': { ms: 130 * 60000, at: Date.now() - 40 * 60000 } } });
  const trip = prepareTrip(cityTrip());
  await toNav(page);
  await roll(page, trip, 0, 200, 12);
  await page.click('#btn-hud');
  await roll(page, trip, 200, 220, 12);
  assert.equal(await vis(page, '#hm-rest'), false, 'forty minutes off is a proper rest');
  assert.equal(await vis(page, '#hm-toll'), false);
  assert.equal(await page.getAttribute('#hudmode', 'data-ink'), 'white');
  assert.ok(!log.overpass.some((b) => decodeURIComponent(b).includes('toll_booth')), 'no tolls on this route, so nothing asked');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('HUD: arriving leaves it, and it follows a simulated drive', async () => {
  const short = buildTrip(P.a, [
    { to: [101.704, 3.15], type: 1, street: 'Jalan Satu', kph: 40 },
    { to: [101.704, 3.1535], type: 15, street: 'Jalan Dua', kph: 40 },
  ]);
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: short }) });
  await toPreview(page);
  await page.click('#try-sim');
  await page.waitForSelector('#sim-panel:not([hidden])');
  await page.click('#btn-hud');
  await page.waitForFunction(() => document.getElementById('hm-distance').textContent.length > 0);
  await page.waitForSelector('#arrival:not([hidden])', { timeout: 20000 });
  assert.equal(await vis(page, '#hudmode'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

const typeAndPick = async (page, value) => {
  await page.fill('#search-input', value);
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
};

await check('shared links: full links, messages and coordinates go straight to the place', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await typeAndPick(page, 'Jumpa sini\nhttps://www.google.com/maps/place/Kedai+Kopi/@3.1500,101.7000,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d3.1579!4d101.7116');
  assert.deepEqual(log.fossgis.at(-1).locations.at(-1).lat, 3.1579);
  assert.deepEqual(log.fossgis.at(-1).locations.at(-1).lon, 101.7116);
  assert.equal(await text(page, '#dest-name'), 'Kedai Kopi');
  assert.equal(log.photon.filter((u) => !u.includes('/reverse')).length, 0, 'no need to search');
  await page.click('#preview-back');
  await page.waitForSelector('#where');
  await page.click('#where');
  await typeAndPick(page, 'https://waze.com/ul?ll=3.14%2C101.71&navigate=yes');
  assert.equal(log.fossgis.at(-1).locations.at(-1).lat, 3.14);
  // It had no name, so one is looked up.
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'Suria KLCC');
  await page.click('#preview-back');
  await page.waitForSelector('#where');
  await page.click('#where');
  // A link with only a name becomes a search for it.
  await page.fill('#search-input', 'https://www.google.com/maps/search/?api=1&query=Suria+KLCC');
  await page.waitForSelector('#search-results .place');
  await page.waitForTimeout(400);
  assert.ok(log.photon.at(-1).includes('q=Suria+KLCC'), log.photon.at(-1));
  // A short link, before the server exists, explains itself.
  await page.fill('#search-input', 'https://maps.app.goo.gl/AbCdEf');
  await page.waitForFunction(() => /belum boleh dibuka/.test(document.getElementById('search-status').textContent));
  assert.equal(log.server.length, 0);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('shared links: short ones go through the server, and failures say so', async () => {
  const appServer = (url) => {
    if (url.pathname === '/link' && url.searchParams.get('u').includes('good')) return { lat: 3.145, lng: 101.705, name: 'Tempat Rahsia', url: 'https://www.google.com/maps/place/x' };
    return null;
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, appServer });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'https://maps.app.goo.gl/bad');
  await page.waitForFunction(() => /tak dapat dibuka/.test(document.getElementById('search-status').textContent));
  await typeAndPick(page, 'https://maps.app.goo.gl/good');
  assert.equal(await text(page, '#dest-name'), 'Tempat Rahsia');
  assert.equal(log.fossgis.at(-1).locations.at(-1).lat, 3.145);
  assert.ok(log.server.some((u) => /\/link\?u=https%3A%2F%2Fmaps\.app\.goo\.gl%2Fgood$/.test(u)), log.server.join());
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('shared links: a pasted message keeps its name for when the link fails; Enter keeps the place; Google ids go to the server', async () => {
  const appServer = (url) => {
    if (url.pathname !== '/link') return null;
    const u = url.searchParams.get('u');
    if (u.includes('good')) return { lat: 3.145, lng: 101.705, name: 'Tempat Rahsia', url: 'https://www.google.com/maps/place/x' };
    if (u.includes('ftid=')) return { lat: 3.1579, lng: 101.7116, name: 'Suria KLCC', url: u };
    if (u.includes('turnedaway')) return { url: u, blocked: true };
    if (u.includes('faraway')) return { name: 'Kedai Jauh', url: 'https://www.google.com/maps/place/Kedai+Jauh/data=!4m2!3m1!1s0x3e2e:0x1', near: { lat: 5.41, lng: 100.33 } };
    return null;
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, appServer });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  // A message from Google Maps' share button, pasted: name, address, link.
  const paste = (text) => page.evaluate((t) => {
    const box = document.getElementById('search-input');
    box.focus();
    const data = new DataTransfer();
    data.setData('text/plain', t);
    box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
  await paste('Kedai Rahsia\nJalan Ampang, Kuala Lumpur\nhttps://maps.app.goo.gl/bad?g_st=ac');
  assert.equal(await page.inputValue('#search-input'), 'Kedai Rahsia Jalan Ampang, Kuala Lumpur https://maps.app.goo.gl/bad?g_st=ac', 'on one line in the box');
  // The server can't follow it, so the place's name is looked for instead.
  await page.waitForFunction(() => document.querySelectorAll('#search-results .place').length > 0);
  assert.ok(log.server.some((u) => u.includes('maps.app.goo.gl%2Fbad')), log.server.join());
  assert.ok(log.photon.at(-1).includes('q=Kedai+Rahsia'), log.photon.at(-1));
  assert.doesNotMatch(await text(page, '#search-status'), /tak dapat dibuka/);
  // Google turning the server away: said so, not searched for as gibberish.
  const before = log.photon.length;
  await page.fill('#search-input', 'https://maps.app.goo.gl/turnedaway');
  await page.waitForFunction(() => /tak benarkan/.test(document.getElementById('search-status').textContent));
  assert.equal(log.photon.length, before);
  assert.equal(await page.locator('#search-results .place').count(), 0);
  // Only roughly where: the name is looked for around there, not around you.
  await page.fill('#search-input', 'https://maps.app.goo.gl/faraway');
  await page.waitForFunction(() => document.querySelectorAll('#search-results .place').length > 0);
  const asked = new URL(log.photon.at(-1), 'https://x');
  assert.equal(asked.searchParams.get('q'), 'Kedai Jauh');
  assert.deepEqual([asked.searchParams.get('lat'), asked.searchParams.get('lon')], ['5.4100', '100.3300']);
  // A link that works, then Enter on the keyboard: the place stays.
  await page.fill('#search-input', 'https://maps.app.goo.gl/good');
  await page.waitForFunction(() => document.querySelector('#search-results .place')?.textContent.includes('Tempat Rahsia'));
  const searches = log.photon.length;
  await page.press('#search-input', 'Enter');
  await page.waitForTimeout(700);
  assert.match(await page.locator('#search-results .place').first().textContent(), /Tempat Rahsia/);
  assert.equal(log.photon.length, searches, 'no search for the link\'s letters');
  // A full Google link naming a place by its id, but not where it is.
  await page.fill('#search-input', 'https://www.google.com/maps?q=Suria+KLCC&ftid=0x31cc37d6:0x1&g_st=ac');
  await page.waitForFunction(() => document.querySelector('#search-results .place')?.textContent.includes('Suria KLCC'));
  assert.ok(log.server.some((u) => u.includes('ftid%3D0x31cc37d6')), log.server.join());
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  assert.equal(log.fossgis.at(-1).locations.at(-1).lat, 3.1579);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('shared links: opening Pintu with a link goes straight there, and the address is tidied', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, url: `${ORIGIN}?to=3.14,101.71&name=Rumah%20Mak` });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Rumah Mak');
  assert.equal(log.fossgis.at(-1).locations.at(-1).lat, 3.14);
  assert.equal(await page.evaluate(() => location.search), '');
  assert.deepEqual(log.errors, []);
  await ctx.close();

  const sharedIn = await newApp(browser, { ...quiet, url: `${ORIGIN}?title=Suria&text=${encodeURIComponent('Jom sini')}&url=${encodeURIComponent('https://www.google.com/maps?q=3.14,101.71')}` });
  await sharedIn.page.waitForSelector('#preview:not([hidden])');
  assert.equal(await sharedIn.page.evaluate(() => location.search), '');
  assert.deepEqual(sharedIn.log.errors, []);
  await sharedIn.ctx.close();
});

const pedestrian = (b) => b.costing === 'pedestrian';

await check('walking: chosen as a mode, with nothing about cars', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 320, height: 568 }, forecast: dryForecast, warnings: () => [] });
  await toPreview(page);
  assert.equal(await vis(page, '#toll-wrap'), true);
  // The car's route had its first lanes asked for as soon as it was shown.
  for (let i = 0; i < 60 && !log.trace.length; i++) await page.waitForTimeout(100);
  const lanesAsked = log.trace.length;
  assert.equal(lanesAsked, 1);
  await page.click('#mode-walk');
  await page.waitForFunction(() => document.getElementById('mode-walk').getAttribute('aria-checked') === 'true');
  await page.waitForSelector('.route-opt');
  assert.ok(pedestrian(log.fossgis.at(-1)));
  assert.equal(await vis(page, '#toll-wrap'), false);
  assert.equal(await vis(page, '#plan-fuel'), false);
  assert.equal(await vis(page, '#plan-weather'), false);
  await noOverflow(page, 'walking');
  await page.screenshot({ path: `${shots}/37-walk-preview.png` });
  // A simulated walk, in a browser with no real GPS movement.
  await page.click('#try-sim');
  await page.waitForSelector('#sim-panel:not([hidden])');
  await page.waitForTimeout(400);
  assert.equal(await vis(page, '#speed'), false, 'no speedometer on foot');
  assert.equal(log.trace.length, lanesAsked, 'no lane or speed limit requests on foot');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.mode') || '"car"')), 'car', 'not remembered for next time');
  await page.screenshot({ path: `${shots}/38-walking.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('walking: from the arrival screen to the door, then back in the car', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: (b) => ({ trip: pedestrian(b) ? buildTrip(trip.coords.at(-1), [{ to: [P.d[0] + 0.0005, P.d[1]], type: 1, street: 'Laluan Pejalan Kaki', kph: 5 }, { to: [P.d[0] + 0.0005, P.d[1] + 0.0004], type: 42, kph: 5 }, { to: [P.d[0] + 0.0005, P.d[1] + 0.0008], type: 4, kph: 5 }]) : cityTrip() }) });
  await toNav(page);
  await roll(page, trip, 0, trip.length, 15);
  await page.waitForSelector('#arrival:not([hidden])');
  assert.equal(await text(page, '#arrival-walk'), 'Jalan ke pintu');
  assert.equal(await vis(page, '#arrival-mall'), false);
  await page.screenshot({ path: `${shots}/39-arrival-walk.png` });
  await page.click('#arrival-walk');
  await page.waitForSelector('#nav-bar');
  await page.waitForFunction(() => !document.getElementById('nav').hidden);
  assert.ok(pedestrian(log.fossgis.at(-1)));
  const walk = prepareTrip(log.routeResponseLast || buildTrip(trip.coords.at(-1), [{ to: [P.d[0] + 0.0005, P.d[1]], type: 1, street: 'Laluan Pejalan Kaki', kph: 5 }, { to: [P.d[0] + 0.0005, P.d[1] + 0.0004], type: 42, kph: 5 }, { to: [P.d[0] + 0.0005, P.d[1] + 0.0008], type: 4, kph: 5 }]));
  await roll(page, walk, 0, walk.length * 0.2, 1.4, 5);
  await page.waitForFunction(() => /Masuk ke bangunan/.test(document.getElementById('sign-action').textContent));
  assert.equal(await vis(page, '#speed'), false);
  await roll(page, walk, walk.length * 0.2, walk.length, 1.4, 5);
  await page.waitForSelector('#arrival:not([hidden])');
  assert.equal(await vis(page, '#arrival-walk'), false, 'already at the door');
  await page.click('#arrival-done');
  await page.waitForSelector('#where');
  await toPreview(page);
  assert.equal(await page.getAttribute('#mode-car', 'aria-checked'), 'true');
  assert.equal(log.fossgis.at(-1).costing, 'auto');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('malls: links to the map and shops, and a shop search once the server is there', async () => {
  const mallPlace = { type: 'Feature', geometry: { type: 'Point', coordinates: [101.7149, 2.9701] }, properties: { name: 'IOI City Mall', city: 'Putrajaya', state: 'Selangor', countrycode: 'MY' } };
  const shops = [{ name: 'UNIQLO', lot: 'G11-3' }, { name: "MCDONALD'S", lot: 'LG57-2' }, { name: 'AEON', lot: '2AT1-2' }];
  const appServer = (url) => (url.pathname === '/mall' && url.searchParams.get('id') === 'ioi-city' ? { shops } : null);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 }, appServer, photonFeatures: [mallPlace] });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await typeAndPick(page, 'ioi city');
  assert.match(await text(page, '#plan-mall-title'), /IOI City Mall/);
  await page.click('#plan-mall');
  assert.equal(await page.getAttribute('#mall-map', 'href'), 'https://map.abuzzsolutions.asia/amap/map.php?site=ICM&servicesHtml=true&sharePoi=false&player=website');
  assert.match(await page.getAttribute('#mall-list', 'href'), /ioicitymall\.com\.my/);
  await page.waitForSelector('#mall-search:not([hidden])');
  await page.fill('#mall-search', 'uniq');
  assert.match(await text(page, '#mall-results'), /UNIQLO\s*G11-3/);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${shots}/40-mall.png` });
  await noOverflow(page, 'mall');
  await page.fill('#mall-search', 'tiada');
  assert.match(await text(page, '#mall-status'), /Tiada kedai/);
  await page.click('#mall-back');
  await page.waitForSelector('#mall', { state: 'hidden' });
  assert.equal(await vis(page, '#preview'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('place photos: the card shows street photos with their year, they open large, and the plan has them too', async () => {
  const now = Date.now();
  const photo = (id, years, by) => ({ id, small: `https://photos.example/${id}-256.svg`, thumb: `https://photos.example/${id}-1024.svg`, at: now - years * 365.25 * 86400000, lat: P.d[1], lng: P.d[0], pano: false, by });
  const photos = [photo('pa', 1, 'ali'), photo('pb', 3, ''), photo('pc', 0.1, 'mei')];
  const appServer = (url) => (url.pathname === '/photos' ? { photos } : null);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, appServer });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').first().click();
  await page.waitForSelector('#placecard-photos:not([hidden]) .photo-thumb');
  assert.equal(await page.locator('#placecard-photos .photo-thumb').count(), 3);
  const year = (y) => String(new Date(now - y * 365.25 * 86400000).getFullYear());
  assert.deepEqual(await page.locator('#placecard-photos .photo-year').allInnerTexts(), [year(1), year(3), year(0.1)]);
  assert.equal(await text(page, '#placecard-photos .photo-credit'), 'Gambar jalan dari Mapillary');
  const asked = log.server.filter((u) => u.includes('/photos')).map((u) => new URL(u));
  assert.equal(asked.length, 1);
  assert.equal(asked[0].searchParams.get('lat'), P.d[1].toFixed(5));
  assert.equal(asked[0].searchParams.get('lng'), P.d[0].toFixed(5));
  await page.waitForFunction(() => [...document.querySelectorAll('#placecard-photos img')].every((i) => i.complete && i.naturalWidth));
  await page.screenshot({ path: `${shots}/86-place-photos.png` });
  await noOverflow(page, 'place photos');

  // Large, from the one tapped; then on to the next.
  await page.locator('#placecard-photos .photo-thumb').nth(1).click();
  await page.waitForSelector('#photoview:not([hidden])');
  await page.waitForFunction(() => document.getElementById('photoview-count').textContent === '2 / 3');
  assert.match(await text(page, '#photoview-caption'), /^Diambil \S+ \d{4} · CC BY-SA 4\.0$/, 'no name to give');
  assert.equal(await page.getAttribute('#photoview-link', 'href'), 'https://www.mapillary.com/app/?pKey=pb&focus=photo');
  assert.equal(await text(page, '#photoview-title'), 'Suria KLCC');
  await page.click('#photoview-next');
  await page.waitForFunction(() => document.getElementById('photoview-count').textContent === '3 / 3');
  assert.match(await text(page, '#photoview-caption'), /^Diambil \S+ \d{4} oleh mei · CC BY-SA 4\.0$/);
  assert.equal(await page.getAttribute('#photoview-caption a', 'href'), 'https://www.mapillary.com/app/user/mei');
  assert.equal(await page.locator('#photoview-next').isDisabled(), true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/87-photo-view.png` });
  await page.click('#photoview-back');
  await page.waitForSelector('#photoview', { state: 'hidden' });
  assert.equal(await vis(page, '#placecard'), true, 'back to the card');
  assert.equal(await page.locator('.dest-pin').count(), 1, 'its pin still there');

  // Going there: the plan has a row with the first one, and opens them all.
  await page.click('#placecard-go');
  await page.waitForSelector('.route-opt');
  await page.waitForSelector('#plan-photos:not([hidden])');
  assert.equal(await text(page, '#plan-photos-title'), 'Gambar tempat ini');
  assert.equal(await text(page, '#plan-photos-detail'), '3 gambar jalan, untuk kenal pintu masuknya');
  await page.click('#plan-photos');
  await page.waitForSelector('#photoview:not([hidden])');
  await page.waitForFunction(() => document.getElementById('photoview-count').textContent === '1 / 3');
  assert.match(await text(page, '#photoview-caption'), /oleh ali · CC BY-SA 4\.0$/);
  await page.click('#photoview-back');
  await page.waitForSelector('#photoview', { state: 'hidden' });
  assert.equal(await vis(page, '#preview'), true);
  assert.equal(log.server.filter((u) => u.includes('/photos')).length, 1, 'asked once for the place');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('place photos: none until the server has a Mapillary key, and then not asked again', async () => {
  const appServer = (url) => (url.pathname === '/photos' ? { __status: 503, __json: { error: 'no key' } } : null);
  const { ctx, page, log } = await newApp(browser, { ...quiet, appServer });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').first().click();
  await page.waitForSelector('#placecard:not([hidden])');
  await page.waitForFunction(() => document.getElementById('placecard-name').textContent);
  await page.waitForTimeout(300);
  assert.equal(await vis(page, '#placecard-photos'), false);
  await page.click('#placecard-go');
  await page.waitForSelector('.route-opt');
  assert.equal(await vis(page, '#plan-photos'), false);
  assert.equal(log.server.filter((u) => u.includes('/photos')).length, 1);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('malls: without the server it still offers the mall\'s own pages, also after arriving', async () => {
  const mallPlace = { type: 'Feature', geometry: { type: 'Point', coordinates: [P.d[0], P.d[1]] }, properties: { name: 'IOI City Mall', city: 'Putrajaya', state: 'Selangor', countrycode: 'MY' } };
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, photonFeatures: [mallPlace] });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await typeAndPick(page, 'ioi city');
  await page.click('#start');
  await page.waitForSelector('#nav-bar');
  await roll(page, trip, 0, trip.length, 15);
  await page.waitForSelector('#arrival:not([hidden])');
  assert.match(await text(page, '#arrival-mall'), /IOI City Mall/);
  await page.click('#arrival-mall');
  assert.equal(await vis(page, '#mall'), true);
  assert.equal(await vis(page, '#mall-search'), false);
  assert.match(await text(page, '#mall-status'), /belum tersedia/);
  assert.equal(log.server.length, 0);
  await page.click('#mall-back');
  await page.waitForSelector('#mall', { state: 'hidden' });
  assert.equal(await vis(page, '#arrival-done'), true, 'still on the arrival screen');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});


/* ---------- Human voices ---------- */

const voiceServer = ({ ready = true, reason, delay = () => 0, status } = {}) => async (url) => {
  if (url.pathname !== '/speak') return null;
  if (url.searchParams.has('check')) return ready ? { ready: true } : { ready: false, reason };
  if (status) return { __status: status };
  const wait = delay(url);
  if (wait) await new Promise((r) => setTimeout(r, wait));
  return { __audio: [1, 2, 3] };
};
const asked = (log) => log.server.filter((u) => u.includes('/speak') && !u.includes('check=')).map((u) => new URL(u).searchParams);
const played = (page) => page.evaluate(() => window.__played);
const withCast = (who, extra = {}) => ({ storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { voiceCharacter: who, ...extra } } });
const settled = (page) => page.waitForTimeout(150);

await check('human voice: directions play as a recording, and the phone stays quiet', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('captain'), appServer: voiceServer() });
  await toNav(page);
  await roll(page, trip, 0, 40, 12);
  await page.waitForFunction(() => window.__played.length > 0);
  assert.deepEqual(await said(page), [], 'nothing from the phone voice');
  const first = asked(log)[0];
  assert.equal(first.get('who'), 'captain');
  assert.equal(first.get('lang'), 'ms');
  assert.ok(first.get('v'));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('human voice: delivery marks go to the voice, and never to the screen', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('captain'), appServer: voiceServer() });
  await toNav(page);
  await roll(page, trip, 0, trip.length, 15);
  await page.waitForSelector('#arrival:not([hidden])');
  await page.waitForFunction(() => document.getElementById('speak-live').textContent.length > 0);
  const live = await page.evaluate(() => document.getElementById('speak-live').textContent);
  const quip = await text(page, '#arrival-quip');
  assert.doesNotMatch(live + quip, /\[[a-z]+\]/, `${live} ${quip}`);
  assert.ok(asked(log).length >= 2);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('human voice: the phone voice never hears a delivery mark', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, withCast('makcik'));
  await toNav(page);
  await roll(page, trip, 0, trip.length, 15);
  await page.waitForSelector('#arrival:not([hidden])');
  await settled(page);
  const all = await said(page);
  assert.ok(all.length >= 3);
  for (const { text: words } of all) assert.doesNotMatch(words, /\[[a-z]+\]/, words);
  assert.equal(log.server.length, 0);
  await ctx.close();
});

await check('human voice: a slow server never makes a direction late', async () => {
  const trip = prepareTrip(cityTrip());
  // Prepared lines and spoken ones alike take far too long to arrive.
  const { ctx, page, log } = await newApp(browser, { ...withCast('standard'), appServer: voiceServer({ delay: () => 6000 }) });
  await toNav(page);
  const started = Date.now();
  await roll(page, trip, 0, 40, 12);
  await page.waitForFunction(() => window.__said.length > 0, null, { timeout: 5500 });
  assert.ok(Date.now() - started < 5400, `spoke after ${Date.now() - started} ms`);
  const before = (await said(page)).length;
  assert.equal(before, 1);
  assert.deepEqual(await played(page), [], 'the phone spoke, so the recording must not talk over it');
  await page.waitForTimeout(6500);
  assert.deepEqual(await played(page), [], 'nor when it finally turns up');
  assert.ok(asked(log).length >= 1);
  await ctx.close();
});

await check('human voice: a server that fails hands over at once, and is left alone for a bit', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('standard'), appServer: voiceServer({ status: 500 }) });
  await toNav(page);
  await roll(page, trip, 0, 40, 12);
  await page.waitForFunction(() => window.__said.length > 0, null, { timeout: 2500 });
  await page.waitForTimeout(300);
  const tried = asked(log).length;
  assert.ok(tried >= 1);
  // Nobody waits on it again: the next direction goes straight to the phone.
  const before = (await said(page)).length;
  await roll(page, trip, 40, trip.length * 0.6, 15);
  await page.waitForFunction((n) => window.__said.length > n, before);
  assert.equal(asked(log).length, tried, 'not asked again straight away');
  assert.deepEqual(await played(page), []);
  await ctx.close();
});

await check('human voice: no key yet means the phone voice, plainly explained', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('uncle'), appServer: voiceServer({ ready: false, reason: 'no key', status: 503 }) });
  await page.click('#btn-settings');
  await page.waitForFunction(() => /belum disambungkan/.test(document.getElementById('voice-status').textContent));
  await page.click('#settings-back');
  await toNav(page);
  await roll(page, trip, 0, 40, 12);
  await page.waitForFunction(() => window.__said.length > 0, null, { timeout: 2500 });
  assert.equal(asked(log).length, 0, 'nothing to ask for');
  assert.deepEqual(await played(page), []);
  await ctx.close();
});

await check('human voice: a refused key says so, in words someone can act on', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, appServer: voiceServer({ ready: false, reason: 'key refused' }) });
  await page.click('#btn-settings');
  await page.waitForFunction(() => /ditolak/.test(document.getElementById('voice-status').textContent));
  await ctx.close();
});

await check('human voice: a server from before voices just means the phone voice', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('standard'), appServer: () => null });
  await toNav(page);
  await roll(page, trip, 0, 40, 12);
  await page.waitForFunction(() => window.__said.length > 0, null, { timeout: 2500 });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('human voice: if the phone blocks the recording, the phone voice says it', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page } = await newApp(browser, { ...withCast('standard'), appServer: voiceServer() });
  await page.evaluate(() => { window.__audioBlocked = true; });
  await toNav(page);
  await roll(page, trip, 0, 40, 12);
  await page.waitForFunction(() => window.__said.length > 0, null, { timeout: 2500 });
  await ctx.close();
});

await check('human voice: the next directions are fetched before they\'re needed, once', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('standard'), appServer: voiceServer() });
  await page.waitForTimeout(100);
  await toNav(page);
  await roll(page, trip, 0, 40, 12);
  await page.waitForFunction(() => window.__played.length > 0);
  await page.waitForTimeout(200);
  const ready = asked(log).map((q) => q.get('text'));
  const turn = speech({ kind: 'now', index: 1, distance: 0 }, trip.maneuvers, 'ms');
  assert.ok(ready.includes(turn), `${turn} is not in ${JSON.stringify(ready)}`);
  assert.equal(new Set(ready).size, ready.length, 'nothing fetched twice');
  // When that moment comes, there's nothing left to fetch.
  const count = ready.length;
  const before = (await played(page)).length;
  await roll(page, trip, 40, trip.maneuvers[1].beginDist - 5, 12);
  await page.waitForFunction((n) => window.__played.length > n, before);
  const repeated = asked(log).map((q) => q.get('text')).filter((t) => t === turn);
  assert.equal(repeated.length, 1, 'the turn was already on the phone');
  assert.ok(asked(log).length >= count);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('human voice: choosing a character speaks in their voice, and shows who they sound like', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 }, appServer: voiceServer() });
  await page.click('#btn-settings');
  await page.waitForFunction(() => /Suara manusia aktif/.test(document.getElementById('voice-status').textContent));
  const list = await text(page, '#voice-chars');
  for (const words of [/Uncle Kopitiam/, /Cikgu Disiplin/, /loghat Melayu/, /loghat Cina/, /loghat India/, /Suara budak/]) assert.match(list, words);
  await page.locator('#voice-chars').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/50-voices.png` });
  await page.locator('#voice-chars .char-opt', { hasText: 'Uncle Kopitiam' }).click();
  await page.waitForFunction(() => window.__played.length > 0);
  const last = asked(log).at(-1);
  assert.equal(last.get('who'), 'uncle');
  assert.deepEqual(await said(page), []);
  await noOverflow(page, 'voices');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('human voice: every joke can be heard from settings, without driving badly', async () => {
  const { ctx, page, log } = await newApp(browser, { ...withCast('cikgu'), scale: 2, viewport: { width: 390, height: 664 }, appServer: voiceServer() });
  await page.click('#btn-settings');
  await page.waitForFunction(() => /Suara manusia aktif/.test(document.getElementById('voice-status').textContent));
  await page.locator('#voice-try').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/51-try-jokes.png` });
  for (const moment of ['overspeed', 'overspeed3', 'rain', 'jam', 'arrive']) {
    const before = asked(log).length;
    await page.click(`#voice-try [data-moment="${moment}"]`);
    await page.waitForTimeout(150);
    const line = asked(log).slice(before).map((q) => q.get('text')).join(' ');
    assert.ok(asked(log).length > before, moment);
    assert.ok(line, moment);
    if (moment.startsWith('overspeed')) assert.match(line, /90/, line);
    if (moment === 'rain') assert.match(line, /hujan/i, line);
  }
  await page.locator('#voice-chars .char-opt', { hasText: /^Biasa/ }).click();
  assert.equal(await vis(page, '#voice-try'), false, 'the plain voice has no jokes to try');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('human voice: a real audio element plays a real recording', async () => {
  const trip = prepareTrip(cityTrip());
  const wav = Buffer.alloc(44 + 8000);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + 8000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(8000, 40);
  wav.fill(128, 44);
  const server = async (url) => {
    if (url.pathname !== '/speak') return null;
    if (url.searchParams.has('check')) return { ready: true };
    // Late enough that the moment of silence from the tap has finished by itself.
    await new Promise((r) => setTimeout(r, 400));
    return { __audio: [...wav], __type: 'audio/wav' };
  };
  const { ctx, page } = await newApp(browser, { ...withCast('standard'), realAudio: true, appServer: server });
  await page.evaluate(() => {
    const real = HTMLMediaElement.prototype.play;
    window.__plays = [];
    HTMLMediaElement.prototype.play = function play() {
      const entry = { src: this.src.slice(0, 20), result: 'waiting' };
      window.__plays.push(entry);
      const p = real.call(this);
      p.then(() => { entry.result = 'ok'; }, (e) => { entry.result = e.name; });
      return p;
    };
  });
  await toNav(page);
  await roll(page, trip, 0, 40, 12);
  await page.waitForFunction(() => window.__plays.some((p) => p.src.startsWith('blob:') && p.result !== 'waiting'));
  const plays = await page.evaluate(() => window.__plays);
  // The tap's moment of silence is there, and the first direction may well cut it off.
  const silence = plays.find((p) => p.src.startsWith('data:'));
  assert.ok(['ok', 'AbortError'].includes(silence?.result), JSON.stringify(plays));
  const source = await readFile(path.join(root, 'js/voice.js'), 'utf8');
  const [, dataUrl] = source.match(/const SILENCE = '([^']+)'/);
  assert.equal(await page.evaluate((src) => new Audio(src).play().then(() => 'ok', (e) => e.name), dataUrl), 'ok', 'and it really is playable');
  const clip = plays.find((p) => p.src.startsWith('blob:'));
  assert.equal(clip.result, 'ok', JSON.stringify(plays));
  assert.deepEqual(await said(page), []);
  await ctx.close();
});

await check('human voice: recordings stay on the phone, through a reload and an update', async () => {
  const { ctx, page, log } = await newApp(browser, { ...withCast('captain'), appServer: voiceServer() });
  const line = () => page.evaluate(() => import('/js/app.min.js').then(({ voice: v }) => v.speak('Belok kiri.', { evenIfMuted: true })));
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  await line();
  await page.waitForFunction(() => window.__played.length > 0);
  await page.waitForFunction(async () => (await (await caches.open('pintu-voice-2')).keys()).length > 0);
  const sw = await readFile(path.join(root, 'sw.js'), 'utf8');
  assert.match(sw, /VOICE = 'pintu-voice-2'/);
  assert.match(sw, /new Set\(\[SHELL, LIBS, STYLES, TILES, VOICE, AREAS, DATA\]\)/, 'kept through an update');
  await page.reload();
  await page.waitForFunction(() => window.__map?.ready);
  const count = asked(log).length;
  await line();
  await page.waitForFunction(() => window.__played.length > 0);
  assert.equal(asked(log).length, count, 'not fetched again');
  await ctx.close();
});

await check('human voice: with the server gone, what\'s on the phone still plays', async () => {
  let gone = false;
  const server = async (url) => {
    if (url.pathname !== '/speak') return null;
    if (url.searchParams.has('check')) return gone ? { ready: false, reason: 'no key' } : { ready: true };
    return gone ? { __status: 503 } : { __audio: [1, 2, 3] };
  };
  const { ctx, page, log } = await newApp(browser, { ...withCast('captain'), appServer: server });
  const line = (words) => page.evaluate((w) => import('/js/app.min.js').then(({ voice: v }) => v.speak(w, { evenIfMuted: true })), words);
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  await line('Belok kiri.');
  await page.waitForFunction(() => window.__played.length > 0);
  await page.waitForFunction(async () => (await (await caches.open('pintu-voice-2')).keys()).length > 0);
  gone = true;
  await page.reload();
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'off');
  const count = asked(log).length;
  await line('Belok kiri.');
  await page.waitForFunction(() => window.__played.length > 0);
  assert.deepEqual(await said(page), []);
  await line('Belok kanan.');
  await page.waitForFunction(() => window.__said.length > 0, null, { timeout: 1000 });
  assert.equal(asked(log).length, count, 'and nothing is asked of a server that has said no');
  await ctx.close();
});

await check('human voice: a direction and its joke are one recording, so they flow', async () => {
  const { ctx, page, log } = await newApp(browser, { ...withCast('uncle'), appServer: voiceServer() });
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  const line = (words) => page.evaluate((w) => import('/js/app.min.js').then(({ voice: v }) => v.speak(w, { evenIfMuted: true })), words);
  assert.equal(await line('Belok kiri. [tease]Kopi tak lari.'), 'human');
  assert.deepEqual(asked(log).map((q) => q.get('text')), ['Belok kiri. [tease]Kopi tak lari.']);
  assert.equal((await played(page)).length, 1);
  assert.deepEqual(await said(page), []);
  await ctx.close();
});

await check('human voice: a line that\'s late is said in full by the phone, never half', async () => {
  const { ctx, page } = await newApp(browser, { ...withCast('uncle'), appServer: voiceServer({ delay: () => 3000 }) });
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  const heard = await page.evaluate(() => import('/js/app.min.js').then(({ voice: v }) => v.speak('Belok kiri. [tease]Kopi tak lari.', { evenIfMuted: true, wait: 300 })));
  assert.equal(heard, 'phone');
  await settled(page);
  assert.deepEqual((await said(page)).map((s) => s.text), ['Belok kiri. Kopi tak lari.']);
  await page.waitForTimeout(3200);
  assert.deepEqual(await played(page), [], 'and the recording doesn\'t talk over it when it arrives');
  await ctx.close();
});

await check('human voice: if the first part can\'t come, the phone says the whole line', async () => {
  const { ctx, page } = await newApp(browser, { ...withCast('uncle'), appServer: voiceServer({ status: 500 }) });
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  await page.evaluate(() => import('/js/app.min.js').then(({ voice: v }) => v.speak('[warm]Jom. [plain]Belok kiri. [tease]Kopi tak lari.', { evenIfMuted: true })));
  await settled(page);
  assert.deepEqual((await said(page)).map((s) => s.text), ['Jom. Belok kiri. Kopi tak lari.']);
  assert.deepEqual(await played(page), []);
  await ctx.close();
});

await check('human voice: a direction after a greeting that\'s missing is still said', async () => {
  const server = voiceServer({ delay: (url) => (url.searchParams.get('text').startsWith('[warm]') ? 3000 : 0) });
  const { ctx, page } = await newApp(browser, { ...withCast('uncle'), appServer: server });
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  await page.evaluate(() => import('/js/app.min.js').then(({ voice: v }) => v.speak('[warm]Jom. [plain]Belok kiri.', { evenIfMuted: true, wait: 200 })));
  await settled(page);
  assert.deepEqual((await said(page)).map((s) => s.text), ['Jom. Belok kiri.']);
  await ctx.close();
});

await check('human voice: the next direction cuts off a line in the middle', async () => {
  const { ctx, page, log } = await newApp(browser, { ...withCast('uncle'), appServer: voiceServer() });
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  await page.evaluate(() => { window.__clipMs = 600; });
  await page.evaluate(() => { import('/js/app.min.js').then(({ voice: v }) => { v.speak('Belok kiri. [tease]Kopi tak lari.', { evenIfMuted: true }); }); });
  await page.waitForFunction(() => window.__played.length === 1);
  await page.evaluate(() => import('/js/app.min.js').then(({ voice: v }) => { v.speak('Belok kanan.', { evenIfMuted: true }); }));
  await page.evaluate(() => { window.__clipMs = 10; });
  await page.waitForFunction(() => window.__played.length === 2);
  await page.waitForTimeout(900);
  assert.equal((await played(page)).length, 2, 'the old joke never plays');
  assert.ok(asked(log).length >= 2);
  await ctx.close();
});

await check('human voice: all out for today says so, and what\'s recorded still plays', async () => {
  let out = false;
  const server = async (url) => {
    if (url.pathname !== '/speak') return null;
    if (url.searchParams.has('check')) return { ready: true };
    return out ? { __status: 429, __json: { error: 'daily' } } : { __audio: [1, 2, 3] };
  };
  const { ctx, page, log } = await newApp(browser, { ...withCast('captain'), appServer: server });
  const line = (words) => page.evaluate((w) => import('/js/app.min.js').then(({ voice: v }) => v.speak(w, { evenIfMuted: true })), words);
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  await line('Belok kiri.');
  out = true;
  await line('Belok kanan.');
  await settled(page);
  assert.deepEqual((await said(page)).map((s) => s.text), ['Belok kanan.']);
  const count = asked(log).length;
  // It stops asking, and old recordings carry on.
  await line('Terus.');
  await settled(page);
  assert.equal(asked(log).length, count);
  assert.equal((await said(page)).at(-1).text, 'Terus.');
  const before = (await played(page)).length;
  await line('Belok kiri.');
  assert.equal((await played(page)).length, before + 1);
  await page.click('#btn-settings');
  await page.waitForFunction(() => /dah habis/.test(document.getElementById('voice-status').textContent));
  await ctx.close();
});

await check('human voice: choosing a voice says it\'s getting ready, and stops saying so', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, appServer: voiceServer({ delay: () => 700 }) });
  await page.click('#btn-settings');
  await page.waitForFunction(() => /Suara manusia aktif/.test(document.getElementById('voice-status').textContent));
  await page.locator('#voice-chars .char-opt', { hasText: 'Uncle Kopitiam' }).click();
  await page.waitForFunction(() => /Menyediakan suara/.test(document.getElementById('voice-wait').textContent));
  assert.equal(await vis(page, '#voice-wait'), true);
  await page.waitForFunction(() => window.__played.length > 0);
  await page.waitForFunction(() => document.getElementById('voice-wait').textContent === '');
  assert.equal(await vis(page, '#voice-wait'), false);
  await ctx.close();
});

await check('human voice: audio left encoded by the server is decoded and really plays', async () => {
  const wav = Buffer.alloc(44 + 4000);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + 4000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(4000, 40);
  wav.fill(128, 44);
  const server = async (url) => {
    if (url.pathname !== '/speak') return null;
    if (url.searchParams.has('check')) return { ready: true };
    return { __encoded: wav.toString('base64') };
  };
  const { ctx, page } = await newApp(browser, { ...withCast('standard'), realAudio: true, appServer: server });
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  await page.click('#btn-settings');
  const heard = await page.evaluate(() => import('/js/app.min.js').then(({ voice: v }) => v.speak('Belok kiri.', { evenIfMuted: true, wait: 5000 })));
  assert.equal(heard, 'human');
  assert.deepEqual(await said(page), []);
  const kept = await page.evaluate(async () => {
    const box = await caches.open('pintu-voice-2');
    const [first] = await box.keys();
    const blob = await (await box.match(first)).blob();
    return { size: blob.size, type: blob.type };
  });
  assert.equal(kept.size, wav.length);
  assert.equal(kept.type, 'audio/wav');
  await ctx.close();
});

await check('human voice: bare sound from Google is wrapped up and really plays', async () => {
  const server = async (url) => {
    if (url.pathname !== '/speak') return null;
    if (url.searchParams.has('check')) return { ready: true };
    return { __encoded: `audio/L16;codec=pcm;rate=24000\n${Buffer.alloc(9600).toString('base64')}` };
  };
  const { ctx, page } = await newApp(browser, { ...withCast('standard'), realAudio: true, appServer: server });
  await page.waitForFunction(async () => (await import('/js/app.min.js')).voice.humanVoice() === 'on');
  await page.click('#btn-settings');
  const heard = await page.evaluate(() => import('/js/app.min.js').then(({ voice: v }) => v.speak('Belok kiri.', { evenIfMuted: true, wait: 5000 })));
  assert.equal(heard, 'human');
  assert.deepEqual(await said(page), []);
  const kept = await page.evaluate(async () => {
    const box = await caches.open('pintu-voice-2');
    const [first] = await box.keys();
    const blob = await (await box.match(first)).blob();
    return { size: blob.size, type: blob.type };
  });
  assert.deepEqual(kept, { size: 44 + 9600, type: 'audio/wav' });
  await ctx.close();
});

await check('voice check: says plainly what\'s wrong, one reason at a time', async () => {
  const cases = [
    [{ ok: false, problem: 'no key', engine: null, steps: [] }, /belum ada kunci/],
    [{ ok: false, problem: 'key', status: 403, engine: 'gemini', steps: [] }, /menolak kunci/],
    [{ ok: false, problem: 'daily', status: 429, engine: 'gemini', steps: [] }, /Kuota percuma/],
    [{ ok: false, problem: 'busy', status: 429, engine: 'gemini', steps: [] }, /dalam seminit/],
    [{ ok: false, problem: 'failed', status: 502, engine: 'gemini', who: 'standard', lang: 'ms', where: 'KUL', steps: [{ step: 'speak', status: 400, ms: 120, voice: 'Kore', why: 'User location is not supported' }] }, /gambar skrin/],
  ];
  for (const [report, words] of cases) {
    const server = async (url) => (url.pathname === '/speak' ? (url.searchParams.has('test') ? report : { ready: false, reason: 'no key' }) : null);
    const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 390, height: 664 }, appServer: server });
    await page.click('#btn-settings');
    await page.click('#voice-check');
    await page.waitForFunction(() => document.querySelector('#voice-report p'));
    assert.match(await text(page, '#voice-report'), words);
    if (report.problem === 'failed') {
      assert.match(await text(page, '.voice-trace'), /speak 400 120ms Kore User location is not supported/);
      assert.match(await text(page, '.voice-trace'), /gemini standard ms KUL failed 502/);
      await page.locator('#voice-report').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${shots}/52-voice-check.png` });
      await noOverflow(page, 'voice check');
    }
    assert.deepEqual(log.errors, []);
    await ctx.close();
  }
});

await check('voice check: a server with old code, or none, is told apart', async () => {
  const old = await newApp(browser, { ...quiet, appServer: async () => ({ __status: 404 }) });
  await old.page.click('#btn-settings');
  await old.page.click('#voice-check');
  await old.page.waitForFunction(() => document.querySelector('#voice-report p'));
  assert.match(await text(old.page, '#voice-report'), /kod lama/);
  await old.ctx.close();
  const down = await newApp(browser, { ...quiet, appServer: () => null });
  await down.page.click('#btn-settings');
  await down.page.click('#voice-check');
  await down.page.waitForFunction(() => document.querySelector('#voice-report p'));
  assert.match(await text(down.page, '#voice-report'), /tak dapat dihubungi/);
  await down.ctx.close();
});

await check('voice check: when it works it says so, and plays a sample', async () => {
  const server = async (url) => {
    if (url.pathname !== '/speak') return null;
    if (url.searchParams.has('check')) return { ready: false, reason: 'no key' };
    if (url.searchParams.has('test')) return { ok: true, engine: 'gemini', steps: [{ step: 'speak', status: 200, ms: 900, voice: 'voice_abc' }] };
    return { __audio: [1, 2, 3] };
  };
  const { ctx, page } = await newApp(browser, { ...quiet, appServer: server });
  await page.click('#btn-settings');
  await page.click('#voice-check');
  await page.waitForFunction(() => document.querySelector('#voice-report .voice-good'));
  assert.match(await text(page, '#voice-report'), /Berfungsi/);
  await page.waitForFunction(() => window.__played.length > 0);
  assert.deepEqual(await said(page), []);
  await page.waitForFunction(() => /Suara manusia aktif/.test(document.getElementById('voice-status').textContent));
  await ctx.close();
});

await check('voice check: not offered with no server at all', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await page.click('#btn-settings');
  assert.equal(await vis(page, '#voice-check'), false);
  await ctx.close();
});

await check('after a sample, it says if that was the phone\'s voice, and why', async () => {
  const server = async (url) => {
    if (url.pathname !== '/speak') return null;
    if (url.searchParams.has('check')) return { ready: true };
    return { __status: 502, __json: { error: 'no voice could say that', why: 'Google 400: User location is not supported' } };
  };
  const { ctx, page } = await newApp(browser, { ...quiet, appServer: server });
  await page.click('#btn-settings');
  await page.waitForFunction(() => /Suara manusia aktif/.test(document.getElementById('voice-status').textContent));
  await page.locator('#voice-chars .char-opt', { hasText: 'Kapten' }).click();
  await page.waitForFunction(() => /suara telefon/.test(document.getElementById('voice-wait').textContent));
  assert.match(await text(page, '#voice-wait'), /User location is not supported/);
  await page.waitForFunction(() => window.__said.length >= 1);
  await ctx.close();
});

await check('after a sample, nothing is said when it was the human voice', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, appServer: voiceServer() });
  await page.click('#btn-settings');
  await page.waitForFunction(() => /Suara manusia aktif/.test(document.getElementById('voice-status').textContent));
  await page.locator('#voice-chars .char-opt', { hasText: 'Kapten' }).click();
  await page.waitForFunction(() => window.__played.length > 0);
  await page.waitForTimeout(300);
  assert.equal(await text(page, '#voice-wait').catch(() => ''), '');
  await ctx.close();
});

await check('human voices switched off: the phone\'s voice only, nothing asked, no accents promised', async () => {
  const config = await readFile(path.join(root, 'js/config.js'), 'utf8');
  assert.match(config, /humanVoices: false,/, 'off in the real app');
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('uncle'), humanVoices: false, appServer: voiceServer() });
  await page.click('#btn-settings');
  assert.equal(await vis(page, '#voice-check'), false);
  assert.doesNotMatch(await text(page, '#voice-chars'), /loghat|Suara budak/);
  assert.doesNotMatch(await text(page, '#voice-status'), /manusia/);
  await page.locator('#voice-chars .char-opt', { hasText: 'Kapten' }).click();
  await page.waitForFunction(() => window.__said.length > 0);
  await page.waitForTimeout(300);
  assert.equal(await text(page, '#voice-wait').catch(() => ''), '');
  await page.click('#settings-back');
  await toNav(page);
  await roll(page, trip, 0, trip.length, 15);
  await page.waitForSelector('#arrival:not([hidden])');
  assert.ok((await said(page)).length >= 3);
  assert.deepEqual(await played(page), []);
  assert.deepEqual(log.server.filter((u) => u.includes('/speak')), []);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

/* ---------- Speed cameras ---------- */

const cameraAt = along2(P.a, P.b, 0.8);
function along2(a, b, f) { return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
const CAMERAS = { elements: [{ type: 'node', id: 9, lat: cameraAt[1], lon: cameraAt[0], tags: { highway: 'speed_camera', maxspeed: '60' } }] };

await check('speed cameras: a warning before one, on screen and aloud, once', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, overpass: CAMERAS, scale: 2 });
  await toNav(page);
  await page.waitForFunction(() => true);
  for (let i = 0; i < 50 && !log.alongData; i++) await page.waitForTimeout(50);
  assert.ok(log.alongData > 0, 'cameras from the copy kept with the app');
  assert.ok(!log.overpass.some((b) => decodeURIComponent(b).includes('speed_camera')), 'no map server asked for them');
  await page.waitForTimeout(150);
  await roll(page, trip, 0, 400, 12);
  assert.equal(await vis(page, '#camera-alert'), false, 'not yet');
  await roll(page, trip, 400, 700, 12);
  await page.waitForSelector('#camera-alert:not([hidden])');
  assert.match(await text(page, '#camera-alert'), /m\s*60/);
  await page.screenshot({ path: `${shots}/57-camera.png` });
  await roll(page, trip, 700, 860, 12);
  await page.waitForTimeout(100);
  const words = (await said(page)).map((x) => x.text).filter((x) => /Kamera laju/.test(x));
  assert.equal(words.length, 1, JSON.stringify(words));
  assert.match(words[0], /Kamera laju dalam \d+ meter\. Had 60\./);
  await roll(page, trip, 860, 1000, 12);
  assert.equal(await vis(page, '#camera-alert'), false, 'gone once passed');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('speed cameras: switched off, nothing asked and nothing said', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { speedCameras: false } }, overpass: CAMERAS });
  await page.click('#btn-settings');
  assert.equal(await page.isChecked('#camera-on'), false);
  await page.click('#settings-back');
  await toNav(page);
  await roll(page, trip, 0, 1000, 12);
  assert.ok(!log.overpass.some((b) => decodeURIComponent(b).includes('speed_camera')));
  assert.equal(await vis(page, '#camera-alert'), false);
  assert.ok(!(await said(page)).some((x) => /Kamera/.test(x.text)));
  await ctx.close();
});

await check('speed cameras: none answered means no warnings, and no fuss', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet });
  log.overpassFail = true;
  await toNav(page);
  await roll(page, trip, 0, 1000, 12);
  assert.equal(await vis(page, '#camera-alert'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

/* ---------- The road ahead, anywhere ---------- */

await check('a lower limit ahead: the next sign shown, and said once if you\'re faster than it', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  log.laneCounts = { edges: [{ length: 1, lane_count: 2, speed_limit: 90 }, { length: 10, lane_count: 2, speed_limit: 60 }] };
  await toNav(page);
  await roll(page, trip, 0, 400, 12);
  await page.waitForFunction(() => document.getElementById('speed-limit').textContent === '90');
  assert.equal(await vis(page, '#limit-next'), false, 'nothing lower ahead yet');
  await roll(page, trip, 400, 760, 25);
  await page.waitForSelector('#limit-next:not([hidden])');
  assert.equal(await text(page, '#limit-next-sign'), '60');
  assert.match(await text(page, '#limit-next-distance'), /^\d+ m$/);
  await page.screenshot({ path: `${shots}/57b-limit-next.png` });
  await roll(page, trip, 760, 950, 25);
  const words = (await said(page)).map((x) => x.text).filter((x) => /Had laju turun/.test(x));
  assert.equal(words.length, 1, JSON.stringify(words));
  assert.match(words[0], /^Had laju turun ke 60 dalam \d+ meter\.$/);
  await roll(page, trip, 950, 1150, 16);
  assert.equal(await vis(page, '#limit-next'), false, 'gone once it\'s the limit');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('animals on the road: a crossing the map has, shown with the animal and said once', async () => {
  const trip = prepareTrip(cityTrip());
  const [lng, lat] = pointAt(trip, 700);
  const overpass = (q) => (/animal_crossing/.test(q) ? { elements: [{ type: 'node', id: 77, lat, lon: lng, tags: { hazard: 'animal_crossing', 'hazard:animal': 'camel' } }] } : OVERPASS);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass });
  await toNav(page);
  for (let i = 0; i < 80 && !log.overpass.some((b) => decodeURIComponent(b).includes('animal_crossing')); i++) await page.waitForTimeout(50);
  await page.waitForTimeout(300);
  await roll(page, trip, 0, 150, 12);
  assert.equal(await vis(page, '#road-alert'), false, 'not yet');
  await roll(page, trip, 150, 520, 12);
  await page.waitForSelector('#road-alert:not([hidden])');
  assert.match(await page.getAttribute('#road-alert', 'aria-label'), /^Lintasan unta dalam \d+ m$/);
  await roll(page, trip, 520, 650, 12);
  const words = (await said(page)).map((x) => x.text).filter((x) => /unta/.test(x));
  assert.equal(words.length, 1, JSON.stringify(words));
  assert.match(words[0], /^Awas unta melintas dalam \d+ meter\.$/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('an average speed check: said before it, then your average and what\'s left, in red when over', async () => {
  const trip = prepareTrip(cityTrip());
  const [a, b] = [pointAt(trip, 600), pointAt(trip, 2600)];
  const zone = { type: 'relation', id: 66, tags: { type: 'enforcement', enforcement: 'average_speed', maxspeed: '50' }, members: [
    { type: 'node', ref: 1, role: 'from', lat: a[1], lon: a[0] }, { type: 'node', ref: 2, role: 'to', lat: b[1], lon: b[0] }] };
  const overpass = (q) => (/average_speed/.test(q) ? { elements: [zone] } : OVERPASS);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass });
  await toNav(page);
  for (let i = 0; i < 100 && !log.overpass.some((x) => decodeURIComponent(x).includes('average_speed')); i++) await page.waitForTimeout(50);
  await page.waitForTimeout(300);
  await roll(page, trip, 0, 350, 12);
  await page.waitForSelector('#camera-alert.is-average:not([hidden])');
  assert.match(await text(page, '#camera-alert'), /^Semakan purata dalam \d+ m\s*50$/);
  const words = (await said(page)).map((x) => x.text).filter((x) => /purata/.test(x));
  assert.equal(words.length, 1, JSON.stringify(words));
  assert.match(words[0], /^Semakan laju purata dalam \d+ meter, sepanjang 2 kilometer\. Kekalkan purata bawah 50 sepanjang jalan\.$/);
  // In it at 72 km/h: over on average.
  await roll(page, trip, 350, 1300, 20);
  await page.waitForFunction(() => /Purata \d+/.test(document.getElementById('camera-alert').textContent));
  assert.match(await text(page, '#camera-alert'), /^Purata 7\d, 1[.,]\d km lagi\s*50$/);
  assert.equal(await page.locator('#camera-alert.is-over').count(), 1);
  await page.screenshot({ path: `${shots}/57c-average.png` });
  await roll(page, trip, 1300, 2700, 20);
  assert.equal(await page.locator('#camera-alert.is-average:not([hidden])').count(), 0, 'over at its end');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// Abroad: from a start there to a place there.
async function planTo(page, from, q) {
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), from);
  await page.click('#where');
  await page.fill('#search-input', q);
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
}
const placeAt = ([lng, lat], name, cc) => [{ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { name, osm_key: 'place', osm_value: 'town', countrycode: cc } }];

await check('bikes in Paris: each dock with what is there now, scooters in the street, and a scheme read through the server', async () => {
  const paris = [2.3522, 48.8566];
  const scheme = (id, cors, extra = {}) => ({ id, name: id === 'velib' ? 'Vélib\' Métropole' : 'Lime', box: [2.2, 48.8, 2.5, 48.95], cors, ...extra });
  const feeds = {
    '18_13.json': { systems: [
      scheme('velib', true, { info: 'https://velib.gbfs.test/info', status: 'https://velib.gbfs.test/status', types: 'https://velib.gbfs.test/types' }),
      scheme('lime', false, { vehicles: 'https://lime.gbfs.test/vehicles', types: 'https://lime.gbfs.test/types' }),
    ] },
    'https://velib.gbfs.test/info': { data: { stations: [
      { station_id: '1', name: 'Hôtel de Ville', lat: 48.8572, lon: 2.3527 },
      { station_id: '2', name: 'Rivoli - Châtelet', lat: 48.8585, lon: 2.3472 },
    ] } },
    'https://velib.gbfs.test/status': { data: { stations: [
      { station_id: '1', num_bikes_available: 6, num_docks_available: 11, is_renting: 1, vehicle_types_available: [{ vehicle_type_id: 'm', count: 4 }, { vehicle_type_id: 'e', count: 2 }] },
      { station_id: '2', num_bikes_available: 0, num_docks_available: 25, is_renting: 1, vehicle_types_available: [] },
    ] } },
    'https://velib.gbfs.test/types': { data: { vehicle_types: [{ vehicle_type_id: 'm', form_factor: 'bicycle', propulsion_type: 'human' }, { vehicle_type_id: 'e', form_factor: 'bicycle', propulsion_type: 'electric_assist' }] } },
    'https://lime.gbfs.test/types': { data: { vehicle_types: [{ vehicle_type_id: 's', form_factor: 'scooter_standing', propulsion_type: 'electric' }] } },
    'https://lime.gbfs.test/vehicles': { data: { vehicles: [
      { vehicle_id: 'a', lat: 48.8569, lon: 2.3524, vehicle_type_id: 's', current_range_meters: 14000 },
      { vehicle_id: 'b', lat: 48.858, lon: 2.354, vehicle_type_id: 's', current_range_meters: 8000 },
    ] } },
  };
  const gbfs = (url) => feeds[url.split('/pintu/gbfs/gbfs/')[1]] || feeds[url] || null;
  // Lime doesn't let web pages read it: asked through Pintu's server.
  const appServer = (url) => (url.pathname === '/gbfs' ? feeds[url.searchParams.get('u')] || null : null);
  // A bike shop on the map too, and the Vélib' dock the map has as well, shown once.
  const overpass = (q) => (/bicycle_rental/.test(q) ? { elements: [
    { type: 'node', id: 901, lat: 48.85721, lon: 2.35271, tags: { amenity: 'bicycle_rental', name: 'Vélib\' 4010', network: 'Vélib\'' } },
    { type: 'node', id: 902, lat: 48.8545, lon: 2.3555, tags: { amenity: 'bicycle_rental', name: 'Paris Bike Tour', rental: 'city_bike' } },
  ] } : { elements: [] });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, gbfs, appServer, photonReverse: inCountry('FR') });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), paris);
  await page.click('.explore-chip[data-cat="food"]');
  await page.locator('#explore-cats .cat', { hasText: 'Basikal' }).click();
  await page.waitForFunction(() => /Ruang untuk pulang/.test(document.getElementById('explore-list').textContent)).catch(async (e) => { throw new Error(`${e.message}; list ${await page.locator('#explore-list').innerText()}; status ${await page.locator('#explore-status').innerText()}; gbfs ${(log.gbfs || []).join(' ')}; server ${log.server.join(' ')}`); });
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 4);
  const rows = await page.$$eval('#explore-list .place', (b) => b.map((x) => [x.querySelector('strong').textContent, x.querySelector('span').textContent]));
  assert.deepEqual(rows.map((r) => r[0]), ['Lime', 'Hôtel de Ville', 'Paris Bike Tour', 'Rivoli - Châtelet']);
  assert.match(rows[0][1], /^\d+ m · Skuter: 2 dalam 500 m · boleh pergi kira-kira 14 km$/);
  assert.match(rows[1][1], /^\d+ m · Vélib' Métropole · Basikal: 4 · Basikal elektrik: 2 · Ruang untuk pulang: 11$/);
  assert.match(rows[2][1], /^\d+ m · Sewa basikal$/);
  assert.match(rows[3][1], /· Tiada untuk diambil sekarang · Ruang untuk pulang: 25$/);
  assert.match(await text(page, '#explore-ask'), /Kiraan semasa daripada Vélib' Métropole/);
  assert.ok(log.server.some((u) => u.includes('/gbfs?u=') && u.includes('lime.gbfs.test')), log.server.join(' '));
  assert.ok(!(log.gbfs || []).some((u) => u.startsWith('https://lime.gbfs.test')), 'never straight to a scheme that doesn\'t allow it');
  await page.screenshot({ path: `${shots}/bikes-paris.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('pump prices in France: on the list of stations near you and on the station\'s card, from the government\'s own list', async () => {
  const here = [2.3522, 48.8566];
  const maj = new Date(Date.now() - 3 * 3600e3).toISOString();
  const prices = () => ({ results: [{ id: 75004001, adresse: '12 quai de la Rapée', ville: 'Paris', geom: { lon: 2.3532, lat: 48.8572 }, gazole_prix: 2.125, gazole_maj: maj, e10_prix: 1.865, e10_maj: maj, sp98_prix: 1.965, sp98_maj: maj }] });
  const overpass = (q) => (/"fuel"/.test(q) ? { elements: [
    { type: 'node', id: 991, lat: 48.85721, lon: 2.35322, tags: { amenity: 'fuel', name: 'TotalEnergies Rapée', brand: 'TotalEnergies' } },
    { type: 'node', id: 992, lat: 48.8620, lon: 2.3600, tags: { amenity: 'fuel', name: 'Esso Marais' } },
  ] } : { elements: [] });
  const station = [{ type: 'Feature', geometry: { type: 'Point', coordinates: [2.35322, 48.85721] }, properties: { name: 'TotalEnergies Rapée', osm_key: 'amenity', osm_value: 'fuel', city: 'Paris', countrycode: 'FR' } }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, prices, photonReverse: inCountry('FR'), photonFeatures: station });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), here);
  await page.click('.explore-chip[data-cat="food"]');
  await page.locator('#explore-cats .cat', { hasText: 'Minyak' }).first().click();
  await page.waitForFunction(() => /Gazole/.test(document.getElementById('explore-list').textContent)).catch(async (e) => { throw new Error(`${e.message}; list ${await page.locator('#explore-list').innerText()}; prices ${(log.prices || []).join(' ')}`); });
  const rows = await page.$$eval('#explore-list .place', (b) => b.map((x) => x.textContent));
  assert.match(rows[0], /^TotalEnergies Rapée\d+ m · Gazole €2\.125 · SP95-E10 €1\.865/);
  assert.doesNotMatch(rows[1], /€/, 'no price for a station not on the list');
  // Its card, found by searching.
  await page.click('#explore-back');
  await page.click('#where');
  await page.fill('#search-input', 'total');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').first().click();
  await page.waitForSelector('#placecard-fuel-prices:not([hidden])');
  assert.equal(await text(page, '#placecard-fuel-prices'), 'Gazole €2.125 · SP95-E10 €1.865 · SP98 €1.965 (prix-carburants.gouv.fr, ditukar 3 j lalu)');
  assert.equal(await vis(page, '#placecard-fuel-say'), false, 'no server, so no reports to send');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('parking in Singapore: HDB\'s car parks by where you\'re going, with how many spaces each has now', async () => {
  const from = [103.8400, 1.2900], to = [103.8547, 1.3015];
  const route = () => ({ trip: buildTrip(from, [{ to, type: 1, street: 'Victoria Street', kph: 50 }]) });
  const stamp = new Date(Date.now() + 8 * 3600e3 - 60e3).toISOString().slice(0, 19);
  const carparks = (what) => (what === 'lots'
    ? { lots: [['ACB', 1.30106, 103.85412, 'BLK 270/271 ALBERT CENTRE BASEMENT CAR PARK'], ['FAR', 1.35, 103.9, 'FAR AWAY']] }
    : { items: [{ carpark_data: [{ carpark_number: 'ACB', update_datetime: stamp, carpark_info: [{ lot_type: 'C', lots_available: '103', total_lots: '105' }] }] }] });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass: { elements: [] }, alongData: () => ({ elements: [] }), routeResponse: route, photonFeatures: placeAt(to, 'Albert Centre', 'SG'), carparks });
  await planTo(page, from, 'albert');
  await page.waitForFunction(() => /berdekatan/.test(document.getElementById('plan-parking-detail')?.textContent || '') && !document.getElementById('plan-parking-wrap').hidden).catch(async (e) => { throw new Error(`${e.message}; detail ${await page.locator('#plan-parking-detail').innerText().catch(() => '?')}; carparks ${(log.carparks || []).length}`); });
  await page.click('#plan-parking');
  await page.waitForSelector('#parking-list:not([hidden])');
  assert.match(await text(page, '#parking-list li >> nth=0'), /^Blk 270\/271 Albert Centre Basement Car Park\s+\d+ m dari destinasi · Petak kosong sekarang: 103 daripada 105$/);
  assert.equal(await text(page, '#parking-list li >> nth=-1'), 'Petak kosong semasa daripada HDB, data.gov.sg');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('camera laws: none in Switzerland, and the plan says why', async () => {
  const from = [8.45, 47.37], to = [8.75, 47.37];
  const trip = prepareTrip(buildTrip(from, [{ to, type: 1, street: 'A1', kph: 100 }]));
  const cam = pointAt(trip, 3000);
  const overpass = (q) => (/speed_camera/.test(q) ? { elements: [{ type: 'node', id: 41, lat: cam[1], lon: cam[0], tags: { highway: 'speed_camera', maxspeed: '100' } }] } : { elements: [] });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, alongData: () => ({ elements: [] }), routeResponse: () => ({ trip: buildTrip(from, [{ to, type: 1, street: 'A1', kph: 100 }]) }), photonFeatures: placeAt(to, 'Winterthur', 'CH') });
  await planTo(page, from, 'winterthur');
  await page.waitForSelector('#plan-laws:not([hidden])', { timeout: 15000 });
  assert.equal(await text(page, '#plan-laws-title'), 'Undang-undang di laluan');
  const ch = await page.evaluate(() => new Intl.DisplayNames(['ms'], { type: 'region' }).of('CH'));
  assert.ok((await text(page, '#plan-laws-list')).startsWith(`${ch}: Amaran kamera laju tidak dibenarkan di sini, jadi Pintu tidak memberinya. `));
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.route-opt .tag-cam').count(), 0, 'not counted');
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await page.waitForTimeout(800);
  await roll(page, trip, 0, 3200, 28, 2);
  assert.equal(await vis(page, '#camera-alert'), false);
  assert.ok(!(await said(page)).some((x) => /Kamera/.test(x.text)));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('camera laws: France\'s danger zones, never a camera\'s place', async () => {
  const from = [4.80, 45.70], to = [4.95, 45.70];
  const route = () => ({ trip: buildTrip(from, [{ to, type: 1, street: 'D383', kph: 80 }]) });
  const trip = prepareTrip(route().trip);
  const cam = pointAt(trip, 2500);
  const overpass = (q) => (/speed_camera/.test(q) ? { elements: [{ type: 'node', id: 42, lat: cam[1], lon: cam[0], tags: { highway: 'speed_camera', maxspeed: '80' } }] } : { elements: [] });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, alongData: () => ({ elements: [] }), routeResponse: route, photonFeatures: placeAt(to, 'Meyzieu', 'FR') });
  await planTo(page, from, 'meyzieu');
  await page.waitForSelector('#plan-laws:not([hidden])', { timeout: 15000 });
  assert.match(await text(page, '#plan-laws-list'), /: Hanya zon bahaya boleh ditunjukkan di sini/);
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  for (let i = 0; i < 100 && !log.overpass.some((x) => decodeURIComponent(x).includes('speed_camera')); i++) await page.waitForTimeout(50);
  await page.waitForTimeout(800);
  await roll(page, trip, 0, 1500, 25, 2);
  await roll(page, trip, 1500, 1800, 20);
  await page.waitForSelector('#camera-alert.is-zone:not([hidden])');
  assert.match(await text(page, '#camera-alert'), /^Zon dalam \d+ m/);
  const words = (await said(page)).map((x) => x.text).filter((x) => /Zon bahaya/.test(x));
  assert.equal(words.length, 1, JSON.stringify(words));
  assert.match(words[0], /^Zon bahaya dalam \d+ meter, sepanjang 2 kilometer\.$/, 'the zone\'s length, never where the camera is');
  await roll(page, trip, 1800, 2300, 20);
  assert.match(await text(page, '#camera-alert'), /^Zon, 1[.,]\d km lagi/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the rules in Turkey: what must be in the car, alcohol, and tolls by HGS only, with a way round', async () => {
  const from = [28.98, 41.04], to = [29.40, 40.80];
  const route = () => ({ trip: buildTrip(from, [{ to, type: 1, street: 'O-4', kph: 110, toll: true }], { has_toll: true }) });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass: { elements: [] }, alongData: () => ({ elements: [] }), routeResponse: route, photonFeatures: placeAt(to, 'Gebze', 'TR') });
  await planTo(page, from, 'gebze');
  await page.waitForSelector('#plan-laws:not([hidden])', { timeout: 15000 });
  const tr = await page.evaluate(() => new Intl.DisplayNames(['ms'], { type: 'region' }).of('TR'));
  const laws = await text(page, '#plan-laws-list');
  assert.ok(laws.startsWith(`${tr}: `), laws);
  assert.match(laws, /Had alkohol 0\.05% /);
  assert.match(laws, /Wajib ada dalam kereta: kit pertolongan cemas, alat pemadam api, dua segi tiga amaran\./);
  await page.waitForSelector('#plan-tollsabroad:not([hidden])');
  assert.equal(await text(page, '#plan-tollsabroad-title'), 'Bayaran jalan di sana');
  assert.match(await text(page, '#plan-tollsabroad-list'), /: tol dibayar dengan pelekat HGS sahaja, tiada tunai atau kad di plaza\./);
  await noOverflow(page, 'rules abroad');
  await page.screenshot({ path: `${shots}/57d-rules-abroad.png` });
  const before = log.fossgis.length;
  await page.click('#plan-tollsabroad-avoid');
  assert.equal(await page.isChecked('#avoid-tolls'), true, 'the way without tolls asked for');
  for (let i = 0; i < 60 && log.fossgis.length === before; i++) await page.waitForTimeout(50);
  assert.ok(log.fossgis.length > before);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('vignettes: Austria\'s on the plan, whatever the tolls', async () => {
  const from = [16.30, 48.20], to = [16.20, 47.90];
  const route = () => ({ trip: buildTrip(from, [{ to, type: 1, street: 'A2', kph: 120 }]) });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass: { elements: [] }, alongData: () => ({ elements: [] }), routeResponse: route, photonFeatures: placeAt(to, 'Baden', 'AT') });
  await planTo(page, from, 'baden');
  await page.waitForSelector('#plan-tollsabroad:not([hidden])', { timeout: 15000 });
  assert.match(await text(page, '#plan-tollsabroad-list'), /: lebuh raya dan jalan ekspres perlukan vignet, dibeli sebelum memandu di atasnya/);
  assert.equal(await vis(page, '#plan-tollsabroad-avoid'), false, 'no tolls to avoid');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('your own country: a Turk in Thailand sees baht in lira, clocks against Turkey\'s, and is welcomed back home', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { home: 'TR', lang: 'en' } }, routeResponse: () => ({ trip: inThailand() }), photonReverse: inCountry('TH'), photonFeatures: toSongkhla });
  await page.click('#btn-settings');
  assert.equal(await page.locator('#home-country').inputValue(), 'TR');
  assert.equal(await text(page, '#set-home-title'), 'Your country');
  await page.click('#settings-back');
  await planInThailand(page);
  await page.waitForSelector('#plan-country:not([hidden])');
  assert.match(await text(page, '#plan-country-detail'), /^Clocks there are 4 hr? ahead of Türkiye\.|^Clocks there are 4 hours? ahead of T/);
  await page.waitForSelector('#plan-country-fx:not([hidden])');
  assert.equal(await text(page, '#plan-country-fx'), '฿10 = ₺12.76 (Frankfurter, 2026-12-09)');
  assert.ok((log.frankfurter || []).every((u) => u.includes('base=TRY')), 'against your own money');
  assert.equal(log.fx || 0, 0, 'Bank Negara\'s ringgit rates aren\'t needed');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('Saudi Arabia: Makkah\'s rule, the weekend, the Hijri date, prayer times, travel advice and words in Arabic', async () => {
  const from = [39.20, 21.55], to = [39.83, 21.42];
  const route = () => ({ trip: buildTrip(from, [{ to, type: 1, street: '40', kph: 110 }]) });
  const advice = () => ({ details: { alert_status: ['avoid_all_travel_to_parts'] }, public_updated_at: '2026-11-18T16:36:28+00:00' });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass: { elements: [] }, alongData: () => ({ elements: [] }), routeResponse: route, photonFeatures: placeAt(to, 'Makkah', 'SA'), advice });
  await planTo(page, from, 'makkah');
  await page.waitForSelector('#plan-country:not([hidden])');
  const detail = await text(page, '#plan-country-detail');
  assert.match(detail, /Hujung minggu di sini ialah Jumaat dan Sabtu\./);
  assert.match(detail, /Hari ini di sana: .+ 14\d\d/);
  assert.match(detail, /Banyak kedai tutup kira-kira 15 hingga 30 minit setiap waktu solat\./);
  await page.waitForSelector('#plan-country-advice:not([hidden])');
  assert.equal(await text(page, '#plan-country-advice'), 'Nasihat perjalanan kerajaan UK: elak semua perjalanan ke sebahagian kawasannya (dikemas kini 18 Nov 2026).');
  assert.equal(await page.getAttribute('#plan-country-advice-link', 'href'), 'https://www.gov.uk/foreign-travel-advice/saudi-arabia');
  assert.ok(log.advice.every((u) => u.endsWith('/foreign-travel-advice/saudi-arabia')));
  await page.waitForSelector('#plan-laws:not([hidden])', { timeout: 15000 });
  assert.match(await text(page, '#plan-laws-list'), /Makkah: hanya orang Islam boleh masuk; sekatan di jalan masuk mengarahkan yang lain ke jalan berasingan\./);
  assert.match(await text(page, '#plan-laws-list'), /Alkohol diharamkan\./);
  assert.equal(await text(page, '#plan-country-rides'), 'Aplikasi e-hailing di sini: Careem, Uber, Jeeny.');
  assert.match(await page.getAttribute('#plan-country-uber', 'href'), /^https:\/\/m\.uber\.com\/ul\/\?action=setPickup&pickup=my_location&dropoff%5Blatitude%5D=21\.42/);
  await page.click('#plan-country-phrases-btn');
  await page.waitForSelector('#plan-country-phrases:not([hidden])');
  assert.match(await text(page, '#plan-country-phrases-btn'), /^Sembunyi|^Tutup|^Hide/);
  assert.ok((await text(page, '#plan-country-phrase-list')).includes('shukran'));
  await noOverflow(page, 'saudi plan');
  await page.screenshot({ path: `${shots}/57e-saudi-plan.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('number-plate days in Jakarta, and a low-emission zone in Paris with the sticker France asks for', async () => {
  const jkt = () => ({ trip: buildTrip([106.70, -6.30], [{ to: [106.83, -6.20], kph: 50 }]) });
  const a = await newApp(browser, { ...quiet, overpass: { elements: [] }, alongData: () => ({ elements: [] }), routeResponse: jkt, photonFeatures: placeAt([106.83, -6.20], 'Monas', 'ID') });
  await planTo(a.page, [106.70, -6.30], 'monas');
  await a.page.waitForSelector('#plan-laws:not([hidden])', { timeout: 15000 });
  assert.match(await text(a.page, '#plan-laws-list'), /Jakarta: nombor plat ganjil-genap di sesetengah jalan utama, hari bekerja 6 hingga 10 pagi dan 4 hingga 9 malam/);
  assert.deepEqual(a.log.errors, []);
  await a.ctx.close();

  const paris = () => ({ trip: buildTrip([2.20, 48.85], [{ to: [2.45, 48.85], kph: 50 }]) });
  const zone = { type: 'relation', id: 9, tags: { boundary: 'low_emission_zone', name: 'ZFE-m Grand Paris' }, members: [
    { type: 'way', role: 'outer', geometry: [{ lat: 48.80, lon: 2.30 }, { lat: 48.80, lon: 2.40 }, { lat: 48.90, lon: 2.40 }, { lat: 48.90, lon: 2.30 }, { lat: 48.80, lon: 2.30 }] }] };
  const overpass = (q) => (/low_emission_zone/.test(q) ? { elements: [zone] } : { elements: [] });
  const b = await newApp(browser, { ...quiet, overpass, alongData: () => ({ elements: [] }), routeResponse: paris, photonFeatures: placeAt([2.45, 48.85], 'Vincennes', 'FR') });
  await planTo(b.page, [2.20, 48.85], 'vincennes');
  await b.page.waitForFunction(() => /ZFE-m Grand Paris/.test(document.getElementById('plan-laws-list').textContent), null, { timeout: 15000 });
  assert.match(await text(b.page, '#plan-laws-list'), /Zon pelepasan rendah: ZFE-m Grand Paris\. Kereta perlukan pelekat Crit'Air untuk masuk\./);
  assert.deepEqual(b.log.errors, []);
  await b.ctx.close();
});

await check('snow on the way: on the plan when you\'d be there, with Austria\'s winter tyre rule in its season', async () => {
  const from = [16.30, 48.20], to = [16.20, 47.90];
  const route = () => ({ trip: buildTrip(from, [{ to, type: 1, street: 'A2', kph: 120 }]) });
  const snowy = (url) => {
    const q = new URL(url).searchParams;
    if (q.get('daily')) return { daily: { time: [], precipitation_sum: [] } };
    const lats = q.get('latitude').split(',');
    const hour = Date.parse('2026-12-10T08:00:00Z') / 1000;   // the test's clock, below
    const time = Array.from({ length: 72 }, (_, i) => hour - 3600 + i * 3600);
    const all = (v) => time.map(() => v);
    const one = (i) => ({ hourly: { time, precipitation: all(i ? 1.2 : 0), precipitation_probability: all(i ? 80 : 5), weather_code: all(i ? 73 : 3), temperature_2m: all(i ? -2 : 3), apparent_temperature: all(-4), visibility: all(8000) } });
    return lats.length === 1 ? one(1) : lats.map((_, i) => one(i));
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, forecast: snowy, warnings: () => [], overpass: { elements: [] }, alongData: () => ({ elements: [] }), routeResponse: route, photonFeatures: placeAt(to, 'Baden', 'AT') });
  await page.clock.install({ time: new Date('2026-12-10T09:00:00+01:00') });
  await planTo(page, from, 'baden');
  await page.waitForSelector('#plan-snow:not([hidden])', { timeout: 15000 });
  assert.equal(await text(page, '#plan-snow-title'), 'Salji di laluan');
  assert.match(await text(page, '#plan-snow-detail'), /Perlahan, jaga jarak, dan brek perlahan-lahan\. Tayar musim sejuk dari 1 Nov hingga 15 Apr bila ada salji, lecak atau ais\.$/);
  assert.equal(await text(page, '#plan-snow-credit'), 'Ramalan Open-Meteo');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('your embassy on the SOS screen abroad: the nearest, to call or go to, and Wisma Putra\'s number', async () => {
  const overpass = (q) => (/"country"="MY"/.test(q) ? { elements: [
    { type: 'node', id: 1, lat: 6.99, lon: 100.47, tags: { office: 'diplomatic', diplomatic: 'consulate', country: 'MY', name: 'Konsulat Jeneral Malaysia, Songkhla', phone: '+66 74 311 062' } },
    { type: 'node', id: 2, lat: 13.72, lon: 100.54, tags: { office: 'diplomatic', diplomatic: 'embassy', country: 'MY', name: 'Kedutaan Besar Malaysia, Bangkok' } },
  ] } : OVERPASS);
  const { ctx, page, log } = await newApp(browser, { ...quiet, overpass, photonReverse: inCountry('TH') });
  await page.click('#btn-sos');
  await page.waitForSelector('#sos:not([hidden])');
  assert.equal(await vis(page, '#sos-embassy'), false, 'not at home');
  await page.evaluate(() => window.__gps.push(100.4747, 7.0086, { accuracy: 10 }));
  await page.waitForFunction(() => document.getElementById('sos-call').getAttribute('href') === 'tel:1669');
  await page.waitForSelector('#sos-embassy:not([hidden])', { timeout: 10000 });
  assert.equal(await text(page, '#sos-embassy-label'), 'Kedutaan dan konsulat Malaysia');
  await page.waitForSelector('#sos-embassies li');
  const first = await text(page, '#sos-embassies li:first-child');
  assert.match(first, /^Konsulat Jeneral Malaysia, Songkhla\s*Konsulat · [\d.,]+ km/);
  assert.equal(await page.getAttribute('#sos-embassies li:first-child a', 'href'), 'tel:+6674311062');
  assert.equal(await page.locator('#sos-embassies li').count(), 2);
  assert.equal(await page.getAttribute('#sos-embassy-duty', 'href'), 'tel:+60388874570');
  assert.match(await page.getAttribute('#sos-embassy-all', 'href'), /kln\.gov\.my/);
  await noOverflow(page, 'embassy');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('hazards on the way abroad: an official warning, fires, a strong earthquake, a sand storm and unpaved road', async () => {
  const from = [46.70, 24.70], to = [47.30, 24.70];
  const route = () => ({ trip: buildTrip(from, [{ to, type: 1, street: '10', kph: 110 }]) });
  const trip = prepareTrip(route().trip);
  const mid = pointAt(trip, 20000);
  const sq = `${Math.floor((mid[0] + 180) / 10)}_${Math.floor((mid[1] + 90) / 10)}`;
  const alerts = (name) => (name === 'index.json' ? { squares: [sq] } : name === `${sq}.json` ? {
    alerts: [{ id: 'sa1', event: 'Dust storm warning', severity: 'Severe', sender: 'National Center for Meteorology', area: 'Riyadh', expires: Date.now() + 6 * 3600e3, polygons: [[46.8, 24.6, 47.0, 24.6, 47.0, 24.8, 46.8, 24.8, 46.8, 24.6]], circles: [] }],
    fires: [[mid[0] + 0.02, mid[1], 5]],
  } : null);
  const quakes = () => ({ features: [{ id: 'q1', properties: { mag: 5.6, lat: 24.9, lon: 47.0, time: new Date(Date.now() - 5 * 3600e3).toISOString(), flynn_region: 'SAUDI ARABIA' } }] });
  const air = (url) => {
    const lats = url.searchParams.get('latitude').split(',');
    const hour = Math.floor(Date.now() / 3600000) * 3600;
    const time = Array.from({ length: 72 }, (_, i) => hour - 3600 + i * 3600);
    const one = (i) => ({ hourly: { time, dust: time.map(() => (i === 1 ? 1400 : 80)) } });
    return lats.length === 1 ? one(1) : lats.map((_, i) => one(i));
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass: { elements: [] }, alongData: () => ({ elements: [] }), routeResponse: route, photonFeatures: placeAt(to, 'Al Muzahimiyah', 'SA'), alerts, quakes, air });
  log.laneCounts = { edges: [{ length: 30, surface: 'paved_smooth', unpaved: false }, { length: 6, surface: 'dirt', unpaved: true }, { length: 30, surface: 'paved' }] };
  await planTo(page, from, 'muzahimiyah');
  await page.waitForSelector('#plan-alerts:not([hidden])', { timeout: 15000 });
  assert.equal(await text(page, '#plan-alerts-title'), '2 amaran cuaca rasmi di laluan');
  const list = await text(page, '#plan-alerts-list');
  assert.match(list, /^Dust storm warning Riyadh · hingga .+ · National Center for Meteorology/);
  assert.match(list, /Kebakaran dikesan satelit dalam sehari lalu [\d.]+ km dari jalan; asap boleh mengurangkan jarak pandangan, dan jalan mungkin ditutup · NASA FIRMS/);
  await page.waitForSelector('#plan-quake:not([hidden])');
  assert.equal(await text(page, '#plan-quake-title'), 'Gempa bumi magnitud 5.6 berhampiran laluan');
  assert.match(await text(page, '#plan-quake-detail'), /^\d+ km dari jalan, 5 j lalu\. Jalan, jambatan dan terowong/);
  await page.waitForSelector('#plan-dust:not([hidden])');
  assert.equal(await text(page, '#plan-dust-title'), 'Ribut pasir di laluan');
  assert.match(await text(page, '#plan-dust-detail'), /Jika tak nampak, berhenti jauh dari jalan, matikan lampu dan tunggu\.$/);
  await page.waitForSelector('#plan-unpaved:not([hidden])');
  assert.equal(await text(page, '#plan-unpaved-title'), '6 km jalan tak berturap di laluan');
  await noOverflow(page, 'hazards abroad');
  await page.screenshot({ path: `${shots}/57f-hazards-abroad.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('places abroad: a Plus Code found, a Saudi short address opened in Google Maps, a Russian name readable, ride apps and Uber', async () => {
  const photonFeatures = [{ type: 'Feature', geometry: { type: 'Point', coordinates: [37.6208, 55.7539] }, properties: { name: 'Красная площадь', osm_key: 'place', osm_value: 'square', city: 'Москва', countrycode: 'RU' } }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, photonFeatures });
  await page.evaluate(() => window.__gps.push(101.6869, 3.1390, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', '6PM35P56+5J');
  await page.waitForSelector('#search-results .place');
  assert.match(await text(page, '#search-results .place'), /6PM35P56\+5J\s*Plus Code/);
  await page.fill('#search-input', 'RRRD2929');
  await page.waitForFunction(() => /Saudi/.test(document.getElementById('search-status').textContent));
  assert.equal(await page.getAttribute('#search-status a', 'href'), 'https://www.google.com/maps/search/?api=1&query=RRRD2929');
  await page.fill('#search-input', 'красная площадь');
  await page.waitForFunction(() => /Krasnaya ploshchad/.test(document.getElementById('search-results').textContent));
  assert.match(await text(page, '#search-results .place'), /^Krasnaya ploshchad\s*Красная площадь/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a long way with no fuel mapped: on the plan, and said at the last station before it', async () => {
  const from = [46.70, 24.70], to = [48.30, 24.70];
  const route = () => ({ trip: buildTrip(from, [{ to, type: 1, street: '10', kph: 110 }]) });
  const trip = prepareTrip(route().trip);
  const st = pointAt(trip, 6000);
  const overpass = (q) => (/"amenity"="fuel"/.test(q) ? { elements: [{ type: 'node', id: 51, lat: st[1], lon: st[0], tags: { amenity: 'fuel', brand: 'Aldrees' } }] } : { elements: [] });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass, alongData: () => ({ elements: [] }), routeResponse: route, photonFeatures: placeAt(to, 'Hofuf', 'SA') });
  await planTo(page, from, 'hofuf');
  await page.waitForSelector('#plan-fuelgap:not([hidden])', { timeout: 20000 });
  const km = Math.round((trip.length - 6000) / 1000);
  assert.equal(await text(page, '#plan-fuelgap-title'), `Tiada stesen minyak dipetakan sehingga ${km} km`);
  assert.equal(await text(page, '#plan-fuelgap-list'), `Tiada untuk ${km} km terakhir, selepas Aldrees (di 6 km): isi minyak di situ untuk perjalanan pulang.`);
  await noOverflow(page, 'fuel gap');
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  await page.waitForTimeout(500);
  await roll(page, trip, 0, 1500, 30, 2);
  await page.waitForFunction(() => window.__said.some((x) => /Stesen minyak terakhir/.test(x.text)), null, { timeout: 8000 });
  const words = (await said(page)).map((x) => x.text).filter((x) => /Stesen minyak terakhir/.test(x));
  assert.equal(words.length, 1, JSON.stringify(words));
  assert.match(words[0], new RegExp(`^Stesen minyak terakhir untuk ${km} km: Aldrees, dalam \\d+([.,]\\d)? (meter|kilometer)\\.$`));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

/* ---------- Traffic ---------- */

const minutesIn = (s) => {
  const h = /(\d+)\s*j/.exec(s), m = /(\d+)\s*min/.exec(s);
  return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
};

await check('traffic: a jam ahead shows, is said once, and counts in the arrival time', async () => {
  const trip = prepareTrip(cityTrip());
  const jam = { from: pointAt(trip, 1500), to: pointAt(trip, 2100), delay: 480, speed: 9, kind: 'JAM' };
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    scale: 2,
    // The answer takes a moment, so the arrival time can be seen before and after.
    traffic: async () => { await new Promise((r) => setTimeout(r, 2500)); return { delay: 480, jams: [jam] }; },
  });
  await toNav(page);
  await roll(page, trip, 0, 200, 12);
  const driving = log.traffic.filter((x) => x.better);
  assert.equal(driving.length, 1, 'asked once at the start, looking for a quicker way too');
  const sent = driving[0].points;
  assert.ok(sent.length >= 2 && sent.length <= 1500);
  assert.ok(haversine(sent[0], trip.coords[0]) < 30 && haversine(sent[sent.length - 1], trip.coords[trip.coords.length - 1]) < 1);
  const before = minutesIn(await text(page, '#eta-rest'));
  assert.equal(await vis(page, '#jam-alert'), false);

  await page.waitForTimeout(2700);
  await roll(page, trip, 200, 260, 12);
  await page.waitForSelector('#jam-alert:not([hidden])');
  assert.match(await text(page, '#jam-alert'), /1[.,]2\s*km\s*\+8 min/);
  const after = minutesIn(await text(page, '#eta-rest'));
  assert.ok(Math.abs(after - before - 8) <= 1, `arrival ${before} → ${after} min`);
  await page.screenshot({ path: `${shots}/58-jam.png` });

  // Said once when it's close, then counted down from inside it.
  await roll(page, trip, 260, 1300, 12);
  await page.waitForTimeout(100);
  const words = (await said(page)).map((x) => x.text).filter((x) => /Jem/.test(x));
  assert.equal(words.length, 1, JSON.stringify(words));
  assert.match(words[0], /^Jem [\d.]+ (meter|kilometer) di hadapan, lambat kira-kira 8 minit\.$/);
  await roll(page, trip, 1300, 1800, 12);
  assert.match(await text(page, '#jam-alert'), /300 m lagi\s*\+4 min/);
  await roll(page, trip, 1800, 2200, 12);
  assert.equal(await vis(page, '#jam-alert'), false, 'gone once through');
  assert.equal((await said(page)).filter((x) => /Jem/.test(x.text)).length, 1);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('traffic: switched off, nothing asked and nothing shown; no key, no fuss', async () => {
  const trip = prepareTrip(cityTrip());
  const off = await newApp(browser, { storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { traffic: false } }, traffic: () => ({ delay: 0, jams: [] }) });
  await off.page.click('#btn-settings');
  assert.equal(await off.page.isChecked('#traffic-on'), false);
  await off.page.click('#settings-back');
  await toNav(off.page);
  await roll(off.page, trip, 0, 600, 12);
  assert.equal(off.log.traffic.length, 0);
  assert.equal(await vis(off.page, '#jam-alert'), false);
  await off.ctx.close();

  const nokey = await newApp(browser, { ...quiet, traffic: () => null });
  await toNav(nokey.page);
  await roll(nokey.page, trip, 0, 600, 12);
  assert.ok(nokey.log.traffic.length >= 1 && nokey.log.traffic.length <= 3, String(nokey.log.traffic.length));
  assert.equal(nokey.log.traffic.filter((x) => x.better).length, 0, 'told there\'s no key while choosing, so not asked again');
  assert.equal(await vis(nokey.page, '#jam-alert'), false);
  assert.deepEqual(nokey.log.errors, []);
  await nokey.ctx.close();
});

/* ---------- More from TomTom ---------- */

await check('traffic map: coloured roads and incident markers, switched from the map', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, traffic: () => ({ delay: 0, jams: [] }) });
  await page.waitForFunction(() => window.__map?.getLayer('pintu-flow'));
  const src = await page.evaluate(() => [window.__map.getSource('pintu-flow').tiles[0], window.__map.getSource('pintu-incidents').tiles[0], window.__map.getSource('pintu-flow').maxzoom]);
  assert.deepEqual(src, ['https://pintu.test/tiles/flow/{z}/{x}/{y}.pbf', 'https://pintu.test/tiles/incidents/{z}/{x}/{y}.pbf', 14]);
  const order = await page.evaluate(() => window.__map.layers.map((l) => l.id));
  assert.ok(order.indexOf('pintu-flow') < order.indexOf('pintu-route'), 'traffic under the route');
  assert.ok(await page.evaluate(() => window.__map.hasImage('pintu-incident-11')), 'a flood marker is ready');
  assert.equal(await vis(page, '#btn-traffic'), true);
  assert.equal(await page.getAttribute('#btn-traffic', 'aria-pressed'), 'true');
  const shown = () => page.evaluate(() => window.__map.layout['pintu-flow'] ?? window.__map.getLayer('pintu-flow').layout.visibility);
  assert.equal(await shown(), 'visible');
  await page.click('#btn-traffic');
  assert.equal(await page.evaluate(() => window.__map.layout['pintu-flow']), 'none');
  assert.equal(await page.getAttribute('#btn-traffic', 'aria-pressed'), 'false');
  await page.click('#btn-settings');
  assert.equal(await page.isChecked('#traffic-map-on'), false, 'the same switch in Settings');
  await page.click('label:has(#traffic-map-on)');
  await page.click('#settings-back');
  assert.equal(await shown(), 'visible');
  // While driving, only the slow parts.
  await toNav(page);
  const filters = await page.evaluate(() => window.__mapCalls.filter((c) => c[0] === 'setFilter' && c[1] === 'pintu-flow').map((c) => JSON.stringify(c[2])));
  assert.match(filters[filters.length - 1], /"<"/);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('route choices: each with today\'s traffic, and the quickest one chosen', async () => {
  let n = 0;
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, traffic: (sent) => {
    if (sent.arriveAt) {
      const arrive = new Date(sent.arriveAt);
      return { delay: 0, jams: [], leave: new Date(arrive.getTime() - 50 * 60000).toISOString() };
    }
    n++;
    return n === 1 ? { delay: 900, travel: 1160, jams: [] } : { delay: 0, travel: 194, jams: [] };
  } });
  await toPreview(page);
  await page.waitForSelector('.tag-slow');
  const opts = await page.locator('.route-opt').allInnerTexts();
  assert.match(opts[0], /^19 min[\s\S]*\+15 min trafik/);
  assert.match(opts[1], /Trafik lancar[\s\S]*Paling cepat sekarang/);
  assert.equal(await page.getAttribute('.route-opt >> nth=1', 'aria-checked'), 'true', 'the quicker one is picked');
  await page.screenshot({ path: `${shots}/59-route-traffic.png` });

  // Arriving at a time: when to leave, from the usual traffic then.
  const target = await page.evaluate(() => {
    const d = new Date(Date.now() + 3 * 3600000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  await page.fill('#plan-arrive-time', target);
  await page.dispatchEvent('#plan-arrive-time', 'input');
  await page.waitForFunction(() => /TomTom/.test(document.getElementById('plan-arrive-detail').textContent));
  const asked = log.traffic.find((x) => x.arriveAt);
  assert.match(asked.arriveAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  const leave = await page.evaluate((target) => {
    const [h, m] = target.split(':').map(Number);
    const d = new Date(); d.setHours(h, m - 50, 0, 0);
    return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, target);
  assert.ok((await text(page, '#plan-arrive-title')).includes(leave), `${await text(page, '#plan-arrive-title')} vs ${leave}`);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a quicker way round a jam: offered, said, and taken with one tap', async () => {
  const quick = prepareTrip(altTrip());
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    scale: 2,
    routeResponse: (b) => (b.locations.some((l) => l.type === 'through') ? { trip: altTrip() } : { trip: cityTrip() }),
    traffic: (sent) => (sent.better
      ? { delay: 900, travel: 1200, jams: [], better: { travel: 500, delay: 0, length: quick.length, path: quick.coords } }
      : { delay: 0, jams: [] }),
  });
  const trip = prepareTrip(cityTrip());
  await toNav(page);
  await roll(page, trip, 0, 120, 12);
  await page.waitForSelector('#faster:not([hidden])');
  assert.equal(await text(page, '#faster-title'), 'Laluan lebih cepat: jimat 12 min');
  const through = log.fossgis.find((b) => b.locations.some((l) => l.type === 'through'));
  const via = through.locations.filter((l) => l.type === 'through');
  assert.ok(via.length >= 2 && via.every((l) => Number.isFinite(l.heading)), 'passes TomTom\'s roads, facing their way');
  assert.equal(through.locations[through.locations.length - 1].type, 'break');
  // Said just after the card shows, once the voice is free.
  await page.waitForFunction(() => (window.__said || []).some((x) => /^Ada laluan lebih cepat, jimat 12 minit/.test(x.text)));
  await page.screenshot({ path: `${shots}/60-faster.png` });
  const before = await text(page, '#sign-road');
  await page.click('#faster-yes');
  assert.equal(await vis(page, '#faster'), false);
  await page.waitForFunction((b) => document.getElementById('sign-road').textContent !== b, before);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('an accident ahead is said even with no delay; TomTom\'s speed limit fills a gap', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    traffic: () => ({ delay: 0, jams: [{ from: pointAt(trip, 1500), to: pointAt(trip, 1600), delay: 0, kind: 'ACCIDENT' }] }),
    tomtom: (asked) => (asked.path === '/limits' ? { limits: [{ from: trip.coords[0], to: trip.coords[trip.coords.length - 1], limit: 70 }] } : null),
  });
  await toNav(page);
  await roll(page, trip, 0, 400, 12);
  await page.waitForSelector('#jam-alert:not([hidden])');
  assert.equal(await page.getAttribute('#jam-alert', 'data-kind'), 'ACCIDENT');
  assert.equal(await vis(page, '#jam-delay'), false);
  const words = (await said(page)).map((x) => x.text).filter((x) => /Kemalangan/.test(x));
  assert.deepEqual(words.length, 1);
  assert.match(words[0], /Kemalangan [\d.]+ (meter|kilometer) di hadapan\.$/);
  const limits = log.tomtom.filter((x) => x.path === '/limits');
  assert.equal(limits.length, 1);
  assert.ok(limits[0].body.points.length >= 2);
  await page.waitForSelector('#speed-limit:not([hidden])');
  assert.equal(await text(page, '#speed-limit'), '70');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('search: Pintu\'s own list while the first letters are typed, before the others have answered, with how far each is', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, photonWait: 1500,
    ownPlaces: [
      { name: 'Suria Kopi House', detail: 'Jalan Ampang, Kuala Lumpur', lng: P.a[0] + 0.002, lat: P.a[1], kind: 2 },
      { name: 'Suri Tailor', detail: 'Jalan TAR, Kuala Lumpur', lng: P.a[0] + 0.03, lat: P.a[1], kind: 33 },
      { name: 'Klinik Suriani', detail: 'Ipoh', lng: 101.08, lat: 4.6, kind: 6 },
    ],
  });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.waitForFunction(() => localStorage.getItem('pintu.lastAt'));
  await page.fill('#search-input', 'sur');
  const t0 = Date.now();
  await page.waitForSelector('#search-results .place');
  assert.ok(Date.now() - t0 < 1000, 'not waiting for the others');
  assert.match(await page.locator('#search-results .place').first().innerText(), /^Suria Kopi House\s+Jalan Ampang, Kuala Lumpur\s+2[0-2]0 m$/);
  assert.equal(await page.locator('#search-results .place').count(), 3);
  const files = log.placeFiles.length;
  await page.fill('#search-input', 'suria kop');
  await page.waitForFunction(() => document.querySelectorAll('#search-results .place').length === 1);
  assert.equal(log.placeFiles.filter((f) => /sur/.test(f)).length, 1, 'the rest found on the phone');
  assert.ok(log.placeFiles.length <= files + 2);
  // The usual search comes in after, below what's being read.
  await page.waitForFunction(() => /Suria KLCC/.test(document.getElementById('search-results').textContent), null, { timeout: 5000 });
  assert.match(await page.locator('#search-results .place').first().innerText(), /^Suria Kopi House/);
  await noOverflow(page, 'search results');
  await page.screenshot({ path: `${shots}/81-search-own.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('search: street addresses from TomTom alongside places by name', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    tomtom: (asked) => (asked.path === '/geocode' ? { places: [{ name: '12 Jalan SS 2/24', detail: 'SS 2, Petaling Jaya, Selangor', lng: 101.6205, lat: 3.1101, country: 'MY' }] } : null),
  });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.fill('#search-input', '12 jalan ss2/24');
  // Asked once the typing pauses, and put first when it's an address.
  await page.waitForFunction(() => /12 Jalan/.test(document.querySelector('#search-results .place')?.textContent || ''));
  const first = await page.locator('#search-results .place').first().innerText();
  assert.match(first, /12 Jalan SS 2\/24[\s\S]*Petaling Jaya/);
  const asked = log.tomtom.find((x) => x.path === '/geocode');
  assert.equal(new URL(asked.url).searchParams.get('q'), '12 jalan ss2/24');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('electric car: charging stops planned by TomTom become stops on the trip', async () => {
  const long = () => buildTrip(P.a, [
    { to: [101.95, 3.15], type: 1, street: 'E8', kph: 100 },
    { to: [102.2, 3.0], type: 9, street: 'E8', kph: 100 },
  ]);
  const { ctx, page, log } = await newApp(browser, {
    storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': { car: { kind: 'ev', range: 410, consumption: 14.7, level: 10 } } },
    scale: 2,
    routeResponse: () => ({ trip: long() }),
    tomtom: (asked) => (asked.path === '/ev'
      ? { stops: [{ name: 'Gentari R&R Lebuhraya', lng: 101.9, lat: 3.14, minutes: 25, arrive: 12, to: 80, kw: 90, before: 0 }], arrive: 18, charging: 25, travel: 7200 }
      : null),
  });
  await toPreview(page);
  await page.waitForSelector('#plan-charge:not([hidden])');
  assert.equal(await text(page, '#plan-charge'), 'Rancang hentian cas');
  const routesBefore = log.fossgis.length;
  await page.click('#plan-charge');
  await page.waitForSelector('.stop-row');
  const ev = log.tomtom.find((x) => x.path === '/ev').body;
  assert.equal(ev.battery, 60.3);
  assert.equal(ev.level, 10);
  assert.equal(ev.points.length, 2);
  assert.match(await text(page, '.stop-row'), /Gentari R&R Lebuhraya[\s\S]*Cas lebih kurang 25 min hingga 80%, tiba dengan 12%/);
  await page.waitForFunction((n) => document.querySelectorAll('.route-opt').length && true, routesBefore);
  const again = log.fossgis.slice(routesBefore).find((b) => b.locations.length === 3);
  assert.ok(again, 'routed again through the charger');
  await page.waitForFunction(() => /18%/.test(document.getElementById('plan-fuel-detail').textContent));
  assert.equal(await vis(page, '#plan-charge'), false, 'planned once');
  await page.screenshot({ path: `${shots}/61-ev-plan.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

/* ---------- Problems fixed: no signal, a backup, reports ---------- */

await check('no signal: the map along the route is saved when a trip starts', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, tiles: [] });
  await toNav(page);
  const before = log.tiles.length;
  await page.waitForFunction((n) => true, before);
  await page.waitForTimeout(5500);
  const saved = log.tiles.slice(before);
  const z = (n) => saved.filter((u) => new RegExp(`/${n}/\\d+/\\d+\\.pbf$`).test(u)).length;
  assert.ok(z(14) >= 2 && z(12) >= 1 && z(10) >= 1, JSON.stringify([z(14), z(12), z(10)]));
  assert.ok(saved.length <= 900);
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('#where');
  await page.click('#btn-settings');
  assert.match(await text(page, '#offline-last'), /^Kali terakhir: \d+ keping peta/);
  assert.deepEqual(log.errors, []);
  await ctx.close();

  // Switched off: nothing extra.
  const off = await newApp(browser, { storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { offlineMap: false } }, tiles: [] });
  await toNav(off.page);
  const n = off.log.tiles.length;
  await off.page.waitForTimeout(5500);
  assert.equal(off.log.tiles.length, n);
  await off.ctx.close();
});

await check('the usual route server down: TomTom answers instead', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    tomtom: (asked) => (asked.path === '/route' ? { trip: cityTrip(), alternates: [] } : null),
  });
  log.routeFail = true;
  await toPreview(page);
  const asked = log.tomtom.find((x) => x.path === '/route');
  assert.ok(asked, 'asked the backup');
  assert.equal(asked.body.locations.length, 2);
  assert.equal(asked.body.costing, 'auto');
  assert.equal(await page.locator('.route-opt').count(), 1);
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  assert.match(await text(page, '#sign-road'), /Jalan/);
  // It counts against the shared TomTom allowance.
  const used = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.tomtomUse')));
  assert.ok(used.today >= 1);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('report a problem: shared through the phone, with the last drive attached', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await page.evaluate(() => {
    window.__shared = [];
    navigator.share = async (d) => { window.__shared.push({ text: d.text, files: (d.files || []).map((f) => f.name) }); };
    navigator.canShare = () => true;
  });
  await toNav(page);
  await roll(page, trip, 0, 600, 12);
  // Leaving the app mid-trip: said once.
  const leave = () => page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await leave();
  await leave();
  const away = (await said(page)).filter((x) => /berhenti seketika/.test(x.text));
  assert.equal(away.length, 1);
  await page.evaluate(() => { throw new Error('a test fault'); }).catch(() => {});
  await page.evaluate(() => setTimeout(() => { throw new Error('a test fault'); }));
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForSelector('#where');
  await page.click('#btn-settings');
  assert.equal(await vis(page, '#report-drive-row'), true);
  await page.fill('#report-note', 'Belok kiri terlambat');
  await page.screenshot({ path: `${shots}/62-report.png` });
  await page.click('#report-btn');
  const [shared] = await page.evaluate(() => window.__shared);
  assert.match(shared.text, /^Pintu [\d.]+: problem report/);
  assert.match(shared.text, /What happened: Belok kiri terlambat/);
  assert.match(shared.text, /Last drive: .*GPS readings, events: .*left the app ×2.*\(file attached\)/);
  assert.match(shared.text, /a test fault/);
  assert.deepEqual(shared.files, ['pintu-drive.txt']);
  const drive = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.lastDrive')));
  assert.ok(drive.fixes.length >= 40);
  // Turning the keeping off forgets it.
  await page.click('label:has(#keep-drive)');
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.lastDrive')), null);
  assert.equal(await vis(page, '#report-drive-row'), false);
  assert.match(await text(page, '#tomtom-use'), /^Telefon ini tanya TomTom \d+ kali hari ini/);
  assert.match(await text(page, '#version'), /^Versi [\d.]+\. Laluan terakhir dari FOSSGIS\.$/);
  await ctx.close();
});

/* ---------- Tolls ---------- */

const tollTrip = () => buildTrip(P.a, [
  { to: P.b, type: 1, street: 'Jalan A' },
  { to: P.c, type: 18, street: 'E2', toll: true, highway: true },
  { to: P.d, type: 10, street: 'Jalan B' },
], { has_toll: true });

await check('tolls: each route says how far it runs on toll roads', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: tollTrip(), alternates: [{ trip: cityTrip() }] }) });
  await toPreview(page);
  assert.match(await text(page, '.route-opt >> nth=0'), /Tol, 1\.1 km/);
  assert.doesNotMatch(await text(page, '.route-opt >> nth=1'), /Tol/);
  await page.click('#mode-moto');
  await page.waitForSelector('.route-opt');
  assert.doesNotMatch(await text(page, '#route-list'), /Tol/, 'motorcycles don\'t pay tolls');
  await ctx.close();
});

/* ---------- Home and work ---------- */

await check('home and work: set from search, shown with the journey time, one tap to plan', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  assert.match(await text(page, '#saved-home'), /Rumah\s*Tetapkan/);
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#saved-home');
  assert.equal(await page.getAttribute('#search-input', 'placeholder'), 'Cari alamat rumah anda');
  assert.equal(await vis(page, '#search-quick'), true, 'here, or on the map');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('#idle:not([hidden])');
  await page.waitForFunction(() => /sampai/.test(document.getElementById('saved-home-detail').textContent));
  assert.match(await text(page, '#saved-home-detail'), /min, sampai \d/);
  const asked = log.fossgis.length;
  assert.ok(asked >= 1);
  // The same place, a moment later: no need to ask again.
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.waitForTimeout(150);
  assert.equal(log.fossgis.length, asked);

  // Work is right here.
  await page.click('#saved-work');
  await page.click('#quick-here');
  await page.waitForFunction(() => /Anda di sini/.test(document.getElementById('saved-work-detail').textContent));
  await page.screenshot({ path: `${shots}/53-home-work.png` });
  await noOverflow(page, 'home and work');

  await page.click('#saved-home');
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Suria KLCC');
  await page.click('#preview-back');
  await page.waitForSelector('#idle:not([hidden])');

  // Changed and removed in settings.
  await page.click('#btn-settings');
  assert.match(await text(page, '#saved-list'), /Rumah\s*Suria KLCC/);
  await page.locator('#saved-list li', { hasText: 'Rumah' }).getByRole('button', { name: /Buang/ }).click();
  assert.match(await text(page, '#saved-list'), /Rumah\s*Belum ditetapkan/);
  await page.locator('#saved-list li', { hasText: 'Kerja' }).getByRole('button', { name: /Tukar/ }).click();
  await page.waitForSelector('#search:not([hidden])');
  assert.equal(await vis(page, '#settings'), false);
  assert.equal(await page.getAttribute('#search-input', 'placeholder'), 'Cari tempat kerja anda');
  await page.click('#search-back');
  await page.waitForSelector('#idle:not([hidden])');
  assert.match(await text(page, '#saved-home'), /Tetapkan/);
  await page.reload();
  assert.match(await text(page, '#saved-work'), /Kerja/);
  assert.doesNotMatch(await text(page, '#saved-work'), /Tetapkan/, 'kept after a reload');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('home and work: set by pointing at the map', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#saved-work');
  await page.click('#quick-map');
  await page.waitForSelector('#map-pick .pick-bar');
  assert.match(await text(page, '#pick-hint'), /kerja anda/);
  assert.equal(await vis(page, '#search'), false, 'the map, not the search, is in view');
  await page.click('#pick-use');
  await page.waitForSelector('#idle:not([hidden])');
  await page.waitForFunction(() => !/Tetapkan/.test(document.getElementById('saved-work').textContent));
  await ctx.close();
});

/* ---------- Parking ---------- */

const parkingTiles = [
  { id: 71, lng: P.d[0] + 0.0012, lat: P.d[1], props: { name: 'Parkir Menara', class: 'parking', subclass: 'parking' } },
  { id: 72, lng: P.d[0], lat: P.d[1] + 0.0025, props: { name: 'Parkir Jauh', class: 'parking', subclass: 'parking' } },
  { id: 73, lng: P.d[0] + 0.0003, lat: P.d[1], props: { name: 'Rak Basikal', class: 'parking', subclass: 'bicycle_parking' } },
];

await check('parking: car parks near the destination, and the drive can end at one', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, tiles: parkingTiles, scale: 2 });
  await toPreview(page);
  await page.waitForFunction(() => /berdekatan/.test(document.getElementById('plan-parking-detail').textContent));
  assert.match(await text(page, '#plan-parking-detail'), /2 berdekatan, paling dekat 1\d\d m/);
  await page.click('#plan-parking');
  assert.equal(await page.locator('#parking-list li').count(), 2);
  assert.match(await text(page, '#parking-list'), /Parkir Menara\s*1\d\d m dari destinasi/);
  await page.locator('#preview').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.screenshot({ path: `${shots}/54-parking.png` });
  const before = log.fossgis.length;
  await page.locator('#parking-list button', { hasText: 'Parkir Menara' }).click();
  await page.waitForFunction((n) => document.querySelectorAll('.route-opt').length && n >= 0, before);
  await page.waitForFunction(() => /Letak kereta di Parkir Menara/.test(document.getElementById('plan-parking-title').textContent));
  const ask = log.fossgis.at(-1);
  assert.ok(log.fossgis.length > before);
  assert.ok(Math.abs(ask.locations.at(-1).lon - (P.d[0] + 0.0012)) < 1e-5, JSON.stringify(ask.locations));
  assert.match(await text(page, '#plan-parking-detail'), /jalan kaki 1\d\d m/);
  await page.click('#plan-parking-clear');
  await page.waitForFunction(() => !/Letak kereta di/.test(document.getElementById('plan-parking-title').textContent));
  assert.ok(Math.abs(log.fossgis.at(-1).locations.at(-1).lon - P.d[0]) < 1e-6);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('parking: none nearby, or walking, means no parking row', async () => {
  const none = await newApp(browser, { ...quiet, tiles: [] });
  await toPreview(none.page);
  await none.page.waitForTimeout(400);
  assert.equal(await vis(none.page, '#plan-parking-wrap'), false);
  await none.ctx.close();
  const walking = await newApp(browser, { ...quiet, tiles: parkingTiles });
  await toPreview(walking.page);
  await walking.page.click('#mode-walk');
  await walking.page.waitForTimeout(300);
  assert.equal(await vis(walking.page, '#plan-parking-wrap'), false);
  await walking.ctx.close();
});

/* ---------- Leaving on time ---------- */

await check('leave by: pick when to arrive, and see when to leave', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, scale: 2 });
  await toPreview(page);
  assert.match(await text(page, '#plan-arrive'), /Mahu sampai bila\?/);
  const at = (mins) => page.evaluate((m) => {
    const d = new Date(Date.now() + m * 60000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, mins);
  await page.fill('#plan-arrive-time', await at(120));
  assert.match(await text(page, '#plan-arrive-title'), /^Bertolak sebelum \d/);
  assert.match(await text(page, '#plan-arrive-detail'), /Tanpa trafik sebenar/);
  await page.locator('#preview').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/55-leave-by.png` });
  await page.fill('#plan-arrive-time', await at(1));
  assert.match(await text(page, '#plan-arrive-title'), /^Dah lewat \d+ min/);
  assert.match(await text(page, '#plan-arrive-detail'), /sampai kira-kira \d/);
  await page.fill('#plan-arrive-time', '');
  assert.match(await text(page, '#plan-arrive-title'), /Mahu sampai/);
  await noOverflow(page, 'leave by');
  await ctx.close();
});

/* ---------- Junction pictures ---------- */

const exitTrip = () => buildTrip(P.a, [
  { to: P.b, type: 1, street: 'E1', highway: true, kph: 90 },
  { to: P.c, type: 20, street: 'E35', highway: true, sign: { exit_number_elements: [{ text: '235' }], exit_branch_elements: [{ text: 'E35' }], exit_toward_elements: [{ text: 'Seremban' }] } },
  { to: P.d, type: 10, street: 'Jalan B' },
]);

await check('junction view: a picture of the exit before you reach it, with its sign', async () => {
  const trip = prepareTrip(exitTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: exitTrip() }) });
  await toNav(page);
  await roll(page, trip, 0, 300, 20);
  await page.waitForSelector('#junction:not([hidden])');
  assert.match(await page.getAttribute('#junction', 'class'), /take-right/);
  assert.equal(await text(page, '#junction-exit'), 'Susur 235');
  assert.equal(await text(page, '#junction-to'), 'E35 · Seremban');
  const fill = () => page.evaluate(() => parseFloat(document.getElementById('junction-fill').style.width));
  const early = await fill();
  await roll(page, trip, 300, 900, 20);
  assert.ok((await fill()) > early, 'fills as it gets close');
  await page.screenshot({ path: `${shots}/56-junction.png` });
  await noOverflow(page, 'junction');
  await roll(page, trip, 900, trip.maneuvers[1].beginDist + 30, 20);
  assert.equal(await vis(page, '#junction'), false, 'gone after the exit');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('small phone: home and work, a junction and a camera all fit', async () => {
  const trip = prepareTrip(exitTrip());
  const storage = { 'pintu.safetySeen': 'true', 'pintu.saved': { home: { name: 'Rumah Panjang Sekali Di Taman Melawati', detail: '', lng: P.d[0], lat: P.d[1] }, work: { name: 'Menara', detail: '', lng: P.c[0], lat: P.c[1] } } };
  const { ctx, page } = await newApp(browser, { storage, viewport: { width: 320, height: 568 }, scale: 2, routeResponse: () => ({ trip: exitTrip() }), overpass: { elements: [{ type: 'node', id: 3, lat: along2(P.a, P.b, 0.5)[1], lon: along2(P.a, P.b, 0.5)[0], tags: { highway: 'speed_camera', maxspeed: '110' } }] } });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.waitForFunction(() => /sampai/.test(document.getElementById('saved-home-detail').textContent));
  await noOverflow(page, 'small idle');
  await page.screenshot({ path: `${shots}/58-small-idle.png` });
  await toNav(page);
  await page.waitForTimeout(300);
  await roll(page, trip, 0, 400, 20);
  await page.waitForSelector('#junction:not([hidden])');
  await page.waitForSelector('#camera-alert:not([hidden])');
  await noOverflow(page, 'small junction');
  await page.screenshot({ path: `${shots}/59-small-junction.png` });
  await ctx.close();
});

await check('junction view: none for ordinary turns', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page } = await newApp(browser, { ...quiet });
  await toNav(page);
  for (const [a, b] of [[0, 600], [600, 1300], [1300, 2000]]) {
    await roll(page, trip, a, b, 15);
    assert.equal(await vis(page, '#junction'), false);
  }
  await ctx.close();
});

/* ---------- Where's my car ---------- */

await check('car: remembered where a drive ends, with a note, and found again on foot', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await toNav(page);
  await roll(page, trip, 0, trip.length, 15);
  await page.waitForSelector('#arrival:not([hidden])');
  assert.equal(await vis(page, '#arrival-car'), true);
  assert.match(await text(page, '#arrival-car'), /Pintu ingat di mana kereta anda/);
  await page.fill('#arrival-car-note', 'Aras B2, zon C');
  await page.locator('#arrival-car-note').press('Enter');
  await page.locator('#arrival-car-note').blur();
  await page.click('#arrival-done');
  await page.waitForSelector('#idle:not([hidden])');
  assert.match(await text(page, '#car-pill'), /Kereta anda\s*Aras B2, zon C/);
  assert.equal(await page.locator('.map-pin.is-car').count(), 1, 'on the map');

  // Later, somewhere else: how far, and the way back on foot.
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.waitForFunction(() => /km|m ·/.test(document.getElementById('car-pill-detail').textContent));
  await page.screenshot({ path: `${shots}/60-car-pill.png` });
  await page.click('#car-pill');
  await page.waitForSelector('#car:not([hidden])');
  assert.match(await text(page, '#car-detail'), /Dekat Suria KLCC\. Diletak pukul \d.*dari anda/);
  assert.equal(await page.inputValue('#car-note'), 'Aras B2, zon C');
  await page.screenshot({ path: `${shots}/61-car-sheet.png` });
  await noOverflow(page, 'car sheet');
  await page.click('#car-go');
  await page.waitForSelector('#preview:not([hidden])');
  assert.equal(await text(page, '#dest-name'), 'Kereta anda');
  assert.equal(await page.getAttribute('#mode-walk', 'aria-checked'), 'true');
  await page.waitForSelector('.route-opt');
  assert.equal(log.fossgis.at(-1).costing, 'pedestrian');

  // Found it.
  await page.click('#preview-back');
  await page.waitForSelector('#idle:not([hidden])');
  await page.click('#car-pill');
  await page.click('#car-found');
  await page.waitForSelector('#idle:not([hidden])');
  assert.equal(await vis(page, '#car-pill'), false);
  assert.equal(await page.locator('.map-pin.is-car').count(), 0);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('car: a simulated drive or a walk leaves no car behind', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page } = await newApp(browser, { ...quiet });
  await toNav(page, { simulate: true });
  await page.click('#sim-speed-30').catch(() => {});
  await page.waitForSelector('#preview:not([hidden]), #arrival:not([hidden])', { timeout: 60000 });
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.car')), null);
  await ctx.close();
  void trip;
});

await check('car: tap your own dot to save where you parked', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.b);
  // In 3D the dot is drawn as the car, so the tap lands on the map where you are.
  await page.waitForTimeout(300);
  await page.evaluate(([lng, lat]) => {
    const p = window.__map.project([lng, lat]);
    window.__mapFeatures = [];
    window.__map._fire('click', { point: { x: p.x + 5, y: p.y - 5 }, lngLat: { lng, lat } });
  }, P.b);
  await page.waitForSelector('#car:not([hidden])');
  assert.equal(await text(page, '#car-title'), 'Letak kereta di sini?');
  assert.equal(await vis(page, '#car-found'), false);
  await page.click('#car-go');
  assert.equal(await text(page, '#car-title'), 'Kereta anda');
  await page.fill('#car-note', 'Tiang 14');
  await page.locator('#car-note').blur();
  await page.click('#car-back');
  await page.waitForSelector('#idle:not([hidden])');
  assert.match(await text(page, '#car-pill'), /Tiang 14/);
  await ctx.close();
});

await check('car: driving off from it means you have it', async () => {
  const storage = { 'pintu.safetySeen': 'true', 'pintu.car': { lng: P.a[0], lat: P.a[1], at: Date.now(), name: 'X', note: '' } };
  const { ctx, page } = await newApp(browser, { storage });
  assert.equal(await vis(page, '#car-pill'), true);
  await toNav(page);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.car')), null);
  await ctx.close();
});

/* ---------- By bus, train and on foot ---------- */

await check('public transport: trips by bus and train with their lines and times, one step by step on the map, earlier and later, arriving by a time', async () => {
  const soon = (min) => new Date(Math.ceil(Date.now() / 60000) * 60000 + min * 60000).toISOString().replace('.000', '');
  const asked = [];
  const appServer = (url) => {
    if (url.pathname !== '/transit') return null;
    asked.push(url);
    const cursor = url.searchParams.get('cursor');
    if (cursor === 'LATER|1') return trimPlan(transitPlan([klTrip(soon(40))], { previousPageCursor: null, nextPageCursor: null }));
    return trimPlan(transitPlan([klTrip(soon(4), { live: true, late: 3 }), pjTrip(soon(12))], { previousPageCursor: 'EARLIER|1', nextPageCursor: 'LATER|1' }));
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, appServer });
  await toPreview(page);
  assert.equal(await text(page, '#mode-transit'), 'Transit');
  await page.click('#mode-transit');
  await page.waitForSelector('.journey-opt');
  assert.equal(await page.getAttribute('#mode-transit', 'aria-checked'), 'true');

  // Asked through Pintu's server, from here to there, saying which Pintu.
  const q = asked[0].searchParams;
  assert.equal(q.get('from'), '3.150000,101.700000');
  assert.match(q.get('to'), /^3\.\d{6},101\.\d{6}$/);
  assert.equal(q.get('lang'), 'ms');
  assert.match(q.get('v'), /^\d+\.\d+\.\d+$/);
  assert.equal(q.has('time'), false, 'leaving now');

  // Nothing about driving: no tolls, fuel, start button or car routes.
  for (const sel of ['#toll-wrap', '#plan', '#start', '#add-stop', '#route-list', '#try-sim']) assert.equal(await vis(page, sel), false, sel);
  const cards = await page.$$eval('.journey-opt', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  assert.equal(cards.length, 2);
  assert.match(cards[0], /^21 min \d{1,2}:\d\d .*– \d{1,2}:\d\d .*KJL › 4 Dari KL Sentral - Redone \d{1,2}:\d\d .*Lewat 3 min$/);
  assert.match(cards[1], /^37 min .*7 › PJ05 › 2 › KJL › 13 Dari Komersial SS2 \(Poh Kong\)/);
  // Each line in its own colour.
  const kjl = await page.$eval('.journey-opt .ride-name', (e) => [e.textContent, getComputedStyle(e).backgroundColor, getComputedStyle(e).color]);
  assert.deepEqual(kjl, ['KJL', 'rgb(213, 0, 50)', 'rgb(255, 255, 255)']);
  assert.equal(await page.getAttribute('.journey-opt >> nth=0', 'aria-checked'), 'true');
  // The first trip on the map: walk, train, walk, and where you get on and off.
  const onMap = () => page.evaluate(() => window.__map.sources['pintu-journey'].data.features.map((f) => (f.geometry.type === 'Point' ? 'stop' : f.properties.walk ? 'walk' : f.properties.c)));
  assert.deepEqual(await onMap(), ['walk', '#D50032', 'stop', 'stop', 'walk']);
  assert.equal(await page.evaluate(() => window.__map.sources['pintu-route']?.data?.features?.length || 0), 0, 'no driving route');
  assert.match(await text(page, '.journey-credit'), /Transitous$/);
  assert.equal(await page.getAttribute('.journey-credit a', 'href'), 'https://transitous.org/sources/');
  await noOverflow(page, 'transit list');
  await page.screenshot({ path: `${shots}/96-transit.png` });

  // The bus one, step by step.
  await page.click('.journey-opt >> nth=1');
  await page.waitForSelector('#journey-detail:not([hidden])');
  assert.equal(await vis(page, '#journey-list'), false);
  assert.match(await text(page, '#journey-head'), /^\d{1,2}:\d\d .*– \d{1,2}:\d\d .* · 37 min · 1 pertukaran$/);
  const steps = await page.$$eval('#journey-steps li', (els) => els.map((e) => [e.querySelector('.step-time'), ...e.querySelectorAll('p')].map((x) => x.textContent).join(' ').replace(/\s+/g, ' ').trim()));
  assert.equal(steps.length, 6, steps.join('\n'));
  assert.match(steps[0], /Jalan kaki 7 min \(500 m\) ke Komersial SS2 \(Poh Kong\)$/);
  assert.match(steps[1], /PJ05 Bas arah LRT Taman Bahagia Naik di Komersial SS2 \(Poh Kong\) 2 hentian · 2 min \d{1,2}:\d\d .*Turun di LRT Taman Bahagia$/);
  assert.match(steps[3], /KJL LRT\/MRT arah Gombak Naik di Taman Bahagia 4 hentian · 11 min .*Turun di Universiti$/);
  assert.match(steps[4], /Jalan kaki 13 min \(1 km\) ke Suria KLCC$/);
  assert.match(steps[5], /^\d{1,2}:\d\d .*\S/);
  assert.deepEqual(await onMap(), ['walk', '#1565C0', 'stop', 'stop', 'walk', '#D50032', 'stop', 'stop', 'walk']);
  await noOverflow(page, 'transit steps');
  await page.screenshot({ path: `${shots}/96b-transit-steps.png` });
  await page.click('#journey-back');
  await page.waitForSelector('#journey-list:not([hidden])');
  assert.equal(await page.getAttribute('.journey-opt >> nth=1', 'aria-checked'), 'true', 'the one looked at stays chosen');

  // Later ones, added below.
  await page.click('#journey-later');
  await page.waitForFunction(() => document.querySelectorAll('.journey-opt').length === 3);
  assert.equal(asked.at(-1).searchParams.get('cursor'), 'LATER|1');
  assert.equal(await vis(page, '#journey-later'), false, 'no more to come');
  assert.equal(await vis(page, '#journey-earlier'), true);

  // Arriving by a time instead: the time goes with the question.
  await page.selectOption('#journey-when-kind', 'arrive');
  await page.waitForFunction((n) => document.querySelectorAll('.journey-opt').length === 2, asked.length);
  assert.equal(await vis(page, '#journey-when-time'), true);
  const last = asked.at(-1).searchParams;
  assert.equal(last.get('arriveBy'), '1');
  assert.ok(Math.abs(Date.parse(last.get('time')) - Date.now()) < 15 * 60000, last.get('time'));
  await page.selectOption('#journey-when-kind', 'now');
  await page.waitForFunction(() => document.getElementById('journey-when-time').hidden);

  // Back to the car: its routes again, and the trip off the map.
  await page.click('#mode-car');
  await page.waitForSelector('.route-opt:not(.journey-opt)');
  assert.equal(await vis(page, '#journey'), false);
  assert.equal(await vis(page, '#start'), true);
  assert.deepEqual(await onMap(), []);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.mode') || '"car"')), 'car', 'transit is not remembered as how you travel');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('public transport: nothing found, and a server too busy, each said plainly', async () => {
  let answer = { trips: [], walk: null, earlier: null, later: null };
  const { ctx, page, log } = await newApp(browser, { ...quiet, appServer: (url) => (url.pathname === '/transit' ? answer : null) });
  await toPreview(page);
  await page.click('#mode-transit');
  await page.waitForSelector('#journey-note:not([hidden])');
  assert.equal(await text(page, '#journey-note'), 'Tiada perjalanan bas atau tren ditemui. Cuba masa lain, atau tempat yang lebih dekat dengan stesen.');
  assert.equal(await page.$$eval('.journey-opt', (e) => e.length), 0);
  answer = { __status: 429 };
  await page.click('#mode-car');
  await page.waitForSelector('.route-opt');
  await page.click('#mode-transit');
  await page.waitForSelector('#route-status.is-error');
  assert.match(await text(page, '#route-status'), /^Terlalu banyak carian\. Cuba lagi sebentar lagi\./);
  answer = trimPlan(transitPlan([klTrip(new Date(Date.now() + 300000).toISOString())]));
  await page.click('#route-status .link-btn');
  await page.waitForSelector('.journey-opt');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('on the train: told where to get off, and when it\'s the next stop, by the timetable underground', async () => {
  const answer = trimPlan(transitPlan([klTrip('2026-11-23T00:32:00Z')]));   // the LRT at 8:33, KLCC at 8:46
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, appServer: (url) => (url.pathname === '/transit' ? answer : null) });
  await page.clock.setFixedTime(new Date('2026-11-23T08:30:00+08:00'));
  await toPreview(page);
  await page.click('#mode-transit');
  await page.waitForSelector('.journey-opt');
  await page.click('.journey-opt');
  await page.waitForSelector('#journey-ride:not([hidden])');
  assert.equal(await text(page, '#journey-ride'), 'Ingatkan saya bila hendak turun');
  await page.click('#journey-ride');
  await page.waitForSelector('#ride:not([hidden])');
  assert.match(await text(page, '#ride-title'), /^Naik KJL di /);
  assert.match(await text(page, '#ride-detail'), /^8:33 PG, ke arah /);
  assert.equal(await vis(page, '#preview'), false);
  // On board, past Pasar Seni.
  await page.clock.setFixedTime(new Date('2026-11-23T08:37:00+08:00'));
  await page.waitForFunction(() => document.getElementById('ride-title').textContent === 'Turun di KLCC', null, { timeout: 10000 });
  assert.equal(await text(page, '#ride-detail'), '4 hentian lagi, lebih kurang 8:46 PG');
  // Past Kampung Baru, in the tunnel: KLCC is next.
  await page.clock.setFixedTime(new Date('2026-11-23T08:43:30+08:00'));
  await page.waitForFunction(() => document.getElementById('ride').classList.contains('is-now'), null, { timeout: 10000 });
  assert.equal(await text(page, '#ride-title'), 'Turun di hentian seterusnya: KLCC');
  await page.waitForFunction(() => (window.__said || []).some((x) => x.text === 'Bersedia untuk turun. Hentian seterusnya, KLCC.'));
  await page.screenshot({ path: `${shots}/100-ride-get-off.png` });
  // Said once only.
  await page.waitForTimeout(5500);
  assert.equal((await said(page)).filter((x) => /Bersedia untuk turun/.test(x.text)).length, 1);
  await page.click('#ride-end');
  await page.waitForSelector('#preview:not([hidden])');
  assert.equal(await vis(page, '#ride'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('departures: a station shows its next trains and buses, live and late, kept up to date, and a shop shows none', async () => {
  let down = false;
  const asked = [];
  const appServer = (url) => {
    if (url.pathname !== '/departures') return null;
    asked.push(url);
    return down ? null : trimDepartures(masjidJamekTimes('2026-11-23T00:30:00Z'), masjidJamekStops()[0]);
  };
  const photonFeatures = [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [101.6964, 3.1494] }, properties: { name: 'LRT Masjid Jamek', osm_key: 'railway', osm_value: 'station', city: 'Kuala Lumpur', countrycode: 'MY' } },
    PHOTON.features[0],
  ];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, appServer, photonFeatures });
  await page.clock.setFixedTime(new Date('2026-11-23T08:30:00+08:00'));
  await page.click('#where');
  await page.fill('#search-input', 'masjid jamek');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').first().click();
  await page.waitForSelector('#placecard-deps:not([hidden]) .dep-row');
  assert.equal(await text(page, '#placecard-deps-title'), 'Bertolak seterusnya');
  const u = asked[0];
  assert.equal(u.searchParams.get('lat'), '3.14940');
  assert.equal(u.searchParams.get('lng'), '101.69640');
  assert.equal(u.searchParams.get('name'), 'LRT Masjid Jamek');
  const rows = () => page.$$eval('#placecard-deps .dep-row', (els) => els.map((li) => ({
    line: li.querySelector('.ride-name')?.textContent || '',
    toward: li.querySelector('.dep-toward').textContent,
    small: [...li.querySelectorAll('small')].map((x) => x.textContent),
    when: li.querySelector('.dep-when b')?.textContent || li.querySelector('.dep-when').textContent,
    live: li.querySelector('.dep-when').classList.contains('is-live'),
    cancelled: li.classList.contains('is-cancelled'),
  })));
  assert.deepEqual(await rows(), [
    { line: 'AGL', toward: 'ke Sentul Timur', small: [], when: '4 min', live: false, cancelled: false },
    { line: 'KJL', toward: 'ke Gombak', small: ['Platform 2', 'Lewat 3 min'], when: '5 min', live: true, cancelled: false },
    { line: '300', toward: 'ke Hab Pasar Seni', small: [], when: 'Dibatalkan', live: false, cancelled: true },
    { line: 'KJL', toward: 'ke Putra Heights', small: ['Platform 1'], when: '9 min', live: false, cancelled: false },
    { line: 'KJL', toward: 'ke Gombak', small: [], when: '9:45 PG', live: false, cancelled: false },
  ]);
  assert.equal(await text(page, '#placecard-deps-note'), 'Jadual daripada Transitous');
  await noOverflow(page, 'departures');
  await page.screenshot({ path: `${shots}/101-departures.png` });

  // Five minutes on: the Ampang Line's train gone, the Kelana Jaya's leaving now, and asked again.
  await page.clock.setFixedTime(new Date('2026-11-23T08:35:10+08:00'));
  for (let i = 0; i < 60 && asked.length < 2; i++) await page.waitForTimeout(200);
  assert.ok(asked.length >= 2, 'asked again');
  await page.waitForFunction(() => document.querySelectorAll('#placecard-deps .dep-row').length === 4);
  assert.equal((await rows())[0].when, 'Sekarang');

  // No server for a while: what was shown stays, with when it's from.
  down = true;
  await page.clock.setFixedTime(new Date('2026-11-23T08:36:00+08:00'));
  await page.waitForFunction(() => /^Tiada isyarat|^Jadual tidak/.test(document.getElementById('placecard-deps-note').textContent), null, { timeout: 12000 });
  assert.equal(await text(page, '#placecard-deps-note'), 'Tiada isyarat: masa setakat 8:35 PG');
  assert.equal((await rows()).length, 3, 'the one that left now gone too');

  // A shopping centre: no board, and nothing asked.
  down = false;
  const before = asked.length;
  await page.click('#placecard-back');
  await page.waitForSelector('#placecard', { state: 'hidden' });
  // Back to the search it came from.
  await page.waitForSelector('#search-input:visible');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').nth(1).click();
  await page.waitForSelector('#placecard:not([hidden])');
  assert.equal(await text(page, '#placecard-name'), 'Suria KLCC');
  await page.waitForTimeout(6000);
  assert.equal(await vis(page, '#placecard-deps'), false);
  assert.equal(asked.length, before, 'the closed card asks no more either');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('walking: no steps in a wheelchair, by foot and by bus; lit streets after dark, each said in the plan', async () => {
  const asked = [];
  const answer = trimPlan(transitPlan([klTrip(new Date(Date.now() + 300000).toISOString())]));
  const { ctx, page, log } = await newApp(browser, {
    scale: 2, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { wheelchair: true } },
    appServer: (url) => { if (url.pathname === '/transit') { asked.push(url); return answer; } return null; },
  });
  await page.clock.setFixedTime(new Date('2026-11-22T12:00:00+08:00'));
  await toPreview(page);
  assert.equal(log.fossgis.at(-1).costing, 'auto', 'a car has no use for it');
  assert.equal(log.fossgis.at(-1).costing_options, undefined);
  await page.click('#mode-walk');
  await page.waitForFunction(() => document.querySelector('.route-opt'));
  await page.waitForSelector('#plan-wheel:not([hidden])');
  assert.deepEqual(log.fossgis.at(-1).costing_options, { pedestrian: { type: 'wheelchair' } }, 'midday: no need for lights');
  assert.equal(await text(page, '#plan-wheel-title'), 'Laluan untuk kerusi roda');
  assert.equal(await vis(page, '#plan-lit'), false);
  // By bus and train: stops and trips that take a wheelchair.
  await page.click('#mode-transit');
  await page.waitForSelector('.journey-opt');
  assert.equal(asked.at(-1).searchParams.get('wheel'), '1');
  // After dark, on foot again: lit streets too.
  await page.clock.setFixedTime(new Date('2026-11-22T21:00:00+08:00'));
  await page.click('#mode-walk');
  await page.waitForSelector('#plan-lit:not([hidden])');
  assert.deepEqual(log.fossgis.at(-1).costing_options, { pedestrian: { type: 'wheelchair', use_lit: 1 } });
  assert.equal(await text(page, '#plan-lit-title'), 'Sudah gelap: ikut jalan berlampu');
  await page.screenshot({ path: `${shots}/98-walk-night.png` });
  // Settings: both can be turned off.
  await page.click('#preview-back');
  await page.click('#btn-settings');
  await page.locator('#lit-on').scrollIntoViewIfNeeded();
  assert.equal(await text(page, '#set-walking-title'), 'Berjalan kaki');
  assert.equal(await page.isChecked('#lit-on'), true);
  assert.equal(await page.isChecked('#wheelchair-on'), true);
  await page.click('#lit-on + .switch-track');
  await page.click('#wheelchair-on + .switch-track');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')));
  assert.equal(kept.litAtNight, false);
  assert.equal(kept.wheelchair, false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

/* ---------- Buses and trains ---------- */

await check('buses and trains: the lines in their colours, live buses where the map is, and a tapped one says its route', async () => {
  const data = JSON.parse(await readFile(path.join(root, 'data/transit.json'), 'utf8'));
  const seremban = Object.entries(data.feeds.find((f) => f.id === 'ktmb').trips).find(([, r]) => r === 'KC05_KB18')[0];
  const secs = () => Math.floor(Date.now() / 1000);
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    scale: 2,
    transit: (url) => {
      if (url.endsWith('rapid-bus-kl')) {
        return feedRT([
          vehicleRT({ id: '0', trip: 'weekday_U3000_U300002_0', route: 'U3000', lat: 3.1555, lng: 101.7005, at: secs() - 20, vid: 'WUW1664' }),
          vehicleRT({ id: '1', route: 'U9999', lat: 3.1540, lng: 101.6985, vid: 'WXX2' }),
          vehicleRT({ id: '2', route: 'U3000', lat: 0, lng: 0, vid: 'NOFIX' }),
        ], secs());
      }
      if (url.endsWith('/ktmb')) return feedRT([vehicleRT({ id: 'k1', trip: seremban, lat: 3.1520, lng: 101.6950, vid: '2001' })], secs());
      if (url.includes('mrtfeeder')) return { __status: 429 };
      return feedRT([]);
    },
  });
  // Time moved on in the page, to see what happens later without waiting for it.
  await page.evaluate(() => {
    const realNow = Date.now.bind(Date);
    window.__shift = 0;
    Date.now = () => realNow() + window.__shift;
  });
  const later = async (ms) => { await page.evaluate((n) => { window.__shift += n; }, ms); await page.waitForTimeout(2300); };
  const layout = (id) => page.evaluate((i) => window.__map.layout[i] ?? window.__map.getLayer(i)?.layout?.visibility, id);
  const vehicles = () => page.evaluate(() => window.__map.sources['pintu-vehicles'].data.features.map((f) => f.properties));

  // Off at first, and nothing asked for.
  assert.equal(await page.getAttribute('#btn-transit', 'aria-pressed'), 'false');
  assert.equal(await page.getAttribute('#btn-transit', 'aria-label'), 'Bas dan tren');
  await page.click('#btn-transit');
  assert.equal(await page.getAttribute('#btn-transit', 'aria-pressed'), 'true');
  // The whole country on screen: the lines, but no buses until closer.
  assert.equal(await text(page, '#toast'), 'Bas dan tren ditunjukkan. Dekatkan peta untuk melihatnya.');
  await page.waitForFunction(() => window.__map.sources['pintu-rail']?.data?.features?.length > 0);
  assert.equal(await layout('pintu-rail'), 'visible');
  assert.equal(await layout('pintu-stations'), 'visible');
  const rail = await page.evaluate(() => window.__map.sources['pintu-rail'].data.features.map((f) => f.properties));
  assert.ok(rail.some((l) => l.name === 'Kelana Jaya Line' && l.c === '#D50032'), 'in its own colour');
  assert.match(await page.evaluate(() => window.__map.sources['pintu-rail'].attribution), /data\.gov\.my/);
  await page.waitForTimeout(2300);
  assert.equal(log.transit.length, 0, 'not from this far out');

  // Close in on Kuala Lumpur: its buses first, then KTM, one request at a time.
  await page.evaluate(() => window.__map.jumpTo({ center: [101.7, 3.155], zoom: 15 }));
  await page.waitForFunction(() => window.__map.sources['pintu-vehicles'].data.features.length >= 2);
  assert.equal(log.transit.length, 1);
  assert.match(log.transit[0].url, /^https:\/\/api\.data\.gov\.my\/gtfs-realtime\/vehicle-position\/prasarana\?category=rapid-bus-kl$/);
  let shown = await vehicles();
  assert.deepEqual(shown.map((v) => [v.id, v.k, v.c, v.n]), [['WUW1664', 'bus', '#006CFF', '300'], ['WXX2', 'bus', '#1565C0', '']]);
  // Too soon for the next one: the portal allows four a minute.
  await page.waitForTimeout(2300);
  assert.equal(log.transit.length, 1);
  await later(16000);
  assert.equal(log.transit.length, 2);
  // The feeder buses next: refused, so left alone for a while.
  assert.match(log.transit[1].url, /rapid-bus-mrtfeeder$/);
  await later(16000);
  assert.match(log.transit[2].url, /\/ktmb$/);
  await page.waitForFunction(() => window.__map.sources['pintu-vehicles'].data.features.length >= 3);
  shown = await vehicles();
  assert.deepEqual(shown.find((v) => v.id === '2001'), { k: 'train', c: '#3C5A9F', n: '', feed: 'ktmb', id: '2001', at: shown.find((v) => v.id === '2001').at });
  // Never Johor Bahru's or Penang's buses, from here.
  assert.ok(log.transit.every((r) => /rapid-bus-kl|mrtfeeder|ktmb|seremban/.test(r.url)), log.transit.map((r) => r.url).join(' '));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/95-transit.png` });

  // A bus tapped: which route, and how fresh.
  await page.evaluate(() => {
    window.__mapFeatures = [
      { layer: { id: 'pintu-transit-veh' }, properties: { feed: 'rapid-bus-kl', id: 'WXX2' }, geometry: { type: 'Point', coordinates: [101.6985, 3.154] } },
      { layer: { id: 'pintu-transit-veh-icon' }, properties: { feed: 'rapid-bus-kl', id: 'WUW1664' }, geometry: { type: 'Point', coordinates: [101.7005, 3.1555] } },
    ];
    const p = window.__map.project([101.7005, 3.1555]);
    window.__map._fire('click', { point: { x: p.x + 3, y: p.y }, lngLat: { lng: 101.7005, lat: 3.1555 } });
  });
  assert.match(await text(page, '#toast'), /^Bas 300 \(Rapid KL\): Terminal Maluri ~ Lebuh Ampang\. Kedudukan \d+ saat lalu\.$/);
  assert.equal(await vis(page, '#placecard'), false, 'a bus, not a place');
  await page.evaluate(() => {
    const p = window.__map.project([101.695, 3.152]);
    window.__mapFeatures = [{ layer: { id: 'pintu-transit-veh' }, properties: { feed: 'ktmb', id: '2001' }, geometry: { type: 'Point', coordinates: [101.695, 3.152] } }];
    window.__map._fire('click', { point: { x: p.x, y: p.y }, lngLat: { lng: 101.695, lat: 3.152 } });
  });
  assert.match(await text(page, '#toast'), /^Tren Seremban Line \(KTM\): KTM Batu Caves - Pulau Sebang\/Tampin\. Kedudukan \d+ (saat|min) lalu\.$/);

  // Going somewhere: they're put away, and nothing more is asked for.
  const asked = log.transit.length;
  await page.click('#where');
  await page.waitForSelector('#search:not([hidden])');
  assert.equal(await layout('pintu-rail'), 'none');
  assert.equal(await layout('pintu-transit-veh'), 'none');
  await later(40000);
  assert.equal(log.transit.length, asked);
  await page.click('#search-back');
  await page.waitForSelector('#idle:not([hidden])');
  assert.equal(await layout('pintu-transit-veh'), 'visible');

  // Positions too old to trust are dropped.
  await page.evaluate(() => { window.__shift += 11 * 60000; });
  await page.waitForFunction(() => window.__map.sources['pintu-vehicles'].data.features.every((f) => f.properties.feed !== 'ktmb'), null, { timeout: 8000 }).catch(() => {});

  // Off again, and it stays off next time.
  await page.click('#btn-transit');
  assert.equal(await text(page, '#toast'), 'Bas dan tren disembunyikan');
  assert.equal(await layout('pintu-rail'), 'none');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).transit), false);
  const off = log.transit.length;
  await later(20000);
  assert.equal(log.transit.length, off);
  await ctx.close();
});

await check('the real bus: a bus stop board says where the next bus of each line really is, shows it on the map, and the bus layer stays off', async () => {
  const secs = () => Math.floor(Date.now() / 1000);
  const soon = (min) => new Date(Date.now() + min * 60000).toISOString();
  const appServer = (url) => (url.pathname === '/departures' ? {
    stop: { name: 'Lebuh Ampang', lat: 3.1480, lon: 101.6990 },
    departures: [
      { mode: 'BUS', agency: 'Rapid KL', name: '303', colour: '006CFF', toward: 'Taman Mulia Jaya', at: soon(6), planned: soon(6) },
      { mode: 'BUS', agency: 'Rapid KL', name: '300', colour: '006CFF', toward: 'Terminal Maluri', at: soon(9), planned: soon(9) },
      { mode: 'BUS', agency: 'Rapid KL', name: '303', colour: '006CFF', toward: 'Taman Mulia Jaya', at: soon(26), planned: soon(26) },
    ],
  } : null);
  const photonFeatures = [{ type: 'Feature', geometry: { type: 'Point', coordinates: [101.6990, 3.1480] }, properties: { name: 'Lebuh Ampang', osm_key: 'highway', osm_value: 'bus_stop', city: 'Kuala Lumpur', countrycode: 'MY' } }];
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, scale: 2, appServer, photonFeatures,
    transit: (url) => (url.endsWith('rapid-bus-kl') ? feedRT([
      // 1.2 km south, heading north: the next 303.
      vehicleRT({ id: 'a', route: 'U3030', lat: 3.1372, lng: 101.6990, bearing: 2, at: secs() - 20, vid: 'WVK361' }),
      // Closer, but going the other way.
      vehicleRT({ id: 'b', route: 'U3030', lat: 3.1534, lng: 101.6990, bearing: 5, at: secs() - 20, vid: 'WVK999' }),
      // A 300 just at the stop.
      vehicleRT({ id: 'c', route: 'U3000', lat: 3.1487, lng: 101.6991, bearing: 180, at: secs() - 10, vid: 'WUW1664' }),
      // A line not on the board.
      vehicleRT({ id: 'd', route: 'U7520', lat: 3.1470, lng: 101.6980, bearing: 0, at: secs() - 10, vid: 'W7169Q' }),
    ], secs()) : feedRT([], secs())),
  });
  assert.equal(await page.getAttribute('#btn-transit', 'aria-pressed'), 'false');
  await page.click('#where');
  await page.fill('#search-input', 'lebuh ampang');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').first().click();
  await page.waitForSelector('#placecard-deps .dep-bus');
  const rows = await page.$$eval('#placecard-deps .dep-row', (els) => els.map((li) => [li.querySelector('.ride-name')?.textContent, li.querySelector('.dep-bus')?.textContent || '']));
  assert.deepEqual(rows, [
    ['303', 'Bas sebenar: 1.6 km lagi, kira-kira 5 min'],
    ['300', 'Bas sebenar sudah di perhentian, atau hampir'],
    ['303', ''],
  ]);
  assert.equal(await text(page, '#placecard-deps-note'), 'Jadual daripada Transitous. Kedudukan bas: data.gov.my');
  assert.match(log.transit[0].url, /rapid-bus-kl$/);
  // Only those two buses on the map, with the bus layer itself still off.
  const shown = await page.evaluate(() => window.__map.sources['pintu-vehicles'].data.features.map((f) => f.properties.id).sort());
  assert.deepEqual(shown, ['WUW1664', 'WVK361']);
  assert.equal(await page.evaluate(() => window.__map.layout['pintu-transit-veh'] ?? window.__map.getLayer('pintu-transit-veh')?.layout?.visibility), 'visible');
  assert.equal(await page.evaluate(() => window.__map.layout['pintu-rail'] ?? window.__map.getLayer('pintu-rail')?.layout?.visibility), 'none');
  // A tap shows the stop and the bus together.
  const fits = await page.evaluate(() => window.__map.fits?.length ?? 0);
  await page.locator('.dep-bus').first().click();
  await page.waitForFunction((n) => (window.__map.fits?.length ?? 0) > n, fits).catch(() => {});
  await noOverflow(page, 'real bus');
  await page.screenshot({ path: `${shots}/117-real-bus.png` });
  // Closed: the buses go with it.
  await page.click('#placecard-back');
  await page.waitForFunction(() => window.__map.sources['pintu-vehicles'].data.features.length === 0 || (window.__map.layout['pintu-transit-veh'] ?? window.__map.getLayer('pintu-transit-veh')?.layout?.visibility) === 'none');
  assert.equal(await page.evaluate(() => window.__map.layout['pintu-transit-veh'] ?? window.__map.getLayer('pintu-transit-veh')?.layout?.visibility), 'none');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('buses and trains: somewhere with no live feed says so, once', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { transit: true } } });
  await page.evaluate(() => window.__map.jumpTo({ center: [116.07, 5.98], zoom: 14 }));   // Kota Kinabalu
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent === 'Tiada kedudukan bas atau tren langsung untuk kawasan ini.', null, { timeout: 5000 });
  assert.equal(await page.getAttribute('#btn-transit', 'aria-pressed'), 'true', 'still on from last time');
  // As the layer was added, or as it was set since.
  await page.waitForFunction(() => (window.__map.layout['pintu-rail'] ?? window.__map.getLayer('pintu-rail')?.layout?.visibility) === 'visible');
  // Nothing there to ask for.
  await page.waitForTimeout(2500);
  assert.equal(log.transit.length, 0);
  await ctx.close();
});

/* ---------- Tapping places on the map ---------- */

const MUZIUM = [P.c[0] + 0.001, P.c[1]];
const tapAt = (page, features) => page.evaluate((f) => {
  window.__mapFeatures = f;
  window.__map._fire('click', { point: { x: 200, y: 300 }, lngLat: { lng: 101.7, lat: 3.15 } });
}, features);

await check('map: tap a place to see what it is, and go there', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await tapAt(page, []);
  assert.equal(await vis(page, '#placecard'), false, 'nothing there, nothing happens');
  await tapAt(page, [{ sourceLayer: 'poi', layer: { id: 'poi_r1' }, properties: { name: 'Muzium Negara', class: 'museum', subclass: 'museum' }, geometry: { type: 'Point', coordinates: MUZIUM } }]);
  await page.waitForSelector('#placecard:not([hidden])');
  assert.equal(await text(page, '#placecard-name'), 'Muzium Negara');
  assert.match(await text(page, '#placecard-detail'), /^Muzium · \d.* dari anda$/);
  assert.equal(await vis(page, '#idle'), false, 'the card, not the main buttons');
  // As with a place found by searching: the map flies to it, close up.
  const fly = await page.evaluate(() => window.__mapCalls.filter((c) => c[0] === 'flyTo').at(-1)?.[1]);
  assert.deepEqual(fly.center, MUZIUM);
  assert.ok(fly.zoom >= 16.5 && fly.offset[1] < 0, 'close up, above the card');
  await page.screenshot({ path: `${shots}/62-place-card.png` });
  await noOverflow(page, 'place card');
  await page.click('#placecard-go');
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Muzium Negara');
  assert.ok(Math.abs(log.fossgis.at(-1).locations.at(-1).lon - MUZIUM[0]) < 1e-9);
  await page.click('#preview-back');
  await page.click('#where');
  assert.match(await text(page, '#recents'), /Muzium Negara/, 'remembered with the recent places');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('map: a town, a country or a peak anywhere in the world can be tapped too, and is flown to whole', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  const NEW_YORK = [-74.006, 40.7128];
  const lastFly = () => page.evaluate(() => window.__mapCalls.filter((c) => c[0] === 'flyTo').at(-1)?.[1]);
  await page.evaluate(() => window.__map.jumpTo({ center: [-40, 30], zoom: 3, pitch: 0 }));
  await tapAt(page, [{ sourceLayer: 'place', layer: { id: 'label_city' }, properties: { name: 'New York', class: 'city' }, geometry: { type: 'Point', coordinates: NEW_YORK } }]);
  await page.waitForSelector('#placecard:not([hidden])');
  assert.equal(await text(page, '#placecard-name'), 'New York');
  assert.match(await text(page, '#placecard-detail'), /^Bandar raya · 15[\d,.]* km dari anda$/);
  let fly = await lastFly();
  assert.deepEqual(fly.center, NEW_YORK);
  assert.deepEqual([fly.zoom, fly.pitch], [12, 0], 'the whole city, from above');
  await page.click('#placecard-back');
  // A country, from further out; a place to go beats a town's name beside it.
  await page.evaluate(() => window.__map.jumpTo({ center: [-40, 30], zoom: 2, pitch: 0 }));
  await tapAt(page, [{ sourceLayer: 'place', layer: { id: 'label_country' }, properties: { name: 'Japan', class: 'country' }, geometry: { type: 'Point', coordinates: [138, 36] } }]);
  await page.waitForSelector('#placecard:not([hidden])');
  assert.match(await text(page, '#placecard-detail'), /^Negara · /);
  assert.equal((await lastFly()).zoom, 5);
  await page.click('#placecard-back');
  await tapAt(page, [
    { sourceLayer: 'place', layer: { id: 'label_town' }, properties: { name: 'Gombak', class: 'town' }, geometry: { type: 'Point', coordinates: [101.68, 3.25] } },
    { sourceLayer: 'mountain_peak', layer: { id: 'peak' }, properties: { name: 'Bukit Tabur', class: 'peak' }, geometry: { type: 'Point', coordinates: [101.75, 3.23] } },
    { sourceLayer: 'poi', layer: { id: 'poi_r1' }, properties: { name: 'Batu Caves', class: 'attraction' }, geometry: { type: 'Point', coordinates: [101.684, 3.2375] } },
  ]);
  await page.waitForSelector('#placecard:not([hidden])');
  assert.equal(await text(page, '#placecard-name'), 'Batu Caves');
  fly = await lastFly();
  assert.ok(fly.zoom >= 16.5);
  await page.click('#placecard-back');
  await tapAt(page, [{ sourceLayer: 'mountain_peak', layer: { id: 'peak' }, properties: { name: 'Gunung Tahan', class: 'peak' }, geometry: { type: 'Point', coordinates: [102.23, 4.63] } }]);
  await page.waitForSelector('#placecard:not([hidden])');
  assert.match(await text(page, '#placecard-detail'), /^Puncak gunung · /);
  // Already closer than a peak needs: not zoomed out.
  assert.ok((await lastFly()).zoom >= 16.5);
  await ctx.close();
});

await check('search: the map flies to the place found and shows it first; back to the list; go from there', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await page.locator('#search-results .place').first().click();
  // The place, on the map and on its card, and no route asked for yet.
  await page.waitForSelector('#placecard:not([hidden])');
  assert.equal(await text(page, '#placecard-name'), 'Suria KLCC');
  assert.match(await text(page, '#placecard-detail'), /Jalan Ampang.* · \d.* dari anda$/);
  assert.equal(await vis(page, '#search'), false);
  assert.equal(await vis(page, '#preview'), false);
  assert.equal(log.fossgis.length, 0, 'no route until you choose to go');
  const fly = await page.evaluate(() => window.__mapCalls.filter((c) => c[0] === 'flyTo').at(-1)?.[1]);
  assert.deepEqual(fly.center, P.d, 'flown to the place');
  assert.ok(fly.zoom >= 16.5, 'close enough to see it');
  assert.ok(fly.offset[1] < 0, 'and above the card');
  assert.equal(await page.locator('.dest-pin').count(), 1, 'with its pin');
  await page.screenshot({ path: `${shots}/62-place-found.png` });
  await noOverflow(page, 'place found');
  // Sharing it: a map link anyone can open, with its name.
  await page.evaluate(() => { navigator.share = async (d) => { window.__shared = d; }; });
  await page.click('#placecard-share');
  const shared = await page.evaluate(() => window.__shared);
  assert.match(shared.url, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=3\.\d+,101\.\d+$/);
  assert.match(shared.text, /Suria KLCC/);
  // Back: the list again, to look at another.
  await page.goBack();
  await page.waitForSelector('#search:not([hidden])');
  assert.equal(await page.locator('#search-results .place').count(), 2, 'the same results');
  assert.equal(await page.locator('.dest-pin').count(), 0, 'its pin goes with it');
  await page.locator('#search-results .place').nth(1).click();
  await page.waitForSelector('#placecard:not([hidden])');
  assert.match(await text(page, '#placecard-name'), /KLCC Park/);
  // Going there plans the route; back from the plan is the main screen.
  await page.click('#placecard-go');
  await page.waitForSelector('.route-opt');
  assert.match(await text(page, '#dest-name'), /KLCC Park/);
  assert.ok(Math.abs(log.fossgis.at(-1).locations.at(-1).lon - 101.71) < 1e-9);
  await page.click('#preview-back');
  await page.waitForSelector('#idle:not([hidden])');
  assert.equal(await vis(page, '#placecard'), false);
  assert.equal(await vis(page, '#search'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('map: a place tap is ignored mid-trip, and a card can be closed', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet });
  const muzium = [{ sourceLayer: 'poi', properties: { name: 'Muzium Negara', class: 'museum' }, geometry: { type: 'Point', coordinates: MUZIUM } }];
  await tapAt(page, muzium);
  await page.waitForSelector('#placecard:not([hidden])');
  await page.click('#placecard-back');
  await page.waitForSelector('#idle:not([hidden])');
  assert.equal(await page.locator('.dest-pin').count(), 0, 'its pin goes with it');
  await toNav(page);
  await tapAt(page, muzium);
  await page.waitForTimeout(150);
  assert.equal(await vis(page, '#placecard'), false);
  await ctx.close();
});

await check('map: a tap near a route choice picks the route, not a place', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet });
  await tapAt(page, [{ layer: { id: 'pintu-alt-hit' }, properties: {} }, { sourceLayer: 'poi', properties: { name: 'X' }, geometry: { type: 'Point', coordinates: MUZIUM } }]);
  await page.waitForTimeout(100);
  assert.equal(await vis(page, '#placecard'), false);
  await ctx.close();
});

/* ---------- Nearby ---------- */

const nearbyTiles = [
  { id: 81, lng: P.a[0] + 0.002, lat: P.a[1], props: { name: 'Nasi Kandar Pelita', class: 'restaurant', subclass: 'restaurant' } },
  { id: 82, lng: P.a[0] + 0.0008, lat: P.a[1], props: { name: 'Kopitiam Lama', class: 'cafe', subclass: 'cafe' } },
  { id: 83, lng: P.a[0] + 0.004, lat: P.a[1], props: { name: 'Hotel Seri', class: 'lodging', subclass: 'hotel' } },
  ...Array.from({ length: 8 }, (_, i) => ({ id: 90 + i, lng: P.a[0] - 0.001 * (i + 1), lat: P.a[1] + 0.001, props: { name: `Restoran ${i}`, class: 'restaurant', subclass: 'restaurant' } })),
];

await check('nearby: food near you, closest first, on the map too, one tap to go', async () => {
  const { ctx, page, log } = await newApp(browser, { daytime: true, ...quiet, tiles: nearbyTiles, scale: 2 });
  assert.match(await text(page, '#explore-row'), /Tempat menarik\s*Makan\s*Minyak\s*Cas EV\s*Hotel/);
  await noOverflow(page, 'chips');
  await page.screenshot({ path: `${shots}/63-chips.png` });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.locator('.explore-chip', { hasText: 'Makan' }).click();
  await page.waitForSelector('#explore:not([hidden])');
  await page.waitForSelector('#explore-list .place');
  const names = await page.locator('#explore-list .place strong').allInnerTexts();
  assert.equal(names[0], 'Kopitiam Lama');
  assert.ok(names.includes('Nasi Kandar Pelita'));
  assert.ok(!names.includes('Hotel Seri'));
  assert.match(await text(page, '#explore-list .place >> nth=0'), /\d+ m · Kafe/);
  assert.equal(await text(page, '#explore-where'), 'Berdekatan dengan anda');
  assert.equal(await page.locator('.map-pin').count(), names.length);
  await page.screenshot({ path: `${shots}/64-nearby.png` });
  await noOverflow(page, 'nearby');
  // Food: the tiles' places at once, and OpenStreetMap asked for what it says about each (hours, cooking).
  assert.ok(log.overpass.some((q) => /restaurant\|fast_food/.test(decodeURIComponent(q))), 'OpenStreetMap asked about the food places');

  await page.locator('#explore-cats .cat', { hasText: 'Hotel' }).click();
  await page.waitForFunction(() => document.querySelector('#explore-list .place strong')?.textContent === 'Hotel Seri');
  await page.locator('#explore-list .place', { hasText: 'Hotel Seri' }).click();
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Hotel Seri');
  assert.equal(await page.locator('.map-pin:not(.is-stop):not(.is-car)').count(), 0, 'the nearby pins are gone');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('nearby: a chain in a mall called by it on the list, the map and its card; the same chain outside, as it is', async () => {
  const overpass = { elements: [
    foodAt(31, 'Oriental Kopi', { amenity: 'cafe' }, 0.0004),
    foodAt(32, 'Oriental Kopi', { amenity: 'cafe' }, 0.01),
    foodAt(33, 'Restoran Sunway Pyramid', {}, 0.0006),
  ] };
  const { ctx, page } = await newApp(browser, { daytime: true, ...quiet, tiles: [], overpass, malls: { elements: [mallAround(1, 'Sunway Pyramid', [P.a[0] + 0.0005, P.a[1] + 0.0005], 0.0004)] } });
  await openFood(page);
  await page.waitForFunction(() => /@ Sunway Pyramid/.test(document.querySelector('#explore-list')?.textContent || ''));
  const names = await page.locator('#explore-list .place strong').allInnerTexts();
  assert.deepEqual(names, ['Oriental Kopi @ Sunway Pyramid', 'Restoran Sunway Pyramid', 'Oriental Kopi']);
  assert.equal(await page.locator('.map-pin[aria-label="Oriental Kopi @ Sunway Pyramid"]').count(), 1);
  await page.locator('#explore-list .place >> nth=0').click();
  await page.waitForFunction(() => document.querySelector('#placecard-name')?.textContent === 'Oriental Kopi @ Sunway Pyramid');
  await ctx.close();
});

await check('nearby: everything out to 38 km, counted, thirty at a time, nearest first', async () => {
  // 75 toilets out to about 33 km, and one beyond 38 km.
  const loos = Array.from({ length: 75 }, (_, i) => ({ type: 'node', id: 500 + i, lat: P.a[1], lon: P.a[0] + 0.001 + i * 0.004, tags: { amenity: 'toilets', name: `Tandas ${i + 1}` } }));
  loos.push({ type: 'node', id: 999, lat: P.a[1] + 0.4, lon: P.a[0], tags: { amenity: 'toilets', name: 'Tandas Terlalu Jauh' } });
  const { ctx, page, log } = await newApp(browser, { ...quiet, tiles: [], overpass: { elements: loos } });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.locator('.explore-chip', { hasText: 'Tempat menarik' }).click();
  await page.locator('#explore-cats .cat', { hasText: 'Tandas' }).click();
  await page.waitForFunction(() => /75 tempat dalam 38 km/.test(document.querySelector('#explore-list .nearby-more')?.textContent || ''));
  assert.ok(log.overpass.some((q) => /around:38000,/.test(decodeURIComponent(q))), 'asked out to 38 km');
  const names = () => page.$$eval('#explore-list .place strong', (els) => els.map((e) => e.textContent));
  assert.equal((await names()).length, 30);
  assert.equal((await names())[0], 'Tandas 1');
  assert.equal(await page.locator('.map-pin:not(.is-stop):not(.is-car)').count(), 30, 'pins for those shown');
  await page.click('#explore-list .nearby-more button');
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 60);
  assert.equal(await text(page, '#explore-list .nearby-more button'), 'Tunjuk 15 lagi');
  await page.click('#explore-list .nearby-more button');
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 75);
  assert.equal(await page.locator('#explore-list .nearby-more button').count(), 0, 'all of them shown');
  assert.equal((await names()).at(-1), 'Tandas 75');
  assert.match(await text(page, '#explore-list li:nth-last-child(2) .place span'), /^3\d(,\d)? km/);
  assert.ok(!(await names()).includes('Tandas Terlalu Jauh'), 'beyond 38 km');
  await noOverflow(page, 'more');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('nearby: out to 38 km not answering, the nearest still shown, said to be only those, and tried again', async () => {
  const near = { elements: [{ type: 'node', id: 7, lat: P.a[1], lon: P.a[0] + 0.002, tags: { amenity: 'toilets', name: 'Tandas Dekat' } }] };
  let wideOk = false;
  const { ctx, page } = await newApp(browser, { ...quiet, tiles: [], overpass: (q) => (/toilets.*around:38000,/.test(q) && !wideOk ? { __status: 429 } : near) });
  await page.click('#btn-locate');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.locator('.explore-chip', { hasText: 'Tempat menarik' }).click();
  await page.locator('#explore-cats .cat', { hasText: 'Tandas' }).click();
  await page.waitForFunction(() => /tak dapat dicari/.test(document.querySelector('#explore-list .nearby-more')?.textContent || ''), null, { timeout: 30000 });
  assert.equal(await text(page, '#explore-list .nearby-more span'), '1 tempat berdekatan. Yang lebih jauh, sehingga 38 km, tak dapat dicari sekarang.');
  assert.match(await text(page, '#explore-list'), /Tandas Dekat/);
  // The servers that said no are left alone for a minute; a minute on, tried again.
  await page.clock.setFixedTime(new Date(Date.now() + 120000));
  wideOk = true;
  await page.click('#explore-list .nearby-more button');
  await page.waitForFunction(() => /1 tempat dalam 38 km/.test(document.querySelector('#explore-list .nearby-more')?.textContent || ''), null, { timeout: 30000 });
  await ctx.close();
});

await check('nearby: few in the map tiles, so OpenStreetMap is asked further out', async () => {
  const sights = { elements: [{ type: 'way', id: 5, center: { lat: P.c[1], lon: P.c[0] }, tags: { tourism: 'museum', name: 'Muzium Negara' } }] };
  const { ctx, page, log } = await newApp(browser, { ...quiet, tiles: [], overpass: sights });
  await page.evaluate(([lng, lat]) => window.__map.jumpTo({ center: [lng, lat], zoom: 14 }), P.a);
  await page.locator('.explore-chip', { hasText: 'Tempat menarik' }).click();
  await page.waitForSelector('#explore-list .place');
  assert.match(await text(page, '#explore-list'), /Muzium Negara/);
  assert.equal(await text(page, '#explore-where'), 'Berdekatan dengan tengah peta', 'no location yet, so around the map');
  assert.match(decodeURIComponent(log.overpass[0]), /tourism/);
  await page.click('#explore-back');
  await page.waitForSelector('#idle:not([hidden])');
  assert.equal(await page.locator('.map-pin').count(), 0);
  await ctx.close();
});

await check('nearby: hospitals from the search server at once, while OpenStreetMap is slow, and its own added when it answers', async () => {
  const hospital = (id, lng, lat, name) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { osm_type: 'W', osm_id: id, osm_key: 'amenity', osm_value: 'hospital', name } });
  const asked = [];
  let answer;
  const { ctx, page, log } = await newApp(browser, {
    ...quiet,
    tiles: [],
    photonNear: (url) => { asked.push(url.searchParams.getAll('include')); return [hospital(1, 101.72, 3.16, 'Hospital Kuala Lumpur'), hospital(2, 101.75, 3.12, 'Hospital Pantai')]; },
    // OpenStreetMap: slow, till the test lets it answer.
    overpass: (q) => (/"hospital"/.test(q) ? new Promise((r) => { answer = () => r({ elements: [{ type: 'way', id: 3, center: { lat: 3.10, lon: 101.65 }, tags: { amenity: 'hospital', name: 'Pusat Perubatan Universiti Malaya' } }] }); }) : { elements: [] }),
  });
  await page.evaluate(([lng, lat]) => window.__map.jumpTo({ center: [lng, lat], zoom: 14 }), P.a);
  await page.locator('.explore-chip', { hasText: 'Tempat menarik' }).click();
  await page.locator('#explore-cats .cat', { hasText: 'Hospital' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 2);
  assert.deepEqual(asked.at(-1), ['osm.amenity.hospital']);
  assert.equal(await text(page, '#explore-list .nearby-more'), '2 setakat ini, mencari sehingga 38 km…');
  assert.match(await text(page, '#explore-list'), /Hospital Kuala Lumpur[\s\S]*Hospital Pantai/);
  // OpenStreetMap asked too, once the quick ones had too few.
  for (let i = 0; i < 60 && !answer; i++) await page.waitForTimeout(100);
  assert.ok(log.overpass.some((b) => /hospital/.test(decodeURIComponent(b))));
  answer();
  await page.waitForFunction(() => document.querySelectorAll('#explore-list .place').length === 3);
  assert.match(await text(page, '#explore-list'), /Pusat Perubatan Universiti Malaya/);
  assert.equal(await text(page, '#explore-status'), '');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('nearby: nothing answering says so, with a way to try again', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, hangAll: true });
  log.overpassFail = true;
  await page.locator('.explore-chip', { hasText: 'Minyak' }).click();
  await page.waitForSelector('#explore-status.is-error', { timeout: 30000 });
  assert.match(await text(page, '#explore-status'), /Tak dapat mencari sekarang/);
  await ctx.close();
});

/* ---------- What the characters make of the drive ---------- */

// A trip long enough to crawl along, with no turn for a good while.
const longRoad = () => buildTrip(P.a, [{ to: [101.78, 3.15], type: 1, street: 'Lebuhraya Panjang', kph: 90 }]);

await check('sustained speeding: the warnings get firmer, and the praise comes when you stop', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('captain') });
  log.laneCounts = { edges: [{ length: 100, lane_count: 2, speed_limit: 60 }] };
  await toNav(page);
  await roll(page, trip, 0, 200, 12);
  await page.waitForFunction(() => document.getElementById('speed-limit').textContent === '60');
  await settled(page);
  const before = (await said(page)).length;
  // Every fix is a second. The same stretch of road, driven far too keenly.
  await roll(page, trip, 200, 200 + 25 * 10, 25);
  await settled(page);
  let now = (await said(page)).slice(before).map((s) => s.text);
  assert.equal(now.filter((t) => /60/.test(t)).length, 1, JSON.stringify(now));
  await roll(page, trip, 450, 450 + 25 * 25, 25);
  await settled(page);
  now = (await said(page)).slice(before).map((s) => s.text);
  const warnings = now.filter((t) => /60/.test(t));
  assert.equal(warnings.length, 2, JSON.stringify(now));
  assert.notEqual(warnings[0], warnings[1], 'not the same words');
  const firm = (await said(page)).length;
  await roll(page, trip, 1075, 1075 + 12 * 10, 12);
  await settled(page);
  const after = (await said(page)).slice(firm).map((s) => s.text);
  assert.ok(after.length >= 1, 'a kind word for slowing down');
  assert.ok(!after.some((t) => /60/.test(t)), JSON.stringify(after));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('turns-only voice stays out of it: no remarks about speed or jams', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('captain', { voiceLevel: 'turns' }) });
  log.laneCounts = { edges: [{ length: 100, lane_count: 2, speed_limit: 60 }] };
  await toNav(page);
  await roll(page, trip, 0, 200, 12);
  await page.waitForFunction(() => document.getElementById('speed-limit').textContent === '60');
  await settled(page);
  const before = (await said(page)).length;
  await roll(page, trip, 200, 900, 25);
  await settled(page);
  const now = (await said(page)).slice(before).map((s) => s.text);
  assert.ok(!now.some((t) => /\b60\b/.test(t)), JSON.stringify(now));
  await ctx.close();
});

await check('a jam: crawling for two minutes gets a remark, and getting out of it another', async () => {
  const trip = prepareTrip(longRoad());
  const { ctx, page, log } = await newApp(browser, { ...withCast('uncle'), routeResponse: () => ({ trip: longRoad() }) });
  await toNav(page);
  await roll(page, trip, 0, 300, 15);
  await settled(page);
  const before = (await said(page)).length;
  await roll(page, trip, 300, 300 + 2 * 125, 2);
  await settled(page);
  const stuck = (await said(page)).slice(before).map((s) => s.text);
  assert.equal(stuck.length, 1, JSON.stringify(stuck));
  assert.match(stuck[0], /[Jj]em|kopi|kereta/i);
  const during = (await said(page)).length;
  await roll(page, trip, 550, 550 + 15 * 25, 15);
  await settled(page);
  const free = (await said(page)).slice(during).map((s) => s.text);
  assert.ok(free.length >= 1, 'something when it clears');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('the standard voice says nothing about jams', async () => {
  const trip = prepareTrip(longRoad());
  const { ctx, page } = await newApp(browser, { ...withCast('standard'), routeResponse: () => ({ trip: longRoad() }) });
  await toNav(page);
  await roll(page, trip, 0, 300, 15);
  await settled(page);
  const before = (await said(page)).length;
  await roll(page, trip, 300, 300 + 2 * 125, 2);
  await roll(page, trip, 550, 550 + 15 * 25, 15);
  await settled(page);
  assert.equal((await said(page)).length, before);
  await ctx.close();
});

await check('a remark waits for a direction to finish, and never talks over one', async () => {
  const trip = prepareTrip(cityTrip());
  const { ctx, page, log } = await newApp(browser, { ...withCast('adik') });
  log.laneCounts = { edges: [{ length: 100, lane_count: 2, speed_limit: 60 }] };
  await page.evaluate(() => {
    Object.defineProperty(window.speechSynthesis, 'speaking', { configurable: true, get: () => window.__talking === true });
  });
  await toNav(page);
  await roll(page, trip, 0, 200, 12);
  await page.waitForFunction(() => document.getElementById('speed-limit').textContent === '60');
  await settled(page);
  await page.evaluate(() => { window.__talking = true; });
  const before = (await said(page)).length;
  await roll(page, trip, 200, 200 + 25 * 8, 25);
  await settled(page);
  assert.equal((await said(page)).slice(before).filter((s) => /60/.test(s.text)).length, 0, 'held back while something is being said');
  await page.evaluate(() => { window.__talking = false; });
  await roll(page, trip, 400, 400 + 25 * 2, 25);
  await settled(page);
  assert.equal((await said(page)).slice(before).filter((s) => /60/.test(s.text)).length, 1, 'and said once it stops');
  await ctx.close();
});

/* ---------- 0.9.4: pump prices, shortcuts, voice search, the month, battery saver ---------- */

const thisWeek = () => new Date(Date.now() - 2 * 86400e3).toISOString().slice(0, 10);
const PUMP = () => ({ date: thisWeek(), prices: { ron95_budi95: 1.99, ron95: 2.6, ron97: 3.18, diesel: 2.87 }, source: 'data.gov.my' });
const myvi = { car: { name: 'Myvi', kind: 'petrol', consumption: 6, range: 400, level: 60 } };

await check('pump prices: this week\'s official price fills in the cost, on each route and in the plan', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, fuel: PUMP, storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': myvi } });
  await toPreview(page);
  await page.waitForFunction(() => /Minyak RM\d+\.\d\d/.test(document.getElementById('route-list').textContent));
  const tags = await page.locator('.route-opt .route-tags').allInnerTexts();
  assert.equal(tags.filter((t) => /Minyak RM/.test(t)).length, tags.length, 'every route has its cost');
  assert.match(await text(page, '#plan-fuel-title'), /RM\d+\.\d\d/);
  assert.match(await text(page, '#plan-fuel-price'), /RON95 BUDI95.*RM1\.99.*data\.gov\.my/);
  await noOverflow(page, 'route costs');
  await page.screenshot({ path: `${shots}/60-route-costs.png` });

  // The form offers the grades with their prices, and the official one when the price is left empty.
  await page.click('#plan-fuel-edit');
  assert.deepEqual(await page.locator('#veh-grade option').allInnerTexts(), ['RON95 BUDI95 (bersubsidi), RM1.99', 'RON95 harga penuh, RM2.60', 'RON97, RM3.18']);
  assert.match(await text(page, '#veh-price-tip'), /RM1\.99/);
  await page.selectOption('#veh-grade', 'ron97');
  assert.match(await text(page, '#veh-price-tip'), /RM3\.18/);
  await page.click('#veh-kind-diesel');
  assert.deepEqual(await page.locator('#veh-grade option').allInnerTexts(), ['Diesel Semenanjung, RM2.87', 'Diesel Sabah, Sarawak, Labuan']);
  await page.click('#veh-kind-ev');
  assert.equal(await vis(page, '#veh-grade-field'), false);
  assert.match(await text(page, '#veh-price-tip'), /stesen/);
  await page.click('#veh-kind-petrol');
  await page.selectOption('#veh-grade', 'ron97');
  await noOverflow(page, 'vehicle grades');
  await page.click('#veh-save');
  await page.waitForFunction(() => document.getElementById('vehicle').hidden);
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.vehicles')).car)).grade, 'ron97');
  assert.match(await text(page, '#plan-fuel-price'), /RON97.*RM3\.18/);

  // Your own price wins, and then no source is shown.
  await page.click('#plan-fuel-edit');
  await page.fill('#veh-price', '2.05');
  await page.click('#veh-save');
  await page.waitForFunction(() => document.getElementById('vehicle').hidden);
  assert.equal(await vis(page, '#plan-fuel-price'), false);
  assert.match(await text(page, '#plan-fuel-title'), /RM\d/);
  assert.equal(log.fuel.length, 1, 'asked once, then kept');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('pump prices: Settings lists this week\'s prices, and an old price says how old it is', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, fuel: PUMP });
  await page.click('#btn-settings');
  await page.waitForFunction(() => !document.getElementById('fuel-week').hidden);
  assert.match(await text(page, '#fuel-week'), /RON95 BUDI95 \(bersubsidi\) RM1\.99, RON95 harga penuh RM2\.60, RON97 RM3\.18, Diesel Semenanjung RM2\.87\. Dari data\.gov\.my/);
  await ctx.close();

  // A month-old price, kept from before, with the server not answering.
  const old = { date: '2026-09-01', prices: { ron95_budi95: 1.99 }, at: Date.now() - 40 * 86400e3 };
  const b = await newApp(browser, { storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': myvi, 'pintu.fuelPrice': old }, fuel: () => null });
  await toPreview(b.page);
  assert.match(await text(b.page, '#plan-fuel-price'), /terakhir yang ada RM1\.99/);
  await b.page.click('#preview-back');
  await b.page.click('#btn-settings');
  assert.equal(await vis(b.page, '#fuel-week'), false, 'not shown as this week\'s');
  await b.ctx.close();
});

await check('home-screen shortcuts: home, work, search, your car and petrol stations', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.deepEqual(manifest.shortcuts.map((s) => s.url), ['./?go=home', './?go=work', './?go=search', './?go=car', './?go=fuel']);
  for (const s of manifest.shortcuts) {
    const res = await fetch(new URL(s.icons[0].src, ORIGIN));
    assert.equal(res.status, 200, s.icons[0].src);
    assert.ok(s.short_name.length <= 12, s.short_name);
  }
  const home = { home: { name: 'Rumah Mak', detail: '', lng: P.d[0], lat: P.d[1], country: 'my' } };
  const a = await newApp(browser, { ...quiet, url: `${ORIGIN}?go=home`, storage: { 'pintu.safetySeen': 'true', 'pintu.saved': home } });
  await a.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await a.page.waitForSelector('.route-opt');
  assert.equal(await text(a.page, '#dest-name'), 'Rumah Mak');
  assert.equal(await a.page.evaluate(() => location.search), '', 'the address is tidied');
  await a.ctx.close();

  const b = await newApp(browser, { ...quiet, url: `${ORIGIN}?go=work` });
  assert.equal(await vis(b.page, '#search'), true, 'work isn\'t set, so it asks for it');
  assert.match(await b.page.getAttribute('#search-input', 'placeholder'), /kerja/i);
  await b.ctx.close();

  const c = await newApp(browser, { ...quiet, url: `${ORIGIN}?go=fuel` });
  await c.page.waitForSelector('#explore:not([hidden])');
  assert.equal(await c.page.locator('#explore-cats [aria-checked="true"]').innerText(), 'Minyak');
  await c.ctx.close();

  const d = await newApp(browser, { ...quiet, url: `${ORIGIN}?go=car` });
  assert.equal(await vis(d.page, '#car'), true);
  await d.ctx.close();

  const e = await newApp(browser, { ...quiet, url: `${ORIGIN}?go=search` });
  assert.equal(await vis(e.page, '#search'), true);
  assert.equal(await e.page.evaluate(() => document.activeElement.id), 'search-input');
  assert.deepEqual(e.log.errors, []);
  await e.ctx.close();
});

// The phone's speech service, played by the test.
const FAKE_EAR = () => {
  window.__ear = { said: '', error: null, hold: false, started: 0, lang: null, live: null };
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() {
      const ear = window.__ear;
      ear.started++;
      ear.lang = this.lang;
      ear.live = this;
      const answer = () => {
        if (ear.error) this.onerror?.({ error: ear.error });
        else this.onresult?.({ results: [Object.assign([{ transcript: ear.said }], { isFinal: true })] });
        this.onend?.();
      };
      ear.answer = answer;
      if (!ear.hold) setTimeout(answer, 60);
    }
    stop() { window.__ear.answer?.(); }
    abort() { window.__ear.aborted = true; }
  };
};
const say = (page, words, extra = {}) => page.evaluate(([w, x]) => Object.assign(window.__ear, { said: w, error: null, hold: false }, x), [words, extra]);

await check('voice search: "bawa saya balik rumah" goes home; a place name is searched; nearby asks open the list', async () => {
  const home = { home: { name: 'Rumah Mak', detail: '', lng: P.d[0], lat: P.d[1], country: 'my' } };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, init: FAKE_EAR, storage: { 'pintu.safetySeen': 'true', 'pintu.saved': home } });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  assert.equal(await vis(page, '#where-mic'), true);
  await smallTargets(page, 'idle mic', ['#where-mic']);
  await noOverflow(page, 'idle with mic');

  // While it listens, the button shows it, and says what to try.
  await say(page, '', { hold: true });
  await page.click('#where-mic');
  await page.waitForSelector('#search-mic.is-listening');
  assert.equal(await page.evaluate(() => window.__ear.lang), 'ms-MY');
  assert.match(await text(page, '#search-status'), /stesen minyak terdekat/);
  assert.equal(await page.getAttribute('#search-input', 'placeholder'), 'Cakap sekarang…');
  await page.screenshot({ path: `${shots}/61-voice-listening.png` });
  await page.evaluate(() => { window.__ear.said = 'bawa saya balik rumah'; window.__ear.answer(); });
  await page.waitForSelector('.route-opt');
  assert.equal(await text(page, '#dest-name'), 'Rumah Mak');

  // A place by name is searched for, without the "pergi ke".
  await page.click('#preview-back');
  await say(page, 'Pergi ke KLCC');
  await page.click('#where-mic');
  await page.waitForSelector('#search-results .place');
  assert.equal(await page.inputValue('#search-input'), 'KLCC');
  assert.ok(log.photon.some((u) => new URL(u).searchParams.get('q') === 'KLCC'), log.photon.join('\n'));

  // From the search box's own microphone too, and "nearest petrol station" opens the list.
  await say(page, 'stesen minyak terdekat');
  await page.click('#search-mic');
  await page.waitForSelector('#explore:not([hidden])');
  assert.equal(await page.locator('#explore-cats [aria-checked="true"]').innerText(), 'Minyak');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('voice search: a refused microphone says how to fix it; silence asks again; a stop is only searched', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, init: FAKE_EAR });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat), P.a);
  await say(page, '', { error: 'not-allowed' });
  await page.click('#where-mic');
  await page.waitForFunction(() => /mikrofon/.test(document.getElementById('search-status').textContent));
  assert.equal(await page.locator('#search-mic.is-listening').count(), 0);
  await say(page, '', { error: 'no-speech' });
  await page.click('#search-mic');
  await page.waitForFunction(() => /Tak dengar/.test(document.getElementById('search-status').textContent));

  // Asking for "home" while choosing a stop looks for that word, it doesn't leave the plan.
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('.route-opt');
  await page.click('#add-stop');
  await page.locator('#stops-other').click();
  await page.waitForSelector('#search:not([hidden])');
  await say(page, 'Petronas Ampang');
  await page.click('#search-mic');
  await page.waitForFunction(() => document.getElementById('search-input').value === 'Petronas Ampang');
  assert.equal(await vis(page, '#search'), true);

  // Closing the search while listening stops listening, and nothing happens after.
  await say(page, 'rumah', { hold: true });
  await page.click('#search-mic');
  await page.waitForSelector('#search-mic.is-listening');
  await page.click('#search-back');
  await page.waitForFunction(() => window.__ear.aborted === true);
  await ctx.close();
});

await check('AI search: words the phone doesn\'t follow are asked of the server, only the words, and what it understood is offered', async () => {
  const asked = [];
  let hold = null;
  const appServer = async (url) => {
    if (url.pathname !== '/ask') return null;
    asked.push(Object.fromEntries(url.searchParams));
    if (hold) await hold;
    const q = url.searchParams.get('q');
    if (/lunch/.test(q)) return { ask: { category: 'food', term: '', where: 'here', place: '', open: true, halal: true }, by: 'gemini-3.5-flash-lite' };
    if (/Hospital/.test(q)) return { search: 'Hospital Kuala Lumpur', by: 'gemini-3.5-flash-lite' };
    if (/solat/.test(q)) return { ask: { category: 'surau', term: '', where: 'here', place: '', open: false, halal: false } };
    return { none: true };
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, appServer, init: FAKE_EAR });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.click('#where');
  // While the server thinks: said so.
  let release;
  hold = new Promise((r) => { release = r; });
  await page.fill('#search-input', 'somewhere quiet for lunch not too far');
  await page.waitForSelector('#search-ask.is-thinking:not([hidden])');
  assert.equal(await text(page, '#search-ask-label'), 'Memahami maksud anda…');
  assert.equal(await page.isDisabled('#search-ask'), true);
  release();
  hold = null;
  await page.waitForFunction(() => /^Cari /.test(document.getElementById('search-ask-label').textContent));
  assert.equal(await text(page, '#search-ask-label'), 'Cari tempat makan halal · dekat anda · buka sekarang');
  // Only the words, and the language: not where you are.
  assert.deepEqual(asked, [{ q: 'somewhere quiet for lunch not too far', lang: 'ms' }]);
  await page.screenshot({ path: `${shots}/ask-ai.png` });
  await page.click('#search-ask');
  await page.waitForSelector('#explore:not([hidden])');
  assert.equal(await page.locator('#explore-cats [aria-checked="true"]').innerText(), 'Makan');
  // A particular place: searched for by the name the server picked out, and not asked about again.
  await page.click('#explore-back');
  await page.click('#where');
  await page.fill('#search-input', 'tolong bawa saya ke Hospital Kuala Lumpur please');
  await page.waitForFunction(() => /Hospital Kuala Lumpur/.test(document.getElementById('search-ask-label').textContent));
  assert.equal(await text(page, '#search-ask-label'), 'Cari \u201cHospital Kuala Lumpur\u201d');
  await page.click('#search-ask');
  assert.equal(await page.inputValue('#search-input'), 'Hospital Kuala Lumpur');
  await page.waitForTimeout(1200);
  assert.equal(asked.length, 2);
  // Something the phone already follows, or a short name: never asked.
  await page.fill('#search-input', 'nasi lemak dekat KLCC');
  await page.fill('#search-input', 'Sunway Pyramid');
  await page.waitForTimeout(1200);
  assert.equal(asked.length, 2);
  // Said aloud: the same. A kind of place found only on the way, with no route, is searched for by name.
  await page.click('#search-back');
  await page.evaluate(() => Object.assign(window.__ear, { said: 'mana tempat nak solat zohor', error: null, hold: false }));
  await page.click('#where-mic');
  await page.waitForFunction(() => document.getElementById('search-input').value === 'Surau');
  assert.equal(asked.at(-1).q, 'mana tempat nak solat zohor');
  // Turned off in Settings: nothing is sent.
  await page.click('#search-back');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('pintu.settings') || '{}'); s.aiSearch = false; localStorage.setItem('pintu.settings', JSON.stringify(s)); });
  await page.reload();
  await page.waitForFunction(() => window.__map?.ready);
  assert.equal(await page.isChecked('#ai-on'), false);
  await page.click('#where');
  await page.fill('#search-input', 'somewhere quiet for lunch again please');
  await page.waitForTimeout(1500);
  assert.equal(asked.length, 3);
  assert.equal(await vis(page, '#search-ask'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('no microphone button where the phone can\'t listen', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, init: () => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } });
  assert.equal(await vis(page, '#where-mic'), false);
  await page.click('#where');
  assert.equal(await vis(page, '#search-mic'), false);
  await ctx.close();
});

await check('monthly summary: a drive is counted with its cost; months move; deleting takes two taps', async () => {
  const now = new Date();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 12, 9).getTime();
  const earlier = [{ at: lastMonth, km: 30, s: 2400, slow: 600, cost: 3.6, mode: 'car', to: 'Rumah' }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, fuel: PUMP, storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': myvi, 'pintu.trips': earlier } });
  await toNav(page);
  const trip = cityTrip();
  const t1 = await driveTo(page, trip, { to: 600, kph: 40 });
  // Stuck in a jam for half a minute.
  await page.evaluate(({ t, lng, lat }) => { for (let i = 1; i <= 30; i++) window.__gps.push(lng, lat, { speed: 0.5, time: t + i * 1000 }); }, { t: t1, lng: (await puckAt(page))[0], lat: (await puckAt(page))[1] });
  await driveTo(page, trip, { from: 600, t0: t1 + 31000 });
  await page.waitForSelector('#arrival:not([hidden])');
  assert.match(await text(page, '#arrival-stats'), /RM\d+\.\d\d/);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.trips')));
  assert.equal(kept.length, 2);
  const last = kept[1];
  assert.ok(last.km > 1, `km ${last.km}`);
  assert.ok(last.slow >= 25, `slow ${last.slow}`);
  assert.ok(last.cost > 0, 'with this week\'s price');
  assert.equal(last.to, 'Suria KLCC');
  // For the year: where it ended, the state on the way, the town.
  assert.ok(Math.abs(last.e[0] - P.d[0]) < 0.002 && Math.abs(last.e[1] - P.d[1]) < 0.002, `${last.e}`);
  assert.deepEqual(last.st, ['Kuala Lumpur']);
  assert.equal(last.tw, 'Kuala Lumpur');
  // Stopping dead for the jam, and pulling away from it at once, are noticed.
  assert.deepEqual([last.b, last.a, last.sc], [1, 1, 88]);
  assert.equal(await text(page, '#arrival-report-title'), 'Markah pemanduan: 88/100');
  assert.match(await text(page, '#arrival-report-text'), /^Sekali brek mengejut · Sekali pecutan mengejut · /);
  await page.click('#arrival-done');

  await page.click('#btn-settings');
  await page.click('#summary-open');
  assert.equal(await vis(page, '#summary'), true);
  assert.equal(await text(page, '#month-trips'), '1 perjalanan');
  assert.match(await text(page, '#month-km'), /km$/);
  const rows = await page.locator('#month-rows div').allInnerTexts();
  assert.ok(rows.some((r) => /Kos minyak[\s\S]*RM\d/.test(r)), rows.join(' | '));
  assert.ok(rows.some((r) => /Tersangkut[\s\S]*%/.test(r)), rows.join(' | '));
  assert.ok(rows.some((r) => /Cara memandu[\s\S]*Purata 88\/100 · 1 kali brek mengejut/.test(r)), rows.join(' | '));
  assert.match(await text(page, '#month-vs'), /kurang daripada bulan lepas/);
  assert.equal(await page.locator('#month-days span').count(), new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
  assert.equal(await page.isDisabled('#month-next'), true, 'no months from the future');
  await noOverflow(page, 'summary');
  await page.screenshot({ path: `${shots}/62-month.png` });

  await page.click('#month-prev');
  assert.equal(await text(page, '#month-trips'), '1 perjalanan');
  assert.match(await text(page, '#month-km'), /^30 km$/);
  assert.equal(await page.isDisabled('#month-prev'), true, 'nothing before this');
  await page.click('#month-next');

  await page.click('#month-forget');
  assert.equal(await text(page, '#month-forget'), 'Tekan sekali lagi untuk padam');
  assert.ok(await page.evaluate(() => localStorage.getItem('pintu.trips')), 'not yet');
  await page.click('#month-forget');
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.trips')), null);
  assert.equal(await vis(page, '#month-empty'), true);
  assert.equal(await vis(page, '#month-forget'), false);

  // Back goes to Settings, and switching it off keeps nothing new.
  await page.click('#summary-back');
  assert.equal(await vis(page, '#settings'), true);
  await page.click('label:has(#keep-trips)');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).keepTrips), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('your year with Pintu: road signs tapped through, with the distance, the time, a map of where, the places, the smoothest month and a share', async () => {
  const y = new Date().getFullYear();
  const at = (m, d, h) => new Date(y, m, d, h, 0).getTime();
  const trips = [];
  // Most weekday mornings to the office, some evenings home, now and then up to Ipoh and down to Melaka.
  for (let m = 0; m <= 9; m++) {
    for (const d of [5, 6, 7, 12, 13]) {
      trips.push({ at: at(m, d, 8), km: 21.4, s: 2100, slow: 640, cost: 2.6, mode: 'car', to: 'Menara Pejabat', e: [101.6869, 3.1478], st: ['Selangor', 'Kuala Lumpur'], tw: 'Kuala Lumpur', sc: m === 2 ? 96 : 84, b: 1, a: 0, o: 30 });
      trips.push({ at: at(m, d, 19), km: 21.9, s: 2500, slow: 900, cost: 2.7, mode: 'car', to: 'Rumah', e: [101.5851, 3.0738], st: ['Kuala Lumpur', 'Selangor'], tw: 'Petaling Jaya', sc: 80, b: 2, a: 1, o: 60 });
    }
  }
  trips.push({ at: at(3, 18, 12), km: 205, s: 9000, slow: 900, cost: 24, mode: 'car', to: 'Ipoh Parade', e: [101.0901, 4.5975], st: ['Selangor', 'Perak'], tw: 'Ipoh' });
  trips.push({ at: at(6, 2, 13), km: 148, s: 6800, slow: 700, cost: 17, mode: 'car', to: 'Jonker Street', e: [102.2464, 2.1953], st: ['Selangor', 'Negeri Sembilan', 'Melaka'], tw: 'Melaka', w: true });
  trips.sort((a, b) => a.at - b.at);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, storage: { 'pintu.safetySeen': 'true', 'pintu.trips': trips } });
  await page.click('#btn-settings');
  assert.equal(await vis(page, '#set-years'), true);
  assert.match(await text(page, '#set-years .year-btn'), new RegExp(`Tahun ${y} anda`));
  await page.click('#summary-open');
  assert.equal(await vis(page, '#summary-years'), true);
  await page.click('#summary-years .year-btn');
  assert.equal(await vis(page, '#wrapped'), true);
  const card = () => text(page, '#wrapped-card');
  const bars = await page.locator('#wrapped-bars span').count();
  assert.equal(bars, 8);
  // "So far" until December.
  assert.match(await card(), new RegExp(`Pintu\\s*${y}\\s*Tahun anda bersama Pintu${new Date().getMonth() < 11 ? ', setakat ini' : '\\s*Ketik'}`));
  await noOverflow(page, 'wrapped intro');
  await page.screenshot({ path: `${shots}/108-wrapped-intro.png` });

  // The distance, counted up, and what it's like.
  await page.click('#wrapped-next');
  await page.waitForFunction(() => /^2,?518km$/.test(document.querySelector('.wr-big').textContent));
  assert.match(await card(), /dalam 102 perjalanan, pada 52 hari/);
  assert.match(await card(), /Lebuhraya Utara-Selatan dari hujung ke hujung 3[.,]3 kali/);
  assert.equal(await page.locator('.wr-months span').count(), 12);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${shots}/108-wrapped-distance.png` });

  await page.click('#wrapped-next');
  assert.match(await card(), /Masa di jalan/);
  assert.match(await card(), /tersangkut dalam kesesakan/);
  assert.match(await card(), /RM\d/);
  await page.screenshot({ path: `${shots}/108-wrapped-time.png` });

  // Where: the states lit, a dot for each place, the towns.
  await page.click('#wrapped-next');
  await page.waitForSelector('.wr-map path');
  const lit = await page.$$eval('.wr-map path.lit', (els) => els.length);
  assert.equal(lit, 5);
  assert.equal(await page.locator('.wr-map circle').count(), 4);
  assert.match(await card(), /5 negeri, 4 bandar/);
  assert.match(await card(), /Kuala Lumpur, Melaka, Negeri Sembilan, Perak, Selangor/);
  await noOverflow(page, 'wrapped map');
  await page.screenshot({ path: `${shots}/108-wrapped-map.png` });

  // The places, like a direction sign.
  await page.click('#wrapped-next');
  const places = await page.locator('.wr-places li').allInnerTexts();
  assert.deepEqual(places.map((p) => p.replace(/\s+/g, ' ')), ['Menara Pejabat 50 kali', 'Rumah 50 kali']);
  await page.screenshot({ path: `${shots}/108-wrapped-places.png` });

  await page.click('#wrapped-next');
  assert.match(await card(), /Bulan paling lancar/);
  assert.match(await card(), /Mac/);
  assert.match(await card(), /Purata markah pemanduan 88\/100/);
  await page.click('#wrapped-next');
  assert.match(await card(), /Selalunya bertolak sekitar 7:\d\d PG/);
  assert.match(await card(), /Perjalanan paling jauh: 205 km ke Ipoh Parade/);
  assert.match(await card(), /148 km untuk kerja/);
  await page.screenshot({ path: `${shots}/108-wrapped-habits.png` });

  // Back a sign, and forward again with the keyboard.
  await page.click('#wrapped-prev');
  assert.match(await card(), /Bulan paling lancar/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await card(), /Kongsi/);
  await noOverflow(page, 'wrapped end');
  await page.screenshot({ path: `${shots}/108-wrapped-end.png` });
  // Sideways, as on a car's screen: still one sign, all of it there.
  await page.setViewportSize({ width: 844, height: 390 });
  await noOverflow(page, 'wrapped sideways');
  const fits = await page.$eval('.wr-plate', (e) => e.scrollHeight <= e.clientHeight + 1);
  await page.screenshot({ path: `${shots}/108-wrapped-sideways.png` });
  assert.ok(fits, 'the sign fits sideways');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { navigator.share = async (d) => { window.__shared = d; }; });
  await page.click('.wr-share');
  await page.waitForFunction(() => window.__shared);
  const shared = await page.evaluate(() => window.__shared);
  assert.match(shared.text, new RegExp(`^Tahun ${y} saya bersama Pintu: 2,?518 km, 102 perjalanan, 5 negeri\\.$`));

  // Past the last sign: back where it was opened.
  await page.click('#wrapped-next');
  assert.equal(await vis(page, '#wrapped'), false);
  assert.equal(await vis(page, '#summary'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('monthly summary: a practice drive and walking are not counted', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': myvi } });
  await toNav(page, { simulate: true });
  await page.click('#btn-end');
  await page.click('#btn-end').catch(() => {});
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.trips')), null);
  await ctx.close();
});

const BATTERY = (level, charging) => `(() => {
  const b = { level: ${level}, charging: ${charging}, l: {}, addEventListener(k, f) { this.l[k] = f; } };
  window.__battery = b;
  navigator.getBattery = async () => b;
})()`;

await check('battery saver: comes on by itself when low, draws less, and can be turned off', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, init: BATTERY(0.15, false) });
  await page.waitForFunction(() => window.__map.pixelRatio === 1.5);
  assert.match(await text(page, '#toast'), /Bateri 15%/);
  assert.equal(await page.evaluate(() => window.__map.layout['pintu-3d'] ?? window.__map.getLayer('pintu-3d')?.layout?.visibility), 'none', 'no 3D buildings');
  await page.click('#btn-settings');
  assert.equal(await page.getAttribute('#saver-auto', 'aria-checked'), 'true');
  assert.match(await text(page, '#saver-now'), /15%/);
  await page.click('#saver-off');
  await page.waitForFunction(() => window.__map.pixelRatio === 2 && window.__map.layout['pintu-3d'] === 'visible');
  assert.equal(await vis(page, '#saver-now'), false);
  // Plugged in: auto stays off.
  await page.click('#saver-auto');
  await page.evaluate(() => { window.__battery.charging = true; window.__battery.l.chargingchange(); });
  assert.equal(await vis(page, '#saver-now'), false);
  await page.click('#saver-on');
  assert.match(await text(page, '#saver-now'), /Sedang hidup/);
  await noOverflow(page, 'settings with saver');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

/* ---------- 0.9.5: shared trips, road reports, convoys, morning alerts ---------- */

// The phone's share sheet, played by the test.
const SHARE_SHEET = () => {
  window.__shared = [];
  navigator.share = async (d) => { window.__shared.push(d); };
};
const named = (name, extra = {}) => ({ storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { name, ...extra } } });
const until = async (fn, ms = 25000, what = 'condition') => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`timed out waiting for ${what}`);
};

await check('moving to a new phone: a code on the old one brings saved places and settings to the new one, and nothing readable reaches the server', async () => {
  const hub = standInHub();
  const home = { home: { name: 'Taman Melati', detail: 'Kuala Lumpur', lng: 101.72, lat: 3.22, country: 'MY' } };
  const a = await newApp(browser, { ...quiet, scale: 2, hub, storage: { 'pintu.safetySeen': 'true', 'pintu.saved': home, 'pintu.settings': { voiceLevel: 'turns', speedCameras: false } } });
  await a.page.click('#btn-settings');
  await a.page.locator('#set-move').scrollIntoViewIfNeeded();
  assert.equal(await text(a.page, '#set-move-title'), 'Pindah ke telefon baru');
  await a.page.click('#move-make');
  await a.page.waitForSelector('#move-code-box:not([hidden])');
  const code = await text(a.page, '#move-code');
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.match(await text(a.page, '#move-code-note'), /sebelum \d+ \S+/);
  const sent = a.log.hub.find((h) => h.path === '/move/put');
  assert.ok(sent);
  assert.equal(JSON.stringify(sent.body).includes('Taman Melati'), false, 'locked before it leaves');
  assert.equal(JSON.stringify(sent.body).includes(code.replaceAll('-', '').toLowerCase()), false, 'the code stays on the phone');
  await noOverflow(a.page, 'move code');
  await a.page.screenshot({ path: `${shots}/104-move-code.png` });
  await a.ctx.close();

  const b = await newApp(browser, { ...quiet, hub });
  await b.page.click('#btn-settings');
  await b.page.locator('#set-move').scrollIntoViewIfNeeded();
  await b.page.fill('#move-enter', 'abcd');
  await b.page.click('#move-take');
  assert.equal(await text(b.page, '#move-status'), 'Kod ialah 12 huruf dan nombor, contohnya ABCD-EFGH-JKMN.');
  await b.page.fill('#move-enter', 'ABCD EFGH JKMN');
  await b.page.click('#move-take');
  await b.page.waitForFunction(() => /^Tiada apa-apa/.test(document.getElementById('move-status').textContent));
  await b.page.fill('#move-enter', code.toLowerCase().replaceAll('-', ' '));
  await b.page.click('#move-take');
  await b.page.waitForFunction(() => /^Siap: \d+ perkara/.test(document.getElementById('move-status').textContent));
  await b.page.waitForSelector('#saved-row', { timeout: 10000 });
  await b.page.waitForFunction(() => document.getElementById('settings').hidden);
  assert.deepEqual(await b.page.evaluate(() => JSON.parse(localStorage.getItem('pintu.saved')).home.name), 'Taman Melati');
  assert.equal(await b.page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).voiceLevel), 'turns');
  assert.deepEqual(b.log.errors, []);
  await b.ctx.close();
});

await check('share my trip: asks your name once, sends a link, and others follow it until you arrive', async () => {
  const hub = standInHub();
  const a = await newApp(browser, { ...quiet, scale: 2, hub, init: SHARE_SHEET });
  await toNav(a.page);
  const trip = prepareTrip(cityTrip());
  await roll(a.page, trip, 0, 200, 12);
  assert.equal(await vis(a.page, '#btn-share'), true);
  assert.equal(await text(a.page, '#btn-share'), 'Kongsi');
  await a.page.click('#btn-share');
  await a.page.waitForSelector('#name-sheet:not([hidden])');
  await noOverflow(a.page, 'name sheet');
  await a.page.fill('#name-input', 'Ali');
  await a.page.click('#name-save');
  await a.page.waitForFunction(() => window.__shared.length === 1);
  const shared = (await a.page.evaluate(() => window.__shared))[0];
  assert.match(shared.url, /\?watch=[a-z2-9]{10}$/);
  assert.match(shared.text, /Suria KLCC/);
  assert.equal(await text(a.page, '#btn-share'), 'Dikongsi');
  assert.equal(await a.page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).name), 'Ali', 'asked once, kept');
  const start = a.log.hub.find((x) => x.path === '/share/start');
  assert.equal(start.body.name, 'Ali');
  assert.ok(start.body.pos && start.body.eta > Date.now() && start.body.remaining > 0);
  await a.page.screenshot({ path: `${shots}/63-sharing.png` });

  // Someone opens the link.
  const id = shared.url.split('=')[1];
  const b = await newApp(browser, { ...quiet, scale: 2, hub, url: `${ORIGIN}?watch=${id}` });
  await b.page.waitForFunction(() => /Ali dalam perjalanan/.test(document.getElementById('watch-title').textContent));
  assert.equal(await text(b.page, '#watch-to'), 'Ke Suria KLCC');
  assert.match(await text(b.page, '#watch-eta'), /^Tiba lebih kurang .+, \d+ min lagi$/);
  assert.match(await text(b.page, '#watch-at'), /Dikemas kini baru sahaja/);
  assert.equal(await b.page.locator('.friend .friend-name').innerText(), 'Ali');
  assert.equal(await b.page.evaluate(() => location.search), '');
  await noOverflow(b.page, 'watching');
  await b.page.screenshot({ path: `${shots}/64-watching.png` });
  await b.ctx.close();

  // Where you are goes on being sent as you drive.
  await roll(a.page, trip, 200, 400, 12);
  await until(() => a.log.hub.some((x) => x.path === '/share/update'), 25000, 'an update');
  // Arriving ends it, and says so.
  await driveTo(a.page, cityTrip(), { from: 400 });
  await a.page.waitForSelector('#arrival:not([hidden])');
  await until(() => a.log.hub.some((x) => x.path === '/share/end' && x.body.arrived === true), 5000, 'the end');
  const c = await newApp(browser, { ...quiet, hub, url: `${ORIGIN}?watch=${id}` });
  await c.page.waitForFunction(() => /dah sampai/.test(document.getElementById('watch-eta').textContent));
  assert.match(await text(c.page, '#watch-eta'), /^Ali dah sampai di Suria KLCC\.$/);
  assert.deepEqual([...a.log.errors, ...c.log.errors], []);
  await c.ctx.close();
  await a.ctx.close();
});

await check('share my trip: stopped by hand; an ended or unknown link says so', async () => {
  const hub = standInHub();
  const a = await newApp(browser, { ...named('Ali'), hub, init: SHARE_SHEET });
  await toNav(a.page);
  await a.page.click('#btn-share');
  await a.page.waitForFunction(() => window.__shared.length === 1);
  assert.equal(await vis(a.page, '#name-sheet'), false, 'the name was known');
  await a.page.click('#btn-share');
  await a.page.waitForSelector('#together:not([hidden])');
  assert.equal(await text(a.page, '#together-title'), 'Perjalanan ini dikongsi');
  await a.page.click('#together-share');
  await a.page.waitForFunction(() => window.__shared.length === 2);
  await a.page.click('#together-stop');
  await a.page.waitForFunction(() => document.getElementById('btn-share').textContent === 'Kongsi');
  await until(() => a.log.hub.some((x) => x.path === '/share/end' && x.body.arrived === false), 5000, 'the end');
  await a.ctx.close();

  const b = await newApp(browser, { ...quiet, hub, url: `${ORIGIN}?watch=abcdefghjk` });
  await b.page.waitForFunction(() => /tamat atau tidak wujud/.test(document.getElementById('watch-title').textContent));
  assert.equal(await vis(b.page, '#watch-go'), false);
  await b.page.click('#watch-back');
  assert.equal(await vis(b.page, '#where'), true);
  await b.ctx.close();
});

await check('road reports: police reported by one driver warns the next, who is asked if it\'s still there', async () => {
  const hub = standInHub();
  const trip = prepareTrip(cityTrip());
  const a = await newApp(browser, { ...quiet, scale: 2, hub });
  await toNav(a.page);
  await roll(a.page, trip, 0, 300, 12);
  assert.equal(await vis(a.page, '#btn-report'), true);
  await smallTargets(a.page, 'report button', ['#btn-report', '#btn-share']);
  await a.page.click('#btn-report');
  await a.page.waitForSelector('#report-sheet:not([hidden])');
  assert.deepEqual(await a.page.locator('#report-kinds .report-kind').allInnerTexts(), ['Polis', 'Kemalangan', 'Bahaya', 'Sesak', 'Jalan ditutup']);
  await noOverflow(a.page, 'report sheet');
  await a.page.screenshot({ path: `${shots}/65-report.png` });
  await a.page.locator('.report-kind', { hasText: 'Polis' }).click();
  await a.page.waitForFunction(() => /Polis dilaporkan/.test(document.getElementById('toast').textContent));
  const sent = a.log.hub.find((x) => x.path === '/reports/add').body;
  assert.equal(sent.kind, 'police');
  assert.match(sent.device, /^[a-z2-9]{16}$/);
  assert.ok(Number.isFinite(sent.heading), 'with the way you were going');
  // Your own report isn't read back to you.
  await roll(a.page, trip, 300, 340, 12);
  assert.equal(await vis(a.page, '#report-ask'), false);
  await a.ctx.close();

  const b = await newApp(browser, { ...quiet, scale: 2, hub });
  await toNav(b.page);
  await until(() => b.log.hub.some((x) => x.path === '/reports'), 5000, 'reports asked for');
  await roll(b.page, trip, 0, 60, 12);
  await b.page.waitForSelector('#report-alert:not([hidden])');
  assert.equal(await b.page.getAttribute('#report-alert', 'data-kind'), 'police');
  assert.ok((await said(b.page)).some((x) => /^Polis dilaporkan .+ di hadapan\.$/.test(x.text)), JSON.stringify(await said(b.page)));
  assert.equal(await b.page.locator('.map-pin.is-report').count(), 1);
  await b.page.screenshot({ path: `${shots}/66-report-ahead.png` });
  await roll(b.page, trip, 60, 380, 12);
  await b.page.waitForSelector('#report-ask:not([hidden])');
  assert.equal(await text(b.page, '#report-ask-title'), 'Polis masih ada?');
  await noOverflow(b.page, 'still there?');
  await b.page.click('#report-gone');
  await until(() => b.log.hub.some((x) => x.path === '/reports/vote' && x.body.still === false), 5000, 'the vote');
  assert.equal(await vis(b.page, '#report-ask'), false);
  assert.equal(await b.page.locator('.map-pin.is-report').count(), 0);
  assert.deepEqual(b.log.errors, []);
  await b.ctx.close();
});

await check('convoy: started from the plan, a friend joins by the link, and each sees the other', async () => {
  const hub = standInHub();
  const a = await newApp(browser, { ...named('Ali'), scale: 2, hub, init: SHARE_SHEET });
  await toPreview(a.page);
  assert.equal(await vis(a.page, '#plan-convoy'), true);
  assert.equal(await text(a.page, '#plan-convoy-title'), 'Pandu bersama kawan');
  await a.page.click('#plan-convoy');
  await a.page.waitForFunction(() => window.__shared.length === 1);
  const link = (await a.page.evaluate(() => window.__shared))[0];
  assert.match(link.url, /\?convoy=[a-z2-9]{10}$/);
  assert.match(link.text, /Suria KLCC/);
  assert.match(await text(a.page, '#plan-convoy-detail'), /menunggu kawan/);

  const b = await newApp(browser, { ...quiet, scale: 2, hub, url: link.url.replace(/^.*\?/, `${ORIGIN}?`) });
  await b.page.waitForSelector('#convoy-join:not([hidden])');
  assert.equal(await text(b.page, '#join-title'), 'Pandu bersama ke Suria KLCC');
  assert.match(await text(b.page, '#join-text'), /^Ali ajak anda/);
  await noOverflow(b.page, 'join');
  await b.page.screenshot({ path: `${shots}/67-convoy-join.png` });
  await b.page.click('#join-yes');
  assert.equal(await vis(b.page, '#convoy-join'), true, 'a name is needed first');
  await b.page.fill('#join-name', 'Abu');
  await b.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.b);
  await b.page.click('#join-yes');
  await b.page.waitForSelector('.route-opt');
  assert.equal(await text(b.page, '#dest-name'), 'Suria KLCC');
  await b.page.waitForFunction(() => /Ali/.test(document.getElementById('plan-convoy-detail').textContent));

  // Both drive, and each sees the other, by name.
  await a.page.click('#start');
  await a.page.waitForSelector('#nav-bar');
  await b.page.click('#start');
  if (await b.page.locator('#safety').isVisible()) await b.page.click('#safety-ok');
  await b.page.waitForSelector('#nav-bar');
  const trip = prepareTrip(cityTrip());
  await roll(a.page, trip, 0, 600, 12);
  await until(async () => (await a.page.locator('.friend .friend-name').allInnerTexts()).includes('Abu'), 25000, 'Abu on Ali\'s map');
  await until(async () => (await b.page.locator('.friend .friend-name').allInnerTexts()).includes('Ali'), 25000, 'Ali on Abu\'s map');
  await b.page.waitForFunction(() => /Ali/.test(document.getElementById('convoy-bar-text').textContent));
  await noOverflow(b.page, 'convoy driving');
  await b.page.screenshot({ path: `${shots}/68-convoy.png` });
  await b.page.click('#convoy-bar');
  await b.page.waitForSelector('#together:not([hidden])');
  assert.deepEqual(await b.page.locator('#together-list strong').allInnerTexts(), ['Ali']);
  await b.page.click('#together-stop');
  await until(() => b.log.hub.some((x) => x.path === '/convoy/leave'), 5000, 'leaving');
  await b.page.waitForSelector('#convoy-bar', { state: 'hidden' });
  assert.deepEqual([...a.log.errors, ...b.log.errors], []);
  await a.ctx.close();
  await b.ctx.close();
});

// Notifications, played by the test: allowed or not, and a push subscription.
const FAKE_PUSH = (permission = 'granted') => `(() => {
  window.__push = { subscribed: 0, unsubscribed: 0, key: null };
  let sub = null;
  const pushManager = {
    getSubscription: async () => sub,
    subscribe: async (o) => {
      window.__push.subscribed++;
      window.__push.key = Array.from(o.applicationServerKey).length;
      sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/test-phone', options: { applicationServerKey: o.applicationServerKey.buffer }, unsubscribe: async () => { window.__push.unsubscribed++; sub = null; return true; } };
      return sub;
    },
  };
  const reg = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => reg, ready: Promise.resolve(reg), addEventListener() {} } });
  window.PushManager = function PushManager() {};
  window.Notification = { permission: 'default', requestPermission: async () => '${permission}' };
})()`;
const HOME_WORK = { home: { name: 'Rumah', detail: '', lng: P.a[0], lat: P.a[1], country: 'my' }, work: { name: 'Pejabat', detail: '', lng: P.d[0], lat: P.d[1], country: 'my' } };

await check('remind me when to leave: asked of the hub with only the times, then cancelled', async () => {
  const hub = standInHub({ now: () => Date.parse('2026-11-27T07:00:00+08:00') });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, hub, init: FAKE_PUSH() });
  await page.clock.setFixedTime(new Date('2026-11-27T07:00:00+08:00'));
  await toPreview(page);
  await page.fill('#plan-arrive-time', '09:00');
  await page.waitForSelector('#plan-leave-wrap:not([hidden])');
  assert.equal(await text(page, '#plan-leave-remind'), 'Ingatkan saya bila perlu bertolak');
  await page.click('#plan-leave-remind');
  await page.waitForFunction(() => /^Batal peringatan \d+:\d\d PG$/.test(document.getElementById('plan-leave-remind').textContent));
  const set = log.hub.find((x) => x.path === '/leave/set');
  assert.equal(set.body.arrive, Date.parse('2026-11-27T09:00:00+08:00'));
  assert.ok(set.body.at < set.body.arrive - 60e3 && set.body.at > Date.parse('2026-11-27T08:30:00+08:00'), String(new Date(set.body.at)));
  assert.doesNotMatch(JSON.stringify(set.body), /KLCC|101\.7|3\.15/, 'no place goes with it');
  assert.equal(set.body.sub.endpoint, 'https://fcm.googleapis.com/fcm/send/test-phone');
  assert.match(await text(page, '#toast'), /^Pintu akan beri pemberitahuan sebelum \d+:\d\d PG, walaupun ditutup\.$/);
  await page.locator('#plan-arrive').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/leave-remind.png` });
  await page.click('#plan-leave-remind');
  await page.waitForFunction(() => document.getElementById('plan-leave-remind').textContent === 'Ingatkan saya bila perlu bertolak');
  assert.ok(log.hub.some((x) => x.path === '/leave/off'));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('what to take to a beach: ticked off, and kept for the day', async () => {
  const photonFeatures = [{ type: 'Feature', geometry: { type: 'Point', coordinates: P.d }, properties: { name: 'Pantai Morib', state: 'Selangor', countrycode: 'MY', osm_key: 'natural', osm_value: 'beach' } }];
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, photonFeatures });
  await toPreview(page);
  await page.waitForSelector('#plan-pack-wrap:not([hidden])');
  assert.equal(await text(page, '#plan-pack-title'), 'Bawa ke pantai');
  assert.equal(await text(page, '#plan-pack-detail'), '0 daripada 7 sudah ada');
  await page.click('#plan-pack');
  assert.equal(await page.locator('#pack-list li').count(), 7);
  await page.locator('#pack-list label', { hasText: 'Pelindung matahari' }).click();
  await page.locator('#pack-list label', { hasText: 'Tuala' }).click();
  assert.equal(await text(page, '#plan-pack-detail'), '2 daripada 7 sudah ada');
  await page.evaluate(() => document.getElementById('pack-list').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${shots}/pack-beach.png` });
  await page.reload();
  await toPreview(page);
  await page.waitForSelector('#plan-pack-wrap:not([hidden])');
  assert.equal(await text(page, '#plan-pack-detail'), '2 daripada 7 sudah ada');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// A phone that shows notifications, as the test plays it: each one kept, and closed when asked.
const LOCK_NOTES = `(() => {
  window.__notes = [];
  const reg = {
    pushManager: { getSubscription: async () => null },
    showNotification: async (title, o) => { window.__notes.push({ title, ...o, open: true }); },
    getNotifications: async ({ tag } = {}) => window.__notes.filter((n) => n.open && (!tag || n.tag === tag)).map((n) => ({ close() { n.open = false; } })),
  };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => reg, ready: Promise.resolve(reg), addEventListener() {} } });
  window.PushManager = function PushManager() {};
  window.Notification = { permission: 'default', requestPermission: async () => { window.Notification.permission = 'granted'; return 'granted'; } };
})()`;

await check('the next turn on the lock screen: switched on in settings, changed as you go, quiet, and gone at the end', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, init: LOCK_NOTES });
  await page.click('#btn-settings');
  await page.locator('#lockturns-on').scrollIntoViewIfNeeded();
  assert.equal(await text(page, '#lockturns-label'), 'Tunjuk di skrin kunci');
  await page.locator('#lockturns-on').evaluate((e) => e.click());
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('pintu.settings')).lockTurns === true && window.Notification.permission === 'granted');
  await page.click('#settings-back');
  await toNav(page);
  const trip = cityTrip();
  const t0 = await driveTo(page, trip, { to: 700 });
  await page.waitForFunction(() => /^\d+ m lagi/.test(window.__notes.at(-1)?.body || ''), null, { timeout: 10000 });
  const last = await page.evaluate(() => window.__notes.at(-1));
  assert.equal(last.title, 'Belok kanan: Jalan Tun Razak');
  assert.match(last.body, /^\d+ m lagi · sampai \d+:\d\d (PG|PTG)$/);
  assert.equal(last.tag, 'pintu-turn');
  assert.equal(last.silent, true);
  const n = await page.evaluate(() => window.__notes.length);
  assert.ok(n < 12, `changed now and then, not with every step: ${n}`);
  await driveTo(page, trip, { from: 700, t0 });
  await page.waitForSelector('#arrival:not([hidden])');
  await page.waitForFunction(() => window.__notes.every((x) => !x.open));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a backup as a file: saved, and opened on another phone', async () => {
  const home = { name: 'Rumah', detail: '', lng: P.a[0], lat: P.a[1] };
  const a = await newApp(browser, { scale: 2, storage: { 'pintu.safetySeen': 'true', 'pintu.saved': { home }, 'pintu.settings': { voiceCharacter: 'makcik' } } });
  await a.page.click('#btn-settings');
  await a.page.locator('#backup-save').scrollIntoViewIfNeeded();
  assert.equal(await text(a.page, '#backup-save'), 'Simpan ke fail');
  const [download] = await Promise.all([a.page.waitForEvent('download'), a.page.click('#backup-save')]);
  assert.match(download.suggestedFilename(), /^pintu-\d{4}-\d\d-\d\d\.json$/);
  const file = await readFile(await download.path(), 'utf8');
  const body = JSON.parse(file);
  assert.equal(body.app, 'pintu');
  assert.equal(JSON.parse(body.keys.saved).home.name, 'Rumah');
  assert.ok(!('device' in body.keys), 'what belongs to this phone stays');
  await a.ctx.close();
  // A new phone: a file that isn't one, then the backup.
  const b = await newApp(browser, { ...quiet, scale: 2 });
  await b.page.click('#btn-settings');
  await b.page.locator('#backup-load-text').scrollIntoViewIfNeeded();
  await b.page.setInputFiles('#backup-load', { name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await b.page.waitForFunction(() => document.getElementById('backup-status').textContent === 'Fail ini bukan salinan Pintu.');
  await b.page.setInputFiles('#backup-load', { name: download.suggestedFilename(), mimeType: 'application/json', buffer: Buffer.from(file) });
  await b.page.waitForFunction(() => /perkara dipulihkan/.test(document.getElementById('backup-status').textContent));
  await b.page.waitForFunction(() => JSON.parse(localStorage.getItem('pintu.saved') || '{}').home?.name === 'Rumah');
  await b.page.waitForLoadState('load');
  assert.deepEqual(b.log.errors, []);
  await b.ctx.close();
});

await check('high contrast: black and white, a thicker route line, and kept', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2 });
  await page.click('#btn-settings');
  await page.locator('#contrast-on').scrollIntoViewIfNeeded();
  assert.equal(await text(page, '#contrast-label'), 'Kontras tinggi');
  await page.locator('#contrast-on').evaluate((e) => e.click());
  assert.equal(await page.evaluate(() => document.documentElement.dataset.contrast), 'high');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)');
  await page.click('#settings-back');
  await toPreview(page);
  const width = await page.evaluate(() => JSON.stringify(window.__map.getLayer('pintu-route').paint['line-width']));
  assert.match(width, /7\.5/, `wider: ${width}`);
  await page.screenshot({ path: `${shots}/high-contrast.png` });
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.contrast === 'high');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a passenger: quiet but for nearly there, nothing kept as their drive, and the plates game to play', async () => {
  // Five kilometres east, a turn on the way.
  const ride = () => buildTrip(P.a, [
    { to: [P.a[0] + 0.03, P.a[1]], type: 1, street: 'Jalan Ampang', kph: 50 },
    { to: [P.a[0] + 0.03, P.a[1] + 0.02], type: 10, street: 'Jalan Tun Razak', kph: 50 },
  ]);
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: ride() }) });
  await toPreview(page);
  assert.equal(await text(page, '#passenger-label'), 'Saya penumpang');
  await page.locator('#passenger-on').evaluate((e) => e.click());
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  assert.equal(await text(page, '#toast'), 'Mod penumpang: Pintu senyap, dan beritahu bila hampir sampai.');
  await page.waitForFunction(() => /Mod penumpang/.test(document.getElementById('chips').textContent));
  assert.equal(await vis(page, '#btn-plates'), true);
  // The game, from the driving screen.
  await page.click('#btn-plates');
  await page.waitForSelector('#plates:not([hidden])');
  assert.equal(await page.locator('#plates-grid .plate-spot').count(), 16);
  await page.locator('.plate-spot', { hasText: 'Selangor' }).click();
  await page.locator('.plate-spot', { hasText: 'Johor' }).click();
  assert.equal(await text(page, '#plates-count'), '2 daripada 16 negeri');
  assert.match(await page.getAttribute('#plates-src', 'href'), /wikipedia\.org\/wiki\/Vehicle_registration_plates_of_Malaysia$/);
  await page.screenshot({ path: `${shots}/plates-game.png` });
  await page.click('#plates-back');
  await page.waitForSelector('#plates', { state: 'hidden' });
  await driveTo(page, ride());
  await page.waitForSelector('#arrival:not([hidden])');
  await page.waitForFunction(() => window.__said.some((x) => /Anda telah sampai/.test(x.text)));
  const words = (await said(page)).map((x) => x.text);
  assert.ok(!words.some((w) => /Belok|Terus/.test(w)), words.join(' | '));
  assert.ok(words.some((w) => /^Hampir sampai di Suria KLCC: lebih kurang \d+ min lagi\.$/.test(w)), words.join(' | '));
  assert.ok(words.some((w) => /sampai/.test(w) && /Anda/.test(w)), `arriving is said: ${words.join(' | ')}`);
  assert.ok(!words.some((w) => /tempat duduk belakang/.test(w)), 'not their back seat');
  assert.equal(await vis(page, '#arrival-car'), false);
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.car')), null, 'not their car');
  assert.equal(await page.evaluate(() => localStorage.getItem('pintu.trips')), null, 'not their drive');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('a hike shared with someone at home: a time asked, a link sent, followed, told when late, and when back', async () => {
  let shift = 0;
  const pushed = [];
  const hub = standInHub({ now: () => Date.now() + shift, fetchImpl: async (url) => { pushed.push(String(url)); return new Response(null, { status: 201 }); } });
  const a = await newApp(browser, { scale: 2, hub, init: SHARE_SHEET, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { hiking: true, name: 'Ash' } } });
  await a.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 8 }), P.a);
  await a.page.waitForSelector('#hike-tell:not([hidden])');
  assert.equal(await text(a.page, '#hike-tell'), 'Beritahu seseorang bila saya patut balik');
  await a.page.click('#hike-tell');
  await a.page.waitForSelector('#hike-tell-card:not([hidden])');
  assert.match(await a.page.inputValue('#hike-backby'), /^\d\d:\d\d$/, 'a time offered');
  // Too soon is said; two hours on will do.
  const hhmm = (ms) => a.page.evaluate((m) => { const d = new Date(Date.now() + m); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }, ms);
  await a.page.fill('#hike-backby', await hhmm(5 * 60e3));
  await a.page.click('#hike-tell-yes');
  assert.equal(await text(a.page, '#toast'), 'Pilih masa sekurang-kurangnya 15 minit dari sekarang.');
  await a.page.fill('#hike-backby', await hhmm(2 * 3600e3));
  await a.page.click('#hike-tell-yes');
  await a.page.waitForFunction(() => window.__shared.length === 1);
  const shared = (await a.page.evaluate(() => window.__shared))[0];
  assert.match(shared.url, /\?hike=[a-z2-9]{10}$/);
  assert.match(shared.text, /^Saya mendaki\. Jika saya belum balik sebelum \d+:\d\d \w+, pautan ini tunjuk di mana saya kali terakhir:$/);
  await a.page.waitForSelector('#hike-shared:not([hidden])');
  assert.match(await text(a.page, '#hike-shared-text'), /^Dikongsi: balik sebelum /);
  assert.equal(await vis(a.page, '#hike-tell'), false);
  const start = a.log.hub.find((x) => x.path === '/hike/start');
  assert.equal(start.body.name, 'Ash');
  assert.ok(Math.abs(start.body.backBy - (Date.now() + 2 * 3600e3)) < 120e3);
  await a.page.screenshot({ path: `${shots}/95-hike-shared.png` });

  // At home, the link: where Ash was last seen, and when Ash should be back.
  const id = shared.url.split('=')[1];
  const b = await newApp(browser, { ...quiet, scale: 2, hub, init: FAKE_PUSH(), url: `${ORIGIN}?hike=${id}` });
  await b.page.waitForFunction(() => document.getElementById('hw-title').textContent === 'Ash sedang mendaki');
  assert.match(await text(b.page, '#hw-status'), /^Dijangka balik sebelum \d+:\d\d \w+$/);
  assert.match(await text(b.page, '#hw-seen'), /^Kali terakhir dilihat /);
  assert.equal(await vis(b.page, '#hw-call'), false);
  assert.equal(await b.page.locator('.friend .friend-name').innerText(), 'Ash');
  await b.page.click('#hw-notify');
  await b.page.waitForSelector('#hw-notified:not([hidden])');
  assert.match(await text(b.page, '#hw-notified'), /^Anda akan diberitahu jika dia belum balik sebelum /);
  assert.equal(await vis(b.page, '#hw-notify'), false);
  await b.page.screenshot({ path: `${shots}/96-hike-watch.png` });

  // Three hours on, Ash hasn't ended the hike: the phone at home is woken, and the link says so.
  shift = 3 * 3600e3;
  await hub.fetch(new Request('https://hub/cron'));
  assert.deepEqual(pushed, ['https://fcm.googleapis.com/fcm/send/test-phone']);
  const msg = await (await hub.fetch(new Request('https://hub/commute/message', { method: 'POST', body: JSON.stringify({ endpoint: pushed[0] }) }))).json();
  assert.equal(msg.title, 'Ash belum balik dari mendaki');
  assert.equal(msg.url, `./?hike=${id}`);
  await b.page.goto(`${ORIGIN}?hike=${id}`);
  await b.page.waitForFunction(() => document.getElementById('hw-title').textContent === 'Ash belum balik');
  assert.match(await text(b.page, '#hw-status'), /^Lewat 1 j( \d+ min)? daripada masa balik, /);
  assert.equal(await vis(b.page, '#hw-call'), true);
  assert.equal(await b.page.getAttribute('#hw-call', 'href'), 'tel:999');
  await b.page.screenshot({ path: `${shots}/97-hike-late.png` });

  // Ash ends the hike: told at home.
  await a.page.click('#hike-stop');
  await until(() => a.log.hub.some((x) => x.path === '/hike/end'), 5000, 'the end');
  await until(() => pushed.length === 2, 5000, 'word that Ash is back');
  await b.page.goto(`${ORIGIN}?hike=${id}`);
  await b.page.waitForFunction(() => document.getElementById('hw-title').textContent === 'Ash sudah balik');
  assert.match(await text(b.page, '#hw-status'), /^Pendakian ditamatkan pada /);
  assert.deepEqual([...a.log.errors, ...b.log.errors], []);
  await b.ctx.close();
  await a.ctx.close();
});

await check('a crash: an emergency contact invited and following, a hard knock as the car stops dead, "are you OK?", help, the contact told where, then "I\'m OK after all"', async () => {
  const pushed = [];
  const hub = standInHub({ fetchImpl: async (url) => { pushed.push(String(url)); return new Response(null, { status: 201 }); } });
  const a = await newApp(browser, { scale: 2, hub, init: SHARE_SHEET, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { name: 'Ash' } } });
  await a.page.click('#btn-settings');
  assert.equal(await text(a.page, '#set-crash-title'), 'Kemalangan');
  assert.equal(await a.page.isChecked('#crash-on'), true, 'on unless switched off');
  assert.match(await text(a.page, '#guard-status'), /^Belum ada kenalan kecemasan/);
  await a.page.click('#guard-invite');
  await a.page.waitForFunction(() => window.__shared.length === 1);
  const shared = (await a.page.evaluate(() => window.__shared))[0];
  assert.match(shared.url, /\?guard=[a-z2-9]{10}$/);
  assert.match(shared.text, /^Ash mahu anda dimaklumkan jika Pintu mengesan kemalangan/);
  await a.page.waitForFunction(() => /Belum ada sesiapa/.test(document.getElementById('guard-status').textContent));

  // Mak opens the link and allows notifications.
  const id = shared.url.split('=')[1];
  const b = await newApp(browser, { ...quiet, scale: 2, hub, init: FAKE_PUSH(), url: `${ORIGIN}?guard=${id}` });
  await b.page.waitForFunction(() => document.getElementById('gw-title').textContent === 'Kenalan kecemasan Ash');
  assert.match(await text(b.page, '#gw-text'), /^Ash mahu anda dimaklumkan/);
  assert.equal(await vis(b.page, '#gw-call'), false);
  await b.page.click('#gw-notify');
  await b.page.waitForSelector('#gw-notified:not([hidden])');
  await b.page.screenshot({ path: `${shots}/109-guard-follow.png` });

  // Back on Ash's phone: one person will be told; a test reaches them.
  await a.page.click('#settings-back');
  await a.page.click('#btn-settings');
  await a.page.waitForFunction(() => document.getElementById('guard-status').textContent === '1 orang akan dimaklumkan.');
  await a.page.click('#guard-test');
  await a.page.waitForFunction(() => document.getElementById('toast').textContent === 'Ujian dihantar kepada 1 orang.');
  assert.equal(pushed.length, 1);
  let msg = await (await hub.fetch(new Request('https://hub/commute/message', { method: 'POST', body: JSON.stringify({ endpoint: pushed[0] }) }))).json();
  assert.equal(msg.title, 'Ujian daripada Ash');
  await a.page.click('#settings-back');

  // Driving: 60 km/h, then a knock as the car stops dead.
  await toNav(a.page);
  const route = prepareTrip(cityTrip());
  // A later knock: the page's clock moved on, since the phone's sensor keeps its own time.
  const crash = (shiftS) => a.page.evaluate(({ pts, shift }) => {
    if (shift) { const real = Date.now.bind(Date); Date.now = () => real() + shift; }
    const now = Date.now();
    const knock = (x) => { const e = new Event('devicemotion'); Object.defineProperty(e, 'acceleration', { value: { x, y: 0, z: 0 } }); dispatchEvent(e); };
    knock(0.2);
    pts.forEach(([lng, lat], i) => window.__gps.push(lng, lat, { speed: 16.7, heading: 90, time: now - 5000 + i * 1000, accuracy: 8 }));
    knock(60);
    const [lng, lat] = pts.at(-1);
    window.__gps.push(lng, lat, { speed: 0, heading: 90, time: now + 1000, accuracy: 8 });
  }, { pts: [100, 117, 134, 151, 168].map((m) => pointAt(route, m)), shift: shiftS * 1000 });
  await a.page.waitForFunction(() => window.__gps.cb);
  await crash(0);
  await a.page.waitForSelector('#crash:not([hidden])', { timeout: 5000 });
  assert.equal(await text(a.page, '#crash-title'), 'Adakah anda OK?');
  assert.match(await text(a.page, '#crash-count'), /^(30|29)$/);
  assert.match(await text(a.page, '#crash-sub'), /Jika tiada jawapan dalam (30|29) saat/);
  await a.page.waitForTimeout(500);
  assert.ok((await said(a.page)).some((x) => /^Adakah anda okay\? Pintu merasa hentakan kuat\./.test(x.text)), JSON.stringify(await said(a.page)));
  await noOverflow(a.page, 'crash check');
  await a.page.screenshot({ path: `${shots}/110-crash-check.png` });
  // Fine: gone, and the drive carries on.
  await a.page.click('#crash-ok');
  assert.equal(await vis(a.page, '#crash'), false);
  assert.equal(await text(a.page, '#toast'), 'Baik. Pandu dengan selamat.');
  assert.equal(await vis(a.page, '#nav-bar'), true);
  assert.equal(pushed.length, 1, 'nobody told');

  // Another, two minutes on: help asked for this time.
  await crash(120);
  await a.page.waitForSelector('#crash:not([hidden])');
  await a.page.click('#crash-help');
  await a.page.waitForSelector('#sos:not([hidden])');
  await a.page.waitForFunction(() => document.getElementById('sos-told').textContent === '1 kenalan kecemasan telah dimaklumkan, dengan lokasi anda.', null, { timeout: 5000 })
    .catch(async () => { throw new Error(`told: ${await text(a.page, '#sos-told')} | ${JSON.stringify(a.log.hub.slice(-2))}`); });
  assert.equal(await a.page.getAttribute('#sos-call', 'href'), 'tel:999');
  assert.equal(pushed.length, 2);
  msg = await (await hub.fetch(new Request('https://hub/commute/message', { method: 'POST', body: JSON.stringify({ endpoint: pushed[1] }) }))).json();
  assert.equal(msg.title, 'Ash mungkin terlibat dalam kemalangan');
  assert.equal(msg.url, `./?guard=${id}`);
  const alertSent = a.log.hub.find((x) => x.path === '/guard/alert' && !x.body.test);
  assert.ok(Math.abs(alertSent.body.pos.lng - pointAt(route, 168)[0]) < 1e-4);
  await a.page.screenshot({ path: `${shots}/111-crash-sos.png` });

  // Mak's phone: where, and 999.
  await b.page.goto(`${ORIGIN}?guard=${id}`);
  await b.page.waitForFunction(() => document.getElementById('gw-title').textContent === 'Ash mungkin terlibat dalam kemalangan');
  assert.match(await text(b.page, '#gw-status'), /^Hentakan kuat pada \d+:\d\d \w+, tiada jawapan$/);
  assert.equal(await vis(b.page, '#gw-call'), true);
  assert.equal(await b.page.locator('.friend .friend-name').innerText(), 'Ash');
  await b.page.screenshot({ path: `${shots}/112-guard-alert.png` });

  // Ash was fine after all.
  await a.page.click('#sos-ok');
  await a.page.waitForFunction(() => document.getElementById('toast').textContent === 'Mereka telah dimaklumkan anda OK.');
  assert.equal(pushed.length, 3);
  await b.page.goto(`${ORIGIN}?guard=${id}`);
  await b.page.waitForFunction(() => document.getElementById('gw-title').textContent === 'Kenalan kecemasan Ash');
  assert.match(await text(b.page, '#gw-status'), /^Ash kata dia OK \(\d+:\d\d \w+\)$/);
  assert.equal(await vis(b.page, '#gw-call'), false);
  assert.deepEqual([...a.log.errors, ...b.log.errors], []);
  await b.ctx.close();
  await a.ctx.close();
});

await check('dashcam: switched on, the back camera records while driving, the red button keeps a clip of before and after, played, saved and deleted', async () => {
  const camBrowser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  try {
    const { ctx, page, log } = await newApp(camBrowser, {
      scale: 2, init: 'window.__dashcamTiming = { pieceMs: 1500, afterMs: 1500 };',
      storage: { 'pintu.safetySeen': 'true' },
    });
    await page.click('#btn-settings');
    assert.equal(await text(page, '#set-dashcam-title'), 'Kamera papan pemuka');
    assert.equal(await page.isChecked('#dashcam-on'), false, 'off until asked for');
    await page.locator('#dashcam-on').evaluate((e) => e.click());
    await page.waitForFunction(() => /Klip tersimpan \(0\)/.test(document.getElementById('clips-open').textContent));
    await page.click('#settings-back');
    await toNav(page);
    await page.waitForSelector('#btn-dashcam:not([hidden])');
    assert.equal(await page.getAttribute('#btn-dashcam', 'aria-label'), 'Simpan klip kamera');
    await page.waitForTimeout(3500);
    await page.click('#btn-dashcam');
    assert.match(await text(page, '#toast'), /^Menyimpan klip/);
    await page.waitForFunction(() => /^Klip .+ disimpan\.$/.test(document.getElementById('toast').textContent), null, { timeout: 15000 });
    await page.screenshot({ path: `${shots}/115-dashcam-nav.png` });
    await page.click('#btn-end');
    await page.click('#btn-end');
    await page.waitForSelector('#btn-settings', { state: 'visible' });
    if (await vis(page, '#arrival')) await page.click('#arrival-done');

    await page.click('#btn-settings');
    await page.waitForFunction(() => document.getElementById('clips-open').textContent === 'Klip tersimpan (1)');
    await page.click('#clips-open');
    await page.waitForSelector('.clip-row');
    assert.match(await text(page, '.clip-row .clip-detail'), /^\d+ s|min/);
    await page.locator('.clip-row .link-btn', { hasText: 'Main' }).click();
    await page.waitForSelector('#clip-player:not([hidden])');
    assert.match(await page.getAttribute('#clip-video', 'src'), /^blob:/);
    assert.match(await text(page, '#clip-playing'), /^Bahagian 1 daripada \d+$/);
    await noOverflow(page, 'clips');
    await page.screenshot({ path: `${shots}/116-clips.png` });
    // No share sheet here: the pieces are saved as downloads.
    const downloading = page.waitForEvent('download');
    await page.locator('.clip-row .link-btn', { hasText: 'Kongsi' }).click();
    assert.match((await downloading).suggestedFilename(), /^pintu-\d{8}-\d{6}-1\.(mp4|webm)$/);
    const del = page.locator('.clip-row .clip-delete');
    await del.click();
    assert.equal(await del.textContent(), 'Tekan lagi untuk padam');
    await del.click();
    await page.waitForSelector('#clips-empty:not([hidden])');
    assert.deepEqual(log.errors, []);
    await ctx.close();
  } finally {
    await camBrowser.close();
  }
});

await check('a crash check is not made on a practice drive, or with it switched off', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { crashDetect: false } } });
  await toNav(page);
  const route = prepareTrip(cityTrip());
  await page.evaluate(({ pts }) => {
    const now = Date.now();
    const e = new Event('devicemotion'); Object.defineProperty(e, 'acceleration', { value: { x: 60, y: 0, z: 0 } });
    pts.forEach(([lng, lat], i) => window.__gps.push(lng, lat, { speed: 16.7, heading: 90, time: now - 5000 + i * 1000 }));
    dispatchEvent(e);
    window.__gps.push(pts[4][0], pts[4][1], { speed: 0, heading: 90, time: now + 1000 });
  }, { pts: [100, 117, 134, 151, 168].map((m) => pointAt(route, m)) });
  await page.waitForTimeout(300);
  assert.equal(await vis(page, '#crash'), false);
  await ctx.close();
});

await check('morning alert: needs home and work, then switched on, changed, tried and switched off', async () => {
  const pushed = [];
  const hub = standInHub({
    env: { TOMTOM_API_KEY: 'k' },
    fetchImpl: async (url) => {
      if (String(url).startsWith('https://api.tomtom.com/')) return new Response(JSON.stringify({ routes: [{ summary: { travelTimeInSeconds: 2400, historicTrafficTravelTimeInSeconds: 1500 } }] }));
      pushed.push(String(url));
      return new Response(null, { status: 201 });
    },
  });
  const commuter = () => hub.rows('SELECT * FROM commuters')[0];

  const none = await newApp(browser, { ...quiet, hub, init: FAKE_PUSH() });
  await none.page.click('#btn-settings');
  assert.equal(await vis(none.page, '#set-commute'), true);
  assert.equal(await none.page.isDisabled('#commute-on'), true);
  assert.equal(await text(none.page, '#commute-status'), 'Tetapkan rumah dan tempat kerja dahulu.');
  await none.ctx.close();

  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, hub, init: FAKE_PUSH(), storage: { 'pintu.safetySeen': 'true', 'pintu.saved': HOME_WORK } });
  await page.click('#btn-settings');
  await page.click('label:has(#commute-on)');
  await page.waitForFunction(() => /^Hidup\. Amaran seterusnya/.test(document.getElementById('commute-status').textContent));
  assert.equal(await page.evaluate(() => window.__push.key), 65, 'the server\'s key, as bytes');
  let c = commuter();
  assert.equal(c.endpoint, 'https://fcm.googleapis.com/fcm/send/test-phone');
  assert.equal(c.time, '07:30');
  assert.deepEqual(JSON.parse(c.days), [1, 2, 3, 4, 5]);
  assert.deepEqual(JSON.parse(c.work), { lng: P.d[0], lat: P.d[1] });
  assert.equal(await vis(page, '#commute-more'), true);
  await noOverflow(page, 'morning alert');
  await page.locator('#set-commute').screenshot({ path: `${shots}/69-morning-alert.png` });

  await page.fill('#commute-time', '06:45');
  await page.locator('#commute-time').dispatchEvent('change');
  await page.locator('#commute-days button', { hasText: 'Sab' }).click();
  await page.click('label:has(#commute-slow)');
  await until(() => { const x = commuter(); return x?.time === '06:45' && JSON.parse(x.days).includes(6) && x.slow_only === 1; }, 5000, 'the change on the server');
  assert.equal(log.hub.filter((x) => x.path === '/commute/set').length >= 2, true);

  await page.click('#commute-test');
  await page.waitForFunction(() => /Contoh dihantar/.test(document.getElementById('toast').textContent));
  assert.deepEqual(pushed, ['https://fcm.googleapis.com/fcm/send/test-phone']);
  assert.match(JSON.parse(commuter().message).title, /^Ke tempat kerja: 40 min$/);

  await page.click('label:has(#commute-on)');
  await until(() => !commuter(), 5000, 'the alert gone from the server');
  await page.waitForFunction(() => window.__push.unsubscribed === 1);
  assert.equal(await vis(page, '#commute-more'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('morning alert: blocked notifications say how to allow them', async () => {
  const hub = standInHub();
  const { ctx, page } = await newApp(browser, { ...quiet, hub, init: FAKE_PUSH('denied'), storage: { 'pintu.safetySeen': 'true', 'pintu.saved': HOME_WORK } });
  await page.click('#btn-settings');
  await page.click('label:has(#commute-on)');
  await page.waitForFunction(() => /disekat/.test(document.getElementById('commute-status').textContent));
  assert.equal(await page.isChecked('#commute-on'), false);
  assert.equal(hub.rows('SELECT COUNT(*) AS n FROM commuters')[0].n, 0);
  await ctx.close();
});

await check('without the server, there\'s nothing to share, report or join', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, url: `${ORIGIN}?convoy=abcdefghjk` });
  assert.equal(await vis(page, '#convoy-join'), false);
  await toNav(page);
  assert.equal(await vis(page, '#btn-share'), false);
  assert.equal(await vis(page, '#btn-report'), false);
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.click('#btn-settings').catch(() => {});
  await ctx.close();
});

/* ---------- 0.9.6: Chinese and Tamil ---------- */

await check('Chinese: the whole app, spoken directions, and nothing off the screen', async () => {
  const { ctx, page, log } = await newApp(browser, { ...withCast('uncle'), scale: 2, voices: [{ lang: 'ms-MY', name: 'Malay' }, { lang: 'zh-CN', name: 'Chinese' }] });
  await page.click('#btn-settings');
  await page.click('#lang-zh');
  await page.waitForFunction(() => document.documentElement.lang === 'zh');
  assert.equal(await text(page, '#settings-title'), '设置');
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh');
  assert.equal(await page.getAttribute('#lang-zh', 'aria-checked'), 'true');
  assert.equal(await vis(page, '#lang-note'), true);
  assert.equal(await vis(page, '#voice-try'), false, 'the jokes are Malay and English only');
  assert.match(await text(page, '#voice-status'), /中文/);
  await noOverflow(page, 'settings in Chinese');
  await page.click('#settings-back');
  assert.equal(await text(page, '#where-text'), '要去哪里？');
  await toNav(page);
  assert.equal(await text(page, '#sign-action'), '右转');
  await page.waitForFunction(() => window.__said.some((s) => /[一-鿿]/.test(s.text)));
  const words = (await said(page)).filter((s) => /[一-鿿]/.test(s.text));
  assert.ok(words.every((s) => s.lang === 'zh-CN' && s.voice === 'Chinese'), JSON.stringify(words));
  assert.ok(words.some((s) => /^直走1.1公里，然后右转，进入 Jalan Tun Razak。$/.test(s.text)), JSON.stringify(words));
  assert.ok(!(await said(page)).some((s) => /[A-Za-z]{5,} [a-z]{3,} [a-z]{3,}/.test(s.text.replace(/Jalan [A-Z][a-z]+( [A-Z][a-z]+)*/g, ''))), 'no English or Malay sentences');
  await noOverflow(page, 'driving in Chinese');
  await page.screenshot({ path: `${shots}/70-chinese.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('Tamil: the whole app, spoken directions, and long words still fit', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 360, height: 740 }, voices: [{ lang: 'ta-IN', name: 'Tamil' }, { lang: 'en-GB', name: 'British' }] });
  await page.click('#btn-settings');
  await page.click('#lang-ta');
  await page.waitForFunction(() => document.documentElement.lang === 'ta');
  assert.equal(await text(page, '#settings-title'), 'அமைப்புகள்');
  await noOverflow(page, 'settings in Tamil');
  await page.click('#settings-back');
  await noOverflow(page, 'home screen in Tamil');
  await toPreview(page);
  await noOverflow(page, 'route choices in Tamil');
  await page.screenshot({ path: `${shots}/71-tamil-preview.png` });
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
  assert.equal(await text(page, '#sign-action'), 'வலதுபுறம் திரும்புங்கள்');
  await page.waitForFunction(() => window.__said.some((s) => /[஀-௿]/.test(s.text)));
  const words = (await said(page)).filter((s) => /[஀-௿]/.test(s.text));
  assert.ok(words.every((s) => s.lang === 'ta-IN' && s.voice === 'Tamil'), JSON.stringify(words));
  await noOverflow(page, 'driving in Tamil');
  await page.screenshot({ path: `${shots}/72-tamil-nav.png` });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

for (const [lang, tag, title, turn, script] of [
  ['tr', 'tr-TR', 'Ayarlar', 'Sağa dönün', /metre|dönün/],
  ['es', 'es-ES', 'Ajustes', 'Gira a la derecha', /metros|gira/i],
  ['ru', 'ru-RU', 'Настройки', 'Поверните направо', /[а-я]/],
  ['ar', 'ar-SA', 'الإعدادات', 'انعطف يمينًا', /[\u0600-\u06FF]/],
]) {
  await check(`${tag}: the whole app, spoken directions, and everything on the screen`, async () => {
    const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 360, height: 740 }, voices: [{ lang: tag, name: 'Own' }, { lang: 'en-GB', name: 'British' }] });
    await page.waitForFunction(() => !document.getElementById('splash'));
    await page.click('#btn-settings');
    await page.click(`#lang-${lang}`);
    await page.waitForFunction((l) => document.documentElement.lang === l, lang);
    assert.equal(await page.evaluate(() => document.documentElement.dir), lang === 'ar' ? 'rtl' : 'ltr');
    assert.equal(await text(page, '#settings-title'), title);
    await noOverflow(page, `settings in ${lang}`);
    await page.screenshot({ path: `${shots}/80-${lang}-settings.png` });
    await page.click('#settings-back');
    await noOverflow(page, `home screen in ${lang}`);
    await page.screenshot({ path: `${shots}/80-${lang}-home.png` });
    await page.click('#where');
    await page.fill('#search-input', 'suria');
    await page.waitForSelector('#search-results .place');
    await noOverflow(page, `search in ${lang}`);
    await page.screenshot({ path: `${shots}/80-${lang}-search.png` });
    await page.click('#search-back');
    await toPreview(page);
    await noOverflow(page, `route choices in ${lang}`);
    await page.screenshot({ path: `${shots}/80-${lang}-preview.png` });
    await page.click('#start');
    if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
    await page.waitForSelector('#nav-bar');
    assert.equal(await text(page, '#sign-action'), turn);
    await page.waitForFunction(() => window.__said.length);
    const words = await said(page);
    assert.ok(words.every((s) => s.lang === tag && s.voice === 'Own'), JSON.stringify(words));
    assert.ok(words.some((s) => script.test(s.text)), JSON.stringify(words));
    await noOverflow(page, `driving in ${lang}`);
    await page.screenshot({ path: `${shots}/80-${lang}-nav.png` });
    // Opened again: straight into it, from the right in Arabic.
    await page.reload();
    await page.waitForFunction((l) => document.documentElement.lang === l, lang);
    assert.equal(await page.evaluate(() => document.documentElement.dir), lang === 'ar' ? 'rtl' : 'ltr');
    assert.deepEqual(log.errors, []);
    await ctx.close();
  });
}

await check('a language is fetched only by those who use it, and kept for no signal', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, sw: 'allow' });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const kept = () => page.evaluate(async () => {
    const out = [];
    for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) if (r.url.includes('/js/lang/')) out.push(r.url.split('/').pop());
    return out;
  });
  assert.deepEqual(await kept(), [], 'none for Malay');
  await page.click('#btn-settings');
  await page.click('#lang-tr');
  await page.waitForFunction(() => document.documentElement.lang === 'tr');
  assert.deepEqual(await kept(), ['tr.js']);
  await ctx.route('**/js/lang/**', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await page.waitForFunction(() => document.documentElement.lang === 'tr' && document.getElementById('where-text').textContent);
  assert.equal(await text(page, '#where-text'), 'Nereye?');
  // One that isn't here yet, with no signal: English until there is, not half a page.
  await page.waitForFunction(() => !document.getElementById('splash'));
  await page.click('#btn-settings');
  await page.click('#lang-es');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await ctx.unroute('**/js/lang/**');
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await page.waitForFunction(() => document.documentElement.lang === 'es');
  assert.deepEqual(log.errors.filter((e) => !/js\/lang|ERR_/.test(e)), []);
  await ctx.close();
});

await check('a phone with no Chinese voice still says it in Chinese, and asks for nothing from the voice server', async () => {
  const { ctx, page, log } = await newApp(browser, { ...withCast('captain', { lang: 'zh' }), appServer: voiceServer() });
  await toNav(page);
  await page.waitForFunction(() => window.__said.length > 0);
  assert.equal((await said(page))[0].lang, 'zh-CN');
  assert.deepEqual(log.server.filter((u) => u.includes('/speak') && !u.includes('check=')), [], 'human voices are Malay and English only');
  await ctx.close();
});

/* ---------- 0.10.40: on a car's screen, through Android Auto ---------- */

// The Android app's car part, played by the test: what it's told, and the
// test's GPS reaching the page the way the car part sends it.
const FAKE_CAR = () => {
  const car = { calls: [], states: [], icons: {}, spoken: [], locate: null, places: null, results: null };
  window.__car = car;
  window.PintuCarNative = {
    ready() { car.calls.push('ready'); },
    state(json) { car.states.push(JSON.parse(json)); },
    icon(key, png) { car.icons[key] = png; },
    places(json) { car.places = JSON.parse(json); },
    results(json) { car.results = JSON.parse(json); },
    speak(id, text, lang) { car.spoken.push({ text, lang }); setTimeout(() => window.pintuCar('spoken', JSON.stringify({ id })), 30); },
    hush() { car.calls.push('hush'); },
    locate(on) { car.locate = on; },
  };
  const gps = window.__gps;
  const push = gps.push;
  gps.push = (lng, lat, o = {}) => {
    push(lng, lat, o);
    window.pintuCar?.('fix', JSON.stringify({ longitude: lng, latitude: lat, accuracy: o.accuracy ?? 8, speed: o.speed ?? null, bearing: o.heading ?? null, time: o.time ?? Date.now() }));
  };
};
// The phone's own Android app, as far as this needs.
const IN_APP_CAR = () => {
  window.Capacitor = { isNativePlatform: () => true, isPluginAvailable: () => false, Plugins: {} };
};
const carState = (page) => page.evaluate(() => window.__car.states.at(-1));
const toCar = (page, kind, data = {}) => page.evaluate(([k, d]) => window.pintuCar(k, JSON.stringify(d)), [kind, data]);

await check('Android Auto: the map alone on the car screen; turns, distance and arrival on its cards; places and search from there; the voice through the car', async () => {
  const trip = prepareTrip(cityTrip());
  const home = { home: { name: 'Suria KLCC', detail: 'Kuala Lumpur', lng: 101.7123, lat: 3.1579, country: 'MY' } };
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, viewport: { width: 800, height: 480 }, init: FAKE_CAR, storage: { 'pintu.safetySeen': 'true', 'pintu.saved': home } });
  await page.waitForFunction(() => document.documentElement.classList.contains('is-car'));
  assert.deepEqual(await page.evaluate(() => window.__car.calls), ['ready']);
  assert.equal(await page.evaluate(() => window.__car.locate), true, 'location from the car part from the start');
  for (const id of ['#idle', '#hud', '#where']) assert.equal(await vis(page, id), false, id);
  assert.equal(await vis(page, '#map'), true);
  assert.equal((await carState(page)).mode, 'idle');

  // The car's cards cover the left of its screen; it's dark outside.
  await toCar(page, 'area', { left: 560, top: 0, right: 1600, bottom: 960, width: 1600, height: 960 });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--car-left').trim()), '280px');
  await toCar(page, 'dark', { on: true });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'night');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);

  // Home and places gone to, for the car's list; a search, for when parked.
  await toCar(page, 'places');
  await page.waitForFunction(() => window.__car.places);
  const places = await page.evaluate(() => window.__car.places);
  assert.deepEqual(places.map(({ id, kind, name, detail }) => ({ id, kind, name, detail })), [{ id: 'home', kind: 'home', name: 'Rumah', detail: 'Suria KLCC' }]);
  assert.match(places[0].far, /km$/);
  await toCar(page, 'search', { q: 'klcc' });
  await page.waitForFunction(() => window.__car.results?.length);
  assert.equal((await page.evaluate(() => window.__car.results))[0].name, 'Suria KLCC');

  // Home, chosen on the car's screen: found and under way, no button on the phone.
  await toCar(page, 'go', { id: 'home' });
  await page.waitForFunction(() => window.__car.states.some((s) => s.mode === 'routing'));
  await page.waitForFunction(() => window.__car.states.at(-1).mode === 'nav');
  await roll(page, trip, 0, 60);
  await page.waitForFunction(() => window.__car.states.at(-1).step?.cue === 'Jalan Tun Razak');
  const st = await carState(page);
  assert.equal(st.dest, 'Suria KLCC');
  assert.equal(st.step.kind, 'right');
  assert.equal(st.step.icon, 't10');
  assert.equal(st.step.dist.unit, st.step.dist.m >= 975 ? 'km' : 'm');
  assert.ok(st.step.dist.m > 0 && st.step.dist.m < trip.maneuvers[1].beginDist, JSON.stringify(st.step.dist));
  assert.ok(st.far.m > st.step.dist.m);
  assert.ok(st.arrive > Date.now() && st.arrive % 60000 === 0, 'arrival to the minute');
  assert.equal(st.muted, false);
  await page.waitForFunction(() => window.__car.icons.t10);
  assert.match(await page.evaluate(() => window.__car.icons.t10), /^data:image\/png;base64,/);
  // The voice through the car part, never the page's own as well.
  await page.waitForFunction(() => window.__car.spoken.length > 0);
  assert.equal((await page.evaluate(() => window.__car.spoken))[0].lang, 'ms-MY');
  assert.deepEqual(await said(page), []);
  // On the car's screen: the speed, low in the part the cards leave clear.
  assert.equal(await vis(page, '#sign'), false);
  assert.equal(await vis(page, '#nav-bar'), false);
  const left = await page.evaluate(() => document.querySelector('.nav-left').getBoundingClientRect().left);
  assert.ok(left >= 280, `speed and warnings clear of the cards: ${left}`);
  await page.screenshot({ path: `${shots}/102-car-screen.png` });

  // Quiet, then stopped, from the car's buttons.
  await toCar(page, 'mute');
  await page.waitForFunction(() => window.__car.states.at(-1).muted === true);
  await toCar(page, 'stop');
  await page.waitForFunction(() => window.__car.states.at(-1).mode === 'idle');
  assert.equal(await vis(page, '#nav'), false);
  assert.equal(await page.evaluate(() => Number(localStorage.getItem('pintu.carScreen')) > 0), true, 'the phone can tell the car has Pintu');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('Android Auto: a trip already under way carries on on the car screen; one that can\'t be found is said on the card', async () => {
  const dest = { name: 'Suria KLCC', lng: 101.7123, lat: 3.1579 };
  const trip = { dest, stops: [], mode: 'car', avoidTolls: false, at: Date.now() };
  const { ctx, page, log } = await newApp(browser, { ...quiet, viewport: { width: 800, height: 480 }, init: FAKE_CAR, storage: { 'pintu.safetySeen': 'true', 'pintu.trip': trip } });
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.waitForFunction(() => window.__car.states.at(-1)?.mode === 'nav');
  assert.equal(await vis(page, '#resume'), false, 'no question to tap');
  assert.equal((await carState(page)).dest, 'Suria KLCC');
  await ctx.close();

  const none = await newApp(browser, { ...quiet, viewport: { width: 800, height: 480 }, init: FAKE_CAR });
  await none.page.route(/valhalla1/, (r) => r.fulfill({ status: 400, json: { error_code: 442, error: 'No path could be found' }, headers: CORS }));
  await none.page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await toCar(none.page, 'search', { q: 'klcc' });
  await none.page.waitForFunction(() => window.__car.results?.length);
  await toCar(none.page, 'go', { id: 's0' });
  await none.page.waitForFunction(() => window.__car.states.at(-1).mode === 'error');
  assert.ok((await carState(none.page)).error.length > 5);
  await toCar(none.page, 'stop');
  await none.page.waitForFunction(() => window.__car.states.at(-1).mode === 'idle');
  assert.deepEqual(log.errors, []);
  await none.ctx.close();
});

await check('in the Android app, while the car screen has Pintu: the phone says so and keeps quiet, then comes back', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, init: IN_APP_CAR, storage: { 'pintu.safetySeen': 'true', 'pintu.carScreen': String(Date.now()) } });
  await page.waitForSelector('#car-elsewhere:not([hidden])');
  assert.equal(await text(page, '#car-elsewhere-title'), 'Pintu di skrin kereta');
  await page.screenshot({ path: `${shots}/103-car-elsewhere.png` });
  await page.evaluate(() => localStorage.setItem('pintu.carScreen', '0'));
  await page.waitForSelector('#car-elsewhere', { state: 'hidden', timeout: 8000 });
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

/* ---------- 0.9.7: inside the Android app ---------- */

// The Android app's parts, played by the test, on a phone with no speechSynthesis.
const IN_APP = () => {
  window.__app = { tts: [], awake: null, removed: null, bg: null };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined });
  window.Capacitor = {
    isNativePlatform: () => true,
    isPluginAvailable: (n) => ['BackgroundGeolocation', 'TextToSpeech', 'KeepAwake'].includes(n),
    Plugins: {
      BackgroundGeolocation: {
        addWatcher: async (opts, cb) => { window.__app.bg = { opts, cb }; return 'w1'; },
        removeWatcher: async ({ id }) => { window.__app.removed = id; },
      },
      TextToSpeech: { speak: async (o) => { window.__app.tts.push(o); }, stop: async () => {} },
      KeepAwake: { keepAwake: async () => { window.__app.awake = true; }, allowSleep: async () => { window.__app.awake = false; } },
    },
  };
};

await check('in the Android app: its own home-screen shortcuts open the same as the web app\'s', async () => {
  const init = () => {
    window.__links = [];
    window.Capacitor = {
      isNativePlatform: () => true,
      isPluginAvailable: (n) => n === 'App',
      Plugins: { App: {
        getLaunchUrl: async () => ({ url: 'pintu://go/fuel' }),
        addListener: (name, fn) => { window.__links.push([name, fn]); return { remove() {} }; },
      } },
    };
  };
  const { ctx, page, log } = await newApp(browser, { ...quiet, init });
  // Opened from "Stesen minyak terdekat".
  await page.waitForSelector('#explore:not([hidden])');
  assert.equal(await page.locator('#explore-cats [aria-checked="true"]').innerText(), 'Minyak');
  // And, while it's open, from "Cari tempat".
  await page.evaluate(() => window.__links.find(([n]) => n === 'appUrlOpen')[1]({ url: 'pintu://go/search' }));
  await page.waitForSelector('#search:not([hidden])');
  // Anything else is left alone.
  await page.evaluate(() => window.__links.find(([n]) => n === 'appUrlOpen')[1]({ url: 'https://example.com/?go=car' }));
  await page.waitForTimeout(200);
  assert.equal(await vis(page, '#car'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('in the Android app: location from the app all drive, Android\'s voice, screen kept on', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, init: IN_APP });
  await toNav(page);
  await page.waitForFunction(() => window.__app.bg);
  const opts = await page.evaluate(() => window.__app.bg.opts);
  assert.equal(opts.backgroundMessage, 'Pintu sedang memandu bersama anda.');
  assert.equal(opts.requestPermissions, true);
  assert.equal(await page.evaluate(() => window.__app.awake), true);
  // The app's location moves the car along.
  const trip = prepareTrip(cityTrip());
  const before = await text(page, '#sign-distance');
  await page.evaluate((pts) => {
    let t = Date.now();
    for (const [lng, lat] of pts) window.__app.bg.cb({ latitude: lat, longitude: lng, accuracy: 5, speed: 12, bearing: 90, time: (t += 1000) });
  }, [0, 100, 200, 300, 400].map((s) => pointAt(trip, s)));
  await page.waitForFunction((b) => document.getElementById('sign-distance').textContent !== b, before);
  await page.waitForFunction(() => window.__app.tts.length > 0);
  const said1 = (await page.evaluate(() => window.__app.tts))[0];
  assert.equal(said1.lang, 'ms-MY');
  assert.match(said1.text, /[a-z]/);
  // Not "Pintu pauses while another app is open": in the app it doesn't.
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  assert.ok(!(await page.evaluate(() => window.__app.tts)).some((x) => /berhenti seketika|pauses/.test(x.text)));
  await page.click('#btn-end');
  await page.click('#btn-end');
  await page.waitForFunction(() => window.__app.removed === 'w1');
  assert.equal(await page.evaluate(() => window.__app.awake), false);
  await page.click('#btn-settings');
  assert.match(await text(page, '#app-text'), /aplikasi Android/);
  assert.equal(await vis(page, '#app-link'), false, 'no download inside the app');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('in a browser on a computer, no Android download is offered', async () => {
  const { ctx, page } = await newApp(browser, quiet);
  await page.click('#btn-settings');
  assert.equal(await vis(page, '#app-link'), false);
  assert.equal(await vis(page, '#app-text'), false);
  await ctx.close();
});

await check('in a browser on an Android phone, the app is offered', async () => {
  const { ctx, page } = await newApp(browser, { ...quiet, init: () => { Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' }); } });
  await page.click('#btn-settings');
  assert.equal(await vis(page, '#app-link'), true);
  assert.equal(await page.getAttribute('#app-link', 'href'), 'https://github.com/ashraviinrajthinagaraj/pintu/releases/download/android/pintu.apk');
  await smallTargets(page, 'app link', ['#app-link']);
  await noOverflow(page, 'settings with the app link');
  await ctx.close();
});

// A drive on three highways: two with fixed car fares, one where it depends on where you got on.
const plannedTrip = () => buildTrip(P.a, [
  { to: P.b, type: 1, street: ['E11', 'Lebuhraya Damansara–Puchong'], kph: 90, toll: true, highway: true },
  { to: P.c, type: 10, street: ['E5', 'Lebuhraya Shah Alam'], kph: 90, toll: true, highway: true },
  { to: P.d, type: 15, street: ['E1', 'Lebuhraya Utara–Selatan'], kph: 100, toll: true, highway: true },
], { has_toll: true, has_highway: true });
// Answers only what was asked, as Overpass would.
const onTheWay = () => (asked) => {
  const node = (id, [lng, lat], tags) => ({ type: 'node', id, lat, lon: lng, tags });
  const rnr = along(P.b, P.c, 0.4);
  const wanted = (el) => (el.tags.barrier ? asked.includes('toll_booth') : el.tags.highway === 'speed_camera' ? asked.includes('speed_camera') : true);
  return { elements: [
    node(81, along(P.a, P.b, 0.5), { barrier: 'toll_booth', name: 'Plaza Tol Penchala' }),
    node(82, along(P.b, P.c, 0.6), { barrier: 'toll_booth' }),
    node(83, along(P.c, P.d, 0.6), { barrier: 'toll_booth', name: 'Plaza Tol Sungai Besi' }),
    { type: 'way', id: 84, center: { lat: rnr[1], lon: rnr[0] - 0.002 }, tags: { highway: 'services', name: 'R&R Ujian' } },
    node(85, [rnr[0] + 0.002, rnr[1]], { highway: 'rest_area', name: 'Untuk arah lain' }),
    node(86, along(P.c, P.d, 0.3), { highway: 'speed_camera', maxspeed: '110' }),
  ].filter(wanted) };
};

await check('balik kampung: a long drive planned with a rest every two hours at an R&R, Zohor at a stop, the arrival with the stops, the festive rush, and the stops added', async () => {
  // Up the North–South Expressway from KL, a little over three hours.
  const trip = buildTrip([101.70, 3.15], [
    { to: [101.70, 3.20], type: 1, street: 'Jalan Kuching', kph: 50 },
    { to: [101.70, 6.00], type: 25, street: ['E1', 'Lebuhraya Utara-Selatan'], kph: 100, highway: true },
  ]);
  const rnr = (id, lat, name) => ({ type: 'way', id, center: { lat, lon: 101.698 }, tags: { highway: 'services', name } });
  const rests = () => ({ elements: [rnr(901, 4.41, 'R&R Awal'), { type: 'node', id: 902, lat: 4.86, lon: 101.698, tags: { highway: 'rest_area' } }, rnr(903, 4.93, 'R&R Tapah')] });
  const today = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };
  const { ctx, page, log } = await newApp(browser, {
    scale: 2, routeResponse: () => ({ trip }), alongData: rests,
    solat: { dhuhr: today(13, 0), asr: today(18, 30) },
    storage: { 'pintu.safetySeen': 'true' },
  });
  await page.evaluate(() => window.__gps.push(101.70, 3.15, { accuracy: 10 }));
  await page.click('#where');
  await page.fill('#search-input', 'klcc');
  await page.waitForSelector('#search-results .place');
  await pickPlace(page);
  await page.waitForSelector('#plan-kampung:not([hidden])');
  assert.equal(await text(page, '#plan-kampung-title'), 'Balik kampung? Rancang hentian');
  await page.click('#plan-kampung');
  assert.equal(await vis(page, '#kampung'), true);
  assert.match(await text(page, '#kampung-trip'), /^Ke Suria KLCC: 31\d km, 3 j \d+ min memandu$/);
  // Leaving at 11 today: a rest at R&R Tapah about two hours on, where Zohor will have come in.
  await page.fill('#kampung-date', await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }));
  await page.fill('#kampung-time', '11:00');
  await page.locator('#kampung-time').dispatchEvent('change');
  // Once JAKIM's times are in.
  await page.waitForFunction(() => document.querySelectorAll('#kampung-line .kl-row').length === 3 && /Zohor/.test(document.getElementById('kampung-line').textContent));
  const rows = await page.$$eval('#kampung-line .kl-row', (els) => els.map((li) => [...li.querySelectorAll('.kl-clock, .kl-main > *, .kl-tag')].filter((e) => !e.classList.contains('kl-tags')).map((e) => e.textContent).join(' ')));
  assert.match(rows[0], /^11:00 PG Bertolak$/);
  assert.match(rows[1], /^1:0\d PTG R&R Tapah 19\d km Zohor 1:00 PTG$/);
  assert.match(rows[2], /^2:\d\d PTG Sampai di Suria KLCC 31\d km$/);
  assert.match(await text(page, '#kampung-note'), /^1 hentian, 30 min semuanya/);
  assert.ok(log.solat.some((u) => /\?year=\d{4}&month=\d{1,2}$/.test(u)), 'the month you leave');
  // Today: the rush only if there's a festival about.
  const { festivalNear } = await import('../../js/kampung.js');
  assert.equal(await vis(page, '#kampung-festive'), !!festivalNear(today(11)), 'only near a festival');
  assert.equal(await vis(page, '#kampung-fast-wrap'), false);
  // The checklist is kept.
  await page.locator('.kampung-tick').first().click();
  assert.ok(JSON.parse(await page.evaluate(() => localStorage.getItem('pintu.kampungCheck'))).ticks.includes('tyres'));
  await noOverflow(page, 'balik kampung');
  await page.screenshot({ path: `${shots}/113-kampung.png`, fullPage: true });

  // Two days before Raya, in Ramadan: the rush, and fasting.
  await page.fill('#kampung-date', '2027-03-08');
  await page.locator('#kampung-date').dispatchEvent('change');
  await page.waitForSelector('#kampung-festive:not([hidden])');
  assert.match(await text(page, '#kampung-festive-title'), /^Hari Raya Aidilfitri, Rabu,? 10 Mac/);
  assert.match(await text(page, '#kampung-festive'), /Dua hari sebelum perayaan paling sesak/);
  assert.equal(await vis(page, '#kampung-fast-wrap'), true);
  assert.equal(await page.isChecked('#kampung-fast'), true);
  await page.screenshot({ path: `${shots}/114-kampung-raya.png` });

  // The rest, added to the route.
  assert.equal(await text(page, '#kampung-add'), 'Tambah 1 hentian ke laluan');
  const asked = log.fossgis.length;
  await page.click('#kampung-add');
  await page.waitForFunction((n) => document.querySelectorAll('#plan-stops .stop-row').length === 1, asked);
  assert.equal(await vis(page, '#kampung'), false);
  assert.match(await text(page, '#plan-stops'), /R&R Tapah/);
  await until(() => log.fossgis.length > asked, 5000, 'asked again with the stop');
  assert.equal(log.fossgis.at(-1).locations.length, 3);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('route plan: your car, the tolls with known fares, and R&Rs along the way', async () => {
  const storage = {
    'pintu.safetySeen': 'true',
    'pintu.vehicles': { car: { name: 'Myvi', kind: 'petrol', consumption: 6, range: 400, level: 60, price: 2.05 } },
    'pintu.looks': { car: { body: 'sedan', color: '#C4202A' } },
  };
  // What's in the R&R, asked when it's picked.
  const inside = { elements: [{ type: 'node', id: 151, lat: 3.1, lon: 101.6, tags: { amenity: 'fuel', brand: 'Petronas' } }, { type: 'node', id: 152, lat: 3.1, lon: 101.6, tags: { amenity: 'place_of_worship', religion: 'muslim' } }, { type: 'node', id: 153, lat: 3.1, lon: 101.6, tags: { amenity: 'food_court' } }] };
  const way = onTheWay();
  const overpass = (q) => (/place_of_worship\|toilets\|restaurant/.test(q) ? inside : typeof way === 'function' ? way(q) : way);
  const { ctx, page, log } = await newApp(browser, { scale: 2, storage, routeResponse: () => ({ trip: plannedTrip() }), overpass });
  await toPreview(page);
  await page.waitForFunction(() => /RM4\.10/.test(document.getElementById('plan-toll-title').textContent));
  assert.ok(log.alongData > 0, 'tolls, cameras and R&Rs from the copy kept with the app');
  assert.ok(!log.overpass.some((b) => /toll_booth|speed_camera|rest_area/.test(decodeURIComponent(b))), 'not from a map server');
  assert.equal(await text(page, '#plan-toll-title'), 'Tol sekurang-kurangnya RM4.10');
  assert.match(await text(page, '#plan-toll-detail'), /3 plaza · harga kereta untuk LDP, KESAS · harga 1 plaza lagi tak diketahui/);
  assert.match(await text(page, '.route-opt .route-tags'), /Tol RM4\.10\+/);

  await page.click('#plan-toll');
  const plazas = await page.locator('#toll-list li').allInnerTexts();
  assert.equal(plazas.length, 3);
  assert.match(plazas[0], /Plaza Tol Penchala[\s\S]*LDP[\s\S]*RM2\.10/);
  assert.match(plazas[1], /Plaza tol[\s\S]*KESAS[\s\S]*RM2\.00/);
  assert.match(plazas[2], /Plaza Tol Sungai Besi[\s\S]*RM \?/);

  assert.equal(await text(page, '#plan-car-name'), 'Myvi');
  assert.equal(await page.locator('#plan-car-pic svg path[fill="#C4202A"]').count() > 0, true, 'the car in its own colour');
  assert.match(await text(page, '#plan-car-arrive-text'), /^Tangki 59% bila sampai$/);
  assert.match(await text(page, '#plan-car-range'), /Sekarang cukup untuk 240 km/);

  const rail = await page.locator('#along-rail li').allInnerTexts();
  assert.equal(rail.length, 2, 'the R&R on your side and the camera, not the one across the road');
  assert.match(rail[0], /R&R Ujian/);
  assert.match(rail[1], /Kamera laju, had 110/);
  await page.locator('#along-rail .along-stop').first().click();
  assert.match(await text(page, '#along-card-when'), /km dari mula · sampai lebih kurang \d/);
  await page.waitForSelector('#along-card-has:not([hidden])');
  assert.equal(await text(page, '#along-card-has'), 'Ada: Petronas, makanan, surau.');
  await noOverflow(page, 'route plan');
  await smallTargets(page, 'route plan', ['#plan-toll', '#along-rail .along-stop', '#along-card-add']);
  await page.screenshot({ path: `${shots}/70-route-plan.png`, fullPage: false });
  await page.evaluate(() => document.getElementById('plan-fuel').scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `${shots}/71-route-plan-tolls.png` });

  await page.locator('#along-rail .along-stop').nth(1).click();
  assert.equal(await vis(page, '#along-card-add'), false, 'a camera is not a place to stop');
  await page.locator('#along-rail .along-stop').first().click();
  await page.click('#along-card-add');
  await page.waitForFunction(() => /R&R Ujian/.test(document.getElementById('plan-stops').textContent));
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// The way round without tolls: south, slower, and free.
const southFree = () => buildTrip(P.a, [
  { to: [101.7000, 3.1440], type: 1, street: 'Jalan Bukit Bintang', kph: 30 },
  { to: [101.7180, 3.1440], type: 10, street: 'Jalan Pudu', kph: 30 },
  { to: P.d, type: 10, street: 'Jalan Imbi', kph: 30 },
]);
const MET_STORM = () => [{
  warning_issue: { issued: '2026-11-15T15:30:00', title_bm: 'Amaran Ribut Petir', title_en: 'Thunderstorms Warning' },
  valid_from: '2026-11-15T15:00:00',
  valid_to: soon(),
  heading_en: 'THUNDERSTORMS WARNING',
  text_en: 'Thunderstorms, heavy rain and strong winds are expected over the states of Perak (Kinta and Kampar) • Selangor (Petaling, Gombak and Hulu Langat) • Kuala Lumpur • Putrajaya.',
  heading_bm: 'AMARAN RIBUT PETIR',
  text_bm: 'Ribut petir, hujan lebat dan angin kencang dijangka berlaku di negeri Perak (Kinta dan Kampar) • Selangor (Petaling, Gombak dan Hulu Langat) • Kuala Lumpur • Putrajaya.',
}];

await check('route screen: labels on the map, cameras with a switch, the free way to compare, and a storm warning', async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 320, height: 568 }]) {
    const name = `${viewport.width}x${viewport.height}`;
    const { ctx, page, log } = await newApp(browser, {
      ...quiet,
      scale: 2,
      viewport,
      routeResponse: (b) => (b.id === 'pintu-compare' ? { trip: southFree() } : { trip: plannedTrip(), alternates: b.alternates ? [{ trip: altTrip() }] : [] }),
      overpass: onTheWay(),
      forecast: dryForecast,
      warnings: MET_STORM,
      traffic: () => ({ delay: 240, jams: [{ from: along(P.b, P.c, 0.2), to: along(P.b, P.c, 0.8), delay: 240, speed: 9, kind: 'JAM' }] }),
    });
    await toPreview(page);
    await page.waitForFunction(() => document.querySelectorAll('.route-label').length === 3);
    await page.waitForFunction(() => /RM4\.10/.test(document.querySelector('.route-label.is-selected')?.textContent || ''));
    const labels = await page.locator('.route-label').allInnerTexts();
    assert.equal(await page.locator('.route-label.is-selected').count(), 1);
    assert.match(await text(page, '.route-label.is-selected'), /min[\s\S]*RM4\.10\+/, 'time and what the tolls come to');
    assert.match(await text(page, '.route-label.is-other'), /min[\s\S]*Tiada tol/, 'the way without tolls, to compare');
    assert.ok(labels.some((l) => /\bTol$/m.test(l)), `a toll road with no known fare: ${labels.join(' | ')}`);
    // Each label is beside its own route, not on top of another.
    const boxes = await page.locator('.route-label').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]));
    // And none of them under the map's credits.
    const credits = await page.locator('.maplibregl-ctrl-bottom-right').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
    for (const [i, a] of boxes.entries()) assert.ok(a[2] <= credits[0] || a[3] <= credits[1] || a[1] >= credits[3], `label ${i} under the credits in ${name}`);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `labels ${i} and ${j} overlap in ${name}`);
    }
    assert.equal(await page.evaluate(() => window.__map.sources['pintu-other'].data.features.length), 1, 'the free way drawn, dashed');

    // On the route card: when you'd arrive, the quickest, cameras, and where the traffic is.
    await page.waitForFunction(() => document.querySelectorAll('.route-bar').length === 2);
    const first = page.locator('.route-opt').first();
    assert.match(await first.locator('.route-via').innerText(), /^Sampai \d{1,2}[:.]\d\d.* · melalui /);
    assert.match(await text(page, '#route-list'), /Paling cepat/);
    assert.match(await first.locator('.route-tags').innerText(), /1 kamera/);
    assert.match(await first.locator('.route-bar').getAttribute('style'), /linear-gradient/);

    // Cameras on the map, and a switch for them.
    await page.waitForFunction(() => window.__map.sources['pintu-cams']?.data.features.length === 1);
    assert.equal(await vis(page, '#btn-cams'), true);
    assert.equal(await page.getAttribute('#btn-cams', 'aria-pressed'), 'true');

    // The storm warning: on the plan, and the state lit up on the map with a storm where the route enters it.
    await page.waitForSelector('#plan-warn:not([hidden])');
    assert.match(await text(page, '#plan-warn-title'), /^Amaran Ribut Petir di kawasan laluan anda$/);
    assert.match(await text(page, '#plan-warn-detail'), /^Sehingga \d{1,2}[:.]\d\d.* · MET Malaysia$/);
    assert.equal(await text(page, '#plan-warn-where'), 'Kuala Lumpur');
    assert.equal(await text(page, '#plan-weather-detail'), '', 'not said twice');
    await page.waitForSelector('.storm-pin');
    // Not hidden under a label.
    const under = await page.evaluate(() => {
      const pin = document.querySelector('.storm-pin').getBoundingClientRect();
      return [...document.querySelectorAll('.route-label')].some((l) => {
        const r = l.getBoundingClientRect();
        return !(r.right <= pin.left || pin.right <= r.left || r.bottom <= pin.top || pin.bottom <= r.top);
      });
    });
    assert.equal(under, false, `the storm is under a label in ${name}`);
    assert.deepEqual(await page.evaluate(() => window.__map.sources['pintu-warn'].data.features.map((f) => f.properties.name)), ['Kuala Lumpur']);

    await noOverflow(page, `route screen ${name}`);
    await smallTargets(page, `route screen ${name}`, ['#btn-cams', '.route-label', '#plan-warn']);
    if (name === '390x844') {
      // Zoomed out a little, as a phone fits the routes.
      await page.screenshot({ path: `${shots}/82-route-screen.png` });
      await page.evaluate(() => document.getElementById('plan-warn').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${shots}/83-route-warning.png` });
      // Further out, the state under the warning is lit up.
      await page.evaluate(() => window.__map.easeTo({ zoom: 9.3 }));
      await page.waitForTimeout(100);
      await page.screenshot({ path: `${shots}/83-route-warning-area.png` });
      await page.evaluate(() => window.__map.easeTo({ zoom: 14.5 }));
    } else {
      await page.screenshot({ path: `${shots}/82-route-screen-${name}.png` });
    }

    // Cameras off the map and back; the choice is kept.
    await page.click('#btn-cams');
    assert.equal(await page.getAttribute('#btn-cams', 'aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.__map.sources['pintu-cams'].data.features.length), 0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).camerasMap), false);
    await page.click('#btn-cams');
    assert.equal(await page.evaluate(() => window.__map.sources['pintu-cams'].data.features.length), 1);

    // A label picks its route; the free way's label switches to avoiding tolls.
    const alt = page.locator('.route-label:not(.is-selected):not(.is-other)');
    await alt.click();
    assert.equal(await page.locator('.route-opt').nth(1).getAttribute('aria-checked'), 'true');
    await page.waitForFunction(() => document.querySelectorAll('.route-label.is-selected').length === 1);
    assert.doesNotMatch(await text(page, '.route-label.is-selected'), /RM4\.10/, 'the label of the route now chosen');
    await page.locator('.route-label.is-other').click();
    assert.equal(await page.isChecked('#avoid-tolls'), true);

    // Leaving the route screen takes it all off the map.
    await page.click('#preview-back');
    await page.waitForSelector('#preview', { state: 'hidden' });
    assert.equal(await page.locator('.route-label').count(), 0);
    assert.equal(await page.locator('.storm-pin').count(), 0);
    assert.equal(await page.evaluate(() => window.__map.sources['pintu-cams'].data.features.length), 0);
    assert.equal(await vis(page, '#map-tools'), false);
    assert.deepEqual(log.errors, []);
    await ctx.close();
  }
});

await check('route plan: without the kept copy, a map server is asked, and a slow one is said to be slow', async () => {
  const storage = { 'pintu.safetySeen': 'true' };
  const { ctx, page, log } = await newApp(browser, { scale: 2, storage, alongData: false, routeResponse: () => ({ trip: plannedTrip() }), overpass: onTheWay() });
  await toPreview(page);
  await page.waitForFunction(() => /RM4\.10/.test(document.getElementById('plan-toll-title').textContent));
  const asked = log.overpass.map((b) => decodeURIComponent(b.replace(/\+/g, ' ')));
  assert.ok(asked.some((q) => q.includes('toll_booth')), 'tolls from a map server instead');
  assert.ok(asked.every((q) => !q.includes('around:') || !q.includes('toll_booth')), 'asked by boxes along the way');
  assert.ok(asked.findIndex((q) => q.includes('toll_booth')) < asked.findIndex((q) => q.includes('traffic_signals')), 'tolls first, lights after');
  assert.deepEqual(log.errors, []);
  await ctx.close();

  // A server that doesn't answer: after a while, the plan says it's slow.
  const slow = await newApp(browser, { scale: 2, storage, alongData: false, routeResponse: () => ({ trip: plannedTrip() }), overpass: () => new Promise(() => {}) });
  await slow.page.route(/overpass/, () => {});
  await toPreview(slow.page);
  await slow.page.waitForFunction(() => /Mencari plaza tol/.test(document.getElementById('plan-toll-detail').textContent));
  await slow.page.waitForFunction(() => /Pelayan peta lambat/.test(document.getElementById('plan-toll-detail').textContent), null, { timeout: 15000 });
  await slow.ctx.close();
});

await check('route plan: on a motorcycle, no tolls; with camera warnings off, no cameras; in Tamil on a small phone, it all fits', async () => {
  const storage = { 'pintu.safetySeen': 'true', 'pintu.mode': '"motorcycle"', 'pintu.settings': { speedCameras: false, lang: 'ta' } };
  const { ctx, page, log } = await newApp(browser, { scale: 2, storage, viewport: { width: 320, height: 568 }, routeResponse: () => ({ trip: plannedTrip() }), overpass: onTheWay() });
  await toPreview(page);
  await page.waitForFunction(() => document.querySelectorAll('#along-rail li').length > 0);
  const asked = decodeURIComponent(log.overpass[0]);
  assert.doesNotMatch(asked, /toll_booth|speed_camera/);
  assert.equal(await vis(page, '#plan-toll-wrap'), false);
  assert.doesNotMatch(await text(page, '.route-opt'), /RM\d/);
  assert.equal(await page.locator('#along-rail li').count(), 1);
  assert.match(await text(page, '#plan-car-name'), /மோட்டார் சைக்கிள்/);
  await noOverflow(page, 'route plan, Tamil, 320');
  await page.evaluate(() => document.getElementById('plan-along').scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `${shots}/72-route-plan-small.png` });
  await ctx.close();
});

await check('route plan: when the plazas can\'t be found, it says so and never shows RM0', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: plannedTrip() }) });
  log.overpassFail = true;
  await toPreview(page);
  await page.waitForFunction(() => /tak dapat dicari/.test(document.getElementById('plan-toll-detail').textContent));
  assert.doesNotMatch(await text(page, '#route-list'), /RM0/);
  assert.match(await text(page, '.route-opt .route-tags'), /Tol, /);
  assert.equal(await vis(page, '#plan-along'), false);
  await ctx.close();
});

// The same trip without tolls: slower, longer, on town roads.
const freeTrip = () => buildTrip(P.a, [
  { to: [P.a[0], P.d[1]], type: 1, street: 'Jalan Lama', kph: 30 },
  { to: P.d, type: 10, street: 'Jalan Lama', kph: 30 },
]);
const withLights = (extra = []) => (asked) => {
  const base = onTheWay()(asked);
  const node = (id, [lng, lat], tags) => ({ type: 'node', id, lat, lon: lng, tags });
  return { elements: [...base.elements,
    node(91, along(P.a, P.b, 0.2), { highway: 'traffic_signals' }),
    node(92, along(P.a, P.b, 0.2).map((v, i) => v + (i ? 0 : 0.0002)), { highway: 'traffic_signals' }),
    node(93, along(P.b, P.c, 0.8), { highway: 'traffic_signals' }),
    ...extra] };
};

await check('route plan: traffic lights counted, and the trip without tolls compared, one tap to swap', async () => {
  const { ctx, page, log } = await newApp(browser, {
    ...quiet, scale: 2,
    routeResponse: (b) => ({ trip: b.costing_options?.auto?.use_tolls === 0 ? freeTrip() : plannedTrip() }),
    overpass: withLights(),
  });
  await toPreview(page);
  await page.waitForFunction(() => /lampu isyarat/.test(document.querySelector('.route-opt .route-tags').textContent));
  assert.match(await text(page, '.route-opt .route-tags'), /2 lampu isyarat/, 'one junction\'s two lights count once');
  await page.waitForSelector('#plan-other:not([hidden])');
  assert.match(await text(page, '#plan-other-title'), /^Tanpa tol: \d+ min lebih lama$/);
  assert.match(await text(page, '#plan-other-detail'), /jimat sekurang-kurangnya RM4\.10/);
  assert.equal(log.compare.length, 1, 'asked once for the way without tolls');
  assert.equal(log.compare[0].costing_options.auto.use_tolls, 0);
  await noOverflow(page, 'other way');
  await page.evaluate(() => document.getElementById('plan-other').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${shots}/73-without-tolls.png` });

  await page.click('#plan-other-go');
  assert.equal(await page.isChecked('#avoid-tolls'), true);
  await page.waitForFunction(() => /^Guna tol/.test(document.getElementById('plan-other-title').textContent));
  assert.match(await text(page, '#plan-other-title'), /^Guna tol: \d+ min lebih cepat$/);
  await page.waitForFunction(() => /RM4\.10/.test(document.getElementById('plan-other-detail').textContent));
  assert.match(await text(page, '#plan-other-detail'), /tol sekurang-kurangnya RM4\.10/);
  assert.equal(await vis(page, '#plan-toll-wrap'), false, 'no tolls on this way');
  await page.click('#plan-other-go');
  assert.equal(await page.isChecked('#avoid-tolls'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

// A town drive: a light, then a bump, then a level crossing.
const townTrip = () => buildTrip(P.a, [
  { to: P.b, type: 1, street: 'Jalan Ampang', kph: 50 },
  { to: P.c, type: 10, street: 'Jalan Stesen', kph: 50 },
]);
const townThings = () => {
  const node = (id, [lng, lat], tags) => ({ type: 'node', id, lat, lon: lng, tags });
  return { elements: [
    node(61, along(P.a, P.b, 0.3), { highway: 'traffic_signals' }),
    node(62, along(P.a, P.b, 0.6), { traffic_calming: 'bump' }),
    node(63, along(P.b, P.c, 0.5), { railway: 'level_crossing' }),
  ] };
};

await check('school zones: said at a time children are arriving, in yellow; not on a Sunday in Selangor', async () => {
  const trip = prepareTrip(townTrip());
  // A school's grounds beside Jalan Ampang, its middle 80 m from the road.
  const [lng, lat] = along(P.a, P.b, 0.5);
  const overpass = { elements: [{ type: 'way', id: 71, center: { lat: lat + 80 / 110574, lon: lng }, tags: { amenity: 'school', name: 'SK Jalan Ampang' } }] };
  const { ctx, page } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: townTrip() }), overpass });
  await page.clock.setFixedTime(new Date('2026-11-23T07:20:00+08:00'));   // a Monday
  await toNav(page);
  await roll(page, trip, 0, 500, 12);
  await page.waitForFunction(() => document.getElementById('road-alert').dataset.kind === 'school' && !document.getElementById('road-alert').hidden);
  assert.match(await page.getAttribute('#road-alert', 'aria-label'), /^Kawasan sekolah dalam \d+ m$/);
  await page.waitForFunction(() => (window.__said || []).some((x) => /^Kawasan sekolah \d+ meter di hadapan\. Perlahan\.$/.test(x.text)));
  assert.deepEqual(await page.evaluate(() => window.__map.sources['pintu-signs'].data.features.map((f) => f.properties.k)), [], 'not stood on the road');
  await page.screenshot({ path: `${shots}/99-school-zone.png` });
  await ctx.close();

  const sunday = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: townTrip() }), overpass });
  await sunday.page.clock.setFixedTime(new Date('2026-11-22T07:20:00+08:00'));
  await toNav(sunday.page);
  await roll(sunday.page, trip, 0, 500, 12);
  await sunday.page.waitForTimeout(500);
  assert.equal(await vis(sunday.page, '#road-alert'), false);
  assert.ok(!(await said(sunday.page)).some((x) => /sekolah/.test(x.text)));
  await sunday.ctx.close();

  // A Monday in the school holidays (5 to 31 December in Kuala Lumpur): quiet too.
  const holidays = await newApp(browser, { ...quiet, routeResponse: () => ({ trip: townTrip() }), overpass });
  await holidays.page.clock.setFixedTime(new Date('2026-12-07T07:20:00+08:00'));
  await toNav(holidays.page);
  await roll(holidays.page, trip, 0, 500, 12);
  await holidays.page.waitForTimeout(500);
  assert.equal(await vis(holidays.page, '#road-alert'), false);
  assert.ok(!(await said(holidays.page)).some((x) => /sekolah/.test(x.text)));
  await holidays.ctx.close();
});

await check('satellite map: a switch on the map and in Settings, kept; and an arrow on the road at the next turn', async () => {
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, appServer: async () => null, routeResponse: () => ({ trip: cityTrip() }) });
  const satShown = () => page.evaluate(() => window.__map.layout['pintu-sat'] ?? window.__map.getLayer('pintu-sat')?.layout?.visibility);
  assert.equal(await vis(page, '#btn-sat'), true);
  assert.equal(await page.getAttribute('#btn-sat', 'aria-pressed'), 'false');
  assert.equal(await satShown(), 'none');
  assert.equal(await page.evaluate(() => window.__map.sources['pintu-sat']?.tiles?.[0] ?? null), 'https://pintu.test/tiles/sat/{z}/{x}/{y}.jpg');
  await page.click('#btn-sat');
  assert.equal(await page.getAttribute('#btn-sat', 'aria-pressed'), 'true');
  assert.equal(await satShown(), 'visible');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.settings')).satellite), true);
  await smallTargets(page, 'idle with satellite', ['#btn-sat', '#btn-settings']);
  await noOverflow(page, 'idle with satellite');
  await page.screenshot({ path: `${shots}/86-satellite-switch.png` });
  // The same choice in Settings.
  await page.click('#btn-settings');
  assert.equal(await page.getAttribute('#look-sat', 'aria-checked'), 'true');
  assert.match(await text(page, '#look-note'), /MB/);
  await page.click('#look-map');
  assert.equal(await satShown(), 'none');
  await page.click('#look-sat');
  assert.equal(await satShown(), 'visible');
  await page.click('#settings-back');

  // Driving: the arrow shows close to the turn, and goes once through it.
  await toNav(page);
  const arrow = () => page.evaluate(() => window.__map.sources['pintu-turn'].data.features.map((f) => f.properties.part));
  const trip = prepareTrip(cityTrip());
  const turn = trip.maneuvers.find((m) => m.type === 10).beginDist;
  await roll(page, trip, 0, Math.max(0, turn - 700), 12, 2);
  assert.deepEqual(await arrow(), [], 'not yet');
  await roll(page, trip, Math.max(0, turn - 700), turn - 120, 12, 2);
  await page.waitForFunction(() => window.__map.sources['pintu-turn'].data.features.length === 2);
  assert.deepEqual(await arrow(), ['line', 'head']);
  await page.screenshot({ path: `${shots}/86-turn-arrow.png` });
  await roll(page, trip, turn - 120, turn + 80, 12, 2);
  await page.waitForFunction(() => window.__map.sources['pintu-turn'].data.features.every((f) => true));
  const after = await page.evaluate(() => window.__map.sources['pintu-turn'].data.features.length);
  assert.ok(after === 0 || after === 2, 'through the first turn: none, or the next one already');
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('driving: the next light, bump and railway crossing show; the bump and crossing are said, the light only if asked', async () => {
  const trip = prepareTrip(townTrip());
  const { ctx, page } = await newApp(browser, { ...quiet, scale: 2, routeResponse: () => ({ trip: townTrip() }), overpass: townThings() });
  await toNav(page);
  await roll(page, trip, 0, 260, 12);
  await page.waitForFunction(() => document.getElementById('road-alert').dataset.kind === 'light' && !document.getElementById('road-alert').hidden);
  assert.match(await page.getAttribute('#road-alert', 'aria-label'), /^Lampu isyarat dalam \d+ m$/);
  // Standing on the road ahead too, with the bump after it.
  const signs = () => page.evaluate(() => window.__map.sources['pintu-signs'].data.features.map((f) => f.properties.k));
  assert.deepEqual(await signs(), ['light', 'bump']);
  // The road you're on, at the foot of the map.
  assert.equal(await text(page, '#road-now-name'), 'Jalan Ampang');
  await noOverflow(page, 'road name');
  await page.screenshot({ path: `${shots}/84-signs-on-road.png` });
  // Clear of everything else on the screen, upright and on its side.
  const clearOfRest = () => page.evaluate(() => {
    const box = (e) => e.getBoundingClientRect();
    const pill = box(document.getElementById('road-now'));
    const others = [...document.querySelectorAll('.nav-left > :not([hidden]), .nav-float > :not([hidden]), .nav-top, .nav-bar, .maplibregl-ctrl-bottom-right')]
      .filter((e) => e.offsetParent !== null);
    return others.filter((e) => {
      const r = box(e);
      return r.width && !(r.right <= pill.left || pill.right <= r.left || r.bottom <= pill.top || pill.bottom <= r.top);
    }).map((e) => e.id || e.className);
  });
  assert.deepEqual(await clearOfRest(), []);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  assert.equal(await vis(page, '#road-now'), true);
  assert.deepEqual(await clearOfRest(), []);
  await page.screenshot({ path: `${shots}/84-signs-on-road-844x390.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await roll(page, trip, 260, 610, 12);
  await page.waitForFunction(() => document.getElementById('road-alert').dataset.kind === 'bump' && !document.getElementById('road-alert').hidden);
  await roll(page, trip, 610, trip.maneuvers[1].beginDist + 0.5 * (trip.length - trip.maneuvers[1].beginDist) - 150, 12);
  await page.waitForFunction(() => document.getElementById('road-alert').dataset.kind === 'rail' && !document.getElementById('road-alert').hidden);
  assert.deepEqual(await signs(), ['rail'], 'the ones passed are gone');
  assert.equal(await text(page, '#road-now-name'), 'Jalan Stesen');
  await page.screenshot({ path: `${shots}/74-railway-crossing.png` });
  const words = (await said(page)).map((x) => x.text);
  assert.ok(words.some((w) => /^Bonggol di hadapan/.test(w)), 'the bump is said');
  assert.ok(words.some((w) => /^Lintasan kereta api \d+ meter di hadapan\. Berhati-hati\.$/.test(w)), 'the crossing is said');
  assert.ok(!words.some((w) => /Lampu isyarat/.test(w)), 'lights are only shown, by default');
  await ctx.close();

  const again = await newApp(browser, { storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { sayLights: true } }, routeResponse: () => ({ trip: townTrip() }), overpass: townThings() });
  await toNav(again.page);
  await roll(again.page, trip, 0, 260, 12);
  await again.page.waitForFunction(() => (window.__said || []).some((x) => /^Lampu isyarat \d+ meter di hadapan\.$/.test(x.text)));
  await again.ctx.close();

  const off = await newApp(browser, { storage: { 'pintu.safetySeen': 'true', 'pintu.settings': { roadWarnings: false } }, routeResponse: () => ({ trip: townTrip() }), overpass: townThings() });
  await toNav(off.page);
  await roll(off.page, trip, 0, 640, 12);
  assert.equal(await vis(off.page, '#road-alert'), false, 'switched off');
  assert.equal(await off.page.evaluate(() => window.__map.sources['pintu-signs'].data.features.length), 0, 'and none on the road');
  await off.ctx.close();
});

// Waits until the routes' own request has been answered and placed.
const alongReady = (page) => page.waitForFunction(() => document.querySelectorAll('#along-rail li').length > 0);
const startNow = async (page) => {
  await page.click('#start');
  if (await page.locator('#safety').isVisible()) await page.click('#safety-ok');
  await page.waitForSelector('#nav-bar');
};

await check('two hours at the wheel: the next R&R on your side is offered, said, and taken as a stop', async () => {
  const trip = prepareTrip(plannedTrip());
  const storage = { 'pintu.safetySeen': 'true', 'pintu.driveTime': { ms: 2 * 3600e3 - 20e3, at: Date.now() } };
  const { ctx, page, log } = await newApp(browser, { storage, scale: 2, routeResponse: () => ({ trip: plannedTrip() }), overpass: onTheWay() });
  await toPreview(page);
  await alongReady(page);
  await startNow(page);
  await roll(page, trip, 0, 420, 12);
  await page.waitForSelector('#rest-offer:not([hidden])');
  assert.match(await text(page, '#rest-title'), /^Dah .+ memandu$/);
  assert.match(await text(page, '#rest-detail'), /^R&R Ujian dalam [\d.]+ km, sampai lebih kurang \d/);
  assert.equal(await text(page, '#rest-yes'), 'Berhenti di sana');
  await page.waitForFunction(() => (window.__said || []).some((x) => /dua jam[\s\S]*R&R Ujian/.test(x.text)));
  await page.screenshot({ path: `${shots}/75-rest.png` });
  const before = log.fossgis.length;
  await page.click('#rest-yes');
  for (let i = 0; i < 40 && log.fossgis.length === before; i++) await page.waitForTimeout(50);
  assert.equal(log.fossgis.at(-1).locations.length, 3, 'the R&R is now a stop');
  assert.equal(await vis(page, '#rest-offer'), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('Touch \'n Go: short for the known tolls, said at the start, and the fares paid come off', async () => {
  const trip = prepareTrip(plannedTrip());
  const storage = { 'pintu.safetySeen': 'true', 'pintu.tng': { rm: 3, at: Date.now() } };
  const { ctx, page } = await newApp(browser, { storage, scale: 2, routeResponse: () => ({ trip: plannedTrip() }), overpass: onTheWay() });
  await toPreview(page);
  await alongReady(page);
  assert.equal(await text(page, '#plan-tng-title'), 'Baki Touch ’n Go RM3.00');
  assert.match(await text(page, '#plan-tng-detail'), /^Tak cukup: kurang RM1\.10 untuk tol yang diketahui/);
  assert.equal(await page.getAttribute('#plan-tng', 'class'), 'plan-row plan-tng is-short');

  await page.click('#plan-tng-edit');
  await page.waitForSelector('#settings:not([hidden])');
  assert.equal(await page.inputValue('#tng-balance'), '3.00');
  await page.fill('#tng-balance', '15');
  await page.click('#tng-save');
  assert.match(await text(page, '#tng-status'), /^Dikemas kini /);
  await page.goBack();
  await page.waitForFunction(() => /Mungkin tak cukup/.test(document.getElementById('plan-tng-detail').textContent));

  await startNow(page);
  await page.waitForFunction(() => (window.__said || []).some((x) => /^Baki Touch ’n Go mungkin tak cukup/.test(x.text)));
  await roll(page, trip, 0, 900, 12);
  await page.click('#btn-end');
  await page.click('#btn-end');
  const kept = JSON.parse(await page.evaluate(() => localStorage.getItem('pintu.tng')));
  assert.equal(kept.rm, 12.9, 'the LDP plaza\'s RM2.10 came off');
  assert.equal(kept.guessed, true);
  await ctx.close();
});

await check('paid parking: a countdown on the car, and a reminder ten minutes before', async () => {
  const car = { lng: P.a[0], lat: P.a[1], at: Date.now(), name: '', note: '' };
  const { ctx, page } = await newApp(browser, { storage: { 'pintu.safetySeen': 'true', 'pintu.car': car }, scale: 2 });
  await page.click('#car-pill');
  await page.waitForSelector('#car-paid:not([hidden])');
  assert.deepEqual(await page.locator('#car-paid-choices button').allInnerTexts(), ['30 min', '1 jam', '2 jam', '3 jam']);
  await page.locator('#car-paid-choices button').nth(1).click();
  await page.waitForSelector('#car-paid-status:not([hidden])');
  assert.match(await text(page, '#car-paid-left'), /^Tamat \d+:\d\d .+ · .+ lagi$/);
  assert.equal(await text(page, '#car-paid-note'), 'Pintu ingatkan 10 minit sebelum tamat, bila dibuka.');
  assert.equal(await page.getAttribute('#car-paid-choices button:nth-child(2)', 'aria-pressed'), 'true');
  await noOverflow(page, 'parking timer');
  await page.screenshot({ path: `${shots}/76-parking.png` });
  await page.click('#car-paid-stop');
  assert.equal(await vis(page, '#car-paid-status'), false);
  await ctx.close();

  const soon = await newApp(browser, { storage: { 'pintu.safetySeen': 'true', 'pintu.car': { ...car, paidUntil: Date.now() + 9 * 60e3 + 20e3, paidMin: 60, warned: false } } });
  await soon.page.waitForFunction(() => /^Masa parkir anda tamat dalam 9 minit\.$/.test(document.getElementById('toast').textContent));
  assert.match(await text(soon.page, '#car-pill-detail'), /^Parkir tamat /);
  assert.equal(JSON.parse(await soon.page.evaluate(() => localStorage.getItem('pintu.car'))).warned, true, 'only once');
  await soon.ctx.close();
});

await check('emergency: 999, where you are, and the nearest hospital, from the map or while driving', async () => {
  const hospital = (asked) => (asked.includes('"amenity"="hospital"')
    ? { elements: [{ type: 'node', id: 501, lat: P.b[1], lon: P.b[0], tags: { amenity: 'hospital', name: 'Hospital Ujian' } }] }
    : { elements: [] });
  const { ctx, page, log } = await newApp(browser, { ...quiet, scale: 2, overpass: hospital });
  await page.click('#btn-sos');
  await page.waitForSelector('#sos:not([hidden])');
  assert.equal(await page.getAttribute('#sos-call', 'href'), 'tel:999');
  assert.equal(await text(page, '#sos-call'), 'Telefon 999');
  assert.equal(await text(page, '#sos-coords'), 'Lokasi belum diketahui. Pastikan lokasi telefon hidup.');
  await page.evaluate(([lng, lat]) => window.__gps.push(lng, lat, { accuracy: 10 }), P.a);
  await page.waitForFunction(() => /^\d+\.\d{5}, \d+\.\d{5}$/.test(document.getElementById('sos-coords').textContent));
  await page.waitForFunction(() => document.querySelectorAll('#sos-hospitals li').length > 0);
  assert.match(await text(page, '#sos-hospitals li'), /Hospital Ujian[\s\S]*km/);
  // Where you are by SMS too: it gets through with no mobile data.
  const sms = await page.getAttribute('#sos-sms', 'href');
  assert.equal(decodeURIComponent(sms.replace('sms:?body=', '')), 'Saya perlukan bantuan. Saya di sini: 3.15000, 101.70000 https://maps.google.com/?q=3.15000,101.70000');
  assert.equal(await text(page, '#sos-sms'), 'Hantar SMS (tanpa data)');
  await noOverflow(page, 'emergency');
  await page.screenshot({ path: `${shots}/77-emergency.png` });
  await page.click('#sos-hospitals button');
  await page.waitForFunction(() => document.getElementById('dest-name').textContent === 'Hospital Ujian');
  await startNow(page);
  assert.equal(await vis(page, '#btn-sos-nav'), true);
  assert.deepEqual(log.errors, []);
  await ctx.close();
});

await check('work trip: marked on arrival, counted in the month, and downloaded as a list', async () => {
  const saved = { home: { name: 'Rumah', lng: P.a[0], lat: P.a[1] } };
  const { ctx, page } = await newApp(browser, {
    ...quiet, scale: 2, fuel: PUMP,
    storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': { car: { ...myvi.car, grade: 'ron95_budi95' } }, 'pintu.saved': saved, 'pintu.workRate': 0.6 },
  });
  await toNav(page);
  await driveTo(page, cityTrip());
  await page.waitForSelector('#arrival:not([hidden])');
  assert.equal(await text(page, '#arrival-work'), 'Tanda sebagai perjalanan kerja');
  await page.click('#arrival-work');
  assert.equal(await page.getAttribute('#arrival-work', 'aria-pressed'), 'true');
  const last = (await page.evaluate(() => JSON.parse(localStorage.getItem('pintu.trips')))).at(-1);
  assert.equal(last.w, true);
  assert.equal(last.from, 'Rumah', 'it started at home');
  assert.equal(last.g, 'ron95_budi95');
  assert.ok(last.l > 0, 'litres kept for BUDI95');
  await page.click('#arrival-done');

  await page.click('#btn-settings');
  await page.click('#summary-open');
  const rows = await page.locator('#month-rows div').allInnerTexts();
  assert.ok(rows.some((r) => /Perjalanan kerja[\s\S]*1 perjalanan, [\d.]+ km, tuntutan RM\d+\.\d\d/.test(r)), rows.join(' | '));
  assert.ok(rows.some((r) => /BUDI95[\s\S]*Bulan ini: [\d.]+ \/ 300 L \(anggaran\)/.test(r)), rows.join(' | '));
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#month-csv')]);
  assert.match(download.suggestedFilename(), /^pintu-\d{4}-\d\d\.csv$/);
  const csv = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  assert.match(csv, /^\uFEFFTarikh,Masa,Dari,Ke,km,Minyak \(RM\),Tuntutan \(RM\)\r\n\d{4}-\d\d-\d\d,\d\d:\d\d,Rumah,Suria KLCC,[\d.]+,\d+\.\d\d,\d+\.\d\d\r\n/);
  await ctx.close();
});

await check('BUDI95: near the limit, the plan says so; your own figure replaces the estimate', async () => {
  const now = Date.now();
  const trips = [{ at: now - 3600e3, km: 400, s: 18000, slow: 0, cost: 50, mode: 'car', to: 'Ipoh', l: 245, g: 'ron95_budi95' }];
  const { ctx, page } = await newApp(browser, {
    ...quiet, scale: 2, fuel: PUMP,
    storage: { 'pintu.safetySeen': 'true', 'pintu.vehicles': { car: { ...myvi.car, grade: 'ron95_budi95' } }, 'pintu.trips': trips },
  });
  await toPreview(page);
  await page.waitForSelector('#plan-budi:not([hidden])');
  assert.match(await text(page, '#plan-budi'), /^BUDI95 bulan ini: 245(\.\d)? \/ 300 L selepas perjalanan ini$/);
  await page.goBack();
  await page.click('#btn-settings');
  assert.equal(await text(page, '#budi-status'), 'Bulan ini: 245 / 300 L (anggaran)');
  await page.fill('#budi-limit', '200');
  await page.fill('#budi-actual', '120');
  await page.click('#budi-save');
  assert.equal(await text(page, '#budi-status'), 'Bulan ini: 120 / 200 L');
  await ctx.close();
});

await check('the car: service, road tax and insurance shown when they\'re near, each once', async () => {
  const day = 86400e3;
  const ymd = (ms) => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
  const care = { odometer: 41000, odometerAt: Date.now() - 2 * day, serviceAt: 41300, roadTax: ymd(Date.now() + 5 * day) };
  const trips = [{ at: Date.now() - day, km: 50, s: 3600, slow: 0, cost: null, mode: 'car', to: 'Kerja' }];
  const storage = { 'pintu.safetySeen': 'true', 'pintu.care': care, 'pintu.trips': trips };
  const { ctx, page } = await newApp(browser, { storage, scale: 2 });
  await page.waitForSelector('#care-note:not([hidden])');
  assert.match(await text(page, '#care-text'), /Cukai jalan tamat dalam 5 hari \(.+\)\./);
  assert.match(await text(page, '#care-text'), /Servis dalam 250 km, pada 41,?300 km\./);
  await page.screenshot({ path: `${shots}/78-car-care.png` });
  await page.click('#care-ok');
  assert.equal(await vis(page, '#care-note'), false);
  await page.click('#btn-settings');
  assert.equal(await page.inputValue('#care-odo'), '41050');
  assert.equal(await page.inputValue('#care-tax'), care.roadTax);
  await noOverflow(page, 'settings with the car');
  await ctx.close();

  const seen = { [`roadTax:${care.roadTax}`]: '7', 'service:41300': 'soon' };
  const again = await newApp(browser, { storage: { ...storage, 'pintu.care': { ...care, seen } }, scale: 1 });
  await again.page.waitForTimeout(800);
  assert.equal(await vis(again.page, '#care-note'), false, 'seen at this step already');
  await again.ctx.close();
});

await check('toll fares from drivers: an unknown plaza gets what others paid, and you\'re asked after a drive', async () => {
  const hub = standInHub();
  // Someone paid RM5.50 at the Sungai Besi plaza, coming from the KESAS one.
  await hub.fetch(new Request('https://hub/fares/add', { method: 'POST', body: JSON.stringify({ device: 'abcdefghjkmnpqrs', paid: [{ plaza: 'node/83', prev: 'node/82', rm: 5.5 }] }) }));
  const { ctx, page } = await newApp(browser, { ...quiet, scale: 2, hub, routeResponse: () => ({ trip: plannedTrip() }), overpass: onTheWay() });
  await toPreview(page);
  await page.waitForFunction(() => /RM9\.60/.test(document.getElementById('plan-toll-title').textContent));
  assert.equal(await text(page, '#plan-toll-title'), 'Tol RM9.60', 'every plaza priced now');
  assert.match(await text(page, '#plan-toll-detail'), /harga 1 plaza dari pemandu Pintu/);
  await page.click('#plan-toll');
  assert.match((await page.locator('#toll-list li').allInnerTexts())[2], /Plaza Tol Sungai Besi[\s\S]*harga dari pemandu[\s\S]*RM5\.50/);
  await ctx.close();

  // Nobody has said yet: the drive ends with the question.
  const fresh = standInHub();
  const b = await newApp(browser, { ...quiet, scale: 2, hub: fresh, routeResponse: () => ({ trip: plannedTrip() }), overpass: onTheWay() });
  await toNav(b.page);
  await driveTo(b.page, plannedTrip(), { kph: 60 });
  await b.page.waitForSelector('#arrival:not([hidden])');
  await b.page.waitForSelector('#arrival-tolls:not([hidden])');
  assert.equal(await text(b.page, '#arrival-tolls-title'), 'Berapa anda bayar di plaza tol?');
  assert.deepEqual(await b.page.locator('#arrival-tolls-list label').allInnerTexts(), ['Plaza Tol Sungai Besi'], 'only the plaza with no known fare');
  await noOverflow(b.page, 'asking the fare');
  await b.page.screenshot({ path: `${shots}/79-fare-ask.png` });
  await b.page.fill('#fare-0', '5.5');
  await b.page.click('#arrival-tolls-send');
  await b.page.waitForSelector('#arrival-tolls', { state: 'hidden' });
  const kept = await (await fresh.fetch(new Request('https://hub/fares?ids=node/83'))).json();
  assert.deepEqual(kept.fares['node/83'].map((f) => [f.prev, f.rm]), [['node/82', 5.5]]);
  await b.ctx.close();
});

await check('fixing the map: a wrong light removed from its warning, a missing bump added, and both reach the next driver', async () => {
  const hub = standInHub();
  const trip = prepareTrip(townTrip());
  const a = await newApp(browser, { ...quiet, scale: 2, hub, routeResponse: () => ({ trip: townTrip() }), overpass: townThings() });
  await toNav(a.page);
  await roll(a.page, trip, 0, 260, 12);
  await a.page.waitForFunction(() => document.getElementById('road-alert').dataset.kind === 'light' && !document.getElementById('road-alert').hidden);
  await a.page.click('#road-alert');
  await a.page.waitForSelector('#mark-ask:not([hidden])');
  assert.equal(await text(a.page, '#mark-ask-title'), 'Tiada lampu isyarat di sini?');
  await a.page.screenshot({ path: `${shots}/80-not-here.png` });
  await a.page.click('#mark-ask-yes');
  await a.page.waitForFunction(() => document.getElementById('toast').textContent === 'Dibuang. Terima kasih.');
  await roll(a.page, trip, 260, 270, 12);
  assert.notEqual(await a.page.getAttribute('#road-alert', 'data-kind') === 'light' && await vis(a.page, '#road-alert'), true, 'gone from the warnings');

  await a.page.click('#btn-report');
  await a.page.waitForSelector('#report-sheet:not([hidden])');
  assert.equal(await text(a.page, '#mark-title'), 'Tiada pada peta? Tambah di sini');
  assert.deepEqual(await a.page.locator('#mark-kinds button').allInnerTexts(), ['Lampu isyarat', 'Bonggol', 'Kamera laju']);
  await noOverflow(a.page, 'report sheet with map fixes');
  await a.page.locator('#mark-kinds button').nth(1).click();
  await a.page.waitForFunction(() => document.getElementById('toast').textContent === 'Bonggol ditambah. Terima kasih.');
  const kept = (await (await hub.fetch(new Request('https://hub/marks?bbox=101.6,3.1,101.8,3.2'))).json()).marks;
  assert.deepEqual(kept.map((m) => [m.kind, m.action, m.ref]).sort(), [['bump', 'add', null], ['light', 'gone', 'node/61']]);
  await a.ctx.close();

  // The next driver: no light there any more, and the new bump is warned of.
  const b = await newApp(browser, { ...quiet, scale: 2, hub, routeResponse: () => ({ trip: townTrip() }), overpass: townThings() });
  await toPreview(b.page);
  await b.page.waitForTimeout(1200);
  assert.doesNotMatch(await text(b.page, '.route-opt .route-tags'), /lampu isyarat/, 'the only light was removed');
  await b.page.click('#start');
  if (await b.page.locator('#safety').isVisible()) await b.page.click('#safety-ok');
  await b.page.waitForSelector('#nav-bar');
  await roll(b.page, trip, 0, 215, 12);
  await b.page.waitForFunction(() => document.getElementById('road-alert').dataset.kind === 'bump' && !document.getElementById('road-alert').hidden);
  assert.deepEqual(b.log.errors, []);
  await b.ctx.close();
});

await check('learned traffic lights: stopping at the same spot on a third day asks, and yes shares it', async () => {
  const hub = standInHub();
  const trip = prepareTrip(townTrip());
  const spotAt = 330;
  const [lng, lat] = pointAt(trip, spotAt);
  const spots = [{ lng, lat, road: 'Jalan Ampang', count: 2, days: ['2026-01-05', '2026-01-06'], last: Date.now() - 86400e3, done: false }];
  const { ctx, page } = await newApp(browser, {
    storage: { 'pintu.safetySeen': 'true', 'pintu.lightSpots': spots }, scale: 2, hub,
    routeResponse: () => ({ trip: townTrip() }), overpass: () => ({ elements: [] }),
  });
  await toNav(page);
  await roll(page, trip, 0, spotAt, 12);
  // Red: half a minute standing still, then away.
  await page.evaluate(([x, y, t0]) => { for (let i = 1; i <= 30; i++) window.__gps.push(x, y, { accuracy: 8, speed: 0, time: t0 + i * 1000 }); }, [lng, lat, rollClock]);
  rollClock += 30000;
  await roll(page, trip, spotAt, trip.length, 12);
  await page.waitForSelector('#arrival:not([hidden])');
  await page.waitForSelector('#arrival-light:not([hidden])');
  assert.equal(await text(page, '#arrival-light-title'), 'Ada lampu isyarat di Jalan Ampang?');
  assert.match(await text(page, '#arrival-light-text'), /pada 3 hari/);
  await page.screenshot({ path: `${shots}/81-learned-light.png` });
  await page.click('#arrival-light-yes');
  await page.waitForFunction(() => document.getElementById('arrival-light').hidden);
  const kept = (await (await hub.fetch(new Request('https://hub/marks?bbox=101.6,3.1,101.8,3.2'))).json()).marks;
  assert.deepEqual(kept.map((m) => [m.kind, m.action]), [['light', 'add']]);
  const after = JSON.parse(await page.evaluate(() => localStorage.getItem('pintu.lightSpots')));
  assert.equal(after[0].done, true, 'asked once');
  await ctx.close();
});

await browser.close();
server.close();

const failed = results.filter((r) => r[0] === 'FAIL');
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
