package com.datum.alhayat;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/* Bring the app back after it has updated itself.

   Replacing a package kills the app's process, so the person who taps update watches the app vanish and
   lands on the home screen. That is what the 13 Dec proof measured: the package went 2.7.4 to 2.7.5, and
   topResumedActivity was com.android.launcher3 afterwards - the reading worked, the app really did not
   come back. An update that removes the app is worse than an update that fails.

   Two hooks, because they answer different moments and neither is guaranteed on every version:

   - ACTION_MY_PACKAGE_REPLACED, which the system sends to this app once its own package has been
     replaced. This is the reliable one: it arrives in a fresh process, after the replacement, so a launch
     from here is a launch of the new build.
   - the installer's own STATUS_SUCCESS, handed back to InstallReceiver. At that instant the old process
     is usually already dying, so the launch is posted through AlarmManager with a short delay rather
     than called directly from a receiver that is about to be killed.

   Neither hook claims anything on screen: the page still learns "installed" only from the installer's own
   status. This file only asks the system to show the app again, and the proof of whether it worked is
   topResumedActivity plus the app's process state, read after the install - not the fact that an intent
   was started. */
public class RelaunchReceiver extends BroadcastReceiver {

    static final int ALARM_REQUEST = 4242;

    @Override public void onReceive(Context c, Intent i) {
        String a = i == null ? "" : String.valueOf(i.getAction());
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            // The package has just been replaced. Show the app again, in the new build's process.
            launch(c, 0);
        } else if (InstallReceiver.ACTION.equals(a)) {
            int status = i.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS,
                                       android.content.pm.PackageInstaller.STATUS_FAILURE);
            if (status == android.content.pm.PackageInstaller.STATUS_SUCCESS) launch(c, 1200);
        }
    }

    /* startWhen: 0 starts the activity now; anything else posts it through the alarm clock, for the
       moment when this process is already being replaced and a direct start would die with it. */
    private static void launch(Context c, long startWhen) {
        try {
            Intent again = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            if (again == null) return;
            again.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            if (startWhen <= 0) {
                c.startActivity(again);
                return;
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (android.os.Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(c, ALARM_REQUEST, again, flags);
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.set(AlarmManager.RTC, System.currentTimeMillis() + startWhen, pi);
        } catch (Throwable e) {
            // A launch the system refuses is not a failed update: the installer's status is the only
            // thing that decides that, and it was already reported.
        }
    }
}
