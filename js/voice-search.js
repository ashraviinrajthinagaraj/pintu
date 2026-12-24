// Saying where you want to go instead of typing it. The phone's own speech
// service turns what you say into words (on Android that is Google's). A few
// short phrases go straight where you mean: home, work, your car, or the
// nearest petrol station. Anything else is searched for like typed words.

const SPEECH_LANG = { ms: 'ms-MY', en: 'en-MY', zh: 'zh-CN', ta: 'ta-IN', tr: 'tr-TR', es: 'es-ES', ru: 'ru-RU', ar: 'ar-SA' };
export const speechLang = (lang) => SPEECH_LANG[lang] || SPEECH_LANG.ms;

const Recognition = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
export const canListen = () => !!Recognition();

// Words around the place that don't name it: "take me to", "tolong bawa saya ke".
const LEADING = [
  'saya nak pergi ke', 'saya nak pergi', 'saya nak ke', 'nak pergi ke', 'nak pergi', 'nak ke', 'tolong bawa saya ke', 'bawa saya ke',
  'bawa saya', 'tolong', 'pergi ke', 'pergi', 'jalan ke', 'balik ke', 'balik', 'pandu ke', 'navigasi ke', 'cari', 'ke',
  'i want to go to', 'i want to go', 'take me to', 'take me', 'navigate to', 'directions to', 'drive to', 'go to', 'head to',
  'get me to', 'show me', 'find me', 'find', 'search for', 'search', 'go', 'drive', 'navigate', 'head', 'jom pergi', 'jom',
  'to', 'please', 'hey pintu', 'pintu',
  'என்னை', 'தயவுசெய்து',
  'beni', 'lütfen', 'hadi', 'yol tarifi', 'navigasyon',
  'llévame al', 'llévame a', 'llévame', 'quiero ir al', 'quiero ir a', 'quiero ir', 'vamos al', 'vamos a', 'ir al', 'ir a',
  'cómo llego al', 'cómo llego a', 'como llego a', 'ruta a', 'navegar a', 'busca', 'buscar', 'por favor',
  'отвези меня в', 'отвези меня на', 'отвези меня к', 'отвези меня', 'отвези в', 'отвези на', 'поехали в', 'поехали на',
  'поехали к', 'поехали', 'едем в', 'едем на', 'проложи маршрут до', 'маршрут до', 'как доехать до', 'найди', 'найти', 'пожалуйста', 'до',
  'خذني إلى', 'خذني الى', 'خذني', 'أريد الذهاب إلى', 'اريد الذهاب الى', 'أريد أن أذهب إلى', 'اذهب إلى', 'اذهب الى',
  'وجهني إلى', 'الطريق إلى', 'الطريق الى', 'ابحث عن', 'من فضلك', 'لو سمحت', 'إلى', 'الى',
];
const TRAILING = ['please', 'tolong', 'sekarang', 'now', 'sila', 'boleh', 'ya', 'lah',
  'கூட்டிட்டு போ', 'போகணும்', 'போங்க', 'போ', 'செல்', 'போக வேண்டும்',
  'götür', 'git', 'gidelim', 'gitmek istiyorum', 'gitmem lazım', 'lütfen', 'nasıl giderim', 'yol tarifi',
  'por favor', 'ahora', 'пожалуйста', 'сейчас', 'من فضلك', 'لو سمحت', 'الآن'];

const HOME = ['rumah', 'rumah saya', 'rumah aku', 'home', 'my home', 'my house', 'house', 'வீடு', 'வீட்டுக்கு', 'என் வீடு', 'என் வீட்டுக்கு',
  'ev', 'eve', 'evim', 'evime', 'casa', 'a casa', 'mi casa', 'a mi casa', 'домой', 'дом', 'мой дом', 'ко мне домой',
  'البيت', 'المنزل', 'بيتي', 'منزلي'];
const WORK = ['kerja', 'tempat kerja', 'pejabat', 'ofis', 'opis', 'office', 'the office', 'my office', 'work', 'my work',
  'வேலை', 'வேலைக்கு', 'அலுவலகம்', 'அலுவலகத்துக்கு', 'ஆபீஸ்', 'ஆபீசுக்கு',
  'iş', 'işe', 'işyeri', 'işyerine', 'iş yeri', 'iş yerine', 'ofis', 'ofise', 'trabajo', 'mi trabajo', 'oficina', 'mi oficina',
  'работа', 'работу', 'на работу', 'офис', 'в офис', 'мой офис', 'العمل', 'عملي', 'المكتب', 'مكتبي', 'الدوام'];
const CAR = ['kereta saya', 'kereta aku', 'kereta', 'mana kereta saya', 'mana kereta', 'motor saya', 'my car', 'the car', 'car', 'where is my car', 'where did i park', 'my bike',
  'என் கார்', 'கார்',
  'arabam', 'arabama', 'araba', 'arabam nerede', 'mi coche', 'coche', 'mi carro', 'carro', 'mi auto', 'auto',
  'dónde está mi coche', 'donde está mi coche', 'dónde aparqué', 'моя машина', 'машина', 'к машине', 'к моей машине',
  'где моя машина', 'где я припарковался', 'سيارتي', 'السيارة', 'أين سيارتي', 'اين سيارتي'];

// Asking for the nearest of something, in either language.
const NEAR = [
  ['fuel', /^(stesen minyak|minyak|isi minyak|pam minyak|stesen petrol|petrol|petrol station|petrol pump|gas station|gas|fuel|fuel station|petronas|shell|petron|caltex|bhp|பெட்ரோல் நிலையம்|பெட்ரோல்|பெட்ரோல் பங்க்|benzinlik|benzin istasyonu|akaryakıt istasyonu|benzin|gasolinera|estación de servicio|gasolina|заправка|заправку|азс|бензоколонка|бензоколонку|محطة وقود|محطة الوقود|محطة بنزين|محطة البنزين|بنزين|وقود)$/],
  ['ev', /^(pengecas|stesen cas|cas|cas kereta|tempat cas|charger|charging|charging station|ev charger|ev charging|ev|சார்ஜிங் நிலையம்|சார்ஜர்|şarj istasyonu|şarj|cargador|punto de carga|estación de carga|electrolinera|зарядка|зарядку|зарядная станция|зарядную станцию|электрозаправка|электрозаправку|شاحن|محطة شحن|محطة الشحن)$/],
  ['food', /^(makan|tempat makan|kedai makan|restoran|kedai|food|restaurant|restaurants|something to eat|eat|lunch|dinner|breakfast|சாப்பாடு|உணவகம்|உணவு|restoran|lokanta|yemek|restaurante|restaurantes|comida|algo de comer|comer|ресторан|кафе|поесть|где поесть|еда|столовая|столовую|مطعم|مطاعم|أكل|طعام)$/],
  ['hotel', /^(hotel|penginapan|tempat tidur|hotels|a hotel|somewhere to stay|ஹோட்டல்|தங்குமிடம்|otel|konaklama|pansiyon|hoteles|alojamiento|hostal|гостиница|гостиницу|отель|хостел|где переночевать|فندق|فنادق|سكن)$/],
];
const NEAREST = /(^|\s)(yang\s+)?(terdekat|paling dekat|dekat sini|berdekatan|nearest|nearby|near me|close by|around here|closest|அருகிலுள்ள|அருகில் உள்ள|பக்கத்தில் உள்ள|பக்கத்தில்|en yakın|yakındaki|yakınımdaki|más cercana|más cercano|cerca de mí|cerca de aquí|cercana|cercano|cerca|por aquí|ближайшая|ближайшую|ближайший|ближайшее|рядом со мной|рядом|поблизости|неподалёку|أقرب|القريبة|القريب|قريبة مني|بالقرب مني|قريب|قريبة)(?=\s|$)/;

// Chinese is written without spaces, so it's understood on its own.
const HAN = /[\u3400-\u9fff]/;
const ZH_LEAD = ['请带我去', '带我去', '载我去', '我要去', '我想去', '导航去', '导航到', '开车去', '请去', '回', '去', '到'];
const ZH_TAIL = ['谢谢', '吧', '了', '啊', '呢'];
const ZH_NEAREST = /(最近的|附近的|附近)/g;
const ZH = [
  [{ kind: 'saved', which: 'home' }, /^(家|我家|回家|屋子|家里)$/],
  [{ kind: 'saved', which: 'work' }, /^(公司|上班|办公室|工作|我公司|上班的地方)$/],
  [{ kind: 'car' }, /^(我的车|车子|我的车子|车|我的车在哪里|车在哪里)$/],
  [{ kind: 'nearby', category: 'fuel' }, /^(油站|加油站|加油|打油|油)$/],
  [{ kind: 'nearby', category: 'ev' }, /^(充电站|充电)$/],
  [{ kind: 'nearby', category: 'food' }, /^(吃东西|餐厅|吃饭|食物|美食)$/],
  [{ kind: 'nearby', category: 'hotel' }, /^(酒店|旅馆|住宿)$/],
];

function understandChinese(said) {
  let text = said.replace(/[\s，。！？、,.!?]+/g, '');
  for (let again = true; again;) {
    again = false;
    for (const w of ZH_LEAD) if (text.startsWith(w) && text.length > w.length) { text = text.slice(w.length); again = true; break; }
    for (const w of ZH_TAIL) if (text.endsWith(w) && text.length > w.length) { text = text.slice(0, -w.length); again = true; break; }
  }
  const nearest = ZH_NEAREST.test(text);
  ZH_NEAREST.lastIndex = 0;
  const bare = text.replace(ZH_NEAREST, '');
  for (const [meaning, re] of ZH) if (re.test(bare)) return { ...meaning };
  return text ? { kind: 'search', query: text, nearest } : null;
}
const NEAREST_ALL = new RegExp(NEAREST.source, 'g');

// Words as said, with punctuation gone; matching is done on a lower-case copy so a
// name keeps the capitals the phone gave it ("KLCC", "Mid Valley").
const wordsOf = (text) => String(text || '').normalize('NFKC').replace(/[.,!?;:"“”]+/g, ' ').split(/\s+/).filter(Boolean);
const lower = (words) => words.join(' ').toLowerCase();

function strip(words, phrases, atEnd) {
  let w = words;
  for (let again = true; again && w.length;) {
    again = false;
    for (const p of phrases) {
      const n = p.split(' ').length;
      if (n > w.length) continue;
      const part = atEnd ? w.slice(w.length - n) : w.slice(0, n);
      if (lower(part) !== p) continue;
      w = atEnd ? w.slice(0, w.length - n) : w.slice(n);
      again = true;
      break;
    }
  }
  return w;
}

// What someone said, as something Pintu can do.
export function understand(said) {
  if (HAN.test(String(said || ''))) return understandChinese(String(said));
  const all = wordsOf(said);
  if (!all.length) return null;
  const place = strip(strip(all, LEADING, false), TRAILING, true);
  // Turkish adds "to" to the name itself: "Taksim'e", "Ankara'ya".
  if (place.length) place[place.length - 1] = place[place.length - 1].replace(/^(.{2,})['’](?:y?[ae]|n[ae])$/i, '$1');
  const text = lower(place);
  // "the nearest petrol station" and "stesen minyak terdekat" are the same ask.
  const nearest = NEAREST.test(text);
  const bare = lower(strip(wordsOf(text.replace(NEAREST_ALL, ' ')), ['the', 'a', 'an', 'satu', 'mana', 'bir', 'el', 'la', 'un', 'una'], false));
  if (HOME.includes(bare)) return { kind: 'saved', which: 'home' };
  if (WORK.includes(bare)) return { kind: 'saved', which: 'work' };
  if (CAR.includes(bare)) return { kind: 'car' };
  for (const [category, re] of NEAR) {
    if (re.test(bare)) return { kind: 'nearby', category };
  }
  // "nasi lemak dekat KLCC", "petrol on the way": an ask, not a name.
  const ask = understandAsk(place.join(' '));
  if (ask && (ask.term || ask.open || ask.halal || ask.where !== 'here' || ask.category === 'market' || ask.category === 'ideas')) return ask;
  // A place name keeps its own words, only without "take me to".
  if (!place.length) return null;
  return { kind: 'search', query: place.join(' '), nearest };
}

/* ---------- Search like you talk ---------- */

// "nasi lemak dekat KLCC yang buka sekarang", "petrol on the way", "halal food
// near me", "pasar malam malam ni": what's wanted, where, and how. Typed or
// said. Only asks with a kind of place or food in them; anything else is a
// place's name, searched for as ever.

const KINDS = [
  ['market', /\b(pasar malam|night markets?)\b/],
  ['ideas', /\b(idea hujung minggu|hujung minggu|weekend ideas?|things to do this weekend|weekend|day out)\b/],
  ['sights', /\b(tempat menarik|tempat best|tarikan|things to do|places to visit|attractions?|sightseeing)\b/],
  ['drivethru', /\b(drive[- ]?thru|drive[- ]?through|pandu lalu)\b/],
  ['toilets', /\b(tandas|toilets?|restrooms?|washrooms?)\b/],
  ['playground', /\b(taman permainan|playgrounds?)\b/],
  ['sunset', /\b(matahari terbenam|sunset|sunset spots?)\b/],
  ['hospital', /\b(hospital|klinik|clinic|emergency|kecemasan)\b/],
  ['fuel', /\b(stesen minyak|pam minyak|isi minyak|minyak|petrol station|petrol|gas station|fuel)\b/],
  ['ev', /\b(pengecas|stesen cas|ev charger|charging station|charger|charging)\b/],
  ['hotel', /\b(hotel|hotels|penginapan|homestay|somewhere to stay|place to stay)\b/],
  ['food', /\b(tempat makan|kedai makan|makan|restoran|restaurants?|food|eat|breakfast|lunch|dinner|sarapan|makan tengah hari|makan malam|supper)\b/],
];
// One kind of food, said by name.
const FOODS = ['nasi lemak', 'roti canai', 'nasi kandar', 'mamak', 'char kuey teow', 'char kway teow', 'satay', 'sate', 'laksa', 'dim sum',
  'bak kut teh', 'burger', 'pizza', 'sushi', 'kopi', 'coffee', 'cendol', 'ayam penyet', 'nasi ayam', 'chicken rice', 'durian',
  'tom yam', 'tomyam', 'banana leaf', 'thosai', 'tosai', 'capati', 'chapati', 'mee goreng', 'nasi goreng', 'steamboat', 'seafood',
  'bubble tea', 'teh tarik', 'nasi campur', 'yong tau foo', 'wantan mee', 'pan mee', 'ikan bakar', 'western'];
const OPEN = /\b(yang masih buka|yang buka sekarang|masih buka|buka sekarang|yang buka|still open|open now|open late|buka lewat|24 jam|24 hours|open)\b/;
const HALAL = /\bhalal\b/;
const ALONG = /\b(dalam perjalanan|sepanjang jalan|di laluan|on the way|along the way|on my way|on the route|along the route)\b/;
const HERE = /\b(dekat sini|kat sini|di sini|sini|terdekat|paling dekat|berdekatan|near me|nearby|around here|close by|closest|nearest)\b/;
const NEAR_PLACE = /\b(?:dekat dengan|berhampiran dengan|berhampiran|dekat|kat|near|around|close to|di sekitar|sekitar|in|di)\s+(.+)$/i;
const FILLER = /\b(yang|ada|tak|mana|cari|carikan|find|me|a|an|the|some|any|good|sedap|best|murah|cheap|place|places|kedai|tempat|where|is|are|there|i want|nak|saya|tolong|please|malam ni|malam ini|tonight|this)\b/g;

export function understandAsk(text) {
  const raw = String(text || '').normalize('NFKC').replace(/[.,!?;:"“”]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (raw.length < 3 || HAN.test(raw)) return null;
  let low = raw.toLowerCase();
  const open = OPEN.test(low);
  const halal = HALAL.test(low);
  const along = ALONG.test(low);
  low = low.replace(OPEN, ' ').replace(HALAL, ' ').replace(ALONG, ' ');
  const here = HERE.test(low);
  low = low.replace(HERE, ' ');
  // "… dekat KLCC": the place's own words, with their capitals.
  let where = along ? 'route' : 'here';
  let place = '';
  const near = NEAR_PLACE.exec(low);
  if (near && !along) {
    const words = near[1].trim();
    const at = raw.toLowerCase().lastIndexOf(words);
    place = (at >= 0 ? raw.slice(at, at + words.length) : words).trim();
    if (place) where = 'place';
    low = low.slice(0, near.index);
  }
  const food = FOODS.find((f) => new RegExp(`\\b${f}\\b`).test(low));
  const kind = food ? ['food'] : KINDS.find(([, re]) => re.test(low));
  if (!kind) return null;
  const category = kind[0];
  // Words left over make it a name with a kind word in it ("Nasi Lemak Wanjo",
  // "Restoran Rebung"): searched for as a name.
  const rest = (food ? low.replace(new RegExp(`\\b${food}\\b`), ' ') : low.replace(kind[1], ' ')).replace(FILLER, ' ').trim();
  if (rest) return null;
  return { kind: 'ask', category, term: food || '', where, place, open, halal: halal || undefined, here: here || undefined };
}

// Listens once. `onWords` hears the words as they come, for showing in the box.
export function listen({ lang, onWords, onDone, onFail }) {
  const R = Recognition();
  if (!R) { onFail?.('unsupported'); return null; }
  const rec = new R();
  rec.lang = speechLang(lang);
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let heard = '';
  let finished = false;
  let problem = null;
  rec.onresult = (e) => {
    let text = '';
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0]?.transcript || '';
      if (e.results[i].isFinal) finished = true;
    }
    heard = text.trim();
    onWords?.(heard, finished);
  };
  rec.onerror = (e) => { problem = e.error || 'failed'; };
  rec.onend = () => {
    if (heard && problem !== 'aborted') onDone?.(heard);
    else onFail?.(problem || 'no-speech');
  };
  try { rec.start(); } catch { onFail?.('busy'); return null; }
  return {
    stop: () => { try { rec.stop(); } catch { /* already stopped */ } },
    cancel: () => {
      rec.onend = null;
      rec.onresult = null;
      try { rec.abort(); } catch { /* already stopped */ }
    },
  };
}
