// Grab for the last bit: after a ferry or a flight, the ride on. Grab doesn't
// publish a way for other apps to open it with a destination; this is the link
// its own adverts open the booking screen with, with the drop-off as other
// apps pass it. In case the drop-off isn't filled in, the place's name is
// copied too, ready to paste.

// Where Grab runs: Southeast Asia, roughly (Malaysia, Singapore, Indonesia,
// Thailand, the Philippines, Vietnam, Cambodia, Myanmar).
const AREA = [92, -11.5, 141.5, 28.6];
export const grabArea = (p) => !!p && p.lng >= AREA[0] && p.lng <= AREA[2] && p.lat >= AREA[1] && p.lat <= AREA[3];

export function grabLink(place) {
  if (!grabArea(place)) return null;
  const q = new URLSearchParams({
    screenType: 'BOOKING',
    dropOffLatitude: place.lat.toFixed(6),
    dropOffLongitude: place.lng.toFixed(6),
    ...(place.name ? { dropOffKeywords: place.name } : {}),
  });
  return `grab://open?${q.toString().replace(/\+/g, '%20')}`;
}
