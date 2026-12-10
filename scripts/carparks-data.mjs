// Builds data/carparks-sg.json: where each of Singapore's HDB car parks is, so
// the counts data.gov.sg gives by car park number every minute can be put on
// the map (js/carpark-live.js). HDB gives where each is in SVY21, Singapore's
// own grid, which is turned into latitude and longitude here.
//
// Contains information from HDB Carpark Information, from data.gov.sg, under
// the Singapore Open Data Licence 1.0.
//
//   node scripts/carparks-data.mjs
import { writeFile } from 'node:fs/promises';

const SOURCE = 'https://data.gov.sg/api/action/datastore_search?resource_id=d_23f946fa557947f93a8043bbef41dd09&limit=5000';

// SVY21 (a transverse Mercator on WGS 84) back to latitude and longitude.
const A = 6378137, F = 1 / 298.257223563;
const O_LAT = 1.366666, O_LON = 103.833333, O_N = 38744.572, O_E = 28001.642, K = 1;
const RAD = Math.PI / 180;
const B = A * (1 - F), E2 = 2 * F - F * F, E4 = E2 * E2, E6 = E4 * E2;
const A0 = 1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256;
const A2 = (3 / 8) * (E2 + E4 / 4 + (15 * E6) / 128);
const A4 = (15 / 256) * (E4 + (3 * E6) / 4);
const A6 = (35 * E6) / 3072;
const meridian = (lat) => A * (A0 * lat - A2 * Math.sin(2 * lat) + A4 * Math.sin(4 * lat) - A6 * Math.sin(6 * lat));

export function svy21ToLatLng(north, east) {
  const n = (A - B) / (A + B), n2 = n * n, n3 = n2 * n, n4 = n2 * n2;
  const G = A * (1 - n) * (1 - n2) * (1 + (9 * n2) / 4 + (225 * n4) / 64) * RAD;
  const m = meridian(O_LAT * RAD) + (north - O_N) / K;
  const sigma = (m / G) * RAD;
  const latP = sigma + ((3 * n) / 2 - (27 * n3) / 32) * Math.sin(2 * sigma) + ((21 * n2) / 16 - (55 * n4) / 32) * Math.sin(4 * sigma)
    + ((151 * n3) / 96) * Math.sin(6 * sigma) + ((1097 * n4) / 512) * Math.sin(8 * sigma);
  const s = Math.sin(latP);
  const rho = (A * (1 - E2)) / (1 - E2 * s * s) ** 1.5;
  const v = A / Math.sqrt(1 - E2 * s * s);
  const psi = v / rho, t = Math.tan(latP), t2 = t * t, t4 = t2 * t2, t6 = t4 * t2;
  const eP = east - O_E, x = eP / (K * v);
  const lf = t / (K * rho);
  const lat = latP - lf * ((eP * x) / 2)
    + lf * ((eP * x ** 3) / 24) * (-4 * psi * psi + 9 * psi * (1 - t2) + 12 * t2)
    - lf * ((eP * x ** 5) / 720) * (8 * psi ** 4 * (11 - 24 * t2) - 12 * psi ** 3 * (21 - 71 * t2) + 15 * psi * psi * (15 - 98 * t2 + 15 * t4) + 180 * psi * (5 * t2 - 3 * t4) + 360 * t4)
    + lf * ((eP * x ** 7) / 40320) * (1385 - 3633 * t2 + 4095 * t4 + 1575 * t6);
  const sec = 1 / Math.cos(latP);
  const lon = O_LON * RAD + x * sec - ((x ** 3 * sec) / 6) * (psi + 2 * t2)
    + ((x ** 5 * sec) / 120) * (-4 * psi ** 3 * (1 - 6 * t2) + psi * psi * (9 - 68 * t2) + 72 * psi * t2 + 24 * t4)
    - ((x ** 7 * sec) / 5040) * (61 + 662 * t2 + 1320 * t4 + 720 * t6);
  return { lat: lat / RAD, lng: lon / RAD };
}

async function main() {
  const res = await fetch(SOURCE, { headers: { 'user-agent': 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)' } });
  if (!res.ok) throw new Error(`data.gov.sg ${res.status}`);
  const records = (await res.json()).result?.records || [];
  const lots = [];
  for (const r of records) {
    const x = Number(r.x_coord), y = Number(r.y_coord);
    if (!r.car_park_no || !Number.isFinite(x) || !Number.isFinite(y) || !x || !y) continue;
    const { lat, lng } = svy21ToLatLng(y, x);
    lots.push([r.car_park_no, Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5, r.address || '']);
  }
  if (lots.length < 1000) throw new Error(`only ${lots.length} car parks`);
  await writeFile('data/carparks-sg.json', `${JSON.stringify({ source: 'HDB Carpark Information, data.gov.sg (Singapore Open Data Licence 1.0)', lots })}\n`);
  console.log(`${lots.length} car parks`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
