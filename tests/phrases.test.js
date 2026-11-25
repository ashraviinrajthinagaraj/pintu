import test from 'node:test';
import assert from 'node:assert/strict';
import { PHRASES, phrasesFor } from '../js/phrases.js';

test('Thai and Indonesian phrases, each meaning given in all four languages', () => {
  for (const [country, set] of Object.entries(PHRASES)) {
    assert.ok(set.list.length >= 8, country);
    for (const p of set.list) {
      assert.ok(p.text, country);
      for (const l of ['ms', 'en', 'zh', 'ta']) {
        assert.ok(p.mean[l], `${country} ${p.text} ${l}`);
        if (p.hint) assert.ok(p.hint[l], `${country} ${p.text} hint ${l}`);
      }
      if (country === 'TH') {
        assert.match(p.text, /^[฀-๿]+$/, 'in Thai script');
        assert.match(p.say, /^[a-z ]+$/, 'said in plain letters');
      }
    }
  }
});

test('the phrases for a country in the language wanted; none for Brunei or Singapore', () => {
  const th = phrasesFor('TH', 'en');
  assert.equal(th.tag, 'th-TH');
  assert.deepEqual(th.list[1], { text: 'ขอบคุณ', say: 'khop khun', mean: 'Thank you', hint: '' });
  const id = phrasesFor('ID', 'ms');
  assert.equal(id.tag, 'id-ID');
  assert.deepEqual(id.list.find((p) => p.text === 'Mobil saya'), { text: 'Mobil saya', say: '', mean: 'Kereta saya', hint: 'Di sana kereta bermaksud keretapi.' });
  assert.equal(phrasesFor('BN', 'ms'), null);
  assert.equal(phrasesFor('SG', 'ms'), null);
});
