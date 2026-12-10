// Builds gbfs/: the bike and scooter share schemes of the world that publish
// GBFS (MobilityData's list, systems.csv; over 1,000 of them), each with the
// box its docks and vehicles cover and the feeds for live counts, so Pintu can
// say how many bikes are at a dock near you, wherever you are (js/bikes.js).
// A scheme whose feeds don't answer, or that has nothing to place, is left out.
//
// Written by place, in the same 10° squares as the country outlines
// (gbfs/<x>_<y>.json), so a phone loads only its own; and hosts.json, the
// sites Pintu's server may ask for a phone when a scheme's feed can't be read
// from a web page. Run each week by .github/workflows/gbfs-data.yml.
//
//   node scripts/gbfs-data.mjs [out-dir]
import { mkdir, writeFile } from 'node:fs/promises';

const SYSTEMS = 'https://raw.githubusercontent.com/MobilityData/gbfs/master/systems.csv';
const UA = { 'user-agent': 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)' };
const AT_ONCE = 16;

async function get(url, ms = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { headers: UA, signal: ctrl.signal });
    if (!res.ok) throw new Error(`${res.status}`);
    return { json: await res.json(), cors: res.headers.get('access-control-allow-origin') === '*' };
  } finally {
    clearTimeout(timer);
  }
}

// A CSV line, with quoted fields.
export function csvRow(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

// The feeds a gbfs.json lists, by name, in English where there's a choice.
export function feedsOf(gbfs) {
  const data = gbfs?.data || {};
  // v3: data.feeds; v1/v2: data.<lang>.feeds.
  const list = Array.isArray(data.feeds) ? data.feeds : (data.en || Object.values(data)[0] || {}).feeds || [];
  return Object.fromEntries(list.filter((f) => f?.name && f?.url).map((f) => [f.name, f.url]));
}

// The kinds of vehicle a scheme lends, from its vehicle_types feed: ['bicycle', 'scooter_standing', …].
export const kindsOf = (json) => [...new Set((json?.data?.vehicle_types || []).map((t) => t.form_factor).filter(Boolean))].sort();

// The box around a list of points, or null.
export function boxOf(points) {
  let w = 180, s = 90, e = -180, n = -90, k = 0;
  for (const p of points) {
    const lat = Number(p.lat), lng = Number(p.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;
    w = Math.min(w, lng); e = Math.max(e, lng); s = Math.min(s, lat); n = Math.max(n, lat); k++;
  }
  return k ? [w, s, e, n].map((v) => Math.round(v * 1000) / 1000) : null;
}

async function pool(items, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch(() => null); }
  }));
  return out;
}

async function main() {
  const res = await fetch(SYSTEMS, { headers: UA });
  const lines = (await res.text()).split('\n').filter(Boolean);
  const head = csvRow(lines[0]);
  const col = (name) => head.findIndex((h) => h.trim().toLowerCase() === name);
  const [iCc, iName, iLoc, iId, iUrl, iAuth] = ['country code', 'name', 'location', 'system id', 'auto-discovery url', 'authentication info url'].map(col);
  const rows = lines.slice(1).map(csvRow).filter((r) => r[iUrl] && !(iAuth >= 0 && r[iAuth]));
  const systems = await pool(rows, async (r) => {
    const { json, cors } = await get(r[iUrl]);
    const feeds = feedsOf(json);
    const info = feeds.station_information, status = feeds.station_status;
    const vehicles = feeds.vehicle_status || feeds.free_bike_status;
    const types = feeds.vehicle_types;
    // What it lends: a scheme of cars only isn't bikes or scooters to hire, and is left out.
    const kinds = types ? kindsOf((await get(types).catch(() => null))?.json) : [];
    if (kinds.length && kinds.every((k) => k === 'car')) return null;
    let box = null;
    if (info) box = boxOf((await get(info, 30000)).json?.data?.stations || []);
    if (!box && vehicles) { const v = (await get(vehicles, 30000)).json?.data; box = boxOf(v?.vehicles || v?.bikes || []); }
    if (!box) return null;
    return { id: r[iId], name: r[iName], cc: r[iCc], city: r[iLoc], box, cors, ...(info && status ? { info, status } : {}), ...(vehicles ? { vehicles } : {}), ...(types ? { types } : {}), ...(kinds.length ? { kinds } : {}) };
  });
  const kept = systems.filter(Boolean);
  const out = process.argv[2] || 'gbfs';
  await mkdir(out, { recursive: true });
  const at = new Date().toISOString().slice(0, 10);
  const byTile = tilesOf(kept);
  for (const [key, list] of byTile) await writeFile(`${out}/${key}.json`, JSON.stringify({ at, systems: list }));
  const hosts = [...new Set(kept.filter((s) => !s.cors).flatMap((s) => [s.info, s.status, s.vehicles, s.types].filter(Boolean).map((u) => new URL(u).hostname)))].sort();
  await writeFile(`${out}/hosts.json`, JSON.stringify({ at, hosts }));
  await writeFile(`${out}/index.json`, JSON.stringify({ at, tiles: [...byTile.keys()].sort(), systems: kept.length }));
  console.log(`${rows.length} schemes listed, ${kept.length} kept (${kept.filter((s) => s.cors).length} readable from a web page), ${byTile.size} squares, ${hosts.length} hosts`);
}

// Each scheme in every 10° square its box touches (a box wider than 30° is
// a mistake in the feed, and left out).
const TILE = 10;
export function tilesOf(systems) {
  const out = new Map();
  for (const s of systems) {
    const [w, so, e, n] = s.box;
    if (e - w > 30 || n - so > 30) continue;
    for (let x = Math.floor((w + 180) / TILE); x <= Math.floor((e + 180) / TILE); x++) {
      for (let y = Math.floor((so + 90) / TILE); y <= Math.floor((n + 90) / TILE); y++) {
        const key = `${x}_${y}`;
        if (!out.has(key)) out.set(key, []);
        out.get(key).push(s);
      }
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
