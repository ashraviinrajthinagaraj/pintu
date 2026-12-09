// Prices abroad in ringgit: Bank Negara's middle rate at noon, as data.gov.my
// publishes it each trading day (CC BY 4.0). Asked for at most twice a day,
// and kept for when there's no signal. The figures are ringgit for one unit;
// some are given for 100 (the baht, the rupiah), told by their size.
import { load, save } from './store.js';

export const FX_URL = 'https://api.data.gov.my/data-catalogue?id=exchangerates_daily_1200&sort=-date&limit=6';
const KEEP_MS = 12 * 3600e3;
// How big one unit is in ringgit, roughly (late 2026): anything far above is
// quoted per 100. Bank Negara publishes these; the Lao kip isn't among them.
const ABOUT = {
  sgd: 3.3, bnd: 3.3, thb: 0.13, idr: 0.00028, usd: 4.3, gbp: 5.5, eur: 4.8, jpy: 0.029, chf: 5.0, aud: 2.8, cad: 3.1,
  hkd: 0.55, php: 0.075, twd: 0.135, krw: 0.0031, sar: 1.15, cny: 0.6, vnd: 0.00017, khr: 0.00107, nzd: 2.5,
  mmk: 0.002, inr: 0.05, aed: 1.17, pkr: 0.0154, npr: 0.032, egp: 0.09, brl: 0.8,
};

// The middle rates from the answer: { date, sgd, thb, ... } in RM a unit.
export function ratesOf(json) {
  const rows = Array.isArray(json) ? json : json?.data || [];
  const row = rows.find((r) => String(r.rate_type || '').toLowerCase() === 'middle') || rows[0];
  if (!row) return null;
  const out = { date: row.date || '' };
  for (const [code, about] of Object.entries(ABOUT)) {
    const raw = Number(row[code] ?? row[code.toUpperCase()]);
    if (!Number.isFinite(raw) || raw <= 0) continue;
    out[code] = raw > about * 20 ? raw / 100 : raw;
  }
  return out.sgd || out.thb ? out : null;
}

export async function loadRates({ fetchImpl = (...a) => fetch(...a), now = Date.now() } = {}) {
  const kept = load('fx', null);
  if (kept && now - kept.at < KEEP_MS) return kept.rates;
  try {
    const res = await fetchImpl(FX_URL);
    if (!res.ok) throw new Error(`${res.status}`);
    const rates = ratesOf(await res.json());
    if (!rates) throw new Error('no rates');
    save('fx', { at: now, rates });
    return rates;
  } catch (err) {
    if (kept) return kept.rates;
    throw err;
  }
}

// Each country's money (ISO 4217, in small letters as Bank Negara's figures
// are named), from the ISO 4217 list: Bulgaria has had the euro since 2026,
// Curaçao and Sint Maarten the Caribbean guilder since 2025.
const MONEY = 'AD eur AE aed AF afn AG xcd AI xcd AL all AM amd AO aoa AR ars AS usd AT eur AU aud AW awg AX eur AZ azn BA bam BB bbd BD bdt BE eur BF xof BG eur BH bhd BI bif BJ xof BL eur BM bmd BN bnd BO bob BR brl BS bsd BT btn BW bwp BY byn BZ bzd CA cad CD cdf CF xaf CG xaf CH chf CI xof CK nzd CL clp CM xaf CN cny CO cop CR crc CU cup CV cve CW xcg CY eur CZ czk DE eur DJ djf DK dkk DM xcd DO dop DZ dzd EC usd EE eur EG egp EH mad ER ern ES eur ET etb FI eur FJ fjd FK fkp FM usd FO dkk FR eur GA xaf GB gbp GD xcd GE gel GG gbp GH ghs GL dkk GM gmd GN gnf GQ xaf GR eur GT gtq GU usd GW xof GY gyd HK hkd HN hnl HR eur HT htg HU huf ID idr IE eur IL ils IM gbp IN inr IQ iqd IR irr IS isk IT eur JE gbp JM jmd JO jod JP jpy KE kes KG kgs KH khr KI aud KM kmf KN xcd KP kpw KR krw KW kwd KY kyd KZ kzt LA lak LB lbp LC xcd LI chf LK lkr LR lrd LS lsl LT eur LU eur LV eur LY lyd MA mad MC eur MD mdl ME eur MF eur MG mga MH usd MK mkd ML xof MM mmk MN mnt MO mop MP usd MR mru MS xcd MT eur MU mur MV mvr MW mwk MX mxn MY myr MZ mzn NA nad NC xpf NE xof NF aud NG ngn NI nio NL eur NO nok NP npr NR aud NU nzd NZ nzd OM omr PA usd PE pen PF xpf PG pgk PH php PK pkr PL pln PM eur PR usd PS ils PT eur PW usd PY pyg QA qar RO ron RS rsd RU rub RW rwf SA sar SB sbd SC scr SD sdg SE sek SG sgd SH shp SI eur SK eur SL sle SM eur SN xof SO sos SR srd SS ssp ST stn SV usd SX xcg SY syp SZ szl TC usd TD xaf TG xof TH thb TJ tjs TL usd TM tmt TN tnd TO top TR try TT ttd TV aud TW twd TZ tzs UA uah UG ugx US usd UY uyu UZ uzs VA eur VC xcd VE ves VG usd VI usd VN vnd VU vuv WF xpf WS wst XK eur YE yer ZA zar ZM zmw ZW zwg';
export const CURRENCY = Object.fromEntries(MONEY.split(' ').reduce((out, x, i, all) => (i % 2 ? out : [...out, [x, all[i + 1]]]), []));
export const SYMBOL = { sgd: 'S$', bnd: 'B$', thb: '฿', idr: 'Rp' };

// A round amount of a currency worth RM10 or more (฿100, Rp100,000, ¥1,000),
// for "฿100 = RM13.05".
export const roundUnit = (rm) => 10 ** Math.max(0, Math.ceil(Math.log10(10 / rm)));
// An amount in a currency, as it's written where `locale` is.
// A bare "$" is left for the US dollar; other dollars keep their code.
export function fmtMoney(amount, code, locale) {
  if (SYMBOL[code]) return `${SYMBOL[code]}${Math.round(amount).toLocaleString('en-MY')}`;
  try {
    const out = new Intl.NumberFormat(locale, { style: 'currency', currency: code.toUpperCase(), currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(amount);
    if (out.includes('$') && code !== 'usd') throw new Error('which dollar');
    return out;
  } catch {
    return `${code.toUpperCase()} ${Math.round(amount).toLocaleString('en-MY')}`;
  }
}
// The rest of the world's money, for anyone, from Frankfurter (frankfurter.dev:
// the European Central Bank's and 100 or so other central banks' published
// rates, free, no key): one request a day for every currency against your own.
// Rates are your money for one unit of theirs.
export const WORLD_FX_URL = (base) => `https://api.frankfurter.dev/v2/rates?base=${String(base).toUpperCase()}`;
export function worldRatesOf(json, base) {
  const rows = Array.isArray(json) ? json : [];
  const out = { date: '', base: String(base).toLowerCase() };
  for (const r of rows) {
    const rate = Number(r?.rate);
    if (!r?.quote || !Number.isFinite(rate) || rate <= 0) continue;
    out[String(r.quote).toLowerCase()] = 1 / rate;
    if (String(r.date || '') > out.date) out.date = String(r.date);
  }
  return out.date ? out : null;
}
export async function loadWorldRates(base, { fetchImpl = (...a) => fetch(...a), now = Date.now() } = {}) {
  const key = `fxWorld.${String(base).toLowerCase()}`;
  const kept = load(key, null);
  if (kept && now - kept.at < KEEP_MS) return kept.rates;
  try {
    const res = await fetchImpl(WORLD_FX_URL(base));
    if (!res.ok) throw new Error(`${res.status}`);
    const rates = worldRatesOf(await res.json(), base);
    if (!rates) throw new Error('no rates');
    save(key, { at: now, rates });
    return rates;
  } catch (err) {
    if (kept) return kept.rates;
    throw err;
  }
}
// An amount to the cent, as it's written where `locale` is: €2.71, RM13.05.
export function fmtMoneyExact(amount, code, locale) {
  if (code === 'myr') return `RM${amount.toFixed(2)}`;
  try {
    const out = new Intl.NumberFormat(locale, { style: 'currency', currency: code.toUpperCase(), currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
    if (out.includes('$') && code !== 'usd') throw new Error('which dollar');
    return out;
  } catch {
    return `${code.toUpperCase()} ${amount.toFixed(2)}`;
  }
}

// Ringgit for an amount, to the ringgit (or the sen, under RM10).
export const toRinggit = (amount, code, rates) => (rates?.[code] ? amount * rates[code] : null);
export const fmtRM = (rm) => (rm == null ? '' : `RM${rm < 10 ? rm.toFixed(2) : Math.round(rm).toLocaleString('en-MY')}`);
