// What the opening screen says while Pintu opens: a greeting for the time of
// day, or for the day itself on a festival; that Pintu has just been updated,
// and what's new; and, if it's taking a while, what it's waiting for. The
// screen itself is in index.html, and app.js fills it and opens its door.

// The greeting for the hour: pagi until noon, tengah hari until two, petang
// until seven, then malam.
export function greetingAt(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'greetMorning';
  if (h >= 12 && h < 14) return 'greetMidday';
  if (h >= 14 && h < 19) return 'greetAfternoon';
  return 'greetEvening';
}

// Festivals by the public holidays' English names (data/holidays.json), each
// with its greeting, a small drawing and a colour for the loading bar. Wished
// to everyone on the day, whichever state it's a holiday in; the second and
// third days too.
const FESTIVALS = [
  [/^Hari Raya Puasa/, 'festRaya', 'ketupat', '#E9C46A'],
  [/^Hari Raya Qurban/, 'festHaji', 'ketupat', '#E9C46A'],
  [/^Chinese New Year/, 'festCny', 'lantern', '#E5484D'],
  [/^Deepavali/, 'festDeepavali', 'lamp', '#FFB547'],
  [/^Christmas/, 'festChristmas', 'star', '#F4C542'],
  [/^Wesak/, 'festWesak', 'lotus', '#F2A7C3'],
  [/^Thaipusam/, 'festThaipusam', null, '#FFB547'],
  [/^Gawai Dayak/, 'festGawai', 'padi', '#E8C35A'],
  [/^Kaamatan/, 'festKaamatan', 'padi', '#E8C35A'],
  [/^Awal Muharram/, 'festHijrah', 'crescent', '#F2D27A'],
  [/^Maulidur Rasul/, 'festMaulid', 'crescent', '#F2D27A'],
  [/^Awal Ramadan/, 'festRamadan', 'crescent', '#F2D27A'],
  [/^National Day/, 'festMerdeka', null, 'flag'],
  [/^Malaysia Day/, 'festMalaysia', null, 'flag'],
  [/^New Year's Day/, 'festNewYear', 'sparkle', '#F4D35E'],
];

// The festival on `day` ("2026-12-25"), from the holidays' list: { key, motif, accent }, or null.
export function festivalOn(holidays, day) {
  for (const h of holidays?.public || []) {
    if (h.date !== day) continue;
    const hit = FESTIVALS.find(([re]) => re.test(h.en || ''));
    if (hit) return { key: hit[1], motif: hit[2], accent: hit[3] };
  }
  return null;
}

// The Jalur Gemilang's colours, for the loading bar on Merdeka and Malaysia Day.
export const FLAG_BAR = 'linear-gradient(90deg, #CC0001 0 25%, #FFFFFF 25% 50%, #010066 50% 75%, #FFCC00 75%)';

// The small drawings, Pintu's own: a ketupat for Raya, a clay lamp for
// Deepavali, a lantern for the New Year, and so on.
export const MOTIFS = {
  ketupat: '<defs><clipPath id="splash-ketupat"><path d="M12 5l7 7-7 7-7-7z"/></clipPath></defs><path d="M12 5l7 7-7 7-7-7z" fill="#E9C46A"/><g clip-path="url(#splash-ketupat)" stroke="#6E8B3D" stroke-width="1.2"><path d="M5 8.5l10.5 10.5M8.5 5L19 15.5M5 15.5L15.5 5M8.5 19L19 8.5"/></g><path d="M12 5l7 7-7 7-7-7z" fill="none" stroke="#6E8B3D" stroke-width="1"/><path d="M12 5c-.4-1.5-1.5-2.5-2.8-2.9M12 5c.5-1.4 1.6-2.3 3-2.6" fill="none" stroke="#9BBF4A" stroke-width="1.3" stroke-linecap="round"/>',
  lamp: '<path d="M12 3.5c2.2 2.6 2.6 4.7 1.7 6.2-.6 1-1.4 1.4-1.7 1.4s-1.1-.4-1.7-1.4c-.9-1.5-.5-3.6 1.7-6.2z" fill="#FFB547"/><path d="M12 6.8c1 1.2 1.1 2.3.6 3-.2.3-.4.4-.6.4s-.4-.1-.6-.4c-.5-.7-.4-1.8.6-3z" fill="#FFE29A"/><path d="M3.5 13.5h17c-.6 3.6-4.2 6-8.5 6s-7.9-2.4-8.5-6z" fill="#D9772B"/><path d="M3.5 13.5h17" stroke="#F0A24B" stroke-width="1.4" stroke-linecap="round"/>',
  lantern: '<path d="M12 1.5v2M12 19.4v3.1" stroke="#F2C14E" stroke-width="1.2" stroke-linecap="round"/><rect x="8.5" y="3.5" width="7" height="2" rx=".6" fill="#F2C14E"/><ellipse cx="12" cy="11.5" rx="7" ry="6.2" fill="#D93A3A"/><path d="M12 5.3c-2 1.7-2.8 3.8-2.8 6.2s.8 4.5 2.8 6.2M12 5.3c2 1.7 2.8 3.8 2.8 6.2s-.8 4.5-2.8 6.2" fill="none" stroke="#A82828" stroke-width="1"/><rect x="8.5" y="17.4" width="7" height="2" rx=".6" fill="#F2C14E"/>',
  star: '<path d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="#F4C542"/>',
  lotus: '<path d="M12 5c2.2 2.4 3 5 3 7.5S13.6 17 12 18c-1.6-1-3-3-3-5.5S9.8 7.4 12 5z" fill="#F2A7C3"/><path d="M3.5 11c3 0 5.6 1.4 7 3.6.8 1.3 1.2 2.6 1.5 3.4-2.6.4-5.6-.1-7.2-2.2-1-1.2-1.3-3-1.3-4.8zM20.5 11c-3 0-5.6 1.4-7 3.6-.8 1.3-1.2 2.6-1.5 3.4 2.6.4 5.6-.1 7.2-2.2 1-1.2 1.3-3 1.3-4.8z" fill="#E98AB0"/>',
  padi: '<path d="M11 22c0-6 1-11 5-17" fill="none" stroke="#C9A43B" stroke-width="1.3" stroke-linecap="round"/><g fill="#E8C35A"><ellipse cx="15.6" cy="6.6" rx="1" ry="2" transform="rotate(35 15.6 6.6)"/><ellipse cx="12.6" cy="8.6" rx="1" ry="2" transform="rotate(-40 12.6 8.6)"/><ellipse cx="15" cy="10.6" rx="1" ry="2" transform="rotate(45 15 10.6)"/><ellipse cx="11.6" cy="12.6" rx="1" ry="2" transform="rotate(-45 11.6 12.6)"/><ellipse cx="14" cy="14.6" rx="1" ry="2" transform="rotate(50 14 14.6)"/></g>',
  crescent: '<path d="M14.5 3.3a8.7 8.7 0 1 0 6.2 14.4A7.3 7.3 0 0 1 14.5 3.3z" fill="#F2D27A"/><path d="M18.6 6.2l.6 1.4 1.5.2-1.1 1 .3 1.5-1.3-.8-1.3.8.3-1.5-1.1-1 1.5-.2z" fill="#F2D27A"/>',
  sparkle: '<path d="M10 3c.6 4 2.5 5.9 6.5 6.5-4 .6-5.9 2.5-6.5 6.5-.6-4-2.5-5.9-6.5-6.5 4-.6 5.9-2.5 6.5-6.5z" fill="#F4D35E"/><path d="M18 14c.3 2 1.2 2.9 3.2 3.2-2 .3-2.9 1.2-3.2 3.2-.3-2-1.2-2.9-3.2-3.2 2-.3 2.9-1.2 3.2-3.2z" fill="#F4D35E"/>',
};
export const motifSvg = (name) => (MOTIFS[name] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${MOTIFS[name]}</svg>` : '');

/* ---------- Just updated ---------- */

// What's new, said once when Pintu opens after updating itself to that version.
export const WHATS_NEW = {
  '0.11.1': {
    ms: 'Pintu kini dibuka jauh lebih pantas. Carian memberi hasil sebaik anda menaip, dengan lebih 800,000 lagi kedai, klinik dan pejabat di Malaysia, Singapura dan Brunei, dan jaraknya. Tersalah eja sedikit pun tak apa.',
    en: 'Pintu now opens much faster. Search answers as you type, with over 800,000 more shops, clinics and offices in Malaysia, Singapore and Brunei, and how far each is. A small spelling slip is fine too.',
    zh: 'Pintu 现在打开快得多。边输入边出结果，新增马来西亚、新加坡和文莱超过 80 万家商店、诊所和办公室，并显示距离。打错一个字母也没关系。',
    ta: 'Pintu இப்போது மிக வேகமாகத் திறக்கும். தட்டச்சு செய்யும்போதே தேடல் முடிவுகள் வரும்; மலேசியா, சிங்கப்பூர், புருணையில் மேலும் 800,000-க்கும் மேற்பட்ட கடைகள், மருந்தகங்கள், அலுவலகங்கள், அவற்றின் தூரத்துடன். சிறு எழுத்துப்பிழையும் பரவாயில்லை.',
    tr: 'Pintu artık çok daha hızlı açılıyor. Arama siz yazarken sonuç veriyor; Türkiye\'de yaklaşık bir milyon yer daha eklendi, uzaklıklarıyla birlikte. Küçük yazım hataları da sorun değil.',
    es: 'Pintu ahora se abre mucho más rápido. La búsqueda responde mientras escribes, con muchos más lugares en Malasia, Turquía y los Balcanes, y a qué distancia están. También perdona pequeños errores.',
    ru: 'Pintu теперь открывается гораздо быстрее. Поиск отвечает, пока вы печатаете: намного больше мест в Малайзии, Турции и на Балканах, с расстоянием до каждого. Небольшая опечатка не помеха.',
    ar: 'يفتح Pintu الآن أسرع بكثير. يجيب البحث أثناء الكتابة، مع أماكن أكثر بكثير في ماليزيا وتركيا والبلقان وبُعد كل منها. ولا بأس بخطأ إملائي صغير.',
  },
  '0.10.87': {
    ms: 'Pintu kini juga dalam bahasa Turki, Sepanyol, Rusia dan Arab, termasuk arahan suara dan carian suara. Nama Arab dan Ibrani di peta kini ditulis dengan betul, dan basikal sewa meninggalkan syarikat kereta sewa.',
    en: 'Pintu now also speaks Turkish, Spanish, Russian and Arabic, spoken directions and voice search included. Arabic and Hebrew names on the map are now written properly, and hire bikes leave out car-sharing firms.',
    zh: 'Pintu 现在也有土耳其语、西班牙语、俄语和阿拉伯语，包括语音导航和语音搜索。地图上的阿拉伯文和希伯来文地名现在显示正确，共享单车不再混入租车公司。',
    ta: 'Pintu இப்போது துருக்கியம், ஸ்பானியம், ரஷ்யன், அரபு மொழிகளிலும் உள்ளது, குரல் வழிகாட்டலும் குரல் தேடலும் உட்பட. வரைபடத்தில் அரபு, ஹீப்ரு பெயர்கள் இப்போது சரியாக எழுதப்படும்; வாடகை சைக்கிள்களில் கார் பகிர்வு நிறுவனங்கள் வராது.',
    tr: 'Pintu artık Türkçe, İspanyolca, Rusça ve Arapça da konuşuyor; sesli yol tarifi ve sesli arama dahil. Haritadaki Arapça ve İbranice adlar artık doğru yazılıyor.',
    es: 'Pintu ahora también habla turco, español, ruso y árabe, con indicaciones y búsqueda por voz. Los nombres en árabe y hebreo del mapa ya se escriben bien.',
    ru: 'Pintu теперь говорит и по-турецки, по-испански, по-русски и по-арабски, включая голосовые подсказки и голосовой поиск. Арабские и ивритские названия на карте теперь пишутся правильно.',
    ar: 'أصبح Pintu يتحدث التركية والإسبانية والروسية والعربية أيضًا، بما في ذلك الإرشادات الصوتية والبحث الصوتي. وتُكتب الأسماء العربية والعبرية على الخريطة الآن بشكل صحيح.',
  },
  '0.10.85': {
    ms: 'Untuk memandu di mana-mana negara: nombor kecemasan, undang-undang jalan (kit wajib, alkohol, tayar musim sejuk), tol tanpa plaza dan vignet, zon pelepasan rendah, nama minyak di pam, salji dan ais, kedutaan anda di skrin SOS, nasihat perjalanan, wang dalam mata wang negara anda, dan perkataan dalam 11 bahasa lagi. Juga: had laju lebih rendah di hadapan, haiwan melintas, semakan laju purata, jarak jauh tanpa stesen minyak, amaran cuaca rasmi, kebakaran, gempa bumi, ribut debu, jalan tak berturap, Plus Code, nama dalam huruf Rumi, aras dalam mall, aplikasi teksi setiap negara, harga minyak setiap stesen di Perancis dan Austria, basikal sewa dengan kiraan semasa, petak kosong di tempat letak kereta, carian tanpa isyarat dalam kawasan yang disimpan, arah balik ke laluan tanpa isyarat, dan mod ringan untuk telefon lama atau data perlahan.',
    en: 'For driving in any country: emergency numbers, the road rules (compulsory kit, alcohol, winter tyres), tolls with no booth and vignettes, low-emission zones, your fuel\'s name at the pump, snow and ice, your embassy on the SOS screen, travel advice, money in your own currency, and words in 11 more languages. Also: a lower limit ahead, animals crossing, average speed checks, long ways with no fuel, official weather warnings, fires, earthquakes, dust storms, unpaved roads, Plus Codes, names in Latin letters, mall floors, each country\'s ride apps, every station\'s fuel price in France and Austria, bikes to hire with live counts, free spaces in car parks, search with no signal in saved areas, the way back to the route with no signal, and Lite mode for older phones or slow data.',
    zh: '在任何国家开车都更方便：紧急电话、当地交规（必备装备、酒精、冬季轮胎）、无收费亭的收费路和通行贴、低排放区、你的油在当地的名字、冰雪路况、SOS 页面上的本国使馆、旅行建议、以你本国货币显示的价钱，以及另外 11 种语言的常用语。还有：前方限速降低、动物穿越、区间测速、长距离没有加油站、官方天气警告、火灾、地震、沙尘暴、未铺装道路、Plus Code、拉丁字母地名、商场楼层、各国的叫车应用、法国和奥地利每个油站的油价、带实时数量的共享单车，停车场的空位、在已保存区域里无信号搜索、无信号时回到路线的方向，以及适合旧手机或慢网速的轻量模式。',
    ta: 'எந்த நாட்டிலும் ஓட்ட: அவசர எண்கள், சாலை விதிகள் (கட்டாயப் பொருட்கள், மது, குளிர்காலச் சக்கரங்கள்), சாவடி இல்லாத கட்டணங்களும் விக்னெட்டும், குறைந்த உமிழ்வு மண்டலங்கள், பம்பில் எரிபொருளின் பெயர், பனி, ஐஸ், SOS திரையில் உங்கள் தூதரகம், பயண ஆலோசனை, உங்கள் நாணயத்தில் பணம், மேலும் 11 மொழிகளில் சொற்கள். கூடவே: முன்னால் குறைந்த வேக வரம்பு, விலங்குகள், சராசரி வேகச் சோதனை, எரிபொருள் இல்லாத நீண்ட வழிகள், அதிகாரப்பூர்வ வானிலை எச்சரிக்கைகள், தீ, நிலநடுக்கம், புழுதிப் புயல், செப்பனிடாத சாலைகள், Plus Code, லத்தீன் எழுத்தில் பெயர்கள், வணிக வளாகத் தளம், ஒவ்வொரு நாட்டின் டாக்ஸி செயலிகள், பிரான்ஸ், ஆஸ்திரியாவில் ஒவ்வொரு நிலையத்தின் எரிபொருள் விலை, நேரடி எண்ணிக்கையுடன் வாடகை சைக்கிள்கள், கார் நிறுத்துமிடங்களில் காலி இடங்கள், சேமித்த பகுதிகளில் சிக்னல் இல்லாமல் தேடல், சிக்னல் இல்லாதபோது வழிக்குத் திரும்பும் திசை, பழைய போன் அல்லது மெதுவான டேட்டாவுக்கு லைட் பயன்முறை.',
  },
  '0.10.84': {
    ms: 'Kedai dan restoran dalam pusat beli-belah kini dinamakan dengan pusat itu: "Oriental Kopi @ IOI City Mall", dalam carian dan Berdekatan.',
    en: 'Shops and restaurants inside a mall are now called by it: "Oriental Kopi @ IOI City Mall", in search and Nearby.',
    zh: '商场里的店铺和餐馆现在会带上商场名：“Oriental Kopi @ IOI City Mall”，搜索和附近都一样。',
    ta: 'வணிக வளாகத்துக்குள் உள்ள கடைகளும் உணவகங்களும் இப்போது அதன் பெயருடன் காட்டப்படும்: "Oriental Kopi @ IOI City Mall", தேடலிலும் அருகிலும்.',
  },
  '0.10.83': {
    ms: 'Berdekatan kini mencari sehingga 38 km untuk setiap jenis tempat, dan mengira semuanya: 30 yang terdekat dahulu, "Tunjuk 30 lagi" untuk yang seterusnya.',
    en: 'Nearby now looks out to 38 km for every kind of place, and counts them all: the nearest 30 first, "Show 30 more" for the next.',
    zh: '附近现在每类地方都找到 38 公里，全部计算在内：先显示最近的 30 个，按“再显示 30 个”看下一批。',
    ta: 'அருகில் இப்போது ஒவ்வொரு வகை இடத்துக்கும் 38 கி.மீ. வரை தேடி அனைத்தையும் எண்ணுகிறது: அருகிலுள்ள 30 முதலில், அடுத்தவற்றுக்கு "மேலும் 30 காட்டு".',
  },
  '0.10.82': {
    ms: 'Banyak yang baharu dalam Makan: titik "buka", Supper, pasar malam ikut hari, Makan apa?, bilik Makan mana?, Dah buka?, pasport makan, Lawan mingguan dan Tahun makan.',
    en: 'Lots new in Food: the "open" dot, Supper, pasar malam by night, What to eat?, Where we makan? rooms, Open now?, a food passport, the weekly Lawan and your makan year.',
    zh: '美食有很多新功能：营业圆点、宵夜、按星期看夜市、吃什么？、一起选去哪里吃、开了吗？、美食护照、每周对决和美食年。',
    ta: 'உணவில் பல புதியவை: திறப்புப் புள்ளி, இரவு உணவு, நாள்வாரி இரவுச் சந்தை, என்ன சாப்பிட?, எங்கே சாப்பிடலாம் அறைகள், திறந்திருக்கிறதா?, உணவுக் கடவுச்சீட்டு, வாரப் போட்டி, உணவு ஆண்டு.',
  },
  '0.10.81': {
    ms: 'Makan: titik berwarna tunjuk sejauh mana pasti sesebuah tempat buka, mod Supper untuk lewat malam, pasar malam ikut hari, dan "tiada babi, tiada lard".',
    en: 'Food: a coloured dot shows how sure it is a place is open, Supper for late at night, pasar malam by night, and "no pork, no lard".',
    zh: '美食：彩色圆点显示营业的把握程度，深夜有宵夜模式，夜市可按星期看，还有“无猪肉无猪油”。',
    ta: 'உணவு: ஒரு இடம் திறந்திருப்பது எவ்வளவு உறுதி என வண்ணப் புள்ளி காட்டும்; இரவுக்கு இரவு உணவு முறை, நாள்வாரியாக இரவுச் சந்தை, "பன்றி இல்லை" தேர்வு.',
  },
  '0.10.80': {
    ms: 'Semak kemas kini dalam Tetapan, dan Pintu kini bertukar ke versi baharu sendiri bila ia dibiarkan di skrin utama.',
    en: 'Check for updates in Settings, and Pintu now moves to a new version by itself when it’s left on the main screen.',
    zh: '可在设置中检查更新；Pintu 停在主画面时也会自动换到新版本。',
    ta: 'அமைப்புகளில் புதுப்பிப்பைச் சரிபார்க்கலாம்; முதன்மைத் திரையில் விடப்பட்டால் Pintu தானாகவே புதிய பதிப்புக்கு மாறும்.',
  },
  '0.10.79': {
    ms: 'Skrin pembuka baharu: memberi salam, memberitahu apa yang dimuatkan, dan membuka pintunya ke peta.',
    en: 'A new opening screen: it greets you, says what it’s loading, and opens its door onto the map.',
    zh: '全新开屏：向你问好，告诉你正在加载什么，再打开门进入地图。',
    ta: 'புதிய தொடக்கத் திரை: வணக்கம் சொல்லி, எதை ஏற்றுகிறது என்று கூறி, வரைபடத்துக்குக் கதவைத் திறக்கிறது.',
  },
};

const parts = (v) => String(v || '').split('.').map((n) => Number.parseInt(n, 10) || 0);
export function newer(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

// Whether to say Pintu's just been updated: the version it last opened as is
// older than this one. Before Pintu kept that (up to 0.10.78), anything else it
// had kept on the phone means it had been used, so it's an update too; nothing
// at all, and it's being opened for the first time.
export function justUpdated({ seen, current, usedBefore }) {
  if (seen) return newer(current, seen);
  return !!usedBefore;
}

/* ---------- Taking a while ---------- */

// What it's waiting for, if it's still opening after a moment: no connection
// (it opens with the saved map), a weak one, or the map.
export function waitingFor({ online = true, connection } = {}) {
  if (online === false) return 'splashOffline';
  const type = connection?.effectiveType;
  if (type === 'slow-2g' || type === '2g' || (Number.isFinite(connection?.rtt) && connection.rtt >= 1200)) return 'splashSlow';
  return 'splashMap';
}
