// Searching with no signal, in the areas saved for it (Settings, "Simpan peta
// kawasan"): the places, towns and streets named in the map pieces kept for
// each area. When an area has been saved, its names are listed once and the
// list kept with its pieces, so a search later is quick; an area saved before
// this was here is listed the first time it's searched.
import { AREAS, areaKey, areaTiles } from './areas.js';
import { haversine } from './geo.js';
import { readPlaces } from './tiles.js';

// Where an area's list of names is kept, in the same store as its pieces.
export const indexKey = (id) => `https://tiles.openfreemap.org/area/names/${encodeURIComponent(id)}.json`;
const LAYERS = [['poi', (p) => p.subclass || p.class || 'poi'], ['place', (p) => p.class || 'place'], ['transportation_name', () => 'street']];
const r5 = (v) => Math.round(v * 1e5) / 1e5;

// Letters only, without accents or case: "Café Kopi-Tiam" → "cafe kopi tiam".
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// The names in a saved area's closest pieces: [[name, kind, lng, lat], …].
export async function indexArea(area, { caches = globalThis.caches } = {}) {
  const store = await caches.open(AREAS);
  const out = [];
  const seen = new Set();
  for (const tile of areaTiles(area.box, { minZ: 14, maxZ: 14 })) {
    const res = await store.match(areaKey(tile));
    if (!res) continue;
    const buffer = await res.arrayBuffer();
    if (!buffer.byteLength) continue;
    for (const [layer, kindOf] of LAYERS) {
      for (const p of readPlaces(buffer, tile, layer)) {
        if (!p.name) continue;
        // A street is in many pieces: once in each is plenty.
        const key = `${layer}|${p.name}|${layer === 'transportation_name' ? `${tile.x}/${tile.y}` : `${r5(p.lng)},${r5(p.lat)}`}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push([p.name, kindOf(p), r5(p.lng), r5(p.lat)]);
      }
    }
  }
  await store.put(indexKey(area.id), new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json' } }));
  return out;
}

async function namesOf(area, caches) {
  const store = await caches.open(AREAS);
  const res = await store.match(indexKey(area.id));
  if (res) return res.json();
  return indexArea(area, { caches });
}

// What matches every word asked, best first: the whole name, then names that
// start with it, then the rest; nearer first among equals. Each with the
// saved area it was found in.
export async function searchSaved(query, areas, { caches = globalThis.caches, near = null, limit = 10 } = {}) {
  const q = fold(query);
  if (q.length < 2 || !caches || !areas?.length) return [];
  const words = q.split(' ');
  const hits = [];
  for (const area of areas) {
    let names = [];
    try { names = await namesOf(area, caches); } catch { continue; }
    for (const [name, kind, lng, lat] of names) {
      const n = fold(name);
      if (!words.every((w) => n.includes(w))) continue;
      const rank = n === q ? 0 : n.startsWith(q) ? 1 : n.split(' ').some((x) => x.startsWith(words[0])) ? 2 : 3;
      hits.push({ name, kind, lng, lat, rank, area: area.name, distance: near ? haversine([near.lng, near.lat], [lng, lat]) : 0 });
    }
  }
  hits.sort((a, b) => a.rank - b.rank || a.distance - b.distance || (a.kind === 'street') - (b.kind === 'street'));
  const out = [];
  for (const h of hits) {
    if (out.some((o) => o.name === h.name && haversine([o.lng, o.lat], [h.lng, h.lat]) < 300)) continue;
    out.push(h);
    if (out.length === limit) break;
  }
  return out;
}

// Forgets an area's list of names, with its pieces.
export async function forgetIndex(area, { caches = globalThis.caches } = {}) {
  if (!caches) return;
  const store = await caches.open(AREAS);
  await store.delete(indexKey(area.id));
}
