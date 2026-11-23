// Moving to another phone: everything locked with a code made on the phone, kept
// by the hub under a fingerprint of the code, and opened again elsewhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Hub, MOVE_KEEP_MS, MOVES_MAX } from '../server/hub.js';
import { CONFIG } from '../js/config.js';
import { fingerprint, gather, lock, makeMove, MOVE_MAX, MoveError, readCode, showCode, STAYS, takeMove, unlock } from '../js/move.js';

class Shelf {
  constructor(o = {}) { this.m = new Map(Object.entries(o)); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
}

function hubOn(clock) {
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
  const hub = new Hub({ storage: { sql } }, {}, { clock: () => clock.now });
  const seen = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    seen.push({ path: u.pathname, body: init.body || '' });
    return hub.fetch(new Request(`https://hub${u.pathname}${u.search}`, { method: init.method || 'GET', body: init.body }));
  };
  return { hub, fetchImpl, seen };
}

const PHONE = () => new Shelf({
  'pintu.saved': JSON.stringify({ home: { name: 'Rumah', lat: 3.1, lng: 101.6 } }),
  'pintu.settings': JSON.stringify({ lang: 'ms', muted: false }),
  'pintu.recents': JSON.stringify([{ name: 'Suria KLCC', lat: 3.158, lng: 101.712 }]),
  'pintu.device': JSON.stringify('abcdefghjkmnpqrs'),
  'pintu.commuteId': JSON.stringify({ id: 'x', key: 'y' }),
  'pintu.trip': JSON.stringify({ dest: { name: 'KLCC' } }),
  'pintu.areas': JSON.stringify([{ id: 'a1' }]),
  'other.app': 'not ours',
});

test('what goes: everything Pintu keeps, but not what belongs to this phone alone', () => {
  const keys = gather(PHONE());
  assert.deepEqual(Object.keys(keys).sort(), ['recents', 'saved', 'settings']);
  assert.equal(keys.saved, PHONE().getItem('pintu.saved'), 'as stored');
  for (const k of ['device', 'commuteId', 'trip', 'areas', 'hikeShare', 'share', 'convoy', 'parkingRemind']) assert.ok(STAYS.has(k), k);
});

test('codes: shown in fours, read however typed', () => {
  assert.equal(showCode('abcdefghjkmn'), 'ABCD-EFGH-JKMN');
  assert.equal(readCode(' abcd efgh-JKMN '), 'abcdefghjkmn');
  assert.equal(readCode('ABCD-EFGH-JKM'), null, 'too short');
  assert.equal(readCode('ABCD-EFGH-JKM0'), null, 'not a letter a code uses');
  assert.equal(readCode(''), null);
});

test('locked so only the code opens it, and the hub finds it by a fingerprint that is not the code', async () => {
  const keys = { saved: '{"home":1}' };
  const data = await lock('abcdefghjkmn', keys, 5);
  assert.match(data, /^[A-Za-z0-9+/]+=*$/);
  assert.equal(data.includes('home'), false);
  assert.deepEqual(await unlock('abcdefghjkmn', data), { v: 1, app: 'pintu', at: 5, keys });
  await assert.rejects(unlock('abcdefghjkmp', data));
  const id = await fingerprint('abcdefghjkmn');
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.notEqual(id, await fingerprint('abcdefghjkmp'));
  assert.equal(id.includes('abcdefghjkmn'), false);
});

test('a move from one phone to another, through the hub', async () => {
  const clock = { now: Date.parse('2026-11-22T04:00:00Z') };
  const { fetchImpl, seen, hub } = hubOn(clock);
  const server = CONFIG.server;
  CONFIG.server = 'https://hub.example';
  try {
    const { code, until } = await makeMove({ storage: PHONE(), now: clock.now, fetchImpl });
    assert.equal(code.length, 12);
    assert.equal(until, clock.now + MOVE_KEEP_MS);
    assert.equal(seen[0].path, '/move/put');
    assert.equal(seen[0].body.includes(code), false, 'the code never leaves the phone');
    assert.equal(seen[0].body.includes('Rumah'), false, 'nor anything unlocked');

    // The new phone already has a setting of its own, and something the old one hadn't.
    const fresh = new Shelf({ 'pintu.settings': JSON.stringify({ lang: 'en' }), 'pintu.looks': '{"car":{}}' });
    const got = await takeMove(code, { storage: fresh, fetchImpl });
    assert.equal(got.count, 3);
    assert.deepEqual(JSON.parse(fresh.getItem('pintu.saved')).home.name, 'Rumah');
    assert.deepEqual(JSON.parse(fresh.getItem('pintu.settings')), { lang: 'ms', muted: false }, "the old phone's wins");
    assert.equal(fresh.getItem('pintu.looks'), '{"car":{}}', 'kept');
    assert.equal(fresh.getItem('pintu.device'), null);

    // Mistyped, and too old.
    await assert.rejects(takeMove('abcdefghjkmn', { storage: new Shelf(), fetchImpl }), (e) => e instanceof MoveError && e.code === 'notFound');
    clock.now += MOVE_KEEP_MS + 1000;
    await assert.rejects(takeMove(code, { storage: new Shelf(), fetchImpl }), (e) => e.code === 'notFound');
    await hub.cron();

    // No server: said plainly.
    await assert.rejects(makeMove({ storage: PHONE(), fetchImpl: async () => { throw new TypeError('offline'); } }), (e) => e.code === 'offline');
    await assert.rejects(takeMove(code, { storage: new Shelf(), fetchImpl: async () => { throw new TypeError('offline'); } }), (e) => e.code === 'offline');
  } finally {
    CONFIG.server = server;
  }
});

test('the hub takes only a locked copy under a fingerprint, never over another, and not without end', async () => {
  const clock = { now: Date.parse('2026-11-22T04:00:00Z') };
  const { hub } = hubOn(clock);
  const put = (body) => hub.fetch(new Request('https://hub/move/put', { method: 'POST', body: JSON.stringify(body) }));
  const id = 'a'.repeat(32);
  const data = 'QUJD'.repeat(20);
  assert.equal((await put({ id, data })).status, 200);
  assert.equal((await put({ id, data })).status, 409, 'never over another');
  for (const bad of [{ id: 'xyz', data }, { id: 'A'.repeat(32), data }, { id: 'b'.repeat(32), data: 'short' }, { id: 'b'.repeat(32), data: '<script>'.repeat(10) }, { id: 'b'.repeat(32), data: 'Q'.repeat(500001) }]) {
    assert.equal((await put(bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  const got = await (await hub.fetch(new Request(`https://hub/move?id=${id}`))).json();
  assert.deepEqual(got, { data, made: clock.now });
  assert.equal((await hub.fetch(new Request('https://hub/move?id=nope'))).status, 400);
  for (let i = 1; i < MOVES_MAX; i++) await put({ id: i.toString(16).padStart(32, '0'), data });
  assert.equal((await put({ id: 'c'.repeat(32), data })).status, 503, 'only so many waiting at once');
  clock.now += MOVE_KEEP_MS + 1;
  await hub.cron();
  assert.equal((await put({ id: 'c'.repeat(32), data })).status, 200, 'room again once old ones are gone');
});

test("through Pintu's server: a move may be bigger than anything else sent to the hub", async () => {
  const { default: worker } = await import('../server/worker.js');
  const { forgetCounts } = await import('../server/tomtom.js');
  forgetCounts();
  const clock = { now: Date.now() };
  const { hub } = hubOn(clock);
  const env = { HUB: { idFromName: (n) => n, get: () => ({ fetch: (req) => hub.fetch(req) }) } };
  const send = (path, body) => worker.fetch(new Request(`https://pintu.example.workers.dev${path}`, {
    method: 'POST', headers: { origin: 'https://ashraviinrajthinagaraj.github.io', 'cf-connecting-ip': '5.6.7.8', 'content-type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body),
  }), env);
  const big = 'QUJD'.repeat(25000);
  const res = await send('/move/put', { id: 'd'.repeat(32), data: big });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://ashraviinrajthinagaraj.github.io');
  assert.equal((await send('/share/start', { name: big })).status, 413, 'the rest stay small');
  assert.equal((await send('/move/put', { id: 'e'.repeat(32), data: 'Q'.repeat(530000) })).status, 413);
  const back = await worker.fetch(new Request(`https://pintu.example.workers.dev/move?id=${'d'.repeat(32)}`, { headers: { origin: 'https://ashraviinrajthinagaraj.github.io', 'cf-connecting-ip': '5.6.7.8' } }), env);
  assert.equal((await back.json()).data, big);
  forgetCounts();
});

test('a full year of trips is squeezed before it is locked, well inside what the hub takes', async () => {
  const trips = Array.from({ length: 2500 }, (_, i) => ({ at: 1767225600000 + i * 3600e3, km: 12.4, s: 1260, slow: 300, cost: 3.1, mode: 'car', to: i % 3 ? 'Pejabat' : 'Rumah', e: [101.712, 3.158], st: ['Selangor', 'Kuala Lumpur'], tw: 'Petaling Jaya', w: false, from: '' }));
  const keys = { trips: JSON.stringify(trips) };
  assert.ok(keys.trips.length > MOVE_MAX * 0.6);
  const data = await lock('abcdefghjkmn', keys);
  assert.ok(data.length < MOVE_MAX / 4, `${data.length}`);
  assert.equal((await unlock('abcdefghjkmn', data)).keys.trips, keys.trips);
});
