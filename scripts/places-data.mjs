// The files js/place-index.js searches, from the places scripts/places-extract.py
// took out of Overture Maps. See js/place-index.js for how they're laid out.
//
//   node scripts/places-data.mjs places.tsv outdir
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { EMPTY, KINDS, cellAt, fileOf, fold, keysOf, longKeyOf, wordsOf } from '../js/place-index.js';

export const MOST = 2000;       // places in one file, about 50 KB as sent
const TOP = 400;                // the best-known kept with a common beginning
const FEW = 250;
const MAX_LEVEL = 10;
const REGION_BOXES = {
  my: { home: true, boxes: [[99.5, 0.8, 119.4, 7.6]] },
  balkan: { boxes: [[15.6, 39.6, 21.1, 45.4], [21.1, 40.8, 23.1, 43.3]] },
  tr: { boxes: [[25.6, 35.8, 44.9, 42.2]] },
};

// Overture's many categories in the few Pintu has an icon and a word for.
const RULES = [
  [/gas_station|fuel|petrol/, 'fuel'], [/ev_charging|charging_station/, 'charging_station'], [/food_court|hawker/, 'food_court'],
  [/fast_food|burger|fried_chicken/, 'fast_food'], [/coffee|cafe|tea_room|bubble_tea|tea_house/, 'cafe'],
  [/restaurant|diner|bistro|steakhouse|food_truck|food_stand|eatery|buffet|pizzeria|noodle|sushi|kebab/, 'restaurant'],
  [/hotel|resort|hostel|motel|lodging|lodge|bed_and_breakfast|inn$|accommodation|homestay/, 'hotel'],
  [/veterinar|pet_/, 'shop'], [/hospital/, 'hospital'], [/pharmacy|drug_store/, 'pharmacy'], [/clinic|doctor|dentist|medical|health_care|physician|dental/, 'clinic'],
  [/mosque|muslim/, 'mosque'], [/place_of_worship|church|temple|synagogue|religious/, 'place_of_worship'],
  [/university|college/, 'university'], [/school|education|kindergarten/, 'school'], [/^atm|atms/, 'atm'], [/bank/, 'bank'],
  [/parking/, 'parking'], [/supermarket|grocery|hypermarket/, 'supermarket'], [/convenience/, 'convenience'], [/shopping_(center|mall)|mall$/, 'mall'],
  [/museum|art_gallery/, 'museum'], [/police/, 'police'], [/post_office/, 'post_office'], [/gym|fitness|sports|stadium|swimming/, 'sports_centre'],
  [/cinema|movie/, 'cinema'], [/library/, 'library'], [/tire/, 'tyres'], [/automotive_repair|car_repair|auto_body|mechanic/, 'car_repair'],
  [/^airport|airport_terminal/, 'aerodrome'], [/train_station|metro_station|transit_station|bus_station/, 'station'], [/beach/, 'beach'], [/^park$|national_park|garden|playground/, 'park'],
  [/attraction|landmark|monument|historic|viewpoint|zoo|aquarium|theme_park|amusement/, 'attraction'],
  [/shop|store|salon|spa|market|dealer|boutique|bakery|barber|laundry/, 'shop'],
];
export function kindIndex(cat) {
  const rule = RULES.find(([re]) => re.test(cat));
  return rule ? Math.max(0, KINDS.findIndex((k) => k?.[0] === rule[1])) : 0;
}

// Not places to drive to, or nobody's business: a page someone made for their
// own home, one with a phone number or an address of the web for a name.
const HOME_PAGE = /\b(rumah|bilik|umah)\s*(aku|ku|kami|saya|kita|mak|mama|emak|abah|ayah|ibu|opah|nenek|tok|atok|mertua|mil|sewa ku|keluarga)\b|\b(my|our)\s+(sweet\s+)?(home|house|room|bed|crib)\b|home\s*sweet\s*home|\b(evim|evimiz|shtepia ime)\b|\bat home\b/i;
const NOT_A_NAME = /https?:|www\.|\.com\b.*\/|@\w+\.|\+?\d[\d\s-]{8,}\d|^.$|[{}<>|\\]/i;
export function wanted(name) {
  return !!name && name.length <= 80 && !HOME_PAGE.test(name) && !NOT_A_NAME.test(name) && /\p{L}/u.test(name) && wordsOf(name).length > 0;
}

// "Jalan SS 2/24, Petaling Jaya", without the town twice or a line of nothing.
export function detailOf(street, town) {
  const s = street.replace(/https?:\S+/g, '').replace(/[\t#]/g, ' ').replace(/(^[\s,.-]+|[\s,.-]+$)/g, '').slice(0, 70).replace(/,?\s*\S*$/, (tail) => (street.length > 70 ? '' : tail));
  if (!town || fold(s).includes(fold(town))) return s;
  return s ? `${s}, ${town}` : town;
}

// A page with no street, put where the town's name is: dozens of names on one
// spot. Pintu would take you to the wrong place, so they're left out, as is
// anything with no street that isn't fairly sure.
export function placed(places) {
  const spot = (p) => `${p.lng.toFixed(4)},${p.lat.toFixed(4)}`;
  const vague = new Map();
  for (const p of places) if (!p.street) vague.set(spot(p), (vague.get(spot(p)) || 0) + 1);
  return places.filter((p) => p.street || (p.sure >= 0.7 && vague.get(spot(p)) < 4));
}

// The same place from two sources: one name, within 120 metres. The surer stays.
export function once(places) {
  const by = new Map();
  for (const p of places) {
    const k = wordsOf(p.name).join(' ');
    (by.get(k) || by.set(k, []).get(k)).push(p);
  }
  const out = [];
  for (const same of by.values()) {
    same.sort((a, b) => b.sure - a.sure);
    const kept = [];
    for (const p of same) {
      if (kept.some((q) => Math.abs(q.lat - p.lat) < 0.0011 && Math.abs(q.lng - p.lng) < 0.0011)) continue;
      kept.push(p);
    }
    out.push(...kept);
  }
  return out;
}

const line = (p) => `${p.name}\t${p.detail}\t${Math.round(p.lng * 1e5)}\t${Math.round(p.lat * 1e5)}\t${p.kind || ''}\t${Math.round(p.sure * (p.unsure ? 0.4 : 1) * 9)}`;
const fileText = (places) => `${places.map(line).join('\n')}\n`;

// { path: text } for one region.
export function filesOf(places, most = MOST) {
  const files = new Map();
  const heavy = new Set();
  const under = (keysFor, only = () => true) => {
    const by = new Map();
    for (const p of places) {
      p.words ||= wordsOf(p.name).filter((w) => !EMPTY.has(w));
      for (const k of new Set(p.words.flatMap(keysFor))) if (k && only(k)) (by.get(k) || by.set(k, []).get(k)).push(p);
    }
    return by;
  };
  // `few`: only a taste of those in a square, once it's small. For a three-letter
  // beginning, whose longer words are looked up by five letters soon after.
  const split = (key, list, few) => {
    const base = fileOf(key);
    const cells = [];
    const short = few && ((p) => p.words.some((w) => w.startsWith(key) && [...w].length < 5));
    const go = (level, part) => {
      const by = new Map();
      for (const p of part) { const c = cellAt(level, p.lng, p.lat); (by.get(c) || by.set(c, []).get(c)).push(p); }
      for (const [c, inIt] of by) {
        if (inIt.length > most && level < (few ? 5 : MAX_LEVEL)) { go(level + 1, inIt); continue; }
        if (few && inIt.length > FEW) {
          const best = inIt.sort((a, b) => b.sure - a.sure);
          const kept = best.filter(short).slice(0, most);
          cells.push(c);
          files.set(`${base}/${c}.txt`, fileText([...kept, ...best.filter((p) => !short(p)).slice(0, Math.max(60, FEW - kept.length))]));
        }
        else { cells.push(c); files.set(`${base}/${c}.txt`, fileText(inIt)); }
      }
    };
    go(few ? 3 : 2, list);
    const top = [...list].sort((a, b) => b.sure - a.sure || a.words.length - b.words.length).slice(0, TOP);
    files.set(`${base}/_.txt`, `#${cells.join(' ')}\n${fileText(top)}`);
  };
  for (const [key, list] of under(keysOf)) {
    if (list.length <= most) files.set(`${fileOf(key)}.txt`, fileText(list));
    else { heavy.add(key); split(key, list, true); }
  }
  for (const [key, list] of under((w) => [longKeyOf(w)], (k) => heavy.has(k.slice(0, 3)))) {
    if (list.length <= most) files.set(`${fileOf(key)}.txt`, fileText(list));
    else { heavy.add(key); split(key, list, false); }
  }
  files.set('index.json', JSON.stringify({ heavy: [...heavy].sort() }));
  return files;
}

async function main([from, to]) {
  const regions = new Map();
  for await (const row of createInterface({ input: createReadStream(from), crlfDelay: Infinity })) {
    const [region, name, street, town, lng, lat, cat, sure] = row.split('\t');
    if (!wanted(name)) continue;
    // Airports are on the map already, where they are; people's pages for them are pinned all over town.
    if (/airport|aerodrome/.test(cat)) continue;
    const list = regions.get(region) || regions.set(region, []).get(region);
    list.push({ name: name.replace(/#/g, ' ').trim(), detail: detailOf(street, town), street: /\p{L}{3}/u.test(street) && fold(street) !== fold(town), lng: Number(lng), lat: Number(lat), kind: kindIndex(cat), sure: Number(sure) });
    const last = list[list.length - 1];
    if (!last.street) last.unsure = true;
  }
  const { release } = JSON.parse(await readFile(`${from}.json`, 'utf8'));
  const about = [];
  for (const [id, all] of regions) {
    const places = once(placed(all));
    const files = filesOf(places);
    let bytes = 0, biggest = ['', 0];
    const dirs = new Set();
    for (const [name, text] of files) {
      const file = path.join(to, id, name);
      if (!dirs.has(path.dirname(file))) { dirs.add(path.dirname(file)); await mkdir(path.dirname(file), { recursive: true }); }
      await writeFile(file, text);
      const n = Buffer.byteLength(text);
      bytes += n;
      if (n > biggest[1]) biggest = [name, n];
    }
    about.push({ id, ...REGION_BOXES[id], places: places.length, release });
    console.log(`${id}: ${places.length} places (${all.length} before the same ones were joined), ${files.size} files, ${Math.round(bytes / 1e6)} MB, biggest ${biggest[0]} ${Math.round(biggest[1] / 1024)} KB, common beginnings ${JSON.parse(files.get('index.json')).heavy.length}`);
  }
  await writeFile(path.join(to, 'regions.json'), JSON.stringify(about));
  await writeFile(path.join(to, 'LICENSE.md'), `# Where these came from

Places from the Overture Maps Foundation (https://overturemaps.org), release ${release}: © Overture Maps Foundation.
Licensed under the Community Data License Agreement – Permissive 2.0 (https://cdla.dev/permissive-2-0/), with
places from Foursquare Open Source Places under the Apache License 2.0
(https://www.apache.org/licenses/LICENSE-2.0). Copyright 2024 Foursquare Labs, Inc. All rights reserved.

Changed for Pintu on ${new Date().toISOString().slice(0, 10)}: only some countries and fields, the least certain left out, the
same place listed twice joined, and sorted into files by the first letters of each word.
`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
