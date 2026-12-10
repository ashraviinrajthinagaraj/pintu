// Builds data/gbfs.json: the bike and scooter share systems of the world that
// publish GBFS (MobilityData's list, systems.csv; over 1,000 of them), each
// with the box its stations and vehicles cover and the feeds for live counts,
// so Pintu can say how many bikes are at a station near you, wherever you are.
// A system whose feeds don't answer, or that has nothing to place, is left out.
//
//   node scripts/gbfs-data.mjs
import { writeFile } from 'node:fs/promises';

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
    let box = null;
    if (info) box = boxOf((await get(info, 30000)).json?.data?.stations || []);
    if (!box && vehicles) { const v = (await get(vehicles, 30000)).json?.data; box = boxOf(v?.vehicles || v?.bikes || []); }
    if (!box) return null;
    return { id: r[iId], name: r[iName], cc: r[iCc], city: r[iLoc], box, cors, ...(info && status ? { info, status } : {}), ...(vehicles ? { vehicles } : {}) };
  });
  const kept = systems.filter(Boolean);
  await writeFile('data/gbfs.json', JSON.stringify({ at: new Date().toISOString().slice(0, 10), systems: kept }));
  console.log(`${rows.length} systems listed, ${kept.length} kept (${kept.filter((s) => s.cors).length} readable from a browser)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
