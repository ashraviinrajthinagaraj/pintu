// Pintu beyond Malaysia, against the real servers: place search anywhere, worth
// a stop and the tour guide's sources, and prayer times. Run by the "Check
// abroad" workflow: it needs the internet, so it's not one of the usual tests.
const UA = 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)';
const get = async (url) => {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, text: text.slice(0, 200), ms: Date.now() - t0 };
  } catch (e) { return { status: 0, text: e.message, ms: Date.now() - t0 }; }
};
const pause = () => new Promise((r) => setTimeout(r, 1500));

console.log('== Place search, anywhere, from near Kuala Lumpur');
for (const q of ['Hat Yai', 'Bangkok', 'Jakarta', 'Tokyo Tower', 'Phuket airport']) {
  const r = await get(`https://photon.komoot.io/api?${new URLSearchParams({ q, limit: '3', lat: '3.1390', lon: '101.6869', location_bias_scale: '0.3' })}`);
  console.log(`  ${q}: ${r.status} ${r.ms} ms: ${(r.json?.features || []).map((f) => `${f.properties.name} (${f.properties.countrycode}, ${f.properties.city || f.properties.state || ''})`).join('; ') || r.text}`);
  await pause();
}

console.log('\n== Worth a stop abroad: the search server by kind, in a stretch\'s box');
const KINDS = ['osm.tourism.attraction', 'osm.tourism.museum', 'osm.tourism.gallery', 'osm.tourism.viewpoint', 'osm.tourism.theme_park',
  'osm.tourism.zoo', 'osm.tourism.aquarium', 'osm.waterway.waterfall', 'osm.natural.waterfall', 'osm.natural.beach',
  'osm.natural.cave_entrance', 'osm.natural.hot_spring', 'osm.historic.castle', 'osm.historic.fort', 'osm.historic.monument',
  'osm.historic.ruins', 'osm.historic.archaeological_site', 'osm.historic.palace', 'osm.amenity.place_of_worship'];
for (const [name, [w, s, e, n]] of [['Hat Yai to Songkhla', [100.2, 6.8, 100.8, 7.4]], ['Ayutthaya', [100.3, 14.1, 100.8, 14.6]], ['Bali, Ubud', [115.1, -8.7, 115.5, -8.3]]]) {
  const r = await get(`https://photon.komoot.io/api?${new URLSearchParams({ lat: ((s + n) / 2).toFixed(4), lon: ((w + e) / 2).toFixed(4), limit: '50', include: KINDS.join(','), bbox: [w, s, e, n].join(',') })}`);
  const f = r.json?.features || [];
  console.log(`  ${name}: ${r.status} ${r.ms} ms, ${f.length} found: ${f.slice(0, 10).map((x) => `${x.properties.name} [${x.properties.osm_value}]`).join('; ')}`);
  await pause();
}

console.log('\n== The tour guide abroad: Wikipedia\'s places near a point');
for (const [lang, lat, lng] of [['en', 14.3532, 100.5689], ['ms', 7.0086, 100.4747], ['zh', 13.7563, 100.5018], ['ta', 1.3521, 103.8198]]) {
  const r = await get(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', list: 'geosearch', gscoord: `${lat}|${lng}`, gsradius: '10000', gslimit: '50', format: 'json', origin: '*' })}`);
  const g = r.json?.query?.geosearch || [];
  console.log(`  ${lang} at ${lat},${lng}: ${r.status} ${r.ms} ms, ${g.length} articles: ${g.slice(0, 6).map((x) => x.title).join('; ') || r.text}`);
}

console.log('\n== Prayer times');
const now = new Date();
for (const [name, lat, lng] of [['Kuala Lumpur', 3.139, 101.6869], ['Bangkok', 13.7563, 100.5018], ['Singapore', 1.2903, 103.852], ['Jakarta', -6.2088, 106.8456], ['Hat Yai', 7.0086, 100.4747], ['Tokyo', 35.6762, 139.6503]]) {
  const jakim = await get(`https://api.waktusolat.app/v2/solat/gps/${lat.toFixed(2)}/${lng.toFixed(2)}`);
  console.log(`  ${name}, JAKIM (Waktu Solat API): ${jakim.status} ${jakim.json?.zone || jakim.text.slice(0, 100)}`);
  const al = await get(`https://api.aladhan.com/v1/calendar/${now.getFullYear()}/${now.getMonth() + 1}?${new URLSearchParams({ latitude: String(lat), longitude: String(lng), iso8601: 'true' })}`);
  const day = al.json?.data?.[0];
  console.log(`  ${name}, Aladhan (no method given): ${al.status} ${al.ms} ms, method ${JSON.stringify(day?.meta?.method?.id)} ${day?.meta?.method?.name || ''}, zone ${day?.meta?.timezone || ''}; day ${day?.date?.gregorian?.day}: ${day ? ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((k) => `${k} ${day.timings[k]}`).join(', ') : al.text}`);
  await pause();
}
