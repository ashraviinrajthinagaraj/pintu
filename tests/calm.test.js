import test from 'node:test';
import assert from 'node:assert/strict';
import { CALM_PENALTY, calmest, hardMoments, tipFor } from '../js/calm.js';
import { Guidance, promptDistances } from '../js/guidance.js';
import { fetchRoutes, prepareTrip, resetRouting } from '../js/routing.js';
import { speech } from '../js/instructions.js';
import { bearing } from '../js/geo.js';
import { P, cityTrip } from './helpers/fixtures.js';

// A route as far as calm.js cares: its time and its manoeuvre types.
const route = (time, ...types) => ({ time, maneuvers: [{ type: 1 }, ...types.map((type) => ({ type })), { type: 4 }] });

test('a route\'s hard moments: right turns and U-turns cross the traffic, merges and roundabouts next', () => {
  const h = hardMoments(route(600, 10, 15, 12, 25, 26, 11, 20));
  assert.equal(h.right, 2);
  assert.equal(h.uturn, 1);
  assert.equal(h.merge, 1);
  assert.equal(h.roundabout, 1);
  assert.equal(h.score, 3 + 0.5 + 4 + 2 + 1.5 + 3 + 1);
  // Arriving, or a stop on the way, isn't a moment.
  assert.equal(hardMoments(route(60)).score, 0);
  assert.equal(hardMoments({ maneuvers: [{ type: 10, isStop: true }] }).score, 0);
});

test('the calmest route is offered when it is clearly calmer and not much slower', () => {
  const quick = route(1200, 10, 12, 10, 15);
  const calm = route(1380, 15, 15, 16);
  const slow = route(3000, 15);
  const c = calmest([quick, calm, slow]);
  assert.equal(c.index, 1);
  assert.equal(c.quickest, false);
  assert.deepEqual(c.fewer, { right: 2, left: 0, uturn: 1, merge: 0 });
  assert.equal(c.slower, 180);
  // More than a quarter longer, or more than 12 minutes: not worth it.
  assert.equal(calmest([quick, slow]).index, 0);
  assert.equal(calmest([route(3600, 10, 10), route(4500, 15)]).index, 0);
  // Hardly any calmer: the quickest stays.
  assert.equal(calmest([route(1200, 10, 15), route(1250, 15, 15, 15, 15, 15, 15)]).quickest, true);
  // The quickest is judged on the times given (traffic, say).
  const traffic = new Map([[quick, 1500], [calm, 1300]]);
  assert.equal(calmest([quick, calm], (r) => traffic.get(r)).index, 1);
  assert.equal(calmest([]), null);
});

test('a word for a new driver at the moments that need one', () => {
  assert.equal(tipFor('far', { type: 10 }), 'laneRight');
  assert.equal(tipFor('far', { type: 12 }), 'laneRight');
  assert.equal(tipFor('now', { type: 10 }), 'oncoming');
  assert.equal(tipFor('now', { type: 37 }), 'mirror');
  assert.equal(tipFor('far', { type: 26 }), 'giveWay');
  assert.equal(tipFor('far', { type: 21 }), 'laneLeft');
  assert.equal(tipFor('far', { type: 20 }), 'laneRight');
  assert.equal(tipFor('far', { type: 15 }), null);
  assert.equal(tipFor('now', { type: 15 }), null);
  assert.equal(tipFor('far', { type: 10, isStop: true }), null);
  assert.equal(tipFor('intro', { type: 10 }), null);
});

test('the word is said after the direction, unless the lanes on the map already say which', () => {
  const m = [{ type: 1 }, { type: 10, street_names: ['Jalan Tun Razak'] }];
  assert.equal(speech({ kind: 'far', index: 1, distance: 300, tip: 'laneRight' }, m, 'ms'),
    'Dalam 300 meter, belok kanan ke Jalan Tun Razak. Masuk ke lorong kanan awal-awal.');
  assert.equal(speech({ kind: 'now', index: 1, distance: 50, tip: 'oncoming' }, m, 'en'),
    'Turn right onto Jalan Tun Razak. Watch for oncoming traffic.');
  // Two lanes, the right one for the turn: the map's lane advice instead.
  const lanes = [{ directions: 2 }, { directions: 64, valid: 64, active: 64 }];
  const said = speech({ kind: 'far', index: 1, distance: 300, tip: 'laneRight' }, [m[0], { ...m[1], lanes }], 'en');
  assert.doesNotMatch(said, /early/);
  assert.equal(speech({ kind: 'far', index: 1, distance: 300 }, m, 'en'), 'In 300 metres, turn right onto Jalan Tun Razak.');
});

// Drives a route at a steady speed, collecting what's said.
function drive(r, g, kph = 40) {
  const v = kph / 3.6;
  const said = [];
  let time = 1e6;
  for (let s = 0; s <= r.length + 1; s += v) {
    let i = 0;
    while (i < r.cum.length - 2 && r.cum[i + 1] <= s) i++;
    const t = Math.min(1, (s - r.cum[i]) / (r.cum[i + 1] - r.cum[i] || 1));
    const a = r.coords[i], b = r.coords[i + 1];
    const st = g.update({ lng: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t, accuracy: 10, speed: v, heading: bearing(a, b), time });
    for (const p of st.prompts) said.push({ ...p, s, text: speech(p, r.maneuvers, 'ms') });
    time += 1000;
    if (st.arrived) break;
  }
  return said;
}

test('a new driver is told sooner, told again on the way, and told what to watch for', () => {
  const r = prepareTrip(cityTrip());
  const turn = r.maneuvers[1].beginDist;
  const usual = drive(r, new Guidance(r)).filter((p) => p.index === 1);
  const calm = drive(r, new Guidance(r, { newDriver: true })).filter((p) => p.index === 1);
  assert.deepEqual(usual.map((p) => p.kind), ['intro', 'far', 'now']);
  assert.deepEqual(calm.map((p) => p.kind), ['intro', 'far', 'far', 'now']);
  // The first telling further out, the second nearer, the last word sooner.
  assert.ok(turn - calm[1].s > turn - usual[1].s + 100);
  assert.ok(calm[2].again && turn - calm[2].s <= 200 && turn - calm[2].s > 120);
  assert.ok(turn - calm[3].s > turn - usual[2].s + 10);
  assert.match(calm[1].text, /^Dalam 500 meter, belok kanan ke Jalan Tun Razak\. Masuk ke lorong kanan awal-awal\.$/);
  assert.match(calm[2].text, /^Dalam 200 meter, belok kanan.*awal-awal\.$/);
  assert.equal(calm[3].text, 'Belok kanan ke Jalan Tun Razak. Awas kenderaan dari depan.');
  // The left turn after: told sooner, no word needed.
  const left = drive(r, new Guidance(r, { newDriver: true })).filter((p) => p.index === 2 && p.kind !== 'intro');
  assert.ok(left.every((p) => !p.tip));
  // Nothing is said twice the same way.
  const all = drive(r, new Guidance(r, { newDriver: true })).map((p) => p.text);
  assert.equal(new Set(all).size, all.length);
  // Walking is unchanged.
  assert.equal(new Guidance(r, { walking: true, newDriver: true }).newDriver, false);
});

test('a new driver\'s distances are longer at every speed', () => {
  for (const v of [5, 15, 25]) {
    const a = promptDistances(v), b = promptDistances(v, false, true);
    assert.ok(b.far > a.far && b.now > a.now && b.mid < b.far && b.mid > b.now, `${v}`);
  }
  assert.equal(promptDistances(25).mid, undefined);
});

test('the routing server is asked for fewer changes of road, tolls or not', async () => {
  resetRouting();
  const bodies = [];
  const fetchImpl = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ trip: cityTrip() }), { status: 200 });
  };
  const providers = [{ name: 'stadia', url: 'https://a.test/route', method: 'POST' }];
  const from = { lat: P.a[1], lng: P.a[0] }, to = { lat: P.d[1], lng: P.d[0] };
  await fetchRoutes({ from, to, mode: 'car', avoidTolls: true, calm: true }, { fetchImpl, providers });
  await fetchRoutes({ from, to, mode: 'motorcycle', calm: true }, { fetchImpl, providers });
  await fetchRoutes({ from, to, mode: 'walk', calm: true }, { fetchImpl, providers });
  await fetchRoutes({ from, to, mode: 'car' }, { fetchImpl, providers });
  assert.deepEqual(bodies[0].costing_options, { auto: { use_tolls: 0, maneuver_penalty: CALM_PENALTY } });
  assert.deepEqual(bodies[1].costing_options, { motorcycle: { maneuver_penalty: CALM_PENALTY } });
  assert.equal(bodies[2].costing_options, undefined);
  assert.equal(bodies[3].costing_options, undefined);
});
