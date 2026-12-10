// Getting around where you're going: the ride apps used there, and how
// motorbike taxis and minibuses work, for the plan when you're going abroad.
// Grab's link is in grab.js. Uber's is its own documented deep link
// (developer.uber.com: m.uber.com/ul with the drop-off), which opens its app
// with the place filled in; the others publish no link for that, so they're
// named, to open yourself. The apps listed are the big ones in each country
// as of 2026; a country Pintu isn't sure of isn't listed.

export const RIDE_APPS = {
  TR: ['BiTaksi', 'Uber'], SA: ['Careem', 'Uber', 'Jeeny'], AE: ['Careem', 'Uber'], QA: ['Uber', 'Careem'], KW: ['Careem', 'Uber'],
  JO: ['Careem', 'Uber'], EG: ['Uber', 'Careem', 'inDrive'], MA: ['inDrive', 'Careem'], PK: ['Careem', 'inDrive', 'Yango'],
  UG: ['SafeBoda', 'Bolt', 'Uber'], KE: ['Bolt', 'Uber', 'Little'], TZ: ['Bolt', 'Uber'], RW: ['Yego', 'Move'], NG: ['Bolt', 'Uber', 'inDrive'],
  GH: ['Bolt', 'Uber', 'Yango'], ZA: ['Uber', 'Bolt'], RU: ['Yandex Go'], KZ: ['Yandex Go', 'inDrive'], UZ: ['Yandex Go'],
  VE: ['Ridery', 'Yummy Rides'], CO: ['inDrive', 'DiDi', 'Uber'], PE: ['Uber', 'inDrive', 'Cabify'], MX: ['Uber', 'DiDi', 'inDrive'],
  BR: ['Uber', '99', 'inDrive'], AR: ['Uber', 'Cabify', 'DiDi'], CL: ['Uber', 'Cabify', 'DiDi'],
  ID: ['Gojek', 'Grab', 'Maxim'], TH: ['Grab', 'Bolt', 'LINE MAN'], VN: ['Grab', 'Be', 'Xanh SM'], PH: ['Grab', 'JoyRide', 'Angkas'],
  KH: ['Grab', 'PassApp', 'Tada'], SG: ['Grab', 'Gojek', 'TADA', 'Ryde'], IN: ['Uber', 'Ola', 'Rapido'], BD: ['Uber', 'Pathao'],
  LK: ['PickMe', 'Uber'], NP: ['Pathao', 'inDrive'], CN: ['DiDi'], JP: ['GO', 'Uber'], KR: ['Kakao T'], TW: ['Uber', 'LINE GO'],
  AU: ['Uber', 'DiDi'], NZ: ['Uber'], US: ['Uber', 'Lyft'], CA: ['Uber', 'Lyft'], GB: ['Uber', 'Bolt', 'FREENOW'],
  FR: ['Uber', 'Bolt', 'G7'], DE: ['Uber', 'Bolt', 'FREENOW'], ES: ['Uber', 'Cabify', 'Bolt'], IT: ['FREENOW', 'Uber'],
  NL: ['Uber', 'Bolt'], PL: ['Uber', 'Bolt', 'FREENOW'], PT: ['Uber', 'Bolt'],
};
// Motorbike taxis and shared minibuses, by their names there (a line each in i18n).
export const LOCAL_RIDES = {
  UG: ['boda', 'ugTaxi'], KE: ['boda', 'matatu'], TZ: ['boda', 'dalla'], RW: ['moto'], NG: ['okada', 'danfo'],
  ID: ['ojek', 'angkot'], TH: ['motosai', 'songthaew'], VN: ['xeom'], KH: ['motodop'], PH: ['habal', 'jeepney'],
  ZA: ['minibus'], IN: ['autoRickshaw'],
};

export const rideAppsFor = (cc) => RIDE_APPS[String(cc || '').toUpperCase()] || null;
export const localRidesFor = (cc) => LOCAL_RIDES[String(cc || '').toUpperCase()] || null;

// Uber opened with the drop-off filled in, where Uber runs there.
export function uberLink(place, cc) {
  if (!place || !rideAppsFor(cc)?.includes('Uber')) return null;
  const q = new URLSearchParams({ action: 'setPickup', pickup: 'my_location' });
  q.set('dropoff[latitude]', place.lat.toFixed(6));
  q.set('dropoff[longitude]', place.lng.toFixed(6));
  if (place.name) q.set('dropoff[nickname]', place.name);
  return `https://m.uber.com/ul/?${q}`;
}
