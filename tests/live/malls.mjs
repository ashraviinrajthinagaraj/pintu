// By hand, against the real search server: what a few searches look like with
// the malls file kept with the app (data/malls.json). Run by
// .github/workflows/check-malls.yml.
//
//   node tests/live/malls.mjs oriental+kopi@101.6869,3.1390 manhattan+fish+market@103.7618,1.4927
import { readFile } from 'node:fs/promises';
import { indexMalls } from '../../js/mall-data.js';
import { searchPlaces } from '../../js/search.js';

const malls = indexMalls(JSON.parse(await readFile(new URL('../../data/malls.json', import.meta.url), 'utf8')));
const asks = process.argv.slice(2);
const fetchImpl = (url, init) => fetch(url, { ...init, headers: { 'user-agent': 'Pintu check (https://github.com/ashraviinrajthinagaraj/pintu)' } });
let inMall = 0, all = 0;
for (const ask of asks.length ? asks : ['oriental+kopi@101.6869,3.1390']) {
  const [words, at] = ask.split('@');
  const q = words.replace(/\+/g, ' ');
  const [lng, lat] = at.split(',').map(Number);
  const found = await searchPlaces(q, { near: { lng, lat }, fetchImpl, malls: async () => malls });
  console.log(`\n== ${q} near ${lat}, ${lng}`);
  for (const p of found) {
    all++;
    if (p.mall) inMall++;
    console.log(`${p.mall ? '*' : ' '} ${p.name}  |  ${p.detail}`);
  }
  await new Promise((r) => setTimeout(r, 1500));
}
console.log(`\n${inMall} of ${all} in a mall`);
