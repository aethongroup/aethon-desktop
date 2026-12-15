package com.aethon.lucid.update;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.util.Log;
import android.widget.Toast;

/**
 * What LUCID says to the person the first time it is opened after it updated itself.
 *
 * The shape is Al-Hayat's (com.datum.alhayat.MainActivity.showUpdateNoticeIfAny), the one product whose update
 * path was measured correct on a real guest: the app records the version it last ran as, and the next time it
 * opens after a replacement it says which version it is now - inside the app, with nothing in the shade and
 * nothing running in the background.
 *
 * Two things keep it honest:
 *   - the record is compared to the version the package actually reports, not to anything the updater wrote,
 *     so a build replaced by any route says the same thing;
 *   - a first install is told apart from an update by the package's own install and update times, which are
 *     equal on a first install and later after a replacement. Without that, the first launch of the first
 *     build that keeps this record would announce an update that never happened.
 */
public final class UpdateAnnouncer {

    private static final String TAG = "LUCID";
    private static final String PREFS = "lucid.update";
    private static final String KEY_SEEN = "seen.versionName";

    private UpdateAnnouncer() { }

    /** Call from the activity's onResume. Returns "from|to" when something was announced, "" when not. */
    public static String announce(Context ctx) {
        String now = installed(ctx);
        if (now.isEmpty()) return "";
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String seen = sp.getString(KEY_SEEN, "");
        if (now.equals(seen)) return "";
        sp.edit().putString(KEY_SEEN, now).apply();
        if (seen.isEmpty()) {
            if (!updatedSinceInstall(ctx)) {
                Log.i(TAG, "first-run version=" + now);
                return "";
            }
            Log.i(TAG, "update-seen from=unknown to=" + now);
            say(ctx, now);
            return "|" + now;
        }
        Log.i(TAG, "update-seen from=" + seen + " to=" + now);
        say(ctx, now);
        return seen + "|" + now;
    }

    private static void say(Context ctx, String to) {
        try {
            Toast.makeText(ctx, "Updated to " + to, Toast.LENGTH_LONG).show();
        } catch (Throwable t) {
            Log.w(TAG, "the update could not be shown in the app: " + t);
        }
    }

    /* A first install sets both times to the same moment; a replacement leaves the install time where it was.
       One second of slack, because Al-Hayat's first version used a minute and read a real update (45 seconds
       after install, on the emulator) as a fresh install and said nothing. */
    private static boolean updatedSinceInstall(Context ctx) {
        try {
            PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long gap = pi.lastUpdateTime - pi.firstInstallTime;
            Log.i(TAG, "package-times first=" + pi.firstInstallTime + " update=" + pi.lastUpdateTime + " gapMs=" + gap);
            return gap > 1000L;
        } catch (Exception e) {
            return false;
        }
    }

    private static String installed(Context ctx) {
        try {
            return String.valueOf(ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionName);
        } catch (Exception e) {
            return "";
        }
    }
}
