package com.aethon.nur;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/* The one thing that has to happen after a restart.

 * Android drops every alarm when the phone reboots, and this app's adhan is a set of alarms. Without
 * this receiver a person who turned the adhan on would get it until the next restart and then never
 * again, silently - the worst kind of failure for a prayer alarm. It re-arms from the schedule the
 * page already stored and returns; nothing stays running, nothing polls, and if the person never
 * turned the adhan on there is no schedule to arm and this does nothing at all.

 * Exported because a system broadcast has to reach it, and only the two protected broadcasts below are
 * in its filter: no other app can send either.
 */
public class AdhanBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (ctx == null || intent == null) {
            return;
        }
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || "android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            int armed = PrayerAdhan.arm(ctx);
            Log.i(PrayerAdhan.TAG, "after " + action + ": prayer alarms re-armed " + armed);
        }
    }
}
