// Where the copies kept with the app cover: Malaysia, Singapore and Brunei (see
// sights-data.js, drivethru-data.js, and abroad.js for anywhere else).
import { loadStates, stateAt } from './states.js';

// Singapore and Brunei, by their boxes; Malaysia by its states.
const BOXES = [[103.59, 1.13, 104.1, 1.48], [114.07, 3.99, 115.37, 5.06]];
const inBox = ([w, s, e, n], lng, lat) => lng >= w && lng <= e && lat >= s && lat <= n;
// Without the states to hand: roughly, Peninsular Malaysia and Malaysian Borneo.
const ROUGH = [[99.6, 1.2, 104.5, 6.5], [109.5, 0.85, 119.3, 7.4]];

// Within about 6 km counts: a road along the coast, over a bridge (the states
// end at the shore), or just over the border.
const NEAR = 0.06;
const AROUND = [[NEAR, 0], [-NEAR, 0], [0, NEAR], [0, -NEAR]];

// A test for whether a point is somewhere the kept copies cover: (lng, lat) =>
// boolean. Its `inside` is the same without the 6 km to spare: for a place, not
// the road.
export async function keptCover({ fetchImpl } = {}) {
  const states = await loadStates(fetchImpl ? { fetchImpl } : {}).catch(() => null);
  const inside = (lng, lat) => BOXES.some((b) => inBox(b, lng, lat))
    || (states ? !!stateAt(states, lng, lat) : ROUGH.some((b) => inBox(b, lng, lat)));
  const covered = (lng, lat) => inside(lng, lat) || AROUND.some(([dx, dy]) => inside(lng + dx, lat + dy));
  covered.inside = inside;
  return covered;
}

// Which of the three a point is in: 'SG', 'BN' or 'MY' (by its states), or
// null: somewhere else, or Malaysia's states can't be had to tell.
// Malaysia's states first: Johor Bahru and Limbang are inside the other two's boxes.
export async function homeCountryAt(lng, lat, { fetchImpl } = {}) {
  const states = await loadStates(fetchImpl ? { fetchImpl } : {}).catch(() => null);
  if (!states) return null;
  if (stateAt(states, lng, lat)) return 'MY';
  if (inBox(BOXES[0], lng, lat)) return 'SG';
  if (inBox(BOXES[1], lng, lat)) return 'BN';
  return null;
}
