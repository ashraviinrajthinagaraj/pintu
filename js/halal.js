// Halal food. Pintu can't certify anything: JAKIM's logo at the shop is what
// counts. What it can do is sort what OpenStreetMap says about each place:
//   'yes'    marked halal there (diet:halal, or "halal" in its name);
//   'likely' a chain whose Malaysian outlets are certified, or Malay, mamak,
//            Arab or other Muslim cooking, not marked either way;
//   'no'     marked not halal, or plainly serving pork or alcohol;
//   'porkfree' says "no pork, no lard" (or "tanpa babi"), without saying halal:
//            often a Chinese restaurant that doesn't serve pork. Not halal;
//            shown only when asked for, after those that are;
//   null     nothing known.
// With the filter on, 'no' is left out, 'yes' and 'likely' come first, and
// places with nothing known wait behind a button.

// Chains whose outlets in Malaysia are halal-certified, by their own word.
const CHAINS = /\b(mcdonald'?s|kfc|marrybrown|pizza hut|domino'?s|subway|texas chicken|a&w|burger king|secret recipe|sushi king|starbucks|tealive|zus coffee|oldtown|old town white coffee|nando'?s|dunkin|baskin|krispy kreme|pelita|nasi kandar line clear|richiamo|chatime|the chicken rice shop|kenny rogers|wendy'?s|carl'?s jr|popeyes|shihlin|absolute thai|mr\.? dakgalbi|stuff'?d|myburgerlab|kopitiam pak li)\b/i;
const MUSLIM_COOKING = new Set(['malay', 'malaysian_malay', 'indian_muslim', 'mamak', 'nasi_kandar', 'arab', 'arabic', 'middle_eastern', 'lebanese', 'turkish', 'persian', 'iranian', 'pakistani', 'afghan', 'indonesian', 'yemeni', 'mandi', 'kebab', 'syrian', 'egyptian', 'moroccan', 'bangladeshi', 'acehnese', 'padang']);
const MUSLIM_NAME = /\b(nasi kandar|mamak|nasi arab|mandi|kebab|shawarma|syawarma|halal)\b/i;
const NOT_HALAL_NAME = /\b(pork|babi|bak ?kut ?teh|bah ?kut ?teh|char ?siu|char ?siew|siu ?yuk|siew ?yoke|chu ?yuk|lechon|bacon|beer|brew(ery|house|pub)|wine bar|pub|tavern)\b|豬|猪|肉骨茶|叉烧|烧肉/i;
const NOT_HALAL_COOKING = /(^|;)\s*(pork|bak_kut_teh|char_siu|roast_pork|barbecue_pork)\s*(;|$)/i;
// "No pork no lard", "pork-free", "tanpa babi", 无猪肉: said before "pork" in the
// name could be taken for serving it.
const PORK_FREE = /\b(no[ -]?pork|pork[ -]?free|non[ -]?pork|tanpa babi|tiada babi|bebas babi)\b|无猪肉|不含猪肉|非猪肉|無豬肉/i;

// Whether a place is one of those chains (whose outlets abroad may not be).
export const isChain = ({ name = '', brand = '' } = {}) => CHAINS.test(`${name} ${brand}`);

export function halalOf({ name = '', brand = '', tags = {} } = {}) {
  const said = String(tags['diet:halal'] || tags.halal || '').toLowerCase();
  if (said === 'yes' || said === 'only') return 'yes';
  if (said === 'no') return 'no';
  const words = `${name} ${brand}`;
  if (tags['diet:pork'] === 'no' || PORK_FREE.test(`${words} ${tags.description || ''}`)) return 'porkfree';
  if (NOT_HALAL_NAME.test(words) || NOT_HALAL_COOKING.test(tags.cuisine || '') || ['bar', 'pub', 'biergarten'].includes(tags.amenity) || tags['drink:beer'] === 'yes' || tags['diet:pork'] === 'yes') return 'no';
  if (/\bhalal\b/i.test(words)) return 'yes';
  if (CHAINS.test(words)) return 'likely';
  const cooking = String(tags.cuisine || '').toLowerCase().split(/[;,]/).map((c) => c.trim());
  if (cooking.some((c) => MUSLIM_COOKING.has(c)) || MUSLIM_NAME.test(words)) return 'likely';
  return null;
}

const ORDER = { yes: 0, likely: 1, porkfree: 2 };

// With the filter on: what to show (halal first, then likely, each in the order
// it came, the nearest first; then, if asked for, "no pork, no lard"), and how
// many are left unknown.
export function halalFirst(places, { porkFree = false } = {}) {
  const shown = places.filter((p) => p.halal === 'yes' || p.halal === 'likely' || (porkFree && p.halal === 'porkfree'))
    .map((p, i) => [p, i])
    .sort(([a, i], [b, j]) => ORDER[a.halal] - ORDER[b.halal] || i - j)
    .map(([p]) => p);
  const unknown = places.filter((p) => p.halal == null);
  return { shown, unknown };
}
