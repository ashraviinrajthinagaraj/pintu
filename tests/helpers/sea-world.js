// A rough world for the tests: the region's land as the outlines in
// data/sea/checked.json (the peninsula without Tioman), Batam and Bintan, and
// Britain and France, with the checked ferries and a few from "the map",
// through the real build. Shared by the unit tests and the browser tests.
import { readFileSync } from 'node:fs';
import { build, parseCsv } from '../../scripts/sea-data.mjs';

export const checked = JSON.parse(readFileSync(new URL('../../data/sea/checked.json', import.meta.url), 'utf8'));
const poly = (ring) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } });
const rect = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const A = checked.areas;
const land = { type: 'FeatureCollection', features: [
  // The peninsula without Tioman, which is an island of its own.
  poly(A.labuan), poly([[97.5, 10.5], [103.6, 10.5], [103.6, 3.0], [103.95, 2.6], [103.95, 1.6], [104.4, 1.5], ...A.peninsula.slice(2)]), poly(A.sumatra), poly(A.borneo),
  poly([[106.0, -5.6], [112.0, -5.3], [114.415, -6.6], [114.415, -9.0], [105.0, -7.6], [104.9, -6.9], [105.85, -5.95]]),
  poly([[103.85, 1.10], [103.90, 1.18], [104.13, 1.235], [104.19, 1.10], [104.20, 0.95], [104.32, 0.75], [104.32, 0.45], [103.85, 0.45]]),
  poly([[104.215, 1.25], [104.70, 1.25], [104.75, 0.70], [104.33, 0.75], [104.215, 0.95], [104.205, 1.10]]),
  rect(-5.7, 50.0, 1.4, 58.6), rect(1.6, 42.5, 8.2, 51.1), rect(-4.8, 42.5, 1.6, 49.9),
] };
const way = (id, coords, tags) => ({ id, tags: { route: 'ferry', ...tags }, nodes: coords.map((_, i) => id * 10 + i), geometry: coords.map(([lon, lat]) => ({ lon, lat })) });
const AIRPORTS = [['KUL', 'KLIA', 2.7456, 101.7072], ['BKI', 'Kota Kinabalu International Airport', 5.9372, 116.051], ['CGK', 'Soekarno–Hatta Airport', -6.1256, 106.6559],
  ['LBU', 'Labuan Airport', 5.3007, 115.25], ['BTH', 'Hang Nadim Airport', 1.121, 104.119], ['SIN', 'Changi Airport', 1.3644, 103.9915], ['KNO', 'Kualanamu Airport', 3.6422, 98.8853],
  ['JHB', 'Senai International Airport', 1.6413, 103.6696], ['LHR', 'Heathrow Airport', 51.47, -0.4543], ['CDG', 'Charles de Gaulle Airport', 49.0097, 2.5479]];
const csv = `type,name,latitude_deg,longitude_deg,iso_country,scheduled_service,iata_code\n${AIRPORTS.map(([c, n, la, lo]) => `large_airport,"${n}",${la},${lo},XX,yes,${c}`).join('\n')}\n`;
export const built = build({
  landCollections: [land],
  links: [],
  ferryWays: [
    way(1, [[1.32, 51.12], [1.6, 51.03], [1.85, 50.97]], { name: 'Dover – Calais', duration: '1:30', motor_vehicle: 'yes' }),
    way(2, [[-1.09, 50.80], [-2.0, 50.3], [-3.0, 49.95]], { name: 'To the island' }),
    // One the map has where it's known none sails: left out.
    way(3, [[101.39, 3.0], [110.0, 2.5], [110.35, 1.6]], { name: 'Port Klang – Kuching' }),
  ],
  terminals: [{ pt: [1.321, 51.121], name: 'Port of Dover' }, { pt: [1.851, 50.971], name: 'Calais' }],
  airportRows: parseCsv(csv),
  checked,
  updated: '2026-11-25',
});
