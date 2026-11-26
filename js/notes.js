// Notes on places: a gate code, "the third house after the surau", which
// block. Kept on the phone only, each by where the place is, so the note comes
// back whichever way the place is found again.

import { haversine } from './geo.js';

export const NOTE_NEAR_M = 40;      // a place found again within this is the same place
export const NOTE_MOST = 200;       // characters
export const NOTES_KEPT = 300;

// The note for a place, or null: the nearest within NOTE_NEAR_M.
export function noteFor(notes, place) {
  if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return null;
  let best = null, bestD = Infinity;
  for (const n of notes || []) {
    const d = haversine([place.lng, place.lat], [n.lng, n.lat]);
    if (d <= NOTE_NEAR_M && d < bestD) { best = n; bestD = d; }
  }
  return best;
}

// The notes with this place's set to `text` (or taken away when it's blank),
// the newest first, no more than NOTES_KEPT.
export function withNote(notes, place, text, now = Date.now()) {
  const old = noteFor(notes, place);
  const rest = (notes || []).filter((n) => n !== old);
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, NOTE_MOST);
  if (!clean) return rest;
  return [{ lat: place.lat, lng: place.lng, name: place.name || '', text: clean, at: now }, ...rest].slice(0, NOTES_KEPT);
}
