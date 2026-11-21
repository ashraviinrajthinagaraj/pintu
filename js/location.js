import { bearing, haversine } from './geo.js';
import { asPosition } from './native.js';

// A fix arrives a little after it was taken. Knowing how much lets the arrow
// show where you are now rather than where you were. A phone whose clock
// disagrees with the GPS by more than this is simply not corrected.
export const MAX_LAG_MS = 1000;
const TRUST_LAG_MS = 2500;

// The phone's GPS. Fills in speed and heading when the phone doesn't report them.
export class Gps {
  constructor(onFix, onError) {
    this.onFix = onFix;
    this.onError = onError;
    this.watch = null;
    this.prev = null;
    this.heading = null;
    this.bg = null;        // the Android app's location, which carries on with the screen off
    this.bgId = null;
  }

  get running() { return this.watch != null; }

  // In the Android app, a drive uses the app's own location, shown by a
  // notification, so guidance doesn't stop when the screen does. Null goes back.
  useBackground(plugin, message) {
    if ((this.bg?.plugin || null) === (plugin || null)) return;
    const was = this.running;
    this.stop();
    this.bg = plugin ? { plugin, message } : null;
    if (was || plugin) this.start();
  }

  start() {
    if (this.watch != null) return;
    if (this.bg) {
      const { plugin, message } = this.bg;
      const mine = {};
      this.watch = mine;
      Promise.resolve(plugin.addWatcher(
        { backgroundMessage: message, backgroundTitle: 'Pintu', requestPermissions: true, stale: false, distanceFilter: 0 },
        (loc, err) => {
          if (this.watch !== mine) return;
          if (err) { this.onError({ code: err.code === 'NOT_AUTHORIZED' ? 1 : 2 }); return; }
          if (loc) this._handle(asPosition(loc));
        },
      )).then((id) => {
        if (this.watch === mine) this.bgId = id;
        else plugin.removeWatcher({ id }).catch?.(() => {});
      }).catch(() => {
        // The app's location wouldn't start: the browser's will do.
        if (this.watch !== mine) return;
        this.watch = null;
        this.bg = null;
        this.start();
      });
      return;
    }
    if (!('geolocation' in navigator)) { this.onError({ code: 2 }); return; }
    this.watch = navigator.geolocation.watchPosition(
      (pos) => this._handle(pos),
      (err) => this.onError(err),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
    );
  }

  stop() {
    if (this.bg && this.watch != null) {
      if (this.bgId != null) Promise.resolve(this.bg.plugin.removeWatcher({ id: this.bgId })).catch(() => {});
      this.bgId = null;
      this.watch = null;
      return;
    }
    if (this.watch != null) navigator.geolocation.clearWatch(this.watch);
    this.watch = null;
  }

  // Phones can quietly end a watch while the app is in the background.
  restart() { this.stop(); this.start(); }

  _handle(pos) {
    const c = pos.coords;
    const fix = {
      lng: c.longitude,
      lat: c.latitude,
      accuracy: c.accuracy,
      speed: c.speed != null && c.speed >= 0 ? c.speed : null,
      heading: c.heading != null && !Number.isNaN(c.heading) ? c.heading : null,
      // Height from the GPS, when the phone gives one: rough, but there with no signal.
      altitude: Number.isFinite(c.altitude) ? c.altitude : null,
      altitudeAccuracy: Number.isFinite(c.altitudeAccuracy) ? c.altitudeAccuracy : null,
      time: pos.timestamp || Date.now(),
    };
    if (this.prev) {
      const p = [this.prev.lng, this.prev.lat], q = [fix.lng, fix.lat];
      const moved = haversine(p, q);
      const dt = (fix.time - this.prev.time) / 1000;
      if (fix.speed == null && dt > 0) fix.speed = moved / dt;
      if (fix.heading == null && moved > 5) fix.heading = bearing(p, q);
    }
    if (fix.heading != null && (fix.speed ?? 0) > 1) this.heading = fix.heading;
    if (fix.heading == null || (fix.speed ?? 0) <= 1) fix.heading = this.heading;
    const late = Date.now() - fix.time;
    fix.lag = late > 0 && late < TRUST_LAG_MS ? Math.min(late, MAX_LAG_MS) : 0;
    this.prev = fix;
    this.onFix(fix);
  }
}

// Drives a route without moving, so the whole trip can be tried from the sofa.
// It can run faster, pause, and be moved to any point along the way.
export class SimulatedDrive {
  constructor(route, onFix, { factor = 4, intervalMs = 250, startAt = 0 } = {}) {
    this.route = route;
    this.onFix = onFix;
    this.factor = factor;
    this.intervalMs = intervalMs;
    this.s = startAt;
    this.t = Date.now();
    this.timer = null;
    this.paused = false;
    this.held = false;     // a finger is on the trip line
  }

  start() {
    this._tick();
    this.timer = setInterval(() => this._tick(), this.intervalMs);
  }

  stop() { clearInterval(this.timer); this.timer = null; }

  setFactor(factor) { this.factor = factor; }

  // A new route, from where the car is now.
  setRoute(route, startAt = 0) {
    this.route = route;
    this.s = startAt;
  }

  // Stops the car where it appears to be, which can be a little short of the
  // next position this was about to report.
  pause(atS = this.s) {
    this.paused = true;
    this.s = Math.min(this.s, atS);
    this._report();
  }

  resume() { this.paused = false; }

  seek(s) {
    this.s = Math.max(0, Math.min(this.route.length, s));
    this._report();
    if (!this.timer && this.s < this.route.length) this.timer = setInterval(() => this._tick(), this.intervalMs);
  }

  // How fast the road is here, paused or not.
  get roadSpeed() { return this._speedAt(this.s); }

  _speedAt(s) {
    const { maneuvers } = this.route;
    let m = maneuvers[0];
    for (const x of maneuvers) { if (x.beginDist <= s) m = x; else break; }
    return m.time > 0 && m.length > 0 ? (m.length * 1000) / m.time : 12;
  }

  _report() {
    const { coords, cum } = this.route;
    const moving = !this.paused && !this.held;
    const v = this._speedAt(this.s);
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] <= this.s) i++;
    const span = cum[i + 1] - cum[i] || 1;
    const t = Math.min(1, (this.s - cum[i]) / span);
    this.onFix({
      lng: coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t,
      lat: coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t,
      accuracy: 8,
      speed: moving ? v : 0,
      motionSpeed: moving ? v * this.factor : 0,
      heading: bearing(coords[i], coords[i + 1]),
      time: this.t,
    });
    return v;
  }

  _tick() {
    if (this.paused || this.held) return;
    // The clock runs as fast as the car does, so guidance sees a normal drive.
    this.t += this.intervalMs * this.factor;
    const v = this._report();
    if (this.s >= this.route.length) { this.stop(); return; }
    this.s = Math.min(this.route.length, this.s + v * this.factor * (this.intervalMs / 1000));
  }
}
