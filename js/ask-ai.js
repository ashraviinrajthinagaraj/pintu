// When Pintu's own word lists (understandAsk in voice-search.js) don't follow
// what was typed or said, the server is asked what it means (server/ask.js):
// Google's Gemini, or Cloudflare's Workers AI when Gemini can't. Only the words
// are sent; never where you are, your route, or who you are. What comes back is
// a search Pintu runs itself, as if it had understood the words on the phone.
// It can be turned off in Settings.

import { CONFIG } from './config.js';

const WAIT_MS = 4500;
const MOST = 200;
const HAN = /[㐀-鿿]/g;
// The kinds of place there are, as the server may name them.
const KINDS = ['food', 'fuel', 'ev', 'hotel', 'hospital', 'sights', 'market', 'ideas', 'sunset', 'toilets', 'playground', 'drivethru', 'rest', 'surau', 'night'];

// Worth asking about: a sentence, not a name. Three words or more (or four
// Chinese characters), and not a link or a pair of coordinates.
export function worthAsking(text) {
  const t = String(text || '').trim();
  if (t.length < 6 || t.length > MOST || /https?:\/\/|^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(t)) return false;
  return t.split(/\s+/).length >= 3 || (t.match(HAN) || []).length >= 4;
}

// The server's answer, as the app's own understanding would have it: an ask
// ({ kind: 'ask', … }), a name to search for ({ kind: 'search', query }), or null.
export function fromAnswer(json) {
  if (json?.search && typeof json.search === 'string') return { kind: 'search', query: json.search.slice(0, 80), ai: true };
  const a = json?.ask;
  if (!a || !KINDS.includes(a.category)) return null;
  const where = ['here', 'place', 'route'].includes(a.where) ? a.where : 'here';
  return {
    kind: 'ask',
    category: a.category,
    term: a.category === 'food' ? String(a.term || '').slice(0, 40) : '',
    where: where === 'place' && !a.place ? 'here' : where,
    place: where === 'place' ? String(a.place || '').slice(0, 60) : '',
    open: a.open === true,
    halal: a.halal === true || undefined,
    ai: true,
  };
}

const kept = new Map();
export const forgetAsked = () => kept.clear();

// What the server makes of these words; null when it can't say (or isn't reached in time).
export async function askAi(text, lang, { signal, fetchImpl = (...a) => fetch(...a), server = CONFIG.server } = {}) {
  if (!server) return null;
  const q = String(text || '').trim().slice(0, MOST);
  const memo = `${lang}|${q.toLowerCase()}`;
  if (kept.has(memo)) return kept.get(memo);
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  signal?.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, WAIT_MS);
  try {
    const res = await fetchImpl(`${server}/ask?${new URLSearchParams({ q, lang })}`, { signal: ctrl.signal });
    if (!res.ok) return null;
    const found = fromAnswer(await res.json());
    kept.set(memo, found);
    return found;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
