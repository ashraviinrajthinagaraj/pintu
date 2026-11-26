import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noteFor, withNote, NOTES_KEPT } from '../js/notes.js';
import { waNumber, waLink, sendMessage, pickupDue } from '../js/message.js';

const home = { name: 'Rumah Ali', lat: 3.1, lng: 101.6 };

test('a note comes back for the same place found again nearby, not for the house down the road', () => {
  const notes = withNote([], home, '  Kod pagar   1234 ', 1);
  assert.deepEqual(notes, [{ lat: 3.1, lng: 101.6, name: 'Rumah Ali', text: 'Kod pagar 1234', at: 1 }]);
  assert.equal(noteFor(notes, { lat: 3.1002, lng: 101.6 }).text, 'Kod pagar 1234', '22 m away');
  assert.equal(noteFor(notes, { lat: 3.101, lng: 101.6 }), null, '110 m away');
  assert.equal(noteFor(notes, null), null);
});

test('changed in place, taken away when blank, the newest first and only so many kept', () => {
  let notes = withNote([], home, 'Kod pagar 1234', 1);
  notes = withNote(notes, { lat: 3.2, lng: 101.7, name: 'Pejabat' }, 'Blok B, tingkat 3', 2);
  notes = withNote(notes, { lat: 3.10001, lng: 101.6 }, 'Kod pagar 5678', 3);
  assert.deepEqual(notes.map((n) => n.text), ['Kod pagar 5678', 'Blok B, tingkat 3']);
  notes = withNote(notes, home, '   ', 4);
  assert.deepEqual(notes.map((n) => n.text), ['Blok B, tingkat 3']);
  const many = Array.from({ length: NOTES_KEPT + 5 }, (_, i) => ({ lat: i, lng: 0, text: String(i), at: i }));
  assert.equal(withNote(many, { lat: -50, lng: 0 }, 'new').length, NOTES_KEPT);
  assert.equal(withNote([], home, 'x'.repeat(500))[0].text.length, 200);
});

test('Malaysian numbers as WhatsApp wants them', () => {
  assert.equal(waNumber('012-345 6789'), '60123456789');
  assert.equal(waNumber('+60 12-345 6789'), '60123456789');
  assert.equal(waNumber('0060123456789'), '60123456789');
  assert.equal(waNumber('+65 9123 4567'), '6591234567');
  assert.equal(waNumber('abc'), null);
  assert.equal(waNumber(''), null);
  assert.equal(waLink('0123456789', 'Dah sampai di KLCC, 9:20 PG.'), 'https://wa.me/60123456789?text=Dah%20sampai%20di%20KLCC%2C%209%3A20%20PG.');
});

test('sent by WhatsApp with a number, else the share sheet, else copied', async () => {
  const opened = [];
  assert.equal(await sendMessage({ phone: '0123456789', text: 'Hi', open: (u) => opened.push(u) }), 'wa');
  assert.equal(opened[0], 'https://wa.me/60123456789?text=Hi');
  const shared = [];
  assert.equal(await sendMessage({ phone: '', text: 'Hi', nav: { share: async (d) => shared.push(d) } }), 'share');
  assert.deepEqual(shared, [{ text: 'Hi' }]);
  assert.equal(await sendMessage({ text: 'Hi', nav: { share: async () => { throw new Error('cancelled'); } } }), null);
  const copied = [];
  assert.equal(await sendMessage({ text: 'Hi', nav: { clipboard: { writeText: async (x) => copied.push(x) } } }), 'copy');
  assert.equal(await sendMessage({ text: 'Hi', nav: {} }), null);
});

test('"nearly there" between five minutes and one minute away', () => {
  assert.equal(pickupDue(400), false);
  assert.equal(pickupDue(290), true);
  assert.equal(pickupDue(50), false);
  assert.equal(pickupDue(NaN), false);
});
