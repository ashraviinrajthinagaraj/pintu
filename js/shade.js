// Shady walks: on foot in the heat of the day, how much of each way is under
// cover (covered walkways, arcades, passages through buildings) or trees, from
// OpenStreetMap, so the shadier one can be taken. One question for all the
// ways shown. Only what's mapped is known.

import { pointAt } from './motion.js';
import { samplePoints } from './cameras.js';
import { overpass } from './places.js';
import { stretchesOn } from './roadways.js';
import { sunPosition } from './glare.js';
import { CONFIG } from './config.js';

const NEAR_M = 25;
const STEP_M = 10;
const TREE_M = 10;           // a tree this close shades the path
export const HOT_SUN = 25;   // degrees: from mid-morning to mid-afternoon

export const sunHigh = (ms, lat, lng) => sunPosition(ms, lat, lng).elevation >= HOT_SUN;

export function shadeQuery(routes) {
  const lines = routes.map((r) => samplePoints(r).map(([lng, lat]) => `${lat.toFixed(5)},${lng.toFixed(5)}`).join(','));
  const each = (line) => [
    `way["covered"~"^(yes|arcade|colonnade)$"](around:${NEAR_M},${line});`,
    `way["tunnel"="building_passage"](around:${NEAR_M},${line});`,
    `way["indoor"="corridor"](around:${NEAR_M},${line});`,
    `way["natural"="tree_row"](around:${NEAR_M},${line});`,
    `node["natural"="tree"](around:15,${line});`,
  ].join('');
  return `[out:json][timeout:25];(${lines.map(each).join('')});out tags geom 4000;`;
}

// { covers: [{ tags, lines }] (covered ways and rows of trees), trees: [[lng, lat]] }
export function parseShade(json) {
  const covers = [], trees = [];
  for (const el of json?.elements || []) {
    if (el.type === 'node' && Number.isFinite(el.lat) && Number.isFinite(el.lon)) { trees.push([el.lon, el.lat]); continue; }
    if (el.type !== 'way' || !Array.isArray(el.geometry)) continue;
    const line = el.geometry.filter((g) => Number.isFinite(g?.lat)).map((g) => [g.lon, g.lat]);
    if (line.length >= 2) covers.push({ tags: el.tags || {}, lines: [line], name: '' });
  }
  return { covers, trees };
}

const CELL = 0.0005;   // about 55 m
function treeGrid(trees) {
  const grid = new Map();
  for (const p of trees) {
    const k = `${Math.floor(p[1] / CELL)}:${Math.floor(p[0] / CELL)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(p);
  }
  return grid;
}
function treeNear(grid, p) {
  const y = Math.floor(p[1] / CELL), x = Math.floor(p[0] / CELL);
  const k = 111320 * Math.cos((p[1] * Math.PI) / 180);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    for (const t of grid.get(`${y + dy}:${x + dx}`) || []) {
      if (Math.hypot((t[0] - p[0]) * k, (t[1] - p[1]) * 110574) <= TREE_M) return true;
    }
  }
  return false;
}

// Metres of a route in shade, and the share of it.
export function shadeOf(route, { covers, trees }) {
  if (!(route?.length > 0)) return { metres: 0, share: 0 };
  const steps = Math.floor(route.length / STEP_M) + 1;
  const shaded = new Uint8Array(steps);
  for (const x of stretchesOn(route, covers, () => true, { step: STEP_M, within: 10, least: STEP_M })) {
    for (let i = Math.ceil(x.from / STEP_M); i <= Math.floor(x.to / STEP_M) && i < steps; i++) shaded[i] = 1;
  }
  if (trees.length) {
    const grid = treeGrid(trees);
    for (let i = 0; i < steps; i++) if (!shaded[i] && treeNear(grid, pointAt(route, i * STEP_M))) shaded[i] = 1;
  }
  const metres = Math.min(route.length, shaded.reduce((a, b) => a + b, 0) * STEP_M);
  return { metres, share: metres / route.length };
}

// The shadier way, when there's one worth taking: a quarter more shade at the
// least, and no more than a third longer. Index into `routes`, or -1.
export function shadiest(routes, shades) {
  let best = -1;
  for (let i = 0; i < routes.length; i++) {
    if (!shades[i]) continue;
    if (best < 0 || shades[i].metres > shades[best].metres) best = i;
  }
  return best;
}
export function worthSwitching(routes, shades, from) {
  const best = shadiest(routes, shades);
  if (best < 0 || best === from || !shades[from]) return -1;
  const more = shades[best].metres - shades[from].metres;
  return more >= Math.max(150, shades[from].metres * 0.25) && routes[best].length <= routes[from].length * 1.33 ? best : -1;
}

export async function fetchShade(routes, { signal, fetchImpl, servers = CONFIG.overpass } = {}) {
  const json = await overpass(shadeQuery(routes), { signal, fetchImpl, servers });
  if (!json) throw new Error('no server answered');
  return parseShade(json);
}
