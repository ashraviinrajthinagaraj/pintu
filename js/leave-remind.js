// A reminder to leave: from the time you want to be somewhere, Pintu works out
// when to set off (leaveby.js); this asks Pintu's hub to send a notification
// then, so the phone needn't be open. Only the times are sent, never the place.
import { CommuteError, canNotify, pushSubscription } from './commute.js';
import { post } from './hub.js';
import { load, remove, save } from './store.js';

// The hub looks every five minutes, so it's asked for five minutes early:
// the reminder comes between then and the time to leave.
export const LEAVE_EARLY_MS = 5 * 60e3;
export const LEAVE_LEAST_MS = 10 * 60e3;   // sooner than this, there's no need

export function leaveRemindKept(now = Date.now()) {
  const kept = load('leaveRemind', null);
  return kept && kept.leave > now - 3600e3 ? kept : null;
}

export async function leaveOnServer(leave, arrive, lang, reg) {
  if (!canNotify() || !reg) throw new CommuteError('unsupported');
  const allowed = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (allowed !== 'granted') throw new CommuteError('denied');
  const sub = await pushSubscription(reg);
  const kept = load('leaveRemind', null);
  const at = Math.max(Date.now() + 60e3, leave - LEAVE_EARLY_MS);
  const r = await post('/leave/set', { id: kept?.id, key: kept?.key, sub: { endpoint: sub.endpoint }, at, arrive, lang });
  save('leaveRemind', { id: r.id, key: r.key, at: r.at, leave, arrive });
  return r;
}

export async function leaveOff() {
  const kept = load('leaveRemind', null);
  remove('leaveRemind');
  if (kept) await post('/leave/off', { id: kept.id, key: kept.key }).catch(() => {});
}
