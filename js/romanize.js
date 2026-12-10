// Names in other scripts in Latin letters, so they can be read and said, for
// places with no English name in OpenStreetMap: Cyrillic (Russia, Ukraine,
// Kazakhstan, Serbia...; BGN/PCGN, as road signs and maps write them), Greek
// (ELOT 743), Korean (the Revised Romanization, from how Hangul spells each
// syllable), Japanese kana (Hepburn), Georgian (the national system) and
// Armenian. Thai is in thai.js. Arabic, Hebrew and Chinese characters don't
// write all their sounds (or any), so they're left as they are: their English
// name is used where the map has one.

const CYR = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  і: 'i', ї: 'yi', є: 'ye', ґ: 'g', ў: 'w',
  ђ: 'dj', ј: 'j', љ: 'lj', њ: 'nj', ћ: 'c', џ: 'dz', ѓ: 'gj', ќ: 'kj', ѕ: 'dz',
  ә: 'a', ғ: 'gh', қ: 'q', ң: 'ng', ө: 'o', ұ: 'u', ү: 'u', һ: 'h',
};
const GREEK_PAIRS = { ου: 'ou', αι: 'ai', ει: 'ei', οι: 'oi', αυ: 'av', ευ: 'ev', γγ: 'ng', γκ: 'gk', μπ: 'mp', ντ: 'nt', τσ: 'ts', τζ: 'tz' };
const GREEK = {
  α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x',
  ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o',
};
const GEO = {
  ა: 'a', ბ: 'b', გ: 'g', დ: 'd', ე: 'e', ვ: 'v', ზ: 'z', თ: 't', ი: 'i', კ: 'k', ლ: 'l', მ: 'm', ნ: 'n', ო: 'o',
  პ: 'p', ჟ: 'zh', რ: 'r', ს: 's', ტ: 't', უ: 'u', ფ: 'p', ქ: 'k', ღ: 'gh', ყ: 'q', შ: 'sh', ჩ: 'ch', ც: 'ts',
  ძ: 'dz', წ: 'ts', ჭ: 'ch', ხ: 'kh', ჯ: 'j', ჰ: 'h',
};
const ARM = {
  ա: 'a', բ: 'b', գ: 'g', դ: 'd', ե: 'e', զ: 'z', է: 'e', ը: 'y', թ: 't', ժ: 'zh', ի: 'i', լ: 'l', խ: 'kh', ծ: 'ts',
  կ: 'k', հ: 'h', ձ: 'dz', ղ: 'gh', ճ: 'ch', մ: 'm', յ: 'y', ն: 'n', շ: 'sh', ո: 'o', չ: 'ch', պ: 'p', ջ: 'j',
  ռ: 'r', ս: 's', վ: 'v', տ: 't', ր: 'r', ց: 'ts', ւ: 'v', փ: 'p', ք: 'k', և: 'ev', օ: 'o', ֆ: 'f',
};
// Hangul: a syllable is a lead, a vowel and maybe a tail.
const LEAD = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const VOWEL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const TAIL = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
// Kana, hiragana and katakana alike (katakana is hiragana's code + 0x60).
const KANA = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', を: 'o', ん: 'n', ゔ: 'vu',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
};
const SMALL_Y = { ゃ: 'a', ゅ: 'u', ょ: 'o' };

export const SCRIPTS = /[Ѐ-ӿͰ-Ͽἀ-῿가-힣぀-ヿႠ-ჿ԰-֏]/;
const cap = (w) => w.replace(/(^|[\s(\-/])([a-z])/g, (_, a, b) => a + b.toUpperCase());

function cyrillic(text) {
  return [...text].map((c) => {
    const low = c.toLowerCase();
    if (!(low in CYR)) return c;
    const out = CYR[low];
    return c !== low ? out.charAt(0).toUpperCase() + out.slice(1) : out;
  }).join('');
}
function greek(text) {
  const plain = text.normalize('NFD').replace(/[̀-ͯ]/g, '');
  let out = '';
  for (let i = 0; i < plain.length; i++) {
    const two = plain.slice(i, i + 2).toLowerCase();
    if (GREEK_PAIRS[two]) { out += GREEK_PAIRS[two]; i++; continue; }
    const low = plain[i].toLowerCase();
    out += GREEK[low] ?? plain[i];
  }
  return out;
}
function hangul(text) {
  let out = '';
  for (const c of text) {
    const code = c.codePointAt(0) - 0xAC00;
    if (code < 0 || code > 11171) { out += c; continue; }
    const lead = LEAD[Math.floor(code / 588)], vowel = VOWEL[Math.floor((code % 588) / 28)], tail = TAIL[code % 28];
    out += lead + vowel + tail;
  }
  return out;
}
function kana(text) {
  const hira = [...text].map((c) => { const k = c.codePointAt(0); return k >= 0x30A1 && k <= 0x30F6 ? String.fromCodePoint(k - 0x60) : c; });
  let out = '';
  for (let i = 0; i < hira.length; i++) {
    const c = hira[i];
    if (c === 'っ') { const next = KANA[hira[i + 1]] || ''; out += next.startsWith('ch') ? 't' : next.charAt(0); continue; }
    if (c === 'ー') { out += out.slice(-1); continue; }
    if (c === '・') { out += ' '; continue; }
    const base = KANA[c];
    if (base == null) { out += c; continue; }
    const small = SMALL_Y[hira[i + 1]];
    if (small && base.endsWith('i') && base.length > 1) {
      const stem = base.slice(0, -1);
      out += /(sh|ch|j)$/.test(stem) ? stem + small : `${stem}y${small}`;
      i++;
      continue;
    }
    out += base;
  }
  return out;
}

// The name in Latin letters, or null where its script isn't one of these.
export function romanize(text) {
  const s = String(text || '');
  // Chinese characters (in Japanese names too) can't be spelt out.
  if (!SCRIPTS.test(s) || /[\u4E00-\u9FFF\u3400-\u4DBF]/.test(s)) return null;
  let out = s;
  if (/[Ѐ-ӿ]/.test(out)) out = cyrillic(out);
  if (/[Ͱ-Ͽἀ-῿]/.test(out)) out = greek(out);
  if (/[가-힣]/.test(out)) out = hangul(out);
  if (/[぀-ヿ]/.test(out)) out = kana(out);
  if (/[Ⴀ-ჿ]/.test(out)) out = [...out].map((c) => GEO[c] ?? c).join('');
  if (/[԰-֏]/.test(out)) out = out.replace(/ու/g, 'u').replace(/ՈՒ|Ու/g, 'U').split('').map((c) => { const low = c.toLowerCase(); return ARM[low] ? (c !== low ? ARM[low].charAt(0).toUpperCase() + ARM[low].slice(1) : ARM[low]) : c; }).join('');
  // Scripts with no capitals come out in small letters: each word capitalised.
  return /[가-힣぀-ヿႠ-ჿͰ-Ͽ]/.test(s) ? cap(out) : out;
}
