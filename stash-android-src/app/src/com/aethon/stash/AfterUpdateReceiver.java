package com.aethon.stash;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/* What the app is told when its own package is replaced, and everything it does about it: writes it down.

   It starts nothing and it posts nothing. Both were measured on a real guest on 2026-12-15 (runs 49538606922
   and 49538381114): Android refuses a background activity start from the receiver - "Abort background
   activity starts from <uid>", naming the app's own uid - and a notice is a thing in the shade, which the
   owner of these apps has ruled out. A receiver that tries either is dead code that reads like a feature.

   The person gets the update the way they get everything else: they open the app, and UpdateAnnouncer says
   which version it is now. This receiver exists so the system's side of an update is in the log where a
   harness can read it, and so anything the app needs to do on a replacement has one honest place to live. */
public class AfterUpdateReceiver extends BroadcastReceiver {

    static final String TAG = "StashUpdate";

    @Override public void onReceive(Context c, Intent i) {
        String action = i == null ? "" : String.valueOf(i.getAction());
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            Log.i(TAG, "package-replaced delivered to " + (c == null ? "<no context>" : c.getPackageName()));
        } else {
            Log.i(TAG, "unrelated action=" + action);
        }
    }
}
