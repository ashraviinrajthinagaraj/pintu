package io.github.ashraviinrajthinagaraj.pintu.car;

import android.content.Intent;
import android.content.res.Configuration;

import androidx.annotation.NonNull;
import androidx.car.app.AppManager;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.Session;
import androidx.car.app.navigation.NavigationManager;
import androidx.car.app.navigation.NavigationManagerCallback;
import androidx.car.app.navigation.model.Trip;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;

import org.json.JSONObject;

/**
 * One time in the car: Pintu's page drawing the map on the car's screen, the
 * car's own cards for the turn and the arrival, and Android Auto told when a
 * trip is under way, so it can show the turns when another app is in front.
 */
public final class PintuSession extends Session implements DefaultLifecycleObserver {
    private CarWeb web;
    private NavigationManager nav;
    private boolean navigating;

    public PintuSession() {
        getLifecycle().addObserver(this);
    }

    @NonNull
    @Override
    public Screen onCreateScreen(@NonNull Intent intent) {
        CarContext car = getCarContext();
        web = new CarWeb(car);
        web.setDark(car.isDarkMode());
        car.getCarService(AppManager.class).setSurfaceCallback(web);

        nav = car.getCarService(NavigationManager.class);
        nav.setNavigationManagerCallback(new NavigationManagerCallback() {
            @Override
            public void onStopNavigation() {
                // Stopped from outside Pintu, by Android Auto or another app.
                navigating = false;
                web.command("stop", null);
            }

            @Override
            public void onAutoDriveEnabled() {
                // Android Auto's own test drive: Pintu's page has its own.
            }
        });

        MapScreen screen = new MapScreen(car, web);
        web.addListener(new CarWeb.Listener() {
            @Override
            public void onState(JSONObject state) {
                followTrip(state);
            }
        });
        CarNavService.start(car);
        return screen;
    }

    // Android Auto knows when a trip starts and ends, and its next turn meanwhile.
    private void followTrip(JSONObject state) {
        boolean on = "nav".equals(state.optString("mode"));
        try {
            if (on && !navigating) {
                nav.navigationStarted();
                navigating = true;
            } else if (!on && navigating) {
                navigating = false;
                nav.navigationEnded();
            }
            if (navigating) {
                Trip trip = Cards.trip(getCarContext(), web, state);
                if (trip != null) nav.updateTrip(trip);
            }
        } catch (RuntimeException e) {
            // Android Auto can refuse while it's busy: the next turn tries again.
        }
    }

    @Override
    public void onCarConfigurationChanged(@NonNull Configuration newConfiguration) {
        if (web != null) web.setDark(getCarContext().isDarkMode());
    }

    @Override
    public void onDestroy(@NonNull LifecycleOwner owner) {
        if (navigating && nav != null) {
            try {
                nav.navigationEnded();
            } catch (RuntimeException ignored) {
                // Gone already.
            }
            navigating = false;
        }
        if (web != null) web.destroy();
        CarNavService.stop(getCarContext());
    }
}
