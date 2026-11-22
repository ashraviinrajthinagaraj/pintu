package io.github.ashraviinrajthinagaraj.pintu.car;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import androidx.annotation.NonNull;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.model.Action;
import androidx.car.app.model.ActionStrip;
import androidx.car.app.model.Template;
import androidx.car.app.navigation.model.MessageInfo;
import androidx.car.app.navigation.model.NavigationTemplate;
import androidx.car.app.navigation.model.RoutingInfo;
import androidx.car.app.navigation.model.TravelEstimate;

import org.json.JSONObject;

/**
 * The car's main screen: Pintu's map, with Android Auto's card for the next turn
 * and the one after, and when you'll arrive. Its buttons: search and places
 * when there's no trip, stop and quiet during one.
 */
final class MapScreen extends Screen implements CarWeb.Listener {
    private final CarWeb web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private String shown = "";
    private long shownAt;
    private boolean due;

    MapScreen(@NonNull CarContext car, @NonNull CarWeb web) {
        super(car);
        this.web = web;
        web.addListener(this);
    }

    @Override
    public void onState(JSONObject state) { refresh(); }

    @Override
    public void onIcon(String key) { refresh(); }

    // A new turn, or a change from finding the way to going, straight away; the
    // distances counting down, once a second.
    private void refresh() {
        JSONObject s = web.state();
        JSONObject step = s.optJSONObject("step");
        String shape = s.optString("mode") + "|" + s.optBoolean("muted") + "|" + s.optString("lang")
                + "|" + (step == null ? "" : step.optString("icon") + step.optString("cue") + (web.icon(step.optString("icon")) != null));
        long now = SystemClock.uptimeMillis();
        if (!shape.equals(shown) || now - shownAt >= 1000) {
            shown = shape;
            shownAt = now;
            invalidate();
        } else if (!due) {
            due = true;
            main.postDelayed(() -> {
                due = false;
                shownAt = SystemClock.uptimeMillis();
                invalidate();
            }, Math.max(50, 1000 - (now - shownAt)));
        }
    }

    @NonNull
    @Override
    public Template onGetTemplate() {
        JSONObject s = web.state();
        String lang = web.lang();
        String mode = s.optString("mode", "idle");
        NavigationTemplate.Builder b = new NavigationTemplate.Builder()
                .setActionStrip(buttons(mode, lang, s.optBoolean("muted")))
                .setBackgroundColor(Cards.GREEN);
        try {
            if ("nav".equals(mode)) {
                JSONObject step = s.optJSONObject("step");
                if (step != null) {
                    RoutingInfo.Builder r = new RoutingInfo.Builder()
                            .setCurrentStep(Cards.step(web, step), Cards.distance(step.optJSONObject("dist")));
                    JSONObject then = s.optJSONObject("then");
                    if (then != null) r.setNextStep(Cards.step(web, then));
                    b.setNavigationInfo(r.build());
                }
                TravelEstimate est = Cards.estimate(s);
                if (est != null) b.setDestinationTravelEstimate(est);
            } else if ("routing".equals(mode)) {
                b.setNavigationInfo(new RoutingInfo.Builder().setLoading(true).build());
            } else if ("error".equals(mode)) {
                b.setNavigationInfo(new MessageInfo.Builder(Cards.word(lang, "noWay")).setText(s.optString("error")).build());
            } else if ("arrived".equals(mode)) {
                String dest = s.optString("dest");
                MessageInfo.Builder m = new MessageInfo.Builder(Cards.word(lang, "arrived"));
                if (!dest.isEmpty()) m.setText(dest);
                b.setNavigationInfo(m.build());
            }
        } catch (RuntimeException e) {
            // A card Android Auto won't take: the map alone until the next one.
            return new NavigationTemplate.Builder()
                    .setActionStrip(buttons(mode, lang, s.optBoolean("muted")))
                    .build();
        }
        return b.build();
    }

    private ActionStrip buttons(String mode, String lang, boolean muted) {
        ActionStrip.Builder strip = new ActionStrip.Builder();
        if ("idle".equals(mode) || "arrived".equals(mode)) {
            strip.addAction(new Action.Builder()
                    .setTitle(Cards.word(lang, "search"))
                    .setOnClickListener(() -> getScreenManager().push(new ListScreen(getCarContext(), web, true)))
                    .build());
            strip.addAction(new Action.Builder()
                    .setTitle(Cards.word(lang, "places"))
                    .setOnClickListener(() -> getScreenManager().push(new ListScreen(getCarContext(), web, false)))
                    .build());
        } else {
            strip.addAction(new Action.Builder()
                    .setTitle(Cards.word(lang, "stop"))
                    .setOnClickListener(() -> web.command("stop", null))
                    .build());
            if ("nav".equals(mode)) {
                strip.addAction(new Action.Builder()
                        .setTitle(Cards.word(lang, muted ? "unmute" : "mute"))
                        .setOnClickListener(() -> web.command("mute", null))
                        .build());
            }
        }
        return strip.build();
    }
}
