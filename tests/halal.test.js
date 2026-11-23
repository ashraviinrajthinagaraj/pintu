// Halal food: what OpenStreetMap and a shop's name say, sorted for the filter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { halalFirst, halalOf } from '../js/halal.js';
import { parseNearby, rankNearby } from '../js/nearby.js';
import { parseElements } from '../js/places.js';

test('marked halal, likely halal, not halal, or not known', () => {
  const cases = [
    [{ name: 'Restoran Seri Melayu', tags: { 'diet:halal': 'yes' } }, 'yes'],
    [{ name: 'Kedai Kopi Ah Seng', tags: { 'diet:halal': 'only' } }, 'yes'],
    [{ name: 'Restoran Halal Ali', tags: {} }, 'yes'],
    [{ name: 'Kedai Makan', tags: { halal: 'yes' } }, 'yes'],
    [{ name: 'Restoran Nasi Kandar Pelita', tags: { cuisine: 'indian' } }, 'likely'],
    [{ name: 'Warung Mak Jah', tags: { cuisine: 'malay;seafood' } }, 'likely'],
    [{ name: "McDonald's", brand: "McDonald's", tags: {} }, 'likely'],
    [{ name: 'KFC Ampang', tags: {} }, 'likely'],
    [{ name: 'Al-Rawsha Shawarma', tags: {} }, 'likely'],
    [{ name: 'Bak Kut Teh Klang', tags: {} }, 'no'],
    [{ name: 'Restoran Siu Yuk', tags: {} }, 'no'],
    [{ name: 'Kedai Babi Panggang', tags: {} }, 'no'],
    [{ name: 'Some Restaurant', tags: { 'diet:halal': 'no' } }, 'no'],
    [{ name: 'The Craft Beer Pub', tags: {} }, 'no'],
    [{ name: '肉骨茶', tags: {} }, 'no'],
    [{ name: 'Dim Sum Place', tags: { cuisine: 'chinese;pork' } }, 'no'],
    [{ name: 'Kopitiam', tags: { 'drink:beer': 'yes' } }, 'no'],
    [{ name: 'Restoran Murni', tags: { 'diet:halal': 'yes', cuisine: 'pork' } }, 'yes', 'what the map says first'],
    [{ name: 'Restoran Ah Seng', tags: { cuisine: 'chinese' } }, null],
    [{ name: 'Starbucks Reserve', tags: {} }, 'likely'],
    [{ name: 'Pubb Cafe', tags: {} }, null, 'a word inside another is no sign'],
  ];
  for (const [place, want, why] of cases) assert.equal(halalOf(place), want, why || place.name);
});

test('the filtered list: halal first, then likely, nearest first in each; not halal gone; unknown counted', () => {
  const places = [
    { name: 'A', halal: null }, { name: 'B', halal: 'likely' }, { name: 'C', halal: 'no' },
    { name: 'D', halal: 'yes' }, { name: 'E', halal: 'likely' }, { name: 'F', halal: 'yes' }, { name: 'G' },
  ];
  const { shown, unknown } = halalFirst(places);
  assert.deepEqual(shown.map((p) => p.name), ['D', 'F', 'B', 'E']);
  assert.deepEqual(unknown.map((p) => p.name), ['A', 'G']);
});

test('both searches keep what OpenStreetMap says, and a place found twice keeps the better word', () => {
  const json = { elements: [
    { type: 'node', id: 1, lat: 3.15, lon: 101.70, tags: { amenity: 'restaurant', name: 'Restoran Seri', 'diet:halal': 'yes' } },
    { type: 'node', id: 2, lat: 3.151, lon: 101.701, tags: { amenity: 'fuel', name: 'Petronas' } },
  ] };
  assert.equal(parseNearby(json)[0].halal, 'yes');
  assert.equal('halal' in parseNearby(json)[1], false, 'only food');
  assert.equal(parseElements(json, 'food')[0].halal, 'yes');
  assert.equal('halal' in parseElements(json, 'fuel')[0], false);
  const center = { lng: 101.7, lat: 3.15 };
  const fromTile = { id: 't1', name: 'Restoran Seri', lng: 101.70005, lat: 3.15, halal: null };
  const merged = rankNearby([fromTile, ...parseNearby(json)], center, 3000);
  assert.equal(merged.find((p) => p.name === 'Restoran Seri').halal, 'yes');
});
