import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { NEARBY, NEARBY_ORDER, WIDE_M, findNearby, forgetNearby, fromSearch, nearbyQuery, parseNearby, rankNearby, wideRadius } from '../js/nearby.js';
import { kindLabel } from '../js/kinds.js';
import { clearPlacesCache } from '../js/places.js';
import { tilesAround } from '../js/parking.js';
import { encodeTile } from './helpers/mvt.js';
import { CONFIG } from '../js/config.js';
import { forgetDriveThrus } from '../js/drivethru-data.js';

const here = { lng: 101.7, lat: 3.15 };
const at = (dx, props) => ({ lng: here.lng + dx, lat: here.lat, props });
const TILE_URL = 'https://t.test/{z}/{x}/{y}.pbf';
beforeEach(() => forgetNearby());

function tileServer(features) {
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push(String(url));
    if (String(url).startsWith('https://t.test/')) {
      const [, x, y] = String(url).match(/14\/(\d+)\/(\d+)/).map(Number);
      return new Response(encodeTile({ z: 14, x, y }, { poi: features.map((f, i) => ({ id: i + 1, ...f })) }));
    }
    if (String(url).startsWith(CONFIG.search.url)) return fetchImpl.search ? fetchImpl.search(new URL(url)) : new Response('', { status: 500 });
    return fetchImpl.overpass ? fetchImpl.overpass(init) : new Response('', { status: 500 });
  };
  fetchImpl.asked = asked;
  return fetchImpl;
}

test('thirteen kinds of place, each with what to look for', () => {
  assert.deepEqual(NEARBY_ORDER, ['sights', 'food', 'market', 'ideas', 'sunset', 'toilets', 'playground', 'drivethru', 'fuel', 'ev', 'bikes', 'hotel', 'hospital']);
  assert.match(nearbyQuery('drivethru', here), /\["drive_through"="yes"\]\(around:10000,/);
  assert.equal(NEARBY.drivethru.tile({ name: 'McDonald\'s', class: 'fast_food' }), false, 'the tiles don\'t say which have one');
  for (const c of NEARBY_ORDER) {
    assert.match(nearbyQuery(c, here), /around:\d+,3\.15000,101\.70000\)/);
    assert.equal(typeof NEARBY[c].tile, 'function');
  }
  assert.equal(NEARBY.hotel.tile({ name: 'Hotel A', class: 'lodging', subclass: 'hotel' }), true);
  assert.equal(NEARBY.hospital.tile({ name: 'Hospital Kuala Lumpur', class: 'hospital', subclass: 'hospital' }), true);
  assert.equal(NEARBY.hospital.tile({ name: 'Klinik Kesihatan', class: 'hospital', subclass: 'clinic' }), false, 'a clinic has no emergency department');
  assert.equal(NEARBY.hotel.tile({ name: '', class: 'lodging', subclass: 'hotel' }), false, 'a place to stay needs a name to be chosen');
  assert.equal(NEARBY.sights.tile({ name: 'Muzium', class: 'museum', subclass: 'museum' }), true);
  assert.equal(NEARBY.sights.tile({ name: 'Kedai', class: 'shop', subclass: 'convenience' }), false);
  assert.equal(NEARBY.food.tile({ name: 'Nasi Kandar', class: 'restaurant', subclass: 'restaurant' }), true);
  assert.equal(NEARBY.fuel.tile({ name: '', class: 'fuel', subclass: 'fuel' }), true);
  assert.equal(NEARBY.fuel.tile({ name: 'GoEV', class: 'fuel', subclass: 'charging_station' }), false, 'a charger is EV, not petrol');
  assert.equal(NEARBY.ev.tile({ name: 'GoEV', class: 'fuel', subclass: 'charging_station' }), true);
});

test('closest first, each once, and none too far', () => {
  const list = rankNearby([
    { id: 'b', name: 'B', lng: here.lng + 0.02, lat: here.lat },
    { id: 'a', name: 'A', lng: here.lng + 0.001, lat: here.lat },
    { id: 'a2', name: 'A', lng: here.lng + 0.0015, lat: here.lat },
    { id: 'far', name: 'Far', lng: here.lng + 0.2, lat: here.lat },
  ], here, 5000);
  assert.deepEqual(list.map((p) => p.id), ['a', 'b']);
  assert.ok(list[0].distance > 100 && list[0].distance < 120);
});

test('the tiles at once, then OpenStreetMap: the nearest first, then everything out to 38 km, all of it kept', async () => {
  clearPlacesCache();
  const fetchImpl = tileServer(Array.from({ length: 10 }, (_, i) => at(0.001 * (i + 1), { name: `Restoran ${i}`, class: 'restaurant', subclass: 'restaurant' })));
  const asked = [];
  fetchImpl.overpass = async (init) => {
    const q = decodeURIComponent(String(init.body));
    asked.push(q);
    const wide = /around:38000/.test(q);
    // Far ones only when asked out to 38 km; a place 40 km away is too far.
    const far = wide ? Array.from({ length: 50 }, (_, i) => ({ type: 'node', id: 100 + i, lat: here.lat, lon: here.lng + 0.1 + i * 0.004, tags: { amenity: 'restaurant', name: `Jauh ${i}` } })) : [];
    return new Response(JSON.stringify({ elements: [
      { type: 'node', id: 5, lat: here.lat, lon: here.lng + 0.0015, tags: { amenity: 'restaurant', name: 'Kedai OSM', cuisine: 'malay', opening_hours: '24/7' } },
      ...far,
      { type: 'node', id: 99, lat: here.lat, lon: here.lng + 0.37, tags: { amenity: 'restaurant', name: 'Terlalu Jauh' } },
    ] }));
  };
  const parts = [];
  const list = await findNearby(here, 'food', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'], onPart: (l) => parts.push(l.length) });
  assert.equal(asked.length, 2, 'the nearest, then out to 38 km');
  assert.match(asked[0], /around:3000,/);
  assert.match(asked[1], /around:38000,.*out[+ ]center[+ ]tags[+ ]20000;/);
  assert.equal(list[0].name, 'Restoran 0');
  assert.equal(list.length, 10 + 1 + 50, 'all of them, not a screenful');
  assert.ok(!list.some((p) => p.name === 'Terlalu Jauh'), 'beyond 38 km');
  assert.ok(list.at(-1).distance <= WIDE_M);
  assert.ok(parts[0] >= 10 && parts.at(-1) === list.length, 'shown as they came');
  assert.equal(list.whole, true, 'everything out to 38 km');
  // Asked again here a moment later: what OpenStreetMap said is kept.
  await findNearby(here, 'food', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'] });
  assert.equal(asked.length, 2);
  // Every category out to 38 km at least; weekend ideas and sunsets further, as before.
  for (const c of NEARBY_ORDER) assert.ok(wideRadius(c) >= 38000, c);
  assert.equal(wideRadius('ideas'), 90000);
  assert.match(nearbyQuery('ideas', here), /\["tourism"="museum"\]\["name"\]\(around:38000,/, 'museums for the weekend out to 38 km too');
  clearPlacesCache();
});

test('out to 38 km not answering: the nearest still, and said to be only those', async () => {
  clearPlacesCache();
  const fetchImpl = tileServer([at(0.001, { name: 'Restoran Dekat', class: 'restaurant', subclass: 'restaurant' })]);
  fetchImpl.overpass = async (init) => (/around:38000/.test(decodeURIComponent(String(init.body)))
    ? new Response('rate limited', { status: 429 })
    : new Response(JSON.stringify({ elements: [{ type: 'node', id: 5, lat: here.lat, lon: here.lng + 0.01, tags: { amenity: 'restaurant', name: 'Kedai OSM' } }] })));
  const list = await findNearby(here, 'food', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'] });
  assert.deepEqual(list.map((p) => p.name), ['Restoran Dekat', 'Kedai OSM']);
  assert.equal(list.whole, false);
  // Not kept: asked again, out to 38 km (once the server that said no has been left alone a while).
  clearPlacesCache();
  let wide = 0;
  fetchImpl.overpass = async (init) => {
    if (/around:38000/.test(decodeURIComponent(String(init.body)))) wide++;
    return new Response(JSON.stringify({ elements: [] }));
  };
  assert.equal((await findNearby(here, 'food', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'] })).whole, true);
  assert.equal(wide, 1);
  clearPlacesCache();
});

test('thousands of places: each once, quickly, keeping what each source knew', () => {
  const many = [];
  for (let i = 0; i < 6000; i++) many.push({ id: `node/${i}`, name: `P${i}`, lng: here.lng + (i % 80) * 0.003, lat: here.lat + Math.floor(i / 80) * 0.003 });
  // The same places again from the tiles, a few metres off, without their ids.
  for (let i = 0; i < 6000; i += 3) many.push({ id: `t${i}`, name: `P${i}`, lng: here.lng + (i % 80) * 0.003 + 0.00005, lat: here.lat + Math.floor(i / 80) * 0.003 });
  const t0 = Date.now();
  const out = rankNearby(many, here, WIDE_M);
  assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
  assert.equal(out.length, 6000);
  assert.ok(out.every((p) => p.id.startsWith('node/')), 'the OpenStreetMap id kept');
  const merged = rankNearby([{ id: 't1', name: 'Kopi', lng: here.lng, lat: here.lat }, { id: 'node/7', name: 'Kopi', lng: here.lng + 0.0001, lat: here.lat, hours: '24/7', cuisine: 'coffee_shop', halal: 'likely' }], here, 1000);
  assert.deepEqual([merged.length, merged[0].id, merged[0].hours, merged[0].cuisine, merged[0].halal], [1, 'node/7', '24/7', 'coffee_shop', 'likely']);
});

const feature = (id, dx, key, value, name) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [here.lng + dx, here.lat] }, properties: { osm_type: 'N', osm_id: id, osm_key: key, osm_value: value, name } });

test('the search server\'s hospitals shown at once; OpenStreetMap\'s join them when it answers, each place once', async () => {
  clearPlacesCache();
  const fetchImpl = tileServer([]);
  let asked;
  fetchImpl.search = async (url) => {
    asked = url;
    return new Response(JSON.stringify({ features: [
      feature(1, 0.05, 'amenity', 'hospital', 'Hospital Tuanku Ja\'afar'),
      feature(2, 0.02, 'amenity', 'hospital', 'KPJ Seremban'),
      // A clinic the server sent anyway: not asked for.
      feature(3, 0.01, 'amenity', 'clinic', 'Klinik'),
    ] }));
  };
  fetchImpl.overpass = async () => {
    await new Promise((r) => setTimeout(r, 300));
    return new Response(JSON.stringify({ elements: [
      { type: 'node', id: 2, lat: here.lat, lon: here.lng + 0.0201, tags: { amenity: 'hospital', name: 'KPJ Seremban' } },
      { type: 'way', id: 9, center: { lat: here.lat, lon: here.lng + 0.1 }, tags: { amenity: 'hospital', name: 'Hospital Rembau' } },
    ] }));
  };
  const parts = [];
  const list = await findNearby(here, 'hospital', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'], onPart: (l) => parts.push(l.map((p) => p.name)) });
  assert.deepEqual(asked.searchParams.getAll('include'), ['osm.amenity.hospital']);
  assert.equal(asked.searchParams.get('q'), null, 'by kind, not by name');
  // Within 38 km: a box about 76 km across.
  const [w, so, e, n] = asked.searchParams.get('bbox').split(',').map(Number);
  assert.ok(Math.abs((e - w) * 111.32 * Math.cos((here.lat * Math.PI) / 180) - 76) < 1 && Math.abs((n - so) * 110.54 - 76) < 1);
  assert.deepEqual(parts.find((x) => x.length), ['KPJ Seremban', 'Hospital Tuanku Ja\'afar'], 'shown before OpenStreetMap answered');
  assert.deepEqual(list.map((p) => p.name), ['KPJ Seremban', 'Hospital Tuanku Ja\'afar', 'Hospital Rembau']);
  clearPlacesCache();
});

test('several kinds asked for as any of them, in one "include", commas between', async () => {
  let asked;
  const fetchImpl = async (url) => { asked = new URL(url); return new Response(JSON.stringify({ features: [feature(4, 0.01, 'amenity', 'cafe', 'Kopitiam'), feature(5, 0.01, 'shop', 'bakery', 'Roti')] })); };
  const list = await fromSearch(here, NEARBY.food.photon, { fetchImpl, radius: 3000 });
  assert.deepEqual(asked.searchParams.getAll('include'), ['osm.amenity.restaurant,osm.amenity.fast_food,osm.amenity.cafe,osm.amenity.food_court']);
  assert.deepEqual(list.map((p) => [p.id, p.name, p.kind]), [['node/4', 'Kopitiam', 'cafe']]);
});

test('drive-thrus from the copy kept with the app, nearest first, no server asked', async () => {
  clearPlacesCache();
  forgetDriveThrus();
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(String(url));
    if (String(url) === './data/drivethru.json') {
      return new Response(JSON.stringify({ places: [
        ['w1', here.lat, here.lng + 0.05, 'McDonald\'s Jalan Jauh', 'fast_food'],
        ['n2', here.lat, here.lng + 0.01, 'KFC DT', 'fast_food', '24/7'],
        ['n3', here.lat + 1, here.lng, 'Too far', 'fast_food'],
      ] }));
    }
    return new Response('', { status: 500 });
  };
  const list = await findNearby(here, 'drivethru', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'] });
  assert.deepEqual(list.map((p) => [p.name, p.hours]), [['KFC DT', '24/7'], ['McDonald\'s Jalan Jauh', undefined]]);
  assert.deepEqual(asked.filter((u) => u !== './data/states.json'), ['./data/drivethru.json'], 'no tiles, no OpenStreetMap');
  forgetDriveThrus();
});

test('drive-thrus beyond Malaysia, Singapore and Brunei: OpenStreetMap, the kept copy not even read', async () => {
  clearPlacesCache();
  forgetDriveThrus();
  const bangkok = { lng: 100.5018, lat: 13.7563 };
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push(String(url));
    if (String(url).startsWith('https://o.test/')) return new Response(JSON.stringify({ elements: [{ type: 'node', id: 7, lat: 13.757, lon: 100.503, tags: { amenity: 'fast_food', name: 'McDonald\'s Drive-Thru', drive_through: 'yes' } }] }));
    return new Response('', { status: 500 });
  };
  const list = await findNearby(bangkok, 'drivethru', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'] });
  assert.deepEqual(list.map((p) => p.name), ['McDonald\'s Drive-Thru']);
  assert.ok(!asked.includes('./data/drivethru.json'));
  forgetDriveThrus();
});

test('OpenStreetMap too slow: what the others found, not a wait without end', async () => {
  clearPlacesCache();
  const fetchImpl = tileServer([]);
  fetchImpl.search = async () => new Response(JSON.stringify({ features: [feature(1, 0.01, 'amenity', 'toilets', 'Tandas Awam')] }));
  fetchImpl.overpass = (init) => new Promise(() => {});
  const t0 = Date.now();
  const list = await findNearby(here, 'toilets', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'], osmWait: 300, wideWait: 300 });
  assert.deepEqual(list.map((p) => p.name), ['Tandas Awam']);
  assert.ok(Date.now() - t0 < 2000);
  clearPlacesCache();
});

test('few in the tiles: OpenStreetMap fills in, further out', async () => {
  clearPlacesCache();
  const fetchImpl = tileServer([at(0.001, { name: 'Muzium Kecil', class: 'museum', subclass: 'museum' })]);
  fetchImpl.overpass = async (init) => {
    assert.match(decodeURIComponent(String(init.body)), /tourism/);
    return new Response(JSON.stringify({ elements: [
      { type: 'way', id: 7, center: { lat: here.lat, lon: here.lng + 0.03 }, tags: { tourism: 'museum', name: 'Muzium Negara' } },
      { type: 'node', id: 8, lat: here.lat, lon: here.lng + 0.001, tags: { tourism: 'museum', name: 'Muzium Kecil' } },
    ] }));
  };
  const list = await findNearby(here, 'sights', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a'] });
  assert.deepEqual(list.map((p) => p.name), ['Muzium Kecil', 'Muzium Negara']);
  clearPlacesCache();
});

test('nothing answering at all is an error, not an empty list', async () => {
  clearPlacesCache();
  const down = async () => new Response('', { status: 500 });
  await assert.rejects(findNearby(here, 'fuel', { fetchImpl: down, tileUrl: TILE_URL, servers: ['https://o.test/a', 'https://o.test/b'] }));
  clearPlacesCache();
});

test('tiles that answer with nothing, and no backup: an honest empty list', async () => {
  clearPlacesCache();
  const fetchImpl = tileServer([]);
  const list = await findNearby(here, 'ev', { fetchImpl, tileUrl: TILE_URL, servers: ['https://o.test/a', 'https://o.test/b'] });
  assert.deepEqual(list, []);
  clearPlacesCache();
});

test('OpenStreetMap places are read with a name, a kind and a position', () => {
  const list = parseNearby({ elements: [
    { type: 'node', id: 1, lat: 3.1, lon: 101.6, tags: { amenity: 'fuel', brand: 'Petronas' } },
    { type: 'way', id: 2, center: { lat: 3.2, lon: 101.7 }, tags: { tourism: 'hotel', name: 'Hotel Seri' } },
    { type: 'node', id: 3, tags: {} },
  ] });
  assert.deepEqual(list.map((p) => [p.id, p.name, p.kind]), [['node/1', 'Petronas', 'fuel'], ['way/2', 'Hotel Seri', 'hotel']]);
});

test('what a place is, in both languages', () => {
  assert.equal(kindLabel('museum', 'ms'), 'Muzium');
  assert.equal(kindLabel('museum', 'en'), 'Museum');
  assert.equal(kindLabel(['place_of_worship', 'mosque'], 'ms'), 'Rumah ibadat');
  assert.equal(kindLabel('dentist', 'en'), 'Dentist', 'a word it doesn\'t know is tidied up');
  assert.equal(kindLabel('dentist', 'ms'), '', 'rather than an English word in Malay');
  assert.equal(kindLabel('', 'en'), '');
  assert.equal(kindLabel(undefined, 'ms'), '');
});

import { marketsTonight, marketNights, pickIdeas, termQuery, isIndoor } from '../js/nearby.js';
import { parseHours, isOpenAt } from '../js/hours.js';

test('pasar malam: tonight\'s first, then the other nights, then those with no hours; day markets left out', () => {
  const thu = Date.parse('2026-11-26T17:00:00+08:00');   // a Thursday
  const fns = { parseHours, isOpenAt };
  const m = (name, hours, distance) => ({ name, hours, distance, lng: 101.7, lat: 3.15 });
  const out = marketsTonight([
    m('Pasar Malam Taman Sri Gombak', 'Th 17:00-23:00', 900),
    m('Pasar Malam Setapak', 'We,Sa 17:00-23:00', 400),
    m('Pasar Pagi Wangsa', 'Su 06:00-12:00', 100),
    m('Pasar Malam Kampung Baru', undefined, 1200),
    m('Pasar Borong', undefined, 300),
  ], thu, fns);
  assert.deepEqual(out.map((p) => p.name), ['Pasar Malam Taman Sri Gombak', 'Pasar Malam Setapak', 'Pasar Malam Kampung Baru']);
  assert.equal(out[0].market.tonight, true);
  assert.deepEqual(out[1].market.nights, [3, 6], 'Wednesday and Saturday');
  assert.equal(marketNights({ name: 'Pasar Malam X' }, thu, fns).known, false);
});

test('weekend ideas: a few of each kind, taken in turn; indoors first when it\'s wet', () => {
  const p = (name, kind) => ({ name, kind });
  const places = [p('Air Terjun A', 'waterfall'), p('Air Terjun B', 'waterfall'), p('Air Terjun C', 'waterfall'), p('Air Terjun D', 'waterfall'),
    p('Muzium Negara', 'museum'), p('Zoo Negara', 'zoo'), p('Bukit Lanjan', 'viewpoint'), p('Pantai Morib', 'beach'), p('', 'park')];
  const dry = pickIdeas(places);
  assert.deepEqual(dry.slice(0, 4).map((x) => x.name), ['Air Terjun A', 'Bukit Lanjan', 'Zoo Negara', 'Muzium Negara']);
  assert.equal(dry.filter((x) => x.kind === 'waterfall').length + dry.filter((x) => x.kind === 'beach').length, 3, 'three of the water kind');
  assert.equal(pickIdeas(places, { wet: true })[0].name, 'Muzium Negara');
  assert.equal(isIndoor({ kind: 'aquarium' }), true);
  assert.match(nearbyQuery('ideas', here), /natural"="waterfall".*around:60000/);
});

test('one kind of food, by name or what it serves', () => {
  const q = termQuery('nasi lemak', here);
  assert.match(q, /\["name"~"nasi lemak",i\]/);
  assert.match(q, /\["cuisine"~"nasi_lemak",i\]/);
  assert.doesNotMatch(termQuery('kopi" (x)', here), /\(x\)|kopi"/);
});
