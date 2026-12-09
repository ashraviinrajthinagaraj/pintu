// The road rules that change from one country to the next, for the plan's
// "the law on the way" and the welcome as you cross into a country:
//  - the usual limits (towns, outside them, motorways) in km/h, from
//    Wikipedia's "Speed limits by country" (CC BY-SA 4.0, retrieved December
//    2026), only where its table gives a plain number or range; countries.js
//    has the ones checked by hand, which come first;
//  - the legal alcohol limit (blood alcohol, %), from Wikipedia's "Drunk
//    driving law by country" (CC BY-SA 4.0, December 2026), where it's stated
//    plainly, with Malaysia's 2020 limit and a few others read by hand; '0'
//    is none at all, 'banned' where alcohol is;
//  - what must be in the car: the AA's (Ireland) "Compulsory equipment check"
//    for Europe, Kwik Fit's list of where a hi-vis vest is needed, and Turkey's
//    first-aid kit, fire extinguisher and two triangles. A rental car there
//    should have them; worth a look before driving off;
//  - winter tyres, from the European Consumer Centres (evz.de,
//    europe-consommateurs.eu) and Continental's "Winter tire laws".
// Where none of these say, nothing is shown: no rule is better than a guessed one.

export const ROAD_LIMITS = {
  AD: ['50', '90', null], AE: ['80', '120–140', '140–160'], AL: ['40', '80', null], AR: ['40–60', '80', '100–130'],
  AT: ['50', '100', null], AU: ['40–60', '100–130', '100–110'], AZ: ['40–60', null, '110'], BA: ['50', '80', null],
  BD: ['40', '80', '80'], BE: ['20–50', null, '90–120'], BG: ['50', '90', null], BH: ['50', '90', '100–120'],
  BN: ['50', '80', '100'], BR: ['30–80', null, '110'], BT: ['30', null, null], BW: ['60', '80', '120'],
  BY: ['60', '90', '120'], CA: ['30–50', '60–100', '100–120'], CH: [null, '80', null], CL: ['30–50', '90', null],
  CN: ['30–60', '80', '100–120'], CO: ['30–50', null, null], CR: ['45', '80', '80–100'],
  CY: ['30–50', '100', '100'], CZ: ['50', '90', null], DE: ['50', null, null], DK: ['50', '80', '130'],
  EE: ['50', '90–100', '110–120'], EG: ['60', '90', '100–120'], ES: ['30–50', '80–90', '120'],
  FI: ['50', '80', '80–120'], FX: ['50', '80–90', null], GE: ['60', '80', '110'], GI: ['30–50', null, null],
  GR: ['50', '80', null], HR: ['50', '80', null], HU: [null, '90', null], ID: ['40–60', '80', '80–100'],
  IE: ['30–50', '80', '120'], IL: ['50', '90', '100–120'], IN: ['50', '60', null], IR: ['50', '70–110', '70–120'],
  IS: ['50', '90', '90'], IT: ['50', '90', null], JM: ['50', '80', '80–110'], JO: [null, '80', '120'],
  JP: [null, '60', null], KR: ['30–60', '80', '80–120'], KZ: ['60', '100', null], LB: ['50', null, '100'],
  LI: ['50', null, null], LT: ['50', '90', '110–130'], LU: ['50', '90', '130'], LV: ['50', '80–90', '90–120'],
  MA: ['40–60', '100', '120'], MC: ['50', null, null], MD: ['50', '90', null], MK: ['50', null, '120'],
  MT: ['30–50', null, null], MX: ['20–50', '80–95', '100–110'], MY: ['30–60', '70–90', '90–110'],
  NL: [null, '80', null], NO: ['50', '80', '100–110'], NZ: ['30–50', '60–100', '100–110'],
  PE: ['30–50', '100', '80–100'], PH: ['20–60', '40–80', '100'], PK: ['40', '100', '100–120'],
  PL: ['50', null, null], PT: ['50', '90', '120'], RO: ['50', '90', null], RU: ['60', '90', '110–130'],
  SA: [null, null, '120–140'], SE: ['50', '70–90', '110–120'], SG: ['50', '60', '90'], SI: ['50', '80–100', '130'],
  SK: ['50', '90', null], SM: ['50', '70', null], TH: ['60–80', '100', null], TR: ['50', '90–110', '120–140'],
  TW: ['40–60', '80–90', '100–110'], UA: ['50', '90', '110–130'], VE: [null, '60–120', '120'],
  VN: ['50–60', '60–90', '120'], YE: ['100', '100', null], YU: ['50', '80', null], ZA: ['60', '80–100', '120'],
};

export const ALCOHOL = {
  AD: '0.05', AE: '0', AL: '0.01', AO: '0.06', AT: '0.05', AU: '0.05', AZ: '0', BA: '0.03', BD: '0', BE: '0.05',
  BG: '0.05', BH: '0', BR: '0', BS: '0.08', BY: '0.03', BZ: '0.08', CA: '0.08', CF: '0.08', CH: '0.05', CN: '0.02',
  CV: '0.08', CZ: '0', DE: '0.05', DK: '0.05', DO: '0.05', DY: '0.05', DZ: '0.02', EE: '0.02', EG: '0.05',
  ES: '0.05', FJ: '0.08', FM: '0.05', FR: '0.05', GE: '0.03', GH: '0.08', GI: '0.05', GN: '0.08', GQ: '0.05',
  GR: '0.05', GY: '0.08', HN: '0.07', HR: '0.05', HU: '0', ID: '0', IE: '0.05', IN: '0.03', IQ: '0.04',
  IR: 'banned', IS: '0.02', IT: '0.05', JP: '0.03', KE: '0.08', KH: '0.05', KM: '0', KW: 'banned', KY: '0.07',
  LB: '0.02', LI: '0.08', LK: '0.06', LY: '0', MA: '0.02', MD: '0.03', ME: '0.03', MN: '0.05', MT: '0.05',
  MU: '0.05', MW: '0.08', MY: '0.05', NA: '0.05', NG: '0.05', NI: '0.05', NO: '0.02', OM: '0.08', PA: '0.08',
  PF: '0.05', PL: '0.02', PT: '0.05', PY: '0', QA: '0', RO: '0', RU: '0.035', RW: '0.08', SA: 'banned', SC: '0.08',
  SE: '0.02', SG: '0.03', SK: '0', SR: '0.05', TH: '0.05', TM: '0.03', TN: '0.03', TR: '0.05', TW: '0.03',
  UA: '0.02', UG: '0.08', VE: '0.08', VN: '0', YE: 'banned', YU: '0.02', ZA: '0.05', ZM: '0.08',
};

const KIT_LIST = {
  firstAid: ['AT', 'BG', 'HR', 'CZ', 'GR', 'HU', 'MK', 'PL', 'RO', 'SK', 'TR'],
  extinguisher: ['BG', 'GR', 'PL', 'TR'],
  triangle: ['AD', 'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'FI', 'FR', 'MC', 'DE', 'GR', 'HU', 'IT', 'SM', 'LU', 'MK', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'LI'],
  triangles2: ['TR'],
  vest: ['AT', 'BE', 'HR', 'FR', 'DE', 'IT', 'PT', 'ES'],
  bulbs: ['HR', 'CZ', 'HU', 'MK', 'SK', 'ES'],
};
export const KIT = {};
for (const [item, list] of Object.entries(KIT_LIST)) for (const cc of list) (KIT[cc] ||= []).push(item);
// Two triangles is one item, said once.
for (const cc of KIT_LIST.triangles2) KIT[cc] = KIT[cc].filter((x) => x !== 'triangle');

// Winter tyres: from and to (month-day), and when: `always` in those months,
// `conditions` when there's snow, slush or ice, `signed` where signs say
// (France's mountains), `situational` whenever it's wintry (Germany).
export const WINTER = {
  AT: { from: '11-01', to: '04-15', when: 'conditions' },
  FR: { from: '11-01', to: '03-31', when: 'signed' },
  DE: { when: 'situational' },
  FI: { from: '11-01', to: '03-31', when: 'conditions' },
  SE: { from: '12-01', to: '03-31', when: 'conditions' },
  EE: { from: '12-01', to: '03-01', when: 'always' },
  LV: { from: '12-01', to: '03-01', when: 'always' },
  LT: { from: '11-10', to: '04-01', when: 'always' },
  CZ: { from: '11-01', to: '03-31', when: 'conditions' },
  SI: { from: '11-15', to: '03-15', when: 'conditions' },
  RU: { from: '12-01', to: '02-28', when: 'always' },
};

const up = (cc) => String(cc || '').toUpperCase();
export const roadLimitsFor = (cc) => ROAD_LIMITS[up(cc)] || null;
export const alcoholFor = (cc) => ALCOHOL[up(cc)] ?? null;
export const kitFor = (cc) => KIT[up(cc)] || null;

// Whether a date is in (or within `ahead` days of) a country's winter tyre
// season; for "situational", from November to March.
export function winterNow(cc, ms = Date.now(), ahead = 21) {
  const w = WINTER[up(cc)];
  if (!w) return null;
  const from = w.from || '11-01', to = w.to || '03-31';
  const md = (t) => { const d = new Date(t); return `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`; };
  const inside = (x) => (from <= to ? x >= from && x <= to : x >= from || x <= to);
  return inside(md(ms)) || inside(md(ms + ahead * 86400e3)) ? w : null;
}
