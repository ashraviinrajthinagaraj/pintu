// Street-level photos of a place, so you can see what the entrance or the front
// looks like before you go. They come from Mapillary (photos people take along
// the road, CC BY-SA 4.0, faces and number plates blurred), asked through
// Pintu's server, which holds the key (server/photos.js).

export class PhotoError extends Error {
  constructor(code) {
    super(code);
    this.code = code;   // 'nokey' (the server has no Mapillary key yet), 'offline', 'unavailable'
  }
}

// A place's photos are asked for once a visit; the same spot (to about a metre)
// is the same answer.
export const photoKey = ({ lat, lng }) => `${lat.toFixed(5)},${lng.toFixed(5)}`;

export async function fetchPhotos({ server, lat, lng, fetchImpl = (...a) => fetch(...a), signal } = {}) {
  if (!server || !Number.isFinite(lat) || !Number.isFinite(lng)) throw new PhotoError('unavailable');
  const u = new URL(`${server}/photos`);
  u.searchParams.set('lat', lat.toFixed(5));
  u.searchParams.set('lng', lng.toFixed(5));
  let res;
  try {
    res = await fetchImpl(u.href, { signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new PhotoError('offline');
  }
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  if (res.status === 503 && (body?.error === 'no key' || body?.error === 'key refused')) throw new PhotoError('nokey');
  if (!res.ok || !Array.isArray(body?.photos)) throw new PhotoError('unavailable');
  return body.photos.filter((p) => p && typeof p.id === 'string' && /^https:\/\//.test(p.small || '') && /^https:\/\//.test(p.thumb || ''));
}

// Where a photo can be seen on Mapillary itself, with the others around it.
export const photoPage = (photo) => `https://www.mapillary.com/app/?pKey=${encodeURIComponent(photo.id)}&focus=photo`;
