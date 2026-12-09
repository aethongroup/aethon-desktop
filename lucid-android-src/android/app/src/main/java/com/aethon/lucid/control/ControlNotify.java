package com.aethon.lucid.control;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Where the task reports while the user is somewhere else.
 *
 * LUCID is not on screen while it works in Settings, so the progress and the stop control live in a
 * notification: one line per step, announced before the step runs, with Stop on the notification
 * itself so it is reachable from any app. Nothing here draws over another app.
 */
public final class ControlNotify {

    public static final String CHANNEL = "lucid_control";
    public static final String ACTION_STOP = "com.aethon.lucid.control.STOP";
    /* One id, shared with the task service: the service puts it up as its foreground notification
       before the first step, and every step after that updates the same notification. */
    public static final int ID_RUNNING = 7401;
    private static final int ID_SETUP = 7402;

    private ControlNotify() { }

    private static NotificationManager nm(Context c) {
        return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private static void channel(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager m = nm(c);
        if (m == null) return;
        if (m.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "LUCID phone control",
                NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("What LUCID is doing on the phone, and the button that stops it.");
        ch.setShowBadge(false);
        m.createNotificationChannel(ch);
    }

    private static int icon(Context c) {
        try { return c.getApplicationInfo().icon; } catch (Throwable t) { return android.R.drawable.ic_menu_info_details; }
    }

    private static PendingIntent openPanel(Context c) {
        Intent i = new Intent(c, ControlPanelActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(c, 1, i, flags);
    }

    private static PendingIntent stopIntent(Context c) {
        Intent i = new Intent(c, StopReceiver.class);
        i.setAction(ACTION_STOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(c, 2, i, flags);
    }

    private static Notification.Builder base(Context c, String title, String text) {
        channel(c);
        Notification.Builder b = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                ? new Notification.Builder(c, CHANNEL)
                : new Notification.Builder(c);
        b.setSmallIcon(icon(c))
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setOngoing(false)
                .setOnlyAlertOnce(true)
                .setContentIntent(openPanel(c))
                .setAutoCancel(false);
        return b;
    }

    /** The running notification, built and not posted: the task service hands this to startForeground. */
    public static Notification running(Context c, String text) {
        Notification.Builder b = base(c, "LUCID is doing a task", text == null ? "" : text);
        b.setOngoing(true);
        b.setAutoCancel(false);
        b.addAction(new Notification.Action.Builder(icon(c), "Stop", stopIntent(c)).build());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    /** One line per step, posted before the step runs. Same id as the foreground notification. */
    public static void progress(Context c, ControlEngine.State s) {
        NotificationManager m = nm(c);
        if (m != null) m.notify(ID_RUNNING, running(c, stepLine(s)));
    }

    /** The last word, and the stop control goes away with it. */
    public static void finished(Context c, ControlEngine.State s) {
        String title = "done".equals(s.outcome) ? "Task finished"
                : "stopped".equals(s.outcome) ? "Task stopped" : "Task could not finish";
        Notification.Builder b = base(c, title, s.text == null ? "" : s.text);
        b.setAutoCancel(true);
        NotificationManager m = nm(c);
        if (m != null) {
            m.cancel(ID_RUNNING);
            m.notify(ID_RUNNING + 1, b.build());
        }
    }

    /** Posted once, so the way in is not a screen the user has to find on his own. */
    public static void setup(Context c) {
        Notification.Builder b = base(c, "LUCID can work the phone",
                "One switch in Settings turns it on. Tap to see the steps.");
        b.setAutoCancel(true);
        NotificationManager m = nm(c);
        if (m != null) m.notify(ID_SETUP, b.build());
    }

    private static String stepLine(ControlEngine.State s) {
        String t = s.text == null ? "" : s.text;
        if (s.step <= 0) return t;
        return "Step " + s.step + " of " + s.total + ": " + t;
    }

    /** Stop, from the notification, wherever the user is. */
    public static class StopReceiver extends BroadcastReceiver {
        @Override public void onReceive(Context context, Intent intent) {
            if (intent == null || !ACTION_STOP.equals(intent.getAction())) return;
            ControlEngine.get(context).stop("the user pressed Stop on the notification");
        }
    }
}
