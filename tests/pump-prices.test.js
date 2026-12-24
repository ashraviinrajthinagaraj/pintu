import test from 'node:test';
import assert from 'node:assert/strict';
import { atUrl, forgetPrices, frUrl, parseAt, parseFr, pricesAt, pricesNear } from '../js/pump-prices.js';

const now = Date.parse('2026-12-09T12:00:00Z');
const fr = { results: [
  { id: 75010003, adresse: '2/6 RUE LOUIS BLANC', ville: 'Paris', geom: { lon: 2.37, lat: 48.879 },
    gazole_prix: 2.125, gazole_maj: '2026-12-09T07:32:00+00:00', e10_prix: 1.865, e10_maj: '2026-12-09T07:32:00+00:00', sp95_prix: null, sp95_maj: null,
    sp98_prix: 1.965, sp98_maj: '2026-11-01T07:00:00+00:00' },
  { id: 1, geom: { lon: 2.3, lat: 48.8 }, gazole_prix: null },
] };

test('France: each fuel the station sells, and a price left unchanged a fortnight left out', () => {
  const [st, ...rest] = parseFr(fr, now);
  assert.equal(rest.length, 0, 'a station with no prices is left out');
  assert.equal(st.address, '2/6 RUE LOUIS BLANC, Paris');
  assert.deepEqual(st.prices.map((p) => [p.fuel, p.price]), [['Gazole', 2.125], ['SP95-E10', 1.865]]);
  assert.match(frUrl(48.8566, 2.3522, 2), /within_distance%28geom%2C\+geom%27POINT%282\.35220\+48\.85660%29%27%2C\+2km%29/);
});

test('Austria: petrol and diesel asked separately, one station each', () => {
  const sup = [{ id: 7, name: 'Shell Austria', location: { address: 'Triesterstraße 6', city: 'Wien', latitude: 48.179, longitude: 16.358 }, prices: [{ fuelType: 'SUP', amount: 1.749, label: 'Super 95' }] }];
  const die = [{ id: 7, name: 'Shell Austria', location: { address: 'Triesterstraße 6', city: 'Wien', latitude: 48.179, longitude: 16.358 }, prices: [{ fuelType: 'DIE', amount: 1.944, label: 'Diesel' }] },
    { id: 8, name: 'No price', location: { latitude: 48.1, longitude: 16.3 }, prices: [] }];
  const out = parseAt([sup, die], now);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].prices.map((p) => [p.fuel, p.price]), [['Super 95', 1.749], ['Diesel', 1.944]]);
  assert.equal(atUrl(48.2, 16.37, 'DIE'), 'https://api.e-control.at/sprit/1.0/search/gas-stations/by-address?latitude=48.20000&longitude=16.37000&fuelType=DIE&includeClosed=false');
});

test('only where the country publishes them, and matched to the station on the map', async () => {
  forgetPrices();
  const asked = [];
  // Priced today, whenever the test runs.
  const today = new Date().toISOString();
  const fresh = { results: fr.results.map((r) => ({ ...r, gazole_maj: today, e10_maj: today })) };
  const fetchImpl = async (url) => { asked.push(url); return { ok: true, json: async () => fresh }; };
  assert.deepEqual(await pricesNear('MY', { lat: 3.15, lng: 101.7 }, { fetchImpl }), []);
  assert.deepEqual(await pricesNear('DE', { lat: 52.5, lng: 13.4 }, { fetchImpl }), [], 'no guessing where there is no list');
  assert.equal(asked.length, 0);
  const list = await pricesNear('FR', { lat: 48.88, lng: 2.37 }, { fetchImpl });
  await pricesNear('FR', { lat: 48.88, lng: 2.37 }, { fetchImpl });
  assert.equal(asked.length, 1, 'kept a few minutes');
  assert.ok(pricesAt(list, { lat: 48.8791, lng: 2.3701 }));
  assert.equal(pricesAt(list, { lat: 48.885, lng: 2.37 }), null, '600 m away is another station');
});
