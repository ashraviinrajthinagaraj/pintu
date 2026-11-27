// Moving Pintu to another phone, or to the Play Store's Pintu: everything this
// phone remembers (saved places, settings, vehicles, trips...) locked with a
// code made here, kept by Pintu's hub for a week, and opened with the same code
// there. The hub never sees the code, only a fingerprint of it to find the
// locked copy by, so it can't open what it keeps.
import { get, isCode, post, randomCode } from './hub.js';

export const CODE_LENGTH = 12;
export const MOVE_MAX = 500000;      // characters of locked copy the hub takes
const PREFIX = 'pintu.';

// What stays with this phone: things tied to it (its alerts, a trip or hike
// shared right now, maps saved for no signal) and things worth nothing elsewhere.
export const STAYS = new Set([
  'device', 'commuteId', 'convoy', 'share', 'hikeShare', 'hikesFollowed', 'guardsFollowed', 'hike', 'trip',
  'carScreen', 'errors', 'tomtomUse', 'areas', 'mapSaved', 'parkingRemind', 'leaveRemind',
]);

const keyOk = (k) => /^[A-Za-z0-9_-]{1,40}$/.test(k) && !STAYS.has(k);

// Everything worth taking, as stored.
export function gather(storage = globalThis.localStorage) {
  const keys = {};
  for (let i = 0; i < storage.length; i++) {
    const full = storage.key(i);
    if (!full?.startsWith(PREFIX)) continue;
    const k = full.slice(PREFIX.length);
    if (keyOk(k)) keys[k] = storage.getItem(full);
  }
  return keys;
}

// "abcdefghjkmn" as "ABCD-EFGH-JKMN", and back from however it was typed.
export const showCode = (code) => code.toUpperCase().replace(/(.{4})(?=.)/g, '$1-');
export function readCode(typed) {
  const code = String(typed || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return isCode(code, CODE_LENGTH) ? code : null;
}

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// The fingerprint the hub finds the copy by, and the key that locks it, both from the code.
export async function fingerprint(code) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(`pintu-move-id:${code}`))).slice(0, 32);
}
async function lockKey(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: enc.encode('pintu-move-key'), iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

// Squeezed before it's locked, where the phone can: a year of trips is mostly
// the same words over and over.
async function squeeze(bytes) {
  if (typeof CompressionStream !== 'function') return bytes;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
async function unsqueeze(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export async function lock(code, keys, now = Date.now()) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = await squeeze(enc.encode(JSON.stringify({ v: 1, app: 'pintu', at: now, keys })));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockKey(code), plain));
  const out = new Uint8Array(iv.length + sealed.length);
  out.set(iv);
  out.set(sealed, iv.length);
  return b64(out);
}

export async function unlock(code, data) {
  const bytes = unb64(data);
  const plain = await unsqueeze(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, await lockKey(code), bytes.subarray(12))));
  const body = JSON.parse(new TextDecoder().decode(plain));
  if (body?.app !== 'pintu' || body.v !== 1 || !body.keys || typeof body.keys !== 'object') throw new Error('not a move');
  return body;
}

export class MoveError extends Error {
  constructor(code) {
    super(code);
    this.code = code;   // tooBig, offline, notFound, wrongCode
  }
}

// Locks everything up and leaves it with the hub: the code to open it with.
export async function makeMove({ storage = globalThis.localStorage, now = Date.now(), fetchImpl } = {}) {
  const code = randomCode(CODE_LENGTH);
  const data = await lock(code, gather(storage), now);
  if (data.length > MOVE_MAX) throw new MoveError('tooBig');
  try {
    const r = await post('/move/put', { id: await fingerprint(code), data }, { fetchImpl });
    return { code, until: r?.until || now + 7 * 86400000 };
  } catch {
    throw new MoveError('offline');
  }
}

// Fetches and opens what the code locked, and puts it on this phone. What this
// phone has that the copy hasn't is kept; what's in both, the copy's wins.
export async function takeMove(code, { storage = globalThis.localStorage, fetchImpl } = {}) {
  let r;
  try {
    r = await get(`/move?id=${await fingerprint(code)}`, { fetchImpl });
  } catch (err) {
    throw new MoveError(err?.status === 404 ? 'notFound' : 'offline');
  }
  let body;
  try {
    body = await unlock(code, r.data);
  } catch {
    throw new MoveError('wrongCode');
  }
  return { count: putKeys(body.keys, storage), at: body.at };
}

// What a copy holds, put on this phone: how many things.
function putKeys(keys, storage) {
  let n = 0;
  for (const [k, v] of Object.entries(keys)) {
    if (!keyOk(k) || typeof v !== 'string' || v.length > MOVE_MAX) continue;
    try {
      JSON.parse(v);
      storage.setItem(PREFIX + k, v);
      n++;
    } catch { /* not something Pintu wrote */ }
  }
  return n;
}

// A backup kept as a file, on this phone or anywhere you like: the same as a
// move, but not locked, as it never leaves your hands. Opened again here, or on
// another phone; what's in both, the file's wins.
export const backupName = (now = Date.now()) => `pintu-${new Date(now).toISOString().slice(0, 10)}.json`;
export function backupText(storage = globalThis.localStorage, now = Date.now()) {
  return JSON.stringify({ v: 1, app: 'pintu', at: now, keys: gather(storage) });
}
export function restoreBackup(text, storage = globalThis.localStorage) {
  let body;
  try { body = JSON.parse(text); } catch { throw new MoveError('notBackup'); }
  if (body?.app !== 'pintu' || body.v !== 1 || !body.keys || typeof body.keys !== 'object' || Array.isArray(body.keys)) throw new MoveError('notBackup');
  return { count: putKeys(body.keys, storage), at: body.at };
}
