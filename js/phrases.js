// A few words for over the border: Thai (in Thai script, with how to say it)
// and the Indonesian words a Malaysian is likely to get wrong. Each can be
// heard in the phone's voice for that language, or shown to someone.
// Meanings in Pintu's four languages: [ms, en, zh, ta].

const LANGS = ['ms', 'en', 'zh', 'ta'];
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

// The phrases for a country, with the meanings (and hints) in `lang`.
export function phrasesFor(country, lang) {
  const set = PHRASES[country];
  if (!set) return null;
  const l = LANGS.includes(lang) ? lang : 'en';
  return { tag: set.tag, list: set.list.map((p) => ({ text: p.text, say: p.say || '', mean: p.mean[l], hint: p.hint?.[l] || '' })) };
}
