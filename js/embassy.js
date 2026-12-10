// Your own country's embassies and consulates near you, abroad: from
// OpenStreetMap (© OpenStreetMap contributors, ODbL), where they're mapped as
// office=diplomatic (or the older amenity=embassy) with the country they
// belong to (country=MY for Malaysia's). Asked within 1,000 km, nearest first;
// a missing one is one nobody has mapped, so the foreign ministry's own list
// is linked too.
import { haversine } from './geo.js';

export const NEAR_M = 1000000;
export const embassyQuery = (home, lat, lng, radius = NEAR_M) => {
  const at = `(around:${radius},${lat.toFixed(4)},${lng.toFixed(4)})`;
  return `[out:json][timeout:25];(nwr["office"="diplomatic"]["country"="${home}"]${at};nwr["amenity"="embassy"]["country"="${home}"]${at};);out center tags 60;`;
};

// { id, name, kind, lat, lng, phone, distance }, nearest first. A permanent
// mission (to the UN, say) isn't somewhere to go for help.
export function parseEmbassies(json, from) {
  const out = [];
  for (const el of json?.elements || []) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (/permanent_mission|delegation/.test(tags.diplomatic || '') || tags.embassy === 'delegation') continue;
    const kind = tags.consulate === 'honorary_consul' || tags.diplomatic === 'honorary_consulate' ? 'honorary'
      : tags.diplomatic === 'consulate' || tags.consulate ? 'consulate'
        : tags.embassy === 'high_commission' ? 'high_commission' : 'embassy';
    const phone = String(tags['contact:phone'] || tags.phone || '').split(';')[0].trim();
    out.push({
      id: `${el.type}/${el.id}`,
      name: tags['name:en'] || tags.name || '',
      kind, lat, lng,
      phone: /^[+\d][\d\s()-]{5,}$/.test(phone) ? phone : '',
      distance: from ? haversine([from.lng, from.lat], [lng, lat]) : 0,
    });
  }
  // The same office mapped twice (a point and its building).
  const seen = [];
  return out.sort((a, b) => a.distance - b.distance).filter((e) => {
    if (seen.some((s) => haversine([s.lng, s.lat], [e.lng, e.lat]) < 100)) return false;
    seen.push(e);
    return true;
  });
}

// The foreign ministry's own list of its offices abroad, and its number for
// its citizens in trouble out of office hours, where Pintu knows them
// (Wisma Putra's "Overseas Missions" and its emergency helpline).
export const MISSIONS = { MY: 'https://www.kln.gov.my/web/guest/overseas-missions' };
export const DUTY_PHONE = { MY: '+60388874570' };
