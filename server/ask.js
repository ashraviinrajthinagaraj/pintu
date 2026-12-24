// /ask?q=…&lang=ms: something typed or said that Pintu's own word lists didn't
// understand ("somewhere quiet for lunch on the way, not too far off the
// highway"), turned into a search the app then runs itself, as if it had been
// understood on the phone (see understandAsk in js/voice-search.js).
//
// Only the words come here: no position, no route, nobody's name, and none of it
// is kept. Google's Gemini is asked first, with the same key as the voices
// (GEMINI_API_KEY); on its free plan Google may use what's sent to improve its
// products, which is why nothing else is sent. When Gemini can't (no key, its
// daily allowance used, or down), Cloudflare's own Workers AI (the AI binding in
// wrangler.toml), with SEA-LION, a model made for the languages of Southeast
// Asia. Cloudflare doesn't train on what's sent to it.

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
// Each has its own daily allowance, so the second carries on when the first runs
// out. Checked from GitHub, the newer answered in well under a second, the older
// in two or three.
export const ASK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
export const BACKUP_MODEL = '@cf/aisingapore/gemma-sea-lion-v4-27b-it';
const WAIT_MS = 5000;
const MAX_WORDS = 200;

// The kinds of place Pintu can find. The last three only on the way, with a route.
export const ASK_KINDS = ['food', 'fuel', 'ev', 'hotel', 'hospital', 'sights', 'market', 'ideas', 'sunset', 'toilets', 'playground', 'drivethru', 'rest', 'surau', 'night'];

export const ASK_PROMPT = `You read what someone typed or said into a navigation app in Malaysia, and say what they want to find, as JSON. It may be in Malay, English, Manglish, Chinese, Tamil, Turkish, Spanish, Russian or Arabic, and may have spelling mistakes or words from speech recognition.

Answer with one JSON object, and nothing else:
{"kind": "...", "food": "...", "where": "...", "place": "...", "open": false, "halal": false, "search": "..."}

kind, one of:
- food: anywhere to eat or drink (restaurant, mamak, cafe, kopitiam, a dish)
- fuel: petrol station
- ev: electric car charging
- hotel: somewhere to stay
- hospital: hospital, clinic, emergency
- sights: places to visit, attractions
- market: pasar malam, night market
- ideas: somewhere for a day out or the weekend (waterfall, beach, park)
- sunset: somewhere to watch the sunset
- toilets
- playground
- drivethru
- rest: R&R, rest area on the highway
- surau: somewhere to pray (surau, mosque, masjid)
- night: open all night, 24 hours
- place: one particular place by its name or address
- none: not asking for a place
food: for kind food, the dish or kind of food as people in Malaysia would search for it ("nasi lemak", "mamak", "coffee", "seafood"); "" for anywhere to eat.
where: "route" if they want it on the way, along the route, or not far off the road; "place" if near a named place; else "here".
place: for where "place", that place's name as they wrote it; else "".
open: true if they want it open now, still open, or open late.
halal: true if they want it halal or Muslim-friendly.
search: for kind place, the place's name to search for, without "take me to", "I want to go to" and the like; else "".
Leave out anything else they asked for (cheap, quiet, nice, big).

Examples:
"somewhere quiet for lunch on the way, not too far off the highway" -> {"kind":"food","food":"","where":"route","place":"","open":false,"halal":false,"search":""}
"lapar la, nak roti canai dekat Sunway Pyramid" -> {"kind":"food","food":"roti canai","where":"place","place":"Sunway Pyramid","open":false,"halal":false,"search":""}
"tolong bawa saya ke Hospital Kuala Lumpur" -> {"kind":"place","food":"","where":"here","place":"","open":false,"halal":false,"search":"Hospital Kuala Lumpur"}
"where can I charge my car" -> {"kind":"ev","food":"","where":"here","place":"","open":false,"halal":false,"search":""}
"附近有没有还开着的清真餐厅" -> {"kind":"food","food":"","where":"here","place":"","open":true,"halal":true,"search":""}`;

// What Gemini is asked to fill in, so its answer is always this shape.
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    kind: { type: 'STRING', enum: [...ASK_KINDS, 'place', 'none'] },
    food: { type: 'STRING' },
    where: { type: 'STRING', enum: ['here', 'place', 'route'] },
    place: { type: 'STRING' },
    open: { type: 'BOOLEAN' },
    halal: { type: 'BOOLEAN' },
    search: { type: 'STRING' },
  },
  required: ['kind', 'food', 'where', 'place', 'open', 'halal', 'search'],
};

const short = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// Whatever a model said, made safe to hand on: { ask: {...} }, { search }, or
// { none: true }. Anything it shouldn't have said is left out.
export function cleanAsk(found) {
  if (!found || typeof found !== 'object') return { none: true };
  const kind = String(found.kind || '').toLowerCase();
  if (kind === 'place') {
    const search = short(found.search, 80);
    return search.length >= 2 ? { search } : { none: true };
  }
  if (!ASK_KINDS.includes(kind)) return { none: true };
  const where = ['here', 'place', 'route'].includes(found.where) ? found.where : 'here';
  const place = where === 'place' ? short(found.place, 60) : '';
  return {
    ask: {
      category: kind,
      term: kind === 'food' ? short(found.food, 40).toLowerCase() : '',
      where: where === 'place' && !place ? 'here' : where,
      place,
      open: found.open === true,
      halal: found.halal === true,
    },
  };
}

// The first {...} in what a model wrote, read as JSON; null if there's none.
export function firstObject(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(s.slice(start, end + 1)); } catch { return null; }
}

async function fromGemini(q, key, trace) {
  for (const model of ASK_MODELS) {
    const started = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), WAIT_MS);
    try {
      const res = await fetch(`${GEMINI}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: ASK_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: q }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0, maxOutputTokens: 200 },
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        trace?.push({ by: model, status: res.status, ms: Date.now() - started, why: String(await res.text()).split(key).join('***').replace(/\s+/g, ' ').slice(0, 160) });
        continue;
      }
      const json = await res.json();
      const text = (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      trace?.push({ by: model, status: res.status, ms: Date.now() - started });
      const found = firstObject(text);
      if (found) return { found, by: model };
    } catch (err) {
      trace?.push({ by: model, ms: Date.now() - started, why: err.name === 'AbortError' ? 'no answer in time' : String(err.message).slice(0, 120) });
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function fromWorkersAi(q, ai, trace) {
  const started = Date.now();
  try {
    const out = await ai.run(BACKUP_MODEL, {
      messages: [{ role: 'system', content: ASK_PROMPT }, { role: 'user', content: q }],
      max_tokens: 200,
      temperature: 0,
    });
    // Its words come back as `response`, or as a chat answer's message, by model.
    const said = out?.response ?? out?.choices?.[0]?.message?.content ?? out?.result?.response ?? '';
    const found = said && typeof said === 'object' ? said : firstObject(String(said));
    trace?.push({ by: BACKUP_MODEL, ms: Date.now() - started, ...(found ? {} : { said: String(typeof said === 'string' ? said : JSON.stringify(out)).replace(/\s+/g, ' ').slice(0, 200) }) });
    return found ? { found, by: BACKUP_MODEL } : null;
  } catch (err) {
    trace?.push({ by: BACKUP_MODEL, ms: Date.now() - started, why: String(err.message).slice(0, 120) });
    return null;
  }
}

// What these words ask for, from whichever can say. `trace` collects how each try went.
export async function understandWords(q, env, trace) {
  const got = (env?.GEMINI_API_KEY && await fromGemini(q, env.GEMINI_API_KEY, trace))
    || (env?.AI && await fromWorkersAi(q, env.AI, trace));
  if (!got) return null;
  return { ...cleanAsk(got.found), by: got.by };
}

// The same words asked again soon: the same answer, without asking again.
const kept = new Map();
const KEEP = 500;

export async function askRoute(url, origin, env, reply) {
  const q = short(url.searchParams.get('q'), MAX_WORDS);
  if (q.length < 3) return reply({ error: 'nothing asked' }, origin, 400);
  if (!env?.GEMINI_API_KEY && !env?.AI) return reply({ error: 'not set up' }, origin, 503);
  const memo = q.toLowerCase();
  if (kept.has(memo)) return reply(kept.get(memo), origin, 200, { 'cache-control': 'no-store' });
  const answer = await understandWords(q, env);
  if (!answer) return reply({ error: 'unavailable' }, origin, 502);
  if (kept.size >= KEEP) kept.delete(kept.keys().next().value);
  kept.set(memo, answer);
  return reply(answer, origin, 200, { 'cache-control': 'no-store' });
}

// Opened by hand (no page asking): a few asks, with which model answered each and
// how long it took, so it can be checked from anywhere without the page.
export const CHECK_ASKS = [
  'somewhere quiet for lunch on the way, not too far off the highway',
  'lapar la, nak roti canai dekat Sunway Pyramid',
  'saya nak isi minyak',
  'tolong bawa saya ke Hospital Kuala Lumpur',
  '附近有没有还开着的清真餐厅',
];
export async function askCheck(env, which) {
  const lines = [];
  for (const q of CHECK_ASKS) {
    const trace = [];
    const only = which === 'backup' ? { AI: env?.AI } : which === 'gemini' ? { GEMINI_API_KEY: env?.GEMINI_API_KEY } : env;
    const answer = await understandWords(q, only, trace);
    lines.push(`${q}\n  -> ${answer ? JSON.stringify(answer) : 'nothing'}\n  ${trace.map((t) => JSON.stringify(t)).join('\n  ')}`);
  }
  const ok = lines.every((l) => !l.includes('-> nothing'));
  return new Response(`Ask: ${ok ? 'working' : 'not all answered'}.\n\n${lines.join('\n\n')}\n`, {
    status: ok ? 200 : 502,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
