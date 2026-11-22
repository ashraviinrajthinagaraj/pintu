package io.github.ashraviinrajthinagaraj.pintu.car;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import io.github.ashraviinrajthinagaraj.pintu.R;

/**
 * Keeps Pintu running, with its location, while it's on the car's screen, even
 * with another app in front there: shown by a quiet notification on the phone.
 */
public final class CarNavService extends Service {
    private static final String CHANNEL = "pintu-car";
    private static final int ID = 7101;

    static void start(Context context) {
        // Without location allowed, Android won't let it start: the page asks instead.
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) return;
        try {
            ContextCompat.startForegroundService(context, new Intent(context, CarNavService.class));
        } catch (RuntimeException ignored) {
            // Not allowed just now: Android Auto keeps Pintu going while it's on the car's screen.
        }
    }

    static void stop(Context context) {
        context.stopService(new Intent(context, CarNavService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm != null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Pintu di kereta", NotificationManager.IMPORTANCE_LOW));
        }
        Notification n = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_pintu_car)
                .setContentTitle("Pintu")
                .setContentText("Pintu di skrin kereta")
                .setOngoing(true)
                .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(ID, n);
        } catch (RuntimeException e) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
