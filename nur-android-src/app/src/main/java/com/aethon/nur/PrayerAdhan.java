package com.aethon.nur;

import android.app.AlarmManager;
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

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The adhan, when the app is not open.
 *
 * The web page owns the prayer times and the adhan sound; this owns the part a page cannot do on
 * Android - waking the device at the right minute and playing a sound from a service that survives
 * the app being swiped away.
 *
 * The contract with the page is one call:
 *
 *   NurPrayer.setSchedule('{"times":[{"name":"fajr","at":1765000000000,"sound":"https://.../adhan.mp3"}, ...]}')
 *
 * where "at" is a wall-clock instant in milliseconds. Every time in the future is armed with
 * setExactAndAllowWhileIdle, and the schedule is written to shared preferences so a reboot can re-arm
 * it. One alarm at a time is armed - the next prayer - and each firing arms the one after it, which
 * keeps a single alarm in the system instead of five that can drift apart.
 *
 * Two permissions are needed and neither is asked for here: POST_NOTIFICATIONS (the service has to
 * show a notification) and SCHEDULE_EXACT_ALARM (an exact alarm is the only kind that survives Doze).
 * The page asks for both at the moment the user turns the adhan on, which is the rule for this app -
 * a permission prompt on first launch is a prompt about something the user did not ask for.
 */
public final class PrayerAdhan {
    static final String TAG = "NUR";
    static final String PREFS = "nur_prayer";
    static final String KEY_TIMES = "times";
    static final String KEY_NEXT_AT = "next_at";
    static final String KEY_NEXT_NAME = "next_name";
    static final String KEY_NEXT_SOUND = "next_sound";
    static final String CHANNEL = "nur_adhan";
    static final int NOTIF_ID = 4201;

    private PrayerAdhan() {}

    /** Store the page's schedule and arm the next prayer in it. Returns the number of future times. */
    static int setSchedule(Context ctx, String json) {
        int future = 0;
        long nextAt = Long.MAX_VALUE;
        String nextName = "", nextSound = "";
        try {
            JSONArray times = new JSONObject(json).optJSONArray("times");
            if (times != null) {
                long now = System.currentTimeMillis();
                for (int i = 0; i < times.length(); i++) {
                    JSONObject t = times.getJSONObject(i);
                    long at = t.optLong("at", 0L);
                    if (at <= now) continue;
                    future++;
                    if (at < nextAt) {
                        nextAt = at;
                        nextName = t.optString("name", "");
                        nextSound = t.optString("sound", "");
                    }
                }
            }
        } catch (Exception e) {
            Log.i(TAG, "prayer schedule rejected: " + e);
            return 0;
        }
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        p.edit().putString(KEY_TIMES, json).apply();
        if (future == 0) {
            p.edit().remove(KEY_NEXT_AT).apply();
            Log.i(TAG, "prayer schedule: no time in the future, nothing armed");
            return 0;
        }
        p.edit().putLong(KEY_NEXT_AT, nextAt).putString(KEY_NEXT_NAME, nextName)
                .putString(KEY_NEXT_SOUND, nextSound).apply();
        arm(ctx);
        Log.i(TAG, "prayer schedule armed: " + future + " times ahead, next " + nextName + " at " + nextAt);
        return future;
    }

    /**
     * Test-only: play the adhan now, through the same service and audio path the alarm takes, without
     * waiting for a prayer time. The gate calls this so the adhan is a test that runs in seconds and
     * cannot be quietly skipped: twice it was reported NOT MEASURED because the probe depended on a
     * prayer arriving, and NOT MEASURED is not the same as works.
     */
    static void playNow(Context ctx, String sound) {
        // No default sound here: the old default was a Quran ayah file, which let a test "play the
        // adhan" with something that is not one. The caller names the adhan or nothing plays.
        if (sound == null || sound.isEmpty()) {
            Log.i(TAG, "adhan now: no sound named, nothing played");
            return;
        }
        String s = sound;
        Intent svc = new Intent(ctx, AdhanService.class);
        svc.putExtra(KEY_NEXT_SOUND, s);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(svc);
        } else {
            ctx.startService(svc);
        }
        Log.i(TAG, "adhan now: playing " + s + " on request, not on a prayer time");
    }

    /** Arm the stored next prayer. Safe to call after a reboot: it re-reads what was stored. */
    static void arm(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long at = p.getLong(KEY_NEXT_AT, 0L);
        if (at <= System.currentTimeMillis()) {
            Log.i(TAG, "adhan not armed: the stored time " + at + " is not in the future");
            return;
        }
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            Log.i(TAG, "adhan not armed: no AlarmManager");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
            // SCHEDULE_EXACT_ALARM is the user's to grant, and an inexact alarm can arrive minutes
            // late - which for a prayer is the wrong prayer. setAlarmClock is exact and wakes the
            // device without that permission: it is the API for an alarm somebody is waiting for,
            // which is exactly what an adhan is. The status-bar alarm icon is the trade.
            Intent show = new Intent(ctx, MainActivity.class);
            int showFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) showFlags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent showPi = PendingIntent.getActivity(ctx, 101, show, showFlags);
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showPi),
                    pending(ctx, p.getString(KEY_NEXT_SOUND, "")));
            Log.i(TAG, "adhan armed as an alarm clock at " + at
                    + ": the exact-alarm permission is not granted, and setAlarmClock is exact without it");
            return;
        }
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(ctx, p.getString(KEY_NEXT_SOUND, "")));
        Log.i(TAG, "adhan armed exactly at " + at);
    }

    private static PendingIntent pending(Context ctx, String sound) {
        Intent i = new Intent(ctx, PrayerAlarmReceiver.class);
        i.putExtra(KEY_NEXT_SOUND, sound);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        // A foreground-service PendingIntent, not a broadcast one: on Android 12+ an app in the
        // background may not start a foreground service from a broadcast it received, and the adhan
        // is exactly that case - the app has been closed and the alarm is what wakes it.
        return PendingIntent.getForegroundService(ctx, 100, i, flags);
    }
}



