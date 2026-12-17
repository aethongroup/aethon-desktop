package com.datum.reopenprobe;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

/** One receiver, four behaviours, chosen at build time by Probe.MODE.
 *
 *  The point of the app is that nothing else differs between the four builds: same package, same signing
 *  key, same activity, same receiver class. Only what the receiver does when the system tells it the
 *  package was replaced changes, so whatever the device does afterwards is about that behaviour.
 *
 *    start   open the app directly (what nine of the products do today)
 *    notify  post a notice whose tap opens the app, and start nothing
 *    fsi     post a notice asking the system for a full-screen launch, and start nothing
 *    none    write the broadcast down and do nothing else (what Al-Hayat does today)
 */
public final class AfterUpdateReceiver extends BroadcastReceiver {
    public static final int NOTICE_ID = 0x5250;  // "RP"
    private static final String CHANNEL = "probe-updates";
    private static final String TAG = "ReopenProbe";

    @Override public void onReceive(Context ctx, Intent intent) {
        String action = intent == null ? "" : String.valueOf(intent.getAction());
        Log.i(TAG, "receiver delivered action=" + action + " mode=" + Probe.MODE + " version=" + Probe.VERSION);
        if (ctx == null || intent == null || !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;

        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open == null) { Log.w(TAG, "no launch intent for " + ctx.getPackageName()); return; }
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);

        if ("start".equals(Probe.MODE)) {
            try {
                ctx.startActivity(open);
                Log.i(TAG, "start asked for, no exception thrown");
            } catch (Throwable t) {
                Log.w(TAG, "start threw " + t.getClass().getName() + ": " + t.getMessage());
            }
        } else if ("notify".equals(Probe.MODE)) {
            post(ctx, open, false);
        } else if ("fsi".equals(Probe.MODE)) {
            post(ctx, open, true);
        } else {
            Log.i(TAG, "mode none: nothing attempted");
        }
    }

    /** Called from onResume, which is the only proof that the app is really in front. */
    public static void clear(Context ctx) {
        try {
            NotificationManager m = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (m != null) m.cancel(NOTICE_ID);
        } catch (Throwable ignored) { }
    }

    private static void post(Context ctx, Intent open, boolean fullScreen) {
        try {
            NotificationManager m = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (m == null) { Log.w(TAG, "no NotificationManager"); return; }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (m.getNotificationChannel(CHANNEL) == null) {
                    NotificationChannel ch = new NotificationChannel(CHANNEL, "Probe updates",
                            fullScreen ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_DEFAULT);
                    m.createNotificationChannel(ch);
                }
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(ctx, NOTICE_ID, open, flags);
            Notification.Builder b = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                    ? new Notification.Builder(ctx, CHANNEL) : new Notification.Builder(ctx);
            b.setSmallIcon(android.R.drawable.stat_sys_download_done)
             .setContentTitle("Probe updated")
             .setContentText("Tap to open " + Probe.VERSION)
             .setContentIntent(pi)
             .setAutoCancel(true);
            if (fullScreen) b.setFullScreenIntent(pi, true);
            m.notify(NOTICE_ID, b.build());
            Log.i(TAG, "notice posted fullScreen=" + fullScreen + " id=" + NOTICE_ID);
        } catch (Throwable t) {
            Log.w(TAG, "the notice could not be posted: " + t);
        }
    }
}
