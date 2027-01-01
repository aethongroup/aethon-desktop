package com.aethon.stash;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Alarms do not survive a reboot. Without this, a download scheduled for tonight and a phone restarted
 * this afternoon would simply never happen, and nothing in the app would say so.
 *
 * A fire time that passed while the device was off starts one minute from boot rather than being
 * dropped: the person asked for the download, and "the phone was off" is not a reason to lose it.
 */
public final class BootReceiver extends BroadcastReceiver {
    private static final long SOON_MS = 60L * 1000L;

    @Override public void onReceive(Context c, Intent i) {
        if (c == null || i == null) return;
        if (!Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())) return;
        try {
            Store.load(c);
            long now = System.currentTimeMillis();
            int armed = 0;
            for (Store.Task t : Store.tasks) {
                if (t == null || t.state != Store.SCHEDULED || t.startAt <= 0) continue;
                long at = t.startAt > now ? t.startAt : now + SOON_MS;
                Alarms.set(c, t.id, at);
                armed++;
            }
            Diag.w("boot: " + armed + " scheduled download(s) re-armed");
        } catch (Throwable t) {
            Diag.w("boot: the scheduled downloads could not be re-armed", t);
        }
    }
}
