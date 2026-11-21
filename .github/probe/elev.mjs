// Temporary: does the routing server give heights along a route?
const body = { locations: [{ lat: 3.1579, lon: 101.7123 }, { lat: 3.4235, lon: 101.7932 }], costing: 'auto', units: 'kilometers', elevation_interval: 30, alternates: 1 };
const res = await fetch(`https://valhalla1.openstreetmap.de/route?json=${encodeURIComponent(JSON.stringify(body))}`, { headers: { 'user-agent': 'Pintu probe (+https://github.com/ashraviinrajthinagaraj/pintu)' } });
const text = await res.text();
console.log('== status', res.status, text.length);
try {
  const j = JSON.parse(text);
  const leg = j.trip.legs[0];
  console.log('== summary', JSON.stringify(j.trip.summary));
  console.log('== leg keys', Object.keys(leg).join(','), 'elevation', leg.elevation?.length, JSON.stringify(leg.elevation?.slice(0, 12)), 'interval', leg.elevation_interval);
  console.log('== alternates', j.alternates?.length, j.alternates?.[0] && Object.keys(j.alternates[0].trip.legs[0]).join(','));
} catch (e) { console.log('==', e.message, text.slice(0, 300)); }
const h = await fetch('https://valhalla1.openstreetmap.de/height', { method: 'POST', body: JSON.stringify({ range: true, shape: [{ lat: 3.1579, lon: 101.7123 }, { lat: 3.4235, lon: 101.7932 }] }) });
console.log('== height', h.status, (await h.text()).slice(0, 200));
