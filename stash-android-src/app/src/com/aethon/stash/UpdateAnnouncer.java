package com.aethon.stash;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.util.Log;
import android.widget.Toast;

/* What the app says to the person the first time it is opened after it updated itself.

   The shape is Al-Hayat's (com.datum.alhayat.MainActivity.showUpdateNoticeIfAny), which is the one product
   whose update path was measured and correct on a real guest: the app records the version it last ran as, and
   the next time it opens after a replacement it says which version it is now - in the app, not in the shade,
   and with nothing running in the background.

   Two things make it honest rather than decorative:
     - the record is compared to the version the package actually reports, not to anything the updater wrote,
       so a build that was replaced by any route (in-app, a store, an install over adb) says the same thing;
     - a fresh install is told apart from an update by the package's own install and update times, which are
       equal on a first install and later after a replacement. Without that, the first launch of the first
       build that keeps this record would announce an update that never happened. */
public final class UpdateAnnouncer {

    private static final String TAG = "StashUpdate";
    private static final String PREFS = "stash.update";
    private static final String KEY_SEEN = "seen.versionName";

    private UpdateAnnouncer() { }

    /** Call from the activity's onResume. Returns "from|to" when something was announced, "" when not. */
    public static String announce(Context c) {
        String now = installed(c);
        if (now.isEmpty()) return "";
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String seen = sp.getString(KEY_SEEN, "");
        if (now.equals(seen)) return "";
        sp.edit().putString(KEY_SEEN, now).apply();
        if (seen.isEmpty()) {
            if (!updatedSinceInstall(c)) {
                Log.i(TAG, "first-run version=" + now);
                return "";
            }
            Log.i(TAG, "update-seen from=unknown to=" + now);
            say(c, now);
            return "|" + now;
        }
        Log.i(TAG, "update-seen from=" + seen + " to=" + now);
        say(c, now);
        return seen + "|" + now;
    }

    private static void say(Context c, String to) {
        try {
            Toast.makeText(c, "Updated to " + to, Toast.LENGTH_LONG).show();
        } catch (Throwable t) {
            Log.w(TAG, "the update could not be shown in the app: " + t);
        }
    }

    /* A first install sets both times to the same moment; a replacement leaves the install time where it was.
       One second of slack, because Al-Hayat's first version used a minute and read a real update (45 seconds
       after install, on the emulator) as a fresh install and said nothing. */
    private static boolean updatedSinceInstall(Context c) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            long gap = pi.lastUpdateTime - pi.firstInstallTime;
            Log.i(TAG, "package-times first=" + pi.firstInstallTime + " update=" + pi.lastUpdateTime + " gapMs=" + gap);
            return gap > 1000L;
        } catch (Exception e) {
            return false;
        }
    }

    private static String installed(Context c) {
        try {
            return String.valueOf(c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName);
        } catch (Exception e) {
            return "";
        }
    }
}
