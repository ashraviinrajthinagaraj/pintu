// Street-level photos of a place, from Mapillary (https://www.mapillary.com):
// pictures people have taken along the road, free and open (CC BY-SA 4.0),
// with faces and number plates blurred. So you can see what the entrance looks
// like before you go. Mapillary needs a free key (a "client token"), kept here
// as the Worker secret MAPILLARY_TOKEN; the phone never sees it.

export const GRAPH = 'https://graph.mapillary.com/images';
const FIELDS = 'id,thumb_256_url,thumb_1024_url,captured_at,compass_angle,computed_compass_angle,computed_geometry,geometry,is_pano,creator';
const NEAR_DEG = 0.0006;      // about 65 m each way
export const MAX_PHOTOS = 4;

const metres = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]) * 111320;
const bearing = (a, b) => ((Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI + 360) % 360;
const turn = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

export function placeOf(params) {
  const lat = Number(params.get('lat')), lng = Number(params.get('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) return null;
  return [lng, lat];
}

export function photosUrl([lng, lat], token) {
  const u = new URL(GRAPH);
  u.searchParams.set('access_token', token);
  u.searchParams.set('fields', FIELDS);
  u.searchParams.set('bbox', [lng - NEAR_DEG, lat - NEAR_DEG, lng + NEAR_DEG, lat + NEAR_DEG].map((v) => v.toFixed(6)).join(','));
  u.searchParams.set('limit', '60');
  return u;
}

// The best few: near the place, looking towards it, and recent; never two from
// the same spot.
export function pickPhotos(data, place, now = Date.now()) {
  const scored = [];
  for (const p of data || []) {
    const where = p.computed_geometry?.coordinates || p.geometry?.coordinates;
    const thumb = p.thumb_1024_url, small = p.thumb_256_url;
    if (!Array.isArray(where) || !/^https:\/\//.test(thumb || '') || !/^https:\/\//.test(small || '')) continue;
    const d = metres(where, place);
    const facing = p.computed_compass_angle ?? p.compass_angle;
    // A panorama looks every way; otherwise, how far off it points from the place.
    const off = p.is_pano || !Number.isFinite(facing) || d < 8 ? 0 : turn(facing, bearing(where, place));
    if (off > 75) continue;
    const years = Math.max(0, (now - (p.captured_at || 0)) / (365 * 86400000));
    scored.push({
      score: d + off * 0.6 + years * 12,
      where,
      photo: {
        id: String(p.id),
        thumb,
        small,
        at: p.captured_at || null,
        lat: where[1],
        lng: where[0],
        pano: !!p.is_pano,
        by: p.creator?.username || '',
      },
    });
  }
  scored.sort((a, b) => a.score - b.score);
  const out = [];
  for (const s of scored) {
    if (out.some((o) => metres(o.where, s.where) < 6)) continue;
    out.push(s);
    if (out.length >= MAX_PHOTOS) break;
  }
  return out.map((s) => s.photo);
}

export async function photosRoute(url, origin, env, reply, { fetchImpl = (...a) => fetch(...a) } = {}) {
  const token = env?.MAPILLARY_TOKEN;
  if (!token) return reply({ error: 'no key' }, origin, 503);
  const place = placeOf(url.searchParams);
  if (!place) return reply({ error: 'bad request' }, origin, 400);
  let res;
  try {
    res = await fetchImpl(photosUrl(place, token).href, { cf: { cacheTtl: 3600, cacheEverything: true } });
  } catch {
    return reply({ error: 'unavailable' }, origin, 502);
  }
  if (res.status === 401 || res.status === 403) return reply({ error: 'key refused' }, origin, 503);
  if (!res.ok) return reply({ error: 'unavailable' }, origin, 502);
  let json;
  try { json = await res.json(); } catch { return reply({ error: 'unavailable' }, origin, 502); }
  return reply({ photos: pickPhotos(json?.data, place) }, origin, 200, { 'cache-control': 'private, max-age=600' });
}

// Opening /photos?check=1 in a browser says whether the key works, and nothing more.
export async function photosCheck(env, { fetchImpl = (...a) => fetch(...a) } = {}) {
  const text = (body) => new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  if (!env?.MAPILLARY_TOKEN) return text('Photos: no Mapillary key yet. Add MAPILLARY_TOKEN as a secret.');
  // Merdeka Square, Kuala Lumpur: photographed often.
  const res = await fetchImpl(photosUrl([101.6935, 3.1478], env.MAPILLARY_TOKEN).href);
  if (res.status === 401 || res.status === 403) return text('Photos: Mapillary refused the key. Check it is the Client Token, starting MLY|.');
  if (!res.ok) return text('Photos: Mapillary did not answer properly. Try again in a minute.');
  const json = await res.json().catch(() => null);
  return text(`Photos: working. Merdeka Square has ${json?.data?.length ?? 0} photo(s) nearby.`);
}
