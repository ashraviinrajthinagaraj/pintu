// Where the copies kept with the app cover: Malaysia, Singapore and Brunei (see
// sights-data.js, drivethru-data.js, and abroad.js for anywhere else).
import { loadStates, stateAt } from './states.js';

// Singapore and Brunei, by their boxes; Malaysia by its states.
const BOXES = [[103.59, 1.13, 104.1, 1.48], [114.07, 3.99, 115.37, 5.06]];
const inBox = ([w, s, e, n], lng, lat) => lng >= w && lng <= e && lat >= s && lat <= n;
// Without the states to hand: roughly, Peninsular Malaysia and Malaysian Borneo.
const ROUGH = [[99.6, 1.2, 104.5, 6.5], [109.5, 0.85, 119.3, 7.4]];

// A test for whether a point is somewhere the kept copies cover: (lng, lat) => boolean.
export async function keptCover({ fetchImpl } = {}) {
  const states = await loadStates(fetchImpl ? { fetchImpl } : {}).catch(() => null);
  return (lng, lat) => BOXES.some((b) => inBox(b, lng, lat))
    || (states ? !!stateAt(states, lng, lat) : ROUGH.some((b) => inBox(b, lng, lat)));
}
