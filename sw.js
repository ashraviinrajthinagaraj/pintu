// Keeps Pintu opening quickly, and with poor signal. The app's own files, kept
// when this version was installed, come straight from here: asking the site for
// each of 150 of them, one after another as they import each other, made every
// opening wait seconds on the network. A new version is a new worker (its
// VERSION changes), which keeps the new files before it takes over, so updates
// still arrive by themselves; the app opens itself again with them if you're
// only looking at the map (see watchUpdates in js/app.js). The data files,
// rebuilt each week without a new version, come from here at once and are
// checked with the site behind. Searches, routes and stops are never stored here.
const VERSION = 'pintu-0.10.87';
const SHELL = `${VERSION}-shell`;
const LIBS = `${VERSION}-libs`;
const TILES = 'pintu-tiles-1';
const VOICE = 'pintu-voice-2';   // recordings of spoken lines, kept by voice.js
const AREAS = 'pintu-areas-1';   // whole areas saved for no signal, by js/areas.js
const DATA = 'pintu-data-1';     // data/*.json, as last fetched
const MAX_TILES = 4000;   // room for a long trip's map, kept for when there's no signal

const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/car-gl.js', 'js/car-mesh.js', 'js/config.js', 'js/format.js', 'js/geo.js', 'js/guidance.js', 'js/i18n.js',
  'js/icons.js', 'js/instructions.js', 'js/lanes.js', 'js/location.js', 'js/map.js', 'js/motion.js', 'js/places.js',
  'js/prayer.js', 'js/routing.js', 'js/search.js', 'js/store.js', 'js/tiles.js', 'js/vehicle.js', 'js/characters.js', 'js/audio.js', 'js/cameras.js', 'js/delivery.js', 'js/junction.js', 'js/kinds.js', 'js/leaveby.js', 'js/nearby.js', 'js/parking.js', 'js/drive-watch.js', 'js/tolls.js', 'js/traffic.js', 'js/traffic-map.js', 'js/tomtom.js', 'js/offline.js', 'js/usage.js', 'js/report.js', 'js/fuel-price.js', 'js/voice-search.js', 'js/trips.js', 'js/battery.js', 'js/hub.js', 'js/road-reports.js', 'js/together.js', 'js/commute.js', 'js/native.js', 'js/along.js', 'js/toll-fares.js', 'js/car-art.js', 'js/road-features.js', 'js/rest-stop.js', 'js/tng.js', 'js/parking-timer.js', 'js/budi.js', 'js/car-care.js', 'js/worklog.js', 'js/marks.js', 'js/stop-learn.js', 'js/route-labels.js', 'js/states.js', 'js/along-data.js', 'js/turn-arrow.js', 'js/errands.js', 'js/drive-report.js', 'js/wildlife.js', 'js/crossings.js', 'js/ferries.js', 'js/transit.js', 'js/journeys.js', 'js/eco.js', 'js/leave-times.js', 'js/areas.js', 'js/photos.js', 'js/hike.js', 'js/terrain.js', 'js/compass.js', 'js/trails.js', 'js/gpx.js', 'js/storm.js', 'js/hikeshare.js', 'js/school.js', 'js/ride.js', 'js/departures.js', 'js/car.js', 'js/move.js', 'js/radar.js', 'js/halal.js', 'js/calm.js', 'js/wrapped.js', 'js/crash.js', 'js/kampung.js', 'js/dashcam.js', 'js/nearbus.js', 'js/shelter.js', 'js/sea.js', 'js/haze.js', 'js/grab.js', 'js/borders.js', 'js/roadtrip.js', 'js/sgcost.js', 'js/fillup.js', 'js/fx.js', 'js/halfway.js', 'js/hours.js', 'js/glare.js', 'js/hills.js', 'js/parkride.js', 'js/sights.js', 'js/holidays.js', 'js/notes.js', 'js/message.js', 'js/bends.js', 'js/roadlines.js', 'js/familiar.js', 'js/wash.js', 'js/roadways.js', 'js/corners.js', 'js/avoid.js', 'js/shade.js', 'js/rail.js', 'js/breakdown.js', 'js/quiz.js', 'js/tour.js', 'js/diary.js', 'js/sunset.js', 'js/profile.js', 'js/rnr.js', 'js/exits.js', 'js/dropoff.js', 'js/osmnote.js', 'js/marine.js', 'js/seasons.js', 'js/leave-remind.js', 'js/packing.js', 'js/lockturn.js', 'js/plates.js', 'js/sights-data.js', 'js/detour.js', 'js/drivethru-data.js', 'js/ask-ai.js', 'js/kept-area.js', 'js/abroad.js', 'js/thai.js', 'js/sides.js', 'js/holidays-abroad.js', 'js/countries.js', 'js/air-abroad.js', 'js/splash.js', 'js/food.js', 'js/phrases.js', 'js/trains.js', 'js/long-trip.js', 'js/landmarks.js', 'js/landmark-mesh.js',
  'js/cast/adik.js', 'js/cast/agent.js', 'js/cast/captain.js', 'js/cast/cikgu.js', 'js/cast/commentator.js', 'js/cast/makcik.js', 'js/cast/trailer.js', 'js/cast/uncle.js', 'js/links.js', 'js/malls.js', 'js/mall-data.js', 'js/limit-ahead.js', 'js/world.js', 'js/camera-law.js', 'js/pump-names.js', 'js/fuel-gaps.js', 'js/average-speed.js', 'js/emergency-world.js', 'js/road-rules.js', 'js/tolls-abroad.js', 'js/travel-advice.js', 'js/local-ways.js', 'js/embassy.js', 'js/zones.js', 'js/quakes.js', 'js/dust.js', 'js/alerts-world.js', 'js/romanize.js', 'js/pluscode.js', 'js/rides-world.js', 'js/bikes.js', 'js/pump-prices.js', 'js/carpark-live.js', 'js/back-to-route.js', 'js/offline-search.js', 'js/net.js', 'js/weather.js', 'js/vehicle-ui.js',
  'js/voice.js', 'data/states.json', 'data/along.json', 'data/wildlife.json', 'data/transit.json', 'data/countries/index.json',
  'fonts/Barlow-Medium.woff', 'fonts/Barlow-SemiBold.woff', 'fonts/Barlow-Bold.woff',
  'fonts/BarlowSemiCondensed-SemiBold.woff', 'fonts/BarlowSemiCondensed-Bold.woff',
  'fonts/BarlowSemiCondensed-ExtraBold.woff',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
];

const LANG_FILE = /\/js\/lang\/[a-z]{2}\.js$/;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    // The language in use (js/lang/) comes along to the new version too; the
    // others are never fetched.
    const langs = [];
    for (const name of await caches.keys()) {
      if (!name.endsWith('-shell')) continue;
      for (const r of await (await caches.open(name)).keys()) if (LANG_FILE.test(r.url)) langs.push(r.url);
    }
    const shell = await caches.open(SHELL);
    await shell.addAll([...new Set([...FILES, ...langs])].map((f) => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = new Set([SHELL, LIBS, TILES, VOICE, AREAS, DATA]);
    for (const name of await caches.keys()) if (!keep.has(name)) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function networkFirst(request) {
  const cache = await caches.open(SHELL);
  try {
    // Always checked with the site, so an update shows the next time Pintu opens
    // rather than when the browser's own copy happens to expire.
    const res = await fetch(request, { cache: 'no-cache' });
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    if (request.mode === 'navigate') {
      const page = await cache.match('index.html');
      if (page) return page;
    }
    throw err;
  }
}

// One of the files kept with this version: its name as listed in FILES, from
// where this worker lives; null for anything else.
const LISTED = new Set(FILES);
const HERE = new URL('./', self.location.href || `${self.location.origin}/`);
function listedAs(url) {
  if (!url.pathname.startsWith(HERE.pathname)) return null;
  const name = url.pathname.slice(HERE.pathname.length) || './';
  return LISTED.has(name) ? name : null;
}

// The copy kept with this version; the site only if it somehow isn't there.
async function kept(request, name) {
  const hit = await (await caches.open(SHELL)).match(new URL(name, HERE).href);
  return hit || networkFirst(request);
}

// What was last fetched, at once; the site asked behind it for next time.
async function keptThenChecked(request) {
  const cache = await caches.open(DATA);
  const fresh = fetch(request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  });
  const hit = (await cache.match(request, { ignoreSearch: true })) || (await caches.match(request, { ignoreSearch: true }));
  if (hit) {
    fresh.catch(() => {});
    return hit;
  }
  return fresh;
}

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    await cache.put(request, res.clone());
    if (cacheName === TILES) trim(cache);
  }
  return res;
}

// A piece of map from a saved area, under its address without OpenFreeMap's
// data date (as in js/areas.js), so it's still found after the date moves on.
const AREA_TILE = /^https:\/\/tiles\.openfreemap\.org\/planet\/[^/]+\/(\d+)\/(\d+)\/(\d+)\.pbf(?:\?.*)?$/;
async function tileOrArea(request) {
  const cache = await caches.open(TILES);
  const hit = await cache.match(request);
  if (hit) return hit;
  const m = AREA_TILE.exec(request.url);
  if (m) {
    const saved = await (await caches.open(AREAS)).match(`https://tiles.openfreemap.org/area/${m[1]}/${m[2]}/${m[3]}.pbf`);
    if (saved) return saved;
  }
  return cacheFirst(TILES, request);
}

let putsSinceTrim = 0;
async function trim(cache) {
  if (++putsSinceTrim < 100) return;
  putsSinceTrim = 0;
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_TILES))) await cache.delete(old);
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === location.origin) {
    const name = listedAs(url);
    // The countries' outlines (data/countries/) too, each square as it's first needed.
    if (/\/data\/(?:countries\/)?[^/]+\.json$/.test(url.pathname)) e.respondWith(keptThenChecked(request));
    else if (name) e.respondWith(kept(request, name));
    else if (LANG_FILE.test(url.pathname)) e.respondWith(kept(request, url.pathname.replace(/^.*\/(js\/lang\/)/, '$1')));
    else e.respondWith(networkFirst(request));
  } else if (/\/maplibre-gl@/.test(url.pathname)) {
    e.respondWith(cacheFirst(LIBS, request));
  } else if (url.hostname === 's3.amazonaws.com' && url.pathname.startsWith('/elevation-tiles-prod/terrarium/')) {
    // The ground's height, for hiking: from a saved hike when there is one.
    e.respondWith(caches.open(AREAS).then((c) => c.match(request.url)).then((hit) => hit || fetch(request)));
  } else if (url.hostname === 'tiles.openfreemap.org') {
    // Styles can change; tiles, fonts and sprites sit under versioned paths.
    if (url.pathname.startsWith('/styles/')) {
      e.respondWith(fetch(request).then(async (res) => {
        if (res.ok) (await caches.open(LIBS)).put(request, res.clone());
        return res;
      }).catch(async () => {
        const hit = await caches.match(request);
        if (hit) return hit;
        throw new Error('style unavailable');
      }));
    } else {
      e.respondWith(tileOrArea(request));
    }
  }
});

/* ---------- Morning alerts ---------- */

// The server's address, as in js/config.js. A notification carries nothing itself:
// the phone asks the server what to say, giving the address it was woken on.
const SERVER = 'https://pintu.ashraviinrajthinagaraj.workers.dev';
const OWN_HIKE = /^\.\/\?(hike|guard)=[a-z0-9]{10}$/;

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let msg = { title: 'Pintu', body: 'Buka Pintu untuk lihat perjalanan ke tempat kerja hari ini.', url: './?go=work', tag: 'commute' };
    try {
      const sub = await self.registration.pushManager.getSubscription();
      const res = await fetch(`${SERVER}/commute/message`, {
        method: 'POST',
        headers: { 'content-type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ endpoint: sub?.endpoint }),
      });
      if (res.ok) {
        const got = await res.json();
        if (typeof got.title === 'string') msg.title = got.title.slice(0, 80);
        if (typeof got.body === 'string') msg.body = got.body.slice(0, 200);
        // Only Pintu's own pages: a morning alert opens work, a parking one the car,
        // a hike someone shared, that hike, and a crash, where it was.
        if (got.url === './?go=car' || got.url === './?go=work' || OWN_HIKE.test(got.url)) msg.url = got.url;
        if (got.tag === 'parking' || got.tag === 'hike' || got.tag === 'guard') msg.tag = got.tag;
        // Someone who may have crashed: the notice stays until it's seen to.
        msg.urgent = got.urgent === true;
      }
    } catch { /* the plain message, then */ }
    await self.registration.showNotification(msg.title, {
      body: msg.body, icon: 'icons/icon-192.png', tag: msg.tag, renotify: true, data: { url: msg.url },
      ...(msg.urgent ? { requireInteraction: true, vibrate: [400, 200, 400, 200, 800] } : {}),
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Only ever Pintu's own page.
  const asked = e.notification.data?.url;
  const go = asked === './?go=car' || OWN_HIKE.test(asked || '') ? asked : './?go=work';
  const url = new URL(go, self.registration.scope).href;
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of open) {
      if (c.url.startsWith(self.registration.scope)) {
        await c.focus();
        return c.navigate?.(url);
      }
    }
    return self.clients.openWindow(url);
  })());
});
