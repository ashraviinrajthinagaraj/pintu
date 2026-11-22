package io.github.ashraviinrajthinagaraj.pintu.car;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.car.app.model.CarColor;
import androidx.car.app.model.CarIcon;
import androidx.car.app.model.DateTimeWithZone;
import androidx.car.app.model.Distance;
import androidx.car.app.navigation.model.Destination;
import androidx.car.app.navigation.model.Maneuver;
import androidx.car.app.navigation.model.Step;
import androidx.car.app.navigation.model.TravelEstimate;
import androidx.car.app.navigation.model.Trip;
import androidx.core.graphics.drawable.IconCompat;

import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;
import java.util.TimeZone;

/** What Pintu's page said, as Android Auto's cards: the turn, how far, and the arrival. */
final class Cards {
    private Cards() {}

    /** Pintu's green, behind the turn card, as on Malaysia's expressway signs. */
    static final CarColor GREEN = CarColor.createCustom(0xFF00794A, 0xFF00794A);

    private static Bitmap plainArrow;

    /** Pintu's arrow for the turn, or a plain one until the page has sent it. */
    static CarIcon arrow(CarWeb web, String key) {
        Bitmap b = web.icon(key);
        if (b == null) b = plainArrow();
        return new CarIcon.Builder(IconCompat.createWithBitmap(b)).build();
    }

    private static Bitmap plainArrow() {
        if (plainArrow != null) return plainArrow;
        int n = 128;
        Bitmap b = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xFFFFFFFF);
        Path head = new Path();
        head.moveTo(n / 2f, n * 0.08f);
        head.lineTo(n * 0.82f, n * 0.44f);
        head.lineTo(n * 0.18f, n * 0.44f);
        head.close();
        c.drawPath(head, p);
        c.drawRect(n * 0.42f, n * 0.40f, n * 0.58f, n * 0.92f, p);
        plainArrow = b;
        return b;
    }

    /** Valhalla's turn, as js/car.js names it, as Android Auto's. */
    static int maneuverType(String kind, int exit) {
        switch (kind == null ? "" : kind) {
            case "depart": return Maneuver.TYPE_DEPART;
            case "destination": return Maneuver.TYPE_DESTINATION;
            case "destination-left": return Maneuver.TYPE_DESTINATION_LEFT;
            case "destination-right": return Maneuver.TYPE_DESTINATION_RIGHT;
            case "name-change": return Maneuver.TYPE_NAME_CHANGE;
            case "straight": return Maneuver.TYPE_STRAIGHT;
            case "slight-left": return Maneuver.TYPE_TURN_SLIGHT_LEFT;
            case "slight-right": return Maneuver.TYPE_TURN_SLIGHT_RIGHT;
            case "left": return Maneuver.TYPE_TURN_NORMAL_LEFT;
            case "right": return Maneuver.TYPE_TURN_NORMAL_RIGHT;
            case "sharp-left": return Maneuver.TYPE_TURN_SHARP_LEFT;
            case "sharp-right": return Maneuver.TYPE_TURN_SHARP_RIGHT;
            case "uturn-left": return Maneuver.TYPE_U_TURN_LEFT;
            case "uturn-right": return Maneuver.TYPE_U_TURN_RIGHT;
            case "ramp-left": return Maneuver.TYPE_ON_RAMP_SLIGHT_LEFT;
            case "ramp-right": return Maneuver.TYPE_ON_RAMP_SLIGHT_RIGHT;
            case "exit-left": return Maneuver.TYPE_OFF_RAMP_SLIGHT_LEFT;
            case "exit-right": return Maneuver.TYPE_OFF_RAMP_SLIGHT_RIGHT;
            case "keep-left": return Maneuver.TYPE_KEEP_LEFT;
            case "keep-right": return Maneuver.TYPE_KEEP_RIGHT;
            case "merge": return Maneuver.TYPE_MERGE_SIDE_UNSPECIFIED;
            case "merge-left": return Maneuver.TYPE_MERGE_LEFT;
            case "merge-right": return Maneuver.TYPE_MERGE_RIGHT;
            // Malaysia drives on the left: round the roundabout clockwise.
            case "roundabout":
                return exit >= 1 ? Maneuver.TYPE_ROUNDABOUT_ENTER_AND_EXIT_CW : Maneuver.TYPE_ROUNDABOUT_ENTER_CW;
            case "roundabout-exit": return Maneuver.TYPE_ROUNDABOUT_EXIT_CW;
            case "ferry": return Maneuver.TYPE_FERRY_BOAT;
            default: return Maneuver.TYPE_UNKNOWN;
        }
    }

    static Step step(CarWeb web, @NonNull JSONObject j) {
        int exit = j.optInt("exit", 0);
        int type = maneuverType(j.optString("kind"), exit);
        Maneuver.Builder m = new Maneuver.Builder(type).setIcon(arrow(web, j.optString("icon")));
        if (type == Maneuver.TYPE_ROUNDABOUT_ENTER_AND_EXIT_CW) m.setRoundaboutExitNumber(exit);
        String cue = j.optString("cue");
        if (cue.isEmpty()) cue = j.optString("action", " ");
        Step.Builder s = new Step.Builder(cue).setManeuver(m.build());
        String road = j.optString("road");
        if (!road.isEmpty()) s.setRoad(road);
        return s.build();
    }

    static Distance distance(@Nullable JSONObject d) {
        if (d == null) return Distance.create(0, Distance.UNIT_METERS);
        double value = d.optDouble("value", 0);
        if (!"km".equals(d.optString("unit"))) return Distance.create(value, Distance.UNIT_METERS);
        return Distance.create(value, value < 10 ? Distance.UNIT_KILOMETERS_P1 : Distance.UNIT_KILOMETERS);
    }

    @Nullable
    static TravelEstimate estimate(@NonNull JSONObject s) {
        long arrive = s.optLong("arrive", 0);
        if (arrive <= 0) return null;
        return new TravelEstimate.Builder(distance(s.optJSONObject("far")), DateTimeWithZone.create(arrive, TimeZone.getDefault()))
                .setRemainingTimeSeconds(Math.max(0, s.optLong("left", 0)))
                .build();
    }

    /** The trip, for Android Auto to show when another app is in front. */
    @Nullable
    static Trip trip(Context context, CarWeb web, @NonNull JSONObject s) {
        TravelEstimate est = estimate(s);
        if (est == null) return null;
        Trip.Builder t = new Trip.Builder();
        JSONObject step = s.optJSONObject("step");
        if (step != null) t.addStep(step(web, step), est);
        String name = s.optString("dest");
        t.addDestination(new Destination.Builder().setName(name.isEmpty() ? "Pintu" : name).build(), est);
        return t.build();
    }

    /* ---------- Words on the car's screen, in Pintu's language ---------- */

    private static final Map<String, String[]> WORDS = new HashMap<>();
    static {
        // Malay, English, Chinese, Tamil.
        WORDS.put("search", new String[] {"Cari", "Search", "搜索", "தேடு"});
        WORDS.put("places", new String[] {"Tempat", "Places", "地点", "இடங்கள்"});
        WORDS.put("stop", new String[] {"Henti", "Stop", "停止", "நிறுத்து"});
        WORDS.put("mute", new String[] {"Senyap", "Mute", "静音", "ஒலியடக்கு"});
        WORDS.put("unmute", new String[] {"Bunyi", "Sound on", "取消静音", "ஒலி இயக்கு"});
        WORDS.put("arrived", new String[] {"Sudah sampai", "You've arrived", "已到达", "வந்துவிட்டீர்கள்"});
        WORDS.put("noWay", new String[] {"Tiada laluan", "No way found", "找不到路线", "வழி கிடைக்கவில்லை"});
        WORDS.put("noPlaces", new String[] {
            "Belum ada tempat. Simpan rumah dan tempat kerja dalam Pintu di telefon.",
            "No places yet. Save home and work in Pintu on the phone.",
            "还没有地点。请在手机上的 Pintu 保存住家和工作地点。",
            "இன்னும் இடங்கள் இல்லை. தொலைபேசியில் Pintu-இல் வீடு, வேலை இடங்களைச் சேமிக்கவும்."});
        WORDS.put("noResults", new String[] {"Tiada hasil", "Nothing found", "没有结果", "எதுவும் கிடைக்கவில்லை"});
        WORDS.put("searchHint", new String[] {"Cari tempat", "Search for a place", "搜索地点", "இடத்தைத் தேடு"});
        WORDS.put("notice", new String[] {"Pintu di skrin kereta", "Pintu is on the car's screen", "Pintu 正在车机屏幕上", "Pintu காரின் திரையில்"});
    }

    static String word(String lang, String key) {
        String[] all = WORDS.get(key);
        if (all == null) return key;
        switch (lang == null ? "ms" : lang) {
            case "en": return all[1];
            case "zh": return all[2];
            case "ta": return all[3];
            default: return all[0];
        }
    }
}
