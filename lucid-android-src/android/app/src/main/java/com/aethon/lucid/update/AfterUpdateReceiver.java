package com.aethon.lucid.update;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Android kills the app when its own package is replaced, and nothing brought it back.
 *
 * Measured on the glass on 14 December (run 49377566690): the update itself worked - the package went from
 * 1.10.41 to 1.10.44 from inside the app - and the verdict's other line read "reopen: no - 90s of reading,
 * the app was never the resumed activity". So the bytes moved and the person was left looking at their home
 * screen, which is the half of the promise they can actually see. There was no relaunch path anywhere in the
 * app: no receiver for the one broadcast Android sends to a package that has just been replaced.
 *
 * This answers that broadcast by opening the app again. A system broadcast reaches a receiver declared
 * exported="false", which is why this one is not exported: only the system may start it.
 */
public final class AfterUpdateReceiver extends BroadcastReceiver {
    /** One id, so the app can take this away the moment it is actually in front. */
    public static final int NOTICE_ID = 0x4C55;  // "LU"
    private static final String CHANNEL = "lucid-updated";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (ctx == null || intent == null) return;
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;

        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open == null) return;
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);

        /* The notification is posted on the same path as the attempt, before it, and never in a branch of
           its own: on 14 December the platform answered this exact start with
             W ActivityTaskManager: Background activity start [callingPackage: com.aethon.lucid ...]
             E ActivityTaskManager: Abort background activity starts from 10126
           and the person was left looking at their home screen with no word about the update they had just
           asked for. A blocked start that says nothing is the worst of the three outcomes, because it reads
           as a failed update. If the start does work, the app is in front and cancels this on resume, so the
           notification is only ever seen when the app could not come back by itself. */
        notifyUpdated(ctx, open);
        try {
            ctx.startActivity(open);
        } catch (RuntimeException ignored) {
            // A refusal is not a crash: the notification above is already the way in.
        }
    }

    /** Cancelled by MainActivity.onResume, which is the only proof that the app is really in front. */
    public static void clear(Context ctx) {
        try {
            NotificationManager m = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (m != null) m.cancel(NOTICE_ID);
        } catch (Throwable ignored) { }
    }

    private static void notifyUpdated(Context ctx, Intent open) {
        try {
            NotificationManager m = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (m == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (m.getNotificationChannel(CHANNEL) == null) {
                    NotificationChannel ch = new NotificationChannel(CHANNEL, "LUCID updates",
                            NotificationManager.IMPORTANCE_DEFAULT);
                    ch.setDescription("Says when LUCID has updated and is ready to open.");
                    m.createNotificationChannel(ch);
                }
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(ctx, NOTICE_ID, open, flags);
            Notification.Builder b = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                    ? new Notification.Builder(ctx, CHANNEL)
                    : new Notification.Builder(ctx);
            int icon;
            try { icon = ctx.getApplicationInfo().icon; } catch (Throwable t) { icon = android.R.drawable.stat_sys_download_done; }
            b.setSmallIcon(icon)
             .setContentTitle("LUCID updated")
             .setContentText("Open it to continue.")
             .setContentIntent(pi)
             .setAutoCancel(true)
             .setOnlyAlertOnce(true);
            m.notify(NOTICE_ID, b.build());
            android.util.Log.i("LUCID", "probe=notice posted id=" + NOTICE_ID + " channel=" + CHANNEL);
        } catch (Throwable t) {
            // A notification the system refuses is not a crash, and the start above still ran - but it must be
            // sayable, because a notice nobody sees and a notice never posted look identical from outside.
            android.util.Log.w("LUCID", "the update notice could not be posted: " + t);
        }
    }
}
