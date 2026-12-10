// Builds the official weather warnings in force around the world, for the
// plan's "warnings on the way": every alerting authority in WMO's register
// (severeweather.wmo.int/json/sources.json) that publishes CAP, its feed read
// (RSS or Atom), each alert's CAP file read, and those still in force, of
// moderate severity or worse, with the area they cover kept (polygons and
// circles, simplified). Malaysia's are MET Malaysia's own (warnings.js) and the
// United States' are asked of the National Weather Service by place, so both
// are left out here.
//
// And fires: NASA FIRMS's active fire detections from the last 24 hours (VIIRS
// on NOAA-20, keyless CSV; free to use, credited), the confident ones put into
// cells of 0.05° and a cell kept where three or more were seen, as a circle.
//
// Written to alerts/ in 10° squares (as data/countries/): index.json lists the
// squares with an alert, each square's file the alerts touching it. Kept on
// its own branch, replaced each hour, so the history doesn't grow.
//
//   node scripts/alerts-data.mjs [outdir]
import { mkdir, rm, writeFile } from 'node:fs/promises';

const OUT = process.argv[2] || 'alerts';
const UA = { 'user-agent': 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)' };
const SOURCES = 'https://severeweather.wmo.int/json/sources.json';
const SKIP = new Set(['my', 'us']);
const KEEP_SEVERITY = new Set(['Extreme', 'Severe', 'Moderate']);
const PER_FEED = 80;
const AT_ONCE = 12;
const TILE = 10;
const FIRMS = 'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv';
const FIRE_CELL = 0.05;
const FIRE_MIN = 3;

// Fire cells from FIRMS's CSV: [{ lng, lat, n }] where n detections were seen.
export function fireCells(csv) {
  const lines = csv.split('\n');
  const head = lines[0].split(',');
  const col = (name) => head.indexOf(name);
  const [iLat, iLng, iConf] = [col('latitude'), col('longitude'), col('confidence')];
  const cells = new Map();
  for (let i = 1; i < lines.length; i++) {
    const f = lines[i].split(',');
    if (f.length < head.length) continue;
    if (f[iConf] === 'low' || f[iConf] === 'l') continue;
    const lat = Number(f[iLat]), lng = Number(f[iLng]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const key = `${Math.floor(lng / FIRE_CELL)},${Math.floor(lat / FIRE_CELL)}`;
    const c = cells.get(key) || cells.set(key, { sx: 0, sy: 0, n: 0 }).get(key);
    c.sx += lng; c.sy += lat; c.n++;
  }
  return [...cells.values()].filter((c) => c.n >= FIRE_MIN).map((c) => ({ lng: Math.round((c.sx / c.n) * 1000) / 1000, lat: Math.round((c.sy / c.n) * 1000) / 1000, n: c.n }));
}

async function get(url, ms = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { headers: UA, signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

const unxml = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
const tag = (xml, name) => { const m = new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${name}>`).exec(xml); return m ? unxml(m[1]) : ''; };
const tags = (xml, name) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${name}>`, 'g'))].map((m) => unxml(m[1]));
const blocks = (xml, name) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>[\\s\\S]*?</(?:\\w+:)?${name}>`, 'g'))].map((m) => m[0]);

// The CAP files a feed lists: RSS items' links, or Atom entries' links.
export function feedLinks(xml) {
  const out = [];
  for (const item of blocks(xml, 'item')) { const l = tag(item, 'link'); if (l) out.push(l); }
  for (const entry of blocks(xml, 'entry')) {
    const m = /<link\b[^>]*href="([^"]+)"[^>]*\/?>/.exec(entry);
    if (m) out.push(unxml(m[1]));
  }
  return [...new Set(out)];
}

// Douglas-Peucker on [lng, lat] points, to about a kilometre. A closed ring is
// cut at its farthest point and each half simplified, so it stays a ring.
function simplify(pts, tol = 0.01) {
  const [fx, fy] = pts[0], [lx, ly] = pts[pts.length - 1];
  if (pts.length > 4 && fx === lx && fy === ly) {
    let far = 1, max = -1;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.hypot(pts[i][0] - fx, pts[i][1] - fy); if (d > max) { max = d; far = i; } }
    return [...line(pts.slice(0, far + 1), tol), ...line(pts.slice(far), tol).slice(1)];
  }
  return line(pts, tol);
}
function line(pts, tol) {
  if (pts.length <= 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let max = 0, idx = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// One CAP alert: what, how bad, until when, and where. Null for one that's
// cancelled, an update with nothing to say, over, too mild, or without an area.
export function parseCap(xml, now = Date.now()) {
  if (!/<(?:\w+:)?alert\b/.test(xml)) return null;
  const msgType = tag(xml, 'msgType');
  if (/^(Cancel|Ack|Error)$/i.test(msgType) || /^(Test|Exercise|System|Draft)$/i.test(tag(xml, 'status'))) return null;
  const infos = blocks(xml, 'info');
  const info = infos.find((i) => /^en/i.test(tag(i, 'language'))) || infos[0];
  if (!info) return null;
  const severity = tag(info, 'severity');
  if (!KEEP_SEVERITY.has(severity)) return null;
  const expires = Date.parse(tag(info, 'expires'));
  if (Number.isFinite(expires) && expires < now) return null;
  const polygons = [], circles = [];
  const areas = [];
  for (const area of blocks(info, 'area')) {
    areas.push(tag(area, 'areaDesc'));
    for (const p of tags(area, 'polygon')) {
      const pts = p.split(/\s+/).map((pair) => pair.split(',').map(Number)).filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng)).map(([lat, lng]) => [lng, lat]);
      const ring = pts.length >= 4 ? simplify(pts) : [];
      if (ring.length >= 4) polygons.push(ring.flatMap(([lng, lat]) => [Math.round(lng * 1000) / 1000, Math.round(lat * 1000) / 1000]));
    }
    for (const c of tags(area, 'circle')) {
      const m = /^\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s+([\d.]+)/.exec(c);
      if (m) circles.push([Number(m[2]), Number(m[1]), Number(m[3])]);
    }
  }
  if (!polygons.length && !circles.length) return null;
  const onset = Date.parse(tag(info, 'onset') || tag(info, 'effective'));
  return {
    id: tag(xml, 'identifier'),
    event: tag(info, 'event'),
    headline: tag(info, 'headline').slice(0, 200),
    severity,
    sender: tag(info, 'senderName') || tag(xml, 'sender'),
    area: areas.filter(Boolean).slice(0, 3).join(', ').slice(0, 160),
    onset: Number.isFinite(onset) ? onset : null,
    expires: Number.isFinite(expires) ? expires : null,
    lang: tag(info, 'language') || '',
    link: tag(info, 'web') || '',
    polygons,
    circles,
  };
}

// The 10° squares an alert's area touches.
function squaresOf(alert) {
  const keys = new Set();
  const add = (w, s, e, n) => {
    for (let x = Math.floor(w / TILE); x <= Math.floor(e / TILE); x++) {
      for (let y = Math.floor(s / TILE); y <= Math.floor(n / TILE); y++) keys.add(`${x + 18}_${y + 9}`);
    }
  };
  for (const r of alert.polygons) {
    let w = 180, s = 90, e = -180, n = -90;
    for (let i = 0; i < r.length; i += 2) { w = Math.min(w, r[i]); e = Math.max(e, r[i]); s = Math.min(s, r[i + 1]); n = Math.max(n, r[i + 1]); }
    add(w, s, e, n);
  }
  for (const [lng, lat, km] of alert.circles) { const d = km / 111; add(lng - d, lat - d, lng + d, lat + d); }
  return [...keys];
}

async function pool(items, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch(() => null); }
  }));
  return out;
}

async function main() {
  const now = Date.now();
  const sources = JSON.parse(await get(SOURCES)).sources.map((x) => x.source)
    .filter((s) => s.capAlertFeedStatus === 'operating' && !SKIP.has(s.authorityCountry));
  // One feed per authority: English where there's one.
  const feeds = sources.map((s) => {
    const list = String(s.capAlertFeed || '').split(',').map((x) => x.trim()).filter(Boolean);
    return { cc: s.authorityCountry.toUpperCase(), url: list.find((u) => /\/en\b|[-_/]en[-_/.]|lang=en/i.test(u)) || list[0] };
  }).filter((f) => f.url);
  let caps = 0, feedsOk = 0;
  const found = new Map();
  await pool(feeds, async (f) => {
    const links = feedLinks(await get(f.url)).slice(0, PER_FEED);
    feedsOk++;
    await pool(links, async (url) => {
      const alert = parseCap(await get(url, 15000), now);
      caps++;
      if (alert && !found.has(alert.id)) found.set(alert.id, { ...alert, cc: f.cc });
    });
  });
  const fires = await get(FIRMS, 60000).then(fireCells).catch((e) => { console.log('FIRMS:', e.message); return []; });
  const squares = new Map();
  const into = (k) => squares.get(k) || squares.set(k, { alerts: [], fires: [] }).get(k);
  for (const a of found.values()) for (const k of squaresOf(a)) into(k).alerts.push(a);
  for (const f of fires) into(`${Math.floor(f.lng / TILE) + 18}_${Math.floor(f.lat / TILE) + 9}`).fires.push([f.lng, f.lat, f.n]);
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (const [k, v] of squares) await writeFile(`${OUT}/${k}.json`, JSON.stringify({ at: now, ...v }));
  await writeFile(`${OUT}/index.json`, JSON.stringify({ at: now, squares: [...squares.keys()].sort(), count: found.size, fires: fires.length }));
  console.log(`${feeds.length} feeds, ${feedsOk} read, ${caps} CAP files, ${found.size} alerts in force, ${fires.length} fire cells, in ${squares.size} squares`);
  const by = {};
  for (const a of found.values()) by[a.cc] = (by[a.cc] || 0) + 1;
  console.log(JSON.stringify(by));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
