// Every word on screen exists in every language, so nobody sees a key name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { STRINGS_FOR_TEST as STRINGS, loadAllLangs } from '../js/i18n.js';

await loadAllLangs();

const langs = Object.keys(STRINGS);

test('every language has the same words', () => {
  const all = new Set(langs.flatMap((l) => Object.keys(STRINGS[l])));
  for (const l of langs) {
    const missing = [...all].filter((k) => !(k in STRINGS[l]));
    assert.deepEqual(missing, [], `${l} is missing these`);
  }
});

test('every word the app asks for exists', () => {
  const used = new Set();
  for (const file of readdirSync(new URL('../js/', import.meta.url)).filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(new URL(`../js/${file}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)) used.add(m[1]);
  }
  assert.ok(used.size > 200, `found ${used.size}`);
  const missing = [...used].filter((k) => !(k in STRINGS.ms));
  assert.deepEqual(missing, []);
});

test('a placeholder in one language is in the others too', () => {
  const holes = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const key of Object.keys(STRINGS.ms)) {
    if (typeof STRINGS.ms[key] !== 'string') continue;
    for (const l of langs) {
      if (typeof STRINGS[l][key] !== 'string') continue;
      assert.equal(holes(STRINGS[l][key]), holes(STRINGS.ms[key]), `${l}.${key}`);
    }
  }
});

test('no word is given twice in a language (the second would win)', async () => {
  const { readFile } = await import('node:fs/promises');
  const text = await readFile(new URL('../js/i18n.js', import.meta.url), 'utf8');
  let lang = null;
  const seen = {};
  for (const line of text.split('\n')) {
    const block = /^ {2}(ms|en|zh|ta): \{/.exec(line);
    if (block) { lang = block[1]; seen[lang] = new Set(); continue; }
    const key = /^ {4}([A-Za-z_0-9]+): /.exec(line);
    if (!key || !lang) continue;
    assert.ok(!seen[lang].has(key[1]), `${lang}.${key[1]} twice`);
    seen[lang].add(key[1]);
  }
});

test('no id is given to two things on the page (the second would never be found)', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const seen = new Set();
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
    assert.ok(!seen.has(id), `#${id} twice`);
    seen.add(id);
  }
});

test('no icon is given twice (the second would win)', async () => {
  const { readFile } = await import('node:fs/promises');
  const text = await readFile(new URL('../js/icons.js', import.meta.url), 'utf8');
  const block = text.split('export const UI = {')[1].split('\n};')[0];
  const seen = new Set();
  for (const [, name] of block.matchAll(/^ {2}([A-Za-z0-9_]+):/gm)) {
    assert.ok(!seen.has(name), `UI.${name} twice`);
    seen.add(name);
  }
});
