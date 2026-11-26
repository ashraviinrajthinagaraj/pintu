// Broken down: where you are in the words a tow truck or the highway's patrol
// need (the road, which way, the nearest kilometre post), who to call, what to
// do while you wait, and the nearest workshops, open now first.
//
// PLUS's patrol, PLUSRonda, makes small repairs and tows Class 1 vehicles to the
// nearest toll plaza or R&R; PLUSLine is 1800 88 0000, free (plus.com.my,
// "PLUSRonda"). PLUS runs the North–South Expressway and its Central Link
// (ELITE), the NKVE, the Seremban–Port Dickson Highway, the Second Link,
// the Butterworth–Kulim Expressway and the Penang Bridge (plus.com.my, "Our
// Expressways"). The roads are known by name, or by number.

import { haversine } from './geo.js';

export const PLUS_LINE = { tel: '1800880000', shown: '1800 88 0000' };

const PLUS_NAMES = /utara.?selatan|north.?south|\bnkve\b|lembah klang baru|new klang valley|\belite\b|central link|hubungan tengah|linkedua|second link|laluan kedua|butterworth.?kulim|\bbke\b|seremban.?port dickson|jambatan pulau pinang|penang bridge/i;
// Their route numbers: E1 and E2 (the North–South Expressway and the NKVE), E3
// (Second Link), E6 (ELITE), E15 (BKE), E29 (Seremban–Port Dickson), E36 (Penang Bridge).
const PLUS_REFS = new Set(['E1', 'E2', 'E3', 'E6', 'E15', 'E29', 'E36']);

export function isPlusRoad(names) {
  return [].concat(names || []).some((n) => {
    const s = String(n || '').trim();
    return PLUS_NAMES.test(s) || PLUS_REFS.has(s.toUpperCase().replace(/\s+/g, ''));
  });
}

// Kilometre posts mapped near you.
export const milestoneQuery = (at) => `[out:json][timeout:10];node["highway"="milestone"](around:1500,${at.lat.toFixed(5)},${at.lng.toFixed(5)});out tags 40;`;

// The nearest post with a distance on it: { km, metres } or null.
export function nearestMilestone(json, at) {
  let best = null;
  for (const el of json?.elements || []) {
    const km = parseFloat(String(el.tags?.distance ?? el.tags?.['distance:km'] ?? '').replace(',', '.'));
    if (!Number.isFinite(km) || !Number.isFinite(el.lat)) continue;
    const metres = haversine([at.lng, at.lat], [el.lon, el.lat]);
    if (!best || metres < best.metres) best = { km, metres };
  }
  return best;
}

export const workshopQuery = (at, radius = 15000) =>
  `[out:json][timeout:15];nwr["shop"~"^(car_repair|tyres)$"](around:${radius},${at.lat.toFixed(5)},${at.lng.toFixed(5)});out center tags 80;`;

// [{ id, name, kind, lng, lat, hours, phone }]
export function parseWorkshops(json) {
  const out = [];
  for (const el of json?.elements || []) {
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const t = el.tags || {};
    out.push({
      id: `${el.type}/${el.id}`,
      name: t.name || t.brand || '',
      kind: t.shop,
      lng,
      lat,
      ...(t.opening_hours ? { hours: t.opening_hours } : {}),
      ...(t.phone || t['contact:phone'] ? { phone: String(t.phone || t['contact:phone']).split(';')[0].trim() } : {}),
    });
  }
  return out;
}

// Open now first (nearest first), then those whose hours aren't known; shut ones last.
export function rankWorkshops(list, at, openNow) {
  const near = list.map((w) => ({ ...w, distance: haversine([at.lng, at.lat], [w.lng, w.lat]), open: openNow(w) }));
  const rank = (w) => (w.open === true ? 0 : w.open == null ? 1 : 2);
  return near.sort((a, b) => rank(a) - rank(b) || a.distance - b.distance).slice(0, 6);
}

// A number to dial, as tel: wants it: "+60 3-1234 5678" → "+60312345678".
export const telOf = (phone) => String(phone || '').replace(/[^\d+]/g, '');
