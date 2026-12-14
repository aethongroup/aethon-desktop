package com.aethon.omniverse;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/* Bring Omniverse back after it has updated itself.

   Replacing an Android package kills the app's process, so a person who taps update watches the app
   vanish and lands on the home screen with nothing to open: the bytes moved and the app stayed closed.
   ACTION_MY_PACKAGE_REPLACED is sent by the system to the app once its own package has been replaced,
   and it arrives in a fresh process, so a launch from here is a launch of the new build.

   Registered not exported in the manifest, because only the system may send this. A launch the system
   refuses is caught and ignored: the app simply stays closed, which is what it would have done anyway,
   and the installer's own status is the only thing that decides whether an update succeeded. */
public class RelaunchAfterUpdate extends BroadcastReceiver {

    @Override public void onReceive(Context c, Intent i) {
        if (c == null) return;
        String a = i == null ? "" : String.valueOf(i.getAction());
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) return;
        try {
            Intent again = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            if (again == null) return;
            again.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            c.startActivity(again);
        } catch (Throwable e) {
            // a refused launch is not a failed update; the app stays closed, as it would have anyway
        }
    }
}
