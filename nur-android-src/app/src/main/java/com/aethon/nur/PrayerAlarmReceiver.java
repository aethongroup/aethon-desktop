package com.aethon.nur;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

/** The alarm fires here: start the service that plays the adhan, then arm the prayer after this one. */
public class PrayerAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String sound = intent == null ? "" : intent.getStringExtra(PrayerAdhan.KEY_NEXT_SOUND);
        Log.i(PrayerAdhan.TAG, "adhan alarm fired at " + System.currentTimeMillis() + " sound=" + sound);
        Intent svc = new Intent(ctx, AdhanService.class);
        svc.putExtra(PrayerAdhan.KEY_NEXT_SOUND, sound);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(svc);
        } else {
            ctx.startService(svc);
        }
        // Drop this prayer from the stored schedule and arm the next one, so a firing does not repeat
        // and the app does not have to be opened to keep the chain alive.
        ctx.getSharedPreferences(PrayerAdhan.PREFS, Context.MODE_PRIVATE).edit()
                .remove(PrayerAdhan.KEY_NEXT_AT).apply();
        try {
            String json = ctx.getSharedPreferences(PrayerAdhan.PREFS, Context.MODE_PRIVATE)
                    .getString(PrayerAdhan.KEY_TIMES, "{}");
            PrayerAdhan.setSchedule(ctx, json);
        } catch (Exception e) {
            Log.i(PrayerAdhan.TAG, "could not arm the next prayer: " + e);
        }
    }
}

