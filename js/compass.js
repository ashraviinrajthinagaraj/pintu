// Pointing the way back: which way the phone faces, from its compass, and
// where to point when you've walked somewhere and need to get back, along the
// way you came or straight to a place.
import { bearing, haversine } from './geo.js';

// The compass direction the top of the phone points, in degrees from north.
// Android's browser gives an absolute direction counting the other way round;
// an iPhone gives the heading itself. Null when the phone can't tell north.
export function headingFrom(e, screenAngle = 0) {
  if (Number.isFinite(e?.webkitCompassHeading)) return (e.webkitCompassHeading + screenAngle + 360) % 360;
  if (!e || !e.absolute || !Number.isFinite(e.alpha)) return null;
  return (((360 - e.alpha + screenAngle) % 360) + 360) % 360;
}

// An angle eased towards a new one the short way round, so the arrow doesn't
// shake with every twitch of the compass, nor spin the long way past north.
export function easeAngle(prev, next, k = 0.3) {
  if (prev == null) return next;
  const d = ((((next - prev) % 360) + 540) % 360) - 180;
  return (((prev + d * k) % 360) + 360) % 360;
}

// How far the arrow turns: from where you face to where you're going, -180 to 180.
export const turnTo = (heading, towards) => ((((towards - heading) % 360) + 540) % 360) - 180;

// The eight points of the compass, for saying a direction without a compass.
export const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const pointOf = (deg) => POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

// The way back along your own track: from the point on it nearest you, a few
// steps further back towards the start, so the arrow leads along the trail you
// walked rather than straight across. Off the track by more than `off` metres,
// back to the track first. Also how far it is, by the track, to the start.
export function backAlong(points, here, { lead = 25, off = 30 } = {}) {
  if (!Array.isArray(points) || !points.length || !here) return null;
  let nearest = 0, gap = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = haversine(points[i], here);
    if (d < gap) { gap = d; nearest = i; }
  }
  let along = 0;
  for (let k = nearest; k > 0; k--) along += haversine(points[k], points[k - 1]);
  if (gap > off) return { target: points[nearest], toTrack: true, gap, left: gap + along };
  let i = nearest, walked = 0;
  while (i > 0 && walked < lead) { walked += haversine(points[i], points[i - 1]); i--; }
  return { target: points[i], toTrack: false, gap, left: gap + along };
}

// Which way to point and how far, to a place or back along a track.
export function pointing(here, { place, track, mode = 'straight' }) {
  if (!here || !place) return null;
  const to = Array.isArray(place) ? place : [place.lng, place.lat];
  const back = mode === 'track' ? backAlong(track, here) : null;
  const target = back ? back.target : to;
  const straight = haversine(here, to);
  return {
    bearing: bearing(here, target),
    distance: back ? back.left : straight,
    straight,
    toTrack: !!back?.toTrack,
    gap: back?.gap ?? null,
    there: straight < 15,
  };
}

// The phone's compass, while something is pointing. An iPhone asks first,
// which has to come from a tap.
export class Compass {
  constructor(onHeading, { win = globalThis.window } = {}) {
    this.onHeading = onHeading;
    this.win = win;
    this.type = null;
    this.handler = (e) => {
      const h = headingFrom(e, win?.screen?.orientation?.angle || 0);
      if (h != null) this.onHeading(h);
    };
  }

  async start() {
    const win = this.win;
    if (!win || this.type) return !!this.type;
    // Some browsers answer "prompt" or nothing useful; only a plain no stops it.
    // Listening costs nothing, and a phone that won't say simply stays quiet.
    const ask = win.DeviceOrientationEvent?.requestPermission;
    if (typeof ask === 'function') {
      try { if ((await ask.call(win.DeviceOrientationEvent)) === 'denied') return false; } catch { /* listen anyway */ }
    }
    this.type = 'ondeviceorientationabsolute' in win ? 'deviceorientationabsolute' : 'deviceorientation';
    win.addEventListener(this.type, this.handler);
    return true;
  }

  stop() {
    if (this.type) this.win.removeEventListener(this.type, this.handler);
    this.type = null;
  }
}
