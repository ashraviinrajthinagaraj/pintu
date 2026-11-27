import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACKING, ticksFor, withTick } from '../js/packing.js';
import { LockTurns, TURN_TAG, roughMetres } from '../js/lockturn.js';
import { backupName, backupText, restoreBackup } from '../js/move.js';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('what to take: ticks kept for the day and the list, and only its own items', () => {
  const now = Date.parse('2026-11-27T08:00:00+08:00');
  let kept = withTick(null, 'beach', 'sun', true, now);
  kept = withTick(kept, 'beach', 'towel', true, now);
  kept = withTick(kept, 'beach', 'sun', false, now);
  assert.deepEqual(ticksFor(kept, 'beach', now), ['towel']);
  assert.deepEqual(ticksFor(kept, 'hike', now), [], 'another list starts empty');
  assert.deepEqual(ticksFor(kept, 'beach', now + 86400e3), [], 'a new day starts empty');
  assert.deepEqual(ticksFor({ ...kept, ticks: ['towel', 'surfboard'] }, 'beach', now), ['towel']);
  assert.ok(PACKING.hike.includes('torch') && PACKING.hike.includes('trash'));
});

test('the lock screen: rough distances, the latest turn shown when the wait is over, and taken away', async () => {
  assert.equal(roughMetres(12), 50);
  assert.equal(roughMetres(437), 450);
  assert.equal(roughMetres(2740), 2500);
  const shown = [];
  let closed = 0;
  const reg = {
    showNotification: async (title, o) => { shown.push({ title, ...o }); },
    getNotifications: async ({ tag }) => (tag === TURN_TAG ? [{ close: () => { closed++; } }] : []),
  };
  globalThis.Notification = { permission: 'granted' };
  const lock = new LockTurns({ reg: Promise.resolve(reg) });
  assert.equal(await lock.show({ title: 'Belok kanan', body: '300 m' }), true);
  assert.equal(await lock.show({ title: 'Belok kanan', body: '300 m' }), false, 'the same again: nothing');
  await lock.show({ title: 'Belok kanan', body: '250 m' });
  await lock.show({ title: 'Belok kanan', body: '200 m' });
  assert.equal(shown.length, 1, 'too soon');
  await new Promise((r) => setTimeout(r, 3200));
  assert.equal(shown.length, 2);
  assert.equal(shown[1].body, '200 m', 'the latest, not the one in between');
  assert.equal(shown[1].tag, TURN_TAG);
  assert.equal(shown[1].silent, true);
  await lock.clear();
  assert.equal(closed, 1);
  delete globalThis.Notification;
});

test('the lock screen in the Android app: one notification that stays, changed in place, then cancelled', async () => {
  const calls = [];
  const app = {
    requestPermissions: async () => ({ display: 'granted' }),
    createChannel: async (c) => calls.push(['channel', c.id, c.importance]),
    schedule: async ({ notifications: [n] }) => calls.push(['show', n.id, n.title, n.ongoing]),
    cancel: async ({ notifications: [n] }) => calls.push(['cancel', n.id]),
  };
  const lock = new LockTurns({ app });
  await lock.show({ title: 'Belok kiri', body: '1 km' });
  await lock.clear();
  assert.deepEqual(calls, [['channel', 'turns', 2], ['show', 7041, 'Belok kiri', true], ['cancel', 7041]]);
});

test('a backup file: everything worth keeping, not what belongs to the phone, and opened again', () => {
  const from = memory({ 'pintu.saved': JSON.stringify({ home: { name: 'Rumah' } }), 'pintu.device': '"abc"', 'pintu.settings': JSON.stringify({ lang: 'en' }), other: 'x' });
  const text = backupText(from, Date.parse('2026-11-27T08:00:00Z'));
  const body = JSON.parse(text);
  assert.deepEqual(Object.keys(body.keys).sort(), ['saved', 'settings']);
  assert.equal(backupName(Date.parse('2026-11-27T08:00:00Z')), 'pintu-2026-11-27.json');
  const to = memory({ 'pintu.settings': JSON.stringify({ lang: 'ms' }), 'pintu.trips': '[]' });
  assert.equal(restoreBackup(text, to).count, 2);
  assert.equal(JSON.parse(to.getItem('pintu.settings')).lang, 'en', 'the file wins');
  assert.equal(to.getItem('pintu.trips'), '[]', 'what only this phone had stays');
  assert.throws(() => restoreBackup('{"hello":1}', to), (e) => e.code === 'notBackup');
  assert.throws(() => restoreBackup('not json', to), (e) => e.code === 'notBackup');
});

test('spot the state plates: sixteen, ticked and unticked, kept for the day', async () => {
  const { PLATES, platesFound, withPlate } = await import('../js/plates.js');
  assert.equal(PLATES.length, 16);
  assert.equal(new Set(PLATES.map((p) => p.id)).size, 16);
  assert.equal(PLATES.find((p) => p.id === 'kl').letters, 'W · V');
  const now = Date.parse('2026-11-27T08:00:00+08:00');
  let kept = withPlate(null, 'johor', now);
  kept = withPlate(kept, 'sabah', now);
  kept = withPlate(kept, 'johor', now);
  assert.deepEqual(platesFound(kept, now), ['sabah']);
  assert.deepEqual(platesFound(kept, now + 86400e3), [], 'a new day, a new game');
  assert.deepEqual(platesFound({ ...kept, found: ['sabah', 'atlantis'] }, now), ['sabah']);
});
