// A few words for over the border: Thai, Lao and Khmer (in their own scripts,
// with how to say them), Vietnamese, and the Indonesian words a Malaysian is
// likely to get wrong. Each can be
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

// The phrases for a country, with the meanings (and hints) in `lang`.
export function phrasesFor(country, lang) {
  const set = PHRASES[country];
  if (!set) return null;
  const l = LANGS.includes(lang) ? lang : 'en';
  return { tag: set.tag, list: set.list.map((p) => ({ text: p.text, say: p.say || '', mean: p.mean[l], hint: p.hint?.[l] || '' })) };
}
