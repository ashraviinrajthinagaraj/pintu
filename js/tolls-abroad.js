// Roads abroad you can't pay for at a booth, said on the plan before you go:
//  - vignettes: a sticker or an e-vignette bought before using the road, in
//    Austria, Switzerland, the Czech Republic, Hungary, Slovenia and Slovakia
//    for motorways and expressways, in Bulgaria and Romania for every road
//    outside towns, in Moldova for every road (Wikipedia, "Vignette (road
//    tax)", December 2026). Switzerland sells only a year's;
//  - tolls taken electronically, with no booth to pay at: Turkey's motorways
//    and bridges (HGS, a sticker sold at PTT post offices and Şekerbank; no
//    cash or card), Norway's AutoPASS, Chile's TAG on Santiago's motorways,
//    Israel's Highway 6, Australia's city motorways, and some of Portugal's,
//    Ireland's (the M50) and the United States' (Wikipedia, "Electronic toll
//    collection"; the operators' own pages). A rental car usually has the
//    tag, and the company charges you after.
// Only the country is known for sure, not each road's way of paying, so it's
// said as what to expect there.

export const VIGNETTE = {
  AT: 'motorways', CH: 'year', CZ: 'motorways', HU: 'motorways', SI: 'motorways', SK: 'motorways',
  BG: 'outside', RO: 'outside', MD: 'all',
};
export const NO_BOOTH = { TR: 'hgs', NO: 'autopass', CL: 'tag', IL: 'kvish6', AU: 'etag', PT: 'some', IE: 'some', US: 'some' };

// What to say for the countries a route goes through (other than yours):
// [{ cc, kind: 'vignette' | 'noBooth', how }]. Electronic tolls only where
// the route has tolls; vignettes wherever it goes, since they're for the roads
// themselves.
export function payAhead(countries, { hasToll = false, home = 'MY' } = {}) {
  const out = [];
  for (const cc of new Set(countries)) {
    if (cc === home) continue;
    if (VIGNETTE[cc]) out.push({ cc, kind: 'vignette', how: VIGNETTE[cc] });
    if (hasToll && NO_BOOTH[cc]) out.push({ cc, kind: 'noBooth', how: NO_BOOTH[cc] });
  }
  return out;
}
