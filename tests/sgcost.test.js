import test from 'node:test';
import assert from 'node:assert/strict';
import { sgCharges, sgTotal } from '../js/sgcost.js';

const at = (y, m, d, h) => new Date(y, m - 1, d, h).getTime();

test('2026: VEP S$35 on a weekday, ERP S$5 a day; free VEP on weekends and in the evening', () => {
  const wed = sgCharges(at(2026, 12, 2, 9));
  assert.deepEqual([wed.rules, wed.vep, wed.erp, wed.eveningFree], [2026, 35, 5, false]);
  assert.equal(sgTotal(wed), 40);
  const sat = sgCharges(at(2026, 12, 5, 9));
  assert.equal(sat.vep, 0);
  assert.equal(sgTotal(sat), 5);
  const evening = sgCharges(at(2026, 12, 2, 18));
  assert.ok(evening.eveningFree);
  assert.equal(sgTotal(evening), 5, 'if out by 2 am');
});

test('from 2027: VEP S$50 on weekdays, ERP S$10 a day but Sunday, no free hours', () => {
  const mon = sgCharges(at(2027, 1, 4, 18));
  assert.deepEqual([mon.rules, mon.vep, mon.erp, mon.eveningFree], [2027, 50, 10, false]);
  assert.equal(sgTotal(mon), 60);
  assert.equal(sgTotal(sgCharges(at(2027, 1, 9, 10))), 10, 'Saturday: ERP only');
  assert.equal(sgTotal(sgCharges(at(2027, 1, 10, 10))), 0, 'Sunday: nothing');
});
