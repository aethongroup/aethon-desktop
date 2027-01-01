package com.aethon.stash;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * The alarm that starts a scheduled download while the app is closed.
 *
 * INEXACT ON PURPOSE. setAndAllowWhileIdle fires within a window (about ten minutes) and needs no
 * exact-alarm permission, where setExactAndAllowWhileIdle needs SCHEDULE_EXACT_ALARM on Android 12+ and
 * is refused outright on a build that has not been granted it. A download does not care whether it
 * starts at 22:30:00 or 22:38, and a capability that silently does nothing on a device that withheld a
 * permission is worse than one that starts a little late. The window is stated to the person in the
 * row that says when the download will start.
 */
public final class Alarms {
    private Alarms() { }

    static PendingIntent fire(Context c, String id) {
        Intent i = new Intent(c, ScheduleReceiver.class);
        i.setAction(ScheduleReceiver.ACTION_FIRE);
        i.putExtra(ScheduleReceiver.EXTRA_ID, id);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(c, requestCode(id), i, flags);
    }

    public static void set(Context c, String id, long atMs) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            Diag.w("no alarm service on this device, so the scheduled download " + id + " will not start by itself");
            return;
        }
        try {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, fire(c, id));
        } catch (Throwable t) {
            Diag.w("could not schedule the download " + id + " for " + atMs, t);
        }
    }

    public static void cancel(Context c, String id) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        try { am.cancel(fire(c, id)); }
        catch (Throwable t) { Diag.w("could not cancel the alarm for " + id, t); }
    }

    /** Stable per task, because an alarm is replaced by its request code and two tasks must not collide. */
    static int requestCode(String id) { return id == null ? 0 : (id.hashCode() & 0x7fffffff); }
}
