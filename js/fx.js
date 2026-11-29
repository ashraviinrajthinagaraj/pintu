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

export const CURRENCY = {
  SG: 'sgd', BN: 'bnd', TH: 'thb', ID: 'idr', PH: 'php', VN: 'vnd', KH: 'khr', MM: 'mmk', CN: 'cny', HK: 'hkd',
  TW: 'twd', KR: 'krw', JP: 'jpy', IN: 'inr', PK: 'pkr', NP: 'npr', SA: 'sar', AE: 'aed', EG: 'egp', GB: 'gbp',
  AU: 'aud', NZ: 'nzd', CA: 'cad', US: 'usd', CH: 'chf', BR: 'brl',
  ...Object.fromEntries(['AT', 'BE', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES'].map((cc) => [cc, 'eur'])),
};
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
// Ringgit for an amount, to the ringgit (or the sen, under RM10).
export const toRinggit = (amount, code, rates) => (rates?.[code] ? amount * rates[code] : null);
export const fmtRM = (rm) => (rm == null ? '' : `RM${rm < 10 ? rm.toFixed(2) : Math.round(rm).toLocaleString('en-MY')}`);
