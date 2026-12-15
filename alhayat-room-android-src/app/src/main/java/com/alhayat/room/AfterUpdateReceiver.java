package com.alhayat.room;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/* What the app is told when its own package is replaced, and everything it does about it: writes it down.

   It starts nothing and it posts nothing, and that is the fleet's measured shape rather than a choice made
   here: Android refuses a background activity start from the receiver ("Abort background activity starts
   from <uid>", measured on API 33 and 35 on 2026-12-15), and a notice only reaches someone who granted the
   notice permission and then taps it. Nothing of ours sits in the shade. What the person actually sees is
   UpdateAnnouncer, from MainActivity.onResume, the next time they open the app.

   This receiver stays so the system's side of an update is in the log where a harness can read it. */
public final class AfterUpdateReceiver extends BroadcastReceiver {

    static final String TAG = "AlHayatRoomUpdate";

    @Override public void onReceive(Context c, Intent i) {
        String action = i == null ? "" : String.valueOf(i.getAction());
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            Log.i(TAG, "package-replaced delivered to " + (c == null ? "<no context>" : c.getPackageName()));
        } else {
            Log.i(TAG, "unrelated action=" + action);
        }
    }
}
