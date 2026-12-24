// Everything Pintu depends on outside its own files lives here.
export const CONFIG = {
  version: '0.10.87',

  maplibre: {
    version: '5.24.0',
    // Tried in order, so one CDN being down doesn't take the map with it.
    cdns: ['https://cdn.jsdelivr.net/npm/maplibre-gl@', 'https://unpkg.com/maplibre-gl@'],
    rtlPlugin: 'https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js',
  },

  mapStyles: {
    day: 'https://tiles.openfreemap.org/styles/liberty',
    night: 'https://tiles.openfreemap.org/styles/dark',
  },

  // Both speak the same Valhalla format, so Pintu can move between them.
  // Stadia answers once this site's address is added to a free Stadia account;
  // until then it refuses and the FOSSGIS public server is used instead.
  routing: [
    { name: 'stadia', url: 'https://api.stadiamaps.com/route/v1', traceUrl: 'https://api.stadiamaps.com/trace_attributes/v1', matrixUrl: 'https://api.stadiamaps.com/matrix/v1', method: 'POST' },
    { name: 'fossgis', url: 'https://valhalla1.openstreetmap.de/route', traceUrl: 'https://valhalla1.openstreetmap.de/trace_attributes', matrixUrl: 'https://valhalla1.openstreetmap.de/sources_to_targets', locateUrl: 'https://valhalla1.openstreetmap.de/locate', method: 'GET' },
  ],

  search: {
    url: 'https://photon.komoot.io/api',
    reverseUrl: 'https://photon.komoot.io/reverse',
  },

  // Stops along the route come from OpenStreetMap through these, tried in order.
  // Pintu's small server, for jobs a web page can't do by itself. See server/worker.js.
  server: 'https://pintu.ashraviinrajthinagaraj.workers.dev',
  // Human-sounding voices through the server's /speak. Off: Google's free allowance ran
  // out within a drive, so every voice is the phone's own. See README.
  humanVoices: false,
  weather: {
    forecastUrl: 'https://api.open-meteo.com/v1/forecast',
    warningsUrl: 'https://api.data.gov.my/weather/warning',
    riversUrl: 'https://publicinfobanjir.water.gov.my/?lang=en',
    roadsUrl: 'https://bencana.jkr.gov.my/',
    // The government portal's check of the relief centres (PPS) open now, from JKM.
    ppsUrl: 'https://www.malaysia.gov.my/my/digital-services/semakan-pusat-pemindahan-sementara-pps-aktif',
    ppsUrlEn: 'https://www.malaysia.gov.my/en/digital-services/active-temporary-relief-center-check',
  },
  // The map's own tiles, for finding stops when the map hasn't said where it gets them.
  poiTiles: 'https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf',
  // Asked two at a time, and the first answer wins, so every one of these must
  // hold the whole world: a server with only part of it answers "nothing here"
  // fastest of all.
  overpass: [
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ],

  // JAKIM's prayer times, by zone worked out from where you are.
  solatUrl: 'https://api.waktusolat.app/v2/solat/gps',
  // Anywhere else (and if that's down): worked out for where you are, by the
  // method of the authority there.
  solatAbroadUrl: 'https://api.aladhan.com/v1/calendar',

  home: { center: [109.2, 4.0], zoom: 4.6 },

  // Sunset and sunrise are close to 7:15 all year in Malaysia.
  nightStartsAt: 19.25,
  nightEndsAt: 7.0,
};
