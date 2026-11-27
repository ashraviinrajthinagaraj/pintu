// What an R&R has: asked when you pick one on the way, from what's mapped
// inside it in OpenStreetMap: a petrol station (and whose), a surau, toilets,
// places to eat, EV chargers, a cash machine.

import { overpass } from './places.js';
import { CONFIG } from './config.js';

const WITHIN_M = 350;

export const facilitiesQuery = (rest) => {
  const at = `${rest.lat.toFixed(5)},${rest.lng.toFixed(5)}`;
  return `[out:json][timeout:15];nwr["amenity"~"^(fuel|place_of_worship|toilets|restaurant|fast_food|food_court|cafe|charging_station|atm)$"](around:${WITHIN_M},${at});out tags center 80;`;
};

// { fuel: ['Petronas'], surau, toilets, food, ev, atm }
export function parseFacilities(json) {
  const has = { fuel: [], surau: false, toilets: false, food: false, ev: false, atm: false };
  for (const el of json?.elements || []) {
    const t = el.tags || {};
    switch (t.amenity) {
      case 'fuel': {
        const brand = (t.brand || t.name || '').trim();
        if (brand && !has.fuel.includes(brand) && brand.length <= 24) has.fuel.push(brand);
        else if (!has.fuel.length) has.fuel.push('');
        break;
      }
      case 'place_of_worship': if (!t.religion || t.religion === 'muslim') has.surau = true; break;
      case 'toilets': has.toilets = true; break;
      case 'charging_station': has.ev = true; break;
      case 'atm': has.atm = true; break;
      default: has.food = true;
    }
  }
  return has;
}

// The words for what's there, in order, by the keys given: ['Petronas', 'surau', …].
export function facilityWords(has, words) {
  const out = [];
  const brands = has.fuel.filter(Boolean);
  if (has.fuel.length) out.push(brands.length ? brands.join(', ') : words.fuel);
  for (const k of ['food', 'surau', 'toilets', 'ev', 'atm']) if (has[k]) out.push(words[k]);
  return out;
}

const kept = new Map();
export async function fetchFacilities(rest, { signal, fetchImpl, servers = CONFIG.overpass } = {}) {
  const key = `${rest.lat.toFixed(4)},${rest.lng.toFixed(4)}`;
  if (kept.has(key)) return kept.get(key);
  const json = await overpass(facilitiesQuery(rest), { signal, fetchImpl, servers });
  if (!json) throw new Error('no server answered');
  const has = parseFacilities(json);
  kept.set(key, has);
  return has;
}
