// Thai names in English letters, as Thailand's own road signs write them (the
// Royal Thai General System, RTGS): วัดยางทอง is Wat Yang Thong. For places in
// Thailand with no English name in OpenStreetMap, so they can be read and said.
//
// Thai is written without spaces and some vowels aren't written at all, so the
// words most often in place names are known by heart (WORDS: วัด Wat, น้ำตก
// Namtok, the provinces...), and the rest are read a syllable at a time by the
// rules of the script. A name read by the rules can be a letter or two from how
// it's said, but is readable; the Thai is kept alongside.

import { romanize } from './romanize.js';
const CONSONANT = /[ก-รลว-ฮ]/;
const LEAD = 'เแโใไ';
const TONE = /[่-๋]/;
// Vowel marks written after (above, below) a consonant.
const AFTER = 'ะัาำิีึืุู็';
const KILL = '์';          // ์ : the letter under it isn't said
const THAI = /[฀-๿]/;

const INITIAL = {
  ก: 'k', ข: 'kh', ฃ: 'kh', ค: 'kh', ฅ: 'kh', ฆ: 'kh', ง: 'ng', จ: 'ch', ฉ: 'ch', ช: 'ch', ซ: 's', ฌ: 'ch',
  ญ: 'y', ฎ: 'd', ฏ: 't', ฐ: 'th', ฑ: 'th', ฒ: 'th', ณ: 'n', ด: 'd', ต: 't', ถ: 'th', ท: 'th', ธ: 'th',
  น: 'n', บ: 'b', ป: 'p', ผ: 'ph', ฝ: 'f', พ: 'ph', ฟ: 'f', ภ: 'ph', ม: 'm', ย: 'y', ร: 'r', ล: 'l',
  ว: 'w', ศ: 's', ษ: 's', ส: 's', ห: 'h', ฬ: 'l', อ: '', ฮ: 'h',
};
const FINAL = {
  ก: 'k', ข: 'k', ค: 'k', ฆ: 'k', ง: 'ng', จ: 't', ช: 't', ซ: 't', ฌ: 't', ญ: 'n', ฎ: 't', ฏ: 't',
  ฐ: 't', ฑ: 't', ฒ: 't', ณ: 'n', ด: 't', ต: 't', ถ: 't', ท: 't', ธ: 't', น: 'n', บ: 'p', ป: 'p',
  พ: 'p', ฟ: 'p', ภ: 'p', ม: 'm', ย: 'i', ร: 'n', ล: 'n', ว: 'o', ศ: 't', ษ: 't', ส: 't', ฬ: 'n',
};
// Two consonants said together: กร kr, ปล pl, ขว khw...
const CLUSTER = new Set(['กร', 'กล', 'กว', 'ขร', 'ขล', 'ขว', 'คร', 'คล', 'คว', 'ตร', 'ปร', 'ปล', 'พร', 'พล', 'ผล', 'บร', 'บล', 'ดร', 'ฟร', 'ฟล', 'ทร']);
// Written with a ร that isn't said: ศรี si, สร้าง sang, จริง ching.
const QUIET_R = new Set(['ศร', 'สร', 'จร', 'ซร']);
// ห before these isn't said, only changes the tone: หญ้า ya, หลวง luang.
const SOFT = 'งญนมยรลว';

// Words as they're written in place names, read as one: longest first.
const WORDS = Object.entries({
  วัด: 'Wat', น้ำตก: 'Namtok', ถ้ำ: 'Tham', หาด: 'Hat', ดอย: 'Doi', เขา: 'Khao', พระ: 'Phra', บ้าน: 'Ban',
  เกาะ: 'Ko', แม่: 'Mae', แม่น้ำ: 'Maenam', ตลาด: 'Talat', ตลาดน้ำ: 'Talat Nam', มัสยิด: 'Masjid', ศาลเจ้า: 'San Chao',
  อนุสาวรีย์: 'Anusawari', พิพิธภัณฑ์: 'Phiphitthaphan', อุทยาน: 'Utthayan', แห่งชาติ: 'Haeng Chat', สวน: 'Suan',
  สถานี: 'Sathani', โรงเรียน: 'Rongrian', โรงพยาบาล: 'Rongphayaban', ตำบล: 'Tambon', อำเภอ: 'Amphoe',
  จังหวัด: 'Changwat', ถนน: 'Thanon', ซอย: 'Soi', หมู่บ้าน: 'Mu Ban', หมู่: 'Mu', บึง: 'Bueng', หนอง: 'Nong',
  ห้วย: 'Huai', คลอง: 'Khlong', ลำ: 'Lam', ภู: 'Phu', เชียง: 'Chiang', ใหม่: 'Mai', ศรี: 'Si', ทอง: 'Thong',
  ใหญ่: 'Yai', น้อย: 'Noi', หลวง: 'Luang', เก่า: 'Kao', ใต้: 'Tai', เหนือ: 'Nuea', ตะวันออก: 'Tawan Ok',
  ตะวันตก: 'Tawan Tok', กลาง: 'Klang', มหา: 'Maha', ธาตุ: 'That', เจดีย์: 'Chedi', วิหาร: 'Wihan',
  สมเด็จ: 'Somdet', เจ้า: 'Chao', เจ้าพ่อ: 'Chao Pho', ช้าง: 'Chang', ทะเล: 'Thale', ทะเลสาบ: 'Thale Sap',
  ทุ่ง: 'Thung', ป่า: 'Pa', แก้ว: 'Kaeo', จุดชมวิว: 'Chut Chom Wio', ชมวิว: 'Chom Wio', ผา: 'Pha', หิน: 'Hin',
  ท่า: 'Tha', ท่าเรือ: 'Tha Ruea', สะพาน: 'Saphan', นคร: 'Nakhon', บาง: 'Bang', ปาก: 'Pak', ปากน้ำ: 'Paknam',
  พระธาตุ: 'Phra That', พระราชวัง: 'Phra Ratchawang', พระบรมราชานุสาวรีย์: 'Phra Borom Rachanusawari',
  ศาลา: 'Sala', โบสถ์: 'Bot', วิทยาลัย: 'Witthayalai', มหาวิทยาลัย: 'Mahawitthayalai', ศูนย์: 'Sun',
  ประวัติศาสตร์: 'Prawattisat', วัฒนธรรม: 'Watthanatham', เมือง: 'Mueang', วัง: 'Wang', สนาม: 'Sanam',
  ร้าน: 'Ran', อาหาร: 'Ahan', โรงแรม: 'Rongraem', ห้าง: 'Hang', ประตู: 'Pratu', กำแพง: 'Kamphaeng',
  ค่าย: 'Khai', ด่าน: 'Dan', ชายหาด: 'Chai Hat', อ่าง: 'Ang', เก็บน้ำ: 'Kep Nam', เขื่อน: 'Khuean',
  รถ: 'Rot', รถไฟ: 'Rot Fai', สนามบิน: 'Sanam Bin', หัว: 'Hua', ราม: 'Ram', ราช: 'Rat', อาราม: 'Aram',
  วรวิหาร: 'Worawihan', ราชวรวิหาร: 'Ratchaworawihan', วราราม: 'Wararam', ราชวราราม: 'Ratchawararam',
  ชัย: 'Chai', มงคล: 'Mongkhon', สุวรรณ: 'Suwan', บูรณะ: 'Burana', ประสิทธิ์: 'Prasit', นิเวศ: 'Niwet',
  ศีรษะ: 'Sisa', คีรี: 'Khiri', ธรรม: 'Tham', อรุณ: 'Arun', สุเทพ: 'Suthep', ดอนเมือง: 'Don Mueang',
  โบราณ: 'Boran', ภูมิ: 'Phum', สมรภูมิ: 'Samoraphum', หัวลำโพง: 'Hua Lamphong', กาแฟ: 'Kafae',
  น้ำมัน: 'Nam Man', ปั๊ม: 'Pam', ตลาดนัด: 'Talat Nat', ไนท์: 'Night', บาซาร์: 'Bazaar', เซเว่น: 'Seven',
  อีเลฟเว่น: 'Eleven', ปตท: 'PTT', พนัญเชิง: 'Phanan Choeng', เมรุ: 'Men', ดารา: 'Dara', วัฒนา: 'Watthana',
  ไชย: 'Chai', ไชยวัฒนาราม: 'Chaiwatthanaram', ชล: 'Chon', ธาร: 'Than', นาง: 'Nang', หอม: 'Hom', ชี้: 'Chi',
  ฟ้า: 'Fa', หมอก: 'Mok', รัก: 'Rak', ประเทศ: 'Prathet', โพธิ์: 'Pho', ไทร: 'Sai', เทพ: 'Thep', ทิพย์: 'Thip',
  ถาวร: 'Thawon', ญาติ: 'Yat', การาม: 'Karam', เทพ: 'Thep', เทพา: 'Thepha', ราม: 'Ram',
  ราชา: 'Racha', บุรี: 'Buri', ธานี: 'Thani', สถาน: 'Sathan', ประชา: 'Pracha', อนุรักษ์: 'Anurak',
  // Short forms: จ. for จังหวัด (province), อ. district, ต. subdistrict, ถ. road.
  'จ.': 'Changwat', 'อ.': 'Amphoe', 'ต.': 'Tambon', 'ถ.': 'Thanon',
  // Provinces and towns.
  กรุงเทพ: 'Krung Thep', กรุงเทพมหานคร: 'Krung Thep Maha Nakhon', สงขลา: 'Songkhla', หาดใหญ่: 'Hat Yai',
  ภูเก็ต: 'Phuket', เชียงใหม่: 'Chiang Mai', เชียงราย: 'Chiang Rai', อยุธยา: 'Ayutthaya',
  พระนครศรีอยุธยา: 'Phra Nakhon Si Ayutthaya', สุโขทัย: 'Sukhothai', พิษณุโลก: 'Phitsanulok', ลำปาง: 'Lampang',
  ปัตตานี: 'Pattani', ยะลา: 'Yala', นราธิวาส: 'Narathiwat', สตูล: 'Satun', กระบี่: 'Krabi', ตรัง: 'Trang',
  พัทลุง: 'Phatthalung', นครศรีธรรมราช: 'Nakhon Si Thammarat', สุราษฎร์ธานี: 'Surat Thani', ชุมพร: 'Chumphon',
  ระนอง: 'Ranong', พังงา: 'Phang Nga', ประจวบคีรีขันธ์: 'Prachuap Khiri Khan', หัวหิน: 'Hua Hin',
  เพชรบุรี: 'Phetchaburi', ราชบุรี: 'Ratchaburi', กาญจนบุรี: 'Kanchanaburi', นครปฐม: 'Nakhon Pathom',
  ลพบุรี: 'Lop Buri', สระบุรี: 'Saraburi', นครราชสีมา: 'Nakhon Ratchasima', โคราช: 'Khorat', ขอนแก่น: 'Khon Kaen',
  อุดรธานี: 'Udon Thani', หนองคาย: 'Nong Khai', พัทยา: 'Pattaya', ชลบุรี: 'Chon Buri', ระยอง: 'Rayong',
  ตราด: 'Trat', จันทบุรี: 'Chanthaburi', ตาก: 'Tak', แม่สอด: 'Mae Sot', น่าน: 'Nan', แพร่: 'Phrae',
  พะเยา: 'Phayao', อุตรดิตถ์: 'Uttaradit', กำแพงเพชร: 'Kamphaeng Phet', นครสวรรค์: 'Nakhon Sawan',
  อุทัยธานี: 'Uthai Thani', ชัยนาท: 'Chai Nat', สิงห์บุรี: 'Sing Buri', อ่างทอง: 'Ang Thong',
  สุพรรณบุรี: 'Suphan Buri', ปทุมธานี: 'Pathum Thani', นนทบุรี: 'Nonthaburi', สมุทรปราการ: 'Samut Prakan',
  สมุทรสาคร: 'Samut Sakhon', สมุทรสงคราม: 'Samut Songkhram', เพชรบูรณ์: 'Phetchabun', เลย: 'Loei',
  สกลนคร: 'Sakon Nakhon', นครพนม: 'Nakhon Phanom', มุกดาหาร: 'Mukdahan', อุบลราชธานี: 'Ubon Ratchathani',
  บุรีรัมย์: 'Buri Ram', สุรินทร์: 'Surin', ศรีสะเกษ: 'Si Sa Ket', ร้อยเอ็ด: 'Roi Et', มหาสารคาม: 'Maha Sarakham',
  กาฬสินธุ์: 'Kalasin', ยโสธร: 'Yasothon', อำนาจเจริญ: 'Amnat Charoen', ชัยภูมิ: 'Chaiyaphum', บึงกาฬ: 'Bueng Kan',
  หนองบัวลำภู: 'Nong Bua Lam Phu', ปราจีนบุรี: 'Prachin Buri', สระแก้ว: 'Sa Kaeo', ฉะเชิงเทรา: 'Chachoengsao',
  นครนายก: 'Nakhon Nayok', แม่ฮ่องสอน: 'Mae Hong Son', ปาย: 'Pai', ลำพูน: 'Lamphun', เบตง: 'Betong',
  สะเดา: 'Sadao', ปาดังเบซาร์: 'Padang Besar', ไทย: 'Thai', ประเทศไทย: 'Prathet Thai',
}).sort((a, b) => b[0].length - a[0].length);

const isCons = (c) => !!c && CONSONANT.test(c);
const skipTones = (s, k) => { while (k < s.length && (TONE.test(s[k]) || s[k] === 'ฺ')) k++; return k; };

// Whether a vowel is written straight after position k (past any tone mark):
// a vowel mark, อ, or รร (ธรรม tham).
function vowelAt(s, k) {
  const p = skipTones(s, k);
  const c = s[p];
  return !!c && (AFTER.includes(c) || c === 'อ' || (c === 'ร' && s[p + 1] === 'ร'));
}

// Whether a syllable starts at k: a vowel written before, or a consonant (or
// pair said together) with its vowel after.
function startsSyllable(s, k) {
  const c = s[k];
  if (!c) return false;
  if (LEAD.includes(c)) return true;
  if (!isCons(c)) return false;
  if (vowelAt(s, k + 1)) return true;
  // ว as the vowel: ม่วง muang, สวน suan.
  const p = skipTones(s, k + 1);
  if (s[p] === 'ว' && isCons(s[p + 1]) && s[p + 1] !== 'อ' && FINAL[s[p + 1]] !== undefined && !vowelAt(s, p + 2)) return true;
  const two = c + (s[k + 1] || '');
  if ((CLUSTER.has(two) || QUIET_R.has(two) || (c === 'ห' && SOFT.includes(s[k + 1] || '')) || two === 'อย') && vowelAt(s, k + 2)) return true;
  return false;
}

// The consonant(s) a syllable starts with, from k: [letters, next position].
function initialAt(s, k, lead) {
  const c = s[k];
  const d = s[k + 1] || '';
  const two = c + d;
  const sounded = (p) => lead || vowelAt(s, p);
  if (c === 'ห' && SOFT.includes(d) && d && sounded(k + 2)) return [INITIAL[d], k + 2];
  if (two === 'อย' && sounded(k + 2)) return ['y', k + 2];
  if (QUIET_R.has(two) && sounded(k + 2)) return [INITIAL[c], k + 2];
  if (two === 'ทร' && sounded(k + 2)) return ['s', k + 2];
  if (CLUSTER.has(two) && sounded(k + 2) && !(d === 'ว' && !lead && isCons(s[skipTones(s, k + 2)]))) return [INITIAL[c] + INITIAL[d], k + 2];
  return [INITIAL[c] ?? '', k + 1];
}

// A consonant at k that ends the syllable (not the start of the next one).
const endsHere = (s, k) => isCons(s[k]) && s[k] !== 'อ' && FINAL[s[k]] !== undefined && !startsSyllable(s, k) && s[skipTones(s, k + 1)] !== KILL;

// Letters not said (under ์, and the one before it when that one has no vowel).
function skipSilent(s, k) {
  if (isCons(s[k]) && s[skipTones(s, k + 1)] === KILL) return skipTones(s, k + 1) + 1;
  if (isCons(s[k]) && isCons(s[k + 1]) && s[k + 2] === KILL) return k + 3;
  return k;
}

// The final consonant after the vowel `v`, if there is one: [vowel with final,
// next position, whether there was a final].
function finalAt(s, k, v) {
  k = skipTones(s, k);
  if (!endsHere(s, k)) return [v, skipSilent(s, k), false];
  const c = s[k];
  let out;
  if (c === 'ย') out = /i$/.test(v) ? v : v === 'oe' ? 'oei' : `${v}i`;
  else if (c === 'ว') out = v === 'a' ? 'ao' : v === 'i' ? 'io' : v === 'e' ? 'eo' : v === 'ae' ? 'aeo' : v === 'ia' ? 'iao' : `${v}o`;
  else out = v + FINAL[c];
  let next = skipSilent(s, k + 1);
  // A ร after the final isn't said: เพชร phet, สมุทร samut.
  if (s[next] === 'ร' && !startsSyllable(s, next) && c !== 'ร' && c !== 'ว') next = skipSilent(s, next + 1);
  return [out, next, true];
}
// (finalAt's answer with the initial put in front; `short` for a short vowel,
// which runs on into the next syllable when nothing closes it: สมิลา Samila.)
const withInit = ([text, next, closed], init, short = false) => [init + text, next, short && !closed];

// One syllable from k: [its letters, the next position, whether it runs on into the next].
function syllable(s, k) {
  const c = s[k];
  if (c === 'ฤ') return [isCons(s[k - 1]) ? 'ri' : 'rue', k + 1, true];
  if (c === 'ฦ') return ['lue', k + 1, true];
  if (LEAD.includes(c)) {
    const [init, j0] = initialAt(s, k + 1, true);
    const j = skipTones(s, j0);
    const n = s[j], n2 = s[skipTones(s, j + 1)];
    // เกษม ka-sem, เสด็จ sa-det: the first consonant on its own with "a", the
    // vowel written before it going with the next.
    // Only with เ and แ, and not before า (เทพา is the-pha), nor when the third
    // consonant starts a syllable of its own (โคกสมาน is khok sa-man).
    const p3 = skipTones(s, j + 1);
    if ((c === 'เ' || c === 'แ') && j0 === k + 2 && isCons(n) && n !== 'อ' && n !== 'ย' && n !== 'ว'
      && ((vowelAt(s, j + 1) && s[p3] !== 'า')
        || (isCons(n2) && !'รอวย'.includes(n2) && endsHere(s, p3) && !startsSyllable(s, p3 + 1)))) {
      const [rest, used] = syllable(c + s.slice(j), 0);
      return [`${init}a${rest}`, j + used - 1, false];
    }
    if (c === 'ใ' || c === 'ไ') {
      // ไทย: the ย after ไ isn't said.
      const after = s[j] === 'ย' && !startsSyllable(s, j) ? j + 1 : j;
      return [`${init}ai`, skipSilent(s, after), false];
    }
    if (c === 'เ') {
      if (n === 'ี' && s[skipTones(s, j + 1)] === 'ย') return withInit(finalAt(s, skipTones(s, j + 1) + 1, 'ia'), init);
      if (n === 'ื' && n2 === 'อ') return withInit(finalAt(s, skipTones(s, j + 1) + 1, 'uea'), init);
      if (n === 'ิ') return withInit(finalAt(s, j + 1, 'oe'), init);
      if (n === 'า') return n2 === 'ะ' ? [`${init}o`, skipTones(s, j + 1) + 1, false] : [`${init}ao`, skipTones(s, j + 1), false];
      if (n === 'อ') return withInit(finalAt(s, j + 1, 'oe'), init);
      if (n === 'ะ') return [`${init}e`, j + 1, true];
      if (n === '็') return withInit(finalAt(s, j + 1, 'e'), init);
      if (n === 'ย' && endsHere(s, j)) return [`${init}oei`, j + 1, false];
      return withInit(finalAt(s, j, 'e'), init);
    }
    if (c === 'แ') {
      if (n === 'ะ') return [`${init}ae`, j + 1, true];
      if (n === '็') return withInit(finalAt(s, j + 1, 'ae'), init);
      return withInit(finalAt(s, j, 'ae'), init);
    }
    // โ
    if (n === 'ะ') return [`${init}o`, j + 1, true];
    return withInit(finalAt(s, j, 'o'), init);
  }
  if (!isCons(c)) return [c, k + 1, false];
  const [init, j0] = initialAt(s, k, false);
  const j = skipTones(s, j0);
  const n = s[j];
  const next = skipTones(s, j + 1);
  if (n === 'ั') {
    if (s[next] === 'ว') return withInit(finalAt(s, next + 1, 'ua'), init);
    if (s[next] === 'ย' && !startsSyllable(s, next)) return [`${init}ai`, skipSilent(s, next + 1), false];
    // ั always has a final; one with a vowel of its own is said twice: ประวัติ pra-wat-ti.
    if (isCons(s[next]) && FINAL[s[next]] !== undefined && !endsHere(s, next) && s[skipTones(s, next + 1)] !== KILL) return [`${init}a${FINAL[s[next]]}`, next, false];
    return withInit(finalAt(s, next, 'a'), init);
  }
  if (n === 'า') return withInit(finalAt(s, j + 1, 'a'), init);
  if (n === 'ำ') return [`${init}am`, next, false];
  if (n === 'ิ') return withInit(finalAt(s, j + 1, 'i'), init, true);
  if (n === 'ี') return withInit(finalAt(s, j + 1, 'i'), init);
  if (n === 'ึ') return withInit(finalAt(s, j + 1, 'ue'), init, true);
  if (n === 'ื') return withInit(finalAt(s, s[next] === 'อ' ? next + 1 : j + 1, 'ue'), init);
  if (n === 'ุ') return withInit(finalAt(s, j + 1, 'u'), init, true);
  if (n === 'ู') return withInit(finalAt(s, j + 1, 'u'), init);
  if (n === 'ะ') return [`${init}a`, j + 1, true];
  if (n === '็') return withInit(finalAt(s, j + 1, 'o'), init);
  // รร: ธรรม tham, สรรพ sap; with nothing after, "an".
  if (n === 'ร' && s[j + 1] === 'ร') return endsHere(s, j + 2) ? withInit(finalAt(s, j + 2, 'a'), init) : [`${init}an`, skipSilent(s, j + 2), false];
  // อ as the vowel: ทอง thong, ดอย doi.
  if (n === 'อ' && !startsSyllable(s, j)) return withInit(finalAt(s, j + 1, 'o'), init);
  // ว as the vowel, before a final: สวน suan.
  if (n === 'ว' && endsHere(s, j + 1) && !startsSyllable(s, j)) return withInit(finalAt(s, j + 1, 'ua'), init);
  // No vowel written: "a" before a syllable of its own (สมิลา sa-mi-la),
  // "o" with a final (คน khon, ลพบุรี lop-bu-ri).
  if (isCons(n) && n !== 'อ') {
    if (startsSyllable(s, j)) return [`${init}a`, j, true];
    const after = skipSilent(s, skipTones(s, j + 1));
    if (FINAL[n] !== undefined && (after >= s.length || !THAI.test(s[after]) || startsSyllable(s, after) || s[after] === 'ๆ')) return [`${init}o${FINAL[n]}`, after, false];
    return [`${init}a`, j, true];
  }
  return [`${init}a`, j, true];
}

const cap = (w) => (w ? w[0].toUpperCase() + w.slice(1) : w);
const startsWord = (s, k) => WORDS.some(([th]) => s.startsWith(th, k));

// A dictionary word fits where it's found only if what follows can't belong to
// its last syllable: the end, something not Thai, the start of a syllable or of
// another word; or the word ends in a sound that closes it.
function fitsAfter(s, k, th) {
  if (k >= s.length || !THAI.test(s[k])) return true;
  const c = s[k];
  if (TONE.test(c) || c === KILL || AFTER.includes(c)) return false;
  if (LEAD.includes(c) || startsSyllable(s, k) || startsWord(s, k)) return true;
  const last = [...th].reverse().find((x) => !TONE.test(x));
  // ะ and ำ end a syllable as a consonant does.
  if (last === KILL || last === 'ะ' || last === 'ำ' || last === '.' || (isCons(last) && last !== 'อ')) return true;
  // Ending in a vowel: the consonant after it is this word's last sound if it
  // would otherwise be left on its own (ปาก, not ปา + ก).
  const after = skipSilent(s, skipTones(s, k + 1));
  return !(after >= s.length || !THAI.test(s[after]) || LEAD.includes(s[after]) || startsSyllable(s, after));
}

// A Thai name in English letters; anything not Thai is left as it is.
export function romanThai(text) {
  const s = String(text || '').normalize('NFC');
  if (!THAI.test(s)) return s;
  const parts = [];      // { text, thai }: a word read from Thai, or a character that wasn't
  let run = '';
  let runOn = false;
  let prev = '';
  const flush = () => { if (run) parts.push({ text: cap(run), thai: true }); run = ''; runOn = false; };
  let k = 0;
  while (k < s.length) {
    const c = s[k];
    if (!THAI.test(c)) { flush(); parts.push({ text: c, thai: false }); k++; continue; }
    if (/[๐-๙]/.test(c)) { flush(); parts.push({ text: String(c.charCodeAt(0) - 0x0E50), thai: false }); k++; continue; }
    if (c === 'ๆ') { flush(); if (prev) parts.push({ text: cap(prev), thai: true }); k++; continue; }
    if (c === 'ฯ' || TONE.test(c) || c === KILL || AFTER.includes(c) || c === 'ฺ' || c === 'ๅ') { k++; continue; }
    const word = WORDS.find(([th]) => s.startsWith(th, k) && fitsAfter(s, k + th.length, th));
    if (word) {
      flush();
      parts.push({ text: word[1], thai: true });
      prev = word[1];
      k += word[0].length;
      continue;
    }
    const [syl, next, on] = syllable(s, k);
    k = Math.max(next, k + 1);
    if (!syl) continue;
    // "Pa-in": a hyphen where a vowel would run into a vowel.
    if (run && runOn && /[aeiou]$/.test(run) && /^[aeiou]/.test(syl)) run += '-';
    run = runOn ? run + syl : (flush(), syl);
    runOn = on;
    prev = syl;
    if (!on) flush();
  }
  flush();
  // Spaces between words read from Thai, and between one and a letter or number next to it.
  let out = '';
  let last = null;
  for (const p of parts) {
    if (last && (p.thai || last.thai) && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(p.text)) out += ' ';
    out += p.text;
    last = p;
  }
  return out.replace(/\s+/g, ' ').trim();
}

export const hasThai = (text) => THAI.test(String(text || ''));

// A place's name to show and say: its own if it can be read here; for one in
// Thai, its English name if it has one, else the Thai in English letters.
// And names in other scripts (romanize.js): the English name where the map
// has one, else spelt out in Latin letters where the script allows.
// Someone reading Pintu in Russian, Arabic or Chinese can read those names as
// they are, so they're left in their own letters (set with the language).
const OWN_LETTERS = { ru: /[\u0400-\u04FF]/, ar: /[\u0600-\u06FF]/, zh: /[\u4E00-\u9FFF\u3400-\u4DBF]/ };
let ownLetters = null;
export const setNameLang = (lang) => { ownLetters = OWN_LETTERS[lang] || null; };
const FOREIGN = /[^\u0000-\u024F\u1E00-\u1EFF\s\d\p{P}\p{S}]/u;
export function readableName(name, english) {
  if (hasThai(name)) return english && !hasThai(english) && !FOREIGN.test(english) ? english : romanThai(name);
  if (!name || !FOREIGN.test(name) || ownLetters?.test(name)) return name;
  if (english && !FOREIGN.test(english)) return english;
  return romanize(name) || name;
}
