// Pintu's own list of places: made into files, and found in them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACES_BASE, awayCost, cellAt, fileOf, filesFor, findInPlaces, forgetPlaces, howWell, nearlyStarts, typedOf, wordsOf } from '../js/place-index.js';
import { detailOf, filesOf, kindIndex, once, placed, wanted } from '../scripts/places-data.mjs';
import { find, putTogether, sameOne, settle } from '../js/find.js';

const KL = { lng: 101.6958, lat: 3.1478 };
const at = (name, detail, lng, lat, kind = 1, sure = 0.9) => ({ name, detail, street: true, lng, lat, kind, sure });
const PLACES = [
  at('Oriental Kopi', 'LG-29A, IOI City Mall, Putrajaya', 101.7145, 2.9694),
  at('Oriental Kopi 華陽', 'Midvalley Megamall LG, Kuala Lumpur', 101.6771, 3.1176),
  at('Orient Star Travel', 'Jalan Imbi, Kuala Lumpur', 101.712, 3.145, 33),
  at('Village Park Restaurant', '5, Jalan SS 21/37, Damansara Utama, Petaling Jaya', 101.6215, 3.1376),
  at("McDonald's Jalan Tun Perak", 'Wisma Teck Lee, Kuala Lumpur', 101.6975, 3.1485, 3),
  at('A&W', 'Bangunan Cahaya Suria, Kuala Lumpur', 101.6985, 3.146, 3),
  ...Array.from({ length: 60 }, (_, i) => at(`Restoran Nombor ${i}`, 'Kuala Lumpur', 101.6 + i * 0.01, 3.1 + (i % 7) * 0.01)),
];

// The files as they'd be on the branch, small ones, and how many were asked for.
function shelf(places = PLACES, most = 20) {
  forgetPlaces();
  const files = filesOf(places, most);
  const asked = [];
  const fetchImpl = async (url) => {
    const path = url.replace(PLACES_BASE, '');
    asked.push(path);
    if (path === 'regions.json') return new Response(JSON.stringify([{ id: 'my', home: true, boxes: [[99, 0, 120, 8]] }]));
    const text = files.get(path.replace(/^my\//, ''));
    return text == null ? new Response('', { status: 404 }) : new Response(text);
  };
  return { fetchImpl, asked, files };
}
const names = (hits) => hits.map((h) => h.p.name);

test('words: accents, apostrophes, A&W, numbers and Chinese', () => {
  assert.deepEqual(wordsOf("McDonald's IOI-City"), ['mcdonalds', 'ioi', 'city']);
  assert.deepEqual(wordsOf('A&W K.L. Sentral'), ['aw', 'kl', 'sentral']);
  assert.deepEqual(wordsOf('Hafız Mustafa Şahkulu'), ['hafiz', 'mustafa', 'sahkulu']);
  assert.deepEqual(wordsOf('Oriental Kopi 華陽'), ['oriental', 'kopi', '華陽']);
  assert.equal(fileOf('ori'), 'ori');
  assert.equal(fileOf('華陽'), 'u83ef-967d');
});

test('one file for the first letters, and nothing more asked as the rest is typed', async () => {
  const { fetchImpl, asked } = shelf();
  assert.deepEqual(names(await findInPlaces('ori', KL, { fetchImpl })).sort(), ['Orient Star Travel', 'Oriental Kopi', 'Oriental Kopi 華陽']);
  assert.deepEqual(asked, ['regions.json', 'my/index.json', 'my/ori.txt']);
  assert.deepEqual(names(await findInPlaces('oriental', KL, { fetchImpl })).sort(), ['Oriental Kopi', 'Oriental Kopi 華陽']);
  assert.equal(asked.length, 3);
  // A slip of the finger.
  assert.equal(names(await findInPlaces('orientel', KL, { fetchImpl })).length, 2);
});

test('where it is can be typed too, and short names', async () => {
  const { fetchImpl } = shelf();
  assert.deepEqual(names(await findInPlaces('oriental kopi ioi', KL, { fetchImpl })), ['Oriental Kopi']);
  assert.deepEqual(names(await findInPlaces('village park damansara', KL, { fetchImpl })), ['Village Park Restaurant']);
  assert.deepEqual(names(await findInPlaces('village park pj', KL, { fetchImpl })), ['Village Park Restaurant']);
  assert.deepEqual(names(await findInPlaces('a&w', KL, { fetchImpl })), ['A&W']);
  assert.deepEqual(names(await findInPlaces('mcdonald tun perak', KL, { fetchImpl })), ["McDonald's Jalan Tun Perak"]);
  assert.deepEqual(names(await findInPlaces('華陽', KL, { fetchImpl })), ['Oriental Kopi 華陽']);
  assert.deepEqual(await findInPlaces('starbucks', KL, { fetchImpl }), []);
});

test('a common word: those around you, from the squares near you', async () => {
  const { fetchImpl, files } = shelf();
  assert.ok(JSON.parse(files.get('index.json')).heavy.includes('res'));
  const hits = await findInPlaces('restoran', { lng: 101.6, lat: 3.1 }, { fetchImpl });
  assert.equal(hits[0].p.name, 'Restoran Nombor 0');
  assert.ok(hits.length >= 10);
});

test('which files: the rarest word, not the common one', () => {
  const heavy = new Set(['nas', 'kan', 'kanda', 'pel']);
  assert.deepEqual(filesFor(typedOf('nasi kandar pelita'), heavy).map((f) => f.key), ['pelit', 'kanda']);
  assert.deepEqual(filesFor(typedOf('zus coffee'), new Set(['cof', 'coffe'])).map((f) => [f.key, f.common]), [['zus', false], ['coffe', true]]);
});

test('how well a name answers, and how much far away costs', () => {
  const p = (name, detail = '') => howWell({ name, detail }, typedOf('zus coffee'));
  assert.equal(p('ZUS Coffee'), 100);
  assert.ok(p('ZUS Coffee Bangsar') > p('Rumah ZUS Coffee and Friends'));
  assert.equal(p('Coffee Bean'), 0);
  assert.ok(awayCost(1000) < 6 && awayCost(300000) === 48);
  assert.equal(nearlyStarts('starbucks', 'starbuks'), true);
  assert.equal(nearlyStarts('petronas', 'persona'), false);
});

test('left out: someone\'s own home, a phone number for a name, and pins put on the town', () => {
  for (const n of ['Rumah Mak', 'My Home Sweet Home', 'Rumah kami, Bangi', '012-345 6789 0', 'https://x.com/a', '...', 'X']) assert.equal(wanted(n), false, n);
  for (const n of ['Rumah Makan Padang', '99 Speedmart 1234', '華陽', 'Homestay Tok Ayah', 'A&W']) assert.equal(wanted(n), true, n);
  const town = Array.from({ length: 5 }, (_, i) => ({ ...at(`Kedai ${i}`, 'Ipoh', 101.08, 4.6), street: false }));
  assert.equal(placed([...town, at('Kedai Betul', 'Jalan Sultan, Ipoh', 101.08, 4.6)]).length, 1);
  assert.equal(once([at('KFC', 'a', 101.7, 3.1, 3, 0.6), at('KFC', 'b', 101.7003, 3.1, 3, 0.9), at('KFC', 'c', 101.8, 3.1)]).map((p) => p.detail).join(), 'b,c');
  assert.equal(detailOf('Jalan SS 2/24, Petaling Jaya', 'Petaling Jaya'), 'Jalan SS 2/24, Petaling Jaya');
  assert.equal(detailOf('', 'Ipoh'), 'Ipoh');
  assert.equal(kindIndex('gas_station'), 14);
  assert.equal(cellAt(2, 101.7, 3.1), '2_101_3');
});

test('everything in one list: one place once, the well known first, addresses first for an address', () => {
  const named = [{ name: 'Suria KLCC', detail: 'Kuala Lumpur', lng: 101.7117, lat: 3.158, kind: ['mall', 'shop'], osm: 'way/1' }, { name: 'KLCC Park', detail: 'Kuala Lumpur', lng: 101.7135, lat: 3.1555 }];
  const listed = [
    { p: { name: 'Suria KLCC', detail: 'Level 1', lng: 101.7119, lat: 3.1581, kind: ['mall', 'shop'] }, score: 80 },
    { p: { name: 'KLCC Dental', detail: 'Kuala Lumpur', lng: 101.712, lat: 3.157, kind: ['clinic', 'amenity'] }, score: 60 },
  ];
  const list = putTogether('klcc', KL, { named, listed });
  assert.deepEqual(list.map((p) => p.name), ['Suria KLCC', 'KLCC Park', 'KLCC Dental']);
  assert.equal(list[0].osm, 'way/1', 'OpenStreetMap\'s own kept, for its hours');
  const addresses = [{ name: '12 Jalan SS 2/24', detail: 'Petaling Jaya', lng: 101.6205, lat: 3.1101, address: true }];
  assert.equal(putTogether('12 jalan ss2/24', KL, { named, addresses })[0].name, '12 Jalan SS 2/24');
  const kept = [{ name: 'KLCC Park', detail: 'Kuala Lumpur', lng: 101.7135, lat: 3.1555 }, { name: 'Ipoh', detail: '', lng: 101, lat: 4.6 }];
  assert.deepEqual(putTogether('klcc', KL, { kept, named }).map((p) => p.name), ['KLCC Park', 'Suria KLCC'], 'where you\'ve been, first');
  assert.equal(sameOne({ name: 'KFC', lng: 101.7, lat: 3.1 }, { name: 'KFC TEG', lng: 101.7005, lat: 3.1 }), true);
  assert.equal(sameOne({ name: 'KFC', lng: 101.7, lat: 3.1 }, { name: 'KFC', lng: 101.71, lat: 3.1 }), false);
});

test('a mall by its name is the building, before a page of that name pinned in another town', () => {
  const malls = { grid: new Map(), list: [{ name: 'IOI City Mall', box: [101.711, 2.967, 101.716, 2.972], area: 2e-5, rings: [] }, { name: 'Mid Valley Megamall', box: [101.675, 3.116, 101.679, 3.119], area: 8e-6, rings: [] }] };
  const listed = [
    { p: { name: 'IOI City Mall', detail: 'Ulu Bernam', lng: 101.4, lat: 3.7, kind: ['mall', 'shop'] }, score: 90 },
    { p: { name: 'KFC', detail: 'IOI City Mall', lng: 101.713, lat: 2.97, kind: ['fast_food', 'amenity'] }, score: 50 },
  ];
  assert.deepEqual(putTogether('ioi city mall', KL, { listed }, malls).map((p) => p.name), ['IOI City Mall', 'KFC']);
  assert.ok(Math.abs(putTogether('ioi city mall', KL, { listed }, malls)[0].lat - 2.9695) < 0.001);
  assert.equal(putTogether('mid valley', KL, { listed: [{ p: { name: 'Mid Valley', detail: 'Petaling Jaya', lng: 101.64, lat: 3.1, kind: null }, score: 60 }] }, malls)[0].name, 'Mid Valley Megamall');
  // A state or a city searched for comes before the restaurants called after it.
  const named = [{ name: 'Pulau Pinang', detail: 'Malaysia', lng: 100.25, lat: 5.4, kind: ['state', 'place'], big: true }];
  assert.equal(putTogether('penang', KL, { named, listed: [{ p: { name: 'Penang Hotwok KL', detail: '', lng: 101.696, lat: 3.147 }, score: 82 }] })[0].name, 'Pulau Pinang');
});

test('each answer shown as it comes, and what\'s been up a while stays put', async () => {
  const p = (name, lng = 101.7) => ({ name, detail: '', lng, lat: 3.15 });
  const wait = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));
  const seen = [];
  const sources = { malls: () => null, inList: () => wait(5, [{ p: p('Kopi Satu', 101.71), score: 60 }]), byName: () => wait(30, [p('Kopi Dua', 101.72)]), byAddress: () => wait(60, [p('Kopi Tiga', 101.73)]) };
  const all = await find('kopi', { near: KL, wait: false, server: 'x', sources, on: (list, { done }) => seen.push([list.length, done]) });
  assert.deepEqual(seen, [[1, false], [2, false], [3, true]]);
  assert.equal(all.length, 3);
  // The main search down: what the others found is still shown; nothing at all is an error.
  const down = { ...sources, byName: async () => { throw new Error('500'); } };
  assert.equal((await find('kopi', { near: KL, wait: false, sources: down })).length, 1);
  await assert.rejects(find('kopi', { near: KL, wait: false, sources: { ...down, inList: async () => [] } }));
  const a = p('A'), b = p('B', 101.8), c = p('C', 101.9);
  assert.deepEqual(settle([a, b], [c, b, a], 100), [c, b, a]);
  assert.deepEqual(settle([a, b], [c, b, a], 900), [a, b, c]);
});
