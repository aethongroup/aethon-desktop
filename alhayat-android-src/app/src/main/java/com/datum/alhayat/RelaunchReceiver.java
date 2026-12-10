package com.datum.alhayat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/* After an update Android stops the app. This brings it back, so the person is returned to the room
   they were in rather than to a home screen with the app closed. Nothing is migrated or copied: an
   update replaces the package and the package's own storage stays, which is why the room, the name
   and the saved lesson are all still there when it reopens. */
public class RelaunchReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) return;
        try {
            Intent open = new Intent(c, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(open);
        } catch (Throwable e) {}
    }
}
