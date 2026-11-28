// Drive-thrus, kept with the app in data/drivethru.json (from OpenStreetMap,
// refreshed each week by scripts/drivethru-data.mjs): the map's tiles don't
// say which places have one, and the OpenStreetMap servers are often too busy
// to answer while you wait.

const URL_ = './data/drivethru.json';
const LONG = { n: 'node', w: 'way', r: 'relation' };

// As Nearby reads places: { id, name, kind, lat, lng, hours? }.
export function expandDriveThrus(json) {
  if (!Array.isArray(json?.places)) throw new Error('not drive-thru data');
  return json.places.map(([id, lat, lng, name, kind, hours]) => ({
    id: `${LONG[id[0]] || 'node'}/${id.slice(1)}`, name, kind, lat, lng, ...(hours ? { hours } : {}),
  }));
}

let loading = null;
export function loadDriveThrus({ fetchImpl = (...a) => fetch(...a) } = {}) {
  loading ||= fetchImpl(URL_)
    .then((res) => {
      if (!res.ok) throw new Error(`drive-thru data ${res.status}`);
      return res.json();
    })
    .then(expandDriveThrus)
    .catch((err) => { loading = null; throw err; });
  return loading;
}
export const forgetDriveThrus = () => { loading = null; };
