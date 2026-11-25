import test from 'node:test';
import assert from 'node:assert/strict';
import { trainToThailand } from '../js/trains.js';
import { BORDERS } from '../js/borders.js';

const at = (name, into) => ({ border: BORDERS.find((b) => b.name === name), into });

test('the train into Thailand is offered from the north-west crossings only', () => {
  assert.equal(trainToThailand(at('Bukit Kayu Hitam', 'TH')), true);
  assert.equal(trainToThailand(at('Padang Besar', 'TH')), true);
  assert.equal(trainToThailand(at('Rantau Panjang', 'TH')), false, 'no train over from Kelantan');
  assert.equal(trainToThailand(at('Bukit Kayu Hitam', 'MY')), false, 'coming home');
  assert.equal(trainToThailand(at('Tedungan', 'BN')), false);
  assert.equal(trainToThailand(null), false);
});
