package com.aethon.almahdy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/* What ALMAHDY is told when its own package is replaced, and everything it does about it: writes it down.

   It starts nothing and it posts nothing. Measured on real guests on 2026-12-15 (probe run 49538606922, fleet
   run 49538381114): Android refuses a background activity start from the receiver - "Abort background activity
   starts from <uid>", naming the app's own uid, on both API 33 and 35 - and a notice only ever reaches a person
   who has already granted the notice permission, and only when they tap it. The owner of these apps has ruled
   that nothing of ours sits in the shade, so a notice is not a route either.

   What is left is the shape Al-Hayat had and measured: the person opens the app, and the app says which
   version it is now (UpdateAnnouncer, from MainActivity.onResume). This receiver stays so the system's side of
   an update is in the log where a harness can read it, and so anything ALMAHDY needs to do on a replacement has
   one honest place to live. */
public final class AfterUpdateReceiver extends BroadcastReceiver {

    static final String TAG = "ALMAHDYUpdate";

    @Override public void onReceive(Context c, Intent i) {
        String action = i == null ? "" : String.valueOf(i.getAction());
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            Log.i(TAG, "package-replaced delivered to " + (c == null ? "<no context>" : c.getPackageName()));
        } else {
            Log.i(TAG, "unrelated action=" + action);
        }
    }
}
