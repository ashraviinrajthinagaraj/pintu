import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publicHoliday, schoolBreak, noSchool, holidayOnTrip, holidayName, dayOf } from '../js/holidays.js';

const raw = JSON.parse(readFileSync(new URL('../data/holidays.json', import.meta.url), 'utf8'));
const data = { public: raw.public, school: raw.school, groupA: new Set(raw.groupA) };
const myt = (iso) => Date.parse(`${iso}+08:00`);
const states = JSON.parse(readFileSync(new URL('../data/states.json', import.meta.url), 'utf8')).features.map((f) => f.properties.name);

test('every holiday names states Pintu knows, on real dates, each said in Malay and English', () => {
  for (const h of raw.public) {
    assert.ok(h.ms && h.en, h.date);
    assert.ok(!Number.isNaN(Date.parse(h.date)), h.date);
    for (const s of [...(Array.isArray(h.in) ? h.in : []), ...(h.except || [])]) assert.ok(states.includes(s), `${h.date} ${s}`);
  }
  for (const s of raw.groupA) assert.ok(states.includes(s));
});

test('a state\'s holiday is that state\'s alone', () => {
  const sultan = myt('2026-12-11T09:00:00');
  assert.equal(publicHoliday(data, sultan, 'Selangor').en, "Sultan of Selangor's Birthday");
  assert.equal(publicHoliday(data, sultan, 'Kuala Lumpur'), null);
  assert.equal(publicHoliday(data, sultan, null), null, 'not the whole country');
  assert.equal(publicHoliday(data, myt('2027-08-31T09:00:00'), 'Sabah').en, 'National Day');
  assert.equal(publicHoliday(data, myt('2027-08-31T09:00:00'), null).en, 'National Day');
  // Deepavali everywhere but Sarawak.
  assert.ok(publicHoliday(data, myt('2027-10-28T09:00:00'), 'Perak'));
  assert.equal(publicHoliday(data, myt('2027-10-28T09:00:00'), 'Sarawak'), null);
  // Thaipusam in KL and Selangor, not in Johor.
  assert.ok(publicHoliday(data, myt('2027-01-22T09:00:00'), 'Kuala Lumpur'));
  assert.equal(publicHoliday(data, myt('2027-01-22T09:00:00'), 'Johor'), null);
});

test('the day is Malaysia\'s, whatever the phone\'s clock says', () => {
  assert.equal(dayOf(Date.parse('2026-12-10T17:00:00Z')), '2026-12-11');
  assert.equal(dayOf(Date.parse('2026-12-10T15:59:00Z')), '2026-12-10');
});

test('school breaks by group: Kedah, Kelantan and Terengganu a day earlier', () => {
  assert.equal(schoolBreak(data, myt('2026-12-04T08:00:00'), 'Kedah'), true);
  assert.equal(schoolBreak(data, myt('2026-12-04T08:00:00'), 'Selangor'), false);
  assert.equal(schoolBreak(data, myt('2026-12-05T08:00:00'), 'Selangor'), true);
  assert.equal(schoolBreak(data, myt('2027-03-10T08:00:00'), 'Johor'), true);
  assert.equal(schoolBreak(data, myt('2027-04-14T08:00:00'), 'Johor'), false);
  assert.equal(schoolBreak(data, myt('2027-04-14T08:00:00'), null), false, 'no state, not known');
  assert.equal(noSchool(data, myt('2026-11-27T08:00:00'), 'Selangor'), false);
  assert.equal(noSchool(data, myt('2027-01-22T08:00:00'), 'Selangor'), true, 'Thaipusam');
});

test('a drive: the holiday at the end, at the start, or both', () => {
  const day = myt('2026-12-11T09:00:00');
  const into = holidayOnTrip(data, { leave: day, arrive: day + 3600e3, from: 'Kuala Lumpur', to: 'Selangor' });
  assert.equal(into.at, 'end');
  assert.equal(into.state, 'Selangor');
  assert.equal(into.other, 'Kuala Lumpur');
  const out = holidayOnTrip(data, { leave: day, arrive: day + 3600e3, from: 'Selangor', to: 'Kuala Lumpur' });
  assert.equal(out.at, 'start');
  assert.equal(holidayName(out.holiday, 'ms'), 'Hari Keputeraan Sultan Selangor');
  const national = myt('2027-08-31T09:00:00');
  assert.equal(holidayOnTrip(data, { leave: national, arrive: national, from: 'Selangor', to: 'Johor' }).at, 'both');
  assert.equal(holidayOnTrip(data, { leave: myt('2027-04-14T09:00:00'), arrive: myt('2027-04-14T11:00:00'), from: 'Selangor', to: 'Johor' }), null);
});
