// The server's /ask: words the app didn't understand, as a search it can run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../server/worker.js';
import { ASK_KINDS, ASK_MODELS, BACKUP_MODEL, cleanAsk, firstObject } from '../server/ask.js';
import { forgetCounts } from '../server/tomtom.js';

const PINTU = 'https://ashraviinrajthinagaraj.github.io';
const HOME = 'https://pintu.example.workers.dev';
const KEY = 'gem-key-123';
let n = 0;
// Each test its own words, as the server keeps answers it has given.
const words = (w) => `${w} ${++n}`;
const ask = (q, env, { origin = PINTU, ip = '1.2.3.4' } = {}) => worker.fetch(new Request(`${HOME}/ask?q=${encodeURIComponent(q)}&lang=ms`, { headers: { ...(origin ? { origin } : {}), 'cf-connecting-ip': ip } }), env);
const answer = (obj) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }));

function google(reply) {
  const asked = [];
  globalThis.fetch = async (url, init) => {
    asked.push({ url: String(url), body: JSON.parse(init.body), key: init.headers['x-goog-api-key'] });
    return reply(String(url), asked.length);
  };
  return asked;
}

test('a sentence becomes a search Pintu runs itself: only the words go to Gemini, with what to fill in', async () => {
  forgetCounts();
  const asked = google(() => answer({ kind: 'food', food: 'Roti Canai', where: 'place', place: 'Sunway Pyramid', open: false, halal: true, search: '' }));
  const res = await ask(words('lapar la, nak roti canai halal dekat Sunway Pyramid'), { GEMINI_API_KEY: KEY });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), PINTU);
  const got = await res.json();
  assert.deepEqual(got.ask, { category: 'food', term: 'roti canai', where: 'place', place: 'Sunway Pyramid', open: false, halal: true });
  assert.equal(got.by, ASK_MODELS[0]);
  assert.equal(asked.length, 1);
  assert.match(asked[0].url, new RegExp(`/models/${ASK_MODELS[0]}:generateContent$`));
  assert.equal(asked[0].key, KEY);
  assert.equal(asked[0].body.contents[0].parts[0].text.startsWith('lapar la, nak roti canai halal dekat Sunway Pyramid'), true);
  assert.equal(asked[0].body.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(asked[0].body.generationConfig.responseSchema.properties.kind.enum, [...ASK_KINDS, 'place', 'none']);
  // Nothing about where you are or who you are: the words, and how to answer.
  assert.deepEqual(Object.keys(asked[0].body).sort(), ['contents', 'generationConfig', 'systemInstruction']);
  assert.deepEqual(asked[0].body.contents, [{ role: 'user', parts: [{ text: asked[0].body.contents[0].parts[0].text }] }]);
  assert.doesNotMatch(JSON.stringify(asked[0].body), /\d+\.\d{3,}/, 'no coordinates');
});

test('the second model when the first has used its day, then Workers AI when Gemini can\'t', async () => {
  forgetCounts();
  let asked = google((url, i) => (i === 1 ? new Response(`quota for ${KEY}`, { status: 429 }) : answer({ kind: 'fuel', food: '', where: 'route', place: '', open: false, halal: false, search: '' })));
  let got = await (await ask(words('saya nak isi minyak on the way'), { GEMINI_API_KEY: KEY })).json();
  assert.equal(asked.length, 2);
  assert.match(asked[1].url, new RegExp(ASK_MODELS[1]));
  assert.equal(got.by, ASK_MODELS[1]);
  assert.deepEqual(got.ask, { category: 'fuel', term: '', where: 'route', place: '', open: false, halal: false });
  // Neither: Cloudflare's own, made for the languages of Southeast Asia.
  asked = google(() => new Response('down', { status: 503 }));
  const ran = [];
  const AI = { run: async (model, input) => { ran.push({ model, input }); return { response: 'Sure! {"kind":"ev","food":"","where":"here","place":"","open":false,"halal":false,"search":""}' }; } };
  got = await (await ask(words('where can I charge my car'), { GEMINI_API_KEY: KEY, AI })).json();
  assert.equal(got.by, BACKUP_MODEL);
  assert.equal(got.ask.category, 'ev');
  assert.equal(ran[0].model, BACKUP_MODEL);
  assert.equal(ran[0].input.messages[1].content.startsWith('where can I charge my car'), true);
  // Some models answer as a chat does.
  got = await (await ask(words('nak tidur malam ni'), { AI: { run: async () => ({ choices: [{ message: { content: '```json\n{"kind":"hotel","food":"","where":"here","place":"","open":false,"halal":false,"search":""}\n```' } }] }) } })).json();
  assert.equal(got.ask.category, 'hotel');
  // No Gemini key at all: straight to Workers AI.
  google(() => { throw new Error('Gemini asked without a key'); });
  got = await (await ask(words('mana nak solat'), { AI: { run: async () => ({ response: { kind: 'surau', food: '', where: 'here', place: '', open: false, halal: false, search: '' } }) } })).json();
  assert.equal(got.ask.category, 'surau');
});

test('a particular place is searched for by its name; nothing useful is "none"; nothing set up says so', async () => {
  forgetCounts();
  google(() => answer({ kind: 'place', food: '', where: 'here', place: '', open: false, halal: false, search: 'Hospital Kuala Lumpur' }));
  assert.deepEqual(await (await ask(words('tolong bawa saya ke Hospital Kuala Lumpur'), { GEMINI_API_KEY: KEY })).json(), { search: 'Hospital Kuala Lumpur', by: ASK_MODELS[0] });
  google(() => answer({ kind: 'none', food: '', where: 'here', place: '', open: false, halal: false, search: '' }));
  assert.equal((await (await ask(words('apa khabar semua'), { GEMINI_API_KEY: KEY })).json()).none, true);
  assert.equal((await ask(words('roti canai'), {})).status, 503);
  google(() => new Response('down', { status: 500 }));
  assert.equal((await ask(words('roti canai'), { GEMINI_API_KEY: KEY })).status, 502);
  assert.equal((await ask('a', { GEMINI_API_KEY: KEY })).status, 400);
});

test('only Pintu\'s page may ask, a little at a time, and the same words aren\'t asked twice', async () => {
  forgetCounts();
  const asked = google(() => answer({ kind: 'toilets', food: '', where: 'here', place: '', open: false, halal: false, search: '' }));
  assert.equal((await ask(words('tandas'), { GEMINI_API_KEY: KEY }, { origin: 'https://evil.example' })).status, 403);
  assert.equal(asked.length, 0);
  const same = words('nak cari tandas awam yang bersih');
  await ask(same, { GEMINI_API_KEY: KEY });
  await ask(same.toUpperCase(), { GEMINI_API_KEY: KEY });
  assert.equal(asked.length, 1, 'kept');
  let last;
  for (let i = 0; i < 25; i++) last = await ask(words('tandas'), { GEMINI_API_KEY: KEY }, { ip: '9.9.9.9' });
  assert.equal(last.status, 429);
});

test('what a model says is made safe: only the kinds Pintu has, short words, no markup', () => {
  assert.deepEqual(cleanAsk({ kind: 'casino', food: '', where: 'here' }), { none: true });
  assert.deepEqual(cleanAsk(null), { none: true });
  const odd = cleanAsk({ kind: 'food', food: '<b>Nasi Lemak</b> ' + 'x'.repeat(80), where: 'nowhere', place: 'KLCC', open: 'yes', halal: true }).ask;
  assert.ok(odd.term.length <= 40 && !/[<>]/.test(odd.term) && odd.term.includes('nasi lemak'), odd.term);
  assert.deepEqual({ ...odd, term: '' }, { category: 'food', term: '', where: 'here', place: '', open: false, halal: true }, 'an unknown "where" is near you, and only true is true');
  assert.equal(cleanAsk({ kind: 'hotel', where: 'place', place: '' }).ask.where, 'here', 'near nowhere is near you');
  assert.equal(cleanAsk({ kind: 'hospital', food: 'nasi', where: 'here' }).ask.term, '', 'a dish only for food');
  assert.deepEqual(cleanAsk({ kind: 'place', search: 'x' }), { none: true });
  assert.deepEqual(firstObject('Here you go:\n```json\n{"kind":"food"}\n```'), { kind: 'food' });
  assert.equal(firstObject('no idea'), null);
});

test('checked by hand: each ask with who answered and how long it took', async () => {
  forgetCounts();
  google(() => answer({ kind: 'food', food: '', where: 'route', place: '', open: false, halal: false, search: '' }));
  const res = await worker.fetch(new Request(`${HOME}/ask?check`, { headers: { 'cf-connecting-ip': '5.5.5.5' } }), { GEMINI_API_KEY: KEY });
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.match(text, /^Ask: working\./);
  assert.match(text, new RegExp(`"by":"${ASK_MODELS[0]}"`));
  assert.doesNotMatch(text, new RegExp(KEY));
  // Not too often, as each one uses some of the day's allowance.
  await worker.fetch(new Request(`${HOME}/ask?check`, { headers: { 'cf-connecting-ip': '5.5.5.5' } }), { GEMINI_API_KEY: KEY });
  assert.equal((await worker.fetch(new Request(`${HOME}/ask?check`, { headers: { 'cf-connecting-ip': '5.5.5.5' } }), { GEMINI_API_KEY: KEY })).status, 429);
});

test('the AI binding is in both sets of server settings', () => {
  for (const file of ['../server/wrangler.toml', '../wrangler.toml']) {
    const settings = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(settings, /^\[ai\]\nbinding = "AI"$/m, file);
  }
});
