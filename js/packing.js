// What to take: a short list for a hike and for a beach, ticked off before you
// go and kept for the day. (A long drive home has its own, in the balik
// kampung planner; going abroad, the papers are on the border's row.)
export const PACKING = {
  hike: ['water', 'food', 'rain', 'torch', 'shoes', 'firstaid', 'whistle', 'power', 'trash'],
  beach: ['sun', 'hat', 'water', 'towel', 'clothes', 'bag', 'slippers'],
};

const today = (now) => new Date(now).toDateString();

// The ticks for this list today: an array of its items.
export function ticksFor(kept, kind, now = Date.now()) {
  return kept?.day === today(now) && kept.kind === kind && Array.isArray(kept.ticks) ? kept.ticks.filter((x) => PACKING[kind]?.includes(x)) : [];
}

export function withTick(kept, kind, item, on, now = Date.now()) {
  const ticks = ticksFor(kept, kind, now);
  return { day: today(now), kind, ticks: on ? [...new Set([...ticks, item])] : ticks.filter((x) => x !== item) };
}
