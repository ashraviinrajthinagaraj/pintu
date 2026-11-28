import test from 'node:test';
import assert from 'node:assert/strict';
import { dayThere, forgetHolidaysAbroad, holidayAbroad, loadHolidaysAbroad } from '../js/holidays-abroad.js';

const json = { years: [2026, 2027], countries: { TH: [['2027-04-13', 'Songkran Festival'], ['2027-04-14', 'Songkran Festival']], SG: [['2027-08-09', 'National Day']], xx: [['2027-01-01', 'x']] } };

test('another country\'s public holidays, by the date there', async () => {
  forgetHolidaysAbroad();
  const data = await loadHolidaysAbroad({ fetchImpl: async () => new Response(JSON.stringify(json)) });
  assert.deepEqual([...data.keys()], ['TH', 'SG'], 'only real country codes');
  // Midday on 13 April in Hat Yai.
  assert.deepEqual(holidayAbroad(data, 'TH', Date.parse('2027-04-13T12:00:00+07:00'), 100.47), { date: '2027-04-13', name: 'Songkran Festival' });
  // 11:30 pm in Malaysia on the 12th is 10:30 pm in Thailand: still the 12th there.
  assert.equal(holidayAbroad(data, 'TH', Date.parse('2027-04-12T23:30:00+08:00'), 100.47), null);
  // 00:30 on the 13th in Malaysia is still the 12th in Thailand too.
  assert.equal(dayThere(Date.parse('2027-04-13T00:30:00+08:00'), 100.47), '2027-04-12');
  assert.equal(holidayAbroad(data, 'th', Date.parse('2027-04-14T09:00:00+07:00'), 100.5)?.name, 'Songkran Festival');
  assert.equal(holidayAbroad(data, 'LA', Date.parse('2027-04-14T09:00:00+07:00'), 102.6), null, 'a country not listed');
  assert.equal(holidayAbroad(null, 'TH', Date.now(), 100), null);
  forgetHolidaysAbroad();
  await assert.rejects(loadHolidaysAbroad({ fetchImpl: async () => new Response('', { status: 404 }) }));
  forgetHolidaysAbroad();
});
