import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FLAG_BAR, MOTIFS, WHATS_NEW, festivalOn, greetingAt, justUpdated, motifSvg, newer, waitingFor } from '../js/splash.js';
import { CONFIG } from '../js/config.js';
import { STRINGS_FOR_TEST as STRINGS, loadAllLangs } from '../js/i18n.js';

await loadAllLangs();

const at = (h, m = 0) => new Date(2026, 10, 29, h, m);

test('the greeting goes with the hour', () => {
  assert.equal(greetingAt(at(4, 59)), 'greetEvening');
  assert.equal(greetingAt(at(5)), 'greetMorning');
  assert.equal(greetingAt(at(11, 59)), 'greetMorning');
  assert.equal(greetingAt(at(12)), 'greetMidday');
  assert.equal(greetingAt(at(14)), 'greetAfternoon');
  assert.equal(greetingAt(at(18, 59)), 'greetAfternoon');
  assert.equal(greetingAt(at(19)), 'greetEvening');
  assert.equal(greetingAt(at(0, 30)), 'greetEvening');
});

test('on a festival, its greeting, wherever it\'s a holiday', () => {
  const holidays = JSON.parse(readFileSync(new URL('../data/holidays.json', import.meta.url), 'utf8'));
  assert.deepEqual(festivalOn(holidays, '2026-12-25'), { key: 'festChristmas', motif: 'star', accent: '#F4C542' });
  assert.equal(festivalOn(holidays, '2026-12-11'), null, 'a Sultan\'s birthday is a holiday, not a festival to greet');
  assert.equal(festivalOn(holidays, '2026-12-01'), null);
  const day = (en) => holidays.public.find((h) => h.en === en)?.date;
  assert.equal(festivalOn(holidays, day('Deepavali')).motif, 'lamp');
  assert.equal(festivalOn(holidays, day('Hari Raya Puasa')).key, 'festRaya');
  assert.equal(festivalOn(holidays, day('Hari Raya Puasa (second day)')).key, 'festRaya', 'the second day too');
  assert.equal(festivalOn(holidays, day('Chinese New Year')).motif, 'lantern');
  assert.equal(festivalOn(holidays, day('Gawai Dayak')).key, 'festGawai', 'Sarawak\'s, said to everyone');
  assert.equal(festivalOn(holidays, day('National Day')).accent, 'flag');
  assert.match(FLAG_BAR, /#CC0001.*#010066.*#FFCC00/);
  assert.equal(festivalOn(null, '2026-12-25'), null);
});

test('every greeting and drawing is there, in every language', () => {
  const keys = ['greetMorning', 'greetMidday', 'greetAfternoon', 'greetEvening', 'splashUpdated', 'splashMap', 'splashSlow', 'splashOffline',
    'festRaya', 'festHaji', 'festCny', 'festDeepavali', 'festChristmas', 'festWesak', 'festThaipusam', 'festGawai', 'festKaamatan', 'festHijrah', 'festMaulid', 'festRamadan', 'festMerdeka', 'festMalaysia', 'festNewYear'];
  for (const lang of ['ms', 'en', 'zh', 'ta']) for (const k of keys) assert.ok(STRINGS[lang]?.[k], `${lang} ${k}`);
  for (const name of Object.keys(MOTIFS)) assert.match(motifSvg(name), /^<svg viewBox="0 0 24 24" aria-hidden="true">.+<\/svg>$/);
  assert.equal(motifSvg(null), '');
  // What's new in this version, in every language.
  for (const lang of ['ms', 'en', 'zh', 'ta', 'tr', 'es', 'ru', 'ar']) assert.ok(WHATS_NEW[CONFIG.version]?.[lang], `what's new in ${CONFIG.version}, ${lang}`);
});

test('just updated: from an older version, or from before Pintu kept which', () => {
  assert.equal(newer('0.10.79', '0.10.78'), true);
  assert.equal(newer('0.11.0', '0.10.99'), true);
  assert.equal(newer('0.10.78', '0.10.79'), false);
  assert.equal(newer('0.10.79', '0.10.79'), false);
  assert.equal(justUpdated({ seen: '0.10.78', current: '0.10.79' }), true);
  assert.equal(justUpdated({ seen: '0.10.79', current: '0.10.79' }), false);
  assert.equal(justUpdated({ seen: '0.10.80', current: '0.10.79' }), false, 'gone back a version: nothing new to say');
  assert.equal(justUpdated({ seen: null, current: '0.10.79', usedBefore: true }), true);
  assert.equal(justUpdated({ seen: null, current: '0.10.79', usedBefore: false }), false, 'opened for the first time');
});

test('taking a while: what it\'s waiting for', () => {
  assert.equal(waitingFor({ online: false }), 'splashOffline');
  assert.equal(waitingFor({ online: true, connection: { effectiveType: '2g' } }), 'splashSlow');
  assert.equal(waitingFor({ online: true, connection: { effectiveType: '4g', rtt: 1500 } }), 'splashSlow');
  assert.equal(waitingFor({ online: true, connection: { effectiveType: '4g', rtt: 100 } }), 'splashMap');
  assert.equal(waitingFor({ online: true }), 'splashMap');
});
