import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BORDERS, COUNTRIES, borderAhead, crossingsOn, openAt, opensNext } from '../js/borders.js';
import { cumulative } from '../js/geo.js';

const states = JSON.parse(readFileSync(new URL('../data/states.json', import.meta.url), 'utf8')).features;
const line = (...coords) => { const cum = cumulative(coords); return { coords, cum, length: cum.at(-1) }; };
const at = (h, m = 0) => new Date(2026, 10, 25, h, m).getTime();

test('Alor Setar to Hat Yai: into Thailand at Bukit Kayu Hitam', () => {
  const r = line([100.37, 6.12], [100.40, 6.35], [100.417, 6.513], [100.43, 6.62], [100.47, 7.0]);
  const c = crossingsOn(r, states);
  assert.equal(c.length, 1);
  assert.equal(c[0].border.name, 'Bukit Kayu Hitam');
  assert.equal(c[0].into, 'TH');
  assert.ok(c[0].s > 40000 && c[0].s < 50000);
});

test('there and back: out at Rantau Panjang, home again the same way', () => {
  const r = line([102.10, 5.95], [101.98, 6.02], [101.96, 6.05], [101.90, 6.30], [101.96, 6.05], [101.98, 6.02], [102.05, 6.0]);
  const c = crossingsOn(r, states);
  assert.deepEqual(c.map((x) => [x.border.name, x.into]), [['Rantau Panjang', 'TH'], ['Rantau Panjang', 'MY']]);
});

test('Miri to Kuala Belait: into Brunei at Sungai Tujoh', () => {
  const c = crossingsOn(line([113.99, 4.39], [114.07, 4.585], [114.19, 4.58]), states);
  assert.deepEqual(c.map((x) => [x.border.name, x.into]), [['Sungai Tujoh', 'BN']]);
});

test('a bridge to Penang, or along a coast, is no border', () => {
  assert.deepEqual(crossingsOn(line([100.38, 5.36], [100.34, 5.36], [100.30, 5.40]), states), []);
  assert.deepEqual(crossingsOn(line([101.69, 3.14], [101.45, 2.9]), states), []);
});

test('open or shut when you get there, and when it opens next', () => {
  const bkh = BORDERS.find((b) => b.name === 'Bukit Kayu Hitam');
  const dw = BORDERS.find((b) => b.name === 'Durian Burung');
  assert.equal(openAt(bkh, at(5, 30)), false);
  assert.equal(openAt(bkh, at(23, 50)), true);
  assert.equal(openAt(dw, at(18, 10)), false);
  assert.equal(opensNext(dw, at(18, 10)), at(8) + 86400e3);
  assert.equal(openAt(BORDERS.find((b) => b.name === 'Tebedu'), at(12)), null, 'hours not known: not guessed');
  assert.equal(openAt(BORDERS.find((b) => b.name === 'Woodlands'), at(3)), true);
});

test('said 20 km before, and just after', () => {
  const c = [{ border: BORDERS[0], s: 50000, into: 'TH' }];
  assert.equal(borderAhead(c, 25000), null);
  assert.equal(borderAhead(c, 35000).kind, 'before');
  assert.equal(borderAhead(c, 51000).kind, 'after');
  assert.equal(borderAhead([{ ...c[0], into: 'MY' }], 45000), null);
});

test('what each country asks, and its numbers', () => {
  assert.deepEqual(COUNTRIES.TH.papers, ['passport', 'tdac', 'thInsurance', 'registration', 'authority']);
  assert.equal(COUNTRIES.BN.notes[0], 'bnTank');
  assert.ok(Object.values(COUNTRIES).every((c) => c.side === 'left' && c.police));
});
