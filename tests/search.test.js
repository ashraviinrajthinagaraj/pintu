import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSearch, parseCoordinates, parseResults, reversePlace, searchPlaces, toPlace } from '../js/search.js';

const feature = (properties, coordinates = [101.7116, 3.1579]) => ({ type: 'Feature', geometry: { type: 'Point', coordinates }, properties });

test('turns a search result into a place', () => {
  const p = toPlace(feature({ name: 'Suria KLCC', street: 'Jalan Ampang', city: 'Kuala Lumpur', state: 'Kuala Lumpur', countrycode: 'MY' }));
  assert.equal(p.name, 'Suria KLCC');
  assert.equal(p.detail, 'Jalan Ampang, Kuala Lumpur');
  assert.equal(p.lat, 3.1579);
  assert.equal(p.lng, 101.7116);
});

test('addresses with no name use the street', () => {
  const p = toPlace(feature({ street: 'Jalan Tun Razak', housenumber: '12', city: 'Kuala Lumpur', countrycode: 'MY' }));
  assert.equal(p.name, 'Jalan Tun Razak 12');
  assert.equal(p.detail, 'Kuala Lumpur');
});

test('keeps the search server\'s order (nearest you first), drops duplicates and nameless results', () => {
  const r = parseResults({ features: [
    feature({ name: 'Mall', city: 'Hat Yai', countrycode: 'TH' }),
    feature({ name: 'Mall', city: 'Johor Bahru', countrycode: 'MY' }),
    feature({ name: 'Mall', city: 'Johor Bahru', countrycode: 'MY' }),
    feature({ countrycode: 'MY' }),
  ] });
  assert.deepEqual(r.map((p) => [p.detail, p.country]), [['Hat Yai', 'TH'], ['Johor Bahru', 'MY']]);
});

test('understands pasted coordinates', () => {
  assert.deepEqual(
    [parseCoordinates('3.1579, 101.7116').lat, parseCoordinates('3.1579 101.7116').lng],
    [3.1579, 101.7116],
  );
  assert.equal(parseCoordinates('Jalan 14, 2'), null);
  assert.equal(parseCoordinates('KLCC'), null);
  assert.equal(parseCoordinates('95.0, 101.0'), null);
});

test('asks for places anywhere in the world: near you, and the same worldwide in English', async () => {
  const urls = [];
  const fetchImpl = async (u) => { urls.push(new URL(u)); return new Response(JSON.stringify({ features: [] })); };
  await searchPlaces('KLCC', { near: { lat: 2.7258, lng: 101.9378 }, fetchImpl });
  assert.equal(urls.length, 2);
  const [near, wide] = urls;
  assert.deepEqual([near.searchParams.get('q'), wide.searchParams.get('q')], ['KLCC', 'KLCC']);
  assert.equal(near.searchParams.get('bbox'), null, 'not only Malaysia');
  assert.equal(wide.searchParams.get('bbox'), null);
  assert.equal(near.searchParams.get('lat'), '2.7258');
  assert.equal(near.searchParams.get('lon'), '101.9378');
  assert.equal(near.searchParams.get('lang'), null, 'names here as they are written here');
  assert.equal(wide.searchParams.get('lat'), null);
  assert.equal(wide.searchParams.get('lang'), 'en');
  // The worldwide one failing is no failure.
  const r = await searchPlaces('KLCC', { fetchImpl: async (u) => (new URL(u).searchParams.get('lang') ? new Response('', { status: 503 }) : new Response(JSON.stringify({ features: [feature({ name: 'Suria KLCC', countrycode: 'MY' })] }))) });
  assert.deepEqual(r.map((p) => p.name), ['Suria KLCC']);
});

test('a city far away comes first; abroad, names in English; here, as written here', () => {
  const at = (name, country, osm, kind = []) => ({ name, detail: '', lng: 100, lat: 7, country, osm, kind });
  // "Bangkok" from Kuala Lumpur: a restaurant down the road, and the city.
  const near = [at('Bangkok House', 'MY', 'N1'), at('กรุงเทพมหานคร', 'TH', 'R2', ['city'])];
  const wide = [at('Bangkok', 'TH', 'R2', ['city']), at('Bangkok House', 'MY', 'N1')];
  assert.deepEqual(mergeSearch(near, wide, 'Bangkok').map((p) => p.name), ['Bangkok', 'Bangkok House']);
  // Hat Yai: the same place, its English name.
  assert.deepEqual(mergeSearch([at('หาดใหญ่', 'TH', 'R3', ['city'])], [at('Hat Yai', 'TH', 'R3', ['city'])], 'hat yai').map((p) => p.name), ['Hat Yai']);
  // "Masjid Negara" stays Masjid Negara, not "National Mosque".
  assert.deepEqual(mergeSearch([at('Masjid Negara', 'MY', 'W4')], [at('National Mosque', 'MY', 'W4')], 'Masjid Negara').map((p) => p.name), ['Masjid Negara']);
  // "Penang": the island first, by its name here.
  assert.deepEqual(mergeSearch([at('Penang Chendol', 'MY', 'N8'), at('Pulau Pinang', 'MY', 'R9', ['island'])], [at('Penang Island', 'MY', 'R9', ['island'])], 'Penang').map((p) => p.name), ['Pulau Pinang', 'Penang Chendol']);
  // "Tesco": the ones nearby first; a shop abroad isn't put above them.
  const tesco = mergeSearch([at('Tesco', 'MY', 'N5'), at('Tesco', 'MY', 'N6')], [at('Tesco', 'TH', 'N7', ['supermarket'])], 'Tesco');
  assert.deepEqual(tesco.map((p) => p.osm), ['N5', 'N6']);
});

test('pasted coordinates need no network', async () => {
  const r = await searchPlaces('3.1,101.7', { fetchImpl: async () => { throw new Error('should not fetch'); } });
  assert.equal(r[0].lat, 3.1);
});

test('failed search reports failure', async () => {
  await assert.rejects(searchPlaces('x', { fetchImpl: async () => new Response('', { status: 500 }) }));
});

test('a pressed point keeps its exact position with the nearby name', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ features: [feature({ name: 'Taman Melati', countrycode: 'MY' }, [101.70001, 3.15001])] }));
  const p = await reversePlace(101.7, 3.15, { fetchImpl });
  assert.equal(p.name, 'Taman Melati');
  assert.equal(p.lng, 101.7);
  assert.equal(await reversePlace(101.7, 3.15, { fetchImpl: async () => new Response('{"features":[]}') }), null);
});
