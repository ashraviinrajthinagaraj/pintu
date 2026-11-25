import test from 'node:test';
import assert from 'node:assert/strict';
import { fmtRM, ratesOf, toRinggit } from '../js/fx.js';
import { fillAhead, lastStation } from '../js/fillup.js';

test("Bank Negara's middle rates, per unit whichever way they're quoted", () => {
  const r = ratesOf([
    { date: '2026-11-25', rate_type: 'buying', sgd: 3.29, thb: 12.9, idr: 0.0277, bnd: 3.28 },
    { date: '2026-11-25', rate_type: 'middle', sgd: 3.3012, thb: 12.95, idr: 0.02791, bnd: 3.2999, usd: 4.31 },
  ]);
  assert.equal(r.date, '2026-11-25');
  assert.equal(r.sgd, 3.3012);
  assert.ok(Math.abs(r.thb - 0.1295) < 1e-9, 'baht per 100 made per one');
  assert.ok(Math.abs(r.idr - 0.0002791) < 1e-12);
  assert.equal(ratesOf({ data: [{ date: 'x', rate_type: 'middle', sgd: 3.3, thb: 0.13 }] }).thb, 0.13, 'already per one');
  assert.equal(ratesOf([]), null);
  assert.equal(fmtRM(toRinggit(40, 'sgd', r)), 'RM132');
  assert.equal(fmtRM(toRinggit(2, 'sgd', r)), 'RM6.60');
});

test('the last petrol station before the border, and said before it', () => {
  const stations = [{ along: 10000, name: 'Far back' }, { along: 41000, name: 'Shell Bukit Kayu Hitam' }, { along: 45500, name: 'After' }];
  const st = lastStation(stations, 45000);
  assert.equal(st.name, 'Shell Bukit Kayu Hitam');
  assert.equal(lastStation(stations, 200000), null, 'none within 60 km before');
  const fills = [{ station: st, into: 'TH' }];
  assert.equal(fillAhead(fills, 20000), null);
  assert.equal(fillAhead(fills, 30000).ahead, 11000);
  assert.equal(fillAhead(fills, 42000), null);
});
