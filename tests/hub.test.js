// The shared hub: live trips, road reports, convoys and morning alerts, run here
// on an in-memory SQLite database in place of Cloudflare's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  CONVOY_MAX, CONVOY_MS, Hub, MEMBER_STALE_MS, REPORTS_PER_HOUR, REPORT_LIFE_MIN, SHARE_AFTER_MS, SHARE_QUIET_MS, TESTS_PER_DAY,
  PARKING_WARN_MS, cleanPos, cleanSubscription, commuteDue, commuteMessage, leaveMessage, localNow, parkingMessage, vapidHeader, vapidKeys,
  ROOM_MEMBERS_MAX, ROOM_MS, SAID_SHOWN_MS, weekOf,
} from '../server/hub.js';

function fakeState() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    storage: {
      sql: {
        exec(q, ...args) {
          if (!args.length && q.trim().split(';').filter((x) => x.trim()).length > 1) { db.exec(q); return []; }
          const st = db.prepare(q);
          if (/^\s*SELECT/i.test(q)) return st.all(...args).map((r) => ({ ...r }));
          st.run(...args);
          return [];
        },
      },
    },
  };
}

function hub({ env = {}, fetchImpl } = {}) {
  let now = Date.parse('2026-11-09T00:00:00Z'); // 8 am in Malaysia, a Monday
  const pushes = [];
  const fetched = [];
  const h = new Hub(fakeState(), env, {
    clock: () => now,
    fetchImpl: fetchImpl || (async (url, init) => {
      fetched.push(String(url));
      if (String(url).startsWith('https://api.tomtom.com/')) return new Response(JSON.stringify({ routes: [{ summary: { travelTimeInSeconds: 2700, historicTrafficTravelTimeInSeconds: 1800 } }] }));
      pushes.push({ url: String(url), init });
      return new Response(null, { status: 201 });
    }),
  });
  const call = async (path, body) => {
    const res = await h.fetch(new Request(`https://hub${path}`, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  return { h, call, pushes, fetched, tick: (ms) => { now += ms; }, now: () => now };
}

test('a copy of the hub follows a map link from wherever it is, and only map links', async () => {
  const fetched = [];
  const { call } = hub({
    fetchImpl: async (url) => {
      fetched.push(String(url));
      return new Response(null, { status: 302, headers: { location: 'https://www.google.com/maps/place/Suria+KLCC/data=!3d3.1579!4d101.7116' } });
    },
  });
  const found = await call(`/follow?u=${encodeURIComponent('https://maps.app.goo.gl/e5Pw7')}`);
  assert.equal(found.status, 200);
  assert.equal(found.body.lat, 3.1579);
  assert.equal(found.body.name, 'Suria KLCC');
  assert.deepEqual(found.body.trail, ['302 maps.app.goo.gl/e5Pw7']);
  assert.deepEqual(fetched, ['https://maps.app.goo.gl/e5Pw7']);
  assert.equal((await call(`/follow?u=${encodeURIComponent('https://evil.example/x')}`)).status, 400);
  assert.equal(fetched.length, 1);
});

const POS = { lng: 101.7123, lat: 3.1579, heading: 90, speed: 12 };
const DEST = { name: 'Rumah <b>Mak</b>', lng: 101.75, lat: 3.2 };
const DEVICE = 'abcdefghjkmnpqrs';
const DEVICE2 = 'bbcdefghjkmnpqrs';
const DEVICE3 = 'cbcdefghjkmnpqrs';

test('a shared trip: started, followed, ended, then gone', async () => {
  const { call, tick } = hub();
  const start = await call('/share/start', { name: 'Ali', dest: DEST, pos: POS, eta: Date.parse('2026-11-09T00:30:00Z'), remaining: 9000 });
  assert.equal(start.status, 200);
  const { id, key } = start.body;
  assert.match(id, /^[a-z2-9]{10}$/);
  assert.equal(key.length, 22);

  let seen = await call(`/share?id=${id}`);
  assert.equal(seen.body.name, 'Ali');
  assert.equal(seen.body.dest.name, 'Rumah Mak', 'no markup kept');
  assert.deepEqual(seen.body.pos, { lng: 101.7123, lat: 3.1579, heading: 90, speed: 12 });
  assert.equal(seen.body.ended, false);

  assert.equal((await call('/share/update', { id, key: 'x'.repeat(22), pos: POS })).status, 404, 'only the sharer moves it');
  tick(10e3);
  const moved = await call('/share/update', { id, key, pos: { ...POS, lng: 101.72 }, remaining: 8000 });
  assert.equal(moved.body.watched, true, 'someone looked in the last minute');
  seen = await call(`/share?id=${id}`);
  assert.equal(seen.body.pos.lng, 101.72);
  assert.equal(seen.body.remaining, 8000);

  await call('/share/end', { id, key, arrived: true });
  seen = await call(`/share?id=${id}`);
  assert.equal(seen.body.ended, true);
  assert.equal(seen.body.arrived, true);
  assert.equal((await call('/share/update', { id, key, pos: POS })).status, 410);
  tick(SHARE_AFTER_MS + 1000);
  assert.equal((await call(`/share?id=${id}`)).status, 404);
  assert.equal((await call('/share?id=../../etc')).status, 404);
});

test('a shared trip that stops hearing from the phone says it has ended', async () => {
  const { call, tick } = hub();
  const { id } = (await call('/share/start', { name: 'Ali', dest: DEST, pos: POS })).body;
  tick(SHARE_QUIET_MS + 1000);
  const seen = await call(`/share?id=${id}`);
  assert.equal(seen.body.ended, true);
  assert.equal(seen.body.arrived, false);
});

test('only sensible positions are kept', () => {
  assert.equal(cleanPos({ lng: 200, lat: 3 }), null);
  assert.equal(cleanPos({ lng: '101', lat: 3 }), null);
  assert.deepEqual(cleanPos({ lng: 101.1234567, lat: 3.1, heading: 400, speed: -1 }), { lng: 101.123457, lat: 3.1, heading: null, speed: null });
});

test('road reports: added, seen nearby, confirmed, and cleared', async () => {
  const { call, tick } = hub();
  const one = await call('/reports/add', { kind: 'police', lng: 101.7, lat: 3.15, heading: 45, device: DEVICE });
  assert.equal(one.status, 200);
  // The same thing a little further on is the same report.
  const again = await call('/reports/add', { kind: 'police', lng: 101.7005, lat: 3.15, device: DEVICE2 });
  assert.equal(again.body.id, one.body.id);
  assert.equal(again.body.again, true);
  await call('/reports/add', { kind: 'jam', lng: 101.71, lat: 3.16, device: DEVICE });
  await call('/reports/add', { kind: 'hazard', lng: 103.5, lat: 1.5, device: DEVICE });

  let list = (await call('/reports?bbox=101.6,3.1,101.8,3.2')).body.reports;
  assert.deepEqual(list.map((r) => r.kind).sort(), ['jam', 'police']);
  assert.equal(list.find((r) => r.kind === 'police').up, 2);
  assert.equal((await call('/reports?bbox=100,1,104,5')).status, 400, 'too big an area');
  assert.equal((await call('/reports/add', { kind: 'aliens', lng: 101.7, lat: 3.15, device: DEVICE })).status, 400);

  // "Still there" keeps it going; two people saying it's gone clear it.
  const police = one.body.id;
  tick((REPORT_LIFE_MIN.police - 5) * 60e3);
  await call('/reports/vote', { id: police, still: true, device: DEVICE3 });
  tick(10 * 60e3);
  list = (await call('/reports?bbox=101.6,3.1,101.8,3.2')).body.reports;
  assert.ok(list.some((r) => r.id === police), 'kept going by the confirmation');
  assert.ok(!list.some((r) => r.kind === 'jam'), 'the jam was never confirmed and has gone');
  assert.equal((await call('/reports/vote', { id: police, still: false, device: DEVICE3 })).body.gone, false);
  assert.equal((await call('/reports/vote', { id: police, still: false, device: DEVICE3 })).body.gone, true);
  assert.equal((await call('/reports?bbox=101.6,3.1,101.8,3.2')).body.reports.length, 0);

  // Whoever reported something can take it back at once.
  const mine = (await call('/reports/add', { kind: 'jam', lng: 101.7, lat: 3.15, device: DEVICE })).body.id;
  assert.equal((await call('/reports/vote', { id: mine, still: false, device: DEVICE })).body.gone, true);
});

test('one phone can only report so much in an hour', async () => {
  const { call, tick } = hub();
  for (let i = 0; i < REPORTS_PER_HOUR; i++) {
    assert.equal((await call('/reports/add', { kind: 'hazard', lng: 101 + i * 0.01, lat: 3, device: DEVICE })).status, 200);
  }
  assert.equal((await call('/reports/add', { kind: 'hazard', lng: 102, lat: 3, device: DEVICE })).status, 429);
  tick(3600e3 + 1);
  assert.equal((await call('/reports/add', { kind: 'hazard', lng: 102, lat: 3, device: DEVICE })).status, 200);
});

test('a convoy: started, joined, everyone sees everyone, and it ends', async () => {
  const { call, tick } = hub();
  const lead = (await call('/convoy/start', { name: 'Ali', dest: DEST, pos: POS })).body;
  assert.match(lead.id, /^[a-z2-9]{10}$/);
  const peek = (await call(`/convoy?id=${lead.id}`)).body;
  assert.equal(peek.dest.name, 'Rumah Mak');
  assert.deepEqual(peek.members.map((m) => m.name), ['Ali']);
  assert.equal(peek.members[0].key, undefined, 'keys are never shown');

  const abu = (await call('/convoy/join', { id: lead.id, name: 'Abu', pos: { ...POS, lng: 101.71 } })).body;
  assert.equal(abu.members.length, 2);
  tick(5000);
  await call('/convoy/update', { id: lead.id, member: lead.member, key: lead.key, pos: { ...POS, lng: 101.73 }, remaining: 5000 });
  const seen = (await call('/convoy/update', { id: lead.id, member: abu.member, key: abu.key, pos: { ...POS, lng: 101.715 } })).body;
  const ali = seen.members.find((m) => m.name === 'Ali');
  assert.equal(ali.pos.lng, 101.73);
  assert.equal(ali.remaining, 5000);
  assert.equal(ali.key, undefined);
  assert.equal((await call('/convoy/update', { id: lead.id, member: abu.member, key: lead.key, pos: POS })).status, 404, 'only your own car');

  // Someone who hasn't been heard from in a while isn't drawn where they were.
  tick(MEMBER_STALE_MS + 1);
  const later = (await call('/convoy/update', { id: lead.id, member: abu.member, key: abu.key, pos: POS })).body;
  assert.equal(later.members.find((m) => m.name === 'Ali').pos, null);

  await call('/convoy/leave', { id: lead.id, member: abu.member, key: abu.key });
  assert.deepEqual((await call(`/convoy?id=${lead.id}`)).body.members.map((m) => m.name), ['Ali']);
  tick(CONVOY_MS + 1);
  assert.equal((await call(`/convoy?id=${lead.id}`)).status, 404);
  assert.equal((await call('/convoy/join', { id: lead.id, name: 'Late' })).status, 404);
});

test('a convoy has room for a dozen cars', async () => {
  const { call } = hub();
  const lead = (await call('/convoy/start', { name: 'Ali', dest: DEST, pos: POS })).body;
  for (let i = 1; i < CONVOY_MAX; i++) assert.equal((await call('/convoy/join', { id: lead.id, name: `Kawan ${i}` })).status, 200);
  assert.equal((await call('/convoy/join', { id: lead.id, name: 'One too many' })).status, 409);
});

test('morning alerts: due once, at the chosen local time, on the chosen days', () => {
  const at = (iso) => Date.parse(iso);
  assert.deepEqual(localNow(at('2026-11-08T23:30:00Z')), { day: '2026-11-09', weekday: 1, minutes: 450 });
  const c = { time: '07:30', days: '[1,2,3,4,5]', sent_day: null };
  assert.equal(commuteDue(c, at('2026-11-08T23:29:00Z')), false, '7:29');
  assert.equal(commuteDue(c, at('2026-11-08T23:30:00Z')), true, '7:30 on Monday');
  assert.equal(commuteDue(c, at('2026-11-08T23:44:00Z')), true, 'still due at 7:44');
  assert.equal(commuteDue(c, at('2026-11-08T23:45:00Z')), false, 'too late at 7:45');
  assert.equal(commuteDue({ ...c, sent_day: '2026-11-09' }, at('2026-11-08T23:35:00Z')), false, 'already sent today');
  assert.equal(commuteDue(c, at('2026-11-07T23:30:00Z')), false, 'Sunday');
});

test('morning alerts: what the message says', () => {
  const now = Date.parse('2026-11-09T00:00:00Z');
  const slow = commuteMessage({ travel: 2700, usual: 1800 }, now, 'ms');
  assert.equal(slow.title, 'Ke tempat kerja: 45 min');
  assert.match(slow.body, /^15 min lebih lama daripada biasa\. Bertolak sekarang, sampai lebih kurang 8:45 pg\.$/);
  assert.equal(slow.slow, true);
  assert.equal(slow.url, './?go=work');
  assert.match(commuteMessage({ travel: 1800, usual: 1850 }, now, 'en').body, /^About as usual\. .*8:30 am\.$/);
  assert.match(commuteMessage({ travel: 1200, usual: 1800 }, now, 'ms').body, /^Lebih lancar/);
  assert.equal(commuteMessage({ travel: 4000, usual: null }, now, 'en').title, 'To work: 1 hr 7 min');
});

test('notifications only ever go to real push services', () => {
  assert.ok(cleanSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc' }));
  assert.ok(cleanSubscription({ endpoint: 'https://web.push.apple.com/QGd' }));
  assert.ok(cleanSubscription({ endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/x' }));
  for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.example/x', 'https://fcm.googleapis.com:8443/x', 'https://u:p@fcm.googleapis.com/x', 'not a url']) {
    assert.equal(cleanSubscription({ endpoint: bad }), null, bad);
  }
});

test('the notification key is made once, kept, and signs in the way push services expect', async () => {
  let kept = null;
  const a = await vapidKeys(() => kept, (v) => { kept = v; });
  const b = await vapidKeys(() => kept, () => assert.fail('made again'));
  assert.equal(a.public, b.public);
  assert.equal(Buffer.from(a.public, 'base64url').length, 65, 'an uncompressed P-256 key');
  const header = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', b, Date.parse('2026-11-09T00:00:00Z'));
  const [, jwt, k] = header.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, a.public);
  const [h, c, sig] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { typ: 'JWT', alg: 'ES256' });
  const claims = JSON.parse(Buffer.from(c, 'base64url'));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.match(claims.sub, /^https:\/\//, 'a web address, never an email');
  const pub = await crypto.subtle.importKey('raw', Buffer.from(a.public, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(sig, 'base64url'), new TextEncoder().encode(`${h}.${c}`)));
});

const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/phone-1' };
const HOME = { lng: 101.6, lat: 3.05 };
const WORK = { lng: 101.71, lat: 3.15 };

test('morning alerts: set, sent once on the morning, read by the phone, and switched off', async () => {
  const { call, pushes, fetched, tick } = hub({ env: { TOMTOM_API_KEY: 'k' } });
  assert.equal((await call('/commute/set', { sub: { endpoint: 'https://evil.example/x' }, home: HOME, work: WORK, time: '08:00', days: [1] })).status, 400);
  assert.equal((await call('/commute/set', { sub: SUB, home: HOME, work: HOME, time: '08:00', days: [1] })).status, 400, 'home is work');
  assert.equal((await call('/commute/set', { sub: SUB, home: HOME, work: WORK, time: '8am', days: [1] })).status, 400);
  const set = await call('/commute/set', { sub: SUB, home: HOME, work: WORK, time: '08:00', days: [1, 2, 3, 4, 5], lang: 'ms' });
  assert.equal(set.status, 200);
  const { id, key } = set.body;

  // 8:00 on Monday morning in Malaysia.
  assert.deepEqual(await (await call('/cron')).body, { due: 1, sent: 1 });
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].url, SUB.endpoint);
  assert.match(pushes[0].init.headers.Authorization, /^vapid t=.+, k=.+$/);
  assert.ok(fetched[0].includes('/calculateRoute/3.05000,101.60000:3.15000,101.71000/json?'), fetched[0]);
  assert.ok(!fetched[0].includes('ashraviin'), 'nothing about anyone goes to TomTom');
  const message = await call('/commute/message', SUB);
  assert.equal(message.body.title, 'Ke tempat kerja: 45 min');
  assert.equal((await call('/commute/message', { endpoint: 'https://fcm.googleapis.com/fcm/send/other' })).status, 404);

  tick(5 * 60e3);
  assert.deepEqual((await call('/cron')).body, { due: 0, sent: 0 }, 'once a morning');

  // A test whenever asked, a few times a day.
  for (let i = 0; i < TESTS_PER_DAY; i++) assert.equal((await call('/commute/test', { id, key })).status, 200);
  assert.equal((await call('/commute/test', { id, key })).status, 429);
  assert.equal((await call('/commute/test', { id, key: 'x'.repeat(22) })).status, 404);

  await call('/commute/off', { id, key });
  assert.equal((await call('/commute/test', { id, key })).status, 404);
});

test('morning alerts: "only when it\'s slow" stays quiet on a normal day; a phone that unsubscribed is forgotten', async () => {
  let travel = 1800;
  const pushed = [];
  let pushStatus = 201;
  const fetchImpl = async (url) => {
    if (String(url).startsWith('https://api.tomtom.com/')) return new Response(JSON.stringify({ routes: [{ summary: { travelTimeInSeconds: travel, historicTrafficTravelTimeInSeconds: 1800 } }] }));
    pushed.push(url);
    return new Response(null, { status: pushStatus });
  };
  const { call, tick } = hub({ env: { TOMTOM_API_KEY: 'k' }, fetchImpl });
  await call('/commute/set', { sub: SUB, home: HOME, work: WORK, time: '08:00', days: [0, 1, 2, 3, 4, 5, 6], slowOnly: true });
  assert.deepEqual((await call('/cron')).body, { due: 1, sent: 0 });
  assert.equal(pushed.length, 0);
  tick(86400e3);
  travel = 3000;
  pushStatus = 410;
  await call('/cron');
  assert.equal(pushed.length, 1);
  tick(86400e3);
  assert.deepEqual((await call('/cron')).body, { due: 0, sent: 0 }, 'forgotten');
});

test('morning alerts: one browser has one alert; setting it again replaces it', async () => {
  const { call, h } = hub({ env: { TOMTOM_API_KEY: 'k' } });
  const a = (await call('/commute/set', { sub: SUB, home: HOME, work: WORK, time: '08:00', days: [1] })).body;
  const b = (await call('/commute/set', { sub: SUB, home: HOME, work: WORK, time: '07:00', days: [1] })).body;
  assert.notEqual(a.id, b.id);
  assert.equal(h.rows('SELECT COUNT(*) AS n FROM commuters')[0].n, 1);
  const c = (await call('/commute/set', { id: b.id, key: b.key, sub: SUB, home: HOME, work: WORK, time: '06:45', days: [1] })).body;
  assert.equal(c.id, b.id, 'changing your own keeps it');
  assert.equal(h.rows('SELECT time FROM commuters')[0].time, '06:45');
});

test('without a traffic key, a test alert says so', async () => {
  const { call } = hub();
  const { id, key } = (await call('/commute/set', { sub: SUB, home: HOME, work: WORK, time: '08:00', days: [1] })).body;
  const r = await call('/commute/test', { id, key });
  assert.equal(r.status, 503);
  assert.equal(r.body.error, 'no traffic key');
});

test('the hourly tidy removes what is over', async () => {
  const { call, h, tick } = hub();
  await call('/share/start', { name: 'A', dest: DEST, pos: POS });
  await call('/reports/add', { kind: 'jam', lng: 101.7, lat: 3.15, device: DEVICE });
  const c = (await call('/convoy/start', { name: 'A', dest: DEST, pos: POS })).body;
  await call('/convoy/join', { id: c.id, name: 'B' });
  tick(14 * 3600e3);
  await call('/cron');
  for (const table of ['shares', 'reports', 'convoys', 'members']) {
    assert.equal(h.rows(`SELECT COUNT(*) AS n FROM ${table}`)[0].n, 0, table);
  }
});

test('nonsense is turned away', async () => {
  const { h } = hub();
  const res = await h.fetch(new Request('https://hub/share/start', { method: 'POST', body: 'not json' }));
  assert.equal(res.status, 400);
  assert.equal((await h.fetch(new Request('https://hub/nothing'))).status, 404);
});

test('a parking reminder: sent ten minutes before the time is up, read by the phone, then gone', async () => {
  const { call, pushes, tick, now } = hub();
  assert.equal((await call('/remind/set', { sub: { endpoint: 'https://evil.example/x' }, until: now() + 3600e3 })).status, 400);
  assert.equal((await call('/remind/set', { sub: SUB, until: now() - 60e3 })).status, 400, 'already over');
  assert.equal((await call('/remind/set', { sub: SUB, until: now() + 3 * 86400e3 })).status, 400, 'too far off');
  const until = now() + 3600e3;
  const set = await call('/remind/set', { sub: SUB, until, lang: 'en' });
  assert.equal(set.status, 200);
  assert.equal(set.body.at, until - PARKING_WARN_MS);

  assert.deepEqual((await call('/cron')).body, { due: 0, sent: 0 }, 'not yet');
  tick(52 * 60e3);
  assert.deepEqual((await call('/cron')).body, { due: 1, sent: 1 });
  assert.equal(pushes.at(-1).url, SUB.endpoint);
  const msg = (await call('/commute/message', SUB)).body;
  assert.equal(msg.title, 'Parking nearly up');
  assert.match(msg.body, /^Your parking ends in 8 minutes, at 9:00 am\.$/);
  assert.equal(msg.url, './?go=car');
  tick(5 * 60e3);
  assert.deepEqual((await call('/cron')).body, { due: 0, sent: 0 }, 'once');

  // Set again, then switched off before it's due.
  const again = await call('/remind/set', { sub: SUB, until: now() + 30 * 60e3, id: set.body.id, key: set.body.key });
  assert.equal(again.body.id, set.body.id);
  await call('/remind/off', { id: set.body.id, key: set.body.key });
  tick(25 * 60e3);
  assert.deepEqual((await call('/cron')).body, { due: 0, sent: 0 });
});

test('a parking reminder and a morning alert share a phone: it reads whichever woke it', async () => {
  const { call, tick, now } = hub({ env: { TOMTOM_API_KEY: 'k' } });
  await call('/commute/set', { sub: SUB, home: HOME, work: WORK, time: '08:00', days: [1], lang: 'ms' });
  await call('/cron');
  assert.match((await call('/commute/message', SUB)).body.title, /^Ke tempat kerja/);
  await call('/remind/set', { sub: SUB, until: now() + 15 * 60e3, lang: 'ms' });
  tick(6 * 60e3);
  await call('/cron');
  assert.equal((await call('/commute/message', SUB)).body.title, 'Masa parkir hampir tamat');
});

test('a reminder to leave: sent when it\'s time, read by the phone, with when you wanted to be there, and no place', async () => {
  const { call, pushes, tick, now } = hub();
  const arrive = now() + 90 * 60e3;
  assert.equal((await call('/leave/set', { sub: SUB, at: now() - 60e3, arrive })).status, 400, 'already past');
  assert.equal((await call('/leave/set', { sub: SUB, at: now() + 3600e3, arrive: now() + 60e3 })).status, 400, 'there before leaving');
  const set = await call('/leave/set', { sub: SUB, at: now() + 30 * 60e3, arrive, lang: 'en', place: 'Somewhere secret' });
  assert.equal(set.status, 200);
  assert.deepEqual((await call('/cron')).body, { due: 0, sent: 0 }, 'not yet');
  tick(31 * 60e3);
  assert.deepEqual((await call('/cron')).body, { due: 1, sent: 1 });
  assert.equal(pushes.at(-1).url, SUB.endpoint);
  const msg = (await call('/commute/message', SUB)).body;
  assert.equal(msg.title, 'Time to leave');
  assert.match(msg.body, /^Leave now to be there by \d+:\d\d [ap]m\. Open Pintu for the way\.$/);
  assert.doesNotMatch(JSON.stringify(msg), /secret/);
  tick(5 * 60e3);
  assert.deepEqual((await call('/cron')).body, { due: 0, sent: 0 }, 'once');
  // A parking reminder on the same phone doesn't take its place.
  const again = await call('/leave/set', { sub: SUB, at: now() + 20 * 60e3, arrive: now() + 60 * 60e3, id: set.body.id, key: set.body.key });
  await call('/remind/set', { sub: SUB, until: now() + 3600e3 });
  await call('/leave/off', { id: again.body.id, key: 'x'.repeat(22) });
  tick(21 * 60e3);
  assert.deepEqual((await call('/cron')).body, { due: 1, sent: 1 }, 'still set: the wrong key turns nothing off');
  for (const lang of ['ms', 'zh', 'ta']) assert.ok(leaveMessage(now(), lang).title, lang);
});

test('a parking message in every language, and after the time has passed', () => {
  const until = Date.parse('2026-11-09T07:30:00Z'); // 3:30 pm in Malaysia
  for (const lang of ['ms', 'en', 'zh', 'ta']) {
    const m = parkingMessage(until, until - 9 * 60e3, lang);
    assert.ok(m.title && m.body.includes('9'), lang);
  }
  assert.match(parkingMessage(until, until + 60e3, 'en').body, /^Your parking ended at 3:30 pm\.$/);
});

test('toll fares drivers paid: kept with the plaza before, read back newest first, and limited', async () => {
  const { call, tick } = hub();
  const device = 'abcdefghjkmnpqrs';
  assert.equal((await call('/fares/add', { device, paid: [{ plaza: 'node/1', rm: 2.1 }] })).status, 200);
  tick(1000);
  assert.equal((await call('/fares/add', { device, paid: [{ plaza: 'node/2', prev: 'node/1', rm: 0 }, { plaza: 'node/3', prev: 'node/2', rm: 12.4 }] })).status, 200);
  assert.equal((await call('/fares/add', { device, paid: [{ plaza: 'nowhere', rm: 2 }] })).status, 400);
  assert.equal((await call('/fares/add', { device, paid: [{ plaza: 'node/1', rm: 900 }] })).status, 400, 'no toll costs that');
  assert.equal((await call('/fares/add', { device: 'x', paid: [{ plaza: 'node/1', rm: 2 }] })).status, 400);
  const got = (await call('/fares?ids=node/1,node/3,node/9,junk')).body.fares;
  assert.deepEqual(Object.keys(got).sort(), ['node/1', 'node/3']);
  assert.deepEqual(got['node/3'].map((r) => [r.prev, r.rm]), [['node/2', 12.4]]);
  const many = Array.from({ length: 20 }, () => ({ plaza: 'node/5', rm: 1 }));
  for (let i = 0; i < 2; i++) await call('/fares/add', { device, paid: many });
  assert.equal((await call('/fares/add', { device, paid: many })).status, 429, 'one phone can only say so much in a day');
});

test('map fixes: a missing light or a gone camera, kept once, read back by area, and limited', async () => {
  const { call } = hub();
  const device = 'abcdefghjkmnpqrs';
  const add = await call('/marks/add', { device, kind: 'light', action: 'add', lng: 101.7, lat: 3.15, heading: 92 });
  assert.equal(add.status, 200);
  const twice = await call('/marks/add', { device, kind: 'light', action: 'add', lng: 101.70005, lat: 3.15005 });
  assert.deepEqual(twice.body, { id: add.body.id, again: true }, 'the same light, a few metres off');
  assert.equal((await call('/marks/add', { device, kind: 'camera', action: 'gone', lng: 101.71, lat: 3.16, ref: 'node/77' })).status, 200);
  assert.equal((await call('/marks/add', { device, kind: 'ufo', action: 'add', lng: 101.7, lat: 3.15 })).status, 400);
  assert.equal((await call('/marks/add', { device, kind: 'bump', action: 'maybe', lng: 101.7, lat: 3.15 })).status, 400);
  assert.equal((await call('/marks/add', { device, kind: 'bump', action: 'add', lng: 500, lat: 3.15 })).status, 400);
  const list = (await call('/marks?bbox=101.6,3.1,101.8,3.2')).body.marks;
  assert.deepEqual(list.map((m) => [m.kind, m.action, m.ref]).sort(), [['camera', 'gone', 'node/77'], ['light', 'add', null]]);
  assert.equal(list.find((m) => m.kind === 'light').heading, 92);
  assert.equal((await call('/marks?bbox=100,1,110,9')).status, 400, 'too big an area');
  for (let i = 0; i < 40; i++) await call('/marks/add', { device, kind: 'bump', action: 'add', lng: 101 + i * 0.01, lat: 3 });
  assert.equal((await call('/marks/add', { device, kind: 'bump', action: 'add', lng: 102, lat: 3.5 })).status, 429);
});

test('a hike shared with someone at home: followed, warned when late, again an hour on, and told when back', async () => {
  const { call, pushes, tick, now } = hub();
  const backBy = now() + 3 * 3600e3;
  const start = await call('/hike/start', { name: 'Ash', pos: { lng: 101.78, lat: 3.21 }, backBy, points: [[101.78, 3.21], [101.781, 3.211]] });
  assert.equal(start.status, 200);
  const { id, key } = start.body;
  assert.equal((await call('/hike/start', { pos: { lng: 101.78, lat: 3.21 }, backBy: now() + 60e3 })).status, 400, 'too soon to be a hike');
  // Someone at home asks to be told.
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/watcher-1' };
  assert.equal((await call('/hike/watch', { id, sub, lang: 'en' })).status, 200);
  assert.equal((await call('/hike/watch', { id, sub: { endpoint: 'https://evil.example/x' } })).status, 400);
  // Walking on, with signal now and then.
  tick(30 * 60e3);
  assert.equal((await call('/hike/update', { id, key, pos: { lng: 101.79, lat: 3.22 }, points: [[101.785, 3.215], [101.79, 3.22], ['x', 1]] })).status, 200);
  assert.equal((await call('/hike/update', { id, key: 'x'.repeat(22), pos: { lng: 1, lat: 1 } })).status, 404, 'only the hiker');
  let seen = (await call(`/hike?id=${id}`)).body;
  assert.equal(seen.name, 'Ash');
  assert.deepEqual(seen.pos.lng, 101.79);
  assert.equal(seen.track.length, 4);
  assert.equal(seen.overdue, false);
  assert.equal(seen.watchers, 1);
  // Not back by the time given: the watcher is woken, and reads why.
  tick(3 * 3600e3);
  await call('/cron');
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].url, sub.endpoint);
  const msg = (await call('/commute/message', sub)).body;
  assert.equal(msg.title, "Ash isn't back from their hike");
  assert.match(msg.body, /^Expected back by 11:00 am\. Last seen at 8:30 am\./);
  assert.equal(msg.url, `./?hike=${id}`);
  assert.equal((await call(`/hike?id=${id}`)).body.overdue, true);
  await call('/cron');
  assert.equal(pushes.length, 1, 'once');
  // An hour on, again.
  tick(3600e3);
  await call('/cron');
  assert.equal(pushes.length, 2);
  assert.equal((await call('/commute/message', sub)).body.title, "Ash still isn't back");
  // Back safe: the hike is ended, and the watcher told.
  assert.equal((await call('/hike/end', { id, key })).status, 200);
  assert.equal(pushes.length, 3);
  assert.equal((await call('/commute/message', sub)).body.title, 'Ash is back');
  seen = (await call(`/hike?id=${id}`)).body;
  assert.ok(seen.ended);
  assert.equal(seen.overdue, false);
  assert.equal((await call('/hike/update', { id, key, pos: { lng: 1, lat: 1 } })).status, 410);
  // A day later, gone.
  tick(25 * 3600e3);
  await call('/cron');
  assert.equal((await call(`/hike?id=${id}`)).status, 404);
});

test('a hike: a later time to be back by starts the warnings afresh, and the track keeps only the newest points', async () => {
  const { call, pushes, tick, now } = hub();
  const { id, key } = (await call('/hike/start', { pos: { lng: 101.78, lat: 3.21 }, backBy: now() + 3600e3 })).body;
  await call('/hike/watch', { id, sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/w' } });
  tick(3600e3 + 1);
  await call('/cron');
  assert.equal(pushes.length, 1);
  // "I'll be another two hours": no more warnings until then.
  await call('/hike/update', { id, key, backBy: now() + 2 * 3600e3 });
  tick(3600e3);
  await call('/cron');
  assert.equal(pushes.length, 1);
  tick(3600e3);
  await call('/cron');
  assert.equal(pushes.length, 2);
  const lots = Array.from({ length: 500 }, (_, i) => [101 + i * 1e-4, 3]);
  for (let k = 0; k < 4; k++) await call('/hike/update', { id, key, points: lots });
  assert.equal((await call(`/hike?id=${id}`)).body.track.length, 1500);
  // Someone with no name is "Someone".
  assert.equal((await call('/commute/message', { endpoint: 'https://fcm.googleapis.com/fcm/send/w' })).body.title, 'Seseorang belum balik dari mendaki');
});

test('crash contacts: invited, woken by a crash with where it was, told when you\'re fine, and a test that says it\'s one', async () => {
  const { call, pushes, tick } = hub();
  const { id, key } = (await call('/guard/start', { name: 'Ash' })).body;
  // Family opens the link and allows notifications.
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/mak' };
  assert.equal((await call(`/guard?id=${id}`)).body.name, 'Ash');
  assert.equal((await call('/guard/watch', { id, sub, lang: 'en' })).status, 200);
  assert.equal((await call('/guard/watch', { id, sub: { endpoint: 'https://evil.example/x' } })).status, 400);
  let mine = (await call(`/guard?id=${id}&key=${key}`)).body;
  assert.deepEqual([mine.watchers, mine.mine, mine.alert], [1, true, null]);
  assert.equal((await call(`/guard?id=${id}&key=nope`)).body.mine, false);

  // A test first: woken, and told it's a test, with nothing to see on the map.
  const test1 = await call('/guard/alert', { id, key, test: true });
  assert.deepEqual([test1.status, test1.body.told], [200, 1]);
  let msg = (await call('/commute/message', sub)).body;
  assert.equal(msg.title, 'A test from Ash');
  assert.equal((await call(`/guard?id=${id}`)).body.alert, null);
  assert.equal((await call('/guard/alert', { id, key, test: true })).status, 429, 'not again so soon');

  // A crash nobody answered, just after: woken with where.
  tick(60e3);
  assert.equal((await call('/guard/alert', { id, key: 'x'.repeat(22), pos: { lng: 101.7, lat: 3.1 } })).status, 404, 'only the owner');
  assert.equal((await call('/guard/alert', { id, key })).status, 400, 'a crash needs a place');
  const crash = await call('/guard/alert', { id, key, pos: { lng: 101.712, lat: 3.158, speed: 0 }, name: 'Ash K' });
  assert.equal(crash.body.told, 1);
  assert.equal(pushes.length, 2);
  msg = (await call('/commute/message', sub)).body;
  assert.equal(msg.title, 'Ash K may have been in a crash');
  assert.match(msg.body, /^Pintu felt a hard knock at 8:01 am and got no answer\./);
  assert.equal((await call('/guard/alert', { id, key, pos: { lng: 101.7, lat: 3.1 } })).status, 429, 'one alert, not a stream');
  assert.equal(msg.url, `./?guard=${id}`);
  assert.equal(msg.urgent, true);
  let seen = (await call(`/guard?id=${id}`)).body;
  assert.equal(seen.alert.pos.lng, 101.712);
  assert.equal(seen.alert.ok, null);

  // "I'm OK after all."
  tick(60e3);
  assert.equal((await call('/guard/ok', { id, key })).body.told, 1);
  msg = (await call('/commute/message', sub)).body;
  assert.equal(msg.title, "Ash K says they're OK");
  seen = (await call(`/guard?id=${id}`)).body;
  assert.ok(seen.alert.ok > seen.alert.at);

  // A day on, the alert has gone; stopping deletes it all.
  tick(25 * 3600e3);
  assert.equal((await call(`/guard?id=${id}`)).body.alert, null);
  assert.equal((await call('/guard/end', { id, key })).status, 200);
  assert.equal((await call(`/guard?id=${id}`)).status, 404);
});

test('crash contacts: an invitation nobody took up is let go after a month; one with a watcher stays', async () => {
  const { call, tick } = hub();
  const lone = (await call('/guard/start', { name: 'A' })).body;
  const kept = (await call('/guard/start', { name: 'B' })).body;
  await call('/guard/watch', { id: kept.id, sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/b' } });
  tick(31 * 86400e3);
  await call('/cron');
  assert.equal((await call(`/guard?id=${lone.id}`)).status, 404);
  assert.equal((await call(`/guard?id=${kept.id}`)).status, 200);
});

/* ---------- Food ---------- */

const FOOD_A = { key: 'node/11', name: 'Restoran Ali Maju', lng: 101.7, lat: 3.15, about: 'Mamak', halal: 'likely' };
const FOOD_B = { key: 'node/12', name: 'Kedai Kopi Lim', lng: 101.701, lat: 3.151, about: 'Kopitiam' };
const FOOD_C = { key: '3.1520,101.7020', name: 'Warung Pak Abu', lng: 101.702, lat: 3.152, about: '' };

test('where we makan: a room with a few places, friends say which they\'d go to, only the counts handed out', async () => {
  const { call, tick } = hub();
  assert.equal((await call('/food/room/start', { device: DEVICE, places: [FOOD_A] })).status, 400, 'two places at least');
  const made = await call('/food/room/start', { device: DEVICE, places: [FOOD_A, FOOD_B, FOOD_C, { key: 'bad key', name: 'x', lng: 1, lat: 1 }].slice(0, 3) });
  assert.equal(made.status, 200);
  const { id } = made.body;
  assert.match(id, /^[a-z2-9]{6}$/);
  assert.deepEqual(made.body.places.map((p) => p.key), ['node/11', 'node/12', '3.1520,101.7020']);
  assert.equal(made.body.places[0].halal, 'likely');
  // Two friends, and one changing their mind.
  await call('/food/room/vote', { id, member: 'aaaaaaaaaa', name: 'Ash', votes: { 'node/11': 1, 'node/12': 0, '3.1520,101.7020': 1 } });
  await call('/food/room/vote', { id, member: 'bbbbbbbbbb', votes: { 'node/11': 1, 'node/12': 1, 'not/here': 1 } });
  const again = await call('/food/room/vote', { id, member: 'bbbbbbbbbb', votes: { 'node/11': 0, 'node/12': 1 } });
  assert.deepEqual(again.body.tally, { 'node/11': 1, 'node/12': 1, '3.1520,101.7020': 1 });
  assert.equal(again.body.voters, 2);
  assert.deepEqual(again.body.names, ['Ash']);
  assert.ok(!JSON.stringify(again.body).includes('aaaaaaaaaa'), 'who chose what isn\'t handed out');
  assert.equal((await call(`/food/room?id=${id}`)).body.voters, 2);
  assert.equal((await call('/food/room?id=zzzzzz')).status, 404);
  // Full.
  for (let i = 2; i < ROOM_MEMBERS_MAX; i++) await call('/food/room/vote', { id, member: 'abcdefghjkmnpqrstuvw'[i].repeat(10), votes: {} });
  const voters = (await call(`/food/room?id=${id}`)).body.voters;
  assert.equal(voters, ROOM_MEMBERS_MAX);
  assert.equal((await call('/food/room/vote', { id, member: 'zzzzzzzzzz', votes: {} })).status, 429);
  // A day after the last vote: gone.
  tick(ROOM_MS + 60e3);
  await call('/cron');
  assert.equal((await call(`/food/room?id=${id}`)).status, 404);
});

test('dah buka?: what people at a place said in the last three hours, one answer per phone there in half an hour', async () => {
  const { call, tick } = hub();
  const at = { place: 'node/11', lng: 101.7, lat: 3.15 };
  assert.equal((await call('/food/said/add', { device: DEVICE, ...at, open: 'yes' })).status, 400);
  assert.equal((await call('/food/said/add', { device: DEVICE, ...at, place: 'somewhere', open: true })).status, 400);
  await call('/food/said/add', { device: DEVICE, ...at, open: true });
  tick(10 * 60e3);
  await call('/food/said/add', { device: DEVICE, ...at, open: false });           // changed their mind: one answer
  await call('/food/said/add', { device: DEVICE2, ...at, open: false });
  await call('/food/said/add', { device: DEVICE3, place: '3.1520,101.7020', lng: 101.702, lat: 3.152, open: true });
  const list = await call('/food/said?bbox=101.6,3.1,101.8,3.2');
  assert.deepEqual(list.body.said.map((x) => [x.place, x.open]).sort(), [['3.1520,101.7020', true], ['node/11', false], ['node/11', false]]);
  assert.ok(!JSON.stringify(list.body).includes(DEVICE), 'not who said it');
  assert.equal((await call('/food/said?bbox=100,3,102,4')).status, 400, 'too big an area');
  tick(SAID_SHOWN_MS + 60e3);
  assert.deepEqual((await call('/food/said?bbox=101.6,3.1,101.8,3.2')).body.said, [], 'three hours on, no longer handed out');
});

test('lawan: one vote a phone a week, this week\'s count and last week\'s', async () => {
  const { call, tick, now } = hub();
  const week = weekOf(now());
  assert.equal(week, '2026-W46');
  assert.equal((await call('/food/lawan/vote', { device: DEVICE, week: '2026-W45', pick: 0 })).status, 400, 'only this week');
  await call('/food/lawan/vote', { device: DEVICE, week, pick: 0 });
  await call('/food/lawan/vote', { device: DEVICE, week, pick: 1 });   // changed
  const two = await call('/food/lawan/vote', { device: DEVICE2, week, pick: 1 });
  assert.deepEqual([two.body.tally, two.body.mine], [[0, 2], 1]);
  tick(7 * 86400e3);
  const next = await call(`/food/lawan?device=${DEVICE}`);
  assert.deepEqual([next.body.week, next.body.tally, next.body.last, next.body.mine], ['2026-W47', [0, 0], { week: '2026-W46', tally: [0, 2] }, null]);
  assert.equal(weekOf(Date.parse('2027-01-03T15:59:00Z')), '2026-W53');
  assert.equal(weekOf(Date.parse('2027-01-03T16:01:00Z')), '2027-W01', 'Monday, Malaysia time');
});
