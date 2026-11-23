// A dashcam, from the phone's back camera while you drive. It records in short
// pieces and keeps only the last two minutes, in memory; nothing is kept unless
// you tap to save, or Pintu notices a crash. Then the two minutes before and
// half a minute after are kept on this phone (IndexedDB), and nowhere else. No
// sound is recorded: what's said in the car isn't the road's business.

export const PIECE_MS = 30e3;          // each piece plays on its own
export const KEEP_PIECES = 4;          // two minutes before
export const AFTER_MS = 30e3;          // and half a minute after
export const MAX_CLIPS = 20;           // the oldest go first, but never a crash's
const BITRATE = 2_000_000;             // about 15 MB a minute
const TYPES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

export function pickType(isSupported = (t) => globalThis.MediaRecorder?.isTypeSupported?.(t)) {
  return TYPES.find((t) => { try { return isSupported(t); } catch { return false; } }) || '';
}
export const extOf = (type) => (type.startsWith('video/mp4') ? 'mp4' : 'webm');

// The pieces to keep for a clip: the last few finished before `at`, the one
// recording then, and those after up to `until`.
export function piecesFor(pieces, at, until, keep = KEEP_PIECES) {
  const before = pieces.filter((p) => p.start < at).slice(-(keep + 1));
  const after = pieces.filter((p) => p.start >= at && p.start < until);
  return [...before, ...after];
}

export class Dashcam {
  constructor({ media = () => navigator.mediaDevices, Recorder = () => globalThis.MediaRecorder, now = () => Date.now(), pieceMs = PIECE_MS, afterMs = AFTER_MS, onLost = () => {}, timers = globalThis } = {}) {
    this.media = media;
    this.afterMs = afterMs;
    this.timers = timers;
    this.onLost = onLost;
    this.Recorder = Recorder;
    this.now = now;
    this.pieceMs = pieceMs;
    this.stream = null;
    this.pieces = [];          // { start, end, blob }
    this.current = null;
    this.timer = null;
    this.waiting = [];         // saves waiting for the half minute after
    this.type = '';
  }

  get on() { return !!this.stream; }

  async start() {
    if (this.stream) return true;
    const R = this.Recorder();
    if (!R || !this.media()?.getUserMedia) throw new Error('unsupported');
    this.type = pickType((t) => R.isTypeSupported(t));
    this.stream = await this.media().getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } },
    });
    // Another app took the camera, or it was turned off.
    for (const t of this.stream.getVideoTracks?.() || []) t.addEventListener?.('ended', () => { if (this.stream) { this.stop(); this.onLost(); } });
    this.next();
    this.timer = this.timers.setInterval(() => this.next(), this.pieceMs);
    return true;
  }

  // A fresh piece starts before the last one stops, so nothing falls between.
  next() {
    if (!this.stream) return;
    const R = this.Recorder();
    const piece = { start: this.now(), end: null, blob: null, chunks: [] };
    const rec = new R(this.stream, { ...(this.type ? { mimeType: this.type } : {}), videoBitsPerSecond: BITRATE });
    rec.ondataavailable = (e) => { if (e.data?.size) piece.chunks.push(e.data); };
    rec.onstop = () => {
      piece.end = this.now();
      piece.blob = new Blob(piece.chunks, { type: this.type || piece.chunks[0]?.type || 'video/webm' });
      piece.chunks = null;
      this.settle();
    };
    rec.start();
    const before = this.current;
    this.current = { rec, piece };
    this.pieces.push(piece);
    if (before?.rec.state !== 'inactive') before?.rec.stop();
    // Only what a clip could still want stays in memory.
    const keepFrom = Math.min(this.now() - (KEEP_PIECES + 1) * this.pieceMs, ...this.waiting.map((w) => w.at - (KEEP_PIECES + 1) * this.pieceMs));
    this.pieces = this.pieces.filter((p) => p === piece || (p.end ?? Infinity) >= keepFrom);
  }

  // Asks for a clip of now: resolved with its pieces (blobs) once the half
  // minute after has been recorded too.
  save(reason = 'tap', after = this.afterMs) {
    const at = this.now();
    return new Promise((resolve) => {
      this.waiting.push({ at, until: at + after, reason, resolve });
      // The piece recording now is cut here, so it can be kept as it is.
      if (after === 0) this.next();
      else this.timers.setTimeout(() => this.next(), after);
    });
  }

  // Saves whose half minute is up, with every piece they need finished.
  settle() {
    const now = this.now();
    for (const w of [...this.waiting]) {
      if (now < w.until) continue;
      const pieces = piecesFor(this.pieces, w.at, w.until);
      if (pieces.some((p) => !p.blob)) continue;
      this.waiting = this.waiting.filter((x) => x !== w);
      w.resolve({ at: w.at, reason: w.reason, type: this.type || 'video/webm', blobs: pieces.map((p) => p.blob), seconds: Math.round(pieces.reduce((s, p) => s + ((p.end ?? now) - p.start), 0) / 1000) });
    }
  }

  stop() {
    this.timers.clearInterval(this.timer);
    this.timer = null;
    // Anything still waiting gets what there is.
    for (const w of this.waiting) w.until = Math.min(w.until, this.now());
    if (this.current?.rec.state !== 'inactive') this.current?.rec.stop();
    this.current = null;
    for (const t of this.stream?.getTracks() || []) t.stop();
    this.stream = null;
    this.timers.setTimeout(() => { this.settle(); this.pieces = []; }, 500);
  }
}

/* ---------- Clips kept on the phone ---------- */

const DB = 'pintu-dashcam';
function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('clips', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function tx(mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction('clips', mode);
    const out = fn(t.objectStore('clips'));
    t.oncomplete = () => { db.close(); resolve(out?.result ?? out); };
    t.onerror = () => { db.close(); reject(t.error); };
  }));
}

export async function keepClip(clip) {
  const id = `c${clip.at}`;
  await tx('readwrite', (s) => s.put({ id, ...clip }));
  // Too many: the oldest that wasn't a crash goes.
  const all = await listClips();
  const spare = all.filter((c) => c.reason !== 'crash').reverse();
  const extra = all.length - MAX_CLIPS;
  for (const c of spare.slice(0, Math.max(0, extra))) await deleteClip(c.id);
  return id;
}

// Newest first, without the video itself.
export async function listClips() {
  const all = await tx('readonly', (s) => s.getAll());
  return (all || []).sort((a, b) => b.at - a.at);
}

export const getClip = (id) => tx('readonly', (s) => s.get(id));
export const deleteClip = (id) => tx('readwrite', (s) => s.delete(id));

// Each piece as a file to share or save.
export function clipFiles(clip) {
  const d = new Date(clip.at);
  const two = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  const ext = extOf(clip.type || '');
  return clip.blobs.map((b, i) => new File([b], `pintu-${stamp}-${i + 1}.${ext}`, { type: b.type || clip.type }));
}
