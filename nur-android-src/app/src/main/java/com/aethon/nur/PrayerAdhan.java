package com.aethon.nur;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/* The prayer schedule, and the one thing this app does that outlives the screen.

 * What this used to do, and why it stopped: it armed exact alarms, re-armed at boot and posted a
 * notification, and on 2026-12-11 18:15 the owner said no program of his should keep running in the
 * background or sit in the notification shade. Everything was deleted, and the app said plainly that
 * nothing would wake him.

 * What changed on 2026-12-19: he asked for the adhan to work, and then, shown the shape, said "اعمله".
 * The shape he was shown, and the only one this implements:
 *   - off by default, one switch in the prayer screen;
 *   - one exact alarm per prayer, one notification at that prayer's time, nothing else;
 *   - nothing left running afterwards: the player is a service that exists only while the adhan is
 *     being heard, and its notification goes with it;
 *   - re-armed at boot, because Android drops alarms on a restart and an adhan that silently stops
 *     after a reboot is worse than one that was never offered. The boot receiver arms and exits.
 * The no-background rule still holds for everything else in this app.

 * The page owns the times and the sound: it sends {times:[{name, at (epoch ms), sound (asset path)}]}
 * through the NurPrayer bridge. This class owns waking the device, which a page cannot do.
 */
final class PrayerAdhan {
    static final String TAG = "NUR";
    static final String PREFS = "nur_prayer";
    static final String KEY_TIMES = "times";
    static final String ACTION_ADHAN = "com.aethon.nur.ADHAN";
    static final String ACTION_BOOT = "com.aethon.nur.ADHAN_BOOT";
    static final String EXTRA_NAME = "nur_adhan_name";
    static final String EXTRA_SOUND = "nur_adhan_sound";
    static final String EXTRA_AT = "nur_adhan_at";
    /* A schedule older than this is not armed: the page sends three days and the app is expected to be
       opened inside a fortnight. Arming something months out would be a promise the times no longer
       describe. */
    static final long HORIZON_MS = 15L * 24L * 60L * 60L * 1000L;

    private PrayerAdhan() {
    }

    /** Stores the page's schedule and arms every time in it that is still ahead. Returns how many. */
    static int setSchedule(Context ctx, String json) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            p.edit().putString(KEY_TIMES, json == null ? "{}" : json).apply();
        } catch (Throwable t) {
            Log.i(TAG, "prayer schedule not stored: " + t);
            return 0;
        }
        return arm(ctx);
    }

    /** Arms from the stored schedule. Called after setSchedule, after a reboot, and after an update. */
    static int arm(Context ctx) {
        String json;
        try {
            json = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_TIMES, "{}");
        } catch (Throwable t) {
            return 0;
        }
        cancelAll(ctx);
        if (json == null || json.length() < 3) {
            return 0;
        }
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return 0;
        }
        long now = System.currentTimeMillis();
        int armed = 0;
        try {
            JSONArray times = new JSONObject(json).optJSONArray("times");
            if (times == null) {
                return 0;
            }
            for (int i = 0; i < times.length(); i++) {
                JSONObject t = times.optJSONObject(i);
                if (t == null) {
                    continue;
                }
                long at = t.optLong("at", 0L);
                String name = t.optString("name", "");
                String sound = t.optString("sound", "");
                if (at <= now + 1000L || at > now + HORIZON_MS || name.length() == 0) {
                    continue;
                }
                Intent fire = new Intent(ctx, AdhanReceiver.class)
                        .setAction(ACTION_ADHAN)
                        .putExtra(EXTRA_NAME, name)
                        .putExtra(EXTRA_SOUND, sound)
                        .putExtra(EXTRA_AT, at);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 23) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pi = PendingIntent.getBroadcast(ctx, (int) (at / 1000L), fire, flags);
                try {
                    if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
                        /* Without the exact-alarm grant Android refuses setExact and would throw. A
                           window alarm still lands near the time, so the adhan is late rather than
                           silent, and the log says which happened. */
                        am.setWindow(AlarmManager.RTC_WAKEUP, at, 10L * 60L * 1000L, pi);
                        Log.i(TAG, "prayer " + name + " armed as a window alarm: exact alarms are not granted");
                    } else if (Build.VERSION.SDK_INT >= 23) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, at, pi);
                    }
                    armed++;
                } catch (SecurityException se) {
                    am.setWindow(AlarmManager.RTC_WAKEUP, at, 10L * 60L * 1000L, pi);
                    armed++;
                    Log.i(TAG, "prayer " + name + " fell back to a window alarm: " + se);
                }
            }
        } catch (Throwable t) {
            Log.i(TAG, "prayer schedule unreadable, nothing armed: " + t);
            return 0;
        }
        Log.i(TAG, "prayer alarms armed: " + armed);
        return armed;
    }

    /** Drops every armed alarm. Used when the switch goes off, and before re-arming. */
    static void cancelAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }
        String json;
        try {
            json = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_TIMES, "{}");
            JSONArray times = new JSONObject(json == null ? "{}" : json).optJSONArray("times");
            if (times == null) {
                return;
            }
            for (int i = 0; i < times.length(); i++) {
                JSONObject t = times.optJSONObject(i);
                if (t == null) {
                    continue;
                }
                long at = t.optLong("at", 0L);
                Intent fire = new Intent(ctx, AdhanReceiver.class).setAction(ACTION_ADHAN);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 23) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pi = PendingIntent.getBroadcast(ctx, (int) (at / 1000L), fire, flags);
                am.cancel(pi);
                pi.cancel();
            }
        } catch (Throwable t) {
            Log.i(TAG, "cancelAll could not read the schedule: " + t);
        }
    }

    /** True when this Android will let an exact alarm through without asking the person again. */
    static boolean exactAllowed(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) {
            return true;
        }
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    /** The gate's deterministic path: play the adhan now, through the same service a real time uses. */
    static void playNow(Context ctx, String sound) {
        Intent i = new Intent(ctx, AdhanService.class)
                .putExtra(EXTRA_NAME, "probe")
                .putExtra(EXTRA_SOUND, sound == null ? "" : sound);
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                ctx.startForegroundService(i);
            } else {
                ctx.startService(i);
            }
        } catch (Throwable t) {
            Log.i(TAG, "adhan now could not start: " + t);
        }
    }
}
