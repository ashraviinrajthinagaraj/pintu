import test from 'node:test';
import assert from 'node:assert/strict';
import { spotsOf, bikesNear, floatingNear, forgetBikes, kindOf, mergeBikes, rankSchemes, stationsOf, systemsAt, textOf, vehiclesOf, GBFS_BASE } from '../js/bikes.js';
import { boxOf, csvRow, feedsOf, kindsOf, tilesOf } from '../scripts/gbfs-data.mjs';
import { gbfsAsk, gbfsRoute, forgetHosts, HOSTS_URL } from '../server/gbfs.js';

const paris = { lat: 48.8566, lng: 2.3522 };
const ok = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });

test('names in one language or several, and what each vehicle is', () => {
  assert.equal(textOf('Gare du Nord'), 'Gare du Nord');
  assert.equal(textOf([{ text: 'Hauptbahnhof', language: 'de' }, { text: 'Main station', language: 'en' }]), 'Main station');
  assert.equal(textOf([{ text: 'Hauptbahnhof', language: 'de' }]), 'Hauptbahnhof');
  assert.equal(kindOf({ form_factor: 'bicycle', propulsion_type: 'human' }), 'bike');
  assert.equal(kindOf({ form_factor: 'bicycle', propulsion_type: 'electric_assist' }), 'ebike');
  assert.equal(kindOf({ form_factor: 'scooter_standing', propulsion_type: 'electric' }), 'scooter');
  assert.equal(kindOf({ form_factor: 'scooter', propulsion_type: 'electric' }), 'scooter');
  assert.equal(kindOf({ form_factor: 'moped', propulsion_type: 'electric' }), 'moped');
  assert.equal(kindOf({ form_factor: 'car', propulsion_type: 'combustion' }), 'car');
});

test('the schemes whose area takes in a point', () => {
  const list = [{ id: 'velib', box: [2.2, 48.8, 2.5, 48.95] }, { id: 'lyon', box: [4.7, 45.7, 4.9, 45.8] }];
  assert.deepEqual(systemsAt(list, paris.lat, paris.lng).map((s) => s.id), ['velib']);
  assert.deepEqual(systemsAt(list, 48.79, 2.3).map((s) => s.id), ['velib'], 'just outside the outermost dock still counts');
  assert.deepEqual(systemsAt(list, 50, 2.3), []);
});

test('what is at each dock now, in GBFS 2 and 3', () => {
  const info = { data: { stations: [{ station_id: '1', name: 'Gare du Nord', lat: 48.88, lon: 2.355 }, { station_id: 2, name: [{ text: 'Bastille', language: 'fr' }], lat: 48.853, lon: 2.369 }, { station_id: '3', name: 'Gone', lat: 48.8, lon: 2.3 }] } };
  const status = { data: { stations: [
    { station_id: '1', num_bikes_available: 7, num_ebikes_available: 3, num_docks_available: 12, is_renting: true },
    { station_id: '2', num_vehicles_available: 4, num_docks_available: 0, is_renting: 0, vehicle_types_available: [{ vehicle_type_id: 'm', count: 1 }, { vehicle_type_id: 'e', count: 3 }] },
  ] } };
  const types = new Map([['m', 'bike'], ['e', 'ebike']]);
  const [a, b, ...rest] = stationsOf(info, status, types);
  assert.equal(rest.length, 0, 'a dock with no status is left out');
  assert.deepEqual({ bikes: a.bikes, ebikes: a.ebikes, docks: a.docks, renting: a.renting, name: a.name }, { bikes: 4, ebikes: 3, docks: 12, renting: true, name: 'Gare du Nord' });
  assert.deepEqual({ bikes: b.bikes, ebikes: b.ebikes, docks: b.docks, renting: b.renting, name: b.name }, { bikes: 1, ebikes: 3, docks: 0, renting: false, name: 'Bastille' });
});

test('scooters in the street: free ones only, the nearest of each kind', () => {
  const types = new Map([['s', 'scooter'], ['b', 'ebike']]);
  const v = vehiclesOf({ data: { vehicles: [
    { vehicle_id: 'a', lat: 48.857, lon: 2.3525, vehicle_type_id: 's', current_range_meters: 14200 },
    { vehicle_id: 'b', lat: 48.858, lon: 2.353, vehicle_type_id: 's' },
    { vehicle_id: 'c', lat: 48.8567, lon: 2.3523, vehicle_type_id: 's', is_reserved: true },
    { vehicle_id: 'd', lat: 48.8568, lon: 2.3524, vehicle_type_id: 'b', is_disabled: true },
    { vehicle_id: 'e', lat: 48.87, lon: 2.36, vehicle_type_id: 'b' },
  ] } }, types);
  assert.equal(v.length, 3);
  const near = floatingNear([{ system: 'Lime', vehicles: v }], paris);
  assert.equal(near.length, 1, 'the e-bike 1.6 km away is too far to walk for');
  assert.equal(near[0].count, 2);
  assert.equal(near[0].kind, 'scooter');
  assert.equal(near[0].nearest.range, 14200);
  assert.ok(near[0].nearest.distance < 60);
  // GBFS 2 calls them bikes.
  assert.equal(vehiclesOf({ data: { bikes: [{ lat: 1, lon: 2 }] } }).length, 1);
});

test('a dock the map has too is shown once, with its counts', () => {
  const live = [{ id: 'v:1', name: '', lat: 48.88, lng: 2.355, distance: 300, bikes: 2 }];
  const mapped = [{ id: 'node/1', name: 'Vélib\' Gare du Nord', lat: 48.8802, lng: 2.3551, distance: 310 }, { id: 'node/2', name: 'Bike shop', lat: 48.86, lng: 2.35, distance: 120 }];
  const out = mergeBikes(mapped, live);
  assert.deepEqual(out.map((p) => p.id), ['node/2', 'v:1']);
  assert.equal(out[1].name, 'Vélib\' Gare du Nord', 'named from the map where the scheme gave none');
});

test('asking the schemes near a point: straight where allowed, through the server where not', async () => {
  forgetBikes();
  const asked = [];
  const scheme = (id, cors) => ({ id, name: id, box: [2.2, 48.8, 2.5, 48.95], cors, info: `https://${id}.test/info`, status: `https://${id}.test/status` });
  const feeds = {
    [`${GBFS_BASE}18_13.json`]: { systems: [scheme('open', true), scheme('shut', false), scheme('dead', true)] },
    'https://open.test/info': { data: { stations: [{ station_id: '1', name: 'Hôtel de Ville', lat: 48.857, lon: 2.352 }] } },
    'https://open.test/status': { data: { stations: [{ station_id: '1', num_bikes_available: 5, num_docks_available: 3 }] } },
    'https://shut.test/info': { data: { stations: [{ station_id: '9', name: 'Châtelet', lat: 48.858, lon: 2.347 }] } },
    'https://shut.test/status': { data: { stations: [{ station_id: '9', num_bikes_available: 0, num_docks_available: 20 }] } },
  };
  const fetchImpl = async (url) => {
    asked.push(url);
    const direct = url.startsWith('https://srv.test/gbfs?u=') ? decodeURIComponent(url.slice(24)) : url;
    return feeds[direct] ? ok(feeds[direct]) : { ok: false, status: 503 };
  };
  const got = await bikesNear(paris, { server: 'https://srv.test', fetchImpl });
  assert.deepEqual(got.stations.map((s) => [s.name, s.system, s.bikes]), [['Hôtel de Ville', 'open', 5], ['Châtelet', 'shut', 0]]);
  assert.ok(asked.includes('https://open.test/status'));
  assert.ok(asked.includes(`https://srv.test/gbfs?u=${encodeURIComponent('https://shut.test/status')}`));
  assert.ok(!asked.includes('https://shut.test/status'), 'never straight to a scheme that does not allow it');
  // Nowhere with a scheme: nothing, quietly.
  forgetBikes();
  const none = await bikesNear({ lat: 3.15, lng: 101.7 }, { server: 'https://srv.test', fetchImpl: async () => ({ ok: false, status: 404 }) });
  assert.deepEqual(none.stations, []);
});

test('the weekly list: CSV rows, feeds in each GBFS version, boxes and squares', () => {
  assert.deepEqual(csvRow('FR,"Paris, Vélib",x'), ['FR', 'Paris, Vélib', 'x']);
  assert.deepEqual(csvRow('a,"say ""hi""",b'), ['a', 'say "hi"', 'b']);
  assert.deepEqual(feedsOf({ data: { en: { feeds: [{ name: 'station_status', url: 'https://a/s' }] } } }), { station_status: 'https://a/s' });
  assert.deepEqual(feedsOf({ data: { fr: { feeds: [{ name: 'station_status', url: 'https://a/s' }] } } }), { station_status: 'https://a/s' });
  assert.deepEqual(feedsOf({ data: { feeds: [{ name: 'vehicle_status', url: 'https://a/v' }] } }), { vehicle_status: 'https://a/v' });
  assert.deepEqual(boxOf([{ lat: 48.8, lon: 2.3 }, { lat: 48.9, lon: 2.4 }, { lat: 0, lon: 0 }, { lat: 'x', lon: 1 }]), [2.3, 48.8, 2.4, 48.9]);
  assert.equal(boxOf([]), null);
  const tiles = tilesOf([{ id: 'paris', box: [2.2, 48.8, 2.5, 48.95] }, { id: 'edge', box: [9.9, 48.8, 10.1, 48.9] }, { id: 'wrong', box: [-120, 10, 30, 50] }]);
  assert.deepEqual([...tiles.keys()].sort(), ['18_13', '19_13']);
  assert.deepEqual(tiles.get('18_13').map((s) => s.id), ['paris', 'edge']);
  assert.deepEqual(tiles.get('19_13').map((s) => s.id), ['edge']);
});

test('the server passes on only the feeds in Pintu\'s own list', async () => {
  forgetHosts();
  const list = new Set(['gbfs.example.com']);
  const ask = (u) => gbfsAsk(new URLSearchParams({ u }), list);
  assert.equal(ask('https://gbfs.example.com/station_status.json').hostname, 'gbfs.example.com');
  assert.equal(ask('http://gbfs.example.com/x'), null, 'https only');
  assert.equal(ask('https://evil.test/x'), null);
  assert.equal(ask('https://user:pw@gbfs.example.com/x'), null);
  assert.equal(ask('https://gbfs.example.com:8443/x'), null);
  assert.equal(ask('not a url'), null);
  const reply = (body, origin, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'access-control-allow-origin': origin } });
  const asked = [];
  const fetchImpl = async (u) => {
    asked.push(u);
    if (u === HOSTS_URL) return ok({ hosts: ['gbfs.example.com'] });
    return ok({ data: { stations: [] } });
  };
  const origin = 'https://ashraviinrajthinagaraj.github.io';
  const yes = await gbfsRoute(new URL(`https://w.test/gbfs?u=${encodeURIComponent('https://gbfs.example.com/s.json')}`), origin, reply, { fetchImpl });
  assert.equal(yes.status, 200);
  assert.equal(yes.headers.get('access-control-allow-origin'), origin);
  assert.deepEqual(await yes.json(), { data: { stations: [] } });
  const no = await gbfsRoute(new URL(`https://w.test/gbfs?u=${encodeURIComponent('https://evil.test/s.json')}`), origin, reply, { fetchImpl });
  assert.equal(no.status, 403);
  assert.deepEqual(asked, [HOSTS_URL, 'https://gbfs.example.com/s.json'], 'the list is fetched once, and the other site never');
});

test('which schemes to ask: docks first, the most local next, never cars only', () => {
  const s = (id, box, extra = {}) => ({ id, box, ...extra });
  const ranked = rankSchemes([
    s('region', [1, 48, 4, 50], { vehicles: 'v' }),
    s('cars', [2.2, 48.8, 2.5, 48.95], { vehicles: 'v', kinds: ['car'] }),
    s('scooters', [2.2, 48.8, 2.5, 48.95], { vehicles: 'v', kinds: ['scooter_standing'] }),
    s('velib', [2.1, 48.7, 2.6, 49], { info: 'i', status: 's' }),
  ]);
  assert.deepEqual(ranked.map((x) => x.id), ['velib', 'scooters', 'region']);
  assert.deepEqual(kindsOf({ data: { vehicle_types: [{ form_factor: 'car' }, { form_factor: 'bicycle' }, { form_factor: 'car' }] } }), ['bicycle', 'car']);
  assert.deepEqual(kindsOf(null), []);
});

test('painted parking spots are not docks: their bikes count as in the street', () => {
  const info = { data: { stations: [
    { station_id: 'dock', name: 'Lobau', lat: 48.856, lon: 2.353 },
    { station_id: 'spot', name: 'id_40536', lat: 48.857, lon: 2.351, is_virtual_station: true },
    { station_id: 'bare', name: 'id_46032', lat: 48.857, lon: 2.352, is_virtual_station: true },
  ] } };
  const status = { data: { stations: [{ station_id: 'dock', num_bikes_available: 0 }, { station_id: 'spot', num_bikes_available: 2 }, { station_id: 'bare', num_bikes_available: 0 }] } };
  assert.deepEqual(stationsOf(info, status, new Map(), { listsBikes: true }).map((s) => s.name), ['Lobau']);
  assert.deepEqual(stationsOf(info, status).map((s) => s.name), ['Lobau', 'id_40536'], 'no list of bikes: a spot with some on it');
  const bikes = { data: { bikes: [{ lat: 48.857, lon: 2.351, station_id: 'spot' }, { lat: 48.856, lon: 2.353, station_id: 'dock' }, { lat: 48.858, lon: 2.35 }] } };
  assert.equal(vehiclesOf(bikes, new Map(), spotsOf(info)).length, 2, 'not the one in a dock');
});
