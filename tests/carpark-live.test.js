import test from 'node:test';
import assert from 'node:assert/strict';
import { PARKAPI, SG_LOTS, SG_NOW, forgetLots, liveLots, parkapiLots, sgCounts, titleCase, withSpaces } from '../js/carpark-live.js';
import { svy21ToLatLng } from '../scripts/carparks-data.mjs';

const now = Date.parse('2026-12-10T08:55:00+08:00');
const ok = (body) => ({ ok: true, json: async () => body });

test('Singapore\'s grid to latitude and longitude, for HDB\'s car parks', () => {
  const albert = svy21ToLatLng(31490.4942, 30314.7936);
  assert.ok(Math.abs(albert.lat - 1.3011) < 0.0005 && Math.abs(albert.lng - 103.8541) < 0.0005, JSON.stringify(albert));
  assert.equal(titleCase('BLK 270/271 ALBERT CENTRE BASEMENT CAR PARK'), 'Blk 270/271 Albert Centre Basement Car Park');
});

test('HDB\'s counts: cars only, and none that are out of date', () => {
  const counts = sgCounts({ items: [{ carpark_data: [
    { carpark_number: 'ACB', update_datetime: '2026-12-10T08:53:22', carpark_info: [{ lot_type: 'Y', lots_available: '9', total_lots: '20' }, { lot_type: 'C', lots_available: '103', total_lots: '105' }] },
    { carpark_number: 'OLD', update_datetime: '2026-12-09T08:53:22', carpark_info: [{ lot_type: 'C', lots_available: '5', total_lots: '50' }] },
    { carpark_number: 'BIKE', update_datetime: '2026-12-10T08:53:22', carpark_info: [{ lot_type: 'Y', lots_available: '5', total_lots: '50' }] },
  ] }] }, now);
  assert.deepEqual(Object.keys(counts), ['ACB']);
  assert.deepEqual([counts.ACB.free, counts.ACB.total], [103, 105]);
});

test('ParkAPI\'s cities: only when updated lately, and not those without a count', () => {
  const lots = [{ id: 'city', name: 'City', coords: { lat: 47.5611, lng: 7.5824 }, free: 128, total: 1114, state: 'open' }, { id: 'x', name: 'X', coords: { lat: 47.56, lng: 7.59 }, free: 0, total: 9, state: 'nodata' }, { id: 's', name: 'Shut', coords: { lat: 47.56, lng: 7.59 }, free: 0, total: 9, state: 'closed' }];
  assert.deepEqual(parkapiLots({ last_updated: '2026-12-10T00:40:00', lots }, now).map((l) => [l.name, l.free, !!l.shut]), [['City', 128, false], ['Shut', 0, true]]);
  assert.deepEqual(parkapiLots({ last_updated: '2024-08-01T08:18:00', lots }, now), [], 'a city whose feed stopped years ago shows nothing');
});

test('the car parks near where you\'re going, with a count where there is one', async () => {
  forgetLots();
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    if (url === SG_LOTS) return ok({ lots: [['ACB', 1.30106, 103.85412, 'BLK 270/271 ALBERT CENTRE BASEMENT CAR PARK'], ['FAR', 1.35, 103.9, 'FAR AWAY']] });
    if (url === SG_NOW) return ok({ items: [{ carpark_data: [{ carpark_number: 'ACB', update_datetime: '2026-12-10T08:53:22', carpark_info: [{ lot_type: 'C', lots_available: '103', total_lots: '105' }] }, { carpark_number: 'FAR', update_datetime: '2026-12-10T08:53:22', carpark_info: [{ lot_type: 'C', lots_available: '1', total_lots: '2' }] }] }] });
    return { ok: false, status: 404 };
  };
  const dest = { lat: 1.3015, lng: 103.8547 };
  const sg = await liveLots(dest, { fetchImpl, now });
  assert.equal(sg.source, 'HDB, data.gov.sg');
  assert.deepEqual(sg.lots.map((l) => [l.name, l.free, l.total]), [['Blk 270/271 Albert Centre Basement Car Park', 103, 105]]);
  assert.ok(!asked.includes(PARKAPI), 'Singapore needs no other list');
  // On the map already, or not: shown once, with its count.
  const mapped = [{ id: 'node/1', name: '', lng: 103.8541, lat: 1.30108, distance: 80 }, { id: 'node/2', name: 'Bugis+', lng: 103.856, lat: 1.3, distance: 230 }];
  const out = withSpaces(mapped, sg.lots, dest);
  assert.deepEqual(out.map((p) => [p.id, p.name, p.free ?? null]), [['node/1', 'Blk 270/271 Albert Centre Basement Car Park', 103], ['node/2', 'Bugis+', null]]);
  // Kuala Lumpur: no city in ParkAPI near, so nothing.
  const kl = await liveLots({ lat: 3.15, lng: 101.7 }, { fetchImpl: async (url) => (url === PARKAPI ? ok({ cities: { Basel: { coords: { lat: 47.55, lng: 7.59 } } } }) : { ok: false, status: 404 }), now });
  assert.equal(kl, null);
});
