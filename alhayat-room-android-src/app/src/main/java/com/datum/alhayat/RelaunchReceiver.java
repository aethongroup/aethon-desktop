package com.datum.alhayat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/* What the app is told when its own package is replaced, and what it does about it: writes it down.

   This used to try to bring the app back - a direct startActivity on ACTION_MY_PACKAGE_REPLACED, and a
   start posted through AlarmManager 1.2 s after the installer's success. Run 49511929123 measured what
   became of that (receiver-only probe, 2.7.5 -> 2.7.6 on an emulator):
     - the package was replaced and the new build's receiver WAS delivered, 101 ms later;
     - the receiver asked for a LAUNCHER start from the app's own uid;
     - three milliseconds later the system refused it: "Abort background activity starts from 10126";
     - the launcher, not the app, was the top resumed activity for the whole 60 s afterwards.
   So the hook works and the launch cannot: Android does not let a background process start an activity.
   Nothing in this app can change that, and a notification he could tap would - which his own rule forbids
   ("no program of ours stays running in the background or shows up in the notifications", 2026-12-11).

   The route that is left is the one he takes anyway: he opens the app, and the app tells him plainly that
   it updated and to which version (MainActivity.showUpdateNoticeIfAny, from the version it last ran as).

   So this receiver stays, and it stays for one reason: so the system's side of an update is in the log
   where a harness can read it. It starts nothing, schedules nothing, and posts nothing. */
public class RelaunchReceiver extends BroadcastReceiver {

    static final String TAG = "AlHayatUpdate";

    @Override public void onReceive(Context c, Intent i) {
        String a = i == null ? "" : String.valueOf(i.getAction());
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            Log.i(TAG, "package-replaced delivered to " + c.getPackageName());
        } else if (InstallReceiver.ACTION.equals(a)) {
            int status = i.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS,
                                       android.content.pm.PackageInstaller.STATUS_FAILURE);
            Log.i(TAG, "installer-status status=" + status);
        } else {
            Log.i(TAG, "unrelated action=" + a);
        }
    }
}
