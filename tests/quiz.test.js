import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, newQuiz, said, SIGN_SVG } from '../js/quiz.js';
import { tourQuery, parseTour, wikiFor, tourStops, tourNext, oneSentence } from '../js/tour.js';
import { cleanEntry, diaryLines } from '../js/diary.js';
import { RULES } from '../js/borders.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip, P } from './helpers/fixtures.js';

test('every question in four languages, with an answer among its options, why, and a source', () => {
  const ids = new Set();
  for (const q of QUESTIONS) {
    assert.ok(!ids.has(q.id), q.id);
    ids.add(q.id);
    for (const f of [q.text, q.why, ...q.options]) for (const lang of ['ms', 'en', 'zh', 'ta']) assert.ok(f[lang], `${q.id} ${lang}`);
    assert.ok(q.answer >= 0 && q.answer < q.options.length);
    assert.match(q.source.url, /^https:\/\//);
    if (q.sign) assert.ok(SIGN_SVG[q.sign], q.sign);
  }
});

test('ten at a time, shuffled, the answer following its option', () => {
  let n = 0;
  const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  const quiz = newQuiz(rand);
  assert.equal(quiz.length, 10);
  for (const q of quiz) {
    const original = QUESTIONS.find((x) => x.id === q.id);
    assert.equal(said(q.options[q.answer], 'en'), said(original.options[original.answer], 'en'));
  }
});

test('the tour: places with an article in the language spoken, spaced along the way', () => {
  const route = prepareTrip(buildTrip(P.a, [{ to: [101.7, 3.6], type: 1, street: 'Lebuhraya', kph: 100 }]));
  assert.match(tourQuery([3.1, 101.5, 3.4, 101.8]), /^\[out:json\]\[timeout:20\]\[bbox:3\.1,101\.5,3\.4,101\.8\];\(nwr\["place"~"\^\(city\|town\)\$"\]\["wikipedia"\];/);
  const places = parseTour({ elements: [
    { type: 'node', id: 1, lat: 3.30, lon: 101.705, tags: { place: 'town', name: 'Rawang', wikipedia: 'ms:Rawang', 'wikipedia:en': 'Rawang, Selangor' } },
    { type: 'node', id: 2, lat: 3.32, lon: 101.702, tags: { tourism: 'attraction', name: 'Dekat Sangat', wikipedia: 'ms:Dekat' } },
    { type: 'node', id: 3, lat: 3.45, lon: 101.71, tags: { place: 'town', name: 'Kuala Kubu Bharu', wikipedia: 'en:Kuala Kubu Bharu' } },
    { type: 'node', id: 4, lat: 3.40, lon: 101.9, tags: { place: 'town', name: 'Jauh', wikipedia: 'ms:Jauh' } },
  ] });
  assert.equal(places.length, 4);
  assert.deepEqual(wikiFor(places[0], 'en'), { lang: 'en', title: 'Rawang, Selangor' });
  const ms = tourStops(route, places, 'ms');
  assert.deepEqual(ms.map((p) => p.name), ['Rawang'], 'the next too close; one with no Malay article; one far off');
  const en = tourStops(route, places, 'en');
  assert.deepEqual(en.map((p) => p.name), ['Rawang', 'Kuala Kubu Bharu']);
  const told = new Set();
  assert.equal(tourNext(en, en[0].along - 3000, told), null);
  assert.equal(tourNext(en, en[0].along - 1000, told).name, 'Rawang');
  assert.equal(oneSentence({ extract: 'Rawang (Jawi: راوڠ) ialah sebuah bandar di Selangor. Ia terletak di utara.' }), 'Rawang ialah sebuah bandar di Selangor.');
});

test('a page of the diary, as words', () => {
  const e = cleanEntry({ at: Date.parse('2026-11-28T09:00:00+08:00'), from: 'Rumah', to: 'Ipoh', km: 205.4, s: 9000, states: ['Selangor', 'Perak'], stops: [{ name: 'R&R Tapah', at: Date.parse('2026-11-28T10:30:00+08:00') }], towns: ['Rawang', 'Tapah'], high: 120 });
  const lines = diaryLines(e, { t: (k, v) => `${k}:${JSON.stringify(v)}`, date: () => '28 Nov', clock: () => '10:30', distance: (m) => `${m / 1000} km`, duration: (s) => `${s}s` });
  assert.equal(lines[0], '28 Nov: Rumah → Ipoh');
  assert.equal(lines.length, 5, 'no highest point under 300 m');
  assert.match(lines[3], /R&R Tapah \(10:30\)/);
});

test('road rules over the border, for the two that are known', () => {
  assert.deepEqual(Object.keys(RULES).sort(), ['SG', 'TH']);
});
