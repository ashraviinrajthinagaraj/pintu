// Which way out of the station: the exits of an LRT, MRT or monorail station
// (and a train station's entrances), from OpenStreetMap, and which one the walk
// after the train goes through, or else the one toward where you're walking.

import { overpass } from './places.js';
import { CONFIG } from './config.js';
import { cumulative, haversine, projectOnSegment, sliceBetween } from './geo.js';

const AROUND_M = 350;     // a big interchange's exits can be this far from its middle
const ON_WALK_M = 40;     // an exit this close to the walk is the one it goes through
const WALK_LOOK_M = 500;  // looked for along the first part of the walk only
const AHEAD_M = 300;      // otherwise, the exit nearest this far along the walk

export const exitsQuery = (at) => `[out:json][timeout:10];node["railway"~"^(subway_entrance|train_station_entrance)$"](around:${AROUND_M},${at.lat.toFixed(5)},${at.lng.toFixed(5)});out 60;`;

// [{ lng, lat, ref, name }], only those that can be told apart by a letter, a number or a name.
export function parseExits(json) {
  const out = [];
  for (const el of json?.elements || []) {
    if (el.type !== 'node' || !Number.isFinite(el.lat) || !Number.isFinite(el.lon)) continue;
    const t = el.tags || {};
    if (t.railway !== 'subway_entrance' && t.railway !== 'train_station_entrance') continue;
    const ref = String(t.ref || t['exit:ref'] || '').trim();
    const name = String(t.name || t['exit:name'] || '').trim();
    if (!ref && !name) continue;
    out.push({ lng: el.lon, lat: el.lat, ref: ref.length <= 6 ? ref : '', name });
  }
  return out.filter((x) => x.ref || x.name);
}

function distanceToLine(p, coords) {
  if (coords.length === 1) return haversine(p, coords[0]);
  let best = Infinity;
  for (let i = 0; i < coords.length - 1; i++) best = Math.min(best, projectOnSegment(p, coords[i], coords[i + 1]).dist);
  return best;
}

// The exit for a walk that starts at the station: the one it passes through, or
// the one nearest a little way along it. Null with none to tell apart.
export function pickExit(exits, walk) {
  if (!exits?.length || !walk?.length) return null;
  const cum = cumulative(walk);
  const total = cum[cum.length - 1];
  const first = sliceBetween(walk, cum, 0, Math.min(total, WALK_LOOK_M));
  const near = exits.map((x) => ({ x, d: distanceToLine([x.lng, x.lat], first) })).sort((a, b) => a.d - b.d);
  if (near[0].d <= ON_WALK_M) return near[0].x;
  const ahead = sliceBetween(walk, cum, 0, Math.min(total, AHEAD_M)).at(-1);
  return exits.map((x) => ({ x, d: haversine([x.lng, x.lat], ahead) })).sort((a, b) => a.d - b.d)[0].x;
}

// The words: "Ikut pintu keluar B (Jalan Ampang)", or by its name alone.
export function exitWords(exit, t) {
  if (!exit) return '';
  if (exit.ref && exit.name && exit.name !== exit.ref) return t('exitRefName', { ref: exit.ref, name: exit.name });
  if (exit.ref) return t('exitRef', { ref: exit.ref });
  return t('exitName', { name: exit.name });
}

const kept = new Map();
export const exitKey = (at) => `${at.lat.toFixed(4)},${at.lng.toFixed(4)}`;
export async function fetchExits(at, { signal, fetchImpl, servers = CONFIG.overpass } = {}) {
  const key = exitKey(at);
  if (kept.has(key)) return kept.get(key);
  const json = await overpass(exitsQuery(at), { signal, fetchImpl, servers });
  if (!json) throw new Error('no server answered');
  const list = parseExits(json);
  kept.set(key, list);
  return list;
}
