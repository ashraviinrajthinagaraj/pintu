// The road sign quiz: ten questions at a time on Malaysia's road signs and road
// rules, as the driving test asks about them, each answered with why and where
// that's written. Written for Pintu, from these sources (not JPJ's own question
// bank):
// - Signs: Wikipedia, "Road signs in Malaysia".
// - Speed limits: the National Speed Limit Order 1989, as Wikipedia's "National
//   Speed Limits (Malaysia)" sets it out.
// - Alcohol: the Road Transport (Amendment) Act 2020, in force from 23 October
//   2020 (paultan.org, 27 July 2020).
// - Child seats: required from 1 January 2020 (paultan.org, 23 October 2019).
// - PLUSLine: plus.com.my, "PLUSRonda".

const SIGNS_SRC = { name: 'Wikipedia: Road signs in Malaysia', url: 'https://en.wikipedia.org/wiki/Road_signs_in_Malaysia' };
const SPEED_SRC = { name: 'Wikipedia: National Speed Limits (Malaysia)', url: 'https://en.wikipedia.org/wiki/National_Speed_Limits_(Malaysia)' };
const ALCOHOL_SRC = { name: 'paultan.org, 27 Jul 2020', url: 'https://paultan.org/2020/07/27/govt-approves-heavier-penalties-against-drink-driving-offenders-15-years-maximum-jail-and-rm100000-fine' };
const CHILD_SRC = { name: 'paultan.org, 23 Oct 2019', url: 'https://paultan.org/2019/10/23/miros-launches-guidelines-for-child-restraint-systems-usage-to-be-mandatory-starting-january-1-2020' };
const PLUS_SRC = { name: 'PLUS: PLUSRonda', url: 'https://www.plus.com.my/SF%20-%20PLUSRonda.html' };

const L = (ms, en, zh, ta) => ({ ms, en, zh, ta });

export const QUESTIONS = [
  {
    id: 'warning', sign: 'warning', answer: 0, source: SIGNS_SRC,
    text: L('Papan tanda kuning dan hitam berbentuk berlian ini ialah papan tanda…', 'A yellow and black diamond like this is a…', '这种黄黑色菱形的标志是…', 'இது போன்ற மஞ்சள்-கருப்பு வைர வடிவப் பலகை…'),
    options: [L('Amaran', 'Warning sign', '警告标志', 'எச்சரிக்கைப் பலகை'), L('Larangan', 'Prohibition sign', '禁令标志', 'தடைப் பலகை'), L('Arahan wajib', 'Mandatory sign', '指示标志', 'கட்டாயப் பலகை'), L('Arah', 'Direction sign', '方向标志', 'திசைப் பலகை')],
    why: L('Papan tanda amaran di Malaysia berbentuk berlian (atau segi empat), kuning dan hitam.', 'Malaysian warning signs are diamond-shaped (or rectangular), yellow and black.', '马来西亚的警告标志是菱形（或长方形），黄黑色。', 'மலேசிய எச்சரிக்கைப் பலகைகள் வைர வடிவம் (அல்லது செவ்வகம்), மஞ்சள்-கருப்பு.'),
  },
  {
    id: 'prohibit', sign: 'prohibit', answer: 1, source: SIGNS_SRC,
    text: L('Papan tanda bulat dengan bulatan merah dan gambar hitam ialah…', 'A round sign with a red ring and a black picture is a…', '圆形、红圈、黑色图案的标志是…', 'சிவப்பு வளையமும் கருப்புப் படமும் கொண்ட வட்டப் பலகை…'),
    options: [L('Amaran', 'Warning sign', '警告标志', 'எச்சரிக்கைப் பலகை'), L('Larangan', 'Prohibition sign', '禁令标志', 'தடைப் பலகை'), L('Arahan wajib', 'Mandatory sign', '指示标志', 'கட்டாயப் பலகை'), L('Pelancongan', 'Tourist sign', '旅游标志', 'சுற்றுலாப் பலகை')],
    why: L('Papan tanda larangan bulat, bersempadan merah, dengan gambar hitam.', 'Prohibition signs are round, with a red outline and a black picture.', '禁令标志是圆形，红色外圈，黑色图案。', 'தடைப் பலகைகள் வட்டமானவை, சிவப்பு விளிம்பு, கருப்புப் படம்.'),
  },
  {
    id: 'mandatory', sign: 'mandatory', answer: 2, source: SIGNS_SRC,
    text: L('Papan tanda bulat biru dengan gambar putih bermaksud…', 'A round blue sign with a white picture means…', '圆形蓝底白色图案的标志表示…', 'வெள்ளைப் படம் கொண்ட நீல வட்டப் பலகையின் பொருள்…'),
    options: [L('Amaran bahaya di hadapan', 'Danger ahead', '前方危险', 'முன்னால் ஆபத்து'), L('Dilarang', 'Not allowed', '禁止', 'அனுமதியில்லை'), L('Arahan yang mesti diikut', 'An instruction you must follow', '必须遵守的指示', 'கட்டாயம் பின்பற்ற வேண்டிய அறிவுறுத்தல்'), L('Tempat menarik', 'A place to visit', '景点', 'பார்க்க வேண்டிய இடம்')],
    why: L('Papan tanda arahan wajib bulat, berlatar biru, dengan gambar putih.', 'Mandatory signs are round, with a blue background and a white picture.', '指示标志是圆形，蓝底，白色图案。', 'கட்டாயப் பலகைகள் வட்டமானவை, நீலப் பின்னணி, வெள்ளைப் படம்.'),
  },
  {
    id: 'expressway', sign: 'expressway', answer: 0, source: SIGNS_SRC,
    text: L('Papan tanda arah berlatar hijau terdapat di…', 'Direction signs with a green background are on…', '绿底的方向标志设在…', 'பச்சைப் பின்னணி கொண்ட திசைப் பலகைகள் இருப்பது…'),
    options: [L('Lebuh raya', 'Expressways', '高速公路', 'விரைவுச்சாலைகள்'), L('Jalan persekutuan', 'Federal roads', '联邦公路', 'கூட்டரசுச் சாலைகள்'), L('Jalan kampung', 'Village roads', '乡村道路', 'கிராமச் சாலைகள்'), L('Kawasan sekolah', 'School zones', '学校区', 'பள்ளிப் பகுதிகள்')],
    why: L('Papan tanda lebuh raya berlatar hijau; jalan persekutuan, negeri dan bandar, biru.', 'Expressway signs have a green background; federal, state and town roads, blue.', '高速公路标志是绿底；联邦、州和市区道路是蓝底。', 'விரைவுச்சாலைப் பலகைகள் பச்சை; கூட்டரசு, மாநில, நகரச் சாலைகள் நீலம்.'),
  },
  {
    id: 'tourist', sign: 'tourist', answer: 3, source: SIGNS_SRC,
    text: L('Papan tanda berwarna merah tua (marun) menunjukkan…', 'A maroon sign points to…', '褐红色的标志指向…', 'அடர் சிவப்பு (மரூன்) பலகை காட்டுவது…'),
    options: [L('Hospital', 'A hospital', '医院', 'மருத்துவமனை'), L('Balai polis', 'A police station', '警察局', 'காவல் நிலையம்'), L('Lebuh raya', 'An expressway', '高速公路', 'விரைவுச்சாலை'), L('Tempat pelancongan', 'A tourist destination', '旅游景点', 'சுற்றுலாத் தலம்')],
    why: L('Papan tanda destinasi pelancongan berwarna marun, dengan ikon putih dan hitam.', 'Tourist destination signs are maroon, with white and black icons.', '旅游景点标志是褐红色，配白色和黑色图标。', 'சுற்றுலாத் தலப் பலகைகள் மரூன் நிறம், வெள்ளை-கருப்பு குறிகளுடன்.'),
  },
  {
    id: 'expresswaySpeed', answer: 2, source: SPEED_SRC,
    text: L('Had laju kebangsaan untuk kereta di lebuh raya, jika tiada papan tanda lain:', 'The national speed limit for cars on an expressway, with no other sign:', '没有其他路牌时，汽车在高速公路上的全国限速是：', 'வேறு பலகை இல்லாதபோது, விரைவுச்சாலையில் காருக்கான தேசிய வேக வரம்பு:'),
    options: [L('90 km/j', '90 km/h', '90 公里/小时', '90 கி.மீ/மணி'), L('100 km/j', '100 km/h', '100 公里/小时', '100 கி.மீ/மணி'), L('110 km/j', '110 km/h', '110 公里/小时', '110 கி.மீ/மணி'), L('120 km/j', '120 km/h', '120 公里/小时', '120 கி.மீ/மணி')],
    why: L('Perintah Had Laju Kebangsaan 1989: 110 km/j di lebuh raya, kecuali di tempat yang ditanda lebih rendah.', 'The National Speed Limit Order 1989: 110 km/h on expressways, unless signs set it lower.', '1989年全国限速令：高速公路 110 公里/小时，除非路牌规定更低。', '1989 தேசிய வேக வரம்பு ஆணை: விரைவுச்சாலைகளில் 110 கி.மீ/மணி, பலகைகள் குறைவாகக் காட்டாவிட்டால்.'),
  },
  {
    id: 'federalSpeed', answer: 1, source: SPEED_SRC,
    text: L('Had laju kebangsaan di jalan persekutuan dan negeri, di luar bandar:', 'The national speed limit on federal and state roads, outside towns:', '联邦和州公路在市区外的全国限速：', 'நகருக்கு வெளியே கூட்டரசு, மாநிலச் சாலைகளில் தேசிய வேக வரம்பு:'),
    options: [L('80 km/j', '80 km/h', '80 公里/小时', '80 கி.மீ/மணி'), L('90 km/j', '90 km/h', '90 公里/小时', '90 கி.மீ/மணி'), L('100 km/j', '100 km/h', '100 公里/小时', '100 கி.மீ/மணி'), L('110 km/j', '110 km/h', '110 公里/小时', '110 கி.மீ/மணி')],
    why: L('90 km/j di jalan persekutuan dan negeri, kecuali papan tanda kata lain.', '90 km/h on federal and state roads, unless signs say otherwise.', '联邦和州公路 90 公里/小时，除非路牌另有规定。', 'கூட்டரசு, மாநிலச் சாலைகளில் 90 கி.மீ/மணி, பலகைகள் வேறு சொல்லாவிட்டால்.'),
  },
  {
    id: 'townSpeed', answer: 0, source: SPEED_SRC,
    text: L('Di kawasan bandar, had laju di jalan persekutuan dan negeri:', 'In towns, the speed limit on federal and state roads is:', '在市区，联邦和州公路的限速是：', 'நகரங்களில், கூட்டரசு, மாநிலச் சாலைகளில் வேக வரம்பு:'),
    options: [L('60 km/j', '60 km/h', '60 公里/小时', '60 கி.மீ/மணி'), L('50 km/j', '50 km/h', '50 公里/小时', '50 கி.மீ/மணி'), L('70 km/j', '70 km/h', '70 公里/小时', '70 கி.மீ/மணி'), L('80 km/j', '80 km/h', '80 公里/小时', '80 கி.மீ/மணி')],
    why: L('Dalam kawasan bandar, 60 km/j.', 'In town areas, 60 km/h.', '市区 60 公里/小时。', 'நகரப் பகுதிகளில் 60 கி.மீ/மணி.'),
  },
  {
    id: 'festiveSpeed', answer: 2, source: SPEED_SRC,
    text: L('Musim perayaan, had laju di jalan persekutuan dan negeri diturunkan ke:', 'At festive seasons, the limit on federal and state roads comes down to:', '佳节期间，联邦和州公路的限速降至：', 'பண்டிகைக் காலங்களில், கூட்டரசு, மாநிலச் சாலைகளில் வரம்பு குறைக்கப்படுவது:'),
    options: [L('60 km/j', '60 km/h', '60 公里/小时', '60 கி.மீ/மணி'), L('70 km/j', '70 km/h', '70 公里/小时', '70 கி.மீ/மணி'), L('80 km/j', '80 km/h', '80 公里/小时', '80 கி.மீ/மணி'), L('Tiada perubahan', 'No change', '不变', 'மாற்றம் இல்லை')],
    why: L('Sejak 2006, 80 km/j pada musim perayaan.', 'Since 2006, 80 km/h at festive seasons.', '自2006年起，佳节期间为 80 公里/小时。', '2006 முதல், பண்டிகைக் காலங்களில் 80 கி.மீ/மணி.'),
  },
  {
    id: 'trailerSpeed', answer: 1, source: SPEED_SRC,
    text: L('Kereta yang menunda treler, di mana-mana jalan, paling laju:', 'A car towing a trailer, on any road, may go at most:', '拖着拖车的汽车，在任何道路上最高时速：', 'டிரெய்லரை இழுக்கும் கார், எந்தச் சாலையிலும் அதிகபட்சம்:'),
    options: [L('60 km/j', '60 km/h', '60 公里/小时', '60 கி.மீ/மணி'), L('80 km/j', '80 km/h', '80 公里/小时', '80 கி.மீ/மணி'), L('90 km/j', '90 km/h', '90 公里/小时', '90 கி.மீ/மணி'), L('110 km/j', '110 km/h', '110 公里/小时', '110 கி.மீ/மணி')],
    why: L('Kereta yang menunda treler ikut had kenderaan berat: 80 km/j.', 'A car towing a trailer keeps to the heavier vehicles’ limit: 80 km/h.', '拖拖车的汽车须遵守重型车辆的限速：80 公里/小时。', 'டிரெய்லரை இழுக்கும் கார் கனரக வாகன வரம்பைப் பின்பற்றும்: 80 கி.மீ/மணி.'),
  },
  {
    id: 'alcohol', answer: 0, source: ALCOHOL_SRC,
    text: L('Had alkohol dalam darah untuk memandu, sejak Oktober 2020:', 'The blood alcohol limit for driving, since October 2020:', '自2020年10月起，驾驶的血液酒精含量上限：', 'அக்டோபர் 2020 முதல், ஓட்டுவதற்கான இரத்த மது வரம்பு:'),
    options: [L('50 mg setiap 100 ml darah', '50 mg per 100 ml of blood', '每100毫升血液50毫克', '100 மி.லி. இரத்தத்தில் 50 மி.கி.'), L('80 mg setiap 100 ml darah', '80 mg per 100 ml of blood', '每100毫升血液80毫克', '100 மி.லி. இரத்தத்தில் 80 மி.கி.'), L('100 mg setiap 100 ml darah', '100 mg per 100 ml of blood', '每100毫升血液100毫克', '100 மி.லி. இரத்தத்தில் 100 மி.கி.'), L('Tiada had', 'There’s no limit', '没有上限', 'வரம்பு இல்லை')],
    why: L('Akta Pengangkutan Jalan (Pindaan) 2020 menurunkannya daripada 80 kepada 50 mg.', 'The Road Transport (Amendment) Act 2020 brought it down from 80 to 50 mg.', '2020年道路交通（修正）法令把上限从80毫克降至50毫克。', 'சாலைப் போக்குவரத்து (திருத்தம்) சட்டம் 2020 இதை 80-இலிருந்து 50 மி.கி.க்குக் குறைத்தது.'),
  },
  {
    id: 'childSeat', answer: 2, source: CHILD_SRC,
    text: L('Kerusi keselamatan kanak-kanak dalam kereta diwajibkan mulai:', 'Child car seats became required from:', '儿童安全座椅从何时起成为强制规定：', 'குழந்தைக் கார் இருக்கைகள் கட்டாயமானது:'),
    options: [L('2009', '2009', '2009年', '2009'), L('2015', '2015', '2015年', '2015'), L('1 Januari 2020', '1 January 2020', '2020年1月1日', '1 ஜனவரி 2020'), L('Belum diwajibkan', 'They aren’t required', '尚未强制', 'இன்னும் கட்டாயமில்லை')],
    why: L('Penggunaannya diwajibkan mulai 1 Januari 2020.', 'Their use was made mandatory from 1 January 2020.', '自2020年1月1日起强制使用。', '1 ஜனவரி 2020 முதல் இதன் பயன்பாடு கட்டாயமாக்கப்பட்டது.'),
  },
  {
    id: 'plusLine', answer: 1, source: PLUS_SRC,
    text: L('Rosak di lebuh raya PLUS: talian percuma PLUSLine ialah…', 'Broken down on a PLUS expressway: the free PLUSLine number is…', '在PLUS高速公路抛锚：免费的PLUSLine热线是…', 'PLUS விரைவுச்சாலையில் வண்டி பழுது: இலவச PLUSLine எண்…'),
    options: [L('999', '999', '999', '999'), L('1800 88 0000', '1800 88 0000', '1800 88 0000', '1800 88 0000'), L('1300 88 0000', '1300 88 0000', '1300 88 0000', '1300 88 0000'), L('1800 22 8899', '1800 22 8899', '1800 22 8899', '1800 22 8899')],
    why: L('PLUSLine 1800 88 0000, percuma. PLUSRonda boleh membaiki kerosakan kecil dan menunda kereta ke plaza tol atau R&R terdekat.', 'PLUSLine is 1800 88 0000, free. PLUSRonda can fix small faults and tow cars to the nearest toll plaza or R&R.', 'PLUSLine 是 1800 88 0000，免费。PLUSRonda 可以修理小故障，并把汽车拖到最近的收费站或休息站。', 'PLUSLine 1800 88 0000, இலவசம். PLUSRonda சிறு பழுதுகளைச் சரிசெய்து, கார்களை அருகிலுள்ள டோல் சாவடி அல்லது R&R-க்கு இழுக்கும்.'),
  },
];

export const QUIZ_LENGTH = 10;

// Ten of them, in a new order, each with its options in a new order too.
export function newQuiz(rand = Math.random, n = QUIZ_LENGTH) {
  const shuffle = (list) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return shuffle(QUESTIONS).slice(0, n).map((q) => {
    const order = shuffle(q.options.map((_, i) => i));
    return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
  });
}

export const said = (field, lang) => field[lang] || field.en;

// The signs asked about, drawn plainly: the shapes and colours are the point.
export const SIGN_SVG = {
  warning: '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4 96 50 50 96 4 50Z" fill="#FFCE00" stroke="#111" stroke-width="5"/><path d="M50 26v32" stroke="#111" stroke-width="9" stroke-linecap="round"/><circle cx="50" cy="72" r="5.5" fill="#111"/></svg>',
  prohibit: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="#fff" stroke="#D32F2F" stroke-width="10"/><path d="M28 58h44v-9l-6-12H34l-6 12Z" fill="#111"/><circle cx="36" cy="60" r="5" fill="#111"/><circle cx="64" cy="60" r="5" fill="#111"/></svg>',
  mandatory: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#1565C0"/><path d="M50 78V34M32 50l18-18 18 18" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  expressway: '<svg viewBox="0 0 160 100" aria-hidden="true"><rect x="3" y="3" width="154" height="94" rx="8" fill="#1B7D3A" stroke="#fff" stroke-width="4"/><path d="M30 76V30M16 44l14-14 14 14" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M62 40h76M62 62h56" stroke="#fff" stroke-width="9" stroke-linecap="round"/></svg>',
  tourist: '<svg viewBox="0 0 160 100" aria-hidden="true"><rect x="3" y="3" width="154" height="94" rx="8" fill="#7A1E2B" stroke="#fff" stroke-width="4"/><rect x="18" y="26" width="44" height="44" rx="6" fill="#fff"/><path d="M26 62l10-18 8 12 6-8 8 14Z" fill="#111"/><path d="M76 40h66M76 62h48" stroke="#fff" stroke-width="9" stroke-linecap="round"/></svg>',
};
