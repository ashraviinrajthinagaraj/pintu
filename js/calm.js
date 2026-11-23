// New-driver mode: for someone on a P licence, or anyone who'd rather not be
// rushed. Routes with fewer hard moments, directions said earlier and once more
// on the way, and a word of what to do at the ones that catch new drivers out.
//
// Malaysia drives on the left, so a right turn crosses the oncoming traffic and
// a U-turn crosses it and comes back: those are the hardest. Then merging onto a
// fast road, and roundabouts. Any other turn or exit is a small moment of its own.

// Valhalla adds this many seconds for each change of road, against its usual 5,
// so it prefers a way that stays on the same road for longer: fewer turns.
export const CALM_PENALTY = 30;

// Valhalla's manoeuvre types, sorted by what they ask of you.
const KIND = {
  10: 'right', 11: 'right',
  12: 'uturn', 13: 'uturn',
  25: 'merge', 37: 'merge', 38: 'merge',
  26: 'roundabout',
  9: 'turn', 14: 'turn', 15: 'turn', 16: 'turn',
  17: 'ramp', 18: 'ramp', 19: 'ramp', 20: 'ramp', 21: 'ramp',
  22: 'fork', 23: 'fork', 24: 'fork',
};
const WEIGHT = { right: 3, uturn: 4, merge: 2, roundabout: 1.5, ramp: 1, turn: 0.5, fork: 0.5 };

export const kindOfTurn = (m) => (m?.isStop ? null : KIND[m?.type] || null);

// How hard a route is to drive for someone new: a score, and the counts behind it.
export function hardMoments(route) {
  const out = { score: 0, right: 0, uturn: 0, merge: 0, roundabout: 0 };
  for (const m of route?.maneuvers || []) {
    const kind = kindOfTurn(m);
    if (!kind) continue;
    out.score += WEIGHT[kind];
    if (kind in out) out[kind]++;
  }
  return out;
}

// The calmest of the routes on offer, when it's clearly calmer than the quickest
// and not much slower: its index, and how many fewer right turns, U-turns and
// merges it has. Null when the quickest is already as calm as any.
export function calmest(routes, timeOf = (r) => r.time) {
  if (!routes?.length) return null;
  let quick = 0;
  routes.forEach((r, i) => { if (timeOf(r) < timeOf(routes[quick])) quick = i; });
  const hard = routes.map(hardMoments);
  let best = quick;
  routes.forEach((r, i) => {
    const slower = timeOf(r) - timeOf(routes[quick]);
    if (slower > Math.min(12 * 60, timeOf(routes[quick]) * 0.25)) return;
    if (hard[i].score < hard[best].score) best = i;
  });
  if (best === quick) return { index: quick, quickest: true, hard };
  const saved = hard[quick].score - hard[best].score;
  if (saved < 2 || saved < hard[quick].score * 0.2) return { index: quick, quickest: true, hard };
  return {
    index: best,
    quickest: false,
    hard,
    fewer: {
      right: Math.max(0, hard[quick].right - hard[best].right),
      uturn: Math.max(0, hard[quick].uturn - hard[best].uturn),
      merge: Math.max(0, hard[quick].merge - hard[best].merge),
    },
    slower: timeOf(routes[best]) - timeOf(routes[quick]),
  };
}

// A word after the direction, at the moments that need one. `kind` is the
// prompt's (far, now...), `m` the manoeuvre. Lane advice from the map, when
// there is some, says it better, so the lane words give way to it.
export function tipFor(kind, m) {
  const turn = kindOfTurn(m);
  if (!turn) return null;
  if (kind === 'far') {
    if (turn === 'right' || turn === 'uturn') return 'laneRight';
    if ((turn === 'ramp' || turn === 'fork') && [18, 20, 23].includes(m.type)) return 'laneRight';
    if ((turn === 'ramp' || turn === 'fork') && [19, 21, 24].includes(m.type)) return 'laneLeft';
    if (turn === 'roundabout') return 'giveWay';
    return null;
  }
  if (kind === 'now') {
    if (turn === 'right' || turn === 'uturn') return 'oncoming';
    if (turn === 'merge') return 'mirror';
  }
  return null;
}

export const LANE_TIPS = new Set(['laneRight', 'laneLeft']);
