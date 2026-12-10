// A bike share scheme's live counts, for a phone whose web page isn't allowed to
// read the scheme's feed itself (it doesn't say web pages may). Only the sites
// in Pintu's own list of schemes are asked (gbfs/hosts.json on the gbfs branch,
// built each week by scripts/gbfs-data.mjs), so this can't reach anything else.
export const HOSTS_URL = 'https://raw.githubusercontent.com/ashraviinrajthinagaraj/pintu/gbfs/gbfs/hosts.json';
const HOSTS_MS = 6 * 3600000;
const MAX_BYTES = 6_000_000;
const AGENT = 'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)';

let hosts = null;
let hostsAt = 0;

async function allowedHosts(fetchImpl, now) {
  if (hosts && now - hostsAt < HOSTS_MS) return hosts;
  const res = await fetchImpl(HOSTS_URL, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!res.ok) throw new Error(`hosts ${res.status}`);
  hosts = new Set((await res.json()).hosts || []);
  hostsAt = now;
  return hosts;
}

// The feed asked for, if it's one this may fetch; else null.
export function gbfsAsk(params, list) {
  let u;
  try { u = new URL(String(params.get('u') || '')); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  return list.has(u.hostname) ? u : null;
}

export async function gbfsRoute(url, origin, reply, { fetchImpl = (...a) => fetch(...a), now = Date.now() } = {}) {
  let list;
  try { list = await allowedHosts(fetchImpl, now); } catch { return reply({ error: 'unavailable' }, origin, 502); }
  const u = gbfsAsk(url.searchParams, list);
  if (!u) return reply({ error: 'not allowed' }, origin, 403);
  try {
    const res = await fetchImpl(u.href, { headers: { 'user-agent': AGENT, accept: 'application/json' }, redirect: 'manual', cf: { cacheTtl: 30, cacheEverything: true } });
    if (!res.ok) return reply({ error: 'unavailable' }, origin, 502);
    const text = await res.text();
    if (text.length > MAX_BYTES) return reply({ error: 'too big' }, origin, 502);
    return new Response(text, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': origin, vary: 'Origin', 'cache-control': 'max-age=30' } });
  } catch {
    return reply({ error: 'unavailable' }, origin, 502);
  }
}

export const forgetHosts = () => { hosts = null; hostsAt = 0; };
