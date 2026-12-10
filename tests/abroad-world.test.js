import test from 'node:test';
import assert from 'node:assert/strict';
import { ALCOHOL, KIT, ROAD_LIMITS, WINTER, alcoholFor, kitFor, roadLimitsFor, winterNow } from '../js/road-rules.js';
import { NO_BOOTH, VIGNETTE, payAhead } from '../js/tolls-abroad.js';
import { FCDO_SLUG, adviceOf, advicePage, loadAdvice } from '../js/travel-advice.js';
import { calendarOf, datesIn, hajjSeason, holyOnRoute, weekendOf } from '../js/local-ways.js';
import { DUTY_PHONE, MISSIONS, embassyQuery, parseEmbassies } from '../js/embassy.js';
import { lezQuery, parseZones, platesOnRoute, zonesOnRoute } from '../js/zones.js';
import { CURRENCY, WORLD_FX_URL, fmtMoneyExact, loadWorldRates, worldRatesOf } from '../js/fx.js';
import { COUNTRY_LANG, phraseLang, phrasesFor } from '../js/phrases.js';
import { snowOn } from '../js/weather.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

test('road rules: the usual limits, alcohol, what must be in the car, and winter tyres in season', () => {
  assert.deepEqual(roadLimitsFor('tr'), ['50', '90–110', '120–140']);
  assert.equal(roadLimitsFor('XX'), null);
  assert.equal(alcoholFor('MY'), '0.05', 'Malaysia\'s limit since 2020');
  assert.equal(alcoholFor('SA'), 'banned');
  assert.equal(alcoholFor('CZ'), '0');
  assert.equal(alcoholFor('XX'), null);
  assert.deepEqual(kitFor('TR'), ['firstAid', 'extinguisher', 'triangles2'], 'two triangles, said once');
  assert.deepEqual(kitFor('FR'), ['triangle', 'vest']);
  assert.equal(kitFor('MY'), null);
  for (const [cc, v] of Object.entries(ROAD_LIMITS)) {
    assert.match(cc, /^[A-Z]{2}$/);
    assert.equal(v.length, 3);
    for (const x of v) assert.ok(x === null || /^\d{2,3}(–\d{2,3})?$/.test(x), `${cc} ${x}`);
  }
  for (const [cc, v] of Object.entries(ALCOHOL)) assert.ok(/^(banned|0|0?\.\d+)$/.test(v), `${cc} ${v}`);
  for (const list of Object.values(KIT)) assert.ok(list.length);
  // Austria: 1 November to 15 April; a summer drive says nothing.
  assert.equal(winterNow('AT', Date.UTC(2026, 11, 10)).when, 'conditions');
  assert.equal(winterNow('AT', Date.UTC(2026, 6, 1)), null);
  assert.ok(winterNow('AT', Date.UTC(2026, 9, 20)), 'three weeks before, worth knowing');
  assert.equal(winterNow('RU', Date.UTC(2026, 2, 15)), null, 'Russia\'s ends with February');
  assert.equal(winterNow('DE', Date.UTC(2027, 0, 5)).when, 'situational');
  assert.equal(winterNow('MY'), null);
  assert.ok(Object.keys(WINTER).every((cc) => /^[A-Z]{2}$/.test(cc)));
});

test('roads you can\'t pay for at a booth: vignettes wherever the route goes, electronic tolls only with tolls', () => {
  assert.deepEqual(payAhead(['MY', 'TH']), []);
  assert.deepEqual(payAhead(['DE', 'AT', 'AT'], { hasToll: false }), [{ cc: 'AT', kind: 'vignette', how: 'motorways' }]);
  assert.deepEqual(payAhead(['TR'], { hasToll: false }), [], 'no tolls on the way');
  assert.deepEqual(payAhead(['TR'], { hasToll: true }), [{ cc: 'TR', kind: 'noBooth', how: 'hgs' }]);
  assert.deepEqual(payAhead(['TR'], { hasToll: true, home: 'TR' }), [], 'your own country\'s you know');
  assert.equal(VIGNETTE.CH, 'year');
  assert.equal(VIGNETTE.MD, 'all');
  assert.equal(NO_BOOTH.NO, 'autopass');
});

test('travel advice: the UK government\'s page for each country, its worst warning and when it changed', async () => {
  assert.equal(advicePage('TR'), 'https://www.gov.uk/foreign-travel-advice/turkey');
  assert.equal(advicePage('SA'), 'https://www.gov.uk/foreign-travel-advice/saudi-arabia');
  assert.equal(advicePage('US'), 'https://www.gov.uk/foreign-travel-advice/usa');
  assert.equal(advicePage('GB'), null, 'none for its own country');
  assert.ok(Object.keys(FCDO_SLUG).length > 200);
  assert.deepEqual(adviceOf({ details: { alert_status: ['avoid_all_but_essential_travel_to_parts', 'avoid_all_travel_to_parts'] }, public_updated_at: '2026-11-18T16:36:28+00:00' }), { level: 'avoid_all_travel_to_parts', updated: '2026-11-18' });
  assert.equal(adviceOf({ details: { alert_status: [] }, public_updated_at: '2026-01-02T00:00:00Z' }).level, 'none');
  assert.equal(adviceOf({}), null);
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  let asked = 0;
  const fetchImpl = async (u) => { asked++; assert.match(String(u), /\/api\/content\/foreign-travel-advice\/venezuela$/); return new Response(JSON.stringify({ details: { alert_status: ['avoid_all_travel_to_parts'] }, public_updated_at: '2026-12-01T10:00:00Z' })); };
  assert.equal((await loadAdvice('VE', { fetchImpl, now: 1000 })).level, 'avoid_all_travel_to_parts');
  await loadAdvice('VE', { fetchImpl, now: 2000 });
  assert.equal(asked, 1, 'kept for half a day');
  assert.equal(await loadAdvice('XX', { fetchImpl }), null);
});

test('local ways: weekends on Friday, the calendars there, and Makkah with the weeks of Hajj', () => {
  assert.deepEqual(weekendOf('SA'), [5, 6]);
  assert.deepEqual(weekendOf('IR'), [5]);
  assert.deepEqual(weekendOf('BN'), [5, 0]);
  assert.equal(weekendOf('AE'), null, 'Saturday and Sunday since 2022');
  assert.equal(calendarOf('SA'), 'islamic-umalqura');
  assert.equal(calendarOf('IR'), 'persian');
  const d = datesIn('islamic-umalqura', Date.UTC(2026, 11, 10, 6));
  assert.deepEqual([d.year, d.month], [1448, 7]);
  assert.equal(hajjSeason(Date.UTC(2026, 4, 20)), true);
  assert.equal(hajjSeason(Date.UTC(2026, 11, 10)), false);
  assert.deepEqual(holyOnRoute([[39.2, 21.5], [39.6, 21.45], [39.82, 21.42]]).map((h) => h.id), ['makkah']);
  assert.deepEqual(holyOnRoute([[46.7, 24.7], [46.8, 24.8]]), []);
});

test('your embassy: asked of the map for your own country, nearest first, a mission to the UN left out', () => {
  assert.match(embassyQuery('MY', 41.0, 29.0), /nwr\["office"="diplomatic"\]\["country"="MY"\]\(around:1000000,41\.0000,29\.0000\);nwr\["amenity"="embassy"\]\["country"="MY"\]/);
  const els = [
    { type: 'node', id: 1, lat: 41.08, lon: 29.01, tags: { office: 'diplomatic', diplomatic: 'consulate', country: 'MY', name: 'Malaysia Consulate General', 'contact:phone': '+90 212 000 0000' } },
    { type: 'way', id: 2, center: { lat: 39.9, lon: 32.85 }, tags: { office: 'diplomatic', diplomatic: 'embassy', country: 'MY', name: 'Embassy of Malaysia' } },
    { type: 'node', id: 3, lat: 41.0801, lon: 29.0101, tags: { office: 'diplomatic', diplomatic: 'consulate', country: 'MY', name: 'Same office, mapped twice' } },
    { type: 'node', id: 4, lat: 40.0, lon: 33.0, tags: { office: 'diplomatic', diplomatic: 'permanent_mission', country: 'MY' } },
    { type: 'node', id: 5, lat: 38.4, lon: 27.1, tags: { office: 'diplomatic', diplomatic: 'consulate', consulate: 'honorary_consul', country: 'MY', phone: 'call us' } },
  ];
  const list = parseEmbassies({ elements: els }, { lat: 41.0, lng: 29.0 });
  assert.deepEqual(list.map((e) => [e.id, e.kind]), [['node/1', 'consulate'], ['node/5', 'honorary'], ['way/2', 'embassy']]);
  assert.equal(list[0].phone, '+90 212 000 0000');
  assert.equal(list[1].phone, '', 'only a number that\'s a number');
  assert.match(MISSIONS.MY, /^https:\/\/www\.kln\.gov\.my\//);
  assert.equal(DUTY_PHONE.MY, '+60388874570');
});

test('low-emission zones the route goes into, from ways joined into rings, and number-plate days', () => {
  const route = prepareTrip(buildTrip([2.20, 48.85], [{ to: [2.45, 48.85], kph: 50 }]));
  const json = { elements: [
    // Paris's, as a relation of two ways meeting end to end.
    { type: 'relation', id: 9, tags: { boundary: 'low_emission_zone', name: 'ZFE-m Grand Paris' }, members: [
      { type: 'way', role: 'outer', geometry: [{ lat: 48.80, lon: 2.30 }, { lat: 48.80, lon: 2.40 }, { lat: 48.90, lon: 2.40 }] },
      { type: 'way', role: 'outer', geometry: [{ lat: 48.80, lon: 2.30 }, { lat: 48.90, lon: 2.30 }, { lat: 48.90, lon: 2.40 }] },
    ] },
    { type: 'way', id: 8, tags: { boundary: 'low_emission_zone', name: 'Away' }, geometry: [{ lat: 1, lon: 1 }, { lat: 1, lon: 2 }, { lat: 2, lon: 2 }, { lat: 1, lon: 1 }] },
    { type: 'way', id: 7, tags: {}, geometry: [{ lat: 1, lon: 1 }] },
  ] };
  const zones = parseZones(json);
  assert.deepEqual(zones.map((z) => z.name), ['ZFE-m Grand Paris', 'Away']);
  const on = zonesOnRoute(route, zones);
  assert.equal(on.length, 1);
  assert.equal(on[0].zone.name, 'ZFE-m Grand Paris');
  assert.ok(on[0].s > 5000 && on[0].s < 9000, String(on[0].s));
  assert.match(lezQuery([1, 2, 3, 4]), /relation\["boundary"="low_emission_zone"\]\(1,2,3,4\);way\["boundary"="low_emission_zone"\]\(1,2,3,4\);\);out geom tags;/);
  const jakarta = prepareTrip(buildTrip([106.70, -6.30], [{ to: [106.83, -6.20], kph: 50 }]));
  assert.deepEqual(platesOnRoute(jakarta).map((c) => c.id), ['jakarta']);
  assert.deepEqual(platesOnRoute(route), []);
});

test('money for anyone: every country\'s currency, and Frankfurter\'s rates against your own', async () => {
  assert.equal(CURRENCY.TR, 'try');
  assert.equal(CURRENCY.UG, 'ugx');
  assert.equal(CURRENCY.VE, 'ves');
  assert.equal(CURRENCY.BG, 'eur', 'since 2026');
  assert.ok(Object.keys(CURRENCY).length > 220);
  assert.equal(WORLD_FX_URL('try'), 'https://api.frankfurter.dev/v2/rates?base=TRY');
  const rates = worldRatesOf([{ date: '2026-12-08', base: 'TRY', quote: 'ADA', rate: 2 }, { date: '2026-12-09', base: 'TRY', quote: 'THB', rate: 0.8 }, { quote: 'X', rate: 0 }], 'TRY');
  assert.equal(rates.date, '2026-12-09');
  assert.equal(rates.thb, 1.25, 'lira for one baht');
  assert.equal(rates.x, undefined);
  assert.equal(worldRatesOf([], 'MYR'), null);
  assert.equal(fmtMoneyExact(13.05, 'myr'), 'RM13.05');
  assert.equal(fmtMoneyExact(2.714, 'eur', 'en-MY'), '€2.71');
  assert.match(fmtMoneyExact(5, 'aud', 'en-MY'), /^AUD\s?5\.00$/, 'not a bare $');
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  let asked = 0;
  const fetchImpl = async () => { asked++; return new Response(JSON.stringify([{ date: '2026-12-09', base: 'EUR', quote: 'TRY', rate: 50 }])); };
  assert.equal((await loadWorldRates('eur', { fetchImpl, now: 1 })).try, 0.02);
  await loadWorldRates('eur', { fetchImpl, now: 2 });
  assert.equal(asked, 1);
});

test('phrases for much of the world: by the language spoken there, with how to say them where needed', () => {
  assert.equal(phraseLang('TH'), 'TH', 'Thailand has its own');
  assert.equal(phraseLang('TR'), 'tr');
  assert.equal(phraseLang('VE'), 'es');
  assert.equal(phraseLang('SA'), 'ar');
  assert.equal(phraseLang('MY'), null);
  const tr = phrasesFor('TR', 'ms');
  assert.equal(tr.tag, 'tr-TR');
  assert.equal(tr.list.length, 13);
  assert.deepEqual([tr.list[4].text, tr.list[4].mean], ['Depoyu doldurun, lütfen', 'Isi minyak penuh']);
  const ar = phrasesFor('SA', 'en');
  assert.deepEqual([ar.list[1].text, ar.list[1].say, ar.list[1].mean], ['شكراً', 'shukran', 'Thank you']);
  assert.equal(phrasesFor('RU', 'zh').list[12].mean, '医院在哪里？');
  for (const cc of Object.keys(COUNTRY_LANG)) assert.equal(phrasesFor(cc, 'ta').list.length, 13, cc);
});

test('snow and ice on the way: snow by its codes, ice by freezing rain or wet at 0°C', () => {
  const p = (s, code, temp, mm = 0) => ({ s, at: s * 1000, known: true, code, temp, mm });
  assert.equal(snowOn([p(0, 3, 5), p(1000, 61, 3, 2)]), null);
  assert.deepEqual(snowOn([p(0, 3, 5), p(2000, 73, -2, 1)]), { s: 2000, at: 2000000, kind: 'snow', temp: -2 });
  assert.equal(snowOn([p(0, 66, 1, 1)]).kind, 'ice');
  assert.equal(snowOn([p(0, 61, -1, 0.5)]).kind, 'ice', 'rain at freezing');
  assert.equal(snowOn([p(0, 3, -5, 0)]), null, 'cold and dry is fine');
});
