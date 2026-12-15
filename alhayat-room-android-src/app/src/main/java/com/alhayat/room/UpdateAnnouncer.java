package com.alhayat.room;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.util.Log;
import android.widget.Toast;

/* What the app says to the person the first time it is opened after it updated itself.

   The shape is the fleet's, measured correct on a real guest: the app records the version it last ran as,
   and the next time it opens after a replacement it says which version it is now - inside the app, with
   nothing in the shade and nothing running in the background.

   Two things keep it honest: the record is compared to the version the package actually reports, not to
   anything an updater wrote; and a first install is told apart from an update by the package's own install
   and update times, which are equal on a first install and later after a replacement.

   The sentence is in his language, because a line of English in an Arabic app is the app telling him it was
   not made for him. */
public final class UpdateAnnouncer {

    private static final String TAG = "AlHayatRoomUpdate";
    private static final String PREFS = "alhayat.room.update";
    private static final String KEY_SEEN = "seen.versionName";

    private UpdateAnnouncer() { }

    /** Call from the activity's onResume. Returns "from|to" when something was announced, "" when not. */
    public static String announce(Context c, String lang) {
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
            say(c, now, lang);
            return "|" + now;
        }
        Log.i(TAG, "update-seen from=" + seen + " to=" + now);
        say(c, now, lang);
        return seen + "|" + now;
    }

    private static void say(Context c, String to, String lang) {
        String msg = "en".equals(lang) ? ("Updated to " + to) : ("اتحدّثت لنسخة " + to);
        try {
            Toast.makeText(c, msg, Toast.LENGTH_LONG).show();
        } catch (Throwable t) {
            Log.w(TAG, "the update could not be shown in the app: " + t);
        }
    }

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
