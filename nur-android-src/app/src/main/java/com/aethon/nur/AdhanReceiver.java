package com.aethon.nur;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

/* The alarm's landing place, and the boot's.

 * Two actions, both from the system: an exact alarm this app armed for a prayer, and the restart that
 * dropped every alarm Android had for it. Neither one keeps anything running: the first hands the
 * prayer to AdhanService and returns, the second re-arms from the stored schedule and returns. There is
 * no timer here, no polling and nothing that wakes up on its own.
 */
public class AdhanReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (ctx == null || intent == null) {
            return;
        }
        String action = intent.getAction();
        if (AdhanService.ACTION_STOP.equals(action)) {
            /* Swiped away or the stop button: the service and its notification go, and nothing is left. */
            ctx.stopService(new Intent(ctx, AdhanService.class));
            return;
        }
        if (PrayerAdhan.ACTION_BOOT.equals(action)) {
            int armed = PrayerAdhan.arm(ctx);
            Log.i(PrayerAdhan.TAG, "boot: prayer alarms re-armed " + armed);
            return;
        }
        String name = intent.getStringExtra(PrayerAdhan.EXTRA_NAME);
        String sound = intent.getStringExtra(PrayerAdhan.EXTRA_SOUND);
        Log.i(PrayerAdhan.TAG, "adhan alarm fired: " + name + " sound=" + sound);
        Intent svc = new Intent(ctx, AdhanService.class)
                .putExtra(PrayerAdhan.EXTRA_NAME, name == null ? "" : name)
                .putExtra(PrayerAdhan.EXTRA_SOUND, sound == null ? "" : sound);
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                ctx.startForegroundService(svc);
            } else {
                ctx.startService(svc);
            }
        } catch (Throwable t) {
            /* Android 12+ refuses a foreground service started from the background unless the app is
               exempt. A prayer alarm is not one of the exemptions, so this can be refused; it is said
               here rather than swallowed, and the notification still goes out. */
            Log.i(PrayerAdhan.TAG, "adhan service refused from the background: " + t);
            AdhanService.notifyOnly(ctx, name == null ? "" : name);
        }
    }
}
