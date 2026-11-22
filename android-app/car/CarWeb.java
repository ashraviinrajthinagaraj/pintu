package io.github.ashraviinrajthinagaraj.pintu.car;

import android.Manifest;
import android.app.Presentation;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.ContextThemeWrapper;
import android.view.Surface;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.car.app.CarContext;
import androidx.car.app.SurfaceCallback;
import androidx.car.app.SurfaceContainer;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Pintu's own page, drawing the map on the car's screen. It runs in a WebView
 * shown on a display made from the car's surface, and talks to the app through
 * {@code PintuCarNative} (see js/car.js): it says what goes on the car's cards,
 * and asks for the car's location and voice. The page outlives the surface: when
 * another app is in front on the car's screen, guidance and the voice carry on.
 */
public final class CarWeb implements SurfaceCallback {
    public static final String URL = "https://ashraviinrajthinagaraj.github.io/pintu/";
    private static final String HOST = "ashraviinrajthinagaraj.github.io";
    private static final long KEEP_AWAKE_MS = 10_000;

    /** Told when the page says something. Called on the main thread. */
    public interface Listener {
        default void onState(JSONObject state) {}
        default void onPlaces(JSONArray list) {}
        default void onResults(JSONArray list) {}
        default void onIcon(String key) {}
    }

    private final CarContext car;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Listener> listeners = new CopyOnWriteArrayList<>();
    private final Map<String, Bitmap> icons = new HashMap<>();
    private final List<String> waiting = new ArrayList<>();
    private final Set<String> speaking = new HashSet<>();

    private VirtualDisplay display;
    private Presentation presentation;
    private WebView web;
    private boolean ready;
    private boolean gone;
    private JSONObject state = new JSONObject();
    private int width;
    private int height;
    private int dpi;
    private Rect visible;
    private boolean dark;

    private TextToSpeech tts;
    private boolean ttsReady;
    private AudioManager audio;
    private AudioFocusRequest focus;
    private final AudioAttributes speech = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();

    private final Runnable awake = this::keepAwake;

    private LocationManager locations;
    private LocationListener locating;
    private boolean wantLocation;
    private long gpsAt;

    public CarWeb(@NonNull CarContext car) {
        this.car = car;
        audio = car.getSystemService(AudioManager.class);
        tts = new TextToSpeech(car.getApplicationContext(), status -> main.post(() -> {
            ttsReady = status == TextToSpeech.SUCCESS && !gone;
            if (!ttsReady) return;
            tts.setAudioAttributes(speech);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { main.post(() -> said(id)); }
                @Override @SuppressWarnings("deprecation") public void onError(String id) { main.post(() -> said(id)); }
                @Override public void onStop(String id, boolean interrupted) { main.post(() -> said(id)); }
            });
        }));
        main.postDelayed(awake, KEEP_AWAKE_MS);
    }

    public void addListener(Listener l) { listeners.add(l); }
    public void removeListener(Listener l) { listeners.remove(l); }

    /** What the page last said goes on the car's cards. */
    @NonNull public JSONObject state() { return state; }

    @Nullable public Bitmap icon(String key) { return key == null ? null : icons.get(key); }

    public String lang() { return state.optString("lang", "ms"); }

    /* ---------- The car's surface ---------- */

    @Override
    public void onSurfaceAvailable(@NonNull SurfaceContainer container) {
        Surface surface = container.getSurface();
        if (surface == null || gone) return;
        int w = container.getWidth();
        int h = container.getHeight();
        int dpi = container.getDpi();
        if (display == null) {
            DisplayManager displays = car.getSystemService(DisplayManager.class);
            display = displays.createVirtualDisplay("Pintu", w, h, dpi, surface, 0);
            // The page lives as long as the time in the car; the window showing it
            // can come and go with the car's screen.
            Context onCar = new ContextThemeWrapper(car.createDisplayContext(display.getDisplay()), android.R.style.Theme_DeviceDefault_NoActionBar);
            web = makeWebView(onCar);
            web.loadUrl(URL);
        } else {
            if (w != width || h != height || dpi != this.dpi) display.resize(w, h, dpi);
            display.setSurface(surface);
        }
        width = w;
        height = h;
        this.dpi = dpi;
        show();
        sendArea();
        keepAwake();
    }

    // A presentation closes itself when its display changes size: then a new one
    // shows the same page.
    private void show() {
        if (presentation != null && presentation.isShowing()) return;
        ViewParent parent = web.getParent();
        if (parent instanceof ViewGroup) ((ViewGroup) parent).removeView(web);
        try {
            presentation = new Presentation(car, display.getDisplay());
            presentation.setContentView(web);
            presentation.show();
        } catch (RuntimeException e) {
            // The car's display went away meanwhile: shown again with the next surface.
            presentation = null;
        }
    }

    @Override
    public void onSurfaceDestroyed(@NonNull SurfaceContainer container) {
        // The page carries on, drawing nowhere, until the surface comes back.
        if (display != null) display.setSurface(null);
    }

    @Override
    public void onVisibleAreaChanged(@NonNull Rect area) {
        visible = new Rect(area);
        sendArea();
    }

    @Override
    public void onStableAreaChanged(@NonNull Rect area) {
        // The visible area is what the map is fitted to.
    }

    public void setDark(boolean on) {
        dark = on;
        send("dark", one("on", on));
    }

    private void sendArea() {
        if (width <= 0 || height <= 0) return;
        Rect r = visible != null && !visible.isEmpty() ? visible : new Rect(0, 0, width, height);
        try {
            JSONObject a = new JSONObject();
            a.put("left", r.left);
            a.put("top", r.top);
            a.put("right", r.right);
            a.put("bottom", r.bottom);
            a.put("width", width);
            a.put("height", height);
            send("area", a);
        } catch (JSONException ignored) {
            // Numbers always go in.
        }
    }

    private WebView makeWebView(Context context) {
        WebView v = new WebView(context);
        WebSettings s = v.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setGeolocationEnabled(false);
        s.setUserAgentString(s.getUserAgentString() + " PintuCar/1");
        v.setBackgroundColor(0xFF0E1416);
        v.addJavascriptInterface(new Bridge(), "PintuCarNative");
        v.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Only Pintu's own page here: anything else stays out.
                return !HOST.equals(request.getUrl().getHost());
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                ready = false;
            }
        });
        return v;
    }

    // A WebView's timers can be paused for the whole app when the phone's own
    // Pintu goes to the background: the car's page keeps going regardless.
    private void keepAwake() {
        if (gone) return;
        if (web != null) {
            web.resumeTimers();
            web.onResume();
        }
        main.removeCallbacks(awake);
        main.postDelayed(awake, KEEP_AWAKE_MS);
    }

    /* ---------- To the page ---------- */

    /** Something chosen on the car's screen, for the page: go, stop, mute, places, search. */
    public void command(String kind, @Nullable JSONObject data) {
        send(kind, data);
    }

    private void send(String kind, @Nullable JSONObject data) {
        String js = "window.pintuCar&&window.pintuCar(" + JSONObject.quote(kind) + ","
                + JSONObject.quote(data == null ? "{}" : data.toString()) + ")";
        if (web == null || !ready) {
            // Where you are is only worth having fresh; the rest waits for the page.
            if (!"fix".equals(kind) && !"area".equals(kind) && !"dark".equals(kind)) waiting.add(js);
            return;
        }
        web.evaluateJavascript(js, null);
    }

    private void onReady() {
        ready = true;
        sendArea();
        send("dark", one("on", dark));
        List<String> queued = new ArrayList<>(waiting);
        waiting.clear();
        for (String js : queued) web.evaluateJavascript(js, null);
    }

    static JSONObject one(String key, Object value) {
        JSONObject o = new JSONObject();
        try {
            o.put(key, value);
        } catch (JSONException ignored) {
            // A plain key and value always go in.
        }
        return o;
    }

    /* ---------- From the page ---------- */

    private final class Bridge {
        @JavascriptInterface
        public void ready() { main.post(CarWeb.this::onReady); }

        @JavascriptInterface
        public void state(String json) {
            main.post(() -> {
                try {
                    state = new JSONObject(json);
                } catch (JSONException e) {
                    return;
                }
                for (Listener l : listeners) l.onState(state);
            });
        }

        @JavascriptInterface
        public void icon(String key, String dataUrl) {
            Bitmap b = decode(dataUrl);
            if (b == null || key == null) return;
            main.post(() -> {
                icons.put(key, b);
                for (Listener l : listeners) l.onIcon(key);
            });
        }

        @JavascriptInterface
        public void places(String json) {
            JSONArray list = array(json);
            main.post(() -> { for (Listener l : listeners) l.onPlaces(list); });
        }

        @JavascriptInterface
        public void results(String json) {
            JSONArray list = array(json);
            main.post(() -> { for (Listener l : listeners) l.onResults(list); });
        }

        @JavascriptInterface
        public void speak(String id, String text, String lang, float rate, float pitch) {
            main.post(() -> say(id, text, lang, rate, pitch));
        }

        @JavascriptInterface
        public void hush() { main.post(CarWeb.this::hushNow); }

        @JavascriptInterface
        public void locate(boolean on) { main.post(() -> setLocating(on)); }
    }

    private static JSONArray array(String json) {
        try {
            return new JSONArray(json);
        } catch (JSONException | NullPointerException e) {
            return new JSONArray();
        }
    }

    @Nullable
    private static Bitmap decode(String dataUrl) {
        if (dataUrl == null) return null;
        int comma = dataUrl.indexOf(',');
        if (comma < 0 || dataUrl.length() > 400_000) return null;
        try {
            byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /* ---------- The voice, through the car's speakers ---------- */

    private void say(String id, String text, String lang, float rate, float pitch) {
        if (!ttsReady || text == null || text.trim().isEmpty()) {
            send("spoken", one("id", id));
            return;
        }
        Locale want = Locale.forLanguageTag(lang == null ? "ms-MY" : lang);
        int got = tts.setLanguage(want);
        // Malay if the phone has it; Indonesian reads Malay far better than English does.
        if (got < TextToSpeech.LANG_AVAILABLE && "ms".equals(want.getLanguage())) {
            tts.setLanguage(Locale.forLanguageTag("id-ID"));
        }
        tts.setSpeechRate(rate > 0 ? rate : 1f);
        tts.setPitch(pitch > 0 ? pitch : 1f);
        takeFocus();
        speaking.add(id);
        Bundle params = new Bundle();
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, id);
    }

    private void said(String id) {
        if (!speaking.remove(id)) return;
        send("spoken", one("id", id));
        if (speaking.isEmpty()) main.postDelayed(this::giveFocus, 400);
    }

    private void hushNow() {
        if (ttsReady) tts.stop();
        for (String id : new ArrayList<>(speaking)) said(id);
    }

    // Music in the car dips while Pintu speaks.
    private void takeFocus() {
        if (audio == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            if (focus == null) {
                focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                        .setAudioAttributes(speech)
                        .build();
            }
            audio.requestAudioFocus(focus);
        } else {
            audio.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
        }
    }

    private void giveFocus() {
        if (audio == null || !speaking.isEmpty()) return;
        if (Build.VERSION.SDK_INT >= 26) {
            if (focus != null) audio.abandonAudioFocusRequest(focus);
        } else {
            audio.abandonAudioFocus(null);
        }
    }

    /* ---------- Where you are ---------- */

    private void setLocating(boolean on) {
        wantLocation = on;
        if (locations == null) locations = car.getSystemService(LocationManager.class);
        if (!on) {
            if (locating != null && locations != null) locations.removeUpdates(locating);
            locating = null;
            return;
        }
        if (locating != null || locations == null) return;
        if (ContextCompat.checkSelfPermission(car, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            send("fixError", one("code", "NOT_AUTHORIZED"));
            askForLocation();
            return;
        }
        locating = new LocationListener() {
            @Override public void onLocationChanged(@NonNull Location l) { fix(l); }
            @Override public void onProviderEnabled(@NonNull String provider) { }
            @Override public void onProviderDisabled(@NonNull String provider) { }
            @Override @SuppressWarnings("deprecation") public void onStatusChanged(String provider, int status, Bundle extras) { }
        };
        try {
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, locating, Looper.getMainLooper());
            // A rough first idea while the GPS finds itself, from the phone's network.
            if (locations.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locations.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 5000L, 0f, locating, Looper.getMainLooper());
            }
            Location last = locations.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            if (last != null && System.currentTimeMillis() - last.getTime() < 60_000) fix(last);
        } catch (SecurityException | IllegalArgumentException e) {
            send("fixError", one("code", "UNAVAILABLE"));
        }
    }

    private void askForLocation() {
        try {
            car.requestPermissions(Collections.singletonList(Manifest.permission.ACCESS_FINE_LOCATION), (granted, rejected) -> {
                if (!granted.isEmpty() && wantLocation) main.post(() -> setLocating(true));
            });
        } catch (RuntimeException ignored) {
            // The page says location is off; the phone can allow it.
        }
    }

    private void fix(Location l) {
        boolean gps = LocationManager.GPS_PROVIDER.equals(l.getProvider());
        if (gps) gpsAt = SystemClock.elapsedRealtime();
        // Once the GPS is answering, the network's rougher guesses only get in the way.
        else if (SystemClock.elapsedRealtime() - gpsAt < 10_000) return;
        try {
            JSONObject o = new JSONObject();
            o.put("latitude", l.getLatitude());
            o.put("longitude", l.getLongitude());
            o.put("accuracy", l.hasAccuracy() ? l.getAccuracy() : 30);
            o.put("speed", l.hasSpeed() ? l.getSpeed() : JSONObject.NULL);
            o.put("bearing", l.hasBearing() ? l.getBearing() : JSONObject.NULL);
            if (l.hasAltitude()) o.put("altitude", l.getAltitude());
            o.put("time", l.getTime());
            send("fix", o);
        } catch (JSONException ignored) {
            // Numbers always go in.
        }
    }

    /* ---------- The end ---------- */

    public void destroy() {
        gone = true;
        main.removeCallbacksAndMessages(null);
        if (locating != null && locations != null) locations.removeUpdates(locating);
        locating = null;
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        speaking.clear();
        giveFocus();
        if (web != null) {
            web.removeJavascriptInterface("PintuCarNative");
            web.destroy();
            web = null;
        }
        if (presentation != null) presentation.dismiss();
        presentation = null;
        if (display != null) display.release();
        display = null;
        listeners.clear();
    }
}
