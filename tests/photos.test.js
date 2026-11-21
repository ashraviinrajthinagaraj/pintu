// The phone's side of street photos: asking Pintu's server, and making sense of the answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPhotos, photoKey, photoPage } from '../js/photos.js';

const SERVER = 'https://pintu.example.workers.dev';
const good = { id: '123', small: 'https://scontent.example/a-256.jpg', thumb: 'https://scontent.example/a-1024.jpg', at: 1700000000000, by: 'ali' };
const answer = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });

test('asks the server about the place, to about a metre, and keeps only usable photos', async () => {
  let asked;
  const got = await fetchPhotos({
    server: SERVER, lat: 3.157912345, lng: 101.712345678,
    fetchImpl: async (url) => { asked = new URL(url); return new Response(JSON.stringify({ photos: [good, { id: 'x', small: 'http://insecure', thumb: 'https://ok' }, null] })); },
  });
  assert.equal(asked.origin + asked.pathname, `${SERVER}/photos`);
  assert.equal(asked.searchParams.get('lat'), '3.15791');
  assert.equal(asked.searchParams.get('lng'), '101.71235');
  assert.deepEqual(got, [good]);
  assert.equal(photoKey({ lat: 3.157912345, lng: 101.712345678 }), '3.15791,101.71235');
});

test('says why there are none: no key on the server, no signal, or a bad answer', async () => {
  const code = (p) => p.then(() => 'none', (e) => e.code);
  assert.equal(await code(fetchPhotos({ server: SERVER, lat: 3, lng: 101, fetchImpl: answer({ error: 'no key' }, 503) })), 'nokey');
  assert.equal(await code(fetchPhotos({ server: SERVER, lat: 3, lng: 101, fetchImpl: answer({ error: 'key refused' }, 503) })), 'nokey');
  assert.equal(await code(fetchPhotos({ server: SERVER, lat: 3, lng: 101, fetchImpl: async () => { throw new TypeError('offline'); } })), 'offline');
  assert.equal(await code(fetchPhotos({ server: SERVER, lat: 3, lng: 101, fetchImpl: answer({ error: 'unavailable' }, 502) })), 'unavailable');
  assert.equal(await code(fetchPhotos({ server: SERVER, lat: 3, lng: 101, fetchImpl: answer({ nothing: true }) })), 'unavailable');
  assert.equal(await code(fetchPhotos({ server: '', lat: 3, lng: 101 })), 'unavailable');
});

test('each photo can be opened on Mapillary', () => {
  assert.equal(photoPage({ id: '123' }), 'https://www.mapillary.com/app/?pKey=123&focus=photo');
});
