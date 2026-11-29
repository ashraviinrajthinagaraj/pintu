import test from 'node:test';
import assert from 'node:assert/strict';
import { hasThai, readableName, romanThai } from '../js/thai.js';
import { toPlace } from '../js/search.js';
import { parseSightsFound } from '../js/abroad.js';
import { roadNames } from '../js/instructions.js';
import { parseNearby } from '../js/nearby.js';

test('Thai names in English letters, as the road signs write them', () => {
  for (const [th, latin] of [
    // Words known by heart, and the rest read by the rules.
    ['วัดยางทอง', 'Wat Yang Thong'],
    ['น้ำตกโตนหญ้าปล้อง', 'Namtok Ton Ya Plong'],
    ['หาดใหญ่', 'Hat Yai'],
    ['แหลมสมิลา', 'Laem Samila'],
    ['วัดมหาธาตุ', 'Wat Maha That'],
    ['พระราชวังบางปะอิน', 'Phra Ratchawang Bang Pa-in'],
    ['วัดควนเนียง', 'Wat Khuan Niang'],
    ['บ้านพรุ', 'Ban Phru'],
    ['โคกม่วง', 'Khok Muang'],
    ['ดอยสุเทพ', 'Doi Suthep'],
    ['วัดร่องขุ่น', 'Wat Rong Khun'],
    ['เกาะสมุย', 'Ko Samui'],
    ['ตลาดน้ำคลองแห', 'Talat Nam Khlong Hae'],
    ['สถานีรถไฟหัวลำโพง', 'Sathani Rot Fai Hua Lamphong'],
    ['วัดพระธาตุดอยสุเทพราชวรวิหาร', 'Wat Phra That Doi Suthep Ratchaworawihan'],
    ['มัสยิดกลาง จ.สงขลา', 'Masjid Klang Changwat Songkhla'],
    // Names Photon found around Hat Yai.
    ['วัดโคกสมานคุณ', 'Wat Khok Saman Khun'], ['วัดถาวรวราราม', 'Wat Thawon Wararam'], ['วัดปลักกริมใน', 'Wat Plak Krim Nai'],
    ['วัดเกาะเสือ', 'Wat Ko Suea'], ['วัดมงคลเทพาราม', 'Wat Mongkhon Thepha Ram'],
    // The rules alone: no vowel written, a silent letter, a final, a vowel before.
    ['ถนน', 'Thanon'], ['คน', 'Khon'], ['จันทร์', 'Chan'], ['แก้ว', 'Kaeo'], ['เลย', 'Loei'], ['ไทย', 'Thai'],
    ['เขื่อน', 'Khuean'], ['เมืองเก่า', 'Mueang Kao'], ['เพชร', 'Phet'], ['เกษม', 'Kasem'],
    // Numbers and what isn't Thai stay as they are.
    ['หมู่ 3 99', 'Mu 3 99'], ['สะพานพระราม 8', 'Saphan Phra Ram 8'], ['๑๒', '12'], ['Central Festival', 'Central Festival'],
  ]) assert.equal(romanThai(th), latin, th);
});

test('never stuck on anything written in Thai', () => {
  const letters = [...'กขคงจฉชซญดตถทธนบปผพฟภมยรลวศษสหอฮะัาำิีึืุูเแโใไ็่้๊๋์ๆฯ'];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 5000; i++) {
    const s = Array.from({ length: 1 + (i % 14) }, () => letters[Math.floor(rnd() * letters.length)]).join('');
    const out = romanThai(s);
    assert.equal(typeof out, 'string');
    assert.ok(!hasThai(out), `${s} -> ${out}`);
  }
});

test('a name is shown as it is unless it\'s in Thai; then its English name if it has one', () => {
  assert.equal(readableName('Masjid Negara'), 'Masjid Negara');
  assert.equal(readableName('วัดอรุณ', 'Wat Arun'), 'Wat Arun');
  assert.equal(readableName('วัดอรุณ', 'วัดอรุณราชวราราม'), 'Wat Arun');
  assert.equal(readableName(''), '');
  assert.equal(hasThai('วัด'), true);
  assert.equal(hasThai('Wat'), false);
});

test('Thai names readable wherever they come in: search, worth a stop, nearby, directions', () => {
  const found = toPlace({ geometry: { coordinates: [100.47, 7.0] }, properties: { name: 'วัดคลองเรียน', district: 'บ้านพรุ', state: 'จังหวัดสงขลา', city: 'หาดใหญ่', countrycode: 'TH' } });
  assert.equal(found.name, 'Wat Khlong Rian');
  assert.equal(found.detail, 'วัดคลองเรียน, Ban Phru, Hat Yai, Changwat Songkhla', 'the Thai first, to match the signs');
  assert.equal(found.town, 'Hat Yai');
  const kl = toPlace({ geometry: { coordinates: [101.7, 3.15] }, properties: { name: 'Masjid Negara', city: 'Kuala Lumpur', countrycode: 'MY' } });
  assert.deepEqual([kl.name, kl.detail], ['Masjid Negara', 'Kuala Lumpur']);

  const [sight] = parseSightsFound({ features: [{ geometry: { coordinates: [100, 7] }, properties: { osm_type: 'N', osm_id: 1, osm_key: 'amenity', osm_value: 'place_of_worship', name: 'วัดยางทอง' } }] });
  assert.deepEqual([sight.name, sight.local], ['Wat Yang Thong', 'วัดยางทอง']);

  const [near] = parseNearby({ elements: [{ type: 'node', id: 5, lat: 7, lon: 100, tags: { amenity: 'restaurant', name: 'ร้านกาแฟ' } }] });
  assert.equal(near.name, 'Ran Kafae');
  const [named] = parseNearby({ elements: [{ type: 'node', id: 6, lat: 7, lon: 100, tags: { amenity: 'restaurant', name: 'ร้านกาแฟ', 'name:en': 'The Coffee Shop' } }] });
  assert.equal(named.name, 'The Coffee Shop');

  assert.deepEqual(roadNames({ street_names: ['ถนนเพชรเกษม', '4'] }), { name: 'Thanon Phet Kasem', ref: '4' });
  assert.deepEqual(roadNames({ street_names: ['Jalan Ampang'] }), { name: 'Jalan Ampang', ref: '' });
});
