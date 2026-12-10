// What the fuel is called at the pump, country by country: petrol (about
// RON95, what most cars in Malaysia take), premium (RON97 and up, where it's
// sold widely enough to name) and diesel, as they're written on the pumps there. Put the wrong one in and the engine can
// be ruined, and a rental car's damage waiver usually doesn't pay for it.
// In the EU, the EEA and the UK, every pump also carries the EN 16942 label:
// petrol in a circle (E5, E10), diesel in a square (B7, B10, XTL).
// Names are written as on the pumps (fuel companies' own: Pertamina, PTT,
// Aramco, ADNOC, TotalEnergies, Repsol, Eni, Opet, Petrolimex); a country
// Pintu isn't sure of isn't listed, and the line isn't shown there.

export const LABELLED = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB']);

// `note` names a line in i18n (pumpNote_<note>) for a name that's easy to get wrong.
export const PUMPS = {
  SG: { petrol: '95', premium: '98', diesel: 'Diesel' },
  TH: { petrol: 'Gasohol 95', diesel: 'Diesel B7 (ดีเซล)', note: 'gasohol' },
  ID: { petrol: 'Pertamax (92) / Pertamax Green (95)', premium: 'Pertamax Turbo (98)', diesel: 'Solar / Dexlite', note: 'solar' },
  PH: { petrol: 'Premium (95)', premium: 'Super Premium (97+)', diesel: 'Diesel', note: 'unleaded91' },
  VN: { petrol: 'RON 95', premium: 'RON 95-V', diesel: 'Dầu DO', note: 'do' },
  JP: { petrol: 'レギュラー (Regular)', premium: 'ハイオク (High octane)', diesel: '軽油 (Keiyu)', note: 'keiyu' },
  KR: { petrol: '휘발유 (Gasoline)', premium: '고급휘발유 (Premium)', diesel: '경유 (Diesel)' },
  CN: { petrol: '95号', premium: '98号', diesel: '0号柴油' },
  IN: { petrol: 'Petrol', premium: 'XP95 / Power 95', diesel: 'Diesel' },
  AU: { petrol: 'Premium 95', premium: 'Premium 98', diesel: 'Diesel', note: 'unleaded91' },
  NZ: { petrol: '95', premium: '98', diesel: 'Diesel', note: 'unleaded91' },
  US: { petrol: 'Mid-grade (89) / Premium (91+)', premium: 'Premium (91+)', diesel: 'Diesel', note: 'octane' },
  CA: { petrol: 'Mid-grade (89) / Premium (91+)', premium: 'Premium (91+)', diesel: 'Diesel', note: 'octane' },
  SA: { petrol: '95', diesel: 'Diesel' },
  AE: { petrol: 'Special 95', premium: 'Super 98', diesel: 'Diesel' },
  TR: { petrol: 'Kurşunsuz Benzin 95', diesel: 'Motorin', note: 'motorin' },
  RU: { petrol: 'АИ-95', premium: 'АИ-98 / АИ-100', diesel: 'ДТ (дизельное топливо)' },
  UG: { petrol: 'Petrol (Super, PMS)', diesel: 'Diesel (AGO)' },
  KE: { petrol: 'Super Petrol (PMS)', diesel: 'Diesel (AGO)' },
  ZA: { petrol: 'Unleaded 95 (93 inland)', diesel: 'Diesel 50ppm' },
  VE: { petrol: 'Gasolina 95', diesel: 'Gasoil' },
  BR: { petrol: 'Gasolina comum', premium: 'Gasolina premium', diesel: 'Diesel S10', note: 'etanol' },
  GB: { petrol: 'Unleaded (E10)', premium: 'Super unleaded (E5)', diesel: 'Diesel (B7)' },
  IE: { petrol: 'Unleaded (E10)', diesel: 'Diesel (B7)' },
  FR: { petrol: 'SP95-E10 / SP95', premium: 'SP98', diesel: 'Gazole', note: 'gazole' },
  BE: { petrol: 'Euro 95 E10', premium: 'Super 98', diesel: 'Diesel' },
  LU: { petrol: 'Super 95', premium: 'Super 98', diesel: 'Diesel' },
  NL: { petrol: 'Euro 95 (E10)', premium: 'Super Plus 98', diesel: 'Diesel' },
  DE: { petrol: 'Super (E5) / Super E10', premium: 'Super Plus (98)', diesel: 'Diesel' },
  AT: { petrol: 'Super 95', premium: 'Super Plus 98', diesel: 'Diesel' },
  CH: { petrol: 'Bleifrei 95', premium: 'Bleifrei 98', diesel: 'Diesel' },
  IT: { petrol: 'Benzina (senza piombo)', diesel: 'Gasolio', note: 'gasolio' },
  ES: { petrol: 'Gasolina 95', premium: 'Gasolina 98', diesel: 'Gasóleo A / Diésel', note: 'gasoleo' },
  PT: { petrol: 'Gasolina 95', premium: 'Gasolina 98', diesel: 'Gasóleo', note: 'gasoleo' },
  GR: { petrol: 'Αμόλυβδη 95 (Unleaded 95)', diesel: 'Diesel' },
  PL: { petrol: 'Pb95', premium: 'Pb98', diesel: 'ON (olej napędowy)' },
  CZ: { petrol: 'Natural 95', diesel: 'Nafta (diesel)' },
  SK: { petrol: 'Natural 95', diesel: 'Nafta (diesel)' },
  HU: { petrol: '95 benzin', diesel: 'Gázolaj (diesel)' },
  RO: { petrol: 'Benzină 95', diesel: 'Motorină', note: 'motorin' },
  BG: { petrol: 'A95', diesel: 'Дизел (diesel)' },
  HR: { petrol: 'Eurosuper 95', premium: 'Eurosuper 100', diesel: 'Eurodiesel' },
  SI: { petrol: 'NMB 95', premium: 'NMB 100', diesel: 'Dizel' },
  DK: { petrol: 'Blyfri 95 (E10)', diesel: 'Diesel' },
  SE: { petrol: 'Bensin 95', premium: 'Bensin 98', diesel: 'Diesel' },
  NO: { petrol: 'Bensin 95', premium: 'Bensin 98', diesel: 'Diesel' },
  FI: { petrol: '95 E10', premium: '98 E5', diesel: 'Diesel' },
};
export const pumpsFor = (cc) => PUMPS[String(cc || '').toUpperCase()] || null;

// What to say for a vehicle: its fuel's name there, and the one not to use.
// `kind` is petrol or diesel; `grade` the vehicle's (ron97 wants premium).
export function pumpAdvice(cc, kind, grade) {
  const p = pumpsFor(cc);
  if (!p || (kind !== 'petrol' && kind !== 'diesel')) return null;
  const code = String(cc).toUpperCase();
  const yours = kind === 'diesel' ? p.diesel : grade === 'ron97' && p.premium ? p.premium : p.petrol;
  const other = kind === 'diesel' ? p.petrol : p.diesel;
  return { kind, yours, other, labelled: LABELLED.has(code), note: p.note || null };
}
