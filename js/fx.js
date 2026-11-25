// Prices abroad in ringgit: Bank Negara's middle rate at noon, as data.gov.my
// publishes it each trading day (CC BY 4.0). Asked for at most twice a day,
// and kept for when there's no signal. The figures are ringgit for one unit;
// some are given for 100 (the baht, the rupiah), told by their size.
import { load, save } from './store.js';

export const FX_URL = 'https://api.data.gov.my/data-catalogue?id=exchangerates_daily_1200&sort=-date&limit=6';
const KEEP_MS = 12 * 3600e3;
// How big one unit is in ringgit, roughly: anything far above is quoted per 100.
const ABOUT = { sgd: 3.3, bnd: 3.3, thb: 0.13, idr: 0.00028, usd: 4.3 };

// The middle rates from the answer: { date, sgd, bnd, thb, idr, usd } in RM a unit.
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

export const CURRENCY = { SG: 'sgd', BN: 'bnd', TH: 'thb', ID: 'idr' };
export const SYMBOL = { sgd: 'S$', bnd: 'B$', thb: '฿', idr: 'Rp' };
// Ringgit for an amount, to the ringgit (or the sen, under RM10).
export const toRinggit = (amount, code, rates) => (rates?.[code] ? amount * rates[code] : null);
export const fmtRM = (rm) => (rm == null ? '' : `RM${rm < 10 ? rm.toFixed(2) : Math.round(rm).toLocaleString('en-MY')}`);
