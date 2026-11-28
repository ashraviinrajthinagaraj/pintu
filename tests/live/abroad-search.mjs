// How the search server weighs nearness against fame, and English names: which
// settings find both "Bangkok" the city and the Tesco down the road.
const UA = 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)';
const pause = () => new Promise((r) => setTimeout(r, 1200));
const KL = { lat: '3.1390', lon: '101.6869' };
const tries = {
  'as now (bias 0.3)': { ...KL, location_bias_scale: '0.3' },
  'bias 0.6': { ...KL, location_bias_scale: '0.6' },
  'zoom 8, bias 0.3': { ...KL, location_bias_scale: '0.3', zoom: '8' },
  'zoom 6, bias 0.5': { ...KL, location_bias_scale: '0.5', zoom: '6' },
  'English, zoom 8, bias 0.3': { ...KL, location_bias_scale: '0.3', zoom: '8', lang: 'en' },
};
for (const q of ['Bangkok', 'Hat Yai', 'Singapore', 'Tesco', 'KLCC', 'Masjid Negara', 'Penang', 'Mid Valley', 'Jalan Ampang']) {
  console.log(`\n${q}:`);
  for (const [name, extra] of Object.entries(tries)) {
    const res = await fetch(`https://photon.komoot.io/api?${new URLSearchParams({ q, limit: '3', ...extra })}`, { headers: { 'User-Agent': UA } });
    const json = res.ok ? await res.json() : null;
    console.log(`  ${name}: ${res.status} ${(json?.features || []).map((f) => `${f.properties.name} (${f.properties.countrycode}, ${f.properties.city || f.properties.state || ''})`).join('; ')}`);
    await pause();
  }
}
