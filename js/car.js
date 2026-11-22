// Pintu on a car's own screen, through Android Auto. The Android app shows this
// same page on the car's screen, map only, and draws the car's own cards for the
// next turn and the time you'll arrive: this page tells the app what goes on
// them, and the app tells this page what was chosen on the car's screen.
//
// The app's side is `PintuCarNative` (android-app/car/). It exists only on the
// car's screen; anywhere else this module does nothing.
//
// From here to the app: ready(), state(json), icon(key, png), places(json),
// results(json), speak(id, text, lang, rate, pitch), hush(), locate(on).
// From the app to here: pintuCar(kind, json), with kind one of fix, fixError,
// spoken, area, dark, and the commands (go, stop, mute, places, search, done).
import { carBridge, setCarPlugin } from './native.js';
import { roundDistance } from './format.js';

export const HEARTBEAT_MS = 4000;
export const CAR_GONE_MS = 15000;

// Valhalla's kinds of turn, as Android Auto's. Malaysia drives on the left, so
// roundabouts go round clockwise.
const KINDS = {
  1: 'depart', 2: 'depart', 3: 'depart',
  4: 'destination', 5: 'destination-right', 6: 'destination-left',
  7: 'name-change', 8: 'straight', 17: 'straight', 22: 'straight',
  9: 'slight-right', 10: 'right', 11: 'sharp-right',
  16: 'slight-left', 15: 'left', 14: 'sharp-left',
  12: 'uturn-right', 13: 'uturn-left',
  18: 'ramp-right', 19: 'ramp-left',
  20: 'exit-right', 21: 'exit-left',
  23: 'keep-right', 24: 'keep-left',
  25: 'merge', 37: 'merge-right', 38: 'merge-left',
  26: 'roundabout', 27: 'roundabout-exit',
  28: 'ferry', 29: 'ferry',
};
export const maneuverKind = (m) => KINDS[m?.type] || 'unknown';

// A distance as the car shows it: the same rounding as Pintu's own sign.
export function carDistance(metres) {
  const r = roundDistance(Math.max(0, metres || 0));
  if (r < 1000) return { m: Math.round(metres), value: r, unit: 'm' };
  const km = r / 1000;
  return { m: Math.round(metres), value: km < 10 ? Math.round(km * 10) / 10 : Math.round(km), unit: 'km' };
}

// One turn for the car's card: the kind of turn, its arrow, and the words. The
// card has room for little, so the road's name goes first, else where the exit
// goes, else what to do.
export function carStep(m, d, iconKey) {
  const road = d.road || d.ref || '';
  return {
    kind: maneuverKind(m),
    exit: m.type === 26 && m.roundabout_exit_count >= 1 ? m.roundabout_exit_count : 0,
    cue: road || d.toward || d.action,
    action: d.action,
    road,
    toward: d.toward || '',
    icon: iconKey,
  };
}

/* ---------- Talking to the app ---------- */

let sentJson = '';
let handler = () => {};
const iconsSent = new Set();
const iconsMaking = new Map();

export const onCarScreen = () => !!carBridge();

function call(name, ...args) {
  try { carBridge()?.[name]?.(...args); } catch { /* the car went away */ }
}

// What's on the car's cards: sent when it changes.
export function sendState(state) {
  const json = JSON.stringify(state);
  if (json === sentJson) return false;
  sentJson = json;
  call('state', json);
  return true;
}
export const forgetState = () => { sentJson = ''; };

export const sendPlaces = (list) => call('places', JSON.stringify(list));
export const sendResults = (list) => call('results', JSON.stringify(list));

// The turn's arrow, Pintu's own, as a picture for the car's card: made once.
export function sendIcon(key, svg, size = 192) {
  if (iconsSent.has(key) || iconsMaking.has(key) || typeof Image === 'undefined') return;
  // As a picture on its own, the drawing needs its namespace, a size, and white for "the text's colour".
  let white = svg.replaceAll('currentColor', '#FFFFFF').replace('width="100%" height="100%"', `width="${size}" height="${size}"`);
  if (!white.includes('xmlns=')) white = white.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  const img = new Image();
  const done = new Promise((resolve) => {
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const pad = size * 0.06;
        c.getContext('2d').drawImage(img, pad, pad, size - 2 * pad, size - 2 * pad);
        call('icon', key, c.toDataURL('image/png'));
        iconsSent.add(key);
      } catch { /* drawn next time */ }
      resolve();
    };
    img.onerror = () => resolve();
  });
  iconsMaking.set(key, done);
  done.finally(() => iconsMaking.delete(key));
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(white)}`;
}

/* ---------- Where you are and the voice, from the app ---------- */

// Shaped like the Android app's location plugin, so the GPS needn't know the difference.
const watchers = new Map();
let watchSeq = 0;
const location = {
  addWatcher(options, callback) {
    const id = `car${++watchSeq}`;
    watchers.set(id, callback);
    call('locate', true);
    return Promise.resolve(id);
  },
  removeWatcher({ id }) {
    watchers.delete(id);
    if (!watchers.size) call('locate', false);
    return Promise.resolve();
  },
};

// Shaped like the Android app's voice plugin: speak() ends when it's been said.
const saying = new Map();
let speakSeq = 0;
function said(id) {
  const done = saying.get(id);
  saying.delete(id);
  done?.();
}
const tts = {
  speak({ text, lang = 'ms-MY', rate = 1, pitch = 1 }) {
    const id = `s${++speakSeq}`;
    return new Promise((resolve) => {
      // Never left waiting if the app doesn't answer.
      const timer = setTimeout(() => said(id), 30000);
      saying.set(id, () => { clearTimeout(timer); resolve(); });
      call('speak', id, String(text || ''), lang, Number(rate) || 1, Number(pitch) || 1);
    });
  },
  stop() {
    call('hush');
    for (const id of [...saying.keys()]) said(id);
    return Promise.resolve();
  },
};

/* ---------- From the app ---------- */

function receive(kind, data) {
  if (kind === 'fix') {
    for (const cb of watchers.values()) cb(data, null);
    return;
  }
  if (kind === 'fixError') {
    for (const cb of watchers.values()) cb(null, data || { code: 'UNKNOWN' });
    return;
  }
  if (kind === 'spoken') {
    said(data?.id);
    return;
  }
  handler(kind, data || {});
}

// Starts car mode: the app's location and voice, and `onCommand` for the rest.
export function startCar(onCommand) {
  if (!onCarScreen()) return false;
  handler = onCommand;
  setCarPlugin('BackgroundGeolocation', location);
  setCarPlugin('TextToSpeech', tts);
  globalThis.pintuCar = (kind, json) => {
    let data = json;
    if (typeof json === 'string') {
      try { data = JSON.parse(json); } catch { data = {}; }
    }
    receive(kind, data);
  };
  call('ready');
  return true;
}

// The car screen's turn, while it lasts: the phone's own Pintu steps aside.
export function carSeenAt(raw) {
  const at = Number(raw);
  return Number.isFinite(at) ? at : 0;
}
export const carActive = (at, now = Date.now()) => at > 0 && now - at < CAR_GONE_MS && at <= now + 60000;
