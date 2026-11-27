// Telling OpenStreetMap the map is wrong somewhere: a note left at the spot,
// for its volunteer mappers to look at and put right (the roads Pintu routes
// on, and the places it finds, all come from OpenStreetMap). Notes are public:
// anyone can read them, with where they were left. Left without an account,
// so no name goes with it.

export const NOTES_API = 'https://api.openstreetmap.org/api/0.6/notes.json';
export const NOTE_URL = 'https://www.openstreetmap.org/note/';
const FROM = 'https://github.com/ashraviinrajthinagaraj/pintu';

export const NOTE_KINDS = ['closed', 'missing', 'oneway', 'place', 'newroad', 'other'];
export const NOTE_LEAST = 10;     // a note needs this much said to be of use to anyone
export const NOTE_MOST = 1500;

// What the mappers read: the kind of problem in the language asked, and in
// English too (they come from everywhere), what was written, and where from.
export function noteText({ kind, text, words, english }) {
  const what = words[kind] && kind !== 'other' ? (english[kind] && english[kind] !== words[kind] ? `${words[kind]} / ${english[kind]}` : words[kind]) : '';
  const body = String(text || '').trim().slice(0, NOTE_MOST);
  return [what ? `${what}: ${body}` : body, '', `Sent with Pintu, a navigation app (${FROM})`].join('\n');
}

export class NoteError extends Error {
  constructor(status, message) {
    super(message || `HTTP ${status}`);
    this.status = status;
  }
}

// Left at the spot: the note's number, to follow it at NOTE_URL + id.
export async function sendNote({ lng, lat, text, fetchImpl = (...a) => fetch(...a), signal }) {
  const body = new URLSearchParams({ lat: lat.toFixed(6), lon: lng.toFixed(6), text });
  let res;
  try {
    res = await fetchImpl(NOTES_API, { method: 'POST', body, signal });
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    throw new NoteError(0, 'offline');
  }
  if (!res.ok) {
    let said = '';
    try { said = (await res.text()).trim().slice(0, 160); } catch { /* none */ }
    throw new NoteError(res.status, said);
  }
  const json = await res.json().catch(() => null);
  const id = json?.properties?.id ?? json?.id;
  if (!Number.isFinite(Number(id))) throw new NoteError(res.status, 'no note number');
  return Number(id);
}
