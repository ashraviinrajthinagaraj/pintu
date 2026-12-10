// Travel advice for where you're going, from the UK government's Foreign,
// Commonwealth & Development Office (the GOV.UK content API; Open Government
// Licence v3.0): how strongly it warns against going, when it was last
// changed, and the page to read. It covers every country, in English, and
// allows reuse; Malaysia's foreign ministry publishes no advice Pintu can read.
// The pages' names (slugs) are from the index of them (December 2026).
import { load, save } from './store.js';

export const FCDO_SLUG = {
  AD: 'andorra', AE: 'united-arab-emirates', AF: 'afghanistan', AG: 'antigua-and-barbuda', AI: 'anguilla',
  AL: 'albania', AM: 'armenia', AO: 'angola', AR: 'argentina', AT: 'austria', AU: 'australia', AW: 'aruba',
  AZ: 'azerbaijan', BA: 'bosnia-and-herzegovina', BB: 'barbados', BD: 'bangladesh', BE: 'belgium', BG: 'bulgaria',
  BH: 'bahrain', BI: 'burundi', BM: 'bermuda', BN: 'brunei', BO: 'bolivia', BQ: 'bonaire-sint-eustatius-saba',
  BR: 'brazil', BS: 'the-bahamas', BT: 'bhutan', BW: 'botswana', BY: 'belarus', BZ: 'belize', CA: 'canada',
  CD: 'democratic-republic-of-the-congo', CF: 'central-african-republic', CG: 'congo', CH: 'switzerland',
  CI: 'cote-d-ivoire', CK: 'cook-islands-tokelau-and-niue', CL: 'chile', CM: 'cameroon', CN: 'china',
  CO: 'colombia', CR: 'costa-rica', CU: 'cuba', CV: 'cape-verde', CW: 'curacao', CY: 'cyprus', CZ: 'czechia',
  DE: 'germany', DJ: 'djibouti', DK: 'denmark', DM: 'dominica', DO: 'dominican-republic', DY: 'benin',
  DZ: 'algeria', EC: 'ecuador', EE: 'estonia', EG: 'egypt', EH: 'western-sahara', ER: 'eritrea', ES: 'spain',
  ET: 'ethiopia', FI: 'finland', FJ: 'fiji', FK: 'falkland-islands', FM: 'federated-states-of-micronesia',
  FX: 'france', GA: 'gabon', GD: 'grenada', GE: 'georgia', GF: 'french-guiana', GH: 'ghana', GI: 'gibraltar',
  GM: 'the-gambia', GN: 'guinea', GP: 'guadeloupe', GQ: 'equatorial-guinea', GR: 'greece', GT: 'guatemala',
  GW: 'guinea-bissau', GY: 'guyana', HK: 'hong-kong', HN: 'honduras', HR: 'croatia', HT: 'haiti', HU: 'hungary',
  HV: 'burkina-faso', ID: 'indonesia', IE: 'ireland', IL: 'israel', IN: 'india',
  IO: 'british-indian-ocean-territory', IQ: 'iraq', IR: 'iran', IS: 'iceland', IT: 'italy', JM: 'jamaica',
  JO: 'jordan', JP: 'japan', KE: 'kenya', KG: 'kyrgyzstan', KH: 'cambodia', KI: 'kiribati', KM: 'comoros',
  KN: 'st-kitts-and-nevis', KP: 'north-korea', KR: 'south-korea', KW: 'kuwait', KY: 'cayman-islands',
  KZ: 'kazakhstan', LA: 'laos', LB: 'lebanon', LC: 'st-lucia', LI: 'liechtenstein', LK: 'sri-lanka', LR: 'liberia',
  LS: 'lesotho', LT: 'lithuania', LU: 'luxembourg', LV: 'latvia', LY: 'libya', MA: 'morocco', MC: 'monaco',
  MD: 'moldova', ME: 'montenegro', MF: 'st-martin-and-st-barthelemy', MG: 'madagascar', MH: 'marshall-islands',
  MK: 'north-macedonia', ML: 'mali', MM: 'myanmar', MN: 'mongolia', MO: 'macao', MQ: 'martinique',
  MR: 'mauritania', MS: 'montserrat', MT: 'malta', MU: 'mauritius', MV: 'maldives', MW: 'malawi', MX: 'mexico',
  MY: 'malaysia', MZ: 'mozambique', NA: 'namibia', NC: 'new-caledonia', NE: 'niger', NG: 'nigeria',
  NI: 'nicaragua', NL: 'netherlands', NO: 'norway', NP: 'nepal', NR: 'naoero', NZ: 'new-zealand', OM: 'oman',
  PA: 'panama', PE: 'peru', PF: 'french-polynesia', PG: 'papua-new-guinea', PH: 'philippines', PK: 'pakistan',
  PL: 'poland', PM: 'st-pierre-and-miquelon', PN: 'pitcairn-island', PS: 'palestine', PT: 'portugal', PW: 'palau',
  PY: 'paraguay', QA: 'qatar', RE: 'reunion', RO: 'romania', RU: 'russia', RW: 'rwanda', SA: 'saudi-arabia',
  SB: 'solomon-islands', SC: 'seychelles', SD: 'sudan', SE: 'sweden', SG: 'singapore',
  SH: 'st-helena-ascension-and-tristan-da-cunha', SI: 'slovenia', SK: 'slovakia', SL: 'sierra-leone',
  SM: 'san-marino', SN: 'senegal', SO: 'somalia', SR: 'suriname', SS: 'south-sudan', ST: 'sao-tome-and-principe',
  SV: 'el-salvador', SX: 'sint-maarten', SY: 'syria', SZ: 'eswatini', TC: 'turks-and-caicos-islands', TD: 'chad',
  TG: 'togo', TH: 'thailand', TJ: 'tajikistan', TL: 'timor-leste', TM: 'turkmenistan', TN: 'tunisia', TO: 'tonga',
  TR: 'turkey', TT: 'trinidad-and-tobago', TV: 'tuvalu', TW: 'taiwan', TZ: 'tanzania', UA: 'ukraine', UG: 'uganda',
  US: 'usa', UY: 'uruguay', UZ: 'uzbekistan', VC: 'st-vincent-and-the-grenadines', VE: 'venezuela',
  VG: 'british-virgin-islands', VN: 'vietnam', VU: 'vanuatu', WF: 'wallis-and-futuna', WS: 'samoa', XK: 'kosovo',
  YE: 'yemen', YT: 'mayotte', YU: 'serbia', ZA: 'south-africa', ZM: 'zambia', ZW: 'zimbabwe',
};
const KEEP_MS = 12 * 3600e3;
export const adviceApi = (cc) => (FCDO_SLUG[cc] ? `https://www.gov.uk/api/content/foreign-travel-advice/${FCDO_SLUG[cc]}` : null);
export const advicePage = (cc) => (FCDO_SLUG[cc] ? `https://www.gov.uk/foreign-travel-advice/${FCDO_SLUG[cc]}` : null);

// From the worst warning down; none is 'none'.
const LEVELS = ['avoid_all_travel_to_whole_country', 'avoid_all_travel_to_parts', 'avoid_all_but_essential_travel_to_whole_country', 'avoid_all_but_essential_travel_to_parts'];
export function adviceOf(json) {
  if (!json?.details) return null;
  const said = new Set(json.details.alert_status || []);
  const level = LEVELS.find((l) => said.has(l)) || 'none';
  const updated = String(json.public_updated_at || json.details.updated_at || '').slice(0, 10);
  return { level, updated };
}

export async function loadAdvice(cc, { fetchImpl = (...a) => fetch(...a), now = Date.now() } = {}) {
  const url = adviceApi(cc);
  if (!url) return null;
  const kept = load(`advice.${cc}`, null);
  if (kept && now - kept.at < KEEP_MS) return kept.advice;
  try {
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`${res.status}`);
    const advice = adviceOf(await res.json());
    if (!advice) throw new Error('no advice');
    save(`advice.${cc}`, { at: now, advice });
    return advice;
  } catch (err) {
    if (kept) return kept.advice;
    throw err;
  }
}
