// The next turn on the lock screen: a quiet notification, changed as the turn
// and the distance to it change, and taken away at the end. In a browser it's
// the service worker's notification; in the Android app, a local one that
// stays (the app's web view has none of its own). Nothing is sent anywhere.

export const TURN_TAG = 'pintu-turn';
const APP_ID = 7041;
const EVERY_MS = 3000;

// The distance said as the notification shows it: to 50 m under a kilometre,
// to half a kilometre above, so it changes now and then, not with every step.
export const roughMetres = (m) => (m < 1000 ? Math.max(50, Math.round(m / 50) * 50) : Math.round(m / 500) * 500);

export class LockTurns {
  constructor({ reg, app } = {}) {
    this.reg = reg || null;     // a promise of the service worker registration
    this.app = app || null;     // the app's LocalNotifications plugin
    this.last = null;
    this.at = 0;
    this.ready = null;
  }

  async _appReady() {
    if (!this.ready) {
      this.ready = (async () => {
        try { await this.app.requestPermissions?.(); } catch { /* asked again next time */ }
        try { await this.app.createChannel?.({ id: 'turns', name: 'Pintu', importance: 2, vibration: false, sound: null }); } catch { /* the default channel then */ }
      })();
    }
    return this.ready;
  }

  // { title, body }: shown, or changed, if it's different; not more often than
  // every few seconds, the latest shown when the time comes.
  async show(next, now = Date.now()) {
    const key = `${next.title}|${next.body}`;
    if (key === this.last) return false;
    const wait = EVERY_MS - (now - this.at);
    if (wait > 0) {
      this.pending = next;
      if (!this.timer) this.timer = setTimeout(() => { this.timer = null; const p = this.pending; this.pending = null; if (p) this.show(p); }, wait);
      return false;
    }
    this.last = key;
    this.at = now;
    try {
      if (this.app) {
        await this._appReady();
        await this.app.schedule({ notifications: [{ id: APP_ID, title: next.title, body: next.body, ongoing: true, autoCancel: false, channelId: 'turns' }] });
        return true;
      }
      const reg = await this.reg;
      if (!reg?.showNotification || typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
      await reg.showNotification(next.title, { body: next.body, tag: TURN_TAG, silent: true, renotify: false, icon: 'icons/icon-192.png' });
      return true;
    } catch {
      return false;
    }
  }

  async clear() {
    clearTimeout(this.timer);
    this.timer = null;
    this.pending = null;
    this.last = null;
    this.at = 0;
    try {
      if (this.app) { await this.app.cancel({ notifications: [{ id: APP_ID }] }); return; }
      const reg = await this.reg;
      for (const n of (await reg?.getNotifications?.({ tag: TURN_TAG })) || []) n.close();
    } catch { /* nothing to take away */ }
  }
}
