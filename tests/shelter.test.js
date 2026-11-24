// Sheltering from the rain on a motorbike: where, and when it's gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLEAR_AHEAD_M, pickShelter, rainGone } from '../js/shelter.js';

const at = (along, extra = {}) => ({ name: `P${along}`, along, off: 30, side: 'left', ...extra });

test('the last place on your side you can reach with a little to spare before the rain', () => {
  const places = [at(1000), at(2500), at(3900), at(4600), at(6000)];
  assert.equal(pickShelter(places, { s: 0, rainS: 5000 }).name, 'P3900');
  // On the other side of a divided road, or a detour: no.
  assert.equal(pickShelter([at(2500), at(3900, { side: 'right' })], { s: 0, rainS: 5000 }).name, 'P2500');
  assert.equal(pickShelter([at(2500), at(3900, { off: 600 })], { s: 0, rainS: 5000 }).name, 'P2500');
  // One you're passing now is too late to turn into.
  assert.equal(pickShelter([at(150), at(2500)], { s: 0, rainS: 5000 }).name, 'P2500');
});

test('none before the rain: the first just inside it; none at all: null', () => {
  assert.equal(pickShelter([at(4500), at(5200), at(9000)], { s: 0, rainS: 5000 }).name, 'P4500');
  assert.equal(pickShelter([at(9000)], { s: 0, rainS: 5000 }), null);
  assert.equal(pickShelter([], { s: 0, rainS: 5000 }), null);
  // On the road itself (no side): fine.
  assert.equal(pickShelter([at(2000, { side: null })], { s: 0, rainS: 5000 }).name, 'P2000');
});

test('the rain has gone when there is none nearby and none on the road ahead', () => {
  assert.equal(rainGone(null, { first: null }, 1000), true);
  assert.equal(rainGone({ m: 1500, kind: 'rain' }, { first: null }, 1000), false);
  assert.equal(rainGone(null, { first: { s: 3000, kind: 'heavy' } }, 1000), false);
  assert.equal(rainGone(null, { first: { s: 1000 + CLEAR_AHEAD_M + 500, kind: 'rain' } }, 1000), true);
  assert.equal(rainGone(null, null, 0), true);
});
