// The best time to leave on a long drive: how long it takes leaving at each hour
// of a day, from how traffic usually is then (TomTom's own records of every road,
// hour by hour, asked through Pintu's server). For balik kampung, a choice
// between tonight, dawn or after lunch.

export const MIN_TRIP_S = 30 * 60;   // shorter drives barely change with the hour
export const COUNT = 8;              // one TomTom request each

// The departure times worth comparing on a day: today, each hour from the next
// one; another day, every two hours from 6 in the morning to 8 at night.
export function departures(now, day = 0) {
  const out = [];
  const start = new Date(now);
  if (day === 0) {
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 1);
    for (let i = 0; i < COUNT; i++) out.push(new Date(start.getTime() + i * 3600000));
  } else {
    start.setDate(start.getDate() + day);
    start.setHours(6, 0, 0, 0);
    for (let i = 0; i < COUNT; i++) out.push(new Date(start.getTime() + i * 2 * 3600000));
  }
  return out;
}

// How long the drive takes leaving at each time: [{ at, seconds }], seconds null
// where TomTom gave no answer. Two at a time, so it's quick but not a flood.
export async function leaveTimes(times, ask, { signal, together = 2 } = {}) {
  const out = times.map((at) => ({ at, seconds: null }));
  let next = 0;
  let failed = 0;
  let firstError = null;
  const worker = async () => {
    while (next < times.length) {
      const i = next++;
      if (signal?.aborted) return;
      try {
        const travel = await ask(times[i]);
        if (Number.isFinite(travel) && travel > 0) out[i].seconds = Math.round(travel);
      } catch (err) {
        failed++;
        firstError ??= err;
        // Out of requests for today, or no traffic key: no point asking the rest.
        if (err?.kind === 'daily limit' || err?.status === 503 || err?.status === 429) next = times.length;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(together, times.length) }, worker));
  if (out.every((r) => r.seconds == null) && failed) throw firstError;
  return out;
}

// The quickest of them (the earliest, if two are as quick), and the spread
// between quickest and slowest.
export function quickest(results) {
  let best = -1, worst = -1;
  results.forEach((r, i) => {
    if (r.seconds == null) return;
    if (best < 0 || r.seconds < results[best].seconds) best = i;
    if (worst < 0 || r.seconds > results[worst].seconds) worst = i;
  });
  if (best < 0) return null;
  return { index: best, spread: results[worst].seconds - results[best].seconds };
}

// Each bar's height, as a share: the quickest a quarter of the way up, the
// slowest all the way, so the hours that differ by a few minutes still look it.
export function barHeights(results) {
  const known = results.filter((r) => r.seconds != null).map((r) => r.seconds);
  if (!known.length) return results.map(() => 0);
  const lo = Math.min(...known), hi = Math.max(...known);
  return results.map((r) => (r.seconds == null ? 0 : hi === lo ? 0.6 : 0.25 + (0.75 * (r.seconds - lo)) / (hi - lo)));
}
