package com.aethon.eon;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/* What EON is told when its own package is replaced, and everything it does about it: writes it down.

   It starts nothing and it posts nothing. Measured on real guests on 2026-12-15 (runs 49538606922 and
   49538381114): Android refuses a background activity start from the receiver - "Abort background activity
   starts from <uid>", naming the app's own uid - and a full-screen intent degrades to a notice in the shade at
   best, and to nothing at all when the notice permission has not been granted. The owner of these apps has
   ruled that nothing of ours sits in the shade, so the notice is not a route either.

   What is left is the shape Al-Hayat had and measured: the person opens the app, and the app says which
   version it is now (UpdateAnnouncer, from MainActivity.onResume). This receiver stays so the system's side of
   an update is in the log where a harness can read it, and so anything EON needs to do on a replacement has
   one honest place to live. */
public final class AfterUpdateReceiver extends BroadcastReceiver {

    static final String TAG = "EONUpdate";

    @Override public void onReceive(Context c, Intent i) {
        String action = i == null ? "" : String.valueOf(i.getAction());
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            Log.i(TAG, "package-replaced delivered to " + (c == null ? "<no context>" : c.getPackageName()));
        } else {
            Log.i(TAG, "unrelated action=" + action);
        }
    }
}
