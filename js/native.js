// When Pintu runs inside its Android app (android-app/), the app's own parts
// take over where a web page can't: location and voice that carry on with the
// screen off or another app in front, and keeping the screen awake. In a
// browser none of this exists and Pintu works as it always has.
const cap = () => globalThis.Capacitor || null;

export const inApp = () => !!cap()?.isNativePlatform?.();

// On a car's screen (Android Auto), the app's car part gives location and the
// voice instead, through its own bridge (see car.js).
export const carBridge = () => globalThis.PintuCarNative || null;
const carPlugins = {};
export function setCarPlugin(name, plugin) { carPlugins[name] = plugin; }

export function nativePlugin(name) {
  if (carBridge()) return carPlugins[name] || null;
  const c = cap();
  if (!c?.isNativePlatform?.()) return null;
  if (c.isPluginAvailable && !c.isPluginAvailable(name)) return null;
  return c.Plugins?.[name] || (c.registerPlugin ? c.registerPlugin(name) : null);
}

// The app's location, as a browser would give it, so the rest of Pintu needn't know.
export function asPosition(loc) {
  return {
    coords: {
      latitude: loc.latitude,
      longitude: loc.longitude,
      accuracy: loc.accuracy ?? 30,
      speed: loc.speed ?? null,
      heading: loc.bearing ?? null,
      altitude: loc.altitude ?? null,
      altitudeAccuracy: loc.altitudeAccuracy ?? null,
    },
    timestamp: loc.time || Date.now(),
  };
}
