// A few words for over the border: Thai, Lao and Khmer (in their own scripts,
// with how to say them), Vietnamese, and the Indonesian words a Malaysian is
// likely to get wrong. Each can be
// heard in the phone's voice for that language, or shown to someone.
// Meanings are written as [ms, en, zh, ta]; the rest of Pintu's languages take
// theirs from OTHERS below, by the English.

const m = (ms, en, zh, ta) => ({ ms, en, zh, ta });

export const PHRASES = {
  TH: {
    tag: 'th-TH',
    list: [
      { text: 'สวัสดี', say: 'sawatdi', mean: m('Helo', 'Hello', '你好', 'வணக்கம்') },
      { text: 'ขอบคุณ', say: 'khop khun', mean: m('Terima kasih', 'Thank you', '谢谢', 'நன்றி') },
      { text: 'ขอโทษ', say: 'kho thot', mean: m('Maaf', 'Sorry, excuse me', '对不起', 'மன்னிக்கவும்') },
      { text: 'เท่าไหร่', say: 'thao rai', mean: m('Berapa harganya?', 'How much?', '多少钱？', 'எவ்வளவு?') },
      { text: 'เติมเต็มถัง', say: 'toem tem thang', mean: m('Isi minyak penuh', 'Fill the tank, please', '请加满油', 'தொட்டியை நிரப்புங்கள்') },
      { text: 'ปั๊มน้ำมันอยู่ที่ไหน', say: 'pam nam man yu thi nai', mean: m('Stesen minyak di mana?', 'Where is a petrol station?', '加油站在哪里？', 'பெட்ரோல் நிலையம் எங்கே?') },
      { text: 'ห้องน้ำอยู่ที่ไหน', say: 'hong nam yu thi nai', mean: m('Tandas di mana?', 'Where is the toilet?', '厕所在哪里？', 'கழிவறை எங்கே?') },
      { text: 'มีอาหารฮาลาลไหม', say: 'mi ahan halan mai', mean: m('Ada makanan halal?', 'Is there halal food?', '有清真食物吗？', 'ஹலால் உணவு உள்ளதா?') },
      { text: 'ไม่เผ็ด', say: 'mai phet', mean: m('Tak pedas', 'Not spicy', '不要辣', 'காரம் வேண்டாம்') },
      { text: 'พูดภาษาอังกฤษได้ไหม', say: 'phut phasa angkrit dai mai', mean: m('Boleh cakap bahasa Inggeris?', 'Do you speak English?', '你会说英语吗？', 'ஆங்கிலம் பேசுவீர்களா?') },
      { text: 'ไม่เข้าใจ', say: 'mai khao jai', mean: m('Saya tak faham', "I don't understand", '我不明白', 'எனக்குப் புரியவில்லை') },
      { text: 'ช่วยด้วย', say: 'chuai duai', mean: m('Tolong!', 'Help!', '救命！', 'உதவி!') },
      { text: 'โรงพยาบาลอยู่ที่ไหน', say: 'rong phayaban yu thi nai', mean: m('Hospital di mana?', 'Where is the hospital?', '医院在哪里？', 'மருத்துவமனை எங்கே?') },
    ],
  },
  // Lao: close to Thai, in its own script.
  LA: {
    tag: 'lo-LA',
    list: [
      { text: 'ສະບາຍດີ', say: 'sabaidi', mean: m('Helo', 'Hello', '你好', 'வணக்கம்') },
      { text: 'ຂອບໃຈ', say: 'khop jai', mean: m('Terima kasih', 'Thank you', '谢谢', 'நன்றி') },
      { text: 'ຂໍໂທດ', say: 'kho thot', mean: m('Maaf', 'Sorry, excuse me', '对不起', 'மன்னிக்கவும்') },
      { text: 'ລາຄາເທົ່າໃດ', say: 'lakha thao dai', mean: m('Berapa harganya?', 'How much?', '多少钱？', 'எவ்வளவு?') },
      { text: 'ເຕີມນ້ຳມັນເຕັມ', say: 'toem nam man tem', mean: m('Isi minyak penuh', 'Fill the tank, please', '请加满油', 'தொட்டியை நிரப்புங்கள்') },
      { text: 'ປ້ຳນ້ຳມັນຢູ່ໃສ', say: 'pam nam man yu sai', mean: m('Stesen minyak di mana?', 'Where is a petrol station?', '加油站在哪里？', 'பெட்ரோல் நிலையம் எங்கே?') },
      { text: 'ຫ້ອງນ້ຳຢູ່ໃສ', say: 'hong nam yu sai', mean: m('Tandas di mana?', 'Where is the toilet?', '厕所在哪里？', 'கழிவறை எங்கே?') },
      { text: 'ມີອາຫານຮາລານບໍ່', say: 'mi ahan halan bo', mean: m('Ada makanan halal?', 'Is there halal food?', '有清真食物吗？', 'ஹலால் உணவு உள்ளதா?') },
      { text: 'ບໍ່ເຜັດ', say: 'bo phet', mean: m('Tak pedas', 'Not spicy', '不要辣', 'காரம் வேண்டாம்') },
      { text: 'ບໍ່ເຂົ້າໃຈ', say: 'bo khao jai', mean: m('Saya tak faham', "I don't understand", '我不明白', 'எனக்குப் புரியவில்லை') },
      { text: 'ຊ່ວຍແດ່', say: 'suay dae', mean: m('Tolong!', 'Help!', '救命！', 'உதவி!') },
      { text: 'ໂຮງໝໍຢູ່ໃສ', say: 'hong mo yu sai', mean: m('Hospital di mana?', 'Where is the hospital?', '医院在哪里？', 'மருத்துவமனை எங்கே?') },
    ],
  },
  KH: {
    tag: 'km-KH',
    list: [
      { text: 'សួស្តី', say: 'suosdei', mean: m('Helo', 'Hello', '你好', 'வணக்கம்') },
      { text: 'អរគុណ', say: 'orkun', mean: m('Terima kasih', 'Thank you', '谢谢', 'நன்றி') },
      { text: 'សុំទោស', say: 'som toh', mean: m('Maaf', 'Sorry, excuse me', '对不起', 'மன்னிக்கவும்') },
      { text: 'ថ្លៃប៉ុន្មាន?', say: 'thlai ponman', mean: m('Berapa harganya?', 'How much?', '多少钱？', 'எவ்வளவு?') },
      { text: 'ចាក់សាំងឲ្យពេញ', say: 'chak sang aoy penh', mean: m('Isi minyak penuh', 'Fill the tank, please', '请加满油', 'தொட்டியை நிரப்புங்கள்') },
      { text: 'ស្ថានីយ៍ប្រេងនៅឯណា?', say: 'sthani preng nov ae na', mean: m('Stesen minyak di mana?', 'Where is a petrol station?', '加油站在哪里？', 'பெட்ரோல் நிலையம் எங்கே?') },
      { text: 'បង្គន់នៅឯណា?', say: 'bangkon nov ae na', mean: m('Tandas di mana?', 'Where is the toilet?', '厕所在哪里？', 'கழிவறை எங்கே?') },
      { text: 'មានម្ហូបហាឡាល់ទេ?', say: 'mean mhoub halal te', mean: m('Ada makanan halal?', 'Is there halal food?', '有清真食物吗？', 'ஹலால் உணவு உள்ளதா?') },
      { text: 'មិនហឹរ', say: 'min hoe', mean: m('Tak pedas', 'Not spicy', '不要辣', 'காரம் வேண்டாம்') },
      { text: 'ខ្ញុំមិនយល់ទេ', say: 'khnhom min yol te', mean: m('Saya tak faham', "I don't understand", '我不明白', 'எனக்குப் புரியவில்லை') },
      { text: 'ជួយផង!', say: 'chuoy phong', mean: m('Tolong!', 'Help!', '救命！', 'உதவி!') },
      { text: 'មន្ទីរពេទ្យនៅឯណា?', say: 'montee pet nov ae na', mean: m('Hospital di mana?', 'Where is the hospital?', '医院在哪里？', 'மருத்துவமனை எங்கே?') },
    ],
  },
  // Vietnamese is written in our letters; the marks over them are the tones.
  VN: {
    tag: 'vi-VN',
    list: [
      { text: 'Xin chào', mean: m('Helo', 'Hello', '你好', 'வணக்கம்') },
      { text: 'Cảm ơn', mean: m('Terima kasih', 'Thank you', '谢谢', 'நன்றி') },
      { text: 'Xin lỗi', mean: m('Maaf', 'Sorry, excuse me', '对不起', 'மன்னிக்கவும்') },
      { text: 'Bao nhiêu tiền?', mean: m('Berapa harganya?', 'How much?', '多少钱？', 'எவ்வளவு?') },
      { text: 'Đổ đầy bình', mean: m('Isi minyak penuh', 'Fill the tank, please', '请加满油', 'தொட்டியை நிரப்புங்கள்') },
      { text: 'Cây xăng ở đâu?', mean: m('Stesen minyak di mana?', 'Where is a petrol station?', '加油站在哪里？', 'பெட்ரோல் நிலையம் எங்கே?') },
      { text: 'Nhà vệ sinh ở đâu?', mean: m('Tandas di mana?', 'Where is the toilet?', '厕所在哪里？', 'கழிவறை எங்கே?') },
      { text: 'Có đồ ăn halal không?', mean: m('Ada makanan halal?', 'Is there halal food?', '有清真食物吗？', 'ஹலால் உணவு உள்ளதா?') },
      { text: 'Không cay', mean: m('Tak pedas', 'Not spicy', '不要辣', 'காரம் வேண்டாம்') },
      { text: 'Bạn nói tiếng Anh được không?', mean: m('Boleh cakap bahasa Inggeris?', 'Do you speak English?', '你会说英语吗？', 'ஆங்கிலம் பேசுவீர்களா?') },
      { text: 'Tôi không hiểu', mean: m('Saya tak faham', "I don't understand", '我不明白', 'எனக்குப் புரியவில்லை') },
      { text: 'Cứu tôi với!', mean: m('Tolong!', 'Help!', '救命！', 'உதவி!') },
      { text: 'Bệnh viện ở đâu?', mean: m('Hospital di mana?', 'Where is the hospital?', '医院在哪里？', 'மருத்துவமனை எங்கே?') },
    ],
  },
  // Much is the same as Malay; these are the words that aren't.
  ID: {
    tag: 'id-ID',
    list: [
      { text: 'Isi bensin penuh', mean: m('Isi minyak penuh', 'Fill the tank, please', '请加满油', 'தொட்டியை நிரப்புங்கள்'),
        hint: m('Petrol ialah bensin.', "Petrol is 'bensin'.", '汽油叫 bensin。', "பெட்ரோல் என்பது 'bensin'.") },
      { text: 'Pom bensin di mana?', mean: m('Stesen minyak di mana?', 'Where is a petrol station?', '加油站在哪里？', 'பெட்ரோல் நிலையம் எங்கே?') },
      { text: 'Toiletnya di mana?', mean: m('Tandas di mana?', 'Where is the toilet?', '厕所在哪里？', 'கழிவறை எங்கே?'),
        hint: m("'Tandas' jarang difahami.", "'Tandas' is rarely understood.", '当地人很少听懂 tandas。', "'Tandas' பெரும்பாலும் புரியாது.") },
      { text: 'Berapa harganya?', mean: m('Berapa harganya?', 'How much is it?', '多少钱？', 'இதன் விலை எவ்வளவு?') },
      { text: 'Bisa bayar pakai kartu?', mean: m('Boleh bayar dengan kad?', 'Can I pay by card?', '可以刷卡吗？', 'அட்டையில் செலுத்தலாமா?'),
        hint: m("'Bisa' bermaksud boleh.", "'Bisa' means can.", 'bisa 的意思是“可以”。', "'Bisa' என்றால் முடியும்.") },
      { text: 'Mobil saya', mean: m('Kereta saya', 'My car', '我的车', 'என் கார்'),
        hint: m('Di sana kereta bermaksud keretapi.', "There, 'kereta' means a train.", '在那里 kereta 指火车。', "அங்கே 'kereta' என்றால் ரயில்.") },
      { text: 'Saya tidak mengerti', mean: m('Saya tak faham', "I don't understand", '我不明白', 'எனக்குப் புரியவில்லை') },
      { text: 'Tolong panggil polisi', mean: m('Tolong panggil polis', 'Please call the police', '请叫警察', 'காவல்துறையை அழையுங்கள்') },
      { text: 'Rumah sakit di mana?', mean: m('Hospital di mana?', 'Where is the hospital?', '医院在哪里？', 'மருத்துவமனை எங்கே?'),
        hint: m('Hospital ialah rumah sakit.', "A hospital is 'rumah sakit'.", '医院叫 rumah sakit。', "மருத்துவமனை என்பது 'rumah sakit'.") },
    ],
  },
};

// The same thirteen things in the languages of much of the rest of the world,
// Pintu's own (checked against Wikivoyage's phrasebooks, CC BY-SA, where in
// doubt), with how to say them where the script isn't Latin.
const MEANS = [
  m('Helo', 'Hello', '你好', 'வணக்கம்'),
  m('Terima kasih', 'Thank you', '谢谢', 'நன்றி'),
  m('Maaf', 'Sorry, excuse me', '对不起', 'மன்னிக்கவும்'),
  m('Berapa harganya?', 'How much?', '多少钱？', 'எவ்வளவு?'),
  m('Isi minyak penuh', 'Fill the tank, please', '请加满油', 'தொட்டியை நிரப்புங்கள்'),
  m('Stesen minyak di mana?', 'Where is a petrol station?', '加油站在哪里？', 'பெட்ரோல் நிலையம் எங்கே?'),
  m('Tandas di mana?', 'Where is the toilet?', '厕所在哪里？', 'கழிவறை எங்கே?'),
  m('Ada makanan halal?', 'Is there halal food?', '有清真食物吗？', 'ஹலால் உணவு உள்ளதா?'),
  m('Tak pedas', 'Not spicy', '不要辣', 'காரம் வேண்டாம்'),
  m('Boleh cakap bahasa Inggeris?', 'Do you speak English?', '你会说英语吗？', 'ஆங்கிலம் பேசுவீர்களா?'),
  m('Saya tak faham', "I don't understand", '我不明白', 'எனக்குப் புரியவில்லை'),
  m('Tolong!', 'Help!', '救命！', 'உதவி!'),
  m('Hospital di mana?', 'Where is the hospital?', '医院在哪里？', 'மருத்துவமனை எங்கே?'),
];
// Each line: the words, or [the words, how to say them].
const SAID = {
  tr: ['tr-TR', ['Merhaba', 'Teşekkür ederim', 'Pardon', 'Ne kadar?', 'Depoyu doldurun, lütfen', 'Benzin istasyonu nerede?', 'Tuvalet nerede?', 'Helal yemek var mı?', 'Acı olmasın', 'İngilizce biliyor musunuz?', 'Anlamıyorum', 'İmdat!', 'Hastane nerede?']],
  ar: ['ar-SA', [['السلام عليكم', 'as-salamu alaykum'], ['شكراً', 'shukran'], ['عفواً', 'afwan'], ['بكم؟', 'bikam?'], ['املأ الخزان من فضلك', "imla' al-khazzan min fadlak"], ['أين محطة البنزين؟', 'ayna mahattat al-banzin?'], ['أين الحمام؟', 'ayna al-hammam?'], ['هل يوجد طعام حلال؟', 'hal yujad ta’am halal?'], ['بدون حار', 'bidun harr'], ['هل تتكلم الإنجليزية؟', 'hal tatakallam al-injliziyya?'], ['لا أفهم', 'la afham'], ['النجدة!', 'an-najda!'], ['أين المستشفى؟', 'ayna al-mustashfa?']]],
  ru: ['ru-RU', [['Здравствуйте', 'zdravstvuyte'], ['Спасибо', 'spasibo'], ['Извините', 'izvinite'], ['Сколько стоит?', 'skolko stoit?'], ['Полный бак, пожалуйста', 'polny bak, pozhaluysta'], ['Где заправка?', 'gde zapravka?'], ['Где туалет?', 'gde tualet?'], ['Есть халяльная еда?', 'yest khalyalnaya yeda?'], ['Не острое', 'ne ostroye'], ['Вы говорите по-английски?', 'vy govorite po-angliyski?'], ['Я не понимаю', 'ya ne ponimayu'], ['Помогите!', 'pomogite!'], ['Где больница?', 'gde bolnitsa?']]],
  es: ['es-ES', ['Hola', 'Gracias', 'Perdón', '¿Cuánto cuesta?', 'Lleno, por favor', '¿Dónde hay una gasolinera?', '¿Dónde está el baño?', '¿Hay comida halal?', 'Sin picante', '¿Habla inglés?', 'No entiendo', '¡Ayuda!', '¿Dónde está el hospital?']],
  fr: ['fr-FR', ['Bonjour', 'Merci', 'Pardon', "C'est combien ?", "Le plein, s'il vous plaît", 'Où est la station-service ?', 'Où sont les toilettes ?', 'Y a-t-il de la nourriture halal ?', 'Pas épicé', 'Vous parlez anglais ?', 'Je ne comprends pas', 'Au secours !', "Où est l'hôpital ?"]],
  de: ['de-DE', ['Guten Tag', 'Danke', 'Entschuldigung', 'Wie viel kostet das?', 'Volltanken, bitte', 'Wo ist eine Tankstelle?', 'Wo ist die Toilette?', 'Gibt es Halal-Essen?', 'Nicht scharf', 'Sprechen Sie Englisch?', 'Ich verstehe nicht', 'Hilfe!', 'Wo ist das Krankenhaus?']],
  it: ['it-IT', ['Buongiorno', 'Grazie', 'Scusi', 'Quanto costa?', 'Il pieno, per favore', "Dov'è un distributore di benzina?", "Dov'è il bagno?", "C'è cibo halal?", 'Non piccante', 'Parla inglese?', 'Non capisco', 'Aiuto!', "Dov'è l'ospedale?"]],
  pt: ['pt-BR', ['Olá', 'Obrigado', 'Desculpe', 'Quanto custa?', 'Completa, por favor', 'Onde tem um posto de gasolina?', 'Onde fica o banheiro?', 'Tem comida halal?', 'Sem pimenta', 'Você fala inglês?', 'Não entendo', 'Socorro!', 'Onde fica o hospital?']],
  ja: ['ja-JP', [['こんにちは', 'konnichiwa'], ['ありがとうございます', 'arigatō gozaimasu'], ['すみません', 'sumimasen'], ['いくらですか？', 'ikura desu ka?'], ['満タンでお願いします', 'mantan de onegaishimasu'], ['ガソリンスタンドはどこですか？', 'gasorin sutando wa doko desu ka?'], ['トイレはどこですか？', 'toire wa doko desu ka?'], ['ハラール料理はありますか？', 'harāru ryōri wa arimasu ka?'], ['辛くしないでください', 'karaku shinaide kudasai'], ['英語を話せますか？', 'eigo o hanasemasu ka?'], ['わかりません', 'wakarimasen'], ['助けて！', 'tasukete!'], ['病院はどこですか？', 'byōin wa doko desu ka?']]],
  ko: ['ko-KR', [['안녕하세요', 'annyeonghaseyo'], ['감사합니다', 'gamsahamnida'], ['죄송합니다', 'joesonghamnida'], ['얼마예요?', 'eolmayeyo?'], ['가득 채워 주세요', 'gadeuk chaewo juseyo'], ['주유소가 어디예요?', 'juyuso-ga eodiyeyo?'], ['화장실이 어디예요?', 'hwajangsil-i eodiyeyo?'], ['할랄 음식 있어요?', 'hallal eumsik isseoyo?'], ['안 맵게 해 주세요', 'an maepge hae juseyo'], ['영어 하세요?', 'yeongeo haseyo?'], ['이해가 안 돼요', 'ihae-ga an dwaeyo'], ['도와주세요!', 'dowajuseyo!'], ['병원이 어디예요?', 'byeongwon-i eodiyeyo?']]],
  sw: ['sw-KE', ['Habari', 'Asante', 'Samahani', 'Bei gani?', 'Jaza tangi, tafadhali', 'Kituo cha mafuta kiko wapi?', 'Choo kiko wapi?', 'Kuna chakula halali?', 'Bila pilipili', 'Unazungumza Kiingereza?', 'Sielewi', 'Saidia!', 'Hospitali iko wapi?']],
};
const SPOKEN = {
  tr: ['TR', 'CY'], ar: ['SA', 'AE', 'QA', 'KW', 'OM', 'BH', 'JO', 'EG', 'IQ', 'LB', 'SY', 'YE', 'MA', 'DZ', 'TN', 'LY', 'SD', 'PS'],
  ru: ['RU', 'BY', 'KZ', 'KG'], es: ['ES', 'MX', 'AR', 'CO', 'PE', 'VE', 'CL', 'EC', 'BO', 'PY', 'UY', 'CR', 'PA', 'GT', 'HN', 'SV', 'NI', 'CU', 'DO'],
  fr: ['FR', 'MC', 'SN', 'CI', 'ML', 'BF', 'NE', 'TG', 'BJ', 'GN', 'GA', 'CG', 'CD', 'MG', 'HT'], de: ['DE', 'AT', 'LI', 'CH'],
  it: ['IT', 'SM', 'VA'], pt: ['BR'], ja: ['JP'], ko: ['KR'], sw: ['KE', 'TZ'],
};
export const COUNTRY_LANG = Object.fromEntries(Object.entries(SPOKEN).flatMap(([lang, list]) => list.map((cc) => [cc, lang])));
const WORLD = Object.fromEntries(Object.entries(SAID).map(([lang, [tag, lines]]) => [lang, {
  tag,
  list: lines.map((x, i) => (Array.isArray(x) ? { text: x[0], say: x[1], mean: MEANS[i] } : { text: x, mean: MEANS[i] })),
}]));
// The language a country's phrases are in: its own set (Thai, Lao, ...) or
// one of the world's, by its code ('tr', 'ar', ...).
export const phraseLang = (country) => (PHRASES[country] ? country : COUNTRY_LANG[country] || null);

// The same meanings in Turkish, Spanish, Russian and Arabic, by the English.
const OTHER_LANGS = ['tr', 'es', 'ru', 'ar'];
const OTHERS = {
  "Hello": ["Merhaba", "Hola", "Здравствуйте", "مرحبًا"],
  "Thank you": ["Teşekkür ederim", "Gracias", "Спасибо", "شكرًا"],
  "Sorry, excuse me": ["Pardon, affedersiniz", "Perdón, disculpe", "Извините", "عذرًا، لو سمحت"],
  "How much?": ["Ne kadar?", "¿Cuánto cuesta?", "Сколько стоит?", "بكم؟"],
  "Fill the tank, please": ["Depoyu doldurun, lütfen", "Lleno, por favor", "Полный бак, пожалуйста", "املأ الخزان من فضلك"],
  "Where is a petrol station?": ["Benzin istasyonu nerede?", "¿Dónde hay una gasolinera?", "Где заправка?", "أين توجد محطة وقود؟"],
  "Where is the toilet?": ["Tuvalet nerede?", "¿Dónde está el baño?", "Где туалет?", "أين دورة المياه؟"],
  "Is there halal food?": ["Helal yemek var mı?", "¿Hay comida halal?", "Есть халяльная еда?", "هل يوجد طعام حلال؟"],
  "Not spicy": ["Acısız", "Sin picante", "Не острое", "غير حار"],
  "Do you speak English?": ["İngilizce biliyor musunuz?", "¿Habla inglés?", "Вы говорите по-английски?", "هل تتكلم الإنجليزية؟"],
  "I don't understand": ["Anlamıyorum", "No entiendo", "Я не понимаю", "لا أفهم"],
  "Help!": ["İmdat!", "¡Socorro!", "Помогите!", "النجدة!"],
  "Where is the hospital?": ["Hastane nerede?", "¿Dónde está el hospital?", "Где больница?", "أين المستشفى؟"],
  "How much is it?": ["Bu ne kadar?", "¿Cuánto cuesta esto?", "Сколько это стоит?", "كم ثمن هذا؟"],
  "Can I pay by card?": ["Kartla ödeyebilir miyim?", "¿Puedo pagar con tarjeta?", "Можно оплатить картой?", "هل يمكنني الدفع بالبطاقة؟"],
  "My car": ["Arabam", "Mi coche", "Моя машина", "سيارتي"],
  "Please call the police": ["Lütfen polisi arayın", "Llame a la policía, por favor", "Вызовите полицию, пожалуйста", "اتصل بالشرطة من فضلك"],
  "Petrol is 'bensin'.": ["Benzin orada 'bensin'dir.", "La gasolina es 'bensin'.", "Бензин там — 'bensin'.", "البنزين هناك اسمه bensin."],
  "'Tandas' is rarely understood.": ["'Tandas' pek anlaşılmaz.", "'Tandas' casi nadie lo entiende.", "'Tandas' там редко понимают.", "كلمة tandas نادرًا ما تُفهم."],
  "'Bisa' means can.": ["'Bisa' -ebilmek demektir.", "'Bisa' significa poder.", "'Bisa' значит «можно».", "كلمة bisa تعني «يمكن»."],
  "There, 'kereta' means a train.": ["Orada 'kereta' tren demektir.", "Allí 'kereta' significa tren.", "Там 'kereta' — это поезд.", "هناك تعني kereta القطار."],
  "A hospital is 'rumah sakit'.": ["Hastane 'rumah sakit'tir.", "Un hospital es 'rumah sakit'.", "Больница — 'rumah sakit'.", "المستشفى هو rumah sakit."],
};
const meaning = (words, lang) => {
  const i = OTHER_LANGS.indexOf(lang);
  return words?.[lang] ?? (i >= 0 ? OTHERS[words?.en]?.[i] : null) ?? words?.en ?? '';
};

// The phrases for a country, with the meanings (and hints) in `lang`.
export function phrasesFor(country, lang) {
  const set = PHRASES[country] || WORLD[COUNTRY_LANG[country]];
  if (!set) return null;
  return { tag: set.tag, list: set.list.map((p) => ({ text: p.text, say: p.say || '', mean: meaning(p.mean, lang), hint: meaning(p.hint, lang) })) };
}
