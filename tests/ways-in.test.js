import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exitsQuery, exitWords, parseExits, pickExit } from '../js/exits.js';
import { dropOffQuery, pickDropOff } from '../js/dropoff.js';
import { NOTES_API, NoteError, noteText, sendNote } from '../js/osmnote.js';
import { smsLink } from '../js/message.js';

const KLCC = { lng: 101.71362, lat: 3.15894 };
// The walk out of KLCC station toward Suria KLCC.
const WALK = [[101.71362, 3.15894], [101.7130, 3.1584], [101.7123, 3.1579]];
const node = (lon, lat, tags) => ({ type: 'node', lon, lat, tags });

test('station exits: those with a letter or a name, from OpenStreetMap', () => {
  assert.match(exitsQuery(KLCC), /subway_entrance\|train_station_entrance/);
  assert.match(exitsQuery(KLCC), /around:350,3\.15894,101\.71362/);
  const list = parseExits({ elements: [
    node(101.7131, 3.1585, { railway: 'subway_entrance', ref: 'A', name: 'Suria KLCC' }),
    node(101.7145, 3.1596, { railway: 'subway_entrance', ref: 'B' }),
    node(101.7140, 3.1590, { railway: 'subway_entrance' }),
    node(101.7135, 3.1588, { amenity: 'fuel', name: 'Petronas Ampang' }),
  ] });
  assert.deepEqual(list.map((x) => x.ref || x.name), ['A', 'B']);
});

test('the exit the walk goes through, or the one toward where it goes', () => {
  const a = { lng: 101.7131, lat: 3.1585, ref: 'A', name: 'Suria KLCC' };
  const b = { lng: 101.7145, lat: 3.1596, ref: 'B', name: '' };
  assert.equal(pickExit([b, a], WALK), a, 'on the way out');
  // Neither on the walk: the one nearer where it's going.
  const c = { lng: 101.7118, lat: 3.1590, ref: 'C', name: '' };
  const d = { lng: 101.7160, lat: 3.1600, ref: 'D', name: '' };
  assert.equal(pickExit([d, c], WALK), c);
  assert.equal(pickExit([], WALK), null);
  const t = (k, v) => ({ exitRef: `exit ${v?.ref}`, exitRefName: `exit ${v?.ref} (${v?.name})`, exitName: `to ${v?.name}` }[k]);
  assert.equal(exitWords(a, t), 'exit A (Suria KLCC)');
  assert.equal(exitWords(b, t), 'exit B');
  assert.equal(exitWords({ ref: '', name: 'Jalan Ampang' }, t), 'to Jalan Ampang');
});

test('dropping off: the drop-off lane first, then the main entrance, not one far off', () => {
  const mall = { lng: 101.6770, lat: 3.1180, osm: 'way/123' };
  const q = dropOffQuery(mall);
  assert.match(q, /way\(123\);/);
  assert.match(q, /kiss_ride/);
  assert.match(q, /\["entrance"="main"\]/);
  assert.doesNotMatch(dropOffQuery({ lng: 101.6770, lat: 3.1180 }), /way\(\d+\);/);
  const main = node(101.6774, 3.1183, { entrance: 'main', name: 'Pintu Utama' });
  const kiss = { type: 'way', center: { lon: 101.6762, lat: 3.1176 }, tags: { amenity: 'parking', kiss_ride: 'yes' } };
  const far = node(101.6900, 3.1180, { entrance: 'main' });
  assert.equal(pickDropOff({ elements: [main, kiss, far] }, mall).kind, 'kiss');
  const pick = pickDropOff({ elements: [main, far] }, mall);
  assert.equal(pick.kind, 'main');
  assert.equal(pick.name, 'Pintu Utama');
  assert.ok(pick.distance > 40 && pick.distance < 70, String(pick.distance));
  assert.equal(pickDropOff({ elements: [far] }, mall), null);
});

test('a note for the mappers: the kind in both languages, what was said, and where from', () => {
  const text = noteText({ kind: 'closed', text: ' Ditutup sejak Oktober, ada pagar. ', words: { closed: 'Jalan ditutup' }, english: { closed: 'Road closed' } });
  assert.equal(text, 'Jalan ditutup / Road closed: Ditutup sejak Oktober, ada pagar.\n\nSent with Pintu, a navigation app (https://github.com/ashraviinrajthinagaraj/pintu)');
  assert.match(noteText({ kind: 'other', text: 'Something odd here', words: { other: 'Lain-lain' }, english: { other: 'Something else' } }), /^Something odd here\n/);
  assert.doesNotMatch(text, /@/, 'no email address goes with it');
});

test('sending a note: its number back, or why not', async () => {
  let asked;
  const ok = async (url, init) => {
    asked = { url, init };
    return { ok: true, json: async () => ({ type: 'Feature', properties: { id: 4321 } }) };
  };
  assert.equal(await sendNote({ lng: 101.7, lat: 3.15, text: 'Road closed', fetchImpl: ok }), 4321);
  assert.equal(asked.url, NOTES_API);
  assert.equal(asked.init.method, 'POST');
  assert.equal(asked.init.body.get('lat'), '3.150000');
  assert.equal(asked.init.body.get('lon'), '101.700000');
  assert.equal(asked.init.body.get('text'), 'Road closed');
  const refused = async () => ({ ok: false, status: 403, text: async () => 'Notes are not allowed here for now' });
  await assert.rejects(sendNote({ lng: 101.7, lat: 3.15, text: 'x', fetchImpl: refused }), (e) => e instanceof NoteError && e.status === 403 && /not allowed/.test(e.message));
  const offline = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(sendNote({ lng: 101.7, lat: 3.15, text: 'x', fetchImpl: offline }), (e) => e.status === 0);
});

test('an SMS with the words already in', () => {
  assert.equal(smsLink('Saya di sini: 3.1, 101.7'), 'sms:?body=Saya%20di%20sini%3A%203.1%2C%20101.7');
});
