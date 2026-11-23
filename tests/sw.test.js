// The service worker's own copies of what lives elsewhere, kept in step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CONFIG } from '../js/config.js';

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('every script is kept for opening without signal', () => {
  const listed = new Set([...sw.matchAll(/'(js\/[^']+\.js)'/g)].map((m) => m[1]));
  const files = [
    ...readdirSync(new URL('../js/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
    ...readdirSync(new URL('../js/cast/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `js/cast/${f}`),
  ];
  assert.deepEqual(files.filter((f) => !listed.has(f)), []);
});

test('the version matches the app\'s, so updates reach phones', () => {
  assert.equal(sw.match(/const VERSION = 'pintu-([^']+)'/)[1], CONFIG.version);
});

test('notifications ask the same server the app uses', () => {
  assert.equal(sw.match(/const SERVER = '([^']+)'/)[1], CONFIG.server);
});

test('a notification only ever opens Pintu itself: work, the car, a hike someone shared, or a crash alert', async () => {
  const listeners = {};
  const opened = [];
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    location: { origin: 'https://ashraviinrajthinagaraj.github.io' },
    clients: { claim: async () => {}, matchAll: async () => [], openWindow: async (u) => { opened.push(u); } },
    skipWaiting: () => {},
    registration: { scope: 'https://ashraviinrajthinagaraj.github.io/pintu/' },
  };
  const context = vm.createContext({ self, caches: {}, Response, Request, URL, console, setTimeout, clearTimeout, location: self.location, fetch: async () => new Response('') });
  context.addEventListener = self.addEventListener;
  vm.runInContext(sw, context);
  const click = async (url) => {
    let done;
    listeners.notificationclick({ notification: { data: { url }, close() {} }, waitUntil: (p) => { done = p; } });
    await done;
    return opened.at(-1);
  };
  assert.equal(await click('./?go=car'), 'https://ashraviinrajthinagaraj.github.io/pintu/?go=car');
  assert.equal(await click('./?hike=abcdefghjk'), 'https://ashraviinrajthinagaraj.github.io/pintu/?hike=abcdefghjk');
  assert.equal(await click('./?guard=abcdefghjk'), 'https://ashraviinrajthinagaraj.github.io/pintu/?guard=abcdefghjk');
  // Anything else that came with the message: work, on Pintu's own page.
  for (const bad of ['https://evil.example/', './?hike=abc', './?hike=abcdefghjk&x=1', '//evil.example/?hike=abcdefghjk', './?guard=abc', './?guardx=abcdefghjk']) {
    assert.equal(await click(bad), 'https://ashraviinrajthinagaraj.github.io/pintu/?go=work', bad);
  }
});

// The service worker itself, run with a pretend browser around it.
import vm from 'node:vm';
import { AREAS, areaKey } from '../js/areas.js';
import { fakeCaches } from './helpers/fake-caches.js';

function runWorker({ online }) {
  const listeners = {};
  const caches = fakeCaches();
  const fetched = [];
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    location: { origin: 'https://ashraviinrajthinagaraj.github.io' },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    registration: {},
  };
  const context = vm.createContext({
    self, caches, Response, Request, URL, console, setTimeout, clearTimeout,
    location: self.location,
    fetch: async (r) => {
      fetched.push(typeof r === 'string' ? r : r.url);
      if (!online) throw new TypeError('Failed to fetch');
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    },
  });
  context.addEventListener = self.addEventListener;
  vm.runInContext(sw, context);
  const ask = async (url) => {
    let answer;
    listeners.fetch({ request: new Request(url), respondWith: (p) => { answer = p; } });
    return answer;
  };
  return { caches, ask, fetched };
}

test('a saved area is used with no signal, even after OpenFreeMap moves its data date on', async () => {
  assert.equal(sw.match(/const AREAS = '([^']+)'/)[1], AREAS, 'the same store as js/areas.js');
  const { caches, ask, fetched } = runWorker({ online: false });
  const saved = new Response(new Uint8Array([9, 9]), { headers: { 'content-type': 'application/x-protobuf' } });
  await (await caches.open(AREAS)).put(areaKey({ z: 14, x: 13030, y: 7940 }), saved);
  const res = await ask('https://tiles.openfreemap.org/planet/20260301_000000_pt/14/13030/7940.pbf');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [9, 9]);
  assert.deepEqual(fetched, [], 'not even tried on the network');
  // A piece not saved, with no signal: the failure comes through as before.
  await assert.rejects(ask('https://tiles.openfreemap.org/planet/20260301_000000_pt/14/1/1.pbf'), /Failed to fetch/);
});

test('the ground\'s height for a saved hike is used with no signal', async () => {
  const { caches, ask, fetched } = runWorker({ online: false });
  const url = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/6410/4024.png';
  await (await caches.open(AREAS)).put(url, new Response(new Uint8Array([7]), { headers: { 'content-type': 'image/png' } }));
  const res = await ask(url);
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [7]);
  assert.deepEqual(fetched, []);
  // Not saved: the network, as ever.
  await assert.rejects(ask('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/1/1.png'), /Failed to fetch/);
});

test('a piece of map not saved anywhere is fetched and kept as before', async () => {
  const { caches, ask, fetched } = runWorker({ online: true });
  const url = 'https://tiles.openfreemap.org/planet/20260301_000000_pt/14/2/2.pbf';
  const res = await ask(url);
  assert.equal(res.status, 200);
  assert.deepEqual(fetched, [url]);
  assert.ok(await (await caches.open('pintu-tiles-1')).match(url));
});
