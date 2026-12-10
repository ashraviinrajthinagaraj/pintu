// Rain along the route, and official warnings for the states it passes through.
//
// The forecast is for each point at the time you'd reach it. These are forecasts,
// and official warnings cover areas rather than roads, so nothing here ever says
// a road is safe. A failed check is reported as a failed check, never as "all clear".
import { CONFIG } from './config.js';
import { within } from './net.js';
import { pointAt } from './motion.js';
import { timeBetween } from './routing.js';
import { loadStates, namesOf, statesAlong } from './states.js';

const MAX_POINTS = 10;
const SPACING_M = 15000;
const WAIT_MS = 8000;
const CACHE_MS = 20 * 60000;

const STORM_CODES = new Set([95, 96, 99]);
const HEAVY_CODES = new Set([65, 67, 82]);
const HEAVY_MM = 7.6;      // an hour of this is what forecasters call heavy rain
const RAIN_MM = 1;
const RANK = { rain: 1, heavy: 2, storm: 3 };

const HILL_M = 500;          // up this high, fog sits on the hills: each top looked at too
const HILLS_MAX = 3;

// The tops of the hills on the way (metres along), from the heights the
// routing server sends: the highest point of each stretch above HILL_M.
export function hillTops(route, fromS = 0) {
  const h = route?.heights;
  if (!Array.isArray(h) || h.length < 3 || !(route.length > 0)) return [];
  const step = route.length / (h.length - 1);
  const tops = [];
  let cur = null;
  for (let i = 0; i < h.length; i++) {
    if (Number.isFinite(h[i]) && h[i] >= HILL_M) {
      if (!cur || h[i] > cur.height) cur = { ...(cur || {}), s: i * step, height: h[i] };
    } else if (cur) { tops.push(cur); cur = null; }
  }
  if (cur) tops.push(cur);
  return tops.filter((x) => x.s >= fromS).sort((a, b) => b.height - a.height).slice(0, HILLS_MAX);
}

export function routeSamples(route, fromS, now = Date.now()) {
  const span = Math.max(0, route.length - fromS);
  const n = Math.min(MAX_POINTS, Math.max(2, Math.ceil(span / SPACING_M) + 1));
  const at = (s) => {
    const [lng, lat] = pointAt(route, s);
    return { s, lng, lat, at: now + timeBetween(route, fromS, s) * 1000 };
  };
  const out = [];
  for (let i = 0; i < n; i++) out.push(at(fromS + (span * i) / (n - 1)));
  // And the hill tops, where fog sits, unless one of those is close by already.
  for (const top of hillTops(route, fromS)) {
    if (out.some((p) => Math.abs(p.s - top.s) < 3000)) continue;
    out.push({ ...at(top.s), hill: true });
  }
  return out.sort((a, b) => a.s - b.s);
}

export function forecastUrl(samples) {
  const params = new URLSearchParams({
    latitude: samples.map((p) => p.lat.toFixed(3)).join(','),
    longitude: samples.map((p) => p.lng.toFixed(3)).join(','),
    hourly: 'precipitation,precipitation_probability,weather_code,temperature_2m,apparent_temperature,visibility',
    forecast_days: '3',
    timeformat: 'unixtime',
    timezone: 'GMT',
  });
  return `${CONFIG.weather.forecastUrl}?${params}`;
}

// One location comes back as an object and several as a list.
export function parseForecast(json, samples) {
  const list = Array.isArray(json) ? json : [json];
  return samples.map((sample, i) => {
    const h = list[i]?.hourly;
    if (!h?.time?.length) return { ...sample, known: false };
    let idx = -1;
    for (let k = 0; k < h.time.length; k++) {
      if (h.time[k] * 1000 <= sample.at) idx = k;
      else break;
    }
    if (idx < 0) return { ...sample, known: false };
    return {
      ...sample,
      known: true,
      mm: h.precipitation?.[idx] ?? 0,
      chance: h.precipitation_probability?.[idx] ?? 50,
      code: h.weather_code?.[idx] ?? 0,
      temp: h.temperature_2m?.[idx] ?? null,
      feels: h.apparent_temperature?.[idx] ?? null,
      vis: h.visibility?.[idx] ?? null,
    };
  });
}

/* ---------- Heat, and fog ---------- */

// MET Malaysia's first level of heat ("Waspada") starts at 35°C.
export const HOT_C = 35;
// Or when the damp makes it feel this hot.
export const FEELS_HOT_C = 41;
const FOG_CODES = new Set([45, 48]);
export const FOG_VIS_M = 1000;
export const THICK_FOG_M = 200;

// The hottest it'll be where you are on the way, or where you get to: { s, at,
// temp, feels, end }, or null when it isn't hot.
export function heatOn(points) {
  let worst = null;
  for (const p of points) {
    if (!p.known || !Number.isFinite(p.temp)) continue;
    const hot = p.temp >= HOT_C || (Number.isFinite(p.feels) && p.feels >= FEELS_HOT_C);
    if (hot && (!worst || p.temp > worst.temp)) worst = { s: p.s, at: p.at, temp: Math.round(p.temp), feels: Number.isFinite(p.feels) ? Math.round(p.feels) : null };
  }
  if (worst) worst.end = worst.s >= points[points.length - 1].s - 1;
  return worst;
}

// The first fog on the way: { s, at, vis (metres, or null), thick, hill }, or null.
export function fogOn(points) {
  for (const p of points) {
    if (!p.known) continue;
    const low = Number.isFinite(p.vis) && p.vis < FOG_VIS_M;
    if (!low && !FOG_CODES.has(p.code)) continue;
    const vis = Number.isFinite(p.vis) ? p.vis : null;
    return { s: p.s, at: p.at, vis, thick: vis != null && vis < THICK_FOG_M, hill: !!p.hill };
  }
  return null;
}

// Snow and ice on the way (WMO weather codes, as Open-Meteo gives them): snow
// (71–77, 85, 86), freezing drizzle or rain (56, 57, 66, 67), or wet at 0°C
// or below. The first: { s, at, kind: 'snow' | 'ice', temp }, or null.
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const FREEZING_CODES = new Set([56, 57, 66, 67]);
export function snowOn(points) {
  for (const p of points) {
    if (!p.known) continue;
    const temp = Number.isFinite(p.temp) ? Math.round(p.temp) : null;
    if (SNOW_CODES.has(p.code)) return { s: p.s, at: p.at, kind: 'snow', temp };
    if (FREEZING_CODES.has(p.code) || (temp != null && temp <= 0 && p.mm > 0)) return { s: p.s, at: p.at, kind: 'ice', temp };
  }
  return null;
}

export function classify(p) {
  if (!p.known) return null;
  if (STORM_CODES.has(p.code) && p.chance >= 30) return 'storm';
  if ((p.mm >= HEAVY_MM || HEAVY_CODES.has(p.code)) && p.chance >= 30) return 'heavy';
  if (p.mm >= RAIN_MM && p.chance >= 40) return 'rain';
  return null;
}

// The first wet point ahead, and the worst of it anywhere along the way.
export function summariseRain(points) {
  if (!points.some((p) => p.known)) throw new Error('no forecast');
  let first = null, worst = null;
  for (const p of points) {
    const kind = classify(p);
    if (!kind) continue;
    if (!first) first = { kind, s: p.s, at: p.at };
    if (!worst || RANK[kind] > RANK[worst.kind]) worst = { kind, s: p.s, at: p.at };
  }
  return { first, worst };
}

export async function fetchRouteRain(route, fromS, { signal, fetchImpl = (...a) => fetch(...a), now = Date.now() } = {}) {
  const samples = routeSamples(route, fromS, now);
  const json = await within(WAIT_MS, signal, async (s) => {
    const res = await fetchImpl(forecastUrl(samples), { signal: s });
    if (!res.ok) throw new Error(`forecast ${res.status}`);
    return res.json();
  });
  const points = parseForecast(json, samples);
  return { ...summariseRain(points), heat: heatOn(points), fog: fogOn(points), snow: snowOn(points) };
}

/* ---------- Official warnings ---------- */

// How each state may be written, in Malay or in English.
const STATES = [
  ['Johor', /johor/i], ['Kedah', /kedah/i], ['Kelantan', /kelantan/i], ['Melaka', /melaka|malacca/i],
  ['Negeri Sembilan', /negeri sembilan/i], ['Pahang', /pahang/i], ['Pulau Pinang', /pinang|penang/i],
  ['Perak', /perak/i], ['Perlis', /perlis/i], ['Sabah', /sabah/i], ['Sarawak', /sarawak/i],
  ['Selangor', /selangor/i], ['Terengganu', /terengganu/i], ['Kuala Lumpur', /kuala lumpur/i],
  ['Putrajaya', /putrajaya/i], ['Labuan', /labuan/i],
];

export const statesIn = (text) => STATES.filter(([, re]) => re.test(text || '')).map(([name]) => name);

// "Selangor (Sepang, Kuala Langat and Sabak Bernam)": the districts a warning
// names in each state. A state named without a list means all of it.
export function placesIn(text) {
  const out = {};
  for (const [name, re] of STATES) {
    const m = new RegExp(`(?:${re.source})\\s*\\(([^)]*)\\)`, 'i').exec(text || '');
    if (!m) continue;
    const list = m[1].split(/,|\band\b|\bdan\b|&/i).map((x) => x.trim()).filter(Boolean);
    if (list.length) out[name] = list;
  }
  return out;
}

const ON_THE_ROAD = /rain|thunderstorm|hujan|ribut petir/i;
const AT_SEA = /\bsea|wave|ombak|laut|tsunami|earthquake|gempa/i;
// Malaysian time, when the source doesn't say.
const asTime = (text) => (text ? Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text}+08:00`) : NaN);

export function parseWarnings(json, now = Date.now()) {
  const list = Array.isArray(json) ? json : (json?.data || []);
  const out = [];
  for (const w of list) {
    const titles = `${w.warning_issue?.title_en || ''} ${w.warning_issue?.title_bm || ''} ${w.heading_en || ''} ${w.heading_bm || ''}`;
    if (!ON_THE_ROAD.test(titles) || AT_SEA.test(titles)) continue;
    const until = asTime(w.valid_to);
    // No end time given: anything issued in the last day still counts.
    const issued = asTime(w.warning_issue?.issued);
    const active = Number.isFinite(until) ? until > now : Number.isFinite(issued) && now - issued < 86400000;
    if (!active) continue;
    const all = `${titles} ${w.text_en || ''} ${w.text_bm || ''}`;
    out.push({
      heading: { ms: w.heading_bm || w.warning_issue?.title_bm || w.heading_en || '', en: w.heading_en || w.warning_issue?.title_en || w.heading_bm || '' },
      text: { ms: w.text_bm || w.text_en || '', en: w.text_en || w.text_bm || '' },
      title: { ms: w.warning_issue?.title_bm || w.heading_bm || w.warning_issue?.title_en || '', en: w.warning_issue?.title_en || w.heading_en || w.warning_issue?.title_bm || '' },
      places: placesIn(w.text_en || w.text_bm || ''),
      storm: /thunderstorm|ribut petir/i.test(titles),
      until: Number.isFinite(until) ? until : null,
      states: statesIn(all),
      danger: /bahaya|danger/i.test(all),
      flood: /berterusan|continuous/i.test(all),
    });
  }
  return out;
}

export const warningsFor = (warnings, states) => warnings.filter((w) => w.states.some((s) => states.includes(s)));

// Which states the route passes through, and where it goes into each: from the
// state boundaries kept with the app, or, failing those, asked of the search service.
export async function routeAreas(route, fromS, opts = {}) {
  try {
    const states = await loadStates(opts);
    const entries = statesAlong(states, route, fromS);
    if (entries.length) return { names: namesOf(entries), entries };
  } catch (err) {
    if (opts.signal?.aborted) throw err;
  }
  return { names: await routeStates(route, fromS, opts), entries: null };
}

// Which states the route passes through, asked of the search service.
export async function routeStates(route, fromS, { signal, fetchImpl = (...a) => fetch(...a) } = {}) {
  const found = new Set();
  let answered = false;
  for (const part of [0, 0.33, 0.66, 1]) {
    const [lng, lat] = pointAt(route, fromS + (route.length - fromS) * part);
    const params = new URLSearchParams({ lat: lat.toFixed(4), lon: lng.toFixed(4), limit: '1' });
    try {
      const json = await within(WAIT_MS, signal, async (s) => {
        const res = await fetchImpl(`${CONFIG.search.reverseUrl}?${params}`, { signal: s });
        if (!res.ok) throw new Error(`reverse ${res.status}`);
        return res.json();
      });
      answered = true;
      const p = json.features?.[0]?.properties || {};
      for (const name of statesIn(`${p.state || ''} ${p.county || ''} ${p.city || ''}`)) found.add(name);
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  if (!answered) throw new Error('no answer');
  return [...found];
}

// Straight from the government's service, or through Pintu's own server if the
// browser isn't allowed to ask directly.
export async function fetchWarnings({ signal, fetchImpl = (...a) => fetch(...a), now = Date.now(), server = CONFIG.server } = {}) {
  const urls = [CONFIG.weather.warningsUrl];
  if (server) urls.push(`${server}/warnings`);
  let lastError = new Error('no warnings source');
  for (const url of urls) {
    try {
      const json = await within(WAIT_MS, signal, async (s) => {
        const res = await fetchImpl(url, { signal: s });
        if (!res.ok) throw new Error(`warnings ${res.status}`);
        return res.json();
      });
      return parseWarnings(json, now);
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
    }
  }
  throw lastError;
}

const cache = new Map();
export const clearWeatherCache = () => cache.clear();

// Everything known about the way ahead. Each part can fail by itself, and says so.
export async function checkRouteWeather(route, fromS, opts = {}) {
  const key = route.id;
  const hit = cache.get(key);
  const now = opts.now ?? Date.now();
  if (hit && now - hit.at < CACHE_MS) return hit.result;

  let entries = null;
  const [rain, warnings] = await Promise.allSettled([
    fetchRouteRain(route, fromS, opts),
    (async () => {
      const list = await fetchWarnings(opts);
      if (!list.length) return [];
      const areas = await routeAreas(route, fromS, opts);
      entries = areas.entries;
      return warningsFor(list, areas.names);
    })(),
  ]);
  if (opts.signal?.aborted) throw new DOMException('The request was cancelled', 'AbortError');
  const result = {
    rain: rain.status === 'fulfilled' ? rain.value : null,
    rainFailed: rain.status !== 'fulfilled',
    warnings: warnings.status === 'fulfilled' ? warnings.value : [],
    warningsFailed: warnings.status !== 'fulfilled',
    entries,       // where the route goes into each state, when the boundaries were at hand
  };
  // Good answers are worth keeping. A failure is worth trying again.
  if (!result.rainFailed && !result.warningsFailed) cache.set(key, { at: now, result });
  return result;
}
