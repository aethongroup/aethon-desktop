package com.aethon.nur;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

/* The prayer schedule, and nothing that runs on its own.
 *
 * What this used to do: arm an exact alarm per prayer time with AlarmManager, re-arm the whole
 * schedule at boot from a BOOT_COMPLETED receiver, and when an alarm fired start a foreground
 * service that played the adhan and posted a notification. That is a program that survives the
 * phone restarting and puts something in the notification shade, and the owner's rule of
 * 2026-12-11 is that no program of ours does either. The receivers, the service and the
 * notification channel are deleted, and the manifest no longer asks for the boot, exact-alarm,
 * foreground-service or notification permissions.
 *
 * What it does now: keeps the page's own schedule, so the app can still show the prayer times and
 * the next one, and says plainly that nothing is armed. The adhan is playable inside the app while
 * it is open, through the page's own player, which is where it belongs: the page owns the times and
 * the sound, and the shell no longer wakes the device for them.
 *
 * The three entry points keep their names and signatures because MainActivity's Prayer bridge calls
 * them and the page calls the bridge; a page that asks for a schedule still gets an answer.
 */
final class PrayerAdhan {
    static final String TAG = "NUR";
    static final String PREFS = "nur_prayer";
    static final String KEY_TIMES = "times";

    private PrayerAdhan() {}

    /** Stores the page's schedule and arms nothing. Returns the number of alarms armed: zero. */
    static int setSchedule(Context ctx, String json) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            p.edit().putString(KEY_TIMES, json == null ? "{}" : json).apply();
        } catch (Throwable t) {
            Log.i(TAG, "prayer schedule not stored: " + t);
            return 0;
        }
        Log.i(TAG, "prayer schedule stored; no alarm is armed - this app does not wake the device");
        return 0;
    }

    /** Nothing to re-arm. Kept so the bridge keeps working. */
    static void arm(Context ctx) {
        Log.i(TAG, "prayer arm ignored: this app arms no alarms");
    }

    /** The adhan plays in the page while the app is open; there is no background player any more. */
    static void playNow(Context ctx, String sound) {
        Log.i(TAG, "adhan playback is the page's own player now; nothing started for " + sound);
    }
}
