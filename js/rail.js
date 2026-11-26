// Two ways the train helps a driver, from the timetables Transitous has
// (KTMB's and Rapid KL's, as published on data.gov.my):
// - Drive or take the ETS: on a long drive, the train from door to door,
//   leaving about when you would, and how long it takes against driving.
// - The last train home: out in the evening without the car, the last way home
//   by train or bus tonight, and when it leaves.

export const ETS_MIN_M = 80000;          // shorter than this, the drive wins anyway
const TRAIN_SHARE = 0.4;                 // the train is most of the trip, not a hop on the LRT

// A long-distance train: KTM's ETS or Intercity.
export const isIntercity = (leg) => leg?.kind === 'train'
  && (/\b(ets|intercity|ekspres|express|platinum|gold|silver)\b/i.test(`${leg.name || ''} ${leg.long || ''}`) || /\bktm|keretapi/i.test(leg.agency || ''))
  && !/komuter/i.test(`${leg.name || ''} ${leg.long || ''}`);

// The first trip by long-distance train leaving about when you would:
// { trip, train } or null.
export function trainOption(trips, leave) {
  const fits = (trips || []).filter((t) => t.start >= leave - 10 * 60000).map((trip) => {
    const train = trip.legs.find(isIntercity);
    return train && train.seconds >= trip.seconds * TRAIN_SHARE ? { trip, train } : null;
  }).filter(Boolean);
  return fits.sort((a, b) => a.trip.start - b.trip.start)[0] || null;
}

const MYT = 8 * 3600e3;
const hourOf = (ms) => new Date(ms + MYT).getUTCHours();

// The evening, when the last train is worth knowing: from 9 pm to half past midnight.
export const lateEvening = (now) => { const h = hourOf(now); const m = new Date(now + MYT).getUTCMinutes(); return h >= 21 || (h === 0 && m < 30); };

// The end of tonight's service, to ask for trips arriving by: 2:30 am.
export function nightEnd(now) {
  const day = Math.floor((now + MYT) / 86400e3) * 86400e3 - MYT;
  const end = day + (26.5 * 3600e3);
  return hourOf(now) < 3 ? end - 86400e3 : end;
}

// Of the trips home arriving by then, the one leaving last, and not gone yet.
export function lastHome(trips, now) {
  const left = (trips || []).filter((t) => t.start >= now && t.legs.some((l) => l.kind !== 'walk'));
  return left.sort((a, b) => b.start - a.start)[0] || null;
}
