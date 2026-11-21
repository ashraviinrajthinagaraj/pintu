// Street-level photos of a place, asked of Mapillary through Pintu's server.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/worker.js';
import { pickPhotos, photosCheck, photosUrl, placeOf } from '../server/photos.js';
import { forgetCounts } from '../server/tomtom.js';

const PINTU = 'https://ashraviinrajthinagaraj.github.io';
const HOME = 'https://pintu.example.workers.dev';
const KLCC = [101.7123, 3.1579];
const NOW = Date.parse('2026-11-21T12:00:00Z');

// A photo `m` metres east (or west, negative) of KLCC, pointing `angle` degrees.
function photo(id, m, angle, { years = 1, pano = false, user = 'someone' } = {}) {
  const lng = KLCC[0] + m / (111320 * Math.cos((KLCC[1] * Math.PI) / 180));
  return {
    id, thumb_256_url: `https://scontent.example/${id}-256.jpg`, thumb_1024_url: `https://scontent.example/${id}-1024.jpg`,
    captured_at: NOW - years * 365 * 86400000, compass_angle: angle, computed_geometry: { type: 'Point', coordinates: [lng, KLCC[1]] },
    is_pano: pano, creator: { username: user },
  };
}

test('only a real place is asked about, within about 65 m of it', () => {
  assert.deepEqual(placeOf(new URLSearchParams('lat=3.1579&lng=101.7123')), KLCC);
  assert.equal(placeOf(new URLSearchParams('lat=abc&lng=101')), null);
  assert.equal(placeOf(new URLSearchParams('lat=91&lng=101')), null);
  const u = photosUrl(KLCC, 'MLY|secret');
  assert.equal(u.origin + u.pathname, 'https://graph.mapillary.com/images');
  assert.equal(u.searchParams.get('bbox'), '101.711700,3.157300,101.712900,3.158500');
  assert.match(u.searchParams.get('fields'), /thumb_1024_url/);
});

test('the best few: close, looking at the place, recent, and not two from one spot', () => {
  const data = [
    photo('far', 60, 270),
    photo('near-east-looking-west', 20, 270),
    photo('near-east-looking-away', 20, 90),   // its back to the place
    photo('same-spot', 21, 268),
    photo('west-looking-east', -25, 90, { years: 6 }),
    photo('pano', -40, 0, { pano: true, user: 'ali' }),
    { id: 'broken', computed_geometry: { coordinates: [101.7, 3.1] } },
  ];
  const got = pickPhotos(data, KLCC, NOW);
  // A six-year-old photo comes after a recent one a little further away.
  assert.deepEqual(got.map((p) => p.id), ['near-east-looking-west', 'pano', 'far', 'west-looking-east']);
  assert.deepEqual(Object.keys(got[0]).sort(), ['at', 'by', 'id', 'lat', 'lng', 'pano', 'small', 'thumb']);
  assert.equal(got[1].by, 'ali');
  assert.equal(got[1].pano, true);
  assert.deepEqual(pickPhotos([], KLCC), []);
  assert.deepEqual(pickPhotos(undefined, KLCC), []);
});

const ask = (path, env, { origin = PINTU, ip = '5.6.7.8' } = {}) => worker.fetch(new Request(`${HOME}${path}`, { headers: { ...(origin ? { origin } : {}), 'cf-connecting-ip': ip } }), env, { waitUntil() {} });

test('/photos: asks Mapillary with the key the phone never sees, and answers with the best few', async () => {
  forgetCounts();
  const asked = [];
  globalThis.fetch = async (url) => { asked.push(String(url)); return new Response(JSON.stringify({ data: [photo('a', 10, 270)] })); };
  const res = await ask('/photos?lat=3.1579&lng=101.7123', { MAPILLARY_TOKEN: 'MLY|secret' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.photos.length, 1);
  assert.equal(JSON.stringify(body).includes('secret'), false);
  assert.match(asked[0], /access_token=MLY%7Csecret/);
  // No key yet: said plainly, nothing asked.
  const none = await ask('/photos?lat=3.1579&lng=101.7123', {});
  assert.equal(none.status, 503);
  assert.deepEqual(await none.json(), { error: 'no key' });
  // A key Mapillary refuses.
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  assert.deepEqual(await (await ask('/photos?lat=3.1579&lng=101.7123', { MAPILLARY_TOKEN: 'bad' })).json(), { error: 'key refused' });
  // Another site can't use it.
  assert.equal((await ask('/photos?lat=3.1579&lng=101.7123', { MAPILLARY_TOKEN: 'x' }, { origin: 'https://evil.example' })).status, 403);
  forgetCounts();
});

test('/photos?check=1 says whether the key works', async () => {
  assert.match(await (await photosCheck({})).text(), /no Mapillary key yet/);
  const ok = await photosCheck({ MAPILLARY_TOKEN: 'MLY|x' }, { fetchImpl: async () => new Response(JSON.stringify({ data: [{}, {}] })) });
  assert.equal(await ok.text(), 'Photos: working. Merdeka Square has 2 photo(s) nearby.');
  const refused = await photosCheck({ MAPILLARY_TOKEN: 'x' }, { fetchImpl: async () => new Response('', { status: 401 }) });
  assert.match(await refused.text(), /refused the key/);
});
